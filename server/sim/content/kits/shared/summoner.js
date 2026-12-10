// server/sim/content/kits/shared/summoner.js — the 召唤师 (summoner) branch in 卫戍: the summon deck the 自选 kits of 麦哲伦
// (ops/op-mgllan.js), 令 (ops/op-ling.js) and 电弧 (ops/op-radian.js) share — the holding (持有), the return of a placed piece
// that left the field, recalls (回收), the summons vanishing with their owner. Kit contract and rules: ../README.md.
// Ported from upstream before those kits, without upstream's summonTriggerArea (a skill also casting when an enemy is in a
// summon's area): the official auto-trigger has no row for the three (act2autochess skillTriggerDataList), so their
// skills keep DEFAULT, the owner's own skill range box or attack state (docs/rules/sim.md 「스킬 범위 발동」).
//
// Sources: the client's battle data (charpack char_248_mgllan / char_2023_ling / char_4195_radian: Talents/1
// charge_token[born] — RechargeToken `cnt` at every deployment of the owner; CommonAbilities die_to_kill_token — KillTokens
// when the owner leaves; the SUM-Y equips mgllan_equip_2_* / ling_equip_1_* (the module's TRAIT part): trigger_charge_token —
// RechargeToken the trait's `cnt` as the trait ability attaches: once on the undeployed card (`_attachPassiveBuffsOnDummy`) and
// at every deployment, after charge_token[born] (the client's Character.OnBorn runs the born buffs — Entity.OnBorn →
// BuffContainer.OnOwnerBorn — before it attaches `m_traitAbility`); the token decks: deckStack / deployLimit of
// the token records, which carry the tokens' hidden talent max_deck_stack_cnt / max_deploy_count — tools/build-data.mjs
// tokenTalentDeckBonus); PRTS 分支特性信息 召唤师
// ("干员离场后，附属的召唤物随之消失"); PRTS 卫戍协议/帮助 §作战阶段 (placed summons: "所有手动部署的召唤物，无视所属干员的持有
// 状态，不消耗持有数量，作战开始时立即部署一次", "若战场区初始部署有召唤物，若召唤物在战斗期间退场，将在满足条件后立即原地再部署1个").
//
// The deck (`summonDeck`):
// - holding: `start` on the undeployed card (SUM-Y's +3), then +`charge` and +`trait` (SUM-Y's again) at each deployment of the owner, at most `cap`
//   (the token deck: 5, +3 with SUM-Y); a skill's "获得1个召唤物" and a recall add 1 (deck.gain / deck.recall);
// - the battle start deploys every placed piece for free without touching the holding (the engine's initial deployment);
// - a piece that leaves the field — knocked out, recalled, absorbed, withdrawn with its owner — comes back on its own tile
//   once "满足条件": its owner on the field [ASSUMED: as in the base game, a summon is deployed only while its owner
//   stands], its redeploy time (the token's respawnTime) passed since it left, one held (used up), fewer than
//   `maxDeployed` of the owner's pieces standing ("最多同时部署3个") and its DP cost paid [ASSUMED: "满足条件" = what a manual
//   deployment needs; the pieces of 夜莺 / 鸿雪 / 凯尔希 pay too];
// - the owner leaving (knocked out or withdrawn) takes its standing pieces off the field with it (KillTokens — withdrawn
//   here, no knock-down: 'retreat' [ASSUMED]); they wait for its next deployment like any piece that left.
// `onLeave(piece, kind, ctx)` tells the kit why a piece left: 'killed', 'recall', 'absorb' (令's 弦惊 merge), 'owner' (with
// its owner), else the engine's removal reason.

import { num, up } from './tier1.js';
import { atPotential } from '../../../../../shared/potential.js';
/** @import { Battle } from '../../../Battle.js' */
/** @import { Unit } from '../../../units.js' */
/** @import { Bb } from './tier1.js' */
/** @import { DeathEv, DeployEv } from '../../support/index.js' */
/** @import { Scheduled } from '../../../battle/hooks.js' */
/** @import { BuffRec } from '../../bonds/shared.js' */

/** Seconds between two tries of a piece waiting to come back (its owner off the field, timer, holding, DP, tile). */
export const DECK_RETRY = 0.25;

/**
 * Keep buff `key` with `mods` on `u` while `want` (replaced when the mods change, removed when not wanted) — the owner's
 * timed skills acting on its summons, held every tick so a summon deployed during the skill takes them too.
 * @param {Battle} battle @param {Unit} u @param {string} key @param {unknown} want @param {Bb} mods @param {Bb | null} [extra]
 */
export function holdBuff(battle, u, key, want, mods, extra = null) {
  const has = /** @type {BuffRec | null} */ (u.findBuff(key));
  if (!want) { if (has) battle.removeBuff(u, key); return; }
  const cur = has?.mods ?? {};
  if (has && Object.keys(mods).length === Object.keys(cur).length && Object.keys(mods).every((k) => cur[k] === mods[k])) return;
  battle.addBuff(u, { key, mods, tags: ['skill'], ...extra });
}

/**
 * A field of a summon's token record at its owner's form, module and potential (data/backups.json `tokens[id].variants[<charId>@
 * <status>]`, `byModule[uniEquipId]`; shared/potential.js atPotential): the stats the normalised def drops (`deployLimit`,
 * `deckStack`).
 * @param {Battle} battle
 * @param {Unit} owner the summoner unit
 * @param {string} tokenId
 * @param {string} key a `stats` field
 */
export function tokenStat(battle, owner, tokenId, key) {
  const raw = battle.data?.rawToken?.(tokenId) ?? null;
  const v = atPotential(raw?.variants?.[owner?.def?.tokenOwner] ?? null, owner?.def?.loadout?.potential);
  const mod = owner?.def?.loadout?.diy?.uniEquipId ?? owner?.def?.loadout?.moduleId ?? null;
  const st = (mod && v?.byModule?.[mod]?.stats) || v?.stats || raw?.stats || null;
  return st && Number.isFinite(st[key]) ? st[key] : (Number.isFinite(raw?.[key]) ? raw[key] : null);
}

/**
 * Install the summon deck of `owner` (see the header) and hand its placed pieces their kit.
 * @param {Battle} battle
 * @param {Unit} owner the summoner unit
 * @param {{ tokenIds: Iterable<string>, charge: number, start?: number, trait?: number, cap: number, maxDeployed?: number,
 *   kit?: ((piece: Unit) => object) | null, onLeave?: ((piece: Unit, kind: string, ctx: DeathEv) => void) | null }} opts
 * The deck: { held, cap, charge, maxDeployed, pieces(), standing(), gain(n), recall(t), withdraw(t, kind) }
 */
export function summonDeck(battle, owner, { tokenIds, charge, start = 0, trait = 0, cap, maxDeployed = Infinity, kit = null, onLeave = null }) {
  const ids = new Set(tokenIds);
  const c = Math.max(0, Math.floor(num(cap, 0)));
  const deck = {
    held: Math.min(c, Math.max(0, Math.floor(num(start, 0)))),
    cap: c,
    charge: Math.max(0, Math.floor(num(charge, 0))),
    maxDeployed: num(maxDeployed, Infinity) > 0 ? num(maxDeployed, Infinity) : Infinity,
    /** Every placed piece of the owner (on the field or waiting). */
    /** @returns {Unit[]} */
    pieces: () => battle.allyUnits.filter((/** @type {Unit} */ t) => t.kind === 'token' && t.ownerUnit === owner && ids.has(t.defId)),
    /** The pieces on the field. */
    standing: () => deck.pieces().filter(up),
    /** "获得N个召唤物": +n held, at most the cap. */
    gain(n = 1) { deck.held = Math.min(deck.cap, deck.held + Math.max(0, Math.floor(num(n, 0)))); },
    /** Take a standing piece off the field for `kind` (it comes back like any piece that left). */
    /** @param {Unit} t @param {string} kind */
    withdraw(t, kind) {
      if (!up(t)) return false;
      t.mem.deckLeave = kind;
      battle.retreat(t, { reason: 'retreat', dying: true });
      return true;
    },
    /** 回收: the piece goes back to the holding (+1) and leaves the field (its redeploy timer runs: `_switchToDeadState`). */
    /** @param {Unit} t */
    recall(t) {
      if (!up(t)) return false;
      deck.gain(1);
      battle.fx('disappear', { x: t.x, y: t.y, id: t.id });
      return deck.withdraw(t, 'recall');
    },
  };
  owner.mem.summonDeck = deck;

  /** The piece comes back on its tile once the conditions are met (see the header); one waiting loop per leave. */
  const waitAndReturn = (/** @type {Unit} */ t) => {
    const seq = (t.mem.deckSeq = (t.mem.deckSeq ?? 0) + 1);
    battle.every(DECK_RETRY, (/** @type {Battle} */ b, /** @type {Scheduled} */ sched) => {
      if (t.mem.deckSeq !== seq || t.alive || t.removed || b.finished) { sched.cancel(); return; }
      if (!up(owner) || b.time + 1e-9 < t.mem.deckReadyAt || deck.held < 1) return;
      if (deck.standing().length >= deck.maxDeployed) return;
      if (b.redeploy(t, { free: false })) {
        deck.held = Math.max(0, deck.held - 1);
        sched.cancel();
      }
    }, { owner: t });
  };

  for (const t of deck.pieces()) {
    if (t.alive || t.deployed) continue;
    if (kit) {
      if (t.kit) battle.offOwner(t);   // a piece set up before its owner: drop its generic kit's hooks
      battle._setupUnit(t, kit(t));
    }
    // a piece that left stays its tile's piece (`removed` false: Battle.redeploy accepts it, its hooks are kept)
    battle.on('death', (/** @type {DeathEv} */ ctx) => {
      if (ctx.unit !== t || battle.finished) return;
      const kind = t.mem.deckLeave ?? (ctx.reason === 'killed' ? 'killed' : ctx.reason);
      t.mem.deckLeave = null;
      t.removed = false;
      t.mem.deckReadyAt = battle.time + Math.max(0, num(t.base.respawnTime));
      if (onLeave) battle._safe(() => onLeave(t, kind, ctx), 'summonDeck.onLeave', t);
      waitAndReturn(t);
    }, { owner: t, priority: -10 });
  }

  // charge_token[born]: +charge at every deployment of the owner (the battle start's included); then the trait ability's
  // trigger_charge_token (SUM-Y) +trait
  const traitCnt = Math.max(0, Math.floor(num(trait, 0)));
  battle.on('deploy', (/** @type {DeployEv} */ ctx) => { if (ctx.unit === owner) { deck.gain(deck.charge); if (traitCnt) deck.gain(traitCnt); } }, { owner, priority: 100 });
  // die_to_kill_token: "干员离场后，附属的召唤物随之消失"
  battle.on('death', (/** @type {DeathEv} */ ctx) => {
    if (ctx.unit !== owner) return;
    for (const t of deck.standing()) deck.withdraw(t, 'owner');
  }, { owner, priority: 50 });
  return deck;
}
