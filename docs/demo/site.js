// Draws the timetable, starts the planner, and puts PeerGuard in front of every partner.
import { plan, readFacts, STOPS } from "./js/plan.js";
import { addPeerGuard } from "./peerguard-gate.js";

const GREETING = "I can plan your Saturday and ask the ferry, the tea stall and the toy shop about times and prices. You see PeerGuard's second opinion before I contact any of them.";
const find = (selector) => document.querySelector(selector);

function element(tag, text, className) {
  const node = document.createElement(tag);
  if (text) node.textContent = text;
  if (className) node.className = className;
  return node;
}

/**
 * Read a partner's opening times and prices through the read it shares with other sites.
 * No model is involved, so this works without a key.
 *
 * @param {object} engine The runtime's engine.
 * @param {object} gate What addPeerGuard() returned.
 * @param {object} stop One of STOPS.
 */
async function getPrices(engine, gate, stop) {
  plan.set(stop.id, { status: "asking" });
  try {
    await gate.ask({ label: stop.place, address: stop.network, message: "None. This page only reads the opening times and prices the partner shares." });
    const session = await engine.resolveRemote(stop.network, [], null, engine.top.manifest, engine.top.base);
    const shared = engine.actions.catalog({ base: session.base, network: session.network.name });
    const read = shared.find((action) => action.name === "get_facts" && action.effect === "read");
    if (!read) throw new Error("It shares no prices with other sites.");
    const call = engine.actions.prepare({ kind: "action", action: read.ref, arguments: {} });
    const [receipt] = await engine.actions.execute(call, async () => true, crypto.randomUUID());
    if (receipt.status !== "succeeded") throw new Error("It did not answer.");
    plan.set(stop.id, { status: "answered", ...readFacts(receipt.result) });
  } catch (error) {
    const opinion = gate.results.get(stop.network);
    const reasons = {
      refused: `PeerGuard's result is "${opinion?.title}". ${opinion?.why}`,
      unavailable: "PeerGuard didn't answer, and we contact no partner without its second opinion.",
      declined: "You chose not to contact it.",
    };
    plan.set(stop.id, {
      status: "no prices",
      heading: error.code in reasons ? "Not contacted" : "No prices",
      reason: reasons[error.code] ?? error.message,
    });
  }
}

function drawStop(stop, ask) {
  const answer = plan.answers.get(stop.id);
  const row = element("li", "", "stop");
  const what = element("div");
  const place = element("p", "", "place");
  const link = element("a", stop.place);
  link.href = new URL("./", stop.network).href;
  place.append(link);
  what.append(element("h3", stop.title), place);
  if (stop.note) what.append(element("p", stop.note, "note"));
  const side = element("div");
  if (answer.status === "answered") {
    const table = element("table");
    for (const { item, price } of answer.prices) {
      const line = element("tr");
      line.append(element("td", item), element("td", String(price)));
      table.append(line);
    }
    side.append(table, element("p", `${answer.hours}.`));
  } else {
    if (answer.reason) side.append(element("p", answer.heading, "refused"), element("p", answer.reason));
    const button = element("button", answer.status === "asking" ? "Asking…" : answer.reason ? "Ask again" : "Get prices", answer.reason ? "again" : "");
    button.type = "button";
    button.disabled = !ask || answer.status === "asking";
    button.setAttribute("aria-label", `${button.textContent}: ${stop.place}`);
    button.addEventListener("click", () => ask(stop));
    side.append(button);
  }
  row.id = `stop-${stop.id}`;
  row.append(element("time", stop.time), what, side);
  return row;
}

function draw(ask) {
  find("#stops").replaceChildren(...STOPS.map((stop) => drawStop(stop, ask)));
}

async function start() {
  const status = find("#assistant-status");
  const base = new URL("./", import.meta.url).href;
  draw(null);
  try {
    const { boot } = await import("./runtime/index.js");
    const { engine } = await boot("#agent-app", { originUrl: base, sandboxWorkerUrl: new URL("runtime/sandbox-worker.js", base).href });
    const gate = addPeerGuard(engine);
    const ask = async (stop) => {
      await getPrices(engine, gate, stop);
      // The button was replaced, so put focus back on the row's own button or link.
      (find(`#stop-${stop.id} button`) ?? find(`#stop-${stop.id} a`)).focus();
    };
    plan.onChange(() => draw(ask));
    draw(ask);
    const needsKey = !engine.mockLLM && !engine.publisherFundedLLM && (!engine.byokKey || engine.byokKey === "demo");
    status.textContent = needsKey ? "The planner needs your AI provider key. Add it in the model settings below. The buttons above work without one." : "The planner is ready.";
    const first = find("#ns-msgs .ns-msg.bot");
    if (!needsKey && first) first.textContent = GREETING;
  } catch (error) {
    status.textContent = "The planner could not load, so this page cannot contact its partners.";
    console.error("The planner did not start", error);
  }
}

// Node tests import this file without a page.
if (typeof window !== "undefined") await start();
