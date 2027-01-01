// server/sim/content/kits/ops/op-etlchi.js — 隐德来希 (char_4010_etlchi) kit, tier 5.
// Conventions of the tier-5 kits: ../shared/tier5.js; kit contract and rules: ../README.md.

import { mitigate, cancelHit } from '../../../damage.js';
import { professionTakes, trigAllyFirst, PROF_OPERATORS_TOKENS } from '../../../targeting.js';
import {
  RING1, num, on, talent, talentRec, traitBb, skillGrid, mods, lazySkills, instantKind, crowdAspd,
} from '../shared/tier5.js';
import { onDamagedOrVoid } from '../shared/tier1.js';
/** @import { KitFns } from '../shared/tier1.js' */
/** @import { Battle } from '../../../Battle.js' */
/** @import { Unit } from '../../../units.js' */
/** @import { BuffRec } from '../../bonds/shared.js' */
/** @import { DamagedEv } from '../../support/index.js' */

/** 隐德来希 S3 "每次攻击对心烛至少造成35%攻击力的伤害". */
const CANDLE_MIN_ATK = 0.35;
/** 隐德来希 S3 心烛 enemy key (hidden talent bbStr take_extra_enemy_key; not in data/enemies.json). */
const CANDLE_KEY = 'enemy_5601_entlec';

/**
 * The other carrier of 隐德来希's S2 血镰 — the skill prefab's `skchr_etlchi_2/Ally` selector (공식 클라에서 확인): GlobalRange +
 * AdvancedSelectorWithTileHeightType — an ally anywhere on the field (no device), not herself (`_excludeOwner`), a ground
 * unit (`_targetMotion` WALK) on a low tile (`_heightType` LOWLAND: `OnPostFilter` drops the other heights — Unit.ground),
 * an operator or a summon (`_professionMask` 767: targeting.js professionTakes — no walking ally), no 孤立 one
 * (Battle.allySelectable), `_maxNum` 1 by `_postFilter` CREATED_TIME_DES (34): the latest created. docs/rules/sim.md
 * 「엔텔레키아 S2 혈낫의 다른 아군」. null: no such ally.
 * @param {Battle} battle @param {Unit} unit
 */
function sickleAlly(battle, unit) {
  const cands = battle.allyUnits.filter((a) => a !== unit && a.alive && a.deployed && !a.hidden && a.kind !== 'device' && a.ground
    && professionTakes(PROF_OPERATORS_TOKENS, a) && battle.allySelectable(a, unit));
  return trigAllyFirst(cands, SICKLE_SORT);
}
/** The S2 ally selector's `_postFilter`: CREATED_TIME_DES. */
const SICKLE_SORT = 34;
/** The buff each 血镰 is (its ON_BUFF_TRIGGER AOEDamage cuts): the 'dmg' moment whose effect is on each enemy cut. */
const SICKLE_MOMENT = 'etlchi_s_2[aoe]';

/** @type {KitFns} */
export default {
  // ---------------------------------------------------------------------------------------------------------------
  // 隐德来希 — S3 灵与欲的惜别 (20 s): skill range, ATK +, ASPD +100; summons a 心烛 for up to 3 highest-HP ground enemies
  // in range (60 % of their current HP, same DEF/RES); his hits on a candle deal at least 35 % ATK and the original loses
  // the same HP; only he can damage candles (other allies' attacks are redirected to the original).
  // T1 萃血: each hit steals 75 max HP (≤ 1350) and applies 200 arts/s for 5 s. T2 重盈: once below 25 % HP, heal 50 %
  // max HP and take −10 % phys damage afterwards. Reaper trait (heal per hit, module 60) comes from the profession.
  // S1 玫影觅迹 (instant, attack SP): next attack atk_scale × ATK, twice. S2 绯红壁合 (duration): no attacks; blood sickles
  // on herself and on one other ground unit (sickleAlly: the skill prefab's selector) cut every enemy around them (RING1)
  // for atk_scale × ATK phys every `interval` s — ground enemies only unless the carrier has taken off (PRTS 备注).
  // Module REA-Y (elite): ASPD +12 with ≥ 2 enemies in range.
  char_4010_etlchi: (bb, chess, def) => {
    const t0 = talent(chess, 0), t1 = talent(chess, 1), tb = traitBb(chess);
    const hpScale = num(bb['attack@max_hp_scale'], 0.6), defScale = num(bb['attack@def_scale'], 1), resScale = num(bb['attack@magic_resistance_scale'], 1);
    const nCandles = Math.max(1, num(bb['attack@max_target'], 3));
    const candleKey = talentRec(chess, 2)?.bbStr?.take_extra_enemy_key ?? CANDLE_KEY;
    return {
      skills: lazySkills({
        skchr_etlchi_1: () => ({ kind: instantKind(chess, def), attack: { atkScale: num(bb.atk_scale, 1), hits: 2 } }),
        skchr_etlchi_2: () => ({
          kind: 'duration', attack: { noAttack: true },
          onStart({ battle, unit }) {
            const other = sickleAlly(battle, unit);
            unit.mem.sickles = other ? [unit, other] : [unit];
            unit.mem.sickleAcc = 0;
            // `carrier`: the unit the 血镰 is on — the other one wears the skill's buffs too (render/fx/kitofficial.js aoe.etlchi)
            for (const a of unit.mem.sickles) battle.fx('aoe', { x: a.x, y: a.y, id: unit.id, r: RING1, skill: 'etlchiSickle', carrier: a.id });
          },
          onTick({ battle, unit, dt }) {
            const iv = Math.max(0.1, num(bb.interval, 0.5));
            unit.mem.sickleAcc += dt;
            while (unit.mem.sickleAcc >= iv - 1e-9) {
              unit.mem.sickleAcc -= iv;
              for (const a of unit.mem.sickles || []) {
                if (!a.alive || !a.deployed) continue;
                // PRTS 备注 "被添加血镰的单位处于起飞时，血镰可对空": a sickle on the ground spares air units (FLY, 近地悬浮, 浮空);
                // 起飞 = an airborne skywalker (蒂比's skills: flag `liftoff`; still a 地面单位, so she can carry one)
                const air = !!a.s.flags.liftoff;
                for (const e of battle.foesInRadius(a.x, a.y, RING1)) {
                  if (e.isFlying && !air) continue;
                  battle.dealDamage(unit, e, { amount: unit.s.atk * num(bb.atk_scale), type: 'phys', isSkill: true, tags: ['skill', 'bloodSickle'], moment: SICKLE_MOMENT,
                    // AOEDamage creates its effect after the damage whatever it came to: on a cancelled hit too
                    momentOnVoid: true, k: 'etlchi:s2' });   // etlchi_s_2[audio], the buff its AOEDamage gives each enemy
                }
              }
            }
          },
          onEnd({ unit }) { unit.mem.sickles = null; },
        }),
        skchr_etlchi_3: () => ({
          kind: 'duration',
          mods: mods({ atkPct: num(bb.atk), aspd: num(bb.attack_speed) }),
          targeting: skillGrid(chess, def) ? { rangeGrid: skillGrid(chess, def) } : undefined,
          onStart({ battle, unit }) {
            unit.mem.candles = [];
            const picks = battle.enemiesInKeys(unit.rangeKeys, unit, { canHitFly: false })
              .filter((e) => !e.isFlying && !e.mem?.candleOwner && !e.isBoss)
              .sort((a, b) => b.hp - a.hp || a.spawnSeq - b.spawnSeq).slice(0, nCandles);
            for (const e of picks) {
              const r = Math.round(e.y), c = Math.round(e.x);
              // 心烛 is not in data/enemies.json: an inline record (neutral, never attacks, never moves, not counted)
              const def = {
                name: '心烛', rank: 'NORMAL', applyWay: 'NONE', motion: 'WALK', notCountInTotal: true, lifePointReduce: 0,
                stats: { maxHp: Math.max(1, e.hp * hpScale), atk: 0, def: e.s.def * defScale, magicResistance: e.s.res * resScale, moveSpeed: 0, massLevel: num(e.base.massLevel, 1) },
              };
              const cd = battle.spawnEnemy(candleKey, {
                def, pos: [e.y, e.x], route: { motion: 'WALK', start: [r, c], end: [r, c], checkpoints: [] },
                countInTotal: false, ownerPlayerId: e.ownerId,
              });
              if (!cd) continue;
              cd.name = '心烛';
              Object.assign(cd.base, { maxHp: Math.max(1, e.hp * hpScale), atk: 0, def: e.s.def * defScale, res: e.s.res * resScale, moveSpeed: 0 });
              cd.profile = { ...(cd.profile || {}), noAttack: true };
              cd.markDirty();
              cd.hp = cd.s.maxHp;
              cd.mem.candleOwner = unit;
              cd.mem.candleOf = e;
              cd.mem.noLeak = true;                           // never a leak at the time limit (Battle._timeout)
              battle.addBuff(cd, { key: 'etlchi:candle', flags: { unblockable: true, noMove: true } });
              unit.mem.candles.push(cd);
              battle.fx('candle', { x: cd.x, y: cd.y, id: cd.id, of: e.id, src: unit.id, k: ['etlchi:candle', 'etlchi:candleLine'] });   // `k`: its passive buffs' audioSignals
            }
          },
          onEnd({ battle, unit }) {
            for (const cd of unit.mem.candles || []) if (cd.alive) battle.kill(cd, null);
            unit.mem.candles = [];
          },
        }),
      }),
      talents: [
        { install(battle, unit) { // 萃血
          const steal = num(t0['attack@steal_hp']), cap = num(t0['attack@steal_hp_max']);
          const dot = num(t0.magic_value), dotDur = num(t0.dot_duration, 5), iv = num(t0.interval, 1);
          battle.on('deploy', (c) => { if (c.unit === unit) unit.mem.stolen = 0; }, { owner: unit });
          /** @param {DamagedEv} c @returns {Unit | null} the enemy her attack struck */
          const struck = (c) => {
            if (c.source !== unit || !c.dmg?.isAttack || c.type === 'element') return null;
            const e = c.target;
            return e.side !== 'enemy' || !e.alive || e.mem?.candleOwner || !on(unit) ? null : e;
          };
          // the dot (etlchi_t_1[magic_dot], ON_OUTPUT_MODIFIER) comes before the target can cancel the hit: on a cancelled
          // one too; the steal (etlchi_t_1[steal], ON_BEFORE_TARGET_APPLY_MODIFIER) only on a hit left uncancelled
          // (Entity.ApplyModifier runs that event after the target's OnTakeDamage, when the modifier is not cancelled)
          if (dot > 0) {
            onDamagedOrVoid(battle, unit, (c) => {
              const e = struck(c);
              if (e) battle.addBuff(e, { key: `etlchi:dot:${unit.id}`, duration: dotDur, interval: iv, refresh: 'extend',
                onTick: ({ unit: x }) => battle.dealDamage(unit, x, { amount: dot, type: 'arts', noCalc: true, tags: ['talent', 'dot'] }) });   // (etlchi_t_1[magic_dot_core]: FixedValueDamage)
            });
          }
          battle.on('damaged', (c) => {
            const e = struck(c);
            if (!e) return;
            const stolen = num(unit.mem.stolen);
            // (a boss sharing the match HP pool keeps its max HP: the pool is owned by the match)
            const n = Math.min(steal, cap - stolen, Math.floor(e.s.maxHp - 1)); // never below 1 max HP
            // local patch: PRTS 萃血 备注 "偷取生命上限效果…无法对…拥有特殊生命值机制的敌人…生效" (频次 units: flag hitCount)
            if (n > 0 && !e.bossPool && !(e.s.flags.hitCount || e.s.flags.hitCountArts)) {
              unit.mem.stolen = stolen + n;
              // the victim keeps an explicit running total (a 'stack' refresh would rescale every stack by the last n)
              const key = `etlchi:steal:${unit.id}`;
              const lost = num(/** @type {BuffRec | null} */ (e.findBuff(key))?.data?.total) + n;
              const hp0 = e.hp;
              battle.addBuff(e, { key, mods: { hpFlat: -lost }, data: { total: lost } });
              // 偷取生命上限: the victim's current HP only drops where it exceeds the new maximum (the engine keeps ratios)
              if (e.alive) e.hp = Math.min(hp0, e.s.maxHp);
              battle.addBuff(unit, { key: 'etlchi:gain', mods: { hpFlat: unit.mem.stolen } });
            }
          }, { owner: unit });
        } },
        { install(battle, unit) { // 重盈
          battle.on('deploy', (c) => { if (c.unit === unit) unit.mem.reborn = false; }, { owner: unit });
          battle.on('damaged', (c) => {
            if (c.target !== unit || unit.mem.reborn || !on(unit) || unit.hp <= 0 || !(unit.hpRatio < num(t1.hp_ratio))) return;
            unit.mem.reborn = true;
            battle.heal(unit, unit, unit.s.maxHp * num(t1['etlchi_t_2[heal].hp_ratio']), { self: true });
            if (num(t1.damage_resistance) > 0) battle.addBuff(unit, { key: 'etlchi:reborn', mods: { physTakenMul: 1 - num(t1.damage_resistance) } });
            battle.fx('reborn', { x: unit.x, y: unit.y, id: unit.id });
          }, { owner: unit });
        } },
      ],
      install(battle, unit) {
        crowdAspd(battle, unit, 'etlchi:module', num(tb.attack_speed), num(tb.cnt));
        const mine = (/** @type {Unit | null | undefined} */ e) => e && e.mem && e.mem.candleOwner === unit;
        // "心烛只受隐德来希攻击的影响": other sources' element gauges never fill a candle either
        battle.on('elementHit', (c) => { if (mine(c.target) && c.source !== unit) c.dmg.cancel = true; }, { owner: unit });
        battle.on('beforeStatus', (c) => { if (mine(c.target) && c.source !== unit) c.cancel = true; }, { owner: unit });
        battle.on('hit', (c) => {
          if (!mine(c.target)) return;
          if (c.source !== unit) { cancelHit(c.dmg); return; }   // entlec_a[damage_etlchi_only]
          if (c.dmg.type !== 'phys' && c.dmg.type !== 'arts') return;
          const ss = unit.s;
          const mit = mitigate(c.dmg.amount, c.dmg.type, c.target.s, {
            defIgnorePct: c.dmg.defIgnorePct + ss.defIgnorePct, defIgnoreFlat: c.dmg.defIgnoreFlat + ss.defIgnoreFlat,
            resIgnorePct: c.dmg.resIgnorePct + ss.resIgnorePct, resIgnoreFlat: c.dmg.resIgnoreFlat + ss.resIgnoreFlat,
          });
          const floor = ss.atk * CANDLE_MIN_ATK;
          if (mit < floor) { c.dmg.type = 'true'; c.dmg.amount = floor; }
        }, { owner: unit, priority: -70 });   // (after what reads the attack value: items/shared.js ORIGIN_ATK_PRIORITY)
        battle.on('damaged', (c) => {
          if (!mine(c.target) || !(c.amount > 0) || c.type === 'element') return;
          const o = c.target.mem.candleOf;
          // local patch: PRTS 备注 — the original takes one 无来源 true damage instance, so a 特殊生命值机制 one loses 1 (damage.js)
          if (o && o.alive && (o.s.flags.hitCount || o.s.flags.hitCountArts)) battle.dealDamage(unit, o, { amount: c.amount, type: 'true', sourceless: true, canDodge: false, tags: ['etlchiCandle'] });
          // (silent: entlec_a[damage]'s NoSourceDamage on the original creates no effect — docs/rules/fx.md 「효과 없는 주기적 유실」)
          else if (o && o.alive) battle.loseHp(o, c.amount, { silent: true, source: unit });
        }, { owner: unit });
        battle.on('death', (c) => { // the original fell or leaked: its candle goes out
          if (c.unit.side !== 'enemy' || c.unit.mem?.candleOwner) return;
          for (const cd of unit.mem.candles || []) if (cd.alive && cd.mem.candleOf === c.unit) battle.kill(cd, null);
        }, { owner: unit });
        battle.on('beforeAttack', (c) => { // other allies hit the original instead of the candle
          if (c.attacker === unit || c.attacker.side !== 'ally' || !(unit.mem.candles && unit.mem.candles.length)) return;
          if (!c.targets.some(mine)) return;
          /** @type {Unit[]} */
          const out = [];
          for (const t of c.targets) {
            if (!mine(t)) { if (!out.includes(t)) out.push(t); continue; }
            const o = t.mem.candleOf;
            if (o && o.alive && !out.includes(o) && !c.targets.includes(o)) out.push(o);
          }
          c.targets = out;
        }, { owner: unit });
      },
    };
  },
};
