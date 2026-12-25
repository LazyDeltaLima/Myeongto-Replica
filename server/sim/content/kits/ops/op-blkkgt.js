// server/sim/content/kits/ops/op-blkkgt.js — 锏 (char_4116_blkkgt) kit, tier 6.
// Conventions of the tier-6 kits: ../shared/tier6.js; kit contract and rules: ../README.md.

import { PULL_ORIGIN, TICK } from '../../../constants.js';
import { attachShot, stopSteps } from '../../../projectiles.js';
import { sortEnemyTargets, canTargetEnemy } from '../../../targeting.js';
import { num, tbb, parseN, live, ANY, enemiesIn, instantKind } from '../shared/tier6.js';
/** @import { KitFns, KitFn, KitSkill } from '../shared/tier1.js' */
/** @import { Battle } from '../../../Battle.js' */
/** @import { Unit } from '../../../units.js' */

// ------------------------------------------------------------------------------------------------------------------
// 锏 chess_char_6_19 (剑豪) — S3 归于宁静; “天生的武者”; 活着的传奇; module “过往的注脚”

/** @type {KitFn} */
function blkkgt(bb, chess, def) {
  const t0 = tbb(def, 0), t1 = tbb(def, 1), tb = def?.traitBb || {};
  const slashes = Math.max(1, parseN(def?.skill?.description, /总计(\d+)次/, 10));
  const iv = Math.max(0.05, num(bb.d_hit_interval, 0.3)), pullIv = Math.max(0.1, num(bb.p_hit_interval, 1));
  const maxT = Math.max(1, Math.floor(num(bb.max_target, 1)));
  const skillGrid = def?.skill?.rangeGrid?.length ? def.skill.rangeGrid : null;
  // the skill range (x-1): her range while S3 runs — also for the finisher, since onEnd runs before the engine
  // removes the skill's range
  /** @param {Unit} unit */
  const skillKeys = (unit) => unit.rangeKeys || [];
  // (the finisher strikes after the skill's range is gone: `keys` are the ones it had)
  // S3 hits and pulls air units too — PRTS 锏 S3 备注 "※可对空。不会拖拽自身中心半径0.6708范围内的敌人" (her attacks and S1 /
  // S2 stay ground-only: "地面敌人"); the air units of the mode are 静态刚体, so the pull leaves them in place (Battle.pull)
  /** @param {Battle} battle @param {Unit} unit @param {readonly number[]} [keys] */
  const victims = (battle, unit, keys = skillKeys(unit)) => {
    const c = battle.enemiesInKeys(keys, unit, { ...unit.profile, canHitFly: true, groundOnly: false });
    sortEnemyTargets(battle, unit, c, null);
    return c.slice(0, maxT);
  };
  /** @param {Battle} battle @param {Unit} unit @param {number} scale @param {readonly number[]} [keys] @param {Unit[]} [v] its targets @param {string} [k] the HIT it sounds: MultiAttack's Damage ability, EndAttack's projectile */
  const slash = (battle, unit, scale, keys, v = victims(battle, unit, keys), k = 'blkkgt:s3hit') => {
    if (v.length) battle.fx('slash', { x: unit.x, y: unit.y, id: unit.id, n: v.length });
    for (const e of v) battle.dealDamage(unit, e, { amount: unit.s.atk * scale, type: 'phys', isSkill: true, tags: ['skill', 'slash'], k });
  };
  // "持续将敌人中等力度地拖拽至自身中心，之后…较大力地拖拽至自身": the official 力度 − 重量 pulls (PRTS 推与拉: the last one
  // aims at her own tile centre, the others at the usual 拉力起点 half a tile ahead; 急停 0.6708 around her)
  // each pull rides a HarpoonProjectile attached to its target (projectile_chr_blkkgt_s3 / _s3[end]: it reaches the step
  // after it leaves) that lets go as the enemy is there (`_stopAfterPulledBack`) — one already within 0.6708 is not pulled at all
  /** @param {Battle} battle @param {Unit} unit @param {number} force @param {boolean} [last] @param {readonly number[]} [keys] */
  const pull = (battle, unit, force, last = false, keys = skillKeys(unit)) => {
    const foes = enemiesIn(battle, unit, keys);
    if (!last && foes.length) battle.fx('kitHit', { x: unit.x, y: unit.y, id: unit.id, k: 'blkkgt:s3pull', n: foes.length });   // the Pull ability's projectile's HIT
    for (const e of foes) attachShot(battle, unit, e, null, () => { if (e.alive && unit.alive) battle.pullToFront(e, unit, force, { origin: last ? 0 : PULL_ORIGIN, stopThere: true }); });
  };
  /** @type {Record<string, KitSkill>} */
  const skills = {
    // S1 纯粹的武力 (attack SP): the next attack hits up to max_target ground enemies of the 3×3 around her, each twice
    // (her trait) at atk_scale_s1 × ATK
    skchr_blkkgt_1: {
      kind: 'instant',
      attack: { atkScale: num(bb.atk_scale_s1, 1) },
      targeting: { maxTargets: Math.max(1, Math.floor(num(bb.max_target, 5))), ...(skillGrid ? { rangeGrid: skillGrid } : {}) },
    },
    // S2 无声的嘲笑 (attack SP, 2 charges): up to max_target ground enemies of the front skill range take 2 slashes
    // (3 when blocked) of dot_scale × ATK; the talent procs at 100 % meanwhile (skill active + bb.prob)
    skchr_blkkgt_2: {
      kind: instantKind(def),
      onStrike({ battle, unit }) {   // (`_selectTargetTiming` 1)
        const grid = skillGrid || [[0, 0], [0, 1]];
        const c = battle.unitsInGrid(unit, grid, { side: 'enemy' }).filter((e) => !e.isFlying && canTargetEnemy(unit, e, unit.profile));
        sortEnemyTargets(battle, unit, c, null);
        const v = c.slice(0, Math.max(1, Math.floor(num(bb.max_target, 5))));
        const nFree = Math.floor(num(bb['blkkgt_s_2[not_blocked].trig_cnt'], 2)), nBlocked = Math.floor(num(bb['blkkgt_s_2[blocked].trig_cnt'], 3));
        if (v.length) battle.fx('slash', { x: unit.x, y: unit.y, id: unit.id, n: v.length });
        for (const e of v) {
          const n = e.blockedBy ? nBlocked : nFree;
          // blkkgt_s_2[blocked] / [not_blocked]: its effect on the enemy with the first slash (render: the 'dmg' 9th field) — the
          // buff's own effect, on before its first damage: also when that slash is cancelled ('voidHit')
          const moment = e.blockedBy ? 'blkkgt_s_2[blocked]' : 'blkkgt_s_2[not_blocked]';
          for (let i = 0; i < n && e.alive; i++) battle.dealDamage(unit, e, { amount: unit.s.atk * num(bb.dot_scale, 1), type: 'phys', isSkill: true, tags: ['skill', 'slash'], ...(i ? {} : { moment, momentOnVoid: true }) });
        }
      },
    },
  };
  // module 新合同: trait "攻击时无视敌人70点的防御力"; talent 活着的传奇 "攻击力+8%…地面敌人首次进入自身攻击范围时，使其战栗6秒"
  const penFlat = num(tb.def_penetrate_fixed), legendAtk = num(t1.atk), legendTremble = num(t1.not_combat);
  return {
    skills: {
      ...skills,
      skchr_blkkgt_3: {
        kind: 'duration',
        duration: slashes * iv,
        endHolds: true,   // skchr_blkkgt_3 is the sequence MultiAttack → EndAttack (Skill_3_End): no attack before that clip ends
        ...(skillGrid ? { targeting: { rangeGrid: skillGrid } } : {}),
        attack: { noAttack: true },
        // PRTS 备注 "※多段斩击期间，自身获得无敌，晕眩免疫，冻结免疫": invulnerable while the slashes run (removed in onEnd,
        // before the finisher); stun / freeze refused by her `beforeStatus` hook (install) while `mem.dgb` is set
        onStart({ battle, unit }) {
          unit.mem.dgb = { n: 1, acc: 0, pacc: 0 };
          battle.addBuff(unit, { key: 'blkkgt:slashes', duration: slashes * iv + 1, flags: { invulnerable: true }, visible: true, source: unit });
          slash(battle, unit, num(bb.d_atk_scale, 1));
        },
        onTick({ battle, unit, dt }) {
          const m = unit.mem.dgb;
          if (!m) return;
          m.acc += dt;
          m.pacc += dt;
          while (m.acc + 1e-9 >= iv && m.n < slashes) { m.acc -= iv; m.n++; slash(battle, unit, num(bb.d_atk_scale, 1)); }
          if (m.pacc + 1e-9 >= pullIv) { m.pacc -= pullIv; pull(battle, unit, num(bb.p_force)); }
        },
        onEnd({ battle, unit, skill, reason }) {
          unit.mem.dgb = null;
          battle.removeBuff(unit, 'blkkgt:slashes');
          if (reason === 'death' || !unit.alive) return;
          battle.fx('finale', { x: unit.x, y: unit.y, id: unit.id });
          const keys = [...skillKeys(unit)];
          const strike = () => {
            // EndAttack's hit effect (UberEffectEmitter `_hitEffects`) is cast on each target as it fires, whether its damage then
            // lands or is dodged (AbilityStandard.OnCastOnTarget runs its behaviours after the damage either way): the view
            // gets the targets, not the damage
            const v = victims(battle, unit, keys);
            skill.castHit('end', v.map((e) => e.id));
            unit.mem.dgbFinale = true; // the finisher is part of the skill (talent at 100 %, module +10 %)
            try { slash(battle, unit, num(bb.e_atk_scale_end, 1), keys, v, 'blkkgt:s3end'); } finally { unit.mem.dgbFinale = false; }
            pull(battle, unit, num(bb.e_force), true, keys);
          };
          // EndAttack strikes on Skill_3_End's OnAttack (`_selectTargetTiming` 1); a stun meanwhile ends the Skill state and loses it
          // (skillStateUntil 0, set in her own tick: one that came after it cuts nothing before the next)
          const t = reason === 'duration' && skill.cast?.dur > 0 ? skill.castTiming() : null;
          if (!t || !(t.strike > 0)) { strike(); return; }
          const seq = unit.deploySeq;
          battle.after(t.event ? t.strike - 1e-9 : stopSteps(t.strike) * TICK, () => {
            if (unit.alive && unit.deploySeq === seq && /** @type {number} */ (unit.skillStateUntil) > battle.time - 1e-9) strike();
          }, { owner: unit, coroutine: true, ...(t.event ? { late: true } : null) });
        },
      },
    },
    install(battle, unit) {
      if (penFlat > 0 || legendAtk) battle.addBuff(unit, { key: 'blkkgt:contract', mods: { defIgnoreFlat: penFlat, atkPct: legendAtk }, persist: true, allowDead: true });
      // S3 slashes: 晕眩免疫, 冻结免疫 (PRTS 备注)
      battle.on('beforeStatus', (c) => {
        if (c.target === unit && unit.mem.dgb && (c.status === 'stun' || c.status === 'freeze')) c.cancel = true;
      }, { owner: unit });
      if (legendTremble > 0) {
        const seen = new WeakSet();
        battle.on('tick', () => {
          if (!live(unit)) return;
          for (const e of battle.enemiesInKeys(unit.rangeKeys, unit, ANY)) {
            if (e.isFlying || seen.has(e)) continue;
            seen.add(e);
            battle.applyStatus(e, 'tremble', { duration: legendTremble, source: unit });
          }
        }, { owner: unit });
      }
    },
    talents: [
      { install(battle, unit) { // 活着的传奇 → “天生的武者” → module (skill damage +10 %)
        const prob = num(t0.prob), sc = num(t0.atk_scale, 1), tr = num(t0.not_combat), pen = num(t1.def_penetrate), skillMul = num(tb.damage_scale, 1);
        battle.on('hit', (ctx) => {
          const t = ctx.target, d = ctx.dmg;
          if (ctx.source !== unit || !t || t.side !== 'enemy' || d.type === 'element' || d.noCalc) return;
          if (pen > 0 && t.findBuff('tremble')) d.defIgnorePct += pen;
          const p = unit.skill?.active || unit.mem.dgbFinale ? num(bb.prob, prob) : prob;
          if (p > 0 && (p >= 1 || battle.rng() < p)) {
            d.amount *= sc;
            d.lpExpectDiv = (d.lpExpectDiv || 1) * sc; // local patch: the proc's ATK rise is not in the expected damage (red numbers, local-hud.js)
            if (tr > 0 && t.alive) battle.applyStatus(t, 'tremble', { duration: tr, source: unit });
          }
          if (skillMul > 1 && d.isSkill) d.mul *= skillMul;
        }, { owner: unit, calc: true }); // blkkgt_t_1 / blkkgt_t_2 ON_CALCULATE_DAMAGE
      } },
    ],
  };
}

/** @type {KitFns} */
export default {
  char_4116_blkkgt: blkkgt,
};
