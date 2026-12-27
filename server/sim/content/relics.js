// server/sim/content/relics.js — what the relics of a 临界 match do (feat, shared/ascensionRelics.js; docs/rules/sim.md
// 「임계의 유물」). A relic's effect is looked up by its id in one of two tables, or in both:
//   BATTLE_RELICS  id → (battle, holding) => void, at the start of every battle of the match that concerns its holder
//   PREP_RELICS    id → the prep-side handler object of server/match/effectsMeta.js (onRoundStart, onPrice, onSpend …),
//                  registered as `relic:<id>` and run for the players who hold the relic; onRelicTake runs once, for the
//                  relic just picked (Match.takeRelic)
// An effect reads its numbers from the relic's record (`relic.values`) and holds none of its own.
//
// A battle gets the relics in `flags.relics`, playerId → what the player holds, in pick order (Match.relicFlags,
// server/match/match/ascension.js); no flag: nobody holds one, or not a 临界 match. It lists the players whose boards are on
// the field, and in 联防 also the players whose leaks are fought: what a relic does to enemies follows the enemy's
// `sourcePlayerId` there (maintainer decision 2026-12-23), so a holder may have no board on the field (`player` null).
// Every relic of the table has a handler (test/content/ascension_relics.test.js).
//
// What its 集成战略 original shows (docs/rules/fx.md 「임계 유물의 이펙트」): an effect that stays, by a status (showsOn, or the relic's own buff, `visible`); one of a
// moment, by the prefab's name (support tplFx) where the original's graph has it — before the damage for a buff's own
// (overrideEffectKey), after it for a CreateEffect node behind the damage.

import { ascensionRelic } from '../../../shared/ascensionRelics.js';
import { atRootTile } from '../body.js';
import { ATK_DOWN } from '../buffs.js';
import { BUFF_PRIO, COLS, FATAL_PRIO, TICK } from '../constants.js';
import { MISS_PRIORITY, hasHp, isHpLoss, onAttackOrSkill, rollAttackMiss } from '../damage.js';
import { hypot } from '../detmath.js';
import { ENEMY_RECORD, PROF_BITS, absoluteRangeKeys, canTargetEnemy, missesGlobalBuffs } from '../targeting.js';
import { N8, activeBondIds, bondLayers, bondMembers, directMods, isCoreBond, isGroundOp, isOp, onField, passiveBuff, playerOps, tierOf, tplFx } from './support/index.js';
/** @import { HitEv, DamagedEv } from './support/index.js' */
/** @import { Battle } from '../Battle.js' */
/** @import { DamageInfo } from '../damage.js' */
/** @import { Unit } from '../units.js' */
/** @import { Buff } from '../battle/status.js' */
/** @import { PlayerResult } from '../battle/lifecycle.js' */
/** @import { MetaRegistry, MetaHandlers, MetaCtx } from '../../match/effectsMeta.js' */
/** @import { PlayerState } from '../../match/PlayerState.js' */
/** @import { AscensionRelic } from '../../../shared/ascensionRelics.js' */

/**
 * A relic as its holder has it (PlayerState.relics): its id and the round of its pick, plus whatever the match counts
 * for it — plain JSON values, since a battle spec crosses the wire.
 * @typedef {{ id: string, round: number, [count: string]: unknown }} HeldRelic
 * @typedef {{ playerId: string, player: Battle['players'][number] | null, relic: AscensionRelic, held: HeldRelic }} Holding
 */

/** The numbers of the relic whose prep-side handler runs. @param {MetaCtx} ctx */
const valuesOf = (ctx) => /** @type {AscensionRelic} */ (ctx.source.relic).values;
/** The holder's record of that relic, where a handler keeps its count. @param {MetaCtx} ctx */
const heldOf = (ctx) => /** @type {HeldRelic} */ (ctx.source.held);
const count = (/** @type {unknown} */ n) => Math.max(0, Math.trunc(Number(n) || 0));

/**
 * What a relic adds to the operator's own numbers, as ratios. 集成战略 writes these into the character before the battle:
 * its number × (1 + the sum of every relic's), so they add up with each other, multiply with the percentages of the
 * battle and leave alone what the battle adds as a fixed amount — the base attribute's own factor, units.js `*BaseMul` (the relic keys `char_attribute_mul`, `layer_…`, `…_random_target_…`, `…_specific_target_…`, `char_squad_…`;
 * official client).
 * @typedef {{ atk?: number, def?: number, hp?: number, res?: number, redeploy?: number }} OwnRatios
 * @typedef {{ own?: OwnRatios, [mod: string]: number | OwnRatios | undefined }} RelicMods the buff's modifiers, and `own`
 */
/** @type {ReadonlyArray<[keyof OwnRatios, string]>} */
const OWN_MULS = [['atk', 'atkBaseMul'], ['def', 'defBaseMul'], ['hp', 'hpBaseMul'], ['res', 'resBaseMul'], ['redeploy', 'redeployMul']];
/** The buff the sum is in: one per operator, whatever relics it is from. */
const OWN_BUFF = 'relic:own';
/** operator → relic id → its ratios. @type {WeakMap<Unit, Map<string, OwnRatios>>} */
const OWN = new WeakMap();
/** @param {Battle} battle @param {Unit} u @param {string} id @param {OwnRatios} ratios */
function ownRatios(battle, u, id, ratios) {
  const parts = OWN.get(u) ?? new Map();
  OWN.set(u, parts.set(id, ratios));
  /** @type {Record<string, number>} */
  const mods = {};
  for (const [k, mul] of OWN_MULS) {
    let sum = 0;
    for (const part of parts.values()) sum += part[k] ?? 0;
    if (sum) mods[mul] = Math.max(0, 1 + sum);
  }
  passiveBuff(battle, u, OWN_BUFF, mods);
}

/**
 * What the relic gives operators of the holder, the whole battle (knocked out and redeployed too): `own` in the buff all
 * relics share, the rest in the relic's own.
 * @param {Battle} battle @param {Holding} h @param {readonly Unit[]} ops @param {RelicMods | null} mods @param {Parameters<typeof passiveBuff>[4]} [extra]
 */
function buffOps(battle, h, ops, mods, extra) {
  const { own, ...rest } = mods ?? {};
  for (const u of ops) {
    if (own) ownRatios(battle, u, h.relic.id, own);
    if (!own || extra || Object.keys(rest).length) passiveBuff(battle, u, `relic:${h.relic.id}`, mods && rest, extra);
  }
}

/**
 * A unit a relic of 我方单位 reaches with a number written before the battle or an ability of the unit's own: an operator or a
 * summon — the client's selector without a profession is the mask 767, the operators and the summons (no device). [ASSUMED·자료 없음: not an ally of an enemy's
 * record (“炎佑”, the walking ones: this mode's 盟约 bring them, 集成战略 has none)]
 * @param {Unit} u
 */
const isUnit = (u) => u.kind === 'op' || (u.kind === 'token' && !ENEMY_RECORD.test(u.defId));
/** One its global buffs and auras reach: their `targetCategory` 1 leaves out a summon of the category TRAP_OR_ITEM (data `trapCategory`), or of it as it was born (樱桃三号's 残骸). @param {Unit} u */
const takesBuff = (u) => isUnit(u) && !u.def?.raw?.trapCategory && !missesGlobalBuffs(u);
/**
 * … not yet: a RallyPoint summon (狼群, 流形, 樱桃三号) is of that category too until the switch its deployment starts with
 * ends; it takes the global buffs as it stands up (hook `rejoin`). Known once its kit's `deploy` handlers ran (AFTER_KIT).
 * @param {Unit} u
 */
const switching = (u) => u.kind === 'token' && takesBuff(u) && !!u.s.flags.trapCategory;
/** Did a RallyPoint summon fall into its 战术点形态 — off the field, its tile kept: no death for the client (SwitchRallyPointCategory)? Asked AFTER_KIT. @param {Unit} u */
const waitsOnTile = (u) => u.kind === 'token' && !u.alive && !u.removed;
/** The priority of a `deploy` / `death` handler that reads what the summon's kit did with it (0 and -10 there). */
const AFTER_KIT = -20;
/** … of one deploy class (`selector.buildable`): the character's `position`, not its tile — 'ALL' (a summon for both kinds of tile) is neither. */
const isMeleeUnit = (/** @type {Unit} */ u) => takesBuff(u) && u.def?.position === 'MELEE';
const isRangedUnit = (/** @type {Unit} */ u) => takesBuff(u) && u.def?.position === 'RANGED';
/**
 * `give(unit)` once for every unit of the holder's that `who` takes: those the battle begins with, and a summon made later
 * as it is first deployed, before what else its deployment sets off.
 * @param {Battle} battle @param {Holding} h @param {(u: Unit) => boolean} who @param {(u: Unit) => void} give
 */
function eachUnit(battle, h, who, give) {
  /** @type {WeakSet<Unit>} */
  const seen = new WeakSet();
  const read = (/** @type {Unit} */ u) => {
    if (u.ownerId !== h.playerId || seen.has(u) || !who(u)) return;
    seen.add(u);
    give(u);
  };
  for (const u of battle.allyUnits) read(u);
  battle.on('deploy', ({ unit }) => read(unit), { priority: 200 });
}

/**
 * eachUnit for what a global buff gives: `give(unit)` anew too whenever the unit takes its global buffs again
 * (Battle.rejoinGlobalBuffs); a summon has nothing of it while it is `switching`.
 * @param {Battle} battle @param {Holding} h @param {(u: Unit) => boolean} who @param {(u: Unit) => void} give
 */
function eachTaker(battle, h, who, give) {
  /** @type {WeakSet<Unit>} */
  const mine = new WeakSet();
  eachUnit(battle, h, who, (u) => { mine.add(u); give(u); });
  battle.on('deploy', ({ unit }) => { if (mine.has(unit) && switching(unit)) battle.removeBuff(unit, `relic:${h.relic.id}`); }, { priority: AFTER_KIT });
  battle.on('rejoin', ({ unit }) => { if (mine.has(unit)) give(unit); });
}

/** ASPD for every unit of the holder. @param {Battle} battle @param {Holding} h @param {number} aspd */
function aspdForAll(battle, h, aspd) {
  if (aspd > 0) eachUnit(battle, h, isUnit, (u) => buffOps(battle, h, [u], { aspd }));
}

/** @typedef {AscensionRelic['values']} Values */
/** Every operator of the holder gets `mods(values)`. @param {(v: Values) => RelicMods} mods */
const allOps = (mods) => (/** @type {Battle} */ battle, /** @type {Holding} */ h) => buffOps(battle, h, playerOps(battle, h.playerId), mods(h.relic.values));
/** Its melee operators do. @param {(v: Values) => RelicMods} mods */
const meleeOps = (mods) => (/** @type {Battle} */ battle, /** @type {Holding} */ h) =>
  buffOps(battle, h, playerOps(battle, h.playerId).filter(isGroundOp), mods(h.relic.values));
/** Every unit of the holder gets `mods(values)`, a number written before the battle. @param {(v: Values) => RelicMods} mods */
const allUnits = (mods) => (/** @type {Battle} */ battle, /** @type {Holding} */ h) => eachUnit(battle, h, isUnit, (u) => buffOps(battle, h, [u], mods(h.relic.values)));
/** Every unit that `who` takes does, by a global buff. @param {(v: Values) => RelicMods} mods @param {(u: Unit) => boolean} [who] */
const allTakers = (mods, who = takesBuff) => (/** @type {Battle} */ battle, /** @type {Holding} */ h) => eachTaker(battle, h, who, (u) => buffOps(battle, h, [u], mods(h.relic.values)));
/**
 * Every operator (`who`: unit) of the holder gets `mods(values, n)`, n = `howMany(ops, battle, h)` of its board as the battle starts:
 * an operator knocked out later still counts (残弩-连珠: maintainer decision 2026-12-13; 老蒲扇: the official client counts
 * the squad once, before the battle).
 * @param {(ops: readonly Unit[], battle: Battle, h: Holding) => number} howMany @param {(v: Values, n: number) => RelicMods} mods @param {(u: Unit) => boolean} [who]
 */
const perOps = (howMany, mods, who = isOp) => (/** @type {Battle} */ battle, /** @type {Holding} */ h) => {
  const ops = playerOps(battle, h.playerId), v = h.relic.values, n = Math.min(v.max ?? Infinity, howMany(ops, battle, h));
  if (n > 0) (who === isOp ? eachUnit : eachTaker)(battle, h, who, (u) => buffOps(battle, h, [u], mods(v, n)));
};
/**
 * The relic's effect as its 集成战略 original has it (docs/rules/fx.md 「임계 유물의 이펙트」): on the operators `wears` takes, made anew
 * at each deployment and there until the operator leaves the field — a buff without a number, sent as the status
 * `relic:<id>:shown` (render/fxstatus.js KEY_FX). Not made before the battle: a client's view of it starts with the first tick.
 * @param {Battle} battle @param {Holding} h @param {(u: Unit) => boolean} wears @param {string[]} [events]
 */
function showsOn(battle, h, wears, events = ['deploy']) {
  for (const ev of events) battle.on(ev, (/** @type {{ unit: Unit }} */ { unit }) => { if (wears(unit)) battle.addBuff(unit, { key: `relic:${h.relic.id}:shown`, visible: true }); });
}
/** One operator of the holder, drawn anew in every battle, gets `mods` and wears the relic's effect; returns it, null on an empty board. @param {(v: Values, battle: Battle, h: Holding, unit: Unit) => RelicMods} mods */
const randomOp = (mods) => (/** @type {Battle} */ battle, /** @type {Holding} */ h) => {
  const ops = playerOps(battle, h.playerId);
  if (!ops.length) return null;
  const unit = battle.rng.pick(ops);
  buffOps(battle, h, [unit], mods(h.relic.values, battle, h, unit));
  showsOn(battle, h, (u) => u === unit);
  return unit;
};
/**
 * The relics a player is not offered because they would do nothing for that player (maintainer decision 2026-12-24):
 * id → true when it is so. 维多利亚“废铁”勋章: no level left to buy.
 * @type {Readonly<Record<string, (p: { shopLevel: number, maxShopLevel: number }) => boolean>>}
 */
export const RELIC_USELESS = Object.freeze({
  rogue_1_relic_r33: ({ shopLevel, maxShopLevel }) => shopLevel >= maxShopLevel,
});

/** “刀舞” / 凝冰砥石 / 生还者合约: which operator is not known before the battle — the stats preview leaves them out (Match.relicFlags). */
export const RANDOM_RELICS = ['rogue_1_relic_m10', 'rogue_3_relic_fight_8', 'rogue_2_relic_fight_158'];

/** Of a player's bond states the active core bond with the most layers (ties: data order), null for none. @param {Record<string, { active?: boolean, layers?: number }> | null | undefined} bonds @param {Parameters<typeof isCoreBond>[1]} scope */
const topCoreOf = (bonds, scope) => Object.keys(bonds ?? {}).filter((id) => bonds?.[id]?.active && isCoreBond(id, scope))
  .reduce((/** @type {string | null} */ best, id) => (best === null || (bonds?.[id].layers ?? 0) > (bonds?.[best].layers ?? 0) ? id : best), null);
/** The holder's. @param {Battle} battle @param {string} pid */
const topCoreBond = (battle, pid) => topCoreOf(battle.getPlayer(pid)?.bonds, battle);

/**
 * A relic whose modifiers follow the state of each operator (`who`: unit) of the holder: `mods(values, x)` while `state(unit,
 * values, battle)` = x is not 0 (a condition: true), read as it is deployed, as the battle starts and at the end of every
 * tick. A unit off the field has none.
 * `every`: the state is read every so many seconds of the unit's own deployment instead, the first time one period after
 * it and at most once a tick (the buff's `triggerInterval` with `waitFirstTriggerInterval`, official client: the timer
 * starts at a full period, is run down once a tick and adds a period as it fires), so a unit just deployed has none — a
 * 【移动】 is a new character with new buffs too. The timer is a buff on the unit: it runs in the unit's own ticks alone
 * (official client: `BuffContainer.Tick` in `Entity.OnTick`), and one deployed during or after a tick's units has its
 * first in the next tick.
 * The stats preview, a battle that is started and never stepped, asks for a reading at once (hook `statsPreview`,
 * Match._unitStatsOf): the units as they are deployed, at full HP (maintainer decision 2026-12-25).
 * `rejoin`: a global buff, which starts over where the unit takes the global buffs anew (Battle.rejoinGlobalBuffs).
 * @param {(u: Unit, v: Values, battle: Battle) => number | boolean} state @param {(v: Values, x: number) => Record<string, number>} mods @param {(u: Unit) => boolean} [who]
 * @param {{ every?: number, rejoin?: boolean }} [timer]
 */
const following = (state, mods, who = isOp, { every = 0, rejoin = false } = {}) => (/** @type {Battle} */ battle, /** @type {Holding} */ h) => {
  const v = h.relic.values;
  /** @type {Map<Unit, number>} */
  const now = new Map();
  eachUnit(battle, h, who, (u) => { now.set(u, 0); });
  const set = (/** @type {Unit} */ u, /** @type {number} */ x) => {
    if (x === now.get(u)) return;
    now.set(u, x);
    if (x) buffOps(battle, h, [u], mods(v, x));
    else battle.removeBuff(u, `relic:${h.relic.id}`);
  };
  const read = (/** @type {Unit} */ u) => set(u, onField(u) ? Number(state(u, v, battle)) : 0);
  const all = () => { for (const u of now.keys()) read(u); };
  battle.on('statsPreview', all);
  if (!(every > 0)) {
    battle.on('deploy', ({ unit }) => { if (now.has(unit)) read(unit); });
    battle.on('battleStart', all);
    battle.on('tick', all);
    return;
  }
  const anew = (/** @type {{ unit: Unit }} */ { unit: u }) => {
    if (!now.has(u)) return;
    set(u, 0);
    battle.addBuff(u, { key: `relic:${h.relic.id}:read`, refresh: 'replace', interval: every, onTick: () => read(u) });
  };
  battle.on('deploy', anew);
  if (rejoin) battle.on('rejoin', anew);
  battle.on('tick', () => { for (const u of now.keys()) if (!onField(u)) set(u, 0); });
};
/** The seconds between two readings of the HP by the relics that follow it (their buffs' `triggerInterval`). */
const HP_READ = 0.25;
/** An operator or any summon, one of an enemy's record too: whom 锈刃-遗世独立 counts (AdjacentAllyToggleChecker: every unit of the side); 虚实线团's aura leaves out TRAP_OR_ITEM. [ASSUMED·자료 없음: not this mode's stage devices, which nobody owns] @param {Unit} u */
const isAnyone = (u) => u.kind === 'op' || u.kind === 'token';
/** How many others that `who` takes, whoever's, stand on the 4 (`diagonals`: 8) tiles around `u`. @param {Battle} battle @param {Unit} u @param {(a: Unit) => boolean} who @param {boolean} [diagonals] */
const around = (battle, u, who, diagonals = false) => battle.allyUnits.filter((a) => {
  const r = Math.abs(a.tileR - u.tileR), c = Math.abs(a.tileC - u.tileC);
  return a !== u && who(a) && onField(a) && (diagonals ? Math.max(r, c) === 1 : r + c === 1);
}).length;
/** Whether the skill has its effect (the client's `BasicSkill.isAffecting`): a passive skill is never cast and has none, but for one the kit marks (`affecting`, skills.js). @param {Unit} u */
const skillAffects = ({ skill }) => !!skill?.active && (skill.kind !== 'passive' || !!skill.spec.affecting);
/** 0 at full HP … 1 at the share `v.hp` of it and below, linear. @param {Unit} u @param {Values} v */
const hpLost = (u, v) => Math.max(0, Math.min(1, (1 - u.hpRatio) / (1 - v.hp)));

/** Is the tile of the enemy's position in the operator's range now (CheckUnitRootTileInTargetAttackRange: not its body)? @param {Unit} u @param {Unit} e */
const rootInRange = (u, e) => [...(u.rangeKeySet ?? [])].some((k) => atRootTile(e, Math.floor(k / COLS), k % COLS));

/** `fn(ev, values)` for every hit of an enemy on a unit of the holder's (元素损伤 is none), after what changes the hit's type. @param {(ev: HitEv & { source: Unit }, v: Values) => void} fn */
const hitByEnemy = (fn) => (/** @type {Battle} */ battle, /** @type {Holding} */ h) => {
  battle.on('hit', (ev) => {
    if (ev.source?.side === 'enemy' && ev.target.side === 'ally' && ev.target.ownerId === h.playerId) fn(/** @type {HitEv & { source: Unit }} */ (ev), h.relic.values);
  }, { priority: -100 });
};

/**
 * “Damage dealt +x %”: every hit of a unit of the holder's that `who` takes, of any type (元素损伤 is none), × what
 * `scale(unit, target, values, type)` gives (the client's DamageScale nodes on the calculated damage), after what changes the hit's type.
 * `out`: the buff is on the unit (ON_OUTPUT_DAMAGE), so a hit the target cancels is scaled too, and `scale` is asked for it.
 * @param {(u: Unit) => boolean} who @param {(u: Unit, target: Unit, v: Values, type: string) => number} scale @param {boolean} [out]
 */
const dealtBy = (who, scale, out = false) => (/** @type {Battle} */ battle, /** @type {Holding} */ h) => {
  battle.on('hit', ({ source: u, target, dmg }) => {
    if (u?.side === 'ally' && u.ownerId === h.playerId && who(u) && (out || !dmg.cancel)) dmg.mul *= scale(u, target, h.relic.values, dmg.type);
  }, { priority: -100, calc: out });
};
/**
 * … to an enemy, by the distance of the two positions as it lands: `share(tiles, values)`, 0 … 1, of `values.dmg` (DamageScaleBaseOnDistance).
 * The buff is on the enemies and asks for the side of the source alone, so a summon of any category deals more.
 * @param {(d: number, v: Values) => number} share
 */
const dealtByDistance = (share) => dealtBy(isUnit, (u, e, v) => (e.side === 'enemy' ? 1 + v.dmg * Math.max(0, Math.min(1, share(hypot(e.x - u.x, e.y - u.y), v))) : 1));
/**
 * 黑夜披肩 / 红日冠冕: × `values.dmg` for the first hit of each operator on each enemy, dodged, stopped by a shield or on a 无敌 / 沉睡 one too (buff
 * template rogue_6_char_first_damage, ON_OUTPUT_DAMAGE: the mark is put on as the damage goes out, by its source — a new deployment is another one).
 * @param {(u: Unit) => boolean} who
 */
const firstHit = (who) => (/** @type {Battle} */ battle, /** @type {Holding} */ h) => {
  /** @type {WeakMap<Unit, WeakSet<Unit>>} */
  const marks = new WeakMap();
  battle.on('deploy', ({ unit }) => { marks.delete(unit); });
  dealtBy(who, (u, e, v) => {
    if (e.side !== 'enemy') return 1;
    const met = marks.get(u) ?? new WeakSet();
    if (met.has(e)) return 1;
    marks.set(u, met.add(e));
    return v.dmg;
  }, true)(battle, h);
};
const isPhysOrArts = (/** @type {string} */ type) => type === 'phys' || type === 'arts';

/** The relic's buff on one operator for `values.t` seconds from now, anew each time. @param {Battle} battle @param {Holding} h @param {Unit} u @param {Record<string, number> | null} mods @param {{ key?: string, shield?: number, shieldType?: string[], visible?: boolean }} [extra] `visible`: one whose original shows an effect (KEY_FX) */
const forAWhile = (battle, h, u, mods, extra) => { battle.addBuff(u, { key: `relic:${h.relic.id}:for`, mods, duration: h.relic.values.t, refresh: 'replace', ...extra }); };
/** The relic's 屏障 / 护盾 on one operator, anew each time: until it is spent or the operator leaves the field. @param {Battle} battle @param {Holding} h @param {Unit} u @param {{ shield?: number, shieldHits?: number, visible?: boolean }} what */
const guard = (battle, h, u, what) => { battle.addBuff(u, { key: `relic:${h.relic.id}`, refresh: 'replace', ...what }); };
/** The size of the relic's 屏障 on an operator: `values.shield` of its max HP now. @param {Holding} h @param {Unit} u */
const barrierOf = (h, u) => u.s.maxHp * h.relic.values.shield;
/** `fn(operator, battle, holding)` for every deployment of an operator of the holder's: the opening one, a redeployment, a 突袭 jump (maintainer decision 2026-12-22), a 【移动】 — and whenever it takes its global buffs again (`rejoin`: each user starts with its global buff). `who`: other units than operators, a summon once it is not `switching`. @param {(u: Unit, battle: Battle, h: Holding) => void} fn @param {(u: Unit) => boolean} [who] */
const onDeploy = (fn, who = isOp) => (/** @type {Battle} */ battle, /** @type {Holding} */ h) => {
  const run = (/** @type {Unit} */ u) => { if (who(u) && u.ownerId === h.playerId) fn(u, battle, h); };
  battle.on('deploy', ({ unit }) => { if (!switching(unit)) run(unit); }, { priority: who === isOp ? 0 : AFTER_KIT });
  battle.on('rejoin', ({ unit }) => run(unit));
};
/** 疗养体验卡 / 疗养特供卡 */
const deployAspd = onDeploy((u, battle, h) => forAWhile(battle, h, u, { aspd: h.relic.values.aspd }));
/** How often 捕鳞蓑 looks at the blocking (s): the `triggerInterval` of its global buff (rogue_2_camouflage). */
const BLOCK_CHECK = 0.2;
/** How often 染血辞典 looks at the HP (s): the `triggerInterval` of its global buff (rogue_6_shield_hp_ratio). */
const HP_CHECK = 0.1;
/** 活木甲 / “庇护”: once the opening deployment is done. @param {(u: Unit) => boolean} who */
const startBarrier = (who) => (/** @type {Battle} */ battle, /** @type {Holding} */ h) => {
  const give = (/** @type {Unit} */ u) => guard(battle, h, u, { shield: barrierOf(h, u) });
  /** The summons still `switching` then: as they stand up. @type {WeakSet<Unit>} */
  const late = new WeakSet();
  battle.on('battleStart', () => {
    for (const u of battle.allyUnits) if (u.ownerId === h.playerId && who(u) && onField(u)) { if (switching(u)) late.add(u); else give(u); }
  });
  battle.on('rejoin', ({ unit }) => { if (late.delete(unit)) give(unit); });
};
/** `fn(operator)` whenever the cast of an operator of the holder's skill starts (ON_SKILL_START), before it does anything: its own hit has what `fn` gives. A skill cast by the deployment itself (AppearSkill) counts. @param {Battle} battle @param {Holding} h @param {(u: Unit) => void} fn */
const onSkill = (battle, h, fn) => { battle.on('skillCast', ({ unit }) => { if (isOp(unit) && unit.ownerId === h.playerId) fn(unit); }); };
/** `fn(operator)` for every enemy an operator of the holder's knocks out; what its summons knock out is theirs. @param {Battle} battle @param {Holding} h @param {(u: Unit) => void} fn */
const onKnockOut = (battle, h, fn) => {
  battle.on('death', ({ unit, reason, killer }) => { if (unit.side === 'enemy' && reason === 'killed' && killer && isOp(killer) && killer.ownerId === h.playerId) fn(killer); });
};
/** `fn(operator, ev, values)` for every hit and element damage an operator of the holder's takes, one a shield stopped too (amount 0); a loss of HP is none. A dodged or cancelled hit: onVoid. @param {(u: Unit, ev: DamagedEv, v: Values) => void} fn */
const onHurt = (fn) => (/** @type {Battle} */ battle, /** @type {Holding} */ h) => {
  battle.on('damaged', (ev) => { if (isOp(ev.target) && ev.target.ownerId === h.playerId && !isHpLoss(ev.dmg)) fn(ev.target, ev, h.relic.values); });
};
/** `fn(operator)` for every hit an operator of the holder's dodges or takes none of: ON_TAKE_DAMAGE runs for a cancelled one too (damage.js voided). @param {Battle} battle @param {Holding} h @param {(u: Unit) => void} fn */
const onVoid = (battle, h, fn) => {
  battle.on('voidHit', (/** @type {HitEv} */ { target }) => { if (isOp(target) && target.ownerId === h.playerId) fn(target); });
};
/** 绿叶菜罐头 / 叙拉古人的愤怒 */
const SKILL_ATK = ['rogue_1_relic_q29', 'rogue_1_relic_q31'];
/**
 * … : final ATK, for the second the skill goes off. A cast within that second finishes the relic's buff and makes a new one
 * (atk_up_on_skill_start: FinishDerivedBuff, CreateBuff): the effect starts over (fx 'stacks', render/fxstatus.js RENEWED),
 * unless the other relic's buff holds it meanwhile (one effect of a name on a unit).
 * @param {Battle} battle @param {Holding} h
 */
const skillAtk = (battle, h) => onSkill(battle, h, (u) => {
  const on = SKILL_ATK.filter((id) => u.findBuff(`relic:${id}:for`));
  forAWhile(battle, h, u, { atkMul: 1 + h.relic.values.atkFinal }, { visible: true });
  if (on.length === 1 && on[0] === h.relic.id) battle.fx('stacks', { x: u.x, y: u.y, id: u.id, buff: `relic:${h.relic.id}:for`, n: Math.round(battle.time / TICK) });
});
/**
 * 《拳经三问》 / 修习雷针: a step of `mods(values)` a cast, up to `values.max` — a buff of the operator's own, gone as it leaves the
 * field (atk_up_on_skill_start[stacked], rogue_2_sp_recovery_up[stack]: ON_SKILL_START, STACK). `shows`: the original has an
 * effect, another one at the most steps (render/fxstatus.js STACK_FX, by the fx 'stacks').
 * @param {(v: Values) => Record<string, number>} mods @param {boolean} [shows]
 */
const skillStack = (mods, shows = false) => (/** @type {Battle} */ battle, /** @type {Holding} */ h) => {
  const v = h.relic.values, key = `relic:${h.relic.id}`;
  onSkill(battle, h, (u) => {
    const was = /** @type {Buff | null | undefined} */ (u.findBuff(key))?.stacks ?? 0;
    const n = battle.addBuff(u, { key, refresh: 'stack', stacks: 1, maxStacks: v.max, mods: mods(v), visible: shows })?.stacks ?? 0;
    if (shows && n !== was) battle.fx('stacks', { x: u.x, y: u.y, id: u.id, buff: key, n, max: v.max });
  });
  battle.on('rejoin', ({ unit }) => { battle.removeBuff(unit, key); }); // (烛煌's fall ends it too: ClearAllBuffs)
};
/**
 * 黄金平原 / 第一法则: as a skill of an operator's ends (ON_SKILL_FINISH: an instant one as its cast is over), a forced gift —
 * whatever holds the SP recovery, a skill of any SP type (rogue_6_sp_skill_end: ModifySp with `_forceFlag`, `_spMask` ALL).
 * Each relic has its buff, so both give. An operator knocked out with its skill on has left (as 迅捷).
 * @param {Battle} battle @param {Holding} h
 */
const skillEndSp = (battle, h) => {
  battle.on('skillEnd', (/** @type {{ unit: Unit, reason?: string }} */ { unit: u, reason }) => {
    if (isOp(u) && u.ownerId === h.playerId && reason !== 'death' && u.alive) u.skill?.gainSp(h.relic.values.sp, 'relic', false, { ignoreLock: true });
  });
};
/** 设计师量尺 / “法术杀手”: a dodge of its own, and ATK after any dodge — one buff for both relics (`rogue_2_attr_up[evade]`, overridden by its key). @param {'dodgePhys' | 'dodgeArts'} dodge */
const dodgeAtk = (dodge) => (/** @type {Battle} */ battle, /** @type {Holding} */ h) => {
  const v = h.relic.values;
  eachTaker(battle, h, takesBuff, (u) => buffOps(battle, h, [u], { [dodge]: v.dodge }));
  battle.on('dodge', (/** @type {{ target: Unit }} */ { target }) => { if (takesBuff(target) && target.ownerId === h.playerId) forAWhile(battle, h, target, directMods({ atk: v.atk }), { key: 'relic:evade', visible: true }); });
};
/** What the holder's operators knocked out in a battle of theirs, by its result. @param {unknown} result */
const opKills = (result) => (/** @type {Partial<PlayerResult> | null | undefined} */ (result)?.unitStats ?? []).reduce((n, u) => n + (u.kind === 'op' ? count(u.kills) : 0), 0);
/** 仇名录, whose knock-outs are counted through the match (PREP_RELICS, battleHeld). */
const GRUDGES = 'rogue_6_relic_artifact_7';
/** … and from how many on its effect shows (its global buff's `stack_layer_effect`, official client). */
const GRUDGES_SHOWN = 500;
const isRangedOp = (/** @type {Unit} */ u) => isOp(u) && !isGroundOp(u);
/** Did the unit's exit run ON_OWNER_KILLED: a knock-out, or an exit that is a death (Battle.retreat `dying`)? @param {{ reason: string, dying?: boolean }} ev */
const isDeath = ({ reason, dying }) => reason === 'killed' || !!dying;
/** Does the unit have one of these statuses itself (a flag such as `stun` is up for others too)? @param {Unit} u @param {string[]} keys */
const hasStatus = (u, ...keys) => /** @type {Buff[]} */ (u.buffs).some((x) => keys.includes(x.status ?? ''));
/** A leader (领袖), outside the leaders' rounds too. @param {Unit} e */
const isLeader = (e) => e.isBoss || e.def?.rank === 'BOSS';
/** Every enemy is taken, the flying ones too. */
const ANY = Object.freeze({ canHitFly: true });
/** The relics whose fixed damage grows with the layers of the holder's top core bond. */
const LAYER_RELICS = ['rogue_1_relic_q24', 'rogue_1_relic_q25', 'rogue_2_relic_fight_126'];
/** `values.dmg` + `values.layer` of it per layer now; in 联防 a holder without a board has the layers of its last (battleHeld). @param {Battle} battle @param {Holding} h */
const layeredDamage = (battle, { playerId, player, relic: { values: v }, held }) => {
  const bond = player ? topCoreBond(battle, playerId) : null;
  return v.dmg * (1 + v.layer * (player ? (bond ? bondLayers(battle, playerId, bond) : 0) : count(held.layers)));
};
/** What 扼喉之手 deals (`damage` of the collectible's buff). */
const EXECUTION = 999999;

/**
 * 悬丝傀儡 / “童趣玩偶”: a look a second from the enemy's spawn on; 晕眩 / 冻结 / 束缚 themselves (STUNNED, FROZEN, UNMOVABLE), not
 * 沉睡 or 浮空, which hold flags.stun here too. Each relic has its buff (the global buff's `disableOverride`), so both deal theirs.
 * @param {Battle} battle @param {Holding} h
 */
const statusDamage = (battle, h) => onEnemies(battle, h, (e) => {
  passiveBuff(battle, e, enemyKey(h), null, {
    interval: 1,
    onTick: () => {
      if (!hasStatus(e, 'stun', 'freeze', 'bind')) return;
      // (a cancelled damage ends the graph before its CreateEffect)
      if (battle.dealDamage(null, e, { amount: layeredDamage(battle, h), type: 'arts', sourceless: true, ignoreSelect: true, tags: ['dot', 'relic:doll'] }) > 0) tplFx(battle, e, 'relic_1_q20_attack_01_hit', e);
    },
  });
});

const maxHp = allUnits((v) => ({ own: { hp: v.hp } }));
const def = allUnits((v) => ({ own: { def: v.def } }));
const spRecovery = allTakers((v) => ({ spRecoveryFlat: v.sp })); // read by the skills that recover SP over time alone
const regen = allUnits((v) => ({ hpRegenRatio: v.regen }));
/** 皇帝的恩宠 … 损坏的左轮弹巢: the units of one position (`char_attribute_mul` with `selector.buildable`), written before the battle — TRAP_OR_ITEM too. @param {string} position */
const atkOf = (position) => (/** @type {Battle} */ battle, /** @type {Holding} */ h) =>
  eachUnit(battle, h, (u) => isUnit(u) && u.def?.position === position, (u) => buffOps(battle, h, [u], { own: { atk: h.relic.values.atk } }));
const meleeAtk = atkOf('MELEE'), rangedAtk = atkOf('RANGED');

/**
 * Runs `apply(enemy, share)` on every enemy the holder's relics weaken, as it spawns — before its own content reads its
 * numbers (content/enemies.js, priority 100). `share` scales what the relic does (partOf; an addend is multiplied by it;
 * maintainer decision 2026-12-23): in 联防 1 for the enemies the holder let through, none for the others; elsewhere one
 * player's part of the field, so two holders of one relic have its effect once and one of two half of it. A device or a
 * token on the enemies' side is no enemy (its record is not in data/enemies.json): the round's enemy effects do not reach
 * it either.
 * @param {Battle} battle @param {Holding} h @param {(enemy: Unit, share: number) => void} apply
 */
function onEnemies(battle, { playerId }, apply) {
  const part = battle.players.length > 1 ? 0.5 : 1; // a pair field
  battle.on('enemySpawn', (/** @type {{ enemy: Unit & { sourcePlayerId?: string | null } }} */ { enemy }) => {
    const share = battle.kind !== 'unite' ? part : enemy.sourcePlayerId === playerId ? 1 : 0;
    if (share && battle.data.getEnemy(enemy.defId)) apply(enemy, share);
  }, { priority: 110 });
}

/** The enemies whose own events the relic follows: its global buff is on them. @param {Battle} battle @param {Holding} h */
function itsEnemies(battle, h) {
  /** @type {WeakSet<Unit>} */
  const set = new WeakSet();
  onEnemies(battle, h, (e) => { set.add(e); });
  return set;
}
/**
 * `fn(enemy, battle, holding)` for every enemy on the field as one reaches the goal (an unharmful one does not count). The
 * selection is the enemies' own side's (the source is the enemy that left), so 隐匿 and 无法选中 hide nobody. The effect
 * `shows` is one, where the enemy reached the goal.
 * @param {(e: Unit, battle: Battle, h: Holding) => void} fn @param {string} shows
 */
const onGoal = (fn, shows) => (/** @type {Battle} */ battle, /** @type {Holding} */ h) => {
  const its = itsEnemies(battle, h);
  battle.on('enemyLeak', ({ enemy }) => {
    if (!its.has(enemy)) return;
    for (const e of battle.enemies.filter((x) => x.alive && x.deployed && !x.hidden)) fn(e, battle, h);
    tplFx(battle, enemy, shows, enemy);
  });
};
/**
 * “聚焦” / 垂降劫掠装置: every deployment after the opening one (ON_OWNER_POST_BORN: a summon `back` from its 战术点形态 has none) picks a random enemy; `delay` s later (the ability's
 * `_preDelay`) those `area(battle, unit, enemy, values)` around it take ATK × `values.atk`, 无来源 and 溅射.
 * @param {(u: Unit) => boolean} who @param {'phys' | 'arts'} type @param {number} delay
 * @param {(battle: Battle, u: Unit, e: Unit, v: Values) => Unit[]} area
 * @param {string[]} casts the effects on the enemy picked, at once (`_castTargetEffects`, ON_CAST_START) @param {string} [hit] the one on each enemy struck (AOEDamage `_hitEffectKey`: made whatever the damage came to)
 */
const deployStrike = (who, type, delay, area, casts, hit) => (/** @type {Battle} */ battle, /** @type {Holding} */ h) => {
  battle.on('deploy', (/** @type {{ unit: Unit, initial?: boolean, back?: boolean }} */ { unit: u, initial, back }) => {
    if (initial || back || !who(u) || u.ownerId !== h.playerId) return;
    const foes = battle.enemies.filter((e) => e.alive && e.deployed && !e.hidden && canTargetEnemy(u, e, ANY));
    if (!foes.length) return;
    const e = battle.rng.pick(foes), seq = u.deploySeq, v = h.relic.values;
    for (const name of casts) tplFx(battle, e, name, u);
    battle.after(delay, () => {
      if (!onField(u) || u.deploySeq !== seq || !e.alive || e.hidden) return;
      for (const x of area(battle, u, e, v)) {
        battle.dealDamage(u, x, { amount: u.s.atk * v.atk, type, isSplash: true, sourceless: true, tags: ['relic:deploy'] });
        if (hit) tplFx(battle, x, hit, u);
      }
    });
  });
};

/** A multiplier's part on a field of two: the geometric mean with the other player's ×1. @param {number} mul @param {number} share 1 or 0.5 */
const partOf = (mul, share) => (share === 1 ? mul : Math.sqrt(mul));

/** Seconds between 移云者图腾's looks for a 失重. */
const MASS_CHECK = 0.1;
/** The relic's buff on an enemy: one per holder, both players of a pair field may hold it. @param {Holding} h */
const enemyKey = (h) => `relic:${h.relic.id}:${h.playerId}`;
/** A relic that gives every enemy the modifiers `mods(values, share)`. @param {(v: AscensionRelic['values'], share: number) => Record<string, number>} mods */
const enemyMods = (mods) => (/** @type {Battle} */ battle, /** @type {Holding} */ h) =>
  onEnemies(battle, h, (e, share) => { passiveBuff(battle, e, enemyKey(h), mods(h.relic.values, share)); });
/**
 * The relics of one damage type add up in one multiplier, 1 + their sum: one global buff for all of them, stacked from base
 * one (GBuffStackBaseOne; official client). The first of them the holder has puts it on.
 * @param {readonly string[]} ids @param {'phys' | 'arts'} stat @param {string} mod
 */
const enemyTaken = (ids, stat, mod) => Object.fromEntries(ids.map((id) => [id, (/** @type {Battle} */ battle, /** @type {Holding} */ h) => {
  const held = /** @type {Record<string, HeldRelic[]>} */ (battle.flags.relics)[h.playerId].map((x) => x.id).filter((x) => ids.includes(x));
  if (held[0] !== id) return;
  const sum = held.reduce((n, x) => n + /** @type {AscensionRelic} */ (ascensionRelic(x)).values[stat], 0);
  enemyMods((v, share) => ({ [mod]: partOf(1 + sum, share) }))(battle, h);
}]));
const enemyAtk = enemyMods((v, share) => ({ atkMul: partOf(1 - v.atk, share) }));
const enemyDef = enemyMods((v, share) => ({ defMul: partOf(1 - v.def, share) }));

/**
 * Max HP goes into the base value, which the 频次 enemies' hit count is taken from (enemies/archetypes.js times). The
 * leaders' HP is the shared pool, made smaller as the match makes it (server/match/finalAssault.js leaderHpMul).
 * @param {Battle} battle @param {Holding} h
 */
const enemyHp = (battle, h) => onEnemies(battle, h, (e, share) => {
  if (e.bossPool) return;
  e.base.maxHp *= partOf(1 - h.relic.values.hp, share);
  e.markDirty();
  e.hp = e.s.maxHp;
});
/**
 * What the relics that add up through the match are worth, from the holder's record: the one place both the battle
 * (BATTLE_RELICS) and what the screens show as a relic's value now (relicNow) take the number from.
 * @type {Readonly<Record<string, (v: AscensionRelic['values'], held: HeldRelic, round?: number) => number>>}
 */
const STACKS = Object.freeze({
  // 投币玩具 / 骑士戒律·新编 / 金酒之杯: ASPD by the round's payments
  spent: (v, held) => v.aspd * Math.floor(count(held.spent) / v.funds),
  // Friston.P: the perfect battles counted, then their ASPD
  perfects: (v, held) => Math.min(v.max, count(held.perfects)),
  perfectAspd: (v, held) => v.aspd * STACKS.perfects(v, held),
  // 仇名录: ATK by the knock-outs (the battle goes on counting: `n`)
  kills: (v, held, n = count(held.kills)) => Math.min(v.max, v.atk * n),
  // 得胜琴: final ATK by the LP lost
  lost: (v, held) => Math.min(v.max, v.atkFinal * count(held.lost)),
  // 生还者合约: the rounds since the pick, each had its battle
  survived: (v, held, round = held.round) => v.stat + v.step * Math.max(0, round - held.round),
});

/** “黑夜呢喃” / 镶金骨骰 / 《大静谧》: the leader pool's too (server/match/finalAssault.js leaderHpMul). */
export const ENEMY_HP_RELICS = ['rogue_1_relic_a09', 'rogue_1_relic_a08', 'rogue_1_relic_a10'];

/** 投币玩具 / 骑士戒律·新编 / 金酒之杯: the round's payments (PlayerState.round.spent, battleHeld), a sale not taken off. */
const spentAspd = (/** @type {Battle} */ battle, /** @type {Holding} */ h) => aspdForAll(battle, h, STACKS.spent(h.relic.values, h.held));
/** The relics whose effect reads what the round spent. */
const SPENT_RELICS = ['rogue_1_relic_q26', 'rogue_1_relic_q27', 'rogue_1_relic_q28'];

/** 《杜林地上环游记》, whose leaks a client's result may report as not counted (freeLeaks). */
const DURIN = 'rogue_1_relic_q08';

/** @type {Readonly<Record<string, (battle: Battle, holding: Holding) => void>>} */
export const BATTLE_RELICS = Object.freeze({
  ...Object.fromEntries(SPENT_RELICS.map((id) => [id, spentAspd])),

  // the first enemies to reach the goal cost no LP: such a leak is not counted, so the battle can still be perfect and the
  // enemy does not go on to 联防. A boss field charges the team by `lpr`. What still stands at the time limit has not
  // reached the goal. [ASSUMED·자료 없음: not in 联防, where the enemies are fought a second time]
  [DURIN](battle, { player, relic }) {
    if (!player || battle.kind === 'unite') return;
    const boss = battle.kind === 'boss' || battle.kind === 'hidden';
    let left = relic.values.leaks;
    battle.on('enemyExit', ({ enemy }) => {
      if (left <= 0 || enemy.isBoss || !(boss ? (enemy.lpr ?? 1) > 0 : enemy.counted)) return;
      left--;
      enemy.counted = false;
      enemy.lpr = 0;
    });
  },

  ...enemyTaken(['rogue_1_relic_a23', 'rogue_1_relic_a24', 'rogue_1_relic_a25'], 'phys', 'physTakenMul'),
  ...enemyTaken(['rogue_1_relic_a26', 'rogue_1_relic_a27', 'rogue_1_relic_a28'], 'arts', 'artsTakenMul'),
  // “文明的存续”
  rogue_1_relic_q32: enemyMods((v, share) => ({ trueTakenMul: partOf(1 + v.pure, share) })),
  // 冰中火: what fills the gauge and the damage to HP, a burst's too (global buffs enemy_damage_scale[ep], enemy_take_element_damage_up[fix])
  rogue_6_relic_fight_21: enemyMods((v, share) => { const mul = partOf(1 + v.elem, share); return { elemTakenMul: mul, elementalTakenMul: mul }; }),
  rogue_1_relic_a02: enemyAtk, rogue_1_relic_a03: enemyAtk, rogue_1_relic_a04: enemyAtk,
  rogue_1_relic_a06: enemyDef, rogue_1_relic_a07: enemyDef,
  ...Object.fromEntries(ENEMY_HP_RELICS.map((id) => [id, enemyHp])),
  // 眼熟的雕像
  rogue_1_relic_m06: enemyMods((v, share) => ({ aspd: -v.aspd * share })),
  // 移云者图腾: the further weight loss is a buff of its own, derived from a 失重 — looked for every 0.1 s from 0.1 s on, gone with
  // it (global buff enemy_lighter_while_massLoss, buff template rogue_3_enemy_lighter_while_mass_loss: AttachAsDerivedBuff)
  rogue_3_relic_fight_26(battle, h) {
    enemyMods((v, share) => ({ moveMul: partOf(1 - v.speed, share) }))(battle, h);
    const key = `${enemyKey(h)}:mass`;
    const light = (/** @type {Unit} */ e) => /** @type {{ status?: string | null }[]} */ (e.buffs).some((b) => b.status === 'weightless');
    onEnemies(battle, h, (e, share) => {
      battle.addBuff(e, {
        key: `${key}:look`, persist: true, allowDead: true, interval: MASS_CHECK,
        onTick: () => {
          if (!light(e) || e.findBuff(key)) return;
          battle.addBuff(e, { key, mods: { massFlat: -h.relic.values.mass * share }, interval: TICK, onTick: () => { if (!light(e)) battle.removeBuff(e, key); } });
        },
      });
    });
  },
  // “海洋的脉搏”
  rogue_2_relic_fight_42(battle, h) {
    aspdForAll(battle, h, h.relic.values.aspd);
    enemyMods((v, share) => ({ aspd: -v.enemyAspd * share }))(battle, h);
  },
  // 断杖-破解: follows the ranged operators on the field — the holder's own, in 联防 everyone's (the holder may have no
  // board there) [ASSUMED·자료 없음: whose operators count on a field of two]
  rogue_2_relic_fight_155(battle, h) {
    const everyone = battle.kind === 'unite';
    /** @type {Map<Unit, number>} */
    const enemies = new Map();
    let ranged = 0;
    const put = (/** @type {Unit} */ e, /** @type {number} */ share) => passiveBuff(battle, e, enemyKey(h), { resFlat: -h.relic.values.res * ranged * share });
    onEnemies(battle, h, (e, share) => { enemies.set(e, share); put(e, share); });
    battle.on('tick', () => {
      let n = 0;
      for (const u of battle.allyUnits) if (u.kind === 'op' && u.def?.position === 'RANGED' && (everyone || u.ownerId === h.playerId) && onField(u)) n++;
      if (n === ranged) return;
      ranged = n;
      for (const [e, share] of enemies) { if (e.alive) put(e, share); else enemies.delete(e); }
    });
  },

  rogue_1_relic_a20: maxHp, rogue_1_relic_a21: maxHp, rogue_1_relic_a22: maxHp,
  rogue_1_relic_a11: def, rogue_1_relic_a12: def, rogue_1_relic_a13: def,
  rogue_1_relic_a14: meleeAtk, rogue_1_relic_a15: meleeAtk, rogue_1_relic_a16: meleeAtk,
  rogue_1_relic_a17: rangedAtk, rogue_1_relic_a18: rangedAtk, rogue_1_relic_a19: rangedAtk,
  rogue_1_relic_q14: spRecovery, rogue_1_relic_q16: spRecovery, rogue_1_relic_q17: spRecovery,
  rogue_1_relic_a31: regen, rogue_1_relic_n04: regen,
  // 涌动之餐: the 生命回复速度 attributes too (global buffs hp_recovery_per_sec[mul], hp_recovery_per_sec_by_max_hp_ratio[mul])
  rogue_1_relic_sp05: allTakers((v) => ({ healingTakenMul: 1 + v.heal, hpRegenPct: v.heal, elemTakenMul: 1 - v.elem })),
  // 女皇之愿
  rogue_1_relic_n05: allTakers((v) => ({ dodgePhys: v.dodge, dodgeArts: v.dodge })),
  // 乌萨斯毡毯
  rogue_2_relic_fight_152: allTakers((v) => ({ elemTakenMul: 1 - v.elem }), isMeleeUnit),
  // 折戟-破釜沉舟
  rogue_1_relic_p10: meleeOps((v) => ({ own: { atk: v.atk, def: -v.def }, aspd: v.aspd })),
  // 捕鳞蓑: the camouflage itself goes while the unit blocks (buff template rogue_2_camouflage), first given at the first look
  rogue_2_relic_fight_132: onDeploy((u, battle, h) => {
    const key = `relic:${h.relic.id}`, camou = `${key}:camou`;
    battle.removeBuff(u, camou);
    battle.addBuff(u, {
      key, refresh: 'replace', interval: BLOCK_CHECK,
      onTick: () => {
        if (u.blocking.length) battle.removeBuff(u, camou);
        else if (!u.findBuff(camou)) battle.addBuff(u, { key: camou, flags: { camou: true }, visible: true });
      },
    });
  }, isRangedUnit),
  // 《第二经济改革法》: every deployment starts with it; a 【移动】 goes on with the SP it has
  rogue_1_relic_q13(battle, { playerId, relic }) {
    battle.on('deploy', (/** @type {{ unit: Unit, move?: boolean }} */ { unit, move }) => {
      if (unit.kind === 'op' && unit.ownerId === playerId && !move) unit.skill?.gainSp(relic.values.sp, 'init');
    });
  },
  // “永夜的窥视”: the loss can knock the operator out (buff template rogue_3_lossHP: FixedValueDamage without `_undeadable`);
  // the first a second after each deployment (a global buff, `triggerInterval` 1 with `waitFirstTriggerInterval`)
  rogue_3_relic_fight_6(battle, h) {
    const give = (/** @type {readonly Unit[]} */ ops) => buffOps(battle, h, ops, { own: { atk: h.relic.values.atk }, aspd: h.relic.values.aspd }, {
      interval: 1,
      onTick: (/** @type {{ unit: Unit }} */ { unit }) => { battle.loseHp(unit, h.relic.values.drain, { silent: true, sourceless: true, tags: ['relic:drain'] }); },
    });
    give(playerOps(battle, h.playerId));
    onDeploy((u) => give([u]))(battle, h);
  },
  // 铁卫-垒沙: counted at every hit, whoever's operators stand on the field (buff template rogue_3_relic_book_5, ON_TAKE_DAMAGE:
  // AssignProfessionCntToBlackboard goes through all the characters there); after what changes the hit's type
  rogue_3_relic_book_5(battle, { playerId, relic: { values: v } }) {
    battle.on('hit', ({ target, dmg }) => {
      if (dmg.type !== 'phys' || !takesBuff(target) || target.ownerId !== playerId) return;
      let n = 0;
      for (const u of battle.allyUnits) if (isGroundOp(u) && onField(u)) n++;
      dmg.mul *= 1 - v.phys * Math.min(v.max, n);
    }, { priority: -100 });
  },
  // 残弩-连珠: the ranged operators, where the original counts the Snipers (maintainer decision 2026-12-25: this mode recruits by
  // bond, not by class; docs/rules/sim.md 「임계의 유물」)
  rogue_3_relic_book_6: perOps((ops) => ops.filter((u) => u.def?.position === 'RANGED').length, (v, n) => ({ aspd: v.aspd * n }), takesBuff),
  // 老蒲扇: the holder's active bonds, core and add-on alike, where the original counts the squad's different professions
  // (maintainer decision 2026-12-24: the bonds are what this mode's board is built on; docs/rules/sim.md 「임계의 유물」)
  rogue_1_relic_n11: perOps((_ops, battle, h) => activeBondIds(battle, h.playerId).length, (v, n) => ({ own: { atk: v.atk * n } })),
  rogue_1_relic_m10: randomOp((v) => ({ own: { atk: v.stat, hp: v.stat } })),
  // 凝冰砥石: 集成战略 doubles the drawn operator's Max HP, ATK, DEF, RES, block, initial SP and deployment cost (maintainer
  // decision 2026-12-26: all of it). The block and the SP are the operator's own, × (mul − 1) more; the cost is what its
  // redeployment pays (Unit.cardCost: doubled before the rise per redeployment)
  rogue_3_relic_fight_8(battle, h) {
    const more = h.relic.values.mul - 1;
    const drawn = randomOp((v, _battle, _h, unit) => ({ own: { atk: v.stat, def: v.stat, hp: v.stat, res: v.stat }, blockCnt: more * unit.base.blockCnt }))(battle, h);
    if (!drawn) return;
    drawn.base.cost *= h.relic.values.mul;
    battle.on('deploy', (/** @type {{ unit: Unit, move?: boolean }} */ { unit, move }) => {
      if (unit === drawn && !move && unit.skill) unit.skill.gainSp(more * unit.skill.initSp, 'init', false, { noText: true });   // double_Initial_sp: _dontShowSpUI
    });
  },
  // the rounds since the pick: each had its battle
  rogue_2_relic_fight_158: randomOp((v, battle, h) => {
    const stat = STACKS.survived(v, h.held, battle.round);
    return { own: { atk: stat, def: stat } };
  }),
  // 无惧之刃: among equal tiers the higher ATK as the battle starts — 盟约, 特质, equipment and the relics picked before it in
  // it — then the client's order (CSpecificTargetAttributeCost): profession, then character id
  rogue_4_relic_fight_20(battle, h) {
    const { stat } = h.relic.values, prof = (/** @type {Unit} */ u) => PROF_BITS[u.def?.profession] ?? Infinity;
    const id = (/** @type {Unit} */ u) => String(u.def?.charId ?? '').replaceAll('_', ' '); // “_” sorts before a digit there
    const [top] = [...playerOps(battle, h.playerId)].sort((a, b) => tierOf(b) - tierOf(a) || b.s.atk - a.s.atk || prof(a) - prof(b)
      || (id(a) < id(b) ? -1 : id(a) > id(b) ? 1 : 0));
    if (!top) return;
    buffOps(battle, h, [top], { own: { atk: stat, def: stat } });
    showsOn(battle, h, (u) => u === top);
  },
  // 艺影: the leftmost operator of the holder's board, the lowest of its column, where 集成战略 takes the leftmost card of the
  // deployment bar (maintainer decision 2026-12-26). The board as its owner lays it out: the right half of a leaders' field
  // is mirrored. The SP is a gift at every deployment, not forced (buff template modify_sp[start]); a 【移动】 goes on with
  // the SP it has
  rogue_5_relic_cardg_5(battle, h) {
    const { atk, aspd, sp } = h.relic.values, side = h.player?.mirror ? -1 : 1;
    const [first] = playerOps(battle, h.playerId).sort((a, b) => side * (a.homeC - b.homeC) || a.homeR - b.homeR);
    if (!first) return;
    buffOps(battle, h, [first], { own: { atk }, aspd });
    battle.on('deploy', (/** @type {{ unit: Unit, move?: boolean }} */ { unit, move }) => { if (unit === first && !move) unit.skill?.gainSp(sp, 'relic'); });
  },

  // 虚实线团 / 不灭的火炬 / 岩角号 (rogue_3_createBuffInRange[atk]: ATK MULTIPLIER, one of each operator there) / 锈刃-遗世独立
  rogue_5_relic_legacy_158: following((u, v, battle) => around(battle, u, (a) => isAnyone(a) && !a.s.flags.trapCategory, true) > 0, (v) => ({ defFlat: v.def, resFlat: v.res })),
  rogue_3_relic_fight_20: following((u, v, battle) => Math.min(v.max, v.aspd * around(battle, u, isOp)), (v, aspd) => ({ aspd })),
  rogue_3_relic_fight_19: following((u, v, battle) => around(battle, u, isOp), (v, n) => directMods({ atk: v.atk * n })),
  rogue_4_relic_book_5: following((u, v, battle) => !around(battle, u, isAnyone), (v) => directMods({ atk: v.atk })),
  // 古乔治营养原浆 (0 at `hp` and below, linear to full HP) / 紧急活性剂 / 热辣可可: the HP as it was at the last reading; the
  // first two are global buffs, the other two abilities the relic gives the character
  rogue_2_relic_fight_140: following((u, v) => 1 - hpLost(u, v), (v, x) => directMods({ atk: v.atk * x }), isOp, { every: HP_READ, rejoin: true }),
  rogue_2_relic_fight_141: following(hpLost, (v, x) => ({ aspd: v.aspd * x }), isOp, { every: HP_READ, rejoin: true }),
  rogue_6_relic_fight_14: following(hpLost, (v, x) => directMods({ atk: v.atk * x }), isOp, { every: HP_READ }),
  // 止痛片: the SP recovery attribute, which the skills that recover SP over time read (rogue_6_hp_ratio_to_attr_add[sp_recover]: SP_RECOVERY_PER_SEC)
  rogue_6_relic_fight_15: following(hpLost, (v, x) => ({ spRecoveryFlat: v.sp * x }), isOp, { every: HP_READ }),
  // 荣耀绶带
  rogue_1_relic_q33: following((u) => u.blocking.length === 1, (v) => directMods({ atk: v.atk }), isUnit),
  // 鸣脊兽: a look a second from the deployment on (global buff rogue_5_attack_speed_up_not_in_skill, `triggerInterval` 1, the
  // first on the buff's first tick), a step at each while the skill has no effect, all lost as a skill ends and at a new
  // deployment, a 【移动】 too; a unit without a skill has none in effect
  rogue_5_relic_legacy_156(battle, h) {
    /** @type {Map<Unit, number>} */
    const steps = new Map();
    battle.on('deploy', ({ unit }) => { steps.delete(unit); }, { priority: 1 });
    onDeploy((u) => {
      let wait = 0; // the seconds to the next look
      steps.set(u, 0);
      battle.addBuff(u, {
        key: `relic:${h.relic.id}:look`, refresh: 'replace',
        onTick: (/** @type {{ dt: number }} */ { dt }) => {
          if (wait <= 1e-6) {
            wait += 1;
            if (!skillAffects(u)) steps.set(u, Math.min(h.relic.values.t, (steps.get(u) ?? 0) + 1));
          }
          wait -= dt;
        },
      });
    }, takesBuff)(battle, h);
    battle.on('skillEnd', ({ unit }) => { if (steps.has(unit)) steps.set(unit, 0); });
    following((u) => steps.get(u) ?? 0, (v, s) => ({ aspd: v.aspd * s / v.t }), takesBuff)(battle, h);
  },
  // 墙眼: physical and Arts damage of an enemy still alive (buff template damage_resistance_by_source_in_attack_range); an
  // operator without a range has every enemy outside it; damage without a source comes from nowhere
  rogue_5_relic_fight_17: hitByEnemy(({ source, target, dmg }, v) => {
    if (isPhysOrArts(dmg.type) && source.alive && isOp(target) && !rootInRange(target, source)) dmg.mul *= 1 - v.dmg;
  }),
  // 特种作战防暴盾: whoever blocks it [ASSUMED·자료 없음: on a field of two, what it does to the holder's units]
  rogue_6_relic_fight_24: hitByEnemy(({ source, dmg }, v) => { if (source.blockedBy) dmg.mul *= 1 - v.dmg; }),
  // 枣面: physical and Arts damage both ways (damage_resistance_magic_physical[when_block], damage_scale_magic_physical[when_block])
  rogue_5_relic_blockg_1(battle, h) {
    hitByEnemy(({ source, target, dmg }, v) => { if (isPhysOrArts(dmg.type) && isOp(target) && source.blockedBy === target) dmg.mul *= 1 - v.taken; })(battle, h);
    dealtBy(isOp, (u, e, v, type) => (isPhysOrArts(type) && e.blockedBy === u ? 1 + v.dealt : 1), true)(battle, h);
  },
  // 战术背心: a 屏障 with something left; a 护盾 that stops whole hits has no such value (buff template
  // rogue_6_char_shield_damage_scale, FilterByShieldValue > 0) [ASSUMED·CN: the node is not in the EN client, read by its fields]
  rogue_6_relic_fight_9: dealtBy(isOp, (u, target, v) => (u.s.shield > 0 ? 1 + v.dmg : 1), true),
  // Blaze的电锯 / Scout的狙击镜: linear, the most on the spot and none from `dist` tiles on / none up to `from` and the most from `to` on
  rogue_6_relic_legacy_123: dealtByDistance((d, v) => 1 - d / v.dist),
  rogue_1_relic_n14: dealtByDistance((d, v) => (d - v.from) / (v.to - v.from)),
  // 老者面: 持续伤害, no attack of the operator's, from a buff each enemy holds while it is blocked — a second after the block,
  // then every second, one that cannot be selected too (PeriodicDamageViaAtkToBlockees[Magic]). The miss is a 命中率 cut
  // (damage.js rollAttackMiss)
  rogue_5_relic_blockg_2(battle, h) {
    const v = h.relic.values;
    /** @type {Map<Unit, { by: Unit, at: number }>} */
    const held = new Map(); // the blocked enemies: by whom, and when the next damage comes
    battle.on('blocked', (/** @type {{ blocker: Unit, enemy: Unit }} */ { blocker, enemy }) => {
      if (isOp(blocker) && blocker.ownerId === h.playerId) held.set(enemy, { by: blocker, at: battle.time + 1 });
    });
    battle.on('tick', () => {
      for (const [e, x] of held) {
        if (!e.alive || e.blockedBy !== x.by) held.delete(e);
        else if (battle.time >= x.at - 1e-6) {
          x.at += 1;
          battle.dealDamage(x.by, e, { amount: x.by.s.atk * v.atk, type: 'arts', noCalc: true, tags: ['dot', 'relic:blocked'] });
        }
      }
    });
    const rolls = new WeakMap();
    const chanceOf = (/** @type {Unit} */ e) => (isOp(e.blockedBy) && e.blockedBy?.ownerId === h.playerId ? v.miss : null);
    battle.on('hit', (/** @type {HitEv & { stopPropagation?: boolean }} */ ev) => {
      if (rollAttackMiss(battle, rolls, ev, chanceOf)) ev.stopPropagation = true;
    }, { priority: MISS_PRIORITY });
  },
  ...Object.fromEntries(SKILL_ATK.map((id) => [id, skillAtk])),
  rogue_5_relic_legacy_144: dodgeAtk('dodgePhys'), rogue_5_relic_legacy_145: dodgeAtk('dodgeArts'),
  rogue_5_relic_fight_2: skillStack((v) => directMods({ atk: v.atk })),
  rogue_5_relic_fight_15: skillStack((v) => ({ spRecoveryFlat: v.sp }), true), // (SP_RECOVERY_PER_SEC, as 止痛片)
  // “撕咬的渴望”
  rogue_6_relic_fight_4: (battle, h) => onKnockOut(battle, h, (u) => forAWhile(battle, h, u, { aspd: h.relic.values.aspd })),
  // 渴血钳兽: a heal nobody gives, of the Max HP now, through 禁疗 and by what the operator's heals taken are worth
  // (rogue_6_char_kill_target[hp]: HealViaMaxHpRatio with `_ignoreHealFree`, its modifier event not skipped)
  rogue_6_relic_fight_6: (battle, h) => onKnockOut(battle, h, (u) => { battle.heal(null, u, u.s.maxHp * h.relic.values.heal, { self: true, ignoreHealFree: true }); }),
  rogue_6_relic_fight_27: skillEndSp, rogue_6_relic_fight_28: skillEndSp,
  // 刻勋之手: the active core bond with the most layers as the battle starts
  rogue_2_relic_fight_131(battle, h) {
    const v = h.relic.values, bond = topCoreBond(battle, h.playerId);
    const ops = bond ? bondMembers(battle, h.playerId, bond) : [];
    let n = 0;
    onKnockOut(battle, h, (u) => {
      if (n >= v.max || !ops.includes(u)) return;
      n++;
      buffOps(battle, h, ops, directMods({ atk: v.stat * n, hp: v.stat * n }, { aspd: v.aspd * n }));
    });
  },
  // 仇名录: the match's knock-outs so far, then this battle's; the fixed part is one of the operator's own ATK
  [GRUDGES](battle, h) {
    const v = h.relic.values, ops = playerOps(battle, h.playerId);
    let n = count(h.held.kills);
    const put = () => buffOps(battle, h, ops, directMods({ atk: STACKS.kills(v, h.held, n) }));
    buffOps(battle, h, ops, { own: { atk: v.atkFinal } });
    if (n) put();
    onKnockOut(battle, h, () => { if (v.atk * n++ < v.max) put(); });
    // its effect is made as the global buff starts on an operator (rogue6_relic_fight_63 ON_BUFF_START): one on the field as
    // the count gets there has none before its next deployment
    showsOn(battle, h, (u) => n >= GRUDGES_SHOWN && ops.includes(u), ['deploy', 'rejoin']);
  },
  // 得胜琴: the LP lost since the pick (PREP_RELICS counts them)
  rogue_5_relic_legacy_162(battle, h) {
    const v = h.relic.values, lost = count(h.held.lost);
    if (lost) buffOps(battle, h, playerOps(battle, h.playerId), { own: { atk: STACKS.lost(v, h.held) } });
  },
  // 冰结的躯壳: damage that reached the HP / “绽放”
  rogue_3_relic_fight_4: (battle, h) => onHurt((u, { type, amount }, v) => { if (type !== 'element' && amount > 0 && isGroundOp(u)) forAWhile(battle, h, u, { aspd: v.aspd }, { visible: true }); })(battle, h),
  rogue_1_relic_q22(battle, h) {
    const give = (/** @type {Unit} */ u) => { u.skill?.gainSp(h.relic.values.sp, 'relic'); };
    onHurt(give)(battle, h);
    onVoid(battle, h, give);
  },
  // 妙用涂鸦: whoever's enemy it is [ASSUMED·자료 없음: on a field of two — the text says 每次有敌人]
  rogue_4_relic_fight_30(battle, { playerId, relic }) {
    battle.on('enemyLeak', () => { for (const u of playerOps(battle, playerId)) if (onField(u)) u.skill?.gainSp(relic.values.sp, 'relic'); });
  },

  // 皇族金胸针: the hit it stops is the battle's, a redeployment brings no other. The RES is written before the battle, the
  // hit is a global buff's: a `switching` summon has it as it first stands up
  rogue_1_relic_n09(battle, h) {
    const { res: resFlat, hits: shieldHits } = h.relic.values;
    /** The summons that never had it. @type {WeakSet<Unit>} */
    const late = new WeakSet();
    const put = (/** @type {Unit} */ u, /** @type {boolean} */ hit) => buffOps(battle, h, [u], { resFlat }, hit ? { shieldHits } : undefined);
    eachUnit(battle, h, isUnit, (u) => { late.add(u); put(u, takesBuff(u)); });
    battle.on('deploy', ({ unit }) => { if (late.has(unit) && switching(unit)) put(unit, false); }, { priority: AFTER_KIT });
    battle.on('rejoin', ({ unit }) => { if (unit.kind === 'token' && late.delete(unit)) put(unit, true); });
  },
  // 留春: its selection is the enemies' own side's (onGoal); one already 寒冷 or 冻结 gets none, so this cold never makes a
  // 冻结 (buff template enemy_finish_aoe_cold_enemy[buff])
  rogue_5_relic_fight_16(battle, h) {
    const its = itsEnemies(battle, h), v = h.relic.values;
    battle.on('death', ({ unit, reason, dying }) => {
      if (!its.has(unit) || !isDeath({ reason, dying })) return;
      for (const e of battle.enemiesInRadius(unit.x, unit.y, v.radius)) {
        if (e !== unit && !e.s.flags.invulnerable && !hasStatus(e, 'cold', 'freeze')) battle.applyStatus(e, 'cold', { duration: v.t });
      }
    });
  },
  // 炭面: whoever blocks it; the leaders are left out (maintainer's)
  rogue_5_relic_blockg_3(battle, h) {
    const waiting = itsEnemies(battle, h);
    battle.on('blocked', (/** @type {{ enemy: Unit }} */ { enemy }) => {
      if (waiting.delete(enemy) && !isLeader(enemy)) battle.applyStatus(enemy, 'fear', { duration: h.relic.values.t });
    });
  },
  // “小格兰法洛” / “碎片大厦的回忆”: the damage has no source (no_source_pure_damage_when_start)
  rogue_2_relic_fight_125: onGoal((e, battle, h) => { battle.applyStatus(e, 'stun', { duration: h.relic.values.t }); }, 'relic_1_sp06_attack_01_range'),
  rogue_2_relic_fight_126: onGoal((e, battle, h) => { battle.dealDamage(null, e, { amount: layeredDamage(battle, h), type: 'true', canDodge: false, sourceless: true, ignoreSelect: true, tags: ['relic:goal'] }); }, 'relic_1_sp07_attack_01_range'),
  rogue_1_relic_q24: statusDamage, rogue_1_relic_q25: statusDamage,
  // 藤蔓炮手: of the unit that knocked it out, the holder's; the enemies nothing can select or hurt are left out
  rogue_3_relic_fight_30: (battle, h) => {
    const v = h.relic.values;
    battle.on('death', ({ unit, reason, killer }) => {
      if (unit.side !== 'enemy' || reason !== 'killed' || !unit.isFlying || killer?.side !== 'ally' || killer.ownerId !== h.playerId) return;
      for (const e of battle.foesInRadius(unit.x, unit.y, v.radius)) {
        if (e !== unit && e.side === 'enemy') battle.dealDamage(killer, e, { amount: killer.s.atk * v.atk, type: 'phys', isSplash: true, sourceless: true, tags: ['relic:burst'] });
      }
      tplFx(battle, unit, 'rogue_3_relic_fight_30', unit); // where it fell, nobody around it too
    });
  },
  // “聚焦”: a circle around the enemy (AOEDamage `range_radius`) / 垂降劫掠装置: its tile and the 8 around (`_rangeId` x-4); the
  // redeploy time is a factor of its own (char_attribute_final_scaler)
  rogue_1_relic_n16: deployStrike(isUnit, 'arts', 0.667, (battle, u, e, v) => battle.foesInRadius(e.x, e.y, v.radius), ['relic_1_n16_attack_01_start', 'relic_1_n16_attack_01_range']),
  rogue_6_relic_artifact_6(battle, h) {
    allOps((v) => ({ redeployMul: 1 - v.redeploy }))(battle, h);
    deployStrike(isOp, 'phys', 0.2, (b, u, e) => b.enemiesInKeys(absoluteRangeKeys([[0, 0], ...N8], Math.round(e.y), Math.round(e.x), u.dir), u, ANY),
      ['rogue_6_relic_artifact_6_start'], 'rogue_6_relic_artifact_6_hit')(battle, h);
  },
  // “荣耀套餐”: every exit that is a death, a summon's too (its fall into its 战术点形态 is none); the explosion is the circle of its projectile against the
  // enemies' colliders (projectile_rogue_2_boom), on the unit's tile
  rogue_2_relic_fight_147(battle, h) {
    battle.on('death', ({ unit: u, reason, dying }) => {
      if (!isUnit(u) || u.ownerId !== h.playerId || !isDeath({ reason, dying }) || waitsOnTile(u)) return;
      tplFx(battle, u, 'bslime_die_01_start', u); // the projectile's `_effectsToTargetWhenStart`
      for (const e of battle.foesInColliderRadius(u.tileC, u.tileR, h.relic.values.radius)) if (e.side === 'enemy') battle.applyStatus(e, 'stun', { duration: h.relic.values.t, source: u });
    }, { priority: AFTER_KIT });
  },
  // “奉献”: at every spell of its attacks and heals (ON_ABILITY_SPELL_ON), in the range it has now, a flying enemy too
  rogue_3_relic_fight_2(battle, h) {
    battle.on('attack', ({ attacker: u }) => {
      if (!isRangedOp(u) || u.ownerId !== h.playerId || !onField(u)) return;
      const foes = battle.enemiesInKeys(u.rangeKeys, u, ANY);
      if (!foes.length) return;
      const e = battle.rng.pick(foes);
      tplFx(battle, e, 'rogue_3_relic_fight_2_hit', u); // of the buff whose start deals the damage
      battle.dealDamage(u, e, { amount: u.s.atk * h.relic.values.atk, type: 'arts', sourceless: true, tags: ['addition', 'relic:devotion'] });
    });
  },
  // 扼喉之手: the HP after any damage of the operator's (ON_AFTER_OUTPUT_DAMAGE, no filter); a stopped hit has none. The leaders
  // and the 频次 enemies are left out (maintainer's)
  rogue_2_relic_fight_82(battle, h) {
    battle.on('damaged', ({ source: u, target: e, amount, dmg }) => {
      if (!u || !isRangedOp(u) || u.ownerId !== h.playerId || e.side !== 'enemy' || !(amount > 0) || !dmg || dmg.type === 'element' || isHpLoss(dmg)) return;
      if (isLeader(e) || e.s.flags.hitCount || e.s.flags.hitCountArts || !hasHp(e) || e.hpRatio >= h.relic.values.hp) return;
      tplFx(battle, e, 'relic_1_p51_attack_01_hit', u); // of the buff whose start deals the damage
      battle.dealDamage(u, e, { amount: EXECUTION, type: 'true', canDodge: false, sourceless: true, tags: ['execute', 'relic:execute'] });
    });
  },
  rogue_6_relic_fight_2: firstHit(isGroundOp), rogue_6_relic_fight_1: firstHit(isRangedOp),

  // “断剑”
  rogue_1_relic_m05: allOps((v) => ({ own: { hp: -v.hp, redeploy: -v.redeploy } })),
  // 药枚 / 鳞皮壳盾
  rogue_2_relic_fight_129: onDeploy((u, battle, h) => guard(battle, h, u, { shieldHits: h.relic.values.hits }), takesBuff),
  rogue_3_relic_fight_13: onDeploy((u, battle, h) => guard(battle, h, u, { shieldHits: h.relic.values.hits, visible: true }), isRangedUnit),
  rogue_2_relic_fight_138: deployAspd, rogue_2_relic_fight_139: deployAspd,
  // 铁卫-临时要塞
  rogue_2_relic_fight_133: onDeploy((u, battle, h) => {
    const v = h.relic.values;
    if (isGroundOp(u)) forAWhile(battle, h, u, directMods({ atk: v.stat, def: v.stat }, { blockCnt: v.block }), { visible: true });
  }),
  rogue_3_relic_fight_12: startBarrier(isMeleeUnit), rogue_6_relic_fight_7: startBarrier(isRangedOp),
  // “见花”: its 屏障 takes physical and Arts damage alone (buff template shield_on_skill_start[buff], BlockDamage
  // `_filterDamageType`); the other relics' take every type
  rogue_5_relic_custog_8: (battle, h) => onSkill(battle, h, (u) => forAWhile(battle, h, u, null, { shield: barrierOf(h, u), shieldType: ['phys', 'arts'] })),
  // 液体化肥: the loss of HP first, past the 屏障 and never the last point; then the 屏障 grows, every damage type's (buff
  // template rogue_6_shield_when_attack: FixedValueDamage PURE with `_undeadable`, AddBuffBlackboard up to `max_hp`). It is
  // the global buff's: gone as the operator leaves the field or takes its global buffs anew
  rogue_6_relic_fight_13(battle, h) {
    const { lose, shield, cap } = h.relic.values, key = `relic:${h.relic.id}`;
    onAttackOrSkill(battle, (u) => {
      if (!isOp(u) || u.ownerId !== h.playerId || !onField(u)) return;
      battle.loseHp(u, Math.min(lose, u.hp - 1), { silent: true, sourceless: true, tags: ['relic:fertilizer'] });
      guard(battle, h, u, { shield: Math.min(u.s.maxHp * cap, (/** @type {Buff | null | undefined} */ (u.findBuff(key))?.shield ?? 0) + shield) });
    });
    battle.on('rejoin', ({ unit }) => { battle.removeBuff(unit, key); });
  },
  // 羽蛇翁: the Max HP is the operator's own number; the cap is the last of its ON_TAKE_DAMAGE graphs (buff template
  // rogue_6_relic_cargo_17, event priority LOWEST: a damage modifier not cancelled whose value is over final Max HP ×
  // hp_ratio is scaled down to it) — on what DEF / RES, the multipliers and the barriers left of a hit of any damage type,
  // 真实 and 元素伤害 too; 元素损伤 and a loss of HP are no such modifier (damage.js header: the 'hpDamage' hook)
  rogue_6_relic_cargo_17(battle, h) {
    const v = h.relic.values;
    meleeOps(() => ({ own: { hp: v.hp } }))(battle, h);
    battle.on('hpDamage', (c) => {
      if (isGroundOp(c.target) && c.target.ownerId === h.playerId) c.amount = Math.min(c.amount, c.target.s.maxHp * v.cap);
    }, { priority: BUFF_PRIO.LOWEST });
  },
  // 河谷祭祈: four global buffs on every enemy (rogue_6_enemy_ep_break_fix[dark] / [fire] / [sanity] / [water], buff
  // templates rogue_6_ep_*_fix). ON_TAKE_DAMAGE scales the burst's own 元素伤害 — the modifier keyed
  // ep_break_damage_enemy_dark / _fire / _sanity: 凋亡's per second, 灼燃's and 神经's hit; 侵蚀's has no key and no scale.
  // ON_EP_BREAK_START of its element adds a buff that ON_EP_BREAK_FINISH ends (a derived buff: it lasts as long as the
  // unit's burst): 凋亡 an `attr_down[atk]` of priority 1001, a final ATK multiplier that turns every other buff of that
  // override group off — the burst's own 虚弱, the operators' (buffs.js ATK_DOWN); 灼燃 RES; 神经 a look every second, the first a second in, that deals 元素伤害
  // while the enemy holds 麻痹 (not the keyed modifier: not scaled). 侵蚀's is no derived buff and never ends: DEF, and a
  // 无来源 physical hit at each of its first `hits` triggers (interval 0.03 s, one trigger a tick at most, the first on the
  // buff's first tick); each burst adds one more (`disableOverride`).
  rogue_6_relic_fight_22(battle, h) {
    const v = h.relic.values, key = enemyKey(h), ended = ['atk', 'res', 'palsy'].map((k) => `${key}:${k}`);
    /** @type {WeakMap<Unit, number>} */
    const its = new WeakMap();
    onEnemies(battle, h, (e, share) => { its.set(e, share); });
    /** @type {Readonly<Record<string, number>>} */
    const scale = { apoptosis: v.dark, burn: v.fire, neural: v.neural };
    battle.on('takeDamage', (/** @type {{ target: Unit, amount: number, dmg: DamageInfo }} */ c) => {
      const share = its.get(c.target), { dmg } = c;
      const mul = share && dmg.sourceless && dmg.type === 'elemental' && dmg.tags.includes('burst') ? scale[dmg.element ?? ''] : 0;
      if (mul) c.amount *= partOf(mul, /** @type {number} */ (share));
    });
    const hurt = (/** @type {Unit} */ e, /** @type {number} */ share, /** @type {Record<string, unknown>} */ dmg) =>
      battle.dealDamage(null, e, { mul: share, sourceless: true, ignoreSelect: true, tags: ['dot', 'relic:rite'], ...dmg });
    let bursts = 0;
    battle.on('elementBurst', (/** @type {{ target: Unit, element: string }} */ { target: e, element }) => {
      const share = its.get(e);
      if (!share) return;
      if (element === 'apoptosis') battle.addBuff(e, { key: ended[0], refresh: 'replace', mods: { atkMul: partOf(1 - v.atk, share) }, group: ATK_DOWN, groupPrio: 1001 });
      else if (element === 'burn') battle.addBuff(e, { key: ended[1], refresh: 'replace', mods: { resFlat: -v.res * share } });
      else if (element === 'neural') {
        battle.addBuff(e, { key: ended[2], refresh: 'replace', interval: 1, onTick: () => { if (e.findBuff('palsy')) hurt(e, share, { amount: v.palsy, type: 'elemental', element }); } });
      } else if (element === 'erosion') {
        battle.addBuff(e, { key: `${key}:def`, refresh: 'stack', stacks: 1, maxStacks: 1e6, mods: { defFlat: -v.def * share } });
        const hits = `${key}:hits:${++bursts}`;
        let left = v.hits;
        battle.addBuff(e, { key: hits, interval: TICK, onTick: () => { hurt(e, share, { amount: v.phys, type: 'phys' }); if (--left <= 0) battle.removeBuff(e, hits); } });
      }
    });
    battle.on('elementBurstEnd', (/** @type {{ target: Unit }} */ { target: e }) => { if (its.has(e)) for (const k of ended) battle.removeBuff(e, k); });
  },
  // 染血辞典: a hit that would knock the operator out is held at 1 HP and sets it off too, unless something else saved it
  // (buff template rogue_6_shield_hp_ratio: ConsumeTrySetHpZeroModifier `_dontConsumeWhenUndeadable`, then its trigger);
  // the looks at the HP count from the operator's deployment (a global buff with `waitFirstTriggerInterval`)
  rogue_6_relic_fight_12(battle, h) {
    const left = new Set(playerOps(battle, h.playerId)), look = `relic:${h.relic.id}:look`;
    const give = (/** @type {Unit} */ u) => { left.delete(u); battle.removeBuff(u, look); guard(battle, h, u, { shield: barrierOf(h, u) }); };
    battle.on('fatal', (ev) => {
      if (ev.prevented || !left.has(ev.unit)) return;
      ev.prevented = true;
      give(ev.unit);
    }, { priority: FATAL_PRIO.later });
    onDeploy((u) => {
      if (left.has(u)) battle.addBuff(u, { key: look, refresh: 'replace', interval: HP_CHECK, onTick: () => { if (u.hpRatio <= h.relic.values.hp) give(u); } });
    })(battle, h);
  },
  // 种植者保单: the seconds run from the deployment and from every hit, one stopped or dodged too (its
  // ON_TAKE_DAMAGE graph filters none); what is left of the last
  // 屏障 gives way to a whole one (rogue_6_char_shield_no_damage[trigger])
  rogue_6_relic_fight_8(battle, h) {
    const key = `relic:${h.relic.id}:wait`;
    const wait = (/** @type {Unit} */ u) => {
      battle.addBuff(u, { key, refresh: 'replace', interval: h.relic.values.t, onTick: () => { battle.removeBuff(u, key); guard(battle, h, u, { shield: barrierOf(h, u) }); } });
    };
    onDeploy(wait)(battle, h);
    onHurt(wait)(battle, h);
    onVoid(battle, h, wait);
  },

  // Friston.P: the perfect battles since the pick (PREP_RELICS counts them)
  rogue_3_relic_fight_29: (battle, h) => aspdForAll(battle, h, STACKS.perfectAspd(h.relic.values, h.held)),
});

/** @type {MetaHandlers} 古旧钱币 / 无瑕宝玉 */
const fundsNow = { onRelicTake: (ctx) => { ctx.addFunds(valuesOf(ctx).funds, 'relic'); } };

/**
 * Max HP → 坚守, DEF → 助力 (the grades 2 and 3; those of grade 1 give the number alone): the relic counts as `members` more members of its record's `bond` (shared/ascensionRelics.js)
 * once the holder has a real one on the board (maintainer decision 2026-12-26; server/match/bondsMeta.js `relicMembers`).
 * @type {MetaHandlers}
 */
const countsForBond = { onRelicTake: (ctx) => { const { bond, values } = /** @type {AscensionRelic} */ (ctx.source.relic); if (bond) ctx.addRelicMembers(bond, values.members); } };

/** @type {Readonly<Record<string, MetaHandlers>>} */
export const PREP_RELICS = Object.freeze({
  rogue_1_relic_a21: countsForBond, rogue_1_relic_a22: countsForBond, rogue_1_relic_a12: countsForBond, rogue_1_relic_a13: countsForBond,
  rogue_1_relic_r11: fundsNow,
  rogue_1_relic_r13: fundsNow,
  // 幸运硬币
  rogue_1_relic_r30: { onRoundStart: (ctx) => { ctx.addFunds(valuesOf(ctx).funds, 'relic'); } },
  // 罗德岛战术电台
  rogue_1_relic_n17: { onRewardOffer: (ctx, ev) => { ev.count = Math.max(ev.count, valuesOf(ctx).choices); } },
  // 维多利亚“废铁”勋章: every level bought from the pick on (maintainer decision 2026-12-24) — the price of the next level
  // as it stands, then each later level's as it is set (it falls by 1 a round as usual, never below 0)
  rogue_1_relic_r33: {
    onRelicTake: (ctx) => { ctx.discountLevelUp(valuesOf(ctx).cost); },
    onLevelUp: (ctx) => { ctx.discountLevelUp(valuesOf(ctx).cost); },
  },
  // 特殊抑制器: past the starting LP too (maintainer decision 2026-12-20)
  rogue_1_relic_r02: { onRelicTake: (ctx) => { ctx.addLp(valuesOf(ctx).lp); } },
  // 立体艺术装置: a player the battle left without LP gets none (it would be a second “时光之末”)
  rogue_2_relic_grace_54: {
    onRelicTake: (ctx) => { ctx.addLp(valuesOf(ctx).lp); },
    onBattleResult: (ctx) => { if (ctx.lp() > 0) ctx.addLp(valuesOf(ctx).each); },
  },
  // 一份演讲稿: the operators bought this round, those bought before the pick too; down to 0, like 远见's discount
  // (maintainer decision 2026-12-26)
  rogue_1_relic_r28: {
    onPrice: (ctx, ev) => {
      const { count: n, cost } = valuesOf(ctx);
      if (ev.kind === 'chess' && ctx.roundStats().chessBuys < n) ctx.modifyPrice(-cost);
    },
  },
  // “时光之末”: once; the LP of the Final Assault are the team's, which nothing saves
  rogue_1_relic_q35: {
    onLpOut: (ctx, ev) => {
      const held = heldOf(ctx);
      if (held.used) return;
      held.used = true;
      ev.lp = valuesOf(ctx).lp;
    },
  },
  // Friston.P
  rogue_3_relic_fight_29: {
    onBattleResult: (ctx, ev) => {
      const held = heldOf(ctx);
      if (ev.perfect) held.perfects = Math.min(valuesOf(ctx).max, count(held.perfects) + 1);
    },
  },
  // 仇名录: the own battle's, 联防's and the leaders' fields'
  [GRUDGES]: {
    onBattleResult: (ctx, ev) => {
      const held = heldOf(ctx), v = valuesOf(ctx);
      held.kills = Math.min(Math.ceil(v.max / v.atk), count(held.kills) + opKills(ev.result) + opKills(ev.unite?.perPlayer?.[ctx.playerId]));
    },
  },
  // 得胜琴 [ASSUMED·자료 없음: the team's LP of the leaders' rounds is not the player's to lose]
  rogue_5_relic_legacy_162: { onLpLost: (ctx, ev) => { const held = heldOf(ctx); held.lost = count(held.lost) + ev.lp; } },
});

/** The layers of the player's active core bond with the most, those of its own battle of the round too. @param {PlayerState} ps */
const topLayers = (ps) => {
  const bonds = ps.bondsView(), bond = topCoreOf(bonds, { data: ps.m.ds });
  return bond ? count(bonds[bond].layers) : 0;
};

/**
 * What a battle gets of a held relic (Match.relicFlags): the record, and for the relics that read it what the round spent,
 * the layers of the player's top core bond (for 联防 without a board there) and the knock-outs of the round's battle that is over but not settled (`fought`, for 联防).
 * @param {PlayerState} ps @param {HeldRelic} held @param {unknown} [fought] @returns {HeldRelic}
 */
export const battleHeld = (ps, held, fought = null) => ({
  ...held,
  ...(SPENT_RELICS.includes(held.id) ? { spent: ps.round.spent } : null),
  ...(LAYER_RELICS.includes(held.id) ? { layers: topLayers(ps) } : null),
  ...(fought && held.id === GRUDGES ? { kills: count(held.kills) + opKills(fought) } : null),
});

/**
 * What a held relic that adds up is worth now, for the screens (Match.ascensionView): `stat` names what it adds
 * (public/js/ui/ascensionPicks.js relicNowText words it), `value` how much — a ratio but for 'aspd' —, `n` / `max` the
 * times counted of a relic that counts them; `used` for “时光之末” once it saved the player. null for a relic that
 * does not add up, and for what only adds up within a battle (刻勋之手, 《拳经三问》).
 * @typedef {{ stat: 'aspd' | 'atk' | 'atkFinal' | 'atkDef', value: number, n?: number, max?: number } | { used: true }} RelicNow
 * @param {PlayerState} ps @param {HeldRelic} stored the player's record @param {number} round the round whose battle comes next
 * @returns {RelicNow | null}
 */
export function relicNow(ps, stored, round) {
  const v = ascensionRelic(stored.id)?.values, held = battleHeld(ps, stored);
  if (!v) return null;
  if (SPENT_RELICS.includes(held.id)) return { stat: 'aspd', value: STACKS.spent(v, held) };
  switch (held.id) {
    case 'rogue_3_relic_fight_29': return { stat: 'aspd', value: STACKS.perfectAspd(v, held), n: STACKS.perfects(v, held), max: v.max };
    case GRUDGES: return { stat: 'atk', value: STACKS.kills(v, held) };
    case 'rogue_5_relic_legacy_162': return { stat: 'atkFinal', value: STACKS.lost(v, held) };
    case 'rogue_2_relic_fight_158': return { stat: 'atkDef', value: STACKS.survived(v, held, round) };
    case 'rogue_1_relic_q35': return held.used ? { used: true } : null;
    default: return null;
  }
}

/**
 * The leaks of a normal battle that 《杜林地上环游记》 may leave uncounted: a client's result reports no more
 * (server/match/fields.js validateClientResult).
 * @param {{ kind?: string, flags?: { relics?: Record<string, HeldRelic[]> } | null }} spec
 */
export function freeLeaks({ kind, flags }) {
  if (kind !== 'normal') return 0;
  return Object.values(flags?.relics ?? {}).flat().reduce((n, h) => n + (h.id === DURIN ? /** @type {AscensionRelic} */ (ascensionRelic(DURIN)).values.leaks : 0), 0);
}

/**
 * Runs the battle handler of every relic held; one that throws is recorded in battle.errors and the others still run.
 * @param {Battle} battle @param {typeof BATTLE_RELICS} [handlers] (a test's own)
 */
export function install(battle, handlers = BATTLE_RELICS) {
  const held = /** @type {Record<string, HeldRelic[]> | undefined} */ (battle.flags.relics);
  for (const [playerId, list] of Object.entries(held ?? {})) {
    const player = battle.players.find((p) => p.playerId === playerId) ?? null;
    for (const h of list) {
      const relic = ascensionRelic(h.id);
      if (!relic || !Object.hasOwn(handlers, h.id)) continue;
      try { handlers[h.id](battle, { playerId, player, relic, held: h }); } catch (e) { battle._handlerError(`relic:${h.id}`, null, e); }
    }
  }
}

/** @param {MetaRegistry} registry */
export function registerMeta(registry) {
  for (const [id, h] of Object.entries(PREP_RELICS)) registry.relic(id, h);
}
