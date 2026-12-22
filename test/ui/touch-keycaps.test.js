// Key caps are hidden on touch screens by one rule of css/devices.css (docs/rules/ui.md 「휴대폰 화면 조정」). A cap drawn by
// a UI module that the rule does not name would show on phones again.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';

const ui = new URL('../../public/js/ui/', import.meta.url);
const css = readFileSync(new URL('../../public/css/devices.css', import.meta.url), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '');

test('every in-match key cap is hidden on touch screens', () => {
  const rule = /@media \(pointer: coarse\), \(hover: none\) \{\s*([^{}]*\.readybtn__key[^{}]*)\{ display: none; \}/.exec(css);
  assert.ok(rule, 'css/devices.css hides the key caps on touch screens');
  const hidden = rule[1].split(',').map((s) => s.trim());
  const caps = [];
  for (const file of readdirSync(ui, { recursive: true })) {
    // 设置 → 快捷键 is the list of the keys itself, not a cap on a control
    if (!String(file).endsWith('.js') || file === 'settings.js') continue;
    const src = readFileSync(new URL(String(file), ui), 'utf8');
    for (const m of src.matchAll(/<kbd(?: class="([\w-]+)")?|class="(ufa__key)"/g)) {
      // the two classless caps are the shop's 冻结 / 刷新 (.toolbtn)
      const cls = m[1] || m[2];
      caps.push(`${file}: ${cls ? `.${cls}` : file === 'shopBar.js' ? '.toolbtn kbd' : 'a <kbd> without a class'}`);
    }
  }
  assert.ok(caps.length >= 6, `the sweep found the caps (${caps.length})`);
  const shown = caps.filter((c) => !hidden.includes(c.slice(c.indexOf(': ') + 2)));
  assert.deepEqual(shown, [], 'name the cap in the touch rule of css/devices.css (docs/rules/ui.md 「휴대폰 화면 조정」)');
});
