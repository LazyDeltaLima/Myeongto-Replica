// server/text.js — cleaning of the text players send: names (net.js), chat lines (local-patch.js), feedback
// (local-feedback.js).

// DEL and the C1 controls, the soft hyphen, zero-width & bidi controls, BOM
const INVISIBLE = '\\u007f-\\u009f\\u00ad\\u200b-\\u200f\\u2028-\\u202e\\u2060-\\u206f\\ufeff';
const STRIP_RE = new RegExp(`[\\u0000-\\u001f${INVISIBLE}]`, 'g');
/** The same, except tab and newline (a text of several lines). */
export const STRIP_KEEP_LINES_RE = new RegExp(`[\\u0000-\\u0008\\u000b-\\u001f${INVISIBLE}]`, 'g');
export const LONE_SURROGATE_RE = /[\ud800-\udbff](?![\udc00-\udfff])|(?<![\ud800-\udbff])[\udc00-\udfff]/g;

/**
 * One line of printable text: control / invisible characters and lone surrogates out, whitespace collapsed, trimmed, cut
 * to `max` code points; null when nothing printable is left.
 * @param {unknown} raw @param {number} max
 * @returns {string | null}
 */
export function cleanLine(raw, max) {
  if (typeof raw !== 'string') return null;
  let s = raw.normalize('NFC').replace(LONE_SURROGATE_RE, '').replace(/\s+/g, ' ').replace(STRIP_RE, '').replace(/ {2,}/g, ' ').trim();
  s = [...s].slice(0, max).join('').trim();
  return s.length > 0 ? s : null;
}
