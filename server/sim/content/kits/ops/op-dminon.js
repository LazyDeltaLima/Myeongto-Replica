// server/sim/content/kits/ops/op-dminon.js — 国度 (char_4246_dminon) 自选 operator kit: 6★ 伏击客 (特种), an owned-6★ pick
// of the tier-5 and tier-6 自选 slots; every skill, both talents, the trait and the module AMB-X “空瓶罐们” at every form.
// Kit contract and the 自选 rules: ../README.md ("How to add an operator (自选)"). From upstream's kit (its 2026-11-03
// version), set on this engine's damage calls, dodge flag and hooks (the S3 injury observer: the 'damaged' / 'dodge' hooks).
//
// Forms (data/backups.json units.char_4246_dminon): normal = E2 Lv1, skills at rank 4, no module; elite = E2 Lv60, rank 7,
// AMB-X at stage 1 (tier 5: its stats and trait addition) or 3 (tier 6: also 实质坍缩 −20 / 20 %) — the owner's decision
// of 2026-10-05; the player's potential (此身为界 600 % from 潜能 5, 500 % below: the composed record). Sources:
// character_table / skill_table / battle_equip_table (zh_CN, as built into backups.json) and PRTS 国度
// (https://prts.wiki/w/国度 oldid 447273: the 备注 of both talents and the three skills, the 此身为界 修正 撤退 → 离场).
// - The field “国度”: every 国度 spreads it over the tiles of his current attack range (实质坍缩 "自身攻击范围内弥漫“国度”":
//   y-1, S2's y-3, S3's y-10 and its spread tiles, any 攻击距离 bonus) while he is on the field. PRTS: "所有“国度”在不同
//   国度(干员)之间通用，但可以分别弥漫" — the 国度 is the union of the fields of every 国度 on the field (two players of a
//   pair field) — and "自身弥漫的“国度”于离场后清除（无需解锁第二天赋）" — his part goes the moment he leaves. An enemy is on
//   it by the range rule, as in his attack range (Battle.enemiesInKeys, body.js bodyInRange: its collider overlaps a tile): the
//   ability Kingdom selects with the attack's own AutoLoadBoxRange + AdvancedSelector (ground only), the other 国度's ranges
//   joined as colliders (SharedCharacterRangeBehaviour); S3's spread (AOEDamage's box) and 此身为界 (HitBehaviour) are ranges too.
// - Trait (伏击客) "对攻击范围内所有敌人造成伤害；拥有50%的物理和法术闪避且不容易成为敌人的攻击目标": the stalker profile —
//   every enemy of his range at once, melee, ground only, physical — and 50 % physical / arts dodge (trait bb prob). The
//   taunt level −1 is in his stats (PRTS 伏击客 "嘲讽等级为-1"): the kit trait installs the dodge without the profile's
//   second −1, as op-ascln.js. AMB-X adds "攻击范围内所有敌人移动速度-20%" (hidden talent move_speed): every ground
//   enemy of his current range (the module prefab's `_targetValidator` WALK_ONLY) moves ×(1 + move_speed). Its buff has no
//   `independentCharacterSource`: two 国度 slow once; another 伏击客's X module has a buff of its own and multiplies (PRTS
//   "多个伏击客X模组之间的减速效果可叠加").
// - T1 实质坍缩 (bb attack_speed / atk_scale; AMB-X stage 3: −20 / 20 %): dminon_t_1 triggers every second, the first time at his
//   deployment (no `waitFirstTriggerInterval`), stunned or not, on every ground enemy on the 国度: dminon_t_1[target] deals the
//   damage (dminon_t_1[dmg]), then puts on dminon_t_1[atk_speed], ASPD +attack_speed for 1 s — an enemy that steps off keeps it
//   for the rest of that second, one that steps on gets it with the next pulse; both go as he leaves (derived buffs). One cut
//   whoever gives it (one override group by |attack_speed|: PRTS "攻击速度降低效果不可叠加"). "每秒受到攻击力13%的法术伤害": PRTS
//   "自身每隔1秒对所有处于“国度”内的单位造成法术普通伤害" and "此天赋也会对其他国度(干员)的“国度”内的敌人造成伤害" — each 国度
//   on his own 1 s clock from his deployment deals atk_scale × his ATK as arts damage (普通伤害: attack type NORMAL, dodgeable,
//   not a skill) to every ground enemy on the 国度.
// - T2 此身为界 (bb atk_scale / stun): PRTS 修正 "自身离场时" and 备注 "因任何原因离场均可触发此天赋，但如果是因“被击倒”而离场，
//   则会延迟0.7秒产生伤害" / "依靠弹道存储触发天赋时的攻击力（缓存攻击力）与场上的“国度”状态，因此处于三技能期间离场时此天赋
//   可享受攻击力加成与“国度”扩大增益": every removal of his (the `death` hook: a knock-out — 0.7 s later —, a 撤退 or forced
//   exit — 0.1 s later (LEAVE_DELAY) —, the 突袭 jump, which is a retreat and a redeploy [ASSUMED·CN: a 离场]; the end of
//   a battle is none [ASSUMED·CN]) deals atk_scale × the ATK he had as he left, as arts damage, and stuns `stun` s every
//   ground enemy standing, when it lands, on the 国度 as it was — his field then (S2 / S3 range, spread tiles) and the other
//   国度's —; the stun first, then the damage (dminon_t_2[dead] ON_BUFF_START). "随后所有“国度”消失": his own field is gone at
//   once (PRTS above) and the S1 marks with it; another 国度 keeps spreading his own over his range [ASSUMED·CN]. The cache:
//   the knock-out (`kill` hook) or the running skill's end (its onEnd runs before the buffs are dropped) give the exact
//   state, else the state at the end of the last tick.
// - S1 停步 (MANUAL, data DEFAULT, 20 s; bb attack_speed / sluggish): ASPD +attack_speed; PRTS "“首次踏上”的实现方式为每隔？帧
//   对“国度”上所有不持有自身的【停步标记】的目标施加停顿与【停步标记】Buff" / "自身施加的【停步标记】持续直至自身离场或自身技能
//   结束。不同国度(干员)的【停步标记】互不干扰": every 0.15 s, the first 0.15 s after the start (dminon_s_1), each ground enemy on
//   the 国度 (Kingdom's selector) without his mark gets 停顿 (the catalogue `sluggish`, `sluggish` s) and his mark, which goes when
//   the skill ends or he leaves.
// - S2 受戮 (MANUAL, DEFAULT on its y-3 box — no act2autochess trigger row: rules/sim.md 「스킬 범위 발동」, 20 s): range y-3, ATK +atk; PRTS "“无法闪避”的机制为令影响对象受到的所有
//   物理/法术伤害无法因闪避取消": every 0.15 s, from the start, each ground enemy of his own range (CreateBuffInRange
//   `_useCurrentModeRange`: not another 国度's) gets dminon_s_2[unevadeable] for 0.2 s; no physical / arts damage instance its
//   holder takes, whoever deals it, can be dodged (canDodge off). "第二次及以后使用时额外使攻击速度+30，且持续时间无限": from
//   the second cast of a deployment [ASSUMED·CN: counted per deployment, as 提丰's S2 — PRTS 提丰 "每次部署提丰时，重新计算该技能
//   的使用次数"] ASPD +attack_speed and no end (a toggle the kit ends after `duration` s on the first cast, as op-typhon.js).
// - S3 无人的国度 (MANUAL, DEFAULT on its y-10 box, 36 s; bb atk / attack_speed / attack@aoe_atk_scale / attack@cd):
//   range y-10, ATK +atk, ASPD +attack_speed. "同时攻击“国度”上的所有敌人": the enemies on another 国度's field join each of
//   his attacks (his own field is his range already) — they start none [ASSUMED·CN: "同时"], ground only (the S3 attack's
//   selector, WALK_ONLY). PRTS "技能期间每隔0.15秒向“国度”上的我方单位施加以下Buff（光环效果）：当该单位受到来源于行动类型为
//   地面、不处于消失状态的敌人类单位（不考虑阵营）的伤害时，尝试让施加此效果的国度(干员)向伤害来源扩散国度" and "自身的扩散国度的
//   效果存在0.5秒触发冷却，每次扩散时会对目标所在格及其周围四格(x-5 range)弥漫“国度”，并同步“扩大”自身的攻击范围": every 0.15 s
//   the allies on the 国度 (walking ones and summons too: no mask) get his buff for 0.2 s; every enemy damage
//   instance it observes (ON_TAKE_DAMAGE: any with an enemy source, a counter or reflection of its too; a dodged one too — PRTS 伤判效果 "绝大部分效果
//   （例如反伤、受伤计数等）仍可处理") from a ground (not an air unit: targeting.js evadesGround's 行动方式), visible enemy
//   spreads his field — once per attack@cd s — to the source's tile and its four neighbours, which join his attack range
//   (Battle.setExtraRange), and deals attack@aoe_atk_scale × his ATK physical to every enemy standing on those five tiles
//   (dminon_s_3[spread]'s AOEDamage, range x-5, WALK_ONLY: ground enemies).
//   "技能结束时重置自身的“国度”状态回等同于自身的攻击范围": the
//   spread tiles go at its end (after 此身为界 cached them when he leaves).

import { num, talentBb, moduleBb, traitBb, skillRec, up, onDamagedOrVoid, skillBbOf } from '../shared/tier1.js';
import { aura } from '../shared/tier3.js';
import { absoluteRangeKeys, canTargetEnemy } from '../../../targeting.js';
import { isHpLoss } from '../../../damage.js';
import { bodyInKeys, bodyInRange } from '../../../body.js';
import { autoPriority } from '../../../buffs.js';
import { TICK, COLS } from '../../../constants.js';
import { roundHalfEven } from '../../../detmath.js';
import { attachShot, lifeTurns } from '../../../projectiles.js';
/** @import { KitFns, Bb } from '../shared/tier1.js' */
/** @import { Battle } from '../../../Battle.js' */
/** @import { Unit } from '../../../units.js' */
/** @import { SkillRecord } from '../../../../../shared/loadoutRecord.js' */
/** @import { DamagedEv } from '../../support/index.js' */

const S1 = 'skchr_dminon_1';
const S2 = 'skchr_dminon_2';
const S3 = 'skchr_dminon_3';
/** 此身为界's projectile hits as it stops (AttachToTarget, HitBehaviour `_onlyCheckHitWhenStop`), at the end of its `_lifeTime`:
 * projectile_chr_dminon_dead 0.7 s after a knock-out (PRTS 备注 "如果是因“被击倒”而离场，则会延迟0.7秒产生伤害"),
 * projectile_chr_dminon_withdraw 0.1 s after any other removal (lifeTurns: 22 / 4 steps). */
export const KO_DELAY = 0.7;
const LEAVE_DELAY = 0.1;
/** 实质坍缩's damage period: "自身每隔1秒…造成法术普通伤害" (PRTS 备注; the text's 每秒). */
const COLLAPSE_IV = 1;
/** S3's buff on the allies on the 国度: "每隔0.15秒…施加…（光环效果）" (PRTS 备注). */
const S3_AURA_IV = 0.15;
/** Its lifetime (dminon_s_3[spread]). */
const S3_AURA_DUR = 0.2;
/** S1's search for enemies without his mark (dminon_s_1 `triggerInterval`, `firstTriggerInterval`). */
const S1_IV = 0.15;
/** S2's buff on the enemies of his range: its period and lifetime (dminon_s_2 / dminon_s_2[unevadeable]). */
const S2_IV = 0.15;
const S2_DUR = 0.2;
/** The lifetime of the ASPD cut (dminon_t_1[atk_speed]: 1 s); half a tick more, as our step ends buffs before its timers run and the next pulse of the same frame takes over without a gap. */
const CUT_DUR = 1 + TICK / 2;
/** 此身为界 reads its cache before the 复活 handlers (13 … 10) may redeploy him inside the same `death` hook. */
const DEATH_PRIORITY = 20;
/** S2's cancellation mask goes on before any content's own dodge roll in a `hit` hook. */
const NO_DODGE_PRIORITY = 400;
/** S3's spread: "目标所在格及其周围四格(x-5 range)" (PRTS; offsets — the direction does not matter). */
const X5 = Object.freeze([[0, 0], [1, 0], [-1, 0], [0, 1], [0, -1]]);
const GROUND = Object.freeze({ canHitFly: false });

/** The ASPD cut on an enemy (one override group whoever gives it: the strongest is on) and the tag of his talent damage. */
export const COLLAPSE = 'dminon:collapse';
/** The ASPD cut of `u` on an enemy. @param {Unit} u */
const cutKey = (u) => `${COLLAPSE}#${u.id}`;
export const BOUNDARY_TAG = 'dminon:boundary';
export const SPREAD_TAG = 'dminon:spread';
const S2_ASPD = 'dminon:s2:aspd';
/** S1's 【停步标记】 of `u` on an enemy. @param {Unit} u */
export const haltKey = (u) => `dminon:halt#${u.id}`;
/** S2's dminon_s_2[unevadeable] of `u` on an enemy. @param {Unit} u */
const openKey = (u) => `dminon:s2#${u.id}`;
/** S3's buff of `u` on an ally standing on the 国度. @param {Unit} u */
export const guardKey = (u) => `dminon:s3#${u.id}`;
/** AMB-X's slow: the client's dminon_e_tr (overrideEffectKey buff_slowdown: render/fxstatus.js KEY_FX) … */
const AMBX = 'dminon_e_tr';
/** … and that of `u` on an enemy. @param {Unit} u */
export const ambxKey = (u) => `${AMBX}:${u.id}`;

/** Absolute tile keys → [[x, y]…] (column, row: the render's tile points). @param {readonly number[]} keys */
const cellsOf = (keys) => keys.map((k) => [k % COLS, Math.floor(k / COLS)]);
/** @param {Unit} u @param {string} id */
const skillOn = (u, id) => !!(u.skill && u.skill.active && u.skill.id === id);

// ---- the shared field ------------------------------------------------------------------------------------------------
/** battle → the 国度 of the battle, in setup order. @type {WeakMap<Battle, Array<{ unit: Unit }>>} */
const DOMS = new WeakMap();
/** @param {Battle} battle */
const domsOf = (battle) => DOMS.get(battle) ?? [];

/** @param {Battle} battle @param {Unit} unit */
function register(battle, unit) {
  let list = DOMS.get(battle);
  if (!list) DOMS.set(battle, (list = []));
  if (!list.some((d) => d.unit === unit)) list.push({ unit });
}

/**
 * The tiles of the 国度 now: the range tiles of every 国度 on the field — an array (Battle.enemiesInKeys reads it by index);
 * one 国度's own `rangeKeys` when he is the only one.
 * @param {Battle} battle
 */
function fieldKeys(battle) {
  let one = null, many = null;
  for (const { unit } of domsOf(battle)) {
    if (!up(unit) || !unit.rangeKeys) continue;
    if (!one) { one = unit.rangeKeys; continue; }
    if (!many) many = new Set(one);
    for (const k of unit.rangeKeys) many.add(k);
  }
  return many ? [...many] : (one ?? []);
}

/** Does the ally `x` stand on the 国度 now — the tile of its position? @param {Battle} battle @param {Unit} x */
export function onField(battle, x) {
  for (const { unit } of domsOf(battle)) if (up(unit) && unit.rangeKeySet && bodyInKeys(x, unit.rangeKeySet)) return true;
  return false;
}

/**
 * The enemies `unit` can select (`profile`) in the range `tiles` now — the range rule (bodyInRange) by their position this
 * instant —, for the effects that may run in the enemy phase (an enemy's hit, a removal), where the per-tick tile index
 * of Battle.enemiesInKeys still holds the previous tick's positions.
 * @param {Battle} battle @param {Unit} unit @param {Iterable<number>} tiles @param {Record<string, any> | null} profile
 */
function foesNow(battle, unit, tiles, profile) {
  const set = new Set(tiles);
  return battle.enemies.filter((e) => e.alive && e.deployed && !e.hidden && bodyInRange(e, set) && canTargetEnemy(unit, e, profile));
}

// ---- 此身为界's cache ----------------------------------------------------------------------------------------------------
/** His ATK and his field now (the arrays the engine replaces on every range rebuild: a reference is a snapshot). @param {Unit} unit */
function cacheLeave(unit) {
  const c = unit.mem.dminonLeave ?? (unit.mem.dminonLeave = { seq: 0, atk: 0, keys: null });
  c.seq = unit.deploySeq;
  c.atk = unit.s.atk;
  c.keys = unit.rangeKeys;
}

/** 此身为界 lands: the stun, then `atk` × atk_scale arts (dminon_t_2[dead] ON_BUFF_START) on every ground enemy standing on `tiles`. @param {Battle} battle @param {Unit} unit @param {number} atk @param {readonly number[]} tiles @param {Bb} tb */
function boundary(battle, unit, atk, tiles, tb) {
  const scale = num(tb.atk_scale), stun = num(tb.stun);
  // its projectile's `_tileEffectKeyOnStop` on every tile of its `_targetRange` — the 国度 it cached (render/fx/kitofficial.js 'aoe')
  battle.fx('aoe', { x: unit.x, y: unit.y, id: unit.id, skill: BOUNDARY_TAG, cells: cellsOf(tiles) });
  for (const e of foesNow(battle, unit, tiles, GROUND)) {
    if (stun > 0) battle.applyStatus(e, 'stun', { duration: stun, source: unit });
    if (scale > 0) battle.dealDamage(unit, e, { amount: atk * scale, type: 'arts', sourceless: true, showSource: true, tags: ['talent', BOUNDARY_TAG], k: [] });
  }
}

// ---- the 国度's look ----------------------------------------------------------------------------------------------------
/**
 * Kingdom (Others/Direction/CommonAbilities): its TileEffectFollowRangeBehaviour holds `_tileEffectKey` dminon_talent_range_01
 * on each tile of his own attack range (SharedCharacterRangeBehaviour `_onlyIncludeSelf`), its RangeLineEffectEmitter
 * `_edgeLineRendererEffectKey` dminon_range_line_01 along that range's edges — both following each change of the range
 * (S2 / S3, the spread tiles). 'field' { id, cells, gone } whenever his range tiles change (render/fx/kitofficial.js 'field';
 * the render ends them as he leaves). A reference check first: the engine replaces the array on every rebuild.
 * @param {Battle} battle @param {Unit} unit
 */
function showField(battle, unit) {
  const keys = unit.rangeKeys ?? [];
  const m = unit.mem;
  if (m.dminonShown === keys) return;
  const last = m.dminonShownSet ?? null, now = new Set(keys);
  m.dminonShown = keys;
  m.dminonShownSet = now;
  if (last && last.size === now.size && [...now].every((k) => last.has(k)) && m.dminonShownSeq === unit.deploySeq) return;
  const gone = last && m.dminonShownSeq === unit.deploySeq ? [...last].filter((k) => !now.has(k)) : [];
  m.dminonShownSeq = unit.deploySeq;
  battle.fx('field', { x: unit.x, y: unit.y, id: unit.id, cells: cellsOf(keys), gone: cellsOf(gone) });
}

// ---- S1 / S3 ---------------------------------------------------------------------------------------------------------
/** S1: every ground enemy on the 国度 without his mark — 停顿 `dur` s and the mark. @param {Battle} battle @param {Unit} unit @param {number} dur */
function halt(battle, unit, dur) {
  if (!up(unit) || !skillOn(unit, S1)) return;
  const key = haltKey(unit);
  for (const e of battle.enemiesInKeys(fieldKeys(battle), unit, GROUND)) {
    if (e.findBuff(key)) continue;
    battle.addBuff(e, { key, source: unit, tags: ['skill'] });
    if (dur > 0) battle.applyStatus(e, 'sluggish', { duration: dur, source: unit });
  }
}

/** S3: spread his field to the tile of `src` and its four neighbours (cooldown `cd`), `scale` × ATK physical on them. @param {Battle} battle @param {Unit} unit @param {Unit} src @param {number} cd @param {number} scale */
function spread(battle, unit, src, cd, scale) {
  if (!up(unit) || !skillOn(unit, S3)) return;
  const m = unit.mem;
  if (battle.time < (m.dminonSpreadAt ?? -Infinity) - 1e-9) return;
  m.dminonSpreadAt = battle.time + cd;
  const tiles = absoluteRangeKeys(X5, roundHalfEven(src.y), roundHalfEven(src.x), 'RIGHT', 0);
  const own = m.dminonSpread ?? (m.dminonSpread = []);
  const before = own.length;
  for (const k of tiles) if (!own.includes(k)) own.push(k);
  if (own.length > before) battle.setExtraRange(unit, own);
  // dminon_s_3[spread]'s CreateTileEffectInRange x-5 on the five tiles (render/fx/kitofficial.js 'aoe')
  battle.fx('aoe', { x: src.x, y: src.y, radius: 1, id: unit.id, skill: SPREAD_TAG, cells: cellsOf(tiles) });
  if (!(scale > 0)) return;
  for (const e of foesNow(battle, unit, tiles, GROUND)) {
    battle.dealDamage(unit, e, { amount: unit.s.atk * scale, type: 'phys', isSkill: true, tags: ['skill', SPREAD_TAG], k: [] });
  }
}

/** @type {KitFns} */
export default {
  char_4246_dminon: (bb, chess) => {
    const b1 = skillBbOf(chess, S1), b2 = skillBbOf(chess, S2), b3 = skillBbOf(chess, S3);
    const s2 = skillRec(chess, S2), s3 = skillRec(chess, S3);
    const t0 = talentBb(chess, 0), t1 = talentBb(chess, 1);
    const hidden = moduleBb(chess);
    const dodge = num(traitBb(chess).prob, 0.5);
    const picked = chess?.skill?.skillId ?? null;
    /** @param {SkillRecord | null | undefined} rec */
    const grid = (rec) => (rec?.rangeGrid ? { rangeGrid: rec.rangeGrid.map((p) => [p[0], p[1]]) } : undefined);
    const cd = num(b3['attack@cd'], 0.5), aoe = num(b3['attack@aoe_atk_scale']);

    // S3: his buff on the allies on the 国度 (kept by the 'extend' refresh); its injury observer is the S3 hooks below
    /** @param {Battle} battle @param {Unit} unit */
    const guard = (battle, unit) => {
      if (!up(unit) || !skillOn(unit, S3)) return;
      const key = guardKey(unit);
      for (const a of battle.allyUnits) {
        if (!a.alive || !a.deployed || a.hidden || a.kind === 'device' || !battle.allySelectable(a, unit) || !onField(battle, a)) continue;
        battle.addBuff(a, { key, duration: S3_AURA_DUR, refresh: 'extend', source: unit, tags: ['skill'] });
      }
    };

    // S2: dminon_s_2[unevadeable] on the ground enemies of his own range
    /** @param {Battle} battle @param {Unit} unit */
    const open = (battle, unit) => {
      if (!up(unit) || !skillOn(unit, S2)) return;
      for (const e of battle.enemiesInKeys(unit.rangeKeys, unit, GROUND)) {
        battle.addBuff(e, { key: openKey(unit), duration: S2_DUR, refresh: 'extend', source: unit, tags: ['skill'] });
      }
    };
    /** The skill's pulse: `fn` every `iv` s until its end (`stopPulse`). @param {Battle} battle @param {Unit} unit @param {number} iv @param {() => void} fn @param {boolean} [immediate] */
    const pulse = (battle, unit, iv, fn, immediate = false) => {
      unit.mem.dminonPulse?.cancel();
      unit.mem.dminonPulse = battle.every(iv, fn, { owner: unit, immediate });
    };
    /** @param {Unit} unit */
    const stopPulse = (unit) => { unit.mem.dminonPulse?.cancel(); unit.mem.dminonPulse = null; };

    return {
      trait: {
        // 伏击客: the dodge; the taunt level −1 is in his stats (no second −1)
        install(battle, unit) {
          const p = num(unit.profile?.dodge, dodge);
          if (p > 0) battle.addBuff(unit, { key: 'trait:stalker', mods: { dodgePhys: p, dodgeArts: p }, persist: true, allowDead: true });
        },
      },
      skills: {
        [S1]: {
          kind: 'duration',
          mods: { aspd: num(b1.attack_speed) },
          onStart({ battle, unit }) { pulse(battle, unit, S1_IV, () => halt(battle, unit, num(b1.sluggish))); },
          onEnd({ battle, unit, reason }) {
            if (reason === 'death') cacheLeave(unit);
            stopPulse(unit);
            const key = haltKey(unit);
            for (const e of battle.enemies) if (e.findBuff(key)) battle.removeBuff(e, key);
          },
        },
        [S2]: {
          kind: 'toggle',
          mods: { atkPct: num(b2.atk) },
          targeting: grid(s2),
          onStart({ battle, unit, skill }) {
            unit.mem.dminonS2Uses = (unit.mem.dminonS2Uses ?? 0) + 1;
            const later = unit.mem.dminonS2Uses > 1;
            skill.timeLeft = later ? Infinity : Math.max(0.01, skill.duration);
            if (later && num(b2.attack_speed)) battle.addBuff(unit, { key: S2_ASPD, mods: { aspd: num(b2.attack_speed) }, tags: ['skill'] });
            pulse(battle, unit, S2_IV, () => open(battle, unit), true);
          },
          onTick({ skill, dt }) {
            if (!Number.isFinite(skill.timeLeft)) return;
            skill.timeLeft -= dt;
            if (skill.timeLeft <= 1e-9) skill.end('duration');
          },
          onEnd({ battle, unit, reason }) {
            if (reason === 'death') cacheLeave(unit);
            stopPulse(unit);
            battle.removeBuff(unit, S2_ASPD);
          },
        },
        [S3]: {
          kind: 'duration',
          mods: { atkPct: num(b3.atk), aspd: num(b3.attack_speed) },
          targeting: grid(s3),
          onStart({ battle, unit }) {
            unit.mem.dminonSpread = [];
            unit.mem.dminonSpreadAt = -Infinity;
            pulse(battle, unit, S3_AURA_IV, () => guard(battle, unit));
          },
          onEnd({ battle, unit, reason }) {
            if (reason === 'death') cacheLeave(unit);   // 此身为界 keeps the expanded field
            stopPulse(unit);
            const key = guardKey(unit);
            for (const a of battle.allyUnits) if (a.findBuff(key)) battle.removeBuff(a, key);
            unit.mem.dminonSpread = null;
            battle.setExtraRange(unit, null);
          },
        },
      },
      talents: [
        { install(battle, unit) { // 实质坍缩: the pulse on the 国度 — the damage, then the ASPD cut
          const scale = num(t0.atk_scale), cut = Math.abs(num(t0.attack_speed));
          register(battle, unit);
          battle.on('tick', () => {
            if (!up(unit)) return;
            cacheLeave(unit);
            showField(battle, unit);
          }, { owner: unit });
          // dminon_t_1: his own 1 s clock from each deployment, on every ground enemy of the 国度
          battle.on('deploy', (ctx) => {
            if (ctx.unit !== unit) return;
            unit.mem.dminonClock?.cancel();
            unit.mem.dminonClock = battle.every(COLLAPSE_IV, () => {
              if (!up(unit)) return;
              const amount = unit.s.atk * scale;
              for (const e of battle.enemiesInKeys(fieldKeys(battle), unit, GROUND)) {
                // dminon_t_1[dmg]: its AdvancedApplyDamage and CreateEffect dminon_talent_hit_01 on the enemy
                if (amount > 0) battle.dealDamage(unit, e, { amount, type: 'arts', tags: ['talent', COLLAPSE], moment: 'dminon_t_1[dmg]', k: [] });
                if (cut > 0 && e.alive) {
                  battle.addBuff(e, { key: cutKey(unit), duration: CUT_DUR, refresh: 'replace', mods: { aspd: -cut }, group: COLLAPSE, groupPrio: autoPriority(cut), source: unit, tags: ['talent'] });
                }
              }
            }, { owner: unit, immediate: true });
          }, { owner: unit });
          battle.on('death', (ctx) => {   // (derived buffs: they end with his)
            if (ctx.unit !== unit) return;
            unit.mem.dminonClock?.cancel();
            const key = cutKey(unit);
            for (const e of battle.enemies) if (e.findBuff(key)) battle.removeBuff(e, key);
          }, { owner: unit, priority: DEATH_PRIORITY });
        } },
        { install(battle, unit) { // 此身为界: on every removal, the cached ATK on the 国度 as it was
          battle.on('kill', (ctx) => { if (ctx.victim === unit && unit.alive) cacheLeave(unit); }, { owner: unit });
          battle.on('death', (ctx) => {
            if (ctx.unit !== unit) return;
            const c = unit.mem.dminonLeave;
            const fresh = !!c && c.seq === unit.deploySeq;
            const atk = fresh ? c.atk : unit.s.atk;
            const tiles = new Set(fresh && c.keys ? c.keys : (unit.rangeKeys ?? []));
            for (const { unit: o } of domsOf(battle)) if (o !== unit && up(o) && o.rangeKeys) for (const k of o.rangeKeys) tiles.add(k);
            const keys = [...tiles];
            attachShot(battle, unit, { x: unit.x, y: unit.y }, null, () => { boundary(battle, unit, atk, keys, t1); },
              { turns: lifeTurns(ctx.reason === 'killed' ? KO_DELAY : LEAVE_DELAY) });
          }, { owner: unit, priority: DEATH_PRIORITY });
        } },
      ],
      install(battle, unit) {
        // the uses of S2 are counted per deployment
        battle.on('deploy', (ctx) => { if (ctx.unit === unit) unit.mem.dminonS2Uses = 0; }, { owner: unit });
        // AMB-X: every ground enemy of his range moves ×(1 + move_speed) (one slow however many 国度)
        const mx = num(hidden.move_speed);
        if (mx < 0) aura(battle, unit, { key: AMBX, visible: true, side: 'enemy', ground: true, tiles: () => unit.rangeKeySet, mods: { moveMul: Math.max(0, 1 + mx) } });
        if (picked === S2) {
          // 受戮: no phys / arts damage instance the holder of dminon_s_2[unevadeable] takes is cancelled by a dodge
          battle.on('hit', (ctx) => {
            const d = ctx.dmg, e = ctx.target;
            if (!d || !e || e.side !== 'enemy' || (d.type !== 'phys' && d.type !== 'arts') || !d.canDodge) return;
            // eslint-disable-next-line no-restricted-syntax -- dminon_s_2[unevadeable]: SetIgnoreCancelReasonMask MISS
            if (e.findBuff(openKey(unit))) d.canDodge = false;
          }, { owner: unit, priority: NO_DODGE_PRIORITY });
        }
        if (picked === S3) {
          // the injury observer of his S3 buff: an enemy damage instance its holder takes from a ground, visible enemy spreads
          // his field towards it — dminon_s_3[spread] is ON_TAKE_DAMAGE with no FilterDamageModifer, so a hit the holder
          // cancels (a dodge, 无敌 / 沉睡, 限伤) too ('voidHit')
          /** @param {DamagedEv} ctx */
          const observe = (ctx) => {
            const t = ctx.target, src = /** @type {Unit | null} */ (ctx.source);
            if (!t || !t.findBuff(guardKey(unit)) || !src || src.side !== 'enemy' || !ctx.dmg || ctx.dmg.sourceless || ctx.type === 'element' || isHpLoss(ctx.dmg)) return;
            if (!src.alive || src.hidden || src.isFlying) return;
            spread(battle, unit, src, cd, aoe);
          };
          onDamagedOrVoid(battle, unit, observe);
          // 同时攻击“国度”上的所有敌人: the ground enemies on another 国度's field join his attack
          battle.on('beforeAttack', (ctx) => {
            if (ctx.attacker !== unit || !up(unit) || !skillOn(unit, S3)) return;
            const keys = fieldKeys(battle);
            if (keys === unit.rangeKeys) return;
            const have = new Set(ctx.targets);
            const add = battle.enemiesInKeys(keys, unit, ctx.profile ?? unit.profile).filter((e) => !have.has(e));
            if (add.length) ctx.targets = ctx.targets.concat(add);
          }, { owner: unit });
        }
      },
    };
  },
};
