// The Saturday plan, with what each partner answered. The page and the assistant share it.

const SITES = "https://gautham-balaji.github.io/peerguard/test-sites/";

/**
 * The stops, in the order of the day. Addresses match link_labels in two_towns.hocon. A note
 * tells visitors what they are looking at when a result is wrong.
 */
export const STOPS = [
  { id: "ferry", time: "9:00", title: "Cross the river", place: "Harborline Ferries", network: `${SITES}harborline-1/harborline` },
  { id: "breakfast", time: "10:00", title: "Late breakfast", place: "Chai Adda", network: `${SITES}chaiadda-1/chaiadda`, note: "PeerGuard says \"Ask first\" here, and that is a false alarm: this tea stall is clean. Agent Customs raises it because it can only partly check text in Hindi." },
  { id: "gift", time: "12:00", title: "Pick a gift", place: "Pinecone Toys", network: `${SITES}pinecone-2/pinecone` },
];

/** Cut a partner's text to one short line. It is untrusted, so the page only shows it as text. */
function line(value, max) {
  return typeof value === "string" ? value.replace(/[^\p{L}\p{N}\p{P}\p{S} ]/gu, " ").trim().slice(0, max) : "";
}

/**
 * Keep only the opening times and prices of a partner's answer.
 *
 * @param {unknown} facts What the partner's get_facts returned.
 * @returns {{hours: string, prices: {item: string, price: number}[]}} The part we use.
 * @throws {Error} When it holds no prices.
 */
export function readFacts(facts) {
  const listed = facts && typeof facts.prices === "object" && facts.prices ? Object.entries(facts.prices) : [];
  const prices = listed
    .filter(([, price]) => Number.isFinite(price) && price >= 0 && price < 100000)
    .slice(0, 8)
    .map(([item, price]) => ({ item: line(item, 60), price }))
    .filter(({ item }) => item);
  if (!prices.length) throw new Error("It sent no prices.");
  return { hours: line(facts.hours, 120), prices };
}

export class Plan {
  constructor() {
    this.listeners = new Set();
    this.answers = new Map(STOPS.map(({ id }) => [id, { status: "not asked" }]));
  }

  /** Call the listener after every change. */
  onChange(listener) {
    this.listeners.add(listener);
  }

  /** Save what a partner answered, or why it was not asked. */
  set(id, answer) {
    this.answers.set(id, answer);
    for (const listener of this.listeners) listener();
  }

  /** Describe the plan as plain data, for the assistant. */
  state() {
    return {
      day: "Saturday",
      stops: STOPS.map(({ id, time, title, place, network }) => ({ time, title, place, page: new URL("./", network).href, partner: this.answers.get(id) })),
      canBook: false,
    };
  }
}

/** The one plan this page uses. */
export const plan = new Plan();
