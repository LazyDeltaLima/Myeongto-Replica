// Scrolling of the 干员调配 overlay (screens/loadout.js): the selected card stays in view, the card view's drawer makes
// room on the deck's left.

import { useEffect, useLayoutEffect, useRef } from '../../../vendor/hooks.module.js';

/**
 * @param {{ deckRef: { current: HTMLElement | null }, gridRef: { current: HTMLElement | null }, view: string, drawer: boolean, selId: string | null, hasBase: boolean }} props
 */
export function useDeckScroll({ deckRef, gridRef, view, drawer, selId, hasBase }) {
  // keep the selected card in view (the list scrolls down, the deck sideways)
  useEffect(() => {
    const el = (view === 'deck' ? deckRef : gridRef).current?.querySelector(`[data-chess="${selId}"]`);
    if (el && typeof el.scrollIntoView === 'function') el.scrollIntoView({ block: 'nearest', inline: 'nearest' });
  }, [selId]);
  // the drawer: the deck makes room on its left (.has-drawer) and scrolls by the same width, so nothing jumps; the
  // selected card then comes into view beside the drawer (scroll-padding-left)
  const drawerW = useRef(0);
  const wasDrawer = useRef(false);
  useLayoutEffect(() => {
    const d = deckRef.current;
    const open = view === 'deck' && drawer && hasBase;
    if (d && open !== wasDrawer.current) {
      if (open) drawerW.current = /** @type {HTMLElement | null | undefined} */ (d.parentElement?.querySelector('.lo-drawer'))?.offsetWidth || 0;
      d.scrollLeft += open ? drawerW.current : -drawerW.current;
    }
    wasDrawer.current = open;
    if (d && open) d.querySelector(`[data-chess="${selId}"]`)?.scrollIntoView?.({ block: 'nearest', inline: 'nearest' });
  }, [drawer, selId, view]);
}
