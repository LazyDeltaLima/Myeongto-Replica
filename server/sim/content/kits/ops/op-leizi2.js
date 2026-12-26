// server/sim/content/kits/ops/op-leizi2.js — 司霆惊蛰 (char_1043_leizi2) 自选 operator kit: 6★ 解放者 (近卫), an owned-6★
// pick of the tier-5 and tier-6 自选 slots; every skill, both talents, the trait and her module (LIB-X) at every form.
// Kit contract and the 自选 rules: ../README.md ("How to add an operator (自选)").
//
// Forms (data/backups.json units.char_1043_leizi2, the DIY slot statuses): normal = E2 Lv1, skills at rank 4, no module;
// elite = E2 Lv60, rank 7, LIB-X at stage 1 (tier 5) or 3 (tier 6). Full potential (the owner's decision of 2026-10-07).
// Sources: character_table / skill_table / battle_equip_table (zh_CN, as built into backups.json); the client's battle
// logic — buff_template_data (leizi2_tr, leizi2_e_002_tr, leizi2_s_cast, leizi2_t_1[atk_up] / [on_calcul] / [fly] /
// [trigger] / [buff_start], leizi2_s_2[try_add_atk], leizi2_s_3), her charpack (Trait buff: triggerInterval 1; the
// "thunder" ability: `_maxCount` 15, `_resetCountList` 3…7, `_rangeCastDelay` 0.25; S1 abilities s1_m / s1_l / s1_r:
// `_preDelay` 0.3, ground selectors; S3 attack: projectile_char_leizi2_s3 every `_triggerDelta` 0.28 s), the skill prefabs
// (skchr_leizi2_1: leizi2_s_1 lifeTime 0.5; skchr_leizi2_2: the flood-fill selector `_depth` 3, `checkHeightType`) and
// the projectile prefabs (projectile_char_leizi2_t_1 / [start]: lands `_delayTime` 0.15 s after its cast, ground + air;
// projectile_char_leizi2_s3: speed 1, `_lifeTime` 3.1, `_keepAlreadyHitTime` 0.6, ground only, magical, modifier key
// "leizi2", rebounds off its source), her skeleton's clips (Skill_1_Begin 0.5 s with OnAttack at 0.3; Skill_2_Begin /
// Skill_3_Begin 0.5 s; Skill_1_End / Skill_2_End 0.933 s, Skill_3_End 0.833 s) — and PRTS 司霆惊蛰 (talent / skill 备注).
// The official map of a battle is its field (`rect`): stage tiles beyond it (another player's half) are no tiles here —
// no strike falls there, S2's range and S3's currents stop at its edge [ASSUMED].
// - Trait (解放者) "通常不攻击且阻挡数为0，技能未开启时40秒内攻击力逐渐提升至最高+200%且技能结束时重置攻击力": the librator
//   profile (professions.js: no attack and block 0 while the skill is off, ATK +atk / max_stack_cnt every second up to
//   +atk while it is off, reset when it ends). Module LIB-X “一念” "部署后获得+100%加成": its hidden talent init_atk
//   (leizi2_e_002_tr: init_atk / (atk / max_stack_cnt) stacks at each deployment) — the profile's rampInit (her DISPLAY
//   trait part carries no blackboard, unlike 玛恩纳's, so the kit hands it over).
// - T1 明断 "攻击范围内每个地块每秒有10%的概率落雷对所有敌人造成相当于攻击力100%的法术伤害。未开启技能时起飞；技能期间攻击时攻击
//   力提升至107%" (full potential: 111 %):
//   · the strikes (PRTS 备注's algorithm, the thunder ability's numbers): every 1.0333 s from each deployment, each tile of
//     her current attack range — first seen: a counter at a random 0…14; else +1, and at 15 the tile is struck and its
//     counter restarts at a random 3…7; counters outlive a tile leaving the range and die with the deployment. A strike
//     lands 0.15 s after its cast: atk_scale_t × ATK arts on every enemy she can select on that tile, air units too
//     (PRTS 可对空). Counting goes on while she is stunned or frozen: the thunder ability (Leizi2Talent1Ability) counts
//     and casts from its own interval timer in its tick, which runs whatever her state, with no check of its own
//     (official client).
//   · 起飞 while no skill runs (leizi2_t_1[fly] in her default mode only; gamedata_const ba.liftoff): flag `liftoff` —
//     no ground enemy selects her or is blocked by her (her block count is 0 then anyway). PRTS "开启技能时的降落动作与技能
//     结束时的起飞动作…期间自身不处于起飞状态，其中降落动作计入技能总时长": she lands at the cast and makes no attack for the
//     landing clip (S2 / S3 0.5 s, inside the skill's time; S1's attacks are its own), and after the skill she is up
//     again only when the take-off clip is over (S1 / S2 0.933 s, S3 0.833 s) — ground enemies may select her meanwhile;
//     her block count is the trait's 0 from the skill's end on.
//   · leizi2_t_1[on_calcul] (AtkScaleUp on ON_CALCULATE_DAMAGE while a skill runs; PRTS "对自身技能期间造成的所有伤害生效"):
//     ×atk_scale[skill_up] on every damage calculated from her for the skill's time (attacks, strikes, S1, currents, an
//     item's added damage). LIB-X stage 2+: the module talent's value (stage 3: 1.17).
// - T2 追责 "开启技能时，使攻击范围内所有地面地块落雷，对所有敌人造成相当于攻击力100%的法术伤害和2秒战栗" (full potential: 3 s): at every cast (each S1
//   charge too) every low tile of her attack range — the skill's, S2's flood fill included — is struck, ring by ring by
//   Manhattan distance from her tile (PRTS "自内向外"), 0.25 s per ring (the thunder `_rangeCastDelay`; 0.07 s under S1 —
//   leizi2_t_1[trigger] `_specialRangeCastDelay`), each landing 0.15 s after its cast: atk_scale_t2 × ATK arts and 战栗
//   (`tremble`) not_combat s on every enemy she can select there, air units too. The strikes start at the cast:
//   leizi2_t_1[trigger] is put on her by the landing ability of the skill's mode (S1 `Skill_1_Begin`, S2 / S3
//   `Skill_N_Begin`; a BuffToOwner on ON_CAST_START — the ability's cast, before any pre-delay; official client).
// - S1 浩气长存 (MANUAL, 可充能 3 次, data SEARCH): a 0.5 s skill (PRTS "技能持续0.5s"; skill prefab lifeTime 0.5) whose
//   range is the 3-19; no normal attack in it; 0.3 s after the cast (the abilities' `_preDelay`) three attacks — a 3-2 to
//   her left, her front and her right (PRTS: the 3-19 only explains the coverage) — each hit every ground enemy she can
//   select on it for attack@atk_scale_s1 × ATK physical (one on her own tile takes all three). "充能耗尽前特性不重置"
//   (leizi2_s_cast: the trait resets only when no charge is left): while a charge remains the ramp is kept.
// - S2 正霆摄威 (MANUAL, data SEARCH): at the cast her range becomes the low tiles reachable from hers in up to three 4-way
//   steps over the field (PRTS 备注: "任意高度类型为低地的地块以及干员自己所在的地块", "不存在地块数据的地块始终视为不合法";
//   a real attack range — rangeExtend applies), fixed for the skill; attacks hit attack@max_target_s2 targets for
//   attack@atk_scale_s2 × ATK physical, air units too (PRTS 攻击可对空); every lightning cast of hers while it runs
//   (leizi2_s_2[try_add_atk], the thunder ability's buffsToOwnerOnCast — 追责's strikes too) gives ATK +thunder_atk, up
//   to thunder_max_stack_cnt stacks, gone when it ends.
// - S3 天地通明 (MANUAL, data CUSTOM_RANGE on its 2-1): range 2-1, attack interval +base_attack_time s (flat), each attack
//   hits its target and every enemy within attack@range_radius of it for attack@atk_scale_s3 × ATK physical (air units
//   too: PRTS 普通攻击可对空); after each attack four currents leave the centre of the tile her target stood on as the
//   attack's cast started — up, right, down, left (screen directions), 0.28 s apart — the S3 attack's
//   InputTargetProjectileEmitter takes that tile at its OnCastStart, makes one on ON_SPELL_ON (the hit) and then waits
//   `_triggerDelta` before the next; the skill's end detaches that ability and drops the ones not made yet — at 1 tile/s
//   for 3.1 s, turning back as they enter a high tile, the field's edge or her own tile while she is on the ground
//   (ReboundMovement; PRTS "只在即将进入地块时进行反弹判定"; up again after the skill — leizi2_t_1[fly] — she lets them
//   pass), gone when she leaves (`_stopWhenSourceInvalid`) but not when the skill ends
//   (`_managedBySource` only lists them; nothing of hers finishes that list) — official client; each hits every ground
//   enemy she can select on its
//   tile for attack@atk_scale_current × ATK arts, each enemy at most every 0.6 s per current, and — while S3 runs
//   (leizi2_s_3 ON_OUTPUT_MODIFIER, modifier key "leizi2") — with `prob` to 战栗 it not_combat s.

import { num, talentBb, moduleBb, skillRec, batMod, up } from '../shared/tier1.js';
import { absoluteRangeKeys, tileKeyOf } from '../../../targeting.js';
import { toLocal } from '../../../dir.js';
import { COLS } from '../../../constants.js';
/** @import { KitFns, KitChess } from '../shared/tier1.js' */
/** @import { Battle } from '../../../Battle.js' */
/** @import { Unit } from '../../../units.js' */

const S1 = 'skchr_leizi2_1';
const S2 = 'skchr_leizi2_2';
const S3 = 'skchr_leizi2_3';
/** The skill ranges when a record carries none (data: 3-19, 2-1). */
const R3_19 = Object.freeze([[3, 0], [2, 0], [1, 0], [0, 0], [0, 1], [0, 2], [0, 3], [-1, 0], [-2, 0], [-3, 0]]);
const R2_1 = Object.freeze([[2, 0], [1, 0], [1, 1], [0, 0], [0, 1], [0, 2], [-1, 0], [-1, 1], [-2, 0]]);
/** S1's three attacks (PRTS 备注): a 3-2 to her front, her left and her right (facing-RIGHT offsets). */
const S1_ARMS = Object.freeze([
  Object.freeze([[0, 0], [0, 1], [0, 2], [0, 3]]),
  Object.freeze([[0, 0], [1, 0], [2, 0], [3, 0]]),
  Object.freeze([[0, 0], [-1, 0], [-2, 0], [-3, 0]]),
]);
/** skchr_leizi2_1 leizi2_s_1 lifeTime (PRTS "技能持续0.5s") and the s1_* abilities' `_preDelay`. */
const S1_TIME = 0.5;
/** The status S1's charge marks are drawn by (render/fxstatus.js STACK_FX). */
const CHARGE_MARK = 'skill:leizi2:chargeMark';
/** The s1_* abilities' `_preDelay`: a time, not a clip's event. */
const S1_STRIKE_AT = 0.3;
/** PRTS 明断 备注: "部署后每1.0333秒对自身当前攻击范围内所有地块执行计数判定" (31 ticks). */
const COUNT_IV = 31 / 30;
/** The thunder ability: a strike at `_maxCount` 15, then a restart at one of `_resetCountList` 3…7; a new tile 0…14. */
const COUNT_MAX = 15;
const RESET_MIN = 3;
const RESET_SPAN = 5;
/** projectile_char_leizi2_t_1 / [start] `_delayTime`: a strike lands this long after its cast. */
const STRIKE_DELAY = 0.15;
/** 追责: the thunder `_rangeCastDelay` per Manhattan ring; leizi2_t_1[trigger] `_specialRangeCastDelay` under S1. */
const RING_DELAY = 0.25;
const RING_DELAY_S1 = 0.07;
/** projectile_char_leizi2_s3: speed, lifetime, one hit per enemy per this long; the S3 attack's `_triggerDelta`. */
const CURRENT_SPEED = 1;
const CURRENT_LIFE = 3.1;
const CURRENT_REHIT = 0.6;
const CURRENT_GAP = 0.28;
/** leizi2_skill_03_hit's OnPlayAudioPlayer `_delayToEmit`. */
const S3_HIT_AUDIO = 0.13;
/** PRTS: "依次生成向上/向右/向下/向左移动的电流" — screen directions as [dRow, dCol] (row 0 is the bottom). */
const CURRENT_DIRS = Object.freeze([[1, 0], [0, 1], [-1, 0], [0, -1]]);
const FOUR = Object.freeze([[1, 0], [0, 1], [-1, 0], [0, -1]]);
const AIR = Object.freeze({ canHitFly: true });
const GROUND = Object.freeze({ canHitFly: false });
/** Her skeleton's landing clips (Skill_2_Begin / Skill_3_Begin; S1's is its own 0.5 s) and take-off clips (Skill_N_End). */
const LANDING = Object.freeze({ [S2]: 0.5, [S3]: 0.5 });
const TAKEOFF = Object.freeze({ [S1]: 0.933, [S2]: 0.933, [S3]: 0.833 });
const LIFTOFF_KEY = 'talent:leizi2:liftoff';
const SKILL_UP_KEY = 'talent:leizi2:skillUp';
const S2_ATK_KEY = 'skill:leizi2:thunderAtk';

const bbOf = (/** @type {KitChess} */ chess, /** @type {string} */ id) => skillRec(chess, id)?.bb ?? {};
/** Absolute tile keys of a grid at the unit's tile and facing. */
const keysOf = (/** @type {Unit} */ unit, /** @type {readonly (readonly number[])[]} */ grid) => absoluteRangeKeys(grid, unit.tileR, unit.tileC, unit.dir, 0);
/** A tile of the battle's field — the official map of a battle: no lightning falls on a stage tile beyond it. */
const onField = (/** @type {Battle} */ battle, /** @type {number} */ k) => battle.grid.inRect(Math.floor(k / COLS), k % COLS);

/**
 * A current of S3 starts or turns back (projectile_char_leizi2_s3: its one `_mainEffect`, turned along its way —
 * `_rotateToTarget` — and finished at its end, `_clearMainEffectWhenReached`): 'pulse' { id, skill: 'leizi2:current', n
 * its number, dx / dy its velocity in tiles / s (column / row), life its seconds left } where it is. Its rebounds hang on
 * her take-off, which can come within its life, so the view is told each one as it happens.
 * @param {Battle} battle @param {Unit} unit @param {{ x: number, y: number, dr: number, dc: number, life: number, n: number }} cur
 */
function currentFx(battle, unit, cur) {
  battle.fx('pulse', { x: cur.x, y: cur.y, id: unit.id, skill: 'leizi2:current', n: cur.n, dx: cur.dc * CURRENT_SPEED, dy: cur.dr * CURRENT_SPEED, life: Math.round(cur.life * 1000) / 1000 });
}

/**
 * S2's range: the tiles reachable from hers in up to three 4-way steps over low tiles (her own tile always; a tile
 * without data never — off the battle's field: the official map of a battle is its field, `rect`), as facing-RIGHT
 * offsets (PRTS 备注, the selector's `_depth` 3).
 */
/** @param {Battle} battle @param {Unit} unit */
function floodGrid(battle, unit) {
  const r0 = unit.tileR, c0 = unit.tileC;
  const seen = new Set([r0 * COLS + c0]);
  const cells = [[r0, c0]];
  let frontier = [[r0, c0]];
  for (let step = 0; step < 3 && frontier.length; step++) {
    const next = [];
    for (const [r, c] of frontier) {
      for (const [dr, dc] of FOUR) {
        const rr = r + dr, cc = c + dc, k = rr * COLS + cc;
        if (seen.has(k) || !battle.grid.inRect(rr, cc) || battle.grid.tile(rr, cc).height !== 'LOW') continue;
        seen.add(k);
        next.push([rr, cc]);
        cells.push([rr, cc]);
      }
    }
    frontier = next;
  }
  return cells.map(([r, c]) => toLocal(r - r0, c - c0, unit.dir));
}

/** @type {KitFns} */
export default {
  char_1043_leizi2: (bb, chess) => {
    const t0 = talentBb(chess, 0), t1 = talentBb(chess, 1);
    const hidden = moduleBb(chess);   // LIB-X: init_atk
    const b1 = bbOf(chess, S1), b2 = bbOf(chess, S2), b3 = bbOf(chess, S3);
    const s1 = skillRec(chess, S1), s3 = skillRec(chess, S3);
    const skillUp = num(t0['atk_scale[skill_up]'], 1);
    const s2Grid = [[0, 0]];          // this unit's S2 range, rebuilt at every cast
    // the range tiles S2's edge line shows (the `rangeKeys` array last sent and its keys) — null while it is not shown
    /** @type {{ keys: ReadonlyArray<number>, set: Set<number> } | null} */
    let edge = null;
    /** The cells of S2's edge line now, remembered as shown. @param {Unit} unit */
    const edgeOut = (unit) => {
      const keys = unit.rangeKeys ?? [];
      edge = { keys, set: new Set(keys) };
      return keys.map((k) => [k % COLS, Math.floor(k / COLS)]);
    };

    /** A lightning cast on tile `key` (T1's strikes, `accuse` = T2's): S2's stack at once, the strike 0.15 s later. */
    const cast = (/** @type {Battle} */ battle, /** @type {Unit} */ unit, /** @type {number} */ key, /** @type {boolean} */ accuse) => {
      const sk = unit.skill;
      if (sk && sk.active && sk.id === S2 && num(b2.thunder_atk) > 0) {
        battle.addBuff(unit, { key: S2_ATK_KEY, refresh: 'stack', stacks: 1, maxStacks: Math.max(1, Math.floor(num(b2.thunder_max_stack_cnt, 25))), mods: { atkPct: num(b2.thunder_atk) }, tags: ['skill'] });
      }
      const seq = unit.deploySeq;
      const r = Math.floor(key / COLS), c = key % COLS;
      // the strike's projectile (projectile_char_leizi2_t_1) creates its `_effectsToTileWhenStart` on the tile at the cast and
      // sounds its STOP as it lands — gone with her (`_stopWhenSourceInvalid`: `kcut`)
      battle.fx('lightning', { x: c, y: r, id: unit.id, skill: accuse ? 'leizi2:accuse' : 'leizi2:thunder', k: [['leizi2:thunder', STRIKE_DELAY]], kcut: 1 });
      battle.after(STRIKE_DELAY, () => {
        if (!up(unit) || unit.deploySeq !== seq) return;    // _stopWhenSourceInvalid
        const scale = num(accuse ? t1.atk_scale_t2 : t0.atk_scale_t, 1);
        for (const e of battle.enemiesInKeys([key], unit, AIR)) {
          if (!e.alive) continue;
          // (the thunder ability's `_activeBuffs` leizi2_t_1[buff_start], `force_not_combat` under 追责: before the damage)
          if (accuse && num(t1.not_combat) > 0) battle.applyStatus(e, 'tremble', { duration: num(t1.not_combat), source: unit });
          battle.dealDamage(unit, e, { amount: unit.s.atk * scale * unit.s.atkScaleMul, type: 'arts', tags: ['talent', accuse ? 'leizi2:accuse' : 'leizi2:thunder'], k: [] });   // (no HIT bank: its STOP, the fx above)
        }
      }, { owner: unit });
    };

    return {
      trait: {
        // LIB-X “一念” 部署后获得+100%加成: the trait's start (the module's hidden talent; her trait part has no blackboard)
        ...(num(hidden.init_atk) > 0 ? { rampInit: num(hidden.init_atk) } : {}),
        // S2 / S3: no attack while she lands (PRTS "降落动作计入技能总时长")
        canAttack: (b, u) => !(num(u.mem.leiziLandUntil) > b.time + 1e-9),
      },
      skills: {
        [S1]: {
          kind: 'duration',
          duration: S1_TIME,
          startK: 'leizi2:s1',            // S1_Landing's BuffToOwner (ON_CAST_START) audioSignal leizi2_t_1[s1]
          targeting: { rangeGrid: s1?.rangeGrid ?? R3_19 },
          attack: { noAttack: true },     // the three attacks below are the skill's
          onStart({ battle, unit, skill }) {
            const seq = unit.deploySeq, act = skill.activations;
            // S1_Landing's s1_m casts its leizi2_skill_01_start_01 as the abilities cast (their `_preDelay` counts from there)
            battle.fx('aoe', { x: unit.x, y: unit.y, radius: 3, id: unit.id, skill: 'leizi2:s1' });
            battle.after(S1_STRIKE_AT, () => {
              if (!up(unit) || unit.deploySeq !== seq || skill.activations !== act) return;
              // each of s1_l / s1_m / s1_r plays its `_hitEffects` leizi2_skill_01_hit on each enemy it strikes (one on her tile: three)
              const tgts = [];
              for (const arm of S1_ARMS) {
                for (const e of battle.enemiesInKeys(keysOf(unit, arm), unit, GROUND)) {
                  if (!e.alive) continue;
                  tgts.push(e.id);
                  // (each strike: its ability's HIT — s1_m / s1_l / s1_r share the file)
                  battle.dealDamage(unit, e, { amount: unit.s.atk * num(b1['attack@atk_scale_s1'], 1) * unit.s.atkScaleMul, type: 'phys', isSkill: true, tags: ['skill', 'leizi2:s1'], k: 'leizi2:s1hit' });
                }
              }
              // s1_m's ON (`_allowNoTarget`: with no enemy too)
              battle.fx('aoe', { x: unit.x, y: unit.y, radius: 3, id: unit.id, skill: 'leizi2:s1', tgts, k: 'leizi2:s1on' });
            }, { owner: unit });
          },
        },
        [S2]: {
          kind: 'duration',
          startK: 'leizi2:s2',            // S2_Landing's BuffToOwner (ON_CAST_START) audioSignal leizi2_t_1[s2]
          targeting: { rangeGrid: s2Grid, canHitFly: true, maxTargets: Math.max(1, Math.floor(num(b2['attack@max_target_s2'], 3))) },
          attack: { atkScale: num(b2['attack@atk_scale_s2'], 1) },
          onStart({ battle, unit, skill }) {
            const g = floodGrid(battle, unit);
            s2Grid.length = 0;
            for (const p of g) s2Grid.push(p);
            battle.refreshRange(unit);
            // S2 mode's attack shows its range's outline (`_edgeLineRendererEffectKey` leizi2_skill_02_range_line) while it is
            // attached: from the landing's end until the skill ends (S2_Landing's attack has none) — 'field' { id, cells };
            // its RangeLineEffectHandler draws it again at every change of her attack range (install: syncEdge)
            edge = null;
            const seq = unit.deploySeq, act = skill.activations;
            battle.after(LANDING[S2], () => {
              if (!up(unit) || unit.deploySeq !== seq || skill.activations !== act || !skill.active) return;
              battle.fx('field', { x: unit.x, y: unit.y, id: unit.id, cells: edgeOut(unit) });
            }, { owner: unit });
          },
          onEnd({ battle, unit }) { edge = null; battle.removeBuff(unit, S2_ATK_KEY); },
        },
        [S3]: {
          kind: 'duration',
          mods: { batPct: batMod(b3.base_attack_time, chess) },
          targeting: { rangeGrid: s3?.rangeGrid ?? R2_1, canHitFly: true },
          attack: {
            atkScale: num(b3['attack@atk_scale_s3'], 1),
            splashRadius: num(b3['attack@range_radius'], 1.65),
            splashScale: 1,
            // the S3 MeleeAttack's `_activeBuffs` leizi2_s3_hit[audio] (its audioSignal) and its hit effect leizi2_skill_03_hit
            // (on the target it was cast at: `_playOnlyIfInputTarget`), whose OnPlayAudioPlayer sounds `_delayToEmit` 0.13 s later
            strikeK: ['leizi2:s3buff', ['leizi2:s3hit', S3_HIT_AUDIO]],
            onHit({ battle, unit, x, y }) {
              // the currents leave the centre of the tile her input target stood on as this attack's cast started (the
              // emitter's OnCastStart: install's 'swing'), on the ground
              const from = unit.mem.leiziFrom;
              const x0 = from ? from[1] : Math.round(x), y0 = from ? from[0] : Math.round(y);
              const seq = unit.deploySeq, act = unit.skill?.activations;
              CURRENT_DIRS.forEach(([dr, dc], i) => {
                const spawn = () => {
                  // (the skill's end detaches the emitter: the currents not made yet are dropped)
                  const sk = unit.skill;
                  if (!up(unit) || unit.deploySeq !== seq || !sk || !sk.active || sk.id !== S3 || sk.activations !== act) return;
                  const cur = { x: x0, y: y0, dr, dc, life: CURRENT_LIFE, seq, hitAt: new Map(), n: (unit.mem.leiziCurN = (unit.mem.leiziCurN ?? 0) + 1) };
                  (unit.mem.leiziCurrents ??= []).push(cur);
                  currentFx(battle, unit, cur);
                };
                if (i === 0) spawn();
                else battle.after(CURRENT_GAP * i, spawn, { owner: unit });
              });
            },
          },
        },
      },
      talents: [
        { install(battle, unit) { // 明断: the strikes, 起飞 while no skill runs, ×atk_scale[skill_up] during a skill
          const lift = () => { if (up(unit)) battle.addBuff(unit, { key: LIFTOFF_KEY, flags: { liftoff: true }, tags: ['talent'] }); };
          battle.on('deploy', (c) => {
            if (c.unit !== unit) return;
            if (!unit.skill?.active) lift();
            if (c.move) return;
            // the strike counters: a new list with every deployment
            const seq = unit.deploySeq;
            const counters = new Map();
            battle.every(COUNT_IV, (b, sc) => {
              if (!up(unit) || unit.deploySeq !== seq) { sc.cancel(); return; }
              for (const k of unit.rangeKeys ?? []) {
                if (!onField(b, k)) continue;
                if (!counters.has(k)) { counters.set(k, b.rng.int(COUNT_MAX)); continue; }
                const n = counters.get(k) + 1;
                if (n >= COUNT_MAX) { counters.set(k, RESET_MIN + b.rng.int(RESET_SPAN)); cast(b, unit, k, false); } else counters.set(k, n);
              }
            }, { owner: unit });
          }, { owner: unit });
          battle.on('skillStart', (c) => {
            if (c.unit !== unit) return;
            battle.removeBuff(unit, LIFTOFF_KEY);
            unit.mem.leiziLandUntil = battle.time + (LANDING[/** @type {keyof typeof LANDING} */ (unit.skill?.id)] ?? 0);
          }, { owner: unit, priority: 50 });
          // (leizi2_t_1[atk_up]: ON_SKILL_START)
          battle.on('skillCast', (c) => {
            if (c.unit === unit && skillUp !== 1) battle.addBuff(unit, { key: SKILL_UP_KEY, tags: ['talent'] });
          }, { owner: unit });
          // leizi2_t_1[on_calcul] ON_CALCULATE_DAMAGE: AtkScaleUp, no filter of the damage
          battle.on('hit', (c) => {
            if (c.source === unit && !c.dmg.noCalc && c.dmg.type !== 'element' && unit.findBuff(SKILL_UP_KEY)) c.dmg.amount *= skillUp;
          }, { owner: unit, calc: true });
          battle.on('skillEnd', (c) => {
            if (c.unit !== unit) return;
            battle.removeBuff(unit, SKILL_UP_KEY);
            unit.mem.leiziLandUntil = 0;
            if (c.reason === 'death') return;
            // (the trait's own handler releases what she blocked) — 起飞 again once the take-off clip is over
            const seq = unit.deploySeq;
            battle.after(TAKEOFF[/** @type {keyof typeof TAKEOFF} */ (unit.skill?.id)] ?? 0, () => { if (unit.deploySeq === seq && !unit.skill?.active) lift(); }, { owner: unit });
          }, { owner: unit });
        } },
        { install(battle, unit) { // 追责: every cast strikes the low tiles of her range, ring by ring from her tile
          if (!(num(t1.atk_scale_t2) > 0)) return;
          battle.on('skillStart', (c) => {
            if (c.unit !== unit) return;
            const gap = unit.skill?.id === S1 ? RING_DELAY_S1 : RING_DELAY;
            const rings = new Map();
            for (const k of unit.rangeKeys ?? []) {
              const r = Math.floor(k / COLS), cc = k % COLS;
              if (!onField(battle, k) || !battle.grid.isLow(r, cc)) continue;
              const d = Math.abs(r - unit.tileR) + Math.abs(cc - unit.tileC);
              if (!rings.has(d)) rings.set(d, []);
              rings.get(d).push(k);
            }
            const seq = unit.deploySeq;
            for (const d of [...rings.keys()].sort((a, b) => a - b)) {
              const fire = () => { if (up(unit) && unit.deploySeq === seq) for (const k of rings.get(d)) cast(battle, unit, k, true); };
              if (d === 0) fire();
              else battle.after(d * gap, fire, { owner: unit });
            }
          }, { owner: unit });
        } },
      ],
      install(battle, unit) {
        const id = unit.skill?.id;
        if (id === S1) {
          // 充能耗尽前特性不重置: the trait resets the ramp on skillEnd (priority 0) — keep it while a charge remains
          battle.on('skillEnd', (c) => {
            if (c.unit === unit) unit.mem.leiziRamp = c.reason !== 'death' && (unit.skill?.charges ?? 0) > 0 ? num(unit.trait.ramp) : null;
          }, { owner: unit, priority: 100 });
          battle.on('skillEnd', (c) => {
            if (c.unit !== unit || unit.mem.leiziRamp == null) return;
            unit.trait.ramp = unit.mem.leiziRamp;
            unit.mem.leiziRamp = null;
            // (the trait's own status and stack count: leizi2_tr_effect[b] / [c] stay too — leizi2_s_cast finishes them only
            // with the last charge)
            if ((unit.trait.ramp ?? 0) > 0 && unit.alive) unit.trait.rampBuff();
          }, { owner: unit, priority: -100 });
          // S1's charge marks: the skill's extra ability holds leizi2_s_1[effect_controller] (a 0.1 s trigger), which keeps
          // [effect_1] / [effect_2] / [effect_3] (leizi2_skill_01_buff_01 / _02 / _03) while 1 / 2 / 3 charges are ready
          // (CompareCharSkillAvailableCnt) — skill or not (official client). The sim's charges are that count: a status whose
          // stack count is the charges (render/fxstatus.js STACK_FX 'skill:leizi2:chargeMark')
          let shown = 0;
          const marks = () => {
            const n = unit.alive && unit.deployed ? Math.max(0, unit.skill?.charges ?? 0) : 0;
            const was = unit.findBuff(CHARGE_MARK) ? shown : 0;   // (a death or a retreat clears the buffs)
            if (n === was) return;
            if (!n) battle.removeBuff(unit, CHARGE_MARK);
            else {
              if (!was) battle.addBuff(unit, { key: CHARGE_MARK, visible: true });
              battle.fx('stacks', { x: unit.x, y: unit.y, id: unit.id, buff: CHARGE_MARK, n });
            }
            shown = n;
          };
          battle.every(0.1, marks, { owner: unit });
          // (leizi2_s_1[ready] triggers the controller at the skill's start)
          battle.on('skillCast', (c) => { if (c.unit === unit) marks(); }, { owner: unit });
        }
        if (id === S2) {
          // S2's edge line follows every change of her attack range while it shows (the client's RangeLineEffectHandler
          // redraws on OnCharacterAttackRangeUpdate — 予愿安洁莉娜 S3's, kits op-aglna2.js syncEdge): a range buff coming or
          // going sends 'field' { id, cells }. A reference check first: the engine replaces the array on every rebuild
          battle.on('tick', () => {
            const keys = unit.rangeKeys ?? [];
            if (!edge || edge.keys === keys || !up(unit) || !unit.skill?.active || unit.skill.id !== S2) return;
            const was = edge.set;
            if (keys.length === was.size && keys.every((k) => was.has(k))) { edge.keys = keys; return; }
            battle.fx('field', { x: unit.x, y: unit.y, id: unit.id, cells: edgeOut(unit) });
          }, { owner: unit });
        }
        if (id !== S3) return;
        // S3: where its attack's currents will leave — the S3 attack's InputTargetProjectileEmitter takes the tile of its input
        // target (`startTile`) as the attack's cast starts (OnCastStart) and makes the currents there on ON_SPELL_ON
        battle.on('swing', (c) => {
          const t = c.unit === unit && unit.skill?.active && unit.skill.id === S3 ? c.targets?.[0] : null;
          const k = t ? tileKeyOf(t) : -1;
          if (c.unit === unit) unit.mem.leiziFrom = k < 0 ? null : [Math.floor(k / COLS), k % COLS];
        }, { owner: unit });
        // S3: the currents
        const scale = num(b3['attack@atk_scale_current']), prob = num(b3.prob), stop = num(b3.not_combat);
        // the currents' 战栗 is not a buff of the current but her own leizi2_s_3's, ON_OUTPUT_MODIFIER: rolled once the hit is
        // known not to be cancelled (a dodged one rolls nothing), before the target's ON_TAKE_DAMAGE and its HP
        const jolt = (/** @type {Unit} */ e) => {
          if (stop > 0 && unit.skill?.active && unit.skill.id === S3 && battle.rng.chance(prob)) battle.applyStatus(e, 'tremble', { duration: stop, source: unit });
        };
        battle.on('takeDamage', (c) => { if (c.source === unit && c.dmg.tags?.includes('leizi2:current')) jolt(c.target); }, { owner: unit, priority: 100 });
        battle.on('tick', ({ dt }) => {
          const list = unit.mem.leiziCurrents;
          if (!list || !list.length) return;
          const keep = [];
          for (const cur of list) {
            cur.life -= dt;
            if (cur.life <= 1e-9 || !up(unit) || unit.deploySeq !== cur.seq) continue;
            const nx = cur.x + cur.dc * CURRENT_SPEED * dt, ny = cur.y + cur.dr * CURRENT_SPEED * dt;
            const r = Math.round(ny), c = Math.round(nx);
            if (r !== Math.round(cur.y) || c !== Math.round(cur.x)) {
              // about to enter (r, c): back off the field's edge (the official map of a battle is its field [ASSUMED]), a high
              // tile (heightType 1) or her own tile while she stands on the ground (`_reboundWithCharSourceRoot` with her
              // `blockMode` 0: leizi2_t_1[fly] makes it FLY while she is up, and the currents pass her tile then) — official client
              const her = r === unit.tileR && c === unit.tileC && !unit.findBuff(LIFTOFF_KEY);
              if (!battle.grid.inRect(r, c) || battle.grid.tile(r, c).height === 'HIGH' || her) {
                cur.dr = 0 - cur.dr; cur.dc = 0 - cur.dc;
                currentFx(battle, unit, cur);
              } else { cur.x = nx; cur.y = ny; }
            } else { cur.x = nx; cur.y = ny; }
            keep.push(cur);
            for (const e of battle.enemiesInKeys([Math.round(cur.y) * COLS + Math.round(cur.x)], unit, GROUND)) {
              const at = cur.hitAt.get(e);
              if (!e.alive || (at != null && battle.time - at < CURRENT_REHIT - 1e-9)) continue;
              cur.hitAt.set(e, battle.time);
              const counted = e.s.flags.hitCount || e.s.flags.hitCountArts;   // (a 频次 unit's hit has no 'takeDamage')
              const dealt = battle.dealDamage(unit, e, { amount: unit.s.atk * scale * unit.s.atkScaleMul, type: 'arts', isSkill: true, tags: ['skill', 'leizi2:current'] });
              if (counted && dealt > 0 && e.alive) jolt(e);
            }
            if (!unit.alive) break;
          }
          unit.mem.leiziCurrents = keep;
        }, { owner: unit });
      },
    };
  },
};
