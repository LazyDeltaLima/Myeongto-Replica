// The tab title blinking that calls a player back to a hidden tab: a group formed in the 랜덤 매칭 queue
// (ui/matchQueue.js) and the host's call in the waiting room (ui/roomNudge.js; docs/rules/ui.md 「대기실 호출」). One
// blink at a time: every second the title swaps between the text and the page's own title, until the tab shows again
// or its owner stops it. A second owner's blink takes over the title (its text is the newer news); stopping by an owner
// that is no longer blinking does nothing, so one feature's end never stops the other's call.

/** @type {{ by: string, stop: () => string } | null} */
let current = null;

/**
 * Blink `text` in the tab title while the page is hidden (nothing on a shown page).
 * @param {string} text @param {string} [by] the owner (stopTitleFlash with the same name stops it)
 * @param {Document | null} [doc]
 */
export function flashTitle(text, by = 'queue', doc = globalThis.document ?? null) {
  if (!doc?.hidden) return;
  if (current?.by === by) return;
  const base = current ? current.stop() : doc.title;
  let on = true;
  doc.title = text;
  const timer = setInterval(() => { on = !on; doc.title = on ? text : base; }, 1000);
  const onVis = () => { if (!doc.hidden) stopTitleFlash(); };
  doc.addEventListener('visibilitychange', onVis);
  current = { by, stop: () => { clearInterval(timer); doc.removeEventListener('visibilitychange', onVis); doc.title = base; return base; } };
}

/**
 * Stop the blink and put the page's title back — only `by`'s when an owner is given.
 * @param {string} [by]
 */
export function stopTitleFlash(by) {
  if (!current || (by != null && current.by !== by)) return;
  current.stop();
  current = null;
}

/** Whether a blink runs (its owner's, when given; tests). @param {string} [by] */
export const titleFlashing = (by) => !!current && (by == null || current.by === by);
