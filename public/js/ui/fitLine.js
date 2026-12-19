// Unity's bestFit on one line, for a Text the official prefab marks bestFit: the font shrinks until the line fits its box.
// Two users: the briefing's text_tips (screens/briefing.js: not under 9 px, then it wraps — `is-wrap`) and the 自选编队
// card's name (ui/diyCard.js, txt_char_name bestFit 1–18: down to 6 px, never wrapped or cut). Measured after each
// render, on resize and once the page's fonts are in; the box's own CSS size is the start every time.
// fitLines is the client's other fit, Torappu.UI.MultilineBestFit (a script beside the Text, which turns bestFit off):
// the text wraps in its box and the font goes down one whole size at a time from its own until the wrapped lines fit
// the box's height (_DecreaseFind / _CheckSuitable, confirmed in the official client). One user: the bond popup's member
// names (ui/bondStrip.js, char_name_text 112.39×35.52 at 16).

import { useLayoutEffect } from '../../vendor/hooks.module.js';

/**
 * Fit `el`'s one line to its box now.
 * @param {HTMLElement} el
 * @param {{ min?: number, wrap?: boolean, step?: number }} [opts] `min` px; `wrap`: add `is-wrap` when even `min` overflows
 */
export function fitLine(el, { min = 9, wrap = true, step = 0.25 } = {}) {
  if (!el || typeof getComputedStyle !== 'function') return;
  if (wrap) el.classList.remove('is-wrap');
  el.style.fontSize = '';
  const cs = getComputedStyle(el);
  let fs = parseFloat(cs.fontSize) || 12;
  const room = () => el.clientWidth - parseFloat(cs.paddingLeft) - parseFloat(cs.paddingRight);
  const need = () => { const r = document.createRange(); r.selectNodeContents(el); return r.getBoundingClientRect().width; };
  for (let n = 0; n < 200 && need() > room() + 0.5 && fs > min; n++) { fs = Math.max(min, fs - step); el.style.fontSize = `${fs}px`; }
  if (wrap && need() > room() + 0.5) el.classList.add('is-wrap');
}

/**
 * fitLine on `ref.current` after every render whose `dep` changed, and on resize.
 * @param {{ current: HTMLElement|null }} ref
 * @param {unknown} dep
 * @param {{ min?: number, wrap?: boolean, step?: number }} [opts]
 */
export function useFitLine(ref, dep, opts) {
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el || typeof getComputedStyle !== 'function') return undefined;
    let live = true;
    const fit = () => { if (live) fitLine(el, opts); };
    fit();
    // a web font that arrives later draws the line at another width
    document.fonts?.ready?.then(fit, () => {});
    addEventListener('resize', fit);
    return () => { live = false; removeEventListener('resize', fit); };
  }, [dep]);
}

/**
 * MultilineBestFit on `el` now: the box is its CSS `max-height` (padding inside it, as the ink room some boxes keep);
 * a box without one (the CSS fallback look) has nothing to fit. Below one size the client's Text truncates the lines
 * that do not fit (vertical overflow Truncate); one size is the floor here.
 * @param {HTMLElement} el
 * @param {{ sizes?: number }} [opts] `sizes`: the box's font size in the official unit, so that a step is one whole size
 */
export function fitLines(el, { sizes = 16 } = {}) {
  if (!el || typeof getComputedStyle !== 'function') return;
  el.style.fontSize = '';
  const cs = getComputedStyle(el);
  const maxH = parseFloat(cs.maxHeight);
  if (!(maxH > 0)) return;
  const padY = parseFloat(cs.paddingTop) + parseFloat(cs.paddingBottom);
  const room = cs.boxSizing === 'border-box' ? maxH - padY - (parseFloat(cs.borderTopWidth) || 0) - (parseFloat(cs.borderBottomWidth) || 0) : maxH;
  const fs = parseFloat(cs.fontSize) || 12;
  const need = () => el.scrollHeight - padY; // whole px: the 1 px slack below
  for (let k = 1; k < sizes && need() > room + 1; k++) el.style.fontSize = `${fs * (sizes - k) / sizes}px`;
}

/**
 * A ref callback that fits each element it is given (fitLines), and refits every element matching `selector` on resize
 * and once the page's fonts are in (one listener for all). Give the element a key of its text so that new text mounts
 * a new element and fits again.
 * @param {string} selector
 * @param {{ sizes?: number }} [opts]
 * @returns {(el: HTMLElement | null) => void}
 */
export function fitLinesRef(selector, opts) {
  let wired = false;
  const all = () => { for (const el of /** @type {NodeListOf<HTMLElement>} */ (document.querySelectorAll(selector))) fitLines(el, opts); };
  return (el) => {
    if (!el) return;
    fitLines(el, opts);
    if (wired || typeof addEventListener !== 'function') return;
    wired = true;
    addEventListener('resize', all);
    document.fonts?.ready?.then(all, () => {});
  };
}
