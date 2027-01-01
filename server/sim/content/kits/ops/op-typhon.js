// server/sim/content/kits/ops/op-typhon.js — 提丰 (char_2012_typhon) 自选 operator kit: 6★ 攻城手 (狙击), an owned-6★ pick of
// the tier-5 and tier-6 自选 slots; every skill, both talents, the trait and all three modules at every form.
// Kit contract and the 自选 rules: ../README.md ("How to add an operator (自选)").
//
// Forms (data/backups.json units.char_2012_typhon, the DIY slot statuses): normal = E2 Lv1, skills at rank 4, no module;
// elite = E2 Lv60, rank 7, the picked module at stage 1 (tier 5) or 3 (tier 6). Full potential.
// Sources: character_table / skill_table / battle_equip_table; the client's battle data (charpack char_2012_typhon, battle/prefabs
// [uc]skills skchr_typhon_2 / _3, [uc]projectiles projectile_chr_typhon_s3 / _s3_aim, [uc]equips typhon_equip_*, buff_template_data
// typhon_t_1 / typhon_t_2 / typhon_s_2[…] / typhon_s_3[…] / tyohon_s_3[damage] / typhon_trait_e / typhon_e_003_t / typhon_e_003_tr);
// PRTS 提丰 (备注) and 分支特性信息 攻城手 ("可对空").
// - Trait (攻城手) "优先攻击重量最重的敌人": target priority 'heaviest' (targeting.js); ranged physical arrows that hit air units,
//   range 4-3 (as 早露, kits/ops/op-poca.js).
// - Module SIE-X 自然的包容: typhon_trait_e, ON_CALCULATE_DAMAGE FilterByTargetAttribute MASS_LEVEL ≥ `value` → AtkScaleUp with no
//   apply-way filter: ×atk_scale on every damage of hers against a heavy enemy, the S3 rain included; stage 2+ 锐如兽牙's numbers
//   (12 % a stack, 10 s) come with the composed talent.
// - Module SIE-Y 冰原的影子: typhon_e_003_tr, ON_OUTPUT_DAMAGE DamageScaleBaseOnDistance with no filter: every damage of hers, the rain
//   too, × 1 + damage_scale × (distance − min_dist) / (max_dist − min_dist), clamped to [0, 1] (as op-cuttle.js); ASPD in the stats;
//   stage 2+ 重如沼泥 for the first max_stack_cnt damages.
// - Module ISW-A 提丰特限证章: its trait and talent parts say "在集成战略中" — no effect in this mode; its HP / ATK are in the stats.
// - T1 锐如兽牙 (typhon_t_1, ON_CALCULATE_DAMAGE, no filter): every damage of hers adds a stack (max_stack_cnt) of +def_penetrate 物理
//   穿透 that already counts for that damage — both arrows of S2 one each — whatever the target does with it (a dodge, 无敌). All of
//   them go `duration` s after the last (typhon_t_1[buff_time]). In the S3 mode only under typhon_s_3[t_1_flag], which each arrow of
//   the rain puts on her for 0.03 s as its damage comes.
// - T2 重如沼泥 (typhon_t_2 ON_SKILL_START → typhon_t_2[first_damage] ON_CALCULATE_DAMAGE): while a skill of hers runs, her first
//   (SIE-Y stage 2+: first max_stack_cnt) damages on each enemy are ×atk_scale and put 停顿 `sluggish` s on it, before that damage and
//   whatever becomes of it (a dodged one spends the mark and slows all the same). The marks end with the skill.
// - S1 迅捷打击·γ型 (35 s): ATK +atk, ASPD +attack_speed.
// - S2 冰原秩序: ATK +atk; every attack shoots two arrows, at two different enemies when there are two (targeting 2), else both
//   at the one (S2SecondShot's SecondaryFilterAdvancedSelector prefers one without typhon_s_2[first_shot]); each arrow
//   attack@prob to stun attack@stun s, before its damage (`_activeBuffs`). first_duration s on its first cast of a deployment
//   (typhon_s_2[switch_mode_limited]), then without end (typhon_s_2[switch_mode_inf]) until she leaves; PRTS 备注 "每次部署提丰时，
//   重新计算该技能的使用次数".
// - S3 “永恒狩猎” (CastSkillWithLimitTimes, attack@s3_trigger_time bullets): base attack time +base_attack_time s (flat: batMod). At the
//   cast (typhon_s_3[switch_mode], `_restartFSM`: the attack of the mode is ready) the ability "Aim" marks the heaviest enemy of her own range and disarms her for 1.05 s (typhon_s_3[Disarmed]). The mark
//   (projectile_chr_typhon_s3_aim, AttachToTarget) follows that enemy until it leaves the field, then stays; every 0.2 s it puts
//   typhon_s_3[flag] (0.21 s) on the enemies its 1.3 circle touches (foesInColliderRadius: their 0.1 colliders). Her attack takes
//   the heaviest flagged enemy anywhere; its shot (projectile_chr_typhon_s3) deals nothing itself but, every 0.1 s of its 0.7 s
//   and until s3_max_hit_num arrows have found one, picks a random flagged enemy: tyohon_s_3[damage] on it, whose end 0.23 s
//   later deals s3_atk_scale × ATK physical (AdvancedApplyDamage, apply way NONE: no attack) and, unless that was cancelled,
//   晕眩 s3_stun s.
//   Auto-cast: the data's DEFAULT (the mark is picked from her own range: the SkillTrigger's AutoLoadBoxRange).

import { num, talentBb, moduleOn, traitBb, skillRec, batMod, onHitBy, up, count, tagged } from '../shared/tier1.js';
import { boundedCount, bbCap } from '../shared/bounds.js';
import { canTargetEnemy, sortEnemyTargets } from '../../../targeting.js';
import { ROWS, COLS } from '../../../constants.js';
import { hypot } from '../../../detmath.js';

/** @import { KitFns } from '../shared/tier1.js' */
/** @import { Battle } from '../../../Battle.js' */
/** @import { Unit } from '../../../units.js' */
/** @typedef {{ target: Unit | null, x: number, y: number, inArea: Unit[], until: number, timer: { cancel(): void } | null }} Mark S3's mark: who it follows, where it is, whom it flagged last and until when */

const S1 = 'skcom_quickattack[3]';
const S2 = 'skchr_typhon_2';
const S3 = 'skchr_typhon_3';
/** projectile_chr_typhon_s3_aim: the CircleRange, SelectorForceHitBehaviour `_interval`, and typhon_s_3[flag]'s lifeTime. */
const MARK_RADIUS = 1.3;
const MARK_SCAN = 0.2;
const FLAG_TIME = 0.21;
/** typhon_s_3[Disarmed]'s lifeTime: no attack while she aims. */
const AIM_TIME = 1.05;
/** projectile_chr_typhon_s3: SelectorHitBehaviour `_interval`, `_lifeTime`; tyohon_s_3[damage]'s and typhon_s_3[t_1_flag]'s lifeTime. */
const RAIN_GAP = 0.1;
const RAIN_LIFE = 0.7;
const RAIN_FALL = 0.23;
const FANG_FLAG = 0.03;
/** S3 "攻击范围扩大至全场": every offset that reaches the whole 19 × 21 field whatever her direction. */
const FIELD = (() => {
  const m = Math.max(ROWS, COLS) - 1;
  /** @type {number[][]} */
  const g = [];
  for (let dr = -m; dr <= m; dr++) for (let dc = -m; dc <= m; dc++) g.push([dr, dc]);
  return g;
})();
const FANG_KEY = 'talent:typhon:fang';

/** @param {Parameters<typeof skillRec>[0]} chess @param {string} id */
const bbOf = (chess, id) => skillRec(chess, id)?.bb ?? {};
/** Another mode's attack ability is attached ready (Unit.SwitchMode → DoAttach → Reset). @param {Unit} unit */
const ready = (unit) => { unit.atkCd = 0; unit.atkSearchAt = 0; };
/** The same with `_restartFSM` (S3): the swing under way is cut too. @param {Unit} unit */
const restart = (unit) => { unit.swing = null; unit.castLeft = 0; ready(unit); };

/** @type {KitFns} */
export default {
  char_2012_typhon: (bb, chess) => {
    const t0 = talentBb(chess, 0), t1 = talentBb(chess, 1);
    const tb = traitBb(chess);
    // SIE-X: the hidden part merged into 锐如兽牙's blackboard (no module / SIE-Y / ISW-A ⇒ no atk_scale there)
    const xScale = moduleOn(chess) ? num(t0.atk_scale, 1) : 1;
    const heavyAt = num(t0.value, 3);
    const b1 = bbOf(chess, S1), b2 = bbOf(chess, S2), b3 = bbOf(chess, S3);
    const rainScale = num(b3['attack@s3_atk_scale'], 1), rainStun = num(b3['attack@s3_stun']);
    const rainHits = Math.max(1, Math.floor(boundedCount(num(b3['attack@s3_max_hit_num'], 4), bbCap('attack@s3_max_hit_num'), 4)));

    /** S3: the enemies that carry her flag now. @param {Battle} battle @param {Unit} unit @param {Mark} st */
    const flagged = (battle, unit, st) => (battle.time > st.until + 1e-9 ? []
      : st.inArea.filter((e) => e.alive && e.deployed && !e.hidden && canTargetEnemy(unit, e, unit.profile)));
    /** @param {Mark} st */
    const follow = (st) => { const t = st.target; if (t && t.alive && t.deployed && !t.hidden) { st.x = t.x; st.y = t.y; } };
    /** @param {Battle} battle @param {Unit} unit @param {Mark} st */
    const scan = (battle, unit, st) => {
      st.inArea = battle.foesInColliderRadius(st.x, st.y, MARK_RADIUS).filter((e) => canTargetEnemy(unit, e, unit.profile));
      st.until = battle.time + FLAG_TIME;
    };
    /** One round: up to `rainHits` arrows, one every RAIN_GAP while its shot lives. @param {Battle} battle @param {Unit} unit @param {number} [attackId] */
    const rain = (battle, unit, attackId) => {
      const st = /** @type {Mark | null} */ (unit.mem.typhonMark);
      if (!st) return;
      let left = rainHits;
      const arrow = () => {
        const pool = left > 0 ? flagged(battle, unit, st) : [];
        if (!pool.length) return;
        left--;
        const e = battle.rng.pick(pool);
        battle.fx('kitHit', { x: e.x, y: e.y, id: e.id, src: unit.id, k: 'typhon:arrow' });
        battle.after(RAIN_FALL, () => {
          unit.mem.typhonFangUntil = battle.time + FANG_FLAG;
          if (e.alive) battle.dealDamage(unit, e, { amount: unit.s.atk * rainScale, type: 'phys', isSkill: true, attackId, tags: ['skill', 'typhon:rain'], moment: 'tyohon_s_3[damage]', k: ['typhon:rain'] });
        });
      };
      arrow();
      for (let k = 1; k * RAIN_GAP < RAIN_LIFE - 1e-9; k++) battle.after(RAIN_GAP * k, arrow, { owner: unit });
    };

    return {
      skills: {
        [S1]: { kind: 'duration', mods: { atkPct: num(b1.atk), aspd: num(b1.attack_speed) } },
        [S2]: {
          kind: 'toggle',
          mods: { atkPct: num(b2.atk) },
          targeting: { maxTargets: 2 },
          attack: {
            beforeEachHit({ battle, unit, target, attackId }) {   // typhon_s_2[stun]
              if (unit.mem.typhonLanded !== attackId) { unit.mem.typhonLanded = attackId; battle.fx('kitHit', { x: target.x, y: target.y, id: target.id, src: unit.id, k: 'typhon:s2stop' }); }   // (the first arrow's own sound)
              if (battle.rng.chance(num(b2['attack@prob']))) battle.applyStatus(target, 'stun', { duration: num(b2['attack@stun'], 1), source: unit });
            },
          },
          castVariant: ({ unit }) => ((unit.mem.typhonS2Uses ?? 0) >= 1 ? 'later' : null),   // (mode S2+: its own clips)
          onStart({ unit, skill }) {
            unit.mem.typhonS2Uses = (unit.mem.typhonS2Uses ?? 0) + 1;
            ready(unit);
            skill.timeLeft = unit.mem.typhonS2Uses > 1 ? Infinity : Math.max(0.01, num(b2.first_duration, skill.duration));
          },
          onTick({ skill, dt }) {
            if (!Number.isFinite(skill.timeLeft)) return;
            skill.timeLeft -= dt;
            if (skill.timeLeft <= 1e-9) skill.end('duration');
          },
          onEnd({ unit }) { ready(unit); },
        },
        [S3]: {
          kind: 'ammo',
          ammo: count(b3['attack@s3_trigger_time'], 8),
          mods: { batPct: batMod(b3.base_attack_time, chess) },
          targeting: { rangeGrid: FIELD },
          attack: {
            projectile: 'beam',
            hitsFn: () => 0,
            canAttack: (/** @type {Battle} */ battle, /** @type {Unit} */ unit) => !!unit.mem.typhonMark && flagged(battle, unit, unit.mem.typhonMark).length > 0,
            onHit({ battle, unit, attackId }) {
              rain(battle, unit, attackId);
              // the sound of its ON_ABILITY_ATTACK_FINISH: none once the cast was cut (`AbilityStandard.OnCastEnd` takes `OnAttackFinished` off the event)
              const cuts = unit.castCuts;
              battle.after(unit.castLeft, () => { if (unit.castCuts === cuts) battle.fx('kitHit', { x: unit.x, y: unit.y, id: unit.id, src: unit.id, k: 'typhon:s3finish' }); }, { owner: unit });
            },
          },
          onStart({ battle, unit }) {
            const cands = battle.enemiesInKeys(unit.baseRangeKeys ?? unit.rangeKeys, unit, unit.profile);
            sortEnemyTargets(battle, unit, cands, 'heaviest');
            const t = cands[0] ?? null;
            /** @type {Mark} */
            const st = { target: t, x: t ? t.x : unit.x, y: t ? t.y : unit.y, inArea: [], until: 0, timer: null };
            unit.mem.typhonMark = st;
            restart(unit);
            battle.addBuff(unit, { key: 'typhon:aim', duration: AIM_TIME, flags: { disarm: true }, tags: ['skill'] });
            scan(battle, unit, st);
            st.timer = battle.every(MARK_SCAN, () => { follow(st); scan(battle, unit, st); }, { owner: unit });
            if (t) battle.fx('kitHit', { x: t.x, y: t.y, id: t.id, src: unit.id, k: 'typhon:mark' });
          },
          onTick({ unit }) { const st = unit.mem.typhonMark; if (st) follow(st); },
          onEnd({ battle, unit }) {
            unit.mem.typhonMark?.timer?.cancel();
            unit.mem.typhonMark = null;
            battle.removeBuff(unit, 'typhon:aim');
            restart(unit);
          },
        },
      },
      talents: [
        { install(battle, unit) { // 锐如兽牙
          const per = num(t0.def_penetrate);
          if (!(per > 0)) return;
          const max = count(t0.max_stack_cnt, 5), dur = num(t0.duration, 8);
          onHitBy(battle, unit, ({ dmg }) => {
            if (dmg.noCalc || !up(unit)) return;
            if (unit.mem.typhonMark && !(battle.time <= (unit.mem.typhonFangUntil ?? -1) + 1e-9)) return;
            battle.addBuff(unit, { key: FANG_KEY, duration: dur, refresh: 'stack', maxStacks: max, mods: { defIgnorePct: per }, tags: ['talent'] });
          }, 0, true);
        } },
        { install(battle, unit) { // 重如沼泥
          const scale = num(t1.atk_scale, 1), slug = num(t1.sluggish), max = count(t1.max_stack_cnt, 1);
          battle.on('skillCast', (c) => { if (c.unit === unit) unit.mem.typhonMud = new Map(); }, { owner: unit });
          battle.on('skillEnd', (c) => { if (c.unit === unit) unit.mem.typhonMud = null; }, { owner: unit });
          battle.on('deploy', (c) => { if (c.unit === unit) unit.mem.typhonMud = null; }, { owner: unit });
          onHitBy(battle, unit, ({ target, dmg }) => {
            const marks = /** @type {Map<number, number> | null} */ (unit.mem.typhonMud);
            if (!marks || dmg.noCalc || !(dmg.amount > 0) || !target.alive) return;
            const n = marks.get(target.id) ?? 0;
            if (n >= max) return;
            marks.set(target.id, n + 1);
            dmg.amount *= scale;
            if (slug > 0) battle.applyStatus(target, 'sluggish', { duration: slug, source: unit });
          }, 0, true);
        } },
      ],
      trait: { priority: 'heaviest' },   // 攻城手
      install(battle, unit) {
        // S2: two arrows per attack — both at the one enemy when it is the only target
        if (unit.skill?.id === S2) {
          battle.on('beforeAttack', (ctx) => {
            if (ctx.attacker !== unit || !unit.skill?.active || ctx.targets.length !== 1) return;
            ctx.targets = [ctx.targets[0], ctx.targets[0]];
          }, { owner: unit });
        }
        if (unit.skill?.id === S3) {
          // the round is aimed at the heaviest flagged enemy
          battle.on('beforeAttack', (ctx) => {
            const st = unit.mem.typhonMark;
            if (ctx.attacker !== unit || !unit.skill?.active || !st) return;
            const pool = flagged(battle, unit, st);
            sortEnemyTargets(battle, unit, pool, 'heaviest');
            if (pool.length) ctx.targets = [pool[0]];
          }, { owner: unit });
          // the stun after the damage node of tyohon_s_3[damage]: for a damage that was not cancelled
          battle.on('damaged', (c) => {
            if (c.source === unit && tagged(c.dmg, 'typhon:rain') && c.target.alive && rainStun > 0) battle.applyStatus(c.target, 'stun', { duration: rainStun, source: unit });
          }, { owner: unit });
        }
        // S2 counts its casts per deployment
        battle.on('deploy', (c) => { if (c.unit === unit) unit.mem.typhonS2Uses = 0; }, { owner: unit });
        // SIE-X typhon_trait_e
        if (xScale !== 1) onHitBy(battle, unit, ({ target, dmg }) => { if (!dmg.noCalc && target.weight >= heavyAt) dmg.amount *= xScale; }, 0, true);
        // SIE-Y typhon_e_003_tr
        const ds = num(tb.damage_scale), lo = num(tb.min_dist, 1), hi = num(tb.max_dist, 4.5);
        if (ds > 0) {
          onHitBy(battle, unit, ({ target, dmg }) => {
            const d = hypot(target.x - unit.x, target.y - unit.y);
            dmg.mul *= 1 + ds * Math.max(0, Math.min(1, (d - lo) / Math.max(1e-6, hi - lo)));
          }, 0, true);
        }
      },
    };
  },
};
