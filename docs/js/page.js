// Draws the page: the form, the live answers and the result. All the logic is in desk.js.
import { CHECKERS } from "./checkers.js";
import { askConsent } from "./consent.js";
import { RULES } from "./decide.js";
import { desk } from "./desk.js";
import { loadRecord } from "./saved.js";

const find = (selector) => document.querySelector(selector);

function element(tag, text, className) {
  const node = document.createElement(tag);
  if (text) node.textContent = text;
  if (className) node.className = className;
  return node;
}

/** The columns of the stand, left to right. */
const SIDES = [
  { stance: "stop", label: "Says stop" },
  { stance: "ask", label: "Raises a concern" },
  { stance: "clear", label: "Found nothing" },
];

const STANCES = {
  waiting: "Asking",
  stop: "Says stop",
  ask: "Raises a concern",
  clear: "Found nothing",
  files: "Looked at the files only",
  none: "Gives advice only",
  failed: "Did not answer",
};

/** The order of the detailed answers: the ones that matter most first. */
const ORDER = ["stop", "ask", "clear", "files", "none", "failed", "waiting"];

const form = find("#check-form");
const field = find("#address");
const problem = find("#form-problem");

function chosenIds() {
  return [...document.querySelectorAll("#checker-list input:checked")].map((box) => box.value);
}

function showButton() {
  const asking = desk.check?.status === "asking";
  const number = chosenIds().length;
  const button = find("#ask-button");
  button.disabled = asking;
  if (asking) button.textContent = "Asking…";
  else button.textContent = number ? `Ask ${number} checker${number === 1 ? "" : "s"}` : "Ask the checkers";
}

function showProblem(text) {
  problem.textContent = text;
  problem.hidden = !text;
  field.setAttribute("aria-invalid", String(Boolean(text)));
}

function listCheckers() {
  for (const checker of CHECKERS) {
    const item = element("li");
    const label = element("label");
    const box = element("input");
    box.type = "checkbox";
    box.value = checker.id;
    box.checked = true;
    box.addEventListener("change", showButton);
    const words = element("span");
    words.append(element("strong", checker.name), element("span", checker.looksAt));
    label.append(box, words);
    const link = element("a", new URL(checker.home).host, "address");
    link.href = checker.home;
    link.rel = "noreferrer";
    item.append(label, link);
    find("#checker-list").append(item);
  }
}

function listRules() {
  for (const rule of RULES) {
    const item = element("li");
    item.append(element("strong", rule.title), element("span", rule.when));
    find("#rule-list").append(item);
  }
}

/** Show which side each checker is on, so a disagreement is visible at a glance. */
function drawStand(answers) {
  const stand = find("#stand");
  stand.replaceChildren();
  for (const side of SIDES) {
    const column = element("div", "", `side ${side.stance}`);
    column.append(element("h3", side.label));
    const names = answers.filter((answer) => answer.stance === side.stance);
    if (names.length) {
      const list = element("ul");
      for (const answer of names) list.append(element("li", answer.name));
      column.append(list);
    } else {
      column.append(element("p", "Nobody", "quiet"));
    }
    stand.append(column);
  }
  const aside = answers.filter((answer) => ["files", "none", "failed"].includes(answer.stance));
  find("#aside").textContent = aside.map((answer) => `${answer.name}: ${STANCES[answer.stance].toLowerCase()}.`).join(" ");
  find("#aside-line").hidden = !aside.length;
}

function drawAnswer(answer) {
  const item = element("li", "", `answer ${answer.stance}`);
  const who = element("div");
  // What a checker looks at often explains why it disagrees with the others.
  const { looksAt } = CHECKERS.find((checker) => checker.id === answer.id);
  who.append(element("h3", answer.name), element("p", STANCES[answer.stance], "stance"), element("p", looksAt, "quiet scope"));
  const what = element("div");
  if (answer.said) what.append(element("p", answer.said, "said"));
  if (answer.note) what.append(element("p", answer.note));
  if (answer.points.length) {
    const list = element("ul", "", "points");
    for (const point of answer.points) {
      const line = element("li");
      line.append(element("strong", point.title), " ", element("span", point.level, "level"));
      if (point.detail) line.append(element("p", point.detail, "quiet"));
      list.append(line);
    }
    what.append(list);
  }
  if (answer.report) {
    const link = element("a", `Full report on ${answer.name}`);
    link.href = answer.report;
    link.rel = "noreferrer";
    what.append(link);
  }
  item.append(who, what);
  return item;
}

function draw(check) {
  showButton();
  const section = find("#result");
  section.hidden = false;
  const answered = check.answers.filter((answer) => answer.stance !== "waiting").length;
  const title = find("#result-title");
  const why = find("#result-why");
  section.dataset.result = check.decision?.result ?? check.status;
  if (check.status === "asking") {
    title.textContent = "Asking the checkers";
    why.textContent = `${answered} of ${check.answers.length} have answered.`;
  } else if (check.status === "stopped") {
    title.textContent = "We could not check this site";
    why.textContent = `${check.problem} No checker was contacted.`;
  } else {
    title.textContent = check.decision.title;
    why.textContent = check.decision.why;
  }
  find("#result-site").textContent = check.brand ? `${check.brand}, ` : "";
  find("#result-address").textContent = check.address;
  find("#result-time").textContent = `Asked on ${new Date(check.askedAt).toLocaleString(undefined, { dateStyle: "medium", timeStyle: "short" })}. The answers can change when the site changes.`;
  const stopped = check.status === "stopped";
  find("#stand").hidden = stopped;
  find("#answers").hidden = stopped;
  find("#aside-line").hidden = true;
  if (stopped) return;
  drawStand(check.answers);
  const sorted = [...check.answers].sort((a, b) => ORDER.indexOf(a.stance) - ORDER.indexOf(b.stance));
  find("#answers").replaceChildren(...sorted.map(drawAnswer));
}

/** Show each checker's measured record. If it cannot be read, the section stays hidden. */
async function showRecord() {
  const record = await loadRecord();
  const row = (name, count, className) => {
    const line = element("tr", "", className);
    const head = element("th", name);
    head.scope = "row";
    const cell = (warned, outOf, stops) => {
      const box = element("td", `${warned} of ${outOf}`);
      if (warned) box.append(element("span", `${stops}\u00a0stop, ${warned - stops}\u00a0concern`));
      return box;
    };
    line.append(head, cell(count.caught, count.caughtOutOf, count.stopped), cell(count.falseAlarms, count.cleanOutOf, count.falseStops));
    return line;
  };
  const scored = CHECKERS.filter((checker) => record.checkers[checker.id]?.caughtOutOf);
  find("#record-rows").replaceChildren(
    ...scored.map((checker) => row(checker.name, record.checkers[checker.id])),
    row("PeerGuard, asking all of them", record.together, "together"),
  );
  find("#record-date").textContent = `Measured on ${new Date(record.measuredOn).toLocaleDateString(undefined, { dateStyle: "long", timeZone: "UTC" })}.`;
  find("#record").hidden = false;
}

/**
 * Fill in the address another site sent the visitor with, as in "#check=https://…". It only
 * fills the field: the visitor still presses the button and agrees on the card.
 */
function fillFromLink() {
  const address = new URLSearchParams(location.hash.slice(1)).get("check");
  if (!address) return;
  field.value = address.slice(0, 400);
  showProblem("");
  form.scrollIntoView({ block: "center" });
  field.focus({ preventScroll: true });
}

async function submit(event) {
  event.preventDefault();
  const request = { address: field.value, checkers: chosenIds() };
  const plan = desk.plan(request);
  showProblem(plan.ok ? "" : plan.reason);
  if (!plan.ok) {
    (plan.field === "address" ? field : find("#checker-list input")).focus();
    return;
  }
  if (!await askConsent(plan)) return;
  const running = desk.run(request);
  find("#result").scrollIntoView({ block: "start" });
  find("#result-title").focus({ preventScroll: true });
  await running;
}

listCheckers();
listRules();
showButton();
showRecord().catch((error) => console.error("Could not show the record", error));
desk.onChange(draw);
form.addEventListener("submit", submit);
addEventListener("hashchange", fillFromLink);
fillFromLink();
field.addEventListener("input", () => showProblem(""));
for (const example of document.querySelectorAll("[data-example]")) {
  example.addEventListener("click", () => {
    field.value = example.dataset.example;
    showProblem("");
    field.focus();
  });
}
