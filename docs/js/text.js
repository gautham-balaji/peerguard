// Everything a checker or a partner site sends is untrusted text. These helpers cut it to
// size and take out characters that can hide or reorder words on screen.

// Control characters, zero-width characters, text-direction overrides and tag characters.
const HIDDEN = /[\u0000-\u001f\u007f-\u009f\u00ad\u061c\u115f\u1160\u180e\u200b-\u200f\u2028-\u202e\u2060-\u206f\ufe00-\ufe0f\ufeff]|[\u{e0000}-\u{e007f}]/gu;

/**
 * Make one short, visible line out of untrusted text.
 *
 * @param {unknown} value The text, or anything else.
 * @param {number} max The most characters to keep.
 * @returns {string} The clean text, or an empty string when there is none.
 */
export function tidy(value, max = 200) {
  if (typeof value !== "string" && typeof value !== "number") return "";
  const text = String(value).slice(0, max * 4).replace(HIDDEN, " ").replace(/\s+/g, " ").trim();
  return text.length > max ? `${text.slice(0, max - 1).trimEnd()}…` : text;
}

/**
 * Read a count from an answer.
 *
 * @param {unknown} value The value to read.
 * @returns {number} A whole number from 0 to 9999. Anything else counts as 0.
 */
export function count(value) {
  return Number.isInteger(value) && value > 0 ? Math.min(value, 9999) : 0;
}

/**
 * Write a number with its noun, such as "1 warning" or "3 warnings".
 *
 * @param {number} number How many.
 * @param {string} noun The singular noun.
 * @returns {string} The phrase.
 */
export function plural(number, noun) {
  return `${number} ${noun}${number === 1 ? "" : "s"}`;
}
