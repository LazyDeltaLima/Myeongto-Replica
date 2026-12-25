// Tier-3 operator loadouts (DESIGN §16, server/sim/content/kits/ops/): every selectable NON-default skill of every
// visible tier-3 chess is hand-authored (`skills[skillId]`) and proves its signature effect for the normal (Lv4) and the
// elite (Lv7) chess with its own blackboard; non-default modules that change behaviour are exercised too.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { makeBattle, enemyRec, checkInvariants, castNow, spellNow } from '../helpers/battleHarness.js';
import { getDefaultSource } from '../../server/sim/simdata.js';
import { skillSpecSource } from '../../server/sim/content/index.js';
import { effectiveProfile, attackTiming } from '../../server/sim/ai.js';
import { kitCoverage } from '../../tools/kit-coverage.mjs';
import { wolfShadows, wolfTacticalPoint, WOLF_BORN } from '../../server/sim/content/tokens.js';
import { chessKitsOfTier } from '../helpers/chessKits.js';
import { KITS as ALL_KITS } from '../../server/sim/content/kits/index.js';

const KITS = chessKitsOfTier(3);

const ds = getDefaultSource();
/** Skill index of `skillId` on chess `id`. */
const IDX = (id, skillId) => ds.rawChess(id).skills.find((s) => s.skillId === skillId).index;
/** Def of chess `id` with skill `skillId` selected (and module `moduleId`). */
const LD = (id, skillId, moduleId) => ds.getChess(id, { skillIndex: IDX(id, skillId), ...(moduleId ? { moduleId } : {}) });
const SB = (id, skillId) => LD(id, skillId).skill.bb;
const TB = (id, i) => ds.getChess(id).talents[i].bb;
const approx = (a, b, eps = 1e-6, msg = '') => assert.ok(Math.abs(a - b) <= eps * Math.max(1, Math.abs(b)), `${msg} ${a} ≈ ${b}`);
const dummy = (key, o = {}) => enemyRec({ key, hp: 1e7, speed: 0, def: 0, res: 0, ...o });
const fill = (u) => u.skill.gainSp(u.skill.spCost * u.skill.maxCharges + 1, 'test');
/** A ReplacementSkill cast (伺夜 S1 / S2, data `cast.mode` 'replace') goes out as the unit's next attack: run to its strike. */
const out = (h, u, t = 3) => assert.ok(h.runUntil(() => !u.skill.replacing, t), 'the cast went out as his next attack');
const tagged = (h, tag, src = null) => h.hooksOf('damaged').filter((c) => c.dmg?.tags?.includes(tag) && (!src || c.source === src));
const done = (h) => { assert.deepEqual(h.b.errors.map((e) => `${e.label} ${e.message}`), []); checkInvariants(h.b); };
/** Chess record without its 特质 (garrisons re-type damage; they have their own tests). */
const noGarrison = (...ids) => Object.fromEntries(ids.map((id) => [id, { ...ds.rawChess(id), garrisonIds: [] }]));
const BOTH = (base) => [base, base.replace(/_a$/, '_b')];
/** A unit entry with a loadout. */
const U = (chessId, skillId, row, col, extra = {}) => ({ chessId, row, col, skillIndex: IDX(chessId, skillId), ...extra });
/** Damage instances of the unit's normal/skill attacks. */
const atkHits = (h, u, skill = null) => h.hooksOf('damaged').filter((c) => c.source === u && c.dmg?.isAttack && (skill == null || !!c.dmg.isSkill === skill));

// ---------------------------------------------------------------------------------------------------------------

test('coverage: every selectable skill of every visible tier-3 chess is hand-authored (normal + 精锐)', () => {
  const rep = kitCoverage({ tier: 3 });
  assert.equal(rep.summary.chess, 19);
  assert.equal(rep.summary.covered, rep.summary.skills, rep.chess.filter((r) => r.skills.some((s) => !s.covered)).map((r) => r.name).join(' '));
  for (const r of rep.chess) for (const s of r.skills) if (!s.isDefault) assert.deepEqual([s.normal, s.elite], ['skills', 'skills'], `${r.name} S${s.index + 1}`);
});

test('skills map: each alternate spec is built from its OWN record whichever skill is selected', () => {
  const rows = kitCoverage({ tier: 3 }).chess;
  for (const r of rows) for (const id of BOTH(r.chessId)) {
    const d0 = ds.getChess(id);
    const kit = KITS[r.chessId](d0.skill.bb, d0.raw, d0);
    const alts = r.skills.filter((s) => !s.isDefault).map((s) => s.skillId);
    assert.deepEqual(Object.keys(kit.skills ?? {}).sort(), r.skills.map((s) => s.skillId).sort(), `${id} skills keys: every skill, the default one too`);
    for (const sid of alts) {
      const dS = LD(id, sid);
      assert.equal(skillSpecSource(dS, ALL_KITS), 'skills', `${id} ${sid}`);
      const own = KITS[r.chessId](dS.skill.bb, dS.raw, dS).skills[sid];
      // same numbers from the default-selected kit and from the kit built for that skill
      assert.equal(JSON.stringify(kit.skills[sid], (k, v) => (typeof v === 'function' ? 'fn' : v)), JSON.stringify(own, (k, v) => (typeof v === 'function' ? 'fn' : v)), `${id} ${sid}`);
    }
  }
  const a = LD('chess_char_3_01_a', 'skchr_angel_1'), b = LD('chess_char_3_01_b', 'skchr_angel_1');
  const d0 = ds.getChess('chess_char_3_01_b');
  approx(KITS.chess_char_3_01_a(d0.skill.bb, d0.raw, d0).skills.skchr_angel_1.attack.atkScale, b.skill.bb.atk_scale, 1e-9, 'elite Lv7 number');
  assert.notEqual(a.skill.bb.atk_scale, b.skill.bb.atk_scale);
});

test('every alternate skill × module of the visible tier-3 chess fights and casts in a real battle without content errors', () => {
  const rows = kitCoverage({ tier: 3 }).chess;
  for (const r of rows) {
    const raw = ds.rawChess(r.chessId.replace(/_a$/, '_b'));
    const mods = [null, 'none', ...(raw.modules || []).map((m) => m.uniEquipId)];
    for (const s of r.skills) for (const id of BOTH(r.chessId)) for (const moduleId of id.endsWith('_b') ? mods : [null]) {
      if (s.isDefault && moduleId == null) continue; // default kit: kits_t3 smoke test
      const melee = ds.getChess(id).position === 'MELEE';
      const h = makeBattle({
        defs: { enemies: { enemy_w: enemyRec({ key: 'enemy_w', hp: 2e4, speed: 1, def: 100, res: 10, atk: 200, bat: 1.5 }), enemy_fl: enemyRec({ key: 'enemy_fl', hp: 5000, speed: 1, motion: 'FLY', atk: 50 }) } },
        timeLimit: 25, seed: 11, autoFinish: false,
        units: [{ chessId: id, row: melee ? 9 : 10, col: 6, skillIndex: s.index, ...(moduleId ? { moduleId } : {}) }, { chessId: 'chess_char_3_16_a', row: 9, col: 7 }],
        enemies: [{ key: 'enemy_w', route: 0, count: 4, interval: 3 }, { key: 'enemy_fl', route: 2, time: 2 }],
      });
      const u = h.unit(id);
      const tag = `${id} S${s.index + 1} ${moduleId ?? ''}`;
      assert.equal(u.skill.id, s.skillId, tag);
      for (let t = 0; t < 20; t++) { h.run(1); if (t % 5 === 1 && u.alive && u.skill.kind !== 'passive') u.skill.gainSp(u.skill.spCost, 'test'); }
      if (u.skill.kind === 'passive') assert.ok(u.skill.active, `${tag} passive on`);
      else assert.ok(u.skill.activations >= 1, `${tag} cast`);
      assert.ok(u.stats.dmg > 0 || u.stats.heal > 0, `${tag} did something`);
      done(h);
    }
  }
});

// ---------------------------------------------------------------------------------------------------------------

test('3_01 能天使 S1 冲锋模式: next attack = times shots × atk_scale; S2 扫射模式: 4 shots × attack@atk_scale every attack', () => {
  for (const id of BOTH('chess_char_3_01_a')) {
    const b1 = SB(id, 'skchr_angel_1');
    const h = makeBattle({ defs: { enemies: { enemy_d: dummy('enemy_d') } }, timeLimit: 60, hooks: ['damaged', 'attack'], captureNoisy: true,
      units: [U(id, 'skchr_angel_1', 10, 4)], enemies: [{ key: 'enemy_d', pos: [10, 6] }] });
    const u = h.unit(id);
    assert.equal(u.skill.kind, 'instant');
    assert.equal(u.skill.spType, 'attack');
    assert.ok(h.runUntil(() => u.skill.activations === 1 && !u.skill._spell, 30), 'cast after spCost attacks');
    h.run(1);
    const sk = atkHits(h, u, true);
    assert.equal(sk.length, b1.times, 'one 3-shot burst');
    for (const c of sk) approx(c.amount, u.s.atk * b1.atk_scale);
    assert.equal(h.hooksOf('attack').filter((c) => c.attacker === u && c.isSkill).length, 1);
    assert.ok(atkHits(h, u, false).every((c) => Math.abs(c.amount - u.s.atk) < 1e-6), 'normal attacks one plain shot');
    done(h);

    const b2 = SB(id, 'skchr_angel_2');
    const g = makeBattle({ defs: { enemies: { enemy_d: dummy('enemy_d') } }, timeLimit: 60, hooks: ['damaged', 'attack'], captureNoisy: true,
      units: [U(id, 'skchr_angel_2', 10, 4)], enemies: [{ key: 'enemy_d', pos: [10, 6] }] });
    const v = g.unit(id);
    g.step();
    fill(v);
    assert.ok(g.runUntil(() => v.skill.active, 5));
    assert.equal(effectiveProfile(v).hits, b2['attack@times']);
    approx(v.skill.timeLeft, LD(id, 'skchr_angel_2').skill.duration, 0.05);
    g.runUntil(() => !v.skill.active, 20);
    g.run(1);
    const atks = g.hooksOf('attack').filter((c) => c.attacker === v && c.isSkill).length;
    const hits = atkHits(g, v, true);
    assert.ok(atks >= 5);
    assert.equal(hits.length, atks * b2['attack@times']);
    for (const c of hits) approx(c.amount, v.s.atk * b2['attack@atk_scale']);
    done(g);
  }
});

test('3_01 能天使 精锐 module MAR-Y: ASPD + only while a ground enemy is in range (no fly bonus); MAR-X keeps the fly ×', () => {
  const id = 'chess_char_3_01_b';
  const tb = ds.getChess(id, { moduleId: 'uniequip_003_angel' }).traitBb;
  const h = makeBattle({ defs: { enemies: { enemy_g: dummy('enemy_g'), enemy_f: dummy('enemy_f', { motion: 'FLY' }) } }, timeLimit: 30, hooks: ['damaged'], captureNoisy: true,
    units: [{ chessId: id, row: 10, col: 4, moduleId: 'uniequip_003_angel' }], enemies: [{ key: 'enemy_f', pos: [10, 6] }, { key: 'enemy_g', pos: [10, 7], time: 3 }] });
  const u = h.unit(id);
  h.run(2);
  const base = u.s.aspd;
  assert.equal(u.findBuff('trait:angel_ground'), null, 'only a flyer in range');
  const fl = atkHits(h, u, false).find((c) => c.target.defId === 'enemy_f');
  approx(fl.amount, u.s.atk, 1e-6, 'MAR-Y: no fly bonus');
  h.run(2);
  assert.ok(u.findBuff('trait:angel_ground'));
  approx(u.s.aspd, base + tb.attack_speed);
  done(h);
  const x = makeBattle({ defs: { enemies: { enemy_f: dummy('enemy_f', { motion: 'FLY' }) } }, timeLimit: 30, hooks: ['damaged'], captureNoisy: true,
    units: [{ chessId: id, row: 10, col: 4 }], enemies: [{ key: 'enemy_f', pos: [10, 6] }] });
  const w = x.unit(id);
  x.run(2);
  approx(atkHits(x, w, false)[0].amount, w.s.atk * ds.getChess(id).traitBb.atk_scale, 1e-6, 'default MAR-X fly ×');
  assert.equal(w.findBuff('trait:angel_ground'), null);
  done(x);
});

test('3_02 断崖 S1 多导向散射弹丸: next attack hits max_target enemies (arts, no lord ranged ×) and makes them 停顿', () => {
  for (const id of BOTH('chess_char_3_02_a')) {
    const b = SB(id, 'skchr_ayer_1');
    const h = makeBattle({ defs: { enemies: { enemy_e1: dummy('enemy_e1'), enemy_e2: dummy('enemy_e2'), enemy_e3: dummy('enemy_e3'), enemy_e4: dummy('enemy_e4') } }, timeLimit: 60, hooks: ['damaged', 'attack'], captureNoisy: true,
      units: [U(id, 'skchr_ayer_1', 10, 4)], enemies: [{ key: 'enemy_e1', pos: [10, 5] }, { key: 'enemy_e2', pos: [9, 5] }, { key: 'enemy_e3', pos: [11, 5] }, { key: 'enemy_e4', pos: [10, 6] }] });
    const u = h.unit(id);
    assert.ok(h.runUntil(() => u.skill.activations === 1 && !u.skill._spell, 40));
    // (cast as the swing starts; the attack strikes at the clip's damage frame — ai.js attackTiming)
    assert.ok(h.runUntil(() => h.hooksOf('attack').some((c) => c.attacker === u && c.isSkill), 5));
    h.run(0.5);
    const atk = h.hooksOf('attack').find((c) => c.attacker === u && c.isSkill);
    assert.equal(atk.targets.length, b.max_target);
    const sk = atkHits(h, u, true);
    assert.equal(sk.length, b.max_target);
    for (const c of sk) {
      assert.equal(c.type, 'arts');
      approx(c.amount, u.s.atk * b.atk_scale);
    }
    assert.ok(atk.targets.every((t) => t.findBuff('sluggish')), '停顿 on every target');
    assert.ok(!h.b.enemies.filter((e) => !atk.targets.includes(e)).some((e) => e.findBuff('sluggish')), 'only on them');
    done(h);
  }
});

test('3_03 诗怀雅 S1 指挥调度: the talent covers the skill range (x-1 / x-2) at ×talent_scale while it runs', () => {
  for (const id of BOTH('chess_char_3_03_a')) {
    const b = SB(id, 'skchr_swire_1'), t0 = TB(id, 0);
    const elite = id.endsWith('_b');
    // (10,6) = 2 tiles ahead (x-1 and x-2); (11,6) = [1,2] only in the elite's x-2
    const h = makeBattle({ defs: { enemies: { enemy_d: dummy('enemy_d') } }, timeLimit: 60,
      units: [U(id, 'skchr_swire_1', 10, 4), { chessId: 'chess_char_3_16_a', row: 10, col: 6 }, { chessId: 'chess_char_3_02_a', row: 11, col: 6 }, { chessId: 'chess_char_3_18_a', row: 11, col: 4 }],
      enemies: [{ key: 'enemy_d', pos: [10, 5] }] });
    const u = h.unit(id), far = h.unit('chess_char_3_16_a'), diag = h.unit('chess_char_3_02_a'), near = h.unit('chess_char_3_18_a');
    h.run(0.5);
    approx(near.s.atk, near.base.atk * (1 + t0.atk), 1e-6, '3×3 as usual');
    approx(far.s.atk, far.base.atk, 1e-6, 'outside the talent range');
    fill(u);
    assert.ok(h.runUntil(() => u.skill.active, 5));
    h.step();
    approx(u.s.atk, u.base.atk, 1e-6, 'no ATK of its own, and the talent leaves her out (_selfOption EXCLUDE)');
    approx(near.s.atk, near.base.atk * (1 + t0.atk * b.talent_scale));
    approx(far.s.atk, far.base.atk * (1 + t0.atk * b.talent_scale), 1e-6, 'range enlarged');
    approx(diag.s.atk, diag.base.atk * (elite ? 1 + t0.atk * b.talent_scale : 1), 1e-6, elite ? '大幅度扩大' : 'x-1 only');
    h.runUntil(() => !u.skill.active, 40);
    h.run(0.5);
    approx(far.s.atk, far.base.atk);
    approx(near.s.atk, near.base.atk * (1 + t0.atk));
    done(h);
  }
});

test('3_04 琳琅诗怀雅 S1 仗义疏财: 2 coins; an attack spends one to heal the most injured ally (< 70 %) around her; no bombs', () => {
  for (const id of BOTH('chess_char_3_04_a')) {
    const b = SB(id, 'skchr_swire2_1'), t0 = TB(id, 0);
    const h = makeBattle({ defs: { enemies: { enemy_d: dummy('enemy_d') } }, timeLimit: 60, hooks: ['heal', 'deploy'], captureNoisy: true, flags: { dpInit: 60, dpMax: 99 },
      units: [U(id, 'skchr_swire2_1', 9, 5), { chessId: 'chess_char_3_16_a', row: 10, col: 5 }, { chessId: 'chess_char_3_05_a', row: 9, col: 3 }],
      enemies: [{ key: 'enemy_d', pos: [9, 6] }] });
    const u = h.unit(id), ally = h.unit('chess_char_3_16_a'), far = h.unit('chess_char_3_05_a');
    h.step();
    assert.equal(u.skill.kind, 'passive');
    assert.equal(u.mem.coins, t0.sp, '开启技能 coin at deployment');
    far.hp = far.s.maxHp * 0.3; // two tiles away: not "周围八格"
    ally.hp = ally.s.maxHp * 0.75; // not below 70 %: no heal, the coin is kept
    h.run(2.5);
    assert.equal(h.hooksOf('heal').filter((c) => c.source === u).length, 0);
    assert.equal(u.mem.coins, t0.sp);
    ally.hp = ally.s.maxHp * 0.5;
    assert.ok(h.runUntil(() => h.hooksOf('heal').some((c) => c.source === u), 5));
    const heal = h.hooksOf('heal').find((c) => c.source === u);
    assert.equal(heal.target, ally);
    approx(heal.amount, u.s.atk * b['attack@heal_scale']);
    h.run(30);
    assert.ok(u.mem.coins <= b.sp, 'cap 2');
    assert.ok(!h.hooksOf('deploy').some((c) => c.unit.defId === 'token_10031_swire2_gdtrap'), 'no 香槟炸弹 with S1');
    done(h);
  }
});

// Community report #5 「琳琅诗怀雅1技能不会主动奶身边受伤的干员」: S1 heals an injured ally beside her without an enemy too — the
// official client's S1 attack trigger is an AlwaysTrigger, so her attack turn starts with no enemy (docs/rules/sim.md
// 「스와이어 디 엘리건트 위트 S1 동전 치유 = 그 공격 차례」). Maintainer decision 2026-10-22 「공식대로 변경」: the
// heal is her attack's turn (the client's HealAlly before Attack in one AbilitySelectableGroup) — one per attack interval,
// landing at her attack's strike time, and no attack in that turn (test/content/swire2-heal-turn.test.js has the timing).
test('3_04 琳琅诗怀雅 S1 仗义疏财: an injured ally beside her is healed with no enemy on the field, one heal turn per attack interval; with an enemy the heal turns replace her attacks', () => {
  const id = 'chess_char_3_04_a';
  const b = SB(id, 'skchr_swire2_1');
  const mk = (enemies = []) => makeBattle({ defs: { enemies: { enemy_d: dummy('enemy_d') } }, timeLimit: 60, autoFinish: false, hooks: ['heal', 'attack'], captureNoisy: true,
    units: [U(id, 'skchr_swire2_1', 9, 5), { chessId: 'chess_char_3_16_a', row: 10, col: 5 }], enemies });
  // no enemy: an ally at 80 % is left alone, one at 50 % is healed and a coin is spent
  let h = mk();
  let u = h.unit(id), ally = h.unit('chess_char_3_16_a');
  h.step();
  u.mem.coins = 2;
  ally.hp = ally.s.maxHp * 0.8;
  h.run(3);
  assert.equal(h.hooksOf('heal').filter((c) => c.source === u).length, 0, '80 %: not below 70 %');
  assert.equal(u.mem.coins, 2, 'the coin is kept');
  ally.hp = ally.s.maxHp * 0.5;
  assert.ok(h.runUntil(() => h.hooksOf('heal').some((c) => c.source === u), 1), 'healed within one cast, no enemy needed');
  const heals = h.hooksOf('heal').filter((c) => c.source === u);
  assert.equal(heals.length, 1);
  assert.equal(heals[0].target, ally);
  approx(heals[0].amount, u.s.atk * b['attack@heal_scale']);
  assert.equal(u.mem.coins, 1, 'one coin spent');
  assert.equal(h.hooksOf('attack').filter((c) => c.attacker === u).length, 0, 'without an attack');
  // kept injured with coins to spare: one heal per attack interval, never more
  const n0 = h.hooksOf('heal').length, t0 = h.b.time;
  for (let i = 0; i < 300; i++) { ally.hp = ally.s.maxHp * 0.3; u.mem.coins = 2; h.step(); }
  const per = h.hooksOf('heal').slice(n0).filter((c) => c.source === u).length;
  const cycles = (h.b.time - t0) / u.s.interval;
  assert.ok(Math.abs(per - cycles) <= 1, `one heal per ${u.s.interval} s (${per} in ${cycles.toFixed(2)} cycles)`);
  done(h);
  // with an enemy in her range: each turn is a heal while one is due — no attack — and she attacks once none is
  h = mk([{ key: 'enemy_d', pos: [9, 6] }]);
  u = h.unit(id); ally = h.unit('chess_char_3_16_a');
  h.step();
  h.run(0.5);   // (its first attack, at deployment, found the ally unhurt)
  const a0 = h.hooksOf('attack').length, h0 = h.hooksOf('heal').length, t1 = h.b.time;
  for (let i = 0; i < 300; i++) { ally.hp = ally.s.maxHp * 0.3; u.mem.coins = 2; h.step(); }
  const atk = h.hooksOf('attack').slice(a0).filter((c) => c.attacker === u).length;
  const hl = h.hooksOf('heal').slice(h0).filter((c) => c.source === u).length;
  assert.ok(hl >= 5 && Math.abs(hl - (h.b.time - t1) / u.s.interval) <= 1, `heal turns (${hl})`);
  assert.equal(atk, 0, 'no attack while a heal is due');
  ally.hp = ally.s.maxHp;
  h.run(4);
  assert.ok(h.hooksOf('attack').slice(a0).some((c) => c.attacker === u), 'she attacks again');
  done(h);
});

test('3_04 琳琅诗怀雅 S3 千金一掷: 二连击, kills and payments give coins up to the cap without closing', () => {
  for (const id of BOTH('chess_char_3_04_a')) {
    const b = SB(id, 'skchr_swire2_3'), t0 = TB(id, 0);
    const h = makeBattle({ defs: { enemies: { enemy_heavy: dummy('enemy_heavy', { mass: 9 }), enemy_weak: dummy('enemy_weak', { hp: 1 }) } }, timeLimit: 90, hooks: ['damaged', 'attack', 'deploy'], captureNoisy: true, flags: { dpInit: 60, dpMax: 99 },
      units: [U(id, 'skchr_swire2_3', 9, 5)], enemies: [{ key: 'enemy_heavy', pos: [9, 6] }] });
    const u = h.unit(id);
    assert.equal(u.skill.kind, 'toggle');
    h.step();
    assert.equal(u.mem.coins ?? 0, 0, 'no coin before the cast');
    fill(u);
    assert.ok(h.runUntil(() => u.skill.active, 5));
    assert.equal(u.mem.coins, t0.sp, '开启技能 coin');
    h.run(2);
    const atk = h.hooksOf('attack').find((c) => c.attacker === u && c.isSkill);
    assert.equal(atkHits(h, u, true).filter((c) => c.dmg.attackId === atkHits(h, u, true)[0].dmg.attackId).length, 2, '二连击');
    assert.ok(atk);
    const c0 = u.mem.coins;
    h.spawn('enemy_weak', { pos: [9, 5] });
    assert.ok(h.runUntil(() => u.mem.coins === c0 + 1, 3), 'a kill pays a coin');
    u.mem.coins = b.sp - 1;
    h.spawn('enemy_weak', { pos: [9, 5] });
    assert.ok(h.runUntil(() => u.mem.coins === b.sp, 3), 'a kill reaches the cap');
    const kills0 = u.stats.kills;
    h.spawn('enemy_weak', { pos: [9, 5] });
    assert.ok(h.runUntil(() => u.stats.kills > kills0, 3), 'another kill at the cap');
    h.run(6);
    assert.equal(u.skill.active, true, 'full purse never closes S3 (maintainer 2026-10-17)');
    assert.equal(tagged(h, 'swire2Cash', u).length, 0, 'no burst');
    assert.equal(u.mem.coins, b.sp, 'kills and payments cannot exceed the cap');
    assert.equal(u.skill.activations, 1);
    assert.ok(!h.hooksOf('deploy').some((c) => c.unit.defId === 'token_10031_swire2_gdtrap'), 'no bombs');
    done(h);
  }
});

test('3_04 琳琅诗怀雅 精锐 module MER-Y: ATK +4 % per trait payment (≤ 5 stacks) on top of 大买家; pays 3 DP', () => {
  const id = 'chess_char_3_04_b', mod = 'uniequip_003_swire2';
  const d = ds.getChess(id, { moduleId: mod });
  const mt = d.raw.talents.find((t) => t.hidden && t.fromModule).bb;
  const t0 = TB(id, 0);
  const h = makeBattle({ timeLimit: 60, flags: { dpInit: 90, dpMax: 99, dpPerSec: 0 },
    units: [{ chessId: id, row: 9, col: 5, moduleId: mod }] });
  const u = h.unit(id);
  const p = h.b.getPlayer('p1');
  h.step();
  const dp0 = p.dp;
  h.run(3.05);
  approx(dp0 - p.dp, Math.abs(d.traitBb.cost), 1e-6, 'MER-Y drain');
  assert.equal(u.findBuff('trait:swire2_module')?.stacks, 1);
  h.run(30);
  assert.equal(u.findBuff('trait:swire2_module')?.stacks, mt.max_stack_cnt);
  const buyer = u.findBuff('talent:swire2_buyer')?.stacks ?? 0;
  approx(u.s.atk, u.base.atk * (1 + mt.atk * mt.max_stack_cnt + t0.atk * buyer));
  done(h);
  // the default module MER-X has no such stack
  const g = makeBattle({ timeLimit: 20, flags: { dpInit: 90, dpMax: 99 }, units: [{ chessId: id, row: 9, col: 5 }] });
  g.run(10);
  assert.equal(g.unit(id).findBuff('trait:swire2_module'), null);
  done(g);
});

test('3_05 斯卡蒂 S1 迅捷打击·γ型 ATK/ASPD; S2 跃浪击 ATK + for `duration` s after deployment; 精锐 DRE-X ×vs blocked', () => {
  for (const id of BOTH('chess_char_3_05_a')) {
    const b1 = SB(id, 'skcom_quickattack[3]');
    const own = TB(id, 0).atk; // 深海掠食者: she is an Abyssal Hunter herself
    const h = makeBattle({ defs: { enemies: { enemy_d: dummy('enemy_d') } }, timeLimit: 60,
      units: [U(id, 'skcom_quickattack[3]', 10, 4)], enemies: [{ key: 'enemy_d', pos: [10, 5] }] });
    const u = h.unit(id);
    h.step();
    fill(u);
    assert.ok(h.runUntil(() => u.skill.active, 5));
    h.step();
    approx(u.s.aspd, u.base.aspd + b1.attack_speed);
    approx(u.s.atk, u.base.atk * (1 + b1.atk + own));
    h.runUntil(() => !u.skill.active, 40);
    h.step();
    approx(u.s.aspd, u.base.aspd);
    done(h);

    const b2 = SB(id, 'skchr_skadi_2');
    const g = makeBattle({ timeLimit: 60, units: [U(id, 'skchr_skadi_2', 10, 4)] });
    const v = g.unit(id);
    g.step();
    assert.equal(v.skill.kind, 'duration');
    spellNow(v.skill);
    assert.equal(v.skill.active, true);
    assert.equal(v.skill.charges, 0);
    assert.equal(v.skill.ready, false);
    assert.equal(g.hooksOf('skillStart')[0].reason, 'deploy');
    approx(v.s.atk, v.base.atk * (1 + b2.atk + own));
    if (id.endsWith('_b')) {
      const left = v.skill.timeLeft;
      g.b.dealDamage(null, v, { type: 'true', amount: 1e7 });
      assert.equal(v.alive, true, 'DRE-Y revives in place during the window');
      assert.equal(v.skill.activations, 1);
      approx(v.skill.timeLeft, left, 1e-9, 'revival preserves the remaining skill time');
    }
    g.run(b2.duration - 0.5);
    approx(v.s.atk, v.base.atk * (1 + b2.atk + own));
    g.run(1);
    approx(v.s.atk, v.base.atk * (1 + own), 1e-6, 'gone after its duration');
    assert.equal(v.skill.active, false);
    assert.equal(v.skill.ready, false);
    assert.deepEqual(g.hooksOf('skillEnd').map((c) => c.reason), ['duration']);
    // redeployed ⇒ again
    g.b.dealDamage(null, v, { type: 'true', amount: 1e7 });
    assert.equal(v.skill.activations, 1, 'DRE-Y in-place revival does not deploy or restart S2');
    if (v.alive) g.b.retreat(v);
    assert.ok(g.b.redeploy(v, { free: true }));
    spellNow(v.skill);
    approx(v.skill.timeLeft, b2.duration);
    assert.equal(v.skill.activations, 2);
    approx(v.s.atk, v.base.atk * (1 + b2.atk + own), 1e-6, 'every deployment');
    done(g);
  }
  // DRE-X: ×atk_scale on blocked enemies; no DRE-Y revive
  const id = 'chess_char_3_05_b', mod = 'uniequip_003_skadi';
  const tb = ds.getChess(id, { moduleId: mod }).traitBb;
  const h = makeBattle({ defs: { enemies: { enemy_d: dummy('enemy_d') }, chess: noGarrison(id) }, timeLimit: 30, hooks: ['damaged'], captureNoisy: true,
    units: [{ chessId: id, row: 10, col: 4, moduleId: mod }], enemies: [{ key: 'enemy_d', pos: [10, 4] }] });
  const u = h.unit(id);
  h.run(3);
  assert.equal(h.enemy('enemy_d').blockedBy, u);
  approx(atkHits(h, u, false)[0].amount, u.s.atk * tb.atk_scale, 1e-6, 'DRE-X ×');
  h.b.dealDamage(null, u, { type: 'true', amount: 1e7 });
  assert.equal(u.alive, false, 'no DRE-Y revive with DRE-X');
  done(h);
});

test('3_06 菲莱 S1 灵河护佑 (TAKE_DAMAGE): HP +, clears her element gauges, 损伤屏障 absorbs element damage; no S2 counters', () => {
  for (const id of BOTH('chess_char_3_06_a')) {
    const b = SB(id, 'skchr_philae_1'), t0 = TB(id, 0);
    const h = makeBattle({ defs: { enemies: { enemy_d: dummy('enemy_d', { atk: 50 }) } }, timeLimit: 60, hooks: ['damaged'], captureNoisy: true,
      units: [U(id, 'skchr_philae_1', 10, 4)], enemies: [{ key: 'enemy_d', pos: [10, 4] }] });
    const u = h.unit(id);
    assert.equal(u.skill.rule, 'TAKE_DAMAGE');
    h.step();
    const e = h.enemy('enemy_d');
    u.elem.burn = 300;
    fill(u);
    assert.equal(u.skill.active, false, 'waits for a hit');
    h.b.dealDamage(e, u, { type: 'phys', amount: 10 });
    spellNow(u.skill);
    assert.equal(u.skill.active, true);
    approx(u.s.maxHp, u.base.maxHp * (1 + b.max_hp));
    assert.equal(u.elem.burn, 0, 'element cleared');
    approx(u.mem.philaeBarrier, b.shield_value);
    const mul = 1 - t0.damage_resistance; // 神河谕使
    const a1 = (b.shield_value / mul) * 0.5;
    h.b.dealDamage(e, u, { type: 'element', element: 'burn', amount: a1 });
    assert.equal(u.elem.burn, 0, 'absorbed');
    approx(u.mem.philaeBarrier, b.shield_value * 0.5);
    h.b.dealDamage(e, u, { type: 'element', element: 'burn', amount: a1 * 2 });
    approx(u.elem.burn, b.shield_value * 0.5, 1e-6, 'the rest goes through');
    assert.equal(u.mem.philaeBarrier, 0);
    h.run(3);
    assert.equal(tagged(h, 'counter', u).length, 0, 'no 冥河诅咒 counter');
    assert.ok(atkHits(h, u).length > 0, 'keeps attacking');
    h.runUntil(() => !u.skill.active, 20);
    h.b.dealDamage(e, u, { type: 'element', element: 'burn', amount: 100 });
    approx(u.elem.burn, b.shield_value * 0.5 + 100 * mul, 1e-6, 'no barrier after the skill');
    done(h);
  }
});

test('3_08 薄绿 S1 风语 (阵法术师 row SEARCH "在初始攻击范围内存在敌人时": an enemy in her initial x-1, not the S1 x-2): wider range, attacks at attack@atk_scale; guard/taunt rules kept', () => {
  for (const id of BOTH('chess_char_3_08_a')) {
    const b = SB(id, 'skchr_mint_1'), t0 = TB(id, 0);
    const sk = LD(id, 'skchr_mint_1').skill;
    // (the owner's ACTIVE_RANGE rule of 2026-10-05 widened it to the running x-2 until maintainer decision 2026-10-11)
    assert.equal(sk.trigger?.rule, 'SEARCH', 'data: the phalanx row (skillTriggerDataList SEARCH)');
    const h = makeBattle({ defs: { enemies: { enemy_d: dummy('enemy_d'), enemy_n: dummy('enemy_n'), enemy_far: dummy('enemy_far') } }, timeLimit: 60, hooks: ['damaged'], captureNoisy: true,
      units: [U(id, 'skchr_mint_1', 10, 4)], enemies: [{ key: 'enemy_far', pos: [10, 7] }] }); // [0,3]: outside the x-2 too
    const u = h.unit(id);
    h.run(1);
    assert.equal(atkHits(h, u).length, 0, 'phalanx: no attack while the skill is off');
    fill(u);
    h.run(2);
    assert.equal(u.skill.activations, 0, 'an enemy outside the x-2 does not open it (not a whole-field search)');
    h.spawn('enemy_d', { pos: [11, 6] }); // [1,2]: the x-2 only, outside her initial x-1
    h.run(1);
    assert.equal(u.skill.activations, 0, 'an enemy in the S1 x-2 only does not open it (SEARCH: the initial range)');
    h.spawn('enemy_n', { pos: [10, 5] }); // [0,1]: her initial x-1
    assert.ok(h.runUntil(() => u.skill.active, 1), 'an enemy inside her initial range opens it by the next 0.2 s pass (she never attacks before)');
    assert.ok(u.findBuff('talent:mint_taunt'));
    approx(u.s.taunt, (u.base.tauntLevel ?? 0) + t0.taunt_level);
    h.run(3);
    const hits = atkHits(h, u, true).filter((c) => c.target.defId === 'enemy_d');
    assert.ok(hits.length >= 1, 'reaches [1,2] with the S1 range');
    assert.equal(hits[0].type, 'arts');
    approx(hits[0].amount, u.s.atk * b['attack@atk_scale']);
    h.runUntil(() => !u.skill.active, 30);
    assert.equal(u.findBuff('talent:mint_taunt'), null);
    assert.equal(tagged(h, 'burst', u).length, 0, 'no 聚能涡旋 end burst');
    done(h);
  }
});

test('3_09 海霓 S1 迷惑性洋流图: next attack ×atk_scale on max_target enemies at once', () => {
  for (const id of BOTH('chess_char_3_09_a')) {
    const b = SB(id, 'skchr_haini_1');
    const keys = ['enemy_e1', 'enemy_e2', 'enemy_e3', 'enemy_e4', 'enemy_e5'];
    const h = makeBattle({ defs: { enemies: Object.fromEntries(keys.map((k) => [k, dummy(k)])) }, timeLimit: 60, hooks: ['damaged', 'attack'], captureNoisy: true,
      units: [U(id, 'skchr_haini_1', 10, 4)], enemies: keys.map((k, i) => ({ key: k, pos: [9 + (i % 3), 5 + Math.floor(i / 3)] })) });
    const u = h.unit(id);
    assert.ok(h.runUntil(() => u.skill.activations === 1 && !u.skill._spell, 60));
    h.run(1);
    const atk = h.hooksOf('attack').find((c) => c.attacker === u && c.isSkill);
    assert.equal(atk.targets.length, b.max_target);
    const sk = atkHits(h, u, true);
    assert.equal(new Set(sk.map((c) => c.target)).size, b.max_target);
    // (a normal hit once 测绘器材's fragile aura is up — it is applied right after the first tick)
    const norm = atkHits(h, u, false).find((c) => c.t > 0.5 && sk.some((x) => x.target === c.target));
    const same = sk.find((x) => x.target === norm.target);
    approx(same.amount / norm.amount, b.atk_scale, 1e-6, 'skill hit / normal hit');
    done(h);
  }
});

test('3_10 松果 S1 RMA长钉 (charges): an immediate extra shot ×atk_scale ignoring def_penetrate_fixed DEF, all in range', () => {
  for (const id of BOTH('chess_char_3_10_a')) {
    const b = SB(id, 'skchr_pinecn_1');
    const d = LD(id, 'skchr_pinecn_1');
    const front = ds.getChess(id).traitBb.atk_scale ?? 1.5;
    const h = makeBattle({ defs: { enemies: { enemy_d: dummy('enemy_d', { def: 300 }), enemy_s: dummy('enemy_s', { def: 300 }) }, chess: noGarrison(id) }, timeLimit: 60, hooks: ['damaged', 'attack'], captureNoisy: true,
      units: [U(id, 'skchr_pinecn_1', 10, 4)], enemies: [{ key: 'enemy_d', pos: [10, 5] }, { key: 'enemy_s', pos: [9, 6] }] });
    const u = h.unit(id);
    assert.equal(u.skill.maxCharges, d.skill.maxCharges);
    h.run(1);
    const n0 = h.hooksOf('attack').length;
    fill(u);
    assert.ok(h.runUntil(() => u.skill.activations === 1 && !u.skill._spell, 5));
    // the skill shot goes out as the 0.2 s automatic operation casts it (kit forceAttack), her normal attacks go on.
    // [ASSUMED] the data's cast.mode 'state' (CastSkill _switchToState 1: the Skill_1 clip would hold her attacks) is not
    // applied: the kit's shot is an attack override (spec.attack), which SkillRuntime._paceInstant leaves to the kit
    assert.ok(h.runUntil(() => h.hooksOf('attack').slice(n0).some((c) => c.attacker === u && !c.isSkill), u.s.interval + 0.5));
    const at = h.hooksOf('attack').slice(n0).filter((c) => c.attacker === u);
    assert.ok(at.some((c) => c.isSkill) && at.some((c) => !c.isSkill), 'skill shot + the normal attack');
    h.run(0.5);
    const sk = atkHits(h, u, true);
    const main = sk.find((c) => c.target.defId === 'enemy_d');
    approx(main.amount, u.s.atk * b.atk_scale * front - (300 - b.def_penetrate_fixed), 1e-6, 'front row × and DEF ignore');
    assert.ok(sk.some((c) => c.target.defId === 'enemy_s'), 'every enemy in range');
    const plain = atkHits(h, u, false).find((c) => c.target.defId === 'enemy_d');
    approx(plain.amount, u.s.atk * front - 300, 1e-6, 'the ignore is for the skill shot only');
    // every stored charge is used — at least the automatic operations' block apart (BLOCK_SKILL_TICK: 10 passes skipped,
    // the 11th 0.2 s pass ≈ 2.2 s later; AutoChessBattleTrigger._TryTriggerAvailableSkills)
    assert.ok(h.runUntil(() => u.skill.activations >= d.skill.maxCharges && !u.skill._spell, 15), 'every stored charge is used');
    const casts = h.hooksOf('attack').filter((c) => c.attacker === u && c.isSkill).map((c) => c.t);
    for (let i = 1; i < casts.length; i++) assert.ok(casts[i] - casts[i - 1] >= 2.2 - 1e-6, `casts ${casts[i - 1]} → ${casts[i]}`);
    done(h);
  }
});

test('3_11 雪猎 S1 强力击·β型: next shot ×atk_scale (× trait), 裂云兽 on that enemy; no empty-magazine cast', () => {
  for (const id of BOTH('chess_char_3_11_a')) {
    const b = SB(id, 'skchr_snhunt_1'), t0 = TB(id, 0);
    const ammoScale = ds.getChess(id).traitBb.atk_scale ?? 1.2;
    const h = makeBattle({ defs: { enemies: { enemy_d: dummy('enemy_d') }, chess: noGarrison(id) }, timeLimit: 60, hooks: ['damaged'], captureNoisy: true,
      units: [U(id, 'skchr_snhunt_1', 10, 4)], enemies: [{ key: 'enemy_d', pos: [10, 6] }] });
    const u = h.unit(id);
    assert.ok(h.runUntil(() => u.skill.activations === 1 && !u.skill._spell, 30));
    h.run(1);
    const sk = atkHits(h, u, true);
    assert.equal(sk.length, 1);
    approx(sk[0].amount, u.s.atk * b.atk_scale * ammoScale);
    const beast = tagged(h, 'cloudbeast', u);
    assert.equal(beast.length, 1);
    approx(beast[0].amount, u.s.atk * t0.atk_scale);
    // empty magazine + SP full: S1 is a normal shot, it waits for a round
    const acts = u.skill.activations;
    u.trait.ammo = 0;
    fill(u);
    h.run(0.5);
    assert.equal(u.skill.activations, acts);
    done(h);
  }
});

test('3_12 瑕光 S1 光芒涌动 (自动触发 ⇒ DEFAULT, charges): next attack ×atk_scale + heals the most injured ally of the 3×3', () => {
  for (const id of BOTH('chess_char_3_12_a')) {
    const b = SB(id, 'skchr_blemsh_1');
    const h = makeBattle({ defs: { enemies: { enemy_d: dummy('enemy_d') } }, timeLimit: 60, hooks: ['damaged', 'heal'], captureNoisy: true,
      units: [U(id, 'skchr_blemsh_1', 10, 4), { chessId: 'chess_char_3_16_a', row: 11, col: 4 }, { chessId: 'chess_char_3_05_a', row: 12, col: 4 }],
      enemies: [{ key: 'enemy_d', pos: [10, 5] }] });
    const u = h.unit(id), ally = h.unit('chess_char_3_16_a'), far = h.unit('chess_char_3_05_a');
    // an AUTO skill takes no 技能策略 (the 重装 TAKE_DAMAGE row is for MANUAL skills): it fires with her next attack
    assert.equal(u.skill.rule, 'DEFAULT');
    h.step();
    ally.hp = ally.s.maxHp * 0.6;
    far.hp = far.s.maxHp * 0.3; // outside the 3×3
    fill(u);
    assert.ok(h.runUntil(() => u.skill.activations >= 1 && !u.skill._spell, 5), 'cast with her next attack, no hit needed');
    h.runUntil(() => !u.skill.active, 5);
    const sk = atkHits(h, u, true);
    assert.equal(sk.length, 1);
    approx(sk[0].amount, u.s.atk * b.atk_scale);
    const heals = h.hooksOf('heal').filter((c) => c.source === u);
    assert.equal(heals[0].target, ally);
    approx(heals[0].amount, u.s.atk * b.heal_scale);
    done(h);
  }
});

test('3_12 瑕光 S2 慑敌辉光: ATK +, ground enemies on her tile sleep for the skill, allies of the skill range get 生命回复速度 (PRTS 备注: no heal)', () => {
  for (const id of BOTH('chess_char_3_12_a')) {
    const b = SB(id, 'skchr_blemsh_2'), t1 = TB(id, 1);
    const dur = LD(id, 'skchr_blemsh_2').skill.duration;
    // (a MANUAL 重装 skill: TAKE_DAMAGE — the enemy she blocks hits her)
    const h = makeBattle({ defs: { enemies: { enemy_d: dummy('enemy_d', { atk: 200, bat: 1 }), enemy_n: dummy('enemy_n') } }, timeLimit: 60, hooks: ['damaged', 'heal', 'skillStart'], captureNoisy: true,
      units: [U(id, 'skchr_blemsh_2', 10, 4), { chessId: 'chess_char_3_16_a', row: 10, col: 6 }],
      enemies: [{ key: 'enemy_d', pos: [10, 4] }, { key: 'enemy_n', pos: [10, 5] }] });
    const u = h.unit(id), ally = h.unit('chess_char_3_16_a');
    h.run(1);
    const e = h.enemy('enemy_d'), n = h.enemy('enemy_n');
    assert.equal(e.blockedBy, u);
    ally.hp = ally.s.maxHp * 0.3;
    fill(u);
    assert.ok(h.runUntil(() => u.skill.active, 3));
    assert.equal(h.hooksOf('skillStart').find((c) => c.unit === u).reason, 'TAKE_DAMAGE');
    h.castStrike(u);
    assert.ok(e.s.flags.sleep, 'her tile: asleep');
    approx(e.findBuff('sleep').timeLeft, dur - h.b.dt, 0.05, 'for the skill duration');
    h.castDone(u);   // (the ATK is Switch's, after the clip)
    approx(u.s.atk, u.base.atk * (1 + b.atk));
    assert.ok(!n.s.flags.sleep, 'next tile: awake');
    h.castDone(u);
    const v = u.s.atk * b['attack@atk_to_hp_recovery_ratio'];
    approx(ally.findBuff(`blemsh:regen:${u.id}`)?.mods.hpRegen ?? 0, v, 1e-6, '生命回复速度 +ATK × ratio');
    const n0 = h.hooksOf('damaged').length, hp0 = ally.hp, t1s = h.b.time, own = ally.s.hpRegen - v;
    h.run(2.2);
    const onSleeper = h.hooksOf('damaged').slice(n0).filter((c) => c.source === u && c.target === e && c.dmg?.isAttack);
    assert.ok(onSleeper.length >= 1, '仁慈: she hits the sleeper');
    approx(onSleeper[0].amount, u.s.atk * t1.atk_scale, 1e-6, '×仁慈');
    assert.equal(h.hooksOf('heal').filter((c) => c.source === u && c.target === ally).length, 0, 'no heal of hers');
    assert.ok(Math.abs(ally.hp - hp0 - (v + own) * (h.b.time - t1s)) <= 1.5, `regenerated ${ally.hp - hp0}`);
    assert.ok(h.runUntil(() => !u.skill.active, dur + 1));
    assert.equal(ally.findBuff(`blemsh:regen:${u.id}`), null, 'gone with the skill');
    done(h);
  }
});

test('3_12 瑕光 精锐 module GUA-X: heals on allies under 50 % HP ×1.15 (not above); no GUA-Y damage cut', () => {
  const id = 'chess_char_3_12_b', mod = 'uniequip_003_blemsh';
  const tb = ds.getChess(id, { moduleId: mod }).traitBb;
  const b = SB(id, 'skchr_blemsh_1');
  const h = makeBattle({ defs: { enemies: { enemy_d: dummy('enemy_d') } }, timeLimit: 60, hooks: ['heal', 'damaged'], captureNoisy: true,
    units: [U(id, 'skchr_blemsh_1', 10, 4, { moduleId: mod }), { chessId: 'chess_char_3_16_a', row: 11, col: 4 }], enemies: [{ key: 'enemy_d', pos: [10, 5] }] });
  const u = h.unit(id), ally = h.unit('chess_char_3_16_a');
  h.step();
  assert.equal(u.findBuff('trait:blemsh_guard'), null);
  ally.hp = ally.s.maxHp * 0.4;
  fill(u);
  h.runUntil(() => u.skill.activations >= 1 && !u.skill.pending, 5);
  let heal = h.hooksOf('heal').filter((c) => c.source === u).at(-1);
  approx(heal.amount, u.s.atk * b.heal_scale * tb.heal_scale, 1e-6, 'under 50 %');
  ally.hp = ally.s.maxHp * 0.6;
  const n1 = u.skill.activations;
  fill(u);
  h.runUntil(() => u.skill.activations > n1 && !u.skill.pending, 5);
  heal = h.hooksOf('heal').filter((c) => c.source === u).at(-1);
  approx(heal.amount, u.s.atk * b.heal_scale, 1e-6, 'above 50 %');
  done(h);
});

test('3_13 至简 S1 / 3_16 蛇屠箱 S1 / 3_20 耶拉 S1: timed stat skills from their own blackboards (蛇屠箱 on TAKE_DAMAGE — a hit or the enemy she blocks (the pass\'s SEARCH branch); keeps attacking)', () => {
  for (const [base, sid, check] of [
    ['chess_char_3_13_a', 'skcom_quickattack[3]', (u, b) => { approx(u.s.aspd, u.base.aspd + b.attack_speed); assert.ok(u.s.atk >= u.base.atk * (1 + b.atk) - 1e-6); }],
    // (精锐 PRO-X: + trait DEF while blocking — the enemy stands on her tile)
    ['chess_char_3_16_a', 'skcom_def_up[2]', (u, b) => approx(u.s.def, u.base.def * (1 + b.def + TB(u.defId, 0).def + (u.blocking.length ? ds.getChess(u.defId).traitBb.def ?? 0 : 0)))],
    ['chess_char_3_20_a', 'skcom_atk_up[3]', (u, b) => assert.ok(u.s.atk > u.base.atk * (1 + b.atk) - 1e-6)],
  ]) {
    for (const id of BOTH(base)) {
      const b = SB(id, sid);
      const d = LD(id, sid);
      const melee = ds.getChess(id).position === 'MELEE';
      const h = makeBattle({ defs: { enemies: { enemy_d: dummy('enemy_d', { atk: 10 }) } }, timeLimit: 80, hooks: ['damaged'], captureNoisy: true,
        units: [U(id, sid, 10, 4)], enemies: [{ key: 'enemy_d', pos: [10, melee ? 4 : 5] }] });
      const u = h.unit(id);
      h.run(1);
      const atk0 = u.s.atk;
      fill(u);
      // (TAKE_DAMAGE: the hit casts it, and the client's 0.2 s pass sends type 12 down SEARCH's branch — `_TrySearchTarget`,
      // the unit's attack trigger — so the enemy on her tile casts it too)
      assert.ok(h.runUntil(() => u.skill.active, 5), id);
      h.step();
      check(u, b);
      const n0 = atkHits(h, u).length;
      h.run(3);
      assert.ok(atkHits(h, u).length > n0, `${id} attacks during the skill`);
      approx(u.skill.timeLeft + 3 + h.b.dt, d.skill.duration, 0.2);
      h.runUntil(() => !u.skill.active, d.skill.duration + 1);
      h.step();
      approx(u.s.atk, atk0, 1e-6, `${id} back`);
      done(h);
    }
  }
});

test('3_14 初雪 S1 传音回响: 2 targets, enemies in range ASPD + attack_speed while it runs', () => {
  for (const id of BOTH('chess_char_3_14_a')) {
    const b = SB(id, 'skchr_slbell_1');
    const h = makeBattle({ defs: { enemies: { enemy_e1: dummy('enemy_e1'), enemy_e2: dummy('enemy_e2'), enemy_e3: dummy('enemy_e3') } }, timeLimit: 60, hooks: ['attack'], captureNoisy: true,
      units: [U(id, 'skchr_slbell_1', 10, 4)], enemies: [{ key: 'enemy_e1', pos: [10, 5] }, { key: 'enemy_e2', pos: [10, 6] }, { key: 'enemy_e3', pos: [9, 5] }] });
    const u = h.unit(id);
    h.run(0.5);
    fill(u);
    assert.ok(h.runUntil(() => u.skill.active, 5));
    h.step();
    for (const e of h.enemies()) approx(e.s.aspd, e.base.aspd + b.attack_speed);
    const shown = () => h.eventsOf('status').filter((x) => x[2] === `slbell_s_1[aura]:${u.id}`).map((x) => [x[1], x[3]]);
    assert.deepEqual(shown(), h.enemies().map((e) => [e.id, 1]), 'its buff is shown (render/fxstatus.js namedSpec)');
    h.run(2);
    const sa = h.hooksOf('attack').filter((c) => c.attacker === u && c.isSkill);
    assert.ok(sa.length >= 1 && sa.every((c) => c.targets.length === b['attack@max_target']));
    h.runUntil(() => !u.skill.active, 30);
    h.step();
    for (const e of h.enemies()) approx(e.s.aspd, e.base.aspd, 1e-6, 'restored');
    assert.deepEqual(shown().slice(3).sort(), h.enemies().map((e) => [e.id, 0]).sort(), 'shown to its end, once');
    done(h);
  }
});

test('3_17 流星 S1 碎甲击: next attack ×atk_scale and the target DEF − for `duration` s', () => {
  for (const id of BOTH('chess_char_3_17_a')) {
    const b = SB(id, 'skchr_shotst_1');
    const h = makeBattle({ defs: { enemies: { enemy_d: dummy('enemy_d', { def: 200 }) }, chess: noGarrison(id) }, timeLimit: 60, hooks: ['damaged'], captureNoisy: true,
      units: [U(id, 'skchr_shotst_1', 10, 4)], enemies: [{ key: 'enemy_d', pos: [10, 6] }] });
    const u = h.unit(id);
    assert.ok(h.runUntil(() => u.skill.activations === 1 && !u.skill._spell, 30));
    assert.ok(h.runUntil(() => atkHits(h, u, true).length > 0, 5));
    h.run(0.3);
    const e = h.enemy('enemy_d');
    const sk = atkHits(h, u, true);
    assert.equal(sk.length, 1);
    approx(sk[0].amount, u.s.atk * b.atk_scale - 200 * (1 + b.def));   // (its own cut is on first: active_buffs_first.test.js)
    const shredOf = () => e.buffs.find((x) => x.key.startsWith('skill:shotst_shred')), shred = shredOf();
    assert.ok(shred);
    approx(e.s.def, 200 * (1 + b.def));
    h.run(b.duration + 0.5);
    if (!shredOf()) approx(e.s.def, 200, 1e-6, 'expired');
    done(h);
  }
});

test('3_18 忍冬 S1 小施惩戒: next attack + extra arts, +DP as that attack starts; S2 坠刃拷问: +DP, ≤6 in its range, 停顿, then stun if already 停顿', () => {
  for (const id of BOTH('chess_char_3_18_a')) {
    const b1 = SB(id, 'skchr_vulpis_1');
    const h = makeBattle({ defs: { enemies: { enemy_d: dummy('enemy_d') } }, timeLimit: 60, hooks: ['damaged'], captureNoisy: true, flags: { dpPerSec: 0 },
      units: [U(id, 'skchr_vulpis_1', 10, 4)], enemies: [{ key: 'enemy_d', pos: [10, 4] }] });
    const u = h.unit(id), p = h.b.getPlayer('p1');
    h.run(0.5);
    const dp0 = p.dp;
    fill(u);
    assert.equal(u.skill.charges, LD(id, 'skchr_vulpis_1').skill.maxCharges);
    // vulpis_s_1[cost] is a BuffToOwner on ON_CAST_START: the DP as the attack the cast took over starts, before its hit
    // (the kit's onCastStart — docs/rules/sim.md 「즉발 스킬의 시전」 대체 시전의 시작 효과)
    assert.ok(h.runUntil(() => !!u.swing?.isSkill, 5), 'her next attack goes out as the skill');
    approx(p.dp, dp0 + b1.cost);
    assert.equal(tagged(h, 'vulpisPunish', u).length, 0, 'the DP before the hit');
    assert.ok(h.runUntil(() => tagged(h, 'vulpisPunish', u).length >= 1, 5));
    const x = tagged(h, 'vulpisPunish', u)[0];
    assert.equal(x.type, 'arts');
    approx(x.amount, u.s.atk * b1.extra_damage_ratio);
    approx(p.dp, dp0 + b1.cost * tagged(h, 'vulpisPunish', u).length);
    done(h);

    const b2 = SB(id, 'skchr_vulpis_2');
    const d2 = LD(id, 'skchr_vulpis_2');
    const keys = ['enemy_e1', 'enemy_e2', 'enemy_e3', 'enemy_e4', 'enemy_e5', 'enemy_e6', 'enemy_e7'];
    // [0,3] (10,7) is inside 3-12 but not in her melee range: the cast needs no enemy next to her
    const g = makeBattle({ defs: { enemies: Object.fromEntries(keys.map((k) => [k, dummy(k)])) }, timeLimit: 60, hooks: ['damaged'], captureNoisy: true, flags: { dpPerSec: 0 },
      units: [U(id, 'skchr_vulpis_2', 10, 4)], enemies: [{ key: 'enemy_e1', pos: [10, 7] }] });
    const v = g.unit(id), gp = g.b.getPlayer('p1');
    g.run(0.5);
    assert.equal(atkHits(g, v).length, 0, 'nothing in her own range');
    const gdp = gp.dp;
    v.skill.gainSp(v.skill.spCost - v.skill.sp + 0.01, 'test'); // one charge
    assert.equal(v.skill.rule, 'DEFAULT');
    assert.ok(g.runUntil(() => v.skill.activations === 1 && !v.skill._spell, 1), 'rangeId 3-12: an enemy on the skill range (_DefaultTriggerSkill)');
    const first = g.b.time;
    g.strike(v);
    approx(gp.dp, gdp + b2.cost);
    const e1 = g.enemy('enemy_e1');
    const hit = tagged(g, 'vulpisTorture', v);
    assert.equal(hit.length, 1);
    approx(hit[0].amount, v.s.atk * b2.atk_scale);
    assert.ok(e1.findBuff('sluggish'));
    assert.ok(!e1.s.flags.stun, 'not 停顿 before: no stun');
    for (const [i, k] of keys.slice(1).entries()) g.spawn(k, { pos: [[9, 5], [11, 5], [10, 5], [10, 6], [11, 4], [9, 4]][i] });
    v.skill.gainSp(v.skill.spCost + 0.01, 'test', false, { ignoreLock: true });   // (inside her cast: only a forced gift lands)
    assert.ok(g.runUntil(() => v.skill.activations === 2 && !v.skill._spell, 4));
    assert.ok(g.b.time - first >= 2.2 - 1e-6, 'the next automatic cast waits the 10-pass block (≈ 2.2 s)');
    g.strike(v);
    const second = tagged(g, 'vulpisTorture', v).slice(1);
    assert.equal(second.length, b2.max_target, '≤ max_target enemies');
    if (second.some((c) => c.target === e1)) assert.ok(e1.s.flags.stun, 'already 停顿 ⇒ stunned');
    assert.equal(d2.skill.maxCharges, 2);
    done(g);
  }
});

test('3_19 伺夜 S1 领袖的呼唤 (自动触发, the pack on the field): +DP and one more “狼影” (≤ max)', () => {
  for (const id of BOTH('chess_char_3_19_a')) {
    const b = SB(id, 'skchr_vigil_1');
    const h = makeBattle({ defs: { chess: noGarrison(id) }, timeLimit: 60, flags: { dpPerSec: 0 }, units: [U(id, 'skchr_vigil_1', 10, 3)] });
    const u = h.unit(id), p = h.b.getPlayer('p1');
    assert.ok(u.skill.autoReplace, 'the engine casts it by its prefab\'s trigger (the pack check)');
    h.step();
    const w = u.trait.reinforcement;
    assert.equal(w.mem.wolves, 2);
    const dp0 = p.dp;
    fill(u);
    h.step();
    // not in the pack's first switch (the trigger wants vigil_wolf_t_1_enhance[born_override], made when the switch ends)
    assert.equal(u.skill.activations, 0, 'no cast while the fresh pack is in its switch — rules/sim.md 「비질(伺夜) 늑대 무리의 전환 1초」');
    assert.ok(h.runUntil(() => u.skill.activations === 1 && !u.skill._spell, 1.1), 'no enemy needed');
    assert.equal(w.findBuff(WOLF_BORN), null, 'cast once the switch has ended');
    out(h, u);
    approx(p.dp, dp0 + b.cost);
    assert.equal(w.mem.wolves, 3);
    assert.equal(w.s.blockCnt, 3);
    fill(u);
    assert.ok(h.runUntil(() => u.skill.activations === 2 && !u.skill._spell, 3), 'cast again once the last cast\'s action is over');
    out(h, u);
    assert.equal(w.mem.wolves, 3, 'capped');
    approx(p.dp, dp0 + 2 * b.cost);
    done(h);
  }
  // a 狼群 piece placed in the prep phase (content/tokens.js pack) gets the shadow too
  const id = 'chess_char_3_19_a';
  const g = makeBattle({ defs: { chess: noGarrison(id) }, timeLimit: 30, flags: { dpPerSec: 0 },
    units: [U(id, 'skchr_vigil_1', 12, 3, { uid: 1 }), { kind: 'token', tokenId: 'token_10028_vigil_wolf', ownerUid: 1, row: 11, col: 5, uid: 2 }] });
  const u = g.unit(1), piece = g.unit(2);
  g.step();
  assert.equal(u.trait.reinforcement, piece);
  const n0 = piece.mem.shadows, blk = piece.s.blockCnt;
  fill(u);
  assert.ok(g.runUntil(() => u.skill.activations === 1 && !u.skill._spell, 1.1));
  assert.equal(piece.findBuff(WOLF_BORN), null, 'the piece too: cast once its switch has ended');
  out(g, u);
  assert.equal(piece.mem.shadows, n0 + 1);
  assert.equal(piece.s.blockCnt, blk + 1);
  done(g);
});

test('3_19 伺夜 S1 领袖的呼唤: PRTS 备注 「仅场上存在狼群时可触发技能」 — no pack on the field in either form, no cast (the SP waits full, no DP)', () => {
  for (const id of BOTH('chess_char_3_19_a')) {
    const h = makeBattle({ defs: { chess: noGarrison(id) }, timeLimit: 60, flags: { dpPerSec: 0 }, units: [U(id, 'skchr_vigil_1', 10, 3)] });
    const u = h.unit(id), p = h.b.getPlayer('p1');
    h.run(1);
    const w = u.trait.reinforcement;
    assert.ok(w && w.alive, 'the pack stands');
    // withdrawn by a rule ('expired', as when it leaves with 伺夜): gone, not in its 战术点形态
    h.b.retreat(w, { reason: 'expired', permanent: true });
    assert.equal(w.removed, true);
    assert.equal(wolfTacticalPoint(w), null, 'no 战术点形态');
    const dp0 = p.dp;
    fill(u);
    h.run(2);
    assert.equal(u.skill.activations, 0, 'no pack, no cast');
    assert.ok(u.skill.ready, 'the SP waits full');
    approx(p.dp, dp0, 1e-9, 'no DP without the pack');
    done(h);
  }
});

// 狼群 战术点形态 (PRTS 伺夜 天赋 狼群领袖 备注, 狼群 召唤物信息 备注) — both packs: the 伺夜 kit's own pack (no board piece) and
// the 狼群 piece placed in the prep phase (content/tokens.js wolfPack, adopted by the kit)
const WOLF = 'token_10028_vigil_wolf';
/** The 狼影 recovery time from the data: the token's 狼群领袖 talent interval. */
const WOLF_IV = (id) => ds.getToken(WOLF, id).talents.find((t) => t.bb['vigil_wolf_t_1_enhance[trigger].interval'] != null).bb['vigil_wolf_t_1_enhance[trigger].interval'];
/** 伺夜 `id` (skill `skillId`, default S3 when null) with the kit's pack, or with a prep-placed 狼群 piece (uid 2). */
const vigilUnits = (id, skillId, piece) => {
  const sk = skillId ? { skillIndex: IDX(id, skillId) } : {};
  return piece
    ? [{ chessId: id, row: 12, col: 3, uid: 1, ...sk }, { kind: 'token', tokenId: WOLF, ownerUid: 1, row: 11, col: 5, uid: 2 }]
    : [{ chessId: id, row: 10, col: 3, uid: 1, ...sk }];
};
const close = (a, b, tol, msg) => assert.ok(Math.abs(a - b) <= tol, `${msg}: ${a} ≈ ${b}`);
const silence = (h, u, on) => (on ? h.b.addBuff(u, { key: 'test:silence', flags: { silence: true } }) : h.b.removeBuff(u, 'test:silence'));
/**
 * The pack's switch casts so far: the sim's 'wolfSwitch' (its cast effect vigil_token_start plays then, render/fxgame.js
 * packEvent; docs/rules/fx.md 「伺夜 늑대 무리」) — at each deployment and as a return starts, 1 s before it stands.
 */
const formsOf = (h, w) => h.eventsOf('fx').filter((e) => e[4]?.id === w.id && 'form' in e[4]).map((e) => e[4].form); // its model's (render/units.js waitForms)
const switches = (h, w) => h.eventsOf('fx').filter((e) => e[1] === 'wolfSwitch' && e[4]?.id === w.id).length;

test('3_19 伺夜 狼群 战术点形态: the fatal hit on the last 狼影 — out of the fight for the 狼影 interval (data) and its 1 s switch, then back on its tile at full HP with one 狼影 and a fresh cycle (kit pack and prep piece)', () => {
  for (const id of BOTH('chess_char_3_19_a')) for (const piece of [false, true]) {
    const iv = WOLF_IV(id), tag = `${id} ${piece ? 'piece' : 'kit pack'}`;
    assert.equal(iv, 25, '25 s on both chess (data)');
    const h = makeBattle({ defs: { enemies: { enemy_d: dummy('enemy_d', { atk: 0 }) }, chess: noGarrison(id) }, timeLimit: 120, hooks: ['attack'], flags: { dpPerSec: 0 },
      units: vigilUnits(id, null, piece), enemies: [{ key: 'enemy_d', pos: piece ? [11, 5] : [9, 3], time: 0.5 }] });
    h.run(2);
    const u = h.unit(1), w = u.trait.reinforcement, e = h.enemy('enemy_d');
    if (piece) assert.equal(w, h.unit(2), `${tag}: the piece is the pack`);
    else assert.ok(w && w.defId === WOLF && w.uid == null, `${tag}: the kit's own pack`);
    assert.equal(e.blockedBy, w, `${tag}: blocks`);
    const tile = [w.tileR, w.tileC];
    h.b.dealDamage(null, w, { amount: 1e9, type: 'true' });
    assert.ok(w.alive && wolfShadows(w) === 1, `${tag}: one 狼影 lost, still standing`);
    h.b.dealDamage(null, w, { amount: 1e9, type: 'true' });
    const t0 = h.b.time;
    assert.equal(w.alive, false, `${tag}: out of the fight`);
    assert.ok(wolfTacticalPoint(w), `${tag}: 战术点形态`);
    assert.equal(w.removed, false, `${tag}: kept, not removed`);
    assert.equal(wolfShadows(w), 0, `${tag}: 狼影 0`);
    assert.equal(w.form, 'Recharge', `${tag}: its model waits in Recharge`);
    assert.equal(u.trait.reinforcement, w, `${tag}: still his 援军`);
    assert.ok(h.b.isReservedTile(tile[0], tile[1]), `${tag}: its tile stays taken`);
    assert.deepEqual(w.blocking, [], `${tag}: no block`);
    assert.notEqual(e.blockedBy, w);
    const bites0 = h.hooksOf('attack').filter((c) => c.attacker === w).length, sw0 = switches(h, w);
    h.run(iv - 0.5);
    assert.equal(w.alive, false, `${tag}: still in its 战术点形态 (not back after the token's 10 s redeploy time)`);
    assert.equal(h.hooksOf('attack').filter((c) => c.attacker === w).length, bites0, `${tag}: no attack`);
    assert.notEqual(e.blockedBy, w, `${tag}: blocks nothing`);
    assert.equal(switches(h, w), sw0, `${tag}: no switch yet`);
    // vigil_wolf_t_1[trigger] casts vigil_wolf_switch after the interval: it stands when its `_preDelay` (1 s) ends
    h.run(1);
    assert.equal(w.alive, false, `${tag}: still switching`);
    assert.equal(switches(h, w), sw0 + 1, `${tag}: its switch cast started (vigil_token_start)`);
    assert.equal(w.form, 'rise_Default', `${tag}: rising on its clip`);
    assert.ok(h.runUntil(() => w.alive, 1), `${tag}: back`);
    assert.deepEqual([w.form ?? null, ...formsOf(h, w)], [null, 'Recharge', 'rise_Default'], `${tag}: the model's forms on its fx`);
    assert.equal(switches(h, w), sw0 + 1, `${tag}: the return's deploy is no second switch`);
    close(h.b.time - t0, iv + 1, 0.1, `${tag}: after the 狼影 interval and its switch`);
    assert.equal(w.findBuff(WOLF_BORN), null, `${tag}: a return spent its switch in the 战术点形态`);
    assert.equal(wolfTacticalPoint(w), null);
    assert.deepEqual([w.tileR, w.tileC], tile, `${tag}: on its tile`);
    assert.equal(w.hp, w.s.maxHp, `${tag}: full HP`);
    assert.equal(wolfShadows(w), 1, `${tag}: one 狼影`);
    assert.equal(w.s.blockCnt, 1);
    assert.equal(u.trait.reinforcement, w, `${tag}: the same pack`);
    // a fresh 狼影 cycle: the next one an interval after the return
    const t1 = h.b.time;
    h.run(iv - 0.5);
    assert.equal(wolfShadows(w), 1, `${tag}: no 狼影 before a full interval`);
    assert.ok(h.runUntil(() => wolfShadows(w) === 2, 1), `${tag}: the next 狼影`);
    close(h.b.time - t1, iv, 0.1, `${tag}: one interval after the return`);
    done(h);
  }
});

test('3_19 伺夜 狼群: each deployment starts in its switch out of Recharge — 1 s with no block, no target, no attack (vigil_wolf_state_1 → vigil_wolf_switch `_preDelay`), its 狼影 cycle from the end of it (kit pack and prep piece)', () => {
  for (const id of BOTH('chess_char_3_19_a')) for (const piece of [false, true]) {
    const iv = WOLF_IV(id), tag = `${id} ${piece ? 'piece' : 'kit pack'}`;
    const h = makeBattle({ defs: { enemies: { enemy_d: dummy('enemy_d', { atk: 0 }) }, chess: noGarrison(id) }, timeLimit: 120, hooks: ['attack'], flags: { dpPerSec: 0 },
      units: vigilUnits(id, null, piece), enemies: [{ key: 'enemy_d', pos: piece ? [11, 5] : [9, 3], time: 0 }] });
    h.step();
    const u = h.unit(1), w = u.trait.reinforcement, e = h.enemy('enemy_d');
    assert.ok(w && w.alive, `${tag}: deployed`);
    const born = w.findBuff(WOLF_BORN);
    assert.ok(born, `${tag}: in its switch`);
    assert.equal(switches(h, w), 1, `${tag}: its switch cast at the deployment (vigil_token_start)`);
    for (const f of ['noBlock', 'untargetable', 'invulnerable', 'disarm']) assert.equal(w.hasFlag(f), true, `${tag}: ${f} during the switch`);
    h.run(0.8);
    assert.notEqual(e.blockedBy, w, `${tag}: blocks nothing during its switch`);
    assert.equal(h.hooksOf('attack').filter((c) => c.attacker === w).length, 0, `${tag}: no bite during its switch`);
    assert.ok(h.runUntil(() => !w.findBuff(WOLF_BORN), 0.5), `${tag}: the switch ends`);
    close(h.b.time - w.deployedAt, 1, 0.05, `${tag}: 1 s`);
    assert.ok(h.runUntil(() => e.blockedBy === w, 1), `${tag}: blocks after it`);
    assert.equal(wolfShadows(w), 2);
    assert.ok(h.runUntil(() => wolfShadows(w) === 3, iv + 2), `${tag}: the next 狼影`);
    close(h.b.time - w.deployedAt, iv + 1, 0.1, `${tag}: an interval after the switch ends`);
    done(h);
  }
});

test('3_19 伺夜 S1 领袖的呼唤 by the pack\'s state (PRTS 备注 ①②③): +cost DP each cast; ② +1 狼影 (own cycle untouched), ③ at the maximum HP to max, ① from the 战术点形态 back after its 1 s switch with one 狼影 and a fresh cycle — a stale return timer never revives it (kit pack and prep piece)', () => {
  for (const id of BOTH('chess_char_3_19_a')) for (const piece of [false, true]) {
    const b = SB(id, 'skchr_vigil_1'), iv = WOLF_IV(id), tag = `${id} ${piece ? 'piece' : 'kit pack'}`;
    const h = makeBattle({ defs: { chess: noGarrison(id) }, timeLimit: 120, flags: { dpPerSec: 0 }, units: vigilUnits(id, 'skchr_vigil_1', piece) });
    const u = h.unit(1), p = h.b.getPlayer('p1');
    h.step();
    const w = u.trait.reinforcement;
    assert.ok(w && w.alive && (!piece || w === h.unit(2)), tag);
    silence(h, u, true); // casts only when the test asks (the SP refills in 24–27 s)
    // (its effects — DP and the pack's — come as his Skill1 swing starts: skchr_vigil_1's BuffToOwner acts on ON_CAST_START,
    // not at the swing's end; `atStart` runs then)
    const cast = (/** @type {(() => void) | undefined} */ atStart) => {
      const n0 = u.skill.activations, dp0 = p.dp;
      silence(h, u, false);
      fill(u);
      h.step();
      assert.ok(h.runUntil(() => !!u.swing?.replace, 3), `${tag}: his next attack goes out as the cast`);
      approx(p.dp, dp0 + b.cost, 1e-9, `${tag}: +cost DP as the swing starts`);
      atStart?.();
      out(h, u);
      silence(h, u, true);
      assert.equal(u.skill.activations, n0 + 1, `${tag}: cast`);
      approx(p.dp, dp0 + b.cost, 1e-9, `${tag}: +cost DP`);
    };
    // ② below the maximum, 5 s into the pack's cycle: one more 狼影; its own next one still comes an interval after its
    // first switch ends (deploy + 1 s + interval)
    assert.equal(wolfShadows(w), 2);
    h.run(5);
    cast();
    assert.equal(wolfShadows(w), 3, `${tag} ②: +1 狼影`);
    assert.equal(w.s.blockCnt, 3);
    h.b.dealDamage(null, w, { amount: 1e9, type: 'true' });
    assert.equal(wolfShadows(w), 2);
    assert.ok(h.runUntil(() => wolfShadows(w) === 3, iv), `${tag} ②: the pack's own 狼影`);
    close(h.b.time - w.deployedAt, iv + 1, 0.1, `${tag} ②: on the cycle from its deployment's switch, not from the cast`);
    // ③ at the maximum: the pack's HP back to max, the count unchanged
    w.hp = w.s.maxHp * 0.3;
    cast();
    assert.equal(wolfShadows(w), 3, `${tag} ③: still at the maximum`);
    assert.equal(w.hp, w.s.maxHp, `${tag} ③: HP to max`);
    // ① in its 战术点形态: its switch at once (vigil_s_1[enhance] CheckFirstRallyPointMode), back 1 s later with one 狼影,
    // full HP, a fresh cycle
    for (let i = 0; i < 3; i++) h.b.dealDamage(null, w, { amount: 1e9, type: 'true' });
    assert.ok(!w.alive && wolfTacticalPoint(w), `${tag}: 战术点形态`);
    h.run(3);
    assert.equal(w.alive, false, `${tag}: waits in its 战术点形态 without a cast`);
    const sw0 = switches(h, w);
    cast(() => {
      const tCast = h.b.time;
      assert.equal(w.alive, false, `${tag} ①: switching`);
      assert.equal(switches(h, w), sw0 + 1, `${tag} ①: its switch cast at once (vigil_token_start)`);
      assert.ok(h.runUntil(() => w.alive, 1.5), `${tag} ①: back`);
      close(h.b.time - tCast, 1, 0.05, `${tag} ①: after the switch's 1 s from the Skill1 swing's start`);
    });
    assert.equal(wolfTacticalPoint(w), null);
    assert.equal(wolfShadows(w), 1, `${tag} ①: one 狼影`);
    assert.equal(w.hp, w.s.maxHp, `${tag} ①: full HP`);
    assert.equal(u.trait.reinforcement, w, `${tag} ①: the same pack`);
    const tUp = h.b.time;
    assert.ok(h.runUntil(() => wolfShadows(w) === 2, iv + 1), `${tag} ①: the next 狼影`);
    close(h.b.time - tUp, iv, 0.1, `${tag} ①: a fresh cycle from the return`);
    // a stale timer: down, back by S1 3 s later, down again 2 s after that — the first form's return time passes
    // without reviving it; it comes back an interval after the second knock-out
    for (let i = 0; i < 2; i++) h.b.dealDamage(null, w, { amount: 1e9, type: 'true' });
    assert.ok(wolfTacticalPoint(w));
    const tDown = h.b.time;
    h.run(3);
    cast();
    assert.ok(h.runUntil(() => w.alive, 1.5));
    h.run(2);
    h.b.dealDamage(null, w, { amount: 1e9, type: 'true' });
    assert.ok(wolfTacticalPoint(w), `${tag}: 战术点形态 again`);
    const tDown2 = h.b.time;
    h.run(tDown + iv + 1.5 - h.b.time);
    assert.equal(w.alive, false, `${tag}: the cancelled return does not revive it`);
    assert.ok(h.runUntil(() => w.alive, 7), `${tag}: back`);
    close(h.b.time - tDown2, iv + 1, 0.1, `${tag}: an interval and its switch after the second knock-out`);
    done(h);
  }
});

test('3_19 伺夜 狼群: a 撤退 also ends in the 战术点形态 (狼影 0); 伺夜 leaving ends the form without a return — his redeploy brings a fresh pack; a standing pack leaves with him, no 战术点形态 (kit pack and prep piece)', () => {
  const id = 'chess_char_3_19_a', iv = WOLF_IV(id);
  for (const piece of [false, true]) {
    const tag = piece ? 'piece' : 'kit pack';
    const h = makeBattle({ defs: { chess: noGarrison(id) }, timeLimit: 120, flags: { dpPerSec: 0 }, units: vigilUnits(id, null, piece) });
    h.step();
    const u = h.unit(1), w = u.trait.reinforcement;
    assert.equal(wolfShadows(w), 2);
    // a manual 撤退 (battle.retreat's default reason; no sim path withdraws the pack so today)
    h.b.retreat(w);
    assert.ok(!w.alive && wolfTacticalPoint(w), `${tag}: 撤退 ⇒ 战术点形态`);
    assert.equal(wolfShadows(w), 0, `${tag}: 狼影 0`);
    // 伺夜 leaves: the form ends there, no return
    h.b.dealDamage(null, u, { amount: 1e9, type: 'true' });
    assert.equal(u.alive, false);
    assert.equal(wolfTacticalPoint(w), null, `${tag}: the form ends with 伺夜`);
    assert.deepEqual([w.form, ...formsOf(h, w)], [null, 'Recharge', null], `${tag}: its waiting model goes`);
    h.run(iv + 2);
    assert.equal(w.alive, false, `${tag}: no return without 伺夜`);
    // his redeploy: a fresh pack with the initial 狼影
    assert.ok(h.b.redeploy(u, { free: true }));
    h.step();
    const w2 = u.trait.reinforcement;
    assert.ok(w2 && w2.alive, `${tag}: a pack with him`);
    assert.equal(wolfShadows(w2), 2, `${tag}: the initial 狼影`);
    assert.equal(h.b.allyUnits.filter((t) => t.alive && t.defId === WOLF).length, 1, `${tag}: one pack`);
    // a standing pack leaves with him ('expired'): gone, no 战术点形态
    h.b.dealDamage(null, u, { amount: 1e9, type: 'true' });
    assert.equal(w2.alive, false);
    assert.equal(wolfTacticalPoint(w2), null, `${tag}: no 战术点形态 when it leaves with 伺夜`);
    assert.equal(w2.removed, true);
    done(h);
  }
});

test('3_19 伺夜 S2 领袖的馈赠: +DP, its next attack ×atk_scale and the pack recovers HP as it bites, a kill by it pays +DP', () => {
  for (const id of BOTH('chess_char_3_19_a')) {
    const b = SB(id, 'skchr_vigil_2');
    const h = makeBattle({ defs: { enemies: { enemy_d: dummy('enemy_d') }, chess: noGarrison(id) }, timeLimit: 60, hooks: ['damaged', 'attack'], captureNoisy: true, flags: { dpPerSec: 0 },
      units: [U(id, 'skchr_vigil_2', 10, 3)], enemies: [{ key: 'enemy_d', pos: [9, 3], time: 0.5 }] });
    const u = h.unit(id), p = h.b.getPlayer('p1');
    h.run(2);
    const w = u.trait.reinforcement, e = h.enemy('enemy_d');
    assert.equal(e.blockedBy, w);
    // (the pack holds its bites through the cast: one on its way, or begun while his cast waits for his attack, lands with the gift)
    h.b.addBuff(w, { key: 'test:hold', flags: { disarm: true } });
    w.hp = w.s.maxHp * 0.5;
    const dp0 = p.dp;
    fill(u);
    assert.ok(h.runUntil(() => u.skill.activations === 1 && !u.skill._spell, 3));
    out(h, u);
    approx(p.dp, dp0 + b.cost);
    // (2026-10-21) the client's vigil_wolf_s_2 heals on its Attack's cast on target: nothing at the cast, the gifted bite heals
    approx(w.hp, w.s.maxHp * 0.5, 1e-6, 'no heal at the cast');
    h.b.addBuff(u, { key: 'test:disarm', flags: { disarm: true } });
    h.b.removeBuff(w, 'test:hold');
    const n0 = h.hooksOf('attack').length;
    assert.ok(h.runUntil(() => h.hooksOf('attack').slice(n0).some((c) => c.attacker === w), 6));
    approx(w.hp, w.s.maxHp * (0.5 + b['vigil_wolf_s_2.hp_ratio']), 1e-6, 'healed by the gifted bite');
    assert.ok(h.runUntil(() => h.hooksOf('attack').slice(n0).filter((c) => c.attacker === w).length >= 2, 6));
    approx(w.hp, w.s.maxHp * (0.5 + b['vigil_wolf_s_2.hp_ratio']), 1e-6, 'once');
    const bites = h.hooksOf('attack').slice(n0).filter((c) => c.attacker === w);
    const dmgOf = (a) => h.hooksOf('damaged').filter((c) => c.source === w && c.dmg?.isAttack && c.dmg.attackId === a);
    const ids = [...new Set(h.hooksOf('damaged').filter((c) => c.source === w && c.dmg?.isAttack).map((c) => c.dmg.attackId))].filter((a) => a > 0).slice(-bites.length);
    const first = dmgOf(ids[0]), second = dmgOf(ids[1]);
    assert.equal(first.length, w.mem.wolves);
    for (const c of first) approx(c.amount, w.s.atk * b['vigil_wolf_s_2.atk_scale'], 1e-6, 'empowered bite');
    for (const c of second) approx(c.amount, w.s.atk, 1e-6, 'one attack only');
    done(h);

    // kill by the empowered attack ⇒ +cost DP
    const g = makeBattle({ defs: { enemies: { enemy_d: dummy('enemy_d') }, chess: noGarrison(id) }, timeLimit: 60, flags: { dpPerSec: 0 },
      units: [U(id, 'skchr_vigil_2', 10, 3)], enemies: [{ key: 'enemy_d', pos: [9, 3], time: 0.5 }] });
    const v = g.unit(id), gp = g.b.getPlayer('p1');
    g.run(2);
    const gw = v.trait.reinforcement;
    g.b.addBuff(gw, { key: 'test:hold', flags: { disarm: true } });   // (the gifted bite is the one that kills)
    fill(v);
    assert.ok(castNow(v.skill, 'test'));
    out(g, v);   // (缴械 would hold the cast: it goes out as his attack)
    g.b.addBuff(v, { key: 'test:disarm', flags: { disarm: true } }); // (his own shots must not take the kill)
    const gdp = gp.dp;
    const ge = g.enemy('enemy_d');
    ge.hp = 1;
    g.b.removeBuff(gw, 'test:hold');
    assert.ok(g.runUntil(() => !ge.alive, 5));
    approx(gp.dp, gdp + b['vigil_wolf_s_2.cost'], 1e-6, 'kill bonus');
    done(g);
  }
});

test('3_19 伺夜 S2 领袖的馈赠 (自动触发): no enemy needed — cast at full SP while the pack is on the field and holds no unused gift (PRTS 备注), in its 战术点形态 too [ASSUMED: S1\'s words] — the DP at once, the gift kept for the returning pack (kit pack and prep piece)', () => {
  for (const id of BOTH('chess_char_3_19_a')) for (const piece of [false, true]) {
    const b = SB(id, 'skchr_vigil_2'), tag = `${id} ${piece ? 'piece' : 'kit pack'}`;
    const h = makeBattle({ defs: { chess: noGarrison(id) }, timeLimit: 60, flags: { dpPerSec: 0 }, units: vigilUnits(id, 'skchr_vigil_2', piece) });
    const u = h.unit(1), p = h.b.getPlayer('p1');
    h.run(1);
    const w = u.trait.reinforcement;
    assert.ok(w && w.alive, `${tag}: the pack stands`);
    const dp0 = p.dp;
    fill(u);
    assert.ok(h.runUntil(() => u.skill.activations === 1 && !u.skill._spell, 1), `${tag}: cast with nobody on the field`);
    out(h, u);
    approx(p.dp, dp0 + b.cost, 1e-6, '+cost DP with his next attack');
    assert.ok(w.mem.vigilGift, 'the pack holds the gift for its next attack');
    fill(u);
    h.run(3);
    assert.equal(u.skill.activations, 1, '"狼群未获得此技能的充能时可触发": no second cast while the gift is unused');
    // the gift spent (as by a bite), the pack in its 战术点形态: the cast fires there too (its 备注 uses S1's words, which count
    // that form — [ASSUMED]; until 0.2.0 it waited for the pack): +cost DP at once, the gift waits on the pack
    w.mem.vigilGift = null;
    for (let i = 0; i < 10 && w.alive; i++) h.b.dealDamage(null, w, { amount: 1e9, type: 'true' }); // a wolf is lost per KO
    assert.ok(wolfTacticalPoint(w), `${tag}: 战术点形态`);
    const dp1 = p.dp;
    assert.ok(h.runUntil(() => u.skill.activations === 2 && !u.skill._spell, 0.5), `${tag}: cast while the pack is in its 战术点形态`);
    out(h, u);
    approx(p.dp, dp1 + b.cost, 1e-6, `${tag}: +cost DP with his next attack`);
    assert.ok(w.mem.vigilGift && !w.alive, `${tag}: the gift waits on the pack`);
    fill(u);
    h.run(3);
    assert.equal(u.skill.activations, 2, `${tag}: no second cast while that gift is unused`);
    assert.ok(h.runUntil(() => w.alive, WOLF_IV(id)), `${tag}: the pack is back`);
    assert.ok(w.mem.vigilGift, `${tag}: the returned pack holds the gift for its next attack`);
    done(h);
  }
});

test('3_19 伺夜 精锐 module TAC-Y: ×165 % on pack-blocked enemies; "援军阻挡的敌人更容易受到我方的攻击" = those enemies taunt +1 (not the pack); TAC-X guard not applied', () => {
  const id = 'chess_char_3_19_b', mod = 'uniequip_003_vigil';
  const tb = ds.getChess(id, { moduleId: mod }).traitBb;
  const h = makeBattle({ defs: { enemies: { enemy_h: dummy('enemy_h', { atk: 400, bat: 1 }) }, chess: noGarrison(id) }, timeLimit: 60, hooks: ['damaged'], captureNoisy: true, flags: { dpPerSec: 0 },
    units: [{ chessId: id, row: 10, col: 3, moduleId: mod }], enemies: [{ key: 'enemy_h', pos: [9, 3], time: 0.5 }] });
  const u = h.unit(id);
  h.run(3);
  const w = u.trait.reinforcement, e = h.enemy('enemy_h');
  assert.equal(e.blockedBy, w);
  approx(w.s.taunt, w.base.tauntLevel ?? 0, 1e-9, 'the pack itself keeps its taunt level');
  assert.equal(e.s.taunt, 1, 'the enemy it blocks: taunt_level +1');
  approx(atkHits(h, u, false).at(-1).amount, u.s.atk * tb.atk_scale, 1e-6, 'trait ×1.65');   // (the first shot may land before the pack blocks it)
  const taken = h.hooksOf('damaged').find((c) => c.target === w && c.source === e);
  approx(taken.amount, 400 - w.s.def, 1e-6, 'no TAC-X damage cut');
  // released (the pack is withdrawn) ⇒ the mark goes away
  h.b.retreat(w, { reason: 'expired', permanent: true });
  h.run(0.5);
  assert.equal(e.s.taunt || 0, 0, 'no mark once no longer blocked by the pack');
  done(h);

  // operators pick the pack-blocked enemy over one nearer to the goal (a prep-placed 狼群 piece run by tokens.js);
  // the default TAC-X marks nothing
  for (const m of [mod, null]) {
    const g = makeBattle({ defs: { enemies: { enemy_h: dummy('enemy_h'), enemy_o: dummy('enemy_o') }, chess: noGarrison(id) }, timeLimit: 60, hooks: ['attack'], captureNoisy: true, flags: { dpPerSec: 0 },
      units: [{ chessId: id, row: 10, col: 4, uid: 1, ...(m ? { moduleId: m } : {}) }, { kind: 'token', tokenId: 'token_10028_vigil_wolf', ownerUid: 1, row: 9, col: 6, uid: 2 }],
      enemies: [{ key: 'enemy_h', pos: [9, 6], time: 0.5 }, { key: 'enemy_o', pos: [9, 5], time: 0.5 }] });
    const v = g.unit(1), piece = g.unit(2);
    g.run(3);
    const eh = g.enemy('enemy_h'), eo = g.enemy('enemy_o');
    assert.equal(v.trait.reinforcement, piece);
    assert.equal(eh.blockedBy, piece);
    assert.ok(g.b.remainingDistance(eo) < g.b.remainingDistance(eh), 'the other enemy is nearer to the goal');
    // (her first shot comes before the pack's block search of that step: the ones after it)
    const shots = g.hooksOf('attack').filter((c) => c.attacker === v).slice(1);
    assert.ok(shots.length >= 2);
    const want = m ? eh : eo;
    assert.ok(shots.every((c) => c.targets[0] === want), `${m ?? 'TAC-X'}: 伺夜 shoots ${want.defId}`);
    done(g);
  }
});

test('3_21 空弦 S1 箭矢·散逸: next attack ×atk_scale + up to 3 other enemies around × atk_scale_2', () => {
  for (const id of BOTH('chess_char_3_21_a')) {
    const b = SB(id, 'skchr_archet_1');
    const keys = ['enemy_e1', 'enemy_e2', 'enemy_e3', 'enemy_e4', 'enemy_e5'];
    const h = makeBattle({ defs: { enemies: Object.fromEntries(keys.map((k) => [k, dummy(k)])), chess: noGarrison(id) }, timeLimit: 60, hooks: ['damaged', 'attack'], captureNoisy: true,
      units: [U(id, 'skchr_archet_1', 10, 3)],
      enemies: [{ key: 'enemy_e1', pos: [10, 6] }, { key: 'enemy_e2', pos: [9, 6] }, { key: 'enemy_e3', pos: [11, 6] }, { key: 'enemy_e4', pos: [10, 7] }, { key: 'enemy_e5', pos: [9, 7] }] });
    const u = h.unit(id);
    assert.ok(h.runUntil(() => u.skill.activations === 1 && !u.skill._spell, 30));
    // the scattered arrows (projectile_chr_archet_s1_2, the record's `scatter`) leave the reached enemy as the main arrow hits
    // and fly to theirs at 6 tiles/s: none has hit at the reach (docs/rules/sim.md 「투사체의 출발·도착 점」 키트가 직접 쏘는 투사체)
    assert.ok(h.runUntil(() => atkHits(h, u, true).length === 1, 5));
    assert.equal(tagged(h, 'archetScatter', u).length, 0, 'the scattered arrows fly before they hit (the record\'s `scatter`)');
    h.run(1);
    const main = atkHits(h, u, true);
    assert.equal(main.length, 1);
    approx(main[0].amount, u.s.atk * b.atk_scale);
    const sc = tagged(h, 'archetScatter', u);
    assert.equal(sc.length, b.max_target - 1);
    assert.ok(!sc.some((c) => c.target === main[0].target), 'other enemies');
    for (const c of sc) {
      approx(c.amount, u.s.atk * b.atk_scale_2);
      assert.ok(Math.hypot(c.target.x - main[0].target.x, c.target.y - main[0].target.y) <= 1.5 + 1e-9);
    }
    done(h);
  }
});

test('3_21 空弦 S1 scatter: the max_target nearest around the reach by position, in the 1.5 circle by collider overlap', () => {
  // official (docs/rules/sim.md 「투사체의 출발·도착 점」 키트가 직접 쏘는 투사체): projectile_chr_archet_s1's ScatteredProjectileHitBehaviour
  // — its NearestRangeSelector (max_target from the blackboard) over a PhysicsRange circle r 1.5 around the arrow's spot as it reached
  const id = 'chess_char_3_21_a';
  const b = SB(id, 'skchr_archet_1');
  assert.equal(b.max_target, 4);
  // her range is rows 9–11, cols 3–6 from (10, 3): the main enemy at col 6, the others placed beyond it (col ≥ 6.5) out of her reach
  const run = (spots) => {
    const keys = spots.map((_, i) => `enemy_o${i}`);
    const h = makeBattle({ defs: { enemies: Object.fromEntries(['enemy_m', ...keys].map((k) => [k, dummy(k)])), chess: noGarrison(id) }, timeLimit: 60, hooks: ['damaged', 'attack'], captureNoisy: true,
      units: [U(id, 'skchr_archet_1', 10, 3)], enemies: [{ key: 'enemy_m', pos: [10, 6] }, ...keys.map((key) => ({ key, pos: [1, 1] }))] });
    const u = h.unit(id);
    h.step();
    const m = h.enemy('enemy_m');
    keys.forEach((k, i) => { const e = h.enemy(k); e.x = m.x + spots[i][0]; e.y = m.y + spots[i][1]; });
    assert.ok(h.runUntil(() => u.skill.activations === 1 && !u.skill._spell, 30));
    h.run(2);   // (the scattered arrows fly 6 tiles/s from the reach)
    const main = atkHits(h, u, true);
    assert.equal(main.length, 1);
    assert.equal(main[0].target, m);
    const hit = new Set(tagged(h, 'archetScatter', u).map((c) => c.target.defId));
    done(h);
    return keys.filter((k) => hit.has(k)).map((k) => keys.indexOf(k));
  };
  // nearest three of the four in the circle: not the one at 1.55
  assert.deepEqual(run([[1, 0], [1, 1], [1, -1], [1.55, 0]]), [0, 1, 2]);
  // 1.55 from the reach is in the circle by its 0.1 collider (1.5 + 0.1), 1.65 is not
  assert.deepEqual(run([[1, 0], [1.55, 0], [1.65, 0]]), [0, 1]);
});

test('3_21 空弦 S2 箭矢·追猎 (charges): times hits on the target, then bounces with one hit fewer each time', () => {
  for (const id of BOTH('chess_char_3_21_a')) {
    const b = SB(id, 'skchr_archet_2');
    const d = LD(id, 'skchr_archet_2');
    const h = makeBattle({ defs: { enemies: { enemy_e1: dummy('enemy_e1'), enemy_e2: dummy('enemy_e2'), enemy_e3: dummy('enemy_e3') }, chess: noGarrison(id) }, timeLimit: 60, hooks: ['damaged'], captureNoisy: true,
      units: [U(id, 'skchr_archet_2', 10, 3)], enemies: [{ key: 'enemy_e1', pos: [10, 6] }, { key: 'enemy_e2', pos: [10, 7] }, { key: 'enemy_e3', pos: [10, 8] }] });
    const u = h.unit(id);
    assert.equal(u.skill.maxCharges, d.skill.maxCharges);
    h.run(0.5);
    u.skill.gainSp(u.skill.spCost - u.skill.sp + 0.01, 'test');
    assert.ok(h.runUntil(() => u.skill.activations === 1 && !u.skill._spell, 3));
    h.run(2);
    const hits = tagged(h, 'archetPursuit', u);
    const per = (k) => hits.filter((c) => c.target.defId === k).length;
    const first = hits[0].target.defId;
    assert.equal(per(first), b.times);
    const counts = ['enemy_e1', 'enemy_e2', 'enemy_e3'].map(per).sort((x, y) => y - x);
    assert.deepEqual(counts, [b.times, b.times - 1, b.times - 2], '5, 4, 3');
    for (const c of hits) approx(c.amount, u.s.atk * b.atk_scale);
    // the arrow's flights for the client: from her, then from each enemy it left ('volley' `from`)
    const ids = (k) => h.enemies().find((e) => e.defId === k)?.id ?? hits.find((c) => c.target.defId === k).target.id;
    const order = [...new Set(hits.map((c) => c.target.defId))].map(ids);
    const vol = h.eventsOf('fx').filter((e) => e[1] === 'volley' && e[4]?.id === u.id).map((e) => [e[4].from ?? null, ...e[4].targets]);
    assert.deepEqual(vol, [[null, order[0]], [order[0], order[1]], [order[1], order[2]]]);
    // official (docs/rules/sim.md 「투사체의 출발·도착 점」 키트가 직접 쏘는 투사체): an enemy's hits come 0.15 s apart
    // (`_perDamageInterval`), the bounce leaves at the first one and flies at the record's `bounce` (`_speedAfterFirstReach`)
    const bounce = u.def.shot.skills[1].bounce;
    assert.equal(bounce, 6, 'projectile_chr_archet_s2 `_speedAfterFirstReach` (tools/local-extract/enemy_projectiles.py movement)');
    const at = (k) => hits.filter((c) => c.target.defId === k).map((c) => c.t);
    for (const k of new Set(hits.map((c) => c.target.defId))) {
      const ts = at(k);
      for (let i = 1; i < ts.length; i++) assert.ok(ts[i] - ts[0] > 0.15 * i - 1e-9 && ts[i] - ts[0] < 0.15 * i + h.TICK + 1e-9, `${k}: hits ${ts.join(', ')} not 0.15 s apart`);
    }
    const firsts = [...new Set(hits.map((c) => c.target.defId))].map((k) => at(k)[0]);
    for (let i = 1; i < firsts.length; i++) {
      const fly = firsts[i] - firsts[i - 1];   // 1 tile between the dummies (no hit points: unit to unit)
      assert.ok(Math.abs(fly - 1 / bounce) <= 2 * h.TICK, `bounce ${i} flew ${fly} s, not 1 tile at ${bounce} tiles / s`);
    }
    assert.deepEqual(h.eventsOf('fx').filter((e) => e[1] === 'volley' && e[4]?.from != null).map((e) => e[4].speed), [bounce, bounce], 'the event carries the bounce speed (render/fxgame.js skillShotFx)');
    done(h);
  }
  // a lone target takes all the hits of the first volley only (no one to bounce to)
  const id = 'chess_char_3_21_a';
  const g = makeBattle({ defs: { enemies: { enemy_e1: dummy('enemy_e1') }, chess: noGarrison(id) }, timeLimit: 30, hooks: ['damaged'], captureNoisy: true,
    units: [U(id, 'skchr_archet_2', 10, 3)], enemies: [{ key: 'enemy_e1', pos: [10, 6] }] });
  const v = g.unit(id);
  g.run(0.5);
  v.skill.gainSp(v.skill.spCost - v.skill.sp + 0.01, 'test');
  assert.ok(g.runUntil(() => v.skill.activations === 1 && !v.skill._spell, 3));
  g.run(2);
  assert.equal(tagged(g, 'archetPursuit', v).length, SB(id, 'skchr_archet_2').times);
  done(g);
});

test('3_21 空弦 精锐 modules: MAR-X fly × and no ground ASPD; ISW-A (集成战略 only) no range bonus', () => {
  const id = 'chess_char_3_21_b';
  const x = ds.getChess(id, { moduleId: 'uniequip_003_archet' });
  const h = makeBattle({ defs: { enemies: { enemy_f: dummy('enemy_f', { motion: 'FLY' }), enemy_g: dummy('enemy_g') }, chess: noGarrison(id) }, timeLimit: 30, hooks: ['damaged'], captureNoisy: true,
    units: [{ chessId: id, row: 10, col: 4, moduleId: 'uniequip_003_archet' }], enemies: [{ key: 'enemy_f', pos: [10, 6] }, { key: 'enemy_g', pos: [10, 7] }] });
  const u = h.unit(id);
  h.run(3);
  const fl = atkHits(h, u, false).find((c) => c.target.defId === 'enemy_f');
  approx(fl.amount, u.s.atk * x.traitBb.atk_scale, 1e-6, 'MAR-X fly ×');
  assert.equal(u.findBuff('trait:archet_ground'), null, 'MAR-Y ground ASPD not installed');
  done(h);
  const g = makeBattle({ defs: { chess: noGarrison(id) }, timeLimit: 10, units: [{ chessId: id, row: 10, col: 4, moduleId: 'uniequip_004_archet' }] });
  const v = g.unit(id);
  g.step();
  assert.equal(v.s.rangeExtend, 0);
  assert.equal(v.rangeKeys.length, ds.getChess(id).rangeGrid.length);
  done(g);
});

test('忍冬 精锐 module SOL-Y: stats only (the initial deployment is free), no SOL-X block buff', () => {
  const id = 'chess_char_3_18_b', mod = 'uniequip_003_vulpis';
  const d = ds.getChess(id, { moduleId: mod });
  const h = makeBattle({ defs: { enemies: { enemy_d: dummy('enemy_d') } }, timeLimit: 20, flags: { dpPerSec: 0 },
    units: [{ chessId: id, row: 10, col: 4, moduleId: mod }], enemies: [{ key: 'enemy_d', pos: [10, 4] }] });
  const u = h.unit(id);
  const dp0 = h.b.getPlayer('p1').dp;
  h.run(2);
  assert.equal(u.base.atk, d.stats.atk);
  assert.equal(h.enemy('enemy_d').blockedBy, u);
  assert.equal(u.findBuff('trait:vulpis_block'), null);
  assert.ok(h.b.getPlayer('p1').dp >= dp0, 'no DP spent or refunded');
  done(h);
});
