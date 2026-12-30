// server/sim/content/items/battle.js — battle side of the 56 equipment items (research 04 §4, docs/DATA.md §5).
//
// Every operator's `unit.items` (equipped ids; merged items are golden `_b` ids with their own numbers) becomes a set of
// item grants. A grant = one concrete item record installed on one unit through `installItem(battle, unit, itemId)`:
// its behaviour registers hooks / timers / buffs through a Scope, and `grant.dispose()` removes all of it again (used
// by lendItemEffects: 萨尔贡 × 娜仁图亚 lends a carrier's items to its neighbours for 60 s).
//
// What runs is chosen by the record's buffs, not its id: a stat buff (STAT_BUFFS), a behaviour of the buff's official key
// (bbStr.key; the tables of items/effects/*.js, by family), a hammer (蒸汽之心's list), and the three behaviours left keyed
// by item (BY_ITEM: 双模机械臂 has no numbers, 蒸汽之心 and 骑士戒律 read two buffs). So another season's item that carries
// one of these buffs gets its behaviour whatever its id, and an item that reuses an id with other buffs runs nothing it
// does not carry. Order per record (items/shared.js early / late): the stat buffs and the early behaviours in buff
// order, the hammer, the late behaviours in buff order, the item-keyed behaviour.
//
// Numbers always come from the concrete record's buffs (support.buffsOf: `{ ...bb, ...bbStr }` per buff, looked up by
// the buff's bbStr.key — the flattened `params` of data/items.json lose duplicate keys such as 蒸汽之心 attack_speed).
//
// Stat rule (PRTS 盟约记录 "装备效果提供的属性加成均为直接乘算"; 直接乘算 = summed with every other percentage, PRTS 游戏数据
// 基础 — research 04 §2's additive reading; v2.5 had each item its own multiplier): atk/def/max_hp → support directMods
// (atkPct/defPct/hpPct += x; constants.js DIRECT_BONUS_STACKING); attack_speed → aspd (additive);
// magic_resistance → resFlat; respawn_time → redeployMul 1 + x; sp_recovery_per_sec → spRecoveryFlat;
// magic_resist_penetrate → resIgnorePct; taunt_level → taunt. Two different items on one unit both apply, and a
// normal + golden copy of the same item may coexist (different ids → different buff keys) and both apply.
//
// Gating: "若携带者为【X】盟约干员" = memberOf (support.isMember: own bonds + 变形同构体 grants; 调和 members only while the
// core bond is active). Combo partners (bbStr.equip_chess_id / other_equip) are item keys without the _a/_b suffix:
// either quality satisfies them; lent items count as carried. Both are evaluated live, at the moment of use.
//
// Hook priorities (non-default): 'fatal' — the client's order (constants.js FATAL_PRIO): 坚固维式重锤's lock (异常效果 不死,
// once per deployment — deploymentOf) answers at the items' place, after the talents and before the modules' traits, the
// skills and the savers other units give; one lent or given in mid-deployment in the order it came. Its buff does not ask
// whether a 不死 already holds, so every lethal hit spends it, one that another saver stops too (공식 클라에서 확인;
// docs/rules/sim.md 「치명타 한 번에 도는 불사의 차례」). The 复活 — M3茧甲 here, 埃芒加德's band (bands/battle.js) —
// act on the knock-out itself: PRTS 卫戍协议：盟约 下半/PRTS盟约记录 备注 "“复活”的实现方式为：受益者因移动之外的原因退场时下
// 次部署的再部署时间和费用归零" — the unit IS knocked out (its `death` hooks, every 被击倒时 effect, run) and its next
// deployment, at once, free, where it lies, is a deployment like any other (部署时 effects, SP reset, a new lock): a
// `death` hook at PRIO_RESPAWN 13, then 埃芒加德 12 (PRIO_BAND_REVIVE), ahead of 阿戈尔 5's first-knock-out revive (11)
// and 不屈 (10) — reviveNow. A 不死 prevents the knock-out, so the lock always comes first whatever the equip order (player
// report F1 after 0.1.0: with the 茧甲 equipped first the revive ran first and the first lethal hit showed no lock). Until
// 0.2.0 both revived in place (`fatal` savers at −101 / −110): no 被击倒时 / 部署时 effect fired (community report
// 「像砾和瑕光这种死亡和部署的叠层效果，如果有艾芒加德的3次复活似乎是无法触发」).
// 骑士戒律's free in-skill undying is a 不死 held while the skill runs (flag `undying`). Flat damage reduction 'hit' −10 (after the other damage modifiers).
// Proc damage dealt by items carries the tag 'item' and never re-triggers item procs.
//
// Hammers (灼燃 / 坚固 / 加速 / 战栗 / 电流维式重锤) — one hammer runtime per unit, holding the hammer effect buffs on it as the
// client has them (공식 클라에서 확인; docs/rules/sim.md 「증기의 마음과 특수 해머」):
// * a hammer it carries or is lent: its global buff's per-unit buff (`disableOverride` — every copy runs). Its number is
//   doubled when the unit itself carries the item `big_hammer` names (蒸汽之心) and is 维多利亚 by its own bonds;
// * a hammer 蒸汽之心 / 终极维式重锤 gives its carrier when its buff starts: one buff per hammer type that any OTHER chess of
//   the same player in this battle carries, on the field or not, at the giver's numbers and never doubled (its `big_hammer`
//   is "none"). It stands in an override group of its own key, so a second giver adds nothing, and beside the carrier's
//   own hammers of that type.

import {
  num, itemRecord, dataFile, itemKeyOf, itemIdOfKey, buffsOf, isOp, onField, unitBonds, isGroundOp, passiveBuff, fxOn, tplFx,
  itemsOf, directMods, playerOps,
} from '../support/index.js';
import { FATAL_PRIO } from '../../constants.js';
import { hasHp } from '../../damage.js';
import {
  partnerOf, isProc, procTags, chance, memberOf, runtime, grantsOf, carries,
  onDamageEnemies, weaknessRetype, late,
} from './shared.js';
import { BUFFS as DAMAGE } from './effects/damage.js';
import { BUFFS as STATUS } from './effects/status.js';
import { BUFFS as STACKS } from './effects/stacks.js';
import { BUFFS as SUSTAIN } from './effects/sustain.js';
import { BUFFS as RESOURCE } from './effects/resource.js';
import { BUFFS as BOND } from './effects/bond.js';

/** @import { Battle } from '../../Battle.js' */
/** @import { Unit } from '../../units.js' */
/** @import { Scheduled, Hook, HookFn } from '../../battle/hooks.js' */
/** @import { DataScope, FatalEv } from '../support/index.js' */
/** @import { ItemParams, ItemRec, ItemEntry, ItemHooks } from './shared.js' */
/**
 * One item record installed on one unit (installItem): `scope` holds what it registered; a lent grant also carries
 * when it ends and who lent it (lendItemEffects).
 * @typedef {{ gid: string, id: string, key: string, lent: boolean, scope: Scope, timer: Scheduled | null,
 *   dispose: () => void, until?: number, lender?: Unit }} Grant
 * One hammer effect buff on a unit (header): a hammer it carries or is lent (`own`) or one given by 蒸汽之心 / 终极维式重锤;
 * `mul` its doubling, `spentAt` the deployment (deploymentOf) whose 坚固 lock it has spent, `lastAt` the deployment it ends
 * with, once its giver is gone; `lateHook` the own 'fatal' hook of a 坚固 buff gained in mid-deployment (hammerHooks).
 * @typedef {{ type: string, p: ItemParams, own: boolean, mul: number, spentAt: string | null, lastAt: string | null,
 *   lateHook: Hook | null }} HammerBuff
 * The per-unit hammer runtime (hammerState): every hammer buff, the enabled ones per type, the hooks they share.
 * @typedef {{ all: HammerBuff[], on: Record<string, HammerBuff[]>, scope: Scope | null, aspdCur: number }} HammerState
 * A queued buff of an override group (joinOverrideGroup).
 * @typedef {{ b: { bbKey: string | null, p: ItemParams }, S: Scope, rec: ItemRec }} OverrideEntry
 * The battle's item runtime (items/shared.js runtime): grants per unit, hammer states, the
 * override groups and the copy counter.
 * @typedef {{ grants: Map<Unit, Map<string, Grant>>, hammers: Map<Unit, HammerState>,
 *   lends: Map<unknown, unknown>,
 *   override?: Map<Unit, Map<string | null, OverrideEntry[]>>, copySeq?: number }} ItemRuntime
 * An item-keyed behaviour (BY_ITEM).
 * @typedef {(battle: Battle, u: Unit, rec: ItemRec, S: Scope, grant: Grant) => void} ItemKeyed
 * @typedef {Scope} ItemScope
 */

export {
  PRIO_RESPAWN, memberOf, carries, reviveNow, weaknessRetype, addShieldLayer,
} from './shared.js';

/** 蒸汽之心's buff (the hammer list; 终极维式重锤's too, in 规程). */
const STEAM_BUFF = 'act1autochess_equip_acarm079_global_buff';
/**
 * The hammer types carried by the chess of `u`'s player in this battle, on the field or not (AutoChessCheckHasEquip
 * `_checkAllSamePlayerIndex`: the client's chessInstMap, characters `isInBattle` of that player index; 공식 클라에서 확인).
 * @param {Battle} battle @param {Unit} u @param {{ others?: boolean }} [opts] others: `u` itself left out (`_excludeTarget`)
 */
function teamHammers(battle, u, { others = false } = {}) {
  /** @type {Set<string>} */
  const types = new Set();
  for (const a of playerOps(battle, u.ownerId)) {
    if (others && a === u) continue;
    for (const id of itemsOf(a)) { const h = hammerInfo(itemKeyOf(id, battle), battle); if (h) types.add(h.type); }
  }
  return types;
}
/**
 * ON_BUFF_START of the per-unit buff act1autochess_acarm079_buff (蒸汽之心, 终极维式重锤): for each hammer of its list that another
 * chess of the player carries, CreateBuff of that hammer's own buff on the carrier with this buff's blackboard `p`. The
 * created buffs are not derived ones, so they stay when a lent giver's effect ends — until the unit leaves.
 * @param {Battle} battle @param {Unit} u @param {ItemParams} p @param {Scope} S
 */
function giveHammers(battle, u, p, S) {
  for (const type of teamHammers(battle, u, { others: true })) {
    const h = addHammer(battle, u, type, p, false, S.late);
    S.onDispose(() => {
      if (onField(u)) h.lastAt = deploymentOf(u);
      else removeHammer(battle, u, h);
    });
  }
}
/**
 * 终极维式重锤 (规程): its STEAM_BUFF is 蒸汽之心's key with the 规程 form of the per-unit buff act1autochess_acarm079_buff
 * (atk_per_hammer, hammer_1…5; 蒸汽之心 itself stays item-keyed — BY_ITEM): giveHammers without a bond gate, then hammer_cnt
 * = 1 + every hammer_N any of the player's chess carries, the carrier included, and ATK MULTIPLIER atk_per_hammer ×
 * hammer_cnt (直接乘算). Judged when the buff starts.
 * @type {import('./shared.js').ItemFn}
 */
function ultimateHammer(battle, u, p, S) {
  if (p.atk_per_hammer == null) return; // the default season's 蒸汽之心 (BY_ITEM)
  giveHammers(battle, u, p, S);
  const atk = num(p.atk_per_hammer) * (1 + teamHammers(battle, u).size);
  if (atk) S.stat('ultimate', directMods({ atk }));
  // the template's CreateEffect map_act1autochess_reinforce_02 on the carrier (display only)
  for (const ev of /** @type {const} */ (['deploy', 'rejoin'])) S.on(ev, (c) => { if (c.unit === u) tplFx(battle, u, 'map_act1autochess_reinforce_02', u); });
  if (onField(u)) tplFx(battle, u, 'map_act1autochess_reinforce_02', u);
}
const HAMMER = { [STEAM_BUFF]: late(ultimateHammer) };

/** The buff-key behaviours of every family (a key in two families throws). */
const BY_BUFF = (() => {
  /** @type {Record<string, ItemEntry>} */
  const out = {};
  for (const [fam, t] of Object.entries({ DAMAGE, STATUS, STACKS, SUSTAIN, RESOURCE, BOND, HAMMER })) {
    for (const [k, v] of Object.entries(t)) {
      if (Object.hasOwn(out, k)) throw new Error(`items/effects: buff key ${k} twice (${fam})`);
      out[k] = v;
    }
  }
  return Object.freeze(out);
})();

// =====================================================================================================================
// data helpers

/**
 * Buff params `{ ...bb, ...bbStr }` of the record's buff whose bbStr.key is `bbKey` (null when absent).
 * @param {ItemRec | null | undefined} rec @param {string | null} bbKey @returns {ItemParams | null}
 */
function bp(rec, bbKey) {
  for (const b of buffsOf(rec)) if (b.bbKey === bbKey) return b.p;
  return null;
}
/** Stat keys of a stat buff → mods (直接乘算, see header). Asked with a buff's bbKey, null when it has none. @type {Set<string | null>} */
const STAT_BUFFS = new Set([
  'attr_common_global_buff', 'act1autochess_equip_acarm056_global_buff', 'act1autochess_equip_acarm050_global_buff',
  'magic_penetrate_global_buff', 'act1autochess_equip_acarm054_global_buff',
]);
/** @param {ItemParams} p */
function statMods(p) {
  /** @type {Record<string, number>} */
  const m = {};
  let any = false;
  const set = (/** @type {string} */ k, /** @type {number} */ v) => { m[k] = v; any = true; };
  // ATK / DEF / max HP "+X%" are 直接乘算 (support directMods: additive with every other percentage)
  for (const [k, v] of Object.entries(directMods({ atk: num(p.atk), def: num(p.def), hp: num(p.max_hp) ? Math.max(-0.99, num(p.max_hp)) : 0 }))) set(k, v);
  if (num(p.attack_speed)) set('aspd', num(p.attack_speed));
  if (num(p.magic_resistance)) set('resFlat', num(p.magic_resistance));
  if (num(p.respawn_time)) set('redeployMul', Math.max(0, 1 + num(p.respawn_time)));
  if (num(p.sp_recovery_per_sec)) set('spRecoveryFlat', num(p.sp_recovery_per_sec));
  if (num(p.magic_resist_penetrate)) set('resIgnorePct', num(p.magic_resist_penetrate));
  if (num(p.taunt_level)) set('taunt', num(p.taunt_level));
  return any ? m : null;
}

// ---- hammers (蒸汽之心) — derived from data: hammer records carry bbStr.big_hammer on their special buff
/** @param {ItemParams | null | undefined} p */
function hammerTypeOf(p) {
  if (!p) return null;
  // 电流维式重锤 (规程): its special buff act3autochess_equip_acarm140_global_buff reads palsy_prob / def_penetrate
  if (p.palsy_prob != null) return 'palsy';
  if (p.damage_scale != null) return 'burn';
  if (p.undeadable_duration != null) return 'undying';
  if (p.disarmed_duration != null) return 'tremble';
  if (p.attack_speed != null) return 'aspd';
  return null;
}
/**
 * The params of the season's hammer list: the first normal record whose STEAM_BUFF names `hammer_N` items — 蒸汽之心
 * (chess_item_6_05_e) in the default season, 终极维式重锤 (its own key) in 规程, which has no 蒸汽之心. The list names item
 * ids of that season without the quality suffix (itemKeyOf turns them into the handler keys).
 * @param {Record<string, ItemRec | null>} items
 */
function hammerListOf(items) {
  for (const r of Object.values(items)) {
    if (!r || r.isGolden || r.itemType !== 'EQUIP') continue;
    const p = bp(r, STEAM_BUFF);
    if (p && Object.keys(p).some((k) => /^hammer_\d+$/.test(k))) return p;
  }
  return null;
}
/** @type {WeakMap<object, Map<string, { type: string, bbKey: string | null } | null>>} items file → hammer item key → { type, bbKey } */
const HAMMERS = new WeakMap();
/**
 * The hammer of an item key in the scope's data (support dataFile; default: the default season's), or null.
 * @param {string} key @param {DataScope} [scope]
 */
function hammerInfo(key, scope = null) {
  const items = dataFile(scope, 'items') || {};
  let map = HAMMERS.get(items);
  if (!map) {
    map = new Map();
    const sp = hammerListOf(items);
    const keys = sp ? Object.keys(sp).filter((k) => /^hammer_\d+$/.test(k)).map((k) => itemKeyOf(sp[k], scope)) : [];
    for (const k of keys) {
      const rec = itemRecord(itemIdOfKey(k, scope) ?? '', scope);
      const b = rec ? buffsOf(rec).find((x) => x.p.big_hammer != null) : null;
      const type = b ? hammerTypeOf(b.p) : null;
      if (type) map.set(k, { type, bbKey: /** @type {{ bbKey: string | null }} */ (b).bbKey }); // a type only with a buff
    }
    HAMMERS.set(items, map);
  }
  return map.get(key) ?? null;
}

// =====================================================================================================================
// Scope: everything an item behaviour registers, removable at once

class Scope {
  /** @param {Battle} battle @param {Unit} unit @param {string} tag */
  constructor(battle, unit, tag) {
    this.b = battle;
    this.u = unit;
    this.tag = tag;
    /** @type {Hook[]} */
    this.hooks = [];
    /** @type {Scheduled[]} */
    this.scheds = [];
    /** @type {Array<[Unit, string]>} */
    this.buffs = [];
    /** @type {Array<() => void>} */
    this.fns = [];
    this.disposed = false;
    /** a lent grant given to a unit on the field: its buffs come after everything the unit was deployed with */
    this.late = false;
  }
  /** @param {string} part */
  key(part) { return `${this.tag}:${part}`; }
  /**
   * @template {keyof ItemHooks} K
   * @param {K} name @param {(c: ItemHooks[K]) => void} fn @param {number} [priority]
   * @param {boolean} [calc] a 'hit' handler that also runs on a 无敌 / 沉睡 target (damage.js unhurtable): the official
   *   graph runs before the target cancels the damage (rules/sim.md 「무적·수면 대상에게 간 피해의 계산」)
   */
  on(name, fn, priority = 0, calc = false) {
    const h = this.b.on(name, /** @type {HookFn} */ (fn), { owner: this.u, priority, calc });
    if (h) this.hooks.push(h);
    return h;
  }
  /** @param {number} sec @param {() => void} fn @param {{ immediate?: boolean }} [opts] */
  every(sec, fn, opts = {}) { const s = this.b.every(sec, fn, { owner: this.u, ...opts }); this.scheds.push(s); return s; }
  /** @param {number} sec @param {() => void} fn */
  after(sec, fn) { const s = this.b.after(sec, fn, { owner: this.u }); this.scheds.push(s); return s; }
  /**
   * Match-long stat buff on the carrier (persist, survives death/redeploy).
   * @param {string} part @param {Parameters<typeof passiveBuff>[3]} mods @param {Parameters<typeof passiveBuff>[4]} [extra]
   */
  stat(part, mods, extra = {}) {
    const k = this.key(part);
    const r = passiveBuff(this.b, this.u, k, mods, extra);
    if (r) this.track(this.u, k);
    return r;
  }
  /**
   * Any buff on any unit, removed at dispose.
   * @param {Unit} target @param {Parameters<Battle['addBuff']>[1] & { key: string }} b
   */
  buff(target, b) {
    const r = this.b.addBuff(target, b);
    if (r) this.track(target, b.key);
    return r;
  }
  /** @param {Unit} target @param {string} key */
  track(target, key) { if (!this.buffs.some(([t, k]) => t === target && k === key)) this.buffs.push([target, key]); }
  /** @param {() => void} fn */
  onDispose(fn) { this.fns.push(fn); }
  dispose() {
    if (this.disposed) return;
    this.disposed = true;
    for (const h of this.hooks) this.b.off(h);
    for (const s of this.scheds) s.cancel();
    for (const [t, k] of this.buffs) this.b.removeBuff(t, k);
    for (const f of this.fns) { try { f(); } catch { /* keep disposing */ } }
    this.hooks = []; this.scheds = []; this.buffs = []; this.fns = [];
  }
}

// =====================================================================================================================
// hammer runtime (one per unit: its own hammers and the given ones — header)

/** @param {ItemRuntime} rt @param {Unit} u */
function hammerState(rt, u) {
  let hs = rt.hammers.get(u);
  if (!hs) {
    hs = { all: [], on: { burn: [], undying: [], aspd: [], tremble: [], palsy: [] }, scope: null, aspdCur: 0 };
    rt.hammers.set(u, hs);
  }
  return hs;
}

// 坚固维式重锤's 不死 lock — once per DEPLOYMENT (the user's first-hand memory of the official mode, 2026-10-03: "每次部署
// 一次"; the text only says 首次), and once per hammer buff: the buff ends itself when it opens the window (043's
// FinishBuff) and every deployment starts the unit's buffs anew, a borrower's (萨尔贡 × 娜仁图亚's 60 s lend) too. Every lock
// on the unit answers the same lethal hit, so two of them open one window — the longer one — not one after the other
// (BuffContainer.OnBeforeTrySetHpZero runs every enabled buff; 공식 클라에서 확인).

/**
 * The deployment `u` is in: every deploy bumps `deploySeq` — the redeploy after a knock-out, a 突袭 retreat + redeploy
 * [ASSUMED a deployment], 阿戈尔's 立刻复活 and every 复活 (M3茧甲, 埃芒加德: reviveNow — PRTS "“复活”的实现方式为：受益者因移动
 * 之外的原因退场时下次部署的再部署时间和费用归零", a 0-time / 0-cost redeploy; in place until 0.2.0, when an extra counter
 * opened the new deployment). Also read by 阿戈尔's devour (bonds/nation/egir.js): a unit whose deployment changed during the
 * pass was knocked out.
 * @param {Unit} u
 */
export function deploymentOf(u) { return `${u.deploySeq}`; }

/**
 * Does `u` hold 不死 right now — a buff with the flag `undying` (the client's UNDEADABLE: damage.js applyHpLoss keeps its HP
 * at 1 or more)? 坚固维式重锤's window is one: a buff of its own, not a derived one, so it outlives the grant that started it
 * (a lend running out mid-window leaves the 不死 for its 8 s) and ends with the deployment.
 * @param {Battle} battle @param {Unit | null | undefined} u
 */
export function holdsUndying(battle, u) { return !!(u && u.s && u.s.flags.undying); }
/**
 * Enabled hammer buffs, their doubling and the ASPD they give, after a hammer came or went and at each deployment.
 * @param {Battle} battle @param {Unit} u @param {HammerState} hs
 */
function hammerRefresh(battle, u, hs) {
  for (const type of Object.keys(hs.on)) {
    const given = hs.all.find((h) => h.type === type && !h.own);
    hs.on[type] = hs.all.filter((h) => h.type === type && (h.own || h === given));
  }
  const victoria = unitBonds(u, battle).includes('victoriaShip');
  for (const h of hs.all) {
    h.mul = h.own && victoria && typeof h.p.big_hammer === 'string' && carries(battle, u, itemKeyOf(h.p.big_hammer, battle)) ? 2 : 1;
  }
  if (!hs.scope) return;
  if (!hs.all.length) { hs.scope.dispose(); hs.scope = null; hs.aspdCur = 0; return; }
  const v = hs.on.aspd.reduce((sum, h) => sum + num(h.p.attack_speed) * h.mul, 0);
  if (v === hs.aspdCur) return;
  hs.aspdCur = v;
  if (v) hs.scope.stat('aspd', { aspd: v });
  else battle.removeBuff(u, hs.scope.key('aspd'));
}

/**
 * @param {Battle} battle @param {Unit} u @param {string} type @param {ItemParams} p @param {boolean} own
 * @param {boolean} late gained in mid-deployment (a lent item), not with the unit's own items
 * @returns {HammerBuff}
 */
function addHammer(battle, u, type, p, own, late) {
  const hs = hammerState(runtime(battle), u);
  /** @type {HammerBuff} */
  const h = { type, p, own, mul: 1, spentAt: null, lastAt: null, lateHook: null };
  hs.all.push(h);
  if (late && type === 'undying') {
    h.lateHook = battle.on('fatal', (/** @type {FatalEv} */ c) => {
      if (c.unit === u && hs.on.undying.includes(h)) spendLocks(battle, u, c, [h]);
    }, { owner: u, priority: FATAL_PRIO.later });
  }
  if (!hs.scope) hs.scope = hammerHooks(battle, u, hs);
  hammerRefresh(battle, u, hs);
  return h;
}

/** @param {Battle} battle @param {Unit} u @param {HammerBuff} h */
function removeHammer(battle, u, h) {
  const hs = hammerState(runtime(battle), u);
  const i = hs.all.indexOf(h);
  if (i < 0) return;
  hs.all.splice(i, 1);
  dropLateHook(battle, h);
  hammerRefresh(battle, u, hs);
}

/** The hooks every hammer buff of `u` runs through. @param {Battle} battle @param {Unit} u @param {HammerState} hs */
function hammerHooks(battle, u, hs) {
  const S = new Scope(battle, u, `item:hammer#${u.id}`);
  // a new deployment: the buffs a gone giver left behind ended with the last one
  S.on('deploy', (c) => {
    if (c.unit !== u) return;
    const at = deploymentOf(u);
    hs.all = hs.all.filter((h) => h.lastAt == null || h.lastAt === at);
    for (const h of hs.all) dropLateHook(battle, h);   // gained anew with the other items
    hammerRefresh(battle, u, hs);
  });
  // the global buffs taken anew (Battle.rejoinGlobalBuffs): her own locks are new ones — a lent hammer is no global buff
  S.on('rejoin', (c) => { if (c.unit === u) for (const h of hs.all) if (!h.lateHook) h.spentAt = null; });
  // 灼燃: arts damage also deals burn (元素损伤) = damage_scale × damage, per buff — not on a killing blow (the hook runs
  // before the kill, at 0 HP: no burst on the corpse)
  S.on('damaged', (c) => {
    if (c.source !== u || c.type !== 'arts' || !(c.amount > 0) || isProc(c.dmg) || !c.target || c.target.side !== 'enemy' || !hasHp(c.target)) return;
    const scale = hs.on.burn.reduce((sum, h) => sum + num(h.p.damage_scale) * h.mul, 0);
    if (scale > 0) battle.dealDamage(u, c.target, { type: 'element', element: 'burn', amount: c.amount * scale, tags: procTags('hammer_burn') });
  });
  // 战栗: 地面干员 carrier (melee position, any tile — support isGroundOp), every damage instance it deals (client graph
  // act1autochess_equip_acarm045 ON_OUTPUT_DAMAGE IsDamage + CheckBuildableType MELEE → Dice), per buff: prob ⇒ 战栗
  // disarmed_duration s — the doubling is the duration's (ON_BUFF_START), not the chance's
  onDamageEnemies(S, u, (t) => {
    if (!hs.on.tremble.length || !isGroundOp(u)) return;
    for (const h of hs.on.tremble) {
      if (chance(battle, num(h.p.prob))) battle.applyStatus(t, 'tremble', { duration: num(h.p.disarmed_duration, 2) * h.mul, source: u });
    }
  });
  // 电流 (规程, act3autochess_equip_acarm140_global_buff), per buff: ON_OUTPUT_DAMAGE (a damage cancelled before it left out
  // — none of ours, all cancelled after it: onDamageEnemies; its FilterDamageModifer names
  // IS_CONTINUOUS with `_filterSharedMask` off, so 持续伤害 counts) Dice palsy_prob ⇒ 1 麻痹 stack
  // (palsy[stack]); ON_CALCULATE_DAMAGE against a 麻痹 target DEF_PENETRATE / MAGIC_RESIST_PENETRATE +def_penetrate /
  // +magic_resist_penetrate (无视 that share of DEF and RES) for that damage. The graph's christ_t_1[damage] exception is
  // element damage here, which onDamageEnemies leaves out anyway. Nothing in it doubles
  onDamageEnemies(S, u, (t) => {
    for (const h of hs.on.palsy) if (chance(battle, num(h.p.palsy_prob))) battle.applyStatus(t, 'palsy', { value: 1, source: u });
  });
  S.on('hit', (c) => {
    if (!hs.on.palsy.length || c.source !== u || !c.target || c.target.side !== 'enemy' || c.dmg.type === 'element' || !c.target.findBuff('palsy')) return;
    for (const h of hs.on.palsy) {
      c.dmg.defIgnorePct += num(h.p.def_penetrate);
      c.dmg.resIgnorePct += num(h.p.magic_resist_penetrate);
    }
  });
  // 坚固: the first lethal hit of each deployment (deploymentOf) ⇒ HP never below 1 for undeadable_duration s, whether or
  // not a 不死 held already or another saver stops the hit (header). A new deployment re-arms the lock; the retreat ended
  // the window. Any lethal HP loss sets it off, an ally's (the 阿戈尔 battle-start devour, "造成5000点物理伤害") or the
  // carrier's own (源石溶剂) included.
  S.on('fatal', (c) => {
    if (c.unit === u) spendLocks(battle, u, c, hs.on.undying.filter((h) => !h.lateHook));
  }, FATAL_PRIO.item);
  return S;
}

/** The lethal hit `c` spends the 坚固 locks `list` of `u`. @param {Battle} battle @param {Unit} u @param {FatalEv} c @param {HammerBuff[]} list */
function spendLocks(battle, u, c, list) {
  const at = deploymentOf(u);
  let dur = 0;
  for (const h of list) {
    if (h.spentAt === at) continue;
    h.spentAt = at;
    dur = Math.max(dur, num(h.p.undeadable_duration, 8) * h.mul);
  }
  if (!(dur > 0)) return;
  battle.addBuff(u, { key: 'item:hammer:undying', duration: dur, refresh: 'replace', flags: { undying: true } });
  c.prevented = true;
  fxOn(battle, 'undying', u, 'item:hammer', 'chess_item_3_09_e', { duration: dur });
}

/** @param {Battle} battle @param {HammerBuff} h */
function dropLateHook(battle, h) {
  if (h.lateHook) battle.off(h.lateHook);
  h.lateHook = null;
}

// =====================================================================================================================
// item-keyed behaviours: key → (battle, u, rec, S, grant) — register through S (disposed with the grant). The buff-key
// behaviours are the tables of items/effects/*.js.

/** The three behaviours keyed by item (header). @type {Record<string, ItemKeyed>} */
const BY_ITEM = {
  // 双模机械臂: physical/arts damage becomes 弱点伤害 (whichever type the target resists less). Its global buff gives the
  // carrier act1autochess_acarm067_buff (INFINITY, overrideEffectKey map_act1autochess_chaosbuff_01): 'item:dualArm', a buff
  // without mods for the client's effect (render/fxstatus.js KEY_FX). The type is common_weak_damage_buff's
  // ON_CALCULATE_DAMAGE ModifyDamageType: on a 无敌 / 沉睡 target too (`calc`: its cancelled hit's type)
  chess_item_5_03_e(battle, u, rec, S) {
    S.on('hit', (c) => { if (c.source === u) weaknessRetype(c.dmg, u, c.target); }, 5, true);
    if (passiveBuff(battle, u, 'item:dualArm', null, { visible: true })) S.track(u, 'item:dualArm');
  },
  // 蒸汽之心: client buff template act1autochess_acarm079_buff ON_BUFF_START, at every deployment: AutoChessFilterCharacterBondIds
  // victoriaShip (own bonds, no _considerManiShip — a 调和 operator does not count) → CreateEffect (display only), giveHammers
  chess_item_6_05_e(battle, u, rec, S) {
    if (!unitBonds(u, battle).includes('victoriaShip')) return;
    const p = bp(rec, STEAM_BUFF);
    if (p) giveHammers(battle, u, p, S);
    for (const ev of /** @type {const} */ (['deploy', 'rejoin'])) S.on(ev, (c) => { if (c.unit === u) tplFx(battle, u, 'map_act1autochess_reinforce_02', u); });
    if (onField(u)) tplFx(battle, u, 'map_act1autochess_reinforce_02', u);
  },
  // 骑士戒律 (卡西米尔): skill start ⇒ 20 s aura: enemies in range ASPD ×attack_speed, move ×move_speed;
  //   + 卡西米尔竞技旗: during the (timed) skill ATK +atk, lethal damage does not retreat it — it falls when the skill ends
  //   ("受到致命伤害时不撤退，技能结束后退场"; client buff graph act2autochess_equip_acarm119_global_buff[ex]: UNDEADABLE, and
  //   ON_BUFF_FINISH after ON_BEFORE_TRY_SET_HP_ZERO → InstantKill `_noSource` `_skipReborn` — a knock-out with no killer;
  //   until 2026-10-31 a `dying` retreat)
  chess_item_6_10_e(battle, u, rec, S) {
    const p = bp(rec, 'act2autochess_equip_acarm119_global_buff');
    const a = bp(rec, 'act2autochess_equip_acarm119_ability');
    if (!p) return;
    const partner = partnerOf(p, battle);
    const win = num(p.duration, 20);
    const aspdMul = a ? num(a.attack_speed, 1) : 1, moveMul = a ? num(a.move_speed, 1) : 1;
    const auraKey = S.key('aura'), comboKey = S.key('combo');
    let until = -Infinity, combo = false, doomed = false;
    // (ON_SKILL_CAST_SUCCEED)
    S.on('skillSucceed', (c) => {
      if (c.unit !== u || !memberOf(battle, u, 'kazimierzShip')) return;
      until = battle.time + win;
      if (partner && carries(battle, u, partner) && c.skill && c.skill.isTimed) {
        combo = true;
        doomed = false;
        S.buff(u, { key: comboKey, mods: directMods({ atk: num(p.atk) }), flags: { undying: true } });
      }
    });
    S.on('skillEnd', (c) => {
      if (c.unit !== u || !combo) return;
      combo = false;
      battle.removeBuff(u, comboKey);
      if (doomed && c.reason !== 'death') {
        doomed = false;
        battle.after(0, () => { if (u.alive) battle.kill(u, null); });
      }
    });
    S.on('fatal', (c) => {
      if (c.unit === u && combo) doomed = true;   // whichever 不死 holds her up ([ex] only notes the hit)
    }, FATAL_PRIO.later);
    S.every(0.5, () => {
      if (battle.time >= until || !onField(u)) return;
      for (const e of battle.enemiesInKeys(u.rangeKeys, u, { canHitFly: true })) {
        S.buff(e, { key: auraKey, duration: 0.6, refresh: 'replace', mods: { aspd: -(1 - aspdMul) * num(e.base.aspd, 100), moveMul } });
      }
    }, { immediate: true });
  },
};
/**
 * The buffs each item-keyed behaviour reads from its record (content/coverage.js: `wrong` when the record has none).
 * @type {Readonly<Record<string, readonly string[]>>}
 */
const BY_ITEM_ASKS = Object.freeze({
  chess_item_5_03_e: Object.freeze([]),
  chess_item_6_05_e: Object.freeze([STEAM_BUFF]),
  chess_item_6_10_e: Object.freeze(['act2autochess_equip_acarm119_global_buff', 'act2autochess_equip_acarm119_ability']),
});
for (const k of new Set([...Object.keys(BY_ITEM), ...Object.keys(BY_ITEM_ASKS)])) {
  if (!BY_ITEM[k] || !BY_ITEM_ASKS[k]) throw new Error(`items/battle.js: ${k} needs both a behaviour and its asked buffs`);
}

/**
 * Does this record have a battle part? (stat buffs, buff-key behaviours, hammer specials, item-keyed behaviours; the
 * hammers of the scope's data)
 * @param {ItemRec | null | undefined} rec @param {DataScope} [scope]
 */
export function hasBattleEffect(rec, scope = null) {
  if (!rec || rec.itemType !== 'EQUIP') return false;
  const key = itemKeyOf(rec.id, scope);
  if (BY_ITEM[key] || hammerInfo(key, scope)) return true;
  return buffsOf(rec).some((b) => STAT_BUFFS.has(b.bbKey) || BY_BUFF[b.bbKey]);
}

// =====================================================================================================================
// grants

/**
 * One global buff `b` of item record `rec` on carrier `u`, registered on the item's scope `S`: a stat buff or an early behaviour.
 * @param {Battle} battle @param {Unit} u @param {OverrideEntry['b']} b @param {Scope} S @param {ItemRec} rec
 */
function applyItemBuff(battle, u, b, S, rec) {
  if (STAT_BUFFS.has(b.bbKey)) {
    const mods = statMods(b.p);
    if (mods) S.stat(`stat:${b.bbKey}`, mods);
    return;
  }
  const e = BY_BUFF[/** @type {string} */ (b.bbKey)]; // a null key finds no entry
  if (e && !e.late) e.run(battle, u, b.p, S, rec);
}

/**
 * The item global buffs whose per-unit buff keeps the client's override group (`[uc]globalbuffs.ab`: `disableOverride` 0,
 * `overrideType` DEFAULT, 공식 클라에서 확인): 萨尔贡浓茶's and 家族徽章's SP regeneration (buff `act1autochess_acarm050_global_buff`)
 * and 海沟实验体's fixed damage block (`[g]halfidle_block_fixed_damage`). The client's `Buff.OverrideGroup` queues the buffs of
 * one key on a unit and enables only the first one not finished — so an operator carrying two of them (two copies, or
 * 萨尔贡浓茶 with 家族徽章) gets the first one's value only, and the next one takes over when the first goes.
 */
const OVERRIDE_GROUPED = new Set(['act1autochess_equip_acarm050_global_buff', 'halfidle_block_fixed_damage']);

/**
 * Queue item buff `b` (scope `S`) in carrier `u`'s override group of its key: applied now if first, else when the ones before it go.
 * @param {Battle} battle @param {ItemRuntime} rt @param {Unit} u @param {OverrideEntry['b']} b @param {Scope} S @param {ItemRec} rec
 */
function joinOverrideGroup(battle, rt, u, b, S, rec) {
  const groups = rt.override || (rt.override = new Map());
  let byKey = groups.get(u);
  if (!byKey) { byKey = new Map(); groups.set(u, byKey); }
  let q = byKey.get(b.bbKey);
  if (!q) { q = []; byKey.set(b.bbKey, q); }
  const entry = { b, S, rec };
  q.push(entry);
  if (q.length === 1) applyItemBuff(battle, u, b, S, rec);
  S.onDispose(() => {
    const i = q.indexOf(entry);
    if (i < 0) return;
    q.splice(i, 1);
    if (i === 0 && q.length) applyItemBuff(battle, u, q[0].b, q[0].S, q[0].rec);
  });
}

/**
 * Install the battle effects of item `itemId` on `u`. A lent grant (lendItemEffects) names its own grant id and scope tag
 * (one per lender and item instance) and may keep only the buffs whose rune key `only` accepts.
 * Returns the grant `{ id, key, lent, dispose() }` or null when the item has no battle part (left).
 * @param {Battle} battle @param {Unit} u @param {string} itemId
 * @param {{ lent?: { gid: string, tag: string, lender: Unit, only?: ((key: string | null) => boolean) | null } | null }} [opts]
 * @returns {Grant | null}
 */
function installItem(battle, u, itemId, { lent = null } = {}) {
  // hasBattleEffect is false for a missing record
  const rec = /** @type {ItemRec} */ (itemRecord(itemId, battle));
  if (!isOp(u) || !hasBattleEffect(rec, battle)) return null;
  const only = lent && lent.only ? lent.only : null;
  const buffs = only ? buffsOf(rec).filter((b) => only(b.key)) : buffsOf(rec);
  const key = itemKeyOf(itemId, battle);
  const h = hammerInfo(key, battle);
  const hammer = h && (!only || buffs.some((b) => b.bbKey === h.bbKey)) ? h : null;
  const byItem = BY_ITEM[key] && (!only || BY_ITEM_ASKS[key].every((k) => buffs.some((b) => b.bbKey === k))) ? BY_ITEM[key] : null;
  if (only && !hammer && !byItem && !buffs.some((b) => STAT_BUFFS.has(b.bbKey) || BY_BUFF[/** @type {string} */ (b.bbKey)])) return null;
  const rt = runtime(battle);
  const gm = grantsOf(rt, u);
  const gid = lent ? lent.gid : `own:${itemId}:${gm.size}`;
  // a further copy of the same item (two advanced 源石溶剂 on one operator; upstream #902) installs under its own keys,
  // so every copy counts: the client's per-unit buffs of the item global buffs (battle/prefabs `[uc]globalbuffs.ab`,
  // 공식 클라에서 확인) all set `disableOverride` — no override group — but the two of OVERRIDE_GROUPED. Until 2026-11-07
  // the second copy's buffs replaced the first's. The first own copy keeps the plain tag; a lent one its lender's tag.
  const copies = lent ? 0 : [...gm.values()].filter((g) => !g.lent && g.id === itemId).length;
  const tag = lent ? lent.tag : copies ? `#${(rt.copySeq = (rt.copySeq || 0) + 1)}` : '';
  const S = new Scope(battle, u, `item:${itemId}${tag}`);
  S.late = !!lent && onField(u);
  const grant = /** @type {Grant} */ ({ gid, id: itemId, key, lent: !!lent, scope: S, timer: null, dispose: /** @type {() => void} */ (/** @type {unknown} */ (null)) });
  if (lent) grant.lender = lent.lender;
  grant.dispose = () => {
    if (S.disposed) return;
    S.dispose();
    if (grant.timer) grant.timer.cancel();
    if (gm.get(gid) === grant) gm.delete(gid);
  };
  gm.set(gid, grant);
  try {
    for (const b of buffs) {
      if (OVERRIDE_GROUPED.has(b.bbKey)) joinOverrideGroup(battle, rt, u, b, S, rec);
      else applyItemBuff(battle, u, b, S, rec);
    }
    if (hammer) {
      const h = addHammer(battle, u, hammer.type, /** @type {ItemParams} */ (bp(rec, hammer.bbKey)), true, S.late);
      S.onDispose(() => removeHammer(battle, u, h));
    }
    for (const b of buffs) { const e = BY_BUFF[b.bbKey]; if (e && e.late) e.run(battle, u, b.p, S, rec); }
    if (byItem) byItem(battle, u, rec, S, grant);
  } catch (e) {
    battle._handlerError?.(`item:${itemId}`, u, e);
  }
  return grant;
}

/** Battle install: every operator's equipped items. Nearly free when nobody carries equipment. @param {Battle} battle */
export function install(battle) {
  let any = false;
  for (const u of battle.allyUnits) if (u.kind === 'op' && itemsOf(u).length) { any = true; break; }
  if (!any) return;
  for (const u of battle.allyUnits) {
    if (u.kind !== 'op') continue;
    for (const id of itemsOf(u)) installItem(battle, u, id);
  }
}

/**
 * Lend `toUnit` the battle effects of the items `fromUnit` carries with tier ≤ maxTier for `duration` s — 萨尔贡 ×
 * 娜仁图亚 (bonds/nation/sargon.js) and 规程's 维多利亚 6 (bonds/nation/victoria.js). The client's AutoChessShareEquipEffect
 * makes, for every equipment instance the lender's card holds (two copies of one item: two), a new global buff of each
 * effect buff's prefab (`bbStr.key`) with the effect's blackboard (공식 클라에서 확인; docs/rules/sim.md 「같은 장비 둘은 둘 다
 * 효과가 있다」 「빌린 장비도 같다」): so each lender's each instance is its own grant here (`lend:<lender>:<n>:<item>`,
 * scope tag `@lend:<lender>#<n>`), stacking with the receiver's own copies and with another lender's as own copies do
 * (OVERRIDE_GROUPED still queue on one key). `keys`: the effect buffs' rune keys that are lent (萨尔贡's `_keyFilter`
 * [`env_gbuff_new_with_verify`] — 叙拉古正装's ability is not); null lends every buff. Lending again what this lender lent
 * this unit only sets its end to `duration` s from now. Returns the number of item instances lent (new + refreshed).
 * @param {Battle} battle @param {Unit} fromUnit @param {Unit} toUnit
 * @param {{ maxTier?: number, duration?: number, keys?: readonly string[] | null }} [opts]
 */
export function lendItemEffects(battle, fromUnit, toUnit, { maxTier = 5, duration = 60, keys = null } = {}) {
  if (!battle || !isOp(fromUnit) || !isOp(toUnit) || fromUnit === toUnit) return 0;
  if (!toUnit.alive || toUnit.removed) return 0;
  const dur = num(duration, 60);
  if (!(dur > 0)) return 0;
  const rt = runtime(battle);
  const gm = grantsOf(rt, toUnit);
  const only = keys ? (/** @type {string | null} */ k) => k != null && keys.includes(k) : null;
  let n = 0;
  const ids = itemsOf(fromUnit);
  for (let i = 0; i < ids.length; i++) {
    const id = ids[i];
    const rec = itemRecord(id, battle);
    if (!rec || num(rec.tier, 99) > maxTier || !hasBattleEffect(rec, battle)) continue;
    const gid = `lend:${fromUnit.id}:${i}:${id}`;
    /** @type {Grant | null | undefined} */
    let g = gm.get(gid);
    if (!g) g = installItem(battle, toUnit, id, { lent: { gid, tag: `@lend:${fromUnit.id}#${i}`, lender: fromUnit, only } });
    if (!g) continue;
    const grant = g;
    if (grant.timer) grant.timer.cancel();
    grant.until = battle.time + dur;
    grant.timer = battle.after(dur, () => grant.dispose());
    n++;
  }
  if (n) fxOn(battle, 'buff', toUnit, 'item:lend', 'lend', { from: fromUnit.id, n, duration: dur });
  return n;
}

/**
 * End now the item effects `fromUnit` lent `toUnit` (lendItemEffects) — when the lending buff ends before its time:
 * 萨尔贡 × 娜仁图亚's ON_BUFF_FINISH RemoveGlobalBuffByAlias, 规程's 维多利亚 6 ON_BUFF_DISABLE
 * AutoChessRemoveEquipEffectByAlias. What another unit lent stays. Returns the number ended.
 * @param {Battle | null | undefined} battle @param {Unit} fromUnit @param {Unit} toUnit
 */
export function endLentItems(battle, fromUnit, toUnit) {
  const gm = battle ? runtime(battle).grants.get(toUnit) : null;
  if (!gm) return 0;
  let n = 0;
  for (const g of [...gm.values()]) if (g.lent && g.lender === fromUnit) { g.dispose(); n++; }
  return n;
}

/** Active grants of a unit (tests / UI): [{ id, key, lent, until? }]. @param {Battle} battle @param {Unit} u */
export function itemGrants(battle, u) {
  const g = runtime(battle).grants.get(u);
  return g ? [...g.values()].map((x) => ({ id: x.id, key: x.key, lent: x.lent, until: x.until })) : [];
}

/** The blackboard numbers statMods reads: asked from statMods itself, so no second list has to follow it. */
const STAT_PARAMS = (() => {
  /** @type {Set<string>} */
  const read = new Set();
  statMods(new Proxy({}, { get: (_, k) => { read.add(String(k)); return 1; } }));
  return Object.freeze([...read]);
})();

/**
 * What this file acts on, by the record's data (content/coverage.js, the season coverage report): the stat buff keys and
 * the numbers they read, the buff-key behaviours, the item-keyed behaviours with the buffs each reads from its record, and the hammer of an
 * item key.
 */
export const HANDLED = Object.freeze({
  statBuffs: STAT_BUFFS,
  statParams: STAT_PARAMS,
  byBuff: Object.freeze(Object.keys(BY_BUFF)),
  byItem: BY_ITEM_ASKS,
  hammerOf: hammerInfo,
});
