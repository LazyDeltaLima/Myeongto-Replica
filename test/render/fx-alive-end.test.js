// test/render/fx-alive-end.test.js — 2026-12-13 (official client ParticleEffect._CheckIfAlive, docs/rules/fx.md 「붙는 지점
// 크기·멈춤·끝 시간」): a root ParticleEffect without `_maxLifetime` is taken back whole at the first check, every 0.5 s of game
// time from when it was made, where it has played and its first particle system with those below it is no longer alive —
// the extraction's `alive` (tools/local-extract/fx_extract.py alive_end). Its clips, meshes and other branches go with it.

import { test } from 'node:test';
import assert from 'node:assert/strict';

const mm = (s) => ({ m: 0, s });
const sys = (over = {}) => ({
  dur: 5, loop: false, delay: mm(0), speedMul: 1, space: 0, scaling: 1, prewarm: false, life: mm(5), speed: mm(0),
  color: { m: 0, a: [1, 1, 1, 1] }, size: mm(0.1), rot: mm(0), max: 1000, gravity: mm(0), flipRot: 0, rate: mm(20), bursts: [], mods: {},
  shape: { type: 10, radius: 1, angle: 0, arc: 360, thick: 1, length: 1, pos: [0, 0, 0], rotE: [0, 0, 0], scale: [1, 1, 1], box: [0, 0, 0] },
  render: { mode: 0, mat: 'm', mesh: null, align: 0, pivot: [0, 0, 0], order: 0 }, ...over,
});
const node = (name, parent, extra = {}) => ({ name, parent, active: true, pos: [0, 0, 0], rot: [0, 0, 0, 1], scale: [1, 1, 1], ...extra });

/** A 5 s system and a 5 s clip: by themselves they last 10 s. */
async function make(extra = {}, opts = {}) {
  const fxp = await import('../../public/js/render/fxplayer.js');
  const def = {
    name: 'a', duration: 10, nodes: [node('root', -1), node('p', 0, { ps: sys() })], geoms: {}, lib: { texture: () => null },
    clips: [{ name: 'c', len: 5, loop: false, tracks: [] }],
    materials: { m: { shader: 'Torappu/Particles/Additive', tex: { _MainTex: { img: 't', tiling: [1, 1], offset: [0, 0] } }, floats: {}, colors: {} } }, ...extra,
  };
  return new fxp.FxInstance(def, { quality: 'high', ...opts });
}

/** Game seconds (1/30 s frames, × speed as the live loop gives them) until the effect is done, or Infinity within 12 s. */
function endsAt(inst, speed = 1) {
  for (let f = 1; f <= 360; f++) {
    inst.update(speed / 30);
    if (inst.done) return f / 30;
  }
  return Infinity;
}

test('alive: taken back at the first 0.5 s check past it — clip and live particles with it', async () => {
  const inst = await make({ alive: 1.2 });
  const t = endsAt(inst);
  assert.ok(Math.abs(t - 1.5) < 0.04, `the check at 1.0 s finds it alive, the one at 1.5 s ends it (${t})`);
  assert.ok(inst.stopping && inst.systems.every((s) => s.n === 0), 'everything goes at once (FinishMe(true))');
});

test('alive: the checks run from when it was made, the end counts from when it played (root FxDelay)', async () => {
  const inst = await make({ alive: 1.2, face: { fxDelay: 0.4 } });
  const t = endsAt(inst);
  assert.ok(Math.abs(t - 2) < 0.04, `played at 0.4 s: 1.1 s in at the 1.5 s check, ended at the 2.0 s one (${t})`);
});

test('alive: the checks are game time — at playback speed 2 each is 1 effect second apart', async () => {
  const inst = await make({ alive: 1.2 }, { speed: 2 });
  const t = endsAt(inst, 2);
  assert.ok(Math.abs(t - 1) < 0.04, `effect time 1.0 at the 0.5 s check, 2.0 at the 1.0 s one (${t} game s)`);
});

test('without alive the client does not end it by itself: the player waits for its systems and clip as before', async () => {
  const inst = await make();
  const t = endsAt(inst);
  assert.ok(t > 5, `nothing cuts it at a check (${t})`);
  const held = await make({ alive: 1.2 }, { hold: 0.5 });
  assert.equal(endsAt(held), Infinity, 'a mark frozen before its end (hold) never reaches it');
});

test('a node a clip switches on plays its system only when it is playOnAwake (ps.awake false: stays stopped)', async () => {
  // 2026-12-14, official client — the engine's ParticleSystem.AwakeFromLoad (docs/rules/fx.md 「붙는 지점 크기·멈춤·끝 시간」)
  const on = [[-3.4e38, 0, 0, 0, 0], [0, 0, 0, 0, 0], [1, 0, 0, 0, 1]];   // m_IsActive: off, on at 1 s
  const clips = [{ name: 'c', len: 5, loop: false, tracks: [{ node: 1, prop: 'attr:2086281974', type: 1, curves: [on] }] }];
  for (const [awake, want] of [[undefined, true], [false, false]]) {
    const inst = await make({ clips, nodes: [node('root', -1), node('p', 0, { ps: sys(awake === false ? { awake } : {}) })] });
    for (let f = 0; f < 45; f++) inst.update(1 / 30);
    assert.equal(inst.systems[0].n > 0, want, `awake ${awake}: particles 0.5 s after the node comes on`);
    inst.dispose();
  }
});
