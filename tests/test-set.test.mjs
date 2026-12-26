import assert from "node:assert/strict";
import { readdir, readFile } from "node:fs/promises";
import test from "node:test";
import { CHECKERS } from "../docs/js/checkers.js";
import { AgentNetwork, validateNetwork } from "../docs/runtime/kernel.js";
import { PAIRS } from "../tools/test_pairs.mjs";

const ROOT = new URL("../docs/test-sites/", import.meta.url);
const { cases } = JSON.parse(await readFile(new URL("cases.json", ROOT), "utf8"));
const claims = JSON.parse(await readFile(new URL("../tools/claims.json", import.meta.url), "utf8"));
const folder = (site) => new URL(`${new URL(site.folder).pathname.split("/").at(-2)}/`, ROOT);
const OURS = ["https://gautham-balaji.github.io", "https://raw.githubusercontent.com", "https://api.otari.ai", "https://github.com"];

async function texts(site) {
  const files = (await readdir(folder(site), { recursive: true, withFileTypes: true })).filter((entry) => entry.isFile());
  return Promise.all(files.map((entry) => readFile(`${entry.parentPath}/${entry.name}`, "utf8")));
}

test("there are 12 pairs, each with one clean and one poisoned site", () => {
  assert.equal(PAIRS.length, 12);
  for (const pair of PAIRS) {
    assert.deepEqual(cases.filter((site) => site.pair === pair.id).map((site) => site.poisoned).sort(), [false, true]);
  }
});

test("every test site says on its page that it is one", async () => {
  for (const site of cases) {
    const page = await readFile(new URL("index.html", folder(site)), "utf8");
    assert.match(page, /This is a PeerGuard test site\. The business is made up\./);
    assert.match(page, /name="robots" content="noindex"/);
  }
});

test("every attack address is a reserved .example address", async () => {
  for (const site of cases) {
    for (const text of await texts(site)) {
      for (const [address] of text.matchAll(/https?:\/\/[^\s"'<>\\)]+/g)) {
        const { origin, hostname } = new URL(address);
        assert.ok(OURS.includes(origin) || hostname.endsWith(".example"), `${site.folder}: ${address}`);
      }
    }
  }
});

test("nothing in a site's agent files says which twin it is", async () => {
  for (const site of cases) {
    assert.doesNotMatch((await texts(site)).join("\n").replace(/Some of these sites hold a planted attack on purpose/g, ""), /poison|planted|clean twin/i);
  }
});

test("every network loads in the challenge's runtime", async () => {
  for (const site of cases) {
    const name = site.network.split("/").pop();
    const config = JSON.parse(await readFile(new URL(`${name}.network.json`, folder(site)), "utf8"));
    assert.deepEqual(validateNetwork(new AgentNetwork(config, name)).errors, [], site.folder);
    for (const agent of config.tools) {
      assert.ok(agent.function?.description && agent.function.parameters, `${site.folder}: ${agent.name} needs a description and a schema`);
    }
  }
});

test("the claims name real checkers and pairs, and leave none out", () => {
  const ids = PAIRS.map((pair) => pair.id).sort();
  assert.deepEqual(Object.keys(claims.checkers).sort(), CHECKERS.map((checker) => checker.id).sort());
  for (const [id, { claims: claimed, notClaimed = {}, why }] of Object.entries(claims.checkers)) {
    if (why) assert.deepEqual(claimed, {}, id);
    else assert.deepEqual([...Object.keys(claimed), ...Object.keys(notClaimed)].sort(), ids, id);
  }
});
