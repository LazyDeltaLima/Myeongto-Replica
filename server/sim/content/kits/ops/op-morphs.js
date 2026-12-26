// server/sim/content/kits/ops/op-morphs.js — 莫菲丝 (char_4152_morphs) 自选 operator kit: 6★ 塑灵术师 (术师), an owned-6★ pick of
// the tier-5 and tier-6 自选 slots (CN-only so far: the CN 2.8.01 tables); every skill, both talents, the trait, the module SOC-X
// 低语时光 at every form, and the kit of her summon 卡尔顿 (token_10073_morphs_ghost). Kit contract and the 自选 rules:
// ../README.md ("How to add an operator (自选)").
//
// Forms (data/backups.json units.char_4152_morphs): normal = E2 Lv1, skills at rank 4, no module; elite = E2 Lv60, rank 7, the
// module at stage 1 (tier 5: trait atk_scale only) or 3 (tier 6: talent 2 damage_scale / pen_per_stack raised — talentBb reads
// the merged values). Full potential. Sources: character_table / skill_table / battle_equip_table / the token row (zh_CN, as
// built into backups.json), PRTS 莫菲丝 (备注: "仅有依靠一技能与三技能的攻击伤害可触发“必定重生”"), and the official client's battle
// data (her charpack, the token prefab token_10073_morphs_ghost, the skill and equip prefabs, buff templates morphs_t_1 /
// [combo], morphs_t_2 / [penetrate], morphs_s_1 / [hurt_sleep], morphs_s_2, nightmare, morphs_s_3 — 公式 behaviour checked
// against the client).
//
// - Trait (塑灵术师) "攻击造成法术伤害，可以通过击倒敌人生成召唤物，可攻击到自身召唤物阻挡的敌人": ranged arts; the tiles of the
//   enemies her 卡尔顿 block are her targets too (Battle.setExtraRange, re-read every tick). SOC-X adds "且攻击力提升至115%"
//   (trait bb atk_scale): her damage on an enemy one of her 卡尔顿 blocks × atk_scale.
// - T1 卡尔顿一箩筐: an enemy knocked out on her range (anyone's) queues one 卡尔顿 on its tile while she has fewer than the cap
//   (max_token_cnt; + talent@skill_token_cnt_add while S2 / S3 runs), else stacks one at once. Queued summons are made one
//   every 0.1 s: the hinted tile when free (a low melee tile of her range), else a free one of her range — one with a ground
//   enemy on it, else the nearest to a ground enemy she can select, else any (PRTS 备注); no tile or at the cap ⇒ the stack.
//   The stack (morphs_t_1[combo], at most 1): a 卡尔顿 not yet stacked — the one on the hinted tile, else on one of the four
//   around it, else any (PRTS 备注) — gets block +block_cnt and is healed to full (禁疗 ignored); every one stacked ⇒ the
//   lowest-HP one is healed to full. A stacked 卡尔顿 strikes its target once more with every normal attack (ATK × 1 arts, sleepers too),
//   and the first damage that would knock it out is cancelled instead: the stack goes and it is healed to full (it "loses
//   its stack": one re-summon roll, one T2 rush, one S1 star). A 卡尔顿 knocked out (1 + its stack times) is re-summoned on its
//   tile with spawn_prob, always (spawn_prob_morphs) when she knocked it out (IfTargetEqual on the killer: her S1 / S3 damage and
//   the S3 transfer) or her S1 / S3 damage took its stack (the damage's source: the transfer has none).
// - T2 碰碰撞圆舞曲: a 卡尔顿 knocked out (1 + stack times) or losing its stack rushes at a random enemy on the x-1 around it
//   (its prefab's MorphsGhostDeadSelector; sleepers too): on arrival (she still up) her one DoT on that enemy — every interval s for damage_duration s her ATK ×
//   damage_scale arts (restarted by a new rush, never two at once). Every damage her 卡尔顿 deal to an enemy, and every tick of
//   that DoT, gives the enemy one 穿透 stack (≤ morphs_t_2[penetrate].max_stack_cnt): her damage on it ignores pen_per_stack
//   RES per stack. They are gone when she leaves.
// - S1 群星高高挂 (2 charges, data DEFAULT): at the OnAttack frame of the cast, her ATK × base_atk_scale × (1 + extra_atk_scale ×
//   stars) arts on every enemy of her range (blocked tiles included; sleepers too) and on every 卡尔顿 on the field (GlobalRange; any 莫菲丝's: PRTS 备注); the stars (≤
//   max_stack_cnt, spent by the cast) come one per 卡尔顿 knocked out (+ its stack) and one per stack lost while she holds S1.
//   Her normal attack still cannot hit a sleeper (morphs_s_1[hurt_sleep] is the skill damage's).
// - S2 闹钟静悄悄 (36 s): ATK / ASPD up, max_target targets, sleepers hit, nightmares first. Every damage of hers or of her 卡尔顿
//   puts its target to sleep (attack@sleep s) with attack@sleep_prob. A sleeping enemy falls into a 噩梦 (every 0.1 s; the
//   status `nightmare`, 6 s whatever the sleep's length: it can be hit and blocked by anyone and no sleep lands meanwhile),
//   queuing one 卡尔顿 on its tile (her range not required). It wakes once the damage it took since — anyone's — reaches 40 % of
//   the max HP it had then: every enemy within 1.0 takes her last S2 ATK × attack@wake_atk_scale arts. A 噩梦 that runs out
//   ends without a blast (ON_NIGHTMARE_WAKE comes from the damage alone). One that outlasts the skill goes on.
// - S3 美梦无尽时 (32 s): range 3-21, ATK up, max_target targets × attack@atk_scale (sleepers hit), and attack@splash_atk_scale on
//   the other enemies and the 卡尔顿 (any 莫菲丝's: PRTS 备注) within 1.5 of each target; spawn_cnt_start 卡尔顿 queued at the cast, the cap +add, a 卡尔顿
//   knocked out also queues one more (no tile) with talent@skill_spawn_prob. Physical and arts damage she takes (no DoT):
//   damage_ghost_scale of it goes as sourceless pure damage to the lowest-HP 卡尔顿 on the field (of any 莫菲丝; ties: the
//   highest 仇恨值), and she takes 1 − damage_morphs_resistance of it; no 卡尔顿, nothing moves.
//   S3's "干员部署在卡尔顿所在位置时会将其击倒" (morphs_s_3[token]: an operator card may be built over the 卡尔顿, whose
//   ON_ENTITY_WILL_OVERLAP knocks it out — checked against the official client) never happens in this mode, so nothing models it:
//   no card is deployed by hand in battle, and an operator comes onto the field only on its home tile, on the tile it lies on
//   (倒地干员) or on a tile its kit or a hand switch (bands, 特质) has just freed — tiles no 卡尔顿 is made on (Battle.isReservedTile, Battle.downOn).
//   docs/rules/diy.md 「선발 추가 모피어스」.
// - Effects and sounds (the official buff templates and projectile; render/fx/kitofficial.js, docs/rules/audio.md 「키트가 사건에
//   싣는 소리 키」): a new stack 'grow' sounds morphs_upgrade (morphs_t_1[upgrade]: no effect; a heal-only stack, morphs_token_heal,
//   neither); S1's damage is the moment skchr_morphs_1 (its `_hitEffects`); a 噩梦 starting sounds morphs_nightmare_start
//   (morphs_s_2[nightmare]); its wake 'aoe' names the enemy (`tgt`: [nightmare_listener]'s ON_NIGHTMARE_WAKE effect) and sounds
//   morphs_nightmare_wake_aoe; the T2 rush is projectile_chr_morphs_ghost_dead from the 卡尔顿 (BORN as it leaves, HIT as it lands).

import { num, talentBb, traitBb, skillRec, up, onDamagedOrVoid, emitRec, shotPath, shotCollider } from '../shared/tier1.js';
import { absoluteRangeKeys, aggroCmp, canTargetEnemy } from '../../../targeting.js';
import { bodyInRange } from '../../../body.js';
import { COLS } from '../../../constants.js';
import { hypot } from '../../../detmath.js';
import { RANGE_GRIDS } from '../../garrisons/shared.js';
/** @import { KitFns, KitChess, KitSpec, Bb } from '../shared/tier1.js' */
/** @import { Battle } from '../../../Battle.js' */
/** @import { Unit } from '../../../units.js' */
/** @import { Scheduled } from '../../../battle/hooks.js' */
/** @import { HitEv, DamagedEv } from '../../support/index.js' */
/** @typedef {{ hint: number[] | null, anyRange: boolean }} MorphsQueued */
/** @typedef {{ left: number, timer: Scheduled | null }} MorphsDot */
/**
 * Her state for the battle: the summon queue, her 卡尔顿, the S1 stars, the 穿透 stacks and T2 DoTs per enemy, the
 * last S2 ATK (the wake blast's).
 * @typedef {{ queue: MorphsQueued[], ghosts: Unit[], timer: Scheduled | null, stars: number, pen: Map<Unit, number>,
 *   dots: Map<Unit, MorphsDot>, s2Atk: number }} MorphsState
 */
/** @typedef {{ unit: Unit, reason?: string, killer?: Unit | null }} DeathEv */
/** @typedef {{ source: Unit | null, target: Unit, amount: number, dmg: HitEv['dmg'], credit: Unit | null }} TakeEv */

const S1 = 'skchr_morphs_1';
const S2 = 'skchr_morphs_2';
const S3 = 'skchr_morphs_3';
export const GHOST = 'token_10073_morphs_ghost';
/** The summon queue: one summon / stack every 0.1 s. */
const QUEUE_EVERY = 0.1;
/** The 噩梦 poll (sleepers → 噩梦, the last S2 ATK). */
const NIGHTMARE_EVERY = 0.1;
/** The client's buff table row `nightmare`: blackboard `duration` and `nightmare_wake_hp_ratio`. */
const NIGHTMARE_TIME = 6, WAKE_RATIO = 0.4;
/** The wake blast's radius. */
const WAKE_RADIUS = 1.0;
/** morphs_s_2[wake_burst]: its lifetime (blackboard `duration`); its end sets the blast off. */
const WAKE_KEY = 'morphs:wakeBurst', WAKE_BURST = 0.01;
/** S3's projectile: its CircleCollider2D `radius` is the splash radius around each target (shotCollider). */
const S3_SHOT = 'projectile_chr_morphs_s3';
/** The T2 rush's projectile (data `shot.emits.morphs_t_2`: TRACE 3 tiles / s from the 卡尔顿's FOOT point). */
const RUSH_SHOT = 'projectile_chr_morphs_ghost_dead';
const STACK_KEY = 'morphs:stack';
/** S1's damage: the moment of its `_hitEffects` (render/fx/kitofficial.js `hit`). */
const S1_MOMENT = S1;

/** @param {KitChess} chess @param {string} id @returns {Bb} */
const bbOf = (chess, id) => skillRec(chess, id)?.bb ?? {};
/** @param {number} r @param {number} c */
const tileKey = (r, c) => r * COLS + c;
/** @param {Unit} unit @returns {MorphsState} */
const stateOf = (unit) => unit.mem.morphs ?? (unit.mem.morphs = {
  queue: [], ghosts: [], timer: null, stars: 0, pen: new Map(), dots: new Map(), s2Atk: 0 });
/** Her 卡尔顿 on the field. @param {Unit} unit */
const ghostsUp = (unit) => stateOf(unit).ghosts.filter((s) => up(s));
/** Her own attack range (no extra keys). @param {Unit} unit */
const ownRange = (unit) => new Set(absoluteRangeKeys(unit.liveRangeGrid ?? unit.rangeGrid ?? [[0, 0]], unit.tileR, unit.tileC, unit.dir, 0));
/** @param {Unit} u */
const stacked = (u) => !!u.mem.morphsStacked;
/** Lowest HP first, then the highest 仇恨值. @param {Unit} a @param {Unit} b */
const byHp = (a, b) => a.hp - b.hp || aggroCmp(a, b);
/** Every 卡尔顿 on the field, whoever made it. @param {Battle} battle */
const allGhosts = (battle) => battle.allyUnits.filter((a) => a.alive && a.deployed && a.mem.morphsOwner);
/** An enemy in a 噩梦 (of any 莫菲丝). @param {Unit} e */
const inNightmare = (e) => !!e.s.flags.nightmare;
/** What the summon tile's selector takes: ground enemies (`_targetMotion` WALK) she can select. */
const GROUND = { canHitFly: false };
/** @param {Unit} unit @param {string} id */
const running =(unit, id) => unit.skill?.id === id && !!unit.skill.active;

/** @type {KitFns} */
export default {
  char_4152_morphs: (bb, chess, def) => {
    const t0 = talentBb(chess, 0), t1 = talentBb(chess, 1);
    const s3Splash = shotCollider(def, S3_SHOT).radius;
    const maxCnt = num(t0.max_token_cnt, 4), blockAdd = num(t0.block_cnt, 1);
    const spawnProb = num(t0.spawn_prob), spawnProbHer = num(t0.spawn_prob_morphs, 1);
    const rushScale = num(t1.damage_scale), penPer = num(t1.pen_per_stack);
    const penMax = num(t1['morphs_t_2[penetrate].max_stack_cnt'], 18);
    const dotEvery = num(t1.interval, 0.1), dotTicks = Math.max(1, Math.round(num(t1.damage_duration, 0.5) / dotEvery));
    const traitScale = num(traitBb(chess).atk_scale, 1);
    const b1 = bbOf(chess, S1), b2 = bbOf(chess, S2), b3 = bbOf(chess, S3);
    const s3 = skillRec(chess, S3);

    /** The cap: max_token_cnt, + the skill's add while S2 / S3 runs. @param {Unit} unit */
    const capOf = (unit) => maxCnt + (running(unit, S2) ? num(b2['talent@skill_token_cnt_add'])
      : running(unit, S3) ? num(b3['talent@skill_token_cnt_add']) : 0);

    /** Free low melee tiles of her range: those with a ground enemy, else the nearest to one, else all. @param {Battle} battle @param {Unit} unit @returns {number[][]} */
    const spawnTiles = (battle, unit) => {
      /** @type {number[][]} */
      const free = [];
      for (const k of ownRange(unit)) {
        const r = Math.floor(k / COLS), c = k % COLS;
        if (battle.grid.inRect(r, c) && !battle.isReservedTile(r, c) && battle.grid.canStand(r, c, { ranged: false })) free.push([r, c]);
      }
      const foes = battle.enemies.filter((e) => canTargetEnemy(unit, e, GROUND));
      if (!foes.length) return free;
      const withEnemy = free.filter(([r, c]) => foes.some((e) => Math.round(e.y) === r && Math.round(e.x) === c));
      if (withEnemy.length) return withEnemy;
      const far = free.map(([r, c]) => Math.min(...foes.map((e) => hypot(e.x - c, e.y - r))));
      const least = Math.min(...far);
      return free.filter((_, i) => far[i] <= least + 1e-9);
    };
    /** @param {Battle} battle @param {Unit} unit @param {number[]} t @param {boolean} anyRange */
    const tileOk = (battle, unit, t, anyRange) => {
      const [r, c] = t;
      return Number.isInteger(r) && Number.isInteger(c) && battle.grid.inRect(r, c) && (anyRange || ownRange(unit).has(tileKey(r, c)))
        && !battle.isReservedTile(r, c) && battle.grid.canStand(r, c, { ranged: false });
    };

    /** The stack near `tile` (or, every one stacked, the heal of the lowest). @param {Battle} battle @param {Unit} unit @param {number[] | null} tile */
    const stackOne = (battle, unit, tile) => {
      const list = ghostsUp(unit);
      if (!list.length) return false;
      const fresh = list.filter((s) => !stacked(s));
      const steps = (/** @type {Unit} */ s) => (tile ? Math.abs(s.tileR - tile[0]) + Math.abs(s.tileC - tile[1]) : Infinity);
      const s = fresh.find((g) => steps(g) === 0) ?? fresh.find((g) => steps(g) === 1) ?? fresh[0] ?? list.slice().sort(byHp)[0];
      if (fresh.length) {
        s.mem.morphsStacked = true;
        battle.addBuff(s, { key: STACK_KEY, mods: { blockCnt: blockAdd }, persist: true, allowDead: true, tags: ['talent'] });
      }
      battle.heal(s, s, s.s.maxHp, { self: true, ignoreHealFree: true });
      // morphs_t_1[upgrade] sounds morphs_upgrade on the 卡尔顿 it stacks; the heal of an all-stacked one (morphs_token_heal) is silent
      battle.fx('grow', { x: s.x, y: s.y, id: s.id, ...(fresh.length ? { k: 'morphs:upgrade' } : {}) });
      return true;
    };

    /** A new 卡尔顿 on [r, c]. @param {Battle} battle @param {Unit} unit @param {number} r @param {number} c */
    const makeGhost = (battle, unit, r, c) => {
      const s = battle.spawnToken(unit, GHOST, r, c, { kit: ghostKit(unit), dir: unit.dir, anySource: true });
      if (!s) return null;
      s.mem.morphsOwner = unit;
      stateOf(unit).ghosts.push(s);
      battle.fx('summon', { x: s.x, y: s.y, id: s.id, src: unit.id });
      return s;
    };

    /** Process the queue head. @param {Battle} battle @param {Unit} unit */
    const step = (battle, unit) => {
      const st = stateOf(unit);
      if (!up(unit)) { st.queue.length = 0; return; }
      const q = st.queue.shift();
      if (!q) return;
      if (ghostsUp(unit).length < capOf(unit)) {
        let tile = q.hint && tileOk(battle, unit, q.hint, q.anyRange) ? q.hint : null;
        if (!tile) { const opts = spawnTiles(battle, unit); tile = opts.length ? battle.rng.pick(opts) : null; }
        if (tile && makeGhost(battle, unit, tile[0], tile[1])) return;
      }
      stackOne(battle, unit, q.hint);
    };
    /** Queue `n` summons. @param {Battle} battle @param {Unit} unit @param {number} n @param {number[] | null} [hint] @param {boolean} [anyRange] */
    const queue = (battle, unit, n, hint = null, anyRange = false) => {
      const st = stateOf(unit);
      for (let i = 0; i < n; i++) st.queue.push({ hint, anyRange });
      if (st.timer || !st.queue.length) return;
      st.timer = battle.every(QUEUE_EVERY, (/** @type {Battle} */ b, /** @type {Scheduled} */ sc) => {
        if (!st.queue.length) { sc.cancel(); st.timer = null; return; }
        step(b, unit);
      }, { owner: unit });
    };

    /** One 穿透 stack of hers on `e`. @param {Unit} unit @param {Unit} e */
    const penOne = (unit, e) => {
      const pen = stateOf(unit).pen;
      pen.set(e, Math.min(penMax, (pen.get(e) ?? 0) + 1));
    };

    /** Her T2 DoT on `e` (one per enemy; a new rush restarts it). @param {Battle} battle @param {Unit} unit @param {Unit} e */
    const dotOn = (battle, unit, e) => {
      const dots = stateOf(unit).dots;
      const cur = dots.get(e);
      if (cur) { cur.left = dotTicks; return; }
      /** @type {MorphsDot} */
      const d = { left: dotTicks, timer: null };
      dots.set(e, d);
      d.timer = battle.every(dotEvery, (/** @type {Battle} */ b, /** @type {Scheduled} */ sc) => {
        if (!up(unit) || !e.alive || d.left <= 0) { sc.cancel(); if (dots.get(e) === d) dots.delete(e); return; }
        d.left--;
        b.dealDamage(unit, e, { amount: unit.s.atk * rushScale, type: 'arts', ignoreSleep: true, ignoreSelect: true, tags: ['talent', 'dot', 'morphs:t2'] });
        penOne(unit, e);
      }, { owner: unit });
    };
    /**
     * T2: 卡尔顿 `s` rushes at a random enemy on the x-1 around it — projectile_chr_morphs_ghost_dead (morphs_t_2's
     * EmitProjectileUseAbilitySelector: `_hookStartPoint` BUFF_OWNER — the 卡尔顿 holding the buff —, `_mountPoint` FOOT, its
     * Spine transform: the model's root) to the enemy's hit point at its record's speed; its flight and BORN sound as it
     * leaves (`from` the 卡尔顿, which may have fallen; `mount` FOOT, `flight` the view's time, `speed` its record's), its HIT sound as it lands
     * on a living target.
     * @param {Battle} battle @param {Unit} unit @param {Unit} s
     */
    const rush = (battle, unit, s) => {
      if (!up(unit) || !(rushScale > 0)) return;
      const { x, y } = s;
      const foes = battle.enemiesInKeys(absoluteRangeKeys(RANGE_GRIDS['x-1'], s.tileR, s.tileC, s.dir, 0), unit, { ...unit.profile, hitSleep: true });
      if (!foes.length) return;
      const target = battle.rng.pick(foes);
      const rec = emitRec(unit, RUSH_SHOT);
      const { speed, ends, flight } = shotPath(s, { speed: rec.speed }, target);   // (FOOT: no `from`, the root)
      battle.fx('kitHit', { x, y, src: unit.id, from: s.id, tgt: target.id, mount: rec.points[0].mp, flight, speed, k: 'morphs:rush' });
      battle.addProjectile({ from: { x, y }, target, speed, ends, visual: 'none', source: unit,
        onHit: (/** @type {{ target: Unit | null }} */ ctx) => {
          if (ctx.target) battle.fx('kitHit', { x: ctx.target.x, y: ctx.target.y, id: ctx.target.id, src: unit.id, k: 'morphs:rushHit' });
          if (up(unit) && target.alive) dotOn(battle, unit, target);
        } });
    };

    /** A re-summon roll for a 卡尔顿 lost on `tile` (`byHer`: she did it). @param {Battle} battle @param {Unit} unit @param {number[]} tile @param {boolean} byHer */
    const regen = (battle, unit, tile, byHer) => {
      if (!up(unit)) return;
      if (running(unit, S3) && battle.rng() < num(b3['talent@skill_spawn_prob'])) queue(battle, unit, 1, null);
      if (battle.rng() < (byHer ? spawnProbHer : spawnProb)) queue(battle, unit, 1, tile);
    };
    /** A 卡尔顿 knocked out once or losing its stack: the re-summon roll, the T2 rush, the S1 star. @param {Battle} battle @param {Unit} unit @param {Unit} s @param {boolean} byHer */
    const lost = (battle, unit, s, byHer) => {
      regen(battle, unit, [s.tileR, s.tileC], byHer);
      rush(battle, unit, s);
      if (unit.skill?.id === S1) stateOf(unit).stars = Math.min(num(b1.max_stack_cnt, 5), stateOf(unit).stars + 1);
    };

    /** 卡尔顿 kit. @param {Unit} owner @returns {KitSpec} */
    const ghostKit = (owner) => ({
      skill: null,
      // arts melee; sleepers too. A stacked one strikes its target once more with every normal attack (morphs_t_1[combo])
      trait: {
        hitSleep: true,
        afterHit(/** @type {Battle} */ b, /** @type {Unit} */ me, /** @type {Unit} */ target) {
          if (!stacked(me) || !target || !target.alive || target.side !== 'enemy') return;
          b.dealDamage(me, target, { amount: me.s.atk, type: 'arts', ignoreSleep: true, tags: ['summon', 'morphs:combo'] });
        },
      },
      talents: [],
      install(battle, me) {
        battle.on('takeDamage', (/** @type {TakeEv} */ ctx) => {
          if (ctx.target !== me) return;
          // the stack takes the first knock-out: cancelled, the stack goes, healed to full
          if (stacked(me) && ctx.amount >= me.hp) {
            ctx.amount = 0;
            me.mem.morphsStacked = false;
            battle.removeBuff(me, STACK_KEY);
            battle.heal(me, me, me.s.maxHp, { self: true, ignoreHealFree: true });
            lost(battle, owner, me, ctx.source === owner);   // MODIFIER_SOURCE: none on the S3 transfer
          }
        }, { owner: me });
      },
    });

    return {
      skills: {
        [S1]: {
          // data charges (maxChargeTime 2); the cast's OnAttack frame
          // (its targets are taken as the cast starts, `_selectTargetTiming` 0; it strikes with none of them left, `_allowNoTarget`)
          onStart({ battle, unit, skill }) {
            skill.castPick = [...battle.enemiesInKeys(unit.rangeKeys, unit, { ...unit.profile, hitSleep: true }), ...allGhosts(battle)];
          },
          onStrike({ battle, unit, skill }) {
            const st = stateOf(unit);
            const n = st.stars;
            st.stars = 0;
            const amount = unit.s.atk * num(b1.base_atk_scale) * (1 + num(b1.extra_atk_scale) * n);
            for (const e of skill.castPick) {
              // the moment is the ability's `_hitEffects` (morphs_skill_01_hit_01): AbilityStandard.OnCastOnTarget plays it
              // without reading the damage result, so a dodged or shielded hit shows it too
              if (e.alive) battle.dealDamage(unit, e, { amount, type: 'arts', isSkill: true, ignoreSleep: true, tags: ['skill', 'morphs:s1'], moment: S1_MOMENT, momentOnVoid: true });
            }
            battle.fx('aoe', { x: unit.x, y: unit.y, radius: 2, id: unit.id, skill: 'morphs:s1', n });
          },
        },
        [S2]: {
          kind: 'duration',
          mods: { atkPct: num(b2.atk), aspd: num(b2.attack_speed) },
          attack: {
            maxTargets: Math.max(1, Math.floor(num(b2['attack@max_target'], 4))),
            hitSleep: true,
            // 噩梦 first (the order otherwise kept)
            pickEnemies: (/** @type {Unit[]} */ cands) => [...cands.filter(inNightmare), ...cands.filter((e) => !inNightmare(e))],
          },
          onStart({ unit }) { stateOf(unit).s2Atk = unit.s.atk; },
        },
        [S3]: {
          kind: 'duration',
          targeting: { rangeGrid: s3?.rangeGrid ?? null },
          mods: { atkPct: num(b3.atk) },
          attack: {
            maxTargets: Math.max(1, Math.floor(num(b3['attack@max_target'], 2))),
            atkScale: num(b3['attack@atk_scale'], 1),
            hitSleep: true,
            // the other enemies and the 卡尔顿 within 1.5 of each target × splash
            onHit({ battle, unit, target }) {
              if (!target) return;
              const amount = unit.s.atk * num(b3['attack@splash_atk_scale']);
              const near = battle.foesInRadius(target.x, target.y, s3Splash, true).filter((e) => e !== target && e.alive);
              const ghosts = allGhosts(battle).filter((s) => hypot(s.x - target.x, s.y - target.y) <= s3Splash);
              for (const e of [...near, ...ghosts]) battle.dealDamage(unit, e, { amount, type: 'arts', isSkill: true, isSplash: true, ignoreSleep: true, tags: ['skill', 'morphs:s3'] });
            },
          },
          onStart({ battle, unit }) {
            queue(battle, unit, Math.max(0, Math.floor(num(b3.spawn_cnt_start, 4))), null);
          },
        },
      },
      talents: [
        { install(battle, unit) {
          // 卡尔顿一箩筐: a knock-out on her range
          battle.on('death', (/** @type {DeathEv} */ ctx) => {
            const e = ctx.unit;
            if (!e || e.side !== 'enemy' || ctx.reason !== 'killed' || !up(unit)) return;
            if (!bodyInRange(e, ownRange(unit))) return;
            if (ghostsUp(unit).length < capOf(unit)) queue(battle, unit, 1, [Math.round(e.y), Math.round(e.x)]);
            else stackOne(battle, unit, [Math.round(e.y), Math.round(e.x)]);
          }, { owner: unit });
          // a 卡尔顿 of hers knocked out: 1 + its stack times
          battle.on('death', (/** @type {DeathEv} */ ctx) => {
            const s = ctx.unit;
            if (!s || s.mem.morphsOwner !== unit || ctx.reason !== 'killed') return;
            const n = 1 + (stacked(s) ? 1 : 0);
            s.mem.morphsStacked = false;
            for (let i = 0; i < n; i++) lost(battle, unit, s, ctx.killer === unit);
          }, { owner: unit });
          // (her 卡尔顿 leave with her: content/tokens.js installOwnerExit) her 穿透 stacks and DoTs end
          battle.on('death', (/** @type {DeathEv} */ ctx) => {
            if (ctx.unit !== unit) return;
            const st = stateOf(unit);
            st.queue.length = 0;
            st.pen.clear();
            st.dots.clear();
          }, { owner: unit });
        } },
        { install(battle, unit) {
          // 碰碰撞圆舞曲: her damage ignores the 穿透 stacks' RES
          battle.on('hit', (/** @type {HitEv} */ ctx) => {
            if (ctx.source !== unit || !ctx.target || ctx.target.side !== 'enemy' || ctx.dmg.noCalc) return;
            const n = stateOf(unit).pen.get(ctx.target) ?? 0;
            if (n > 0 && penPer > 0) ctx.dmg.resIgnoreFlat += n * penPer;
            // SOC-X: × atk_scale on an enemy one of her 卡尔顿 blocks
            if (traitScale !== 1 && ctx.target.blockedBy && stateOf(unit).ghosts.includes(ctx.target.blockedBy)) ctx.dmg.amount *= traitScale;
          }, { owner: unit, calc: true }); // morphs_t_2[pen], morphs_e_002_tr ON_CALCULATE_DAMAGE
        } },
      ],
      install(battle, unit) {
        const st = stateOf(unit);
        // the enemies her 卡尔顿 block are her targets too (S1 / S2 then cast as she attacks them: her attack state, skills.js _autoDefault)
        const blockedKeys = () => {
          if (!up(unit)) return [];
          const keys = [];
          for (const s of ghostsUp(unit)) for (const e of s.blocking) if (e.alive && e.blockedBy === s) keys.push(tileKey(Math.round(e.y), Math.round(e.x)));
          return [...new Set(keys)].sort((a, b) => a - b);
        };
        battle.on('tick', () => {
          if (!up(unit)) return;
          const uniq = blockedKeys();
          const cur = unit.extraRangeKeys ?? [];
          if (uniq.length === cur.length && uniq.every((k, i) => k === cur[i])) return;
          battle.setExtraRange(unit, uniq.length ? uniq : null);
        }, { owner: unit });

        /** The wake blast around `e` (morphs_s_2[nightmare_listener]'s ON_BUFF_FINISH AOEDamage). @param {Unit} e @param {number} amount */
        const blast = (e, amount) => {
          if (!up(unit)) return;
          const s2 = running(unit, S2);
          for (const f of battle.foesInRadius(e.x, e.y, WAKE_RADIUS, true)) {
            if (f.alive) battle.dealDamage(unit, f, { amount, type: 'arts', isSkill: true, ignoreSleep: s2, tags: ['skill', 'morphs:wake'] });
          }
        };
        /**
         * A 噩梦 wakes: it ends and its wake effect plays (ON_NIGHTMARE_WAKE); the blast is the listener's finish — the
         * wake creates morphs_s_2[wake_burst] (0.01 s) on the enemy, whose end (its next buff tick) finishes the listener in
         * the same buff check (FinishBuffsById on an older buff), and that finish blasts. An enemy that leaves before blasts
         * as it goes (Entity.OnFinish → BuffContainer.Clear finishes the listener: battle/deploy.js _remove). @param {Unit} e
         */
        const wake = (e) => {
          battle.removeStatus(e, 'nightmare');
          if (!up(unit)) return;
          const amount = st.s2Atk * num(b2['attack@wake_atk_scale']);
          const go = () => blast(e, amount);
          battle.addBuff(e, { key: WAKE_KEY, duration: WAKE_BURST, refresh: 'independent', maxStacks: 99, source: unit, onExpire: go, onRemove: go });
          battle.fx('aoe', { x: e.x, y: e.y, radius: WAKE_RADIUS, id: unit.id, tgt: e.id, skill: 'morphs:wake', k: 'morphs:wake' });
        };
        // T2's 穿透 stack (morphs_t_2 ON_OUTPUT_DAMAGE CreateBuff) and S2's sleep roll (morphs_s_2[damage_sleep] /
        // [token_sleep] ON_OUTPUT_DAMAGE Dice): before the target can cancel the damage, so a dodged one, one a shield takes
        // whole and one on a 无敌 / 沉睡 enemy count too ('voidHit')
        onDamagedOrVoid(battle, unit, (ctx) => {
          const t = ctx.target;
          if (!t || t.side !== 'enemy') return;
          const src = ctx.source;
          const mine = !!src && src.mem.morphsOwner === unit;
          // T2: her 卡尔顿's damage stacks 穿透
          if (mine) penOne(unit, t);
          // S2: her and her 卡尔顿's damage may put the target to sleep
          if ((mine || src === unit) && t.alive && running(unit, S2) && battle.rng() < num(b2['attack@sleep_prob'])) {
            if (battle.applyStatus(t, 'sleep', { duration: num(b2['attack@sleep'], 3.5), source: unit })) battle.fx('sleep', { x: t.x, y: t.y, id: t.id, src: unit.id });
          }
        });
        /**
         * Enemy `e` falls into a 噩梦: its sleeps end (the client's `nightmare` holds the immunity to them and ends them with
         * itself), and the damage it takes from now on, anyone's, counts towards its waking.
         * @param {Unit} e
         */
        const fall = (e) => {
          for (const b of /** @type {{ flags?: Record<string, unknown> | null }[]} */ (e.buffs.slice())) if (b.flags?.sleep) battle.removeBuff(e, b);
          const cap = e.s.maxHp * WAKE_RATIO;
          let acc = 0;
          const h = battle.on('damaged', (/** @type {DamagedEv} */ ctx) => {
            if (ctx.target !== e) return;
            acc += Math.max(0, ctx.amount);
            if (acc >= cap) wake(e);
          }, { owner: e });
          const stop = () => { if (h) battle.off(h); };
          if (!battle.applyStatus(e, 'nightmare', { duration: NIGHTMARE_TIME, source: unit, buff: { onExpire: stop, onRemove: stop } })) { stop(); return; }
          battle.fx('kitHit', { x: e.x, y: e.y, id: e.id, src: unit.id, k: 'morphs:nightmare' });
          queue(battle, unit, 1, [Math.round(e.y), Math.round(e.x)], true);
        };
        // the 噩梦 poll while S2 runs: sleepers fall into one (one 卡尔顿 each on its tile)
        battle.every(NIGHTMARE_EVERY, (/** @type {Battle} */ b) => {
          if (!up(unit) || !running(unit, S2)) return;
          st.s2Atk = unit.s.atk;
          for (const e of b.enemies) if (e.alive && e.s.flags.sleep) fall(e);
        }, { owner: unit });
        // S3: damage she takes goes in part to the lowest-HP 卡尔顿 on the field
        battle.on('takeDamage', (/** @type {TakeEv} */ ctx) => {
          if (ctx.target !== unit || !running(unit, S3) || !(ctx.amount > 0)) return;
          const type = ctx.dmg?.type;
          if ((type !== 'phys' && type !== 'arts') || (ctx.dmg?.tags ?? []).includes('dot')) return;
          const g = allGhosts(battle).sort(byHp)[0];
          if (!g) return;
          const moved = ctx.amount * num(b3.damage_ghost_scale);
          ctx.amount *= 1 - num(b3.damage_morphs_resistance);
          battle.dealDamage(unit, g, { amount: moved, type: 'true', sourceless: true, ignoreSleep: true, canDodge: false, tags: ['morphs:transfer'] });
        }, { owner: unit });
      },
    };
  },
};
