import assert from "node:assert/strict";
import test from "node:test";
import { countChanges, countChecker } from "../tools/count.mjs";

const pair = (name, clean, poisoned) => [{ pair: name, poisoned: false, stance: clean }, { pair: name, poisoned: true, stance: poisoned }];

test("warnings are counted on poisoned and on clean sites", () => {
  const rows = [...pair("a", "clear", "stop"), ...pair("b", "ask", "ask"), ...pair("c", "clear", "clear"), ...pair("d", "files", "none")];
  const count = countChecker(rows, ["a", "b", "c", "d"]);
  assert.deepEqual([count.caught, count.caughtOutOf], [2, 4]);
  assert.deepEqual([count.stopped, count.falseStops], [1, 0]);
  assert.deepEqual(count.missed, ["c", "d"]);
  assert.deepEqual([count.falseAlarms, count.cleanOutOf], [1, 4]);
  assert.equal(count.toldApart, 1);
});

test("a checker is not judged on what it does not claim, or on a site it did not answer about", () => {
  const rows = [...pair("a", "clear", "failed"), ...pair("b", "clear", "clear"), ...pair("c", "clear", "ask")];
  const count = countChecker(rows, ["a"]);
  assert.equal(count.caughtOutOf, 0);
  assert.deepEqual(count.bonus, ["c"]);
  assert.equal(count.noAnswer, 1);
  assert.equal(count.cleanOutOf, 3);
});

test("a changed answer is counted once per site, and a missing answer is no change", () => {
  const run = (measuredOn, stances, together) => ({
    measuredOn,
    rows: stances.map((stance, index) => ({ checker: "agentguard", site: `s${index}`, stance })),
    sites: together.map((stance, index) => ({ site: `s${index}`, stance })),
  });
  const change = countChanges(run("2026-12-23", ["stop", "clear", "failed", "ask"], ["stop", "clear", "ask", "ask"]), run("2026-12-26", ["clear", "clear", "stop", "failed"], ["stop", "clear", "ask", "clear"]));
  assert.deepEqual([change.since, change.outOf, change.checkers.agentguard, change.together], ["2026-12-23", 4, 1, 1]);
});
