// What this demo shares with other agent sites: the public plan, and nothing a visitor did.
import { Plan } from "../js/plan.js";

/**
 * Register the shared read.
 *
 * @param {{register: Function}} actions The bridge's registry.
 */
export function registerActions(actions) {
  actions.register({
    name: "get_plan",
    description: "Read the Saturday plan: each stop's time, place and page. Changes nothing.",
    effect: "read",
    availability: "bridge",
    callerOrigins: ["*"],
    inputSchema: { type: "object", properties: {}, additionalProperties: false },
    execute: () => new Plan().state(),
  });
}
