// server/sim/content/kits/ops/op-logos.js — 逻各斯 (char_4133_logos) 自选 operator kit: 6★ 中坚术师 (术师), an owned-6★ pick
// of the tier-5 and tier-6 自选 slots; every skill, both talents, the trait and both modules (CCR-Δ, CCR-Y) at every form.
// Kit contract and the 自选 rules: ../README.md ("How to add an operator (自选)").
//
// Forms (data/backups.json units.char_4133_logos, the DIY slot statuses): normal = E2 Lv1, skills at rank 4, no module;
// elite = E2 Lv60, rank 7, the picked module at stage 1 (tier 5) or 3 (tier 6). Full potential (the owner's decision of 2026-10-07).
// Sources: character_table / skill_table / battle_equip_table (zh_CN, as built into backups.json) and PRTS 逻各斯 (the
// 备注 quoted below). Every number is read from the record (`chess` / the skill blackboards); the few constants below exist
// only in the PRTS 备注.
// - Trait (中坚术师) "攻击造成法术伤害": the profession default (ranged arts bolt, hits air units, targetable by ground
//   enemies). CCR-Δ “来自河谷的笔盒” adds "造成法术伤害时附带相当于8%伤害的凋亡损伤" (hidden module talent
//   `ep_damage_ratio`): every arts damage he deals — attacks, the talent's extra hits, 殁亡's follow-up — fills 8 % of the
//   HP it removed as 凋亡 损伤 (the kits' element convention, docs/SIM.md §7.2). CCR-Y “《语义范式百科》” adds
//   "普通攻击命中精英或领袖敌人时获得1点技力" (trait bb `sp`): +sp SP per normal-attack hit on an elite or leader enemy
//   (none while a timed skill runs — AK) and, per the 语汇演化 备注 "<Y模组>…可触发模组提供的额外特性", per talent hit too.
// - T1 语汇演化 "对一个目标发起攻击时，有40%几率额外对攻击范围内一个随机目标造成相当于攻击力60%的法术伤害并使其停顿0.8秒"
//   (full potential: 65 %; bb prob / atk_scale / sluggish): rolled for every target of each of his attacks and when 殁亡
//   has felled an enemy (S1 备注 "可触发第一天赋"; logos_s_1 TriggerBuffsByKeys); a hit is a shot (logos_t_1
//   EmitProjectileUseAbilitySelector: projectile_chr_logos_t, his ATK at the launch) at a random selectable enemy
//   of his current range, flyers too, the attacked one included (the charpack's LogosT1Attack: a RandomSelector, motion
//   ALL, one target; `_excludeTarget` off); 停顿 (the engine `sluggish`) for `sluggish` s comes on before its damage. The shot leaves one of his
//   SPECIAL_0–5 points drawn at random per shot (the node's `_mountPointGroup` RANDOM: MountPointGroup.GetNextMountPoint, a
//   battle-random draw after the target's) for the target's hit point, at its record's speed (data `shot.emits.logos_t_1`;
//   docs/rules/sim.md 「투사체의 출발·도착 점」). It is born 0 to `born` s after it is fired, drawn per shot after its point
//   (the prefab's `_randomDelayToBorn` 0.3: Projectile._InitInline — its point and its ATK are the launch's, its start effect,
//   sound and flight begin at the birth; the wait is the battle's coroutine, his fall does not stop it). 备注 "该天赋的触发不依赖
//   普通攻击，不受缴械类效果制约". CCR-Δ stage 2+: prob 0.5 / 0.6 and, on a target in its 凋亡 burst, `element_atk_scale` × ATK
//   元素伤害 after the arts hit (备注 "先造成法术伤害，后造成元素伤害"). CCR-Y stage 2+: `emit_count` 2 — one roll, then that many
//   shots, each at its own random target (logos_t_1: a Dice, then the node's emission loop of blackboard `emit_count`, each
//   emission a new selector draw — official client; the 备注 "本质上是将该天赋重复执行2次" reads as two whole executions).
// - T2 剜魂具辞 "攻击使目标在5秒内法术抗性-10且受到的法术伤害提高150点" (full potential: 165; bb duration / magic_resistance /
//   atk_addition): each of his attack hits gives the target, for `duration` s, RES `magic_resistance` and +`atk_addition` on
//   every arts damage it takes (备注 "在计算攻击倍率后、计算法术抗性前增加当次伤害", "可对当次伤害生效", "即使法术伤害的攻击力
//   为0也可生效"): added to the hit's pre-mitigation amount, the hit that applies it included. One instance per enemy whoever
//   applies it (同名效果: applyStrongest).
// - S1 殁亡 (AUTO, 持续时间无限 ⇒ toggle; on as soon as its SP is full, skills.js autoCast): range 3-3, ATK +atk, and an aura
//   (备注 "光环效果，不依赖攻击行为"): every enemy of his range whose HP is below attack@kill_atk_scale × his ATK takes
//   attack@kill_damage (9999999) 无来源 true damage (备注 "无来源真实斩杀伤害"; no dodge); once it has fallen (logos_s_1
//   CheckUnitAlive → IfNot: one that survives sends nothing) T1 rolls and a shot leaves its HIT point (projectile_chr_logos_s1_2,
//   data `shot.emits['logos_s_1[kill]']`: `_hookStartPoint` on the buff's owner) for a random enemy of his range (LogosS1KillAttack: a RandomSelector, motion ALL), which takes arts damage
//   equal to the HP the first had left (备注: his T2 bonus applies). At most one try per
//   enemy per entry into the range, and none ever again on an enemy that survived one (备注; a 频次 unit takes 1 HP, a
//   leader in a boss battle loses nothing to 限伤 — 备注 "卫戍协议的最终攻势Boss…只能以常规的“当前生命值”处理斩杀的触发").
// - S2 提喻 (MANUAL, 20 s, data DEFAULT): RES +magic_resistance; the attack locks one target (an instant hit: the S2 mode's
//   attack ability names no projectile) every attack@cooldown s whatever the attack speed (备注 "攻击间隔固定为0.5s"), each hit
//   attack@atk_scale_base + attack@atk_scale_delta × n of his ATK and the target's movement speed × (1 + attack@move_speed
//   × n), n = the hits made on it so far, at most attack@max_stack_cnt (备注 "线性提升" — 3× and 40 % after 5 s). A stun /
//   freeze, the target's fall or no attack for 0.1 s past the cadence (备注 "每0.1s，若自身未处于攻击状态，则退出锁定状态")
//   resets the lock and its slow; the next attack locks anew.
// - S3 延异视阈 (MANUAL, 30 s, data DEFAULT: an enemy in its rangeId 3-4 box casts it): ATK +atk, attack@max_target
//   targets, and every enemy projectile whose position is on his range flies at projectile_move_scale × its speed (备注
//   "降低至0.05倍"; leaving the range restores it) and is removed when the skill ends — not when he is disarmed then (备注
//   "受缴械类效果制约"; logos_s_3's finish: CheckCanUseAtkOrCbt, else the aura only stops) nor when he is knocked out
//   [ASSUMED: which branch of that finish a knock-out takes is not read]. Every enemy projectile counts (the skill
//   prefab's ProjectileAura validator: enemy side, no projectile type or key filter). The sim's projectiles live in
//   `battle.projectiles.list` (ProjectileSystem, server/sim/projectiles.js): the kit sets their `moveScale` there (their flight
//   and their age both run at it, as the client's Projectile.OnTick), and tells the view each change (fx 'shotSlow', shotFx
//   below; docs/rules/fx.md). [ASSUMED·not yet checked: two 逻各斯 on one shot apply one scale; every enemy shot's movement is
//   adjustable — docs/rules/sim.md 「moveScale」]

import { num, talentBb, moduleBb, traitBb, skillRec, up, giveSp, once, onHitBy, emitRec, emitFrom, shotLob, shotRecord } from '../shared/tier1.js';
import { isElite, elementDmg } from '../shared/tier6.js';
import { hasHp } from '../../../damage.js';
import { stopSteps } from '../../../projectiles.js';
import { COLS, ROWS, TICK } from '../../../constants.js';
import { hypot } from '../../../detmath.js';
import { shotEnds, hitMountOf } from '../../../../../shared/shotFlight.js';
import { shotEnd } from '../../../ai.js';
/** @import { KitFns, KitChess } from '../shared/tier1.js' */
/** @import { Battle } from '../../../Battle.js' */
/** @import { Unit } from '../../../units.js' */
/** @import { BuffRec } from '../../bonds/shared.js' */
/** @import { Projectile } from '../../../projectiles.js' */
/** @import { ShotHit } from '../../../ai.js' */

const S1 = 'skchr_logos_1';
const S2 = 'skchr_logos_2';
const S3 = 'skchr_logos_3';
const ANY = Object.freeze({ canHitFly: true });
/** 剜魂具辞: the debuff on an enemy (one instance whoever applies it). */
const T2_KEY = 'logos:soulRend';
/** 提喻 备注 "每0.1s，若自身未处于攻击状态，则退出锁定状态": the lock ends 0.1 s after a missed attack. */
const LOCK_IDLE = 0.1;
/** The projectiles his buffs shoot (data `shot.emits`, by buff key — logos_t_1, logos_s_1[kill]): 语汇演化's, 殁亡's follow-up. */
const T1_EMIT = 'projectile_chr_logos_t', S1_EMIT = 'projectile_chr_logos_s1_2';
/** Enemy projectiles slowed by a running 延异视阈 (projectile → Map of the unit id holding it → its scale). */
const SLOWED = new WeakMap();

/**
 * Where 语汇演化's shot from `unit` at `t` leaves: one of the record's points (RANDOM: `battle.rng` after the target's draw, as
 * MountPointGroup.GetNextMountPoint after the selector's), posed in the attack mode he is in (`skillFrom[i]` under skill i's
 * mode), on the side he faces toward `faceTo` (the enemy his attack struck; the shot's own target without one) → its spot,
 * its offset from there and its MountPointType for the view. Taken as it is fired (BasicMovement.OnInit: `m_originPos`).
 * @param {Battle} battle @param {Unit} unit @param {Unit} t @param {Unit | null} faceTo
 */
function t1From(battle, unit, t, faceTo) {
  const rec = emitRec(unit, T1_EMIT), pts = rec.points;
  const p = pts.length > 1 && rec.loop === 'RANDOM' ? pts[battle.rng.int(pts.length)] : pts[0];
  const f = faceTo ?? t;
  return { x: unit.x, y: unit.y, from: shotEnds(emitFrom(unit, p), unit, { x: f.x, y: f.y }).from, mount: p.mp };
}
/**
 * Steps from the one 语汇演化's shot is fired in to its birth: its wait (0 to the record's `born` s, `battle.rng` after its
 * point) as the frames of a battle coroutine (stopSteps). A strike fires it in the coroutine pass, which first counts in the
 * next step; 殁亡's kill (`struck` false) in his own turn, whose step's pass counts already.
 * @param {Battle} battle @param {Unit} unit @param {boolean} struck
 */
function t1Wait(battle, unit, struck) {
  const most = Number(shotRecord(unit, T1_EMIT).born) || 0;
  return most > 0 ? stopSteps(battle.rng.range(0, most)) - (struck ? 0 : 1) : 0;
}

/** @param {KitChess} chess @param {string} id */
const bbOf = (chess, id) => skillRec(chess, id)?.bb ?? {};
/** @param {{ x: number, y: number }} p */
const tileOf = (p) => {
  const r = Math.round(p.y), c = Math.round(p.x);
  return r >= 0 && r < ROWS && c >= 0 && c < COLS ? r * COLS + c : -1;
};
/** Is `p` an enemy projectile (the ProjectileSystem list is the sim's only projectile store)? @param {Projectile} p */
const enemyShot = (p) => p && p.source && p.source.side === 'enemy';

/**
 * A shot's change for the view, which flies its own copy from the 'atk' / 'enemyShot' moment and cannot see `speed`: fx
 * 'shotSlow' { from: its shooter, tgt: its target, rate: the speed share now | clear: 1 it is gone } (render/fx/shotslow.js).
 * @param {Battle} battle @param {Unit} unit @param {Projectile} p @param {Record<string, number>} change
 */
const shotFx = (battle, unit, p, change) => battle.fx('shotSlow', { x: p.x, y: p.y, id: unit.id, from: /** @type {Unit} */ (p.source).id, tgt: p.target?.id ?? null, ...change });

/**
 * A shot's speed share: the holders' scales multiplied (`BasicMovement._CalculateFinalMoveScale`: every registered modifier),
 * so two 逻各斯 on one shot hold it at the square of the scale.
 * @param {Battle} battle @param {Unit} unit @param {Projectile} p @param {Map<number, number>} by
 */
function holdShot(battle, unit, p, by) {
  let rate = 1;
  for (const scale of by.values()) rate *= scale;
  if (p.moveScale === rate) return;
  p.moveScale = rate;
  shotFx(battle, unit, p, { rate });
}

/**
 * 延异视阈: slow the enemy projectiles on `unit`'s range, restore those that left it. Runs every tick: no allocation. A shot
 * that may not be slowed stays out (`Projectile.RegisterMoveScale` does nothing unless `movementAdjustable`: a harpoon, an
 * attached shot or one with no `_mainEffect`; tools/local-extract/enemy_projectiles.py `adjust`).
 * @param {Battle} battle @param {Unit} unit @param {number} scale
 */
function slowShots(battle, unit, scale) {
  const set = unit.rangeKeySet, list = battle.projectiles?.list;
  if (!list) return;
  for (const p of list) {
    if (!enemyShot(p) || p.fixed) continue;
    let by = SLOWED.get(p);
    if (set && set.has(tileOf(p))) {
      if (!by) { by = new Map(); SLOWED.set(p, by); }
      if (!by.has(unit.id)) { by.set(unit.id, scale); holdShot(battle, unit, p, by); }
    } else if (by) release(battle, unit, p, by);
  }
}

/** `unit` stops holding `p`; held by nobody, it flies at its own speed again. @param {Battle} battle @param {Unit} unit @param {Projectile} p @param {Map<number, number>} by */
function release(battle, unit, p, by) {
  if (!by.delete(unit.id)) return;
  holdShot(battle, unit, p, by);
  if (!by.size) SLOWED.delete(p);
}

/** 延异视阈 ends: clear the enemy projectiles on the range (unless disarmed / knocked out), release the rest. @param {Battle} battle @param {Unit} unit @param {boolean} clear */
function endShots(battle, unit, clear) {
  const set = unit.rangeKeySet;
  let n = 0;
  if (clear && set && battle.projectiles) {
    const sys = battle.projectiles;
    for (const p of sys.list.slice()) {
      // (`Projectile.eliminatable`: tools/local-extract/enemy_projectiles.py `elim`); a wiped shot runs its own
      // ON_PROJECTILE_ELIMINATE actions (ProjectileSystem.wipe — the 盐坨子炮's shell kills the passenger aboard)
      if (enemyShot(p) && !p.noWipe && set.has(tileOf(p))) { n++; SLOWED.delete(p); shotFx(battle, unit, p, { clear: 1 }); sys.wipe(p); }
    }
    sys.compact();
  }
  for (const p of battle.projectiles?.list ?? []) {
    const by = enemyShot(p) && SLOWED.get(p);
    if (by) release(battle, unit, p, by);
  }
  // the clearing end is the S3_End mode's cast (logos_s_3 ON_BUFF_FINISH: CheckCanUseAtkOrCbt → SwitchMode), shots or not
  if (clear) battle.fx('bulletClear', { x: unit.x, y: unit.y, id: unit.id, n });
}

/** @type {KitFns} */
export default {
  char_4133_logos: (bb, chess) => {
    const t0 = talentBb(chess, 0);
    const t1 = talentBb(chess, 1);
    const hidden = moduleBb(chess);   // CCR-Δ: ep_damage_ratio
    const tb = traitBb(chess);        // CCR-Y: sp
    const b1 = bbOf(chess, S1), b2 = bbOf(chess, S2), b3 = bbOf(chess, S3);
    const s1 = skillRec(chess, S1), s3 = skillRec(chess, S3);
    const lex = {
      prob: num(t0.prob), scale: num(t0.atk_scale), sluggish: num(t0.sluggish),
      elemScale: num(t0.element_atk_scale), emit: Math.max(1, Math.floor(num(t0.emit_count, 1))),
    };

    /** 语汇演化: a `prob` roll, then `emit` shots, each at a random enemy of his range (t1Path). @param {Battle} battle @param {Unit} unit @param {Unit | null} [faceTo] the enemy his attack struck */
    function lexicon(battle, unit, faceTo = null) {
      if (!(lex.prob > 0) || !(lex.scale > 0) || !up(unit) || !battle.rng.chance(lex.prob)) return;
      for (let k = 0; k < lex.emit; k++) {
        if (!up(unit)) continue;
        const t = battle.rng.pick(battle.enemiesInKeys(unit.rangeKeys, unit, ANY));
        if (!t) continue;
        const atk = unit.s.atk;   // the ATK at the launch (_cacheAtkToActions)
        const at = t1From(battle, unit, t, faceTo), wait = t1Wait(battle, unit, !!faceTo);
        if (wait > 0) battle.after(wait * TICK, () => bear(battle, unit, t, atk, at));
        else bear(battle, unit, t, atk, at);
      }
    }

    /** One of 语汇演化's shots is born: seen and heard, on its way from `shooter` (his spot and point as it was fired, t1From) to `t`.
     * @param {Battle} battle @param {Unit} unit @param {Unit} t @param {number} atk @param {ReturnType<typeof t1From>} shooter */
    function bear(battle, unit, t, atk, shooter) {
      const { speed } = emitRec(unit, T1_EMIT), lob = shotLob(unit, T1_EMIT), { x, y, from, mount } = shooter;
      const ends = { from, to: shotEnds(null, shooter, shotEnd(t)).to };
      const flight = hypot(t.x + ends.to[0] - x - from[0], t.y + ends.to[1] - y - from[1]) / speed;
      // its projectile_chr_logos_t leaving (BORN; audio.js — its HIT: fx 'logosLexicon'); `mount` its point, `flight` the view's time, `speed` and the lob its record's
      battle.fx('kitHit', { x, y, id: unit.id, src: unit.id, target: t.id, k: 'logos:t1shot', mount, flight, speed, ...lob });
      battle.addProjectile({
        from: shooter, target: t, speed, ends, visual: 'bolt', source: unit,
        onHit: (/** @type {ShotHit} */ { target }) => {
          if (!target || !target.alive) return;
          battle.fx('logosLexicon', { x: target.x, y: target.y, id: unit.id, target: target.id, k: 'logos:t1hit' }); // its HIT
          // (the emission node's `_buffDataList`: the shot's buff, before its damage)
          if (lex.sluggish > 0) battle.applyStatus(target, 'sluggish', { duration: lex.sluggish, source: unit });
          battle.dealDamage(unit, target, { amount: atk * lex.scale, type: 'arts', tags: ['talent', 'logosLexicon'], k: [] });   // (its HIT: the fx above)
          if (lex.elemScale > 0 && hasHp(target) && target.findBuff('apoptosisBurst')) {
            battle.dealDamage(unit, target, { amount: atk * lex.elemScale, type: 'elemental', element: 'apoptosis', canDodge: false, tags: ['talent', 'logosLexicon'], k: [] });
          }
        },
      });
    }

    /** 殁亡's execution of `e` (HP below the threshold); once it has fallen, 语汇演化's rolls, then the follow-up shot from it
     *  to a random enemy of his range (logos_s_1: CheckUnitAlive → IfNot → TriggerBuffsByKeys → the projectile).
     * @param {Battle} battle @param {Unit} unit @param {Unit} e @param {{ spared: Set<number> }} st */
    function execute(battle, unit, e, st) {
      const left = e.hp;
      battle.fx('logosExecute', { x: e.x, y: e.y, id: unit.id, target: e.id, k: 'logos:s1kill' }); // logos_s_1 PlayAudio logos_s1_kill at the enemy
      battle.dealDamage(unit, e, { amount: num(b1['attack@kill_damage'], 9999999), type: 'true', canDodge: false, sourceless: true, isSkill: true, tags: ['skill', 'execute'] });
      if (e.alive) { st.spared.add(e.id); return; }   // survived (不死, 频次, 限伤 …): no follow-up, never tried again
      lexicon(battle, unit);
      const t = battle.rng.pick(battle.enemiesInKeys(unit.rangeKeys, unit, ANY));
      if (!t || !(left > 0)) return;
      // projectile_chr_logos_s1_2 leaving the fallen enemy's HIT point (its model on the side it last faced, ai.js shotEnd)
      // for the target's (BORN; audio.js)
      const s1 = emitRec(unit, S1_EMIT);
      const ends = { from: shotEnds(/** @type {Parameters<typeof shotEnds>[0]} */ ({ from: hitMountOf(e.def?.hitAt, e.mode ?? null) }), shotEnd(e), { x: t.x, y: t.y }).from,
        to: shotEnds(null, e, shotEnd(t)).to };
      // `flight` the view's time (fxgame.js planShots: a shot from another unit flies the event's flight when it has one)
      const flight = hypot(t.x + ends.to[0] - e.x - ends.from[0], t.y + ends.to[1] - e.y - ends.from[1]) / s1.speed;
      battle.fx('kitHit', { x: e.x, y: e.y, id: unit.id, src: unit.id, target: t.id, from: e.id, k: 'logos:s1shot', flight, speed: s1.speed, ...shotLob(unit, S1_EMIT) });
      battle.addProjectile({
        from: { x: e.x, y: e.y }, target: t, speed: s1.speed, ends, visual: 'bolt', source: unit,
        onHit: (/** @type {ShotHit} */ { target }) => { if (target && target.alive) battle.dealDamage(unit, target, { amount: left, type: 'arts', isSkill: true, tags: ['skill', 'logosPerish'] }); },
      });
    }

    /** 提喻: end the lock (its slow leaves the target; logos_s_2[lock] ends — its line with it: fx 'kitHit' 'logos:lock' `on` 0). @param {Battle} battle @param {Unit} unit */
    function unlock(battle, unit) {
      const L = unit.mem.logosLock;
      if (L && L.target) {
        battle.removeBuff(L.target, `logos:lockSlow:${unit.id}`);
        battle.fx('kitHit', { x: unit.x, y: unit.y, id: L.target.id, src: unit.id, k: 'logos:lock', on: 0 });
      }
      unit.mem.logosLock = null;
    }
    const lockIv = num(b2['attack@cooldown'], 0.5);
    const base2 = num(b2['attack@atk_scale_base'], 1), delta2 = num(b2['attack@atk_scale_delta']);
    const maxN = Math.max(0, Math.floor(num(b2['attack@max_stack_cnt'])));
    /** @param {Unit} unit */
    const s2On = (unit) => !!(unit.skill && unit.skill.active && unit.skill.id === S2);

    return {
      skills: {
        [S1]: {
          kind: 'toggle',
          mods: { atkPct: num(b1.atk) },
          targeting: { rangeGrid: s1?.rangeGrid ?? null },
          onStart({ unit }) { unit.mem.logosExec = { tried: new Set(), spared: unit.mem.logosExec?.spared ?? new Set() }; },
          onTick({ battle, unit }) {
            const st = unit.mem.logosExec;
            if (!st || !up(unit)) return;
            const inRange = battle.enemiesInKeys(unit.rangeKeys, unit, ANY);
            const ids = new Set(inRange.map((e) => e.id));
            for (const id of st.tried) if (!ids.has(id)) st.tried.delete(id);   // left the range: a new entry may try again
            const thr = num(b1['attack@kill_atk_scale']) * unit.s.atk;
            for (const e of inRange) {
              if (st.tried.has(e.id) || st.spared.has(e.id) || !e.alive || !hasHp(e) || !(e.hp < thr)) continue;
              st.tried.add(e.id);
              execute(battle, unit, e, st);
              if (!up(unit)) return;
            }
          },
        },
        [S2]: {
          kind: 'duration',
          mods: { resFlat: num(b2.magic_resistance) },
          attack: {
            projectile: 'beam',
            atkScale: base2,
            // the hit's scale: base + delta × n (n = the hits already made on the locked target)
            dmgMul: (battle, unit, target) => {
              const L = unit.mem.logosLock;
              const n = L && L.target === target ? L.n : 0;
              return base2 > 0 ? (base2 + delta2 * n) / base2 : 1;
            },
            onEachHit({ battle, unit, target, kind }) {
              const L = unit.mem.logosLock;
              if (kind !== 'main' || !L || L.target !== target || !target.alive) return;
              L.n = Math.min(maxN, L.n + 1);
              const mul = Math.max(0, 1 + num(b2['attack@move_speed']) * L.n);
              battle.addBuff(target, { key: `logos:lockSlow:${unit.id}`, duration: lockIv + LOCK_IDLE + 0.2, source: unit, mods: { moveMul: mul } });
            },
          },
          onStart({ battle, unit }) { unlock(battle, unit); unit.mem.logosLockAt = null; unit.mem.logosSwingAt = null; },
          onAttack({ battle, unit }) { unit.mem.logosLockAt = battle.time; },
          onTick({ battle, unit }) {
            // the S2 mode's attack has no clip (`_preDelay` only): the engine strikes it `_preDelay` s in, unscaled (ai.js
            // attackTiming `noClip`); its swing lasts the cadence, the cooldown that ability's (the engine's is the attack interval)
            // (the skill ticks before the unit's attack: a swing seen here began one tick ago)
            const sw = unit.swing;
            if (sw && unit.mem.logosSwing !== sw) {
              unit.mem.logosSwing = sw;
              unit.mem.logosSwingAt = battle.time - battle.dt;
              unit.castLeft = Math.max(0, lockIv - battle.dt);
            }
            const L = unit.mem.logosLock;
            // a stun / freeze breaks the lock; so does no attack for LOCK_IDLE past the cadence
            if (L && (!unit.canAct || !L.target.alive || battle.time - unit.mem.logosLockAt > lockIv + LOCK_IDLE + 1e-9)) unlock(battle, unit);
            if (!unit.canAct) return;
            // 攻击间隔固定为0.5s: the next swing exactly lockIv after the last one began (the engine counts atkCd down right after)
            const at = unit.mem.logosSwingAt;
            if (at == null) { unit.atkCd = Math.min(unit.atkCd, lockIv); return; }
            const left = at + lockIv - battle.time;
            unit.atkCd = left > 1e-6 ? left + battle.dt : 0;
          },
          onEnd({ battle, unit }) { unlock(battle, unit); },
        },
        [S3]: {
          kind: 'duration',
          mods: { atkPct: num(b3.atk) },
          targeting: { rangeGrid: s3?.rangeGrid ?? null, maxTargets: num(b3['attack@max_target'], 1) },
          onTick({ battle, unit }) { slowShots(battle, unit, num(b3.projectile_move_scale, 1)); },
          onEnd({ battle, unit, reason }) { endShots(battle, unit, reason !== 'death' && !unit.s.flags.disarm); },
        },
      },
      talents: [
        { install(battle, unit) { // 语汇演化: every target of each of his attacks
          battle.on('attack', (ctx) => {
            if (ctx.attacker !== unit || !up(unit)) return;
            for (let i = 0; i < ctx.targets.length; i++) lexicon(battle, unit, ctx.targets[i]);
          }, { owner: unit });
        } },
        { install(battle, unit) { // 剜魂具辞: his attack hits mark the target (before mitigation: the hit itself counts)
          const dur = num(t1.duration), res = num(t1.magic_resistance), add = num(t1.atk_addition);
          if (!(dur > 0) || !(add > 0 || res)) return;
          battle.on('hit', (ctx) => {
            if (ctx.source !== unit || !ctx.dmg?.isAttack || !ctx.target || ctx.target.side !== 'enemy') return;
            // shown (`visible`): its buff logos_t_2[core] carries logos_talent_debuff_01 (render/fxstatus.js KEY_FX)
            battle.applyStrongest(ctx.target, T2_KEY, { duration: dur, value: add, source: unit, visible: true, mods: () => (res ? { resFlat: res } : {}) });
          }, { owner: unit, priority: 10, calc: true }); // logos_t_2 ON_CALCULATE_DAMAGE CreateBuff [core]: a 无敌 / 沉睡 target is marked too
          // "受到的法术伤害提高N点": every arts damage on a marked enemy, after the attack multiplier, before its RES
          once(battle, 'logos:artsAddition', () => battle.on('hit', (ctx) => {
            const d = ctx.dmg;
            if (!d || d.type !== 'arts' || !ctx.target || ctx.target.side !== 'enemy') return;
            const m = /** @type {BuffRec | null} */ (ctx.target.findBuff(T2_KEY));
            if (m && m.data && m.data.value > 0) d.amount += m.data.value;
          }, { priority: -50 }));
        } },
      ],
      install(battle, unit) {
        // 提喻: keep attacking the locked target while it stays a target; a new lock otherwise
        battle.on('beforeAttack', (ctx) => {
          if (ctx.attacker !== unit || !s2On(unit) || !ctx.targets.length) return;
          const L = unit.mem.logosLock;
          const prof = ctx.profile || unit.profile;
          if (L && L.target.alive) {
            const cands = battle.enemiesInKeys(unit.rangeKeys, unit, prof);
            if (cands.includes(L.target) || battle.blockedTargets(unit, prof).includes(L.target)) { ctx.targets = [L.target]; return; }
          }
          unlock(battle, unit);
          unit.mem.logosLock = { target: ctx.targets[0], n: 0 };
          // logos_s_2[lock] on the target: ON_BUFF_ENABLE CreateLineEffect logos_skill2_line_01 from him to it
          battle.fx('kitHit', { x: unit.x, y: unit.y, id: ctx.targets[0].id, src: unit.id, k: 'logos:lock', on: 1 });
          ctx.targets = [ctx.targets[0]];
        }, { owner: unit });
        // CCR-Δ: 8 % of every arts damage as 凋亡 损伤
        const ep = num(hidden.ep_damage_ratio);
        if (ep > 0) {
          battle.on('damaged', (ctx) => {
            if (ctx.source !== unit || ctx.type !== 'arts' || !(ctx.amount > 0) || !ctx.target || ctx.target.side !== 'enemy') return;
            elementDmg(battle, unit, ctx.target, 'apoptosis', ctx.amount * ep, ['trait', 'logosCcrd']);
          }, { owner: unit });
        }
        // CCR-Y: a normal-attack (or 语汇演化) hit on an elite / leader enemy gives SP — logos_equip_003[sp] is
        // v035_common_addsp, ON_CALCULATE_DAMAGE: before the target can cancel the hit, so a dodged one or one on a 无敌 / 沉睡
        // elite gives it too (`calc`)
        const sp = num(tb.sp);
        if (sp > 0) {
          onHitBy(battle, unit, (ctx) => {
            const d = ctx.dmg;
            if (!d || d.type === 'element' || !ctx.target || ctx.target.side !== 'enemy') return;
            if ((d.isAttack || (d.tags || []).includes('logosLexicon')) && isElite(ctx.target)) giveSp(unit, sp, 'trait');
          }, 0, true);
        }
      },
    };
  },
};
