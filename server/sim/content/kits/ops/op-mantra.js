// server/sim/content/kits/ops/op-mantra.js — 真言 (char_4204_mantra) 自选 operator kit: 6★ 本源术师 (术师), an owned-6★ pick of
// the tier-5 and tier-6 自选 slots; every skill, both talents, the trait and the module (PRI-X) at every form.
// Kit contract and the 自选 rules: ../README.md ("How to add an operator (自选)").
//
// Forms (data/backups.json units.char_4204_mantra, the DIY slot statuses): normal = E2 Lv1, skills at rank 4, no module;
// elite = E2 Lv60, rank 7, PRI-X at stage 1 (tier 5) or 3 (tier 6). Full potential (the owner's decision of 2026-10-07).
// Sources: character_table / skill_table / battle_equip_table (zh_CN, as built into backups.json) and PRTS 真言 (the 备注
// quoted below). 麻痹 (ba.palsy, PRTS 术语释义): each stack interrupts one normal attack of an enemy, at most 3, kept until
// used — the engine `palsy` status; the moment a stack interrupts an attack is the engine hook `palsyTrigger` (ai.js).
// - Trait (本源术师) "攻击造成法术伤害，可以造成元素伤害": the profession default (ranged arts bolt, hits air units,
//   targetable by ground enemies); 元素伤害 = the DamageInfo type 'elemental', 神经 损伤 = element 'neural' (SIM.md §3). PRI-X
//   “中枢神经探测模块” "对处于元素爆发期间的敌人造成的伤害提升至110%" (trait bb damage_scale): ×damage_scale on every damage
//   she deals to an enemy in an element burst (shared/tier5.js burstDamageUp, as 烛煌 / 妮芙).
// - T1 噤声限域 "场上敌人触发麻痹效果时立即受到相当于真言攻击力135%的元素伤害，且触发麻痹时有10%概率不消耗麻痹层数" (full
//   potential: 145 % / 13 %; bb atk_scale / prob; PRI-X stage 3: 1.7 / 0.18): 备注 "触发麻痹时指的是敌人的攻击被麻痹打断时
//   （而非获得麻痹时）", "造成的元素伤害为元素持续伤害" (tagged 'dot'), "全场光环存在0.5秒检测周期，单位无法被真言选择的情况下
//   将失去效果" (every 0.5 s the enemies she can select — not untargetable, 隐匿 or asleep; "三技能期间，此天赋的检测无视
//   隐匿与沉睡" — carry her mark), "麻痹不消耗效果在同类效果中取概率最高": two 真言 on one enemy roll once at the higher
//   chance and each deals her own hit (checked against the official client: the 麻痹 template palsy[stack] rolls one
//   DiceByBuffKeys over palsy_prob_retain, whose override group keeps one buff enabled, ordered by its priorityBBKeys prob;
//   the hit buff mantra_t_1 is disableOverride, one per 真言).
// - T2 全局洞悉 "距离真言最近的一个侵入点出场的敌人出现时立刻获得1层麻痹": at each deployment she picks the 侵入点 (the
//   stage's 'start' tiles) nearest by Manhattan distance, a tie drawn at random (备注 "优先选取距离自身曼哈顿距离最近的侵入点，
//   相同距离下随机选取"); every enemy spawning on it gets 1 麻痹 0.1 s later (备注 "【延迟麻痹】：0.1s后获得1层麻痹；付与选取
//   无视隐匿").
// - S1 共鸣溃缩 (AUTO, attack SP, data DEFAULT): the next attack deals atk_scale × ATK arts, then ep_damage_ratio of the
//   damage as 神经 损伤, then — on a target in its 神经 burst — element_atk_scale × ATK 元素伤害 (S2 备注 "伤害顺序为：法术伤害 →
//   神经损伤 → 元素伤害", the same riders).
// - S2 意识联协 (MANUAL, 25 s, data DEFAULT): attack interval base_attack_time (a flat −0.7 / −0.6 s); each attack deals
//   attack@atk_scale × ATK arts and jumps to chain_times other enemies (attack@chain.atk_scale × ATK arts each), every hit
//   with the S1 riders at attack@ep_damage_ratio / attack@element_atk_scale. 备注 "跳跃半径2.0，首次跳跃开始后弹道速度降低至
//   3.2": each jump flies at 3.2 tiles/s to the nearest not-yet-hit enemy within 2.0 tiles (checked against the official
//   client: the projectile's BounceHitBehaviour asks its NearestRangeSelector around the last target, which sorts the
//   enemies of its range by their distance to that point; its BouncedAdvancedMovement flies every leg after the first
//   reach at `_speedAfterFirstReach`, 3.2 on projectile_chr_mantra_s2). The first shot is the
//   S2 mode's official projectile (data shot projectile_chr_mantra_s2, 10 tiles/s — 备注 10).
// - S3 无言为真 (MANUAL, 40 s, data DEFAULT with its rangeId 3-17): ATK +atk, attack@max_target targets; on her range (备注:
//   【反隐】 / the overflow by 碰撞判定 — an enemy's body —, 【麻痹付与】 by the enemy's tile) enemies lose 隐匿 (reveal) and
//   their 麻痹 cap falls to 2 (text "降为2"; no blackboard key): stacks above it, held when the cap falls or gained later, become
//   "溢出麻痹" (麻痹免疫 enemies count too — 备注 "仅为令麻痹失效": the stacks 真言 gives them are kept here); each one turns
//   into an 元素伤害 bounce of atk_scale × ATK — on the holder (the step after the trigger), then (chain_times) to the nearest
//   other enemy within 2.0 tiles at 4 tiles/s, max_target hits — on the holder's 0.1 s trigger grid, 1.7 s apart
//   (OVER_TRIGGER; 备注 "跳跃间存在短暂间隔"; the bounce projectile itself waits nowhere: `_delayToBounce` 0, its
//   `_interval` unused under `_onlyCheckHitWhenReachTarget`, `_perDamageInterval` only with `_bounceTimesAsDamageTimes`), all of them
//   at once when the holder leaves the range, falls or the skill ends (备注). 【麻痹付与】: 0.1 s after the cast and whenever
//   another operator on her range starts a skill, every enemy on her range gets per_active 麻痹, max_trigger_cnt times per
//   cast, a grant with no enemy there kept (备注 "在范围内不存在可选敌方单位时保留可付与次数").

import { num, talentBb, traitBb, skillRec, batMod, up, once, shotCollider, skillBbOf } from '../shared/tier1.js';
import { elementDmg } from '../shared/tier6.js';
import { burstDamageUp } from '../shared/tier5.js';
import { hasHp } from '../../../damage.js';
import { canTargetEnemy, enemyStealthed } from '../../../targeting.js';
import { bodyInRange } from '../../../body.js';
import { COLS, PALSY_MAX } from '../../../constants.js';
import { burstLimit } from '../shared/bounds.js';
import { hypot } from '../../../detmath.js';
/** @import { KitFns } from '../shared/tier1.js' */
/** @import { Battle } from '../../../Battle.js' */
/** @import { Unit } from '../../../units.js' */
/** @import { BuffRec } from '../../bonds/shared.js' */
/** @import { ShotHit } from '../../../ai.js' */
/** @typedef {{ over: number, run: boolean, time: number, next: number }} OverRec 溢出麻痹 held, the run state, the next 0.1 s trigger */

const S1 = 'skchr_mantra_1';
const S2 = 'skchr_mantra_2';
const S3 = 'skchr_mantra_3';
const ANY = Object.freeze({ canHitFly: true });
/** 意识联协's bounce projectile; its CircleCollider2D `radius` is the jump radius (PRTS 备注 "跳跃半径2.0": shotCollider). */
const S2_SHOT = 'projectile_chr_mantra_s2';
/** A jump's speed (tiles/s), checked against the official client: the bounce projectile's BouncedAdvancedMovement flies
 *  every leg after its first reach at `_speedAfterFirstReach` (the shot records' `bounce`, read in the kit) — 意识联协's
 *  projectile_chr_mantra_s2 3.2 (its first leg `_speed` 10 is the shot; data shot.skills[1]), 无言为真's
 *  projectile_chr_mantra_s3_2 4 (its first leg `_speed` 30 starts on the holder and aims at it: `_useTargetAsStartPoint`, so
 *  it lands in its first tick; data shot.emits — the EmitProjectile of mantra_s_3[enemy_trigger], the buff mantra_s_3[enemy]
 *  hands its holder: tools/local-extract/op_projectiles.py buff_emits). PRTS 备注 "速度3.2" holds for 意识联协 only. */
const S3_SHOT = 'projectile_chr_mantra_s3_2';   // its `radius` is 无言为真's jump radius (PRTS 备注 "弹射半径2.0": shotCollider)
/** 无言为真 "麻痹层数上限降为2" (text only). */
const S3_CAP = 2;
/** 溢出麻痹 → bounce, checked against the official client: each holder's mantra_s_3[enemy_trigger] buff (its parent
 *  mantra_s_3[enemy] defaults `mantra_s_3[enemy_trigger].interval` to 0.1 — no data key) triggers every 0.1 s from the
 *  holder's entry (Buff.Reset: bb `interval`, waitFirstTriggerInterval; PrecisePeriodicTimer keeps the remainder). Idle,
 *  a trigger with 溢出麻痹 sends one and starts a run; in a run each trigger adds 0.1 to `time` and, once `time` >
 *  interval_projectile_trigger (MathUtil.GT, 1e-5 slack: 1.5 + 0.1 is the first above 1.5), resets it and sends the next
 *  one — or, none left, ends the run. So bounces are 1.7 s apart and a new 溢出麻痹 waits for the run's check. */
const OVER_TRIGGER = 0.1;
const GT_EPS = 1e-5;
/** 无言为真 备注 "【麻痹付与】效果在自身技能开启后的0.1s触发一次". */
const GRANT_DELAY = 0.1;
/** 噤声限域 备注 "全场光环存在0.5秒检测周期". */
const MARK_IV = 0.5;
const MARK = 'mantra:hush:';
/** 全局洞悉 备注 "0.1s后获得1层麻痹". */
const SPAWN_DELAY = 0.1;

/** @param {Unit | null | undefined} e */
const palsyImmune = (e) => !!e?.def?.immune?.has?.('palsy');
/** 麻痹 stacks of an enemy — a 麻痹免疫 one keeps the ineffective stacks 真言 gave it in `mem.mantraPalsy`. @param {Unit} e */
const palsyOf = (e) => (palsyImmune(e) ? (e.mem.mantraPalsy ?? 0) : (/** @type {BuffRec | null} */ (e.findBuff('palsy'))?.stacks ?? 0));
/** @param {Battle} battle @param {Unit} e @param {number} n */
function setPalsy(battle, e, n) {
  if (palsyImmune(e)) { e.mem.mantraPalsy = n; return; }
  const b = /** @type {BuffRec | null} */ (e.findBuff('palsy'));
  if (!b) return;
  if (n <= 0) battle.removeBuff(e, b);
  else { b.stacks = n; e.markDirty(); }
}
// 【麻痹付与】 takes the enemy's tile (PRTS 备注: 格子判定), unlike the reveal and the overflow (碰撞判定: bodyInRange)
/** @param {Unit} e @param {Set<number>} set */
const tileIn = (e, set) => set.has(Math.round(e.y) * COLS + Math.round(e.x));

/** The S1 / S2 riders: share × the damage dealt as 神经 损伤, then elemScale × ATK 元素伤害 on a target in its 神经 burst.
 *  Every hit sounds its branch (`sk` 's1' / 's2'; the attack's IsTargetInEPBreakRecovery IfElse: PlayProjectileAudio
 *  mantra_<sk>_proj_element or _normal — audio.js, kitHit 'mantra:<sk>el' / 'mantra:<sk>').
 * @param {Battle} battle @param {Unit} unit @param {Unit | null | undefined} t @param {number} dealt @param {number} share @param {number} elemScale @param {string} sk */
function riders(battle, unit, t, dealt, share, elemScale, sk) {
  if (!t || t.side !== 'enemy') return;
  if (share > 0 && dealt > 0) elementDmg(battle, unit, t, 'neural', dealt * share, ['skill', 'mantra']);
  const burst = !!t.findBuff('neuralBurst');
  if (elemScale > 0 && hasHp(t) && burst) {
    battle.dealDamage(unit, t, { amount: unit.s.atk * elemScale, type: 'elemental', element: 'neural', canDodge: false, isSkill: true, tags: ['skill', 'mantra'] });
  }
  battle.fx('kitHit', { x: t.x, y: t.y, id: unit.id, k: `mantra:${sk}${burst ? 'el' : ''}` });
}

/** The nearest enemy within `r` of (x, y) that `unit` can select, none of `skip`. @param {Battle} battle @param {Unit} unit @param {number} x @param {number} y @param {number} r @param {Set<Unit>} skip */
function nearestFoe(battle, unit, x, y, r, skip) {
  let best = null, bd = Infinity;
  for (const e of battle.enemiesInRadius(x, y, r)) {
    if (skip.has(e) || !canTargetEnemy(unit, e, ANY)) continue;
    const d = hypot(e.x - x, e.y - y);
    if (d < bd - 1e-9 || (Math.abs(d - bd) <= 1e-9 && best && e.spawnSeq < best.spawnSeq)) { bd = d; best = e; }
  }
  return best;
}

/** @type {KitFns} */
export default {
  char_4204_mantra: (bb, chess, def) => {
    const t0 = talentBb(chess, 0);
    const tb = traitBb(chess);   // PRI-X: damage_scale
    const b1 = skillBbOf(chess, S1), b2 = skillBbOf(chess, S2), b3 = skillBbOf(chess, S3);
    const s3 = skillRec(chess, S3);
    /** @param {Unit} unit */
    const s3On = (unit) => !!(unit.skill && unit.skill.active && unit.skill.id === S3 && unit.mem.mantraS3);
    // 意识联协's jump speed: its shot record's `bounce` (data shot.skills[1], tools/local-extract/enemy_projectiles.py movement)
    const s2Jump = Number(def.shot?.skills?.[1]?.bounce);
    // 无言为真's 溢出麻痹 projectile: `speed` its first leg (holder → holder), `bounce` its jumps (data shot.emits as data/chess.json
    // has it — the normalised one keeps no `bounce`: tools/build-data.mjs opShot)
    const s2Radius = shotCollider(def, S2_SHOT).radius, s3Radius = shotCollider(def, S3_SHOT).radius;
    const s3Rec = /** @type {{ key?: string, speed?: number, bounce?: number }[]} */ (Object.values(def.raw?.shot?.emits ?? {})).find((r) => r?.key === S3_SHOT);
    const s3First = Number(s3Rec?.speed), s3Jump = Number(s3Rec?.bounce);

    /** 意识联协: `left` jumps from `from`, each to the nearest not-yet-hit enemy, at s2Jump. @param {Battle} battle @param {Unit} unit @param {{ x: number, y: number, id?: unknown }} from @param {Set<Unit>} hit @param {number} left @param {number} attackId */
    function chain(battle, unit, from, hit, left, attackId) {
      if (left <= 0) return;
      const next = nearestFoe(battle, unit, from.x, from.y, s2Radius, hit);
      if (!next) return;
      if (!(s2Jump > 0)) throw new Error(`${unit.def?.charId ?? unit.id}: ${S2}'s shot has no \`bounce\` speed (tools/local-extract/enemy_projectiles.py movement — docs/rules/sim.md 「투사체의 출발·도착 점」)`);
      hit.add(next);
      battle.fx('kitHit', { x: next.x, y: next.y, id: unit.id, k: 'mantra:s2jump', from: from.id, target: next.id, speed: s2Jump });
      battle.addProjectile({
        from: { x: from.x, y: from.y }, target: next, speed: s2Jump, visual: 'bolt', source: unit, hitDead: true,
        onHit: (/** @type {ShotHit} */ { target, x, y }) => {
          if (target && target.alive) {
            const d = battle.dealDamage(unit, target, { amount: unit.s.atk * num(b2['attack@chain.atk_scale'], 1), type: 'arts', isAttack: true, isSkill: true, tags: ['chain'], attackId });
            riders(battle, unit, target, d, num(b2['attack@ep_damage_ratio']), num(b2['attack@element_atk_scale']), 's2');
          }
          chain(battle, unit, target && target.alive ? target : { x, y }, hit, left - 1, attackId);
        },
      });
    }

    /** 无言为真: one 溢出麻痹 → an 元素伤害 bounce on `holder`, then to the nearest other enemy (chain_times jumps). @param {Battle} battle @param {Unit} unit @param {Unit} holder */
    function bounce(battle, unit, holder) {
      const amount = unit.s.atk * num(b3.atk_scale);
      if (!(amount > 0)) return;
      if (!(s3First > 0 && s3Jump > 0)) throw new Error(`${unit.def?.charId ?? unit.id}: no flying ${S3_SHOT} with a \`bounce\` speed in its shot record's \`emits\` (tools/local-extract/op_projectiles.py buff_emits — docs/rules/sim.md 「투사체의 출발·도착 점」)`);
      const hit = new Set([holder]);
      /** @param {Unit} t */
      const elem = (t) => battle.dealDamage(unit, t, { amount, type: 'elemental', element: 'neural', canDodge: false, isSkill: true, tags: ['skill', 'mantraOverflow'] });
      let left = Math.max(1, Math.floor(num(b3.max_target, 2)));
      /** @param {Unit} from @param {number} jumps */
      const jump = (from, jumps) => {
        if (jumps <= 0 || left <= 0) return;
        const next = nearestFoe(battle, unit, from.x, from.y, s3Radius, hit);
        if (!next) return;
        hit.add(next);
        left--;
        battle.fx('kitHit', { x: next.x, y: next.y, id: unit.id, k: 'mantra:s3jump', from: from.id, target: next.id, speed: s3Jump });
        battle.addProjectile({
          from: { x: from.x, y: from.y }, target: next, speed: s3Jump, visual: 'bolt', source: unit,
          onHit: (/** @type {ShotHit} */ { target }) => {
            if (target && target.alive) elem(target);
            // each object it hits sounds mantra_s_3_element (mantra_s_3[enemy_trigger] EmitProjectile ON_HIT_OBJECT actions:
            // PlayProjectileAudio; the holder's: fx 'mantraArc' — audio.js)
            if (target) { battle.fx('kitHit', { x: target.x, y: target.y, id: unit.id, k: 'mantra:s3' }); jump(target, jumps - 1); }
          },
        });
      };
      // the first leg: the projectile starts on the holder and aims at it (`_useTargetAsStartPoint`, 30 tiles/s), so it
      // lands in its first tick, the step after the trigger — checked against the official client: made inside the
      // holder's buff tick, it is not in the list ObjectManager.OnFixedUpdate copied as that step began, and
      // AdvancedMovement.OnTick moves, then checks the reach (projectiles.js: a shot first flies in the next step); it hits
      // the holder there, then jumps
      battle.addProjectile({
        from: { x: holder.x, y: holder.y }, target: holder, speed: s3First, visual: 'none', source: unit, hitDead: true,
        onHit: (/** @type {ShotHit} */ { target }) => {
          if (target && hasHp(target)) { elem(target); left--; }
          battle.fx('mantraArc', { x: holder.x, y: holder.y, id: unit.id, target: holder.id, k: 'mantra:s3' }); // mantra_s_3[enemy_trigger]'s ON_HIT_OBJECT PlayProjectileAudio mantra_s_3_element
          jump(holder, Math.max(0, Math.floor(num(b3.chain_times, 1))));
        },
      });
    }

    /** 溢出麻痹 gained by a holder: it waits for the holder's next trigger (ON_PALSY_OVERFLOW only adds to `remain`). @param {OverRec} rec @param {number} n */
    function overflow(rec, n) {
      if (n > 0) rec.over += n;
    }
    /** One 0.1 s trigger of `e`'s mantra_s_3[enemy_trigger] (OVER_TRIGGER). @param {Battle} battle @param {Unit} unit @param {Unit} e @param {OverRec} rec */
    function trigger(battle, unit, e, rec) {
      if (!rec.run) {
        if (rec.over <= 0) return;
        rec.over--;
        rec.time = 0;
        rec.run = true;
        bounce(battle, unit, e);
      } else if (rec.time > num(b3.interval_projectile_trigger, 1.5) + GT_EPS) {
        rec.time = 0;
        if (rec.over > 0) { rec.over--; bounce(battle, unit, e); } else rec.run = false;
      } else rec.time += OVER_TRIGGER;
    }
    /** `e` leaves the overflow (range, fall, skill end): every 溢出麻痹 left bounces at once. @param {Battle} battle @param {Unit} unit @param {Unit} e @param {OverRec} rec */
    function flush(battle, unit, e, rec) {
      let guard = 0;
      const limit = burstLimit(PALSY_MAX);
      while (rec.over > 0 && guard++ < limit) { rec.over--; bounce(battle, unit, e); } // loop-cap: burstLimit palsy
      if (rec.over > 0) rec.over = 0;
    }
    /** 真言's own 麻痹 (S3 grants, 全局洞悉): a 麻痹免疫 enemy keeps them (ineffective) for the overflow count. @param {Battle} battle @param {Unit} unit @param {Unit} e @param {number} n */
    function givePalsy(battle, unit, e, n) {
      if (!e.alive || !(n > 0)) return;
      if (!palsyImmune(e)) { battle.applyStatus(e, 'palsy', { value: n, source: unit }); return; }
      const owner = battle.allyUnits.find((a) => s3On(a) && a.mem.mantraS3.map.has(e));
      const cap = owner ? S3_CAP : PALSY_MAX;
      const cur = palsyOf(e);
      const add = Math.min(n, Math.max(0, cap - cur));
      e.mem.mantraPalsy = cur + add;
      if (owner && n > add) overflow(owner.mem.mantraS3.map.get(e), n - add);
    }
    /** 【麻痹付与】: per_active 麻痹 to every enemy she can select on her range (by its tile); kept when there is none (备注
     *  "在范围内不存在可选敌方单位时保留可付与次数" — 隐匿 ones there are revealed by then, onTick).
     * @param {Battle} battle @param {Unit} unit */
    function grant(battle, unit) {
      const st = unit.mem.mantraS3;
      if (!st || st.grants <= 0 || !s3On(unit)) return;
      const set = unit.rangeKeySet;
      const foes = battle.enemies.filter((e) => set && tileIn(e, set) && canTargetEnemy(unit, e, ANY));
      if (!foes.length) return;
      st.grants--;
      battle.fx('mantraGrant', { x: unit.x, y: unit.y, id: unit.id, n: foes.length });
      for (const e of foes) givePalsy(battle, unit, e, Math.max(1, Math.floor(num(b3.per_active, 1))));
    }

    return {
      skills: {
        [S1]: {
          kind: num(skillRec(chess, S1)?.maxChargeTime, 1) > 1 ? 'charges' : 'instant',
          attack: {
            atkScale: num(b1.atk_scale, 1),
            onHit({ battle, unit, target, dealt }) { riders(battle, unit, target, dealt, num(b1.ep_damage_ratio), num(b1.element_atk_scale), 's1'); },
          },
        },
        [S2]: {
          kind: 'duration',
          mods: { batPct: batMod(b2.base_attack_time, chess) },
          attack: {
            atkScale: num(b2['attack@atk_scale'], 1),
            onEachHit({ battle, unit, target, dealt, kind, attackId }) {
              if (kind !== 'main' || !target) return;
              riders(battle, unit, target, dealt, num(b2['attack@ep_damage_ratio']), num(b2['attack@element_atk_scale']), 's2');
              chain(battle, unit, target, new Set([target]), Math.max(0, Math.floor(num(b2.chain_times))), attackId);
            },
          },
        },
        [S3]: {
          kind: 'duration',
          mods: { atkPct: num(b3.atk) },
          targeting: { rangeGrid: s3?.rangeGrid ?? null, maxTargets: num(b3['attack@max_target'], 1) },
          onStart({ battle, unit, skill }) {
            const n = skill.activations;
            unit.mem.mantraS3 = { grants: Math.max(0, Math.floor(num(b3.max_trigger_cnt))), map: new Map() };
            battle.after(GRANT_DELAY, () => { if (skill.activations === n) grant(battle, unit); });
          },
          onTick({ battle, unit, dt }) {
            const st = unit.mem.mantraS3;
            const set = unit.rangeKeySet;
            if (!st || !set) return;
            const seen = new Set();
            for (const e of battle.enemies) {
              if (!e.alive || e.hidden || !bodyInRange(e, set)) continue;
              seen.add(e);
              // 【反隐】 (隐匿免疫) on her range
              if (e.s.flags.stealth) battle.applyStatus(e, 'reveal', { duration: 2 * dt + 0.05, source: unit });
              let rec = st.map.get(e);
              if (!rec) {
                rec = { over: 0, run: false, time: 0, next: battle.time + OVER_TRIGGER };
                st.map.set(e, rec);
                const cur = palsyOf(e);
                if (cur > S3_CAP) { setPalsy(battle, e, S3_CAP); overflow(rec, cur - S3_CAP); }
              } else if (battle.time >= rec.next - 1e-6) {
                rec.next += OVER_TRIGGER;
                trigger(battle, unit, e, rec);
              }
            }
            for (const [e, rec] of [...st.map]) if (!seen.has(e)) { st.map.delete(e); flush(battle, unit, e, rec); }
          },
          onEnd({ battle, unit }) {
            const st = unit.mem.mantraS3;
            unit.mem.mantraS3 = null;
            if (st) for (const [e, rec] of st.map) flush(battle, unit, e, rec);
          },
        },
      },
      talents: [
        { install(battle, unit) { // 噤声限域: her mark on every enemy she can select (0.5 s); a 麻痹 interrupt hits it
          const scale = num(t0.atk_scale), prob = num(t0.prob);
          if (!(scale > 0) && !(prob > 0)) return;
          battle.every(MARK_IV, () => {
            if (!up(unit)) return;
            const all = s3On(unit);   // 三技能期间: 隐匿 / 沉睡 do not hide an enemy from the check
            for (const e of battle.enemies) {
              if (!e.alive || e.hidden || !e.deployed || e.s.flags.untargetable) continue;
              if (!all && (e.s.flags.sleep || (e.s.flags.stealth && enemyStealthed(e)))) continue;
              battle.addBuff(e, { key: MARK + unit.id, duration: MARK_IV + 0.1, source: unit, data: { scale, prob } });
            }
          }, { owner: unit, immediate: true });
          once(battle, 'mantra:palsyTrigger', () => battle.on('palsyTrigger', (ctx) => {
            const e = ctx.enemy;
            let p = 0;
            for (const m of e.buffs.slice()) {
              if (typeof m.key !== 'string' || !m.key.startsWith(MARK) || !m.data) continue;
              const src = m.source;
              if (!up(src)) continue;
              if (m.data.scale > 0 && hasHp(e)) {
                battle.dealDamage(src, e, { amount: src.s.atk * m.data.scale, type: 'elemental', element: 'neural', canDodge: false, tags: ['talent', 'dot', 'mantraHush'], moment: 'mantra_t_1' });
              }
              p = Math.max(p, m.data.prob);
              if (!e.alive) return;
            }
            if (p > 0 && battle.rng.chance(p)) ctx.keep = true;
          }));
        } },
        { install(battle, unit) { // 全局洞悉: the nearest 侵入点; its spawns get 1 麻痹 0.1 s later
          battle.on('deploy', (ctx) => {
            if (ctx.unit !== unit) return;
            let best = /** @type {number[][]} */ ([]), bd = Infinity;
            for (const [r, c] of battle.grid.specialTiles('start')) {
              const d = Math.abs(r - unit.tileR) + Math.abs(c - unit.tileC);
              if (d < bd) { bd = d; best = [[r, c]]; } else if (d === bd) best.push([r, c]);
            }
            unit.mem.mantraGate = best.length > 1 ? battle.rng.pick(best) : best[0] ?? null;
            if (unit.mem.mantraGate) battle.fx('mantraGate', { x: unit.mem.mantraGate[1], y: unit.mem.mantraGate[0], id: unit.id, k: 'mantra:t2' }); // the TileListener's mark effect sounds mantra_t_tile
          }, { owner: unit });
          battle.on('enemySpawn', ({ enemy: e }) => {
            const g = unit.mem.mantraGate;
            if (!g || !up(unit) || Math.round(e.spawnY) !== g[0] || Math.round(e.spawnX) !== g[1]) return;
            battle.after(SPAWN_DELAY, () => givePalsy(battle, unit, e, 1));
          }, { owner: unit });
        } },
      ],
      install(battle, unit) {
        // PRI-X: ×damage_scale on enemies in an element burst
        burstDamageUp(battle, unit, num(tb.damage_scale));
        // 无言为真: the 麻痹 cap 2 on her range; the stacks above it become 溢出麻痹
        battle.on('beforeStatus', (c) => {
          if (c.status !== 'palsy' || !s3On(unit) || !c.target || c.target.side !== 'enemy') return;
          const st = unit.mem.mantraS3;
          const rec = st.map.get(c.target);
          if (!rec) return;
          const n = Math.max(1, Math.floor(Number.isFinite(c.value) ? /** @type {number} */ (c.value) : 1));
          const room = Math.max(0, S3_CAP - palsyOf(c.target));
          if (n <= room) return;
          if (room > 0) c.value = room; else c.cancel = true;
          overflow(rec, n - room);
        }, { owner: unit });
        // 【麻痹付与】 when another operator on her range starts a skill
        const onSkill = (/** @type {{ unit: Unit }} */ ctx) => {
          const u = ctx.unit;
          if (u === unit || !u || u.kind !== 'op' || !s3On(unit) || !unit.rangeKeySet?.has(u.tileR * COLS + u.tileC)) return;
          grant(battle, unit);
        };
        battle.on('skillCast', onSkill, { owner: unit });   // mantra_s_3[ally] ON_SKILL_START, ON_TOGGLE_SKILL_START
        battle.on('skillToggle', onSkill, { owner: unit });
      },
    };
  },
};
