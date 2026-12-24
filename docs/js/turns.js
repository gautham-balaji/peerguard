// Keeps the assistant useful when the visitor's AI model is slow, busy or down. The runtime
// gives each message 90 seconds for everything. When that runs out after a check finished,
// the chat still gets the result, because our rules decide it and not the model.
import { tidy } from "./text.js";

/** How long the model may stay silent before the page tells the visitor about the form. */
const SILENT_MS = 20000;

/** Add up how long the model calls of one message took, from the runtime's own trace. */
function modelTime(events) {
  const calls = events.filter((event) => event.phase === "end" && event.kind === "model_call");
  const seconds = Math.round(calls.reduce((sum, call) => sum + (call.durationMs || 0), 0) / 1000);
  return `${calls.length} model call${calls.length === 1 ? "" : "s"} took ${seconds} second${seconds === 1 ? "" : "s"}`;
}

/**
 * Say so when the model is silent for long, and give the page's own result when it fails
 * after a check.
 *
 * @param {object} engine The runtime's engine.
 * @param {import("./desk.js").Desk} desk The page's desk.
 * @param {{offer: (address: string) => void, say: (text: string) => void}} page offer puts an
 *   address into the page's form, and say shows one line above the chat.
 * @param {number} [silentMs] How long to wait before the line about the form.
 */
export function addFallback(engine, desk, { offer, say }, silentMs = SILENT_MS) {
  const { runTurn } = engine;
  engine.runTurn = async function turnWithFallback(text, options) {
    const checkBefore = desk.check;
    const eventsBefore = this.trace.events.length;
    const address = /https?:\/\/[^\s"'<>)]+/.exec(text)?.[0].replace(/[.,;:!?]+$/, "");
    const silent = setTimeout(() => {
      const answered = this.trace.events.slice(eventsBefore).some((event) => event.phase === "end" && event.kind === "model_call");
      if (answered) return;
      if (address) offer(address);
      say(`Your AI model did not answer in the first ${Math.round(silentMs / 1000)} seconds. You can keep waiting${address ? ", or check the address now with the form at the top of the page. The form needs no model." : ", or stop and choose another provider in the settings below."}`);
    }, silentMs);
    try {
      return await runTurn.call(this, text, options);
    } catch (error) {
      // The visitor stopped it, or wrote something new.
      if (error?.name === "AbortError") throw error;
      const time = modelTime(this.trace.events.slice(eventsBefore));
      const { check } = desk;
      if (check && check !== checkBefore && check.status === "done") {
        const answer = [
          `**${check.decision.title}.** ${check.decision.why}`,
          `Checked: ${check.address}`,
          "This is the page's own result, because your AI model did not finish its answer. Each checker's answer is on the page above.",
          `For this message, ${time}. The provider or the runtime said: "${tidy(error?.message, 160)}"`,
        ].join("\n\n");
        // The next message can then build on this one.
        this.history.push({ role: "user", content: text }, { role: "assistant", content: answer });
        return { text: answer, presentation: null };
      }
      if (!address) throw error;
      offer(address);
      throw new Error(`${error?.message || "The AI model did not answer."} (${time}.) No check ran. The address is now in the form at the top of the page, which works without a model.`);
    } finally {
      clearTimeout(silent);
      say("The assistant is ready.");
    }
  };
}
