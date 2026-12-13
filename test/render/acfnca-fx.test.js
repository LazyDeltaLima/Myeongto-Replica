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
import { fxEvent } from '../helpers/fxEvent.js';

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

// docs/rules/fx.md 「적 채널 스킬의 줄 투사체」 충격지계 (2026-12-14): 【威光冲击】's laser — the sim's 'link' { kind 'acfncaLaser',
// from, to, dur, w } as it starts and every second (kitArmor laser; its `w` checked on the real kit in
// test/seasons-act3-enemies.test.js) — draws its projectile's BoxColliderLineEffectBehaviour line enemy_acfnca_line_01
// (enemy-modes.json skills.bound.proj.boxLine) round the box, once while the links come; it ends with either 冲击之械 or
// when the links stop, and no stand-in beam is drawn.
test('冲击之械 (render): 【威光冲击】 draws enemy_acfnca_line_01 round its box from the sim\'s links, not the stand-in beam', { skip: NO_FX }, async () => {
  const fetch0 = globalThis.fetch;
  try {
    const M = JSON.parse(readFileSync(MODES, 'utf8'));
    assert.equal(M[ARMOR]?.skills?.bound?.proj?.boxLine, 'enemy_acfnca_line_01', 'enemy_bindings.py reads `_lineEffectKey` into proj.boxLine');
    const { L, seen } = await layer();
    const view = (/** @type {number} */ id, /** @type {number} */ x) => ({ id, x, y: 4, alive: true, isEnemy: true, form: null, flags: 0, statuses: new Set(), statusFrom: new Map(),
      info: { id, side: 'enemy', defId: ARMOR, form: null } });
    const a = view(1, 5), b = view(2, 9), views = new Map([[1, a], [2, b]]);
    const CAM = { dist: 20 }, VP = { width: 100, height: 100 };
    L.onEvent(['tick'], views);
    L.update(0, CAM, VP);
    const lines = () => seen.filter((p) => p.kind === 'spawn' && p.names[0] === 'enemy_acfnca_line_01');
    const link = () => { const e = fxEvent('link', { x: a.x, y: a.y, from: 1, to: 2, kind: 'acfncaLaser', dur: 1, w: 2.9 }); L.onEvent(e, views); return e; };
    const run = (/** @type {number} */ s) => { for (let t = 0; t < s - 1e-9; t += 0.05) L.update(0.05, CAM, VP); };
    assert.equal(L.ownsFx(link()), true, 'no stand-in beam');
    assert.equal(lines().length, 1);
    const [x, y, z] = lines()[0].pt;
    assert.ok(Math.abs(x - 5) < 1e-9 && Math.abs(y - 5.45) < 1e-9 && z > 0, `made on the box's first corner, over the ground: ${[x, y, z]}`);
    run(1); link(); run(1); link();
    assert.equal(lines().length, 1, 'held across the links');
    run(1.5);
    link();
    assert.equal(lines().length, 2, 'ended when the links stopped (dur + slack), made again by the next');
    a.alive = false;
    run(0.1);
    a.alive = true;
    link();
    assert.equal(lines().length, 3, 'ended with a 冲击之械 gone');
  } finally { globalThis.fetch = fetch0; }
});
