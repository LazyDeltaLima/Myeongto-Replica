// test/content/modules_2801.test.js — the two elite modules the CN 2.8.01 tables added (docs/rules/diy.md 「쏜즈 더
// 로드스타·르무엔 새 모듈」): 蕾缪安 DEA-X `uniequip_003_lemuen` (特性 distance damage, 跨境追缉许可's own scale for her) and
// 引星棘刺 ALC-Y `uniequip_003_thorn2` (特性 alchemy-unit ATK × atk_up; stages 2 / 3: 视界's special unit doubling the ASPD
// effect on its tile and the 8 around it). Numbers from the loadout-resolved records (data/chess.json, 规程's chess.json).
// Run: node --test test/content/modules_2801.test.js

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { makeBattle, enemyRec, checkInvariants } from '../helpers/battleHarness.js';
import { getDefaultSource } from '../../server/sim/simdata.js';
import { hypot } from '../../server/sim/detmath.js';

const ds = getDefaultSource();
const LEM = 'chess_char_6_01_b';     // 蕾缪安, elite (盟约)
const THORN = 'chess_char_5_15_b';   // 引星棘刺, elite tier 5 (盟约): ALC-Y stage 1
const THORN_ACT3 = 'chess_char_6_01_b';   // 引星棘刺, elite tier 6 (规程): ALC-Y stage 3
const approx = (a, b, msg) => assert.ok(Math.abs(a - b) <= 1e-6 * Math.max(1, Math.abs(b)), `${msg}: ${a} ≈ ${b}`);
const done = (h) => { checkInvariants(h.b); assert.deepEqual(h.b.errors, []); };

/** 蕾缪安 (elite, `moduleId`) on (11,0) and 送葬人 on (9,1); a dummy enemy per entry of `foes` ([key, row, col, rank]). */
function lemField(moduleId, foes) {
  const enemies = Object.fromEntries(foes.map(([key, , , rank]) => [key, enemyRec({ key, rank: rank ?? 'NORMAL', hp: 1e9, speed: 0, atk: 0 })]));
  const h = makeBattle({
    defs: { enemies }, autoFinish: false, timeLimit: 60, flags: { dpInit: 99, dpPerSec: 0, dpMax: 999 },
    units: [{ uid: 1, chessId: LEM, row: 11, col: 0, dir: 'RIGHT', moduleId }, { uid: 2, chessId: 'chess_char_2_01_a', row: 9, col: 1, dir: 'RIGHT' }],
  });
  h.step();
  const es = foes.map(([key, r, c]) => h.spawn(key, { pos: [r, c] }));
  return { h, lem: h.unit(1), other: h.unit(2), es };
}
/** HP one direct attack hit of `amount` physical removes from `e` (DEF 0: the multipliers only). */
const hit = (h, src, e, amount = 1000) => { const hp = e.hp; h.b.dealDamage(src, e, { amount, type: 'phys', isAttack: true }); return hp - e.hp; };

test('蕾缪安 DEA-X uniequip_003_lemuen: every damage she deals × 1 + damage_scale × (distance − min_dist) / (max_dist − min_dist), clamped; none with DEA-Y or no module', () => {
  const tb = ds.getChess(LEM, { moduleId: 'uniequip_003_lemuen' }).traitBb;
  assert.deepEqual([tb.min_dist, tb.max_dist, tb.damage_scale], [1, 4.5, 0.15], 'the 2.8.01 table');
  const foes = [['near', 11, 1], ['mid', 11, 3], ['far', 10, 6], ['farther', 9, 9]];
  const { h, lem, es } = lemField('uniequip_003_lemuen', foes);
  const factors = es.map((e) => {
    const d = hypot(e.x - lem.x, e.y - lem.y);
    const want = 1 + tb.damage_scale * Math.max(0, Math.min(1, (d - tb.min_dist) / (tb.max_dist - tb.min_dist)));
    approx(hit(h, lem, e) / 1000, want, `${e.key} at ${d.toFixed(2)} tiles`);
    return want;
  });
  assert.ok(factors[0] === 1 && factors[3] === 1 + tb.damage_scale && factors[1] > 1 && factors[1] < factors[3], `near / between / capped: ${factors}`);
  // a skill's damage (the S3 shells, the S2 snipe) is her output too (ON_OUTPUT_DAMAGE)
  const hp = es[3].hp;
  h.b.dealDamage(lem, es[3], { amount: 1000, type: 'phys', isSkill: true, isSplash: true, tags: ['skill', 'bombard'] });
  approx(hp - es[3].hp, 1000 * (1 + tb.damage_scale), 'a splash skill hit');
  done(h);
  for (const moduleId of ['uniequip_002_lemuen', 'none']) {
    const f = lemField(moduleId, [['far', 9, 9]]);
    assert.equal(hit(f.h, f.lem, f.es[0]), 1000, `${moduleId}: no distance bonus`);
    done(f.h);
  }
});

test('蕾缪安 DEA-X: 跨境追缉许可 — a wanted enemy takes damage_scale from other Laterano operators and damage_scale + damage_scale_add from 蕾缪安; DEA-Y keeps one scale', () => {
  for (const moduleId of ['uniequip_003_lemuen', 'uniequip_002_lemuen']) {
    const t0 = ds.getChess(LEM, { moduleId }).talents.find((t) => t.index === 0 || t.name === '跨境追缉许可').bb;
    const add = moduleId === 'uniequip_003_lemuen' ? t0.damage_scale_add : 0;
    if (moduleId === 'uniequip_003_lemuen') assert.ok(t0.damage_scale_add > 0, 'the module talent adds damage_scale_add');
    else assert.equal(t0.damage_scale_add, undefined);
    // the elite stands one tile from her (no distance bonus); the plain twin never gets wanted
    const { h, lem, other, es: [elite, plain] } = lemField(moduleId, [['elite', 11, 1, 'ELITE'], ['plain', 12, 1]]);
    h.run(t0.interval + 1.5);
    assert.ok(elite.findBuff('lemuen:wanted') && !plain.findBuff('lemuen:wanted'), `${moduleId}: wanted after ${t0.interval} s`);
    approx(hit(h, lem, elite) / 1000, t0.damage_scale + add, `${moduleId}: 蕾缪安's own damage`);
    approx(hit(h, other, elite) / hit(h, other, plain), t0.damage_scale, `${moduleId}: 送葬人's damage`);
    done(h);
  }
});

test('引星棘刺 ALC-Y uniequip_003_thorn2 特性: her alchemy units work with ATK × atk_up (S2: atk_scale × 1.15 ATK per second); ALC-X does not', () => {
  for (const [moduleId, up] of [['uniequip_003_thorn2', 1.15], ['uniequip_002_thorn2', 1]]) {
    assert.equal(ds.getChess(THORN, { moduleId }).traitBb.atk_up, up === 1 ? undefined : up, 'the 2.8.01 table');
    const h = makeBattle({
      defs: { enemies: { e: enemyRec({ key: 'e', hp: 1e9, speed: 0, atk: 0 }) } }, autoFinish: false, timeLimit: 30, hooks: ['damaged'], captureNoisy: true,
      flags: { dpInit: 99, dpPerSec: 0, dpMax: 999 }, units: [{ uid: 1, chessId: THORN, row: 11, col: 2, dir: 'RIGHT', skillIndex: 1, moduleId }],
    });
    h.step();
    h.spawn('e', { pos: [11, 4] });
    const t = h.unit(1);
    t.skill.gainSp(999, 'test');
    assert.ok(t.skill.activate('manual'), t.skill.id);
    h.run(4);
    const ticks = h.hooksOf('damaged').filter((c) => c.source === t && (c.dmg?.tags || []).includes('alchemy'));
    assert.ok(ticks.length >= 2, `${moduleId}: the unit burns (${ticks.length})`);
    const scale = ds.getChess(THORN, { moduleId, skillIndex: 1 }).skill.bb.atk_scale;
    for (const c of ticks) approx(c.amount, t.s.atk * scale * up, `${moduleId}: a burn`);
    done(h);
  }
});

test('引星棘刺 ALC-Y stage 3 (规程): 视界 throws a special unit on the farthest tile ahead in her range as she deploys — the ASPD effect doubles on it and the 8 around; stage 1 (盟约) and ALC-X throw none', () => {
  const allies = [[10, 1], [12, 1], [10, 2], [9, 1]];   // high ground (no straight road); the first three around (11,2)
  const run = (season, chessId, moduleId) => {
    const h = makeBattle({
      season, autoFinish: false, timeLimit: 30, flags: { dpInit: 99, dpPerSec: 0, dpMax: 999 },
      units: [{ uid: 1, chessId, row: 11, col: 0, dir: 'RIGHT', moduleId }, ...allies.map(([row, col], i) => ({ uid: 10 + i, chessId: 'chess_char_2_01_a', row, col }))],
    });
    h.step();
    h.run(1);
    const aspd = allies.map((_, i) => h.unit(10 + i).findBuff('thorn2:vision')?.mods?.aspd);
    done(h);
    return { aspd };
  };
  const act3 = run('act3autochess', THORN_ACT3, 'uniequip_003_thorn2');
  assert.deepEqual(act3.aspd, [20, 20, 20, 10], 'stage 3: +10, doubled around the unit on (11,2)');
  assert.deepEqual(run('act3autochess', THORN_ACT3, 'uniequip_002_thorn2').aspd, [5, 5, 5, 5], 'ALC-X: no special unit');
  assert.deepEqual(run(null, THORN, 'uniequip_003_thorn2').aspd, [5, 5, 5, 5], 'stage 1: 视界 unchanged, no special unit');
});
