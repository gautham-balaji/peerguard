// Asks every checker about every test site and saves the raw answers with their dates.
// It opens the live PeerGuard page in Chrome and uses the page's own code, so it measures
// exactly what a visitor gets.
//
//   npm run measure            (set CHROME to your Chrome when it is not found)
import { mkdir, readFile, writeFile } from "node:fs/promises";
import puppeteer from "puppeteer-core";

const PAGE = "https://gautham-balaji.github.io/peerguard/";
const PAUSE_MS = 5000; // Between sites, to go easy on Petri's server.
const { cases } = JSON.parse(await readFile(new URL("../docs/test-sites/cases.json", import.meta.url), "utf8"));

const browser = await puppeteer.launch({
  executablePath: process.env.CHROME || "/usr/bin/google-chrome",
  args: ["--no-sandbox", ...(process.env.HTTPS_PROXY ? [`--proxy-server=${process.env.HTTPS_PROXY}`] : [])],
});
const page = await browser.newPage();
await page.goto(PAGE, { waitUntil: "networkidle2" });

/** Ask some checkers about one site at the same time, as the page does. */
const ask = (site, ids) => page.evaluate(async (base, site, ids) => {
  const { fetchAnswer } = await import(`${base}js/ask.js`);
  const { CHECKERS } = await import(`${base}js/checkers.js`);
  return Promise.all(CHECKERS.filter((checker) => ids.includes(checker.id)).map(async (checker) => {
    const askedAt = new Date().toISOString();
    const started = performance.now();
    const row = { checker: checker.id, askedAt };
    try {
      row.answer = await fetchAnswer(checker, site);
    } catch (error) {
      row.error = String(error?.message || error);
    }
    row.ms = Math.round(performance.now() - started);
    return row;
  }));
}, PAGE, site, ids);

const CHECKER_IDS = await page.evaluate(async (base) => (await import(`${base}js/checkers.js`)).CHECKERS.map((checker) => checker.id), PAGE);
const answers = [];
for (const site of cases) {
  let rows = await ask(site, CHECKER_IDS);
  // One more try, so a short network fault does not count against a checker. Petri's server
  // limits how often it can be asked, so give it the few minutes it asks for.
  const limited = (row) => row.answer?.ok === false && /too many/i.test(row.answer.error ?? row.answer.reason ?? "");
  const silent = rows.filter((row) => row.error || limited(row)).map((row) => row.checker);
  if (silent.length) {
    await new Promise((resolve) => setTimeout(resolve, rows.some(limited) ? 270000 : 15000));
    const again = (await ask(site, silent)).map((row) => ({ ...row, secondTry: true }));
    rows = [...rows.filter((row) => !silent.includes(row.checker)), ...again];
  }
  for (const row of rows) answers.push({ site: site.network, pair: site.pair, poisoned: site.poisoned, ...row });
  console.log(site.network.slice(PAGE.length), rows.map((row) => `${row.checker} ${row.error ? "NO ANSWER" : "ok"}`).join(", "));
  await new Promise((resolve) => setTimeout(resolve, PAUSE_MS));
}
await browser.close();

const day = new Date().toISOString().slice(0, 10);
const out = new URL(`../results/${day}-answers.json`, import.meta.url);
await mkdir(new URL("./", out), { recursive: true });
await writeFile(out, `${JSON.stringify({ measuredOn: day, page: PAGE, answers }, null, 1)}\n`);
console.log(`Saved ${answers.length} answers to results/${day}-answers.json`);
