// Starts the assistant inside the page. Adapted from the agentify-website template in
// cognizant-ai-labs/agentic-web (Apache 2.0): the confirmation for a check is PeerGuard's
// own consent card, the same one the form opens.
import { askConsent } from "./js/consent.js";
import { desk } from "./js/desk.js";
import { addFallback } from "./js/turns.js";
import { ASK_ACTION } from "./site-actions.js";

const GREETING = "I can ask independent checkers about an agent site and explain where they disagree. Give me an address, or ask what each checker looks at.";

/** Whether the chat still needs the visitor's own AI provider key. */
function needsKey(engine) {
  return !engine.mockLLM && !engine.publisherFundedLLM && (!engine.byokKey || engine.byokKey === "demo");
}

/** Put focus back in the chat when a closed card left it nowhere. */
function keepFocusInChat() {
  if (document.activeElement === document.body || document.activeElement === null) {
    document.querySelector("#ns-input")?.focus();
  }
}

/**
 * Ask the visitor before an action the assistant wants to run.
 *
 * @param {object[]} items The actions waiting, each with action, origin and arguments.
 * @param {Function} fallback The runtime's own dialog, for any other action.
 * @returns {Promise<boolean>} True when the visitor agreed.
 * @throws {Error} The reason, when the page's own rules refuse the request.
 */
export async function reviewActions(items, fallback) {
  const own = items.filter((item) => item.action === ASK_ACTION && item.origin === new URL(document.URL).origin);
  if (!own.length) return fallback(items);
  if (items.length > 1) throw new Error("Nothing ran. A check needs its own card, so ask for it on its own.");
  const plan = desk.plan(own[0].arguments);
  if (!plan.ok) throw new Error(plan.reason);
  const agreed = await askConsent(plan);
  keepFocusInChat();
  return agreed;
}

async function start() {
  const status = document.querySelector("#assistant-status");
  const base = new URL("./", import.meta.url).href;
  try {
    const { boot } = await import("./runtime/index.js");
    const { engine } = await boot("#agent-app", {
      originUrl: base,
      sandboxWorkerUrl: new URL("runtime/sandbox-worker.js", base).href,
    });
    const runtimeDialog = engine.onActionConfirm;
    engine.onActionConfirm = (items) => reviewActions(items, runtimeDialog);
    addFallback(engine, desk, {
      offer: (address) => { document.querySelector("#address").value = address.slice(0, 400); },
      say: (text) => { if (status.textContent !== text) status.textContent = text; },
    });
    if (needsKey(engine)) {
      status.textContent = "The assistant needs your AI provider key. Add it in the model settings below.";
    } else {
      status.textContent = "The assistant is ready.";
      const first = document.querySelector("#ns-msgs .ns-msg.bot");
      if (first) first.textContent = GREETING;
    }
  } catch (error) {
    // The page must keep working without the assistant.
    status.textContent = "The assistant could not load. You can still use the page directly.";
    console.error("The assistant did not start", error);
  }
}

// Node tests import this file without a page.
if (typeof window !== "undefined") await start();
