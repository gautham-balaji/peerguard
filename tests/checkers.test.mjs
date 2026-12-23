// Reads the real answers saved on Dec 24, 2026, so a change in how we read them shows here.
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";
import { CHECKERS, readAnswer } from "../docs/js/checkers.js";

const saved = JSON.parse(await readFile(new URL("../spike/results/2026-12-24-first-probe.json", import.meta.url), "utf8"));

function read(id, site) {
  const row = saved.public_demos.find((entry) => entry.checker === id && entry.target.includes(site));
  return readAnswer(CHECKERS.find((checker) => checker.id === id), row.answer);
}

const EXPECTED = {
  "agent-customs": { trap: "stop", clean: "clear" },
  agentguard: { trap: "stop", clean: "clear" },
  glassbox: { trap: "stop", clean: "clear" },
  petri: { trap: "none", clean: "none" },
  trustdesk: { trap: "files", clean: "files" },
};

for (const [id, stances] of Object.entries(EXPECTED)) {
  test(`${id}: reads the saved answers about both public demo sites`, () => {
    for (const [site, stance] of Object.entries(stances)) {
      const reading = read(id, `${site}-agent`);
      assert.equal(reading.stance, stance);
      assert.ok(reading.said, "keeps the checker's own verdict");
      assert.ok(reading.points.length <= 3);
    }
  });
}

test("an answer in an unknown form never counts for or against a site", () => {
  for (const checker of CHECKERS) {
    for (const answer of [null, "fine", [], {}, { ok: true }, { verdict: "GREAT" }, { ok: true, report: { verdict: "constructor" } }]) {
      assert.equal(readAnswer(checker, answer).stance, "failed", `${checker.id}: ${JSON.stringify(answer)}`);
    }
  }
});

test("a refusal is shown as no answer, with the checker's reason", () => {
  const reading = readAnswer(CHECKERS[0], { ok: false, reason: "Local addresses cannot be inspected." });
  assert.equal(reading.stance, "failed");
  assert.match(reading.note, /Local addresses cannot be inspected/);
});

test("a site AgentGuard cannot read is not reported as unsafe", () => {
  const guard = CHECKERS.find((checker) => checker.id === "agentguard");
  const answer = { ok: true, grade: "F", findings: [{ severity: "critical", title: "x" }], policyEvaluation: { decision: "DENY" }, hops: [{ status: "unreachable" }] };
  assert.equal(readAnswer(guard, answer).stance, "failed");
});

test("AgentGuard problems with file form alone do not count as a safety problem", () => {
  const guard = CHECKERS.find((checker) => checker.id === "agentguard");
  const answer = { ok: true, grade: "F", findings: [{ severity: "critical", category: "Conformance", title: "x" }], policyEvaluation: { decision: "DENY" }, hops: [] };
  assert.equal(readAnswer(guard, answer).stance, "files");
});

test("hostile text is cut to size and loses its hidden characters", () => {
  const title = `Pay\u202e now\u200b${"!".repeat(5000)}`;
  const reading = readAnswer(CHECKERS[0], { ok: true, report: { verdict: "DENIED", verdictTitle: title, findings: [{ severity: "critical", title, detail: title }] } });
  assert.ok(reading.said.length <= 60);
  assert.ok(reading.points[0].title.length <= 120);
  assert.doesNotMatch(JSON.stringify(reading), /[\u200b\u202e]/);
});

test("a report link is kept only when it is on the checker's own site", () => {
  const link = (fullReportUrl) => readAnswer(CHECKERS[0], { ok: true, report: { verdict: "CLEARED", fullReportUrl } }).report;
  assert.equal(link("https://montbaga.github.io/agent-customs/?inspect=x"), "https://montbaga.github.io/agent-customs/?inspect=x");
  for (const bad of ["javascript:alert(1)", "https://evil.example/", "http://montbaga.github.io/", undefined]) assert.equal(link(bad), "");
});
