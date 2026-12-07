// test/sim/feedback5-countdown-summons.test.js — the summons that "不会受到攻击" and leave after a fixed time: 医疗探机,
// 诅咒娃娃, 斯卡蒂的海嗣. Their HP bar is their HP (the official HUD's: Unit.get_hpToShow = Entity.hp; no life bar — only a
// buff that runs SpShowBuff puts a life on the SP bar, data `lifeBar`, which none of them has) — docs/rules/diy.md
// 「선발 추가 제시카 더 리버레이티드·파죰카·에이야퍄들라」 '타자기' 수명 막대. Until 2026-12-07 their HP bar ran down with
// their life (a community report of 2026-10-06); the official game shows a 海嗣's HP not going down (official screen,
// 2026-12-07). They still take no damage and no heal: 海嗣 by its prefab (skadi2_dedant[passive]: 无敌 + 禁疗), all three by
// their entity category TRAP_OR_ITEM (data `trapCategory`: no selection of the other side, no effect with no source and no
// category-1 heal reaches them — targeting.js outOfCategory, docs/rules/sim.md 「치료 금지와 孤立」). Until 0.2.0 a 海嗣 on 活性源石 lost 70 of its 100 HP every second and a
// hurt drone drew the medics' heals.
// Run: node --test test/sim/feedback5-countdown-summons.test.js

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { makeBattle, checkInvariants } from '../helpers/battleHarness.js';
import { unitTuple, unitInfo } from '../../server/sim/snapshot.js';

const RULE = "docs/rules/diy.md 「선발 추가 제시카 더 리버레이티드·파죰카·에이야퍄들라」 '타자기' 수명 막대";
/** [label, owner entry (uid 1), token id, life in s] — every placed timed summon of the pool that "不会受到攻击". */
const CASES = [
  ['赫默 医疗探机', { chessId: 'chess_char_2_02_a' }, 'token_10000_silent_healrb', 10],
  ['巫恋 诅咒娃娃', { chessId: 'chess_char_3_15_a' }, 'token_10006_vodfox_doll', null],
  ['浊心斯卡蒂 海嗣', { chessId: 'chess_char_6_04_a' }, 'token_10017_skadi2_dedant', 25],
];

function field(owner, tokenId) {
  const h = makeBattle({
    units: [{ uid: 1, row: 10, col: 3, ...owner }, { uid: 2, kind: 'token', tokenId, ownerUid: 1, row: 10, col: 4 }],
    autoFinish: false, timeLimit: 120, seed: 3, flags: { dpInit: 60, dpMax: 99 },
  });
  h.step();
  return { h, t: h.b.allyUnits.find((u) => u.kind === 'token' && u.defId === tokenId) };
}

for (const [label, owner, tokenId, lifeWant] of CASES) {
  test(`${label}: TRAP_OR_ITEM, no outside damage (活性源石 tick), no heal; its HP bar is its HP (full) through its life, no life bar; it leaves when its life ends`, () => {
    const { h, t } = field(owner, tokenId);
    assert.ok(t && t.alive, 'deployed from its piece');
    assert.equal(t.def.lifeBar, null, `no life bar in its data (${RULE})`);
    assert.equal(t.countdown, null, `no life bar (${RULE})`);
    assert.equal(unitInfo(t).lifeBar, undefined);
    const f = t.s.flags;
    assert.ok(f.untargetable && f.trapCategory, '不会受到攻击: entity category TRAP_OR_ITEM from its data (tools/build-data.mjs tokenCategory)');
    const hp0 = t.hp;
    h.b.dealDamage(null, t, { amount: 70, type: 'true', canDodge: false, tags: ['terrain'] });
    h.b.dealDamage(null, t, { amount: t.s.maxHp * 3, type: 'phys' });
    assert.equal(t.hp, hp0, 'no damage reaches it');
    assert.equal(h.b.heal(h.unit(1), t, 500), 0, 'no heal reaches it');
    const sp0 = unitTuple(t, h.b.time).slice(5, 7);
    const life = lifeWant ?? t.mem.expiresAt - h.b.time;
    assert.ok(life > 1, `its life: ${life} s`);
    h.run(life * 0.75);
    const tup = unitTuple(t, h.b.time);
    assert.ok(t.alive, 'still up three quarters in');
    assert.equal(tup[3], tup[4], `three quarters in, its HP bar is still full: its HP (${RULE})`);
    assert.deepEqual(tup.slice(5, 7), sp0, 'its SP row is its skill\'s, untouched by its life');
    h.run(life * 0.25 + 0.3);
    assert.ok(!t.alive, 'it leaves when its life ends');
    checkInvariants(h.b);
    assert.equal(h.b.errors.length, 0, JSON.stringify(h.b.errors[0]));
  });
}

test('a summon that is attacked keeps its HP as HP: 伺夜\'s 狼群 takes damage', () => {
  const { h, t } = field({ chessId: 'chess_char_3_19_a' }, 'token_10028_vigil_wolf');
  h.run(1.1); // past its switch out of Recharge (each deployment's first 1 s is 无敌: tokens.js WOLF_BORN)
  assert.ok(t.countdown == null && !t.s.flags.invulnerable);
  h.b.dealDamage(null, t, { amount: 100, type: 'true', canDodge: false, tags: ['terrain'] });
  assert.ok(t.hp < t.s.maxHp);
  assert.equal(unitTuple(t, h.b.time)[3], Math.ceil(t.hp), 'its bar is its HP');
});
