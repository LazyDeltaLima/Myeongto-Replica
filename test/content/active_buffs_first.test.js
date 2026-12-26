// test/content/active_buffs_first.test.js — an ability's `_activeBuffs` (a projectile's `_buffData` too) are on the enemy before
// the damage of the same hit: the client's AbilityStandard.OnCastOnTarget and Projectile.ActionController.OnHitTarget attach the
// buffs, then run the damage. So a hit already meets the DEF / RES it cuts, the 脆弱 it gives and the RES of the 冻结 it makes
// (docs/rules/sim.md 「타격의 버프는 그 피해보다 먼저 붙는다」).
// Run: node --test test/content/active_buffs_first.test.js

import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { makeBattle, enemyRec, checkInvariants } from '../helpers/battleHarness.js';
import { ACT3, pieceRec } from '../helpers/seasonPieces.js';

const WHY = 'the hit\'s own buff comes before its damage (docs/rules/sim.md 「타격의 버프는 그 피해보다 먼저 붙는다」)';
const load = (f) => JSON.parse(fs.readFileSync(new URL(`../../data/${f}.json`, import.meta.url), 'utf8'));
const CHESS = load('chess'), UNITS = load('backups').units;
const dummy = enemyRec({ key: 'dummy', hp: 1e8, speed: 0, def: 1000, res: 50, atk: 0, mass: 0 });

/** The piece whose skill is `sid` with it picked, else the 自选 operator holding it, else the 规程 piece (`rec`: its record). */
const unitWith = (sid) => {
  for (const c of Object.values(CHESS)) for (const [skillIndex, k] of (c.skills ?? []).entries()) if ((k.skillId ?? k.id) === sid) return { chessId: c.chessId, skillIndex };
  for (const [charId, u] of Object.entries(UNITS)) for (const form of Object.values(u.forms ?? {})) {
    const skillIndex = (form.skills ?? []).findIndex((k) => k.skillId === sid);
    if (skillIndex >= 0) return { diy: { slot: 'chess_char_5_diy1_a', charId, skillIndex } };
  }
  for (const c of Object.values(ACT3.chess)) {
    const i = (c.skills ?? []).findIndex((k) => (k.skillId ?? k.id) === sid);
    if (i >= 0) return { chessId: c.chessId, rec: pieceRec(c.chessId, i) };
  }
  throw new Error(`no unit with ${sid}`);
};

/** What the enemy had on as the first hit of `sid` that `take` accepts was calculated (after every kit's handler of it). */
function firstHit(sid, take, prepare = () => {}) {
  const { rec, ...entry } = unitWith(sid);
  const h = makeBattle({ autoFinish: false, timeLimit: 900, defs: { enemies: { dummy }, ...(rec ? { chess: { [rec.chessId]: rec } } : {}) },
    flags: { dpPerSec: 0, dpMax: 999 }, units: [{ uid: 1, ...entry, row: 10, col: 5 }] });
  h.step();
  const u = h.unit(1), e = h.spawn('dummy', { pos: [10, 6] });
  assert.equal(u.skill.id, sid);
  h.step();
  prepare(h, u, e);
  let seen = null;
  h.b.on('hit', (c) => {
    if (seen || c.source !== u || c.target !== e || !take(c.dmg)) return;
    const s = e.s;
    seen = { def: s.def, res: s.res, taken: s.dmgTakenMul, freeze: !!s.flags.freeze, cold: !!s.flags.cold };
  }, { priority: -1000 });
  u.skill.gainSp(u.skill.spCost * u.skill.maxCharges, 'init');
  if (!u.skill.active) u.skill.activate('test');
  for (let i = 0; i < 300 && !seen; i++) h.step();
  assert.ok(seen, `${sid}: it hit`);
  checkInvariants(h.b);
  return seen;
}
const bySkill = (d) => d.isSkill && d.type !== 'element';
const attackBySkill = (d) => bySkill(d) && d.isAttack;
const chilled = (h, u, e) => { h.b.applyStatus(e, 'cold', { duration: 60, source: null }); };

test('a DEF or RES cut of the hit: 莱恩哈特 S2, 流星 S1 / S2, 陨星 S2', () => {
  assert.ok(firstHit('skchr_lionhd_2', bySkill).res < 50 - 1e-6, `莱恩哈特 S2: ${WHY}`);
  assert.ok(firstHit('skchr_shotst_1', attackBySkill).def < 1000 - 1e-6, `流星 S1: ${WHY}`);
  assert.ok(firstHit('skchr_shotst_2', bySkill).def < 1000 - 1e-6, `流星 S2: ${WHY}`);
  assert.ok(firstHit('skchr_meteo_2', bySkill).def < 1000 - 1e-6, `陨星 S2: ${WHY}`);
});

test('凛御银灰 S3: the bird\'s first hit is on a 脆弱 enemy', () => {
  assert.ok(firstHit('skchr_svash2_3', attackBySkill).taken > 1 + 1e-6, WHY);
});

test('the cold of the hit on a cold enemy: its damage meets the frozen RES — 凛御银灰 S2, 灵知 S2, 圣聆初雪 S1, 寒檀 S2, 雪猎\'s 裂云兽', () => {
  const frozen = (sid, take) => {
    const s = firstHit(sid, take, chilled);
    assert.ok(s.freeze && s.res < 50 - 1e-6, `${sid}: ${WHY} — ${JSON.stringify(s)}`);
    return s;
  };
  frozen('skchr_svash2_2', bySkill);
  frozen('skchr_sbell2_1', bySkill);
  frozen('skchr_sntlla_2', attackBySkill);
  frozen('skchr_snhunt_2', (d) => d.tags.includes('cloudbeast'));
  frozen('skchr_gnosis_2', bySkill);
});

test('灵知: 坚冰\'s 脆弱 follows the cold at once (gnosis_t_1[weak] ON_ABNORMAL_FLAG_DIRTY) — the attack that chills already deals more', () => {
  const s = firstHit('skchr_gnosis_2', (d) => d.isAttack && !d.isSplash, (h, u) => { u.skill.activate = () => false; });
  assert.ok(s.cold && s.taken > 1 + 1e-6, `${WHY} — ${JSON.stringify(s)}`);
});

test('焰影苇草 S3: the burst of a fallen 灼痕 enemy marks the enemies around it at once, its damage comes 0.1 s later on their 灼痕', () => {
  const h = makeBattle({ autoFinish: false, timeLimit: 900, defs: { enemies: { dummy } }, flags: { dpPerSec: 0, dpMax: 999 }, units: [{ uid: 1, ...unitWith('skchr_reed2_3'), row: 10, col: 5 }] });
  h.step();
  const u = h.unit(1), a = h.spawn('dummy', { pos: [10, 11] }), b = h.spawn('dummy', { pos: [10, 12] });
  h.step();
  u.skill.gainSp(u.skill.spCost, 'init');
  if (!u.skill.active) u.skill.activate('test');
  for (let i = 0; i < 90 && !u.skill.active; i++) h.step();
  assert.ok(u.skill.active, 'S3 runs');
  h.b.addBuff(a, { key: 'reed2:scorch', duration: 60, source: u });
  let hit = null;
  h.b.on('hit', (c) => { if (c.source === u && c.target === b && c.dmg.isSplash) hit ??= { t: h.b.time, taken: b.s.artsTakenMul }; }, { priority: -1000 });
  const t0 = h.b.time;
  h.b.dealDamage(u, a, { amount: 1e12, type: 'true' });
  assert.ok(!a.alive && b.findBuff('reed2:scorch') && !hit, 'marked at the fall, not yet hit');
  for (let i = 0; i < 10 && !hit; i++) h.step();
  assert.ok(hit && Math.abs(hit.t - t0 - 0.1) < 0.02, `the damage 0.1 s after the fall: ${JSON.stringify(hit)} from ${t0}`);
  assert.ok(hit.taken > 1 + 1e-6, `灼痕's 法术脆弱 counts: ${WHY}`);
  checkInvariants(h.b);
});

/** The operator `charId` (a board piece, else its 自选 form) alone against one dummy, its skill `skillIndex` kept from casting unless `cast`. */
function duel(charId, { skillIndex = 0, cast = false, golden = false, enemy = {}, at = [10, 6] } = {}) {
  const c = Object.values(CHESS).find((x) => x.charId === charId && !!x.isGolden === golden) ?? Object.values(CHESS).find((x) => x.charId === charId);
  const entry = c ? { chessId: c.chessId, skillIndex } : { diy: { slot: 'chess_char_5_diy1_a', charId, skillIndex } };
  const h = makeBattle({ autoFinish: false, timeLimit: 900, defs: { enemies: { dummy: { ...dummy, ...enemy } } }, flags: { dpPerSec: 0, dpMax: 999 }, units: [{ uid: 1, ...entry, row: 10, col: 5 }] });
  h.step();
  const u = h.unit(1), e = h.spawn('dummy', { pos: at });
  h.step();
  if (!cast) u.skill.activate = () => false;
  return { h, u, e };
}
/** Whether `status` was on the target at each hit of `u` that `take` accepts, by target id (the first hit on it). */
function metAt(h, u, status, take = (d) => d.isAttack) {
  const met = new Map();
  h.b.on('hit', (c) => { if (c.source === u && take(c.dmg) && !met.has(c.target)) met.set(c.target, !!c.target.findBuff(status)); }, { priority: -1000 });
  return met;
}
const until = (h, done, ticks = 300) => { for (let i = 0; i < ticks && !done(); i++) h.step(); return done(); };

test('the engine\'s attack status (profile onHitStatus): on the target before the first hit — 凝滞师\'s and 小满\'s 停顿, 拉普兰德\'s silence', () => {
  for (const [charId, status] of [['char_183_skgoat', 'sluggish'], ['char_4122_grabds', 'sluggish'], ['char_140_whitew', 'silence']]) {
    const { h, u, e } = duel(charId);
    const met = metAt(h, u, status);
    assert.ok(until(h, () => met.has(e)), `${charId}: it attacked`);
    assert.equal(met.get(e), true, `${charId}: ${WHY}`);
    checkInvariants(h.b);
  }
});

test('a chain\'s 停顿 (惊蛰): on every enemy of the chain before its damage — an enemy the hit kills got it too', () => {
  const { h, u, e } = duel('char_306_leizi');
  const next = h.spawn('dummy', { pos: [10, 7] }), told = new Set();
  h.b.on('statusApplied', (c) => { if (c.source === u && c.status === 'sluggish') told.add(c.target); });
  next.hp = 1;
  const met = metAt(h, u, 'sluggish');
  assert.ok(until(h, () => met.has(e) && met.has(next)), 'the chain hit both');
  assert.ok(met.get(e) && met.get(next), WHY);
  assert.ok(!next.alive && told.has(next), 'the killed one was 停顿 first');
  checkInvariants(h.b);
});

test('卡西米尔 6: the pulse\'s stun (AOEDamage `_buffs`) is on before its true damage', () => {
  const piece = Object.values(CHESS).find((c) => !c.isGolden && c.bonds?.includes('kazimierzShip') && c.stats?.blockCnt >= 2);
  const h = makeBattle({ autoFinish: false, timeLimit: 900, defs: { enemies: { dummy: { ...dummy, speed: 0.1, mass: 1 } } }, flags: { dpPerSec: 0, dpMax: 999 },
    units: [{ uid: 1, chessId: piece.chessId, row: 10, col: 5 }], bonds: { kazimierzShip: { count: 6, active: true, tier: 2, layers: 0 } } });
  h.step();
  const u = h.unit(1), e = h.spawn('dummy', { pos: [10, 5] });
  const met = metAt(h, u, 'stun', (d) => d.tags.includes('bond:kazimierz') && !d.tags.includes('addition'));
  assert.ok(until(h, () => met.has(e)), 'it pulsed');
  assert.equal(met.get(e), true, WHY);
  checkInvariants(h.b);
});

test('削弱者\'s module (output_attr_down[atk], ON_OUTPUT_DAMAGE): every damage weakens, a skill\'s too — 灵知 S2', () => {
  const golden = Object.values(CHESS).find((c) => c.charId === 'char_206_gnosis' && c.trait?.bb?.duration);
  assert.ok(golden, 'a 灵知 with the module');
  const h = makeBattle({ autoFinish: false, timeLimit: 900, defs: { enemies: { dummy: { ...dummy, atk: 1000 } } }, flags: { dpPerSec: 0, dpMax: 999 }, units: [{ uid: 1, chessId: golden.chessId, row: 10, col: 5,
    skillIndex: golden.skills.findIndex((k) => (k.skillId ?? k.id) === 'skchr_gnosis_2') }] });
  h.step();
  const u = h.unit(1), e = h.spawn('dummy', { pos: [10, 6] });
  h.step();
  let after = null;
  h.b.on('damaged', (c) => { if (c.source === u && c.dmg.tags?.includes('burst')) after ??= !!c.target.findBuff('weaken'); }, { priority: 1000 });
  h.b.on('attack', (c) => { if (c.attacker === u) h.b.removeStatus(e, 'weaken'); });
  u.atkCd = 1e9; u.atkSearchAt = 1e9;
  u.skill.gainSp(u.skill.spCost * u.skill.maxCharges, 'init');
  if (!u.skill.active) u.skill.activate('test');
  assert.ok(until(h, () => after != null), 'S2 hit');
  assert.equal(after, true, `${WHY}`);
  checkInvariants(h.b);
});

/** `duel` with the skill cast: the first hit of `sid`'s own damage (`take`) met `status`, and an enemy such a hit kills got it too. */
function skillStatus(sid, status, take, { kill = false, prepare = () => {} } = {}) {
  const { rec, ...entry } = unitWith(sid);
  const h = makeBattle({ autoFinish: false, timeLimit: 900, defs: { enemies: { dummy }, ...(rec ? { chess: { [rec.chessId]: rec } } : {}) },
    flags: { dpPerSec: 0, dpMax: 999 }, units: [{ uid: 1, ...entry, row: 10, col: 5 }] });
  h.step();
  const u = h.unit(1), e = h.spawn('dummy', { pos: [10, 6] }), told = [];
  if (kill) e.hp = 1;
  h.step();
  assert.equal(u.skill.id, sid);
  // (her other damage is taken off the enemy, so that the first hit it lives through or dies of is the skill's)
  h.b.on('hit', (c) => { if (c.target === e && !take(c.dmg)) c.dmg.cancel = true; }, { priority: -900 });
  const met = [];
  h.b.on('hit', (c) => { if (c.target === e && take(c.dmg)) met.push(!!e.findBuff(status)); }, { priority: -1000 });
  h.b.on('statusApplied', (c) => { if (c.target === e && c.status === status) told.push(h.b.time); });
  prepare(h, u, e);
  u.skill.gainSp(u.skill.spCost * u.skill.maxCharges, 'init');
  if (!u.skill.active) u.skill.activate('test');
  assert.ok(until(h, () => met.length > 0, 900), `${sid}: it hit`);
  checkInvariants(h.b);
  return { met: met[0], told: told.length > 0, alive: e.alive };
}

test('a kit\'s own status hit: on before its damage, on an enemy it kills too — W S1 / S2 / S3, 焰尾 S2, 澄闪 S3 (drone and blast), 魔王 S2', () => {
  const tag = (t) => (d) => !!d.tags?.includes(t);
  const always = (h) => { h.b.rng.chance = () => true; };
  for (const [sid, status, take, prepare] of [
    ['skchr_cqbw_1', 'stun', tag('cqbw:grenade')],
    ['skchr_cqbw_2', 'stun', tag('cqbw:mine')],
    ['skchr_cqbw_3', 'stun', tag('cqbw:d12')],
    ['skchr_flamtl_2', 'stun', tag('redPine')],
    ['skchr_gdglow_3', 'sluggish', tag('gdglow:drone')],
    ['skchr_gdglow_3', 'sluggish', tag('gdglow:blast'), always],
    ['skchr_cetsyr_2', 'bind', tag('mote')],
  ]) {
    const full = skillStatus(sid, status, take, { prepare });
    assert.ok(full.met && full.alive, `${sid} ${status}: ${WHY}`);
    const kill = skillStatus(sid, status, take, { kill: true, prepare });
    assert.ok(kill.told && !kill.alive, `${sid} ${status}: the killed one got it — ${JSON.stringify(kill)}`);
  }
});

test('a kit\'s own status hit, four more: 泥岩 S2 (rolled before it), 凯尔希·思衡托 S2, 司霆惊蛰\'s 追责, 逻各斯\'s 语汇演化 (`_buffDataList` of its shot)', () => {
  const tag = (t) => (d) => !!d.tags?.includes(t);
  const always = (h) => { h.b.rng.chance = () => true; };
  for (const [sid, status, take, prepare] of [
    ['skchr_mudrok_2', 'stun', bySkill, always],
    ['skchr_kalts2_2', 'sluggish', tag('kalts2:s2')],
    ['skchr_leizi2_2', 'tremble', tag('leizi2:accuse')],
    ['skchr_logos_3', 'sluggish', tag('logosLexicon'), always],
  ]) {
    const full = skillStatus(sid, status, take, { prepare });
    assert.ok(full.met && full.alive, `${sid} ${status}: ${WHY}`);
    const kill = skillStatus(sid, status, take, { kill: true, prepare });
    assert.ok(kill.told && !kill.alive, `${sid} ${status}: the killed one got it — ${JSON.stringify(kill)}`);
  }
});

test('溯光星源 S1: the trait\'s 停顿 is on each enemy her shot bounces to before that hit, on one it kills too', () => {
  const { h, u, e } = duel('char_1047_halo2', { cast: true });
  assert.equal(u.skill.id, 'skchr_halo2_1');
  const told = new Set();
  h.b.on('statusApplied', (c) => { if (c.source === u && c.status === 'sluggish') told.add(c.target); });
  u.skill.gainSp(u.skill.spCost, 'init');
  if (!u.skill.active) u.skill.activate('test');
  assert.ok(until(h, () => u.skill.active), 'S1 runs');
  const next = h.spawn('dummy', { pos: [10, 7] });
  next.hp = 1;
  const met = metAt(h, u, 'sluggish', (d) => d.tags.includes('chain'));
  assert.ok(until(h, () => met.has(next)), 'it bounced');
  assert.equal(met.get(next), true, WHY);
  assert.ok(e.alive && !next.alive && told.has(next), 'the killed one was 停顿 first');
  checkInvariants(h.b);
});

test('怒潮凛冬: 汹涌怒火\'s 高台 (`_DoAoeBuffAndDamage`) puts its 停顿 — in S3 its 束缚 — on before its splash', () => {
  for (const [sid, status] of [['skchr_headb2_1', 'sluggish'], ['skchr_headb2_3', 'bind']]) for (const kill of [false, true]) {
    const h = makeBattle({ autoFinish: false, timeLimit: 900, defs: { enemies: { dummy } }, flat: { rows: { 11: '##hrrrr#rrfrrrrrrrf##' } },   // (one 高台 at (11, 7))
      flags: { dpPerSec: 0, dpMax: 999 }, units: [{ uid: 1, ...unitWith(sid), row: 10, col: 5 }] });
    h.step();
    const u = h.unit(1), told = new Set();
    h.spawn('dummy', { pos: [10, 6] });
    const e = h.spawn('dummy', { pos: [12, 7] });   // only on the 高台's x-5
    if (kill) e.hp = 1;
    h.b.on('statusApplied', (c) => { if (c.source === u && c.status === status) told.add(c.target); });
    const met = new Map();   // (无来源: the hit names her as its credit)
    h.b.on('hit', (c) => { if (c.credit === u && c.dmg.tags.includes('headb2Highland') && !met.has(c.target)) met.set(c.target, !!c.target.findBuff(status)); }, { priority: -1000 });
    if (status === 'bind') { u.atkCd = 1e9; u.atkSearchAt = 1e9; u.skill.gainSp(u.skill.spCost, 'init'); if (!u.skill.active) u.skill.activate('test'); }
    assert.ok(until(h, () => met.has(e)), `${sid}: the 高台 hit`);
    assert.equal(met.get(e), true, `${sid} ${status}: ${WHY}`);
    assert.ok(told.has(e) && e.alive === !kill, `${sid} ${status}: an enemy it kills too`);
    checkInvariants(h.b);
  }
});

test('司霆惊蛰 S3: a current\'s 战栗 is her buff\'s ON_OUTPUT_MODIFIER — on before the enemy loses HP, on one it kills, not from a dodged hit', () => {
  for (const mode of ['full', 'kill', 'dodge']) {
    const h = makeBattle({ autoFinish: false, timeLimit: 900, defs: { enemies: { dummy } }, flags: { dpPerSec: 0, dpMax: 999 }, units: [{ uid: 1, ...unitWith('skchr_leizi2_3'), row: 10, col: 5 }] });
    h.step();
    const u = h.unit(1);
    h.spawn('dummy', { pos: [10, 7] });
    h.b.rng.chance = () => true;
    u.skill.gainSp(u.skill.spCost, 'init');
    if (!u.skill.active) u.skill.activate('test');
    assert.ok(until(h, () => (u.mem.leiziCurrents ?? []).length > 0, 900), 'the currents leave');
    const e = h.spawn('dummy', { pos: [11, 7] });   // (in the way of the first one)
    if (mode === 'kill') e.hp = 1;
    if (mode === 'dodge') h.b.addBuff(e, { key: 'test:dodge', duration: 99, mods: { dodgeArts: 1 } });
    const current = (d) => !!d.tags?.includes('leizi2:current');
    let hits = 0, before = null;
    h.b.on('hit', (c) => { if (c.target !== e) return; if (current(c.dmg)) hits++; else c.dmg.cancel = true; }, { priority: -900 });
    h.b.on('hpDamage', (c) => { if (c.target === e) before ??= !!e.findBuff('tremble'); });
    assert.ok(until(h, () => hits > 0), `${mode}: a current hit`);
    if (mode === 'dodge') assert.equal(!!e.findBuff('tremble'), false, 'a dodged hit rolls nothing');
    else assert.equal(before, true, `${mode}: ${WHY}`);
    assert.equal(e.alive, mode !== 'kill', mode);
    checkInvariants(h.b);
  }
});

test('承曦格雷伊: the 停顿 of greey2_t_1 is rolled before the damage — her attack, its aftershock, S2\'s orb', () => {
  const always = (h) => { h.b.rng.chance = () => true; };
  // (the 停顿 of an earlier hit is taken off, so that each hit has to bring its own)
  const own = (h, u) => { always(h); h.b.on('damaged', (c) => { if (c.source === u) h.b.removeStatus(c.target, 'sluggish'); }, { priority: -1000 }); };
  const noCast = (h, u) => { own(h, u); u.skill.activate = () => false; };
  const orb = (d) => !!d.tags?.includes('greyy2:beacon'), shock = (d) => !!d.tags?.includes('aftershock');
  for (const [what, take, prepare] of [['attack', (d) => d.isAttack, noCast], ['aftershock', shock, noCast], ['orb', orb, own]]) {
    const full = skillStatus('skchr_greyy2_2', 'sluggish', take, { prepare });
    assert.ok(full.met && full.alive, `${what}: ${WHY}`);
    if (what === 'aftershock') continue;
    const kill = skillStatus('skchr_greyy2_2', 'sluggish', take, { kill: true, prepare });
    assert.ok(kill.told && !kill.alive, `${what}: the killed one got it — ${JSON.stringify(kill)}`);
  }
});

test('暴躁铁皮: the burst of his fall (its projectile\'s `_projectileBuffs`) stuns before its damage', () => {
  for (const kill of [false, true]) {
    const { rec, ...entry } = unitWith('skchr_acrbot_1');
    const h = makeBattle({ autoFinish: false, timeLimit: 900, defs: { enemies: { dummy }, chess: { [rec.chessId]: rec } },
      flags: { dpPerSec: 0, dpMax: 999 }, units: [{ uid: 1, ...entry, row: 10, col: 5 }] });
    h.step();
    const u = h.unit(1), e = h.spawn('dummy', { pos: [10, 6] });
    if (kill) e.hp = 1;
    const met = metAt(h, u, 'stun', (d) => d.tags.includes('talent'));
    h.b.dealDamage(null, u, { amount: 1e12, type: 'true' });
    assert.ok(until(h, () => met.has(e), 60), 'it burst');
    assert.equal(met.get(e), true, WHY);
    assert.equal(e.alive, !kill);
    checkInvariants(h.b);
  }
});

test('魔王 S2: the bind is her buff\'s ON_OUTPUT_DAMAGE — any damage of hers while it runs, none after it', () => {
  const { h, u, e } = (() => {
    const b = makeBattle({ autoFinish: false, timeLimit: 900, defs: { enemies: { dummy } }, flags: { dpPerSec: 0, dpMax: 999 }, units: [{ uid: 1, ...unitWith('skchr_cetsyr_2'), row: 10, col: 5 }] });
    b.step();
    return { h: b, u: b.unit(1), e: b.spawn('dummy', { pos: [10, 12] }) };   // (out of the motes' reach)
  })();
  h.step();
  const hit = () => { h.b.dealDamage(u, e, { amount: 1, type: 'true' }); return !!e.findBuff('bind'); };
  assert.equal(hit(), false, 'not before the skill');
  u.skill.gainSp(u.skill.spCost, 'init');
  if (!u.skill.active) u.skill.activate('test');
  assert.ok(until(h, () => u.skill.active), 'S2 runs');
  assert.equal(hit(), true, WHY);
  assert.ok(until(h, () => !u.skill.active && !e.findBuff('bind'), 3000), 'S2 ends');
  assert.equal(hit(), false, 'not after it');
  checkInvariants(h.b);
});

test('a kit\'s own status hit, five more: 娜仁图亚 S3 (the recall blast\'s AOEDamage `_buffs`), 塔露拉 S1, 异客 S3, 仇白 S1 / S2', () => {
  const tag = (t) => (d) => !!d.tags?.includes(t);
  for (const [sid, status, take] of [
    ['skchr_narant_3', 'sluggish', tag('narant:blast')],
    ['skchr_oxi_1', 'fear', tag('oxi:s1')],
    ['skchr_pasngr_3', 'sluggish', tag('storm')],
    ['skchr_qiubai_1', 'bind', attackBySkill],
    ['skchr_qiubai_2', 'sluggish', (d) => bySkill(d) && d.type === 'arts'],
  ]) {
    const full = skillStatus(sid, status, take);
    assert.ok(full.met && full.alive, `${sid} ${status}: ${WHY}`);
    const kill = skillStatus(sid, status, take, { kill: true });
    assert.ok(kill.told && !kill.alive, `${sid} ${status}: the killed one got it — ${JSON.stringify(kill)}`);
  }
});

test('娜仁图亚 S3: the recall blast needs narant_s_3 on her — a boomerang of S3 caught after its end strikes nothing', () => {
  const h = makeBattle({ autoFinish: false, timeLimit: 900, defs: { enemies: { dummy } }, flags: { dpPerSec: 0, dpMax: 999 }, units: [{ uid: 1, ...unitWith('skchr_narant_3'), row: 10, col: 5 }] });
  h.step();
  const u = h.unit(1), near = h.spawn('dummy', { pos: [10, 6] }), caught = [], blasts = [];
  h.b.on('boomerangCaught', (c) => { if (c.unit === u && c.isSkill) caught.push([h.b.time, !!u.skill.active]); });
  h.b.on('hit', (c) => { if (c.source === u && c.target === near && c.dmg.tags.includes('narant:blast')) blasts.push(h.b.time); });
  h.step();
  u.skill.gainSp(u.skill.spCost, 'init');
  if (!u.skill.active) u.skill.activate('test');
  assert.ok(until(h, () => blasts.length > 0, 300), 'it blasts while S3 runs');
  assert.ok(until(h, () => u.trait.boomerangsOut > 0, 300), 'S3\'s next throw is out');
  u.skill.timeLeft = 0.01;
  assert.ok(until(h, () => caught.some(([, on]) => !on), 300), 'one of S3\'s was caught after its end');
  for (const [t, on] of caught) assert.equal(blasts.some((x) => Math.abs(x - t) < 1e-9), on, `caught at ${t}, S3 ${on ? 'running' : 'over'}`);
  checkInvariants(h.b);
});

test('耀骑士临光 不畏苦暗: struck 0.1 s after she appears, the stun before it; after a 卡西米尔 the added damage comes before the stun', () => {
  for (const combo of [false, true]) {
    const id = 'chess_char_6_17_a';
    const other = Object.values(CHESS).find((c) => !c.isGolden && c.chessId !== id && c.bonds?.includes('kazimierzShip'));
    const h = makeBattle({ autoFinish: false, timeLimit: 900, defs: { enemies: { dummy } }, flags: { dpPerSec: 0, dpMax: 999 },
      units: [{ uid: 1, chessId: id, row: 10, col: 5 }, ...(combo ? [{ uid: 2, chessId: other.chessId, row: 12, col: 4 }] : [])] });
    h.step();
    const u = h.unit(1), e = h.spawn('dummy', { pos: [10, 6] });
    h.step();
    h.b.dealDamage(null, u, { amount: 1e12, type: 'true' });
    h.run(0.1);
    if (combo) {
      h.b.dealDamage(null, h.unit(2), { amount: 1e12, type: 'true' });
      h.run(0.1);
      h.b.redeploy(h.unit(2));
    }
    const hits = [];
    h.b.on('hit', (c) => { if (c.source === u && c.target === e && c.dmg.tags.includes('talent')) hits.push([h.b.time, !!e.findBuff('stun')]); }, { priority: -1000 });
    h.b.removeStatus(e, 'stun');
    h.b.redeploy(u);
    const t0 = h.b.time;
    assert.ok(until(h, () => hits.length > 0, 30), 'it struck');
    assert.deepEqual(hits.map((x) => x[1]), combo ? [false, true] : [true], WHY);
    assert.ok(hits.every(([t]) => Math.abs(t - t0 - 0.1) < 0.04), `0.1 s after: ${hits[0][0] - t0}`);
    checkInvariants(h.b);
  }
});

test('仇白: 入隙 / 落英 follow every calculated damage of hers (ON_CALCULATE_DAMAGE, no filter); S1\'s burst comes at the bind\'s end or as its target falls, 1.7 wide', () => {
  const field = (sid, at = [10, 6]) => {
    const h = makeBattle({ autoFinish: false, timeLimit: 900, defs: { enemies: { dummy } }, flags: { dpPerSec: 0, dpMax: 999 }, units: [{ uid: 1, ...unitWith(sid), row: 10, col: 5 }] });
    h.step();
    const u = h.unit(1), e = h.spawn('dummy', { pos: at });
    h.step();
    const log = [];
    h.b.on('damaged', (c) => { if (c.source === u) log.push({ t: h.b.time, target: c.target, tags: c.dmg.tags, isAttack: c.dmg.isAttack }); });
    u.skill.gainSp(u.skill.spCost, 'init');
    if (!u.skill.active) u.skill.activate('test');
    return { h, u, e, log };
  };
  const skillHit = (x) => x.tags.includes('skill') && !x.isAttack, gap = (x) => x.tags.includes('talent');
  {
    const { h, e, log } = field('skchr_qiubai_2');
    assert.ok(until(h, () => log.some(skillHit)), 'the sword struck');
    const t = log.find(skillHit).t;
    h.run(0.15);
    assert.ok(log.some((x) => gap(x) && x.target === e && Math.abs(x.t - t - 0.1) < 0.04), '入隙 0.1 s after S2\'s first strike, on its 停顿');
  }
  for (const falls of [false, true]) {
    const { h, u, e, log } = field('skchr_qiubai_1');
    const near = h.spawn('dummy', { pos: [10, 7.6] }), far = h.spawn('dummy', { pos: [10, 7.8] });
    assert.ok(until(h, () => !!e.findBuff('qiubai:s1aoe')), 'S1 hit');
    const t = h.b.time;
    if (falls) h.b.dealDamage(null, e, { amount: 1e12, type: 'true' });
    assert.ok(until(h, () => log.some(skillHit), 120), 'it burst');
    const b = log.filter(skillHit);
    assert.ok(Math.abs(b[0].t - t - (falls ? 0 : u.skill.bb.duration)) < 0.04, `the burst ${b[0].t - t} s after the hit`);
    assert.ok(b.some((x) => x.target === near) && !b.some((x) => x.target === far), 'within 1.7');
    checkInvariants(h.b);
  }
});

test('a kit\'s own status hit, three more: 德克萨斯 S2, 乌尔比安 S3, 忍冬 S2 (停顿, and 晕眩 on one already 停顿)', () => {
  const tag = (t) => (d) => !!d.tags?.includes(t);
  const sluggish = (h, u, e) => { h.b.applyStatus(e, 'sluggish', { duration: 60, source: null }); };
  for (const [sid, status, take, prepare] of [
    ['skchr_texas_2', 'stun', bySkill],
    ['skchr_ulpia_3', 'stun', tag('anchor')],
    ['skchr_vulpis_2', 'sluggish', tag('vulpisTorture')],
    ['skchr_vulpis_2', 'stun', tag('vulpisTorture'), sluggish],
  ]) {
    const full = skillStatus(sid, status, take, { prepare });
    assert.ok(full.met && full.alive, `${sid} ${status}: ${WHY}`);
    const kill = skillStatus(sid, status, take, { kill: true, prepare });
    assert.ok(kill.told && !kill.alive, `${sid} ${status}: the killed one got it — ${JSON.stringify(kill)}`);
  }
});

test('望 S2 连星: the slow is the buff that deals the damage (wang_stone2_t[damage] ON_BUFF_START) — on before it, on an enemy it kills too', () => {
  const op = { diy: { slot: 6, charId: 'char_2027_wang', skillIndex: 1, uniEquipId: 'uniequip_002_wang' }, elite: true, row: 10, col: 3, uid: 1 };
  const stone = (row, col, uid) => ({ kind: 'token', tokenId: 'token_10064_wang_stone1', ownerUid: 1, row, col, uid });
  for (const kill of [false, true]) {
    const h = makeBattle({ autoFinish: false, timeLimit: 900, defs: { enemies: { dummy } }, flags: { dpPerSec: 0, dpMax: 999 }, units: [op, stone(10, 6, 2), stone(10, 7, 3)] });
    h.step();
    const e = h.spawn('dummy', { pos: [10, 7] });
    let met = null;
    h.b.on('hit', (c) => { if (c.target !== e) return; if (!c.dmg.tags?.includes('trap')) c.dmg.cancel = true; else { met ??= !!e.findBuff('wang:slow'); if (kill) c.dmg.amount = 1e12; } }, { priority: -1000 });
    assert.ok(until(h, () => met != null, 600), 'a stone went off');
    assert.equal(met, true, WHY);
    if (kill) assert.equal(e.alive, false);
    // (no checkInvariants: a 跟子 holds no tile of the occupancy map)
  }
});

test('缄默德克萨斯 S3: the burst\'s and each rain sword\'s stun is on before its damage', () => {
  const h = makeBattle({ autoFinish: false, timeLimit: 900, defs: { enemies: { dummy } }, flags: { dpPerSec: 0, dpMax: 999 }, units: [{ uid: 1, ...unitWith('skchr_texas2_3'), row: 10, col: 5 }] });
  h.step();
  const u = h.unit(1), e = h.spawn('dummy', { pos: [10, 6] }), met = { burst: [], swordRain: [] };
  h.b.on('hit', (c) => { if (c.source === u && c.target === e) for (const t of Object.keys(met)) if (c.dmg.tags?.includes(t)) met[t].push(!!e.findBuff('stun')); }, { priority: -1000 });
  // (the stun of an earlier hit is taken off, so that each hit has to bring its own)
  h.b.on('damaged', (c) => { if (c.source === u) h.b.after(0, () => h.b.removeStatus(e, 'stun')); }, { priority: -1000 });
  assert.ok(until(h, () => met.burst.length >= 2 && met.swordRain.length >= 2), 'two bursts, then the rain');
  assert.ok([...met.burst, ...met.swordRain].every(Boolean), `${WHY} — ${JSON.stringify(met)}`);
  checkInvariants(h.b);
});

test('乌尔比安 S3: the anchor is for ground enemies (its TileSelector and HitBehaviour `_targetMotion` WALK) — a flyer neither stops it nor is hit', () => {
  const flyer = { ...enemyRec({ key: 'flyer', hp: 1e8, speed: 0, def: 0, res: 0, atk: 0, mass: 0, motion: 'FLY' }) };
  const h = makeBattle({ autoFinish: false, timeLimit: 900, defs: { enemies: { dummy, flyer } }, flags: { dpPerSec: 0, dpMax: 999 }, units: [{ uid: 1, ...unitWith('skchr_ulpia_3'), row: 9, col: 3 }] });
  h.step();
  const u = h.unit(1), over = h.spawn('flyer', { pos: [9, 5] }), e = h.spawn('dummy', { pos: [9, 7] }), near = h.spawn('flyer', { pos: [9, 7] }), hit = new Set();
  h.b.on('hit', (c) => { if (c.source === u && c.dmg.tags?.includes('anchor')) hit.add(c.target); });
  h.step();
  u.skill.gainSp(u.skill.spCost, 'init');
  if (!u.skill.active) u.skill.activate('test');
  assert.ok(until(h, () => hit.size > 0), 'the anchor landed');
  assert.ok(hit.has(e) && !hit.has(near) && !hit.has(over), 'on the ground enemy behind the flyer, no flyer hit');
  assert.ok(!near.findBuff('stun'), 'nor stunned');
  checkInvariants(h.b);
});

test('忍冬 S1: the arts come first (vulpis_s_1[damage], a buff the attack puts on its target), then the attack\'s own damage — a dodged one too', () => {
  for (const dodge of [false, true]) {
    const h = makeBattle({ autoFinish: false, timeLimit: 900, defs: { enemies: { dummy } }, flags: { dpPerSec: 0, dpMax: 999 }, units: [{ uid: 1, ...unitWith('skchr_vulpis_1'), row: 10, col: 5 }] });
    h.step();
    const u = h.unit(1), e = h.spawn('dummy', { pos: [10, 5] }), log = [];
    if (dodge) h.b.addBuff(e, { key: 'test:dodge', duration: 999, mods: { dodgePhys: 1 } });
    h.step();
    const kind = (c) => (c.dmg.tags?.includes('vulpisPunish') ? 'arts' : c.dmg.isAttack && c.dmg.isSkill ? 'attack' : null);
    h.b.on('damaged', (c) => { if (c.source === u && kind(c)) log.push(kind(c)); });
    h.b.on('voidHit', (c) => { if (c.source === u && kind(c)) log.push(`${kind(c)}:${c.why}`); });
    u.skill.gainSp(u.skill.spCost, 'init');
    if (!u.skill.active) u.skill.activate('test');
    assert.ok(until(h, () => log.some((x) => x.startsWith('attack'))), 'S1 hit');
    assert.deepEqual(log.slice(0, 2), dodge ? ['arts', 'attack:dodge'] : ['arts', 'attack'], WHY);
    checkInvariants(h.b);
  }
});

test('维什戴尔: 残影\'s blast (AOEDamage `_buffs`), rolled before the aftershock that sets it off, and a 魂灵之影\'s 停顿 and 残影 come before their damage; S1\'s aftershocks do not stun', () => {
  const field = (sid) => {
    const h = makeBattle({ autoFinish: false, timeLimit: 900, defs: { enemies: { dummy } }, flags: { dpPerSec: 0, dpMax: 999 }, units: [{ uid: 1, ...unitWith(sid), row: 11, col: 4 }] });
    h.step();
    const u = h.unit(1), e = h.spawn('dummy', { pos: [11, 6] }), log = [];
    h.b.rng = Object.assign(() => 0, h.b.rng);   // (every 残影 roll succeeds)
    h.b.on('hit', (c) => {
      if (c.target !== e) return;
      const t = ['wisdelBomb', 'aftershock', 'summon'].find((x) => c.dmg.tags?.includes(x));
      if (t) log.push({ t, at: h.b.time, stun: !!e.findBuff('stun'), slug: !!e.findBuff('sluggish'), mark: e.buffs.some((b) => b.key === `wis:mark:${u.id}`) });
    }, { priority: -1000 });
    return { h, u, e, log };
  };
  {
    const { h, u, log } = field('skchr_wisdel_2');
    u.skill.activate = () => false;
    assert.ok(until(h, () => log.some((x) => x.t === 'wisdelBomb') && log.some((x) => x.t === 'summon'), 600), 'a 残影 went off, a shade struck');
    const i = log.findIndex((x) => x.t === 'wisdelBomb');
    assert.ok(log[i].stun, `the blast: ${WHY}`);
    assert.ok(log[i + 1]?.t === 'aftershock' && log[i + 1].at === log[i].at, 'its aftershock\'s damage after it');
    const s = log.find((x) => x.t === 'summon');
    assert.ok(s.slug && s.mark, `the shade: ${WHY} — ${JSON.stringify(s)}`);
    checkInvariants(h.b);
  }
  {
    const { h, u, e } = field('skchr_wisdel_1');
    h.b.rng = Object.assign(() => 0.999, h.b.rng);   // (no 残影 blast: its stun is another)
    const stuns = [], shocks = [];
    h.b.on('statusApplied', (c) => { if (c.target === e && c.status === 'stun') stuns.push(h.b.time); });
    h.b.on('damaged', (c) => { if (c.target === e && c.dmg.tags?.includes('aftershock')) shocks.push(h.b.time); });
    u.skill.gainSp(u.skill.spCost, 'init');
    if (!u.skill.active) u.skill.activate('test');
    assert.ok(until(h, () => stuns.length > 0, 600), 'S1 hit');
    u.atkCd = 1e9; u.atkSearchAt = 1e9; u.skill.activate = () => false;
    const n = shocks.length;
    h.run(1);
    assert.ok(shocks.length - n >= 3, 'its aftershocks came');
    assert.equal(stuns.length, 1, 'stunned by the blast alone (S1_Stun\'s own shot)');
    checkInvariants(h.b);
  }
});

test('the attack\'s own buffs, four more: 伊桑 (束缚, S1\'s poison), 霜叶 S1 / S2 (slow, 束缚), 冻河\'s T2Attack (持续伤害, 虚弱) — on before the damage, on an enemy it kills too', () => {
  const always = (h) => { h.b.rng.chance = () => true; };
  const marked = (h, u) => { h.b.addBuff(u, { key: 'tocka:mark', tags: ['talent'] }); };
  const attack = (d) => !!d.isAttack;
  for (const [sid, status, take, prepare] of [
    ['skchr_ethan_2', 'bind', attack, always],
    ['skchr_ethan_1', 'ethan_s_1', attack],
    ['skchr_frostl_1', 'frostl_s_1', attackBySkill],
    ['skchr_frostl_2', 'frostl_s_2[slow]', attackBySkill],
    ['skchr_frostl_2', 'bind', attackBySkill, always],
    ['skchr_tocka_1', 'weaken', attack, marked],
  ]) {
    const hit = skillStatus(sid, status, take, { prepare });
    assert.ok(hit.met, `${sid} ${status}: ${WHY}`);
    const killed = skillStatus(sid, status, take, { prepare, kill: true });
    assert.ok(killed.met && !killed.alive, `${sid} ${status}: on the enemy it kills too`);
  }
});

test('左乐 S3: the stun of the last slash (`_onlyFeedActiveBuffToLastOne`) is on before its damage, none before', () => {
  const h = makeBattle({ autoFinish: false, timeLimit: 900, defs: { enemies: { dummy } }, flags: { dpPerSec: 0, dpMax: 999 }, units: [{ uid: 1, ...unitWith('skchr_zuole_3'), row: 10, col: 5 }] });
  h.step();
  const u = h.unit(1), e = h.spawn('dummy', { pos: [10, 6] }), met = [];
  h.b.on('hit', (c) => { if (c.source === u && c.target === e && bySkill(c.dmg) && !c.dmg.isAttack) met.push(!!e.findBuff('stun')); }, { priority: -1000 });
  h.step();
  u.skill.gainSp(u.skill.spCost, 'init');
  if (!u.skill.active) u.skill.activate('test');
  assert.ok(until(h, () => met.length >= 7), 'seven slashes');
  assert.deepEqual(met.slice(0, 7), [false, false, false, false, false, false, true], WHY);
  checkInvariants(h.b);
});

test('国度 此身为界 (dminon_t_2[dead]: the stun, then the damage)', () => {
  const h = makeBattle({ autoFinish: false, timeLimit: 900, defs: { enemies: { dummy } }, flags: { dpPerSec: 0, dpMax: 999 }, units: [{ uid: 1, ...unitWith('skchr_dminon_1'), row: 10, col: 5 }] });
  h.step();
  const u = h.unit(1), e = h.spawn('dummy', { pos: [10, 6] }), met = [];
  h.b.on('hit', (c) => { if (c.source === u && c.dmg.tags?.includes('dminon:boundary')) met.push(!!e.findBuff('stun')); }, { priority: -1000 });
  h.step();
  h.b.retreat(u);
  assert.ok(until(h, () => met.length > 0), 'it landed');
  assert.deepEqual(met, [true], WHY);
  checkInvariants(h.b);
});

test('水月 创伤性癔症 (BuffToCastTargets): the lowest HP as the attack is cast — one its damage kills is not replaced —, the arts first, then the bind on those left alive', () => {
  for (const kill of [false, true]) {
    const h = makeBattle({ autoFinish: false, timeLimit: 900, defs: { enemies: { dummy } }, flags: { dpPerSec: 0, dpMax: 999 }, units: [{ uid: 1, ...unitWith('skchr_mizuki_2'), row: 10, col: 5 }] });
    h.step();
    const u = h.unit(1), foes = [6, 6, 6].map((c) => h.spawn('dummy', { pos: [10, c] })), log = [];
    foes[1].hp = kill ? 1 : 5e6;
    foes[2].hp = 6e6;
    h.b.on('hit', (c) => { if (c.source === u) log.push({ e: foes.indexOf(c.target), talent: !!c.dmg.tags?.includes('talent'), bind: !!c.target.findBuff('bind') }); }, { priority: -1000 });
    h.step();
    u.skill.gainSp(u.skill.spCost, 'init');
    if (!u.skill.active) u.skill.activate('test');
    assert.ok(u.skill.active || until(h, () => u.skill.active), 'S2 runs');
    log.length = 0;
    assert.ok(until(h, () => log.length > 0), 'an attack');
    assert.deepEqual(log.filter((x) => x.talent).map((x) => [x.e, x.bind]), kill ? [[2, false]] : [[1, false], [2, false]], 'the picks of the cast, the damage before the bind');
    assert.ok(foes[2].findBuff('bind') && !foes[0].findBuff('bind'), 'bound after it');
    checkInvariants(h.b);
  }
});
