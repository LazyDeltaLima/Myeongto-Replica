// server/sim/battle/events.js — Battle methods: client events (DESIGN §8.2 tuples, bounded buffer), the snapshot, field
// meta, fx and the sim log.
// Installed on Battle.prototype by server/sim/Battle.js (a method container: never instantiated; `this` is the battle).

/** @import { Battle } from '../Battle.js' */
/** @import { Unit } from '../units.js' */
/** @import { Buff } from './status.js' */
/**
 * The snapshot of a field (Battle.snapshot): the lists after `resolved` only when non-empty.
 * @typedef {{ fieldId: string | null, t: number, units: unknown[][], dp: number, killed: number, total: number,
 *   resolved: number, dps?: Record<string, number>, boss?: { hp: number, max: number }, down?: number[][],
 *   elem?: unknown[][], stand?: number[][], standCut?: number[][], walk?: number[][] }} FieldSnapshot
 */
import { EVENT_BUFFER_CAP } from '../constants.js';
import { elementView } from '../damage.js';
import { unitInfo, snapshotUnits, walkScale } from '../snapshot.js';
import { hudLists } from '../local-hud.js'; // local patch
import { stormView, cannonCharge } from '../content/devices.js'; // 战场#06's 沙尘暴 for the client (fieldMeta); a 盐坨子炮's charge
import { sandView } from '../content/bonds/nation/sargon.js'; // 规程 萨尔贡 6's 流沙 tiles for the client (fieldMeta)
import { tileBindView } from '../content/enemies/leaders.js'; // “邪魔的利刃”'s 【国度】 tiles for the client (fieldMeta)
import { turnByEvent } from '../ai.js';
import { enemyCastTurn } from '../content/enemies.js'; // an enemy's cast turns it as it starts

export class BattleEvents {
  /**
   * A client fx event; returns its payload (an enemy skill's cast adds its target to it later in the same tick).
   * @param {string} kind
   * @param {Record<string, unknown>} [params]
   * @this {Battle}
   */
  fx(kind, params = {}) {
    const { x = 0, y = 0, ...extra } = /** @type {{ x?: number, y?: number, [key: string]: unknown }} */ (params || {});
    // inside an enemy skill's cast (content/enemies.js onTick): the fx it makes carry the official ability name and its
    // caster (docs/SIM.md events) unless they name one themselves
    const cast = this._castAbility;
    if (cast && extra.ability === undefined) { extra.ability = cast.ability; extra.caster = cast.id; }
    if (kind === 'stacks') this._noteCount(extra);
    this._ev(['fx', kind, Math.round(x * 100) / 100, Math.round(y * 100) / 100, extra]);
    return extra;
  }

  /**
   * A buff's stack count goes to the screen (fx 'stacks' { id, buff, n, max?, mid? }; `buff`: the status it shows as): kept on the
   * buff for a view that opens later (battle/status.js statusesOf).
   * @param {Record<string, unknown>} e
   * @this {Battle}
   */
  _noteCount(e) {
    const list = /** @type {Buff[] | undefined} */ (this.unitById(/** @type {number} */ (e.id))?.buffs);
    const b = list?.find((x) => (x.status ?? x.key) === e.buff);
    if (b) b.shown = { n: Number(e.n) || 0, ...(Number(e.max) > 0 ? { max: Number(e.max) } : {}), ...(Number(e.mid) > 0 ? { mid: Number(e.mid) } : {}) };
  }

  /**
   * The client's words over a unit's head (UIUnitHUD._OnAppliedModifier; render/num-official.js): 「SP n」 for an SP gift
   * that landed, 「Cost n」 for a deployment cost given or paid (negative) by a buff node with `_forceToDisplayNumber`; and
   * UIController.ShowModifierText's 「miss」 for a hit that would have shown a red number: 'miss' the target evaded it
   * (cancel reason MISS), 'hitFailed' the attacker's 命中率 failed (HIT_FAILED). docs/rules/ui.md 「머리 위 SP·코스트 글자」.
   * @param {Unit} unit @param {'sp' | 'cost' | 'miss' | 'hitFailed'} kind @param {number} [n] none for a miss
   * @this {Battle}
   */
  headText(unit, kind, n) { this._ev(n === undefined ? ['text', unit.id, kind] : ['text', unit.id, kind, Math.round(n)]); }

  /**
   * @param {string} msg
   * @this {Battle}
   */
  log(msg) {
    const k = 'log:' + msg;
    if (this._errKeys.has(k)) return;
    this._errKeys.add(k);
    if (/** @type {{ verbose?: boolean }} */ (this.opts).verbose) this.logger.warn?.(`[sim] ${msg}`);
  }

  /**
   * @param {unknown[]} tuple
   * @this {Battle}
   */
  _ev(tuple) {
    // an operator / summon turns by the events that turn its drawn model (ai.js turnByEvent: the side its shots leave) —
    // recorded or not
    const k = tuple[0];
    if (k === 'swing' || k === 'face' || k === 'atk' || k === 'deploy') turnByEvent(this, tuple);
    // an enemy turns too, by its swings and strikes (turnByEvent) and its casts' fx 'enemySkill' (content/enemies.js
    // enemyCastTurn): the clip its fixed-direction shots leave, the side its talent's blast stands
    else if (k === 'fx' && tuple[1] === 'enemySkill') enemyCastTurn(this, tuple[4]);
    if (!this.recordEvents) return;
    this._evq.push(tuple);
    if (this._evq.length > EVENT_BUFFER_CAP) this._evq.splice(0, this._evq.length - EVENT_BUFFER_CAP / 2);
  }

  /**
   * Client-facing events since the last drain (DESIGN §8.2 tuples).
   * @this {Battle}
   */
  drainEvents() {
    const ev = this._evq;
    this._evq = [];
    return ev;
  }

  /**
   * Record that an enemy's attack recovery (atkStandUntil) is cut or ignored now — snapshot `standCut`, display metadata
   * (render/interp.js); never changes the attack's timing or state.
   * @param {Unit} unit
   * @this {Battle}
   */
  _cutAttackStand(unit) {
    if (unit.side === 'enemy' && Number.isFinite(unit.atkStandUntil) && /** @type {number} */ (unit.atkStandUntil) > this.time) {
      unit.atkStandCutAt = this.time;
    }
  }

  /**
   * Compact full snapshot of this field (DESIGN §8.2 b.snap), plus (only when non-empty):
   *   down: [[id, respawnAt, respawnTime, state, row, col]] — operators that left the field waiting to redeploy (isDown): the
   *         game time their respawn timer ends, its length (s), constants.js DOWN_STATE and the tile they lie on (and
   *         come back on: restTile, their home);
   *   elem: [[id, element, fill, cooldownEnd, cooldown]] — the element gauge each unit shows (damage.js elementView).
   *   stand: [[id, until]] — when each enemy's attack recovery ends (atkStandUntil; alive, deployed, visible, not
   *         feared or stunned) — display metadata (render/interp.js holds the position until then);
   *   standCut: [[id, at]] — the latest time each listed enemy's recovery was cut or ignored (_cutAttackStand), the
   *         dying ones in their death window included;
   *   walk: [[id, k]] — the speed each walking enemy's walk clip is asked for where it is not 1 (snapshot.js walkScale:
   *         its move speed buffs and slows) — display only (render/spine.js plays the walk loop at k × its key-table speed).
   * @this {Battle}
   */
  snapshot() {
    const snap = /** @type {FieldSnapshot} */ ({
      fieldId: this.fieldId,
      t: Math.round(this.time * 1000) / 1000,
      units: snapshotUnits(this.units, this.time),
      dp: this.players.length ? Math.floor(this.players[0].dp) : 0,
      killed: this.killed,
      total: this.total,
      // the HUD capsule's numerator (DESIGN §14): the field's own scheduled enemies that are 已解决 (down or leaked).
      // `killed` above counts every counted knock-out (runtime splits / summons too) and may exceed `total`.
      resolved: this.resolved,
    });
    if (this.players.length > 1) {
      snap.dps = {};
      for (const p of this.players) snap.dps[p.playerId] = Math.floor(p.dp);
    }
    if (this.sharedBoss) snap.boss = { hp: Math.max(0, Math.round(this.sharedBoss.hp)), max: Math.round(this.sharedBoss.maxHp) };
    const r2 = (/** @type {number} */ v) => Math.round(v * 100) / 100;
    let down = /** @type {number[][] | null} */ (null);
    for (const u of this.allyUnits) {
      if (!this.isDown(u)) continue;
      (down || (down = [])).push([u.id, r2(u.respawnAt), r2(Math.max(0, u.respawnAt - u.deathAt)), this._downState(u), ...this.restTile(u)]);
    }
    if (down) snap.down = down;
    let elem = /** @type {unknown[][] | null} */ (null), stand = /** @type {number[][] | null} */ (null), standCut = /** @type {number[][] | null} */ (null);
    let walk = /** @type {number[][] | null} */ (null);
    let listed = null;   // the ids in snap.units, built for the first enemy with a cut to report
    for (const u of this.units) {
      // (both set on every enemy as it spawns: spawns.js)
      if (u.side === 'enemy' && /** @type {number} */ (u.atkStandCutAt) >= 0) {
        const cutAt = Math.round(/** @type {number} */ (u.atkStandCutAt) * 1000) / 1000;
        if (cutAt <= snap.t && (listed || (listed = new Set(snap.units.map((x) => x[0])))).has(u.id)) (standCut || (standCut = [])).push([u.id, cutAt]);
      }
      if (!u.alive || !u.deployed || u.offField) continue;
      const until = Math.round(/** @type {number} */ (u.atkStandUntil) * 1000) / 1000;
      if (u.side === 'enemy' && !u.s.flags.fear && !u.s.flags.stun && Number.isFinite(until) && until > snap.t) {
        (stand || (stand = [])).push([u.id, until]);
      }
      if (u.side === 'enemy' && u.moving && !u.blockedBy) {
        const k = r2(walkScale(u));
        if (k !== 1) (walk || (walk = [])).push([u.id, k]);
      }
      const v = elementView(u, this.time);
      if (v) (elem || (elem = [])).push([u.id, v[0], v[1], v[2], v[3]]);
    }
    if (elem) snap.elem = elem;
    if (stand) snap.stand = stand;
    if (standCut) snap.standCut = standCut;
    if (walk) snap.walk = walk;
    Object.assign(snap, hudLists(this.units, this.time)); // the official HUD's own lists (local-hud.js)
    return snap;
  }

  /**
   * The charge of the 盐坨子炮 whose unit is `unitId` ({ sp, every } seconds; null: no such cannon, or it shoots no more) —
   * the detail card's countdown to its next shot (content/devices.js cannonCharge). Read only.
   * @this {Battle} @param {number} unitId
   */
  cannonCharge(unitId) { return cannonCharge(this, unitId); }

  /**
   * Field meta for m.field: { fieldId, kind, rect, stageId, units: UnitInfo[], storm?, wide? } — the units on the field,
   * knocked-out operators waiting to redeploy included (a client joining mid-battle shows them down); `storm`: 战场#06's
   * 沙尘暴 spans (content/devices.js stormView), only on a stage with one; `wide`: the halves (3 | 4) of an 8-player
   * mode's wide 联防 field (the browser draws the stage widened: wideStage.js widenStageData), only there; `sand`: 规程
   * 萨尔贡 6's 流沙 tiles laid so far ([[x, y]], content/bonds/nation/sargon.js sandView), only once one is; `tileBind`: the
   * tile-binding global buffs' tiles so far ([{ key, by, tiles: [[x, y]] }] — “邪魔的利刃”'s 【国度】, content/enemies/leaders.js
   * tileBindView), only once one has a tile.
   * @this {Battle}
   */
  fieldMeta() {
    const storm = stormView(this);
    const sand = sandView(this);
    const tileBind = tileBindView(this);
    return {
      fieldId: this.fieldId, kind: this.kind, rect: { ...this.rect }, stageId: this.stageId,
      units: this.units.filter((u) => (u.alive && u.deployed && !u.offField) || this.isDown(u)).map(unitInfo),
      ...(storm ? { storm } : {}),
      ...(sand ? { sand } : {}),
      ...(tileBind ? { tileBind } : {}),
      ...(this.wide ? { wide: this.wide } : {}),
    };
  }
}
