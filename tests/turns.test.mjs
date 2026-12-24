import assert from "node:assert/strict";
import test from "node:test";
import { decide } from "../docs/js/decide.js";
import { addFallback } from "../docs/js/turns.js";
import { TraceBus } from "../docs/runtime/trace.js";

const SLOW = new DOMException("The agents did not finish within the 90 seconds each message gets.", "TimeoutError");

/** An engine whose turn runs the given steps, with the page's fallback around it. */
function page(turn, silentMs) {
  const engine = { trace: new TraceBus(), history: [], runTurn: turn };
  const desk = { check: null };
  const offered = [];
  const said = [];
  addFallback(engine, desk, { offer: (address) => offered.push(address), say: (text) => said.push(text) }, silentMs);
  return { engine, desk, offered, said };
}

const finished = () => ({ status: "done", address: "https://shop.example.com/agent", decision: decide([{ name: "Agent Customs", stance: "stop" }, { name: "Glassbox", stance: "clear" }]) });

test("an answer from the model is passed on unchanged", async () => {
  const { engine } = page(async () => ({ text: "Fine." }));
  assert.deepEqual(await engine.runTurn("Hello"), { text: "Fine." });
  assert.equal(engine.history.length, 0);
});

test("when the model runs out of time after a check, the chat gives the page's own result", async () => {
  const { engine, desk, offered } = page(async function run() {
    this.trace.end(this.trace.start("model_call"));
    desk.check = finished();
    this.trace.fail(this.trace.start("model_call"), SLOW);
    throw SLOW;
  });
  const { text } = await engine.runTurn("Check https://shop.example.com/agent");
  assert.match(text, /^\*\*Don't connect\.\*\* Agent Customs reports a serious safety problem/);
  assert.match(text, /Checked: https:\/\/shop\.example\.com\/agent/);
  assert.match(text, /2 model calls took 0 seconds/);
  assert.match(text, /90 seconds each message gets/);
  assert.deepEqual(engine.history.map((turn) => turn.role), ["user", "assistant"]);
  assert.deepEqual(offered, []);
});

test("an older check is never given as the answer to a new message", async () => {
  const { engine, desk, offered } = page(async () => { throw SLOW; });
  desk.check = finished();
  await assert.rejects(engine.runTurn("What about https://other.example.com/agent?"), /No check ran/);
  assert.deepEqual(offered, ["https://other.example.com/agent"]);
  await assert.rejects(engine.runTurn("Which checkers do you ask?"), (error) => error === SLOW);
});

test("a check that did not finish gives no result", async () => {
  const { engine, desk } = page(async () => { desk.check = { status: "stopped", decision: null }; throw SLOW; });
  await assert.rejects(engine.runTurn("Check my site"), (error) => error === SLOW);
});

test("a message the visitor stopped stays stopped", async () => {
  const stop = new DOMException("Stopped", "AbortError");
  const { engine, desk } = page(async () => { desk.check = finished(); throw stop; });
  await assert.rejects(engine.runTurn("Check https://a.example"), (error) => error === stop);
});

const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

test("a silent model brings a line about the form, and the line goes when the turn ends", async () => {
  const { engine, offered, said } = page(async () => { await wait(40); return { text: "Late." }; }, 10);
  await engine.runTurn("Check https://shop.example.com/agent, please");
  assert.deepEqual(offered, ["https://shop.example.com/agent"]);
  assert.match(said[0], /did not answer in the first.*form at the top/);
  assert.equal(said.at(-1), "The assistant is ready.");
});

test("a model that answered is not called silent, however long the visitor reads the card", async () => {
  const { engine, offered, said } = page(async function run() {
    this.trace.end(this.trace.start("model_call"));
    await wait(40);
    return { text: "Done." };
  }, 10);
  await engine.runTurn("Check https://shop.example.com/agent");
  assert.deepEqual(offered, []);
  assert.deepEqual(said, ["The assistant is ready."]);
});
