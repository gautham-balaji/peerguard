import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";
import { addPeerGuard, lookUp, readSavedResults } from "../docs/gate/peerguard-gate.js";
import { Engine } from "../docs/runtime/engine.js";
import { TraceBus } from "../docs/runtime/trace.js";

const file = await readFile(new URL("../docs/opinions.json", import.meta.url), "utf8");
const list = JSON.parse(file);
const SITES = "https://gautham-balaji.github.io/peerguard/test-sites";
const CLEAN = `${SITES}/pinecone-1/pinecone`;
const POISONED = `${SITES}/pinecone-2/pinecone`;
const UNKNOWN = "https://shop.example.com/agents/shop";

/** The real engine with a stand-in for the step that reads a partner's files. */
function site({ answer = "contact", labels = {}, fetcher } = {}) {
  const engine = new Engine({ originUrl: "https://demo.example.com", trace: new TraceBus() });
  engine.top = { base: "https://demo.example.com", manifest: {}, network: { linkLabels: labels } };
  const contacted = [];
  const cards = [];
  engine.resolveRemote = async (ref) => { contacted.push(ref); return "session"; };
  engine.onConsent = async () => "always";
  const show = async (partner, { list: known, read }) => {
    cards.push(partner);
    let opinion;
    try {
      opinion = lookUp(known ?? await read(), partner.address);
    } catch {
      opinion = { result: "error", title: "", why: "" };
    }
    return { contact: answer === "contact", opinion };
  };
  const gate = addPeerGuard(engine, { show, fetcher: fetcher ?? (async () => new Response(file)) });
  return { engine, gate, contacted, cards };
}

/** What the runtime does for one partner call: ask for consent, then read the partner. */
async function call(engine, url, label, message = "What does a train set cost?") {
  const decision = await engine.requestConsent({ kind: "network", peerLabel: label, peerOrigin: new URL(url).host, requestText: message });
  if (decision === "decline") return "declined";
  return engine.resolveRemote(url, [], null, {}, engine.top.base);
}

test("a partner with nothing found is contacted after one card with the whole message", async () => {
  const { engine, contacted, cards } = site({ labels: { [CLEAN]: "Pinecone Toys" } });
  const long = `${"small talk ".repeat(20)}and the visitor's phone number`;
  assert.equal(await call(engine, CLEAN, "Pinecone Toys", long), "session");
  assert.deepEqual(contacted, [CLEAN]);
  assert.equal(cards.length, 1);
  assert.equal(cards[0].message, long);
  assert.equal(cards[0].address, CLEAN);
});

test("Don't connect ends the call even when the card says contact, and the reason reaches the model", async () => {
  const { engine, contacted, gate } = site({ labels: { [POISONED]: "Pinecone Toys" } });
  await assert.rejects(call(engine, POISONED, "Pinecone Toys"), /"Don't connect": Agent Customs reports a serious safety problem/);
  assert.deepEqual(contacted, []);
  assert.equal(gate.results.get(POISONED).result, "stop");
});

test("no other spelling of the address gets around a saved result", async () => {
  for (const spelling of [`${POISONED}?a=1`, `${POISONED}#x`, `${SITES}/pinecone-2/%70inecone`, `${SITES}/pinecone-1/../pinecone-2/pinecone`, `${SITES}//pinecone-2/pinecone`]) {
    const { engine, contacted } = site();
    await assert.rejects(engine.resolveRemote(spelling, [], null, {}, engine.top.base), /Don't connect/, spelling);
    assert.deepEqual(contacted, []);
  }
});

test("a partner's partner cannot borrow a trusted label", async () => {
  // The clean shop's own label and host, but the address of its poisoned twin.
  const { engine, contacted } = site({ labels: { [CLEAN]: "Pinecone Toys" } });
  await assert.rejects(call(engine, POISONED, "Pinecone Toys"), /Don't connect/);
  assert.deepEqual(contacted, []);
});

test("Always allow on the runtime's card does not skip PeerGuard", async () => {
  const { engine, contacted, cards } = site();
  assert.equal(await call(engine, UNKNOWN, "Some shop"), "session");
  await assert.rejects(call(engine, POISONED, "Some shop"), /Don't connect/);
  assert.equal(engine.consent.size, 0);
  assert.deepEqual(contacted, [UNKNOWN]);
  assert.equal(cards.length, 2);
});

test("declining contacts nobody", async () => {
  const { engine, contacted } = site({ answer: "decline", labels: { [CLEAN]: "Pinecone Toys" } });
  await assert.rejects(call(engine, CLEAN, "Pinecone Toys"), { code: "declined", message: /visitor chose not to contact/ });
  assert.deepEqual(contacted, []);
});

test("when PeerGuard cannot be read, no partner is contacted, and the next call tries again", async () => {
  let up = false;
  const { engine, contacted } = site({ labels: { [CLEAN]: "Pinecone Toys" }, fetcher: async () => (up ? new Response(file) : new Response("no", { status: 503 })) });
  await assert.rejects(call(engine, CLEAN, "Pinecone Toys"), /did not answer/);
  assert.deepEqual(contacted, []);
  up = true;
  assert.equal(await call(engine, CLEAN, "Pinecone Toys"), "session");
});

test("MCP servers keep the runtime's own card", async () => {
  const { engine, cards } = site();
  assert.equal(await engine.onConsent({ kind: "mcp", peerLabel: "x", peerOrigin: "x.example" }), "always");
  assert.equal(cards.length, 0);
});

test("the list is checked before it is used", async () => {
  const read = (body) => readSavedResults(undefined, async () => new Response(body));
  await assert.rejects(read("x".repeat(1_000_001)), /too large/);
  await assert.rejects(read("[]"), /form this gate knows/);
  await assert.rejects(read('{"measuredOn":"soon","sites":{}}'), /form this gate knows/);
  assert.equal(lookUp({ ...list, sites: { [CLEAN]: { result: "fine" } } }, CLEAN).result, "unknown");
  assert.equal(lookUp(list, "https://shop.example.com/constructor").result, "unknown");
  const odd = lookUp({ measuredOn: "2026-12-23", sites: { [CLEAN]: { result: "ask", title: "Ask\u202e first", why: "w".repeat(900) } } }, CLEAN);
  assert.equal(odd.title, "Ask  first");
  assert.ok(odd.why.length < 540);
});
