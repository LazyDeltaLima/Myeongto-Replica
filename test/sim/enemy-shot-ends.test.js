// test/sim/enemy-shot-ends.test.js — an enemy's normal-attack shot flies from its model point at the strike of the ability it
// swings to the target's hit point (docs/rules/sim.md 「투사체의 출발·도착 점」 적이 쏘는 탄): data/enemies.json `attackAnim…from`
// (tools/build-data.mjs enemyShotFroms, posed by tools/assets/mount-poses.mjs), a DuoRangedAttack's second shot from its
// `duo.from` (DuoRangedAttack.CreateProjectile: the odd-numbered cast from `_duoMountPointType`). The sim's projectile `ends`
// (server/sim/ai.js enemyShotEnds) and the view's flight (render/fx/projectiles.js enemyFlightOf) read the same record.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { makeBattle, chessRec } from '../helpers/battleHarness.js';
import * as enemiesMod from '../../server/sim/content/enemies.js';
import * as bossesMod from '../../server/sim/content/bosses.js';
import { enemyMode } from '../../server/sim/ai.js';
import { MODEL_PLANE_COS } from '../../shared/shotFlight.js';
import { enemyFlightOf } from '../../public/js/render/fx/projectiles.js';

const read = (p) => JSON.parse(fs.readFileSync(new URL(p, import.meta.url), 'utf8'));
const ENEMIES = read('../../data/enemies.json');
const RULE = 'docs/rules/sim.md 「투사체의 출발·도착 점」';

const WALL = chessRec({ id: 't_wall', profession: 'TANK', stats: { atk: 0, maxHp: 1e9, def: 0, res: 0, blockCnt: 9 }, rangeGrid: [[0, 0]], skill: null });

/** The projectiles enemy `id` (in prefab mode `mode`) fires at the wall(s) `cols` on row 9, itself at (9, 6): their specs. */
function shots(id, cols, mode = null) {
  const h = makeBattle({
    content: 'generic', extraContent: [enemiesMod, bossesMod], seed: 7, autoFinish: false, timeLimit: 600,
    defs: { chess: { t_wall: WALL } }, kits: { t_wall: () => ({ trait: { noAttack: true } }) },
    units: cols.map((col) => ({ chessId: 't_wall', row: 9, col })),
  });
  h.step();
  const e = h.spawn(id, { pos: [9, 6], routeIndex: 0, mods: { speedMul: 0 } });
  for (const a of e.mem.ab?.list ?? []) if ('left' in a) a.cond = () => false;   // (its normal attack only)
  if (mode != null) enemyMode(h.b, e, mode);
  const out = [];
  const add = h.b.addProjectile.bind(h.b);
  h.b.addProjectile = (p) => { if (p.source === e) out.push(p); return add(p); };
  h.runUntil(() => e.stats.attacks >= 1, 30);
  return { e, out };
}

test('an enemy shot leaves its muzzle at the strike, turned toward its target, for the target\'s hit point', () => {
  const id = 'enemy_1019_jshoot';   // 弩手 (enemy): projectile_crossbow_big TRACE 10 from its MUZZLE
  const from = ENEMIES[id].attackAnim.from?.F, o = ENEMIES[id].attackAnim.from?.o ?? [0, 0];
  assert.ok(Array.isArray(from), `${id}: data/enemies.json attackAnim.from (tools/build-data.mjs enemyShotFroms; ${RULE})`);
  const { out } = shots(id, [4]);
  assert.equal(out.length, 1, 'one shot');
  // the wall stands left of it: the model turns left, its muzzle mirrored — on the model's plane, not its frame's place
  // `o` (its Graphic 0.2 rows toward the camera: tools/build-data.mjs modelPoint); the wall record has no hit point (its root)
  assert.ok(o[1] < -0.1, `${id}: its muzzle's frame place ${JSON.stringify(o)} (${RULE})`);
  const want = [-from[0] + o[0], from[1] * MODEL_PLANE_COS + o[1]];
  assert.ok(out[0].ends && Math.abs(out[0].ends.from[0] - want[0]) < 1e-9 && Math.abs(out[0].ends.from[1] - want[1]) < 1e-9,
    `${id}: the shot leaves its muzzle ${JSON.stringify(want)}, got ${JSON.stringify(out[0].ends)} (ai.js enemyShotEnds; ${RULE})`);
  assert.deepEqual(out[0].ends.to, [0, 0]);
  // the view's flight time reads the same record (render/fxgame.js etrailShot)
  const view = enemyFlightOf({ lookupDef: () => null }, ENEMIES[id], { x: 6, y: 9 }, { x: 4, y: 9, info: { side: 'ally' } }, null, false, false);
  assert.ok(Math.abs(view - Math.hypot(2 - from[0] + o[0], from[1] * MODEL_PLANE_COS + o[1])) < 1e-9, `the view flies muzzle → root too: ${view}`);
});

test('a DuoRangedAttack\'s second shot leaves its `_duoMountPointType` point (自在 Reborn: SPECIAL_0)', () => {
  const id = 'enemy_1517_xi';   // “自在” (enemy) second form: DuoRangedAttack, `last` — one target takes both shots
  const rec = ENEMIES[id].attackAnim.modes?.Reborn;
  assert.ok(rec?.from && rec.duo?.from && rec.duo.mount === 'SPECIAL_0', `${id} Reborn: attackAnim.modes.Reborn from / duo.from / duo.mount (attack_timing.py duo_fields; ${RULE})`);
  const { out } = shots(id, [4], 'Reborn');
  assert.equal(out.length, 2, 'one target: two shots in the spell');
  const at = (p) => [-p.F[0] + (p.o?.[0] ?? 0), p.F[1] * MODEL_PLANE_COS + (p.o?.[1] ?? 0)];
  for (const [i, p] of [[0, rec.from], [1, rec.duo.from]]) {
    const want = at(p);
    assert.ok(Math.abs(out[i].ends.from[0] - want[0]) < 1e-9 && Math.abs(out[i].ends.from[1] - want[1]) < 1e-9,
      `shot ${i + 1} leaves ${JSON.stringify(want)}, got ${JSON.stringify(out[i].ends?.from)} (DuoRangedAttack.CreateProjectile; ${RULE})`);
  }
});
