// Field view loader: mounts the Pixi render engine (public/js/render/app.js → createFieldView, DESIGN §9)
// into a host element, falling back to the DOM view (fallbackField.js) when the engine is missing, times
// out or throws. Every call into the view goes through a guard so a render bug can never crash the HUD.
// The shared asset store gets the game data's copy of the asset manifest (`seedAssets`, public issue #8 item 5), and the
// prep cameras the HUD bands they keep clear (`hudBands`; the folded shop's band: public issue #5).
//
// An engine that only lost the race to the clock keeps loading behind the simplified view (`late`, the game screen's
// hook): when it arrives it replaces that view, with no second loading screen and no new download of what it already
// has (a slow phone line in a player's report opened the field in the simplified view twice before the engine came).
//
// `?render=fallback` (or globalThis.__SP_RENDER__ = 'fallback') skips the engine (dev / mock harness);
// `?render=engine` never falls back silently (errors are logged and the fallback still mounts).
//
// Made ahead (prewarmField): while the match is in a step before BATTLE_CHECK (ui/beforeBattle.js) the field view of
// that match is mounted into a host element of its own in a hidden holder, its stage and the player's pieces set (not
// editable), parked (render/app.js park: its textures go up, then no frames). The match screen's useFieldView takes it:
// the host moves into `.gm__field`, the view is unparked and resized — the engine's import, its renderer, the board art,
// the 3D board and the pieces' Spine models were made before the VS screen's first frames, where they blocked the main thread (the screen drawn frame by frame stuttered). A mount still on
// its way is taken as it is (its late engine, its fallback); leaving the match throws an untaken one away.

// relative, like every other client module (the import map only resolves to this same URL; no bare specifier here)
import { useEffect, useRef, useState } from '../../vendor/hooks.module.js';
import { createFallbackView } from './fallbackField.js';
import { data } from '../data.js';
import { audio } from '../audio.js';
import { store } from '../store.js';
import { settingsStore } from './settings.js';
import { beforeBattle } from './beforeBattle.js';
import { noteRender, mountTimer } from '../diag.js';
/** @import { FieldView } from '../render/app.js' */
/** @import { AppState } from '../store.js' */

const LOAD_TIMEOUT_MS = 12000;
/**
 * A view that fell back to the DOM view while the page is on screen mounts the engine again this long after (one of the
 * two retries in a row): the first try may have lost the race only to an empty cache (an iPhone's Safari tab, whose
 * cache is not the home-screen app's), and what it fetched is there by now.
 */
const FALLBACK_RETRY_MS = 5000;
/**
 * How long a simplified view waits for its late engine (mountFieldView `late`) before giving it up for the retries above.
 * [ASSUMED] 60 s: well past the slowest load in the reports (the engine 65 s after the first try, but over three tries).
 */
const LATE_MAX_MS = 60000;
/** The simplified view stays on top this long after its late engine took over, while the game screen enters the engine. */
const SWAP_HOLD_MS = 150;
const METHODS = /** @type {const} */ (['setStage', 'setCamera', 'setPrep', 'enterBattle', 'pushSnapshot', 'pushEvents', 'highlightTiles', 'on', 'resize', 'destroy']);
// direction-step hooks (ui/facingWheel.js): optional — the wheel falls back to the engine's dev hooks when absent;
// setPen (enemy preview pen list), prepField ({ kind, side, mirror } of the Final Assault prep), stripesUnder (the view
// stripes range previews under the units itself), isReady (false while the engine's first frame is still held back
// behind the loading screen, its 'ready' event ends it) — render/app.js; the DOM fallback lacks them (→ null); pickAt (the
// piece / tile under a client point: ui/bandSkill.js's drag), park (a view made ahead: prewarmField)
// cannonCountdown (seconds to the next shot of a rest-phase 盐坨子炮: the device card's countdown); reframe (the prep
// camera again, when the shop's height on screen changed: useFieldView)
const OPTIONAL = /** @type {const} */ (['pieceScreenRect', 'setSettings', 'off', 'tileScreen', 'holdPiece', 'setPieceDir', 'setPen', 'prepField', 'stripesUnder', 'isReady', 'pickAt', 'park', 'cannonCountdown', 'reframe']);

/**
 * Camera padding (px) that keeps the field clear of the DOM HUD (top bar + bond strip, team panel, shop bar /
 * combat switcher, effects column). Sizes follow the rem scale of css/theme.css.
 * The Final Assault prep ('bossPrep') has the prep HUD (shop bar below) on the boss field: prep padding; the enemy pen
 * ('pen') is viewed with the shop collapsed.
 * @param {string} kind 'prep'|'bossPrep'|'pen'|'normal'|'unite'|'boss'|'hidden'
 * @param {{ width: number, height: number }} size
 */
export function hudPadding(kind, size) {
  let rem = 100;
  try { rem = parseFloat(getComputedStyle(document.documentElement).fontSize) || 100; } catch { /* ignore */ }
  const h = size?.height || 1080;
  const clampH = (/** @type {number} */ v) => Math.min(v, h * 0.4);
  if (kind === 'prep' || kind === 'bossPrep') return { top: clampH(rem * 1.95), bottom: clampH(rem * 3.2), left: rem * 2.25, right: rem * 0.9 };
  if (kind === 'boss' || kind === 'hidden' || kind === 'unite') return { top: clampH(rem * 1.9), bottom: clampH(rem * 0.95), left: rem * 2.1, right: rem * 0.95 };
  return { top: clampH(rem * 1.95), bottom: clampH(rem * 1.0), left: rem * 2.25, right: rem * 1.05 };
}

/**
 * HUD geometry (rem) the prep cameras keep clear (they mirror the CSS; test/ui/playtest5-ui.test.js checks the rules):
 * the bond strip's bottom edge (css/screens/game.css .gm__bonds top 1.36rem + a .bslot: disc .52rem + name ≈
 * 2.15rem measured). The open shop bar's height is measured on the page (`hudBands`).
 * The folded shop (public issue #5): the tab's top edge (.shopbar-tab bottom .2rem + padding .08rem ×2 + its .44rem
 * button, plus its 2 px + 1 px borders; it sits inside the HUD layer, above the bottom safe-area inset) and the corner
 * buttons' top edge (css/screens/game.css .gm__corner bottom .24rem + a .56rem row — the fallback when the corner
 * cannot be measured: on phones its buttons grow to 34 px and below 768 CSS px of width they wrap into two rows,
 * css/devices.css).
 */
export const HUD_REM = Object.freeze({
  bondStripBottom: 2.16, shopTabTop: 0.8, shopTabBorderPx: 3, cornerTop: 0.8,
});

/**
 * CSS px of HUD along the top edge (top bar + bond strip) and the bottom edge of the viewport during prep — the own
 * board ('prep') or the Final Assault half ('bossPrep'); null for every other camera. The prep camera keeps the bench /
 * temp rows and the field's back row clear of them (render/projection.js clearHud; user playtest #5 item 9: the rem
 * floor of 40 px makes the HUD relatively taller on phones in landscape and the shop bar covered the bench).
 * The bottom band is as high as the shop bar really is on this screen (maintainer decision 2026-12-25, docs/rules/ui.md
 * 「정비 카메라와 상점 높이」): the top of `.shopbar-top` (ui/shopBar.js ShopTop), the empty box with the unfolded bar's
 * height, which is on the match screen whether the bar is open, folded or absent — also for an eliminated player's own
 * board (a camera following the bar's presence would have to re-frame whenever it appears, e.g. when the private
 * state arrives after the prep camera was set). A page without a match screen (a view made ahead) has no bar: 0.
 * `opts.shop === false`: the player folded the shop (收起) and the own prep board moved to the official shop-collapsed
 * camera (public issue #5: the board did not grow; screens/game.js asks for it only while a folded bar is shown). Its band is the higher of the folded tab (bottom right) and the corner
 * buttons' hit areas (交流 / ⚙ / 📖 / ⛶, bottom left, measured by `cornerBand`: on a narrow phone two rows of 34 px buttons
 * with 44 px touch areas) — under the official collapsed camera the bench's left pads reach under the corner, and with
 * the tab alone it would cover bench pad 0 at the user's 756×366 Android and the near edge of pads 0–2 at 844×390; both
 * are 1-D bands like the bar's, so every bench pad stays fully pressable. Scouting a
 * teammate's board uses the 'normal' camera: no band. An armed shop card (two-tap buy, css/screens/game-shop.css
 * .scard.is-armed) rises 4 px above the bar's top on a phone and covers the bench pads' near corners by ≈ 3 px while it
 * stays armed (≈ 6 px where the zoomed camera leaves the pads right on the bar) — less than under the unchanged official
 * camera at 1920×1080 (13 px above the bar, ≈ 11 px over the pads).
 * @param {string} kind
 * @param {{ width: number, height: number }} size
 * @param {{ shop?: boolean }} [opts] `shop: false` = the folded shop's band
 * @returns {{ top: number, bottom: number }|null}
 */
export function hudBands(kind, size, opts) {
  if (kind !== 'prep' && kind !== 'bossPrep') return null;
  const folded = !!opts && opts.shop === false;
  const h = size?.height || 1080;
  let rem = 100;
  let safeTop = 0;
  let safeBottom = 0;
  let corner = 0;
  let shop = 0;
  try {
    rem = parseFloat(getComputedStyle(document.documentElement).fontSize) || 100;
    // the HUD layer starts below the top safe-area inset and ends above the bottom one (css/devices.css .gm__hud)
    const hud = document.querySelector('.gm__hud')?.getBoundingClientRect();
    safeTop = Math.max(0, hud?.top || 0);
    if (folded) {
      if (hud && hud.bottom > 0) safeBottom = Math.max(0, h - hud.bottom);
      corner = cornerBand(h);
    } else {
      const bar = document.querySelector('.shopbar-top')?.getBoundingClientRect();
      if (bar) shop = Math.max(0, h - bar.top);
    }
  } catch { /* ignore */ }
  const bottom = folded
    ? Math.max(safeBottom + rem * HUD_REM.shopTabTop + HUD_REM.shopTabBorderPx, corner || safeBottom + rem * HUD_REM.cornerTop)
    : shop;
  return {
    top: Math.min(h * 0.4, safeTop + rem * HUD_REM.bondStripBottom),
    bottom: Math.min(h * 0.4, bottom),
  };
}

/**
 * CSS px from the viewport's bottom edge (`h` high) up to the top of the corner buttons' hit areas (交流 / ⚙ / 📖 / ⛶,
 * .gm__corner), 0 when they are not on the page. On a touch screen every one of them takes taps from an invisible area
 * of at least --tap-min (44 px) centred on it (css/devices.css touch targets), 5 px above a 34 px phone button — a bench
 * pad edge there is not pressable.
 * @param {number} h
 */
function cornerBand(h) {
  const btns = document.querySelectorAll('.gm__corner .gm__gear, .gm__corner .ewheel__btn');
  if (!btns || !btns.length) return 0;
  const root = document.documentElement;
  const tap = root?.classList?.contains('sp-coarse') ? parseFloat(getComputedStyle(root).getPropertyValue('--tap-min')) || 0 : 0;
  let top = Infinity;
  for (const b of btns) {
    const r = b.getBoundingClientRect();
    if (r && r.height > 0) top = Math.min(top, r.top + r.height / 2 - Math.max(r.height, tap) / 2);
  }
  return top < Infinity ? Math.max(0, h - top) : 0;
}

function renderPref() {
  try {
    const q = new URLSearchParams(globalThis.location?.search || '').get('render');
    if (q === 'fallback' || q === 'engine') return q;
  } catch { /* ignore */ }
  return globalThis.__SP_RENDER__ === 'fallback' ? 'fallback' : 'auto';
}

/** An error's message for the console and the report. @param {unknown} err */
const errText = (err) => (err instanceof Error ? err.message : String(err));

/** @param {AbortSignal | undefined} signal */
function abortError(signal) {
  return signal?.reason ?? new DOMException('Field view initialization cancelled', 'AbortError');
}

/** @param {AbortSignal | undefined} signal */
function checkActive(signal) {
  if (signal?.aborted) throw abortError(signal);
}

/**
 * @template T
 * @param {T | Promise<T>} p @param {number} ms @param {string} what @param {AbortSignal} [signal]
 * @returns {Promise<T>}
 */
function withTimeout(p, ms, what, signal) {
  return new Promise((resolve, reject) => {
    let settled = false;
    /** @type {ReturnType<typeof setTimeout> | undefined} */
    let timer;
    const finish = (/** @type {() => void} */ settle) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      signal?.removeEventListener('abort', onAbort);
      settle();
    };
    const onAbort = () => finish(() => reject(abortError(signal)));
    signal?.addEventListener('abort', onAbort, { once: true });
    timer = setTimeout(() => finish(() => reject(Object.assign(new Error(`${what} timed out`), { timeout: true }))), ms);
    // Keep a rejection handler attached even when cancellation wins before this promise settles.
    Promise.resolve(p).then((value) => finish(() => resolve(value)), (err) => finish(() => reject(err)));
    if (signal?.aborted) onAbort();
  });
}

/**
 * @typedef {typeof METHODS[number] | typeof OPTIONAL[number]} ViewMethod
 * @typedef {Partial<FieldView> & { [key: string]: unknown }} RawView the engine view (render/app.js createFieldView) or the
 *   DOM view (fallbackField.js), which has only some of the methods
 * @typedef {any} FieldEvent any: the field's events carry no payload types yet (render/app.js Listener is unknown); the screens read them field by field
 */
/**
 * A mounted field view as the screens hold it (guardView): every METHODS / OPTIONAL method, which never throws (null when
 * the view lacks it or it threw); `raw` the view itself; a late fallback's `upgrade` (the engine view on its way, null if
 * it failed) and `cancelUpgrade()`.
 * @typedef {{ [K in Exclude<ViewMethod, 'on' | 'isReady'>]: (...args: Parameters<FieldView[K]>) => ReturnType<FieldView[K]> | null }
 *   & { kind: 'engine' | 'fallback', raw: RawView, upgrade?: Promise<GuardedView | null>, cancelUpgrade?: () => void,
 *   on: (event: string, fn: (e: FieldEvent) => void) => () => void, isReady: () => boolean | undefined }} GuardedView
 */

/**
 * Wrap a view so no method can throw into the UI (each failing method is logged once).
 * @param {RawView | ReturnType<typeof createFallbackView>} view the DOM view stands as a RawView: of what the screens
 *   read of `raw` (optional methods, called with `?.`) it has some and lacks the rest
 * @param {'engine'|'fallback'} kind
 * @returns {GuardedView}
 */
export function guardView(view, kind) {
  /** @type {Set<string>} */
  const warned = new Set();
  const raw = /** @type {RawView} */ (/** @type {unknown} */ (view));
  const safe = /** @type {Record<string, unknown>} */ ({ kind, raw });
  for (const name of [...METHODS, ...OPTIONAL]) {
    safe[name] = (/** @type {unknown[]} */ ...args) => {
      const fn = /** @type {unknown} */ (raw?.[name]);
      if (typeof fn !== 'function') return name === 'on' ? () => {} : null;
      try {
        const out = fn.apply(raw, args);
        if (out && typeof out.then === 'function') out.catch((/** @type {unknown} */ err) => { if (!warned.has(name)) { warned.add(name); console.warn(`[field] ${name} failed`, err); } });
        if (name === 'on') return typeof out === 'function' ? out : () => { try { raw.off?.(/** @type {string} */ (args[0]), /** @type {(payload?: unknown) => void} */ (args[1])); } catch { /* ignore */ } };
        return out;
      } catch (err) {
        if (!warned.has(name)) { warned.add(name); console.warn(`[field] ${kind} view ${name} failed`, err); }
        return name === 'on' ? () => {} : null;
      }
    };
  }
  return /** @type {GuardedView} */ (/** @type {unknown} */ (safe));
}

/**
 * Hand the game data's copies of /data/assets.json and /data/local-assets.json (data.js 'assets' / 'local': the match
 * screen waits for them, gameComponents GAME_FILES) to the asset store, now or when they land: it then never downloads
 * the manifest a second time — after a page reload (a phone browser discarding a background tab, Chrome's Memory Saver)
 * that second download was the one createFieldView waited ≤ 4 s for, and a slow or failed one left every operator the
 * image-less placeholder (public issue #8 item 5). Without a copy the store fetches and retries by itself.
 * @param {{ seed?(m: unknown): boolean, seedLocal?(m: unknown): boolean }} store public/js/assets.js store (not the app store)
 */
export function seedAssets(store) {
  if (!store) return;
  const give = (/** @type {string} */ name, /** @type {((m: unknown) => boolean) | undefined} */ fn) => {
    if (typeof fn !== 'function') return;
    const now = data.get(name);
    if (now) { fn(now); return; }
    // still loading (or failed): adopt it if it lands; a later success of the store's own fetch makes this a no-op
    Promise.resolve(data.load(name)).then((m) => { if (m) fn(m); }, () => {});
  };
  give('assets', store.seed?.bind(store));
  give('local', store.seedLocal?.bind(store));
}

/**
 * The simplified view of a mount whose engine is still loading (`late`): in a layer of its own above the engine's
 * elements, which stay hidden until the engine takes over (css/screens/game.css `.fh-late`); its destroy removes both.
 * @param {HTMLElement} host
 * @param {object} opts
 */
function lateFallback(host, opts) {
  const layer = host.ownerDocument?.createElement?.('div');
  if (!layer) return createFallbackView(host, opts);
  layer.className = 'fh-fallback';
  host.appendChild(layer);
  host.classList?.add('fh-late');
  const view = createFallbackView(layer, opts);
  const destroy = view.destroy;
  view.destroy = function destroyLate(...args) {
    try { return destroy?.apply(this, args); } finally { layer.remove(); host.classList?.remove('fh-late'); }
  };
  return view;
}

/**
 * Create a field view in `host`: the render engine when available, else the DOM fallback.
 * @param {HTMLElement} host
 * @param {{ signal?: AbortSignal, late?: boolean, parked?: boolean }} [options] `signal` cancels a pending mount without
 *   creating a fallback. `late`: when the engine only ran out of time, the returned fallback carries `upgrade`, a promise
 *   of the guarded engine view once it is ready (null if it fails), and `cancelUpgrade()`; the caller swaps the views.
 *   `parked`: the engine views start parked (render/app.js park; prewarmField)
 * @returns {Promise<GuardedView>}
 */
export async function mountFieldView(host, { signal, late = false, parked = false } = {}) {
  checkActive(signal);
  const pref = renderPref();
  const opts = { data, assets: data.get('assets'), audio, settings: settingsStore.get(), parked, padding: hudPadding, hud: hudBands };
  if (pref !== 'fallback') {
    const controller = new AbortController();
    const onAbort = () => controller.abort(abortError(signal));
    signal?.addEventListener('abort', onAbort, { once: true });
    if (signal?.aborted) onAbort();
    /** @type {RawView | null} */
    let engineView = null;
    /** `late`: the engine view still on its way after the race was lost */
    /** @type {Promise<RawView>|null} */
    let upgrade = null;
    const dispose = (/** @type {RawView | null} */ view) => { try { view?.destroy?.(); } catch { /* ignore */ } };
    const timing = mountTimer(); // the report's `mount:` line (diag.js): which stage a slow field load spent its time in
    // the factory's stages count while the race runs; what arrives after it was lost is noted as `late` only
    let racing = true;
    const stages = { step: (/** @type {string} */ name, /** @type {boolean | undefined} */ cut) => { if (racing) timing.step(name, cut); }, part: (/** @type {string} */ name) => { if (racing) timing.part?.(name); }, late: (/** @type {string} */ name, /** @type {string | undefined} */ detail) => timing.late(name, detail), done: (/** @type {string} */ kind) => timing.done(kind) };
    // A factory that ignores cancellation still belongs to this attempt when it eventually returns.
    // `deadline`: the engine cuts its optional waits (art, 3D board) to fit this race instead of losing it
    const start = (/** @type {{ createFieldView?: unknown } | null | undefined} */ mod, /** @type {number} */ budget) => {
      const create = mod?.createFieldView;
      if (typeof create !== 'function') throw new Error('createFieldView missing');
      return Promise.resolve(create(host, { ...opts, signal: controller.signal, deadline: Date.now() + budget, timing: stages })).then((/** @type {RawView} */ view) => {
        if (controller.signal.aborted) dispose(view); else engineView = view;
        return view;
      });
    };
    const complete = (/** @type {RawView} */ view) => {
      const missing = METHODS.filter((k) => typeof view?.[k] !== 'function');
      if (missing.length) throw new Error(`view lacks ${missing.join(', ')}`);
      return view;
    };
    try {
      checkActive(controller.signal);
      // the shared asset store (public/js/assets.js) keeps its Spine cache across remounts (next match, reconnect)
      const am = await withTimeout(import('../assets.js'), LOAD_TIMEOUT_MS, 'asset store import', controller.signal).catch(() => {
        checkActive(controller.signal);
        return null;
      });
      checkActive(controller.signal);
      timing.step('store');
      if (am?.assets && typeof am.assets.ready === 'function') {
        opts.assets = am.assets;
        seedAssets(am.assets);
      }
      const imported = import('../render/app.js');
      const mod = await withTimeout(imported, LOAD_TIMEOUT_MS, 'render engine import', controller.signal).catch((err) => {
        // the engine's own waits get a full budget again once it is in (art and 3D board before it shows)
        if (late && err?.timeout) {
          upgrade = imported.then((m) => start(m, LOAD_TIMEOUT_MS));
          upgrade.catch(() => {}); // settled below (or dropped with the attempt)
        }
        throw err;
      });
      checkActive(controller.signal);
      timing.step('engine');
      const pending = start(mod, LOAD_TIMEOUT_MS);
      const view = await withTimeout(pending, LOAD_TIMEOUT_MS, 'createFieldView', controller.signal).catch((err) => {
        if (late && err?.timeout) upgrade = pending;
        throw err;
      });
      checkActive(controller.signal);
      complete(view);
      timing.done('engine');
      return guardView(view, 'engine');
    } catch (err) {
      racing = false;
      timing.done(signal?.aborted ? 'cancelled' : 'fallback');
      if (upgrade && !signal?.aborted) {
        console.warn('[field] render engine still loading, using the simplified view meanwhile:', errText(err));
        noteRender('simplified view', `${errText(err)}; the engine keeps loading`);
        /** @type {GuardedView} */
        let fallback;
        try {
          fallback = guardView(lateFallback(host, { ...opts, assets: data.get('assets') }), 'fallback');
        } catch (e) {
          upgrade = null;
          controller.abort();
          dispose(engineView);
          throw e;
        }
        let handedOver = false;
        fallback.upgrade = /** @type {Promise<RawView>} */ (upgrade).then((view) => {
          checkActive(controller.signal);
          complete(view);
          handedOver = true;
          timing.late('engine');
          return guardView(view, 'engine');
        }).catch((/** @type {unknown} */ e) => {
          // once handed over, aborting would destroy the engine (its factory listens to this signal until destroy)
          controller.abort();
          dispose(engineView);
          if (!signal?.aborted) {
            console.warn('[field] late render engine unavailable:', errText(e));
            noteRender('engine late failed', errText(e));
          }
          return null;
        }).finally(() => signal?.removeEventListener('abort', onAbort));
        fallback.cancelUpgrade = () => { if (!handedOver) controller.abort(); };
        return fallback;
      }
      upgrade = null;
      controller.abort();
      dispose(engineView);
      checkActive(signal);
      console.warn('[field] render engine unavailable, using the simplified view:', errText(err));
      noteRender('simplified view', errText(err));
    } finally {
      if (!upgrade) signal?.removeEventListener('abort', onAbort);
    }
  }
  checkActive(signal);
  return guardView(createFallbackView(host, { ...opts, assets: data.get('assets') }), 'fallback');
}

/**
 * The field view made ahead for a match (prewarmField): its host element (in `holder`, hidden, the viewport's size, until
 * a match screen takes it), the mount on its way and the view once it came, the settings it was made with, the store
 * watch that throws it away, the player's prep state it was last given (warmPrep).
 * @typedef {{ key: string, holder: HTMLElement, host: HTMLElement, controller: AbortController,
 *   mount: Promise<GuardedView>, view: GuardedView | null, settings: unknown, unsub: () => void, priv: unknown }} WarmField
 */
/** @type {WarmField | null} */
let warm = null;

/**
 * Which match a view made ahead belongs to: the room and its stage while the room is in a match (null otherwise — left,
 * or back in the room's lobby).
 * @param {AppState} s
 */
function matchKey(s) {
  const pub = s.match?.public;
  if (!pub || !s.room?.inMatch) return null;
  return JSON.stringify([s.room.code ?? null, pub.stageId ?? null]);
}

/** Throw away the view made ahead (its match is gone, or another one is being made). */
function discardWarm() {
  const w = warm;
  if (!w) return;
  warm = null;
  w.unsub();
  w.controller.abort(); // a mount on its way stops and disposes what it made
  w.mount.then((v) => { v.cancelUpgrade?.(); v.destroy(); }, () => {});
  w.holder.remove();
}

/**
 * The player's pieces on the view made ahead (not editable), as the match screen's prep shows them: their Spine models
 * are read and their textures go up in the steps before, not on the VS screen's first frames. The view takes it as a
 * page's first state (render/app.js setPrep while parked: no drop-in, no placement sound — nothing listens yet).
 * @param {WarmField} w @param {AppState} s
 */
function warmPrep(w, s) {
  const priv = s.match?.private;
  if (!w.view || !priv || priv === w.priv) return;
  w.priv = priv;
  w.view.setPrep(priv, { editable: false });
}

/**
 * Make the field view of the match in `s` ahead (file header): mounted in a hidden holder, parked, its stage and the
 * player's pieces set (warmPrep, again on each change). Once per match; nothing when the engine is off
 * (`?render=fallback`) or the game data is not in yet.
 * @param {AppState} s
 */
export function prewarmField(s) {
  const key = matchKey(s);
  if (key && warm?.key === key) { warmPrep(warm, s); return; }
  if (!key || typeof document === 'undefined' || !document.body || renderPref() === 'fallback' || !data.get('assets')) return;
  discardWarm();
  // under the screen and out of sight, the viewport's size (the match screen's .gm__field is the whole screen); inline,
  // so the hiding does not wait for a stylesheet
  const holder = document.createElement('div');
  holder.className = 'fh-warm';
  holder.setAttribute('aria-hidden', 'true');
  holder.style.cssText = 'position:fixed;inset:0;z-index:-1;visibility:hidden;pointer-events:none;overflow:hidden';
  const host = document.createElement('div');
  host.className = 'fh-host';
  host.style.cssText = 'position:absolute;inset:0';
  holder.appendChild(host);
  document.body.appendChild(holder);
  const controller = new AbortController();
  const mount = mountFieldView(host, { signal: controller.signal, late: true, parked: true });
  /** @type {WarmField} */
  const w = { key, holder, host, controller, mount, view: null, settings: settingsStore.get(), unsub: () => {}, priv: null };
  warm = w;
  // a room still in its match whose m.public is gone for a moment (a reconnect resets it) keeps the view
  w.unsub = store.subscribe((st) => {
    const now = matchKey(st);
    if (warm === w && now !== key && (now !== null || !st.room?.inMatch)) discardWarm();
  });
  mount.then((view) => {
    if (warm !== w) return; // taken (the match screen sets the stage and the prep itself) or thrown away
    w.view = view;
    const st = store.get();
    const stage = data.lookup('stages', st.match.public?.stageId);
    if (stage) view.setStage(stage);
    warmPrep(w, st);
  }, (err) => { if (!controller.signal.aborted) console.warn('[field] made ahead', err); });
}

/**
 * The view made ahead for the match on screen, its host moved into `target` (null when there is none, or it was another
 * match's: thrown away).
 * @param {HTMLElement} target
 * @returns {WarmField | null}
 */
function takeWarm(target) {
  const w = warm;
  if (!w) return null;
  if (w.key !== matchKey(store.get())) { discardWarm(); return null; }
  warm = null;
  w.unsub();
  target.appendChild(w.host);
  w.holder.remove();
  return w;
}

// the steps before BATTLE_CHECK make the field view ahead (a page in a browser: the module is also read by node tests)
if (typeof document !== 'undefined') beforeBattle(prewarmField);

/**
 * Preact hook: mount a field view into `hostRef`; returns { view, kind, upgrading } (view null while loading). A mount
 * that ran out of time shows the DOM view while its engine keeps loading (`upgrading`), and the engine replaces it when it
 * arrives — a new view object, which screens/game.js enters afresh (the DOM view stays on top for SWAP_HOLD_MS meanwhile).
 * A view that fell back to the DOM view otherwise (or whose late engine failed or took longer than LATE_MAX_MS) is
 * mounted again FALLBACK_RETRY_MS later while the page is on screen, and when the page comes back online or is shown
 * again, at most twice in a row (upstream 0.2.4); the 3D board's own retries inside the engine are render/app/retry3d.js.
 * @param {{ current: HTMLElement|null }} hostRef
 */
export function useFieldView(hostRef) {
  const [state, setState] = useState(/** @type {{ view: GuardedView | null, kind: string, upgrading: boolean }} */ ({ view: null, kind: 'loading', upgrading: false }));
  const [attempt, setAttempt] = useState(0);
  const retries = useRef(0);
  const viewRef = useRef(/** @type {GuardedView | null} */ (null));
  useEffect(() => {
    let dead = false, retrying = false, retryTimer = 0, lateTimer = 0, holdTimer = 0, upgrading = false;
    let retiring = /** @type {GuardedView | null} */ (null); // the DOM view a late engine replaced, still on top for SWAP_HOLD_MS
    const host = hostRef.current;
    if (!host) return undefined;
    setState({ view: null, kind: 'loading', upgrading: false });
    // the view made ahead in the steps before (prewarmField), on the first mount only: a retry mounts afresh
    const made = attempt === 0 ? takeWarm(host) : null;
    const controller = made ? made.controller : new AbortController();
    /** A view made ahead is shown: it draws again at this host's size, with the settings changed meanwhile. */
    const unpark = (/** @type {GuardedView} */ v) => {
      if (!made) return;
      v.park(false);
      v.resize();
      const now = settingsStore.get();
      if (now !== made.settings) v.setSettings(/** @type {Parameters<GuardedView['setSettings']>[0]} */ (now));
    };
    const awaitUpgrade = (/** @type {GuardedView} */ fallback) => {
      upgrading = true;
      lateTimer = setTimeout(() => fallback.cancelUpgrade?.(), LATE_MAX_MS);
      /** @type {Promise<GuardedView | null>} */ (fallback.upgrade).then((engine) => {
        clearTimeout(lateTimer);
        upgrading = false;
        if (dead || viewRef.current !== fallback) { engine?.destroy(); return; }
        if (!engine) {
          setState({ view: fallback, kind: 'fallback', upgrading: false });
          retryTimer = setTimeout(onRetry, FALLBACK_RETRY_MS);
          return;
        }
        noteRender('engine late', 'replaced the simplified view');
        unpark(engine);
        viewRef.current = engine;
        retries.current = 0;
        globalThis.__SP_VIEW__ = engine;
        setState({ view: engine, kind: 'engine', upgrading: false });
        retiring = fallback;
        holdTimer = setTimeout(() => { retiring?.destroy(); retiring = null; }, SWAP_HOLD_MS);
      });
    };
    (made ? made.mount : mountFieldView(host, { signal: controller.signal, late: true })).then((view) => {
      if (dead) { view.cancelUpgrade?.(); view.destroy(); return; }
      unpark(view);
      viewRef.current = view;
      if (view.kind === 'engine') retries.current = 0;
      globalThis.__SP_VIEW__ = view; // dev / E2E introspection (view.raw.stats?.())
      setState({ view, kind: view.kind, upgrading: !!view.upgrade });
      if (view.kind === 'fallback') {
        if (view.upgrade) awaitUpgrade(view);
        else retryTimer = setTimeout(onRetry, FALLBACK_RETRY_MS);
      }
    }, (err) => { if (!dead && !controller.signal.aborted) console.error('[field] mount failed', err); });
    const unsub = settingsStore.subscribe((s) => viewRef.current?.setSettings?.(s));
    const onResize = () => viewRef.current?.resize();
    // the shop's height follows the 「UI scale」 setting, the theme and its art, which may come late (hudBands reads it)
    const shopTop = typeof ResizeObserver === 'function' ? document.querySelector('.shopbar-top') : null;
    const shopWatch = shopTop ? new ResizeObserver(() => { viewRef.current?.reframe(); }) : null;
    if (shopTop) shopWatch?.observe(shopTop);
    // A temporary network/vendor failure must not pin this mounted match to fallback forever. Retry once a moment later
    // and on a useful user event, at most twice in succession; the effect cleanup disposes the old view before creating
    // its successor. A hidden page waits for visibilitychange; a late engine still on its way is waited for instead.
    const onRetry = (/** @type {Event | undefined} */ e) => {
      if (dead || retrying || upgrading || viewRef.current?.kind !== 'fallback' || renderPref() === 'fallback'
        || document.visibilityState !== 'visible' || globalThis.navigator?.onLine === false || retries.current >= 2) return;
      retrying = true; retries.current++;
      noteRender('engine retry', `${retries.current}/2 ${e?.type || 'timer'}`); // the bug report's render events (diag.js)
      setAttempt((n) => n + 1);
    };
    window.addEventListener('resize', onResize);
    window.addEventListener('online', onRetry);
    document.addEventListener('visibilitychange', onRetry);
    return () => {
      dead = true;
      clearTimeout(retryTimer);
      clearTimeout(lateTimer);
      clearTimeout(holdTimer);
      controller.abort();
      unsub();
      window.removeEventListener('resize', onResize);
      shopWatch?.disconnect();
      window.removeEventListener('online', onRetry);
      document.removeEventListener('visibilitychange', onRetry);
      // the dev hook must not keep the destroyed view — and through its host the whole detached match screen — alive
      if (viewRef.current && globalThis.__SP_VIEW__ === viewRef.current) globalThis.__SP_VIEW__ = null;
      viewRef.current?.cancelUpgrade?.();
      viewRef.current?.destroy();
      viewRef.current = null;
      retiring?.destroy();
      retiring = null;
      made?.host.remove();
    };
  }, [attempt]);
  return state;
}
