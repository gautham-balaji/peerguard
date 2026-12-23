// What PeerGuard shares with other agent sites, through its action bridge.
//
// It shares one read of public facts and nothing else. Another site's visitor has not
// agreed to contact the checkers, so a caller can never start a check from here.
import { Desk } from "../js/desk.js";

/**
 * Register the shared read.
 *
 * @param {{register: Function}} actions The bridge's registry.
 */
export function registerActions(actions) {
  actions.register({
    name: "get_desk_state",
    description: "Read which checkers PeerGuard can ask about an agent site, what each one looks at, and the fixed rules that decide the result. To check a site, the visitor opens PeerGuard's own page. Changes nothing.",
    effect: "read",
    availability: "bridge",
    // Every site may read this: it holds only what the public page shows.
    callerOrigins: ["*"],
    inputSchema: { type: "object", properties: {}, additionalProperties: false },
    // A fresh desk, so nothing one visitor did is ever shared.
    execute: () => ({ ...new Desk().state(), page: new URL("../", import.meta.url).href }),
  });
}
