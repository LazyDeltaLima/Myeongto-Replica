// 规程 banners drawn from the match's official theme (ui/prefab/theme.js: 乌萨斯齐心团): the round start (round_start:
// 回合 NN rolling over, 获得 N, the 剩余 N 回合 tag), the round result (round_result: 完美作战！ / 目标生命值减少 −N / the
// title alone), the 联防 plate (help_battle) and the 机变 turn (effect_choose_self_select). Each plays its own clips
// (ui/prefab/player.js): round_start its in clip, holds, then its out clip; the others one clip that comes in, holds and
// goes. The layout is the pose at the clip's peak (the end of an in clip, the middle of an in-hold-out one); the clip then
// runs from its start with its own fades. Still (设置「主题动画」 off, reduced motion): the peak pose for the same time.
// The words are the ones our hand-made banners show in the same place (ui/phaseArt.js, ui/battleArt.js). Hand-ported from
// upstream v0.4.0 (docs/rules/ui.md 「우르수스 단결단 테마 HUD」).

import { useEffect, useMemo, useRef, useState } from '../../../vendor/hooks.module.js';
import { html } from '../components.js';
import { t } from '../../../../shared/i18n.js';
import { PrefabView } from './view.js';
import { scriptRef } from './layout.js';

/**
 * @typedef {import('./layout.js').PNode} PNode
 * @typedef {import('./layout.js').PClip} PClip
 * @typedef {import('./view.js').Pack} Pack
 * @typedef {{ clip: string, on: number|null }} ClipRef
 */

/**
 * A controller's clip field (`_showAnim`, `_inAnim` …) under the prefab: { clip, on } or null.
 * @param {PNode} prefab @param {string} field @returns {ClipRef|null}
 */
export function scriptAnim(prefab, field) {
  /** @type {ClipRef|null} */
  let hit = null;
  (function walk(/** @type {PNode|undefined} */ n) {
    if (hit || !n) return;
    for (const s of n.scripts || []) {
      const a = s?.anims?.[field];
      if (a?.clip) { hit = { clip: a.clip, on: Number.isInteger(a.on) ? /** @type {number} */ (a.on) : null }; return; }
    }
    for (const c of n.children || []) walk(c);
  })(prefab);
  return hit;
}

/**
 * Where a clip peaks: its end when it ends shown (an in clip), else its middle (it comes in, holds, goes: the top-level
 * fades end at 0).
 * @param {PClip|null|undefined} clip
 */
export function clipPeak(clip) {
  const len = Number(clip?.len) || 0;
  const ends = [];
  for (const [path, prop, keys] of clip?.curves || []) {
    if (prop !== 'alpha' || String(path).split('/').length > 2 || !Array.isArray(keys) || !keys.length) continue;
    ends.push(Number(keys[keys.length - 1][1]));
  }
  const fadesOut = ends.length > 0 && ends.every((v) => v <= 0.01);
  return fadesOut ? len / 2 : len;
}

/** Two-digit round number. @param {number} n */
const digits = (n) => String(Math.max(0, Math.trunc(Number(n) || 0)) % 100).padStart(2, '0');

/**
 * One banner: laid out at its show clip's peak, played once, then `onDone` after the clip — or, for an in / out pair,
 * held `holdMs` from the start, then its out clip fitted into `outMs` (the hand-made banner's fold), then `onDone`.
 * @param {{ pack: Pack, prefab: PNode|null|undefined, show: ClipRef|null, out?: ClipRef|null, texts?: Map<number, string|null>|null,
 *   active?: Map<number, boolean>|null, textFor?: ((node: PNode) => string|null)|null, holdMs?: number, outMs?: number,
 *   onDone?: (() => void)|null, still?: boolean, label?: string, testid?: string, hide?: readonly string[]|null }} props
 */
export function PrefabBanner({ pack, prefab, show, out = null, texts = null, active = null, textFor = null, holdMs = 1800,
  outMs = 280, onDone = null, still = false, label = '', testid = undefined, hide = null }) {
  const clips = pack?.doc?.clips || {};
  const clip = show ? clips[show.clip] : null;
  const peak = clip ? clipPeak(clip) : 0;
  const len = Number(clip?.len) || 0;
  const outLen = out && clips[out.clip] ? Number(clips[out.clip].len) || 0 : 0;
  const [phase, setPhase] = useState(/** @type {'in'|'out'} */ ('in'));
  const done = useRef(onDone);
  done.current = onDone;
  useEffect(() => {
    if (!out) {
      // an in-hold-out clip ends the banner by itself
      const id = setTimeout(() => done.current?.(), Math.max(400, len * 1000));
      return () => clearTimeout(id);
    }
    const a = setTimeout(() => setPhase('out'), holdMs);
    const b = setTimeout(() => done.current?.(), holdMs + outMs);
    return () => { clearTimeout(a); clearTimeout(b); };
  }, [show?.clip]);
  const poses = useMemo(() => (show ? [{ on: show.on, clip: show.clip, at: peak }] : null), [show?.clip, show?.on, peak]);
  const play = useMemo(() => {
    if (phase === 'out' && out) return [{ clip: out.clip, on: out.on, rate: outLen * 1000 > outMs ? (outLen * 1000) / outMs : 1 }];
    return show ? [{ clip: show.clip, on: show.on }] : null;
  }, [phase, show?.clip, out?.clip]);
  if (!pack || !prefab || !clip) return null;
  return html`<div class=${`mpop--pf${phase === 'out' && still ? ' is-leaving' : ''}`} role="status" aria-live="polite" aria-label=${label || undefined} data-testid=${testid}>
    <${PrefabView} pack=${pack} prefab=${prefab} poses=${poses} texts=${texts} active=${active} textFor=${textFor} hide=${hide}
      play=${play} playKey=${phase} still=${still} className="pf--banner" />
  </div>`;
}

/**
 * Words of the banners' texts that have no controller (their official text ids → the words of our hand-made banners).
 * @param {PNode} node
 */
export function bannerText(node) {
  const id = node?.text?.textId || '';
  if (id.endsWith('BATTLE_ROUND')) return t('回合');
  if (id.endsWith('ROUND_GAIN')) return t('获得');
  if (id.endsWith('ROUND_END')) return t('战斗结束');
  if (id.endsWith('ROUND_END_PERFECT')) return t('完美作战！');
  if (id.endsWith('ROUND_END_LOST')) return t('目标生命值减少');
  if (id.endsWith('HELP_BATTLE')) return t('联防阶段');
  return null;
}

/** A watcher gets no income: the 获得 cell goes (GitHub #236 / #237, as on the hand-made banner). */
const WATCH_HIDE = Object.freeze(['panel_sources']);

/**
 * The round start: the round rolls from the last one, 获得 N (not for an eliminated player or a spectator seat), the
 * 剩余 N 回合 tag when the boss round is three rounds or fewer away (ui/phaseArt.js roundsToBoss).
 * @param {{ pack: Pack, round: number, gold?: number|null, remain?: number|null, watching?: boolean, holdMs?: number, still?: boolean,
 *   onDone?: (() => void)|null }} props
 */
export function RegRoundStart({ pack, round, gold = null, remain = null, watching = false, holdMs = 1800, still = false, onDone = null }) {
  const prefab = pack?.doc?.prefabs?.['banner/round_start'];
  // keep the credited funds once known: the banner outlives ROUND_START (useRoundGold is null after it)
  const kept = useRef(/** @type {number|null} */ (null));
  if (gold != null && Number.isFinite(gold)) kept.current = gold;
  const n = !watching && kept.current != null ? Math.max(0, Math.trunc(kept.current)) : null;
  const binds = useMemo(() => {
    if (!prefab) return null;
    /** @type {Map<number, string|null>} */
    const texts = new Map();
    /** @type {Map<number, boolean>} */
    const active = new Map();
    /** @param {string} field @param {string} v */
    const put = (field, v) => { const id = scriptRef(prefab, field); if (id != null) texts.set(id, v); };
    put('_roundText', digits(round));
    put('_roundBeforeText', digits(round - 1));
    // the row draws its own plus (img_sources_plus) before the number
    put('_goldCountText', n != null ? String(n) : '');
    put('_roundTipText', remain ? t('剩余 {n} 回合', { n: remain }) : '');
    const tip = scriptRef(prefab, '_roundTipGrp');
    if (tip != null) active.set(tip, !!remain);
    return { texts, active, show: scriptAnim(prefab, '_inAnim'), out: scriptAnim(prefab, '_outAnim') };
  }, [prefab, round, n, remain]);
  const textFor = useMemo(() => (/** @type {PNode} */ node) => bannerText(node), []);
  if (!binds?.show) return null;
  return html`<${PrefabBanner} pack=${pack} prefab=${prefab} show=${binds.show} out=${binds.out} texts=${binds.texts} active=${binds.active}
    textFor=${textFor} holdMs=${holdMs} still=${still} label=${t('第 {r} 回合', { r: round })} testid="round-popup"
    hide=${watching ? WATCH_HIDE : null} onDone=${onDone} />`;
}

/**
 * The round result: `perfect` (完美作战！, panel_perfect), `miss` (目标生命值减少 −N), `done` (the title alone: a 联防 leaked
 * but the viewer paid nothing) — the round_result controller's three clips, as ui/phaseArt.js BattleEndBanner picks them.
 * @param {{ pack: Pack, perfect: boolean, lost?: number, onDone?: (() => void)|null, still?: boolean }} props
 */
export function RegRoundResult({ pack, perfect, lost = 0, onDone = null, still = false }) {
  const prefab = pack?.doc?.prefabs?.['banner/round_result'];
  const loss = Math.max(0, Math.trunc(Number(lost) || 0));
  const kind = perfect ? 'perfect' : loss > 0 ? 'miss' : 'done';
  const binds = useMemo(() => {
    if (!prefab) return null;
    /** @type {Map<number, string|null>} */
    const texts = new Map();
    /** @type {Map<number, boolean>} */
    const active = new Map();
    const perfectGrp = scriptRef(prefab, '_perfectGrp');
    const missGrp = scriptRef(prefab, '_missGrp');
    if (perfectGrp != null) active.set(perfectGrp, kind === 'perfect');
    if (missGrp != null) active.set(missGrp, kind !== 'perfect');
    const lostText = scriptRef(prefab, '_lostHpText');
    if (lostText != null) texts.set(lostText, kind === 'miss' ? `-${loss}` : '');
    const show = scriptAnim(prefab, kind === 'perfect' ? '_allPerfectAnim' : kind === 'miss' ? '_missAnim' : '_perfectAnim');
    return { texts, active, show };
  }, [prefab, kind, loss]);
  const textFor = useMemo(() => (/** @type {PNode} */ node) => bannerText(node), []);
  if (!binds?.show) return null;
  const label = kind === 'perfect' ? t('战斗结束 · 完美作战！') : kind === 'miss' ? t('战斗结束 · 目标生命值减少 {n}', { n: loss }) : t('战斗结束');
  return html`<${PrefabBanner} pack=${pack} prefab=${prefab} show=${binds.show} texts=${binds.texts} active=${binds.active}
    textFor=${textFor} onDone=${onDone} still=${still} label=${label} testid="result-dialog" />`;
}

/**
 * The 联防 plate.
 * @param {{ pack: Pack, onDone?: (() => void)|null, still?: boolean }} props
 */
export function RegHelpBattle({ pack, onDone = null, still = false }) {
  const prefab = pack?.doc?.prefabs?.['banner/help_battle'];
  const show = useMemo(() => (prefab ? scriptAnim(prefab, '_showAnim') : null), [prefab]);
  const textFor = useMemo(() => (/** @type {PNode} */ node) => bannerText(node), []);
  if (!show) return null;
  return html`<${PrefabBanner} pack=${pack} prefab=${prefab} show=${show} textFor=${textFor} onDone=${onDone} still=${still}
    label=${t('联防阶段')} testid="phase-popup" />`;
}

/**
 * The 机变 turn reached this seat (the theme's effect_choose_self_select in place of the hand-made 「轮到你了」 flash,
 * ui/phaseArt.js YourTurn). Its text is set at run time ([추정·CN: the words — the default theme's panel_your_turn
 * 「轮到你了」]).
 * @param {{ pack: Pack, onDone?: (() => void)|null, still?: boolean }} props
 */
export function RegYourTurn({ pack, onDone = null, still = false }) {
  const prefab = pack?.doc?.prefabs?.['banner/effect_choose_self_select'];
  const binds = useMemo(() => {
    if (!prefab) return null;
    /** @type {Map<number, string|null>} */
    const texts = new Map();
    const title = scriptRef(prefab, '_title');
    if (title != null) texts.set(title, t('轮到你了'));
    return { texts, show: scriptAnim(prefab, '_showAnim') };
  }, [prefab]);
  if (!binds?.show) return null;
  return html`<${PrefabBanner} pack=${pack} prefab=${prefab} show=${binds.show} texts=${binds.texts}
    onDone=${onDone} still=${still} label=${t('轮到你了')} testid="your-turn-banner" />`;
}

/** Which banners a pack draws. @param {Pack|null} pack */
export function packBanners(pack) {
  const p = pack?.doc?.prefabs || {};
  /** @param {string} key @param {string} field */
  const has = (key, field) => {
    const prefab = p[key];
    const show = prefab ? scriptAnim(prefab, field) : null;
    return !!(show && pack?.doc?.clips?.[show.clip]);
  };
  return {
    roundStart: has('banner/round_start', '_inAnim'), roundResult: has('banner/round_result', '_perfectAnim'),
    helpBattle: has('banner/help_battle', '_showAnim'), yourTurn: has('banner/effect_choose_self_select', '_showAnim'),
  };
}
