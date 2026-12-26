// server/sim/content/kits/ops/op-rosmon.js — 迷迭香 (char_391_rosmon) kit, tier 6.
// Conventions of the tier-6 kits: ../shared/tier6.js; kit contract and rules: ../README.md.

import { sortEnemyTargets } from '../../../targeting.js';
import { summonToken } from '../../tokens.js';
import { betterEnemyTiles, summonTiles, onDamagedOrVoid, shotCollider } from '../shared/tier1.js';
import { randomAura } from '../shared/tier3.js';
import { num, tbb, opsOf, selectedSkill, batOf } from '../shared/tier6.js';
/** @import { KitFns, KitFn, KitSkill } from '../shared/tier1.js' */
/** @import { Unit } from '../../../units.js' */
/** @import { Profile } from '../../../professions.js' */

// ------------------------------------------------------------------------------------------------------------------
// 迷迭香 chess_char_6_12 (投掷手) — S2 末梢阻断; 歼灭战装备; 感知稳定

/** S2 末梢阻断 "溅射范围扩大": its projectile's CircleCollider2D `radius` is the splash radius (shotCollider; PRTS 溅射半径一览 1.5). */
const S2_SHOT = 'projectile_chr_rosmon_s2';
/** Tag of the after-shocks fired by S2 attacks (profile `shockTags`): they keep its stun chance after the skill ends. */
const S2_SHOCK = 'rosmon:s2';

/** @type {KitFn} */
function rosmon(bb, chess, def) {
  const t0 = tbb(def, 0), t1 = tbb(def, 1);
  const s2Splash = shotCollider(def, S2_SHOT).radius;
  const sid = selectedSkill(chess, def);
  const prob = num(bb['attack@prob']), stun = num(bb['attack@stun']);
  const gearId = (chess?.tokens || []).find((t) => /rosmon_shield/.test(String(t))) || 'token_10012_rosmon_shield';
  /** @type {Record<string, KitSkill>} */
  const skills = {
    // S1 思维膨大 (attack SP): the next attack also deals extra_atk_scale × ATK arts to every enemy it hits
    skchr_rosmon_1: {
      kind: 'instant',
      attack: {
        onEachHit({ battle, unit, target, kind }) {
          if (!target || !target.alive || (kind !== 'main' && kind !== 'splash')) return;
          battle.dealDamage(unit, target, { amount: unit.s.atk * num(bb.extra_atk_scale, 1), type: 'arts', isSkill: true, tags: ['skill'] });
        },
      },
    },
    // S3 “如你所愿”: base attack time ×0.5 (akdata: 乘算负数), ATK +atk, 2 targets but blocked enemies only (install);
    // up to two 战术装备 on melee tiles of her range, none past the deploy limit (summonToken), the tiles by the prefab's
    // TileSelector (BETTER_ENEMY_WITH_COLLIDER, `_maxNum` 2, ground enemies: tier1 betterEnemyTiles; the token kit: appear stun, blocked enemies DEF −160, lifetime).
    // The group's `summon` spells a frame after the cast, its S3 mode two frames later — one, with no tile to summon on (skills.js onLead)
    skchr_rosmon_3: {
      kind: 'duration',
      mods: { batPct: batOf(bb.base_attack_time, def, true), atkPct: num(bb.atk) },
      targeting: { maxTargets: Math.max(1, Math.floor(num(bb['attack@max_target'], 2))) },
      onLead({ battle, unit }) {
        let n = 0;
        const tiles = betterEnemyTiles(battle, unit, summonTiles(battle, unit), 2, { canHitFly: false });
        if (!tiles.length) return false;
        for (const [r, c] of tiles) if (summonToken(battle, unit, gearId, 'melee', { tile: [r, c] })) n++;
        battle.fx('summon', { x: unit.x, y: unit.y, id: unit.id, n });
      },
    },
  };
  return {
    skills: {
      ...skills,
      skchr_rosmon_2: {
        kind: 'duration',
        mods: { batPct: batOf(bb.base_attack_time, def), atkPct: num(bb.atk) },
        // The S2 mode's shots land 1.2 s after they are fired (projectile_chr_rosmon_s2 and its after-shocks: the client's
        // AttachToTarget reaches only at the end of its life — data `shot.land`), so an attack fired near the end of the skill
        // lands after it: it keeps the S2 splash and after-shocks (ai.js copies the profile it was fired with) and its stun
        // chance (rosmon_s_2[stun] rides on the attack) — the attack ids fired during the skill and the after-shock tag below.
        onStart({ battle, unit }) {
          const p = /** @type {Profile} */ (unit.profile);
          unit.mem.rosSaved = { r: p.splashRadius, n: p.shockTimes, t: p.shockTags };
          p.splashRadius = Math.max(num(p.splashRadius, 0.9), s2Splash);
          p.shockTimes = num(p.shockTimes, 2) + Math.floor(num(bb.add_times));
          p.shockTags = [S2_SHOCK];
          unit.mem.rosS2Ids = [battle._attackSeq + 1, Infinity];
        },
        onEnd({ battle, unit }) {
          const s = unit.mem.rosSaved;
          if (s) { /** @type {Profile} */ (unit.profile).splashRadius = s.r; /** @type {Profile} */ (unit.profile).shockTimes = s.n; /** @type {Profile} */ (unit.profile).shockTags = s.t; }
          unit.mem.rosSaved = null;
          if (unit.mem.rosS2Ids) unit.mem.rosS2Ids[1] = battle._attackSeq;
        },
      },
    },
    install(battle, unit) {
      if (sid !== 'skchr_rosmon_3') return;
      battle.on('beforeAttack', (ctx) => { // "仅选择被阻挡的敌人作为目标"
        if (ctx.attacker !== unit || !unit.skill?.active) return;
        // her range, plus the enemies she blocks herself — always her targets (Battle.blockedTargets, DESIGN §20.3)
        const c = battle.enemiesInKeys(unit.rangeKeys, unit, ctx.profile);
        for (const e of battle.blockedTargets(unit, ctx.profile)) if (!c.includes(e)) c.push(e);
        for (let i = c.length - 1; i >= 0; i--) if (!c[i].blockedBy) c.splice(i, 1);
        sortEnemyTargets(battle, unit, c, ctx.profile?.priority ?? null);
        ctx.targets = c.slice(0, Math.max(1, Math.floor(num(ctx.profile?.maxTargets, 2))));
      }, { owner: unit });
    },
    talents: [
      { install(battle, unit) { // S2: attack & aftershock stun chance
        // rosmon_s_2[stun] is the S2 attack's `_activeBuffs`: put on before its damage, so a dodged or cancelled hit rolls too
        onDamagedOrVoid(battle, unit, (ctx) => {
          if (ctx.source !== unit || !(stun > 0) || !ctx.target.alive || ctx.target.side !== 'enemy') return;
          const w = unit.mem.rosS2Ids, id = ctx.dmg?.attackId;
          const s2Attack = ctx.dmg?.isAttack && w && id >= w[0] && id <= w[1];
          if (!s2Attack && !ctx.dmg?.tags?.includes(S2_SHOCK)) return;
          if (battle.rng() < prob) battle.applyStatus(ctx.target, 'stun', { duration: stun, source: unit });
        });
      } },
      { install(battle, unit) { // 歼灭战装备
        const v = num(t0.def_penetrate_fixed);
        if (v) battle.addBuff(unit, { key: 'rosmon:pierce', mods: { defIgnoreFlat: v }, persist: true, allowDead: true });
      } },
      { install(battle, unit) { // 感知稳定
        // client char_391_rosmon/Talents/2: a ToggleablePassiveWrapperAbility whose ProfessionCntToggleChecker (professionMask 32
        // = 术师, minCount 1) counts her player's 术师 at each unit born / finish and attaches its RandomAuraAbility while there
        // is at least one: rosmon_t_2 on herself (`_selfOption` INCLUDE) and on one 术师 (of any player: the aura's validator does
        // not check it), a new pick only after her player's last 术师 has gone and one comes back
        const atk = num(t1.atk);
        if (!atk) return;
        const caster = (/** @type {Unit} */ a) => a.def?.profession === 'CASTER';
        randomAura(battle, unit, {
          key: 'rosmon:stable', mods: { atkPct: atk }, self: true, takes: caster,   // (overrideEffectKey rosmon_buff_01_start: render/fxstatus.js KEY_FX)
          active: () => opsOf(battle, unit.ownerId).some(caster),
          onTake: (c) => battle.fx('link', { x: c.x, y: c.y, id: c.id, src: unit.id }),
        });
      } },
    ],
  };
}

/** @type {KitFns} */
export default {
  char_391_rosmon: rosmon,
};
