// server/sim/content/kits/shared/tier1.js — the general kit helpers (formerly tier1.js's named exports; the tier-1
// and tier-2 kits use them) and the notes of the Tier 1 operator kits, which live one per file in ../ops/.
//
// export default { [charId]: (bb, chess, def) => Kit } (docs/SIM.md §7.2). `bb` = skill blackboard at the chess's
// level (normal Lv4 / elite Lv7), `chess` = raw data/chess.json record (talents with their own bb, trait.bb incl. the
// elite module upgrade, module{active}), `def` = normalised def (def.skill.rangeGrid, def.skill.description …).
// Every number comes from a blackboard; the few constants below exist nowhere in data and are documented.
// Profession defaults (professions.js) are reused: kits only add what the trait text / module says beyond them.
//
// Covered (normal + elite): 1_01 隐现 1_02 角峰 1_03 惊蛰 1_04 深巡 1_05 红豆(H) 1_06 刺玫 1_07 普罗旺斯 1_08 德克萨斯
// 1_09 跃跃 1_10 古米 1_11 地灵(H) 1_12 艾丝黛尔 1_13 波登可 1_14 格雷伊 1_16 锡人(H) 1_17 深靛
// 1_18 宴 1_19 野鬃 1_20 雷蛇.  (H = hidden in the shop pool, still authored.) 1_15 盟约·辅助干员(H) is registered
// with the tier-6 kits.
// Operator loadouts (DESIGN §16): every selectable skill of the 16 visible chess is authored in the kit's
// `skills: { [skillId]: SkillSpec }` map, a non-default one from its own SkillRecord (skillRec / skillBbOf — Lv4 normal, Lv7 elite);
// talents / traits read the resolved record, so a module choice ('none' ⇒ traitBase / talentsBase, module.active
// false) is honoured. Per-skill triggers come from data (the official 技能策略: every MANUAL 重装 skill ⇒ TAKE_DAMAGE —
// the deviations of DESIGN §21.29 are gone since maintainer decision 2026-10-28 —, every other MANUAL skill the basic
// strategy DEFAULT, which with a rangeId checks that box for an enemy and without one the attack state (client
// AutoChessBattleTrigger, maintainer decision 2026-10-11), AUTO skills keep their own rule); the few spec rules are
// documented at the skill (冲锋号令 AUTO ⇒ SP_FULL, 花香疗法 heal-type DEFAULT).
// Tests: test/content/kits_alt_t1.test.js.
//
// fx kinds emitted (battle.fx(kind, {x, y, …})): aoe {radius, id, skill} · zone {radius, dur, id, skill} ·
// counter {id} · crit {id} · dp {n, id} · heal {id} · taunt {id} · summon {id, token} · pull {id} · sonic {radius} ·
// shield {id} · overload {id} · takeoff {id} · sleep {id} · buff {id, kind} · reveal {id} · dodge (engine kind).

import { COLS, TICK } from '../../../constants.js';
import { absoluteRangeKeys, sortEnemyTargets } from '../../../targeting.js';
import { bodyTileReach, bodyInRange } from '../../../body.js';
import { isHpLoss } from '../../../damage.js';
/** @import { Battle } from '../../../Battle.js' */
/** @import { Unit } from '../../../units.js' */
/** @import { ChessRecord, TalentRecord } from '../../../../../shared/loadoutRecord.js' */
/** @import { ChessDef } from '../../../simdata.js' */
/** @import { HitEv, DamagedEv, DeployEv } from '../../support/index.js' */
/** @import { Scheduled } from '../../../battle/hooks.js' */
/** @import { BuffRec } from '../../bonds/shared.js' */
/** @import { SkillCtx } from '../../../skills.js' */
/** @import { Profile } from '../../../professions.js' */
/**
 * The kit helpers' shared types: the raw (loadout-resolved) chess record a kit takes, maybe absent; a blackboard read by
 * key; a damage record as the `hit` / `damaged` hooks carry it; a tile [r, c]; the normalised def a kit takes (absent:
 * rebuilt from the record).
 * @typedef {ChessRecord | null | undefined} KitChess
 * @typedef {ChessDef | null | undefined} KitDef
 * @typedef {NonNullable<TalentRecord['bb']>} Bb
 * @typedef {HitEv['dmg']} DmgRec
 * @typedef {[number, number]} Tile
 * @typedef {ReadonlyArray<ReadonlyArray<number>>} Grid range offsets [dRow, dCol] (a data RangeGrid or a kit's own list)
 *
 * A kit as a kit file of ../ops/ writes it (content/index.js Kit, the contract of its header), with the callbacks the
 * engine calls typed: a SkillSpec's hooks take the SkillCtx (skills.js `_call`), its `attack` hooks the same ctx with the
 * target (ai.js; the rest of `attack` overrides the profile's fields, so its callbacks are the profile's — `funnelMul: null`
 * turns the profile's drone ramp off), a talent's and
 * the kit's `install` the battle and the unit (battle/players.js `_setupUnit`), the trait is a profile (professions.js). The rest of a spec is read field by field. A kit file's default export is a `KitFns`:
 * a JSDoc `@type {KitFns}` on `export default` types every builder's `(bb, chess, def)` and what it returns.
 * @typedef {(ctx: SkillCtx) => unknown} SkillHook
 * @typedef {import('../../../damage.js').SoundKeys | null | ((ctx: SkillCtx) => import('../../../damage.js').SoundKeys | null)} SkillSounds
 * @typedef {{ [key: string]: unknown, onHit?: SkillHook, onEachHit?: SkillHook, dmgMul?: number | Profile['dmgMul'],
 *   afterHit?: Profile['afterHit'], canAttack?: Profile['canAttack'], afterAttack?: Profile['afterAttack'],
 *   funnelMul?: Profile['funnelMul'] | null, hitsFn?: Profile['hitsFn'], pickEnemies?: (cands: Unit[]) => Unit[],
 *   boomerangOnward?: (ctx: BoomerangCtx) => void,
 *   boomerangStop?: (ctx: { battle: Battle, unit: Unit, x: number, y: number }) => void }} KitAttack
 * A boomerang's flight after its first hit, as an attack's `boomerangOnward` takes it over (ai.js throwBoomerang): `hit`
 * strikes with this attack's profile, `comeBack` sends it back from there (once; the return projectile, or null: it stops
 * there, its thrower gone). `boomerangStop`: it ended uncaught, its thrower gone.
 * @typedef {{ battle: Battle, unit: Unit, profile: Profile, target: Unit | null, x: number, y: number,
 *   attackId: number, isSkill: boolean, home: () => boolean, comeBack: (x: number, y: number) => unknown,
 *   hit: (target: Unit | null, x: number, y: number) => unknown }} BoomerangCtx
 * @typedef {{ [key: string]: unknown, attack?: KitAttack | null, onStart?: SkillHook, onEnd?: SkillHook, onTick?: SkillHook,
 *   onHit?: SkillHook, onAttack?: SkillHook, onStrike?: SkillHook, onCastEnd?: SkillHook, onCastCut?: SkillHook, onCastStart?: SkillHook,
 *   onBeginLost?: SkillHook, autoTrigger?: SkillHook, castCheck?: SkillHook, castVariant?: SkillHook,
 *   startK?: SkillSounds, endK?: SkillSounds }} KitSkill
 * @typedef {{ [key: string]: unknown, install?: (battle: Battle, unit: Unit) => void }} KitTalent
 * @typedef {{ [key: string]: unknown, skill?: KitSkill | null, skills?: Record<string, KitSkill>,
 *   talents?: Array<KitTalent | null | false | undefined>, trait?: Profile | null,
 *   install?: (battle: Battle, unit: Unit) => void }} KitSpec
 * @typedef {(bb: Bb, chess: ChessRecord, def: ChessDef) => KitSpec} KitFn
 * @typedef {Record<string, KitFn>} KitFns
 * What a kit's helper of a hook takes when it reads only the battle and the unit (a SkillCtx and a buff's ctx have both).
 * @typedef {{ battle: Battle, unit: Unit }} BattleUnit
 */

// =================================================================================================================
// shared helpers (named exports; content/index.js only merges the default export)

/** Finite number or `d` (blackboard values may be strings). @param {unknown} v @param {number} [d] */
export const num = (v, d = 0) => (typeof v === 'number' && Number.isFinite(v) ? v : (typeof v === 'string' && v.trim() !== '' && Number.isFinite(+v) ? +v : d));

/**
 * The `_speed` of a projectile its skill's prefab ability throws, read from the piece's record (`shot.throws[i]`,
 * tools/build-data.mjs opShot) by the projectile's key; a missing record stops the build (no default speed).
 * @param {KitDef} def @param {string} charId @param {string} key
 */
export function thrownSpeed(def, charId, key) {
  const speed = Number(def?.shot?.throws?.find((x) => x?.key === key)?.speed);
  if (!(speed > 0)) throw new Error(`${charId}: no flying ${key} in its record's shot.throws (tools/build-data.mjs opShot)`);
  return speed;
}

/** Named talent `i` (data index ≥ 0, in order) of a raw chess record. @param {KitChess} chess @param {number} i */
function talentAt(chess, i) {
  const list = (chess?.talents ?? []).filter((t) => t && t.index !== -1);
  return list[i] ?? null;
}
/** Blackboard of named talent `i` ({} when absent). @param {KitChess} chess @param {number} [i] */
export const talentBb = (chess, i = 0) => talentAt(chess, i)?.bb ?? {};
/** Range grid of named talent `i` (or null). @param {KitChess} chess @param {number} [i] */
export const talentGrid = (chess, i = 0) => talentAt(chess, i)?.rangeGrid ?? null;
/** Merged blackboard of the hidden module talents (data index −1, elite only). @param {KitChess} chess */
export function moduleBb(chess) {
  /** @type {Bb} */
  const o = {};
  for (const t of chess?.talents ?? []) if (t && t.index === -1 && t.bb) Object.assign(o, t.bb);
  return o;
}
/** Trait blackboard (elites include their module's trait upgrade). @param {KitChess} chess */
export const traitBb = (chess) => chess?.trait?.bb ?? {};
/** Elite module active (golden chess). @param {KitChess} chess */
export const moduleOn = (chess) => !!(chess?.module && chess.module.active);

/** @param {Unit | null | undefined} u */
export const up = (u) => !!u && u.alive && u.deployed;
/** @param {Unit} u */
export const posKey = (u) => Math.round(u.y) * COLS + Math.round(u.x);
/** Chebyshev tile distance between two units (a huge enemy: from the nearest tile it occupies — sim/body.js). @param {Unit} a @param {Unit} b */
export const cheb = (a, b) => (b.hitArea ? bodyTileReach(b, Math.round(a.y), Math.round(a.x))
  : a.hitArea ? bodyTileReach(a, Math.round(b.y), Math.round(b.x))
    : Math.max(Math.abs(Math.round(a.y) - Math.round(b.y)), Math.abs(Math.round(a.x) - Math.round(b.x))));
/** Normal attack hit on its primary target (no splash, no chain jump). @param {DmgRec | null | undefined} dmg */
export const isMainHit = (dmg) => !!dmg && dmg.isAttack && !dmg.isSplash && !(dmg.tags && dmg.tags.includes('chain'));
/**
 * `damaged` ctx that sets off a "受到攻击时" counter: a damage instance from an enemy, of any kind — its normal attack, a
 * skill hit, an area pulse (深溟巢涌者's 无途径 法术伤害). The official counters fire on ON_TAKE_DAMAGE from a source of the
 * other side, not on attacks only (ArknightsGameData buff_template_data: inverse_damage / inverse_damage[magic] — 星熊 S2,
 * 年 S2 —, bubble_s_2 / bubble_t_1 — 泡泡 —, vendla_s_2 — 刺玫 —, yu_s_1[inverse_damage] — 余 S1 —, hsgma2_s_1 /
 * hsgma2_e_003_tr_take — 斩业星熊 —, mlynar_t_2[inverse] — 玛恩纳 无动于衷; 菲莱 S2's philae_s_2 checks no source at all).
 * Never a 流失 (PRTS 作战机制 "生命流失…不会触发反伤、受击回复等受到攻击触发的时点"), an element 损伤 (its own event), 无来源 damage
 * (no source to strike back) or another counter / reflection (tags 'counter' / 'reflect': no ping-pong). Community report
 * of 2026-10-06 (item 30): it took enemy attacks only, so 深溟巢涌者's pulse never set a counter off.
 * @param {DamagedEv} ctx
 */
export const byEnemyAttack = (ctx) => {
  const s = ctx.source, d = ctx.dmg;
  if (!s || s.side !== 'enemy' || !d || d.sourceless || ctx.type === 'element' || isHpLoss(d)) return false;
  return !(Array.isArray(d.tags) && (d.tags.includes('counter') || d.tags.includes('reflect')));
};
/**
 * `damaged` ctx of a damage that removed HP and can give 受击回复 SP — the engine's rule (damage.js applyHpLoss: not a 流失
 * (`noSp`, Battle.loseHp), not an element 损伤), whatever its source: an attack, a zone, the 无来源 源石溶剂 tick.
 * @param {DamagedEv} ctx
 */
export const hurtSpDamage = (ctx) => !!ctx.dmg && !ctx.dmg.noSp && ctx.type !== 'element' && ctx.amount > 0;
/**
 * Tell the view a unit's deploy direction changed in mid-battle: its model and facing ring follow (shared/protocol.js fxDir).
 * b.snap carries no direction, so a kit setting `unit.dir` without this turns only the range
 * (test/content/kit-facing.test.js).
 * @param {Battle} battle @param {Unit} u
 */
export const tellDir = (battle, u) => battle.fx('turnDir', { x: u.x, y: u.y, id: u.id, dir: u.dir });
/** A timed skill is running (no SP may be gained). @param {Unit} u */
export const skillBusy = (u) => !!(u.skill && u.skill.active && u.skill.isTimed);
/** Give SP unless a timed skill is running (AK: no SP gain during a skill). @param {Unit | null | undefined} u @param {number} n @param {string} [reason] */
export function giveSp(u, n, reason = 'talent') {
  if (!u || !u.skill || u.skill.noSkill || skillBusy(u) || !(n > 0)) return 0;
  return u.skill.gainSp(n, reason);
}

/**
 * 'hit' handler for damage dealt BY `unit` (pre-mitigation; mutate ctx.dmg).
 * @param {Battle} battle @param {Unit} unit @param {(ctx: HitEv) => void} fn @param {number} [priority]
 */
export function onHitBy(battle, unit, fn, priority = 0) {
  return battle.on('hit', (/** @type {HitEv} */ ctx) => { if (ctx.source === unit && ctx.target && ctx.target.side === 'enemy') fn(ctx); }, { owner: unit, priority });
}
/** 'hit' handler for damage dealt TO `unit`. @param {Battle} battle @param {Unit} unit @param {(ctx: HitEv) => void} fn @param {number} [priority] */
export function onHitOn(battle, unit, fn, priority = 0) {
  return battle.on('hit', (/** @type {HitEv} */ ctx) => { if (ctx.target === unit) fn(ctx); }, { owner: unit, priority });
}
/** 'damaged' handler for damage dealt TO `unit`. @param {Battle} battle @param {Unit} unit @param {(ctx: DamagedEv) => void} fn @param {number} [priority] */
export function onDamagedOn(battle, unit, fn, priority = 0) {
  return battle.on('damaged', (/** @type {DamagedEv} */ ctx) => { if (ctx.target === unit) fn(ctx); }, { owner: unit, priority });
}

/**
 * 庇护 (gamedata_const ba.protect "受到的物理和法术伤害降低相应比例（同名效果取最高）"; PRTS 术语释义 庇护): ONE effect per unit
 * whoever grants it — battle.applyStrongest under this key, the strongest value holds and a weaker one resumes when it
 * outlasts it. (遥's bubbles are a separate key, the client's damage_resistance[bonus] — they multiply with it.)
 */
export const PROTECT = 'protect';
/** The mods of a 庇护 value: physical and arts damage taken ×(1 − v). @param {number} v */
export const protectMods = (v) => ({ physTakenMul: 1 - v, artsTakenMul: 1 - v });
/** A hold that outlives one tick and lapses in the next: refreshed every tick while its condition lasts. */
export const PROTECT_TICK_HOLD = 1.5 * TICK;
/**
 * Hold 庇护 `value` on `target` for `duration` s (the shared PROTECT effect).
 * @param {import('../../../Battle.js').Battle} battle @param {import('../../../units.js').Unit} target @param {number} value
 * @param {number} duration @param {import('../../../units.js').Unit | null} [source]
 */
export function holdProtect(battle, target, value, duration, source = null) {
  if (value > 0) battle.applyStrongest(target, PROTECT, { duration, value, mods: protectMods, source });
}

/**
 * Targetable enemies inside `grid` (relative to the unit; null ⇒ current range), best targets first.
 * @param {Battle} battle @param {Unit} unit @param {Grid | null | undefined} grid
 * @param {{ n?: number, priority?: string | null, canHitFly?: boolean, groundOnly?: boolean }} [opts]
 * @returns {Unit[]}
 */
export function enemiesInGrid(battle, unit, grid, { n = 0, priority = null, canHitFly = true, groundOnly = false } = {}) {
  const keys = grid ? absoluteRangeKeys(grid, unit.tileR, unit.tileC, unit.dir, 0) : unit.rangeKeys;
  const list = battle.enemiesInKeys(keys, unit, { canHitFly, groundOnly });
  sortEnemyTargets(battle, unit, list, priority ?? unit.profile?.priority ?? null);
  return n > 0 && list.length > n ? list.slice(0, n) : list;
}
/**
 * Deployed allies (no devices) whose tile is inside `grid` relative to `unit` (null ⇒ current range) — never a 孤立 unit
 * (炎佑: Battle.allySelectable), as Battle.alliesInGrid.
 * @param {Battle} battle @param {Unit} unit @param {Grid | null} [grid]
 * @returns {Unit[]}
 */
export function alliesInGridOf(battle, unit, grid = null) {
  const set = grid ? new Set(absoluteRangeKeys(grid, unit.tileR, unit.tileC, unit.dir, 0)) : (unit.rangeKeySet || new Set(unit.rangeKeys || []));
  return battle.allyUnits.filter((/** @type {Unit} */ a) => a.alive && a.deployed && !a.hidden && a.kind !== 'device' && set.has(a.tileR * COLS + a.tileC) && battle.allySelectable(a, unit));
}
/** Any targetable enemy in the unit's current range. @param {Battle} battle @param {Unit} unit */
export const enemyInRange = (battle, unit) => battle.enemiesInKeys(unit.rangeKeys, unit, { canHitFly: true }).length > 0;

/** Run `fn` once per battle for `key` (battle-wide handlers shared by several units). */
/** @type {WeakMap<Battle, Set<string>>} */
const ONCE = new WeakMap();
/** @param {Battle} battle @param {string} key @param {() => void} fn */
export function once(battle, key, fn) {
  let s = ONCE.get(battle);
  if (!s) ONCE.set(battle, (s = new Set()));
  if (s.has(key)) return;
  s.add(key);
  fn();
}

/** Permanent talent stat buff (survives death / redeploy). @param {Battle} battle @param {Unit} unit @param {string} key @param {Record<string, number>} mods */
export function statBuff(battle, unit, key, mods) {
  /** @type {Record<string, number>} */
  const m = {};
  for (const [k, v] of Object.entries(mods)) if (Number.isFinite(v) && v !== 0 && !(k.endsWith('Mul') && v === 1)) m[k] = v;
  if (Object.keys(m).length) battle.addBuff(unit, { key, mods: m, persist: true, allowDead: true, tags: ['talent'] });
}

/**
 * Keep buff `key` on `unit` exactly while cond() holds (checked every tick). `mods` may be a function.
 * @param {Battle} battle @param {Unit} unit @param {string} key @param {() => unknown} cond
 * @param {Bb | (() => Bb) | null} mods @param {Bb} [extra]
 */
export function toggleBuff(battle, unit, key, cond, mods, extra = {}) {
  const check = () => {
    const want = up(unit) && !!cond();
    const has = unit.findBuff(key);
    if (want && !has) battle.addBuff(unit, { key, mods: typeof mods === 'function' ? mods() : mods, tags: ['talent'], ...extra });
    else if (!want && has) battle.removeBuff(unit, key);
  };
  battle.on('tick', check, { owner: unit });
  battle.on('battleStart', check, { owner: unit });
  battle.on('deploy', (/** @type {DeployEv} */ ctx) => { if (ctx.unit === unit && battle.started) check(); }, { owner: unit });
}

/**
 * Aura while `unit` is on the field: every `interval` s, allies passing `select(a)` get buff `key` for slightly longer
 * than the interval. Several sources of the same aura never stack: the strongest `value` wins. `visible`: the buff is
 * announced to the view (its official buff carries an effect).
 * @param {Battle} battle @param {Unit} unit
 * @param {{ key: string, select: (a: Unit) => unknown, mods: Bb | ((a: Unit) => Bb), value?: number, interval?: number,
 *   visible?: boolean }} opts
 */
export function installAura(battle, unit, { key, select, mods, value = 0, interval = 0.5, visible = false }) {
  battle.every(interval, () => {
    if (!up(unit)) return;
    for (const a of /** @type {Unit[]} */ (battle.alliesFor(unit))) {
      if (!select(a)) continue;
      const cur = /** @type {BuffRec | null} */ (a.findBuff(key));
      if (cur && cur.source !== unit && (cur.data?.v ?? 0) > value && cur.timeLeft > 0.05) continue;
      battle.addBuff(a, { key, duration: interval + 0.1, mods: typeof mods === 'function' ? mods(a) : mods, source: unit, data: { v: value }, tags: ['aura'], ...(visible ? { visible } : null) });
    }
  }, { owner: unit, immediate: true });
}

/** Extra natural SP recovery (+perSec) while cond() holds (hooks the per-tick 'time' SP gain). @param {Battle} battle @param {Unit} unit @param {number} perSec @param {() => unknown} cond */
export function spTimeBonus(battle, unit, perSec, cond) {
  if (!(perSec > 0)) return;
  battle.on('spGain', (/** @type {{ unit: Unit, reason: string, amount: number }} */ ctx) => {
    if (ctx.unit === unit && ctx.reason === 'time' && cond()) ctx.amount += perSec * battle.dt;
  }, { owner: unit });
}

/** Module "攻击范围内敌人的隐匿效果失效": stealthed enemies inside the current range are revealed. @param {Battle} battle @param {Unit} unit @param {number} [interval] */
export function installReveal(battle, unit, interval = 0.2) {
  battle.every(interval, () => {
    if (!up(unit) || !unit.rangeKeySet) return;
    for (const e of battle.enemies) {
      if (!e.alive || e.hidden || !e.s.flags.stealth || !bodyInRange(e, unit.rangeKeySet)) continue;
      const was = !!e.s.flags.reveal;
      if (battle.applyStatus(e, 'reveal', { duration: interval + 0.1, source: unit }) && !was) battle.fx('reveal', { x: e.x, y: e.y, id: e.id });
    }
  }, { owner: unit });
}

/**
 * 灵知 / 流明 S2's charge stages (2026-10-22, docs/rules/audio.md 「버프·커스텀 트리거 소리」): gnosis_s_2[eff_cond] /
 * lumen_s_2[eff_cond] (every 0.1 s): 1 charge creates [effect1] (audioSignal gnosis_s_2[audio1] / lumen_s_2[audio1]) unless
 * held, 2 charges replace it by [effect2] ([audio2]) unless held; a cast clears both (*_enhance_judge), and 0 charges too.
 * `n` is the kit's 'charges' (-1 at a cast); the stage held is `unit.mem.chargeStage` (cleared by each deployment, as the
 * client's buffs leave with her). Returns the 'charges' event's sound key (`gnosis:s2:1` …) or null.
 * @param {Unit} unit @param {'gnosis' | 'lumen'} who @param {number} n
 */
export function chargeStageKey(unit, who, n) {
  if (n <= 0) { unit.mem.chargeStage = 0; return null; }
  const k = n >= 2 ? 2 : 1;
  if ((unit.mem.chargeStage ?? 0) === k) return null;
  unit.mem.chargeStage = k;
  return `${who}:s2:${k}`;
}

/**
 * Lingering area (spores, alchemy units): `onPulse(battle)` runs immediately and then every `interval` s,
 * `round(duration / interval)` times in total. Not owned by the caster: it keeps working after the caster falls.
 * `flight` (s): a projectile thrown to the spot first (a timed skill's ProjectileToTileAbility, modes.json skills[i].throw):
 * the 'zone' fx goes at the throw and carries it (render/fxgame.js zoneFx flies the throw and plays the reach effects as it
 * lands), and the pulses start as it reaches, after `onReach`.
 * @param {Battle} battle
 * @param {Unit} caster
 * @param {{ x: number, y: number, radius: number, duration: number, interval?: number, skill?: string, k?: string, flight?: number,
 *   onReach?: (battle: Battle) => void, onPulse: (battle: Battle) => void, onEnd?: (battle: Battle) => void }} opts
 */
export function makeZone(battle, caster, { x, y, radius, duration, interval = 1, skill, k, flight = 0, onReach, onPulse, onEnd }) {
  const total = Math.max(1, Math.round(duration / interval));
  const fly = flight > 0 ? flight : 0;
  let n = 0;
  // `k`: its sound (audio.js kitKeys)
  battle.fx('zone', { x, y, radius, dur: fly + duration, ...(fly ? { flight: fly } : {}), id: caster.id, skill, ...(k ? { k } : {}) });
  const pulses = (/** @type {Battle} */ b) => b.every(interval, (/** @type {Battle} */ b2, /** @type {Scheduled} */ sc) => {
    onPulse(b2);
    if (++n >= total) { sc.cancel(); if (onEnd) onEnd(b2); }
  }, { immediate: true });
  if (!fly) { if (onReach) onReach(battle); pulses(battle); return; }
  battle.after(fly, (/** @type {Battle} */ b) => { if (onReach) onReach(b); pulses(b); });
}

/**
 * A tile a summon may take: inside the field and not reserved (Battle.isReservedTile: nobody on it, no knocked-out
 * operator lying there, not the home tile of a board unit that has not deployed yet / waits to redeploy — a summon
 * there would stop that operator from redeploying until it leaves).
 * @param {Battle} battle @param {number} r @param {number} c @param {Unit | null} [src]
 */
export function summonTileFree(battle, r, c, src = null) {
  return Number.isInteger(r) && Number.isInteger(c) && battle.grid.inRect(r, c) && !battle.isReservedTile(r, c, null, src);
}

/**
 * The tiles of `keys` (default: `unit`'s range) its skill may put a summon on: free (summonTileFree) and deployable — melee
 * tiles, with `ranged` the ranged ones too.
 * @param {Battle} battle @param {Unit} unit @param {{ ranged?: boolean, keys?: Iterable<number> }} [opts]
 * @returns {Tile[]}
 */
export function summonTiles(battle, unit, { ranged = false, keys = unit.rangeKeys ?? [] } = {}) {
  /** @type {Tile[]} */
  const out = [];
  for (const k of keys) {
    const r = Math.floor(k / COLS), c = k % COLS;
    if (summonTileFree(battle, r, c, unit) && battle.grid.canStand(r, c, { ranged })) out.push([r, c]);
  }
  return out;
}

/**
 * The first `need` of `tiles` ([r, c], free tiles of `unit`'s range) in the order of the official TileSelector filter
 * BETTER_ENEMY_WITH_COLLIDER with `_alwaysRandomInTheEnd` (`TileSelector._DoFilter`; 黑键 S2, W S2, 迷迭香 S3, 蜜蜡 S2, 风丸 S2 — PRTS 备注 "可选敌人中点所在
 * 地块（按地块上所有可选敌人中最高仇恨值降序）>距离其它可选敌人最近地块>其它地块（随机排序）"): ① the tiles a selectable enemy
 * (`profile`) stands on, by the best of them in the hatred order (`_CheckHatredEnemyOnTile`); ② then, for each selectable
 * enemy of `unit`'s range in the hatred order (the selector's own targets: OnPostFilter HATRED_DES), the tile of `tiles`
 * nearest it — none when that one is already taken (`_GetNearestTile` looks at all of them, the first of equal distances);
 * ③ then the rest at random (battle.rng). The list is reordered by swaps, as the client's.
 * `keys`: the selector's own range where it is not the unit's.
 * @template {ReadonlyArray<number>} T
 * @param {Battle} battle @param {Unit} unit @param {T[]} tiles @param {number} need @param {object} profile
 * @param {number[]} [keys]
 * @returns {T[]}
 */
export function betterEnemyTiles(battle, unit, tiles, need, profile, keys = unit.rangeKeys ?? []) {
  const list = tiles.slice();
  const n = Math.min(need, list.length);
  if (!(n > 0)) return [];
  const swap = (/** @type {number} */ a, /** @type {number} */ b) => { const t = list[a]; list[a] = list[b]; list[b] = t; };
  const foes = /** @type {Unit[]} */ (sortEnemyTargets(battle, unit, battle.enemiesInKeys(keys, unit, profile), null));
  /** @type {Map<number, number>} */
  const rank = new Map();
  foes.forEach((e, i) => { const k = posKey(e); if (!rank.has(k)) rank.set(k, i); });
  const rankOf = (/** @type {T} */ [r, c]) => rank.get(r * COLS + c) ?? Infinity;
  let picked = 0;
  for (let i = 0; i < list.length; i++) if (rankOf(list[i]) !== Infinity) swap(picked++, i);   // ①
  const head = list.slice(0, picked).sort((a, b) => rankOf(a) - rankOf(b));
  for (let i = 0; i < picked; i++) list[i] = head[i];
  for (const e of foes) {   // ②
    if (picked >= n) break;
    let best = -1, bd = Infinity;
    for (let i = 0; i < list.length; i++) {
      const dx = list[i][1] - e.x, dy = list[i][0] - e.y, d = dx * dx + dy * dy;
      if (d < bd) { bd = d; best = i; }
    }
    if (best >= picked) swap(picked++, best);
  }
  if (picked < n) {   // ③
    const rest = list.slice(picked);
    battle.rng.shuffle(rest);
    for (let i = 0; i < rest.length; i++) list[picked + i] = rest[i];
  }
  return list.slice(0, n);
}

/** Skill spec kind for an instant skill with (possible) charges. @param {{ skill?: { maxCharges?: number } | null } | null | undefined} def */
export const instantKind = (def) => ((def?.skill?.maxCharges ?? 1) > 1 ? 'charges' : 'instant');

/**
 * SkillRecord `skillId` of a raw chess record (DESIGN §16 operator loadouts): the selected skill (`chess.skill`) or one of
 * `chess.skills[]` (every skill of the chess at its level — bb, duration, rangeGrid, trigger). Null when absent.
 * A kit's `skills` map builds every entry from its own record, so each spec is right whichever skill is selected.
 * @param {KitChess} chess @param {string} skillId
 */
export function skillRec(chess, skillId) {
  if (chess?.skill && (chess.skill.skillId ?? chess.skill.id) === skillId) return chess.skill;
  return (chess?.skills ?? []).find((s) => s && s.skillId === skillId) ?? null;
}
/** Blackboard of skill `skillId` of a raw chess record ({} when absent). @param {KitChess} chess @param {string} skillId */
export const skillBbOf = (chess, skillId) => skillRec(chess, skillId)?.bb ?? {};

/**
 * Skill blackboard `base_attack_time` → engine batPct of this chess's base attack time. The value is a FLAT change of
 * the base attack time in seconds (AK attribute ADDITION: 送葬人 −0.5 on 2.3 s "少量缩短(-0.5)" ⇒ 1.8 s, 红豆 +0.5
 * "略微增大(+0.5)" — the same convention as the tier-4 / tier-5 kits), except a positive value described as a shortening, which is
 * the new interval ratio (深靛 0.7 "攻击间隔略微缩短" ⇒ ×0.7). The convention is per skill in AK: skills PRTS lists as
 * a ratio (雷蛇 反击电弧 "+70%", 古米 食粮烹制 "+130%", 深靛 灯塔守卫者 "-80%") use batPct = value directly, not this.
 * @param {unknown} v @param {KitChess} [chess] @param {string} [desc]
 */
export function batMod(v, chess = null, desc = '') {
  const x = num(v, 0);
  if (!x) return 0;
  if (x > 0 && x < 1 && /间隔[^，。；]*缩短/.test(desc)) return x - 1;
  const bat = num(chess?.stats?.bat, 1) || 1;
  return Math.max(-0.9, x / bat);
}
/** "周围8格" = Chebyshev ring 1 ⇒ Euclidean radius covering the 8 neighbours. */
export const RING1 = 1.5;
