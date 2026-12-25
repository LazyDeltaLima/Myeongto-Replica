// 「协议启动！」 VS — the 规程 season's battle-ready screen over BATTLE_CHECK (screens/game.js), in every season while
// settings → 画面 「协议启动画面」 is on (the default; off = ui/protocolBoot.js; maintainer decisions 2026-11-28, 2026-11-29). It is the official prefab autochess_battle_ready_state with its
// name card (autochess_ready_name_card_item) and Spine slots (autochess_battle_ready_player_spine_item /
// _enemy_spine_item), drawn from the film JSONs tools/local-extract/season_ui.py extracts (data/local-assets.json group
// season/act3autochess/battleready): every node is a div laid out by its RectTransform (ui/clipFilm.js rectOf, on the
// 1280×720 canvas expanded to the screen: canvasFit) and every clip is sampled at its second (clipFilm.js sampleClip /
// evalCurve): the entry clip autochess_ready_entry (3.73 s), the dots' loop autochess_ready_connect_loop (2 s), each
// card's autochess_show_name_card and each slot's autochess_show_spine, player i's and enemy i's slot and card at
// 1.26 s + i × 0.05 s (_slotEnterStartDelay, _slotEnterInterval) [ASSUMED·CN: the order — the official group view that
// picks it is CN-only, not read; maintainer check 2026-11-28]. Docs: docs/rules/ui.md 「협의 가동 VS 화면」.
// Five to eight people (an 8-seat co-op room; maintainer decisions 2026-11-28, 2026-11-29) take a back row of Spine
// slots and a second column of cards, person i entering with person i − 4 (VS_BACK below) [ASSUMED·화면: the official
// prefab and screens stop at four]; four or fewer keep the official layout.
//
// Who is drawn (maintainer decisions 2026-11-28): the human players only, in m.public order from root_1 (no AI seat, a
// solo run one slot); each one's card operator — m.public players[].card, the server's (the seat card, else its default
// one: shared/cardOperators.js defaultCard) — as the battle Front model of the body it fights as (cards.json `body`,
// wearing the seat's skin of it when the skin data allows: render/skin-gate.js) playing Idle [ASSUMED·CN: the official
// slot's adapter is CN-only; the battle Front Idle is what the official shots show], at the slot's _spineScale 0.5, and
// its avatar on the card, in that skin's avatar where the skin pictures allow (ui/skins.js skinPicture; the official card
// shows the account's; there are no accounts). The skin lists the screen opens without (a page that has not loaded them
// yet) are waited for until shortly before the first slot enters, and the skin model and avatar then take the slot
// (mountBattleReady `later`). The enemy side: the leader
// (m.public bossId, its icon autochess_icon_boss) then up to three 特训敌人 types (m.public factions, 特异 left out), each
// as its type's enemy of shared/battleReady.js (a hand table) at 0.375 fitted inside 420 × 390 (_spineBoundsMaxSize),
// facing left; the leader drawn in front. A Spine that has not loaded 2 s after the screen opened stays out
// (_spineLoadTimeout): its slot keeps only its light column.
//
// Every graphic under the name cards is drawn with its official material (ui/uiMaterial.js: the shaders' own
// arithmetic) — the Spine slots' light columns in the Spine canvas between each slot's model, and all of
// group_common_bg, group_bg and group_chain_line (the mattes, stripe, terrain, rings, Rhodes logo, glows, chain lines) in
// one backdrop canvas below the cards, in the prefab's order (their divs stay for the layout, unpainted). That canvas
// first lays a dark teal field (VS_BACKDROP) for the scene behind the state (the previous screen in the client), so its
// additive layers add to what lies under them as the official ones do.
// [ASSUMED·CN: the card list's spacing is the prefab's 59 units; the official capture shows ≈ 56.9 — not explained]
// Card names on a short screen (maintainer decision 2026-11-28): never under NAME_MIN_PX, grown upwards off the dots
// row, the box widening away from its aligned side so a 12-character name is not cut.
// Its clock starts at its first frame, and what it would build on its first frames (renderer, Spine models, pictures)
// is made in the steps before BATTLE_CHECK (prewarmBattleReady, ui/beforeBattle.js): the screen is drawn frame by
// frame, so a long task there shows as stutter.
import { html } from './components.js';
import { useLayoutEffect, useRef } from '../../vendor/hooks.module.js';
import { data, localAsset } from '../data.js';
import { avatarUrl, spineEntry, loadSpineData } from '../assets.js';
import { evalCurve, sampleClip, rectOf, canvasFit, setter } from './clipFilm.js';
import { graphicMaterial, materialTextures, radialLayer, uiLayer } from './uiMaterial.js';
import { reducedMotion } from './device.js';
import { settingsStore } from './settings.js';
import { factionTypes } from './gameLogic/enemies.js';
import { sortedPlayers } from './gameLogic/shared.js';
import { ensurePixi } from '../render/app/pixi.js';
import { pageSkinGate } from '../render/skin-gate.js';
import { skinArt, skinPicture, loadSkinCatalog, skinsStore } from './skins.js';
import { beforeBattle } from './beforeBattle.js';
import { VS_TYPE_ENEMIES, VS_SKIP_TYPE } from '../../../shared/battleReady.js';
import { cardPool, defaultCard } from '../../../shared/cardOperators.js';
import { playerName } from '../../../shared/botNames.js';
import { t } from '../../../shared/i18n.js';
/** @import { ClipCurve, CurveKey, KeyValue, ClipValues, StyleKey } from './clipFilm.js' */
/** @import { CardEntry } from '../../../shared/cardOperators.js' */
/** @import { FilmMaterial, FilmSprite } from './fxCommon.js' */
/** @import { UiLayer, UiMat } from './uiMaterial.js' */

/**
 * The film files of this screen (season_ui.py screen_film), the fields read.
 * @typedef {{ type: number, color: number[], sprite?: string | null, mat?: string }} VsImage
 * @typedef {{ color: number[], mat?: string }} VsRaw
 * @typedef {{ size: number, align: number, color: number[] }} VsText
 * @typedef {{ p: string, active: boolean, amin: number[], amax: number[], pos: number[], size: number[], piv: number[],
 *   scale: number[], rot?: number[], alpha?: number, img?: VsImage, raw?: VsRaw, text?: VsText,
 *   scripts?: { class: string, fields?: Record<string, unknown> }[] }} VsNode
 * @typedef {{ length: number, curves: ClipCurve[] }} VsClip
 * @typedef {{ version: number, canvas: number[], nodes: VsNode[], clips: Record<string, VsClip>,
 *   materials?: Record<string, FilmMaterial>, sprites?: Record<string, FilmSprite> }} VsFilm
 * @typedef {{ state: VsFilm, card: VsFilm, player: VsFilm, enemy: VsFilm }} VsFilms
 * @typedef {{ skel: string, anims?: { idle?: unknown } | null, [key: string]: unknown }} VsSpine  a data/assets.json Spine entry
 * @typedef {{ name: string, avatar: string | null, spine: VsSpine | null, playerId: string, skinId?: unknown,
 *   body?: string | null, charId?: string | null }} VsPerson  `skinId` the seat's skin of the card operator (`charId`),
 *   `body` the model it fights as
 * @typedef {{ name: string, icon: string | null, spine: VsSpine | null, leader: boolean }} VsEnemy
 * @typedef {{ people: VsPerson[], enemies: VsEnemy[] }} VsModel
 * @typedef {{ playerId?: unknown, name?: unknown, isBot?: unknown, card?: unknown, skins?: unknown }} VsPlayer  a
 *   m.public players[] row, the fields read
 */

/** The local art group of the screen and of the 特训敌人 type icons. */
export const VS_GROUP = 'season/act3autochess/battleready';
export const VS_ICONS = 'season/act3autochess/enemytypeicon';
const FILMS = /** @type {const} */ ({ state: 'film_autochess_battle_ready_state', card: 'film_autochess_ready_name_card_item',
  player: 'film_autochess_battle_ready_player_spine_item', enemy: 'film_autochess_battle_ready_enemy_spine_item' });
/** _slotEnterStartDelay / _slotEnterInterval (AutoChessBattleReadyState, AutoChessBattleReadyGroupView). */
const SLOT_AT = 1.26, SLOT_STEP = 0.05;
/** Every clip is over (the entry 3.73 s; the last slot's 1 s from 1.41 s): from here only the dots and the Spine idle run. */
export const VS_END = 3.8;
/** _spineLoadTimeout (s): a Spine loaded later stays out. */
const SPINE_TIMEOUT = 2;
/** How long before the first slot enters (s) the screen stops waiting for skin lists it opened without (header). */
const SKIN_LATE_MARGIN = 0.3;
/** _spineScale of the player slot; the enemy slot's scale and the box its model is fitted in (_spineBoundsMaxSize). */
const PLAYER_SCALE = 0.5, ENEMY_SCALE = 0.375, ENEMY_BOX = [420, 390];
/** The card name's least size in CSS px (header). */
export const NAME_MIN_PX = 14;
const MAX_SIDE = 4;
/** At most this many people: an 8-seat co-op room. Five or more take two rows of Spines and two columns of cards (below). */
const MAX_PEOPLE = 8;
/**
 * Five or more people (maintainer decisions 2026-11-28, 2026-11-29; four or fewer keep the official layout) [ASSUMED·화면:
 * the official prefab and screens stop at four]: people 5–8 are a back row — the front slot root_1…4 moved half its
 * 100-unit pitch right and one slot height (100) up, its root scaled 0.8 (the model and its light columns with it, the
 * feet in place), drawn behind the front row and not darkened (provisional) — and a second column of cards
 * (vsColumnLeft). Person i enters with its front partner i mod 4.
 */
export const VS_BACK = { dx: 50, dy: 100, k: 0.8 };
/** The players' card list's VerticalLayoutGroup: padding top 21, left 5, spacing −1 → 59 a row (cards 206 × 60). */
const LIST_TOP = 21, LIST_LEFT = 5, ROW = 59, CARD_W = 206, CARD_H = 60;
const PLAYER_SPINE = /^group_spine\/group_player\/root_(\d)$/, ENEMY_SPINE = /^group_spine\/group_enemy\/root_(\d)$/;
/** @param {string} h #rrggbb @returns {number[]} rgb 0–1 */
const hexRgb = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16) / 255);
/**
 * The dark teal field behind the state (③: the client shows the previous screen there): an elliptical gradient, radii
 * 120 % × 90 % of the screen about (55 %, 45 %) — the backdrop canvas draws it (uiMaterial.js radialLayer), the page's
 * CSS (VS_BACKDROP_CSS) is the same gradient under it while that canvas is not there.
 */
export const VS_BACKDROP = { at: [0.55, 0.45], r: [1.2, 0.9], stops: [{ at: 0, hex: '#16302a' }, { at: 0.45, hex: '#12231f' }, { at: 1, hex: '#0e1816' }]
  .map((x) => ({ ...x, rgb: hexRgb(x.hex) })) };
export const VS_BACKDROP_CSS = `radial-gradient(${VS_BACKDROP.r[0] * 100}% ${VS_BACKDROP.r[1] * 100}% at ${VS_BACKDROP.at[0] * 100}% ${VS_BACKDROP.at[1] * 100}%, `
  + `${VS_BACKDROP.stops.map((x) => `${x.hex} ${x.at * 100}%`).join(', ')})`;

/**
 * The state film's graphics the backdrop canvas draws (header): every Image under the top-level nodes before
 * group_name_card (group_common_bg, its two mattes, group_bg, group_chain_line), in the film's order — the order Unity
 * draws them.
 * @param {readonly VsNode[]} nodes @returns {VsNode[]}
 */
export function vsBackdropNodes(nodes) {
  const stop = nodes.findIndex((n) => n.p === 'group_name_card');
  return nodes.slice(0, Math.max(0, stop)).filter((n) => n.p && n.img);
}

// ---- who is drawn (pure) --------------------------------------------------------------------------------------------

/**
 * The players the screen draws: the humans of m.public players (in that order), at most eight — five or more in two
 * rows (VS_BACK) — (maintainer decisions 2026-11-28: no AI slot).
 * @template {VsPlayer} P @param {readonly P[] | null | undefined} players @returns {P[]}
 */
export function vsPeople(players) {
  return (Array.isArray(players) ? players : []).filter((p) => p && p.isBot !== true && typeof p.playerId === 'string').slice(0, MAX_PEOPLE);
}

/**
 * The state film's nodes with the back row's slots root_5…root_n (n people, five or more; else the nodes as they are):
 * copies of root_1…4 moved and scaled by VS_BACK (Unity's y up), right after group_player so the front row lies over
 * them. A new list; the film itself is shared and stays as it is.
 * @param {readonly VsNode[]} nodes @param {number} n @returns {VsNode[]}
 */
export function vsBackNodes(nodes, n) {
  const out = [...nodes];
  if (n <= MAX_SIDE) return out;
  const at = out.findIndex((x) => x.p === 'group_spine/group_player') + 1;
  const back = [];
  for (let i = MAX_SIDE; i < Math.min(n, MAX_PEOPLE); i++) {
    const fr = out.find((x) => x.p === `group_spine/group_player/root_${i - MAX_SIDE + 1}`);
    if (fr) back.push({ ...fr, p: `group_spine/group_player/root_${i + 1}`, pos: [fr.pos[0] + VS_BACK.dx, fr.pos[1] + VS_BACK.dy], scale: [VS_BACK.k, VS_BACK.k] });
  }
  out.splice(at, 0, ...back.reverse());
  return out;
}

/**
 * The player card's name box and decoration in the card (units), from the card film: group_left/text_name (its left,
 * width and size) and group_left/card_deco_left (its right end); null when the film lacks them.
 * @param {readonly VsNode[]} nodes @returns {{ nameLeft: number, nameBox: number, nameSize: number, decoRight: number } | null}
 */
export function vsCardGeom(nodes) {
  const name = nodes.find((x) => x.p === 'group_left/text_name'), deco = nodes.find((x) => x.p === 'group_left/card_deco_left');
  if (!name?.text || !deco) return null;
  const nr = rectOf(name, CARD_W, CARD_H), dr = rectOf(deco, CARD_W, CARD_H); // group_left fills the 206 × 60 card
  return { nameLeft: nr.left, nameBox: nr.w, nameSize: name.text.size, decoRight: dr.left + dr.w };
}

/**
 * Where the second card column starts, from the list's left padding (maintainer decision 2026-11-29: it follows the
 * first column's names): the first column's widest card — its name's right end (`nameW`, the widest of the four names
 * measured at the prefab size; grown with the name where that is under NAME_MIN_PX: `nameUnits`), never left of the
 * card's decoration — plus the list's own left padding, so the second column stands off the first as the first stands
 * off the list's edge; at most the name box's right end (a 12-character name). [ASSUMED·화면: the official screens stop
 * at four]
 * @param {ReturnType<typeof vsCardGeom>} g @param {number} nameUnits @param {number} nameW
 */
export function vsColumnLeft(g, nameUnits, nameW) {
  if (!g) return CARD_W + LIST_LEFT;
  const k = Math.max(g.nameSize, nameUnits) / g.nameSize;
  return Math.min(g.nameLeft + g.nameBox * k, Math.max(g.decoRight, g.nameLeft + nameW * k) + LIST_LEFT);
}

/**
 * Person i's name card cell in the players' list (canvas units) of n people: one column of rows; five or more people
 * take two columns of four, the second one at `colLeft` (vsColumnLeft) right of the first.
 * @param {number} i @param {number} n @param {number} [colLeft] @returns {{ left: number, top: number, w: number, h: number }}
 */
export function vsCardCell(i, n, colLeft = 0) {
  const two = n > MAX_SIDE;
  const col = two ? Math.floor(i / MAX_SIDE) : 0, row = two ? i % MAX_SIDE : i;
  return { left: LIST_LEFT + col * colLeft, top: LIST_TOP + row * ROW, w: CARD_W, h: CARD_H };
}

/** The entry order: person i enters with its front partner i mod 4 (maintainer decision 2026-11-29). @param {number} i */
export const vsEntryIndex = (i) => i % MAX_SIDE;

/**
 * A player's card operator: m.public players[].card (the server's), else the same default the seat card draws (an
 * older server's view); null without cards.json.
 * @param {VsPlayer} p @param {{ operators?: unknown } | null | undefined} file data/cards.json @param {unknown} season
 * @returns {CardEntry | null}
 */
export function vsCard(p, file, season) {
  const ops = /** @type {CardEntry[]} */ (Array.isArray(file?.operators) ? file.operators.filter((o) => o && typeof o.charId === 'string') : []);
  const id = typeof p.card === 'string' ? p.card : '';
  return (id && ops.find((o) => o.charId === id)) || defaultCard(cardPool(ops, season), p.playerId);
}

/**
 * The enemy side (header): the leader, then the match's 特训敌人 types but 特异 — at most three — each as its enemy of the
 * table (one for every season). A type the table lacks is left out (test/ui/battle-ready.test.js keeps the table whole).
 * @param {{ bossId?: unknown, factions?: unknown }} pub m.public
 * @param {{ boss: (id: string) => { enemyKey?: unknown, name?: unknown } | null | undefined,
 *   factions?: { types?: Record<string, { name?: unknown, icon?: unknown }> } | null }} gd the page's game data (names localized)
 * @returns {{ enemy: string, name: string, icon: string, leader: boolean }[]}
 */
export function vsEnemyList(pub, gd) {
  const table = /** @type {Readonly<Record<string, string>>} */ (VS_TYPE_ENEMIES);
  /** @type {{ enemy: string, name: string, icon: string, leader: boolean }[]} */
  const out = [];
  const boss = typeof pub.bossId === 'string' && pub.bossId ? gd.boss(pub.bossId) : null;
  if (boss && typeof boss.enemyKey === 'string') out.push({ enemy: boss.enemyKey, name: String(boss.name ?? ''), icon: 'autochess_icon_boss', leader: true });
  const types = gd.factions?.types || {};
  for (const k of factionTypes(pub.factions)) {
    if (k === VS_SKIP_TYPE || !table[k] || out.length >= MAX_SIDE) continue;
    const ty = types[k] || {};
    out.push({ enemy: table[k], name: String(ty.name ?? k), icon: typeof ty.icon === 'string' ? ty.icon : '', leader: false });
  }
  return out;
}

// ---- the art --------------------------------------------------------------------------------------------------------

/** The four films with every sprite loaded, null: not (yet). @type {VsFilms | null} */
let films = null;
/** @type {Promise<VsFilms | null> | null} */
let loading = null;
/** Callers waiting for the art (whenBattleReady). @type {Set<() => void>} */
const waiting = new Set();

/**
 * The screen's pictures (the films' sprites, the avatars, the type icons), fetched and decoded off the main thread
 * (`decode()`) ahead of the screen and kept, so the CSS that draws them finds them decoded. @type {Map<string, { im: HTMLImageElement, p: Promise<void> }>}
 */
const pictures = new Map();
/** @param {string} url @returns {Promise<void>} */
function loadImg(url) {
  let rec = pictures.get(url);
  if (!rec) {
    const im = new Image();
    im.decoding = 'async';
    im.src = url;
    const p = im.decode().catch(() => { pictures.delete(url); throw new Error(`load ${url}`); });
    rec = { im, p };
    pictures.set(url, rec);
  }
  return rec.p;
}

/** The sprites a film draws and the textures its materials read. @param {VsFilm} f */
function spritesOf(f) {
  /** @type {Set<string>} */
  const out = new Set();
  for (const n of f.nodes) {
    if (n.img?.sprite) out.add(n.img.sprite);
    const g = n.img || n.raw;
    const m = g?.mat ? graphicMaterial(f, g, !n.img) : null;
    if (m) for (const t of materialTextures(m)) out.add(t);
  }
  return out;
}

/** A texture entry of the screen's group as its decoded image (null: not loaded). @param {string} name */
function vsImage(name) {
  const url = localAsset(VS_GROUP, name);
  return (url && pictures.get(url)?.im) || null;
}

/** True when the screen's films and sprites are all in (screens/game.js shows the loading screen alone until then). */
export const battleReadyArt = () => !!films;

/**
 * Fetch the films and their sprites once per page (screens/game.js, while the briefing and the draft run). A missing
 * file never makes the art ready: the loading screen alone covers BATTLE_CHECK then.
 * @returns {Promise<VsFilms | null>}
 */
export function preloadBattleReady() {
  if (!warmWatch && typeof document !== 'undefined') warmWatch = beforeBattle(warmFromStore);
  if (films) return Promise.resolve(films);
  if (!loading && typeof Image === 'function') {
    loading = (async () => {
      await data.load('local');
      /** @type {Partial<VsFilms>} */
      const out = {};
      for (const [k, name] of /** @type {[keyof VsFilms, string][]} */ (Object.entries(FILMS))) {
        const url = localAsset(VS_GROUP, name);
        if (!url) return null;
        const f = /** @type {VsFilm} */ (await (await fetch(url)).json());
        if (f?.version !== 1) return null;
        out[k] = f;
      }
      const all = /** @type {VsFilms} */ (out);
      const names = new Set(Object.values(all).flatMap((f) => [...spritesOf(f)]));
      await Promise.all([...names].map((n) => {
        const u = localAsset(VS_GROUP, n);
        return u ? loadImg(u) : Promise.reject(new Error(`no ${n}`));
      }));
      films = all;
      for (const fn of [...waiting]) fn();
      waiting.clear();
      return all;
    })().catch((err) => { console.warn('[battle-ready] art not loaded', err); loading = null; return null; });
  }
  return loading || Promise.resolve(null);
}

/**
 * Call `fn` once the art is in (at once when it is); returns the unsubscribe — screens/game.js waits this way inside
 * BATTLE_CHECK, as for ui/protocolBoot.js whenBootArt.
 * @param {() => void} fn
 */
export function whenBattleReady(fn) {
  if (films) { fn(); return () => {}; }
  waiting.add(fn);
  void preloadBattleReady();
  return () => { waiting.delete(fn); };
}

// ---- ahead of BATTLE_CHECK ------------------------------------------------------------------------------------------
// What the screen would build on its first frames — the WebGL renderer, the Spine models parsed and their pages on the
// GPU, the pictures decoded — is made in the steps before BATTLE_CHECK (ui/beforeBattle.js), when the people and the
// enemy types are already known (m.public players[].card, bossId, factions): each of these took 10–35 ms of the main
// thread at the screen's start, which the frame-by-frame screen showed as stutter. The renderer is handed to the next
// screen (takeWarmApp); the parsed models stay in PIXI.Assets, so the screen's own loads find them.

/**
 * The renderers made ahead — the Spine canvas's with the slots' models built for it (in slotEntries order, null where
 * none), and the backdrop canvas's — until a screen takes them (any: the PIXI.Applications and pixi-spine Spines of the
 * classic-script global). `drawn`: the light columns and the backdrop have been drawn once into them.
 * @typedef {{ skel: string, sp: any } | null} VsWarmSpine  any: a pixi-spine Spine
 * @typedef {{ app: any, bg: any, spines: VsWarmSpine[], drawn: boolean }} VsWarm  any: classic-script PIXI objects
 */
/** @type {Promise<VsWarm> | null} */
let warmApp = null;
/** How long the warm-up waits for the skin lists (ms). */
const SKIN_WAIT_MS = 1500;

/**
 * When the work ahead is (re)made: one run per match (`key`: the people and the enemies) and per look of its slots — the
 * skins and skin avatars the lists allow (`look()`, read again on every call) — so lists, a catalogue or skin files that
 * come after the first run's wait make it again, and a call that would change nothing does not. A run in flight that has
 * not read its look yet (`built` not called) is left to it.
 */
export function createVsWarmPlan() {
  let key = '', run = 0;
  /** @type {string | null} */
  let made = null;
  return {
    /** The id of the run to start for this match, null when the one there serves. @param {string} k @param {() => string} look */
    claim(k, look) {
      if (k === key && (made === null || made === look())) return null;
      key = k;
      made = null;
      return ++run;
    },
    /** Run `id` builds `look` now. @param {number} id @param {string} look */
    built(id, look) { if (id === run) made = look; },
    /** Run `id` is still the one. @param {number} id */
    current: (id) => id === run,
    /** The screen took the renderer: the next call warms again. */
    reset() { key = ''; made = null; run++; },
  };
}
const warmPlan = createVsWarmPlan();

/**
 * The slots' models of `entries` into `made` (the renderer's, VsWarm.spines): a slot that already has its skeleton's
 * model keeps it, else one is loaded and made and replaces the slot's. It stops, writing nothing more, once `stale()`.
 * @template {{ skel: string }} E
 * @param {readonly (E | null | undefined)[]} entries @param {VsWarmSpine[]} made
 * @param {(e: E) => Promise<unknown>} load @param {(sd: any, e: E, j: number) => any} make  any: classic-script PIXI
 * @param {() => boolean} stale
 * @returns {Promise<any[] | null>} the models made by this call, null when it stopped (any: pixi-spine Spines)
 */
export async function vsWarmSpines(entries, made, load, make, stale) {
  const drop = (/** @type {number} */ j) => { made[j]?.sp.destroy({ children: true }); made[j] = null; };
  const fresh = [];
  for (const [j, e] of entries.entries()) {
    if (!e) { drop(j); continue; }
    if (made[j]?.skel === e.skel) continue;
    try {
      const sd = await load(e);
      if (stale()) return null;
      drop(j);
      const sp = make(sd, e, j);
      made[j] = { skel: e.skel, sp };
      fresh.push(sp);
    } catch { made[j] ??= null; /* the screen tries it again */ }
  }
  for (let j = entries.length; j < made.length; j++) drop(j);
  made.length = entries.length;
  return fresh;
}
/** The store watch (ui/beforeBattle.js), once per page. @type {(() => void) | null} */
let warmWatch = null;

/** A PIXI.Application for the Spine canvas. @param {any} P the page's PIXI (any: a classic-script global) */
const newApp = (P) => new P.Application({ width: 1, height: 1, backgroundAlpha: 0, antialias: true, autoStart: false,
  resolution: Math.min(2, globalThis.devicePixelRatio || 1), autoDensity: false });

/**
 * A slot's model: its Idle looping (the entry's `anims.idle`, else 'Idle', else the first clip), slot i out of step.
 * @param {any} P the page's PIXI (any: a classic-script global) @param {any} sd its parsed skeleton (any: pixi-spine data)
 * @param {VsSpine} entry @param {number} i the slot's index on its side
 */
function slotSpine(P, sd, entry, i) {
  const sp = new P.spine.Spine(sd);
  sp.autoUpdate = false;
  const want = entry.anims?.idle;
  const idle = typeof want === 'string' ? want : 'Idle';
  const name = sd.animations.some((/** @type {{ name: string }} */ a) => a.name === idle) ? idle : sd.animations[0]?.name;
  if (name) sp.state.setAnimation(0, name, true);
  sp.update(0.5 + i * 0.37); // the slots out of step
  return sp;
}

/** The renderer and models made ahead, for the screen that opens now (null: none — it makes its own). @returns {Promise<VsWarm | null>} */
function takeWarmApp() {
  const p = (warmApp || Promise.resolve(null)).catch(() => null); // no WebGL ahead: the screen tries its own
  warmApp = null;
  warmPlan.reset();
  return p;
}

/** The skin gate this screen asks (render/skin-gate.js), made on first use. @type {ReturnType<typeof pageSkinGate> | null} */
let skinGate = null;
const vsSkinGate = () => (skinGate = skinGate || pageSkinGate(() => settingsStore.get().otherSkins !== false));

/**
 * The model a person's slot wears: the seat's skin of the card operator when the gate allows it (render/skin-gate.js).
 * @param {ReturnType<typeof pageSkinGate>} gate @param {unknown} myId
 * @returns {(p: VsPerson, base: VsSpine) => VsSpine | null}
 */
const vsSkin = (gate, myId) => (p, base) => {
  if (typeof p.skinId !== 'string' || !p.skinId) return null;
  const got = gate.model({ skin: p.skinId, side: 'ally', ownerId: p.playerId, mine: p.playerId === myId, spine: p.body, defId: p.body }, () => base);
  return /** @type {VsSpine | null} */ (got?.front ?? null);
};

/** Every slot's Spine entry, the people's with their skin. @param {VsModel} model @param {(p: VsPerson, base: VsSpine) => VsSpine | null} [skin] */
const slotEntries = (model, skin) => [...model.people.map((p) => (p.spine ? (skin?.(p, p.spine) || p.spine) : null)),
  ...model.enemies.map((e) => e.spine)];

/**
 * The people's card avatars in the skin each one's slot wears (header): the seat's skin of the card operator — one's own
 * always, another Doctor's while 其他玩家的皮肤 (`others`) is on — when the skin pictures allow it (ui/skins.js
 * skinPicture, `ctx`: the skin data downloaded, the catalogue listing the skin for the body or the card operator, the
 * picture cached); else the default avatar. A new model, the rest as it was.
 * @param {VsModel} model @param {unknown} myId @param {Parameters<typeof skinPicture>[3]} ctx @param {boolean} others
 * @returns {VsModel}
 */
export function vsSkinAvatars(model, myId, ctx, others) {
  return { ...model, people: model.people.map((p) => {
    if (typeof p.skinId !== 'string' || !p.skinId || (!others && p.playerId !== myId)) return p;
    const pic = skinPicture(p.skinId, [p.body, p.charId].filter(Boolean), 'avatar', ctx);
    return pic ? { ...p, avatar: pic } : p;
  }) };
}

/**
 * The screen's model with the skin avatars this page allows now (vsSkinAvatars).
 * @param {readonly VsPlayer[]} players @param {{ bossId?: unknown, factions?: unknown }} pub
 * @param {Parameters<typeof battleReadyModel>[2]} gd @param {unknown} season @param {unknown} myId
 */
const vsModel = (players, pub, gd, season, myId) => vsSkinAvatars(battleReadyModel(players, pub, gd, season), myId,
  skinArt(), settingsStore.get().otherSkins !== false);

/** The skin catalogue (the avatars' list) loaded, when the skin data is downloaded and it is not yet. @returns {Promise<void>} */
const skinCatalog = () => (skinArt().ready && !skinsStore.get().catalog ? loadSkinCatalog().then(() => undefined) : Promise.resolve());

/**
 * Make the screen's work ahead for this match (header): the films and their sprites, the avatars and type icons decoded,
 * the renderer, every slot's Spine parsed and drawn once into it (the pages go up to the GPU). A call with the same
 * people and enemies does nothing unless the skins the slots and cards would wear have changed since (the lists or the
 * catalogue came late): then the changed models and avatars are made, the rest kept (createVsWarmPlan).
 * @param {readonly VsPlayer[]} players m.public players (sorted) @param {{ bossId?: unknown, factions?: unknown }} pub
 * @param {Parameters<typeof battleReadyModel>[2]} gd @param {unknown} season @param {unknown} myId
 * @returns {Promise<void>}
 */
export async function prewarmBattleReady(players, pub, gd, season, myId) {
  if (typeof document === 'undefined') return;
  const model = battleReadyModel(players, pub, gd, season);
  const gate = vsSkinGate();
  /** What the slots and cards wear with what the lists allow now. */
  const look = () => {
    gate.scene();
    const skinned = vsSkinAvatars(model, myId, skinArt(), settingsStore.get().otherSkins !== false);
    const entries = slotEntries(skinned, vsSkin(gate, myId));
    return { skinned, entries, id: JSON.stringify([entries.map((e) => e?.skel ?? null), skinned.people.map((p) => p.avatar)]) };
  };
  const key = JSON.stringify([model.people.map((p) => [p.playerId, p.body, p.skinId ?? null, p.avatar]), model.enemies.map((e) => [e.spine?.skel, e.icon]), myId]);
  const run = warmPlan.claim(key, () => look().id);
  if (run === null) return;
  const pics = [...model.people.map((p) => p.avatar), ...model.enemies.map((e) => e.icon)];
  for (const u of pics) if (u) void loadImg(u).catch(() => {});
  if (!(await preloadBattleReady()) || !warmPlan.current(run)) return;
  // the skin lists and the catalogue, when they come (ready() waits for the resource download's record, which a page
  // without it never has)
  await Promise.race([Promise.all([gate.ready(), skinCatalog()]), new Promise((r) => setTimeout(r, SKIN_WAIT_MS))]);
  if (!warmPlan.current(run)) return;
  const { skinned, entries, id } = look();
  warmPlan.built(run, id);
  for (const p of skinned.people) if (p.avatar && !pics.includes(p.avatar)) void loadImg(p.avatar).catch(() => {});
  const P = await ensurePixi();
  if (!warmPlan.current(run)) return;
  const appP = warmApp || (warmApp = Promise.resolve().then(() => ({ app: newApp(P), bg: newApp(P), spines: [], drawn: false })));
  const got = await appP;
  // the screen took the renderer meanwhile (it builds what is missing), or a newer run is warming
  const stale = () => warmApp !== appP || !warmPlan.current(run);
  if (stale()) return;
  const fresh = await vsWarmSpines(entries, got.spines, loadSpineData,
    (sd, e, j) => slotSpine(P, sd, e, j < model.people.length ? j : j - model.people.length), stale);
  if (!fresh || stale() || (got.drawn && !fresh.length)) return;
  // one draw at the screen's size: every page goes up to this renderer's GPU and the canvas has its size already
  const { app } = got;
  app.renderer.resize(innerWidth, innerHeight);
  for (const s of got.spines) if (s) app.stage.addChild(s.sp);
  const vsFilms = /** @type {VsFilms} */ (films);
  // and the slots' light columns once (uiMaterial.js): their shader is compiled and their textures go up here
  if (!got.drawn) {
    for (const film of [vsFilms.player, vsFilms.enemy]) {
      for (const l of rawLayersOf(P, film)) { l.layer.set(UNIT_Q, CLEAR, 0, null, 1, 1); app.stage.addChild(l.layer.mesh); }
    }
  }
  app.render();
  app.stage.removeChildren();
  if (got.drawn) return;
  got.drawn = true;
  // the backdrop canvas the same way: its every material's stage compiled, its pictures on its GPU, its size set
  got.bg.renderer.resize(innerWidth, innerHeight);
  got.bg.stage.addChild(radialLayer(P, VS_BACKDROP).mesh);
  for (const l of backdropLayersOf(P, vsFilms.state, vsBackdropNodes(vsFilms.state.nodes))) {
    l.layer.set(UNIT_Q, CLEAR, 0, null, 1, 1);
    got.bg.stage.addChild(l.layer.mesh);
  }
  got.bg.render();
  got.bg.stage.removeChildren();
}

/**
 * The store watch's warmer: a match in a step before BATTLE_CHECK while settings → 画面 「协议启动画面」 is on, once the
 * game data is in. @param {import('../store.js').AppState} s
 */
function warmFromStore(s) {
  const season = s.room?.season;
  const pub = s.match.public;
  if (!pub || !settingsStore.get().vsLoading || !data.get('assets') || !data.get('cards') || !data.get('factions')) return;
  const gd = { m: data.get('assets'), boss: (/** @type {string} */ id) => data.lookup('bosses', id), factions: data.get('factions') };
  void prewarmBattleReady(sortedPlayers(pub), pub, gd, season, s.me.playerId).catch((err) => console.warn('[battle-ready] warm', err));
}

// ---- drawing --------------------------------------------------------------------------------------------------------

/** @param {number[]} c @param {number} [a] */
const rgba = (c, a = 1) => `rgba(${Math.round(c[0] * 255)},${Math.round(c[1] * 255)},${Math.round(c[2] * 255)},${+((c[3] ?? 1) * a).toFixed(4)})`;
/** @param {number[]} c */
const rgb = (c) => `rgb(${Math.round(c[0] * 255)},${Math.round(c[1] * 255)},${Math.round(c[2] * 255)})`;
/** @param {number[]} c */
const isWhite = (c) => c[0] > 0.98 && c[1] > 0.98 && c[2] > 0.98;
/** @param {number} v @param {number} [lo] @param {number} [hi] */
const clamp = (v, lo = 0, hi = 1) => Math.max(lo, Math.min(hi, v));
/** @param {string} p */
const parentOf = (p) => (p.includes('/') ? p.slice(0, p.lastIndexOf('/')) : '');

/**
 * One node's plain Image under its children, in CSS (the name cards, the title's decoration, 正在连接): its sprite
 * tinted by its colour. Static styles once, the colour's per-frame part through a setter. (The graphics under the name
 * cards and the Spine slots' light columns are drawn in the canvases with their materials: uiMaterial.js.)
 * @param {VsNode} n @param {HTMLDivElement} layer @param {(name: string) => string | null} sprite
 * @returns {null | ((c: number[]) => void)}
 */
function paintOf(n, layer, sprite) {
  const st = layer.style;
  const set = setter(layer);
  const img = n.img;
  if (!img) return null;
  const url = img.sprite ? sprite(img.sprite) : null;
  const pic = url ? `url("${url}")` : '';
  /** @param {string} u @param {number[]} c */
  const tint = (u, c) => { st.webkitMaskImage = st.maskImage = u; st.webkitMaskSize = st.maskSize = '100% 100%'; set('backgroundColor', rgb(c)); };
  layer.className = 'vsr__i';
  if (!pic) {
    if (/(avatar_holder|icon_enemy)$/.test(n.p)) return null; // filled by the screen (the avatar, the type icon)
    return (c) => set('background', rgba(c));
  }
  if (img.type === 2) { st.backgroundImage = pic; st.backgroundRepeat = 'repeat'; st.backgroundSize = 'auto'; }
  return (c) => {
    if (img.type !== 2) { if (isWhite(c)) set('backgroundImage', pic); else tint(pic, c); }
    set('opacity', String(+c[3].toFixed(4)));
  };
}

/**
 * A slot film's RawImages drawn with their UI-Fx-Common material (uiMaterial.js), in the prefab's order, each with the
 * clip key that moves its base texture's v offset (UIRawImageMatAnimWrapper: the texture property named _BaseTex — the
 * wrapper sets the material's texture offset from it). A material this cannot draw is left out, said once.
 * @param {any} P PIXI (any: the classic-script global) @param {VsFilm} film
 * @returns {{ n: VsNode, layer: UiLayer, offY: string | null }[]}
 */
function rawLayersOf(P, film) {
  /** @type {{ n: VsNode, layer: UiLayer, offY: string | null }[]} */
  const out = [];
  for (const n of film.nodes) {
    if (!n.raw) continue;
    const layer = drawnLayer(P, film, n, n.raw, true);
    if (!layer) continue;
    const w = n.scripts?.find((c) => c.class === 'Torappu.UI.UIRawImageMatAnimWrapper')?.fields || {};
    const k = [1, 2, 3, 4, 5].find((i) => {
      const tp = /** @type {{ name?: unknown, enable?: unknown } | undefined} */ (w[`_textureProperty${i}`]);
      return tp?.name === '_BaseTex' && !!tp.enable;
    });
    out.push({ n, layer, offY: k ? `_textureProperty${k}.offset.y` : null });
  }
  return out;
}

/**
 * The backdrop canvas's layers (vsBackdropNodes), in their order; a graphic this cannot draw is left out, said once.
 * @param {any} P PIXI (any: the classic-script global) @param {VsFilm} film @param {readonly VsNode[]} nodes
 * @returns {{ n: VsNode, layer: UiLayer }[]}
 */
function backdropLayersOf(P, film, nodes) {
  /** @type {{ n: VsNode, layer: UiLayer }[]} */
  const out = [];
  for (const n of nodes) {
    const layer = n.img ? drawnLayer(P, film, n, n.img, false) : null;
    if (layer) out.push({ n, layer });
  }
  return out;
}

/**
 * A graphic's layer with its material (uiMaterial.js), or null — said once per material — when that is not drawn.
 * @param {any} P PIXI (any: the classic-script global) @param {VsFilm} film @param {VsNode} n
 * @param {VsImage | VsRaw} g @param {boolean} raw the Spine canvas's RawImage (it lies over the page)
 * @returns {UiLayer | null}
 */
function drawnLayer(P, film, n, g, raw) {
  const m = graphicMaterial(film, g, raw);
  const layer = m ? uiLayer(P, m, vsImage, raw) : null;
  if (!layer) {
    const key = g.mat ?? `${n.p}`;
    if (!fxWarned.has(key)) { fxWarned.add(key); console.warn('[battle-ready] not drawn:', n.p, g.mat ?? '(no material)'); }
  }
  return layer;
}
/** @type {Set<string>} */
const fxWarned = new Set();
/** The unit quad as is (a pixel at the corner) and a clear colour: the draws ahead that compile a stage. */
const UNIT_Q = [1, 0, 0, 1, 0, 0], CLEAR = [1, 1, 1, 0];

/**
 * Where a slot's model goes among its drawn RawImages: after those before root_spine in the prefab.
 * @param {VsFilm} film @param {readonly VsNode[]} drawn
 */
export const spineIndex = (film, drawn) => {
  const at = film.nodes.findIndex((n) => n.p === 'root_spine');
  return drawn.filter((n) => film.nodes.indexOf(n) < at).length;
};

/**
 * One laid-out node: its div, its box on the stage (x, y, w, h — its rect, before any transform), and what the canvases
 * draw it from — `m` its matrix on the stage (node units, y down, from its rect's top left: x' = m0 x + m2 y + m4,
 * y' = m1 x + m3 y + m5; its rotations and scales and its parents' included), `ga` its CanvasGroups' alpha (its own and
 * its parents', multiplied), `vc` its Graphic's colour, `seen` the update that last laid it out (a node in a hidden
 * subtree keeps an older one).
 * @typedef {{ n: VsNode, el: HTMLDivElement, layer: HTMLDivElement | null, set: (k: StyleKey, v: string) => void,
 *   paint: null | ((c: number[]) => void), kids: VsRec[], x: number, y: number, w: number, h: number,
 *   m: Float64Array, ga: number, vc: number[], seen: number }} VsRec
 */

/**
 * A node's matrix on the stage (VsRec `m`): its parent's `pm` × its div's transform — placed at its rect, rotated by
 * the Unity z angle `deg` (counter-clockwise, y up: clockwise −deg on the y-down page) then scaled, both about its pivot.
 * @param {ArrayLike<number>} pm @param {{ left: number, top: number, w: number, h: number }} r its rect in the parent's box
 * @param {number[]} piv @param {number} deg @param {number} sx @param {number} sy @param {Float64Array} out
 * @returns {Float64Array} out
 */
export function vsNodeMatrix(pm, r, piv, deg, sx, sy, out) {
  const rad = (-deg * Math.PI) / 180, cs = Math.cos(rad), sn = Math.sin(rad);
  const la = cs * sx, lb = sn * sx, lc = -sn * sy, ld = cs * sy;
  const qx = piv[0] * r.w, qy = (1 - piv[1]) * r.h;
  const le = r.left + qx - (la * qx + lc * qy), lf = r.top + qy - (lb * qx + ld * qy);
  const a = pm[0] * la + pm[2] * lb, b = pm[1] * la + pm[3] * lb, c = pm[0] * lc + pm[2] * ld, d = pm[1] * lc + pm[3] * ld;
  const e = pm[0] * le + pm[2] * lf + pm[4], f = pm[1] * le + pm[3] * lf + pm[5];
  out[0] = a; out[1] = b; out[2] = c; out[3] = d; out[4] = e; out[5] = f;
  return out;
}

/**
 * One prefab instance as nested divs under `host`; update(t, pw, ph, ox, oy) lays it out at clip second t in a parent
 * box pw × ph whose top left is (ox, oy) on the stage, and keeps each node's stage box (x, y, w, h).
 * @param {VsFilm} film @param {HTMLElement} host @param {(name: string) => string | null} sprite
 * `bare` names the nodes a canvas draws: their divs stay unpainted.
 * @param {{ clip?: string, loops?: { clip: string, prefix: string, period: number }[], hide?: (p: string) => boolean,
 *   flat?: (p: string) => boolean, text?: (p: string) => string | null, nameMin?: () => number, bare?: (p: string) => boolean,
 *   box?: (p: string, r: { left: number, top: number, w: number, h: number }) => { left: number, top: number, w: number, h: number } | null }} [opts]
 */
function instance(film, host, sprite, opts = {}) {
  /** @type {Map<string, VsRec>} */
  const byPath = new Map();
  /** @type {VsRec[]} */
  const roots = [];
  for (const n of film.nodes) {
    const el = document.createElement('div');
    el.className = 'vsr__n';
    el.dataset.p = n.p || '<root>';
    let layer = null, paint = null;
    if (n.img && !opts.bare?.(n.p)) {
      layer = document.createElement('div');
      paint = paintOf(n, layer, sprite);
      el.append(layer);
    } else if (n.text) {
      layer = document.createElement('div');
      layer.className = 'vsr__t';
      const tx = n.text;
      layer.style.justifyContent = ['flex-start', 'center', 'flex-end'][tx.align % 3];
      layer.style.color = rgba(tx.color);
      layer.style.fontSize = `${tx.size}px`;
      layer.textContent = opts.text?.(n.p) ?? '';
      if (n.p.endsWith('text_title')) layer.classList.add('vsr__t--title');
      el.append(layer);
    }
    /** @type {VsRec} */
    const rec = { n, el, layer, set: setter(el), paint, kids: [], x: 0, y: 0, w: 0, h: 0, m: new Float64Array([1, 0, 0, 1, 0, 0]), ga: 1,
      vc: [1, 1, 1, 1], seen: 0 };
    const parent = n.p ? byPath.get(parentOf(n.p)) : null;
    if (parent) { parent.kids.push(rec); parent.el.append(el); } else { roots.push(rec); host.append(el); }
    byPath.set(n.p, rec);
  }
  const clip = opts.clip ? film.clips[opts.clip] : null;
  const rotCurves = (clip?.curves || []).filter((c) => c.a === 'rotation');
  const curves = (clip?.curves || []).filter((c) => c.a !== 'rotation');
  /** @type {{ curves: ClipCurve[], prefix: string, period: number }[]} */
  const loops = (opts.loops || []).map((l) => ({ curves: film.clips[l.clip]?.curves || [], prefix: l.prefix, period: l.period }));
  /** @param {number} a @returns {(v: KeyValue | null) => number | null} */
  const axis = (a) => (v) => (Array.isArray(v) ? v[a] : v);

  /** The update count (VsRec `seen`) and the roots' parent matrix (a translation to the parent box's top left). */
  let gen = 0;
  const top = new Float64Array([1, 0, 0, 1, 0, 0]);
  /**
   * @param {VsRec} rec @param {number} pw @param {number} ph @param {number} ox @param {number} oy
   * @param {Map<string, ClipValues>} a @param {Map<string, number>} rot @param {Float64Array} pm the parent's matrix
   * @param {number} pga the parent's CanvasGroups' alpha
   */
  function layout(rec, pw, ph, ox, oy, a, rot, pm, pga) {
    const n = rec.n;
    const o = /** @type {ClipValues} */ (a.get(n.p) || {});
    const active = (o.m_IsActive !== undefined ? o.m_IsActive > 0.5 : n.active) && !opts.hide?.(n.p);
    rec.set('display', active ? '' : 'none');
    if (!active) return;
    let r = rectOf(n, pw, ph, o);
    r = opts.box?.(n.p, r) || r;
    rec.set('left', `${r.left}px`); rec.set('top', `${r.top}px`); rec.set('width', `${r.w}px`); rec.set('height', `${r.h}px`);
    rec.x = ox + r.left; rec.y = oy + r.top; rec.w = r.w; rec.h = r.h;
    const sc = o.scale || n.scale || [1, 1];
    const deg = rot.has(n.p) ? /** @type {number} */ (rot.get(n.p)) : n.rot ? (2 * Math.atan2(n.rot[2], n.rot[3]) * 180) / Math.PI : 0;
    /** @type {string[]} */
    const tf = [];
    if (Math.abs(deg) > 1e-3) tf.push(`rotate(${(-deg).toFixed(3)}deg)`);
    const flat = !!opts.flat?.(n.p);
    if (!flat && (Math.abs(sc[0] - 1) > 1e-4 || Math.abs(sc[1] - 1) > 1e-4)) tf.push(`scale(${+sc[0].toFixed(4)},${+sc[1].toFixed(4)})`);
    rec.set('transformOrigin', `${n.piv[0] * 100}% ${(1 - n.piv[1]) * 100}%`);
    rec.set('transform', tf.join(' '));
    const cg = o.m_Alpha ?? n.alpha;
    rec.set('opacity', cg === undefined ? '' : String(+clamp(cg).toFixed(4)));
    // the same transform as a matrix, after its parent's
    const m = vsNodeMatrix(pm, r, n.piv, deg, flat ? 1 : sc[0], flat ? 1 : sc[1], rec.m);
    rec.ga = pga * (cg === undefined ? 1 : clamp(cg));
    rec.seen = gen;
    if (n.img) {
      const c = n.img.color, vc = rec.vc;
      vc[0] = o['m_Color.r'] ?? c[0]; vc[1] = o['m_Color.g'] ?? c[1]; vc[2] = o['m_Color.b'] ?? c[2]; vc[3] = o['m_Color.a'] ?? c[3];
      rec.paint?.(vc);
    }
    if (n.text && rec.layer) { // the card name's least size (header): grown upwards, the box widening away from its side
      const min = opts.nameMin?.() ?? 0;
      const big = n.p.endsWith('/text_name') && n.text.size < min;
      const fs = big ? min : n.text.size;
      const ls = rec.layer.style;
      if (ls.fontSize !== `${fs}px`) {
        ls.fontSize = `${fs}px`;
        if (big) {
          const lh = fs * 1.45, up = (fs - n.text.size) / 2;
          Object.assign(ls, { lineHeight: '1.45', inset: 'auto 0', top: `calc(50% - ${lh / 2 + up}px)`, height: `${lh}px`, minWidth: '100%', width: 'max-content' });
          if (n.text.align % 3 === 2) { ls.left = 'auto'; ls.right = '0'; } else ls.right = 'auto';
        } else Object.assign(ls, { lineHeight: '', inset: '', top: '', height: '', minWidth: '', width: '', left: '', right: '' });
      }
    }
    for (const k of rec.kids) layout(k, r.w, r.h, rec.x, rec.y, a, rot, m, rec.ga);
  }

  return {
    byPath,
    /** The last update's count (VsRec `seen`). */
    get gen() { return gen; },
    /**
     * @param {number} t clip second @param {number} pw @param {number} ph @param {number} ox @param {number} oy @param {number} [tl] the loops' second
     * @returns {Map<string, ClipValues>} the clip's values at t, by node path
     */
    update(t, pw, ph, ox, oy, tl = t) {
      const a = sampleClip(curves, Math.max(0, t));
      for (const l of loops) {
        const lt = ((tl % l.period) + l.period) % l.period;
        for (const [p, v] of sampleClip(l.curves, lt)) a.set(l.prefix + p, { ...a.get(l.prefix + p), ...v });
      }
      /** @type {Map<string, number>} */
      const rot = new Map();
      for (const c of rotCurves) {
        const z = evalCurve(/** @type {CurveKey[]} */ (c.k), Math.max(0, t), axis(2)), w = evalCurve(/** @type {CurveKey[]} */ (c.k), Math.max(0, t), axis(3));
        rot.set(c.p, (2 * Math.atan2(z, w) * 180) / Math.PI);
      }
      gen++;
      top[4] = ox; top[5] = oy;
      for (const r of roots) layout(r, pw, ph, ox, oy, a, rot, top, 1);
      return a;
    },
    /** Only the loops' nodes, once the clip is over (the dots of 正在连接). @param {number} tl */
    loop(tl) {
      for (const l of loops) {
        const lt = ((tl % l.period) + l.period) % l.period;
        for (const [p, v] of sampleClip(l.curves, lt)) {
          const rec = byPath.get(l.prefix + p);
          if (rec && v.m_IsActive !== undefined) rec.set('display', v.m_IsActive > 0.5 ? '' : 'none');
        }
      }
    },
  };
}

/**
 * The screen mounted in `host`: render(t) shows second t of it (clips and Spine placement; the Spine models advance by
 * tick(dt) once their slot shows), destroy() takes it down. It takes the renderer and models made ahead
 * (prewarmBattleReady), else makes its own; the models join after the first frame, a load inside the 2 s window (header).
 * @param {HTMLElement} host @param {VsFilms} f @param {VsModel} model
 * `later`: the model again once the skin lists and catalogue the screen may have opened without are in (header) — its
 * people's skin models and avatars take their slots and cards if it comes shortly before the first slot enters.
 * @param {{ skin?: (p: VsPerson, base: VsSpine) => VsSpine | null, later?: Promise<VsModel | null> }} [opts]
 */
export function mountBattleReady(host, f, model, opts = {}) {
  const sprite = (/** @type {string} */ name) => localAsset(VS_GROUP, name);
  const stage = document.createElement('div');
  stage.className = 'vsr__stage';
  host.append(stage);
  let fit = canvasFit(1, 1);
  const texts = { 'group_title/text_title': t('协议启动！'), 'root_connect/text_connect': t('正在连接') };
  // 正在连接: HorizontalLayoutGroup (padding 26 / 26, MiddleRight) + ContentSizeFitter — 26 + the text + the dots' 20 + 26
  let connectW = 0;
  /** @type {HTMLElement | null} */
  let connectText = null;
  const box = (/** @type {string} */ p, /** @type {{ left: number, top: number, w: number, h: number }} */ r) => {
    if (!p.startsWith('root_connect')) return null;
    if (!connectW && connectText) connectW = connectText.scrollWidth;
    if (p === 'root_connect') { const w = 26 + connectW + 20 + 26; return { ...r, left: r.left + r.w - w, w }; }
    if (p === 'root_connect/text_connect') return { left: 26, top: (80 - 44) / 2, w: connectW, h: 44 };
    if (p === 'root_connect/root_point') return { left: 26 + connectW, top: (80 - 44) / 2, w: 20, h: 44 };
    return null;
  };
  const stateFilm = { ...f.state, nodes: vsBackNodes(f.state.nodes, model.people.length) };
  // the graphics under the name cards: drawn in the backdrop canvas (below), their divs only laid out
  const bgNodes = vsBackdropNodes(stateFilm.nodes);
  const bare = new Set(bgNodes.map((n) => n.p));
  const main = instance(stateFilm, stage, sprite, {
    bare: (p) => bare.has(p),
    clip: 'autochess_ready_entry', loops: [{ clip: 'autochess_ready_connect_loop', prefix: 'root_connect/root_point/', period: 2 }],
    box, text: (p) => texts[/** @type {keyof typeof texts} */ (p)] ?? null,
    // the slots past the side's count stay empty; the enemy slots' x −1 is the Spine's own (the light columns are symmetric)
    hide: (p) => {
      const m = PLAYER_SPINE.exec(p) || ENEMY_SPINE.exec(p);
      return !!m && (p.includes('player') ? model.people.length : model.enemies.length) < Number(m[1]);
    },
    flat: (p) => ENEMY_SPINE.test(p),
  });
  connectText = /** @type {VsRec} */ (main.byPath.get('root_connect/text_connect')).layer;
  if (connectText) connectText.style.width = 'max-content';
  // the text's width once the page font is in (measured in units: the stage's scale is a transform)
  // the second card column follows the first column's names (vsColumnLeft): measured once, again when a font comes in
  const geom = model.people.length > MAX_SIDE ? vsCardGeom(f.card.nodes) : null;
  let nameW = -1;
  /** @type {CanvasRenderingContext2D | null} */
  let measure = null;
  const firstNameW = () => {
    if (nameW >= 0) return nameW;
    nameW = 0;
    for (const c of cards) {
      if (c.side !== 'p' || c.i >= MAX_SIDE || !c.name) continue;
      const layer = /** @type {VsRec} */ (c.inst.byPath.get('group_left/text_name')).layer;
      if (!layer || !geom) continue;
      measure = measure || document.createElement('canvas').getContext('2d');
      if (!measure) break;
      const cs = getComputedStyle(layer);
      measure.font = `${cs.fontStyle} ${cs.fontWeight} ${geom.nameSize}px ${cs.fontFamily}`;
      nameW = Math.max(nameW, measure.measureText(c.name).width);
    }
    return nameW;
  };
  const fontsIn = () => { connectW = 0; nameW = -1; settled = false; lastT = -1; };
  void document.fonts?.ready.then(fontsIn);
  document.fonts?.addEventListener?.('loadingdone', fontsIn);
  const el = (/** @type {string} */ p) => /** @type {VsRec} */ (main.byPath.get(p)).el;
  const slotAt = (/** @type {number} */ i) => SLOT_AT + i * SLOT_STEP;
  /** A person's entry second: with its front partner (vsEntryIndex). */
  const personAt = (/** @type {number} */ i) => slotAt(vsEntryIndex(i));

  // name cards: the lists' VerticalLayoutGroup (padding top 21, left 5 for the players, spacing −1), cards 206 × 60
  const cards = [...model.people.map((p, i) => ({ side: 'p', i, name: p.name, pic: p.avatar })),
    ...model.enemies.map((e, i) => ({ side: 'e', i, name: e.name, pic: e.icon }))].map((c) => {
    const list = el(c.side === 'p' ? 'group_name_card/group_player' : 'group_name_card/group_enemy');
    const left = c.side === 'p';
    // a function: the second column's place follows the first column's names and their size on this screen
    const cell = () => (left ? vsCardCell(c.i, model.people.length, geom ? vsColumnLeft(geom, NAME_MIN_PX / fit.s, firstNameW()) : 0)
      : { left: 0, top: LIST_TOP + c.i * ROW, w: CARD_W, h: CARD_H });
    const inst = instance(f.card, list, sprite, {
      box: (p) => (p ? null : cell()), // the root's rect is the layout group's cell, whatever its own RectTransform says
      clip: 'autochess_show_name_card', hide: (p) => (left ? p.startsWith('group_right') : p.startsWith('group_left')),
      text: (p) => (p.endsWith('/text_name') ? c.name : null), nameMin: () => NAME_MIN_PX / fit.s,
    });
    const root = /** @type {VsRec} */ (inst.byPath.get(''));
    root.el.dataset.card = `${c.side}${c.i + 1}`;
    const holder = /** @type {VsRec} */ (inst.byPath.get(left ? 'group_left/player_avatar_holder' : 'group_right/icon_enemy'));
    /** @type {HTMLElement | null} */
    let pic = null;
    if (c.pic) {
      pic = document.createElement('i');
      pic.className = left ? 'vsr__avatar' : 'vsr__icon';
      pic.style.backgroundImage = `url("${c.pic}")`;
      holder.el.append(pic);
    }
    return { ...c, inst, root, holder, picEl: pic };
  });
  /**
   * The model again (opts.later): each person's skin model takes the slot, its avatar the card.
   * @param {VsModel} m2
   */
  const settleSkins = (m2) => {
    if (m2.people.length !== model.people.length) return;
    const late = slotEntries(m2, opts.skin);
    for (const [j, s] of slots.entries()) if (s.side === 'p' && late[j]) s.entry = late[j];
    for (const c of cards) {
      const url = c.side === 'p' ? m2.people[c.i]?.avatar : null;
      if (!url || url === c.pic) continue;
      if (!c.picEl) {
        c.picEl = document.createElement('i');
        c.picEl.className = 'vsr__avatar';
        c.holder.el.append(c.picEl);
      }
      c.picEl.style.backgroundImage = `url("${url}")`;
      c.pic = url;
    }
  };

  // Spine slots: the item prefab in root_1…8 laid out as divs; what it draws — the light columns (RawImages with the
  // UI-Fx-Common material: fxCommon.js) and the model — goes into the one Spine canvas, each slot's in its prefab's
  // order (behind column, model, front column), the slots in the models' order
  const gs = el('group_spine');
  const entries = slotEntries(model, opts.skin);
  /**
   * @type {{ side: 'p' | 'e', i: number, rootP: string, film: VsFilm, inst: ReturnType<typeof instance>, entry: VsSpine | null,
   *   spine: any, box: any, k: number, back: boolean, fx: { n: VsNode, layer: UiLayer, offY: string | null }[] }[]} any: a pixi-spine Spine, a PIXI.Container (classic-script globals)
   */
  const slots = [...model.people.map((_p, i) => ({ side: /** @type {'p'} */ ('p'), i, entry: entries[i] })),
    ...model.enemies.map((_e, i) => ({ side: /** @type {'e'} */ ('e'), i, entry: entries[model.people.length + i] }))].map((s) => {
    const rootP = `group_spine/${s.side === 'p' ? 'group_player' : 'group_enemy'}/root_${s.i + 1}`;
    const film = s.side === 'p' ? f.player : f.enemy;
    const inst = instance(film, el(rootP), sprite, { clip: 'autochess_show_spine' });
    return { ...s, rootP, film, inst, spine: null, k: 1, back: s.side === 'p' && s.i >= MAX_SIDE, box: null, fx: [] };
  });
  // draw order: the back row, the front row left to right, the enemies with the leader (root_1) in front
  const drawOrder = [...slots.filter((s) => s.back), ...slots.filter((s) => s.side === 'p' && !s.back),
    ...slots.filter((s) => s.side === 'e').reverse()];
  /** @type {any} */ // any: the PIXI.Application of the classic-script global
  let app = null;
  let dead = false;
  const opened = performance.now();
  /** The Spine canvas: the renderer's made ahead (prewarmBattleReady), else one of its own. @type {HTMLCanvasElement | null} */
  let cv = null;
  /** The backdrop canvas and its renderer (made ahead, else its own), its field and layers. @type {any} */ // any: a PIXI.Application
  let bgApp = null;
  /** @type {HTMLCanvasElement | null} */
  let bgCv = null;
  /** @type {ReturnType<typeof radialLayer> | null} */
  let backdrop = null;
  /** @type {{ rec: VsRec, layer: UiLayer }[]} */
  const bgLayers = [];
  void Promise.all([ensurePixi(), takeWarmApp()]).then(async ([P, warmed]) => {
    if (dead) { try { warmed?.app.destroy(true, { children: true }); warmed?.bg.destroy(true, { children: true }); } catch { /* gone */ } return; }
    // the backdrop canvas under the stage: the field, then every graphic under the name cards in the prefab's order
    bgApp = warmed?.bg || newApp(P);
    bgCv = /** @type {HTMLCanvasElement} */ (bgApp.view);
    bgCv.className = 'vsr__bg';
    host.prepend(bgCv);
    backdrop = radialLayer(P, VS_BACKDROP);
    bgApp.stage.addChild(backdrop.mesh);
    for (const l of backdropLayersOf(P, stateFilm, bgNodes)) {
      bgLayers.push({ rec: /** @type {VsRec} */ (main.byPath.get(l.n.p)), layer: l.layer });
      bgApp.stage.addChild(l.layer.mesh);
    }
    app = warmed?.app || newApp(P);
    cv = /** @type {HTMLCanvasElement} */ (app.view);
    cv.className = 'vsr__spine';
    gs.append(cv);
    for (const s of drawOrder) {
      s.box = new P.Container();
      s.fx = rawLayersOf(P, s.film);
      for (const l of s.fx) s.box.addChild(l.layer.mesh);
      app.stage.addChild(s.box);
    }
    // the columns' shader and textures go up now (made ahead: already there), not when the first slot shows
    for (const s of slots) for (const l of s.fx) l.layer.set(UNIT_Q, CLEAR, 0, null, 1, 1);
    app.render();
    lastT = -1; // placed on the next frame
    // the skin lists the screen may have opened without (header): waited for until shortly before the first slot enters
    if (opts.later) {
      const left = (SLOT_AT - SKIN_LATE_MARGIN) * 1000 - (performance.now() - opened);
      const m2 = await Promise.race([opts.later.catch(() => null), new Promise((r) => setTimeout(() => r(null), Math.max(0, left)))]);
      if (dead) return;
      if (m2) settleSkins(/** @type {VsModel} */ (m2));
    }
    // the models (made ahead, or loaded) join after the screen's first frame: no slot shows before 1.26 s
    await new Promise((r) => requestAnimationFrame(() => setTimeout(r, 0)));
    await Promise.all(slots.map(async (s, j) => {
      if (!s.entry) return;
      try {
        const ready = warmed?.spines[j];
        const sd = ready?.skel === s.entry.skel ? null : await loadSpineData(s.entry);
        if (dead || !app || performance.now() - opened > SPINE_TIMEOUT * 1000) return; // _spineLoadTimeout: the slot stays empty
        const sp = sd ? slotSpine(P, sd, s.entry, s.i) : /** @type {{ sp: any }} */ (ready).sp; // any: a pixi-spine Spine
        const b = sp.getLocalBounds();
        let k = s.side === 'p' ? PLAYER_SCALE : ENEMY_SCALE;
        if (s.side === 'e' && b.width > 0 && b.height > 0) k *= Math.min(1, ENEMY_BOX[0] / (b.width * k), ENEMY_BOX[1] / (b.height * k));
        if (s.back) k *= VS_BACK.k;
        s.k = k;
        s.spine = sp;
      } catch (err) { console.warn('[battle-ready] spine', s.entry.skel, err); }
    }));
    for (const w of warmed?.spines || []) if (w && !slots.some((s) => s.spine === w.sp)) w.sp.destroy({ children: true });
    if (dead || !app) return;
    // each model between its slot's columns (the prefab's root_spine sits between root_fx_behind and root_fx_front)
    for (const s of slots) if (s.spine) s.box.addChildAt(s.spine, spineIndex(s.film, s.fx.map((l) => l.n)));
    lastT = -1; // place them on the next frame
  }).catch((err) => console.warn('[battle-ready] no Spine', err));

  let vw = 0, vh = 0, lastT = -1, settled = false;
  const vc = [1, 1, 1, 1];
  /** A layer's quad on its canvas (uiMaterial.js UiLayer set), reused. */
  const q = [1, 0, 0, 1, 0, 0];
  /** True while a shown backdrop layer moves with the clock alone (the stripe, the terrain's distortion). */
  let bgMoves = false;
  /**
   * The backdrop canvas at second t: each graphic from its node as the last update laid it out (seen in it, its vertex
   * α above 0), and drawn — every frame of the clip, then only while a shown layer moves.
   * @param {number} t @param {boolean} laid the state was laid out this frame
   */
  const drawBackdrop = (t, laid) => {
    if (!bgApp || !backdrop || (!laid && !bgMoves)) return;
    const k = fit.s;
    q[0] = vw; q[1] = 0; q[2] = 0; q[3] = vh; q[4] = 0; q[5] = 0;
    backdrop.set(q);
    bgMoves = false;
    for (let i = 0; i < bgLayers.length; i++) {
      const r = bgLayers[i].rec, layer = bgLayers[i].layer;
      const va = r.vc[3] * r.ga;
      const shown = r.seen === main.gen && va > 0 && r.w > 0 && r.h > 0;
      layer.mesh.visible = shown;
      if (!shown) continue;
      const m = r.m;
      q[0] = k * m[0] * r.w; q[1] = k * m[1] * r.w; q[2] = k * m[2] * r.h; q[3] = k * m[3] * r.h; q[4] = k * m[4]; q[5] = k * m[5];
      vc[0] = r.vc[0]; vc[1] = r.vc[1]; vc[2] = r.vc[2]; vc[3] = va;
      layer.set(q, vc, t, null, r.w, r.h);
      if (layer.moves) bgMoves = true;
    }
    bgApp.render();
  };
  return {
    /** @param {number} t the screen's second */
    render(t) {
      const w = host.clientWidth || innerWidth, h = host.clientHeight || innerHeight;
      const resized = w !== vw || h !== vh;
      if (resized) {
        vw = w; vh = h; fit = canvasFit(w, h, f.state.canvas);
        stage.style.width = `${fit.w}px`; stage.style.height = `${fit.h}px`; stage.style.transform = `scale(${fit.s})`;
        settled = false;
      }
      if (settled && t >= VS_END && lastT >= VS_END) { main.loop(t); drawBackdrop(t, false); return; }
      main.update(Math.min(t, VS_END), fit.w, fit.h, 0, 0, t);
      for (const c of cards) {
        const g = /** @type {VsRec} */ (main.byPath.get(c.side === 'p' ? 'group_name_card/group_player' : 'group_name_card/group_enemy'));
        const at = c.side === 'p' ? personAt(c.i) : slotAt(c.i);
        c.root.set('visibility', t >= at ? '' : 'hidden');
        c.inst.update(Math.min(t, VS_END) - at, g.w, g.h, g.x, g.y);
      }
      const gsr = /** @type {VsRec} */ (main.byPath.get('group_spine'));
      if (bgCv && (resized || lastT < 0)) {
        Object.assign(bgCv.style, { width: `${vw}px`, height: `${vh}px` });
        if (bgApp && (bgApp.renderer.screen.width !== vw || bgApp.renderer.screen.height !== vh)) bgApp.renderer.resize(vw, vh);
      }
      drawBackdrop(t, true);
      if (cv && (resized || lastT < 0)) {
        Object.assign(cv.style, { left: `${-gsr.x}px`, top: `${-gsr.y}px`, width: `${fit.w}px`, height: `${fit.h}px` });
        if (app && (app.renderer.screen.width !== vw || app.renderer.screen.height !== vh)) app.renderer.resize(vw, vh);
      }
      for (const s of slots) {
        const r = /** @type {VsRec} */ (main.byPath.get(s.rootP));
        const at = s.side === 'p' ? personAt(s.i) : slotAt(s.i);
        const on = t >= at;
        /** @type {VsRec} */ (s.inst.byPath.get('')).set('visibility', on ? '' : 'hidden');
        const vals = s.inst.update(Math.min(t, VS_END) - at, r.w, r.h, r.x, r.y);
        // the slot root's scale for the back row (about its centre, the feet stay) and x −1 for the enemies (uv mirrored)
        const cx = r.x + r.w / 2, cy = r.y + r.h / 2, kb = s.back ? VS_BACK.k : 1;
        for (const l of s.fx) {
          const rec = /** @type {VsRec} */ (s.inst.byPath.get(l.n.p));
          const o = vals.get(l.n.p) || {};
          const c = /** @type {VsRaw} */ (l.n.raw).color;
          // the vertex colour: the Graphic's colour × its CanvasGroup's alpha
          const va = (o['m_Color.a'] ?? c[3] ?? 1) * clamp(o.m_Alpha ?? l.n.alpha ?? 1);
          const shown = on && va > 0 && (o.m_IsActive !== undefined ? o.m_IsActive > 0.5 : l.n.active);
          l.layer.mesh.visible = shown;
          if (!shown) continue;
          const x = cx + (rec.x - cx) * kb, y = cy + (rec.y - cy) * kb, w = rec.w * kb, h = rec.h * kb;
          const flip = s.side === 'e';
          vc[0] = o['m_Color.r'] ?? c[0]; vc[1] = o['m_Color.g'] ?? c[1]; vc[2] = o['m_Color.b'] ?? c[2]; vc[3] = va;
          q[0] = (flip ? -w : w) * fit.s; q[1] = 0; q[2] = 0; q[3] = h * fit.s; q[4] = (flip ? x + w : x) * fit.s; q[5] = y * fit.s;
          l.layer.set(q, vc, t, l.offY ? o[l.offY] ?? null : null, w, h);
        }
        if (!s.spine) continue;
        const rs = /** @type {VsRec} */ (s.inst.byPath.get('root_spine'));
        const o = vals.get('root_spine') || {};
        const sc = o.scale || [1, 1];
        const a = o.m_Alpha ?? 1;
        s.spine.visible = on;
        s.spine.alpha = on ? clamp(a) : 0;
        // root_spine's pivot (bottom centre) is the feet; the enemy roots' x −1 turns the model to face left
        const px = (rs.x + rs.w * rs.n.piv[0]) * fit.s, py = (rs.y + rs.h * (1 - rs.n.piv[1])) * fit.s;
        s.spine.position.set(px, py);
        s.spine.scale.set((s.side === 'e' ? -1 : 1) * sc[0] * s.k * fit.s, sc[1] * s.k * fit.s);
        if (s.back) { // the slot root's scale: the clip's y rise (root_spine) shrinks with it about the feet (the root's centre)
          s.spine.position.set(cx * fit.s + (px - cx * fit.s) * VS_BACK.k, cy * fit.s + (py - cy * fit.s) * VS_BACK.k);
        }
      }
      if (t >= VS_END) settled = true;
      lastT = t;
    },
    /** Advance the Spine models and draw them. @param {number} dt seconds */
    tick(dt) {
      if (!app) return;
      for (const s of slots) if (s.spine?.visible) s.spine.update(dt); // a slot not shown yet keeps its pose
      app.render();
    },
    destroy() {
      dead = true;
      document.fonts?.removeEventListener?.('loadingdone', fontsIn);
      try { app?.destroy(false, { children: true, texture: false, baseTexture: false }); } catch { /* gone with the page */ }
      app = null;
      stage.remove();
      try { bgApp?.destroy(false, { children: true, texture: false, baseTexture: false }); } catch { /* gone with the page */ }
      bgApp = null;
      cv?.remove();
      bgCv?.remove();
    },
  };
}

// ---- the component --------------------------------------------------------------------------------------------------

/**
 * What the screen draws for this match (header), from the page's data.
 * @param {readonly VsPlayer[]} players m.public players (sorted) @param {{ bossId?: unknown, factions?: unknown }} pub
 * @param {Parameters<typeof vsEnemyList>[1] & { m?: unknown }} gd @param {unknown} season
 * @returns {VsModel}
 */
export function battleReadyModel(players, pub, gd, season) {
  const m = gd.m ?? data.get('assets');
  const local = data.get('local');
  const file = /** @type {{ operators?: unknown } | null} */ (data.get('cards'));
  const people = vsPeople(players).map((p) => {
    const card = vsCard(p, file, season);
    const body = card ? card.body || card.charId : null;
    return { playerId: /** @type {string} */ (p.playerId), name: String(playerName(p.name) ?? ''),
      avatar: card ? avatarUrl(m, card.assets.avatar) : null,
      spine: body ? /** @type {VsSpine | null} */ (spineEntry(m, body)) : null,
      skinId: card && p.skins && typeof p.skins === 'object' ? /** @type {Record<string, unknown>} */ (p.skins)[card.charId] : null, body,
      charId: card ? card.charId : null };
  });
  const enemies = vsEnemyList(pub, gd).map((e) => ({
    name: e.name, leader: e.leader, icon: e.icon ? localAsset(VS_ICONS, e.icon) : null,
    spine: /** @type {VsSpine | null} */ (spineEntry(m, e.enemy, { local })),
  }));
  return { people, enemies };
}

/**
 * 「协议启动！」 VS. `leaving` fades it out (screens/game.js keeps it mounted BOOT_LEAVE_MS meanwhile).
 * @param {{ players: readonly VsPlayer[], pub: { bossId?: unknown, factions?: unknown }, gd: Parameters<typeof battleReadyModel>[2],
 *   season: unknown, myId?: unknown, leaving?: boolean }} props
 */
export function BattleReady({ players, pub, gd, season, myId = null, leaving = false }) {
  const ref = useRef(/** @type {HTMLDivElement | null} */ (null));
  // built in the commit that mounts it (not after its first paint): the browser lays its pages out in that frame, so the
  // match screen's effects below it (the field's resize) find the layout done
  useLayoutEffect(() => {
    const host = ref.current;
    if (!host || !films) return undefined;
    const model = vsModel(players, pub, gd, season, myId);
    const gate = vsSkinGate();
    gate.scene();
    // the skin lists and catalogue may come after the mount (a page that has not loaded them yet): the model again then
    const later = Promise.all([gate.ready(), skinCatalog()]).then(() => { gate.scene(); return vsModel(players, pub, gd, season, myId); });
    const scene = mountBattleReady(host, films, model, { skin: vsSkin(gate, myId), later });
    const still = reducedMotion();
    // the clock starts at the first frame after the mount: the mount's own time does not skip the entry's first frames
    let t0 = -1, last = 0, raf = 0;
    const frame = (/** @type {number} */ now) => {
      if (t0 < 0) { t0 = now; last = now; }
      const t = still ? VS_END : (now - t0) / 1000;
      scene.render(t);
      scene.tick(Math.min(0.05, (now - last) / 1000));
      host.dataset.ready = '1';
      last = now;
      raf = requestAnimationFrame(frame);
    };
    raf = requestAnimationFrame(frame);
    return () => { cancelAnimationFrame(raf); scene.destroy(); };
  }, []);
  return html`<div ref=${ref} class=${'vsr' + (leaving ? ' is-leaving' : '')} style=${`background:${VS_BACKDROP_CSS}`} role="status" aria-live="polite" aria-label=${t('协议启动！')}
    data-testid="battle-ready"></div>`;
}
