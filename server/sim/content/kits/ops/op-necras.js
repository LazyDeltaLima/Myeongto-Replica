// server/sim/content/kits/ops/op-necras.js — 死芒 (char_450_necras) 自选 operator kit: 6★ 塑灵术师 (术师), an owned-6★ pick of the
// tier-5 and tier-6 自选 slots; every skill, both talents, the trait, the module SOC-X 未处理的遗产 at every form, and the kit of
// her summon 悲叹的仆役 (token_10043_necras_skeltn) and its special form. Kit contract and the 自选 rules: ../README.md ("How to
// add an operator (自选)").
//
// Forms (data/backups.json units.char_450_necras): normal = E2 Lv1, skills at rank 4, no module; elite = E2 Lv60, rank 7, the
// module at stage 1 (tier 5) or 3 (tier 6) — the owner's decision of 2026-10-05. Full potential (the owner's decision of 2026-10-07).
// Sources: character_table / skill_table / battle_equip_table / the token row (zh_CN, as built into backups.json), PRTS 死芒
// (复燃 备注 "天赋无视敌人隐匿效果。优先在被击倒敌人所在地块进行召唤，此地块不可部署或非通过击杀触发此天赋时于攻击范围内随机可部署地块
// （优先存在敌人的）进行召唤，召唤物的朝向与死芒保持一致", "无法再次召唤时尝试升级召唤物（无视孤立）：优先选择未升级的>生命值最低>仇恨值
// 最高的召唤物，令其升级（若未升级）并治疗其100%生命值（无视禁疗…不受治疗效果增减影响）"; the module page; S1 备注 "重新召唤以第一天赋的
// 逻辑进行。每个被移除的已升级的召唤物提供2次召唤；重新召唤每间隔0.1s进行一次", "被动伤害范围半径1.5(中点判定)，可对空，伤害来源为死芒
// 自身"; S2 备注 "额外召唤以第一天赋的逻辑进行", "可被眩晕/冰冻/沉默效果打断；目标被击倒/离地，或进入消失状态时中断与该目标的链接；所有链接
// 全部中断时立刻中止技能"; S3 备注 "场上不存在特殊召唤物时，下一个生成的召唤物会变为特殊召唤物…最大生命值+200%，攻击力+200%，防御力+100%，
// 法术抗性+10，攻击间隔+0.7，阻挡数+1", "特殊召唤物每次升级时：最大生命值+80%，攻击力+80%，防御力+40%；第3/6次升级时额外获得：获得阻挡数
// +1，技能攻击距离+1", "攻击范围扩大并进行技能描述的普通攻击（触发攻击无需目标），直至达到重复上限后停止技能", "可以消耗普通召唤物时，消耗一个
// 普通召唤物进行治疗（必定治疗且无视禁疗）…消耗已升级的普通召唤物时该流程会进行2次"), PRTS 悲叹的仆役 (备注: 持有禁疗; "自身不是特殊形态
// 召唤物时，持有阻回、沉默，且自身的技力自然回复速度属性强制归0"; "普通攻击造成法术伤害，可以且优先攻击自身阻挡的单位"; 怨火缠身 "仅持有
// 者携带技能冠死以冕时，自身才会携带此技能"), PRTS 分支特性信息 塑灵术师 ("可对空", "干员离场时，其附属的召唤物会随之退场"), and the client's
// battle data read from the local install — charpack char_450_necras (talent 1 necras_t_1 on the enemies of her range,
// stealth ignored; NecrasTokenSelector: melee low buildable tiles of her range, enemy tiles first, random; SpawnToken =
// [TrySpawnToken, UpgradeToken], UpgradeToken = [TryUpgradeToken (a token without necras_t_1[upgrade], lowest HP first), HealToken
// (a token that is no special form)]; talent 2 necras_t_2 on her and her tokens; talent 3 necras_t_3 (S1 only) and talent 4
// necras_t_4 (S3 only) on her tokens; UpgradeDragon; the S3 mode attack with `_allowNoTarget` and necras_s_3[before_attack] /
// [after_attack]), the token prefab token_10043_necras_skeltn (skeltn_block_skill: 沉默 + 阻回 + SP_RECOVERY 0; skeltn_heal_free
// 禁疗; Default / Dragon / Skill modes; the special form holds necras_t_1[upgrade]), the skill prefabs skchr_necras_1 / 2 / 3 and
// sktok_necras_skeltn_3, projectile_chr_necras_s2 (`_getLifeTimeFromBB` hit_duration, `_isSilenceable`, `_dontHitInvincibleTarget`,
// `_detachAllBuffsWhenStopped`), the equip prefabs (necras_e_002_tr; stage 3 necras_e_002_t on the enemies of her range and
// necras_e_002_t[token] on those of her tokens' ranges) and buff_template_data (necras_t_1 / [spawn_token] / [upgrade],
// necras_t_2 DamageScale, necras_t_3 / [damage], necras_t_4 / [dragon], necras_s_1 / [fallback], necras_s_2 / [damage_sleep],
// necras_s_3 / [after_attack], necras_upgrade_dragon, necras_e_002_tr AtkScaleUp, necras_e_002_t / [token]).
//
// - Trait (塑灵术师) "攻击造成法术伤害，可以通过击倒敌人生成召唤物，可攻击到自身召唤物阻挡的敌人": ranged arts, 3-1, hits air; the tiles of
//   the enemies her 悲叹的仆役 block are her targets too (Battle.setExtraRange, re-read every tick). SOC-X adds "且攻击力提升至115%"
//   (trait bb atk_scale; necras_e_002_tr AtkScaleUp): her damage on an enemy one of her summons blocks × atk_scale.
// - T1 复燃 "攻击范围内敌人被击倒时生成一个悲叹的仆役，最多召唤3个，若无法再次召唤则使一个悲叹的仆役升级（提升阻挡数与更多的生命、攻击和防御）":
//   an enemy knocked out on her attack range (by anyone; stealth ignored) queues one summon on its tile; queued summons are
//   made one every 0.1 s: with fewer than max_token_cnt of hers on the field, a 悲叹的仆役 on the hinted tile when it is a free,
//   low melee tile of her range, else on a random such tile of her range (those with an enemy first), facing as she does —
//   no tile ⇒ the upgrade instead; at the cap: the upgrade — a 悲叹的仆役 not yet upgraded (lowest HP, then the highest 仇恨值)
//   gets max_hp / atk / def (Σpct) and block_cnt, every one already upgraded: the lowest-HP one (not the special form) — and is
//   healed to full (无视禁疗). SOC-X stage 2+ (the module's own talent part, read apart from the base talent whose `atk` it
//   shares): "自身和召唤物攻击范围内敌人被击倒时在10秒内自身攻击力+25%，并在攻击范围内生成一个悲叹的仆役": a knock-out on her range
//   or on one of her summons' ranges ⇒ her ATK +atk for atk_duration s (refreshed), and one on a summon's range only queues a
//   summon with no tile (a random tile of her range).
// - T2 回光黯淡 "自身和召唤物攻击生命低于50%的敌人时攻击力提升至140%" (full potential: 60%, 145%): every damage she or her
//   summons deal to an enemy below hp_ratio HP × damage_scale (necras_t_2 DamageScale: the final damage).
// - 悲叹的仆役: the token's stats for her form; arts melee, x-5, blocks 1 (upgraded 2), 禁疗; the normal form holds 阻回 / 沉默 (no
//   skill). Her leaving withdraws them; each is withdrawn when she leaves (WithdrawTokens).
// - S1 噩愿 (MANUAL, data DEFAULT): passive — each 悲叹的仆役 made or upgraded (the T1 upgrade) strikes every enemy within
//   range_radius (中点判定, air units too) for her ATK × atk_scale arts (source: her); active — at the OnAttack frame of her
//   Skill_1 clip (the skill ability waits for it) every 悲叹的仆役 of hers is withdrawn and queues 1 summon (2 for an upgraded
//   one); none ⇒ 1.
// - S2 折朽 (MANUAL, DEFAULT): up to max_target enemies of her range (picked as the cast starts; the link shot leaves
//   `_preDelay` 0.63 s later — a stun before it ends the skill) are linked for hit_duration 12 s each: 沉睡 while linked and every
//   interval s her ATK × atk_scale arts on each (through the sleep: necras_s_2[damage_sleep]); she makes no attack meanwhile. A link
//   breaks when its target is knocked out, airborne (浮空 / a flyer's ascent) or gone (hidden, removed), or she is silenced; the skill
//   lasts until none is left, then her Skill_2_End plays (docs/rules/sim.md 「투사체를 기다리는 시전」) — a stun, a freeze, a sleep cuts
//   it without. A linked target knocked out queues additional_token_cnt summons (no tile).
// - S3 冠死以冕 (MANUAL, data DEFAULT on its skill box, the 3-3): passive — when she has no special form, the next 悲叹的仆役 made becomes it
//   (her hidden talent: +200 % max HP / ATK, +100 % DEF, +10 RES, +0.7 s attack interval, block +1), which holds 怨火缠身
//   (AUTO, 15 SP over time, 8 s: its Skill mode's channel — a normal attack, its ATK × attack@atk_scale arts on every ground
//   enemy of its 1-1, every second, the first 0.7 s after the cast — CHANNEL_FIRST; a stun / freeze / sleep cuts it for
//   the rest of the skill: its cooldown is its own duration) and is upgraded only by this skill
//   (≤ attack@max_stack_cnt): +attack@max_hp / atk / def (Σpct per upgrade), healed attack@hp_ratio of its max HP; the 3rd
//   and 6th add block +attack@block_cnt and 攻击距离 +attack@ability_range_forward_extend — on 怨火缠身's range only (its
//   Default / Dragon mode ranges are not `_extendable`).
//   Active — her range is the 3-3 while it runs; two attacks of her S3 mode (normal attacks, Battle.forceAttack) at her attack
//   interval (the first at the cast; no target needed): each strikes every enemy of the 3-3 for ATK × attack@atk_scale arts,
//   then consumes her first normal 悲叹的仆役 of the battle's unit list (withdrawn as a death) and upgrades the special form
//   once — twice (0.1 s apart) when the consumed one was upgraded.
// The consumed summon (official client): necras_s_3[after_attack] CreateBuffToToken (`_onlyToFirstTarget`) takes the first
// of her tokens in the battle's list of all units (Character.FetchTokenOrHost walks UnitManager._allUnits — Battle
// `_allUnits`: appended as each unit is born, taken out as it is recycled, the last one moving into the gap; battle/deploy.js
// recycleDelay). The Withdraw node's `_switchToDeadState` (DEADLIKE_WITHDRAW) makes it a death: recycled its 「Die」 clip
// later (data `recycle`, per prefab mode — prefabMode below) — docs/rules/diy.md; one still waiting for that is taken like a living one (s3Prey).

import { num, talentBb, traitBb, skillRec, moduleOn, up, batMod, shotPath, thrownShot } from '../shared/tier1.js';
import { linkRest } from '../../../linkcast.js';
import { REACH, lifeTurns, stopSteps } from '../../../projectiles.js';
import { absoluteRangeKeys, sortEnemyTargets, aggroCmp } from '../../../targeting.js';
import { bodyInRange } from '../../../body.js';
import { COLS, TICK } from '../../../constants.js';
/** @import { KitFns, KitChess, KitSpec, KitSkill, Bb } from '../shared/tier1.js' */
/** @import { Battle } from '../../../Battle.js' */
/** @import { Unit } from '../../../units.js' */
/** @import { Scheduled } from '../../../battle/hooks.js' */
/** @import { HitEv } from '../../support/index.js' */
/** @typedef {{ queue: Array<number[] | null>, skels: Unit[], dragon: Unit | null, timer: Scheduled | null }} NecrasState */
/** @typedef {{ e: Unit, seq: number, flying: boolean, on: boolean, until: number, done: boolean }} NecrasLink */
/** @typedef {{ from: number, casting: boolean, castAt: number }} NecrasChannel */

/**
 * S2's link `l` of `unit` ends (broken, its target knocked out, the skill's end): its sleep released and fx 'necrasLink' on 0 —
 * the link projectile stops, finishing the hit effects it made on the target (render/fx/kitofficial.js).
 * @param {Battle} battle @param {Unit} unit @param {NecrasLink} l
 */
function endLink(battle, unit, l) {
  if (l.done) return;
  l.done = true;
  if (!l.on) return;
  battle.fx('necrasLink', { x: l.e.x, y: l.e.y, id: l.e.id, src: unit.id, on: 0 });
  if (l.e.alive && l.e.findBuff('sleep')) battle.removeStatus(l.e, 'sleep');
}

/**
 * fx 'tokenMode' (docs/SIM.md): the special form `d` of `owner` is in its prefab mode `mode` from now on (`born`: for the first
 * time — necras_t_4's effects, render/fx/kitofficial.js). The view draws, and the audio sounds, that mode.
 * @param {Battle} battle @param {Unit} owner @param {Unit} d @param {'Dragon' | 'Skill'} mode @param {boolean} [born]
 */
const tokenMode = (battle, owner, d, mode, born = false) => battle.fx('tokenMode', { x: d.x, y: d.y, id: d.id, src: owner.id, mode, ...(born ? { born: 1 } : {}) });
/**
 * fx 'channel': the channel of 怨火缠身 starts (`on` 1, over `dur` s: its ability's time) or ends, cut or over (0).
 * @param {Battle} battle @param {Unit} d @param {0 | 1} on @param {number} [dur]
 */
const channelFx = (battle, d, on, dur) => battle.fx('channel', { x: d.x, y: d.y, id: d.id, on, ...(on ? { dur } : {}) });

const S1 = 'skchr_necras_1';
const S2 = 'skchr_necras_2';
const S3 = 'skchr_necras_3';
/** S2's link: its record in her shot.throws (tools/build-data.mjs opShot). */
const LINK = 'projectile_chr_necras_s2';
export const SKELETON = 'token_10043_necras_skeltn';
/** The summon queue: one summon / upgrade every 0.1 s (necras_t_1[spawn_token] interval). */
const QUEUE_EVERY = 0.1;
/** UpgradeDragon twice for an upgraded summon: the second 0.1 s later (necras_s_3[delay_upgrade]). */
const DELAY_UPGRADE = 0.1;
/**
 * 怨火缠身's first strike after its cast (official client: sktok_necras_skeltn_3 and the token prefab's Skill mode). The skill
 * ability is an ActiveBuffAbility (`_waitForCasting` off: one fixed tick before skeltn_s_3[mode] switches the special form to
 * its Skill mode), the new mode's attack is cast on the next tick, and that attack is a ChannelingMeleeAttack
 * (`_waitForAttackEvent`) whose clip a ThreePartChannelingAnimation plays: Skill_Begin (17 frames, no OnAttack), then
 * Skill_Loop, whose OnAttack is its frame 2 — the first strike; the others `_triggerDelta` 1 s apart (CHANNEL_EVERY).
 */
const CHANNEL_FIRST = 2 * TICK + (17 + 2) / 30;
/** …of which the channel's own wait from its cast to its first strike (Skill_Begin, then Skill_Loop's OnAttack). */
const CHANNEL_HIT = (17 + 2) / 30;
const CHANNEL_EVERY = 1;
/** The targets of 怨火缠身's trigger and strikes: ground enemies (`_targetMotion` 1). */
const GROUND = { canHitFly: false };
const UPGRADE_KEY = 'necras:upgrade';
const DRAGON_KEY = 'necras:dragon';
const DRAGON_UP_KEY = 'necras:dragonUp';

/** @param {KitChess} chess @param {string} id @returns {Bb} */
const bbOf = (chess, id) => skillRec(chess, id)?.bb ?? {};
/** @param {number} r @param {number} c */
const tileKey = (r, c) => r * COLS + c;
/** The module the record fights with (its active one), or null. @param {KitChess} chess */
function activeModule(chess) {
  if (!chess || !moduleOn(chess)) return null;
  return (chess.modules ?? []).find((m) => m && m.uniEquipId === chess.module?.id) ?? null;
}
/** Her state for the battle. @param {Unit} unit @returns {NecrasState} */
const stateOf = (unit) => unit.mem.necras ?? (unit.mem.necras = { queue: [], skels: [], dragon: null, timer: null });
/** @param {Unit} unit */
const skelsUp = (unit) => stateOf(unit).skels.filter((s) => up(s));
/**
 * S3's prey: her first normal 悲叹的仆役 in the battle's unit list (necras_s_3[after_attack] CreateBuffToToken
 * `_onlyToFirstTarget`: Character.FetchTokenOrHost walks UnitManager._allUnits from its start). Nothing looks whether it
 * lives: one that ended and still waits to be recycled is taken too — the special form as well, whose mark
 * (necras_t_4[dragon], the node's `_excludeBuffKey`) went with its buffs as it ended (`Entity.OnFinish` clears them).
 * @param {Battle} battle @param {Unit} unit
 */
const s3Prey = (battle, unit) => {
  const mine = stateOf(unit).skels;
  for (const s of battle._allUnits) if (!(up(s) && s.mem.necrasDragon) && mine.includes(s)) return s;
  return null;
};
/** Her own attack range (no extra keys): the live grid behind her rangeKeys. @param {Unit} unit */
const ownRange = (unit) => new Set(absoluteRangeKeys(unit.liveRangeGrid ?? unit.rangeGrid ?? [[0, 0]], unit.tileR, unit.tileC, unit.dir, 0));

/** @type {KitFns} */
export default {
  char_450_necras: (bb, chess, def) => {
    const base0 = talentBb({ talents: chess?.talentsBase ?? chess?.talents }, 0);   // 复燃 without the module part
    const mod = activeModule(chess);
    const modT0 = (mod?.talentChanges ?? []).filter((t) => t && t.talentIndex === 0).reduce((o, t) => Object.assign(o, t.bb ?? {}), {});
    const t1 = talentBb(chess, 1);
    const dragonBb = (chess?.talents ?? []).find((t) => t && t.bb && t.bb.base_attack_time != null)?.bb ?? {};
    const maxCnt = num(base0.max_token_cnt, 3);
    const up0 = { hpPct: num(base0.max_hp), atkPct: num(base0.atk), defPct: num(base0.def), blockCnt: num(base0.block_cnt) };
    const killAtk = num(modT0.atk), killDur = num(modT0.atk_duration);
    const lowHp = num(t1.hp_ratio), lowMul = num(t1.damage_scale, 1);
    const traitScale = num(traitBb(chess).atk_scale, 1);
    const b1 = bbOf(chess, S1), b2 = bbOf(chess, S2), b3 = bbOf(chess, S3);
    const s3 = skillRec(chess, S3), cast2 = skillRec(chess, S2)?.cast;
    const linkShot = thrownShot(def, 'char_450_necras', LINK);

    /** Free low melee tiles of her range, those with an enemy first (NecrasTokenSelector). */
    /** @param {Battle} battle @param {Unit} unit @returns {number[][]} */
    const spawnTiles = (battle, unit) => {
      const keys = ownRange(unit);
      /** @type {number[][]} */
      const free = [], withEnemy = [];
      for (const k of keys) {
        const r = Math.floor(k / COLS), c = k % COLS;
        if (!battle.grid.inRect(r, c) || battle.isReservedTile(r, c) || !battle.grid.canStand(r, c, { ranged: false })) continue;
        free.push([r, c]);
        if (battle.enemies.some((e) => e.alive && !e.hidden && Math.round(e.y) === r && Math.round(e.x) === c)) withEnemy.push([r, c]);
      }
      return withEnemy.length ? withEnemy : free;
    };
    /** @param {Battle} battle @param {Unit} unit @param {number} r @param {number} c */
    const tileOk = (battle, unit, r, c) => Number.isInteger(r) && Number.isInteger(c) && battle.grid.inRect(r, c)
      && ownRange(unit).has(tileKey(r, c)) && !battle.isReservedTile(r, c) && battle.grid.canStand(r, c, { ranged: false });

    /** S1's passive strike around a summon made or upgraded. */
    /** @param {Battle} battle @param {Unit} unit @param {Unit} s */
    const s1Strike = (battle, unit, s) => {
      if (unit.skill?.id !== S1 || !up(unit)) return;
      const scale = num(b1.atk_scale), rad = num(b1.range_radius, 1.5);
      if (!(scale > 0)) return;
      for (const e of battle.foesInRadius(s.x, s.y, rad, true)) {
        if (e.alive) battle.dealDamage(unit, e, { amount: unit.s.atk * scale, type: 'arts', isSkill: true, tags: ['skill', 'necras:s1'], k: [] });
      }
      // `tok`: the summon — necras_t_3's CreateEffect token_necras_skeltn1_range_01 on it (render/fx/kitofficial.js 'aoe');
      // `k`: its PlayAudio, once a strike (the strike's own damage is a buff's: no HIT, the `k: []` above)
      battle.fx('aoe', { x: s.x, y: s.y, radius: rad, id: unit.id, skill: 'necras:s1', tok: s.id, k: 'necras:explode' });
    };

    /** The T1 upgrade (or, every summon upgraded, the heal of the lowest one) — never the special form. */
    /** @param {Battle} battle @param {Unit} unit */
    const upgradeOne = (battle, unit) => {
      const list = skelsUp(unit).filter((s) => !s.mem.necrasDragon);
      if (!list.length) return false;
      /** @param {Unit} a @param {Unit} b */
      const byHp = (a, b) => a.hp - b.hp || aggroCmp(a, b);
      const fresh = list.filter((s) => !s.findBuff(UPGRADE_KEY)).sort(byHp);
      const s = fresh[0] ?? list.slice().sort(byHp)[0];
      if (fresh.length) {
        const mods = Object.fromEntries(Object.entries(up0).filter(([, v]) => v));
        battle.addBuff(s, { key: UPGRADE_KEY, mods, persist: true, allowDead: true, tags: ['talent'] });
        s1Strike(battle, unit, s);
      }
      battle.heal(s, s, s.s.maxHp, { self: true, ignoreHealFree: true });
      // `src` her; `up` an upgrade (necras_t_1[upgrade]'s effects and its PlayAudio, `k`), not the heal alone (necras_token_heal has none)
      battle.fx('grow', { x: s.x, y: s.y, id: s.id, src: unit.id, ...(fresh.length ? { up: 1, k: 'necras:upgrade' } : {}) });
      return true;
    };

    /** A new 悲叹的仆役 on [r, c]; the special form when S3 is carried and she has none. */
    /** @param {Battle} battle @param {Unit} unit @param {number} r @param {number} c */
    const makeSkeleton = (battle, unit, r, c) => {
      const s = battle.spawnToken(unit, SKELETON, r, c, { kit: skeletonKit(unit, battle.tokenDef(SKELETON, unit)), dir: unit.dir, anySource: true });
      if (!s) return null;
      const st = stateOf(unit);
      st.skels.push(s);
      if (unit.skill?.id === S3 && !(st.dragon && up(st.dragon))) {
        st.dragon = s;
        s.mem.necrasDragon = true;
        battle.addBuff(s, { key: DRAGON_KEY, persist: true, allowDead: true, tags: ['talent'], mods: {
          hpPct: num(dragonBb.max_hp), atkPct: num(dragonBb.atk), defPct: num(dragonBb.def), resFlat: num(dragonBb.magic_resistance),
          batPct: batMod(dragonBb.base_attack_time, { stats: s.def.stats }), blockCnt: num(dragonBb.block_cnt) } });
        battle.removeBuff(s, 'necras:normal');
        s.hp = s.s.maxHp;
      }
      battle.fx('summon', { x: s.x, y: s.y, id: s.id, src: unit.id });
      if (st.dragon === s) tokenMode(battle, unit, s, 'Dragon', true);   // necras_t_4[dragon]: SwitchMode 1
      s1Strike(battle, unit, s);
      return s;
    };

    /** Process the queue head (one summon / upgrade per QUEUE_EVERY). */
    /** @param {Battle} battle @param {Unit} unit */
    const step = (battle, unit) => {
      const st = stateOf(unit);
      if (!up(unit)) { st.queue.length = 0; return; }
      if (!st.queue.length) return;
      const hint = st.queue.shift();
      if (skelsUp(unit).length < maxCnt) {
        let tile = hint && tileOk(battle, unit, hint[0], hint[1]) ? hint : null;
        if (!tile) { const opts = spawnTiles(battle, unit); tile = opts.length ? battle.rng.pick(opts) : null; }
        if (tile && makeSkeleton(battle, unit, tile[0], tile[1])) return;
      }
      upgradeOne(battle, unit);
    };
    /** Queue `n` summons (tile hint or null). */
    /** @param {Battle} battle @param {Unit} unit @param {number} n @param {number[] | null} [hint] */
    const queue = (battle, unit, n, hint = null) => {
      const st = stateOf(unit);
      for (let i = 0; i < n; i++) st.queue.push(hint);
      if (st.timer) return;
      st.timer = battle.every(QUEUE_EVERY, (/** @type {Battle} */ b, /** @type {Scheduled} */ sc) => {
        if (!st.queue.length) { sc.cancel(); st.timer = null; return; }
        step(b, unit);
      }, { owner: unit });
    };

    /** UpgradeDragon: one more upgrade of her special form (≤ max), healed attack@hp_ratio. */
    /** @param {Battle} battle @param {Unit} unit */
    const upgradeDragon = (battle, unit) => {
      const d = stateOf(unit).dragon;
      if (!d || !up(d)) return;
      const max = num(b3['attack@max_stack_cnt'], 6);
      const n = Math.min(max, (d.mem.necrasUps ?? 0) + 1);
      d.mem.necrasUps = n;
      const third = Math.floor(n / 3);
      battle.addBuff(d, { key: DRAGON_UP_KEY, persist: true, allowDead: true, tags: ['skill'], mods: {
        hpPct: num(b3['attack@max_hp']) * n, atkPct: num(b3['attack@atk']) * n, defPct: num(b3['attack@def']) * n,
        ...(num(b3['attack@magic_resistance']) ? { resFlat: num(b3['attack@magic_resistance']) * n } : {}),
        ...(third ? { blockCnt: num(b3['attack@block_cnt'], 1) * third } : {}) } });
      // 攻击距离 (necras_upgrade_dragon[interval]'s ABILITY_RANGE_FORWARD_EXTEND) widens only what is `_extendable`: the token
      // prefab's Skill mode range (怨火缠身), not its Default / Dragon attack range (PhysicsRange.UpdateExtend)
      d.mem.necrasExt = third ? num(b3['attack@ability_range_forward_extend'], 1) * third : 0;
      battle.heal(d, d, d.s.maxHp * num(b3['attack@hp_ratio']), { self: true, ignoreHealFree: true });
      battle.fx('grow', { x: d.x, y: d.y, id: d.id, src: unit.id, n, k: 'necras:dragonUp' });   // `n`: necras_upgrade_dragon's upgrade_cnt, `k` its PlayAudio
    };

    /** 悲叹的仆役 kit (`def` = its token def for her loadout: 怨火缠身 only when she carries S3). */
    /** @param {Unit} owner @param {ReturnType<Battle['tokenDef']>} def @returns {KitSpec} */
    const skeletonKit = (owner, def) => {
      const sk = def?.skill ?? null;
      const sb = sk?.bb ?? {};
      const grid = sk?.rangeGrid ?? [[0, 0], [0, 1]];
      const scale = num(sb['attack@atk_scale']);
      const dur = num(sb['attack@duration'], num(sk?.duration, 8));
      // the Skill mode's AutoLoadBoxRange is `_extendable`: the unit's 攻击距离 and the S3 upgrades' widen it
      /** @param {Unit} me */
      const boxKeys = (me) => absoluteRangeKeys(grid, me.tileR, me.tileC, me.dir, (me.s.rangeExtend || 0) + (me.mem.necrasExt || 0));
      /** @param {Battle} b @param {Unit} me — one strike of the channel: a normal attack on every ground enemy of the 1-1 */
      const strike = (b, me) => {
        const targets = b.enemiesInKeys(boxKeys(me), me, GROUND);
        if (targets.length) b.forceAttack(me, targets, { face: 'D' });   // `_faceToDefault`
        b.fx('aoe', { x: me.x, y: me.y, radius: 1, id: me.id, src: owner.id, skill: 'necras:dragon' });   // `src`: her (no stand-in)
      };
      /** @type {KitSkill | null} */
      const dragonSkill = sk && sk.id === 'sktok_necras_skeltn_3' ? {
        // 怨火缠身 (the special form only: the normal form holds 阻回 / 沉默): skeltn_s_3[mode] switches it to its Skill mode,
        // whose attack is a ChannelingMeleeAttack (`_allowNoTarget`, `_triggerDelta` 1 s, `_selectTargetTiming` 1, no target
        // limit, ground only, `atk_scale` from the skill's attack@ keys): a normal attack, so the hits are attacks
        // (Battle.forceAttack) and the unit makes no other. Its cast comes CHANNEL_FIRST − CHANNEL_HIT after the skill's,
        // its strikes CHANNEL_HIT after its cast, then every second while its `duration` (attack@duration) less the time
        // since the cast is above 0 — the skill's end (the mode switched back, the ability detached) comes first. A stun,
        // freeze or sleep interrupts the channel (`Ability.InterruptIfNot`: the cooldown left as it is) and the skill runs
        // on without it: the cooldown of a ChannelingMeleeAttack is its own duration (its `get_cooldown`: `m_duration`, the
        // attack@duration), counted from the cast's start, so it is not over before the skill ends. Official client: the
        // token prefab's Skill mode, sktok_necras_skeltn_3.
        // Its cast: the skill is AUTO and a summon's, so nothing but the prefab's own trigger casts it (`CastSkill.OnTick`,
        // skills.js _trigCast) — the tick its SP is full and a ground enemy stands in its 1-1 box (the trigger's
        // AutoLoadBoxRange is `_extendable` as the Skill mode's: the same box as the strikes') or is blocked by it
        // (BlockedOrAdvancedSelector), the swing in progress cut ('state' cast). No cast for an enemy on the other tiles
        // of its attack range, and none waits for its next attack. Official client: sktok_necras_skeltn_3's SkillTrigger.
        kind: 'duration',
        duration: dur,
        castCheck({ battle: b, unit: me }) {
          if (b.enemiesInKeys(boxKeys(me), me, GROUND).length > 0) return true;
          return me.blocking.length > 0 && b.blockedTargets(me, GROUND).length > 0;
        },
        attack: { noAttack: true, atkScale: scale },
        onStart({ battle: b, unit: me }) {
          me.mem.necrasCh = { from: b.time, casting: false, castAt: -Infinity };
          tokenMode(b, owner, me, 'Skill');
        },
        onTick({ battle: b, unit: me, skill }) {
          /** @type {NecrasChannel | null} */
          const ch = me.mem.necrasCh;
          if (!ch || !skill.active || !up(me)) return;
          if (!me.canAct) {
            if (ch.casting) channelFx(b, me, 0);
            ch.casting = false;
            return;
          }
          const castFrom = ch.from + CHANNEL_FIRST - CHANNEL_HIT;
          if (!ch.casting && b.time + 1e-9 >= Math.max(castFrom, ch.castAt + dur)) {
            ch.casting = true;
            ch.castAt = Math.max(b.time, castFrom);
            channelFx(b, me, 1, dur);
            // its strikes come in the coroutine turn (docs/rules/sim.md 「전투 코루틴 차례」): the first at Skill_Loop's OnAttack
            // event, each next one `_triggerDelta` of whole frames after the last
            const castAt = ch.castAt;
            const hit = () => {
              if (!me.alive || me.mem.necrasCh !== ch || !ch.casting || ch.castAt !== castAt || !skill.active) return;
              const more = dur - (b.time - castAt) > 0;
              strike(b, me);
              if (more) b.after(stopSteps(CHANNEL_EVERY) * TICK, hit, { owner: me, coroutine: true });
            };
            b.after(castAt + CHANNEL_HIT - b.time - 1e-9, hit, { owner: me, coroutine: true, late: true });
          }
        },
        onEnd({ battle: b, unit: me }) {
          if (me.mem.necrasCh?.casting) channelFx(b, me, 0);
          me.mem.necrasCh = null;
          if (me.alive) tokenMode(b, owner, me, 'Dragon');
        },
      } : null;
      return {
        skill: dragonSkill,
        trait: {},
        talents: [],
        // its prefab mode (battle/deploy.js recycleDelay: the 「Die」 clip per mode): Default, the special form Dragon, Skill
        // while 怨火缠身 runs (skeltn_s_3[mode])
        prefabMode: (/** @type {Unit} */ me) => (!me.mem.necrasDragon ? 'Default' : me.skill?.active ? 'Skill' : 'Dragon'),
        install(battle, me) {
          battle.addBuff(me, { key: 'necras:healFree', flags: { noHeal: true }, persist: true, allowDead: true });   // 禁疗
          battle.addBuff(me, { key: 'necras:normal', flags: { noSp: true, silence: true }, persist: true, allowDead: true });
          // T2 回光黯淡: her summons' damage too
          battle.on('hit', (/** @type {HitEv} */ ctx) => {
            if (ctx.source !== me || !ctx.target || ctx.target.side !== 'enemy') return;
            if (lowHp > 0 && lowMul !== 1 && ctx.target.hpRatio < lowHp) ctx.dmg.mul = (ctx.dmg.mul ?? 1) * lowMul;
          }, { owner: me });
        },
      };
    };

    return {
      skills: {
        [S1]: {
          kind: 'instant',
          // skchr_necras_1: the CastSkill's ability (`_waitForAttackEvent`, `_animKey` Skill_1) attaches necras_s_1 at the clip's
          // OnAttack frame — the re-summon comes then, not as the cast starts
          onStrike({ battle, unit }) {
            // 立刻重新召唤所有悲叹的仆役: each withdrawn, 1 summon (2 if upgraded); none ⇒ 1
            const list = skelsUp(unit);
            let n = 0;
            for (const s of list) {
              n += s.findBuff(UPGRADE_KEY) ? 2 : 1;
              battle.retreat(s, { reason: 'expired', permanent: true, dying: false });
            }
            queue(battle, unit, n || 1, null);
          },
        },
        [S2]: {
          kind: 'duration',
          attack: { noAttack: true },
          onStart({ battle, unit, skill }) {
            const max = Math.max(1, Math.floor(num(b2.max_target, 2)));
            const list = battle.enemiesInKeys([...ownRange(unit)], unit, unit.profile);
            sortEnemyTargets(battle, unit, list, unit.profile?.priority ?? null);
            /** @type {NecrasLink[]} */
            const picked = list.slice(0, max).map((e) => ({ e, seq: e.deploySeq, flying: e.isFlying, on: false, until: Infinity, done: false }));
            const seq = skill.activations;
            const live = () => skill.active && skill.activations === seq && skill.id === S2;
            /** @param {NecrasLink} l */
            const broken = (l) => !l.e.alive || l.e.hidden || l.e.removed || l.e.deploySeq !== l.seq || (!l.flying && l.e.isFlying);
            const life = num(b2.hit_duration), scale = num(b2.atk_scale), every = num(b2.interval, 0.5);
            unit.mem.necrasLinks = null;
            unit.mem.necrasCast = battle.time;
            // the shot reaches its target: linked for `life` s (LassoProjectile.DoLink: EnsureLifeTime a turn after it, the life's turns then)
            /** @param {NecrasLink} l */
            const attach = (l) => {
              if (!live() || l.done || broken(l)) return;
              l.on = true;
              l.until = battle.time + (1 + lifeTurns(life)) * TICK - 1e-6;
              // (sleep or not): fx 'necrasLink' on 1, on 0 as its link ends (render/fx/kitofficial.js — the projectile's
              // `_effectsWhenHit`, made again on each re-hit, are finished then: `_clearHitEffectOnStop`)
              battle.fx('necrasLink', { x: l.e.x, y: l.e.y, id: l.e.id, src: unit.id, on: 1 });
              if (battle.applyStatus(l.e, 'sleep', { duration: life + 1, source: unit })) battle.fx('sleep', { x: l.e.x, y: l.e.y, id: l.e.id, src: unit.id });
              battle.every(every, (b, sc) => {
                if (!live() || l.done) { sc.cancel(); return; }
                if (!broken(l)) b.dealDamage(unit, l.e, { amount: unit.s.atk * scale, type: 'arts', isSkill: true, ignoreSleep: true, tags: ['skill', 'necras:s2'], moment: 'necras_s_2', k: 'necras:s2dot', voidK: [] }); // `k`: necras_s_2 ON_BUFF_TRIGGER PlayAudio, on each target
              }, { owner: unit });
            };
            // skchr_necras_2: its RangedAttack fires the link projectile after `_preDelay` (0.63 s, `cast.pre`) — the targets are
            // picked as the cast starts, the links (and their sleep and ticks) begin as the shots reach them
            const fire = () => {
              if (!live()) return;
              // the ability's BuffToOwner necras_s_2[audio] on ON_SPELL_ON: once a cast, as the shot leaves
              battle.fx('kitHit', { x: unit.x, y: unit.y, id: unit.id, k: 'necras:s2' });
              const links = picked.filter((l) => !broken(l));
              // none of the targets taken as the cast started is left at the strike: the ability ends there, before its spell
              // (no `_allowNoTarget`; skills.js strikeNoTarget) — no shot, and no Skill_2_End: the end clip is the wait after a
              // shot is gone, and the Skill state ends with the cast (the skill's `_useEscapeTime` finds no `_escapeTime` on
              // this ability). The SP is spent (no `_recoverSpIfNoTarget`)
              if (!links.length && skill.strikeNoTarget()) { skill.end('noTarget'); return; }
              skill.timeLeft = life + 1;   // the skill lasts until its links are gone (it ends below)
              unit.mem.necrasLinks = links;
              for (const l of links) battle.after(Math.max(1, Math.ceil((shotPath(unit, linkShot, l.e).flight - REACH / linkShot.speed) / TICK)) * TICK, () => attach(l), { owner: unit });
            };
            const pre = num(cast2?.pre);
            if (pre > 0) battle.after(pre, fire, { owner: unit }); else fire();
            // a link ends with its target, its time, or her silence (LinkProjectile.OnTick `_isSilenceable`); the skill as none is left
            // (`_earlySkillFinishAtAttackFinished`), or cut by what ends the Skill state (a stun, a freeze, a sleep …)
            battle.every(TICK, (b, sc) => {
              if (!live()) { sc.cancel(); return; }
              if (!unit.canAct) { skill.end('interrupted'); return; }
              /** @type {NecrasLink[] | null} */
              const links = unit.mem.necrasLinks;
              if (!links) return;
              for (const l of links) if (!l.done && (broken(l) || b.time >= l.until || unit.s.flags.silence)) endLink(b, unit, l);
              if (links.every((l) => l.done)) skill.end('links');
            }, { owner: unit });
          },
          onEnd({ battle, unit, skill, reason }) {
            for (const l of unit.mem.necrasLinks ?? []) endLink(battle, unit, l);
            unit.mem.necrasLinks = null;
            // then Skill_2_End, in the Skill state: 1 s, at most what is left of the ability's 12 s or 0.333 s
            if (reason === 'links' && cast2?.link) skill.endClip(linkRest(cast2.link, cast2.dur, cast2.cd, 1, battle.time - unit.mem.necrasCast));
          },
        },
        [S3]: {
          kind: 'duration',
          duration: 999,
          targeting: { rangeGrid: s3?.rangeGrid ?? null },
          // her S3 mode's attack (Modes/S3: `_allowNoTarget`, `_faceToDefault`, no target limit, its shot
          // projectile_chr_necras_s3 lands at once) — a normal attack (PRTS 「进行技能描述的普通攻击」), here Battle.forceAttack
          attack: { noAttack: true, atkScale: num(b3['attack@atk_scale']) },
          onStart({ battle, unit, skill }) {
            const seq = skill.activations;
            /** @param {number} k */
            const strike = (k) => {
              if (!skill.active || skill.activations !== seq || !up(unit)) return;
              // a normal attack of the S3 mode: none while she cannot act (晕眩 / 冻结 …) — it waits
              if (!unit.canAct) { battle.after(0.1, () => strike(k), { owner: unit }); return; }
              const targets = battle.enemiesInKeys(unit.rangeKeys, unit, battle.effectiveProfile(unit));
              if (targets.length) battle.forceAttack(unit, targets, { face: 'D' });
              battle.fx('aoe', { x: unit.x, y: unit.y, radius: 3, id: unit.id, skill: 'necras:s3' });
              // 消耗一个悲叹的仆役使特殊仆役升级 (twice for an upgraded one)
              const prey = s3Prey(battle, unit);
              if (prey) {
                // one that ended already (s3Prey) has no buff left — no second upgrade — and is not withdrawn again: the
                // special form is upgraded and no living summon is consumed (necras_s_3 runs on an ended unit too)
                const twice = up(prey) && !!prey.findBuff(UPGRADE_KEY);
                // the Withdraw node's `_switchToDeadState` (DEADLIKE_WITHDRAW): it goes as a death (battle/deploy.js recycleDelay)
                battle.retreat(prey, { reason: 'expired', permanent: true, dying: true });
                upgradeDragon(battle, unit);
                if (twice) battle.after(DELAY_UPGRADE, () => upgradeDragon(battle, unit), { owner: unit });
              }
              const reps = Math.max(1, Math.floor(num(b3['attack@necras_s_3[attack_cnt].max_stack_cnt'], 2)));
              if (k + 1 >= reps) { skill.end('done'); return; }
              battle.after(unit.s.interval, () => strike(k + 1), { owner: unit });
            };
            strike(0);
          },
        },
      },
      talents: [
        { install(battle, unit) {
          // 复燃 (+ SOC-X stage 2+): a knock-out on her range / on her summons' ranges
          battle.on('death', (/** @type {{ unit: Unit, reason?: string }} */ ctx) => {
            const e = ctx.unit;
            if (!e || e.side !== 'enemy' || ctx.reason !== 'killed' || !up(unit)) return;
            const mine = bodyInRange(e, ownRange(unit));
            const theirs = !mine && killAtk > 0 && skelsUp(unit).some((s) => bodyInRange(e, new Set(s.rangeKeys ?? [])));
            if (!mine && !theirs) return;
            if (killAtk > 0 && killDur > 0) battle.addBuff(unit, { key: 'necras:killAtk', duration: killDur, mods: { atkPct: killAtk }, tags: ['talent'] });
            queue(battle, unit, 1, mine ? [Math.round(e.y), Math.round(e.x)] : null);
          }, { owner: unit });
          // her summons leave with her (content/tokens.js installOwnerExit), and those to come are gone
          battle.on('death', (/** @type {{ unit: Unit, reason?: string }} */ ctx) => {
            if (ctx.unit !== unit) return;
            const st = stateOf(unit);
            st.queue.length = 0;
          }, { owner: unit });
          // S2: a linked target knocked out ⇒ additional_token_cnt summons
          battle.on('death', (/** @type {{ unit: Unit, reason?: string }} */ ctx) => {
            if (ctx.reason !== 'killed' || !up(unit) || unit.skill?.id !== S2 || !unit.skill.active) return;
            const l = /** @type {NecrasLink[]} */ (unit.mem.necrasLinks ?? []).find((x) => x.e === ctx.unit && !x.done);
            if (!l) return;
            endLink(battle, unit, l);
            queue(battle, unit, Math.max(0, Math.floor(num(b2.additional_token_cnt, 2))), null);
          }, { owner: unit, priority: -5 });
        } },
        { install(battle, unit) {
          // 回光黯淡: her damage on an enemy below hp_ratio × damage_scale (final); SOC-X: × atk_scale on one her summon blocks
          battle.on('hit', (/** @type {HitEv} */ ctx) => {
            if (ctx.source !== unit || !ctx.target || ctx.target.side !== 'enemy') return;
            if (traitScale !== 1 && !ctx.dmg.noCalc && ctx.target.blockedBy && stateOf(unit).skels.includes(ctx.target.blockedBy)) ctx.dmg.amount *= traitScale;
            if (lowHp > 0 && lowMul !== 1 && ctx.target.hpRatio < lowHp) ctx.dmg.mul = (ctx.dmg.mul ?? 1) * lowMul;
          }, { owner: unit, calc: true }); // (necras_e_002_tr ON_CALCULATE_DAMAGE)
        } },
      ],
      install(battle, unit) {
        // PRTS 卫戍协议/帮助: special targeting also supplies the DEFAULT attack opportunity (#440) — S1 / S2 (no rangeId) cast
        // as she attacks those enemies (her attack state, skills.js _autoDefault); S2's links still use its own effect range,
        // S3 keeps its DEFAULT box.
        const blockedKeys = () => {
          if (!up(unit)) return [];
          const keys = [];
          for (const s of skelsUp(unit)) for (const e of s.blocking) if (e.alive && e.blockedBy === s) keys.push(tileKey(Math.round(e.y), Math.round(e.x)));
          return [...new Set(keys)].sort((a, b) => a - b);
        };
        // trait: the enemies her summons block are her targets too
        battle.on('tick', () => {
          if (!up(unit)) return;
          const uniq = blockedKeys();
          const cur = unit.extraRangeKeys ?? [];
          if (uniq.length === cur.length && uniq.every((k, i) => k === cur[i])) return;
          battle.setExtraRange(unit, uniq.length ? uniq : null);
        }, { owner: unit });
      },
    };
  },
};
