// server/sim/content/kits/ops/op-ines.js — 伊内丝 (char_4087_ines) kit, tier 4.
// Conventions of the tier-4 kits: ../shared/tier4.js; kit contract and rules: ../README.md.

import { bodyDist } from '../../../body.js';
import { hypot } from '../../../detmath.js';
import { TICK } from '../../../constants.js';
import { autoPriority } from '../../../buffs.js';
import { canTargetEnemy } from '../../../targeting.js';
import { AURA, num, tbb, grid, enemiesOnRange, pulse, isSel, alt, instantKind, withDefaults } from '../shared/tier4.js';
import { onDamagedOrVoid, namedRec, shotCollider } from '../shared/tier1.js';
/** @import { KitFns } from '../shared/tier1.js' */
/** @import { Battle } from '../../../Battle.js' */
/** @import { Unit } from '../../../units.js' */
/** @import { SkillRuntime } from '../../../skills.js' */
/** @import { Buff } from '../../../battle/status.js' */

/** S3's recalled sentry (named by her S3 attack's `_extraProjectileKeys`). */
const RECALL = 'projectile_chr_ines_guard_back';
/** S1's DoT: its first damage, s, the next ones each second (ines_s_1[damage]: `firstTriggerInterval`, `triggerInterval`). */
const BLEED_FIRST = 0.9;
/**
 * 偷取 (StealAttributeAbility): a target's loss is the client's buff `steal_attr_target[atk]` / `[attack_speed]`, one on at a time
 * per attribute whoever steals, the largest (`priorityBBKeys`); loss and gain are FINAL_ADDITION (`_formulaType` 2), so no
 * percentage scales the ATK. Each target's loss stops at the maximum, the gain is their sum, at most the same maximum.
 */
const STOLEN_ATK = 'steal_attr_target[atk]', STOLEN_ASPD = 'steal_attr_target[attack_speed]';

export default withDefaults({
  // ===== 伊内丝 (agent) S2 暗夜无明 — stealth, +ATK, +1 DP & steal ASPD per attack; talents 影织 / 影哨
  //       S1 淬影突袭 (next attack: 3 s arts DoT 40 %/55 % ATK per s, not stacking, +2 DP); S3 独影归途 (passive: the
  //       first deployment leaves a 影哨 and retreats with the redeploy timer refreshed; every deployment: ATK up for
  //       the skill duration, the sentry is recalled through ≤ 4/5 enemies for 110 %/140 % phys, +1 DP per damage)
  char_4087_ines: (bb, chess, def) => {
    const t0 = tbb(def, 0), t1 = tbb(def, 1);
    const tb = def.traitBb || {};
    const g = grid(def.skill?.rangeGrid);
    const step = num(bb['attack@steal_atk_speed'], 5), maxSteal = num(bb['attack@steal_atk_speed_max'], 50);
    const S2 = isSel(def, 'skchr_ines_2'), S3 = isSel(def, 'skchr_ines_3');
    const clearAspd = (/** @type {Battle} */ battle, /** @type {Unit} */ unit) => {
      for (const id of unit.mem.inesAspdVictims || []) { const e = battle.unitById(id); if (e) battle.removeBuff(e, `ines:aspd:${unit.id}`); }
      unit.mem.inesAspdVictims = [];
      unit.mem.inesAspd = 0;   // (the sum of the targets' losses)
      battle.removeBuff(unit, 'ines:aspdGain');
    };
    const s3Dur = num(def.skill?.duration, 11);
    return {
      skills: {
        ...alt(def, {
          skchr_ines_1: () => ({
            kind: instantKind(def),
            attack: {
              // ines_s_1[damage], the shot's `_activeBuffs`: on before the damage, so a dodged or a killing hit gives the DP and the DoT too
              beforeEachHit({ battle, unit, target }) {
                battle.addDp(unit.ownerId, num(bb.cost, 2));
                battle.headText(unit, 'cost', num(bb.cost, 2));
                if (target.side !== 'enemy') return;
                const value = unit.s.atk * num(bb.bleed_atk_scale, 0.4);   // (her ATK as it lands)
                // （不叠加）: one per enemy, whichever 伊内丝 set it (EXTEND): a new one gives the running one its time and its damage
                const cur = /** @type {Buff | null} */ (target.findBuff('ines:bleed'));
                const b = /** @type {Buff | null} */ (battle.addBuff(target, { key: 'ines:bleed', duration: num(bb.bleed_duration, 3) + 1e-6, interval: 1, source: unit, visible: true, refresh: 'extend',
                  onTick: ({ unit: t, buff }) => battle.dealDamage(unit, t, { amount: buff.data.value, type: 'arts', isSkill: true, noCalc: true, tags: ['skill', 'dot'] }) }));   // (FixedValueDamage)
                if (!b) return;
                b.data.value = value;
                if (!cur) b._acc = 1 - BLEED_FIRST;
              },
            },
          }),
          skchr_ines_3: () => ({
            kind: 'duration', duration: s3Dur, spCost: 0, spType: 'none', trigger: 'NEVER',
            onStart({ battle, unit }) {
              battle.addBuff(unit, { key: 'ines:s3', mods: { atkPct: num(bb.atk) }, visible: true });
              // 立刻收回影哨: the sentry flies back to her (projectile_chr_ines_guard_back, TRACE at its record's speed) and hits up
              // to max_target enemies on its way. Checked against the official client: its HitBehaviour (no `_onlyCheckHitWhenReachTarget`)
              // hits each enemy its circle enters (OnTriggerEnter2D → _DoTargetEnter → DealHitTarget) as it flies — the circle the
              // prefab's 1.0 `_scaleble` CircleRange, loaded (`_rangeToLoad`) × projectile_range —, once each (`_hitNumType` 1,
              // `_maxHitNum` from the blackboard). [ASSUMED] two entering in one step: the nearer to its head first (the client's
              // queued trigger events within a step are not read)
              const from = unit.mem.inesSentryAt;
              if (!unit.mem.sentry || !from) return;
              unit.mem.sentry = null;
              unit.mem.inesSentryAt = null;
              const ax = from.x, ay = from.y, bx = unit.x, by = unit.y;
              const L = hypot(bx - ax, by - ay);
              const w = shotCollider(def, RECALL, bb).radius;
              const max = Math.max(1, Math.floor(num(bb.max_target, 4)));
              const speed = namedRec(unit, RECALL).speed;
              const amount = unit.s.atk * num(bb.atk_scale, 1.1); // one projectile: ATK taken when it flies back
              /** The enemies its circle overlaps with its head `lead` tiles on its way, none of `seen`, the nearest first. @param {number} lead @param {Set<Unit>} seen */
              const entering = (lead, seen) => {
                const f = L > 1e-9 ? Math.min(1, lead / L) : 1, hx = ax + f * (bx - ax), hy = ay + f * (by - ay);
                const out = [];
                for (const e of battle.aliveEnemies()) {
                  if (seen.has(e) || !canTargetEnemy(unit, e, { canHitFly: true })) continue;
                  const d = bodyDist(e, hx, hy);
                  if (d <= w + 1e-9) out.push({ e, d });
                }
                return out.sort((p, q) => p.d - q.d || p.e.id - q.e.id).map(({ e }) => e);
              };
              // the renderer flies projectile_chr_ines_guard_back back at `speed`; its `_effectsWhenHit` on each enemy struck is that
              // strike's 'dmg' moment (RECALL — render/fx/kitofficial.js hit.ines), a dodged one too (EffectBehaviour.OnHitTarget comes
              // before the damage)
              battle.fx('beam', { x: ax, y: ay, tx: bx, ty: by, id: unit.id, speed });
              const t0 = battle.time, struck = new Set();
              const sweep = () => {
                const lead = Math.min(L, (battle.time - t0) * speed);
                for (const e of entering(lead, struck)) {
                  if (struck.size >= max) break;
                  struck.add(e);
                  battle.dealDamage(unit, e, { amount, type: 'phys', isSkill: true, tags: ['skill', 'sentryRecall'], moment: RECALL, momentOnVoid: true });
                }
                return lead >= L || struck.size >= max;
              };
              if (!sweep()) battle.every(TICK, (b, sched) => { if (sweep()) sched.cancel(); });
            },
            onEnd({ battle, unit }) { battle.removeBuff(unit, 'ines:s3'); },
          }),
        }),
        skchr_ines_2: {
          kind: 'duration',
          mods: { atkPct: num(bb.atk) },
          flags: { stealth: true },
          targeting: g ? { rangeGrid: g } : undefined,
          onStart({ battle, unit }) { clearAspd(battle, unit); battle.fx('stealth', { x: unit.x, y: unit.y, id: unit.id }); },
          onEnd({ battle, unit }) { clearAspd(battle, unit); },
        },
      },
      talents: [
        { install(battle, unit) { // 影织: first damage on each enemy → bind 5 s + steal 90 ATK until it dies or Ines leaves
          // (ines_t_1 ON_BEFORE_TARGET_APPLY_MODIFIER: before a killing hit kills, not for one a shield takes whole)
          unit.mem.woven = new Set();
          unit.mem.atkVictims = [];
          const refresh = () => {
            unit.mem.atkVictims = unit.mem.atkVictims.filter((/** @type {number} */ id) => battle.unitById(id)?.alive);
            const gain = Math.min(num(t0.steal_atk_max, Infinity), num(t0.steal_atk, 90) * unit.mem.atkVictims.length);
            if (unit.alive) { if (gain > 0) battle.addBuff(unit, { key: 'ines:atkGain', mods: { atkFinal: gain } }); else battle.removeBuff(unit, 'ines:atkGain'); }
          };
          battle.on('beforeApply', (c) => {
            const e = c.target;
            if (c.source !== unit || !unit.alive || e.side !== 'enemy' || unit.mem.woven.has(e.id)) return;
            unit.mem.woven.add(e.id);
            // ines_t_1[enemy][unmove]: its audioSignal comes with its effect (ON_BUFF_SHOW_EFFECT), and a bind-immune enemy's ends as it starts
            const bound = battle.applyStatus(e, 'bind', { duration: num(t0.duration, 5), source: unit });
            const atk = num(t0.steal_atk, 90);
            battle.addBuff(e, { key: `ines:atkSteal:${unit.id}`, mods: { atkFinal: -atk }, source: unit, group: STOLEN_ATK, groupPrio: autoPriority(atk) });
            unit.mem.atkVictims.push(e.id);
            refresh();
            battle.fx('shadowWeave', { x: e.x, y: e.y, id: e.id, ...(bound ? { k: 'ines:t1' } : null) });
          }, { owner: unit });
          battle.on('death', (c) => {
            if (c.unit.side === 'enemy' && unit.mem.atkVictims.includes(c.unit.id)) refresh();
            if (c.unit !== unit) return;
            for (const id of unit.mem.atkVictims) { const e = battle.unitById(id); if (e) battle.removeBuff(e, `ines:atkSteal:${unit.id}`); }
            unit.mem.atkVictims = [];
            unit.mem.woven = new Set();
          }, { owner: unit });
        } },
        { install(battle, unit) { // 影哨: reveal + −30 % move speed in range; a sentry keeps it after she leaves (max 1)
          const mods = { moveMul: Math.max(0, 1 + num(t1.move_speed, -0.3)) };
          // (ines_t_2[enemy], hers and the sentry's: `ignoreTargetFree`, so 隐匿 enemies too; no `independentCharacterSource`: of
          // several 伊内丝 one slow counts)
          const group = 'ines:sentry', groupPrio = autoPriority(num(t1.move_speed, -0.3));
          // priority 20: before 不屈's redeploy (death priority 10), whose deployment starts S3 and its recall
          battle.on('death', (c) => {
            if (c.unit !== unit || c.reason === 'expired') return;
            unit.mem.sentry = new Set(unit.baseRangeKeys || unit.rangeKeys || []);
            battle.fx('sentry', { x: unit.x, y: unit.y, id: unit.id });
          }, { owner: unit, priority: 20 });
          battle.every(AURA, () => {
            const set = new Set();
            if (unit.alive && unit.deployed) for (const k of unit.rangeKeys || []) set.add(k);
            if (unit.mem.sentry) for (const k of unit.mem.sentry) set.add(k);
            if (!set.size) return;
            for (const e of enemiesOnRange(battle, unit, set)) pulse(battle, e, `ines:sentry:${unit.id}`, mods, { flags: { reveal: true }, group, groupPrio });
          }, { owner: unit });
        } },
      ],
      install(battle, unit) {
        if (S3) {
          battle.on('deploy', (c) => {
            if (c.unit !== unit || c.move) return;
            if (unit.mem.inesS3Placed) {
              /** @type {SkillRuntime} */ (unit.skill).activate('deploy');
              return;
            }
            // 首次部署 only places a 影哨 and retreats; it is not a skill activation.
            // 立刻刷新再部署时间: redeploy as soon as its DP cost is affordable.
            unit.mem.inesS3Placed = true;
            battle.after(0, () => {
              if (!unit.alive || !unit.deployed) return;
              battle.retreat(unit, { reason: 'retreat', dying: false });
              unit.respawnAt = battle.time;
              battle.fx('sentry', { x: unit.x, y: unit.y, id: unit.id });
            }, { owner: unit });
          }, { owner: unit });
          // where the talent's 影哨 stays (every leave but an expiry), for the recall of the next deployment
          // (priority 20: recorded before 不屈's redeploy at death priority 10 starts the next deployment's S3 and its recall)
          battle.on('death', (c) => { if (c.unit === unit && c.reason !== 'expired') unit.mem.inesSentryAt = { x: unit.x, y: unit.y }; }, { owner: unit, priority: 20 });
        }
        if (S2 || S3) {
          // 每次攻击获得1点部署费用 / 技能期间每对一个敌人造成伤害就获得1点部署费用 — ines_s_2, ines_s_3 ON_OUTPUT_DAMAGE ModifyCost, any
          // damage of hers as it lands while the skill runs: before the target can cancel it, so a dodged one, one a shield takes
          // whole or one on a 无敌 / 沉睡 enemy gives it too ('voidHit')
          onDamagedOrVoid(battle, unit, (c) => {
            if (c.source !== unit || c.target.side !== 'enemy' || c.type === 'element' || !unit.skill?.active || !(unit.skill.timeLeft > 0)) return;
            battle.addDp(unit.ownerId, num(bb.cost, 1));
            battle.headText(unit, 'cost', num(bb.cost, 1));
          });
        }
        // S2's 偷取: ines_s_2 ON_BEFORE_TARGET_APPLY_MODIFIER, any damage of hers the target did not cancel while the skill runs
        if (S2) battle.on('beforeApply', (c) => {
          const e = c.target;
          if (c.source !== unit || e.side !== 'enemy' || !unit.skill?.active || !(unit.skill.timeLeft > 0)) return;
          const key = `ines:aspd:${unit.id}`;
          const had = -(e.findBuff(key)?.mods?.aspd ?? 0), lost = Math.min(maxSteal, had + step);
          if (!(lost > had)) return;
          battle.addBuff(e, { key, mods: { aspd: -lost }, source: unit, group: STOLEN_ASPD, groupPrio: autoPriority(lost) });
          if (!(unit.mem.inesAspdVictims ||= []).includes(e.id)) unit.mem.inesAspdVictims.push(e.id);
          unit.mem.inesAspd = (unit.mem.inesAspd ?? 0) + lost - had;
          battle.addBuff(unit, { key: 'ines:aspdGain', mods: { aspd: Math.min(maxSteal, unit.mem.inesAspd) } });
        }, { owner: unit });
        // module (elite): the first retreat's redeploy time is 35 % shorter
        const rt = num(tb.respawn_time, 0);
        if (!rt) return;
        // a card buff on that leave's redeploy time (read once her buffs ended, battle/deploy.js _remove), gone as she is
        // deployed again
        battle.on('death', (c) => {
          if (c.unit !== unit || unit.mem.firstRetreatDone || unit.removed) return;
          unit.mem.firstRetreatDone = true;
          if (!unit.alive) battle.addBuff(unit, { key: 'ines:respawn', mods: { redeployMul: Math.max(0, 1 + rt) }, persist: true, allowDead: true });
        }, { owner: unit });
        battle.on('deploy', (c) => { if (c.unit === unit) battle.removeBuff(unit, 'ines:respawn'); }, { owner: unit });
      },
    };
  },
});
