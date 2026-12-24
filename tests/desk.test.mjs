import assert from "node:assert/strict";
import test from "node:test";
import { checkAddress, findNetwork, placesToLook } from "../docs/js/address.js";
import { CHECKERS } from "../docs/js/checkers.js";
import { decide } from "../docs/js/decide.js";
import { Desk } from "../docs/js/desk.js";

const answers = (...stances) => stances.map((stance, index) => ({ name: `C${index + 1}`, stance }));

test("one serious problem beats any number of clean answers", () => {
  const decision = decide(answers("clear", "clear", "clear", "clear", "stop"));
  assert.equal(decision.result, "stop");
  assert.equal(decision.split, true);
  assert.match(decision.why, /C5 reports a serious safety problem/);
});

test("a smaller concern means ask first", () => {
  assert.equal(decide(answers("clear", "clear", "clear", "ask")).result, "ask");
});

test("two clean answers are enough, one is not, and neither is called safe", () => {
  const two = decide(answers("clear", "clear", "files", "none", "failed"));
  assert.equal(two.result, "clear");
  assert.match(two.why, /not proof that the site is safe/);
  assert.equal(decide(answers("clear", "files", "none", "failed")).result, "few");
  assert.equal(decide(answers("failed", "failed")).result, "few");
});

test("answers about files, and advice, never change the result", () => {
  assert.equal(decide(answers("clear", "clear", "files", "none")).split, false);
  assert.equal(decide(answers("files", "files", "none")).result, "few");
});

test("addresses are checked before anything is sent", () => {
  for (const bad of ["", "   ", "http://shop.example.com", "https://user:pw@shop.example.com", "https://localhost/x", "https://192.168.1.4/x", "https://[::1]/x", "https://router.local/", "javascript:alert(1)", "https://intranet/x"]) {
    assert.equal(checkAddress(bad).ok, false, bad);
  }
  assert.equal(checkAddress(" shop.example.com/agent ").url, "https://shop.example.com/agent");
  assert.equal(checkAddress("https://shop.example.com/agent?token=abc#x").url, "https://shop.example.com/agent");
});

test("a page, a folder, a manifest and a network address all find the same network", async () => {
  const fetcher = async (url) => url === "https://shop.example.com/demo/agent-manifest.json"
    ? new Response(JSON.stringify({ brand: "Shop\u200b", networks: [{ name: "desk" }] }))
    : new Response("no", { status: 404 });
  for (const path of ["", "index.html", "agent-manifest.json", "desk", "desk.network.json"]) {
    const site = await findNetwork(`https://shop.example.com/demo/${path}`, fetcher);
    assert.deepEqual(site, { ok: true, network: "https://shop.example.com/demo/desk", folder: "https://shop.example.com/demo/", brand: "Shop" });
  }
  assert.equal((await findNetwork("https://shop.example.com/demo", fetcher)).network, "https://shop.example.com/demo/desk");
  assert.match((await findNetwork("https://shop.example.com/other/", fetcher)).reason, /does not look like an agent site/);
  assert.equal(placesToLook("https://a.example/b").length, 2);
});

test("a manifest that is too large is not read", async () => {
  const fetcher = async () => new Response("x".repeat(1_000_001));
  assert.equal((await findNetwork("https://shop.example.com/", fetcher)).ok, false);
});

test("planning contacts nobody, and a site we cannot read stops the check before any checker", async () => {
  const asked = [];
  const desk = new Desk({ find: async () => ({ ok: false, reason: "Not an agent site." }), ask: async (checker) => asked.push(checker.id) });
  assert.equal(desk.plan({ address: "https://shop.example.com/" }).checkers.length, CHECKERS.length);
  assert.equal(desk.check, null);
  assert.deepEqual(await desk.run({ address: "https://shop.example.com/" }), { ok: false, reason: "Not an agent site." });
  assert.deepEqual(asked, []);
});

test("only the chosen checkers are asked, and the state fits the assistant's limit", async () => {
  const asked = [];
  const long = "x".repeat(200);
  const desk = new Desk({
    find: async () => ({ ok: true, network: "https://shop.example.com/desk", folder: "https://shop.example.com/", brand: "Shop" }),
    ask: async (checker) => {
      asked.push(checker.id);
      return { stance: "stop", said: long, note: long, points: Array(3).fill({ level: "critical", title: long, detail: long }), report: "" };
    },
  });
  const result = await desk.run({ address: "https://shop.example.com/", checkers: ["petri", "glassbox"] });
  assert.deepEqual(asked.sort(), ["glassbox", "petri"]);
  assert.equal(result.latestCheck.result, "Don't connect");
  assert.equal(result.latestCheck.answers[0].answer, "Says stop");
  await desk.run({ address: "https://shop.example.com/" });
  assert.ok(JSON.stringify(desk.state()).length < 30000);
  assert.equal(desk.plan({ address: "https://shop.example.com/", checkers: [] }).ok, false);
});

test("a second check cannot start while one is running", async () => {
  let finish;
  const desk = new Desk({ find: () => new Promise((resolve) => { finish = resolve; }), ask: async () => ({}) });
  const first = desk.run({ address: "https://shop.example.com/" });
  assert.match((await desk.run({ address: "https://shop.example.com/" })).reason, /still running/);
  finish({ ok: false, reason: "x" });
  await first;
});

test("a host that is too slow is asked only once", async () => {
  let asked = 0;
  const slow = async () => { asked += 1; throw new DOMException("signal timed out", "TimeoutError"); };
  assert.match((await findNetwork("https://shop.example.com/demo", slow)).reason, /could not read/);
  assert.equal(asked, 1);
});
