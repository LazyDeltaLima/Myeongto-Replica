// test/match/kit-evade-filter.test.js — which damage a kit's own evade takes, in a battle a match builds: 焰尾 S1 / S3 and
// 圣约送葬人 S2 filter by the damage's type and way as their buff templates do, not by 「an attack」 (docs/rules/sim.md
// 「적 투사체·공식 바인딩용 이벤트 필드」 「피해의 공격 경로」); and the dodge stat, which takes an enemy ability's damage as an
// attack's (「적의 피해는 모두 회피할 수 있다」), and an enemy's, which takes an operator's counter and 持续伤害 (「오퍼레이터의 반격과
// 지속 피해도 적이 회피한다」).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { give, legalTileFor } from './harness.js';
import { hurt } from '../../server/sim/content/enemies/helpers.js';
import { atPrep, battleOf, normalSpec, opsOf } from './ascension-relics-board.js';

const FLAMETAIL = 'chess_char_4_19_a', EXECUTOR = 'chess_char_5_01_a';

/** The operator with its skill `skill` cast, one enemy on the field, and every roll of the battle a hit or none (`roll`). */
function fight(id, skill) {
  const { m, ps } = atPrep();
  assert.ok(ps.setLoadout({ [id]: { skill } }));
  give(m, ps, id, 'board', legalTileFor(m, ps, id));
  const b = battleOf(normalSpec(m, ps));
  const at = () => opsOf(b, ps).find((x) => x.defId === id);
  while (!at()?.deployed || !b.enemies.some((e) => e.alive && e.deployed)) { assert.ok(b.time < 60); b.step(); }
  const u = at(), e = b.enemies.find((x) => x.alive && x.deployed);
  u.skill.setSpTotal(u.skill.spCost);
  u.skill.activate();
  for (let i = 0; i < 90 && !(u.skill.active || u.findBuff('flamtl:evade')); i++) b.step();
  let dodges = 0;
  b.on('dodge', (c) => { if (c.target === u) dodges++; });
  const rng = b.rng;
  const roll = (v) => { b.rng = Object.assign(() => (v ? 0 : 1 - 1e-9), rng, { chance: () => v }); };
  /** Does it evade the damage? */
  const evades = (dmg, source = e) => { const n = dodges; u.hp = u.s.maxHp; b.dealDamage(source, u, { amount: 100, ...dmg }); return dodges > n; };
  return { m, b, u, e, roll, evades };
}
const ABILITY = { isSkill: true, tags: ['enemyAbility'] };   // content/enemies/helpers.js hurt

test('焰尾 S1: the next physical damage, an attack\'s or not; a hit her talent\'s dodge took leaves it on her', () => {
  const { m, u, roll, evades } = fight(FLAMETAIL, 0);
  assert.equal(u.skill.id, 'skchr_flamtl_1');
  const has = () => !!u.findBuff('flamtl:evade');
  assert.ok(has(), 'cast');
  roll(false);
  assert.equal(evades({ ...ABILITY, type: 'arts' }), false, 'physical only');
  assert.equal(evades({ ...ABILITY, type: 'true' }), false);
  assert.ok(has());
  assert.equal(evades({ ...ABILITY, type: 'phys' }), true, 'an enemy ability\'s (flamtl_s_1: Evade PHYSICAL, _applyWayFilter ALL)');
  assert.ok(!has(), 'spent');
  assert.equal(evades({ type: 'phys', isAttack: true }), false, 'one hit only');
  const again = () => { u.skill.setSpTotal(u.skill.spCost); u.skill.activate(); assert.ok(has()); };
  again();
  assert.equal(evades({ type: 'phys', sourceless: true }), true, '无来源 too');
  again();
  assert.ok(u.s.dodgePhys > 0, 'her own talent');
  roll(true);
  assert.equal(evades({ type: 'phys', isAttack: true }), true);
  assert.ok(has(), 'the older buff, her talent\'s, dodged it: S1 stays');
  m.dispose();
});

test('焰尾 S3: physical and arts damage, an attack\'s or not', () => {
  const { m, u, roll, evades } = fight(FLAMETAIL, 2);
  assert.ok(u.skill.id === 'skchr_flamtl_3' && u.skill.active);
  roll(true);
  assert.deepEqual(['phys', 'arts', 'true'].map((type) => evades({ ...ABILITY, type })), [true, true, false]);
  m.dispose();
});

test('圣约送葬人 S2: every damage of an enemy but 远程途径, an attack\'s or not, and no bullet for a hit cancelled before', () => {
  const { m, b, u, roll, evades } = fight(EXECUTOR, 1);
  assert.ok(u.skill.id === 'skchr_excu2_2' && u.skill.active);
  let refills = 0;
  u.skill.recoverAmmo = () => { refills++; };
  roll(true);
  for (const type of ['phys', 'arts', 'true', 'elemental']) assert.equal(evades({ ...ABILITY, type }), true, `${type} (excu2_s_2: Evade ANY_ATTACK)`);
  assert.equal(evades({ type: 'phys', isAttack: true }), true);
  assert.equal(refills, 5);
  assert.equal(evades({ type: 'phys', isAttack: true, isProjectile: true }), false, 'RANGED: not of its _applyWayFilter MELEE');
  assert.equal(evades({ type: 'true', canDodge: false, sourceless: true }), false, '无来源: no enemy its source');
  const off = b.on('hit', (c) => { if (c.target === u) c.dmg.cancel = true; }, { priority: 250 });
  assert.equal(evades({ type: 'phys', isAttack: true }), false, 'cancelled before it');
  assert.equal(refills, 5, 'no bullet');
  b.off(off);
  roll(false);
  assert.equal(evades({ type: 'phys', isAttack: true }), false);
  m.dispose();
});

test('the dodge stat takes the damage of an enemy\'s ability — a skill, a splash, 无来源, a shot — by its type alone', () => {
  const { m, b, u, e, roll } = fight(FLAMETAIL, 0);
  b.removeBuff(u, 'flamtl:evade');   // her talent's physical dodge is left
  assert.ok(u.alive && e.alive && u.s.dodgePhys > 0 && !(u.s.dodgeArts > 0));
  let dodges = 0;
  b.on('dodge', (c) => { if (c.target === u) dodges++; });
  const dodged = (type, opts) => { const n = dodges; u.hp = u.s.maxHp; const got = hurt(b, e, u, 100, type, opts); assert.equal(got > 0, dodges === n); return dodges > n; };
  roll(true);
  for (const opts of [{}, { isSkill: false }, { tags: ['splash'] }, { sourceless: true }, { isProjectile: true }]) {
    assert.equal(dodged('phys', opts), true, JSON.stringify(opts));
    assert.equal(dodged('arts', opts), false, 'no arts dodge');
  }
  b.addBuff(u, { key: 'test:arts', persist: true, mods: { dodgeArts: 0.5 } });
  assert.equal(dodged('arts'), true);
  assert.equal(dodged('true'), false);
  roll(false);
  assert.equal(dodged('phys'), false);
  m.dispose();
});

/** The operator `id` with its skill cast and an enemy beside it that dodges everything (`dodge`); `struck`: that enemy hits it. */
function countering(id) {
  const { m, b, u, e } = fight(id, 1);
  assert.ok(u.skill.active, `${id}: S2 cast`);
  Object.assign(e, { x: u.x, y: u.y });
  const buff = b.addBuff(e, { key: 'test:dodge', mods: { dodgePhys: 1, dodgeArts: 1 } });
  const seen = [];
  b.on('dodge', (c) => { if (c.source === u && c.target === e) seen.push(['dodge', c.dmg.type]); });
  b.on('damaged', (c) => { if (c.source === u && c.target === e) seen.push(['damaged', c.type]); });
  const fx = [], put = b.fx.bind(b);
  b.fx = (kind, o) => { if (kind === 'counter') fx.push(o); return put(kind, o); };
  const struck = () => { seen.length = fx.length = 0; u.hp = u.s.maxHp; e.hp = e.s.maxHp; b.dealDamage(e, u, { amount: 1, type: 'true', isAttack: true }); return seen.slice(); };
  return { m, b, u, e, struck, fx, open: () => b.removeBuff(e, buff) };
}

test('菲莱 S2: an enemy dodges the blast, and takes no 凋亡 from the one it dodged (philae_s_2[ep]: no AlwaysNext)', () => {
  const { m, u, struck, open } = countering('chess_char_3_06_a');
  assert.deepEqual(struck(), [['dodge', 'arts']]);
  open();
  u.mem.philaeCd = -Infinity;
  assert.deepEqual(struck(), [['damaged', 'arts'], ['damaged', 'element']]);
  m.dispose();
});

test('泡泡 S2: the attacker dodges the counter, which then shows no effect on it (bubble_s_2: no AlwaysNext)', () => {
  const { m, struck, fx, open } = countering('chess_char_2_08_a');
  assert.deepEqual(struck(), [['dodge', 'phys']]);
  assert.equal(fx.length, 0);
  open();
  assert.deepEqual(struck(), [['damaged', 'phys']]);
  assert.equal(fx.length, 1);
  m.dispose();
});

test('忍冬 追凶: an enemy dodges the addition; the first one that lands starts the timer and its effect, once (vulpis_t_1: no AlwaysNext)', () => {
  const { m, b, u, e } = fight('chess_char_3_18_a', 0);
  const buff = b.addBuff(e, { key: 'test:dodge', mods: { dodgeArts: 1 } });
  const seen = [], vfx = [];
  b.on('dodge', (c) => { if (c.source === u && c.target === e) seen.push(['dodge', c.dmg.type]); });
  b.on('damaged', (c) => { if (c.source === u && c.target === e) seen.push(['damaged', c.type]); });
  const put = b.hitFx.bind(b);
  b.hitFx = (t, key, ...rest) => { if (t === e && key === 'vulpis_t_1[vfx]') vfx.push(b.time); return put(t, key, ...rest); };
  const hit = (more) => { seen.length = 0; e.hp = e.s.maxHp; b.dealDamage(u, e, { amount: 1000, type: 'phys', ...more }); return seen.map((x) => x.join(' ')).sort(); };
  const wait = (s) => { const end = b.time + s; while (b.time < end) { u.hp = u.s.maxHp; e.hp = e.s.maxHp; b.addBuff(u, { key: 'test:hold', flags: { disarm: true, silence: true }, duration: 1 }); b.step(); } };
  assert.deepEqual(hit(), ['damaged phys', 'dodge arts']);
  assert.equal(vfx.length, 0, 'dodged: no effect');
  wait(11);   // past `interval`: no timer ran
  b.removeBuff(e, buff);
  assert.deepEqual(hit(), ['damaged arts', 'damaged phys']);
  assert.deepEqual(hit(), ['damaged arts', 'damaged phys']);
  assert.equal(vfx.length, 1, 'with the timer, not with each addition');
  assert.deepEqual(hit({ type: 'true', tags: ['addition'] }), ['damaged true'], 'none on an ADDITION');
  wait(11);
  assert.deepEqual(hit(), ['damaged phys'], 'the timer ended');
  m.dispose();
});
