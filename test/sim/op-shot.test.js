// test/sim/op-shot.test.js — operators' official projectiles (docs/rules/sim.md 「오퍼레이터 투사체」): data/chess.json
// `shot` (tools/local-extract/op_projectiles.py → tools/build-data.mjs opShot) times an operator's ranged hit — its
// flight at the projectile's own speed, none when the client attack has no projectile — and a medic's heal. The flight is
// the board distance from the shooter's muzzle to the target's hit point (docs/rules/sim.md 「투사체의 출발·도착 점」:
// `shot.*.from`, `hitAt`; a point dv up the model stands dv·cos 30° rows back), not unit to unit.

import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

import { Battle } from '../../server/sim/Battle.js';
import * as simdata from '../../server/sim/simdata.js';
import { opShot } from '../../server/sim/ai.js';
import { TICK } from '../../server/sim/constants.js';
import { arenaStage, createSandbagBattle, arenaOp, keepSandbags } from '../../public/js/debug/sandbag.js';
import { opProjSpeed, opShot as viewOpShot } from '../../public/js/render/fx/speeds.js';
import { shotFlightOf } from '../../public/js/render/fx/projectiles.js';
import { shotEnds, MODEL_PLANE_COS } from '../../shared/shotFlight.js';
import { faceOf, turnFace, dirVector } from '../../shared/faceTurn.js';
import { faceEvent } from '../../public/js/render/face-turn.js';

const stages = JSON.parse(readFileSync(new URL('../../data/stages.json', import.meta.url), 'utf8'));
const chess = JSON.parse(readFileSync(new URL('../../data/chess.json', import.meta.url), 'utf8'));
const sim = { Battle, DataSource: simdata.DataSource, withUnitLoadouts: simdata.withUnitLoadouts };
const ds = simdata.getDefaultSource();
const stage = arenaStage('flat', stages);

const INSIDE = 'chess_char_1_01_a';   // 隐现: projectile_chr_inside TRACE 10
const ANGEL = 'chess_char_3_01_a';    // 能天使: no projectile in her Default mode
const METEOR = 'chess_char_3_17_a';   // 流星: projectile_arrow PARACURVE 6
const SILENT = 'chess_char_2_02_a';   // 赫默: projectile_silent PARACURVE 5
const LAPPLAND = 'chess_char_2_16_a'; // 拉普兰德: projectile_whitew_atk TRACE 10, Body/Combat without one
const TIPPI = 'chess_char_2_13_a';    // 蒂比 (巡空者, a melee position): projectile_chr_tippi TRACE 10, no Body/Combat
const CAPER = 'chess_char_1_09_a';    // 跃跃 (回环射手): projectile_chr_caper TRACE 15, the boomerang (ai.js throwBoomerang)

/** The sandbag's hit point (data/enemies.json `hitAt`, as the arena's sandbag battle normalises it). */
let BAG_HIT = null;
/** Seconds from each of the first attacks of the arena operator to its damage on a sandbag `d` tiles in front. */
function delays(chessId, d, n = 3, prep = null) {
  const b = createSandbagBattle(sim, ds, { stage, chessId, op: { row: 10, col: 3 }, bags: [{ row: 10, col: 3 + d }], spAuto: () => false });
  const atk = [], dmg = [];
  for (let i = 0; i < 30 * 10 && atk.length < n + 1; i++) {
    b.step(); keepSandbags(b);
    BAG_HIT ??= b.enemies[0]?.def?.hitAt?.F ?? null;
    if (prep && b.enemies[0]) prep(b.enemies[0]);
    const me = arenaOp(b);
    for (const e of b.drainEvents()) {
      if (!me) continue;
      if (e[0] === 'atk' && e[1] === me.id) atk.push(b.time);
      if (e[0] === 'dmg' && e[5] === me.id && !e[6]) dmg.push(b.time);
    }
  }
  return atk.slice(0, n).map((t) => dmg.find((x) => x >= t - 1e-9) - t);
}
const near = (a, b, tol = TICK + 1e-6) => Math.abs(a - b) <= tol;
const COS30 = Math.cos(Math.PI / 6);
/** A shot of flight time `t` lands on the first step at or after it (it flies from the step after the strike). */
const lands = (d, t) => d >= t - 1e-6 && d <= t + TICK + 1e-6;
/** The board distance of `chessId`'s Default shot facing right at the sandbag `d` tiles in front (muzzle F → its hit point). */
function flight(chessId, d) {
  const [du, dv] = chess[chessId].shot.base.from.F;
  assert.ok(BAG_HIT, 'the sandbag has a hit point');
  return Math.hypot(d - du, (BAG_HIT[1] - dv) * COS30);
}

describe('operator shots (data/chess.json `shot`)', () => {
  test('the data: per attack mode, from the client prefab — a projectile, none, a blocked attack without one', () => {
    assert.equal(chess[INSIDE].shot.base.key, 'projectile_chr_inside');
    assert.equal(chess[INSIDE].shot.base.speed, 10);
    assert.deepEqual(chess[ANGEL].shot.base, { move: 'NONE', speed: 0 }, '能天使 Default: no projectile');
    assert.equal(chess[ANGEL].shot.skills[1].key, 'projectile_angel', 'her S2-3 mode shoots');
    assert.equal(chess[METEOR].shot.base.move, 'PARACURVE');
    assert.equal(chess[LAPPLAND].shot.base.combat, 1);
    // every ranged operator of the pool that attacks was read (吟游者 bards have no attack ability)
    const unread = Object.values(chess).filter((c) => !c.isDiy && c.position === 'RANGED' && c.subProfessionId !== 'bard' && !c.shot).map((c) => c.charId);
    assert.deepEqual([...new Set(unread)], [], 'ranged operators without `shot`');
  });

  test('a 回环射手\'s boomerang flies muzzle → hit point too (2026-12-14; ai.js throwBoomerang)', () => {
    assert.equal(chess[CAPER].shot.base.speed, 15);
    const ds3 = delays(CAPER, 3, 2);
    // (it lands in the turn that brings it within 0.1 tile of the hit point: docs/rules/sim.md 「투사체가 닿고 멈추는 때」)
    const t = flight(CAPER, 3) / 15;
    assert.ok(ds3.length === 2 && ds3.every((d) => d >= t - 0.1 / 15 - 1e-6 && d <= t + TICK + 1e-6), `跃跃 3 tiles at 15/s, muzzle → hit point ${flight(CAPER, 3)}: ${ds3}`);
    assert.ok(ds3.every((d) => d < 3 / 15 - 1e-6), `earlier than unit to unit (${3 / 15} s): ${ds3}`);
    assert.ok(flight(CAPER, 3) < 2.7, 'her muzzle is ahead of her: shorter than unit to unit');
  });

  test('the attack the mode\'s UnitMode points at (`_attack` / `_combat`), not the one its name finds', () => {
    // op_projectiles.py pointed(): 小满 S2's `Body/S2`, 蕾缪安 S2's group `Body/M2Attack` (its `Normal` child, as attack_timing
    // times it), 仇白's `_combat` `Body/Combat` (children Attack_1 / Attack_2, no projectile) — names the old reader missed
    const grabds = chess['chess_char_2_04_a'].shot.skills[1], lemuen = chess['chess_char_6_01_a'].shot.skills[1];
    assert.equal(grabds?.key, 'projectile_chr_grabds_s2', '小满 S2 flies its own shot (was a mode with no attack read)');
    assert.ok(grabds.speed > 0 && grabds.from?.F, '…from its muzzle in Skill_2_Loop');
    assert.equal(lemuen?.key, 'projectile_chr_lemuen', '蕾缪安 S2: the group\'s Normal attack');
    assert.equal(chess['chess_char_6_15_a'].shot.base.combat, 1, '仇白 strikes the enemy she blocks with Body/Combat: no projectile');
  });

  test('a shot flies distance / its speed; no projectile = the hit at the strike; a skill mode its own', () => {
    for (const d of delays(INSIDE, 3)) assert.ok(lands(d, flight(INSIDE, 3) / 10), `隐现 3 tiles at 10/s, muzzle → hit point ${flight(INSIDE, 3)}: ${d}`);
    assert.ok(flight(INSIDE, 3) < 2.7, 'her muzzle is ahead of her: shorter than unit to unit');
    for (const d of delays(METEOR, 3)) assert.ok(near(d, flight(METEOR, 3) / 6), `流星 PARACURVE 6 (horizontal): ${d}`);
    for (const d of delays(ANGEL, 3)) assert.equal(d, 0, '能天使: no flight');
    for (const d of delays(TIPPI, 2)) assert.ok(near(d, flight(TIPPI, 2) / 10), `蒂比 shoots (not the 特种 melee default), 2 tiles at 10/s: ${d}`);
  });

  test('the hit point is the target\'s in its attack mode now (守墓石像 Fly); the view flies the same (shotFlightOf)', () => {
    // a sandbag standing in a mode whose hit point is 1.5 tiles higher on its model (as 守墓石像's Fly, data/enemies.json `hitAt.modes`)
    const HIT = { F: [0, 0.5], B: [0, 0.5], modes: { Fly: { F: [0, 2], B: [0, 2] } } };
    const inMode = (mode) => (e) => { if (e.def.hitAt !== HIT) e.def = { ...e.def, hitAt: HIT }; e.mode = mode; };
    // (`o`: where each model's frame stands off its root on the board — tools/build-data.mjs modelPoint; the sandbag's HIT has none)
    const [du, dv] = chess[INSIDE].shot.base.from.F, [ox, oy] = chess[INSIDE].shot.base.from.o ?? [0, 0];
    assert.ok(oy < -0.1, `her muzzle's frame stands toward the camera: ${ox}, ${oy}`);
    const want = (hv) => Math.hypot(3 - du - ox, (hv - dv) * COS30 - oy) / 10;
    for (const d of delays(INSIDE, 3, 3, inMode(null))) assert.ok(lands(d, want(0.5)), `its own hit point: ${d} / ${want(0.5)}`);
    for (const d of delays(INSIDE, 3, 3, inMode('Fly'))) assert.ok(lands(d, want(2)), `the Fly mode's: ${d} / ${want(2)}`);
    // the view (render/fx/projectiles.js shotFlightOf, render/fxgame.js trailShot's flight time): the same ends from the same data
    const STATUE = 'enemy_1172_dugago';
    const enemies = JSON.parse(readFileSync(new URL('../../data/enemies.json', import.meta.url), 'utf8'));
    const ctx = { lookupDef: (info) => (info.side === 'enemy' ? enemies[STATUE] : chess[info.defId]) };
    const op = { x: 3, y: 10, dir: 'RIGHT', info: { side: 'ally', defId: INSIDE } };
    const foe = { x: 6, y: 10, isEnemy: true, info: { side: 'enemy', defId: STATUE } };
    const hit = enemies[STATUE].hitAt;
    assert.ok(hit.modes?.Fly, 'the statue has a Fly hit point');
    const [hx, hy] = hit.o ?? [0, 0], [fx, fy] = hit.modes.Fly.o ?? [0, 0];
    assert.ok(Math.abs(shotFlightOf(ctx, op, foe) - Math.hypot(3 + hx - du - ox, (hit.F[1] - dv) * COS30 + hy - oy)) < 1e-9);
    assert.ok(Math.abs(shotFlightOf(ctx, op, foe, 'Fly') - Math.hypot(3 + hit.modes.Fly.F[0] + fx - du - ox, (hit.modes.Fly.F[1] - dv) * COS30 + fy - oy)) < 1e-9);
    // facing left (an enemy behind her): her muzzle mirrors, its frame's place does not
    assert.ok(Math.abs(shotFlightOf(ctx, op, { ...foe, x: 0 }) - Math.hypot(3 - du + ox - hx, (hit.F[1] - dv) * COS30 + hy - oy)) < 1e-9, 'mirrored muzzle');
    assert.equal(shotFlightOf({ lookupDef: () => ({}) }, op, foe), null, 'no muzzle in the data: unit to unit');
  });

  test('an enemy target is hit on the side its model faces now (ai.js shotEnd modelLr; the view\'s visFacing — docs/rules/sim.md 「적 몸의 방향과 좌우」)', () => {
    // a sandbag with a hit point off its middle (as 狼之主 `enemy_1535_wlfmster`, data/enemies.json `hitAt` F [0.18, 0.6]),
    // its model turned to side `lr` (its walk, casts, swings and pushes turn `bodyLr`; until 2026-12-16 always the right side)
    const HIT = { F: [0.3, 0.5] };
    const side = (lr) => (e) => { if (e.def.hitAt !== HIT) e.def = { ...e.def, hitAt: HIT }; e.bodyLr = lr; };
    const [du, dv] = chess[INSIDE].shot.base.from.F, [ox, oy] = chess[INSIDE].shot.base.from.o ?? [0, 0];
    const want = (lr) => Math.hypot(3 + 0.3 * lr - du - ox, (0.5 - dv) * COS30 - oy) / 10;
    assert.ok(want(-1) + TICK < want(1), 'the two sides land on different steps');
    for (const lr of [-1, 1]) for (const d of delays(INSIDE, 3, 3, side(lr))) assert.ok(lands(d, want(lr)), `facing ${lr}: ${d} / ${want(lr)}`);
    // the view: the enemy view's visFacing (render/fx/projectiles.js endsOf)
    const WOLF = 'enemy_1535_wlfmster';
    const enemies = JSON.parse(readFileSync(new URL('../../data/enemies.json', import.meta.url), 'utf8'));
    const hit = enemies[WOLF].hitAt, [hx, hy] = hit.o ?? [0, 0];
    assert.ok(Math.abs(hit.F[0]) > 0.1, `${WOLF}: its hit point is off its middle`);
    const ctx = { lookupDef: (info) => (info.side === 'enemy' ? enemies[WOLF] : chess[info.defId]) };
    const op = { x: 3, y: 10, dir: 'RIGHT', info: { side: 'ally', defId: INSIDE } };
    for (const lr of [-1, 1]) {
      const foe = { x: 6, y: 10, isEnemy: true, visFacing: lr, info: { side: 'enemy', defId: WOLF } };
      assert.ok(Math.abs(shotFlightOf(ctx, op, foe) - Math.hypot(3 + lr * hit.F[0] + hx - du - ox, (hit.F[1] - dv) * COS30 + hy - oy)) < 1e-9, `the view, facing ${lr}`);
    }
  });

  test('the firing ability\'s facing flag picks the model side the shot leaves (shotEnds `face`; docs/rules/sim.md 「모델의 앞·뒤와 좌우」)', () => {
    // the data carries the flag of the ability that fires each shot (tools/build-data.mjs opShot): 初雪's attack turns her
    // nowhere (0), 新约能天使 S2 to her deploy direction (2), 棘刺 S3 to his front (3); a target-facing one has none
    const backups = JSON.parse(readFileSync(new URL('../../data/backups.json', import.meta.url), 'utf8'));
    const slbell = chess.chess_char_3_14_a.shot.base, angel2 = chess.chess_char_6_13_a.shot.skills[1];
    const thorns = backups.units.char_293_thorns.shot.skills[2];
    assert.deepEqual([slbell.face, angel2.face, thorns.face, chess[INSIDE].shot.base.face], [0, 2, 3, undefined], 'the flags in data/');
    assert.equal(simdata.normalizeChess(chess.chess_char_3_14_a).shot?.base?.face, 0, 'the sim keeps the flag (simdata normOpShot)');
    const behind = { x: 0, y: 10 }, up = { x: 3, y: 12 };
    const me = { x: 3, y: 10, dir: 'RIGHT' };
    // a side's point on the board: [du, dv] on the model's plane (mirrored when `m` −1), plus its frame's place `o`
    const at = (p, side = 'F', m = 1) => [m * p.from[side][0] + (p.from.o?.[0] ?? 0), p.from[side][1] * MODEL_PLANE_COS + (p.from.o?.[1] ?? 0)];
    const mirrored = (p) => at(p, 'F', -1);
    // turning to the target: a target behind mirrors the muzzle, one above shows the Back model
    assert.deepEqual(shotEnds(chess[INSIDE].shot.base, me, behind).from, mirrored(chess[INSIDE].shot.base));
    // 0 / 2: no turn toward the target — the deploy side's Front model [추정·엔진 for 0: no history of the side it holds]
    for (const p of [slbell, angel2]) {
      assert.deepEqual(shotEnds(p, me, behind).from, at(p), `${p.key}: not mirrored`);
      assert.deepEqual(shotEnds(p, me, up).from, at(p), `${p.key}: not the Back model`);
    }
    assert.deepEqual(shotEnds(angel2, { ...me, dir: 'UP' }, behind).from, at(angel2, 'B'), 'deployed up: the Back model');
    // 3: its front — the Front model, the left / right it holds (its deploy side's)
    assert.deepEqual(shotEnds({ ...angel2, face: 3 }, { ...me, dir: 'UP' }, up).from, at(angel2), 'front: the Front model');
    assert.deepEqual(shotEnds({ ...angel2, face: 3 }, { ...me, dir: 'LEFT' }, { x: 6, y: 10 }).from, mirrored(angel2), 'front: its side kept');
    // the view takes the same record (render/fx/projectiles.js shotFlightOf): the same ends
    const ctx = { lookupDef: (info) => chess[info.defId] ?? null };
    const op = { x: 3, y: 10, dir: 'RIGHT', info: { side: 'ally', defId: 'chess_char_3_14_a' } };
    const e = shotEnds(slbell, op, { x: 0, y: 10 });
    assert.ok(Math.abs(shotFlightOf(ctx, op, { x: 0, y: 10, isEnemy: true, info: null }) - Math.hypot(-3 - e.from[0], -e.from[1])) < 1e-9, 'the view flies the same');
  });

  test('the shooter keeps the side its turns left it on, turned by the same events in the sim and the view (shared/faceTurn.js; docs/rules/sim.md 「모델의 앞·뒤와 좌우」)', () => {
    // 初雪's attack turns her nowhere (flag 0): her shot leaves the side an earlier turn left her on — the sim's Unit `face`
    // (ai.js turnByEvent, from Battle._ev) and the view's (render/face-turn.js faceEvent) take every turn alike
    const SLBELL = 'chess_char_3_14_a', p = chess[SLBELL].shot.base;
    assert.ok(p.face === 0 && p.from?.B, 'her attack: flag 0, a Back-model muzzle');
    const b = createSandbagBattle(sim, ds, { stage, chessId: SLBELL, op: { row: 10, col: 3 }, bags: [{ row: 10, col: 6 }], spAuto: () => false });
    for (let i = 0; i < 300 && !b.enemies.length; i++) b.step();
    const u = arenaOp(b), foe = b.enemies[0];
    assert.ok(u?.face && foe, 'deployed, with a facing');
    u.face = faceOf(u.dir);
    const vf = faceOf(u.dir);
    const view = { x: u.x, y: u.y, dir: u.dir, face: vf, turnTo: (dx, dy, idle) => turnFace(vf, dx, dy, idle),
      turnToward: (x, y) => turnFace(vf, x - u.x, y - u.y), faceDeploy: (idle) => { const [dx, dy] = dirVector(u.dir); turnFace(vf, dx, dy, idle); } };
    const fv = { x: 0, y: 0 };
    const views = new Map([[u.id, view], [foe.id, fv]]);
    const t0 = b.time;
    const both = (e, at) => { b.time = t0 + at; b._ev(e); faceEvent(e, at, views); };   // (each event at its own moment)
    const halves = (f) => ({ lr: f.lr, ud: f.ud });
    const put = (x, y) => { foe.x = fv.x = x; foe.y = fv.y = y; };
    put(u.x + 0.3, u.y + 2);
    both(['swing', u.id, 0.5, 'none', 0, foe.id], 1);   // a target-facing swing at one above: the Back model
    assert.deepEqual(halves(u.face), { lr: 1, ud: 'UP' }, 'turned up');
    put(u.x - 2, u.y);
    both(['swing', u.id, 0.5, 'none'], 2);                // her flag-0 attack at one behind: no turn
    both(['atk', u.id, foe.id, 'none'], 2.5);             // (its strike: the swing turned it already)
    assert.deepEqual(halves(u.face), { lr: 1, ud: 'UP' }, 'no turn at a flag-0 swing or its strike');
    assert.deepEqual(shotEnds(p, u, foe).from, [p.from.B[0] + (p.from.o?.[0] ?? 0), p.from.B[1] * MODEL_PLANE_COS + (p.from.o?.[1] ?? 0)], 'the shot leaves the Back model, not mirrored');
    const ctx = { lookupDef: () => chess[SLBELL] };
    const sv = { x: u.x, y: u.y, dir: u.dir, face: vf, info: { side: 'ally' } };
    const e = shotEnds(p, u, foe);
    assert.ok(Math.abs(shotFlightOf(ctx, sv, { x: foe.x, y: foe.y, isEnemy: true, info: null }) - Math.hypot(foe.x - u.x - e.from[0], foe.y - u.y - e.from[1])) < 1e-9, 'the view flies the same');
    both(['atk', u.id, foe.id, 'none'], 3);               // a kit's strike with no swing before it: turns at the strike
    assert.deepEqual(halves(u.face), { lr: -1, ud: 'UP' }, 'mirrored to one behind, the Back model kept beside it');
    both(['swing', u.id, 0.5, 'none', 0, 'F'], 4);        // its front (flag 3): the side kept, the Front model
    assert.deepEqual(halves(u.face), { lr: -1, ud: 'DOWN' }, 'front');
    both(['swing', u.id, 0.5, 'none', 0, foe.id], 5); put(u.x + 0.3, u.y + 2); both(['swing', u.id, 0.5, 'none', 0, foe.id], 6);
    both(['face', u.id], 7);                              // no target left: its deploy direction (idle)
    assert.deepEqual(halves(u.face), { lr: 1, ud: 'DOWN' }, 'idle: its deploy side');
    assert.deepEqual(halves(u.face), halves(vf), 'the view holds the same side');
    both(['swing', u.id, 0.5, 'none', 0, foe.id], 8);
    both(['deploy', u.id], 9);                            // a (re)deployment: its deploy direction outright
    assert.deepEqual([halves(u.face), halves(vf)], [{ lr: 1, ud: 'DOWN' }, { lr: 1, ud: 'UP' }], 'redeployed (the view resets on onDeploy, not faceEvent)');
  });

  test('opShot: the running skill\'s mode, else the Default; an enemy the unit blocks gets the blocked attack (none)', () => {
    const b = createSandbagBattle(sim, ds, { stage, chessId: LAPPLAND, op: { row: 10, col: 3 }, bags: [{ row: 10, col: 4 }], spAuto: () => false });
    for (let i = 0; i < 10; i++) b.step();
    const u = arenaOp(b);
    const foe = b.enemies[0];
    assert.equal(opShot(u, null).speed, 10);
    const was = foe.blockedBy;
    foe.blockedBy = u;
    assert.equal(opShot(u, foe).speed, 0, 'blocked: Body/Combat, no projectile');
    foe.blockedBy = was;
    // the renderer's copy (render/fx/speeds.js): the same mode choice, the blocked case by its guess
    assert.equal(opProjSpeed(chess[ANGEL], {}), 0);
    assert.equal(opProjSpeed(chess[ANGEL], { skillOn: true, skillIndex: 1 }), 30);
    // S1 (no mode, no duration: her next attacks) fires its prefab's own projectile_angel (tools/build-data.mjs opShot)
    assert.equal(opProjSpeed(chess[ANGEL], { skillOn: true, skillIndex: 0 }), 30, 'S1: the skill prefab\'s shot');
    assert.equal(opProjSpeed(chess[LAPPLAND], { blockedNear: true }), 0);
    assert.equal(opProjSpeed({}, {}), null, 'not read: the kind\'s speed');
  });
});

describe('operator shots through the real match path (Match board → BattleSpec → createBattleFromSpec)', () => {
  test('a medic\'s heal lands as its shot reaches the ally (赫默 PARACURVE 5); the battle units carry `shot`', async () => {
    const { makeMatch, clearPieces, specOf, battleOf } = await import('../match/harness.js');
    const h = makeMatch({ mode: 'solo', difficulty: 'NORMAL', seed: 5 }).start();
    h.toPrep(1);
    const m = h.m, ps = h.ps('p_0');
    clearPieces(ps);
    const put = (chessId, near = null) => {
      const p = ps.acquireChess(chessId, { source: 'buy' });
      assert.ok(p, chessId);
      const at = (r, c) => m.handle('p_0', { t: 'g.move', uid: p.uid, to: { area: 'board', row: r, col: c }, dir: 'RIGHT' }).ok;
      if (near) for (const dc of [1, 2, -1]) if (at(near[0], near[1] + dc)) return [near[0], near[1] + dc];
      for (let r = 0; r < 20; r++) for (let c = 0; c < 22; c++) if (at(r, c)) return [r, c];
      return assert.fail(`no tile for ${chessId}`);
    };
    const medAt = put(SILENT);
    put(INSIDE, medAt);
    const spec = specOf(m, ps);
    const b = battleOf(m, spec);
    b.start();
    while (b.waveT0 == null) b.step();
    const med = b.allyUnits.find((u) => u.def.charId === 'char_108_silent');
    const snp = b.allyUnits.find((u) => u.def.charId === 'char_498_inside');
    assert.ok(med && snp, 'both deployed');
    assert.equal(opShot(snp).key, 'projectile_chr_inside');
    assert.equal(opShot(med).move, 'PARACURVE');
    b.drainEvents();
    b.dealDamage(null, snp, { amount: snp.s.maxHp * 0.5, type: 'true', canDodge: false, sourceless: true, tags: ['test'] });
    let atkT = null, healT = null, healBy;
    for (let i = 0; i < 30 * 8 && healT == null; i++) {
      b.step();
      for (const e of b.drainEvents()) {
        if (e[0] === 'atk' && e[1] === med.id && e[2] === snp.id && atkT == null) atkT = b.time;
        if (e[0] === 'heal' && e[1] === snp.id && atkT != null && healT == null) { healT = b.time; healBy = e[3]; }
      }
    }
    assert.ok(atkT != null && healT != null, 'the medic healed');
    assert.equal(healBy, med.id, "the 'heal' names its healer (render/fxgame.js healHit plays the shot's hit by it)");
    // muzzle → hit point on the board: the medic faces right (her deploy side) at an ally on her row to her right
    assert.ok(snp.y === med.y && snp.x > med.x, `the sniper beside her on the right: (${snp.x}, ${snp.y}) / (${med.x}, ${med.y})`);
    const [du, dv] = med.def.shot.base.from.F, [hu, hv] = snp.def.hitAt.F;
    const dist = Math.hypot(snp.x + hu - med.x - du, (hv - dv) * COS30);
    assert.ok(near(healT - atkT, dist / 5, TICK), `heal ${healT - atkT} s after the shot, ${dist} tiles at 5/s`);
  });
});

// A projectile's collider radius and a time-reached flight are read from the client (tools/local-extract/op_projectiles.py
// collider_radii, enemy_projectiles.py `inTime`), not written in the kits: docs/rules/diy.md 「규정 선발 추가 리드 더 플레임
// 섀도우·엑시아 더 뉴 커버넌트·티티」, docs/rules/fx.md 「투사체 정지 이펙트·스킬 투사체 명중」.
test('projectile records carry their collider radius, life and time-reached flight: 新约能天使 S3 / 火力电台, 涤火杰西卡 S3, 引星棘刺 ALC-Y (module part thorn2_e_003_deploy)', () => {
  const P = JSON.parse(readFileSync(new URL('../../tools/assets/local-op-projectiles.json', import.meta.url), 'utf8'));
  const rec = (k) => P.projectiles[k];
  assert.equal(rec('projectile_chr_angel2_s3_start').radius, 1.8, 'the S3 strike: root CircleCollider2D');
  assert.deepEqual([rec('projectile_chr_angel2_t1').radius, rec('projectile_chr_angel2_t1').life], [1.3, 0.3], 'the bombing: root CircleCollider2D, LIMITED life');
  assert.equal(rec('projectile_chr_jesca2_s3_bomb').radius, 0.5, 'the shell: its Selector child CircleCollider2D');
  assert.deepEqual(rec('projectile_chr_podego_s2').roff, [-0.03, 0.02], 'a circle off the root centre keeps its offset');
  for (const k of ['projectile_chr_thorn2_e003_s1', 'projectile_chr_thorn2_e003_s2', 'projectile_chr_thorn2_e003_s3']) {
    assert.equal(rec(k)?.inTime, 0.5, `${k}: AdvancedMovement _onlyReachedInTime (the module part's buff template throws it)`);
    assert.ok(P.ops.char_1039_thorn2.named.includes(k), `${k} in 引星棘刺's named (op_projectiles.py module_parts)`);
  }
});

test('a mode\'s other shot is its own record, in the sim and the view alike: 蕾缪安 S2\'s Aim (docs/rules/sim.md 「탄약 스킬의 끝」)', () => {
  const [id, raw] = Object.entries(chess).find(([, c]) => c.charId === 'char_4193_lemuen') ?? [];
  assert.ok(id && raw, 'chess.json has her');
  const aim = ds.getChess(id).shot.skills[1].signals.Aim;
  assert.equal(aim.key, 'projectile_chr_lemuen_s2');
  assert.ok(aim.cached && aim.speed > 0 && Array.isArray(aim.from.F) && !aim.from.D, 'her Aim has no facing-down clip');
  assert.equal(viewOpShot(raw, true, 1, null, null, 'Aim').key, aim.key);
  assert.equal(viewOpShot(raw, true, 1, null, null, null).key, raw.shot.skills[1].key);
  assert.equal(viewOpShot(raw, true, 0, null, null, 'Aim').key, raw.shot.skills[0].key, 'a mode without that ability: its own');
});

test('every ability of an attack group that shoots a projectile of its own: the sim and the view fly its record by the attack\'s signal', () => {
  const seen = [];
  for (const [id, raw] of Object.entries(chess)) {
    [raw.shot?.base, ...(raw.shot?.skills ?? [])].forEach((mode, k) => {
      for (const [name, r] of Object.entries(mode?.signals ?? {})) {
        const i = k - 1, def = ds.getChess(id);
        if (i >= 0 && !raw.shot.skills[i]) continue;
        const u = { def: { ...def, skill: { ...def.skill, index: i } }, skill: i >= 0 ? { active: true, spec: {} } : null };
        assert.equal(opShot(u, null, name).key, r.key, `${raw.charId} ${name}: the sim (server/sim/ai.js opShot — docs/rules/sim.md 「공격 묶음의 다른 능력」)`);
        assert.notEqual(opShot(u, null).key, r.key, `${raw.charId}: without the signal the attack's own`);
        assert.equal(viewOpShot(raw, i >= 0, i, null, null, name).key, r.key, `${raw.charId} ${name}: the view`);
        if (r.speed > 0) assert.ok(Array.isArray(r.from?.F), `${raw.charId} ${name}: it leaves a posed point`);
        seen.push(name);
      }
    });
  }
  for (const n of ['Aim', 'Attack_B', 'Special', 'S3FireToToken']) assert.ok(seen.includes(n), n);
});
