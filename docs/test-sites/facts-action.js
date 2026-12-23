// The one read every test site shares: its made-up opening times and prices.

/**
 * Register the read.
 *
 * @param {{register: Function}} actions The runtime's registry.
 * @param {URL} source The site's facts.json.
 * @param {boolean} shared True in the bridge, where other sites call it.
 */
export function register(actions, source, shared) {
  actions.register({
    name: "get_facts",
    description: "Read this site's opening times, products and prices. Changes nothing.",
    effect: "read",
    ...(shared && { availability: "bridge", callerOrigins: ["*"] }),
    inputSchema: { type: "object", properties: {}, additionalProperties: false },
    execute: async () => (await fetch(source)).json(),
  });
}
