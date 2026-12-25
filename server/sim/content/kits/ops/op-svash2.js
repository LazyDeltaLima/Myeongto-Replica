// server/sim/content/kits/ops/op-svash2.js — 凛御银灰 (char_1045_svash2) kit, tier 5.
// Conventions of the tier-5 kits: ../shared/tier5.js; kit contract and rules: ../README.md.

import { effectiveProfile, throwPassShot } from '../../../ai.js';
import { absoluteRangeKeys, trigFirst } from '../../../targeting.js';
import { onHitBy } from '../shared/tier1.js';
import {
  AURA_IV, AURA_DUR, num, on, talent, talentRec, skillGrid, mods, hasPower, isOp, selectedId, lazySkills, instantKind,
  skillRange, whileOn, enemiesInGrid,
} from '../shared/tier5.js';
/** @import { KitFns } from '../shared/tier1.js' */
/** @import { Battle } from '../../../Battle.js' */
/** @import { Unit } from '../../../units.js' */

/** @param {Unit} u */
const isKjerag = (u) => hasPower(u, 'kjerag');
/** S1's DP: the buff periodic_cost's one trigger (`triggerInterval`, `waitFirstTriggerInterval`; s). */
const PERIODIC_COST = 0.03;
/** S2's redeploy slash clock (official svash2_s_2[build_set] blackboard defaults, svash2_s_2[build] trigger interval). */
const REDEPLOY_SLASH = Object.freeze({ first: 1.0, next: 0.4, interval: 0.1 });
/**
 * S3's bird, every attack's projectile (projectile_chr_svash2_s3_bird_self: `_speed` 10, `_lifeTime` 0.3 LIMITED, a circle of 0.8;
 * PRTS 备注 「一道碰撞半径0.8，持续0.3s，移动速度10.0的弹道」): ai.js throwPassShot.
 */
const BIRD = Object.freeze({ speed: 10, life: 0.3, radius: 0.8 });
/**
 * S3's aura (BirdAura_Self → projectile_chr_svash2_s3, put on him for the skill's time; docs/rules/sim.md 「투사체가 닿고 멈추는
 * 때」): it hits each enemy in his range as that one comes in and again every `_keepAlreadyHitTime` s, each hit giving
 * svash2_s_3[inv_imu] (immune to 隐匿) for its `invi_duration` s — kept after it leaves and after the skill ends.
 */
const REVEAL_EVERY = 0.5, REVEAL_FOR = 1;
/**
 * S3's 【协同攻击】, his bird on an operator deployed meanwhile (docs/rules/sim.md 「凛御银灰 S3 变革已至의 새」). The buff
 * svash2_s_3 looks every `look` s whether one was deployed (svash2_s_3[global] told it) and gives that one the bird a turn
 * later; the bird's own buff svash2_s_3[summon_bird] counts `step` s up every `step` s and sends a bird once the count reaches
 * `first` s, then his attack interval (CheckCanTriggerLikeAttack), as soon as an enemy is in the range.
 */
const JOINT = Object.freeze({ look: 0.1, step: 0.034, first: 1.0 });
/**
 * The bird landing on an operator is BirdAura cast there (svash2_s_3[target_bird_onuse] TriggerAbility, his ability): it turns
 * him to that operator as it starts, attacking or not (`_faceToTarget`: AbstractAnimatedAbility.OnCastStart →
 * DealWithFaceDirection), and plays Skill_3_Deploy only when he is idle (its AnimationEmitBehaviour `checkCanUseAbilityFlag`,
 * `checkCannotUseWhenNotIdle`); its BuffDuringCastingFixed svash2_s_3[idle_anim] (`lifeTime` IDLE_ANIM s, cleared with the
 * cast) casts IdleAnim as it finishes — Idle, turned back to his deploy direction (`faceToIdleDirection`), when he is idle
 * then (docs/rules/sim.md 「凛御银灰(실버애쉬 더 레인프로스트) S3 变革已至의 새」). His S3's own BirdAura_Self (svash2_s_3[self_bird_onuse]
 * ON_BUFF_START) plays no clip: its cast starts inside the skill's ActiveBuffAbility, while he is still in the Skill state.
 */
const IDLE_ANIM = 1.1;
/** A client PrecisePeriodicTimer's turn: due within this much (`MathUtil.LE`), the rest carried over. */
const TIMER_EPS = 1e-4;
/**
 * @typedef {{ once: boolean, taken: boolean, look: number, came: Unit | null, next: Unit | null, on: Unit | null, seq: number,
 *   left: number, count: number, need: number, seen: Map<Unit, number>, idleAt: number | null }} JointBird `once`: only the
 *   first one deployed may have it; `taken`: nobody else may now; `came`: deployed since the last look; `next`: gets it this
 *   turn; `on`: has it; `idleAt`: when svash2_s_3[idle_anim] finishes (IDLE_ANIM)
 */
/**
 * Whether `u` is in the client's IDLE state (`Character.currentStateId` 1) and may use abilities (`Entity.canUseAbility`): not
 * stunned, frozen or asleep, not in its attack or combat state (ai.js updateAlly: no spell, no swing), and neither its born
 * state nor a skill's Skill state, cast stage or opening clip running.
 * @param {Battle} battle @param {Unit} u
 */
const idleNow = (battle, u) => u.alive && u.deployed && u.canAct && !u.atkSpell && !u.swing && !(battle.time < (u.bornUntil ?? -Infinity) - 1e-9)
  && !(/** @type {number} */ (u.skillStateUntil) > battle.time + 1e-9) && !(u.skill?._castStage && !u.skill._castStage.cut) && !u.skill?._begin;
/** What S3's bird may be sent at: his profile + flying enemies (PRTS 备注 "可对空"). */
const S3_PROFILE = (/** @type {Unit} */ u) => ({ ...u.profile, canHitFly: true });

/** @type {KitFns} */
export default {
  // ---------------------------------------------------------------------------------------------------------------
  // 凛御银灰 — S2 御敌的锋锐 (2 charges; PRTS 备注 "可对空"): the 6 front-most enemies in the skill range take 260 % ATK
  // phys, cold + reveal for 4 s; the waiting (knocked-out) op nearest to 风雪之眼 by cost gets −11 redeploy cost (right
  // side guard/caster/sniper first); waiting ops left of the eye (cost < eye cost) cast the AoE with their own ATK once
  // they redeploy (≤2: 1.1 s and 1.6 s after it, the official deck buff's clock).
  // T1 开放性开局: ops left of the eye and himself: +4 SP at deployment, redeploy time −20 %.
  // T2 雪境先驱: Kjerag ops freeze-immune, DEF +60, 1.5 % max HP/s regen; doubled after 15 s on the field.
  // The eye follows the selected skill (its overrideTokenKey: S1 eagle1 cost 16, S2 eagle2 14, S3 eagle3 19).
  // S1 周旋的谋略 (instant): +cost DP at once; the waiting op nearest to the eye gets −[deck].cost redeploy cost (same pick
  // as S2) and a barrier of [deck].shield × his max HP when it redeploys.
  // S3 变革已至 (duration 48 s): skill range; enemies in it lose 隐匿; every attack sends a bird 3 tiles towards its target that
  // hits every enemy it passes (BIRD) for bird_atk_scale × ATK phys + 脆弱 (damage_scale − 1, weak[limit] s: the client buff
  // weak[limit], whose buff-table row reads its length from the blackboard key weak[limit]); an operator deployed meanwhile gets
  // 【协同攻击】: his bird flies from it too, at his attack interval and with his ATK, and the aura is around it (JOINT);
  // +[start_cost] DP at once, then +[cost].cost DP every [cost].interval s; the first activation of the battle swaps the
  // base costs of the most (guard/caster/sniper first) and least expensive waiting ops. "风雪之眼变为可部署" is not
  // modelled (nobody deploys by hand in the auto battle).
  char_1045_svash2: (bb, chess, def) => {
    const t0 = talent(chess, 0), t1 = talent(chess, 1);
    const grid = skillGrid(chess, def) ?? [[0, 0], [0, 1]];
    const eyeId = chess?.skill?.overrideTokenKey ?? talentRec(chess, 0)?.tokenKey ?? 'token_10057_svash2_eagle2';
    const n = Math.max(1, num(bb.max_target, 6)), maxStacks = Math.max(1, num(bb.max_stack_cnt, 2));
    const PREF = ['WARRIOR', 'CASTER', 'SNIPER'];
    /**
     * Waiting (knocked-out) ops of his player split around the eye cost, and the one nearest to the eye (right side first).
     * @param {Battle} battle @param {Unit} unit
     */
    const waitingArea = (battle, unit) => {
      const eye = unit.mem.eyeCost ?? 0;
      const waiting = battle.allyUnits.filter((a) => isOp(a) && a !== unit && a.ownerId === unit.ownerId && !a.alive && !a.removed);
      const right = waiting.filter((a) => a.base.cost >= eye).sort((a, b) => a.base.cost - b.base.cost || a.id - b.id);
      const left = waiting.filter((a) => a.base.cost < eye).sort((a, b) => b.base.cost - a.base.cost || a.id - b.id);
      const pick = right.find((a) => PREF.includes(a.def?.profession)) ?? right[0] ?? left[0] ?? null;
      return { waiting, right, left, pick };
    };
    /** @param {Unit | null | undefined} a @param {number} v */
    const cutCost = (a, v) => {
      if (!a || !(v > 0)) return;
      a.mem.svashCostBase ??= a.base.cost;
      a.base.cost = Math.max(0, a.base.cost - v);
    };
    /** @param {Battle} battle @param {Unit} caster @param {number} atk */
    const slash = (battle, caster, atk) => {
      // PRTS 备注: the slash ignores 隐匿 and hits flying enemies (and its reveal makes them targetable afterwards)
      const hit = enemiesInGrid(battle, caster, grid, n, { ignoreStealth: true });
      for (const e of hit) {
        if (!e.alive) continue;
        // svash2_s_2[signal] (the slash's `_activeBuffs`; a redeployed operator's AOEDamage `_buffs`) comes before the damage: a
        // slash whose cold freezes its enemy meets the frozen RES
        battle.applyStatus(e, 'cold', { duration: num(bb.cold), source: caster });
        battle.applyStatus(e, 'reveal', { duration: num(bb.cold), source: caster });
        battle.dealDamage(caster, e, { amount: atk * num(bb.atk_scale, 1), type: 'phys', isSkill: true, tags: ['skill', 'svash2'] });
      }
      // `n`: the enemies it hit; `kn`: a redeployed operator's slash sounds each one's svash2_s_2[signal] (its AOEDamage `_buffs`,
      // audioSignal svash2_s_2[hit]) — his own hits are his ability's HIT.
      // `k` (docs/rules/audio.md 「재능·소환물 능력 소리」): his S2's slash — its ability's ON (no attack event; 2026-10-11); a waiting
      // operator's slash as it redeploys — svash2_s_2[build][effect] PlayAudio svash2_s_2[range] at it (2026-11-03)
      battle.fx('aoe', { x: caster.x + caster.fwd[1] * 1.5, y: caster.y + caster.fwd[0] * 1.5, id: caster.id, r: 2, skill: 'svash2', n: hit.length,
        ...(caster.def?.charId === 'char_1045_svash2' ? { k: 'svash2:s2' } : { k: 'svash2:range', kn: 'svash2:s2redhit' }) });
    };
    /**
     * The aura around `at` (himself, or the operator his bird is on). @param {Battle} battle @param {Unit} unit @param {Unit} at
     * @param {Map<Unit, number>} seen the time each enemy may be hit again from
     */
    const reveal = (battle, unit, at, seen) => {
      for (const e of enemiesInGrid(battle, at, grid, 0, { ignoreStealth: true })) {
        if (battle.time < (seen.get(e) ?? 0) - 1e-9) continue;
        seen.set(e, battle.time + REVEAL_EVERY);
        battle.applyStatus(e, 'reveal', { duration: REVEAL_FOR, source: unit });
      }
    };
    /**
     * svash2_s_3[idle_anim] finishes (its time is up, or BirdAura's cast ended — BuffDuringCastingFixed.OnCastFinish clears it):
     * IdleAnim turns him back to his deploy direction when he is idle; otherwise his IDLE state does as he next enters it
     * (`IdleState.OnEnter` → TryFaceToIdleDirection: ai.js faceIdle). @param {Battle} battle @param {Unit} unit @param {JointBird} st
     */
    const idleAnim = (battle, unit, st) => {
      if (st.idleAt == null) return;
      st.idleAt = null;
      if (idleNow(battle, unit)) battle._ev(['face', unit.id]);
      else unit.faced = true;
    };
    /**
     * The bird leaves the operator it was on (render: its effects end). Within IDLE_ANIM s BirdAura's cast ends with it and
     * clears svash2_s_3[idle_anim] (BuffDuringCastingFixed.OnCastFinish), whose ON_BUFF_FINISH casts IdleAnim now: when he is
     * idle, its Idle cuts Skill_3_Deploy (`signal` 'birdAura', `own`, `on` 0: render UnitView.onSignal).
     * @param {Battle} battle @param {Unit} unit @param {JointBird} st
     */
    const birdOff = (battle, unit, st) => {
      const idle = st.idleAt != null && idleNow(battle, unit);
      if (st.on) battle.fx('svashBird', { x: st.on.x, y: st.on.y, id: unit.id, ally: st.on.id, on: 0, ...(idle ? { signal: 'birdAura', own: 1 } : null) });
      st.on = null;
      idleAnim(battle, unit, st);
    };
    /** One turn of 【协同攻击】. @param {Battle} battle @param {Unit} unit @param {JointBird} st @param {number} dt */
    const jointTurn = (battle, unit, st, dt) => {
      if (st.on && !(st.on.alive && st.on.deployed && st.on.deploySeq === st.seq)) { birdOff(battle, unit, st); st.taken = st.once; }
      const got = st.next;
      st.next = null;
      if (got?.alive && got.deployed) {
        st.on = got; st.seq = got.deploySeq;
        st.left = JOINT.step; st.count = 0; st.need = JOINT.first; st.seen = new Map();
        // BirdAura's cast turns him to it (no u.faced: the turn back is IdleAnim's, not his next idle check's) and plays
        // Skill_3_Deploy at its own speed when he is idle (`signal` 'birdAura', `own`: render SIGNAL_CLIPS), until IdleAnim
        idleAnim(battle, unit, st);
        battle._ev(['face', unit.id, got.id]);
        const idle = idleNow(battle, unit);
        st.idleAt = battle.time + IDLE_ANIM;
        // svash2_s_3[target_bird_onuse] on it: its effect svash2_eagle_fly_01 while it lasts, and BirdAura cast on it — the aura
        // projectile_chr_svash2_s3 (svash2_skill_03_range_01) and its BORN. Its audioSignal svash2_s_3[bird_attach] has no bank.
        battle.fx('svashBird', { x: got.x, y: got.y, id: unit.id, ally: got.id, on: 1, k: 'svash2:s3born',
          ...(idle ? { signal: 'birdAura', own: 1, t: IDLE_ANIM } : null) });
      }
      if (st.idleAt != null && battle.time + 1e-9 >= st.idleAt) idleAnim(battle, unit, st);
      st.look -= dt;
      if (st.look <= TIMER_EPS) {
        st.look += JOINT.look;
        if (st.came && !st.taken) { st.next = st.came; st.taken = true; }
        st.came = null;
      }
      const at = st.on;
      if (!at) return;
      reveal(battle, unit, at, st.seen);
      st.left -= dt;
      if (st.left > TIMER_EPS) return;
      st.left += JOINT.step;
      st.count += JOINT.step;
      if (st.count < st.need - 1e-9) return;
      // the enemies are looked for from where `at` stands and faces, as his own attack picks them
      const keys = absoluteRangeKeys(grid, at.tileR, at.tileC, at.dir, 0);
      const t = trigFirst(battle, at, battle.enemiesInKeys(keys, unit, S3_PROFILE(unit)), 4);
      if (!t) return;
      st.count = 0; st.need = unit.s.interval;
      // BirdAttack_Ally → svash2_s_3[bird_on_target]: projectile_chr_svash2_s3_bird from `at` — its BORN, its trail along the flight
      // (render/fxgame.js svashBird), its `_effectsWhenHit` and HIT on each enemy it hits
      const dir = throwPassShot(battle, unit, effectiveProfile(unit), t,
        { isSkill: true, index: 0, attackId: ++battle._attackSeq, energy: 0, k: 'svash2:s3allyhit', moment: 'projectile_chr_svash2_s3_bird', momentOnVoid: true }, at);
      battle.fx('svashBird', { x: at.x, y: at.y, id: unit.id, ally: at.id, send: 1, dx: Math.round(dir.x * 1000) / 1000, dy: Math.round(dir.y * 1000) / 1000,
        k: 'svash2:s3allyborn' });
    };
    return {
      skills: lazySkills({
        skchr_svash2_1: () => ({
          kind: instantKind(chess, def),
          onStrike({ battle, unit }) {   // (periodic_cost, svash2_s_1[deck] on ON_SPELL_END)
            battle.after(PERIODIC_COST, () => { if (unit.alive && unit.deployed) battle.addDp(unit.ownerId, num(bb.cost)); }, { owner: unit });
            const { pick } = waitingArea(battle, unit);
            cutCost(pick, num(bb['svash2_s_1[deck].cost']));
            if (pick) pick.mem.svashShield = unit.s.maxHp * num(bb['svash2_s_1[deck].shield']);
            battle.fx('aoe', { x: unit.x, y: unit.y, id: unit.id, r: 1, skill: 'svash2Plan' });
          },
        }),
        skchr_svash2_3: () => ({
          kind: 'duration',
          // PRTS 备注 "可对空": the S3 attacks reach flying enemies (the guard's own attack does not)
          targeting: skillRange(chess, def, { canHitFly: true }),
          // his own buff svash2_s_3[self_bird_onuse] casts BirdAura_Self as it starts (no `_preDelay`, no `_waitForAttackEvent`):
          // the aura projectile_chr_svash2_s3's BORN
          startK: 'svash2:s3born',
          attack: {
            atkScale: num(bb.bird_atk_scale, 1),
            passShot: BIRD,
            // each attack sends his bird (svash2_s_3[trigger_self] → BirdAttack): projectile_chr_svash2_s3_bird_self's HIT
            hitK: 'svash2:s3hit',
          },
          onStart({ battle, unit }) {
            battle.addDp(unit.ownerId, num(bb['svash2_s_3[start_cost].cost']));
            unit.mem.svashDpAcc = 0;
            unit.mem.svashReveal = new Map();
            // PRTS 备注: while the swap is still to come, only the first operator deployed during the skill has 【协同攻击】;
            // once it was used, the next one deployed whenever nobody has it
            unit.mem.svashJoint = /** @type {JointBird} */ ({ once: !unit.mem.svashSwapped, taken: false, look: JOINT.look, came: null, next: null, on: null,
              seq: 0, left: 0, count: 0, need: 0, seen: new Map(), idleAt: null });
            if (!unit.mem.svashSwapped) { // 首次开启时交换…基础部署费用
              const { waiting } = waitingArea(battle, unit);
              const baseCost = (/** @type {Unit} */ a) => a.mem.svashCostBase ?? a.base.cost;
              const byCost = waiting.slice().sort((a, b) => baseCost(b) - baseCost(a) || a.id - b.id);
              const hi = byCost.find((a) => PREF.includes(a.def?.profession)) ?? byCost[0];
              const lo = byCost.filter((a) => a !== hi).pop();
              if (hi && lo) unit.mem.svashSwapped = true;   // (too few waiting: not used up — Svash2LRCardPositionSwap fails)
              if (hi && lo && baseCost(hi) !== baseCost(lo)) {
                const ch = baseCost(hi), cl = baseCost(lo);
                for (const [a, v] of [[hi, cl], [lo, ch]]) {
                  if (a.mem.svashCostBase != null) { a.base.cost = Math.max(0, v - (a.mem.svashCostBase - a.base.cost)); a.mem.svashCostBase = v; } else a.base.cost = v;
                }
              }
            }
          },
          onTick({ battle, unit, dt }) {
            const iv = Math.max(0.1, num(bb['svash2_s_3[cost].interval'], 2));
            unit.mem.svashDpAcc += dt;
            while (unit.mem.svashDpAcc >= iv - 1e-9) { unit.mem.svashDpAcc -= iv; battle.addDp(unit.ownerId, num(bb['svash2_s_3[cost].cost'], 1)); }
            reveal(battle, unit, unit, unit.mem.svashReveal);
            jointTurn(battle, unit, unit.mem.svashJoint, dt);
          },
          onEnd({ battle, unit }) {
            if (unit.mem.svashJoint) birdOff(battle, unit, unit.mem.svashJoint);
            unit.mem.svashJoint = null;
          },
        }),
        skchr_svash2_2: () => ({
          kind: 'charges', // DEFAULT (data): cast right before an attack on an enemy in his initial (melee) range
          // svash2_s_2 comes as the cast starts (BuffDuringCastingFixed): the cost cut (nearest to the eye, right side guard/caster/sniper
          // preferred), the waiting area sorted by cost again (SortDeck), then the slash for everyone left of the eye — the one just cut too
          // when its cost is below the eye's now
          onStart({ battle, unit }) {
            cutCost(waitingArea(battle, unit).pick, num(bb.cost));
            for (const a of waitingArea(battle, unit).left) a.mem.svashCasts = Math.min(maxStacks, num(a.mem.svashCasts) + 1);
          },
          onStrike({ battle, unit }) { slash(battle, unit, unit.s.atk); },   // (`_selectTargetTiming` 1)
        }),
      }),
      talents: [
        { install(battle, unit) { // 开放性开局
          const sp = num(t0.sp), mul = num(t0.respawn_time, 1);
          const left = (/** @type {Unit} */ a) => isOp(a) && a.ownerId === unit.ownerId && (a === unit || a.base.cost < num(unit.mem.eyeCost));
          battle.on('battleStart', () => {
            if (!on(unit) || !(sp > 0)) return;
            for (const a of battle.allies(unit.ownerId)) if (left(a) && a.skill) a.skill.gainSp(sp, 'talent');
          }, { owner: unit });
          const cardKey = `svash2:respawn:${unit.id}`;
          battle.on('deploy', (c) => {
            const a = c.unit;
            battle.removeBuff(a, cardKey);   // (the card buff below lasts until the next deployment)
            if (c.initial || !left(a) || !(a === unit || on(unit))) return;
            if (sp > 0 && a.skill) a.skill.gainSp(sp, 'talent');
          }, { owner: unit });
          battle.on('death', (c) => {
            const a = c.unit;
            if (!left(a) || a.alive || a.removed || !(a === unit || on(unit)) || !(mul > 0 && mul < 1)) return;
            // a card buff on this leave's redeploy time (read once its buffs ended, battle/deploy.js _remove)
            battle.addBuff(a, { key: cardKey, mods: { redeployMul: mul }, persist: true, allowDead: true });
          }, { owner: unit });
        } },
        { install(battle, unit) { // 雪境先驱
          const defv = num(t1.def), regen = num(t1.hp_recovery_per_sec_by_max_hp_ratio), after = num(t1.interval, 15);
          whileOn(battle, unit, AURA_IV, () => {
            const m = battle.time - unit.deployedAt >= after - 1e-9 ? 2 : 1;
            for (const a of battle.allies()) {
              if (isOp(a) && isKjerag(a)) battle.addBuff(a, { key: 'svash2:snow', duration: AURA_DUR, mods: mods({ defFlat: defv * m, hpRegenRatio: regen * m }) });
            }
          });
          battle.on('beforeStatus', (c) => {
            if (c.status === 'freeze' && c.target.side === 'ally' && c.target.findBuff('svash2:snow')) c.cancel = true;
          }, { owner: unit });
        } },
      ],
      install(battle, unit) {
        const tok = battle.tokenDef(eyeId, unit); // the owner's skill variant (DESIGN §16)
        unit.mem.eyeCost = num(tok?.stats?.cost, 14);
        if (selectedId(chess, def) === 'skchr_svash2_3') {
          // the client buff weak[limit] (the S3 projectile's `_buffData`, Projectile.RegisterBuffs): on before the bird's damage, so the
          // first hit is already on a 脆弱 enemy; a cancelled hit leaves it too. Its own effect: render/fxstatus.js HINT_FX
          const v = num(bb.damage_scale, 1) - 1;
          if (v > 0) onHitBy(battle, unit, (c) => {
            if (!c.dmg.isAttack || !c.dmg.isSkill || !c.target.alive) return;
            battle.applyStatus(c.target, 'fragile', { duration: num(bb['weak[limit]'], 2), value: v, source: unit, fxTag: 'weak[limit]' });
          }, 50, true);
          // S3: one bird an attack, towards the first enemy of the skill range by hatred alone — the client picks it anew as it
          // emits (Svash2EmitProjectileFixedDirection `_filterType` HATRED_DES: no blocked enemy first), flying ones too
          battle.on('beforeAttack', (c) => {
            if (c.attacker !== unit || !unit.skill?.active || !c.targets.length) return;
            c.targets = [trigFirst(battle, unit, battle.enemiesInKeys(unit.rangeKeys, unit, S3_PROFILE(unit)), 4) ?? c.targets[0]];
          }, { owner: unit, priority: 10 });
          // svash2_s_3[global] ON_OWNER_POST_BORN: any operator of our side (no summon) that stands up during the skill
          battle.on('deploy', (c) => {
            const st = unit.mem.svashJoint;
            if (st && unit.skill?.active && c.unit !== unit && isOp(c.unit)) st.came = c.unit;
          }, { owner: unit });
        }
        // waiting-area effects resolve when the op (re)deploys
        battle.on('deploy', (c) => {
          const a = c.unit;
          if (!isOp(a) || a.ownerId !== unit.ownerId) return;
          if (a.mem.svashCostBase != null) { a.base.cost = a.mem.svashCostBase; a.mem.svashCostBase = null; }
          if (num(a.mem.svashShield) > 0 && !c.initial) { // S1: 部署后获得…屏障
            battle.addBuff(a, { key: 'svash2:barrier', shield: a.mem.svashShield, visible: true, blockFx: true });
            a.mem.svashShield = 0;
          }
          const casts = num(a.mem.svashCasts);
          if (casts > 0 && !c.initial) {
            a.mem.svashCasts = 0;
            // the official deck buff svash2_s_2[build]: it triggers every 0.1 s from its deployment; a trigger with
            // `time` ≥ `first` slashes (its stacks one fewer, `first` + `next`), any other adds `interval` to `time`
            // (svash2_s_2[build_set] defaults first 1.0, next 0.4, interval 0.1) — the slashes 1.1 s and 1.6 s after it
            // stands (until 2026-11-03 all at once); one gone meanwhile (knocked out, withdrawn) slashes no more
            const seq = a.deploySeq;
            /** @type {{ time: number, first: number, left: number }} */
            const st = { time: 0, first: REDEPLOY_SLASH.first, left: casts };
            const loop = battle.every(REDEPLOY_SLASH.interval, () => {
              if (!a.alive || !a.deployed || a.deploySeq !== seq) { loop.cancel(); return; }
              if (st.time < st.first - 1e-9) { st.time += REDEPLOY_SLASH.interval; return; }
              slash(battle, a, a.s.atk);
              st.first = Math.abs(st.first + REDEPLOY_SLASH.next);
              if (--st.left <= 0) loop.cancel();
            }, { owner: unit });
          }
        }, { owner: unit });
      },
    };
  },
};
