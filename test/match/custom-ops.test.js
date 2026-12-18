// Custom rules 干员 tab (ops.pick, maintainer decision 2026-12-18) on the real match path: a banned operator is out of
// the shop pool (bannedChessFor) and out of its seat's 自选 stock (initDiyStock) every match; an allowed one stays in
// both whatever bonds are absent. docs/rules/ui.md 「규칙 모드 — 커스텀」 「오퍼레이터」 탭.

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { hasGeneratedData } from '../../server/sim/simdata.js';
import { makeMatch } from './harness.js';

const REAL = { skip: !hasGeneratedData() };
const custom = (c) => ({ preset: 'custom', custom: c });

const T5A = 'chess_char_5_diy1_a';
const T5B = 'chess_char_5_diy2_a';
const T6A = 'chess_char_6_diy1_a';
const CHEN = 'char_1050_chen3'; // 赤刃明霄陈 (炎 only)
const PICKS = {
  [T5A]: { charId: CHEN, skillIndex: 2, uniEquipId: 'uniequip_002_chen3' },
  [T5B]: { charId: 'char_1035_wisdel', skillIndex: 0, uniEquipId: null },
  [T6A]: { charId: 'char_4132_ascln', skillIndex: 1, uniEquipId: null },
};

/** A co-op match whose human seat brings the three picks above, through 确定自选编队. */
function diyMatch(extra) {
  const seats = [
    { seat: 0, playerId: 'p_0', name: 'P0', isBot: false, connected: true, diy: PICKS },
    { seat: 1, playerId: 'ai_0', name: 'AI0', isBot: true, connected: true },
  ];
  const h = makeMatch({ mode: 'coop', seats, ...extra }).start();
  assert.ok(h.drive(() => !['INFO_CHECK', 'BAND_DRAFT', 'DIY_CHOOSE'].includes(h.m.phase), { ready: false }), 'past 确定自选编队');
  return h;
}

test('shop: a banned operator is out of the pool every match, an allowed one stays though every bond of it is absent', () => {
  const probe = makeMatch({ mode: 'coop', difficulty: 'HARD', humans: 1, seed: 3, fake: true }).start();
  const gd = probe.m.gd;
  // the ban: a shop operator the official draw keeps; the allow: one whose every bond the ruleset bans
  const kept = gd.visibleChess.find((id) => !probe.m.bannedChess.includes(id));
  const allowed = gd.visibleChess.find((id) => id !== kept && (gd.chess(id).bonds || []).length === 1);
  probe.m.dispose();
  assert.ok(kept && allowed);
  const ban = gd.chess(kept).charId, allow = gd.chess(allowed).charId, bond = gd.chess(allowed).bonds[0];
  const h = makeMatch({ mode: 'coop', difficulty: 'HARD', humans: 1, seed: 3, fake: true,
    ruleset: custom({ bonds: { pick: { [bond]: 'ban' } }, ops: { pick: { [ban]: 'ban', [allow]: 'allow' } } }) }).start();
  const m = h.m;
  assert.ok(m.disabledBonds.includes(bond), 'the allowed operator\'s bond is absent');
  assert.ok(m.bannedChess.includes(kept) && !m.pool.has(kept), 'the banned operator');
  assert.ok(!m.bannedChess.includes(allowed) && m.pool.has(allowed), 'the allowed operator');
  assert.ok(m.publicView().bannedChess.includes(kept));
  // every other operator as the bonds decide
  const off = new Set([...m.disabledBonds, ...m.staticInactiveBonds]);
  for (const id of gd.visibleChess) {
    if (id === kept || id === allowed) continue;
    const bonds = gd.chess(id).bonds || [];
    assert.equal(m.bannedChess.includes(id), bonds.length > 0 && bonds.every((b) => off.has(b)), id);
  }
  m.dispose();
});

test('自选: a banned operator gets no stock (out of the shop) whatever its bonds; an allowed one keeps it with its bonds absent', REAL, () => {
  // seed 13: 炎 (赤刃明霄陈's only bond) is not drawn
  const ban = diyMatch({ seed: 13, ruleset: custom({ ops: { pick: { [CHEN]: 'ban' } } }) });
  const p0 = ban.ps('p_0');
  assert.ok(!ban.m.disabledBonds.includes('yanShip'));
  assert.deepEqual([...p0.diyBanned], [T5A]);
  assert.ok(!p0.diyStock.has(T5A) && p0.diyStock.has(T5B) && p0.diyStock.has(T6A));
  ban.toPrep(1);
  p0.shop.level = 5;
  for (let i = 0; i < 200; i++) { p0.rollShop(); assert.ok(!p0.shop.slots.some((s) => s && s.id === T5A)); }
  ban.m.flush(true);
  assert.deepEqual(ban.lastTo('p_0', 'm.private').diyBanned, [T5A]);
  ban.invariants();
  ban.m.dispose();
  // 炎 banned by the ruleset (official absence): 赤刃明霄陈 stays when allowed
  const allow = diyMatch({ seed: 13, ruleset: custom({ bonds: { pick: { yanShip: 'ban' } }, ops: { pick: { [CHEN]: 'allow' } } }) });
  const q0 = allow.ps('p_0');
  assert.ok(allow.m.disabledBonds.includes('yanShip'));
  assert.deepEqual([...q0.diyBanned], []);
  assert.ok(q0.diyStock.has(T5A));
  allow.m.dispose();
});
