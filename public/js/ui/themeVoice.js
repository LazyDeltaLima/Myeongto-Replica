// The official UI theme's effect voices (乌萨斯齐心团 `ac_n_iron`, 规程 only — maintainer decision 2026-11-15: taken in,
// voices included, the official way): docs/rules/audio.md 「테마 효과 음성」.
//
// Which trigger plays which line, and each trigger's probability, cooldown and priority, are the theme's prefabs.json
// `voice` (tools/local-extract/autochess_themes.py theme_voice: the activity table's skinVoiceTriggerDataDict with the
// theme's skinSoundPreviewDict lines) — no table here. What is here: when each of the 13 triggers fires (the client's
// AutoChessStylized*VoiceTrigger classes, by their names; their bodies are CN-only), the gate that picks one line, and the
// hook screens/game.js runs. Only the viewer's own theme speaks (other seats' themes only colour their bond discs).
//
//   THEME_VOICE_TRIGGERS        the triggers this page fires (a table trigger outside it stays silent — the extract test)
//   themeVoiceTable(doc, own)   prefabs.json `voice` + the theme's manifest group → { trigger: { probability, cdMs, priority, urls } }
//   ThemeVoiceGate              priority order, cooldown, the roll; one line per check
//   voiceState(priv, getChess)  what the shop / bond triggers compare between two m.private
//   stateTriggers(prev, cur, seen)  the triggers between two of them
//   useThemeVoice(o)            the hook: phase and state triggers → audio.themeVoice; returns the countdown cue

import { useEffect, useMemo, useRef } from '../../vendor/hooks.module.js';
import { audio } from '../audio.js';
import { themeAssetUrl } from './prefab/theme.js';
import { mergeProgress } from './gameLogic/shop.js';

/** The client's trigger ids (skinVoiceTriggerDataDict keys), in the table's priority order. */
export const THEME_VOICE_TRIGGERS = Object.freeze([
  'AUTOCHESS_GAME_START', 'AUTOCHESS_REST_BOSS', 'AUTOCHESS_ALLIANCE_LEVEL', 'AUTOCHESS_SHOP_UPGRADE',
  'AUTOCHESS_REST_NO_HP_LOSS', 'AUTOCHESS_REST_HIDDEN_BOSS', 'AUTOCHESS_COUNTDOWN', 'AUTOCHESS_REST_HP_LOSS',
  'AUTOCHESS_MERGE_TRIPLE', 'AUTOCHESS_SAME_OPERATOR', 'AUTOCHESS_BUY_OPERATOR_HIGH', 'AUTOCHESS_BUY_OPERATOR_LOW',
  'AUTOCHESS_FREEZE',
]);

/**
 * The bought operator's tier from which a buy says the HIGH line (the client's AutoChessStylizedBuyOperatorVoiceTrigger
 * LEVEL_HIGH_THRESHOLD: its value is not readable — [추정·CN: 4, 6 tiers split in halves, as the voice titles 调度干员1/2 say
 * nothing more]).
 */
export const HIGH_TIER = 4;

/**
 * @typedef {{ probability: number, cdMs: number, priority: number, urls: string[] }} VoiceRow
 * @typedef {Record<string, VoiceRow>} VoiceTable
 * @typedef {{ lines?: unknown, probability?: unknown, cd?: unknown, priority?: unknown }} VoiceRowDoc  prefabs.json voice[trigger]
 * @typedef {{ voice?: unknown, [key: string]: unknown }} VoiceDoc  prefabs.json (the fields read here)
 * @typedef {{ id?: unknown, kind?: unknown, sold?: unknown }} SlotView  m.private shop.slots[i]
 * @typedef {{ bondId?: unknown, active?: unknown, off?: unknown, tier?: unknown }} BondView  m.private bonds[i]
 * @typedef {{ shop?: { level?: unknown, frozen?: unknown, refreshes?: unknown, slots?: unknown } | null, bonds?: unknown,
 *   stats?: { merges?: unknown } | null, [key: string]: unknown }} VoicePriv  m.private (the fields read here)
 * @typedef {(id: string) => ({ tier?: unknown, [key: string]: unknown } | null | undefined)} GetChess
 */

/**
 * The theme's voice rows with their files' URLs; null when the theme has none (the default look, an old extract).
 * cd is seconds (the table's 0 / 5 / 10 / 15 / 200 — [추정·CN: the unit is not named]).
 * @param {VoiceDoc|null|undefined} doc prefabs.json @param {Record<string, { path?: unknown }>|null|undefined} own data/local-assets.json group
 * @returns {VoiceTable|null}
 */
export function themeVoiceTable(doc, own) {
  const voice = doc && typeof doc === 'object' ? doc.voice : null;
  if (!voice || typeof voice !== 'object' || !own) return null;
  /** @type {VoiceTable} */
  const out = {};
  for (const [trigger, row] of Object.entries(/** @type {Record<string, VoiceRowDoc|null>} */ (voice))) {
    const lines = Array.isArray(row?.lines) ? /** @type {unknown[]} */ (row.lines) : [];
    const urls = lines.map((rel) => (typeof rel === 'string' ? themeAssetUrl(own[rel]) : '')).filter(Boolean);
    const p = Number(row?.probability);
    const cd = Number(row?.cd);
    if (!urls.length || !(p > 0) || !(cd >= 0) || !Number.isFinite(Number(row?.priority))) continue;
    out[trigger] = { probability: p, cdMs: cd * 1000, priority: Number(row?.priority), urls };
  }
  return Object.keys(out).length ? out : null;
}

/**
 * One check's line: the fired triggers in priority order (the smaller number first — GAME_START is 1); a trigger on its
 * cooldown is skipped without a roll, a ready one rolls its probability, and the first that passes plays and starts its
 * own cooldown (the client's AutoChessStylizedBattleVoiceTriggers CheckTriggers · _IsVoiceCdReady · StartVoiceCd, one timer
 * per trigger — [추정·CN: the order of skip, roll and pick is ours; the names only say per-trigger cooldowns]). Lines of two
 * checks may overlap: the bank battle.ON_AC_SKIN_SE.* has no cap (audio_data.json maxSoundAllowed 0).
 */
export class ThemeVoiceGate {
  /** @param {{ random?: () => number }} [o] */
  constructor(o = {}) {
    this.random = o.random || Math.random;
    /** @type {Map<string, number>} trigger → the time its cooldown ends */
    this.readyAt = new Map();
  }

  /**
   * @param {Iterable<string>} fired @param {VoiceTable|null} table @param {number} now ms
   * @returns {{ trigger: string, url: string } | null}
   */
  pick(fired, table, now) {
    if (!table) return null;
    const rows = [...new Set(fired)].filter((k) => Object.hasOwn(table, k)).sort((a, b) => table[a].priority - table[b].priority);
    for (const k of rows) {
      const r = table[k];
      if ((this.readyAt.get(k) ?? -Infinity) > now) continue;
      if (!(this.random() < r.probability)) continue;
      this.readyAt.set(k, now + r.cdMs);
      return { trigger: k, url: r.urls[Math.min(r.urls.length - 1, Math.floor(this.random() * r.urls.length))] };
    }
    return null;
  }
}

/**
 * @typedef {{ shopLevel: number, frozen: boolean, refreshes: number, slots: Array<{ id: string, kind: string, sold: boolean, tier: number } | null>,
 *   same: Set<string>, merges: number, tiers: Map<string, number> }} VoiceState
 */

/**
 * What the shop and bond triggers compare (m.private): the shop level, 冻结, the refresh count and slots (a buy = a slot
 * sold under the same refresh — the client's _TryDetectCharShopBuy over m_lastShopSlots / m_lastRefreshSeq), the unsold
 * operator cards of an operator already owned (_HasSameOperatorInShop: the card's 可晋升 pips, gameLogic mergeProgress),
 * the merge count and each active bond's tier.
 * @param {VoicePriv|null|undefined} priv @param {GetChess} getChess
 * @returns {VoiceState|null}
 */
export function voiceState(priv, getChess) {
  const shop = priv?.shop;
  if (!shop || typeof shop !== 'object') return null;
  const slots = (Array.isArray(shop.slots) ? /** @type {Array<SlotView|null>} */ (shop.slots) : []).map((s) => (s && typeof s.id === 'string'
    ? { id: s.id, kind: String(s.kind || ''), sold: !!s.sold, tier: Number(getChess(s.id)?.tier) || 0 } : null));
  /** @type {Set<string>} */
  const same = new Set();
  slots.forEach((s, i) => { if (s && s.kind === 'chess' && !s.sold && mergeProgress(priv, s.id, getChess).copies > 0) same.add(`${i}:${s.id}`); });
  /** @type {Map<string, number>} */
  const tiers = new Map();
  for (const b of Array.isArray(priv.bonds) ? /** @type {Array<BondView|null>} */ (priv.bonds) : []) if (b && b.active && !b.off && Number(b.tier) > 0) tiers.set(String(b.bondId), Number(b.tier));
  return {
    shopLevel: Number(shop.level) || 0, frozen: !!shop.frozen, refreshes: Number(shop.refreshes) || 0, slots, same,
    merges: Number(priv.stats?.merges) || 0, tiers,
  };
}

/**
 * The triggers between two states (none from the first — the client syncs its baselines silently: UNINITIALIZED_SHOP_LEVEL,
 * UNINITIALIZED_REFRESH_SEQ, _SyncBondBaseline). `seen`: each bond's highest tier already announced this match
 * (m_triggeredLevelIdxByBond) — a bond that drops and climbs back says nothing until it passes it [추정·CN: from the name].
 * @param {VoiceState|null} prev @param {VoiceState|null} cur @param {Map<string, number>} seen
 * @returns {string[]}
 */
export function stateTriggers(prev, cur, seen) {
  if (!cur) return [];
  /** @type {string[]} */
  const out = [];
  let bond = false;
  for (const [id, tier] of cur.tiers) {
    if (prev && tier > (seen.get(id) ?? 0)) bond = true;
    if (tier > (seen.get(id) ?? 0)) seen.set(id, tier);
  }
  if (!prev) return out;
  if (bond) out.push('AUTOCHESS_ALLIANCE_LEVEL');
  if (cur.shopLevel > prev.shopLevel) out.push('AUTOCHESS_SHOP_UPGRADE');
  if (cur.frozen && !prev.frozen) out.push('AUTOCHESS_FREEZE');
  if (cur.merges > prev.merges) out.push('AUTOCHESS_MERGE_TRIPLE');
  if (cur.refreshes === prev.refreshes) {
    for (let i = 0; i < cur.slots.length; i++) {
      const a = prev.slots[i];
      const b = cur.slots[i];
      if (!a || !b || a.kind !== 'chess' || a.sold || !b.sold || a.id !== b.id) continue;
      out.push(b.tier >= HIGH_TIER ? 'AUTOCHESS_BUY_OPERATOR_HIGH' : 'AUTOCHESS_BUY_OPERATOR_LOW');
      break; // one buy per update
    }
  }
  for (const k of cur.same) if (!prev.same.has(k)) { out.push('AUTOCHESS_SAME_OPERATOR'); break; }
  return out;
}

/**
 * The triggers of a phase change (prev → phase; none for the first phase a page sees — a reload or a late entry says
 * nothing). 协议启动 (BATTLE_CHECK → round 1's ROUND_START, ui/battleArt.js opensGame) → GAME_START. The 休整期 (PREP):
 * the boss round's → REST_BOSS, the hidden round's → REST_HIDDEN_BOSS (a round that is both fires both; the priority
 * gives the boss line), and the first one after a fight → REST_NO_HP_LOSS / REST_HP_LOSS by the LP against its value
 * when that fight opened (the loss lands at the settlement in between).
 * @param {{ prev: string|null, phase: string, round: number, bossRound?: unknown, hiddenRound?: unknown, foughtLp: number|null, lp: number|null|undefined }} o
 * @returns {string[]}
 */
export function phaseTriggers({ prev, phase, round, bossRound, hiddenRound, foughtLp, lp }) {
  if (!prev || prev === phase) return [];
  if (phase === 'ROUND_START' && prev === 'BATTLE_CHECK' && round === 1) return ['AUTOCHESS_GAME_START'];
  if (phase !== 'PREP') return [];
  /** @type {string[]} */
  const out = [];
  if (Number(bossRound) === round) out.push('AUTOCHESS_REST_BOSS');
  if (Number(hiddenRound) === round) out.push('AUTOCHESS_REST_HIDDEN_BOSS');
  if (foughtLp != null && Number.isFinite(lp)) out.push(/** @type {number} */ (lp) < foughtLp ? 'AUTOCHESS_REST_HP_LOSS' : 'AUTOCHESS_REST_NO_HP_LOSS');
  return out;
}

const nowMs = () => (typeof performance !== 'undefined' ? performance.now() : Date.now());

/**
 * The match screen's theme voices. `table`: themeVoiceTable of the viewer's own theme (null = silent, no state kept);
 * `on`: a seated, alive player (spectators and the eliminated hear none); `lp`: the player's LP (a 共享 match's team LP).
 * Returns the countdown warning's cue (the HUD's onTimerWarn — the official countdown sound's moment).
 * @param {{ table: VoiceTable|null, on: boolean, phase: string, round: number, combat: boolean,
 *   pub: { bossRound?: unknown, hiddenRound?: unknown, [key: string]: unknown } | null | undefined, priv: VoicePriv | null | undefined,
 *   lp: number|null|undefined, getChess: GetChess }} o
 */
export function useThemeVoice({ table, on, phase, round, combat, pub, priv, lp, getChess }) {
  const R = useRef(/** @type {{ gate: ThemeVoiceGate, phase: string|null, state: VoiceState|null, seen: Map<string, number>, foughtLp: number|null }} */ (
    { gate: new ThemeVoiceGate(), phase: null, state: null, seen: new Map(), foughtLp: null }));
  const live = !!table && on;
  /** @param {string[]} fired */
  const say = (fired) => {
    const hit = fired.length ? R.current.gate.pick(fired, table, nowMs()) : null;
    if (hit) audio.themeVoice(hit.url);
  };
  useEffect(() => {
    const S = R.current;
    const prev = S.phase;
    S.phase = live ? phase : null;
    if (!live) { S.foughtLp = null; return; }
    if (prev === phase) return;
    if (combat && prev) S.foughtLp ??= Number.isFinite(lp) ? /** @type {number} */ (lp) : null;
    const fired = phaseTriggers({ prev, phase, round, bossRound: pub?.bossRound, hiddenRound: pub?.hiddenRound, foughtLp: S.foughtLp, lp });
    if (phase === 'PREP') S.foughtLp = null;
    say(fired);
  }, [live, phase, round]);
  const state = useMemo(() => (live ? voiceState(priv, getChess) : null), [live, priv]);
  useEffect(() => {
    const S = R.current;
    if (!state) { S.state = null; S.seen = new Map(); return; }
    const fired = stateTriggers(S.state, state, S.seen);
    S.state = state;
    say(fired);
  }, [state]);
  return () => { if (live) say(['AUTOCHESS_COUNTDOWN']); };
}
