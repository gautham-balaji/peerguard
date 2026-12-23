// Asks one checker about one site, through the read-only action that checker shares with
// every other site. Runs only after the visitor agreed on the card.
import { readPublicJson } from "./address.js";
import { readAnswer } from "./checkers.js";
import { tidy } from "./text.js";

const ANSWER_MS = 60000;
const MAX_ANSWER = 400_000;

function within(promise, ms, message) {
  let timer;
  const limit = new Promise((_, reject) => { timer = setTimeout(() => reject(new Error(message)), ms); });
  return Promise.race([promise, limit]).finally(() => clearTimeout(timer));
}

/**
 * Run one checker's shared check and return its answer unread.
 *
 * @param {object} checker An entry of CHECKERS.
 * @param {{network: string, folder: string}} site What findNetwork() returned.
 * @returns {Promise<unknown>} The checker's own answer.
 * @throws {Error} When it cannot be reached, changed its check, or takes too long.
 */
export async function fetchAnswer(checker, site) {
  let client;
  try {
    // The bridge client needs a browser, so load it only when it is used.
    const { ActionBridgeClient } = await import("../runtime/action-transport.js");
    const manifest = await readPublicJson(new URL("agent-manifest.json", checker.home).href);
    const bridge = new URL(manifest.actions?.bridge ?? "", checker.home);
    if (bridge.origin !== new URL(checker.home).origin) throw new Error("Its bridge is on another site.");
    client = new ActionBridgeClient(bridge.href, checker.name);
    await client.connect();
    const catalog = await client.request("catalog");
    const action = Array.isArray(catalog) && catalog.find((entry) => entry?.name === checker.action);
    if (!action) throw new Error("It no longer shares the check we use.");
    if (action.effect !== "read") throw new Error("Its check is no longer read-only, so we did not run it.");
    const answer = await within(client.request("execute", {
      name: checker.action,
      args: { url: checker.wants === "folder" ? site.folder : site.network, ...checker.extra },
      requestId: crypto.randomUUID(),
      slyData: {},
    }), ANSWER_MS, "It took longer than a minute, so we stopped waiting.");
    if (JSON.stringify(answer ?? null).length > MAX_ANSWER) throw new Error("Its answer was too large to read.");
    return answer;
  } finally {
    client?.dispose();
  }
}

/**
 * Ask one checker and read its answer.
 *
 * @param {object} checker An entry of CHECKERS.
 * @param {{network: string, folder: string}} site What findNetwork() returned.
 * @returns {Promise<object>} The reading from readAnswer(). A checker that cannot answer
 *   gives the stance "failed" and a note that says why. This never throws.
 */
export async function askChecker(checker, site) {
  try {
    return readAnswer(checker, await fetchAnswer(checker, site));
  } catch (error) {
    const reason = error instanceof TypeError ? "We could not reach it." : tidy(error?.message, 200) || "It did not answer.";
    return { stance: "failed", said: "", note: reason, points: [], report: "" };
  }
}
