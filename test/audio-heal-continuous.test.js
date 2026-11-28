// A heal flagged continuous sounds no common heal sound (docs/rules/audio.md 「선발 소리 뱅크 커버리지」 지속 치료): the client's
// Entity.OnAppliedModifier sounds ON_MODIFIER_HEAL for a heal modifier only without IS_CONTINUOUS, and a heal ability with
// `_isCont` (白面鸮 Default / S2, 医疗探机) builds all its heals with it — data `attackAnim…cont` (tools/local-extract/
// attack_timing.py), ai.js doHeal → the 'heal' event's 6th field. Its own HIT still sounds (_healImpact).

import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import { AudioManager } from '../public/js/audio.js';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const manifest = JSON.parse(readFileSync(path.join(ROOT, 'data', 'assets.json'), 'utf8'));
const file = (u) => String(u).split('/').pop();

function manager() {
  const a = new AudioManager({ win: null, getManifest: () => manifest, random: () => 0 });
  a.ctx = { currentTime: 0 };
  a.played = [];
  a._play = (url, o) => { a.played.push({ f: file(url), bank: o.bank }); };
  a.voice = () => false;
  return a;
}

/** A real match's battle (Match → buildBattleSpec → createBattleFromSpec) of the healer `chessId` and a guard it heals. */
async function healRun(chessId, charId) {
  const { makeMatch, give, legalTileFor } = await import('./match/harness.js');
  const { buildBattleSpec, createBattleFromSpec } = await import('../server/sim/spec.js');
  const seats = [{ seat: 0, playerId: 'p_0', name: 'P0', isBot: false, connected: true }];
  const h = makeMatch({ mode: 'solo', difficulty: 'NORMAL', seats, seed: 11 }).start();
  h.toPrep(4);
  const m = h.m, ps = h.ps('p_0');
  for (const p of [...ps.board.values(), ...ps.hand.filter(Boolean)]) if (p.kind === 'chess') ps.returnCopies(p);
  ps.board.clear(); ps.hand.fill(null); ps.recompute();
  give(m, ps, chessId, 'board', legalTileFor(m, ps, chessId));
  give(m, ps, 'chess_char_1_01_a', 'board', legalTileFor(m, ps, 'chess_char_1_01_a'));
  const spec = buildBattleSpec({ ...m._normalOpts(ps), battleId: 'lp', fieldId: 'n:p_0', kind: 'normal', content: m.battleContent });
  const b = createBattleFromSpec(JSON.parse(JSON.stringify(spec)), m.ds);
  b.start();
  m.dispose?.();
  const healer = b.allyUnits.find((u) => u.def?.charId === charId);
  assert.ok(healer, `${chessId} is on the field`);
  const ev = [];
  while (!b.finished && b.time < 30) {
    for (const u of b.allyUnits) if (u !== healer && u.alive && u.deployed && u.hp > u.s.maxHp * 0.5) u.hp = u.s.maxHp * 0.3;
    b.step();
    ev.push(...b.drainEvents());
  }
  const heals = ev.filter((x) => x[0] === 'heal' && x[3] === healer.id);
  assert.ok(heals.length, `${chessId} healed`);
  const a = manager();
  a.setFieldUnits(b.allyUnits.map((u) => ({ id: u.id, kind: 'op', side: 'ally', spine: u.def?.charId, defId: chessId })));
  a.handleBattleEvents(ev.filter((x) => x[0] === 'atk' || x[0] === 'heal'));
  return { heals, played: a.played };
}

describe('the common heal sound of a continuous heal (ON_MODIFIER_HEAL without IS_CONTINUOUS)', () => {
  test('the data: 白面鸮 Default / S2 and 医疗探机 carry `cont`, another ringhealer does not', () => {
    const chess = JSON.parse(readFileSync(path.join(ROOT, 'data', 'chess.json'), 'utf8'));
    const tokens = JSON.parse(readFileSync(path.join(ROOT, 'data', 'tokens.json'), 'utf8'));
    const c = chess.chess ?? chess;
    for (const k of ['chess_char_4_21_a', 'chess_char_5_16_a']) {
      assert.equal(c[k].attackAnim.base.cont, 1, k);
      assert.equal(c[k].attackAnim.skills[1].cont, 1, `${k} S2`);
    }
    assert.equal(tokens.token_10000_silent_healrb.attackAnim.cont, 1);
    assert.equal(c.chess_char_2_14_a.attackAnim.base.cont, undefined, '调香师: her heals are not continuous');
  });

  test('real match path: 白面鸮\'s heals carry it and sound no common heal sound, her heal HIT still does', async () => {
    const { heals, played } = await healRun('chess_char_4_21_a', 'char_128_plosis');
    assert.ok(heals.every((x) => x[5] === 1), `every heal of hers is flagged continuous: ${JSON.stringify(heals.filter((x) => x[5] !== 1).slice(0, 5))} of ${heals.length}`);
    assert.equal(played.filter((p) => p.bank === 'b:heal').length, 0, `the common heal sound (ON_MODIFIER_HEAL) — docs/rules/audio.md 「선발 소리 뱅크 커버리지」 지속 치료: ${played.map((p) => p.bank).join()}`);
    assert.ok(played.some((p) => p.f === 'p_imp_heal_n.mp3' && p.bank !== 'b:heal'), 'her heal ability\'s HIT (_healImpact)');
  });

  test('real match path: 调香师\'s heals (no `_isCont`) sound the common heal sound', async () => {
    const { heals, played } = await healRun('chess_char_2_14_a', 'char_181_flower');
    assert.ok(heals.every((x) => x[5] === undefined), 'not flagged');
    assert.ok(played.filter((p) => p.bank === 'b:heal').length > 0, 'the common heal sound');
  });
});
