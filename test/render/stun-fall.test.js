// test/render/stun-fall.test.js — a stunned operator's pose (docs/rules/render.md 「아군 기절 모션」): the client's
// Character.States.StunState.OnEnter plays the model's "Stun" clip, else its "Die" clip, so an operator without a Stun
// clip falls and lies until the stun ends (render/spine.js SpineActor._enterStun, render/units.js _stunPose) — one facing
// UP on its Front model, like a knocked-out one (_wantsBack) —, and the poses of the other control states.
// Headless fake PIXI (test/render/fakepixi.js) with the real manifest entries (data/assets.json).

import { test, describe, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { installFakePixi, fakeViewCtx } from './fakepixi.js';
import { presetCamera } from '../../public/js/render/projection.js';
import { spineEntry, hasBackSpine } from '../../public/js/assets.js';
import { ANIM, UF } from '../../shared/constants.js';
import { flagsOf, unitTuple } from '../../server/sim/snapshot.js';
import { BORN_TIME, TICK } from '../../server/sim/constants.js';
import { makeBattle, enemyRec } from '../helpers/battleHarness.js';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const M = JSON.parse(readFileSync(path.join(ROOT, 'data/assets.json'), 'utf8'));
const CAPER = 'char_4100_caper';   // 跃跃: no Stun clip, no Die clip in its Back skeleton
const ROSMON = 'char_391_rosmon';  // 迷迭香: a Stun clip of its own
const BUBBLE = 'char_381_bubble';  // 泡泡: a Stun clip played once (prefab loop 0)
const TITI = 'char_4056_titi';     // 缇缇: S2 sleeps on Skill_2_Idle
const SKADI2 = 'char_1012_skadi2'; // 浊心斯卡蒂: Stun_Begin, then a looping Stun

let fake, UnitView, SpineActor;
before(async () => {
  fake = installFakePixi();
  ({ UnitView } = await import('../../public/js/render/units.js'));
  ({ SpineActor } = await import('../../public/js/render/spine.js'));
});
after(() => fake.restore());

const tick = () => new Promise((r) => setImmediate(r));
const settle = async () => { await tick(); await tick(); };
const cam = () => presetCamera('normal', { width: 1280, height: 720 });
let clockT = 0;
const frames = (v, n, dt = 1 / 60) => { for (let i = 0; i < n; i++) { clockT += dt; v.update(dt, cam(), clockT); } };
const store = () => ({
  picture: () => null,
  image: async () => null,
  hasBack: (id) => hasBackSpine(M, id),
  spineEntry: (id, o) => spineEntry(M, id, o),
  spine: { acquire: async (e) => ({ animations: Object.keys(e.animations || {}).map((name) => ({ name })) }), release: () => {} },
});
async function op(id, dir) {
  const v = new UnitView(fakeViewCtx(fake.P, { assets: store(), cam }), { id: 5, side: 'ally', kind: 'chess', defId: id, spine: id, tier: 1, x: 5, y: 10, maxHp: 1000, dir });
  await settle();
  frames(v, 5);
  return v;
}
const front = (id) => M.chars[id].spine.front;
const back = (id) => M.chars[id].spine.back;
const sample = (anim, flags = 0, hp = 1000) => ({ x: 5, y: 10, hp, maxHp: 1000, sp: 0, spMax: 0, flags, anim, vx: 0, vy: 0 });
const STUNNED = sample(ANIM.STUN, UF.STUNNED);
const actor = (entry) => new SpineActor({ animations: Object.keys(entry.animations).map((name) => ({ name })) }, entry);

describe('an operator stunned (snapshot UF.STUNNED)', () => {
  test('without a Stun clip it falls on Die, lies there, and stands up on Idle when the stun ends', async () => {
    assert.equal(front(CAPER).anims.stun, null, 'the model has no Stun clip');
    const v = await op(CAPER, 'RIGHT');
    const a = v.actor;
    v.sync(STUNNED, 1);
    assert.equal(a.current, 'Die');
    assert.equal(a.spine.state.tracks[0].loop, false, 'played once: its last frame holds');
    assert.equal(a.frozen, false);
    frames(v, 120);
    v.sync(STUNNED, 3);
    assert.equal(v.actor, a, 'facing RIGHT: one model, no swap');
    assert.equal(a.current, 'Die', 'still down');
    v.sync(sample(ANIM.IDLE), 4);
    assert.equal(a.current, 'Idle');
    assert.equal(a.spine.state.tracks[0].loop, true);
    assert.equal(a.mode, 'base');
  });

  test('a model with a Stun clip plays it (迷迭香)', async () => {
    const v = await op(ROSMON, 'RIGHT');
    v.sync(STUNNED, 1);
    assert.equal(v.actor.current, 'Stun');
  });

  test('an operator\'s Stun clip without a Stun_Begin plays once and holds (泡泡: prefab loop 0); after a Begin it loops', async () => {
    const v = await op(BUBBLE, 'RIGHT');
    const a = v.actor;
    v.sync(STUNNED, 1);
    assert.equal(a.current, 'Stun');
    assert.equal(a.spine.state.tracks[0].loop, false, 'played once: its last frame holds');
    frames(v, 120);
    v.sync(STUNNED, 3);
    assert.equal(a.current, 'Stun', 'still the same pose, not replayed');
    v.sync(sample(ANIM.IDLE), 4);
    assert.equal(a.current, 'Idle');
    const s = actor(front(SKADI2));
    const queued = [];
    const add = s.spine.state.addAnimation;
    s.spine.state.addAnimation = (i, name, loop) => { queued.push([name, !!loop]); return add(i, name, loop); };
    s.setBase('stun', 'fall');
    assert.equal(s.current, 'Stun_Begin');
    assert.deepEqual(queued, [['Stun', true]], 'the Stun after its Begin loops (prefab loop 1)');
  });

  test('facing UP: it lies on the Front model\'s Die and stands up on its Back model', async () => {
    const v = await op(CAPER, 'UP');
    assert.equal(v.actor.entry, back(CAPER));
    v.sync(STUNNED, 1);
    frames(v, 1);
    await settle();
    assert.equal(v.actor.entry, front(CAPER), 'the Front model, which has a fall');
    assert.equal(v.actor.current, 'Die');
    v.sync(sample(ANIM.IDLE), 3);
    frames(v, 1);
    await settle();
    assert.equal(v.actor.entry, back(CAPER), 'standing again: the Back model');
    assert.equal(v.actor.current, 'Idle');
  });

  test('knocked out while it lies stunned: the dead-like dummy falls anew', async () => {
    const v = await op(CAPER, 'RIGHT');
    const a = v.actor;
    v.sync(STUNNED, 1);
    const e = a.spine.state.tracks[0];
    v.die();
    assert.equal(a.current, 'Die');
    assert.notEqual(a.spine.state.tracks[0], e, 'from the clip\'s start: a new model (SpineActor.fall)');
    assert.equal(a.mode, 'die');
  });
});

// docs/rules/render.md 「아군 기절 모션」: FreezeState stops the clip, DozeState plays Idle at 0.65, an enemy's LevitateState
// plays Idle; a sleeping enemy is in its StunState.
describe('the other control states', () => {
  const at = (a) => a.spine.state.tracks[0];

  test('a freeze stops the clip where it is, also on a model with a Stun clip', async () => {
    for (const id of [CAPER, BUBBLE]) {
      const v = await op(id, 'RIGHT');
      v.sync(sample(ANIM.STUN, UF.FROZEN), 1);
      assert.deepEqual([v.actor.current, v.actor.frozen], ['Idle', true], id);
      v.sync(sample(ANIM.IDLE), 2);
      assert.equal(v.actor.frozen, false);
    }
  });

  test('a sleeping ally stands on its Idle clip at 0.65, also out of a stun; awake the clip runs on at 1', async () => {
    const v = await op(CAPER, 'RIGHT');
    const e = at(v.actor);
    v.sync(sample(ANIM.STUN, UF.SLEEP), 1);
    assert.deepEqual([v.actor.current, v.actor.frozen, at(v.actor).timeScale], ['Idle', false, 0.65]);
    assert.ok(at(v.actor) === e, 'the same clip: not set anew');
    v.sync(sample(ANIM.IDLE), 2);
    assert.ok(at(v.actor) === e && e.timeScale === 1);
    v.sync(STUNNED, 3);
    assert.equal(v.actor.current, 'Die');
    v.sync(sample(ANIM.STUN, UF.SLEEP | UF.FROZEN), 4);
    assert.deepEqual([v.actor.current, at(v.actor).timeScale], ['Idle', 0.65], 'the sleep takes over from a stun and a freeze');
  });

  test('缇缇 S2: she sleeps on Skill_2_Idle; the skill over, Skill_2_End leads out of it', () => {
    const e = front(TITI), s = e.anims.skills[1];
    const a = actor({ ...e, anims: { ...e.anims, skill: s } });
    a.setSkill(true);
    a.setBase('stun', 'doze');
    assert.equal(a.current, 'Skill_2_Idle');
    a.setSkill(false);
    a.setBase('idle');
    assert.equal(a.current, 'Skill_2_End');
  });

  test('a freeze that outlives the stun holds the fallen pose, on the Front model; a stun after it falls anew', async () => {
    const v = await op(CAPER, 'UP');
    v.sync(STUNNED, 1);
    frames(v, 1);
    await settle();
    const e = at(v.actor);
    v.sync(sample(ANIM.STUN, UF.FROZEN), 2);
    frames(v, 1);
    await settle();
    assert.equal(v.actor.entry, front(CAPER), 'still the model it lies down with');
    assert.deepEqual([v.actor.current, v.actor.frozen], ['Die', true]);
    v.sync(STUNNED, 3);
    assert.equal(v.actor.current, 'Die');
    assert.ok(at(v.actor) !== e, 'the StunState entered again');
    v.sync(sample(ANIM.STUN, UF.STUNNED | UF.FROZEN), 4);
    assert.equal(v.actor.frozen, false, 'stunned and frozen: the stun shows');
  });

  test('a stun without a pose (an enemy: Enemy.States.StunState plays only a Stun clip) freezes the clip', () => {
    const a = actor(front(CAPER));
    a.setBase('stun');
    assert.deepEqual([a.current, a.frozen], ['Idle', true]);
    a.setBase('idle');
    assert.deepEqual([a.current, a.frozen], ['Idle', false]);
  });

  test('an enemy: its Stun clip stunned or asleep, stopped when frozen, Idle while levitated', async () => {
    const id = Object.keys(M.enemies).find((k) => M.enemies[k].spine?.anims?.stun?.loop && !M.enemies[k].spine.anims.stun.begin && M.enemies[k].spine.anims.idle);
    const { idle, stun } = M.enemies[id].spine.anims;
    const enemy = async () => {
      const v = new UnitView(fakeViewCtx(fake.P, { assets: store(), cam }), { id: 6, side: 'enemy', kind: 'enemy', defId: id, spine: id, x: 5, y: 10, maxHp: 1000 });
      await settle();
      frames(v, 5);
      return v;
    };
    for (const [flags, clip, frozen] of [[UF.STUNNED, stun.loop, false], [UF.SLEEP, stun.loop, false], [UF.FROZEN, idle, true]]) {
      const v = await enemy();
      v.sync(sample(ANIM.STUN, flags), 1);
      assert.deepEqual([v.actor.current, v.actor.frozen], [clip, frozen], `${id} flag ${flags}`);
    }
    const v = await enemy();
    v.statuses.add('levitate');
    v.sync(sample(ANIM.STUN, UF.STUNNED), 1);
    assert.deepEqual([v.actor.current, v.actor.frozen], [idle, false], `${id} levitated`);
  });

  test('the snapshot shows a stun beside a freeze (the real battle)', () => {
    const h = makeBattle({ defs: { enemies: { enemy_dummy: enemyRec({ key: 'enemy_dummy', hp: 1e6, speed: 0 }) } }, enemies: [{ key: 'enemy_dummy', pos: [10, 8] }], content: 'none', autoFinish: false });
    h.step();
    const e = h.enemy('enemy_dummy');
    h.b.applyStatus(e, 'freeze', { duration: 5 });
    assert.equal(flagsOf(e) & (UF.STUNNED | UF.FROZEN), UF.FROZEN);
    h.b.applyStatus(e, 'stun', { duration: 5 });
    assert.equal(flagsOf(e) & (UF.STUNNED | UF.FROZEN), UF.STUNNED | UF.FROZEN);
  });
});

// The client's unit under a stun is not in its StunState at once: BornState asks as it ends, the Skill state of a protected cast
// (data `cast.keepPre`) once its ability has spelled. The clip under way plays on until then.
describe('a stun the state machine has not taken yet (the real battle\'s snapshot, shown)', () => {
  const WHY = 'docs/rules/render.md 「아군 기절 모션」 (server/sim/snapshot.js stunWaits)';
  const DUMMY = { stats: { maxHp: 1e9, atk: 0, def: 0, res: 0, moveSpeed: 0, attackInterval: 1 } };
  const battle = async (unit, bornTime) => {
    const h = makeBattle({ timeLimit: 200, autoFinish: false, units: [{ uid: 1, row: 10, col: 5, ...unit }], enemies: [], defs: { dummy: DUMMY }, flags: { bornTime } });
    h.step();
    const u = h.unit(1), v = await op(u.def.charId, 'RIGHT');
    const show = () => {
      const [, x, y, hp, maxHp, sp, spMax, flags, anim] = unitTuple(u, h.b.time);
      v.sync({ x, y, hp, maxHp, sp, spMax, flags, anim, vx: 0, vy: 0 }, h.b.time);
      return v.actor;
    };
    return { h, b: h.b, u, v, show };
  };

  test('deployed: Start plays on through the born state, then it falls', async () => {
    for (const status of ['stun', 'freeze', 'sleep']) {
      const { h, b, u, v, show } = await battle({ chessId: 'chess_char_2_07_a' }, BORN_TIME);
      v.actor.deploy();
      const start = v.actor.current;
      assert.equal(v.actor.mode, 'deploy', 'the model has a deploy clip');
      b.applyStatus(u, status, { duration: 5, force: true });
      h.step();
      assert.ok(!u.canAct && flagsOf(u) & (UF.STUNNED | UF.FROZEN | UF.SLEEP), 'the status is on, and shown as one');
      const a = show();
      assert.deepEqual([a.mode, a.current, a.frozen, v.lies], ['deploy', start, false, false], `${status} — ${WHY}`);
      h.step(Math.ceil((u.bornUntil - b.time) / TICK) + 1);
      assert.equal(show().mode, 'stun', `the born state is over: ${status} — ${WHY}`);
    }
  });

  test('a protected cast (凛御银灰 S2): the skill clip plays to its strike, then he is stunned; any other time at once', async () => {
    const { h, b, u, show } = await battle({ chessId: 'chess_char_5_14_a', skillIndex: 1 }, 0);
    h.step(40);
    assert.ok(u.skill.activate('test', { free: true }));
    show();
    b.applyStatus(u, 'stun', { duration: 5, force: true });
    let shown = 0;
    while (u.skill.keepsState) { assert.notEqual(show().mode, 'stun', WHY); shown++; h.step(); }
    assert.ok(shown > 3, 'the wait for the strike was seen');
    h.step();
    assert.equal(show().mode, 'stun', WHY);
    const o = await battle({ chessId: 'chess_char_5_14_a', skillIndex: 1 }, 0);
    o.h.step(40);
    o.b.applyStatus(o.u, 'stun', { duration: 5, force: true });
    o.h.step();
    assert.equal(o.show().mode, 'stun', 'standing: at once');
  });

  test('stunned in the born state it cannot use abilities: the opening clip of a later step is not played (缄默德克萨斯 S3)', async () => {
    const v = await op('char_1028_texas2', 'RIGHT');
    let steps = 0;
    v.actor.castStep = v.actor.castStepEnd = () => { steps++; };
    v.sync(sample(ANIM.DEPLOY, UF.STUNNED), 1);
    v.onCastStep(); v.onCastStepEnd();
    assert.equal(steps, 0, 'AnimationEmitBehaviour checkCanUseAbilityFlag');
    v.sync(sample(ANIM.DEPLOY), 2);
    v.onCastStep();
    assert.equal(steps, 1);
  });
});
