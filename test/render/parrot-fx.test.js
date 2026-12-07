// test/render/parrot-fx.test.js — 吉兆飞鳞 (enemy_10045_parrot) landing, floating again and sprinting with its official effects
// (2026-12-07, docs/rules/render.md 「적 프리팹 모드의 클립 — 액젓 추천자·수둔 닌자」 길조의 비린 `Stun`, 공식 클라에서 확인).
// Its talent Talents/StateController holds parrot_fly (template parrot_a[fly]): ON_BUFF_DISABLE (a stun grounds it) creates
// enemy_parrot_land on it, ON_BUFF_ENABLE (it floats again) enemy_parrot_takeoff — the sim names both moments on its 'phase'
// ({ buff, on }), the render plays the extracted binding's `buffDisable` / `buffEnable`. Its first hit's sprint is
// parrot_m0_t[speed_up_core] (overrideEffectKey enemy_parrot_move_1): the sim's status names that buff (`fxTag`). A real
// battle (the kit); the render on the extracted bindings.
import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { createFxLayer } from '../../public/js/render/fxgame.js';
import { makeBattle } from '../helpers/battleHarness.js';
import * as enemiesMod from '../../server/sim/content/enemies.js';
import * as bossesMod from '../../server/sim/content/bosses.js';

const MODES = new URL('../../public/assets/local/fx/enemy-modes.json', import.meta.url);
const NO_FX = !existsSync(MODES) && 'no extracted enemy effects';
const PARROT = 'enemy_10045_parrot';

/** 吉兆飞鳞 hit once, then stunned 0.5 s: grounded for its mode's stun, then floating again. */
function run() {
  const h = makeBattle({ content: 'generic', extraContent: [enemiesMod, bossesMod], seed: 7, autoFinish: false, timeLimit: 600, units: [] });
  h.step();
  const e = h.spawn(PARROT, { pos: [9, 5], routeIndex: 0, mods: { speedMul: 0 } });
  const from = h.events.length;
  h.step();
  h.b.dealDamage(null, e, { amount: 1, type: 'true' });
  h.step();
  h.b.applyStatus(e, 'stun', { duration: 0.5, source: null });
  for (let i = 0; i < 12 * 30; i++) h.step();
  return { h, e, ev: h.events.slice(from) };
}
const phases = (ev, id) => ev.filter((x) => x[0] === 'fx' && x[1] === 'phase' && x[4]?.id === id);

test('吉兆飞鳞 (sim): its landing and floating again name parrot_fly\'s disable / enable; its sprint names parrot_m0_t[speed_up_core]', () => {
  const { e, ev } = run();
  // (its run first — form 'Run', the walk clip: render/units.js FORMS — which the landing ends)
  assert.deepEqual(phases(ev, e.id).map((x) => [x[4].kind, x[4].buff, x[4].on]), [['Run', undefined, undefined], ['grounded', 'parrot_fly', false], ['float', 'parrot_fly', true]]);
  const run0 = ev.find((x) => x[0] === 'status' && x[1] === e.id && x[2] === 'ab:parrotRun' && x[3]);
  assert.equal(run0?.[5]?.fx, 'buff:parrot_m0_t[speed_up_core]', 'the sprint\'s status names its client buff');
  assert.ok(ev.some((x) => x[0] === 'status' && x[1] === e.id && x[2] === 'ab:parrotRun' && !x[3]), 'and ends (dropped as it lands)');
});

/** A dry effect layer on the extracted bindings of 吉兆飞鳞. */
async function layer() {
  const M = JSON.parse(readFileSync(MODES, 'utf8'));
  const m = { $fx: {}, [PARROT]: M[PARROT] }, bundles = {};
  const s = JSON.stringify(M[PARROT]).toLowerCase();
  for (const [n, r] of Object.entries(M.$fx)) if (s.includes(`"${n}"`)) { m.$fx[n] = r; (bundles[r[0]] ||= []).push(r[1]); }
  const files = { '/assets/local/fx/index.json': { bundles }, '/assets/local/fx/enemy-modes.json': m };
  globalThis.fetch = async (url) => (files[url] ? { ok: true, json: async () => files[url] } : { ok: false, json: async () => null });
  const seen = [];
  const L = createFxLayer({ host: null, above: null, quality: () => 'high', dry: true, trace: (p) => seen.push(p) });
  await new Promise((r) => setTimeout(r, 10));
  return { L, seen };
}

test('吉兆飞鳞 (render): enemy_parrot_land as it lands, enemy_parrot_takeoff as it floats, no stand-in; its sprint effect by the status\'s key', { skip: NO_FX }, async () => {
  const fetch0 = globalThis.fetch;
  try {
    const { e, ev } = run();
    const { L, seen } = await layer();
    // (knowsForm: the forms its model draws, render/units.js FORMS — a known form's switch draws no stand-in)
    const v = { id: e.id, x: e.x, y: e.y, alive: true, isEnemy: true, form: null, flags: 0, statuses: new Set(), info: { id: e.id, side: 'enemy', defId: PARROT, form: null },
      knowsForm: (/** @type {unknown} */ k) => k == null || k === 'Run' || k === 'Stun' };
    const views = new Map([[e.id, v]]);
    L.onEvent(['tick'], views);
    const out = phases(ev, e.id).map((x) => {
      v.form = x[4].form;
      seen.length = 0;
      L.onEvent(x, views);
      return [x[4].kind, seen.filter((p) => Array.isArray(p.names)).flatMap((p) => p.names), L.ownsFx(x)];
    });
    assert.deepEqual(out, [['Run', [], true], ['grounded', ['enemy_parrot_land'], true], ['float', ['enemy_parrot_takeoff'], true]]);
    const r = L.enemyBuffFx(v, 'key', 'parrot_m0_t[speed_up_core]');
    assert.deepEqual(r?.on.map((sp) => sp[1]), ['enemy_parrot_move_1'], 'the status ab:parrotRun (fxTag) draws it');
  } finally { globalThis.fetch = fetch0; }
});

test('the extracted bindings: parrot_fly\'s enable / disable effects, extracted', { skip: NO_FX }, () => {
  const m = JSON.parse(readFileSync(MODES, 'utf8'));
  assert.deepEqual([m[PARROT].buffEnable, m[PARROT].buffDisable], [{ parrot_fly: ['enemy_parrot_takeoff'] }, { parrot_fly: ['enemy_parrot_land'] }]);
  for (const n of ['enemy_parrot_land', 'enemy_parrot_takeoff', 'enemy_parrot_move_1']) {
    assert.ok(m.$fx[n], `${n} extracted (tools/local-extract/enemy_bindings.py --extract --id ${PARROT})`);
  }
});
