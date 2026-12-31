// server/sim/content/kits/ops/op-blaze2.js — 烛煌 (char_1040_blaze2) kit, tier 5.
// Conventions of the tier-5 kits: ../shared/tier5.js; kit contract and rules: ../README.md.

import { COLS, FATAL_PRIO, TICK } from '../../../constants.js';
import { bodyInKeys } from '../../../body.js';
import { leadsGroup } from '../../../buffs.js';
import {
  AURA_IV, AURA_DUR, num, on, talent, traitBb, skillGrid, batPct, mods, selectedId, lazySkills, instantKind,
  skillRange, burstSpUp, elementHit, whileOn, burstDamageUp,
} from '../shared/tier5.js';
import { shotCollider } from '../shared/tier1.js';
/** @import { KitFns } from '../shared/tier1.js' */
/** @import { Battle } from '../../../Battle.js' */
/** @import { Unit } from '../../../units.js' */

/** 烛煌 绝处重燃 "使附近的敌人晕眩" radius (tiles). PRTS 备注: 1.7. */
const NEARBY_RADIUS = 1.7;
/** 烛煌 绝处重燃: 不死 and 无敌 as she goes down (s) — the talent prefab's own blackboard `inv_duration` (buffs blaze2_t_2[undead],
 *  then blaze2_switchbegin[inv]). */
const DOWN_INV = 0.3;
/** 烛煌 绝处重燃: the rise (s) — RebornAnimation casts her Revive_End clip (`_timeMode` 1: its own length, data/assets.json). */
export const REVIVE_END = 0.8;
/** While she is down and rising: the immunities of blaze2_t_2[reborn_state], blaze2_switchbegin and blaze2_back_to_default. */
const DOWN_IMMUNE = new Set(['stun', 'freeze', 'sleep']);
/** The flags of blaze2_switchbegin[inv] and blaze2_back_to_default. */
const INV_FLAGS = { undying: true, invulnerable: true, disarm: true, silence: true, noHeal: true, healFree: true, isolated: true };
/** 烛煌 S3's bolt (its collider's radius is the splash around the target: PRTS 技能3 备注 "攻击溅射半径1.7"). */
const S3_SHOT = 'projectile_chr_blaze2_s3';
/** The client buff of S2's burning tile on an enemy (its slow and its damage), one override key. */
const ON_TILE = 'blaze2_s_2[on_tile]';

/** @type {KitFns} */
export default {
  // ---------------------------------------------------------------------------------------------------------------
  // 烛煌 — S3 众恶的焚场 (ammo): skill range 4-11 (the targets; the DEFAULT cast still needs an enemy in 3-1), ATK +,
  // BAT −1.3 s, "攻击变为群体攻击" = one target + a splash of its bolt's collider radius (1.7) around it (PRTS 备注 "攻击溅射半径1.7",
  // 中点判定 — so the fire reaches past the diamond; it used to hit every enemy inside it instead, community report E1
  // after 0.1.0), +attack@atk_scale ATK elemental damage to every enemy of the attack in a burn burst (main and splash),
  // dealt BEFORE the attack's own damage ("于攻击造成伤害前判定元素爆发并造成元素伤害": a 'hit' hook — so a hit that kills
  // or starts the burst keeps / does not get it); loses 3 % max HP/s; any burn burst on the field refills ammo_recover
  // bullets, never above the skill's ammo ("补充后的弹药数量无法超过上限"). Each landed bolt shows its splash (fx 'splash' r 1.7).
  // T1 熔点引爆: burn burst anywhere → 350 % ATK elemental damage to it + heal 12 % max HP. T2 绝处重燃: downed instead of
  // dying (6000 shield, no attack, no heal, 3 %/s regen) → revives at full HP and stuns nearby enemies.
  // Module (elite): ×damage_scale vs enemies in an element burst.
  // S1 炙手之援 (instant): the operator with the highest max HP in her range carries a fire aura for max_duration s —
  // every `interval` s the enemies within range_radius of it take atk_scale × her ATK arts + element_multiplier × that
  // damage as 灼燃损伤. S2 沸血燎原 (duration): skill range, BAT +0.9 s, ATK +, 3 targets; each attack costs
  // attack@hp_ratio of her max HP and leaves a burning tile under every target: ground enemies on it move −50 % and take
  // atk_scale × ATK arts + element_damage_scale × that as 灼燃损伤 per second (the tiles burn until the skill ends
  // [ASSUMED: no duration in the data]). Module PRI-Y (elite): SP +0.2/s while an enemy in range is in an element burst.
  char_1040_blaze2: (bb, chess, def) => {
    const t0 = talent(chess, 0), t1 = talent(chess, 1), tb = traitBb(chess), tm = talent(chess, -1);
    const sid = selectedId(chess, def);
    const lose = num(bb.lose_hp_scale), s3Splash = shotCollider(def, S3_SHOT, bb).radius;
    /** @param {Battle} battle @param {Unit} unit */
    const burnTiles = (battle, unit) => {
      const tiles = unit.mem.blazeTiles;
      if (!tiles || !tiles.size) return;
      unit.mem.blazeAcc2 = (unit.mem.blazeAcc2 ?? 0) + AURA_IV;
      const dmgTick = unit.mem.blazeAcc2 >= 1 - 1e-9;
      if (dmgTick) unit.mem.blazeAcc2 -= 1;
      // the position's tile, not the 0.1 collider: the client's burning tile is a tile listener (blaze2_s_2[on_tile] /
      // [leave_tile]) fed by the enemy's current tile (Enemy._UpdateCurrentTile → Tile.AddEnemy → OnEntityEnter). The
      // listener's TargetValidator (enemy side, ground, advanced options on, `ignoreTargetFree` off) refuses a TARGET_FREE
      // enemy before [on_tile] — its slow and its damage — is added (BuffToEnemyTileListener._BuffToEnemy →
      // TargetValidator.Validate → TargetOptions._VerifyAdvanced; 공식 클라에서 확인 2026-12-18): 王权号令's pieces
      // lying on a burning tile. [추정·엔진: our one `untargetable` flag stands for TARGET_FREE and ALLY_TARGET_FREE alike, so
      // an enemy that is only ALLY_TARGET_FREE in the client would burn there and is spared here — as critic.js bothSidesAt]
      for (const e of battle.enemies) {
        if (!e.alive || e.hidden || e.isFlying || e.s.flags.untargetable || !bodyInKeys(e, tiles)) continue;
        // blaze2_s_2[on_tile] (its slow [slow] and its damage) has one override key and no independentCharacterSource: of
        // several 烛煌's on one enemy the first is on (equal priorities)
        const b = battle.addBuff(e, { key: `blaze2:ground:${unit.id}`, duration: AURA_DUR, group: ON_TILE, mods: { movePct: num(bb.move_speed) } });
        if (!dmgTick || !b || !leadsGroup(e.buffs, b)) continue;
        const d = battle.dealDamage(unit, e, { amount: unit.s.atk * num(bb.atk_scale), type: 'arts', isSkill: true, tags: ['skill', 'blazeGround'] });
        if (d > 0 && e.alive) battle.dealDamage(unit, e, { type: 'element', element: 'burn', amount: d * num(bb.element_damage_scale), tags: ['skill', 'blazeGround'] });
      }
    };
    return {
      skills: lazySkills({
        skchr_blaze2_1: () => ({
          // cast by its trigger, whose range holds herself: as its SP is full, enemies or none; the ability goes to the ally the
          // trigger found (MAX_HP_DES; `_selectTargetSource` 1, `_selectTargetTiming` 0)
          kind: instantKind(chess, def),
          onStart({ skill }) { skill.castPick = skill.cast?.trig ? skill.trigTarget(skill.cast.trig) : null; },
          onStrike({ battle, unit, skill }) {
            const t = skill.castPick;
            // (the ally it took is gone before the strike: the ability ends there — skills.js strikeNoTarget)
            if (!t?.alive) { skill.strikeNoTarget(); return; }
            const r = num(bb.range_radius, 1.5);
            battle.addBuff(t, {
              key: `blaze2:aid:${unit.id}`, duration: num(bb.max_duration, 20), interval: Math.max(0.1, num(bb.interval, 1)), visible: true, data: { src: unit },
              onTick: ({ unit: x }) => {
                for (const e of battle.foesInRadius(x.x, x.y, r)) {
                  const d = battle.dealDamage(unit, e, { amount: unit.s.atk * num(bb.atk_scale), type: 'arts', isSkill: true, tags: ['skill', 'blazeAid'] });
                  if (d > 0 && e.alive) battle.dealDamage(unit, e, { type: 'element', element: 'burn', amount: d * num(bb.element_multiplier), tags: ['skill', 'blazeAid'] });
                }
              },
            });
            battle.fx('aoe', { x: t.x, y: t.y, id: unit.id, r, skill: 'blaze2Aid' });
          },
        }),
        skchr_blaze2_2: () => ({
          kind: 'duration',
          mods: mods({ atkPct: num(bb.atk), batPct: batPct(bb.base_attack_time, chess) }),
          targeting: skillRange(chess, def, { maxTargets: Math.max(1, num(bb['attack@max_target'], 3)) }),
          // the burning tiles reach the client as 'burnTiles' `cells` [[x, y, 1 on / 0 off]…] (charpack Modes/S2/Body/Talents/3
          // DoTile `_effectSettings` blaze2_skill_02_hit_plot per cast tile, cleared with the ability: render/fx/kitofficial.js)
          attack: {
            onEachHit({ battle, unit, target }) {
              if (!target || target.side !== 'enemy' || !unit.mem.blazeTiles) return;
              const x = Math.round(target.x), y = Math.round(target.y), k = y * COLS + x;
              if (unit.mem.blazeTiles.has(k)) return;
              unit.mem.blazeTiles.add(k);
              battle.fx('burnTiles', { x: unit.x, y: unit.y, id: unit.id, cells: [[x, y, 1]] });
            },
          },
          onStart({ unit }) { unit.mem.blazeTiles = new Set(); unit.mem.blazeAcc2 = 0; },
          // (silent: blaze2_s_2[self_damage]'s DamageViaMaxHpRatio creates no effect — docs/rules/fx.md 「효과 없는 주기적 유실」)
          onAttack({ battle, unit }) { battle.loseHp(unit, unit.s.maxHp * num(bb['attack@hp_ratio']), { silent: true, source: unit }); },
          onEnd({ battle, unit }) {
            const tiles = unit.mem.blazeTiles;
            unit.mem.blazeTiles = null;
            if (tiles?.size) battle.fx('burnTiles', { x: unit.x, y: unit.y, id: unit.id, cells: [...tiles].map((k) => [k % COLS, Math.floor(k / COLS), 0]) });
          },
        }),
        skchr_blaze2_3: () => ({
          kind: 'ammo', ammo: num(bb['attack@trigger_time'], 18),
          mods: mods({ atkPct: num(bb.atk), batPct: batPct(bb.base_attack_time, chess) }),
          targeting: skillGrid(chess, def) ? { rangeGrid: skillGrid(chess, def) } : undefined,
          attack: {
            splashRadius: s3Splash,
            // the fire of each landed bolt (the screen rings splash attacks by sub-profession; 本源术师 is not one): once
            // per attack at the main target / its spot — from the profile it was fired with, so the last bolt too
            onHit({ battle, unit, target, x, y }) {
              battle.fx('splash', { x, y, ...(target && target.alive ? { id: target.id } : {}), src: unit.id, r: s3Splash, element: 'burn' });
            },
          },
          onStart({ unit }) { unit.mem.blazeAcc = 0; },
          onTick({ battle, unit, dt }) {
            if (!(lose > 0)) return;
            unit.mem.blazeAcc = (unit.mem.blazeAcc ?? 0) + dt;
            while (unit.mem.blazeAcc >= 1 && unit.alive) {
              unit.mem.blazeAcc -= 1;
              // (silent: blaze2_s_3[lose_hp]'s DamageViaMaxHpRatio creates no effect; the buff's own blaze2_skill_03_buff_02 lasts)
              battle.loseHp(unit, unit.s.maxHp * lose, { silent: true, source: unit });
            }
          },
        }),
      }),
      talents: [
        { install(battle, unit) { // 熔点引爆
          battle.on('elementBurst', (c) => {
            if (c.element !== 'burn' || !on(unit) || c.target.side !== 'enemy') return;
            elementHit(battle, unit, c.target, unit.s.atk * num(t0.ep_damage_scale), 'blazeMelt', 'burn');
            // (blaze2_t_1's HealViaMaxHpRatio has `_ignoreHealFree`: it reaches her through the 禁疗 of 倒地 too)
            battle.heal(unit, unit, unit.s.maxHp * num(t0.hp_ratio), { self: true, ignoreHealFree: true });
            battle.fx('meltdown', { x: c.target.x, y: c.target.y, id: c.target.id });
          }, { owner: unit });
        } },
        { install(battle, unit) { // 绝处重燃
          battle.on('deploy', (c) => { if (c.unit === unit) unit.mem.downed = unit.mem.rising = false; }, { owner: unit });
          battle.on('beforeStatus', (c) => { if (c.target === unit && unit.mem.downed && DOWN_IMMUNE.has(c.status)) c.cancel = true; }, { owner: unit });
          // downed is a model form (render/units.js FORMS: Revive_Begin, Revive_Idle, Revive_End); a knock-out ends it
          battle.on('death', (c) => { if (c.unit === unit && unit.form === 'downed') unit.form = null; }, { owner: unit });
          battle.on('fatal', (c) => {
            if (c.unit !== unit || unit.mem.downed) return;   // (no 不死 check in blaze2_t_2: she goes down under one too)
            c.prevented = true;
            unit.mem.downed = true;
            if (unit.skill?.active) unit.skill.end('downed');
            battle.releaseBlocked(unit);
            const dep = unit.deploySeq;
            const here = () => unit.alive && unit.deployed && unit.deploySeq === dep && unit.mem.downed;
            // "倒地期间不能攻击": disarm holds the attack loop only — her skills cast outside it (MANUAL S3 by the automatic
            // operations, Skill.autoTrigger; tick rules), so silence holds them too (blaze2_switchbegin: FORCE_DISARMED,
            // HEAL_FREE, SILENCED — no SP_RECOVER_STOPPED and no ClearCharacterSp: her 技力 stays and recovers).
            battle.addBuff(unit, {
              key: 'blaze2:downed', visible: true, shield: num(t1.dynamic), interval: TICK,
              flags: { disarm: true, silence: true, noHeal: true, healFree: true },
              mods: mods({ hpRegenRatio: num(t1.hp_recovery_per_sec_by_max_hp_ratio), blockCnt: -99 }),
              onTick: ({ unit: u }) => {
                if (!here() || u.mem.rising || u.hp < u.s.maxHp - 1e-6) return;
                // full HP (blaze2_t_2[reborn_state][trigger]) casts blaze2[to_default_state]: the stun at once, then her
                // Revive_End clip under blaze2_back_to_default; blaze2_reborn_animation_finish[reverse] ends the state
                // after it (the barrier too) and she takes the global buffs anew
                u.mem.rising = true;
                u.form = null;
                battle.addBuff(u, { key: 'blaze2:rising', flags: INV_FLAGS });
                for (const e of battle.foesInRadius(u.x, u.y, NEARBY_RADIUS)) if (e.alive) battle.applyStatus(e, 'stun', { duration: num(t1.stun), source: u });
                battle.fx('revive', { x: u.x, y: u.y, id: u.id, r: NEARBY_RADIUS, form: null });
                battle.after(REVIVE_END, () => {
                  if (!here()) return;
                  battle.removeBuff(u, 'blaze2:rising');
                  battle.removeBuff(u, 'blaze2:downed');
                  u.mem.downed = u.mem.rising = false;
                  battle.rejoinGlobalBuffs(u);
                }, { owner: u });
              },
            });
            battle.addBuff(unit, { key: 'blaze2:undead', duration: DOWN_INV, flags: { undying: true, invulnerable: true } });
            // blaze2_switchbegin, cast by the lethal hit, comes on once that hit is over (its other savers have answered it):
            // ClearAllBuffs — here every timed buff and every status, whoever gave it; her own lasting buffs and the auras
            // come back in the client (the mode switch, the auras' 'reborn' event) and stay here —, then the global buffs
            // anew, and once more as its [inv] runs out
            battle.after(0, () => {
              if (!here()) return;
              battle.clearAllBuffs(unit, ['blaze2:downed']);   // (the 不死 a 坚固维式重锤 opened on the same hit goes too: a plain buff)
              battle.rejoinGlobalBuffs(unit);
              battle.addBuff(unit, { key: 'blaze2:undead', duration: DOWN_INV, flags: INV_FLAGS, onExpire: () => { if (here()) battle.rejoinGlobalBuffs(unit); } });
            }, { owner: unit });
            unit.form = 'downed';
            battle.fx('downed', { x: unit.x, y: unit.y, id: unit.id, form: 'downed' });
          }, { owner: unit, priority: FATAL_PRIO.talent });
        } },
      ],
      install(battle, unit) {
        burstDamageUp(battle, unit, num(tb.damage_scale));
        burstSpUp(battle, unit, 'blaze2:module', num(tm.sp_recovery_per_sec));
        if (sid === 'skchr_blaze2_2') whileOn(battle, unit, AURA_IV, () => burnTiles(battle, unit));
        if (sid && sid !== 'skchr_blaze2_3') return;
        // S3: each hit of her skill attack (main and splash) on an enemy in a burn burst deals the bonus first (PRTS 备注).
        // Gated on the attack's own isSkill (captured when the bolt was fired), not on the live skill: her bolts land after
        // the last bullet's end('ammo') / an early end (downed), and those still carry it. Only S3 runs here (sid gate).
        battle.on('hit', (c) => {
          const d = c.dmg, t = c.target;
          if (c.source !== unit || !d.isAttack || !d.isSkill || d.cancel) return;
          if (t.side === 'enemy' && t.alive && t.findBuff('burnBurst')) elementHit(battle, unit, t, unit.s.atk * num(bb['attack@atk_scale']), 'blazeBurn', 'burn');
        }, { owner: unit, calc: true }); // blaze2_s_3[additional_damage]: the S3 attack's _activeBuffs
        const maxAmmo = num(bb['attack@trigger_time'], 18);
        battle.on('elementBurst', (c) => { // S3: burn bursts refill ammo, up to the skill's ammo
          const sk = unit.skill;
          if (c.element !== 'burn' || !sk?.active || sk.kind !== 'ammo' || !on(unit)) return;
          const n = Math.min(num(bb.ammo_recover), maxAmmo - sk.ammoLeft);
          if (n > 0) sk.recoverAmmo(n, true);
        }, { owner: unit });
      },
    };
  },
};
