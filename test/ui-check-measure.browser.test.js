// tools/ui-check measure, the page half (`collect`) in a browser: a panel drawn with CSS `scale` that clips its children
// (the 소통 panel, `.ewheel__panel { scale: 1.3 }`) must give its cells' touch areas whole, not cut by the panel's
// unscaled client box. Opt-in: SP_E2E=1 CHROME_PATH=/path/to/chrome node --test test/ui-check-measure.browser.test.js
import { test, describe, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import { launchBrowser } from './e2e/browser.mjs';
import { resolveMeasure, pagePlan, collect } from '../tools/ui-check/measure.mjs';

const CHROME = process.env.CHROME_PATH || '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';
const ENABLED = process.env.SP_E2E === '1' && existsSync(CHROME);

// a 120×120 clipping panel drawn 1.3× (156 px on the screen); its last cell is 34×34 against the right / bottom edge
// (44.2×44.2 on the screen) — the unscaled client box would end at 120 px and cut it to 8 px
const PAGE = `<!doctype html><meta name="viewport" content="width=600"><style>
  html { --tap-min: 44px } body { margin: 0 }
  .panel { position: absolute; left: 20px; top: 20px; width: 120px; height: 120px; overflow: hidden; scale: 1.3; transform-origin: 0 0 }
  .panel button { position: absolute; width: 34px; height: 34px; padding: 0; border: 0 }
</style><div class="panel"><button style="left:0;top:0">a</button><button style="left:86px;top:0">b</button>
<button style="left:0;top:86px">c</button><button style="left:86px;top:86px">d</button></div>`;

describe('ui-check measure collect: scaled clipping panel', { skip: !ENABLED && 'set SP_E2E=1 and CHROME_PATH to run' }, () => {
  let browser;
  before(async () => {
    const puppeteer = (await import('puppeteer-core')).default;
    browser = await launchBrowser(puppeteer, { executablePath: CHROME, headless: true, args: ['--no-sandbox', '--no-proxy-server'] });
  });
  after(async () => { await browser?.close(); });

  test('every cell of a 1.3x panel measures whole (44.2×44.2), none cut by the unscaled clip box', async () => {
    const ms = resolveMeasure({ ours: { url: '/x.html' }, measure: { roots: ['.panel'], views: [{ name: 'p', touch: true }], tap: { min: 4 } } }, '/s');
    const page = await browser.newPage();
    try {
      await page.setViewport({ width: 600, height: 400, isMobile: true, hasTouch: true });
      await page.setContent(PAGE);
      const raw = await page.evaluate(collect, pagePlan(ms));
      assert.equal(raw.tap.targets.length, 4);
      for (const t of raw.tap.targets) assert.deepEqual([t.area.w, t.area.h], [44.2, 44.2], `${t.label} area ${JSON.stringify(t.area)}`);
    } finally { await page.close(); }
  });
});
