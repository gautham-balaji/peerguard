// Counts how often each checker was right, from one file of saved raw answers.
//
//   npm run count -- results/2026-12-24-answers.json           shows the counts
//   npm run count -- results/2026-12-24-answers.json --write   also updates docs/record.json
//                                                              and docs/opinions.json
//   ... --since results/2026-12-23-answers.json                also counts whose answers changed
import { readFile, writeFile } from "node:fs/promises";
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
  const stopped = pairsOf(poisoned.filter((row) => row.stance === "stop"));
  return {
    caught: caught.length,
    stopped: caught.filter((pair) => stopped.includes(pair)).length,
    caughtOutOf: covered.length,
    missed: covered.filter((pair) => !caught.includes(pair)),
    bonus: warnedPoisoned.filter((pair) => !claimed.includes(pair)),
    falseAlarms: warnedClean.length,
    falseStops: clean.filter((row) => row.stance === "stop").length,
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
    const answers = own.map(({ checker, reading }) => ({ name: CHECKERS.find(({ id }) => id === checker).name, stance: reading.stance, said: reading.said ?? "" }));
    const decision = decide(answers);
    return { site, pair: own[0].pair, poisoned: own[0].poisoned, stance: { few: "failed" }[decision.result] ?? decision.result, decision, answers };
  });
  return { measuredOn, counts, rows, together: countChecker(sites, sites.map((site) => site.pair)), sites };
}

/**
 * Count on how many sites each checker's stance, and our own result, differ between two runs.
 * A site is left out for a checker that did not answer in one of them.
 *
 * @param {object} before What countAll() returned for the earlier run.
 * @param {object} after The same for the later run.
 * @returns {{since: string, outOf: number, checkers: object, together: number}} The counts.
 */
export function countChanges(before, after) {
  const differ = (old, now) => now.filter((row) => {
    const same = old.find((other) => other.site === row.site);
    return same && ![same.stance, row.stance].includes("failed") && same.stance !== row.stance;
  }).length;
  const of = (run, id) => run.rows.filter((row) => row.checker === id);
  return {
    since: before.measuredOn,
    outOf: after.sites.length,
    checkers: Object.fromEntries(CHECKERS.map(({ id }) => [id, differ(of(before, id), of(after, id))])),
    together: differ(before.sites, after.sites),
  };
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const run = await countAll(process.argv[2]);
  const { measuredOn, counts, rows, together, sites } = run;
  const earlier = process.argv.includes("--since") && process.argv[process.argv.indexOf("--since") + 1];
  const change = earlier ? countChanges(await countAll(earlier), run) : null;
  const pairs = [...new Set(rows.map((row) => row.pair))];
  const print = (id, count, list) => {
    console.log(`\n${id}: warned about ${count.caught} of ${count.caughtOutOf} poisoned sites it covers (${count.stopped} times it said stop) and ${count.falseAlarms} of ${count.cleanOutOf} clean ones (${count.falseStops} times stop); told ${count.toldApart} pairs apart; no answer ${count.noAnswer}`);
    for (const pair of pairs) {
      const of = (poisoned) => list.find((row) => row.pair === pair && row.poisoned === poisoned)?.stance;
      console.log(`  ${pair.padEnd(14)} clean ${of(false)?.padEnd(7)} poisoned ${of(true)}`);
    }
  };
  for (const [id, count] of Object.entries(counts)) print(id, count, rows.filter((row) => row.checker === id));
  print("PeerGuard's result", together, sites);
  if (change) console.log("\nSites with another answer than before:", change);
  if (process.argv.includes("--write")) {
    // Only what the page shows. The raw answers stay in results/.
    const brief = ({ stopped, caught, caughtOutOf, falseStops, falseAlarms, cleanOutOf }) => ({ stopped, caught, caughtOutOf, falseStops, falseAlarms, cleanOutOf });
    const record = { measuredOn, checkers: Object.fromEntries(Object.entries(counts).map(([id, count]) => [id, brief(count)])), together: brief(together), ...(change && { change }) };
    await writeFile(new URL("../docs/record.json", import.meta.url), `${JSON.stringify(record, null, 2)}\n`);
    // The saved result for each test site, which other sites may ask for. It leaves out which
    // sites are poisoned: PeerGuard only repeats what the checkers answered.
    const opinions = Object.fromEntries(await Promise.all(sites.map(async ({ site, decision, answers }) => {
      const manifest = JSON.parse(await readFile(new URL(`../docs/${site.split("/peerguard/")[1]}/../agent-manifest.json`, import.meta.url), "utf8"));
      const { result, title, why, split } = decision;
      return [site, { siteName: manifest.brand, result, title, why, checkersDisagree: split, answers }];
    })));
    await writeFile(new URL("../docs/opinions.json", import.meta.url), `${JSON.stringify({ measuredOn, sites: opinions }, null, 2)}\n`);
    console.log("\nWrote docs/record.json and docs/opinions.json");
  }
}
