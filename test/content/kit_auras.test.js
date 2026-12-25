// test/content/kit_auras.test.js — the range auras of the kits (kits/shared/tier3.js aura, the client's AuraAbility): whom an
// enemy aura takes, and how the buffs of several sources add up (docs/rules/sim.md 「키트의 범위 오라」).
// Run: node --test test/content/kit_auras.test.js

import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { makeBattle, enemyRec, checkInvariants } from '../helpers/battleHarness.js';
import { ACT3, pieceRec } from '../helpers/seasonPieces.js';

const WHY = 'docs/rules/sim.md 「키트의 범위 오라」';
const CHESS = JSON.parse(fs.readFileSync(new URL('../../data/chess.json', import.meta.url), 'utf8'));
/** 에단's elite: a piece of 规程 (the default season's piece of this id is another operator). */
const ETHAN = 'chess_char_3_18_b', isAct3 = (id) => id === ETHAN;
const near = (a, b, m) => assert.ok(Math.abs(a - b) < 1e-6 * Math.max(1, Math.abs(b)), `${m}: ${a} vs ${b} — ${WHY}`);
const foe = (key, o = {}) => enemyRec({ key, hp: 1e8, speed: 1, def: 1000, res: 50, atk: 0, mass: 0, ...o });
const ENEMIES = { ground: foe('ground'), fly: foe('fly', { motion: 'FLY' }) };

/** `units` ([id, skillIndex, row, col]) on the field, their skills never charging by themselves. */
function field(units) {
  const act3 = units.filter(([id]) => isAct3(id));
  const h = makeBattle({ autoFinish: false, timeLimit: 900, defs: { enemies: ENEMIES, chess: Object.fromEntries(act3.map(([id, i]) => [id, pieceRec(id, i)])) },
    flags: { dpPerSec: 0, dpMax: 999 }, units: units.map(([chessId, skillIndex, row, col], i) => ({ uid: i + 1, chessId, ...(isAct3(chessId) ? {} : { skillIndex }), row, col })) });
  h.step();
  return { h, us: units.map((_, i) => h.unit(i + 1)) };
}
const still = (h, key, pos) => { const e = h.spawn(key, { pos }); h.b.addBuff(e, { key: 'test:still', flags: { noMove: true } }); return e; };
const cast = (h, u) => { u.skill.gainSp(999); assert.ok(h.runUntil(() => u.skill.active, 3), `${u.defId} casts`); h.step(); };
const done = (h) => checkInvariants(h.b);
const moveOf = (e, key) => e.buffs.filter((b) => b.key.startsWith(key));

test('the AMB-X slow of 에단 and 미즈키: ground enemies only; two 에단 once, two 미즈키 twice, one of each multiply', () => {
  const MIZUKI = 'chess_char_4_09_b';
  assert.equal(ACT3.chess[ETHAN].charId, 'char_355_ethan');
  for (const [units, mul] of [[[ETHAN], 0.8], [[ETHAN, ETHAN], 0.8], [[MIZUKI], 0.8], [[MIZUKI, MIZUKI], 0.64], [[ETHAN, MIZUKI], 0.64]]) {
    const { h } = field(units.map((id, i) => [id, 0, 10, 4 + i]));
    const e = still(h, 'ground', [10, 5]), f = still(h, 'fly', [10, 5]);
    h.run(0.5);
    const got = [...moveOf(e, 'ethan_e_trait'), ...moveOf(e, 'miuzki_e_trait')];
    assert.equal(got.length, units.length, `${units}: one buff each`);
    near(e.s.moveSpeed, e.base.moveSpeed * mul, `${units}`);
    assert.ok(f.isFlying);
    assert.equal(moveOf(f, 'ethan_e_trait').length + moveOf(f, 'miuzki_e_trait').length, 0, `${units}: no air unit — ${WHY}`);
    done(h);
  }
});

test('an aura takes no 隐匿 enemy as it enters; one it took keeps it when it hides again, until it leaves', () => {
  const { h } = field([['chess_char_4_09_b', 0, 10, 4]]);
  const e = still(h, 'ground', [10, 5]);
  h.b.addBuff(e, { key: 'test:hide', flags: { stealth: true } });
  h.run(0.5);
  near(e.s.moveSpeed, e.base.moveSpeed, 'hidden on entry');
  h.b.removeBuff(e, 'test:hide');
  h.run(0.5);
  near(e.s.moveSpeed, e.base.moveSpeed * 0.8, 'seen while inside');
  h.b.addBuff(e, { key: 'test:hide', flags: { stealth: true } });
  h.run(0.5);
  near(e.s.moveSpeed, e.base.moveSpeed * 0.8, 'hidden again');
  e.y = 2; e.x = 15;
  h.run(0.5);
  near(e.s.moveSpeed, e.base.moveSpeed, 'left');
  done(h);
});

test('初雪: S2\'s DEF / RES cut and S1\'s ASPD cut are one per 初雪 (independentCharacterSource); the DEF cut is a final factor', () => {
  const ID = 'chess_char_3_14_a', s = CHESS[ID].skills;
  const def = s[1].bb.def, res = s[1].bb.magic_resistance, aspd = s[0].bb.attack_speed;
  assert.ok(def < 0 && res < 0 && aspd < 0);
  {
    const { h, us } = field([[ID, 1, 10, 4], [ID, 1, 11, 4]]);
    const e = still(h, 'ground', [10, 5]);
    h.b.addBuff(e, { key: 'test:def', mods: { defPct: 0.5 } });
    cast(h, us[0]);
    near(e.s.def, 1000 * 1.5 * (1 + def), 'one: × after the percentages');
    cast(h, us[1]);
    assert.ok(us[0].skill.active);
    near(e.s.def, 1000 * 1.5 * (1 + def) ** 2, 'two: DEF');
    near(e.s.res, 50 * (1 + res) ** 2, 'two: RES');
    done(h);
  }
  const { h, us } = field([[ID, 0, 10, 4], [ID, 0, 11, 4]]);
  const e = still(h, 'ground', [10, 5]);
  for (const u of us) cast(h, u);
  assert.ok(us[0].skill.active);
  near(e.s.aspd, e.base.aspd + 2 * aspd, 'two: ASPD');
  done(h);
});

test('脆弱 is one override group: 初雪, 海霓 and a 脆弱 status together deal the strongest one', () => {
  const { h, us } = field([['chess_char_3_14_a', 1, 10, 4], ['chess_char_3_09_a', 1, 11, 4]]);
  const e = still(h, 'ground', [10, 5]);
  const own = CHESS.chess_char_3_14_a.talents[0].bb, haini = CHESS.chess_char_3_09_a.talents[0].bb.damage_scale;
  h.run(0.5);
  near(e.s.dmgTakenMul, haini, '海霓');
  e.hp = e.s.maxHp * own.hp_ratio * 0.5;
  h.run(0.5);
  assert.equal(us.length, 2);
  near(e.s.dmgTakenMul, own.damage_scale, '初雪\'s is the stronger');
  h.b.applyStatus(e, 'fragile', { duration: 1, value: 0.5, source: us[0] });
  near(e.s.dmgTakenMul, 1.5, 'the status is the strongest');
  h.run(1.5);
  near(e.s.dmgTakenMul, own.damage_scale, 'the next one again');
  done(h);
});

test('诗怀雅: two of them give an ally the stronger talent only, whichever came last', () => {
  const ID = 'chess_char_3_03_a', b = CHESS[ID].skills[1].bb, atk = CHESS[ID].talents[0].bb.atk;
  for (const first of [0, 1]) {
    const { h, us } = field([[ID, 1, 10, 4], [ID, 1, 10, 6], ['chess_char_3_16_a', 0, 10, 5]]);
    still(h, 'ground', [10, 7]); still(h, 'ground', [10, 5]);
    h.run(0.5);
    near(us[2].s.atk, us[2].base.atk * (1 + atk), 'once');
    us[1 - first].skill.sp = 0;
    cast(h, us[first]);
    assert.ok(!us[1 - first].skill.active);
    h.run(0.5);
    near(us[2].s.atk, us[2].base.atk * (1 + atk * b.talent_scale), `the one whose skill runs (${first})`);
    done(h);
  }
});
