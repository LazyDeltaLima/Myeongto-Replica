// test/render/made-ahead.browser.test.js — a field view made ahead (ui/fieldHost.js prewarmField: mounted parked in the
// steps before BATTLE_CHECK) in headless Chrome: the player's pieces it is given while parked are a page's first state
// (no drop-in, no placement sound, no elite cue — nothing listens yet, and the screen's own first setPrep once it is
// shown stays quiet, as for a view mounted at that moment), they are the views the screen's prep keeps (their Spine
// models were read while parked: not on the VS screen's first frames), its first camera once shown is set at once, and
// the stage the screen sets again changes nothing (the pen keeps its figures). docs/rules/render.md 「미리 만든 필드」.
//
// Opt-in (starts Chrome): RENDER_E2E=1 node --test test/render/made-ahead.browser.test.js
// Run browser test files one at a time. Chrome path: $CHROME_PATH or the macOS default.

import { test, describe, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { launchBrowser } from '../e2e/browser.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const CHROME = process.env.CHROME_PATH || '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';
const enabled = process.env.RENDER_E2E === '1' && existsSync(CHROME) && existsSync(path.join(ROOT, 'public/assets'));
const skip = enabled ? false : 'set RENDER_E2E=1 (needs Chrome and downloaded assets)';
const RULE = 'docs/rules/render.md 「미리 만든 필드」';

describe('a field view made ahead (parked) in headless Chrome', { skip }, () => {
  let srv, browser;
  before(async () => {
    const puppeteer = (await import('puppeteer-core')).default;
    const { startServer } = await import('../../server/index.js');
    srv = await startServer({ port: 0, host: '127.0.0.1', quiet: true });
    browser = await launchBrowser(puppeteer, { executablePath: CHROME, headless: true, args: ['--no-first-run'] });
  });
  after(async () => {
    await browser?.close();
    await srv?.close();
  });

  test('its prep is a first state: quiet while parked and on the screen\'s first setPrep, its views kept, its first camera instant', async () => {
    const page = await browser.newPage();
    const problems = [];
    page.on('pageerror', (e) => problems.push(`pageerror: ${e.message}`));
    await page.setViewport({ width: 1280, height: 720 });
    // the demo page loads the game data and the assets; its own view stays on the prep scene
    await page.goto(`http://127.0.0.1:${srv.port}/dev/render-demo.html?scene=prep&panel=0`);
    await page.waitForFunction('window.__demo && (window.__demo.ready || window.__demo.error)', { timeout: 40000 });
    const out = await page.evaluate(async () => {
      const { createFieldView } = await import('/js/render/app.js');
      const { data } = await import('/js/data.js');
      const { assets } = await import('/js/assets.js');
      const host = document.createElement('div');
      host.style.cssText = 'position:fixed;left:0;top:0;width:1000px;height:650px;visibility:hidden;pointer-events:none';
      document.body.appendChild(host);
      const view = await createFieldView(host, { data, assets, settings: { quality: 'high', damageNumbers: true }, parked: true });
      const heard = [];
      view.on('pieceDeploy', (e) => heard.push(['deploy', e.uid]));
      view.on('eliteGained', (e) => heard.push(['elite', e.uid]));
      const stage = data.lookup('stages', 'act2autochess_m01');
      view.setStage(stage);
      const chess = data.list('chess').filter((c) => c.visible && !c.isGolden && c.tier <= 3);
      const tiles = stage.deployTiles.normal.melee;
      let uid = 100;
      const P = (c) => ({ uid: uid++, kind: 'chess', id: c.chessId, golden: false, tier: c.tier, items: [] });
      const nextEnemies = [{ enemyKey: 'enemy_1007_slime', count: 2, gate: 'lower', t: 3, fly: false, elite: false, source: 'wave' }];
      const s1 = { hand: [P(chess[0]), P(chess[1]), null, null, null, null, null, null, null, null], temp: [], board: [{ ...P(chess[2]), row: tiles[0][0], col: tiles[0][1] }], nextEnemies };
      view.setPrep(s1, { editable: false });
      // a piece bought / granted in the steps before: still the first state (parked)
      const s2 = { ...s1, hand: s1.hand.map((p, i) => (i === 2 ? P(chess[3]) : p)) };
      view.setPrep(s2, { editable: false });
      const busy = () => [...view.debug.views.values(), ...view.debug.penViews.values()].some((v) => v._spineBusy);
      const t0 = performance.now();
      while (busy() && performance.now() - t0 < 20000) await new Promise((r) => setTimeout(r, 100));
      const loaded = !busy();
      const kept = new Map(view.debug.views);
      const pen = [...view.debug.penViews.values()];
      const quietParked = heard.length;
      view.park(false);
      // the screen's first camera once shown: set at once (a flight would leave the camera where it was)
      const camBefore = JSON.stringify(view.debug.cam.params());
      view.setCamera('pen', { side: 'L' });
      const firstCamInstant = JSON.stringify(view.debug.cam.params()) !== camBefore;
      view.setStage(stage); // the screen sets the same record again
      const penKept = pen.length > 0 && [...view.debug.penViews.values()].every((v, i) => v === pen[i]);
      // the screen's own first state: one more piece than the parked prep, still no sound
      const s3 = { ...s2, hand: s2.hand.map((p, i) => (i === 3 ? P(chess[4]) : p)) };
      view.setPrep(s3, { editable: true });
      const quietFirst = heard.length;
      const reused = [...kept].every(([k, v]) => view.debug.views.get(k) === v);
      // the next state is a change on screen: its new piece drops in with its sound
      const s4 = { ...s3, hand: s3.hand.map((p, i) => (i === 4 ? P(chess[5]) : p)) };
      view.setPrep(s4, { editable: true });
      const after = heard.slice();
      // the next camera flies (camera kept this instant)
      const camMid = JSON.stringify(view.debug.cam.params());
      view.setCamera('prep', { rect: { r0: 7, r1: 12, c0: 0, c1: 10 }, side: 'L' });
      const secondCamFlies = JSON.stringify(view.debug.cam.params()) === camMid;
      const newUid = s4.hand[4].uid;
      view.destroy();
      host.remove();
      return { loaded, kept: kept.size, quietParked, quietFirst, reused, after, newUid, firstCamInstant, secondCamFlies, penKept };
    });
    await page.close();
    assert.deepEqual(problems, []);
    assert.ok(out.loaded && out.kept >= 4, `the parked prep built its pieces and loaded their models (${out.kept} views)`);
    assert.equal(out.quietParked, 0, `a parked view's prep sounds nothing and drops nothing in (${RULE}: render/app.js quietPrep)`);
    assert.equal(out.quietFirst, 0, `the screen's first setPrep once shown is the page's first state too (${RULE})`);
    assert.ok(out.reused, `the screen's prep keeps the views made while parked — no Spine model is read again (${RULE})`);
    assert.deepEqual(out.after, [['deploy', out.newUid]], `after that a new piece drops in with its sound (${RULE})`);
    assert.ok(out.firstCamInstant, `the first camera once shown is set at once, as a just mounted view's (${RULE}: firstShownCam)`);
    assert.ok(out.secondCamFlies, 'the next one flies');
    assert.ok(out.penKept, `the same stage set again keeps the pen's figures (${RULE}: view.setStage)`);
  });
});
