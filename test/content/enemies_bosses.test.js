// test/content/enemies_bosses.test.js — enemy special types / abilities (content/enemies.js) and scripted leaders
// (content/bosses.js). Every authored enemy / leader / part has at least one real battle asserting its signature effect.
// Battles run with content 'generic' (no domain modules) + extraContent [enemies, bosses] so other content modules never
// interfere (injected kits are honoured, unlike content 'none'); allies are
// synthetic (t_wall: blocks, never attacks; t_gun / t_mage: instant long-range phys / arts; t_blade: melee).

import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { makeBattle, chessRec, checkInvariants } from '../helpers/battleHarness.js';
import * as enemiesMod from '../../server/sim/content/enemies.js';
import * as bossesMod from '../../server/sim/content/bosses.js';
import { spawnYanyou } from '../../server/sim/content/tokens.js';
import { tileBindView } from '../../server/sim/content/enemies/leaders.js';
import { attackWindup, attackStand, interruptEnemyCast, enemySwingTurn, enemyMode } from '../../server/sim/ai.js';
import { enemyHasCombat, prefabUnblockable, PREFAB_UNBLOCKABLE } from '../../server/sim/battle/blocking.js';
import { canTargetEnemy } from '../../server/sim/targeting.js';
import { leakIsHarmful } from '../../shared/protocol.js';
import { MOVE_SCALE, COLS } from '../../server/sim/constants.js';
import { leftTheTables } from '../helpers/act3LeftTables.js';
import { silenceMismatches } from '../helpers/enemySilence.js';

const E = JSON.parse(fs.readFileSync(new URL('../../data/enemies.json', import.meta.url), 'utf8'));
const W = JSON.parse(fs.readFileSync(new URL('../../data/waves.json', import.meta.url), 'utf8'));
// 规程's own enemies (shared/seasons.js act3autochess): their kits are pinned by test/seasons-act3-enemies.test.js
const E_ACT3 = JSON.parse(fs.readFileSync(new URL('../../data/seasons/act3autochess/enemies.json', import.meta.url), 'utf8'));
const { KITS, STATS_ONLY, EROSION, EROSION_BURST } = enemiesMod;
const { BOSS_KITS, PART_TRANSFER, BLADE_TRANSFER, DRONE_LINK_BASE, droneLinkBase } = bossesMod;
const { HUSK_REBIRTH, TRANSLATOR_CHANGE } = enemiesMod;

const BIG = [];
for (let dr = -4; dr <= 4; dr++) for (let dc = -12; dc <= 12; dc++) BIG.push([dr, dc]);
const WALL = (id, o = {}) => chessRec({ id, profession: 'TANK', stats: { atk: o.atk ?? 0, maxHp: 1e7, def: o.def ?? 0, res: o.res ?? 0, blockCnt: o.block ?? 3, ...o.stats }, rangeGrid: [[0, 0]], skill: null });
const CHESS = {
  t_wall: WALL('t_wall'), t_wall2: WALL('t_wall2'), t_wall3: WALL('t_wall3'), t_wall4: WALL('t_wall4'),
  t_gun: chessRec({ id: 't_gun', profession: 'SNIPER', projectile: 'none', stats: { atk: 50, maxHp: 1e7, bat: 1, blockCnt: 0 }, rangeGrid: BIG, skill: null }),
  t_mage: chessRec({ id: 't_mage', profession: 'CASTER', projectile: 'none', stats: { atk: 50, maxHp: 1e7, bat: 1, blockCnt: 0 }, rangeGrid: BIG, skill: null }),
  t_blade: chessRec({ id: 't_blade', profession: 'WARRIOR', stats: { atk: 50, maxHp: 1e7, bat: 1, blockCnt: 1 }, rangeGrid: [[0, 0], [0, 1]], skill: null }),
};
const NOATK = () => ({ trait: { noAttack: true } });
const KITSIN = { t_wall: NOATK, t_wall2: NOATK, t_wall3: NOATK, t_wall4: NOATK };

function arena(o = {}) {
  const { chess = {}, kits = {}, enemies = [], ...rest } = o;
  return makeBattle({
    content: 'generic', extraContent: [enemiesMod, bossesMod], seed: 7, autoFinish: false, timeLimit: 600,
    defs: { chess: { ...CHESS, ...chess } }, kits: { ...KITSIN, ...kits }, enemies, captureNoisy: !!o.captureNoisy, ...rest,
  });
}
const pool = (hp) => ({ hp, maxHp: hp, damage(pid, a) { this.hp = Math.max(0, this.hp - a); } });
/** Spawn a pinned enemy (speed ×0) at a tile. */
const put = (h, key, pos, o = {}) => h.spawn(key, { pos, routeIndex: 0, mods: { speedMul: o.move ? 1 : 0, ...(o.mods || {}) }, tag: o.tag ?? null, route: o.route });
const tb = (key, k) => E[key].talents.bb[k];
const skb = (key, p) => E[key].skills.find((s) => s.prefabKey === p);
/**
 * local patch (LOCAL-PATCH.md 「보스 SP 바와 관·현의 공식 SP」, maintainer decision 2026-10-07): a skill with an SP cost fires once its
 * initial cooldown is over AND the official SP (spData INCREASE_WITH_TIME) reaches the cost — 管 50 s, 弦 25 s.
 */
const firstCast = (key, p) => {
  const s = skb(key, p), d = E[key].sp;
  const spAt = d && d.type === 'INCREASE_WITH_TIME' && s.spCost > 0 ? (s.spCost - (d.initSp || 0)) / (d.increment || 1) : 0;
  return Math.max(s.initCooldown, spAt);
};
/** When enemy `e`'s skill `name` takes effect, s from its cast's start (content/enemies.js castStrikeAt: the frame its ability waits for). */
const strikeOf = (e, name) => { const k = e.mem.ab.sk[name]; return enemiesMod.castStrikeAt(e, k.cast, k.bb); };
const approx = (a, b, eps = 1e-6, msg = '') => assert.ok(Math.abs(a - b) <= eps * Math.max(1, Math.abs(b)), `${msg} ${a} ≈ ${b}`);
const nm = (k) => `${k} ${E[k] ? E[k].name : ''}`;
const statuses = (h, id, key) => h.hooksOf('statusApplied').filter((c) => c.target.id === id && c.status === key);
const killed = (h, e, by = null) => h.b.kill(e, by);
const alive = (h, key) => h.enemies().filter((e) => e.defId === key);
/** enemy_dead_spawn's `_randomDelayRange` (0.7 s) and a tick to spare: every DeadSpawn child has come by then. */
const DEAD_SPAWN_WAIT = 0.8;

// ---------------------------------------------------------------------------------------------------------------
// coverage

test('every enemy key is authored (enemies.js / bosses.js) or listed as stats-only with a reason', () => {
  for (const k of Object.keys(E)) {
    const n = (KITS[k] ? 1 : 0) + (BOSS_KITS[k] ? 1 : 0) + (STATS_ONLY[k] ? 1 : 0);
    assert.equal(n, 1, `${k} ${E[k].name}`);
  }
  for (const k of [...Object.keys(KITS), ...Object.keys(BOSS_KITS), ...Object.keys(STATS_ONLY)]) assert.ok(E[k] || E_ACT3[k] || leftTheTables(k), `unknown key ${k}`);
});

test('stats-only enemies attach no ability and fight with their data stats', () => {
  const h = arena({ units: [{ chessId: 't_wall', row: 9, col: 5 }] });
  h.step();
  for (const k of Object.keys(STATS_ONLY).filter((k) => E[k])) {   // (规程's own — “不眠雪山”: its season test)
    const e = put(h, k, [10, 7]);
    assert.ok(!e.mem.ab || !e.mem.ab.list.length, k);
    assert.equal(e.s.atk, E[k].stats.atk, k);
  }
});

// Abilities the client makes silenceable although their handbook line is NORMAL (the battle prefab's buff template checks
// SILENCED): 萨卡兹枯朽战士 / 组长's PollutedDie = template projectile_on_killed, the 死亡爆炸 template of 高能源石虫's
// SILENCE-flagged blast too (community report of 2026-10-06, item 10; DESIGN §25.18.2)
const SILENCE_BY_TEMPLATE = new Set(['enemy_1267_nhpbr', 'enemy_1267_nhpbr_2']);

// maintainer decision 2026-12-13: a skill's 沉默 follows its prefab's `_ignoreSilence` (EnemySkill.CheckAvailable), not the
// handbook line (until then 无胄盟清扫小队's PowerAttack, 假想敌：丛生's Critical … cast while silenced)
test('沉默: a prefab skill is silenceable unless its EnemySkill has _ignoreSilence; a talent exactly when its handbook line is SILENCE-flagged (every authored enemy), plus the ones whose client template checks it', () => {
  const h = arena();
  h.step();
  let skills = 0;
  for (const key of [...Object.keys(KITS), ...Object.keys(BOSS_KITS)].filter((k) => E[k])) {   // (规程's own: its season test)
    const e = put(h, key, [10, 7]);
    const bad = silenceMismatches(e, E[key], SILENCE_BY_TEMPLATE.has(key));
    assert.ok(!bad.length, `${nm(key)} — docs/rules/sim.md 「적 스킬 = 일반 공격 차례」 침묵: ${bad.join('; ')} (${E[key].abilities.map((a) => `[${a.format}]${a.text}`).join(' / ')})`);
    skills += e.mem.ab ? e.mem.ab.list.filter((a) => a && a.name != null && e.mem.ab.sk[a.name]?.cast).length : 0;
    h.b.kill(e, null);
    if (e.alive) { for (const a of e.mem.ab.list) a.state = 'form2'; h.b.kill(e, null); }
  }
  assert.ok(skills > 50, `prefab skills seen: ${skills}`);
  // 无胄盟清扫小队's PowerAttack (no _ignoreSilence) holds while silenced: its prefab says so, its handbook line is NORMAL
  const sw = put(h, 'enemy_1183_mlasrt', [10, 7]);
  assert.ok(!E.enemy_1183_mlasrt.abilities.some((a) => a.format === 'SILENCE') && sw.mem.ab.list.some((a) => a && a.name === 'PowerAttack' && a.sil));
});

// ---------------------------------------------------------------------------------------------------------------
// INVISIBLE 隐匿

for (const key of ['enemy_1009_lurker', 'enemy_1019_jshoot', 'enemy_1019_jshoot_2', 'enemy_1023_jmage', 'enemy_1283_sgkill', 'enemy_1283_sgkill_2', 'enemy_1389_winbab_2', 'enemy_10031_cnvsld', 'enemy_10042_prtrop', 'enemy_10042_prtrop_2']) {
  test(`${nm(key)}: 隐匿 — ranged operators cannot target it until it is blocked`, () => {
    const h = arena({ units: [{ chessId: 't_gun', row: 12, col: 3 }] });
    h.step();
    const e = put(h, key, [10, 7]);
    h.run(3);
    assert.ok(e.s.flags.stealth);
    assert.equal(e.stats.taken, 0);
    // blocked ⇒ targetable
    const h2 = arena({ units: [{ chessId: 't_gun', row: 12, col: 3 }, { chessId: 't_wall', row: 10, col: 7 }] });
    h2.step();
    const e2 = put(h2, key, [10, 7]);
    h2.run(3);
    assert.ok(e2.blockedBy && e2.stats.taken > 0);
    checkInvariants(h2.b);
  });
}

for (const key of ['enemy_1299_ymkilr', 'enemy_1299_ymkilr_2']) {
  test(`${nm(key)}: 隐匿; first attack after its stealth is broken (blocked) deals ×InvisibleCombat.atk_scale`, () => {
    const h = arena({ units: [{ chessId: 't_wall', row: 9, col: 5 }], captureNoisy: true, hooks: ['damaged', 'statusApplied', 'blocked'] });
    h.step();
    const e = put(h, key, [9, 5]);
    assert.ok(e.s.flags.stealth);
    h.runUntil(() => e.stats.attacks >= 2, 30);
    const hits = h.hooksOf('damaged').filter((c) => c.source === e && c.dmg.isAttack).map((c) => c.amount);
    const scale = skb(key, 'InvisibleCombat').bb.atk_scale;
    approx(hits[0], e.s.atk * scale);
    approx(hits[1], e.s.atk);
  });
}

// PRTS 重弩突袭者 直击: "蓄力1.4s后向目标方向发射1支弩箭，对击中的首个目标造成攻击力100%的法术伤害与5s晕眩 ※技能持续2.5s"; 天赋
// "隐匿（被阻挡，主动攻击期间均可解除）" (0.1.3: the bolt left at once and the reveal lasted the blackboard's 2 s)
test(`${nm('enemy_1404_msnip')}: 直击 — 1.4 s after the cast a unit in line is shot (arts ATK×atk_scale) and stunned; revealed and standing for the skill's 2.5 s`, () => {
  const h = arena({ units: [{ chessId: 't_wall', row: 9, col: 4 }], hooks: ['statusApplied'] });
  h.step();
  const e = put(h, 'enemy_1404_msnip', [9, 8]);
  const s = skb('enemy_1404_msnip', 'CrossAttack');
  const w = h.unit('t_wall');
  h.run(s.initCooldown + 0.1);
  // standing: the engine's stand through the cast (content/enemies.js castLength — the ability's `_cooldown` 2.5)
  assert.ok(e.findBuff('ab:revealed') && e.atkStandUntil > h.b.time && e.castLeft > 0, 'cast: revealed, standing');
  h.run(1.2);                                               // 1.3 s into the skill: still charging
  assert.equal(w.stats.taken, 0, 'no bolt before the 1.4 s charge');
  h.run(0.6);                                               // 1.9 s in: the bolt (from its muzzle 0.574 ahead: 2.88 tiles to the
  assert.equal(w.stats.taken, 0, 'projectile_enemy_msnip: 5 tiles/s');   // wall's collider at the official 5/s, 0.58 s) still flies
  h.run(0.4);                                               // 2.3 s in: it has landed
  assert.equal(statuses(h, w.id, 'stun').length, 1);
  approx(statuses(h, w.id, 'stun')[0].duration, s.bb.stun);
  approx(w.stats.taken, e.s.atk * s.bb.atk_scale * (1 - 0 / 100));
  assert.ok(e.findBuff('ab:revealed'), 'still revealed at 2.3 s');
  h.run(0.3);                                               // 2.6 s in: the skill is over
  assert.ok(!e.findBuff('ab:revealed') && !(e.atkStandUntil > h.b.time) && !(e.castLeft > 0), 'skill over after 2.5 s');
  // stunned during the charge: no bolt
  const h2 = arena({ units: [{ chessId: 't_wall', row: 9, col: 4 }] });
  h2.step();
  const e2 = put(h2, 'enemy_1404_msnip', [9, 8]);
  h2.run(s.initCooldown + 0.5);
  h2.b.applyStatus(e2, 'stun', { duration: 1.5 });
  h2.run(2);
  assert.equal(h2.unit('t_wall').stats.taken, 0, 'a stun during the charge cancels the shot');
});

// official client (docs/rules/sim.md 「FIXED_DIRECTION 투사체」 스킬 대상 고르기): its Skills/CrossAttack/Selector is a CrossTileRange —
// its row and column at any distance (until 2026-11-14 an assumed 6 tiles)
test(`${nm('enemy_1404_msnip')}: 直击 aims along its whole row — a unit 7 tiles away is shot`, () => {
  const h = arena({ units: [{ chessId: 't_wall', row: 9, col: 1 }], hooks: ['statusApplied'] });
  h.step();
  put(h, 'enemy_1404_msnip', [9, 8]);
  const s = skb('enemy_1404_msnip', 'CrossAttack');
  const w = h.unit('t_wall');
  h.run(s.initCooldown + 1.4 + 7 / 5 + 0.5);
  assert.equal(statuses(h, w.id, 'stun').length, 1, 'shot and stunned 7 tiles away');
});

// official client (docs/rules/sim.md 「FIXED_DIRECTION 투사체」): projectile_enemy_msnip flies straight along the axis towards the
// aimed unit (FarthestPointMovement `_useDirToTarget` → four ways) and stops on the first ally its 0.3 circle touches
// (SelectorHitBehaviour `_hitPasserby`, `_maxHitNum` 1, `_stopAfterMaxHit`) — no homing
test(`${nm('enemy_1404_msnip')}: 直击's bolt flies straight — the aimed unit gone, it hits the one behind; the fx carries its axis`, () => {
  const h = arena({ units: [{ chessId: 't_wall', row: 9, col: 6 }, { chessId: 't_wall2', row: 9, col: 3 }] });
  h.step();
  const e = put(h, 'enemy_1404_msnip', [9, 8]);
  const s = skb('enemy_1404_msnip', 'CrossAttack');
  h.run(s.initCooldown + 0.1);
  assert.ok(e.findBuff('ab:revealed') && e.castLeft > 0, 'cast at the nearest unit in line (t_wall, 2 tiles)');
  const front = h.unit('t_wall'), back = h.unit('t_wall2');
  h.b.kill(front, null);                                    // the aimed unit dies during the charge
  let shotAt = null, hitAt = null;
  for (let i = 0; i < 120 && hitAt == null; i++) {
    h.run(1 / 30);
    if (shotAt == null && h.eventsOf('fx').some((f) => f[1] === 'enemyShot' && f[4].key === 'projectile_enemy_msnip')) shotAt = h.b.time;
    if (back.stats.taken > 0) hitAt = h.b.time;
  }
  const fx = h.eventsOf('fx').find((f) => f[1] === 'enemyShot' && f[4].key === 'projectile_enemy_msnip')[4];
  assert.equal(fx.move, 'FIXED_DIRECTION');
  assert.deepEqual(fx.dir, [-1, 0], 'left along the row');
  assert.equal(fx.tgt, back.id, 'the predicted first touch: the unit behind');
  // it leaves from its MUZZLE as it shoots (Skill_End's Muzzle bone: 0.574 ahead, 0.188 up a row — content/enemies/invisible.js)
  const shot = h.eventsOf('fx').find((f) => f[1] === 'enemyShot' && f[4].key === 'projectile_enemy_msnip');
  approx(shot[2], e.x - 0.574, 0.006, 'facing left: the muzzle ahead of it');
  approx(shot[3], e.y + 0.188, 0.006);
  const reach = 0.3 + 0.25, d = (e.x - 0.574 - back.x) - Math.sqrt(reach * reach - 0.188 * 0.188);
  approx(fx.range, d, 1e-3);
  approx(fx.t, d / s.proj.speed, 1e-3);
  approx(hitAt - shotAt, d / s.proj.speed, 0.05, 'straight flight to the first touch');
  approx(back.stats.taken, e.s.atk * s.bb.atk_scale);
  assert.equal(statuses(h, back.id, 'stun').length, 1, 'stunned');
  // nobody on the axis: the bolt flies its 10 s life and hits nothing
  const h2 = arena({ units: [{ chessId: 't_wall', row: 9, col: 6 }, { chessId: 't_wall2', row: 10, col: 3 }] });
  h2.step();
  const e2 = put(h2, 'enemy_1404_msnip', [9, 8]);
  h2.run(s.initCooldown + 0.1);
  h2.b.kill(h2.unit('t_wall'), null);
  h2.run(12);
  assert.equal(h2.unit('t_wall2').stats.taken, 0, 'one row off: the 0.3 circle and the 0.25 collider do not meet');
  assert.ok(e2.alive);
});

// 2026-10-23: the clip it shoots in is chosen by its direction (ThreePartChannelingAnimation `_down` / `_up`), and so is
// its muzzle — Skill_End_Down's Muzzle bone 0.409 ahead and 0.153 down a row, Skill_End_Up's 0.415 ahead and 0.547 up
test(`${nm('enemy_1404_msnip')}: 直击 down / up a column leaves from that clip's muzzle`, () => {
  for (const [row, at] of [[12, 9], [9, 12]]) {
    const h = arena({ units: [{ chessId: 't_wall', row, col: 8 }] });
    h.step();
    const e = put(h, 'enemy_1404_msnip', [at, 8]);
    // straight below / above, its cast's turn keeps the side its model faced (enemyLr; until 2026-12-16 the right side)
    const lr = row === 12 ? 1 : -1;
    e.bodyLr = lr;
    const s = skb('enemy_1404_msnip', 'CrossAttack');
    const w = h.unit('t_wall');
    h.run(s.initCooldown + 1.6);
    const shot = h.eventsOf('fx').find((f) => f[1] === 'enemyShot' && f[4].key === 'projectile_enemy_msnip');
    assert.ok(shot, `row ${row}: shot`);
    const down = w.y < e.y;
    assert.deepEqual(shot[4].dir, [0, down ? -1 : 1]);
    approx(shot[2], e.x + lr * (down ? 0.409 : 0.415), 0.006, `straight below / above: the side it faced (${lr}) — helpers.js fixedShotFrom modelLr`);
    assert.equal(e.bodyWay, down ? 'DOWN' : 'UP', 'its cast turned its body to the target (content/enemies.js enemyCastTurn)');
    approx(shot[3], e.y + (down ? -0.153 : 0.547), 0.006);
    h.run(2);
    assert.ok(w.stats.taken > 0, `row ${row}: hit along its column`);
  }
});

test(`${nm('enemy_10034_cnvsax')}: never attacks while stealthed; once blocked it counter-attacks and burns its locked target`, () => {
  const h = arena({ units: [{ chessId: 't_wall', row: 10, col: 5 }] });
  h.step();
  const free = put(h, 'enemy_10034_cnvsax', [9, 5]);           // next to the wall, not blocked
  h.run(4);
  assert.equal(free.stats.attacks, 0);
  const e = put(h, 'enemy_10034_cnvsax', [10, 5]);             // blocked by the wall
  h.run(5);
  const w = h.unit('t_wall');
  assert.ok(e.stats.attacks > 0);
  assert.ok(w.elem.burn > 0, '狂欢式演奏 burns its target (the blocker)');
});

test(`${nm('enemy_10034_cnvsax')}: revealed (反隐) and not blocked it makes no normal attack and walks on — 反击模式 "仅进行阻挡攻击"`, () => {
  const h = arena({ units: [{ chessId: 't_wall', row: 10, col: 6 }] });
  h.step();
  h.b.addBuff(h.unit('t_wall'), { key: 'test:noBlock', persist: true, flags: { noBlock: true } });
  const e = put(h, 'enemy_10034_cnvsax', [9, 8], { move: true, route: { motion: 'WALK', start: [9, 8], end: [9, 1], checkpoints: [] } });
  h.b.addBuff(e, { key: 'test:reveal', persist: true, flags: { reveal: true } });
  const x0 = e.x;
  const icd = skb('enemy_10034_cnvsax', 'fire').initCooldown;
  h.run(icd - 0.5);
  assert.equal(e.stats.attacks, 0, 'no ranged attack (until 0.1.3 it shot the wall and stood still)');
  approx(x0 - e.x, (icd - 0.5) * e.s.moveSpeed * 0.5 - e.s.moveSpeed * 0.5 * (1 / 8 - 1 / 30), 0.02, 'walked until then, less its steering from rest');
  // its 狂欢式演奏 (the wall in reach) is cast at its attack slot: it stands through the channel (upstream #904)
  h.run(1);
  const x1 = e.x;
  h.run(4);
  assert.equal(e.stats.attacks, 0);
  assert.ok(Math.abs(e.x - x1) < 1e-9, 'it stands while it channels');
});

test(`${nm('enemy_9008_acbunn')}: attacks several targets at once while stealthed`, () => {
  const h = arena({ units: [{ chessId: 't_gun', row: 10, col: 6 }, { chessId: 't_mage', row: 11, col: 6 }, { chessId: 't_blade', row: 10, col: 7 }], captureNoisy: true, hooks: ['attack'] });
  h.step();
  const e = put(h, 'enemy_9008_acbunn', [9, 6]);
  h.runUntil(() => e.stats.attacks >= 1, 10);
  const atk = h.hooksOf('attack').find((c) => c.attacker === e);
  assert.ok(atk.targets.length >= 2, `targets ${atk.targets.length}`);
});

// 骨刺 — PRTS 天赋 (级别0) 「自身普通攻击索敌不受阻挡影响 / 不会攻击飞行单位，隐匿（解除阻挡0秒后恢复） / 隐匿期间可同时攻击3个目标」
// and the level description 「隐匿；隐匿状态下同时攻击3个目标。」 (PR #365, the targeting part checked against PRTS).
function boneArena(o = {}) {
  const h = arena({
    units: ['t_wall', 't_wall2', 't_wall3', 't_wall4'].map((chessId, i) => ({ chessId, row: 9 + (i % 2), col: 6 + Math.floor(i / 2) })),
    captureNoisy: true, hooks: ['attack'], ...o,
  });
  h.step();
  for (const u of h.allies()) h.b.addBuff(u, { key: 'test:noBlock', persist: true, flags: { noBlock: true } });
  const e = put(h, 'enemy_9008_acbunn', [9, 6]);
  return { h, e };
}
/** The targets of `e`'s next attack. */
function boneNext(h, e) {
  const n = h.hooksOf('attack').filter((c) => c.attacker === e).length;
  assert.ok(h.runUntil(() => h.hooksOf('attack').filter((c) => c.attacker === e).length > n, 8), 'a new attack');
  return h.hooksOf('attack').filter((c) => c.attacker === e)[n].targets;
}

test(`${nm('enemy_9008_acbunn')}: 3 targets while hidden, 1 once blocked or revealed — by priority, not its blocker first; 3 again when hidden`, () => {
  for (const cause of ['block', 'reveal']) {
    const { h, e } = boneArena();
    const wall = h.unit('t_wall'), taunter = h.unit('t_wall4');
    assert.equal(new Set(boneNext(h, e)).size, 3, `${cause}: hidden — three distinct targets of the four in reach`);
    h.b.addBuff(taunter, { key: 'test:taunt', mods: { taunt: 5 } });
    if (cause === 'block') { h.b.removeBuff(wall, 'test:noBlock'); h.step(3); assert.ok(e.blockedBy === wall, 'blocked within one search of the wall (BLOCK_SEARCH_TICKS)'); }
    else h.b.addBuff(e, { key: 'test:reveal', persist: true, flags: { reveal: true } });
    assert.deepEqual(boneNext(h, e), [taunter], `${cause}: one target, the taunt-5 one (索敌不受阻挡影响)`);
    if (cause === 'block') { h.b.addBuff(wall, { key: 'test:noBlock', persist: true, flags: { noBlock: true } }); h.b.releaseBlocked(wall); }
    else h.b.removeBuff(e, 'test:reveal');
    assert.equal(boneNext(h, e).length, 3, `${cause}: hidden again (0 s after the block) — three`);
    checkInvariants(h.b);
  }
});

test(`${nm('enemy_9008_acbunn')}: never targets a flying unit (炎佑, taunt 5), hidden or revealed`, () => {
  for (const revealed of [false, true]) {
    const { h, e } = boneArena({ content: 'full', extraContent: [] });
    const [air] = spawnYanyou(h.b, 'p1', { count: 1, hp: 50000 });
    assert.ok(air?.isFlying);
    air.x = 6.5; air.y = 9;
    h.b.applyStatus(air, 'stun', { duration: 30, force: true });
    h.b.addBuff(air, { key: 'test:taunt', mods: { taunt: 5 } });
    if (revealed) h.b.addBuff(e, { key: 'test:reveal', persist: true, flags: { reveal: true } });
    const t = boneNext(h, e);
    assert.equal(t.length, revealed ? 1 : 3);
    assert.ok(!t.includes(air), `${revealed ? 'revealed' : 'hidden'}: the flyer is no target`);
  }
});

test(`${nm('enemy_9008_acbunn')}: its 3 hidden targets come from its normal attack's reach (2 + the 0.25 ally collider)`, () => {
  const { h, e } = boneArena();
  const edge = h.unit('t_wall3'), outside = h.unit('t_wall4');
  edge.x = e.x + 2.1; edge.y = e.y;
  outside.x = e.x + 2.3; outside.y = e.y;
  h.b.addBuff(edge, { key: 'test:taunt', mods: { taunt: 5 } });
  const t = boneNext(h, e);
  assert.ok(t.includes(edge), 'the ally 2.1 away is one of the three');
  assert.ok(!t.includes(outside), 'the one 2.3 away is out of reach');
});

test(`${nm('enemy_1175_dushdo_2')}: stealth; next to 深池伙友卫队精英 its attack interval drops by traitAbility.base_attack_time`, () => {
  const h = arena();
  h.step();
  const e = put(h, 'enemy_1175_dushdo_2', [10, 6]);
  const base = e.s.interval;
  assert.ok(e.s.flags.stealth);
  put(h, 'enemy_1174_duholy_2', [10, 7]);
  h.run(1);
  approx(e.s.bat, E.enemy_1175_dushdo_2.stats.bat + tb('enemy_1175_dushdo_2', 'traitAbility.base_attack_time'), 1e-6);
  assert.ok(e.s.interval < base);
});

for (const key of ['enemy_2034_sythef', 'enemy_2034_sythef_2']) {
  test(`${nm(key)}: stealth and every attack stuns (Combat.attack@stun s)`, () => {
    const h = arena({ units: [{ chessId: 't_wall', row: 9, col: 5 }], hooks: ['statusApplied'] });
    h.step();
    const e = put(h, key, [9, 5]);
    assert.ok(e.s.flags.stealth);
    h.runUntil(() => e.stats.attacks >= 1, 10);
    const st = statuses(h, h.unit('t_wall').id, 'stun');
    assert.equal(st.length, 1);
    approx(st[0].duration, tb(key, 'Combat.attack@stun'));
  });
}

// ---------------------------------------------------------------------------------------------------------------
// TIMES 频次

const TIMES_KEYS = ['enemy_1196_msfyin', 'enemy_1196_msfyin_2', 'enemy_1198_msfshu', 'enemy_1198_msfshu_2', 'enemy_1200_msfjin', 'enemy_1200_msfjin_2',
  'enemy_1202_msfzhi', 'enemy_1202_msfzhi_2', 'enemy_1204_msfhu', 'enemy_1204_msfhu_2', 'enemy_1208_msfji', 'enemy_1208_msfji_2', 'enemy_1210_msfden', 'enemy_1210_msfden_2'];
for (const key of TIMES_KEYS) {
  const artsOnly = /1204/.test(key);
  test(`${nm(key)}: 频次 — needs ${E[key].stats.maxHp} × the round's HP ${artsOnly ? 'arts/true ' : ''}hits, unblockable`, () => {
    const h = arena({ units: [{ chessId: 't_gun', row: 12, col: 3 }], hooks: ['death'], mods: { hpMul: 3 } });
    h.step();
    const e = put(h, key, [10, 7], { mods: { hpMul: 3 } });   // the round's HP multiplier (攻坚装备) scales the hit count (PR #272)
    const n = E[key].stats.maxHp * 3;
    assert.equal(e.s.maxHp, n);
    assert.ok(!enemyHasCombat(e), 'unblockable: no mode of its prefab has a `_combat` ability (data noCombat)');
    const g = h.unit('t_gun');
    const type = artsOnly ? 'arts' : 'phys';
    if (artsOnly) { h.b.dealDamage(g, e, { amount: 1e7, type: 'phys' }); assert.equal(e.hp, n, 'physical hits do not count'); }
    for (let i = 0; i < n - 1; i++) h.b.dealDamage(g, e, { amount: 1e7, type });
    assert.ok(e.alive);
    assert.equal(e.hp, 1);
    h.b.dealDamage(g, e, { amount: 0.01, type });
    assert.ok(!e.alive);
  });
}

// PR #272 (感谢 @CXUtk): 补给线 / 补给线II leave out exactly these 14 keys (+ 炎佑); 攻坚装备 / II / III and 急行军 only 炎佑
const EFFECTS = JSON.parse(fs.readFileSync(new URL('../../data/effects.json', import.meta.url), 'utf8'));
const excludeOf = (id) => new Set(String(EFFECTS[id].params.enemy_exclude).split('|'));
test('频次 器物 vs the round effects: the 14 kitTimes keys are exactly 补给线 / 补给线II\'s enemy_exclude (+ 炎佑); 攻坚装备 / II / III / 急行军 leave out only 炎佑', () => {
  for (const id of ['aceffect_enemy_2', 'aceffect_enemy_2_2']) assert.deepEqual([...excludeOf(id)].sort(), ['enemy_9012_acloon', ...TIMES_KEYS].sort(), id);
  for (const id of ['aceffect_enemy_1', 'aceffect_enemy_3', 'aceffect_enemy_4', 'aceffect_enemy_5']) assert.deepEqual([...excludeOf(id)], ['enemy_9012_acloon'], id);
});

test('频次 器物: hits = data × hpMul / supplyHpMul (补给线\'s share out, 攻坚装备 kept), the ceiling (PropLikeEnemy: 1 HP per hit off an unrounded max HP); a 频次 enemy\'s death spawn inherits that', () => {
  const h = arena();
  h.step();
  // co-op 终极 R6: hp 1.2⁴ × 1.08 (补给线) — the mirror takes 1.2⁴ only: 30 × 2.0736 = 62.2 → 63 hits
  const mods = { hpMul: 2.239488, atkMul: 1.4641, speedMul: 0, supplyHpMul: 1.08 };
  const jin = put(h, 'enemy_1200_msfjin', [10, 7], { mods });
  assert.equal(jin.s.maxHp, 63);
  const parent = put(h, 'enemy_1199_sfjin', [10, 9], { mods });
  approx(parent.s.maxHp, E.enemy_1199_sfjin.stats.maxHp * 2.239488, 1e-9, '身观 itself takes 补给线');
  h.b.kill(parent, null);
  h.run(DEAD_SPAWN_WAIT);
  const child = h.enemies().find((e) => e.defId === 'enemy_1200_msfjin' && e !== jin);
  assert.ok(child, '身观 leaves its 青铜镜');
  assert.equal(child.s.maxHp, 63);
  // solo 标准 (攻坚装备III, HP ×0.75): fewer hits — 2 → 1.5 → 2, 3 → 2.25 → 3, 30 → 22.5 → 23
  for (const [key, n] of [['enemy_1196_msfyin', 2], ['enemy_1196_msfyin_2', 3], ['enemy_1200_msfjin', 23]]) assert.equal(put(h, key, [11, 7], { mods: { hpMul: 0.75 } }).s.maxHp, n, key);
  assert.equal(put(h, 'enemy_1196_msfyin', [11, 8]).s.maxHp, 2, 'no mods: the data\'s count');
});

for (const key of ['enemy_1200_msfjin', 'enemy_1204_msfhu', 'enemy_1288_duskls']) {
  test(`${nm(key)}: 频次 hits keep their DamageInfo — a self-excluding bonus-on-damaged attacker never recurses, death hooks fire`, () => {
    const h = arena({
      units: [{ chessId: 't_mage', row: 12, col: 3 }], hooks: ['death'],
      setup(b) {
        b.on('damaged', (c) => {
          if (!c.source || c.source.side !== 'ally' || !c.target.alive || (c.dmg.tags && c.dmg.tags.includes('bonusTest'))) return;
          b.dealDamage(c.source, c.target, { amount: 10, type: 'arts', tags: ['bonusTest'] });
        });
      },
    });
    h.step();
    const e = put(h, key, [10, 7]);
    const g = h.unit('t_mage');
    if (/duskls/.test(key)) { killed(h, e, g); assert.ok(e.alive, 'ember'); h.run(HUSK_REBIRTH + E[key].skillCast.bornanim.dur + 0.05); }
    const hits = e.s.maxHp;
    assert.ok(hits > 1 && hits <= 30);
    let n = 0;
    while (e.alive && n++ < 40) h.b.dealDamage(g, e, { amount: 1e7, type: 'arts', isAttack: true });
    assert.equal(n, Math.ceil(hits / 2), 'every attack + its bonus remove exactly 2 hits');
    assert.equal(h.b.errors.length, 0, JSON.stringify(h.b.errors[0]));
    assert.ok(h.hooksOf('death').some((c) => c.unit.id === e.id && c.reason === 'killed'));
    checkInvariants(h.b);
  });
}

test('茶器 (hitCountArts): only arts / true instances remove 1 each; physical, 元素伤害 and element fills do not count', () => {
  const h = arena({ units: [{ chessId: 't_gun', row: 12, col: 3 }] });
  h.step();
  const e = put(h, 'enemy_1204_msfhu', [10, 7]);
  const g = h.unit('t_gun');
  const n = e.hp;
  for (let i = 0; i < 5; i++) h.b.dealDamage(g, e, { amount: 1e6, type: 'phys', isAttack: true });
  assert.equal(e.hp, n);
  h.b.dealDamage(g, e, { type: 'element', element: 'burn', amount: 100 });
  assert.equal(e.hp, n);
  h.b.dealDamage(g, e, { amount: 1, type: 'true' });
  assert.equal(h.b.dealDamage(g, e, { amount: 1, type: 'elemental' }), 0, '"需要4次法术或真实伤害击倒"');
  assert.equal(e.hp, n - 1);
  h.b.dealDamage(g, e, { amount: 1, type: 'arts' });
  assert.equal(e.hp, n - 2);
  checkInvariants(h.b);
});

const DEATH_SPAWN = { enemy_1195_sfyin: 2, enemy_1195_sfyin_2: 2, enemy_1197_sfshu: 3, enemy_1197_sfshu_2: 3, enemy_1199_sfjin: 1, enemy_1209_sfden: 1, enemy_1209_sfden_2: 1 };
for (const [key, n] of Object.entries(DEATH_SPAWN)) {
  test(`${nm(key)}: when knocked out spawns ${n}× ${E[E[key].talents.bbStr['DeadSpawn.enemy_key']].name} that continue its route`, () => {
    const h = arena();
    h.step();
    const e = put(h, key, [10, 7], { move: true });
    h.run(1);
    killed(h, e, null);
    const child = E[key].talents.bbStr['DeadSpawn.enemy_key'];
    h.run(DEAD_SPAWN_WAIT);
    const kids = alive(h, child);
    assert.equal(kids.length, n);
    assert.equal(kids[0].s.maxHp, E[child].stats.maxHp);
    h.run(3);
    assert.ok(kids[0].x < 7, 'the children walk on');
  });
}

// enemy_dead_spawn (공식 클라에서 확인 2026-11-20, docs/rules/sim.md 「사망 소환물의 자리」): SummonEnemiesFollowMyRoute with
// `_useMapPosition` on, `_randomOffsetBound` 0.5 and `_useRandomDelay` / `_randomDelayRange` 0.7 — each child waits
// Range(0, 0.7) s, then stands where its host fell ± 0.5 on each axis when a ground unit walks there. Until 2026-11-20 they
// came at once, 0.2 apart in a row.
test('DeadSpawn children (磨砻 … 沉沙): each up to 0.7 s after the knock-out, within 0.5 of where it fell, on a walkable tile; the battle waits for them', () => {
  const h = arena();
  h.step();
  const waits = [], offs = [];
  for (const [key, pos] of [['enemy_1197_sfshu', [10, 7]], ['enemy_1197_sfshu_2', [10, 9]], ['enemy_1207_sfji', [11, 8]], ['enemy_1195_sfyin', [9, 8]]]) {
    const e = put(h, key, pos);
    const child = E[key].talents.bbStr['DeadSpawn.enemy_key'];
    const x0 = e.x, y0 = e.y, t0 = h.b.time;
    const before = new Set(alive(h, child));
    killed(h, e, null);
    assert.equal(alive(h, child).filter((c) => !before.has(c)).length, 0, `${key}: none at the knock-out itself — each child waits Range(0, 0.7) s (enemy_dead_spawn _useRandomDelay; archetypes.js deadSpawnSpot; docs/rules/sim.md 「사망 소환물의 자리」)`);
    const seen = new Map();
    while (h.b.time < t0 + DEAD_SPAWN_WAIT) {
      h.step();
      for (const c of alive(h, child)) if (!before.has(c) && !seen.has(c)) seen.set(c, h.b.time - t0);
    }
    assert.ok(seen.size >= 1, `${key}: its children came`);
    for (const [c, t] of seen) {
      assert.ok(t <= 0.7 + 2 * h.TICK, `${key}: came ${t} s after (Range(0, 0.7))`);
      assert.ok(Math.abs(c.x - x0) <= 0.5 + 1e-9 && Math.abs(c.y - y0) <= 0.5 + 1e-9, `${key}: (${c.x}, ${c.y}) within 0.5 of (${x0}, ${y0})`);
      assert.ok(h.b.grid.groundPassable(Math.round(c.y), Math.round(c.x), true), `${key}: on a walkable tile`);
      waits.push(t);
      offs.push(Math.hypot(c.x - x0, c.y - y0));
    }
  }
  assert.ok(new Set(waits.map((t) => t.toFixed(3))).size > 3, `random waits, not all at once: ${waits}`);
  assert.ok(offs.some((d) => d > 0.25), `scattered, not 0.2 apart in a row: ${offs}`);
  // the battle does not end on the host's death while its children are still to come
  const h2 = arena();
  h2.step();
  const e = put(h2, 'enemy_1195_sfyin', [10, 7]);
  killed(h2, e, null);
  assert.ok(h2.b._hasPendingEnemySchedules(), 'the pending spawns hold the battle');
});

for (const key of ['enemy_1207_sfji', 'enemy_1207_sfji_2']) {
  // PRTS 天赋 "攻击力+X%，持有4个【断刃】 / 每次成功攻击后消耗1个【断刃】，攻击结束时若已耗尽【断刃】，则立刻切换为无断刃模式并失去攻击力
  // 加成" (popup: "清空当次攻击间隔" — it attacks again at once: since 0.2.0 its next swing starts at once and strikes at the
  // clip's damage frame, ai.js attackWindup — since 2026-10-10 once the swing of the 4th attack has played out: the client's
  // attack ability is ready only when its cooldown is over AND its cast has ended); GitHub #107: until 0.2.0 each attack
  // stacked another layer
  test(`${nm(key)}: one ATK layer while it holds a blade, gone as the 4th attack ends (whose swing is followed at once by the next swing); unspent blades become 矛头 on death (at least 1)`, () => {
    const per = tb(key, 'Atkup.atk') ?? tb(key, 'AtkUp.atk'), cnt = tb(key, 'DeadSpawn.cnt');
    const h = arena({ units: [{ chessId: 't_wall', row: 9, col: 5 }] });
    h.step();
    const e = put(h, key, [9, 5]);
    const base = e.base.atk;
    approx(e.s.atk, base * (1 + per), 1e-6, 'holding 4 blades: one layer from the spawn');
    h.runUntil(() => e.stats.attacks >= 2, 20);
    approx(e.s.atk, base * (1 + per), 1e-6, 'two blades spent: still one layer (never stacked)');
    h.runUntil(() => e.stats.attacks >= cnt, 20);
    const tLast = h.b.time;
    approx(e.s.atk, base * (1 + per), 1e-6, 'the last blade spent: the layer stays to the end of that swing');
    const wind = attackWindup(e), rest = attackStand(e).rest;
    assert.ok(wind > 0 && h.runUntil(() => e.stats.attacks >= cnt + 1, rest + wind + 0.2), 'the mode switch clears the attack interval: the next swing at once');
    assert.ok(Math.abs(h.b.time - tLast - rest - wind) <= 3 * h.TICK, `${h.b.time - tLast} s after the 4th attack: the rest of its swing (${rest} s) and the next wind-up (${wind} s)`);
    assert.ok(h.b.time - tLast < e.s.interval - 0.5);
    approx(e.s.atk, base, 1e-6, '无断刃模式, no bonus (ON_ABILITY_FINISH of the last blade\'s attack)');
    const child = E[key].talents.bbStr['DeadSpawn.enemy_key'];
    killed(h, e, null);
    h.run(DEAD_SPAWN_WAIT);
    assert.equal(alive(h, child).length, 1, 'no blade left: still one 矛头');
    // killed after two attacks: the two unspent blades; untouched: all four
    const h2 = arena({ units: [{ chessId: 't_wall', row: 9, col: 5 }] });
    h2.step();
    const e2 = put(h2, key, [9, 5]);
    h2.runUntil(() => e2.stats.attacks >= 2, 20);
    killed(h2, e2, null);
    h2.run(DEAD_SPAWN_WAIT);
    assert.equal(alive(h2, child).length, cnt + tb(key, 'DeadSpawn.cnt_add') * 2);
    const h3 = arena();
    h3.step();
    const e3 = put(h3, key, [10, 7]);
    killed(h3, e3, null);
    h3.run(DEAD_SPAWN_WAIT);
    assert.equal(alive(h3, child).length, cnt);
  });
}

for (const key of ['enemy_1209_sfden', 'enemy_1209_sfden_2']) {
  // PRTS 清明 / 堂皇 辉光照耀 "使【范围隐匿】生效3s" = the talent's InvisibleShield.duration (清明's skill blackboard says 5 — used
  // until 0.1.3)
  test(`${nm(key)}: InvisibleShield veils nearby enemies (stealth) for the talent's ${tb(key, 'InvisibleShield.duration')} s`, () => {
    const h = arena();
    h.step();
    const e = put(h, key, [10, 7]);
    const o = put(h, 'enemy_1007_slime', [10, 6]);
    const s = skb(key, 'InvisibleShield');
    assert.equal(tb(key, 'InvisibleShield.duration'), 3);
    h.run(s.initCooldown + 0.1);
    assert.ok(!o.s.flags.stealth, 'not before the cast reaches its Skill clip\'s attack event');
    h.run(strikeOf(e, 'InvisibleShield'));
    assert.ok(o.s.flags.stealth);
    h.run(3 - 0.3);
    assert.ok(o.s.flags.stealth, 'still veiled at 2.8 s');
    h.run(0.4);
    assert.ok(!o.s.flags.stealth, 'gone after 3 s');
  });
}

for (const key of ['enemy_1203_sfhu', 'enemy_1203_sfhu_2']) {
  // PRTS 烹泉 / 沏虹 天赋: "死亡爆炸（爆炸半径1.25，造成攻击力100%法术溅射伤害并施加15s【烹泉减益】…不可对空）", 【烹泉减益】 "可叠加，每层
  // 持续时间和效果独立计算"; "普通攻击对目标对及目标周围半径1.0范围内的所有我方单位造成法术普通伤害" (0.1.3: the blast took the attack
  // radius 2 and left a steam zone; the attack hit its target only)
  test(`${nm(key)}: death spawns 4 茶器; the blast (r 1.25, ATK arts) gives each unit hit one ${tb(key, 'DeadBoom.duration')} s layer of ASPD ${tb(key, 'DeadBoom.attack_speed')}; its attacks splash r 1.0`, () => {
    // t_gun deploys last (column 6, below t_wall): the attack's target, t_wall2 and t_wall within 1.0 of it
    const h = arena({ units: [{ chessId: 't_gun', row: 10, col: 6 }, { chessId: 't_wall', row: 11, col: 6 }, { chessId: 't_wall2', row: 10, col: 5 }], hooks: ['damaged'], captureNoisy: true });
    h.step();
    const e = put(h, key, [10, 7]);
    h.runUntil(() => h.hooksOf('damaged').some((c) => c.source === e && c.dmg.isAttack), 10);
    h.run(0.6);
    const tgt = h.hooksOf('damaged').find((c) => c.source === e && c.dmg.isAttack).target;
    const near = h.allies().filter((u) => u !== tgt && Math.hypot(u.x - tgt.x, u.y - tgt.y) <= 1 + 1e-6);
    const splashed = h.hooksOf('damaged').filter((c) => c.source === e && !c.dmg.isAttack && c.dmg.tags.includes('splash')).map((c) => c.target);
    assert.ok(near.length >= 1, 'a unit within 1.0 of the target');
    for (const u of near) assert.ok(splashed.includes(u), `${u.defId} splashed`);
    for (const u of splashed) assert.ok(Math.hypot(u.x - tgt.x, u.y - tgt.y) <= 1 + 1e-6, 'only within 1.0');
    approx(h.hooksOf('damaged').find((c) => c.source === e && !c.dmg.isAttack).amount, e.s.atk, 1e-6, 'arts, 100 % (RES 0)');
    const atk = e.s.atk;
    const taken0 = new Map(h.allies().map((u) => [u, u.stats.taken]));
    killed(h, e, null);
    assert.equal(alive(h, E[key].talents.bbStr['DeadSpawn.enemy_key']).length, 0, 'the 茶器 come up to 0.7 s later');
    const g = h.unit('t_gun'), w = h.unit('t_wall'), w2 = h.unit('t_wall2');
    approx(g.stats.taken - taken0.get(g), atk, 1e-6, '1.0 away: blasted');
    assert.equal(w2.stats.taken - taken0.get(w2), 0, '2.0 away: outside 1.25');
    assert.equal(w.stats.taken - taken0.get(w), 0, '√2 away: outside 1.25');
    approx(g.s.aspd, 100 + tb(key, 'DeadBoom.attack_speed'));
    assert.equal(w.s.aspd, 100);
    h.run(tb(key, 'DeadBoom.duration') - 0.5);
    assert.equal(alive(h, E[key].talents.bbStr['DeadSpawn.enemy_key']).length, tb(key, 'DeadSpawn.cnt'));
    approx(g.s.aspd, 100 + tb(key, 'DeadBoom.attack_speed'), 1e-6, 'one layer for 15 s');
    h.run(1);
    assert.equal(g.s.aspd, 100);
  });
}

for (const key of ['enemy_1288_duskls', 'enemy_1288_duskls_2', 'enemy_1292_duskld']) {
  test(`${nm(key)}: knocked out ⇒ ${HUSK_REBIRTH} s 重生, its 1 s born clip, then a walking, disarmed, 隐匿 ember needing ${tb(key, 'Revive[Trigger].prop_max_hp')} hits; full HP again ${tb(key, 'Revive[Trigger].interval')} + ${HUSK_REBIRTH} s after the 重生`, () => {
    const h = arena({ units: [{ chessId: 't_gun', row: 12, col: 3 }] });
    h.step();
    const e = put(h, key, [10, 7]);
    const max = e.s.maxHp;
    killed(h, e, h.unit('t_gun'));
    assert.ok(e.alive);
    assert.equal(e.s.maxHp, tb(key, 'Revive[Trigger].prop_max_hp'));
    assert.ok(e.s.flags.invulnerable && e.s.flags.unblockable && e.s.flags.noMove, '重生');
    h.run(HUSK_REBIRTH + 0.05);
    const born = E[key].skillCast.bornanim.dur, iv = tb(key, 'Revive[Trigger].interval');
    assert.ok(e.s.flags.stealth && e.s.flags.disarm && e.profile.noAttack, '余烬: 隐匿, 缴械');
    assert.ok(e.s.flags.invulnerable && e.s.flags.unblockable && e.s.flags.noMove, 'its born clip (Skills/BornAnim): guarded, standing');
    h.run(born);
    assert.ok(!e.s.flags.invulnerable && !e.s.flags.unblockable && !e.s.flags.noMove, 'blockable, walks');
    h.run(iv - born);
    assert.ok(e.s.maxHp < max && e.s.flags.invulnerable && e.s.flags.noMove, 'its second 重生');
    h.run(HUSK_REBIRTH);
    assert.equal(e.s.maxHp, max);
    assert.equal(e.hp, max);
    assert.ok(!e.s.flags.stealth);
    // an ember hit N times dies for good
    killed(h, e, null);
    h.run(HUSK_REBIRTH + born + 0.05);
    for (let i = 0; i < tb(key, 'Revive[Trigger].prop_max_hp'); i++) h.b.dealDamage(null, e, { amount: 1, type: 'arts' });
    assert.ok(!e.alive);
  });
}

test(`${nm('enemy_9010_acpupp')}: knocked out ⇒ an unblockable 15-hit 傀儡 that walks on and revives, and nearby enemies get a 5-hit shield`, () => {
  const h = arena();
  h.step();
  const e = put(h, 'enemy_9010_acpupp', [10, 7]);
  const o = put(h, 'enemy_1007_slime', [10, 6]);
  killed(h, e, null);
  assert.ok(e.alive);
  assert.equal(e.s.maxHp, tb('enemy_9010_acpupp', 'Revive[Trigger].prop_max_hp'));
  h.run(HUSK_REBIRTH + 0.05);
  assert.ok(e.s.flags.unblockable && e.s.flags.disarm && !e.s.flags.stealth && !e.s.flags.noMove, '傀儡: 不可被阻挡, not stealthed');
  const hp = o.hp;
  for (let i = 0; i < tb('enemy_9010_acpupp', 'Aura.max_damage_block_cnt'); i++) h.b.dealDamage(null, o, { amount: 100, type: 'phys' });
  assert.equal(o.hp, hp, 'shield negates the hits');
  h.b.dealDamage(null, o, { amount: 100, type: 'phys' });
  assert.ok(o.hp < hp);
  h.run(tb('enemy_9010_acpupp', 'Revive[Trigger].interval') + HUSK_REBIRTH + 0.1);
  assert.equal(e.hp, E.enemy_9010_acpupp.stats.maxHp);
  assert.ok(!e.s.flags.unblockable);
});

// ---------------------------------------------------------------------------------------------------------------
// ELEMENT 元素 (element damage = ATK × ep_damage_ratio per attack hit)

const EP = [
  ['enemy_1148_dssbr', 'neural', 'epdamage.attack@ep_damage_ratio'], ['enemy_1148_dssbr_2', 'neural', 'epdamage.attack@ep_damage_ratio'],
  ['enemy_1305_mhslim', 'burn', 'EpDamage.attack@ep_damage_ratio'], ['enemy_1305_mhslim_2', 'burn', 'EpDamage.attack@ep_damage_ratio'],
  ['enemy_2021_syfish', EROSION, 'EpDamage.attack@ep_damage_ratio'], ['enemy_1229_darmy', 'apoptosis', 'epdamage.attack@ep_damage_ratio'],
  ['enemy_1229_darmy_2', 'apoptosis', 'epdamage.attack@ep_damage_ratio'], ['enemy_2009_csaudc', 'neural', 'combat.attack@ep_damage_ratio'],
  ['enemy_10094_crstf', 'neural', 'ep.ep_damage_ratio'], ['enemy_10098_crhro', 'neural', 'inside.attack@ep_damage_ratio'],
  ['enemy_10099_crvln', 'neural', 'inside.attack@ep_damage_ratio'], ['enemy_1183_mlasrt', EROSION, 'EpDamage.attack@ep_damage_ratio'],
];
for (const [key, el, k] of EP) {
  test(`${nm(key)}: attacks add ATK×${tb(key, k)} ${el === EROSION ? '侵蚀 (erosion)' : el} to the target's gauge`, () => {
    const h = arena({ units: [{ chessId: 't_wall', row: 9, col: 5 }] });
    h.step();
    const e = put(h, key, [9, 5]);
    h.runUntil(() => e.stats.attacks >= 1, 20);
    h.run(0.6);   // projectile flight
    approx(h.unit('t_wall').elem[el], e.s.atk * tb(key, k) * e.stats.attacks, 1e-6, key);
  });
}

test('侵蚀 burst: 1000 erosion permanently lowers DEF by 100 and deals 800 physical damage (official term)', () => {
  const h = arena({ units: [{ chessId: 't_wall', row: 9, col: 5 }] });
  h.step();
  const w = h.unit('t_wall');
  const src = put(h, 'enemy_2021_syfish', [11, 8]);
  h.b.addBuff(w, { key: 'test:def', mods: { defFlat: 300 } });
  const hp = w.hp;
  enemiesMod.elem(h.b, src, w, 'erosion', 1000);
  h.step(2);
  assert.ok(!w.findBuff('apoptosisBurst'));
  assert.equal(w.s.def, 300 - EROSION_BURST.defDown);
  approx(hp - w.hp, EROSION_BURST.physDamage - (300 - EROSION_BURST.defDown), 1e-6);
});

test(`${nm('enemy_1158_divman')}: in deep water ATK +Swim.atk and stealth; immune to the deep-water damage`, () => {
  const rows = { 10: '##hddddrrrfrrrrrrrf##' };
  const h = arena({ flat: { rows } });
  h.step();
  const e = put(h, 'enemy_1158_divman', [10, 4]);
  const dry = put(h, 'enemy_1158_divman', [11, 7]);
  h.run(0.5);
  approx(e.s.atk, dry.s.atk * (1 + tb('enemy_1158_divman', 'Swim.atk')));
  assert.ok(e.s.flags.stealth && !dry.s.flags.stealth);
  // 免疫水蚀: devices.js' deep-water tick (tag 'deepsea'); 环境伤害 ('terrain', e.g. 活性源石) still lands
  h.b.dealDamage(null, e, { amount: 40, type: 'true', canDodge: false, sourceless: true, noSp: true, tags: ['dot', 'periodic', 'deepsea'] });
  assert.equal(e.hp, e.s.maxHp);
  h.b.dealDamage(null, e, { amount: 40, type: 'true', tags: ['terrain'] });
  assert.equal(e.hp, e.s.maxHp - 40);
});

for (const key of ['enemy_1160_hvyslr', 'enemy_1160_hvyslr_2']) {
  // enemy SP +1 per attack: spCost 3 ⇒ "攻击3次后，下一次攻击" = the 4th (the official 粉碎攻坚手 text pins spCost 2 ⇒ 3rd)
  test(`${nm(key)}: after ${skb(key, 'stuncombat').spCost} attacks the next one stuns its blocker (${skb(key, 'stuncombat').bb.stun} s); loses Drown.damage HP/s in deep water`, () => {
    const h = arena({ units: [{ chessId: 't_wall', row: 9, col: 5 }], hooks: ['statusApplied'], flat: { rows: { 11: '##hddddrrrfrrrrrrrf##' } } });
    h.step();
    const e = put(h, key, [9, 5]);
    const n = skb(key, 'stuncombat').spCost + 1;
    assert.equal(enemiesMod.nthOf(e.mem.ab.sk.stuncombat), n);
    h.runUntil(() => e.stats.attacks >= n - 1, 60);
    assert.equal(statuses(h, h.unit('t_wall').id, 'stun').length, 0);
    h.runUntil(() => e.stats.attacks >= n, 30);
    const st = statuses(h, h.unit('t_wall').id, 'stun');
    assert.equal(st.length, 1);
    approx(st[0].duration, skb(key, 'stuncombat').bb.stun);
    const wet = put(h, key, [11, 4]);
    h.run(1);
    approx(wet.s.maxHp - wet.hp, tb(key, 'Drown.damage'), 0.02);
  });
}

test(`${nm('enemy_1160_hvyslr')}: silenced, its stun attack (SILENCE-flagged) never comes`, () => {
  const h = arena({ units: [{ chessId: 't_wall', row: 9, col: 5 }], hooks: ['statusApplied'] });
  h.step();
  const e = put(h, 'enemy_1160_hvyslr', [9, 5]);
  h.b.applyStatus(e, 'silence', { duration: 60 });
  h.runUntil(() => e.stats.attacks >= 8, 60);
  assert.equal(statuses(h, h.unit('t_wall').id, 'stun').length, 0);
});

for (const key of ['enemy_1161_tidmag', 'enemy_1161_tidmag_2', 'enemy_1162_magmot']) {
  test(`${nm(key)}: attack hits the target and the 4 neighbouring tiles, adding erosion to each`, () => {
    const h = arena({ units: [{ chessId: 't_wall', row: 9, col: 5 }, { chessId: 't_wall2', row: 10, col: 5 }, { chessId: 't_wall3', row: 11, col: 5 }] });
    h.step();
    const e = put(h, key, [9, 5]);
    h.runUntil(() => e.stats.attacks >= 1, 20);
    h.run(0.6);
    // one shot at its target: the neighbours are hit where it lands, not shot at (their own 'atk' drew the cross hit on each)
    assert.equal(h.eventsOf('atk').filter((x) => x[1] === e.id).length, 1, 'one attack event per attack');
    assert.ok(h.unit('t_wall2').stats.taken > 0, 'the neighbour takes the attack');
    const ratio = tb(key, 'EpDamage.attack@ep_damage_ratio');
    approx(h.unit('t_wall2').elem[EROSION], e.s.atk * ratio);
    assert.equal(h.unit('t_wall3').stats.taken, 0, 'two tiles away: not hit');
  });
}

test(`${nm('enemy_1162_magmot')}: its 控潮术师 comes 0.8 s after the knock-out, exactly where the boat fell; the battle waits for it`, () => {
  const h = arena();
  h.step();
  const e = put(h, 'enemy_1162_magmot', [9.3, 5.2]);
  const x0 = e.x, y0 = e.y, t0 = h.b.time;
  killed(h, e, null);
  const why = '(enemy_magmot_summon: SummonEnemiesFollowMyRoute `_onlySummonOneInTheSamePlace` = the host mapPosition with ignoreOffset, the prefab blackboard `delay` 0.8; element.js magmotSummon; docs/rules/sim.md 「사망 소환물의 자리」)';
  assert.equal(alive(h, 'enemy_1161_tidmag').length, 0, `none at the knock-out itself ${why}`);
  assert.ok(h.b._hasPendingEnemySchedules(), 'the pending spawn holds the battle');
  let at = null;
  while (h.b.time < t0 + 1.2 && at == null) { h.step(); if (alive(h, 'enemy_1161_tidmag').length) at = h.b.time - t0; }
  assert.ok(at != null && Math.abs(at - 0.8) <= 2 * h.TICK, `came ${at} s after ${why}`);
  const [c] = alive(h, 'enemy_1161_tidmag');
  assert.equal(alive(h, 'enemy_1161_tidmag').length, 1, 'one');
  approx(c.x, x0, 1e-9, `x: the boat's own spot, not a tile centre or jittered ${why}`);
  approx(c.y, y0, 1e-9, `y ${why}`);
  // a leak is no knock-out: nothing comes
  const h2 = arena();
  h2.step();
  const e2 = put(h2, 'enemy_1162_magmot', [9, 5]);
  h2.b.leak(e2);
  h2.run(1.5);
  assert.equal(alive(h2, 'enemy_1161_tidmag').length, 0, 'no summon on a leak');
});

test(`${nm('enemy_2025_syufo')}: 近地悬浮 — unblockable, immune to melee attacks; erosion on hit`, () => {
  const h = arena({ units: [{ chessId: 't_blade', row: 10, col: 6 }, { chessId: 't_gun', row: 12, col: 3 }] });
  h.step();
  const e = put(h, 'enemy_2025_syufo', [10, 6]);
  assert.ok(e.s.flags.unblockable);
  h.run(3);
  assert.ok(!e.blockedBy);
  assert.equal(h.unit('t_blade').stats.dmg, 0);
  assert.ok(h.unit('t_gun').stats.dmg > 0);
  put(h, 'enemy_1007_slime', [10, 7]);
  h.run(3);
  assert.ok(h.unit('t_blade').stats.dmg > 0, 'the melee operator hits another enemy instead');
  assert.ok(h.unit('t_blade').elem[EROSION] > 0 || h.unit('t_gun').elem[EROSION] > 0);
});

test(`${nm('enemy_1275_dwlock_2')}: apoptosis on hit; DeathEye channels arts damage then bursts apoptosis ATK×2 on the group`, () => {
  const h = arena({ units: [{ chessId: 't_wall', row: 9, col: 5 }, { chessId: 't_wall2', row: 10, col: 5 }] });
  h.step();
  const e = put(h, 'enemy_1275_dwlock_2', [9, 7]);
  const s = skb('enemy_1275_dwlock_2', 'DeathEye');
  h.run(s.initCooldown + e.s.interval + s.bb.hit_duration + 1);   // cast at its first attack slot once ready (onSkillSlot)
  assert.ok(h.eventsOf('fx').some((f) => f[1] === 'beam' && f[4].kind === 'deathEye'));
  const w2 = h.unit('t_wall2');
  assert.ok(w2.elem.apoptosis >= e.s.atk * s.bb.ep_damage_ratio - 1e-6 || w2.findBuff('apoptosisBurst'));
});

for (const key of ['enemy_1439_dslntf', 'enemy_1439_dslntf_2']) {
  test(`${nm(key)}: first damage ⇒ combat state (move ×${tb(key, '0.move_speed')}) and a neural pulse around it every s`, () => {
    const h = arena({ units: [{ chessId: 't_wall', row: 10, col: 5 }] });
    h.step();
    const e = put(h, key, [10, 7], { move: true });
    const v0 = e.s.moveSpeed;
    h.b.dealDamage(null, e, { amount: 1, type: 'true' });
    approx(e.s.moveSpeed, v0 * tb(key, '0.move_speed'));
    h.run(1.05);
    approx(h.unit('t_wall').elem.neural, e.s.atk * tb(key, '1.ep_damage_ratio'), 1e-6);
  });
}

test(`${nm('enemy_9007_acelem')}: harder to target (taunt −1); parasitises its blocker (arts/s, element damage taken ×)`, () => {
  const h = arena({ units: [{ chessId: 't_wall', row: 9, col: 5 }] });
  h.step();
  const e = put(h, 'enemy_9007_acelem', [9, 5]);
  assert.equal(e.s.taunt, -1);
  const w = h.unit('t_wall');
  // its Combat cast plays the 1.2 s clip Parasitic, which has no OnAttack event: it lands at the clip's end
  h.run(1.1);
  assert.ok(e.blockedBy === w && !w.findBuff('ab:parasite'), 'blocked, still casting');
  h.run(0.2);
  assert.ok(w.findBuff('ab:parasite'), 'the cast lands');
  h.run(2.4);
  // "受到的元素损伤提高至130%": an elementHit multiplier on the host's gauge fills (SIM.md §7.2), not the elemTakenMul mod
  assert.equal(w.s.elemTakenMul, 1);
  const n0 = w.elem.neural;
  h.b.dealDamage(null, w, { type: 'element', element: 'neural', amount: 100 });
  approx(w.elem.neural - n0, 100 * tb('enemy_9007_acelem', '1.ep_damage_scale'), 1e-9);
  approx(w.stats.taken, 2 * e.s.atk * tb('enemy_9007_acelem', '1.atk_scale'), 1e-6);
  killed(h, e, null);
  // to_parasitic's trigger finishes it once its source is dead: the end comes at the host's buff tick, not at the death
  // (docs/rules/sim.md 「버프 끝 표시와 다음 버프 검사」)
  assert.ok(w.findBuff('ab:parasite'), 'still attached at the death itself');
  h.step();
  assert.ok(!w.findBuff('ab:parasite') && !w.findBuff('ab:parasiteCheck'), 'over at the host\'s next buff tick');
});

test(`${nm('enemy_9007_acelem')}: the Combat cast runs on when the block is lost (the COMBAT state waits while it casts); a stun interrupts it`, () => {
  let h = arena({ units: [{ chessId: 't_wall', row: 9, col: 5 }] });
  h.step();
  let e = put(h, 'enemy_9007_acelem', [9, 5]);
  let w = h.unit('t_wall');
  h.run(0.6);
  assert.ok(e.blockedBy === w && !w.findBuff('ab:parasite'), 'blocked, casting');
  h.b.addBuff(w, { key: 't:noBlock', flags: { noBlock: true } });
  h.b._unblock(e);
  h.run(0.2);
  assert.equal(e.blockedBy, null, 'no longer blocked');
  h.run(0.5);
  assert.ok(w.findBuff('ab:parasite'), 'the cast lands on the operator it started on, 1.2 s after the block');
  h.run(0.3);
  assert.ok(!w.findBuff('ab:parasite'), 'the block check ends the attachment');
  // a stun mid-cast: the state switches and the cast is interrupted; blocked again after it, a new cast takes the whole clip
  h = arena({ units: [{ chessId: 't_wall', row: 9, col: 5 }] });
  h.step();
  e = put(h, 'enemy_9007_acelem', [9, 5]);
  w = h.unit('t_wall');
  h.run(0.6);
  h.b.applyStatus(e, 'stun', { duration: 0.5 });
  h.run(1.0);
  assert.ok(e.blockedBy === w && !w.findBuff('ab:parasite'), 'no attachment at the first clip\'s end');
  h.run(1.0);
  assert.ok(w.findBuff('ab:parasite'), 'the new cast lands');
  checkInvariants(h.b);
});

test(`${nm('enemy_9007_acelem')}: attaching from contact blinks to the blocker's tile centre`, () => {
  const h = arena({ units: [{ chessId: 't_wall', row: 9, col: 5 }] });
  h.step();
  const e = put(h, 'enemy_9007_acelem', [9, 7], {
    move: true, route: { motion: 'WALK', start: [9, 7], end: [9, 2], checkpoints: [] },
  });
  const host = h.unit('t_wall');
  let blockedAt = null, freed = false;
  // (it attaches in the coroutine turn, before the units of this step: its host may block it again in the same step)
  const unblock = h.b._unblock.bind(h.b);
  h.b._unblock = (x, ...rest) => { const r = unblock(x, ...rest); if (x === e) freed = e.blockedBy === null; return r; };
  assert.ok(h.runUntil(() => { if (blockedAt == null && e.blockedBy === host) blockedAt = h.b.time; return !!host.findBuff('ab:parasite'); }, 15), 'the approaching enemy attaches');
  approx(h.b.time - blockedAt, 1.2, 0.03, 'a clip Parasitic after the block');
  // the blink (Enemy.Blink) lets it go — the block slide ends — and its host's next search blocks it again on its centre
  assert.ok(freed, 'the blink releases the block');
  assert.equal(e.blockMove, null, 'and ends the block slide');
  h.run(0.15);
  assert.equal(e.blockedBy, host, 'blocked again by the host');
  assert.equal(e.x, host.tileC, 'enemy moves to the host tile centre on attachment');
  assert.equal(e.y, host.tileR);
  assert.ok(e.s.flags.selfBound && e.s.flags.noMove, 'attachment holds 自缚');
  const blink = h.eventsOf('fx').find((fx) => fx[1] === 'teleport' && fx[4].id === e.id);
  assert.ok(blink && blink[4].fromX > host.tileC, 'the blink starts at the contact point');
  assert.equal(blink[4].kind, 'parasite', 'only this attachment effect marks a short position cut');
  assert.deepEqual(blink.slice(2, 4), [host.tileC, host.tileR]);
  assert.equal(e.form, 'parasitic', 'the client prefab\'s mode Parasitic while attached');
  assert.equal(blink[4].form, 'parasitic', 'the blink carries the form (render/units.js FORMS)');
  h.b.retreat(host, { reason: 'test' });
  h.run(0.3);
  assert.ok(!e.s.flags.selfBound && !e.s.flags.noMove, 'attachment state ends after the block is released');
  assert.equal(e.form, 'detached', 'back to mode Default, its Reborn playing Start once (render/units.js FORMS)');
  assert.ok(h.eventsOf('fx').some((fx) => fx[1] === 'phase' && fx[4].id === e.id && fx[4].kind === 'detached' && fx[4].form === 'detached'));
  assert.ok(e.x < host.tileC, 'the enemy resumes its route from the host tile');
  checkInvariants(h.b);
});

test(`${nm('enemy_9007_acelem')}: a failed blink creates no block check — the attachment outlives the block and ends as the host leaves`, () => {
  const h = arena({ units: [{ chessId: 't_wall', row: 9, col: 5 }] });
  h.step();
  const e = put(h, 'enemy_9007_acelem', [9, 5]);
  const host = h.unit('t_wall');
  e.x = 5.6;
  // a tile its motion cannot pass: Enemy.Blink returns false and to_parasitic's action list stops before check_block
  h.b.grid.setObstacle(host.tileR, host.tileC, true);
  h.run(1.3);
  assert.ok(host.findBuff('ab:parasite'), 'attached');
  approx(e.x, 5.6, 1e-9, 'where it stands');
  assert.equal(e.blockedBy, host, 'still blocked: no blink released it');
  h.b.addBuff(host, { key: 't:noBlock', flags: { noBlock: true } });
  h.b._unblock(e);
  h.run(1);
  assert.equal(e.blockedBy, null);
  assert.ok(host.findBuff('ab:parasite') && e.s.flags.noMove, 'no block check: the attachment and 自缚 stay');
  h.b.retreat(host, { reason: 'test' });
  h.step();
  assert.ok(!e.s.flags.noMove && e.form === 'detached', 'the host leaving the field ends it on the spot');
  checkInvariants(h.b);
});

test(`${nm('enemy_9007_acelem')}: the host retreating ends the attachment on the spot, not at the next block check`, () => {
  const h = arena({ units: [{ chessId: 't_wall', row: 9, col: 5 }] });
  h.step();
  const e = put(h, 'enemy_9007_acelem', [9, 5]);
  const host = h.unit('t_wall');
  h.run(1.5);
  assert.ok(host.findBuff('ab:parasite') && e.s.flags.selfBound, 'attached');
  h.b.retreat(host, { reason: 'test' });
  assert.ok(!e.s.flags.selfBound && e.form === 'detached', 'Entity.OnFinish clears the host\'s buffs: to_parasitic finishes at once');
  checkInvariants(h.b);
});

// official client (enemy_acelem[to_parasitic] ON_BUFF_FINISH → TriggerAbility Reborn, `_castDirectly` off: the ability's own
// CastToTarget, no state of the enemy's; its ON_CAST_END acelem_reborn restarts the state machine — docs/rules/sim.md
// 「버프 끝 표시와 다음 버프 검사」 적 키트): it does not stand for the clip Start, but a Combat cast begun during it is cut as it
// ends and begins again. Until 2026-12-12 a block right after the end attached it again 1.2 s later.
test(`${nm('enemy_9007_acelem')}: after an attachment ends, a cast on a new block during Reborn's Start is cut as Reborn ends and begins again`, () => {
  const h = arena({ units: [{ chessId: 't_wall', row: 9, col: 5 }] });
  h.step();
  const e = put(h, 'enemy_9007_acelem', [9, 5]);
  const host = h.unit('t_wall');
  h.run(1.5);
  assert.ok(host.findBuff('ab:parasite'), 'attached');
  h.b.addBuff(host, { key: 't:noBlock', flags: { noBlock: true } });
  h.b._unblock(e);
  h.runUntil(() => e.form === 'detached', 2);
  const t0 = h.b.time;
  h.b.removeBuff(host, 't:noBlock');   // blocked again at once
  h.runUntil(() => host.findBuff('ab:parasite'), 5);
  const t = h.b.time - t0;
  assert.ok(Math.abs(t - 2.2) < 0.15, `attached again ${t} s after the end: Reborn's 1 s, then the whole 1.2 s cast`);
  checkInvariants(h.b);
});

test(`${nm('enemy_9007_acelem')} through the real match path (Match board → buildBattleSpec → createBattleFromSpec): it attaches on its blocker's tile centre and stays there`, async () => {
  const { makeMatch, give } = await import('../match/harness.js');
  const { buildBattleSpec, createBattleFromSpec } = await import('../../server/sim/spec.js');
  const mh = makeMatch({ mode: 'solo', difficulty: 'NORMAL', humans: 1, seed: 11 }).start();
  mh.toPrep(3);
  const m = mh.m, ps = mh.ps('p_0');
  for (const p of [...ps.board.values(), ...ps.hand.filter(Boolean)]) if (p.kind === 'chess') ps.returnCopies(p);
  ps.board.clear(); ps.hand.fill(null); ps.recompute();
  give(m, ps, 'chess_char_1_02_a', 'board', [9, 6]);   // 角峰, on the route
  const spec = buildBattleSpec({ ...m._normalOpts(ps), battleId: 'parasite', fieldId: 'n:p_0', kind: 'normal', content: m.battleContent, timeLimit: 60,
    // a late enemy keeps the field open
    spawns: [{ time: 0, enemyKey: 'enemy_9007_acelem', routeIndex: 0, count: 1, interval: 0, pos: [9, 8] },
      { time: 500, enemyKey: 'enemy_9007_acelem', routeIndex: 0, count: 1, interval: 0, pos: [9, 8] }],
    routes: [{ motion: 'WALK', start: [9, 8], end: [9, 1], checkpoints: [] }] });
  const b = createBattleFromSpec(JSON.parse(JSON.stringify(spec)), m.ds);
  b.start();
  const u = b.allyUnits.find((x) => x.kind === 'op');
  const fx = [];
  for (let i = 0; i < 600 && !u.findBuff('ab:parasite'); i++) { b.step(); fx.push(...b.drainEvents().filter((x) => x[0] === 'fx')); }
  for (let i = 0; i < 4; i++) { b.step(); fx.push(...b.drainEvents().filter((x) => x[0] === 'fx')); }   // the host's next search
  const e = b.units.find((x) => x.defId === 'enemy_9007_acelem' && x.alive);
  assert.ok(u.findBuff('ab:parasite') && e.blockedBy === u, 'blocked by 角峰, it attaches');
  assert.ok(e.x === u.tileC && e.y === u.tileR, `on its blocker's tile centre (${e.x}, ${e.y})`);
  assert.ok(e.s.flags.noMove && e.s.flags.selfBound, '自缚 while attached');
  const blink = fx.find((x) => x[1] === 'teleport' && x[4].id === e.id);
  assert.ok(blink && blink[4].kind === 'parasite' && blink[4].fromX > u.tileC && blink[4].fromX - u.tileC < 1, 'a short blink from the contact point');
  const hp0 = u.hp;
  for (let i = 0; i < 90; i++) b.step();
  assert.ok(e.x === u.tileC && e.y === u.tileR && u.hp < hp0, 'it stays on the tile and keeps hurting its host');
  b.retreat(u, { reason: 'test' });
  for (let i = 0; i < 60; i++) b.step();
  assert.ok(!e.s.flags.noMove && !e.s.flags.selfBound && Math.abs(e.x - u.tileC) + Math.abs(e.y - u.tileR) > 0.2, 'the block over, it walks its route on');
  assert.deepEqual(b.errors.map((x) => x.error?.message), []);
  m.dispose?.();
});

test(`${nm('enemy_10067_ftsjc')} + ${nm('enemy_10065_ftzlc')}: ATK ramps until the first attack (AoE arts + burn); ignites 卷心籽, whose ignited death blasts`, () => {
  const h = arena({ units: [{ chessId: 't_wall', row: 9, col: 5 }, { chessId: 't_wall2', row: 10, col: 5 }] });
  h.step();
  const cab0 = put(h, 'enemy_10065_ftzlc', [11, 8]);
  killed(h, cab0, null);                                       // not ignited: no blast
  h.run(0.5);
  assert.equal(h.unit('t_wall2').stats.taken, 0);
  const v = put(h, 'enemy_10067_ftsjc', [10, 8]);
  const base = v.s.atk;
  h.run(10);
  approx(v.s.atk, base * (1 + tb('enemy_10067_ftsjc', 'pow.add_max_atk') * Math.min(1, 10 / tb('enemy_10067_ftsjc', 'pow.time'))), 0.01);
  const cab = put(h, 'enemy_10065_ftzlc', [9, 6]);
  h.b.relocate(h.unit('t_wall'), 9, 7);
  v.x = 7; v.y = 9;                                             // bring the vine to the wall
  h.runUntil(() => v.stats.attacks >= 1, 10);
  assert.ok(h.unit('t_wall').elem.burn > 0);
  assert.ok(!v.findBuff('ab:pow'), 'ramp ends at the first attack');
  assert.ok(cab.mem.ab.ignited);
  const t0 = h.unit('t_wall').stats.taken;
  killed(h, cab, null);
  // its projectile_enemy_ftzlc strikes as its 0.4 s life ends
  h.run(0.3);
  assert.equal(h.unit('t_wall').stats.taken, t0, 'not before 0.4 s');
  h.run(0.2);
  assert.ok(h.unit('t_wall').stats.taken > t0, 'ignited cabbage explodes');
});

// ---------------------------------------------------------------------------------------------------------------
// DOT 持续

for (const key of ['enemy_1234_dsubrl', 'enemy_1234_dsubrl_2']) {
  test(`${nm(key)}: pulses hit every ally in range with neural damage; 抵抗 halves stun; immune to 停顿`, () => {
    const h = arena({ units: [{ chessId: 't_wall', row: 10, col: 6 }, { chessId: 't_wall2', row: 10, col: 8 }] });
    h.step();
    const e = put(h, key, [10, 7]);
    h.run(1.2);
    for (const id of ['t_wall', 't_wall2']) assert.ok(h.unit(id).elem.neural > 0 && h.unit(id).stats.taken > 0, id);
    approx(h.b.resistOf(e), -tb(key, 'Buff.one_minus_status_resistance'), 1e-12, '抵抗 = the engine resist status (talent value)');
    h.b.applyStatus(e, 'stun', { duration: 4 });
    approx(e.findBuff('stun').timeLeft, 2);
    assert.equal(h.b.applyStatus(e, 'sluggish', { duration: 4 }), false);
  });

  // community report 「有个持续造成范围伤害的海嗣敌人错误的设置了攻击时不移动导致卡在原地」: PRTS 天赋 "不进行普通攻击", "未处于消失状态
  // 时，令攻击范围内的所有我方单位每秒受到攻击力100%的无途径法术伤害", "每次输出伤害时，再造成攻击力5%的神经损伤"
  test(`${nm(key)}: no normal attack — walks on past an unblocking operator while it pulses 100 % ATK arts + 5 % neural each second; no pulse while hidden`, () => {
    const h = arena({ units: [{ chessId: 't_gun', row: 10, col: 6 }], hooks: ['damaged'], captureNoisy: true });
    h.step();
    const g = h.unit('t_gun');
    h.b.addBuff(g, { key: 'test:noBlock', persist: true, flags: { noBlock: true } });
    g.profile.noAttack = true;
    const e = put(h, key, [9, 8], { move: true, route: { motion: 'WALK', start: [9, 8], end: [9, 1], checkpoints: [] } });
    const x0 = e.x;
    h.run(4);
    assert.ok(e.profile.noAttack && e.stats.attacks === 0, 'never attacks');
    approx(x0 - e.x, 4 * e.s.moveSpeed * 0.5 - e.s.moveSpeed * 0.5 * (1 / 8 - 1 / 30), 0.02, 'walked the whole 4 s (MOVE_SCALE 0.5, less its steering from rest) with the operator in range');
    const mine = h.hooksOf('damaged').filter((c) => c.source === e && c.target === g);
    const arts = mine.filter((c) => c.dmg.type === 'arts');
    assert.ok(arts.length >= 3 && arts.every((c) => !c.dmg.isAttack && c.dmg.tags.includes('nestPulse')), `pulses, not attacks (${arts.length})`);
    approx(arts[0].dmg.amount, e.s.atk, 1e-9, '100 % ATK');
    const neural = mine.filter((c) => c.dmg.type === 'element');
    assert.equal(neural.length, arts.length, 'one 神经 per pulse');
    approx(neural[0].dmg.amount, e.s.atk * tb(key, 'EpDamage.ep_damage_ratio'), 1e-9, '5 % ATK 神经');
    const times = arts.map((c) => c.t ?? null).filter((t) => t != null);
    if (times.length > 1) approx(times[1] - times[0], 1, 1e-6, 'one per second');
    // 消失 (a DISAPPEAR leg): no pulse
    const n0 = arts.length;
    h.b._setHidden(e, true);
    e.x = g.x + 1; e.y = g.y;
    h.run(2.05);
    assert.equal(h.hooksOf('damaged').filter((c) => c.source === e && c.dmg.type === 'arts').length, n0, 'hidden: no pulse');
  });
}

test('GitHub #93: 深溟巢涌者 keeps walking with the 炎佑 dragon in range; only its pulse (no attack) reaches the dragon', () => {
  const h = makeBattle({ seed: 7, autoFinish: false, timeLimit: 120, defs: { chess: { t_wall: WALL('t_wall') } }, kits: { t_wall: NOATK },
    units: [{ chessId: 't_wall', row: 12, col: 1 }], hooks: ['damaged'], captureNoisy: true });
  h.step();
  const [y] = spawnYanyou(h.b, 'p1', { atk: 0, hp: 50000 });
  assert.ok(y && y.isFlying, 'a flying ally');
  const e = h.spawn('enemy_1234_dsubrl', { pos: [Math.round(y.y), Math.round(y.x) + 2], routeIndex: 0, mods: { speedMul: 1 },
    route: { motion: 'WALK', start: [Math.round(y.y), Math.round(y.x) + 2], end: [Math.round(y.y), 9], checkpoints: [] } });
  const x0 = e.x;
  h.run(5);
  assert.equal(e.stats.attacks, 0, 'no normal attack');
  assert.ok(e.x - x0 >= 5 * e.s.moveSpeed * 0.5 - 0.1, `walked on (${(e.x - x0).toFixed(2)} tiles in 5 s)`);
  const onDragon = h.hooksOf('damaged').filter((c) => c.source === e && c.target === y);
  assert.ok(onDragon.length > 0, 'the dragon in range is pulsed');
  assert.ok(onDragon.every((c) => !c.dmg.isAttack && (c.dmg.type === 'element' || c.dmg.tags.includes('nestPulse'))), 'pulse and its 神经 only');
});

for (const key of ['enemy_1267_nhpbr', 'enemy_1267_nhpbr_2']) {
  test(`${nm(key)}: death releases 污染秽蚀 — ground allies within ${tb(key, 'PollutedDie.projectile_range')} lose ${tb(key, 'PollutedDie.polluted_damage_low')} HP/s`, () => {
    const h = arena({ units: [{ chessId: 't_wall', row: 10, col: 6 }] });
    h.step();
    const e = put(h, key, [10, 7]);
    killed(h, e, null);
    h.run(3.05);
    approx(h.unit('t_wall').stats.taken, 3 * tb(key, 'PollutedDie.polluted_damage_low'));
    // the zone names its source and the official talent (the render draws projectile_enemy_nhpbr_polluted's effects there)
    const z = h.eventsOf('fx').filter((x) => x[1] === 'zone' && x[4] && x[4].kind === 'pollution');
    assert.equal(z.length, 1);
    assert.ok(z[0][4].id === e.id && z[0][4].ability === 'PollutedDie', `zone fields ${JSON.stringify(z[0][4])}`);
  });

  // PRTS 特殊机制 死亡爆炸 "默认可沉默…若不处于沉默状态，将会…释放"; client template projectile_on_killed: CheckAbnormalFlag
  // SILENCED (unset) before EmitProjectile (community report of 2026-10-06, item 10: a silenced one still poisoned)
  test(`${nm(key)}: silenced when it dies, it releases no 污染秽蚀; a silence that ran out does not stop it`, () => {
    const h = arena({ units: [{ chessId: 't_wall', row: 10, col: 6 }] });
    h.step();
    const e = put(h, key, [10, 7]);
    h.b.applyStatus(e, 'silence', { duration: 30 });
    h.step();
    assert.ok(e.s.flags.silence);
    killed(h, e, null);
    h.run(3.05);
    assert.equal(h.unit('t_wall').stats.taken, 0);
    assert.equal(h.eventsOf('fx').filter((x) => x[1] === 'zone' && x[4] && x[4].kind === 'pollution').length, 0, 'no zone');
    const h2 = arena({ units: [{ chessId: 't_wall', row: 10, col: 6 }] });
    h2.step();
    const e2 = put(h2, key, [10, 7]);
    h2.b.applyStatus(e2, 'silence', { duration: 1 });
    h2.run(1.5);
    assert.ok(!e2.s.flags.silence);
    killed(h2, e2, null);
    h2.run(3.05);
    approx(h2.unit('t_wall').stats.taken, 3 * tb(key, 'PollutedDie.polluted_damage_low'));
  });
}

for (const key of ['enemy_1270_nhstlk', 'enemy_1270_nhstlk_2']) {
  test(`${nm(key)}: attacks inflict bleeding (${tb(key, 'Bleeding.attack@bleeding_damage')} arts/s), removed by healing`, () => {
    const h = arena({ units: [{ chessId: 't_wall', row: 9, col: 5 }] });
    h.step();
    const e = put(h, key, [9, 5]);
    h.runUntil(() => e.stats.attacks >= 1, 10);
    const w = h.unit('t_wall');
    assert.ok(w.findBuff('ab:bleed'));
    killed(h, e, null);
    const t0 = w.stats.taken;
    h.run(2);
    approx(w.stats.taken - t0, 2 * tb(key, 'Bleeding.attack@bleeding_damage'));
    h.b.heal(h.unit('t_wall'), w, 1);
    assert.ok(!w.findBuff('ab:bleed'));
  });
}

for (const key of ['enemy_1272_nhtank', 'enemy_1272_nhtank_2']) {
  test(`${nm(key)}: ground targets only, melee hits ×${tb(key, 'Empty.attack@chuang_atk_scale')}, 秽蚀轰击 (a pollution zone) on the 1st attack, then every 3rd`, () => {
    const hi = arena({ units: [{ chessId: 't_gun', row: 10, col: 2 }] });   // (10,2) is high ground
    hi.step();
    put(hi, key, [10, 3]);
    hi.run(6);
    assert.equal(hi.unit('t_gun').stats.taken, 0);
    const h = arena({ units: [{ chessId: 't_wall', row: 9, col: 5 }], captureNoisy: true, hooks: ['damaged'] });
    h.step();
    const e = put(h, key, [9, 5]);
    h.runUntil(() => e.stats.attacks >= 3, 30);
    const hits = h.hooksOf('damaged').filter((c) => c.source === e && c.dmg.isAttack).map((c) => c.amount);
    assert.ok(hits.some((a) => Math.abs(a - e.s.atk * tb(key, 'Empty.attack@chuang_atk_scale')) < 1e-6), `${hits}`);
    assert.ok(h.eventsOf('fx').some((f) => f[1] === 'zone' && f[4].kind === 'pollution'));
  });
}

test(`${nm('enemy_9006_actoxi')}: when knocked out it throws a poison cloud at its killer (arts ATK×0.15/s)`, () => {
  const h = arena({ units: [{ chessId: 't_gun', row: 11, col: 4 }] });
  h.step();
  const e = put(h, 'enemy_9006_actoxi', [10, 7]);
  const g = h.unit('t_gun');
  const atk = e.s.atk;
  killed(h, e, g);
  h.run(3.1);
  const per = atk * tb('enemy_9006_actoxi', '1.damage_atk_scale');
  assert.ok(g.stats.taken >= 2 * per - 1e-6 && g.stats.taken <= 3 * per + 1e-6, `${g.stats.taken}`);
});

test(`${nm('enemy_10122_uacann_2')}: each hit leaves a burning zone (${tb('enemy_10122_uacann_2', 'ProjectileBoomRange.attack@value')}/s)`, () => {
  const h = arena({ units: [{ chessId: 't_wall', row: 10, col: 3 }] });
  h.step();
  const e = put(h, 'enemy_10122_uacann_2', [10, 9]);
  h.runUntil(() => e.stats.attacks >= 1, 10);
  h.run(3);   // the shell: 6 tiles at the official 4/s (projectile_enemy_uacann, a PARACURVE) — 1.5 s — then the zone's first second
  assert.ok(h.eventsOf('fx').some((f) => f[1] === 'zone' && f[4].kind === 'burning'));
  assert.ok(h.unit('t_wall').stats.taken >= e.s.atk + tb('enemy_10122_uacann_2', 'ProjectileBoomRange.attack@value') - 1e-6);
});

test(`${nm('enemy_10054_cjhot')}: pulses arts + burn around itself; immune to 停顿`, () => {
  const h = arena({ units: [{ chessId: 't_wall', row: 10, col: 6 }] });
  h.step();
  const e = put(h, 'enemy_10054_cjhot', [10, 7]);
  h.run(e.base.bat + 0.1);
  assert.ok(h.unit('t_wall').elem.burn > 0 && h.unit('t_wall').stats.taken > 0);
  assert.equal(h.b.applyStatus(e, 'sluggish', { duration: 3 }), false);
});

// ---------------------------------------------------------------------------------------------------------------
// REFLECTION 折射

for (const key of ['enemy_1165_duhond', 'enemy_1165_duhond_2', 'enemy_1166_dusbr', 'enemy_1166_dusbr_2', 'enemy_1168_dumage', 'enemy_1168_dumage_2', 'enemy_1170_dushld', 'enemy_1170_dushld_2']) {
  test(`${nm(key)}: 折射 — RES +${tb(key, 'refracting.magic_resistance')} while not silenced`, () => {
    const h = arena();
    h.step();
    const e = put(h, key, [10, 7]);
    h.step();
    assert.equal(e.s.res, Math.min(100, E[key].stats.res + tb(key, 'refracting.magic_resistance')));
    h.b.applyStatus(e, 'silence', { duration: 2 });
    h.step();
    assert.equal(e.s.res, E[key].stats.res);
    h.run(2.1);
    assert.equal(e.s.res, Math.min(100, E[key].stats.res + tb(key, 'refracting.magic_resistance')));
  });
}

for (const key of ['enemy_1169_duphlx', 'enemy_1169_duphlx_2']) {
  test(`${nm(key)}: refraction; DEF +${tb(key, 'auraDefup.def')} per other ${E[key].name} nearby (stacking)`, () => {
    const h = arena();
    h.step();
    const a = put(h, key, [10, 7]);
    put(h, key, [10, 6]);
    put(h, key, [11, 7]);
    h.run(0.6);
    assert.equal(a.s.def, E[key].stats.def + 2 * tb(key, 'auraDefup.def'));
    assert.ok(a.s.res >= 70);
  });
}

for (const key of ['enemy_1172_dugago', 'enemy_1172_dugago_2']) {
  test(`${nm(key)}: melee only while blocked; first knock-out ⇒ unblockable statue (DEF +${tb(key, 'stone.def')}, 失衡 / 浮空 immune) for ${tb(key, 'stone.duration')} s, then a flyer with ranged arts attacks that skip flyers (PRTS 天赋)`, () => {
    // 地面模式: an operator in its 1.6 radius but not blocking it is never attacked
    const h0 = arena({ units: [{ chessId: 't_gun', row: 11, col: 7 }] });
    h0.step();
    put(h0, key, [10, 7]);
    h0.run(6);
    assert.equal(h0.unit('t_gun').stats.taken, 0, 'no ranged attack in its ground mode');
    const h = arena({ units: [{ chessId: 't_wall', row: 10, col: 7 }, { chessId: 't_gun', row: 11, col: 7 }], kits: { t_gun: NOATK }, hooks: ['damaged'], captureNoisy: true });
    h.step();
    const e = put(h, key, [10, 7]);
    h.step();
    killed(h, e, null);
    assert.ok(e.alive);
    assert.equal(e.hp, e.s.maxHp, 'an instant 重生 to full HP');
    assert.equal(e.s.def, E[key].stats.def + tb(key, 'stone.def'));
    h.step();
    assert.ok(e.s.flags.unblockable && e.s.flags.noDisplace && !e.blockedBy, '转换模式: 无法被阻挡, 失衡免疫');
    assert.equal(h.b.applyStatus(e, 'levitate', { duration: 2 }), false, '免疫浮空');
    h.b.dealDamage(h.unit('t_gun'), e, { amount: e.s.maxHp * 0.3, type: 'true' });
    const hp = e.hp;
    h.run(tb(key, 'stone.duration') + 0.5);
    assert.equal(e.motion, 'FLY');
    assert.ok(!e.blockedBy);
    assert.equal(e.hp, hp, 'no second refill when it takes off');
    assert.ok(h.runUntil(() => e.stats.attacks > 0, 10), '飞行模式 attacks at range');
    assert.ok(h.unit('t_gun').stats.taken + h.unit('t_wall').stats.taken > 0, 'an operator in its radius');
    assert.ok(h.hooksOf('damaged').filter((c) => c.source === e && c.dmg.isAttack).every((c) => c.dmg.type === 'arts'), 'arts damage');
    killed(h, e, null);
    assert.ok(!e.alive, 'second knock-out is final');
  });
}

for (const key of ['enemy_1174_duholy', 'enemy_1174_duholy_2']) {
  test(`${nm(key)}: refraction + taunt; with 影刃 nearby its force field lowers operators' ASPD by ${-tb(key, 'traitAbility.attack_speed')}`, () => {
    const h = arena({ units: [{ chessId: 't_wall', row: 10, col: 6 }] });
    h.step();
    const e = put(h, key, [10, 7]);
    h.run(0.6);
    assert.equal(h.unit('t_wall').s.aspd, 100);
    assert.equal(e.s.taunt, 1);
    put(h, 'enemy_1175_dushdo_2', [11, 7]);
    h.run(0.6);
    assert.equal(h.unit('t_wall').s.aspd, 100 + tb(key, 'traitAbility.attack_speed'));
  });
}

test(`${nm('enemy_9011_acrefr')}: first silence permanently removes the HP bonus and stops its fan; RES returns`, () => {
  const h = arena();
  h.step();
  const e = put(h, 'enemy_9011_acrefr', [10, 7]);
  const other = put(h, 'enemy_9011_acrefr', [12, 7]);
  h.step();
  const baseHp = E.enemy_9011_acrefr.stats.maxHp;
  assert.equal(e.s.maxHp, baseHp * (1 + tb(e.defId, 'Refracting.max_hp')));
  assert.equal(e.s.res, 70);
  e.hp = e.s.maxHp * 0.6;
  h.b.applyStatus(e, 'silence', { duration: 1 });
  h.step();
  assert.equal(e.s.maxHp, baseHp);
  approx(e.hp, baseHp * 0.6, 1e-6, 'HP ratio survives losing the bonus');
  assert.equal(e.s.res, 0);
  assert.equal(e.form, 'stopped');
  assert.equal(h.b.fieldMeta().units.find((u) => u.id === e.id).form, 'stopped', 'late observers get the stopped form');
  h.run(1.2);
  assert.equal(e.s.flags.silence, undefined);
  assert.equal(e.s.res, 70, 'only RES returns after silence');
  assert.equal(e.s.maxHp, baseHp, 'HP bonus never returns');
  approx(e.hp, baseHp * 0.6);
  assert.equal(e.form, 'stopped');
  assert.equal(other.s.maxHp, baseHp * 2, 'another mirror keeps its own bonus');
  assert.equal(other.form, null);
  h.b.applyStatus(e, 'silence', { duration: 1 });
  h.run(1.2);
  assert.equal(e.s.maxHp, baseHp);
  assert.equal(e.s.res, 70);
  assert.equal(h.eventsOf('fx').filter((event) => event[4]?.form === 'stopped').length, 1, 'one permanent form change');
  checkInvariants(h.b);
});

test(`${nm('enemy_9011_acrefr')} through the real match path (Match board → buildBattleSpec → createBattleFromSpec): the first silence takes the HP bonus for good, HP ratio kept`, async () => {
  const { makeMatch } = await import('../match/harness.js');
  const { buildBattleSpec, createBattleFromSpec } = await import('../../server/sim/spec.js');
  const mh = makeMatch({ mode: 'solo', difficulty: 'NORMAL', humans: 1, seed: 11 }).start();
  mh.toPrep(3);
  const m = mh.m, ps = mh.ps('p_0');
  for (const p of [...ps.board.values(), ...ps.hand.filter(Boolean)]) if (p.kind === 'chess') ps.returnCopies(p);
  ps.board.clear(); ps.hand.fill(null); ps.recompute();
  const spec = buildBattleSpec({ ...m._normalOpts(ps), battleId: 'mirror', fieldId: 'n:p_0', kind: 'normal', content: m.battleContent, timeLimit: 60,
    // a late enemy keeps the field open
    spawns: [{ time: 0, enemyKey: 'enemy_9011_acrefr', routeIndex: 0, count: 1, interval: 0, pos: [9, 8] },
      { time: 500, enemyKey: 'enemy_9011_acrefr', routeIndex: 0, count: 1, interval: 0, pos: [9, 8] }],
    routes: [{ motion: 'WALK', start: [9, 8], end: [9, 1], checkpoints: [] }] });
  const b = createBattleFromSpec(JSON.parse(JSON.stringify(spec)), m.ds);
  b.start();
  let e = null;
  for (let i = 0; i < 100 && !e; i++) { b.step(); e = b.units.find((u) => u.defId === 'enemy_9011_acrefr' && u.alive); }
  b.step();
  assert.ok(e && Math.abs(e.s.maxHp / e.base.maxHp - 2) < 1e-9, 'max HP +100 % while never silenced');
  const bonusMax = e.s.maxHp;
  e.hp = bonusMax * 0.6;
  b.drainEvents();
  b.applyStatus(e, 'silence', { duration: 1 });
  b.step();
  assert.ok(Math.abs(e.s.maxHp - bonusMax / 2) < 1e-6 && Math.abs(e.hp / e.s.maxHp - 0.6) < 1e-6, 'bonus gone, HP ratio kept');
  assert.equal(e.form, 'stopped');
  assert.equal(b.drainEvents().filter((x) => x[0] === 'fx' && x[4]?.form === 'stopped' && x[4].id === e.id).length, 1);
  assert.equal(b.fieldMeta().units.find((u) => u.id === e.id).form, 'stopped');
  for (let i = 0; i < 60; i++) b.step();
  assert.equal(e.s.flags.silence, undefined);
  assert.ok(Math.abs(e.s.maxHp - bonusMax / 2) < 1e-6 && e.s.res >= 70, 'after the silence: RES back, HP bonus not');
  assert.deepEqual(b.errors.map((x) => x.error?.message), []);
  m.dispose?.();
});

// ---------------------------------------------------------------------------------------------------------------
// FLY 飞行

test(`${nm('enemy_1017_defdrn')}: nearby enemies get DEF +${tb('enemy_1017_defdrn', 'defup.def')} (silence stops it)`, () => {
  const h = arena();
  h.step();
  const d = put(h, 'enemy_1017_defdrn', [10, 7], { route: 2 });
  const o = put(h, 'enemy_1007_slime', [10, 6]);
  h.run(0.6);
  assert.equal(o.s.def, tb('enemy_1017_defdrn', 'defup.def'));
  h.b.applyStatus(d, 'silence', { duration: 3 });
  h.run(1);
  assert.equal(o.s.def, 0);
});

for (const key of ['enemy_1355_mrfly', 'enemy_1355_mrfly_2']) {
  test(`${nm(key)}: nearby enemies get RES +${tb(key, 'magdef_add.magic_resistance')}`, () => {
    const h = arena();
    h.step();
    put(h, key, [10, 7]);
    const o = put(h, 'enemy_1007_slime', [10, 6]);
    h.run(0.6);
    assert.equal(o.s.res, tb(key, 'magdef_add.magic_resistance'));
  });
}

// frostd_t_attack_speed_down is an ATTACK_SPEED MULTIPLIER (prefab formulaItem 1): it scales the operator's whole attack
// speed, buffs included — docs/rules/sim.md 「규정 적·보스」 프로스트 (until 2026-12-20 it added −50)
test(`${nm('enemy_1042_frostd')}: operators within ${tb('enemy_1042_frostd', 'defup.range_radius')} tiles: ASPD ×(1 + ${tb('enemy_1042_frostd', 'atkSpeedDown.attack_speed')})`, () => {
  const h = arena({ units: [{ chessId: 't_gun', row: 10, col: 6 }, { chessId: 't_mage', row: 9, col: 6 }, { chessId: 't_blade', row: 12, col: 3 }] });
  h.step();
  const [plain, fast] = [h.unit('t_gun'), h.unit('t_mage')];
  h.b.addBuff(fast, { key: 'test:aspd', persist: true, mods: { aspd: 100 } });
  put(h, 'enemy_1042_frostd', [10, 7]);
  h.run(0.6);
  const k = 1 + tb('enemy_1042_frostd', 'atkSpeedDown.attack_speed');
  assert.equal(plain.s.aspd, 100 * k);
  assert.equal(fast.s.aspd, 200 * k, 'the buffed attack speed is scaled too (a MULTIPLIER, not −50 added)');
  assert.equal(h.unit('t_blade').s.aspd, 100, 'out of range: untouched');
});

test(`${nm('enemy_1040_bombd')}: no normal attack; ONE bomb on the target + its 8 tiles, then move speed ×${skb('enemy_1040_bombd', 'boomb').bb.move_speed}`, () => {
  // PRTS 暴鸰: "不进行普通攻击" · 投弹 "对目标及其周围八格的我方单位造成100%物理伤害 … 技能结束后移速最终提升至200% ※此技能仅能触发一次"
  // (the bomb leaves on the Attack clip's OnAttack and flies 1 tile at 5 tiles/s; the speed-up when the cast ends —
  // feedback D4, test/sim/feedback1d-bombd)
  const h = arena({ units: [{ chessId: 't_wall', row: 10, col: 5 }, { chessId: 't_wall2', row: 10, col: 6 }, { chessId: 't_wall3', row: 12, col: 6 }] });
  h.step();
  const e = put(h, 'enemy_1040_bombd', [10, 7], { route: 2 });
  const s = skb('enemy_1040_bombd', 'boomb');
  h.run(s.initCooldown + enemiesMod.BOMBD_RELEASE + enemiesMod.BOMBD_POST_DELAY + 0.1);
  const [w1, w2, w3] = ['t_wall', 't_wall2', 't_wall3'].map((id) => h.unit(id));
  approx(w2.stats.taken, e.s.atk, 1e-6, 'the target (latest deployed in range): 100 % ATK');
  approx(w1.stats.taken, e.s.atk, 1e-6, 'a tile next to it: splash 100 %');
  assert.equal(w3.stats.taken, 0, 'two rows away: outside the 3×3');
  assert.equal(e.stats.attacks, 0, 'never a normal attack');
  approx(e.findBuff('ab:bombRun').mods.moveMul, s.bb.move_speed, 1e-9, '移速最终提升至200%');
  h.run(20);
  approx(w2.stats.taken + w1.stats.taken, 2 * e.s.atk, 1e-6, 'only once');
  assert.equal(e.stats.attacks, 0);
});

for (const key of ['enemy_10083_hlbird', 'enemy_10084_hlegle', 'enemy_10085_hllevi_2']) {
  test(`${nm(key)}: first time below half HP ⇒ fear ${tb(key, 'SelfFear.fear')} s and flees faster`, () => {
    const h = arena({ hooks: ['statusApplied'] });
    h.step();
    const e = put(h, key, [10, 7], { route: 2 });
    h.b.dealDamage(null, e, { amount: e.s.maxHp * 0.6, type: 'true' });
    const f = statuses(h, e.id, 'fear');
    assert.equal(f.length, 1);
    approx(f[0].duration, tb(key, 'SelfFear.fear'));
    assert.ok(e.findBuff('ab:fearRun'));
    approx(e.findBuff('ab:fearRun').mods.moveMul, tb(key, 'SelfFear.move_speed'), 1e-9, '移动速度最终提升至150%');
    h.b.dealDamage(null, e, { amount: 1, type: 'true' });
    assert.equal(statuses(h, e.id, 'fear').length, 1, 'only once');
  });
}

test(`${nm('enemy_10084_hlegle')}: steals one bullet from an ammo skill instead of hitting`, () => {
  const h = arena({ units: [{ chessId: 't_gun', row: 10, col: 6 }] });
  h.step();
  const g = h.unit('t_gun');
  g.skill.kind = 'ammo'; g.skill.active = true; g.skill.ammoLeft = 3;
  const e = put(h, 'enemy_10084_hlegle', [10, 7], { route: 2 });
  h.runUntil(() => e.stats.attacks >= 1, 10);
  h.run(0.5);
  assert.equal(g.skill.ammoLeft, 3 - tb('enemy_10084_hlegle', 'DamageOrBullet.attack@minus_bullet'));
  assert.equal(g.stats.taken, 0);
  g.skill.active = false;
});

test(`${nm('enemy_10085_hllevi_2')}: 祈祷邀约 lowers every operator's ASPD by ${-skb('enemy_10085_hllevi_2', 'Roar').bb.attack_speed}`, () => {
  const h = arena({ units: [{ chessId: 't_gun', row: 12, col: 3 }] });
  h.step();
  const e = put(h, 'enemy_10085_hllevi_2', [10, 7], { route: 2 });
  const s = skb('enemy_10085_hllevi_2', 'Roar');
  h.run(s.initCooldown + strikeOf(e, 'Roar') + 0.1);   // (the Skill clip's attack event)
  assert.equal(h.unit('t_gun').s.aspd, 100 + s.bb.attack_speed);
});

test(`${nm('enemy_1407_hummbd')}: death exposes nearby operators (damage taken ×${tb('enemy_1407_hummbd', 'Expose.damage_scale')} for ${tb('enemy_1407_hummbd', 'Expose.weak[limit]')} s)`, () => {
  const h = arena({ units: [{ chessId: 't_wall', row: 10, col: 6 }, { chessId: 't_wall2', row: 12, col: 3 }] });
  h.step();
  const e = put(h, 'enemy_1407_hummbd', [10, 7], { route: 2 });
  killed(h, e, null);
  approx(h.unit('t_wall').s.dmgTakenMul, tb('enemy_1407_hummbd', 'Expose.damage_scale'));
  assert.equal(h.unit('t_wall2').s.dmgTakenMul, 1);
});

test(`${nm('enemy_9009_acfort')}: grabs ≤ 3 normal flyers within 2.5 × range_radius for ammo, then fires one ATK×1.3 hit per ammo at random allies`, () => {
  const h = arena({ units: [{ chessId: 't_wall', row: 10, col: 5 }, { chessId: 't_wall2', row: 12, col: 2 }] });
  h.step();
  const e = put(h, 'enemy_9009_acfort', [10, 7], { route: 2 });
  e.profile.noAttack = true;
  const k = skb('enemy_9009_acfort', 'KillOthers'), f = skb('enemy_9009_acfort', 'FireWeapon');
  const R = k.bb.range_radius * 2.5;                                   // PRTS: 半径3.75 (2.5倍可变半径)
  assert.equal(R, 3.75);
  // four prey inside 3.75 (the nearest three are taken), one outside
  const near = [[10, 7], [11, 7], [10, 9], [12, 10]].map((p) => put(h, 'enemy_1005_yokai', p, { route: 2 }));
  const out = put(h, 'enemy_1005_yokai', [9, 2], { route: 2 });
  assert.ok(Math.hypot(out.x - e.x, out.y - e.y) > R && Math.hypot(near[3].x - e.x, near[3].y - e.y) <= R);
  h.run(k.initCooldown + 0.1);
  assert.ok(e.findBuff('ab:grabbing')?.flags.bind, '黑云 holds still while grabbing');
  h.run(0.5 + k.bb.duration + 0.1);
  assert.deepEqual(near.map((y) => y.alive), [false, false, false, true], 'the nearest three are devoured');
  assert.ok(out.alive, 'out of reach');
  const w1 = h.unit('t_wall'), w2 = h.unit('t_wall2');
  // 全弹发射 fires as soon as it has ammo: 3 hits of ATK×1.3, each on a random ally of the whole field
  // each hit flies the official projectile (projectile_enemy_acfort_skill, 10 tiles/s): ≤ 0.6 s to the farther wall
  assert.ok(h.runUntil(() => w1.stats.taken + w2.stats.taken > 0, f.cooldown + 1));
  // its Fire MultiRangedAttack: each shot after the first `_triggerDelta` (skillCast `delta` 0.3) × the cast's scale later
  // (until 2026-12-13 all three at once)
  approx(w1.stats.taken + w2.stats.taken, e.s.atk * f.bb.atk_scale, 1e-6, 'the shots leave one by one');
  const fire = e.mem.ab.sk.FireWeapon.cast.subs.find((c) => c.clip);
  assert.equal(fire.delta, 0.3);
  h.run(2 * fire.delta + 0.7);
  approx(w1.stats.taken + w2.stats.taken, 3 * e.s.atk * f.bb.atk_scale, 1e-6, 'one hit per ammo');
  assert.equal(e.mem.ab.ammo, 0, 'all SP spent');
  checkInvariants(h.b);
});

test(`${nm('enemy_1112_emppnt')} / 中枢: every attack is a shell that lands 3 s later on the target's spot (all allies within 1.2)`, () => {
  for (const key of ['enemy_1112_emppnt', 'enemy_1112_emppnt_2']) {
    const h = arena({ units: [{ chessId: 't_wall', row: 10, col: 6 }, { chessId: 't_wall2', row: 11, col: 6 }, { chessId: 't_wall3', row: 12, col: 6 }], captureNoisy: true });
    h.step();
    const e = put(h, key, [10, 7], { route: 2 });
    assert.ok(h.runUntil(() => e.stats.attacks >= 1, 10), 'attacks');
    const [w1, w2, w3] = ['t_wall', 't_wall2', 't_wall3'].map((id) => h.unit(id));
    const t0 = h.b.time;
    assert.equal(w1.stats.taken + w2.stats.taken + w3.stats.taken, 0, 'nothing on launch');
    assert.ok(h.events.some((ev) => ev[0] === 'atk' && ev[1] === e.id && ev[3] === 'mortar'), 'attack event without a projectile');
    const shell = h.eventsOf('fx').find((ev) => ev[1] === 'bombardShell');
    assert.ok(shell, 'the shell fx (3 s flight)');
    h.run(2.8);
    assert.equal(w1.stats.taken + w2.stats.taken + w3.stats.taken, 0, 'still in the air');
    h.run(0.3);
    const hit = [w1, w2, w3].filter((w) => w.stats.taken > 0);
    // the target (latest deployed in range 2) is t_wall3 or t_wall2; the blast covers every wall within 1.2 of it
    assert.ok(hit.length >= 2 && hit.every((w) => Math.abs(w.stats.taken - e.s.atk) < 1e-6), `${key}: ${hit.map((w) => w.defId)}`);
    assert.ok(h.b.time - t0 >= 3 - 1e-6);
  }
});

test(`${nm('enemy_1112_emppnt_2')} / 先兆者: the shell's 1.2 circle takes every ally whose collider touches it — the impact tile and the 8 around it, not the cross (GitHub #364)`, () => {
  for (const key of ['enemy_1112_emppnt_2', 'enemy_1112_emppnt']) {
    // the enemy on (10, 8) reaches only the wall on (10, 6): the impact; the others stand around it, out of its reach
    const h = arena({ units: [
      { chessId: 't_wall', row: 10, col: 6 }, { chessId: 't_wall2', row: 10, col: 5 },
      { chessId: 't_wall3', row: 9, col: 5 }, { chessId: 't_wall4', row: 10, col: 4 },
    ], captureNoisy: true });
    h.step();
    const e = put(h, key, [10, 8], { route: 2 });
    assert.ok(h.runUntil(() => e.stats.attacks >= 1, 10), 'attacks');
    const shell = h.eventsOf('fx').find((ev) => ev[1] === 'bombardShell');
    assert.ok(Math.abs(shell[4].r - 1.45) < 1e-9, 'drawn at the reach: 1.2 + the 0.25 collider');
    h.run(3.1);
    const taken = (id) => h.unit(id).stats.taken;
    for (const [id, what] of [['t_wall', 'the impact'], ['t_wall2', 'its orthogonal neighbour (1 away)'], ['t_wall3', 'a diagonal neighbour (√2 away)']]) {
      assert.ok(Math.abs(taken(id) - e.s.atk) < 1e-6, `${key}: ${what} takes the shell`);
    }
    assert.equal(taken('t_wall4'), 0, `${key}: two tiles away stays out`);
    checkInvariants(h.b);
  }
});

test(`${nm('enemy_10084_hlegle')}: never attacks a flying ally (不会攻击飞行单位) — a ground one in range instead`, () => {
  // a flying ally (the 炎佑 is one) deployed after the wall, so the engine's order (latest deployed) would pick it
  const h = arena({ units: [{ chessId: 't_wall', row: 10, col: 6 }, { chessId: 't_wall2', row: 10, col: 8 }] });
  h.step();
  const w = h.unit('t_wall'), fly = h.unit('t_wall2');
  fly.motion = 'FLY';
  assert.ok(fly.isFlying && fly.deploySeq > w.deploySeq);
  const e = put(h, 'enemy_10084_hlegle', [10, 7], { route: 2 });
  assert.ok(h.runUntil(() => e.stats.attacks >= 1, 10));
  h.run(0.5);
  assert.equal(fly.stats.taken ?? 0, 0, 'the flyer is never hit');
  assert.ok(w.stats.taken > 0, 'the ground wall is');
});

test(`${nm('enemy_1321_wdarft')} + ${nm('enemy_1269_nhfly')}: the apostle spawns seeds that self-destruct on operators`, () => {
  const h = arena({ units: [{ chessId: 't_wall', row: 9, col: 4 }] });
  h.step();
  put(h, 'enemy_1321_wdarft', [9, 8], { route: 2, move: true });
  h.run(skb('enemy_1321_wdarft', 'BornBugs').initCooldown + 0.8);   // the seeds come 0.7 s after the spell (fly.js bornBugs)
  const seeds = alive(h, 'enemy_1269_nhfly');
  assert.ok(seeds.length > 0);
  h.runUntil(() => seeds.some((s) => !s.alive), 60);
  assert.ok(seeds.some((s) => !s.alive), 'a seed self-destructed');
  h.runUntil(() => h.unit('t_wall').stats.taken > 0, 2);   // its shot is still flying
  approx(h.unit('t_wall').stats.taken % E.enemy_1269_nhfly.stats.atk, 0, 1e-6);
  assert.ok(h.unit('t_wall').stats.taken > 0);
});

test(`${nm('enemy_1269_nhfly')}: its self-destruct is its normal attack — a 10-tile/s projectile from 2 tiles, the seed gone as the attack ends (upstream #611)`, () => {
  // PRTS 枯朽之种 天赋 「普通攻击结束时，若自身未持有晕眩/冻结/浮空/沉睡，强制击杀自身」·「攻击弹道飞行速度10」
  const h = arena({ units: [{ chessId: 't_wall', row: 9, col: 4 }, { chessId: 't_gun', row: 10, col: 4 }] });
  h.step();
  const seed = put(h, 'enemy_1269_nhfly', [9, 7], { route: 2, move: true });
  assert.equal(seed.base.rangeRadius, 2);
  const wall = h.unit('t_wall');
  let shot = null, x0 = null, t0 = null;
  h.b.on('attack', (c) => {
    if (c.attacker !== seed) return;
    shot = h.b.projectiles.list.find((p) => p.source === seed);
    x0 = seed.x; t0 = h.b.time;
  });
  assert.ok(h.runUntil(() => !!shot, 10), 'the seed attacks once in range');
  assert.equal(shot.speed, 10, 'the official projectile speed');
  assert.equal(shot.target, wall);
  assert.ok(x0 - wall.x <= 2 + 0.25 + 1e-6, `fired from its attack radius (${(x0 - wall.x).toFixed(2)} tiles)`);
  assert.equal(seed.alive, false, 'the seed is gone as its attack ends: nothing to target while the shot flies');
  assert.equal(wall.stats.taken, 0, 'no damage before the impact');
  assert.ok(h.runUntil(() => wall.stats.taken > 0, 1), 'the shot lands');
  assert.ok(h.b.time - t0 <= (x0 - wall.x) / 10 + 0.1, 'at 10 tiles/s');
  approx(wall.stats.taken % E.enemy_1269_nhfly.stats.atk, 0, 1e-6);
  // a seed stunned as its attack ends stays (the 天赋's exceptions): its swing is cut before the strike
  const h2 = arena({ units: [{ chessId: 't_wall', row: 9, col: 4 }] });
  h2.step();
  const s2 = put(h2, 'enemy_1269_nhfly', [9, 6]);
  h2.b.applyStatus(s2, 'stun', { duration: 2 });
  h2.run(1.5);
  assert.ok(s2.alive && h2.unit('t_wall').stats.taken === 0, 'stunned: no attack, no self-destruct');
  assert.ok(h2.runUntil(() => !s2.alive, 3), 'after the stun it attacks and goes');
  checkInvariants(h.b);
});

test(`${nm('enemy_1269_nhfly')} through the real match path (Match board → buildBattleSpec → createBattleFromSpec): the shot flies at 10 tiles/s, the seed is gone at launch`, async () => {
  const { makeMatch, give } = await import('../match/harness.js');
  const { buildBattleSpec, createBattleFromSpec } = await import('../../server/sim/spec.js');
  const mh = makeMatch({ mode: 'solo', difficulty: 'NORMAL', humans: 1, seed: 11 }).start();
  mh.toPrep(3);
  const m = mh.m, ps = mh.ps('p_0');
  for (const p of [...ps.board.values(), ...ps.hand.filter(Boolean)]) if (p.kind === 'chess') ps.returnCopies(p);
  ps.board.clear(); ps.hand.fill(null); ps.recompute();
  give(m, ps, 'chess_char_1_02_a', 'board', [9, 4]);   // 角峰
  const spec = buildBattleSpec({ ...m._normalOpts(ps), battleId: 'seed', fieldId: 'n:p_0', kind: 'normal', content: m.battleContent, timeLimit: 60,
    // a late enemy keeps the field open: the last enemy gone ends the battle, a shot in flight with it
    spawns: [{ time: 0, enemyKey: 'enemy_1269_nhfly', routeIndex: 0, count: 1, interval: 0, pos: [9, 8] },
      { time: 500, enemyKey: 'enemy_1269_nhfly', routeIndex: 0, count: 1, interval: 0, pos: [9, 8] }],
    routes: [{ motion: 'FLY', start: [9, 8], end: [9, 1], checkpoints: [] }] });
  const b = createBattleFromSpec(JSON.parse(JSON.stringify(spec)), m.ds);
  b.start();
  const u = b.allyUnits.find((x) => x.kind === 'op');
  let seed = null, shot = null, at = null;
  b.on('attack', (c) => { if (c.attacker.defId === 'enemy_1269_nhfly') { seed = c.attacker; shot = b.projectiles.list.find((p) => p.source === seed); at = b.time; } });
  for (let i = 0; i < 600 && !shot; i++) b.step();
  assert.ok(shot && shot.target === u && shot.speed === 10, 'its attack is the official 10-tile/s projectile');
  assert.equal(seed.alive, false, 'gone at launch');
  for (let i = 0; i < 100 && !(u.stats.taken > 0); i++) b.step();
  assert.ok(u.stats.taken > 0 && b.time > at, 'the shot lands after its flight');
  assert.deepEqual(b.errors.map((x) => x.error?.message), []);
  m.dispose?.();
});

// ---------------------------------------------------------------------------------------------------------------
// SPECIAL and others

/** The fx `kind` enemy `e` sent so far (a harness with `captureNoisy`; drained here: runUntil drains only as it stops). */
const fxOf = (h, e, kind) => {
  for (const x of h.b.drainEvents()) h.events.push(x);
  return h.events.filter((x) => x[0] === 'fx' && x[1] === kind && x[4]?.id === e.id).map((x) => x[4]);
};
const castLen = (e, name) => { const k = e.mem.ab.sk[name]; return enemiesMod.castLength(e, k.cast, k.bb); };

// archetypes.js spSkill (공식 클라에서 확인 — the prefab's Skills/StunCombat, an EnemySkill cast at the attack slot once the SP its
// attacks give is full; its ReadyEnemySkillEffect hammer_skill_01_buff while it is): until 2026-12-13 the 3rd normal attack stunned
for (const key of ['enemy_1045_hammer', 'enemy_1045_hammer_2']) {
  test(`${nm(key)}: after 2 attacks its stuncombat is cast at the next attack slot — ready mark, stun (${skb(key, 'stuncombat').bb.stun} s) at its strike`, () => {
    const h = arena({ units: [{ chessId: 't_wall', row: 9, col: 5 }], hooks: ['statusApplied'], captureNoisy: true });
    h.step();
    const e = put(h, key, [9, 5]);
    const wall = h.unit('t_wall').id;
    h.runUntil(() => e.stats.attacks >= 2, 20);
    assert.deepEqual(fxOf(h, e, 'enemySkillReady').map((x) => x.on), [1], 'the mark comes as the SP fills');
    h.runUntil(() => fxOf(h, e, 'enemySkill').length > 0, 20);
    const t0 = h.b.time;
    assert.equal(fxOf(h, e, 'enemySkill')[0].ability.toLowerCase(), 'stuncombat');
    assert.equal(statuses(h, wall, 'stun').length, 0);
    h.runUntil(() => statuses(h, wall, 'stun').length > 0, 5);
    within(h.b.time - t0, strikeOf(e, 'stuncombat'), 0.07, 'the stun comes at the clip\'s attack event');
    approx(statuses(h, wall, 'stun')[0].duration, skb(key, 'stuncombat').bb.stun);
    h.runUntil(() => fxOf(h, e, 'enemySkillReady').length > 1, 5);
    assert.equal(fxOf(h, e, 'enemySkillReady')[1].on, 0);
    within(h.b.time - t0, castLen(e, 'stuncombat'), 0.07, 'the mark goes as the cast finishes');
    assert.equal(e.stats.attacks, 2, 'the cast is no normal attack');
  });
}

test(`${nm('enemy_1183_mlasrt')}: PowerAttack — after 3 attacks a Skill cast whose own shot hits ×${skb('enemy_1183_mlasrt', 'PowerAttack').bb.atk_scale} at its OnAttack; its ready mark`, () => {
  const key = 'enemy_1183_mlasrt', sk = skb(key, 'PowerAttack');
  const h = arena({ units: [{ chessId: 't_wall', row: 9, col: 5 }], hooks: ['damaged'], captureNoisy: true });
  h.step();
  const e = put(h, key, [9, 5]);
  const hits = () => h.hooksOf('damaged').filter((c) => c.source === e && c.dmg?.tags?.includes('spSkillHit'));
  h.runUntil(() => e.stats.attacks >= sk.spCost, 30);
  assert.deepEqual(fxOf(h, e, 'enemySkillReady').map((x) => x.on), [1]);
  assert.equal(hits().length, 0);
  h.runUntil(() => fxOf(h, e, 'enemySkill').length > 0, 20);
  const t0 = h.b.time;
  assert.equal(fxOf(h, e, 'enemySkill')[0].ability, 'PowerAttack');
  h.runUntil(() => hits().length > 0, 5);
  within(h.b.time - t0, strikeOf(e, 'PowerAttack'), 0.07, 'its shot leaves at the Skill clip\'s OnAttack (1.5 s), not the Attack clip\'s');
  approx(hits()[0].amount, e.s.atk * sk.bb.atk_scale, 1e-6, 'ATK × atk_scale on a 0-DEF wall');
  assert.ok(fxOf(h, e, 'enemyShot').some((x) => x.key === sk.proj.key), 'its own projectile');
  assert.equal(e.stats.attacks, sk.spCost);
});

// the second hit at the clip's second OnAttack (`_additionalTimes` 1, `_waitAttackEventForAllAttacks`: skillCast `hits`) — until
// 2026-12-13 both at the first
test(`${nm('enemy_10118_ymgprc')}: 寒晖 PowerAttack — after 3 attacks a Skill cast hitting its blocker twice × atk_scale, at the clip's two OnAttack frames; plain attacks hit twice × 1`, () => {
  const key = 'enemy_10118_ymgprc', sk = skb(key, 'PowerAttack');
  const h = arena({ units: [{ chessId: 't_wall', row: 9, col: 5 }], hooks: ['damaged'], captureNoisy: true });
  h.step();
  const e = put(h, key, [9, 5]);
  const mine = () => h.hooksOf('damaged').filter((c) => c.source === e && c.dmg?.type === 'phys');
  h.runUntil(() => e.stats.attacks >= sk.spCost, 40);
  // (an attack counts at its first spell; its second comes at the clip's next OnAttack — ai.js laterEnemySpells)
  h.runUntil(() => mine().length >= 2 * sk.spCost, 5);
  assert.deepEqual(mine().map((c) => Math.round(c.amount)), Array(2 * sk.spCost).fill(Math.round(e.s.atk)));
  h.runUntil(() => fxOf(h, e, 'enemySkill').length > 0, 20);
  const t0 = h.b.time, n0 = mine().length;
  h.runUntil(() => mine().length >= n0 + 1, 5);
  within(h.b.time - t0, strikeOf(e, 'PowerAttack'), 0.07, 'at the Skill clip\'s OnAttack');
  const t1 = h.b.time, c = e.mem.ab.sk.PowerAttack.cast;
  assert.ok(c.allEv && c.hits.length === 2 && c.hits[1] > c.hits[0], 'data: the clip\'s two OnAttack frames');
  h.runUntil(() => mine().length >= n0 + 2, 5);
  within(h.b.time - t1, (c.hits[1] - c.hits[0]) * castLen(e, 'PowerAttack') / c.dur, 0.07, 'the second hit at the clip\'s second OnAttack');
  assert.deepEqual(mine().slice(n0).map((c) => Math.round(c.amount)), [1, 1].map(() => Math.round(e.s.atk * sk.bb.atk_scale)));
});

for (const key of ['enemy_1116_liprr', 'enemy_1116_liprr_2', 'enemy_1118_lidbox_2', 'enemy_1119_vofsd', 'enemy_1121_lifbos', 'enemy_1121_lifbos_2']) {
  test(`${nm(key)}: confined (ASPD ${tb(key, 'confinement.attack_speed')}) until ${tb(key, 'confinement.times')} attacks, then freed (ATK +${tb(key, 'liberty.atk') * 100} %)`, () => {
    const h = arena({ units: [{ chessId: 't_wall', row: 9, col: 5 }] });
    h.step();
    const e = put(h, key, [9, 5]);
    const other = put(h, 'enemy_1116_liprr', [11, 8]);
    assert.equal(e.s.aspd, 100 + tb(key, 'confinement.attack_speed'));
    if (tb(key, 'confinement.def')) assert.equal(e.s.def, E[key].stats.def + tb(key, 'confinement.def'));
    h.runUntil(() => e.stats.attacks >= tb(key, 'confinement.times'), 60);
    assert.equal(e.s.aspd, 100);
    approx(e.s.atk, E[key].stats.atk * (1 + tb(key, 'liberty.atk')));
    if (tb(key, 'liberty.def_penetrate')) approx(e.s.defIgnorePct, tb(key, 'liberty.def_penetrate'));
    if (tb(key, 'liberty.magic_resistance')) assert.equal(e.s.res, tb(key, 'liberty.magic_resistance'));
    if (tb(key, 'liberty.hp_recovery_per_sec')) assert.equal(e.s.hpRegen, tb(key, 'liberty.hp_recovery_per_sec'));
    const freeAll = /1121/.test(key);
    assert.equal(!other.findBuff('ab:confined'), freeAll, 'first liberation of 重犯 frees every prisoner');
  });
}

// PRTS 天赋 + the client's templates dlancer_t_listener[a/b/c], dlancer_t[trigger], dlancer_t_atk (DESIGN §25.18): every
// 0.1 s 晕眩 / 束缚 end the acceleration (its layers with it), not blocked starts it; a layer of move speed +50 % every
// 0.5 s, at most 25 tries, blocked or not; a hit while it accelerates adds 当前移动速度 × 600 phys (its own instance) and
// ends it (community report of 2026-10-06, item 36: until 0.2.0 a stun kept the speed, and the hit was multiplied)
const DL = 'enemy_1072_dlancer';
const dlBase = () => E[DL].stats.moveSpeed;
const dlMul = (n) => 1 + tb(DL, 'rush.dlancer_t[trigger].move_speed') * n;
const DL_ROUTE = { motion: 'WALK', start: [9, 18], end: [9, 2], checkpoints: [] };
test(`${nm(DL)}: a layer of move speed +${tb(DL, 'rush.dlancer_t[trigger].move_speed') * 100} % every ${tb(DL, 'rush.dlancer_t[trigger].interval')} s while it walks, at most ${tb(DL, 'rush.dlancer_t[trigger].trig_cnt')}`, () => {
  const h = arena();
  h.step();
  const e = h.spawn(DL, { route: DL_ROUTE });
  h.run(0.45);
  approx(e.s.moveSpeed, dlBase(), 1e-9, 'the first layer 0.5 s after the start');
  h.run(2.6);
  approx(e.s.moveSpeed, dlBase() * dlMul(6), 1e-9, '6 layers after 3 s');
  // the cap: a pinned one (speed ×0, never blocked) keeps trying — 25 tries, then the layers stay
  const p = put(h, DL, [11, 12]);
  h.run(14);
  const max = tb(DL, 'rush.dlancer_t[trigger].trig_cnt');
  assert.equal(p.mem.ab.list[0].n, max);
  approx(p.findBuff('ab:rush').mods.moveMul, dlMul(max), 1e-9, 'capped at 25 layers');
});

test(`${nm(DL)}: a stun or a 束缚 ends the acceleration — its speed back to the base, building up again only afterwards; a slow, a freeze or a sleep does not`, () => {
  for (const [status, value, resets] of [['stun', undefined, true], ['bind', undefined, true], ['slow', 0.5, false], ['freeze', undefined, false], ['sleep', undefined, false]]) {
    const h = arena();
    h.step();
    const e = h.spawn(DL, { route: DL_ROUTE });
    h.run(3.05);
    approx(e.s.moveSpeed, dlBase() * dlMul(6), 1e-9, status);
    h.b.applyStatus(e, status, { duration: 2, value });
    h.run(2.2);
    if (resets) {
      approx(e.s.moveSpeed, dlBase(), 1e-9, `${status}: reset`);
      h.run(1.05);
      approx(e.s.moveSpeed, dlBase() * dlMul(2), 1e-9, `${status}: a fresh build-up`);
    } else assert.ok(e.s.moveSpeed > dlBase() * dlMul(6) - 1e-9, `${status}: kept (${e.s.moveSpeed})`);
  }
});

test(`${nm(DL)}: blocked, its first hit adds 当前移动速度 × ${tb(DL, 'firstattack.atk_scale')} physical damage (a second instance) and ends the acceleration; a stun between the block and the hit takes it away`, () => {
  const hitsOf = (stunAtBlock) => {
    const h = arena({ units: [{ chessId: 't_wall', row: 9, col: 4 }], captureNoisy: true, hooks: ['damaged'] });
    h.step();
    const e = h.spawn(DL, { route: DL_ROUTE });
    let speedAtHit = null;
    h.b.on('damaged', (c) => { if (c.source === e && c.dmg.isAttack && speedAtHit === null) speedAtHit = e.s.moveSpeed; }, { priority: 100 });
    assert.ok(h.runUntil(() => e.blockedBy, 120), 'blocked');
    if (stunAtBlock) h.b.applyStatus(e, 'stun', { duration: 1 });
    assert.ok(h.runUntil(() => e.stats.attacks >= 2, 60));
    const own = h.hooksOf('damaged').filter((c) => c.source === e);
    return { e, speedAtHit, attacks: own.filter((c) => c.dmg.isAttack).map((c) => c.amount), extra: own.filter((c) => !c.dmg.isAttack).map((c) => c.amount) };
  };
  const r = hitsOf(false);
  assert.ok(r.speedAtHit > dlBase() * 4, `built up: ${r.speedAtHit}`);
  assert.deepEqual(r.attacks.map((a) => Math.round(a)), [r.e.s.atk, r.e.s.atk], 'the attacks themselves are plain');
  assert.equal(r.extra.length, 1, 'one extra instance, on the first hit only');
  approx(r.extra[0], r.speedAtHit * tb(DL, 'firstattack.atk_scale'), 1e-6, 'speed × 600 (DEF 0)');
  approx(r.e.s.moveSpeed, dlBase(), 1e-9, 'the hit ended the acceleration');
  const s = hitsOf(true);
  assert.deepEqual(s.extra, [], 'stunned after the block: no extra damage');
});

test(`${nm('enemy_1320_wdrrl_2')}: only blockers with block ≥3; first attack splashes ATK×${tb('enemy_1320_wdrrl_2', 'AOEAttack.atk_scale')} around the target`, () => {
  const h = arena({ units: [{ chessId: 't_wall', row: 9, col: 5 }, { chessId: 't_wall2', row: 10, col: 5 }], chess: { t_wall: WALL('t_wall', { block: 2 }) } });
  h.step();
  const e = put(h, 'enemy_1320_wdrrl_2', [9, 5]);
  h.step(2);
  assert.ok(!e.blockedBy, 'block 2 cannot hold it');
  const h2 = arena({ units: [{ chessId: 't_wall', row: 9, col: 5 }, { chessId: 't_wall2', row: 10, col: 5 }] });
  h2.step();
  const e2 = put(h2, 'enemy_1320_wdrrl_2', [9, 5]);
  h2.runUntil(() => e2.stats.attacks >= 2, 20);
  approx(h2.unit('t_wall2').stats.taken, e2.s.atk * tb('enemy_1320_wdrrl_2', 'AOEAttack.atk_scale'));
});

test(`${nm('enemy_1302_ymtro_2')}: only blockers with block ≥4`, () => {
  const h = arena({ units: [{ chessId: 't_wall', row: 9, col: 5 }] });
  h.step();
  const e = put(h, 'enemy_1302_ymtro_2', [9, 5]);
  h.step(2);
  assert.equal(e.blockWeight, 4);
  assert.ok(!e.blockedBy);
});

for (const key of ['enemy_1329_cbshld', 'enemy_1329_cbshld_2']) {
  test(`${nm(key)}: DEF/RES drop with every damage instance (−${-tb(key, 'def_reduce.def')} DEF over ${tb(key, 'def_reduce.max_stack_cnt')} hits)`, () => {
    const h = arena();
    h.step();
    const e = put(h, key, [10, 7]);
    for (let i = 0; i < 10; i++) h.b.dealDamage(null, e, { amount: 1, type: 'true' });
    const max = tb(key, 'def_reduce.max_stack_cnt');
    approx(e.s.def, E[key].stats.def + (10 * tb(key, 'def_reduce.def')) / max);
    for (let i = 0; i < max + 10; i++) h.b.dealDamage(null, e, { amount: 1, type: 'true' });
    assert.equal(e.s.def, Math.max(0, E[key].stats.def + tb(key, 'def_reduce.def')));
  });
}

test(`${nm('enemy_1249_lysdb_2')}: negates one physical or arts hit`, () => {
  const h = arena();
  h.step();
  const e = put(h, 'enemy_1249_lysdb_2', [10, 7]);
  h.b.dealDamage(null, e, { amount: 5000, type: 'arts' });
  assert.equal(e.hp, e.s.maxHp);
  h.b.dealDamage(null, e, { amount: 1000, type: 'phys' });
  assert.ok(e.hp < e.s.maxHp);
});

test(`${nm('enemy_1402_tgshd_2')}: attackers are exposed (damage taken ×${tb('enemy_1402_tgshd_2', 'Expose.damage_scale')} for ${tb('enemy_1402_tgshd_2', 'Expose.weak[limit]')} s)`, () => {
  const h = arena({ units: [{ chessId: 't_gun', row: 11, col: 4 }] });
  h.step();
  put(h, 'enemy_1402_tgshd_2', [10, 7]);
  h.run(1.1);
  const g = h.unit('t_gun');
  approx(g.s.dmgTakenMul, tb('enemy_1402_tgshd_2', 'Expose.damage_scale'));
});

test(`${nm('enemy_1081_sotisd')}: taunt +${tb('enemy_1081_sotisd', 'taunt.taunt_level')} (operators prefer it)`, () => {
  const h = arena({ units: [{ chessId: 't_gun', row: 12, col: 3 }] });
  h.step();
  const s = put(h, 'enemy_1081_sotisd', [11, 8]);
  const o = put(h, 'enemy_1007_slime', [10, 5]);
  assert.equal(s.s.taunt, 1);
  h.run(1.5);
  assert.ok(s.stats.taken > 0);
  assert.equal(o.stats.taken, 0);
});

test(`${nm('enemy_1427_lrnazg')}: its attack hits every operator around it`, () => {
  const h = arena({ units: [{ chessId: 't_wall', row: 9, col: 5 }, { chessId: 't_wall2', row: 10, col: 5 }, { chessId: 't_wall3', row: 9, col: 6 }] });
  h.step();
  const e = put(h, 'enemy_1427_lrnazg', [9, 5]);
  h.runUntil(() => e.stats.attacks >= 1, 10);
  h.run(0.5);
  for (const id of ['t_wall', 't_wall2', 't_wall3']) assert.ok(h.unit(id).stats.taken > 0, id);
});

for (const key of ['enemy_1422_lrsldr', 'enemy_1422_lrsldr_2']) {
  test(`${nm(key)}: attacks deal arts damage while it stands on 源石污染区 (infection tiles)`, () => {
    const h = arena({ units: [{ chessId: 't_wall', row: 9, col: 5 }, { chessId: 't_wall2', row: 11, col: 6 }], flat: { rows: { 11: '##hrrriirrfrrrrrrrf##' } } });
    h.step();
    const dry = put(h, key, [9, 5]);
    const wet = put(h, key, [11, 6]);
    h.runUntil(() => dry.stats.attacks >= 1 && wet.stats.attacks >= 1, 20);
    const types = h.eventsOf('dmg');
    assert.ok(types.some((d) => d[1] === h.unit('t_wall2').id && d[3] === 'arts'));
    assert.ok(types.some((d) => d[1] === h.unit('t_wall').id && d[3] === 'phys'));
  });
}

for (const key of ['enemy_1425_lrcmra', 'enemy_1425_lrcmra_2']) {
  test(`${nm(key)}: after touching 源石污染区 it attacks with arts and pollutes around itself (HP loss, SP recovery −80 %)`, () => {
    const h = arena({ units: [{ chessId: 't_wall', row: 11, col: 6 }], flat: { rows: { 11: '##hrrriirrfrrrrrrrf##' } } });
    h.step();
    const e = put(h, key, [11, 6]);
    h.run(1.3);
    assert.equal(e.mem.ab.atkType, 'arts');
    const w = h.unit('t_wall');
    approx(w.s.spRecovery, CHESS.t_wall.stats.spRecovery * (1 + tb(key, 'OrigAura.sp_recover_ratio')));
    assert.ok(w.stats.taken >= tb(key, 'OrigAura.damage'));
  });
}

test(`${nm('enemy_1430_lrrook')}: nearby ground enemies keep ${tb('enemy_1430_lrrook', 'takeDmg.damage_scale') * 100} % of the damage they take, the chalice takes the rest as true damage`, () => {
  // PRTS 愧悔魂灵圣杯 "受到的伤害降低至5%…以此减少的伤害以真实伤害的形式由自身承担" (official enemy_lrrook[dmgCore]: DamageScale,
  // then FixedValueDamage PURE on the chalice); not for 斩杀伤害 nor flyers (upstream 0f88afbb turned the old 95 / 5 round)
  const h = arena();
  h.step();
  const c = put(h, 'enemy_1430_lrrook', [10, 7], { route: 2 });
  const o = put(h, 'enemy_1007_slime', [10, 6]);
  const share = tb('enemy_1430_lrrook', 'takeDmg.damage_scale');
  assert.ok(share > 0 && share < 0.5, `the kept share (${share})`);
  h.b.dealDamage(null, o, { amount: 100, type: 'true' });
  approx(o.s.maxHp - o.hp, 100 * share, 1e-9, 'the enemy keeps 5 %');
  approx(c.s.maxHp - c.hp, 100 * (1 - share), 1e-9, 'the chalice the rest');
  // arts on the enemy: the chalice's part is true damage, so its RES (30) cuts nothing
  assert.ok(c.s.res > 0, 'the chalice has RES');
  const c1 = c.hp, o1 = o.hp;
  h.b.dealDamage(null, o, { amount: 100, type: 'arts' });
  approx(c1 - c.hp, 100 * (1 - share), 1e-9, 'true damage on the chalice');
  assert.ok(o1 - o.hp < 100 * share + 1e-9, 'the enemy\'s 5 % before its own RES');
  // 斩杀伤害 is not shared (对斩杀伤害无效; the client skips INSTANT_KILL_LIKE_DAMAGE)
  const c2 = c.hp;
  h.b.dealDamage(null, o, { amount: 9999999, type: 'true', sourceless: true, tags: ['skill', 'execute'] });
  assert.equal(o.alive, false, 'the execute kills');
  approx(c.hp, c2, 1e-9, 'the chalice takes none of it');
  // the share is of the damage modifier as the graphs before it left it (official DamageScale on the calculated value, its
  // delta to the chalice): after DEF, after the hit's multipliers, after the hurt enemy's own shields —
  // docs/rules/sim.md 「후회하는 영혼의 성배」 (until 2026-12-13 it was of the raw amount, before all three)
  const g = put(h, 'enemy_1001_bigbo', [10, 6]);
  assert.ok(g.s.def > 0, 'an enemy with DEF');
  const calc = Math.max(1000 - g.s.def, 1000 * 0.05);
  let c4 = c.hp, g4 = g.hp;
  h.b.dealDamage(null, g, { amount: 1000, type: 'phys' });
  approx(c4 - c.hp, calc * (1 - share), 1e-6, 'the chalice takes 95 % of the damage after DEF');
  approx(g4 - g.hp, calc * share, 1e-6, 'the enemy keeps 5 % of it');
  c4 = c.hp;
  h.b.dealDamage(null, g, { amount: 100, type: 'true', mul: 2 });
  approx(c4 - c.hp, 200 * (1 - share), 1e-6, 'the hit\'s multiplier counts');
  c4 = c.hp; g4 = g.hp;
  h.b.addBuff(g, { key: 'test:shield', shield: 60 });
  h.b.dealDamage(null, g, { amount: 100, type: 'true' });
  approx(c4 - c.hp, 40 * (1 - share), 1e-6, 'the enemy\'s shield absorbs first');
  approx(g4 - g.hp, 40 * share, 1e-6);
  // event priority LOWEST (enemy_lrook[dmgCtrl]'s CreateBuff, the chalice prefab): the hurt enemy's own hit shield comes
  // first, and the chalice's DamageScale refuses the cancelled damage — docs/rules/sim.md 「후회하는 영혼의 성배」
  const s = put(h, 'enemy_1249_lysdb_2', [10, 8]);
  assert.ok(s.mem.ab.hitShield > 0, 'a hit shield of its own');
  const c3 = c.hp, s3 = s.hp;
  h.b.dealDamage(null, s, { amount: 100, type: 'arts' });
  assert.ok(c.hp === c3 && s.hp === s3, 'its own hit shield takes it: the chalice takes nothing');
  h.b.dealDamage(null, s, { amount: 100, type: 'true' });
  approx(c3 - c.hp, 100 * (1 - share), 1e-9, 'the next one is shared');
});

test(`${nm('enemy_1025_reveng')}: ATK +${tb('enemy_1025_reveng', 'atkup.atk') * 100} % below half HP`, () => {
  const h = arena();
  h.step();
  const e = put(h, 'enemy_1025_reveng', [10, 7]);
  h.b.dealDamage(null, e, { amount: e.s.maxHp * 0.6, type: 'true' });
  h.step();   // the toggle's checker reads the HP ratio on its tick (archetypes.js hpToggle)
  approx(e.s.atk, E.enemy_1025_reveng.stats.atk * (1 + tb('enemy_1025_reveng', 'atkup.atk')));
});

test(`${nm('enemy_1021_bslime')}: death blast deals ATK×${tb('enemy_1021_bslime', 'boom.atk_scale')} physical around it`, () => {
  const h = arena({ units: [{ chessId: 't_wall', row: 10, col: 6 }] });
  h.step();
  const e = put(h, 'enemy_1021_bslime', [10, 7]);
  killed(h, e, null);
  h.run(0.9);
  assert.equal(h.unit('t_wall').stats.taken, 0, 'projectile_bslime strikes as its 1 s life ends');
  h.run(0.2);
  approx(h.unit('t_wall').stats.taken, E.enemy_1021_bslime.stats.atk * tb('enemy_1021_bslime', 'boom.atk_scale'));
});

test(`${nm('enemy_1067_snslime')}: death blast deals ATK×${tb('enemy_1067_snslime', 'boom.atk_scale')} physical and chills (cold ${tb('enemy_1067_snslime', 'boom.freeze')} s)`, () => {
  const h = arena({ units: [{ chessId: 't_wall', row: 10, col: 6 }], hooks: ['statusApplied'] });
  h.step();
  const e = put(h, 'enemy_1067_snslime', [10, 7]);
  killed(h, e, null);
  h.run(1.1);                                                  // projectile_snslime: 1 s life
  const w = h.unit('t_wall');
  approx(w.stats.taken, E.enemy_1067_snslime.stats.atk * tb('enemy_1067_snslime', 'boom.atk_scale'));
  assert.equal(statuses(h, w.id, 'cold').length, 1);
});

test(`${nm('enemy_1069_icebrk_2')}: ×${tb('enemy_1069_icebrk_2', 'atkup.atk_scale')} damage against frozen targets`, () => {
  const h = arena({ units: [{ chessId: 't_wall', row: 9, col: 5 }], captureNoisy: true, hooks: ['damaged'] });
  h.step();
  h.b.applyStatus(h.unit('t_wall'), 'freeze', { duration: 30 });
  const e = put(h, 'enemy_1069_icebrk_2', [9, 5]);
  h.runUntil(() => e.stats.attacks >= 1, 10);
  const d = h.hooksOf('damaged').find((c) => c.source === e);
  approx(d.amount, e.s.atk * tb('enemy_1069_icebrk_2', 'atkup.atk_scale'));
});

test(`${nm('enemy_1026_aghost')}: unblockable`, () => {
  const h = arena({ units: [{ chessId: 't_wall', row: 9, col: 5 }] });
  h.step();
  const e = put(h, 'enemy_1026_aghost', [9, 5]);
  h.step(3);
  // its prefab holds no BLOCK_FREE buff: no mode has a `_combat` ability (data noCombat, battle/blocking.js enemyHasCombat)
  assert.ok(!enemyHasCombat(e) && !e.s.flags.unblockable && !e.blockedBy && !h.unit('t_wall').blocking.includes(e));
});

test(`${nm('enemy_1062_rager_2')}: loses ${tb('enemy_1062_rager_2', 'periodic_damage.damage')} HP per second`, () => {
  const h = arena();
  h.step();
  const e = put(h, 'enemy_1062_rager_2', [10, 7]);
  h.run(3.05);
  approx(e.s.maxHp - e.hp, 3 * tb('enemy_1062_rager_2', 'periodic_damage.damage'));
});

test(`${nm('enemy_1273_stmgun_2')}: Cannon locks the highest-max-HP unit in range, bombards the highest HP% of its 9 tiles every 0.5 s up to 10 times (arts ATK×${skb('enemy_1273_stmgun_2', 'Cannon').bb.atk_scale}), 失衡免疫 + control immunity meanwhile (PRTS)`, () => {
  const h = arena({ units: [{ chessId: 't_gun', row: 12, col: 3 }, { chessId: 't_wall', row: 11, col: 3 }], chess: { t_wall: WALL('t_wall', { stats: { maxHp: 2e7 } }) } });
  h.step();
  const far = arena({ units: [{ chessId: 't_gun', row: 12, col: 3 }] });
  far.step();
  const e0 = put(far, 'enemy_1273_stmgun_2', [10, 9]);
  e0.profile.noAttack = true;
  const s = skb('enemy_1273_stmgun_2', 'Cannon');
  far.run(s.initCooldown + 1);
  assert.ok(!far.eventsOf('fx').some((f) => f[1] === 'enemySkill' && f[4].ability === 'Cannon'), 'nobody in its range: no cast');
  const e = put(h, 'enemy_1273_stmgun_2', [11, 5]);
  e.profile.noAttack = true;
  const cast = () => h.eventsOf('fx').some((f) => f[1] === 'enemySkill' && f[4].ability === 'Cannon');
  const tel = () => h.eventsOf('fx').find((f) => f[1] === 'telegraph' && f[4].kind === 'cannon');
  const shots = () => h.eventsOf('fx').filter((f) => f[1] === 'explode' && f[4].kind === 'cannon').length;
  const taken = () => h.unit('t_wall').stats.taken + h.unit('t_gun').stats.taken;
  h.runUntil(cast, s.initCooldown + 1);
  const t0 = h.b.time;
  // the cast plays `Skill` (10 s) and holds BuffDuringCastingFixed stmgun_s[immunes] throughout; its projectile leaves at
  // the clip's OnAttack (castStrikeAt 4.033 s), picks every 0.5 s after, and each pick's buff deals the damage 0.2 s later
  const sc = e.mem.ab.sk.Cannon, at = enemiesMod.castStrikeAt(e, sc.cast, sc.bb), len = enemiesMod.castLength(e, sc.cast, sc.bb);
  assert.ok(Math.abs(at - 122 / 30) < 1e-6 && len === 10, `the clip's frame ${at}, the cast ${len} s`);
  assert.ok(e.findBuff('ab:cannon')?.flags.noDisplace, '失衡免疫 as the cast starts');
  assert.equal(h.b.applyStatus(e, 'stun', { duration: 1 }), false, '晕眩免疫 during it');
  h.run(at - 0.1);
  assert.ok(!tel(), 'no zone before the clip\'s frame');
  h.run(0.2);
  const z = tel();
  assert.ok(z && z[2] === 3 && z[3] === 11, 'centred on the highest max-HP unit\'s tile');
  h.run(0.5);
  assert.ok(shots() === 1 && taken() === 0, 'the first pick 0.5 s after the zone; its damage not yet');
  h.run(0.2);
  assert.ok(taken() > 0, 'its damage 0.2 s after the pick');
  h.runUntil(() => h.b.time >= t0 + len - 0.3, len);
  assert.equal(shots(), 10, '10 shots');
  assert.ok(e.findBuff('ab:cannon') && h.b.applyStatus(e, 'stun', { duration: 1 }) === false, 'immune to the end of the cast');
  h.run(0.5);
  assert.ok(!e.findBuff('ab:cannon') && h.b.applyStatus(e, 'stun', { duration: 1 }) !== false, 'over afterwards');
});

for (const key of ['enemy_1501_demonk', 'enemy_10018_sgrobh']) {
  test(`${nm(key)}: attacks two targets at once`, () => {
    const h = arena({ units: [{ chessId: 't_wall', row: 10, col: 6 }, { chessId: 't_wall2', row: 11, col: 7 }], captureNoisy: true, hooks: ['attack'] });
    h.step();
    const e = put(h, key, [10, 7]);
    h.runUntil(() => e.stats.attacks >= 1, 10);
    assert.equal(h.hooksOf('attack').find((c) => c.attacker === e).targets.length, 2);
  });
}

for (const key of ['enemy_2001_duckmi', 'enemy_2001_duckmi_2']) {
  // PRTS 鸭爵 "移动速度+400%" (run 4); the 鸭爵 strategy's version "受伤后移动速度+300%" (run 3): ×(1 + run)
  test(`${nm(key)}: unblockable, no attack; runs ×${1 + tb(key, 'run.attack@move_speed')} once hit`, () => {
    const h = arena();
    h.step();
    const e = put(h, key, [10, 7], { move: true });
    const v = e.s.moveSpeed;
    assert.ok(!enemyHasCombat(e), 'unblockable: no mode of its prefab has a `_combat` ability (data noCombat)');
    assert.ok(e.profile.noAttack);
    h.b.dealDamage(null, e, { amount: 1, type: 'true' });
    approx(e.s.moveSpeed, v * (1 + tb(key, 'run.attack@move_speed')));
    h.b.dealDamage(null, e, { amount: 1, type: 'true' });
    approx(e.s.moveSpeed, v * (1 + tb(key, 'run.attack@move_speed')), 1e-6, 'once');
  });
}

test(`${nm('enemy_10159_mntrjn')}: unblockable`, () => {
  const h = arena();
  h.step();
  assert.ok(!enemyHasCombat(put(h, 'enemy_10159_mntrjn', [10, 7])), 'unblockable: no mode of its prefab has a `_combat` ability (data noCombat)');
});

const BUS = 'enemy_10159_mntrjn';
test(`${nm(BUS)}: takes the ground non-machine non-leader enemies it touches on board, one a tick (hidden, held), −${-tb(BUS, 'bus.move_speed') * 100} % speed each`, () => {
  const h = arena();
  h.step();
  const bus = put(h, BUS, [10, 7], { move: true });
  const v = bus.s.moveSpeed;
  const pax = [put(h, 'enemy_1007_slime', [10, 7]), put(h, 'enemy_1006_shield', [10, 7])];
  const stay = [put(h, 'enemy_1005_yokai', [10, 7]), put(h, 'enemy_1254_lypa_2', [10, 7]), put(h, 'enemy_1001_bigbo', [10, 7]), put(h, 'enemy_1007_slime', [12, 7])];
  h.step();
  assert.deepEqual(pax.map((p) => p.hidden), [true, false], 'one a tick: its Selector picks one (`_maxNum` 1)');
  h.step();
  for (const p of pax) { assert.ok(p.alive && p.hidden, `${p.defId} on board`); assert.equal(p.mem.busOf, bus); }
  for (const o of stay) assert.ok(!o.hidden, `${o.defId} (flyer / machine / leader / out of reach) stays off`);
  approx(bus.s.moveSpeed, v * (1 + 2 * tb(BUS, 'bus.move_speed')));
  const at = pax.map((p) => [p.x, p.y]);
  h.run(2);
  pax.forEach((p, i) => { assert.ok(p.hidden); assert.deepEqual([p.x, p.y], at[i], 'a passenger does not walk'); });
});

// docs/rules/sim.md 「나무 버든비스트 승객」 (공식 클라에서 확인 2026-12-08): its Selector is a CircleRange (a 2D physics overlap
// with the enemy's 0.1 collider), sorted HATRED_DES (`_postFilter` 4), and the TargetValidator judges the one it picked
test(`${nm(BUS)}: its circle reaches an enemy's collider (0.5 + 0.1), takes the most taunting first, and a leader it picks boards nobody`, () => {
  const h = arena();
  h.step();
  const bus = put(h, BUS, [10, 7]);
  const near = put(h, 'enemy_1007_slime', [10, 7]), far = put(h, 'enemy_1007_slime', [10, 7]);
  near.x = bus.x + 0.58; far.x = bus.x - 0.62;
  h.step();
  assert.ok(near.hidden, 'centre 0.58 away: its 0.1 collider touches the 0.5 circle — sim.md 「나무 버든비스트 승객」');
  assert.ok(!far.hidden, 'centre 0.62 away: out of reach');
  const h2 = arena();
  h2.step();
  put(h2, BUS, [10, 7]);
  const first = put(h2, 'enemy_1007_slime', [10, 7]), taunting = put(h2, 'enemy_1007_slime', [10, 7]);
  taunting.s.taunt = 1;
  h2.step();
  assert.ok(taunting.hidden && !first.hidden, 'HATRED_DES: the taunting one first (targeting.js trigFirst)');
  const h3 = arena();
  h3.step();
  put(h3, BUS, [10, 7]);
  const leader = put(h3, 'enemy_1001_bigbo', [10, 7]), slime = put(h3, 'enemy_1007_slime', [10, 7]);
  leader.s.taunt = 1;
  h3.run(1);
  assert.ok(!leader.hidden && !slime.hidden, 'the Selector picks the leader, the validator refuses it: nobody boards');
});

test(`${nm(BUS)}: at most ${tb(BUS, 'bus.max_cnt')} passengers; full, it crawls at the 移动速度 floor 0.1`, () => {
  const h = arena();
  h.step();
  const bus = put(h, BUS, [10, 7], { move: true });
  const all = [];
  for (let i = 0; i < 7; i++) all.push(put(h, 'enemy_1007_slime', [10, 7]));
  for (let i = 0; i < 7; i++) h.step();
  assert.equal(all.filter((o) => o.hidden).length, tb(BUS, 'bus.max_cnt'));
  approx(bus.s.moveSpeed, 0.1);
});

test(`${nm(BUS)}: no boarding while it is stunned`, () => {
  const h = arena();
  h.step();
  const bus = put(h, BUS, [10, 7]);
  h.b.applyStatus(bus, 'stun', { duration: 5 });
  const o = put(h, 'enemy_1007_slime', [10, 7]);
  h.run(1);
  assert.ok(!o.hidden);
});

test(`${nm(BUS)}: knocked out, it drops its passengers where it stands (±0.2) and they walk on along its route`, () => {
  const h = arena();
  h.step();
  const bus = put(h, BUS, [10, 7], { move: true });
  const o = put(h, 'enemy_1007_slime', [10, 7], { move: true });
  h.step();
  assert.ok(o.hidden);
  h.run(2);
  const x = bus.x, y = bus.y, idx = bus.route.legIdx;
  killed(h, bus);
  assert.ok(!o.hidden && o.alive && o.mem.busOf === null);
  assert.ok(Math.abs(o.x - x) <= 0.2 + 1e-9 && Math.abs(o.y - y) <= 0.2 + 1e-9, `${o.x},${o.y} near ${x},${y}`);
  assert.equal(o.route.legIdx, idx);
  const from = [o.x, o.y];
  h.run(1);
  assert.ok(o.moving && (o.x !== from[0] || o.y !== from[1]), 'walks on');
});

test(`${nm(BUS)}: leaked, its passengers get off at the exit and leak too`, () => {
  const h = arena();
  h.step();
  const bus = put(h, BUS, [10, 7]);
  const o = put(h, 'enemy_1007_slime', [10, 7]);
  h.step();
  assert.ok(o.hidden);
  bus.route.legIdx = bus.route.legs.length;   // at the end of its route
  h.b.leak(bus);
  assert.ok(!o.hidden);
  h.step();
  assert.ok(!o.alive && o.removeReason === 'leak');
});

test(`${nm(BUS)}: its model form follows the passengers — 'half' from ${tb(BUS, 'bus.half_cnt')}, 'full' at ${tb(BUS, 'bus.max_cnt')}, none once they get off (silent 'phase' fx)`, () => {
  const h = arena();
  h.step();
  const bus = put(h, BUS, [10, 7], { move: true });
  const forms = () => h.eventsOf('fx').filter((f) => f[1] === 'phase' && f[4].id === bus.id).map((f) => [f[4].kind, f[4].form]);
  put(h, 'enemy_1007_slime', [10, 7]);
  h.step();
  assert.equal(bus.form ?? null, null, 'one passenger: the default skin');
  put(h, 'enemy_1007_slime', [10, 7]);
  h.step();
  assert.equal(bus.form, 'half');
  for (let i = 0; i < 3; i++) put(h, 'enemy_1007_slime', [10, 7]);
  for (let i = 0; i < 3; i++) h.step();
  assert.equal(bus.form, 'full');
  killed(h, bus);
  assert.equal(bus.form, null);
  assert.deepEqual(forms(), [['passengers', 'half'], ['passengers', 'full'], ['passengers', null]]);
});

const YMTRO = 'enemy_1302_ymtro_2';
test(`${nm(YMTRO)}: carries at most ${tb(YMTRO, 'Bus.max_cnt')} passengers, no slow, no model form`, () => {
  const h = arena();
  h.step();
  const bus = put(h, YMTRO, [10, 7], { move: true });
  const v = bus.s.moveSpeed;
  const all = [];
  for (let i = 0; i < 6; i++) all.push(put(h, 'enemy_1007_slime', [10, 7]));
  const stay = [put(h, 'enemy_1005_yokai', [10, 7]), put(h, 'enemy_1254_lypa_2', [10, 7])];
  for (let i = 0; i < 6; i++) h.step();
  assert.equal(tb(YMTRO, 'Bus.max_cnt'), 4);
  assert.equal(all.filter((o) => o.hidden).length, 4);
  for (const o of stay) assert.ok(!o.hidden, `${o.defId} (flyer / machine) stays off`);
  approx(bus.s.moveSpeed, v, 1e-9, 'no slow');
  assert.equal(bus.form ?? null, null);
});

// docs/rules/fx.md 「규정 대포 「염괴포」」 승객 표시: DurbusAbility `_UpdatePassengerEffect` shows the n-th `_passengerEffects`
test(`${nm(YMTRO)}: fx 'passengers' { id, n } at every change of its passenger count — boarding, one lost on board, the drop at its knock-out`, () => {
  const h = arena();
  h.step();
  const bus = put(h, YMTRO, [10, 7], { move: true });
  const pax = () => h.eventsOf('fx').filter((f) => f[1] === 'passengers' && f[4].id === bus.id).map((f) => f[4].n);
  h.step();
  assert.deepEqual(pax(), [], 'none while it carries none');
  const a = put(h, 'enemy_1007_slime', [10, 7]);
  h.step();
  for (let i = 0; i < 2; i++) put(h, 'enemy_1007_slime', [10, 7]);
  h.step();
  h.step();
  h.step();
  assert.deepEqual(pax(), [1, 2, 3], 'one, then two more, one a tick: one signal each tick it changes');
  killed(h, a);
  h.step();
  assert.deepEqual(pax(), [1, 2, 3, 2], 'a passenger lost on board');
  killed(h, bus);
  assert.deepEqual(pax(), [1, 2, 3, 2, 0], 'they get off as it is knocked out');
  const h2 = arena();
  h2.step();
  put(h2, BUS, [10, 7]);
  const rider = put(h2, 'enemy_1007_slime', [10, 7]);
  h2.step();
  assert.ok(rider.hidden, 'on board');
  assert.ok(!h2.eventsOf('fx').some((f) => f[1] === 'passengers'), '伊利昂的木驮兽 has no passenger mark (its riders are a skin)');
});

test(`${nm(YMTRO)}: knocked out, it drops its passengers on the centre of its tile and each walks on along its own route`, () => {
  const h = arena();
  h.step();
  const bus = put(h, YMTRO, [10, 7], { move: true });
  const own = { motion: 'WALK', start: [10, 7.2], end: [12, 2], steps: [{ t: 'wait', s: 100 }, { t: 'move', p: [12, 2] }] };
  const o = put(h, 'enemy_1007_slime', [10, 7.2], { route: own });
  const legs = JSON.stringify(o.route.legs), idx = o.route.legIdx;
  h.step();
  assert.ok(o.hidden && o.mem.busOf === bus);
  h.run(1.3);
  bus.x = 8.5; bus.y = 10.3;   // halfway between columns 8 and 9: the tile rounds half to even (body.js)
  killed(h, bus);
  assert.ok(!o.hidden && o.alive && o.mem.busOf === null);
  assert.deepEqual([o.x, o.y], [8, 10], 'the centre of the carrier\'s tile');
  assert.equal(JSON.stringify(o.route.legs), legs, 'its own route, not the carrier\'s');
  assert.equal(o.route.legIdx, idx);
});

test(`${nm('enemy_10001_trslim')}: below half HP it runs (move ×${1 + skb('enemy_10001_trslim', 'StartRun').bb.move_speed}, unblockable ${skb('enemy_10001_trslim', 'StartRun').bb.block_free_time} s)`, () => {
  const h = arena();
  h.step();
  const e = put(h, 'enemy_10001_trslim', [10, 7], { move: true });
  const v = e.s.moveSpeed;
  h.b.dealDamage(null, e, { amount: e.s.maxHp * 0.6, type: 'true' });
  h.step();
  assert.ok(!e.s.flags.unblockable, 'not before its Skill_Begin clip has played (no attack event: the end of the cast)');
  h.run(strikeOf(e, 'StartRun'));
  assert.ok(e.s.flags.unblockable);
  approx(e.s.moveSpeed, v * (1 + skb('enemy_10001_trslim', 'StartRun').bb.move_speed));
});

test(`${nm('enemy_10027_vtsk')}: entrance barrage (${skb('enemy_10027_vtsk', 'Appear').bb.times} hits on the highest-HP unit); ranged hits ×0.8; charged triple attack only when blocked`, () => {
  const h = arena({ units: [{ chessId: 't_wall', row: 10, col: 7 }, { chessId: 't_gun', row: 12, col: 3 }], captureNoisy: true, hooks: ['damaged'], chess: { t_wall: WALL('t_wall', { stats: { maxHp: 2e7 } }) } });
  h.step();
  const e = put(h, 'enemy_10027_vtsk', [10, 8]);
  h.run(5.2);   // (one hit every 0.5333 s from 1.333 s: test/local-patch.test.js)
  const barrage = h.hooksOf('damaged').filter((c) => c.source === e && !c.dmg.isAttack);
  assert.equal(barrage.length, skb('enemy_10027_vtsk', 'Appear').bb.times);
  assert.ok(barrage.every((c) => c.target === h.unit('t_wall')), 'the highest-HP unit');
  approx(barrage[0].amount, e.s.atk);
  h.runUntil(() => e.stats.attacks >= 1, 10);
  h.run(1);   // (its shot lands: since 0.2.0 the first strike comes at the clip's damage frame, after the barrage window)
  const d = h.hooksOf('damaged').find((c) => c.source === e && c.dmg.isAttack);
  approx(d.amount, e.s.atk * tb('enemy_10027_vtsk', 'range.attack@atk_scale_range'));
  // MultiCombat's `_familyMask` is COMBAT only (content/enemies.js onSkillSlot): never on its unblocked ranged attacks
  const mc = skb('enemy_10027_vtsk', 'MultiCombat');
  h.run(mc.initCooldown + 6);
  assert.ok(!e.blockedBy);
  assert.equal(h.hooksOf('damaged').filter((c) => c.source === e && !c.dmg.isAttack).length, skb('enemy_10027_vtsk', 'Appear').bb.times, 'no triple attack unblocked');
  // blocked: the charged attack's cast lands on its blocker
  const h2 = arena({ units: [{ chessId: 't_wall', row: 10, col: 7 }], captureNoisy: true, hooks: ['damaged'], chess: { t_wall: WALL('t_wall', { stats: { maxHp: 2e7 } }) } });
  h2.step();
  const e2 = put(h2, 'enemy_10027_vtsk', [10, 7]);
  h2.run(5.2);
  const n0 = h2.hooksOf('damaged').filter((c) => c.source === e2 && !c.dmg.isAttack).length;
  h2.run(mc.initCooldown + 8);
  assert.equal(e2.blockedBy, h2.unit('t_wall'));
  const extra = h2.hooksOf('damaged').filter((c) => c.source === e2 && !c.dmg.isAttack).slice(n0);
  assert.ok(extra.length === mc.bb.times && extra.every((c) => c.target === h2.unit('t_wall')), `the triple attack's hits on the blocker (${extra.length})`);
});

test(`${nm('enemy_10044_wintun')}: fast with its barrel; first hit ×${skb('enemy_10044_wintun', 'BlockedBoom').bb.blockee_atk_scale} and a buff zone for enemies`, () => {
  const h = arena({ units: [{ chessId: 't_wall', row: 9, col: 5 }], captureNoisy: true, hooks: ['damaged'] });
  h.step();
  const e = put(h, 'enemy_10044_wintun', [9, 5]);
  assert.ok(e.findBuff('ab:barrel'));
  // the speed is M1's passive (wintun_m0_t[move_speed]): it goes with the mode at the switch to M2 as it is blocked, before
  // the smash (docs/rules/render.md 「적 프리팹 모드의 클립 — 액젓 추천자·수둔 닌자」)
  h.runUntil(() => e.mode === 'M2', 5);
  assert.ok(!e.findBuff('ab:barrel'), 'blocked: M2, the barrel\'s speed (M1\'s passive wintun_m0_t[move_speed]) gone with M1 — docs/rules/render.md 「적 프리팹 모드의 클립 — 액젓 추천자·수둔 닌자」 통 이동 속도');
  assert.equal(e.stats.attacks, 0, 'before the smash');
  h.runUntil(() => e.stats.attacks >= 1, 10);
  approx(h.hooksOf('damaged').find((c) => c.source === e).amount, e.s.atk * skb('enemy_10044_wintun', 'BlockedBoom').bb.blockee_atk_scale);
  assert.ok(!e.findBuff('ab:barrel'));
  h.run(0.6);
  approx(e.s.dodgePhys, skb('enemy_10044_wintun', 'BlockedBoom').bb.prob);
});

// official client (data skillCast.blockedboom — Skills/BlockedBoom `_timeMode` 1, clip Attack 1.467 s, OnAttack 0.7 s): the
// barrel smash is that skill's cast at the attack slot and swings on its clip; the swings after it are M2's B_Attack (1.2 s,
// 0.467 s). Until 2026-11-14 the smash swung on B_Attack too.
test(`${nm('enemy_10044_wintun')}: the barrel smash swings on BlockedBoom's Attack clip (strike at 0.7 s), the next on B_Attack`, () => {
  const h = arena({ units: [{ chessId: 't_wall', row: 9, col: 5 }] });
  h.step();
  const e = put(h, 'enemy_10044_wintun', [9, 5]);
  h.runUntil(() => e.stats.attacks >= 2, 20);
  const sw = h.eventsOf('swing').filter((x) => x[1] === e.id).map((x) => x[2]);   // the strike, s into the swing
  const cast = E.enemy_10044_wintun.skillCast.blockedboom, m2 = E.enemy_10044_wintun.attackAnim.modes.M2;
  const iv = e.s.interval, at = (c) => c.hit * Math.min(c.max ?? 1, iv / c.dur);
  assert.deepEqual([cast.clip, cast.dur, cast.hit, m2.clip], ['Attack', 1.466667, 0.7, 'B_Attack']);
  assert.ok(sw.length >= 2, JSON.stringify(sw));
  approx(sw[0], at(cast), 0.002);
  approx(sw[1], at(m2), 0.002);
});

test(`${nm('enemy_10045_parrot')}: 近地悬浮; sprints when first hit (final ×M0SpeedUp.move_speed — PRTS "最终提升至300%")`, () => {
  const h = arena();
  h.step();
  const e = put(h, 'enemy_10045_parrot', [10, 7], { move: true });
  const v = e.s.moveSpeed;
  assert.ok(e.findBuff('ab:float') && e.s.flags.unblockable && e.isFlying && e.motion === 'WALK');
  h.b.dealDamage(null, e, { amount: 1, type: 'true' });
  approx(e.s.moveSpeed, v * tb('enemy_10045_parrot', 'M0SpeedUp.move_speed'));
  h.run(tb('enemy_10045_parrot', 'M0SpeedUp.duration') + 0.1);
  approx(e.s.moveSpeed, v);
});

test(`${nm('enemy_10087_hlchgr')}: spends ammo every ${tb('enemy_10087_hlchgr', 'SkillTrigger.interval')} s for permanent speed and ATK`, () => {
  const h = arena();
  h.step();
  const e = put(h, 'enemy_10087_hlchgr', [10, 7]);
  h.run(2 * tb('enemy_10087_hlchgr', 'SkillTrigger.interval') + 0.1);
  approx(e.s.atk, E.enemy_10087_hlchgr.stats.atk * (1 + 2 * skb('enemy_10087_hlchgr', 'ForeverEnhance').bb.atk_add));
});

test(`${nm('enemy_10097_crshd')}: neural damage to its blocker every second`, () => {
  const h = arena({ units: [{ chessId: 't_wall', row: 9, col: 5 }] });
  h.step();
  const e = put(h, 'enemy_10097_crshd', [9, 5]);
  h.run(2.05);
  approx(h.unit('t_wall').elem.neural, 2 * e.s.atk * tb('enemy_10097_crshd', 'block.ep_damage_ratio'));
});

test(`${nm('enemy_10116_ymgtop')}: spinning phase deals ATK×${tb('enemy_10116_ymgtop', 'RotateDamage.attack@atk_scale')} physical around it every second; 失衡 stops it`, () => {
  const h = arena({ units: [{ chessId: 't_wall', row: 10, col: 6 }] });
  h.step();
  const e = put(h, 'enemy_10116_ymgtop', [10, 7]);
  h.run(skb('enemy_10116_ymgtop', 'SwitchModeTrigger').initCooldown + 3.05);
  const w = h.unit('t_wall');
  assert.ok(w.stats.taken >= 2 * e.s.atk * tb('enemy_10116_ymgtop', 'RotateDamage.attack@atk_scale') - 1e-6);
  // pushed towards the wall (to x 6.8): still in reach, not in contact (0.8 > block radius 0.71: the wall would
  // block it)
  h.b.push(e, e.s.massLevel - 2, { from: { x: e.x + 1, y: e.y } });
  h.step();
  const t0 = w.stats.taken;
  h.run(3);
  assert.equal(w.stats.taken, t0, 'no more spin damage');
});

// official client (Enemy.OnSwitchMode detaches the Default mode's SwitchModeTrigger for the spin; a detached EnemySkill is not
// ticked): its cooldown stands still through the spin — the next spin `cooldown` s after the one before ends (from its 失衡
// too). Until 2026-11-14 it spun again the moment it stopped (cooldown 60 = rotate_duration 60).
test(`${nm('enemy_10116_ymgtop')}: the next spin comes a full cooldown after the last one ends — also after a 失衡 cut it`, () => {
  const sk = skb('enemy_10116_ymgtop', 'SwitchModeTrigger'), dur = tb('enemy_10116_ymgtop', 'EndRotate.rotate_duration');
  assert.deepEqual([sk.initCooldown, sk.cooldown, dur], [10, 60, 60]);
  const spins = (cut) => {
    const h = arena({ units: [] });
    h.step();
    const e = put(h, 'enemy_10116_ymgtop', [10, 7]);
    e.hp = e.s.maxHp = 1e9;
    const at = () => h.eventsOf('fx').filter((x) => x[1] === 'telegraph' && x[4]?.kind === 'spin' && x[4].id === e.id).length;
    const t0 = h.b.time, times = [];
    let n = 0;
    while (h.b.time - t0 < 200 && times.length < 2) {
      h.step();
      if (at() > n) { n = at(); times.push(h.b.time - t0); if (cut && times.length === 1) { h.run(5); h.b.push(e, e.s.massLevel - 2, { from: { x: e.x, y: e.y - 1 } }); } }
    }
    return times;
  };
  const [a, b] = spins(false);
  assert.ok(Math.abs(a - sk.initCooldown) < 0.2 && Math.abs(b - (a + dur + sk.cooldown)) < 0.3, `spins at ${a}, ${b}`);
  const [c, d] = spins(true);   // 失衡 5 s in: back at once, then the full cooldown
  assert.ok(Math.abs(c - sk.initCooldown) < 0.2 && d - c > 5 + sk.cooldown - 0.5 && d - c < 5 + sk.cooldown + 1.5, `spins at ${c}, ${d}`);
});

test(`${nm('enemy_10116_ymgtop')}: 漩涡形态 — no normal attack on its blocker while it spins; no spin damage while stunned (阻止攻击)`, () => {
  const h = arena({ units: [{ chessId: 't_wall', row: 10, col: 7 }] });
  h.step();
  const e = put(h, 'enemy_10116_ymgtop', [10, 7]);           // blocked by the wall
  const icd = skb('enemy_10116_ymgtop', 'SwitchModeTrigger').initCooldown;
  h.run(icd - 1);
  assert.ok(e.blockedBy && e.stats.attacks > 0, 'its blocked attack before the spin (初始形态 仅进行阻挡攻击)');
  h.run(1.5);
  const a0 = e.stats.attacks;
  h.run(4);
  assert.ok(e.profile.noAttack && e.stats.attacks === a0, `no normal attack while spinning (${e.stats.attacks - a0})`);
  const w = h.unit('t_wall');
  h.b.applyStatus(e, 'stun', { duration: 3, force: true });
  const t0 = w.stats.taken;
  h.run(2.5);
  assert.equal(w.stats.taken, t0, 'stunned: no spin damage');
});

/** |a − b| ≤ eps (absolute). */
const within = (a, b, eps, msg) => assert.ok(Math.abs(a - b) <= eps, `${msg}: ${a} vs ${b}`);
// official client (buff templates ymgtop_m0_s[switch_mode] / ymgtop_m1_t[end_rotate], Modes/M1 Talents/EndRotate, Skills/BeginAnim,
// Default's Skills/EndAnim — docs/rules/sim.md 「버프 끝 표시와 다음 버프 검사」 적 키트): the cast switches to M1 at once and the
// enemy stands for BeginAnim's Skill_Begin; end_rotate ends `rotate_duration` s later and it stands for EndAnim's Skill_End.
// Until 2026-12-12 it walked on through both and its spin damage kept the second it had counted since it was born.
test(`${nm('enemy_10116_ymgtop')}: it stands for Skill_Begin as the spin starts and for Skill_End as end_rotate ends it`, () => {
  const key = 'enemy_10116_ymgtop', begin = E[key].skillCast.beginanim.dur, end = E[key].skillCast.endanim.dur;
  const dur = tb(key, 'EndRotate.rotate_duration');
  const h = arena({ units: [] });
  h.step();
  const e = put(h, key, [10, 7], { mods: { speedMul: 0.02 } });
  e.hp = e.s.maxHp = 1e9;
  h.runUntil(() => e.mode === 'M1', 30);
  const t1 = h.b.time, x1 = e.x;
  h.runUntil(() => Math.abs(e.x - x1) > 1e-12, 5);
  within(h.b.time - t1, begin, 0.07, 'it walks on once Skill_Begin is over');
  h.runUntil(() => e.mode !== 'M1', dur + 5);
  within(h.b.time - t1, dur, 0.07, 'end_rotate ends at the end of its buff tick');
  const t2 = h.b.time, x2 = e.x;
  h.runUntil(() => Math.abs(e.x - x2) > 1e-12, 5);
  within(h.b.time - t2, end, 0.07, 'it stands for Skill_End');
  checkInvariants(h.b);
});

// 2026-12-13 (공식 클라에서 확인 — Default's Skills/SwitchModeTrigger: EnemySkill + AlwaysTrigger, cast by
// Enemy.AttackWrapper.SearchTarget only with the main attack ready): until then it spun the tick its own cooldown ended
test(`${nm('enemy_10116_ymgtop')}: its spin is cast at an attack slot — once its main attack is ready again, not between two swings`, () => {
  const key = 'enemy_10116_ymgtop', icd = skb(key, 'SwitchModeTrigger').initCooldown;
  const h = arena({ units: [{ chessId: 't_wall', row: 10, col: 7 }], captureNoisy: true });
  h.step();
  const e = put(h, key, [10, 7]);
  e.hp = e.s.maxHp = 1e9;
  let swing = null, last = -Infinity;
  h.runUntil(() => { if (e.swing && e.swing !== swing) { swing = e.swing; last = h.b.time; } return e.mode === 'M1'; }, icd + 10);
  const t = h.b.time;
  assert.ok(t >= icd - 1e-9, `${t} ≥ ${icd}`);
  assert.ok(t >= last + e.s.interval - 0.07, `the spin at ${t}: the last swing began at ${last}, interval ${e.s.interval}`);
  assert.ok(t < icd + e.s.interval + 0.07, 'at the first attack slot after its cooldown');
  assert.equal(fxOf(h, e, 'enemySkill').filter((x) => x.ability === 'SwitchModeTrigger').length, 1);
});

test(`${nm('enemy_10116_ymgtop')}: the first spin damage comes ${tb('enemy_10116_ymgtop', 'RotateDamage.interval')} s after the switch to M1`, () => {
  const key = 'enemy_10116_ymgtop', iv = tb(key, 'RotateDamage.interval');
  for (const late of [0.3, 0.6]) {
    const h = arena({ units: [{ chessId: 't_wall', row: 10, col: 6 }] });
    h.step();
    const e = put(h, key, [10, 7]);
    // a stun holds the cast `late` s past its cooldown: the switch comes that far into the enemy's own second
    h.run(skb(key, 'SwitchModeTrigger').initCooldown - 0.2);
    h.b.applyStatus(e, 'stun', { duration: 0.2 + late, force: true });
    h.runUntil(() => e.mode === 'M1', 30);
    const t1 = h.b.time, w = h.unit('t_wall');
    h.runUntil(() => w.stats.taken > 0, 5);
    within(h.b.time - t1, iv, 0.07, `the first damage (the switch ${late} s late)`);
  }
});

test(`${nm('enemy_10118_ymgprc')}: double hits; after ${skb('enemy_10118_ymgprc', 'PowerAttack').spCost} attacks the next double hit is ×${skb('enemy_10118_ymgprc', 'PowerAttack').bb.atk_scale}`, () => {
  const h = arena({ units: [{ chessId: 't_wall', row: 9, col: 5 }], captureNoisy: true, hooks: ['damaged'] });
  h.step();
  const e = put(h, 'enemy_10118_ymgprc', [9, 5]);
  const n = skb('enemy_10118_ymgprc', 'PowerAttack').spCost + 1;                 // 4th attack (enemy SP +1 per attack)
  h.runUntil(() => e.stats.attacks >= n + 1, 60);
  const d = h.hooksOf('damaged').filter((c) => c.source === e).map((c) => Math.round(c.amount));
  const a = Math.round(e.s.atk), p = Math.round(e.s.atk * skb('enemy_10118_ymgprc', 'PowerAttack').bb.atk_scale);
  const exp = [];
  for (let i = 1; i <= n + 1; i++) exp.push(...(i === n ? [p, p] : [a, a]));
  assert.deepEqual(d.slice(0, exp.length), exp);
});

test(`${nm('enemy_10127_rkmbst_2')}: M0 shield — physical / arts damage taken ×${1 - tb('enemy_10127_rkmbst_2', 'M0Shield.damage_resistance')}, ASPD +${tb('enemy_10127_rkmbst_2', 'M0Shield.attack_speed')}, no barrier for the players`, () => {
  // rkmbst_m0_t[shield]: its stone blocks only a 矿工游击队's (enemy_mcreep_self_mark) physical damage; every other source
  // takes the DamageScale branch (PHYSICAL_AND_MAGICAL) — docs/rules/sim.md 「변종 맹글러비스트 α의 돌 방패」
  const h = arena();
  h.step();
  const e = put(h, 'enemy_10127_rkmbst_2', [10, 7]);
  const keep = 1 - tb('enemy_10127_rkmbst_2', 'M0Shield.damage_resistance');
  assert.equal(e.s.aspd, 100 + tb('enemy_10127_rkmbst_2', 'M0Shield.attack_speed'));
  assert.ok(!(e.s.shield > 0), 'no barrier takes the players\' damage first');
  approx(e.s.physTakenMul, keep);
  approx(e.s.artsTakenMul, keep);
  assert.equal(e.s.dmgTakenMul, 1, 'true damage is not in its DamageScale mask');
  for (const [type, mul] of [['phys', keep], ['arts', keep], ['true', 1]]) {
    const before = e.hp;
    h.b.dealDamage(null, e, { amount: 1000, type, defIgnorePct: 1, resIgnorePct: 1 });
    approx(before - e.hp, 1000 * mul, 1e-6, type);
  }
});

test(`${nm('enemy_10156_mncrer')}: its death heals the enemies around it as its projectile's 0.7 s life ends`, () => {
  // docs/rules/sim.md 「투사체의 출발·도착 점」 적이 쏘는 탄: a prefab without a muzzle shoots from its animator's foot — the
  // projectile is born (it is not a null start point), stays, and heals within Boom.projectile_range as its life ends
  const h = arena();
  h.step();
  const e = put(h, 'enemy_10156_mncrer', [10, 7]);
  const o = put(h, 'enemy_1007_slime', [10, 6.5]);
  const far = put(h, 'enemy_1007_slime', [10, 4]);
  for (const u of [o, far]) h.b.dealDamage(null, u, { amount: 500, type: 'true' });
  const hp = o.hp, farHp = far.hp, amt = e.s.atk * tb('enemy_10156_mncrer', 'Boom.heal_scale');
  assert.ok(amt > 0 && tb('enemy_10156_mncrer', 'Boom.projectile_range') > 0, 'the data holds the heal');
  killed(h, e, null);
  h.run(0.6);
  assert.equal(o.hp, hp, 'not yet: the projectile heals as it stops (LIMITED life 0.7 s)');
  h.run(0.3);
  approx(o.hp - hp, Math.min(500, amt), 1e-6, 'healed by ATK × heal_scale as the life ends');
  assert.equal(far.hp, farHp, 'outside projectile_range: not healed');
  // docs/rules/fx.md 「적 이펙트 바인딩」 쓰러질 때 재능 이펙트: EmitProjectile still succeeds, so enemy_mncrer_heal_water's
  // CreateEffect enemy_mncrer_die_start follows — the kit names that moment (ON_OWNER_KILLED), not when silenced
  assert.deepEqual(fxOf(h, e, 'ownerKilled').map((x) => [x.buff, x.ev]), [['enemy_mncrer_heal_water', 3]],
    'its death names the talent buff\'s ON_OWNER_KILLED moment (fx \'ownerKilled\')');
  const s = put(h, 'enemy_10156_mncrer', [10, 8]);
  h.b.applyStatus(s, 'silence', { duration: 30 });
  killed(h, s, null);
  assert.deepEqual(fxOf(h, s, 'ownerKilled'), [], 'silenced: its CheckAbnormalFlag SILENCED stops the list before the effect');
});

test(`${nm('enemy_10162_mnctpt')}: three hits per attack with a small splash`, () => {
  const h = arena({ units: [{ chessId: 't_wall', row: 10, col: 4 }] });
  h.step();
  const e = put(h, 'enemy_10162_mnctpt', [10, 7]);
  h.runUntil(() => e.stats.attacks >= 1, 10);
  h.run(1.2); // stones thrown at 0, 0.3 and 0.6 s (Attack.attack@hit_interval), each flying 3 tiles at 8 tiles/s
  approx(h.unit('t_wall').stats.taken, tb('enemy_10162_mnctpt', 'Attack.attack@times') * e.s.atk);
});

test(`${nm('enemy_2010_csdcr')}: neural on hit; after ${tb('enemy_2010_csdcr', 'AttackSpeedUp.stack_cnt')} hits taken every enemy gets ASPD +${tb('enemy_2010_csdcr', 'AttackSpeedUp.attack_speed')}`, () => {
  const h = arena({ units: [{ chessId: 't_wall', row: 9, col: 5 }] });
  h.step();
  const e = put(h, 'enemy_2010_csdcr', [9, 5]);
  const o = put(h, 'enemy_1007_slime', [11, 8]);
  h.runUntil(() => e.stats.attacks >= 1, 10);
  h.run(0.5);
  approx(h.unit('t_wall').elem.neural, e.s.atk * tb('enemy_2010_csdcr', 'attack.attack@ep_damage_ratio') * e.stats.attacks);
  for (let i = 0; i < tb('enemy_2010_csdcr', 'AttackSpeedUp.stack_cnt'); i++) h.b.dealDamage(null, e, { amount: 1, type: 'true' });
  assert.equal(o.s.aspd, 100 + tb('enemy_2010_csdcr', 'AttackSpeedUp.attack_speed'));
});

test(`${nm('enemy_1364_spnaxe_2')}: heals and stacks ATK when a unit within ${tb('enemy_1364_spnaxe_2', 'Attack.range_radius')} tile is knocked out; leaves 2 血珀 in place`, () => {
  const h = arena();
  h.step();
  const e = put(h, 'enemy_1364_spnaxe_2', [10, 7]);
  const o = put(h, 'enemy_1007_slime', [10, 6.5]);
  const far = put(h, 'enemy_1007_slime', [10, 5.8]);                 // 1.2 tiles away: outside Attack.range_radius
  h.b.dealDamage(null, e, { amount: 5000, type: 'true' });
  const hp = e.hp;
  killed(h, far, null);
  assert.equal(e.hp, hp);
  killed(h, o, null);
  approx(e.hp - hp, e.s.maxHp * tb('enemy_1364_spnaxe_2', 'Attack.hp_ratio'));
  approx(e.s.atk, E.enemy_1364_spnaxe_2.stats.atk * (1 + tb('enemy_1364_spnaxe_2', 'Attack.atk')));
  const total = h.b.total;
  const x = e.x, y = e.y;
  killed(h, e, null);
  const seeds = alive(h, 'enemy_1367_dseed');
  assert.equal(seeds.length, tb('enemy_1364_spnaxe_2', 'Summon.cnt'));
  assert.equal(h.b.total, total, '血珀 are not counted (no altar in this mode)');
  h.run(5);                                                                     // (they bleed out within 10 s: 血珀 below)
  for (const d of seeds) { assert.ok(d.alive); assert.ok(Math.hypot(d.x - x, d.y - y) < 0.5, 'stays where it fell'); }
  checkInvariants(h.b);
});

// leaders that only appear as bounties
test(`${nm('enemy_1050_lslime')}: 4 targets, burning DoT on hit, ASPD up below half, self-blast while blocked`, () => {
  const h = arena({ units: [{ chessId: 't_wall', row: 9, col: 5 }, { chessId: 't_wall2', row: 10, col: 6 }] });
  h.step();
  const e = put(h, 'enemy_1050_lslime', [9, 5]);
  assert.equal(e.profile.maxTargets, 4);
  h.runUntil(() => e.stats.attacks >= 1, 10);
  h.run(0.5);
  assert.ok(h.unit('t_wall').findBuff('ab:burnDot'));
  h.b.dealDamage(null, e, { amount: e.s.maxHp * 0.6, type: 'true' });
  h.step();   // (the HP-ratio checker's tick)
  assert.equal(e.s.aspd, 100 + tb('enemy_1050_lslime', 'selfbuff.attack_speed'));
  h.run(tb('enemy_1050_lslime', 'rangedamage.interval'));
  assert.ok(h.eventsOf('fx').some((f) => f[1] === 'explode' && f[4].kind === 'selfBlast'));
});

// PRTS 碎骨 天赋: "未被阻挡时发射榴弹对目标及其周围八格的我方单位造成相当于攻击力26%的物理伤害，并令其在5秒内防御力下降50%" ("榴弹对主
// 目标造成物理普通伤害，对溅射目标造成物理溅射伤害") — community report #14: until 0.1.3 the target took a full attack and the 4
// orthogonal neighbours 100 % ATK (no diagonal), DEF down for 3 s
test(`${nm('enemy_1500_skulsr')}: an unblocked attack is a grenade — 26 % ATK on the target and on its 8 surrounding tiles, DEF −50 % for 5 s; blocked a plain hit; ATK up below half`, () => {
  // t_wall3 is the one in range (√5): the target; t_wall2 on its diagonal, t_wall two tiles away
  const h = arena({ units: [{ chessId: 't_wall', row: 11, col: 3 }, { chessId: 't_wall2', row: 12, col: 4 }, { chessId: 't_wall3', row: 11, col: 5 }], captureNoisy: true, hooks: ['statusApplied', 'damaged'] });
  h.step();
  const e = put(h, 'enemy_1500_skulsr', [10, 7]);
  h.runUntil(() => e.stats.attacks >= 1, 10);
  h.run(1);
  const by = (u) => h.hooksOf('damaged').filter((c) => c.source === e && c.target === u);
  const main = h.unit('t_wall3'), diag = h.unit('t_wall2'), far = h.unit('t_wall');
  assert.equal(by(main).length, 1);
  assert.ok(by(main)[0].dmg.isAttack, 'the target: the attack itself (普通伤害)');
  approx(by(main)[0].amount, 0.26 * e.s.atk);
  assert.equal(by(diag).length, 1, 'a diagonal neighbour is splashed (周围八格)');
  assert.ok(!by(diag)[0].dmg.isAttack && by(diag)[0].dmg.tags.includes('splash'));
  approx(by(diag)[0].amount, 0.26 * e.s.atk);
  assert.equal(by(far).length, 0, 'two tiles away: outside the 3×3');
  for (const u of [main, diag]) {
    const d = statuses(h, u.id, 'defDown');
    assert.equal(d.length, 1);
    approx(d[0].duration, 5);
    approx(d[0].value, -tb('enemy_1500_skulsr', 'defdown.def'));
  }
  assert.equal(statuses(h, far.id, 'defDown').length, 0);
  h.b.dealDamage(null, e, { amount: e.s.maxHp * 0.6, type: 'true' });
  h.step();   // (the HP-ratio checker's tick)
  approx(e.s.atk, E.enemy_1500_skulsr.stats.atk * (1 + tb('enemy_1500_skulsr', 'atkup.atk')));
  // blocked: its plain melee hit, no splash, no DEF down
  const hb = arena({ units: [{ chessId: 't_wall', row: 10, col: 7 }, { chessId: 't_wall2', row: 11, col: 7 }], captureNoisy: true, hooks: ['statusApplied', 'damaged'] });
  hb.step();
  const eb = put(hb, 'enemy_1500_skulsr', [10, 7]);
  hb.step();
  eb.atkCd = 0;                                              // (its first tick, before the block, threw a grenade)
  const n0 = hb.hooksOf('damaged').length, s0 = hb.hooksOf('statusApplied').length;
  hb.runUntil(() => hb.hooksOf('damaged').slice(n0).some((c) => c.source === eb && c.dmg.isAttack), 10);
  hb.run(0.5);
  assert.equal(eb.blockedBy, hb.unit('t_wall'));
  const hits = hb.hooksOf('damaged').slice(n0).filter((c) => c.source === eb);
  assert.deepEqual(hits.map((c) => [c.target.defId, c.dmg.isAttack]), [['t_wall', true]]);
  approx(hits[0].amount, eb.s.atk);
  assert.equal(hb.hooksOf('statusApplied').slice(s0).filter((c) => c.status === 'defDown').length, 0);
});

test(`${nm('enemy_1502_crowns')}: blinks past its blocker`, () => {
  const h = arena({ units: [{ chessId: 't_wall', row: 9, col: 5 }] });
  h.step();
  const e = put(h, 'enemy_1502_crowns', [9, 7], { move: true });
  h.run(skb('enemy_1502_crowns', 'blink').initCooldown + 1 + strikeOf(e, 'blink'));   // (its ActiveBuffAbility's spell, a fixed update in)
  assert.ok(e.x < 5 - 0.5, `x ${e.x}`);
});

test(`${nm('enemy_1504_cqbw')}: C4 blasts (ATK×${skb('enemy_1504_cqbw', 'C4').bb.atk_scale}) as its charge's ${skb('enemy_1504_cqbw', 'C4').proj.life} s life ends`, () => {
  const h = arena({ units: [{ chessId: 't_wall', row: 10, col: 6 }] });
  h.step();
  const e = put(h, 'enemy_1504_cqbw', [10, 7]);
  e.profile.noAttack = true;
  const s = skb('enemy_1504_cqbw', 'C4');
  h.run(s.initCooldown + strikeOf(e, 'C4') + s.proj.life - 0.3);   // (the charge goes on at the ability's spell, `_preDelay` in)
  assert.equal(h.unit('t_wall').stats.taken, 0, 'not before the charge ends');
  h.run(0.6);
  approx(h.unit('t_wall').stats.taken, e.s.atk * s.bb.atk_scale);
});

// 2026-11-14 (공식 클라에서 확인, docs/rules/sim.md 「적 스킬 = 일반 공격 차례」 시전 길이): projectile_enemy_cqbw_s1 hits its target
// alone as it stops (no hit behaviour, no collider); the cast waits for it and at least its 4.8 s clip; a cut cast clears it
// — and a stopped charge still hits (Projectile.OnProjectileStop → _DealHitTraceTarget). Until then a 1 s fuse and a 1-tile blast.
/** The C4 blasts of W `e` (damage of ATK × atk_scale from it), recorded from now on: { t, id }. */
function c4Log(h, e) {
  const k = skb('enemy_1504_cqbw', 'C4').bb.atk_scale, out = [];
  h.b.on('damaged', (c) => { if (c.source === e && Math.abs(c.amount - e.s.atk * k) < 1e-6) out.push({ t: h.b.time, id: c.target.id }); });
  return out;
}
const skillCasts = (h, e, name) => {
  const at = [];
  const fx = h.b.fx.bind(h.b);
  h.b.fx = (kind, o) => { if (kind === 'enemySkill' && o.id === e.id && o.ability === name) at.push(h.b.time); return fx(kind, o); };
  return at;
};

test(`${nm('enemy_1504_cqbw')}: the charge hits its target alone; the cast lasts the 4.8 s clip; a stun mid-charge blows it at once`, () => {
  const s = skb('enemy_1504_cqbw', 'C4');
  const go = (stunAt) => {
    const h = arena({ units: [{ chessId: 't_wall', row: 10, col: 6 }, { chessId: 't_wall2', row: 10, col: 5 }] });
    h.step();
    const e = put(h, 'enemy_1504_cqbw', [10, 7]);
    const casts = skillCasts(h, e, s.prefabKey), blasts = c4Log(h, e);
    h.runUntil(() => casts.length > 0, s.initCooldown + 5);
    const t0 = casts[0];
    if (stunAt != null) { h.run(stunAt); h.b.applyStatus(e, 'stun', { duration: 0.5 }); h.step(); return { h, e, t0, blasts }; }
    h.run(s.proj.life + 0.2);
    assert.ok(e.castLeft > 0, 'still casting after the charge: the clip is longer');
    h.runUntil(() => !(e.castLeft > 0), 3);
    approx(h.b.time - t0, E.enemy_1504_cqbw.skillCast.c4.dur, 2 * h.TICK, 'the cast ends with its clip');
    return { h, e, t0, blasts };
  };
  const a = go(null);
  assert.deepEqual(a.blasts.map((x) => x.id), [a.h.unit('t_wall').id], 'one blast, on the target only — its neighbour is not hit');
  // (the charge goes on at the ability's spell, `_preDelay` 0.6 s in: content/enemies.js castStrikeAt)
  approx(a.blasts[0].t - a.t0, E.enemy_1504_cqbw.skillCast.c4.pre + s.proj.life, 2 * a.h.TICK, 'the charge blows as its life ends');
  const c = go(1);
  assert.deepEqual(c.blasts.map((x) => x.id), [c.h.unit('t_wall').id], 'the cut cast\'s charge blows');
  assert.ok(c.blasts[0].t - c.t0 < 1.2, `at the cut, not after its life (${(c.blasts[0].t - c.t0).toFixed(2)} s)`);
  assert.ok(!(c.e.castLeft > 0), 'the cast is cut');
  c.h.run(s.proj.life);
  assert.equal(c.blasts.length, 1, 'no second blast later');
});

test(`${nm('enemy_1504_cqbw')}: below half HP the C4 goes on up to 3 targets (mode T1's selector)`, () => {
  const h = arena({ units: [[9, 6], [10, 6], [11, 6], [10, 5]].map(([row, col], i) => ({ chessId: ['t_wall', 't_wall2', 't_wall3', 't_wall4'][i], row, col })) });
  h.step();
  const e = put(h, 'enemy_1504_cqbw', [10, 7]);
  h.b.loseHp(e, e.s.maxHp * 0.6);
  const blasts = c4Log(h, e);
  h.run(skb('enemy_1504_cqbw', 'C4').initCooldown + skb('enemy_1504_cqbw', 'C4').proj.life + e.s.interval + 0.5);
  assert.equal(new Set(blasts.map((x) => x.id)).size, 3);
});

test(`${nm('enemy_2050_smsha')}: 【反自然馈赠】 a freeze as the chain leaves cuts the cast — no jump lands (it is stun-immune)`, () => {
  const h = arena();
  h.step();
  const e = put(h, 'enemy_2050_smsha', [10, 8]);
  const others = [[10, 6], [10, 5], [11, 4]].map((p) => put(h, 'enemy_1007_slime', p));
  const casts = skillCasts(h, e, 'ChainBuff');
  h.runUntil(() => casts.length > 0, skb('enemy_2050_smsha', 'ChainBuff').initCooldown + 3);
  assert.ok(h.b.applyStatus(e, 'freeze', { duration: 0.5 }), 'frozen');
  h.run(1);
  assert.deepEqual(others.map((o) => !!o.findBuff('ab:chainBuff')), [false, false, false]);
});

test(`${nm('enemy_1509_mousek')}: opening arts-only barrier (${tb('enemy_1509_mousek', 'shield.dynamic')}) with DEF +${tb('enemy_1509_mousek', 'defup.def')} while it holds; ×${tb('enemy_1509_mousek', 'enrage.damage_scale')} damage below half`, () => {
  const h = arena();
  h.step();
  const e = put(h, 'enemy_1509_mousek', [10, 7]);
  h.run(0.3);
  const cap = tb('enemy_1509_mousek', 'shield.dynamic'), res = E.enemy_1509_mousek.stats.res;
  assert.equal(e.s.def, E.enemy_1509_mousek.stats.def + tb('enemy_1509_mousek', 'defup.def'));
  // arts is absorbed after RES (like a shield); physical and true damage pass the barrier
  assert.equal(h.b.dealDamage(null, e, { amount: 1000, type: 'arts' }), 0);
  approx(e.mem.ab.list[0].left, 3 * cap - 1000 * (1 - res / 100), 1e-6, 'three layers of the whole shield.dynamic (PRTS 14001)');
  approx(h.b.dealDamage(null, e, { amount: 500, type: 'true' }), 500);
  // layer a spent first, then b — each a status naming its client buff; the DEF bonus stays to the last
  assert.equal(h.b.dealDamage(null, e, { amount: (cap - 1000 * (1 - res / 100)) / (1 - res / 100), type: 'arts' }), 0);
  assert.deepEqual([1, 2, 3].map((i) => !!e.findBuff(`ab:sandDef[${i}]`)), [false, true, true], 'layer a broken');
  assert.equal(e.s.def, E.enemy_1509_mousek.stats.def + tb('enemy_1509_mousek', 'defup.def'), 'DEF bonus while b and c hold');
  const need = e.mem.ab.list[0].left / (1 - res / 100);
  approx(h.b.dealDamage(null, e, { amount: need + 1000, type: 'arts' }), 1000 * (1 - res / 100), 1e-6, 'overflow past the barrier');
  assert.equal(e.s.def, E.enemy_1509_mousek.stats.def, 'barrier broken ⇒ DEF bonus gone');
  h.b.loseHp(e, e.s.maxHp * 0.6);   // a 流失 counts: the HP-ratio checker reads it on its tick
  h.step();
  approx(e.s.dmgDealtMul, tb('enemy_1509_mousek', 'enrage.damage_scale'));
});

test(`${nm('enemy_1509_mousek')}: 【唱沙】 ${skb('enemy_1509_mousek', 'DriftSand').bb.damage} physical on the highest-max-HP unit's cross; 【沙狱】 ATK ${skb('enemy_1509_mousek', 'SandStorm').bb.atk * 100} % and ${skb('enemy_1509_mousek', 'SandStorm').bb.damage} arts/s on the lowest-max-HP unit and those around it`, () => {
  // their projectiles (공식 클라에서 확인 — [uc]projectiles): 【唱沙】 a 1 × 7 + 7 × 1 cross on its unit, hit as it lands (an
  // AttachToTarget: the step after the spell); 【沙狱】 a 3 × 3 box that stays its 15 s life and hits whoever is in it every second (31 of the
  // client's ticks) from the step after the spell — `damage` arts each time, ATK `atk` for `duration` s not renewed while it holds (docs/rules/sim.md 「래트킹·'즈자이'의 투사체」)
  const big = WALL('t_wall', { stats: { maxHp: 2e7 } });
  const small = WALL('t_wall3', { stats: { maxHp: 5e6 }, atk: 100 });
  const h = arena({ units: [{ chessId: 't_wall', row: 10, col: 4 }, { chessId: 't_wall2', row: 10, col: 5 }, { chessId: 't_wall3', row: 12, col: 8 }, { chessId: 't_wall4', row: 11, col: 4 },
    { chessId: 't_gun', row: 10, col: 7 }, { chessId: 't_mage', row: 10, col: 8 }],
    chess: { t_wall: big, t_wall3: small, t_gun: WALL('t_gun'), t_mage: WALL('t_mage') }, kits: { t_gun: NOATK, t_mage: NOATK } });
  h.step();
  const e = put(h, 'enemy_1509_mousek', [9, 9]);
  e.profile.noAttack = true;
  const ds = skb('enemy_1509_mousek', 'DriftSand'), ss = skb('enemy_1509_mousek', 'SandStorm');
  assert.deepEqual([ds.proj.move, ds.proj.land, ss.proj.move, ss.proj.land, ss.proj.life], ['ATTACH', 0, 'ATTACH', 0, 15], 'both projectiles reach in their first turn');
  h.run(ds.initCooldown + strikeOf(e, 'DriftSand') + 0.1);   // (at the ability's spell: the clip's attack event)
  approx(h.unit('t_wall').stats.taken, ds.bb.damage, 1e-6, 'target');
  approx(h.unit('t_wall2').stats.taken, ds.bb.damage, 1e-6, 'cross neighbour');
  approx(h.unit('t_wall4').stats.taken, ds.bb.damage, 1e-6, 'cross neighbour');
  approx(h.unit('t_gun').stats.taken, ds.bb.damage, 1e-6, 'three tiles along the cross');
  assert.equal(h.unit('t_mage').stats.taken, 0, 'four tiles along: outside the cross');
  assert.equal(h.unit('t_wall3').stats.taken, 0);
  const w3 = h.unit('t_wall3');
  h.run(ss.initCooldown - h.b.time + strikeOf(e, 'SandStorm') + 0.1);
  const t0 = h.b.time;
  approx(w3.s.atk, 100 * (1 + ss.bb.atk));
  approx(w3.stats.taken, ss.bb.damage, 1e-6, 'the first hit as it lands');
  assert.equal(h.unit('t_mage').stats.taken, 0, 'two rows above: outside the box');
  h.run(1.05);
  approx(w3.stats.taken, 2 * ss.bb.damage, 1e-6, 'a second later');
  h.run(16 - (h.b.time - t0));
  approx(w3.stats.taken, 15 * ss.bb.damage, 1e-6, 'once a second over its 15 s life');
  assert.ok(!w3.findBuff('ab:sandStorm'), 'the ATK debuff of its first hit ran out (UNIQUE: the later hits did not renew it)');
  checkInvariants(h.b);
});

test(`${nm('enemy_1509_mousek')}: its first attack slot from ${skb('enemy_1509_mousek', 'Mark').initCooldown} s casts Skills/Mark once (Skill_1, standing): at the clip's attack event mousek_mark[a] goes on the lowest-max-HP unit and [b] on the highest, and follows them`, () => {
  // docs/rules/sim.md 「적 스킬 = 일반 공격 차례」 래트킹의 표식 — AbilityParallelGroup of two GloballUniqueBuffAbility,
  // priority 1, initial cooldown 1, `_maxTriggerTime` 1, no `_resetMainAbilityCdWhenCastEnd`
  const mk = skb('enemy_1509_mousek', 'Mark'), cast = E.enemy_1509_mousek.skillCast.mark;
  assert.deepEqual([mk.priority, mk.cooldown, cast.kind, cast.subs.map((c) => c.clip)], [1, 9999, 'par', ['Skill_1', 'Skill_1']], 'the data the kit reads');
  const h = arena({ units: [{ chessId: 't_wall', row: 10, col: 8 }, { chessId: 't_wall2', row: 12, col: 6 }, { chessId: 't_wall3', row: 12, col: 3 }, { chessId: 't_wall4', row: 11, col: 2 }],
    chess: { t_wall: WALL('t_wall', { stats: { maxHp: 2e7 } }), t_wall3: WALL('t_wall3', { stats: { maxHp: 5e6 } }), t_wall4: WALL('t_wall4', { stats: { maxHp: 6e6 } }) }, captureNoisy: true });
  h.step();
  const e = put(h, 'enemy_1509_mousek', [9, 9]);
  const casts = (name) => h.eventsOf('fx').filter((f) => f[1] === 'enemySkill' && f[4].id === e.id && f[4].ability === name);
  assert.ok(h.runUntil(() => casts('Mark').length > 0, 5), 'the mark is cast at an attack slot');
  const t0 = h.b.time;
  assert.ok(t0 >= mk.initCooldown - 1e-9, `not before its initial cooldown (${t0})`);
  // (its main attack was ready at once and swung at the unit in range at the start; the next slot is the mark's)
  const a0 = e.stats.attacks;
  assert.ok(!e.swing, 'in place of the attack');
  const len = enemiesMod.castLength(e, cast, {}), hit = enemiesMod.castStrikeAt(e, cast.subs[0], {});
  approx(len, cast.subs[0].dur, 1e-9, 'it stands the clip');
  assert.ok(e.castLeft > 0, 'standing');
  const [w1, w2, w3, w4] = ['t_wall', 't_wall2', 't_wall3', 't_wall4'].map((id) => h.unit(id));
  const marked = (k) => h.allies().filter((u) => u.findBuff(k));
  h.run(hit - (h.b.time - t0) - 0.05);
  assert.equal(marked('ab:mousekMark[a]').length + marked('ab:mousekMark[b]').length, 0, 'nothing before the clip\'s attack event');
  h.run(0.1);
  const a = w3.findBuff('ab:mousekMark[a]'), bb = w1.findBuff('ab:mousekMark[b]');
  assert.ok(a && a.fxTag === 'buff:mousek_mark[a]' && a.visible && a.mods == null, 'mousek_mark[a] on the lowest max HP, no stat');
  assert.ok(bb && bb.fxTag === 'buff:mousek_mark[b]', 'mousek_mark[b] on the highest max HP');
  assert.deepEqual([marked('ab:mousekMark[a]').length, marked('ab:mousekMark[b]').length], [1, 1], 'one unit each');
  // the main attack's interval runs from the cast's start (Cast → ResetCooldown; no reset as it ends)
  h.run(e.s.interval - (h.b.time - t0) - 0.1);
  assert.ok(!e.swing && e.stats.attacks === a0, 'no attack within the interval');
  assert.ok(h.runUntil(() => !!e.swing, 0.3), 'then the attack swings, one interval after the mark began (not after its end)');
  // the marks follow the selectors' picks
  h.b.kill(w3, null);
  h.step(); h.step();
  assert.ok(w4.findBuff('ab:mousekMark[a]') && !w2.findBuff('ab:mousekMark[a]'), '[a] moved to the next lowest');
  h.run(60);
  assert.equal(casts('Mark').length, 1, '`_maxTriggerTime` 1');
  h.b.kill(e, null);
  h.step();
  assert.ok(!h.allies().some((u) => u.findBuff('ab:mousekMark[a]') || u.findBuff('ab:mousekMark[b]')), 'its marks go with it');
  checkInvariants(h.b); assert.deepEqual(h.b.errors, []);
  // a cast cut before the attack event marks no one, and the skill is spent (CastToTarget counts it as the cast starts)
  const h2 = arena({ units: [{ chessId: 't_wall', row: 10, col: 8 }], captureNoisy: true });
  h2.step();
  const e2 = put(h2, 'enemy_1509_mousek', [9, 9]);
  const casts2 = () => h2.eventsOf('fx').filter((f) => f[1] === 'enemySkill' && f[4].id === e2.id && f[4].ability === 'Mark');
  assert.ok(h2.runUntil(() => casts2().length > 0, 5));
  h2.run(0.5);
  interruptEnemyCast(h2.b, e2);
  h2.run(30);
  assert.ok(!h2.unit('t_wall').findBuff('ab:mousekMark[b]') && !h2.unit('t_wall').findBuff('ab:mousekMark[a]'), 'no mark after a cut');
  assert.equal(casts2().length, 1, 'not cast again');
  assert.deepEqual(h2.b.errors, []);
});

test('real match path: 鼠王 casts Skills/Mark at its first attack slot and marks the one operator with both mousek_mark[a] and [b] at the clip\'s attack event', async () => {
  // docs/rules/sim.md 「적 스킬 = 일반 공격 차례」 래트킹의 표식
  const { makeMatch, give } = await import('../match/harness.js');
  const { buildBattleSpec, createBattleFromSpec } = await import('../../server/sim/spec.js');
  const mh = makeMatch({ mode: 'solo', difficulty: 'NORMAL', humans: 1, seed: 11 }).start();
  mh.toPrep(3);
  const m = mh.m, ps = mh.ps('p_0');
  for (const p of [...ps.board.values(), ...ps.hand.filter(Boolean)]) if (p.kind === 'chess') ps.returnCopies(p);
  ps.board.clear(); ps.hand.fill(null); ps.recompute();
  give(m, ps, 'chess_char_1_03_a', 'board', [10, 5]);
  const spec = buildBattleSpec({ ...m._normalOpts(ps), battleId: 'mousek-mark', fieldId: 'n:p_0', kind: 'normal', content: m.battleContent, timeLimit: 60,
    spawns: [{ time: 0, enemyKey: 'enemy_1509_mousek', routeIndex: 0, count: 1, interval: 0, pos: [10, 7], mods: { speedMul: 0 } }] });
  const b = createBattleFromSpec(JSON.parse(JSON.stringify(spec)), m.ds);
  const casts = [];
  const fx = b.fx.bind(b);
  b.fx = (kind, p) => { if (kind === 'enemySkill' && p && p.ability === 'Mark') casts.push(b.time); return fx(kind, p); };
  b.start();
  const u = b.allyUnits.find((x) => x.kind === 'op');
  b.addBuff(u, { key: 'test:tough', duration: Infinity, flags: { invulnerable: true } });
  while (b.time < 20 && !casts.length) b.step();
  assert.equal(casts.length, 1, 'the mark is cast');
  const e = b.enemies.find((x) => x.defId === 'enemy_1509_mousek');
  const hit = enemiesMod.castStrikeAt(e, E.enemy_1509_mousek.skillCast.mark.subs[0], {});
  while (b.time < casts[0] + hit - 0.05) b.step();
  assert.ok(!u.findBuff('ab:mousekMark[a]') && !u.findBuff('ab:mousekMark[b]'), 'not before the attack event');
  while (b.time < casts[0] + hit + 0.05) b.step();
  assert.equal(u.findBuff('ab:mousekMark[a]')?.fxTag, 'buff:mousek_mark[a]', '[a]: the lowest max HP');
  assert.equal(u.findBuff('ab:mousekMark[b]')?.fxTag, 'buff:mousek_mark[b]', '[b]: the highest max HP');
  while (b.time < casts[0] + 40) b.step();
  assert.equal(casts.length, 1, 'once');
  assert.deepEqual(b.errors.map((x) => x.error?.message), []);
  m.dispose?.();
});

test(`${nm('enemy_1511_mdrock')}: stacking ATK on attacks; barrier raises max HP and ASPD while it holds`, () => {
  const h = arena({ units: [{ chessId: 't_wall', row: 9, col: 5 }] });
  h.step();
  const e = put(h, 'enemy_1511_mdrock', [9, 5]);
  h.run(0.3);
  assert.equal(e.s.aspd, 100 + tb('enemy_1511_mdrock', 'shield.attack_speed'));
  h.runUntil(() => e.stats.attacks >= 2, 20);
  // each stack is the whole blackboard value (client STACK buff: modifier × stack count; docs/rules/sim.md 「머드락(적) 공격 스택」)
  approx(e.s.atk, E.enemy_1511_mdrock.stats.atk * (1 + 2 * tb('enemy_1511_mdrock', 'charge.attack@enemy_mdrock_s_1[charge].atk')));
});

test(`${nm('enemy_1513_dekght')} + ${nm('enemy_1513_dekght_2')}: plus-shaped hits / two targets; each rages when the other dies`, () => {
  const h = arena({ units: [{ chessId: 't_wall', row: 9, col: 5 }, { chessId: 't_wall2', row: 10, col: 5 }] });
  h.step();
  const a = put(h, 'enemy_1513_dekght', [9, 5]);
  const b = put(h, 'enemy_1513_dekght_2', [11, 8]);
  assert.equal(b.profile.maxTargets, 2);
  h.runUntil(() => a.stats.attacks >= 1, 10);
  // one target: the cross is the attack's splash (溅射伤害 at the talent's aoe atk_scale), not an attack on each unit
  assert.equal(h.eventsOf('atk').filter((x) => x[1] === a.id).length, 1, 'one attack event per attack');
  approx(h.unit('t_wall2').stats.taken, a.s.atk * tb('enemy_1513_dekght', 'aoe.attack@dekght[aoe].atk_scale'));
  killed(h, b, null);
  approx(a.s.atk, E.enemy_1513_dekght.stats.atk * (1 + tb('enemy_1513_dekght', 'triggerrage.atk')));
});

test(`${nm('enemy_1539_reid')}: ATK up below half; first KO ⇒ ${tb('enemy_1539_reid', 'Reborn.duration')} s rebirth (invulnerable, inert), back at ${tb('enemy_1539_reid', 'Reborn.hp_ratio') * 100} %; 【冲锋】 speeds up near a unit`, () => {
  const h = arena({ units: [{ chessId: 't_gun', row: 12, col: 3 }], kits: { t_gun: NOATK } });
  h.step();
  const e = put(h, 'enemy_1539_reid', [10, 7]);
  const coins0 = h.result().perPlayer.p1.killed;
  killed(h, e, h.unit('t_gun'));
  assert.ok(e.alive, 'revived');
  assert.equal(h.result().perPlayer.p1.killed, coins0, 'the first KO is not a kill');
  assert.ok(e.s.flags.invulnerable && e.s.flags.untargetable);
  assert.equal(h.b.dealDamage(h.unit('t_gun'), e, { amount: 1e6, type: 'true' }), 0);
  h.run(tb('enemy_1539_reid', 'Reborn.duration') + 0.1);
  assert.ok(!e.s.flags.invulnerable);
  approx(e.hp, e.s.maxHp * tb('enemy_1539_reid', 'Reborn.hp_ratio'));
  h.b.dealDamage(null, e, { amount: 1, type: 'true' });
  approx(e.s.atk, E.enemy_1539_reid.stats.atk * (1 + tb('enemy_1539_reid', 'AtkUp.atk')));
  killed(h, e, null);
  assert.ok(!e.alive);
  // 【冲锋】 (PRTS: "仅自身未被阻挡且存在符合条件的可选目标时可触发：选择3.0半径内位于自身下个检查点前的后续路径上(包含自身当前所在地块)
  // 的距离自身最近的我方单位"; 0.1.3: any unit within the blackboard's 1.5, 隐匿 / 迷彩 ones too, off its path too)
  const rush = skb('enemy_1539_reid', 'Rush');
  const charge = (units, status = null) => {
    const hh = arena({ units });
    hh.step();
    if (status) for (const u of hh.allies()) hh.b.applyStatus(u, status, { duration: 99, source: u });
    const r = put(hh, 'enemy_1539_reid', [9, 8], { move: true });   // route 0 walks row 9 towards (9, 2)
    hh.step(4);   // (its trigger searches every 3 ticks)
    hh.run(strikeOf(r, 'Rush'));   // (its Skill_Begin clip has no attack event: the rush comes as the cast ends)
    return r;
  };
  const r = charge([{ chessId: 't_wall', row: 9, col: 5 }]);      // on its path, 3 tiles ahead
  assert.ok(r.findBuff('ab:rush'), 'a unit on its path within 3.0');
  approx(r.s.moveSpeed, E.enemy_1539_reid.stats.moveSpeed * (1 + rush.bb.move_speed));
  assert.ok(!charge([{ chessId: 't_wall', row: 10, col: 7 }]).findBuff('ab:rush'), 'a unit next to it but off its path: no charge');
  assert.ok(!charge([{ chessId: 't_wall', row: 9, col: 4 }]).findBuff('ab:rush'), '4 tiles ahead: beyond 3.0');
  assert.ok(!charge([{ chessId: 't_wall', row: 9, col: 6 }], 'stealth').findBuff('ab:rush'), 'a 隐匿 unit is no selectable target');
  assert.ok(!charge([{ chessId: 't_wall', row: 9, col: 6 }], 'camou').findBuff('ab:rush'), 'nor a 迷彩 one');
});

test(`${nm('enemy_2003_rockman')}: boulder stuns a non-stunned unit for ${skb('enemy_2003_rockman', 'StunAttack').bb.stun} s`, () => {
  const h = arena({ units: [{ chessId: 't_wall', row: 10, col: 6 }], hooks: ['statusApplied'] });
  h.step();
  put(h, 'enemy_2003_rockman', [10, 8]);
  const e = h.enemies()[0];
  h.run(skb('enemy_2003_rockman', 'StunAttack').initCooldown + strikeOf(e, 'StunAttack') + 1);   // (the boulder leaves on the clip's attack event)
  const s = statuses(h, h.unit('t_wall').id, 'stun');
  assert.equal(s.length, 1);
  approx(s[0].duration, skb('enemy_2003_rockman', 'StunAttack').bb.stun);
});

test(`${nm('enemy_2004_balloon')}: takes off (unblockable) when blocked`, () => {
  const h = arena({ units: [{ chessId: 't_wall', row: 9, col: 5 }] });
  h.step();
  const e = put(h, 'enemy_2004_balloon', [9, 5]);
  h.run(skb('enemy_2004_balloon', 'TakeOff').initCooldown + e.s.interval + 0.2);   // at its first attack slot once ready
  assert.ok(e.s.flags.unblockable && !e.blockedBy);
});

test(`${nm('enemy_2005_axetro')}: stacking ATK/ASPD while attacking, reset after ${tb('enemy_2005_axetro', 'checker.delay')} s idle`, () => {
  const h = arena({ units: [{ chessId: 't_wall', row: 10, col: 6 }] });
  h.step();
  const e = put(h, 'enemy_2005_axetro', [10, 7]);
  h.runUntil(() => e.stats.attacks >= 3, 30);
  assert.equal(e.findBuff('ab:axeStack').stacks, 3);
  h.b.retreat(h.unit('t_wall'), { permanent: true });
  h.run(tb('enemy_2005_axetro', 'checker.delay') + 1);
  assert.ok(!e.findBuff('ab:axeStack'));
});

test(`${nm('enemy_2008_flking')}: operators' ATK and DEF are halved while it lives; periodic barrier`, () => {
  const h = arena({ units: [{ chessId: 't_gun', row: 12, col: 3 }] });
  h.step();
  const e = put(h, 'enemy_2008_flking', [10, 7]);
  h.run(0.6);
  approx(h.unit('t_gun').s.atk, CHESS.t_gun.stats.atk * 0.5);
  h.run(skb('enemy_2008_flking', 'refreshshield').initCooldown);
  assert.ok(e.findBuff('ab:tombShield'));
});

test(`${nm('enemy_2048_smgrd')}: 国度 lowers ASPD around it; ×${tb('enemy_2048_smgrd', 'DamageUp.atk_scale')} against units inside`, () => {
  const h = arena({ units: [{ chessId: 't_wall', row: 10, col: 6 }], captureNoisy: true, hooks: ['damaged'] });
  h.step();
  const e = put(h, 'enemy_2048_smgrd', [10, 7]);
  h.runUntil(() => e.stats.attacks >= 1, 10);
  h.run(0.6);
  assert.equal(h.unit('t_wall').s.aspd, 100 + tb('enemy_2048_smgrd', 'BlackFog.attack_speed'));
  approx(h.hooksOf('damaged').find((c) => c.source === e).amount, e.s.atk * tb('enemy_2048_smgrd', 'DamageUp.atk_scale'));
});

test(`${nm('enemy_2050_smsha')}: attacks chill and chain to ${tb('enemy_2050_smsha', 'Attack.attack@chain.max_target')} targets`, () => {
  const h = arena({ units: [{ chessId: 't_wall', row: 10, col: 5 }, { chessId: 't_wall2', row: 10, col: 4 }, { chessId: 't_wall3', row: 11, col: 4 }], hooks: ['statusApplied'] });
  h.step();
  const e = put(h, 'enemy_2050_smsha', [10, 7]);
  h.runUntil(() => e.stats.attacks >= 1, 10);
  h.run(0.6);
  const hit = ['t_wall', 't_wall2', 't_wall3'].filter((id) => h.unit(id).stats.taken > 0);
  assert.equal(hit.length, 3);
  assert.ok(statuses(h, h.unit('t_wall').id, 'cold').length >= 1);
});

test(`${nm('enemy_2052_smgia')}: every 3rd attack stuns ${skb('enemy_2052_smgia', 'StunAttack').bb.stun} s`, () => {
  const h = arena({ units: [{ chessId: 't_wall', row: 9, col: 5 }], hooks: ['statusApplied'] });
  h.step();
  const e = put(h, 'enemy_2052_smgia', [9, 5]);
  h.runUntil(() => e.stats.attacks >= 3, 30);
  approx(statuses(h, h.unit('t_wall').id, 'stun')[0].duration, skb('enemy_2052_smgia', 'StunAttack').bb.stun);
});

// ---------------------------------------------------------------------------------------------------------------
// abilities added in the verification pass (silence, skills of leaders, second forms, 失衡, facing)

test(`${nm('enemy_1275_dwlock_2')}: a stun during 死亡之眼 interrupts the channel — no apoptosis burst`, () => {
  const h = arena({ units: [{ chessId: 't_wall', row: 9, col: 5 }] });
  h.step();
  const e = put(h, 'enemy_1275_dwlock_2', [9, 7]);
  e.profile.noAttack = true;
  const s = skb('enemy_1275_dwlock_2', 'DeathEye');
  h.run(s.initCooldown + 2.1);
  const w = h.unit('t_wall');
  assert.ok(w.stats.taken > 0, 'channel ticking');
  h.b.applyStatus(e, 'stun', { duration: 1 });
  h.run(s.bb.hit_duration + 1);
  assert.equal(w.elem.apoptosis, 0);
  assert.ok(!e.findBuff('ab:channel'));
});

test(`${nm('enemy_10044_wintun')}: its first attack (SILENCE-flagged) is plain while silenced — the smash waits, the speed is gone with M1`, () => {
  const h = arena({ units: [{ chessId: 't_wall', row: 9, col: 5 }], captureNoisy: true, hooks: ['damaged'] });
  h.step();
  const e = put(h, 'enemy_10044_wintun', [9, 5]);
  h.b.applyStatus(e, 'silence', { duration: 4 });
  h.runUntil(() => e.stats.attacks >= 1, 10);
  approx(h.hooksOf('damaged').find((c) => c.source === e).amount, e.s.atk);
  assert.ok(!e.findBuff('ab:barrel'), 'silenced too: the speed went with M1 at the block (wintun_m0_t[move_speed]) — docs/rules/render.md 「적 프리팹 모드의 클립 — 액젓 추천자·수둔 닌자」 통 이동 속도');
  h.run(4);
  h.runUntil(() => e.stats.attacks >= 3, 20);
  const hits = h.hooksOf('damaged').filter((c) => c.source === e).map((c) => c.amount);
  assert.ok(hits.some((v) => Math.abs(v - e.s.atk * skb('enemy_10044_wintun', 'BlockedBoom').bb.blockee_atk_scale) < 1e-6));
  assert.ok(!e.findBuff('ab:barrel'));
});

test(`${nm('enemy_1203_sfhu')}: one arts blast (ATK) on death; the steam keeps ASPD ${tb('enemy_1203_sfhu', 'DeadBoom.attack_speed')} for ${tb('enemy_1203_sfhu', 'DeadBoom.duration')} s`, () => {
  const h = arena({ units: [{ chessId: 't_wall', row: 10, col: 6 }] });
  h.step();
  const e = put(h, 'enemy_1203_sfhu', [10, 7]);
  const atk = e.s.atk;
  killed(h, e, null);
  const w = h.unit('t_wall');
  approx(w.stats.taken, atk);
  h.run(tb('enemy_1203_sfhu', 'DeadBoom.duration') - 1);
  approx(w.stats.taken, atk, 1e-6, 'a single blast');
  assert.equal(w.s.aspd, 100 + tb('enemy_1203_sfhu', 'DeadBoom.attack_speed'));
  h.run(5);
  assert.equal(w.s.aspd, 100);
});

test(`${nm('enemy_1511_mdrock')}: the barrier absorbs arts only (after RES); 刷新屏障 restores it`, () => {
  const h = arena();
  h.step();
  const e = put(h, 'enemy_1511_mdrock', [10, 7]);
  h.run(0.2);
  const s = skb('enemy_1511_mdrock', 'RefreshShield');
  approx(e.s.maxHp, E.enemy_1511_mdrock.stats.maxHp * (1 + s.bb.max_hp));
  assert.equal(h.b.dealDamage(null, e, { amount: 1000, type: 'arts' }), 0);
  assert.ok(h.b.dealDamage(null, e, { amount: 1000, type: 'phys' }) > 0, 'physical passes');
  h.b.dealDamage(null, e, { amount: 1e5, type: 'arts' });
  approx(e.s.maxHp, E.enemy_1511_mdrock.stats.maxHp, 1e-6, 'barrier broken ⇒ HP / ASPD bonus gone');
  assert.equal(e.s.aspd, 100);
  h.run(s.initCooldown + strikeOf(e, 'RefreshShield'));
  assert.equal(e.s.aspd, 100 + s.bb.attack_speed, 'refreshed');
});

test(`${nm('enemy_1513_dekght')}: 蓄力攻击 — ${skb('enemy_1513_dekght', 'ChargeAttack').bb.duration} s charge (no attacks), then ATK×${skb('enemy_1513_dekght', 'ChargeAttack').bb.atk_scale} on its blocker's cross`, () => {
  const h = arena({ units: [{ chessId: 't_wall', row: 10, col: 5 }, { chessId: 't_wall2', row: 11, col: 5 }, { chessId: 't_wall3', row: 12, col: 5 }], captureNoisy: true, hooks: ['damaged'] });
  h.step();
  const e = put(h, 'enemy_1513_dekght', [10, 5]);
  const s = skb('enemy_1513_dekght', 'ChargeAttack');
  // cast at its first attack slot once ready (onSkillSlot)
  h.runUntil(() => h.eventsOf('fx').some((f) => f[1] === 'telegraph' && f[4].kind === 'chargeAttack'), s.initCooldown + e.s.interval + 0.1);
  assert.ok(h.eventsOf('fx').some((f) => f[1] === 'telegraph' && f[4].kind === 'chargeAttack'));
  const n0 = e.stats.attacks;
  h.run(s.bb.duration - 0.2);
  assert.equal(e.stats.attacks, n0, 'disarmed while charging');
  h.run(0.3);
  const blow = (id) => h.hooksOf('damaged').filter((c) => c.source === e && !c.dmg.isAttack && !c.dmg.tags.includes('splash') && c.target.id === h.unit(id).id);
  approx(blow('t_wall2')[0].amount, e.s.atk * s.bb.atk_scale);
  approx(blow('t_wall')[0].amount, e.s.atk * s.bb.atk_scale);
  assert.equal(blow('t_wall3').length, 0, 'two tiles away');
});

test(`${nm('enemy_1513_dekght_2')}: 爆炸箭 — 3 targets, ${skb('enemy_1513_dekght_2', 'TripleAttack').bb['dekght_2[aoe].interval']} s later ATK×${skb('enemy_1513_dekght_2', 'TripleAttack').bb['dekght_2[aoe].atk_scale']} arts on each cross`, () => {
  const h = arena({ units: [{ chessId: 't_wall', row: 10, col: 6 }, { chessId: 't_wall2', row: 11, col: 7 }, { chessId: 't_wall3', row: 9, col: 8 }, { chessId: 't_wall4', row: 12, col: 4 }] });
  h.step();
  const e = put(h, 'enemy_1513_dekght_2', [10, 8]);
  e.profile.noAttack = true;
  const s = skb('enemy_1513_dekght_2', 'TripleAttack');
  h.run(s.initCooldown + strikeOf(e, 'TripleAttack') + 0.1);   // (the arrows leave at the ability's spell)
  // the arrows fly the official projectile (projectile_enemy_dekght_s, 10 tiles/s): the blast marks come as they land
  assert.equal(h.eventsOf('fx').filter((f) => f[1] === 'enemyShot' && f[4].key === s.proj.key).length, 3, 'three arrows');
  h.run(0.2);
  assert.equal(h.eventsOf('fx').filter((f) => f[1] === 'telegraph' && f[4].kind === 'blastArrow').length, 3);
  assert.equal(h.unit('t_wall').stats.taken, 0, 'delayed');
  h.run(s.bb['dekght_2[aoe].interval']);
  approx(h.unit('t_wall').stats.taken, e.s.atk * s.bb['dekght_2[aoe].atk_scale']);
  assert.equal(h.unit('t_wall4').stats.taken, 0, 'out of range');
});

test(`${nm('enemy_2008_flking')}: redeploy time doubled and DP recovery halved while it lives`, () => {
  const h = arena({ units: [{ chessId: 't_wall', row: 10, col: 6 }], flags: { dpInit: 0 } });
  h.step();
  const e = put(h, 'enemy_2008_flking', [10, 8]);
  e.profile.noAttack = true;
  h.run(10);
  approx(h.b.getPlayer('p1').dp, 5, 0.02);
  const w = h.unit('t_wall');
  h.b.kill(w, null);
  approx(w.respawnAt - h.b.time, 2 * w.base.respawnTime, 1e-6);
});

test(`${nm('enemy_2048_smgrd')}: 【国度】 covers the 8 tiles around it (diagonals included)`, () => {
  const h = arena({ units: [{ chessId: 't_wall', row: 11, col: 6 }, { chessId: 't_wall2', row: 12, col: 5 }] });
  h.step();
  const e = put(h, 'enemy_2048_smgrd', [10, 7]);
  e.profile.noAttack = true;
  h.run(0.6);
  assert.equal(h.unit('t_wall').s.aspd, 100 + tb('enemy_2048_smgrd', 'BlackFog.attack_speed'), 'diagonal');
  assert.equal(h.unit('t_wall2').s.aspd, 100, 'two tiles away');
});

test(`${nm('enemy_2048_smgrd')}: 【国度】 skips 炎佑 (an enemy-record unit on our side) — no ASPD cut, no ×${tb('enemy_2048_smgrd', 'DamageUp.atk_scale')}`, () => {
  // the official tile-binding global buff reaches the character on a fogged tile and the enemy side's units, not an Enemy on ours
  const h = arena({ units: [{ chessId: 't_wall', row: 11, col: 6 }], captureNoisy: true, hooks: ['damaged'] });
  h.step();
  const [y] = spawnYanyou(h.b, 'p1', { atk: 1, hp: 1e7 });
  const e = put(h, 'enemy_2048_smgrd', [10, 7]);
  e.profile.noAttack = true;
  // hovering over the tile next to it (this arena runs no token AI: it is put there)
  Object.assign(y, { x: 7, y: 9, tileR: 9, tileC: 7 });
  h.run(0.6);
  assert.equal(h.unit('t_wall').s.aspd, 100 + tb('enemy_2048_smgrd', 'BlackFog.attack_speed'), 'the operator on a fog tile');
  assert.equal(y.s.aspd, 100, '炎佑');
  assert.ok(!y.findBuff('ab:blackFog'));
  // its attacks on 炎佑 inside the 国度 keep the plain ATK; the operator's are ×DamageUp
  const hitOut = (t) => {
    const c = { target: t, source: e, dmg: { isAttack: true, amount: 100 } };
    for (const a of e.mem.ab.list) a.hitOut?.call(a, c, h.b, e, a, e.mem.ab);
    return c.dmg.amount;
  };
  assert.equal(hitOut(y), 100);
  approx(hitOut(h.unit('t_wall')), 100 * tb('enemy_2048_smgrd', 'DamageUp.atk_scale'));
});

test(`${nm('enemy_2048_smgrd')}: 【国度】 stays on every tile it passed — the ASPD cut and ×${tb('enemy_2048_smgrd', 'DamageUp.atk_scale')} stay with the ally after the boss walks on, a redeploy there gets them again, also after the boss is gone`, () => {
  // official: TryAddBindingTiles only adds to the battle's tile list and nothing in this mode removes the global buff or a
  // character's [g]rogue_3_blackfog (docs/rules/sim.md 「적 비행 유닛 공격 전수 조사」, '데몬의 칼날')
  const cut = 100 + tb('enemy_2048_smgrd', 'BlackFog.attack_speed');
  const h = arena({ units: [{ chessId: 't_wall', row: 11, col: 8 }, { chessId: 't_wall2', row: 12, col: 4 }] });
  h.step();
  const e = put(h, 'enemy_2048_smgrd', [10, 8], { move: true });
  e.profile.noAttack = true;
  h.run(0.6);
  assert.equal(h.unit('t_wall').s.aspd, cut, 'on the first 3×3');
  const r0 = Math.round(e.y), c0 = Math.round(e.x);
  h.runUntil(() => Math.max(Math.abs(Math.round(e.y) - 11), Math.abs(Math.round(e.x) - 8)) >= 3, 30);
  assert.ok(Math.max(Math.abs(Math.round(e.y) - 11), Math.abs(Math.round(e.x) - 8)) >= 3 && (Math.round(e.y) !== r0 || Math.round(e.x) !== c0), 'the boss walked on, 3+ tiles from the ally');
  h.run(0.6);
  const w = h.unit('t_wall');
  assert.equal(w.s.aspd, cut, 'the 国度 stays where it passed');
  const hitOut = (t) => {
    const c = { target: t, source: e, dmg: { isAttack: true, amount: 100 } };
    for (const a of e.mem.ab.list) a.hitOut?.call(a, c, h.b, e, a, e.mem.ab);
    return c.dmg.amount;
  };
  approx(hitOut(w), 100 * tb('enemy_2048_smgrd', 'DamageUp.atk_scale')); // ×DamageUp wherever the boss is
  assert.equal(hitOut(h.unit('t_wall2')), 100, 'an ally the 国度 never covered');
  assert.equal(h.unit('t_wall2').s.aspd, 100);
  // the boss gone, a fallen ally redeploys onto its fogged tile and takes the buff again
  h.b.kill(e, null);
  h.b.kill(w, null);
  assert.ok(!w.findBuff('ab:blackFog'), 'a fallen ally loses it');
  h.runUntil(() => h.unit('t_wall')?.alive, 60);
  h.run(0.1);
  assert.equal(h.unit('t_wall').s.aspd, cut, 'redeployed on a fogged tile');
  // a 【移动】 is a new character too (Battle.moveRedeploy): its buff ends with the old one and the 国度 gives it again on a
  // fogged tile, none on a clear one (docs/rules/sim.md 「【移动】과 전역 버프」)
  const w2 = h.unit('t_wall');
  assert.ok(h.b.moveRedeploy(w2, w2.tileR, w2.tileC));
  assert.ok(w2.findBuff('ab:blackFog'), 'a 【移动】 onto a fogged tile gets it again');
  assert.equal(w2.s.aspd, cut);
  assert.ok(h.b.moveRedeploy(w2, 12, 3));
  assert.ok(!w2.findBuff('ab:blackFog'), 'a 【移动】 onto a clear tile ends it');
});

test(`${nm('enemy_2048_smgrd')}: 【国度】 grows the tick the boss crosses into a new tile`, () => {
  // official: Enemy.OnTick updates the root tile after the move each frame and the talent buff's ON_OWNER_ROOT_TILE_CHANGED
  // adds the 3×3 at once (docs/rules/sim.md 「적 비행 유닛 공격 전수 조사」, '데몬의 칼날'); a timer tick here leaves it late
  const h = arena();
  h.step();
  const e = put(h, 'enemy_2048_smgrd', [10, 8], { move: true });
  e.profile.noAttack = true;
  let r0 = Math.round(e.y), c0 = Math.round(e.x), crossed = 0;
  for (let i = 0; i < 600 && crossed < 4; i++) {
    h.step();
    const r = Math.round(e.y), c = Math.round(e.x);
    if (r === r0 && c === c0) continue;
    crossed++;
    r0 = r; c0 = c;
    const fog = new Set((tileBindView(h.b)?.[0]?.tiles ?? []).map(([x, y]) => `${y},${x}`));
    for (let dr = -1; dr <= 1; dr++) {
      for (let dc = -1; dc <= 1; dc++) {
        const tr = r + dr, tc = c + dc;
        if (!h.b.grid.inBounds(tr, tc) || h.b.grid.tile(tr, tc).build === 'NONE') continue;
        assert.ok(fog.has(`${tr},${tc}`), `tile ${tr},${tc} fogged the tick the boss reached ${r},${c} (t=${h.b.time})`);
      }
    }
  }
  assert.ok(crossed >= 2, `the boss walked over ${crossed} tile boundaries`);
});

test(`${nm('enemy_2050_smsha')}: 【反自然馈赠】 chains over ${skb('enemy_2050_smsha', 'ChainBuff').bb['chain.max_target']} enemies (move ×${1 + skb('enemy_2050_smsha', 'ChainBuff').bb.move_speed}, ASPD +${skb('enemy_2050_smsha', 'ChainBuff').bb.attack_speed}); silence stops it`, () => {
  const run = (silenced) => {
    const h = arena();
    h.step();
    const e = put(h, 'enemy_2050_smsha', [10, 8]);
    const others = [[10, 6], [10, 5], [11, 4], [12, 3]].map((p) => put(h, 'enemy_1007_slime', p));
    if (silenced) h.b.applyStatus(e, 'silence', { duration: 60 });
    // the chain leaves at Skill's attack event (content/enemies.js castStrikeAt) and its hops fly at 15 tiles/s (projectile_enemy_smsha_s)
    h.run(skb('enemy_2050_smsha', 'ChainBuff').initCooldown + enemiesMod.castStrikeAt(e, E.enemy_2050_smsha.skillCast.chainbuff, {}) + 0.5);
    return others.map((o) => !!o.findBuff('ab:chainBuff'));
  };
  assert.deepEqual(run(false), [true, true, true, false]);
  assert.deepEqual(run(true), [false, false, false, false]);
});

test(`${nm('enemy_2052_smgia')}: terrain damage ⇒ damage taken ×${tb('enemy_2052_smgia', 'Weak.damage_scale')} for ${tb('enemy_2052_smgia', 'Weak.weak[limit]')} s`, () => {
  const h = arena();
  h.step();
  const e = put(h, 'enemy_2052_smgia', [10, 7]);
  h.b.dealDamage(null, e, { amount: 100, type: 'true' });
  assert.equal(e.s.dmgTakenMul, 1);
  h.b.dealDamage(null, e, { amount: 40, type: 'true', tags: ['terrain'] });
  assert.equal(e.s.dmgTakenMul, tb('enemy_2052_smgia', 'Weak.damage_scale'));
  h.run(tb('enemy_2052_smgia', 'Weak.weak[limit]') + 0.1);
  assert.equal(e.s.dmgTakenMul, 1);
});

test(`${nm('enemy_10097_crshd')} / ${nm('enemy_2085_skzjxd')}: physical / arts damage from the front ×${1 - tb('enemy_10097_crshd', 'weakness.damage_resistance')} (walking direction / the side with more operators)`, () => {
  const h = arena({ units: [{ chessId: 't_gun', row: 10, col: 3 }, { chessId: 't_mage', row: 12, col: 3 }, { chessId: 't_blade', row: 11, col: 9 }], kits: { t_gun: NOATK, t_mage: NOATK, t_blade: NOATK } });
  h.step();
  const d = put(h, 'enemy_10097_crshd', [11, 6], { move: true, route: { motion: 'WALK', start: [11, 6], end: [11, 3], checkpoints: [] } });
  const y = put(h, 'enemy_2085_skzjxd', [9, 6]);
  h.run(0.5);
  const cut = 1 - tb('enemy_10097_crshd', 'weakness.damage_resistance');
  const front = h.unit('t_gun'), back = h.unit('t_blade');           // gun / mage on the left, blade on the right
  approx(h.b.dealDamage(front, d, { amount: 1000, type: 'phys' }), (1000 - d.s.def) * cut, 1e-6, 'designer walks left: gun is in front');
  approx(h.b.dealDamage(back, d, { amount: 1000, type: 'phys' }), 1000 - d.s.def, 1e-6, 'from behind');
  approx(h.b.dealDamage(front, y, { amount: 1000, type: 'arts' }), 1000 * (1 - y.s.res / 100) * (1 - tb('enemy_2085_skzjxd', 'Weakness.damage_resistance')), 1e-6, '圆仔 faces the two operators on the left');
  approx(h.b.dealDamage(back, y, { amount: 1000, type: 'true' }), 1000, 1e-6, 'true damage is never reduced');
});

for (const key of ['enemy_2085_skzjxd', 'enemy_2085_skzjxd_2']) {
  test(`${nm(key)}: 无法攻击/被阻挡 (PRTS 天赋) — walks through a blocker, never attacks`, () => {
    const h = arena({ units: [{ chessId: 't_wall', row: 10, col: 5 }], hooks: ['blocked'] });
    h.step();
    const e = put(h, key, [10, 7], { move: true, route: { motion: 'WALK', start: [10, 7], end: [10, 2], checkpoints: [] } });
    assert.ok(!enemyHasCombat(e), 'unblockable: no mode of its prefab has a `_combat` ability (data noCombat)');
    assert.ok(e.profile.noAttack);
    h.runUntil(() => e.x < 4, 60);
    assert.ok(e.x < 4, `passed the wall (x ${e.x})`);
    assert.equal(h.hooksOf('blocked').length, 0);
    assert.equal(e.stats.attacks, 0);
  });
}

test(`${nm('enemy_2085_skzjxd')}: its two modes — it faces the side with more operators, walks backwards away from it (Shield_Back) and shows off every ${tb('enemy_2085_skzjxd', 'ShowTrigger.interval')} s there`, () => {
  // two operators on the left, one on the right: it faces left from the first listener (0.3 s) whatever way it walks
  const h = arena({ units: [{ chessId: 't_gun', row: 12, col: 3 }, { chessId: 't_mage', row: 11, col: 3 }, { chessId: 't_blade', row: 12, col: 9 }], kits: { t_gun: NOATK, t_mage: NOATK, t_blade: NOATK } });
  h.step();
  let seen = h.events.length;
  const e = put(h, 'enemy_2085_skzjxd', [10, 4], { mods: { speedMul: 0.3 }, route: { motion: 'WALK', start: [10, 4], end: [10, 10], checkpoints: [] } });
  const evs = [];
  const run = (s) => { for (let t = 0; t < s - 1e-9; t += h.b.dt) { h.step(); evs.push(...h.events.slice(seen).map((ev) => [h.b.time, ev])); seen = h.events.length; } };
  const of = (kind) => evs.filter(([, ev]) => ev[0] === 'fx' && ev[1] === kind && ev[4]?.id === e.id);
  run(0.2);
  assert.equal(e.faceLr, 1, 'born facing its way');
  run(0.15);
  assert.equal(e.faceLr, -1, 'then the side with more operators, against its walk');
  assert.equal(e.mode ?? null, null, 'the mode follows at the next check');
  run(0.3);
  assert.equal(e.mode, 'Shield_Back');
  assert.equal(of('phase')[0][1][4].form, 'Shield_Back');
  assert.deepEqual(evs.filter(([, ev]) => ev[0] === 'face').map(([, ev]) => ev[2]), [-1, 1, -1], 'the view hears each turn');
  // Show: `interval` s after the mode began, standing for its clip
  const every = tb('enemy_2085_skzjxd', 'ShowTrigger.interval');
  const since = of('phase')[0][0];
  while (!of('enemySkill').length && h.b.time < since + every + 2) run(h.b.dt);
  approx(of('enemySkill')[0][0] - since, every, 0.05, 'the first Show');
  assert.equal(of('enemySkill')[0][1][4].len, Math.round(E.enemy_2085_skzjxd.skillCast.show.dur * 1000) / 1000);
  const x = e.x;
  run(1);
  assert.ok(e.alive && e.castLeft > 0);
  assert.equal(e.x, x, 'it stands for it');
  // the two on the left are gone: it turns, and the mode switch's restart cuts the Show
  for (const id of ['t_gun', 't_mage']) h.b.kill(h.unit(id), null);
  run(0.7);
  assert.equal(e.faceLr, 1);
  assert.equal(e.mode ?? null, null, 'back in Shield: it walks the way it faces');
  assert.equal(e.castLeft, 0);
  assert.equal(of('enemySkillEnd').length, 1);
  assert.equal(of('phase').at(-1)[1][4].form, null);
  run(1);
  assert.ok(e.x > x, 'and it walks on');
  // a push turns it to the pusher (Enemy.KnockBack): against its walk, so the mode first, the crowd at the check after
  h.b.push(e, e.s.massLevel - 1, { from: { x: e.x - 1, y: e.y } });
  assert.ok(e.x < 8, `still left of the last operator (x ${e.x})`);
  assert.equal(e.faceLr, -1);
  run(0.35);
  assert.equal(e.mode, 'Shield_Back');
  run(0.35);
  assert.equal(e.faceLr, 1);
});

test(`${nm('enemy_2085_skzjxd')}: a Show due while it is off the field draws it again where it vanished — still untargetable, its wait runs on and APPEAR moves it in the middle of the cast (docs/rules/sim.md 「동글이의 두 모드」)`, () => {
  const h = arena({ units: [{ chessId: 't_gun', row: 12, col: 3 }], kits: { t_gun: NOATK }, autoFinish: false, timeLimit: 120 });
  h.step();
  const e = put(h, 'enemy_2085_skzjxd', [10, 4], { move: true, route: { motion: 'WALK', start: [10, 4], end: [12, 4], checkpoints: [
    { type: 'MOVE', pos: [10, 5] }, { type: 'WAIT', time: 1000 }, { type: 'DISAPPEAR' }, { type: 'WAIT', time: 3 }, { type: 'APPEAR', pos: [12, 10] }] } });
  const fx = (kind) => h.events.filter((ev) => ev[0] === 'fx' && ev[1] === kind && ev[4]?.id === e.id);
  const inSnap = () => h.b.snapshot().units.some((u) => u[0] === e.id);
  assert.ok(h.runUntil(() => e.mode === 'Shield_Back', 20));
  const due = h.b.time + tb('enemy_2085_skzjxd', 'ShowTrigger.interval');
  h.runUntil(() => h.b.time >= due - 1, 40);
  e.route.waitLeft = 0;
  h.step(); h.step();
  assert.ok(e.hidden && !inSnap(), 'off the field');
  assert.ok(h.runUntil(() => fx('enemySkill').length, 2), 'the Show is cast off the field');
  h.step();
  assert.ok(e.hidden, 'still disappeared: untargetable, invincible');
  assert.ok(inSnap(), 'but drawn again');
  assert.equal(fx('appear').length, 1);
  assert.deepEqual([Math.round(e.y), Math.round(e.x)], [10, 5], 'where it vanished');
  assert.ok(h.runUntil(() => !e.hidden, 3), 'the wait runs on');
  assert.deepEqual([e.y, e.x], [12, 10], 'moved by APPEAR');
  assert.equal(fx('appear').length, 1, 'no second appearing');
  assert.ok(e.castLeft > 0.5, 'in the middle of the cast');
  h.step();
  assert.equal(e.faceLr, -1, 'turned to its route\'s way');
  assert.equal(e.x, 10, 'it stands for the rest of the cast');
  assert.ok(h.runUntil(() => e.x < 9.9, 6), 'then walks on');
  assert.equal(fx('enemySkillEnd').length, 0, 'the cast was not cut');
});

test(`${nm('enemy_10098_crhro')}: 重生 once after ${tb('enemy_10098_crhro', 'reborn.duration')} s at full HP`, () => {
  const h = arena();
  h.step();
  const e = put(h, 'enemy_10098_crhro', [10, 7]);
  killed(h, e, null);
  assert.ok(e.alive && e.s.flags.untargetable);
  h.run(tb('enemy_10098_crhro', 'reborn.duration') + 0.1);
  approx(e.hp, e.s.maxHp);
  killed(h, e, null);
  assert.ok(!e.alive);
});

test('失衡: 弧光锋卫 bleeds every 0.066 s while unbalanced; 冒失的小弟 is stunned; 拥霜羽兽 drops its egg (faster, unblockable)', () => {
  const h = arena({ hooks: ['statusApplied'] });
  h.step();
  const j = put(h, 'enemy_1328_cbjedi', [10, 7]);
  const g = put(h, 'enemy_10112_ymgds', [11, 7]);
  const p = put(h, 'enemy_10141_xdpeng_2', [12, 7]);
  h.step(2);
  const hp0 = j.hp;
  // 弧光锋卫: its 失衡 state — a 受力等级 0 push holds 0.8 s (24 frames) — bleeds unbalanced_bleed.damage every .interval s
  // (PRTS "处于失衡状态时，每0.066s受到400点无来源真实持续伤害") from the once-a-second check (spawn + 1 s, + 2 s …) that finds it
  // unbalanced: this push, 2 frames after the spawn, is over by the first one — no bleed (test/sim/unbalance.test.js has the
  // phases; until 2026-11-14 12 hits, until 0.2.2 one hit per tile moved, an assumption)
  h.b.push(j, j.s.massLevel, { from: { x: j.x - 1, y: j.y } });
  h.b.push(g, g.s.massLevel, { from: { x: g.x - 1, y: g.y } });
  h.b.push(p, p.s.massLevel, { from: { x: p.x - 1, y: p.y } });
  h.step(2);
  assert.equal(statuses(h, g.id, 'stun').length, 0, 'not before its 失衡 is over');
  h.run(0.8);
  assert.equal(statuses(h, g.id, 'stun').length, 1);
  approx(statuses(h, g.id, 'stun')[0].duration, tb('enemy_10112_ymgds', 'StunAfterUnbalance.stun'));
  assert.ok(p.s.flags.unblockable);
  assert.equal(p.findBuff('ab:noEgg').mods.moveMul, 1 + tb('enemy_10141_xdpeng_2', 'speed.move_speed'));
  assert.ok(p.profile.noAttack, '拥霜羽兽 失去蛋的模式: 不进行普通攻击 (no attack, so no stand for its clip)');
  assert.equal(typeof p.profile.canTarget === 'function' && p.profile.canTarget({ isFlying: true }), false, '拥霜羽兽: 不会攻击飞行单位');
  h.run(0.8);
  assert.ok(j.unbalanceUntil <= h.b.time + 1e-9, 'the state is over');
  h.run(0.3);
  approx(hp0 - j.hp, 0, 1e-6);
  // 雪孩子: pushed into high ground (row 12 col 2 is 'h' on the flat stage) ⇒ hitWall.value
  const sn = put(h, 'enemy_10138_xdsnow', [10, 3]);
  const sn2 = put(h, 'enemy_10138_xdsnow', [11, 6]);
  h.step(2);
  const s0 = sn.hp, s20 = sn2.hp;
  h.b.push(sn, sn.s.massLevel, { from: { x: sn.x + 1, y: sn.y } });                // (10,3) → wall at (10,2)
  h.b.push(sn2, sn2.s.massLevel - 1, { from: { x: sn2.x - 1, y: sn2.y } });              // open road: no collision
  h.run(0.6);
  approx(s0 - sn.hp, tb('enemy_10138_xdsnow', 'hitWall.value'));
  assert.equal(sn2.hp, s20);
  // walking alone never counts as 失衡
  const w = put(h, 'enemy_10112_ymgds', [9, 9], { move: true });
  h.run(5);
  assert.equal(statuses(h, w.id, 'stun').length, 0);
});

// multi-form leaders (悬赏 targets): the first KO is hidden (no kill, no bounty) and switches the form

test(`${nm('enemy_1512_mcmstr')}: melee ×${tb('enemy_1512_mcmstr', 'combat.attack@mcmstr_rage_attack.atk_scale')}; KO ⇒ self-destruct (stun ${skb('enemy_1512_mcmstr', 'bomb[reborning]').bb.stun} s) and after ${tb('enemy_1512_mcmstr', 'reborn.duration')} s the fleeing 大祭司 (no attack, unblockable, −${tb('enemy_1512_mcmstr', 'bird_run.damage')} HP/s)`, () => {
  const h = arena({ units: [{ chessId: 't_wall', row: 9, col: 5 }], captureNoisy: true, hooks: ['damaged', 'statusApplied'] });
  h.step();
  const e = put(h, 'enemy_1512_mcmstr', [9, 5]);
  e.bounty = { coins: 4, ownerPlayerId: 'p1' };
  h.step();
  e.atkCd = 0;                                               // (its very first tick, before the block, was a ranged attack)
  const n0 = h.hooksOf('damaged').length;
  h.runUntil(() => h.hooksOf('damaged').slice(n0).some((c) => c.source === e && c.dmg.isAttack), 10);
  assert.equal(e.blockedBy, h.unit('t_wall'));
  approx(h.hooksOf('damaged').slice(n0).find((c) => c.source === e && c.dmg.isAttack).amount, e.s.atk * tb('enemy_1512_mcmstr', 'combat.attack@mcmstr_rage_attack.atk_scale'));
  killed(h, e, h.unit('t_wall'));
  assert.ok(e.alive);
  assert.equal(h.result().perPlayer.p1.coins, 0, 'no bounty for the first form');
  // PRTS: "重生开始的2.17s后进行自爆，对半径3.0范围内所有我方单位造成攻击力150%的物理伤害和16s晕眩" (0.1.3: at once, radius 2.5)
  assert.equal(statuses(h, h.unit('t_wall').id, 'stun').length, 0, 'not yet: 2.17 s into the 重生');
  h.run(2.1);
  assert.equal(statuses(h, h.unit('t_wall').id, 'stun').length, 0);
  h.run(0.2);
  const st = statuses(h, h.unit('t_wall').id, 'stun');
  assert.equal(st.length, 1);
  approx(st[0].duration, skb('enemy_1512_mcmstr', 'bomb[reborning]').bb.stun);
  h.run(tb('enemy_1512_mcmstr', 'reborn.duration') - 2.3 + 0.1);
  assert.ok(e.profile.noAttack && e.mode === 'Bird' && !enemyHasCombat(e), 'unblockable: mode Bird has no `_combat` ability');
  assert.equal(e.s.def, tb('enemy_1512_mcmstr', 'bird_run.def'));
  assert.equal(e.s.res, tb('enemy_1512_mcmstr', 'bird_run.magic_resistance'));
  const hp = e.hp;
  h.run(1);
  approx(hp - e.hp, tb('enemy_1512_mcmstr', 'bird_run.damage'), 0.01);
  killed(h, e, h.unit('t_wall'));
  assert.ok(!e.alive);
  assert.equal(h.result().perPlayer.p1.coins, 4);
});

/** 杰斯顿's ArmorPiercing `_triggerDelta` (the prefab's MultiMeleeAttack, data skillCast `delta`), s. */
const PIERCE_DELTA_S = E.enemy_1516_jakill.skillCast.armorpiercing.delta;
// archetypes.js spSkill with the enemy's one SP (공식 클라에서 확인 — Modes/Default/Skills/IronSandStorm, Modes/R/Skills/ArmorPiercing):
// until 2026-12-13 the (sp+1)-th normal attack stunned / hit twice with the Attack clip and timing
test(`${nm('enemy_1516_jakill')}: 狱警 — RES +${tb('enemy_1516_jakill', 'enhance.magic_resistance')}, ranged arts; after 3 attacks an IronSandStorm cast whose shots stun and hit ${skb('enemy_1516_jakill', 'ironsandstorm').bb.max_target} units; KO frees every prisoner and empties the SP`, () => {
  const key = 'enemy_1516_jakill', iron = skb(key, 'ironsandstorm');
  const h = arena({ units: [{ chessId: 't_wall', row: 10, col: 6 }, { chessId: 't_wall2', row: 10, col: 5 }, { chessId: 't_wall3', row: 9, col: 5 }],
    chess: { t_wall3: WALL('t_wall3', { def: 500 }) }, captureNoisy: true, hooks: ['damaged', 'statusApplied'] });
  h.step();
  const e = put(h, key, [10, 7]);
  const pr = put(h, 'enemy_1116_liprr', [12, 8]);
  assert.equal(e.s.res, E[key].stats.res + tb(key, 'enhance.magic_resistance'));
  const sk = () => h.hooksOf('damaged').filter((c) => c.source === e && c.dmg?.tags?.includes('spSkillHit'));
  h.runUntil(() => e.stats.attacks >= iron.spCost, 60);
  assert.ok(h.hooksOf('damaged').filter((c) => c.source === e).every((c) => c.dmg.type === 'arts'), 'ranged arts');
  h.runUntil(() => fxOf(h, e, 'enemySkill').length > 0, 20);
  const t0 = h.b.time;
  assert.equal(fxOf(h, e, 'enemySkill')[0].ability.toLowerCase(), 'ironsandstorm');
  h.runUntil(() => fxOf(h, e, 'enemyShot').some((x) => x.key === iron.proj.key), 5);
  within(h.b.time - t0, strikeOf(e, 'ironsandstorm'), 0.07, 'its shots leave at the C1_Skill clip\'s OnAttack');
  h.runUntil(() => sk().length >= iron.bb.max_target, 3);
  assert.equal(new Set(sk().map((c) => c.target.id)).size, iron.bb.max_target, 'max_target units, each hit');
  assert.ok(sk().every((c) => c.dmg.type === 'arts' && Math.abs(c.dmg.amount - e.s.atk) < 1e-6), 'ATK × 1 arts');
  const stunned = h.hooksOf('statusApplied').filter((c) => c.status === 'stun' && c.source === e);
  assert.deepEqual(new Set(stunned.map((c) => c.target.id)), new Set(sk().map((c) => c.target.id)), 'the units its shots hit are stunned');
  approx(stunned[0].duration, iron.bb.stun);
  assert.equal(e.stats.attacks, iron.spCost, 'the cast is no normal attack');
  h.runUntil(() => e.stats.attacks >= iron.spCost + 2, 30);   // 2 SP towards the next cast
  killed(h, e, null);
  assert.ok(pr.mem.ab.list[0].free, 'prisoners freed');
  h.run(tb(key, 'reborn.duration') + 0.1);
  assert.equal(e.s.def, E[key].stats.def + tb(key, 'enhance.def'));
  assert.equal(e.s.atk, E[key].stats.atk + tb(key, 'enhance.atk'));
  assert.equal(e.profile.melee, true);
  assert.deepEqual(h.b.errors.map((x) => x.error?.message), []);
});

test(`${nm('enemy_1516_jakill')}: 杀手 — melee phys, ArmorPiercing after 3 attacks from an empty SP: two hits ${PIERCE_DELTA_S} s × the clip's scale apart ignoring ${skb('enemy_1516_jakill', 'armorpiercing').bb.def_penetrate * 100} % DEF while it casts`, () => {
  const key = 'enemy_1516_jakill', pierce = skb(key, 'armorpiercing');
  const h = arena({ units: [{ chessId: 't_wall', row: 9, col: 5 }], chess: { t_wall: WALL('t_wall', { def: 500 }) }, captureNoisy: true, hooks: ['damaged'] });
  h.step();
  const k = put(h, key, [9, 5]);
  h.runUntil(() => k.stats.attacks >= 2, 30);   // 2 SP in the 狱警 form: the rebirth empties it
  killed(h, k, null);
  h.run(tb(key, 'reborn.duration') + 0.1);
  const a0 = k.stats.attacks, r0 = h.b.time;
  const mine = () => h.hooksOf('damaged').filter((c) => c.source === k && c.t > r0);
  h.runUntil(() => k.stats.attacks >= a0 + pierce.spCost, 30);
  assert.equal(fxOf(h, k, 'enemySkill').filter((x) => x.ability.toLowerCase() === 'armorpiercing').length, 0, 'no cast before 3 attacks of the 杀手');
  const atk = k.s.atk, pen = pierce.bb.def_penetrate;
  h.runUntil(() => fxOf(h, k, 'enemySkill').some((x) => x.ability.toLowerCase() === 'armorpiercing'), 20);
  const t0 = h.b.time;
  const sk = () => h.hooksOf('damaged').filter((c) => c.source === k && c.dmg?.tags?.includes('spSkillHit'));
  h.runUntil(() => sk().length >= 1, 5);
  within(h.b.time - t0, strikeOf(k, 'armorpiercing'), 0.07, 'the first hit at the C2_Skill clip\'s OnAttack');
  const t1 = h.b.time;
  h.runUntil(() => sk().length >= 2, 5);
  const c = k.mem.ab.sk.armorpiercing.cast;
  within(h.b.time - t1, PIERCE_DELTA_S * castLen(k, 'armorpiercing') / c.dur, 0.07, 'the second hit _triggerDelta × the clip scale later');
  assert.ok(sk().every((d) => d.dmg.type === 'phys'));
  approx(sk()[0].amount, atk - 500 * (1 - pen));
  approx(sk()[1].amount, atk - 500 * (1 - pen));
  h.runUntil(() => !(k.castLeft > 0), 5);
  assert.ok(!k.findBuff('ab:jakill_s_2'), 'DEF_PENETRATE only while it casts');
  const plain = mine().filter((d) => !d.dmg?.tags?.includes('spSkillHit'));
  approx(plain[0].amount, atk - 500, 1e-6, 'its normal attack does not ignore DEF');
  assert.deepEqual(h.b.errors.map((x) => x.error?.message), []);
});

test(`${nm('enemy_1517_xi')}: 纬地经天 cross on the nearest unit; 破桎而出 barrier unbroken ⇒ ATK×${skb('enemy_1517_xi', 'ShieldBurst').bb.atk_scale} arts around; KO ⇒ form 2 (invincible ${tb('enemy_1517_xi', 'reborn.invincible')} s, double hits, crosses on nearest + farthest)`, () => {
  const h = arena({ units: [{ chessId: 't_wall', row: 10, col: 6 }, { chessId: 't_wall2', row: 12, col: 6 }, { chessId: 't_wall3', row: 9, col: 3 }], captureNoisy: true, hooks: ['damaged'] });
  h.step();
  const e = put(h, 'enemy_1517_xi', [10, 8]);
  e.profile.noAttack = true;
  const cr = skb('enemy_1517_xi', 'CrossAttack'), sb = skb('enemy_1517_xi', 'ShieldBurst');
  h.run(cr.initCooldown + strikeOf(e, 'CrossAttack') + 0.1);   // (the bolt leaves at the ability's spell)
  approx(h.unit('t_wall').stats.taken, e.s.atk * cr.bb.atk_scale, 1e-6, 'nearest');
  approx(h.unit('t_wall2').stats.taken, e.s.atk * cr.bb.atk_scale, 1e-6, 'same column, 2 rows away: inside the cross');
  assert.equal(h.unit('t_wall3').stats.taken, 0, 'outside the cross');
  h.run(sb.initCooldown - h.b.time + 0.1);
  approx(e.s.shield, 3 * sb.bb.dynamic, 1e-6, 'three layers of the whole dynamic (client Buff.Reset copies; PRTS 7500)');
  const w0 = h.unit('t_wall').stats.taken;
  h.run(sb.bb.duration + strikeOf(e, 'CrossAttack'));
  assert.ok(h.eventsOf('fx').some((f) => f[1] === 'explode' && f[4].kind === 'breakFree'));
  approx(h.unit('t_wall').stats.taken - w0, e.s.atk * (sb.bb.atk_scale + cr.bb.atk_scale), 1e-6, 'barrier held ⇒ blast (+ the next cross)');
  // a broken barrier never blasts
  const h3 = arena({ units: [{ chessId: 't_wall', row: 10, col: 6 }] });
  h3.step();
  const x3 = put(h3, 'enemy_1517_xi', [10, 8]);
  x3.profile.noAttack = true;
  h3.run(sb.initCooldown + 0.1);
  const hp3 = x3.hp;
  approx(h3.b.dealDamage(null, x3, { amount: 500, type: 'true' }), 500, 1e-6, 'true damage passes (BlockDamage PHYSICAL_AND_MAGICAL)');
  assert.equal(x3.hp, hp3 - 500);
  // the first two layers spent: the burst still comes while the last one holds
  h3.b.dealDamage(null, x3, { amount: (2 * sb.bb.dynamic + 1) / (1 - x3.s.res / 100), type: 'arts' });
  assert.deepEqual(['a', 'b', 'c'].map((l) => !!x3.findBuff(`ab:xiShield[${l}]`)), [false, false, true], 'layers a and b broken, c holds');
  h3.b.dealDamage(null, x3, { amount: sb.bb.dynamic / (1 - x3.s.res / 100), type: 'arts' });
  assert.ok(!x3.findBuff('ab:xiShield[c]'), 'the last layer broken');
  h3.run(sb.bb.duration);
  assert.ok(!h3.eventsOf('fx').some((f) => f[1] === 'explode' && f[4].kind === 'breakFree'));
  killed(h, e, null);
  h.run(tb('enemy_1517_xi', 'reborn.duration') + 0.1);
  assert.ok(e.s.flags.invulnerable, 'reborn invincibility');
  approx(e.s.atk, E.enemy_1517_xi.stats.atk * (1 + tb('enemy_1517_xi', 'reborn.atk')));
  h.run(tb('enemy_1517_xi', 'reborn.invincible'));
  assert.ok(!e.s.flags.invulnerable);
});

test(`${nm('enemy_1517_xi')}: each form's first attack slot casts its 纬地经天 mark (CrossAttackMark / CrossAttackMarkReborn) once in place of the attack; the mark follows the nearest unit (form 2: [a] the farthest, [b] the nearest)`, () => {
  // docs/rules/sim.md 「적 스킬 = 일반 공격 차례」 '즈자이'의 표식 — GloballUniqueBuffAbility, priority 1, `_maxTriggerTime` 1
  const h = arena({ units: [{ chessId: 't_wall', row: 10, col: 6 }, { chessId: 't_wall2', row: 12, col: 6 }, { chessId: 't_wall3', row: 9, col: 3 }], captureNoisy: true });
  h.step();
  const e = put(h, 'enemy_1517_xi', [10, 8]);
  const casts = (name) => h.eventsOf('fx').filter((f) => f[1] === 'enemySkill' && f[4].id === e.id && f[4].ability === name);
  assert.ok(h.runUntil(() => casts('CrossAttackMark').length > 0, 10), 'the mark is cast at the first attack slot');
  const t0 = h.b.time;
  assert.equal(e.stats.attacks, 0, 'in place of the attack');
  h.step();
  const [w1, w2, w3] = ['t_wall', 't_wall2', 't_wall3'].map((id) => h.unit(id));
  const mk = w1.findBuff('ab:xiMark');
  assert.ok(mk && mk.fxTag === 'buff:enemy_xi_mark[a]' && mk.visible, 'enemy_xi_mark[a] on the nearest unit');
  assert.ok(!w2.findBuff('ab:xiMark') && !w3.findBuff('ab:xiMark'), 'on one unit only');
  assert.deepEqual(mk.mods, null, 'no stat (template empty)');
  // the main attack's cooldown restarts as the cast ends (`_resetMainAbilityCdWhenCastEnd`): the attack one interval later
  h.run(e.s.interval - (h.b.time - t0) - 0.1);
  assert.equal(e.stats.attacks, 0, 'no attack within the interval after the mark');
  assert.ok(h.runUntil(() => e.stats.attacks > 0, 2), 'then the attack');
  // the mark moves to the selector's new pick the tick after
  h.b.kill(w1, null);
  h.step(); h.step();
  assert.ok(w2.findBuff('ab:xiMark') && !w3.findBuff('ab:xiMark'), 'moved to the next nearest');
  h.run(60);   // (the arena brings t_wall back meanwhile: the mark goes back to it)
  const w1b = h.unit('t_wall');
  assert.ok(w1b.alive && w1b.findBuff('ab:xiMark') && !w2.findBuff('ab:xiMark'), 'back on the nearest');
  assert.equal(casts('CrossAttackMark').length, 1, '`_maxTriggerTime` 1');
  // form 2: the Default mode's mark is detached; CrossAttackMarkReborn marks the farthest [a] and the nearest [b]
  killed(h, e, null);
  assert.ok(h.runUntil(() => e.form === 'form2', 10), 'reborn');
  assert.ok(h.runUntil(() => casts('CrossAttackMarkReborn').length > 0, 10), 'the second form casts its mark');
  h.step();
  assert.ok(!h.allies().some((u) => u.findBuff('ab:xiMark')), 'the first form\'s mark is gone');
  assert.equal(w3.findBuff('ab:xiMark2[a]')?.fxTag, 'buff:enemy_xi_mark[a]', '[a] on the farthest');
  assert.equal(w1b.findBuff('ab:xiMark2[b]')?.fxTag, 'buff:enemy_xi_mark[b]', '[b] on the nearest');
  assert.ok(!w2.findBuff('ab:xiMark2[a]') && !w2.findBuff('ab:xiMark2[b]'), 'not on the one between');
  h.run(60);
  assert.equal(casts('CrossAttackMarkReborn').length, 1, 'once');
  h.b.kill(e, null);
  h.step();
  assert.ok(!w1b.findBuff('ab:xiMark2[b]') && !w3.findBuff('ab:xiMark2[a]'), 'its marks go with it');
  checkInvariants(h.b); assert.deepEqual(h.b.errors, []);
});

test(`${nm('enemy_1525_blkswb')}: 抵抗; ignores ${tb('enemy_1525_blkswb', 'DefPenetrate.enemy_blkswb_t_2.def_penetrate') * 100} % of its blocker's DEF; 速杀 passes through the blocker (ATK×${skb('enemy_1525_blkswb', 'Blink').bb.atk_scale}); KO ⇒ stealth, double hits, SP cleared + disarm at every 25 % HP lost`, () => {
  const h = arena({ units: [{ chessId: 't_wall', row: 9, col: 5 }, { chessId: 't_blade', row: 9, col: 3 }], chess: { t_wall: WALL('t_wall', { def: 500 }) }, kits: { t_blade: NOATK }, captureNoisy: true, hooks: ['damaged', 'statusApplied'] });
  h.step();
  const e = put(h, 'enemy_1525_blkswb', [9, 6], { move: true, route: { motion: 'WALK', start: [9, 6], end: [9, 2], checkpoints: [] } });
  h.b.applyStatus(e, 'cold', { duration: 4 });
  assert.equal(statuses(h, e.id, 'cold')[0].duration, 2, '抵抗 halves');
  h.runUntil(() => h.hooksOf('damaged').some((c) => c.source === e), 20);
  const first = h.hooksOf('damaged').find((c) => c.source === e);
  approx(first.amount, e.s.atk * skb('enemy_1525_blkswb', 'Blink').bb.atk_scale - 500, 1e-6, '速杀 on its blocker');
  assert.ok(e.x < 5 - 0.4, `passed through (x ${e.x})`);
  // form 2
  const CASTER = chessRec({ id: 't_caster', profession: 'CASTER', projectile: 'none', stats: { atk: 1, maxHp: 1e7, bat: 1, blockCnt: 0 }, rangeGrid: [[0, 0]], skill: { spCost: 999 } });
  const h2 = arena({ units: [{ chessId: 't_wall', row: 9, col: 5 }, { chessId: 't_caster', row: 10, col: 4 }], chess: { t_wall: WALL('t_wall', { def: 500 }), t_caster: CASTER },
    captureNoisy: true, hooks: ['damaged', 'statusApplied'] });
  h2.step();
  const k = put(h2, 'enemy_1525_blkswb', [9, 5]);
  // its 速杀 held back so it keeps fighting the wall (form 2's starts from its initial cooldown 0 when the 重生 ends)
  for (const a of k.mem.ab.list) if (a.id === 'blink') a.left = 999; else if (a.id === 'blink2') a.cond = () => false;
  killed(h2, k, null);
  assert.ok(h2.runUntil(() => k.form === 'form2', 10), 'the 重生 ends');
  // PRTS 特殊机制 §重生 "重生结束时，重置自身的通用技能与当前形态的技能冷却为初始冷却"
  const b1 = k.mem.ab.list.find((a) => a.id === 'blink');
  assert.ok(b1.left > (b1.icd ?? 0) - 0.04 && b1.left <= (b1.icd ?? 0) + 1e-9, `速杀 (held at 999) back to its initial cooldown (${b1.left} vs ${b1.icd})`);
  h2.run(tb('enemy_1525_blkswb', 'Reborn.invincible') + 0.1);
  assert.ok(k.s.flags.stealth, 'second form: 隐匿');
  const t0 = h2.b.time, a0 = k.stats.attacks;
  h2.runUntil(() => k.stats.attacks >= a0 + 1, 20);
  h2.step();
  const pen2 = tb('enemy_1525_blkswb', 'DefPenetrate.enemy_blkswb_t_2[reborn].def_penetrate');
  const hits = h2.hooksOf('damaged').filter((c) => c.source === k && c.t > t0 && c.target === h2.unit('t_wall'));
  assert.equal(hits.length, 2, 'double hit');
  for (const c of hits) approx(c.amount, k.s.atk - 500 * (1 - pen2));
  const cs = h2.unit('t_caster');
  assert.ok(cs.skill.sp > 5);
  h2.b.loseHp(k, k.s.maxHp * 0.3);
  h2.b.dealDamage(null, k, { amount: 1, type: 'true' });
  assert.ok(cs.skill.sp < 0.1, 'SP cleared');
  assert.equal(statuses(h2, cs.id, 'disarm').length, 1);
  approx(statuses(h2, cs.id, 'disarm')[0].duration, tb('enemy_1525_blkswb', 'ClearSp.duration'));
});

test(`${nm('enemy_1535_wlfmster')}: −${tb('enemy_1535_wlfmster', 'Passive.damage_resistance') * 100} % damage and not stunnable; 溶血骇惧 (3 units, ASPD ${skb('enemy_1535_wlfmster', 'FearCage').bb.attack_speed}, HP loss rising to ${skb('enemy_1535_wlfmster', 'FearCage').bb.hp_ratio * 100} %/s over ${skb('enemy_1535_wlfmster', 'FearCage').bb.duration_bleed} s, no end, cured after it loses ${-skb('enemy_1535_wlfmster', 'FearCage').bb.hp_ratio_offset * 100} %); KO ⇒ ${tb('enemy_1535_wlfmster', 'Reborn.duration')} s 远古威慑 (r 1.5, −50) ⇒ ranged double hits within 1.25, 远古威慑 still on`, () => {
  // PRTS 扎罗，“狼之主”: 天赋 "【远古威慑】：自身1.5半径范围内的我方单位攻击速度-50(指定状况下生效)", "重生期间【远古威慑】生效", second form
  // "【远古威慑】生效 … 攻击范围半径1.25"; 溶血骇惧 "逐渐流失生命（从0/秒开始线性递增，在40秒后达到最大流失速度30%最大生命值/秒），持续时间
  // 无限 … 累计损失20%生命值后解除" (0.1.3: 2.5 / −30 only while reborning, range 2.5, a 5 % peak for 40 s, cured at 30 %)
  const h = arena({ units: [{ chessId: 't_wall', row: 10, col: 5 }, { chessId: 't_wall2', row: 11, col: 5 }, { chessId: 't_wall3', row: 12, col: 5 }, { chessId: 't_wall4', row: 9, col: 5 }], hooks: ['statusApplied'] });
  h.step();
  const e = put(h, 'enemy_1535_wlfmster', [10, 6]);
  e.profile.noAttack = true;
  approx(e.s.dmgTakenMul, 1 - tb('enemy_1535_wlfmster', 'Passive.damage_resistance'));
  assert.equal(h.b.applyStatus(e, 'stun', { duration: 2 }), false);
  const fc = skb('enemy_1535_wlfmster', 'FearCage');
  h.run(fc.spCost + 0.1);
  const caged = h.allies().filter((u) => u.findBuff('ab:fearCage'));
  assert.equal(caged.length, fc.bb.max_target);
  assert.equal(caged[0].s.aspd, 100 + fc.bb.attack_speed);
  const hp0 = caged[0].hp, mh = caged[0].s.maxHp;
  h.run(10);
  // 1 tick per second at maxHp × hp_ratio × t / duration_bleed: 10 ticks ≈ 30 % × (0+1+…+10)/40 of max HP
  approx((hp0 - caged[0].hp) / mh, fc.bb.hp_ratio * 55 / fc.bb.duration_bleed, 0.03, 'linear loss rate');
  assert.equal(caged[0].findBuff('ab:fearCage').duration, Infinity, '"持续时间无限"');
  e.mem.ab.list.find((a) => a.fire).left = 0;               // its cooldown over: still no cast while units are caught
  h.step(3);
  assert.equal(h.allies().filter((u) => u.findBuff('ab:fearCage')).length, fc.bb.max_target, 'no new cast while units are caught (静默)');
  h.b.loseHp(e, e.s.maxHp * (-fc.bb.hp_ratio_offset - 0.02));
  h.run(0.3);
  assert.equal(h.allies().filter((u) => u.findBuff('ab:fearCage')).length, fc.bb.max_target, 'not yet cured at 18 %');
  h.b.loseHp(e, e.s.maxHp * 0.03);
  // enemy_wlfmster_damage_record checks as the HP change lands (ON_APPLIED_MODIFIER): the cages are marked finished then —
  // off at once, their end at each operator's next buff check (docs/rules/sim.md 「버프 끝 표시와 다음 버프 검사」)
  assert.equal(h.allies().filter((u) => u.findBuff('ab:fearCage')).length, 0, 'cured as the 20 % lands');
  h.run(0.3);
  assert.equal(h.allies().filter((u) => u.findBuff('ab:fearCage')).length, 0, 'cured at 20 %');
  h.run(fc.bb.duration_wait - 0.7);
  assert.equal(h.allies().filter((u) => u.findBuff('ab:fearCage')).length, 0, '"场上技能效果全部结束时狼之主获得7s静默"');
  h.run(0.6);
  assert.equal(h.allies().filter((u) => u.findBuff('ab:fearCage')).length, fc.bb.max_target, 'cast again once the 静默 is over');
  killed(h, e, null);
  assert.equal(h.allies().filter((u) => u.findBuff('ab:fearCage')).length, 0, '重生: every 溶血骇惧 ends');
  assert.ok(e.alive && e.s.flags.untargetable);
  h.run(tb('enemy_1535_wlfmster', 'Reborn.duration') / 2);
  approx(e.hpRatio, 0.5, 0.05, 'HP refills during 远古威慑');
  assert.equal(h.unit('t_wall').s.aspd, 100 - 50, 'aura slows the units within 1.5');
  assert.equal(h.unit('t_wall4').s.aspd, 100 - 50, '√2 away: inside');
  assert.equal(h.unit('t_wall3').s.aspd, 100, '√5 away: outside');
  h.run(tb('enemy_1535_wlfmster', 'Reborn.duration') / 2 + 0.1);
  assert.equal(h.unit('t_wall').s.aspd, 100 - 50, 'second form: 远古威慑 still on');
  assert.equal(e.base.rangeRadius, 1.25, 'second-form attack radius');
  approx(e.hpRatio, 1);
  assert.equal(e.s.dmgTakenMul, 1, 'no damage reduction any more');
  assert.equal(e.profile.melee, false);
  assert.ok(e.s.flags.invulnerable, 'Passive2.invincible_time');
  assert.equal(h.b.applyStatus(e, 'stun', { duration: 1 }), true, 'stunnable in the second form');
});

test(`${nm('enemy_10081_mpplai')}: original form cancels every damage instance; 4th physical hit ⇒ 寻仇者 (melee), 4th arts hit ⇒ 特战术师 (ranged arts), blocked ⇒ 幽灵 (unblockable) — each after a ${TRANSLATOR_CHANGE} s change`, () => {
  const mk = () => { const h = arena({ units: [{ chessId: 't_gun', row: 12, col: 3 }, { chessId: 't_mage', row: 12, col: 4 }], kits: { t_gun: NOATK, t_mage: NOATK } }); h.step(); return h; };
  let h = mk();
  let e = put(h, 'enemy_10081_mpplai', [10, 7]);
  const hp = e.hp;
  for (let i = 0; i < 4; i++) assert.equal(h.b.dealDamage(h.unit('t_gun'), e, { amount: 1e6, type: 'phys' }), 0);
  assert.equal(e.hp, hp, 'no damage lands in the original form');
  h.run(TRANSLATOR_CHANGE + 0.05);
  approx(e.s.atk, E.enemy_10081_mpplai.stats.atk + tb('enemy_10081_mpplai', 'Mode_Fuchou_Passive.atk'));
  approx(e.s.maxHp, E.enemy_10081_mpplai.stats.maxHp + tb('enemy_10081_mpplai', 'Mode_Fuchou_Passive.max_hp'));
  const h2 = arena({ units: [{ chessId: 't_wall', row: 10, col: 6 }] });
  h2.step();
  const f = put(h2, 'enemy_10081_mpplai', [10, 7]);
  for (let i = 0; i < 4; i++) h2.b.dealDamage(null, f, { amount: 1, type: 'arts' });
  // arts hits from nobody (terrain) do not count
  h2.run(TRANSLATOR_CHANGE + 0.05);
  assert.equal(f.findBuff('ab:form'), null);
  h = mk();
  e = put(h, 'enemy_10081_mpplai', [11, 5]);
  for (let i = 0; i < 4; i++) h.b.dealDamage(h.unit('t_mage'), e, { amount: 10, type: 'arts' });
  h.run(TRANSLATOR_CHANGE + 0.05);
  approx(e.s.res, E.enemy_10081_mpplai.stats.res + tb('enemy_10081_mpplai', 'Mode_Shushi_Passive.magic_resistance'));
  h.run(3);
  assert.ok(e.stats.attacks > 0 && h.unit('t_gun').stats.taken + h.unit('t_mage').stats.taken > 0, '特战术师 attacks in range');
  // its ModeD Attack / Combat selectors are _targetMotion 1 (docs/rules/sim.md 「적 비행 유닛 공격 전수 조사」)
  assert.equal(e.profile.canTarget({ isFlying: true }), false, '特战术师 never targets a flyer');
  assert.equal(e.profile.canTarget({ isFlying: false }), true);
  const h3 = arena({ units: [{ chessId: 't_wall', row: 9, col: 5 }] });
  h3.step();
  const g = put(h3, 'enemy_10081_mpplai', [9, 5]);
  h3.run(TRANSLATOR_CHANGE + 0.3);
  assert.ok(g.findBuff('ab:form') && g.s.flags.unblockable, '幽灵');
  assert.equal(g.stats.attacks, 0);
});

// 2026-11-20 (official client — the prefab's Fail / Fail_stun modes, the buff templates enemy_xdelk_s*): the clash is ATK ×
// atk_scale_s on the blocker and nothing more (the push and its fail status need act46side's environment system, which no
// 卫戍协议 level has); a cast cut before its spell switches the mode — stunned or asleep Fail_stun (fail_duration2), else Fail
// (fail_duration) — a stand of that long once it can act, then Default (docs/rules/sim.md 「일반 공격 타이밍」 적의 모드 전환).
// Until then the clash dealt ×2 and stunned the blocker fail_duration s, and a cut charge did nothing.
test(`${nm('enemy_10144_xdelk_2')}: 角力对决 — blocked ⇒ ${skb('enemy_10144_xdelk_2', 'skill').bb.duration} s charge, the clash ATK × atk_scale_s, no stun; cut short ⇒ Fail_stun ${tb('enemy_10144_xdelk_2', 'data.attack@fail_duration2')} s / Fail ${tb('enemy_10144_xdelk_2', 'data.attack@fail_duration')} s stand, then Default`, () => {
  const K = 'enemy_10144_xdelk_2';
  const h = arena({ units: [{ chessId: 't_wall', row: 9, col: 5 }], captureNoisy: true, hooks: ['statusApplied', 'damaged'] });
  h.step();
  const e = put(h, K, [9, 5]);
  const s = skb(K, 'skill');
  h.run(1);
  assert.ok(e.findBuff('ab:elkCharge'));
  const n = e.stats.attacks;
  h.run(strikeOf(e, 'skill') - 1.3);   // (the clash comes at Skill_End's attack event, `duration` − 0.9 s in)
  assert.equal(e.stats.attacks, n, 'no attacks while charging');
  const clashOf = (hh, src) => hh.hooksOf('damaged').find((c) => c.source === src && !c.dmg.isAttack);
  assert.ok(h.runUntil(() => clashOf(h, e), 3), 'the clash');
  approx(clashOf(h, e).dmg.amount, e.s.atk * s.bb.atk_scale_s, 1e-6, 'ATK × atk_scale_s, no ×2');
  h.run(1.5);
  assert.equal(statuses(h, h.unit('t_wall').id, 'stun').length, 0, 'no stun on the blocker');
  assert.equal(e.mode ?? null, null, 'a clash keeps Default');
  // cut by a stun ⇒ Fail_stun: it stands out the stun, then fail_duration2 s, then Default
  const cut = (status, want, dur) => {
    const h2 = arena({ units: [{ chessId: 't_wall', row: 9, col: 5 }], captureNoisy: true, hooks: ['damaged'] });
    h2.step();
    const k = put(h2, K, [9, 5]);
    h2.run(1);
    assert.ok(k.findBuff('ab:elkCharge'), `${status}: charging`);
    h2.b.applyStatus(k, status, { duration: 1 });
    h2.run(0.1);
    assert.equal(k.mode, want, `${status} ⇒ ${want}`);
    h2.run(1);                                                          // (the status is over)
    const a0 = k.stats.attacks;
    h2.run(dur - 0.3);
    assert.equal(k.mode, want, `${want} lasts ${dur} s once it can act`);
    assert.equal(k.stats.attacks, a0, `no attacks in ${want}`);
    h2.run(0.6);
    assert.equal(k.mode ?? null, null, `${want} ⇒ Default`);
    assert.ok(h2.runUntil(() => k.stats.attacks > a0, 2), 'it attacks again');
    assert.ok(!h2.hooksOf('damaged').some((c) => c.source === k && !c.dmg.isAttack), 'no clash');
    assert.ok(!k.findBuff('ab:elkCharge'), 'no charge again yet: the skill\'s cooldown restarted at the cut and stood still');
  };
  cut('stun', 'Fail_stun', tb(K, 'data.attack@fail_duration2'));
  cut('freeze', 'Fail', tb(K, 'data.attack@fail_duration'));
});

// ---------------------------------------------------------------------------------------------------------------
// leaders: shared rules

test('最终攻势: leaders take 侵蚀 (erosion) damage like other enemies (no immunity)', () => {
  const h = bossArena();
  h.step();
  const e = put(h, 'enemy_9021_acduml', [3, 10], { tag: 'boss' });
  const o = put(h, 'enemy_1007_slime', [3, 8]);
  assert.ok(h.b.dealDamage(null, e, { type: 'element', element: 'erosion', amount: 100 }) > 0,
    'a leader takes 侵蚀: no official source grants an immunity (docs/rules/sim.md 「리더 적의 침식」)');
  assert.ok(e.elem.erosion > 0 && e.elem.erosion < e.gaugeMax);
  assert.ok(h.b.dealDamage(null, o, { type: 'element', element: 'erosion', amount: 100 }) > 0);
});

test('template overrides of talents/skills are honoured (卢西恩 evade 0.2 in act2autochess_h07_05)', () => {
  const h = arena({ kind: 'boss', sharedBoss: pool(1e6), setup(b) { b.enemyOverrides = W.act2autochess_h07_05.overrides; } });
  h.step();
  const e = put(h, 'enemy_2016_csphtm', [3, 12], { tag: 'boss' });
  h.step(2);
  assert.equal(e.s.dodgePhys, W.act2autochess_h07_05.overrides.enemy_2016_csphtm.talents.bb['evade.prob']);
});

// ---------------------------------------------------------------------------------------------------------------
// leaders (boss rounds: field rows 0–5; board rows 9–12 map to 2–5)

const bossArena = (o = {}) => arena({ kind: 'boss', sharedBoss: pool(o.hp ?? 1e6), ...o });
const setTpl = (id) => (b) => { b.opts.templateId = id; };

// PR #272 (感谢 @CXUtk): a leader's mid-fight summons are enemies like any other — the round's effects reach them
test('leader summons take the round\'s enemy effects (flags.enemyScale): HP — hit counts too — ATK, speed; the leader keeps the pool', () => {
  const enemyScale = { hpMul: 2, atkMul: 1.5, speedMul: 1.15, supplyHpMul: 1.08 };
  const stats = (u, msg) => {
    assert.ok(u, msg);
    const d = E[u.defId].stats;
    approx(u.base.atk, d.atk * 1.5, 1e-9, `${msg}: ATK`);
    approx(u.base.moveSpeed, d.moveSpeed * 1.15, 1e-9, `${msg}: speed`);
  };
  for (const [key, tpl] of [['enemy_9013_acstmk', 'act1autochess_h07_01'], ['enemy_9013_acstmk_2', 'act1autochess_h08_01']]) {
    const h = bossArena({ flags: { enemyScale }, units: [{ chessId: 't_wall', row: 10, col: 6 }], setup: setTpl(tpl) });
    h.step();
    const boss = put(h, key, [3, 10], { tag: 'boss', mods: { atkMul: 1.5, speedMul: 1.15 } });
    boss.profile.noAttack = true;
    assert.equal(boss.s.maxHp, h.b.sharedBoss.maxHp, `${key}: the leader's HP is the pool`);
    assert.ok(h.runUntil(() => alive(h, 'enemy_1005_yokai').length > 0, 90), `${key}: 死亡集群`);
    const drone = alive(h, 'enemy_1005_yokai')[0];
    stats(drone, `${key} 妖怪`);
    approx(drone.s.maxHp, E.enemy_1005_yokai.stats.maxHp * 2 * (skb(key, '2').bb['summon.hp_ratio'] ?? 1), 1e-9, `${key} 妖怪: HP × the round × its summon.hp_ratio`);
    assert.ok(h.runUntil(() => alive(h, 'enemy_9016_acstmr').length > 0, 90), `${key}: 刺胄之弹`);
    const shell = alive(h, 'enemy_9016_acstmr')[0];
    stats(shell, `${key} 刺胄之弹`);
    assert.equal(shell.s.maxHp, E.enemy_9016_acstmr.stats.maxHp * 2, `${key} 刺胄之弹: hits × the round's HP`);
  }
  const p = bossArena({ flags: { enemyScale }, setup: setTpl('act1autochess_h07_03') });
  p.step();
  put(p, 'enemy_9021_acduml', [3, 10], { tag: 'boss', mods: { atkMul: 1.5, speedMul: 1.15 } });
  assert.ok(p.runUntil(() => alive(p, 'enemy_9023_acdums').length > 0, 90), '假想敌：管 summons');
  const echo = alive(p, 'enemy_9023_acdums')[0];
  stats(echo, '余音');
  assert.equal(echo.s.maxHp, E.enemy_9023_acdums.stats.maxHp * 2, '余音: hits × the round\'s HP');
  // without the flag (tools, tests): the data's numbers
  const q = bossArena({ units: [{ chessId: 't_wall', row: 10, col: 6 }], setup: setTpl('act1autochess_h07_01') });
  q.step();
  put(q, 'enemy_9013_acstmk', [3, 10], { tag: 'boss' }).profile.noAttack = true;
  assert.ok(q.runUntil(() => alive(q, 'enemy_9016_acstmr').length > 0, 90));
  assert.equal(alive(q, 'enemy_9016_acstmr')[0].s.maxHp, E.enemy_9016_acstmr.stats.maxHp);
});

const SHELL_LIFE = 9.95; // projectile_enemy_acstmr_s1 lifetime (official client prefab)

test('假想敌：胄: arts ray on a random target in range; <20 % pool: damage taken ×0.5, still one 刺胄之弹 (PRTS 能力修正)', () => {
  const h = bossArena({ units: [{ chessId: 't_wall', row: 10, col: 6 }, { chessId: 't_wall2', row: 12, col: 4 }] });
  h.step();
  const e = put(h, 'enemy_9013_acstmk', [3, 10], { tag: 'boss' });
  // 死亡集群 (initCooldown 0) takes the first attack slot and its cast (onSkillSlot): the rays from the next slot on
  h.run(13);
  const arts = h.eventsOf('dmg').filter((d) => d[3] === 'arts' && (d[1] === h.unit('t_wall').id || d[1] === h.unit('t_wall2').id));
  assert.ok(arts.length >= 2);
  h.b.sharedBoss.hp = h.b.sharedBoss.maxHp * 0.1;
  h.run(0.5);
  approx(e.s.physTakenMul, tb('enemy_9013_acstmk', '1.damage_scale'));
  approx(e.s.artsTakenMul, tb('enemy_9013_acstmk', '1.damage_scale'));
  assert.equal(e.s.trueTakenMul, 1);
  h.run(skb('enemy_9013_acstmk', '1').initCooldown + e.s.interval - 13);
  assert.equal(h.eventsOf('fx').filter((f) => f[1] === 'shell').length, 1);
  assert.equal(alive(h, 'enemy_9016_acstmr').length, 1);
});

test('假想敌：胄 + 刺胄之弹: the shell flies to the highest-ATK operator; on arrival a 9.95 s 3×3 zone hits every operator in it each 1 s (400 phys + 2.1 s stun), late arrivals too; 8 hits shoot it down', () => {
  const hi = WALL('t_wall', { atk: 900 });
  const h = bossArena({ units: [{ chessId: 't_wall', row: 10, col: 6 }, { chessId: 't_wall2', row: 10, col: 7 }, { chessId: 't_wall3', row: 12, col: 3 }], chess: { t_wall: hi }, hooks: ['statusApplied', 'damaged'], captureNoisy: true });
  h.step();
  const e = put(h, 'enemy_9013_acstmk', [3, 10], { tag: 'boss' });
  e.profile.noAttack = true;
  h.run(skb('enemy_9013_acstmk', '1').initCooldown + 0.1);
  const shell = alive(h, 'enemy_9016_acstmr')[0];
  assert.ok(shell, 'shell launched');
  assert.equal(shell.s.maxHp, E.enemy_9016_acstmr.stats.maxHp);
  const target = h.unit('t_wall');
  h.runUntil(() => !shell.alive, 60);
  const t0 = h.b.time;
  const value = tb('enemy_9016_acstmr', 'killed.value'), stun = tb('enemy_9016_acstmr', 'killed.stun');
  const zoneHits = (u) => h.hooksOf('damaged').filter((c) => c.target === u && c.dmg.tags.includes('helmShell'));
  const st = statuses(h, target.id, 'stun');
  assert.equal(st.length, 1);
  approx(st[0].duration, stun, 1e-6, 'killed.stun (not killed.duration)');
  assert.equal(zoneHits(target).length, 1, 'hit at the arrival');
  approx(zoneHits(target)[0].amount, value);
  assert.ok(zoneHits(target)[0].dmg.tags.includes('splash'));
  assert.equal(zoneHits(h.unit('t_wall2')).length, 1, 'neighbour tile hit too');
  assert.equal(zoneHits(h.unit('t_wall3')).length, 0);
  assert.ok(!target.findBuff('boss:helmShellDot'), 'no DoT buff: the zone itself hits again');
  h.run(1.01);
  assert.equal(zoneHits(target).length, 2, 'again 1 s later');
  // a unit moved into the zone later is hit at once, then on its own 1 s rhythm
  h.run(0.5);
  const w3 = h.unit('t_wall3');
  assert.ok(h.b.relocate(w3, target.tileR, target.tileC - 1), 'moved into the 3×3');
  h.step();
  assert.equal(zoneHits(w3).length, 1, 'late arrival hit at once');
  assert.equal(statuses(h, w3.id, 'stun').length, 1);
  h.run(SHELL_LIFE - (h.b.time - t0) + 1);
  assert.equal(zoneHits(target).length, 10, 'hits at 0, 1 … 9 s of the 9.95 s zone');
  const n3 = zoneHits(w3).length;
  h.run(2);
  assert.equal(zoneHits(target).length, 10, 'the zone is gone');
  assert.equal(zoneHits(w3).length, n3);
  // a second shell is shot down: 8 hits, no explosion
  h.run(skb('enemy_9013_acstmk', '1').cooldown - (h.b.time - skb('enemy_9013_acstmk', '1').initCooldown) + 0.2);
  const s2 = alive(h, 'enemy_9016_acstmr')[0];
  assert.ok(s2);
  for (let i = 0; i < E.enemy_9016_acstmr.stats.maxHp; i++) h.b.dealDamage(h.unit('t_wall3'), s2, { amount: 1, type: 'phys' });
  assert.ok(!s2.alive);
});

test('假想敌：胄 死亡集群: drones from the branch; a drone that dies (whoever kills it) costs the leader 2 % max HP, a leak nothing', () => {
  const h = bossArena({ hp: 675000, units: [{ chessId: 't_gun', row: 12, col: 3 }], kits: { t_gun: NOATK }, setup: setTpl('act1autochess_h07_01') });
  h.step();
  const boss = put(h, 'enemy_9013_acstmk', [3, 10], { tag: 'boss' });
  h.step();
  const s2 = skb('enemy_9013_acstmk', '2');
  const loss = 675000 * s2.bb.hp_ratio;
  assert.equal(alive(h, 'enemy_1005_yokai').length, 0, 'cast at once (icd 0), the drone not yet');
  h.run(strikeOf(boss, '2') + 0.05);
  const d = alive(h, 'enemy_1005_yokai')[0];
  assert.ok(d, 'drone summoned at Skill_3\'s frame');
  assert.equal(d.s.maxHp, E.enemy_1005_yokai.stats.maxHp, 'boss_1 drones: no summon.hp_ratio — data HP (max_hp is not read)');
  let before = h.b.sharedBoss.hp;
  h.b.kill(d, h.unit('t_gun'));
  approx(before - h.b.sharedBoss.hp, loss);
  const newest = () => alive(h, 'enemy_1005_yokai').sort((a, b) => b.id - a.id)[0];
  // the cooldown runs again from the end of the cast, then the next attack slot (onSkillSlot): ≤ 2 intervals more
  const slack = 2 * boss.s.interval;
  h.run(s2.cooldown + slack + 0.5);
  const d2 = newest();
  assert.ok(d2);
  before = h.b.sharedBoss.hp;
  h.b.kill(d2, null);                                                   // 无来源: "该无人机单位死亡时"
  approx(before - h.b.sharedBoss.hp, loss);
  h.run(s2.cooldown + slack);
  const d3 = newest();
  assert.notEqual(d3, d2);
  assert.ok(d3);
  before = h.b.sharedBoss.hp;
  h.b.leak(d3);
  assert.equal(h.b.sharedBoss.hp, before, 'a leaked drone does not die');
  approx(h.result().perPlayer.p1.bossDamage, loss, 1e-6, 'only the operator kill is credited');
  assert.ok(boss.alive);
});

test('假想敌：胄 死亡集群: the 2 % reads the leader\'s shown max HP (the pool)', () => {
  // PRTS "该妖怪死亡时令假想敌：胄受到最大生命值2%的真实伤害" — which max HP is [ASSUMED] (DESIGN §20.10): default 'pool' = the
  // HP the battle shows (synced to the shared pool, the same HP the <20 % talent reads), so 2 % of the bar in every mode:
  // 72 000 with the 终极 pool (3 600 000); the 'unit' reading (data 600 000 → 12 000) stays a switch
  assert.equal(DRONE_LINK_BASE, 'pool');
  const h = bossArena({ hp: 3600000, units: [{ chessId: 't_gun', row: 12, col: 3 }], setup: setTpl('act1autochess_h07_01') });
  h.step();
  const boss = put(h, 'enemy_9013_acstmk', [3, 10], { tag: 'boss' });
  h.step();
  assert.equal(boss.s.maxHp, 3600000, 'the unit shows the pool');
  assert.equal(droneLinkBase(boss), 3600000, 'the link reads the shown max HP (the pool)');
  assert.equal(droneLinkBase(boss, 'unit'), 600000, "the 'unit' switch reads the data max HP");
  h.run(strikeOf(boss, '2') + 0.05);
  const d = alive(h, 'enemy_1005_yokai')[0];
  assert.ok(d, 'drone summoned (icd 0) at Skill_3\'s frame');
  const before = h.b.sharedBoss.hp;
  h.b.kill(d, h.unit('t_gun'));
  approx(before - h.b.sharedBoss.hp, 3600000 * skb('enemy_9013_acstmk', '2').bb.hp_ratio);
  approx(before - h.b.sharedBoss.hp, 72000);
  assert.ok(h.result().perPlayer.p1.bossDamage >= 72000 - 1e-6);
  // a small pool (61 875): still 2 % of the bar, never the 19 % a fixed 12 000 would take
  const solo = bossArena({ hp: 61875, units: [{ chessId: 't_gun', row: 12, col: 3 }], setup: setTpl('act1autochess_h07_01') });
  solo.step();
  const sb = put(solo, 'enemy_9013_acstmk', [3, 10], { tag: 'boss' });
  solo.step();
  solo.run(strikeOf(sb, '2') + 0.05);
  const d2 = alive(solo, 'enemy_1005_yokai')[0];
  assert.ok(d2);
  const b2 = solo.b.sharedBoss.hp;
  solo.b.kill(d2, solo.unit('t_gun'));
  approx(b2 - solo.b.sharedBoss.hp, 61875 * 0.02);
  const hidden = bossArena({ hp: 7200000 });
  hidden.step();
  const hb = put(hidden, 'enemy_9013_acstmk_2', [3, 10], { tag: 'boss' });
  hidden.step();
  assert.equal(droneLinkBase(hb), 7200000, '隐秘核心 终极: 144 000 per drone');
  assert.equal(droneLinkBase(hb, 'unit'), 1200000);
});

test('假想敌：胄 (隐秘核心) 死亡集群 past 限伤: with 3 / 4 players alive the drone share (432 000 / 576 000) still lands — a share, no hit (DESIGN §25.13.4)', () => {
  // the pool counts every player alive at the fight's start (the owner's decision of 2026-10-06, PR #209): hidden 胄 终极
  // 7 200 000 × 3 / × 4 — 2 % is ≥ BOSS_HIT_LIMIT (300000), which cancels a hit; the drone link is no hit
  for (const [n, loss] of [[3, 432000], [4, 576000]]) {
    const h = bossArena({ kind: 'hidden', hp: 7200000 * n, units: [{ chessId: 't_gun', row: 12, col: 3 }], setup: setTpl('act1autochess_h08_01') });
    h.step();
    const boss = put(h, 'enemy_9013_acstmk_2', [3, 10], { tag: 'boss' });
    boss.profile.noAttack = true;
    h.run(skb('enemy_9013_acstmk_2', '2').initCooldown + 0.1);
    const d = alive(h, 'enemy_1005_yokai')[0];
    assert.ok(d, `${n} players: a drone`);
    const before = h.b.sharedBoss.hp;
    h.b.kill(d, h.unit('t_gun'));
    approx(before - h.b.sharedBoss.hp, loss, 1e-6, `${n} players: 2 % of ${7200000 * n}`);
    assert.ok(!h.eventsOf('fx').some((f) => f[1] === 'hitCap'), `${n} players: not cancelled`);
    // a hit of the same size is still cancelled (限伤)
    const hp = h.b.sharedBoss.hp;
    h.b.dealDamage(h.unit('t_gun'), boss, { amount: loss, type: 'true', canDodge: false });
    assert.equal(h.b.sharedBoss.hp, hp, `${n} players: a ${loss} hit is cancelled`);
    assert.ok(h.eventsOf('fx').some((f) => f[1] === 'hitCap'));
  }
});

test('假想敌：胄 (隐秘核心) 死亡集群: summon.hp_ratio scales the drone HP', () => {
  const h = bossArena({ units: [{ chessId: 't_gun', row: 12, col: 3 }], setup: setTpl('act1autochess_h08_01') });
  h.step();
  put(h, 'enemy_9013_acstmk_2', [3, 10], { tag: 'boss' }).profile.noAttack = true;
  const s2 = skb('enemy_9013_acstmk_2', '2');
  h.run(s2.initCooldown + 0.1);
  const d = alive(h, 'enemy_1005_yokai')[0];
  assert.ok(d);
  approx(d.s.maxHp, E.enemy_1005_yokai.stats.maxHp * s2.bb['summon.hp_ratio']);
});

for (const key of ['enemy_9013_acstmk', 'enemy_9013_acstmk_2']) {
  test(`${nm(key)}: shells only at operators within its range (PRTS 技能 "选择攻击范围内攻击力最高的1名我方干员")`, () => {
    const hi = WALL('t_wall', { atk: 900 });
    const h = bossArena({ units: [{ chessId: 't_wall', row: 10, col: 2 }, { chessId: 't_wall2', row: 12, col: 6 }], chess: { t_wall: hi } });
    h.step();
    const e = put(h, key, [3, 12], { tag: 'boss' });
    e.profile.noAttack = true;
    h.run(skb(key, '1').initCooldown + 0.1);
    const f = h.eventsOf('fx').find((x) => x[1] === 'shell');
    assert.ok(f);
    assert.equal(f[4].tx, h.unit('t_wall2').tileC, 'the high-ATK operator is out of range (col 2 vs 12, range 8)');
  });
}

const H08 = 'act1autochess_h08_01';
const handRoute = (key, kind) => {
  const t = W[H08];
  const s = t.branches[`${key === 'enemy_9014_acstma' ? 'left' : 'right'}_hand_${kind}`][0][0];
  return t.extraRoutes[s.routeIndex];
};

for (const key of ['enemy_9014_acstma', 'enemy_9015_acstmb']) {
  const s = skb(key, '1');
  test(`${nm(key)}: 初始模式 invulnerable; 掷 blinks to its preset route at the lowest-ATK operator, no normal attack; damage passes ${BLADE_TRANSFER * 100} % to 胄; ${s.bb.max_hit_cnt} hits → 【瘫痪】 (stun ${s.bb.stun} s, ground, ×${s.bb.damage_scale}), then a new 初始模式 copy with its HP replaces it`, () => {
    const h = bossArena({ hp: 1e7, units: [{ chessId: 't_wall', row: 12, col: 3 }, { chessId: 't_gun', row: 9, col: 4 }], chess: { t_gun: chessRec({ id: 't_gun', profession: 'SNIPER', projectile: 'none', stats: { atk: 5000, maxHp: 1e7, blockCnt: 0 }, rangeGrid: BIG, skill: null }) }, kits: { t_gun: NOATK }, setup: setTpl(H08), hooks: ['statusApplied'] });
    h.step();
    const boss = put(h, 'enemy_9013_acstmk_2', [3, 10], { tag: 'boss' });
    boss.profile.noAttack = true;
    const origin = handRoute(key, 'origin'), blink = handRoute(key, 'blink');
    const p = put(h, key, origin.start, { tag: 'part' });              // pinned: the dive never lands
    assert.ok(p.s.flags.invulnerable && p.s.flags.untargetable && p.s.flags.unblockable);
    // (the dive leaves as Launch_Begin has played: it has no attack event, so its spell is the cast's end — ON_CAST_END)
    approx(strikeOf(p, '1'), castLen(p, '1'), 1e-9, 'the spell of 掷 is its cast\'s end');
    h.run(s.initCooldown + strikeOf(p, '1') - 0.05);
    assert.equal(p.mode ?? null, null, 'still its first mode while Launch_Begin plays');
    h.run(0.15);
    assert.ok(!p.s.flags.invulnerable && !p.s.flags.untargetable, '出击模式');
    assert.deepEqual([p.y, p.x], blink.start, 'blinked to the start of its blink route');
    assert.equal(p.mode, 'Skill', '出击模式 is the prefab mode Skill (acstma_s_1[mode] on ON_CAST_END)');
    assert.ok(!p.s.flags.disarm, 'no 缴械 buff: the mode has no attack ability (attackAnim.modes.Skill null)');
    // the view's form of mode Skill, on the dive's own fx: acstma_s_1's TriggerAbility Launch_End plays as it sets off
    // (render/units.js FORMS dive; docs/rules/render.md 「적 프리팹 모드의 클립 — 액젓 추천자·수둔 닌자」 갑주 칼날·해머의 돌진 줄)
    const dive = h.eventsOf('fx').find((f) => f[1] === 'charge' && f[4]?.id === p.id);
    assert.ok(dive && dive[4].kind === 'bladeDive' && dive[4].form === 'dive', 'the dive\'s charge names form \'dive\'');
    assert.equal(p.form, 'dive', 'kept on the unit (UnitInfo form: a view built later)');
    const g = h.unit('t_gun');
    const seen = [];
    h.b.on('damaged', (c) => { if (c.target === boss) seen.push(c); }, { priority: -1e9 });
    let pool0 = h.b.sharedBoss.hp;
    const d1 = h.b.dealDamage(g, p, { amount: 1000, type: 'true' });
    approx(pool0 - h.b.sharedBoss.hp, d1 * BLADE_TRANSFER, 1e-6, 'passed on during the dive too');
    for (let i = 1; i < s.bb.max_hit_cnt - 1; i++) h.b.dealDamage(g, p, { amount: 1, type: 'true' });
    assert.equal(p.motion, 'FLY');
    h.b.dealDamage(g, p, { amount: 1, type: 'true' });                 // the 15th
    assert.equal(p.motion, 'WALK', 'a ground unit');
    approx(p.s.dmgTakenMul, s.bb.damage_scale);
    assert.ok(p.s.flags.stun);
    approx(statuses(h, p.id, 'stun')[0].duration, s.bb.stun);
    pool0 = h.b.sharedBoss.hp;
    const d2 = h.b.dealDamage(g, p, { amount: 1000, type: 'true' });
    approx(d2, 1000 * s.bb.damage_scale);
    approx(pool0 - h.b.sharedBoss.hp, d2 * BLADE_TRANSFER);
    approx(pool0 - h.b.sharedBoss.hp, 1000 * s.bb.damage_scale, 1e-6, '等量: all of the ×1.3 damage');
    assert.ok(seen.length && seen.every((c) => c.source === null && c.credit === g), '无来源 (hooks see no source), credited to the attacker');
    assert.ok(h.result().perPlayer.p1.bossDamage >= d1 + (s.bb.max_hit_cnt - 2) + 1 + d2 - 1e-6, 'the per-player pool tally');
    const hp = p.hp, killed0 = h.b.killed;
    h.run(s.bb.stun - 0.2);
    assert.ok(p.alive && p.motion === 'WALK', 'still 瘫痪');
    h.run(0.3);                                                       // the stun ends → 【瘫痪】 ends (not the 20 s)
    assert.ok(!p.alive, 'the old one is killed');
    assert.ok(h.eventsOf('die').some((x) => x[1] === p.id && x[2] === 'killed'), 'the end of 【瘫痪】 is a death (InstantKill)');
    const n = alive(h, key);
    assert.equal(n.length, 1);
    assert.notEqual(n[0].id, p.id);
    assert.deepEqual([n[0].y, n[0].x], origin.start, 'summoned on its origin route');
    approx(n[0].hp, hp, 1e-9, 'inherits the HP');
    assert.ok(n[0].s.flags.invulnerable && n[0].motion === 'FLY' && n[0].tag === 'part');
    assert.equal(h.b.killed, killed0, 'a part: not counted');
    assert.equal(h.eventsOf('fx').filter((x) => x[1] === 'kitHit' && x[4]?.id === n[0].id && x[4].k === `${key === 'enemy_9015_acstmb' ? 'acstmb' : 'acstma'}:back`).length, 1,
      'its Back_End passive sounds as the copy appears (audio)');
    assert.equal(n[0].mode, 'Back_End', 'the copy is in its prefab mode Back_End (its attack: data attackAnim.modes)');
    h.run(s.initCooldown + strikeOf(n[0], '1') - 0.2);
    // its swings: 斩胄之剑's Back_End attack ability turns it to its direction, not its target (`_faceToDefault`: the 8th
    // field 'D', docs/rules/sim.md 「투사체 채널 스킬은 채널 동안 시전이다」 좌우도 돈다); 破胄之锤's to its target (none)
    assert.equal(enemySwingTurn(n[0]), key === 'enemy_9014_acstma' ? 'D' : null, 'the copy\'s swing turn');
    assert.equal(enemySwingTurn(p), null, 'the first mode\'s attack turns to its target');
    assert.ok(n[0].s.flags.invulnerable, 'a new unit: 掷 waits for its initial cooldown');
    h.run(0.3);
    assert.ok(!n[0].s.flags.invulnerable);
  });
}

test('“斩胄之剑” dive that lands: 3×3 stun + physical DoT at the lowest-ATK operator, then a new copy with its HP at home', () => {
  const h = bossArena({ units: [{ chessId: 't_wall', row: 12, col: 15 }, { chessId: 't_wall2', row: 12, col: 16 }, { chessId: 't_wall3', row: 9, col: 3 }], chess: { t_wall2: WALL('t_wall2', { atk: 50 }), t_wall3: WALL('t_wall3', { atk: 100 }) }, hooks: ['statusApplied'], setup: setTpl(H08) });
  h.step();
  const origin = handRoute('enemy_9014_acstma', 'origin');
  const p = put(h, 'enemy_9014_acstma', origin.start, { tag: 'part', move: true });
  const s = skb('enemy_9014_acstma', '1');
  h.run(s.initCooldown + strikeOf(p, '1') + 0.1);
  assert.ok(p.alive && !p.s.flags.invulnerable, 'flying from the blink start (5,16) to t_wall (5,15)');
  /** @type {unknown[]} */
  const kills = [];
  h.b.on('kill', (c) => { kills.push(c.victim); });
  p.hp -= 1000;
  h.runUntil(() => statuses(h, h.unit('t_wall').id, 'stun').length > 0, 30);
  approx(statuses(h, h.unit('t_wall').id, 'stun')[0].duration, s.bb.stun);
  assert.equal(statuses(h, h.unit('t_wall2').id, 'stun').length, 1, 'the 3×3 around the target');
  assert.equal(statuses(h, h.unit('t_wall3').id, 'stun').length, 0);
  assert.ok(h.unit('t_wall').findBuff('boss:bladeDiveDot'));
  assert.ok(!p.alive);
  // no death: the dive reaches the end of its route (acstma_s_1 ON_OWNER_REACH_EXIT → Enemy.ReachExit, REACH_EXIT) and the
  // blade is unharmful — no 'die', no `kill` hook, no leak recorded, a 'leak' event marked unharmful (no alarm, no flash;
  // docs/rules/sim.md 「해 없는 경로 끝 퇴장」 — until 2026-12-17 it was killed)
  assert.equal(p.removeReason, 'leak', 'it left through its route\'s end');
  assert.equal(h.eventsOf('die').filter((x) => x[1] === p.id).length, 0, 'no die event');
  assert.equal(kills.filter((v) => v === p).length, 0, 'no kill hook');
  assert.deepEqual(h.eventsOf('leak').filter((x) => x[1] === p.id), [['leak', p.id, 1]], 'one unharmful leak event');
  assert.ok(!leakIsHarmful(['leak', p.id, 1]));
  assert.equal(h.result().perPlayer.p1.leaked.length, 0, 'no leak recorded');
  const n = alive(h, 'enemy_9014_acstma')[0];
  assert.ok(n && n.id !== p.id && n.s.flags.invulnerable);
  assert.deepEqual([n.y, n.x], origin.start);
  approx(n.hp, n.s.maxHp - 1000);
});

test('“斩胄之剑” / “破胄之锤” 初始模式 attack: every ally in range, 锤 150 % ATK (PRTS 天赋)', () => {
  for (const [key, scale] of [['enemy_9014_acstma', 1], ['enemy_9015_acstmb', 1.5]]) {
    const h = bossArena({ units: [{ chessId: 't_wall', row: 10, col: 9 }, { chessId: 't_wall2', row: 10, col: 7 }] });
    h.step();
    put(h, key, [3, 8], { tag: 'part' });
    // (the first attack: its wind-up, then the shots — since 0.2.0 an attack strikes at its damage frame; 斩胄之剑's attack
    // ability has no _maxAnimScale bound: its 1.433 s clip stretches over the 6 s interval, the strike 3.35 s in; the swing
    // comes after its entrance cast `2` — Revive, 4.433 s — once the attack cooldown that cast restarted is over: bosses.js entrance)
    h.runUntil(() => h.unit('t_wall').stats.taken > 0 && h.unit('t_wall2').stats.taken > 0, 12);
    approx(h.unit('t_wall').stats.taken, E[key].stats.atk * scale, 1e-6, key);
    approx(h.unit('t_wall2').stats.taken, E[key].stats.atk * scale, 1e-6, key);
  }
});

test('假想敌：铳: unblockable, targets the highest DEF in range, ASPD ramps on the same target, erosion on hit', () => {
  // (the h07_02 override keeps 最终之罚 out: a charge would stop the attacks for its 15 s)
  const h = bossArena({ units: [{ chessId: 't_wall', row: 10, col: 9 }, { chessId: 't_wall2', row: 10, col: 11 }], chess: { t_wall: WALL('t_wall', { def: 100 }), t_wall2: WALL('t_wall2', { def: 500 }) },
    setup(b) { b.enemyOverrides = W.act1autochess_h07_02.overrides; } });
  h.step();
  const e = put(h, 'enemy_9017_achunt', [3, 10], { tag: 'boss' });
  assert.ok(e.s.flags.unblockable);
  assert.equal(e.s.aspd, 20, 'data ASPD 0 → floor 20');
  const step = tb('enemy_9017_achunt', '2.attack_speed'), bat = E.enemy_9017_achunt.stats.bat;
  const at = [], swings = [];
  const ev = h.b._ev.bind(h.b);
  h.b._ev = (x) => { if (x[0] === 'swing' && x[1] === e.id) swings.push(h.b.time); return ev(x); };
  for (let n = 1; n <= 3; n++) { h.runUntil(() => e.stats.attacks >= n, 120); at.push(h.b.time); }
  assert.equal(h.unit('t_wall').stats.taken, 0);
  assert.ok(h.unit('t_wall2').stats.taken > 0);
  // official BrownbTalent_1: every attack adds a stack, a new target first clears them — 3 attacks = 3 stacks
  assert.equal(e.s.aspd, 3 * step);
  // the stack lands as the attack strikes, t into the swing; the client keeps the running cooldown's progress ratio:
  // swing to swing = t + (1 − t/T_old)·T_new (the floor 20 → 1 stack → 2 stacks)
  const T = (aspd) => bat * 100 / aspd;
  for (const [k, from, to] of [[0, 20, step], [1, step, 2 * step]]) {
    const t = at[k] - swings[k];
    approx(swings[k + 1] - swings[k], t + (1 - t / T(from)) * T(to), 0.05, `swing ${k + 2}`);
  }
  assert.ok(h.unit('t_wall2').elem[EROSION] > 0);
  // a new target: the group is cleared, then this attack's stack — 1, not the floor
  h.b.kill(h.unit('t_wall2'), null);
  h.runUntil(() => e.stats.attacks >= 4, 120);
  assert.equal(e.s.aspd, step);
  h.runUntil(() => e.stats.attacks >= 9, 120);
  assert.equal(e.s.aspd, tb('enemy_9017_achunt', '2.max_stack_cnt') * step, 'at most max_stack_cnt stacks');
});

test('假想敌：铳 最终之罚: charges at the highest-DEF ground unit, trampling units on the way (ATK×1.2)', () => {
  const h = bossArena({ units: [{ chessId: 't_wall', row: 10, col: 5 }, { chessId: 't_wall2', row: 10, col: 7 }], chess: { t_wall: WALL('t_wall', { def: 300 }) } });
  h.step();
  const e = put(h, 'enemy_9017_achunt', [3, 10], { tag: 'boss' });
  const s = skb('enemy_9017_achunt', '1');
  h.run(s.initCooldown + 0.1);
  assert.ok(h.eventsOf('fx').some((f) => f[1] === 'charge' && f[4].kind === 'finalPenance'));
  h.run(8);
  assert.ok(e.x < 8, `moved toward the target (x ${e.x})`);
  assert.ok(h.unit('t_wall2').stats.taken >= e.s.atk * tb('enemy_9017_achunt', '3.atk_scale') - 1e-6, 'trampled on the way');
});

// client prefab Modes/S1: achunt_s_1[speed] is MOVE_SPEED ADDITION +3.move_speed — before the multipliers, so a slow or
// 停顿 slows the whole charge and a 束缚 holds it (until 2026-10-18 the +2 was added after them and the charge ignored 束缚)
test('假想敌：铳 最终之罚: the +move_speed is added before the multipliers — slows, 停顿 and 束缚 act on the whole charge', () => {
  const gun = 'enemy_9017_achunt', base = E[gun].stats.moveSpeed, add = tb(gun, '3.move_speed');
  const speedOver = (status) => {
    const h = bossArena({ units: [{ chessId: 't_wall', row: 10, col: 5 }], chess: { t_wall: WALL('t_wall', { def: 300 }) } });
    h.step();
    const e = put(h, gun, [3, 10], { tag: 'boss', move: true });
    h.runUntil(() => !!e.findBuff('boss:charge'), 30);
    if (status) h.b.applyStatus(e, status[0], { duration: 30, ...status[1] });
    h.run(0.5);   // its walk steers up to a new speed (walk.js steerStep)
    let walked = 0;   // along its path (it may first step back to its tile's centre)
    for (let i = 0; i < 15; i++) { const x0 = e.x, y0 = e.y; h.run(0.1); walked += Math.hypot(e.x - x0, e.y - y0); }
    return walked / 1.5;
  };
  approx(speedOver(null), (base + add) * MOVE_SCALE, 0.02, 'no status');
  approx(speedOver(['slow', { value: 0.5 }]), (base + add) * 0.5 * MOVE_SCALE, 0.02, 'slow 50 %');
  approx(speedOver(['sluggish', {}]), (base + add) * 0.2 * MOVE_SCALE, 0.02, '停顿');
  assert.ok(speedOver(['bind', {}]) < 1e-9, '束缚 holds it');
});

// SimpleTraceTargetAbility (Modes/S1 TraceEnemy): one target picked at the cast and followed — re-routed every 0.3 s once
// it moved more than √0.1 — and the charge ends within 0.4 of the traced tile's centre (achunt_s_1[reached] → Default)
test('假想敌：铳 最终之罚: traces the picked unit when it moves and ends near its tile; then attacks again', () => {
  const h = bossArena({ units: [{ chessId: 't_wall', row: 10, col: 5 }], chess: { t_wall: WALL('t_wall', { def: 300 }) } });
  h.step();
  const e = put(h, 'enemy_9017_achunt', [3, 10], { tag: 'boss', move: true });
  const w = h.unit('t_wall');
  h.runUntil(() => !!e.findBuff('boss:charge'), 30);
  assert.ok(e.trace && e.trace.r === w.tileR && e.trace.c === w.tileC, 'traces the target tile');
  assert.ok(Math.abs(e.trace.ox) <= 0.4 && Math.abs(e.trace.oy) <= 0.4, 'random offset within ±0.4');
  assert.ok(e.s.flags.disarm && !e.s.flags.noMove, 'no attacks; it walks');
  assert.ok(h.eventsOf('fx').some((f) => f[1] === 'charge' && f[4].form === 'charge'), 'the S1 form (Move → Skill_1)');
  h.run(0.5);
  assert.ok(h.b.relocate(w, w.tileR + 2, w.tileC), 'the target moves');
  h.run(0.35);
  assert.ok(e.trace.r === w.tileR && e.trace.c === w.tileC, 're-routed to its new tile within one search');
  h.runUntil(() => !e.findBuff('boss:charge'), 15);
  assert.ok(!e.findBuff('boss:charge') && !e.trace, 'the charge ended');
  assert.ok(Math.hypot(e.x - w.x, e.y - w.y) <= 0.4 + 0.2, `ended near the tile centre (${e.x}, ${e.y})`);
  assert.ok(h.eventsOf('fx').some((f) => f[1] === 'chargeEnd' && f[4].form === null), 'back to the Default form');
  assert.ok(!e.s.flags.disarm && e.s.moveSpeed === E.enemy_9017_achunt.stats.moveSpeed, 'its own speed and attacks again');
});

// _UpdateTraceTarget → _CleanTraceTarget when the target is gone: only the trace ends — the mode, its speed and the
// disarm stay for the buff's 15 s, the gun walking its route
test('假想敌：铳 最终之罚: a target leaving the field clears the trace, not the charge', () => {
  const h = bossArena({ units: [{ chessId: 't_wall', row: 10, col: 5 }, { chessId: 't_wall2', row: 10, col: 3 }], chess: { t_wall: WALL('t_wall', { def: 300 }) } });
  h.step();
  const e = put(h, 'enemy_9017_achunt', [3, 10], { tag: 'boss', move: true });
  h.runUntil(() => !!e.findBuff('boss:charge'), 30);
  const start = h.b.time;
  h.b.kill(h.unit('t_wall'), null);
  h.run(0.35);
  assert.ok(!e.trace, 'trace cleared');
  assert.ok(e.findBuff('boss:charge') && e.s.flags.disarm, 'still charging');
  h.runUntil(() => !e.findBuff('boss:charge') || !e.alive || !e.deployed, 20);
  if (e.alive && e.deployed) approx(h.b.time - start, tb('enemy_9017_achunt', '3.duration'), 0.05, 'ends with the speed buff');
});

// Skills/1's selector takes flyers (`_targetMotion` 3, at least one): with only a flyer it casts, TraceEnemy (ground only)
// finds no one and the mode switches straight back — no charge, the cooldown spent
test('假想敌：铳 最终之罚: with only a flying unit it casts but does not charge', () => {
  const h = bossArena({ units: [] });
  h.step();
  spawnYanyou(h.b, 'p1', { atk: 0, hp: 50000 });
  const e = put(h, 'enemy_9017_achunt', [3, 10], { tag: 'boss' });
  h.run(skb('enemy_9017_achunt', '1').initCooldown + e.s.interval + 0.2);   // at its first attack slot once ready
  assert.ok(h.eventsOf('fx').some((f) => f[1] === 'enemySkill' && f[4].id === e.id), 'cast');
  assert.ok(!e.findBuff('boss:charge') && !e.trace, 'no charge');
});

test('假想敌：铳 (h07_02 override) never uses 最终之罚 in the regular boss round', () => {
  const h = bossArena({ units: [{ chessId: 't_wall', row: 10, col: 5 }], setup(b) { b.enemyOverrides = W.act1autochess_h07_02.overrides; } });
  h.step();
  put(h, 'enemy_9017_achunt', [3, 10], { tag: 'boss' });
  h.run(60);
  assert.ok(!h.eventsOf('fx').some((f) => f[1] === 'charge'));
});

// official achunt_passive: ONE pick 0.03 s after the gun appears, marking EVERY unit its BossSelector takes (no
// `_limitTargetNum` → AdvancedSelector.SetData caps at 128; CreateBuffUseAbilitySelector gives the mark to each);
// achunt_summonee is derived from each mark, so the reduction lasts while any unit marked then is on the field
test('隐秘核心 铳 未尽的告解: the reduction comes 0.03 s after it appears, bound to every companion marked then', () => {
  const h = bossArena({ units: [{ chessId: 't_wall', row: 10, col: 7 }] });
  h.step();
  const springs = [put(h, 'enemy_9018_actrpa', [3, 6], { tag: 'part' }), put(h, 'enemy_9020_actrpc', [3, 4], { tag: 'part' })];
  for (const s of springs) s.profile.noAttack = true;
  const g = put(h, 'enemy_9017_achunt_2', [3, 10], { tag: 'boss' });
  const scale = tb('enemy_9017_achunt_2', '4.damage_scale');
  const full = 1000 * (1 - g.s.res / 100);
  approx(h.b.dealDamage(null, g, { amount: 1000, type: 'arts' }), full, 1e-6, 'nothing picked yet');
  h.run(0.05);
  assert.deepEqual(g.mem.confessionMarks.slice().sort(), springs.map((s) => s.id).sort(), 'both springs marked');
  assert.ok(springs.every((s) => s.mem.achuntMarkByBoss));
  approx(h.b.dealDamage(null, g, { amount: 1000, type: 'arts' }), full * scale);
  approx(h.b.dealDamage(null, g, { amount: 1000, type: 'true' }), 1000, 1e-6, 'true damage is not reduced');
  // Leaving the field without killing the shared boss pool isolates the companion condition.
  springs[0].alive = false; springs[0].deployed = false;
  approx(h.b.dealDamage(null, g, { amount: 1000, type: 'arts' }), full * scale, 1e-6, 'the other marked spring keeps it');
  const late = put(h, 'enemy_9019_actrpb', [3, 8], { tag: 'part' });
  springs[1].alive = false; springs[1].deployed = false;
  assert.ok(late.alive && !late.mem.achuntMarkByBoss, 'a spring that came after the pick holds no mark');
  approx(h.b.dealDamage(null, g, { amount: 1000, type: 'arts' }), full, 1e-6, 'the last marked unit gone: no reduction');
  h.run(1);
  approx(h.b.dealDamage(null, g, { amount: 1000, type: 'arts' }), full, 1e-6, 'no second pick');
  checkInvariants(h.b); assert.deepEqual(h.b.errors, []);
});

test('隐秘核心 铳 未尽的告解: alone at 0.03 s it never gets the reduction; a second gun marks the first', () => {
  const h = bossArena({ units: [{ chessId: 't_wall', row: 10, col: 7 }] });
  h.step();
  const g = put(h, 'enemy_9017_achunt_2', [3, 10], { tag: 'boss' });
  const full = 1000 * (1 - g.s.res / 100);
  h.run(0.05);
  assert.deepEqual(g.mem.confessionMarks, []);
  const g2 = put(h, 'enemy_9017_achunt_2', [3, 4], { tag: 'boss' });
  h.run(0.05);
  approx(h.b.dealDamage(null, g, { amount: 1000, type: 'arts' }), full, 1e-6, 'the first gun marked nobody');
  assert.deepEqual(g2.mem.confessionMarks, [g.id], 'the later gun marked the first');
  approx(h.b.dealDamage(null, g2, { amount: 1000, type: 'arts' }), full * tb('enemy_9017_achunt_2', '4.damage_scale'));
  checkInvariants(h.b); assert.deepEqual(h.b.errors, []);
});

test('假想敌：铳 (隐秘核心): damage ×0.2 while springs live; 盲信之誓 lines hurt operators on them; 末日布道 dash', () => {
  const h = bossArena({ units: [{ chessId: 't_wall', row: 10, col: 7 }], setup(b) { b.enemyOverrides = W.act1autochess_h08_02.overrides; } });
  h.step();
  const g = put(h, 'enemy_9017_achunt_2', [3, 10], { tag: 'boss' });
  const sp = put(h, 'enemy_9020_actrpc', [3, 4], { tag: 'part' });
  h.run(0.5);
  const before = h.b.sharedBoss.hp;
  const dealt = h.b.dealDamage(null, g, { amount: 1000, type: 'arts' });
  approx(before - h.b.sharedBoss.hp, 1000 * (1 - g.s.res / 100) * tb('enemy_9017_achunt_2', '4.damage_scale'));
  approx(dealt, before - h.b.sharedBoss.hp);
  const w = h.unit('t_wall');
  const t0 = w.stats.taken;
  h.run(2);
  assert.ok(w.stats.taken - t0 >= skb('enemy_9017_achunt_2', '3').bb.value, 'standing on the link');
  const s2 = W.act1autochess_h08_02.overrides.enemy_9017_achunt_2.skills.find((s) => s.prefabKey === '2');
  h.run(s2.initCooldown - h.b.time + 0.2);
  assert.ok(sp.s.flags.invulnerable && sp.mem.ab.dash);
  assert.ok(sp.s.flags.disarm, '追逐模式: 不进行普通攻击');
});

// official Skills/2/Selector (AdvancedSelectorWithEnemyOptions over a GlobalRange, SelectorTrigger `_minTargetNum` 1): its own
// side, data key not enemy_9017_achunt (the prefabKey — no 铳), holding `achunt_mark_by_boss` (【未尽的告解】's marks); its
// `_activeBuffs` achunt_dog_move go on each cast target (AbilityStandard.OnCastOnTarget), the selector uncapped
test('假想敌：铳 (隐秘核心) 末日布道 is cast only while a “碎铳之簧” its 未尽的告解 marked lives, and only marked springs chase', () => {
  const h = bossArena({ units: [{ chessId: 't_wall', row: 10, col: 7 }], setup(b) { b.enemyOverrides = W.act1autochess_h08_02.overrides; } });
  h.step();
  const g = put(h, 'enemy_9017_achunt_2', [3, 10], { tag: 'boss' });
  const marked = put(h, 'enemy_9020_actrpc', [3, 4], { tag: 'part' });
  h.run(0.5);
  assert.deepEqual(g.mem.confessionMarks, [marked.id], 'the only spring is marked');
  const other = put(h, 'enemy_9019_actrpb', [5, 4], { tag: 'part' });
  const s2 = W.act1autochess_h08_02.overrides.enemy_9017_achunt_2.skills.find((s) => s.prefabKey === '2');
  const casts = () => h.eventsOf('fx').filter((f) => f[1] === 'enemySkill' && f[4].id === g.id && f[4].ability === '2').length;
  h.run(s2.initCooldown - h.b.time + 0.2);
  assert.equal(casts(), 1, 'cast while the marked spring lives');
  assert.ok(marked.mem.ab.dash && marked.findBuff('boss:dash'), 'the marked spring chases');
  assert.ok(!other.mem.ab.dash && !other.findBuff('boss:dash'), 'a spring that came after the pick is no cast target');
  h.b.kill(marked, null);
  h.run(s2.cooldown + 10);
  assert.ok(other.alive && !other.mem.ab.dash, 'no cast: the living spring holds no mark');
  assert.equal(casts(), 1);
});

/** Record every damage instance `src` deals, element ones included (a spy on b.dealDamage): { t, to, type, amount, atk, tags }. */
const hitsBy = (h, src) => {
  const out = [], deal = h.b.dealDamage;
  h.b.dealDamage = function (s, t, d) {
    if (s === src && t && t.alive) out.push({ t: h.b.time, to: t, type: d.type, amount: d.amount, atk: !!d.isAttack, tags: d.tags || [] });
    return deal.call(this, s, t, d);
  };
  return out;
};

test('“碎铳之簧” (all three): never blockable, shield up or down (BLOCK_FREE passive); every attack aims at the highest-DEF unit in range', () => {
  // official prefab: CommonAbilities/Ability0 `actrp*_passive` abnormalFlags [3] BLOCK_FREE; Attack/Selector `_postFilter` 8 DEF_DES
  const h = bossArena({
    units: [{ chessId: 't_hi', row: 10, col: 9 }, { chessId: 't_wall', row: 10, col: 11 }],
    chess: { t_hi: WALL('t_hi', { def: 300 }) }, kits: { t_hi: NOATK },
  });
  h.step();
  const hi = h.unit('t_hi'), w = h.unit('t_wall');
  for (const key of ['enemy_9018_actrpa', 'enemy_9019_actrpb', 'enemy_9020_actrpc']) {
    const sp = put(h, key, [3, 10], { tag: 'part' });
    assert.ok(sp.s.flags.unblockable, `${key}: shielded`);
    if (key === 'enemy_9018_actrpa') h.b.dealDamage(null, sp, { amount: 1e6, type: 'arts' });
    else if (key === 'enemy_9019_actrpb') h.b.dealDamage(null, sp, { type: 'element', element: 'burn', amount: 1e6 });
    else for (let i = 0; i < tb(key, '1.block_damage_max_times'); i++) h.b.dealDamage(null, sp, { amount: 1, type: 'true' });
    assert.ok(!sp.findBuff('boss:springShield'), `${key}: shield down`);
    assert.ok(sp.s.flags.unblockable, `${key}: still unblockable`);
    h.b.kill(sp, null);
  }
  const sp = put(h, 'enemy_9018_actrpa', [3, 10], { tag: 'part' });
  const hits = hitsBy(h, sp);
  h.runUntil(() => sp.stats.attacks >= 2, 30);
  h.run(0.5);
  const normal = hits.filter((x) => x.atk);
  assert.equal(normal.length, 2);
  assert.ok(normal.every((x) => x.to === hi), 'DEF 300 before the later-deployed DEF 0 unit');
  assert.equal(w.stats.taken, 0);
});

test('“碎铳之簧” 法术护盾 (9018): barrier absorbs arts, a 普通伤害 physical hit (attack or skill) ×0.1 with a counter, other physical damage in full; damage passes to 铳', () => {
  const h = bossArena({ units: [{ chessId: 't_gun', row: 12, col: 3 }] });
  h.step();
  put(h, 'enemy_9017_achunt_2', [3, 18], { tag: 'boss' }).profile.noAttack = true;
  const sp = put(h, 'enemy_9018_actrpa', [3, 10], { tag: 'part' });
  sp.profile.noAttack = true;
  const g = h.unit('t_gun');
  h.b.dealDamage(g, sp, { amount: 1000, type: 'arts' });
  assert.equal(sp.hp, sp.s.maxHp, 'absorbed by the barrier');
  const pool0 = h.b.sharedBoss.hp;
  const dealt = h.b.dealDamage(g, sp, { amount: 10000, type: 'phys', isAttack: true });
  approx(dealt, (10000 - sp.s.def) * tb('enemy_9018_actrpa', '1.damage_scale'));
  approx(pool0 - h.b.sharedBoss.hp, dealt * PART_TRANSFER);
  assert.ok(g.stats.taken > 0 && g.elem[EROSION] > 0, 'counter');
  // actrpa_t_1 filters SourceAttackType NORMAL (the bonds' 普通伤害, damage.js isNormalDamage): a skill hit is reduced
  // and countered too; a splash, an addition or a status tick is neither
  const taken1 = g.stats.taken;
  const skillHit = h.b.dealDamage(g, sp, { amount: 10000, type: 'phys', isSkill: true, tags: ['skill'] });
  approx(skillHit, (10000 - sp.s.def) * tb('enemy_9018_actrpa', '1.damage_scale'));
  assert.ok(g.stats.taken > taken1, 'a skill hit is countered');
  const taken0 = g.stats.taken;
  for (const d of [{ isAttack: true, isSplash: true }, { tags: ['addition'] }, { tags: ['dot'] }]) {
    const hp0 = sp.hp;
    const full = h.b.dealDamage(g, sp, { amount: 10000, type: 'phys', ...d });
    approx(full, 10000 - sp.s.def);
    approx(hp0 - sp.hp, full);
  }
  assert.equal(g.stats.taken, taken0, 'no counter');
});

test('“碎铳之簧” 法术护盾 (9018): the counter can be dodged, and a dodged counter brings no erosion (actrpa_t_1: one action list)', () => {
  const h = bossArena({ units: [{ chessId: 't_gun', row: 12, col: 3 }] });
  h.step();
  put(h, 'enemy_9017_achunt_2', [3, 18], { tag: 'boss' }).profile.noAttack = true;
  const sp = put(h, 'enemy_9018_actrpa', [3, 10], { tag: 'part' });
  sp.profile.noAttack = true;
  const g = h.unit('t_gun');
  h.b.addBuff(g, { key: 'test:dodge', mods: { dodgePhys: 1 }, persist: true });
  h.b.dealDamage(g, sp, { amount: 10000, type: 'phys', isAttack: true });
  assert.equal(g.stats.taken, 0, 'the physical counter is dodged');
  assert.ok(!(g.elem[EROSION] > 0), 'no erosion after a dodged counter');
  h.b.removeBuff(g, 'test:dodge');
  h.b.dealDamage(g, sp, { amount: 10000, type: 'phys', isAttack: true });
  assert.ok(g.stats.taken > 0 && g.elem[EROSION] > 0, 'a counter that lands brings its erosion');
});

test('“碎铳之簧” 法术护盾 (9018): the counter\'s physical hit is 无来源, its erosion is not (actrpa_t_1: AdvancedApplyDamage _noSource, ApplyElementDamage not)', () => {
  const counter = (dealtMul) => {
    const h = bossArena({ captureNoisy: true, units: [{ chessId: 't_gun', row: 12, col: 3 }] });
    h.step();
    put(h, 'enemy_9017_achunt_2', [3, 18], { tag: 'boss' }).profile.noAttack = true;
    const sp = put(h, 'enemy_9018_actrpa', [3, 10], { tag: 'part' });
    sp.profile.noAttack = true;
    sp.s.dmgDealtMul = dealtMul;
    const g = h.unit('t_gun');
    h.b.dealDamage(g, sp, { amount: 10000, type: 'phys', isAttack: true });
    return { h, sp, g };
  };
  const { h, sp, g } = counter(1);
  const counterHits = h.hooksOf('damaged').filter((c) => c.target === g && c.dmg?.tags?.includes('springCounter'));
  const hit = counterHits.find((c) => c.type === 'phys');
  assert.ok(hit, 'the counter lands');
  assert.ok(hit.source === null, 'hooks keyed on the attacker do not see the leader part');
  assert.ok(hit.credit === sp, 'the kill and the stats still trace back to it');
  assert.ok(g.elem[EROSION] > 0, 'the erosion lands');
  const e = counterHits.find((c) => c.type === 'element');
  assert.ok(e && e.source === sp, 'the erosion keeps its source (_noSource false)');
  approx(counter(3).g.stats.taken, g.stats.taken, 1e-6, 'the source\'s damage-dealt multiplier does not apply');
});

/** How many times “碎铳之簧” `sp` cast its skill 1 (the engine's attack-slot cast: content/enemies.js castSkill). */
const springCasts = (sp) => sp.mem.ab.list.find((a) => a.name === '1')?.casts ?? 0;

test('“碎铳之簧” 元素护盾 (9019): phys/arts ×0.1 until its own element burst; full SP makes the next attack slot cast the bullet (Skill_b) — 4 hits, ATK 100 % phys ×0.8 per bounce + 10 % erosion each, no normal hit; SP restarts with the shield', () => {
  const h = bossArena({ units: [{ chessId: 't_wall', row: 10, col: 9 }, { chessId: 't_wall2', row: 10, col: 8 }] });
  h.step();
  const w = h.unit('t_wall'), w2 = h.unit('t_wall2');
  const sp = put(h, 'enemy_9019_actrpb', [3, 10], { tag: 'part' });
  approx(h.b.dealDamage(null, sp, { amount: 10000, type: 'true' }), 10000);
  approx(h.b.dealDamage(null, sp, { amount: 10000, type: 'phys' }), (10000 - sp.s.def) * tb('enemy_9019_actrpb', '1.damage_scale'));
  const sk = skb('enemy_9019_actrpb', '1');
  const bullets = () => h.eventsOf('fx').filter((f) => f[1] === 'beam' && f[4].kind === 'springBullet').length;
  const hits = hitsBy(h, sp);
  h.runUntil(() => sp.stats.attacks >= sk.spCost, 60);
  h.run(0.5);
  assert.equal(bullets(), 0, 'not before the skill attack');
  assert.equal(hits.filter((x) => x.atk).length, sk.spCost);
  assert.ok(hits.every((x) => x.atk && x.type === 'phys' && x.amount === sp.s.atk));
  hits.length = 0;
  h.runUntil(() => springCasts(sp) >= 1, 30);
  // Skill_b (`_timeMode` 0) is fitted to the attack time: the cast's `len`, its attack event `spell` (castLength, castStrikeAt)
  const t0 = h.b.time, cast = h.eventsOf('fx').filter((f) => f[1] === 'enemySkill' && f[4].id === sp.id).at(-1)?.[4];
  assert.ok(cast && cast.ability === '1' && cast.len > 2 && cast.spell > 0 && cast.spell < cast.len, 'the engine casts Skills/1 (Skill_b)');
  assert.equal(sp.stats.attacks, sk.spCost, 'in place of the normal attack');
  h.run(cast.spell - 0.05);
  assert.equal(bullets(), 0, 'the bullet leaves at the clip\'s attack event');
  h.run(1.5);   // the bullet flies 15 tiles/s, its bounces 6
  assert.ok(bullets() >= 1);
  assert.equal(hits.filter((x) => x.atk && x.t < t0 + cast.len).length, 0, 'the skill cast has no normal hit');
  const phys = hits.filter((x) => x.type === 'phys'), ero = hits.filter((x) => x.type === 'element');
  assert.equal(phys.length, sk.bb.times);
  phys.forEach((x, k) => approx(x.amount, sp.s.atk * 0.8 ** k, 1e-9, `hit ${k}`));
  assert.equal(ero.length, sk.bb.times);
  assert.ok(ero.every((x) => Math.abs(x.amount - sp.s.atk * sk.bb.ep_damage_ratio) < 1e-9), 'erosion 10 % on every hit, no falloff');
  // it bounces to the other wall (1 tile, within 1.7); the first was hit under 0.7 s ago, so the remaining bounces hit
  // the second again (nobody else)
  const [first, second] = [phys[0].to, phys[1].to];
  assert.ok((first === w || first === w2) && (second === w || second === w2) && first !== second, 'the bullet bounces to the other wall');
  assert.ok(phys.slice(2).every((x) => x.to === second), 'then the same one again');
  approx(phys[1].t - phys[0].t, 1 / 6, 0.05, 'a bounce flies 6 tiles/s (tick-rounded)');
  assert.ok(w.elem[EROSION] > 0 && w2.elem[EROSION] > 0);
  // the shield breaks: no skill while it is down; it comes back with SP 0 — the bullet again only after spCost attacks
  h.b.dealDamage(null, sp, { type: 'element', element: 'burn', amount: 1e6 });
  assert.ok(!sp.findBuff('boss:springShield'), 'shield down');
  approx(h.b.dealDamage(null, sp, { amount: 10000, type: 'phys' }), 10000 - sp.s.def);
  const n0 = bullets();
  h.run(tb('enemy_9019_actrpb', '1.regenerate_duration') + 0.2);
  assert.ok(sp.findBuff('boss:springShield'), 'shield regenerated');
  assert.equal(bullets(), n0, 'no bullet while the shield was down');
  const a0 = sp.stats.attacks;
  h.runUntil(() => sp.stats.attacks >= a0 + sk.spCost, 60);
  h.run(0.5);
  assert.equal(bullets(), n0, 'SP cleared with the shield');
  assert.equal(springCasts(sp), 1);
  h.runUntil(() => springCasts(sp) >= 2, 30);
  h.run(cast.spell + 0.1);
  assert.ok(bullets() > n0);
});

// official: projectile_enemy_actrpb/Selector `_postFilter` ALL (no sort), at most 1 — the first candidate of the range
// query, not the nearest ([ASSUMED] the query's order = the field's ally order)
test('“碎铳之簧” 元素护盾 bullet: a bounce takes the first unit in reach, not the nearest', () => {
  const units = [{ chessId: 't_wall', row: 10, col: 9 }, { chessId: 't_wall2', row: 11, col: 10 }, { chessId: 't_wall3', row: 10, col: 8 }];
  const h = bossArena({ units, chess: { t_wall: WALL('t_wall', { def: 500 }) } });
  h.step();
  const sp = put(h, 'enemy_9019_actrpb', [3, 10], { tag: 'part' });
  const sk = skb('enemy_9019_actrpb', '1');
  const hits = hitsBy(h, sp);
  h.runUntil(() => sp.stats.attacks >= sk.spCost + 1, 60);
  h.run(1.5);
  const phys = hits.filter((x) => x.tags.includes('springBullet'));
  assert.ok(phys[0].to === h.unit('t_wall'), 'the highest DEF first');
  assert.ok(phys[1].to === h.unit('t_wall2'), 't_wall2 (1.41 away, listed first), not t_wall3 (1 away)');
});

test('“碎铳之簧” 频次护盾 (9020): negates 5 hits, back 25 s after breaking; full SP makes the next attack slot cast ten shots at Skill_c\'s ten OnAttack frames (`_waitAttackEventForAllAttacks`, × the cast\'s scale — not `_triggerDelta` 0.1; ATK × atk_scale each), no normal hit', () => {
  const h = bossArena({ units: [{ chessId: 't_wall', row: 10, col: 9 }] });
  h.step();
  const sp = put(h, 'enemy_9020_actrpc', [3, 10], { tag: 'part' });
  sp.profile.noAttack = true;
  for (let i = 0; i < tb('enemy_9020_actrpc', '1.block_damage_max_times'); i++) h.b.dealDamage(null, sp, { amount: 5000, type: 'true' });
  assert.equal(sp.hp, sp.s.maxHp);
  assert.ok(!sp.findBuff('boss:springShield'));
  assert.ok(sp.hp - h.b.dealDamage(null, sp, { amount: 5000, type: 'true' }) < sp.s.maxHp);
  h.run(tb('enemy_9020_actrpc', '1.regenerate_duration') + 0.2);
  assert.ok(sp.findBuff('boss:springShield'), 'shield regenerated');
  sp.profile.noAttack = false;
  const w = h.unit('t_wall');
  const sk = skb('enemy_9020_actrpc', '1');
  const hits = hitsBy(h, sp);
  h.runUntil(() => springCasts(sp) >= 1, 60);
  const t0 = h.b.time, cast = h.eventsOf('fx').filter((f) => f[1] === 'enemySkill' && f[4].id === sp.id).at(-1)?.[4];
  // Skills/1's MultiRangedAttack waits for the clip's next OnAttack for every shot after the first (docs/rules/sim.md
  // 「적 스킬 = 일반 공격 차례」 다중 타격): Skill_c's frames 0.5 s apart × the scale it plays at (its `_timeMode` 0: the attack time)
  const rec = sp.mem.ab.sk['1'].cast, ev = /** @type {number[]} */ (rec.hits), scale = cast.len / rec.dur;
  assert.equal(ev.length, 10, 'Skill_c has ten OnAttack frames');
  assert.ok(cast && cast.ability === '1' && cast.len > cast.spell + (ev[9] - ev[0]) * scale, 'Skills/1 (Skill_c fitted to the attack time) outlasts its ten shots');
  h.run(cast.spell + (ev[9] - ev[0]) * scale + 0.3);   // the first shot at the clip's attack event; 1 tile at 10 tiles/s (projectile_enemy_actrpc)
  assert.equal(hits.filter((x) => x.atk).length, sk.spCost, 'the skill cast has no normal hit');
  assert.ok(hits.filter((x) => x.tags.includes('springCombo')).every((x) => x.t > t0 + cast.spell - 1e-6), 'no shot before the attack event');
  const combo = hits.filter((x) => x.tags.includes('springCombo'));
  assert.equal(combo.length, 10);
  for (let k = 1; k < 10; k++) approx(combo[k].t - combo[k - 1].t, (ev[k] - ev[k - 1]) * scale, 0.04);
  assert.ok(combo.every((x) => x.type === 'phys' && Math.abs(x.amount - sp.s.atk * sk.bb.atk_scale) < 1e-9));
  assert.equal(h.eventsOf('fx').filter((f) => f[1] === 'beam' && f[4].kind === 'springCombo').length, 10);
  approx(w.stats.taken, sk.spCost * sp.s.atk + 10 * sp.s.atk * sk.bb.atk_scale);
});

// official actrpc_t_1: BlockDamage with `_filterDamageType` false — its PHYSICAL_AND_MAGICAL mask is never read
test('“碎铳之簧” 频次护盾 (9020): every damage type is negated and counts — 元素伤害 and true damage too; nothing passes to 铳', () => {
  const h = bossArena({ units: [{ chessId: 't_wall', row: 10, col: 9 }] });
  h.step();
  const g = put(h, 'enemy_9017_achunt_2', [3, 12], { tag: 'boss' });
  const sp = put(h, 'enemy_9020_actrpc', [3, 10], { tag: 'part' });
  sp.profile.noAttack = true; g.profile.noAttack = true;
  const pool0 = h.b.sharedBoss.hp;
  const types = ['elemental', 'true', 'phys', 'arts', 'elemental'];
  assert.equal(types.length, tb('enemy_9020_actrpc', '1.block_damage_max_times'));
  for (const type of types) {
    assert.ok(sp.findBuff('boss:springShield'), `shield up before the ${type} hit`);
    h.b.dealDamage(null, sp, { amount: 5000, type });
  }
  assert.equal(sp.hp, sp.s.maxHp);
  assert.equal(h.b.sharedBoss.hp, pool0, 'nothing passed to 铳');
  assert.ok(!sp.findBuff('boss:springShield'), 'five hits broke it');
  assert.ok(h.b.dealDamage(null, sp, { amount: 5000, type: 'elemental' }) > 0, 'down: 元素伤害 lands');
  assert.ok(h.b.sharedBoss.hp < pool0, '… and passes to 铳');
  checkInvariants(h.b); assert.deepEqual(h.b.errors, []);
});

// official: Skills/1 `_selectTargetSource` INPUT_TARGET, `_selectTargetTiming` AT_BEGINING — the first shot's target for
// all ten; once it is dead the shots left are lost (no re-pick)
test('“碎铳之簧” 频次护盾 十连击: the shots stay on the first target; once it dies the rest are lost', () => {
  const h = bossArena({ units: [{ chessId: 't_wall', row: 10, col: 9 }, { chessId: 't_wall2', row: 10, col: 11 }], chess: { t_wall: WALL('t_wall', { def: 500 }) } });
  h.step();
  const sp = put(h, 'enemy_9020_actrpc', [3, 10], { tag: 'part' });
  const hits = hitsBy(h, sp);
  h.runUntil(() => springCasts(sp) >= 1, 60);
  h.runUntil(() => hits.filter((x) => x.tags.includes('springCombo')).length >= 3, 3);
  h.b.kill(h.unit('t_wall'), null);
  h.run(1.5);
  const combo = hits.filter((x) => x.tags.includes('springCombo'));
  assert.equal(combo.length, 3, 'three landed before it died, the rest lost');
  assert.ok(combo.every((x) => x.to === h.unit('t_wall')));
});

test('“碎铳之簧”: damage taken costs 假想敌：铳 as much (等量, 无来源) and nobody else', () => {
  // PRTS 碎铳之簧 "受到伤害时令全场范围内仇恨值最高的1名假想敌：铳受到等量的无来源生命流失"; official `actrp*_passive` → the
  // BossSelector's one gun only (until 2026-10-15 the other springs took a split too; DESIGN §20.10; v2.5: half)
  assert.equal(PART_TRANSFER, 1);
  const h = bossArena({ units: [{ chessId: 't_gun', row: 12, col: 3 }], kits: { t_gun: NOATK } });
  h.step();
  const g = put(h, 'enemy_9017_achunt_2', [3, 18], { tag: 'boss' });
  g.profile.noAttack = true;
  const [a, b, c] = ['enemy_9018_actrpa', 'enemy_9019_actrpb', 'enemy_9020_actrpc'].map((k, i) => put(h, k, [1 + i * 2, 4], { tag: 'part' }));
  for (const x of [a, b, c]) x.profile.noAttack = true;
  h.step();
  const seen = [];
  h.b.on('damaged', (x) => { if (x.target === g) seen.push(x); }, { priority: -1e9 });
  const pool0 = h.b.sharedBoss.hp, b0 = b.hp, c0 = c.hp;
  const dealt = h.b.dealDamage(h.unit('t_gun'), a, { amount: 1e5, type: 'true' });
  assert.ok(dealt > 0);
  approx(pool0 - h.b.sharedBoss.hp, dealt);
  assert.equal(b.hp, b0, 'no share to the other springs');
  assert.equal(c.hp, c0);
  assert.ok(seen.length === 1 && seen[0].source === null && seen[0].credit === h.unit('t_gun'), '无来源, credited to the attacker');
  assert.ok(h.result().perPlayer.p1.bossDamage >= dealt - 1e-6, 'the per-player pool tally');
});

// official: the BossSelector sorts HATRED_DES; an enemy's hatred = taunt × k − its remaining distance to the exit
// (Enemy.get_hatred): with two guns (隐秘核心 pair field) the one nearest its EXIT takes the share, not the nearest one
test('“碎铳之簧”: with two 假想敌：铳 the share goes to the gun nearest its exit, not the one nearest the spring', () => {
  const h = bossArena({ units: [{ chessId: 't_gun', row: 12, col: 3 }], kits: { t_gun: NOATK } });
  h.step();
  const near = put(h, 'enemy_9017_achunt_2', [3, 16], { tag: 'boss' });   // route 0 ends at (2, 2): far from its exit
  const exit = put(h, 'enemy_9017_achunt_2', [3, 4], { tag: 'boss' });    // close to it
  for (const g of [near, exit]) g.profile.noAttack = true;
  const sp = put(h, 'enemy_9018_actrpa', [3, 15], { tag: 'part' });
  sp.profile.noAttack = true;
  h.step();
  assert.ok(h.b.remainingDistance(exit) < h.b.remainingDistance(near));
  const seen = [];
  h.b.on('damaged', (x) => { if (x.target === near || x.target === exit) seen.push(x.target); }, { priority: -1e9 });
  h.b.dealDamage(h.unit('t_gun'), sp, { amount: 1e5, type: 'true' });
  assert.deepEqual(seen, [exit]);
});
const ECHO = 'enemy_9023_acdums';
/** Three walls on one row: t_wall on (row 10, col 6), t_wall2 one tile right, t_wall3 (`far` = col 8 or 9). */
const pipeArena = (tpl, far = 8) => {
  const h = bossArena({ units: [{ chessId: 't_wall', row: 10, col: 6 }, { chessId: 't_wall2', row: 10, col: 7 }, { chessId: 't_wall3', row: 10, col: far }], setup: setTpl(tpl) });
  h.step();
  return h;
};

test('假想敌：管: whole-field normal attack — 3 shots 0.25 s apart, each ATK 100 % arts within 1.8 (no 凋亡); a dark 余音 first (it takes every shot and pulses), else an operator by aggro', () => {
  const h = pipeArena('act1autochess_h07_03');
  const [a, b, c] = ['t_wall', 't_wall2', 't_wall3'].map((id) => h.unit(id));
  const e = put(h, 'enemy_9021_acduml', [3, 12], { tag: 'boss' });
  assert.equal(e.s.interval, E.enemy_9021_acduml.stats.bat * 100 / 20);
  const hits = hitsBy(h, e);
  // no 余音 yet: the operator the aggro order puts first (t_wall3, deployed last) — the first shot at the Attack clip's
  // OnAttack frame (0.833 s, its swing), then 4 tiles at 10 tiles/s
  h.run(1.2);
  assert.equal(hits.length, 0, 'none before the strike (until 2026-12-16 the first shot left as the attack started)');
  h.run(0.8);
  const atC = hits.filter((x) => x.to === c);
  assert.equal(atC.length, 3, 'three shots');
  approx(atC[1].t - atC[0].t, 8 / 30, 1e-6);   // (0.25 s: 8 whole frames, ai.js multiHitTimes)
  approx(atC[2].t - atC[1].t, 8 / 30, 1e-6);
  assert.ok(hits.every((x) => x.type === 'arts' && x.amount === e.s.atk), 'ATK 100 % arts, no element');
  assert.equal(hits.filter((x) => x.to === b).length, 3, 't_wall2, 1 tile away, is in the 1.8 burst');
  assert.equal(hits.filter((x) => x.to === a).length, 0, 't_wall, 2 tiles away, is not');
  assert.equal(h.eventsOf('fx').filter((f) => f[1] === 'explode' && f[4].kind === 'acdumlHit').length, 3);
  // a dark 余音 on t_wall: the next attack goes to it; it loses one hit and pulses per shot
  const echo = put(h, ECHO, [3, 6], { tag: 'part', mods: { hpMul: 3 } });
  assert.equal(echo.mem.ab.form, 'dark');
  const hp0 = echo.hp, n0 = hits.length;
  const pulses = () => h.eventsOf('fx').filter((f) => f[1] === 'explode' && f[4].kind === 'echoPulse').length;
  const p0 = pulses();
  h.run(e.s.interval + 0.1);
  const later = hits.slice(n0);
  assert.equal(later.filter((x) => x.to === echo).length, 3, 'the 余音 takes each shot');
  assert.equal(hp0 - echo.hp, 3, 'one hit each');
  assert.equal(echo.mem.ab.sp, 3, '合奏 SP +1 per shot');
  assert.equal(pulses() - p0, 3, 'and pulses per shot');
  assert.equal(later.filter((x) => x.to === a).length, 3, 't_wall, under the 余音, in the burst');
  assert.equal(later.filter((x) => x.to === c).length, 0, 't_wall3, 2 tiles from the 余音, not');
  assert.equal(a.elem.apoptosis > 0, true, 'the pulse\'s 凋亡 (not the 管\'s)');
});

test('假想敌：管 【裂管之奏】 at 50 s (official SP): 3 shots on every dark 余音 — ATK 100 % arts within 1.8, then on every unit hit (余音 included) 凋亡 25 % to each operator within 0.8 of it and 25 % on itself', () => {
  const h = pipeArena('act1autochess_h07_03', 9);
  const [a, b, c] = ['t_wall', 't_wall2', 't_wall3'].map((id) => h.unit(id));
  const e = put(h, 'enemy_9021_acduml', [3, 12], { tag: 'boss' });
  const hits = hitsBy(h, e);
  h.run(41);
  for (const o of alive(h, ECHO)) h.b.kill(o, null);                         // the 40 s summon walks the field
  // on t_wall; placed late: the 管's own volleys (3 hits each) would turn an earlier one gold before 50 s (10 hits)
  const echo = put(h, ECHO, [3, 6], { tag: 'part', mods: { hpMul: 3 } });
  const at = firstCast('enemy_9021_acduml', '1');
  assert.equal(at, 50);
  // ready at 50 s, cast in place of the normal attack whose turn comes next (docs/rules/sim.md 「적 스킬 = 일반 공격 차례」)
  h.run(at - h.b.time - 0.1);
  h.runUntil(() => h.eventsOf('fx').some((f) => f[1] === 'enemySkill' && f[4].id === e.id), e.s.interval + 0.5);
  assert.ok(h.b.time >= at && h.b.time <= at + e.s.interval + 1e-6, `cast at ${h.b.time}`);
  const n0 = hits.length;
  h.run(strikeOf(e, '1') + 1.5);   // the first shot at Skill's frame; 6 tiles at 10 tiles/s, last shot 0.5 s later
  assert.equal(h.eventsOf('fx').filter((f) => f[1] === 'explode' && f[4].kind === 'pipeStrike').length, 3);
  const cast = hits.slice(n0), ep = skb('enemy_9021_acduml', '1').bb.ep_damage_ratio;
  const of = (u, type) => cast.filter((x) => x.to === u && x.type === type);
  for (const u of [a, b]) assert.equal(of(u, 'arts').length, 3, `${u.chessId} in the 1.8 burst`);
  assert.equal(of(echo, 'arts').length, 3, 'the 余音 takes each shot');
  assert.equal(of(c, 'arts').length + of(c, 'element').length, 0, 't_wall3, 3 tiles away: nothing');
  // per shot: t_wall = around the 余音 + around itself + its own; t_wall2 (1 tile away, beyond 0.8) = around itself + its own
  assert.equal(of(a, 'element').length, 9);
  assert.equal(of(b, 'element').length, 6);
  assert.ok(cast.filter((x) => x.type === 'element').every((x) => x.amount === e.s.atk * ep));
  assert.equal(of(echo, 'element').length, 3, 'the 余音 takes the 凋亡 on itself too (ApplyElementDamage checks no side)');
});

test('假想敌：管: below 50 % HP 10 % physical and arts evade (acduml_t_1), gone again above', () => {
  const h = pipeArena('act1autochess_h07_03');
  const e = put(h, 'enemy_9021_acduml', [3, 12], { tag: 'boss' });
  const prob = tb('enemy_9021_acduml', '1.prob'), pool0 = h.b.sharedBoss;
  h.step();
  assert.equal(e.s.dodgePhys, 0);
  pool0.hp = pool0.maxHp * 0.49; h.b._syncBossHp(e); h.step();
  approx(e.s.dodgePhys, prob);
  approx(e.s.dodgeArts, prob);
  pool0.hp = pool0.maxHp * 0.6; h.b._syncBossHp(e); h.step();
  assert.equal(e.s.dodgeArts, 0);
});

test('假想敌：弦: whole-field normal attack — 1 shot, ATK 100 % arts within 1.6; a gold 余音 first (it takes the shot), else an operator', () => {
  const names = (h, hits, echo = null) => hits.map((x) => (x.to === echo ? 'echo' : ['t_wall', 't_wall2', 't_wall3'].find((id) => h.unit(id) === x.to))).sort();
  // no 余音: the operator the aggro order puts first (t_wall3, deployed last)
  const h = pipeArena('act1autochess_h08_03');
  const str = put(h, 'enemy_9022_acdumm', [3, 12], { tag: 'part' });
  const hits = hitsBy(h, str);
  h.run(1);
  assert.deepEqual(names(h, hits), ['t_wall2', 't_wall3'], 'one shot at t_wall3, 1.6 reaches t_wall2 only');
  assert.ok(hits.every((x) => x.type === 'arts' && x.amount === str.s.atk));
  // a gold 余音 on t_wall
  const h2 = pipeArena('act1autochess_h08_03');
  const str2 = put(h2, 'enemy_9022_acdumm', [3, 12], { tag: 'part' });
  const echo = put(h2, ECHO, [3, 6], { tag: 'part', mods: { hpMul: 3 } });
  bossesMod.setEchoForm(h2.b, echo, 'gold');
  const hits2 = hitsBy(h2, str2), hp0 = echo.hp;
  h2.run(1);
  assert.deepEqual(names(h2, hits2, echo), ['echo', 't_wall', 't_wall2'], 'the 余音, t_wall under it, t_wall2 1 tile away');
  assert.equal(hp0 - echo.hp, 1);
});

test('假想敌：管 (隐秘核心) + 假想敌：弦: 弦 is invulnerable, 断弦之奏 flips gold 余音 dark; 弦 leaves when 管 falls', () => {
  const h = bossArena({ units: [{ chessId: 't_wall', row: 10, col: 6 }], setup: setTpl('act1autochess_h08_03') });
  h.step();
  const pipe = put(h, 'enemy_9021_acduml_2', [3, 10], { tag: 'boss' });
  const str = put(h, 'enemy_9022_acdumm', [3, 11], { tag: 'part' });
  assert.ok(str.s.flags.invulnerable);
  const echo = put(h, 'enemy_9023_acdums', [3, 6], { tag: 'part' });
  bossesMod.setEchoForm(h.b, echo, 'gold');
  // the shot leaves at Skill's frame and flies 5 tiles at 10 tiles/s (projectile_enemy_acdumm)
  h.run(firstCast('enemy_9022_acdumm', '1') + strikeOf(str, '1') + 0.7);
  assert.equal(echo.mem.ab.form, 'dark');
  assert.ok(h.unit('t_wall').stats.taken > 0);
  h.b.kill(pipe, null);
  assert.ok(!str.alive);
});

test('“余音”: 10-hit unit held only by block ≥2; pulses when hit; forms swap after 10 strikes; dark form ATK +50 % and move +20 %', () => {
  const h = bossArena({ units: [{ chessId: 't_wall', row: 10, col: 6 }, { chessId: 't_blade', row: 11, col: 6 }], kits: { t_blade: NOATK } });
  h.step();
  const e = put(h, 'enemy_9023_acdums', [3, 6], { tag: 'part', move: true });
  assert.equal(e.s.maxHp, E.enemy_9023_acdums.stats.maxHp);
  assert.equal(e.blockWeight, 2);
  assert.equal(e.mem.ab.form, 'dark');
  approx(e.s.atk, E.enemy_9023_acdums.stats.atk * (1 + tb('enemy_9023_acdums', '2.atk')));
  // official prefab Modes/Depression Talents/2: MOVE_SPEED MULTIPLIER +`2.move_speed` (0.2) — faster, not slower
  approx(e.s.moveSpeed, E.enemy_9023_acdums.stats.moveSpeed * (1 + tb('enemy_9023_acdums', '2.move_speed')));
  h.b.dealDamage(h.unit('t_blade'), e, { amount: 1e6, type: 'phys' });
  assert.equal(e.hp, e.s.maxHp - 1, 'one hit = 1');
  assert.ok(h.unit('t_wall').stats.taken > 0, 'pulse when hit');
  for (let i = 1; i < tb('enemy_9023_acdums', '2.hit_times_to_switch'); i++) bossesMod.echoHit(h.b, e);
  assert.equal(e.mem.ab.form, 'gold');
  assert.equal(e.s.aspd, 100 + tb('enemy_9023_acdums', '1.attack_speed'));
  approx(e.s.moveSpeed, E.enemy_9023_acdums.stats.moveSpeed, 1e-9, 'gold: data move speed');
  for (let i = 0; i < E.enemy_9023_acdums.stats.maxHp - 1; i++) h.b.dealDamage(h.unit('t_blade'), e, { amount: 1, type: 'phys' });
  assert.ok(!e.alive, 'the 10th hit knocks it out');
});

test('“余音” 【合奏】: SP +1 per damage instance taken (max 12); one full echo makes EVERY echo play its form\'s ensemble at once (checked every 1 s), all SP cleared; no timer', () => {
  const K = 'enemy_9023_acdums', max = E[K].sp.maxSp;
  assert.equal(E[K].sp.type, 'INCREASE_WHEN_TAKEN_DAMAGE');
  const h = bossArena({ units: [{ chessId: 't_wall', row: 10, col: 6 }, { chessId: 't_wall2', row: 10, col: 9 }, { chessId: 't_blade', row: 11, col: 6 }], kits: { t_blade: NOATK } });
  h.step();
  const a = put(h, K, [3, 6], { tag: 'part', mods: { hpMul: 2 } });    // on t_wall; 20 hits: enough to fill 12 SP
  const g = put(h, K, [3, 9], { tag: 'part' });                         // on t_wall2
  bossesMod.setEchoForm(h.b, g, 'gold');
  const casts = () => h.eventsOf('fx').filter((f) => f[1] === 'enemySkill' && /PassionSkill|DepassionSkill/.test(f[4].ability)).map((f) => [f[4].id, f[4].ability]);
  h.run(8);
  assert.deepEqual(casts(), [], 'no SP, no ensemble (the data skill `Skill` cd 5 is not used)');
  for (let i = 0; i < max - 1; i++) h.b.dealDamage(h.unit('t_blade'), a, { amount: 1, type: 'phys' });
  assert.equal(a.mem.ab.sp, max - 1);
  assert.equal(g.mem.ab.sp, 0);
  h.run(1.5);
  assert.deepEqual(casts(), [], 'one short of full');
  const formA = a.mem.ab.form;                                           // 10 strikes swapped it to gold
  h.b.dealDamage(h.unit('t_blade'), a, { amount: 1, type: 'phys' });
  assert.equal(a.mem.ab.sp, max);
  const w0 = h.unit('t_wall').stats.taken, w2 = h.unit('t_wall2').stats.taken;
  h.run(1.05);
  const c = casts();
  assert.equal(c.length, 2, 'both echoes play');
  assert.deepEqual(c.find((x) => x[0] === a.id)[1], formA === 'gold' ? 'PassionSkill' : 'DepassionSkill');
  assert.deepEqual(c.find((x) => x[0] === g.id)[1], 'PassionSkill');
  assert.equal(a.mem.ab.sp, 0);
  assert.equal(g.mem.ab.sp, 0);
  assert.ok(h.unit('t_wall').stats.taken > w0 && h.unit('t_wall2').stats.taken > w2, 'each echo\'s ensemble hits around it');
  assert.ok(h.unit('t_wall2').elem.apoptosis > 0);
  h.run(8);
  assert.equal(casts().length, 2, 'SP cleared: no new ensemble without new hits');
});

// official: each echo's acdums_skill_trigger sends acdums_s_1[ability_trigger] to every echo, then clears ITS OWN SP; a
// receiver that cannot act stops the chain (`_checkSrcCastable`) before its ClearEnemySp — no ensemble, SP kept
test('“余音” 【合奏】: an echo that cannot act neither plays nor loses its SP; the full echo that triggers it is cleared even when stunned', () => {
  const K = 'enemy_9023_acdums', max = E[K].sp.maxSp;
  const h = bossArena({ units: [{ chessId: 't_wall', row: 10, col: 6 }, { chessId: 't_wall2', row: 10, col: 9 }, { chessId: 't_blade', row: 11, col: 6 }], kits: { t_blade: NOATK } });
  h.step();
  const a = put(h, K, [3, 6], { tag: 'part', mods: { hpMul: 4 } });
  const g = put(h, K, [3, 9], { tag: 'part', mods: { hpMul: 4 } });
  const casts = () => h.eventsOf('fx').filter((f) => f[1] === 'enemySkill' && /PassionSkill|DepassionSkill/.test(f[4].ability)).map((f) => f[4].id);
  const fill = (u, n) => { for (let i = 0; i < n; i++) h.b.dealDamage(h.unit('t_blade'), u, { amount: 1, type: 'phys' }); };
  fill(g, 5);
  h.b.applyStatus(g, 'stun', { duration: 3, source: null });
  fill(a, max);
  h.run(1.05);
  assert.deepEqual(casts(), [a.id], 'only the echo that can act plays');
  assert.equal(a.mem.ab.sp, 0);
  assert.equal(g.mem.ab.sp, 5, 'the stunned one keeps its SP');
  // the full echo stunned: its own check still runs — the other plays, the stunned trigger's SP is cleared
  fill(g, max - 5);
  h.b.applyStatus(g, 'stun', { duration: 3, source: null });
  assert.equal(g.mem.ab.sp, max);
  h.run(1.05);
  assert.deepEqual(casts(), [a.id, a.id]);
  assert.equal(g.mem.ab.sp, 0, 'the trigger clears its own SP');
});

test('盐风主教昆图斯: 2 highest-DEF targets + neural; 崩坍 / 大潮 / 断裂生殖; growth by lost HP; 物种爆发 LP loss', () => {
  const tpl = W.act1autochess_h07_04;
  const ov = JSON.parse(JSON.stringify(tpl.overrides));
  ov.enemy_1521_dslily.skills.find((s) => s.prefabKey === 'Doom').initCooldown = 1;
  const h = bossArena({ units: [{ chessId: 't_wall', row: 10, col: 9 }, { chessId: 't_wall2', row: 11, col: 9 }, { chessId: 't_wall3', row: 12, col: 4 }],
    chess: { t_wall: WALL('t_wall', { def: 300 }), t_wall2: WALL('t_wall2', { def: 200 }) }, hooks: ['statusApplied', 'lpLoss'],
    setup(b) { b.opts.templateId = 'act1autochess_h07_04'; b.enemyOverrides = ov; } });
  h.step();
  const e = put(h, 'enemy_1521_dslily', [3, 10], { tag: 'boss' });
  h.runUntil(() => e.stats.attacks >= 1, 20);
  h.run(0.5);
  assert.ok(h.unit('t_wall').stats.taken > 0 && h.unit('t_wall2').stats.taken > 0);
  assert.equal(h.unit('t_wall3').stats.taken, 0);
  assert.ok(h.unit('t_wall').elem.neural > 0);
  // each skill at the first attack slot once ready, in place of that attack (onSkillSlot): up to one interval late
  const late = e.s.interval;
  h.run(skb('enemy_1521_dslily', 'Rockfall').initCooldown - h.b.time + late + ROCK);
  assert.ok(h.eventsOf('fx').some((f) => f[1] === 'rockfall'));
  h.run(skb('enemy_1521_dslily', 'Tidewater').initCooldown - h.b.time + late + 0.2);
  assert.ok(h.eventsOf('fx').some((f) => f[1] === 'tide') && h.unit('t_wall3').stats.taken > 0, 'global tide');
  h.run(skb('enemy_1521_dslily', 'SummonTentac').initCooldown - h.b.time + late + 0.2);
  assert.equal(h.b.enemies.filter((q) => q.alive && q.defId === 'trap_039_dstnta').length, 1, '断裂生殖 switches on a 子代');
  const atk0 = e.s.atk;
  h.b.sharedBoss.hp = h.b.sharedBoss.maxHp * 0.6;
  h.run(0.5);
  approx(e.s.atk, atk0 * (1 + tb('enemy_1521_dslily', 'atkup1.atk')));
  h.b.sharedBoss.hp = h.b.sharedBoss.maxHp * 0.3;
  h.run(0.5);
  approx(e.s.atk, atk0 * (1 + tb('enemy_1521_dslily', 'atkup2.atk')));
  h.run(6 + 2 * late);   // 物种爆发 and 大潮 come ready together (initCooldown 1): the drawn one first, the other a slot later
  assert.equal(h.hooksOf('lpLoss')[0].amount, 100);
  assert.equal(h.result().lpLoss ?? h.b.result().lpLoss ?? 100, 100);
});
const ROCK = 1.3;

test('子代 (断裂生殖): template device 3000 HP / ATK 150, 隐匿 12 s, then 摄食 holds the nearest operator within 1: phys + neural + stun every 1 s; withdraws at 35 s', () => {
  // official: token prefab trap_039_dstnta (Default mode INVISIBLE + immune STUNNED / SILENCED / FROZEN, Grow after
  // `grow_duration`, withdraw after `duration`), skill sktok_dstnta (Trigger circle 1.0, DIST_TO_SOURCE_ASC, `_triggerDelta` 1,
  // trap_tentac_s[stun] 1 s, physical ATK × 1 + SANITY `ep_damage_ratio` 1); character_table HP 3000 / ATK 150
  const dev = W.act1autochess_h07_04.devices.find((d) => d.alias === 'trap_039_dstnta#1');
  assert.deepEqual(dev.pos, [5, 9]);
  assert.deepEqual([dev.stats.maxHp, dev.stats.atk, dev.talent['1.grow_duration'], dev.talent['1.duration'], dev.skill.bb.ep_damage_ratio], [3000, 150, 12, 35, 1]);
  // field (y 5, x 8) is next to the device (5, 9); (5, 7) is 2 away; a 0-DEF wall shows the raw ATK
  const h = bossArena({ units: [{ chessId: 't_wall', row: 12, col: 8 }, { chessId: 't_wall2', row: 12, col: 7 }], chess: { t_wall: WALL('t_wall', { def: 0 }) },
    hooks: ['statusApplied'], setup: setTpl('act1autochess_h07_04') });
  h.step();
  const boss = put(h, 'enemy_1521_dslily', [3, 10], { tag: 'boss' });
  const hits = [], deal = h.b.dealDamage;
  h.b.dealDamage = function (s, t, d) {
    if (s && s.defId === 'trap_039_dstnta' && t && t.alive) hits.push({ t: h.b.time, to: t, type: d.type, element: d.element, amount: d.amount });
    return deal.call(this, s, t, d);
  };
  const quintus = boss.mem.ab.list.find((a) => a && a.name === 'SummonTentac');
  quintus.fire(h.b, boss);
  const brood = h.b.enemies.find((q) => q.alive && q.defId === 'trap_039_dstnta');
  const t0 = h.b.time;
  assert.ok(brood && brood.y === 5 && brood.x === 9, 'on device #1');
  assert.deepEqual([brood.s.maxHp, brood.s.atk, brood.tag, brood.counted], [3000, 150, 'part', false]);
  assert.ok(brood.s.flags.stealth && !canTargetEnemy(h.unit('t_wall'), brood, h.unit('t_wall').profile), '幼体 隐匿: no operator target');
  assert.equal(h.b.applyStatus(brood, 'stun', { duration: 3, source: null }), false, '幼体: immune to stun');
  h.run(11.5);
  assert.equal(hits.length, 0, 'the 幼体 does nothing');
  h.run(1);
  assert.ok(!brood.s.flags.stealth && brood.form === 'grown', '12 s: Grow, 隐匿 ends');
  assert.equal(h.b.applyStatus(brood, 'stun', { duration: 0.1, source: null }), false, 'still the 幼体 mode while Start_02 plays');
  assert.ok(canTargetEnemy(h.unit('t_wall'), brood, h.unit('t_wall').profile), '可以受到我方攻击');
  h.run(2.6);
  assert.ok(hits.length >= 2, `摄食 started (${hits.length})`);
  const first = hits[0].t;
  // GrowUp at 13 s, SP full at 14 s, the attack event of Attack_Loop's frame 3, 25 frames of Attack_Begin before it
  assert.ok(Math.abs(first - t0 - (14 + 28 / 30)) < 1e-6, `first bite 28 frames later (${first - t0})`);
  assert.ok(hits.every((x) => x.to === h.unit('t_wall')), 'only the operator within 1');
  approx(hits.find((x) => x.type === 'phys').amount, 150);
  approx(hits.find((x) => x.type === 'element').amount, 150);
  assert.equal(hits.find((x) => x.type === 'element').element, 'neural');
  h.run(4);
  const bites = [...new Set(hits.filter((x) => x.type === 'phys').map((x) => Math.round(x.t * 10) / 10))];
  for (let i = 1; i < bites.length; i++) approx(bites[i] - bites[i - 1], 1, 0.06, 'every 1 s');
  assert.ok(statuses(h, h.unit('t_wall').id, 'stun').length >= bites.length && h.unit('t_wall').s.flags.stun, 'held: stunned');
  assert.equal(brood.form, 'feed');
  h.run(35 - (h.b.time - t0) - 0.2);
  assert.ok(brood.alive);
  h.run(0.4);
  assert.ok(!brood.alive && brood.mem.noLeak, 'withdrawn at 35 s');
  assert.equal(h.b.killedCount ?? 0, 0);
});

test('断裂生殖 walks the branch dslily_dstnta one phase per cast and switches on nothing once it is past the last phase', () => {
  // official: the prefab's MoveNextLevelBranch has `_isLoop` false — Scheduler.BranchRuntime.TryPickNextPhase fails past
  // the last phase. Phases: #1 · #2 · #3 · #4 · #4 #3 · #2 #1 · all four; a 子代 still alive is replaced by a new one
  const h = bossArena({ units: [{ chessId: 't_wall', row: 12, col: 4 }], setup: setTpl('act1autochess_h07_04') });
  h.step();
  const boss = put(h, 'enemy_1521_dslily', [3, 10], { tag: 'boss' });
  const cast = boss.mem.ab.list.find((a) => a && a.name === 'SummonTentac');
  const live = () => h.b.enemies.filter((q) => q.alive && q.defId === 'trap_039_dstnta');
  const clear = () => { for (const q of live()) h.b.kill(q, null); };
  const n = W.act1autochess_h07_04.branches.dslily_dstnta.length;
  assert.equal(n, 7);
  for (let i = 0; i < 4; i++) cast.fire(h.b, boss);
  assert.equal(live().length, 4, 'casts 1–4: one 子代 each');
  const old = live();
  cast.fire(h.b, boss);
  assert.equal(live().length, 4, 'cast 5: #4 #3 replace the live ones');
  assert.equal(old.filter((q) => q.alive).length, 2, 'two old ones gone (#4, #3), two kept (#1, #2)');
  clear();
  cast.fire(h.b, boss);
  assert.equal(live().length, 2, 'cast 6: #2 #1');
  clear();
  cast.fire(h.b, boss);
  assert.equal(live().length, 4, 'cast 7: all four');
  clear();
  cast.fire(h.b, boss);
  cast.fire(h.b, boss);
  assert.equal(live().length, 0, 'casts 8+: the branch is spent');
});

// official: ACTIVATE_PREDEFINED → BattleController._CreatePredefinedCharacter: a NEW token, Tile.ClearCharacterIfExists
// first — a 子代 still on its tile is removed and the new one starts over (12 s 幼体, 35 s life)
test('断裂生殖: switching on a 子代 that is still alive replaces it with a new one (幼体 again, a fresh 35 s)', () => {
  const h = bossArena({ units: [{ chessId: 't_wall', row: 12, col: 4 }], setup: setTpl('act1autochess_h07_04') });
  h.step();
  const boss = put(h, 'enemy_1521_dslily', [3, 10], { tag: 'boss' });
  const cast = boss.mem.ab.list.find((a) => a && a.name === 'SummonTentac');
  for (let i = 0; i < 4; i++) cast.fire(h.b, boss);
  const at = (r, c) => h.b.enemies.find((q) => q.alive && q.defId === 'trap_039_dstnta' && q.y === r && q.x === c);
  const dev4 = W.act1autochess_h07_04.devices.find((d) => d.alias === 'trap_039_dstnta#4').pos;
  h.run(20);
  const first = at(...dev4);
  assert.ok(first && !first.s.flags.stealth, 'grown');
  cast.fire(h.b, boss);                                                    // cast 5: #4 #3
  const second = at(...dev4);
  assert.ok(second && second !== first && !first.alive, 'a new 子代 in its place');
  assert.ok(second.s.flags.stealth && second.form === 'larva', '幼体 again');
  h.run(34.8);
  assert.ok(second.alive, 'its own 35 s');
  h.run(0.4);
  assert.ok(!second.alive);
});

test('子代: the nearest operator first; a held target that dies ends 摄食 (fx enemySkill `hold` … enemySkillEnd); the next pick comes when the SP refills (1 s)', () => {
  // t_wall2 on the device tile itself (distance 0), t_wall next to it (distance 1)
  const h = bossArena({ units: [{ chessId: 't_wall', row: 12, col: 8 }, { chessId: 't_wall2', row: 12, col: 9 }], setup: setTpl('act1autochess_h07_04') });
  h.step();
  const boss = put(h, 'enemy_1521_dslily', [3, 10], { tag: 'boss' });
  boss.mem.ab.list.find((a) => a && a.name === 'SummonTentac').fire(h.b, boss);
  const brood = h.b.enemies.find((q) => q.alive && q.defId === 'trap_039_dstnta');
  h.run(15.5);
  assert.equal(brood.form, 'feed');
  assert.ok(h.unit('t_wall2').s.flags.stun && !h.unit('t_wall').s.flags.stun, 'the nearest one is held');
  // the cast is announced held (the official 摄食 cast / hit effects last to ON_CAST_END) and its end comes with the release
  const skillFx = (k) => h.eventsOf('fx').filter((f) => f[1] === k && f[4].id === brood.id);
  assert.deepEqual(skillFx('enemySkill').map((f) => [f[4].ability, f[4].hold]), [['sktok_dstnta', 1]]);
  assert.equal(skillFx('enemySkillEnd').length, 0, 'still held');
  h.b.kill(h.unit('t_wall2'), null);
  h.run(0.1);
  assert.equal(brood.form, 'fed', 'target gone: hold ends');
  assert.deepEqual(skillFx('enemySkillEnd').map((f) => f[4].ability), ['sktok_dstnta']);
  h.run(0.7);
  assert.equal(brood.form, 'fed', 'SP refills first');
  h.run(0.5);
  assert.equal(brood.form, 'feed', 'next pick 1 s later');
  h.run(1);
  assert.ok(h.unit('t_wall').s.flags.stun);
});

// official: sktok_dstnta ChannelingMeleeAttack `_selectTargetTiming` BEFORE_SPELL_START — every hit picks the nearest
// operator in the circle again
test('子代 摄食: every hit picks the nearest operator in reach again — a nearer one takes over, one that left is replaced; nobody in reach ends it', () => {
  // t_wall next to the device (5, 9); t_wall2 away at (5, 5)
  const h = bossArena({ units: [{ chessId: 't_wall', row: 12, col: 8 }, { chessId: 't_wall2', row: 12, col: 5 }], setup: setTpl('act1autochess_h07_04') });
  h.step();
  const [w, w2] = [h.unit('t_wall'), h.unit('t_wall2')];
  const boss = put(h, 'enemy_1521_dslily', [3, 10], { tag: 'boss' });
  boss.mem.ab.list.find((a) => a && a.name === 'SummonTentac').fire(h.b, boss);
  const brood = h.b.enemies.find((q) => q.alive && q.defId === 'trap_039_dstnta');
  const hits = [], deal = h.b.dealDamage;
  h.b.dealDamage = function (s, t, d) {
    if (s === brood && t && t.alive && d.type === 'phys') hits.push(t);
    return deal.call(this, s, t, d);
  };
  const ends = () => h.eventsOf('fx').filter((f) => f[1] === 'enemySkillEnd' && f[4].id === brood.id).length;
  h.run(15.5);
  assert.deepEqual(hits, [w], 'held: t_wall');
  assert.ok(h.b.relocate(w2, 5, 9), 't_wall2 onto the device tile (distance 0)');
  h.run(1);
  assert.deepEqual(hits, [w, w2], 'the next hit takes the nearer one');
  assert.ok(h.b.relocate(w2, 5, 5), 't_wall2 leaves');
  h.run(1);
  assert.deepEqual(hits, [w, w2, w], 'replaced by the one left in reach');
  assert.equal(ends(), 0, 'one channel throughout');
  assert.equal(brood.form, 'feed');
  assert.ok(h.b.relocate(w, 5, 6), 't_wall leaves too');
  h.run(1);
  assert.equal(hits.length, 3);
  assert.equal(ends(), 1, 'nobody in reach at the hit: 摄食 ends');
  assert.equal(brood.form, 'fed');
});

// official: RuneManager EAttribuesMul (enemy_attribute_mul) is a BasicEnemyRune — DoPreprocessEnemy(EnemyData, Enemy) only;
// 子代 and 黄金回响 are character_table tokens (Trap)
test('the round\'s enemy HP / ATK effects do not reach the tokens 子代 and 黄金回响', () => {
  const enemyScale = { hpMul: 2, atkMul: 1.5, speedMul: 1.15 };
  const h = bossArena({ flags: { enemyScale }, units: [{ chessId: 't_wall', row: 12, col: 8 }], setup: setTpl('act1autochess_h07_04') });
  h.step();
  const boss = put(h, 'enemy_1521_dslily', [3, 10], { tag: 'boss' });
  boss.mem.ab.list.find((a) => a && a.name === 'SummonTentac').fire(h.b, boss);
  const brood = h.b.enemies.find((q) => q.alive && q.defId === 'trap_039_dstnta');
  assert.deepEqual([brood.s.maxHp, brood.s.atk], [3000, 150]);
  const h2 = bossArena({ flags: { enemyScale }, units: [{ chessId: 't_wall', row: 10, col: 9 }] });
  h2.step();
  const e = put(h2, 'enemy_9032_aclionk', [3, 12], { tag: 'boss' });
  e.profile.noAttack = true;
  put(h2, 'enemy_10030_vtwand', [4, 8], { tag: 'part' });
  h2.run(2.5);
  const g = h2.b.enemies.find((q) => q.alive && q.defId === 'trap_185_vtlntw');
  assert.ok(g);
  assert.deepEqual([g.s.maxHp, g.s.atk], [8000, 425]);
});

test('卢西恩: evades 40 % while unblocked, ignores 40 % DEF, neural on hit; blinks past its blocker leaving a 不祥幻影', () => {
  const h = bossArena({ units: [{ chessId: 't_wall', row: 9, col: 6 }], chess: { t_wall: WALL('t_wall', { def: 500 }) }, captureNoisy: true, hooks: ['damaged'] });
  h.step();
  const e = put(h, 'enemy_2016_csphtm', [2, 8], { tag: 'boss', move: true, route: { motion: 'WALK', start: [2, 8], end: [2, 2], checkpoints: [] } });
  h.step(2);
  assert.equal(e.s.dodgePhys, tb('enemy_2016_csphtm', 'evade.prob'));
  h.runUntil(() => e.blockedBy, 20);
  h.step(2);
  assert.equal(e.s.dodgePhys, 0);
  h.runUntil(() => e.stats.attacks >= 1, 10);
  const hit = h.hooksOf('damaged').find((c) => c.source === e && c.dmg.isAttack);
  approx(hit.amount, e.s.atk - 500 * (1 - tb('enemy_2016_csphtm', 'penetrate.def_penetrate')));
  assert.ok(h.unit('t_wall').elem.neural > 0);
  h.run(skb('enemy_2016_csphtm', 'blink').initCooldown + 0.5);
  assert.equal(alive(h, 'enemy_2017_csphts').length, 1);
  assert.ok(e.x < 6 - 0.5, `blinked past (x ${e.x})`);
  assert.ok(h.eventsOf('fx').some((f) => f[1] === 'explode' && f[4].kind === 'crimsonAoe'));
});

test('不祥幻影: same evade / DEF penetration / AoE skill (radius 2) as 卢西恩, no blink', () => {
  const h = arena({ units: [{ chessId: 't_wall', row: 10, col: 6 }, { chessId: 't_wall2', row: 11, col: 6 }] });
  h.step();
  const e = put(h, 'enemy_2017_csphts', [10, 7]);
  h.step(2);
  assert.equal(e.s.dodgePhys, tb('enemy_2017_csphts', 'evade.prob'));
  approx(e.s.defIgnorePct, tb('enemy_2017_csphts', 'penetrate.def_penetrate'));
  h.run(skb('enemy_2017_csphts', 'aoe').initCooldown + strikeOf(e, 'aoe') + 0.1);
  assert.ok(h.unit('t_wall').stats.taken > 0 && h.unit('t_wall2').stats.taken > 0);
  assert.ok(h.unit('t_wall2').elem.neural > 0);
});

test('阿利斯泰尔: 王权号令 strikes a plus shape (ATK×2) and drops equipment; 莫非王土 animates it; ≤50 %: DEF/RES up; 斥退 LP loss', () => {
  const tpl = W.act1autochess_h07_06;
  const ov = JSON.parse(JSON.stringify(tpl.overrides));
  ov.enemy_9032_aclionk.skills.find((s) => s.prefabKey === 'Suicide').initCooldown = 30;
  const h = bossArena({ units: [{ chessId: 't_wall', row: 10, col: 9 }, { chessId: 't_wall2', row: 11, col: 9 }], hooks: ['lpLoss'], setup(b) { b.enemyOverrides = ov; } });
  h.step();
  const e = put(h, 'enemy_9032_aclionk', [3, 11], { tag: 'boss' });
  e.profile.noAttack = true;
  const cost = ov.enemy_9032_aclionk.skills.find((s) => s.prefabKey === 'equip').spCost;
  h.run(cost + 0.1);
  assert.ok(h.eventsOf('fx').some((f) => f[1] === 'telegraph' && f[4].kind === 'royalDecree'));
  approx(h.unit('t_wall').stats.taken + h.unit('t_wall2').stats.taken, 2 * e.s.atk * 2);
  const eq = h.b.units.filter((u) => /enemy_100(28|29|30)/.test(u.defId));
  assert.equal(eq.length, 1);
  // (picked up where it fell — its buffs, boss:equip's untargetable among them, ended as it left:
  // Entity.OnFinish → BuffContainer.Clear, battle/deploy.js _remove)
  assert.ok(!eq[0].alive && !eq[0].buffs.length, 'its buffs end with it');
  h.run(2.2);
  assert.ok(!eq[0].alive, 'animated & consumed');
  h.b.sharedBoss.hp = h.b.sharedBoss.maxHp * 0.4;
  h.step(2);
  assert.equal(e.s.def, Math.round(E.enemy_9032_aclionk.stats.def * (1 + tb('enemy_9032_aclionk', 'advance.def'))));
  h.run(30 - h.b.time + 0.2);
  assert.equal(h.hooksOf('lpLoss')[0].amount, 100);
});

// official client: an enemy's time SP (spData INCREASE_WITH_TIME) grows unless the flag SP_RECOVER_STOPPED is on — a stun
// does not set it (content/bosses.js spGain; docs/rules/ui.md 「전투 화면 UI」 보스 SP 바)
test('阿利斯泰尔 SP: +1/s through a stun (SpController stops only for SP_RECOVER_STOPPED, which a stun does not set)', () => {
  const h = bossArena({ units: [{ chessId: 't_wall', row: 10, col: 9 }] });
  h.step();
  const e = put(h, 'enemy_9032_aclionk', [3, 11], { tag: 'boss' });
  e.profile.noAttack = true;
  const t0 = h.b.time;
  h.run(2);
  h.b.applyStatus(e, 'stun', { duration: 5 });
  h.run(1);
  assert.ok(e.s.flags.stun, 'stunned');
  h.run(5);
  assert.ok(!e.s.flags.stun);
  approx(e.mem.lpSp[0], h.b.time - t0, 0.05, 'SP = the time on the field, the stun included');
  assert.equal(e.mem.lpSp[1], E.enemy_9032_aclionk.sp.maxSp);
});

for (const key of ['enemy_10028_vtswd', 'enemy_10029_vtshld', 'enemy_10030_vtwand']) {
  // enemy_vtmstr_equip_tr (prefab CommonAbilities/Ability0): TARGET_FREE · ALLY_TARGET_FREE · UNMOVABLE_PRIVATE · HEAL_FREE,
  // immune 0 · 11 · 12 · 16 + combo SLEEPING, no INVINCIBLE (docs/rules/sim.md 「阿利斯泰尔 王权号令 장비 줍기」)
  test(`${nm(key)}: dropped equipment is inert (untargetable, never moves, not invulnerable) until animated`, () => {
    const h = bossArena({ units: [{ chessId: 't_gun', row: 12, col: 3 }] });
    h.step();
    const q = put(h, key, [3, 6], { tag: 'part', move: true, route: { motion: 'FLY', start: [3, 6], end: [3, 6], steps: [{ t: 'wait', s: 999 }] } });
    h.run(3);
    assert.ok(q.alive && q.s.flags.untargetable && q.s.flags.noMove && q.s.flags.healFree);
    assert.ok(!q.s.flags.invulnerable, 'no INVINCIBLE in its passive buff');
    assert.equal(q.stats.taken, 0, 'the gun never selects it');
    const gun = h.unit('t_gun');
    for (const st of ['stun', 'disarm', 'silence', 'freeze', 'sleep']) assert.equal(h.b.applyStatus(q, st, { duration: 5, source: gun }), false, `immune to ${st}`);
    // damage that reaches it without a selector hurts it (IsUnhurtableWithModifier: INVINCIBLE or disappeared only)
    h.b.dealDamage(null, q, { amount: 30, type: 'true', canDodge: false, sourceless: true });
    assert.equal(q.hp, q.s.maxHp - 30);
    // enemy_vtmstr_equip_tr's ON_BUFF_START on a tile that is no HIGHLAND: ChangeMotionMode WALK (data `tileLift.low`,
    // battle/spawns.js — docs/rules/render.md 「적 몸의 높이」); the view learns it from the spawn record
    assert.ok(h.b.grid.isLow(3, 6));
    assert.equal(q.motion, 'WALK', 'a piece on a low tile walks');
    assert.ok(!q.isFlying);
    const born = h.eventsOf('spawn').find((f) => f[1].id === q.id);
    assert.ok(born && born[1].motion !== 'FLY', 'its spawn record says it walks');
  });

  test(`${nm(key)}: a piece walking on a ground tile is never blocked — its mode has no \`_combat\` ability (data noCombat)`, () => {
    // Enemy.CheckBlockableWithoutCheckRange asks hasCombat first (docs/rules/sim.md 「누가 막나」 저지 능력이 없는 모드)
    assert.equal(E[key].noCombat, true, 'attack_timing.py combatless → build-data enemyNoCombatOf');
    const h = bossArena({ units: [{ chessId: 't_wall', row: 3, col: 7 }] });
    h.step();
    const q = put(h, key, [3, 6], { tag: 'part', route: { motion: 'FLY', start: [3, 6], end: [3, 6], steps: [{ t: 'wait', s: 999 }] } });
    q.x = 6.45;   // in the wall's ground block circle (0.7071), still on its own tile (no pick-up)
    h.run(1);
    assert.ok(q.alive && q.motion === 'WALK');
    assert.ok(!q.blockedBy && !h.unit('t_wall').blocking.includes(q), 'a ground piece in contact stays unblocked');
  });
}

test('巨大的丑东西 (enemy_1512_mcmstr): blocked in its first mode, not in mode Bird — that mode has no `_combat` ability (data noCombat modes); one blocked as it switches stays blocked', () => {
  // Enemy.CheckBlockableWithoutCheckRange asks hasCombat (the current UnitMode's `_combat`) first, only at a search: Unit.OnSwitchMode
  // releases nobody (docs/rules/sim.md 「누가 막나」 저지 능력이 없는 모드)
  const key = 'enemy_1512_mcmstr';
  assert.deepEqual(E[key].noCombat, { mode0: 'Default', modes: ['Bird'] }, 'attack_timing.py combatless → build-data enemyNoCombatOf');
  const h = bossArena({ units: [{ chessId: 't_wall', row: 3, col: 7 }] });
  h.step();
  const wall = h.unit('t_wall');
  const q = put(h, key, [3, 6], { tag: 'part', route: { motion: 'WALK', start: [3, 6], end: [3, 6], steps: [{ t: 'wait', s: 999 }] } });
  q.profile.noAttack = true;
  q.x = 6.45;
  assert.ok(enemyHasCombat(q));
  h.run(0.5);
  assert.ok(q.blockedBy === wall, 'its first mode has a `_combat` ability: blocked');
  enemyMode(h.b, q, 'Bird');
  assert.ok(!enemyHasCombat(q) && !q.s.flags.unblockable);
  h.run(0.5);
  assert.ok(q.blockedBy === wall, 'blocked before the switch: stays blocked');
  h.b._unblock(q);
  h.run(0.5);
  assert.ok(!q.blockedBy && !wall.blocking.includes(q), 'mode Bird: no blocker takes it again');
  enemyMode(h.b, q, null);
  h.run(0.5);
  assert.ok(q.blockedBy === wall, 'back in its first mode: blocked again');
});

test('守墓石像 (enemy_1172_dugago): its prefab\'s BLOCK_FREE passive of mode Stone (data unblockable) frees it from its blocker as it enters the mode and holds off every blocker there; back in Walk it is blocked again', () => {
  // the flag comes from the prefab (attack_timing.py block_free → build-data enemyUnblockableOf → blocking.js
  // _syncPrefabUnblockable), not from the kit: Enemy.OnTick releases a BLOCK_FREE enemy (docs/rules/sim.md 「누가 막나」)
  const key = 'enemy_1172_dugago';
  assert.deepEqual(E[key].unblockable, { mode0: 'Walk', modes: ['Stone'] }, 'attack_timing.py block_free → build-data enemyUnblockableOf');
  assert.equal(E.enemy_9018_actrpa.unblockable, true, '碎铳之簧: CommonAbilities actrpa_passive');
  const h = bossArena({ units: [{ chessId: 't_wall', row: 3, col: 7 }] });
  h.step();
  const wall = h.unit('t_wall');
  const q = put(h, key, [3, 6], { tag: 'part', route: { motion: 'WALK', start: [3, 6], end: [3, 6], steps: [{ t: 'wait', s: 999 }] } });
  q.profile.noAttack = true;
  q.x = 6.45;
  assert.ok(!prefabUnblockable(q) && !q.s.flags.unblockable);
  h.run(0.5);
  assert.ok(q.blockedBy === wall, 'mode Walk: blocked');
  enemyMode(h.b, q, 'Stone');
  assert.ok(prefabUnblockable(q) && q.findBuff(PREFAB_UNBLOCKABLE) && q.s.flags.unblockable, 'mode Stone: its BLOCK_FREE passive is on');
  h.run(0.5);
  assert.ok(!q.blockedBy && !wall.blocking.includes(q), 'BLOCK_FREE: released by its own tick, and no blocker takes it again');
  enemyMode(h.b, q, null);
  assert.ok(!q.findBuff(PREFAB_UNBLOCKABLE) && !q.s.flags.unblockable, 'back in Walk: the passive is gone with the mode');
  h.run(0.5);
  assert.ok(q.blockedBy === wall, 'mode Walk: blocked again');
});

test('巨大的丑东西 (enemy_1512_mcmstr): knocked out while blocked, its blocker lets go at once (Enemy.DoFakeDeath → ReleaseFromBlocker) and the 大祭司 that stands up is never blocked', () => {
  const h = bossArena({ units: [{ chessId: 't_wall', row: 3, col: 7 }] });
  h.step();
  const wall = h.unit('t_wall');
  const q = put(h, 'enemy_1512_mcmstr', [3, 6], { tag: 'part', route: { motion: 'WALK', start: [3, 6], end: [3, 6], steps: [{ t: 'wait', s: 999 }] } });
  q.profile.noAttack = true;
  q.x = 6.45;
  h.run(0.5);
  assert.ok(q.blockedBy === wall);
  h.b.dealDamage(wall, q, { amount: 1e9, type: 'true', canDodge: false });
  assert.ok(q.alive && !q.blockedBy && !wall.blocking.includes(q), 'released at the knock-out (reborn(), archetypes.js)');
  h.run(tb('enemy_1512_mcmstr', 'reborn.duration') + 1);
  assert.ok(q.alive && q.mode === 'Bird' && !q.blockedBy && !wall.blocking.includes(q), 'mode Bird: not blocked again');
});

test('阿利斯泰尔 防护背心: an animated vest gives a barrier and −80 % physical / arts damage from the guarded side — first its front (its route\'s way, −x here), then the other side with each vest (wherever the vest lay)', () => {
  const h = bossArena({ units: [{ chessId: 't_gun', row: 10, col: 4 }, { chessId: 't_mage', row: 10, col: 16 }], kits: { t_gun: NOATK, t_mage: NOATK } });
  h.step();
  const e = put(h, 'enemy_9032_aclionk', [3, 10], { tag: 'boss' });
  e.profile.noAttack = true;
  assert.ok(e.route.legs.find((l) => l.t === 'move' && l.c !== e.x).c < e.x, 'the arena route leads to −x');
  const vest = put(h, 'enemy_10029_vtshld', [3, 12], { tag: 'part' });   // lying on the right
  h.run(2.2);
  assert.ok(!vest.alive, 'animated & consumed');
  const v = e.findBuff('boss:vest');
  const st = skb('enemy_9032_aclionk', 'store').bb;
  assert.equal(v.shield, st.dynamic);
  assert.equal(v.data.side, -1, 'the first vest guards the FRONT (official `front` toggle from 0), the side it faces: −x');
  const drop = (u, type) => { const s0 = v.shield; h.b.dealDamage(h.unit(u), e, { amount: 1000, type }); return s0 - v.shield; };
  for (const type of ['phys', 'arts']) {
    const cut = drop('t_gun', type), open = drop('t_mage', type);    // from the guarded side (−x), then the other side
    assert.ok(open > 0);
    approx(cut, open * (1 - st.damage_resistance));
  }
  approx(drop('t_gun', 'true'), drop('t_mage', 'true'), 1e-6, 'true damage is never cut (DamageScale PHYSICAL_AND_MAGICAL)');
  // the next vest, lying on the left this time, guards the other side (+x)
  const vest2 = put(h, 'enemy_10029_vtshld', [3, 8], { tag: 'part' });
  h.runUntil(() => !vest2.alive, skb('enemy_9032_aclionk', 'equip').spCost + 3);
  const v2 = e.findBuff('boss:vest');
  assert.equal(v2.data.side, 1);
  const s0 = v2.shield;
  h.b.dealDamage(h.unit('t_mage'), e, { amount: 1000, type: 'phys' });
  const cut = s0 - v2.shield, s1 = v2.shield;
  h.b.dealDamage(h.unit('t_gun'), e, { amount: 1000, type: 'phys' });
  approx(cut, (s1 - v2.shield) * (1 - st.damage_resistance));
});

test('阿利斯泰尔 防护背心: the guarded side is by grid column — an attacker in the boss\'s column, even off its centre, is on neither side (official enemy_vtlionk_shld _faceIfSameCol NONE)', () => {
  const h = bossArena({ units: [{ chessId: 't_gun', row: 10, col: 4 }, { chessId: 't_mage', row: 10, col: 10 }], kits: { t_gun: NOATK, t_mage: NOATK } });
  h.step();
  const e = put(h, 'enemy_9032_aclionk', [3, 10], { tag: 'boss' });
  e.profile.noAttack = true;
  put(h, 'enemy_10029_vtshld', [3, 12], { tag: 'part' });
  h.run(2.2);
  const v = e.findBuff('boss:vest');
  assert.equal(v.data.side, -1);
  e.x = 10.3;                                                               // inside its own column, right of the centre
  const mage = h.unit('t_mage');
  mage.x = 9.8;                                                             // left of the boss's x, same column
  const drop = (u) => { const s0 = v.shield; h.b.dealDamage(u, e, { amount: 1000, type: 'phys' }); return s0 - v.shield; };
  const same = drop(mage);
  mage.x = 16;                                                              // the open side, for the full amount
  approx(same, drop(mage), 1e-6, 'no cut from the same column');
  assert.ok(drop(h.unit('t_gun')) < same, 'the guarded side (another column) is cut');
});

test('阿利斯泰尔 未装配刀片: 莫非王土 on a sword strikes an operator for ATK×2', () => {
  const h = bossArena({ units: [{ chessId: 't_wall', row: 10, col: 9 }] });
  h.step();
  const e = put(h, 'enemy_9032_aclionk', [3, 10], { tag: 'boss' });
  e.profile.noAttack = true;
  put(h, 'enemy_10028_vtswd', [3, 8], { tag: 'part' });
  h.run(2.2);
  approx(h.unit('t_wall').stats.taken, e.s.atk * skb('enemy_9032_aclionk', 'store').bb.atk_scale);
});

// official: prefab store (AbilitySelectableGroup, first branch that can cast): hasSword — an operator in range — takes any
// piece (enemy_vtmstr_equip_tr), else noSword takes a vest / wand (enemy_vtmstr_mark[not_sword])
test('阿利斯泰尔 莫非王土 order: with nobody in range it skips the sword for a vest; the sword waits, then fires once an operator is in range', () => {
  // no 王权号令 here: a decree held back for want of a target fires on the same tick and its fresh piece would go first
  const ov = JSON.parse(JSON.stringify(W.act1autochess_h07_06.overrides));
  ov.enemy_9032_aclionk.skills = ov.enemy_9032_aclionk.skills.filter((s) => !/^equip/.test(s.prefabKey));
  const h = bossArena({ units: [{ chessId: 't_wall', row: 10, col: 2 }], kits: { t_wall: NOATK }, setup(b) { b.enemyOverrides = ov; } });
  h.step();
  // (cast at its attack slots — store is an EnemySkill of cooldown 0 whose trigger holds while it can take a piece: the
  // first slot as it comes, the next one attack interval later; the piece goes at Skill_2's attack event)
  const e = put(h, 'enemy_9032_aclionk', [3, 12], { tag: 'boss' });
  const sword = put(h, 'enemy_10028_vtswd', [5, 14], { tag: 'part' });
  const vest = put(h, 'enemy_10029_vtshld', [1, 14], { tag: 'part' });
  h.runUntil(() => !vest.alive, 5);
  assert.ok(!vest.alive && e.findBuff('boss:vest'), 'the vest (noSword branch)');
  assert.ok(sword.alive, 'the sword waits');
  h.run(10);
  assert.ok(sword.alive, 'still nobody in range');
  e.x = 4;                                                                // the operator at (3, 2) is now in range
  h.runUntil(() => !sword.alive, e.s.interval + 5);
  assert.ok(!sword.alive, 'fired at its next attack slot');
  approx(h.unit('t_wall').stats.taken, e.s.atk * skb('enemy_9032_aclionk', 'store').bb.atk_scale);
});

// official: all pieces tie on HATRED_DES (no route), the tie goes to the lower instanceUid (WeightedTarget.CompareTo)
test('阿利斯泰尔 莫非王土 order: with an operator in range the oldest piece goes, a sword too', () => {
  const h = bossArena({ units: [{ chessId: 't_wall', row: 10, col: 9 }], kits: { t_wall: NOATK } });
  h.step();
  put(h, 'enemy_9032_aclionk', [3, 10], { tag: 'boss' });
  const sword = put(h, 'enemy_10028_vtswd', [5, 14], { tag: 'part' });
  const vest = put(h, 'enemy_10029_vtshld', [1, 14], { tag: 'part' });
  h.runUntil(() => !sword.alive || !vest.alive, 5);
  assert.ok(!sword.alive && vest.alive, 'the sword (hasSword branch, oldest)');
});

// official: buff template enemy_vtlionk_s2 (冲击式施术单元 → SpawnTokenOnTargetTile trap_185_vtlntw on its tile, then the
// piece dies); token prefab trap_185_vtlntw (_sideType ENEMY, Attack MAGICAL, projectile_trap_vtlntw), character_table
// (HP 8000, ATK 425, DEF 150, RES 70, baseAttackTime 3.8, range x-1)
test('阿利斯泰尔 冲击式施术单元: 莫非王土 puts a 黄金回响 on its tile — HP 8000 … RES 70, one operator within Manhattan 2 every 3.8 s for 425 arts; no disarm', () => {
  const d = E.enemy_9032_aclionk.devices.find((x) => x.key === 'trap_185_vtlntw');
  assert.deepEqual(d.stats, { maxHp: 8000, atk: 425, def: 150, res: 70, bat: 3.8, aspd: 100, moveSpeed: 1, massLevel: 0 });
  assert.equal(d.rangeGrid.length, 13);
  assert.ok(d.rangeGrid.every(([r, c]) => Math.abs(r) + Math.abs(c) <= 2));
  // field (3, 9) and (5, 8): Manhattan 2 and 1 from the wand's (4, 8); (4, 11) is 3 away and (2, 9) the (2, 1) tile at 2.24
  const units = [{ chessId: 't_wall', row: 10, col: 9 }, { chessId: 't_wall2', row: 12, col: 8 }, { chessId: 't_wall3', row: 11, col: 11 }, { chessId: 't_wall4', row: 9, col: 9 }];
  const h = bossArena({ units, hooks: ['statusApplied'] });
  h.step();
  const e = put(h, 'enemy_9032_aclionk', [3, 12], { tag: 'boss' });
  e.profile.noAttack = true;
  const w = put(h, 'enemy_10030_vtwand', [4, 8], { tag: 'part' });
  const hits = [];
  h.b.on('damaged', (c) => { if (c.source && c.source.defId === 'trap_185_vtlntw') hits.push({ t: h.b.time, to: c.target.defId, type: c.type, amount: c.amount }); }, { priority: -1000 });
  h.runUntil(() => !w.alive, 5);
  const g = h.b.enemies.find((q) => q.alive && q.defId === 'trap_185_vtlntw');
  assert.ok(g, 'a 黄金回响 appeared');
  assert.deepEqual([g.y, g.x], [4, 8], 'on the wand\'s tile');
  assert.equal(g.tag, 'part');
  assert.ok(!g.counted, 'no kill count');
  assert.deepEqual([g.s.maxHp, g.s.atk, g.s.def, g.s.res, g.s.interval], [8000, 425, 150, 70, 3.8]);
  assert.ok(!g.s.flags.untargetable && !g.s.flags.invulnerable, 'operators can attack it');
  h.run(12);
  assert.ok(hits.length >= 3, `it shoots (${hits.length})`);
  assert.ok(hits.every((x) => x.type === 'arts' && x.amount === 425));
  assert.ok(hits.every((x) => x.to === 't_wall' || x.to === 't_wall2'), 'only the operators within Manhattan 2');
  for (let i = 1; i < hits.length; i++) approx(hits[i].t - hits[i - 1].t, 3.8, 0.05);
  assert.equal(h.unit('t_wall3').stats.taken, 0);
  assert.equal(h.unit('t_wall4').stats.taken, 0);
  assert.equal(h.hooksOf('statusApplied').filter((c) => c.status === 'disarm').length, 0, 'the old substitute (disarm) is gone');
});

// official: equipment prefab Talents/2 (aura on its own tile `0-1`: enemy_vtmstr_equip_A/B/C[char], validator profession
// mask 639, targetMotion WALK_ONLY) — the operator standing there takes it; one piece per operator
// sbell2_t1[enemy_enter] / [s2_dot] skip an enemy holding TARGET_FREE, INVINCIBLE or INVISIBLE (CheckAbnormalFlags, any of
// them): 王权号令's pieces, untargetable but not invulnerable, take no snow damage (docs/rules/sim.md 「阿利斯泰尔 王权号令 장비 줍기」)
test('real match path: 圣聆初雪\'s snow spares a piece of 王权号令 lying on it, an ordinary enemy there takes it', async () => {
  const { makeMatch, give, legalTileFor } = await import('../match/harness.js');
  const { buildBattleSpec, createBattleFromSpec } = await import('../../server/sim/spec.js');
  const h = makeMatch({ mode: 'solo', difficulty: 'NORMAL', seats: [{ seat: 0, playerId: 'p_0', name: 'P0', isBot: false, connected: true }], seed: 11 }).start();
  h.toPrep(4);
  const m = h.m, ps = h.ps('p_0');
  for (const p of [...ps.board.values(), ...ps.hand.filter(Boolean)]) if (p.kind === 'chess') ps.returnCopies(p);
  ps.board.clear(); ps.hand.fill(null); ps.recompute();
  give(m, ps, 'chess_char_6_02_a', 'board', legalTileFor(m, ps, 'chess_char_6_02_a'));
  const spec = buildBattleSpec({ ...m._normalOpts(ps), battleId: 'eq', fieldId: 'n:p_0', kind: 'normal', content: m.battleContent });
  const b = createBattleFromSpec(JSON.parse(JSON.stringify(spec)), m.ds);
  b.start();
  m.dispose?.();
  const sb = b.allyUnits.find((u) => u.def?.charId === 'char_1046_sbell2');
  assert.ok(sb, '圣聆初雪 on the field');
  b.step();
  // a piece and a pinned slime on low tiles of her range, where her snow lies (talent `first_snow`, then each interval)
  const low = (sb.rangeKeys || []).map((k) => [Math.floor(k / COLS), k % COLS]).filter(([r, c]) => b.grid.inRect(r, c) && b.grid.isLow(r, c) && !b.unitAt(r, c));
  assert.ok(low.length >= 2, 'low tiles in her range');
  const pin = (/** @type {number[]} */ t) => ({ motion: 'WALK', start: t, end: t, steps: [{ t: 'wait', s: 999 }] });
  const pieces = [], slimes = [];
  for (const t of low.slice(0, 3)) {
    pieces.push(b.spawnEnemy('enemy_10029_vtshld', { pos: t, route: pin(t), tag: 'part', countInTotal: false }));
    slimes.push(b.spawnEnemy('enemy_1007_slime', { pos: t, route: pin(t), mods: { speedMul: 0 } }));
  }
  while (b.time < 20 && !b.finished) { b.step(); b.drainEvents(); }
  assert.ok(slimes.some((x) => x && x.stats.taken > 0), 'the snow hurt an ordinary enemy on it');
  assert.ok(pieces.every((q) => q && q.alive && q.stats.taken === 0), 'no piece took snow damage');
});

test('阿利斯泰尔 equipment: an operator on a piece\'s tile picks it up — 未装配刀片 ATK +30 %, 防护背心 DEF +30 %; one piece per operator, the piece is gone', () => {
  const units = [{ chessId: 't_blade', row: 10, col: 6 }, { chessId: 't_wall', row: 11, col: 6 }];
  const h = bossArena({ units, chess: { t_wall: WALL('t_wall', { def: 300 }) } });
  h.step();
  const blade = h.unit('t_blade'), wall = h.unit('t_wall');
  const atk0 = blade.s.atk, def0 = wall.s.def;
  const sw = put(h, 'enemy_10028_vtswd', [3, 6], { tag: 'part' });
  const vs = put(h, 'enemy_10029_vtshld', [4, 6], { tag: 'part' });
  h.step(2);
  assert.ok(!sw.alive && !vs.alive, 'both picked up');
  approx(blade.s.atk, atk0 * (1 + tb('enemy_10028_vtswd', '2.atk')));
  approx(wall.s.def, def0 * (1 + tb('enemy_10029_vtshld', '2.def')));
  assert.equal(tb('enemy_10028_vtswd', '2.atk'), 0.3);
  // a second piece on a holder's tile stays where it lies
  const sw2 = put(h, 'enemy_10028_vtswd', [3, 6], { tag: 'part' });
  h.step(2);
  assert.ok(sw2.alive, 'a holder takes no second piece');
  approx(blade.s.atk, atk0 * 1.3);
  assert.equal(h.eventsOf('fx').filter((f) => f[1] === 'equip' && f[4].kind === 'pickup').length, 2);
});

// official: enemy_vtmstr_equip_B_disarm[char] (ON_SKILL_CAST_SUCCEED → B_attack_disarm[char]) → the first damage dealt
// opens B_instant[char] (`work_time` 0.1 s): NoSourceDamage MAGICAL `value` 800 + disarmed_combat (战栗) per damage
test('阿利斯泰尔 冲击式施术单元 held: after each skill the first hit and the others within 0.1 s add 800 无来源 arts + 10 s 战栗', () => {
  const chess = { t_cast: chessRec({ id: 't_cast', profession: 'CASTER', projectile: 'none', stats: { atk: 50, maxHp: 1e7, bat: 1, blockCnt: 0 }, rangeGrid: BIG, skill: { skillType: 'AUTO', spCost: 3, initSp: 0, duration: 1 } }) };
  const h = bossArena({ units: [{ chessId: 't_cast', row: 10, col: 4 }], chess, kits: { t_cast: NOATK }, hooks: ['statusApplied'] });
  h.step();
  const u = h.unit('t_cast');
  const wd = put(h, 'enemy_10030_vtwand', [3, 4], { tag: 'part' });
  h.step(2);
  assert.ok(!wd.alive && u.findBuff('boss:heldWand'), 'picked up');
  const o = put(h, 'enemy_1007_slime', [3, 12], { mods: { hpMul: 1000 } });
  const zaps = [];
  h.b.on('damaged', (c) => { if (c.dmg && c.dmg.tags && c.dmg.tags.includes('equipWand')) zaps.push({ t: h.b.time, source: c.source, type: c.type, amount: c.amount }); }, { priority: -1000 });
  const hit = () => h.b.dealDamage(u, o, { amount: 10, type: 'arts' });
  hit();
  assert.equal(zaps.length, 0, 'not armed before a skill');
  h.b.emit('skillSucceed', { unit: u, skill: null, reason: 'test' });
  hit(); hit();                                         // the first hit opens the window; the second lies in it
  assert.equal(zaps.length, 2);
  assert.ok(zaps.every((z) => z.source === null && z.type === 'arts' && z.amount === tb('enemy_10030_vtwand', '2.value')), '800 无来源 arts');
  assert.equal(tb('enemy_10030_vtwand', '2.value'), 800);
  const tr = statuses(h, o.id, 'tremble');
  assert.equal(tr.length, 2);
  approx(tr[0].duration, tb('enemy_10030_vtwand', '2.not_combat'));
  h.run(0.2);
  hit();
  assert.equal(zaps.length, 2, 'the 0.1 s window is over');
  h.b.emit('skillSucceed', { unit: u, skill: null, reason: 'test' });
  h.run(0.5);
  hit();
  assert.equal(zaps.length, 3, 'each skill arms it again; the window opens at the first hit, not at the cast');
});

// official: projectile_enemy_vtlionk_s1 selector ACT37SIDE_EQUIP — no tile where a piece lies, nor one whose operator
// holds a piece; an operator's own tile is a drop tile
test('阿利斯泰尔 王权号令: a piece may drop on its target\'s tile (here the only free one) and the operator picks it up', () => {
  // no 莫非王土 here: cast at every attack slot while a piece lies within its choice (an operator in range: any piece), it
  // would animate the four swords before 王权号令's SP is full
  const ov = JSON.parse(JSON.stringify(W.act1autochess_h07_06.overrides));
  ov.enemy_9032_aclionk.skills = ov.enemy_9032_aclionk.skills.filter((s) => !/^store/.test(s.prefabKey));
  const h = bossArena({ units: [{ chessId: 't_wall', row: 10, col: 9 }], kits: { t_wall: NOATK }, setup(b) { b.enemyOverrides = ov; } });
  h.step();
  put(h, 'enemy_9032_aclionk', [3, 12], { tag: 'boss' });
  for (const p of [[2, 9], [4, 9], [3, 8], [3, 10]]) put(h, 'enemy_10028_vtswd', p, { tag: 'part' });
  const wall = h.unit('t_wall');
  h.runUntil(() => Object.values(bossesMod.HELD_BUFF).some((k) => wall.findBuff(k)), skb('enemy_9032_aclionk', 'equip').spCost + 2);
  assert.ok(Object.values(bossesMod.HELD_BUFF).some((k) => wall.findBuff(k)), 'the piece fell on its tile and it took it');
  assert.equal(h.b.enemies.filter((q) => q.alive && q.defId === 'enemy_10028_vtswd').length, 4, 'the four around still lie there');
});

// official: the selector checks only the tile's advanced mask DEFAULT (TileSelector.Options.Verify) — tile_forbidden has
// it; maintainer decision 2026-10-15: drop there as the client does (until then such tiles were left out)
test('阿利斯泰尔 王权号令: a piece drops on a tile no operator can stand on (tile_forbidden) too, and lies there', () => {
  const h = bossArena({ units: [{ chessId: 't_gun', row: 10, col: 2 }], kits: { t_gun: NOATK } });
  h.step();
  const g = h.b.grid;
  assert.ok(g.inRect(3, 1) && !g.groundPassable(3, 1) && !g.canStand(3, 1, { ranged: true }) && !g.deepWater[g.key(3, 1)], 'field (3, 1): tile_forbidden');
  const gun = h.unit('t_gun');
  assert.deepEqual([gun.tileR, gun.tileC], [3, 2]);
  h.b.addBuff(gun, { key: bossesMod.HELD_BUFF.enemy_10029_vtshld, persist: true });   // holds a piece: its tile is no drop tile
  const e = put(h, 'enemy_9032_aclionk', [3, 5], { tag: 'boss' });
  e.profile.noAttack = true;
  const on = () => h.b.enemies.find((q) => q.alive && /enemy_1002[89]|enemy_10030/.test(q.defId) && Math.round(q.y) === 3 && Math.round(q.x) === 1);
  assert.ok(h.runUntil(() => !!on(), 300), 'a piece fell on the forbidden tile');
  // … a HIGHLAND tile: AdjustEnemyHeightToRootTile, its motion stays FLY (render/units.js lifts its body onto the tile)
  assert.equal(g.tile(3, 1).height, 'HIGH');
  assert.equal(on().motion, 'FLY', 'a piece on high ground keeps flying');
  h.run(1);
  assert.equal(h.eventsOf('fx').filter((f) => f[1] === 'equip' && f[4].kind === 'pickup').length, 0, 'nobody picks it up');
});

test('“萨米的意志”: 冰凌 hits a whole column; 自然涌动 stun + arts/s; <50 %: damage ×(1−0.6) and 2 columns; Doom LP loss', () => {
  const ov = { enemy_9033_acdeer: { skills: E.enemy_9033_acdeer.skills.map((s) => (s.prefabKey === 'Doom' ? { ...s, initCooldown: 50 } : s)) } };
  const h = bossArena({ units: [{ chessId: 't_wall', row: 9, col: 6 }, { chessId: 't_wall2', row: 12, col: 6 }, { chessId: 't_wall3', row: 10, col: 8 }], hooks: ['statusApplied', 'lpLoss'], setup(b) { b.enemyOverrides = ov; } });
  h.step();
  const e = put(h, 'enemy_9033_acdeer', [3, 10], { tag: 'boss' });
  h.run(e.s.interval + 0.1);
  // its attack ability faces no way (`attackAnim.face` 0): its swings say so (8th field 'N') and the view does not turn it
  // (render/face-turn.js faceEvent; docs/rules/sim.md 「투사체 채널 스킬은 채널 동안 시전이다」 좌우도 돈다)
  const sw = h.eventsOf('swing').filter((x) => x[1] === e.id);
  assert.ok(sw.length && sw.every((x) => x[7] === 'N'), `its swings carry 'N': ${JSON.stringify(sw)}`);
  const col = [h.unit('t_wall'), h.unit('t_wall2'), h.unit('t_wall3')].filter((u) => u.stats.taken > 0);
  assert.ok(col.length >= 1 && col.every((u) => u.tileC === col[0].tileC));
  if (col[0].tileC === 6) assert.equal(col.length, 2, 'both units of column 6');
  // 自然涌动 / Doom are cast in the turn of the 冰凌 that comes once they are ready (docs/rules/sim.md 「적 스킬 = 일반 공격 차례」)
  h.run(skb('enemy_9033_acdeer', 'Lasso').initCooldown - h.b.time + 0.1);
  h.runUntil(() => h.hooksOf('statusApplied').some((c) => c.status === 'stun'), e.s.interval + 0.5);
  const st = h.hooksOf('statusApplied').filter((c) => c.status === 'stun');
  assert.equal(st.length, 1);
  assert.ok(st[0].duration === Infinity && st[0].target.s.flags.stun, 'held as long as the lasso, no time of its own');
  h.b.sharedBoss.hp = h.b.sharedBoss.maxHp * 0.4;
  h.run(0.5);
  approx(e.s.physTakenMul, 1 - tb('enemy_9033_acdeer', 'Madness.damage_resistance'));
  approx(e.s.artsTakenMul, 1 - tb('enemy_9033_acdeer', 'Madness.damage_resistance'));
  h.runUntil(() => h.hooksOf('lpLoss').length > 0, 50 - h.b.time + e.s.interval + 0.5);
  assert.ok(h.b.time >= 50, 'Doom not before it is ready');
  assert.equal(h.hooksOf('lpLoss')[0].amount, Math.abs(skb('enemy_9033_acdeer', 'Doom').bb.value));
});

// 2026-11-14 (공식 클라에서 확인): 自然涌动 is a RangedAttack waiting for its lassos (projectile_enemy_smdeer_s): the boss casts — no
// 冰凌 — while one holds, the 60 s cooldown runs from the last one's end, and a lasso that stops early (its target off the field,
// the boss's cast cut) takes its stun and damage off with it (`_detachAllBuffsWhenStopped`). Until then the cast lasted 0.
test('“萨米的意志” 自然涌动: casts while its lasso holds (no 冰凌), cooldown from its end; a retreat ends the lasso (the cast waits out its attack time), a cut ends both', () => {
  const s = skb('enemy_9033_acdeer', 'Lasso'), life = s.bb.projectile_life_time;
  const ov = { enemy_9033_acdeer: { skills: E.enemy_9033_acdeer.skills.map((k) => (k.prefabKey === 'Doom' ? { ...k, initCooldown: 500 } : k)) } };
  const go = () => {
    const h = bossArena({ units: [{ chessId: 't_wall', row: 9, col: 6 }], setup(b) { b.enemyOverrides = ov; } });
    h.step();
    const e = put(h, 'enemy_9033_acdeer', [3, 10], { tag: 'boss' });
    const casts = skillCasts(h, e, s.prefabKey);
    h.runUntil(() => casts.length > 0, s.initCooldown + e.s.interval + 1);
    return { h, e, casts, w: h.unit('t_wall') };
  };
  const a = go();
  const atk0 = a.e.stats.attacks;
  a.h.run(life - 0.5);
  assert.ok(a.e.castLeft > 0 && a.w.s.flags.stun, 'still casting, the target still stunned');
  assert.equal(a.e.stats.attacks, atk0, 'no 冰凌 while the lasso holds');
  a.h.runUntil(() => !(a.e.castLeft > 0), 2);
  // (the lasso leaves at Skill_01_Begin's attack event, 1 s in: content/enemies.js castStrikeAt)
  const at = strikeOf(a.e, 'Lasso');
  approx(a.h.b.time - a.casts[0], at + life, 3 * a.h.TICK, 'the cast ends with the lasso');
  a.h.runUntil(() => a.casts.length > 1, s.cooldown + 2 * a.e.s.interval + 1);
  assert.ok(a.casts[1] >= a.casts[0] + at + life + s.cooldown - 1e-6, `next cast ${(a.casts[1] - a.casts[0]).toFixed(2)} s after the first (cooldown from the end)`);

  // its target retreating ends the lasso; the cast still waits out its `m_cachedDuration` — the attack time, `_timeMode` 0
  // (no clip): the attack interval from the cast's start (「적 스킬 = 일반 공격 차례」 시전 길이)
  const r = go();
  r.h.run(2);
  r.h.b.retreat(r.w);
  r.h.run(3 * r.h.TICK);
  assert.ok(r.e.castLeft > 0 && r.e.s.interval > 2.5, `its target left at 2 s: still casting (attack time ${r.e.s.interval} s)`);
  r.h.runUntil(() => !(r.e.castLeft > 0), r.e.s.interval);
  approx(r.h.b.time - r.casts[0], r.e.s.interval, 3 * r.h.TICK, 'the cast is over at its attack time');

  const c = go();
  c.h.run(2);
  c.h.b.applyStatus(c.e, 'stun', { duration: 0.5, force: true });   // (immune to stun, freeze and 浮空: only forced here)
  c.h.run(3 * c.h.TICK);
  assert.ok(!(c.e.castLeft > 0), 'a stun on the boss cuts the cast');
  assert.ok(!c.w.s.flags.stun && !c.w.findBuff('boss:surge'), 'the lasso\'s stun and damage come off with it');
});

// docs/rules/sim.md 「투사체가 닿고 멈추는 때」: the lasso (projectile_enemy_smdeer_s) reaches — and gives its buff — in its first
// turn, the step after the spell, and stops in turn lifeTurns(10 s) = 301; its buff has no time of its own, so 抵抗 does not
// shorten the stun, it brings the hits sooner (Buff._PreprocessDeltaTime). The fix undone (the buff at the spell, its life and
// its 抵抗 as seconds) fails every count here.
test('“萨米的意志” 自然涌动: stun and damage from the step after the spell to turn 301, ten hits; 抵抗 only hastens the hits', () => {
  const s = skb('enemy_9033_acdeer', 'Lasso');
  assert.equal(s.bb.projectile_life_time, 10);
  const go = (resist) => {
    const ov = { enemy_9033_acdeer: { skills: E.enemy_9033_acdeer.skills.map((k) => (k.prefabKey === 'Doom' ? { ...k, initCooldown: 500 } : k)) } };
    const h = bossArena({ units: [{ chessId: 't_wall', row: 9, col: 6 }], setup(b) { b.enemyOverrides = ov; } });
    h.step();
    const e = put(h, 'enemy_9033_acdeer', [3, 10], { tag: 'boss' }), w = h.unit('t_wall');
    if (resist) h.b.applyStatus(w, 'resist', { value: resist, source: w });
    let spell = null;
    const hits = [];
    const fx = h.b.fx;
    h.b.fx = function (type, p) { if (type === 'beam' && p.kind === 'naturalSurge') spell ??= h.b.tickCount; return fx.call(this, type, p); };
    h.b.on('hit', (c) => { if (c.source === e && c.target === w && spell != null) hits.push(h.b.tickCount - spell); });
    h.runUntil(() => spell != null, s.initCooldown + e.s.interval + 2);
    const on = [];
    // (a step just run is the one before tickCount)
    for (let k = 0; k < 330; k++) { if (w.s.flags.stun) on.push(h.b.tickCount - 1 - spell); h.step(); }
    return { on: [on[0], on.at(-1)], hits };
  };
  const plain = go(0);
  assert.deepEqual(plain.on, [1, 300], 'held from turn 1 until it stops in turn 301');
  assert.deepEqual(plain.hits, Array.from({ length: 10 }, (_, i) => 31 + 30 * i), 'a hit every 30 turns of the buff');
  const half = go(0.5);
  assert.deepEqual(half.on, [1, 300], '抵抗 does not shorten it');
  assert.deepEqual(half.hits, Array.from({ length: 20 }, (_, i) => 16 + 15 * i), 'twice as many hits');
});

// official client (docs/rules/sim.md 「萨米的意志 冰凌」): SmdeerTileSelector puts the 冰凌 on the stage's top tile of the column,
// projectile_enemy_smdeer runs DOWN at 5 tiles/s leaving a projectile_enemy_smdeer_2 on every tile, which hits the one
// ally there 1 s later (`_lifeTime` 1, `_onlyCheckHitWhenStop`); the swing strikes on its clip's OnAttack frame
test('“萨米的意志”: 冰凌 runs down the column from the top row — each tile hit 1 s after the ice reaches it', () => {
  const h = bossArena({ units: [{ chessId: 't_wall', row: 12, col: 6 }, { chessId: 't_wall2', row: 9, col: 6 }] });
  h.step();
  const e = put(h, 'enemy_9033_acdeer', [3, 10], { tag: 'boss' });
  const w = attackWindup(e);
  assert.ok(w > 0, 'the Attack clip has its OnAttack frame');
  const top = 18, speed = E.enemy_9033_acdeer.proj.speed;
  const at = (r) => w + (top - r) / speed + 1;            // the strike, the ice reaching row r, the sub-projectile's 1 s
  const hitAt = {};
  let sw0 = null;
  for (let i = 0; i < 300 && Object.keys(hitAt).length < 2; i++) {
    h.run(1 / 30);
    if (sw0 == null && h.eventsOf('swing').some((x) => x[1] === e.id)) sw0 = h.b.time;
    for (const id of ['t_wall', 't_wall2']) if (hitAt[id] == null && h.unit(id).stats.taken > 0) hitAt[id] = h.b.time;
  }
  const sw = h.eventsOf('swing').find((x) => x[1] === e.id);
  approx(sw ? sw[2] : -1, Math.round(w * 1000) / 1000, 1e-9, 'swing event: windup');
  const col = h.eventsOf('fx').find((f) => f[1] === 'column');
  assert.equal(col[4].c, 6);
  assert.equal(col[4].r0, top);
  assert.deepEqual(col[4].dir, [0, -1]);
  assert.equal(col[4].key, 'projectile_enemy_smdeer');
  // (the boss field is the stage rows 2–5: board row 12 stands on stage row 5, row 9 on row 2)
  approx(hitAt.t_wall - sw0, at(h.unit('t_wall').y), 0.05, 'stage row 5');
  approx(hitAt.t_wall2 - sw0, at(h.unit('t_wall2').y), 0.05, 'stage row 2, later');
  assert.ok(hitAt.t_wall2 > hitAt.t_wall + 0.5);
  approx(h.unit('t_wall').stats.taken, h.unit('t_wall2').stats.taken, 1e-9, 'ATK × 1 each');
});

test('“萨米的意志” on a two-player field: 冰凌 columns alternate between the players (both deploy at t = 0)', () => {
  const players = ['p1', 'p2'].map((pid, i) => ({ playerId: pid, seat: i, side: i ? 'R' : 'L', colOffset: 0, units: [{ chessId: 't_wall', row: 10, col: 5 }], bonds: {}, playerEffects: [] }));
  const h = arena({ kind: 'boss', sharedBoss: pool(1e6), players });
  h.step();
  const e = put(h, 'enemy_9033_acdeer', [3, 10], { tag: 'boss' });
  h.run(e.s.interval * 3 + attackWindup(e) + 0.2);   // four swings, each 冰凌 leaving at its strike
  const cols = h.eventsOf('fx').filter((f) => f[1] === 'column').map((f) => f[4].c);
  assert.equal(cols.length, 4);
  assert.deepEqual(new Set(cols), new Set([5, 15]));
  for (let i = 1; i < cols.length; i++) assert.notEqual(cols[i], cols[i - 1], 'alternates');
  const [a, b] = h.allies();
  assert.ok(a.stats.taken > 0 && b.stats.taken > 0);
});

test('boss template: patrol leaders loop instead of leaking, and the mirrored copy spawns for two players', () => {
  const tpl = W.act2autochess_h07_05;
  const players = ['p1', 'p2'].map((pid, i) => ({ playerId: pid, seat: i, side: i ? 'R' : 'L', colOffset: 0, units: [], bonds: {}, playerEffects: [] }));
  const h = arena({ kind: 'boss', sharedBoss: pool(1e6), players, waveTemplate: tpl, routes: undefined, setup(b) { b.enemyOverrides = tpl.overrides; } });
  h.run(1);
  assert.equal(h.enemies().filter((e) => e.defId === 'enemy_2016_csphtm').length, 2, 'mirrored 卢西恩');
  h.run(240);
  assert.equal(h.enemies().filter((e) => e.defId === 'enemy_2016_csphtm').length, 2, 'still patrolling');
  assert.ok(!h.result().perPlayer.p1.leaked.some((l) => l.enemyKey === 'enemy_2016_csphtm'));
  checkInvariants(h.b);
});

test('determinism: the same boss round with the same seed produces the same outcome', () => {
  const run = () => {
    const h = arena({ kind: 'hidden', sharedBoss: pool(5e5), waveTemplate: W.act1autochess_h08_02, routes: undefined,
      units: [{ chessId: 't_gun', row: 10, col: 5 }, { chessId: 't_wall', row: 9, col: 7 }, { chessId: 't_mage', row: 11, col: 4 }], setup(b) { b.enemyOverrides = W.act1autochess_h08_02.overrides; } });
    h.run(90);
    checkInvariants(h.b);
    return [Math.round(h.b.sharedBoss.hp), h.b.enemies.filter((e) => e.alive).length, h.unit('t_gun').stats.taken, h.b.errorCount];
  };
  const a = run(), b = run();
  assert.deepEqual(a, b);
  assert.equal(a[3], 0);
});

// ---------------------------------------------------------------------------------------------------------------
// enemy numbers checked against PRTS in 0.1.3 (community report #14 and the 0.1.2 review list, DESIGN §22.12 "Found")

/** The first normal attack of `e` that landed, its target and the other units its splash took. */
function splashOf(h, e) {
  const all = h.hooksOf('damaged').filter((c) => c.source === e);
  const main = all.find((c) => c.dmg.isAttack);
  return { main, target: main && main.target, splash: all.filter((c) => !c.dmg.isAttack && (c.dmg.tags || []).includes('splash')) };
}

test(`${nm('enemy_1050_lslime')}: the self-blast while blocked — radius 1.4, every 10 s of block (the clock restarts on a new block, stands still while stunned)`, () => {
  // PRTS “庞贝” 天赋: "被阻挡时，每10秒（受晕眩/无法行动/沉睡/冻结/浮空影响时暂停计时，解除阻挡时重置计时）对半径1.4范围内的所有我方单位造成
  // 1000预计算的无途径法术溅射伤害（不可对空）" (0.1.3: radius 1, a fixed 10 s clock from its spawn)
  const h = arena({ units: [{ chessId: 't_wall', row: 9, col: 5 }, { chessId: 't_wall2', row: 10, col: 5 }, { chessId: 't_wall3', row: 10, col: 6 }], hooks: ['damaged'], captureNoisy: true });
  h.step();
  const e = put(h, 'enemy_1050_lslime', [9, 5], { mods: { atkMul: 0 } });
  const blasts = () => h.hooksOf('damaged').filter((c) => c.source === e && !c.dmg.isAttack && c.dmg.tags.includes('splash'));
  h.run(5);
  h.b.applyStatus(e, 'stun', { duration: 2 });              // 2 s paused
  h.run(6.5);                                               // 11.5 s, 9.5 s of it counting
  assert.equal(blasts().length, 0, 'the stun paused the clock');
  h.run(0.7);
  const hit = blasts().map((c) => c.target.defId).sort();
  assert.deepEqual(hit, ['t_wall', 't_wall2'], 'its blocker and the unit 1.0 away; √2 is outside 1.4');
  approx(blasts()[0].amount, tb('enemy_1050_lslime', 'rangedamage.attack@damage'));
  // unblocked for a moment: the clock restarts
  const n = blasts().length;
  h.run(4);
  h.b._unblock(e);
  h.unit('t_wall').s.flags.noBlock = true;
  h.step();
  delete h.unit('t_wall').s.flags.noBlock;
  h.run(8);
  assert.equal(blasts().length, n, 'a new block: 10 s again from its start');
  h.run(2.5);
  assert.ok(blasts().length > n);
});

test(`${nm('enemy_10122_uacann_2')}: the shell hits every unit within 1.0 of its target (100 % ATK, not flyers); the burning zone has radius 1.5`, () => {
  // PRTS 集团军重型火炮 天赋: "普通攻击向目标发射一枚炮弹，对目标半径1.0范围内的所有我方单位造成攻击力100%的物理伤害（此弹道会强制击中主目标，
  // 碰撞无视迷彩，不可对空）", 【燃烧区域】 "<1.5倍可变半径>碰撞半径1.5" (0.1.3: no splash, zone radius 1)
  const h = arena({ units: [{ chessId: 't_wall', row: 10, col: 3 }, { chessId: 't_wall2', row: 11, col: 3 }, { chessId: 't_wall3', row: 10, col: 4 }, { chessId: 't_wall4', row: 12, col: 3 }], hooks: ['damaged'], captureNoisy: true });
  h.step();
  const e = put(h, 'enemy_10122_uacann_2', [10, 9]);
  h.runUntil(() => e.stats.attacks >= 1, 10);
  h.run(2);
  const { target, splash } = splashOf(h, e);
  assert.ok(target);
  const near = h.allies().filter((u) => u !== target && Math.hypot(u.x - target.x, u.y - target.y) <= 1 + 1e-6);
  assert.ok(near.length >= 1);
  assert.deepEqual(splash.map((c) => c.target).filter((u, i, l) => l.indexOf(u) === i).sort((a, b) => a.id - b.id), near.sort((a, b) => a.id - b.id));
  approx(splash[0].amount, e.s.atk);
  const zone = h.eventsOf('fx').find((f) => f[1] === 'zone' && f[4].kind === 'burning');
  approx(zone[4].r, tb('enemy_10122_uacann_2', 'ProjectileBoomRange.attack@projectile_range') * 1.5);
});

test(`${nm('enemy_2008_flking')}: unblocked, a ranged attack at ${tb('enemy_2008_flking', 'atkdown.atk_scale') * 100} % ATK on the target and its 8 surrounding tiles; blocked, a melee hit at 100 %`, () => {
  // PRTS “墓碑” 天赋: "自身造成的远程途径伤害的攻击倍率降低至40%", "未被阻挡时会进行远程攻击，对目标及其周围八格内的所有我方单位造成物理伤害，
  // 不会攻击飞行单位" (0.1.3: a single-target hit at 100 %)
  const h = arena({ units: [{ chessId: 't_wall', row: 10, col: 5 }, { chessId: 't_wall2', row: 11, col: 6 }, { chessId: 't_wall3', row: 12, col: 6 }], hooks: ['damaged'], captureNoisy: true });
  h.step();
  const e = put(h, 'enemy_2008_flking', [10, 7]);
  h.runUntil(() => e.stats.attacks >= 1, 10);
  h.run(1);
  const { main, target, splash } = splashOf(h, e);
  const scale = tb('enemy_2008_flking', 'atkdown.atk_scale');
  approx(main.amount, e.s.atk * scale);                     // (the walls' DEF is 0, halved by its own aura)
  const box = h.allies().filter((u) => u !== target && Math.max(Math.abs(u.tileR - target.tileR), Math.abs(u.tileC - target.tileC)) <= 1);
  assert.ok(box.length >= 1);
  for (const u of box) assert.ok(splash.some((c) => c.target === u), `${u.defId} in the 3×3`);
  assert.ok(splash.every((c) => box.includes(c.target)));
  approx(splash[0].amount, e.s.atk * scale);
  const hb = arena({ units: [{ chessId: 't_wall', row: 10, col: 7 }, { chessId: 't_wall2', row: 11, col: 7 }], hooks: ['damaged'], captureNoisy: true });
  hb.step();
  const eb = put(hb, 'enemy_2008_flking', [10, 7]);
  hb.step();
  eb.atkCd = 0;
  const n0 = hb.hooksOf('damaged').length;
  hb.runUntil(() => hb.hooksOf('damaged').slice(n0).some((c) => c.source === eb && c.dmg.isAttack), 10);
  hb.run(1);
  const hits = hb.hooksOf('damaged').slice(n0).filter((c) => c.source === eb);
  assert.deepEqual(hits.map((c) => [c.target.defId, c.dmg.isAttack]), [['t_wall', true]], 'blocked: its blocker only');
  approx(hits[0].amount, eb.s.atk);
});

test(`${nm('enemy_1512_mcmstr')}: unblocked, a ranged attack (radius 2.5, ground units) on the target and its 8 surrounding tiles at 100 %; the self-destruct reaches 3.0`, () => {
  // PRTS “巨大的丑东西” 天赋: "未被阻挡时，可对半径2.5范围内的1名非飞行的我方单位进行远程攻击，对目标及其周围8格内的所有我方单位造成攻击力100%的
  // 物理伤害", "重生开始的2.17s后进行自爆，对半径3.0范围内所有我方单位造成攻击力150%的物理伤害和16s晕眩" (0.1.3: no ranged attack, radius 2.5)
  const h = arena({ units: [{ chessId: 't_wall', row: 11, col: 5 }, { chessId: 't_wall2', row: 12, col: 6 }, { chessId: 't_wall3', row: 9, col: 4 }], hooks: ['damaged', 'statusApplied'], captureNoisy: true });
  h.step();
  const e = put(h, 'enemy_1512_mcmstr', [10, 7]);
  h.runUntil(() => e.stats.attacks >= 1, 10);
  h.run(1);
  const { main, target, splash } = splashOf(h, e);
  approx(main.amount, e.s.atk);
  assert.ok(Math.hypot(target.x - e.x, target.y - e.y) <= 2.5 + 0.25 + 1e-6);
  const box = h.allies().filter((u) => u !== target && Math.max(Math.abs(u.tileR - target.tileR), Math.abs(u.tileC - target.tileC)) <= 1);
  for (const u of box) assert.ok(splash.some((c) => c.target === u), `${u.defId} in the 3×3`);
  assert.ok(splash.every((c) => box.includes(c.target)));
  killed(h, e, null);
  h.run(2.3);
  const st = h.hooksOf('statusApplied').filter((c) => c.status === 'stun').map((c) => c.target.defId).sort();
  // t_wall (11,5): √5 ≈ 2.24, t_wall2 (12,6): √5, t_wall3 (9,4): √10 ≈ 3.16 — outside 3.0
  assert.deepEqual(st, ['t_wall', 't_wall2']);
});

test(`${nm('enemy_1535_wlfmster')}: leaking in its first form ends every 溶血骇惧 it cast — no drain afterwards`, () => {
  // [ASSUMED] (no official text): the buff ends once its 扎罗 is off the field without a 重生 (a leak, a removal); until
  // 0.1.3 the drain went on ramping after a leak and knocked the units out (Grok review of fb3-enemies-kits)
  const h = arena({ units: [{ chessId: 't_wall', row: 10, col: 5 }, { chessId: 't_wall2', row: 11, col: 5 }, { chessId: 't_wall3', row: 12, col: 5 }] });
  h.step();
  const e = put(h, 'enemy_1535_wlfmster', [10, 7]);
  e.profile.noAttack = true;
  const fc = skb('enemy_1535_wlfmster', 'FearCage');
  h.run(fc.spCost + 3.1);
  const caged = h.allies().filter((u) => u.findBuff('ab:fearCage'));
  assert.equal(caged.length, fc.bb.max_target);
  h.b.leak(e);
  assert.ok(!e.alive);
  const hp = caged.map((u) => u.hp);
  h.run(3);
  assert.equal(h.allies().filter((u) => u.findBuff('ab:fearCage')).length, 0, 'every 溶血骇惧 ended');
  assert.deepEqual(caged.map((u) => u.hp), hp, 'no HP lost after the leak');
});

test(`${nm('enemy_1203_sfhu')}: its attack splash (法术普通伤害) can be dodged; its death blast (法术溅射伤害) cannot`, () => {
  // PRTS 烹泉 天赋: "普通攻击对目标对及目标周围半径1.0范围内的所有我方单位造成法术普通伤害", "死亡爆炸（…造成攻击力100%法术溅射伤害…）"
  const h = arena({ units: [{ chessId: 't_gun', row: 10, col: 6 }, { chessId: 't_wall', row: 11, col: 6 }, { chessId: 't_wall2', row: 10, col: 5 }], hooks: ['damaged', 'dodge'], captureNoisy: true });
  h.step();
  const g = h.unit('t_gun'), w = h.unit('t_wall'), dodger = h.unit('t_wall2');
  h.b.addBuff(dodger, { key: 'test:dodge', persist: true, mods: { dodgeArts: 1 } });
  const e = put(h, 'enemy_1203_sfhu', [10, 7]);
  h.runUntil(() => h.hooksOf('damaged').some((c) => c.source === e && c.dmg.isAttack && c.target === g), 10);
  h.run(0.3);
  approx(w.stats.taken, e.s.atk, 1e-6, 'the plain neighbour: splashed');
  assert.equal(dodger.stats.taken, 0, 'the arts-dodge neighbour dodges the splash');
  assert.ok(h.hooksOf('dodge').some((c) => c.target === dodger && c.source === e));
  h.b.addBuff(g, { key: 'test:dodge', persist: true, mods: { dodgeArts: 1 } });
  const t0 = g.stats.taken, atk = e.s.atk;
  killed(h, e, null);
  approx(g.stats.taken - t0, atk, 1e-6, 'the death blast is not dodged');
});

test(`${nm('enemy_10122_uacann_2')}: its 燃烧区域 (不可对空) spares a flying ally standing in it`, () => {
  // PRTS 集团军重型火炮: 【燃烧区域】 "…（可叠加，碰撞不受迷彩制约，不可对空）" — until 0.1.3 the 炎佑 dragon in it burned
  const h = makeBattle({ seed: 7, autoFinish: false, timeLimit: 120, defs: { chess: { t_wall: WALL('t_wall') } }, kits: { t_wall: NOATK },
    units: [{ chessId: 't_wall', row: 10, col: 2 }], hooks: ['damaged'], captureNoisy: true });
  h.step();
  const [y] = spawnYanyou(h.b, 'p1', { atk: 0, hp: 50000 });
  assert.ok(y && y.isFlying, 'a flying ally');
  const e = h.spawn('enemy_10122_uacann_2', { pos: [10, 9], routeIndex: 0, mods: { speedMul: 0 } });
  const w = h.unit('t_wall');
  assert.ok(Math.hypot(y.x - w.x, y.y - w.y) <= 1.5, 'the dragon stands inside the zone around the wall');
  h.runUntil(() => e.stats.attacks >= 1, 15);
  h.run(3.5);
  const burns = h.hooksOf('damaged').filter((c) => c.source === e && (c.dmg.tags || []).includes('burning'));
  assert.ok(burns.some((c) => c.target === w), 'the wall burns');
  assert.ok(!burns.some((c) => c.target === y), 'the dragon does not');
  assert.ok(!h.hooksOf('damaged').some((c) => c.source === e && c.target === y), 'nor is it shot or splashed');
});

// ---------------------------------------------------------------------------------------------------------------
// upstream 0.3.2–0.3.4 comparison, enemies and leaders (docs/rules/sim.md 「적 스킬 = 일반 공격 차례」, 「upstream 0.3.2–0.3.4
// 대조 이식 — 적·보스」)

/**
 * Run enemy `e` for `secs` s and return its attack turns in order: [time, 'cast' | 'atk']. A cast is an fx of `e` that
 * `isCast(kind, extra)` names (fx 'enemySkill' by default: every named skill cast); an attack is `atkAt(e)` going up (a
 * swing or the kit's own attack).
 */
const turnsOf = (h, e, secs, atkAt, isCast = (k) => k === 'enemySkill') => {
  const out = [], fx = h.b.fx;
  h.b.fx = function (k, o) { if (o && o.id === e.id && isCast(k, o)) out.push([h.b.time, 'cast']); return fx.apply(this, arguments); };
  let n = atkAt(e);
  const end = h.b.time + secs;
  while (h.b.time < end - 1e-9) {
    h.step();
    const m = atkAt(e);
    if (m > n) { out.push([h.b.time, 'atk']); n = m; }
  }
  return out.sort((p, q) => p[0] - q[0]);
};
/** Two turns are at least an attack interval apart (one tick of slack for the accumulators). */
const turnsSpaced = (turns, interval, what) => {
  for (let i = 1; i < turns.length; i++) {
    const gap = turns[i][0] - turns[i - 1][0];
    assert.ok(gap >= interval - 0.05, `${what}: ${turns[i - 1][1]} at ${turns[i - 1][0].toFixed(3)} then ${turns[i][1]} at ${turns[i][0].toFixed(3)} (interval ${interval})`);
  }
};

test('假想敌：管: 【裂管之奏】 takes the turn of its own whole-field attack — no turn closer than its attack interval', () => {
  const h = pipeArena('act1autochess_h07_03');
  const e = put(h, 'enemy_9021_acduml', [3, 12], { tag: 'boss' });
  // (an attack's turn is its swing's start: its shots — and the attack count — come at its strike)
  const turns = turnsOf(h, e, 130, () => h.eventsOf('swing').filter((x) => x[1] === e.id).length);
  assert.ok(turns.some((t) => t[1] === 'cast'), 'the skill was cast');
  assert.ok(turns.filter((t) => t[1] === 'atk').length >= 3);
  turnsSpaced(turns, e.s.interval, '管');
});

test('“萨米的意志”: 自然涌动 takes the turn of its 冰凌 — no swing within an attack interval of the cast', () => {
  const h = bossArena({ units: [{ chessId: 't_wall', row: 9, col: 6 }, { chessId: 't_wall2', row: 12, col: 6 }] });
  h.step();
  const e = put(h, 'enemy_9033_acdeer', [3, 10], { tag: 'boss' });
  const swings = () => h.eventsOf('swing').filter((x) => x[1] === e.id).length;
  const turns = turnsOf(h, e, 70, swings);
  assert.equal(turns.filter((t) => t[1] === 'cast').length, 1, '自然涌动 once (ready at 40 s)');
  assert.ok(turns.find((t) => t[1] === 'cast')[0] >= skb('enemy_9033_acdeer', 'Lasso').initCooldown);
  turnsSpaced(turns, e.s.interval, '萨米的意志');
});

test('阿利斯泰尔: 王权号令 with full SP waits for the attack\'s turn and is cast in place of the attack', () => {
  const tpl = W.act1autochess_h07_06;
  const ov = JSON.parse(JSON.stringify(tpl.overrides));
  const h = bossArena({ units: [{ chessId: 't_wall', row: 10, col: 9 }, { chessId: 't_wall2', row: 11, col: 9 }], setup(b) { b.enemyOverrides = ov; } });
  h.step();
  const e = put(h, 'enemy_9032_aclionk', [3, 11], { tag: 'boss' });
  const swings = () => h.eventsOf('swing').filter((x) => x[1] === e.id).length;
  // (a cast is its start: the strike and the drop come at Skill_1's frame, 0.9 s in — bosses.js atSpell)
  const turns = turnsOf(h, e, 60, swings, (k, o) => k === 'enemySkill' && /^equip/.test(o.ability));
  const cost = ov.enemy_9032_aclionk.skills.find((s) => s.prefabKey === 'equip').spCost;
  const casts = turns.filter((t) => t[1] === 'cast');
  assert.ok(casts.length >= 1 && casts[0][0] >= cost, `王权号令 at ${casts.map((t) => t[0].toFixed(2))}`);
  assert.equal(h.eventsOf('fx').filter((f) => f[1] === 'telegraph' && f[4].kind === 'royalDecree').length, casts.length, 'every decree is a slot cast');
  turnsSpaced(turns, e.s.interval, '阿利斯泰尔');
});

test('盐风主教昆图斯 【断裂生殖】: once the branch dslily_dstnta is spent it is no longer ready — it leaves the attack\'s turn to the attack', () => {
  const ov = { enemy_1521_dslily: { skills: E.enemy_1521_dslily.skills.map((s) => (s.prefabKey === 'SummonTentac' ? { ...s, initCooldown: 1, cooldown: 1 } : s)) } };
  const h = bossArena({ units: [{ chessId: 't_wall', row: 12, col: 4 }], setup(b) { b.opts.templateId = 'act1autochess_h07_04'; b.enemyOverrides = ov; } });
  h.step();
  const boss = put(h, 'enemy_1521_dslily', [3, 10], { tag: 'boss' });
  const tent = boss.mem.ab.list.find((a) => a && a.name === 'SummonTentac');
  const casts = () => h.eventsOf('fx').filter((f) => f[1] === 'enemySkill' && f[4].id === boss.id && f[4].ability === 'SummonTentac').length;
  const n = W.act1autochess_h07_04.branches.dslily_dstnta.length;
  h.runUntil(() => casts() >= n, 200);
  assert.equal(casts(), n);
  h.run(strikeOf(boss, 'SummonTentac') + 0.05);   // (the phase is taken at Skill_03's frame)
  assert.ok(!tent.cond(h.b, boss, tent), 'spent: not ready');
  const atk0 = boss.stats.attacks;
  h.run(30);
  assert.equal(casts(), n, 'no empty cast after the last phase');
  assert.ok(boss.stats.attacks > atk0, 'it keeps attacking');
});

test('“碎铳之簧” 法术护盾 (9018) passes every adjustment to 铳 — damage, healing (before the clamp, natural regeneration aside) and element damage; 9019 / 9020 only damage', () => {
  for (const key of ['enemy_9018_actrpa', 'enemy_9019_actrpb', 'enemy_9020_actrpc']) {
    const h = bossArena({ units: [{ chessId: 't_gun', row: 12, col: 3 }] });
    h.step();
    put(h, 'enemy_9017_achunt_2', [3, 18], { tag: 'boss' }).profile.noAttack = true;
    const sp = put(h, key, [3, 10], { tag: 'part' });
    sp.profile.noAttack = true;
    const healer = put(h, 'enemy_1007_slime', [3, 6]);
    const pool0 = h.b.sharedBoss.hp;
    sp.hp = sp.s.maxHp - 20;
    h.b.heal(healer, sp, 200);                                               // 20 missing: the modifier is 200
    h.b.heal(sp, sp, 30, { regen: true });                                    // natural regeneration: not a modifier
    const gauge = h.b.dealDamage(null, sp, { type: 'element', element: 'burn', amount: 10 });
    const want = key === 'enemy_9018_actrpa' ? 200 + gauge : 0;
    approx(pool0 - h.b.sharedBoss.hp, want, 1e-6, key);
    if (key === 'enemy_9018_actrpa') assert.ok(gauge > 0);
  }
});

test(`${nm('enemy_1367_dseed')}: loses ${tb('enemy_1367_dseed', 'Passive.hp_ratio') * 100} % of its max HP every second and is gone within 10 s — no kill, no count`, () => {
  const h = arena();
  h.step();
  const e = put(h, 'enemy_1364_spnaxe_2', [10, 7]);
  const total = h.b.total, killed0 = h.b.killed, inTotal0 = h.b.killedInTotal;
  killed(h, e, null);
  const k0 = h.b.killed, kIn0 = h.b.killedInTotal;
  const seeds = alive(h, 'enemy_1367_dseed');
  assert.equal(seeds.length, tb('enemy_1364_spnaxe_2', 'Summon.cnt'));
  h.run(3.05);
  for (const d of seeds) approx(d.hp, d.s.maxHp * (1 - 3 * tb('enemy_1367_dseed', 'Passive.hp_ratio')), 1e-6, 'three seconds');
  h.run(7);
  assert.ok(seeds.every((d) => !d.alive), 'bled out by 10 s');
  assert.equal(h.b.total, total);
  assert.equal(h.b.killed, k0, 'its loss is no kill');
  assert.equal(h.b.killedInTotal, kIn0);
  assert.ok(k0 >= killed0 && kIn0 >= inTotal0);
  checkInvariants(h.b);
});

test(`${nm('enemy_10097_crshd')}: front by grid column — an attacker in its own column is never in front, a column ahead always`, () => {
  const h = arena({ units: [{ chessId: 't_gun', row: 10, col: 5 }], kits: { t_gun: NOATK } });
  h.step();
  const d = put(h, 'enemy_10097_crshd', [11, 6], { move: true, route: { motion: 'WALK', start: [11, 6], end: [11, 2], checkpoints: [] } });
  h.run(0.5);                                                                // walks left: faces −x
  const g = h.unit('t_gun');
  const cut = 1 - tb('enemy_10097_crshd', 'weakness.damage_resistance');
  const hit = () => h.b.dealDamage(g, d, { amount: 1000, type: 'phys' });
  d.mem.ab.list.find((a) => a && a.facing != null).facing = -1;
  d.x = 5.4; d.y = 11;                                                      // same column 5 as the gun, the gun 0.4 to its left
  approx(hit(), 1000 - d.s.def, 1e-6, 'same column: no reduction');
  d.x = 6.4;                                                                // column 6: the gun one column ahead
  approx(hit(), (1000 - d.s.def) * cut, 1e-6, 'one column ahead: reduced');
});

// docs/rules/sim.md 「적 스킬 = 일반 공격 차례」 시작에 고르는 대상: these abilities' `_selectTargetTiming` is 0 (AT_BEGINING) —
// their targets are taken as the cast begins and the spell goes to those still alive on the field
test('boss skills take their targets as the cast begins — 盐风主教昆图斯 【大潮】, 阿利斯泰尔 【王权号令】, 假想敌：管 【裂管之奏】', () => {
  /** Run until `e` begins casting `name`; `onStart` runs then, before the kit takes its targets (castSkill's fx comes first). */
  const untilCast = (h, e, name, onStart, max = 90) => {
    let at = null;
    const fx = h.b.fx.bind(h.b);
    h.b.fx = (k, o) => { if (k === 'enemySkill' && o.id === e.id && o.ability === name && at == null) { at = h.b.time; onStart(); } return fx(k, o); };
    for (let t = 0; t < max && at == null; t += h.TICK) h.step();
    assert.ok(at != null, `${name} cast`);
    return at;
  };
  const hide = (h, u, dur) => h.b.addBuff(u, { key: 't:hide', duration: dur, flags: { untargetable: true } });
  // 【大潮】 every operator it can select as it begins: one untargetable then (0.1 s) and back before the spell (0.333 s) is spared
  {
    const tpl = W.act1autochess_h07_04;
    const ov = JSON.parse(JSON.stringify(tpl.overrides));
    for (const s of ov.enemy_1521_dslily.skills) s.initCooldown = s.prefabKey === 'Tidewater' ? 1 : 999;
    const h = bossArena({ units: [{ chessId: 't_wall', row: 10, col: 9 }, { chessId: 't_wall2', row: 12, col: 4 }], setup(b) { b.enemyOverrides = ov; } });
    h.step();
    const e = put(h, 'enemy_1521_dslily', [3, 10], { tag: 'boss' });
    const [a, c] = [h.unit('t_wall'), h.unit('t_wall2')];
    const hits = hitsBy(h, e);
    const t0 = untilCast(h, e, 'Tidewater', () => hide(h, c, 0.1));
    h.run(strikeOf(e, 'Tidewater') + 0.1);
    const tide = hits.filter((x) => x.t >= t0 && x.type === 'arts');
    assert.ok(tide.some((x) => x.to === a), '大潮 strikes the operator it took');
    assert.ok(!tide.some((x) => x.to === c), '大潮: the one untargetable as it began is spared, though targetable again at the spell');
  }
  // 【王权号令】 its target as it begins: gone before Skill_1's frame (0.9 s) — no strike and no drop on the other operator
  for (const killFirst of [false, true]) {
    const tpl = W.act1autochess_h07_06;
    const ov = JSON.parse(JSON.stringify(tpl.overrides));
    const h = bossArena({ units: [{ chessId: 't_wall', row: 10, col: 9 }, { chessId: 't_wall2', row: 11, col: 9 }], setup(b) { b.enemyOverrides = ov; } });
    h.step();
    const e = put(h, 'enemy_9032_aclionk', [3, 11], { tag: 'boss' });
    const [a, c] = [h.unit('t_wall'), h.unit('t_wall2')];
    // (in the attack's slot: the strike and the drop wait for Skill_1's frame — bosses.js atSpell)
    const t0 = untilCast(h, e, 'equip', () => hide(h, c, 0.1));
    h.run(0.3);
    if (killFirst) h.b.kill(a, null);
    h.run(strikeOf(e, 'equip') - (h.b.time - t0) + 0.2);
    const decrees = h.eventsOf('fx').filter((f) => f[1] === 'telegraph' && f[4].kind === 'royalDecree' && f[4].id === e.id);
    const drops = h.eventsOf('fx').filter((f) => f[1] === 'equip' && !f[4].kind).length;   // a piece dropped (bosses.js decree)
    if (!killFirst) assert.ok(decrees.length === 1 && decrees[0][2] === a.tileC && decrees[0][3] === a.tileR && drops === 1, '王权号令 on its target');
    else assert.ok(decrees.length === 0 && drops === 0, '王权号令: its target fell first — no shot, no strike, no drop');
  }
  // 【裂管之奏】 the dark 余音 there as it begins: one placed after the start takes none of its shots
  {
    const h = pipeArena('act1autochess_h07_03', 9);
    const e = put(h, 'enemy_9021_acduml', [3, 12], { tag: 'boss' });
    const hits = hitsBy(h, e);
    h.run(41);
    for (const o of alive(h, ECHO)) h.b.kill(o, null);
    const echo = put(h, ECHO, [3, 6], { tag: 'part', mods: { hpMul: 3 } });
    const t0 = untilCast(h, e, '1', () => {});
    h.run(0.5);
    const late = put(h, ECHO, [5, 6], { tag: 'part', mods: { hpMul: 3 } });
    h.run(strikeOf(e, '1') + 1.5 - (h.b.time - t0));
    const shots = (u) => hits.filter((x) => x.t >= t0 && x.to === u && x.tags.includes('echoStrike')).length;
    assert.equal(shots(echo), 3, 'the 余音 there as it began takes the three shots');
    assert.equal(shots(late), 0, 'one placed after the start takes none');
  }
});
