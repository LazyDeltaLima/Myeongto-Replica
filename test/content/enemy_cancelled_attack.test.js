// An enemy's attack whose damage its target cancels — missed by the attacker's 命中率, or on a 无敌 target — still does what the client
// does before the cancel, and its other damage misses with it (docs/rules/sim.md 「명중률 감소는 한 우선순위에서 굴린다」).
// Run: node --test test/content/enemy_cancelled_attack.test.js
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { makeBattle } from '../helpers/battleHarness.js';
import { getData } from '../../server/data.js';
import { MISS_PRIORITY, rollAttackMiss } from '../../server/sim/damage.js';

const EXUSIAI = 'chess_char_3_01_a';
const E3 = getData({ season: 'act3autochess', log: { warn() {}, error() {}, info() {} } }).enemies;

/** Enemy `key` beside two operators; `miss` = every attack of an enemy misses. */
function field(key, miss) {
  const h = makeBattle({
    ...(E3[key] ? { defs: { enemies: { [key]: E3[key] } } } : null),
    timeLimit: 60, autoFinish: false, seed: 1, flags: { dpInit: 50, dpPerSec: 0, dpMax: 999 },
    units: [{ uid: 1, chessId: EXUSIAI, row: 10, col: 4 }, { uid: 2, chessId: EXUSIAI, row: 10, col: 5 }],
    enemies: [{ key, time: 0, pos: [3, 10], count: 1 }],
  });
  h.step();
  const rolls = new WeakMap(), b = h.b;
  if (miss) b.on('hit', (c) => { rollAttackMiss(b, rolls, c, () => 1); }, { priority: MISS_PRIORITY, calc: true });
  const e = b.enemies.find((x) => x.defId === key), [u, v] = [h.unit(1), h.unit(2)];
  assert.ok(e && u && v, key);
  for (const x of [u, v]) { x.hp = x.s.maxHp; x.baseDodge = null; }
  let id = 900;
  const hit = (/** @type {object} */ more = {}) => b.dealDamage(e, u, { amount: 100, type: 'phys', isAttack: true, attackId: ++id, canDodge: false, ...more });
  return { h, b, e, u, v, hit };
}
const invulnerable = (b, u) => b.addBuff(u, { key: 'test:inv', persist: true, flags: { invulnerable: true } });

test('假想敌：丛生: a first damage that missed or met 无敌 marks its target and cannot be healed', () => {
  for (const how of ['miss', 'invulnerable']) {
    const { b, u, hit } = field('enemy_9040_accrit', how === 'miss');
    if (how === 'invulnerable') invulnerable(b, u);
    assert.equal(hit(), 0, how);
    assert.ok(u.findBuff('ab:accritHealFree'), how);
    assert.equal(u.hp, u.s.maxHp, how);
  }
});

test('量变之械: a first damage that missed or met 无敌 uses the doubling up', () => {
  for (const how of ['miss', 'invulnerable', 'land']) {
    const { b, e, u, hit } = field('enemy_9028_acfncb', how === 'miss');
    if (how === 'invulnerable') invulnerable(b, u);
    assert.ok(!e.mem.ab.firstSpent, how);
    let mul = 0;
    b.on('hit', (c) => { mul = c.dmg.mul; }, { priority: -900, calc: true });
    hit();
    assert.ok(mul > 1, `${how}: the first is doubled`);
    assert.ok(e.mem.ab.firstSpent, how);
    hit();
    assert.equal(mul, 1, `${how}: the second is not`);
  }
});

test('流泪小子: a missed attack does not stun (the 晕眩 of the buff table is `isDamageMissable`), one on the field does', () => {
  for (const miss of [true, false]) {
    const { u, hit, e } = field('enemy_2034_sythef', miss);
    assert.ok(e.profile.onHitStatus, 'its status');
    hit({ activeStatus: e.profile.onHitStatus });
    assert.equal(!!u.s.flags.stun || u.buffs.some((x) => x.status === 'stun'), !miss);
  }
});

test('控潮术师: a missed attack misses the neighbours too, and its 侵蚀 lands on them all (OnTakeEPDamage asks for no miss)', () => {
  const { u, v, hit } = field('enemy_1161_tidmag', true);
  assert.equal(hit({ type: 'arts' }), 0);
  assert.deepEqual([u.hp, v.hp], [u.s.maxHp, v.s.maxHp]);
  const el = (x) => Object.values(x.elem).reduce((n, y) => n + y, 0);
  assert.ok(el(u) > 0 && el(v) > 0, `${el(u)} ${el(v)}`);
});

test('控潮术师: its attack on a 无敌 operator still strikes the neighbours', () => {
  const { b, u, v, hit } = field('enemy_1161_tidmag', false);
  invulnerable(b, u);
  hit({ type: 'arts' });
  assert.equal(u.hp, u.s.maxHp);
  assert.ok(v.hp < v.s.maxHp);
});

test('狂暴凶豕兽: its charge goes on when the damage that ends it is dodged, and ends as one lands', () => {
  const { h, b, e, u, hit } = field('enemy_1309_mhboar_2', false);
  const rushing = () => !!e.findBuff('ab:mhboarRush');
  h.runUntil(rushing, 10);
  assert.ok(rushing());
  b.addBuff(u, { key: 'test:dodge', persist: true, mods: { dodgePhys: 1 } });
  u.hp = u.s.maxHp;
  hit();
  assert.ok(u.hp < u.s.maxHp && rushing(), 'the attack itself lands (`canDodge` false here), the added damage is dodged');
  b.removeBuff(u, 'test:dodge');
  hit();
  assert.ok(!rushing());
});

test('深溟巢涌者: its pulse can be dodged, and its 神经 lands all the same (trap_creep_ep_damage, ON_OUTPUT_DAMAGE)', () => {
  const { h, u, v } = field('enemy_1234_dsubrl', false);
  h.b.addBuff(u, { key: 'test:dodge', persist: true, mods: { dodgeArts: 1 } });
  const e = h.b.enemies.find((x) => x.alive);
  e.x = u.x; e.y = u.y;
  const v0 = v.hp, u0 = u.hp;
  h.runUntil(() => v.hp < v0, 5);
  assert.ok(v.hp < v0, 'the other operator is hurt');
  assert.equal(u.hp, u0, 'dodged');
  assert.ok(u.elem.neural > 0 && v.elem.neural > 0);
});

test('the damage an enemy ability adds from `hitOut` / `struck` says whether its attack missed', () => {
  const dir = new URL('../../server/sim/content/', import.meta.url);
  const files = ['bosses.js', ...fs.readdirSync(new URL('enemies/', dir)).filter((f) => f.endsWith('.js')).map((f) => `enemies/${f}`)];
  let seen = 0;
  const bad = [];
  for (const f of files) {
    const s = fs.readFileSync(new URL(f, dir), 'utf8');
    for (const m of s.matchAll(/(?<![\w.])(?:hitOut|struck)\(c\b[^)]*\) \{/g)) {
      let depth = 1, j = m.index + m[0].length;
      for (; j < s.length && depth > 0; j++) if (s[j] === '{') depth++; else if (s[j] === '}') depth--;
      for (const line of s.slice(m.index, j).split('\n')) {
        if (!/\b(hurt|dealDamage|bounce|chain)\(/.test(line) || line.trim().startsWith('//')) continue;
        seen++;
        if (!/missed/.test(line) && !/dealDamage\(e, u, \{ amount: e\.s\.atk \* \(e\.profile/.test(line)) bad.push(`${f}: ${line.trim()}`);
      }
    }
  }
  assert.ok(seen >= 8, `the scan sees them (${seen})`);
  assert.deepEqual(bad, [], 'damage of the attack\'s own ability misses with it: pass `missed: c.dmg.missed` — docs/rules/sim.md 「명중률 감소는 한 우선순위에서 굴린다」');
});
