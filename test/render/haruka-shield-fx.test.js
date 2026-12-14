// test/render/haruka-shield-fx.test.js — 遥 (char_4202_haruka)'s ShieldOnly, the bubble she casts with nothing to attack
// (op-haruka.js shieldTurn: a 'swing' whose 9th field names the child), casts no effect in any mode: the official charpack
// gives `_castEffects` only to each mode's `Body/Attack/AttackAndShield/FirstAttack` (S3: its `_replaceGroup`), none to
// `Body/Attack/ShieldOnly`. Until 2026-12-14 the S1–S3 swings cast that mode's FirstAttack start (haruka_skill_01_start …: the
// mode's list) and the Default one the name rule's haruka_attack_start_01. Now char_modes.py mode_parts gives the signalled
// child its own (empty) lists (talentAtk) and render/fxgame.js plays no name-rule start for an ability the bindings name
// (castGroup `part`). docs/rules/fx.md 「능력 묶음의 자식·COMBAT 상태 공격」.
//
// The kit's real events (the battle harness, as test/content/op_haruka.test.js fields her) go through a dry effect layer with
// the extracted bindings; skips without them.

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { makeBattle, chessRec, enemyRec } from '../helpers/battleHarness.js';
import { createFxLayer } from '../../public/js/render/fxgame.js';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const FX = path.join(ROOT, 'public/assets/local/fx');
const NO_DATA = !['index.json', 'modes.json'].every((f) => existsSync(path.join(FX, f))) && 'no extracted effects';
const ID = 'char_4202_haruka';
const START = ['haruka_skill_01_start', 'haruka_skill_02_start', 'haruka_skill_03_start'];
const macrotask = () => new Promise((r) => setImmediate(r));

/** The extracted effect files, as the browser fetches them. */
function serveFx() {
  const fetch0 = globalThis.fetch;
  globalThis.fetch = async (url) => {
    const m = /^\/assets\/local\/fx\/((?:[^/]+\/)?[^/]+\.json)$/.exec(String(url));
    const file = m && path.join(FX, ...m[1].split('/').map(decodeURIComponent));
    return file && !m[1].includes('..') && existsSync(file) ? { ok: true, json: async () => JSON.parse(readFileSync(file, 'utf8')) } : { ok: false, json: async () => null };
  };
  return () => { globalThis.fetch = fetch0; };
}

test('modes.json: ShieldOnly is its own (empty) ability in S1–S3, the ally side in Default', { skip: NO_DATA }, () => {
  const m = JSON.parse(readFileSync(path.join(FX, 'modes.json'), 'utf8'))[ID];
  assert.deepEqual(m.modes, ['Default', 'S1', 'S2', 'S3']);
  for (const i of [1, 2, 3]) assert.deepEqual(m.talentAtk[i], { ShieldOnly: { cast: [], trail: [], hit: [] } }, m.modes[i]);
  assert.deepEqual(m.sideFx[0].ally, { cast: [], trail: [], hit: [] }, 'Default: ShieldOnly is the ally side');
  assert.deepEqual([m.cast[1], m.cast[2]], [[START[0]], [START[1]]], 'the plain attack keeps the mode\'s start');
});

test('遥\'s ShieldOnly swing casts nothing in Default, S1, S2 and S3; her attacks cast their mode\'s start', { skip: NO_DATA }, async () => {
  const restore = serveFx();
  try {
    for (const skill of [0, 1, 2]) {
      const h = makeBattle({
        defs: { enemies: { enemy_dummy: enemyRec({ key: 'enemy_dummy', hp: 1e9, speed: 0, mass: 0 }) }, chess: { test_plain_a: chessRec({ id: 'test_plain_a', charId: 'char_test_plain', profession: 'CASTER', skill: null, stats: { maxHp: 2000, def: 0, res: 0 } }) } },
        timeLimit: 900, autoFinish: false, seed: 5, flags: { dpPerSec: 0, dpMax: 999 }, captureNoisy: true,
        units: [{ uid: 1, diy: { slot: 'chess_char_6_diy1_a', charId: ID, skillIndex: skill }, elite: true, row: 10, col: 5 },
          { uid: 2, chessId: 'test_plain_a', row: 11, col: 6 }, { uid: 3, chessId: 'test_plain_a', row: 9, col: 6 }],
      });
      h.step();
      const u = h.unit(1);
      let traces = [];
      const layer = createFxLayer({ host: null, above: null, quality: () => 'high', dry: true, trace: (p) => traces.push(p) });
      await macrotask(); // the index and bindings load
      const views = new Map();
      const add = (info) => { if (info?.id != null) views.set(info.id, { id: info.id, info, x: info.x ?? 0, y: info.y ?? 0, z: 0, alive: true, facing: 1, visFacing: 1, flags: 0, statuses: new Set() }); };
      for (const info of h.b.fieldMeta().units) add(info);
      const swings = [];   // { sig, skill, cast: the attackStart prefabs it played }
      let seen = 0;
      const feed = () => {
        for (; seen < h.events.length; seen++) {
          const e = h.events[seen];
          if (e[0] === 'spawn') add(e[1]);
          traces = [];
          layer.onEvent(e, views);
          if (e[0] === 'swing' && e[1] === u.id) {
            swings.push({ sig: e[8] ?? null, skill: u.skill.active, cast: traces.filter((p) => p.kind === 'attackStart').flatMap((p) => p.names) });
          }
        }
        layer.update(1 / 30, { dist: 20 }, { width: 1, height: 1 });
      };
      const run = (s) => { for (let t = 0; t < s * 30; t++) { h.step(); feed(); } };
      run(4);   // no enemy: bubble swings in Default
      // an enemy in front — S1 / S2 cast as she attacks it; S3 asks for one in its y-8 box outside her y-6 (three tiles)
      h.spawn('enemy_dummy', { pos: [10, skill === 2 ? 8 : 7] });
      u.skill.gainSp(999);
      for (let t = 0; t < 120 && !u.skill.active; t++) { h.step(); feed(); }
      assert.ok(u.skill.active, `S${skill + 1} on`);
      // in a skill's mode her attack is a heal: an injured ally takes it, then, with nobody to heal, the bubbles come back
      const [a, b] = [h.unit(2), h.unit(3)];
      a.hp = a.s.maxHp * 0.3;
      run(3);
      for (const x of h.b.allyUnits) h.b.removeBuff(x, 'haruka:bubble');
      a.hp = a.s.maxHp; b.hp = b.s.maxHp;
      run(6);
      assert.ok(u.skill.active, `S${skill + 1} still on`);
      const label = (s) => `S${skill + 1} ${s.skill ? 'on' : 'off'} ${s.sig ?? 'attack'}`;
      const shield = swings.filter((s) => s.sig === 'ShieldOnly');
      assert.ok(shield.some((s) => !s.skill) && shield.some((s) => s.skill), `S${skill + 1}: bubble swings both before and in the skill`);
      for (const s of shield) assert.deepEqual(s.cast, [], `${label(s)}: the official ShieldOnly has no cast effect`);
      const attacks = swings.filter((s) => s.sig == null && s.skill);
      assert.ok(attacks.length, `S${skill + 1}: attacks in the skill`);
      for (const s of attacks) assert.ok(s.cast.includes(START[skill]), `${label(s)}: casts ${START[skill]} (got ${s.cast.join(', ') || 'nothing'})`);
      layer.destroy?.();
    }
  } finally { restore(); }
});
