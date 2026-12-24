// server/sim/content/kits/ops/op-ebnhlz.js — 黑键 (char_4046_ebnhlz) 自选 operator kit: 6★ 秘术师 (术师), an owned-6★ pick
// of the tier-5 and tier-6 自选 slots; every skill, both talents, the trait, the three modules (MSC-X 源石骰子收纳盒, MSC-Y
// “乐理阐释者”, MSC-Δ 朽坏传承) at every form, and the kit of his S2 summon 旧日残影 (token_10024_ebnhlz_rcube). Kit contract
// and the 自选 rules: ../README.md ("How to add an operator (自选)").
//
// Forms (data/backups.json units.char_4046_ebnhlz): normal = E2 Lv1, skills at rank 4, no module; elite = E2 Lv60, rank 7,
// the picked module at stage 1 (tier 5) or 3 (tier 6) — the owner's decision of 2026-10-05. Full potential (the owner's
// decision of 2026-10-07). Sources: character_table / skill_table / battle_equip_table / token_table (zh_CN, as built into backups.json),
// PRTS 黑键 / 旧日残影 (备注) and 分支特性信息 §秘术师, and the client's battle data (charpack char_4046_ebnhlz: the
// ExChargeAttack abilities, the talent config; skills sktok_ebnhlz_token / skchr_ebnhlz_1–3; buff templates ebnhlz_t_2,
// ebnhlz_e_003_*, ebnhlz_e_004_*).
// - Trait (秘术师) "攻击造成法术伤害，在找不到攻击目标时可以将攻击能量储存起来之后一齐发射（最多3个）" (bb times; MSC-X 4):
//   ranged arts bolts, hits air units (分支特性信息 "可对空"), blocks 1, ground enemies target him. The store (分支特性信息:
//   "能量储存与攻击占用相同的攻击间隔：…若无有效目标且能量储存数未满，则改为储存一份攻击能量（属于攻击行为）"): when his attack is
//   ready and he has no valid target he stores one energy and his attack interval starts again — the shared 秘术师
//   profile (professions.js installMystic) with this kit's `storeEnergy` (his elite energy, S3), as 维伊's. His next attack
//   releases them at its target ("一齐发射"), each hitting for ATK × the attack's scale × the energy scale (talent 1) as
//   an arts 普通伤害 attack hit ("由储存能量形成的弹道造成攻击力100%的法术普通伤害"); they land with the main bolt (one
//   volley to one target: the engine's 秘术师 release, professions.js installMystic, as 维伊's), the later ones only on a
//   target still alive. A redeployment holds no energy: each deployment is a new unit in the official client
//   (docs/rules/diy.md 「선발 추가 벨로네·비이·지마 더 레이징 타이드·Mon3tr」, 维伊's store).
// - T1 强弱法 "储存的攻击能量造成的伤害提升至135%，可额外储存1份只用于攻击精英或领袖敌人的攻击能量" (bb atk_scale, times_2; MSC-X
//   stage 3: 1.43): every stored energy ×atk_scale; one more energy (the client's ExChargeAttack `_exProjectileKey`,
//   targetValidator enemyLevelMask 6 = ELITE | BOSS) stored once the trait's are full (备注 "通常情况下此“额外攻击能量”将在
//   特性能量全部储存完毕后再尝试储存") and released only by an attack on an elite or leader enemy (kept otherwise).
// - T2 倚音 "若攻击目标周围没有其他敌人，攻击对其额外造成相当于攻击力15%的法术伤害" (full potential: 17 %; bb atk_scale, cnt 0, range_radius 1.1): per
//   projectile — the main bolt and every energy (备注 "主攻击与每个攻击能量分别独立触发") — with at most `cnt` other selectable
//   enemies within range_radius of the target (中点判定; 备注 "可以攻击的装置类不影响判定"), ATK × atk_scale arts on it.
//   MSC-Y stage 3 (atk_scale 0.22, atk_scale_2 0.36): otherwise ATK × atk_scale_2 arts splash on each of those others (备注
//   "额外伤害的影响对象不包括主目标"; ebnhlz_e_003_t_2 AOEDamage SPLASH, every motion). MSC-Δ stage 3 (atk_scale 0.32,
//   element_atk_scale 0.3): and, on a target in its 凋亡 burst (its `apoptosisBurst` lock — ebnhlz_e_004[t_2_ele]
//   IsTargetInEPBreakRecovery DARK), ATK × element_atk_scale 元素伤害 after the arts (备注 "先造成法术伤害，后造成元素伤害").
// - MSC-X 源石骰子收纳盒: trait times 4 (above), attributes in the stats (ATK, ASPD). MSC-Y “乐理阐释者” "拥有已储存的攻击
//   能量时，攻击速度+30" (hidden module talent attack_speed): while any energy is stored (ebnhlz_e_003_trait: charge or ex
//   charge > 0). MSC-Δ 朽坏传承 "造成法术伤害时附带相当于8%伤害的凋亡损伤" (hidden ep_damage_ratio): every arts damage he deals
//   that removes HP attaches ep_damage_ratio × that damage of 凋亡损伤 (ebnhlz_e_004_tr ON_AFTER_OUTPUT_DAMAGE; the SIM.md
//   §7.2 convention "伤害N%的…损伤" = × the HP damage dealt); his 旧日残影 too (PRTS "旧日残影造成的伤害也可以附加相应的凋亡损伤",
//   ebnhlz_e_004_tr[token]).
// - S1 渐快急板 (MANUAL, 5 s, data DEFAULT — its 4-1 does not contain his 3-14): range 4-1, attack interval ×base_attack_time
//   (PRTS "大幅度缩短(*0.2)": batMod's ratio reading), every attack attack@atk_scale × ATK; the energies released meanwhile
//   use that scale too (备注 "该技能的“每次攻击的攻击倍率”会实时应用在特性积攒的“攻击能量”抛射物上") × the energy scale.
//   `attack@cnt` (1) has no text [unused].
// - S2 荒芜回响 (AUTO, instant): cast at full SP as soon as one placeable tile of his attack range is free — no enemy needed
//   (PRTS 备注 "攻击范围内不存在可部署位时，技能不会被触发"; the skill prefab's `_trigger._minTileNum` 1 — O20's report; 0.2.0 WE2:
//   until then the data's DEFAULT waited for an enemy in his range; `trigger: 'NEVER'` + this kit's cast, the pattern of
//   伺夜's conditional casts): spends every
//   stored energy (elite ones first: 备注 "可以消耗并优先消耗第一天赋储存的额外能量") and places energies + 1 旧日残影 on free
//   placeable tiles of his attack range (部署位置 全部位), in the official order (remnantTiles: the skill prefab's
//   TileSelector, the order the 备注 describes): tiles holding a selectable ground enemy, by the best
//   of them in the hatred order (HATRED_DES, the engine's default operator order); then, enemy by enemy of his range in
//   that order, the free tile nearest each; then the rest at random (battle.rng); fewer free tiles than energies + 1 ⇒ fewer
//   energies spent; no free tile ⇒ no cast (备注 "攻击范围内不存在可部署位时，技能不会被触发"). After the cast: the tiles all
//   taken before his attack starts, the cast is dropped with its SP (the prefab's `_cancelIfSearchTargetFailed`); taken
//   during the swing, the ability ends at its strike and the SP comes back (`_recoverSpIfTargetDead`).
// - 旧日残影 (its kit below): no normal attack; 闪回 — once a selectable ground enemy (备注 "不对空") is within 1.35 of it (not in
//   its born state, 1 s: the token skill is a CastSkill with its Skill state, `_canSwitchDuringBorn` off), after
//   0.93 s (备注 "技能伤害与“拖拽”在激活0.93s后生效"; sktok_ebnhlz_token _preDelay) every selectable ground enemy within 1.35
//   then (picked as it lands: the token attack's `_selectTargetTiming` BEFORE_SPELL_START) takes 黑键's ATK × atk_scale arts from the remnant (备注 "伤害来源为召唤物自身，
//   伤害计算使用持有者的攻击力") and a 中力 (force 1) inward push towards it (备注 "此处的“拖拽”实际为反方向的推开"; template
//   mint_s_2[pull], Battle.push inward), then it withdraws (suicide). It leaves after the token talent's 30 s or when 黑键
//   leaves the field (备注; die_to_kill_token). No enemy selects it (the token prefab's `_category` 2 TRAP_OR_ITEM; selectors take `_targetCategory` 1 DEFAULT); no per-owner
//   deploy limit applies (several stand at once).
// - S3 寂静之声 (MANUAL, 30 s, data DEFAULT): ASPD +attack_speed, ATK +atk, attacks only elite or leader enemies (S3 mode
//   Trigger enemyLevelMask 6; with none in range he stores energy), every energy × talent_scale_multiplier (备注 "天赋伤害
//   加成与第一天赋数值直接做乘法计算"; the config trait_s3.atk_scale = atk_scale × talent_scale_multiplier). 备注 "技能开始时
//   将所有攻击能量转换为精英攻击能量，技能期间只生成精英攻击能量；技能结束时精英攻击能量会保留最多1份，溢出部分转换为普通的攻击能量":
//   at its start every energy becomes elite (cap times + times_2: the config trait_s3.times / trait_s3.times_2), it stores
//   only elite ones, and at its end at most times_2 stay elite, the rest normal (up to times). "可主动关闭" is a manual
//   operation (no automatic stop).

import { num, talentBb, moduleBb, traitBb, skillRec, batMod, up, toggleBuff, betterEnemyTiles, summonTiles, namedRec } from '../shared/tier1.js';
import { canTargetEnemy } from '../../../targeting.js';
import { hasHp } from '../../../damage.js';
import { COLS } from '../../../constants.js';
/** @import { KitFns, KitChess, KitSpec } from '../shared/tier1.js' */
/** @import { Battle } from '../../../Battle.js' */
/** @import { Unit } from '../../../units.js' */

const S1 = 'skchr_ebnhlz_1';
const S2 = 'skchr_ebnhlz_2';
const S3 = 'skchr_ebnhlz_3';
/**
 * The stored energies' projectiles by the mode he attacks in — [the normal ones', the elite ones'] (the mode's ExChargeAttack
 * `_projectileKey` / `_exProjectileKey`; S3 fires no normal one): their records in data `shot.named` (namedRec).
 * @type {Readonly<Record<'base' | 's1' | 's3', readonly [string | null, string]>>}
 */
const VOLLEY_KEYS = Object.freeze({
  base: ['projectile_chr_ebnhlz_charge', 'projectile_chr_ebnhlz_elite'],
  s1: ['projectile_chr_ebnhlz_s1_charge', 'projectile_chr_ebnhlz_s1_elite'],
  s3: [null, 'projectile_chr_ebnhlz_s3_elite_charge'],
});
/** 旧日残影, his S2 summon. */
export const REMNANT = 'token_10024_ebnhlz_rcube';
/** 闪回: activation radius = effect radius (PRTS 旧日残影 备注 "激活范围与技能生效的半径为1.35"). */
const REMNANT_RADIUS = 1.35;
/** The remnant's life when its talent carries none (PRTS "部署30秒后…自身自动撤退"). */
const REMNANT_LIFE = 30;
/** 倚音's radius when the talent carries none (PRTS 备注 "判定范围半径1.1"). */
const T2_RADIUS = 1.1;
const GROUND = Object.freeze({ canHitFly: false, groundOnly: true });

/** @param {KitChess} chess @param {string} id */
const bbOf = (chess, id) => skillRec(chess, id)?.bb ?? {};
/** @param {Unit} unit @param {string} id */
const skillOn = (unit, id) => !!(unit.skill && unit.skill.active && unit.skill.id === id);
/** An elite or leader enemy (the ELITE | BOSS level mask of the client's validators; targeting.js priority 'elite'). @param {Unit | null | undefined} e */
export const eliteOrLeader = (e) => !!e && (!!e.isBoss || e.def?.rank === 'ELITE' || e.def?.rank === 'BOSS');
/** His stored energies (per deployment): `n` normal, `e` elite, `q` the volleys in flight per target id. @param {Unit} unit */
const stateOf = (unit) => unit.trait.ebn ?? (unit.trait.ebn = { n: 0, e: 0, q: new Map() });

/**
 * His held energies changed other than by a store — released, spent by S2, turned elite at S3's start or back at its end:
 * fx 'mysticHeld' { n: the trait's energies, e: the elite ones } (render/fxgame.js chargeSync: the charge effects of the
 * ExChargeAttack emitters, the normal one by n and the ex one by e).
 * @param {Battle} battle @param {Unit} unit
 */
function held(battle, unit) {
  const v = stateOf(unit);
  battle.fx('mysticHeld', { x: unit.x, y: unit.y, id: unit.id, n: v.n, e: v.e });
}

/** A tile 荒芜回响 may place a 旧日残影 on: inside the field, deployable (全部位) and free (Battle.isReservedTile). @param {Battle} battle @param {number} r @param {number} c @param {Unit} src */
const remnantTileOk = (battle, r, c, src) => battle.grid.inRect(r, c) && battle.grid.canStand(r, c, { ranged: true }) && !battle.isReservedTile(r, c, null, src);

/** Whether `unit`'s attack range holds one tile 荒芜回响 may use (its cast condition; no rng, unlike remnantTiles). @param {Battle} battle @param {Unit} unit */
function hasRemnantTile(battle, unit) {
  for (const k of unit.rangeKeys || []) if (remnantTileOk(battle, Math.floor(k / COLS), k % COLS, unit)) return true;
  return false;
}

/** The tiles 荒芜回响 places its `need` 旧日残影 on: the free deployable tiles of his range in the official order (tier1 betterEnemyTiles). @param {Battle} battle @param {Unit} unit @param {number} need */
function remnantTiles(battle, unit, need) {
  return betterEnemyTiles(battle, unit, summonTiles(battle, unit, { ranged: true }), need, GROUND);
}

/**
 * 旧日残影's kit: no normal attack; 闪回 once (a selectable ground enemy within REMNANT_RADIUS, past its born state ⇒ its cast record's strike time later the
 * blast and the inward push, then it withdraws); its life; it leaves with 黑键 (content/tokens.js installOwnerExit).
 * @param {Unit} owner @returns {KitSpec}
 */
function remnantKit(owner) {
  return {
    skill: null,
    trait: { noAttack: true },
    install(battle, t) {
      const bb = t.def?.skill?.bb ?? {};
      const scale = num(bb.atk_scale, 1), force = num(bb.force, 1);
      const life = num((t.def?.talents ?? []).find((/** @type {{ bb?: { duration?: unknown } | null } | null} */ x) => x && x.bb && x.bb.duration != null)?.bb.duration, REMNANT_LIFE);
      battle.on('deploy', (ctx) => {
        if (ctx.unit !== t) return;
        const seq = t.deploySeq;
        t.mem.flashback = false;
        if (life > 0) battle.after(life, () => { if (t.alive && t.deploySeq === seq) battle.retreat(t, { reason: 'expired', permanent: true, dying: true }); }, { owner: t });
      }, { owner: t });
      battle.on('tick', () => {
        const sk = t.skill;
        // its CastSkill is not cast in the born state (the skill record's `cast.bornWait`: the prefab's
        // `_canSwitchDuringBorn` off — data attackAnim `born`)
        if (!t.alive || t.mem.flashback || !sk || sk.bornHeld) return;
        if (!battle.foesInRadius(t.x, t.y, REMNANT_RADIUS, true).some((e) => !e.isFlying && canTargetEnemy(t, e, GROUND))) return;
        t.mem.flashback = true;
        const seq = t.deploySeq;
        // the skill ability strikes its `_preDelay` after the cast (the record's `cast`: `_timeMode` 2, no clip — skills.js castTiming)
        const delay = sk.castTiming().strike;
        battle.fx('aoe', { x: t.x, y: t.y, radius: REMNANT_RADIUS, id: t.id, src: owner.id, dmgType: 'arts', skill: 'ebnhlz:flashback', t: delay });
        battle.after(delay, () => {
          if (!t.alive || t.deploySeq !== seq) return;
          // 闪回's strike: sktok_ebnhlz_token's ON (after its _preDelay; public/js/audio.js)
          battle.fx('kitHit', { x: t.x, y: t.y, id: t.id, k: 'ebnhlz:flash' });
          const atk = owner && owner.s ? owner.s.atk : t.s.atk;
          for (const e of battle.foesInRadius(t.x, t.y, REMNANT_RADIUS, true)) {
            if (e.isFlying || !canTargetEnemy(t, e, GROUND)) continue;
            battle.dealDamage(t, e, { amount: atk * scale, type: 'arts', isSkill: true, tags: ['summon', 'ebnhlz:flashback'] });
            if (e.alive && battle.push(e, force, { from: t, inward: true })) battle.fx('pull', { x: e.x, y: e.y, id: e.id, src: t.id });
          }
          battle.retreat(t, { reason: 'expired', permanent: true, dying: true });
        }, { owner: t });
      }, { owner: t });
    },
  };
}

/** @type {KitFns} */
export default {
  char_4046_ebnhlz: (bb, chess) => {
    const tb = traitBb(chess);
    const t0 = talentBb(chess, 0);
    const t1 = talentBb(chess, 1);
    const hidden = moduleBb(chess);   // MSC-Y attack_speed, MSC-Δ ep_damage_ratio
    const b1 = bbOf(chess, S1), b3 = bbOf(chess, S3);
    const s1 = skillRec(chess, S1);
    const N = Math.max(1, Math.floor(num(tb.times, 3)));
    const E = Math.max(0, Math.floor(num(t0.times_2, 0)));
    const energyScale = num(t0.atk_scale, 1);
    const s3Mult = num(b3.talent_scale_multiplier, 1);
    const s1Scale = num(b1['attack@atk_scale'], 1);
    const t2 = {
      scale: num(t1.atk_scale), cnt: Math.max(0, Math.floor(num(t1.cnt, 0))), radius: num(t1.range_radius, T2_RADIUS),
      splash: num(t1.atk_scale_2), elem: num(t1.element_atk_scale),
    };
    const epRatio = num(hidden.ep_damage_ratio);

    /** 倚音 on the target of one projectile (the main bolt or one energy). @param {Battle} battle @param {Unit} unit @param {Unit | null | undefined} t @param {number} attackId */
    function yiyin(battle, unit, t, attackId) {
      if (!t || !t.alive) return;
      const others = battle.foesInRadius(t.x, t.y, t2.radius, true).filter((e) => e !== t);
      const atk = unit.s.atk;
      if (others.length <= t2.cnt) {
        if (t2.scale > 0) {
          battle.fx('kitHit', { x: t.x, y: t.y, id: unit.id, tgt: t.id, k: 'ebnhlz:yiyin' });   // ebnhlz_beidong_hit on the target
          battle.dealDamage(unit, t, { amount: atk * t2.scale, type: 'arts', attackId, tags: ['talent', 'ebnhlz:yiyin'] });
        }
      } else if (t2.splash > 0) {
        battle.fx('kitHit', { x: t.x, y: t.y, id: unit.id, tgt: t.id, k: 'ebnhlz:yiyinAoe' });   // ebnhlz_mozu_hit on the target (module's AOEDamage)
        for (const e of others) battle.dealDamage(unit, e, { amount: atk * t2.splash, type: 'arts', isSplash: true, attackId, tags: ['talent', 'ebnhlz:yiyin'] });
      }
      if (t2.elem > 0 && t.alive && t.findBuff('apoptosisBurst')) {
        battle.dealDamage(unit, t, { amount: atk * t2.elem, type: 'elemental', element: 'apoptosis', attackId, tags: ['talent', 'ebnhlz:yiyin'] });
      }
    }

    /** The main bolt of an attack landed on `victim`: its 倚音, then every energy of its volley (and theirs). @param {Battle} battle @param {Unit} unit @param {Unit} victim @param {{ kind?: unknown, attackId: number, isSkill?: unknown, [key: string]: unknown }} hc */
    function land(battle, unit, victim, hc) {
      const v = stateOf(unit);
      const list = v.q.get(victim.id);
      const rec = list ? list.shift() : null;
      if (list && !list.length) v.q.delete(victim.id);
      yiyin(battle, unit, victim, hc.attackId);
      if (!rec) return;
      const per = (rec.s1 ? s1Scale : 1) * energyScale * (rec.s3 ? s3Mult : 1);
      for (let i = 0; i < rec.n + rec.e && victim.alive; i++) {
        battle.dealDamage(unit, victim, { amount: unit.s.atk * per * unit.s.atkScaleMul, type: 'arts', isAttack: true, isSkill: !!hc.isSkill, attackId: hc.attackId, tags: ['ebnhlz:energy'] });
        yiyin(battle, unit, victim, hc.attackId);
      }
    }

    return {
      trait: {
        // his passive ebnhlz_c (CommonAbilities/Passive, audioSignal buff_ebnhlz[audio]) starts on him as he enters the field
        deployK: 'ebnhlz:born',
        hitsFn: () => 1,   // the engine's main hit only: the stored energies are this kit's (land)
        /** @param {Battle} battle @param {Unit} unit @param {Unit | null} victim @param {{ kind?: unknown, attackId: number, isSkill?: unknown, [key: string]: unknown }} hc */
        onEachHit(battle, unit, victim, hc) { if (hc.kind === 'main' && victim && victim.side === 'enemy') land(battle, unit, victim, hc); },
        // the store (the shared profile calls it at his attack check with no valid target — professions.js installMystic:
        // an attack action, the interval restarts): the trait's energies first, then the elite one; during S3 elite ones
        // only (false = a full store: he idles). Each store is his ExChargeAttack ability's charge, as the shared profile's
        // (fx 'mysticStore': its clip, its charge effects, its ON_ABILITY_ON.Charge.… sound); `n` the energies stored now,
        // `e` the elite ones among them, `elite` this one an elite energy (the ex emitter); `k` the Charge ON of the running mode's ExChargeAttack (S1 / S3 their own, else Default)
        storeEnergy(battle, unit) {
          const v = stateOf(unit);
          let elite = true;
          if (skillOn(unit, S3)) { if (v.n + v.e >= N + E) return false; v.e++; }
          else if (v.n < N) { v.n++; elite = false; }
          else if (v.e < E) v.e++;
          else return false;
          battle.fx('mysticStore', { x: unit.x, y: unit.y, id: unit.id, signal: 'store', n: v.n + v.e, e: v.e, k: skillOn(unit, S1) ? 'ebnhlz:charge1' : skillOn(unit, S3) ? 'ebnhlz:charge3' : 'ebnhlz:charge', ...(elite ? { elite: 1 } : null) });
          return true;
        },
        install(battle, unit) {
          battle.on('deploy', (ctx) => { if (ctx.unit === unit && !ctx.move) unit.trait.ebn = null; }, { owner: unit });
          battle.on('death', (ctx) => { if (ctx.unit && ctx.unit.side === 'enemy') stateOf(unit).q.delete(ctx.unit.id); }, { owner: unit });
        },
      },
      skills: {
        [S1]: {
          kind: 'duration',
          mods: { batPct: batMod(b1.base_attack_time, chess, s1?.desc ?? '') },
          targeting: { rangeGrid: s1?.rangeGrid ?? null },
          attack: { atkScale: s1Scale },
        },
        [S2]: {
          kind: 'instant',
          trigger: 'NEVER',   // the kit's cast (install): full SP and one free placeable tile in his range
          onStart({ battle, unit, skill }) {
            const v = stateOf(unit);
            const tiles = remnantTiles(battle, unit, v.n + v.e + 1);
            // (its ability selects its tiles at the strike, `_selectTargetTiming` 1: none left, it ends there and the charge is back — skills.js strikeNoTarget)
            if (!tiles.length) { skill.strikeNoTarget(); return; }
            const count = tiles.length;
            let spend = count - 1;
            const fromE = Math.min(v.e, spend);
            v.e -= fromE; spend -= fromE;
            v.n -= Math.min(v.n, spend);
            if (count > 1) held(battle, unit);   // the spent energies' charge effects end (ConsumeChargeTimes)
            for (const [r, c] of tiles.slice(0, count)) {
              const t = battle.spawnToken(unit, REMNANT, r, c, { kit: remnantKit(unit), untargetable: true });
              if (t) battle.fx('summon', { x: t.x, y: t.y, id: t.id, token: REMNANT });
            }
          },
        },
        [S3]: {
          kind: 'duration',
          mods: { aspd: num(b3.attack_speed), atkPct: num(b3.atk) },
          attack: { skipEnemy: (/** @type {Unit} */ e) => !eliteOrLeader(e) },
          onStart({ battle, unit }) {
            const v = stateOf(unit);
            if (!v.n) return;
            v.e += v.n; v.n = 0;
            held(battle, unit);
          },
          onEnd({ battle, unit }) {
            const v = stateOf(unit);
            const keep = Math.min(v.e, E), n = Math.min(N, v.n + v.e - keep);
            if (n === v.n && keep === v.e) return;
            v.n = n; v.e = keep;
            held(battle, unit);
          },
        },
      },
      install(battle, unit) {
        // S2 荒芜回响: cast at full SP with one free placeable tile in his range, no enemy needed (see the header)
        if (unit.skill?.id === S2) {
          battle.on('tick', () => {
            const sk = unit.skill;
            // the cast waits for his attack: his attack search is the skill's own tile trigger meanwhile, and one that finds no
            // tile drops the cast, its SP spent (`ReplacementSkill.TryHookSearchTarget`, `_cancelIfSearchTargetFailed`)
            if (sk?.replacing && !unit.swing && up(unit) && !hasRemnantTile(battle, unit)) { sk.end('withdrawn'); return; }
            if (!sk || !sk.ready || sk.active || !up(unit) || !unit.canAct || unit.s.flags.silence) return;
            if (hasRemnantTile(battle, unit)) sk.activate('SP_FULL');
          }, { owner: unit });
        }
        // MSC-Y: ASPD while any energy is stored
        const aspd = num(hidden.attack_speed);
        if (aspd) toggleBuff(battle, unit, 'trait:ebnhlz:stored', () => { const v = stateOf(unit); return v.n + v.e > 0; }, { aspd });
        // MSC-Δ: every arts damage of his (and of his 旧日残影) that removes HP attaches ep_damage_ratio × it of 凋亡损伤
        if (epRatio > 0) {
          battle.on('damaged', (ctx) => {
            const s = ctx.source, t = ctx.target;
            if (!s || ctx.type !== 'arts' || !(ctx.amount > 0) || !t || t.side !== 'enemy' || !hasHp(t)) return;
            if (s !== unit && !(s.kind === 'token' && s.defId === REMNANT && s.ownerUnit === unit)) return;
            battle.dealDamage(s, t, { type: 'element', element: 'apoptosis', amount: ctx.amount * epRatio, tags: ['module', 'ebnhlz:decay'] });
          }, { owner: unit });
        }
        // the energies leave with the attack: the normal ones always, the elite ones only at an elite / leader target
        battle.on('attack', (ctx) => {
          if (ctx.attacker !== unit || !ctx.targets.length) return;
          const v = stateOf(unit);
          ctx.targets.forEach((tg, i) => {
            if (!tg || tg.side !== 'enemy') return;
            const rec = { n: 0, e: 0, s1: skillOn(unit, S1), s3: skillOn(unit, S3) };
            if (i === 0) {
              rec.n = v.n; v.n = 0;
              if (eliteOrLeader(tg)) { rec.e = v.e; v.e = 0; }
              if (rec.n + rec.e > 0) {
                // the energies' projectiles (render/fx/kitofficial.js ebnhlzVolley), each set at its record's speed (`speed` the
                // normal ones', `espeed` the elite ones' — VOLLEY_KEYS), and what stays held (the elite ones at another target)
                const [nk, ek] = VOLLEY_KEYS[rec.s3 ? 's3' : rec.s1 ? 's1' : 'base'];
                battle.fx('ebnhlzVolley', { x: unit.x, y: unit.y, id: unit.id, target: tg.id, n: rec.n, e: rec.e, ...(rec.s3 ? { s3: 1 } : rec.s1 ? { s1: 1 } : null),
                  ...(nk && rec.n ? { speed: namedRec(unit, nk).speed } : null), ...(rec.e ? { espeed: namedRec(unit, ek).speed } : null) });
                held(battle, unit);
              }
            }
            const list = v.q.get(tg.id) ?? [];
            list.push(rec);
            v.q.set(tg.id, list);
          });
        }, { owner: unit });
      },
    };
  },
};
