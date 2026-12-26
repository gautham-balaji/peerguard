import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";
import { describeRecord, headline, savedOpinion } from "../docs/js/saved.js";

const file = (name) => readFile(new URL(`../docs/${name}`, import.meta.url), "utf8");
const fetcher = async (url) => new Response(await file(url.split("/").pop()));
const TEST_SITES = "https://gautham-balaji.github.io/peerguard/test-sites";
const { cases } = JSON.parse(await file("test-sites/cases.json"));
const { sites } = JSON.parse(await file("opinions.json"));

test("there is a saved result for every test site, and it does not say which are poisoned", () => {
  assert.deepEqual(Object.keys(sites).sort(), cases.map((site) => site.network).sort());
  assert.ok(!/"poisoned"|planted/.test(JSON.stringify(sites)));
});

test("a saved result is found by the site's network, folder, page or manifest address", async () => {
  for (const path of ["pinecone", "", "index.html", "agent-manifest.json", "pinecone.network.json"]) {
    const opinion = await savedOpinion(`${TEST_SITES}/pinecone-2/${path}`, fetcher);
    assert.equal(opinion.found, true, path);
    assert.equal(opinion.title, "Don't connect");
    assert.equal(opinion.address, `${TEST_SITES}/pinecone-2/pinecone`);
  }
});

test("a site we never measured gets no result, not a guess", async () => {
  for (const address of ["https://shop.example.com/agent", `${TEST_SITES}/pinecone-2/other`, "https://gautham-balaji.github.io/"]) {
    const opinion = await savedOpinion(address, fetcher);
    assert.equal(opinion.found, false, address);
    assert.equal(opinion.title, undefined);
  }
  assert.equal((await savedOpinion("http://localhost/x", fetcher)).ok, false);
});

test("the record is said in counts, and tools with no claim have no score", async () => {
  const lines = describeRecord(JSON.parse(await file("record.json")));
  assert.match(lines.join(" "), /Agent Customs warned about 10 of the 12 poisoned test sites/);
  assert.match(lines.join(" "), /Petri has no score/);
  assert.ok(!lines.join(" ").includes("%"));
});

test("the headline gives the gain and the cost, and claims no attack that one checker alone would miss", () => {
  const count = (stopped, caught, falseAlarms) => ({ stopped, caught, caughtOutOf: 12, falseStops: 0, falseAlarms, cleanOutOf: 12 });
  const record = { checkers: { "agent-customs": count(3, 10, 3), agentguard: count(4, 5, 1) }, together: count(8, 10, 4) };
  const { title, lead, limit } = headline(record);
  assert.equal(title, "A clear stop on 8 of 12 poisoned sites");
  assert.equal(lead, "The best single checker gave a clear stop on 4. PeerGuard stopped no clean site, but raised a false alarm on 4 of 12.");
  assert.match(limit, /does not find more attacks: Agent Customs alone warned about 10 too, with 3 false alarms\. .*Agent Customs said stop 3 times, and PeerGuard 8 times\./);
  assert.equal(headline(record).change, "");
  const change = { since: "2026-12-23", outOf: 24, checkers: { "agent-customs": 0, agentguard: 5 }, together: 1 };
  assert.equal(headline({ ...record, change }).change, "Checkers change too. Since our run of December 23, AgentGuard's answer changed on 5 of 24 sites. PeerGuard's result changed on 1.");
  assert.equal(headline({ ...record, together: count(8, 11, 4) }).limit, "");
});
