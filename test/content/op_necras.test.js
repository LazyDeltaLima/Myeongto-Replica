// test/content/op_necras.test.js — the 自选 operator kit of 死芒 (char_450_necras, 6★ 塑灵术师; kit
// server/sim/content/kits/ops/op-necras.js) and of her summon 悲叹的仆役 (token_10043_necras_skeltn, and its special form),
// fielded the production way (a DIY slot + its `diy` pick) in every form: tiers 5 / 6, normal (E2 Lv1, skill rank 4, no module)
// and elite (E2 Lv60, rank 7) with no module or SOC-X 未处理的遗产 at stage 1 (tier 5) / 3 (tier 6). Numbers from
// data/backups.json; the fidelity checklist of kits/README.md.
// Run: node --test test/content/op_necras.test.js

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { makeBattle, enemyRec, checkInvariants } from '../helpers/battleHarness.js';
import { KITTED_CHARS, KITS } from '../../server/sim/content/kits/index.js';
import { diyPool, validateDiyPicks } from '../../shared/diy.js';
import { COLS } from '../../server/sim/constants.js';

const load = (f) => JSON.parse(readFileSync(new URL(`../../data/${f}.json`, import.meta.url), 'utf8'));
const CHESS = load('chess');
const BACKUPS = load('backups');
const NEC = 'char_450_necras';
const SKEL = 'token_10043_necras_skeltn';
const FORMS = BACKUPS.units[NEC].forms;
const SLOT = { 5: 'chess_char_5_diy1_a', 6: 'chess_char_6_diy1_a' };
const X = 'uniequip_002_necras';
const S1 = 'skchr_necras_1', S2 = 'skchr_necras_2', S3 = 'skchr_necras_3';
const statusOf = (tier, elite) => (elite ? (tier === 5 ? '2/60/7/1' : '2/60/7/3') : '2/1/4/0');
const formOf = (tier, elite) => FORMS[statusOf(tier, elite)];
const skillOf = (tier, elite, id) => formOf(tier, elite).skills.find((s) => s.skillId === id);
const modOf = (tier, mod) => (mod ? formOf(tier, true).modules.find((m) => m.uniEquipId === mod) : null);
const skelOf = (tier, elite, skill) => {
  let v = BACKUPS.tokens[SKEL].variants[`${NEC}@${statusOf(tier, elite)}`];
  if (v.bySkill?.[skill]) v = { ...v, ...v.bySkill[skill] };
  return v;
};
const approx = (a, b, msg, eps = 1e-6) => assert.ok(Math.abs(a - b) <= eps * Math.max(1, Math.abs(b)), `${msg}: ${a} vs ${b}`);
const ENEMIES = {
  enemy_dummy: enemyRec({ key: 'enemy_dummy', hp: 1e9, speed: 0, mass: 0 }),
  enemy_weak: enemyRec({ key: 'enemy_weak', hp: 100, speed: 0, mass: 0 }),
  enemy_fly: enemyRec({ key: 'enemy_fly', hp: 1e9, speed: 0, mass: 0, motion: 'FLY' }),
  enemy_walk: enemyRec({ key: 'enemy_walk', hp: 1e9, speed: 0.5, mass: 0 }),
};
const FORMS_ALL = [[5, false, null], [6, false, null], [5, true, null], [5, true, X], [6, true, null], [6, true, X]];
const label = ([tier, elite, mod]) => `T${tier} ${elite ? 'elite' : 'normal'} ${mod ?? 'none'}`;

/** 死芒 as uid 1 at (10, 3) facing RIGHT: her 3-1 is rows 9–11 × cols 3–5 and (10, 6). */
function field({ tier = 5, elite = false, mod = null, skill = 0, row = 10, col = 3, others = [], seed = 5 } = {}) {
  const h = makeBattle({
    defs: { enemies: ENEMIES }, timeLimit: 900, autoFinish: false, seed,
    flags: { dpPerSec: 0, dpMax: 999 }, hooks: ['damaged', 'skillStart', 'skillEnd', 'death', 'deploy', 'statusApplied', 'heal'], captureNoisy: true,
    units: [{ uid: 1, diy: { slot: SLOT[tier], charId: NEC, skillIndex: skill, uniEquipId: mod }, elite, row, col }, ...others],
  });
  h.step();
  return { h, u: h.unit(1) };
}
const skels = (u) => (u.mem.necras?.skels ?? []).filter((s) => s.alive);
function done(h) {
  checkInvariants(h.b);
  assert.equal(h.b.errors.length, 0, JSON.stringify(h.b.errors[0]));
}
/** Her S2 links' fx 'necrasLink' events as [enemy id, on, her id]. */
function logLinks(h) {
  const log = [], fx = h.b.fx.bind(h.b);
  h.b.fx = (kind, o) => { if (kind === 'necrasLink') log.push([o.id, o.on, o.src]); return fx(kind, o); };
  return log;
}
/** Knock an enemy out at `pos` (the kill is credited to nobody: anyone's kill counts). */
function killAt(h, pos, key = 'enemy_weak') {
  const e = h.spawn(key, { pos });
  h.step();
  h.b.kill(e, null);
  return e;
}

test('死芒 in every 自选 form: her kit (all three skills authored), stats + module attributes, 3-1, blocks 1, ranged arts that hit air, 维多利亚, no 特质, the data triggers (S3 DEFAULT on the 3-3 box of its skill); offered as a pick', () => {
  assert.equal(typeof KITS[NEC], 'function');
  for (const f of FORMS_ALL) {
    const [tier, elite, mod] = f;
    for (const skill of [0, 1, 2]) {
      const { h, u } = field({ tier, elite, mod, skill });
      const form = formOf(tier, elite), m = elite ? modOf(tier, mod) : null;
      assert.deepEqual([u.def.charId, u.def.diyFor, u.skill.id, !!u.kit.generic, u.kit.skillSource], [NEC, SLOT[tier], form.skills[skill].skillId, false, 'skills'], label(f));
      assert.deepEqual([u.base.maxHp, u.base.atk, u.base.def], [form.stats.maxHp + (m?.attr.maxHp ?? 0), form.stats.atk + (m?.attr.atk ?? 0), form.stats.def + (m?.attr.def ?? 0)], `${label(f)}: stats`);
      assert.deepEqual([u.s.blockCnt, u.profile.attack, u.profile.canHitFly, u.profile.dmgType, u.base.bat], [1, 'ranged', true, 'arts', 1.6], `${label(f)}: 塑灵术师`);
      assert.deepEqual(u.liveRangeGrid, form.rangeGrid, `${label(f)}: 3-1`);
      assert.deepEqual([u.def.bonds, u.def.raw.garrisonIds], [['victoriaShip'], []], `${label(f)}: bonds / 特质`);
      assert.equal(u.skill.rule, form.skills[skill].trigger.rule, `${label(f)}: the data's trigger`);
      done(h);
    }
  }
  // a MANUAL skill with a rangeId: DEFAULT on that box (the client's _DefaultTriggerSkill; docs/rules/sim.md 「스킬 범위 발동」)
  assert.deepEqual(formOf(6, true).skills.map((s) => s.trigger.rule), ['DEFAULT', 'DEFAULT', 'DEFAULT']);
  assert.equal(formOf(6, true).skills[2].trigger.customRangeGrid?.length, 12, 'S3: its 3-3 box');
  assert.deepEqual([modOf(5, X).attr, modOf(6, X).attr], [{ maxHp: 120, atk: 35 }, { maxHp: 200, atk: 55 }]);
  const data = { chess: CHESS, backups: BACKUPS };
  assert.ok(KITTED_CHARS.includes(NEC));
  for (const t of [5, 6]) assert.ok(diyPool(t, { data, kitted: KITTED_CHARS }).includes(NEC), `tier ${t}`);
  assert.deepEqual(validateDiyPicks({ [SLOT[6]]: { charId: NEC, skillIndex: 2, uniEquipId: X } }, { data, kitted: KITTED_CHARS }),
    { ok: true, picks: { [SLOT[6]]: { charId: NEC, skillIndex: 2, uniEquipId: X } } });
});

test('复燃: a knock-out on her range (anyone\'s, stealth ignored) makes a 悲叹的仆役 on its tile 0.1 s later (facing as she does); off her range nothing; up to 3, then the upgrade (+100 % HP / ATK, +40 % DEF, block +1, healed to full; not yet upgraded first), all upgraded: the lowest healed; they leave with her', () => {
  for (const [tier, elite] of [[5, false], [6, true]]) {
    const t0 = formOf(tier, elite).talents.find((t) => t.index === 0).bb;
    const v = skelOf(tier, elite, 0);
    assert.deepEqual([t0.max_token_cnt, t0.max_hp, t0.atk, t0.def, t0.block_cnt], [3, 1, 1, 0.4, 1], `T${tier}`);
    const { h, u } = field({ tier, elite, skill: 1 });
    killAt(h, [10, 5]);
    assert.equal(skels(u).length, 0, `T${tier}: not at once`);
    h.run(0.11);
    const [a] = skels(u);
    assert.ok(a, `T${tier}: one 0.1 s later`);
    assert.deepEqual([a.tileR, a.tileC, a.dir, a.defId], [10, 5, u.dir, SKEL], `T${tier}: on the kill tile, facing as she does`);
    assert.deepEqual([a.base.maxHp, a.base.atk, a.base.def, a.s.blockCnt, a.profile.dmgType, a.profile.attack, a.profile.canHitFly], [v.stats.maxHp, v.stats.atk, v.stats.def, 1, 'arts', 'melee', false], `T${tier}: the token's stats, arts melee, ground only`);
    assert.deepEqual(a.liveRangeGrid, v.rangeGrid, `T${tier}: x-5`);
    assert.ok(a.s.flags.noHeal && a.s.flags.noSp && a.s.flags.silence, `T${tier}: 禁疗, 阻回, 沉默`);
    killAt(h, [10, 8]);
    h.run(0.2);
    assert.equal(skels(u).length, 1, `T${tier}: off her range — nothing`);
    killAt(h, [9, 4]);
    h.run(0.2);
    killAt(h, [11, 4]);
    h.run(0.2);
    assert.equal(skels(u).length, 3, `T${tier}: three`);
    const [, b, c] = skels(u);
    b.hp = b.s.maxHp * 0.5;
    c.hp = c.s.maxHp * 0.3;
    killAt(h, [10, 4]);
    h.run(0.2);
    assert.equal(skels(u).length, 3, `T${tier}: no 4th`);
    assert.ok(c.findBuff('necras:upgrade') && !a.findBuff('necras:upgrade') && !b.findBuff('necras:upgrade'), `T${tier}: the lowest-HP one upgraded`);
    assert.deepEqual(c.findBuff('necras:upgrade').mods, { hpPct: 1, atkPct: 1, defPct: 0.4, blockCnt: 1 });
    assert.deepEqual([c.hp, c.s.maxHp, c.s.blockCnt], [c.base.maxHp * 2, c.base.maxHp * 2, 2], `T${tier}: healed to full, block 2`);
    killAt(h, [10, 4]);
    h.run(0.2);
    killAt(h, [10, 4]);
    h.run(0.2);
    assert.ok(skels(u).every((s) => s.findBuff('necras:upgrade')), `T${tier}: all three upgraded`);
    b.hp = 100;
    killAt(h, [10, 4]);
    h.run(0.2);
    assert.equal(b.hp, b.s.maxHp, `T${tier}: all upgraded — the lowest healed`);
    h.b.kill(u, null);
    assert.equal(skels(u).length, 0, `T${tier}: they leave with her`);
    done(h);
  }
});

test('复燃: no deployable kill tile ⇒ a random free low melee tile of her range, those with an enemy first; no tile at all ⇒ the upgrade instead', () => {
  const { h, u } = field({ tier: 6, elite: true, skill: 1, others: [
    { uid: 3, chessId: 'chess_char_1_02_a', row: 9, col: 3 }, { uid: 4, chessId: 'chess_char_1_02_a', row: 9, col: 4 }, { uid: 5, chessId: 'chess_char_1_02_a', row: 9, col: 5 },
    { uid: 6, chessId: 'chess_char_1_02_a', row: 11, col: 3 }, { uid: 7, chessId: 'chess_char_1_02_a', row: 11, col: 4 }, { uid: 8, chessId: 'chess_char_1_02_a', row: 11, col: 5 },
  ] });
  // her range: (9|10|11, 3–5) + (10, 6); free: (10, 4), (10, 5), (10, 6); an enemy stands on (10, 6)
  h.spawn('enemy_dummy', { pos: [10, 6] });
  // a kill on a taken tile (an operator on it) ⇒ the tile with the enemy
  killAt(h, [9, 4]);
  h.run(0.2);
  const [a] = skels(u);
  assert.deepEqual([a.tileR, a.tileC], [10, 6], 'the free tile with an enemy');
  killAt(h, [9, 5]);
  h.run(0.2);
  killAt(h, [9, 5]);
  h.run(0.2);
  assert.deepEqual(skels(u).map((s) => [s.tileR, s.tileC]).sort(), [[10, 4], [10, 5], [10, 6]], 'then the other free tiles');
  done(h);
});

test('回光黯淡: her and her summons\' damage on an enemy below 60 % HP ×1.45 (the final damage); SOC-X "攻击力提升至115%" on an enemy her summon blocks (stage 1 and 3), which she can attack anywhere', () => {
  for (const [tier, elite, mod] of [[5, false, null], [5, true, X], [6, true, X]]) {
    const f = label([tier, elite, mod]);
    const { h, u } = field({ tier, elite, mod, skill: 1, row: 9, col: 3 });
    const e = h.spawn('enemy_dummy', { pos: [9, 5] });
    h.run(3);
    const hits = () => h.hooksOf('damaged').filter((c) => c.source === u && c.target === e && c.dmg.isAttack);
    const full = hits().at(-1).amount;
    approx(full, u.s.atk, `${f}: ×1 at full HP`);
    e.hp = e.s.maxHp * 0.59;
    const n0 = hits().length;
    h.run(2);
    approx(hits().slice(n0).at(-1).amount, u.s.atk * 1.45, `${f}: ×1.45 below 60 %`);
    done(h);
  }
  // the trait: she attacks the enemy her summon blocks out of her range (×1.15 with SOC-X)
  for (const [tier, elite, mod, mul] of [[5, false, null, 1], [5, true, X, 1.15], [6, true, X, 1.15]]) {
    const f = label([tier, elite, mod]);
    const { h, u } = field({ tier, elite, mod, skill: 1, row: 12, col: 8 });
    // her range: rows 11–13 × cols 8–10 and (12, 11); a 悲叹的仆役 made on (11, 9) blocks a walker on row 11 coming from the right
    killAt(h, [11, 9]);
    h.run(0.2);
    const [s] = skels(u);
    assert.deepEqual([s.tileR, s.tileC], [11, 9]);
    const w = h.spawn('enemy_walk', { pos: [11, 13] });
    assert.ok(h.runUntil(() => w.blockedBy === s, 20), `${f}: blocked by her summon`);
    h.step(3);
    assert.ok(u.extraRangeKeys && u.extraRangeKeys.includes(Math.round(w.y) * COLS + Math.round(w.x)), `${f}: its tile is her target`);
    const n0 = h.hooksOf('damaged').filter((c) => c.source === u && c.target === w).length;
    h.run(4);
    const hit = h.hooksOf('damaged').filter((c) => c.source === u && c.target === w && c.dmg.isAttack).slice(n0);
    assert.ok(hit.length >= 1, `${f}: she attacks it`);
    approx(hit[0].amount, u.s.atk * mul, `${f}: ×${mul}`);
    done(h);
  }
});

test('SOC-X stage 3: a knock-out on her range or her summons\' ranges ⇒ her ATK +25 % for 10 s (refreshed); one on a summon\'s range only also makes a 悲叹的仆役 (a random tile of her range) — none of it at stage 1', () => {
  for (const [tier, mod, on] of [[5, X, false], [6, X, true], [6, null, false]]) {
    const f = label([tier, true, mod]);
    const { h, u } = field({ tier, elite: true, mod, skill: 1, row: 10, col: 3 });
    // a summon on the tip of her range (10, 6): its x-5 reaches (10, 7), (9, 6), (11, 6) — outside hers
    killAt(h, [10, 6]);
    h.run(0.2);
    const [s] = skels(u);
    assert.deepEqual([s.tileR, s.tileC], [10, 6]);
    assert.equal(!!u.findBuff('necras:killAtk'), on, `${f}: ATK buff`);
    if (on) {
      assert.deepEqual(u.findBuff('necras:killAtk').mods, { atkPct: 0.25 });
      approx(u.findBuff('necras:killAtk').timeLeft, 10 - 0.2, `${f}: 10 s`, 0.02);
      h.run(5);
      killAt(h, [9, 4]);
      approx(u.findBuff('necras:killAtk').timeLeft, 10, `${f}: refreshed`, 0.02);
      h.run(0.2);
    }
    const n = skels(u).length;
    killAt(h, [10, 7]);
    h.run(0.2);
    assert.equal(skels(u).length, on ? n + 1 : n, `${f}: the summon-range kill makes one (stage 3 only)`);
    done(h);
  }
});

test('S1 噩愿: each 悲叹的仆役 made or upgraded strikes every enemy within 1.5 for her ATK × 310 % / 370 % arts (air units too); the cast re-makes them all — 1 per summon, 2 per upgraded one, 1 with none', () => {
  for (const [tier, elite] of [[5, false], [6, true]]) {
    const sk = skillOf(tier, elite, S1);
    assert.deepEqual([sk.bb.atk_scale, sk.bb.range_radius], [elite ? 3.7 : 3.1, 1.5]);
    const { h, u } = field({ tier, elite, skill: 0 });
    const near = h.spawn('enemy_fly', { pos: [11, 5] });
    const far = h.spawn('enemy_dummy', { pos: [12, 7] });
    killAt(h, [10, 5]);
    h.run(0.2);
    const by = (t) => h.hooksOf('damaged').filter((c) => c.source === u && c.target === t && c.dmg.tags?.includes('necras:s1'));
    assert.equal(by(near).length, 1, `T${tier}: the flyer within 1.5`);
    approx(by(near)[0].amount, u.s.atk * sk.bb.atk_scale, `T${tier}: ${sk.bb.atk_scale * 100} % ATK`);
    assert.equal(by(far).length, 0, `T${tier}: farther untouched`);
    // fill to 3 and upgrade one (another strike)
    killAt(h, [10, 4]);
    h.run(0.2);
    killAt(h, [11, 4]);
    h.run(0.2);
    const k0 = by(near).length;
    killAt(h, [10, 4]);
    h.run(0.2);
    assert.ok(skels(u).some((s) => s.findBuff('necras:upgrade')));
    assert.ok(by(near).length >= k0, `T${tier}: the upgrade strikes too`);
    // the cast: 2 + 1 + 1 = 4 credits ⇒ 3 summons + 1 upgrade
    const old = skels(u).map((s) => s.id);
    u.skill.gainSp(999);
    assert.ok(h.runUntil(() => u.skill.activations === 1, 4), `T${tier}: cast`);
    h.run(0.4);
    assert.ok(skels(u).every((s) => old.includes(s.id)), `T${tier}: nothing before the Skill_1 OnAttack frame (0.5 s)`);
    h.run(0.6);
    const now = skels(u);
    assert.equal(now.length, 3, `T${tier}: three again`);
    assert.ok(now.every((s) => !old.includes(s.id)), `T${tier}: all re-made`);
    assert.equal(now.filter((s) => s.findBuff('necras:upgrade')).length, 1, `T${tier}: the 4th credit upgrades one`);
    // the sounds (docs/rules/audio.md 「재능·소환물 능력 소리」): each strike necras_explode once, its damage no impact, an upgrade its own
    const fx = h.eventsOf('fx'), strikes = fx.filter((e) => e[1] === 'aoe' && e[4]?.skill === 'necras:s1'), ups = fx.filter((e) => e[1] === 'grow');
    assert.equal(strikes.length, 3 + 1 + 4, `T${tier}: a strike per summon made or upgraded`);
    assert.ok(strikes.every((e) => e[4].k === 'necras:explode'));
    assert.deepEqual(ups.map((e) => e[4].k), ['necras:upgrade', 'necras:upgrade']);
    const hits = h.eventsOf('dmg').filter((e) => e[1] === near.id && e[5] === u.id && Array.isArray(e[9]) && !e[9].length);
    assert.equal(hits.length, by(near).length, `T${tier}: the strikes' damage without an impact`);
    done(h);
  }
  // none on the field ⇒ one
  const { h, u } = field({ tier: 6, elite: true, skill: 0 });
  h.spawn('enemy_dummy', { pos: [10, 5] });
  u.skill.gainSp(999);
  assert.ok(h.runUntil(() => u.skill.activations === 1, 4));
  h.run(0.8);
  assert.equal(skels(u).length, 1, 'none ⇒ one');
  done(h);
});

test('S2 折朽: 12 s; up to 2 enemies of her range sleep while linked and take her ATK × 100 % / 130 % arts every 0.5 s through it; no attack meanwhile; a linked one knocked out ⇒ +2 summons; every link broken ⇒ the skill ends and the sleep with it', () => {
  for (const [tier, elite] of [[5, false], [6, true]]) {
    const sk = skillOf(tier, elite, S2);
    assert.deepEqual([sk.duration, sk.bb.atk_scale, sk.bb.max_target, sk.bb.interval, sk.bb.additional_token_cnt], [12, elite ? 1.3 : 1, 2, 0.5, 2], `T${tier}`);
    const { h, u } = field({ tier, elite, skill: 1 });
    const links = logLinks(h);
    const a = h.spawn('enemy_dummy', { pos: [10, 5] });
    const b = h.spawn('enemy_dummy', { pos: [9, 5] });
    const c = h.spawn('enemy_dummy', { pos: [11, 5] });
    u.skill.gainSp(999);
    assert.ok(h.runUntil(() => u.skill.active, 3), `T${tier}: cast`);
    assert.equal([a, b, c].filter((e) => e.findBuff('sleep')).length, 0, `T${tier}: no link before the shot (0.63 s)`);
    h.run(0.7);
    const slept = [a, b, c].filter((e) => e.findBuff('sleep'));
    assert.equal(slept.length, 2, `T${tier}: two asleep`);
    assert.deepEqual([...links].sort(), slept.map((e) => [e.id, 1, u.id]).sort(), `T${tier}: fx necrasLink on 1 as the shot reaches each (docs/rules/fx.md 「선발 네크라스의 소환물·S1·S2 이펙트」)`);
    assert.deepEqual(u.skill.spec.attack, { noAttack: true });
    const t0 = h.b.time;
    h.run(3.01);
    const ticks = h.hooksOf('damaged').filter((x) => x.source === u && slept.includes(x.target) && x.dmg.tags?.includes('necras:s2') && x.t > t0 - 1e-9);
    assert.equal(ticks.length, 12, `T${tier}: 6 ticks each in 3 s`);
    for (const x of ticks) approx(x.amount, u.s.atk * sk.bb.atk_scale * (1 - x.target.s.res / 100), `T${tier}: ${sk.bb.atk_scale * 100} % arts`, 1e-3);
    assert.ok(ticks.every((x) => x.target.findBuff('sleep')), `T${tier}: through the sleep`);
    // a linked one knocked out ⇒ +2 summons (and 复燃's own one on its tile)
    const n0 = skels(u).length;
    h.b.kill(slept[0], null);
    h.run(0.4);
    assert.equal(skels(u).length, n0 + 3, `T${tier}: 2 + 1 summons`);
    assert.ok(u.skill.active, `T${tier}: one link left`);
    h.b.kill(slept[1], null);
    h.step(3);
    assert.equal(u.skill.active, false, `T${tier}: every link broken ⇒ ends`);
    assert.deepEqual(links.slice(2), slept.map((e) => [e.id, 0, u.id]), `T${tier}: fx necrasLink on 0 as each link breaks, once`);
    done(h);
  }
  // the end releases the sleep; a stun interrupts it
  const { h, u } = field({ tier: 6, elite: true, skill: 1 });
  const links = logLinks(h);
  const e = h.spawn('enemy_dummy', { pos: [10, 5] });
  u.skill.gainSp(999);
  assert.ok(h.runUntil(() => u.skill.active, 3));
  h.run(0.7);
  assert.ok(e.findBuff('sleep'));
  h.b.applyStatus(u, 'stun', { duration: 1 });
  h.step(3);
  assert.ok(!u.skill.active && !e.findBuff('sleep'), 'stunned: interrupted, the sleep gone');
  assert.deepEqual(links, [[e.id, 1, u.id], [e.id, 0, u.id]], 'the skill ending ends its links: fx necrasLink on 0');
  done(h);
});

test('S2 折朽 ends when its links are gone: 12 s each from the shot, then Skill_2_End — 0.333 s after a full one, 1 s after a link broken early; a silence ends them so, a stun without it', () => {
  const RULE = 'docs/rules/sim.md 「투사체를 기다리는 시전」';
  const near = (a, b, msg) => assert.ok(Math.abs(a - b) <= 3 / 30, `${msg}: ${a} ≈ ${b} (${RULE})`);
  const cast = () => {
    const { h, u } = field({ tier: 6, elite: true, skill: 1 });
    const links = logLinks(h), e = h.spawn('enemy_dummy', { pos: [10, 5] }), cuts = [];
    const ev = h.b._ev.bind(h.b);
    h.b._ev = (x) => { if (x[0] === 'endScale' && x[1] === u.id) cuts.push(x[3]); return ev(x); };
    u.skill.gainSp(999);
    assert.ok(h.runUntil(() => u.skill.active, 3));
    const from = h.b.time;
    assert.ok(h.runUntil(() => links.length, 2));
    return { h, u, e, links, cuts, from, linked: h.b.time };
  };
  const a = cast();
  near(a.linked - a.from, 0.63 + 1 / 30, 'linked as the shot reaches');
  assert.ok(a.h.runUntil(() => !a.u.skill.active, 15));
  near(a.h.b.time - a.linked, 12, 'the whole hit_duration');
  assert.equal(a.h.hooksOf('damaged').filter((x) => x.target === a.e && x.dmg.tags?.includes('necras:s2')).length, 24, '24 ticks');
  near(a.u.skillStateUntil - a.h.b.time, 0.333, '`_minPostDelayWhenProjectileInvalid`');
  assert.deepEqual(a.cuts, [0.333], 'the view cuts the end clip there');
  const n = a.h.hooksOf('damaged').length, end = a.u.skillStateUntil;
  a.h.run(0.3);
  assert.equal(a.h.hooksOf('damaged').length, n, 'no attack meanwhile');
  assert.ok(a.h.runUntil(() => a.h.hooksOf('damaged').length > n, 4) && a.h.b.time > end, 'then she attacks');
  for (const [cut, rest] of [['kill', 1], ['silence', 1], ['stun', 0]]) {
    const c = cast();
    c.h.run(2);
    if (cut === 'kill') c.h.b.kill(c.e, null);
    else if (cut === 'stun') c.h.b.applyStatus(c.u, 'stun', { duration: 1 });
    else c.h.b.addBuff(c.u, { key: 'test:silence', duration: 1, flags: { silence: true } });
    c.h.step(2);
    assert.ok(!c.u.skill.active, cut);
    near(Math.max(0, c.u.skillStateUntil - c.h.b.time), rest, `${cut}: the end clip`);
    done(c.h);
  }
});

test('S2 折朽: its targets gone before the shot leaves (0.63 s) ⇒ the cast ends there — no link, no Skill_2_End, the SP spent; one of two left ⇒ it goes on', () => {
  const RULE = 'docs/rules/sim.md 「스킬 능력이 시전 중이면 SP가 멈춘다」 「타격 때 대상 없음」';
  const cast = (n) => {
    const { h, u } = field({ tier: 6, elite: true, skill: 1 });
    const links = logLinks(h), foes = [[10, 5], [9, 5]].slice(0, n).map((pos) => h.spawn('enemy_dummy', { pos })), cuts = [];
    const ev = h.b._ev.bind(h.b);
    h.b._ev = (x) => { if (x[0] === 'endScale' && x[1] === u.id) cuts.push(x[3]); return ev(x); };
    u.skill.gainSp(999);
    assert.ok(h.runUntil(() => u.skill.active, 3));
    h.run(0.3);
    return { h, u, foes, links, cuts };
  };
  const a = cast(1);
  a.h.b.kill(a.foes[0], null);
  a.h.run(0.4);
  assert.ok(!a.u.skill.active, `the skill ends as its ability does, at the strike (${RULE})`);
  assert.ok(!(a.u.skillStateUntil > a.h.b.time), `no end clip: the Skill state ends with the cast (${RULE})`);
  assert.deepEqual([a.links, a.cuts], [[], []], 'no link, no end clip event');
  assert.ok(a.u.skill.sp < a.u.skill.spCost, 'the SP is spent: the prefab has no `_recoverSpIfNoTarget`');
  done(a.h);
  const b = cast(2);
  b.h.b.kill(b.foes[0], null);
  b.h.run(0.5);
  assert.ok(b.u.skill.active && b.links.length === 1 && b.links[0][0] === b.foes[1].id, 'one target left: its link alone');
  done(b.h);
});

test('S3 冠死以冕: the next 悲叹的仆役 is the special form (+200 % HP / ATK, +100 % DEF, +10 RES, +0.7 s, block +1; 怨火缠身 15 SP / 8 s, 120 % ATK / s on its 1-1); the cast (DEFAULT on its 3-3 box, 3-3 meanwhile): 2 strikes at her attack interval on every enemy of the 3-3 (550 % / 650 %), each consuming a normal summon to upgrade it (twice for an upgraded one; +80 / 80 / 40 %, heal 20 %, 3rd: block +1, 攻击距离 +1)', () => {
  for (const [tier, elite] of [[5, false], [6, true]]) {
    const sk = skillOf(tier, elite, S3);
    const v = skelOf(tier, elite, 2);
    const dr = formOf(tier, elite).talents.find((t) => t.index === 3).bb;
    assert.deepEqual([dr.max_hp, dr.atk, dr.def, dr.magic_resistance, dr.base_attack_time, dr.block_cnt], [2, 2, 1, 10, 0.7, 1]);
    assert.deepEqual([sk.bb['attack@atk_scale'], sk.bb['attack@max_hp'], sk.bb['attack@atk'], sk.bb['attack@def'], sk.bb['attack@hp_ratio'], sk.bb['attack@max_stack_cnt'], sk.rangeId], [elite ? 6.5 : 5.5, 0.8, 0.8, 0.4, 0.2, 6, '3-3'], `T${tier}`);
    assert.deepEqual([v.skill.skillId, v.skill.spCost, v.skill.bb['attack@atk_scale'], v.skill.bb['attack@duration']], ['sktok_necras_skeltn_3', 15, 1.2, 8]);
    const { h, u } = field({ tier, elite, skill: 2 });
    killAt(h, [10, 5]);
    h.run(0.2);
    const [d] = skels(u);
    assert.ok(d.mem.necrasDragon, `T${tier}: the first one is the special form`);
    assert.deepEqual([d.s.maxHp, d.s.atk, d.s.def, d.s.res, d.s.blockCnt], [d.base.maxHp * 3, d.base.atk * 3, d.base.def * 2, d.base.res + 10, 2], `T${tier}: the special form's attributes`);
    approx(d.s.bat, d.base.bat + 0.7, `T${tier}: +0.7 s`);
    assert.ok(!d.s.flags.noSp && d.skill.spCost === 15, `T${tier}: its skill charges`);
    killAt(h, [10, 4]);
    h.run(0.2);
    killAt(h, [11, 4]);
    h.run(0.2);
    const [, n1, n2] = skels(u);
    assert.ok(!n1.mem.necrasDragon && !n2.mem.necrasDragon && n1.s.flags.noSp, `T${tier}: the others normal, 阻回`);
    // upgrade n1 (the earliest normal one), so its consumption upgrades twice
    killAt(h, [10, 4]);
    h.run(0.2);
    assert.equal([n1, n2].filter((x) => x.findBuff('necras:upgrade')).length, 1, `T${tier}: one normal summon upgraded`);
    const up1 = n1.findBuff('necras:upgrade') ? n1 : n2;
    // the cast
    const foe = h.spawn('enemy_dummy', { pos: [9, 6] });
    const u0atk = u.s.atk;
    u.skill.gainSp(999);
    assert.ok(h.runUntil(() => u.skill.active, 2), `T${tier}: DEFAULT — an enemy in the 3-3 box`);
    assert.deepEqual(u.liveRangeGrid, sk.rangeGrid, `T${tier}: 3-3 while it runs`);
    const tCast = h.b.time;
    assert.ok(h.runUntil(() => !u.skill.active, 5), `T${tier}: ends after its 2 strikes`);
    h.run(0.1);   // the second strike's projectile reaches in the step after it is fired
    // her S3 mode's attacks are normal attacks (Battle.forceAttack; PRTS 「进行技能描述的普通攻击」): not skill damage of the kit
    const strikes = h.hooksOf('damaged').filter((x) => x.source === u && x.target === foe && x.t >= tCast - 0.1 && x.t <= h.b.time);   // (runUntil stops a tick after the cast)
    assert.equal(strikes.length, 2, `T${tier}: 2 strikes`);
    assert.ok(strikes.every((x) => x.dmg.isAttack), `T${tier}: the strikes are attacks of hers (docs/rules/diy.md 「선발 추가 나란투야·골든글로우·네크라스·이프리트」)`);
    approx(strikes[0].amount, u0atk * sk.bb['attack@atk_scale'] * (1 - foe.s.res / 100), `T${tier}: ${sk.bb['attack@atk_scale'] * 100} % arts`, 1e-3);
    approx(strikes[1].t - strikes[0].t, u.s.interval, `T${tier}: at her attack interval`, 0.05);
    h.run(0.3);
    assert.ok(!n1.alive && !n2.alive, `T${tier}: both normal summons consumed`);
    void up1;
    assert.equal(d.mem.necrasUps, 3, `T${tier}: 2 (the upgraded one) + 1 upgrades`);
    assert.deepEqual(h.eventsOf('fx').filter((e) => e[1] === 'grow' && e[4].id === d.id).map((e) => [e[4].n, e[4].k]), [1, 2, 3].map((n) => [n, 'necras:dragonUp']), `T${tier}: necras_upgrade_dragon's sound at each`);
    assert.deepEqual(d.findBuff('necras:dragonUp').mods, { hpPct: 0.8 * 3, atkPct: 0.8 * 3, defPct: 0.4 * 3, blockCnt: 1 }, `T${tier}: 3 upgrades — block +1`);
    // 攻击距离 +1 widens 怨火缠身's range only: the Default / Dragon mode ranges are not `_extendable` (PhysicsRange.UpdateExtend)
    assert.equal(d.mem.necrasExt, 1, `T${tier}: 攻击距离 +1 for 怨火缠身`);
    assert.equal(d.s.rangeExtend, 0, `T${tier}: its normal attack range is not widened (docs/rules/diy.md 「선발 추가 나란투야·골든글로우·네크라스·이프리트」)`);
    assert.equal(u.liveRangeGrid.length, formOf(tier, elite).rangeGrid.length, `T${tier}: her range back`);
    done(h);
  }
});

test('怨火缠身 is cast by its own trigger: a ground enemy in its 1-1 box (or one it blocks), the tick its SP is full — not before an attack (docs/rules/sim.md 「스킬 능력이 시전 중이면 SP가 멈춘다」 소환물의 스킬)', () => {
  const { h, u } = field({ tier: 6, elite: true, skill: 2 });
  killAt(h, [10, 5]);
  h.run(0.2);
  const [d] = skels(u);
  const cast = d.skill.def.cast;
  assert.deepEqual([cast?.mode, cast?.trig?.sel, cast?.trig?.min, cast?.trig?.motion, cast?.trig?.extend], ['state', 'blocked', 0, 1, true], 'the token skill\'s cast record (tools/build-data.mjs TOKEN_SKILL_CAST): a Skill-state cast, its trigger the enemies it blocks or the ground enemies of an extendable box');
  // an enemy beside it: in its attack range, not in the skill's 1-1 box, not blocked
  const side = h.spawn('enemy_dummy', { pos: [9, 5] });
  d.skill.gainSp(999);
  assert.ok(d.skill.ready, 'SP full');
  h.run(4);
  assert.ok(h.hooksOf('damaged').some((x) => x.source === d && x.target === side), 'it attacks the enemy beside it');
  assert.ok(!d.skill.active && d.skill.ready, 'and does not cast: the trigger holds no target (the cast came before the attack until 2026-12-24 — op-necras.js skeletonKit `trigCast`)');
  // an enemy in the box right after a strike of its attack: the cast does not wait for the next attack
  const last = () => h.hooksOf('damaged').filter((x) => x.source === d && x.target === side).length;
  const n0 = last();
  assert.ok(h.runUntil(() => last() > n0, 3), 'its next strike');
  h.spawn('enemy_dummy', { pos: [10, 6] });
  assert.ok(h.runUntil(() => d.skill.active, 0.15), 'cast at once, the swing cut (`CastSkill.OnTick`), not an attack interval later');
  done(h);
});

test('怨火缠身 (the special form\'s skill): 15 SP over time, 8 s, its ATK × 120 % arts every second on every enemy of its 1-1; the normal forms never cast (阻回)', () => {
  const { h, u } = field({ tier: 6, elite: true, skill: 2 });
  killAt(h, [10, 5]);
  h.run(0.2);
  const [d] = skels(u);
  const e = h.spawn('enemy_dummy', { pos: [10, 6] });
  assert.ok(h.runUntil(() => d.skill.active, 17), 'cast at 15 SP with an enemy in range');
  approx(d.skill.timeLeft, 8, '8 s', 0.05);
  const t0 = h.hooksOf('skillStart').filter((x) => x.unit === d).at(-1).t;   // runUntil stops a tick after the cast
  h.runUntil(() => !d.skill.active, 10);
  const ticks = h.hooksOf('damaged').filter((x) => x.source === d && x.target === e && x.t >= t0 - 1e-9);
  assert.equal(ticks.length, 8, 'one per second for 8 s');
  // the channel is the Skill mode's attack: its hits are normal attacks (Battle.forceAttack)
  assert.ok(ticks.every((x) => x.dmg.isAttack), 'the strikes are attacks (docs/rules/diy.md 「선발 추가 나란투야·골든글로우·네크라스·이프리트」)');
  // the first at Skill_Loop's OnAttack: 1 tick (ActiveBuffAbility) + 1 tick (the Skill mode's attack) + Skill_Begin 17 frames + 2 frames
  approx(ticks[0].t - t0, 0.7, 'first strike 0.7 s after the cast (op-necras.js CHANNEL_FIRST; docs/rules/diy.md 「선발 추가 나란투야·골든글로우·네크라스·이프리트」)', 0.02);
  for (let i = 1; i < ticks.length; i++) approx(ticks[i].t - ticks[i - 1].t, 1, `strike ${i + 1}: 1 s after the last (_triggerDelta)`, 0.02);
  approx(ticks[0].amount, d.s.atk * 1.2 * (1 - e.s.res / 100), '120 % arts', 1e-3);
  done(h);
});

test('怨火缠身: a stun cuts the channel (the skill runs on without it: its cooldown is its own duration, from the cut cast)', () => {
  const { h, u } = field({ tier: 6, elite: true, skill: 2 });
  /** @type {unknown[][]} */
  const log = [];
  const fx = h.b.fx.bind(h.b);
  h.b.fx = (kind, o) => { if (kind === 'tokenMode') log.push([kind, o.mode, o.born]); if (kind === 'channel') log.push([kind, o.on, o.dur]); return fx(kind, o); };
  killAt(h, [10, 5]);
  h.run(0.2);
  const [d] = skels(u);
  const e = h.spawn('enemy_dummy', { pos: [10, 6] });
  assert.ok(h.runUntil(() => d.skill.active, 17), 'cast');
  const t0 = h.hooksOf('skillStart').filter((x) => x.unit === d).at(-1).t;
  const hits = () => h.hooksOf('damaged').filter((x) => x.source === d && x.target === e && x.t >= t0 - 1e-9);
  h.runUntil(() => hits().length >= 2, 3);
  // stunned 0.5 s after its 2nd strike (t0 + 1.7): cut; the cooldown of a ChannelingMeleeAttack is its `m_duration` (the skill's
  // attack@duration) from the cast at t0 + 2 ticks, so it is not over before the skill ends
  h.run(0.5);
  const stunAt = h.b.time;
  h.b.applyStatus(d, 'stun', { duration: 2, source: null });
  h.run(2.2);
  assert.ok(d.skill.active, 'the skill runs on through the stun');
  const during = hits().filter((x) => x.t > stunAt + 1e-9 && x.t < stunAt + 2 - 1e-9);
  assert.equal(during.length, 0, 'no strike while stunned (docs/rules/diy.md 「선발 추가 나란투야·골든글로우·네크라스·이프리트」)');
  h.runUntil(() => !d.skill.active, 10);
  assert.equal(hits().filter((x) => x.t > stunAt + 1e-9).length, 0, 'no strike after the stun: the channel is not cast again');
  // fx 'tokenMode' / 'channel' (docs/SIM.md): born Dragon, Skill while the skill runs, the channel on at its cast and off at the cut
  assert.deepEqual(log, [['tokenMode', 'Dragon', 1], ['tokenMode', 'Skill', undefined], ['channel', 1, 8], ['channel', 0, undefined], ['tokenMode', 'Dragon', undefined]]);
  done(h);
});

test('复燃: a stealthed enemy knocked out on her range counts (天赋无视隐匿); with no free tile left the summon becomes the upgrade', () => {
  const tiles = [[9, 3], [9, 4], [9, 5], [11, 3], [11, 4], [11, 5], [10, 4], [10, 6]];
  const { h, u } = field({ tier: 6, elite: true, skill: 1, others: tiles.map(([r, c], i) => ({ uid: 3 + i, chessId: 'chess_char_1_02_a', row: r, col: c })) });
  const e = h.spawn('enemy_weak', { pos: [10, 5] });
  h.step();
  h.b.addBuff(e, { key: 'test:stealth', flags: { stealth: true } });
  h.step();
  h.b.kill(e, null);
  h.run(0.2);
  const [s1] = skels(u);
  assert.ok(s1, 'a summon for the stealthed one');
  assert.deepEqual([s1.tileR, s1.tileC], [10, 5]);
  killAt(h, [9, 4]);
  h.run(0.2);
  assert.equal(skels(u).length, 1, 'no free tile: no second summon');
  assert.ok(s1.findBuff('necras:upgrade'), '… the upgrade instead');
  done(h);
});

test('S3 consumes her first normal 悲叹的仆役 of the battle\'s unit list, whose order the recycles change (real match path: seats[].diy → Match board → buildBattleSpec → createBattleFromSpec); each unit leaves the list its recycle delay after it ended', async () => {
  const { makeMatch } = await import('../match/harness.js');
  const { buildBattleSpec, createBattleFromSpec } = await import('../../server/sim/spec.js');
  const { recycleDelay } = await import('../../server/sim/battle/deploy.js');
  const seats = [{ seat: 0, playerId: 'p_0', name: 'P0', isBot: false, connected: true, diy: { [SLOT[6]]: { charId: NEC, skillIndex: 2, uniEquipId: null } } }];
  const mh = makeMatch({ mode: 'solo', difficulty: 'NORMAL', seats, seed: 11 }).start();
  mh.toPrep(1);
  mh.setStage('act2autochess_m04');
  const m = mh.m, ps = mh.ps('p_0');
  ps.initDiyStock?.(new Set());
  for (const p of [...ps.board.values(), ...ps.hand.filter(Boolean)]) if (p.kind === 'chess') ps.returnCopies(p);
  ps.board.clear(); ps.hand.fill(null); ps.recompute();
  const piece = ps.acquireChess(SLOT[6], { source: 'buy' });
  assert.ok(m.handle('p_0', { t: 'g.move', uid: piece.uid, to: { area: 'board', row: 9, col: 3 }, dir: 'RIGHT' }).ok, 'her piece on 9,3');
  const spec = JSON.parse(JSON.stringify(buildBattleSpec({ ...m._normalOpts(ps), battleId: 'lp', fieldId: 'n:p_0', kind: 'normal', content: m.battleContent })));
  spec.spawns = [];   // only the enemies the test makes
  spec.timeLimit = 900;
  const b = createBattleFromSpec(spec, m.ds);
  b.autoFinish = false;   // (no enemy left must not end it)
  b.start();
  while (b.waveT0 == null) b.step();
  const u = b.allyUnits.find((x) => x.kind === 'op');
  assert.equal(u.skill.id, S3);
  const run = (s) => { const t = b.time + s; while (b.time < t - 1e-9) { assert.ok(!b.finished, b.reason); b.step(); } };
  const stay = (at) => ({ pos: at, route: { motion: 'WALK', start: at, end: at, steps: [{ t: 'wait', s: 99999 }] } });
  /** a knock-out on her range: 复燃 makes a 悲叹的仆役 there 0.1 s later */
  const knock = (at) => { const e = b.spawnEnemy('enemy_1007_slime', stay(at)); b.step(); b.kill(e, null); run(0.2); return e; };
  const k1 = knock([9, 5]);
  const k2 = knock([9, 4]);
  const k3 = knock([10, 4]);
  const [d, a, c] = skels(u);
  assert.ok(d.mem.necrasDragon && !a.mem.necrasDragon && !c.mem.necrasDragon && a.deploySeq < c.deploySeq, 'the special form, then two normal ones');
  // born at the end of the list; a knocked-out enemy (no specific 「Die」: 1 s) stays in it 1 s
  const list = () => b._allUnits.filter((x) => [k1, k2, k3, d, a, c].includes(x));
  assert.deepEqual(list(), [k1, d, k2, a, k3, c], 'appended as born, the dead enemies still in it');
  run(1.0);
  // k1 recycled: the last (c) moves into its hole; k2: k3 moves into its hole; k3: a moves into its hole
  assert.deepEqual(list(), [c, d, a], 'each recycle moved the last unit into the hole (docs/rules/diy.md 「선발 추가 나란투야·골든글로우·네크라스·이프리트」)');
  assert.deepEqual(b._chars.filter((x) => [u, d, a, c].includes(x)), [u, d, a, c], 'the operations pass order (`_chars`, allies only) holds no enemy: it kept its order');
  // the cast: its first strike consumes c (first in the list), not a (made earlier)
  const foe = b.spawnEnemy('enemy_1007_slime', { ...stay([9, 5]), mods: { hpMul: 1e4 } });
  u.skill.gainSp(999);
  let tCast = null;
  for (let i = 0; i < 90 && tCast == null; i++) { b.step(); if (u.skill.active) tCast = b.time; }
  assert.ok(tCast != null, 'S3 cast (an enemy in its box)');
  assert.ok(!c.alive && a.alive, 'the first strike consumed c, the first normal one of the list (by making order it would be a)');
  // a consumed one goes as a death (Withdraw `_switchToDeadState`): its Default mode 「Die_2」 0.333 s in the list
  assert.ok(b._allUnits.includes(c) && b._chars.includes(c), 'still in the lists right after');
  run(0.3);
  assert.ok(b._allUnits.includes(c), '… at 0.3 s');
  run(0.1);
  assert.ok(!b._allUnits.includes(c) && !b._chars.includes(c), '… recycled by 0.4 s (recycle.Default 0.333)');
  run(0.9);   // c's successor: the next knock-out's summon, the second strike's alternative to a
  assert.ok(a.alive && u.skill.active, 'between the strikes');
  // a ended just before the second strike waits for its recycle: the client takes it like a living one (nothing looks
  // whether it lives), upgrades once — its 复燃 upgrade went with its buffs — and consumes no living one
  knock([9, 4]);
  const late = skels(u).find((s) => ![d, a, c].includes(s) && s.alive);
  assert.ok(late && b._allUnits.indexOf(a) < b._allUnits.indexOf(late), 'a stands before the new one in the list');
  b.addBuff(a, { key: 'necras:upgrade', persist: true, mods: {}, tags: ['talent'] });
  const ups = d.mem.necrasUps;
  while (u.skill.active && b.time < tCast + 10) {
    if (a.alive && b.time >= tCast + u.s.interval - 0.2) b.kill(a, null);
    b.step();
  }
  run(0.2);
  assert.ok(late.alive, 'the second strike consumed no living one (docs/rules/diy.md 「선발 추가 나란투야·골든글로우·네크라스·이프리트」)');
  assert.equal(d.mem.necrasUps, ups + 1, '… and upgraded the special form once');
  // the special form knocked out: its Dragon mode 「Die」 1 s
  assert.ok(!u.skill.active && d.alive && !d.skill.active);
  b.kill(d, null);
  run(0.9);
  assert.ok(b._allUnits.includes(d), 'the special form stays 0.9 s');
  run(0.2);
  assert.ok(!b._allUnits.includes(d), '… and is recycled by 1.1 s (recycle.Dragon 1)');
  // an operator piece leaves at once (a dead-like dummy takes its tile); a token piece waits as any summon (no `recycle`: 1 s)
  assert.deepEqual([recycleDelay({ side: 'ally', kind: 'op', uid: 1 }, 'killed', false), recycleDelay({ side: 'ally', kind: 'token', uid: 1 }, 'killed', false)], [0, 1]);
  b.kill(u, null);
  assert.ok(!b._allUnits.includes(u) && !b._chars.includes(u), 'the chess operator recycled at once');
  void foe;
  assert.equal(b.errors.length, 0, JSON.stringify(b.errors[0]));
});
