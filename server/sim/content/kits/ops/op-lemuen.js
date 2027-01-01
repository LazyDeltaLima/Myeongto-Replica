// server/sim/content/kits/ops/op-lemuen.js — 蕾缪安 (char_4193_lemuen) kit, tier 6.
// Conventions of the tier-6 kits: ../shared/tier6.js; kit contract and rules: ../README.md.

import { sortEnemyTargets, canTargetEnemy } from '../../../targeting.js';
import { rotateOffset } from '../../../dir.js';
import { bodyDist, bodyKeys, bodyInRange } from '../../../body.js';
import { num, tbb, live, isElite, hasPower, ANY, bstate } from '../shared/tier6.js';
import { hypot } from '../../../detmath.js';
import { TICK } from '../../../constants.js';
import { attackSearch, effectiveProfile, opShot, performAttack } from '../../../ai.js';
import { attachShot, lifeTurns } from '../../../projectiles.js';
/** @import { KitFns, KitFn, KitSkill } from '../shared/tier1.js' */
/** @import { Battle } from '../../../Battle.js' */
/** @import { Unit } from '../../../units.js' */
/** @import { AttackTurn, Swing } from '../../../units.js' */
/** @typedef {{ e: Unit, t: number, n: number, scale: number | null, swing: Swing | null }} LemuenAim an S2 aim: its enemy, its time, its `ex` steps, the ATK scale of its shot once it is let go, the swing it holds */
/** @typedef {{ e: Unit, x: number, y: number, gone?: boolean }} LemuenLock an S3 lock: its enemy and the mark's spot */

// ------------------------------------------------------------------------------------------------------------------
// 蕾缪安 chess_char_6_01 (神射手) — S3 礼炮·强制追思; 跨境追缉许可; 逃犯引渡手续

/**
 * The sound each attack outside her S1 / S3 starts (charpack Modes/Default/Body/Attack and Modes/S2/Body/M2Attack/Normal: BuffToOwner
 * on ON_SPELL_END of lemuen_attack_end_audio, 0.76 s, whose bank is its ON_BUFF_FINISH).
 * @type {import('../../../damage.js').SoundKeys}
 */
const ATTACK_END = Object.freeze([Object.freeze(/** @type {const} */ (['lemuen:atkend', 0.76]))]);
/**
 * The snipe's: its lemuen_attack_end_audio_s puts the same buff on her for 1 s as it starts, while a bullet is left.
 * @type {import('../../../damage.js').SoundKeys}
 */
const SNIPE_END = Object.freeze([Object.freeze(/** @type {const} */ (['lemuen:atkend', 1]))]);
/** S3 bombardment (official client, docs/rules/sim.md 「투사체가 닿고 멈추는 때」): as the skill ends lemuen_s3_end turns each lock's
 * mark into a projectile_chr_lemuen_s3 whose `hit_interval` is LEMUEN_SHELL_FIRST for the first one and LEMUEN_SHELL_INTERVAL
 * more for each next; it fires its shell after that interval, within its LEMUEN_SHELL_WINDOW s life (PRTS "最多产生33次轰炸"). */
const LEMUEN_SHELL_FIRST = 0.1;
const LEMUEN_SHELL_INTERVAL = 0.3;
const LEMUEN_SHELL_WINDOW = 10;
/** The shell projectile_chr_lemuen_s3_attack does not move: it hits at the end of its `_lifeTime` (`_alwaysReachInTheEnd`). */
const LEMUEN_SHELL_LIFE = 0.25;
/** S2's Aim: the channel's Skill_2_Begin plays out before the shot, which leaves on Skill_2_End's first frame (its OnAttack); the
 * cast is over with that clip (the clips' lengths, data/assets.json; at speed 1: `_timeMode` 2, aim_duration, is longer than both). */
const LEMUEN_AIM_BEGIN = 0.267;
const LEMUEN_AIM_END = 1.2;
const LEMUEN = 'char_4193_lemuen';
/** The Aim child of S2's attack group: the signal of its swing and strike (its sounds, its effects: modes.json talentAtk) and of its projectile (data `shot.skills[1].signals`). */
const AIM = 'Aim';

/** @param {Battle} battle */
function ensureWanted(battle) {
  const S = bstate(battle);
  if (S.wanted) return S.wanted;
  const W = S.wanted = { lemuens: new Set(), sources: new Map(), refreshRanges: new Set() };
  const activeLem = () => [...W.lemuens].filter(live);
  /** Whose mark counts on `e`: of those who marked it the highest damage_scale's, `held` (the one that counts now) among equals. @param {Unit} e @param {Unit | null} held @returns {Unit | null} */
  const giverOf = (e, held) => {
    let best = held && W.sources.get(held)?.marks.has(e) ? held : null;
    for (const [u, s] of W.sources) if (s.marks.has(e) && (!best || u.mem.wantedScale > best.mem.wantedScale)) best = u;
    return best;
  };
  const reconcile = () => {
    for (const e of battle.enemies) {
      const cur = /** @type {ReturnType<typeof battle.addBuff>} */ (e.findBuff('lemuen:wanted')), held = cur?.source ?? null;
      const by = giverOf(e, held);
      if (by === held) continue;
      if (cur) battle.removeBuff(e, 'lemuen:wanted');
      if (!by || !e.alive) continue;
      // `persist`: isDurableBuff, which a 重生 leaves on the enemy (BuffContainer.ClearWithWhiteList)
      battle.addBuff(e, { key: 'lemuen:wanted', visible: true, source: by, persist: true });
      if (!cur) battle.fx('wanted', { x: e.x, y: e.y, id: e.id });
    }
    for (const refresh of W.refreshRanges) refresh();
  };
  // PRTS: the source leaving clears its timers and marks; another on-field Lemuen keeps her own progress.
  battle.on('death', ({ unit }) => {
    if (!W.lemuens.has(unit)) return;
    W.sources.delete(unit);
    reconcile();
  });
  battle.every(0.25, () => {
    const lems = activeLem();
    for (const u of W.sources.keys()) if (!lems.includes(u)) W.sources.delete(u);
    const lat = battle.allyUnits.filter((a) => live(a) && a.kind === 'op' && hasPower(a, 'laterano'));
    for (const u of lems) {
      let state = W.sources.get(u);
      if (!state) W.sources.set(u, state = { time: new WeakMap(), marks: new Set() });
      for (const e of state.marks) if (!e.alive) state.marks.delete(e);
      for (const e of battle.enemies) {
        if (!e.alive || state.marks.has(e) || !isElite(e)) continue;
        // PRTS: starting the timer needs selectability; once attached, only its continuous stay is tested.
        if (e.hidden || !lat.some((a) => a.rangeKeySet && bodyInRange(e, a.rangeKeySet))) { state.time.delete(e); continue; }
        if (!state.time.has(e) && !canTargetEnemy(u, e, ANY)) continue;
        const t = (state.time.get(e) ?? 0) + 0.25;
        state.time.set(e, t);
        if (t >= u.mem.wantedInterval - 1e-9) state.marks.add(e);
      }
    }
    reconcile();
  });
  // the mark is one buff per enemy whose blackboard is the source's with the highest damage_scale (char_lemuen_range_aim:
  // maxStackCnt 1, priorityBBKeys damage_scale); with DEA-X `uniequip_003_lemuen` that blackboard also holds
  // damage_scale_lemuen = damage_scale + damage_scale_add (char_lemuen_laterano_range_e_003 BlackboardAdd), the scale a
  // 蕾缪安's damage takes instead (char_lemuen_range_aim_e_003: FilterId char_4193_lemuen → DamageScale damage_scale_lemuen).
  // ON_TAKE_DAMAGE tests only the source's group tag (CheckCharacterGroupTag MODIFIER_SOURCE laterano) and its DamageScale
  // filters nothing (_filterDamageType / _filterApplyWay / _filterModifierKey off): every damage with a Laterano source
  // counts — attacks, skills, talents, DoT ticks — and 无来源 damage (no source) does not
  battle.on('hit', (ctx) => {
    const s = ctx.source, t = ctx.target;
    if (!s || !t || s.side !== 'ally' || t.side !== 'enemy' || !hasPower(s, 'laterano')) return;
    const best = /** @type {ReturnType<typeof battle.addBuff>} */ (t.findBuff('lemuen:wanted'))?.source;
    if (best && live(best)) ctx.dmg.mul *= s.def?.charId === LEMUEN ? best.mem.wantedScaleSelf : best.mem.wantedScale;
  });
  return W;
}

/** @type {KitFn} */
function lemuen(bb, chess, def) {
  const t0 = tbb(def, 0), t1 = tbb(def, 1), tb = def?.traitBb || {};
  const aim = Math.max(0.05, num(bb['attack@aim_interval'], 0.5));
  const d1 = num(bb['attack@dist_1'], 0.8);
  const d2 = num(bb['attack@dist_2'], num(bb['attack@projectile_range'], 1.5));
  const s1 = num(bb['attack@proj_atk_scale_1'], 1), s2 = num(bb['attack@proj_atk_scale_2'], 1);
  /** @param {Battle} battle @param {Unit} unit @param {LemuenLock[]} locks */
  const pickLock = (battle, unit, locks) => {
    const cands = battle.enemiesInKeys(unit.rangeKeys, unit, unit.profile);
    if (!cands.length) return null;
    sortEnemyTargets(battle, unit, cands, 'lowDef');
    const cnt = (/** @type {Unit} */ e) => locks.reduce((n, L) => n + (L.e === e ? 1 : 0), 0);
    let best = null;
    for (const e of cands) if (!best || cnt(e) < cnt(best)) best = e;
    return best;
  };
  // S3 bombardment (PRTS 蕾缪安 S3 note — the timing is not in the blackboard): after the skill ends ONE shell every
  // LEMUEN_SHELL_INTERVAL s (the first after LEMUEN_SHELL_FIRST), in lock order, on a random point of the square of side 2 × emit_offset (PRTS "边长0.4",
  // emit_offset 0.2) around its lock mark — the locked enemy while it is on the field ("持续追踪锁定目标"), else the spot
  // it left ("锁定标记会留在原地") — landing LEMUEN_SHELL_LIFE s later; each shell hits every enemy within dist_2 once
  // (limited_hit_time 1): proj_atk_scale_1 × ATK within dist_1 of its point, proj_atk_scale_2 × ATK beyond, all with the
  // ATK cached when the skill ended ("缓存攻击力"); at most LEMUEN_SHELL_WINDOW s of shells ("最多产生33次轰炸").
  const spread = Math.max(0, num(bb['attack@emit_offset'], 0.2));
  /** @param {LemuenLock} L */
  const markOf = (L) => {
    const e = L.e;
    if (!L.gone && (!e.alive || !e.hidden)) { L.x = e.x; L.y = e.y; if (!e.alive) L.gone = true; }
    return L;
  };
  /** @param {Battle} battle @param {Unit} unit @param {number} atk @param {number} x @param {number} y */
  const blast = (battle, unit, atk, x, y) => {
    battle.fx('bombard', { x, y, id: unit.id, r: d2, k: 'lemuen:shell' });
    for (const e of battle.foesInColliderRadius(x, y, d2)) {
      if (e.s.flags.untargetable) continue;
      const d = bodyDist(e, x, y);
      battle.dealDamage(unit, e, { amount: atk * (d <= d1 + 1e-9 ? s1 : s2), type: 'phys', isSkill: true, isSplash: true, noCalc: true, tags: ['skill', 'bombard'], k: [] });   // (lemuen_s3_attack: FixedValueDamage)
    }
  };
  /** @param {Battle} battle @param {Unit} unit @param {LemuenLock[]} locks */
  const bombard = (battle, unit, locks) => {
    const atk = unit.s.atk;
    const turns = lifeTurns(LEMUEN_SHELL_LIFE);
    /** @param {number} i */
    const fire = (i) => {
      const L = markOf(locks[i]);
      // the random offset is drawn in her facing frame (the square turns onto itself): a turned board plays alike
      const [oy, ox] = rotateOffset(battle.rng.range(-spread, spread), battle.rng.range(-spread, spread), unit.dir);
      const x = L.x + ox, y = L.y + oy;
      battle.fx('bombardShell', { x, y, id: unit.id, r: d2, t: turns * TICK, i });
      attachShot(battle, unit, { x, y }, null, () => { blast(battle, unit, atk, x, y); }, { turns });
    };
    if (!locks.length) return;
    battle.fx('kitHit', { x: unit.x, y: unit.y, id: unit.id, k: 'lemuen:s3end' });   // the bombardment's start
    // the marks' projectiles are their own: her leaving the field now stops none of them (`_stopWhenSourceInvalid` 0)
    const stop = lifeTurns(LEMUEN_SHELL_WINDOW);
    for (let i = 0; i < locks.length; i++) {
      const at = lifeTurns(LEMUEN_SHELL_FIRST + i * LEMUEN_SHELL_INTERVAL);
      if (at >= stop) break;
      battle.after(at * TICK, () => fire(i));
    }
  };
  // S2 归乡邀约: her attack group (charpack Modes/S2/Body/M2Attack, an AbilityFirstSucceedGroup) casts Aim when a wanted enemy is on
  // the field, else Normal. Only Aim carries the bullet counter (AbilityEventCounter `_countEvent` ON_SPELL_END): Normal spends
  // none, the snipe spends its bullet as it is shot, and an aim cut before that (its enemy gone, a stun) spends none.
  // The aim buff (lemuen_s2_aim_attack) triggers every `interval` s from its start, trig_cnt times: ATK × scale − DEF ≥ the
  // target's HP lets the shot go, else the scale gains ex; aim_duration lets it go too. As the buff ends, let go or cut, the
  // group's cooldown is cleared (UpdateAbilityCoolDown)
  const aimS = {
    main: num(bb['attack@main_atk_scale'], 1), ex: num(bb['attack@ex_atk_scale']), fin: num(bb['attack@fin_atk_scale'], 1),
    iv: Math.max(0.05, num(bb['attack@interval'], 0.25)), steps: Math.floor(num(bb['attack@trig_cnt'], 10)), dur: num(bb['attack@aim_duration'], 2.5),
  };
  // the aim is the S2 mode's Aim ability, a channel of its own clips (Skill_2_Begin → Skill_2_Idle → Skill_2_End) beside its
  // Normal attack (the plain Attack clips): fx 'lemuenAim' { signal: 'aim', on } holds the channel on her model while she aims
  /** @param {Battle} battle @param {Unit} unit */
  const endAim = (battle, unit) => {
    if (unit.mem.lemAim) battle.fx('lemuenAim', { x: unit.x, y: unit.y, id: unit.id, signal: 'aim', on: 0 });
    unit.mem.lemAim = null;
  };
  /** The aim as her attack's turn (ai.js startTurn): its strike comes when onTick lets the shot go. @param {Battle} battle @param {Unit} unit @returns {AttackTurn | null} */
  const aimTurn = (battle, unit) => {
    const skill = unit.skill;
    if (!skill?.active || skill.id !== 'skchr_lemuen_2' || !(skill.ammoLeft > 0) || battle.tickCount < unit.atkSearchAt) return null;
    const cands = battle.enemies.filter((e) => e.alive && !e.hidden && e.findBuff('lemuen:wanted') && canTargetEnemy(unit, e, ANY));
    if (!cands.length) return null;
    attackSearch(battle, unit);
    sortEnemyTargets(battle, unit, cands, 'lowDef');
    /** @type {LemuenAim} */
    const A = { e: cands[0], t: 0, n: 0, scale: null, swing: null };
    return {
      time: { strike: Infinity, action: Infinity },
      start() {
        unit.mem.lemAim = A;
        battle.fx('lock', { x: A.e.x, y: A.e.y, id: A.e.id, src: unit.id });
        battle.fx('lemuenAim', { x: unit.x, y: unit.y, id: unit.id, signal: 'aim', on: 1 });
        // its swing: she turns to its enemy (`_faceToTarget`), its START sound and effects; the strike comes by then at the latest
        battle._ev(['swing', unit.id, Math.round((aimS.dur + TICK) * 1000) / 1000, 'arrow', 0, A.e.id, 0, 0, AIM]);
      },
      strike() {
        const e = A.e;
        if (!e.alive || e.hidden) { endAim(battle, unit); return false; }   // (no target at the spell: the cast ends before it, no bullet)
        unit.castLeft = LEMUEN_AIM_END;
        unit.atkSpellExit = battle.time + LEMUEN_AIM_END;
        // an attack of its own scale, whose projectile holds the ATK it left with (`snipe`: its damage number is forced, local-hud.js)
        const prof = effectiveProfile(unit);
        if (!opShot(unit, e)?.signals?.[AIM]) throw new Error(`${unit.id}: no ${AIM} projectile in her shot record (tools/build-data.mjs opShot signals)`);
        performAttack(battle, unit, { ...prof, atkScale: /** @type {number} */ (A.scale), tags: [...(prof.tags ?? []), 'snipe'] }, [e], {
          noAmmo: true, signal: AIM, k: skill.ammoLeft > 1 ? SNIPE_END : null,
        });
        endAim(battle, unit);   // (after the strike's event: the view ends the cast's loops with the aim)
        if (!skill.active || !(skill.ammoLeft > 0)) return true;
        skill.ammoLeft--;
        battle.emit('ammoUsed', { unit, left: skill.ammoLeft, skill });
        if (skill.active) skill.ammoOut();
        return true;
      },
    };
  };
  /** @type {Record<string, KitSkill>} */
  const skills = {
    // S1 重逢问候: ammo 5, attacks at attack@atk_scale × ATK on one extra target
    skchr_lemuen_1: {
      kind: 'ammo',
      ammo: Math.max(1, Math.floor(num(bb['attack@trigger_time'], 5))),
      attack: { atkScale: num(bb['attack@atk_scale'], 1), strikeK: null },
      targeting: { maxTargets: 2 },
    },
    skchr_lemuen_2: {
      kind: 'ammo',
      ammo: Math.max(1, Math.floor(num(bb['attack@trigger_time'], 6))),
      mods: { aspd: num(bb.attack_speed), atkPct: num(bb.atk) },
      onStart({ battle, unit }) { endAim(battle, unit); },
      onAttack(ctx) { ctx.noAmmo = true; },
      onTick({ battle, unit, dt }) {
        const A = /** @type {LemuenAim | null | undefined} */ (unit.mem.lemAim);
        if (!A) return;
        A.swing ??= unit.swing;
        if (!unit.swing || unit.swing !== A.swing) { endAim(battle, unit); unit.atkCd = 0; return; }   // cut (a stun, 缴械 …)
        if (A.scale == null) {
          if (!A.e.alive || A.e.hidden) {   // (its enemy fell or left: InterruptCharacterAttack)
            endAim(battle, unit);
            unit.swing = null; unit.castLeft = 0; unit.atkCd = 0;
            return;
          }
          let go = false;
          while (!go && A.n < aimS.steps && A.t + 1e-9 >= A.n * aimS.iv) {
            go = unit.s.atk * (aimS.main + aimS.ex * A.n) - A.e.s.def >= A.e.hp;
            if (!go) A.n++;
          }
          A.t += dt;
          if (!go && A.t + 1e-9 < aimS.dur) return;
          A.scale = Math.min(aimS.fin, aimS.main + aimS.ex * A.n);
          unit.atkCd = 0;
        } else A.t += dt;
        // its strike on the next tick (Skill_2_End's first frame), once Skill_2_Begin has played out
        if (A.t + 1e-9 >= LEMUEN_AIM_BEGIN) { A.swing.event = true; A.swing.left = 0; }
      },
      onEnd({ battle, unit }) { endAim(battle, unit); },
    },
  };
  return {
    skills: {
      ...skills,
      // S3 礼炮·强制追思, the lock phase: one lock every aim_interval s on an enemy in her range (the least locked first,
      // then the lowest DEF), one bullet each; the skill ends when the bullets are spent, then bombard. With nothing in
      // range it waits — bullets and locks kept (the marks follow their enemies / stay where they left) — and locks the
      // next enemy that comes at once: an ammo skill has no time limit ("攻击装有5发弹药，打完后结束（可随时停止技能）"; in
      // the client data her S3 lock needs a target and only the spent bullets end the skill buff lemuen_s_3) and the 卫戍协议
      // automation never stops a skill (PRTS 卫戍协议/帮助 技能操作: "通常不会自动关闭技能"). Until 0.2.0 the skill ended at
      // the first lock tick with nothing in range (community report: 「蕾缪安3技能范围里没人好像会自动结束」). Its fx 'lock'
      // carries `hold`: the renderer keeps those reticles up while her skill runs (render/fx/locks.js).
      skchr_lemuen_3: {
        kind: 'ammo',
        ammo: Math.max(1, Math.floor(num(bb['attack@trigger_time'], 5))),
        attack: { noAttack: true },
        onStart({ unit }) { unit.mem.lemLocks = []; unit.mem.lemAcc = aim; },
        onTick({ battle, unit, skill, dt }) {
          const m = unit.mem;
          if (!m.lemLocks) return;
          for (const L of m.lemLocks) markOf(L);
          if (!unit.canAct) return;
          m.lemAcc += dt;
          if (m.lemAcc + 1e-9 < aim) return;
          const e = pickLock(battle, unit, m.lemLocks);
          if (!e) { m.lemAcc = aim; return; }   // nothing to lock: wait, the next lock ready the moment an enemy comes
          m.lemAcc -= aim;
          m.lemLocks.push({ e, x: e.x, y: e.y });
          // `k`: the mark's sound, and the first lock on this enemy puts lemuen_s3_audio_triggered there (UNIQUE, INFINITY: once
          // per enemy, by any 蕾缪安 — UNIQUE adds only to an empty group, INFINITY outlives the skill), whose ON_BUFF_START sounds
          const first = !e.mem.lemuenS3Heard;
          e.mem.lemuenS3Heard = true;
          battle.fx('lock', { x: e.x, y: e.y, id: e.id, src: unit.id, hold: 1, k: first ? ['lemuen:mark', 'lemuen:s3lock'] : 'lemuen:mark' });
          skill.ammoLeft--;
          battle.emit('ammoUsed', { unit, left: skill.ammoLeft, skill });
          if (skill.active && skill.ammoLeft <= 0) skill.end('ammo');
        },
        onEnd({ battle, unit, reason }) {
          // the shells follow one by one after the end (bombard); knocked out / withdrawn mid-lock ('death'): none
          const locks = unit.mem.lemLocks || [];
          unit.mem.lemLocks = null;
          if (reason !== 'death' && unit.alive) bombard(battle, unit, locks);
        },
      },
    },
    // elite module DEA-Y `uniequip_002_lemuen`: "攻击的敌人未被击倒时自身额外获得1点技力"
    trait: {
      strikeK: ATTACK_END,
      attackTurn: aimTurn,
      ...(num(tb.sp) > 0 ? {
        /** @param {Battle} battle @param {Unit} unit @param {Unit} target */
        afterHit(battle, unit, target) { if (target && target.alive && unit.skill && !unit.skill.active) unit.skill.gainSp(num(tb.sp), 'trait'); },
      } : null),
    },
    // elite module DEA-X `uniequip_003_lemuen` (CN 2.8.01): "攻击越远的敌人造成的伤害越高（最高提升15%）" — its hidden talent's
    // lemuen_e_003[tr] runs DamageScaleBaseOnDistance on ON_OUTPUT_DAMAGE, so every damage she deals (attacks, the S2
    // snipe, the S3 shells) is × 1 + damage_scale × (distance − min_dist) / (max_dist − min_dist), clamped to [0, 1], the
    // distance from her to its target (the DEA-X kits' rule: op-cuttle.js, op-fartth.js)
    install: num(tb.damage_scale) > 0 && tb.max_dist != null ? (battle, unit) => {
      const ds = num(tb.damage_scale), lo = num(tb.min_dist, 1), hi = num(tb.max_dist, 4.5);
      battle.on('hit', (c) => {
        if (c.source !== unit || !c.target) return;
        const d = hypot(c.target.x - unit.x, c.target.y - unit.y);
        c.dmg.mul *= 1 + ds * Math.max(0, Math.min(1, (d - lo) / Math.max(1e-6, hi - lo)));
      }, { owner: unit, calc: true });
    } : undefined,
    talents: [
      { install(battle, unit) { // 跨境追缉许可
        unit.mem.wantedInterval = num(t0.interval, 8);
        unit.mem.wantedScale = num(t0.damage_scale, 1);
        unit.mem.wantedScaleSelf = unit.mem.wantedScale + num(t0.damage_scale_add); // DEA-X stage 2+ (see ensureWanted)
        const wanted = ensureWanted(battle);
        wanted.lemuens.add(unit);
        const wantedKeys = () => {
          const keys = [];
          for (const e of battle.enemies) if (e.alive && !e.hidden && e.findBuff('lemuen:wanted')) keys.push(...bodyKeys(e));
          return keys;
        };
        // #428: extra attack range also opens her skill under the existing content-trigger contract.
        unit.skill?.addTriggerRange(() => [{ keys: wantedKeys(), profile: unit.profile }]);
        /** @type {string | null} */
        let sig = null;
        const refresh = () => { // update immediately when the last source leaves, before another attack can run
          const keys = live(unit) ? wantedKeys() : [];
          const s = keys.join(',');
          if (s === sig) return;
          sig = s;
          battle.setExtraRange(unit, keys);
        };
        wanted.refreshRanges.add(refresh);
        battle.on('tick', refresh, { owner: unit });
        battle.on('deploy', ({ unit: u }) => { if (u === unit) { sig = null; refresh(); } }, { owner: unit });
      } },
      { install(battle, unit) { // 逃犯引渡手续
        const iv = num(t1.interval, 20), atk = num(t1.atk), add = Math.floor(num(t1.add_count)), exAdd = Math.floor(num(t1.ex_add_count));
        const ready = () => live(unit) && battle.time - unit.deployedAt >= iv - 1e-6;
        battle.on('deploy', ({ unit: u }) => {
          if (u !== unit) return;
          const seq = unit.deploySeq;
          battle.after(iv, () => {
            if (!live(unit) || unit.deploySeq !== seq) return;
            if (atk) battle.addBuff(unit, { key: 'lemuen:extradition', mods: { atkPct: atk } });
            battle.fx('talent', { x: unit.x, y: unit.y, id: unit.id, name: 'extradition' });
          }, { owner: unit });
        }, { owner: unit });
        battle.on('skillStart', ({ unit: u, skill }) => {
          if (!ready() || !skill || skill.kind !== 'ammo') return;
          if (u === unit) { if (add > 0) skill.addAmmo(add); }
          else if (exAdd > 0 && u.side === 'ally' && u.kind === 'op' && hasPower(u, 'laterano')) skill.addAmmo(exAdd);
        }, { owner: unit });
      } },
    ],
  };
}

/** @type {KitFns} */
export default {
  char_4193_lemuen: lemuen,
};
