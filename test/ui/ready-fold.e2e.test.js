// Browser check of the shop bar's fold on 准备就绪 (GitHub #138; opt-in, ~10 s) on the in-match mock harness:
//   SP_E2E=1 CHROME_PATH=… node --test test/ui/ready-fold.e2e.test.js
//
// In prep, 准备就绪 shuts the shop: the bar folds to its locked panel, and neither a press on it, the shop key nor the reward
// pill unfolds it — a press only says 当前无法使用调度中心. 取消准备 opens it again as the player had it: unfolded, or folded when
// they had folded it. The same before the prep's main step (回合开始, 机变阶段). The condition itself (gameLogic shopShut) is
// unit-tested in test/ui/ready-fold.test.js.

import { test, describe, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import { launchBrowser } from '../e2e/browser.mjs';

const CHROME = process.env.CHROME_PATH || '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';
const ENABLED = process.env.SP_E2E === '1' && existsSync(CHROME);
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

describe('准备就绪 shuts the shop', { skip: !ENABLED && 'set SP_E2E=1 (and have Chrome) to run' }, () => {
  let srv;
  let browser;
  let base;
  before(async () => {
    const { startServer } = await import('../../server/index.js');
    const puppeteer = (await import('puppeteer-core')).default;
    srv = await startServer({ port: 0, host: '127.0.0.1', quiet: true });
    base = `http://127.0.0.1:${srv.port}`;
    browser = await launchBrowser(puppeteer, { executablePath: CHROME, headless: true, args: ['--no-sandbox', '--force-device-scale-factor=1'] });
  });
  after(async () => {
    await browser?.close();
    await srv?.close();
  });

  const state = (page) => page.evaluate(() => ({
    folded: !!document.querySelector('.shopbar-tab'),
    shut: document.querySelector('.shopbar-tab')?.classList.contains('is-shut') ?? false,
    cls: document.querySelector('.gm')?.classList.contains('is-collapsed') ?? null,
    ready: document.querySelector('.readybtn')?.getAttribute('aria-pressed') === 'true',
    label: document.querySelector('.readybtn__label')?.textContent ?? null,
  }));
  const press = (page, sel) => page.evaluate((s) => document.querySelector(s)?.click(), sel);
  /** 准备就绪 with funds left asks first (gameLogic readyFundsPrompt; with the extracted art the official dialog): answer it; 取消准备 asks nothing. */
  const ready = async (page) => {
    await press(page, '.readybtn');
    await sleep(250);
    await page.evaluate(() => (document.querySelector('.bcd .bcd__btn.is-ok') || [...document.querySelectorAll('.modal button')].find((b) => /准备就绪/.test(b.textContent)))?.click());
  };

  test('ready locks the folded shop until it is cancelled; the player\'s own fold outlives it', async () => {
    const page = await browser.newPage();
    await page.setViewport({ width: 1600, height: 900 });
    const problems = [];
    page.on('console', (m) => { if (m.type() === 'error') problems.push(`console: ${m.text()}`); });
    page.on('pageerror', (e) => problems.push(`pageerror: ${e.message}`));
    await page.goto(`${base}/dev/game-mock.html?phase=PREP&render=fallback`, { waitUntil: 'networkidle0', timeout: 60000 });
    await page.waitForSelector('.readybtn', { timeout: 15000 });
    await sleep(500);

    let s = await state(page);
    assert.deepEqual([s.folded, s.cls, s.ready], [false, false, false], 'the shop starts open');
    await ready(page);
    await page.waitForSelector('.shopbar-tab', { timeout: 5000 });
    s = await state(page);
    assert.deepEqual([s.folded, s.cls, s.ready, s.label], [true, true, true, '取消准备'], '准备就绪 folded the shop bar');

    assert.equal(s.shut, true, 'and locked it');

    // a press on the locked panel and the shop key only say so
    const toasts = () => page.evaluate(() => [...document.querySelectorAll('body *')].filter((e) => !e.children.length && e.textContent === '当前无法使用调度中心').length);
    assert.equal(await toasts(), 0);
    await press(page, '.shopbar-tab__btn');
    await sleep(300);
    s = await state(page);
    assert.deepEqual([s.folded, s.shut, s.ready], [true, true, true], 'a press does not unfold it');
    assert.equal(await toasts(), 1, 'it says why');
    const key = await page.evaluate(() => import('/js/ui/settings.js').then((m) => m.hotkeyLabelOf('shop')));
    await page.keyboard.press(key.length === 1 ? key.toLowerCase() : key);
    await sleep(300);
    s = await state(page);
    assert.deepEqual([s.folded, s.shut, s.ready], [true, true, true], `nor does the shop key (${key})`);

    await ready(page);                                        // 取消准备: the shop opens as it was
    await sleep(400);
    s = await state(page);
    assert.deepEqual([s.folded, s.shut, s.ready], [false, false, false], 'cancelling unfolds it');

    // folded by hand before the press: the locked panel, then the folded shop again — which unfolds
    await press(page, '.funds__collapse');
    await page.waitForSelector('.shopbar-tab', { timeout: 5000 });
    s = await state(page);
    assert.equal(s.shut, false, 'a fold made by hand is not locked');
    await ready(page);
    await sleep(400);
    s = await state(page);
    assert.deepEqual([s.folded, s.shut, s.ready], [true, true, true]);
    await ready(page);
    await sleep(400);
    s = await state(page);
    assert.deepEqual([s.folded, s.shut, s.ready], [true, false, false], 'still folded by hand, no longer locked');
    await press(page, '.shopbar-tab__btn');
    await sleep(300);
    s = await state(page);
    assert.deepEqual([s.folded, s.shut], [false, false]);
    assert.deepEqual(problems, []);
    await page.close();
  });

  test('the shop is locked before the prep\'s main step', async () => {
    const page = await browser.newPage();
    await page.setViewport({ width: 1600, height: 900 });
    for (const phase of ['ROUND_START', 'SP_DRAFT']) {
      await page.goto(`${base}/dev/game-mock.html?phase=${phase}&render=fallback`, { waitUntil: 'networkidle0', timeout: 60000 });
      await page.waitForSelector('.shopbar-tab', { timeout: 15000 });
      const s = await state(page);
      assert.deepEqual([s.folded, s.shut], [true, true], phase);
    }
    await page.close();
  });
});
