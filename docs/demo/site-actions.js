// Registers what this page lets its assistant do. agent-manifest.json names this module.
import { plan } from "./js/plan.js";

/**
 * Register the page's read with the runtime.
 *
 * @param {{register: Function}} actions The runtime's registry.
 */
export function registerActions(actions) {
  actions.register({
    name: "get_plan",
    description: "Read the Saturday plan: each stop's time, place and page, the prices this page already read, and why a partner was not contacted. Contacts nobody and changes nothing.",
    effect: "read",
    inputSchema: { type: "object", properties: {}, additionalProperties: false },
    execute: () => plan.state(),
  });
}
