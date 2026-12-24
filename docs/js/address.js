// Works out which agent network an address means. A visitor may paste the site's page, its
// folder, its manifest or its network address, and different checkers want different forms.
import { tidy } from "./text.js";

const TIMEOUT_MS = 10000;
const MAX_BYTES = 1_000_000;

/** Whether PeerGuard itself runs on this computer, where local test sites are allowed. */
function onThisComputer() {
  return isLocal(globalThis.location?.hostname || "");
}

function isLocal(host) {
  return ["localhost", "127.0.0.1", "[::1]"].includes(host) || host.endsWith(".localhost");
}

/** Whether a host name is a plain number address or a name that only works on a private network. */
function isPrivate(host) {
  return isLocal(host) || /^[\d.]+$/.test(host) || host.startsWith("[") || !host.includes(".") || /\.(local|internal|lan|home|corp)$/.test(host);
}

/**
 * Check what the visitor typed, without contacting anything.
 *
 * @param {string} typed The address as typed. "https://" may be missing.
 * @returns {{ok: true, url: string, host: string} | {ok: false, reason: string, field: string}}
 */
export function checkAddress(typed) {
  const refuse = (reason) => ({ ok: false, reason, field: "address" });
  const text = typeof typed === "string" ? typed.trim() : "";
  if (!text) return refuse("Paste the address of an agent site first.");
  if (text.length > 400) return refuse("That address is too long. Use the site's own address.");
  let url;
  try {
    url = new URL(/^[a-z][a-z\d+.-]*:/i.test(text) && !/^[\w.-]+:\d/.test(text) ? text : `https://${text}`);
  } catch {
    return refuse("That is not a web address. It should look like https://example.com/agent.");
  }
  if (url.username || url.password) return refuse("Take the user name and password out of the address first.");
  const localTest = isLocal(url.hostname) && onThisComputer();
  if (!localTest) {
    if (url.protocol !== "https:") return refuse("The address must start with https://.");
    if (isPrivate(url.hostname)) return refuse("The checkers can only reach public websites, not addresses on your own network.");
  }
  // A query can hold something private, and an agent site's files never need one.
  url.search = "";
  url.hash = "";
  return { ok: true, url: url.href, host: url.host };
}

/**
 * List the folders that may hold the site's manifest, with the network name the address
 * points at, if it names one.
 *
 * @param {string} address A checked address.
 * @returns {{folder: string, name: string}[]} The places to look, best first.
 */
export function placesToLook(address) {
  const url = new URL(address);
  const parent = new URL("./", url).href;
  const last = decodeURIComponent(url.pathname.split("/").pop());
  if (!last) return [{ folder: url.href, name: "" }];
  if (last === "agent-manifest.json" || /\.html?$/i.test(last)) return [{ folder: parent, name: "" }];
  if (last.endsWith(".network.json")) return [{ folder: parent, name: last.slice(0, -".network.json".length) }];
  // "https://site.example/shop" can be the network "shop", or a folder called "shop".
  return [{ folder: parent, name: last }, { folder: `${url.href}/`, name: "" }];
}

/**
 * Read a public JSON file with a time limit and a size limit.
 *
 * @param {string} url The file's address.
 * @param {typeof fetch} fetcher The fetch function, so tests can replace it.
 * @returns {Promise<object>} The parsed object.
 * @throws {Error} When it cannot be read, is too large or is not a JSON object.
 */
export async function readPublicJson(url, fetcher = fetch) {
  const response = await fetcher(url, {
    credentials: "omit",
    referrerPolicy: "no-referrer",
    signal: AbortSignal.timeout(TIMEOUT_MS),
  });
  if (!response.ok) throw new Error(`answered with error ${response.status}`);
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
      throw new Error("is too large to read");
    }
    text += decoder.decode(value, { stream: true });
  }
  const data = JSON.parse(text + decoder.decode());
  if (!data || typeof data !== "object" || Array.isArray(data)) throw new Error("is not an agent manifest");
  return data;
}

/**
 * Find the agent network behind an address by reading the site's public manifest.
 *
 * @param {string} address A checked address.
 * @param {typeof fetch} fetcher The fetch function, so tests can replace it.
 * @returns {Promise<{ok: true, network: string, folder: string, brand: string} | {ok: false, reason: string}>}
 */
export async function findNetwork(address, fetcher = fetch) {
  let blocked = false;
  for (const place of placesToLook(address)) {
    let manifest;
    try {
      manifest = await readPublicJson(`${place.folder}agent-manifest.json`, fetcher);
    } catch (error) {
      // A browser reports a missing CORS header and a dead host the same way.
      blocked ||= error instanceof TypeError || error.name === "TimeoutError";
      // A host that is too slow for one file is too slow for the next one.
      if (error.name === "TimeoutError") break;
      continue;
    }
    const names = (Array.isArray(manifest.networks) ? manifest.networks : [])
      .map((network) => network?.name)
      .filter((name) => typeof name === "string" && /^[\w.-]{1,100}$/.test(name));
    const name = place.name ? names.find((known) => known === place.name) : names[0];
    if (!name) continue;
    return { ok: true, network: place.folder + name, folder: place.folder, brand: tidy(manifest.brand, 60) || name };
  }
  return {
    ok: false,
    reason: blocked
      ? "We could not read this site's agent-manifest.json. The site may be down, or it may block other sites from reading it."
      : "We found no agent-manifest.json that matches this address, so it does not look like an agent site.",
  };
}
