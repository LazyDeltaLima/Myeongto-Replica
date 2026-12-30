// test/sim/swing-clip-cut.test.js — an attack whose clip another ability's replaces before its strike (docs/rules/sim.md 「다른 능력이 공격 클립을
// 끊을 때」), and when a unit turns back to its deploy direction (docs/rules/render.md 「공격 방향」).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { chessRec, enemyRec, makeBattle } from '../helpers/battleHarness.js';
import { cutSwingClip } from '../../server/sim/ai.js';
import { eventSteps } from '../../server/sim/projectiles.js';
import { BORN_TIME, TICK } from '../../server/sim/constants.js';

const WHY = 'docs/rules/sim.md 「다른 능력이 공격 클립을 끊을 때」';
const TEXAS = 'chess_char_4_16_a';
const dummy = enemyRec({ key: 'dummy', hp: 1e8, def: 0, speed: 0 });

/** Texas deployed with skill `index`, an enemy beside her from `at` s on: steps from her first swing to its strike, and the cast's end. */
function firstStrike(index, at) {
  const h = makeBattle({ defs: { enemies: { dummy } }, units: [{ chessId: TEXAS, row: 10, col: 4, skillIndex: index }], autoFinish: false, timeLimit: 60, captureNoisy: true, flags: { bornTime: BORN_TIME } });
  const u = h.unit(TEXAS);
  let swing = null, strike = null, end = null;
  h.b.on('swing', (c) => { if (c.unit === u) swing ??= h.b.tickCount; });
  h.b.on('attack', (c) => { if (c.attacker === u) strike ??= h.b.tickCount; });
  const fx = h.b.fx.bind(h.b);
  h.b.fx = (name, o) => { if (name === 'castStepEnd') end ??= h.b.tickCount; return fx(name, o); };
  let on = false;
  h.runUntil(() => { if (!on && h.b.time >= at - 1e-9) { on = true; h.spawn('dummy', { pos: [10, 5] }); } return strike != null; }, 10);
  assert.ok(swing != null && strike != null && end != null, `S${index + 1}: a swing, its strike and the cast's end`);
  return { swing, wait: strike - swing, end, action: Math.round(u.s.interval / TICK), hit: u.def.attackAnim.skills[index].hit * Math.min(1, u.s.interval / u.def.attackAnim.skills[index].dur) };
}

test('缄默德克萨斯 S2 / S3: the Idle her burst cast ends on cuts the attack begun as her born state ends — it strikes as its swing ends', () => {
  for (const index of [1, 2]) {
    const cut = firstStrike(index, 0), plain = firstStrike(index, 2);
    assert.ok(cut.swing < cut.end, `S${index + 1}: she swings (${cut.swing}) before the cast ends (${cut.end}) — ${WHY}`);
    assert.equal(plain.wait, eventSteps(plain.hit), `S${index + 1}: a later attack strikes at its clip's OnAttack event`);
    assert.ok(cut.wait > plain.wait + 5 && Math.abs(cut.wait - cut.action) <= 1, `S${index + 1}: ${cut.wait} steps for a swing of ${cut.action} — ${WHY}`);
  }
});

const op = (o = {}) => ({ ...chessRec({ id: 't_op', stats: { atk: 100, bat: 2 }, skill: null, rangeGrid: [[0, 0], [0, 1], [0, 2]] }),
  attackAnim: { base: { clip: 'Attack', dur: 1, hit: 0.4, max: 1 }, skills: [] }, ...o });
const field = (hp = 1e8, pos = [10, 5.5]) => {
  const h = makeBattle({ defs: { chess: { t_op: op() }, enemies: { e: enemyRec({ key: 'e', hp, def: 0, speed: 0 }) } },
    units: [{ chessId: 't_op', row: 10, col: 4 }], enemies: [{ key: 'e', pos }], content: 'none', autoFinish: false, timeLimit: 60, captureNoisy: true });
  return { h, u: h.unit('t_op') };
};

test('a clip with an OnAttack event of its own gives the cut attack that one, a clip without one the end of the swing', () => {
  for (const [hit, want] of [[0.2, 7], [null, 30], [5, 30]]) {   // (0.2 s: the seventh step; the 1 s clip: thirty)
    const { h, u } = field();
    let t0 = null, strike = null;
    h.b.on('attack', (c) => { if (c.attacker === u) strike ??= h.b.tickCount; });
    h.b.on('swing', () => { t0 ??= h.b.tickCount; });
    h.runUntil(() => u.swing != null, 5);
    cutSwingClip(u, hit);
    h.runUntil(() => strike != null, 5);
    assert.equal(strike - t0, want, `hit ${hit} — ${WHY}`);
  }
});

test('a target lost while the attack cools down turns nobody yet: the attack state looks again when the attack is ready', () => {
  const { h, u } = field(50, [10, 5.5]);   // (its first strike kills; not blocked)
  let killed = null, ready = null;
  h.b.on('kill', (c) => { if (c.killer === u) killed ??= h.b.time; });
  h.runUntil(() => { if (killed != null && ready == null && u.atkCd <= 0) ready = h.b.time; return h.eventsOf('face').some((e) => e[1] === u.id); }, 10);
  assert.ok(killed != null && ready != null, 'the enemy died, then the attack was ready');
  assert.ok(h.b.time - killed > 1, `the turn back waits for the cooldown (${(h.b.time - killed).toFixed(2)} s) — docs/rules/render.md 「공격 방향」`);
});

test('a stun ends in the idle state: the unit turns back at once', () => {
  const { h, u } = field();
  h.runUntil(() => u.faced && !u.swing, 5);
  h.b.units.find((e) => e.side === 'enemy').hidden = true;
  h.b.applyStatus(u, 'stun', { duration: 0.2, source: null });
  h.runUntil(() => u.canAct === false, 1);
  assert.equal(u.faced, true);
  h.runUntil(() => u.canAct, 1);
  h.step();
  assert.equal(u.faced, false, 'docs/rules/render.md 「공격 방향」');
  assert.ok(u.atkCd > 0, 'its attack still cools down');
});

/** Seconds skill `index` of `id` is on, and from its start to the turn back of a unit its cast turned. */
function turnBack(id, index) {
  const h = makeBattle({ defs: { enemies: { dummy } }, units: [{ chessId: id, row: 10, col: 4, skillIndex: index }], enemies: [{ key: 'dummy', pos: [10, 6] }], autoFinish: false, timeLimit: 90, captureNoisy: true });
  const u = h.unit(id);
  h.run(0.5);
  u.skill.gainSp(999, 'test');
  if (!u.skill.active && !u.skill._begin) u.skill.activate('test');
  h.runUntil(() => u.skill._begin || u.skill.active, 10);
  u.faced = true;
  h.runUntil(() => u.skill.active, 10);
  assert.ok(u.skill.active && u.skill.spec.attack.noAttack && u.skill.cast.mode === 'state', `${id}: a Skill-state cast that stops the attacks`);
  const start = h.b.time;
  let end = null, back = null;
  h.runUntil(() => {
    if (!u.skill.active) end ??= h.b.time;
    if (!u.faced) back ??= h.b.time;
    return end != null && back != null;
  }, 60);
  return { len: end - start, back: back - start };
}

test('the Skill state ends in the idle state also when the skill stops the attacks: a cast of buffs at once, a channel as it ends', () => {
  const FACE = 'docs/rules/render.md 「공격 방향」';
  const buff = turnBack('chess_char_4_11_a', 1);   // 凯瑟琳 S2
  assert.ok(buff.len > 20 && buff.back < 0.5, `turned back ${buff.back.toFixed(2)} s into a skill of ${buff.len.toFixed(1)} s — ${FACE}`);
  const channel = turnBack('chess_char_4_02_a', 1);   // 莫斯提马 S2
  assert.ok(channel.len > 4 && Math.abs(channel.back - channel.len) < 0.1, `turned back ${channel.back.toFixed(2)} s into a channel of ${channel.len.toFixed(1)} s — ${FACE}`);
});
