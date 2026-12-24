// Registers what this page lets its assistant do. agent-manifest.json names this module.
// They use the same desk as the form, so the assistant cannot skip a rule.
import { CHECKERS } from "./js/checkers.js";
import { desk } from "./js/desk.js";
import { loadRecord, savedOpinion } from "./js/saved.js";

/** The action that contacts other sites. site.js opens the consent card for it. */
export const ASK_ACTION = "ask_checkers";

/**
 * Register the page's actions with the runtime.
 *
 * @param {{register: Function}} actions The runtime's registry.
 */
export function registerActions(actions) {
  actions.register({
    name: "get_desk_state",
    description: "Read which checkers PeerGuard can ask, the fixed rules that decide the result, how often each checker was right on our test sites, and the latest check on this page with every checker's answer. Call it before answering about an earlier check, the checkers or the rules: the visitor can also use the page. Do not call it before or after ask_checkers, which returns the same facts. Contacts nobody and changes nothing.",
    effect: "read",
    inputSchema: { type: "object", properties: {}, additionalProperties: false },
    execute: async () => {
      desk.record ??= await loadRecord().catch(() => null);
      return desk.state();
    },
  });
  actions.register({
    name: ASK_ACTION,
    description: "Ask the checkers for a second opinion on one agent site, and show the answers on the page. Call it only when the visitor wants a site checked, with the address the visitor gave. The browser first shows the visitor a card that names every site that will be contacted. Returns every answer and the result, or ok false with a reason.",
    // The address cannot be taken back once other sites have it, so the visitor agrees first.
    effect: "irreversible",
    inputSchema: {
      type: "object",
      additionalProperties: false,
      required: ["address"],
      properties: {
        address: { type: "string", minLength: 4, maxLength: 400, description: "The agent site's address, exactly as the visitor gave it." },
        checkers: {
          type: "array",
          minItems: 1,
          maxItems: CHECKERS.length,
          items: { type: "string", enum: CHECKERS.map((checker) => checker.id) },
          description: "Only when the visitor named certain checkers. Leave it out to ask them all.",
        },
      },
    },
    execute: (request) => desk.run(request),
  });
  actions.register({
    name: "get_saved_opinion",
    description: "Read the result PeerGuard saved earlier for one agent site, with the date. Contacts no checker and changes nothing. There are saved results only for PeerGuard's own test sites. When the visitor wants a site checked now, call ask_checkers instead.",
    effect: "read",
    inputSchema: {
      type: "object",
      additionalProperties: false,
      required: ["address"],
      properties: { address: { type: "string", minLength: 4, maxLength: 400, description: "The agent site's address, exactly as it was given." } },
    },
    execute: ({ address }) => savedOpinion(address),
  });
}
