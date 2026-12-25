// test/match/diy_match_path.test.js — 自选 operators through the real match path (seats[].diy → gained and placed by
// g.move → battleInput → BattleSpec → JSON → createBattleFromSpec), one case each: the operator fights the round's own
// enemies, casts the equipped skill and leaves evidence only its kit produces. The kit behaviour itself (numbers, every
// form and module) is test/content/op_*.test.js, which builds the battle by hand (CONTRIBUTING §7).
// Run: node --test test/match/diy_match_path.test.js

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { buildBattleSpec, createBattleFromSpec } from '../../server/sim/spec.js';
import { makeMatch, legalTileFor, checkInvariants } from './harness.js';

const SLOT = 'chess_char_6_diy1_a';
const ROUND = 4;
/** Battle seconds after which a case stops if the wave has not ended. */
const LIMIT = 90;

/**
 * `skill` = the equipped skill index; `tags` = damage tags of the kit, `buffs` = buff keys it puts on the operator,
 * `foeBuffs` = on enemies, `tokens` = its summons — every listed one must appear.
 */
const CASES = [
  { name: '予愿安洁莉娜 S3', charId: 'char_1015_aglna2', skill: 2, tags: ['aglna2:extra'], foeBuffs: [/^aglna2:weightless/] },
  { name: '克莱门莎 S2', charId: 'char_4231_clemnt', skill: 1, tags: ['clemnt:vortex', 'clemnt:splash'], buffs: ['clemnt:cast'] },
  { name: '凯尔希·思衡托 S2', charId: 'char_1052_kalts2', skill: 1, tags: ['kalts2:s2'], buffs: ['talent:kalts2:t1'] },
  { name: '司霆惊蛰 S2', charId: 'char_1043_leizi2', skill: 1, tags: ['leizi2:thunder'], buffs: ['trait:libratorRamp'] },
  { name: '止颂 S2', charId: 'char_4011_lessng', skill: 1, buffs: ['skill:lessng:duel', 'talent:lessng:pain'] },
  { name: '酒神 S3', charId: 'char_1042_phatm2', skill: 2, tags: ['phatm2:theatre'], tokens: ['token_10055_phatm2_mndclv'] },
];

/** A solo match whose human slots the pick in a tier-6 自选 slot, in prep of ROUND, with only that piece on the board. */
function fight({ charId, skill }) {
  const seats = [{ seat: 0, playerId: 'p_0', name: 'P0', isBot: false, connected: true, diy: { [SLOT]: { charId, skillIndex: skill, uniEquipId: null } } }];
  const h = makeMatch({ mode: 'solo', difficulty: 'NORMAL', seats, seed: 11 }).start();
  h.toPrep(ROUND);
  h.setStage('act2autochess_m04');
  const m = h.m, ps = h.ps('p_0');
  assert.equal(ps.diy?.[SLOT]?.charId, charId, 'the pick is the player\'s');
  for (const p of [...ps.board.values(), ...ps.hand.filter(Boolean)]) if (p.kind === 'chess') ps.returnCopies(p);
  ps.board.clear();
  ps.hand.fill(null);
  ps.recompute();
  const piece = ps.acquireChess(SLOT, { source: 'buy' });
  assert.ok(piece, 'the piece is gained');
  const [row, col] = legalTileFor(m, ps, SLOT);
  assert.deepEqual(m.handle('p_0', { t: 'g.move', uid: piece.uid, to: { area: 'board', row, col }, dir: 'RIGHT' }), { ok: true });
  checkInvariants(m);
  const spec = buildBattleSpec({ ...m._normalOpts(ps), battleId: 'diy', fieldId: 'n:p_0', kind: 'normal', content: m.battleContent });
  return { m, b: createBattleFromSpec(JSON.parse(JSON.stringify(spec)), m.ds) };
}

for (const c of CASES) {
  test(`${c.name} through the real match path: deployed, fights, casts, its kit's own effects appear`, () => {
    const { m, b } = fight(c);
    const seen = { casts: 0, hits: 0, tags: new Set(), buffs: new Set(), foeBuffs: new Set(), tokens: new Set() };
    let op = null;
    b.on('skillStart', (x) => { if (x.unit.def.charId === c.charId) seen.casts++; });
    b.on('damaged', (x) => {
      if (x.source?.def.charId !== c.charId) return;
      seen.hits++;
      for (const t of x.dmg?.tags || []) seen.tags.add(t);
    });
    b.start();
    while (!b.finished && b.time < LIMIT) {
      b.step();
      op ??= b.allyUnits.find((a) => a.def.charId === c.charId) ?? null;
      for (const bf of op?.buffs || []) seen.buffs.add(bf.key);
      for (const e of b.enemies) for (const bf of e.buffs || []) seen.foeBuffs.add(bf.key);
      for (const a of b.allyUnits) if (a.kind === 'token') seen.tokens.add(a.defId);
    }
    assert.ok(op, 'the operator takes the field');
    assert.ok(seen.hits > 0, 'it damages enemies');
    assert.ok(seen.casts > 0, 'it casts its skill');
    for (const t of c.tags || []) assert.ok(seen.tags.has(t), `damage tag ${t} (seen ${[...seen.tags].join()})`);
    for (const k of c.buffs || []) assert.ok(seen.buffs.has(k), `buff ${k} (seen ${[...seen.buffs].join()})`);
    for (const k of c.foeBuffs || []) assert.ok([...seen.foeBuffs].some((x) => k.test(x)), `enemy buff ${k} (seen ${[...seen.foeBuffs].join()})`);
    for (const t of c.tokens || []) assert.ok(seen.tokens.has(t), `summon ${t} (seen ${[...seen.tokens].join()})`);
    assert.deepEqual(b.errors.map((e) => String(e?.message ?? e)), [], 'no content errors');
    m.dispose?.();
  });
}
