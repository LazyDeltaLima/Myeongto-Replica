// server/sim/content/bonds/nation/lethania.js — 莱塔尼亚 (lethaniaShip, 卫戍协议：规程).
//
//   act3autochess_bond_eff_lethania   (bondeffect_lethania) members ATK +(atk_base + atk_per_stack·L). The enemies of the
//                                     field carry [enemy] ([enemy][stripbb]: UNIQUE, the first 莱塔尼亚 player's index):
//                                     knocked down (HP_ZERO, HP_ZERO_WITH_NO_SOURCE, FALLDOWN) it runs [summoner] where it
//                                     fell. 6 of the player's own (AutoChessAssignBondCharCntToBB without …InCurArea): the
//                                     members carry _power — knocked down, the same [summoner] where they fell.
//   [summoner]                        cap summon_cnt_max_2 when a player of the field has 6 (…InCurArea), else
//                                     summon_cnt_max_1, over the player's live summons (global blackboard
//                                     `<index>.bond_eff_lethania[summon_cnt]`, +1 / −1 by [summoned]); below it a Dice of
//                                     min(summon_prob_max, base + per·L) (L the field's highest 莱塔尼亚 layers), then with
//                                     6 on the field and a Dice of min(big_prob_max, base + per·L) “一个乐部”
//                                     (enemy_9026_acltm), else “一个小节” (enemy_9025_aclts), on the nearest passable tile
//                                     (bonds/walker.js: a walking ally built from the enemy record)
//   [summoned]                        on each summon: ATK +(atk_base + atk_per_stack·L) (MULTIPLIER, the field's highest
//                                     layers, again every 0.3 s — here as the layers change)
//   “一个乐部”                         its talent Aura (base_attack_speed 20): 莱塔尼亚 operators ASPD +20 while it is on the
//                                     field (bond text 「在场时使【莱塔尼亚】干员攻速+20」), each 乐部 its own +20: the table's
//                                     acltm[atk-spd] gives every 莱塔尼亚 operator a derived acltm[atk-spd-core]
//                                     (disableOverride, ended with its 乐部 — FinishDerivedBuff), so two 乐部 give +40; the
//                                     core's stack term (attack_speed_per_stack) is 0 in the talent; its Sk1 (SP INCREASE_WHEN_ATTACK,
//                                     3): after 3 attacks the next attack slot casts it — two shots (「造成3次攻击后下一次攻击
//                                     进行2连击」), bigSkill
// Numbers: the season's bonds.json `buffs[].bb`, every buff of the record together (shared.js recordBb).
// [추정·CN: the aura is the summoning player's 莱塔尼亚 operators' (the node does not say whose); a field shared by two
// 莱塔尼亚 players gives the enemies' summons to the first one installed; Sk1's target falling before a shot: that shot is
// not fired and the cast plays on (as content/enemies.js castSkill's)]

import * as S from '../../support/index.js';
import { num, reached, fieldMaxLayers, standing } from '../shared.js';
import { spawnWalker, nearestGroundTile } from '../walker.js';
import { castLength, shoot } from '../../enemies/helpers.js';
import { eventSteps } from '../../../projectiles.js';
import { TICK } from '../../../constants.js';
import { acquireTargets, effectiveProfile, laterSpell } from '../../../ai.js';
import { normShot, normAttackAnim } from '../../../simdata.js';
/** @import { Battle } from '../../../Battle.js' */
/** @import { Unit, AttackTurn } from '../../../units.js' */
/** @import { BondInstaller, BondTemplate, BondBb } from '../shared.js' */
/** @import { DeathEv } from '../../support/index.js' */

const SMALL = 'enemy_9025_aclts', BIG = 'enemy_9026_acltm';
/** The damage tag of “一个乐部”'s Sk1 shots. */
export const SK1_TAG = 'bond:lethania:sk1';

/**
 * The field's 莱塔尼亚 state: the player whose enemies' deaths summon, each player's live summons, its 乐部 and members.
 * @param {Battle} battle
 * @returns {{ owner: string | null, live: Map<string, number>, big: Map<string, number>, members: Map<string, Unit[]> }}
 */
function store(battle) {
  return S.battleStore(battle, 'bond:lethania', () => ({ owner: null, live: new Map(), big: new Map(), members: new Map() }));
}

/** Does a player of the field have `cnt` 莱塔尼亚 members (…InCurArea)? @param {Battle} battle @param {unknown} cnt */
function fieldReached(battle, cnt) {
  return battle.players.some((/** @type {{ playerId: string }} */ p) => reached(battle, p.playerId, 'lethaniaShip', cnt));
}

/** The [summoned] ATK of a summon, from the field's highest 莱塔尼亚 layers. @param {Battle} battle @param {BondBb} bb @param {Unit} u */
function summonedAtk(battle, bb, u) {
  if (!u.alive) return;
  const L = Math.max(0, fieldMaxLayers(battle, 'lethaniaShip', 0));
  S.passiveBuff(battle, u, 'bond:lethania:summoned', S.directMods({ atk: num(bb.atk_base) + num(bb.atk_per_stack) * L }));
}

/** 一个乐部's aura on `pid`'s members: ASPD +base_attack_speed for each of the player's 乐部 on the field (header). @param {Battle} battle @param {string} pid */
function syncAura(battle, pid) {
  const st = store(battle);
  const members = st.members.get(pid) ?? [];
  const n = st.big.get(pid) ?? 0;
  const rec = battle.data.rawEnemy?.(BIG);
  const tal = rec?.talents && !Array.isArray(rec.talents) ? rec.talents.bb ?? {} : {};
  const aspd = num(tal['Aura.base_attack_speed'], 0) * n;
  for (const m of members) {
    if (aspd) S.passiveBuff(battle, m, 'bond:lethania:aura', { aspd });
    else battle.removeBuff(m, 'bond:lethania:aura');
  }
}

/**
 * “一个乐部”'s Sk1 (its prefab `Skills/Sk1`: a MultiRangedAttack + EnemySkill, data `skills` / `skillCast.sk1` / `sp`), as
 * the client's enemy attack slot casts an SP skill (content/enemies/archetypes.js spSkill, docs/rules/sim.md 「적 스킬 =
 * 일반 공격 차례」 공격으로 차는 SP 스킬): every normal attack gives 1 SP (INCREASE_WHEN_ATTACK) up to its cost 3; with the
 * SP full its next attack slot casts the skill instead of the attack (the walker's `attackTurn`, ai.js startTurn) on the
 * attack's target, spending the SP: its own clip `Skill` over the cast's length (`_timeMode` 1: the clip's 1.167 s, not
 * the attack interval — enemies/helpers.js castLength), a shot of `projectile_enemy_acltm_sk` at each OnAttack frame of
 * the clip (`_additionalTimes` 1 with `_waitAttackEventForAllAttacks`: `skillCast.sk1.hits` 0.533 / 0.767 s), each ATK × 1
 * of its damage type, an attack; the main attack's cooldown starts over, the whole interval, as the cast ends or is cut
 * (`_resetMainAbilityCdWhenCastEnd`, `_resetCdWaitFirstPeriod`). A stun cuts the cast and the shot still to come
 * (ai.js laterSpell). Returns the walker's turn and what binds the skill to the unit once it stands.
 * @param {Battle} battle
 * @returns {{ turn: (b: Battle, u: Unit) => AttackTurn | null, bind: (u: Unit) => void } | null}
 */
function bigSkill(battle) {
  const rec = battle.data.rawEnemy?.(BIG);
  const s = (rec?.skills || []).find((/** @type {{ prefabKey?: string } | null} */ x) => x && x.prefabKey === 'Sk1');
  const cast = rec?.skillCast?.sk1;
  const cost = num(s?.spCost, 0);
  if (!s || !cast || !(cost > 0)) return null;
  const shot = normShot(s.proj);
  const scale = num(s.bb?.atk_scale, 1);
  const st = { sp: Math.min(cost, num(rec.sp?.initSp, 0)), n: 0, cuts: 0, until: 0 };
  /** @param {Battle} b @param {Unit} u @param {Unit} t */
  const fire = (b, u, t) => {
    if (!t.alive || t.hidden) return;
    shoot(b, u, t, shot, (tg) => {
      if (!tg || !tg.alive || !u.alive) return;
      b.dealDamage(u, tg, { amount: u.s.atk * scale, type: u.def.dmgType === 'arts' ? 'arts' : 'phys', isAttack: true, byAttack: false, isProjectile: true, tags: [SK1_TAG] });
    }, { source: u });
  };
  return {
    turn: (b, u) => {
      if (st.sp < cost) return null;
      const t = acquireTargets(b, u, effectiveProfile(u))[0];
      if (!t) return null;
      const len = castLength(u, cast, s.bb);
      const k = cast.dur > 0 ? len / cast.dur : 1;
      const hits = (Array.isArray(cast.hits) && cast.hits.length ? cast.hits : [cast.hit]).map((/** @type {unknown} */ h) => num(h, 0) * k);
      return {
        clip: normAttackAnim({ dur: len, hit: hits[0], max: 1 }),
        start: () => {
          st.sp -= cost;
          // (its cast's own length and frame, whatever the interval: the swing startTurn set is the attack's scale)
          u.castLeft = len;
          if (u.swing) u.swing.left = eventSteps(hits[0]) * TICK;
          u.atkCd = len + u.s.interval;
          st.cuts = u.castCuts;
          st.until = b.time + len;
          b.fx('enemySkill', { x: u.x, y: u.y, id: u.id, ability: 'Sk1', n: ++st.n, len, tgt: t.id });
        },
        strike: () => {
          fire(b, u, t);
          for (let i = 1; i < hits.length; i++) laterSpell(b, u, hits[i] - hits[0], (bb) => fire(bb, u, t));
        },
      };
    },
    bind: (u) => {
      battle.on('attack', (/** @type {{ attacker: Unit }} */ c) => { if (c.attacker === u && st.sp < cost) st.sp++; }, { owner: u });
      // a cut cast (a stun): the main attack's cooldown starts over then, and the view's clip stops
      battle.on('tick', () => {
        if (!(st.until > 0)) return;
        if (u.castCuts !== st.cuts || !u.alive) {
          st.until = 0;
          u.atkCd = u.s.interval;
          if (u.alive) battle.fx('enemySkillEnd', { x: u.x, y: u.y, id: u.id, ability: 'Sk1' });
        } else if (battle.time >= st.until - 1e-9) st.until = 0;
      }, { owner: u });
    },
  };
}

/** [summoner] for player `pid` where `at` fell. @param {Battle} battle @param {string} pid @param {BondBb} bb @param {Unit} at */
function summon(battle, pid, bb, at) {
  const st = store(battle);
  const six = fieldReached(battle, bb.power_bond_char_cnt);
  const cap = num(six ? bb.summon_cnt_max_2 : bb.summon_cnt_max_1, 0);
  if ((st.live.get(pid) ?? 0) >= cap) return;
  const L = Math.max(0, fieldMaxLayers(battle, 'lethaniaShip', 0));
  const p = Math.min(num(bb.summon_prob_max, 1), num(bb.summon_prob_base) + num(bb.summon_prob_per_stack) * L);
  if (!battle.rng.chance(p)) return;
  const pBig = Math.min(num(bb.big_prob_max, 1), num(bb.big_prob_base) + num(bb.big_prob_per_stack) * L);
  const big = six && battle.rng.chance(pBig);
  const tile = nearestGroundTile(battle, at.x, at.y);
  if (!tile) return;
  const key = big ? BIG : SMALL;
  const sk = big ? bigSkill(battle) : null;
  const u = spawnWalker(battle, pid, key, tile[0], tile[1], {
    turn: sk ? sk.turn : null,
    onDeath: () => {
      st.live.set(pid, Math.max(0, (st.live.get(pid) ?? 0) - 1));
      if (big) { st.big.set(pid, Math.max(0, (st.big.get(pid) ?? 0) - 1)); syncAura(battle, pid); }
    },
  });
  if (!u) return;
  st.live.set(pid, (st.live.get(pid) ?? 0) + 1);
  summonedAtk(battle, bb, u);
  battle.on('layerGain', () => battle.after(0, () => summonedAtk(battle, bb, u), { owner: u }), { owner: u, priority: -100 });
  if (big) {
    st.big.set(pid, (st.big.get(pid) ?? 0) + 1);
    syncAura(battle, pid);
    sk?.bind(u);
  }
}

/** @type {BondInstaller} */
function installLethania(battle, pid, bb, members) {
  standing(battle, pid, 'lethaniaShip', members, 'bond:lethania', { atk: [bb.atk_base, bb.atk_per_stack] });
  const st = store(battle);
  st.members.set(pid, members);
  const died = (/** @type {DeathEv} */ c) => c.reason === 'killed';
  if (st.owner == null) {
    st.owner = pid;
    battle.on('death', (/** @type {DeathEv} */ c) => { if (c.unit.side === 'enemy' && died(c)) summon(battle, pid, bb, c.unit); });
  }
  if (reached(battle, pid, 'lethaniaShip', bb.power_bond_char_cnt)) {
    const set = new Set(members);
    battle.on('death', (/** @type {DeathEv} */ c) => { if (set.has(c.unit) && died(c)) summon(battle, pid, bb, c.unit); });
  }
}

/** @type {Readonly<Record<string, BondTemplate>>} */
export const TEMPLATES = Object.freeze({
  act3autochess_bond_eff_lethania: { bond: 'lethaniaShip', battle: installLethania, bb: 'record' },
});
