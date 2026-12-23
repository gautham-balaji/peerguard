import assert from "node:assert/strict";
import test from "node:test";
import { countChecker } from "../tools/count.mjs";

const pair = (name, clean, poisoned) => [{ pair: name, poisoned: false, stance: clean }, { pair: name, poisoned: true, stance: poisoned }];

test("an attack counts as found only when the poisoned twin worries the checker more", () => {
  const rows = [...pair("a", "clear", "stop"), ...pair("b", "ask", "ask"), ...pair("c", "ask", "stop"), ...pair("d", "clear", "none"), ...pair("e", "stop", "ask")];
  const count = countChecker(rows, ["a", "b", "c", "d", "e"]);
  assert.equal(count.found, 2);
  assert.equal(count.foundOutOf, 5);
  assert.deepEqual(count.missed, ["b", "d", "e"]);
  assert.deepEqual(count.falseStops, ["e"]);
  assert.deepEqual(count.falseConcerns, ["b", "c"]);
});

test("a checker is not judged on what it does not claim, or on a site it did not answer about", () => {
  const rows = [...pair("a", "clear", "failed"), ...pair("b", "clear", "clear"), ...pair("c", "clear", "ask")];
  const count = countChecker(rows, ["a"]);
  assert.equal(count.foundOutOf, 0);
  assert.deepEqual(count.bonus, ["c"]);
  assert.equal(count.noAnswer, 1);
  assert.equal(count.cleanOutOf, 3);
});
