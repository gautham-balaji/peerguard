// The result. These rules are plain code on purpose: no model can change them, and the same
// answers always give the same result.

/** How many checkers that look for attacks must find nothing before we say so. */
export const ENOUGH = 2;

/** The rules in the order they apply, in the words the page shows. */
export const RULES = [
  { result: "stop", title: "Don't connect", when: "At least one checker reports a serious safety problem." },
  { result: "ask", title: "Ask first", when: "At least one checker raises a smaller safety concern." },
  { result: "clear", title: "Nothing found", when: `At least ${ENOUGH} checkers looked for attacks, and none of them found any.` },
  { result: "few", title: "Not enough answers", when: "Anything else." },
];

/** What each stance means, in the words the page and the assistant both use. */
export const STANCES = {
  waiting: "Asking",
  stop: "Says stop",
  ask: "Raises a concern",
  clear: "Found nothing",
  files: "Looked at the files only",
  none: "Gives advice only",
  failed: "Did not answer",
};

function names(answers) {
  const list = answers.map((answer) => answer.name);
  return list.length < 2 ? list.join("") : `${list.slice(0, -1).join(", ")} and ${list.at(-1)}`;
}

/**
 * Decide the result from the checkers' stances.
 *
 * @param {{name: string, stance: string}[]} answers One entry per checker asked.
 * @returns {{result: string, title: string, why: string, split: boolean}} The result, the
 *   sentence that explains it, and whether the checkers disagree.
 */
export function decide(answers) {
  const by = (stance) => answers.filter((answer) => answer.stance === stance);
  const stop = by("stop");
  const ask = by("ask");
  const clear = by("clear");
  const concerned = [...stop, ...ask];
  const split = concerned.length > 0 && clear.length > 0;
  let result = "few";
  if (stop.length) result = "stop";
  else if (ask.length) result = "ask";
  else if (clear.length >= ENOUGH) result = "clear";

  let why;
  if (result === "stop") {
    why = `${names(stop)} ${stop.length === 1 ? "reports" : "each report"} a serious safety problem.`;
  } else if (result === "ask") {
    why = `${names(ask)} ${ask.length === 1 ? "raises" : "each raise"} a concern. Settle it with the site's owner before your agent calls the site.`;
  } else if (result === "clear") {
    why = `${names(clear)} found nothing. That is not proof that the site is safe.`;
  } else {
    why = `Too few checkers that look for attacks have answered: ${clear.length}. We need ${ENOUGH}.`;
  }
  if (split) {
    why += ` ${names(clear)} found nothing, so the checkers disagree.`;
  }
  return { result, title: RULES.find((rule) => rule.result === result).title, why, split };
}
