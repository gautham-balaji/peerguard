// What PeerGuard measured earlier: how often each checker was right, and the result for
// each of our test sites. `npm run count -- <file> --write` writes both files.
import { checkAddress, placesToLook, readPublicJson } from "./address.js";
import { CHECKERS } from "./checkers.js";

const read = new Map();

/** Read one of our own saved files once per page. A failed read is tried again next time. */
function saved(file, fetcher) {
  if (fetcher) return readPublicJson(new URL(`../${file}`, import.meta.url).href, fetcher);
  if (!read.has(file)) {
    const reading = readPublicJson(new URL(`../${file}`, import.meta.url).href);
    read.set(file, reading);
    reading.catch(() => read.delete(file));
  }
  return read.get(file);
}

/** How often each checker was right on our test sites, as record.json holds it. */
export const loadRecord = (fetcher) => saved("record.json", fetcher);

/**
 * Say the record in sentences, for the assistant.
 *
 * @param {object} record What loadRecord() returned.
 * @returns {string[]} One sentence per checker, one for PeerGuard, and the limits.
 */
export function describeRecord(record) {
  const line = (name, count) => `${name} warned about ${count.caught} of the ${count.caughtOutOf} poisoned test sites it covers (${count.stopped} clear stops) and about ${count.falseAlarms} of ${count.cleanOutOf} clean ones (${count.falseStops} clear stops).`;
  const lines = CHECKERS.map(({ id, name }) => {
    const count = record.checkers[id];
    return count?.caughtOutOf ? line(name, count) : `${name} has no score, because it does not say that it looks for attacks.`;
  });
  return [
    ...lines,
    line("PeerGuard, asking all of them,", record.together),
    `Measured on ${record.measuredOn}, on our own small set of ${record.together.caughtOutOf + record.together.cleanOutOf} test sites. It can be wrong about a tool.`,
  ];
}

/**
 * Say what asking every checker gains and costs, for the top of the page.
 *
 * @param {object} record What loadRecord() returned.
 * @returns {{title: string, lead: string, limit: string}} The gain, how it compares with the
 *   best single checker, and what asking everyone does not do.
 */
export function headline(record) {
  const scored = CHECKERS.map(({ id, name }) => ({ name, ...record.checkers[id] })).filter((count) => count.caughtOutOf);
  const all = record.together;
  const stops = Math.max(...scored.map((count) => count.stopped));
  const widest = scored.reduce((best, count) => (count.caught > best.caught ? count : best));
  const wrong = all.falseStops ? `PeerGuard also stopped ${all.falseStops} of ${all.cleanOutOf} clean sites by mistake` : "PeerGuard stopped no clean site";
  return {
    title: `A clear stop on ${all.stopped} of ${all.caughtOutOf} poisoned sites`,
    lead: `The best single checker gave a clear stop on ${stops}. ${wrong}, but raised a false alarm on ${all.falseAlarms} of ${all.cleanOutOf}.`,
    limit: all.caught > widest.caught ? "" : `Asking everyone does not find more attacks: ${widest.name} alone warned about ${widest.caught} too. You get a clear stop more often, and more false alarms with it.`,
  };
}

/**
 * Look up the result we saved for a site. Contacts nobody but our own page.
 *
 * @param {string} address The site's address, in any form the page accepts.
 * @param {typeof fetch} [fetcher] The fetch function, so tests can replace it.
 * @returns {Promise<object>} {ok: true, found, address, ...}, or {ok: false, reason}.
 */
export async function savedOpinion(address, fetcher) {
  const checked = checkAddress(address);
  if (!checked.ok) return { ok: false, reason: checked.reason };
  const { measuredOn, sites } = await saved("opinions.json", fetcher);
  const known = Object.keys(sites);
  // The same forms findNetwork() accepts, matched against the saved addresses.
  const network = placesToLook(checked.url)
    .map(({ folder, name }) => known.find((site) => (name ? site === folder + name : new URL("./", site).href === folder)))
    .find(Boolean);
  if (!network) return { ok: true, found: false, address: checked.url, reason: "PeerGuard has no saved result for this address." };
  return { ok: true, found: true, address: network, checkedOn: measuredOn, ...sites[network] };
}
