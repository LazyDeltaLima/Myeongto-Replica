// A summon's other faces (docs/rules/render.md 「소환물의 뒷모습·아랫모습」): the model its official prefab draws when it faces
// up (Back) or, three-faced, down (Down), and the clips it plays facing down — its buff's mode (打字机 Default[D]) and its
// abilities' `_downAnimKey` (工程蓄水炮). The faces come from the extraction (extract.py SPINE_FACES); this drives the views.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { installFakePixi, fakeViewCtx } from './fakepixi.js';
import { presetCamera } from '../../public/js/render/projection.js';
import { spineEntry, hasBackSpine, hasDownSpine } from '../../public/js/assets.js';
import { faceOf, turnFace } from '../../public/js/render/face-turn.js';
import { drawnFace } from '../../public/js/render/fxpoints.js';

const M = JSON.parse(readFileSync(new URL('../../data/assets.json', import.meta.url), 'utf8'));
const BOW = 'token_10026_bgsnow_subbow', CANNON = 'token_10009_weedy_cannon', CRAB = 'token_10027_ironmn_pile3';
const FACED = Object.keys(M.tokens).filter((id) => M.tokens[id].spineLocal?.back || M.tokens[id].spineLocal?.down);
// a data/local-assets.json that lists every file of the summons' models (`faces` false: an extraction from before the faces)
const localOf = (faces = true) => {
  const groups = {};
  const put = (g, r) => { groups[g] = Object.fromEntries([r.skel, r.atlas, ...r.textures].map((f) => [f, { path: `/assets/local/${g}/${f}` }])); };
  for (const t of Object.values(M.tokens)) {
    const sl = t.spineLocal;
    if (!sl) continue;
    put(sl.group, sl);
    if (faces) for (const f of ['back', 'down']) if (sl[f]) put(`${sl.group}/${f}`, sl[f]);
  }
  return { version: 1, groups };
};
const LOCAL = localOf();

let fake, UnitView;
before(async () => { fake = installFakePixi(); ({ UnitView } = await import('../../public/js/render/units.js')); });
after(() => fake.restore());
const tick = () => new Promise((r) => setImmediate(r));
const cam = () => presetCamera('normal', { width: 1280, height: 720 });
const frames = (v, n) => { for (let i = 0; i < n; i++) v.update(1 / 60, cam(), i / 60); };
async function view(id, dir, { local = LOCAL, prep = false } = {}) {
  const assets = {
    picture: () => null, image: async () => null, spineEntry: (s, o) => spineEntry(M, s, { ...o, local }),
    hasBack: (s) => hasBackSpine(M, s, local), hasDown: (s) => hasDownSpine(M, s, local),
    spine: { acquire: async (e) => ({ animations: Object.keys(e.animations).map((name) => ({ name })) }), release() {} },
  };
  const v = new UnitView(fakeViewCtx(fake.P, { assets, cam }), { id: 7, side: 'ally', kind: 'token', defId: id, spine: id, tier: 1, x: 5, y: 5, maxHp: 1000, dir, facing: dir === 'LEFT' ? -1 : 1 }, { prep });
  await tick(); await tick();
  assert.ok(v.actor, `${id}: Spine model built`);
  return v;
}
const skelOf = (v) => v.entry.skel;
const want = (id, face) => `/assets/local/spine/token/${id}/${face ? `${face}/` : ''}`;
const why = '(a summon draws its prefab\'s Back / Down renderer: docs/rules/render.md 「소환물의 뒷모습·아랫모습」)';

test('every summon with other faces: Back facing up, Down (three-faced) or Front facing down, Front mirrored to the sides', async () => {
  assert.ok(FACED.includes(BOW) && FACED.includes(CANNON) && M.tokens[CRAB].spineLocal.down, 'the known ones are in the manifest');
  for (const id of FACED) {
    const sl = M.tokens[id].spineLocal;
    for (const dir of ['UP', 'DOWN', 'RIGHT', 'LEFT']) {
      const v = await view(id, dir);
      const face = dir === 'UP' && sl.back ? 'back' : dir === 'DOWN' && sl.down ? 'down' : '';
      assert.equal(skelOf(v), want(id, face) + sl.skel, `${id} ${dir} ${why}`);
      assert.equal(drawnFace(v), { back: 'B', down: 'D' }[face] ?? 'F', `${id} ${dir}: the side its effects' model points are read on`);
      assert.equal(v.visFacing, dir === 'LEFT' ? -1 : 1);
    }
  }
});

test('an extraction without the faces keeps the Front model', async () => {
  const local = localOf(false);
  for (const id of [BOW, CRAB]) for (const dir of ['UP', 'DOWN']) assert.equal(skelOf(await view(id, dir, { local })), want(id, '') + M.tokens[id].spineLocal.skel);
});

test('the direction wheel swaps the model and the facing-down mode of 打字机, on the prep board and in battle', async () => {
  for (const prep of [true, false]) {
    const v = await view(BOW, 'RIGHT', { prep });
    frames(v, 3);
    assert.equal(v.form, null);
    v.setDir('DOWN'); await tick(); frames(v, 90);
    assert.equal(v.form, 'Default[D]', why);
    assert.equal(v.actor.current, 'Idle_Down');
    assert.equal(v.actor.roles.attack.loop, 'Attack_Down');
    v.setDir('UP'); await tick(); await tick(); frames(v, 90);
    assert.equal(v.form, null);
    assert.equal(skelOf(v), want(BOW, 'back') + M.tokens[BOW].spineLocal.skel);
    assert.equal(v.actor.current, 'Idle');
    v.setDir('LEFT'); await tick(); await tick(); frames(v, 3);
    assert.equal(skelOf(v), want(BOW, '') + M.tokens[BOW].spineLocal.skel);
    assert.equal(v.actor.current, 'Idle');
  }
});

test('打字机 deployed facing down is born on Start_Down', async () => {
  const v = await view(BOW, 'DOWN');
  v.onDeploy();
  assert.equal(v.actor.current, 'Start_Down');
  frames(v, 90);
  assert.equal(v.actor.current, 'Idle_Down');
});

test('工程蓄水炮: its attack and its skill have their facing-down clips', () => {
  const a = M.tokens[CANNON].spineLocal.anims, clips = M.tokens[CANNON].spineLocal.animations;
  assert.deepEqual(a.attack.down, { by: 'face', map: { Attack_Loop: 'Attack_Down_Loop', Attack_Begin: 'Attack_Down_Begin', Attack_End: 'Attack_Down_End' } });
  assert.deepEqual(a.skill.down, { by: 'face', map: { Skill: 'Skill_Down' } });
  for (const r of [a.attack, a.skill]) for (const [k, d] of Object.entries(r.down.map)) assert.equal(clips[d], clips[k], `${d} lasts as long as ${k}`);
});

test('a three-faced model: deployed to the side Front; after a turn, Down for whatever is not up (the turn hands over its half only)', async () => {
  const f = faceOf('RIGHT');
  assert.equal(f.third, false);
  turnFace(f, 1, 0.1);
  assert.equal(f.third, false, 'no turn: no callback');
  turnFace(f, -1, 0);
  assert.equal(f.third, true);
  turnFace(f, 0, faceOf('UP').to.y);
  assert.deepEqual([f.ud, f.third], ['UP', false]);
  const v = await view(CRAB, 'RIGHT');
  v.turnTo(-1, 0); frames(v, 30); await tick(); await tick();
  assert.equal(skelOf(v), want(CRAB, 'down') + M.tokens[CRAB].spineLocal.skel, why);
});
