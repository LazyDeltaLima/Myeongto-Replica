// server/sim/content/bonds/nation/kazimierz.js — 卡西米尔 (kazimierzShip).
//
//   act2autochess_bond_eff_kazimierz   every deployment of one of the player's operators (initial ones included; one
//                                      count for the field, both 卡西米尔 players of a pair field): members ATK
//                                      +atk_when_born, total ≤ base_max_atk_when_born + max_atk_when_born_per_stack·L;
//                                      6: blocking members pulse damage_atk_scale×ATK true damage + stun around them as
//                                      they start blocking, then every damage_interval s while they block; non-blocking
//                                      members' 普通伤害 (isNormalDamage: skill hits too) adds pure_atk_scale×ATK true damage,
//                                      before the hit itself lands
//   act3autochess_bond_eff_kazimierz   (卫戍协议：规程, bondeffect_kazimierz_2) the same deploy count and ATK; 6: for
//                                      ex_damage_duration s after its deployment or a skill's cast, each damage a member
//                                      deals but an 附加 one adds ATK × ex_atk_scale 真实 (附加); a ground member knocked
//                                      out leaves the field and the 整备区's rightmost 卡西米尔 ground operator comes in on
//                                      its tile ([switch], the reserve operators of reserveKazimierz)

import * as S from '../../support/index.js';
import { isNormalDamage, isHpLoss } from '../../../damage.js';
import { num, reached, onLayers, onOwnLayers, onUnitOutput, onDealt, isEnemyTarget, isFoe, isAddition } from '../shared.js';
/** @import { Battle } from '../../../Battle.js' */
/** @import { Unit } from '../../../units.js' */
/** @import { BondInstaller, BondTemplate } from '../shared.js' */
/** @import { DeployEv, SkillEv, DeathEv, DamagedEv, HitEv } from '../../support/index.js' */
/** @typedef {{ deploys: number, applies: Array<() => void> }} KazimierzBorn the field's deploy count (kazimierz_born) */

/** @type {BondInstaller} */
function installKazimierz(battle, pid, bb, members) {
  // the deploy count kazimierz_born: the env buff's ON_BUFF_START adds 1 (AddGlobalBlackboard) on the battle's global
  // blackboard, channel CHARACTER — one blackboard per channel, no player key (BattleGlobalBlackboard) ⇒ one count for
  // the field: in a pair field where both players have 卡西米尔, each one's deployments count for both (until
  // 2026-10-31 per player). The env buff (global buff prefab, profession mask without tokens) reaches operators only;
  // its player filter is the global buff data's playerSideMask (GlobalBuff.OnInit → TargetOptions.Init), the bond
  // owner's side: AutoChessBattleDataModel._AddPackedRuneData writes that side into each bond rune's selector and
  // LGlobalBuffNew.OnPreprocessFinished copies it into the global buff data
  /** @type {KazimierzBorn} */
  const st = S.battleStore(battle, 'bond:kazimierz:born', () => ({ deploys: 0, applies: [] }));
  const apply = () => {
    const cap = num(bb.base_max_atk_when_born, 0) + num(bb.max_atk_when_born_per_stack, 0) * S.bondLayers(battle, pid, 'kazimierzShip');
    const bonus = Math.max(0, Math.min(cap, st.deploys * num(bb.atk_when_born, 0)));
    if (!(bonus > 0)) return;
    for (const u of members) S.passiveBuff(battle, u, 'bond:kazimierz', S.directMods({ atk: bonus }));
  };
  st.applies.push(apply);
  // (`rejoin`: ON_BUFF_START again without a deployment, Battle.rejoinGlobalBuffs)
  for (const ev of ['deploy', 'rejoin']) battle.on(ev, (/** @type {DeployEv} */ { unit }) => {
    if (!S.isOp(unit) || unit.ownerId !== pid) return;
    st.deploys++;
    for (const f of st.applies) f();
  });
  onLayers(battle, pid, 'kazimierzShip', apply);
  if (!reached(battle, pid, 'kazimierzShip', bb.power_bond_char_cnt)) return;
  const iv = num(bb.damage_interval, 0), radius = num(bb.range_radius, 0), scale = num(bb.damage_atk_scale, 0), stun = num(bb.stun, 0);
  if (iv > 0 && scale > 0) {
    // client buff graph kazimierz[ex]: ON_OWNER_BLOCKEE_CHANGED creates the [ex][damage] buff when the member starts
    // blocking and finishes it when it blocks nobody; its ticks (bb `interval` = damage_interval, waitFirstTriggerInterval
    // false) pulse at once, then every damage_interval s while the member keeps blocking — a timer per member
    /** @type {Map<Unit, number>} */
    const next = new Map();
    battle.every(0, () => {
      for (const m of members) {
        if (!S.onField(m) || !m.blocking || !m.blocking.length) { next.delete(m); continue; }
        const due = next.get(m);
        if (due !== undefined && battle.time < due - 1e-9) continue;
        next.set(m, (due ?? battle.time) + iv);
        const hits = battle.foesInRadius(m.x, m.y, radius);
        if (!hits.length) continue;
        const amount = scale * m.s.atk;
        for (const e of hits) {
          if (!e.alive) continue;
          if (stun > 0) battle.applyStatus(e, 'stun', { duration: stun, source: m });   // the AOEDamage `_buffs`: before its damage
          // (the AOEDamage's `_attackType` is NORMAL, not SPLASH: 普通伤害 of the member's)
          battle.dealDamage(m, e, { amount, type: 'true', canDodge: false, tags: ['bond:kazimierz'] });
          // the AOEDamage `_buffs` [ex_damage_effect] (0.5 s, overrideEffectKey common_071_bond_kazimierz_hit_01_new) on each enemy
          if (e.alive) S.tplFx(battle, e, 'common_071_bond_kazimierz_hit_01_new', m);
        }
        S.fxOn(battle, 'aoe', m, 'bond:kazimierzShip', 'pulse', { radius, dmgType: 'true', n: hits.length });
      }
    });
  }
  const pure = num(bb.pure_atk_scale, 0);
  if (!(pure > 0)) return;
  const onOutput = (/** @type {HitEv} */ ctx) => {
    const u = /** @type {Unit} */ (ctx.source), t = ctx.target;
    // kazimierz[ex] ON_OUTPUT_DAMAGE: every 普通伤害 instance (attack type NORMAL — skill hits too, not 溅射 / 持续 / 附加)
    // while the member blocks nobody, before that instance reaches the target. Its `_filterModifierCancelled` leaves out only
    // a damage cancelled before that event: every hit its target cancels carries it too, its own true damage then cancelled
    // or not by itself
    if (!isEnemyTarget(t) || !isNormalDamage(ctx.dmg)) return;
    if (u.blocking && u.blocking.length) return;
    // its AdvancedApplyDamage: attack type ADDITION ('addition': 有限加速器 counts no 附加伤害, items/battle.js) and
    // `_noSource` — 无来源, so nothing the member does with its own damage (ON_CALCULATE_DAMAGE / ON_OUTPUT_DAMAGE) follows it
    battle.dealDamage(u, t, { amount: pure * u.s.atk, type: 'true', canDodge: false, sourceless: true, tags: ['bond:kazimierz', 'addition'] });
  };
  for (const u of members) onUnitOutput(battle, u, onOutput);
}

const benchKey = (/** @type {string} */ pid) => `bond:kazimierz:bench:${pid}`;

/**
 * The 6 switch's candidates (act3autochess_bond_eff_kazimierz_power[switch] AutoChessMarkSwitchWithHand: `_checkBond`
 * kazimierzShip, `_buildableType` MELEE, `_selectType` RIGHT): the player's 整备区 卡西米尔 members of the ground deploy
 * class, rightmost slot first, as reserve operators (battle/players.js createReserveAlly) — created before any content
 * installs, so they carry their bonds, items and kit like a board operator once fielded.
 * @type {NonNullable<BondTemplate['reserve']>}
 */
function reserveKazimierz(battle, pid, bb) {
  if (!reached(battle, pid, 'kazimierzShip', bb.power_bond_char_cnt)) return;
  const ps = S.player(battle, pid);
  const hand = Array.isArray(ps?.input?.reserve) ? ps.input.reserve : [];
  const bench = S.battleStore(battle, benchKey(pid), () => []);
  for (const inp of [...hand].filter((h) => h && Number.isInteger(h.slot)).sort((a, b) => b.slot - a.slot)) {
    const def = battle._allyDefFromInput(inp);
    if (!def || def.position !== 'MELEE') continue;
    const probe = { kind: 'op', side: 'ally', ownerId: pid, def, items: Array.isArray(inp.items) ? inp.items : [] };
    if (!S.isMember(battle, probe, 'kazimierzShip')) continue;
    const u = battle.createReserveAlly(ps, inp);
    if (u) bench.push(u);
  }
}

/** @type {BondInstaller} */
function installKazimierzAct3(battle, pid, bb, members) {
  // kazimierz_born: one count for the field (installKazimierz, the same global blackboard)
  /** @type {KazimierzBorn} */
  const st = S.battleStore(battle, 'bond:kazimierz:born', () => ({ deploys: 0, applies: [] }));
  const apply = () => {
    const cap = num(bb.base_max_atk_when_born) + num(bb.max_atk_when_born_per_stack) * S.bondLayers(battle, pid, 'kazimierzShip');
    const bonus = Math.max(0, Math.min(cap, st.deploys * num(bb.atk_when_born)));
    if (bonus > 0) for (const u of members) S.passiveBuff(battle, u, 'bond:kazimierz', S.directMods({ atk: bonus }));
  };
  st.applies.push(apply);
  // (`rejoin`: ON_BUFF_START again without a deployment, Battle.rejoinGlobalBuffs)
  for (const ev of ['deploy', 'rejoin']) battle.on(ev, (/** @type {DeployEv} */ { unit }) => {
    if (!S.isOp(unit) || unit.ownerId !== pid) return;
    st.deploys++;
    for (const f of st.applies) f();
  });
  onOwnLayers(battle, pid, 'kazimierzShip', apply);
  if (!reached(battle, pid, 'kazimierzShip', bb.power_bond_char_cnt)) return;
  const memberSet = new Set(members);
  const dur = num(bb.ex_damage_duration, 30);
  /** @type {Map<Unit, number>} */
  const until = new Map();
  // [ex_damage] (EXTEND): from the member's arrival (kazimierz_power ON_BUFF_START) and every skill cast
  for (const ev of ['deploy', 'rejoin']) battle.on(ev, (/** @type {DeployEv} */ { unit }) => { if (memberSet.has(unit)) until.set(unit, battle.time + dur); });
  battle.on('skillSucceed', (/** @type {SkillEv} */ { unit }) => { if (memberSet.has(unit)) until.set(unit, battle.time + dur); });   // ON_SKILL_CAST_SUCCEED
  const onDmg = (/** @type {DamagedEv} */ c) => {
    const u = /** @type {Unit} */ (c.source), t = c.target, dmg = c.dmg;
    // (its filters ask for no damage type: 元素伤害 counts, an element's 损伤 is no damage; a hit a shield took whole is cancelled)
    if (!isFoe(t) || !dmg || c.type === 'element' || !(c.amount > 0) || isAddition(dmg) || isHpLoss(dmg) || battle.time > (until.get(u) ?? -Infinity) + 1e-9) return;
    const k = Math.min(num(bb.ex_atk_scale_max, Infinity), num(bb.ex_atk_scale_base) + num(bb.ex_atk_scale_per_stack) * S.bondLayers(battle, pid, 'kazimierzShip'));
    if (k > 0) battle.dealDamage(u, t, { amount: k * num(u.s.atk), type: 'true', canDodge: false, tags: ['bond:kazimierz', 'addition'] });
  };
  for (const u of members) onDealt(battle, u, onDmg);
  // [switch] (kazimierz_power ON_BUFF_START, CheckBuildableType MELEE `_checkOriginCondition`: the ground deploy class):
  // ON_OWNER_FINISH with HP_ZERO / HP_ZERO_WITH_NO_SOURCE — a knock-out, with or without a source (our 'killed'), not a
  // retreat or forced exit — the member "离场" (no body, no redeploy) and the next candidate is fielded on the tile it
  // lies on, facing its way. A fielded candidate is a member too (its own [switch], the deploy count, [ex_damage]). The
  // bond states stay as they are ("不改变当前盟约的激活状态": the battle's bond counts are its input's)
  const bench = S.battleStore(battle, benchKey(pid), () => []);
  if (!bench.length) return;
  battle.on('death', (/** @type {DeathEv} */ { unit, reason }) => {
    if (reason !== 'killed' || unit.alive || unit.removed || !memberSet.has(unit) || !S.isGroundOp(unit)) return;
    const next = bench.find((/** @type {Unit} */ u) => !(u.deploySeq > 0));
    if (!next) return;
    const tile = battle.restTile(unit);
    unit.removed = true;
    // (the view sees the knock-out's 'die' and the candidate's 'deploy': no switch effect of its own yet)
    if (!battle.fieldReserve(next, tile, unit.dir)) unit.removed = false;
  }, { priority: -1000 });
}

/** @type {Readonly<Record<string, BondTemplate>>} */
export const TEMPLATES = Object.freeze({
  act2autochess_bond_eff_kazimierz: { bond: 'kazimierzShip', battle: installKazimierz },
  act3autochess_bond_eff_kazimierz: {
    bond: 'kazimierzShip', battle: installKazimierzAct3, bb: 'record', reserve: reserveKazimierz,
    hand: (bb) => ({ position: 'MELEE', need: num(bb.power_bond_char_cnt) }),
  },
});
