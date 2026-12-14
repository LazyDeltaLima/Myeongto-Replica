// test/render/svash2-bird-aura-clip.test.js — 凛御银灰 S3: his bird landing on an operator casts his ability BirdAura there
// (docs/rules/sim.md 「凛御银灰(실버애쉬 더 레인프로스트) S3 变革已至의 새」, docs/rules/render.md 「스킬 중 공격 클립」): it turns him
// to that operator as it starts, attacking or not (`_faceToTarget`); only when he is idle it plays Skill_3_Deploy at speed 1
// (the kit's 'svashBird' fx { signal: 'birdAura', own, t }, tools/assets/anim-overrides.mjs SIGNAL_CLIPS), and 1.1 s later
// IdleAnim turns him back to his deploy direction when he is idle then (svash2_s_3[idle_anim]). Real sim events; the clip
// replayed into a SpineActor on the headless fake PIXI (test/render/fakepixi.js) as render/units.js UnitView.onSignal does.

import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { installFakePixi } from './fakepixi.js';
import { makeBattle, enemyRec, chessRec } from '../helpers/battleHarness.js';
import { getDefaultSource } from '../../server/sim/simdata.js';
import { TICK } from '../../server/sim/constants.js';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const assets = JSON.parse(readFileSync(path.join(ROOT, 'data/assets.json'), 'utf8'));
const entry = assets.chars.char_1045_svash2.spine.front;
const ID = 'chess_char_5_14_b';
const S3 = getDefaultSource().rawChess(ID).skills.find((s) => s.skillId === 'skchr_svash2_3').index;

let fake, SpineActor;
before(async () => {
  fake = installFakePixi();
  ({ SpineActor } = await import('../../public/js/render/spine.js'));
});
after(() => fake.restore());

/**
 * S3 on, an operator knocked out and stood up again so the bird lands on it; `near`: an enemy he attacks meanwhile. The events
 * of him from the landing on, each with its time.
 */
function land(near) {
  const h = makeBattle({
    seed: 7, autoFinish: false, timeLimit: 60, flags: { dpPerSec: 0 },
    defs: {
      chess: { t_a: chessRec({ id: 't_a', skill: null, stats: { maxHp: 10000, atk: 1, def: 0, blockCnt: 0, respawnTime: 999, cost: 20 } }) },
      enemies: { enemy_dummy: enemyRec({ key: 'enemy_dummy', hp: 1e7, speed: 0 }) },
    },
    units: [{ chessId: ID, skillIndex: S3, row: 10, col: 3 }, { chessId: 't_a', row: 12, col: 3 }],
    enemies: [{ key: 'enemy_dummy', pos: near ? [10, 4] : [12, 5] }],
  }).step();
  const u = h.unit(ID), a = h.unit('t_a');
  h.b.dealDamage(null, a, { amount: 1e9, type: 'true' });
  assert.ok(u.skill.activate('test', { free: true }) && h.runUntil(() => u.skill.active && !u.skill._begin, 5), 'S3 on');
  h.run(1);
  assert.equal(!!u.atkSpell, near, near ? 'he attacks the enemy beside him' : 'no enemy in his range: he idles');
  h.b.redeploy(a);
  const seen = h.events.length;
  /** @type {Array<[number, unknown[]]>} */
  const out = [];
  for (let i = 0; i < 2 / TICK; i++) {
    const from = h.events.length;
    h.step();
    for (const e of h.events.slice(from)) {
      if ((e[0] === 'face' && e[1] === u.id) || (e[0] === 'fx' && e[1] === 'svashBird' && e[4]?.id === u.id)) out.push([h.b.time, e]);
    }
  }
  assert.ok(h.events.length > seen);
  return { u, a, out, h };
}

test('the manifest: the S3 role names Skill_3_Deploy for BirdAura (front and back)', () => {
  for (const side of ['front', 'back']) assert.deepEqual(assets.chars.char_1045_svash2.spine[side].anims.skills[2].signals, { birdAura: 'Skill_3_Deploy' });
});

test('idle: he turns to the operator, plays Skill_3_Deploy at speed 1, and turns back 1.1 s later', () => {
  const { u, a, out } = land(false);
  const on = out.find(([, e]) => e[0] === 'fx' && e[4].on === 1);
  assert.ok(on, JSON.stringify(out));
  const [t0, ev] = on;
  assert.deepEqual([ev[4].ally, ev[4].signal, ev[4].own, ev[4].t], [a.id, 'birdAura', 1, 1.1]);
  const faces = out.filter(([, e]) => e[0] === 'face');
  assert.deepEqual(faces.map(([, e]) => e.slice(1)), [[u.id, a.id], [u.id]], 'to the operator, then back');
  assert.equal(faces[0][0], t0, 'as the bird lands');
  assert.ok(Math.abs(faces[1][0] - t0 - 1.1) < TICK + 1e-9, `IdleAnim 1.1 s later (${faces[1][0] - t0})`);
  assert.equal(u.faced, false);
  // the clip (UnitView.onSignal → SpineActor.signalSwing own)
  const s = new SpineActor({ animations: Object.keys(entry.animations).map((name) => ({ name })) }, entry);
  s.setSkillIndex(2);
  s.setBase('idle');
  s.setSkill(true);
  for (let i = 0; i < 30; i++) s.update(TICK);
  assert.ok(s.signalSwing(ev[4].signal, Number(ev[4].t), !!ev[4].own));
  assert.equal(s.current, 'Skill_3_Deploy');
  assert.equal(s.spine.state.tracks[0].timeScale, 1, 'at its own speed');
  for (let t = 0; t < 1.05; t += TICK) s.update(TICK);
  assert.equal(s.current, 'Skill_3_Deploy', 'still on at 1.05 s');
  for (let t = 0; t < 0.1; t += TICK) s.update(TICK);
  assert.notEqual(s.current, 'Skill_3_Deploy', 'over at IdleAnim (1.1 s)');
});

test('attacking: he still turns to the operator, but no clip and no turn back — his next idle turns him back', () => {
  const { u, a, out } = land(true);
  const on = out.find(([, e]) => e[0] === 'fx' && e[4].on === 1);
  assert.ok(on, JSON.stringify(out));
  assert.equal(on[1][4].signal, undefined, 'no Skill_3_Deploy while attacking');
  const faces = out.filter(([, e]) => e[0] === 'face' && e.length === 3 && e[2] === a.id);
  assert.equal(faces.length, 1, 'turned to the operator');
  assert.equal(faces[0][0], on[0]);
  assert.ok(!out.some(([, e]) => e[0] === 'face' && e.length === 2), 'no IdleAnim turn back while attacking');
  assert.equal(u.faced, true, 'faceIdle turns him back as he next idles');
});
