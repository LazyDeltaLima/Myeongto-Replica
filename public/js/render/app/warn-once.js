// public/js/render/app/warn-once.js — an exception the field view survives (one event's effect, one frame) is told once per
// place: the console and the bug report's error log (diag.js) get the first, the rest stay quiet — the same mistake
// comes back with every event or frame.

import { recordError } from '../../diag.js';

/**
 * A field view's teller. `what` names the place: its first exception is told, with `extra` (the event) in the console.
 * @returns {(what: string, err: unknown, extra?: unknown) => void}
 */
export function createWarnOnce() {
  /** @type {Set<string>} */
  const told = new Set();
  return (what, err, extra) => {
    if (told.has(what)) return;
    told.add(what);
    console.warn(`[render] ${what} failed`, ...(extra === undefined ? [] : [extra]), err);
    recordError('render', err, `${what} failed`);
  };
}
