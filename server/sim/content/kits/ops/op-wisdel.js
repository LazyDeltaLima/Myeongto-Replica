// server/sim/content/kits/ops/op-wisdel.js — 维什戴尔 (char_1035_wisdel) 自选 operator kit — local patch: this fork's 선발
// kit (formerly kits/diy.js, docs/LOCAL-PATCH.md 「선발 오퍼레이터」) on upstream's 自选 framework; it replaces upstream's
// op-wisdel.js (the owner's rule: where the two differ, ours wins). 6★ 投掷手 (狙击); every skill, both talents, the trait,
// the module and the kit of her summon 魂灵之影 (token_10035_wisdel_wward). Kit contract: ../README.md ("How to add an
// operator (自选)"); `chess` = the composed 自选 record (shared/diy.js diyRecordOf), every number from it.
//
// Trait: every attack = the main blast + aftershocks (append_atk_scale × ATK, the module's enable_third_attack adds one,
// both SHOCK_AT after it: the shot's hit behaviours when it stops, `_delayAfterReached` 0.15) in the bombarder splash (0.9,
// PRTS 溅射半径一览: her shot's collider, SHOTS), ground only (S3 aside). 好礼: the main target takes main_atk_scale ×
// the hit AND × her aftershocks on it (PF projectile shock `_applyAtkScaleTraceTgt 1`; PRTS 「攻击倍率提升效果仅对普通攻击
// （含余震）生效」) and gets an 残影 (one, kept while she is on the field — BT wisdel_t_1[bomb] _finishDerivedBuffIfParentFinish,
// PRTS 「维什戴尔退场后消失」); an 残影 struck by her aftershock explodes with `prob` (S3: 100 %): bomb_atk_scale × ATK phys
// within range_radius (1.1, centre test, height ignored, air too) + stun 1 s, the mark is used up (wisdel_t_1[projectile_shock]:
// FinishBuffsById after its AOEDamage). 死魂灵的余息: on deploy a 魂灵之影 on the free tile of her range nearest to her (PRTS 备注:
// lowest distance first). 迷彩: granted when a shadow comes in with her on its x-5 (its tile + the 4 next to it), kept while
// that shadow lives (BT token_wisdel_passive[to_host] ON_BUFF_START CreateBuffInRange x-5; PRTS 「仅在登场时尝试给予维什戴尔
// 迷彩」; a 孤立 她 is not selected) — no distance polling.
// 魂灵之影 (shadowKit): no attack; once its skill is ready and a targetable GROUND enemy stands in her range (PF
// sktok_wisdel_wward SkillTrigger `_targetMotion 1`, `_fetchHost 1`; PRTS 「不可对空」) it casts on one — unmarked first
// (`_withoutThisBuff` wisdel_t_1[bomb]), then the usual target order; 0-2 SP to the SHADOW itself as its skill ends (BT
// token_wisdel_skill_end ModifySp _targetType BUFF_OWNER, forced; the prefab's BuffAfterSkill) — not to her. Its skill's
// ability (0.2 s, the SP held meanwhile; the enemy taken as it strikes, the cost back when there is none) fires
// projectile_chr_wisdel_token (`_mountPointType` MUZZLE, `_animKey` Attack, `_waitForAttackEvent` 1) at its Attack clip's
// OnAttack frame by its record (data `skillShots.sktok_wisdel_wward`: the muzzle → the enemy's hit point at `_speed` 15,
// shared/tier1.js shotPath; docs/rules/sim.md 「투사체의 출발·도착 점」), and where it reaches: arts (its ATK), 停顿, her 残影.
// S1 定点清算: the next attack — splash 1.1, 2 more aftershocks at append_atk_scale (S1_Shock's two shots, flying with the
// main one and stopping S1_SHOCKS_AT after they reach), every enemy the blast reaches (main, splash) stunned stun_duration s
// (表 「使所有目标晕眩」; S1_Stun's own shot — the aftershocks do not stun).
// S2 过载 = the second half of the 25 s: skill prefab skchr_wisdel_2 has `_isOverloadSkill` 1, and the client's
// BasicSkill.get_overloadRatio is 0.5 for such a skill — OverloadIfNecessary overloads once the remaining progress
// (1 − the ability's cooldownProgress, 2026-10-31: the second half of the cast) is ≤ that ratio (ON_OVERLOAD → buff
// wisdel_s_2[overload_start], mode 2); 2026-10-10, until then [ASSUMED]. Every
// attack becomes 4 shots of atk_scale_ol × ATK at random targets of her range (each a full blast with its aftershocks): the
// mode's MultiRangedAttack, `_additionalTimes` 3, `_triggerDelta` OL_GAP × the swing's scale apart, the target taken as each leaves
// (`_selectTargetTiming` 1) and its blast OL_DELAY later on the spot it was taken at (AttachToTarget `_delayToStart`, `_followTarget` 0);
// a stun ends the shots still to come.
// S3 爆裂黎明: splash 2.5 (projectile_chr_wisdel_s3's CircleCollider2D, SHOTS; PRTS 「攻击溅射半径2.5」); she targets
// and splashes air units, and the aftershocks hit them too (PF charpack S3 Selector and every projectile_chr_wisdel_s3
// component `_targetMotion 3`); 2 shades at the cast, the first with `sp` (3) SP (BT wisdel_s_3_token[add_sp]; PRTS
// 「初始技力分别为3sp（优先召唤）与0sp」).
// The skills' aftershock parameters live on their attack overrides (bound when the shot leaves — a bomb that lands after an
// instant / last-ammo skill ended still carries them).
// fx kinds the client draws / sounds from (render/fxgame.js, audio.js kitKeys: their `k`): 'explode' { by } (好礼's bomb),
// 'bombardShell' { id } (the overload shots), 'burst' { id: the shade } (魂灵之影's strike), 'summon', 'wisdelOverload' { form }
// (S2's overload begins: her model's overload clips).

import { COLS, TICK } from '../../../constants.js';
import { waitTurns } from '../../../projectiles.js';
import { sortEnemyTargets } from '../../../targeting.js';
import { attackTiming, laterSpell } from '../../../ai.js';
import { atDeployLimit } from '../../tokens.js';
import { talentBb, shotPath, shotCollider } from '../shared/tier1.js';
import { hypot } from '../../../detmath.js';
/** @import { KitFns, KitFn, KitChess, KitDef, KitSpec } from '../shared/tier1.js' */
/** @import { Battle } from '../../../Battle.js' */
/** @import { Unit } from '../../../units.js' */
/** @import { BuffRec } from '../../bonds/shared.js' */
/** @import { Profile } from '../../../professions.js' */
/** @import { ShotHit } from '../../../ai.js' */

/** @param {unknown} v */
const num = (v, d = 0) => (typeof v === 'number' && Number.isFinite(v) ? v : d);
/** @param {Unit | null | undefined} u */
const live = (u) => !!u && u.alive && u.deployed && !u.removed && !u.hidden;
/** @param {KitChess} chess @param {KitDef} def */
const selectedSkill = (chess, def) => chess?.skill?.skillId ?? def?.skill?.id ?? null;
/** Skill blackboard base_attack_time → engine batPct (a shortening is flat seconds, a lengthening scales). @param {unknown} v @param {KitDef} def */
function batOf(v, def) {
  const x = num(v);
  if (!x) return 0;
  if (x > 0) return x;
  return Math.max(-0.9, x / (num(def?.stats?.bat, 1) || 1));
}
const ANY = Object.freeze({ canHitFly: true });
const GROUND = Object.freeze({ canHitFly: false });
/** @param {Battle} battle @param {Unit} unit */
const inRange = (battle, unit) => battle.enemiesInKeys(unit.rangeKeys || [], unit, ANY);

/**
 * Her shots, whose CircleCollider2D is the blast (the record's `radius`, read by shotCollider): the trait's
 * projectile_chr_wisdel_default (0.9), S1's _s1 (1.1), S2's _s2 (0.9: the overload's shots) and S3's _s3 (2.5).
 */
const SHOTS = Object.freeze({ n: 'projectile_chr_wisdel_default', s1: 'projectile_chr_wisdel_s1', s2: 'projectile_chr_wisdel_s2', s3: 'projectile_chr_wisdel_s3' });
/** The hit behaviours of her shots: aftershocks when the shot stops, `_delayAfterReached` after it reaches (s). */
const SHOCK_AT = 0.15;
/** S1_Shock's two projectiles (projectile_chr_wisdel_s1_shock / _shock2): `_delayAfterReached` (s), and the HIT of each. */
const S1_SHOCKS = Object.freeze(/** @type {const} */ ([[0.5, 'wisdel:shock'], [0.65, 'wisdel:shock2']]));
/** S2_Overload's MultiRangedAttack `_triggerDelta` (s). */
const OL_GAP = 0.1;
/** projectile_chr_wisdel_s2 reaches this long (s) after it leaves: the turn after its `_delayToStart` 0.1 s (projectiles.js waitTurns). */
const OL_DELAY = (waitTurns(0.1) + 1) * TICK;
/** Her summon 魂灵之影 (T2 死魂灵的余息, S3 爆裂黎明). */
export const SHADOW = 'token_10035_wisdel_wward';
/** Buff key of her 残影 on an enemy / of the 迷彩 shadow `w` gave her. @param {Unit} host */
const markKey = (host) => `wis:mark:${host.id}`;
/** @param {Unit} w */
const camoKey = (w) => `wis:camou:${w.id}`;

/** The enemy a shadow strikes: a targetable ground enemy of `owner`'s range, unmarked first, then the usual order. @param {Battle} battle @param {Unit} owner @param {Unit} t */
function shadowTarget(battle, owner, t) {
  const pool = battle.enemiesInKeys(owner.rangeKeys || [], t, GROUND).filter((e) => e.alive);
  if (!pool.length) return null;
  const fresh = pool.filter((e) => !/** @type {BuffRec[]} */ (e.buffs).some((b) => b.key === markKey(owner)));
  const list = fresh.length ? fresh : pool;
  sortEnemyTargets(battle, t, list, null);
  return list[0];
}

/**
 * 魂灵之影: no attack; its skill (cast by its own tick once ready, with a ground enemy in 维什戴尔's range) shoots one enemy
 * (header): arts (its ATK), 停顿, her 残影 where its shot reaches; 0-2 SP to itself as its skill ends.
 * @param {Record<string, unknown>} bb @returns {KitSpec}
 */
function wisdelWard(bb) {
  const slug = num(bb.sluggish, 1), spMin = num(bb.sp_min, 0), spMax = num(bb.sp_max, 3);
  return {
    skill: {
      kind: 'instant',
      trigger: 'NEVER', // cast by the install below (her range, ground only — the data rule cannot see it)
      onStart({ battle, unit }) {
        const owner = unit.ownerUnit;
        const sk = /** @type {NonNullable<Unit['skill']>} */ (unit.skill);
        // the skill ability (RangedAttack, `_timeMode` 2: 0.2 s, its Attack clip fitted to it) by the skill's cast record
        // (data `cast`, tools/build-data.mjs tokenVariant): it strikes at the clip's OnAttack frame and is cast — the
        // SP held — until its action ends (skills.js castTiming, _spHeld)
        const { action } = sk.castTiming(), { wait, opts } = sk.strikeWait();
        let ended = false;
        // token_wisdel_skill_end: an integer of [sp_min, sp_max) to the shadow (BUFF_OWNER), forced (reason 'init') — the
        // prefab's BuffAfterSkill puts it as the skill ends: when its ability is no longer cast
        const end = () => {
          if (ended) return;
          ended = true;
          const sp = Math.floor(spMin + battle.rng() * Math.max(0, spMax - spMin));
          if (sp > 0) sk.gainSp(sp, 'init', false, { noText: true });   // (_dontShowSpUI)
        };
        battle.after(wait, () => {
          if (!live(unit)) return;
          // the target is taken as the ability strikes (`_selectTargetTiming` 1), by the selector that let it cast; none: the
          // ability ends for want of a target before its first spell, and the cost comes back as a forced SP modifier
          // (CastSkill `_recoverSpIfNoTarget`; docs/rules/sim.md 「스킬 능력이 시전 중이면 SP가 멈춘다」 SP 지급)
          const t = live(owner) ? shadowTarget(battle, owner, unit) : null;
          if (!t) { sk.strikeNoTarget(); end(); return; }
          // projectile_chr_wisdel_token by its record (tools/build-data.mjs tokenSkillShots); a shot whose enemy falls on the
          // way fizzles
          const shot = unit.def?.skillShots?.[unit.def?.skill?.id ?? ''] ?? null;
          const { speed, ends, flight } = shotPath(unit, shot, t);
          // src: the effects are in her bundles (kitofficial.js), the line from the shade's muzzle (`mount`) over the sim's
          // `flight` at the record's `speed`; its sounds: the skill's RangedAttack ON, then its shot's HIT as it reaches
          battle.fx('burst', { x: t.x, y: t.y, id: unit.id, src: owner.id, target: t.id, mount: shot?.mp, flight, speed, k: ['wisdel:tokenon', ['wisdel:token', flight]] });
          battle.addProjectile({ from: unit, target: t, speed, ends, visual: 'none', source: unit,
            onHit: (/** @type {ShotHit} */ c) => {
              const e = c.target;
              if (!e || !e.alive) return;
              // (its `_activeBuffs`: 停顿, 残影 — before the damage)
              battle.applyStatus(e, 'sluggish', { duration: slug, source: unit });
              battle.addBuff(e, { key: markKey(owner), duration: Infinity, source: owner, visible: true });
              battle.dealDamage(unit, e, { amount: unit.s.atk, type: 'arts', isSkill: true, tags: ['summon'] });
            } });
        }, { owner: unit, ...opts });
        battle.after(action, () => { if (live(unit)) end(); }, { owner: unit });
      },
    },
    trait: { noAttack: true },
    /** @param {Battle} battle @param {Unit} t */
    install(battle, t) {
      battle.on('tick', () => {
        const sk = t.skill, owner = t.ownerUnit;
        if (!live(t) || !sk || !sk.ready || sk.active || !t.canAct || t.s.flags.silence || !live(owner)) return;
        if (battle.time < sk.nextCastAt - 1e-9) return;   // (its skill ability's cooldown: skills.js _paceInstant)
        if (!shadowTarget(battle, owner, t)) return;
        sk.activate('DEFAULT');
      }, { owner: t });
      battle.on('death', (c) => { // its 迷彩 on her lasts while it lives
        const owner = t.ownerUnit;
        if (c.unit === t && owner) battle.removeBuff?.(owner, camoKey(t));
      }, { owner: t });
    },
  };
}

/**
 * What one blast of hers takes (wisdel's `blast`; `afterHitOf` gives all but the position).
 * @typedef {{ x: number, y: number, at: ReadonlyArray<readonly [number, string]>, scale?: number, radius?: number, after?: number,
 *   prob?: number, air?: boolean, primary?: boolean }} BlastOpts
 */
/** @type {KitFn} */
function wisdel(bb, chess, def) {
  const sid = selectedSkill(chess, def);
  const t0 = talentBb(chess, 0);
  const tb = chess?.trait?.bb || {};
  const append = num(tb['attack@append_atk_scale'], 0.5);
  /** The trait's aftershocks, [delay, sound]: the shot's own second (third) hit behaviour as it stops, so its own HIT `k`. @param {string} k @returns {Array<[number, string]>} */
  const shocks = (k) => (num(tb['attack@enable_third_attack']) ? [[SHOCK_AT, k], [SHOCK_AT, k]] : [[SHOCK_AT, k]]);
  const mainScale = num(t0['attack@main_atk_scale'], 1.15);
  const markProb = num(t0['attack@prob'], 0.15), bombScale = num(t0['attack@bomb_atk_scale'], 1.5);
  const bombStun = num(t0['attack@stun'], 1), bombR = num(t0['attack@range_radius'], 1.1);
  const splash = shotCollider(def, SHOTS.n, tb, 'attack@').radius, s1Splash = shotCollider(def, SHOTS.s1, bb).radius;
  const s2Splash = shotCollider(def, SHOTS.s2, bb).radius, s3Splash = shotCollider(def, SHOTS.s3, bb).radius;

  /** The 残影 of a target: explode it (prob `p`) — called by an aftershock of hers striking a marked enemy. @param {Battle} battle @param {Unit} unit @param {Unit} e @param {number} p */
  const tryBomb = (battle, unit, e, p) => {
    if (!e.alive || !/** @type {BuffRec[]} */ (e.buffs).some((b) => b.key === markKey(unit))) return;
    if (battle.rng() >= p) return;
    battle.removeBuff?.(e, markKey(unit));
    battle.fx('explode', { x: e.x, y: e.y, r: bombR, by: unit.id, k: 'wisdel:bomb' });
    for (const v of battle.foesInRadius(e.x, e.y, bombR, true)) {
      battle.applyStatus(v, 'stun', { duration: bombStun, source: unit });   // (AOEDamage `_buffs`: before the damage)
      battle.dealDamage(unit, v, { amount: unit.s.atk * bombScale, type: 'phys', isSkill: true, tags: ['talent', 'wisdelBomb'], k: [] });
    }
  };
  /** @param {Battle} battle @param {Unit} unit @param {Unit | null | undefined} e */
  const mark = (battle, unit, e) => {
    if (!e?.alive || !live(unit)) return;
    battle.addBuff(e, { key: markKey(unit), duration: Infinity, source: unit, visible: true });
  };
  /**
   * One blast at (x, y) (the main target `main`): splash + aftershocks of `after` × ATK, one per `at` [s after it, the HIT it
   * sounds on each enemy] (× main_atk_scale on the main target). `prob` = the 残影 explosion chance of the aftershocks;
   * `air` = air units are hit too (S3). `primary` = the engine already dealt the main hit and its splash.
   * @param {Battle} battle @param {Unit} unit @param {Unit} main @param {BlastOpts} opts
   */
  const blast = (battle, unit, main, { x, y, scale = 1, radius = splash, at, after = append, prob = markProb, air = false, primary = false }) => {
    if (!primary) {
      for (const e of battle.foesInRadius(x, y, radius, true)) {
        if (e.isFlying && !air) continue;
        battle.dealDamage(unit, e, { amount: unit.s.atk * scale * (e === main ? mainScale : 1), type: 'phys', isAttack: true, isSplash: e !== main, tags: ['wisdelShot'], k: [] });
      }
    }
    mark(battle, unit, main);
    const seq = unit.deploySeq;
    for (const [when, k] of at) {
      battle.after(when, () => {
        if (unit.deploySeq !== seq) return;
        const foes = battle.foesInRadius(x, y, radius, true).filter((e) => !e.isFlying || air);
        if (foes.length) battle.fx('kitHit', { x, y, id: unit.id, k, n: foes.length });
        for (const e of foes) {
          if (!e.alive) continue;
          tryBomb(battle, unit, e, prob);   // (wisdel_t_1[projectile_shock], a buff of the aftershock's hit: before its damage)
          battle.dealDamage(unit, e, { amount: unit.s.atk * after * (e === main ? mainScale : 1), type: 'phys', isSplash: true, tags: ['aftershock'], k: [] });
        }
      }, { owner: unit });
    }
  };
  /** A profile `afterHit` running `blast` with the given parameters on the engine's hit. @param {Omit<BlastOpts, 'x' | 'y'>} opts @returns {NonNullable<Profile['afterHit']>} */
  const afterHitOf = (opts) => (battle, unit, target, info) => blast(battle, unit, target, { x: info.x, y: info.y, primary: true, ...opts });

  /** A shadow coming in: 迷彩 for her while it lives, when she stands on its x-5 and may be selected by it (孤立). @param {Battle} battle @param {Unit} unit @param {Unit} w */
  const grantCamo = (battle, unit, w) => {
    if (!live(unit) || !battle.allySelectable(unit, w)) return;
    if (Math.abs(unit.tileR - w.tileR) + Math.abs(unit.tileC - w.tileC) > 1) return;
    battle.addBuff(unit, { key: camoKey(w), duration: Infinity, flags: { camou: true }, status: 'camou', source: w });
  };
  /** A shade on the free deployable tile of her range nearest to her, or none when no tile fits. Deployable = on a board
   *  of this field (Battle.onFieldBoard): a teammate's half counts; a boss field's hand / 临时整备区 rows and a solo boss
   *  field's empty half do not (upstream #557, docs/rules/sim.md).
   * @param {Battle} battle @param {Unit} unit */
  const placeWard = (battle, unit, sp = 0) => {
    if (atDeployLimit(battle, unit, SHADOW)) return null; // `_checkTokenMaxDeployCnt` of her talent's and S3's spawn
    const tiles = [...(unit.rangeKeys || [])].map((k) => [Math.floor(k / COLS), k % COLS])
      .filter(([r, c]) => battle.grid.inRect(r, c) && battle.onFieldBoard(r, c) && battle.grid.canStand(r, c, { ranged: true }) && !battle.isReservedTile?.(r, c, null, unit))
      .sort((a, b) => hypot(a[0] - unit.tileR, a[1] - unit.tileC) - hypot(b[0] - unit.tileR, b[1] - unit.tileC) || a[1] - b[1]);
    for (const [r, c] of tiles) {
      // the shade's kit is given here (content/index.js resolves no token kit for it)
      const w = battle.spawnToken(unit, SHADOW, r, c, { anySource: true, kit: wisdelWard(battle.tokenDef(SHADOW, unit)?.skill?.bb ?? {}) });
      if (w) {
        if (sp > 0) w.skill?.gainSp(sp, 'init', false, { noText: true });   // wisdel_s_3_token[add_sp]: _dontShowSpUI
        battle.fx('summon', { x: w.x, y: w.y, id: w.id, src: unit.id });
        grantCamo(battle, unit, w);
        return w;
      }
    }
    return null;
  };

  const s3 = sid === 'skchr_wisdel_3';
  const s1Stun = num(bb.stun_duration, 1);
  return {
    // the trait's aftershocks and the talents are this kit's own blast (it replaces the branch's afterHit)
    // (a shot of S2's — its targeting makes it `isSkill` — is projectile_chr_wisdel_s2, its aftershocks on its own collider;
    // the engine's splash of it is the trait's, the same 0.9; S1 and S3 have their own afterHit)
    trait: { splashRadius: splash, afterHit: (battle, unit, target, info) => afterHitOf(info.isSkill ? { at: shocks('wisdel:s2'), radius: s2Splash } : { at: shocks('wisdel:n') })(battle, unit, target, info) },
    skills: {
      // 定点清算 (AUTO, attack SP): the next attack — wider splash, 2 more aftershocks at append_atk_scale, every target stunned
      skchr_wisdel_1: {
        kind: 'instant',
        attack: {
          splashRadius: s1Splash,
          // the main target and every splash victim, once, after the blast's damage: the stun is a third shot of its own (S1_Stun,
          // projectile_chr_wisdel_s1_bomb: no damage, the same speed and circle), let go behind S1_Common's; the aftershocks do not stun
          onEachHit({ battle, unit, target }) {
            if (target?.alive && target.side === 'enemy') battle.applyStatus(target, 'stun', { duration: s1Stun, source: unit });
          },
          afterHit: afterHitOf({ at: [...shocks('wisdel:s1'), ...S1_SHOCKS], after: num(bb.append_atk_scale, 0.9), radius: s1Splash }),
        },
      },
      // 饱和复仇: ATK +atk, base attack time −0.7 s, 3 targets; 过载 (second half): 4 shots at random targets
      skchr_wisdel_2: {
        kind: 'duration',
        mods: { atkPct: num(bb.atk), batPct: batOf(bb.base_attack_time, def) },
        targeting: { maxTargets: 3 },
      },
      // 爆裂黎明: 2 shades (≤ 3, kept; the first with `sp` SP), ATK +atk, base attack time ×(1 + 2.9), atk_scale_3, splash
      // 2.5, air units targeted and hit (aftershocks too), 残影 100 %, ammo
      skchr_wisdel_3: {
        kind: 'ammo', ammo: Math.max(1, Math.floor(num(bb['attack@trigger_time'], 6))),
        mods: { atkPct: num(bb.atk), batPct: batOf(bb.base_attack_time, def) },
        targeting: { canHitFly: true },
        attack: {
          atkScale: num(bb['attack@atk_scale_3'], 1.9), splashRadius: s3Splash, groundOnly: false, canHitFly: true,
          swingK: 'wisdel:s3mark',   // AimEff marks the target as the attack starts: wisdel_s_3_mark[target]'s audioSignal
          afterHit: afterHitOf({ at: shocks('wisdel:s3'), radius: s3Splash, prob: num(bb['attack@prob'], 1), air: true }),
        },
        onStart({ battle, unit }) {
          for (let i = 0; i < Math.max(1, num(bb.max_cnt, 2)); i++) placeWard(battle, unit, i === 0 ? num(bb.sp) : 0);
        },
      },
    },
    talents: [
      { install(battle, unit) { // 好礼: the main target takes main_atk_scale × the attack; her 残影 leave with her
        battle.on('hit', (c) => {
          if (c.source !== unit || !c.dmg?.isAttack || c.dmg.isSplash || c.dmg.tags?.includes('wisdelShot')) return;
          c.dmg.mul = num(c.dmg.mul, 1) * mainScale;
        }, { owner: unit });
        // S1's shot: S1_Common's projectile_chr_wisdel_s1 HIT, on each enemy of its blast (its aftershocks: `blast`'s `at`)
        if (sid === 'skchr_wisdel_1') battle.on('hit', (c) => {
          if (c.source === unit && c.dmg.isAttack && c.dmg.isSkill) c.dmg.k = 'wisdel:s1';
        }, { owner: unit, calc: true }); // the S1 attack's own hit sound
        battle.on('death', ({ unit: u }) => {
          if (u !== unit) return;
          for (const e of battle.enemies) if (/** @type {BuffRec[]} */ (e.buffs).some((b) => b.key === markKey(unit))) battle.removeBuff?.(e, markKey(unit));
        }, { owner: unit });
      } },
      { install(battle, unit) { // 死魂灵的余息: a shade on deploy (迷彩: placeWard → grantCamo)
        battle.on('deploy', ({ unit: u }) => { if (u === unit) battle.after(0, () => { if (live(unit)) placeWard(battle, unit); }, { owner: unit }); }, { owner: unit });
      } },
    ],
    install(battle, unit) {
      if (sid !== 'skchr_wisdel_2') return;
      // 过载: the second half of 饱和复仇 — each attack is 4 shots at random targets of her range at atk_scale_ol
      const overload = () => {
        const sk = unit.skill;
        if (!sk?.active || sk.id !== 'skchr_wisdel_2') return false;
        const total = num(sk.duration, 25), left = num(sk.timeLeft, total);
        return left <= total / 2;
      };
      // (2026-10-06) the main shot's atk_scale_ol lives on her own profile (a copy, like 丰川祥子 S2) — ai.js performAttack
      // never read back a `beforeAttack` ctx.profile, so the main shot kept the full scale. Restored when the overload
      // ends; re-applied when Battle._setupUnit resolves a fresh profile. Checked every step (the scheduled phase runs
      // before the allies attack; at 0.2 s the main shot and the 4 shots could disagree for up to 0.2 s), and the 4 shots
      // follow the applied profile, not a fresh overload() reading.
      battle.every(battle.dt, () => {
        const on = live(unit) && overload();
        const m = unit.mem;
        if (on) {
          if (unit.profile === m.olProfile) return;
          m.olBase = unit.profile;
          if (!m.olBase) return;
          unit.profile = m.olProfile = { ...m.olBase, atkScale: num(bb['attack@atk_scale_ol'], 0.7) };
          // the overload is a model form (charpack mode S2_Overload: render/units.js FORMS), ending with the skill
          unit.atkSub = true;   // its attack ability from now: S2_Overload's, ready at once (ai.js updateAlly: `Unit.SwitchMode`)
          // (its 过载 sound: wisdel_s_2[overload_start] ON_BUFF_START PlayAudio WISDEL_S_OVERLOAD)
          if (unit.form !== 'overload') { unit.form = 'overload'; battle.fx('wisdelOverload', { x: unit.x, y: unit.y, id: unit.id, form: 'overload', k: 'wisdel:s2ovs' }); }
        } else if (m.olProfile) {
          if (unit.profile === m.olProfile) unit.profile = m.olBase;
          m.olProfile = m.olBase = null;
          unit.atkSub = false;
          if (unit.form === 'overload') unit.form = null;   // (the client view ends it with the skill: endsWithSkill)
        }
      }, { owner: unit, immediate: true });
      battle.on('beforeAttack', (ctx) => {
        if (ctx.attacker !== unit || !unit.mem.olProfile || unit.profile !== unit.mem.olProfile) return;
        const pool = inRange(battle, unit).filter((e) => !e.isFlying);
        if (!pool.length) return;
        ctx.targets = [battle.rng.pick(pool)];
        const gap = OL_GAP * attackTiming(unit).scale;
        /** @param {number} left */
        const shot = (left) => {
          const p2 = inRange(battle, unit).filter((e) => !e.isFlying);
          const t = p2.length ? battle.rng.pick(p2) : null;
          if (t) {
            const { x, y } = t;
            battle.after(OL_DELAY, () => {
              const hits = battle.foesInRadius(x, y, s2Splash, true).some((e) => !e.isFlying);   // (HIT: none on an emptied spot)
              battle.fx('bombardShell', { x, y, id: unit.id, r: s2Splash, t: 0, ...(hits ? { k: 'wisdel:s2' } : null) });
              blast(battle, unit, t, { x, y, radius: s2Splash, at: shocks('wisdel:s2'), scale: num(bb['attack@atk_scale_ol'], 0.7) });
            });
          }
          if (left > 1) laterSpell(battle, unit, gap, () => shot(left - 1));
        };
        laterSpell(battle, unit, gap, () => shot(3));
      }, { owner: unit, priority: 5 });
    },
    // the shades she owns are kept between her S3 casts; s3 flag for readers
    meta: { s3 },
  };
}

/** @type {KitFns} */
export default {
  char_1035_wisdel: (bb, chess, def) => wisdel(bb, chess, def),
};
