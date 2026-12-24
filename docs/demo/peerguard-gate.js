// PeerGuard's gate for agent sites. Copy this one file into your site, next to runtime/.
//
//   import { addPeerGuard } from "./peerguard-gate.js";
//   const { engine } = await boot("#agent-app", { ... });
//   addPeerGuard(engine);
//
// From then on, before your site contacts a partner's agent network:
//   1. The visitor sees one card with the partner's full address and the whole message. The
//      runtime's own card shows only the first 140 characters.
//   2. When the visitor agrees, the gate reads PeerGuard's list of saved results. It reads the
//      whole list and looks on this page, so PeerGuard is never told which partner you ask about.
//   3. "Don't connect" ends the call. So does a list that cannot be read. For any other result
//      the visitor decides.
// This is plain code, so a model cannot skip it or change the result.
//
// It covers agent networks, not MCP servers: those keep the runtime's own card. It works with
// the browser runtime of https://github.com/cognizant-ai-labs/agentic-web (checked with 4eff5fc).
// If your site sends a Content-Security-Policy, allow PeerGuard's origin in connect-src.
// Apache 2.0, https://github.com/gautham-balaji/peerguard

const PEERGUARD = "https://gautham-balaji.github.io/peerguard/";
const TIMEOUT_MS = 15000;
const MAX_BYTES = 1_000_000;
const MAX_MESSAGE = 4000;
const RESULTS = ["stop", "ask", "clear", "few"];
// Characters that can hide words or change their order on screen.
const HIDDEN = /[\u0000-\u0008\u000b-\u001f\u007f-\u009f\u00ad\u061c\u115f\u1160\u180e\u200b-\u200f\u2028-\u202e\u2060-\u206f\ufeff]|[\u{e0000}-\u{e007f}]/gu;

/** Turn untrusted text into text that is safe to read on a card. */
function plain(value, max = 300) {
  const text = typeof value === "string" ? value.replace(HIDDEN, " ").trim() : "";
  return text.length > max ? `${text.slice(0, max)}… (${text.length - max} more characters)` : text;
}

/**
 * The one spelling of a network's address: the folder the runtime reads, then the network's
 * name. Another spelling of a partner's address must not hide its saved result.
 */
function addressOf(url, base) {
  const { origin, pathname } = new URL(url, base && `${base}/`);
  const parts = pathname.split("/").filter(Boolean).map((part) => {
    try {
      return encodeURIComponent(decodeURIComponent(part));
    } catch {
      return part;
    }
  });
  // The runtime reads "https://shop.example/net/" as the network "net" in the folder "net".
  if (parts.length && pathname.endsWith("/")) parts.push(parts.at(-1));
  return `${origin}/${parts.join("/")}`;
}

/**
 * Read PeerGuard's saved results, with a time limit and a size limit.
 *
 * @param {string} peerguard The folder PeerGuard is served from.
 * @param {typeof fetch} fetcher The fetch function, so tests can replace it.
 * @returns {Promise<{measuredOn: string, sites: object}>} The list.
 * @throws {Error} When it cannot be read or does not look like the list.
 */
export async function readSavedResults(peerguard = PEERGUARD, fetcher = fetch) {
  const response = await fetcher(new URL("opinions.json", peerguard).href, {
    credentials: "omit",
    referrerPolicy: "no-referrer",
    signal: AbortSignal.timeout(TIMEOUT_MS),
  });
  if (!response.ok) throw new Error(`PeerGuard answered with error ${response.status}.`);
  const reader = response.body.getReader();
  const decoder = new TextDecoder();
  let text = "";
  let size = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    size += value.byteLength;
    if (size > MAX_BYTES) {
      await reader.cancel();
      throw new Error("PeerGuard's list is too large to read.");
    }
    text += decoder.decode(value, { stream: true });
  }
  const list = JSON.parse(text + decoder.decode());
  if (!list || typeof list.sites !== "object" || !list.sites || !/^\d{4}-\d{2}-\d{2}$/.test(list.measuredOn)) {
    throw new Error("PeerGuard's list is not in the form this gate knows.");
  }
  return list;
}

/**
 * Look one partner up in the list.
 *
 * @param {object} list What readSavedResults() returned.
 * @param {string} address The partner network's address.
 * @returns {{result: string, title: string, why: string, checkedOn: string}} The
 *   saved result. "unknown" when PeerGuard has none for this address.
 */
export function lookUp(list, address) {
  const saved = Object.hasOwn(list.sites, address) ? list.sites[address] : null;
  if (!saved || !RESULTS.includes(saved.result)) {
    return { result: "unknown", title: "PeerGuard doesn't know this site", why: "It has no saved result for this address, so there is no second opinion yet.", checkedOn: "" };
  }
  return { result: saved.result, title: plain(saved.title, 60), why: plain(saved.why, 500), checkedOn: list.measuredOn };
}

function element(tag, text, className) {
  const node = document.createElement(tag);
  if (text) node.textContent = text;
  if (className) node.className = className;
  return node;
}

const STYLES = `
.peerguard-card { box-sizing: border-box; width: min(34rem, calc(100% - 2rem)); max-height: 90dvh; overflow: auto; padding: 1.75rem; border: 0; border-radius: 12px; background: #fff; color: #1b2436; font-size: 1rem; line-height: 1.5; box-shadow: 0 1px 3px rgb(16 28 52 / .3), 0 24px 60px rgb(16 28 52 / .35); }
.peerguard-card::backdrop { background: rgb(16 28 52 / .6); }
.peerguard-card h2 { margin: 0; font-size: 1.625rem; line-height: 1.15; letter-spacing: -.015em; }
.peerguard-card h2:focus { outline: none; }
.peerguard-card[data-result="stop"] h2, .peerguard-card[data-result="error"] h2 { color: #a3231a; }
.peerguard-card[data-result="ask"] h2 { color: #7a4d00; }
.peerguard-card p { margin: .75rem 0 0; }
.peerguard-card dl { margin: 1rem 0 0; padding: .875rem 1rem; border-radius: 8px; background: #f1f4f9; }
.peerguard-card dt { font-weight: 700; }
.peerguard-card dd { margin: 0; overflow-wrap: anywhere; white-space: pre-wrap; max-height: 9rem; overflow: auto; }
.peerguard-card dd + dt { margin-top: .625rem; }
.peerguard-card a { display: inline-flex; align-items: center; min-height: 44px; color: #1d4f91; }
.peerguard-card .peerguard-buttons { display: flex; flex-wrap: wrap; gap: .75rem; margin-top: 1.25rem; }
.peerguard-card button { min-height: 48px; padding: 0 1.25rem; border: 1px solid #525d70; border-radius: 8px; background: #fff; color: #1b2436; font-family: inherit; font-size: 1rem; font-weight: 700; cursor: pointer; }
.peerguard-card button.peerguard-main { border-color: #1d4f91; background: #1d4f91; color: #fff; }
.peerguard-card button:disabled { opacity: .6; cursor: progress; }
.peerguard-card button:focus-visible, .peerguard-card a:focus-visible { outline: 3px solid #1d4f91; outline-offset: 3px; }
`;

function addStyles() {
  if (document.querySelector("#peerguard-gate-styles")) return;
  const style = element("style", STYLES);
  style.id = "peerguard-gate-styles";
  document.head.append(style);
}

/**
 * Show the card and wait for the visitor.
 *
 * @param {object} partner {label, address, message}. The message is null when there is none.
 * @param {object} tools {list: the saved results or null, read: reads them, peerguard}.
 * @returns {Promise<{contact: boolean, opinion: object|null}>} Whether to contact the
 *   partner, and the opinion the visitor saw, if any.
 */
function showCard({ label, address, message }, { list, read, peerguard }) {
  addStyles();
  return new Promise((resolve) => {
    let opinion = null;
    const card = element("dialog", "", "peerguard-card");
    const title = element("h2");
    title.id = "peerguard-card-title";
    // The heading takes focus. Enter cannot press it, so a stray Enter agrees to nothing.
    title.tabIndex = -1;
    card.setAttribute("aria-labelledby", title.id);
    const details = element("dl");
    details.append(element("dt", "Partner"), element("dd", label), element("dd", address));
    // The runtime gives no message for a partner on this site's own origin.
    details.append(element("dt", "Message it would get"), element("dd", message === null ? "It can't be shown for this partner." : message || "(empty)"));
    const body = element("div");
    const buttons = element("div", "", "peerguard-buttons");
    const button = (text, main, press) => {
      const node = element("button", text, main ? "peerguard-main" : "");
      node.type = "button";
      node.addEventListener("click", press);
      return node;
    };
    const close = (answer) => () => card.close(answer);
    const draw = (heading, lines, choices) => {
      title.textContent = heading;
      body.replaceChildren(...lines);
      buttons.replaceChildren(...choices);
      if (card.open) title.focus();
    };

    const drawOpinion = () => {
      card.dataset.result = opinion.result;
      const lines = [element("p", opinion.why)];
      if (opinion.checkedOn) {
        const day = new Date(opinion.checkedOn).toLocaleDateString(undefined, { dateStyle: "long", timeZone: "UTC" });
        lines.push(element("p", `PeerGuard's saved result from ${day}. The site may have changed since.`));
      }
      if (opinion.result === "stop") lines.push(element("p", "This site doesn't contact a partner with this result."));
      if (opinion.result === "error") lines.push(element("p", "Without a second opinion, this site doesn't contact the partner."));
      const refused = ["stop", "error"].includes(opinion.result);
      if (opinion.result !== "error") {
        const link = element("a", "Check this partner on PeerGuard");
        link.href = `${peerguard}#check=${encodeURIComponent(address)}`;
        link.target = "_blank";
        link.rel = "noopener noreferrer";
        lines.push(link);
      }
      draw(opinion.title, lines, refused
        ? [button("Close", true, close("decline"))]
        : opinion.result === "clear"
          ? [button("Contact partner", true, close("contact")), button("Don't contact", false, close("decline"))]
          : [button("Don't contact", true, close("decline")), button("Contact anyway", false, close("contact"))]);
    };

    if (list) {
      opinion = lookUp(list, address);
      drawOpinion();
    } else {
      const ask = button("Ask PeerGuard first", true, async () => {
        ask.disabled = true;
        ask.textContent = "Asking PeerGuard…";
        try {
          opinion = lookUp(await read(), address);
        } catch (error) {
          console.error("PeerGuard's results could not be read", error);
          opinion = { result: "error", title: "PeerGuard didn't answer", why: "Its saved results could not be read just now.", checkedOn: "" };
        }
        // The visitor may have closed the card while it waited.
        if (card.open) drawOpinion();
      });
      draw(`Contact ${label}?`, [
        element("p", `First this site asks PeerGuard for a second opinion. That contacts ${new URL(peerguard).host}, which isn't told which partner this is about.`),
      ], [ask, button("Don't contact anyone", false, close("decline"))]);
    }
    card.append(title, body, details, buttons);
    // Escape closes the card too, without "contact".
    card.addEventListener("close", () => {
      card.remove();
      resolve({ contact: card.returnValue === "contact", opinion });
    });
    document.body.append(card);
    card.showModal();
    title.focus();
  });
}

/** Why a partner was not contacted: code is "refused", "unavailable" or "declined". */
function notContacted(code, reason) {
  return Object.assign(new Error(`Not contacted. ${reason}`), { code });
}

/**
 * Put PeerGuard in front of every partner network this engine can call.
 *
 * @param {object} engine What the runtime's boot() returned.
 * @param {object} [options] {peerguard: the folder PeerGuard is served from, show and fetcher:
 *   replacements for tests}.
 * @returns {{ask: Function, results: Map}} ask(partner) opens the card for a call your own
 *   page makes. results holds the last opinion on each address asked about in this visit.
 */
export function addPeerGuard(engine, { peerguard = PEERGUARD, show = showCard, fetcher = undefined } = {}) {
  const runtimeCard = engine.onConsent;
  const resolveRemote = engine.resolveRemote;
  const agreed = new Set();
  const results = new Map();
  let list = null;
  const read = async () => (list ??= await readSavedResults(peerguard, fetcher));

  /** Show the card. Returns only when the partner may be contacted, and throws otherwise. */
  async function ask({ label, address, message = null }) {
    const partner = { label: plain(label, 80) || new URL(address).host, address: addressOf(address), message: message === null ? null : plain(message, MAX_MESSAGE) };
    agreed.delete(partner.address);
    const { contact, opinion } = await show(partner, { list, read, peerguard });
    if (opinion) results.set(partner.address, opinion);
    // Checked here again, so no card can let a refused partner through.
    if (opinion?.result === "stop") throw notContacted("refused", `PeerGuard's saved result for ${partner.label} is "${opinion.title}": ${opinion.why} This site does not contact a partner with that result.`);
    if (opinion?.result === "error") throw notContacted("unavailable", "PeerGuard did not answer, and this site contacts no partner without its second opinion.");
    if (!contact || !opinion) throw notContacted("declined", `The visitor chose not to contact ${partner.label}.`);
    agreed.add(partner.address);
    return opinion;
  }

  // The runtime asks this before it contacts a partner on another origin. It gives the
  // partner's label and host, but not its full address, so find that in our own network.
  engine.onConsent = async (info) => {
    if (info.kind !== "network") return runtimeCard(info);
    const network = engine.top.network;
    const own = Object.entries(network.linkLabels || {})
      .map(([ref, label]) => ({ label, address: addressOf(ref, engine.top.base) }))
      .filter(({ label, address }) => label === info.peerLabel && new URL(address).host === info.peerOrigin);
    if (own.length !== 1) {
      // A partner that one of our partners wants to call. The visitor sees the message on the
      // runtime's card, and the next step below still asks PeerGuard about the exact address.
      return (await runtimeCard(info)) === "decline" ? "decline" : "allow";
    }
    await ask({ ...own[0], message: info.requestText });
    return "allow";
  };

  // The last step before the runtime reads a partner's files. It has the exact address, so
  // nothing gets past the gate, whatever label a partner network uses.
  engine.resolveRemote = async function gated(ref, chain, span, manifest, base = this.top.base) {
    const address = addressOf(ref, base);
    if (!agreed.has(address)) {
      await engine.askVisitor(() => ask({ label: this.top.network.linkLabels?.[ref] || new URL(address).pathname.split("/").pop(), address }));
    }
    return resolveRemote.call(this, ref, chain, span, manifest, base);
  };

  // One card at a time, also when your page and the assistant ask at the same moment.
  return { ask: (partner) => engine.askVisitor(() => ask(partner)), results };
}
