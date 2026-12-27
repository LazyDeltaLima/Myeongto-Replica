// Keyboard of the 干员调配 overlay (screens/loadout.js): Esc and ←/→.

import { useEffect, useRef } from '../../../vendor/hooks.module.js';
import { data } from '../../data.js';
import { skinsStore, SKINS_KEY } from '../../ui/skins.js';
import { rosterOf, filterRoster } from '../../ui/loadoutModel.js';
import { loadoutStore, closeLoadout } from '../../ui/loadoutSync.js';

/** @import { DataJson } from '../../data.js' */

/**
 * The overlay's window key handler, on for as long as the overlay is.
 * @param {{ drawer: boolean, menu: 'filter' | 'more' | null, quick: 'skill' | 'module' | 'cult' | null, setDrawer: (v: boolean) => void, setMenu: (v: null) => void, setQuick: (v: null) => void }} layers the card view's layers
 * @param {(id: string) => DataJson} getChess
 * @param {(id: string) => DataJson} getBond
 */
export function useLoadoutKeys(layers, getChess, getBond) {
  // the card view's layers as the key handler reads them (set on every render)
  const ui = useRef(layers);
  ui.current = layers;
  // Esc closes; ←/→ browse the filtered roster (not while typing in the search field)
  useEffect(() => {
    /** @param {KeyboardEvent} e */
    const onKey = (e) => {
      if (e.ctrlKey || e.metaKey || e.altKey) return;
      if (document.querySelector('.modal')) return; // a confirm dialog handles its own keys
      // the 自选 picker's / strategy grid's / phone fold's Esc closes only that (diy.js)
      if (e.key === 'Escape' && document.querySelector('.diy-pick, .diy-links__grid, .diy.is-fold-open')) return;
      const typing = e.target && /^(INPUT|SELECT|TEXTAREA)$/.test(/** @type {HTMLElement} */ (e.target).tagName);
      if (e.key === 'Escape') {
        e.preventDefault(); e.stopImmediatePropagation();
        // the card view peels back one layer at a time on its tab: a popover, 快速配置, the drawer, then the overlay
        // (on 干员持有 / 自选编队 none of them is drawn, so the first Esc closes the overlay, as in the list)
        const u = ui.current;
        const onDeckTab = loadoutStore.get().tab !== 'ownership' && loadoutStore.get().tab !== 'diy';
        if (onDeckTab && u.menu) { u.setMenu(null); return; }
        if (onDeckTab && u.quick) { u.setQuick(null); return; }
        if (onDeckTab && u.drawer) { u.setDrawer(false); return; }
        closeLoadout(); return;
      }
      if (typing) return;
      // (a row's quick choices: ←/→ stay with the focused group, PR #301)
      if (/** @type {Element | null} */ (e.target)?.closest?.('.lo-quick') && (e.key === 'ArrowRight' || e.key === 'ArrowLeft')) return;
      if ((e.key === 'ArrowRight' || e.key === 'ArrowLeft') && loadoutStore.get().tab !== 'ownership' && loadoutStore.get().tab !== 'diy') {
        const ids = filterRoster(rosterOf(data.list('chess')), loadoutStore.get().filters, loadoutStore.get().entries, getChess, getBond, loadoutStore.get().ops, skinsStore.get()[SKINS_KEY]).map((c) => c.chessId);
        if (!ids.length) return;
        const cur = Math.max(0, ids.indexOf(loadoutStore.get().sel));
        const next = ids[(cur + (e.key === 'ArrowRight' ? 1 : -1) + ids.length) % ids.length];
        loadoutStore.set({ sel: next });
        e.preventDefault();
      }
      // swallow single-key game shortcuts (R / F / D / Space …) while the overlay is open
      if (e.key.length === 1 || e.key === ' ') { e.stopImmediatePropagation(); }
    };
    window.addEventListener('keydown', onKey, true);
    return () => window.removeEventListener('keydown', onKey, true);
  }, []);
}
