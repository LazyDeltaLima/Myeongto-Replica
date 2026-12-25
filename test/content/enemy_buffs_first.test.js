// test/content/enemy_buffs_first.test.js — the buffs an enemy's attack, skill or death blast carries (the ability's
// `_activeBuffs` / `_additiveActiveBuffs`, a talent projectile's `_projectileBuffs`) are on the unit before the damage of the same
// hit, dodged and killing hits included (docs/rules/sim.md 「타격의 버프는 그 피해보다 먼저 붙는다」 「적의 공격」).
// Run: node --test test/content/enemy_buffs_first.test.js

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { makeBattle, chessRec, checkInvariants } from '../helpers/battleHarness.js';
import { ACT3 } from '../helpers/seasonPieces.js';

const WHY = 'the hit\'s own buff comes before its damage (docs/rules/sim.md 「타격의 버프는 그 피해보다 먼저 붙는다」)';
const WALL = (chessId) => chessRec({ chessId, stats: { maxHp: 1e7, atk: 0, blockCnt: 3 } });

/** Enemy `key` at `pos` against walls (uid 1 at (10, 5), …); `log`: for each of its hits on wall 1, whether `on(w)` held as it was calculated. */
function field(key, { pos = [10, 5], walls = [[10, 5]], on = null } = {}) {
  const chess = { t_wall: WALL('t_wall') };
  const h = makeBattle({ autoFinish: false, timeLimit: 900, defs: { chess, enemies: { [key]: ACT3.enemies[key] } }, flags: { dpPerSec: 0, dpMax: 999 },
    units: walls.map(([row, col], i) => ({ uid: i + 1, chessId: 't_wall', row, col })) });
  h.step();
  const w = h.unit(1), e = h.spawn(key, { pos, mods: { speedMul: 0 } }), log = [];
  h.b.on('hit', (c) => { if (c.target === w && (c.source ?? c.credit ?? e) === e) log.push(!!on?.(w)); }, { priority: -1000 });
  return { h, w, e, log };
}
const until = (h, f, s = 60) => { for (let i = 0; i < s * 30; i++) { if (f()) return true; h.step(); } return f(); };
const status = (k) => (w) => !!w.findBuff(k);
const flag = (k) => (w) => !!w.s.flags[k];

// in the tick the buff first comes, the hit that brings it was calculated with it on
const ATTACKS = [
  ['流泪小子, its attack: stun', 'enemy_2034_sythef', flag('stun')],
  ['陷落雪祀, its attack: cold', 'enemy_2050_smsha', status('cold'), [10, 7]],
  ['碎骨, its grenade: DEF −50 %', 'enemy_1500_skulsr', status('defDown'), [10, 7]],
  ['逐腐兽, its attack: bleeding', 'enemy_1270_nhstlk', status('ab:bleed')],
  ['“庞贝”, its attack: the burn', 'enemy_1050_lslime', status('ab:burnDot'), [10, 7]],
  ['粉碎攻坚手, StunCombat', 'enemy_1045_hammer', flag('stun')],
  ['码头水手, StunCombat', 'enemy_1160_hvyslr', flag('stun')],
  ['纠缠藤蔓, StunAttack', 'enemy_2052_smgia', flag('stun')],
  ['萨卡兹子裔责罚者, StunAttack', 'enemy_1362_dfat', flag('stun')],
  ['迷路的巨像, StunAttack', 'enemy_2003_rockman', flag('stun'), [10, 7]],
  ['重弩突袭者, CrossAttack', 'enemy_1404_msnip', flag('stun'), [10, 8]],
  ['寻路者信使, HeadShot: 缴械·沉默', 'enemy_1219_mtrbty', (w) => !!w.s.flags.disarm && !!w.s.flags.silence, [10, 7]],
];
for (const [name, key, on, pos] of ATTACKS) {
  test(`${name}: on the unit before the damage of its hit`, () => {
    const { h, w, log } = field(key, { on, pos });
    assert.ok(until(h, () => { if (on(w)) return true; log.length = 0; return false; }), `${key}: it came`);
    assert.ok(log.length > 0 && log.every((x) => x), `${WHY} — ${JSON.stringify(log)}`);
    checkInvariants(h.b);
  });
}

// a death blast (projectile_on_killed: `_projectileBuffs`)
const BLASTS = [
  ['冰爆源石虫', 'enemy_1067_snslime', status('cold')],
  ['冰原卫法者', 'enemy_1191_krgrg', status('cold')],
  ['“喷射罐”', 'enemy_1385_winbom', status('cold')],
  ['烹泉', 'enemy_1203_sfhu', (w) => w.buffs.some((b) => b.key.startsWith('ab:teaBoom'))],
];
for (const [name, key, on] of BLASTS) {
  test(`${name}'s death blast: its buff before its damage`, () => {
    const { h, w, e, log } = field(key, { on });
    log.length = 0;
    h.b.kill(e, w);
    assert.ok(until(h, () => log.length > 0, 5), `${key}: it burst`);
    assert.equal(log[0], true, WHY);
    checkInvariants(h.b);
  });
}

const dodgy = (h, u) => h.b.addBuff(u, { key: 'test:dodge', persist: true, mods: { dodgePhys: 1, dodgeArts: 1 } });

test('a dodged attack leaves its status all the same: 流泪小子\'s stun, 逐腐兽\'s bleeding, 陷落雪祀\'s cold', () => {
  for (const [key, on, pos] of [['enemy_2034_sythef', flag('stun')], ['enemy_1270_nhstlk', status('ab:bleed')], ['enemy_2050_smsha', status('cold'), [10, 7]]]) {
    const { h, w } = field(key, { on, pos });
    dodgy(h, w);
    assert.ok(until(h, () => on(w), 15), `${key}: on the unit that dodges`);
    assert.equal(w.stats.taken, 0, `${key}: dodged`);
    checkInvariants(h.b);
  }
});

test('the chain of 陷落雪祀 and 萨卡兹子裔链术师 goes on from a target that dodged it (ChainedSelector picks it whole)', () => {
  for (const key of ['enemy_2050_smsha', 'enemy_1225_dkmage']) {
    const { h, e } = field(key, { pos: [10, 7], walls: [[10, 5], [10, 4]] });
    const first = h.unit(1), next = h.unit(2);
    dodgy(h, first);
    assert.ok(until(h, () => e.stats.attacks > 0, 15));
    h.run(1);
    assert.equal(first.stats.taken, 0, `${key}: dodged`);
    assert.ok(next.stats.taken > 0, `${key}: the next unit is hit`);
    checkInvariants(h.b);
  }
});

test('逐腐兽\'s bleeding is 无来源 and never takes the last HP (NoSourceDamage `_isUndeadable`)', () => {
  const { h, w, e } = field('enemy_1270_nhstlk');
  assert.ok(until(h, () => w.findBuff('ab:bleed'), 15));
  h.b.kill(e, null);
  const seen = [];
  h.b.on('damaged', (c) => { if (c.target === w) seen.push(c.source); });
  w.hp = 1;
  h.run(2.5);
  assert.ok(seen.length >= 2 && seen.every((s) => s === null), `its ticks, no source: ${seen.length}`);
  assert.ok(w.alive && w.hp === 1, `alive with 1 HP (${w.hp})`);
  checkInvariants(h.b);
});
