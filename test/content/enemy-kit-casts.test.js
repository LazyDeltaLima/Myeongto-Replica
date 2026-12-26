// test/content/enemy-kit-casts.test.js — enemy skills a kit used to apply as an effect alone are cast as the client casts
// them (docs/rules/render.md 「적 스킬의 한 클립」 능력이 없는 한 클립 스킬의 분류): the enemy names the ability
// (fx 'enemySkill'), stands for its clip and its effect comes at the clip's attack event — 圣堂剑士 ForeverEnhance and
// 假想敌：鳍 ShieldGen forced by their talents (content/enemies.js triggerEnemySkill), 阿利斯泰尔 【莫非王土】 store at an attack
// slot, the 胄 entrance casts (隐秘核心 胄 `3`, '斩胄之剑' / '破胄之锤' `2`) at their first attack slot.

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, existsSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { makeBattle, chessRec } from '../helpers/battleHarness.js';
import * as enemiesMod from '../../server/sim/content/enemies.js';
import * as bossesMod from '../../server/sim/content/bosses.js';
import * as simPatch from '../../server/sim/content/local-patch.js';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const load = (f) => (existsSync(path.join(ROOT, f)) ? JSON.parse(readFileSync(path.join(ROOT, f), 'utf8')) : {});
const E = { ...load('data/enemies.json'), ...load('data/seasons/act3autochess/enemies.json') };
const WALL = chessRec({ id: 'w1', profession: 'TANK', stats: { atk: 0, maxHp: 1e9, def: 0, res: 0, blockCnt: 3 }, rangeGrid: [[0, 0]], skill: null });

/** A field with one wall operator at (10, 3) (`row`, `col` to move it) and the enemy defs `keys`. */
function arena(keys, { row = 10, col = 3 } = {}) {
  const h = makeBattle({
    content: 'generic', extraContent: [enemiesMod, bossesMod, simPatch], seed: 7, autoFinish: false, timeLimit: 600, captureNoisy: true,
    defs: { chess: { w1: WALL }, enemies: Object.fromEntries(keys.map((k) => [k, E[k]])) }, kits: { w1: () => ({ trait: { noAttack: true } }) },
    enemies: [], units: [{ chessId: 'w1', row, col }],
  });
  h.step();
  return h;
}
/** The times enemy `e` started casting `ability` (fx 'enemySkill'). */
const casts = (h, e, ability) => h.eventsOf('fx').filter((x) => x[1] === 'enemySkill' && x[4]?.id === e.id && x[4].ability === ability).map((x) => x[4]);
const near = (a, b, eps = 0.07) => assert.ok(Math.abs(a - b) < eps, `${a} ≈ ${b}`);

test('圣堂剑士 赐我力量！: every 6 s a forced ForeverEnhance cast — it stands for its Skill clip (1 s), ATK at the clip\'s attack event, none when cut', () => {
  assert.ok(E.enemy_10087_hlchgr, 'in the data');
  const h = arena(['enemy_10087_hlchgr']);
  const e = h.spawn('enemy_10087_hlchgr', { pos: [10, 8], routeIndex: 0, mods: { speedMul: 0 } });
  const atk0 = e.s.atk, t0 = h.b.time;
  h.runUntil(() => casts(h, e, 'ForeverEnhance').length > 0, 7);
  near(h.b.time - t0, 6);
  assert.equal(e.s.atk, atk0, 'no ATK as the cast starts');
  assert.ok(e.castLeft > 0.9 && !e.castSwing, `stands for the 1 s clip (${e.castLeft})`);
  assert.equal(e.lpAmmo.left, 4, 'its bullet spent as the cast starts');
  h.runUntil(() => e.s.atk > atk0, 0.5);
  near(h.b.time - t0, 6 + 0.333);
  // the next one cut by a stun before its attack event: bullet gone, no stack
  h.runUntil(() => casts(h, e, 'ForeverEnhance').length > 1, 7);
  const atk1 = e.s.atk;
  h.b.applyStatus(e, 'stun', { duration: 1 });
  h.run(2);
  assert.equal(e.s.atk, atk1, 'cut before its spell: no ATK');
  assert.equal(e.lpAmmo.left, 3);
});

test('假想敌：鳍 ShieldGen: unblocked, it casts Skill2 and stands; the shield comes at the clip\'s attack event', () => {
  assert.ok(E.enemy_9037_aceel, 'in the data');
  const h = arena(['enemy_9037_aceel']);
  const e = h.spawn('enemy_9037_aceel', { pos: [10, 8], routeIndex: 0, mods: { speedMul: 0 } });
  h.runUntil(() => casts(h, e, 'ShieldGen').length > 0, 1);
  assert.ok(!e.findBuff('boss:aceelShield'), 'no shield as the cast starts');
  assert.ok(e.castLeft > 0 && !e.castSwing, 'it stands for the clip');
  const t0 = h.b.time;
  h.runUntil(() => e.findBuff('boss:aceelShield'), 3);
  assert.ok(h.b.time - t0 > 0.3, `the shield at the attack event (${h.b.time - t0})`);
  h.run(3);
  assert.equal(casts(h, e, 'ShieldGen').length, 1, 'once while the shield holds');
});

test('阿利斯泰尔 【莫非王土】: a piece on the field — store cast at its attack slot (Skill_2), the vest taken at the attack event', () => {
  assert.ok(E.enemy_9032_aclionk && E.enemy_10029_vtshld, 'in the data');
  const h = arena(['enemy_9032_aclionk', 'enemy_10029_vtshld'], { row: 1, col: 1 });
  const e = h.spawn('enemy_9032_aclionk', { pos: [10, 8], routeIndex: 0, mods: { speedMul: 0 } });
  const q = h.spawn('enemy_10029_vtshld', { pos: [8, 8], route: { motion: 'FLY', start: [8, 8], end: [8, 8], steps: [{ t: 'wait', s: 99999 }] } });
  h.runUntil(() => casts(h, e, 'store').length > 0, 5);
  assert.ok(q.alive && !e.findBuff('boss:vest'), 'nothing taken as the cast starts');
  assert.ok(e.castLeft > 0 && !e.castSwing, 'it stands for Skill_2');
  h.runUntil(() => !q.alive, 4);
  assert.ok(e.findBuff('boss:vest'), 'the vest animated at the spell');
});

for (const [key, skill] of [['enemy_9013_acstmk_2', '3'], ['enemy_9014_acstma', '2'], ['enemy_9015_acstmb', '2']]) {
  test(`${key} skill ${skill}: its entrance cast (Revive, 4.433 s) at its first attack slot; no attack meanwhile`, () => {
    assert.ok(E[key], 'in the data');
    const h = arena([key], { row: 10, col: 7 });
    const e = h.spawn(key, { pos: [10, 8], routeIndex: 0, mods: { speedMul: 0 } });
    const t0 = h.b.time;
    h.runUntil(() => casts(h, e, skill).length > 0, 1);
    near(h.b.time - t0, 0, 0.1);
    near(e.castLeft, 4.433, 0.1);
    let swung = false;
    h.b.on('beforeAttack', (c) => { if (c.attacker === e) swung = true; });
    h.run(4.3);
    assert.ok(!swung, 'no attack during the cast');
    h.run(60);
    assert.equal(casts(h, e, skill).length, 1, 'once (cooldown 180000)');
  });
}
