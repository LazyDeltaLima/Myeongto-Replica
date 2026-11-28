// Operator voice: language choice and the 休整期 lines (local patch, docs/LOCAL-PATCH.md), on top of upstream's
// 干员战斗语音 (#73, public/js/audio.js voice / VoiceGate: 行动出发 / 行动开始 / 部署 / 作战中1-4 / 结算 in battle, its own
// channel and the 干员语音 volume slider).
//   * Language: Korean (`audio.voice`, the build's dub — fetch-assets --voice-lang=kr), Japanese (`audio.voiceJp`, the
//     twin of tools/assets/voice.mjs) or off, per browser (`sp.pref.voice`). audio.voice() reads the table given by
//     `audio.voiceTable` below. The background resource download (resources.js) only takes the chosen dub (voiceWanted).
//   * 选中干员 `select` (upstream keeps the prep silent; the owner wants it): when the player taps an own operator on the
//     board / bench — again on a tap of the one already selected — and a battle unit. Not when a drag to place starts,
//     and no 部署 `place` line when an operator is bought / rewarded (only its deploy SFX) — the owner's 卫戍协议 videos,
//     2026-10-08. The 部署 line when the player places one from the bench on the board (voiceForPlace, 2-5 2026-10-08), and when a board piece is built again on its tile (a move, a swap, a turn, an in-place promotion). They go through the same gate as the battle lines (a 选中 line never cuts a skill line: priority).
//   * The official scheduling (voicePolicy.js, owner 2026-10-06; official client 2026-10-10): no global gap, priority /
//     same-priority overlap / cooldown per official voice type (shared by every operator, from the line's end), a random
//     作战中; at each battle start (after the opening drop-in) a random own piece's 部署. 行动出发 / 行动开始 never: 卫戍协议
//     disables the client's card list, which both need (voicePolicy.js CARD_LIST_ON; voiceForRoutePreview stays the hook).
//
//   <VoiceSetting />           the settings row (ui/settings.js): language
//   voiceForPiece(piece, shown) screens/game.js: a tapped board / bench piece (shown = the record it shows: 自选 / 补位)
//   voiceForPlace(unit, uid)   screens/game.js: an operator built on a battle-field tile in the prep (部署)
//   voiceForUnit(info, id)     screens/game.js: a tapped battle unit
//   voiceForRoutePreview(ids)  screens/game.js: a battle-start route preview cursor appeared (render/fxroute.js) → 行动开始
//                              where the card list is on (never in 卫戍协议)
//   holdResultVoice(line)      screens/game.js onResult: the own battle's 结算 line, kept instead of played
//   playMatchEndVoice(res, me) screens/result.js: the kept line on a won settlement, if the player was not knocked out
//
// 结算 lines (owner 2026-10-07, from play on the official client): upstream says the 3星 / 非3星 / 高难 / 失败 line at
// the end of every battle; the official game is silent at a round's end and speaks only on the settlement after the
// boss is down (作战结束). A player knocked out during the run hears nothing. The line and the speaker stay upstream's
// pick (resultVoiceSlot / resultSpeaker) for the last battle the player fought; 行动失败 never goes with a win (a lost
// Hidden Core round after the cleared boss) → the 非3星 line.

import { html, MicroLabel } from './ui/components.js';
import { createStore, useStore, loadPref, savePref, store } from './store.js';
import { audio } from './audio.js';
import { data } from './data.js';
import { OfficialVoiceGate, createVoicePolicy } from './voicePolicy.js';
import { unitForm } from '../../shared/standIn.js';
/** @import { ChessRecord } from '../../shared/loadoutRecord.js' */
/** @import { Backups } from '../../shared/standIn.js' */
import { t, tc, N_ } from '../../shared/i18n.js';

const PREF = 'voice';
/** Voice languages offered with their labels: off, the build's dub (audio.voice) and the Japanese twin (audio.voiceJp). */
export const VOICE_LANGS = Object.freeze([['off', N_('关闭')], ['kr', N_('韩语')], ['jp', N_('日语')]]);
/** A voice language's label. 'off' is the switch sense of 关闭 (toggle::关闭: Off / 꺼짐), not the close button's. */
export const voiceLangLabel = (/** @type {string} */ id, /** @type {string} */ label) => (id === 'off' ? tc('toggle', '关闭') : t(label));

/** @param {unknown} raw @returns {{ lang: 'off'|'kr'|'jp' }} */
export function sanitizeVoice(raw) {
  const lang = raw && typeof raw === 'object' ? /** @type {{ lang?: unknown }} */ (raw).lang : undefined;
  return { lang: VOICE_LANGS.some(([id]) => id === lang) ? /** @type {'off'|'kr'|'jp'} */ (lang) : 'kr' };
}

export const voiceStore = createStore(sanitizeVoice(loadPref(PREF, null)));
voiceStore.subscribe((s) => savePref(PREF, sanitizeVoice(s)));

/**
 * The manifest's voice tables (data/assets.json `audio.voice` / `audio.voiceJp`: charId → its lines).
 * @typedef {Record<string, Record<string, unknown>>} VoiceTable
 * @typedef {{ audio?: { voice?: VoiceTable | null, voiceJp?: VoiceTable | null, [key: string]: unknown } | null, [key: string]: unknown }} VoiceManifest
 */
/** @param {unknown} lines @returns {boolean} */
const hasLines = (lines) => !!lines && typeof lines === 'object' && Object.keys(lines).length > 0;
/** @type {WeakMap<object, { jp: VoiceTable | null, table: VoiceTable }>} the Korean table with its fallbacks, per manifest table */
const KR_TABLES = new WeakMap();

/**
 * The Korean table with the Japanese lines of every operator the Korean dub lacks altogether (not on the KR server yet:
 * the voice source has no Korean file of it), maintainer decision 2026-11-13 — per operator, never per line, so an
 * operator never mixes two dubs. Built once per manifest table.
 * @param {VoiceManifest | null | undefined} manifest data/assets.json
 * @returns {{ table: VoiceTable }|null}
 */
function koreanWithFallback(manifest) {
  const kr = manifest?.audio?.voice || null, jp = manifest?.audio?.voiceJp || null;
  if (!kr && !jp) return null;
  const key = /** @type {VoiceTable} */ (kr || jp);
  const hit = KR_TABLES.get(key);
  if (hit && hit.jp === jp) return hit;
  /** @type {VoiceTable} */
  const table = { ...(kr || {}) };
  for (const [charId, lines] of Object.entries(jp || {})) if (!hasLines(table[charId]) && hasLines(lines)) table[charId] = lines;
  const out = { jp, table };
  KR_TABLES.set(key, out);
  return out;
}

/**
 * The voice table of a language in the manifest (null when off). Korean takes the Japanese lines of an operator it
 * lacks (koreanWithFallback).
 * @param {VoiceManifest | null | undefined} manifest data/assets.json
 * @param {string} [lang]
 */
export function voiceTableOf(manifest, lang = voiceStore.get().lang) {
  if (lang === 'off') return null;
  if (lang === 'jp') return manifest?.audio?.voiceJp || null;
  return koreanWithFallback(manifest)?.table || null;
}
audio.voiceTable = () => voiceTableOf(audio.getManifest());
// the dub a character's dubbed sounds follow (audio.js unitDub; docs/rules/audio.md 「더빙 효과음」)
audio.voiceLang = () => voiceStore.get().lang;

// the official battle voice rules (voicePolicy.js): its gate replaces upstream's VoiceGate, its policy drives the
// 作战中 / 行动开始 / opening-deployment choices in audio.js handleBattleEvents
audio.voiceGate = new OfficialVoiceGate();
audio.voicePolicy = createVoicePolicy({
  skillOf: (u) => unitSkillOf(typeof u?.defId === 'string' ? data.lookup('chess', u.defId) : null, u?.def, u?.skillIndex, data.get('backups')),
  slotsOf: (charId) => Object.keys(audio.voiceTable?.()?.[charId] || {}),
  // the battle start's speaker is one of the player's own pieces (AutoChessGameModeVoicePlugin._OnBattleStarted reads the
  // own battleChessInsts) — a teammate's operator on a shared field never says it
  own: (u) => { const me = store.get()?.me?.playerId; return u?.ownerId == null || !me || u.ownerId === me; },
});
// a match entered or left is a new game (VoicePlayer.OnGameReset): 行动出发 and the first 行动开始 come again (card list on)
store.subscribe((s, prev) => { if (!!s.match?.public !== !!prev?.match?.public) audio.voicePolicy?.newGame?.(); });

/**
 * The skill record a battle unit fights with (voicePolicy `skillOf`: its official voice type — 自动 60 / 50 with the 10 s
 * cooldown, 手动 70). `rec` is the unit's chess record (UnitInfo `defId`); when the unit's model `def` (UnitInfo `spine` —
 * the operator who fields it) is another character, the chess is a 自选 slot (0.2.0: `charId` null, no skills of its own)
 * or a 补位 chess (its record holds the replaced operator's skills) → the skill of that character's form at the chess's
 * status (data/backups.json — the form shared/diy.js / shared/standIn.js compose the fielded record from), by the unit's
 * skill index. 2026-10-08: 望 S1 / S2, 维什戴尔 S1, 阿斯卡纶 S1 (AUTO) were typed SKILL_ACTIVE.
 * @param {ChessRecord | null | undefined} rec data/chess.json record @param {string|null|undefined} def @param {number|null|undefined} skillIndex
 * @param {Backups | null | undefined} backups data/backups.json
 */
export function unitSkillOf(rec, def, skillIndex, backups) {
  if (!rec) return null;
  const byIndex = (/** @type {unknown} */ list) => (Number.isInteger(skillIndex) && Array.isArray(list) ? list.find((k) => k && k.index === skillIndex) ?? null : null);
  if (typeof def === 'string' && def.startsWith('char_') && def !== rec.charId) {
    const form = unitForm(backups, def, rec.status);
    if (form) return byIndex(form.skills);
  }
  return byIndex(rec.skills) ?? rec.skill ?? null;
}

/**
 * Whether the background download keeps a browser-resources.json entry: a voice file only in the chosen language —
 * with Korean, also the Japanese files of the operators Korean takes from Japanese (koreanWithFallback; wantedFiles).
 * @param {{ p: string }} f
 * @param {Set<string>|null} [jpOnly] the operators with Japanese files and no Korean ones
 */
export function voiceWanted(f, jpOnly = null) {
  const m = VOICE_FILE.exec(f?.p || '');
  if (!m) return true;
  const lang = voiceStore.get().lang;
  if (m[1] === lang) return true;
  return lang === 'kr' && m[1] === 'jp' && !!(jpOnly instanceof Set && jpOnly.has(m[2]));
}
const VOICE_FILE = /^\/assets\/audio\/voice\/([^/]+)\/([^/]+)\//;

/**
 * The browser-resources.json entries the background download keeps (resources.js): voiceWanted, with the operators that
 * have Japanese voice files and no Korean ones read off the list itself — the same operators koreanWithFallback gives
 * Japanese lines, without waiting for data/assets.json.
 * @template {{ p: string }} F
 * @param {F[]} listed
 * @returns {F[]}
 */
export function wantedFiles(listed) {
  const kr = new Set(), jp = new Set();
  for (const f of listed) {
    const m = VOICE_FILE.exec(f?.p || '');
    if (m?.[1] === 'kr') kr.add(m[2]); else if (m?.[1] === 'jp') jp.add(m[2]);
  }
  const jpOnly = new Set([...jp].filter((c) => !kr.has(c)));
  return listed.filter((f) => voiceWanted(f, jpOnly));
}

/** Voice key (charId, the model id like audio.js units) of a chess id; null for an item / token / DIY slot. @param {unknown} chessId */
export function chessVoiceId(chessId) {
  const rec = typeof chessId === 'string' ? data.lookup('chess', chessId) : null;
  return rec?.assets?.spine || rec?.charId || null;
}

/**
 * The operator of a board / bench piece the player tapped (screens/game.js pieceClick): its 选中干员 line.
 * `shown` = the record the own piece shows (screens/game.js ownShown): a filled 自选 slot's operator (0.2.0: the slot's
 * chess record has no charId / assets), a 补位 piece's stand-in (its own voice bank — the 预备干员 have none, so it is
 * silent like its battle unit, voiceForUnit) — without it the chess record's operator.
 * @param {{ kind?: string, id?: string, uid?: string|number }|null|undefined} piece
 * @param {{ charId?: string|null, assets?: { spine?: string|null }|null }|null} [shown]
 */
export function voiceForPiece(piece, shown = null) {
  if (!piece || piece.kind === 'item' || piece.kind === 'token') return;
  const id = shown && typeof shown === 'object' ? shown.assets?.spine || shown.charId || null : chessVoiceId(piece.id);
  if (typeof id === 'string' && id.startsWith('char_')) audio.voice(id, 'select', { unitKey: `prep:${piece.uid ?? id}` });
}

/**
 * An operator whose dummy the official client builds on a battle-field tile in the prep (screens/game.js: a committed
 * bench → board placement, or a piece the board keeps that render/app.js builds again — a move or a swap on the board, a
 * turn on its tile, an in-place promotion — as it drops in, pieceDeploy): its 部署 line. The client's
 * AutoChessDummyManager._OnCharacterPlaced emits ON_PLACE_AT_BATTLE_FIELD for every dummy it sets on a battle-field tile
 * outside the battle, and AutoChessGameModeVoicePlugin._OnCharacterPlacedAtBattle plays PLACE_CHAR for a character with
 * `playStartVocal` in the main prep state — a return to the bench (the hand's event) says nothing. Not a summon's (no
 * voice bank). docs/rules/audio.md 「오퍼레이터 음성」.
 * @param {{ kind?: string, spine?: string|null, defId?: string|null }|null|undefined} unit render piece info
 * @param {string|number|null} [uid]
 */
export function voiceForPlace(unit, uid = null) {
  if (!unit || unit.kind === 'item' || unit.kind === 'token') return;
  const id = unit.spine || (typeof unit.defId === 'string' ? chessVoiceId(unit.defId) : null);
  if (typeof id === 'string' && id.startsWith('char_')) audio.voice(id, 'place', { unitKey: `prep:${uid ?? id}` });
}

/**
 * A battle unit the player tapped (screens/game.js pieceClick, also on a re-tap): an operator's 选中干员 line — not an
 * enemy's, a summon's or a device's.
 * @param {{ side?: string, kind?: string, spine?: string|null, defId?: string|null }|null|undefined} info render UnitInfo
 * @param {string|number|null} [unitId]
 */
export function voiceForUnit(info, unitId = null) {
  if (!info || info.side === 'enemy' || info.kind === 'token' || info.kind === 'device') return;
  const id = info.spine || (typeof info.defId === 'string' ? chessVoiceId(info.defId) : null);
  if (typeof id === 'string' && id.startsWith('char_')) audio.voice(id, 'select', { unitKey: `battle:${unitId ?? id}` });
}

/**
 * An official route preview cursor of the battle's start appeared on a field of the player's own (render/fxroute.js
 * createBattleCursors onSpawn → render/app.js 'routePreview' → screens/game.js): 行动开始 — the client's
 * VoicePlayer._OnPreviewCursorSpawn, once per cursor spawn: the first time at once, later only after 3 s
 * without an enemy on the field (audio.noEnemyMs), said by a random card but the last one who said it; when that line
 * cannot play, once more by a random card (its retry without a voice query). The handler first checks
 * UIController.HasFunction(CARD_LIST), which 卫戍协议 turns off (AutoChessUIPlugin.OnGameInit) — so it says nothing here
 * (voicePolicy.js encounter → null). [추정] the cards (m_cardDataList, the battle
 * deck) = the operators on the own board. The boss-prep route preview (our feature) never calls this (관리자 결정
 * (2026-10-10)).
 * @param {string[]} cards charIds of the own board's operators
 */
export function voiceForRoutePreview(cards) {
  const pol = audio.voicePolicy;
  if (!pol?.encounter) return;
  const list = (Array.isArray(cards) ? cards : []).filter((c) => typeof c === 'string' && c.startsWith('char_'));
  const id = pol.encounter(list, audio.noEnemyMs());
  if (!id) return;
  const opts = { unitKey: `enc:${id}`, type: 'ENCOUNTER_ENEMY' };
  let said = audio.voice(id, 'faceEnemy', opts) ? id : null;
  if (!said) { const other = pol.anyCard(list); if (other && audio.voice(other, 'faceEnemy', opts)) said = other; }
  pol.encountered(said);
}

/** @type {{ charId: string, slot: string } | null} */
let heldResult = null;
// a new match (or leaving one) empties m.public / m.result: a line kept from the last run never reaches the next
store.subscribe((s, prev) => { if (!s.match?.public && !s.match?.result && (prev?.match?.public || prev?.match?.result)) heldResult = null; });

/** Keep the own battle's 结算 line (screens/game.js onResult) for the settlement. @param {{ charId: string, slot: string }|null} line */
export function holdResultVoice(line) {
  if (line && typeof line.charId === 'string' && typeof line.slot === 'string') heldResult = { charId: line.charId, slot: line.slot };
}

/**
 * The settlement's line (pure): the kept line on a win when the player is still in; null otherwise.
 * @param {{ charId: string, slot: string }|null} held
 * @param {{ victory?: boolean, players?: Array<{ playerId?: string, alive?: boolean }> }|null} res normalizeResult()
 * @param {string|null|undefined} myId
 */
export function matchEndVoice(held, res, myId) {
  if (!held || !res?.victory) return null;
  const me = Array.isArray(res.players) ? res.players.find((p) => p && p.playerId === myId) : null;
  if (!me || me.alive === false) return null;
  return { charId: held.charId, slot: held.slot === 'resultLose' ? 'resultTwo' : held.slot };
}

/**
 * screens/result.js: say the kept line once (the settlement screen mounted).
 * @param {Parameters<typeof matchEndVoice>[1]} res @param {string|null|undefined} myId
 */
export function playMatchEndVoice(res, myId) {
  const line = matchEndVoice(heldResult, res, myId);
  heldResult = null;
  if (line) audio.voice(line.charId, line.slot);
}

/** Settings row (ui/settings.js): the voice language (the volume is upstream's 干员语音 slider). */
export function VoiceSetting() {
  const s = useStore((x) => x, Object.is, voiceStore);
  return html`<div class="set-row">
      <span class="set-row__label">${t('语音语言')}<${MicroLabel}>VOICE LANGUAGE<//></span>
      <div class="set-seg" role="radiogroup">
        ${VOICE_LANGS.map(([id, label]) => html`<button key=${id} type="button" role="radio" aria-checked=${s.lang === id ? 'true' : 'false'}
          class=${s.lang === id ? 'is-on' : ''} onClick=${() => setVoiceLang(id)}>${voiceLangLabel(id, label)}</button>`)}
      </div>
    </div>`;
}

/** Choose the voice language (settings row, resources.js consent card): saved, the playing line stops, the download
 *  list is re-filtered. @param {string} id */
export function setVoiceLang(id) {
  if (voiceStore.get().lang === id || !VOICE_LANGS.some(([x]) => x === id)) return;
  voiceStore.set(sanitizeVoice({ ...voiceStore.get(), lang: id }));
  try { audio._stopVoice(); } catch { /* ignore */ }
  for (const fn of langListeners) { try { fn(); } catch { /* ignore */ } }
}

/** @type {Array<() => void>} */
const langListeners = [];
/** resources.js: re-filter the download list when the language changes. @param {() => void} fn */
export function onVoiceLangChange(fn) { langListeners.push(fn); }
