// test/render/svash2-bird-aura-clip.test.js — 凛御银灰 S3: his bird landing on an operator casts his ability BirdAura there
// (docs/rules/sim.md 「凛御银灰(실버애쉬 더 레인프로스트) S3 变革已至의 새」, docs/rules/render.md 「스킬 중 공격 클립」): it turns him
// to that operator as it starts, attacking or not (`_faceToTarget`); only when he is idle it plays Skill_3_Deploy at speed 1
// (the kit's 'svashBird' fx { signal: 'birdAura', own, t }, tools/assets/anim-overrides.mjs SIGNAL_CLIPS), and 1.1 s later
// IdleAnim turns him back to his deploy direction when he is idle then (svash2_s_3[idle_anim]); the bird leaving within those
// 1.1 s ends BirdAura's cast, which clears svash2_s_3[idle_anim] at once — its IdleAnim cuts the clip then. Real sim events;
// their fx fed to a UnitView (render/app.js → UnitView.onSignalFx) on the headless fake PIXI (test/render/fakepixi.js).

import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { installFakePixi, fakeViewCtx } from './fakepixi.js';
import { presetCamera } from '../../public/js/render/projection.js';
import { spineEntry, hasBackSpine } from '../../public/js/assets.js';
import { makeBattle, enemyRec, chessRec } from '../helpers/battleHarness.js';
import { getDefaultSource } from '../../server/sim/simdata.js';
import { TICK } from '../../server/sim/constants.js';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const assets = JSON.parse(readFileSync(path.join(ROOT, 'data/assets.json'), 'utf8'));
const ID = 'chess_char_5_14_b';
const S3 = getDefaultSource().rawChess(ID).skills.find((s) => s.skillId === 'skchr_svash2_3').index;

let fake, UnitView;
before(async () => {
  fake = installFakePixi();
  ({ UnitView } = await import('../../public/js/render/units.js'));
});
after(() => fake.restore());

const tick = () => new Promise((r) => setImmediate(r));
const cam = () => presetCamera('normal', { width: 1280, height: 720 });
const store = () => ({
  picture: () => null,
  image: async () => null,
  hasBack: (id) => hasBackSpine(assets, id),
  spineEntry: (id, o) => spineEntry(assets, id, o),
  spine: { acquire: async (e) => ({ animations: Object.keys(e.animations || {}).map((name) => ({ name })) }), release() {} },
});
/** His UnitView on the real manifest, S3 on and idle a while. */
async function view() {
  const v = new UnitView(fakeViewCtx(fake.P, { assets: store(), cam }),
    { id: 1, side: 'ally', kind: 'op', defId: 'char_1045_svash2', spine: 'char_1045_svash2', tier: 5, x: 3, y: 10, maxHp: 2000, dir: 'RIGHT', skillIndex: 2 });
  await tick(); await tick();
  assert.ok(v.actor, 'Spine model built');
  v.setSkill(true);
  secs(v, 3);
  assert.equal(v.actor.mode, 'base', 'past Skill_3_Begin');
  return v;
}
const secs = (v, s) => { for (let i = 0; i < Math.round(s / TICK); i++) v.update(TICK, cam(), i * TICK); };

/**
 * S3 on, an operator knocked out and stood up again so the bird lands on it; `near`: an enemy he attacks meanwhile; `leave`:
 * the operator knocked out again that many s after the landing. The events of him from the landing on, each with its time.
 */
function land(near, leave = null) {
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
  let landed = null;
  for (let i = 0; i < 2 / TICK; i++) {
    const from = h.events.length;
    if (leave != null && landed != null && a.alive && h.b.time + 1e-9 >= landed + leave) h.b.dealDamage(null, a, { amount: 1e9, type: 'true' });
    h.step();
    for (const e of h.events.slice(from)) {
      if ((e[0] === 'face' && e[1] === u.id) || (e[0] === 'fx' && e[1] === 'svashBird' && e[4]?.id === u.id)) out.push([h.b.time, e]);
      if (e[0] === 'fx' && e[1] === 'svashBird' && e[4]?.id === u.id && e[4].on === 1) landed ??= h.b.time;
    }
  }
  assert.ok(h.events.length > seen);
  return { u, a, out, h };
}

test('the manifest: the S3 role names Skill_3_Deploy for BirdAura (front and back)', () => {
  for (const side of ['front', 'back']) assert.deepEqual(assets.chars.char_1045_svash2.spine[side].anims.skills[2].signals, { birdAura: 'Skill_3_Deploy' });
});

test('idle: he turns to the operator, plays Skill_3_Deploy at speed 1, and turns back 1.1 s later', async () => {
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
  // the clip: the landing fx as render/app.js hands it on (its `on` 1 is the bird's, not a held channel)
  const v = await view();
  v.onSignalFx(ev[4]);
  assert.equal(v.actor.current, 'Skill_3_Deploy');
  assert.equal(v.actor.spine.state.tracks[0].timeScale, 1, 'at its own speed');
  secs(v, 1.05);
  assert.equal(v.actor.current, 'Skill_3_Deploy', 'still on at 1.05 s');
  secs(v, 0.1);
  assert.equal(v.actor.current, 'Skill_3_Idle', 'over at IdleAnim (1.1 s)');
});

test('the operator leaving within the 1.1 s: IdleAnim comes then — the bird\'s off fx cuts Skill_3_Deploy, and he turns back', async () => {
  const { a, out } = land(false, 0.4);
  const on = out.find(([, e]) => e[0] === 'fx' && e[4].on === 1);
  const off = out.find(([, e]) => e[0] === 'fx' && e[4].on === 0);
  assert.ok(on && off, JSON.stringify(out));
  assert.ok(off[0] - on[0] < 0.5, `the bird left early (${off[0] - on[0]})`);
  assert.deepEqual([off[1][4].ally, off[1][4].signal, off[1][4].own], [a.id, 'birdAura', 1]);
  const back = out.filter(([, e]) => e[0] === 'face' && e.length === 2);
  assert.deepEqual(back.map(([t]) => t), [off[0]], 'IdleAnim turns him back as the bird leaves, not 1.1 s after the landing');
  const v = await view();
  v.onSignalFx(on[1][4]);
  secs(v, off[0] - on[0]);
  assert.equal(v.actor.current, 'Skill_3_Deploy');
  v.onSignalFx(off[1][4]);
  secs(v, 2 * TICK);
  assert.equal(v.actor.current, 'Skill_3_Idle', 'Idle (his S3 idle) at once');
  // an off fx with nothing of his clip running leaves the clip alone
  v.onSwing(0.3, 'none');
  const swing = v.actor.current;
  v.onSignalFx(off[1][4]);
  secs(v, TICK);
  assert.equal(v.actor.current, swing);
});

test('the operator leaving while he attacks: no IdleAnim clip in its off fx', () => {
  const { out } = land(true, 0.4);
  const off = out.find(([, e]) => e[0] === 'fx' && e[4].on === 0);
  assert.ok(off, JSON.stringify(out));
  assert.equal(off[1][4].signal, undefined);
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
