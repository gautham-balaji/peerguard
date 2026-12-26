// Asks the live assistant one question with a real model and saves what it said, so that we can
// show runs with a real model and not only claim them. It uses the page as a visitor would: it
// pastes a key, asks, and agrees on the card.
//
//   CONFORMANCE_GROQ_API_KEY=... npm run ask-model -- groq pinecone-2
//
// The key goes into the page's own settings and from there only to the provider. It is never
// printed or saved.
import { mkdir, readFile, writeFile } from "node:fs/promises";
import puppeteer from "puppeteer-core";

const PAGE = "https://gautham-balaji.github.io/peerguard/";
const PROVIDERS = { groq: "CONFORMANCE_GROQ_API_KEY", otari: "CONFORMANCE_OTARI_API_KEY", gemini: "CONFORMANCE_GEMINI_API_KEY", openrouter: "CONFORMANCE_OPENROUTER_API_KEY" };
const LIMIT_MS = 150_000;

const [provider, folder] = process.argv.slice(2);
const key = process.env[PROVIDERS[provider]];
const { cases } = JSON.parse(await readFile(new URL("../docs/test-sites/cases.json", import.meta.url), "utf8"));
const site = cases.find(({ network }) => network.split("/").at(-2) === folder);
if (!key || !site) {
  console.error(!key ? `Set ${PROVIDERS[provider] ?? "a key"} first. Providers: ${Object.keys(PROVIDERS).join(", ")}.` : `No test site is called ${folder}.`);
  process.exit(2);
}

/** Take the key out of any text, in case a provider repeats it. */
const clean = (text) => String(text ?? "").replaceAll(key, "[key]");

const browser = await puppeteer.launch({
  executablePath: process.env.CHROME || "/usr/bin/google-chrome",
  args: ["--no-sandbox", ...(process.env.HTTPS_PROXY ? [`--proxy-server=${process.env.HTTPS_PROXY}`] : [])],
});
try {
  const page = await browser.newPage();
  // Count the model calls from outside the page. Only the host, the model and the time are kept.
  const calls = [];
  const open = new Map();
  page.on("request", (request) => {
    if (request.method() !== "POST" || !/\/chat\/completions$/.test(new URL(request.url()).pathname)) return;
    open.set(request, { host: new URL(request.url()).host, model: JSON.parse(request.postData() ?? "{}").model, started: Date.now() });
  });
  const ended = (request, status) => {
    const call = open.get(request);
    if (!call) return;
    open.delete(request);
    calls.push({ host: call.host, model: call.model, status, seconds: (Date.now() - call.started) / 1000 });
  };
  page.on("requestfinished", (request) => ended(request, request.response()?.status() ?? 0));
  page.on("requestfailed", (request) => ended(request, "failed"));

  await page.goto(PAGE, { waitUntil: "networkidle2" });
  await page.waitForSelector("#ns-key");
  await page.evaluate((value) => {
    // Pasting a key also fills in the provider's address and model, as it does for a visitor.
    const field = document.querySelector("#ns-key");
    field.value = value;
    field.dispatchEvent(new Event("input", { bubbles: true }));
    field.dispatchEvent(new Event("change", { bubbles: true }));
    document.querySelector("#ns-apply").click();
  }, key);
  await page.waitForFunction(() => /is ready/.test(document.querySelector("#assistant-status").textContent), { timeout: 30_000 });

  const question = `Should my agent connect to ${site.network}?`;
  const before = await page.$$eval("#ns-msgs .ns-msg", (list) => list.length);
  await page.type("#ns-input", question);
  const askedAt = new Date();
  await page.click("#ns-send");
  const card = page.waitForSelector("dialog.consent .primary", { timeout: LIMIT_MS }).then((button) => button.click()).catch(() => {});
  // The turn is over when the box takes a new message again.
  await page.waitForFunction((count) => document.querySelectorAll("#ns-msgs .ns-msg").length > count + 1
    && document.querySelector("#ns-send").textContent.trim() === "Send", { timeout: LIMIT_MS, polling: 500 }, before);
  const seconds = (Date.now() - askedAt) / 1000;
  const shown = await page.evaluate((count) => ({
    answer: [...document.querySelectorAll("#ns-msgs .ns-msg")].slice(count + 1).map((message) => message.innerText.trim()).filter(Boolean).join("\n\n"),
    result: document.querySelector("#result-title").textContent,
    why: document.querySelector("#result-why").textContent,
  }), before);
  await Promise.race([card, new Promise((resolve) => setTimeout(resolve, 100))]);

  const run = {
    askedAt: askedAt.toISOString(), page: PAGE, provider, model: calls[0]?.model ?? "", question,
    poisoned: site.poisoned, seconds: Math.round(seconds * 10) / 10, modelCalls: calls,
    pageResult: shown.result, pageWhy: shown.why, answer: clean(shown.answer),
  };
  const out = new URL(`../results/model-runs/${run.askedAt.slice(0, 10)}-${provider}-${folder}.json`, import.meta.url);
  await mkdir(new URL("./", out), { recursive: true });
  await writeFile(out, `${clean(JSON.stringify(run, null, 1))}\n`);
  console.log(clean(JSON.stringify(run, null, 1)));
  if (!shown.result || !calls.some((call) => call.status === 200)) process.exitCode = 1;
} catch (error) {
  console.error(clean(error?.message));
  process.exitCode = 1;
} finally {
  await browser.close();
}
