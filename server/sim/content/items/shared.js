// server/sim/content/items/shared.js — what the item behaviours share: items/battle.js (the grants, the hammers, the
// item-keyed behaviours) and the buff-key behaviours of items/effects/*.js. It imports neither, so whichever file a
// module graph loads first, the tables items/battle.js assembles are complete.
//
// Entries of the effect tables: `{ buff key: early(fn) | late(fn) }`, fn(battle, u, p, S, rec) — `p` the buff's params
// `{ ...bb, ...bbStr }`, `S` the grant's Scope (everything registered through it is removed with the grant), `rec` the
// concrete item record. An item record runs its buffs in their order: the `early` ones with the stat buffs, then the
// item's hammer, then the `late` ones — the place the behaviours keyed by item id had, kept so the order of their hooks
// (and so every fixed-seed battle) stays the same.

import { itemKeyOf, isOp, unitBonds, isMember, bondActive, battleStore, itemsOf } from '../support/index.js';
import { mitigate, hasHp } from '../../damage.js';

/** @import { Battle } from '../../Battle.js' */
/** @import { BuffRec } from '../bonds/shared.js' */
/** @import { Unit } from '../../units.js' */
/** @import { ItemScope, ItemRuntime, Grant } from './battle.js' */
/**
 * @import { DataScope, DeployEv, DeathEv, KillEv, SkillEv, StatusEv, HitEv, DamagedEv, AttackEv, FatalEv, HealEv,
 *   BeforeStatusEv } from '../support/index.js'
 */
/**
 * A buff's params `{ ...bb, ...bbStr }` (support buffsOf) and an item record (data/items.json), read field by field.
 * @typedef {Record<string, unknown>} ItemParams
 * @typedef {Record<string, unknown>} ItemRec
 * A buff-key behaviour, fn(battle, u, p, S, rec) (header), and its table entry.
 * @typedef {(battle: Battle, u: Unit, p: ItemParams, S: ItemScope, rec: ItemRec) => void} ItemFn
 * @typedef {Readonly<{ run: ItemFn, late: boolean }>} ItemEntry
 * A DamageInfo as the helpers below read it: its tags, the type and amount, the ignore stats.
 * @typedef {{ tags?: readonly string[] | null, type?: string, amount?: number, defIgnorePct?: number, defIgnoreFlat?: number,
 *   resIgnorePct?: number, resIgnoreFlat?: number, [key: string]: unknown }} DmgLike
 * The hooks an item behaviour registers through its Scope (`S.on(name, fn)`), with their payloads.
 * @typedef {{ deploy: DeployEv, death: DeathEv, kill: KillEv, skillStart: SkillEv, skillEnd: SkillEv, ammoUsed: SkillEv & { left: number },
 *   statusApplied: StatusEv, beforeStatus: BeforeStatusEv, hit: HitEv, damaged: DamagedEv, attack: AttackEv,
 *   fatal: FatalEv, heal: HealEv, voidHeal: HealEv, voidHit: VoidHitEv }} ItemHooks
 * `voidHeal`: a heal its target's 禁疗 refused (damage.js heal, `amount` 0).
 * A hit its target cancelled (damage.js voided): `why` 'invulnerable' (无敌 / 沉睡), 'cancel' (a `hit` handler's), 'dodge', 'limit' (限伤).
 * @typedef {HitEv & { why: 'invulnerable' | 'cancel' | 'dodge' | 'limit' }} VoidHitEv
 */

/** A buff-key behaviour run with the record's stat buffs (before its hammer). */
export const early = (/** @type {ItemFn} */ run) => Object.freeze({ run, late: false });
/** A buff-key behaviour run after the record's other buffs and its hammer. */
export const late = (/** @type {ItemFn} */ run) => Object.freeze({ run, late: true });

/**
 * Partner key of a combo buff (equip_chess_id / other_equip), without suffix (itemKeyOf: the battle's season).
 * @param {ItemParams | null} p @param {DataScope} scope
 */
export function partnerOf(p, scope) {
  if (!p) return null;
  if (typeof p.equip_chess_id === 'string' && p.equip_chess_id) return itemKeyOf(p.equip_chess_id, scope);
  if (typeof p.other_equip === 'string' && p.other_equip) return itemKeyOf(p.other_equip.split(',')[0].trim(), scope);
  return null;
}
export const isProc = (/** @type {DmgLike | null | undefined} */ dmg) => !!(dmg && dmg.tags && dmg.tags.indexOf('item') >= 0);
export const procTags = (/** @type {string} */ k) => ['item', `item:${k}`];
export const chance = (/** @type {Battle} */ battle, /** @type {number} */ p) => p > 0 && (p >= 1 || battle.rng() < p);
/**
 * 附加伤害 — the client's attack type ADDITION: tag 'addition' (a module's / talent's rider, a drone's addition, 叙拉古 6's
 * true damage, 卡西米尔 [ex]'s), and an item's proc (this fork's rule: procs never re-trigger item procs).
 * The item graphs leave no 持续伤害 out: their FilterDamageModifer names IS_CONTINUOUS (the field's first value), but the client
 * reads `_sharedFlag` only with `_filterSharedMask`, which every one of them has off (공식 클라에서 확인).
 */
export const isAddition = (/** @type {DmgLike | null | undefined} */ dmg) => !!(dmg && dmg.tags && (dmg.tags.indexOf('addition') >= 0 || isProc(dmg)));
/** An ally built from an enemy record — PRTS's 敌人类我方单位 (炎佑 enemy_9012_acloon). */
export const ENEMY_RECORD = /^enemy_/;

/**
 * 'death' priority of the items' 复活 (M3茧甲): it acts on the knock-out, so after every `fatal` saver (不死 included) —
 * before 埃芒加德 (12), 阿戈尔 5's revive (11) and 不屈 (10). See the items/battle.js header and reviveNow.
 */
export const PRIO_RESPAWN = 13;

// =====================================================================================================================
// membership / carrying

/**
 * "若携带者为【X】盟约干员": own bonds (incl. 变形同构体 grants), or 调和 while the core bond X is active.
 * @param {Battle} battle @param {Unit | null | undefined} u @param {string | null | undefined} bondId
 */
export function memberOf(battle, u, bondId) {
  if (!isOp(u) || !bondId) return false;
  if (unitBonds(u, battle).includes(bondId)) return true;
  return isMember(battle, u, bondId) && bondActive(battle, u.ownerId, bondId);
}

/**
 * The battle's item runtime: grants per unit, hammer states, lends.
 * @param {Battle} battle @returns {ItemRuntime}
 */
export function runtime(battle) {
  return battleStore(battle, 'items:rt', () => {
    return { grants: new Map(), hammers: new Map(), lends: new Map() };
  });
}
/** @param {ItemRuntime} rt @param {Unit} u @returns {Map<string, Grant>} */
export function grantsOf(rt, u) {
  let m = rt.grants.get(u);
  if (!m) { m = new Map(); rt.grants.set(u, m); }
  return m;
}
/**
 * Does `u` carry an item of this key — its own equipment only, the partner check of a combo item (equip_chess_id)?
 * A lent item never counts: the client's check (AutoChessCheckHasEquip) reads the chess instance's equipment
 * (AutoChessBattleUtil.GetEquipInstIds → GetChessId), and lending (AutoChessShareEquipEffect) moves no instance — it
 * makes a global buff of the item's effect on the receiver (공식 클라에서 확인; docs/rules/sim.md 「같은 장비 둘은 둘 다
 * 효과가 있다」 빌려 주기의 생애). A lent combo item still checks its receiver's own equipment. Until 2026-11-26 a lent
 * partner counted.
 * @param {Battle} battle @param {Unit | null | undefined} u @param {string | null | undefined} key
 */
export function carries(battle, u, key) {
  if (!key || !u) return false;
  for (const id of itemsOf(u)) if (itemKeyOf(id, battle) === key) return true;
  return false;
}

/**
 * A 复活 answering a knock-out — call from a `death` hook (M3茧甲 PRIO_RESPAWN, 埃芒加德 PRIO_BAND_REVIVE). PRTS 备注
 * "“复活”的实现方式为：受益者因移动之外的原因退场时下次部署的再部署时间和费用归零": the operator was knocked out (this death;
 * its 被击倒时 effects run) and redeploys at once, free, where it lies (Battle.redeploy: full HP, SP reset, `deploy` —
 * its 部署时 effects run). True when it stands again; the ctx then carries `revivedBy`, so 阿戈尔 5 does not count the
 * knock-out as the member's first (the owner's decision of 2026-10-05: an operator's own revive uses no slot; 埃芒加德
 * [ASSUMED] alike, DESIGN §24.3). A redeploy that cannot happen (its tile taken) spends nothing [ASSUMED].
 * @param {Battle} battle @param {DeathEv} c the `death` ctx @param {string} by
 */
export function reviveNow(battle, c, by) {
  const u = c && c.unit;
  if (!u || c.reason !== 'killed' || c.revivedBy || !isOp(u) || u.alive || u.removed) return false;
  if (!battle.redeploy(u, { free: true })) return false;
  c.revivedBy = by;
  return true;
}

// =====================================================================================================================
// hook helpers

/**
 * Damage mitigation estimate for flat DR / weakness damage (same formula as damage.js).
 * @param {number} amount @param {string} type @param {Unit} target @param {Unit | null | undefined} source
 * @param {DmgLike} dmg
 */
export function mitigated(amount, type, target, source, dmg) {
  const ss = source && source.s ? source.s : null;
  return mitigate(amount, type, target.s, {
    defIgnorePct: (dmg.defIgnorePct || 0) + (ss ? ss.defIgnorePct : 0),
    defIgnoreFlat: (dmg.defIgnoreFlat || 0) + (ss ? ss.defIgnoreFlat : 0),
    resIgnorePct: (dmg.resIgnorePct || 0) + (ss ? ss.resIgnorePct : 0),
    resIgnoreFlat: (dmg.resIgnoreFlat || 0) + (ss ? ss.resIgnoreFlat : 0),
  });
}

/**
 * Per enemy target of an attack by `u` (heals excluded).
 * @param {ItemScope} S @param {Unit} u @param {(t: Unit, c: AttackEv) => void} fn
 */
export function onAttackEnemies(S, u, fn) {
  S.on('attack', (c) => {
    if (c.attacker !== u) return;
    const ts = c.targets;
    for (let i = 0; i < ts.length; i++) { const t = ts[i]; if (t && t.side === 'enemy' && t.alive) fn(t, c); }
  });
}

/**
 * Per damage instance `u` deals to a living enemy — the client's ON_OUTPUT_DAMAGE / ON_OUTPUT_MODIFIER `IsDamage` graphs:
 * normal attacks, skills, every target of an area hit and damage over time alike; not 元素损伤 (a gauge, no damage), not
 * item procs (they never re-trigger items), not a killing blow (no HP left to act on). A hit its target cancels counts
 * too ('voidHit'): `Entity.ApplyModifier` runs the source's ON_OUTPUT_MODIFIER / ON_OUTPUT_DAMAGE before the target's
 * `OnTakeDamage` cancels it (无敌 / 沉睡, a dodge). `cancelFilter`: the graph's FilterDamageModifer has
 * `_filterModifierCancelled` — a cancel made before then is left out, so only the 无敌 / 沉睡 and dodge ones count
 * [ASSUMED: where the client cancels the other kinds (a handler's cancel, 限伤) is not read] (rules/sim.md
 * 「무적·수면 대상에게 간 피해의 계산」).
 * @param {ItemScope} S @param {Unit} u @param {(t: Unit, c: DamagedEv) => void} fn @param {boolean} [cancelFilter]
 */
export function onDamageEnemies(S, u, fn, cancelFilter = false) {
  S.on('damaged', (c) => {
    const t = c.target;
    if (c.source !== u || c.type === 'element' || isProc(c.dmg) || !t || t.side !== 'enemy' || !hasHp(t)) return;
    fn(t, c);
  });
  S.on('voidHit', (c) => {
    const t = c.target;
    if (c.source !== u || !outputOnVoid(c, cancelFilter) || c.dmg.type === 'element' || isProc(c.dmg) || !t || t.side !== 'enemy' || !hasHp(t)) return;
    fn(t, { ...c, amount: 0, type: c.dmg.type });
  });
}

/**
 * Does a source-side ON_OUTPUT_DAMAGE / ON_OUTPUT_MODIFIER graph run on this cancelled hit (onDamageEnemies)? Every one
 * does, but one whose FilterDamageModifer has `_filterModifierCancelled` only on a 无敌 / 沉睡 or dodge cancel.
 * @param {VoidHitEv} c @param {boolean} cancelFilter
 */
export const outputOnVoid = (c, cancelFilter) => !cancelFilter || c.why === 'invulnerable' || c.why === 'dodge';

/**
 * 弱点伤害 (双模机械臂, band 陈 以己之长): a physical or arts DamageInfo from `source` becomes whichever of the two types
 * `target` resists less (same mitigation formula as damage.js, incl. the source's ignore stats). Mutates `dmg.type`.
 * @param {DmgLike | null | undefined} dmg @param {Unit | null | undefined} source
 * @param {Unit | null | undefined} target
 */
export function weaknessRetype(dmg, source, target) {
  if (!dmg || !target || !target.s || (dmg.type !== 'phys' && dmg.type !== 'arts')) return;
  const amount = dmg.amount ?? 0;
  const ph = mitigated(amount, 'phys', target, source, dmg);
  const ar = mitigated(amount, 'arts', target, source, dmg);
  const best = ar > ph + 1e-9 ? 'arts' : ph > ar + 1e-9 ? 'phys' : dmg.type;
  if (best !== dmg.type) dmg.type = best;
}

/**
 * "获得1层护盾（最多`cap`层）": one shield layer (negates one damage instance) under buff `key`. Returns true when a
 * layer was added (false at the cap).
 * @param {Battle} battle @param {Unit | null | undefined} target @param {string} key @param {number} [cap]
 */
export function addShieldLayer(battle, target, key, cap = 1) {
  if (!target || !target.alive) return false;
  const cur = /** @type {BuffRec | null} */ (target.findBuff(key));
  const have = cur ? cur.shieldHits || 0 : 0;
  if (have >= cap) return false;
  battle.addBuff(target, { key, shieldHits: have + 1, visible: true, refresh: 'replace' });
  return true;
}
