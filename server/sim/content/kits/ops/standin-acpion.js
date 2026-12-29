// server/sim/content/kits/ops/standin-acpion.js — 郁金香 (char_608_acpion) 补位 stand-in kit: 3 瑕光 (S3), 4 焰尾 (S2),
// 5 凛御银灰 / 6 圣聆初雪 / 缪尔赛思 / 耀骑士临光 (S3 + module SOL-X on the elite). Stand-in contract: ../README.md.

import { absoluteRangeKeys, sortEnemyTargets } from '../../../targeting.js';
import { num, talentBb, traitBb, skillRec, statBuff, toggleBuff, up } from '../shared/tier1.js';
/** @import { KitFns, KitSkill } from '../shared/tier1.js' */
/** @import { Battle } from '../../../Battle.js' */
/** @import { Unit } from '../../../units.js' */

const S1 = 'skchr_acpion_1', S2 = 'skchr_acpion_2', S3 = 'skchr_acpion_3';
/**
 * S3 只余芬芳's slashes: `times` (8) of them, one per OnAttack event of her `Skill` clip — the first at the cast record's
 * `hit` (0.4 s), then every 1/6 s to the clip's end (1.567 s; `MultiMeleeAttack` `_waitAttackEventForAllAttacks`).
 */
const SLASH_GAP = 1 / 6;
/** Her `Skill_2` clip: what the cast plays instead when it finds nobody to slash (the group's second ability, [Empty]). */
const EMPTY_CLIP = 0.6;
/** S3's buff while its ability is cast (`BuffDuringCastingFixed` acpion_s): 无敌, 无法阻挡 — stun / freeze refused by a hook. */
const FRAGRANCE_KEY = 'acpion:fragrance';

/** Enemies S3 slashes: a selectable enemy on the x-1 skill range, air units included (its selector's `_targetMotion` 3; PRTS 备注 "※可对空"). */
const SLASH_PROFILE = Object.freeze({ canHitFly: true });

/** @type {KitFns} */
export default {
  // 郁金香 (尖兵, blocks 2) — numbers from data/backups.json (normal E2 Lv1 rank 4, elite E2 Lv60 rank 7; skill_table and
  // PRTS 郁金香(卫戍协议) agree). DP (部署费用) is the player's redeploy currency here (DESIGN §5.5 "DP").
  //   无垠之心: from each deployment until her 2nd skill activation of it, SP recovery +sp_recovery_per_sec (module SOL-X Lv3:
  //      +1/s) — `cnt` 2.
  //   浪潮之心: ATK +atk; each enemy she kills +cost DP.
  //   S1 钻心 (instant; skchr_acpion_1: a CastSkill in the Skill state, `MeleeAttack` on her `Attack` clip): her targets are
  //      taken as the cast starts — up to max_target ground enemies, the ones she blocks first (BlockedOrAdvancedSelector) —, and
  //      at the clip's OnAttack come +cost DP (`BuffToOwner` ON_SPELL_ON) and ATK × atk_scale physical damage to those still
  //      alive; with nobody left the DP comes all the same (`_allowNoTarget`). A cast cut before it gives neither.
  //   S2 迅瞬 (10 s): ASPD +attack_speed, ignores def_penetrate of the target's DEF, and "逐渐获得" trig_cnt × cost DP: one
  //      every `interval` s from the cast (6 × 1.6 s / 7 × 1.4 s, all inside the 10 s) [ASSUMED: none at the cast, and the
  //      DP not yet given is lost if the skill ends early].
  //   S3 只余芬芳 (instant; skchr_acpion_3: a CastSkill in the Skill state): +cost DP as the cast starts, then `times` slashes, each
  //      ATK × atk_scale physical ignoring def_penetrate (50 %) of DEF, on ONE enemy (the selector's `_limitTargetNum` with
  //      `_maxNum` 1, and no max_target on the blackboard): the one taken as the cast starts from the x-1 skill range, another
  //      one only when it is dead (`_selectTargetTiming` 2); nobody left ends the skill there (no `_allowNoTarget`). While the
  //      ability is cast she has 无敌, 无法阻挡, 眩晕免疫, 冻结免疫 (acpion_s); the Skill state lasts 0.233 s longer (`cast.esc`), without
  //      them. A cast that finds nobody plays `Skill_2` (0.6 s) with the same DP and buff and no slash (AbilityFirstSucceedGroup).
  //   Module SOL-X (elite, trait override): "阻挡敌人时攻击力和防御力各+8％" — while she blocks (none during S3: 无法阻挡).
  //   Triggers (data, nothing set here): S1 / S2 DEFAULT; S3 DEFAULT on its x-1 rangeId (a selectable enemy in
  //      it, air units too — the client's basic strategy, maintainer decision 2026-10-11).
  char_608_acpion: (bb, chess) => {
    const t0 = talentBb(chess, 0), t1 = talentBb(chess, 1), tb = traitBb(chess);
    const r1 = skillRec(chess, S1), r2 = skillRec(chess, S2), r3 = skillRec(chess, S3);
    /** @param {Battle} battle @param {Unit} unit @param {number} n */
    const dp = (battle, unit, n) => {
      if (!(n > 0)) return;
      battle.addDp(unit.ownerId, n);
    };
    /** @type {Record<string, KitSkill>} */
    const skills = {};
    if (r1) {
      const b1 = r1.bb ?? {};
      skills[S1] = {
        kind: 'instant',
        onStart({ battle, unit, skill }) {
          const prof = unit.profile, n = Math.max(1, Math.floor(num(b1.max_target, 2)));
          const blocked = sortEnemyTargets(battle, unit, battle.blockedTargets(unit, prof), prof?.priority ?? null);
          const others = battle.enemiesInKeys(unit.rangeKeys || [], unit, prof).filter((e) => !blocked.includes(e));
          skill.castPick = [...blocked, ...sortEnemyTargets(battle, unit, others, prof?.priority ?? null)].slice(0, n);
        },
        onStrike({ battle, unit, skill }) {
          dp(battle, unit, num(b1.cost));
          const v = /** @type {Unit[]} */ (skill.castPick ?? []).filter((e) => e.alive);
          if (v.length) battle.fx('slash', { x: unit.x, y: unit.y, id: unit.id, n: v.length, i: 0 });
          for (const e of v) battle.dealDamage(unit, e, { amount: unit.s.atk * num(b1.atk_scale, 1), type: 'phys', isSkill: true, tags: ['skill'] });
        },
      };
    }
    if (r2) {
      const b2 = r2.bb ?? {};
      const total = Math.max(0, Math.floor(num(b2.trig_cnt, 0))), iv = Math.max(0.1, num(b2.interval, 1)), per = num(b2.cost, 1);
      skills[S2] = {
        kind: 'duration',
        mods: { aspd: num(b2.attack_speed), defIgnorePct: num(b2.def_penetrate) },
        onStart({ unit }) { unit.mem.acpionDp = { acc: 0, n: 0 }; },
        onTick({ battle, unit, dt }) {
          const m = unit.mem.acpionDp;
          if (!m) return;
          m.acc += dt;
          while (m.acc + 1e-9 >= iv && m.n < total) { m.acc -= iv; m.n++; dp(battle, unit, per); }
        },
        onEnd({ unit }) { unit.mem.acpionDp = null; },
      };
    }
    if (r3) {
      const b3 = r3.bb ?? {};
      const times = Math.max(1, Math.floor(num(b3.times, 8))), scale = num(b3.atk_scale, 1), pen = num(b3.def_penetrate, 0);
      const grid = r3.rangeGrid?.length ? r3.rangeGrid : null;
      /** The enemy of the x-1 skill range a slash goes to. @param {Battle} battle @param {Unit} unit @returns {Unit | null} */
      const pick = (battle, unit) => {
        const keys = grid ? absoluteRangeKeys(grid, unit.tileR, unit.tileC, unit.dir, 0) : unit.rangeKeys || [];
        return sortEnemyTargets(battle, unit, battle.enemiesInKeys(keys, unit, SLASH_PROFILE), null)[0] ?? null;
      };
      skills[S3] = {
        kind: 'instant',
        castVariant: ({ battle, unit }) => (pick(battle, unit) ? null : 'Empty'),   // (the [Empty] ability's clip: anims skill `variants`)
        onStart({ battle, unit, skill }) {
          dp(battle, unit, num(b3.cost));
          const e = pick(battle, unit);
          skill.castPick = e ? [e] : [];
          battle.addBuff(unit, {
            key: FRAGRANCE_KEY, duration: e ? skill.castTiming().action : EMPTY_CLIP,
            flags: { invulnerable: true, noBlock: true }, visible: true, source: unit, tags: ['skill'],
          });
          battle.releaseBlocked(unit);
        },
        onCastCut({ battle, unit }) { battle.removeBuff(unit, FRAGRANCE_KEY); },
        onStrike({ battle, unit, skill }) {
          const esc = skill.cast?.esc ?? 0;
          let main = /** @type {Unit | undefined} */ (skill.castPick?.[0]) ?? null;
          if (!main) {   // (the [Empty] ability: its shorter clip ends the Skill state)
            unit.skillStateUntil = /** @type {number} */ (unit.skillStateUntil) - (skill.castTiming().action - EMPTY_CLIP);
            return;
          }
          const seq = unit.deploySeq, until = /** @type {number} */ (unit.skillStateUntil);
          let over = false;
          /** @param {number} i */
          const slash = (i) => {
            if (over || !up(unit) || unit.deploySeq !== seq) return;
            // (thrown out of the Skill state: the rest of the slashes and the buff go with the ability)
            if (!unit.canAct || /** @type {number} */ (unit.skillStateUntil) < until - 1e-9) over = true;
            else {
              if (!main?.alive || main.hidden) main = pick(battle, unit);
              if (!main) {
                over = true;
                if (!i) skill.strikeNoTarget();
                else unit.skillStateUntil = battle.time + esc;
              }
            }
            if (over || !main) { battle.removeBuff(unit, FRAGRANCE_KEY); return; }
            battle.fx('slash', { x: unit.x, y: unit.y, id: unit.id, n: 1, i, ...(i < times - 1 ? { k: 'acpion:s3on' } : null) });
            battle.dealDamage(unit, main, { amount: unit.s.atk * scale, type: 'phys', defIgnorePct: pen, isSkill: true, tags: ['skill', 'slash'], k: 'acpion:s3hit' });
          };
          slash(0);
          for (let i = 1; i < times; i++) battle.after(i * SLASH_GAP, () => slash(i), { owner: unit });
        },
      };
    }
    return {
      skills,
      talents: [
        { install(battle, unit) { // 无垠之心
          const per = num(t0.sp_recovery_per_sec), cnt = Math.max(1, Math.floor(num(t0.cnt, 2)));
          if (!(per > 0)) return;
          battle.on('deploy', ({ unit: u }) => {
            if (u !== unit) return;
            unit.mem.acpionCasts = 0;
            battle.addBuff(unit, { key: 'acpion:boundless', mods: { spRecoveryFlat: per }, tags: ['talent'] });
          }, { owner: unit });
          battle.on('skillCast', ({ unit: u }) => {   // acpion_t_1 ON_SKILL_START
            if (u !== unit) return;
            unit.mem.acpionCasts = (unit.mem.acpionCasts ?? 0) + 1;
            if (unit.mem.acpionCasts >= cnt) battle.removeBuff(unit, 'acpion:boundless');
          }, { owner: unit });
        } },
        { install(battle, unit) { // 浪潮之心
          statBuff(battle, unit, 'acpion:tide', { atkPct: num(t1.atk) });
          const n = num(t1.cost);
          if (n > 0) battle.on('kill', ({ killer, victim }) => { if (killer === unit && victim?.side === 'enemy') dp(battle, unit, n); }, { owner: unit });
        } },
      ],
      install(battle, unit) {
        const ma = num(tb.atk, 0), md = num(tb.def, 0); // module SOL-X: 阻挡敌人时攻击力和防御力各+8％
        if (ma || md) toggleBuff(battle, unit, 'acpion:sol', () => unit.blocking.length > 0, { atkPct: ma, defPct: md });
        // S3: 眩晕免疫, 冻结免疫 while its effects last
        if (r3) battle.on('beforeStatus', (c) => {
          if (c.target === unit && (c.status === 'stun' || c.status === 'freeze') && unit.findBuff(FRAGRANCE_KEY)) c.cancel = true;
        }, { owner: unit });
      },
    };
  },
};
