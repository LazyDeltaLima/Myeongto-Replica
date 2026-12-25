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
