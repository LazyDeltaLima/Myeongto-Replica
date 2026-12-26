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

let fake, UnitView, waitForms;
before(async () => {
  fake = installFakePixi();
  ({ UnitView, waitForms } = await import('../../public/js/render/units.js'));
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

test('its copy: Change_A, then the Melee set; dead on Die (that mode has no Die pair; A_Die is the mix into the puddle)', async () => {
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
  assert.equal(v.actor.current, 'Die');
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
  assert.deepEqual([v.form, v.actor.roles.channel.loop, v.actor.roles.die], ['Skill', 'Skill_Loop', 'Die']);
});

// 2026-12-10 (docs/rules/fx.md 「선발 네크라스의 소환물·S1·S2 이펙트」 채널의 모습): the Skill mode's attack is one three-part channel over
// its ability's time, not the skill's own clips — it looped while the skill ran, stunned or not, and closed after the skill
test('怨火缠身: the channel closes on its end clip inside its time; cut by a stun it is over — Idle for the rest of the skill', async () => {
  const SK = 'token_10043_necras_skeltn';
  const e = assetsJson.tokens[SK].spineLocal;
  assert.equal(e.anims.skill, null, 'the channel\'s clips are no skill clips');
  const { begin, loop, end, down } = e.anims.tmodes.Skill.roles.channel;
  assert.deepEqual([begin, loop, end], ['Skill_Begin', 'Skill_Loop', 'Skill_End']);
  for (const c of [begin, loop, end]) assert.ok(down.map[c] in e.animations, `${c} facing down`);
  const cast = async () => {
    const v = await view(SK, e);
    v.setTokenMode('Dragon', { quiet: true });
    frames(v, 90);
    v.setSkill(true);
    v.setTokenMode('Skill', { quiet: true });
    frames(v, 4);
    assert.equal(v.actor.current, 'Idle', 'nothing before the cast');
    v.onChannel(true, 8);
    assert.equal(v.actor.current, 'Skill_Begin');
    return v;
  };
  const v = await cast();
  frames(v, 60);
  v.actor.attack(1);   // (a strike: no clip of its own)
  assert.equal(v.actor.mode, 'chant');
  frames(v, Math.round(6.6 * 60));   // 7.6 s in
  assert.notEqual(v.actor.current, 'Skill_End');
  frames(v, 6);   // 7.7 s in: its end from 8 − 0.333
  assert.equal(v.actor.current, 'Skill_End');
  v.onChannel(false);
  v.setSkill(false);
  v.setTokenMode('Dragon', { quiet: true });
  frames(v, 1);
  assert.equal(v.actor.current, 'Idle', 'the mode switch cuts what is left of it');

  const s = await cast();
  frames(s, 60);
  s.onChannel(false);
  s.actor.setBase('stun', 'fall');
  frames(s, 60);
  assert.equal(s.actor.current, 'Stun');
  s.actor.setBase('idle');
  frames(s, 60);
  assert.equal(s.actor.current, 'Idle', 'not cast again: it stands');
  s.setSkill(false);
  frames(s, 1);
  assert.equal(s.actor.current, 'Idle', 'no end clip as the skill ends');
});

test('怨火缠身: a model that loads during the channel comes in on it', async () => {
  const SK = 'token_10043_necras_skeltn';
  const v = await view(SK, assetsJson.tokens[SK].spineLocal);
  v.setTokenMode('Skill', { quiet: true });
  v.onChannel(true, 8);
  frames(v, 120);
  v._loadSpine(true);
  await tick(); await tick();
  frames(v, 1);
  assert.equal(v.actor.mode, 'chant');
  frames(v, Math.round(5.8 * 60));
  assert.equal(v.actor.current, 'Skill_End', 'its end at the time it has');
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
// copied mode with no deploy clip (the manifest's `wait`, render/units.js waitForms; sim op-mlyss.js 'manifoldDown' /
// 'manifoldUp' `form`). It used to fade on its fall and drop in again like a deployment.
// 2026-12-10: the same for 伺夜's 狼群 (tokens.js WOLF_FORMS) and 樱桃三号 (test/render/stands-form.test.js), from their prefab keys.
test('the summons that wait on their tile: their forms by the sim\'s names, every clip in the skeleton', () => {
  const forms = {};
  for (const [id, t] of Object.entries(assetsJson.tokens)) for (const e of [t.spine, t.spineLocal]) {
    const w = waitForms(e?.anims);
    if (!w) continue;
    forms[id] = Object.keys(w).sort();
    for (const [form, spec] of Object.entries(w)) {
      for (const c of [spec.change, spec.roles.idle, ...Object.entries(spec.mix || {}).flat()].filter(Boolean)) assert.ok(c in e.animations, `${id} ${form}: ${c}`);
    }
  }
  assert.deepEqual(forms, {
    token_10028_vigil_wolf: ['Recharge', 'rise_Default'],
    token_10030_mlyss_wtrman: ['Recharge', 'rise_Default', 'rise_Melee', 'rise_Melee_S3', 'rise_Range', 'rise_Range_S2'],
    token_10037_mitm_trshrb: ['Reborn', 'rise_Default'],
  });
});

test('伺夜\'s 狼群 fallen: Die into Idle_2, kept on its tile; the switch\'s Start; back on Idle_1 with no deploy clip; a stun is a cut', async () => {
  const WOLF = 'token_10028_vigil_wolf';
  for (const e of [assetsJson.tokens[WOLF].spine, assetsJson.tokens[WOLF].spineLocal]) {
    const v = await view(WOLF, e);
    v.onDeploy();
    assert.equal(v.actor.current, 'Start', 'its first deployment: the same switch clip (ReBorn = Start)');
    frames(v, 90);
    assert.equal(v.actor.current, 'Idle_1');
    v.die();
    v.setForm('Recharge', { id: 7, form: 'Recharge' });
    assert.equal(v.actor.current, 'Die', 'the mix Idle_1 → Idle_2');
    frames(v, 300);
    assert.equal(v.actor.current, 'Idle_2');
    assert.equal(v.remove, false, 'it stays');
    assert.ok(v.alpha > 0.9, 'in full');
    v.setForm('rise_Default', { id: 7, form: 'rise_Default' });
    assert.equal(v.actor.current, 'Start');
    frames(v, 60);
    v.onDeploy();
    assert.equal(v.alive, true);
    assert.equal(v.form, null);
    assert.equal(v._fxQuietDeploy, true, 'no deploy effect');
    assert.notEqual(v.actor.mode, 'deploy', 'no deploy clip over its rise');
    assert.equal(v.actor.current, 'Idle_1');
    v.actor.current = 'Stun';
    v.die();
    v.setForm('Recharge', { id: 7, form: 'Recharge' });
    assert.equal(v.actor.current, 'Idle_2', 'no mix from its Stun');
    v.setForm(null, { id: 7, form: null });
    assert.ok(Math.abs(v.dying - 1) < 1e-9, '伺夜 left: it is killed where it waits, its dead state 1 s');
    assert.deepEqual([v.actor.mode, v.actor.current], ['die', 'Idle_2'], 'Recharge\'s Die → Idle_2');
    frames(v, 40);
    assert.ok(v.actor.spine.tint < 0x101010, 'to black');
    frames(v, 22);
    assert.equal(v.remove, true, 'recycled');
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
  v.setForm('rise_Melee', { id: 7, form: 'rise_Melee' });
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
  v.setForm('rise_Default', { id: 7, form: 'rise_Default' });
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

test('fallen for good (another 流形 of hers stands): the puddle\'s dead state', async () => {
  const v = await view();
  v.onDeploy();
  frames(v, 90);
  v.die();
  v.setForm('Recharge', { id: 7, form: 'Recharge' });
  frames(v, 30);
  v.setForm(null, { id: 7, form: null });
  assert.ok(Math.abs(v.dying - 1) < 1e-9 && v.actor.current === 'Die', 'Recharge\'s Die, 1 s');
});

// 2026-12-10 (docs/rules/render.md 「소환물의 쓰러짐」): a summon that is no board piece dies as the client's
// Character.States.DeadState shows it. Its Die clip came from the clip names and played whole, then faded 0.55 s.
test('every summon model\'s Die is its key table\'s: a clip of the skeleton or none', () => {
  let n = 0;
  for (const [id, t] of Object.entries(assetsJson.tokens)) for (const e of [t.spine, t.spineLocal]) {
    if (!e || id === 'token_10068_kalts2_mtship') continue;   // (its clips hide its one attachment: spine.mjs LOCAL_SPINE_ROLES)
    n++;
    assert.equal(typeof e.anims.die, 'string', `${id}: no Die from its prefab keys (tools/local-extract/anim_keys.py, docs/rules/render.md 「소환물의 쓰러짐」)`);
    if (e.anims.die) assert.ok(e.anims.die in e.animations, `${id}: ${e.anims.die}`);
  }
  assert.ok(n >= 40, `${n} models`);
  const die = (id) => (assetsJson.tokens[id].spineLocal || assetsJson.tokens[id].spine).anims.die;
  assert.deepEqual(['token_10028_vigil_wolf', 'token_10019_nearl2_sword', 'token_10054_phatm2_encdool'].map(die), ['Stun', 'End', '']);
});

const entry0 = (id) => assetsJson.tokens[id].spineLocal || assetsJson.tokens[id].spine;

test('a summon\'s death: its Die fitted into 1 s under the dead colour tween; flagged, its clip at its own speed, unfaded; no clip, the playing one goes on', async () => {
  const dead = async (id, { def = null, form = null, uid = null, quiet = false } = {}) => {
    const e = entry0(id);
    const assets = { picture: () => null, image: async () => null, spineEntry: () => e,
      spine: { acquire: async () => ({ animations: Object.entries(e.animations).map(([name, duration]) => ({ name, duration })) }), release() {} } };
    const v = new UnitView(fakeViewCtx(fake.P, { assets, cam, lookupDef: () => def }), { id: 7, uid, side: 'ally', kind: 'token', defId: id, spine: id, tier: 1, x: 5, y: 5, maxHp: 1000, facing: 1 });
    await tick(); await tick();
    frames(v, 60);
    if (form) assert.equal(v.setTokenMode(form), true);
    v.die(false, quiet);
    return v;
  };
  const box = await dead('token_10008_cqbw_box');
  assert.ok(Math.abs(box.dying - 1) < 1e-9, `recycled after 1 s (${box.dying})`);
  assert.ok(Math.abs(box.actor.spine.state.tracks[0].timeScale - 0.167) < 1e-6, 'the clip at clip ÷ 1 s');
  frames(box, 39);
  assert.ok(box.actor.spine.tint < 0x101010 && box.alpha > 0.99, `black, not yet faded (${box.actor.spine.tint.toString(16)}, ${box.alpha})`);
  frames(box, 18);
  assert.ok(box.alpha < 0.05 && !box.remove, `nearly transparent (${box.alpha})`);
  frames(box, 4);
  assert.equal(box.remove, true, 'recycled');

  const doll = await dead('token_10054_phatm2_encdool');
  const tr = doll.actor.spine.state.tracks[0];
  assert.ok(tr.loop && tr.timeScale === 1 && Math.abs(doll.dying - 1) < 1e-9, 'no Die in its key table: the idle goes on');

  // `_useSpecificDeadAnim`: data `recycle`, per prefab mode
  const NECRAS = 'token_10043_necras_skeltn', recycle = JSON.parse(readFileSync(path.join(ROOT, 'data/backups.json'), 'utf8')).tokens[NECRAS].recycle;
  for (const [form, clip, s] of [[null, 'Die_2', 0.333333], ['Dragon', 'Die', 1]]) {
    const v = await dead(NECRAS, { def: { recycle }, form });
    assert.deepEqual([v.actor.current, v.actor.spine.state.tracks[0].timeScale], [clip, 1]);
    assert.ok(Math.abs(v.dying - s) < 1e-9, `${form}: its clip's length (${v.dying})`);
    frames(v, Math.floor(s * 60) - 3);
    assert.ok(!v.remove && v.alpha > 0.99 && v.actor.spine.tint === 0xffffff, 'no colour tween');
    frames(v, 6);
    assert.equal(v.remove, true);
  }
  const ghost = await dead('token_10073_morphs_ghost', { def: { recycle: { Default: 0 } } });
  frames(ghost, 2);
  assert.equal(ghost.remove, true, 'a 0 s Die: gone at once');

  // a token piece of the board too: the dead-like dummy is for operators' cards alone
  assert.deepEqual((await dead('token_10008_cqbw_box', { uid: 12 })).deadLook, { delay: 1, tween: true });

  // an exit that is no death (docs/rules/sim.md 「죽음인 퇴장과 조용한 퇴장」): no Die clip, no tween — recycled at once
  const gone = await dead('token_10008_cqbw_box', { quiet: true });
  assert.equal(gone.deadLook, null);
  assert.notEqual(gone.actor.current, entry0('token_10008_cqbw_box').anims.die);
  frames(gone, 2);
  assert.equal(gone.remove, true, 'a silent exit: gone on the next frame');
});
