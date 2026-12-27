// ui/equipHover.js — local patch (src/docs/LOCAL-PATCH.md 「배치 UI」): the official equipment-slot popup that floats over
// an operator while an item is dragged onto it (the KR client: two slots, the one the item goes into lit teal).
//
// Source: ui/autochess/[uc]autochessbattle.ab `act1autochess_equip_slot_panel` (UIAutoChessDragEquipPanel, used by
// AutoChessDragState._equipStatusPanel), EN client; sprites img_EquipSlot_* from the same bundle
// (tools/local-extract/extract.py ui/battle job). Root scale 0.8; the pill (334 × 152, pivot bottom centre) stands 120
// units over the follow point; per slot (±54 of the pill centre, +2): a #1e1e1e box 90 × 90, the item icon, a white
// sliced frame (img_EquipSlot_frame2, border 4). The icon is the item's skill icon, grey / gold plate drawn in, as on the
// detail card's equipped-item row: _GetEquipIconSprite takes ArtCollection.GetSkillIcon of the equipment chess's
// mainSkill (the same chess data as that row) — official client (docs/rules/ui.md 「정비 화면 HUD」 「장비 아이콘
// 바탕」); the bare item picture only when the manifest lacks the skill icon; the slot the item goes into (index = equipped count) adds Root_Empty
// (img_EquipSlot_frame3 + img_EquipSlot_SlotGlow × #55ffeb additive, alpha 1 ↔ .4 over .7 s); both slots used (the drop
// opens the replace dialog): red brackets (frame1_red) and the dark-red matte (img_EquipSlot_glow α .71) with the swap
// icon and a pulsing label. Show / close / equipped timings are the prefab's legacy clips. [추정] the follow point:
// .7 of the hovered tile's depth (KR capture: the pill's bottom ≈ the tile's far edge); the full-state label text is
// set at run time (not in the data) — 「장비 교체」 here. The sprites come from the local client art, else from the public
// mirror's copy (data/assets.json `ui['equipSlot/img_equipslot_<name>']`, as the swap dialog's art); without either
// nothing is drawn (upstream look).
//
// An operator with more slots (规程's “暴躁铁皮”: 4, elite 6 — its record's `equipSlots`) gets the pill widened by one
// 108-unit slot each, with a frame per slot [추정·화면: the official panel of such an operator is not seen yet — the CN
// client's act3autochess_equip_slot_panel still has two slots, and its act3autochess_spequip_slot_panel only a 「full」
// pill with the swap icon].
//
//   equipHoverState(ctx, itemUid, tile) → { uid, itemId, row, col, items: [itemId], slots, full } | null   (pure)
//   <EquipHoverPanel view state />    state: equipHoverState(...) (+ `equipped: true` for the drop flash) | null

import { useEffect, useRef, useState } from '../../vendor/hooks.module.js';
import { html } from './components.js';
import { localAsset, data } from '../data.js';
import { itemIconUrl, uiUrl } from '../assetUrls.js';
import { itemSkillIconUrl } from './gameComponents.js';
import { canPlace, dropIntent, tileKey } from './gameLogic.js';
import { useTileScreen } from './facingWheel.js';
import { t } from '../../../shared/i18n.js';
import { GEO } from '../../../shared/constants.js';

const G = 'ui/battle';
const SPRITES = ['bg', 'glow', 'frame1', 'frame1_red', 'frame2', 'frame3', 'SlotGlow', 'icon'];
/** Show / close clip lengths (s). */
const CLOSE_S = 0.4;
const EQUIPPED_S = 0.417;
/** [추정] Follow point as a fraction of the hovered tile's screen depth (far edge 0 → near edge 1). */
export const FOLLOW_DEPTH = 0.7;

/** @import { PlaceCtx } from './gameLogic/placement.js' */
/** @import { FieldViewLike, TileGeom } from './facingWheel.js' */
/** @typedef {NonNullable<ReturnType<typeof equipHoverState>> & { equipped?: boolean }} HoverState */

/**
 * The popup sprites from the local client art, else the public mirror's copy; null when a sprite is in neither (no popup —
 * the upstream look).
 * @returns {Record<string, string> | null}
 */
export function equipHoverArt() {
  /** @type {Record<string, string>} */
  const out = {};
  for (const k of SPRITES) {
    const url = localAsset(G, `img_EquipSlot_${k}`) || uiUrl(data.get('assets'), `equipSlot/img_equipslot_${k.toLowerCase()}`);
    if (!url) return null;
    out[k] = url;
  }
  return out;
}

/**
 * What the popup shows while item `itemUid` is dragged over `tile` (render/drag.js tileHover: { row, col, area, idx }):
 * the operator there takes it (canPlace 'equip'), else null.
 * @param {PlaceCtx | null | undefined} ctx @param {number} itemUid
 * @param {{ row: number, col: number, area?: string, idx?: number } | null | undefined} tile
 */
export function equipHoverState(ctx, itemUid, tile) {
  // the fallback field (ui/fallbackField.js, no WebGL) reports board tiles as { row, col } without an area
  const area = tile ? tile.area ?? 'board' : null;
  if (!ctx?.pieces || !tile || (area !== 'board' && area !== 'hand')) return null;
  /** @type {{ area: 'board', row: number, col: number } | { area: 'hand', idx: number }} */
  const target = area === 'board' ? { area: 'board', row: tile.row, col: tile.col } : { area: 'hand', idx: tile.idx ?? tile.col };
  const res = canPlace(ctx, itemUid, target);
  if (!res.ok || res.action !== 'equip') return null;
  const occ = target.area === 'hand' ? ctx.handAt?.get(target.idx) : ctx.boardAt?.get(tileKey(target.row, target.col));
  const piece = occ?.piece;
  if (!piece || piece.kind !== 'chess') return null;
  const items = (Array.isArray(piece.items) ? piece.items : []).filter((/** @type {unknown} */ it) => it && typeof it === 'object').map((/** @type {{ id: string }} */ it) => it.id);
  const intent = dropIntent(ctx, itemUid, target);
  const n = ctx.getChess?.(piece.id)?.equipSlots;
  return {
    uid: piece.uid,
    itemId: ctx.pieces.get(itemUid)?.piece?.id || null,
    row: target.area === 'board' ? target.row : GEO.HAND_ROW,
    col: target.area === 'board' ? target.col : target.idx,
    items,
    // the operator's equipment slots (规程's “暴躁铁皮” 4 / 6 — the record's `equipSlots`, as placement.js counts them), else 2
    slots: Math.max(Number.isInteger(n) && n > 0 ? n : 2, items.length),
    full: !!intent?.confirmReplace,
  };
}

const sameState = (/** @type {HoverState | null} */ a, /** @type {HoverState} */ b) => !!a && !!b && a.uid === b.uid && a.row === b.row && a.col === b.col && a.full === b.full && a.slots === b.slots
  && !!a.equipped === !!b.equipped && a.items.join('|') === b.items.join('|');

/** The follow point of a tile (client px): FOLLOW_DEPTH down its screen quad. @param {TileGeom | null} g */
function followPoint(g) {
  if (!g) return null;
  const ys = Array.isArray(g.poly) && g.poly.length ? g.poly.map((p) => p[1]) : null;
  if (!ys) return { x: g.x, y: g.y };
  const far = Math.min(...ys), near = Math.max(...ys);
  return { x: g.x, y: far + (near - far) * FOLLOW_DEPTH };
}

/** @param {{ i: number, id: string | null, target: boolean, flash: boolean, art: Record<string, string> }} props */
function Slot({ i, id, target, flash, art }) {
  const m = data.get('assets');
  const item = id ? data.lookup('items', id) : null;
  const icon = item ? itemSkillIconUrl(m, item) || itemIconUrl(m, item) : null;
  return html`<span class=${['eqh__slot', target && 'is-target', flash && 'is-flash'].filter(Boolean).join(' ')} style=${`--i:${i}`}>
    <span class="eqh__equip">
      <i class="eqh__box"></i>
      ${icon ? html`<img class="eqh__icon" src=${icon} alt="" draggable=${false} />` : null}
      <i class="eqh__frame"></i>
      ${flash ? html`<i class="eqh__fill"></i><i class="eqh__glowfx" style=${`--eqh-sg:url("${art.SlotGlow}")`}></i>` : null}
    </span>
    ${target ? html`<span class="eqh__empty"><i class="eqh__frame3"></i><i class="eqh__loop"></i></span>` : null}
  </span>`;
}

/**
 * The popup. Keeps the last state through the close clip (and the equipped flash), so it can be unmounted by passing
 * `state` null.
 * @param {{ view: FieldViewLike | null | undefined, state: HoverState | null }} props
 */
export function EquipHoverPanel({ view, state }) {
  const art = equipHoverArt();
  const [shown, setShown] = useState(state);
  const [leaving, setLeaving] = useState(false);
  const timer = useRef(0);
  useEffect(() => {
    clearTimeout(timer.current);
    if (state) {
      setLeaving(false);
      setShown((s) => (sameState(s, state) ? s : state));
      return undefined;
    }
    if (!shown) return undefined;
    // an equipped flash plays out before the close clip
    const hold = shown.equipped ? EQUIPPED_S * 1000 : 0;
    timer.current = setTimeout(() => {
      setLeaving(true);
      timer.current = setTimeout(() => { setShown(null); setLeaving(false); }, CLOSE_S * 1000);
    }, hold);
    return () => clearTimeout(timer.current);
  }, [state]);
  const g = useTileScreen(view, shown?.row, shown?.col);
  if (!art || !shown) return null;
  const at = followPoint(g);
  if (!at) return null;
  const n = shown.items.length;
  const count = Math.max(2, shown.slots || 2);
  // the slot the item goes into: the next free one (all used: the replace state lights none); the equipped flash
  // plays on that slot, which now shows the item
  const into = shown.full ? -1 : Math.min(n, count - 1);
  const slots = Array.from({ length: count }, (_, i) => (shown.equipped && i === into
    ? { id: shown.itemId, target: false, flash: true }
    : { id: shown.items[i] || null, target: !shown.equipped && i === into, flash: false }));
  const style = [
    `left:${at.x.toFixed(1)}px`, `top:${at.y.toFixed(1)}px`, `--eqh-n:${count}`,
    ...SPRITES.map((k) => `--eqh-${k}:url("${art[k]}")`),
  ].join(';');
  return html`<div class=${['eqh', shown.full && 'is-full', leaving && 'is-leaving'].filter(Boolean).join(' ')} style=${style} aria-hidden="true">
    <div class="eqh__p" key=${`${shown.uid}:${shown.row},${shown.col}`}>
      <i class="eqh__bg"></i>
      ${slots.map((_, i) => html`<i key=${`f${i}`} class=${`eqh__fr eqh__fr--${i % 2 ? 'r' : 'l'}`} style=${`--i:${i}`}></i>`)}
      ${slots.map((s, i) => html`<${Slot} key=${i} i=${i} id=${s.id} target=${s.target} flash=${s.flash} art=${art} />`)}
      ${shown.full ? html`<span class="eqh__matte"><i class="eqh__matte-bg"></i><i class="eqh__matte-loop"></i>
        <span class="eqh__swap"><i class="eqh__swap-icon"></i><span class="eqh__label">${t('替换装备')}</span></span></span>` : null}
    </div>
  </div>`;
}
