// server/sim/content/kits/ops/op-billro.js — 卡涅利安 (char_426_billro) kit, tier 4.
// Conventions of the tier-4 kits: ../shared/tier4.js; kit contract and rules: ../README.md.

import {
  num, tbb, moduleBb, grid, batFlat, whileDeployed, toggleBuff, skillActive, isSel, alt, withDefaults,
} from '../shared/tier4.js';
import { onDamagedOrVoid } from '../shared/tier1.js';
import { aura } from '../shared/tier3.js';
/** @import { KitFns } from '../shared/tier1.js' */
/** @import { SkillRuntime } from '../../../skills.js' */
/** @import { BuffRec } from '../../bonds/shared.js' */
/** @import { Unit } from '../../../units.js' */
/** @import { Buff } from '../../../battle/status.js' */

/** 卡涅利安 S3 食噬之印: the ATK bonus climbs in 1 s steps over 20 s (PRTS 备注; the blackboard has no ramp time). */
const BILLRO_S3_RAMP = 20;
/**
 * 卡涅利安 S3 charged mark (billro_s_3[charge][enhance]: STACK, `maxStackCnt` 5): each 卡涅利安's own (`independentCharacterSource`),
 * under this key and her id; the view shows them as one, by the most stacks.
 */
const BILLRO_MARK = 'billro:mark';
const BILLRO_MARK_MAX = 5;
/** The most stacks of any 卡涅利安's mark on `e`. @param {Unit} e */
const markStacks = (e) => /** @type {Buff[]} */ (e.buffs).reduce((n, b) => (b.status === BILLRO_MARK ? Math.max(n, b.stacks) : n), 0);

/**
 * 卡涅利安's charge stages' sounds (2026-10-22, docs/rules/audio.md 「버프·커스텀 트리거 소리」): billro_s_N[eff_cond] (every
 * 0.1 s) keeps derived buffs on her — outside the skill, 2 charges create [full] (audioSignal billro_s_N_reach_enhance) +
 * [half] unless [full] is there, 1 charge creates [half] (billro_s_N_reach_half) unless [half] is there, 0 finishes them;
 * while the skill runs it keeps [half] (and with every charge stored [full]) without a sound. `n` is the kit's 'charges'
 * (-1 while it runs, `full` = a charged cast), `si` her equipped skill's index; `st` the buffs she holds
 * (`unit.mem.billroStage`, cleared by each deployment). Returns the 'charges' event's sound key or null.
 * @param {{ full: boolean, half: boolean }} st @param {number} si @param {number} n @param {boolean} [full]
 */
export function billroChargeKey(st, si, n, full = false) {
  const s = `billro:s${si + 1}`;
  if (n < 0) { st.half = true; st.full = !!full; return null; }
  if (n === 0) { st.half = st.full = false; return null; }
  if (n >= 2) { if (st.full) return null; st.full = st.half = true; return `${s}:full`; }
  if (st.half) return null;
  st.half = true; st.full = false;
  return `${s}:half`;
}

export default withDefaults({
  // ===== 卡涅利安 (phalanx) S2 沙缚镣锁 — faster attacks on every enemy in range (the trait's 群体法术伤害), 0.3 s
  //       sluggish on each; charged: ATK +10 % and bind; talents
  //       S1 沙暴守卫 (SEARCH: ATK/DEF up; charged — cast with every charge stored — "特性效果在技能期间继续生效", PRTS 备注
  //       "应用蓄力时：应用技能未开启时的特性": the skill-off trait stays in force, the DEF/RES guard AND 不攻击 — she makes
  //       no attack until the skill ends, a pure guard);
  //       S3 食噬之印 (wider range — data rule the 阵法术师 row's SEARCH: an enemy in her initial range; the owner's
  //       ACTIVE_RANGE on the x-2 ended with maintainer decision 2026-10-11 —, ATK +0 % → +140 %/+200 % in 1 s steps over 20 s — PRTS 备注; charged: each attack adds a
  //       stack of the mark BEFORE its damage — PRTS 备注 "于攻击造成伤害前生效，多层效果之间加算叠加" — +20 % damage from
  //       her per stack, ≤ 5, so ×1.2 on the first hit and ×2.0 from the 5th, until the skill ends; each 卡涅利安 has a
  //       mark of her own). Talent 生命之餐 heals on
  //       every skill; module PLX-X keeps part of the guard during any skill, PLX-Y (乡音): +3 % damage per enemy in range
  //       (≤ 5)
  char_426_billro: (bb, chess, def) => {
    const t0 = tbb(def, 0), t1 = tbb(def, 1), mb = moduleBb(def);
    const tb = def.traitBb || {};
    const keepDef = num(tb['billro_e_002[buff].def'], 0), keepRes = num(tb['billro_e_002[buff].magic_resistance'], 0);
    const S1 = isSel(def, 'skchr_billro_1'), S2 = isSel(def, 'skchr_billro_2'), S3 = isSel(def, 'skchr_billro_3');
    const g = grid(def.skill?.rangeGrid);
    // cast with every charge stored (billro_talent_enhance_judge: CompareCharSkillAvailableCnt ≥ 2 before its
    // ClearCharacterSp empties the bar — data cast.spClear, skills.js _spend)
    const isCharged = (/** @type {SkillRuntime} */ skill) => skill.maxCharges > 1 && skill.castCharges >= skill.maxCharges;
    // the charged cast's clips: the skill buff (billro_s_N) switches to mode SN_Enhance when billro_talent_enhance_judge saw
    // ≥ 2 charges available (maxChargeTime 2 — every charge stored), else to SN (render: anims skill `variants.charged`)
    const castVariant = (/** @type {{ skill: SkillRuntime }} */ { skill }) => (isCharged(skill) ? 'charged' : null);
    return {
      // charged S1: the skill-off trait's 不攻击 stays in force while the skill lasts (PRTS S1 备注) — no attack at all
      trait: S1 ? { canAttack: (battle, u) => !(skillActive(u) && u.mem.billroCharged) } : null,
      skills: {
        ...alt(def, {
          skchr_billro_1: () => ({
            kind: 'duration',
            castVariant,
            mods: { atkPct: num(bb.atk), defPct: num(bb.def) },
            onStart({ battle, unit, skill }) {
              unit.mem.billroCharged = isCharged(skill);
              // 蓄力额外效果：特性效果在技能期间继续生效 (the profession removes its own guard buff when a skill starts; the
              // kit trait's canAttack keeps the trait's 不攻击)
              if (unit.mem.billroCharged) battle.addBuff(unit, { key: 'billro:s1guard', mods: { defPct: num(unit.profile?.guardDef, 2), resFlat: num(unit.profile?.guardRes, 20) } });
              battle.fx('shell', { x: unit.x, y: unit.y, id: unit.id, charged: unit.mem.billroCharged ? 1 : 0 });
            },
            onEnd({ battle, unit }) { unit.mem.billroCharged = false; battle.removeBuff(unit, 'billro:s1guard'); },
          }),
          skchr_billro_3: () => ({
            kind: 'duration',
            castVariant,
            targeting: g ? { rangeGrid: g } : undefined,
            onStart({ battle, unit, skill }) {
              unit.mem.billroCharged = isCharged(skill);
              unit.mem.billroRamp = 0;
              unit.mem.billroMarked = new Set();
              battle.addBuff(unit, { key: 'billro:s3atk', mods: { atkPct: 0 } });
              battle.fx('devour', { x: unit.x, y: unit.y, id: unit.id, charged: unit.mem.billroCharged ? 1 : 0 });
            },
            onTick({ unit, dt }) { // 攻击力逐渐增至+N%: PRTS 备注 "从+0%开始在20秒内线性增加，攻击力每1秒更新1次"
              unit.mem.billroRamp = (unit.mem.billroRamp ?? 0) + dt;
              const steps = Math.min(BILLRO_S3_RAMP, Math.floor(unit.mem.billroRamp + 1e-9));
              const b = /** @type {BuffRec | null} */ (unit.findBuff('billro:s3atk'));
              if (b && b.mods.atkPct !== num(bb.atk) * steps / BILLRO_S3_RAMP) { b.mods = { atkPct: num(bb.atk) * steps / BILLRO_S3_RAMP }; unit.markDirty(); }
            },
            onEnd({ battle, unit }) {
              battle.removeBuff(unit, 'billro:s3atk');
              // "持续至技能结束": the marks she set end with her skill
              for (const id of unit.mem.billroMarked || []) {
                const e = battle.unitById(id);
                if (!e || !battle.removeBuff(e, `${BILLRO_MARK}:${unit.id}`)) continue;
                const n = markStacks(e);   // (another 卡涅利安's still there)
                if (n > 0) battle.fx('stacks', { x: e.x, y: e.y, id: e.id, src: unit.id, buff: BILLRO_MARK, n });
              }
              unit.mem.billroMarked = null;
              unit.mem.billroCharged = false;
            },
          }),
        }),
        skchr_billro_2: {
          kind: 'duration',
          castVariant,
          mods: { batPct: batFlat(def, bb.base_attack_time) },
          onStart({ battle, unit, skill }) {
            const charged = isCharged(skill);
            unit.mem.billroCharged = charged;
            if (charged) battle.addBuff(unit, { key: 'billro:charged', mods: { atkPct: num(bb.atk, 0.1) } });
            battle.fx(charged ? 'sandChainsCharged' : 'sandChains', { x: unit.x, y: unit.y, id: unit.id });
          },
          onEnd({ battle, unit }) { unit.mem.billroCharged = false; battle.removeBuff(unit, 'billro:charged'); },
        },
      },
      talents: [
        { install(battle, unit) { // 生命之餐: every skill start heals 40 % max HP (×2 when charged)
          battle.on('skillStart', (c) => {
            if (c.unit !== unit) return;
            const charged = isCharged(c.skill);
            battle.heal(unit, unit, unit.s.maxHp * (charged ? num(t0['billro_t_1[enhance].heal_scale'], 0.8) : num(t0.heal_scale, 0.4)), { self: true });
            // the ability's oneshot cast effect (render/fx/kitofficial.js 'talent')
            battle.fx('talent', { x: unit.x, y: unit.y, id: unit.id, name: 'meal', charged: charged ? 1 : 0 });
          }, { owner: unit });
        } },
        { install(battle, unit) { // 蓄势待发: +0.6 SP/s once a charge is stored
          battle.on('deploy', (c) => { if (c.unit === unit) { unit.mem.billroShown = null; unit.mem.billroStage = null; } }, { owner: unit });
          whileDeployed(battle, unit, 0.1, () => {
            toggleBuff(battle, unit, 'billro:t2', !!unit.skill && unit.skill.charges >= 1 && !skillActive(unit), { spRecoveryFlat: num(t1.sp_recovery_per_sec, 0.6) });
            // the charges stored outside the skill (-1 while it runs) for billro_s_N[eff_cond]'s off-skill effects, which the
            // client checks every 0.1 s too (render/fx/kitofficial.js 'charges')
            const n = !unit.skill ? 0 : skillActive(unit) ? -1 : Math.min(2, unit.skill.charges);
            if (n !== (unit.mem.billroShown ?? 0)) {
              unit.mem.billroShown = n;
              // `full`: a charged cast keeps [full] too while the skill runs (billro_s_N[eff_cond]); `k`: billroChargeKey
              const full = n < 0 && !!unit.mem.billroCharged, si = unit.def?.skill?.index;
              const k = Number.isInteger(si) ? billroChargeKey((unit.mem.billroStage ||= { full: false, half: false }), /** @type {number} */ (si), n, full) : null;
              battle.fx('charges', { x: unit.x, y: unit.y, id: unit.id, n, ...(full ? { full: 1 } : null), ...(k ? { k } : null) });
            }
          });
        } },
      ],
      install(battle, unit) {
        // module PLX-X (elite default): 技能开启时保留部分效果 (any skill; a charged S1 keeps the whole guard instead)
        if (keepDef || keepRes) {
          battle.on('skillStart', (c) => {
            if (c.unit !== unit || (S1 && unit.mem.billroCharged)) return;
            battle.addBuff(unit, { key: 'billro:keep', mods: { defPct: keepDef, resFlat: keepRes } });
          }, { owner: unit });
          battle.on('skillEnd', (c) => { if (c.unit === unit) battle.removeBuff(unit, 'billro:keep'); }, { owner: unit });
        }
        // module PLX-Y: 范围内敌人越多造成的伤害越高（每个 +3 %，最多 5 个）
        const per = num(mb.damage_scale, 0), cap = num(mb.max_valid_stack_cnt, 5);
        if (per > 0) {
          // billro_e_003_tr: an aura that takes selectable enemies only as they enter; each gives her one stack while it wears it
          const near = aura(battle, unit, { key: 'billro_e_003_tr', side: 'enemy', tiles: () => unit.rangeKeys, interval: 0.1, independent: true, mods: {} });
          battle.on('hit', (c) => {
            if (c.source !== unit || c.target.side !== 'enemy') return;
            const n = Math.min(cap, near.count());
            if (n > 0) c.dmg.mul *= 1 + per * n;   // billro_e_003_tr[interval]: ON_OUTPUT_DAMAGE
          }, { owner: unit, calc: true });
        }
        if (S3) {
          // charged S3 食噬之印: each attack adds a stack BEFORE its damage (PRTS 备注 "于攻击造成伤害前生效"); stacks add up,
          // +20 % damage taken from the mark's setter per stack. Each 卡涅利安 stacks her own (the client's buff; PRTS 备注 has one
          // shared by all)
          const key = `${BILLRO_MARK}:${unit.id}`;
          const per = num(bb['attack@damage_scale'], 0.2);
          battle.on('hit', (c) => {
            const e = c.target;
            if (c.source !== unit || e.side !== 'enemy') return;
            const m = /** @type {BuffRec | null} */ (e.findBuff?.(key) || null);
            if (c.dmg.isAttack && skillActive(unit) && unit.mem.billroCharged) {
              const was = markStacks(e);
              if (m) battle.addBuff(e, { key, refresh: 'stack', maxStacks: BILLRO_MARK_MAX, duration: m.timeLeft });
              else {
                const put = battle.addBuff(e, { key, status: BILLRO_MARK, refresh: 'stack', maxStacks: BILLRO_MARK_MAX, duration: Math.max(0.1, (unit.skill?.timeLeft ?? 0) + 0.1), source: unit, visible: true });
                if (put) unit.mem.billroMarked?.add(e.id);
              }
              // the stack count for billro_s_3[mark_effect] (render/fxstatus.js STACK_FX: [full] at 5)
              const n = markStacks(e);
              if (n !== was) battle.fx('stacks', { x: e.x, y: e.y, id: e.id, src: unit.id, buff: BILLRO_MARK, n });
            }
          }, { owner: unit, calc: true });
          // the mark's own ON_TAKE_DAMAGE on its holder (billro_s_3[charge][enhance]): never on a cancelled hit
          battle.on('hit', (c) => {
            const m = c.source === unit ? /** @type {BuffRec | null} */ (c.target.findBuff?.(key) || null) : null;
            if (m && m.source === unit) c.dmg.mul *= 1 + per * (m.stacks || 1);
          }, { owner: unit });
        }
        if (!S2) return;
        // "每次攻击对目标造成0.3秒停顿" (charged: 束缚): every enemy her attack damages — each one on her range. Her S2 attacks'
        // `_activeBuffs` (sluggish, billro_s_2[enhance][root]): on before the damage, so on a cancelled hit too
        onDamagedOrVoid(battle, unit, (c) => {
          const e = c.target;
          if (c.source !== unit || !c.dmg || !c.dmg.isAttack || e.side !== 'enemy' || !e.alive || !skillActive(unit)) return;
          if (unit.mem.billroCharged) battle.applyStatus(e, 'bind', { duration: num(bb['attack@root'], 0.3), source: unit });
          else battle.applyStatus(e, 'sluggish', { duration: num(bb['attack@sluggish'], 0.3), source: unit });
        });
      },
    };
  },
});
