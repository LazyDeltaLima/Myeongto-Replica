// tools/gamedata-text.mjs — how a game text of the official tables becomes the text of data/: newlines, markup, numbers
// and blackboard placeholders. tools/build-data.mjs writes the Chinese texts with it, and tools/build-i18n.mjs finds a
// text's translation by making the same text again from the official table: both read these functions, so a data text and
// its key cannot differ.

/** Replace literal "\n" escape sequences used by skill texts with real newlines. */
export function unescapeNewlines(s) { return typeof s === 'string' ? s.replace(/\\n/g, '\n') : s; }

/**
 * Strip official rich-text markup (<@ba.vup>…</>, <$ba.sluggish>…</>, <color=…>) but keep literal
 * trigger labels such as <获得时> / <在场6名…>.
 */
export function stripRich(s) {
  if (typeof s !== 'string') return s ?? null;
  return unescapeNewlines(s)
    .replace(/<[@$#][^<>]*>/g, '')
    .replace(/<\/>/g, '')
    .replace(/<\/?color[^<>]*>/gi, '')
    .replace(/<\/?[bi]>/gi, '');
}

/** Round away float noise; keep integers and huge values untouched. */
export function cleanNum(v) {
  if (typeof v !== 'number' || !Number.isFinite(v)) return v;
  if (Number.isInteger(v) || Math.abs(v) >= 1e6) return v;
  return Math.round(v * 1e6) / 1e6;
}

/** Format a number like the client's C#-style format strings ('0%', '0.0%', '0', '0.0'). */
export function formatValue(v, fmt) {
  if (typeof v !== 'number' || !Number.isFinite(v)) return String(v);
  if (!fmt) return String(cleanNum(v));
  const pct = fmt.endsWith('%');
  const core = pct ? fmt.slice(0, -1) : fmt;
  const decimals = core.includes('.') ? core.split('.')[1].length : 0;
  const x = pct ? v * 100 : v;
  const rounded = Math.sign(x) * Math.round(Math.abs(x) * 10 ** decimals + 1e-9) / 10 ** decimals;
  return rounded.toFixed(decimals) + (pct ? '%' : '');
}

/** A blackboard placeholder: {key}, {-key}, {key:0%} — groups: the sign, the key, the format. */
export const PLACEHOLDER = /\{(-?)([^{}:]+)(?::([^{}]+))?\}/g;

/**
 * Resolve {key}, {-key}, {key:0%} placeholders against a flattened blackboard (case-insensitive).
 * Unknown keys are kept verbatim and handed to `onUnresolved`.
 * @param {unknown} text @param {Record<string, number>} bb @param {Record<string, string>} [bbStr]
 * @param {((placeholder: string) => void) | null} [onUnresolved]
 */
export function resolvePlaceholders(text, bb, bbStr = {}, onUnresolved = null) {
  if (typeof text !== 'string') return text ?? null;
  const lower = new Map();
  for (const [k, v] of Object.entries(bb || {})) lower.set(k.toLowerCase(), v);
  const lowerStr = new Map();
  for (const [k, v] of Object.entries(bbStr || {})) lowerStr.set(k.toLowerCase(), v);
  return text.replace(PLACEHOLDER, (m, neg, key, fmt) => {
    const k = key.trim().toLowerCase();
    if (lowerStr.has(k) && (!lower.has(k) || !fmt)) return lowerStr.get(k);
    if (lower.has(k)) {
      const v = lower.get(k);
      return formatValue(neg ? -v : v, fmt);
    }
    onUnresolved?.(m);
    return m;
  });
}
