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
import { enemyMode, modelLr } from '../../server/sim/ai.js';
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

/**
 * Enemy `id` at (9, 6) with the wall(s) `cols` on row 9, its skills free to cast: the projectiles it fires and the fx
 * 'enemyShot' it sends, until `done(out)` or 60 s.
 */
function skillShots(id, cols, done) {
  const h = makeBattle({
    content: 'generic', extraContent: [enemiesMod, bossesMod], seed: 7, autoFinish: false, timeLimit: 600,
    defs: { chess: { t_wall: WALL } }, kits: { t_wall: () => ({ trait: { noAttack: true } }) },
    units: cols.map((col) => ({ chessId: 't_wall', row: 9, col })),
  });
  h.step();
  const e = h.spawn(id, { pos: [9, 6], routeIndex: 0, mods: { speedMul: 0 } });
  const out = [], fx = [];
  const add = h.b.addProjectile.bind(h.b);
  h.b.addProjectile = (p) => { if (p.source === e) out.push(p); return add(p); };
  const fx0 = h.b.fx.bind(h.b);
  h.b.fx = (kind, o) => { if (kind === 'enemyShot' && o?.id === e.id) fx.push(o); return fx0(kind, o); };
  h.runUntil(() => done(out, fx), 60);
  return { e, out, fx };
}

/** A skill's `proj.from` on the board for a shot turned right (toward a wall at a higher column). */
const rightOf = (p) => [p.F[0] + (p.o?.[0] ?? 0), p.F[1] * MODEL_PLANE_COS + (p.o?.[1] ?? 0)];
/** A model point `p` on the board on side `lr` (±1) of the model (its frame's place `o` does not mirror). */
const sideOf = (p, lr) => [lr * p.F[0] + (p.o?.[0] ?? 0), p.F[1] * MODEL_PLANE_COS + (p.o?.[1] ?? 0)];
const near = (a, b) => Math.abs(a[0] - b[0]) < 1e-9 && Math.abs(a[1] - b[1]) < 1e-9;
const skillFrom = (id, name) => ENEMIES[id].skills.find((s) => s.prefabKey === name)?.proj?.from;

test('an enemy skill shot through the kits\' shoot leaves its muzzle at the strike of the skill\'s clip (无胄盟清扫小队 PowerAttack)', () => {
  const id = 'enemy_1183_mlasrt', from = skillFrom(id, 'PowerAttack');
  assert.ok(from?.F, `${id}: skills PowerAttack proj.from (tools/build-data.mjs enemySkillShotFroms: Skill clip at 1.5 s; ${RULE})`);
  const { out, fx } = skillShots(id, [8], (_o, f) => f.some((x) => x.key === 'projectile_enemy_mlasrt_s'));
  const i = fx.findIndex((x) => x.key === 'projectile_enemy_mlasrt_s');
  assert.ok(i >= 0, 'its PowerAttack fired');
  const p = out.find((x) => x.ends && near(x.ends.from, rightOf(from)));
  assert.ok(p, `the skill's shot leaves its muzzle ${JSON.stringify(rightOf(from))}: ${JSON.stringify(out.map((x) => x.ends))} (helpers.js shoot → ai.js enemyEnds; ${RULE})`);
  // the fx `t` the view flies it over (render/fxgame.js eshotFx) is the same muzzle → hit point distance over its speed
  const d = Math.hypot(2 - p.ends.from[0], -p.ends.from[1]);
  assert.ok(Math.abs(fx[i].t - Math.round((d / 10) * 1000) / 1000) < 1e-9, `fx 'enemyShot' t ${fx[i].t} = ${d} / 10`);
});

test('the shots that leave through their own projectile — 迷路的巨像 StunAttack, 暴鸰 boomb — leave their muzzle too', () => {
  for (const [id, name, cols, col] of [['enemy_2003_rockman', 'StunAttack', [8], 8], ['enemy_1040_bombd', 'boomb', [7], 7]]) {
    const from = skillFrom(id, name);
    assert.ok(from?.F, `${id}: skills ${name} proj.from (tools/build-data.mjs enemySkillShotFroms; ${RULE})`);
    const { out } = skillShots(id, cols, (o) => o.length > 0);
    assert.ok(out.length >= 1 && out[0].ends, `${id}: its ${name} projectile carries its ends (leaders.js / fly.js → ai.js enemyEnds; ${RULE})`);
    assert.ok(near(out[0].ends.from, rightOf(from)), `${id}: it leaves ${JSON.stringify(rightOf(from))}, got ${JSON.stringify(out[0].ends.from)} toward col ${col}`);
  }
});

test('a kit that fires its normal attack\'s projectile itself leaves the muzzle of the attack it swings (管, 寻路者 HeadShot, “投石机”)', () => {
  // the kits shoot `proj` / `projModes[mode]` (which carry no point) with the point of the attack record they swing —
  // content/enemies/helpers.js shoot `opts.from` ← ai.js enemyAttackFrom (until 2026-12-16 unit to unit)
  const act3 = read('../../data/seasons/act3autochess/enemies.json');
  // (the model side it shoots from is the one it faces at the shot, ai.js modelLr: the engine attack's swing turned 寻路者 and
  // “投石机” toward the wall, 管's own swing too — bosses.js pipeCore, its 'swing' 6th field; until 2026-12-16 it sent none and
  // shot from its first side, the left)
  for (const [id, season, mode, rec, turned] of [
    ['enemy_9021_acduml', null, null, (d) => d.attackAnim.from, true],                         // 假想敌：管 (bosses.js pipeCore)
    ['enemy_1213_mtrsnp', 'act3autochess', 'HeadShot', (d) => d.attackAnim.modes.HeadShot.from, true],   // 寻路者狙击手 (critic.js pathfinder)
    ['enemy_1388_wingnt', 'act3autochess', null, (d) => d.attackAnim.from, true],             // “投石机” (critic.js kitSnowballer)
  ]) {
    const from = rec(season ? act3[id] : ENEMIES[id]);
    assert.ok(from?.F, `${id}: its attack record's from (tools/build-data.mjs enemyShotFroms; ${RULE})`);
    const h = makeBattle({
      content: 'generic', extraContent: [enemiesMod, bossesMod], seed: 7, autoFinish: false, timeLimit: 600, ...(season ? { season } : {}),
      defs: { chess: { t_wall: WALL } }, kits: { t_wall: () => ({ trait: { noAttack: true } }) },
      units: [{ chessId: 't_wall', row: 9, col: 8 }],
    });
    h.step();
    const e = h.spawn(id, { pos: [9, 6], routeIndex: 0, mods: { speedMul: 0 } });
    for (const a of e.mem.ab?.list ?? []) if ('left' in a) a.cond = () => false;   // (its normal attack only)
    const out = [];
    const add = h.b.addProjectile.bind(h.b);
    h.b.addProjectile = (p) => { if (p.source === e) { out.push({ p, mode: e.mode, lr: modelLr(e) }); } return add(p); };
    h.runUntil(() => out.length > 0, 30);
    assert.ok(out.length > 0, `${id}: it shot`);
    assert.equal(out[0].mode ?? null, mode, `${id}: shot in mode ${mode}`);
    if (turned) assert.equal(out[0].lr, 1, `${id}: its swing turned it toward the wall (ai.js turnByEvent)`);
    const want = sideOf(from, out[0].lr);
    assert.ok(out[0].p.ends && near(out[0].p.ends.from, want),
      `${id}: its shot leaves ${JSON.stringify(want)}, got ${JSON.stringify(out[0].p.ends)} (helpers.js shoot opts.from ← ai.js enemyAttackFrom; ${RULE})`);
  }
});

test('a talent\'s shot leaves the muzzle its buff template names (假想敌：蚀裂\'s 毒雾, 假想敌：镜波\'s throw)', () => {
  // data/enemies.json `talentProj[name].from` (tools/build-data.mjs enemyTalentShotFroms: the template's EmitProjectile
  // `_mountPoint`, tools/local-extract/enemy_projectiles.py talent_emits) — content/enemies/dot.js and reflection.js fly it
  // from there through helpers.js shoot (until 2026-12-16 unit to unit)
  const act3 = read('../../data/seasons/act3autochess/enemies.json');
  for (const [id, season, talent, other] of [
    ['enemy_9006_actoxi', null, '1', null],                         // 假想敌：蚀裂 → its killer
    ['enemy_9031_acrefd', 'act3autochess', 'refracting', 'enemy_9006_actoxi'],   // 假想敌：镜波 → the nearby lowest-RES enemy
  ]) {
    const from = (season ? act3 : ENEMIES)[id].talentProj?.[talent]?.from;
    assert.ok(from?.F, `${id}: its talent shot's from (tools/build-data.mjs enemyTalentShotFroms; ${RULE})`);
    const h = makeBattle({
      content: 'generic', extraContent: [enemiesMod, bossesMod], seed: 7, autoFinish: false, timeLimit: 600, ...(season ? { season } : {}),
      defs: { chess: { t_wall: WALL } }, kits: { t_wall: () => ({ trait: { noAttack: true } }) },
      units: [{ chessId: 't_wall', row: 9, col: 8 }],
    });
    h.step();
    const e = h.spawn(id, { pos: [9, 6], routeIndex: 0, mods: { speedMul: 0 } });
    if (other) { const o = h.spawn(other, { pos: [9, 7], routeIndex: 0, mods: { speedMul: 0 } }); o.s.res = -100; }
    const out = [];
    const add = h.b.addProjectile.bind(h.b);
    h.b.addProjectile = (p) => { if (p.source === e) out.push(p); return add(p); };
    // a buff's EmitProjectile turns it nowhere: it throws from the side its model faces (ai.js modelLr) — left here, though
    // its target stands right (until 2026-12-16 turned toward the target)
    e.bodyLr = -1;
    h.b.kill(e, h.b.allies()[0]);
    h.step();
    assert.equal(out.length, 1, `${id}: it threw its talent shot`);
    assert.ok(out[0].ends && near(out[0].ends.from, sideOf(from, -1)),
      `${id}: its talent shot leaves ${JSON.stringify(sideOf(from, -1))}, got ${JSON.stringify(out[0].ends)} (helpers.js shoot; ${RULE})`);
  }
});

test('a death blast that stays where it is made centres on its muzzle (高能源石虫, 冰爆源石虫, 冰原卫法者) and strikes as its life ends', () => {
  // data/enemies.json `talentProj.Boom` (`move` NONE): `from` (tools/build-data.mjs enemyTalentShotFroms — the template's
  // EmitProjectile MUZZLE) and `life`; content/enemies/archetypes.js deathBoom `proj` and critic.js kitIceGuard read both
  // (talentShotSpot, boomLife — until 2026-12-16 the blast stood on the enemy's spot, and 冰原卫法者's life was a hand constant)
  const act3 = read('../../data/seasons/act3autochess/enemies.json');
  // (恶尘源石虫 has no Muzzle: its animator's foot stands for it — the Spine frame's origin, 0.2 rows below its spot)
  // on the side its model faces as it falls (helpers.js modelLr: the sim's `bodyLr`; until 2026-12-16 always its right; 喷射罐
  // until then on its spot — critic.js kitJetCanister, whose muzzle stands 0.53 tiles to that side)
  for (const [id, season, lr] of [['enemy_1021_bslime', null, 1], ['enemy_1067_snslime', null, -1], ['enemy_1191_krgrg', 'act3autochess', 1],
    ['enemy_1424_lrboom', 'act3autochess', -1], ['enemy_1385_winbom', 'act3autochess', 1], ['enemy_1385_winbom', 'act3autochess', -1]]) {
    const rec = (season ? act3 : ENEMIES)[id].talentProj?.Boom;
    assert.ok(rec?.from?.F && rec.life > 0, `${id}: its death blast's from and life (tools/build-data.mjs enemyTalentShotFroms; ${RULE})`);
    const h = makeBattle({
      content: 'generic', extraContent: [enemiesMod, bossesMod], seed: 7, autoFinish: false, timeLimit: 600, ...(season ? { season } : {}),
      defs: { chess: { t_wall: WALL } }, kits: { t_wall: () => ({ trait: { noAttack: true } }) },
      units: [{ chessId: 't_wall', row: 9, col: 8 }],
    });
    h.step();
    const e = h.spawn(id, { pos: [9, 6], routeIndex: 0, mods: { speedMul: 0 } });
    e.bodyLr = lr;
    h.b.kill(e, h.b.allies()[0]);
    h.step();
    const at = [e.x + lr * rightOf(rec.from)[0], e.y + rightOf(rec.from)[1]];
    const close = (a, b) => Math.abs(a[0] - b[0]) < 0.006 && Math.abs(a[1] - b[1]) < 0.006;   // (fx places are rounded to 0.01)
    const fx = (kind) => h.eventsOf('fx').filter((x) => x[1] === kind && x[4]?.kind === 'deathBoom' && x[4].id === e.id);
    const tg = fx('telegraph');
    assert.ok(tg.length === 1 && close([tg[0][2], tg[0][3]], at) && tg[0][4].dur === rec.life,
      `${id} facing ${lr}: the blast appears at its muzzle ${JSON.stringify(at)} for ${rec.life} s, got ${JSON.stringify(tg[0])} (archetypes.js talentShotSpot; ${RULE})`);
    h.run(rec.life + 0.1);
    const ex = fx('explode');
    assert.ok(ex.length === 1 && close([ex[0][2], ex[0][3]], at), `${id}: it strikes there, got ${JSON.stringify(ex[0])} (${RULE})`);
  }
  // an enemy's walk turns its model's side (walk.js walkFace, the view's walk the same — shared/faceTurn.js WALK_LR_MIN):
  // 喷射罐 walking left falls with its muzzle on its left
  {
    const rec = act3.enemy_1385_winbom.talentProj.Boom;
    const h = makeBattle({ content: 'generic', extraContent: [enemiesMod, bossesMod], seed: 7, autoFinish: false, timeLimit: 600, season: 'act3autochess',
      defs: { chess: { t_wall: WALL } }, kits: { t_wall: () => ({ trait: { noAttack: true } }) }, units: [{ chessId: 't_wall', row: 1, col: 1 }] });
    h.step();
    const e = h.spawn('enemy_1385_winbom', { pos: [5, 7], routeIndex: 0 });
    for (const lr of [1, -1]) {
      e.bodyLr = lr;
      const x0 = e.x;
      h.run(0.5);
      const way = Math.sign(e.x - x0);
      assert.ok(Math.abs(e.x - x0) > 0.05 && e.bodyLr === way, `喷射罐 walking ${way} faces that side: ${e.bodyLr} (walk.js walkFace; ${RULE})`);
    }
    h.b.kill(e, h.b.allies()[0]);
    h.step();
    const lr = e.bodyLr, at = [e.x + lr * rightOf(rec.from)[0], e.y + rightOf(rec.from)[1]];
    const tg = h.eventsOf('fx').find((x) => x[1] === 'telegraph' && x[4]?.id === e.id);
    assert.ok(tg && Math.abs(tg[2] - at[0]) < 0.006 && Math.abs(tg[3] - at[1]) < 0.006, `喷射罐's blast on its walking side ${JSON.stringify(at)}, got ${JSON.stringify(tg)} (${RULE})`);
  }
  // a prefab without a Muzzle (恶尘源石虫, 卷心籽, 新手祭司学徒) makes it at its animator's foot (UnitAnimator.get_muzzleTransform →
  // get_footTransform, 공식 클라에서 확인): tools/local-extract/enemy_bindings.py points_of_bundle `muzzle` { foot }
  for (const [id, name] of [['enemy_1424_lrboom', 'Boom'], ['enemy_10065_ftzlc', 'boom'], ['enemy_10156_mncrer', 'Boom']]) {
    const from = (act3[id] ?? ENEMIES[id]).talentProj?.[name]?.from;
    assert.deepEqual(from, { F: [0, 0], o: [0, -0.2] }, `${id}: no Muzzle — its foot (${RULE})`);
  }
});
