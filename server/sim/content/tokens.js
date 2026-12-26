// server/sim/content/tokens.js — summons / tokens (data/tokens.json), the 炎 bond summon “炎佑” and band map characters.
//
// Kits: `kits[tokenId] = (bb, raw, def) => Kit` (content/index.js resolves token kits here). bb = the token's skill
// blackboard of the owner-level variant, raw = the tokens.json record, def = normalised token def (variant merged:
// stats / talents / trait / skill at the owner's phase — a golden owner gets the `_b` variant).
// Every tokenId of data/tokens.json has a kit, so `battle.spawnToken(owner, tokenId, r, c)` works with data defaults
// even when the summoner's kit passes no options:
//   医疗探机      heal profile (data), untargetable, self-destructs after its withdraw skill time (10 s); out of reach of
//                 enemies, tiles and heals by its entity category TRAP_OR_ITEM (data `trapCategory`; healDrone)
//   诅咒娃娃      no attack, aura: enemies in its range ATK/DEF + bb.atk/bb.def (−25 %/−30 %), 15 s (skill duration;
//                 out of reach by its category, as 医疗探机);
//                 leaves when 巫恋 leaves (PRTS 备注) — the drone stays when 赫默 leaves (PRTS 医疗探机 备注)
//   沙之碑        on appear: owner ATK × atk_scale arts + stun (skill range 3×3), blocks 3 (no attack), talent duration 20 s
//   战术装备      on appear: stun around (bb.stun), blocked enemies DEF + talent def (−160), talent duration 25 s
//   “小自在”      arts melee blocker, talent duration 25 s; kills emit `summonKill` (夕's 化境 is the 夕 kit's job)
//   斯卡蒂的海嗣  untargetable range extension of 浊心斯卡蒂: her trait's 生命回复速度 on the allies in its range (owner
//                 ATK × trait ratio /s);
//                 while the owner's skill runs: owner ATK × atk_scale true dmg/s to enemies + 鼓舞 owner ATK × bb.atk;
//                 talent duration 25/30 s, then redeploys after respawnTime (30/25 s, DP cost from data); 无敌 (its prefab's
//                 passive, holdInvincible) and 禁疗 (the data's `abnormal`)
//   “耀阳”        on appear: owner ATK × atk_scale true + stun in the skill grid (+1 hit if the previously deployed
//                 operator is 卡西米尔); golden trait ×atk_scale vs blocked enemies; lasts while the owner's skill runs
//   纸偶          on appear: token ATK × damage_scale arts to the 8 surrounding tiles; does not block (data)
//   狼群          “狼影” 2→3 (+1 per talent interval): block = shadows, hits = shadows; fatal with >1 shadow ⇒ lose one,
//                 full HP; its and 伺夜's attacks ignore def_penetrate_fixed DEF of enemies it blocks; while 伺夜's
//                 timed skill runs every attack damage instance (each bite) of the pack / 伺夜 on an enemy it blocks
//                 adds 伺夜 ATK × bb scale arts; module: ×damage_scale damage from enemies it blocks; is its owner's
//                 tactician 援军 (1.5× trait), leaves with it; the fatal hit on its last shadow (or a 撤退) ⇒ 战术点形态
//                 for the talent interval, then back on its tile with 1 shadow (installWolfTacticalPoint, both packs)
//   流形          copy skill (SP from data, golden +sp; starts only when an operator can be copied, else waits ready):
//                 copies scale × HP/ATK/DEF/RES, block, BAT/ASPD, range and the damage type of the nearest allied
//                 operator; no attack before its copy; ranged copy splits every N attacks (clone lasts the talent
//                 interval), melee copy steals ATK/DEF per hit (capped); killed ⇒ back uncopied after the talent interval
//                 (never while 缪尔赛思 is down: her redeploy brings it back; split clones are never her 援军)
//   香槟炸弹      trap: swings at the first ground enemy whose position is on its tile — owner ATK × atk_scale phys (+1
//                 hit after duration_switch s on the field) and sluggish; the bomb is used up ('expired', never a
//                 knock-out; its blast fx carries `consumed: true` so clients play the explosion, not a death sound); no
//                 enemy, terrain or ally effect reaches it (its data category TRAP_OR_ITEM); it leaves with
//                 琳琅诗怀雅 when she leaves the field for any reason (installOwnerExit)
//   从不混淆的方向 untargetable marker; when the owner's skill ends it vanishes and the owner returns to its tile
//   黄金盟誓      attacks deal true damage (trait); lasts while the owner's skill runs; 维娜 S3 places one on every
//                 free deployable tile around her (kits/ops/op-siege2.js) — its spawn never checks the deploy limit
//   防护单元      untargetable, invulnerable device placed by the player (a hand piece, user playtest #6): shield =
//                 凯瑟琳 max HP × max_shield_ratio on the operator in its range (range 1-1: the tile it faces), of any
//                 player; effects do not stack — `cathy:shield`, read by 凯瑟琳 S1 岁月锻打 —, in full whenever it takes a
//                 new operator, refilled by shield_ratio_each_trigger /s when the target was not hit for `interval` s
//                 (catShield; 凯瑟琳 S2 refills it each second: kits/ops/op-cathy.js)
//   投递坐标 / 风雪之眼 / 保护目标  inert pieces (no attack; 风雪之眼 untargetable) — their effects belong to the owner kit
//   炎佑 (enemy_9012_acloon)  flying ally: flies after the highest-aggro enemy of the field and hovers over it, stays
//                 put when there is none; 3-target arts + burn on every hit, 元素脆弱 aura, 祛恶之焰 channel (yanyouKit)
//   预备干员-医疗 / Touch (band map characters)  generic kit / 恳切福音 kit
// Common rules: the data `deployLimit` is the hand's count; nothing on the field is withdrawn for it, and a skill's spawn
// looks at it only where its prefab says so (SPAWN_CHECKS_LIMIT: none is placed at the limit),
// `summonKill` hook ({ token, owner, victim }) whenever a token kills, lifetimes never outlive a shorter
// `opts.duration`; summon tiles skip `battle.isReservedTile` (home tiles of pieces not deployed yet).
// Managed mode: when the summoner runs a hand-authored kit (content/kits), the owner-coupled parts of its summon
// (海嗣 pulses, 纸偶 burst, 流形 copy/steal/split/respawn/guard, 狼群 S3 bonus & DEF ignore) are
// left to that kit; kits that pass `opts.kit` to spawnToken replace these token kits entirely.
// Tacticians (伺夜/缪尔赛思): the player's board 狼群/流形 piece deploys right before its owner so the owner's kit
// sees its 援军 standing; with the engine's default reinforcement the talent token replaces the generic 援军. Without
// a board piece 缪尔赛思's 流形 (the engine's default reinforcement) takes a tactical point: a free walkable tile of
// the owner's range on an enemy ground path first (`tacticalPoint`), then the one nearest to the owner — 伺夜's 狼群
// does not (kits/tier3.js, GitHub #202: the pack deploys only through the player's deployment).
// Placed summons (PRTS 卫戍协议/帮助 §作战阶段; user playtest #6): every board summon piece marks the tile its summon
// deploys on. The talent ones the owner holds from the start (狼群, 海嗣, 流形, 凯瑟琳's devices) deploy with the
// board, after the operators. A skill's summon (赫默's 医疗探机, 巫恋's 诅咒娃娃: "获得一个…") also deploys once with the
// board, for free and ignoring the holding ("在赫默的技能未开启前未持有该召唤物，但作战开始时无视持有状态自动部署1个";
// settled by the user after playtest #6 — shared/constants.js SKILL_SUMMON_START_DEPLOY, re-exported here; false =
// the playtest #4 reading, `deferDeploy`: off the field until the skill). Then it is docked on its tile
// (`dockSkillSummons`; the tile stays reserved) and takes the field there each time the owner's skill gives one
// (`releaseSkillSummon`; PRTS "若战场区初始部署有召唤物，若召唤物在战斗期间退场，将在满足条件后立即原地再部署1个"): one
// in stock at most ("最多可库存1个"), after the token's redeploy time once it left, free [ASSUMED: no DP], never while
// its owner is off the field — a stocked one deploys in the first deployment pass after the owner is back (every
// return goes through the engine's automatic deployment, one piece of the field per 0.2 s pass: Battle.awaitRedeploy). A skill's summon or a device
// (凯瑟琳) that was not placed never appears (the hidden 待部署区 deploys nothing by itself), nor does 海嗣; 缪尔赛思's
// 流形 still comes as 援军 on a tactical point (above), while 伺夜's 狼群 comes only where the player placed it.
// Fallbacks (only while the summoner still uses the generic kit — a hand-authored kit takes over): skill summons
// (赫默/巫恋 through their placed pieces as above; 蜜蜡/风丸/维娜/耀骑士临光/迷迭香 S3 on a tile of their own) spawn at
// skill start — also under a hand-authored kit when only the SELECTED skill runs the generic spec (a non-default skill
// the kit has no `skills` entry for) — and 夕 spawns 小自在 on its first attack.
// Operator loadouts (DESIGN §16): variants, `sources` and counts are those of the owner's selected skill / module
// (variantOf / tokenSources: getToken(id, owner.defId, owner.def.loadout)); a skill summon runs only when that skill
// makes the token (Battle.spawnToken also refuses summons the owner's loadout does not produce).
//
// Exports for other content: ownVariant (the owner's variant of a token record), spawnYanyou, spawnMapChar, findSummonTile, summonToken, tacticalPoint, wolfShadows,
// startCountdown (a summon's life on its SP bar, data `lifeBar`, shared with the kits that time it),
// holdInvincible (a marker summon's 无敌, shared with 乌尔比安's kit, kits/ops/op-ulpia.js),
// wolfShadowInterval, installWolfTacticalPoint, wolfTacticalPoint, wolfSwitchBack, wolfGrowth (the 狼群's 战术点形态, its
// switch out of Recharge and its 狼影 cycle, shared with the
// 伺夜 kit's own pack, kits/ops/op-vigil.js), releaseSkillSummon, SKILL_SUMMON_START_DEPLOY, CAT_SHIELD_KEY,
// TOKEN_IDS; mapCharTalents and touchGospel (Touch's 攫升 / 超脱 and 恳切福音, shared with the Touch 补位 stand-in kit,
// kits/ops/standin-acmedc.js).

import { COLS, ROWS, STAGE_COLS, MOVE_SCALE, FORCED_EXIT, TICK } from '../constants.js';
import { absoluteRangeKeys, sortEnemyTargets, canTargetEnemy } from '../targeting.js';
import { allyMode } from '../ai.js';
import { atRootTile, bodyInRange } from '../body.js';
import { hasHp, isHpLoss } from '../damage.js';
import { genericKit } from './generic.js';
import { bardRegen } from '../professions.js';
import { normDir, localOrder } from '../dir.js';
import { SKILL_SUMMON_START_DEPLOY } from '../../../shared/constants.js';
import { wideSpan, wideShift } from '../wideStage.js';
import { hypot } from '../detmath.js';
import { stopSteps } from '../projectiles.js';
import { atPotential } from '../../../shared/potential.js';
import { hasPower } from './kits/shared/powers.js';

/** @import { Battle } from '../Battle.js' */
/** @import { Unit } from '../units.js' */
/** @import { SkillCtx } from '../skills.js' */
/** @import { Def } from './index.js' */
/** @import { DeployEv } from './support/index.js' */
/** @import { MetaRegistry } from '../../match/effectsMeta.js' */
/** @import { Profile } from '../professions.js' */
/** @import { SkillRuntime } from '../skills.js' */
/** @import { Scheduled } from '../battle/hooks.js' */
/**
 * A token kit (content/index.js Kit) with its skill hooks typed, and a kit function of `kits` (header).
 * @typedef {Record<string, any>} Rec any: a data record (a blackboard, a tokens.json record, a talent) read by key, as shared/loadoutRecord.js types its records
 * @typedef {(ctx: SkillCtx) => unknown} SkillHook
 * @typedef {{ [key: string]: unknown, onStart?: SkillHook, onTick?: SkillHook, onEnd?: SkillHook, onHit?: SkillHook,
 *   autoTrigger?: SkillHook }} TokenSkill
 * @typedef {{ [key: string]: unknown, skill?: TokenSkill | null, talents?: Rec[], trait?: Profile,
 *   install?: (battle: Battle, unit: Unit) => void }} TokenKit
 * @typedef {(bb: Rec, raw: Rec, def: Def | null) => TokenKit} TokenKitFn
 * @typedef {{ grid?: ReadonlyArray<ReadonlyArray<number>> | null, melee?: boolean, at?: { x: number, y: number } | null }} TileOpts
 */

/** @param {unknown} v @param {number} [d] */
const num = (v, d = 0) => (typeof v === 'number' && Number.isFinite(v) ? v : (typeof v === 'string' && v.trim() !== '' && Number.isFinite(+v) ? +v : d));
const GRID_3X3 = Object.freeze([[1, -1], [1, 0], [1, 1], [0, -1], [0, 0], [0, 1], [-1, -1], [-1, 0], [-1, 1]]);
const GRID_PLUS = Object.freeze([[1, 0], [0, -1], [0, 0], [0, 1], [-1, 0]]);
/** Buff key of the 爬行号·防护单元 shield on an operator (凯瑟琳 S1 岁月锻打 buffs the operators holding one). */
export const CAT_SHIELD_KEY = 'cathy:shield';
/** Override group of 凯瑟琳 S2's buff cathy_s_2[aura]; its `data.ratio` replaces the device's shield_ratio_each_trigger. */
export const CAT_OVERWRITE = 'cathy:overwrite';

export const TOKEN_IDS = Object.freeze({
  healDrone: 'token_10000_silent_healrb',
  curseDoll: 'token_10006_vodfox_doll',
  obelisk: 'token_10011_beewax_oblisk',
  rosmonGear: 'token_10012_rosmon_shield',
  duskDragon: 'token_10015_dusk_drgn',
  seaborn: 'token_10017_skadi2_dedant',
  radiantSword: 'token_10019_nearl2_sword',
  paperDoll: 'token_10022_kazema_shadow',
  wolfPack: 'token_10028_vigil_wolf',
  manifold: 'token_10030_mlyss_wtrman',
  champagne: 'token_10031_swire2_gdtrap',
  ulpiaMarker: 'token_10039_ulpia_block',
  goldenOath: 'token_10040_siege2_vlion',
  catShield: 'token_10041_cathy_catsld',
  deliveryTarget: 'token_10056_angel2_target',
  eagle1: 'token_10057_svash2_eagle1',
  eagle2: 'token_10057_svash2_eagle2',
  eagle3: 'token_10057_svash2_eagle3',
  iceTarget: 'token_10058_sbell2_icetgt',
  yanyou: 'enemy_9012_acloon',
  reserveMedic: 'char_605_cmedic',
  touch: 'char_613_acmedc',
});

// ---------------------------------------------------------------------------------------------------------------
// battle state & small helpers

const STATE = new WeakMap();
/** @param {Battle} battle */
function stateOf(battle) {
  let s = STATE.get(battle);
  if (!s) { s = { lastOp: new Map(), catHolds: new Map() }; STATE.set(battle, s); }
  return s;
}

/**
 * One 爬行号·防护单元's buff on an operator (the client's catsld_t_1): `start` as it comes into force, `refill` its catsld_t_1[core]'s
 * trigger, `next` when its own timer refills next (Infinity: not in force).
 * @typedef {{ seq: number, next: number, start(): void, refill(): void }} CatHold
 */
/** The device buff in force on `a`, whoever's device gives it (the client's catsld_t_1[core]); null = none. @param {Battle} battle @param {Unit} a @returns {CatHold | null} */
export const catCoreOf = (battle, a) => stateOf(battle).catHolds.get(a)?.[0] ?? null;

/**
 * A tokens.json owner variant with the owner's selected skill / module applied (DESIGN §16; the merge of simdata
 * getToken): `bySkill[skillIndex]` (token skill, count, sources) and `byModule[moduleId]` (both hold non-default
 * choices only). `lo` = the owner def's `loadout`.
 * @param {Rec | null} v @param {Rec | null | undefined} lo
 */
function withLoadout(v, lo) {
  if (!v || !lo || typeof lo !== 'object') return v;
  let out = v;
  if (Number.isInteger(lo.skillIndex) && v.bySkill && v.bySkill[lo.skillIndex]) out = { ...out, ...v.bySkill[lo.skillIndex] };
  if (typeof lo.moduleId === 'string' && v.byModule && v.byModule[lo.moduleId]) out = { ...out, ...v.byModule[lo.moduleId] };
  return out;
}

/**
 * The owner's own variant of a token record (chess id, else its normal `_a` sibling; a 自选 piece's: its owner form,
 * `def.tokenOwner`) with its loadout; null if none.
 * @param {Rec} raw @param {Unit} owner
 */
export function ownVariant(raw, owner) {
  const vs = raw?.variants;
  const oid = owner?.def?.tokenOwner ?? owner?.defId;
  if (!vs || typeof vs !== 'object' || !oid) return null;
  const v = vs[oid] ?? vs[String(oid).replace(/_b$/, '_a')] ?? null;
  // at the owner's potential (0.2.2: a 自选 summon's deploy limit / count, the talents — shared/potential.js)
  return v ? withLoadout(atPotential(v, owner.def?.loadout?.potential), owner.def?.loadout) : null;
}

/**
 * Owner-level tokens.json variant of a token unit for its owner's selected skill / module (the def already merges it;
 * this reads fields normaliseToken drops). Without an own variant of the owner: the record's first variant.
 * @param {Unit} unit
 */
function variantOf(unit) {
  const vs = unit.def?.raw?.variants;
  if (!vs || typeof vs !== 'object') return null;
  return ownVariant(unit.def.raw, unit.ownerUnit) ?? Object.values(vs)[0] ?? null;
}

/** First talent blackboard of `def` holding `key`. @param {Def | null} def @param {string} key */
function talentWith(def, key) {
  for (const t of def?.talents ?? []) if (t && t.bb && t.bb[key] != null) return t;
  return null;
}
/** @param {Def | null} def @param {string} key */
const talentBb = (def, key) => talentWith(def, key)?.bb ?? {};

/** Summoner ATK ("相当于攻击力…%" of a summon skill is the summoner's); the token's own ATK without an owner. @param {Unit} u */
const ownerAtk = (u) => (u.ownerUnit && u.ownerUnit.s ? u.ownerUnit.s.atk : u.s.atk);
/** @param {Unit} u */
const ownerOf = (u) => (u.ownerUnit && u.ownerUnit.side === 'ally' ? u.ownerUnit : null);
/**
 * The summoner runs a hand-authored kit (content/kits): owner-coupled effects of its summon (auras driven by the
 * owner, copies, respawns, owner-skill bonuses) are that kit's job — the token kit keeps only its intrinsic rules.
 * Evaluated lazily: board tokens may be set up before their owner's kit is resolved.
 * @param {Unit} u
 */
const managed = (u) => !!(u.ownerUnit && u.ownerUnit.kit && u.ownerUnit.kit.generic !== true);

/** @param {Battle} battle @param {Unit} unit @param {(ctx: DeployEv) => unknown} fn @param {number} [priority] */
function onDeploy(battle, unit, fn, priority = 0) {
  battle.on('deploy', (ctx) => { if (ctx.unit === unit) fn(ctx); }, { owner: unit, priority });
}

/** @param {Battle} battle @param {Unit} unit */
function untargetable(battle, unit) {
  battle.addBuff(unit, { key: 'trait:untargetable', flags: { untargetable: true }, persist: true, allowDead: true });
}

/**
 * 无敌 a marker summon holds from deployment (its prefab's CommonAbilities passive, abnormal flag 5 INVINCIBLE): no damage —
 * a 无视无法选择 hit or a 流失 included — and, with its 不可选中, no status of the other side (battle/status.js). For the
 * kits whose summon has nothing else to give it (投递坐标, 从不混淆的方向); the build leaves flag 5 to the kits
 * (tools/build-data.mjs ABNORMAL_FLAGS, docs/rules/sim.md 「치료 금지와 孤立」).
 * @param {Battle} battle @param {Unit} unit
 */
export function holdInvincible(battle, unit) {
  battle.addBuff(unit, { key: 'trait:invincible', flags: { invulnerable: true }, persist: true, allowDead: true });
}

/**
 * A summon's life on its SP bar starts (call it from the `deploy` hook of each deployment, where its kit schedules its
 * withdrawal): `seconds` from now the bar is empty (Unit.countdown, shown by snapshot.js unitTuple as sp / spMax). Only a
 * summon whose data has `lifeBar` (tools/build-data.mjs tokenLifeBar: its prefab holds a buff whose template runs
 * `SpShowBuff` on itself — 机动盾牌 alone in this mode) gets one; the others are left alone (false) — their HP bar is their
 * HP and no bar shows their life (official client, docs/rules/diy.md '타자기' 수명 막대). Until 2026-12-07 医疗探机,
 * 诅咒娃娃 and 斯卡蒂的海嗣 showed their life on the HP bar (a community report of 2026-10-06 「血量随时间减少」; the official
 * game shows a 海嗣's HP not going down — maintainer, official screen 2026-12-07).
 * @param {Battle} battle @param {Unit} unit @param {number} seconds
 */
export function startCountdown(battle, unit, seconds) {
  const s = num(seconds, 0);
  if (!unit || !unit.def?.lifeBar || !(s > 0)) return false;
  unit.countdown = { from: battle.time, until: battle.time + s };
  return true;
}

/**
 * A running life bar gets `seconds` longer (机动盾牌: 涤火杰西卡's S1 adds to its life buff's time). The bar shows what is
 * left of the whole life, the extension included — official client: the S1 aura's `jckshd_t` is an EXTEND_TIME override
 * (`BuffData.OverrideType` 4) of the shield's own `jckshd_t`, and `Buff.OverrideGroup._DoAddInternal` →
 * `Buff._ExtendRemainingTime` adds its lifetime to both the remaining time and the lifetime of the held buff, whose
 * `Buff.get_remainingRatio` (remaining ÷ lifetime) `Unit.get_spShowedBuffProgress` draws.
 * @param {Unit} unit @param {number} seconds
 */
export function extendCountdown(unit, seconds) {
  const s = num(seconds, 0);
  if (unit?.countdown && s > 0) unit.countdown.until += s;
}

/**
 * Withdraw the token `seconds` after this deployment (the same deployment only); a life bar (startCountdown) runs with it.
 * `dying`: whether that end is a death (Battle.retreat) — the token prefabs' `suicide_after_buff[switch_to_dead]`; the plain
 * `suicide_after_buff` (医疗探机's skill skcom_withdraw) is none.
 * @param {Battle} battle @param {Unit} unit @param {number} seconds @param {boolean} [dying]
 */
function scheduleLifetime(battle, unit, seconds, dying = true) {
  const s = num(seconds, 0);
  if (!(s > 0)) return;
  startCountdown(battle, unit, s);
  const seq = unit.deploySeq;
  unit.mem.expiresAt = battle.time + s;
  battle.after(s, () => { if (unit.alive && unit.deploySeq === seq) battle.retreat(unit, { reason: 'expired', permanent: true, dying }); }, { owner: unit });
}

/** Visible enemies whose body is on any of the absolute tile keys (sim/body.js); auras / bursts hit stealthed ones. @param {Battle} battle @param {Iterable<number>} keys */
function enemiesOnKeys(battle, keys) {
  const set = keys instanceof Set ? keys : new Set(keys);
  const out = [];
  for (const e of battle.enemies) {
    if (!e.alive || e.hidden) continue;
    if (bodyInRange(e, set)) out.push(e);
  }
  return out;
}

/**
 * Appear burst: damage on the enemies of `grid` around the token. Returns victims. Ground
 * enemies only: the official selectors of all four — 沙之碑 (蜜蜡 S2), 迷迭香的战术装备, “耀阳” (`sktok_*` `_targetMotion` WALK:
 * appearStrike below and radiantSword, by their skill prefabs' cast) and 纸偶 (kazema_standin[damage] WALK_ONLY).
 * @param {Battle} battle @param {Unit} unit
 * @param {{ grid?: ReadonlyArray<ReadonlyArray<number>> | null, amount?: number, type?: string, hits?: number,
 *   source?: Unit | null, fx?: string }} opts
 */
function burst(battle, unit, { grid, amount = 0, type = 'phys', hits = 1, source = unit, fx = 'summonBurst' }) {
  const keys = absoluteRangeKeys(grid || GRID_3X3, unit.tileR, unit.tileC, unit.dir, 0);
  const victims = enemiesOnKeys(battle, keys).filter((e) => !e.isFlying);
  for (const e of victims) {
    for (let i = 0; i < hits && e.alive && amount > 0; i++) battle.dealDamage(source, e, { amount, type, isSkill: true, canDodge: false, tags: ['summon', 'burst'] });
  }
  battle.fx(fx, { x: unit.x, y: unit.y, id: unit.id, token: unit.defId, n: victims.length });
  return victims;
}

/**
 * The appear skill of 沙之碑 and 迷迭香的战术装备 (`sktok_beewax` / `sktok_rosmon`, 공식 클라에서 확인: an AppearSkill — cast once
 * as the token is born — whose skill ability is a MeleeAttack with `_waitForAttackEvent`, no clip and `_timeMode` 1, the
 * length of a clip it does not have: 0). The ground enemies of `grid` are taken as the cast starts and struck when the
 * ability's wait for its attack event is over — the skill record's `cast` (skills.js castTiming), and one frame at the
 * least (the wait is max(1, round(time ÷ frame)) fixed frames). Each of them still alive then gets the ability's
 * `_activeBuffs` first, the stun, and then its damage (`amount()`, asked at the strike), dealt by the token. A token that
 * left before its strike took the ability with it. `fx` null: the caller's own event stands for the cast (蜜蜡's kit,
 * which places the 沙之碑 with a kit of its own). docs/rules/sim.md 「스킬 능력이 시전 중이면 SP가 멈춘다」 소환물의 스킬.
 * @param {Battle} battle @param {Unit} unit
 * @param {{ grid?: ReadonlyArray<ReadonlyArray<number>> | null, amount?: (() => number) | null, type?: string, stun?: number, fx?: string | null }} opts
 */
export function appearStrike(battle, unit, { grid, amount = null, type = 'phys', stun = 0, fx = 'summonBurst' }) {
  // (selectable ground enemies: the range effects' rule, docs/rules/diy.md 체크리스트)
  const picked = enemiesOnKeys(battle, absoluteRangeKeys(grid || GRID_3X3, unit.tileR, unit.tileC, unit.dir, 0)).filter((e) => canTargetEnemy(unit, e, null));
  const seq = unit.deploySeq;
  const { wait, opts } = unit.skill?.strikeWait() ?? { wait: 0, opts: {} };
  battle.after(Math.max(TICK - 1e-9, wait), () => {
    if (!unit.alive || !unit.deployed || unit.deploySeq !== seq) return;
    const dmg = amount ? amount() : 0;
    let n = 0;
    for (const e of picked) {
      if (!e.alive) continue;
      n++;
      if (stun > 0) battle.applyStatus(e, 'stun', { duration: stun, source: unit });
      if (dmg > 0 && e.alive) battle.dealDamage(unit, e, { amount: dmg, type, isSkill: true, canDodge: false, tags: ['summon', 'burst'] });
    }
    if (fx) battle.fx(fx, { x: unit.x, y: unit.y, id: unit.id, token: unit.defId, n });
  }, { owner: unit, ...opts });
}

/**
 * Redeploy a placeable token after it was killed (and optionally after it expired), like operators: `delay` s later,
 * on its own tile, paying its DP cost, while its operator stands — in the automatic deployment pass (Battle.awaitRedeploy:
 * one piece a pass, in the board pieces' order). Tokens are otherwise removed for good by the engine — the piece is kept
 * (`removed = false`) so its hooks survive and `battle.redeploy` accepts it.
 * @param {Battle} battle
 * @param {Unit} unit
 * @param {{ delay: number | ((u: Unit) => number), onExpire?: boolean, unlessManaged?: boolean, endsWithOwner?: boolean }} opts
 */
function enableRespawn(battle, unit, { delay, onExpire = false, unlessManaged = false, endsWithOwner = false }) {
  battle.on('death', (ctx) => {
    if (ctx.unit !== unit || battle.finished || unit.mem.isClone || (unlessManaged && managed(unit))) return;
    const r = ctx.reason;
    if (!(r === 'killed' || (onExpire && r === 'expired'))) return;
    const d = num(typeof delay === 'function' ? delay(unit) : delay, -1);
    if (!(d >= 0)) return;
    unit.removed = false;
    unit.mem.respawnAt = battle.time + d;
    unit.mem.cardBack = r === 'expired';   // a card in the hand again: it holds no tile (Battle.isReservedTile)
    battle.awaitRedeploy(unit, (b) => {
      // never while its operator is off the field: the card is out of the hand until the operator stands again (the client's
      // TokenCard `m_hostIsAlive`). `endsWithOwner`: a tactician's 援军, which her redeploy brings back (ensureReinforcement)
      if (unit.ownerUnit && !unit.ownerUnit.alive) { if (endsWithOwner) b.awaitRedeploy(unit, null); return false; }
      return b.time + 1e-9 >= unit.mem.respawnAt && b.redeploy(unit, { free: false });
    });
  }, { owner: unit, priority: -10 });
}

/**
 * Lifetime bound to the owner's running timed skill (the token goes when that activation ends). `dying`: as a death
 * (KillTokens: nearl2_s_3, siege2_s_3[kill_token]), or a plain withdrawal (Battle.retreat).
 * @param {Battle} battle @param {Unit} unit @param {{ dying: boolean }} o
 */
function bindToOwnerSkill(battle, unit, { dying }) {
  onDeploy(battle, unit, () => {
    const o = ownerOf(unit);
    unit.mem.boundActivation = o && o.skill && o.skill.active && o.skill.isTimed ? o.skill.activations : null;
  });
  battle.on('skillEnd', (ctx) => {
    if (!unit.alive || ctx.unit !== unit.ownerUnit || unit.mem.boundActivation == null) return;
    if (ctx.skill.activations === unit.mem.boundActivation) battle.retreat(unit, { reason: 'expired', permanent: true, dying });
  }, { owner: unit });
}

// ---------------------------------------------------------------------------------------------------------------
// placed skill summons (user playtest #6; see the header "Placed summons")

// SKILL_SUMMON_START_DEPLOY (shared/constants.js — also read by the summon card's hint): true = the PRTS reading the
// user settled after playtest #6, the placed piece of a skill's summon also deploys once, for free, at the battle
// start; false = the playtest #4 reading (it comes with the skill). Re-exported for content and tests.
export { SKILL_SUMMON_START_DEPLOY };

/**
 * How the owner's loadout makes a board summon piece of a manually deployable summon (owner-loadout `sources`):
 * 'skill' (only its skill makes it), 'none' (the owner's skill / module makes none — 赫默 on S1 with a drone piece; the
 * match never hands such a card out), else null (a talent summon, or not a placed hand piece).
 * @param {Battle} battle @param {Unit} u
 */
function pieceSource(battle, u) {
  if (!u || u.kind !== 'token' || u.uid == null || !u.ownerUnit || u.ownerUnit.kind !== 'op') return null;
  if (u.def?.raw?.placeable !== true) return null;
  const src = tokenSources(battle, u.defId, u.ownerUnit);
  if (src.includes('talent')) return null;
  if (src.includes('skill')) return 'skill';
  return src.length ? 'none' : null;
}

/**
 * Dock the board pieces of skill summons (before the start): off the field with the board (`deferDeploy`, unless
 * SKILL_SUMMON_START_DEPLOY), and whenever one leaves (10 s drone, 15 s doll) it stays its tile's piece — not removed,
 * its hooks kept, Battle.isReservedTile — ready again after the token's redeploy time (data respawnTime, 5 s). A piece
 * its owner's loadout does not make never deploys.
 * @param {Battle} battle
 */
function dockSkillSummons(battle) {
  for (const u of battle.allyUnits) {
    const how = pieceSource(battle, u);
    if (how === 'none') { u.deferDeploy = true; continue; }
    if (how !== 'skill') continue;
    u.mem.docked = true;
    u.mem.readyAt = -Infinity;
    if (!SKILL_SUMMON_START_DEPLOY) u.deferDeploy = true;
    battle.on('death', (ctx) => {
      if (ctx.unit !== u || battle.finished) return;
      u.removed = false;
      u.mem.readyAt = battle.time + Math.max(0, num(u.base.respawnTime, 0));
      dockWait(battle, u);
    }, { owner: u, priority: -10 });
  }
}

/**
 * A docked piece off the field waits in the automatic deployment pass (Battle.awaitRedeploy — one piece a pass, the
 * client's `_TryDeployAvailableCharacter`): it deploys on its tile, free, once its owner holds one and it is ready. Not
 * while the owner is off the field [ASSUMED: as in the base game, a summon is deployed only while its owner stands] —
 * the stock stays, and the piece deploys in the first pass after the owner is back.
 * @param {Battle} battle @param {Unit} u
 */
function dockWait(battle, u) {
  // a kit that returns the piece its own way (白铁's devices: kits/ops/op-ironmn.js deviceReturn) keeps its wait
  if (u.alive || u.removed || battle.finished || u.redeployTry) return;
  battle.awaitRedeploy(u, (b) => {
    const stock = u.ownerUnit?.mem.summonStock;
    if (!stock || !(stock[u.defId] > 0) || !u.ownerUnit?.alive || b.time + 1e-9 < u.mem.readyAt) return false;
    if (!b.redeploy(u, { free: true })) return false;
    stock[u.defId]--;
    b.fx('summon', { x: u.x, y: u.y, id: u.id, token: u.defId });
    return true;
  });
}

/**
 * The owner's skill gives it one `tokenId` ("获得一个医疗无人机"; at most `cap` in stock — "最多可库存1个"): its placed
 * piece takes the field on its own tile in the next deployment pass (the card is ready: Battle._autoDeployPass, one
 * piece a pass), or as soon as it is ready (the previous one still up / just gone). Nothing when the player placed none
 * (the summon then never appears).
 * @param {Battle} battle @param {Unit | null} owner @param {string} tokenId @param {{ cap?: number }} [opts]
 */
export function releaseSkillSummon(battle, owner, tokenId, { cap = 1 } = {}) {
  if (!owner) return;
  const pieces = battle.allyUnits.filter((t) => t.kind === 'token' && t.defId === tokenId && t.ownerUnit === owner && t.mem.docked);
  if (!pieces.length) return;
  const stock = owner.mem.summonStock || (owner.mem.summonStock = {});
  stock[tokenId] = Math.min(Math.max(1, Math.floor(num(cap, 1))), (stock[tokenId] || 0) + 1);
  owner.mem.stockHold?.();   // (holdSpWhileStockFull: from this cast on, not a tick later)
  for (const p of pieces) if (!p.redeployTry) dockWait(battle, p);
}

/**
 * The owner's SP recovery stops while its skill's stock of `tokenId` is full, until one is spent (the client's
 * `CastTokenSkill.UpdateSpRecovery`: with the prefab's `_stopSpWhenTokenIsFull` the skill holds its owner's SP recovery
 * while the summon's card is full, whatever its ability does — skchr_silent_2, skchr_vodfox_2; PRTS 赫默 S2 备注
 * 「医疗探机库存达到上限后赫默获得阻回，直到库存被消耗为止」). Refreshed every tick, gone a tick after a piece takes the field.
 * docs/rules/sim.md 「스킬 능력이 시전 중이면 SP가 멈춘다」.
 * @param {Battle} battle @param {Unit} unit @param {string} tokenId @param {{ cap?: number }} [opts]
 */
export function holdSpWhileStockFull(battle, unit, tokenId, { cap = 1 } = {}) {
  const full = Math.max(1, Math.floor(num(cap, 1)));
  const hold = () => {
    if (!unit.alive || !unit.deployed || !((unit.mem.summonStock?.[tokenId] ?? 0) >= full)) return;
    battle.addBuff(unit, { key: 'skill:stockFull', duration: 2 * battle.dt, refresh: 'extend', flags: { noSp: true } });
  };
  unit.mem.stockHold = hold;   // releaseSkillSummon asks as the stock grows
  battle.on('tick', hold, { owner: unit });
}

/** @param {Battle} battle @param {number} r @param {number} c */
function inRectTile(battle, r, c) { return Number.isInteger(r) && Number.isInteger(c) && battle.grid.inRect(r, c); }

/**
 * A tile a summon may take: inside the field, nobody on it, and not the home tile of a board unit that has not
 * deployed yet / waits to redeploy (the initial deployment runs one unit after another, a summon must not steal a later
 * unit's tile), nor of another card's board operator (Battle.isReservedTile; `src` the summoner, whose own home may be taken).
 * @param {Battle} battle @param {number} r @param {number} c @param {Unit | null} [src]
 */
export function tileFree(battle, r, c, src = null) {
  return inRectTile(battle, r, c) && !battle.isReservedTile(r, c, null, src);
}

/** @param {Battle} battle */
function mostAdvancedEnemy(battle) {
  let best = null, bd = Infinity;
  for (const e of battle.enemies) {
    if (!e.alive || e.hidden) continue;
    const d = battle.remainingDistance(e);
    if (d < bd - 1e-9 || (Math.abs(d - bd) <= 1e-9 && best && e.spawnSeq < best.spawnSeq)) { bd = d; best = e; }
  }
  return best;
}

/** @param {Unit[]} list @param {number} r @param {number} c @param {number} [rad] */
function countNear(list, r, c, rad = 1) {
  let n = 0;
  for (const u of list) if (Math.abs(Math.round(u.y) - r) <= rad && Math.abs(Math.round(u.x) - c) <= rad) n++;
  return n;
}

/**
 * Pick a summon tile for `owner` (null when none). placement:
 *   'ally'     — any standable tile in the owner's range covering the most injured allies (a healing skill summon that
 *                is no hand piece; 医疗探机 itself is placed by the player — releaseSkillSummon)
 *   'enemy'    — any standable tile in range covering the most enemies (a debuff skill summon that is no hand piece;
 *                诅咒娃娃 itself is placed by the player)
 *   'melee'    — melee-deployable tile in range, on the enemy path and near the enemies first (沙之碑)
 *   'adjacent' — melee-deployable tile among the 8 surrounding tiles (纸偶, 黄金盟誓)
 *   'plus'     — melee-deployable tile among the 4 neighbours (“耀阳”)
 *   'path'     — ground-passable standable tile in range nearest to the leading enemy (香槟炸弹)
 *   'near'     — any standable tile nearest to opts.at ({x,y}) inside the range (小自在)
 * @param {Battle} battle @param {Unit | null} owner @param {string} [placement] @param {TileOpts} [opts]
 * @returns {[number, number] | null}
 */
export function findSummonTile(battle, owner, placement = 'melee', opts = {}) {
  if (!owner || owner.tileR == null) return null;
  let keys;
  if (placement === 'adjacent') keys = absoluteRangeKeys(GRID_3X3, owner.tileR, owner.tileC, owner.dir, 0);
  else if (placement === 'plus') keys = absoluteRangeKeys(GRID_PLUS, owner.tileR, owner.tileC, owner.dir, 0);
  else if (opts.grid) keys = absoluteRangeKeys(opts.grid, owner.tileR, owner.tileC, owner.dir, 0);
  else keys = owner.rangeKeys || [];
  const melee = opts.melee ?? (placement === 'melee' || placement === 'adjacent' || placement === 'plus');
  const enemies = battle.enemies.filter((e) => e.alive && !e.hidden);
  const focus = opts.at ?? mostAdvancedEnemy(battle) ?? owner;
  // injured allies a heal could reach: never 孤立 (Battle.alliesFor) nor 禁疗 units (炎佑, the 禁疗 summons)
  const injured = placement === 'ally'
    ? battle.alliesFor(owner, owner.ownerId).filter((a) => a.hp < a.s.maxHp - 1e-6 && !(a.s.flags.noHeal || a.profile?.noHeal))
    : null;
  let /** @type {[number, number] | null} */ best = null, /** @type {number[] | null} */ bestS = null;
  for (const k of keys) {
    const r = (k / COLS) | 0, c = k % COLS;
    if (!tileFree(battle, r, c, owner)) continue;
    if (!battle.grid.canStand(r, c, { ranged: !melee })) continue;
    const gp = battle.grid.groundPassable(r, c, true) ? 1 : 0;
    if (placement === 'path' && !gp) continue;
    let cover = 0;
    if (placement === 'enemy' || placement === 'melee') cover = countNear(enemies, r, c, 1);
    else if (placement === 'ally') cover = countNear(/** @type {Unit[]} */ (injured), r, c, 1);
    const d = placement === 'ally' ? hypot(c - owner.x, r - owner.y) : hypot(c - focus.x, r - focus.y);
    // last: the tile's offset in the owner's facing-RIGHT frame (for a RIGHT owner = the tile key order), so equal
    // candidates resolve the same way whichever direction the owner faces
    const [lr, lc] = localOrder(r - owner.tileR, c - owner.tileC, owner.dir);
    const s = [-cover, placement === 'ally' || placement === 'enemy' || placement === 'near' ? 0 : -gp, d, lr, lc];
    let less = !bestS;
    if (!less) for (let i = 0; i < s.length; i++) { if (s[i] < /** @type {number[]} */ (bestS)[i] - 1e-9) { less = true; break; } if (s[i] > /** @type {number[]} */ (bestS)[i] + 1e-9) break; }
    if (less) { best = [r, c]; bestS = s; }
  }
  return best;
}

/**
 * Summons whose spawn refuses at the owner's deploy limit: the official spawn ability's `_checkTokenMaxDeployCnt`
 * (`SpawnTokenOnTileByIDAbility.DoSpawnOnTile` → `Deck.TokenCard.isMaxDeployed`; skchr_rosmon_3, 魂灵之影 of
 * char_1035_wisdel's talent and S3 — op-wisdel.js). Every other skill summon has it off and stands beside the earlier ones:
 * the free spawn itself checks the tile only. docs/rules/sim.md 「죽음인 퇴장과 조용한 퇴장」.
 * @type {ReadonlySet<string>}
 */
const SPAWN_CHECKS_LIMIT = new Set([TOKEN_IDS.rosmonGear]);
/**
 * Whether as many `tokenId` of `owner` stand as may be deployed (data `deployLimit` of the owner's variant).
 * @param {Battle} battle @param {Unit} owner @param {string} tokenId
 */
export function atDeployLimit(battle, owner, tokenId) {
  const raw = battle.data.rawToken?.(tokenId);
  const lim = num(ownVariant(raw, owner)?.stats?.deployLimit ?? raw?.deployLimit, Infinity);
  return battle.allyUnits.filter((t) => t.alive && t.kind === 'token' && t.defId === tokenId && t.ownerUnit === owner).length >= lim;
}

/**
 * Spawn `tokenId` for `owner` on a tile chosen by findSummonTile. Returns the token or null.
 * @param {Battle} battle @param {Unit} owner @param {string} tokenId @param {string} [placement]
 * @param {TileOpts & { tile?: [number, number] | null, spawn?: Rec }} [opts]
 */
export function summonToken(battle, owner, tokenId, placement = 'melee', opts = {}) {
  if (SPAWN_CHECKS_LIMIT.has(tokenId) && atDeployLimit(battle, owner, tokenId)) return null;
  const tile = opts.tile ?? findSummonTile(battle, owner, placement, opts);
  if (!tile) return null;
  return battle.spawnToken(owner, tokenId, tile[0], tile[1], opts.spawn ?? {});
}

// ---------------------------------------------------------------------------------------------------------------
// token kits

/** @param {{ hideFromEnemies?: boolean, invincible?: boolean, block?: number | null }} [opts] @returns {() => TokenKit} */
const inert = ({ hideFromEnemies = false, invincible = false, block = null } = {}) => () => ({
  skill: null,
  trait: { noAttack: true },
  install(battle, unit) {
    if (hideFromEnemies) untargetable(battle, unit);
    if (invincible) holdInvincible(battle, unit);
    if (block != null) battle.addBuff(unit, { key: 'token:block', persist: true, allowDead: true, mods: { blockCnt: block } });
  },
});

/** 医疗探机 (赫默 S2): heals nearby allies (data heal profile), self-destructs after the withdraw skill time. @returns {TokenKit} */
function healDrone() {
  return {
    skill: null,
    install(battle, unit) {
      const v = variantOf(unit);
      const sk = v?.skill ?? unit.def?.raw?.skill ?? null;
      let life = /^skcom_withdraw/.test(String(sk?.skillId ?? sk?.id ?? '')) ? num(sk.duration, 0) : 0;
      if (!(life > 0)) { const m = String(sk?.desc ?? sk?.description ?? '').match(/(\d+(?:\.\d+)?)秒后自动销毁/); if (m) life = +m[1]; }
      onDeploy(battle, unit, () => scheduleLifetime(battle, unit, life, false));
    },
  };
}

/** 诅咒娃娃 (巫恋 S2): ATK/DEF debuff aura on the enemies in its range; lasts its skill duration. @param {Rec} bb @param {Rec} raw @param {Def | null} def @returns {TokenKit} */
function curseDoll(bb, raw, def) {
  const mods = {};
  if (num(bb.atk, 0) !== 0) mods.atkPct = num(bb.atk, 0);
  if (num(bb.def, 0) !== 0) mods.defPct = num(bb.def, 0);
  const life = num(def?.skill?.duration, 0);
  const AURA = 0.2;
  return {
    skill: {
      kind: 'passive',
      onStart({ unit }) { unit.mem.auraAcc = AURA; },
      onTick({ battle, unit, dt }) {
        unit.mem.auraAcc = (unit.mem.auraAcc ?? 0) + (dt ?? battle.dt);
        if (unit.mem.auraAcc < AURA - 1e-9) return;
        unit.mem.auraAcc = 0;
        for (const e of enemiesOnKeys(battle, unit.rangeKeySet || unit.rangeKeys || [])) {
          battle.addBuff(e, { key: 'token:curseDoll', duration: AURA + 0.15, refresh: 'extend', mods, source: unit });
        }
      },
    },
    trait: { noAttack: true },
    install(battle, unit) {
      onDeploy(battle, unit, () => scheduleLifetime(battle, unit, life));
    },
  };
}

/** 沙之碑 (蜜蜡 S2): appear burst (owner ATK × atk_scale arts + stun, skill range), blocks 3, talent duration. @param {Rec} bb @param {Rec} raw @param {Def | null} def @returns {TokenKit} */
function obelisk(bb, raw, def) {
  const grid = def?.skill?.rangeGrid ?? GRID_3X3;
  const life = num(talentBb(def, 'duration').duration, 0);
  return {
    skill: null,
    trait: { noAttack: true }, // a blocking pillar (the 蜜蜡 kit's obelisk does not attack either) [ASSUMED]
    install(battle, unit) {
      onDeploy(battle, unit, () => {
        // (the owner's ATK at the strike: the prefab's SetAtkScaleAsHostBasedFixed)
        appearStrike(battle, unit, { grid, amount: () => ownerAtk(unit) * num(bb.atk_scale, 0), type: 'arts', stun: num(bb.stun, 0) });
        scheduleLifetime(battle, unit, life);
      });
    },
  };
}

/** 迷迭香的战术装备 (display-only for the pool's S2): appear stun, blocked enemies DEF + talent def, talent duration. @param {Rec} bb @param {Rec} raw @param {Def | null} def @returns {TokenKit} */
function rosmonGear(bb, raw, def) {
  const t = talentBb(def, 'duration');
  const life = num(t.duration, 0);
  const defFlat = num(t.def, 0);
  return {
    skill: null,
    trait: { noAttack: true },
    install(battle, unit) {
      onDeploy(battle, unit, () => {
        appearStrike(battle, unit, { grid: def?.skill?.rangeGrid ?? GRID_3X3, stun: num(bb.stun, 0), fx: 'summonStun' });
        scheduleLifetime(battle, unit, life);
      });
      if (defFlat !== 0) {
        battle.on('tick', () => {
          if (!unit.alive || !unit.blocking.length) return;
          for (const e of unit.blocking) if (e.alive) battle.addBuff(e, { key: 'token:rosmonGear', duration: 0.2, refresh: 'extend', mods: { defFlat }, source: unit });
        }, { owner: unit });
      }
    },
  };
}

/** “小自在” (夕 talent 点睛): arts melee blocker with a talent lifetime. @param {Rec} bb @param {Rec} raw @param {Def | null} def @returns {TokenKit} */
function duskDragon(bb, raw, def) {
  const life = num(talentBb(def, 'duration').duration, 0);
  return {
    skill: null,
    install(battle, unit) {
      onDeploy(battle, unit, () => scheduleLifetime(battle, unit, unit.mem.lifeOverride ?? life));
    },
  };
}

/**
 * 斯卡蒂的海嗣 (浊心斯卡蒂 talent 远古血亲): range extension of its owner (her trait's 生命回复速度 — professions.js bardRegen,
 * keyed by the owner: one trait effect per ally — / S3 damage + 鼓舞). Only while the owner fights with the generic kit:
 * her own kit (kits/ops/op-skadi2.js) covers the 海嗣' ranges itself.
 * @param {Rec} bb @param {Rec} raw @param {Def | null} def @returns {TokenKit}
 */
function seaborn(bb, raw, def) {
  const life = num(talentBb(def, 'duration').duration, 0);
  const healRatio = num(def?.traitBb?.['attack@atk_to_hp_recovery_ratio'], 0);
  const dmgScale = num(bb.atk_scale, 0);
  const inspire = num(bb.atk, 0);
  return {
    skill: null,
    trait: { noAttack: true },
    install(battle, unit) {
      holdInvincible(battle, unit);   // skadi2_dedant[passive] (CommonAbilities): 无敌 + 禁疗 — the 禁疗 is the data's `abnormal`
      onDeploy(battle, unit, () => { unit.mem.pulseAcc = 0; scheduleLifetime(battle, unit, life); });
      enableRespawn(battle, unit, { delay: (u) => u.base.respawnTime, onExpire: true });
      battle.on('tick', ({ dt }) => {
        if (!unit.alive || !unit.deployed || !unit.canAct || managed(unit)) return;
        unit.mem.pulseAcc = (unit.mem.pulseAcc ?? 0) + dt;
        if (unit.mem.pulseAcc < 1 - 1e-9) return;
        unit.mem.pulseAcc -= 1;
        const o = ownerOf(unit);
        const atk = ownerAtk(unit);
        const keys = unit.rangeKeySet || new Set(unit.rangeKeys || []);
        const skillOn = !!(o && o.alive && o.skill && o.skill.active && o.skill.kind !== 'passive');
        if (skillOn) {
          for (const e of enemiesOnKeys(battle, keys)) battle.dealDamage(unit, e, { amount: atk * dmgScale, type: 'true', isSkill: true, canDodge: false, tags: ['seaborn'] });
          if (inspire > 0) { // sktok_skadi2_2 / _3: the 鼓舞 validator has ignoreAllyTargetFree (docs/rules/sim.md 「치료 금지와 孤立」)
            for (const a of battle.alliesInGrid(unit, { ignoreAllyTargetFree: true })) {
              if (a === unit || a === o) continue; // 自身不受鼓舞影响
              battle.addBuff(a, { key: `inspire:${o.id}`, duration: 1.25, refresh: 'replace', mods: { atkFlat: atk * inspire }, source: unit });
            }
          }
        } else if (healRatio > 0) {
          const ownerKeys = o && o.alive && o.deployed ? (o.rangeKeySet || new Set(o.rangeKeys || [])) : null;
          for (const a of battle.alliesInGrid(unit)) {
            if (a === unit) continue;
            if (ownerKeys && ownerKeys.has(a.tileR * COLS + a.tileC)) continue; // the owner's own trait already covers it
            bardRegen(battle, o ?? unit, a, atk * healRatio, 1.25); // refreshed every second
          }
        }
      }, { owner: unit });
    },
  };
}

/**
 * “耀阳” (耀骑士临光 S3): its appear burst, blocks 2, lasts while the owner's skill runs. The burst is its skill
 * sktok_nearl2_3, an AppearSkill cast as it appears (confirmed in the official client — the skill prefab): a MeleeAttack
 * with no clip, `_timeMode` 2 with `_cooldown` 0.1 s and `_waitForAttackEvent` — the ground enemies of its range
 * (`_targetMotion` WALK_ONLY) are taken as the cast starts and struck when the ability's time is over, 0.1 s later (the
 * skill record's `cast`, skills.js castTiming: no clip, so no OnAttack frame before the end). Each of them still alive
 * then gets the ability's `_activeBuffs` first — the stun, then nearl2_sword_t_1[combo] (the same true damage once more when
 * the operator deployed before it is 【卡西米尔】) — and then the true damage: the owner's ATK at the strike × atk_scale
 * (SetAtkScaleAsHostBasedFixed), dealt by the sword.
 * @param {Rec} bb @param {Rec} raw @param {Def | null} def @returns {TokenKit}
 */
function radiantSword(bb, raw, def) {
  const grid = def?.skill?.rangeGrid ?? GRID_PLUS;
  // 精锐 owner's module (isToken part): "攻击被阻挡的敌人时攻击力提升至115%" — any blocked enemy
  const blockedScale = num(def?.traitBb?.atk_scale, 1);
  const scale = num(bb.atk_scale, 0), stun = num(bb.stun, 0);
  return {
    skill: null,
    trait: blockedScale !== 1 ? { calcMul: (b, u, t) => (t && t.blockedBy ? blockedScale : 1) } : {},
    install(battle, unit) {
      bindToOwnerSkill(battle, unit, { dying: true });
      onDeploy(battle, unit, () => {
        const last = stateOf(battle).lastOp.get(unit.ownerId);
        const kaz = !!last && hasPower(last, 'kazimierz'); // the group tag, not the bond (kits/shared/powers.js)
        const picked = enemiesOnKeys(battle, absoluteRangeKeys(grid, unit.tileR, unit.tileC, unit.dir, 0)).filter((e) => !e.isFlying);
        const seq = unit.deploySeq;
        // what shows is its birth: the token's `_startEffect` (token_nearl2_birth_01_start) — sktok_nearl2_3 has no effect of its
        // own, cast or hit (공식 클라에서 확인), so this stand-in comes as it appears. `src`: her, whose official effects keep it off
        battle.fx('radiantSword', { x: unit.x, y: unit.y, id: unit.id, src: ownerOf(unit)?.id, token: unit.defId });
        const strike = () => {
          if (!unit.alive || !unit.deployed || unit.deploySeq !== seq) return;   // (it left before its strike: the ability went with it)
          const amount = ownerAtk(unit) * scale;
          for (const e of picked) {
            if (!e.alive) continue;
            if (stun > 0) battle.applyStatus(e, 'stun', { duration: stun, source: unit });
            for (let i = kaz ? 2 : 1; i > 0 && e.alive && amount > 0; i--) battle.dealDamage(unit, e, { amount, type: 'true', isSkill: true, canDodge: false, tags: ['summon', 'burst'] });
          }
        };
        const { wait, opts } = unit.skill?.strikeWait() ?? { wait: 0, opts: {} };
        if (wait > 0) battle.after(wait, strike, { owner: unit, ...opts }); else strike();
      });
    },
  };
}

/** 纸偶 (风丸 S2): appear burst = its own ATK × damage_scale arts on the 8 surrounding tiles. @param {Rec} bb @param {Rec} raw @param {Def | null} def @returns {TokenKit} */
function paperDoll(bb, raw, def) {
  const scale = num(talentBb(def, 'damage_scale').damage_scale, 0);
  return {
    skill: null,
    install(battle, unit) {
      onDeploy(battle, unit, () => { if (scale > 0 && !managed(unit)) burst(battle, unit, { grid: GRID_3X3, amount: unit.s.atk * scale, type: 'arts', source: unit, fx: 'paperDoll' }); });
    },
  };
}

/** Current “狼影” count of a 狼群 token (0 when not a wolf pack, and in its 战术点形态). @param {Unit} unit */
export function wolfShadows(unit) { return unit && unit.defId === TOKEN_IDS.wolfPack ? (unit.mem.shadows ?? 0) : 0; }

// ---- 狼群 战术点形态 — both packs: the board piece (wolfPack below) and the 伺夜 kit's own pack
// (kits/ops/op-vigil.js). PRTS 伺夜 天赋 狼群领袖 备注 and 狼群 召唤物信息 备注: "受到致命伤时，如果狼影层数＞1则
// 消耗一层狼影并重设生命值至上限，为1则消耗一层狼影变为战术点形态；手动撤退、强制撤退时狼影层数归零并变为战术点形态；战术点形态的
// 持续时间等于“狼影”恢复时间，持续时间结束后狼影层数变回1层", "战术点形态期间：不进行普通攻击，持有无敌、强制缴械、不死…",
// "持有者离场后强制撤退场上的狼群（不触发上述效果）". The remake's 战术点形态 is its knocked-out piece: off the fight
// (`alive` false: no block, no attack, not targetable) but kept (`removed` false: its hooks live on and its tile stays
// reserved — Battle.isReservedTile — as the official device holds it), with 0 狼影, for the 狼影 recovery time
// (wolfShadowInterval: the talent's interval, data); then it is redeployed on its tile, free, at full HP with 1 狼影 and a
// fresh growth cycle (the pack's own `deploy` handler reads `mem.wolfReturn`). 伺夜 S1 领袖的呼唤 ① starts that return at
// once (wolfSwitchBack); every return timer carries the form's `seq`, so a stale one never revives a pack that came back
// and fell again.
// The switch out of Recharge (official client, token prefab: root RallyPoint `_category` 2, mode 0 Recharge): its Passive
// vigil_wolf_state_1 (template vigil_wolf_t_1[trigger][imme], 无敌 / 不死 / 强制缴械) casts vigil_wolf_switch at each
// deployment, and Recharge's vigil_wolf_t_1[trigger] (after the interval) or 伺夜 S1's vigil_s_1[enhance]
// (CheckFirstRallyPointMode → the same [trigger][imme]) casts it on a return; its `_preDelay` (WOLF_SWITCH) passes before
// its reborn buff brings the pack into its combat mode. So every deployment starts that long off the fight (WOLF_BORN:
// no block, not targetable, no attack — as 樱桃三号 and 流形, op-mitm.js BORN, op-mlyss.js MANIFOLD_BORN — and of entity
// category TRAP_OR_ITEM: RallyPoint.get_category is the prefab's `_category` 2 until the reborn buff's SwitchRallyPointCategory
// (blackboard `category` 1) — 공식 클라에서 확인, docs/rules/sim.md 「치료 금지와 孤立」), a return
// spends it in its 战术点形态, and the 狼影 cycle (vigil_wolf_t_1_enhance[trigger], a talent of the combat mode) starts
// when it ends (wolfGrowth).

/**
 * Removal reasons that put a 狼群 in its 战术点形态: the fatal hit on its last 狼影 (the engine's knock-out) and a 撤退 —
 * manual (`battle.retreat`'s default reason) or forced. No sim path retreats the pack that way today; 'expired' (its
 * owner leaving) and 'raid' (an instant redeploy) never do.
 */
const WOLF_TAC_EXITS = new Set(['killed', 'retreat', FORCED_EXIT]);
/** Seconds between two return tries of a 狼群 whose tile is taken when its 战术点形态 ends (Battle.isReservedTile keeps it). */
const WOLF_RETURN_RETRY = 0.25;
/** vigil_wolf_switch `_preDelay` (token prefab Modes/Recharge/Talents, official client): the switch out of Recharge. */
const WOLF_SWITCH = 1;
/**
 * `onExpire` of the switch each deployment of a RallyPoint summon starts with (狼群, 流形, 樱桃三号): its reborn buff's
 * SwitchRallyPointCategory and RallyPointReborn, of the category DEFAULT from now on — the global buffs reach it.
 * `RallyPoint.SwitchCategory` ends every buff the prefab's `_retainedBuffsWhenDead` does not name, both ways (공식 클라에서 확인):
 * as it falls (here: the removal's end of its buffs, battle/deploy.js _remove) and as it stands up — what it was given
 * while it switched goes. `keep`: buffs the client gives it as it stands and its kit gave before.
 * docs/rules/sim.md 「전술 포인트를 오가면 버프가 지워진다」.
 * @param {{ battle: Battle, unit: Unit }} c @param {ReadonlyArray<string> | null} [keep]
 */
export const standsUp = ({ battle, unit }, keep = null) => {
  battle.clearAllBuffs(unit, keep);
  battle.rejoinGlobalBuffs(unit);
};
/** The pack's Passive buff: each deployment's switch, off the fight until it ends. */
export const WOLF_BORN = 'vigil_wolf_state_1';
/**
 * The pack's buff sounds (docs/rules/audio.md 「재능·소환물 능력 소리」), the `k` of both packs' events: one more wolf (each
 * vigil_wolf_t_1_enhance[holder] created with its audioSignal) — by the growth cycle, 伺夜 S1 ②, and as a deployment's switch
 * ends ([born]: the second of its first wolves; its [born_override] is kept through the 战术点形态, so a return has none) — and
 * its fall (vigil_wolf_t_1[listener] creates vigil_wolf_t_1[audio]).
 */
export const WOLF_MORE = 'vigil:enhance';
export const WOLF_FALL = 'vigil:fakedeath';

/**
 * The start of the pack's switch cast (vigil_wolf_switch): its cast effect vigil_token_start plays then (token prefab Modes/
 * Recharge/Body/Talents/1 `_castEffects` ON_CAST_START, official client) — at each deployment and as a return begins (`back`),
 * WOLF_SWITCH before it stands (render/fxgame.js packEvent; `stand`: that time — a deployment's combat-mode effects wait
 * for it). A return carries the model form it rises in (`form`,
 * WOLF_FORMS): the cast's clip. A deployment with more than one wolf carries the second one's sound, due as the switch ends
 * (WOLF_MORE; `kcut`: not if the pack leaves before).
 * @param {Battle} battle @param {Unit} unit @param {boolean} back
 */
const wolfSwitchFx = (battle, unit, back) => battle.fx('wolfSwitch', { x: unit.x, y: unit.y, id: unit.id, back, stand: WOLF_SWITCH,
  ...(back ? { form: unit.form } : unit.mem.shadows > 1 ? { k: [[WOLF_MORE, WOLF_SWITCH]], kcut: 1 } : null) });

/**
 * The model forms of a fallen 狼群 (display only, `unit.form` and the fx's `form`; render/units.js waitForms): its prefab's
 * mode 0 Recharge while it waits (hooker Idle → Idle_2), then the switch cast it rises on (`_animKey` ReBorn).
 */
const WOLF_FORMS = Object.freeze({ wait: 'Recharge', rise: 'rise_Default' });

/** The 狼群领袖 talent of a 狼群 def (its 狼影 stack talent), else its first talent. @param {Def | null} def */
const wolfLeader = (def) => talentWith(def, 'vigil_wolf_t_1_enhance[trigger].max_stack_cnt') ?? def?.talents?.[0] ?? null;

/**
 * “狼影” recovery time of a 狼群 def: its 狼群领袖 talent interval ("每25秒增加一只"; data — 25 s for both 伺夜 chess). The
 * growth cycle and the length of the 战术点形态. 0 when the data has none.
 * @param {Def | null} def
 */
export function wolfShadowInterval(def) {
  const lb = wolfLeader(def)?.bb ?? {};
  return Math.max(0, num(lb['vigil_wolf_t_1_enhance[trigger].interval'] ?? lb.interval, 0));
}

/** The 战术点形态 of a 狼群 (`{ seq, since, until }`) while it is in it, else null. @param {Unit} unit */
export function wolfTacticalPoint(unit) {
  const tp = unit?.mem?.wolfTac;
  return tp && !unit.alive && !unit.removed ? tp : null;
}

/** The pack's owner stands on the field (no owner unit: a test spawn). @param {Unit} u */
const wolfOwnerStands = (u) => !u.ownerUnit || (u.ownerUnit.alive && u.ownerUnit.deployed);

/**
 * Bring a 狼群 back from its 战术点形态 now: redeployed on its tile, free, at full HP with 1 狼影 and a fresh growth cycle
 * (its `deploy` handler reads `mem.wolfReturn` = { src }). False when it is not in the form, its owner is off the field
 * or its tile is taken.
 * @param {Battle} battle @param {Unit} unit @param {unknown} src
 */
function wolfReturnNow(battle, unit, src) {
  const tp = wolfTacticalPoint(unit);
  if (!tp || battle.finished || !wolfOwnerStands(unit)) return false;
  unit.mem.wolfReturn = { src };
  const rise = unit.form;
  unit.form = null;
  let ok;
  try { ok = battle.redeploy(unit, { free: true, born: false }); } finally { unit.mem.wolfReturn = null; }
  if (!ok) { unit.form = rise; return false; }
  if (unit.mem.wolfTac === tp) unit.mem.wolfTac = null;
  return true;
}

/**
 * Start the return of a 狼群 from its 战术点形态 (the end of the form; 伺夜 S1 ①: "立刻切换至拥有1只狼影的召唤物形态（会更新
 * 狼群的狼影刷新周期）"): its switch cast, then — WOLF_SWITCH later — back (wolfReturnNow), another try shortly when its tile
 * is taken; `onBack(unit)` once it stands. The pending return timer is cancelled; a switch already under way goes on. False
 * when it is not in the form or its owner is off the field.
 * @param {Battle} battle @param {Unit} unit @param {unknown} [src] @param {((unit: Unit) => void) | null} [onBack]
 */
export function wolfSwitchBack(battle, unit, src = null, onBack = null) {
  const tp = wolfTacticalPoint(unit);
  if (!tp || battle.finished || !wolfOwnerStands(unit)) return false;
  if (tp.switching) return true;
  tp.switching = true;
  if (tp.timer) tp.timer.cancel();
  unit.form = WOLF_FORMS.rise;
  wolfSwitchFx(battle, unit, true);
  const land = () => {
    if (wolfTacticalPoint(unit) !== tp || battle.finished) return;
    if (wolfReturnNow(battle, unit, src)) { if (onBack) onBack(unit); return; }
    tp.timer = battle.after(WOLF_RETURN_RETRY, land, { owner: unit });
  };
  tp.timer = battle.after(WOLF_SWITCH, land, { owner: unit });
  return true;
}

/**
 * The 狼影 growth cycle of the 狼群's current deployment: `grow(battle)` every `interval` from the end of its switch (at once
 * for a return, which spent the switch in its 战术点形态), until the deployment ends.
 * @param {Battle} battle @param {Unit} unit @param {number} interval @param {(battle: Battle) => void} grow
 */
export function wolfGrowth(battle, unit, interval, grow) {
  if (!(interval > 0)) return;
  const seq = unit.deploySeq;
  const live = () => unit.alive && unit.deploySeq === seq;
  const start = () => {
    if (!live()) return;
    battle.every(interval, (b, sched) => {
      if (!live()) { sched.cancel(); return; }
      grow(b);
    }, { owner: unit });
  };
  if (unit.mem.wolfReturn) start();
  else battle.after(WOLF_SWITCH, start, { owner: unit });
}

/**
 * The 战术点形态 of a 狼群 unit (see above). `onEnter(battle, unit)` sets its 狼影 to 0 — each pack keeps its own count,
 * buff and fx ('wolfShadowLost', which carries the model's `form`: WOLF_FORMS, set before it).
 * @param {Battle} battle @param {Unit} unit @param {{ onEnter?: ((battle: Battle, unit: Unit) => void) | null }} [opts]
 */
export function installWolfTacticalPoint(battle, unit, { onEnter = null } = {}) {
  battle.on('death', (ctx) => {
    if (ctx.unit !== unit || battle.finished || !WOLF_TAC_EXITS.has(ctx.reason) || !wolfOwnerStands(unit)) return;
    unit.removed = false;
    // the 狼影 recovery time from the data; a record without one falls back to the token's redeploy time (data)
    const t = wolfShadowInterval(unit.def) || Math.max(0, num(unit.base.respawnTime, 0));
    const seq = (unit.mem.wolfTacSeq ?? 0) + 1;
    unit.mem.wolfTacSeq = seq;
    // `until`: its switch starts (vigil_wolf_t_1[trigger]); it stands WOLF_SWITCH later
    /** @type {{ seq: number, since: number, until: number, timer: Scheduled | null, switching?: boolean }} */
    const tp = { seq, since: battle.time, until: battle.time + t, timer: null };
    unit.mem.wolfTac = tp;
    unit.form = WOLF_FORMS.wait;
    if (onEnter) onEnter(battle, unit);
    tp.timer = battle.after(t, () => { if (wolfTacticalPoint(unit) === tp) wolfSwitchBack(battle, unit); }, { owner: unit });
  }, { owner: unit, priority: -10 });
  // every deployment but a return (which spent it in its 战术点形态) starts in its switch out of Recharge
  battle.on('deploy', (ctx) => {
    if (ctx.unit !== unit || unit.mem.wolfReturn) return;
    battle.addBuff(unit, { key: WOLF_BORN, duration: WOLF_SWITCH, flags: { noBlock: true, untargetable: true, invulnerable: true, disarm: true, trapCategory: true }, onExpire: (c) => standsUp(c) });
    wolfSwitchFx(battle, unit, false);
  }, { owner: unit });
  // its owner leaving ends the form without a return ("不触发上述效果"): the piece waits for the owner's redeploy, which
  // brings a fresh pack (its initial 狼影) — as for a standing pack, which leaves with its owner
  // (the client's Recharge mode leaves with the token: 'wolfTacEnd' ends its ghost effect — render/fxgame.js packEvent)
  battle.on('death', (ctx) => {
    const tp = wolfTacticalPoint(unit);
    if (!tp || !unit.ownerUnit || ctx.unit !== unit.ownerUnit) return;
    unit.mem.wolfTac = null;
    if (tp.timer) tp.timer.cancel();
    unit.form = null;
    battle.fx('wolfTacEnd', { x: unit.x, y: unit.y, id: unit.id, form: null });
  }, { owner: unit });
}

/** 狼群 (伺夜 talent 狼群领袖/狼群天性; S3 bb on the token). @param {Rec} bb @param {Rec} raw @param {Def | null} def @returns {TokenKit} */
function wolfPack(bb, raw, def) {
  const leader = wolfLeader(def);
  const lb = leader?.bb ?? {};
  const interval = wolfShadowInterval(def);
  const perBlock = num(lb['vigil_wolf_t_1_enhance[trigger].block_cnt'] ?? lb.block_cnt, 1);
  const mMax = String(leader?.description ?? '').match(/至多(\d+)只/);
  const maxShadows = mMax ? +mMax[1] : 1 + num(lb['vigil_wolf_t_1_enhance[trigger].max_stack_cnt'], 0);
  const defPen = num(talentBb(def, 'def_penetrate_fixed').def_penetrate_fixed, 0);
  const guardMul = num(talentWith(def, 'prob')?.bb?.damage_scale, 1); // module: 援军受到来自自身阻挡单位的伤害降低
  const s3Key = Object.keys(bb || {}).find((k) => /atk_scale$/.test(k));
  const s3Scale = s3Key ? num(bb[s3Key], 0) : 0;
  /** @param {Battle} battle @param {Unit} unit @param {number} n */
  const setShadows = (battle, unit, n) => {
    unit.mem.shadows = n;
    battle.addBuff(unit, { key: 'wolf:shadows', persist: true, allowDead: true, refresh: 'replace', mods: { blockCnt: n * perBlock } });
  };
  return {
    skill: null,
    trait: { hitsFn: (b, u) => Math.max(1, u.mem.shadows ?? 1) },
    install(battle, unit) {
      // initial shadows: 伺夜's talent text ("初始两只"), else one below the maximum
      const ot = (ownerOf(unit)?.def?.talents || []).map((/** @type {Rec} */ t) => t.description || '').join(' ');
      const mi = ot.match(/初始(两|二|\d+)只/);
      const initShadows = Math.max(1, Math.min(maxShadows, mi ? (/\d/.test(mi[1]) ? +mi[1] : 2) : maxShadows - 1));
      onDeploy(battle, unit, () => {
        // back from its 战术点形态 (wolfSwitchBack): 1 狼影 (PRTS 狼群 "从战术点形态转变为召唤物形态后拥有1只“狼影”") and a
        // fresh growth cycle; any other deployment: the initial count
        const back = unit.mem.wolfReturn;
        setShadows(battle, unit, back ? 1 : initShadows);
        unit.hp = unit.s.maxHp;
        // (伺夜 S1 ① shows its own summon fx); a fresh deployment announces its first count (the client's extra-wolf effects:
        // render/fxgame.js packEvent)
        if (back && back.src == null) battle.fx('wolfShadow', { x: unit.x, y: unit.y, id: unit.id, n: 1 });
        else if (!back) battle.fx('wolfCount', { x: unit.x, y: unit.y, id: unit.id, n: unit.mem.shadows });
        wolfGrowth(battle, unit, interval, (b) => {
          if ((unit.mem.shadows ?? 0) < maxShadows) {
            setShadows(b, unit, (unit.mem.shadows ?? 0) + 1);
            b.fx('wolfShadow', { x: unit.x, y: unit.y, id: unit.id, n: unit.mem.shadows, k: WOLF_MORE });
          }
        });
        const o = ownerOf(unit);
        if (o && o.profile?.sub === 'tactician') o.trait.reinforcement = unit;
      }, 20);
      // fatal with more than one 狼影: one is lost, full HP; on the last one the knock-out goes through — 战术点形态
      battle.on('fatal', (ctx) => {
        if (ctx.unit !== unit || ctx.prevented || !((unit.mem.shadows ?? 0) > 1)) return;
        ctx.prevented = true;
        setShadows(battle, unit, unit.mem.shadows - 1);
        unit.hp = unit.s.maxHp;
        battle.fx('wolfShadowLost', { x: unit.x, y: unit.y, id: unit.id, n: unit.mem.shadows });
      }, { owner: unit, priority: -50 });
      installWolfTacticalPoint(battle, unit, {
        onEnter: (b, u) => {
          setShadows(b, u, 0);
          b.fx('wolfShadowLost', { x: u.x, y: u.y, id: u.id, n: 0, form: u.form, k: WOLF_FALL, fake: 1 });
        },
      });
      // 狼群天性 ("伺夜和狼群对其的攻击无视其175防御力", 200 at full potential) and the owner's S3 bonus ("狼群与伺夜攻击被狼群阻挡的单位造成伤害
      // 时，额外造成相当于伺夜攻击力N%的法术伤害", one per damage instance = per bite) cover the pack's and 伺夜's own
      // attacks; with a hand-authored 伺夜 kit (managed) that kit applies both. The module guard is intrinsic.
      /** @param {Unit | null | undefined} s */
      const packOrOwner = (s) => s === unit || (s != null && s === ownerOf(unit));
      if (defPen > 0 || guardMul !== 1) {
        battle.on('hit', (ctx) => {
          const { source, target, dmg } = ctx;
          // (vigil_t_2 / vigil_wolf_t_2 filter no damage; hers asks for an enemy the pack blocks, the pack's for one anybody blocks)
          if (defPen > 0 && target && (source === unit ? target.blockedBy : target.blockedBy === unit) && unit.alive && packOrOwner(source) && !dmg.noCalc && !managed(unit)) dmg.defIgnoreFlat += defPen;
          if (target === unit && guardMul !== 1 && source && source.blockedBy === unit) dmg.mul *= guardMul;
        }, { owner: unit });
      }
      if (s3Scale > 0) {
        // (vigil_s_3[buff] is the S3 attacks' `_activeBuffs`: a dodged bite adds it too, not one a 无敌 / 沉睡 target cancels)
        /** @param {{ source: Unit | null, target: Unit, dmg?: { isAttack?: boolean } | null }} ctx */
        const bonus = (ctx) => {
          const e = ctx.target, o = ownerOf(unit);
          if (!o || !ctx.dmg?.isAttack || !packOrOwner(ctx.source) || !e || e.side !== 'enemy' || !e.alive || e.blockedBy !== unit) return;
          if (!unit.alive || !o.alive || !o.skill?.active || !o.skill.isTimed || managed(unit)) return;
          battle.dealDamage(ctx.source, e, { amount: o.s.atk * s3Scale, type: 'arts', isSkill: true, canDodge: false, tags: ['vigil'] });
        };
        battle.on('damaged', bonus, { owner: unit });
        battle.on('voidHit', (ctx) => { if (ctx.why !== 'invulnerable') bonus(ctx); }, { owner: unit });
      }
      // the 援军 leaves with its tactician (installOwnerExit); a pack in its 战术点形态 ends it then (installWolfTacticalPoint)
      // and the tactician's redeploy brings it back fresh. No respawn timer of its own: the token's redeploy time (data
      // 10 s) is not the 战术点形态's length (the 狼影 interval)
    },
  };
}

/**
 * `AutoChessBattleTrigger._GetMlyssTokenToGridPosPriority` (lower first): a board tile up / right of the 流形's tile by
 * its row and column distance, the column weighted by the row count; one down / left of it counts from the field's edge
 * (row + rows, column + columns) — formula as the client computes it.
 * @param {number} tr @param {number} tc @param {number} r @param {number} c @param {number} rows @param {number} cols */
function manifoldPriority(tr, tc, r, c, rows, cols) {
  const x = tr - r > 0 ? r + rows : tr - r;
  const y = (tc - c > 0 ? c + cols : tc - c) * rows;
  return Math.abs(x) + Math.abs(y);
}

/**
 * The operator a 流形 copies ("可复制待部署区一名干员"; the automatic operations, `AutoChessBattleTrigger.
 * _GetMlyssCopiedTargetInstId`): among the operators of the battle map (`battleChessInsts` characters — on the field
 * or not, knocked out, 缪尔赛思 herself too, and on a shared field every player's: the client filters no player), the one
 * whose board tile (`ChessInst.pos`: homeR / homeC) has the lowest manifoldPriority from the 流形's tile (the map's
 * width and height: a wide field's widened columns), the first in `battleChessInsts`' order (Battle.chessInstCompare) on a tie; kept for that tile
 * for the whole battle (`mlyssCopiedChessUid2CopiedChessInstId`: a 流形 on that tile again copies the same one). Null
 * with no operator. The token's skill buff (`mlyss_wtrman_s_begin`, ON_ENTITY_WILL_OVERLAP) copies whatever card is
 * built on it, from the card's snapshot, with no filter — 缪尔赛思 too.
 * @param {Battle} battle @param {Unit} unit
 */
export function manifoldCopyTarget(battle, unit) {
  const memo = (stateOf(battle).manifoldCopied ??= new Map());
  const key = unit.tileR * COLS + unit.tileC;
  if (memo.has(key)) return memo.get(key);
  const cols = battle.wide ? STAGE_COLS + wideShift(battle.wide) : STAGE_COLS;
  let best = null, bp = Infinity;
  for (const a of battle.allyUnits) {
    if (a.kind !== 'op') continue;
    const p = manifoldPriority(unit.tileR, unit.tileC, a.homeR, a.homeC, ROWS, cols);
    if (p < bp || (p === bp && battle.chessInstCompare(a, /** @type {Unit} */ (best)) < 0)) { best = a; bp = p; }
  }
  if (best) memo.set(key, best);
  return best;
}

const MANIFOLD_STATS = Object.freeze(['maxHp', 'atk', 'def', 'res', 'blockCnt', 'bat', 'aspd']);
const MANIFOLD_PROFILE = Object.freeze(['attack', 'projectile', 'canHitFly', 'dmgType', 'heal', 'noAttack', 'noAttackUnlessSkill']);
/**
 * The copy's switch (token prefab, official client): the copy node (`mlyss_wtrman_s_begin` ON_ENTITY_WILL_OVERLAP) puts
 * `mlyss_wtrman_during_anim` on the 流形 (FORCE_DISARMED, SKILL_NOT_ACTIVATABLE, DISABLE_COMBAT; immune to STUNNED and
 * FROZEN) and casts SwitchMeleeBegin / SwitchRangeBegin (buff abilities: a tick), whose buff casts SwitchToMelee /
 * SwitchToRange (clip Change_A / Change_B, `_preDelay` 0.667 s); their `_activeBuffs` cast SwitchStateEnd, whose buff
 * finishes during_anim. So no attack, no skill and no stun / freeze for 0.667 s from the copy. during_anim also holds
 * abnormalAntis STUNNED, FROZEN: the buff container finishes, as the buff is added, every buff of the 流形 whose abnormal
 * flags meet that mask (`BuffContainer.NewBuff` → `_FilterBuffAbnormalAnti` → `Buff.CheckAbnormalFlagAnti`), so a stun or
 * freeze it carried when it copied ends there (the copy comes whatever it carries). The same switch ends the skill:
 * `mlyss_wtrman_switch_melee` / `_range` first finish the skill buff `mlyss_wtrman_s_begin`, whose ON_BUFF_FINISH
 * `InterruptCharacterSkill` ends the 流形 skill — so it is off, recharging from 0 SP, 0.667 s after the copy.
 */
const MANIFOLD_SWITCH = 0.667;
const MANIFOLD_SWITCH_KEY = 'mlyss:switching';
const MANIFOLD_SWITCH_IMMUNE = new Set(['stun', 'freeze']);
/** A buff of the official STUNNED / FROZEN flag: the stun / freeze statuses, or a kit's own buff that sets those flags. @param {Rec} b */
const manifoldSwitchAnti = (b) => (b.status ? MANIFOLD_SWITCH_IMMUNE.has(b.status) : !!(b.flags && (b.flags.stun || b.flags.freeze)));
/**
 * One 流形 skill at a time (token skill prefab + buff templates, official client): the skill buff `mlyss_wtrman_s_begin`, as it
 * starts, gives `mlyss_wtrman_interrupt_skill` (SKILL_NOT_ACTIVATABLE; a derived buff, gone with the skill buff) to every unit
 * its ability `wtrman_trigger` selects — the whole field, the ally side, holders of `mlyss_wtrman_t_1[listener]`: the buff of
 * the copied modes (Melee / Range and their skill variants), which a split copy holds `mlyss_wtrman_summon[override]` in the
 * place of and the uncopied Default mode does not hold (so not before the copy's switch has ended either). On one of them
 * that is not the caster and whose own skill buff runs (a copied 流形 that cast again), the buff's start ends that skill
 * (`InterruptCharacterSkill`) and fills its SP (`ModifySp`, ratio 1, forced). No owner is asked: another player's 流形 on a
 * shared field counts. docs/rules/sim.md 「스킬 능력이 시전 중이면 SP가 멈춘다」 SP 지급.
 */
const MANIFOLD_LOCK_KEY = 'mlyss:skillLock';
/** Holds `mlyss_wtrman_t_1[listener]`: a standing, copied 流形 past its switch that is no split copy. @param {Unit} t */
const manifoldListens = (t) => t.kind === 'token' && t.defId === TOKEN_IDS.manifold && t.alive && !t.removed && !t.mem.isClone
  && !!(t.mem.copy || t.mem.mlyss) && !t.findBuff(MANIFOLD_SWITCH_KEY);

/** Apply a 流形 copy of `target` (scale × its base stats as rewritten before the battle — in the place of the 流形's own —, block, attack timing, range, damage type). @param {Battle} battle @param {Unit} unit @param {Unit} target @param {number} scale */
function applyManifoldCopy(battle, unit, target, scale) {
  const tb = target.base, ts = target.s;
  const b = unit.base;
  b.maxHp = Math.max(1, ts.baseMaxHp * scale);
  b.atk = ts.baseAtk * scale;
  b.def = ts.baseDef * scale;
  unit.baseCopied = true;
  b.res = tb.res * scale;
  b.blockCnt = tb.blockCnt;
  b.bat = tb.bat;
  b.aspd = tb.aspd;
  unit.markDirty();
  unit.hp = unit.s.maxHp;
  if (Array.isArray(target.rangeGrid) && target.rangeGrid.length) {
    unit.rangeGrid = target.rangeGrid;
    battle.refreshRange(unit); // current + initial range of the copied grid
  }
  const tp = target.profile || {};
  const ranged = tp.attack === 'ranged' || target.def?.position === 'RANGED';
  const p = unit.profile;
  if (p) {
    p.attack = ranged ? 'ranged' : 'melee';
    // the talent's list of copied attributes (生命上限 … 伤害类型) names no attack shape: a 阵法术师 / 轰击术师's instant
    // 'beam' (rangeAoe: every enemy in range) becomes a plain single-target bolt, like a healer's orb
    p.projectile = ranged ? (tp.projectile && tp.projectile !== 'none' && tp.projectile !== 'orb' && tp.projectile !== 'beam' ? tp.projectile : 'bolt') : 'none';
    p.canHitFly = ranged ? true : !!tp.canHitFly;
    // 初始伤害类型（不攻击、治疗类型则不继承）
    if (!(tp.dmgType === 'heal' || tp.dmgType === 'none' || tp.noAttack || tp.noAttackUnlessSkill)) p.dmgType = tp.dmgType;
    p.heal = null;
    p.noAttack = false; // a 流形 attacks only once it copied an operator
    p.noAttackUnlessSkill = false;
  }
  battle.removeBuff(unit, 'mlyss:steal');
  unit.mem.copy = { id: target.id, defId: target.defId, ranged, scale };
  allyMode(unit, ranged ? 'Range' : 'Melee');
  unit.mem.stolenAtk = 0;
  unit.mem.stolenDef = 0;
  unit.mem.atkCount = 0;
  battle.fx('manifoldCopy', { x: unit.x, y: unit.y, id: unit.id, from: target.id });
}

/** A split clone takes its origin's current copy (stats, range, attack profile) as it is. @param {Battle} battle @param {Unit} clone @param {Unit} origin */
function cloneManifold(battle, clone, origin) {
  for (const k of MANIFOLD_STATS) clone.base[k] = origin.base[k];
  if (Array.isArray(origin.rangeGrid) && origin.rangeGrid.length) { clone.rangeGrid = origin.rangeGrid; battle.refreshRange(clone); }
  if (clone.profile && origin.profile) for (const k of MANIFOLD_PROFILE) clone.profile[k] = origin.profile[k];
  if (clone.profile) clone.profile.noAttack = false;
  clone.markDirty();
  clone.hp = clone.s.maxHp;
  clone.mem.copy = origin.mem.copy ? { ...origin.mem.copy } : null;
  clone.mode = origin.mode;
}

/**
 * 流形 (缪尔赛思 talent 净水即生命; token skill 流形 + token talents: copy scale, steal/split numbers, module).
 * Official rules (data texts):
 *   - token skill "可复制待部署区一名干员" (SP 95/100, 1 charge): the automatic operations cast it, then copy on a later
 *     pass (the skill's autoTrigger: the client's drag of an operator card onto the running 流形, manifoldCopyTarget);
 *   - an uncopied 流形 (block 0, range = its own tile) does not attack: attacking starts with its copy;
 *   - "其被击败后会在25秒后自动刷新": killed ⇒ back after the talent interval (never after expiring / being replaced),
 *     one 流形 at a time (deployLimit 1; split clones aside), each comes back uncopied and copies again;
 *   - ranged copy: every N attacks a clone on a free deployable tile of the 4 neighbours, lasting `interval` s; clones
 *     never copy, split or come back; melee copy: ATK/DEF steal per hit (capped, reset by a new copy).
 * @param {Rec} bb @param {Rec} raw @param {Def | null} def @returns {TokenKit}
 */
function manifold(bb, raw, def) {
  const tCopy = talentBb(def, 'scale');
  const tSteal = talentBb(def, 'steal_atk');
  const tSp = talentBb(def, 'sp');
  const guardMul = num(talentBb(def, 'damage_scale').damage_scale, 1);
  const scale = num(tCopy.scale, 1);
  const respawn = num(tCopy.interval, 0);
  const stealAtk = num(tSteal.steal_atk, 0), stealAtkMax = num(tSteal.steal_atk_max, 0);
  const stealDef = num(tSteal.steal_def, 0), stealDefMax = num(tSteal.steal_def_max, 0);
  const splitEvery = Math.floor(num(tSteal['mlyss_wtrman_t_2[range].max_stack_cnt'], 0));
  const splitLife = num(tSteal.interval, 0);
  const sk = def?.skill;
  const spCost = num(sk?.spCost, 0);
  const initSp = Math.min(spCost, num(sk?.initSp, 0));
  const firstSp = num(tSp.sp, 0); // golden 净水即生命: "首次部署后立即获得5点技力" (first deployment only)
  /** @param {Battle} battle @param {Unit} unit */
  const split = (battle, unit) => {
    const tile = findSummonTile(battle, unit, 'plus', { melee: false });
    if (!tile) return;
    const st = stateOf(battle);
    st.spawningClone = true; // read by the clone's install (before its deploy: the tactician link skips it)
    let c = null;
    try { c = battle.spawnToken(unit.ownerUnit ?? unit.ownerId, TOKEN_IDS.manifold, tile[0], tile[1], { duration: splitLife }); } finally { st.spawningClone = false; }
    if (!c) return;
    cloneManifold(battle, c, unit);
    battle.fx('manifoldSplit', { x: c.x, y: c.y, id: c.id, from: unit.id });
  };
  return {
    skill: {
      // the automatic operations' 流形 branch (`AutoChessBattleTrigger._TryUsingSkillTypeMlyssWtrman`; skills.js
      // autoTrigger): not running — cast as soon as it may, no condition (`_DoDefaultCheck` + `UseSkill`); running and not
      // copied yet (no `mlyssWtrmanTransformBuff`) — copy (`_TryUsingMlyssWtrmanSkill`: a dummy of the target's card built
      // on the 流形's tile), which counts as a cast. So the copy comes BLOCK_SKILL_TICK passes after the cast. The client
      // also skips the next pass's deployment after the cast (`m_disableDeployNextFrame`: Battle `_skipDeployPass`,
      // battle/lifecycle.js step).
      // The skill lasts the data's `duration` (20 s: the skill buff mlyss_wtrman_s_begin is LIMITED, durationKey
      // `duration`) unless the copy's switch ends it first (MANIFOLD_SWITCH); a copied 流形 that casts again (its SP
      // refilled) copies nothing and runs out its 20 s.
      kind: 'duration', trigger: 'MLYSS_WTRMAN', spType: 'time', spCost, initSp,
      // MANIFOLD_LOCK_KEY: the other copied 流形 cannot cast while this skill runs; one whose skill runs is cut and refilled
      onStart({ battle, unit }) {
        const key = `${MANIFOLD_LOCK_KEY}:${unit.id}`;
        for (const t of battle.allyUnits.filter((a) => a !== unit && manifoldListens(a))) {
          battle.addBuff(t, { key, flags: { skillLock: true }, source: unit });
          const s = t.skill;
          if (!s || !s.active) continue;
          s.stop();
          s.gainSp(s.spCost * s.maxCharges, 'talent', false, { ignoreLock: true });
        }
      },
      onEnd({ battle, unit }) {
        const key = `${MANIFOLD_LOCK_KEY}:${unit.id}`;
        for (const t of battle.allyUnits) if (t.findBuff(key)) battle.removeBuff(t, key);
      },
      autoTrigger({ battle, unit, skill }) {
        if (unit.mem.noCopy || unit.mem.mlyssClone) return false;
        if (!skill.active) {
          if (!(skill.canAutoCast && skill.activate('MLYSS_WTRMAN'))) return false;
          battle._skipDeployPass = true;
          return true;
        }
        if (unit.mem.copy || unit.mem.mlyss) return false;
        const t = manifoldCopyTarget(battle, unit);
        if (!t) return false;
        // a hand-authored 缪尔赛思 kit copies its own way (content/kits/ops/op-mlyss.js `mem.manifoldCopy`)
        const kitCopy = managed(unit) ? unit.ownerUnit.mem.manifoldCopy : null;
        if (typeof kitCopy === 'function') kitCopy(battle, unit, t);
        else applyManifoldCopy(battle, unit, t, scale);
        battle.addBuff(unit, { key: MANIFOLD_SWITCH_KEY, duration: MANIFOLD_SWITCH, flags: { disarm: true, skillLock: true } });
        for (const b of unit.buffs.filter(manifoldSwitchAnti)) battle.removeBuff(unit, b);
        const n = skill.activations;
        battle.after(MANIFOLD_SWITCH, () => { if (skill.active && skill.activations === n) skill.stop(); }, { owner: unit });
        return true;
      },
    },
    // no attack before the first copy (applyManifoldCopy / the 缪尔赛思 kit's copy switch it on)
    trait: {
      noAttack: true,
      afterHit: (b, u, target) => {
        const c = u.mem.copy;
        if (!c || c.ranged || !target || !target.alive || target.side !== 'enemy' || managed(u)) return;
        const ga = Math.max(0, Math.min(stealAtk, stealAtkMax - (u.mem.stolenAtk ?? 0)));
        const gd = Math.max(0, Math.min(stealDef, stealDefMax - (u.mem.stolenDef ?? 0)));
        if (!(ga > 0 || gd > 0)) return;
        u.mem.stolenAtk = (u.mem.stolenAtk ?? 0) + ga;
        u.mem.stolenDef = (u.mem.stolenDef ?? 0) + gd;
        b.addBuff(u, { key: 'mlyss:steal', refresh: 'replace', mods: { atkFlat: u.mem.stolenAtk, defFlat: u.mem.stolenDef } });
        // the robbed enemy keeps exactly what was taken from it (a capped last steal takes less than steal_atk)
        const robbed = (target.mem.mlyssRobbed ??= { atk: 0, def: 0 });
        robbed.atk += ga; robbed.def += gd;
        b.addBuff(target, { key: 'mlyss:stolen', refresh: 'replace', mods: { atkFlat: -robbed.atk, defFlat: -robbed.def }, source: u });
      },
      afterAttack: (b, u) => {
        const c = u.mem.copy;
        if (!c || !c.ranged || u.mem.isClone || !(splitEvery > 0) || managed(u)) return;
        u.mem.atkCount = (u.mem.atkCount ?? 0) + 1;
        if (u.mem.atkCount % splitEvery === 0) split(b, u);
      },
    },
    install(battle, unit) {
      if (stateOf(battle).spawningClone) { unit.mem.isClone = true; unit.mem.noCopy = true; }
      // the uncopied 流形 (data stats, own-tile range, no attack): every (re)deployment starts from it again
      /** @type {{ base: Rec, rangeGrid: Unit['rangeGrid'], profile: Rec }} */
      const defaults = { base: Object.fromEntries(MANIFOLD_STATS.map((k) => [k, unit.base[k]])), rangeGrid: unit.rangeGrid, profile: {} };
      if (unit.profile) for (const k of MANIFOLD_PROFILE) defaults.profile[k] = unit.profile[k];
      onDeploy(battle, unit, () => {
        if (unit.mem.isClone) return;
        // back from its fall in the 缪尔赛思 kit (kits/ops/op-mlyss.js): it keeps its copy
        if (unit.mem.mlyssReborn) { const o = ownerOf(unit); if (o && o.profile?.sub === 'tactician') o.trait.reinforcement = unit; return; }
        if (unit.mem.copy || unit.mem.mlyss) { // redeployed after a copy (this kit's / the 缪尔赛思 kit's)
          Object.assign(unit.base, defaults.base);
          if (unit.profile) Object.assign(unit.profile, defaults.profile);
          if (unit.rangeGrid !== defaults.rangeGrid) { unit.rangeGrid = defaults.rangeGrid; battle.refreshRange(unit); }
          battle.removeBuff(unit, 'mlyss:steal');
          battle.removeBuff(unit, 'mlyss:stolen');
          unit.markDirty();
          unit.hp = unit.s.maxHp;
        }
        unit.mem.copy = null;
        unit.mem.mlyss = null;
        allyMode(unit);
        const o = ownerOf(unit);
        if (o && o.profile?.sub === 'tactician') o.trait.reinforcement = unit;
        // a hand-authored 缪尔赛思 kit grants the first-deployment SP itself (it tracks her first 流形 across respawns)
        if (firstSp > 0 && !unit.mem.firstSpDone && !managed(unit) && unit.skill) { unit.mem.firstSpDone = true; unit.skill.gainSp(firstSp, 'talent'); }
      }, 20);
      battle.on('beforeStatus', (ctx) => {
        if (ctx.target === unit && MANIFOLD_SWITCH_IMMUNE.has(ctx.status) && unit.findBuff(MANIFOLD_SWITCH_KEY)) ctx.cancel = true;
      }, { owner: unit });
      // module 梳妆流形 (isToken part on the token talents): 援军受到来自自身阻挡单位的伤害降低15% — intrinsic to the token,
      // applied here for managed tokens too (the 缪尔赛思 kit leaves it to this kit when the token runs it)
      if (guardMul !== 1) {
        battle.on('hit', (ctx) => { if (ctx.target === unit && ctx.source && ctx.source.blockedBy === unit) ctx.dmg.mul *= guardMul; }, { owner: unit });
      }
      // like the 缪尔赛思 kit: no respawn while its summoner is down (her redeploy brings it back, ensureReinforcement)
      if (respawn > 0) enableRespawn(battle, unit, { delay: respawn, unlessManaged: true, endsWithOwner: true });
    },
  };
}

/**
 * The enemies a 香槟炸弹 may set off on: ground and selectable (canTargetEnemy) — a 隐匿 enemy that is neither revealed nor
 * blocked is none, nor a sleeping one (PRTS 作战机制 §隐匿 "隐匿效果使得获得该效果的单位无法被任何敌方的能力索敌选中"; 沉睡 =
 * 无敌且无法行动; its pages carry no 无视隐匿 / 无视可选性 note; the other contact traps — 多萝西's 共振装置, 望's 棋子 — select so
 * too). A community report upstream relayed (「香槟炸到没有破隐的隐匿敌人了」): until 0.2.1 it went off on any ground enemy.
 */
const CHAMPAGNE_TRIGGER = Object.freeze({ canHitFly: false, groundOnly: true });
/** Seconds between the two strikes of a 香槟炸弹 in its mode M2 (its MultiMeleeAttack `_triggerDelta`, the clip unscaled). */
const CHAMPAGNE_GAP = 0.1;

/**
 * 香槟炸弹 (琳琅诗怀雅 S2 “见面礼”; official client: the token prefab token_10031_swire2_gdtrap, its skill prefab
 * sktok_swire2_gdtrap — docs/rules/sim.md 「香槟炸弹」). One kit for every bomb, her own throws included (kits/ops/op-swire2.js).
 *
 * Its attack is an ordinary one of its own: a trigger that finds a ground enemy whose current tile is the bomb's
 * (`AdvancedSelectorBaseOnOwnerTile.OnPostFilter` drops the others: an enemy whose collider only reaches into the tile does
 * not set it off), the most hated one, once its born state is over. The swing lasts its clip (`_timeMode` FROM_ANIMATION:
 * never stretched to the attack interval) and strikes at the OnAttack frame, the enemy picked as it started — wherever it is
 * by then; her ATK at each strike × atk_scale, the bomb's own damage (`SetAtkScaleAsHostBasedFixed`), 停顿 with the first.
 * `duration_switch` s after its deployment it turns to its mode M2 for good (token_swire2_s → SwitchMode, `_restartFSM`): a second
 * strike CHAMPAGNE_GAP s after the first; a swing the switch cuts spends nothing and starts anew. As the swing ends, struck
 * or not (its target died), the bomb is used up (swire2_token[withdraw] on ON_CAST_END).
 *
 * Nothing on its prefab makes it invincible, 禁疗 or 不可选中. What keeps every enemy, terrain and ally effect off it is its
 * entity category TRAP_OR_ITEM (data `trapCategory`: targeting.js outOfCategory, Battle.allySelectable), so in this mode its
 * 1000 HP never move; its HP bar is hidden (shared/trap-tokens.js NO_HP_TOKENS). It leaves with her (installOwnerExit).
 * @param {Rec} bb @param {Rec} _raw @param {Def | null} def @returns {TokenKit}
 */
function champagne(bb, _raw, def) {
  const scale = num(bb['attack@atk_scale'] ?? bb.atk_scale, 0);
  const slug = num(bb['attack@sluggish'] ?? bb.sluggish, 0);
  const extraAfter = num(bb.duration_switch, Infinity);
  const clip = def?.attackAnim, strikeAt = num(clip?.hit, num(clip?.dur, 0));
  /** @param {Battle} battle @param {Unit} unit @param {Unit} hit @param {boolean} first */
  const strike = (battle, unit, hit, first) => {
    if (!hit.alive) return;
    // (`_activeBuffs`: before the damage; M2's MultiMeleeAttack gives them with its first strike only, `_onlyFeedActiveBuffToFirstOne`)
    if (first && slug > 0) battle.applyStatus(hit, 'sluggish', { duration: slug, source: unit });
    battle.dealDamage(unit, hit, { amount: ownerAtk(unit) * scale, type: 'phys', isAttack: true, isSkill: true, tags: ['summon', 'trap'] });
    // `consumed`: the bomb is used up by its own blast — clients play its impact sound, not a death sound
    battle.fx('champagneBomb', { x: unit.x, y: unit.y, id: unit.id, target: hit.id, consumed: true });
  };
  return {
    // (no skill of its own here: its PassiveSkill is `_hidden` and plays no clip, so no 'skill' event goes to the view)
    skill: null,
    trait: { noAttack: true },
    install(battle, unit) {
      battle.on('tick', () => {
        if (!unit.alive || !unit.deployed) return;
        const m = unit.mem;
        if (!m.champagneM2 && battle.time - unit.deployedAt >= extraAfter - 1e-9) {
          m.champagneM2 = true;
          m.champagneSwing = null;
          battle.fx('tokenMode', { x: unit.x, y: unit.y, id: unit.id, src: unit.ownerUnit?.id, mode: 'M2' });
        }
        if (m.champagneSwing || battle.time < (unit.bornUntil ?? -Infinity) - 1e-9) return;
        const on = battle.enemiesOnTiles([unit.tileR * COLS + unit.tileC], unit, CHAMPAGNE_TRIGGER).filter((e) => atRootTile(e, unit.tileR, unit.tileC));
        if (!on.length) return;
        const hit = sortEnemyTargets(battle, unit, on, null)[0];
        const swing = m.champagneSwing = {}, twice = !!m.champagneM2;
        // (the mode's buff is over in the bomb's own tick, before the strike of that step)
        const live = () => unit.alive && m.champagneSwing === swing && (twice || battle.time - unit.deployedAt < extraAfter - 1e-9);
        const end = () => battle.retreat(unit, { reason: 'expired', permanent: true, dying: false });
        battle._ev(['swing', unit.id, strikeAt, 'none', 0, hit.id]);
        // (both strikes in the coroutine turn: the clip's OnAttack event, then `_triggerDelta` of whole frames)
        battle.after(battle.eventWait(strikeAt), () => {
          if (!live()) return;
          strike(battle, unit, hit, true);
          if (!twice) end();
          else battle.after(stopSteps(CHAMPAGNE_GAP) * TICK, () => { if (live()) { strike(battle, unit, hit, false); end(); } }, { owner: unit, coroutine: true });
        }, { owner: unit, coroutine: true, late: true });
      }, { owner: unit });
    },
  };
}

/**
 * 从不混淆的方向 (乌尔比安 S3): marker of the owner's original tile; the owner returns there when the skill ends — a
 * 【移动】 (Battle.moveRedeploy, SP emptied: PRTS 乌尔比安 S3 备注 "【返回】时将清空技力"). The 乌尔比安 kit brings him back
 * itself (its onEnd retreats the marker first); this is the fallback for a kit that only places the marker.
 * @returns {TokenKit}
 */
function ulpiaMarker() {
  return {
    skill: null,
    trait: { noAttack: true },
    install(battle, unit) {
      untargetable(battle, unit);
      holdInvincible(battle, unit);   // ulpia_block_passive: 无敌 (its 孤立 is the data's `abnormal`)
      bindToOwnerSkill(battle, unit, { dying: false });
      const home = () => {
        if (!unit.alive) return;
        const r = unit.tileR, c = unit.tileC;
        battle.retreat(unit, { reason: 'expired', permanent: true, dying: false });
        const o = ownerOf(unit);
        if (o && o.alive && o.deployed && (o.tileR !== r || o.tileC !== c) && battle.moveRedeploy(o, r, c, { clearSp: true })) battle.fx('ulpiaReturn', { x: c, y: r, id: o.id });
      };
      // runs before bindToOwnerSkill's plain retreat (higher priority): retreat + bring the owner home
      battle.on('skillEnd', (ctx) => {
        if (ctx.unit === unit.ownerUnit && unit.mem.boundActivation != null && ctx.skill.activations === unit.mem.boundActivation) home();
      }, { owner: unit, priority: 10 });
      battle.on('death', (ctx) => { if (ctx.unit === unit.ownerUnit && unit.alive) battle.retreat(unit, { reason: 'expired', permanent: true, dying: false }); }, { owner: unit });
    },
  };
}

/** 黄金盟誓 (维娜·维多利亚 S3): attacks deal true damage (trait); lasts while the owner's skill runs. @param {Rec} bb @param {Rec} raw @param {Def | null} def @returns {TokenKit} */
function goldenOath(bb, raw, def) {
  const trueDmg = /真实伤害/.test(String(def?.trait ?? ''));
  return {
    skill: null,
    trait: trueDmg ? { dmgType: 'true' } : {},
    install(battle, unit) { bindToOwnerSkill(battle, unit, { dying: true }); },
  };
}

/**
 * 爬行号·防护单元 (凯瑟琳 talent 定向支援信号; a hand piece the player places and turns, user playtest #6): "使一名干员
 * 获得相当于凯瑟琳生命上限20%的屏障（若目标最近5秒内未受攻击，则每秒补充…不超过初始上限），装置效果不叠加". The client's
 * AuraAbility `ShieldAura`: every operator on its range (1-1: its tile + the tile it faces), of any player, holds its buff
 * catsld_t_1 while there. The buffs of several devices on one operator are one override group: the first holds, and as it
 * goes the next one starts anew, with the full shield. The one in force gives the shield, refills it `interval` s after the
 * operator's last damage (a cancelled one counts too) and each `every` s from then — not while its own 凯瑟琳's S2 runs —,
 * and takes it away as the device leaves. A 凯瑟琳's S2 refills through any device's (catCoreOf, kits/ops/op-cathy.js).
 * Untargetable ("不会受到攻击") and invulnerable. docs/rules/sim.md 「필드 전체의 오라」.
 * @param {Rec} bb @param {Rec} raw @param {Def | null} def @returns {TokenKit}
 */
function catShield(bb, raw, def) {
  const t = talentBb(def, 'max_shield_ratio');
  const idle = num(t.interval, 0);
  const every = num(t['catsld_t_1[timer][interval].interval'], 1);
  const maxRatio = num(t.max_shield_ratio, 0);
  const refill = num(t.shield_ratio_each_trigger, 0);
  return {
    skill: null,
    trait: { noAttack: true },
    install(battle, unit) {
      const all = stateOf(battle).catHolds;
      /** This device's holds. @type {Map<Unit, CatHold>} */
      const mine = new Map();
      battle.addBuff(unit, { key: 'token:catDevice', flags: { invulnerable: true }, persist: true, allowDead: true });
      const here = () => unit.alive && unit.deployed;
      const ownerHp = () => (ownerOf(unit) ?? unit).s.maxHp;
      const ownerSkillOn = () => { const sk = ownerOf(unit)?.alive ? ownerOf(unit)?.skill : null; return !!(sk && sk.active && sk.isTimed); };
      /** @param {Unit} a @param {number} ratio of 凯瑟琳's max HP */
      const give = (a, ratio) => {
        const cap = ownerHp() * maxRatio, amount = ownerHp() * ratio;
        if (!(cap > 0) || !(amount > 0)) return;
        const b = /** @type {{ shield?: number } | null} */ (a.findBuff(CAT_SHIELD_KEY));
        if (b) { b.shield = Math.min(cap, (b.shield || 0) + amount); a.markDirty(); } else battle.addBuff(a, { key: CAT_SHIELD_KEY, shield: Math.min(cap, amount), duration: Infinity, visible: true, source: unit });
      };
      /** @param {Unit} a */
      const take = (a) => {
        const h = /** @type {CatHold} */ ({
          seq: a.deploySeq, next: Infinity,
          start() {
            if (!a.alive || !a.deployed) return;
            h.next = battle.time + idle + every;
            give(a, maxRatio);
            battle.fx('catShield', { x: a.x, y: a.y, id: a.id, from: unit.id });
          },
          refill() { give(a, num(/** @type {Array<{ group: string | null, data?: Rec }>} */ (a.buffs).find((b) => b.group === CAT_OVERWRITE)?.data?.ratio, refill)); },
        });
        mine.set(a, h);
        const list = all.get(a);
        if (list) list.push(h); else { all.set(a, [h]); h.start(); }
      };
      /** @param {Unit} a */
      const drop = (a) => {
        const list = all.get(a) ?? [], i = list.indexOf(/** @type {CatHold} */ (mine.get(a)));
        mine.delete(a);
        list.splice(i, 1);
        if (!list.length) all.delete(a);
        if (i !== 0) return;
        battle.removeBuff(a, CAT_SHIELD_KEY);
        list[0]?.start();
      };
      const look = () => {
        const keys = here() ? unit.rangeKeys || [] : [];
        for (const [a, h] of mine) if (!a.alive || !a.deployed || a.deploySeq !== h.seq || !keys.includes(a.tileR * COLS + a.tileC)) drop(a);
        for (const k of keys) {
          const a = battle.unitAt((k / COLS) | 0, k % COLS);
          if (a && a.kind === 'op' && a.deployed && !mine.has(a) && battle.allySelectable(a, unit)) take(a);
        }
      };
      battle.on('deploy', look, { owner: unit });
      battle.on('death', look, { owner: unit });
      // it leaves with 凯瑟琳 (installOwnerExit) and comes back on its tile once she stands again
      enableRespawn(battle, unit, { delay: (u) => u.base.respawnTime, onExpire: true });
      battle.on('tick', () => {
        look();
        for (const h of mine.values()) {
          if (battle.time < h.next - 1e-9) continue;
          h.next += every;
          if (!ownerSkillOn()) h.refill();
        }
      }, { owner: unit });
      // catsld_t_1 ON_TAKE_DAMAGE: the timer starts again
      const hit = (/** @type {{ target: Unit, dmg: Parameters<typeof isHpLoss>[0] }} */ { target, dmg }) => {
        const h = mine.get(target);
        if (h && h.next < Infinity && dmg?.type !== 'element' && !isHpLoss(dmg)) h.next = battle.time + idle + every;
      };
      battle.on('damaged', hit, { owner: unit });
      battle.on('voidHit', hit, { owner: unit });
    },
  };
}

// ---------------------------------------------------------------------------------------------------------------
// 炎佑 (enemy_9012_acloon as an ally)

/** Enemy-shaped 炎佑 record (enemies.json) for data sets without the tokens.json entry; null when tokens.json has it. @param {Battle} battle */
function yanyouFallbackDef(battle) {
  if (battle.data.getToken?.(TOKEN_IDS.yanyou)) return null;
  return battle.data.rawEnemy?.(TOKEN_IDS.yanyou) ?? null;
}

/**
 * 炎佑 (PRTS “炎佑” 级别0(卫戍协议), enemy_database enemy_9012_acloon; user playtest #4 item 12):
 *   * moves on its own — "持续追踪全场范围内仇恨值最高的敌方单位": it flies after the highest-aggro targetable enemy of
 *     the whole field (the operator order: taunt, least remaining path, earliest spawned; while 祛恶之焰 channels, its
 *     locked target) and hovers over it (YANYOU_STOP short of its position; a 2nd 炎佑 of 9 炎 hovers 0.8 row beside the
 *     first); with no enemy on the field it stays where it is (user playtest #4: "停留在最后在的位置，而不是往一个固定位置
 *     返回"; PRTS says it then tracks a random tile — the user's first-hand account wins);
 *   * normal attack: rangeRadius 2.0, arts, 3 targets ("可同时攻击3个目标", talent 1.attack@max_target);
 *   * every damage it deals adds burn = ATK × 2.ep_damage_ratio (20 %: "自身造成伤害时，附加攻击力20%的灼燃损伤"; the
 *     official 下半 notice: "祛恶之焰附带的灼燃损伤调整为基于炎佑的攻击力") — normal attacks AND flame ticks;
 *   * 元素脆弱 aura: enemies within YANYOU_FRAGILE_RADIUS (1.5, PRTS "自身<固定半径>半径1.5范围内") take 元素伤害 (burst
 *     damage) × 2.damage_scale (1.2) — not the gauge fill (damage.js);
 *   * immune to element damage ("即将受到元素损伤前取消此元素损伤");
 *   * 祛恶之焰 [模式乙] (the 炎 bond's mode, Skill_2; cooldown / initCooldown 15, atk_scale 0.6, hit_duration 20,
 *     range_radius 1.0): "触发索敌和普通攻击相同：锁定1个目标持续施法，最多持续20秒，每秒对目标周围半径1.0范围内的所有
 *     敌方单位造成攻击力60%的法术伤害（范围伤害为中点判定…对被锁定的目标也不例外）※施法期间受到沉默影响后，立即结束技能".
 *     It fires when a normal attack would (SP = the 15 s cooldown), locks that attack's first target, channels on it
 *     (no normal attacks meanwhile), deals the 1 s ticks (the first at once) and ends after 20 s, when the locked
 *     target is gone (dead, left, untargetable — "锁定1个目标…最多持续") or when silenced; the cooldown then runs again
 *     from the end of the channel (official client: Skill_2 is an `EnemySkill` whose ability, a `RangedAttack` with
 *     `_waitForProjectileInvalid`, keeps casting while its line projectile lives; `EnemySkill.OnTick` runs the cooldown
 *     only when not casting and `_OnCastFinish` restarts it). The line, projectile_enemy_acloon_line (a LassoProjectile),
 *     lasts the blackboard `hit_duration` (`_linkDuration` 7 when absent) and breaks when 炎佑 is silenced or stunned
 *     (a freeze too) or its target dies or leaves the field (2026-11-14, 공식 클라에서 확인; below).
 */
const YANYOU_STOP = 0.25;             // [ASSUMED] how close it hovers to the tracked enemy (tiles)
const YANYOU_FRAGILE_RADIUS = 1.5;    // PRTS "在场期间自身<!--固定半径-->半径1.5范围内的敌方单位受到20%的元素脆弱"
const YANYOU_AURA_EVERY = 0.2;        // aura refresh period (s); the status lasts two periods
const YANYOU_PROFILE = Object.freeze({ canHitFly: true });

/** Highest-aggro targetable enemy of the whole field for `u` (operator order, targeting.js sortEnemyTargets). @param {Battle} battle @param {Unit} u */
function topAggroEnemy(battle, u) {
  let best = null, bk = null;
  for (const e of battle.enemies) {
    if (!canTargetEnemy(u, e, YANYOU_PROFILE)) continue;
    const k = [-(e.s.taunt || 0), battle.remainingDistance(e), e.spawnSeq];
    if (!bk || k[0] < bk[0] || (k[0] === bk[0] && (k[1] < bk[1] - 1e-9 || (Math.abs(k[1] - bk[1]) <= 1e-9 && k[2] < bk[2])))) { best = e; bk = k; }
  }
  return best;
}

/** @param {Rec} bb @param {Rec} raw @returns {TokenKit} */
function yanyouKit(bb, raw) {
  // enemy-shaped record: `talents` is one { bb } object, `skills` the enemy skill list
  const tal = raw?.talents && !Array.isArray(raw.talents) ? raw.talents.bb ?? {} : raw?.talent ?? {};
  const skills = Array.isArray(raw?.skills) ? raw.skills : [];
  // the 炎 bond summons 模式乙 (Skill_2, PRTS: "由核心盟约-炎召唤时为模式乙"); 模式甲 (Skill) hits the target only
  const sk = skills.find((s) => s.prefabKey === 'Skill_2') ?? skills.find((s) => s.prefabKey === 'Skill') ?? skills[0] ?? {};
  const maxTargets = Math.max(1, Math.floor(num(tal['1.attack@max_target'], 1)));
  const epRatio = num(tal['2.ep_damage_ratio'], 0);
  const fragMul = num(tal['2.damage_scale'], 1);
  const radius = num(raw?.stats?.rangeRadius, 0) > 0 ? num(raw.stats.rangeRadius, 0) : 2;
  const moveSpeed = num(raw?.stats?.moveSpeed, 1);
  const cd = num(sk.cooldown, 0);
  const initCd = num(sk.initCooldown, cd);
  const flameScale = num(sk.bb?.atk_scale, 0);
  const flameDur = num(sk.bb?.hit_duration, 0);
  const flameR = num(sk.bb?.range_radius, 0);
  /**
   * The channel's locked target while the link holds, else null: LassoProjectile.DoLink holds while the target is alive
   * and valid and, an enemy, not OUT_OF_GROUND (`_ValidForLassoProjectile`) — our alive, deployed and not off the field
   * (`hidden`, a DISAPPEAR leg); it does not look at its targetability (a 隐匿, sleep or 无法选中 it gains does not free it;
   * 공식 클라에서 확인 2026-11-14, until then canTargetEnemy).
   * @param {Unit} u
   */
  const lockOf = (u) => {
    const t = u.mem.flame?.target;
    return t && t.alive && t.deployed && !t.hidden ? t : null;
  };
  /** @param {Unit} u */
  const refreshKeys = (u) => {
    // cached while it hovers in place — unless the engine rebuilt the range from the (dummy) grid meanwhile
    // (a rangeExtend buff / skill range switch calls _refreshRange around its spawn tile)
    if (u.mem.keysAt && u.rangeKeys === u.mem.keysRef && Math.abs(u.mem.keysAt.x - u.x) < 0.05 && Math.abs(u.mem.keysAt.y - u.y) < 0.05) return;
    const keys = [];
    const r0 = Math.floor(u.y - radius), r1 = Math.ceil(u.y + radius), c0 = Math.floor(u.x - radius), c1 = Math.ceil(u.x + radius);
    for (let r = Math.max(0, r0); r <= Math.min(ROWS - 1, r1); r++) {
      for (let c = Math.max(0, c0); c <= Math.min(COLS - 1, c1); c++) if (hypot(c - u.x, r - u.y) <= radius + 1e-9) keys.push(r * COLS + c);
    }
    u.rangeKeys = keys;
    u.rangeKeySet = new Set(keys);
    u.baseRangeKeys = keys;
    u.mem.keysRef = keys;
    u.mem.keysAt = { x: u.x, y: u.y };
  };
  return {
    skill: cd > 0 && flameDur > 0 ? {
      kind: 'duration', duration: flameDur, spType: 'time', spCost: cd, initSp: Math.max(0, cd - initCd), trigger: 'DEFAULT',
      attack: { noAttack: true },                                  // channelling: no normal attacks
      onStart({ battle, unit }) {
        // "触发索敌和普通攻击相同": the normal attack's first target
        const list = battle.enemiesInKeys(unit.rangeKeys, unit, YANYOU_PROFILE);
        sortEnemyTargets(battle, unit, list, null);
        unit.mem.flame = { target: list[0] ?? null, acc: 1 };
        if (!list[0]) /** @type {SkillRuntime} */ (unit.skill).end('noTarget');
      },
      onTick({ battle, unit, dt }) {
        const f = unit.mem.flame;
        if (!f) return;
        // the link projectile is silenceable (`_isSilenceable`): LinkProjectile.OnTick interrupts it while its source
        // `isSilencedOrStunned` (SILENCED, STUNNED — our stun flag, a freeze's and a 浮空's included), and the cast ends
        // with it (RangedAttack waits while its projectile lives; 공식 클라에서 확인 2026-11-14 — until then a stun or a
        // freeze kept the lock and only paused the damage)
        if (unit.s.flags.silence) { /** @type {SkillRuntime} */ (unit.skill).end('silence'); return; }
        if (unit.s.flags.stun) { /** @type {SkillRuntime} */ (unit.skill).end('stun'); return; }
        const t = lockOf(unit);
        if (!t) { /** @type {SkillRuntime} */ (unit.skill).end('targetLost'); return; }
        if (!unit.canAct) return;
        f.acc += dt ?? battle.dt;
        if (f.acc < 1 - 1e-9) return;
        f.acc -= 1;
        // centre-point AoE around the locked target, searched again every second (the target itself included)
        const hit = flameR > 0 ? battle.foesInRadius(t.x, t.y, flameR) : [];
        if (!hit.includes(t)) hit.unshift(t);
        for (const e of hit) battle.dealDamage(unit, e, { amount: unit.s.atk * flameScale, type: 'arts', isSkill: true, tags: ['flame'] });
        battle.fx('yanyouFlame', { x: t.x, y: t.y, id: unit.id, target: t.id, r: flameR, n: hit.length, dur: 1 });
      },
      onEnd({ unit }) { unit.mem.flame = null; },
    } : null,
    trait: { attack: 'ranged', dmgType: 'arts', projectile: 'bolt', canHitFly: true, maxTargets, heal: null, noAttack: false },
    install(battle, unit) {
      unit.motion = 'FLY';
      if (!(unit.base.spRecovery > 0)) unit.base.spRecovery = 1; // the cooldown ticks as time SP (data spRecovery 0)
      unit.base.blockCnt = 0;
      const speed = moveSpeed * MOVE_SCALE;
      onDeploy(battle, unit, () => { unit.mem.keysAt = null; refreshKeys(unit); });
      // every damage it deals adds burn (not the burn itself, not element bursts; not a killing blow — the hook runs
      // before the kill, at 0 HP: no burst on the corpse). acloon_element is ON_OUTPUT_DAMAGE with no value check: a
      // dodged hit or one a shield took whole adds it too (on a 无敌 / 沉睡 enemy the engine's element path takes none)
      if (epRatio > 0) {
        /** @param {{ source: Unit | null, target: Unit }} ctx @param {string} type */
        const burn = (ctx, type) => {
          const t = ctx.target;
          if (ctx.source !== unit || !t || t.side !== 'enemy' || !hasHp(t)) return;
          if (type === 'element' || type === 'elemental') return;
          battle.dealDamage(unit, ctx.target, { type: 'element', element: 'burn', amount: unit.s.atk * epRatio, tags: ['yanyou'] });
        };
        battle.on('damaged', (ctx) => burn(ctx, ctx.type), { owner: unit });
        battle.on('voidHit', (ctx) => burn(ctx, ctx.dmg.type), { owner: unit });
      }
      // "即将受到元素损伤前取消此元素损伤"
      battle.on('elementHit', (ctx) => { if (ctx.target === unit) ctx.dmg.cancel = true; }, { owner: unit });
      let auraAcc = YANYOU_AURA_EVERY;
      battle.on('tick', ({ dt }) => {
        if (!unit.alive || !unit.deployed) return;
        if (unit.canAct && !unit.s.flags.noMove && speed > 0) {
          const tgt = lockOf(unit) ?? topAggroEnemy(battle, unit);
          if (tgt) {
            const dx = tgt.x - unit.x, dy = tgt.y + num(unit.mem.hoverDy, 0) - unit.y;
            const d = hypot(dx, dy);
            if (d > YANYOU_STOP + 1e-6) {
              const step = Math.min(d - YANYOU_STOP, speed * dt);
              const R = battle.rect;
              unit.x = Math.max(R.c0, Math.min(R.c1, unit.x + (dx / d) * step));
              unit.y = Math.max(R.r0, Math.min(R.r1, unit.y + (dy / d) * step));
              // its tile is the one under it now (格子判定 picks it there — enemy tile areas, ally tile ranges); it
              // never holds that tile (_deploy: a flyer is not in the occupancy map)
              unit.tileR = Math.round(unit.y); unit.tileC = Math.round(unit.x);
            }
          }
        }
        refreshKeys(unit);
        auraAcc += dt;
        if (fragMul > 1 && auraAcc >= YANYOU_AURA_EVERY - 1e-9) {
          auraAcc = 0;
          for (const e of battle.foesInRadius(unit.x, unit.y, YANYOU_FRAGILE_RADIUS)) {
            battle.applyStatus(e, 'elemFragile', { duration: 2 * YANYOU_AURA_EVERY, value: fragMul - 1, source: unit });
          }
        }
      }, { owner: unit });
    },
  };
}

/**
 * Stage positions held for the band map characters (data/stages.json `mapChars`: the levels' predefined 预备干员-医疗 /
 * Touch of 外勤医疗, hidden until a player holds the strategy), as tile keys.
 * @param {Battle} battle
 */
function mapCharKeys(battle) {
  const list = battle.stage?.raw?.mapChars ?? battle.stage?.mapChars ?? [];
  const out = new Set();
  for (const m of Array.isArray(list) ? list : []) if (m && Array.isArray(m.pos)) out.add(m.pos[0] * COLS + m.pos[1]);
  return out;
}

/**
 * Free field tile for a flyer: the player's half, void/non-deployable tiles first, nearest to the half's centre — never a
 * map character's position: the 炎佑 spawns at the same battle start as 外勤医疗's medic and took its tile on the maps
 * whose free void tiles nearest the centre include it (战场#08 涨潮控制 always, 战场#07 排气格栅 with 9 炎), so the medic
 * never stood (community report of 2026-10-06 「Touch策略给的医疗干员会跟炎盟约的炎祐冲突，无法同时出场」).
 * @param {Battle} battle @param {string} playerId @param {Set<number>} taken
 */
function airTile(battle, playerId, taken) {
  const R = battle.rect;
  const ps = battle.getPlayer(playerId);
  let c0 = R.c0, c1 = R.c1;
  if (battle.players.length > 1 && ps) {
    if (battle.wide) [c0, c1] = wideSpan(battle.players, ps, R);
    else if (ps.half === 'R') c0 = Math.max(c0, 11); else c1 = Math.min(c1, 10);
  }
  const cr = (R.r0 + R.r1) / 2, cc = (c0 + c1) / 2;
  const held = mapCharKeys(battle);
  let /** @type {[number, number] | null} */ best = null, /** @type {number[] | null} */ bs = null;
  for (let r = R.r0; r <= R.r1; r++) {
    for (let c = c0; c <= c1; c++) {
      if (taken.has(r * COLS + c) || held.has(r * COLS + c) || !tileFree(battle, r, c)) continue;
      const t = battle.grid.tile(r, c);
      const cls = t.build === 'NONE' && t.pass !== 'ALL' ? 0 : t.build === 'NONE' ? 1 : 2;
      const s = [cls, hypot(r - cr, c - cc), r * COLS + c];
      let less = !bs;
      if (!less) for (let i = 0; i < 3; i++) { if (s[i] < /** @type {number[]} */ (bs)[i] - 1e-9) { less = true; break; } if (s[i] > /** @type {number[]} */ (bs)[i] + 1e-9) break; }
      if (less) { best = [r, c]; bs = s; }
    }
  }
  return best;
}

/**
 * The official spawn point of the 炎佑 (docs/rules/sim.md 「炎佑 등장 위치」): the client's 炎 bond buff (`bondeffect_yan`,
 * ON_AUTO_CHESS_MODE_CHANGED) calls `SummonEnemiesFollowBranchRoute` with `_defaultBranchId` "dragon" — the wave level's
 * `branches.dragon` spawn, on its `extraRoutes[routeIndex]` (the client's `Scheduler.SpawnSummonedEnemyWithBranchRoute` →
 * `TryGetEnemyRouteFromBranch`): the start of that route — (11, 7) on the normal and lone-helper 联防 levels, (11, 16)
 * ±0.5 (`spawnRandom`) on the two-helper 联防 one, (4, 10) on the boss levels ((4, 9) / (4, 8) on two solo ones). Both
 * sides of a field take the same point (the buff only keeps one summon per side, `side_a_dragon` / `side_b_dragon`); the
 * mirrored right half of a boss pair takes it mirrored. Returns { r, c, dx, dy } (dx / dy: the random offset drawn from
 * the battle rng, x and y each uniform within ±spawnRandom — the client's `Route.GetSpawnOffset`, `RandomVector2`) or
 * null without a template / branch.
 * @param {Battle} battle @param {Rec | null} ps
 */
function yanyouSpawnPoint(battle, ps) {
  const o = battle.opts || {};
  let tpl = null;
  for (const cand of [o.waveTemplate, o.template, o.templateId, o.waveId]) {
    if (!cand) continue;
    const t = typeof cand === 'string' ? battle.data.getWave?.(cand) : cand;
    if (t && typeof t === 'object') { tpl = t; break; }
  }
  const br = tpl?.branches?.dragon;
  const s = Array.isArray(br) && Array.isArray(br[0]) ? br[0].find((x) => x && String(x.key ?? x.enemyKey) === TOKEN_IDS.yanyou) : null;
  const route = s && Array.isArray(tpl.extraRoutes) ? tpl.extraRoutes[s.routeIndex] : null;
  const st = route && Array.isArray(route.start) ? route.start : null;
  if (!st || !Number.isFinite(st[0]) || !Number.isFinite(st[1])) return null;
  const r = st[0], c = ps?.mirror ? STAGE_COLS - 1 - st[1] : st[1];
  const R = battle.rect;
  if (r < R.r0 || r > R.r1 || c < R.c0 || c > R.c1) return null;
  const sr = Array.isArray(route.spawnRandom) ? route.spawnRandom : null;
  const dx = sr && sr[0] > 0 ? battle.rng.range(-sr[0], sr[0]) : 0;
  const dy = sr && sr[1] > 0 ? battle.rng.range(-sr[1], sr[1]) : 0;
  return { r, c, dx, dy };
}

/**
 * 炎 bond summon: spawn `count` “炎佑” for `playerId` (flying ally that picks its own targets; bonds.js computes the
 * numbers). atk / hp (0.3 × the 炎 sums at battle start) are ADDED to the template stats (600 / 12000): PRTS "登场时使
 * 自身攻击力、生命值增加召唤自身的玩家场地上的所有【炎】盟约干员攻击力、生命值的30%（最终加算）". atkMul (9 炎: ×1.5 on the
 * whole ATK — the client buff graph act1autochess_bond_eff_yan `[long]` is an ATK FINAL_SCALER) and dmgTakenMul (9 炎: 0.1)
 * are applied as a persistent buff. Returns the spawned units.
 * @param {Battle} battle
 * @param {string} playerId
 * @param {{ atk?: number, hp?: number, atkMul?: number, dmgTakenMul?: number, count?: number }} [opts]
 */
export function spawnYanyou(battle, playerId, { atk, hp, atkMul = 1, dmgTakenMul = 1, count = 1 } = {}) {
  const rec = battle.data.rawToken?.(TOKEN_IDS.yanyou) ?? battle.data.rawEnemy?.(TOKEN_IDS.yanyou) ?? null;
  if (!rec) return [];
  const def = yanyouFallbackDef(battle);
  const n = Math.max(0, Math.min(Math.floor(num(count, 1)), Math.max(1, Math.floor(num(rec.deployLimit ?? rec.stats?.deployLimit, 2)))));
  const out = [];
  const taken = new Set();
  const base = rec.stats || {};
  /** @type {Record<string, number>} */
  const stats = {};
  if (num(atk, -1) >= 0) stats.atk = num(base.atk, 0) + num(atk, 0);
  if (num(hp, 0) > 0) stats.maxHp = num(base.maxHp, 0) + num(hp, 1);
  const ps = battle.getPlayer(playerId);
  for (let i = 0; i < n; i++) {
    // the official point (yanyouSpawnPoint) — every 炎佑 of the bond there (9 炎: the client's two summons on the same
    // route; the second hovers beside the first, hoverDy); without a template the old pick (airTile)
    const pt = yanyouSpawnPoint(battle, ps);
    const tile = pt ? [pt.r, pt.c] : airTile(battle, playerId, taken);
    if (!tile) break;
    taken.add(tile[0] * COLS + tile[1]);
    // `force`: the point is often under a deployed operator or summon (11, 7 is a board tile); a flyer holds no tile
    // (Battle._deploy), but spawnToken refuses an occupied tile before the kit makes it one — no 炎佑 at all then
    const u = battle.spawnToken(playerId, TOKEN_IDS.yanyou, tile[0], tile[1], { ...(def ? { def } : {}), stats, dir: ps ? ps.dir : 'RIGHT', force: true });
    if (!u) continue;
    if (pt && (pt.dx || pt.dy)) {
      const R = battle.rect;
      u.x = Math.max(R.c0, Math.min(R.c1, u.x + pt.dx));
      u.y = Math.max(R.r0, Math.min(R.r1, u.y + pt.dy));
      u.tileR = Math.round(u.y); u.tileC = Math.round(u.x);
    }
    const mods = {};
    if (num(atkMul, 1) !== 1 && num(atkMul, 1) >= 0) mods.atkMul = num(atkMul, 1);
    if (num(dmgTakenMul, 1) !== 1 && num(dmgTakenMul, 1) >= 0) mods.dmgTakenMul = num(dmgTakenMul, 1);
    if (Object.keys(mods).length) battle.addBuff(u, { key: 'bond:yanyou', persist: true, allowDead: true, mods });
    u.mem.hoverDy = out.length === 0 ? 0 : (out.length % 2 ? 0.8 : -0.8); // the 2nd one hovers beside the first
    u.hp = u.s.maxHp;
    battle.fx('yanyouSummon', { x: u.x, y: u.y, id: u.id, playerId });
    out.push(u);
  }
  return out;
}

// ---------------------------------------------------------------------------------------------------------------
// band map characters (预备干员-医疗 / Touch)

/**
 * Exits that give Touch's 超脱 its SP: its buff (acmedc_t_2) acts on ON_OWNER_KILLED, which the client runs for every end
 * that is a death (Buff.OnOwnerFinish, Entity.IfReasonIsDeath) — a knock-out ('killed') and a Battle.retreat `dying`:
 * 史尔特尔's 余烬 (PRTS Touch(卫戍协议) 第二天赋 备注 "部分有死亡动画的强制撤退（如史尔特尔的天赋效果）也能触发这一天赋"), 耀骑士临光
 * S2's end, 丰川祥子 S3's Fever end … (docs/rules/sim.md 「죽음인 퇴장과 조용한 퇴장」). Not 伊内丝 S3's first placement, a 商人
 * that cannot pay, the 突袭 jump or the 联防 setup: silent ones.
 * @param {Rec} ctx
 */
const touchExitCounts = (ctx) => ctx.reason === 'killed' || !!ctx.dying;

/**
 * Talents of the band map characters (data talents of the character record) — and of the Touch 补位 stand-in, whose kit
 * (kits/ops/standin-acmedc.js) uses this one implementation, the module's 超脱 upgrade (8 SP) coming with the record:
 *   plain stat talent  "攻击力+4%" (预备干员-医疗 攻击提升) → persistent ATK/DEF/HP/ASPD buff
 *   攫升  "治疗目标时使其获得3点技力" (Touch) → every heal the character outputs gives its target `sp` SP — PRTS 备注 "本天赋只需
 *         Touch输出治疗便能触发（无需实际产生治疗量）": herself too, and a heal that restores nothing (a full-HP target: S3's
 *         extra heal) and one its target's 禁疗 refuses ('voidHeal': the buff acmedc_t_1 acts on her ON_OUTPUT_MODIFIER,
 *         which the client runs before the target takes or refuses the heal — her heal flies, so a target picked at the
 *         cast can be 禁疗 when it lands); not a device or a unit without a skill, not her own HP-regeneration tick (no
 *         heal she outputs)
 *   超脱  "攻击范围内的友方干员被击倒时获得5点技力" (Touch) → an allied operator knocked out (or forced out dying:
 *         touchExitCounts) on a tile of its range: +`sp` SP
 * @param {Def | null} def
 */
export function mapCharTalents(def) {
  /** @type {TokenKit[]} */
  const out = [];
  for (const t of def?.talents ?? []) {
    const bb = t?.bb ?? {};
    const text = String(t?.description ?? '');
    const sp = num(bb.sp, 0);
    if (sp > 0 && /治疗.*技力/.test(text)) {
      out.push({ install(battle, unit) {
        /** @param {{ source: Unit | null, target: Unit | null, opts?: { regen?: boolean } }} ctx */
        const give = (ctx) => {
          const tg = ctx.target;
          if (ctx.source !== unit || ctx.opts?.regen || !tg || tg.kind === 'device' || !tg.skill || tg.skill.noSkill) return;
          tg.skill.gainSp(sp, 'talent');
        };
        battle.on('heal', give, { owner: unit, priority: -200 });
        battle.on('voidHeal', give, { owner: unit, priority: -200 });
      } });
    } else if (sp > 0 && /被击倒/.test(text)) {
      out.push({ install(battle, unit) {
        battle.on('death', (ctx) => {
          const d = ctx.unit;
          if (!touchExitCounts(ctx) || !unit.alive || !unit.deployed || !unit.skill || !d || d === unit || d.kind !== 'op' || d.ownerId !== unit.ownerId) return;
          if ((unit.rangeKeySet || new Set(unit.rangeKeys || [])).has(d.tileR * COLS + d.tileC)) {
            unit.skill.gainSp(sp, 'talent');
            battle.fx('spGain', { x: unit.x, y: unit.y, id: unit.id, n: sp });
          }
        }, { owner: unit });
      } });
    } else if (!/时|每|若|当/.test(text)) {
      const mods = {};
      if (num(bb.atk, 0)) mods.atkPct = num(bb.atk, 0);
      if (num(bb.def, 0)) mods.defPct = num(bb.def, 0);
      if (num(bb.max_hp, 0)) mods.hpPct = num(bb.max_hp, 0);
      if (num(bb.attack_speed, 0)) mods.aspd = num(bb.attack_speed, 0);
      if (Object.keys(mods).length) {
        out.push({ install(battle, unit) { battle.addBuff(unit, { key: `talent:${t.name || 'stat'}`, persist: true, allowDead: true, mods, tags: ['talent'] }); } });
      }
    }
  }
  return out;
}

/** 预备干员-医疗: generic kit (治疗强化·β型 ATK +50 %) + its stat talent. @param {Rec} bb @param {Rec} raw @param {Def | null} def @returns {TokenKit} */
function reserveMedicKit(bb, raw, def) {
  const k = def?.skill ? genericKit(bb, raw, def) : { skill: null, talents: [] };
  return { ...k, talents: [...(k.talents ?? []), ...mapCharTalents(def)] };
}

/**
 * Touch 恳切福音 (skchr_acmedc_3): +ATK, 2 heal targets in the skill range, ×heal_scale on allies below hp_ratio, +addition
 * heal — one implementation for the 外勤医疗 map character (touchKit) and the Touch 补位 stand-in (kits/ops/
 * standin-acmedc.js). `skill` = the skill record (`rangeGrid`, `duration`) of blackboard `bb`. Returns `{ skill:
 * SkillSpec, install(battle, unit) }`: `install` adds the heal boost, which acts while the unit's skill runs — install it
 * on a unit whose skill is this one only. PRTS Touch(卫戍协议) 技能3 and its 备注:
 *   - "对生命值低于一半的友方单位治疗量提高为原来的130%": strictly below hp_ratio (PRTS 修正: 低于, not the old 不高于);
 *   - "并额外治疗一次目标或目标相邻1个友方单位，治疗量为主目标的30%" — the extra heal is an ability of its own on her S3
 *     mode (`AdditionalHeal`, 공식 클라에서 확인: charpack char_613_acmedc, buff templates acmedc_s_3[heal_trigger] /
 *     acmedc_s_3[heal], `Nodes.TriggerAbilityUseSelectorMergeBB`, `AbilityStandard.CastToTarget` / `UpdateTargets`,
 *     `Nodes.AdvancedApplyHeal`; docs/rules/sim.md 「Touch 「간절함의 복음」의 추가 치료」):
 *       1. every heal of S3 that lands (each of the 2 targets, not once per action) asks for it, while the skill runs
 *          and the ability is not casting (it casts for a frame: a second heal landing on the same tick gets none);
 *       2. the asked-for unit = the lowest HP ratio in the x-5 cross of the healed one (itself and its 4 orthogonal
 *          neighbours; 备注 "优先选择生命比例更低的单位治疗（可治疗生命值已满单位）"), Touch herself never (`_excludeOwner`),
 *          a 孤立 unit too (`_ignoreAllyTargetFree`), no 禁疗 one [ASSUMED: on equal ratios the healed unit, then the
 *          battle's ally order — the client sorts the candidates, engine internals];
 *       3. the ability then selects from HER tile with the same selector (`_selectTargetSource` FROM_OWNER) — the
 *          attack@max_target lowest-ratio units of the cross around her — and the asked-for unit replaces the last of
 *          them when it is not among them (`_alwaysIncludeTarget`): with allies next to her, one of them is healed
 *          too;
 *       4. a frame later each of them is healed ATK × addition_heal_scale, her ATK of that moment (the buff's
 *          blackboard has no heal_scale: only the attack@ keys reach the attack blackboard) [ASSUMED: one frame — the
 *          cast waits its 0 s attack time, at least a frame; the exact frame count is the coroutine scheduler's].
 *   - 备注 "额外治疗可触发技能后半段的治疗量提高效果": the extra heal is a heal of its own, so its recipient gets the ×heal_scale
 *     when it is below hp_ratio (and the stand-in's PHY-X ×1.15), and its target gets 攫升's SP.
 * @param {Rec} bb @param {Rec} skill
 * @returns {{ skill: TokenSkill, install: (battle: Battle, unit: Unit) => void }}
 */
export function touchGospel(bb, skill) {
  const hpRatio = num(bb.hp_ratio, 0), boost = num(bb.heal_scale, 1), extra = num(bb['attack@addition_heal_scale'], 0);
  const targeting = {};
  if (num(bb['attack@max_target'], 0) > 1) targeting.maxTargets = Math.floor(num(bb['attack@max_target'], 1));
  if (skill.rangeGrid && skill.rangeGrid.length) targeting.rangeGrid = skill.rangeGrid;
  return {
    skill: {
      kind: skill.duration > 0 ? 'duration' : 'instant', heal: true,
      mods: num(bb.atk, 0) ? { atkPct: num(bb.atk, 0) } : undefined,
      targeting,
      onHit({ battle, unit, target }) {
        // onHit runs once per healed target. The ability lives on the S3 mode (gone with the skill) and casts once at a time.
        if (!(extra > 0) || !target || !unit.skill?.active) return;
        if (battle.time < Number(unit.mem.touchExtraUntil ?? -1) - 1e-9) return;
        /** The selector around `c`: the x-5 cross, never Touch, the lowest HP ratio first (`c` first on equal ratios). @param {Unit} c */
        const cross = (c) => battle.alliesInRadius(c.x, c.y, 1.5)
          .filter((a) => a !== unit && Math.abs(a.tileR - c.tileR) + Math.abs(a.tileC - c.tileC) <= 1
            && battle.allySelectable(a, unit, { ignoreAllyTargetFree: true }) && !a.s.flags.noHeal && !a.profile?.noHeal)
          .sort((a, b) => (Math.abs(a.hpRatio - b.hpRatio) > 1e-9 ? a.hpRatio - b.hpRatio : (b === c ? 1 : 0) - (a === c ? 1 : 0)));
        const asked = cross(target)[0];
        if (!asked) return;
        const cast = cross(unit).slice(0, targeting.maxTargets ?? 1);
        if (!cast.includes(asked)) { cast.pop(); cast.push(asked); }
        unit.mem.touchExtraUntil = battle.time + TICK;
        battle.after(TICK, () => {
          if (!unit.alive || !unit.deployed || !unit.skill?.active) return;
          for (const a of cast) if (a.alive && a.deployed) battle.heal(unit, a, unit.s.atk * unit.s.atkScaleMul * extra);
        }, { owner: unit });
      },
    },
    install(battle, unit) {
      battle.on('heal', (ctx) => {
        if (ctx.source !== unit || ctx.opts?.regen || !unit.skill?.active) return;
        if (boost !== 1 && hpRatio > 0 && ctx.target.hpRatio < hpRatio - 1e-9) ctx.amount *= boost;
      }, { owner: unit });
    },
  };
}

/**
 * Touch (外勤医疗 map character): 恳切福音 (touchGospel) + 攫升 / 超脱 (mapCharTalents). The trigger is the data's, as
 * the Touch 补位 stand-in's: DEFAULT on the skill's 5-2 rangeId — an ENEMY in that box (docs/rules/sim.md 「스킬 범위
 * 발동」). The client's automatic operations drive every character of the field, map characters included
 * (`_TryTriggerAvailableSkills` walks `unitManager.characters`), and one with no card takes its type from
 * `_GetAutoChessSkillTriggerType`: act2autochess `skillTriggerDataList` has no entry for her (医疗 / 医师, char_613_acmedc),
 * so DEFAULT. (Until then the kit rule ACTIVE_RANGE — an injured ally in the 5-2, GitHub #260 / PR #278.)
 * @param {Rec} bb @param {Rec} raw @param {Def | null} def @returns {TokenKit}
 */
function touchKit(bb, raw, def) {
  const sk = def?.skill;
  if (!sk) return { skill: null, talents: mapCharTalents(def) };
  const g = touchGospel(bb, sk);
  return { talents: mapCharTalents(def), skill: g.skill, install: g.install };
}

/**
 * Spawn a band map character (char_605_cmedic 预备干员-医疗 / char_613_acmedc Touch) at its stage position on the
 * player's half (data/stages.json `mapChars`; `_multi_only` positions only with a partner). `preBattle` preserves the
 * aggro order of a character already visible in preparation; ad-hoc mid-battle spawns keep ordinary summon order.
 * Returns the unit or null.
 * @param {Battle} battle @param {string} playerId @param {string} tokenId @param {{ alias?: string | null, preBattle?: boolean }} [opts]
 */
export function spawnMapChar(battle, playerId, tokenId, { alias = null, preBattle = false } = {}) {
  const list = battle.stage?.raw?.mapChars ?? battle.stage?.mapChars ?? [];
  const ps = battle.getPlayer(playerId);
  const multi = battle.players.length > 1;
  const cands = list.filter((/** @type {Rec} */ m) => m && m.key === tokenId && Array.isArray(m.pos) && (alias == null || m.alias === alias)
    && (multi || !/multi_only/.test(String(m.alias))) && battle.grid.inRect(m.pos[0], m.pos[1]));
  // the player's own board columns on this field (board cols 2–10 mapped: unite R = 10–18, boss R mirrored 18–10)
  let span = null;
  if (ps && typeof battle.mapTile === 'function') {
    const a = battle.mapTile(ps, 9, 2)[1], b = battle.mapTile(ps, 9, 10)[1];
    span = [Math.min(a, b), Math.max(a, b)];
  }
  /** @param {Rec} m */
  const halfOk = (m) => !ps || battle.players.length < 2 || (span ? m.pos[1] >= span[0] && m.pos[1] <= span[1] : (ps.half === 'R' ? m.pos[1] >= 11 : m.pos[1] <= 10));
  cands.sort((/** @type {Rec} */ a, /** @type {Rec} */ b) => (halfOk(b) ? 1 : 0) - (halfOk(a) ? 1 : 0) || (/multi_only/.test(String(a.alias)) ? 1 : 0) - (/multi_only/.test(String(b.alias)) ? 1 : 0));
  for (const m of cands) {
    if (!tileFree(battle, m.pos[0], m.pos[1])) continue;
    // stage positions are field tiles: their direction is taken as it is (default RIGHT)
    const u = battle.spawnToken(playerId, tokenId, m.pos[0], m.pos[1], { dir: normDir(m.dir), preBattleAggro: preBattle });
    if (u) return u;
  }
  return null;
}

// ---------------------------------------------------------------------------------------------------------------
// registry

/** @type {Record<string, TokenKitFn>} */
const RAW_KITS = {
  [TOKEN_IDS.healDrone]: healDrone,
  [TOKEN_IDS.curseDoll]: curseDoll,
  [TOKEN_IDS.obelisk]: obelisk,
  [TOKEN_IDS.rosmonGear]: rosmonGear,
  [TOKEN_IDS.duskDragon]: duskDragon,
  [TOKEN_IDS.seaborn]: seaborn,
  [TOKEN_IDS.radiantSword]: radiantSword,
  [TOKEN_IDS.paperDoll]: paperDoll,
  [TOKEN_IDS.wolfPack]: wolfPack,
  [TOKEN_IDS.manifold]: manifold,
  [TOKEN_IDS.champagne]: champagne,
  [TOKEN_IDS.ulpiaMarker]: ulpiaMarker,
  [TOKEN_IDS.goldenOath]: goldenOath,
  [TOKEN_IDS.catShield]: catShield,
  [TOKEN_IDS.deliveryTarget]: inert({ hideFromEnemies: true, invincible: true }),   // token_angel2_inv: 无敌
  [TOKEN_IDS.eagle1]: inert({ hideFromEnemies: true }),
  [TOKEN_IDS.eagle2]: inert({ hideFromEnemies: true }),
  [TOKEN_IDS.eagle3]: inert({ hideFromEnemies: true }),
  [TOKEN_IDS.iceTarget]: inert(),
  [TOKEN_IDS.yanyou]: yanyouKit,
  [TOKEN_IDS.reserveMedic]: reserveMedicKit,
  [TOKEN_IDS.touch]: touchKit,
};
/** tokenId → kit fn; kits built here carry `fromTokens: true` (an owner's kit then leaves the appear burst / damage type to them). */
export const kits = Object.freeze(Object.fromEntries(Object.entries(RAW_KITS).map(([id, f]) => [id, (/** @type {Rec | null} */ bb, /** @type {Rec | null} */ raw, /** @type {Def | null} */ def) => {
  /** @type {Rec | null} */
  const k = f(bb ?? {}, raw ?? {}, def ?? null);
  if (k && typeof k === 'object') k.fromTokens = true;
  return k;
}])));
export default kits;

// ---------------------------------------------------------------------------------------------------------------
// battle install: kill credit, last-deployed operator, tactician pairing, generic-kit fallbacks

/**
 * Skill summons spawned at skill start while the summoner's SELECTED skill runs the generic spec — a generic kit, or a
 * hand-authored kit without a spec for a non-default selected skill (content/index.js selectSkillSpec, `skillSource:
 * 'generic'`) — and the data says that skill makes the token (owner-loadout `sources` has 'skill'). Placement per
 * token; 迷迭香 S3 “如你所愿”: "立即在攻击范围内的近战位部署两个战术装备" (the token's deployLimit — 2, 20 with
 * module uniequip_003_rosmon — only caps how many stand: SPAWN_CHECKS_LIMIT; SKILL_SUMMON_PER_CAST). 医疗探机 / 诅咒娃娃 are hand pieces
 * (data `placeable`): their entries only mark them as skill summons — releaseSkillSummon deploys the player's piece on
 * its own tile, and their 'ally' / 'enemy' placement would apply only to data without such a piece.
 * @type {Readonly<Record<string, string>>}
 */
const SKILL_SUMMONS = Object.freeze({
  [TOKEN_IDS.healDrone]: 'ally',
  [TOKEN_IDS.curseDoll]: 'enemy',
  [TOKEN_IDS.obelisk]: 'melee',
  [TOKEN_IDS.paperDoll]: 'adjacent',
  [TOKEN_IDS.goldenOath]: 'adjacent',
  [TOKEN_IDS.radiantSword]: 'plus',
  [TOKEN_IDS.rosmonGear]: 'melee',
});
/**
 * Pieces per cast of the skill summons placed several at a time (skill description; default 1). 黄金盟誓: "立即在天赋
 * 一生效范围内可部署地面召唤" — every free tile of the 8 around 维娜 (EN client "Summons Golden Vows on deployable tiles
 * within Talent 1's range"; player report B3 after 0.1.0).
 * @type {Readonly<Record<string, number>>}
 */
const SKILL_SUMMON_PER_CAST = Object.freeze({ [TOKEN_IDS.rosmonGear]: 2, [TOKEN_IDS.goldenOath]: 8 });
/** Tactician talent tokens that replace the engine's generic 援军. @type {ReadonlySet<string>} */
const TACTICIAN_TOKENS = new Set([TOKEN_IDS.wolfPack, TOKEN_IDS.manifold]);

/** @param {Unit} u @returns {string[]} */
const tokenIdsOf = (u) => (u.def?.tokens || []).map((/** @type {string | { tokenId?: string } | null} */ t) => (typeof t === 'string' ? t : t?.tokenId)).filter(Boolean);
/**
 * How `owner` (its chess and selected skill / module, DESIGN §16) produces `tokenId`: the owner-loadout def's
 * `sources` (getToken(id, owner.defId, owner.def.loadout)); [] when the token has no variant of the owner's own.
 * @param {Battle} battle @param {string} tokenId @param {Unit} owner
 */
function tokenSources(battle, tokenId, owner) {
  const own = ownVariant(battle.data.rawToken?.(tokenId), owner);
  if (!own) return [];
  const d = battle.data.getToken?.(tokenId, owner.defId, owner.def?.loadout ?? null);
  return Array.isArray(d?.sources) ? d.sources : (own.sources ?? []);
}

/**
 * Tactical point (战术点) of a tactician when the player placed no 援军 piece: `Battle.findTacticalPoint` — a free
 * walkable tile of its initial range, on an enemy ground path first (where a player would put the blocker), then
 * nearest to the tactician. Shared by every tactician kit (伺夜, kits/ops/op-vigil.js; the tokens' own
 * fallback).
 * @param {Battle} battle @param {Unit} owner
 */
export function tacticalPoint(battle, owner) {
  return battle.findTacticalPoint(owner);
}

/** Make sure a tactician's 援军 is its real talent token (board piece, or a fresh summon on a tactical point). @param {Battle} battle @param {Unit} owner @param {string} tokenId */
function ensureReinforcement(battle, owner, tokenId) {
  // (split 流形 clones — this file's `isClone`, the 缪尔赛思 kit's `mlyssClone` — are never the 援军)
  const mine = battle.allyUnits.filter((t) => t.kind === 'token' && t.defId === tokenId && t.ownerUnit === owner && !t.mem.isClone && !t.mem.mlyssClone);
  const live = mine.find((t) => t.alive);
  if (live) { owner.trait.reinforcement = live; return live; }
  // a 狼群 in its 战术点形态 is still the 援军 on the field: it comes back by its own timer (a 【移动】 of the owner fires
  // `deploy` without ending the form); so is a fallen 流形 of the 缪尔赛思 kit (`mlyssDown`: its Recharge mode)
  const tac = mine.find((t) => wolfTacticalPoint(t) || (t.mem.mlyssDown && !t.alive && !t.removed));
  if (tac) { owner.trait.reinforcement = tac; return tac; }
  const waiting = mine.find((t) => !t.alive && !t.removed);
  if (waiting && battle.redeploy(waiting, { free: true })) { owner.trait.reinforcement = waiting; return waiting; }
  // the tactical point the player chose (the board piece's tile, else the last one's) when still usable, else the
  // shared tactical point
  const inRange = new Set(owner.baseRangeKeys || owner.rangeKeys || []);
  const prev = mine.slice().sort((a, b) => Number(b.uid != null) - Number(a.uid != null) || b.deploySeq - a.deploySeq)
    .map((t) => [t.homeR, t.homeC]).find(([r, c]) => Number.isInteger(r) && Number.isInteger(c) && inRange.has(r * COLS + c)
      && tileFree(battle, r, c, owner) && battle.grid.canStand(r, c, { ranged: true }));
  const best = prev ?? tacticalPoint(battle, owner);
  if (!best) return null;
  const t = battle.spawnToken(owner, tokenId, best[0], best[1]);
  if (t) owner.trait.reinforcement = t;
  return t;
}

/**
 * The summons that leave with their operator, whatever ends it (a knock-out, a retreat, a 联防 `forcedExit`): data
 * `leavesWithOwner`, the operator's own buffs on ON_OWNER_FINISH — `die_to_kill_token` → KillTokens, a death ('dead'), or
 * WithdrawTokens without the dead state ('silent'). The one place this happens: a kit only undoes what it keeps about them
 * (a stock, a 战术点形态) in its own `death` hook, which runs first (priority above OWNER_EXIT). A summon without the value
 * stays until its own end (医疗探机, 幻影 …). One born after its operator left (a bomb placed in the same tick) leaves at once;
 * the battle-start deployment is none of that — a tactician's 援军 stands there before its operator.
 * docs/rules/sim.md 「주인과 함께 떠나는 소환물」.
 * @param {Battle} battle
 */
function installOwnerExit(battle) {
  /** @param {Unit} t */
  const leave = (t) => battle.retreat(t, { reason: 'expired', permanent: true, dying: t.def.leavesWithOwner === 'dead' });
  battle.on('death', (ctx) => {
    if (ctx.unit.kind !== 'op') return;
    for (const t of battle.allyUnits.slice()) if (t.alive && t.ownerUnit === ctx.unit && t.def.leavesWithOwner) leave(t);
  }, { priority: OWNER_EXIT });
  battle.on('deploy', (ctx) => {
    const t = ctx.unit;
    if (!ctx.initial && t.alive && t.ownerUnit && !t.ownerUnit.alive && t.def.leavesWithOwner) leave(t);
  }, { priority: OWNER_EXIT });
}
const OWNER_EXIT = -5;

/** @param {Battle} battle */
export function install(battle) {
  const st = stateOf(battle);

  installOwnerExit(battle);

  // the placed pieces of skill summons wait on their tiles for the skill (user playtest #6, see the header)
  dockSkillSummons(battle);

  // last deployed operator per player (“耀阳”: 上一名部署干员势力为【卡西米尔】) — tokens are not operators
  battle.on('deploy', (ctx) => {
    const u = ctx.unit;
    if (u && u.kind === 'op' && u.side === 'ally') st.lastOp.set(u.ownerId, u);
  }, { priority: -100 });

  // summon kills (夕 化境, …): owner kits listen to `summonKill`
  battle.on('kill', (ctx) => {
    const k = ctx.killer;
    if (k && k.kind === 'token' && k.ownerUnit && ctx.victim && ctx.victim.side === 'enemy') battle.emit('summonKill', { token: k, owner: k.ownerUnit, victim: ctx.victim });
  }, { priority: -100 });

  for (const owner of battle.allyUnits) {
    if (owner.kind !== 'op') continue;
    const toks = tokenIdsOf(owner);
    if (!toks.length) continue;

    // tactician 援军 = its talent token: board piece first; replaces the engine's generic 援军 when that one is in use
    const tac = toks.find((t) => TACTICIAN_TOKENS.has(t));
    if (tac && owner.profile?.sub === 'tactician') {
      const engineDefault = !!(owner.profile.install && owner.profile.install.name === 'installTactician');
      battle.on('deploy', (ctx) => {
        if (ctx.unit !== owner) return;
        if (engineDefault) { ensureReinforcement(battle, owner, tac); return; }
        // a hand-authored kit summons its own 援军 unless one stands: bring the player's board piece in first
        const piece = battle.allyUnits.find((t) => t.kind === 'token' && t.defId === tac && t.ownerUnit === owner && t.uid != null && !t.mem.isClone);
        if (piece && ctx.initial && !piece.alive && !piece.removed && piece.deploySeq === 0) battle.redeploy(piece, { free: true });
        if (piece && piece.alive) owner.trait.reinforcement = piece;
      }, { owner, priority: 50 });
    }

    // generic-kit fallbacks (a hand-authored kit for the summoner replaces them); skill summons also run when only the
    // selected skill falls back to the generic spec (a non-default skill the kit has no `skills` entry for)
    const kitGeneric = !!owner.kit?.generic;
    if (kitGeneric || owner.kit?.skillSource === 'generic') {
      const skillSummons = toks.filter((t) => SKILL_SUMMONS[t] && tokenSources(battle, t, owner).includes('skill'));
      if (skillSummons.length) {
        battle.on('skillStart', (ctx) => {
          if (ctx.unit !== owner) return;
          for (const t of skillSummons) {
            // a hand piece (医疗探机 / 诅咒娃娃) deploys where the player placed it — nowhere when not placed
            if (battle.data.rawToken?.(t)?.placeable === true) { releaseSkillSummon(battle, owner, t); continue; }
            for (let i = 0; i < (SKILL_SUMMON_PER_CAST[t] ?? 1); i++) if (!summonToken(battle, owner, t, SKILL_SUMMONS[t])) break;
          }
        }, { owner });
      }
    }
    if (!kitGeneric) continue;
    if (toks.includes(TOKEN_IDS.duskDragon)) {
      const life = num(owner.def?.talents?.find((/** @type {Rec} */ t) => t.tokenKey === TOKEN_IDS.duskDragon)?.bb?.['attack@tokenduration'], 0);
      battle.on('deploy', (ctx) => { if (ctx.unit === owner) owner.mem.duskPending = true; }, { owner });
      battle.on('attack', (ctx) => {
        if (ctx.attacker !== owner || !owner.mem.duskPending) return;
        const t = (ctx.targets || []).find((x) => x && x.side === 'enemy');
        if (!t) return;
        owner.mem.duskPending = false;
        const tile = findSummonTile(battle, owner, 'near', { melee: true, at: { x: t.x, y: t.y } });
        if (!tile) return;
        const d = battle.spawnToken(owner, TOKEN_IDS.duskDragon, tile[0], tile[1], life > 0 ? { duration: life } : {});
        if (d) battle.fx('duskDragon', { x: d.x, y: d.y, id: d.id });
      }, { owner });
    }
  }
}

/** @param {MetaRegistry} registry */
export function registerMeta(registry) {} // no prep-side effects: token pieces are handled by the match
