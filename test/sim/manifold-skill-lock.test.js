// One 流形 skill at a time (缪尔赛思's token, char_249_mlyss): the token skill's buff `mlyss_wtrman_s_begin` gives, as it starts,
// `mlyss_wtrman_interrupt_skill` (SKILL_NOT_ACTIVATABLE, gone with the skill buff) to every copied 流形 of the ally side that is
// no split copy; on another one whose own skill runs it ends that skill and fills its SP with a forced `ModifySp`
// (docs/rules/sim.md 「스킬 능력이 시전 중이면 SP가 멈춘다」 SP 지급). Two 缪尔赛思 stand here: a single one never has two 流形
// that hold the listener buff.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { makeBattle, checkInvariants } from '../helpers/battleHarness.js';

const TOK = 'token_10030_mlyss_wtrman';
const WHERE = '(server/sim/content/tokens.js MANIFOLD_LOCK_KEY — docs/rules/sim.md 「스킬 능력이 시전 중이면 SP가 멈춘다」 SP 지급)';

test('流形: a skill start cuts the running skill of another copied 流形, refills its SP by force and holds its skill until this one ends', () => {
  const h = makeBattle({ timeLimit: 900, autoFinish: false, flags: { dpPerSec: 0, dpMax: 999 }, units: [
    { uid: 1, chessId: 'chess_char_6_11_a', row: 10, col: 2 },
    { uid: 2, kind: 'token', tokenId: TOK, ownerUid: 1, row: 10, col: 3 },
    { uid: 3, chessId: 'chess_char_6_11_a', row: 10, col: 6 },
  ] });
  h.step();
  const b = h.b;
  const first = b.allyUnits.find((a) => a.kind === 'token' && a.defId === TOK);
  assert.ok(first && first.skill, 'the first 流形 stands');
  const full = (/** @type {typeof first} */ t) => t.skill.gainSp(t.skill.spCost, 'init');
  const copied = (/** @type {typeof first} */ t) => !!(t.mem.copy || t.mem.mlyss);

  // the first one copies (its skill ends with the copy's switch), then casts again with its SP full: 20 s that copy nothing
  full(first);
  assert.ok(h.runUntil(() => copied(first) && !first.skill.active, 10), 'the first 流形 copied and its skill ended');
  h.run(0.2);
  full(first);
  assert.ok(h.runUntil(() => first.skill.active, 2), 'the copied 流形 casts again');
  h.run(1);
  const casts = first.skill.activations;

  // the other 缪尔赛思's 流形 comes and casts: no listener buff on it (uncopied), so nothing held it
  const second = b.spawnToken(h.unit(3), TOK, 10, 7);
  assert.ok(second && second.skill, 'the second 流形 stands');
  full(second);
  assert.ok(h.runUntil(() => second.skill.active, 2), 'the second 流形 casts');
  assert.equal(first.skill.active, false, `the first 流形's skill is cut as the second one's starts ${WHERE}`);
  assert.equal(first.skill.charges, 1, `the cut 流形 has its SP full: the forced gift of its whole SP ${WHERE}`);
  assert.equal(first.s.flags.skillLock, true, `the cut 流形 cannot cast while the second one's skill runs ${WHERE}`);
  h.run(0.5);
  assert.ok(second.skill.active && first.skill.activations === casts, `with its SP full it still waits for the second one's skill ${WHERE}`);

  // the second one's skill ends with its copy's switch: the first casts at once, and now holds the second (copied by then)
  assert.ok(h.runUntil(() => !second.skill.active, 10) && copied(second), 'the second 流形 copied and its skill ended');
  assert.ok(h.runUntil(() => first.skill.active, 1), `the first 流形 casts again once the second one's skill is over ${WHERE}`);
  assert.equal(first.skill.activations, casts + 1);
  assert.equal(second.s.flags.skillLock, true, `the second 流形, copied, is held by the first one's skill ${WHERE}`);
  full(second);
  h.run(2);
  assert.equal(second.skill.active, false, `a held 流形 does not cast with its SP full ${WHERE}`);
  assert.equal(first.skill.active, true, 'the first one runs out its 20 s: no skill started, so nothing cut it');

  // … until that skill is over
  assert.ok(h.runUntil(() => !first.skill.active, 25), 'the first 流形\'s 20 s end');
  assert.ok(h.runUntil(() => second.skill.active, 1), `the held 流形 casts when the skill that held it ends ${WHERE}`);
  checkInvariants(b);
  assert.equal(b.errors.length, 0, JSON.stringify(b.errors[0]));
});

test('流形: one 缪尔赛思 alone — her 流形 does not hold its own skill', () => {
  const h = makeBattle({ timeLimit: 900, autoFinish: false, flags: { dpPerSec: 0, dpMax: 999 }, units: [
    { uid: 1, chessId: 'chess_char_6_11_a', row: 10, col: 2 },
    { uid: 2, kind: 'token', tokenId: TOK, ownerUid: 1, row: 10, col: 3 },
  ] });
  h.step();
  const t = h.b.allyUnits.find((a) => a.kind === 'token' && a.defId === TOK);
  assert.ok(t && t.skill);
  t.skill.gainSp(t.skill.spCost, 'init');
  assert.ok(h.runUntil(() => !!(t.mem.copy || t.mem.mlyss) && !t.skill.active, 10), 'copied');
  h.run(0.2);
  assert.ok(!t.buffs.some((x) => String(x.key).startsWith('mlyss:skillLock')), 'no hold on the caster itself');
  assert.equal(h.b.errors.length, 0, JSON.stringify(h.b.errors[0]));
});
