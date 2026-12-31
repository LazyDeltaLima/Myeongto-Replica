// Adversarial cross-check of grid.js against an independent port of the official client pathing (research 08 §3.1,
// `Torappu.Battle.SPFA`: FIFO SPFA from the destination over the WHOLE level map, UP/RIGHT/DOWN/LEFT, crates cost 1000,
// strict improvement; row-major in-place smoothing by the client's line of sight), run on the raw level files in
// .cache/gamedata (skipped when absent):
//   * the 8 active stages with their match-start devices: the smoothed chain from EVERY walkable tile of the normal,
//     联防 and boss rects to every goal equals the full-map reference one (the sim's rect limit changes nothing);
//   * 400 random crate / block layouts: identical chains to the same algorithm limited to the rect.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, existsSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { Grid } from '../../server/sim/grid.js';
import { getDefaultSource, hasGeneratedData } from '../../server/sim/simdata.js';
import { GEO } from '../../shared/constants.js';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..', '..');
const LEVELS = join(ROOT, '.cache', 'gamedata', 'levels', 'activities');
const STAGES = ['act1autochess_m01', 'act1autochess_m02', 'act1autochess_m03', 'act1autochess_m04', 'act2autochess_m01', 'act2autochess_m02', 'act2autochess_m03', 'act2autochess_m04'];
const file = (sid) => join(LEVELS, sid.slice(0, 13), `level_${sid}.json`);
const SKIP = { skip: (!hasGeneratedData() && 'no generated data') || (!STAGES.every((s) => existsSync(file(s))) && 'no .cache/gamedata levels') };
const FOUR = [[1, 0], [0, 1], [-1, 0], [0, -1]];

/**
 * The official algorithm on a raw level (non-hidden crates cost 1000; platforms / mounds blocked like the sim [ASSUMED]).
 * Returns dest → (start → chain string).
 */
function official(sid, { crates: extraCrates = [], blocks: extraBlocks = [], rect = null } = {}) {
  const lv = JSON.parse(readFileSync(file(sid), 'utf8'));
  const md = lv.mapData;
  const H = md.map.length, W = md.map[0].length;
  const tile = (r, c) => md.tiles[md.map[H - 1 - r][c]];
  const crates = new Set(), blocked = new Set();
  for (const t of lv.predefines?.tokenInsts || []) {
    if (t.hidden) continue;
    const k = `${t.position.row},${t.position.col}`;
    if (t.inst.characterKey === 'trap_1105_accrate') crates.add(k);
    if (t.inst.characterKey === 'trap_1106_achplat' || t.inst.characterKey === 'trap_032_mound') blocked.add(k);
  }
  for (const [r, c] of extraCrates) crates.add(`${r},${c}`);
  for (const [r, c] of extraBlocks) blocked.add(`${r},${c}`);
  const inside = (r, c) => (rect ? r >= rect.r0 && r <= rect.r1 && c >= rect.c0 && c <= rect.c1 : r >= 0 && r < H && c >= 0 && c < W);
  const passable = (r, c) => inside(r, c) && ['ALL', 'WALK_ONLY'].includes(tile(r, c).passableMask) && !blocked.has(`${r},${c}`);
  /**
   * SPFA._RaycastBresenhamLine: along the longer axis (the columns when equal) from its lower end, the i-th tile lies
   * round-half-up(i × dy / dx) across; both tiles beside a diagonal step count, and the whole rectangle when the two ends
   * are at most one row or column apart.
   */
  const footprint = ([r0, c0], [r1, c1]) => {
    const out = [];
    if (Math.abs(r1 - r0) <= 1 || Math.abs(c1 - c0) <= 1) {
      for (let r = Math.min(r0, r1); r <= Math.max(r0, r1); r++) for (let c = Math.min(c0, c1); c <= Math.max(c0, c1); c++) out.push([r, c]);
      return out;
    }
    const steep = Math.abs(r1 - r0) > Math.abs(c1 - c0);
    const [[u0, v0], [u1, v1]] = (steep ? [[r0, c0], [r1, c1]] : [[c0, r0], [c1, r1]]).sort((a, b) => a[0] - b[0]);
    const across = (i) => v0 + Math.sign(v1 - v0) * Math.floor(i * Math.abs(v1 - v0) / (u1 - u0) + 0.5);
    for (let i = 0; i <= u1 - u0; i++) {
      out.push([u0 + i, across(i)]);
      if (i < u1 - u0 && across(i + 1) !== across(i)) out.push([u0 + i, across(i + 1)], [u0 + i + 1, across(i)]);
    }
    return steep ? out : out.map(([u, v]) => [v, u]);
  };
  return (dest) => {
    const D = dest.join();
    const dist = new Map([[D, 0]]);
    const nxt = new Map();
    const q = [dest];
    const inq = new Set([D]);
    while (q.length) {
      const cur = q.shift();
      const ck = cur.join();
      inq.delete(ck);
      for (const [dr, dc] of FOUR) {
        const nb = [cur[0] + dr, cur[1] + dc];
        const nk = nb.join();
        if (!passable(nb[0], nb[1])) continue;
        const nd = dist.get(ck) + (crates.has(nk) ? 1000 : 1);
        if (!dist.has(nk) || nd < dist.get(nk)) {
          dist.set(nk, nd);
          nxt.set(nk, cur);
          if (!inq.has(nk)) { q.push(nb); inq.add(nk); }
        }
      }
    }
    // row-major in-place smoothing
    const sees = (a, b) => footprint(a, b).every((t) => dist.has(t.join()) && !crates.has(t.join()));
    for (let r = 0; r < H; r++) {
      for (let c = 0; c < W; c++) {
        const k = `${r},${c}`;
        if (!nxt.has(k)) continue;
        let b = nxt.get(k);
        while (nxt.has(b.join()) && sees([r, c], nxt.get(b.join()))) b = nxt.get(b.join());
        nxt.set(k, b);
      }
    }
    return (start) => {
      if (!dist.has(start.join())) return null;
      const out = [start];
      for (let k = start.join(); k !== D && out.length < 100; k = out[out.length - 1].join()) out.push(nxt.get(k));
      return out.map((p) => `(${p})`).join(' ');
    };
  };
}

function simGrid(sid, rect, extra = {}) {
  const st = getDefaultSource().getStage(sid);
  const g = new Grid(st, rect);
  for (const d of st.raw.devices) {
    if (!d.active || !d.pos) continue;
    if (d.role === 'crate') g.setObstacle(d.pos[0], d.pos[1], true, 'crate');
    if (d.role === 'platform' || d.role === 'mound') g.setObstacle(d.pos[0], d.pos[1], true);
  }
  for (const [r, c] of extra.crates || []) g.setObstacle(r, c, true, 'crate');
  for (const [r, c] of extra.blocks || []) g.setObstacle(r, c, true);
  return g;
}

function compare(sid, rect, dests, extra = {}, officialRect = null) {
  const off = official(sid, { ...extra, rect: officialRect });
  const g = simGrid(sid, rect, extra);
  let n = 0;
  for (const dest of dests) {
    const chainOf = off(dest);
    for (let r = rect.r0; r <= rect.r1; r++) {
      for (let c = rect.c0; c <= rect.c1; c++) {
        if (!g.walkable(r, c)) continue;
        const wp = g.waypoints(r, c, dest[0], dest[1]);
        assert.equal(wp ? wp.map((p) => `(${p})`).join(' ') : null, chainOf([r, c]), `${sid} (${r},${c}) → (${dest}) ${JSON.stringify(extra)}`);
        n++;
      }
    }
  }
  return n;
}

test('every walkable tile of the normal / 联防 / boss fields of the 8 stages follows the full-map reference chain', SKIP, () => {
  let n = 0;
  for (const sid of STAGES) {
    n += compare(sid, GEO.NORMAL_RECT, [[9, 2]]);
    n += compare(sid, GEO.UNITE_RECT, [[9, 2]]);
    n += compare(sid, GEO.BOSS_RECT, [[1, 3], [1, 17], [2, 2], [2, 18]]);
  }
  assert.ok(n > 1500, `${n} chains`);
});

test('random crate / block layouts: identical flow fields and smoothing to the reference algorithm (same rect)', SKIP, () => {
  let seed = 7;
  const rnd = () => ((seed = (Math.imul(seed, 1103515245) + 12345) >>> 0) / 4294967296);
  let n = 0;
  for (let t = 0; t < 400; t++) {
    const sid = STAGES[t % STAGES.length];
    const crates = [], blocks = [];
    for (let i = 0; i < 6; i++) crates.push([9 + Math.floor(rnd() * 4), Math.floor(rnd() * 11)]);
    for (let i = 0; i < 2; i++) blocks.push([9 + Math.floor(rnd() * 4), 3 + Math.floor(rnd() * 7)]);
    n += compare(sid, GEO.NORMAL_RECT, [[9, 2]], { crates, blocks }, GEO.NORMAL_RECT);
  }
  assert.ok(n > 5000, `${n} chains`);
});
