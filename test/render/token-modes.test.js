// test/render/token-modes.test.js — a summon's prefab modes drawn from the manifest (data/assets.json anims `tmodes`,
// tools/assets/anim-keys.mjs tokenKeyRoles → render/units.js UnitView.setTokenMode; docs/rules/render.md 「Spine 클립 커버리지」).
// 缪尔赛思's 流形 (token_10030_mlyss_wtrman) rests in its Default mode's Idle_1 until it copies; a copy plays SwitchToMelee's
// Change_A / SwitchToRange's Change_B, then rests, attacks, is stunned and falls on the A_* / B_* set; a split copy is born
// in its origin's mode on B_Start; while her S2 runs a ranged one attacks on B_Attack_2 (Range_S2). It used to rest on the
// Melee mode's A_Idle from the deployment while deploying on Start and attacking on Attack — two bodies of one model.

import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { installFakePixi, fakeViewCtx } from './fakepixi.js';
import { presetCamera } from '../../public/js/render/projection.js';
import { UF } from '../../shared/constants.js';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const ID = 'token_10030_mlyss_wtrman';
const assetsJson = JSON.parse(readFileSync(path.join(ROOT, 'data/assets.json'), 'utf8'));
const entry = assetsJson.tokens[ID].spine;

let fake, UnitView, FORMS;
before(async () => {
  fake = installFakePixi();
  ({ UnitView, FORMS } = await import('../../public/js/render/units.js'));
});
after(() => fake.restore());

const tick = () => new Promise((r) => setImmediate(r));
const cam = () => presetCamera('normal', { width: 1280, height: 720 });
const frames = (v, n, dt = 1 / 60) => { for (let i = 0; i < n; i++) v.update(dt, cam(), i * dt); };

async function view(id = ID, e = entry) {
  const names = Object.keys(e.animations);
  const assets = {
    picture: () => null, image: async () => null, spineEntry: () => e,
    spine: { acquire: async () => ({ animations: names.map((name) => ({ name })) }), release() {} },
  };
  const v = new UnitView(fakeViewCtx(fake.P, { assets, cam }), { id: 7, side: 'ally', kind: 'token', defId: id, spine: id, tier: 1, x: 5, y: 5, maxHp: 1000, facing: 1 });
  await tick(); await tick();
  assert.ok(v.actor, 'Spine model built');
  return v;
}
const owner = (skillIndex, on) => ({ alive: true, destroyed: false, flags: on ? UF.SKILL : 0, info: { skillIndex } });

test('the manifest: the Default mode rests in Idle_1; every mode clip is in the skeleton', () => {
  assert.equal(entry.anims.idle, 'Idle_1');
  assert.deepEqual(Object.keys(entry.anims.tmodes).sort(), ['Melee', 'Melee_S3', 'Range', 'Range_S2']);
  for (const [name, m] of Object.entries(entry.anims.tmodes)) {
    const r = m.roles;
    for (const c of [m.change, r.idle, r.deploy, r.die, r.attack?.loop, r.attack?.combat?.loop, r.stun?.loop].filter(Boolean)) assert.ok(c in entry.animations, `${name}: ${c}`);
  }
  assert.equal(entry.anims.tmodes.Melee.change, 'Change_A');
  assert.equal(entry.anims.tmodes.Range.change, 'Change_B');
  assert.equal(entry.anims.tmodes.Range_S2.roles.attack.loop, 'B_Attack_2');
});

test('deployed: Start, then Idle_1', async () => {
  const v = await view();
  v.onDeploy();
  assert.equal(v.actor.current, 'Start');
  frames(v, 90);
  assert.equal(v.actor.current, 'Idle_1');
});

test('its copy: Change_A, then the Melee set; knocked out on A_Die', async () => {
  const v = await view();
  frames(v, 3);
  assert.equal(v.setTokenMode('Melee', { by: owner(2, false) }), true);
  assert.equal(v.actor.current, 'Change_A');
  frames(v, 60);
  assert.equal(v.actor.current, 'A_Idle');
  assert.equal(v.actor.roles.attack.loop, 'A_Attack');
  assert.equal(v.actor.roles.attack.combat.loop, 'A_Combat', 'the blocked enemy: its Combat');
  assert.equal(v.actor.roles.stun.loop, 'A_Stun');
  v.die();
  assert.equal(v.actor.current, 'A_Die');
});

test('a ranged copy attacks on B_Attack_2 while her S2 runs, B_Attack again after', async () => {
  const v = await view();
  const her = owner(1, false);
  v.setTokenMode('Range', { by: her });
  frames(v, 60);
  assert.equal(v.form, 'Range');
  assert.equal(v.actor.current, 'B_Idle');
  her.flags = UF.SKILL;
  frames(v, 1);
  assert.equal(v.form, 'Range_S2');
  assert.equal(v.actor.roles.attack.loop, 'B_Attack_2');
  assert.equal(v.actor.current, 'B_Idle', 'no change clip');
  her.flags = 0;
  frames(v, 1);
  assert.equal(v.form, 'Range');
  assert.equal(v.actor.roles.attack.loop, 'B_Attack');
  // her S3 has no ranged mode of its own: the Range set stays
  her.flags = UF.SKILL; her.info.skillIndex = 2;
  frames(v, 1);
  assert.equal(v.form, 'Range');
});

test('a split copy: born in its origin\'s mode on B_Start, no change clip', async () => {
  const v = await view();
  v.onDeploy();
  v.setTokenMode('Range', { quiet: true, by: owner(1, false) });
  assert.equal(v.actor.current, 'B_Start');
  frames(v, 90);
  assert.equal(v.actor.current, 'B_Idle');
});

// 2026-12-10 (docs/rules/render.md 「Spine 클립 커버리지」): modes of a local-client model, named by the kit ('tokenMode')
test('悲叹的仆役: the Default set is the normal form\'s; the special form is born again in Dragon on Start; Skill keeps its set', async () => {
  const SK = 'token_10043_necras_skeltn';
  const e = assetsJson.tokens[SK].spineLocal;
  assert.deepEqual([e.anims.idle, e.anims.deploy, e.anims.attack.loop, e.anims.die], ['Idle_2', 'Start_2', 'Attack_2', 'Die_2']);
  const v = await view(SK, e);
  v.onDeploy();
  assert.equal(v.actor.current, 'Start_2');
  v.setTokenMode('Dragon', { quiet: true });
  assert.equal(v.actor.current, 'Start', 'the switch restarts the born state');
  frames(v, 90);
  assert.equal(v.actor.current, 'Idle');
  assert.equal(v.actor.roles.attack.loop, 'Attack');
  v.setTokenMode('Skill', { quiet: true });
  assert.deepEqual([v.form, v.actor.roles.skill.loop, v.actor.roles.die], ['Skill', 'Skill_Loop', 'Die']);
});

test('the local model of 流形 has the modes its web model has', () => {
  const t = assetsJson.tokens[ID];
  assert.deepEqual(t.spineLocal.anims.tmodes, t.spine.anims.tmodes);
  assert.equal(t.spineLocal.anims.idle, t.spine.anims.idle);
});

test('a model without token modes ignores them', async () => {
  const v = await view();
  assert.equal(v.setTokenMode('Nope'), false);
  assert.equal(v.form, null);
});

// 2026-12-08: fallen, it waits on its tile in mode 0 Recharge (its puddle, hooker Idle → Idle_2) — the skin's `_mixSettings`
// into Idle_2 from the clip it fell on — and rises on its switch cast's clip (ReBorn = Start, A_Start, B_Start), back in its
// copied mode with no deploy clip (render/units.js FORMS token_10030_mlyss_wtrman, sim op-mlyss.js 'manifoldDown' /
// 'manifoldUp' `form`). It used to fade on its fall and drop in again like a deployment.
test('its fallen forms\' clips are in the skeleton', () => {
  for (const [form, spec] of Object.entries(FORMS[ID])) {
    for (const c of [spec.change, spec.roles.idle, ...Object.values(spec.mix || {}), ...Object.keys(spec.mix || {})].filter(Boolean)) assert.ok(c in entry.animations, `${form}: ${c}`);
  }
});

test('fallen: the mix of its mode into the puddle Idle_2, kept on its tile; the switch clip; back in its copy, no deploy clip', async () => {
  const v = await view();
  frames(v, 3);
  v.setTokenMode('Melee', { by: owner(2, false) });
  frames(v, 60);
  assert.equal(v.actor.current, 'A_Idle');
  v.die();
  v.setForm('Recharge', { id: 7, form: 'Recharge' });
  assert.equal(v.actor.current, 'A_Die', 'A_Idle → Idle_2 = A_Die');
  assert.equal(v.dying, 0, 'no fade');
  frames(v, 90);
  assert.equal(v.actor.current, 'Idle_2');
  assert.equal(v.remove, false, 'it stays');
  assert.ok(v.alpha > 0.9, 'in full');
  v.setForm('switch_melee', { id: 7, form: 'switch_melee' });
  assert.equal(v.actor.current, 'A_Start', 'mlyss_wtrman_switch_melee');
  frames(v, 30);
  v.onDeploy();
  assert.equal(v.alive, true);
  assert.equal(v._fxQuietDeploy, true, 'no deploy effect');
  assert.notEqual(v.actor.mode, 'deploy', 'no deploy clip over its rise');
  assert.equal(v.form, 'Melee', 'its copy');
  frames(v, 60);
  assert.equal(v.actor.current, 'A_Idle');
});

test('fallen uncopied: Die into Idle_2, rises on Start (ReBorn); a stun or B_Attack_2 has no mix (a cut)', async () => {
  const v = await view();
  v.onDeploy();
  frames(v, 90);
  v.die();
  v.setForm('Recharge', { id: 7, form: 'Recharge' });
  assert.equal(v.actor.current, 'Die', 'Idle_1 → Idle_2 = Die');
  v.setForm('switch', { id: 7, form: 'switch' });
  assert.equal(v.actor.current, 'Start');
  frames(v, 70);
  v.onDeploy();
  assert.equal(v.form, null);
  assert.equal(v.actor.current, 'Idle_1');
  const w = await view();
  w.setTokenMode('Range', { quiet: true, by: owner(1, true) });
  frames(w, 3);
  w.actor.current = 'B_Attack_2';   // (mid-swing of her S2's ranged mode)
  w.die();
  w.setForm('Recharge', { id: 7, form: 'Recharge' });
  assert.equal(w.actor.current, 'Idle_2', 'no mix from B_Attack_2');
});

test('fallen for good (another 流形 of hers stands): the puddle fades', async () => {
  const v = await view();
  v.onDeploy();
  frames(v, 90);
  v.die();
  v.setForm('Recharge', { id: 7, form: 'Recharge' });
  frames(v, 30);
  v.setForm(null, { id: 7, form: null });
  assert.ok(v.dying > 0, 'the fade');
});
