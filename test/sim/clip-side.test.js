// A clip is read off the skeleton the model shows (docs/rules/sim.md 「전투 코루틴 차례」 보는 쪽의 클립): the length as the cast starts,
// the OnAttack event of the clip that plays once the cast has turned the unit — the Back model's facing up, the ability's down clip facing down.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { makeBattle } from '../helpers/battleHarness.js';
import { getDefaultSource } from '../../server/sim/simdata.js';
import { attackTiming, clipSide } from '../../server/sim/ai.js';
import { eventSteps } from '../../server/sim/projectiles.js';
import { TICK } from '../../server/sim/constants.js';
import { faceOf } from '../../shared/faceTurn.js';

const WHY = 'docs/rules/sim.md 「전투 코루틴 차례」 보는 쪽의 클립';
const DEFS = { dummy: { stats: { maxHp: 1e7, atk: 0, def: 0, res: 0, moveSpeed: 0, attackInterval: 1 } } };
const SVASH = 'chess_char_5_14_a';   // 凛御银灰: Attack_A strikes at 0.5 s, the Back model's at 0.567 s
const def = (id) => getDefaultSource().getChess(id);
const near = (a, b, m) => assert.ok(Math.abs(a - b) < 1e-5, `${m}: ${a} vs ${b} — ${WHY}`);

/** Steps from her first swing to its strike, deployed at [10, 5] facing `dir` with an enemy at `pos`; `turned` what she faced before. */
function strikeSteps(dir, pos) {
  const h = makeBattle({ timeLimit: 60, units: [{ chessId: SVASH, row: 10, col: 5, dir }], enemies: [], defs: DEFS });
  const u = h.unit(SVASH), before = { ...u.face };
  h.spawn('dummy', { pos });
  let swing = null, strike = null;
  const step = () => h.b.tickCount;
  h.b.on('swing', (c) => { if (c.unit === u) swing ??= { step: step(), ud: u.face.ud }; });
  h.b.on('attack', (c) => { if (c.attacker === u) strike ??= step(); });
  h.runUntil(() => strike != null, 10);
  assert.ok(swing && strike != null, `${dir}: a swing and its strike`);
  return { steps: strike - swing.step, before: before.ud, after: u.face.ud, interval: u.s.interval };
}

test('an attack strikes at the event of the side the model shows once the swing has turned it', () => {
  const rec = def(SVASH).attackAnim.base;
  assert.ok(rec.faces?.back?.hit > rec.hit, 'the data has the Back model\'s frame');
  const side = strikeSteps('RIGHT', [10, 6]), up = strikeSteps('UP', [11, 5]), turned = strikeSteps('RIGHT', [11, 5]);
  assert.deepEqual([side.after, up.before, up.after, turned.before, turned.after], ['DOWN', 'UP', 'UP', 'DOWN', 'UP']);
  // (a first swing: its begin clip before the attack clip, both scaled to the interval — attackTiming)
  const at = (hit) => eventSteps((rec.begin + hit) * Math.min(1, side.interval / (rec.begin + rec.dur)) - TICK);
  const gap = at(rec.faces.back.hit) - at(rec.hit);
  assert.ok(gap > 0, 'the two frames strike in different steps');
  assert.equal(up.steps - side.steps, gap, `deployed facing up — ${WHY}`);
  assert.equal(turned.steps - side.steps, gap, `turned up by its target — ${WHY}`);
});

const unit = (id, i, dir, face = faceOf(dir)) => {
  const d = def(id);
  return { side: 'ally', def: { attackAnim: d.attackAnim, skill: { index: i } }, skill: { active: true }, s: { interval: 5 }, dir, face };
};

test('the down clip\'s event: by the deploy direction (灰毫 S2) or by the way it faces (归溟幽灵鲨 S3)', () => {
  const ash = def('chess_char_2_18_a').attackAnim.skills[1], gho = def('chess_char_5_13_a').attackAnim.skills[2];
  assert.equal(ash.faces.down.by, 'deploy');
  assert.equal(gho.faces.down.by, 'face');
  const at = (u) => { const t = attackTiming(u); return t.strike / t.scale; };
  near(at(unit('chess_char_2_18_a', 1, 'DOWN')), ash.faces.down.hit, 'deployed facing down');
  near(at(unit('chess_char_2_18_a', 1, 'RIGHT', faceOf('DOWN'))), ash.hit, 'facing down, deployed to the side');
  near(at(unit('chess_char_5_13_a', 2, 'DOWN', faceOf('RIGHT'))), gho.hit, 'deployed facing down, facing to the side');
  near(at(unit('chess_char_5_13_a', 2, 'RIGHT', faceOf('DOWN'))), gho.faces.down.hit, 'facing down');
  near(at(unit('chess_char_5_13_a', 2, 'UP')), gho.faces.back.hit, 'the Back model');
});

test('the length is the side\'s shown as the cast starts, the event the side\'s it turned to', () => {
  const u = { dir: 'RIGHT', face: faceOf('RIGHT') }, rec = { dur: 1.2, hit: 0.3, begin: 0.5, faces: { back: { dur: 1, hit: null, begin: 0.4 } } };
  assert.deepEqual({ ...clipSide(u, rec) }, { dur: 1.2, hit: 0.3, begin: 0.5 }, WHY);
  assert.deepEqual({ ...clipSide(u, rec, faceOf('UP')) }, { dur: 1.2, hit: null, begin: 0.5 }, WHY);
  assert.deepEqual({ ...clipSide({ dir: 'UP', face: faceOf('UP') }, rec) }, { dur: 1, hit: null, begin: 0.4 }, WHY);
  assert.deepEqual({ ...clipSide({ dir: 'UP', face: null }, rec) }, { dur: 1.2, hit: 0.3, begin: 0.5 }, 'a unit with no such model');
});

test('the \'skill\' event\'s strike time is the event of the side the cast turns the unit to (伊芙利特 S3: turned back to her deploy direction)', () => {
  /** Her S3 cast deployed facing `dir` while her model faces `shown`: the event's strike and the seconds to her first scorch. */
  const cast = (dir, shown) => {
    const h = makeBattle({ timeLimit: 60, units: [{ uid: 1, diy: { slot: 'chess_char_5_diy1_a', charId: 'char_134_ifrit', skillIndex: 2, uniEquipId: null }, row: 10, col: 5, dir }], defs: DEFS, captureNoisy: true });
    const u = h.unit(1), d = { UP: [1, 0], DOWN: [-1, 0], RIGHT: [0, 1] }[dir];
    h.spawn('dummy', { pos: [10 + d[0], 5 + d[1]] });
    h.run(0.5);
    let hit = null;
    h.b.on('hit', (c) => { if (c.source === u && c.dmg.isSkill) hit ??= h.b.tickCount; });
    u.face = faceOf(shown);
    u.skill.gainSp(999, 'test');
    if (!u.skill.active) u.skill.activate('test');
    const from = h.b.tickCount, ev = h.eventsOf('skill').filter((e) => e[1] === u.id && e[2]);
    h.runUntil(() => hit != null, 5);
    assert.ok(ev.length === 1 && hit != null, `${dir}: one cast, one first strike`);
    return { at: ev[0][4][0], steps: hit - from, rec: u.skill.cast };
  };
  for (const dir of ['UP', 'RIGHT', 'DOWN']) {
    const same = cast(dir, dir);
    for (const shown of ['UP', 'RIGHT']) {
      const c = cast(dir, shown);
      assert.equal(c.at, same.at, `deployed ${dir}, facing ${shown} — ${WHY}`);
      assert.equal(c.steps, same.steps, `deployed ${dir}, facing ${shown}: her first strike`);
    }
  }
  const up = cast('UP', 'RIGHT'), side = cast('RIGHT', 'UP');
  assert.ok(Math.abs(up.at - up.rec.faces.back.hit) < 1e-3, `the Back clip's: ${up.at} — ${WHY}`);
  assert.notEqual(side.at, up.at, WHY);
});
