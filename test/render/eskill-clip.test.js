// test/render/eskill-clip.test.js — enemy abilities cast in a clip of their own (2026-11-12, docs/rules/fx.md 「규정 수배 카드 적」·
// 「규정 살카즈 후예 무리」): the sim's fx 'enemySkill' { id, ability } plays the ability's one clip of the data (`skillCast.*.clip`,
// 2026-12-10 — docs/rules/render.md 「적 스킬의 한 클립」; it was a hand table) once over the cast's `len` (SpineActor.chant), and the attacks meanwhile play no attack clip — 破城者's SkyProjectile fires its three missiles ('atk'
// uareapMissile) inside its one F_Skill (it played F_Attack for each); 萨卡兹子裔责罚者 / 惩戒者 strike StunAttack in Skill;
// “喷射罐”'s Flame — its normal attack, the ability its mode's `_attack` points at — is a three-part channel over the fx's `dur`,
// in the way it faces its target `tgt`, from the data's `attackAnim.chan` (tools/local-extract/attack_timing.py
// mode_channels; no hand table). A skill's three-part channel comes from the data (2026-11-15, docs/rules/sim.md 「투사체 채널 스킬은 채널 동안 시전이다」): the engine's cast
// (content/enemies.js castSkill) sends `dur` = the ability's time or `hold` (`_waitForAttachFinishEvent`: its end clip on the
// ability's attack-finish event 'enemyAttackFinish', 2026-11-26), the view plays `skillCast.*.chan` of the enemy's record;
// the cast's 'enemySkillEnd' stops the channel with no end clip it has not reached (ThreePartChannelingAnimation.OnCastFinish).
// Real kits and real manifest entries, headless fake PIXI.

import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { installFakePixi, fakeViewCtx } from './fakepixi.js';
import { presetCamera } from '../../public/js/render/projection.js';
import { getData } from '../../server/data.js';
import { makeBattle, chessRec } from '../helpers/battleHarness.js';
import * as enemiesMod from '../../server/sim/content/enemies.js';
import * as bossesMod from '../../server/sim/content/bosses.js';
import { castClip } from '../../server/sim/content/enemies/helpers.js';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const assets = JSON.parse(readFileSync(path.join(ROOT, 'data/assets.json'), 'utf8'));
const MODES = path.join(ROOT, 'public/assets/local/fx/enemy-modes.json');
const quiet = { warn() {}, error() {}, info() {} };
const UAREAP = 'enemy_10123_uareap', DFAT = 'enemy_1362_dfat';

let fake, UnitView, FORMS, faceWay, clipRec;
before(async () => {
  fake = installFakePixi();
  ({ UnitView, FORMS, faceWay, clipRec } = await import('../../public/js/render/units.js'));
});
after(() => fake.restore());

const tick = () => new Promise((r) => setImmediate(r));
const cam = () => presetCamera('normal', { width: 1280, height: 720 });
function store(id) {
  const entry = assets.enemies[id].spine ?? assets.enemies[id].spineLocal;
  const names = Object.keys(entry.animations || {});
  return {
    picture: () => null, image: async () => null, spineEntry: () => entry,
    spine: { acquire: async () => ({ animations: names.map((name) => ({ name })) }), release() {} },
  };
}
/** A view of enemy `id` with its Spine model, every clip set logged. */
async function view(id, uid = 7, x = 8, y = 9, def = null) {
  const v = new UnitView(fakeViewCtx(fake.P, { assets: store(id), cam, lookupDef: () => def }), { id: uid, side: 'enemy', kind: 'enemy', defId: id, spine: id, tier: 1, x, y, maxHp: 1000, facing: -1 });
  await tick(); await tick();
  assert.ok(v.actor, 'Spine model built');
  v.log = [];
  const st = v.actor.spine.state, set = st.setAnimation, add = st.addAnimation;
  st.setAnimation = (i, name, loop) => { v.log.push(name); return set(i, name, loop); };
  st.addAnimation = (i, name, loop) => { v.log.push(`queue ${name}`); return add(i, name, loop); };   // (the fake plays no queue on)
  v.sync({ x, y, hp: 1000, maxHp: 1000, sp: 0, spMax: 0, flags: 0, anim: 0, vx: 0 }, 0);
  return v;
}
let clock = 0;
const frames = (v, s, dt = 1 / 60) => { for (let t = 0; t < s - 1e-9; t += dt) { clock += dt; v.update(dt, cam(), clock); } };

const A3D = getData({ log: quiet, season: 'act3autochess' }).enemies;
const MAIN = getData({ log: quiet }).enemies;
/** The data record of enemy `id` (the 规程 season's, else the default's). */
const recOf = (id) => A3D[id] ?? MAIN[id];

test('the sim times the one clip the view plays: castClip and render clipRec take the same record of every cast of the data; a sequence\'s clip after its earlier children', () => {
  const e = { s: { interval: 1.5 } };
  let n = 0, later = 0;
  for (const recs of [MAIN, A3D]) {
    for (const [id, d] of Object.entries(recs)) {
      for (const [ability, sc] of Object.entries(d?.skillCast ?? {})) {
        const view = clipRec(sc), sim = castClip(e, sc, {});
        if (sim) n++;
        if (sim && sim.at > 0) later++;
        assert.ok((sim?.rec ?? null) === view || (view && sim === null && JSON.stringify(sc).includes('"proj":true')),
          `${id} ${ability}: render/units.js clipRec and enemies/helpers.js castClip must pick one record (docs/rules/render.md 「적 스킬의 한 클립」 묶음의 한 클립)`);
      }
    }
  }
  assert.ok(n > 100 && later >= 2, `the data was read (${n} one clips, ${later} after a sequence's earlier children)`);
});

test('破城者 (real kit): SkyProjectile plays F_Skill once over its three missiles — no F_Attack for each —, then a plain attack plays F_Attack', async () => {
  const ACT3 = getData({ log: quiet, season: 'act3autochess' });
  const WALL = chessRec({ id: 't_wall', profession: 'TANK', stats: { atk: 0, maxHp: 1e7, def: 0, res: 0, blockCnt: 3 }, rangeGrid: [[0, 0]], skill: null });
  const h = makeBattle({
    content: 'generic', extraContent: [enemiesMod, bossesMod], seed: 7, autoFinish: false, timeLimit: 600,
    kind: 'normal', sharedBoss: null, enemies: [], defs: { chess: { t_wall: WALL }, enemies: { [UAREAP]: ACT3.enemies[UAREAP] } },
    kits: { t_wall: () => ({ trait: { noAttack: true } }) },
    units: [[10, 7], [9, 6], [11, 6], [10, 8]].map(([row, col], i) => ({ chessId: 't_wall', row, col, uid: i + 1 })),
  });
  h.step();
  const b = h.battle, ev0 = b._ev.bind(b), rec = [];
  b._ev = (e) => { rec.push([b.time, e]); return ev0(e); };
  const e = h.spawn(UAREAP, { pos: [10, 6], routeIndex: 0, mods: { speedMul: 0 }, tag: null });
  h.runUntil(() => rec.filter(([, x]) => x[0] === 'atk' && x[3] === 'uareapMissile').length >= 3, 12);
  const cast = rec.find(([, x]) => x[0] === 'fx' && x[1] === 'enemySkill' && x[4]?.ability === 'SkyProjectile');
  const shots = rec.filter(([, x]) => x[0] === 'atk' && x[1] === e.id && x[3] === 'uareapMissile');
  assert.ok(cast && shots.length === 3, 'the sim casts SkyProjectile and fires three missiles');
  const dur = assets.enemies[UAREAP].spine.animations.F_Skill;
  assert.ok(shots.at(-1)[0] - cast[0] < dur, 'all three inside the one F_Skill');

  // its sequence casts the buff first (two ticks, castLength) and F_Skill after it: the fx says when and how long
  // (content/enemies.js castView `clipAt` / `clipLen`, enemies/helpers.js castClip) — the first missile at F_Skill's
  // attack event after those two ticks
  const p = cast[1][4];
  assert.ok(Math.abs(p.clipAt - 2 / 30) < 1e-3, `F_Skill starts two ticks into the cast (${p.clipAt})`);
  assert.ok(Math.abs(p.clipLen - dur) < 1e-3 && Math.abs(p.len - p.clipAt - p.clipLen) < 2e-3, `F_Skill at its own speed (${p.clipLen} of ${p.len})`);
  const v = await view(UAREAP, e.id, 8, 9, ACT3.enemies[UAREAP]);
  let at = cast[0];
  assert.equal(v.onEnemySkill('SkyProjectile', 0, { len: p.len, clipAt: p.clipAt, clipLen: p.clipLen }), true);
  assert.notEqual(v.actor.current, 'F_Skill', 'not yet: the buff\'s two ticks first');
  assert.equal(v.actor.mode, 'chant', 'its attacks wait meanwhile');
  frames(v, p.clipAt + 0.01); at += p.clipAt + 0.01;
  assert.equal(v.actor.current, 'F_Skill', 'F_Skill after the buff');
  for (const [t] of shots) {
    frames(v, t - at); at = t;
    v.onAttack(null, clock, 'uareapMissile');
    assert.equal(v.actor.current, 'F_Skill', 'a missile leaves the skill clip alone');
  }
  frames(v, cast[0] + p.clipAt + dur + 0.05 - at);
  assert.ok(!v.log.includes('F_Attack'), `no attack clip during the cast (${v.log.join(' ')})`);
  assert.equal(v.log.filter((n) => n === 'F_Skill').length, 1, 'F_Skill once');
  assert.notEqual(v.actor.current, 'F_Skill', 'back to its resting clip as F_Skill ends');
  v.onAttack(null, clock, 'enemy');
  assert.equal(v.actor.current, 'F_Attack', 'its next plain attack');
});

test('萨卡兹子裔责罚者: StunAttack plays Skill; a stun cuts it; only the abilities of its data, and none shown after its clip would have ended', async () => {
  const v = await view(DFAT, 7, 8, 9, recOf(DFAT));
  assert.equal(v.onEnemySkill('StunAttack'), true);
  assert.equal(v.actor.current, 'Skill');
  v.onAttack(null, clock, 'enemy');
  assert.equal(v.actor.current, 'Skill', 'an attack waits');
  frames(v, 0.3);
  v.actor.setBase('stun');
  assert.equal(v.actor.mode, 'stun', 'a stun cuts the cast clip');
  // (2026-12-07) a cut the view has no flag for (fear, 浮空, its kit): the sim's 'enemySkillEnd' for a cast that is no
  // channel (content/enemies.js onSkillCut) stops the clip
  const f = await view(DFAT, 7, 8, 9, recOf(DFAT));
  assert.equal(f.onEnemySkill('StunAttack'), true);
  frames(f, 0.3);
  assert.equal(f.onEnemySkillEnd('StunAttack'), true, 'its cast\'s end stops the one clip');
  assert.equal(f.onEnemySkillEnd('StunAttack'), false, 'a second end does nothing');
  const w = await view(DFAT, 8, 8, 9, recOf(DFAT));
  assert.equal(w.onEnemySkill('Attack'), false, 'an ability its data has no cast of');
  assert.equal(w.onEnemySkill('StunAttack', 2), false, 'shown 2 s late: its 1.6 s clip is over');
  assert.equal(w.log.includes('Skill'), false);
  const u = await view(UAREAP, 9, 8, 9, recOf(UAREAP));
  assert.equal(u.onEnemySkill('StunAttack'), false, 'another enemy\'s ability');
});

/** A 规程 field of 4 still walls (row, col) and enemy `key` at `pos`, every event logged with its battle time. */
function field(key, walls, pos) {
  const ACT3 = getData({ log: quiet, season: 'act3autochess' });
  const WALL = chessRec({ id: 't_wall', profession: 'TANK', stats: { atk: 0, maxHp: 1e7, def: 0, res: 0, blockCnt: 3 }, rangeGrid: [[0, 0]], skill: null });
  const h = makeBattle({
    content: 'generic', extraContent: [enemiesMod, bossesMod], seed: 7, autoFinish: false, timeLimit: 600,
    kind: 'normal', sharedBoss: null, enemies: [], defs: { chess: { t_wall: WALL }, enemies: { [key]: ACT3.enemies[key] } },
    kits: { t_wall: () => ({ trait: { noAttack: true } }) },
    units: walls.map(([row, col], i) => ({ chessId: 't_wall', row, col, uid: i + 1 })),
  });
  h.step();
  const b = h.battle, ev0 = b._ev.bind(b), rec = [];
  b._ev = (e) => { rec.push([b.time, e]); return ev0(e); };
  const e = h.spawn(key, { pos, routeIndex: 0, mods: { speedMul: 0 }, tag: null });
  return { h, e, rec };
}

test('“喷射罐” (real kit): its Flame channel over the fx\'s `dur` — Attack_Begin → Attack_Loop → Attack_End, Skill_Down_* at a target below; its hits play no attack clip', async () => {
  const WINBOM = 'enemy_1385_winbom';
  const A = assets.enemies[WINBOM].spine.animations;
  const def = getData({ log: quiet, season: 'act3autochess' }).enemies[WINBOM];
  assert.equal(def.attackAnim?.chan?.ability, 'Flame', 'data: its normal attack is the Flame channel (attackAnim.chan, attack_timing.py mode_channels)');
  for (const [walls, pos, set] of [[[[10, 7]], [10, 6], 'Attack'], [[[9, 6]], [10, 6], 'Skill_Down']]) {
    const { h, e, rec } = field(WINBOM, walls, pos);
    h.runUntil(() => rec.some(([, x]) => x[0] === 'fx' && x[1] === 'enemySkill' && x[4]?.ability === 'Flame'), 12);
    const [t0, cast] = rec.find(([, x]) => x[0] === 'fx' && x[1] === 'enemySkill' && x[4]?.ability === 'Flame');
    assert.equal(cast[4].dur, 4, 'a 4 s channel');
    assert.ok(cast[4].tgt != null, 'the sim names its target');
    h.run(4.2);
    const tgt = h.allies().find((u) => u.id === cast[4].tgt);
    const v = await view(WINBOM, e.id, e.x, e.y, def);
    assert.equal(v.onEnemySkill('Flame', 0, { dur: cast[4].dur, aim: { x: tgt.x, y: tgt.y } }), true);
    assert.equal(v.actor.current, `${set}_Begin`, `${set}: its begin`);
    let at = t0;
    for (const [t, x] of rec.filter(([tt, x]) => tt >= t0 && tt < t0 + 4 && (x[0] === 'atk' || x[0] === 'dmg') && (x[1] === e.id || x[2] === e.id))) {
      frames(v, t - at); at = t;
      if (x[0] === 'atk') v.onAttack(null, clock, x[3]);
    }
    frames(v, t0 + 4 - A[`${set}_End`] - 0.05 - at);
    assert.deepEqual(v.log.slice(-2), [`${set}_Begin`, `queue ${set}_Loop`], `${set}: the loop after its begin, to ${(4 - A[`${set}_End`]).toFixed(3)} s`);
    frames(v, 0.1);
    assert.equal(v.actor.current, `${set}_End`, `${set}: its end to close the 4 s`);
    frames(v, A[`${set}_End`]);
    assert.ok(!v.log.some((n) => /^(queue )?(Attack|Skill_(Up|Down))_/.test(n) && !n.replace('queue ', '').startsWith(set)), `only the ${set} set (${v.log.join(' ')})`);
    assert.equal(v.actor.mode, 'base', 'back at rest after the 4 s');
  }
});

test('render/app.js hands each fx \'enemySkill\' to its view, aimed at `face` (the unit it only turns to) or else `tgt`', () => {
  const app = readFileSync(path.join(ROOT, 'public/js/render/app.js'), 'utf8');
  assert.match(app, /if \(e\[1\] === 'enemySkill' && e\[4\] && typeof e\[4\]\.ability === 'string' && e\[4\]\.id != null\) \{\n {10}const ft = e\[4\]\.face \?\? e\[4\]\.tgt, t = ft != null \? views\.get\(ft\) : null;\n {10}views\.get\(e\[4\]\.id\)\?\.onEnemySkill\?\.\(e\[4\]\.ability, LATE\.get\(e\) \|\| 0, \{ dur: Number\(e\[4\]\.dur\) \|\| 0, hold: !!e\[4\]\.hold, len: Number\(e\[4\]\.len\) \|\| 0, clipAt: Number\(e\[4\]\.clipAt\) \|\| 0, clipLen: Number\(e\[4\]\.clipLen\) \|\| 0, swing: !!e\[4\]\.swing, aim: t \? \{ x: t\.x, y: t\.y \} : null \}\);/);
});

test('“喷射罐”: the set follows its body direction — the target\'s FOUR_WAYS axis beyond 0.2 tiles, nearer the way it last walked (or last faced)', async () => {
  const WINBOM = 'enemy_1385_winbom';
  const def = getData({ log: quiet, season: 'act3autochess' }).enemies[WINBOM];
  const cast = async (walk, aim, uid) => {
    const v = await view(WINBOM, uid, 8, 9, def);
    if (walk) v.sync({ x: 8, y: 9, hp: 1000, maxHp: 1000, sp: 0, spMax: 0, flags: 0, anim: 0, vx: walk[0], vy: walk[1] }, 0);
    v.sync({ x: 8, y: 9, hp: 1000, maxHp: 1000, sp: 0, spMax: 0, flags: 0, anim: 0, vx: 0, vy: 0 }, 0);   // it stops, blocked
    assert.equal(v.onEnemySkill('Flame', 0, { dur: 4, aim: aim && { x: 8 + aim[0], y: 9 + aim[1] } }), true);
    return v;
  };
  assert.equal((await cast([0, -0.6], [0.1, 0], 21)).actor.current, 'Skill_Down_Begin', 'walked down, target 0.1 to its side: still down');
  assert.equal((await cast([0, 0.6], null, 22)).actor.current, 'Skill_Up_Begin', 'walked up, no target position: up');
  assert.equal((await cast([0.6, 0], [0, -0.15], 23)).actor.current, 'Attack_Begin', 'walked sideways, target 0.15 below: still the side set');
  assert.equal((await cast([0, -0.6], [0.5, 0], 24)).actor.current, 'Attack_Begin', 'walked down, target 0.5 to its side: it turns');
  assert.equal((await cast(null, [0.1, 0.1], 25)).actor.current, 'Attack_Begin', 'never walked: the side set');
  assert.equal((await cast(null, [0.3, 0.3], 26)).actor.current, 'Skill_Up_Begin', 'a diagonal tie takes UP (FOUR_WAYS order)');
  const v = await cast(null, [0, -0.5], 27);
  assert.equal(v.actor.current, 'Skill_Down_Begin');
  frames(v, 4.5);
  v.onEnemySkill('Flame', 0, { dur: 4, aim: { x: 8.05, y: 9 } });
  assert.equal(v.actor.current, 'Skill_Down_Begin', 'its next channel at a target within 0.2: the way its last cast faced');
});

test('an enemy channel turns its model\'s left / right to its target as the cast starts (`_faceToTarget`, the data\'s `face`), not an ability with `face` 0', async () => {
  // docs/rules/sim.md 「투사체 채널 스킬은 채널 동안 시전이다」: Entity.FaceToTarget (beyond 0.2 tiles) → the Spine animator's
  // OnFaceChanged → UnitAnimator.CalculateDirection: LEFT / RIGHT by ParseDirection, else the sign of x beyond 0.05, else kept
  const A3 = getData({ log: quiet, season: 'act3autochess' }).enemies;
  const cast = async (key, ability, walk, aim, uid) => {
    const v = await view(key, uid, 8, 9, A3[key]);
    v.sync({ x: 8, y: 9, hp: 1000, maxHp: 1000, sp: 0, spMax: 0, flags: 0, anim: 0, vx: walk, vy: 0 }, 0);
    v.sync({ x: 8, y: 9, hp: 1000, maxHp: 1000, sp: 0, spMax: 0, flags: 0, anim: 0, vx: 0, vy: 0 }, 0);   // it stops
    const was = v.visFacing;
    v.onEnemySkill(ability, 0, { dur: 4, aim: aim && { x: 8 + aim[0], y: 9 + aim[1] } });
    return [was, v.visFacing, v.moveWay];
  };
  const WIZ = 'enemy_1429_lrwzrd', XI = 'enemy_1517_xi';
  assert.equal(A3[WIZ].skillCast.laser.face, undefined, '魂灵残迹 Laser: `_faceToTarget` (face 1, left out)');
  assert.equal(A3[XI].skillCast.shieldburst.face, 0, '“自在” ShieldBurst: no facing flag set');
  assert.deepEqual(await cast(WIZ, 'Laser', 0.6, [-3, 0], 31), [1, -1, 'side'], 'walked right, a target on its left: it turns left');
  assert.deepEqual(await cast(WIZ, 'Laser', -0.6, [2, 0], 32), [-1, 1, 'side'], 'walked left, a target on its right: right');
  assert.deepEqual(await cast(WIZ, 'Laser', 0.6, [-0.1, -2], 33), [1, -1, 'DOWN'], 'below, 0.1 to its left: DOWN, and left (beyond 0.05)');
  assert.deepEqual(await cast(WIZ, 'Laser', 0.6, [-0.04, -2], 34), [1, 1, 'DOWN'], 'below, 0.04 to its left: DOWN, its left / right kept');
  assert.deepEqual(await cast(WIZ, 'Laser', 0.6, [-0.15, 0], 35), [1, 1, 'side'], 'within 0.2 tiles: no turn');
  assert.deepEqual(await cast(WIZ, 'Laser', 0.6, null, 36), [1, 1, 'side'], 'no target: no turn');
  assert.deepEqual(await cast(XI, 'ShieldBurst', 0.6, [-3, 0], 37), [1, 1, 'side'], '“自在” ShieldBurst (face 0): no turn');
  assert.deepEqual(await cast(XI, 'ShieldBurst', 0.6, [0, -3], 38), [1, 1, 'side'], '… nor its set');
  assert.deepEqual(await cast('enemy_1385_winbom', 'Flame', 0.6, [-3, 0], 39), [1, -1, 'side'], '“喷射罐” Flame (a normal attack\'s channel, attackAnim face 1): left');
});

/** The default season's field: still walls at (row, col) and enemy `key` at `pos`, every event logged with its battle time. */
function field2(key, walls, pos) {
  const D = getData({ log: quiet });
  const WALL = chessRec({ id: 't_wall', profession: 'TANK', stats: { atk: 0, maxHp: 1e9, def: 0, res: 0, blockCnt: 3 }, rangeGrid: [[0, 0]], skill: null });
  const h = makeBattle({
    content: 'generic', extraContent: [enemiesMod, bossesMod], seed: 7, autoFinish: false, timeLimit: 600,
    kind: 'normal', sharedBoss: null, enemies: [], defs: { chess: { t_wall: WALL }, enemies: { [key]: D.enemies[key] } },
    kits: { t_wall: () => ({ trait: { noAttack: true } }) },
    units: walls.map(([row, col], i) => ({ chessId: 't_wall', row, col, uid: i + 1 })),
  });
  h.step();
  const b = h.battle, ev0 = b._ev.bind(b), rec = [];
  b._ev = (e) => { rec.push([b.time, e]); return ev0(e); };
  const e = h.spawn(key, { pos, routeIndex: 0, mods: { speedMul: 0 }, tag: null });
  return { h, e, rec };
}

/** The sim's 'enemySkillEnd' of enemy `id`'s `ability` in log `rec` ([time, event]), or undefined. */
const endOf = (rec, id, ability) => rec.find(([, x]) => x[0] === 'fx' && x[1] === 'enemySkillEnd' && x[4]?.id === id && x[4]?.ability === ability);
/** The sim's 'enemyAttackFinish' of enemy `id`'s `ability` in log `rec`, or undefined. */
const finOf = (rec, id, ability) => rec.find(([, x]) => x[0] === 'fx' && x[1] === 'enemyAttackFinish' && x[4]?.id === id && x[4]?.ability === ability);

test('节日爵士乐手 (real kit): 狂欢式演奏 is held — Skill_Begin → Skill_Loop until the cast ends as its 10.5 s channel does (\'enemySkillEnd\'), then rest with no Skill_End (nothing sends its attack-finish event); a silence ends it sooner', async () => {
  const JAZZ = 'enemy_10034_cnvsax';
  const D = getData({ log: quiet });
  const isCast = ([, x]) => x[0] === 'fx' && x[1] === 'enemySkill' && x[4]?.ability === 'fire';
  assert.deepEqual(D.enemies[JAZZ].skillCast.fire.chan, { begin: 'Skill_Begin', loop: 'Skill_Loop', end: 'Skill_End', wait: 1 }, 'the data\'s channel, `_waitForAttachFinishEvent`');
  assert.equal(D.enemies[JAZZ].skillCast.fire.projFin, undefined, 'its RangedAttack sends no attack-finish event (no `_fireAttackFinishWhenProjectileInvalid`)');
  // the full channel (blocked: revealed, it casts on its blocker)
  {
    const { h, e, rec } = field2(JAZZ, [[10, 5]], [10, 5]);
    h.runUntil(() => rec.some(isCast), 30);
    const [t0, cast] = rec.find(isCast);
    assert.equal(cast[4].hold, 1, 'held to its end');
    assert.equal(cast[4].dur, undefined, 'no length of the kit\'s');
    assert.equal(cast[4].tgt, h.allies()[0].id, 'its fire\'s target');
    h.runUntil(() => endOf(rec, e.id, 'fire'), 12);
    const [t1] = endOf(rec, e.id, 'fire');
    assert.ok(Math.abs(t1 - t0 - 10.5) < 0.1, `the cast ends with its 21 ticks × 0.5 s (${(t1 - t0).toFixed(3)} s)`);
    const v = await view(JAZZ, e.id, e.x, e.y, D.enemies[JAZZ]);
    assert.equal(v.onEnemySkill('fire', 0, { hold: true, aim: null }), true);
    assert.equal(v.actor.current, 'Skill_Begin');
    let at = t0;
    for (const [t, x] of rec.filter(([tt, x]) => tt >= t0 && tt < t1 && x[0] === 'atk' && x[1] === e.id)) {
      frames(v, t - at); at = t;
      v.onAttack(null, clock, x[3]);
    }
    frames(v, t1 - at);
    assert.deepEqual(v.log.slice(-2), ['Skill_Begin', 'queue Skill_Loop'], `the loop to the cast's end (${v.log.join(' ')})`);
    assert.equal(v.actor.mode, 'chant', 'still channelling');
    assert.ok(!finOf(rec, e.id, 'fire'), 'no attack-finish event');
    assert.equal(v.onEnemySkillEnd('fire'), true);
    frames(v, 0.05);
    assert.equal(v.actor.mode, 'base', 'at rest as the cast ends');
    assert.ok(!v.log.includes('Skill_End'), `no end clip (ThreePartChannelingAnimation.OnCastFinish clears its coroutine): ${v.log.join(' ')}`);
    assert.ok(!v.log.includes('Attack'), 'no attack clip during the channel');
  }
  // a channel a silence ends 3 s in: its cast ends then ('enemySkillEnd' — the ability's own time, the attack interval, is
  // over by then)
  {
    const { h, e, rec } = field2(JAZZ, [[10, 5]], [10, 5]);
    h.runUntil(() => rec.some(isCast), 30);
    const [t0] = rec.find(isCast);
    h.run(3);
    h.battle.applyStatus(e, 'silence', { duration: 1 });
    h.run(1);
    const cut = endOf(rec, e.id, 'fire');
    assert.ok(cut && cut[0] - t0 < 4.5, 'the sim sends the early end');
    assert.equal(rec.filter(([, x]) => x[0] === 'fx' && x[1] === 'enemySkillEnd').length, 1, 'once');
    const v = await view(JAZZ, e.id + 100, e.x, e.y, D.enemies[JAZZ]);
    v.onEnemySkill('fire', 0, { hold: true, aim: null });
    frames(v, cut[0] - t0);
    assert.equal(v.actor.mode, 'chant');
    assert.equal(v.onEnemySkillEnd('fire'), true);
    frames(v, 0.05);
    assert.equal(v.actor.mode, 'base', 'rests at once');
    assert.ok(!v.log.includes('Skill_End'), 'no end clip');
    assert.equal(v.onEnemySkillEnd('fire'), false, 'a second end does nothing');
  }
});

test('萨卡兹王庭军精锐术师 (real kit): 死亡之眼 is held over its 8 s channel to the cast\'s end with no Skill_End (the line\'s attack-finish event comes as the cast ends); its target falling ends the line before the ability\'s time: Skill_End then', async () => {
  const DW = 'enemy_1275_dwlock_2';
  const D = getData({ log: quiet });
  const A = assets.enemies[DW].spine.animations;
  const isCast = ([, x]) => x[0] === 'fx' && x[1] === 'enemySkill' && x[4]?.ability === 'DeathEye';
  {
    const { h, e, rec } = field2(DW, [[10, 5]], [10, 5]);
    h.runUntil(() => rec.some(isCast), 40);
    const [t0, cast] = rec.find(isCast);
    assert.equal(cast[4].hold, 1, 'its LineAttack\'s channel waits for its attack-finish event');
    assert.equal(D.enemies[DW].skillCast.deatheye.subs[0].projFin, 1, 'LineAttack sends it as its line is gone (`_fireAttackFinishWhenProjectileInvalid`)');
    assert.equal(cast[4].tgt, h.allies()[0].id, 'its fire\'s target');
    h.runUntil(() => endOf(rec, e.id, 'DeathEye'), 10);
    const [t1] = endOf(rec, e.id, 'DeathEye');
    // LineAttack's `_preDelay` 0.6 s (its target on its own tile: no flight), then the 8 s link
    assert.ok(Math.abs(t1 - t0 - 8.6) < 0.1, `the cast ends with its 0.6 s pre-delay + 8 ticks × 1 s (${(t1 - t0).toFixed(3)} s)`);
    const v = await view(DW, e.id, e.x, e.y, D.enemies[DW]);
    assert.equal(v.onEnemySkill('DeathEye', 0, { hold: true, aim: null }), true);
    assert.equal(v.actor.current, 'Skill_Begin');
    frames(v, t1 - t0);
    assert.deepEqual(v.log.slice(-2), ['Skill_Begin', 'queue Skill_Loop'], 'the loop to the cast\'s end');
    assert.ok(!finOf(rec, e.id, 'DeathEye'), 'the line outlasts the ability\'s time: the cast ends in the same tick, no event of its own');
    assert.equal(v.onEnemySkillEnd('DeathEye'), true);
    frames(v, 0.05);
    assert.equal(v.actor.mode, 'base', 'at rest');
    assert.ok(!v.log.includes('Skill_End'), 'no end clip');
  }
  {
    const { h, e, rec } = field2(DW, [[10, 5]], [10, 5]);
    h.runUntil(() => rec.some(isCast), 40);
    const [t0, cast] = rec.find(isCast);
    h.run(2.5);
    h.battle.kill(h.allies().find((u) => u.id === cast[4].tgt), null);
    h.run(2);
    // the channel stops at its next 1 s tick; the cast then waits out what is left of the ability's own time (its attack
    // interval, 4 s — RangedAttack's post-delay) and ends: 'enemySkillEnd' then
    const cut = endOf(rec, e.id, 'DeathEye'), fin = finOf(rec, e.id, 'DeathEye');
    assert.ok(cut && Math.abs(cut[0] - t0 - 4) < 0.1, `the sim sends the early end at the ability's 4 s (${cut && (cut[0] - t0).toFixed(3)})`);
    assert.ok(fin && fin[0] > t0 + 2.5 && fin[0] < cut[0] - 0.1, `the attack-finish event as the line goes, before the cast's end (${fin && (fin[0] - t0).toFixed(3)})`);
    assert.equal(rec.filter(([, x]) => x[0] === 'fx' && x[1] === 'enemyAttackFinish').length, 1, 'once');
    const v = await view(DW, e.id, e.x, e.y, D.enemies[DW]);
    v.onEnemySkill('DeathEye', 0, { hold: true, aim: null });
    frames(v, fin[0] - t0);
    assert.equal(v.onEnemyAttackFinish('DeathEye'), true);
    assert.equal(v.actor.current, 'Skill_End', 'its end clip on the event');
    // (the line stops at the 1 s tick after the fall, 2.6 s in: Skill_End's 1.167 s is over before the ability's 4 s)
    frames(v, A.Skill_End - 0.1);
    assert.equal(v.actor.current, 'Skill_End', 'it plays out while the cast waits');
    assert.equal(v.onEnemySkillEnd('DeathEye'), true, 'a cast ending sooner cuts it');
    frames(v, 0.05);
    assert.equal(v.actor.mode, 'base');
  }
});

test('重弩突袭者 (real kit): CrossAttack plays the data\'s channel over its ability\'s 2.5 s (`_timeMode` 2) — the _Down / _Up set by the way it faces, no kit table', async () => {
  const KEY = 'enemy_1404_msnip';
  const D = getData({ log: quiet });
  const A = assets.enemies[KEY].spine.animations;
  // a wall straight below it in its column (CrossTileRange: its row and column)
  const { h, e, rec } = field2(KEY, [[12, 5]], [10, 5]);
  const isCast = ([, x]) => x[0] === 'fx' && x[1] === 'enemySkill' && x[4]?.ability === 'CrossAttack';
  h.runUntil(() => rec.some(isCast), 40);
  const [, cast] = rec.find(isCast);
  assert.equal(cast[4].dur, 2.5, 'the ability\'s time');
  // 2026-11-26: its ability turns it to the unit it aims at (`_faceToTarget`) — its fire names that unit as `face`, not
  // `tgt` (render/fxgame.js would fly the skill's bolt from the cast's start; the kit shoots it at the spell, 'enemyShot')
  const tgt = h.allies()[0];
  assert.equal(cast[4].tgt, undefined, 'no cast target for the effects');
  assert.equal(cast[4].face, tgt.id, 'the unit it turns to');
  const v = await view(KEY, e.id, e.x, e.y, D.enemies[KEY]);
  assert.equal(v.moveWay, 'side', 'it has not walked up or down');
  const way = { DOWN: 'Down', UP: 'Up' }[faceWay(tgt.x - e.x, tgt.y - e.y)];
  assert.ok(way, 'a target in its column: above or below');
  // (render/app.js: aim = the view of `face ?? tgt`)
  assert.equal(v.onEnemySkill('CrossAttack', 0, { dur: cast[4].dur, aim: { x: tgt.x, y: tgt.y } }), true);
  assert.equal(v.actor.current, `Skill_Begin_${way}`, `the ${way} set`);
  frames(v, 2.5 - A[`Skill_End_${way}`] + 0.05);
  assert.equal(v.actor.current, `Skill_End_${way}`, 'its end closes the 2.5 s');
  frames(v, A[`Skill_End_${way}`]);
  assert.equal(v.actor.mode, 'base');
  const w = await view(KEY, e.id + 1, e.x, e.y, null);
  assert.equal(w.onEnemySkill('CrossAttack', 0, { dur: 2.5 }), false, 'without its record nothing plays');
});

test('render/app.js hands each fx \'enemySkillEnd\' and \'enemyAttackFinish\' to its view', () => {
  const app = readFileSync(path.join(ROOT, 'public/js/render/app.js'), 'utf8');
  assert.match(app, /if \(e\[1\] === 'enemySkillEnd' && e\[4\] && typeof e\[4\]\.ability === 'string' && e\[4\]\.id != null\) views\.get\(e\[4\]\.id\)\?\.onEnemySkillEnd\?\.\(e\[4\]\.ability\);/);
  assert.match(app, /if \(e\[1\] === 'enemyAttackFinish' && e\[4\] && typeof e\[4\]\.ability === 'string' && e\[4\]\.id != null\) views\.get\(e\[4\]\.id\)\?\.onEnemyAttackFinish\?\.\(e\[4\]\.ability\);/);
});

test('a one-clip skill of the data plays over the cast\'s `len` (UpdatePlaybackSpeed), turns to `aim` (`face` 1), and not when its swing plays it (`swing`)', async () => {
  // 枯朽萃聚使徒's BornBugs: Skill (0.833 s, `max` −1) stretched to its 5 s cast (`_timeMode` 0, the attack interval)
  const KEY = 'enemy_1321_wdarft';
  const rec = recOf(KEY), c = rec.skillCast.bornbugs;
  assert.ok(c.clip === 'Skill' && c.time === 0 && c.max === -1, 'data: BornBugs plays Skill to the attack time, unbounded');
  const v = await view(KEY, 31, 8, 9, rec);
  const was = v.visFacing;
  assert.equal(v.onEnemySkill('BornBugs', 0, { len: 5, aim: { x: 8 - 3 * was, y: 9 } }), true);
  assert.equal(v.actor.current, 'Skill');
  assert.ok(Math.abs(v.actor.spine.state.tracks[0].timeScale - c.dur / 5) < 1e-6, 'the clip at clip ÷ cast speed');
  assert.equal(v.visFacing, -was, 'turned to the target behind it');
  frames(v, 4.9);
  assert.equal(v.actor.mode, 'chant', 'the clip lasts the cast');
  frames(v, 0.2);
  assert.equal(v.actor.mode, 'base', 'and ends with it');
  const n = await view(KEY, 32, 8, 9, rec);
  assert.equal(n.onEnemySkill('BornBugs', 0, { len: 5, swing: 1 }), false, 'a cast its own swing plays: no clip of its own');
  // an ability whose `face` is 0 keeps its facing (“墓碑”'s RefreshShield: abilityFace on a one-clip record)
  const FK = 'enemy_2008_flking', fr = recOf(FK);
  assert.equal(fr.skillCast.refreshshield.face, 0, 'data: RefreshShield `face` 0');
  const f = await view(FK, 33, 8, 9, fr);
  const fw = f.visFacing;
  assert.equal(f.onEnemySkill('RefreshShield', 0, { len: fr.skillCast.refreshshield.dur, aim: { x: 8 - 3 * fw, y: 9 } }), true);
  assert.equal(f.visFacing, fw, '`face` 0: no turn');
});

test('“碎铳之簧”\'s skill 1 plays its own clip (Skill_b / Skill_c): the sim casts it at the attack slot, not on a swing', async () => {
  for (const [KEY, clip, len, id] of [['enemy_9019_actrpb', 'Skill_b', 3, 41], ['enemy_9020_actrpc', 'Skill_c', 6.967, 42]]) {
    assert.equal(recOf(KEY).skillCast['1'].clip, clip);
    const v = await view(KEY, id, 8, 9, recOf(KEY));
    assert.equal(v.onEnemySkill('1', 0, { len }), true, KEY);
    assert.equal(v.actor.current, clip, KEY);
  }
});

test('a walking ally on an enemy model plays its skill\'s one clip too: “一个乐部”\'s Sk1 Skill over the cast (server bonds/nation/lethania.js)', async () => {
  const KEY = 'enemy_9026_acltm', rec = recOf(KEY);
  assert.equal(rec.skillCast.sk1.clip, 'Skill');
  const v = new UnitView(fakeViewCtx(fake.P, { assets: store(KEY), cam, lookupDef: () => rec }), { id: 51, side: 'ally', kind: 'token', walks: true, defId: KEY, spine: KEY, tier: 1, x: 8, y: 9, maxHp: 1000, facing: 1 });
  await tick(); await tick();
  assert.ok(v.actor && v.enemyModel && !v.isEnemy, 'an ally drawn as the enemy model');
  v.sync({ x: 8, y: 9, hp: 1000, maxHp: 1000, sp: 0, spMax: 0, flags: 0, anim: 0, vx: 0 }, 0);
  assert.equal(v.onEnemySkill('Sk1', 0, { len: rec.skillCast.sk1.dur }), true);
  assert.equal(v.actor.current, 'Skill');
  assert.equal(v.onEnemySkillEnd('Sk1'), true, 'a cut stops it');
});

test('假想敌：械 in WithArmor: SommonSquad plays its hooker\'s B_Skill_1 (data modeClips), A_Skill_1 otherwise', async () => {
  const KEY = 'enemy_9029_acfnc_2';
  assert.equal(recOf(KEY).skillCast.sommonsquad.clip, 'A_Skill_1');
  // the extraction reads the mode's hooker (attack_timing.py hooked_skill): no hand-written clip in FORMS
  assert.deepEqual(recOf(KEY).skillCast.sommonsquad.modeClips, { WithArmor: 'B_Skill_1' },
    'data: the WithArmor hooker\'s Skill_1 → B_Skill_1 (docs/rules/render.md 「적 스킬의 한 클립」 모드 훅)');
  assert.equal('eskill' in FORMS[KEY].WithArmor, false, 'FORMS holds no hand-written skill clip');
  const v = await view(KEY, 51, 8, 9, recOf(KEY));
  assert.equal(v.onEnemySkill('SommonSquad', 0, { len: 3.467 }), true);
  assert.equal(v.actor.current, 'A_Skill_1');
  const w = await view(KEY, 52, 8, 9, recOf(KEY));
  w.setForm('WithArmor');
  assert.equal(w.onEnemySkill('SommonSquad', 0, { len: 3.467 }), true);
  assert.equal(w.actor.current, 'B_Skill_1');
});

test('破城者 / 萨卡兹子裔责罚者 (real kits): the cast names the unit it turns to (`face`) — no cast target for the effects', () => {
  for (const [key, walls, ability] of [[UAREAP, [[10, 7], [9, 6]], 'SkyProjectile'], [DFAT, [[10, 6], [10, 4], [12, 7], [9, 5]], 'StunAttack']]) {
    const { h, rec } = field(key, walls, [10, 6]);
    const isCast = ([, x]) => x[0] === 'fx' && x[1] === 'enemySkill' && x[4]?.ability === ability;
    h.runUntil(() => rec.some(isCast), 40);
    const hit = rec.find(isCast);
    assert.ok(hit, `${key}: ${ability} cast`);
    const [, cast] = hit;
    assert.ok(h.allies().some((u) => u.id === cast[4].face), `${key} ${ability}: 'enemySkill' face ${cast[4].face} is a unit of the field`);
    assert.equal(cast[4].tgt, undefined, `${key}: no tgt`);
  }
});

test('a one-clip skill of the data plays its `down` / `up` clip when the body faces that way after the turn (GetAnimKey), else its clip — the way the sim picks the muzzle', async () => {
  // 速射轻弩兵 CrossAttack: Skill, Skill_Down, Skill_Up; 巨大的丑东西 CutTree (face 0, no turn): Skill / Skill_Down by the walk's way
  const GS = 'enemy_1403_gunsho', MC = 'enemy_1512_mcmstr';
  const gs = recOf(GS), mc = recOf(MC);
  const c = gs.skillCast.crossattack;
  assert.ok(c.clip === 'Skill' && c.down === 'Skill_Down' && c.up === 'Skill_Up', 'data: the three clips');
  assert.ok(mc.skillCast.cuttree.down === 'Skill_Down' && mc.skillCast.cuttree.face === 0, 'data: CutTree');
  const A = assets.enemies[GS].spine?.animations ?? assets.enemies[GS].spineLocal.animations;
  assert.ok(A.Skill_Down && A.Skill_Up, 'the model has both');
  let uid = 90;
  for (const [aim, clip] of [[[0, -3], 'Skill_Down'], [[0, 3], 'Skill_Up'], [[3, 0], 'Skill']]) {
    const v = await view(GS, uid++, 8, 9, gs);
    assert.equal(v.onEnemySkill('CrossAttack', 0, { len: 1.567, aim: { x: 8 + aim[0], y: 9 + aim[1] } }), true);
    assert.equal(v.actor.current, clip, `aim ${aim}: ${clip} (the way ${faceWay(aim[0], aim[1])})`);
  }
  // `face` 0: no turn, the way it last walked
  const w = await view(MC, uid++, 8, 9, mc);
  w.moveWay = 'DOWN';
  assert.equal(w.onEnemySkill('CutTree', 0, { len: 2.333, aim: { x: 8, y: 12 } }), true);
  assert.equal(w.actor.current, 'Skill_Down', 'CutTree: its body faces DOWN');
  const s = await view(MC, uid, 8, 9, mc);
  assert.equal(s.onEnemySkill('CutTree', 0, { len: 2.333 }), true);
  assert.equal(s.actor.current, 'Skill', 'CutTree: its side');
});
