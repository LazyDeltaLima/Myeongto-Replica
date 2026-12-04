// test/content/walker_profession_mask.test.js — a walking ally built from an enemy record (莱塔尼亚's “一个小节” / “一个乐部”,
// 谢拉格's “不眠雪山”: content/bonds/walker.js) is no character of the official client, so an ally selection under a
// profession mask (TargetOptions._VerifyAdvanced) or a validator that reads its target as a character refuses it
// (targeting.js professionTakes / isCharacter; docs/rules/diy.md 「걷는 아군은 직업 마스크에 걸린다」). The kits whose
// selection let it in: 刺玫's talent and S2 (639), 维娜·维多利亚's 诸王的叹息 (767), 砾's and 诗怀雅's
// talents (OriginCostTargetValidator, AdvancedCharacterValidator).
// The kits whose official selection has no mask keep giving it their effect (the sweep of the rules section).

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { makeBattle, enemyRec } from '../helpers/battleHarness.js';
import { done } from '../helpers/seasonPieces.js';
import { spawnWalker } from '../../server/sim/content/bonds/walker.js';
import { professionTakes, isCharacter, PROF_OPERATORS, PROF_OPERATORS_TOKENS } from '../../server/sim/targeting.js';

const WHY = 'the official profession step refuses a non-character ally under a mask — docs/rules/diy.md 「걷는 아군은 직업 마스크에 걸린다」';
/** A plain stand-in as a Unit. @param {object} o */
const asUnit = (o) => /** @type {import('../../server/sim/units.js').Unit} */ (/** @type {unknown} */ (o));
const TILES = [[9, 5], [11, 5], [10, 4], [9, 4], [11, 4]];

/** Chess `chessId` (season `season`; `entry`: more fields of its unit entry) on 10,5 with walkers around it, a dummy enemy beside. */
function field(chessId, season = undefined, others = [], entry = {}) {
  const h = makeBattle({
    season, timeLimit: 900, autoFinish: false, seed: 5, flags: { dpPerSec: 0, dpMax: 999 },
    defs: { enemies: { e_d: enemyRec({ key: 'e_d', hp: 1e9, speed: 0, mass: 0 }) } },
    units: [{ uid: 1, chessId, row: 10, col: 5, ...entry }, ...others],
  });
  h.b.data.raw.enemies.enemy_walk = enemyRec({ key: 'enemy_walk', hp: 1e9, speed: 0, blockCnt: 0 });
  h.step();
  const walkers = TILES.map(([r, c]) => spawnWalker(h.b, h.b.players[0].playerId, 'enemy_walk', r, c));
  assert.ok(walkers.every((w) => w && w.walks), 'the walkers');
  h.spawn('e_d', { pos: [10, 6] });
  return { h, u: h.unit(1), walkers };
}

test('professionTakes: no mask takes every ally; a mask takes a character by its profession and never a walking ally', () => {
  const op = { def: { profession: 'WARRIOR' } }, tok = { def: { profession: 'TOKEN' } }, walker = { walks: true, def: { profession: 'TOKEN' } };
  assert.deepEqual([op, tok, walker].map((a) => professionTakes(0, asUnit(a))), [true, true, true]);
  assert.deepEqual([op, tok, walker].map((a) => professionTakes(PROF_OPERATORS, asUnit(a))), [true, false, false]);
  assert.deepEqual([op, tok, walker].map((a) => professionTakes(PROF_OPERATORS_TOKENS, asUnit(a))), [true, true, false]);
  assert.equal(isCharacter(asUnit(walker)), false);
});

test('刺玫 S2 荆藤庇荫: the taunt goes to the highest-max-HP operator of her range, never a walking ally (MaxHpMark professionMask 639)', () => {
  const { h, u, walkers } = field('chess_char_1_06_b');
  u.skill.gainSp(999);
  assert.ok(h.runUntil(() => u.skill.activations > 0, 3), 'cast');
  h.run(2);
  for (const w of walkers) assert.equal(w.findBuff('vendla:taunt'), null, `no taunt on a walker: ${WHY}`);
  done(h);
});

test('维娜·维多利亚 诸王的叹息: the walking allies of the talent area take no damage cut (siege2_t_1 professionMask 767)', () => {
  const { h, u, walkers } = field('chess_char_6_07_b');
  h.run(1);
  assert.ok(u.findBuff('siege2:sigh'), 'she holds her own (the case ran)');
  for (const w of walkers) assert.equal(w.findBuff('siege2:sigh'), null, `no 诸王的叹息 on a walker: ${WHY}`);
  done(h);
});

test('诗怀雅 talent: a walking ally takes no ATK (swire_t_1 AdvancedCharacterValidator reads a character)', () => {
  const { h, walkers } = field('chess_char_3_03_b');
  h.run(2);
  for (const w of walkers) assert.equal(w.findBuff('talent:swire_guide'), null, `no ATK on a walker: ${WHY}`);
  done(h);
});

test('砾 talent: a walking ally takes no DEF (gravel_t_1 OriginCostTargetValidator reads a character)', () => {
  const { h, walkers } = field('chess_char_2_06_b', 'act3autochess');
  h.run(2);
  for (const w of walkers) assert.equal(w.findBuff('talent:gravel'), null, `no DEF on a walker: ${WHY}`);
  done(h);
});

/** A skill prefab ally trigger as the data writes it (simdata.js normSkillTrig) with profession mask `prof`. @param {number} prof */
const allyTrig = (prof) => /** @type {NonNullable<import('../../server/sim/skills.js').SkillRuntime['cast']>['trig']} */ (/** @type {unknown} */ ({ sel: 'range', min: 1, side: 1, motion: 3, extend: 0, post: 19, prof, notBuff: [] }));

test('skill prefab ally trigger (skills.js _trigAllies): a profession mask never takes a walking ally, no mask takes it', () => {
  const { h, u, walkers } = field('chess_char_5_15_b');
  const all = u.skill.trigAllyTargets(allyTrig(0), 99) ?? [];
  assert.ok(walkers.some((w) => all.includes(w)), 'no mask: a walker of the range is taken (the case ran)');
  const masked = u.skill.trigAllyTargets(allyTrig(PROF_OPERATORS_TOKENS), 99) ?? [];
  assert.ok(masked.includes(u), 'mask 767: the operator herself');
  for (const w of walkers) assert.ok(!masked.includes(w), `mask 767 takes no walker: ${WHY}`);
  done(h);
});

test('引星棘刺 S1 度算浪波: the alchemy unit never lands on a walking ally, however hurt (skchr_thorn2_1 selector professionMask 767)', () => {
  const { h, u, walkers } = field('chess_char_5_15_b', undefined, [], { skillIndex: 0 });
  assert.equal(u.skill.id, 'skchr_thorn2_1');
  for (const w of walkers) w.hp = w.s.maxHp * 0.1;
  u.skill.gainSp(999);
  assert.ok(h.runUntil(() => (u.mem.zones ?? []).length > 0, 5), 'cast');
  const zones = /** @type {Array<{ type: string, r: number, c: number }>} */ (u.mem.zones ?? []).filter((z) => z.type === 'guard');
  assert.ok(zones.length > 0, 'a guard zone');
  for (const z of zones) assert.ok(!walkers.some((w) => w.tileR === z.r && w.tileC === z.c), `the zone is not on a walker: ${WHY}`);
  done(h);
});

test('白面鸮 talent 技力光环: operators only — no walking ally, no summon (Talents/1 GlobalAuraAbility validator professionMask 639)', () => {
  const { h, u, walkers } = field('chess_char_4_21_b', undefined, [{ uid: 2, kind: 'token', tokenId: 'token_10050_monstr_prosts', ownerUid: 1, row: 9, col: 7 }]);
  h.run(2);
  assert.ok(u.findBuff('aura:spRecovery'), 'she holds her own (the case ran)');
  for (const w of walkers) assert.equal(w.findBuff('aura:spRecovery'), null, `no SP aura on a walker: ${WHY}`);
  const tok = h.b.allyUnits.find((a) => a.kind === 'token' && !a.walks);
  assert.ok(tok && tok.deployed, 'the summon (the case ran)');
  assert.equal(tok.findBuff('aura:spRecovery'), null, 'no SP aura on a summon (TOKEN is not in 639)');
  done(h);
});
