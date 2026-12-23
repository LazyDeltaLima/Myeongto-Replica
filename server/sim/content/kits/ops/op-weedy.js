// server/sim/content/kits/ops/op-weedy.js — 温蒂 (char_400_weedy) 自选 operator kit: 6★ 推击手 (特种), an owned-6★ pick of the
// tier-5 and tier-6 自选 slots; every skill, both talents, the trait, both modules (PUS-X 仿生海龙改型, PUS-Y 新型仿生原型) at
// every form, and the kit of her summon 工程蓄水炮 (token_10009_weedy_cannon). Kit contract and the 自选 rules: ../README.md
// ("How to add an operator (自选)").
//
// Forms (data/backups.json units.char_400_weedy, the DIY slot statuses): normal = E2 Lv1, skills at rank 4, no module;
// elite = E2 Lv60, rank 7, the picked module at stage 1 (tier 5) or 3 (tier 6). Full potential (the owner's decision of 2026-10-07).
// Sources: character_table / skill_table / battle_equip_table / token_table (zh_CN, as built into backups.json; the cannon's
// owner-form / module variants) and PRTS 温蒂 (蓄水炮强化 备注 "天赋文本后半段效果（及模组效果）的作用对象为温蒂自身"; S2 "攻击间隔增大
// (+220%)", 备注 "溅射范围为0.9半径"; S3 备注 "蓄水炮以温蒂的攻击力进行发射…技能范围内没有敌人时温蒂/蓄水炮不会对应发射出液氮炮 /
// 自身优先攻击剩余路径最短的敌人，水炮优先攻击距离自身最近的敌人；液氮炮溅射范围半径1.2，均可对空 / “正比于距离的真实伤害”即…
// 移动创伤（1200伤害/格），再次施加…时仅刷新BUFF的持续时间，不改变真实伤害的来源与每格伤害比例"), PRTS 工程蓄水炮 (备注 "持有禁疗 /
// 蓄水炮的技能和攻击均优先选择离自身最近的敌人作为目标 / 普通攻击…该位移效果仅对前方三格内的地面敌方单位生效 / 部署后20秒自动撤退";
// 技能备注 "蓄水炮进行的发射除基本力度外均以本体的数值为准"), PRTS 特殊机制 移动创伤 (every 0.066 s and once at the end: (distance
// moved since the last update) × 每格伤害 预计算的真实持续伤害, nothing when the difference is > 4 tiles), PRTS 卫戍协议/帮助 (a
// placed summon deploys with the board; "若召唤物在战斗期间退场，将在满足条件后立即原地再部署1个"; a summon's manual skill is
// force-opened).
// - Trait (推击手) "同时攻击阻挡的所有敌人 / 可以放置于远程位": the profession default (pusher `hitAllBlocked`, block 2; melee,
//   ground-only — PRTS 分支特性信息 推击手) and the placement rule of the prep (shared/highGround.js: her trait line lets the
//   match put her on a 高台, where she attacks and blocks nothing). Module PUS-X "可以放置于远程位，并返还该次部署费用的一半"
//   (trait bb value): a redeployment on a ranged (高台) tile gives value × her cost back (as 见行者's PUS-X; the battle-start
//   deployment costs nothing). Module PUS-Y "阻挡2个及以上敌人时自身推力增加一级" (trait bb cnt / base_force_level): her
//   pushes +base_force_level while she blocks ≥ cnt enemies.
// - T1 工程蓄水炮 (the cannon, a hand piece the player places — "部署位置=全部位"): deploys with the board, leaves 20 s after
//   each deployment (its talent `duration`) and comes back on its tile after its redeploy time (35 s; PUS-Y stage 3 "再部署
//   时间减少8秒": the module variant's 27 s), paying its 5 DP, while she is on the field (the official token card's
//   `TokenCard.m_hostIsAlive`, as 鸿雪's 打字机). The cannon: untargetable ("不会受到攻击": its prefab's `_category` 2, which no
//   enemy selector takes — no 无敌 flag, only 禁疗), blocks nothing, 3-2 range, ranged physical, the nearest ground enemy to
//   itself first (its attack selector: `_targetMotion` WALK_ONLY, `_postFilter` DIST_TO_SOURCE_ASC — no air units); each
//   attack pushes its target 小力 + 蓄水炮强化's base_force_level along its facing — a ground enemy on the three tiles ahead
//   only. Its skill (the copy of S3 the data gives, sktok_weedy_token, MANUAL, 0 SP) is cast by the automatic
//   operations like any MANUAL skill, by the data's DEFAULT on its 4-1 (no mode row for it): free, once per deployment
//   (the engine's 0-SP rule). The client before the 2026-12-02 patch recast it after every block while an enemy stood
//   there (0 SP is always enough, nothing on that path reads the prefab's `_isRemoteControlled`); the 2026-12-02 patch
//   notes fixed 温蒂's and 鸿雪's summons misfiring their effects, which is read as that recast and withdrawn (maintainer
//   decision 2026-12-02) [ASSUMED·CN: the tables show no trace of the fix (still no skillTriggerDataList row) — what the
//   fixed CN client casts is not settled; once per deployment, as before] — and it also fires with every S3 of hers
//   while it stands within `dist` (1) tiles of her, Manhattan, as she starts it (her S3's TriggerTokenSkillWithinManhattanDistance →
//   Character.RemoteTrigSkill: the cannon casts its own skill). Its shot leaves at its Skill clip's OnAttack frame (0.333 s,
//   `_waitForAttackEvent`) at the nearest enemy of its 4-1 taken as the cast starts. It fires with her ATK at its cast but as its own damage (the official
//   cannon skill: SetAtkScaleAsHostBased turns its atk_scale into atk_scale × her ATK ÷ its own ATK, so the hit, its 移动创伤
//   and their kills are the cannon's, as 白铁's 铁钳号 and W's mines) and with its own force (+1 by 蓄水炮强化).
// - T2 蓄水炮强化 (the cannon's talent, x-5): while the cannon stands on one of the 4 tiles around her she gains `sp` SP every
//   `interval` s of it (3 s; PUS-X stage 2+: 2.5 / 2 s — the module's token variant) and, PUS-X stage 2+, ATK +atk (the module's
//   hidden token talent, 15 % / 20 %; PRTS 备注: on 温蒂 herself). The clock runs while she is there and starts again on each
//   entry (the official cannon talent: an AuraAbility giving her `periodic_sp`, `_removeBuffWhenTargetLeave`, the first SP one
//   interval in).
// - S1 炮管敲击 (AUTO, data DEFAULT — a "next attack"): that attack (every enemy she blocks) at atk_scale × ATK, each target
//   pushed along her facing with `force` (中力) and 晕眩 `stun` s.
// - S2 水炮模式 (AUTO, 持续时间无限; SP_FULL — a mode switch on herself, the owner's AUTO rule): attack interval ×(1 +
//   base_attack_time) (PRTS lists it as a ratio, "+220%"), ATK +atk, range +ability_range_forward_extend, a ranged attack
//   — one shot with a 0.9-tile splash (PRTS 备注), ground units only (the official S2 mode: its selector and its projectile's
//   splash are `_targetMotion` WALK_ONLY) — every enemy it hits pushed with base_force_level (小力) along her facing.
// - S3 液氮大炮 (MANUAL, data DEFAULT on its 4-1 box): at once, the enemy of the 4-1 with the shortest remaining path and
//   every enemy within 1.2 of it (air units too) take atk_scale × ATK arts, the 移动创伤 (`value` × `dist` per tile moved,
//   true damage, `duration` s) and a push of `force` along her facing; the cannon fires too (above). The shot flies
//   (`projectile_weedy_s3`, `_alwaysHitTraceTargetInTheEnd`, the splash on arrival — her S3's and the cannon skill's shot
//   records: data `shot.skills[2]` / `skillShots`, the muzzle → the target's hit point at `_speed` 8, shared/tier1.js
//   shotPath; docs/rules/sim.md 「투사체의 출발·도착 점」): the target is taken as the cast
//   starts, the damage, the 移动创伤 and the pushes come where it is when the shot lands. Pushes go along the shooter's facing
//   (the official `knockback[dir]`: `_useSourceDirection` — a target within 45° of it and over 0.25 tile away, else away
//   from the shooter at force level −2, Battle.push).

import { num, traitBb, skillRec, up, giveSp, shotPath, shotCollider } from '../shared/tier1.js';
import { stepOf, STEP_PER_TICK } from '../shared/bounds.js';
import { absoluteRangeKeys } from '../../../targeting.js';
import { bodyInRange } from '../../../body.js';
import { hypot } from '../../../detmath.js';
import { linkShot } from '../../../linkcast.js';
import { normSkillCast } from '../../../simdata.js';
/** @import { KitFns, KitChess, KitSpec, Bb, Grid } from '../shared/tier1.js' */
/** @import { Battle } from '../../../Battle.js' */
/** @import { Unit } from '../../../units.js' */
/** @import { BuffRec } from '../../bonds/shared.js' */
/** @import { ShotHit } from '../../../ai.js' */

const S1 = 'skchr_weedy_1';
const S2 = 'skchr_weedy_2';
const S3 = 'skchr_weedy_3';
export const CANNON = 'token_10009_weedy_cannon';
/** S3's / the cannon skill's 4-1 when the data carries no grid. */
const GRID_4_1 = Object.freeze([[0, 0], [0, 1], [0, 2], [0, 3], [0, 4]]);
/** S2's projectile; its CircleCollider2D `radius` is the splash radius (PRTS 备注 "溅射范围为0.9半径": shotCollider). */
const WATER_SHOT = 'projectile_weedy_s2';
/** S3's and the cannon skill's projectile (the cannon's `skillShots` record is the same one); its `radius` is the 液氮炮 splash radius (PRTS 备注 "液氮炮溅射范围半径1.2": shotCollider on 温蒂's records). */
const NITRO_SHOT = 'projectile_weedy_s3';
/** The 移动创伤 buff on an enemy (one per enemy whoever applies it — PRTS: a new one only refreshes its duration). */
export const RUPTURE_KEY = 'weedy:rupture';
/** PRTS 特殊机制 移动创伤: an update whose distance difference is above this deals nothing. */
const RUPTURE_MAX_STEP = 4;
/** 工程蓄水炮's life when the token carries no `duration` talent (E2: 20 s). */
const LIFE_FALLBACK = 20;
const TAG_NITRO = 'weedy:nitro';

/** @param {KitChess} chess @param {string} id */
const bbOf = (chess, id) => skillRec(chess, id)?.bb ?? {};
/**
 * First talent of a normalised token def whose blackboard holds `key` (token talents keep no index).
 * @typedef {{ bb?: Record<string, unknown> } | null} TokTalent
 * @param {{ talents?: TokTalent[] | null } | null | undefined} def @param {string} key @param {string | null} [not]
 */
const tokTalent = (def, key, not = null) => (def?.talents ?? []).find((/** @type {TokTalent} */ t) => t && t.bb && t.bb[key] != null && (not == null || t.bb[not] == null)) ?? null;
/** Push direction along a unit's facing (knockback[dir]). @param {Unit} u */
const along = (u) => ({ x: u.fwd[1], y: u.fwd[0] });
/** On one of the 4 tiles around (周围4格). @param {Unit} a @param {Unit} b */
const beside = (a, b) => Math.abs(a.tileR - b.tileR) + Math.abs(a.tileC - b.tileC) === 1;

/**
 * 移动创伤 (PRTS 特殊机制) on enemy `e`: for `duration` s every `interval` s — and once more at the end — the distance it
 * moved since the last update × `perTile` as true 持续伤害 from `src` (none when that difference is > 4 tiles). A new
 * application while one runs only refreshes its duration: the source and the per-tile damage stay the first one's.
 * @param {Battle} battle @param {Unit} src @param {Unit} e @param {{ duration: number, perTile: number, interval: number }} opts
 */
export function rupture(battle, src, e, { duration, perTile, interval }) {
  if (!e || !e.alive || !(duration > 0) || !(perTile > 0)) return;
  const cur = /** @type {BuffRec | null} */ (e.findBuff(RUPTURE_KEY));
  if (cur) {
    cur.timeLeft = Math.max(cur.timeLeft, duration);
    cur.duration = Math.max(cur.duration, duration);
    return;
  }
  const st = { x: e.x, y: e.y, moved: 0, acc: 0 };
  /** @param {Unit} u */
  const step = (u) => { st.moved += hypot(u.x - st.x, u.y - st.y); st.x = u.x; st.y = u.y; };
  /** @param {Unit} u */
  const flush = (u) => {
    const m = st.moved;
    st.moved = 0;
    if (!(m > 1e-9) || m > RUPTURE_MAX_STEP || !u.alive) return;
    battle.dealDamage(src, u, { amount: m * perTile, type: 'true', canDodge: false, isSkill: true, tags: ['skill', 'dot', RUPTURE_KEY] });
  };
  const iv = interval > 0 ? interval : 0.066;
  battle.addBuff(e, {
    key: RUPTURE_KEY, duration, source: src, tags: ['skill'], data: st,
    onTick: ({ unit, dt }) => {
      step(unit);
      st.acc += dt;
      if (st.acc + 1e-9 >= iv) { st.acc -= iv; flush(unit); }
    },
    onExpire: ({ unit }) => { step(unit); flush(unit); },
  });
}

/**
 * One 液氮炮 of `shooter` (温蒂 or her cannon): the target of the skill range (`grid`, the shooter's facing) — `pick`
 * 'path' = the shortest remaining path (温蒂), 'nearest' = nearest to the shooter (the cannon) — and every enemy within
 * `splash` (the shot's collider radius) of it: atk_scale × 温蒂's ATK arts from `src`, the 移动创伤, a push of `force` along the shooter's facing.
 * Returns false when no enemy can be selected there (nothing fires).
 * @param {Battle} battle
 * @param {{ shooter: Unit, grid?: ReadonlyArray<ReadonlyArray<number>>|null, pick?: 'path' | 'nearest' }} opts
 *   (`pick` left out: 'path')
 */
export function nitroTarget(battle, { shooter, grid, pick }) {
  const keys = absoluteRangeKeys(grid ?? GRID_4_1, shooter.tileR, shooter.tileC, shooter.dir, 0);
  const cands = battle.enemiesInKeys(keys, shooter, { canHitFly: true });
  const key = pick === 'nearest' ? (/** @type {Unit} */ e) => hypot(e.x - shooter.x, e.y - shooter.y) : (/** @type {Unit} */ e) => battle.remainingDistance(e);
  let target = null, best = Infinity;
  for (const e of cands) {
    const v = key(e);
    if (v < best - 1e-9 || (Math.abs(v - best) <= 1e-9 && target && e.spawnSeq < target.spawnSeq)) { best = v; target = e; }
  }
  return target;
}

/**
 * @param {Battle} battle
 * @param {{ shooter: Unit, src: Unit, atk: number, sbb: Bb, splash: number, shot: Parameters<typeof shotPath>[1], grid?: Grid | null, force: number, pick?: 'path' | 'nearest', target?: Unit | null }} opts
 *   `shot`: the projectile's record
 */
export function liquidNitrogen(battle, { shooter, src, atk, sbb, splash, shot, grid, force, pick, target = nitroTarget(battle, { shooter, grid, pick }) }) {
  if (!target) return false;
  const amount = atk * num(sbb.atk_scale, 1);
  // 移动创伤 `value` per tile (PRTS "1200伤害/格"; `dist` is the reach of the cannon trigger, not a factor)
  const rup = { duration: num(sbb.duration), perTile: num(sbb.value), interval: num(sbb.interval, 0.066) };
  const dir = along(shooter);
  const from = { x: shooter.x, y: shooter.y, fwd: shooter.fwd };   // the push is the shooter's as it fired (knockback[dir])
  /** @param {number} x @param {number} y @param {Unit | null} [only] the one it hits (a cut one: its target) */
  const land = (x, y, only = null) => {
    battle.fx('frostNova', { x, y, r: splash, id: shooter.id, src: shooter.id, target: target.id, dmgType: 'arts', skill: 'weedy_3' });
    for (const e of only ? [only] : battle.foesInRadius(x, y, splash, true)) {
      if (!e.alive) continue;
      // the shot's hit effects on the target it traced (render/fx/kitofficial.js hit.weedy) — the projectile's, played whatever
      // the damage comes to (also on a cancelled hit: 'voidHit')
      battle.dealDamage(src, e, { amount, type: 'arts', isSkill: true, tags: ['skill', TAG_NITRO], moment: e === target ? 'projectile_weedy_s3' : undefined, momentOnVoid: true });
      if (!e.alive) continue;
      rupture(battle, src, e, rup);   // before the push: the push's displacement counts
      battle.push(e, force, { from: shooter.alive ? shooter : from, dir, shot: true });
    }
  };
  // projectile_weedy_s3 by its record (`shot`: her S3's shot.skills[2], the cannon's skillShots.sktok_weedy_token) from the
  // shooter's muzzle to the target's hit point at its `_speed` (shared/tier1.js shotPath; docs/rules/sim.md 「투사체의 출발·도착
  // 점」), landing where the target is (or was, if it fell: `_alwaysHitTraceTargetInTheEnd`); the shooter's cast waits for
  // it (linkcast.js: cut before — she or the cannon left —, it hits its target alone at once). A flying shot's
  // damage is 远程途径 (damage.js isProjectile), as the official projectile's.
  const { speed, ends } = shotPath(shooter, shot, target);
  const p = battle.addProjectile({ from: shooter, target, speed, ends, visual: 'none', source: shooter, hitDead: true,
    onHit: (/** @type {ShotHit} */ c) => land(c.x, c.y),
    onCut: (/** @type {ShotHit} */ c) => { if (c.target) land(c.target.x, c.target.y, c.target); } });
  linkShot(shooter, p);
  return true;
}

/** 温蒂's deployed cannons. @param {Battle} battle @param {Unit} unit */
const cannonsOf = (battle, unit) => battle.allyUnits.filter((a) => a.kind === 'token' && a.defId === CANNON && a.ownerUnit === unit && a.alive && a.deployed);

/**
 * How the cannon's skill is cast, as 温蒂's S3 is (its prefab sktok_weedy_token: `_switchToState` 1, `_timeMode` 1, `_maxAnimScale` 1,
 * `_waitForProjectileInvalid` 1; the shot's `_alwaysHitTraceTargetInTheEnd`): its Skill clip plays at its own speed whatever its
 * ASPD, it does not attack meanwhile, and the cast lasts until the clip is over and the shot has landed (linkcast.js). A summon's skill
 * has no `cast` in the data: the clip is its `skillShots` record's. @param {{ clip?: string, cd?: number, at?: number }} shot
 */
const cannonCast = (shot) => normSkillCast({ mode: 'state', aimSelf: 1, time: 1, clip: shot.clip, dur: shot.cd, hit: shot.at, link: { bare: 1, trace: 1 }, max: 1 });

/** The cannon's kit: its attack push, its skill, 蓄水炮强化 on 温蒂, its life and its redeploys. `owner` = 温蒂. @param {Unit} t @param {Unit} owner @returns {KitSpec} */
function cannonKit(t, owner) {
  const def = t.def;
  const life = num(tokTalent(def, 'duration')?.bb?.duration, LIFE_FALLBACK);
  const boost = tokTalent(def, 'base_force_level')?.bb ?? {};                 // 蓄水炮强化: base_force_level, interval, sp
  const forceUp = num(boost.base_force_level);
  const every = stepOf('interval', num(boost.interval), 1), sp = num(boost.sp);
  const atkUp = num(tokTalent(def, 'atk', 'base_force_level')?.bb?.atk);      // PUS-X stage 2+: 温蒂 ATK +atk beside it
  const sk = def.skill ?? null;
  const sbb = sk?.bb ?? {};
  const shot = def.skillShots?.[sk?.id ?? ''] ?? null;   // projectile_weedy_s3 from its muzzle (tools/build-data.mjs tokenSkillShots)
  const AHEAD = [[0, 1], [0, 2], [0, 3]];
  let castAtk = 0;   // 温蒂's ATK as its skill was cast
  return {
    skill: sk ? {
      kind: 'instant',
      // its own cast or one 温蒂's S3 calls (Character.RemoteTrigSkill): the nearest enemy of its 4-1 taken as it starts
      // (`_selectTargetTiming` 0), 温蒂's ATK then (SetAtkScaleAsHostBased.OnCastStart), the shot at its Skill clip's OnAttack
      // frame (`_waitForAttackEvent`; none when it left or the enemy is gone by then)
      onStart({ battle, unit, skill }) {
        skill.castPick = nitroTarget(battle, { shooter: unit, grid: sk.rangeGrid ?? GRID_4_1, pick: 'nearest' });
        castAtk = owner.s.atk;
      },
      onStrike({ battle, unit, skill }) {
        const target = skill.castPick;
        if (target?.alive) liquidNitrogen(battle, { target, shooter: unit, src: unit, atk: castAtk, sbb, splash: shotCollider(owner.def, NITRO_SHOT, sbb).radius, shot, force: num(sbb.force) + forceUp });
      },
    } : null,
    trait: {
      priority: 'nearest',
      canHitFly: false,   // its attack selector: `_targetMotion` WALK_ONLY
      // "能攻击单个敌人并将其小力度地推开，该位移效果仅对前方三格内的地面敌方单位生效"
      afterHit(battle, unit, target) {
        if (!target || !target.alive || target.side !== 'enemy' || target.isFlying) return;
        const ahead = new Set(absoluteRangeKeys(AHEAD, unit.tileR, unit.tileC, unit.dir, 0));
        if (!bodyInRange(target, ahead)) return;
        battle.push(target, forceUp, { from: unit, dir: along(unit), shot: true });
      },
    },
    install(battle, unit) {
      if (unit.skill && shot) unit.skill.cast = cannonCast(shot);
      battle.addBuff(unit, { key: 'trait:weedyCannon', flags: { noHeal: true }, persist: true, allowDead: true });   // 持有禁疗
      // 部署后20秒自动撤退 (no life bar: its prefab has no SpShowBuff buff — content/tokens.js startCountdown)
      battle.on('deploy', (ctx) => {
        if (ctx.unit !== unit || !(life > 0)) return;
        const seq = unit.deploySeq;
        battle.after(life, () => { if (unit.alive && unit.deploySeq === seq) battle.retreat(unit, { reason: 'expired', permanent: true, dying: true }); }, { owner: unit });
      }, { owner: unit });
      // back on its tile after its redeploy time, paying its cost, while 温蒂 is on the field (the piece is kept) — in the
      // automatic deployment pass (Battle.awaitRedeploy: one piece of the field per 0.2 s)
      battle.on('death', (ctx) => {
        if (ctx.unit !== unit || battle.finished) return;
        unit.removed = false;
        const at = battle.time + Math.max(0, num(unit.base.respawnTime));
        battle.awaitRedeploy(unit, (b) => b.time + 1e-9 >= at && up(owner) && b.redeploy(unit, { free: false }));
      }, { owner: unit, priority: -10 });
      // 蓄水炮强化 on 温蒂: +sp SP every `interval` s beside her; PUS-X stage 2+: her ATK +atk meanwhile
      let acc = 0;
      const atkKey = `talent:weedy:cannonAtk:${unit.id}`;
      battle.on('tick', ({ dt }) => {
        const on = up(unit) && up(owner) && beside(unit, owner);
        if (!on) {
          acc = 0;
          if (atkUp && owner.findBuff(atkKey)) battle.removeBuff(owner, atkKey);
          return;
        }
        if (atkUp && !owner.findBuff(atkKey)) battle.addBuff(owner, { key: atkKey, mods: { atkPct: atkUp }, source: unit, tags: ['talent'] });
        if (!(every > 0) || !(sp > 0)) return;
        acc += dt;
        let guard = 0;
        while (acc + 1e-9 >= every && guard++ < STEP_PER_TICK) { acc -= every; giveSp(owner, sp); } // loop-cap: stepOf interval
      }, { owner: unit });
    },
  };
}

/** @type {KitFns} */
export default {
  char_400_weedy: (bb, chess, def) => {
    const tb = traitBb(chess);                         // PUS-X: value; PUS-Y: cnt / base_force_level
    const b1 = bbOf(chess, S1), b2 = bbOf(chess, S2), b3 = bbOf(chess, S3);
    const s3 = skillRec(chess, S3);
    const blockCnt = num(tb.cnt), blockForce = num(tb.base_force_level);
    const waterSplash = shotCollider(def, WATER_SHOT, b2).radius, nitroSplash = shotCollider(def, NITRO_SHOT, b3).radius;
    /**
     * PUS-Y: +base_force_level while she blocks ≥ cnt enemies — counted when the attack starts (`weedyBlocked`, set at
     * `beforeAttack`: the first push of an attack frees an enemy before the second is pushed) or when S3 is cast.
     * @param {Unit} u @param {number} [n]
     */
    const bonus = (u, n = u.mem.weedyBlocked ?? u.blocking.length) => (blockForce && blockCnt > 0 && n >= blockCnt ? blockForce : 0);
    return {
      skills: {
        [S1]: {
          kind: 'instant',
          attack: {
            atkScale: num(b1.atk_scale, 1),
            onHit({ battle, unit, target }) {
              if (!target || !target.alive || target.side !== 'enemy') return;
              battle.applyStatus(target, 'stun', { duration: num(b1.stun), source: unit });
              battle.push(target, num(b1.force) + bonus(unit), { from: unit, dir: along(unit) });
            },
          },
        },
        [S2]: {
          kind: 'toggle',
          trigger: { rule: 'SP_FULL' },
          mods: { atkPct: num(b2.atk), batPct: num(b2.base_attack_time) },
          targeting: { rangeExtend: num(b2.ability_range_forward_extend) },
          attack: {
            attack: 'ranged', projectile: 'bomb', splashRadius: waterSplash, canHitFly: false, hitAllBlocked: false, maxTargets: 1,
            // every enemy the shot hits is pushed once the hit is resolved (a push of the main target inside the hit would
            // move the splash centre: ai.js resolveHit centres it on the target after the main hit's callbacks)
            onEachHit({ unit, target }) {
              if (target && target.side === 'enemy') (unit.mem.weedyWet ??= []).push(target);
            },
            onHit({ battle, unit }) {
              const list = unit.mem.weedyWet ?? [];
              unit.mem.weedyWet = [];
              const f = num(b2.base_force_level) + bonus(unit);
              for (const e of list) if (e.alive) battle.push(e, f, { from: unit, dir: along(unit), shot: true });
            },
          },
        },
        [S3]: {
          kind: 'instant',
          onStart({ battle, unit, skill }) {
            skill.castPick = nitroTarget(battle, { shooter: unit, grid: s3?.rangeGrid ?? GRID_4_1 });   // (`_selectTargetTiming` 0)
            // "如果蓄水炮在周围4格内的话也会同样进行发射": her S3's buff weedy_s_3[call_token_skill] (ON_BUFF_START,
            // TriggerTokenSkillWithinManhattanDistance) has each cannon of hers within `dist` tiles (Manhattan) cast its own
            // skill (Character.RemoteTrigSkill → BasicSkill.IsTriggerable — not the automatic operations' once-per-deployment).
            // IsTriggerable asks CastSkill.IsAvailable, which waits for the cannon ability's Ability.get_isReady: its cooldown,
            // the Skill clip's own length from its last cast (`_timeMode` 1: AbstractAnimatedAbility.DoAttach writes it once, and
            // OnAttackTimeChanged leaves it alone — no ASPD in it), and that cast over, its shot landed (cannonCast): a cannon that
            // fired its own skill just before her S3 starts does not fire again
            const reach = num(b3.dist, 1);
            for (const c of cannonsOf(battle, unit)) {
              if (Math.abs(c.tileR - unit.tileR) + Math.abs(c.tileC - unit.tileC) > reach || !c.canAct || !c.skill || c.skill.pending) continue;
              if (battle.time < c.skill.nextCastAt - 1e-9) continue;
              c.skill.activate('weedy', { free: true });
            }
          },
          onStrike({ battle, unit, skill }) {
            if (skill.castPick?.alive) liquidNitrogen(battle, { target: skill.castPick, shooter: unit, src: unit, atk: unit.s.atk, sbb: b3, splash: nitroSplash, shot: unit.def?.shot?.skills?.[2], force: num(b3.force) + bonus(unit, unit.blocking.length) });
          },
        },
      },
      talents: [
        // 工程蓄水炮 (and 蓄水炮强化, the cannon's own talent): her cannon pieces run the cannon's kit — set up here, before the
        // battle starts (Battle._setupUnit with a kit, as op-bgsnow.js does for its 打字机)
        { install(battle, unit) {
          for (const t of battle.allyUnits) {
            if (t.kind !== 'token' || t.defId !== CANNON || t.ownerUnit !== unit || t.alive || t.deployed) continue;
            if (t.kit) battle.offOwner(t);
            battle._setupUnit(t, cannonKit(t, unit));
          }
        } },
        { install() {} },   // 蓄水炮强化 — the cannon's talent (cannonKit)
      ],
      install(battle, unit) {
        if (blockForce) battle.on('beforeAttack', (ctx) => { if (ctx.attacker === unit) unit.mem.weedyBlocked = unit.blocking.length; }, { owner: unit, priority: 100 });
        // PUS-X: "可以放置于远程位，并返还该次部署费用的一半" — a redeployment on a ranged tile (unit.ground false)
        const back = num(tb.value);
        if (back > 0) {
          battle.on('deploy', (ctx) => {
            if (ctx.unit !== unit || ctx.initial || unit.ground) return;
            const n = unit.base.cost * back;
            battle.addDp(unit.ownerId, n);
            battle.fx('dp', { x: unit.x, y: unit.y, n, id: unit.id });
          }, { owner: unit });
        }
      },
    };
  },
};
