// The match HUD under the 规程 VS screen (screens/game.js useUnderCover, docs/rules/ui.md 「협의 가동 VS 화면」 「끊김 없이
// 열기」): the match screen mounts at the first BATTLE_CHECK beneath the VS screen, which draws every frame in JS, so its
// HUD (top bar, the other panels, the corner buttons) joins part by part a few frames later — never in the VS screen's
// own first frame, always before the VS screen leaves; a match screen mounted without it draws its HUD at once. The VS
// screen itself is built in the commit that mounts it (ui/battleReady.js), so its layout is the frame's, not the effects'.
//   SP_E2E=1 CHROME_PATH=/path/to/chrome node --test test/ui/hud-under-vs.e2e.test.js
// The VS screen needs the official films (npm run setup): without them the case skips.
import { test, describe, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import { launchBrowser, preparePage } from '../e2e/browser.mjs';

const CHROME = process.env.CHROME_PATH || '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';
const ENABLED = process.env.SP_E2E === '1' && existsSync(CHROME);
const PARTS = { top: '.gm__hud .gtop', panels: '.gm__hud .gm__bonds', corner: '.gm__corner .gm__more' };

/** In the page, before its scripts: when each HUD part, the match screen and the VS screen first show, and the VS screen's leave. */
function watch(parts) {
  const g = /** @type {any} */ (globalThis);
  g.__HUD = { at: {}, atScreen: null, atVs: null, vsLeft: null };
  const present = () => Object.fromEntries(Object.entries(parts).map(([k, s]) => [k, !!document.querySelector(s)]));
  new MutationObserver(() => {
    const H = g.__HUD, now = performance.now();
    if (!H.atScreen && document.querySelector('.screen.gm')) H.atScreen = { t: now, parts: present() };
    const vs = document.querySelector('[data-testid=battle-ready]');
    if (!H.atVs && vs) H.atVs = { t: now, parts: present(), built: vs.childElementCount > 0 };
    if (H.atVs && !H.vsLeft && (!vs || vs.classList.contains('is-leaving'))) H.vsLeft = now;
    for (const [k, s] of Object.entries(parts)) if (!(k in H.at) && document.querySelector(s)) H.at[k] = now;
  }).observe(document, { childList: true, subtree: true, attributes: true, attributeFilter: ['class'] });
}

describe('the match HUD under the VS screen (screens/game.js useUnderCover)', { skip: !ENABLED && 'set SP_E2E=1 and CHROME_PATH to run' }, () => {
  let srv, browser;
  before(async () => {
    const { startServer } = await import('../../server/index.js');
    const puppeteer = (await import('puppeteer-core')).default;
    srv = await startServer({ port: 0, host: '127.0.0.1', quiet: true });
    browser = await launchBrowser(puppeteer, { executablePath: CHROME, headless: true, args: ['--no-sandbox', '--no-proxy-server'] });
  });
  after(async () => { await browser?.close(); await srv?.close(); });

  const open = async (query) => {
    const page = await preparePage(await browser.newPage());
    const errors = [];
    page.on('pageerror', (e) => errors.push(e.message));
    await page.setViewport({ width: 1920, height: 1080 });
    await page.evaluateOnNewDocument(watch, PARTS);
    await page.goto(`${srv.url}/dev/game-mock.html?shot=1&render=fallback&season=act3autochess&${query}`, { waitUntil: 'domcontentloaded' });
    await page.waitForFunction(() => !!globalThis.__MOCK__, { timeout: 30000 });
    return { page, errors };
  };

  test('mounted under the VS screen: no HUD part in its first frame, every part before it leaves', async (t) => {
    const { page, errors } = await open('phase=INFO_CHECK');
    try {
      await new Promise((r) => setTimeout(r, 5000)); // the briefing: the VS screen's films and the field are made ahead
      await page.evaluate(() => globalThis.__MOCK__.setPhase('BATTLE_CHECK', 'vs4'));
      const shown = await page.waitForSelector('[data-testid=battle-ready]', { timeout: 8000 }).then(() => true, () => false);
      if (!shown) { t.skip('no VS screen here (the official films are not downloaded)'); return; }
      await new Promise((r) => setTimeout(r, 1200));
      await page.evaluate(() => globalThis.__MOCK__.setPhase('PREP', '')); // BATTLE_CHECK ends: the VS screen leaves at BOOT_MIN_MS
      await page.waitForFunction(() => globalThis.__HUD.vsLeft != null, { timeout: 8000 });
      const H = await page.evaluate(() => globalThis.__HUD);
      assert.ok(H.atScreen && H.atVs, `the match screen and the VS screen mounted (${JSON.stringify(H)})`);
      assert.deepEqual(H.atVs.parts, { top: false, panels: false, corner: false },
        'the HUD is left out of the VS screen\'s mount — its first render there makes one long frame (docs/rules/ui.md 「협의 가동 VS 화면」 「끊김 없이 열기」)');
      assert.ok(H.atVs.built, 'the VS screen is built in the commit that mounts it (ui/battleReady.js useLayoutEffect): built after its first paint, its layout lands in the effects with the field\'s resize, in one long frame');
      for (const k of Object.keys(PARTS)) {
        assert.ok(H.at[k] != null && H.at[k] < H.vsLeft,
          `the HUD's ${k} is drawn under the VS screen, before it leaves (${Math.round((H.at[k] ?? NaN) - H.atVs.t)} ms after it, leaving at ${Math.round(H.vsLeft - H.atVs.t)} ms)`);
      }
      assert.deepEqual(errors, []);
    } finally { await page.close(); }
  });

  test('mounted without the VS screen: the whole HUD in the first render', async () => {
    const { page, errors } = await open('phase=PREP');
    try {
      await page.waitForSelector(PARTS.corner, { timeout: 15000 });
      const H = await page.evaluate(() => globalThis.__HUD);
      assert.deepEqual(H.atScreen?.parts, { top: true, panels: true, corner: true }, `the HUD comes with the match screen (${JSON.stringify(H)})`);
      assert.deepEqual(errors, []);
    } finally { await page.close(); }
  });
});
