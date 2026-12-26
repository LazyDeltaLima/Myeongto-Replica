// test/render/texas2-skill-fx.test.js — 缄默德克萨斯's skill effects, maintainer report (2026-10-08, docs/rules/fx.md 「텍사스 디 오메르토사 S2 발동·S3 검우」).
//: her S2 activation texas2_birth_02_start stood as a frozen picture — the player played clips[0] (the root's) only,
// and the 4 slashes are nested sub-prefabs with their own clips (fxplayer.js FxInstance plays every clip now).
//: her S3 剑雨滂沱's rain showed no falling sword. The sim's 'swordRain' drew texas2_skill_03_hit, a name the
// client never plays (a spark, no sword); ModeWithSwordRain's EmitSword shoots projectile_chr_texas2_s3_sword_rain, whose
// _effectsToTargetWhenStart is texas2_skill_03_hit_02 — the skill's target effect in modes.json (char_modes.py).

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, existsSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { NO_DATA, withLayer } from '../helpers/fxDryLayer.js';
import { UF } from '../../shared/constants.js';
import { enemyRec, makeBattle } from '../helpers/battleHarness.js';
import { familySource } from '../helpers/sourceFamily.js';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const SRC = familySource('public/js/render/fxgame.js');
const MODES = JSON.parse(readFileSync(path.join(ROOT, 'tools/assets/local-char-modes.json'), 'utf8'));
const FX = path.join(ROOT, 'public/assets/local/fx/texas2');
const HIT02 = path.join(FX, 'texas2_skill_03_hit_02.json');
const BIRTH = path.join(FX, 'texas2_birth_02_start.json');

test('her S3 binding: the rain\'s target effect is the projectile\'s texas2_skill_03_hit_02', () => {
  assert.deepEqual(MODES.char_1028_texas2.skills[2].target, ['texas2_skill_03_hit_02']);
});

test('a swordRain draws the skill\'s bound target effect, not a name picked by hand', () => {
  const at = SRC.indexOf("e[1] === 'swordRain'");
  assert.ok(at > 0);
  const branch = SRC.slice(at, SRC.indexOf('return true;', at));
  assert.match(branch, /extracted\(src, skillBind\(src\)\?\.target\)/);
  assert.doesNotMatch(SRC, /'texas2_skill_03_hit'/, 'the spark the client never plays is not drawn');
});

// 2026-12-25: S2 / S3 are an ability sequence, `1Frame` (two frames) → the burst ability, whose `_castEffects` and Start_n clip start as
// it is cast (fxmap.js STEP_CASTS, docs/rules/render.md 「모드 Born 짝」); they started with the skill before
const BURST = { 1: ['texas2_birth_02_start', 'texas2_birth_02_start_02'], 2: ['texas2_skill_03_range_start', 'texas2_skill_03_start'] };
const LOOP = { 1: 'texas2_skill_02_buff', 2: 'texas2_skill_03_buff' };

test('her S2 / S3 cast effects start two frames after the skill, her skill\'s buffs with it — at every deployment and recast', { skip: NO_DATA }, () => withLayer(async ({ layer, take }) => {
  const id = 'chess_char_4_16_a';
  for (const index of [1, 2]) {
    const h = makeBattle({ defs: { enemies: { enemy_dummy: enemyRec({ key: 'enemy_dummy', hp: 1e8, speed: 0 }) } }, units: [{ chessId: id, row: 10, col: 4, skillIndex: index }], timeLimit: 60 });
    h.step();
    const u = h.unit(id);
    const views = new Map([[u.id, { id: u.id, x: 0, y: 0, alive: true, flags: 0, info: { id: u.id, side: 'ally', defId: 'char_1028_texas2', skillIndex: index } }]]);
    let seen = h.events.length;
    const ran = [];   // [the tick that ran, names]
    const step = () => {
      h.step();
      const all = h.events;
      for (; seen < all.length; seen++) layer.onEvent(all[seen], views);
      layer.update(h.TICK, { dist: 20 }, { width: 1, height: 1 });
      ran.push([Math.round(h.b.time / h.TICK) - 1, take().map((x) => x.split('@')[0])]);
    };
    const tickOf = (name) => ran.find(([, l]) => l.includes(name))?.[0];
    for (const how of ['redeploy', 'recast']) {
      if (how === 'redeploy') { step(); h.b.retreat(u); for (let i = 0; i < 20; i++) step(); }
      else for (let i = 0; i < 40; i++) step();   // (past texas2_recast_not_valid)
      ran.length = 0;
      let at = Math.round(h.b.time / h.TICK);
      if (how === 'redeploy') assert.ok(h.b.redeploy(u, { free: true }));
      else { const n = u.skill.activations; h.b.kill(h.spawn('enemy_dummy', { pos: [9, 0] }), u); while (u.skill.activations === n) { step(); at = ran.at(-1)[0]; } }
      for (let i = 0; i < 5; i++) step();
      for (const n of BURST[index]) assert.equal(tickOf(n) - at, 2, `S${index + 1} ${how}: ${n} (docs/rules/render.md 「모드 Born 짝」)`);
      assert.ok(tickOf(LOOP[index]) - at <= 1, `S${index + 1} ${how}: ${LOOP[index]} with the skill`);
    }
  }
}));

test('a skill started from its snapshot flag alone (an opening deployment) leaves the next \'skill\' event its effects', { skip: NO_DATA }, () => withLayer(async ({ layer, take }) => {
  const v = { id: 1, x: 0, y: 0, alive: true, flags: UF.SKILL, info: { id: 1, side: 'ally', defId: 'char_1028_texas2', skillIndex: 1 } };
  const views = new Map([[1, v], [9, { id: 9, x: 1, y: 0, alive: true, flags: 0, info: { id: 9, side: 'enemy', defId: 'enemy_x' } }]]);
  layer.onEvent(['atk', 1, 9, 'none'], views);
  assert.ok(take().some((x) => x.startsWith(LOOP[1])), 'by its flag');
  layer.onEvent(['skill', 1, 0], views);
  v.flags = 0;
  take();
  layer.onEvent(['skill', 1, 1], views);
  assert.ok(take().some((x) => x.startsWith(LOOP[1])), 'and by the next event');
}));

test('the extracted hit_02 drops its sword from 5.5 tiles up in 0.13 s (skipped without public/assets)', { skip: !existsSync(HIT02) && 'no extracted fx' }, () => {
  const d = JSON.parse(readFileSync(HIT02, 'utf8'));
  const z = d.nodes.findIndex((n) => n.name === 'z');
  assert.equal(d.nodes[d.nodes.findIndex((n) => n.name === 'luojian') + 1].name, 'z');
  const pos = d.clips[0].tracks.find((t) => t.node === z && t.prop === 'pos');
  const keys = pos.curves[2];
  assert.equal(keys.at(-1)[0], 0.1333);
  assert.equal(keys.at(-1)[4], 0);
  assert.equal(keys[1][4], -5.5);
});

test('her S2 activation: the 4 nested slashes fade out within 1 s, the effect ends with its 2 s root clip (skipped without public/assets)', { skip: !existsSync(BIRTH) && 'no extracted fx' }, async () => {
  const THREE = await import('../../public/vendor/three.module.js');
  const fxp = await import('../../public/js/render/fxplayer.js');
  const def = JSON.parse(readFileSync(BIRTH, 'utf8'));
  assert.equal(def.clips.length, 5, 'the root + 4 slashes');
  // no textures / meshes are fetched here: a stand-in triangle and texture (the clip binding only needs the materials)
  const tri = () => { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute([0, 0, 0, 1, 0, 0, 0, 1, 0], 3)); g.setIndex([0, 1, 2]); return g; };
  def.geoms = new Proxy({}, { get: () => tri() });
  def.lib = { texture: () => new THREE.Texture() };
  // every clip at once here (its FxDelays — the root 0.15 s, the slashes' own — are fx-face-delay.test.js's)
  const inst = new fxp.FxInstance(def, { quality: 'high', delays: false });
  const slashes = def.clips.slice(1).map((c) => inst.clipTracks.filter((b) => c.tracks.includes(b.tr)));
  assert.ok(slashes.every((b) => b.length > 0), 'every slash clip drives its nodes');
  const alpha = (b) => b.filter((x) => x.kind === 'matComp' && x.axis === 'w').map((x) => x.u.value.w);
  inst.update(0.05);
  assert.ok(slashes.some((b) => alpha(b).some((a) => a > 0.1)), 'the slashes show');
  inst.update(0.95);
  assert.ok(slashes.every((b) => alpha(b).every((a) => a < 0.01)), 'and are gone at 1 s');
  assert.equal(inst.clipLen, 2);
  inst.dispose();
});

// (maintainer's decision 2026-10-08: the texas2 bundle re-extracted first): the blades are Unity's built-in Quad
// (`unity default resources`, PathID 10210), read by tools/local-extract/fx_extract.py mesh_ref from the client's own file
test('the falling sword\'s blade nodes carry the built-in Quad mesh (skipped without public/assets)', { skip: !existsSync(HIT02) && 'no extracted fx' }, () => {
  const d = JSON.parse(readFileSync(HIT02, 'utf8'));
  for (const n of ['jian', 'jian1', 'add']) assert.match(d.nodes.find((x) => x.name === n)?.mesh?.mesh || '', /^Quad_000027e2$/, n);
  assert.ok(!d.clips.some((c) => c.tracks.some((t) => t.prop.startsWith('attr:'))), 'their material tracks resolve now');
  const q = JSON.parse(readFileSync(path.join(FX, '..', 'mesh', 'Quad_000027e2.json'), 'utf8'));
  assert.deepEqual(q.idx, [0, 3, 1, 3, 0, 2]);
  assert.equal(q.pos.length, 12);
});

// the client switches the falling blades off as they land (m_IsActive 0.2 s; texas2_skill_03_start 0.37 s) — they stayed to the
// end of the 1.53 s clip before (maintainer's decision 2026-10-08 「공식과 동일하게」)
test('her S3 range start: the 4 falling blades are switched off as they land (skipped without public/assets)', { skip: !existsSync(path.join(FX, 'texas2_skill_03_range_start.json')) && 'no extracted fx' }, async () => {
  const THREE = await import('../../public/vendor/three.module.js');
  const fxp = await import('../../public/js/render/fxplayer.js');
  const def = JSON.parse(readFileSync(path.join(FX, 'texas2_skill_03_range_start.json'), 'utf8'));
  const tri = () => { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute([0, 0, 0, 1, 0, 0, 0, 1, 0], 3)); g.setIndex([0, 1, 2]); return g; };
  def.geoms = new Proxy({}, { get: () => tri() });
  def.lib = { texture: () => new THREE.Texture() };
  const inst = new fxp.FxInstance(def, { quality: 'high' });
  const blades = def.nodes.map((n, i) => (n.name === 'jian' && n.mesh ? inst.nodes[i] : null)).filter(Boolean);
  const switched = blades.filter((o) => inst.clipTracks.some((b) => b.kind === 'active' && b.o === o));
  assert.equal(switched.length, 4, 'the 4 falling blades carry a switch');
  // 2026-10-11 (maintainer decision 16): its root FxDelay (`face.fxDelay`, 0.5 s) first — nothing drawn meanwhile
  const wait = def.face?.fxDelay || 0;
  if (wait) { inst.update(wait / 2); assert.equal(inst.unity.visible, false, 'not shown during its FxDelay'); inst.update(wait / 2); }
  inst.update(0.1);
  assert.ok(switched.every((o) => o.visible), 'falling');
  inst.update(0.15);
  assert.ok(switched.every((o) => !o.visible), 'gone once landed');
  inst.dispose();
});
