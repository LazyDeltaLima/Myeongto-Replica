// An enemy's attack whose damage its target cancels — missed by the attacker's 命中率, or on a 无敌 target — still does what the client
// does before the cancel, and its other damage misses with it (docs/rules/sim.md 「명중률 감소는 한 우선순위에서 굴린다」).
// Run: node --test test/content/enemy_cancelled_attack.test.js
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { makeBattle } from '../helpers/battleHarness.js';
import { getData } from '../../server/data.js';
import { inCast } from '../../server/sim/damage.js';

const EXUSIAI = 'chess_char_3_01_a';
const E3 = getData({ season: 'act3autochess', log: { warn() {}, error() {}, info() {} } }).enemies;

/** Enemy `key` beside two operators; `miss` = every attack and every skill cast of an attack class misses. `block`: a third one that it is put on. */
function field(key, miss, block = null) {
  const h = makeBattle({
    ...(E3[key] ? { defs: { enemies: { [key]: E3[key] } } } : null),
    timeLimit: 60, autoFinish: false, seed: 1, flags: { dpInit: 50, dpPerSec: 0, dpMax: 999 },
    units: [{ uid: 1, chessId: EXUSIAI, row: 10, col: 4 }, { uid: 2, chessId: EXUSIAI, row: 10, col: 5 }, ...(block ? [{ uid: 3, chessId: block, row: 10, col: 3 }] : [])],
    enemies: [{ key, time: 0, pos: [3, 10], count: 1 }],
  });
  if (miss) h.b.on('castRoll', (c) => { c.missed = true; });
  h.step();
  const b = h.b;
  const e = b.enemies.find((x) => x.defId === key), [u, v] = [h.unit(1), h.unit(2)];
  assert.ok(e && u && v, key);
  for (const x of [u, v]) { x.hp = x.s.maxHp; x.baseDodge = null; }
  if (block) { const w = h.unit(3); e.x = w.x; e.y = w.y; }
  let id = 900;
  const hit = (/** @type {object} */ more = {}) => inCast(b, () => b.dealDamage(e, u, { amount: 100, type: 'phys', isAttack: true, attackId: ++id, canDodge: false, ...more }), { id: e.id, missed: miss })();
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

const BLOCKER = 'chess_char_1_04_a';

/** What lands from these while every attack and skill cast misses, by the skill cast then ('-': none), and why the client lets it: only the
 *  running projectile's or ability's miss counts (`Entity._VerifyAbilityDamageMiss`), and only an attack class (`AbstractBasicAttack`)
 *  rolls one — not a buff's own trigger, nor a damage of the BUFF kind. */
const NEVER_MISSES = {
  enemy_1234_dsubrl: '-', enemy_1234_dsubrl_2: '-', enemy_10054_cjhot: '-',   // an aura's buff, on its timer
  enemy_1309_mhboar_2: '-', enemy_9007_acelem: '-',         // the crash's aura; the parasite's buff
  enemy_1050_lslime: '-',                                   // its burning (a buff) and `rangedamage`, an AnimatedActionToTargetAbility
  enemy_10122_uacann_2: '-',                                // its burning ground, a buff on its timer
  enemy_1272_nhtank: '-', enemy_1272_nhtank_2: '-',         // the 污染秽蚀 zone (true, BUFF)
  enemy_1273_stmgun_2: 'Cannon',                            // enemy_stmgun_s, 0.2 s after each hit
  enemy_1275_dwlock_2: 'DeathEye',                          // LineAttack: `_attackType` BUFF
  enemy_1376_ltndru: 'aoeAttack', enemy_1376_ltndru_2: 'aoeAttack',   // an AnimatedActionToOwnerAbility
  enemy_10044_wintun: '-',                                  // BlockedBoom: a ProjectileToTileAbility
  enemy_10116_ymgtop: '-',                                  // ymgtop_m1_t[rotate_trigger] on its timer: RotateAttack is never cast
  enemy_10144_xdelk_2: 'skill',                             // an AnimatedActionToTargetAbility
  enemy_1525_blkswb: 'Blink',                               // an ActiveBuffAbility
  enemy_1513_dekght_2: 'TripleAttack',                      // dekght_2[aoe], `interval` s after the arrow
  enemy_1521_dslily: 'Rockfall',                            // dslily_rockfall[damage], 1 s later
  enemy_2124_dyjsfg: '-',                                   // enemy_dyjsfg_t[combat_damage], the trample
  enemy_9017_achunt: '-', enemy_9017_achunt_2: '-',         // achunt_line_damage on its timer, the charge's AuraAbility
  enemy_9033_acdeer: '-,Lasso',                             // 冰凌: a ProjectileToTileAbility; enemy_smdeer_lasso_damage (BUFF)
  enemy_9035_acspider_2: '-,AcidRain,Net',                  // the rain and its poison (true, their buffs')
  enemy_9037_aceel_2: 'ShieldGen',                          // 雷暴, whatever is cast meanwhile
};

test('an attack misses whole: every enemy, all its attacks and casts missing', () => {
  const base = getData({ log: { warn() {}, error() {}, info() {} } }).enemies;
  /** @type {Record<string, Set<string>>} */
  const landed = {}, missed = {}, stunned = {};
  const put = (o, key, e) => { (o[key] ??= new Set()).add(e.mem.ab?.casting?.a.name ?? '-'); };
  for (const key of Object.keys({ ...E3, ...base })) {
    for (const block of [null, BLOCKER]) {
      const { h, b, e } = field(key, true, block);
      b.on('damaged', (c) => { if (c.source === e && c.target.side === 'ally' && c.type !== 'element' && c.amount > 0) put(landed, key, e); });
      b.on('voidHit', (c) => { if (c.source === e && c.dmg.cancelBy === 'hitFailed') put(missed, key, e); });
      b.on('statusApplied', (c) => { if (c.source === e && c.status === 'stun') put(stunned, key, e); });
      for (let i = 0; i < 30 * 50 && e.alive; i++) { for (const x of [...b.allies(), e]) x.hp = x.s.maxHp; h.step(); }
    }
  }
  const list = (o) => Object.fromEntries(Object.entries(o).map(([k, l]) => [k, [...l].sort().join()]));
  assert.deepEqual(list(landed), NEVER_MISSES, 'a damage of a missed attack landed: deal it inside the attack or cast — a later part through helpers.js '
    + 'afterCast / atCastEvent / inCast, a shot through addProjectile, an attack the kit makes itself inside its attackMiss (docs/rules/sim.md 「명중률 감소는 한 우선순위에서 굴린다」)');
  assert.ok(Object.keys(missed).length >= 100, `${Object.keys(missed).length} enemies' attacks missed`);
  for (const k of ['enemy_1040_bombd', 'enemy_1504_cqbw', 'enemy_1403_gunsho', 'enemy_10027_vtsk', 'enemy_1517_xi', 'enemy_1385_winbom', 'enemy_1388_wingnt', 'enemy_1216_cansld', 'enemy_9021_acduml', 'enemy_9022_acdumm', 'enemy_10034_cnvsax', 'enemy_1404_msnip', 'enemy_1160_hvyslr']) assert.ok(missed[k], k);
  for (const k of ['enemy_1404_msnip', 'enemy_1516_jakill', 'enemy_2003_rockman']) assert.ok(missed[k] && !stunned[k], `${k}: no 晕眩 from a miss`);
});

test('one 命中率 roll per attack, as it starts, for all its hits', () => {
  /** @param {string} key @param {(x: any) => void} [prep] */
  const seen = (key, prep) => {
    const { h, b, e } = field(key, true);
    if (prep) prep({ b, e, u: h.unit(1) });
    const at = [], voids = [];
    b.on('castRoll', (c) => { if (c.source === e) at.push(b.time); });
    b.on('voidHit', (c) => { if (c.source === e && c.dmg.cancelBy === 'hitFailed') voids.push(b.time); });
    for (let i = 0; i < 30 * 30 && e.alive; i++) { for (const x of [...b.allies(), e]) x.hp = x.s.maxHp; h.step(); }
    const first = at.findIndex((t, i) => voids.some((v) => v >= t && v < (at[i + 1] ?? Infinity)));
    return voids.filter((v) => v >= at[first] && v < (at[first + 1] ?? Infinity)).length;
  };
  const near = ({ e, u }) => { e.x = u.x - 0.9; e.y = u.y; };
  assert.equal(seen('enemy_1385_winbom', near), 3, '“喷射罐”: the 3 hits of its channel');
  assert.ok(seen('enemy_10162_mnctpt') >= 3, '自制投石机: every stone');
  assert.ok(seen('enemy_1216_cansld', near) >= 1, '寻路者破阵者');
  assert.ok(seen('enemy_10147_nsbomb', ({ b, e, u }) => {
    e.x = u.x; e.y = u.y;
    b.addBuff(e, { key: 'test:stay', persist: true, flags: { unblockable: true, noMove: true } });
  }) >= 1, '遮天面包机: its bomb');
});

test('“余音”: a 管 shot that misses it still sets off its pulse, which rolls its own', () => {
  const { h, b, e, u } = field('enemy_9021_acduml', false);
  const echo = b.spawnEnemy('enemy_9023_acdums', { pos: [u.y, u.x] });
  for (const x of b.allies()) b.addBuff(x, { key: 'test:disarm', persist: true, flags: { disarm: true } });   // (its pulses come of the shots alone)
  b.addBuff(echo, { key: 'test:stay', persist: true, flags: { noMove: true } });
  b.on('castRoll', (c) => { c.missed = c.source === e; });
  let missed = 0, pulsed = 0;
  b.on('voidHit', (c) => { if (c.source === e && c.target === echo) missed++; });
  b.on('damaged', (c) => { if (c.source === echo && c.target === u) pulsed++; });
  for (let i = 0; i < 30 * 30 && !pulsed; i++) { for (const x of [...b.allies(), e]) x.hp = x.s.maxHp; h.step(); }
  assert.ok(missed > 0 && pulsed > 0, `${missed} ${pulsed}`);
});
