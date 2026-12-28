// Issue #142: the real match HUD in the mock harness, using the DOM field so optional art / WebGL is not required.
// SP_E2E=1 CHROME_PATH=/path/to/chrome node --test test/ui/bond-collapse.e2e.test.js
import { test, describe, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, mkdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { launchBrowser } from '../e2e/browser.mjs';
import { ENEMY_CARDS } from '../../shared/ascensionCards.js';

const CHROME = process.env.CHROME_PATH || '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';
const ENABLED = process.env.SP_E2E === '1' && existsSync(CHROME);
const OUT = fileURLToPath(new URL('../e2e/out/', import.meta.url));

describe('collapsible bond strip (issue #142)', { skip: !ENABLED && 'set SP_E2E=1 and CHROME_PATH to run' }, () => {
  let srv, browser;
  before(async () => {
    const { startServer } = await import('../../server/index.js');
    const puppeteer = (await import('puppeteer-core')).default;
    srv = await startServer({ port: 0, host: '127.0.0.1', quiet: true });
    browser = await launchBrowser(puppeteer, { executablePath: CHROME, headless: true, args: ['--no-sandbox', '--no-proxy-server'] });
    mkdirSync(OUT, { recursive: true });
  });
  after(async () => { await browser?.close(); await srv?.close(); });

  for (const [width, height, touch] of [[1920, 1080, false], [740, 360, true]]) {
    test(`collapse releases field input and keeps current bonds at ${width}×${height}`, async () => {
      const page = await browser.newPage();
      const errors = [];
      page.on('pageerror', (e) => errors.push(e.message));
      const activate = (selector) => touch ? page.tap(selector) : page.click(selector);
      const expanded = () => page.$eval('.bonds-toggle', (el) => el.getAttribute('aria-expanded'));
      try {
        await page.setViewport({ width, height, isMobile: touch, hasTouch: touch });
        await page.goto(`${srv.url}/dev/game-mock.html?shot=1&render=fallback&phase=PREP`, { waitUntil: 'domcontentloaded' });
        await page.waitForSelector('.ff-piece');
        await page.waitForSelector('.bslot .bond');
        assert.equal(await expanded(), 'true');
        const toggle = await page.$eval('.bonds-toggle', (el) => {
          const r = el.getBoundingClientRect();
          return { width: r.width, height: r.height, controls: el.getAttribute('aria-controls') };
        });
        // with the official art the tab's hit box is its picture (docs/rules/ui.md 「맹약 줄 접기 탭」), at least 24 px wide
        const artTab = await page.$('.gm.has-hud-art.has-hud-fold');
        assert.ok(artTab ? toggle.width >= 24 && toggle.height >= 10 : toggle.width >= 44 && toggle.height >= 44, `visible touch target ${toggle.width}×${toggle.height}`);
        assert.equal(toggle.controls, 'match-bond-strip');
        const covered = await page.$eval('.bslot .bond', (el) => {
          const r = el.getBoundingClientRect();
          return { x: r.x + r.width / 2, y: r.y + r.height / 2 };
        });
        await activate('.bslot .bond');
        await page.waitForSelector('.bpop');
        // the popup can lie over the official art's tab, so this one goes to the button itself (a keyboard reaches it too)
        await page.$eval('.bonds-toggle', (el) => el.click());
        await page.waitForSelector('#match-bond-strip', { hidden: true });
        assert.equal(await expanded(), 'false');
        assert.equal(await page.$('.bpop'), null, 'collapsing closes the strip popup');
        assert.equal(await page.$eval('.bonds-toggle', (el) => el.getAttribute('aria-label')), '展开盟约');
        assert.ok(await page.evaluate(({ x, y }) => !!document.elementFromPoint(x, y)?.closest('.gm__field'), covered),
          'the former bond position now hits the field');
        await page.evaluate(() => {
          globalThis.__fieldPresses = 0;
          document.querySelector('.gm__field').addEventListener('pointerdown', () => globalThis.__fieldPresses++);
        });
        if (touch) await page.touchscreen.tap(covered.x, covered.y);
        else await page.mouse.click(covered.x, covered.y);
        assert.equal(await page.evaluate(() => globalThis.__fieldPresses), 1, 'pointer input reaches the field');
        await page.screenshot({ path: `${OUT}/bonds-collapsed-${width}.png` });

        // Hidden content must keep following state changes, including the empty-bonds state.
        await page.evaluate(() => globalThis.__MOCK__.mutate((s) => { s.priv.board = []; s.priv.hand.fill(null); }));
        await activate('.bonds-toggle');
        await page.waitForSelector('.bstrip--empty', { visible: true });
        assert.equal(await expanded(), 'true');
        await page.focus('.bonds-toggle');
        await page.keyboard.press('Space');
        await page.waitForSelector('#match-bond-strip', { hidden: true });
        assert.equal(await page.evaluate(() => globalThis.__MOCK__.S().priv.ready), false, 'Space on the toggle does not ready the player');
        assert.equal(await page.$('.modal'), null, 'Space does not open the funds confirmation');
        await page.keyboard.press('Enter');
        await page.waitForSelector('.bstrip--empty', { visible: true });

        await activate('.bonds-toggle');
        await activate('.team__row:not(.is-self) .team__btn');
        if (await page.$('.team__ob')) await activate('.team__ob');
        await page.waitForSelector('.gm__watching');
        // .gm__watching shows at the tap; the mock answers the row's g.watch 40–100 ms later (game-mock.js mockRequest)
        // with the teammate's read-only board. Wait for that answer: a phase change before it lets the mock apply the
        // scouting request to the battle (like a server-run server; the default client-side combat refuses it), and the
        // strip then rightly shows that teammate's bonds — none in the mock — instead of mine.
        await page.waitForFunction(() => globalThis.__MOCK__.store.get().match.field?.prep === true);
        assert.equal(await expanded(), 'false', 'watching a teammate preserves the collapse choice');
        await activate('.bonds-toggle');
        await page.waitForSelector('.bstrip__owner', { visible: true });
        assert.ok(await page.$eval('.bstrip', (el) => el.getAttribute('data-owner')), 'expanded bonds belong to the watched teammate');
        await activate('.bonds-toggle');
        await page.evaluate(() => globalThis.__MOCK__.setPhase('COMBAT'));
        await page.waitForSelector('.gm--combat');
        assert.equal(await expanded(), 'false', 'phase changes preserve the collapse choice');
        await activate('.bonds-toggle');
        await page.waitForSelector('.bslot .bond', { visible: true });
        assert.equal(await expanded(), 'true');
        assert.equal(await page.$eval('.bstrip', (el) => el.getAttribute('data-owner')), null, 'my own battle shows my own bonds again');
        await page.screenshot({ path: `${OUT}/bonds-expanded-${width}.png` });
        assert.deepEqual(errors, []);
      } finally { await page.close(); }
    });

    test(`a choice screen folded away gives the bond strip and the effects back at ${width}×${height}`, async () => {
      const page = await browser.newPage();
      const errors = [];
      page.on('pageerror', (e) => errors.push(e.message));
      const shown = (want) => page.waitForFunction((v) => ['.gm__bonds', '.gm__effects'].every((s) => getComputedStyle(document.querySelector(s)).opacity === v), { timeout: 5000 }, want)
        .catch(() => assert.fail(`the bond strip and the effects should have opacity ${want}: .has-sp hides them and belongs to an unfolded choice only (screens/game.js choiceOpen; docs/rules/ui.md 「임기응변 창 접기·펼치기」)`));
      // the 临界 pick (a personal choice) and the 机变 draft share the screen
      const cards = ENEMY_CARDS.filter((c) => c.pick === 1).slice(0, 3).map((c) => c.id);
      try {
        await page.setViewport({ width, height, isMobile: touch, hasTouch: touch });
        for (const state of [`phase=ASCENSION_PICK&asc=${cards.join(',')}`, 'phase=SP_DRAFT']) {
          await page.goto(`${srv.url}/dev/game-mock.html?shot=1&render=fallback&${state}`, { waitUntil: 'domcontentloaded' });
          await page.waitForSelector('.spov');
          await page.waitForSelector('.bslot .bond');
          await shown('0');
          await page.$eval('.spov__collapse', (el) => el.click());
          await page.waitForSelector('.spov-pill');
          await shown('1');
          await page.screenshot({ path: `${OUT}/bonds-choice-folded-${state.startsWith('phase=PREP') ? 'pick' : 'draft'}-${width}.png` });
          await (touch ? page.tap : page.click).call(page, '.bslot .bond');
          await page.waitForSelector('.bpop');
          await page.$eval('.spov-pill', (el) => el.click());
          await page.waitForSelector('.spov');
          await shown('0');
        }
        assert.deepEqual(errors, []);
      } finally { await page.close(); }
    });
  }
});
