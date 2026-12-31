// Official route shapes on the real stages (grid.js: the client's flow field and nothing else; its port is checked tile by
// tile in pathing-crosscheck.test.js): the lanes players reported, walked in real battles.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Grid } from '../../server/sim/grid.js';
import { getDefaultSource, hasGeneratedData } from '../../server/sim/simdata.js';
import { GEO } from '../../shared/constants.js';
import { makeBattle, chessRec, enemyRec } from '../helpers/battleHarness.js';

const REAL = { skip: !hasGeneratedData() && 'no generated data' };
const M04 = 'act1autochess_m04';

/** Grid of a real stage with its match-start devices. */
function stageGrid(id, rect) {
  const st = getDefaultSource().getStage(id);
  if (!st) return null;
  const g = new Grid(st, rect);
  for (const d of st.raw.devices) {
    if (!d.active || !d.pos) continue;
    if (d.role === 'crate') g.setObstacle(d.pos[0], d.pos[1], true, 'crate');
    if (d.role === 'platform' || d.role === 'mound') g.setObstacle(d.pos[0], d.pos[1], true);
  }
  return g;
}
const str = (wp) => (wp ? wp.map((p) => p.join(',')).join(' ') : 'null');

test('D5 战场#04 活性源石: the lower-gate route crosses diagonally from row 9 into row 10 (normal and 联防 fields)', REAL, () => {
  const official = [[9, 10], [9, 9], [10, 8], [10, 4], [9, 4], [9, 2]];
  assert.deepEqual(stageGrid(M04, GEO.NORMAL_RECT).waypoints(9, 10, 9, 2), official, 'normal field');
  assert.deepEqual(stageGrid(M04, GEO.UNITE_RECT).waypoints(9, 10, 9, 2), official, '联防 field, own lower gate');
});

test('战场#01: the lower-gate enemies walk up the floor beside the col-8 road, which no operator can stand on', REAL, () => {
  const g = stageGrid('act1autochess_m01', GEO.NORMAL_RECT);
  assert.equal(str(g.waypoints(9, 10, 9, 2)), '9,10 9,9 12,8 12,4 9,4 9,2');
  assert.ok(!g.blockable(10, 9) && !g.blockable(11, 9));
  const h = makeBattle({ stageId: 'act1autochess_m01', defs: { enemies: { enemy_walker: enemyRec({ key: 'enemy_walker', hp: 1e6, speed: 1 }) } },
    enemies: [{ key: 'enemy_walker', route: { motion: 'WALK', start: [9, 10], end: [9, 2], checkpoints: [] } }], content: 'none', autoFinish: false, timeLimit: 120 });
  const tiles = new Set();
  h.b.on('tick', () => { for (const e of h.b.enemies) tiles.add(`${Math.round(e.y)},${Math.round(e.x)}`); });
  h.runUntil(() => h.b.enemies.length === 0 && h.b.time > 1, 120);
  assert.equal(h.result().perPlayer.p1.leaked.length, 1);
  assert.ok(tiles.has('10,9') && !tiles.has('9,8'), [...tiles].join(' '));
});

test('D5 real battle (act1 m04, round-1 template act1autochess_01): the 源石虫 leave the gate diagonally, never along row 9 to col 8', REAL, () => {
  const h = makeBattle({ stageId: M04, waveTemplate: 'act1autochess_01', units: [], autoFinish: false });
  let id = null, defId = null;
  const tiles = [];
  let atCol9 = null;
  h.b.on('tick', () => {
    const e = h.b.enemies.find((u) => (id == null ? u.motion === 'WALK' : u.id === id));
    if (!e) return;
    id = e.id;
    defId = e.defId;
    const k = `${Math.round(e.y)},${Math.round(e.x)}`;
    if (tiles[tiles.length - 1] !== k) tiles.push(k);
    if (atCol9 == null && e.x <= 9) atCol9 = e.y;
  });
  h.run(30);
  assert.equal(defId, 'enemy_1007_slime', 'the round-1 源石虫 of the lower gate');
  // each tick it heads for next[its tile] (ai.js walkRoute): (9,9) from the gate, (10,8) from (9,9), (10,4) once on row 10
  assert.deepEqual(tiles.slice(0, 5), ['9,10', '9,9', '10,9', '10,8', '10,7'], `tiles: ${tiles.join(' ')}`);
  assert.ok(!tiles.includes('9,8'), `never on (9,8): ${tiles.join(' ')}`);
  // it turned to (10,8) as it entered (9,9): by steering, at the col-9 centre line it is already a third of a row up
  assert.ok(Math.abs(atCol9 - 9.31) < 0.03, `row ${atCol9} at col 9 (straight along row 9 would be 9.00)`);
});

// GitHub #375 (FrogThai: 「水图boss会从下面这条路往蓝门走，实际应该从上路走」): on 战场#08(下半) 涨潮控制 the patrolling leaders
// (铳 — level_act1autochess_h07_02 route 6 —, 卢西恩 — act2autochess_h07_05 route 8: PATROL_MOVE (3,9) → (2,3) → (5,9))
// took the lower road (3,9) → (2,3) through the two 深水区 tiles (3,6) / (4,6) — one floor tile fewer than the official
// upper road along row 5, which crosses one water tile.
test('#375 战场#08(下半): the (3,9) → (2,3) patrol leg stays on the official upper road', REAL, () => {
  const sid = 'act2autochess_m04';
  const g = stageGrid(sid, GEO.BOSS_RECT);
  for (const [s, e, wp] of [
    [[3, 9], [2, 3], '3,9 5,9 5,4 2,4 2,3'],
    [[3, 11], [2, 17], '3,11 5,11 5,16 2,16 2,17'],
    [[3, 10], [2, 3], '3,10 5,9 5,4 2,4 2,3'],
    [[4, 10], [3, 9], '4,10 3,9'],
  ]) {
    assert.equal(str(g.waypoints(s[0], s[1], e[0], e[1])), wp, `(${s}) → (${e})`);
  }
});

test('#375 real battle (act2 m04, 铳 on act1autochess_h07_02): the patrol walks row 5 to (2,3) and steps on one 深水区 only', REAL, () => {
  const h = makeBattle({ kind: 'boss', stageId: 'act2autochess_m04', waveTemplate: 'act1autochess_h07_02', units: [], autoFinish: false, timeLimit: 120,
    sharedBoss: { hp: 1e12, maxHp: 1e12, damage(pid, n) { this.hp -= n; } } });
  const rows = getDefaultSource().getStage('act2autochess_m04').raw.rows;
  const tiles = [];
  h.b.on('tick', () => {
    const e = h.b.enemies.find((u) => u.alive && u.defId === 'enemy_9017_achunt');
    if (!e) return;
    const k = `${Math.round(e.y)},${Math.round(e.x)}`;
    if (tiles[tiles.length - 1] !== k) tiles.push(k);
  });
  assert.ok(h.runUntil(() => tiles.includes('2,4'), 60), `reaches (2,4): ${tiles.join(' ')}`);
  const upTo = tiles.slice(0, tiles.indexOf('2,4') + 1);
  assert.deepEqual(upTo.slice(0, 4), ['4,10', '3,9', '4,9', '5,9'], `up to row 5 first: ${upTo.join(' ')}`);
  const water = upTo.filter((k) => { const [r, c] = k.split(',').map(Number); return rows[r][c] === 'd'; });
  assert.deepEqual(water, ['5,6'], `深水区 stepped on: ${water.join(' ')} (route ${upTo.join(' ')})`);
});

test('D5: an operator on (9,9), (9,8) or (10,8) blocks the lower-gate enemy on the official diagonal', REAL, () => {
  const guard = chessRec({ id: 't_guard', profession: 'WARRIOR', stats: { atk: 0, blockCnt: 3, maxHp: 1e6 }, skill: null });
  const walker = enemyRec({ key: 'enemy_walker', hp: 1e6, speed: 1 });
  const route = { motion: 'WALK', start: [9, 10], end: [9, 2], checkpoints: [] };
  for (const [r, c] of [[9, 9], [9, 8], [10, 8]]) {
    const h = makeBattle({ stageId: M04, defs: { chess: { t_guard: guard }, enemies: { enemy_walker: walker } },
      units: [{ chessId: 't_guard', row: r, col: c }], enemies: [{ key: 'enemy_walker', route }], content: 'none', autoFinish: false, timeLimit: 60 });
    const u = h.unit('t_guard');
    assert.ok(h.runUntil(() => h.enemies()[0]?.blockedBy === u, 30), `blocked by the operator on (${r},${c})`);
  }
});

test('战场#02 Final Assault: the (2,10) exit routes run through the middle floor and mirror each other', REAL, () => {
  const g = stageGrid('act1autochess_m02', GEO.BOSS_RECT);
  const mirror = (wp) => wp.map(([r, c]) => [r, 20 - c]);
  assert.equal(str(g.waypoints(2, 10, 1, 3)), '2,10 4,9 4,6 2,6 2,3 1,3');
  assert.deepEqual(g.waypoints(2, 10, 1, 17), mirror(g.waypoints(2, 10, 1, 3)));
  assert.deepEqual(g.waypoints(2, 10, 2, 18), mirror(g.waypoints(2, 10, 2, 2)));
});
