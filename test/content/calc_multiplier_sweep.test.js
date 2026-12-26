// test/content/calc_multiplier_sweep.test.js — an attack multiplier whose buff graph (ON_CALCULATE_DAMAGE) has no filter of the
// damage is on every damage calculated from the unit, not on its attacks only: for every operator the attack value of an attack
// and of a damage that is none are the same against the same target (docs/rules/sim.md 「공격 배율과 피해 배율」).
// Run: node --test test/content/calc_multiplier_sweep.test.js

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { makeBattle, enemyRec, castNow } from '../helpers/battleHarness.js';

const RULE = 'an attack multiplier on her attacks only: read its buff template for a filter node first — docs/rules/sim.md 「공격 배율과 피해 배율」';
const read = (/** @type {string} */ f) => JSON.parse(readFileSync(new URL(`../../data/${f}`, import.meta.url), 'utf8'));
const probe = (/** @type {string} */ key, motion = 'WALK') => enemyRec({ key, hp: 1e8, def: 0, res: 0, atk: 0, speed: 0, motion });
const DEFS = { enemies: { probe: probe('probe'), flyer: probe('flyer', 'FLY') } };
const TAG = 'sweep:probe';

/** The attack value of one damage of the unit on a fresh enemy of each kind and state, its skill cast. */
function values(unit, season, roll, isAttack) {
  const h = makeBattle({ autoFinish: false, timeLimit: 60, defs: DEFS, season, units: [{ uid: 'op', row: 10, col: 3, ...unit }] });
  h.step();
  const b = h.b, u = h.unit('op'), out = [];
  if (!u?.alive) return null;
  u.atkCd = 999; u.atkSearchAt = 999;
  if (u.skill && !u.skill.active) castNow(u.skill);
  b.rng = Object.assign(() => (roll ? 0 : 1 - 1e-9), b.rng, { chance: () => roll });
  let got = NaN;
  b.on('hit', (c) => { if (c.dmg.tags.includes(TAG)) got = c.dmg.amount; }, { priority: -400, calc: true });
  for (const key of ['probe', 'flyer']) for (const state of ['far', 'near', 'held', 'low']) {
    const e = h.spawn(key, { pos: [10, state === 'far' ? 8 : 4] });
    assert.equal(e.isFlying, key === 'flyer');
    if (state === 'low') e.hp = 1e6;
    if (state === 'held') e.blockedBy = u;
    got = NaN;
    b.dealDamage(u, e, { amount: 1000, type: 'phys', isAttack, tags: [TAG] });
    e.blockedBy = null;
    out.push(`${key} ${state} ${Math.round(got * 1000) / 1000}`);
  }
  return out;
}

test('every operator: an attack and another damage calculated from it have the same attack multipliers', () => {
  const bad = [], scaled = new Set();
  let n = 0;
  const check = (name, unit, season = null) => {
    for (const roll of [true, false]) {
      const attack = values(unit, season, roll, true);
      if (!attack) return;
      n++;
      const other = values(unit, season, roll, false);
      if (other.some((x) => Number(x.split(' ')[2]) > 1000.01)) scaled.add(name.split(' ')[0]);
      for (let i = 0; i < attack.length; i++) if (attack[i] !== other[i] || attack[i].endsWith('NaN')) bad.push(`${name}, roll ${roll}: attack ${attack[i]}, other ${other[i]}`);
    }
  };
  for (const season of [null, 'act3autochess']) {
    for (const [id, c] of Object.entries(read(season ? `seasons/${season}/chess.json` : 'chess.json'))) if (c.charId) check(`${c.charId} ${id}`, { chessId: id }, season);
  }
  for (const charId of Object.keys(read('backups.json').units)) for (const skillIndex of [0, 1, 2]) for (const m of [2, 3]) {
    const uniEquipId = `uniequip_00${m}_${charId.split('_')[2]}`;
    try { makeBattle({ units: [{ diy: { slot: 'chess_char_6_diy1_a', charId, skillIndex, uniEquipId }, elite: true, row: 10, col: 3 }] }); } catch { continue; }
    check(`${charId} S${skillIndex + 1} ${uniEquipId}`, { diy: { slot: 'chess_char_6_diy1_a', charId, skillIndex, uniEquipId }, elite: true });
  }
  assert.deepEqual(bad, [], RULE);
  assert.ok(n > 500, `ran ${n}`);
  for (const id of ['char_143_ghost', 'char_145_prove', 'char_308_swire', 'char_306_leizi', 'char_279_excu']) assert.ok(scaled.has(id), `${id} is scaled somewhere`);
});
