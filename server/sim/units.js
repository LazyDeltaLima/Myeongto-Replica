// server/sim/units.js — Unit model (operators, tokens, enemies, devices) and stat aggregation (DESIGN §5.2).
//
// Aggregation (recomputed lazily whenever buffs change — `unit.markDirty()`):
//   ATK/DEF/maxHp = ((base × ΠbaseMul + Σflat) × (1 + Σpct) + Σfinal) × Πmul   (ΠbaseMul = the base attribute rewritten
//                                                          before the battle: the 练度 `cultMul`, the 特质, the 临界 relics)
//   res           = clamp((base + Σflat) × Πmul, 0, 100)
//   aspd          = clamp(base + Σaspd, 20, 600)          (base is 100 for almost everyone; floor 20 = PRTS 数值范围)
//   interval      = bat × (1 + ΣbatPct) × 100 / aspd      (ΣbatPct floored at −0.9)
//   moveSpeed     = (base + ΣmoveFlat) × (moveRate + ΣmovePct) × ΠmoveMul   (movePct = the client's MULTIPLIER, summed;
//                                                          moveMul = its FINAL_SCALER, multiplied; moveRate = the round's
//                                                          speed multiplier, a MULTIPLIER too, 0 = held. tiles/s = moveSpeed ×
//                                                          MOVE_SCALE; floor 0.1 = PRTS 数值范围 when base > 0 and no
//                                                          noMove state — MOVE_SPEED_MIN)
//   massLevel     = max(0, base + ΣmassFlat)                (重量: displacement, 浮空 halving; 失重 = massFlat −1)
// Changing maxHp keeps the HP ratio. The sim keeps floats; rounding happens only in snapshots.

import { aggregateMods } from './buffs.js';
import { flagsOf } from './snapshot.js';
import { ASPD_MIN, ASPD_MAX, MOVE_SPEED_MIN, ELEMENT_GAUGE_MAX, ELEMENT_GAUGE_MAX_LEADER, RESPAWN_COST_MAX, RESPAWN_COST_STEP } from './constants.js';
import { DIR_VEC, normDir } from './dir.js';
import { faceOf } from '../../shared/faceTurn.js';
import { runeMul } from '../../shared/potential.js';
/** @import { SkillRuntime } from './skills.js' */
/** @import { Profile } from './professions.js' */

/** @param {number} v @param {number} a @param {number} b */
const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
const EMPTY = Object.freeze({});
/** Aggregates can overflow (huge stacked *Mul mods → Infinity) — fall back to `d` so no stat is ever non-finite. */
/** @param {number} v @param {number} d */
const fin = (v, d) => (Number.isFinite(v) ? v : d);
/** 移动速度 after its mods: never below MOVE_SPEED_MIN for a unit that walks (base and spawn rate > 0) unless a noMove state holds it. */
/** @param {{ moveSpeed: number, moveRate: number }} b @param {number} v @param {{ noMove?: unknown } | null | undefined} flags */
const moveSpeedOf = (b, v, flags) => (b.moveSpeed > 0 && b.moveRate > 0 && !(flags && flags.noMove) ? Math.max(MOVE_SPEED_MIN, v) : Math.max(0, v));

/**
 * A swing whose strike is not reached yet (ai.js startSwing, the enemies' swing): the time to its strike, its targets
 * (null: the strike picks them), the strike's selection and, for an ally, the profile it was swung with.
 * @typedef {{ x: number, y: number, turns: number, stops: boolean }} PullPart the point a pull aims at, its steps, whether it ends there
 * @typedef {{ f: number, source: Unit | null, seq: number, center: { x: number, y: number } | null, reach: number, onStart: (() => void) | null, onEnd: ((moved: number) => void) | null,
 *   onLost: ((over: boolean) => void) | null, moved: number, held: boolean, stilled: boolean, still: boolean, part: PullPart, next: PullPart | null, start: number, end: number, r0: number, done: boolean }} Pull
 * @typedef {{ vx: number, vy: number, on: boolean, floor: number, until: number, list: Pull[],
 *   kicks: Array<{ vx: number, vy: number, shot: boolean, at: number }>, walls: Array<() => void>, walled: boolean }} PulledBody an enemy's body while pushes and pulls move it
 * `left`: s to its strike, which comes in the coroutine turn: of the tick that ends it when it is a clip's OnAttack event (`event`), else
 * of the tick before; `due` once it is set there, `seq` its place in it (ai.js awaitStrike).
 * `len`: that time as it started, or was set anew by a clip that took its own over (ai.js cutSwingClip).
 * `at`: where its main target stood as the swing started (its input position: an enemy's ai.js ownSpell, an operator's whose attack fires there with that target gone — shootAt).
 * @typedef {{ left: number, len?: number, event: boolean, seq: number, due?: boolean, targets: Unit[] | null, at?: { x: number, y: number }, sel: number, noT?: boolean, kind?: string, scale?: number, isSkill?: boolean, signal?: string | null,
 *   k?: import('./damage.js').SoundKeys | null, prof?: Profile | null, replace?: SkillRuntime, turn?: AttackTurn,
 *   miss?: { id: number, missed: boolean } | null }} Swing
 * An ability a unit casts as its attack's turn (a profile's `attackTurn`, ai.js startTurn): the timing record of its clip
 * (simdata.js normAttackAnim; none: the attack's own) or its own `time` in seconds (not the attack interval's: 猎手's
 * Reload), whether the next attack is a first one after it (`first`), what its start does, and its strike (false: no
 * target then).
 * @typedef {{ clip?: import('./simdata.js').AttackAnim | null, time?: { strike: number, action: number }, first?: boolean,
 *   start?: (t: { strike: number, action: number }) => void, strike: () => boolean | void }} AttackTurn
 * A leaders' shared HP pool (the match's SharedBossPool, server/match; the browser's LocalBossPool, spec.js): the HP
 * the sim reads and writes, and the rest of its record.
 * @typedef {{ hp: number, maxHp: number, [key: string]: any }} BossPool — any: the match's / the browser's pool class (SharedBossPool, CreditPool, LocalBossPool)
 * A unit's profession runtime state (`Unit.trait`): the fields the profession install helpers (professions.js) keep —
 * 傀儡师's form, 解放者's ramp, 猎手's rounds, 回环射手's boomerangs out, 秘术师's stored energies, 战术家's 援军, 驭械术师's
 * ramp — and the kits' own entries.
 * @typedef {{ [key: string]: any, // any: the kits' own entries, read field by field across the kits
 *   doll?: boolean, dollSwitching?: boolean, ramp?: number, ammo?: number,
 *   reloading?: boolean, reloadCd?: number, reload?: AttackTurn, boomerangsOut?: number, stored?: number, reinforcement?: Unit | null,
 *   funnelTarget?: Unit['id'] | null, funnelScale?: number }} ProfessionState
 */

export class Unit {
  /**
   * @param {Record<string, any>} init — any: the unit record the battle builds; its def / base shapes are the content's
   */
  constructor(init) {
    // Heavy references are non-enumerable so assertion diffs / logs never walk the whole battle graph.
    for (const k of ['def', 'player', 'ownerUnit', 'kit', 'profile', 'skill', 'route', 'bossPool', 'blockedBy', 'blocking', 'carry', 'mem', 'trait']) {
      Object.defineProperty(this, k, { value: null, writable: true, enumerable: false, configurable: true });
    }
    this.id = init.id;
    this.side = init.side;            // 'ally' | 'enemy'
    this.kind = init.kind;            // 'op' | 'token' | 'enemy' | 'device'
    this.def = init.def;              // normalised def (chess / token / enemy / device)
    this.defId = init.defId ?? init.def?.id ?? 'unknown';
    this.name = init.name ?? init.def?.name ?? this.defId;
    this.ownerId = init.ownerId ?? null;  // playerId (enemies: field owner)
    this.uid = init.uid ?? null;          // match piece uid (ops/tokens from the board)
    this.ownerUnit = init.ownerUnit ?? null; // summoner (tokens)
    // the owning player's outfit (skinId, PlayerBattleInput `skin`; a summon its owner's — battle/players.js, summons.js):
    // display only, carried to UnitInfo.skin — no rule reads it and Battle.result() leaves it out
    // (docs/rules/upstream.md 「오퍼레이터 스킨」)
    this.skin = init.skin ?? null;
    this.x = init.x ?? 0;
    this.y = init.y ?? 0;
    this.tileR = init.tileR ?? Math.round(this.y);
    this.tileC = init.tileC ?? Math.round(this.x);
    this.homeR = this.tileR;
    this.homeC = this.tileC;
    // where the piece stood as the battle took the board over (its order among the pieces: content/tokens.js
    // chessInstOrder); home moves on with a 突袭 landing (Battle.moveBoardPos)
    this.prepR = this.tileR;
    this.prepC = this.tileC;
    // deploy direction (sim/dir.js; allies: from the board piece, default RIGHT); `facing` is its derived horizontal
    // sign (sprite flip only) — a legacy `init.facing` ±1 still maps to RIGHT / LEFT
    this.dir = normDir(init.dir ?? init.facing);
    // an enemy its walk does not turn (the client's `Enemy.disableSwitchFaceByMove`: 圆仔, content/enemies/leaders.js): the side
    // its model faces, −1 left / 1 right — sent as it changes (event 'face') and in UnitInfo; null = its walk turns it
    this.faceLr = /** @type {number | null} */ (null);
    // an enemy's body way ('UP' | 'side' | 'DOWN') and its model's left / right (±1) as its walk (walk.js walkFace), its casts
    // and swings (ai.js enemyTurnToward) and pushes last turned them — the view's moveWay / visFacing by the same rules
    // (shared/faceTurn.js): the clip a fixed-direction shot leaves (content/enemies/helpers.js fixedShotFrom), the side a
    // talent's blast stands (archetypes.js talentShotSpot). Its first side is the view's (render/units.js: left)
    this.bodyWay = 'side';
    this.bodyLr = -1;
    // the pulls on an enemy's body and its speed, tiles/s (battle/displacement.js pull)
    this.pulled = /** @type {PulledBody | null} */ (null);
    this.slid = 0;       // tiles it has been pushed and pulled so far (battle/displacement.js _slideBody)
    this.wallHits = 0;   // how many of its 失衡 slides touched high ground (battle/displacement.js _slideBody)
    this.base = {
      maxHp: 1, atk: 0, def: 0, res: 0, aspd: 100, bat: 1, blockCnt: 0, moveSpeed: 0, moveRate: 1, spRecovery: 1,
      tauntLevel: 0, massLevel: 0, hpRecoveryPerSec: 0, cost: 0, respawnTime: 0, rangeRadius: 0,
      ...(init.base || {}),
    };
    /** @type {object[]} */
    this.buffs = [];
    // buffs marked finished, their finish waiting for the unit's next buff check (battle/status.js finishBuff)
    /** @type {{ buff: ReturnType<typeof import("./buffs.js").makeBuff>, expired: boolean }[] | null} */
    this._finishedBuffs = null;
    // its buffs end after the `death` handlers of its removal (battle/deploy.js _remove), or as one deploys it again
    this._clearOnLeave = false;
    this._dirty = true;
    this._s = null;
    this.hp = this.base.maxHp;
    this.alive = true;
    this.deployed = false;
    this.removed = false;       // permanently gone (enemies, tokens, retreated-for-good)
    this.blocking = /** @type {Unit[]} */ ([]);         // ops: enemies currently blocked
    this.blockedBy = /** @type {Unit | null} */ (null);      // enemies: blocker unit
    this.blockMove = /** @type {{ x0: number, y0: number, x1: number, y1: number, t: number } | null} */ (null);      // enemies: the slide to the block position (Battle._moveToBlockPosition)
    this.atkSearchAt = 0;       // the battle tick its attack trigger may search again (ai.js attackSearch)
    this.blockSearchTick = 0;   // allies: ticks to the next search for enemies to block (Battle._searchBlockees)
    // enemies: the walk's velocity and the wall's force, read every few ticks (ai.js walkRoute: the client's MoveController)
    this.moveVx = 0;
    this.moveVy = 0;
    this.avoidX = 0;
    this.avoidY = 0;
    this.avoidTick = 0;
    // enemies: listed on more than one tile of the range index (their 0.1 collider straddles an edge), and the tiles
    // they are filed on (battle/queries.js _indexEnemy); declared here so the index writing them never changes a unit's shape
    this._ebMulti = false;
    this._ixT = /** @type {number[] | null} */ (null);
    // null exactly while _ixT is (battle/queries.js reads it after _ixT's check)
    this._ixB = /** @type {number[]} */ (/** @type {unknown} */ (null));
    this._ixX = 0;   // the position it was filed at
    this._ixY = 0;
    this.motion = init.motion ?? 'GROUND'; // enemies: 'WALK' | 'FLY'
    this.profile = /** @type {Record<string, any> | null} */ (null); // any: the resolved profile (professions.js Profile), read field by field across ai.js and the kits        // resolved profession/attack profile
    this.skill = /** @type {SkillRuntime | null} */ (null);          // SkillRuntime
    this.kit = /** @type {Record<string, any> | null} */ (null); // any: a kit's own record, read field by field across the kits
    this.atkCd = 0;
    this.atkMode = /** @type {Record<string, any> | null | undefined} */ (undefined); // any: ai.js's attack record of a data mode   // ai.js: the attack record (its mode's attack ability) `atkCd` counts for; undefined = not seen yet
    this.atkModeAt = 0;         // ai.js tickAlly: when `atkMode` began — the clock of the stance a clip-less attack waits on (attackTiming `since`)
    this.atkCombat = false;     // ai.js syncCombat: a mode with a separate `_combat` ability is on it now; `atkCd` is that ability's
    this.atkCdAlt = 0;          //   and this the other one's, which counts down too
    this.atkSub = false;        // ai.js attackRecordOf: its kit says the running skill has switched to the mode it goes on to
    this.swing = /** @type {Swing | null} */ (null);          // a normal attack swung, its strike not reached yet (ai.js startSwing)
    this.castOverAt = -1;       // the tick whose countdown ended its cast (ai.js stillCasts)
    this.castCuts = 0;          // ai.js laterSpell: how many times its attack was cut
    this.castLeft = 0;          // the rest of the swing after its strike (ai.js: the next swing waits for it)
    this.linkCast = /** @type {import('./linkcast.js').LinkCast | null} */ (null);   // linkcast.js: the cast under way lasts until its projectiles are gone
    this.castSwing = false;     // ai.js: an enemy's `castLeft` is its normal swing's (not a skill cast's)
    this.mode = /** @type {string | null} */ (null);           // ai.js enemyMode / allyMode: an enemy's or a summon's prefab mode after its first (its attack ability), null = the first (a summon's Default)
    this.atkSpell = 0;          // ai.js: the attack (1) / combat (2) state its swings run in, 0 none — the next is a first attack
    this.atkChanged = false;    // ai.js startTurn: its attack group's last cast was another child that makes the next attack a first one
    this.atkSpellExit = 0;      // ai.js endSpell: when a check with no target ends that state (last swing's end + _escapeTime)
    this.atkIdleAt = /** @type {number | null} */ (0);   // ai.js: from when its mode's Idle clip plays (at rest: a swing then opens on the skin's mix clip), null while it attacks
    // ai.js: the clip its last swing left on the track — the attack clip, or its end clip (`_endAnimKey`) from `atkEndAt` —, from which a mode switch's swing may open on the skin's mix clip
    this.atkClip = /** @type {string | null} */ (null);
    this.atkEnd = /** @type {string | null} */ (null);
    this.atkEndAt = /** @type {number | null} */ (null);
    this.faceTgt = /** @type {Unit | null} */ (null);        // the main target its latest swing or cast turned it to (ai.js)
    this.faced = false;         // a swing turned it from its deploy direction; 'face' turns it back (ai.js faceIdle)
    this.idleNext = false;      // its stun or Skill state leads to IDLE as it ends (ai.js tickAlly → faceIdle)
    this.stateCut = -1;         // the activation of its skill whose Skill state a stun ended (ai.js castGoesOn)
    // an operator's / summon's model side — mirror `lr`, Back / Front `ud` — as the battle's turning events left it (ai.js
    // turnByEvent, the view's own the same way: shared/faceTurn.js allyTurn); the side its shots leave (shared/shotFlight.js
    // shotEnds). null for a unit with no such model (an enemy, a device)
    this.face = this.side === 'enemy' || this.kind === 'device' ? null : faceOf(this.dir);
    this.sideTurnAt = -Infinity;   // ai.js turnByEvent: when its model last swapped Back ⇄ Front …
    this.sideWas = 'DOWN';         // … and the half (`face.ud`) it showed until then (clipSide)
    this._swingTurn = false;    // shared/faceTurn.js allyTurn: a swing / cast turn came since its last strike
    this._atkTurnAt = -Infinity;   // … and when a strike last turned it
    this.lastAttackAt = -Infinity;
    this.atkCast = false;       // ai.js: the attack ability its attack / combat state started is casting (swing + recovery)
    this.atkCastSkill = false;  // ai.js: that cast is its skill's ability (a cast that took the attack: skills.js _spHeld)
    this.atkEndK = /** @type {{ k: string, at: number } | null} */ (null);   // ai.js cutEndSound: the end sound that cast's 'swing' announced, and when
    this.attackEndAt = -Infinity;   // ai.js noteAttackEnd: when that cast last ended, cut or not (ON_AFTER_ATTACK)
    this.lastHitAt = -Infinity;
    this._dmgEv = /** @type {unknown[] | null} */ (null);         // its last 'dmg' / 'voidHit' event (damage.js hitFx)
    this._voidAt = -Infinity;                                       // when its last 'voidHit' event was sent (damage.js hitFx)
    this.deployedAt = -Infinity;
    this.deathAt = -Infinity;
    this.respawnAt = Infinity;
    // its card's deployment cost (cardCost): how often it left the field in this battle (battle/deploy.js _remove), and what
    // lasts until its next deployment (the client's card buffs UNTIL_NEXT_SPAWN; battle/deploy.js _deploy ends them)
    this.respawnCostCnt = 0;
    this.costDelta = 0;                                            // added after the rise
    this.costSwap = /** @type {number | null} */ (null);           // in the place of its own cost, before the rise
    this.deployCost = 0;                                           // the card's cost as it was last deployed
    // a summon piece's wait in the automatic deployment pass (battle/deploy.js awaitRedeploy): true when it deployed it
    this.redeployTry = /** @type {((battle: import('./Battle.js').Battle) => boolean) | null} */ (null);
    this.deploySeq = 0;         // deployment counter; also the identity of one deployment (content: `seq === u.deploySeq`)
    this.aggroSeq = 0;          // 仇恨 order (the later the more attacked): = deploySeq, except summons of the initial deployment
    this.spawnSeq = 0;
    this.elem = /** @type {Record<string, number>} */ ({ burn: 0, neural: 0, apoptosis: 0, erosion: 0, rampage: 0 });
    this.burstPending = /** @type {Record<string, boolean> | null} */ (null);   // { [element]: true } while that element's burst resolves (damage.js burstLocked)
    this.tags = new Set(init.tags || []);
    /** @type {Record<string, any>} */ // any: free scratch space for content, read field by field across the kits
    this.mem = {};              // free scratch space for content (per unit)
    // a summon's life on its SP bar ({ from, until } battle times; content/tokens.js startCountdown — data `lifeBar` only —,
    // cleared by every deployment): snapshot.js unitTuple sends the time left as sp / spMax
    this.countdown = /** @type {{ from: number, until: number } | null} */ (null);
    /** @type {ProfessionState} */
    this.trait = {};            // profession runtime state
    // boss: damage to a shared leader pool (damage.js); assist: 联防 knock-outs of other players' enemies, by the leaker
    // (battle/deploy.js, created on the first one) — the settlement's per-operator charts (server/match/unitTally.js)
    // byType / bossByType: `dmg` / `boss` by damage type (damage.js; the round damage panel, the settlement's charts)
    this.stats = { dmg: 0, byType: [0, 0, 0, 0], kills: 0, heal: 0, taken: 0, attacks: 0, boss: 0, bossByType: [0, 0, 0, 0], assist: /** @type {Record<string, number> | null} */ (null) };
    this.hidden = false;        // enemies inside a DISAPPEAR segment
    this.shown = false;         // … that a forced skill cast drew again where it vanished (battle/spawns.js _showHidden)
    this.moving = false;        // enemies: walked this tick (drawn on the move clip; ai.js updateEnemy)
    this.form = /** @type {string | null} */ (null);           // the model's current form (content/enemies/helpers.js setForm, a 傀儡师's 替身 'doll' → snapshot.js unitInfo)
    this.anim = 0;
    this.persist = { redeployMul: 1, freeRedeploys: 0 };
    this.isBoss = false;
    // the HUD capsule's own flag (battle/spawns.js: set on the enemies the field itself scheduled, DESIGN §14); declared
    // here so every unit keeps the same object shape (the hot loops' property reads)
    this.inTotal = false;
    this.bossPool = /** @type {BossPool | null} */ (null);
    // 练度 (自持有, 0.2.2; battle/players.js): the owned operator's tier (0–3, effects.json aceffect_char_1…4) and its
    // char_attribute_mul — ATK / DEF / max HP, a factor of the base attribute (_recalc). Null: a unit without one (enemies,
    // summons, stand-ins, a raw spec unit)
    this.cultivate = /** @type {number | null} */ (null);
    this.cultMul = /** @type {{ atk: number, def: number, hp: number } | null} */ (null);
    // its base max HP / ATK / DEF were written over during the battle by another unit's rewritten ones (a 流形's copy): what
    // was rewritten of its own before the battle went with them, so no `cultMul` / `*BaseMul` of its own applies any more
    this.baseCopied = false;
  }

  markDirty() { this._dirty = true; }

  /**
   * What its next deployment costs (the client's `Deck.Card.get_cost`), the one place this is counted: its own cost — the
   * deck changes and the relic 凝冰砥石 are in `base.cost` — × min(2, 1 + 0.5 × the times it left the field), rounded down; the card
   * buffs until its next deployment (`costDelta`) come on top. A summon's never rises: only operators count their exits
   * (`TokenCard.get_rawCost` has no multiplier). docs/rules/sim.md 「다시 배치할 때의 배치 코스트」.
   */
  get cardCost() {
    const raw = (this.costSwap ?? this.base.cost) * Math.min(RESPAWN_COST_MAX, 1 + RESPAWN_COST_STEP * this.respawnCostCnt);
    return Math.max(0, Math.floor(raw + 1e-9) + this.costDelta);
  }

  /** Horizontal sign of the direction (LEFT ⇒ −1, else +1): sprite flip only — geometry uses `dir` / `fwd`. */
  get facing() { return this.dir === 'LEFT' ? -1 : 1; }
  /** Legacy setter: ±1 ⇒ RIGHT / LEFT (prefer assigning `dir`). */
  set facing(v) { this.dir = normDir(v, this.dir); }
  /** Forward vector [dRow, dCol] (UP = +row). */
  get fwd() { return DIR_VEC[this.dir] ?? DIR_VEC.RIGHT; }

  /** Aggregated stats (lazy: never null once read). @returns {NonNullable<Unit['_s']>} */
  get s() {
    if (this._dirty) this._recalc();
    return /** @type {NonNullable<Unit['_s']>} */ (this._s);
  }

  get maxHp() { return this.s.maxHp; }
  get atk() { return this.s.atk; }

  _recalc() {
    const prevMax = this._s ? this._s.maxHp : this.base.maxHp;
    const { add, mul, flags, shield, permRangeExtend, runes } = aggregateMods(this.buffs);
    const a = (/** @type {string} */ k) => add[k] ?? 0;
    const m = (/** @type {string} */ k) => mul[k] ?? 1;
    const b = this.base;
    const bHp = fin(b.maxHp, 1) > 0 ? fin(b.maxHp, 1) : 1;
    // The base attribute as it was rewritten before the battle — what the battle adds as a fixed amount (`*Flat`, `*Final`)
    // is not scaled by it, and `s.baseMaxHp` / `s.baseAtk` / `s.baseDef` is the base attribute content reads. First the
    // mode's char_attribute_mul, each factor rounded: the 练度, then the 特质 (`rune` buffs; docs/rules/sim.md 「특질과 보유
    // 등급의 배율은 기본 능력치를 고쳐 쓴다」); then the 临界 relics' `*BaseMul` (「임계의 유물」)
    let baseMaxHp = bHp, baseAtk = b.atk, baseDef = b.def;
    if (!this.baseCopied) {
      const cm = this.cultMul;
      if (cm) { baseMaxHp = runeMul(baseMaxHp, cm.hp); baseAtk = runeMul(baseAtk, cm.atk); baseDef = runeMul(baseDef, cm.def); }
      if (runes) {
        for (const r of runes) {
          if (r.hpBaseMul != null) baseMaxHp = runeMul(baseMaxHp, r.hpBaseMul);
          if (r.atkBaseMul != null) baseAtk = runeMul(baseAtk, r.atkBaseMul);
          if (r.defBaseMul != null) baseDef = runeMul(baseDef, r.defBaseMul);
        }
      }
      baseMaxHp *= m('hpBaseMul'); baseAtk *= m('atkBaseMul'); baseDef *= m('defBaseMul');
    }
    const maxHp = Math.max(1, fin(((baseMaxHp + a('hpFlat')) * Math.max(0, 1 + a('hpPct')) + a('hpFinal')) * m('hpMul'), bHp));
    // PRTS 游戏数据基础 属性基本公式 A_f = F_t[(A + D_p)(1 + D_t) + F_p]: `atkFinal` / `defFinal` / `hpFinal` are the 最终加算
    // (FINAL_ADDITION) — added after the percentages, inside the Πmul (阿戈尔's devoured base ATK, DESIGN §24.7; 娜仁图亚's
    // stolen ATK / DEF, 鼓舞)
    const atk = Math.max(0, fin(((baseAtk + a('atkFlat')) * Math.max(0, 1 + a('atkPct')) + a('atkFinal')) * m('atkMul'), fin(b.atk, 0)));
    const def = Math.max(0, fin(((baseDef + a('defFlat')) * Math.max(0, 1 + a('defPct')) + a('defFinal')) * m('defMul'), fin(b.def, 0)));
    const res = clamp(fin((b.res * m('resBaseMul') + a('resFlat')) * m('resMul'), fin(b.res, 0)), 0, 100);
    const aspd = clamp(fin((b.aspd + a('aspd')) * Math.max(0, 1 + a('aspdPct')), 100), ASPD_MIN, ASPD_MAX);
    const bBat = fin(b.bat, 1) > 0 ? fin(b.bat, 1) : 1;
    const bat = fin(bBat * Math.max(0.1, 1 + a('batPct')), bBat);
    const s = {
      maxHp, atk, def, res, aspd, bat, baseMaxHp, baseAtk, baseDef,
      interval: (bat * 100) / aspd,
      blockCnt: Math.max(0, fin(Math.round(b.blockCnt + a('blockCnt')), 0)),
      moveSpeed: moveSpeedOf(b, fin((b.moveSpeed + a('moveFlat')) * (b.moveRate > 0 ? Math.max(0, b.moveRate + a('movePct')) : 0) * m('moveMul'), fin(b.moveSpeed, 0)), flags),
      rangeExtend: Math.max(0, Math.round(a('rangeExtend'))),
      // 阻挡半径倍率 − 1 (PRTS 数值范围 BLOCK_RADIUS_SCALE "影响阻挡模式为飞行阻挡的单位的阻挡半径"): Battle._searchBlockees
      blockRadiusScale: Math.max(0, fin(a('blockRadiusScale'), 0)),
      baseRangeExtend: Math.max(0, fin(Math.round(permRangeExtend), 0)),   // permanent part (initial range)
      massLevel: Math.max(0, fin(fin(b.massLevel, 0) + a('massFlat'), 0)),
      maxTargets: a('maxTargets'),
      // DESIGN §5.3 lists `taunt` as a buff flag (+aggro) as well as a numeric mod: the flag counts as +1 level
      taunt: (Number.isFinite(b.tauntLevel) ? b.tauntLevel : 0) + a('taunt') + (flags.taunt === true ? 1 : 0),
      dodgePhys: clamp(a('dodgePhys'), 0, 1),
      dodgeArts: clamp(a('dodgeArts'), 0, 1),
      defIgnoreFlat: a('defIgnoreFlat'),
      defIgnorePct: clamp(a('defIgnorePct'), 0, 1),
      resIgnoreFlat: a('resIgnoreFlat'),
      resIgnorePct: clamp(a('resIgnorePct'), 0, 1),
      dmgDealtMul: m('dmgDealtMul'),
      physDealtMul: m('physDealtMul'),
      artsDealtMul: m('artsDealtMul'),
      dmgTakenMul: m('dmgTakenMul'),
      physTakenMul: m('physTakenMul'),
      artsTakenMul: m('artsTakenMul'),
      trueTakenMul: m('trueTakenMul'),
      elemTakenMul: m('elemTakenMul'),           // 元素损伤倍率: element gauge fills (damage.js applyElement)
      elementalTakenMul: m('elementalTakenMul'), // 元素脆弱: 元素伤害 (the 'elemental' HP damage type)
      healingDealtMul: m('healingDealtMul'),
      healingTakenMul: m('healingTakenMul'),
      atkScaleMul: m('atkScaleMul'),
      spRecovery: Math.max(0, fin((b.spRecovery + a('spRecoveryFlat')) * m('spRecoveryMul'), 0)),
      spCostFlat: a('spCostFlat'),
      redeployMul: m('redeployMul'),
      hpRegen: fin((b.hpRecoveryPerSec + a('hpRegen') + a('hpRegenRatio') * maxHp) * Math.max(0, 1 + a('hpRegenPct')) * m('hpRegenMul'), 0),
      shield,
      flags: flags || EMPTY,
    };
    s.flags.stun = !!(flags.stun || flags.freeze || flags.sleep || flags.nightmare || flags.levitate);
    // a new attack interval re-times the running attack cooldown keeping its progress (the client's
    // `AbstractAnimatedAbility.OnAttackTimeChanged` → `PeriodicTimer.ResetButKeepProgress`: remaining × new ÷ old;
    // docs/rules/sim.md 「일반 공격 타이밍」) — not the seconds left
    const was = this._s ? this._s.interval : 0;
    if (this.atkCd > 0 && was !== s.interval) this.atkCd = was > 0 ? this.atkCd * (s.interval / was) : 0;
    if (this.atkCdAlt > 0 && was !== s.interval) this.atkCdAlt = was > 0 ? this.atkCdAlt * (s.interval / was) : 0;
    this._s = s;
    this._dirty = false;
    if (this.alive && prevMax > 0 && Math.abs(prevMax - maxHp) > 1e-9) {
      this.hp = clamp(fin(this.hp * (maxHp / prevMax), maxHp), 0, maxHp);
    }
  }

  /** Current flags object (stun/freeze/sleep/…) */
  get flags() { return this.s.flags; }

  /** Out of sight: `hidden`, and no cast drew it again (`shown`). */
  get offField() { return this.hidden && !this.shown; }

  /** Can act at all this tick (not stunned/frozen/sleeping/levitated). */
  get canAct() { return this.alive && this.deployed && !this.hidden && !this.s.flags.stun; }

  /** @param {string} k */
  hasFlag(k) { return !!this.s.flags[k]; }

  /**
   * Air unit (空中单位) for every targeting / ground-only rule: FLY movers, and enemies that hover (近地悬浮, buff flag
   * `float` — PRTS 术语释义 ba.float "算作空中单位"; they keep walking the ground path) or are levitated (浮空, gamedata_const
   * ba.levitate "变为空中单位"). A 缚地 enemy (status `groundbind`, ba.groundbind "目标变为地面单位") is a ground unit
   * meanwhile — unless a 浮空 lifts it again (浮空 lands on a 缚地 flyer: Battle.applyStatus). Movement and pathing read
   * `motion`, never this.
   */
  get isFlying() {
    if (this.side === 'enemy') {
      const f = this.s.flags;
      if (f.levitate) return true;
      if (f.groundbind) return false;
      return this.motion === 'FLY' || !!f.float;
    }
    return this.motion === 'FLY';
  }

  get hpRatio() { const mh = this.s.maxHp; return mh > 0 ? this.hp / mh : 0; }

  /** Snapshot status bitmask (UF bits: blocked, stunned, frozen, stealth, skill, shield, invuln, cold, sleep, flying). */
  get statusFlags() { return flagsOf(this); }
  /** Damage type of the unit's normal attack ('phys' | 'arts' | 'true' | 'heal' | 'none'). */
  get dmgType() { return (this.profile && this.profile.dmgType) || (this.def && this.def.dmgType) || 'phys'; }
  /** Displacement weight (= current massLevel incl. `massFlat` buffs). Enemies also carry `lpr` (LP cost) as a plain field. */
  get weight() { return this.s.massLevel; }

  get spMax() { return this.skill ? this.skill.spCost : 0; }
  get sp() { return this.skill ? this.skill.sp : 0; }

  isOp() { return this.kind === 'op'; }
  isEnemy() { return this.side === 'enemy'; }
  isAlly() { return this.side === 'ally'; }

  /** Element gauge capacity: 1000, leaders (enemy rank BOSS) 2000 (official "·我方" burst terms). */
  get gaugeMax() {
    return this.side === 'enemy' && (this.isBoss || (this.def && this.def.rank === 'BOSS')) ? ELEMENT_GAUGE_MAX_LEADER : ELEMENT_GAUGE_MAX;
  }

  /** Element gauge helper @param {string} el */
  elemRatio(el) { return (this.elem[el] ?? 0) / this.gaugeMax; }

  /** @param {string} key @returns {object | null} */
  findBuff(key) {
    for (const b of /** @type {{ key: string }[]} */ (this.buffs)) if (b.key === key) return b;
    return null;
  }
  /** @param {string} key */
  hasBuff(key) { return this.findBuff(key) !== null; }

  toString() { return `${this.kind}#${this.id}(${this.name})`; }

  /** Compact inspection (avoids dumping the whole battle graph in assertion messages / logs). */
  [Symbol.for('nodejs.util.inspect.custom')]() {
    return `Unit<${this.kind}#${this.id} ${this.defId} hp=${Math.round(this.hp)}${this.alive ? '' : ' dead'} @${this.x.toFixed(2)},${this.y.toFixed(2)}>`;
  }
}
