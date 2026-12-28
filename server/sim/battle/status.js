// server/sim/battle/status.js — Battle methods: buffs and statuses: addBuff (refresh rules) / removeBuff, the per-tick
// buff pass (onTick, expiry, natural regeneration), catalogue statuses (immunities, 抵抗, 寒冷 → 冻结, 浮空, 诱导, 恐惧) and
// "同名效果取最高".
// Installed on Battle.prototype by server/sim/Battle.js (a method container: never instantiated; `this` is the battle).

/** @import { Battle } from '../Battle.js' */
/** @import { Unit } from '../units.js' */
/** @import { Look } from '../buffs.js' */
/**
 * A buff on a unit (makeBuff's record; `Unit.buffs` is `object[]`: the lists are read through a cast).
 * @typedef {ReturnType<typeof makeBuff>} Buff
 * A catalogue status (buffs.js STATUS) as applyStatus reads it; `plain` / `visible`: applyStrongest's template.
 * @typedef {{ flags?: Record<string, boolean> | null, immune?: string, valued?: number, enemyOnlyMods?: boolean,
 *   mods?: Record<string, number> | ((v: number | undefined) => object | null) | null, palsy?: boolean, attract?: boolean,
 *   buff?: object, plain?: boolean, visible?: boolean, group?: string }} StatusTpl
 * A template whose value is "同名效果取最高" (_applyValuedStatus): its mods built from the value.
 * @typedef {Omit<StatusTpl, 'mods' | 'valued'> & { mods: (v: number) => object | null, valued: number }} ValuedTpl
 * A waiting weaker effect of "同名效果取最高" (`buff.data.tail`, a list by strength): its value, the strength it competes
 * with (`stackAs`), its end, its display tag.
 * @typedef {{ value: number, stackAs?: number | null, until: number, tail?: ValuedTail | null,
 *   fx?: string | number | null }} ValuedTail
 * applyStatus's options (see there).
 * @typedef {{ duration?: number | null, source?: Unit | null, value?: number, force?: boolean, refresh?: string,
 *   point?: unknown, resistApplied?: boolean, stackAs?: number, reenter?: boolean, fxTag?: string | number | null, k?: import('../damage.js').SoundKeys | null,
 *   ignoreSelect?: boolean, buff?: Partial<Buff> }} StatusOpts
 */
import { COLD_FREEZE_DURATION, LEVITATE_HALF_WEIGHT, RESIST_DEFAULT } from '../constants.js';
import { autoPriority, makeBuff, STATUS, RESIST_STATUSES } from '../buffs.js';
import { palsyBuff } from '../damage.js';
import { evadesGround, outOfCategory } from '../targeting.js';
import { stampFear } from '../fear.js';

/** Buffs of the global buffs (bonds, items, 特质, bands, 临界 relics' own): clearAllBuffs leaves them to rejoinGlobalBuffs. (A relic's lasting ones are `persist`; its timed ones end, and those that start with the global buff come back.) */
const GLOBAL_BUFF = /^(bond|item|gar|band|ascln):/;
/** … but these: plain buffs a global buff made, which end with the rest — the 不死 a 坚固维式重锤 opened, the ATK 卡莱莎's 食腐之蝶 gave (act1autochess_band15_buff[attr], not durable). */
const MADE_BY_GLOBAL = new Set(['item:hammer:undying', 'band:band_qalaisa']);

/** The id the client's effect tables know an applier by (snapshot.js unitInfo `spine`). @param {Unit} u @returns {string} */
const artOf = (u) => u.def?.spine ?? u.def?.charId ?? u.defId;
/** Whether two looks are the same buff of the client's: the same tag from the same operator or enemy. @param {{ source: Unit | null, fx: unknown }} a @param {{ source: Unit | null, fx: unknown }} b */
const sameLook = (a, b) => a.fx === b.fx && (a.source === b.source || (!!a.source && !!b.source && artOf(a.source) === artOf(b.source)));

/** The looks buff `b` gives its status. @param {Buff} b @returns {Look[]} */
const ownLooks = (b) => b.looks ?? [{ source: b.source, fx: b.fxTag, left: b.timeLeft }];

/**
 * The looks `unit`'s status `key` has now, each once, in the order of its buffs (`skip`: but for that one's); empty without
 * the status.
 * @param {Unit} unit @param {string} key @param {Buff | null} [skip] @returns {{ looks: Look[], buff: Buff | null }} `buff`: the one whose count is sent
 */
function looksOf(unit, key, skip = null) {
  /** @type {Look[]} */
  const looks = [];
  /** @type {Buff | null} */
  let buff = null;
  for (const b of /** @type {Buff[]} */ (unit.buffs)) {
    if (b === skip || !(b.visible || b.status) || (b.status ?? b.key) !== key) continue;
    if (!buff || (!(buff.shieldHits > 0) && b.shieldHits > 0)) buff = b;
    for (const l of ownLooks(b)) if (!looks.some((x) => sameLook(x, l))) looks.push(l);
  }
  return { looks, buff };
}

/**
 * What the client needs to draw a status with these looks: [sourceId, info] — the first look's applier and
 * { fx?, n?, max?, mid?, by?, def?, also? }: its `fxTag`; the buff's 护盾 layers or its last sent stack count with the count's
 * bounds (events.js fx 'stacks'); `named`: the applier's art id and, of an enemy, its defId, for a screen that may not have
 * seen it; `also`: the other looks, [sourceId, { fx?, by?, def? }] each, named.
 * @param {Look[]} looks @param {Buff | null} buff @param {boolean} named @returns {[unknown, Record<string, unknown> | null]}
 */
function lookInfo(looks, buff, named) {
  const one = (/** @type {Look} */ l, /** @type {boolean} */ by) => ({
    ...(l.fx != null ? { fx: l.fx } : {}),
    ...(by && l.source ? { by: artOf(l.source), ...(l.source.side === 'enemy' ? { def: l.source.defId } : {}) } : {}),
  });
  const count = buff && buff.shieldHits > 0 ? { n: buff.shieldHits } : buff && buff.shown ? buff.shown : null;
  const info = {
    ...one(looks[0], named), ...count,
    ...(looks.length > 1 ? { also: looks.slice(1).map((l) => [l.source?.id ?? null, one(l, true)]) } : {}),
  };
  return [looks[0].source?.id ?? null, Object.keys(info).length ? info : null];
}

/**
 * ['status', id, key, 1, sourceId?, info?, k?]: the status with every look it has now (lookInfo) — a later one replaces it, so
 * only the last per unit and status counts (battle/runner.js compactHeld); `k`: the sounds the buff starts with (its `k`,
 * damage.js SoundKeys — the client buff's audioSignal). Display only: the golden digests count events by type.
 * @param {Unit} unit @param {string} key @param {Look[]} looks @param {Buff | null} buff @param {Buff['k']} [k]
 */
function statusOnEvent(unit, key, looks, buff, k = null) {
  const [src, info] = lookInfo(looks, buff, looks.length > 1);
  if (k != null) return ['status', unit.id, key, 1, src, info, k];
  return info ? ['status', unit.id, key, 1, src, info] : src != null ? ['status', unit.id, key, 1, src] : ['status', unit.id, key, 1];
}

/**
 * The statuses a unit holds, for a view that heard none of their events (snapshot.js unitInfo `status`): [key, sourceId, info]
 * each, as the 'status' event says them, every applier named; undefined without one.
 * @param {Unit} unit
 */
export function statusesOf(unit) {
  /** @type {[string, unknown, Record<string, unknown> | null][] | undefined} */
  let out;
  /** @type {Set<string>} */
  const seen = new Set();
  for (const b of /** @type {Buff[]} */ (unit.buffs)) {
    if (!(b.visible || b.status)) continue;
    const key = b.status ?? b.key;
    if (seen.has(key)) continue;
    seen.add(key);
    const { looks, buff } = looksOf(unit, key);
    (out ??= []).push([key, ...lookInfo(looks, buff, true)]);
  }
  return out;
}

export class BattleStatus {
  /**
   * @param {Unit | null | undefined} unit @param {Partial<Buff> & { allowDead?: boolean }} b a buff descriptor (makeBuff)
   * @returns {Buff | null}
   * @this {Battle}
   */
  addBuff(unit, b) {
    if (!unit || (!unit.alive && !b.allowDead)) return null;
    // the client's BuffContainer.NewBuff checks the finished buffs first: a buff marked finished ends before the new one
    if (unit._finishedBuffs) this._checkFinishedBuffs(unit);
    const buff = makeBuff(b);
    const list = /** @type {Buff[]} */ (unit.buffs);
    let idx = -1;
    for (let i = 0; i < list.length; i++) if (list[i].key === buff.key) { idx = i; break; }
    if (idx >= 0 && buff.refresh !== 'independent') {
      const old = list[idx];
      switch (buff.refresh) {
        case 'keep':
          return old;
        case 'stack':
          old.stacks = Math.min(old.stacks + buff.stacks, Math.max(old.maxStacks, buff.maxStacks));
          old.maxStacks = Math.max(old.maxStacks, buff.maxStacks);
          old.timeLeft = buff.duration;
          old.duration = buff.duration;
          if (buff.mods) old.mods = buff.mods;
          if (buff.flags) old.flags = buff.flags;
          unit.markDirty();
          return old;
        case 'extend': {
          const had = old.timeLeft;
          old.timeLeft = Math.max(old.timeLeft, buff.duration);
          old.duration = Math.max(old.duration, buff.duration);
          this._addLook(unit, old, buff, had);
          if (buff.mods) { old.mods = buff.mods; old.groupPrio = buff.groupPrio; }
          if (buff.flags) old.flags = buff.flags;
          if (buff.shield > old.shield) old.shield = buff.shield;
          if (buff.shieldHits > old.shieldHits) old.shieldHits = buff.shieldHits;
          unit.markDirty();
          return old;
        }
        default:
          list[idx] = buff;
          unit.markDirty();
          // another of the client's buffs takes the place: its effect with it (the same buff given anew sends nothing)
          if ((buff.visible || buff.status) && (buff.fxTag !== old.fxTag || old.looks)) this._sendStatus(unit, buff.status ?? buff.key);
          return buff;
      }
    }
    if (buff.refresh === 'independent') {
      const same = list.filter((x) => x.key === buff.key);
      if (same.length >= buff.maxStacks) {
        const oldest = same.reduce((a, c) => (a.seq < c.seq ? a : c));
        this._removeBuffAt(unit, list.indexOf(oldest), true);
      }
    }
    // the client's SortedDoubleBufferedBuffList.Add: after the last buff of its event priority or higher (higher first,
    // equal ones in the order gained)
    let at = list.length;
    while (at > 0 && list[at - 1].prio < buff.prio) at--;
    if (at === list.length) list.push(buff); else list.splice(at, 0, buff);
    unit.markDirty();
    if (buff.visible || buff.status) {
      const key = buff.status ?? buff.key;
      const [own] = ownLooks(buff);
      if (!looksOf(unit, key, buff).looks.some((l) => sameLook(l, own))) this._sendStatus(unit, key, buff.k);
    }
    return buff;
  }

  /**
   * `b`, a buff with a status, has just left `unit.buffs`: send its status's looks again if one went with it and the status
   * goes on by another buff. Returns whether it goes on.
   * @param {Unit} unit @param {string} key @param {Buff} b
   * @this {Battle}
   */
  _lookGone(unit, key, b) {
    const { looks } = looksOf(unit, key);
    if (!looks.length) return false;
    if (ownLooks(b).some((l) => !looks.some((x) => sameLook(x, l)))) this._sendStatus(unit, key);
    return true;
  }

  /**
   * Send what the unit's status `key` looks like now (statusOnEvent); `k`: the sounds of the buff that just started.
   * @param {Unit} unit @param {string} key @param {Buff['k']} [k]
   * @this {Battle}
   */
  _sendStatus(unit, key, k = null) {
    const { looks, buff } = looksOf(unit, key);
    if (looks.length) this._ev(statusOnEvent(unit, key, looks, buff, k));
  }

  /**
   * `by`, given while `old` of the same key runs, only prolongs it (refresh 'extend'): one buff here, two in the client when
   * they are different ones there — each with its own effect for its own time. `had`: what `old` had left before.
   * @param {Unit} unit @param {Buff} old @param {Buff} by @param {number} had
   * @this {Battle}
   */
  _addLook(unit, old, by, had) {
    if (!(old.visible || old.status)) return;
    const look = { source: by.source, fx: by.fxTag, left: by.duration };
    if (!old.looks) {
      const first = { source: old.source, fx: old.fxTag, left: had };
      if (sameLook(first, look)) return;
      old.looks = [first];
    }
    const same = old.looks.find((l) => sameLook(l, look));
    if (same) { same.left = Math.max(same.left, look.left); return; }
    old.looks.push(look);
    this._sendStatus(unit, old.status ?? old.key, by.k);
  }

  /**
   * One tick of the looks of a buff that several of the client's buffs stand behind (_addLook): one that ran out goes, the
   * last stays as long as the buff.
   * @param {Unit} unit @param {Buff} b @param {number} dt
   * @this {Battle}
   */
  _tickLooks(unit, b, dt) {
    const looks = /** @type {Look[]} */ (b.looks);
    for (const l of looks) l.left -= dt;
    const on = looks.filter((l) => l.left > 1e-9);
    if (on.length === looks.length || !on.length) return;
    b.looks = on;
    this._sendStatus(unit, b.status ?? b.key);
  }

  /**
   * @param {Unit | null | undefined} unit @param {string | object} keyOrBuff a key, or the buff itself
   * @this {Battle}
   */
  removeBuff(unit, keyOrBuff) {
    if (!unit) return 0;
    // snapshot reverse-order matches; buffs added by callbacks wait (the client's RemoveBuffs marks the same set; SIM.md §3).
    // onRemove can synchronously remove another buff, so locate each survivor in the current list.
    const matches = /** @type {Buff[]} */ (unit.buffs).filter((b) => b === keyOrBuff || b.key === keyOrBuff).reverse();
    let n = 0;
    for (const b of matches) {
      const i = unit.buffs.indexOf(b);
      if (i >= 0) { this._removeBuffAt(unit, i, true); n++; }
    }
    return n;
  }

  /**
   * Mark the matching buffs finished — the official client's `Buff.MarkFinish`, all that `Nodes.FinishBuffsById`,
   * `Nodes.FinishBuff` and `BuffContainer.RemoveBuffs` do. A marked buff is off at once: out of `unit.buffs`, so its mods,
   * flags and findBuff go with it (the client's MarkFinish turns the buff off — `Buff._UpdateIsEnabledIfNotFinished` →
   * `OnDisable` takes its attribute modifiers away; a finished buff ticks and counts nothing more). Its finish — the status
   * end and `onRemove`, the client's ON_BUFF_FINISH — waits for the unit's next buff check (_checkFinishedBuffs). On a unit
   * already off the field it ends at once (nothing would check it). Returns how many it marked. `removeBuff` stays the
   * immediate end (the client's `Clear` at the owner's finish, and every caller not yet moved here: docs/rules/sim.md
   * 「버프 끝 표시와 다음 버프 검사」).
   * @param {Unit | null | undefined} unit @param {string | object} keyOrBuff a key, or the buff itself
   * @this {Battle}
   */
  finishBuff(unit, keyOrBuff) {
    if (!unit) return 0;
    const list = /** @type {Buff[]} */ (unit.buffs);
    let n = 0;
    for (let i = list.length - 1; i >= 0; i--) {
      const b = list[i];
      if (b === keyOrBuff || b.key === keyOrBuff) { this._markFinished(unit, i, false); n++; }
    }
    if (n && !unit.alive) this._checkFinishedBuffs(unit);
    return n;
  }

  /**
   * Take buff `i` off `unit` now and queue its finish for the next buff check (finishBuff; `expired`: it ran out in its
   * tick, its finish is `onExpire`).
   * @param {Unit} unit @param {number} i @param {boolean} expired
   * @this {Battle}
   */
  _markFinished(unit, i, expired) {
    const b = /** @type {Buff} */ (unit.buffs[i]);
    unit.buffs.splice(i, 1);
    unit.markDirty();
    (unit._finishedBuffs ??= []).push({ buff: b, expired });
  }

  /**
   * The unit's buff check — the client's `BuffContainer._CheckFinishedBuffs`: every buff marked finished ends now in its
   * list's order walked backwards (`SortedDoubleBufferedBuffList.Add` puts a buff after those of its `onEventPriority` or
   * higher: here the lower `prio` first, equal ones the latest first, by `seq` — a marked buff has left `unit.buffs`),
   * with its status end and its `onRemove` (`onExpire` for one that ran out). Called at the end of the unit's buff tick
   * (`BuffContainer.Tick`), before a new buff on it (`NewBuff`), when it leaves the field (`OnOwnerFinish`:
   * battle/deploy.js _remove) and after every engine event of the unit's buff container (_buffCheck). A finish marked by
   * these callbacks on a buff ahead in the list — one the backward walk has not reached yet — ends in this same check (the
   * client's loop reads `isFinished` as it walks: a `FinishBuffsById` in an ON_BUFF_FINISH graph ends an older buff at
   * once); one on a buff behind, already passed, waits for the next check.
   * @param {Unit} unit
   * @this {Battle}
   */
  _checkFinishedBuffs(unit) {
    const due = unit._finishedBuffs;
    if (!due) return;
    unit._finishedBuffs = null;
    // the list's order walked backwards: the lower event priority first, equal ones the latest first
    const bySeq = (/** @type {{ buff: Buff }} */ x, /** @type {{ buff: Buff }} */ y) => (x.buff.prio - y.buff.prio) || (y.buff.seq - x.buff.seq);
    // `d` stood ahead of `b` in the list (a place the backward walk has not reached yet)
    const ahead = (/** @type {{ buff: Buff }} */ d, /** @type {Buff} */ b) => d.buff.prio > b.prio || (d.buff.prio === b.prio && d.buff.seq < b.seq);
    if (due.length > 1) due.sort(bySeq);
    for (let i = 0; i < due.length; i++) {
      const { buff: b, expired } = due[i];
      if (b.visible || b.status) {   // (the status ends with its last instance: one still waiting here counts)
        const key = b.status ?? b.key, same = (/** @type {Buff} */ x) => (x.status ?? x.key) === key;
        if (!this._lookGone(unit, key, b) && !due.some((d, j) => j > i && same(d.buff))) this._ev(['status', unit.id, key, 0]);
      }
      if (expired) { if (b.onExpire) this._safe(() => /** @type {NonNullable<Buff['onExpire']>} */ (b.onExpire)({ battle: this, unit, buff: b }), 'buff.onExpire', unit); }
      else if (b.onRemove) this._safe(() => /** @type {NonNullable<Buff['onRemove']>} */ (b.onRemove)({ battle: this, unit, buff: b }), 'buff.onRemove', unit);
      // marked by that finish: the older ones still ahead of the walk join it, the newer wait
      const more = /** @type {typeof due | null} */ (unit._finishedBuffs);
      if (more && more.some((d) => ahead(d, b))) {
        const rest = more.filter((d) => !ahead(d, b));
        unit._finishedBuffs = rest.length ? rest : null;
        const next = due.splice(i + 1).concat(more.filter((d) => ahead(d, b))).sort(bySeq);
        for (const d of next) due.push(d);
      }
    }
  }

  /**
   * An event of `unit`'s buff container: every `BuffContainer.On…` of the client — some 90, the ones this mode reaches
   * being its attacks (OnBeforeAttack, OnAfterAttack), skills (OnSkillStart, OnSkillFinish), the damage it deals or takes
   * (OnCalculateDamage, OnBeingCalculateDamage, OnAfterOutputDamage, OnTakeDamage, OnBeforeTrySetHpZero), element damage
   * (OnTakeEPDamage, OnAfterOutputElementDamage, OnEPBreakStart / Finish), heals (OnApplyingModifier, OnAfterOutputHeal),
   * kills (OnTargetKilled), statuses (OnOwnerAbnormalFlagDirty), blocking (OnOwnerBlockeeChanged), 麻痹 (OnTriggerPalsy)
   * and mode switches (OnUnitSwitchMode) — runs its buffs' graphs for the event and ends with the unit's buff check. The
   * engine calls this after the event's hooks (the kits' graphs) ran: a buff marked finished there, or before, ends now.
   * @param {Unit | null | undefined} unit
   * @this {Battle}
   */
  _buffCheck(unit) {
    if (unit && unit._finishedBuffs) this._checkFinishedBuffs(unit);
  }

  /**
   * @param {Unit} unit @param {number} i @param {boolean} [callRemove]
   * @this {Battle}
   */
  _removeBuffAt(unit, i, callRemove = true) {
    const b = /** @type {Buff[]} */ (unit.buffs)[i];
    if (!b) return;
    unit.buffs.splice(i, 1);
    unit.markDirty();
    if ((b.visible || b.status)) {
      const key = b.status ?? b.key;
      if (!this._lookGone(unit, key, b)) this._ev(['status', unit.id, key, 0]);
    }
    if (callRemove && b.onRemove) this._safe(() => /** @type {NonNullable<Buff['onRemove']>} */ (b.onRemove)({ battle: this, unit, buff: b }), 'buff.onRemove', unit);
  }

  /**
   * The buffs of `unit` as it finishes — the official client's `Entity.OnFinish`: `BuffContainer.OnOwnerFinish` ends with
   * the buff check (the buffs marked finished end first), then `BuffContainer.Clear` finishes every buff left, in the
   * list's order (the enumerator's copy of it, front to back: higher event priority first, equal ones in the order gained),
   * each with its end — `_FinishBuff` → `Buff.OnFinish`, ON_BUFF_FINISH, here the status end and `onRemove` (2026-12-13, 공식
   * 클라에서 확인). A finish that ends another buff still waiting in the walk ends it there, once. `keep`: the buffs that
   * stay (an operator's `persist` buffs — what the client puts on the new character again: battle/deploy.js _remove,
   * battle/tiles.js moveRedeploy); what the finishes add meanwhile and `keep` does not keep goes without an end (`Clear`'s
   * second pass takes the rest away). docs/rules/sim.md 「버프 끝 표시와 다음 버프 검사」 필드를 떠날 때.
   * @param {Unit} unit @param {((b: Buff) => boolean) | null} [keep]
   * @this {Battle}
   */
  _finishAllBuffs(unit, keep = null) {
    if (unit._finishedBuffs) this._checkFinishedBuffs(unit);
    const list = /** @type {Buff[]} */ (unit.buffs);
    if (!list.length) return;
    for (const b of list.slice()) {
      if (keep && keep(b)) continue;
      const i = unit.buffs.indexOf(b);
      if (i >= 0) this._removeBuffAt(unit, i, true);
    }
    const left = /** @type {Buff[]} */ (unit.buffs);
    for (let i = left.length - 1; i >= 0; i--) if (!(keep && keep(left[i]))) this._removeBuffAt(unit, i, false);
  }

  /**
   * The official client's `ClearAllBuffs` node on a unit that stays on the field (烛煌's fall, a 傀儡师's switch animations:
   * `*_switchbegin` / `*_switchend`): `BuffContainer.ClearWithWhiteList` finishes every buff but the listed ones and the
   * durable ones (공식 클라에서 확인). `RallyPoint.SwitchCategory` runs the same, the durable ones too, as a summon first
   * stands up (content/tokens.js standsUp). Here: every timed buff and every status ends, whoever gave it, each with its finish.
   * What stays: `persist` buffs, the buffs of the global buffs (GLOBAL_BUFF — the caller takes those anew with
   * rejoinGlobalBuffs), `keepKeys`, and every lasting buff that is no status — the unit's own talent / trait / module
   * buffs come back in the client with the mode switch and the auras with their 'reborn' event, so no gap is made here.
   * What a global buff made for a unit is a plain buff and ends too (MADE_BY_GLOBAL).
   * docs/rules/sim.md 「블레이즈 디 이그나이팅 스파크 재능 2의 쓰러짐과 일어남」.
   * @param {Unit} unit @param {ReadonlyArray<string> | null} [keepKeys]
   * @this {Battle}
   */
  clearAllBuffs(unit, keepKeys = null) {
    this._finishAllBuffs(unit, (b) => !!b.persist || !!(keepKeys && keepKeys.includes(b.key))
      || (!MADE_BY_GLOBAL.has(b.key) && (GLOBAL_BUFF.test(b.key) || !(b.status || Number.isFinite(b.timeLeft)))));
  }

  /**
   * Unit `u`'s buffs for one tick (BuffContainer.Tick in the unit's own tick, after its state machine: battle/lifecycle.js
   * _tickUnits) — a buff that runs out is marked finished and ends with the others at the tick's end
   * (`_CheckFinishedBuffs`) —, then its natural HP regeneration (Entity._UpdateHpRecovery). A buff added by an onTick
   * handler starts ticking next tick.
   * @param {Unit} u @param {number} dt
   * @this {Battle}
   */
  _tickUnitBuffs(u, dt) {
    if (u.removed) return;
    if (u.buffs.length) {
      // the list as it stood (DoubleBufferedList: the loop walks a copy); the copies are kept for reuse — a handler may
      // tick another unit's buffs meanwhile, hence one per depth
      const depth = ++this._buffTickDepth;
      const pool = this._buffTickCopies;
      const arr = pool[depth - 1] ?? (pool[depth - 1] = []);
      const n0 = u.buffs.length;
      for (let i = 0; i < n0; i++) arr[i] = /** @type {Buff} */ (u.buffs[i]);
      arr.length = n0;
      try {
        this._tickBuffList(u, arr, dt);
      } finally {
        arr.length = 0;
        this._buffTickDepth = depth - 1;
      }
    }
    if (u._finishedBuffs) this._checkFinishedBuffs(u);
    // natural HP regeneration
    if (u.alive && u.deployed && !u.bossPool) {
      const regen = u.s.hpRegen;
      if (regen > 0 && u.hp < u.s.maxHp) {
        u._regenAcc = (u._regenAcc ?? 0) + regen * dt;
        if (u._regenAcc >= 1 || u.hp + u._regenAcc >= u.s.maxHp) {
          this.heal(u, u, u._regenAcc, { self: true, silent: true, regen: true });
          u._regenAcc = 0;
        }
      }
    }
  }

  /**
   * _tickUnitBuffs: one tick of the buffs `arr` (a copy of `u.buffs`), skipping those removed meanwhile.
   * @param {Unit} u @param {Buff[]} arr @param {number} dt
   * @this {Battle}
   */
  _tickBuffList(u, arr, dt) {
    for (const b of arr) {
      if (!u.alive) break;
      if (u.buffs.indexOf(b) < 0) continue;
      if (b.onTick) {
        if (b.interval > 0) {
          b._acc += dt;
          let n = 0;
          while (b._acc >= b.interval - 1e-9 && n++ < 8) {
            b._acc -= b.interval;
            this._safe(() => /** @type {NonNullable<Buff['onTick']>} */ (b.onTick)({ battle: this, unit: u, buff: b, dt: b.interval }), 'buff.onTick', u);
          }
        } else this._safe(() => /** @type {NonNullable<Buff['onTick']>} */ (b.onTick)({ battle: this, unit: u, buff: b, dt }), 'buff.onTick', u);
      }
      if (b.looks) this._tickLooks(u, b, dt);
      if (b.timeLeft !== Infinity) {
        b.timeLeft -= dt;
        if (b.timeLeft <= 1e-9) {
          // Buff.OnTick → DecStackCntOrMarkFinish: marked finished, it ends at the tick's end (_tickUnitBuffs)
          const i = u.buffs.indexOf(b);
          if (i >= 0) this._markFinished(u, i, true);
        }
      }
    }
  }

  /**
   * Apply a catalogue status. opts: { duration, source, value, force, refresh, point, resistApplied, stackAs, reenter } — returns
   * true when applied. Honours enemy immunities (stun/silence/sleep/frozen/levitate/feared) unless `force`. `beforeStatus`
   * handlers may cancel it or change `duration` / `value`. Official rules (buffs.js STATUS): 抵抗 (the `resist` status)
   * shortens the RESIST_STATUSES by its value (default half; applied after `beforeStatus`; `resistApplied` skips that
   * pass — the cold-on-cold 冻结 below already used post-抵抗 lengths). A second 寒冷 while 寒冷 remains applies 冻结 for
   * max(remaining, this cold after 抵抗) (PRTS 术语释义 寒冷 「持续时间取双方之中最高」); on an enemy (友方寒冷) the pair turns into
   * that 冻结 and no 寒冷 is left (「两两一对产生友方冻结」). 浮空 and 缚地 last half as long on units
   * heavier than LEVITATE_HALF_WEIGHT (current massLevel); 冻结's RES cut hits enemies only; 麻痹 adds stacks; "同名效果取最高"
   * statuses (`valued`) keep the strongest value — a weaker application only extends past the stronger one's end (it
   * then resumes); `stackAs` = the value such an application competes with instead of its own (its effect stays
   * `value`): an effect the game stacks as another strength — Raidian S3's 虚弱, PRTS 备注 "在叠加时视为90%（1级~6级）/80%
   * （7级~专精二）…的虚弱（仅影响叠加优先级，不影响实际效果）"; other statuses refresh to the longer duration. 诱导 (`attract`) walks the enemy to `point`
   * ([r, c] or {x, y}; default the source's tile — a new application moves the point); 恐惧 (`fear`) stamps where it
   * was applied and from where (fear.js stampFear: the fan of 恐惧可达地块 its movement uses). A stunned/sleeping operator
   * releases the enemies it blocks; a feared/levitated/unblockable/attracted/sleeping enemy is released by its blocker
   * (沉睡 = 无法行动+无敌+不可阻挡, PRTS 异常效果: the slot frees for the next enemy, the sleeper stays put — DESIGN §24.9).
   * `statusApplied` reports the final duration and `entered` (the target did not carry the status before) — or, with
   * `reenter`, entered anyway: a pulse whose own short status the caller re-applies as a fresh one each time (缇缇 S2's
   * sleep ward, DESIGN §24.8); the buff itself is refreshed as usual.
   * `buff`: the fields of the caller's own buff the status is part of (its `key`, its `interval` / `onTick`): it stands as that
   * one buff, apart from the plain status of the same name ('boss:surge', 【自然涌动】's stun and damage).
   * A unit that is 无敌 and 无法选中 at once (a 重生 in progress, a hovering or 永久无敌 leader part) takes no status from
   * the other side, `force` included — PRTS 无敌 "无法被不同阵营选中": so a status carried by the very hit that knocked an
   * enemy out does not land after its 重生's cleanse (DESIGN §21.4). A ground enemy's status never lands on an airborne
   * 起飞 ally (对地规避: targeting.js evadesGround) unless `opts.ignoreSelect`, and none but its own side's on a unit of entity
   * category TRAP_OR_ITEM, `ignoreSelect` or not (targeting.js outOfCategory).
   * @param {Unit | null | undefined} target @param {string} key @param {StatusOpts} [opts]
   * @this {Battle}
   */
  applyStatus(target, key, opts = {}) {
    if (!target || !target.alive) return false;
    const src = opts.source;
    if (src && src.side && src.side !== target.side && target.s.flags.invulnerable && target.s.flags.untargetable) return false;
    if (!opts.ignoreSelect && target.s.flags.liftoff && evadesGround(src, target)) return false;
    if (outOfCategory(src, target)) return false;   // entity category TRAP_OR_ITEM: no status but its own side's, `ignoreSelect` too
    const tpl = /** @type {Readonly<Record<string, StatusTpl>>} */ (STATUS)[key] || { flags: { [key]: true } };
    let duration = opts.duration == null ? Infinity : Number(opts.duration);
    let value = opts.value;
    if (!(duration > 0)) return false;
    const immune = target.def && target.def.immune;
    if (!opts.force && tpl.immune && immune && immune.has(tpl.immune)) return false;
    if (key === 'sleep' && target.s.flags.nightmare) return false;   // 噩梦 holds the combo immunity SLEEPING (buffs.js STATUS)
    // 浮空 Buff (PRTS 异常效果: "若单位数据上为飞行单位且不持有缚地异常或是持有浮空异常则Buff取消"; 行动方式 "行动类型（数据）为
    // 飞行的单位、以及已持有浮空异常的单位无法被施加浮空Buff"): refused on data flyers (`motion` FLY) that hold no 缚地 and on
    // units already levitated — a hovering 近地悬浮 enemy is WALK in its data, so it can be levitated (no 浮空强化 in this mode)
    if (key === 'levitate' && ((target.motion === 'FLY' && !target.s.flags.groundbind) || target.s.flags.levitate)) return false;
    if (this._hooks.beforeStatus) {
      const c = this.emit('beforeStatus', { source: opts.source ?? null, target, status: key, duration, value, cancel: false });
      if (c.cancel || !target.alive) return false;
      const d = Number(c.duration);
      if (d === Infinity || (Number.isFinite(d) && d > 0)) duration = d;
      else if (Number.isFinite(d) && d <= 0) return false;
      value = c.value;
    }
    // (the client shortens the buff as it runs — the client's `Buff._PreprocessDeltaTime`: dt ÷ max(0.001, 1 − 抵抗) —,
    // the same length as this × (1 − 抵抗) while the 抵抗 stays as it was at the application)
    // A buff's `data.statusTimeAdd` adds to the same attribute (ONE_MINUS_STATUS_RESISTANCE ADDITION — 规程's 驱逐者瓦斯 +1):
    // the time runs dt ÷ (1 − 抵抗 + Σ add), clamped to [0.001, 1000] like the client's attribute
    if (RESIST_STATUSES.has(key) && !opts.resistApplied) {
      const rv = this.resistOf(target), add = this.statusTimeAdd(target);
      if (rv > 0 || add !== 0) duration *= Math.min(1000, Math.max(0.001, 1 - rv + add));
    }
    // 浮空 / 缚地 (ba.levitate, ba.groundbind): "对重量大于3的单位持续时间减半"
    if ((key === 'levitate' || key === 'groundbind') && target.s.massLevel > LEVITATE_HALF_WEIGHT) duration /= 2;
    if (!(duration > 0)) return false;
    if (key === 'cold' && target.findBuff('cold') && !(immune && immune.has('frozen'))) {
      // PRTS 术语释义 寒冷: 友方寒冷 pairs into 冻结, 「持续时间取双方之中最高」. `duration` is this cold after 抵抗;
      // the cold already on the target keeps timeLeft. addBuff refresh 'extend' below sets that cold to the same max.
      // COLD_FREEZE_DURATION is only the fallback when neither side has a duration. resistApplied: that max is already
      // post-抵抗, so the freeze must not be halved again.
      // [ASSUMED] one catalogue cold, so an enemy-applied second cold uses this max too. PRTS states it on the 友方
      // line only (敌方 cold becomes 冻结 when the target already has 敌方 cold or 敌方 冻结).
      const prev = /** @type {Buff} */ (target.findBuff('cold'));
      const spans = [prev.timeLeft, duration].filter((t) => t === Infinity || (Number.isFinite(t) && t > 0));
      const freezeFor = spans.length ? Math.max(...spans) : COLD_FREEZE_DURATION;
      const froze = this.applyStatus(target, 'freeze', {
        duration: freezeFor, source: opts.source, force: opts.force,
        ...(spans.length ? { resistApplied: true } : {}),
      });
      if (!target.alive) return false;
      // 友方寒冷 — every cold on an enemy: the operators', summons', items', the 谢拉格 wind's — "始终需要两两一对产生友方冻结"
      // (PRTS 术语释义 寒冷; 异常效果 COLD "在特定条件下转变为冻结"): the pair BECOMES the 冻结, so neither cold is left and a
      // later single cold on the frozen enemy is a 寒冷 that needs its own partner. Until 0.2.0 the older cold stayed on,
      // extended to the freeze's length, so any cold before it ran out froze again: the 谢拉格 wind alone (every 25 s,
      // 20 + 0.1 × layers s of cold) froze an enemy for the rest of the battle from 51 layers on — wherever it stood —
      // and never below (community reports of 2026-10-06 「谢拉格盟约冰冻时间没有随层数正确成长」, 「…被在无法被任何干员攻击
      // 到的地方永控」). A 敌方 cold (on an operator) keeps the old rule: PRTS 「…施加的敌方寒冷会变为敌方冻结」 names no pairing.
      if (froze && target.side === 'enemy') {
        this.removeBuff(target, 'cold');
        return true;
      }
    }
    const source = opts.source ?? null;
    let entered = true;
    if (opts.reenter !== true) for (const b of /** @type {Buff[]} */ (target.buffs)) if ((b.status ?? b.key) === key) { entered = false; break; }
    if (tpl.palsy) {
      // the stack count goes to the screen (fx 'stacks'): the client's 麻痹 effect changes with it (render/fxstatus.js STACK_FX)
      const was = /** @type {Buff | null} */ (target.findBuff('palsy'))?.stacks ?? 0;
      const pb = this.addBuff(target, { ...palsyBuff(value ?? 1), duration, source });
      if (pb && pb.stacks !== was) this.fx('stacks', { x: target.x, y: target.y, id: target.id, buff: 'palsy', n: pb.stacks });
    } else if (tpl.valued != null && typeof tpl.mods === 'function' && opts.refresh == null) {
      this._applyValuedStatus(target, key, /** @type {ValuedTpl} */ (tpl), duration, value ?? tpl.valued, source, opts.stackAs, opts.fxTag ?? null);
    } else {
      const mods = tpl.enemyOnlyMods && target.side !== 'enemy' ? null : typeof tpl.mods === 'function' ? tpl.mods(value) : (tpl.mods || null);
      const b = this.addBuff(target, { key, duration, refresh: opts.refresh ?? 'extend', mods, flags: tpl.flags || null, status: key, visible: true, source, fxTag: opts.fxTag ?? null, k: opts.k ?? null, ...opts.buff });
      if (tpl.attract && b) this._setAttractPoint(target, b, opts.point ?? value, source);
      // 恐惧: the hit position and the source's position of every application (fear.js — the fan of reachable tiles)
      if (key === 'fear' && b && target.side === 'enemy') stampFear(this, target, b, source);
    }
    const f = tpl.flags;
    if (f && target.side === 'enemy' && (f.levitate || f.unblockable || f.fear || f.sleep)) this._unblock(target);
    if (f && target.side === 'ally' && f.noBlock) this.releaseBlocked(target);
    if (this._hooks.statusApplied) this.emit('statusApplied', { source, target, status: key, duration, value, entered });
    this._buffCheck(target);   // BuffContainer.OnOtherResistableBuffStart / OnOwnerAbnormalFlagDirty
    return true;
  }

  /**
   * 抵抗 of a unit: share of a resisted status's duration removed (0 = none; the `resist` status value, ≤ 0.95).
   * @param {Unit | null | undefined} unit
   * @this {Battle}
   */
  resistOf(unit) {
    if (!unit || !unit.buffs.length) return 0;
    let r = 0;
    for (const b of /** @type {Buff[]} */ (unit.buffs)) {
      if (b.status !== 'resist') continue;
      const v = Number.isFinite(b.data?.value) ? b.data.value : RESIST_DEFAULT;
      if (v > r) r = v;
    }
    return Math.min(0.95, r);
  }

  /**
   * Σ `data.statusTimeAdd` of the unit's buffs (applyStatus: added to its 1 − 抵抗; 0 without any).
   * @param {Unit | null | undefined} unit
   * @this {Battle}
   */
  statusTimeAdd(unit) {
    if (!unit || !unit.buffs.length) return 0;
    let a = 0;
    for (const b of /** @type {Buff[]} */ (unit.buffs)) { const v = b.data && b.data.statusTimeAdd; if (Number.isFinite(v)) a += v; }
    return a;
  }

  /**
   * 诱导 target point of an `attract` status buff (enemy walks there; see ai.js moveAttracted).
   * @param {Unit} target @param {Buff} buff @param {unknown} point [r, c] or {x, y} (or anything else: the source's tile)
   * @param {Unit | null} source
   * @this {Battle}
   */
  _setAttractPoint(target, buff, point, source) {
    let r = null, c = null;
    if (Array.isArray(point) && Number.isFinite(point[0]) && Number.isFinite(point[1])) { r = point[0]; c = point[1]; }
    else if (point && typeof point === 'object' && Number.isFinite(/** @type {{ x: number }} */ (point).x) && Number.isFinite(/** @type {{ y: number }} */ (point).y)) { r = /** @type {{ y: number }} */ (point).y; c = /** @type {{ x: number }} */ (point).x; }
    else if (source && Number.isFinite(source.x) && Number.isFinite(source.y)) { r = source.y; c = source.x; }
    if (r == null) { if (!buff.data.attract) buff.data = { ...buff.data, attract: null }; return; }
    const R = this.rect;
    r = Math.max(R.r0, Math.min(R.r1, Math.round(r)));
    c = Math.max(R.c0, Math.min(R.c1, Math.round(c)));
    buff.data = { ...buff.data, attract: { r, c, pts: null, i: 0, ver: -1 } };
  }

  /**
   * "同名效果取最高" for a content effect that is not a catalogue status (no immunities, 抵抗, `beforeStatus` /
   * `statusApplied` hooks or status icon): ONE instance of `key` per target whatever the number of sources — the
   * strongest `value` applies, a weaker application only extends past the stronger one's end (it then resumes), an
   * equal one refreshes to the longer duration. `mods(value)` builds the buff's mods. The engine's default for two
   * same-named buffs (PRTS 作战机制 "同名buff的默认叠加策略buff只能表现出一个"). `visible`: the buff is shown to the
   * renderer (a 'status' by its key — an official buff effect, render/fxstatus.js KEY_FX), still no status; `fxTag`: its
   * display tag (sent as the status's `fx`; a waiting weaker one resumes with its own); `group`: the override group it shares
   * with other buffs (buffs.js WEAK), its priority there |value|. Returns true when applied.
   * @param {Unit | null | undefined} target
   * @param {string} key
   * @param {{ duration?: number, value?: number, mods?: (v: number) => object, source?: Unit|null, visible?: boolean, fxTag?: string|number|null, group?: string }} [opts]
   *   (`duration`, `value` and `mods` are needed; the parameter's `{}` default only keeps a bare call from throwing)
   * @this {Battle}
   */
  applyStrongest(target, key, { duration, value, mods, source = null, visible = false, fxTag = null, group = undefined } = {}) {
    if (!target || !target.alive || !(Number(duration) > 0) || !Number.isFinite(value) || typeof mods !== 'function') return false;
    // (`value` is finite here: checked above)
    this._applyValuedStatus(target, key, { mods, valued: /** @type {number} */ (value), plain: true, visible: !!visible, group }, Number(duration), /** @type {number} */ (value), source, null, fxTag);
    return true;
  }

  /**
   * "同名效果取最高": keep the strongest value, then resume weaker effects in order of strength at their original expiry times.
   * `buff.data.tail` links the waiting effects, with decreasing strength and increasing expiry times. A
   * `plain` template (applyStrongest) is an ordinary invisible buff, not a status. `stackAs` (finite): the strength this
   * application competes with instead of its value (applyStatus opts.stackAs); kept in `data.stackAs` / the tail.
   * `fxTag` (applyStatus opts.fxTag): the buff's display tag, kept per waiting effect (`fx`) so a resumed one shows its own.
   * @param {Unit} target @param {string} key @param {ValuedTpl} tpl @param {number} duration @param {number} value
   * @param {Unit | null} source @param {number | null} [stackAs] @param {string | number | null} [fxTag]
   * @this {Battle}
   */
  _applyValuedStatus(target, key, tpl, duration, value, source, stackAs = null, fxTag = null) {
    const as = Number.isFinite(stackAs) ? stackAs : null;
    const strength = (/** @type {number} */ v, /** @type {number | null | undefined} */ s = null) => Math.abs(Number.isFinite(s) ? /** @type {number} */ (s) : Number.isFinite(v) ? v : tpl.valued);
    /** @template {Record<string, unknown>} E @param {number} v @param {number | null} s @param {E} extra @returns {{ value: number, stackAs?: number | null } & E} */
    const entry = (v, s, extra) => (Number.isFinite(s) ? { value: v, stackAs: s, ...extra } : { value: v, ...extra });
    const after = (/** @type {ValuedTail | null | undefined} */ tail, /** @type {number} */ until) => {
      while (tail && tail.until <= until) tail = tail.tail;
      return tail || null;
    };
    /** @param {ValuedTail | null | undefined} tail @param {ValuedTail} incoming @returns {ValuedTail} */
    const insertTail = (tail, incoming) => {
      if (!tail) return incoming;
      const diff = strength(incoming.value, incoming.stackAs) - strength(tail.value, tail.stackAs);
      if (diff > 1e-12) return { ...incoming, tail: after(tail, incoming.until) };
      if (diff < -1e-12) {
        if (incoming.until <= tail.until) return tail;
        return { ...tail, tail: insertTail(tail.tail, incoming) };
      }
      // Equal-priority waiting effects keep the longest-lived application's value, including its stackAs.
      const kept = incoming.until > tail.until ? incoming : tail;
      return { ...kept, tail: after(tail.tail, kept.until) };
    };
    const make = (/** @type {number} */ v, /** @type {number} */ dur, /** @type {ValuedTail | null} */ tail, /** @type {number | null | undefined} */ s = null, /** @type {string | number | null} */ fx = null) => ({
      ...(tpl.buff || null),   // extra buff fields of the status (抵抗: the 麻痹 decay tick)
      key, duration: dur, refresh: 'replace', mods: tpl.mods(v), flags: tpl.flags || null, status: tpl.plain ? null : key,
      visible: !tpl.plain || !!tpl.visible, source, fxTag: fx,
      group: tpl.group ?? null, groupPrio: autoPriority(strength(v, s)),   // (an override group shared with other buffs: buffs.js ATK_DOWN)
      data: entry(v, s, { tail }),
      onExpire: (/** @type {{ battle: Battle, unit: Unit, buff: Buff }} */ { battle, unit, buff }) => {
        const t = after(buff.data.tail, battle.time + 1e-6);
        if (t && unit.alive) battle.addBuff(unit, make(t.value, t.until - battle.time, t.tail || null, t.stackAs, t.fx ?? null));
      },
    });
    const old = /** @type {Buff[]} */ (target.buffs).find((b) => b.key === key && (tpl.plain || b.status === key));
    if (!old) { this.addBuff(target, make(value, duration, null, as, fxTag)); return; }
    const oldV = old.data && Number.isFinite(old.data.value) ? old.data.value : tpl.valued;
    const oldAs = old.data && Number.isFinite(old.data.stackAs) ? old.data.stackAs : null;
    const oldEnd = this.time + old.timeLeft, newEnd = this.time + duration;
    const oldTail = old.data && old.data.tail;
    if (strength(value, as) > strength(oldV, oldAs) + 1e-12) {
      // Stronger: take over now, retaining every old effect that can still become active afterwards.
      const tail = after(entry(oldV, oldAs, { until: oldEnd, tail: oldTail, fx: old.fxTag ?? null }), newEnd);
      this.addBuff(target, make(value, duration, tail, as, fxTag));
    } else if (strength(value, as) < strength(oldV, oldAs) - 1e-12) {
      // Weaker: insert among the waiting effects instead of replacing the one with the latest expiry.
      if (newEnd > oldEnd) old.data = { ...old.data, value: oldV, tail: insertTail(oldTail, entry(value, as, { until: newEnd, fx: fxTag })) };
    } else if (duration > old.timeLeft) {
      old.timeLeft = duration;
      old.duration = Math.max(old.duration, duration);
      old.data.tail = after(oldTail, newEnd);
    }
  }

  /**
   * @param {Unit | null | undefined} target @param {string} key
   * @this {Battle}
   */
  removeStatus(target, key) { return this.removeBuff(target, key); }
}
