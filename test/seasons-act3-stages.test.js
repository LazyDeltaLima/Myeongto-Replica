// test/seasons-act3-stages.test.js — the battlefields of 卫戍协议：规程 (shared/seasons.js `act3autochess`) in the
// 19×21 frame the sim reads (tools/level-fields.mjs): a stage level of that season is a 36×55 scene whose battle fields are
// three sub-levels, a wave level's routes are on its field's placeholder. Built into the frame, a 规程 stage is the default
// season's layout (its 战场 m01 is season one's m01 tile for tile but three rows of the official pieces), the routes of the
// wave levels both seasons have are the default season's, and a 规程 match fights on its own stages, waves and enemies.

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { getData } from '../server/data.js';
import { makeMatch } from './match/harness.js';
import { makeBattle, chessRec, enemyRec } from './helpers/battleHarness.js';
import { terrainAt } from '../server/sim/content/devices.js';
import { enemyStealthed, canTargetEnemy } from '../server/sim/targeting.js';
import { FIELD_ORIGINS, STAGE_PIECES, composeStageLevel, placeWaveLevel, waveOrigin } from '../tools/level-fields.mjs';

const quiet = { warn() {}, error() {}, info() {} };
const ACT3 = getData({ log: quiet, season: 'act3autochess' });
const BASE = getData({ log: quiet });
const STAGES = Object.values(ACT3.stages).filter((s) => !s.kind);
const at = (s, [r, c]) => s.rows[r]?.[c];

test('every 规程 stage is a 19×21 frame with the own field, the boss field, the right-hand field and the enemy area', () => {
  assert.equal(STAGES.length, 10);
  for (const s of STAGES) {
    assert.deepEqual(s.size, [19, 21], s.id);
    // the default season's gates: own field 9–12, its right-hand neighbour, the boss field's two halves
    for (const p of [[9, 10], [12, 10], [9, 18], [12, 18], [5, 10]]) assert.ok('SO'.includes(at(s, p)), `${s.id} gate ${p}: ${at(s, p)}`);
    for (const p of [[9, 2], [2, 2], [2, 18]]) assert.equal(at(s, p), 'E', `${s.id} goal ${p}`);
    // the enemy preview area of enemy_place_rect ((14,7),(18,13)), from sub_03
    assert.equal(s.config.enemy_place_rect, '((14,7),(18,13))', s.id);
    assert.equal(s.rows[16].slice(7, 14), 'ppppppp', s.id);
    assert.ok(s.deployTiles.normal.melee.length >= 10, `${s.id} own field deployable`);
    assert.ok(s.deployTiles.bossLeft.melee.length >= 10 && s.deployTiles.bossRight.melee.length >= 10, `${s.id} boss halves deployable`);
    assert.equal(Object.keys(s.groundPaths).length, 12, `${s.id} all helper routes`);
    // tile_acbag (临时整备区) is hand, never a ranged tile
    for (const k of ['normal', 'bossLeft', 'bossRight']) for (const [r, c] of s.deployTiles[k].rangedOnly) assert.notEqual(s.tiles[at(s, [r, c])].tileKey, 'tile_acbag', `${s.id} ${k} ${r},${c}`);
    assert.equal(s.tiles.A.tileKey, 'tile_acbag', s.id);
    assert.equal(s.tiles.a.tileKey, 'tile_achand', s.id);
    for (const g of new Set(s.rows.join(''))) assert.notEqual(g, '?', `${s.id} unknown tile`);
  }
});

test('规程 战场 m01 is season one\'s m01 again: tile for tile, but where the official pieces differ', () => {
  const a = ACT3.stages.act3autochess_m01, b = BASE.stages.act1autochess_m01;
  const diff = [];
  for (let r = 0; r < 19; r++) for (let c = 0; c < 21; c++) {
    const x = a.tiles[at(a, [r, c])], y = b.tiles[at(b, [r, c])];
    const k = (t) => `${t.tileKey === 'tile_acbag' ? 'tile_achand' : t.tileKey}/${t.passable}`;
    if (k(x) !== k(y)) diff.push(`${r},${c}`);
  }
  // row 6 and the own field's bottom row are FLY_ONLY forbidden in the pieces (season one: impassable), the right-hand
  // field's hand row is a hand row in sub_02 (season one: forbidden and a teleport entry at (8, 11))
  const expected = [...Array.from({ length: 21 }, (_, c) => `6,${c}`), ...Array.from({ length: 10 }, (_, i) => `8,${11 + i}`), ...Array.from({ length: 11 }, (_, c) => `13,${c}`)];
  assert.deepEqual(diff.sort(), expected.sort());
  assert.deepEqual(a.deployTiles, b.deployTiles);
  assert.deepEqual(a.groundPaths, b.groundPaths);
  // the crates where season one has them; 规程 has no 双眼皮 turrets and stands its 冷风 devices on the fields' edge rows
  // (season one: one off the field at (18, 0))
  const crates = (s) => s.devices.filter((d) => d.key === 'trap_1105_accrate').map((d) => `${d.alias}@${d.pos}`).sort();
  assert.deepEqual(crates(a), crates(b).filter((p) => !/#[23]0\d@/.test(p)).concat(crates(b).filter((p) => /#[23]0\d@/.test(p)).map((p) => p.replace(/#([23])0/, (m, d) => `#${d - 2}0`))).sort());
  assert.deepEqual(a.devices.filter((d) => d.key === 'trap_1112_acblzd').map((d) => d.pos), [[6, 8], [6, 12], [13, 5], [13, 16]]);
  assert.deepEqual(a.mapChars.map((m) => `${m.alias}@${m.pos}`).sort(), b.mapChars.map((m) => `${m.alias}@${m.pos}`).sort());
});

test('规程 wave routes: the default season\'s on every template both have; every point on a tile its unit can stand on', () => {
  const k = (r) => JSON.stringify(r);
  let shared = 0;
  for (const [id, w] of Object.entries(ACT3.waves)) {
    const old = BASE.waves[id.replace('act3autochess', 'act1autochess')];
    if (!old) continue;
    shared++;
    const mine = new Set(w.routes.map(k));
    const kept = old.routes.filter((r) => mine.has(k(r))).length;
    // one-field templates keep every route; the boss and 联防 templates changed some of their patrols, but keep others
    // to the tile (a wrong origin would keep none)
    if (/^act3autochess_(0\d|h0[1-6])$/.test(id)) assert.equal(kept, old.routes.length, id);
    else assert.ok(kept >= 2, `${id}: ${kept}/${old.routes.length} of the default season's routes`);
  }
  assert.ok(shared >= 30, `${shared} templates both seasons have`);
  const stage = ACT3.stages.act3autochess_m01;
  const bad = [];
  for (const [id, w] of Object.entries(ACT3.waves)) {
    for (const r of [...w.routes, ...w.extraRoutes]) {
      if (!r) continue;
      for (const p of [r.start, r.end, ...r.checkpoints.map((c) => c.slice(0, 2))]) {
        const g = at(stage, p);
        if (r.motion === 'E_NUM' && p[0] === 1 && p[1] === 2) continue; // the placeholder (0, 0) routes, as in season one
        if (g == null || (r.motion === 'WALK' && !'rfpSEIObmiuG'.includes(g))) bad.push(`${id} ${p}=${g}`);
      }
    }
  }
  assert.deepEqual(bad, []);
});

test('level-fields: a placeholder with teleport entries is the boss field\'s, one without the own field\'s', () => {
  assert.deepEqual(FIELD_ORIGINS.boss, [1, 2]);
  assert.deepEqual(FIELD_ORIGINS.normal, [9, 2]);
  const tile = (tileKey, heightType = 'LOWLAND') => ({ tileKey, heightType, buildableType: 'NONE', passableMask: tileKey === 'tile_forbidden' ? 'FLY_ONLY' : 'ALL' });
  const tiles = [tile('tile_forbidden', 'HIGHLAND'), tile('tile_road'), tile('tile_end'), tile('tile_start'), tile('tile_telin')];
  // 2 rows × 3 cols, top row first: [telin? road start] over [end road road]
  const lv = (top) => ({ mapData: { map: [[top, 1, 3], [2, 1, 1]], tiles }, routes: [{ startPosition: { row: 1, col: 2 }, endPosition: { row: 0, col: 0 }, checkpoints: [{ position: { row: 0, col: 1 }, reachOffset: { x: 0.1, y: 0 } }] }], extraRoutes: [], predefines: null });
  assert.deepEqual(waveOrigin(lv(4)).origin, [1, 2]);
  assert.deepEqual(waveOrigin(lv(1)).origin, [9, 2]);
  const placed = placeWaveLevel(lv(1), [9, 2]);
  assert.equal(placed.mapData.map.length, 19);
  assert.deepEqual(placed.routes[0].startPosition, { row: 10, col: 4 });
  assert.deepEqual(placed.routes[0].endPosition, { row: 9, col: 2 });
  assert.deepEqual(placed.routes[0].checkpoints[0], { position: { row: 9, col: 3 }, reachOffset: { x: 0.1, y: 0 } });
  // the pieces cover the frame but row 7's right half
  const covered = new Set();
  for (const p of STAGE_PIECES) for (let r = p.rows[0]; r <= p.rows[1]; r++) for (let c = p.cols[0]; c <= p.cols[1]; c++) covered.add(`${p.row0 + r - p.rows[0]},${c}`);
  assert.equal(covered.size, 19 * 21 - 10);
  assert.throws(() => composeStageLevel({}, []), /three sub-levels/);
});

test('real match path: a 规程 solo match fights its own stage, waves, enemies and leader to the final round', () => {
  const seats = [{ seat: 0, playerId: 'ai_0', name: 'AI0', isBot: true, connected: true }];
  const h = makeMatch({ mode: 'solo', modeId: 'mode_single_1', difficulty: 'NORMAL', seats, seed: 7, data: ACT3, season: 'act3autochess' }).start();
  h.setStage('act3autochess_m05');
  const spawned = new Set();
  let fields = 0;
  const newBattle = h.m.newBattle.bind(h.m);
  h.m.newBattle = (o, x) => {
    const b = newBattle(o, x);
    fields++;
    b.on('enemySpawn', (e) => spawned.add(e.enemy.defId));
    return b;
  };
  h.drive(() => h.ended != null, { band: Object.keys(ACT3.bands)[0] });
  assert.ok(h.ended, `ended (phase ${h.m.phase} R${h.m.round})`);
  assert.deepEqual(h.logs.error, []);
  assert.equal(h.ended.stageId, 'act3autochess_m05');
  assert.ok(h.ended.roundsPassed >= 13, `rounds ${h.ended.roundsPassed} (${h.ended.reason})`);
  assert.ok(fields >= 13, `${fields} battles`);
  assert.ok(ACT3.bosses[h.ended.bossId], h.ended.bossId);
  // its enemies came from its own templates (a kit's own summons, like 隐德来希's enemy_5601_entlec, are no wave's): the
  // season's enemy list, among them ones the default season lacks
  const fromWaves = [...spawned].filter((k) => ACT3.enemies[k]);
  assert.ok(fromWaves.length >= 20, `${fromWaves.length} enemy kinds`);
  assert.ok(fromWaves.some((k) => !BASE.enemies[k]), 'a 规程-only enemy');
  h.m.dispose?.();
});

// ---------------------------------------------------------------------------------------------------------------
// 规程's devices and tiles (server/sim/content/devices.js)

const stageDefs = (id) => ({ stages: { [id]: ACT3.stages[id] } });
const guardRec = (id = 't_guard') => chessRec({ id, profession: 'WARRIOR', skill: null, rangeGrid: [[0, 0]], stats: { atk: 0, maxHp: 1e6, def: 0, res: 0, blockCnt: 2 } });
const standStill = (pos, motion = 'WALK') => ({ motion, start: pos, end: [9, 2], checkpoints: [{ type: 'WAIT', time: 99 }] });

test('规程 blowers (m05) and mire (m06): the default season\'s devices — same records, same numbers, same places', () => {
  const a5 = ACT3.stages.act3autochess_m05, a6 = ACT3.stages.act3autochess_m06;
  assert.deepEqual(a5.special.blower, BASE.stages.act2autochess_m01.special.blower);
  assert.deepEqual(a6.special.mire, BASE.stages.act2autochess_m02.special.mire);
  const blowers = (s) => s.devices.filter((d) => d.role === 'blower').map((d) => `${d.pos}/${d.dir}/${d.rangeTiles.join(';')}`).sort();
  assert.deepEqual(blowers(a5), blowers(BASE.stages.act2autochess_m01));
  // the mire controllers (three, each piece its own) carry the default season's skill record
  const mires = a6.devices.filter((d) => d.key === 'trap_098_mire');
  assert.equal(mires.length, 3);
  for (const d of mires) assert.deepEqual(d.skill, BASE.stages.act2autochess_m02.devices.find((x) => x.key === 'trap_098_mire').skill);
});

test('规程 加速 tile (m12, tile_speedup): a ground operator ASPD + attack_speed, a ground enemy move × move_speed; flyers untouched; ends on leaving', () => {
  const id = 'act3autochess_m12';
  const bb = ACT3.stages[id].special.speedup.bb;
  assert.deepEqual(bb, { attack_speed: 25, move_speed: 1.5 });
  assert.equal(at(ACT3.stages[id], [11, 7]), 'u');
  assert.equal(at(ACT3.stages[id], [11, 5]), 'r');
  const enemies = { enemy_walk: enemyRec({ key: 'enemy_walk', hp: 1e7, speed: 1 }), enemy_fly: enemyRec({ key: 'enemy_fly', hp: 1e7, speed: 1, motion: 'FLY' }) };
  const h = makeBattle({ stageId: id, defs: { ...stageDefs(id), chess: { t_guard: guardRec(), t_off: guardRec('t_off') }, enemies },
    units: [{ chessId: 't_guard', row: 12, col: 7 }, { chessId: 't_off', row: 12, col: 5 }],
    enemies: [{ key: 'enemy_walk', pos: [11, 7], route: standStill([11, 7]) }, { key: 'enemy_fly', pos: [11, 7], route: standStill([11, 7], 'FLY') }],
    autoFinish: false, timeLimit: 30 });
  h.step(2);
  assert.equal(terrainAt(h.b, 11, 7), 'speedup');
  const g = h.unit('t_guard'), off = h.unit('t_off'), e = h.enemy('enemy_walk'), f = h.enemy('enemy_fly');
  assert.equal(g.s.aspd, 100 + bb.attack_speed, 'ATTACK_SPEED ADDITION');
  assert.equal(off.s.aspd, 100, 'off the tile');
  assert.equal(g.findBuff('terrain:speedup').mods.moveMul, undefined, 'an operator gets the ASPD part only');
  assert.ok(Math.abs(e.s.moveSpeed - bb.move_speed) < 1e-9, `enemy move ${e.s.moveSpeed}`);
  assert.equal(e.findBuff('terrain:speedup').mods.aspd, undefined, 'an enemy gets the move part only');
  assert.equal(f.findBuff('terrain:speedup'), null, 'a flyer is not on the tile (targetMotion WALK)');
  // walking off: the buff ends
  e.x = 5; e.y = 11;
  h.step(2);
  assert.equal(e.findBuff('terrain:speedup'), null);
  assert.ok(Math.abs(e.s.moveSpeed - 1) < 1e-9);
});

test('规程 草地 tile (m09, tile_duel_grassland): ground units on it are 隐匿 — an enemy only while not blocked, visible the moment the block ends', () => {
  const id = 'act3autochess_m09';
  assert.equal(at(ACT3.stages[id], [11, 6]), 'G');
  assert.equal(at(ACT3.stages[id], [11, 7]), 'G');
  const enemies = { enemy_walk: enemyRec({ key: 'enemy_walk', hp: 1e7, speed: 1 }), enemy_fly: enemyRec({ key: 'enemy_fly', hp: 1e7, speed: 1, motion: 'FLY' }) };
  const h = makeBattle({ stageId: id, defs: { ...stageDefs(id), chess: { t_guard: guardRec(), t_off: guardRec('t_off') }, enemies },
    units: [{ chessId: 't_guard', row: 11, col: 6 }, { chessId: 't_off', row: 12, col: 4 }],
    enemies: [{ key: 'enemy_walk', pos: [11, 7], route: standStill([11, 7]) }, { key: 'enemy_fly', pos: [11, 7], route: standStill([11, 7], 'FLY') }],
    autoFinish: false, timeLimit: 30 });
  h.step(2);
  assert.equal(terrainAt(h.b, 11, 6), 'grassland');
  const g = h.unit('t_guard'), off = h.unit('t_off'), e = h.enemy('enemy_walk'), f = h.enemy('enemy_fly');
  assert.ok(g.s.flags.stealth, 'the operator on the grass is 隐匿');
  assert.ok(!off.s.flags.stealth);
  assert.ok(!e.blockedBy && e.s.flags.stealth && enemyStealthed(e), 'the enemy on the grass is 隐匿');
  assert.ok(!canTargetEnemy(off, e, off.profile), 'not a target');
  assert.equal(f.findBuff('terrain:grassland'), null, 'a flyer is not on the tile');
  // blocked: visible; the block ends: 隐匿 again at once (no 3 s restore)
  e.x = 6; e.y = 11;
  h.runUntil(() => e.blockedBy, 3);
  assert.ok(e.blockedBy === g && e.findBuff('terrain:grassland'), 'blocked on the grass');
  assert.ok(!enemyStealthed(e), 'visible while blocked');
  h.b.retreat(g);
  h.step();
  assert.ok(!e.blockedBy && enemyStealthed(e), 'hidden again the tick the block ends');
  // walking off: the buff ends
  e.x = 4; e.y = 11.6;
  h.step(2);
  assert.equal(e.findBuff('terrain:grassland'), null);
  assert.ok(!e.s.flags.stealth);
});

test('规程 盐坨子炮 (m10, trap_196_cnnon): every 18 s a shell at the farthest tile of its lane (4 ahead), whoever stands near; 3×3 physical 900 (the scene\'s runes); it carries a ground enemy of weight ≤ 3 from within 1 and drops it there', () => {
  const id = 'act3autochess_m10';
  const dev = ACT3.stages[id].devices.find((d) => d.key === 'trap_196_cnnon' && d.pos[0] === 13 && d.pos[1] === 6);
  assert.ok(dev && dev.dir === 'DOWN' && dev.stats.atk === 1200);
  assert.equal(dev.skill.skillId, 'sktok_cnnon');
  // the scene's runes: ATK −300, skill cost ×3 — on the table key only (the alias list matches none); the official device
  // card shows ATK 900 / HP 60000 and a shot about every 18 s (an official recording, 2026-12-05)
  const runes = ACT3.stages[id].runes.filter((r) => r.bbStr.char === 'trap_196_cnnon');
  assert.deepEqual(runes.map((r) => [r.key, r.bb.ATK ?? r.bb.scale]).sort(), [['char_attribute_add', -300], ['char_skill_cd_mul', 3]]);
  // its lane: (13,6) and four rows down; (12,6) and (10,6) are road
  assert.equal(at(ACT3.stages[id], [12, 6]), 'r');
  assert.equal(at(ACT3.stages[id], [10, 6]), 'r');
  const enemies = {
    enemy_walk: enemyRec({ key: 'enemy_walk', hp: 1e7, speed: 1, mass: 3 }),
    enemy_heavy: enemyRec({ key: 'enemy_heavy', hp: 1e7, speed: 1, mass: 4 }),
    enemy_fly: enemyRec({ key: 'enemy_fly', hp: 1e7, speed: 1, motion: 'FLY' }),
  };
  const h = makeBattle({ stageId: id, defs: { ...stageDefs(id), chess: { t_guard: guardRec(), t_far: guardRec('t_far'), t_side: guardRec('t_side'), t_near: guardRec('t_near') }, enemies },
    units: [{ chessId: 't_guard', row: 12, col: 4 }, { chessId: 't_side', row: 10, col: 7 }, { chessId: 't_far', row: 9, col: 6 }, { chessId: 't_near', row: 11, col: 6 }],
    enemies: [{ key: 'enemy_walk', pos: [12.2, 6], route: standStill([12.2, 6]) }, { key: 'enemy_heavy', pos: [12.4, 6.6], route: standStill([12.4, 6.6]) },
      { key: 'enemy_fly', pos: [12.5, 6], route: standStill([12.5, 6], 'FLY') }],
    autoFinish: false, timeLimit: 60 });
  const shells = [];
  h.b.on('damaged', (c) => { if ((c.dmg.tags || []).includes('cnnonShell')) shells.push({ t: c.target, at: h.b.time, n: c.amount }); });
  h.step(1);
  const g = h.unit('t_guard'), far = h.unit('t_far'), side = h.unit('t_side'), near = h.unit('t_near');
  const w = h.enemy('enemy_walk'), heavy = h.enemy('enemy_heavy'), fly = h.enemy('enemy_fly');
  assert.ok(w.hidden, 'the walker (weight 3) within 1 is on board');
  assert.ok(!heavy.hidden && !fly.hidden, 'weight 4 and a flyer stay');
  h.runUntil(() => shells.length > 0, 22);
  // the farthest tile of its lane, (9,6): 4 tiles at 5/s after the 18 s charge
  assert.ok(Math.abs(shells[0].at - (18 + 4 / 5)) < 0.1, `lands at ${shells[0].at}`);
  assert.deepEqual(new Set(shells.map((s) => s.t)), new Set([far, side]), '3×3 around (9,6): t_side at (10,7) too — not t_near on the lane at (11,6), not t_guard');
  assert.equal(Math.round(far.stats.taken), 900, 'physical 1200 − 300 on DEF 0');
  assert.ok(!w.hidden && Math.abs(w.y - 9) <= 0.2 + 1e-9 && Math.abs(w.x - 6) <= 0.2 + 1e-9, `dropped at (9,6) ± 0.2: (${w.y}, ${w.x})`);
  assert.equal(g.stats.taken, 0);
  assert.equal(near.stats.taken, 0, 'a unit right in front of the cannon is never its target');
  h.step(1);
  assert.ok(!heavy.hidden && !fly.hidden, 'the cannon empty again, weight 4 and the flyer within 1 are still not taken');
  // the next shot 18 s later, the same tile — and with nobody there at all it still fires
  h.b.retreat(far); h.b.retreat(side);
  const before = shells.length;
  let fired = 0;
  const fx = h.b.fx.bind(h.b);
  h.b.fx = (kind, p) => { if (kind === 'cannon' && p.fire && p.x === 6 && p.y === 13) fired++; return fx(kind, p); };
  h.run(18);
  assert.equal(fired, 1, 'a shell at the empty tile');
  assert.equal(shells.length, before, 'nobody hit');
});

test('规程 盐坨子炮: a passenger stays the cannon\'s until its shell lands — nobody else boards in flight; the renderer\'s \'cannon\' signals', () => {
  const id = 'act3autochess_m10';
  const enemies = {
    enemy_walk: enemyRec({ key: 'enemy_walk', hp: 1e7, speed: 1, mass: 1 }),
    enemy_next: enemyRec({ key: 'enemy_next', hp: 1e7, speed: 1, mass: 1 }),
  };
  const h = makeBattle({ stageId: id, defs: { ...stageDefs(id), chess: { t_far: guardRec('t_far') }, enemies },
    units: [{ chessId: 't_far', row: 9, col: 6 }],
    enemies: [{ key: 'enemy_walk', pos: [12.6, 6], route: standStill([12.6, 6]) }, { key: 'enemy_next', pos: [12.2, 6], route: standStill([12.2, 6]) }],
    autoFinish: false, timeLimit: 60 });
  const sig = [];
  const fx = h.b.fx.bind(h.b);
  h.b.fx = (kind, p) => { if (kind === 'cannon' && p.x === 6 && p.y === 13) sig.push({ ...p, at: h.b.time }); return fx(kind, p); };
  h.step(1);
  const w = h.enemy('enemy_walk'), nx = h.enemy('enemy_next');
  assert.ok(w.hidden && !nx.hidden, 'of equal 仇恨 (taunt, remaining route) the first spawned boards first');
  // the shell leaves at 18 s and flies 4 tiles (13,6) → (9,6) at 5/s: lands at 18.8 s
  h.runUntil(() => sig.some((s) => s.fire), 20);
  const fire = sig.find((s) => s.fire);
  assert.deepEqual([fire.tx, fire.ty, fire.pax], [6, 9, w.id]);
  assert.ok(Math.abs(fire.t - 0.8) < 1e-9);
  h.run(0.5);
  assert.ok(!nx.hidden, 'in flight the cannon still holds the first passenger: nobody else boards');
  h.run(0.5);
  assert.ok(!w.hidden && nx.hidden, 'landed: the first is dropped, the second boards');
  const carry = sig.filter((s) => 'carry' in s).map((s) => [s.carry, s.pax === w.id ? 'w' : 'n', Math.round(s.at * 10) / 10]);
  assert.deepEqual(carry.slice(0, 3).map((c) => c.slice(0, 2)), [[1, 'w'], [0, 'w'], [1, 'n']]);
  assert.ok(Math.abs(carry[1][2] - 18.8) <= 0.1, `released as the shell lands: ${carry[1][2]}`);
});

// docs/rules/sim.md 대포 「염괴포」 장치 유닛: the cannon is an enemy-side unit operators attack, not an enemy of the wave
const cannonUnit = (h) => h.b.enemies.find((e) => e.defId === 'trap_196_cnnon' && e.x === 6 && e.y === 13);
const hitterRec = (id, atk) => chessRec({ id, profession: 'SNIPER', skill: null, rangeGrid: [[0, 0], [-1, 0], [-2, 0], [-3, 0], [-4, 0], [1, 0], [2, 0], [3, 0], [4, 0], [0, 1], [0, 2], [0, 3], [0, 4], [0, -1], [0, -2], [0, -3], [0, -4]], stats: { atk, maxHp: 1e6, def: 0, res: 0, blockCnt: 1, bat: 1 } });

test('规程 盐坨子炮 unit: HP 60000 (table 30000 + the scene\'s rune), DEF 3000, taunt −1; attacked after every other enemy; no enemy of the wave — no total, no leak, and the battle clears with it standing', () => {
  const id = 'act3autochess_m10';
  const enemies = { enemy_walk: enemyRec({ key: 'enemy_walk', hp: 3000, speed: 1, mass: 4 }) };
  const h = makeBattle({ stageId: id, defs: { ...stageDefs(id), chess: { t_hit: hitterRec('t_hit', 4000) }, enemies },
    units: [{ chessId: 't_hit', row: 11, col: 6 }],
    enemies: [{ key: 'enemy_walk', pos: [12.5, 6], route: standStill([12.5, 6]) }], timeLimit: 60 });
  h.step(1);
  const u = cannonUnit(h);
  assert.ok(u && u.alive, '盐坨子炮 trap_196_cnnon stands as a unit at its device tile (devices.js spawnCannonUnit)');
  assert.deepEqual([u.s.maxHp, u.s.def, u.s.taunt, u.counted], [60000, 3000, -1, false]);
  assert.equal(h.b.total, 1, 'the cannon is in no total');
  h.runUntil(() => !h.enemy('enemy_walk').alive, 10);
  assert.equal(u.hp, 60000, 'taunt −1: the wave\'s enemy is taken first');
  h.run(0.5);
  assert.ok(h.b.finished && u.alive, 'all enemies down ends the battle with the cannon standing (Battle._checkEnd mem.noHold)');
  assert.equal(h.b.reason, 'cleared');
  assert.deepEqual([h.b.result().killed, h.b.result().total], [1, 1], 'the cannon is no kill and no total');
});

test('规程 盐坨子炮 unit breaks as cnnon_t[death]: at 1 HP with nobody aboard it breaks at once, nobody\'s kill; with a passenger it turns untargetable, fires once more and breaks as that shell lands and drops the passenger', () => {
  const id = 'act3autochess_m10';
  // nobody aboard (the enemy weighs 4): the blow that would break it leaves it dead by its own buff
  const heavy = { enemy_heavy: enemyRec({ key: 'enemy_heavy', hp: 1e9, speed: 1, mass: 4 }) };
  const h = makeBattle({ stageId: id, defs: { ...stageDefs(id), chess: { t_hit: hitterRec('t_hit', 33000) }, enemies: heavy },
    units: [{ chessId: 't_hit', row: 11, col: 6 }],
    enemies: [{ key: 'enemy_heavy', pos: [9, 2], route: standStill([9, 2]) }], autoFinish: false, timeLimit: 60 });
  const kills = [];
  h.b.on('kill', (c) => kills.push([c.victim.defId, c.killer ? c.killer.defId : null]));
  h.step(1);
  const u = cannonUnit(h);
  h.runUntil(() => !u.alive, 10);
  assert.ok(!u.alive, 'two blows of 30000 break it');
  assert.deepEqual(kills, [['trap_196_cnnon', null]], 'its own buff kills it (InstantKill of the buff owner): no operator\'s kill');
  const fired = [];
  const fx = h.b.fx.bind(h.b);
  h.b.fx = (kind, p) => { if (kind === 'cannon' && p.fire && p.x === 6 && p.y === 13) fired.push(h.b.time); return fx(kind, p); };
  h.run(20);
  assert.equal(fired.length, 0, 'a broken cannon fires no more');

  // a passenger aboard: untargetable at 1 HP, one more shot at once, broken as it lands
  const light = { enemy_walk: enemyRec({ key: 'enemy_walk', hp: 1e9, speed: 1, mass: 1, taunt: -2 }) };
  const h2 = makeBattle({ stageId: id, defs: { ...stageDefs(id), chess: { t_hit: hitterRec('t_hit', 33000) }, enemies: light },
    units: [{ chessId: 't_hit', row: 11, col: 6 }],
    enemies: [{ key: 'enemy_walk', pos: [12.6, 6], route: standStill([12.6, 6]) }], autoFinish: false, timeLimit: 60 });
  const sig = [];
  const fx2 = h2.b.fx.bind(h2.b);
  h2.b.fx = (kind, p) => { if (kind === 'cannon' && p.x === 6 && p.y === 13) sig.push({ ...p, at: h2.b.time }); return fx2(kind, p); };
  h2.step(1);
  const u2 = cannonUnit(h2), w = h2.enemy('enemy_walk');
  assert.ok(w.hidden, 'aboard');
  h2.runUntil(() => u2.hp <= 1, 10);
  assert.ok(u2.alive && u2.hp === 1 && u2.s.flags.untargetable, 'UNDEADABLE: 1 HP, cnnon_t[target_free]');
  const fire = sig.find((s) => s.fire);
  assert.ok(fire && fire.pax === w.id && h2.b.time < 10, `the last shot leaves at once, long before 18 s, with the passenger: ${JSON.stringify(fire)}`);
  h2.run(0.5);
  assert.ok(u2.alive && w.hidden, 'the shell flies 0.8 s');
  h2.run(0.5);
  assert.ok(!u2.alive && !w.hidden && w.alive, 'landed: the passenger is dropped and the cannon breaks');
  assert.ok(sig.some((s) => s.dead), 'the renderer\'s `dead` signal');
});

test('规程 盐坨子炮 shell is a projectile 逻各斯 S3 holds and wipes: wiped, it does not land and the passenger aboard dies by itself; a cannon marked for its end breaks on the wipe; the shells of a broken cannon stop', () => {
  // docs/rules/sim.md 대포 「염괴포」 「포탄이 지워질 때」: the shell's ON_PROJECTILE_ELIMINATE actions (KillLastPassenger, then
  // the kill mark). The cause it guards: a shell flown by a timer is no projectile, and 逻各斯 S3 cannot wipe it.
  const id = 'act3autochess_m10';
  const shot = JSON.parse(readFileSync(new URL('../tools/assets/local-enemy-bindings.json', import.meta.url), 'utf8')).$projectiles.projectile_trap_cnnon_small_death;
  assert.ok(shot && shot.speed === 5 && shot.elim !== 0 && shot.adjust !== 0, `the extracted shell flies at 5 and may be wiped and slowed (devices.js CANNON_SHOT_SPEED): ${JSON.stringify(shot)}`);
  const defs = { ...stageDefs(id), enemies: {
    enemy_walk: enemyRec({ key: 'enemy_walk', hp: 1e9, speed: 1, mass: 1, taunt: -2 }),
    enemy_far: enemyRec({ key: 'enemy_far', hp: 1e9, speed: 1, mass: 4 }) } };
  const logos = { uid: 1, diy: { slot: 'chess_char_6_diy1_a', charId: 'char_4133_logos', skillIndex: 2 }, elite: true, row: 11, col: 4 };
  const mine = (p) => p.x === 6 && p.y === 13;

  // 逻各斯 S3 (30 s) over the shell's lane: a shell flies his three tiles at 5 % in 12 s, so the first one (18 s) gets
  // through and the second (36 s, with the passenger that boards at 32 s) is still held as the skill ends — wiped
  const h = makeBattle({ stageId: id, defs, units: [logos], flags: { dpPerSec: 0 }, captureNoisy: true,
    enemies: [{ key: 'enemy_walk', time: 32, pos: [12.6, 6], route: standStill([12.6, 6]) }, { key: 'enemy_far', pos: [11, 6], route: standStill([11, 6]) }],
    autoFinish: false, timeLimit: 120 });
  const kills = [], sig = [], blasts = [], slow = [];
  h.b.on('kill', (c) => kills.push([c.victim.defId, c.killer ? c.killer.defId : null]));
  const fx = h.b.fx.bind(h.b);
  h.b.fx = (kind, p) => {
    if (kind === 'cannon' && mine(p)) sig.push({ ...p, at: h.b.time });
    if (kind === 'explode' && p.kind === 'cnnonShell' && p.x === 6) blasts.push(h.b.time);
    if (kind === 'shotSlow') slow.push({ ...p });
    return fx(kind, p);
  };
  h.step(1);
  const u = h.unit(1), k = cannonUnit(h);
  h.run(10);
  u.skill.gainSp(999);
  assert.ok(u.skill.activate('test'), '延异视阈 cast');
  h.runUntil(() => sig.some((x) => x.fire), 10);
  h.step(2);
  const first = h.b.projectiles.list.find((p) => p.source === k);
  assert.ok(first && !first.noWipe && !first.fixed, 'the shell is a projectile of the battle, one that may be wiped and slowed');
  h.run(3);
  assert.ok(!first.done && Math.abs(first.moveScale - 0.05) < 1e-9 && blasts.length === 0, `held on his range at 5 % (its 0.8 s of flight long over): ${first.moveScale}`);
  assert.ok(slow.some((x) => x.from === k.id && x.rate < 1), 'the view is told the held shell by the cannon\'s id');
  h.runUntil(() => sig.filter((x) => x.fire).length === 2, 20);
  assert.ok(first.done && blasts.length === 1, 'the first shell left his range and landed');
  const w = h.enemy('enemy_walk'), fire = sig.filter((x) => x.fire)[1];
  assert.ok(w.hidden, 'aboard');
  assert.ok(fire.id === k.id && fire.pax === w.id, `the shot's signal names the cannon's unit (a 'shotSlow' finds its trail by it) and its passenger: ${JSON.stringify(fire)}`);
  h.step(2);
  const shell = h.b.projectiles.list.find((p) => p.source === k);
  assert.ok(shell && shell !== first, 'the second shell');
  slow.length = 0;
  h.runUntil(() => !u.skill.active, 10);
  h.step();
  assert.ok(shell.done && blasts.length === 1, 'wiped as the skill ends: it never lands');
  assert.ok(slow.some((x) => x.from === k.id && x.clear), 'the view is told the wipe');
  assert.ok(!w.alive, 'ON_PROJECTILE_ELIMINATE: the passenger aboard dies (KillLastPassenger)');
  assert.deepEqual(kills.filter((x) => x[0] === 'enemy_walk'), [['enemy_walk', null]], 'by itself: nobody\'s kill');
  assert.ok(k.alive && sig.some((x) => x.carry === 0 && x.pax === w.id), 'the cannon stands (no kill mark) and its passenger sign goes');
  h.run(3);
  assert.equal(blasts.length, 1, 'nothing lands afterwards');

  // a cannon marked for its end (1 HP with a passenger aboard): its last shell wiped kills the passenger and breaks it
  const h2 = makeBattle({ stageId: id, defs: { ...defs, chess: { t_hit: hitterRec('t_hit', 33000) } },
    units: [{ chessId: 't_hit', row: 11, col: 6 }],
    enemies: [{ key: 'enemy_walk', pos: [12.6, 6], route: standStill([12.6, 6]) }], autoFinish: false, timeLimit: 60 });
  const blasts2 = [];
  const fx2 = h2.b.fx.bind(h2.b);
  h2.b.fx = (kind, p) => { if (kind === 'explode' && p.kind === 'cnnonShell' && p.x === 6) blasts2.push(h2.b.time); return fx2(kind, p); };
  h2.step(1);
  const k2 = cannonUnit(h2), w2 = h2.enemy('enemy_walk');
  h2.runUntil(() => k2.hp <= 1, 10);
  h2.step(2);
  const last = h2.b.projectiles.list.find((p) => p.source === k2);
  assert.ok(last && k2.alive && w2.hidden, 'its last shell is in the air');
  h2.b.projectiles.wipe(last);
  assert.ok(!w2.alive && !k2.alive, 'wiped: the passenger dies and the marked cannon breaks');
  h2.run(2);
  assert.equal(blasts2.length, 0, 'nothing lands');

  // a cannon that breaks with a shell in the air: the shell stops there — no landing, no hit
  const h3 = makeBattle({ stageId: id, defs: { ...defs, chess: { t_guard: guardRec() } },
    units: [{ chessId: 't_guard', row: 11, col: 2 }],
    enemies: [{ key: 'enemy_far', pos: [9, 2], route: standStill([9, 2]) }], autoFinish: false, timeLimit: 60 });
  const blasts3 = [];
  const fx3 = h3.b.fx.bind(h3.b);
  let fired3 = false;
  h3.b.fx = (kind, p) => {
    if (kind === 'explode' && p.kind === 'cnnonShell' && p.x === 6) blasts3.push(h3.b.time);
    if (kind === 'cannon' && mine(p) && p.fire) fired3 = true;
    return fx3(kind, p);
  };
  h3.step(1);
  const k3 = cannonUnit(h3);
  h3.runUntil(() => fired3, 20);
  h3.step(2);
  const flying = h3.b.projectiles.list.find((p) => p.source === k3);
  assert.ok(flying && !flying.done, 'a shell in the air');
  h3.b.dealDamage(null, k3, { amount: 1e9, type: 'true', sourceless: true });
  assert.ok(!k3.alive, 'broken (nobody aboard)');
  h3.run(2);
  assert.ok(flying.done && blasts3.length === 0, 'stopped with its cannon: it neither lands nor hits (a stopped shell is not a wiped one)');
});

test('规程 盐坨子炮 Eat: the highest 仇恨 in the circle first (taunt before nearness), an enemy whose 0.1 collider touches radius 1; 寻险水手 dropped by a shell runs × 2 for 1 s', () => {
  const id = 'act3autochess_m10';
  const enemies = {
    enemy_near: enemyRec({ key: 'enemy_near', hp: 1e7, speed: 1, mass: 1 }),
    enemy_taunt: enemyRec({ key: 'enemy_taunt', hp: 1e7, speed: 1, mass: 1, taunt: 1 }),
  };
  // (13,6) the cannon: enemy_near 0.4 below it, enemy_taunt 1.03 away (in by its collider only)
  const h = makeBattle({ stageId: id, defs: { ...stageDefs(id), enemies },
    enemies: [{ key: 'enemy_near', pos: [12.6, 6], route: standStill([12.6, 6]) }, { key: 'enemy_taunt', pos: [12.5, 6.9], route: standStill([12.5, 6.9]) }],
    autoFinish: false, timeLimit: 60 });
  h.step(1);
  assert.ok(h.enemy('enemy_taunt').hidden && !h.enemy('enemy_near').hidden, 'taunt 1 boards before the nearer taunt 0 (Enemy.get_hatred)');

  const sailor = ACT3.enemies.enemy_10043_sailor;
  assert.equal(sailor.talents.bb['MoveSpeedUp.move_speed'], 2);
  const h2 = makeBattle({ stageId: id, defs: { ...stageDefs(id), enemies: { enemy_10043_sailor: sailor } },
    enemies: [{ key: 'enemy_10043_sailor', pos: [11.95, 6], route: standStill([11.95, 6]) }], autoFinish: false, timeLimit: 60 });
  h2.step(1);
  const s = h2.enemy('enemy_10043_sailor');
  assert.ok(s.hidden, '1.05 from the cannon: its collider (0.1) touches the circle of 1');
  const base = s.s.moveSpeed;
  h2.runUntil(() => !s.hidden, 20);
  assert.ok(Math.abs(s.s.moveSpeed - base * 2) < 1e-9, `× 2 as it lands: ${s.s.moveSpeed} vs ${base}`);
  h2.run(1.1);
  assert.ok(Math.abs(s.s.moveSpeed - base) < 1e-9, 'back after 1 s');
});

