// server/sim/content/kits/ops/op-sbell2.js — 圣聆初雪 (char_1046_sbell2) kit, tier 6.
// Conventions of the tier-6 kits: ../shared/tier6.js; kit contract and rules: ../README.md.

import { COLS, FATAL_PRIO } from '../../../constants.js';
import { bodyInKeys } from '../../../body.js';
import { num, tbb, moduleBb, live, keyOf, enemiesIn, isTok, instantKind, AROUND8, aura } from '../shared/tier6.js';
import { hypot } from '../../../detmath.js';
import { onDamagedOrVoid } from '../shared/tier1.js';
import { enemyStealthed } from '../../../targeting.js';
/** @import { KitFns, KitFn, KitSkill, KitTalent } from '../shared/tier1.js' */
/** @import { Battle } from '../../../Battle.js' */
/** @import { Unit } from '../../../units.js' */

// ------------------------------------------------------------------------------------------------------------------
// 圣聆初雪 chess_char_6_02 (阵法术师) — S3 群山俯首; 无垠的雪景; 圣山的祝福; module 千分之一的心

/**
 * An enemy holding any of TARGET_FREE (untargetable) · INVINCIBLE · INVISIBLE (隐匿 in effect): sbell2_t1[enemy_enter] /
 * [enemy_character] / [s2_dot] and sbell2_t2[hit_cold] check these three with CheckAbnormalFlags (true on any one) and skip
 * it. 隐匿 is INVISIBLE only while it is in effect: blocked, its stealth buff is toggled off; 反隐 is an abnormal immunity to
 * INVISIBLE, under which Attributes.GetAbnormalFlag reads false — targeting.js enemyStealthed. @param {Unit} e
 */
const snowSpared = (e) => !!(e.s.flags.untargetable || e.s.flags.invulnerable || enemyStealthed(e));

/** S1's snow goes one tile further every this many s (sbell2_s1[snow_forward] `triggerInterval`). */
const SNOW_STEP = 0.25;

/** @type {KitFn} */
function sbell2(bb, chess, def) {
  const t0 = tbb(def, 0), t1 = tbb(def, 1), mod = moduleBb(chess);
  const skillGrid = def?.skill?.rangeGrid?.length ? def.skill.rangeGrid : null;
  const maxL = Math.max(1, Math.floor(num(t0.max_cast_cnt, 5)));
  const iceId = (chess?.tokens || []).find((t) => /icetgt/.test(String(t))) || 'token_10058_sbell2_icetgt';
  /**
   * The snow map's changes since the last 'snow' event (`unit.mem.snowDirty`): the render draws each tile's layers with the
   * client's SnowAccumulation `_effectSettings` (sbell2_ground_01 at 1 layer, _02 at 2–4, _03 at 5; none at 0), so every
   * change — a layer laid or spread, a gate frozen, the first enemy leaving a tile — is sent as `cells` [[x, y, layers,
   * band]…] (band 0 none / 1 _01 / 2 _02 / 3 _03: the one place those layer limits are written, the render reads the band)
   * (maintainer decision 2026-10-16; before, only the talent's layers were announced, as a count).
   * @param {Unit} unit @param {number} k
   */
  const touch = (unit, k) => (unit.mem.snowDirty ||= new Set()).add(k);
  /**
   * The 'snow' event's `k` (2026-10-16): AttachListenerToTileAbility `_HoldCastedEffectOnTile` plays its `_audioSignal`
   * (sbell2_snow_refresh_audio, at her) after each tile effect it creates — a tile's effect band changing (none / _01 / _02 /
   * _03 above), not a tile keeping its prefab nor one emptying. The bands are `unit.mem.snowBand` (cleared by each
   * deployment, as the client clears the effects when she leaves).
   * @param {Battle} battle @param {Unit} unit @param {Record<string, unknown>} [extra]
   */
  const flush = (battle, unit, extra) => {
    const d = unit.mem.snowDirty;
    if (!d?.size) return;
    const bands = (unit.mem.snowBand ||= new Map());
    let made = false;
    const cells = [...d].map((k) => {
      const L = unit.mem.snow.get(k) ?? 0, b = L >= 5 ? 3 : L >= 2 ? 2 : L >= 1 ? 1 : 0;
      if (b && b !== bands.get(k)) made = true;
      if (b) bands.set(k, b); else bands.delete(k);
      return [k % COLS, (k / COLS) | 0, L, b];
    });
    d.clear();
    battle.fx('snow', { x: unit.x, y: unit.y, id: unit.id, ...extra, cells, ...(made ? { k: 'sbell2:snow' } : null) });
  };
  /** Whether snow can lie on a tile (`_CheckTileFitCoverSnow`). @param {Battle} battle @param {Unit} unit @param {number} r @param {number} c */
  const takesSnow = (battle, unit, r, c) => battle.grid.inRect(r, c) && battle.grid.groundPassable(r, c, true)
    // PRTS 备注 "存在自身的该召唤物的地块不会积雪"
    && !battle.allyUnits.some((t) => isTok(t, iceId, unit) && t.alive && t.tileR === r && t.tileC === c);
  /**
   * S1's snow one tile further (Sbell2AttachListenerToTileAbility.MoveManagedS1TileListSnowForward): every snow tile of her range
   * joins the cast's `tiles`, and each tile of these gives the one in front of it (her direction) its own layers, kept where that
   * one has more; the tiles in front join too, so the next step starts from them. All read before any is laid.
   * @param {Battle} battle @param {Unit} unit @param {Set<number>} tiles
   */
  const snowForward = (battle, unit, tiles) => {
    const snow = unit.mem.snow, [fr, fc] = unit.fwd;
    for (const k of unit.rangeKeys || []) if (snow.has(k)) tiles.add(k);
    /** @type {Map<number, number>} */
    const next = new Map(), front = [];
    for (const k of tiles) {
      const r = ((k / COLS) | 0) + fr, c = (k % COLS) + fc;
      if (!takesSnow(battle, unit, r, c)) continue;
      const to = r * COLS + c;
      front.push(to);
      if (snow.has(k)) next.set(to, Math.max(next.get(to) ?? 0, snow.get(k)));
    }
    for (const [k, L] of next) {
      const cur = snow.get(k) ?? 0;
      if (cur >= L) continue;
      snow.set(k, L);
      touch(unit, k);
      if (!cur) (unit.mem.snowFresh ||= new Set()).add(k);
    }
    for (const k of front) tiles.add(k);
    flush(battle, unit);
  };
  /**
   * S2 霜涛覆岭 while it runs (`unit.mem.sbellS2`): a layer landing on a tile already at max snow spreads one layer to
   * a neighbouring ground tile (at most max_cast_tile_count spreads per activation); ground enemies on snow take
   * s2_magic_scale × ATK arts per second; an enemy leaving snow gets `cold` s of 寒冷; "积雪在目标点积累至5层时，使目标点变为
   * 冻结状态": a protection point (the blue gate) reaching max snow turns into the frozen 保护目标 (freezeTile).
   * @param {Battle} battle @param {Unit} unit @param {number} k
   */
  const addSnow = (battle, unit, k) => {
    const snow = unit.mem.snow;
    if (!snow) return false;
    const r = (k / COLS) | 0, c = k % COLS;
    if (!takesSnow(battle, unit, r, c)) return false;
    const S2 = unit.mem.sbellS2;
    const cur = snow.get(k) ?? 0;
    // a protection point already at max snow (its freeze waited for her other token to go) freezes on its next layer
    if (S2 && cur >= maxL && freezeTile(battle, unit, k)) return true;
    if (cur >= maxL) {
      if (!S2 || S2.spreadLeft <= 0) return false;
      // "积雪超过5层时会向周围扩散一层": the thinnest neighbouring ground tile gets the layer
      let best = null, bl = Infinity;
      for (const [dr, dc] of [[0, 1], [1, 0], [0, -1], [-1, 0]]) {
        const nr = r + dr, nc = c + dc;
        if (!battle.grid.inRect(nr, nc) || !battle.grid.groundPassable(nr, nc, true)) continue;
        const L = snow.get(nr * COLS + nc) ?? 0;
        if (L < maxL && L < bl) { bl = L; best = nr * COLS + nc; }
      }
      if (best == null) return false;
      S2.spreadLeft--;
      return addSnow(battle, unit, best);
    }
    snow.set(k, cur + 1);
    touch(unit, k);
    // a tile gaining its first layer: the talent's tick gives the enemies standing on it the entering damage (below)
    if (!cur) (unit.mem.snowFresh ||= new Set()).add(k);
    if (S2 && cur + 1 >= maxL) freezeTile(battle, unit, k);
    return true;
  };
  /**
   * "使目标点变为冻结状态" — PRTS 圣聆初雪 S2 备注: "目标点冻结的实际效果为令圣聆初雪在该地块上召唤一个保护目标（冻结状态）（无视部署
   * 属性），并去除相应地块上的积雪", "可以被'变为冻结状态'的目标点包括常规的保护目标点与促融共竞的保护目标点"; the token's page:
   * "技能发动后于保护目标叠加5层积雪". So only a protection point (a goal tile, glyph E) freezes, whatever its deploy attributes
   * (nobody may stand on a gate): her token icetgt (blocks 3; one at a time, maxDeployCount 1) appears on it and blocks the
   * enemies walking in, and that tile's snow is used up. Until 0.1.3 (community report #32): any free tile a melee
   * operator could stand on froze at max snow, and the gate never did. Returns true when the token appeared.
   * @param {Battle} battle @param {Unit} unit @param {number} k
   */
  const freezeTile = (battle, unit, k) => {
    const r = (k / COLS) | 0, c = k % COLS;
    if (battle.grid.tile(r, c).special !== 'end') return false;
    if (battle.allyUnits.some((t) => isTok(t, iceId, unit) && t.alive)) return false;
    if (battle.isReservedTile(r, c, null, unit)) return false;
    const ice = battle.spawnToken(unit, iceId, r, c);
    if (!ice) return false;
    unit.mem.snow.delete(k);
    touch(unit, k);
    battle.fx('summon', { x: c, y: r, id: ice.id, src: unit.id, token: iceId });
    return true;
  };
  /** @type {KitTalent[]} */
  const talents = [
    { install(battle, unit) { // 无垠的雪景 (+ S2 snow rules)
      const ivN = num(t0.interval, 5.5), ivS = num(bb.interval, ivN);
      const slow = num(t0.move_speed), scale = num(t0.talent_magic_scale);
      const snow = new Map();
      unit.mem.snow = snow;
      const last = new WeakMap();
      let acc = 0, dotAcc = 0;
      const lay = () => {
        let n = 0;
        for (const k of unit.rangeKeys || []) if (addSnow(battle, unit, k)) n++;
        flush(battle, unit, { tiles: n });
      };
      battle.on('deploy', ({ unit: u }) => {
        if (u !== unit) return;
        snow.clear();
        unit.mem.snowDirty?.clear();
        unit.mem.snowBand?.clear();
        unit.mem.snowFresh?.clear();
        acc = 0;
        if (num(t0.first_snow) > 0) lay();
      }, { owner: unit });
      battle.on('tick', ({ dt }) => {
        if (!live(unit)) return;
        acc += dt;
        if (acc + 1e-9 >= (unit.skill && unit.skill.active ? ivS : ivN)) { acc = 0; lay(); }
        if (!snow.size) return;
        const S2 = unit.mem.sbellS2;
        // every snow effect follows the tile of the enemy's position, not its 0.1 collider: the client's snow is a tile
        // listener (sbell2_t1[enemy_enter] / [enemy_leave]) fed by Enemy._UpdateCurrentTile → Tile.AddEnemy / RemoveEnemy
        // (enemy validator: either motion). [enemy_enter] and [enemy_leave] act only on a WALK enemy (CheckMotionMode
        // reads the motion mode) and [enemy_enter] skips a snowSpared one (CheckAbnormalFlags, then IfNot ends the chain):
        // such an enemy takes no damage, no slow (sbell2_t1[move_slow]; its 0.5 s trigger takes the slow away again
        // once the enemy flies or holds a flag) and no S2 dot; leaving, [enemy_leave] clears the tile and gives S2's
        // 寒冷 only to an enemy that held the slow — so neither a flier nor a spared enemy clears the snow.
        // Snow laid under an enemy: a tile that had no snow gets the listeners anew, and attaching one refreshes it —
        // AttachListenerToTileAbility.AttachToTile → BuffToEnemyTileListener.OnRefresh gives every enemy on the tile
        // [enemy_enter] (UNIQUE, so once), the same buff as walking in: damage, slow, S2 dot. A further layer on a tile
        // that has snow refreshes nothing. `fresh` = the tiles that got their first layer since the last tick.
        // (sbell2_t1[enemy_character], the BuffToCharacterTileListener's buff, goes to the Character deployed on the
        // tile when it is on the enemy side — Tile.GetCharacter; this mode has no such unit, so it is not implemented.)
        const fresh = unit.mem.snowFresh;
        for (const e of battle.enemies) {
          if (!e.alive || e.hidden) continue;
          const k = keyOf(e);
          const prev = last.get(e);
          const entered = prev !== k;
          let hadSnow = false;
          if (entered) {
            last.set(e, k);
            hadSnow = prev !== undefined && !e.isFlying && !snowSpared(e) && snow.has(prev);
            if (hadSnow) { snow.delete(prev); touch(unit, prev); } // first enemy leaving clears it
          }
          if (entered || fresh?.has(k)) {
            if (!e.isFlying && snow.has(k) && scale > 0 && !snowSpared(e)) {
              battle.dealDamage(unit, e, { amount: unit.s.atk * scale, type: 'arts', tags: ['talent', 'snow'], moment: 'sbell2_t1[enemy_enter]', k: [] });
              // sbell2_t1[enemy_enter]: PlayAudio sbell2_snow_tile_enter_damage_audio on it after the damage (audio.js kitKeys)
              battle.fx('kitHit', { x: e.x, y: e.y, id: unit.id, k: 'sbell2:enter' });
            }
          }
          // [enemy_leave] gives c2e_cold on leaving a snow tile, whether the next tile has snow or not
          if (S2 && hadSnow && e.alive && S2.cold > 0) battle.applyStatus(e, 'cold', { duration: S2.cold, source: unit });
          const L = snow.get(k);
          if (L && e.alive && slow && !e.isFlying && !snowSpared(e)) battle.addBuff(e, { key: 'sbell2:snow', duration: 0.2, refresh: 'replace', mods: { moveMul: Math.max(0, 1 + slow * L) }, source: unit });
        }
        fresh?.clear();
        flush(battle, unit);
        if (!S2 || !(S2.dot > 0)) { dotAcc = 0; return; }
        dotAcc += dt;
        if (dotAcc + 1e-9 < 1) return;
        dotAcc -= 1;
        let hit = 0;
        for (const e of battle.enemies) {
          if (!e.alive || e.hidden || e.isFlying || snowSpared(e) || !bodyInKeys(e, snow)) continue;
          battle.dealDamage(unit, e, { amount: unit.s.atk * S2.dot, type: 'arts', isSkill: true, tags: ['skill', 'snow'], moment: 'sbell2_t1[s2_dot]', k: [] });
          hit++;
        }
        // sbell2_t1[s2_dot]: PlayAudio sbell2_skill2_dot_audio on each enemy it damages — one event per tick, `n` enemies
        // (audio.js kitKeys; the bank keeps 2 at once)
        if (hit) battle.fx('kitHit', { x: unit.x, y: unit.y, id: unit.id, k: 'sbell2:s2dot', n: hit });
      }, { owner: unit });
    } },
    { install(battle, unit) { // 圣山的祝福
      const cold = num(t1.cold), selfFreeze = num(t1.freeze), eFreeze = num(t1.c2e_freeze), hr = num(t1.hp_ratio, 1);
      battle.on('deploy', ({ unit: u }) => { if (u === unit) unit.mem.blessUsed = false; }, { owner: unit });
      // sbell2_t2[hit_cold] is ON_TAKE_DAMAGE without a FilterDamageModifer: a hit cancelled at her chills its source too;
      // a source holding TARGET_FREE · INVINCIBLE · INVISIBLE is not chilled (CheckAbnormalFlags on MODIFIER_SOURCE)
      onDamagedOrVoid(battle, unit, (ctx) => {
        if (ctx.target !== unit || !(cold > 0) || ctx.type === 'element') return;
        const s = ctx.source;
        if (s && s.side === 'enemy' && s.alive && !snowSpared(s)) battle.applyStatus(s, 'cold', { duration: cold, source: unit });
      });
      battle.on('fatal', (ctx) => {
        if (ctx.unit !== unit || ctx.prevented || unit.mem.blessUsed) return;
        ctx.prevented = true;
        unit.mem.blessUsed = true;
        unit.hp = Math.max(1, unit.s.maxHp * hr);
        if (selfFreeze > 0) battle.applyStatus(unit, 'freeze', { duration: selfFreeze, source: unit, force: true });
        if (eFreeze > 0) for (const e of enemiesIn(battle, unit)) battle.applyStatus(e, 'freeze', { duration: eFreeze, source: unit });
        battle.fx('blessing', { x: unit.x, y: unit.y, id: unit.id, k: 'sbell2:t2' });   // sbell2_t2[heal] PlayAudio, after its heal
      }, { owner: unit, priority: FATAL_PRIO.talent });
    } },
  ];
  if (num(mod.damage_scale) > 0) {
    talents.push({ install(battle, unit) { // module: +3 % damage per enemy in range (max 5)
      const per = num(mod.damage_scale), cap = Math.max(1, Math.floor(num(mod.max_valid_stack_cnt, 5)));
      aura(battle, unit, 0.25, () => {
        const n = Math.min(cap, enemiesIn(battle, unit).length);
        if (n > 0) battle.addBuff(unit, { key: 'sbell2:heart', mods: { dmgDealtMul: 1 + per * n }, duration: 0.4, refresh: 'replace' });
      });
    } });
  }
  /** @type {Record<string, KitSkill>} */
  const skills = {
    // S1 铃音吹雪 (SEARCH trigger, 2 charges): atk_scale × ATK arts + `cold` s of 寒冷 on every enemy in range, pushed
    // (force 1 = 中力) along her direction — PRTS 备注 "固定方向推动（不会因角度过大或距离过近而变化方向与力度），且仅对地面
    // 单位产生推力" (Battle.push fixed, official 力度 − 重量 distance). The snow of her range spreads forward meanwhile, a tile
    // every SNOW_STEP s from the cast's start (≤ trig_cnt tiles): sbell2_s1[snow_forward], a BuffDuringCastingFixed — it stops
    // when the cast is cut
    skchr_sbell2_1: {
      kind: instantKind(def),
      // the data's trigger SEARCH (the 阵法术师 row: "在初始攻击范围内存在敌人时释放技能") = an enemy her attack
      // finds in her initial range (skills.js `_TrySearchTarget`)
      onStart({ battle, unit, skill }) {
        const seq = unit.deploySeq, until = battle.time + skill.castTiming().action, tiles = new Set();
        const n = Math.max(0, Math.floor(num(bb.trig_cnt, 5)));
        let cut = false;
        for (let i = 1; i <= n; i++) battle.after(i * SNOW_STEP, () => {
          cut ||= !live(unit) || unit.deploySeq !== seq || !unit.canAct || /** @type {number} */ (unit.skillStateUntil) < until - 1e-9 ;
          if (!cut) snowForward(battle, unit, tiles);
        }, { owner: unit });
      },
      onStrike({ battle, unit }) {   // (`_selectTargetTiming` 1; with nobody there too, `_allowNoTarget`)
        const [fr, fc] = unit.fwd;
        const force = num(bb.force);
        for (const e of enemiesIn(battle, unit)) {
          if (!e.alive) continue;
          // sbell2_s1[push] is the ability's `_activeBuffs`: its cold and its push come before the damage (a cold that freezes: the
          // damage meets the frozen RES)
          if (num(bb.cold) > 0) battle.applyStatus(e, 'cold', { duration: num(bb.cold), source: unit });
          if (!e.isFlying) battle.push(e, force, { from: unit, dir: { x: fc, y: fr }, fixed: true, keepFace: true });
          battle.dealDamage(unit, e, { amount: unit.s.atk * num(bb.atk_scale, 1), type: 'arts', isSkill: true, tags: ['skill'] });
        }
        battle.fx('frostNova', { x: unit.x, y: unit.y, id: unit.id });
      },
    },
    // S2 霜涛覆岭 (toggle, 持续时间无限): group attacks at attack@atk_scale_s2 × ATK + the S2 snow rules (addSnow / talent)
    skchr_sbell2_2: {
      kind: 'toggle',
      attack: { atkScale: num(bb['attack@atk_scale_s2'], 1) },
      onStart({ unit }) {
        unit.mem.sbellS2 = { spreadLeft: Math.floor(num(bb['talent@max_cast_tile_count'], 20)), dot: num(bb['talent@s2_magic_scale']), cold: num(bb['talent@cold']) };
      },
      onEnd({ battle, unit }) {
        unit.mem.sbellS2 = null;
        for (const t of battle.allyUnits) if (isTok(t, iceId, unit) && t.alive) battle.retreat(t, { reason: 'expired', permanent: true, dying: true });
      },
    },
  };
  return {
    skills: {
      ...skills,
      skchr_sbell2_3: {
        kind: 'duration',
        mods: { atkPct: num(bb.atk), aspd: num(bb.attack_speed), resIgnoreFlat: num(bb.magic_resist_penetrate_fixed) },
        ...(skillGrid ? { targeting: { rangeGrid: skillGrid } } : {}),
        attack: { atkScale: num(bb['attack@atk_scale_s3'], 1) },
        onStart({ battle, unit }) { // 立即诱导攻击范围内的所有敌人至自身周围的可达地面，持续 attract_time 秒
          const dur = num(bb.attract_time);
          if (!(dur > 0)) return;
          let n = 0;
          // 诱导 = the engine `attract` status: unblockable, walked (own speed, grid path) to the point, then its route
          // resumes; it runs its full time even if she falls meanwhile
          for (const e of enemiesIn(battle, unit)) {
            if (e.isFlying || e.isBoss || !e.alive) continue;
            const goal = lureGoal(battle, unit, e);
            if (goal && battle.applyStatus(e, 'attract', { duration: dur, source: unit, point: goal })) n++;
          }
          battle.fx('lure', { x: unit.x, y: unit.y, id: unit.id, n });
        },
      },
    },
    talents,
  };
}

/** The nearest ground tile around `unit` to `e` ("自身周围的可达地面"), or null. @param {Battle} battle @param {Unit} unit @param {Unit} e */
function lureGoal(battle, unit, e) {
  let goal = null, bd = Infinity;
  for (const [dr, dc] of AROUND8) {
    const r = unit.tileR + dr, c = unit.tileC + dc;
    if (!battle.grid.groundPassable(r, c)) continue;
    const d = hypot(e.x - c, e.y - r);
    if (d < bd - 1e-9) { bd = d; goal = [r, c]; }
  }
  return goal;
}

/** @type {KitFns} */
export default {
  char_1046_sbell2: sbell2,
};
