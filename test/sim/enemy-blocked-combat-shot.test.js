// test/sim/enemy-blocked-combat-shot.test.js — a ranged enemy with a `_combat` ability of its own (data/enemies.json
// `attackAnim.combat`, server/sim/ai.js syncCombat) whose prefab Combat holds no projectile hits its blocker at the strike
// (docs/rules/sim.md 「일반 공격 타이밍」 원거리 적의 저지 공격): the client's blocked enemy casts only `_combat` (Enemy
// CombatState → PickCombatAbility), and that ability has no `_projectileKey` — 공식 클라에서 확인. The data says so on the
// shot (`proj.combat: 1`, tools/build-data.mjs enemyProjectiles combatOf); ai.js enemyShot gives no shot while that ability
// swings. Until 2026-12-17 the blocked swing flew the Attack's projectile at its blocker.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { makeBattle, chessRec } from '../helpers/battleHarness.js';

const read = (p) => JSON.parse(fs.readFileSync(new URL(p, import.meta.url), 'utf8'));
const ENEMIES = read('../../data/enemies.json');
const RULE = 'docs/rules/sim.md 「일반 공격 타이밍」 원거리 적의 저지 공격';
const ID = 'enemy_1019_jshoot';   // 은신 석궁병 (enemy): Attack shoots projectile_crossbow_big, Combat hits at the strike

const WALL = chessRec({ id: 't_wall', profession: 'TANK', stats: { atk: 0, maxHp: 1e9, def: 0, res: 0, blockCnt: 9 }, rangeGrid: [[0, 0]], skill: null });

/** Enemy `id` at (9, `col`) against a wall at (9, 6), standing: its projectiles, its 'atk' kinds and its hits on the wall. */
function fight(col, id = ID) {
  const h = makeBattle({
    content: 'none', seed: 7, autoFinish: false, timeLimit: 600, captureNoisy: true, hooks: ['damaged'],
    defs: { chess: { t_wall: WALL } }, kits: { t_wall: () => ({ trait: { noAttack: true } }) },
    units: [{ chessId: 't_wall', row: 9, col: 6 }],
  });
  h.step();
  const e = h.spawn(id, { pos: [9, col], routeIndex: 0, mods: { speedMul: 0 } });
  const shots = [];
  const add = h.b.addProjectile.bind(h.b);
  h.b.addProjectile = (p) => { if (p.source === e) shots.push(p); return add(p); };
  // (its first swing may start before the block is found: an enemy's attack plays out — Enemy AttackState — so the swings
  // counted start once its Combat has taken over, or after the first one unblocked)
  h.runUntil(() => e.stats.attacks >= 1 && !e.swing && (col !== 6 || e.atkCombat), 30);
  const ev0 = h.eventsOf('atk').length, t0 = h.b.time, n0 = shots.length, a0 = e.stats.attacks;
  h.runUntil(() => e.stats.attacks >= a0 + 2, 30);
  h.run(1);
  const kinds = h.eventsOf('atk').slice(ev0).filter((ev) => ev[1] === e.id).map((ev) => ev[3]);
  const hits = h.hooksOf('damaged').filter((c) => c.source === e && c.dmg.isAttack && c.t > t0);
  shots.splice(0, n0);
  return { e, shots, kinds, hits };
}

test('a ranged enemy blocked swings its Combat, which has no projectile: its hit lands at the strike, not as a shot', () => {
  assert.equal(ENEMIES[ID].proj?.combat, 1, `${ID}: data/enemies.json proj.combat (tools/build-data.mjs enemyProjectiles combatOf; ${RULE})`);
  assert.ok(ENEMIES[ID].attackAnim?.combat, `${ID}: attackAnim.combat — its own blocked ability`);
  const blocked = fight(6);
  assert.ok(blocked.e.blockedBy && blocked.e.atkCombat, 'blocked, swinging its Combat');
  assert.ok(blocked.kinds.length >= 2 && blocked.kinds.every((k) => k === 'none'), `no shot drawn: ${blocked.kinds} (ai.js enemyShot; ${RULE})`);
  assert.equal(blocked.shots.length, 0, `no projectile (${RULE})`);
  assert.ok(blocked.hits.length >= 2 && blocked.hits.every((c) => !c.dmg.isProjectile), `its hits are 近战途径 (isProjectile false; ${RULE})`);
  // unblocked, two tiles away: its Attack shoots as before
  const free = fight(8);
  assert.ok(!free.e.blockedBy && !free.e.atkCombat, 'not blocked');
  assert.ok(free.shots.length >= 2 && free.kinds.every((k) => k === 'enemy'), `its Attack's shot flies: ${free.kinds}`);
});

test('a ranged enemy whose blocked attack has a projectile deals 远程途径 damage to its blocker too, too near for the shot to fly', () => {
  const id = 'enemy_1168_dumage';   // 深池暗影术师: one RangedAttack, blocked or not
  assert.ok(ENEMIES[id].proj && !ENEMIES[id].proj.combat, `${id}: its shot has no \`combat\``);
  const { e, hits } = fight(6, id);
  assert.ok(e.blockedBy, 'blocked');
  assert.ok(hits.length >= 2 && hits.every((c) => c.dmg.isProjectile), 'the way is the ability\'s (docs/rules/sim.md 「적 투사체·공식 바인딩용 이벤트 필드」 「피해의 공격 경로」)');
});
