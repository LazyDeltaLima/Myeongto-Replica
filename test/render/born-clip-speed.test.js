// test/render/born-clip-speed.test.js — a deployed unit's Born clip lasts its born state (docs/rules/render.md 「배치 클립의
// 속도」): the client's Character.PlayBornAnimationAndEffect plays it at the speed of its own length, so in 1 s whatever its
// length, or at speed 1 for a prefab with `_useRealBornTimeFromAnim` (render/spine.js SpineActor.bornRate).
// Headless fake PIXI (test/render/fakepixi.js) with the real manifest (data/assets.json).

import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { installFakePixi, fakeViewCtx } from './fakepixi.js';
import { presetCamera } from '../../public/js/render/projection.js';
import { spineEntry, realBorn } from '../../public/js/assets.js';
import { overlayRealBorn } from '../../tools/assets/spine.mjs';
import { BORN_TIME } from '../../shared/constants.js';
import { MOVE_BORN, BACK_BORN } from '../../server/sim/content/kits/ops/op-ulpia.js';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const read = (f) => JSON.parse(readFileSync(path.join(ROOT, f), 'utf8'));
const M = read('data/assets.json');
const TIMING = read('tools/assets/local-attack-timing.json');
const ULPIA = 'char_4145_ulpia', NOTHIN = 'char_455_nothin', BROOD = 'trap_039_dstnta';
const WHY = 'docs/rules/render.md 「배치 클립의 속도」 (render/spine.js bornRate)';

let fake, UnitView, SpineActor;
before(async () => {
  fake = installFakePixi();
  ({ UnitView } = await import('../../public/js/render/units.js'));
  ({ SpineActor } = await import('../../public/js/render/spine.js'));
});
after(() => fake.restore());

const settle = async () => { for (let i = 0; i < 2; i++) await new Promise((r) => setImmediate(r)); };
const cam = () => presetCamera('normal', { width: 1280, height: 720 });
let clockT = 0;
const frames = (v, n, dt = 1 / 60) => { for (let i = 0; i < n; i++) { clockT += dt; v.update(dt, cam(), clockT); } };
const near = (a, b, msg) => assert.ok(Math.abs(a - b) < 1e-9, `${msg}: expected ${b}, got ${a} — ${WHY}`);
const actor = (id, entry) => {
  const a = new SpineActor({ animations: Object.keys(entry.animations).map((name) => ({ name })) }, entry);
  a.realBorn = realBorn(M, id);
  return a;
};
/** The view of `id` on its real models (a summon's local one when the web has none). */
async function view(id, o = {}) {
  const assets = {
    picture: () => null, image: async () => null, hasBack: () => false, realBorn: (x) => realBorn(M, x),
    spineEntry: (x, s) => spineEntry(M, x, s) || M.tokens[x]?.spineLocal || null,
    spine: { acquire: async (e) => ({ animations: Object.keys(e.animations || {}).map((name) => ({ name })) }), release: () => {} },
  };
  const v = new UnitView(fakeViewCtx(fake.P, { assets, cam }), { id: 5, side: 'ally', kind: 'chess', defId: id, spine: id, tier: 1, x: 5, y: 10, maxHp: 1000, dir: 'RIGHT', ...o });
  await settle();
  frames(v, 5);
  return v;
}
/** Every model of the manifest's operators and summons: [id, label, entry]. */
function* models() {
  for (const [id, c] of Object.entries(M.chars)) for (const [side, e] of Object.entries(c.spine || {})) yield [id, `${id} ${side}`, e];
  for (const [id, t] of Object.entries(M.tokens)) {
    for (const which of ['spine', 'spineLocal']) {
      if (!t[which]) continue;
      yield [id, `${id} ${which}`, t[which]];
      for (const side of ['back', 'down']) if (t[which][side]?.animations) yield [id, `${id} ${which} ${side}`, t[which][side]];
    }
  }
}

test('every operator\'s and summon\'s deploy clip ends with its born state: 1 s, or its own length at speed 1 (`realBorn`)', () => {
  let n = 0, off = 0, real = 0;
  const check = (id, label, a, key = null) => {
    a.deploy(key);
    if (a.mode !== 'deploy') return;   // (no Born clip of its own: it rests at once)
    const len = a.dur(a.current), rate = a.spine.state.tracks[0].timeScale, own = realBorn(M, id);
    near(a.deployUntil - a.clock, own ? len : BORN_TIME, `${label} ${a.current} lasts`);
    near(len / rate, a.deployUntil - a.clock, `${label} ${a.current} is played to its end`);
    n++;
    if (Math.abs(len - BORN_TIME) > 1e-3) { if (own) real++; else off++; }
  };
  for (const [id, label, e] of models()) {
    check(id, label, actor(id, e));
    for (const [i, sk] of Object.entries(e.anims?.skills || {})) {
      for (const key of [...(sk.deploy ? [null] : []), ...Object.keys(sk.deploys || {})]) {
        const a = actor(id, e);
        a.setSkillIndex(Number(i));
        a.setSkill(true);
        check(id, `${label} S${Number(i) + 1} ${key ?? 'born'}`, a, key);
      }
    }
  }
  assert.ok(n > 400 && off > 30 && real > 8, `${n} clips, ${off} fitted to 1 s and ${real} at their own length seen`);
});

test('the manifest\'s `realBorn` is the prefabs\' (tools/assets/local-attack-timing.json), and the sim\'s born times go by it', () => {
  const fresh = structuredClone({ chars: M.chars, tokens: M.tokens });
  const ids = overlayRealBorn(fresh, TIMING);
  assert.deepEqual(ids, [...Object.keys(M.chars), ...Object.keys(M.tokens)].filter((id) => realBorn(M, id)), 'rebuild data/assets.json (tools/fetch-assets.mjs overlayRealBorn)');
  assert.ok(ids.includes(ULPIA) && ids.includes('token_10008_cqbw_box') && !ids.includes(NOTHIN));
  let n = 0;
  for (const tokens of [read('data/tokens.json'), read('data/backups.json').tokens]) {
    for (const [id, t] of Object.entries(tokens.tokens ?? tokens)) {
      if (t?.bornTime > 0) { assert.ok(realBorn(M, id), `${id}: born for ${t.bornTime} s, its clip's length`); n++; }
    }
  }
  assert.ok(n > 3, `${n} summons with a born time of their own seen`);
});

test('on the field: 0.667 s of Start fitted to 1 s; 乌尔比安 S3\'s move and return at their own length', async () => {
  const v = await view(NOTHIN);
  v.onDeploy();
  assert.equal(v.actor.current, 'Start');
  near(v.actor.spine.state.tracks[0].timeScale, M.chars[NOTHIN].spine.front.animations.Start / BORN_TIME, 'its speed');
  frames(v, 57);
  assert.equal(v.actor.mode, 'deploy', `still landing at 0.95 s — ${WHY}`);
  frames(v, 4);
  assert.equal(v.actor.current, 'Idle');
  const u = await view(ULPIA, { skillIndex: 2 });
  u.setSkill(true);
  for (const [key, born] of [['anchor', MOVE_BORN], ['back', BACK_BORN]]) {
    u.onDeploy(key);
    near(u.actor.spine.state.tracks[0].timeScale, 1, `${key}: its speed`);
    near(u.actor.deployUntil - u.actor.clock, born, `${key}: as long as the sim holds him`);
  }
});

test('子代 (trap_039_dstnta) appears on its Born clip: 0.5 s of Start_01 over 1 s; its later change clips at their own speed', async () => {
  const v = await view(BROOD, { side: 'enemy', kind: 'enemy' });
  assert.ok(v.actor, 'its local model');
  v.setForm('larva');
  assert.equal(v.actor.current, 'Start_01');
  near(v.actor.changeUntil - v.actor.clock, BORN_TIME, 'Start_01 lasts');
  near(v.actor.spine.state.tracks[0].timeScale, v.actor.dur('Start_01'), 'its speed');
  frames(v, 70);
  v.setForm('grown');
  assert.equal(v.actor.current, 'Start_02');
  near(v.actor.spine.state.tracks[0].timeScale, 1, 'Start_02');
});
