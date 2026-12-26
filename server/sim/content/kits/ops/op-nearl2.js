// server/sim/content/kits/ops/op-nearl2.js — 耀骑士临光 (char_1014_nearl2) kit, tier 6.
// Conventions of the tier-6 kits: ../shared/tier6.js; kit contract and rules: ../README.md.

import { COLS, FATAL_PRIO } from '../../../constants.js';
import { sortEnemyTargets } from '../../../targeting.js';
import {
  num, tbb, live, hasPower, onDefaultSkill, selectedSkill, N4, bstate, freeTiles, FOUR_WAYS,
} from '../shared/tier6.js';
import { posKey } from '../shared/tier1.js';
/** @import { KitFns, KitFn, KitSkill } from '../shared/tier1.js' */
/** @import { Battle } from '../../../Battle.js' */
/** @import { Unit } from '../../../units.js' */

/** Deploy-order tracker: last op deployed per owner (read before the update by priority-0 deploy handlers). @param {Battle} battle */
function ensureDeployTracker(battle) {
  const S = bstate(battle);
  if (S.lastOp) return S.lastOp;
  S.lastOp = new Map();
  battle.on('deploy', ({ unit }) => {
    if (unit.kind !== 'op') return;
    unit.mem.nearl2After = S.lastOp.get(unit.ownerId) ?? null;   // (the one before her, for S2's start: a frame after the deployment)
    S.lastOp.set(unit.ownerId, unit);
  }, { priority: -100 });
  return S.lastOp;
}

// ------------------------------------------------------------------------------------------------------------------
// 耀骑士临光 chess_char_6_17 (无畏者) — S3 耀阳颔首; 不畏苦暗; 破晓; module 耀阳锋刃

/**
 * The tile S3 puts “耀阳” on (TileSelector NEARL2_SKILL_3, docs/rules/sim.md 「죽음인 퇴장과 조용한 퇴장」): of the free deployable
 * tiles next to her — fences included: the selector asks for a melee tile any motion passes — the one with a ground enemy on
 * it, the best of them in her hatred order (a flyer on such a tile counts for that order too); with none, the tile in front,
 * behind, left, right, the first that is free.
 * @param {Battle} battle @param {Unit} unit
 */
function swordTile(battle, unit) {
  const tiles = freeTiles(battle, unit, FOUR_WAYS, { ground: false });
  const foes = /** @type {Unit[]} */ (sortEnemyTargets(battle, unit, battle.enemiesInKeys(tiles.map(([r, c]) => r * COLS + c), unit, { canHitFly: true }), null));
  const on = (/** @type {number[]} */ [r, c]) => foes.filter((e) => posKey(e) === r * COLS + c);
  const held = tiles.filter((t) => on(t).some((e) => !e.isFlying));
  for (const e of foes) { const t = held.find((x) => on(x).includes(e)); if (t) return t; }
  return tiles[0] ?? null;
}

/** Talent 1's MeleeAttack (and the module's rebornAttack): `_timeMode` 2 with `_cooldown` 0.1 s, no clip and `_waitForAttackEvent` —
 * its targets are taken as it is cast and struck when its time is over, as “耀阳”'s own (content/tokens.js radiantSword). */
const DAWN_WAIT = 0.1;
/** nearl2_s_2[end]: S2's withdraw, ended by the skill's end or by her leaving. */
const END_KEY = 'nearl2:end';

/** @type {KitFn} */
function nearl2(bb, chess, def) {
  const t0 = tbb(def, 0), t1 = tbb(def, 1), tb = def?.traitBb || {};
  const t0Grid = def?.talents?.[0]?.rangeGrid?.length ? def.talents[0].rangeGrid : N4;
  const skillGrid = def?.skill?.rangeGrid?.length ? def.skill.rangeGrid : null;
  const tokId = (chess?.tokens || []).find((t) => /nearl2_sword/.test(String(t))) || 'token_10019_nearl2_sword';
  const isDef = onDefaultSkill(chess), sid = selectedSkill(chess, def);
  /** @type {{ map: Map<string | null, Unit> | null }} */
  /** @type {Record<string, KitSkill>} */
  const skills = {
    // S1 灿焰长刃 (toggle, 持续时间无限): skill range, ATK / ASPD +
    skchr_nearl2_1: {
      kind: 'toggle',
      mods: { atkPct: num(bb.atk), aspd: num(bb.attack_speed) },
      ...(skillGrid ? { targeting: { rangeGrid: skillGrid } } : {}),
    },
    // S2 逐夜烁光 (passive, ON_DEPLOY): for the skill duration after each deployment ATK +atk and `times` 护盾 layers
    // (whole hits negated); then she withdraws and this redeploy time is ×respawn_time (×1 when the operator deployed
    // right before her is 【卡西米尔】)
    skchr_nearl2_2: {
      kind: 'duration', activateOnDeploy: true, duration: num(def?.skill?.duration, 22), spCost: 0, spType: 'none', trigger: 'NEVER',
      mods: { atkPct: num(bb.atk) },
      onStart({ battle, unit, skill }) {
        const dur = num(skill.duration, num(def?.skill?.duration, 22));
        if (!(dur > 0)) return;
        const prev = unit.mem.nearl2After;
        unit.mem.nearl2Combo = !!prev && prev !== unit && hasPower(prev, 'kazimierz');
        const hits = Math.floor(num(bb.times));
        if (hits > 0) battle.addBuff(unit, { key: 'nearl2:shield', shieldHits: hits, duration: dur, visible: true });
        battle.addBuff(unit, { key: END_KEY, onRemove: ({ battle: b, unit: u }) => withdrawEnd(b, u) });   // nearl2_s_2[end]
      },
      // The withdraw is nearl2_s_2[withdraw] (or [withdraw][combo]), made at her deployment by the skill's extra ability
      // (OccupyZero `nearl2_s_2[end]`, attached by BasicSkill.OnBorn before AppearSkill casts the skill buff): older than
      // nearl2_s_2, so the skill buff's end marks it and it ends in that same buff check — at the skill's end, here the
      // skill end's (OnSkillFinish). Its end (ON_BUFF_FINISH, withdrawEnd) is a card buff and then the Withdraw; leaving
      // the field before that (a knock-out) ends it too (Entity.OnFinish → BuffContainer.Clear: battle/deploy.js _remove),
      // so the card buff also lengthens that redeploy (docs/rules/sim.md 「버프 끝 표시와 다음 버프 검사」)
      onEnd({ battle, unit, reason }) {
        battle.removeBuff(unit, 'nearl2:shield');
        if (reason === 'duration') battle.finishBuff(unit, END_KEY);
      },
    },
  };
  /** nearl2_s_2[end]'s finish: the card buff (CreateCardBuff UNTIL_NEXT_SPAWN, the ratio respawn_time — read as the
   * redeploy timer starts, battle/deploy.js _remove; gone at her next deployment), then, on the field, the Withdraw.
   * @param {Battle} battle @param {Unit} unit */
  const withdrawEnd = (battle, unit) => {
    const combo = unit.mem.nearl2Combo;
    const mul = combo ? num(bb['nearl2_s_2[withdraw][combo].respawn_time'], 1) : num(bb.respawn_time, 1);
    if (mul !== 1) battle.addBuff(unit, { key: 'nearl2:respawn', mods: { redeployMul: Math.max(0, mul) }, persist: true, allowDead: true });
    if (!live(unit)) return;
    battle.retreat(unit, { reason: 'retreat', dying: true });
    battle.fx('disappear', { x: unit.x, y: unit.y, id: unit.id, combo });
  };
  // module “骑士家族”: "被击倒时不撤退且回复所有生命但生命上限-60%，攻击速度+30（单次部署只触发1次）" and 不畏苦暗
  // "部署时及首次被击倒时…" (the burst again)
  const standVal = num(tb.value), standAs = num(tb.attack_speed), standHp = num(tb.hp_ratio, 1);
  return {
    skills: {
      ...skills,
      skchr_nearl2_3: {
        kind: 'duration',
        mods: { atkPct: num(bb.atk), defPct: num(bb.def) },
        ...(skillGrid ? { targeting: { rangeGrid: skillGrid } } : {}),
        onStart({ battle, unit, skill }) {
          // the appear burst is the token's own skill (content/tokens.js radiantSword): no free tile, no “耀阳” and no burst
          const tile = swordTile(battle, unit);
          const sword = tile ? battle.spawnToken(unit, tokId, tile[0], tile[1], { duration: skill.timeLeft }) : null;
          unit.mem.sun = sword;
          if (sword) battle.fx('summon', { x: sword.x, y: sword.y, id: sword.id, src: unit.id });
        },
        onEnd({ battle, unit }) {
          const s = unit.mem.sun;
          unit.mem.sun = null;
          if (s && s.alive) battle.retreat(s, { reason: 'expired', permanent: true, dying: true });
        },
      },
    },
    install(battle, unit) {
      if (sid === 'skchr_nearl2_2') {
        ensureDeployTracker(battle);
        // S2's card buff (UNTIL_NEXT_SPAWN) ends as she is deployed again
        battle.on('deploy', ({ unit: u }) => { if (u === unit) battle.removeBuff(unit, 'nearl2:respawn'); }, { owner: unit });
      }
      if (standVal > 0) {
        battle.on('deploy', ({ unit: u }) => { if (u === unit) unit.mem.nearlStood = false; }, { owner: unit });
        battle.on('fatal', (ctx) => {
          if (ctx.unit !== unit || ctx.prevented || unit.mem.nearlStood) return;
          ctx.prevented = true;
          unit.mem.nearlStood = true;
          battle.addBuff(unit, { key: 'nearl2:stand', mods: { hpMul: Math.max(0.05, 1 - standVal), aspd: standAs }, visible: true });
          unit.hp = Math.max(1, unit.s.maxHp * standHp);
          battle.fx('undying', { x: unit.x, y: unit.y, id: unit.id });
          battle.emit('nearl2:knockdown', { unit });
        }, { owner: unit, priority: FATAL_PRIO.trait });
      }
    },
    trait: num(tb.atk_scale, 1) > 1 ? { calcMul: (b, u, t) => (t.blockedBy ? num(tb.atk_scale, 1) : 1) } : null,
    talents: [
      { install(battle, unit) { // S3: attacks on units blocked by her or 耀阳 deal true damage
        if (!isDef) return;
        battle.on('hit', (ctx) => {
          if (ctx.source !== unit || !unit.skill?.active || !ctx.dmg.isAttack) return;
          const b = ctx.target.blockedBy;
          if (b && (b === unit || b === unit.mem.sun)) ctx.dmg.type = 'true';
        }, { owner: unit, calc: true }); // the skill attack's own damage type
      } },
      { install(battle, unit) { // 不畏苦暗 — the 4 tiles around her, ground enemies only (its selector's `_targetMotion` WALK)
        const last = ensureDeployTracker(battle);
        const sc = num(t0.atk_scale), stun = num(t0.stun);
        // `_activeBuffs` nearl2_t_1[combo] (after a 【卡西米尔】: the same true damage once more), then the stun, then the
        // attack's own damage; the module's burst at stage 3 has the stun before the combo
        /** @param {boolean} combo @param {boolean} [stunFirst] */
        const dawn = (combo, stunFirst = false) => {
          const foes = battle.unitsInGrid(unit, t0Grid, { side: 'enemy' }).filter((e) => !e.isFlying);
          if (foes.length) battle.fx('sunBurst', { x: unit.x, y: unit.y, id: unit.id });
          const seq = unit.deploySeq;
          battle.after(DAWN_WAIT, () => {
            if (!live(unit) || unit.deploySeq !== seq) return;
            for (const e of foes) {
              const hit = () => { if (e.alive) battle.dealDamage(unit, e, { amount: unit.s.atk * sc, type: 'true', tags: ['talent'] }); };
              const daze = () => { if (stun > 0 && e.alive) battle.applyStatus(e, 'stun', { duration: stun, source: unit }); };
              if (stunFirst) daze();
              if (combo) hit();
              if (!stunFirst) daze();
              hit();
            }
          }, { owner: unit });
        };
        const afterKaz = () => { const prev = last.get(unit.ownerId); return !!prev && prev !== unit && hasPower(prev, 'kazimierz'); };
        battle.on('deploy', ({ unit: u }) => {
          if (u !== unit || !(sc > 0)) return;
          unit.mem.nearlDawnCombo = afterKaz();
          dawn(unit.mem.nearlDawnCombo);
        }, { owner: unit });
        // module “骑士家族”: "…及首次被击倒时" — the burst again when the trait keeps her standing
        battle.on('nearl2:knockdown', ({ unit: u }) => { if (u === unit && sc > 0) dawn(!!unit.mem.nearlDawnCombo, num(chess?.module?.level) >= 3); }, { owner: unit });
      } },
      { install(battle, unit) { // 破晓
        const p = num(t1.def_penetrate);
        if (p) battle.addBuff(unit, { key: 'nearl2:dawn', mods: { defIgnorePct: p }, persist: true, allowDead: true });
      } },
    ],
  };
}

/** @type {KitFns} */
export default {
  char_1014_nearl2: nearl2,
};
