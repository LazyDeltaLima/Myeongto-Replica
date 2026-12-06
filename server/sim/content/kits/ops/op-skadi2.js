// server/sim/content/kits/ops/op-skadi2.js — 浊心斯卡蒂 (char_1012_skadi2) kit, tier 6.
// Conventions of the tier-6 kits: ../shared/tier6.js; kit contract and rules: ../README.md.

import { aggregateMods } from '../../../buffs.js';
import { COLS } from '../../../constants.js';
import { bardRegen } from '../../../professions.js';
import { startCountdown } from '../../tokens.js';
import { hasPower } from '../shared/powers.js';
import {
  num, bv, tbb, tdesc, moduleBb, parseN, live, enemiesIn, isTok, onDefaultSkill, selectedSkill, aura,
} from '../shared/tier6.js';
/** @import { KitFns, KitFn, KitSkill } from '../shared/tier1.js' */
/** @import { Battle } from '../../../Battle.js' */
/** @import { Unit } from '../../../units.js' */
/** @import { BuffRec } from '../../bonds/shared.js' */

/** @param {number} v @param {number} a @param {number} b */
const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);

/**
 * The selectors that take a 孤立 ally too (`ignoreAllyTargetFree`, checked against the official client): her S2 / S3 鼓舞
 * auras (and the seaborn's sktok_skadi2_2 / _3), and 捕食习性's skadi2_t_2 aura (hers and the seaborn's Talents/2). Her
 * trait's HealAura (the seaborn's too) and the module's mark aura do not have it. docs/rules/sim.md 「치료 금지와 孤立」
 */
const ALL_ALLIES = Object.freeze({ ignoreAllyTargetFree: true });

/** 深海猎人: the group tag `abyssal` (skadi2_t_2 CheckCharacterGroupTag). @param {Unit} a */
const isAbyssal = (a) => hasPower(a, 'abyssal');

/**
 * 鼓舞 (ba.inspire "获得额外附加的基础属性加成（同类属性取最高）"): +`val` ATK after the target's own multipliers (flat
 * compensated), strongest source wins. Units flagged `mem.noInspire` (浊心斯卡蒂 "自身不受鼓舞影响") never receive it.
 * @param {Battle} battle @param {Unit} target @param {number} val @param {Unit} src @param {'atk' | 'def'} [stat]
 */
function inspire(battle, target, val, src, stat = 'atk') {
  if (!(val > 0) || !live(target) || target.mem.noInspire) return;
  const key = stat === 'def' ? 'inspire:def' : 'inspire';
  const cur = /** @type {BuffRec | null} */ (target.findBuff(key));
  if (cur && cur.data && cur.data.src !== src.id && cur.data.val > val && cur.timeLeft > 0.1) return;
  const { add, mul } = aggregateMods(/** @type {BuffRec[]} */ (target.buffs).filter((b) => b.key !== key));
  const f = stat === 'def'
    ? Math.max(0, 1 + (add.defPct ?? 0)) * (mul.defMul ?? 1)
    : Math.max(0, 1 + (add.atkPct ?? 0)) * (mul.atkMul ?? 1);
  const flat = f > 1e-6 ? val / f : val;
  battle.addBuff(target, { key, mods: stat === 'def' ? { defFlat: flat } : { atkFlat: flat }, duration: 0.75, refresh: 'replace', source: src, visible: true, data: { src: src.id, val } });
}

// ------------------------------------------------------------------------------------------------------------------
// 浊心斯卡蒂 chess_char_6_04 (吟游者) — S3 "潮涌，潮枯"; 远古血亲 (海嗣); 捕食习性; module 蜕化的残迹

/** @type {KitFn} */
function skadi2(bb, chess, def) {
  const t0 = tbb(def, 0), t1 = tbb(def, 1), mod = moduleBb(chess), tb = def?.traitBb || {};
  const isDef = onDefaultSkill(chess), sid = selectedSkill(chess, def);
  const tokId = def?.talents?.[0]?.tokenKey || (chess?.tokens || [])[0] || 'token_10017_skadi2_dedant';
  const auraRatio = num(tb['attack@atk_to_hp_recovery_ratio'], 0.1);
  // S1 / S2 raise the trait ("特性效果提高至N%") while they run; S3 (default) turns it into the tide. The trait is a
  // 生命回复速度 buff on the allies, not a heal (PRTS 分支特性信息 吟游者; professions.js bardRegen)
  const skillRatio = num(bb['attack@atk_to_hp_recovery_ratio'], auraRatio);
  /** @param {Battle} battle @param {Unit} unit */
  const seaborns = (battle, unit) => battle.allyUnits.filter((t) => isTok(t, tokId, unit) && live(t));
  /** @param {Battle} battle @param {Unit} unit @param {Unit[]} toks @param {{ ignoreAllyTargetFree?: boolean }} [opts] */
  const covered = (battle, unit, toks, opts) => { // allies inside her range ∪ the seaborns' ranges
    const set = new Set(battle.alliesInGrid(unit, opts));
    for (const t of toks) for (const a of battle.alliesInGrid(t, opts)) set.add(a);
    for (const t of toks) set.delete(t);
    return [...set];
  };
  /** @param {Battle} battle @param {Unit} unit @param {Unit} a */
  const inCover = (battle, unit, a) => {
    const k = a.tileR * COLS + a.tileC;
    if (unit.rangeKeySet?.has(k)) return true;
    return seaborns(battle, unit).some((t) => t.rangeKeySet?.has(k));
  };
  /** @type {Record<string, KitSkill>} */
  const skills = {
    // S1 同归殊途之吟 (SP_FULL): full self heal, max HP +max_hp, trait attack@atk_to_hp_recovery_ratio, and
    // damage_resistance of the damage taken by every ally of her (+ 海嗣) range is transferred to her (install)
    skchr_skadi2_1: {
      kind: 'duration',
      mods: { hpPct: num(bb.max_hp) },
      onStart({ battle, unit }) { unit.hp = unit.s.maxHp; battle.fx('heal', { x: unit.x, y: unit.y, id: unit.id }); },
    },
    // S2 同葬无光之愿 (toggle): 鼓舞 ATK / DEF = atk / def × her ATK / DEF on every other ally of her (+ 海嗣) range,
    // trait attack@atk_to_hp_recovery_ratio (trait pulse). 自动触发 with effects on her allies only (nothing to target):
    // on as soon as it is ready (SP_FULL, like 魔王 S1 往昔萦绕身旁); until 0.2.0 the data's DEFAULT left it off until an
    // enemy came into her (or a 海嗣's) range.
    skchr_skadi2_2: { kind: 'toggle', trigger: 'SP_FULL' },
  };
  return {
    skills: {
      ...skills,
      skchr_skadi2_3: {
        kind: 'duration', // effects run in the trait pulse below ("特性变为…")
        onStart({ battle, unit }) { battle.fx('tide', { x: unit.x, y: unit.y, id: unit.id }); },
      },
    },
    trait: {
      install(battle, unit) { // replaces the bard aura: 生命回复速度 normally, tide (true damage + 鼓舞 + self drain) during S3
        unit.mem.noInspire = true; // 自身不受鼓舞影响
        const isInspire = (/** @type {BuffRec} */ b) => b.key === 'inspire' || b.status === 'inspire' || b.key.startsWith('inspire:') || b.key.endsWith(':inspire');
        // "海嗣的攻击范围视为自身攻击范围的延伸": an enemy in a 海嗣's range also satisfies her DEFAULT trigger
        if (unit.skill) unit.skill.addTriggerRange(() => seaborns(battle, unit));
        let n = 0;
        battle.every(0.5, () => {
          if (!live(unit)) return; // the continuous trait (including its skill conversion) survives stun
          for (let i = unit.buffs.length - 1; i >= 0; i--) if (isInspire(/** @type {BuffRec} */ (unit.buffs[i]))) battle.removeBuff(unit, unit.buffs[i]);
          n++;
          const toks = seaborns(battle, unit);
          const allies = covered(battle, unit, toks);
          const sk = unit.skill;
          const on = !!(sk && sk.active);
          if (on && isDef) {
            const val = unit.s.atk * num(bb.atk);
            for (const a of covered(battle, unit, toks, ALL_ALLIES)) if (a !== unit) inspire(battle, a, val, unit);
            if (n % 2 === 0) {
              const dmg = unit.s.atk * num(bb.atk_scale);
              if (dmg > 0) for (const src of [unit, ...toks]) for (const e of enemiesIn(battle, src)) {
                battle.dealDamage(unit, e, { amount: dmg, type: 'true', isSkill: true, tags: ['skill', 'tide'] });
              }
              const loss = unit.s.maxHp * num(bb.hp_ratio);
              if (loss > 0) { if (unit.hp - loss >= 1) battle.loseHp(unit, loss, { source: unit, silent: true }); else unit.hp = Math.min(unit.hp, 1); }
            }
            return;
          }
          if (on && sid === 'skchr_skadi2_2') {
            const va = unit.s.atk * num(bb.atk), vd = unit.s.def * num(bb.def);
            for (const a of covered(battle, unit, toks, ALL_ALLIES)) if (a !== unit) { inspire(battle, a, va, unit); inspire(battle, a, vd, unit, 'def'); }
          }
          // the trait over her range ∪ the 海嗣' ranges, refreshed every pulse (it lapses 0.75 s after the last one)
          const v = unit.s.atk * (on ? skillRatio : num(unit.profile?.auraRatio, auraRatio));
          for (const a of allies) bardRegen(battle, unit, a, v, 0.75);
        }, { owner: unit });
      },
    },
    install(battle, unit) {
      // S1: "攻击范围内我方所有单位受到伤害的50%直接转移给浊心斯卡蒂承担（同类效果取最高）" — the ally takes (1 − share),
      // she takes the transferred part as true damage from the same attacker
      if (sid === 'skchr_skadi2_1') {
        const share = clamp(num(bb.damage_resistance), 0, 1);
        const TAG = `skadi2:transfer:${unit.id}`;
        battle.on('hit', (ctx) => {
          const t = ctx.target, d = ctx.dmg;
          if (!(share > 0) || !t || t === unit || t.side !== 'ally' || t.kind === 'device' || !live(unit) || !unit.skill?.active) return;
          // damage another sharing effect already redirected (坚守 bond:stead:share) is not redirected again: the two
          // would bounce it between Skadi and the 坚守 members until the hook depth guard (docs/SIM.md §5 re-entrancy
          // rule). The client does not chain them either: both splits (DamageSplit for her S1, AutoChessDamageSplit
          // for 坚守) send the moved part with SharedFlag 7 SKIP_MODIFIER_EVENT, so no ON_TAKE_DAMAGE graph sees it again
          if (d.type === 'element' || d.type === 'elemental' || d.skadiShare || d.steadShare || d.tags?.includes('transfer') || d.tags?.includes('bond:stead:share') || !inCover(battle, unit, t)) return;
          d.skadiShare = { share, tag: TAG }; // 同类效果取最高: one transfer per damage instance
          d.mul *= 1 - share;
        }, { owner: unit, priority: -20 });
        battle.on('damaged', (ctx) => {
          const x = ctx.dmg?.skadiShare;
          if (!x || x.tag !== TAG || !(ctx.amount > 0) || !live(unit)) return;
          battle.hitFx(ctx.target, 'skadi2_s_1[protect]', unit); // its ON_TAKE_DAMAGE effects on the ally and on her
          battle.dealDamage(ctx.source, unit, { amount: ctx.amount * x.share / Math.max(1e-6, 1 - x.share), type: 'true', canDodge: false, tags: ['transfer'] });
        }, { owner: unit });
      }
      // module 新生代: "自身技能期间，攻击范围内的友军获得30点物理与法术伤害减免" (flat reduction per hit)
      const flat = -num(mod.damage_resistance);
      if (flat > 0) {
        battle.on('hit', (ctx) => {
          const t = ctx.target, d = ctx.dmg;
          // (its damage_reduce aura has no ignoreAllyTargetFree: not on a 孤立 ally)
          if (!t || t.side !== 'ally' || t.kind === 'device' || !live(unit) || !unit.skill?.active || !battle.allySelectable(t, unit) || !inCover(battle, unit, t)) return;
          if (d.type === 'phys') d.defIgnoreFlat -= flat; // +flat effective DEF ⇒ −flat damage (above the 5 % floor; × (1 − %) under a % 穿透, damage.js mitigate)
          else if (d.type === 'arts') d.amount = Math.max(0, d.amount - flat / Math.max(0.05, 1 - (t.s.res ?? 0) / 100));
        }, { owner: unit, priority: -10 });
      }
    },
    talents: [
      { install(battle, unit) { // 远古血亲: the seaborn is an inert range extension with a limited life
        battle.on('deploy', ({ unit: t }) => {
          if (!isTok(t, tokId, unit)) return;
          if (t.profile) t.profile.noAttack = true;
          const dur = num(t.def?.talents?.[0]?.bb?.duration, parseN(tdesc(def, 0), /持续(\d+(?:\.\d+)?)秒/, 25));
          const seq = t.deploySeq, r = t.tileR, c = t.tileC;
          startCountdown(battle, t, dur); // a countdown summon: 无敌, 禁疗, its bar = the life left (content/tokens.js)
          battle.after(dur, () => {
            if (!t.alive || t.deploySeq !== seq) return;
            battle.retreat(t, { reason: 'expired', permanent: true });
            const wait = num(t.base.respawnTime, 30), cost = num(t.base.cost, 0);
            let tries = 0;
            const again = () => {
              if (battle.finished || tries++ > 300) return;
              const ps = battle.getPlayer(unit.ownerId);
              if (!live(unit) || !ps || ps.dp + 1e-9 < cost || battle.unitAt(r, c)) { battle.after(1, again, { owner: unit }); return; }
              battle.addDp(unit.ownerId, -cost);
              if (!battle.spawnToken(unit, tokId, r, c)) { battle.addDp(unit.ownerId, cost); battle.after(1, again, { owner: unit }); }
            };
            battle.after(wait, again, { owner: unit });
          }, { owner: t });
        }, { owner: unit });
      } },
      { install(battle, unit) { // 捕食习性 (module 新生代: ATK 9 / 20 %, DEF +8 %, +3 SP per op deployed in range) + module (≥2 other ops in range: ATK +8 %)
        const modAtk = t1['skadi2_e_003_t_2[atk][1].atk'] != null;
        const a1 = num(t1['skadi2_e_003_t_2[atk][1].atk'], bv(t1, 'skadi2_t_2[atk][1].atk', 0));
        const a2 = num(t1['skadi2_e_003_t_2[atk][2].atk'], bv(t1, 'skadi2_t_2[atk][2].atk', a1));
        const d1 = num(t1['skadi2_e_003_t_2[def].def']), sp = num(t1.sp);
        const mCnt = num(mod.cnt, Infinity), mAtk = num(mod.atk);
        // module 蜕化的残迹 (BAR-X): "≥ cnt operators" counts skadi2_e_002_tr[count] (her mark aura over her range) plus
        // skadi2_e_002_tr[token_count] (each seaborn's token_mark aura, its own buff per seaborn: independentCharacterSource).
        // A token_mark adds one at its start only if the operator has no mark of hers then, and takes one off whenever it
        // ends (FinishBuffsById, decCnt 1) — checked against the official client (buff templates, [uc]equips.ab). Both mark
        // auras: professionMask 639 (operators), no ignoreAllyTargetFree. Each aura updates its targets every tick in its owner's
        // own tick (AuraAbility.OnTick → its enter / exit handler), and the owners tick by instanceUid (deploySeq here: battle/
        // lifecycle.js _tickUnits) — checked against the official client: a seaborn deployed before her (she was redeployed)
        // checks an operator new to both ranges against her marks of the step before, so it counts it too
        /** @type {Map<string, true>} */
        const tokMarks = new Map();
        let tokCount = 0, seq = -1;
        /** her marks as the last pulse left them (what a seaborn ticking before her sees) @type {Set<Unit>} */
        let prevMarked = new Set();
        aura(battle, unit, 0.5, () => {
          const toks = seaborns(battle, unit);
          const ops = covered(battle, unit, toks, ALL_ALLIES).filter((a) => a !== unit && a.kind === 'op');
          const val = ops.some((a) => isAbyssal(a)) ? a2 : ops.length ? a1 : 0;
          if (seq !== unit.deploySeq) { seq = unit.deploySeq; tokMarks.clear(); tokCount = 0; prevMarked = new Set(); } // her buffs went with her
          const marked = new Set(battle.alliesInGrid(unit).filter((a) => a !== unit && a.kind === 'op'));
          const seen = new Set();
          for (const t of toks) {
            const hers = t.deploySeq < unit.deploySeq ? prevMarked : marked;   // who ticks first
            for (const a of battle.alliesInGrid(t)) {
              if (a.kind !== 'op') continue;
              const k = `${t.id}:${a.id}`;
              seen.add(k);
              if (tokMarks.has(k)) continue;
              tokMarks.set(k, true);
              if (!hers.has(a)) tokCount++;
            }
          }
          prevMarked = marked;
          for (const k of [...tokMarks.keys()]) if (!seen.has(k)) { tokMarks.delete(k); tokCount = Math.max(0, tokCount - 1); }
          const total = val + (marked.size + tokCount >= mCnt ? mAtk : 0);
          const dPct = ops.length ? d1 : 0;
          if (total > 0 || dPct > 0) battle.addBuff(unit, { key: 'skadi2:predator', mods: { atkPct: total, defPct: dPct }, duration: 0.75, refresh: 'replace' });
          // the eye over her (overrideEffectKey skadi2_buff_01_eye): skadi2_t_2 gives it to its [atk][2] only (an abyssal operator
          // covered), the module's skadi2_e_003_t_2 to both of its [atk] buffs — a buff without mods, for the client's effect
          // (render/fxstatus.js KEY_FX)
          const eye = ops.length > 0 && (modAtk || ops.some((a) => isAbyssal(a)));
          if (eye) battle.addBuff(unit, { key: 'skadi2:eye', duration: 0.75, refresh: 'replace', visible: true });
        });
        // "我方干员部署于自身或海嗣范围内后，自身立刻获得3点技力"
        if (sp > 0) battle.on('deploy', ({ unit: u }) => {
          if (!u || u === unit || u.kind !== 'op' || u.side !== 'ally' || !live(unit) || !unit.skill) return;
          if (inCover(battle, unit, u)) unit.skill.gainSp(sp, 'talent');
        }, { owner: unit });
      } },
    ],
  };
}

/** @type {KitFns} */
export default {
  char_1012_skadi2: skadi2,
};
