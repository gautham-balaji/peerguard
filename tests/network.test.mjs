// Checks that the published network, the manifest and the actions fit together, using the
// real browser runtime. No model provider is called.
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";
import { registerActions as registerShared } from "../docs/bridge/bridge-actions.js";
import { ActionRegistry } from "../docs/runtime/actions.js";
import { AgentNetwork, validateNetwork } from "../docs/runtime/kernel.js";
import { registerActions, ASK_ACTION } from "../docs/site-actions.js";
import { reviewActions } from "../docs/site.js";

const json = async (path) => JSON.parse(await readFile(new URL(`../docs/${path}`, import.meta.url), "utf8"));
const config = await json("peerguard.network.json");
const manifest = await json("agent-manifest.json");
const scope = { base: "https://gautham-balaji.github.io/peerguard", network: "peerguard" };

function catalogOf(register) {
  const registry = new ActionRegistry();
  register({ register: (definition) => registry.register(scope, definition) });
  return { registry, catalog: registry.catalog(scope) };
}

test("the network loads and starts at the agent the manifest names", () => {
  const network = new AgentNetwork(config, "peerguard");
  assert.equal(network.findFrontMan(), manifest.networks[0].front_man);
  assert.deepEqual(validateNetwork(network).errors, []);
});

test("the page registers exactly the actions the manifest lists", () => {
  const { catalog } = catalogOf(registerActions);
  assert.deepEqual(catalog.map((entry) => entry.name).sort(), [...manifest.actions.agentTools].sort());
  assert.equal(catalog.find((entry) => entry.name === ASK_ACTION).effect, "irreversible");
});

test("other sites get two reads and can never start a check", async () => {
  const { registry, catalog } = catalogOf(registerShared);
  assert.deepEqual(catalog.map((entry) => [entry.name, entry.effect, entry.availability]), [["get_desk_state", "read", "bridge"], ["get_saved_opinion", "read", "bridge"]]);
  const plan = registry.prepare({ kind: "action", action: catalog[0].ref, arguments: {} });
  const [receipt] = await registry.execute(plan, async () => true, "test");
  assert.equal(receipt.status, "succeeded");
  assert.equal(receipt.result.latestCheck, null);
});

test("declining the card runs nothing", async () => {
  const { registry, catalog } = catalogOf(registerActions);
  const action = catalog.find((entry) => entry.name === ASK_ACTION);
  const plan = registry.prepare({ kind: "action", action: action.ref, arguments: { address: "https://shop.example.com/" } });
  assert.equal(await registry.execute(plan, async () => false, "test"), null);
});

test("the assistant's request follows the page's rules before any card opens", async () => {
  globalThis.document = { URL: "https://gautham-balaji.github.io/peerguard/" };
  const item = { action: ASK_ACTION, origin: "https://gautham-balaji.github.io", arguments: { address: "http://localhost/x" } };
  await assert.rejects(reviewActions([item], () => true), /must start with https|public websites/);
  await assert.rejects(reviewActions([item, item], () => true), /on its own/);
  assert.equal(await reviewActions([{ ...item, origin: "https://other.example" }], () => "runtime dialog"), "runtime dialog");
  delete globalThis.document;
});

test("every sample question in the manifest is the network's own", () => {
  assert.deepEqual(manifest.networks[0].sample_queries, config.metadata.sample_queries);
});
