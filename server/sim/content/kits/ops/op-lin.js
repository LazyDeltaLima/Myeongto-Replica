// server/sim/content/kits/ops/op-lin.js — 林 (char_4080_lin) 自选 operator kit: 6★ 阵法术师 (术师), an owned-6★ pick of the
// tier-5 and tier-6 自选 slots; every skill, both talents, the trait and both modules at every form.
// Kit contract and the 自选 rules: ../README.md ("How to add an operator (自选)").
//
// Forms (data/backups.json units.char_4080_lin, the DIY slot statuses): normal = E2 Lv1, skills at rank 4, no module;
// elite = E2 Lv60, rank 7, the picked module at stage 1 (tier 5) or 3 (tier 6). Full potential.
// Sources: character_table / skill_table / battle_equip_table; the client's battle data (charpack char_4080_lin, battle/prefabs
// [uc]skills skchr_lin_1/2/3, buff_template_data lin_t_1 / lin_t_1[damage] / [disable] / lin_t_1_s_3 / [common] / [refresh] / lin_t_2 /
// lin_e_002[half_attribute] / lin_e_002_trait); PRTS 林 (计出万全, 玲珑, 荫庇, 流光乍裂 备注) and 卫戍协议/帮助 §技能操作
// ("携带状态切换类技能的干员…每次部署后仅开启一次技能"; 阵法术师 "在初始攻击范围内存在敌人时释放技能"; 【流光乍裂】 "在自定义范围内存在敌人时释放技能").
// - Trait (阵法术师) "通常时不攻击且防御力和法术抗性大幅度提升，技能开启时攻击造成群体法术伤害": the profession (professions.js
//   phalanx — DEF +def ×, RES +magic_resistance while no skill runs; while one runs, `rangeAoe`: every selectable enemy of
//   her range at once, air units too). Module PLX-X “七窍玲珑” overrides it with "更大幅度提升" (def 2.15 / magic_resistance
//   25, the profession's trait tunables) and "技能开启时保留部分效果" (lin_e_002[buff] def 1 / magic_resistance 10): DEF +100 %
//   and RES +10 while any skill runs — 玲珑's switched state too (PRTS: "技能开启时的效果均会生效"). Module PLX-Y “情与义”:
//   "范围内敌人越多造成的伤害越高（最高提升15%）" — the hidden module talent: +damage_scale (3 %) per enemy on her range, at most
//   max_valid_stack_cnt (5), on every damage she deals (the 琉璃璧 bursts too), counted like 卡涅利安's PLX-Y (every living
//   enemy standing on her current range).
// - T1 计出万全 (lin_t_1, HIGH_PRIORITY ON_TAKE_DAMAGE): a 琉璃璧 on her from every deployment. BlockDamage `_useFixedValue`: it
//   takes up to `value` (200) of every damage instance, of every type (`_filterDamageType` off), after DEF / RES and the
//   multipliers, and is never spent (buff `blockFixed`); one over it goes through less 200 and breaks it before it reaches the
//   HP: on every enemy of Lin's CURRENT attack range centred on the holder (the selector of her "Attack") lin_t_1[damage] —
//   stun `stun` s at once, atk_scale × Lin's ATK arts (source Lin) in the buff's first tick (ON_BUFF_LATE_ENABLE), so a lethal
//   hit still sets it off. lin_t_1[disable] brings it back `interval` s later (8 s; PLX-Y stage 3: 6 s). A 流失 or an element
//   损伤 never touches it, nor a hit cancelled before (a dodge). A mode switch changes none of it: her lin_t_1[disable] goes on.
// - T2 韬光 (lin_t_2, ON_TAKE_DAMAGE → IsIgnoreForSp → Dice prob → ModifySp sp): one roll per damage instance that could give
//   受击回复 SP, whatever its amount — `BuffContainer.OnTakeDamage` runs every buff, so a hit the 琉璃璧 absorbs whole rolls too.
//   No SP while a skill runs (玲珑's state is none: docs/rules/sim.md 「토글 스킬」).
// - S1 玲珑 (MANUAL, data SEARCH, a 状态切换类 skill: switched on once per deployment and kept: kind 'switch'):
//   attack interval +base_attack_time (+1.0 s on her 2.0 s), ATK +atk, every enemy each attack hits 停顿 attack@sluggish s.
//   PRTS "并不实际属于技能期间": the SP fills again meanwhile, and what asks whether a skill is affecting finds none.
// - S2 荫庇 (MANUAL, data SEARCH, 25 s): ASPD +attack_speed, taunt +taunt_level (−1: "自身不容易受到敌人攻击"); every other allied
//   unit on her range (AuraAbility: `_selfOption` EXCLUDE, ground, professionMask 767 — summons yes, devices no) gets a lin_t_1 of
//   its own (`independentCharacterSource`: one per 林) — threshold `value`, Lin's ATK and source, its own break and regrowth. An
//   ally that leaves the range loses it but keeps its regrowth clock (the template's ON_BUFF_FINISH clears that only once she is
//   out of mode 2), all of it goes with the skill.
// - S3 流光乍裂 (MANUAL, data CUSTOM_RANGE on its x-2, 26 / 28 s): ATK +atk; range x-2, the bursts' too (lin_t_1_s_3_selector on the
//   skill's range); lin_t_1_s_3 stands for lin_t_1: threshold ×talent_scale (the Talent's `_scaleCertainKeyList` value), DEFAULT
//   priority, and its break is an ability (lin_t_1_s_3[common]) that acts a tick later — after the hit has landed (PRTS: "伤害应用后"),
//   so a lethal one sets nothing off. A knock-out by her attack (ON_TARGET_KILLED of "Attack", one per attack) puts
//   lin_t_1_s_3[refresh] on her for 0.2 s; as it ends a standing 琉璃璧 bursts and stays, a broken one comes back. The auto battle
//   never switches it off early.

import { num, talentBb, moduleBb, traitBb, skillRec, up, giveSp, batMod } from '../shared/tier1.js';
import { absoluteRangeKeys } from '../../../targeting.js';
import { bodyInRange } from '../../../body.js';
import { isHpLoss } from '../../../damage.js';
import { BUFF_PRIO, COLS } from '../../../constants.js';

/** @import { KitFns } from '../shared/tier1.js' */
/** @import { Battle } from '../../../Battle.js' */
/** @import { Unit } from '../../../units.js' */
/** @typedef {{ seq: number, timer: { cancel(): void } }} Regrowth a broken 琉璃璧: its holder's deployment, the clock */

const S1 = 'skchr_lin_1';
const S2 = 'skchr_lin_2';
const S3 = 'skchr_lin_3';
/** The 琉璃璧 `lin` gave (one per holder and 林: her own, and the S2 copies on her allies). @param {Unit} lin */
const glassKey = (lin) => `lin:glass:${lin.id}`;
/** PLX-X: the part of the trait kept while a skill runs. */
const KEEP_KEY = 'lin:plxKeep';
/** S2 荫庇: how often the allies on her range are checked for a 琉璃璧. */
const SHELTER_IV = 0.1;
/** lin_t_1_s_3[refresh]'s lifeTime: a knock-out's break comes as it ends. */
const REFRESH = 0.2;

/** @param {Parameters<typeof skillRec>[0]} chess @param {string} id */
const bbOf = (chess, id) => skillRec(chess, id)?.bb ?? {};
/** @param {Unit} lin */
const s3On = (lin) => !!(lin.skill && lin.skill.active && lin.skill.id === S3);

/** @type {KitFns} */
export default {
  char_4080_lin: (bb, chess) => {
    const t0 = talentBb(chess, 0), t1 = talentBb(chess, 1);
    const hidden = moduleBb(chess);   // PLX-Y: damage_scale per enemy, max_valid_stack_cnt
    const tb = traitBb(chess);        // PLX-X: lin_e_002[buff] def / magic_resistance
    const b1 = bbOf(chess, S1), b2 = bbOf(chess, S2), b3 = bbOf(chess, S3);
    const g3 = skillRec(chess, S3)?.rangeGrid ?? null;
    const glass = { value: num(t0.value, 200), atkScale: num(t0.atk_scale, 1), stun: num(t0.stun, 1), interval: num(t0.interval, 8) };
    const s3Scale = num(b3.talent_scale, 1);

    /** The regrowth clocks of the 琉璃璧 `lin` gave (lin_t_1[disable]), by holder id. @param {Unit} lin @returns {Map<number, Regrowth>} */
    const clocks = (lin) => (lin.mem.linRegrow ??= new Map());
    /** Whether `holder`'s 琉璃璧 is broken now. @param {Unit} lin @param {Unit} holder */
    const broken = (lin, holder) => clocks(lin).get(holder.id)?.seq === holder.deploySeq;
    /** Whether `holder` has a right to one now: Lin always, an ally while 荫庇 covers it. @param {Unit} lin @param {Unit} holder */
    const covered = (lin, holder) => holder === lin || !!lin.mem.shelter?.has(holder.id);
    /** Put the standing 琉璃璧 on `holder`: Lin's own in 流光乍裂 is lin_t_1_s_3. @param {Battle} battle @param {Unit} lin @param {Unit} holder */
    const raise = (battle, lin, holder) => {
      if (!holder.alive) return;
      const s3 = holder === lin && s3On(lin);
      battle.addBuff(holder, { key: glassKey(lin), blockFixed: glass.value * (s3 ? s3Scale : 1), prio: s3 ? BUFF_PRIO.DEFAULT : BUFF_PRIO.HIGH, source: lin,
        visible: true, tags: ['talent'], onBreak: () => {
          if (!s3) { shatter(battle, lin, holder); return; }
          if (lin.mem.linBreaking) return;   // (its ability is already cast)
          lin.mem.linBreaking = battle.after(0, () => { lin.mem.linBreaking = null; if (lin.alive && !broken(lin, lin)) shatter(battle, lin, lin, g3); }, { owner: lin });
        } });
    };
    /** The burst around `holder` on `grid` (Lin's current range by default). @param {Battle} battle @param {Unit} lin @param {Unit} holder @param {number[][] | null} [grid] */
    const burst = (battle, lin, holder, grid = null) => {
      const keys = absoluteRangeKeys(grid ?? lin.liveRangeGrid ?? lin.rangeGrid ?? [[0, 0]], holder.tileR, holder.tileC, lin.dir, 0);
      const amount = lin.s.atk * glass.atkScale;
      for (const e of battle.enemiesInKeys(keys, lin, { canHitFly: true })) {
        if (glass.stun > 0) battle.applyStatus(e, 'stun', { duration: glass.stun, source: lin });
        battle.after(0, () => { if (e.alive && amount > 0) battle.dealDamage(lin, e, { amount, type: 'arts', tags: ['talent', 'lin:glass'], moment: 'lin_t_1[damage]', k: [] }); });
      }
      battle.fx('kitHit', { x: holder.x, y: holder.y, id: holder.id, src: lin.id, k: grid ? 'lin:burst3' : 'lin:burst' });
    };
    /** Break `holder`'s 琉璃璧; it grows back `interval` s later, where it still has a right to one. @param {Battle} battle @param {Unit} lin @param {Unit} holder @param {number[][] | null} [grid] */
    const shatter = (battle, lin, holder, grid = null) => {
      battle.removeBuff(holder, glassKey(lin));
      const seq = holder.deploySeq;
      clocks(lin).set(holder.id, { seq, timer: battle.after(glass.interval, () => {
        clocks(lin).delete(holder.id);
        if (holder.deploySeq === seq && covered(lin, holder)) raise(battle, lin, holder);
      }, { owner: lin }) });
      burst(battle, lin, holder, grid);
    };
    /** End the regrowth clock of `id`. @param {Unit} lin @param {number} id */
    const unclock = (lin, id) => { clocks(lin).get(id)?.timer.cancel(); clocks(lin).delete(id); };
    /** Lin's mode changed: her own 琉璃璧, when it stands, is the new mode's. @param {Battle} battle @param {Unit} lin */
    const remode = (battle, lin) => {
      if (!lin.findBuff(glassKey(lin))) return;
      battle.removeBuff(lin, glassKey(lin));
      raise(battle, lin, lin);
    };
    /** S2: the allied units (not Lin, not devices) on her range get / keep / lose their 琉璃璧. @param {Battle} battle @param {Unit} lin */
    const shelterTick = (battle, lin) => {
      const st = lin.mem.shelter;
      if (!st || !lin.rangeKeySet) return;
      const now = new Set();
      for (const a of battle.alliesFor(lin)) {
        if (a === lin || a.kind === 'device' || !lin.rangeKeySet.has(a.tileR * COLS + a.tileC)) continue;
        now.add(a.id);
        if (!st.has(a.id)) { st.add(a.id); if (!broken(lin, a)) raise(battle, lin, a); }
      }
      for (const id of [...st]) {
        if (now.has(id)) continue;
        st.delete(id);
        const a = battle.unitById(id);
        if (a) battle.removeBuff(a, glassKey(lin));
      }
    };
    /** @param {Battle} battle @param {Unit} lin */
    const endShelter = (battle, lin) => {
      const st = lin.mem.shelter;
      lin.mem.shelter = null;
      for (const id of st || []) { const a = battle.unitById(id); if (a) battle.removeBuff(a, glassKey(lin)); }
      for (const id of [...clocks(lin).keys()]) if (id !== lin.id) unclock(lin, id);
    };

    return {
      skills: {
        [S1]: {   // (kind 'switch': data `cast.toggle`)
          mods: { atkPct: num(b1.atk), batPct: batMod(b1.base_attack_time, chess) },
          attack: { onHitStatus: { key: 'sluggish', duration: num(b1['attack@sluggish']) } },
        },
        [S2]: {
          kind: 'duration',
          mods: { aspd: num(b2.attack_speed), taunt: num(b2.taunt_level) },
          onStart({ battle, unit }) { unit.mem.shelter = new Set(); shelterTick(battle, unit); },
          onTick({ battle, unit, dt }) {
            unit.mem.shelterAcc = (unit.mem.shelterAcc ?? 0) + dt;
            if (unit.mem.shelterAcc + 1e-9 < SHELTER_IV) return;
            unit.mem.shelterAcc = 0;
            shelterTick(battle, unit);
          },
          onEnd({ battle, unit }) { unit.mem.shelterAcc = 0; endShelter(battle, unit); },
        },
        [S3]: {
          kind: 'duration',
          mods: { atkPct: num(b3.atk) },
          targeting: g3 ? { rangeGrid: g3 } : undefined,
          onStart({ battle, unit }) { remode(battle, unit); },
          onAttack({ battle, unit, targets }) { // a knock-out by this attack
            if (!(targets || []).some((/** @type {Unit} */ t) => t && t.side === 'enemy' && !t.alive)) return;
            unit.mem.linRefresh?.cancel();
            unit.mem.linRefresh = battle.after(REFRESH, () => {
              if (!up(unit)) return;
              if (broken(unit, unit)) { unclock(unit, unit.id); raise(battle, unit, unit); } else burst(battle, unit, unit, g3);
            }, { owner: unit });
          },
        },
      },
      talents: [
        { install(battle, unit) { // 计出万全
          battle.on('deploy', (c) => { if (c.unit === unit) { unit.mem.linRegrow = null; unit.mem.linBreaking = null; raise(battle, unit, unit); } }, { owner: unit });
          battle.on('skillEnd', (c) => { if (c.unit === unit && c.skill.id === S3) remode(battle, unit); }, { owner: unit });
        } },
        { install(battle, unit) { // 韬光
          const p = num(t1.prob), sp = num(t1.sp);
          if (!(p > 0 && sp > 0)) return;
          battle.on('damaged', (c) => {
            if (c.target !== unit || !c.dmg || c.dmg.noSp || c.type === 'element' || isHpLoss(c.dmg) || !up(unit)) return;
            if (battle.rng.chance(p)) giveSp(unit, sp);
          }, { owner: unit });
        } },
      ],
      install(battle, unit) {
        // PLX-X “七窍玲珑”: 技能开启时保留部分效果 (any skill; 玲珑's switched state included)
        const keepDef = num(tb['lin_e_002[buff].def']), keepRes = num(tb['lin_e_002[buff].magic_resistance']);
        if (keepDef || keepRes) {
          const keep = (/** @type {boolean} */ on) => { if (on) battle.addBuff(unit, { key: KEEP_KEY, mods: { defPct: keepDef, resFlat: keepRes }, tags: ['module'] }); else battle.removeBuff(unit, KEEP_KEY); };
          battle.on('skillStart', (c) => { if (c.unit === unit) keep(true); }, { owner: unit });
          battle.on('skillEnd', (c) => { if (c.unit === unit) keep(false); }, { owner: unit });
          battle.on('skillToggle', (c) => { if (c.unit === unit) keep(c.on); }, { owner: unit });
        }
        // PLX-Y “情与义”: +damage_scale per enemy on her range (≤ max_valid_stack_cnt), every damage she deals
        const per = num(hidden.damage_scale), cap = Math.max(0, Math.floor(num(hidden.max_valid_stack_cnt, 5)));
        if (per > 0 && cap > 0) {
          battle.on('hit', (c) => {
            if (c.source !== unit || !c.target || c.target.side !== 'enemy' || c.dmg.type === 'element' || !unit.rangeKeySet) return;
            let n = 0;
            for (const e of battle.enemies) if (e.alive && !e.hidden && bodyInRange(e, unit.rangeKeySet) && ++n >= cap) break;
            if (n > 0) c.dmg.mul *= 1 + per * n;
          }, { owner: unit, calc: true });
        }
      },
    };
  },
};
