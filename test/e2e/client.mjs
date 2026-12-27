// Browser E2E helpers (puppeteer-core + the system Chrome): a real game server in a child process and a `Client`
// per player that drives the real UI with real mouse clicks, keys and canvas drags (no net.request shortcuts).
// Used by test/e2e/coop.e2e.mjs. Not a test file itself (it only exports helpers).

import { spawn } from 'node:child_process';
import { existsSync, mkdirSync } from 'node:fs';
import net from 'node:net';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { launchBrowser, loadingScreenGone } from './browser.mjs';

export const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
export const OUT = path.join(ROOT, 'test/e2e/out');
export const CHROME = process.env.CHROME_PATH || '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';
export const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
export const hasChrome = () => existsSync(CHROME);

const CHROME_ARGS = ['--no-sandbox', '--no-first-run', '--autoplay-policy=no-user-gesture-required', '--disable-background-timer-throttling',
  '--disable-renderer-backgrounding', '--disable-backgrounding-occluded-windows', '--mute-audio', '--force-device-scale-factor=1'];
/** The CDP protocol timeout of every Client's browser: one DevTools call that takes longer fails (a hung page fails fast). */
export const PROTOCOL_TIMEOUT_MS = 90000;

/**
 * `page.waitForFunction` for a wait that may outlast PROTOCOL_TIMEOUT_MS. Puppeteer awaits the whole poll inside ONE
 * `Runtime.callFunctionOn`, so a predicate that is still false when the protocol timeout strikes rejects the wait with the
 * bare "Waiting failed" (cause: "Runtime.callFunctionOn timed out") long before the wait's own `timeout` — e.g. an own
 * battle at 1× that lasts longer than 90 s. This polls the same predicate in slices shorter than the protocol timeout until
 * `timeout`: the condition and the deadline stay the same. Resolves to the predicate's JSHandle, rejects with a
 * TimeoutError once `timeout` is over and at once with any other error.
 * @param {{ waitForFunction: Function }} page
 * @param {Function|string} fn
 * @param {{ timeout?: number, polling?: number|string, slice?: number }} [opts]
 * @param {...any} args passed to `fn` as with page.waitForFunction
 */
export async function waitForFunctionLong(page, fn, { timeout = 30000, polling = 250, slice = PROTOCOL_TIMEOUT_MS / 3 } = {}, ...args) {
  const deadline = Date.now() + timeout;
  for (;;) {
    try {
      return await page.waitForFunction(fn, { timeout: Math.max(1, Math.min(slice, deadline - Date.now())), polling }, ...args);
    } catch (e) {
      if (e?.name !== 'TimeoutError') throw e;
      if (Date.now() >= deadline) {
        const err = new Error(`Waiting failed: ${timeout}ms exceeded`, { cause: e });
        err.name = 'TimeoutError';
        throw err;
      }
    }
  }
}

/**
 * The season a fresh browser has picked before its first page (the lobby chip's remembered pick, ui/season.js
 * SEASON_PREF; a pick the page already stored stays). A browser that never picked opens in the newest public season.
 * @param {import('puppeteer-core').Page} page @param {string} season
 */
export function pinSeason(page, season) {
  return page.evaluateOnNewDocument((id) => {
    try { if (localStorage.getItem('sp.pref.season') == null) localStorage.setItem('sp.pref.season', JSON.stringify(id)); } catch { /* no storage */ }
  }, season);
}

/**
 * 3/3 确定自选编队, the step after the strategy draft in both seasons (规程; 盟约 since maintainer decision 2026-11-19 —
 * docs/rules/diy.md 「규정 선발 편성 12칸과 선발 편성 확정 단계」), through the screen with real clicks: waits until the
 * match has left the strategy draft; at the step, taps each tier's front cards up to the tier's limit (the lineup's
 * first slots, what test/match/harness.js `drive` picks: a 4-slot 盟约 lineup is fielded whole, as before the step) —
 * `pick: false` chooses none (that match has no 自选) — and presses 准备就绪. A solo match (or one human with AI) waits
 * for that press without a time limit, a coop one until every seat is ready or the step's 30 s run out. Resolves once
 * this seat is ready there or the match has gone past the step: the slots it chose, or null when it did not stop there.
 * @param {import('puppeteer-core').Page} page
 * @param {{ pick?: boolean, timeout?: number }} [opts]
 * @returns {Promise<string[]|null>}
 */
export async function passDiyChoose(page, { pick = true, timeout = 60000 } = {}) {
  const phase = () => page.evaluate(() => {
    const s = globalThis.__SP__.store.get();
    return { phase: s.match.public?.phase ?? null, ready: !!s.match.private?.diyChoose?.ready };
  });
  await waitForFunctionLong(page, () => {
    const p = globalThis.__SP__?.store.get().match.public?.phase;
    return !!p && !['LOBBY', 'INFO_CHECK', 'BAND_DRAFT'].includes(p);
  }, { timeout });
  const now = await phase();
  if (now.phase !== 'DIY_CHOOSE' || now.ready) return null;
  await page.waitForSelector('[data-testid="diy-choose-ready"]:not([disabled])', { timeout: 15000 });
  let slots = [];
  if (pick) {
    // the cards in lineup order per tier row (ui/gameLogic/draft.js diyChooseRows), 本局禁用 ones left out
    slots = await page.evaluate(() => [...document.querySelectorAll('[data-testid="diy-choose-tier"]')].flatMap((row) => {
      const limit = Number(row.querySelector('[data-testid="diy-choose-count"]')?.textContent.split('/')[1]) || 0;
      return [...row.querySelectorAll('[data-testid="diy-choose-card"]')]
        .filter((el) => el.getAttribute('aria-disabled') !== 'true').slice(0, limit).map((el) => el.dataset.slot);
    }));
    for (const slot of slots) {
      const sel = `[data-testid="diy-choose-card"][data-slot="${slot}"]`;
      await page.click(sel);
      await page.waitForSelector(`${sel}[aria-pressed="true"]`, { timeout: 5000 });
    }
    // the server holds the choice before the press (the ready locks it)
    await page.waitForFunction((n) => (globalThis.__SP__.store.get().match.private?.diyChoose?.chosen || []).length >= n,
      { timeout: 5000 }, slots.length);
  }
  await page.click('[data-testid="diy-choose-ready"]');
  await page.waitForFunction(() => {
    const s = globalThis.__SP__.store.get();
    return s.match.public?.phase !== 'DIY_CHOOSE' || !!s.match.private?.diyChoose?.ready;
  }, { timeout: 15000 });
  return slots;
}

/** The ground spot under client point `p` (world x / y on the tile top there and its height), or null (DOM fallback, off the board). */
export function groundAnchor(page, p) {
  if (!p) return Promise.resolve(null);
  return page.evaluate((p) => {
    const d = globalThis.__SP_VIEW__?.raw?.debug;
    if (!d?.pick?.groundTile || !d.app?.view) return null;
    const r = d.app.view.getBoundingClientRect();
    const g = d.pick.groundTile(p.x - r.left, p.y - r.top);
    return g ? { x: g.x, y: g.y, z: d.tiles.heightAt(g.row, g.col) } : null;
  }, p);
}

/** The client point of a ground spot (`groundAnchor`) under the camera of the moment, or null. */
export function anchorPoint(page, a) {
  if (!a) return Promise.resolve(null);
  return page.evaluate((a) => {
    const d = globalThis.__SP_VIEW__?.raw?.debug;
    if (!d?.cam || !d.app?.view) return null;
    const r = d.app.view.getBoundingClientRect();
    const q = d.cam.project(a.x, a.y, a.z);
    return Number.isFinite(q?.x) && Number.isFinite(q?.y) ? { x: r.left + q.x, y: r.top + q.y } : null;
  }, a);
}

/** The render engine's camera as a comparable string, or null without it (`cameraSettled`'s `from`). */
export function cameraState(page) {
  return page.evaluate(() => {
    const cam = globalThis.__SP_VIEW__?.raw?.debug?.cam;
    return cam ? JSON.stringify(cam.params()) : null;
  });
}

/**
 * Wait until the render engine's camera holds still for a few frames (at most `ms`); resolves at once without it. With
 * `from`, the camera state before a press that flies it: the flight starts a frame or more after the press, and a page
 * still loading its models takes longer to get there, so stillness only counts once the camera has left `from`. A press
 * that moves no camera costs `leave` ms.
 */
export function cameraSettled(page, { ms = 3000, from = null, leave = 1200 } = {}) {
  return page.evaluate((ms, from, leave) => new Promise((resolve) => {
    const cam = () => globalThis.__SP_VIEW__?.raw?.debug?.cam;
    if (!cam()) { resolve(false); return; }
    const t0 = performance.now();
    let last = '', still = 0;
    const tick = () => {
      const now = JSON.stringify(cam()?.params?.() ?? null);
      still = now === last ? still + 1 : 0;
      last = now;
      const elapsed = performance.now() - t0;
      if (still >= 3 && (from == null || now !== from || elapsed > leave)) resolve(true);
      else if (elapsed > ms) resolve(false);
      else requestAnimationFrame(tick);
    };
    requestAnimationFrame(tick);
  }), ms, from, leave);
}

/**
 * A mouse drag from `from` towards `to` that aims after the pickup. Picking a piece up flies the camera to the official
 * side camera (docs/rules/ui.md 「기물을 고르고 집을 때의 측면 카메라」), so a point measured before the press is another
 * tile by the time of the release: the first `lead` of `steps` moves pick the piece up, then the rest of the path ends on
 * `to`'s ground spot under the settled camera, or on `retarget()`'s point when given (DOM UI that moved). `before()` runs
 * right before the release (a mid-drag screenshot). Returns the point released on. (Ported from the upstream's test client.)
 * @param {any} page
 * @param {{x:number,y:number}} from
 * @param {{x:number,y:number}} to
 * @param {{ steps?: number, lead?: number, pause?: number, settle?: number, before?: Function|null, retarget?: Function|null }} [o]
 */
export async function aimedDrag(page, from, to, { steps = 14, lead = 3, pause = 14, settle = 160, before = null, retarget = null } = {}) {
  const m = page.mouse;
  const anchor = await groundAnchor(page, to);
  const camera = await cameraState(page);
  await m.move(from.x, from.y);
  await m.down();
  const n0 = Math.max(1, Math.min(lead, steps));
  const at = (k) => ({ x: from.x + ((to.x - from.x) * k) / steps, y: from.y + ((to.y - from.y) * k) / steps });
  for (let i = 1; i <= n0; i++) { const p = at(i); await m.move(p.x, p.y); await sleep(pause); }
  let dest = to;
  if (anchor || retarget) {
    await cameraSettled(page, { from: camera });
    dest = (retarget ? await retarget() : null) || (await anchorPoint(page, anchor)) || to;
  }
  const start = at(n0), rest = steps - n0;
  for (let i = 1; i <= rest; i++) { await m.move(start.x + ((dest.x - start.x) * i) / rest, start.y + ((dest.y - start.y) * i) / rest); await sleep(pause); }
  await sleep(settle);
  if (before) await before();
  await m.up();
  return dest;
}

/**
 * Geometry of the open direction wheel (client px): centre, half-diagonal and the four vertices, or null. The official
 * selector (ui/placeArt.js) lies on the ground and its host box has no size (place-art.css), so the vertices come from the
 * cut-out of its dim layer; the older DOM wheel is the rotated square of `.fwheel__dia`.
 */
export function wheelGeometry(page) {
  return page.evaluate(() => {
    const el = document.querySelector('.fwheel__dia');
    if (!el) return null;
    const dim = document.querySelector('.pwheel__dim')?.getAttribute('d');
    if (dim) {
      const n = dim.slice(dim.lastIndexOf('M') + 1).replace('Z', '').split('L').map((p) => p.trim().split(/\s+/).map(Number));
      const [UP, RIGHT, DOWN, LEFT] = n;
      const x = (UP[0] + RIGHT[0] + DOWN[0] + LEFT[0]) / 4, y = (UP[1] + RIGHT[1] + DOWN[1] + LEFT[1]) / 4;
      return { x, y, half: Math.hypot(RIGHT[0] - x, RIGHT[1] - y), verts: { UP, RIGHT, DOWN, LEFT } };
    }
    const r = el.getBoundingClientRect();
    const x = r.left + r.width / 2, y = r.top + r.height / 2, h = r.width / 2;
    return { x, y, half: h, verts: { UP: [x, y - h], RIGHT: [x + h, y], DOWN: [x, y + h], LEFT: [x - h, y] } };
  });
}

/** A free TCP port on 127.0.0.1. */
export function freePort() {
  return new Promise((resolve, reject) => {
    const s = net.createServer();
    s.once('error', reject);
    s.listen(0, '127.0.0.1', () => { const { port } = s.address(); s.close(() => resolve(port)); });
  });
}

/**
 * Start the real server (`node server/index.js`, or test/e2e/fastServer.mjs with `fast` speed-ups) on a free port (or
 * `port`: e.g. the port of a server just stopped — a server restart the open clients reconnect to).
 * @param {{ port?: number, fast?: { timerScale?: number, combatSpeed?: number, startRound?: 'boss'|'hidden'|number, kit?: number, chess?: string[],
 *   items?: string[], idleBots?: boolean, kits?: string[][], botChess?: string[], autoPlace?: boolean, eliminate?: number[], stage?: string,
 *   finishAfter?: number } }} [opts]
 *   kits: per-human starter kits (seat order); botChess: the AI seats' kit; autoPlace: the kits go onto the board at the
 *   first prep; eliminate: humans (seat order) eliminated at the jump; stage: the stage of every match; finishAfter: the
 *   match ends (RESULT) once that round has settled — fastServer.mjs hooks
 * @returns {Promise<{ base: string, port: number, logs: string[], stop: (o?: { hard?: boolean }) => Promise<void> }>}
 */
export async function startRealServer(opts = {}) {
  const port = Number.isInteger(opts.port) && opts.port > 0 ? opts.port : await freePort();
  const entry = opts.fast ? path.join(ROOT, 'test/e2e/fastServer.mjs') : path.join(ROOT, 'server/index.js');
  const env = { ...process.env, PORT: String(port), HOST: '127.0.0.1' };
  // under `node --test` the runner's marker would turn fastServer.mjs into a no-op module (it is not a test file)
  delete env.NODE_TEST_CONTEXT;
  if (opts.fast) {
    env.SP_TIMER_SCALE = String(opts.fast.timerScale ?? 1);
    env.SP_COMBAT_SPEED = String(opts.fast.combatSpeed ?? 2);
    // test hook of fastServer.mjs: the first round of every match (e.g. 'boss') + a starter kit of operators
    if (opts.fast.startRound != null) env.SP_START_ROUND = String(opts.fast.startRound);
    if (opts.fast.kit != null) env.SP_START_KIT = String(opts.fast.kit);
    if (opts.fast.chess?.length) env.SP_START_CHESS = opts.fast.chess.join(',');
    if (opts.fast.items?.length) env.SP_START_ITEMS = opts.fast.items.join(',');
    if (opts.fast.shop?.length) env.SP_START_SHOP = opts.fast.shop.join(',');
    if (opts.fast.idleBots) env.SP_IDLE_BOTS = '1';
    if (Array.isArray(opts.fast.kits)) env.SP_START_KITS = JSON.stringify(opts.fast.kits);
    if (opts.fast.botChess?.length) env.SP_BOT_CHESS = opts.fast.botChess.join(',');
    if (opts.fast.autoPlace) env.SP_AUTO_PLACE = '1';
    if (opts.fast.eliminate?.length) env.SP_ELIMINATE = opts.fast.eliminate.join(',');
    if (opts.fast.stage) env.SP_STAGE = String(opts.fast.stage);
    if (opts.fast.level) env.SP_START_LEVEL = String(opts.fast.level);
    if (opts.fast.finishAfter) env.SP_FINISH_AFTER = String(opts.fast.finishAfter);
  }
  const child = spawn(process.execPath, [entry], { cwd: ROOT, env, stdio: ['ignore', 'pipe', 'pipe'] });
  const logs = [];
  const onData = (buf) => { for (const line of String(buf).split('\n')) if (line.trim()) logs.push(line); if (logs.length > 400) logs.splice(0, logs.length - 400); };
  child.stdout.on('data', onData);
  child.stderr.on('data', onData);
  const base = `http://127.0.0.1:${port}`;
  const t0 = Date.now();
  for (;;) {
    if (child.exitCode != null) throw new Error(`server exited (${child.exitCode}):\n${logs.join('\n')}`);
    try {
      const res = await fetch(`${base}/healthz`);
      if (res.ok) break;
    } catch { /* not up yet */ }
    if (Date.now() - t0 > 20000) { child.kill('SIGKILL'); throw new Error(`server did not start:\n${logs.join('\n')}`); }
    await sleep(150);
  }
  return {
    base, port, logs,
    // `{ hard: true }`: SIGKILL at once — a crash: no room.closed 'shutdown' reaches the clients
    stop: ({ hard = false } = {}) => new Promise((resolve) => {
      if (child.exitCode != null || child.signalCode != null) { resolve(); return; }
      const t = setTimeout(() => { child.kill('SIGKILL'); }, 4000);
      child.once('exit', () => { clearTimeout(t); resolve(); });
      child.kill(hard ? 'SIGKILL' : 'SIGTERM');
    }),
  };
}

/**
 * One player: its own Chrome process with a single, always visible tab (two tabs of one browser would leave one
 * hidden — no animation frames, so the Pixi view and visibility checks stall).
 * `season`: the season this browser has picked before its first page (pinSeason) — 盟约 by default, the season these
 * tests' lobby flows (难度 cards 标准 / 险境 …) were written for: the newest public season's lobby lists 规程等级 rows
 * instead. `null` leaves the page's own choice.
 */
export class Client {
  constructor(puppeteer, base, label, { w = 1920, h = 1080, prefix = 'coop', season = 'act2autochess' } = {}) {
    Object.assign(this, { puppeteer, base, label, w, h, prefix, season, problems: [], log: [], shots: [] });
  }

  async open(query = '') {
    mkdirSync(OUT, { recursive: true });
    this.browser = await launchBrowser(this.puppeteer, { executablePath: CHROME, headless: true, args: CHROME_ARGS, protocolTimeout: PROTOCOL_TIMEOUT_MS });
    const [first] = await this.browser.pages();
    const page = first || await this.browser.newPage();
    this.page = page;
    await page.setViewport({ width: this.w, height: this.h });
    page.on('console', (m) => {
      if (m.type() === 'error') this.problems.push(`console: ${m.text()} @ ${m.location()?.url || ''}`);
    });
    page.on('pageerror', (e) => this.problems.push(`pageerror: ${e.message}`));
    page.on('requestfailed', (r) => {
      const err = r.failure()?.errorText || '';
      if (err === 'net::ERR_ABORTED') return; // the page dropped it (a screen changed, a media element swapped); a missing file is an HTTP error
      this.problems.push(`requestfailed: ${r.url()} ${err}`);
    });
    page.on('response', (r) => { if (r.status() >= 400) this.problems.push(`http ${r.status()}: ${r.url()}`); });
    page.on('dialog', (d) => d.dismiss().catch(() => {}));
    if (this.season) await pinSeason(page, this.season);
    await page.goto(`${this.base}/${query}`, { waitUntil: 'domcontentloaded' });
    await page.waitForFunction(() => !!globalThis.__SP__ && !!document.querySelector('.screen'), { timeout: 30000 });
  }

  note(msg) { this.log.push(`[${this.label}] ${msg}`); }

  /** Compact snapshot of the client store. */
  st() {
    return this.page.evaluate(() => {
      const s = globalThis.__SP__.store.get();
      const pub = s.match.public;
      const priv = s.match.private;
      const me = pub?.players?.find((p) => p.playerId === s.me.playerId) || null;
      return {
        me: s.me.playerId, room: s.room ? { code: s.room.code, inMatch: !!s.room.inMatch, mode: s.room.mode, difficulty: s.room.difficulty } : null,
        phase: pub?.phase ?? null, round: pub?.round ?? 0, bossRound: pub?.bossRound ?? null, status: me?.status ?? null, alive: priv ? priv.alive !== false : true,
        camera: document.querySelector('.gm')?.dataset.camera ?? null,
        ready: !!priv?.ready, diyReady: !!priv?.diyChoose?.ready, canReady: priv?.canReady !== false, funds: priv?.funds ?? null, level: priv?.shop?.level ?? null,
        frozen: !!priv?.shop?.frozen, lp: priv?.lp ?? null, kills: priv?.stats?.kills ?? null, leaks: priv?.stats?.leaks ?? null,
        upgradePrice: priv?.shop?.upgradePrice ?? null, refreshPrice: priv?.shop?.refreshPrice ?? null,
        deployCap: priv?.deployCap ?? 8, deployCount: priv?.deployCount ?? 0, reward: !!priv?.shop?.rewardOffer,
        hand: (priv?.hand || []).filter(Boolean).length, temp: (priv?.temp || []).filter(Boolean).length,
        board: (priv?.board || []).length, result: !!s.match.result, field: s.match.field?.fieldId ?? null,
        fields: (pub?.fields || []).map((f) => `${f.fieldId}:${f.kind}:${f.live ? 1 : 0}`),
        sp: pub?.sp ? { turn: pub.sp.turn, picked: Object.keys(pub.sp.picks || {}).length } : null,
        draft: pub?.draft ? { turn: pub.draft.turn, picks: Object.keys(pub.draft.picks || {}).length } : null,
      };
    });
  }

  async waitFor(pred, what, timeout = 60000) {
    const t0 = Date.now();
    let last = null;
    while (Date.now() - t0 < timeout) {
      last = await this.st();
      if (pred(last)) return last;
      await sleep(200);
    }
    throw new Error(`${this.label}: timed out waiting for ${what} (last: ${JSON.stringify(last)})`);
  }

  async close() {
    const child = this.browser?.process();
    await this.browser?.close().catch(() => {});
    // Chrome's crash/update helpers can inherit stderr after the launched browser exits. Release only our
    // exited child's pipes; otherwise readline keeps the test alive after all its assertions have finished.
    if (child && (child.exitCode != null || child.signalCode != null)) {
      for (const stream of child.stdio) stream?.destroy?.();
    }
  }

  /** Real mouse click on the `nth` visible, uncovered element matching `sel` whose text includes `text`. */
  async click(sel, text = null, { timeout = 15000, optional = false, nth = 0, button = 'left', any = false } = {}) {
    const t0 = Date.now();
    while (Date.now() - t0 < timeout) {
      const pt = await this.point(sel, text, nth, any);
      if (pt) {
        await this.page.mouse.click(pt.x, pt.y, { button });
        // 准备 with funds left asks first (剩余资金). Accept it so a test that means "start the fight" is not stuck in PREP.
        if (sel === '.readybtn') await this.confirmFundsLeft();
        return true;
      }
      await sleep(150);
    }
    if (optional) return false;
    throw new Error(`${this.label}: nothing clickable for ${sel}${text ? ` "${text}"` : ''}`);
  }

  /** A reload of a running solo match asks 「存在进行中的模拟，是否继续？」 with the official art (soloResumeDue): press 确认. No dialog is a no-op. */
  async answerResume(timeout = 3000) {
    await this.page.waitForSelector('.bcd__btn.is-ok', { timeout }).catch(() => {});
    if (!(await this.exists('.bcd__btn.is-ok'))) return false;
    await sleep(400); // the dialog's entrance
    return this.click('.bcd__btn.is-ok');
  }

  /** If the 剩余资金 confirm is up, press 准备就绪. No dialog is a no-op. */
  async confirmFundsLeft() {
    await sleep(250);
    const open = await this.page.evaluate(() => {
      const t = document.querySelector('.modal__title');
      if (t && t.textContent.includes('剩余资金')) return 'modal';
      // with the extracted art it is the official confirm dialog (ui/battleArt.js)
      return document.querySelector('.bcd .bcd__btn.is-ok') ? 'art' : null;
    });
    if (!open) return false;
    return open === 'art' ? this.click('.bcd .bcd__btn.is-ok', null, { timeout: 4000 }) : this.click('.modal__actions button', '准备就绪', { timeout: 4000 });
  }

  /** Centre of the nth visible, enabled (unless `any`), uncovered match (or null). */
  point(sel, text = null, nth = 0, any = false) {
    return this.page.evaluate((sel, text, nth, any) => {
      let n = 0;
      for (const el of document.querySelectorAll(sel)) {
        if (text && !(el.textContent || '').includes(text)) continue;
        if (!any && (el.disabled || el.getAttribute('aria-disabled') === 'true')) continue;
        el.scrollIntoView({ block: 'nearest', inline: 'nearest' }); // as a player scrolls a list to reach its row
        const r = el.getBoundingClientRect();
        if (r.width < 2 || r.height < 2) continue;
        const x = r.left + r.width / 2; const y = r.top + r.height / 2;
        if (x < 0 || y < 0 || x > innerWidth || y > innerHeight) continue;
        const top = document.elementFromPoint(x, y);
        if (top && !el.contains(top) && !top.contains(el)) continue; // covered
        if (n++ < nth) continue;
        return { x, y };
      }
      return null;
    }, sel, text, nth, any);
  }

  async exists(sel) { return !!(await this.page.$(sel)); }

  async visible(sel) {
    return this.page.evaluate((sel) => {
      const el = document.querySelector(sel);
      if (!el) return false;
      const r = el.getBoundingClientRect();
      return r.width > 1 && r.height > 1;
    }, sel);
  }

  async shot(name) {
    const file = `${this.prefix}-${name}${this.w === 1280 ? '-720' : ''}.png`;
    await this.page.screenshot({ path: path.join(OUT, file) });
    this.shots.push(file);
    return file;
  }

  /** Title → lobby with a callsign. */
  async enter(name) {
    await this.page.waitForSelector('.title-login input', { timeout: 20000 });
    await this.click('.title-login input');
    await this.page.keyboard.type(name);
    await this.click('.title-login button', '开始');
    await this.page.waitForSelector('.lobby-screen', { timeout: 20000 });
  }

  /** Press the room bar's 准备就绪 until this seat is ready. The button toggles: a fixed number of presses can end unready. */
  async readyInRoom(tries = 6) {
    const isReady = () => this.page.evaluate(() => {
      const s = globalThis.__SP__.store.get();
      return !!s.room?.seats?.find((x) => x && x.playerId === s.me.playerId)?.ready;
    });
    for (let i = 0; i < tries && !(await isReady()); i++) {
      await this.click('.room-bar__right button', '准备就绪', { optional: true, timeout: 3000 });
      await sleep(600);
    }
    if (!(await isReady())) throw new Error(`${this.label}: not ready after ${tries} presses of 准备就绪`);
  }

  // ---- field view (render engine debug hooks) -------------------------------------------------------------------

  viewKind() { return this.page.evaluate(() => globalThis.__SP_VIEW__?.kind ?? null); }
  viewStats() { return this.page.evaluate(() => { try { return globalThis.__SP_VIEW__?.raw?.stats?.() ?? null; } catch { return null; } }); }

  /** Client point to grab a prep piece (`at` = fraction of the piece rect's height, from the top, the first height to try).
   *  Waits (up to 2.5 s) until the piece is drawn and holds still: a piece bought this frame has no rect yet, and one still
   *  sliding to its tile (0.22 s) would be grabbed over a neighbouring tile — picking is by the tile under the pointer. */
  async piecePoint(uid, at = 0.72) {
    await loadingScreenGone(this.page); // it takes every press on the board while the field view still loads
    const read = () => this.page.evaluate((uid, at) => {
      const r = globalThis.__SP_VIEW__?.pieceScreenRect(uid);
      if (!r || !(r.width >= 4)) return null;
      const x = r.left + r.width / 2;
      const inView = (y) => x >= 0 && y >= 0 && x <= innerWidth && y <= innerHeight;
      // picking is by the tile under the pointer, and how far a model's rect reaches over the next tile depends on the
      // model: of the heights near `at`, the first one the renderer's own pick answers with this piece
      const d = globalThis.__SP_VIEW__?.raw?.debug;
      if (d?.pick?.pieceAt && d.app?.view) {
        const c = d.app.view.getBoundingClientRect();
        for (const f of [at, at + 0.1, at + 0.2, at - 0.1, at + 0.27, at - 0.2, at - 0.3]) {
          const y = r.top + r.height * f;
          if (f > 0 && f < 1 && inView(y) && d.pick.pieceAt(x - c.left, y - c.top)?.uid === uid) return { x, y };
        }
      }
      const y = r.top + r.height * at;
      return inView(y) ? { x, y } : null;
    }, uid, at);
    let last = null;
    for (const end = Date.now() + 2500; Date.now() < end; await sleep(80)) {
      const p = await read();
      if (p && last && Math.abs(p.x - last.x) < 1.5 && Math.abs(p.y - last.y) < 1.5) return p;
      last = p;
    }
    return last;
  }

  /** Record the view's pieceDrop events (for diagnostics) and return + clear them. */
  drops() {
    return this.page.evaluate(() => {
      const v = globalThis.__SP_VIEW__;
      if (v && !v.__e2eHooked) { v.__e2eHooked = true; globalThis.__e2eDrops = []; v.on('pieceDrop', (e) => globalThis.__e2eDrops.push(e)); v.on('pieceDragStart', (e) => globalThis.__e2eDrops.push({ start: e?.uid })); }
      const out = globalThis.__e2eDrops || [];
      globalThis.__e2eDrops = [];
      return JSON.stringify(out);
    });
  }

  /** Visible toast texts. */
  toasts() { return this.page.evaluate(() => [...document.querySelectorAll('.toast')].map((t) => t.textContent.trim()).filter(Boolean)); }

  /**
   * Client point of a board tile centre (top face). BOARD coordinates: the view's `tileScreen` maps them to where the
   * tile is drawn (the Final Assault prep shows the own board on a half of the boss field, mirrored on the right).
   */
  tilePoint(row, col) {
    return this.page.evaluate((row, col) => {
      const raw = globalThis.__SP_VIEW__?.raw;
      if (typeof raw?.tileScreen === 'function') {
        const t = raw.tileScreen(row, col);
        if (t && Number.isFinite(t.x) && Number.isFinite(t.y)) return { x: t.x, y: t.y };
      }
      const cam = raw?.debug?.cam;
      if (!cam) return null;
      const z = raw.debug.tiles.heightAt(row, col);
      const p = cam.project(col, row, z);
      const cr = raw.debug.app.view.getBoundingClientRect();
      return { x: cr.left + p.x, y: cr.top + p.y };
    }, row, col);
  }

  /** Press at `from`, move in steps to `to`, optionally screenshot mid-drag, release. */
  async drag(from, to, { steps = 14, midShot = null, retarget = null } = {}) {
    return aimedDrag(this.page, from, to, { steps, retarget, before: midShot ? () => this.shot(midShot) : null });
  }

  /** An empty legal tile for a piece (mirrors the deploy rules: melee on melee tiles, ranged anywhere) and the piece's
   *  `noDir` (a summon placed without a direction: ui/gameLogic/facing.js hasFacing). */
  freeTileFor(uid, { prefer = 'gate' } = {}) {
    return this.page.evaluate((uid, prefer) => {
      const { store, data } = globalThis.__SP__;
      const s = store.get();
      const priv = s.match.private;
      const st = data.lookup('stages', s.match.public.stageId);
      const piece = [...priv.hand, ...priv.temp, ...priv.board].find((p) => p && p.uid === uid);
      if (!piece || !st?.deployTiles?.normal) return null;
      const rec = piece.kind === 'token' ? data.lookup('tokens', piece.id) : data.lookup('chess', piece.id);
      const melee = rec?.position === 'MELEE';
      const dt = st.deployTiles.normal;
      const tiles = melee ? dt.melee : [...dt.rangedOnly, ...dt.melee];
      const used = new Set(priv.board.map((p) => `${p.row},${p.col}`));
      const free = tiles.filter(([r, c]) => !used.has(`${r},${c}`));
      if (!free.length) return null;
      if (prefer === 'gate') free.sort((a, b) => (b[1] - a[1]) || (a[0] - b[0]));
      else free.sort((a, b) => (a[1] - b[1]) || (b[0] - a[0]));
      return { row: free[0][0], col: free[0][1], noDir: rec?.noDir };
    }, uid, prefer);
  }

  handPieces(kind = null) {
    return this.page.evaluate((kind) => {
      const priv = globalThis.__SP__.store.get().match.private;
      return (priv?.hand || []).map((p, idx) => p && { uid: p.uid, id: p.id, kind: p.kind, golden: !!p.golden, idx })
        .filter((p) => p && (!kind || p.kind === kind));
    }, kind);
  }

  boardPieces() {
    return this.page.evaluate(() => (globalThis.__SP__.store.get().match.private?.board || []).map((p) => ({
      uid: p.uid, id: p.id, kind: p.kind, golden: !!p.golden, row: p.row, col: p.col, items: (p.items || []).length,
    })));
  }

  async isEditable() {
    const s = await this.st();
    return s.phase === 'PREP' && !s.ready && s.alive;
  }

  /** 3/3 确定自选编队 for this seat (the module's passDiyChoose), then its state. */
  async passDiyChoose(opts = {}) {
    const chosen = await passDiyChoose(this.page, opts);
    if (chosen) this.note(`确定自选编队: ${chosen.join(', ') || 'none'}`);
    return this.st();
  }

  // ---- direction wheel / intents (research 09 §1.2 / §5) --------------------------------------------------------

  /** Record every intent the UI sends (wraps net.request once per page; ui/gameActions.js looks it up per call). */
  hookRequests() {
    return this.page.evaluate(() => {
      const n = globalThis.__SP__.net;
      if (n.__e2eReq) return;
      const orig = n.request.bind(n);
      globalThis.__e2eReq = [];
      n.request = (t, f, o) => { globalThis.__e2eReq.push([t, JSON.parse(JSON.stringify(f || {}))]); return orig(t, f, o); };
      n.__e2eReq = true;
    });
  }

  /** Recorded intents of type `t` (all when null), oldest first. */
  requests(t = null) {
    return this.page.evaluate((t) => (globalThis.__e2eReq || []).filter((r) => !t || r[0] === t), t);
  }

  /** Geometry of the open direction wheel (`wheelGeometry`). */
  wheel() { return wheelGeometry(this.page); }

  /**
   * Choose a direction on the open wheel: press at its centre, drag towards `dir` (UP / RIGHT / DOWN / LEFT) past the
   * dead-zone, optionally screenshot while held, release. `dir` null = release in the centre (cancel).
   */
  async swipe(dir, { midShot = null, reach = 0.72, board = true } = {}) {
    await cameraSettled(this.page); // the wheel lies on the ground: its vertices move with a camera still flying
    const w = await this.wheel();
    if (!w) throw new Error(`${this.label}: no direction wheel open`);
    // `dir` is a BOARD direction: on the mirrored right half of the Final Assault prep the screen swipe is RIGHT ↔ LEFT
    const mirror = board && await this.page.evaluate(() => !!globalThis.__SP_VIEW__?.raw?.prepField?.()?.mirror);
    const sdir = mirror ? ({ RIGHT: 'LEFT', LEFT: 'RIGHT' }[dir] || dir) : dir;
    const to = w.verts[sdir] || [w.x, w.y];
    const m = this.page.mouse;
    await m.move(w.x, w.y);
    await m.down();
    const steps = 10;
    for (let i = 1; i <= steps; i++) { await m.move(w.x + ((to[0] - w.x) * reach * i) / steps + 1, w.y + ((to[1] - w.y) * reach * i) / steps + 1); await sleep(16); }
    await sleep(200);
    if (midShot) await this.shot(midShot);
    await m.up();
  }

  /**
   * The equip-replace dialog (ui/equipReplace.js) is open after an item drop: pick equipped item `nth` (0 = the older)
   * and 确认替换. Returns false when no dialog is open.
   */
  async confirmReplace(nth = 0) {
    if (!(await this.exists('.eqr .eqr__opt'))) return false;
    await this.click('.eqr__opt', null, { nth });
    await this.click('.eqr__ok');
    await this.page.waitForFunction(() => !document.querySelector('.eqr'), { timeout: 4000 }).catch(() => {});
    return true;
  }

  /** Board piece `uid` as the store has it ({ row, col, dir }) or null. */
  boardPiece(uid) {
    return this.page.evaluate((uid) => {
      const p = (globalThis.__SP__.store.get().match.private?.board || []).find((x) => x.uid === uid);
      return p ? { row: p.row, col: p.col, dir: p.dir ?? null } : null;
    }, uid);
  }
}

/** Throw when any client logged console errors, page errors, failed requests or HTTP errors. */
export function problemsOf(clients) {
  const out = [];
  for (const c of clients) for (const p of c.problems) out.push(`${c.label}: ${p}`);
  return out;
}
