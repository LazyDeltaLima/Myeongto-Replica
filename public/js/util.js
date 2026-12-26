// public/js/util.js — the small helpers the page's modules share: class names, text of a time or a size, files, base64url.
// No imports, so any module can read it (render/util.js holds the drawing code's).

/** The names joined into a class attribute: arrays of names are flattened, falsy values left out. @param {...unknown} p */
export const cx = (...p) => p.flat().filter(Boolean).join(' ');

/** A text with something in it, else null. @param {unknown} v @returns {string | null} */
export const str = (v) => (typeof v === 'string' && v ? v : null);

/** @param {number} ms @returns {Promise<void>} */
export const sleep = (ms) => new Promise((resolve) => { setTimeout(resolve, ms); });

/** Whether a media query matches now; false where the window cannot tell. @param {any} win any: a window, or a test's stand-in @param {string} q */
export const mediaMatches = (win, q) => { try { return !!win.matchMedia?.(q)?.matches; } catch { return false; } };

// ---- text of a time or a size -----------------------------------------------------------------------------------

/** @param {number} n */
export const pad2 = (n) => String(n).padStart(2, '0');

/** m:ss of a span. @param {number} ms */
export const mmss = (ms) => { const s = Math.max(0, Math.floor(ms / 1000)); return `${Math.floor(s / 60)}:${pad2(s % 60)}`; };

/** hh:mm:ss of a wall time, UTC (the report's lines: diag.js, ui/perfHud.js). @param {number} ms */
export const utcClock = (ms) => { const d = new Date(ms); return `${pad2(d.getUTCHours())}:${pad2(d.getUTCMinutes())}:${pad2(d.getUTCSeconds())}`; };

/** A size in whole MB, at least 1. @param {number} bytes */
export const wholeMb = (bytes) => Math.max(1, Math.round(bytes / 1048576));

// ---- files and share codes --------------------------------------------------------------------------------------

/**
 * Save `text` as a download. Silent no-op when the browser refuses downloads.
 * @param {string} filename @param {string} text
 */
export function downloadText(filename, text) {
  try {
    const url = URL.createObjectURL(new Blob([text], { type: 'application/json' }));
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 4000);
  } catch { /* ignore */ }
}

/**
 * Read a picked file as text (`File.text()`, with a FileReader fallback for older Safari).
 * @param {File} file @returns {Promise<string>}
 */
export function readFileText(file) {
  if (typeof file?.text === 'function') return file.text();
  return new Promise((resolve, reject) => {
    const fr = new FileReader();
    fr.onload = () => resolve(String(fr.result ?? ''));
    fr.onerror = () => reject(fr.error || new Error('read failed'));
    fr.readAsText(file);
  });
}

/** `stronghold-<what>-20261003-1245.json`: the name of a saved list, in local time. @param {string} what @param {Date} [now] */
export const exportFilename = (what, now = new Date()) =>
  `stronghold-${what}-${now.getFullYear()}${pad2(now.getMonth() + 1)}${pad2(now.getDate())}-${pad2(now.getHours())}${pad2(now.getMinutes())}.json`;

/** @param {Uint8Array} bytes */
export const toB64url = (bytes) => {
  let bin = '';
  for (let i = 0; i < bytes.length; i++) bin += String.fromCharCode(bytes[i]);
  return btoa(bin).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
};

/** @param {string} s @returns {Uint8Array<ArrayBuffer>} */
export const fromB64url = (s) => {
  const bin = atob(s.replace(/-/g, '+').replace(/_/g, '/'));
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out;
};
