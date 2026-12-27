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

/** Enemy `key` beside two operators; `miss` = every attack of an enemy misses, 'casts' = every skill cast of an attack class. `block`: a third one stands in its way. */
function field(key, miss, block = null) {
  const h = makeBattle({
    ...(E3[key] ? { defs: { enemies: { [key]: E3[key] } } } : null),
    timeLimit: 60, autoFinish: false, seed: 1, flags: { dpInit: 50, dpPerSec: 0, dpMax: 999 },
    units: [{ uid: 1, chessId: EXUSIAI, row: 10, col: 4 }, { uid: 2, chessId: EXUSIAI, row: 10, col: 5 }, ...(block ? [{ uid: 3, chessId: block, row: 10, col: 3 }] : [])],
    enemies: [{ key, time: 0, pos: [3, 10], count: 1 }],
  });
  if (miss === 'casts') h.b.on('castRoll', (c) => { c.missed = true; });
  h.step();
  const rolls = new WeakMap(), b = h.b;
  if (miss === true) b.on('hit', (c) => { rollAttackMiss(b, rolls, c, () => 1); }, { priority: MISS_PRIORITY, calc: true });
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

const BLOCKER = 'chess_char_1_04_a';

/** What lands from these while every skill cast misses, and why the client lets it: only the running projectile's or ability's miss counts
 *  (`Entity._VerifyAbilityDamageMiss`), not for a buff's own trigger, nor for a damage of the BUFF kind. '-' = outside a cast. */
const NOT_THE_CASTS = {
  enemy_1272_nhtank: '-', enemy_1272_nhtank_2: '-',         // the 污染秽蚀 zone (true, BUFF)
  enemy_1273_stmgun_2: 'Cannon',                            // enemy_stmgun_s, 0.2 s after each hit
  enemy_1275_dwlock_2: 'DeathEye',                          // LineAttack: `_attackType` BUFF
  enemy_1512_mcmstr: '-', enemy_2050_smsha: '-',            // the splash / chain of a normal attack (not rolled in this test)
  enemy_1513_dekght_2: 'TripleAttack',                      // dekght_2[aoe], `interval` s after the arrow
  enemy_1521_dslily: 'Rockfall',                            // dslily_rockfall[damage], 1 s later
  enemy_2124_dyjsfg: '-',                                   // enemy_dyjsfg_t[combat_damage], the trample
  enemy_9017_achunt: '-', enemy_9017_achunt_2: '-',         // the line's and the charge's damage (talents)
  enemy_9021_acduml: '-', enemy_9021_acduml_2: '-', enemy_9022_acdumm: '-',   // their normal attack (not rolled in this test)
  enemy_9033_acdeer: 'Lasso',                               // enemy_smdeer_lasso_damage (BUFF)
  enemy_9037_aceel_2: 'ShieldGen',                          // 雷暴, whatever is cast meanwhile
};

test('an attack-class skill misses whole when its cast does: every enemy with one, all its casts missing', () => {
  const base = getData({ log: { warn() {}, error() {}, info() {} } }).enemies;
  const rolls = (c) => !!c && (!!c.roll || (c.subs || []).some(rolls));
  /** @type {Record<string, Set<string>>} */
  const landed = {}, missed = {}, stunned = {};
  const put = (o, key, e) => { (o[key] ??= new Set()).add(e.mem.ab.casting?.a.name ?? '-'); };
  for (const [key, def] of Object.entries({ ...E3, ...base })) {
    if (!Object.values(def.raw?.skillCast ?? def.skillCast ?? {}).some(rolls)) continue;
    for (const block of [null, BLOCKER]) {
      const { h, b, e } = field(key, 'casts', block);
      b.on('damaged', (c) => { if (c.source === e && c.target.side === 'ally' && c.type !== 'element' && c.amount > 0 && (!c.dmg.isAttack || c.dmg.tags.includes('spSkillHit'))) put(landed, key, e); });
      b.on('voidHit', (c) => { if (c.source === e && c.dmg.cancelBy === 'hitFailed') put(missed, key, e); });
      b.on('statusApplied', (c) => { if (c.source === e && c.status === 'stun') put(stunned, key, e); });
      for (let i = 0; i < 30 * 50 && e.alive; i++) { for (const x of [...b.allies(), e]) x.hp = x.s.maxHp; h.step(); }
    }
  }
  const list = (o) => Object.fromEntries(Object.entries(o).map(([k, l]) => [k, [...l].sort().join()]));
  assert.deepEqual(list(landed), NOT_THE_CASTS, 'a damage of a missed cast landed: deal it inside the cast — a later part through helpers.js '
    + 'afterCast / atCastEvent / inCast, a shot through addProjectile (docs/rules/sim.md 「명중률 감소는 한 우선순위에서 굴린다」)');
  assert.ok(Object.keys(missed).length >= 20, `${Object.keys(missed).length} enemies' casts missed`);
  for (const k of ['enemy_1040_bombd', 'enemy_1504_cqbw', 'enemy_1403_gunsho', 'enemy_10027_vtsk', 'enemy_1517_xi']) assert.ok(missed[k], k);
  for (const k of ['enemy_1404_msnip', 'enemy_1516_jakill', 'enemy_2003_rockman']) assert.ok(missed[k] && !stunned[k], `${k}: no 晕眩 from a miss`);
});
