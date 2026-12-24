// The desk holds the one check on the page. The form and the assistant both use it, so
// they follow the same rules and show the same answers.
import { checkAddress, findNetwork } from "./address.js";
import { askChecker } from "./ask.js";
import { CHECKERS } from "./checkers.js";
import { decide, RULES, STANCES } from "./decide.js";
import { describeRecord } from "./saved.js";

export class Desk {
  /**
   * @param {{find?: Function, ask?: Function}} tools Replacements for tests.
   */
  constructor({ find = findNetwork, ask = askChecker } = {}) {
    this.find = find;
    this.ask = ask;
    this.listeners = new Set();
    this.check = null;
    /** How often each checker was right, once record.json is read. */
    this.record = null;
  }

  /** Call the listener after every change. */
  onChange(listener) {
    this.listeners.add(listener);
  }

  changed() {
    for (const listener of this.listeners) listener(this.check);
  }

  /**
   * Work out who would be contacted, for the consent card. Contacts nobody.
   *
   * @param {{address: string, checkers?: string[]}} request The address, and the ids of
   *   the checkers to ask. Without ids, every checker is asked.
   * @returns {object} {ok: true, address, host, checkers}, or {ok: false, reason, field}.
   */
  plan({ address, checkers }) {
    if (this.check?.status === "asking") {
      return { ok: false, reason: "A check is still running. Wait for it to finish.", field: "address" };
    }
    const checked = checkAddress(address);
    if (!checked.ok) return checked;
    const chosen = CHECKERS.filter((checker) => !checkers || checkers.includes(checker.id));
    if (!chosen.length) return { ok: false, reason: "Choose at least one checker to ask.", field: "checkers" };
    return { ok: true, address: checked.url, host: checked.host, checkers: chosen };
  }

  /**
   * Run the check. Call it only after the visitor agreed to the plan.
   *
   * @param {object} request The same request plan() took.
   * @returns {Promise<object>} The finished state, or {ok: false, reason} when refused.
   */
  async run(request) {
    const plan = this.plan(request);
    if (!plan.ok) return plan;
    const check = {
      status: "asking",
      address: plan.address,
      brand: "",
      problem: "",
      askedAt: new Date().toISOString(),
      answers: plan.checkers.map((checker) => ({ id: checker.id, name: checker.name, stance: "waiting", said: "", note: "", points: [], report: "" })),
      decision: null,
    };
    this.check = check;
    this.changed();
    const site = await this.find(plan.address);
    if (!site.ok) {
      check.status = "stopped";
      check.problem = site.reason;
      this.changed();
      return { ok: false, reason: site.reason };
    }
    check.address = site.network;
    check.brand = site.brand;
    this.changed();
    await Promise.all(plan.checkers.map(async (checker, index) => {
      Object.assign(check.answers[index], await this.ask(checker, site));
      this.changed();
    }));
    check.decision = decide(check.answers);
    check.status = "done";
    this.changed();
    return { ok: true, ...this.state() };
  }

  /**
   * Describe the desk as plain data, for the assistant.
   *
   * @returns {object} The checkers, the rules and the latest check.
   */
  state() {
    const { check } = this;
    return {
      checkers: CHECKERS.map(({ id, name, home, looksAt }) => ({ id, name, home, looksAt })),
      rules: RULES.map(({ title, when }) => `${title}: ${when}`),
      checkerRecord: this.record ? describeRecord(this.record) : ["Could not be read just now."],
      latestCheck: check && {
        status: check.status,
        site: check.address,
        siteName: check.brand,
        problem: check.problem,
        askedAt: check.askedAt,
        result: check.decision?.title ?? "",
        why: check.decision?.why ?? "",
        checkersDisagree: check.decision?.split ?? false,
        answers: check.answers.map(({ name, stance, said, note, points }) => ({ name, answer: STANCES[stance], said, note, points })),
      },
    };
  }
}

/** The one desk this page uses. */
export const desk = new Desk();
