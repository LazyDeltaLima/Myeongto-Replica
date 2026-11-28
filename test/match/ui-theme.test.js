// g.theme { theme } (docs/rules/ui.md 「우르수스 단결단 테마 HUD」 다른 플레이어): the official UI theme a player's page
// wears reaches the teammates as m.public players[].theme — 规程 only, an unknown id refused, display only.

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { getData } from '../../server/data.js';
import { hasGeneratedData } from '../../server/sim/simdata.js';
import { validateC2S, wornUiTheme, UI_THEME_SEASONS } from '../../shared/protocol.js';
import { OFFICIAL_THEMES, THEME_IDS } from '../../public/js/ui/prefab/theme.js';
import { makeMatch } from './harness.js';

const quiet = { warn() {}, error() {}, info() {} };
const ACT3 = hasGeneratedData() ? getData({ log: quiet, season: 'act3autochess' }) : null;
const REAL = { skip: ACT3 ? false : 'generated data missing' };

/** players[].theme of the last m.public as the browser holds it (deltas merged) @param {any} h any: the test harness */
const themes = (h) => Object.fromEntries((h.lastBc('m.public')?.players || []).map((/** @type {{ playerId: string, theme?: string }} */ p) => [p.playerId, p.theme ?? '']));

test('g.theme: the wire takes the default look and the listed themes only, and the page and the server list the same themes', () => {
  assert.equal(validateC2S({ t: 'g.theme', theme: 'ac_n_iron', rid: 1 }), null);
  assert.equal(validateC2S({ t: 'g.theme', theme: '', rid: 1 }), null);
  for (const bad of ['ac_n_initial', 'ac_n_closure', 'AC_N_IRON', 'toString', null, 3]) {
    assert.notEqual(validateC2S({ t: 'g.theme', theme: bad, rid: 1 }), null, `g.theme ${String(bad)} is refused, not read as the default`);
  }
  assert.deepEqual(Object.keys(UI_THEME_SEASONS).sort(), Object.keys(OFFICIAL_THEMES).sort());
  assert.deepEqual(THEME_IDS, ['', ...Object.keys(UI_THEME_SEASONS)]);
  assert.equal(wornUiTheme('ac_n_iron', 'act3autochess'), 'ac_n_iron');
  assert.equal(wornUiTheme('ac_n_iron', 'act2autochess'), '', '规程 only (maintainer decision 2026-11-15)');
  assert.equal(wornUiTheme('ac_n_iron', undefined), '', 'the default season is 盟约');
});

test('real match path: a 规程 player\'s g.theme shows on m.public players[].theme for the teammates, and goes when set back', REAL, () => {
  const h = makeMatch({ mode: 'coop', humans: 2, seed: 3, data: ACT3, season: 'act3autochess' }).start();
  h.toPrep(1);
  h.flushAll();
  assert.deepEqual(themes(h), { p_0: '', p_1: '' }, 'nobody wears a theme before choosing one');
  assert.deepEqual(h.m.handle('p_0', { t: 'g.theme', theme: 'ac_n_iron' }), { ok: true });
  h.flushAll();
  assert.deepEqual(themes(h), { p_0: 'ac_n_iron', p_1: '' });
  assert.ok(h.wirePublic.at(-1).players || h.wirePublic.at(-1).delta, 'the change was broadcast');
  assert.equal(h.m.handle('p_0', { t: 'g.theme', theme: 'ac_n_closure' }).error, 'BAD_MSG', 'an unknown theme is refused');
  h.flushAll();
  assert.equal(themes(h).p_0, 'ac_n_iron', 'a refused id keeps the worn theme');
  assert.deepEqual(h.m.handle('p_0', { t: 'g.theme', theme: '' }), { ok: true });
  h.flushAll();
  assert.deepEqual(themes(h), { p_0: '', p_1: '' }, 'back to the default look: the field goes from the merged frame');
  h.invariants();
});

test('real match path: a 盟约 match keeps every seat on the default look', () => {
  const h = makeMatch({ mode: 'coop', humans: 2, seed: 3 }).start();
  h.toPrep(1);
  assert.deepEqual(h.m.handle('p_1', { t: 'g.theme', theme: 'ac_n_iron' }), { ok: true });
  h.flushAll();
  assert.deepEqual(themes(h), { p_0: '', p_1: '' });
});
