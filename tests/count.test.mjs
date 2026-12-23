import assert from "node:assert/strict";
import test from "node:test";
import { countChecker } from "../tools/count.mjs";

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
