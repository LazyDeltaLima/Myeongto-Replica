// The worn UI theme is checked again each time the settings' 主题 tab opens, not only when the page loaded (upstream
// f2fea2d80, docs/rules/ui.md 「우르수스 단결단 테마 HUD」 고르기): the tab reads data/local-assets.json again past the
// cache, a worn official theme whose group the server no longer serves falls back to the default look with the broken
// notice, a press on a theme not served is refused with that notice, and a valid press clears it. A failed re-read keeps
// what is in effect.

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { canWearTheme, recheckTheme, themeServed } from '../../public/js/ui/prefab/theme.js';
import { rereadGroups } from '../../public/js/ui/themePicker.js';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const read = (rel) => readFileSync(path.join(ROOT, rel), 'utf8');

const SERVED = { 'themes/ac_n_iron': { 'prefabs.json': { path: '/assets/local/themes/ac_n_iron/prefabs.json' } } };

test('recheckTheme: a worn theme the re-read manifest no longer serves falls back to the default and is broken', () => {
  assert.deepEqual(recheckTheme('ac_n_iron', SERVED), { uiTheme: 'ac_n_iron', broken: false }, 'still served: kept');
  assert.deepEqual(recheckTheme('ac_n_iron', {}), { uiTheme: '', broken: true }, 'the empty manifest of a server without the extract');
  assert.deepEqual(recheckTheme('ac_n_iron', { 'themes/ac_n_iron': {} }), { uiTheme: '', broken: true }, 'a group without its prefabs.json');
  assert.deepEqual(recheckTheme('ac_n_iron', { 'themes/ac_n_iron': { 'prefabs.json': { path: 'http://x/p.json' } } }), { uiTheme: '', broken: true },
    'an entry that is no local-asset path is not served');
  assert.deepEqual(recheckTheme('ac_n_iron', null), { uiTheme: 'ac_n_iron', broken: false }, 'a failed re-read keeps what is in effect');
  assert.deepEqual(recheckTheme('', {}), { uiTheme: '', broken: false }, 'the default look is never broken');
});

test('canWearTheme: the default always, an official theme only while served, anything before the manifest is known', () => {
  assert.equal(canWearTheme('', {}), true);
  assert.equal(canWearTheme('ac_n_iron', SERVED), true);
  assert.equal(canWearTheme('ac_n_iron', {}), false);
  assert.equal(canWearTheme('ac_n_iron', null), true, 'not read yet: the press wears it, the next opening re-checks');
  assert.equal(themeServed('ac_s_closur', { 'themes/ac_s_closur': { 'prefabs.json': { path: '/assets/x.json' } } }), false, 'a theme this server does not draw');
});

test('rereadGroups asks the server again past the cache and answers null on a failure', async () => {
  const calls = [];
  const ok = async (url, opts) => { calls.push([url, opts]); return { ok: true, json: async () => ({ version: 1, groups: SERVED }) }; };
  assert.deepEqual(await rereadGroups(ok), SERVED);
  assert.deepEqual(calls, [['/data/local-assets.json', { cache: 'no-cache' }]]);
  assert.deepEqual(await rereadGroups(async () => ({ ok: true, json: async () => ({ version: 1 }) })), {}, 'a manifest without groups serves nothing');
  assert.equal(await rereadGroups(async () => ({ ok: false, status: 503 })), null);
  assert.equal(await rereadGroups(async () => { throw new Error('offline'); }), null);
  assert.equal(await rereadGroups(async () => ({ ok: true, json: async () => { throw new SyntaxError('bad'); } })), null);
});

test('the 主题 tab re-checks on every mount, shows the broken notice, and a valid press clears it', () => {
  const js = read('public/js/ui/themePicker.js');
  const section = js.slice(js.indexOf('export function ThemeSection'));
  assert.match(section, /useEffect\(\(\) => \{\s*let live = true;\s*rereadGroups\(\)\.then\(/, 'the tab re-reads the manifest when it mounts');
  assert.match(section, /const r = recheckTheme\(current\.current, groups\);\s*if \(r\.broken\) \{ onWear\(r\.uiTheme\); setBroken\(true\); \}/,
    'a worn theme no longer served is taken off with the notice');
  assert.match(section, /if \(!canWearTheme\(setting, groups\)\) \{ setBroken\(true\); return; \}\s*onWear\(setting\);\s*setBroken\(false\);/,
    'a press on a theme not served is refused; a valid one clears the notice');
  assert.match(section, /broken \? html`<p class="set-keys__note is-warn" role="status" data-testid="theme-broken">\$\{t\('这个主题已损坏，已回到卫戍协议终端。'\)\}/,
    'the notice is the settings\' warning line');
  assert.match(read('public/js/ui/settings.js'), /tab === 'theme' \? html`<\$\{SetPanel\} id="theme">\s*<\$\{ThemeSection\}/,
    'the tab mounts ThemeSection only while it is shown, so each opening re-checks');
});
