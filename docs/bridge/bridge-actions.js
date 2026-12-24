// What PeerGuard shares with other agent sites, through its action bridge.
//
// It shares two reads of public facts and nothing else. Another site's visitor has not
// agreed to contact the checkers, so a caller can never start a check from here.
import { Desk } from "../js/desk.js";
import { loadRecord, savedOpinion } from "../js/saved.js";

/**
 * Register the shared reads.
 *
 * @param {{register: Function}} actions The bridge's registry.
 */
export function registerActions(actions) {
  actions.register({
    name: "get_desk_state",
    description: "Read which checkers PeerGuard can ask about an agent site, what each one looks at, how often each was right on our test sites, and the fixed rules that decide the result. To check a site, the visitor opens PeerGuard's own page. Changes nothing.",
    effect: "read",
    availability: "bridge",
    // Every site may read this: it holds only what the public page shows.
    callerOrigins: ["*"],
    inputSchema: { type: "object", properties: {}, additionalProperties: false },
    // A fresh desk, so nothing one visitor did is ever shared.
    execute: async () => {
      const desk = new Desk();
      desk.record = await loadRecord().catch(() => null);
      return { ...desk.state(), page: new URL("../", import.meta.url).href };
    },
  });
  actions.register({
    name: "get_saved_opinion",
    description: "Read the result PeerGuard saved earlier for one agent site: the result, why, each checker's answer and the date. Contacts no checker and changes nothing. PeerGuard has saved results only for its own test sites. For any other site it returns found false, and the visitor can run a check on PeerGuard's own page.",
    effect: "read",
    availability: "bridge",
    // The same facts are in the public opinions.json.
    callerOrigins: ["*"],
    inputSchema: {
      type: "object",
      additionalProperties: false,
      required: ["address"],
      properties: { address: { type: "string", minLength: 4, maxLength: 400, description: "The agent site's address, exactly as it was given." } },
    },
    execute: ({ address }) => savedOpinion(address),
  });
}
