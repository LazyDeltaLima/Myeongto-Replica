// server/sim/battle/deploy.js — Battle methods: deployment, death and redeploy: _deploy (home, landing or rest tile; 联防
// carry), kill / retreat and the removal bookkeeping (_remove, hooks of removed units released at step end), redeploy /
// the automatic deployment pass (one piece a pass, in the board pieces' order), leaks.
// Installed on Battle.prototype by server/sim/Battle.js (a method container: never instantiated; `this` is the battle).

/** @import { Battle } from '../Battle.js' */
/** @import { Unit } from '../units.js' */
/** @import { SkillRuntime } from '../skills.js' */
/**
 * A queued spawn surrender() charges as a leak (lifecycle.js): the fields _recordLeak reads of an enemy.
 * @typedef {{ ownerId: string | null, defId: string, mods: object | null, lpr: number,
 *   sourcePlayerId: string | null, tag: string | null, counted: boolean, inTotal: boolean, isBoss: boolean,
 *   x?: undefined, y?: undefined, uniteRuntime?: undefined }} LeakSource
 * A leak of a player's result (`perPlayer[pid].leaked`; `spawned` false: a queued enemy surrender() charged).
 * @typedef {{ enemyKey: string, mods: object | null, lpr: number, sourcePlayerId: string | null,
 *   tag: string | null, counted: boolean, boss?: boolean, spawned: boolean, uniteRuntime?: boolean }} LeakEntry
 */
import { COLS, FORCED_EXIT } from '../constants.js';
import { unitInfo } from '../snapshot.js';
import { soundsOf } from '../damage.js';
import { fin } from './util.js';
import { roundHalfEven } from '../detmath.js';
import { tickLinkCast } from '../linkcast.js';
import { cutEndSound } from '../ai.js';
import { seasonFeature } from '../../../shared/seasons.js';

/** `AutoChessMapAreaManager.mapLRBoundaryCol` (`player_map_lr_boundary_col`, 10 on every act2autochess map): chessInstCompare. */
const LR_BOUNDARY_COL = 10;

/** A unit's `delayToRecycle` without a specific 「Die」 clip: the `Character` / `Enemy` constructors' 1 s. */
const RECYCLE_DELAY = 1;

/**
 * Whether an operator's exit raises the cost of its next deployment (the client's `Deck.Card.OnRecycle`): every one but
 * the 突袭 jump, which the client ends with MOVE_LIKE_RESPAWN_SELF (its card is not recycled; a 【移动】 is no exit here at
 * all), and the 联防 forced exit in a season whose 联防 starts from the operator's own cost (shared/seasons.js uniteResetsCost).
 * @param {string} reason @param {string} season
 */
const raisesCost = (reason, season) => reason !== 'raid' && !(reason === FORCED_EXIT && seasonFeature(season, 'uniteResetsCost'));

/**
 * How long (s) after `u` ended it stays in the battle's unit lists (`_allUnits`, `_chars`): the official game mode's
 * `DestroyEntity` (docs/rules/diy.md 「선발 추가 나란투야·골든글로우·네크라스·이프리트」 네크라스). An operator piece of the
 * 卫戍协议 board (`uid`) is recycled at once — a dead-like dummy takes its tile, which is never born and so in no list; a
 * token piece is not one (`DestroyEntityToDummy` looks the card up in `runtimeCard2ChessDict`, the operators' cards) and
 * goes as any other summon —, a device at once (`Entity.delayToRecycle` 0),
 * a leak (REACH_EXIT) after 1 s, an end that is no death (a withdrawal: no knock-out, not `dying`) at once; a death after
 * the unit's `delayToRecycle`: its 「Die」 clip when its prefab sets `_useSpecificDeadAnim` (data `recycle`: seconds, or
 * seconds per prefab mode — the mode its kit's `prefabMode(u)` names, else `Default`), else 1 s.
 * @param {Unit} u @param {string} reason @param {boolean} dying
 */
export function recycleDelay(u, reason, dying) {
  if (u.side === 'ally' && u.kind === 'op' && u.uid != null) return 0;
  if (u.kind === 'device') return 0;
  if (reason === 'leak') return RECYCLE_DELAY;
  if (reason !== 'killed' && !dying) return 0;
  /** @type {unknown} */
  const r = u.def?.raw?.recycle;
  if (typeof r === 'number') return Number.isFinite(r) && r >= 0 ? r : RECYCLE_DELAY;
  if (r && typeof r === 'object') {
    const byMode = /** @type {Record<string, unknown>} */ (r);
    const pm = typeof u.kit?.prefabMode === 'function' ? u.kit.prefabMode(u) : null;
    const v = byMode[typeof pm === 'string' && pm in byMode ? pm : 'Default'];
    if (typeof v === 'number' && Number.isFinite(v) && v >= 0) return v;
  }
  return RECYCLE_DELAY;
}

/** Take `u` out of `list` the client's way (`UnorderedArray.Remove`): the last one moves into its hole. @param {Unit[]} list @param {Unit} u */
function swapOut(list, u) {
  const i = list.indexOf(u);
  if (i < 0) return;
  const last = /** @type {Unit} */ (list.pop());
  if (last !== u) list[i] = last;
}

export class BattleDeploy {
  /**
   * Deploy `u` on its home tile, or on `tile` ([r, c]: a one-off landing tile — the home stays the board tile; an
   * operator that left the field comes back on its body tile, restTile). `keepSp` = { total }: the SP total the unit
   * had, added to its initial SP right after the skill reset, before the `deploy` hook fires. `born` false: no born state
   * (redeploy's option of the same name).
   * @param {Unit} u
   * @param {{ initial?: boolean, carry?: { hpPct?: number, sp?: number } | null, tile?: readonly number[] | null,
   *   keepSp?: { total: number } | null, born?: boolean }} [opts] `carry`: a 联防 carry state (Unit.carry)
   * @this {Battle}
   */
  _deploy(u, { initial = false, carry = null, tile = null, keepSp = null, born = true } = {}) {
    if ((u.alive && u.deployed) || u._removing) return false;
    const R0 = tile ? tile[0] : u.homeR, C0 = tile ? tile[1] : u.homeC;
    if (!this.grid.inRect(R0, C0)) {
      this.log(`${u} at ${R0},${C0} is outside the field rect; not deployed`);
      if (!tile) u.removed = true;
      return false;
    }
    const k = R0 * COLS + C0;
    // a flying ally (炎佑: motion FLY, set by its kit install) holds no field tile — it neither needs a free one nor keeps
    // the one it appears over from deploys / summons / redeploys (maintainer playtest 2026-10-08)
    // a walking ally built from an enemy record (`walks`: 莱塔尼亚's summons — content/bonds/walker.js) holds none either:
    // it stands and walks among the enemies as an enemy does
    const fly = u.motion === 'FLY', free = fly || !!u.walks;
    const occ = this._occ[k];
    if (!free && occ && occ !== u && occ.alive && occ.deployed) { this.log(`tile ${R0},${C0} occupied; ${u} not deployed`); return false; }
    // "倒地干员所在地块视为可部署，但所有我方单位在此处的部署行为将被阻止" (PRTS 卫戍协议/帮助 §作战阶段 单位部署)
    if (!u.walks && this.downOn(R0, C0, u)) { this.log(`a knocked-out operator lies on ${R0},${C0}; ${u} not deployed`); return false; }
    // deployed again by a `death` handler of its own removal (不屈, 复活): the old character's buffs end first, as the
    // client's old character is cleared before the new one is born (_remove)
    if (u._clearOnLeave) {
      u._clearOnLeave = false;
      this._finishAllBuffs(u, (b) => !!b.persist);
      if (u.alive || u.removed) return false;   // (a finish that deployed it, or took it off for good)
    }
    const first = u.deploySeq === 0;
    u.deployCost = u.cardCost;   // (what the card buffs until its next deployment made of it: they end here)
    u.costDelta = 0;
    u.costSwap = null;
    u.alive = true;
    u.deployed = true;
    u.removed = false;
    u.redeployTry = null;   // on the field again, however it came: its wait in the deployment pass ends (awaitRedeploy)
    u.hidden = false;
    u.countdown = null; // a life bar starts anew in the deploy hook of the summon's content (content/tokens.js startCountdown)
    u.x = C0; u.y = R0; u.tileR = R0; u.tileC = C0;
    u.blocking = [];
    u.blockSearchTick = 0;   // a new deployment searches for enemies to block on its first tick (Battle._searchBlockees)
    u.deploySeq = ++this._deploySeq;
    u.aggroSeq = u.deploySeq;
    u.deployedAt = this.time;
    u.atkCd = 0;
    u.atkCdAlt = 0;
    u.atkSearchAt = 0;
    u.atkCombat = false;
    u.atkSub = false;
    u.atkMode = undefined;   // (its attack mode is taken as it is on its first tick)
    u.atkSpell = 0;     // a new character is in no attack state (skills.js _autoDefault)
    u.swing = null;     // a new deployment swings anew (ai.js updateAlly)
    u.castLeft = 0;
    u.faceTgt = null;   // and faces its deploy direction (the view does the same on 'deploy')
    u.faced = false;
    u.idleNext = false;
    u.lastAttackAt = -Infinity;
    u.atkCast = false;  // (a new character: no attack ability of the old one ends on it)
    u.atkCastSkill = false;
    u.attackEndAt = -Infinity;
    for (const k in u.elem) /** @type {Record<string, number>} */ (u.elem)[k] = 0;
    u.ground = !fly && this.grid.isLow(R0, C0) && !this._elevated?.has(k); // a flyer is an air unit, on no ground at all
    u.markDirty();
    u.hp = u.s.maxHp;
    // 联防 carry (PRTS 卫戍协议/帮助 §联防阶段 "将对应单位的生命比例、技力修改至与上一阶段结束时相同（召唤物仅修改技力…）"):
    // an operator's HP ratio here, the SP in skill.reset and again after the `deploy` hook (below) — a summon's SP only
    const cs = initial || (first && this._startDeploying) ? (carry ?? u.carry) : null;
    if (cs && u.kind === 'op' && Number.isFinite(cs.hpPct)) u.hp = Math.max(1, u.s.maxHp * Math.max(0.01, Math.min(1, cs.hpPct)));
    if (!free) this._occ[k] = u;
    this._refreshRange(u); // also rebuilds baseRangeKeys (initial range incl. permanent rangeExtend)
    if (!u.skill) this._setupUnit(u);
    // _setupUnit gave it one
    /** @type {SkillRuntime} */ (u.skill).reset(cs);
    const sk = /** @type {SkillRuntime} */ (u.skill);
    // the born state of every deployment (constants.js BORN_TIME): no attack until it ends, nor a cast of a skill that waits
    // for it (skills.js _born); no block either
    u.bornUntil = this.time + (born && this.flags.bornTime > 0 ? u.def?.bornTime ?? this.flags.bornTime : 0);
    // the battle's unit lists, the client's `UnitManager`: every unit is appended as it is born (`Unit.OnBorn` →
    // `Register`) — `_allUnits`, and an ally `_chars` too (`characters`, the operations pass's order) — and taken out as
    // it is recycled (_unregister: recycleDelay after it ended), the last one moved into its hole (`UnorderedArray
    // .Remove`). A unit deployed again before its last life was recycled leaves the lists now and is appended anew: the
    // client's new character is appended while the old one waits out its delay, but one Unit here carries both lives. No
    // match reaches it — an operator piece is recycled at once, a token comes back seconds after its delay (≤ 1 s)
    if (this._recycleAt.has(u)) this._unregister(u);
    if (!this._chars.includes(u)) { this._chars.push(u); this._allUnits.push(u); }
    // keepSp (突袭 "保留技力"): the official jump makes a new character, born with its initial SP (`Entity.Init`:
    // min(initSp, maxSp)), and then adds RoundToInt(maxSp × the old one's SP ratio) (`AssignCurSpToBB` _isRatio →
    // `modify_sp[ratio]`, `ModifySp` adds a modifier) — so the SP total before the jump on top of the initial SP, capped
    // at the maximum; a skill that ran meanwhile had spent its SP (0 kept: the initial SP alone). Not for a skill that
    // costs no SP (spCost 0, the deploy-timed skills), which reset() just re-armed as at every deployment: the retreat
    // ended it, so its snapshot holds 0 charges, and writing that back took the charge 伊内丝 S3's deploy hook casts with
    // (community report: 伊内丝激活突袭瞬移以后3技能被吞; those with activateOnDeploy run already, skipped by `!sk.active`)
    if (keepSp && !sk.noSkill && sk.kind !== 'passive' && !sk.active && sk.spCost > 0) {
      const max = sk.maxCharges * sk.spCost;
      sk.setSpTotal(Math.min(max, sk.spTotal + roundHalfEven(Math.max(0, Math.min(max, fin(keepSp.total, 0))))));
    }
    if (first) this._ev(['spawn', unitInfo(u)]);
    const bornK = soundsOf(u.profile?.deployK, this, u, /** @type {NonNullable<Unit['profile']>} */ (u.profile));
    // (the 6th field: a `RallyPoint` summon back on its tile, `born` false — no Unit.OnBorn, so no ON_UNIT_BORN sound)
    this._ev(!born ? ['deploy', u.id, 0, null, bornK, 1] : bornK != null ? ['deploy', u.id, 0, null, bornK] : ['deploy', u.id]);
    // (`back`: `born` false — none of the client's ON_OWNER_BORN / ON_OWNER_POST_BORN, its global buffs alone start anew)
    if (this._hooks.deploy) this.emit('deploy', born ? { unit: u, initial } : { unit: u, initial, back: true });
    // 联防: "部署完成后，将对应单位的…技力修改至与上一阶段结束时相同" — the carried SP is set again once the deployment is
    // done, so a deploy-time SP gift (独行, 黄沙罗盘 …) does not come on top of it; later redeploys keep those gifts
    if (cs && Number.isFinite(cs.sp) && u.alive && u.skill) u.skill.setSpTotal(cs.sp);
    return true;
  }

  /**
   * Mark `unit` dead (hp reached 0). Fires `kill` then `death`.
   * @this {Battle}
   * @param {Unit} unit @param {Unit | null} [killer]
   */
  kill(unit, killer = null) {
    if (!unit || !unit.alive) return;
    unit.hp = 0;
    if (this._hooks.kill) this.emit('kill', { killer, victim: unit });
    this._buffCheck(killer);   // the killer's OnTargetKilled (battle/status.js _buffCheck)
    // a nested kill/retreat inside the handlers already removed it: a later handler's hp write must not stick
    if (!unit.alive) { if (!unit.bossPool) unit.hp = 0; return; }
    if (unit.hp > 0 && !unit.bossPool) { // revived by a kill handler (clamped: a handler may write any number)
      unit.hp = Math.min(unit.hp, unit.s.maxHp);
      return;
    }
    unit.hp = 0; // NaN / negative writes from handlers
    this._remove(unit, 'killed', killer);
  }

  /**
   * Withdraw an ally without a kill (it may redeploy after its respawn time): an operator lies down where it stood and
   * comes back there (isDown, GitHub #60) — unless `permanent`, or the 突袭 retreat ('raid') that redeploys it at once.
   * `dying`, which every caller states: whether the client ends the unit as a death (`Entity.IfReasonIsDeath`) — a Withdraw /
   * WithdrawTokens with `_switchToDeadState` (DEADLIKE_WITHDRAW), an InstantKill or KillTokens (HP 0) — or not
   * (SILENT_WITHDRAW): its DeadState and dead effect, its ON_UNIT_DEAD sound, its recycle delay (recycleDelay) and the buffs'
   * ON_OWNER_KILLED (Touch's 超脱: content/tokens.js, by the `death` hook) are a death's alone; a silent one is gone at once
   * (docs/rules/sim.md 「죽음인 퇴장과 조용한 퇴장」). It is no knock-out either way (`reason` is never 'killed').
   * @param {Unit} unit @param {{ reason?: string, permanent?: boolean, dying: boolean }} [opts]
   * @this {Battle}
   */
  retreat(unit, { reason = 'retreat', permanent = false, dying } = { dying: false }) {
    if (!unit || !unit.alive || unit.side !== 'ally') return;
    this._remove(unit, reason, null, permanent, !!dying);
  }

  /**
   * @param {Unit} unit @param {string} reason @param {Unit | null} [killer] @param {boolean} [permanent]
   * @param {boolean} [dying]
   * @this {Battle}
   */
  _remove(unit, reason, killer = null, permanent = false, dying = false) {
    this._cutAttackStand(unit);
    unit.alive = false;
    unit.removeReason = reason;
    unit.deployed = false;
    if (unit.linkCast) tickLinkCast(this, unit);   // (what its cast waits for stops with it)
    cutEndSound(this, unit, true);   // (`Entity.FinishMe` leaves its state, whatever the reason: AttackState.OnExit)
    unit.deathAt = this.time;
    // while the removal bookkeeping runs, a skill onEnd handler must not redeploy the unit (it would come back
    // alive but without its tile in _occ, its buffs wiped and a respawn timer pending) — redeploy from `death` instead
    unit._removing = true;
    unit.skill?.dropSpell('death');
    if (unit.skill && unit.skill.active) {
      this._safe(() => /** @type {SkillRuntime} */ (unit.skill).end('death'), 'skill.end', unit);
      unit.skill.active = false;
    }
    unit._removing = false;
    // its buffs marked finished end with it (Entity.OnFinish → BuffContainer.OnOwnerFinish's buff check); the rest end below
    if (unit._finishedBuffs) this._checkFinishedBuffs(unit);
    // out of the battle's unit lists at once, or at the first step past its delay (recycleDelay, _recycleDue)
    const rd = recycleDelay(unit, reason, dying);
    if (rd > 0) this._recycleAt.set(unit, this.time + rd);
    else this._unregister(unit);
    if (unit.side === 'ally') {
      this.releaseBlocked(unit);
      const k = unit.tileR * COLS + unit.tileC;
      if (this._occ[k] === unit) this._occ[k] = null;
      // Entity.OnFinish → BuffContainer.OnOwnerFinish → Clear: every buff but the persistent ones ends, each with its
      // finish (onRemove), after the `death` handlers (the client's ON_OWNER_KILLED / ON_OWNER_FINISH graphs read them),
      // as an enemy's — below; a `death` handler that deploys the unit again ends them first (_deploy). Marked here.
      unit._clearOnLeave = true;
      unit.markDirty();
      if (unit.kind === 'op' && !permanent) {
        // Card.OnRecycle: the next deployment costs more (Unit.cardCost). Before the `death` handlers: a free revival in one
        // (不屈, 阿戈尔, 复活: a card buff that makes the next deployment free) is an exit like any other
        if (raisesCost(reason, this.season)) unit.respawnCostCnt++;
        if (reason === 'killed') { const pp = this._pp(unit.ownerId); if (pp) pp.deaths++; }
        // the redeploy timer as it stands, so the `death` handlers find the body down (isDown); set again once its buffs
        // ended, below (opRespawnAt)
        unit.respawnAt = this.opRespawnAt(unit);
      } else {
        unit.removed = true;
      }
      if (unit.kind === 'device' && unit.obstacle) this.grid.setObstacle(unit.tileR, unit.tileC, false, unit.obstacleKind);
    } else {
      unit.removed = true;
      this._unblock(unit);
      this._enemiesDirty = true;
      if (reason === 'killed') {
        const pp = this._pp(unit.ownerId);
        if (unit.counted) {
          this.killed++;
          if (pp) pp.killed++;
        }
        // the HUD capsule's numerator (DESIGN §14): only the enemies the stage itself scheduled (`inTotal`) — a split
        // child / summon / part knocked down here is no 已解决 of the stage's own list and moves the capsule not at all
        if (unit.inTotal) {
          this.killedInTotal++;
          if (pp) pp.killedInTotal++;
        }
        if (killer) killer.stats.kills++;
        // 联防: an enemy another player let through (its leaker) — one the field scheduled (`inTotal`: a re-entered leak,
        // never a split / summon it left), so the count stays within what the leaker sent in — knocked out by this
        // unit: the settlement's 연합 방어 chart; a knock-out no unit caused credits nobody [ASSUMED]
        if (killer && killer.side === 'ally' && unit.inTotal && this.kind === 'unite' && unit.sourcePlayerId != null && unit.sourcePlayerId !== killer.ownerId) {
          const a = killer.stats.assist || (killer.stats.assist = {});
          a[unit.sourcePlayerId] = (a[unit.sourcePlayerId] || 0) + 1;
        }
        if (unit.bounty && unit.bounty.coins > 0) this.addCoins(this._bountyPayee(unit, killer), unit.bounty.coins);
      }
    }
    // the reason ('killed' | 'retreat' | 'expired' | …), and 1 for an end that is a death without a knock-out (retreat
    // `dying`): shared/protocol.js dieIsDeath
    if (reason !== 'leak') this._ev(dying && reason !== 'killed' ? ['die', unit.id, reason, 1] : ['die', unit.id, reason]);
    if (this._hooks.death) this.emit('death', { unit, reason, killer, dying: !!dying });
    // a unit's buffs end after the `death` handlers, which read them as the client's ON_OWNER_KILLED / ON_OWNER_FINISH
    // graphs do (BuffContainer.OnOwnerFinish before Clear): every one with its finish (battle/status.js _finishAllBuffs) —
    // an ally's but the persistent ones (what the next character gets again: talents, card buffs)
    if (unit.side !== 'ally' && !unit.alive) this._finishAllBuffs(unit);
    else if (unit._clearOnLeave) {
      unit._clearOnLeave = false;
      this._finishAllBuffs(unit, (b) => !!b.persist);
      unit.markDirty();
      // then the card goes back to the deck (BattleController.OnCharacterFinished → Deck.RecycleCard → Card.OnRecycle:
      // the redeploy timer from the card buffs as they stand) — a card buff an ending buff gives (耀骑士临光 S2's) or a
      // `death` handler gives counts in it
      if (unit.kind === 'op' && !unit.alive && !unit.removed && Number.isFinite(unit.respawnAt)) unit.respawnAt = this.opRespawnAt(unit);
    }
    if (unit.removed) this._toRelease.push(unit);
  }

  /**
   * The redeploy time of `u`'s card as it stands (the client's `Card.m_newRespawnTimePeriod`, an operator's and a summon's
   * alike: `TokenCard.OnRecycle` starts the same timer): its own time, `less` s off it, × the multipliers it carries
   * (`persist.redeployMul`, the `redeployMul` of its buffs — the card buffs).
   * @param {Unit} u @param {number} [less]
   * @this {Battle}
   */
  redeployTime(u, less = 0) {
    return Math.max(0, (fin(u.base.respawnTime, 0) - less) * u.persist.redeployMul * u.s.redeployMul);
  }

  /**
   * When operator `u`, leaving the field now, may be deployed again (redeployTime).
   * @param {Unit} u @param {number} [from] when it left (default now)
   * @this {Battle}
   */
  opRespawnAt(u, from) {
    return (from ?? this.time) + this.redeployTime(u);
  }

  /**
   * Drop hooks and periodic timers (`every`) owned by permanently removed units (killed/leaked enemies, expired
   * tokens, destroyed devices). Runs at the end of the step, so the unit's own death/leak handlers still fire;
   * one-shot `after` callbacks are kept (they run once and are gone). Without this, per-enemy content hooks pile up
   * and every emit walks the handlers of every enemy that ever spawned.
   * @this {Battle}
   */
  _releaseRemoved() {
    const set = new Set();
    for (const u of this._toRelease) if (u.removed && !u.alive) set.add(u);
    this._toRelease = [];
    if (!set.size) return;
    for (const name of Object.keys(this._hooks)) {
      const list = this._hooks[name];
      let w = 0;
      for (let i = 0; i < list.length; i++) {
        const h = list[i];
        if (h.owner != null && set.has(h.owner)) h.removed = true;
        else list[w++] = h;
      }
      list.length = w;
      if (!w) delete this._hooks[name];
    }
    for (const sc of this._sched) if (sc.interval > 0 && sc.owner != null && set.has(sc.owner)) sc.cancelled = true;
  }

  /**
   * Recycle `u`: out of the battle's unit lists (`Unit.OnRecycle` → `UnitManager.Unregister`; swapOut) and off the wait.
   * @param {Unit} u
   * @this {Battle}
   */
  _unregister(u) {
    this._recycleAt.delete(u);
    swapOut(this._allUnits, u);
    swapOut(this._chars, u);
  }

  /**
   * The units whose recycle delay (recycleDelay) is over, recycled at the start of a step in the order they fall due
   * (the same time: the order they ended) [ASSUMED: engine — the client's delayed `DestroyMe` runs on its own timer].
   * @this {Battle}
   */
  _recycleDue() {
    const due = this._recycleDueList;
    due.length = 0;
    for (const [u, at] of this._recycleAt) if (this.time + 1e-9 >= at) due.push(u);
    if (due.length > 1) due.sort((a, b) => /** @type {number} */ (this._recycleAt.get(a)) - /** @type {number} */ (this._recycleAt.get(b)));
    for (const u of due) this._unregister(u);
    due.length = 0;
  }

  /**
   * Immediately redeploy a dead (or retreated) ally on its rest tile (restTile: its home). opts:
   *   free=true   no DP cost (false: pays `cardCost`, refused when the player lacks the DP)
   *   tile=[r,c]  land on this in-rect tile instead (the home stays the board tile); refused (false) when the tile is
   *               outside the rect, a living unit stands there or another knocked-out operator lies there — no fallback
   *   keepSp      keep the SP the unit had (保留技力): its SP total added to the initial SP, before the `deploy` hook fires
   *   born=true   the born state of a deployment; false for a `RallyPoint` summon back from its tactical point (樱桃三号,
   *               流形, 狼群, 指挥中心): the official `RallyPointReborn` → `RallyPoint.RecoverHpLikeReborn` →
   *               `Character.OnRallyPointLikeReborn` restores the same character without `OnBorn`, so no `BornState`
   * Returns true when the unit was deployed (full HP, `deploy {initial:false}` fires).
   * @param {Unit} unit @param {{ free?: boolean, tile?: readonly number[] | null, keepSp?: boolean, born?: boolean }} [opts]
   * @this {Battle}
   */
  redeploy(unit, { free = true, tile = null, keepSp = false, born = true } = {}) {
    if (!unit || unit.side !== 'ally' || unit.alive || unit.removed) return false;
    let at = null;
    if (tile != null) {
      if (!Array.isArray(tile) || !Number.isInteger(tile[0]) || !Number.isInteger(tile[1]) || !this.grid.inRect(tile[0], tile[1])) return false;
      at = [tile[0], tile[1]];
    }
    const [r, c] = at ?? this.restTile(unit);
    const k = r * COLS + c;
    const occ = this._occ[k];
    if (occ && occ.alive && occ !== unit) return false;
    if (this.downOn(r, c, unit)) return false;
    const ps = this.getPlayer(unit.ownerId);
    const cost = unit.cardCost;
    let paid = 0;
    if (!free) {
      if (!ps || !this.canPayDp(unit.ownerId, cost)) return false;
      paid = Math.min(ps.dp - ps.dpMin, cost);
      ps.dp -= paid; // paid before `deploy` fires (handlers see the new DP)
    }
    const sk = unit.skill;
    const keep = keepSp && sk && !sk.noSkill && sk.kind !== 'passive' ? { total: sk.spTotal } : null;
    if (this._deploy(unit, { initial: false, tile: at, keepSp: keep, born })) return true;
    if (paid > 0 && ps) ps.dp = Math.min(this.flags.dpMax, ps.dp + paid);
    return false;
  }

  /**
   * Hand a board summon piece that left the field to the automatic deployment (_autoDeployPass): `attempt(battle)` is
   * asked in each pass, in the pieces' order, while the piece is off the field and not removed; it returns true when it
   * deployed the piece (the pass ends there — one deployment a pass) and false while its card is not ready (its redeploy
   * time, its operator off the field, its stock, the DP, a taken tile). `null` drops the wait; so does any deployment of
   * the piece (_deploy). The kit's own conditions are the token card's readiness (`Deck.TokenCard.get_readyToSpawn`); an
   * operator needs none — its timed redeploy is the pass's own (_redeployOp).
   * @param {Unit} unit @param {((battle: Battle) => boolean) | null} attempt
   * @this {Battle}
   */
  awaitRedeploy(unit, attempt) {
    if (unit) unit.redeployTry = attempt;
  }

  /**
   * `ChessInst.CompareTo`, the order `AutoChessBattleDataModel._LoadBattleChessInsts` sorts `battleChessInsts` in
   * (official client): characters before tokens, then by column — in a boss battle (`inBossBattleState`) the one farther
   * from the field's left / right boundary column first, then — and otherwise — the lower column first, then the higher
   * row (the top) first. The boundary column (`AutoChessMapAreaManager.mapLRBoundaryCol`, the level's
   * `player_map_lr_boundary_col`: 10 on every act2autochess map) is the mirror axis of our boss field (battle/players.js:
   * column c ↔ STAGE_COLS − 1 − c). Sorted once, before the battle: a position a 突袭 landing moves later
   * (Battle.moveBoardPos) changes no order, so it reads prepR / prepC. < 0: `a` comes first. Read by the deployment pass
   * (_autoDeployPass) and 流形's copy target (content/tokens.js manifoldCopyTarget).
   * @param {Unit} a @param {Unit} b @returns {number}
   * @this {Battle}
   */
  chessInstCompare(a, b) {
    const ca = a.kind === 'op' ? 0 : 1, cb = b.kind === 'op' ? 0 : 1;
    if (ca !== cb) return ca - cb;
    if (a.prepC !== b.prepC) {
      if (this.kind === 'boss' || this.kind === 'hidden') {
        const da = Math.abs(a.prepC - LR_BOUNDARY_COL), db = Math.abs(b.prepC - LR_BOUNDARY_COL);
        if (da !== db) return db - da;
      }
      return a.prepC - b.prepC;
    }
    return b.prepR - a.prepR;
  }

  /**
   * The automatic deployment of one pass (DESIGN §5.5; the client's `AutoChessBattleTrigger._TryDeployAvailableCharacter`,
   * run by the `AutoTrigger` coroutine every AUTO_TRIGGER_INTERVAL s before the skill operations — lifecycle.js step):
   * over the board pieces in `battleChessInsts` order (chessInstCompare — the battle's, every player's on a shared
   * field), the first whose card is ready (`Card.get_readyToSpawn`: its redeploy time done, the DP) and whose deployment
   * on its tile succeeds (`_AutoDeploy` → `Deck.SpawnCharacterOrToken`, strict) is deployed, and the pass ends there —
   * one piece a pass, whoever's. An operator that left the field comes back on its rest tile — where it lies
   * ("满足再部署条件时，移除场上的该倒地干员并自动部署至该位置", PRTS 卫戍协议/帮助) — paying its cost (_redeployOp); a summon
   * piece through the wait its kit set (awaitRedeploy).
   * @this {Battle}
   */
  _autoDeployPass() {
    const list = this._deployCands;
    list.length = 0;
    for (const u of this.allyUnits) {
      if (u.alive) continue;
      if (u.removed) { u.redeployTry = null; continue; }
      if (u.redeployTry) list.push(u);
      else if (u.kind === 'op' && this._opRedeployReady(u)) list.push(u);
    }
    if (!list.length) return;
    if (list.length > 1) list.sort((a, b) => this.chessInstCompare(a, b));
    for (const u of list) {
      let ok = false;
      try {
        const attempt = u.redeployTry;
        ok = attempt ? attempt(this) === true : this._redeployOp(u);
      } catch (err) { this._internalError('autoDeploy', err); }
      if (ok) break;
    }
    list.length = 0;
  }

  /**
   * An operator's card ready to deploy again (`Card.get_readyToSpawn`): its redeploy time done and its player has the DP.
   * @param {Unit} u
   * @this {Battle}
   */
  _opRedeployReady(u) {
    if (this.time + 1e-9 < u.respawnAt) return false;
    return this.canPayDp(u.ownerId, u.cardCost);
  }

  /**
   * The operator's automatic redeploy on its rest tile (`_AutoDeploy` → `SpawnCharacterOrToken`, strict): refused while a
   * living unit or another body is on that tile; pays its cost. True when it deployed.
   * @param {Unit} u
   * @this {Battle}
   */
  _redeployOp(u) {
    const [r, c] = this.restTile(u);
    const occ = this._occ[r * COLS + c];
    if (occ && occ.alive && occ !== u) return false;
    if (this.downOn(r, c, u)) return false;
    const ps = this.getPlayer(u.ownerId);
    if (!ps) return false;
    const cost = u.cardCost;
    const paid = Math.min(ps.dp - ps.dpMin, cost);
    ps.dp -= paid;
    if (this._deploy(u, { initial: false })) return true;
    ps.dp = Math.min(this.flags.dpMax, ps.dp + paid);
    return false;
  }

  /**
   * Leak: an enemy reached its goal (the client's `Enemy.ReachExit`: its ReachExitState, then `FinishMe(REACH_EXIT)` —
   * no death: no `kill` hook, no 'die', its recycle delay 1 s). `unharmful`: the client's `Enemy.OnFinish` passes a
   * REACH_EXIT on to `BattleController.OnEnemyReachedExit` (battle event, stage alarm, the game mode's escape) only for an
   * enemy that is not `unharmful` — an unharmful one leaves with no leak recorded, no `enemyLeak` hook and a 'leak' event
   * whose third field 1 tells the view and the sound so (shared/protocol.js leakIsHarmful; docs/rules/sim.md
   * 「해 없는 경로 끝 퇴장」).
   * @param {Unit} e @param {{ unharmful?: boolean }} [opts]
   * @this {Battle}
   */
  leak(e, { unharmful = false } = {}) {
    if (!e || !e.alive || e.side !== 'enemy') return;
    if (!unharmful) {
      if (this._hooks.enemyExit) this.emit('enemyExit', { enemy: e }); // before the record: what the leak costs may change
      this._recordLeak(e, false);
    }
    this._remove(e, 'leak');
    this._ev(unharmful ? ['leak', e.id, 1] : ['leak', e.id]);
    if (!unharmful && this._hooks.enemyLeak) this.emit('enemyLeak', { enemy: e });
  }

  /**
   * `e`: an enemy, or the record surrender() makes of a queued spawn (its fields as an enemy carries them).
   * @param {Unit | LeakSource} e @param {boolean} timeout
   * @this {Battle}
   */
  _recordLeak(e, timeout) {
    const owner = timeout ? e.ownerId : this._ownerForTile([Math.round(e.y), Math.round(e.x)]) ?? e.ownerId;
    const pp = this._pp(owner) ?? this._pp(e.ownerId);
    if (pp) {
      const entry = /** @type {LeakEntry} */ ({ enemyKey: e.defId, mods: e.mods ?? null, lpr: e.lpr ?? 1, sourcePlayerId: e.sourcePlayerId ?? e.ownerId, tag: e.tag ?? null, counted: !!e.counted || e.isBoss, boss: e.isBoss || undefined, spawned: true });
      // born while a 联防 field ran (spawns.js): the leaker never sent it in, so it costs nobody LP and raises no ×N —
      // unite.js uniteSurvivors / spec.js uniteLeft filter it; every other reading keeps counting it as usual
      if (e.uniteRuntime) entry.uniteRuntime = true;
      pp.leaked.push(entry);
      if (e.counted || e.isBoss) pp.perfect = false;
    }
    if (e.counted) this.leakedCount++;
    // the HUD capsule's leak counter (DESIGN §14): only the stage's own enemies (`inTotal`) — a leaked split child or
    // summon still costs LP through `counted`/`leakedCount` and still breaks 完美作战, but it is no 漏掉 of the stage's
    // own list, so the capsule's numerator does not move for it. On a 联防 field it is no LP charge either: such a leak
    // carries `uniteRuntime` (spawns.js), and the 联防's billing reads that flag instead of this counter.
    if (e.inTotal) {
      this.leakedInTotal++;
      if (pp) pp.leakedInTotal++;
    }
  }
}
