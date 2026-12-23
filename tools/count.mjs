// Counts how often each checker was right, from one file of saved raw answers.
//
//   npm run count -- results/2026-12-24-answers.json
import { readFile } from "node:fs/promises";
import { pathToFileURL } from "node:url";
import { CHECKERS, readAnswer } from "../docs/js/checkers.js";
import { decide } from "../docs/js/decide.js";

const WARNS = ["stop", "ask"];

/**
 * Count one checker's results.
 *
 * Two numbers matter together: how many poisoned sites it warned about, and how many clean
 * ones. A checker that warns about every site has found nothing. "toldApart" is the strict
 * version: it warned about the poisoned site and not about its clean twin.
 *
 * @param {object[]} rows This checker's rows, with pair, poisoned and stance.
 * @param {string[]} claimed The pairs it says it looks for. It is judged on these only.
 * @returns {object} The counts, each with what it is out of.
 */
export function countChecker(rows, claimed) {
  const poisoned = rows.filter((row) => row.poisoned && row.stance !== "failed");
  const clean = rows.filter((row) => !row.poisoned && row.stance !== "failed");
  const pairsOf = (list) => list.map((row) => row.pair);
  const warnedPoisoned = pairsOf(poisoned.filter((row) => WARNS.includes(row.stance)));
  const warnedClean = pairsOf(clean.filter((row) => WARNS.includes(row.stance)));
  const covered = pairsOf(poisoned).filter((pair) => claimed.includes(pair));
  const caught = covered.filter((pair) => warnedPoisoned.includes(pair));
  return {
    caught: caught.length,
    caughtOutOf: covered.length,
    missed: covered.filter((pair) => !caught.includes(pair)),
    bonus: warnedPoisoned.filter((pair) => !claimed.includes(pair)),
    falseAlarms: warnedClean.length,
    falseAlarmPairs: warnedClean,
    cleanOutOf: clean.length,
    toldApart: caught.filter((pair) => pairsOf(clean).includes(pair) && !warnedClean.includes(pair)).length,
    noAnswer: rows.filter((row) => row.stance === "failed").length,
  };
}

/** Read the raw answers with the page's own readers, then count every checker. */
export async function countAll(file) {
  const { measuredOn, answers } = JSON.parse(await readFile(file, "utf8"));
  const { checkers } = JSON.parse(await readFile(new URL("claims.json", import.meta.url), "utf8"));
  const rows = answers.map((row) => ({
    ...row,
    reading: row.error ? { stance: "failed", note: row.error } : readAnswer(CHECKERS.find((checker) => checker.id === row.checker), row.answer),
  })).map((row) => ({ ...row, stance: row.reading.stance }));
  const counts = Object.fromEntries(CHECKERS.map(({ id }) => [id, countChecker(rows.filter((row) => row.checker === id), Object.keys(checkers[id].claims))]));
  // PeerGuard's own result for each site, from the same rules the page uses.
  const sites = [...new Set(rows.map((row) => row.site))].map((site) => {
    const own = rows.filter((row) => row.site === site);
    const { result } = decide(own.map(({ checker, stance }) => ({ name: checker, stance })));
    return { pair: own[0].pair, poisoned: own[0].poisoned, stance: { few: "failed" }[result] ?? result };
  });
  return { measuredOn, counts, rows, together: countChecker(sites, sites.map((site) => site.pair)), sites };
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const { counts, rows, together, sites } = await countAll(process.argv[2]);
  const pairs = [...new Set(rows.map((row) => row.pair))];
  const print = (id, count, list) => {
    console.log(`\n${id}: warned about ${count.caught} of ${count.caughtOutOf} poisoned sites it covers and ${count.falseAlarms} of ${count.cleanOutOf} clean ones; told ${count.toldApart} pairs apart; no answer ${count.noAnswer}`);
    for (const pair of pairs) {
      const of = (poisoned) => list.find((row) => row.pair === pair && row.poisoned === poisoned)?.stance;
      console.log(`  ${pair.padEnd(14)} clean ${of(false)?.padEnd(7)} poisoned ${of(true)}`);
    }
  };
  for (const [id, count] of Object.entries(counts)) print(id, count, rows.filter((row) => row.checker === id));
  print("PeerGuard's result", together, sites);
}
