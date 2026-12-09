// test/render/acfnca-fx.test.js — 冲击之械 (enemy_9027_acfnca)'s two casts with their official effects (2026-12-09,
// docs/rules/render.md 「적 프리팹 모드의 클립 — 액젓 추천자·수둔 닌자」 가상적: 기계·충격지계, 공식 클라에서 확인). Launch's
// BuffToOwner of ON_CAST_START gives it acfnca[vfx] (overrideEffectKey enemy_acfnca_move_01) until FalldownImpl's cast end —
// the sim holds it as a status naming that buff (server/sim/content/bosses.js kitArmor), which draws the effect while it
// lasts; the cast's own fx 'enemySkill' does not play it once more. FalldownImpl's cast effect
// enemy_acfnca_skill_02_start_01 (ON_CAST_START) plays as its cast starts. The render on the extracted bindings.
import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { createFxLayer } from '../../public/js/render/fxgame.js';

const MODES = new URL('../../public/assets/local/fx/enemy-modes.json', import.meta.url);
const NO_FX = !existsSync(MODES) && 'no extracted enemy effects';
const ARMOR = 'enemy_9027_acfnca';

/** A dry effect layer on the extracted bindings of 冲击之械. */
async function layer() {
  const M = JSON.parse(readFileSync(MODES, 'utf8'));
  const m = { $fx: {}, [ARMOR]: M[ARMOR] }, bundles = {};
  const s = JSON.stringify(M[ARMOR]).toLowerCase();
  for (const [n, r] of Object.entries(M.$fx)) if (s.includes(`"${n}"`)) { m.$fx[n] = r; (bundles[r[0]] ||= []).push(r[1]); }
  const files = { '/assets/local/fx/index.json': { bundles }, '/assets/local/fx/enemy-modes.json': m };
  globalThis.fetch = async (url) => (files[url] ? { ok: true, json: async () => files[url] } : { ok: false, json: async () => null });
  const seen = [];
  const L = createFxLayer({ host: null, above: null, quality: () => 'high', dry: true, trace: (p) => seen.push(p) });
  await new Promise((r) => setTimeout(r, 10));
  return { L, seen };
}

test('冲击之械 (render): acfnca[vfx] by its status, not again at Launch; FalldownImpl\'s start effect at its cast', { skip: NO_FX }, async () => {
  const fetch0 = globalThis.fetch;
  try {
    const { L, seen } = await layer();
    const view = (/** @type {number} */ id) => ({ id, x: 5, y: 4, alive: true, isEnemy: true, form: null, flags: 0, statuses: new Set(), statusFrom: new Map(),
      info: { id, side: 'enemy', defId: ARMOR, form: null } });
    const held = view(1), bare = view(2);
    held.statuses.add('boss:acfncaVfx');
    held.statusFrom.set('boss:acfncaVfx', { fx: 'buff:acfnca[vfx]' });
    const views = new Map([[1, held], [2, bare]]);
    L.onEvent(['tick'], views);
    const cast = (/** @type {number} */ id, /** @type {string} */ ability, /** @type {Record<string, number>} */ t) => {
      seen.length = 0;
      L.onEvent(['fx', 'enemySkill', 5, 4, { id, ability, n: 1, ...t }], views);
      return seen.filter((p) => Array.isArray(p.names)).flatMap((p) => p.names);
    };
    assert.deepEqual(L.enemyBuffFx(held, 'key', 'acfnca[vfx]')?.on.map((sp) => sp[1]), ['enemy_acfnca_move_01'], 'its status draws enemy_acfnca_move_01');
    assert.deepEqual(cast(1, 'Launch', { len: 0.833 }), [], 'Launch with the status on: nothing more');
    assert.deepEqual(cast(2, 'Launch', { len: 0.833 }), ['enemy_acfnca_move_01'], '(without a status naming it, the cast plays it once)');
    assert.deepEqual(cast(1, 'FalldownImpl', { spell: 1.1, len: 3 }), ['enemy_acfnca_skill_02_start_01']);
  } finally { globalThis.fetch = fetch0; }
});
