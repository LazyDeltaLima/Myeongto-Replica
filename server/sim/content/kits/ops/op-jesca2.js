// server/sim/content/kits/ops/op-jesca2.js — 涤火杰西卡 (char_1034_jesca2) 自选 operator kit: 6★ 哨戒铁卫 (重装), an owned-6★
// pick of the tier-5 and tier-6 自选 slots; every skill, both talents, the trait and both modules (SPT-X “私家英雄”, SPT-Y
// 未曾风化) at every form, and the kit of her summon 机动盾牌 (token_10032_jesca2_jckshd). Kit contract and the 自选 rules:
// ../README.md ("How to add an operator (自选)").
//
// Forms (data/backups.json units.char_1034_jesca2): normal = E2 Lv1, skills at rank 4, no module; elite = E2 Lv60, rank 7,
// the picked module at stage 1 (tier 5) or 3 (tier 6) — the owner's decision of 2026-10-05. Full potential (the owner's
// decision of 2026-10-07). Sources: character_table / skill_table / battle_equip_table / token_table (zh_CN, as built into backups.json);
// PRTS 涤火杰西卡 (灵活应变 备注 "转向行为不受异常效果影响，仅在机动盾牌持续时间内生效；机动盾牌退场后，涤火杰西卡转回原方向",
// "本天赋的防御增加效果无视孤立"; 蓄能释放 备注 "受到任何伤害时均可触发（包括无法触发受击回复的伤害）"; S2 备注 "此技能的攻击范围
// 不受“攻击距离”属性影响"; S3 备注 "仅技能持续期间可触发发射炮弹的行为，技能期间多次部署机动盾牌可触发多次发射炮弹行为（同一时间内最多
// 生效1次）", "发射炮弹行为视为不消耗弹药的普通攻击，受缴械类效果影响时该行为延迟至此类效果消失后进行", "炮弹飞行终点为自身当前攻击
// 范围内正前方最远一格中点，碰撞半径0.5，爆炸半径1.7"; SPT-Y 修正 "攻击距离+1（部分技能不受此影响）"); PRTS 机动盾牌 (备注 "持有
// 禁疗", "无视野范围", "退场时返还1个可部署的机动盾牌"; 嘲讽等级 1, 阻挡数 2); the client's battle data (charpack char_1034_jesca2:
// Talents/1/DefAura range b-1 ignoring 孤立, Talents/2 x-5, die_to_kill_token, charge_token[born]; token prefab
// token_10032_jesca2_jckshd: jckshd_t = 禁疗 (abnormal flag 7) + taunt for `duration` s, HostMark b-1, charge_token[finish];
// skill prefabs skchr_jesca2_1 JckshdBuff / skchr_jesca2_3 JckshdBuffS3 (auras on her x-5); projectile
// projectile_chr_jesca2_s3_bomb (speed 5, first enemy it passes, ground and air) → _explosion (every enemy in range, air
// too); buff_template_data jesca2_jckshd_dir_set / dir_ctrl, jesca2_t_2[sp], jesca2_e_003[t_sp] / [extend], jesca2_s_3[bomb]).
// - Trait (哨戒铁卫) "能够阻挡三个敌人，可以进行远程攻击": the profession default — ranged physical, blocks 3, hits air units
//   (PRTS 分支特性信息 哨戒铁卫 "可对空"), ground enemies target her normally.
// - Module SPT-X “私家英雄”: trait addition "攻击范围内敌人的隐匿效果失效" (jesca2_e_002_t: 隐匿 immunity on the enemies of her
//   range): reveal (stages 1 and 3). Stage 3 changes T1: the shield lasts 60 s and is stronger (the token's module
//   attributes and talent — data byModule). Stats: the module attributes.
// - Module SPT-Y 未曾风化: "攻击距离+1（部分技能不受此影响）" — a permanent forward range extension (jesca2_e_003[extend]); S2's
//   2-5 ignores it (its 备注), S3 grows on it. Stage 3 changes T2 (below). Stats: the module attributes.
// - T1 灵活应变: her 机动盾牌 is a hand piece the player places next to her ("只能放置于涤火杰西卡四周" — the prep's placement
//   rule, tokens `ownerBeside`, server/match/player/placement.js summonRange; a piece on any other tile gets no turn, mark
//   or aura here) and deploys with the board. Each deployment: it lasts
//   the token talent's `duration` (50 s; SPT-X stage 3: 60 s) — its SP bar shows what is left (jckshd_t runs SpShowBuff:
//   the cast slider; content/tokens.js startCountdown) —, holds 禁疗 and taunt level `taunt_level` (its hidden talent:
//   "更容易受到攻击"), makes no attack and blocks 2 (its stats); she turns to face it (her range turns with her) and turns
//   back to the direction she had when it came, once it leaves — whatever the reason, stunned or not (PRTS 备注; the
//   client's dir_set / dir_ctrl[reset]); while it stands next to her, she and the unit on the tile behind her (range b-1,
//   any ally unit, 孤立 ones too) DEF +def. It leaves when she leaves (die_to_kill_token: killed), and comes back on its tile
//   its respawnTime (30 s) after it left, paying its cost (5 DP), only while she stands — her (re)deployment makes a waiting
//   one ready at once (charge_token[born]) — the 卫戍 redeploy of a summon that left the battle (PRTS 卫戍协议/帮助).
// - T2 蓄能释放: every damage instance the shield takes — any damage, 无来源 / DoT included, not a 流失 or an element 损伤 —
//   while it stands on her x-5: `prob` to give her `sp` SP (none while a skill of hers runs: AK). SPT-Y stage 3: prob 0.65 and
//   each success also cuts the shield's own next redeploy time by respawn_time (1 s), at most respawn_time_max (14 s) per
//   shield deployment (jesca2_e_003[t_sp]: the card buff lasts until the next spawn; AlwaysNext — the cut comes with the
//   roll even when no SP can be gained).
// - S1 坚守阵线 (AUTO, 持续时间无限 — `toggle`): ATK +atk, DEF +def; every shield on her x-5 DEF +def while it runs (JckshdBuff
//   aura) and +duration s of life once per shield deployment (the aura's jckshd_t, an EXTEND_TIME override of the shield's
//   own: its life bar's whole grows too — content/tokens.js extendCountdown). It fires
//   at full SP (skills.js autoCast).
// - S2 掩蔽护卫 (MANUAL, 15 s, data ACTIVE_RANGE on its 2-5 — the 重装 exception of 742f478): range 2-5 (not grown by
//   攻击距离), ATK +atk, attack interval base_attack_time s (−0.9 on 1.2 s), 75 % physical and arts dodge (the `evade`
//   template, prob).
// - S3 饱和迸射 (MANUAL, 20 发弹药, data ACTIVE_RANGE on its 2-2 + 1): 攻击距离 +ability_range_forward_extend, attack interval
//   +base_attack_time (0.6 s), ATK +atk, DEF +jesca2_s_3[def].def; her shields on x-5 DEF +jesca2_s_3_token[def].def. While
//   a shield stands next to her (the mark: at the cast, or a shield deployed during the skill — at most one pending), she
//   fires a shell as soon as she is not stunned / frozen / asleep: jesca2_s_3[bomb] cuts her swing and clears her attack
//   cooldown (InterruptCharacterAttack _resetAndClearCD — cleared, not restarted; confirmed in the official client), and
//   ExtraBomb, the first child of her attack group, takes that attack turn (bombTurn: no bullet spent, the next attack one
//   interval later); the shell flies at its record's speed from her muzzle (EXTRA_BOMB) to the centre of the farthest tile
//   straight ahead of her current range, hits the first enemy it touches (its `radius`, ground or air) or the end point, and explodes: every selectable enemy within
//   attack@extrabomb.projectile_range is stunned attack@extrabomb.stun s, then takes attack@extrabomb.atk_scale × her ATK
//   then (AdvancedApplyDamage without `_forceUseProjectileCachedAtk`), physical (普通伤害, dodgeable) — the stun lands even when it dodges the damage: the stun is the ExtraBomb
//   ability's _activeBuffs, the shell itself adds none (_dontAddBuffs) and emits projectile_chr_jesca2_s3_explosion, which
//   attaches them to each enemy it hits before it runs its damage; a dodge only cancels the damage (the missable-buff
//   filter is her own hit-rate roll at the cast, not the target's dodge). Confirmed in the official client. The skill's
//   end drops a pending shell.

import { num, talentBb, traitBb, moduleOn, skillRec, batMod, up, giveSp, installReveal, tellDir, onDamagedOrVoid, shotPath, shotRecord, skillBbOf, skillOn } from '../shared/tier1.js';
import { opShot } from '../../../ai.js';
import { offsetTile, dirFromDelta, dirVec } from '../../../dir.js';
import { isHpLoss } from '../../../damage.js';
import { hypot } from '../../../detmath.js';
import { attachShot } from '../../../projectiles.js';
import { startCountdown, extendCountdown } from '../../tokens.js';
/** @import { KitFns, Bb, Grid } from '../shared/tier1.js' */
/** @import { Battle } from '../../../Battle.js' */
/** @import { Unit } from '../../../units.js' */
/** @import { BuffRec } from '../../bonds/shared.js' */
/** @import { ModuleState } from '../../../../../shared/loadoutRecord.js' */
/** @import { Dir } from '../../../dir.js' */

const S1 = 'skchr_jesca2_1';
const S2 = 'skchr_jesca2_2';
const S3 = 'skchr_jesca2_3';
/** Her summon 机动盾牌 (talent 灵活应变). */
export const SHIELD = 'token_10032_jesca2_jckshd';
/** The ExtraBomb child of S3's attack group, which fires the shell: the name of its projectile's record (data `shot.skills[2].signals`). */
const EXTRA_BOMB = 'ExtraBomb';
/** S3 shell: its projectile, whose flight speed (tiles / s, `_speed` 5) and muzzle are its record's (EXTRA_BOMB), and its
 *  collision radius its `Selector` CircleCollider2D's (the record's `radius` 0.5, shotRecord; PRTS 备注 「碰撞半径0.5」). */
const BOMB = 'projectile_chr_jesca2_s3_bomb';
/** The shell's explosion radius when the blackboard lacks it (PRTS "爆炸半径1.7"). */
const BOMB_BLAST_FALLBACK = 1.7;
/** Aura refresh period and buff life (s): the kits' aura convention (a unit leaving the tile loses it within one refresh). */
const AURA = 0.2;
const AURA_DUR = 0.25;
const DEF_KEY = 'talent:jesca2:def';
const SHIELD_SKILL_KEY = 'skill:jesca2:shield';
const SHIELD_ABNORMAL_KEY = 'jesca2:shield:abnormal';
const TAG_BOMB = 'jesca2:bomb';

/** A 机动盾牌 of `unit`. @param {Unit | null | undefined} t @param {Unit} unit */
const isShieldOf = (t, unit) => !!t && t.kind === 'token' && t.defId === SHIELD && t.ownerUnit === unit;
/** @param {Battle} battle @param {Unit} unit */
const shieldsOf = (battle, unit) => battle.allyUnits.filter((t) => isShieldOf(t, unit));
/** `t` stands on one of the four tiles next to `unit` (the placement rule "四周"; her x-5 auras reach it there). @param {Unit} unit @param {Unit} t */
const besideOf = (unit, t) => Math.abs(t.tileR - unit.tileR) + Math.abs(t.tileC - unit.tileC) === 1;
/** The shield of hers standing next to her (the mark jesca2_jckshd_s_3[mark]: its HostMark b-1 holds her), or null. @param {Battle} battle @param {Unit} unit */
const markOf = (battle, unit) => shieldsOf(battle, unit).find((t) => up(t) && besideOf(unit, t)) ?? null;

/** Face `dir` (the range turns with her: Battle.refreshRange; a SkillRuntime trigger grid follows `unit.dir`). @param {Battle} battle @param {Unit} unit @param {Dir} dir */
function turnTo(battle, unit, dir) {
  if (unit.dir === dir) return;
  unit.dir = dir;
  if (unit.alive && unit.deployed) battle.refreshRange(unit);
  tellDir(battle, unit);
}

/** The farthest local column straight ahead (local row 0) of a relative grid (her current range). @param {Grid | null | undefined} grid */
function farthestAhead(grid) {
  let n = 0;
  for (const p of grid ?? []) if (Array.isArray(p) && p[0] === 0 && p[1] > n) n = p[1];
  return n;
}

/**
 * 灵活应变's piece: the shield's kit (lifetime = its talent's `duration`, 禁疗 + taunt, her turn, its redeploy). `owner` =
 * 涤火杰西卡, `s1Ext` = the life her S1 adds (bb.duration).
 * @param {Unit} owner @param {{ s1Ext: number }} opts
 */
function shieldKit(owner, { s1Ext }) {
  return {
    skill: null,
    trait: { noAttack: true },   // "无视野范围" (and ATK 0)
    talents: [],
    /** @param {Battle} battle @param {Unit} t */
    install(battle, t) {
      const tal = (t.def?.talents ?? []).find((/** @type {{ bb?: Bb } | null} */ x) => x && x.bb && x.bb.duration != null)?.bb ?? {};
      const life = num(tal.duration, 50);
      const taunt = num(tal.taunt_level, 1);
      // 持有禁疗 (PRTS; jckshd_t abnormal flag 7 — the data's `abnormal` lacks it: given here) and "更容易受到攻击"
      battle.addBuff(t, { key: SHIELD_ABNORMAL_KEY, flags: { noHeal: true }, mods: { taunt }, persist: true, allowDead: true });
      battle.on('deploy', (c) => {
        if (c.unit !== t) return;
        t.mem.lifeEnd = battle.time + life;
        startCountdown(battle, t, life);   // its life on its SP bar (jckshd_t's SpShowBuff: the data's lifeBar)
        t.mem.s1Done = false;
        t.mem.respawnCut = 0;
        // she turns to face it; it faces away from her (dir_set: AssignRelativeDirectionToBB, SetBodyDirection)
        if (up(owner) && besideOf(owner, t)) {
          const dir = dirFromDelta(t.tileR - owner.tileR, t.tileC - owner.tileC, owner.dir);
          if (owner.mem.jescaOldDir == null) owner.mem.jescaOldDir = owner.dir;
          if (t.dir !== dir) { t.dir = dir; tellDir(battle, t); }
          turnTo(battle, owner, dir);
          battle.fx('buff', { x: owner.x, y: owner.y, id: owner.id, kind: 'turn', shield: t.id, k: 'jesca2:turn' }); // jesca2_jckshd_dir_set → [effect] on her, its audioSignal
          // S3: a shield taking the field during the skill fires a shell (at most one pending)
          if (skillOn(owner, S3)) owner.mem.jescaBomb = true;
        }
      }, { owner: t });
      battle.on('tick', () => {
        if (!up(t)) return;
        // S1's aura gives a shield on her x-5 +s1Ext s of life, once per deployment
        if (!t.mem.s1Done && s1Ext > 0 && skillOn(owner, S1) && up(owner) && besideOf(owner, t)) {
          t.mem.s1Done = true;
          t.mem.lifeEnd += s1Ext;
          extendCountdown(t, s1Ext);
        }
        if (battle.time + 1e-9 >= t.mem.lifeEnd) battle.retreat(t, { reason: 'expired', permanent: true, dying: true });
      }, { owner: t });
      battle.on('death', (c) => {
        if (c.unit !== t || battle.finished) return;
        // dir_ctrl[reset]: she turns back to the direction she had when it came — stunned or not, on the field or not
        if (owner.mem.jescaOldDir != null) {
          turnTo(battle, owner, owner.mem.jescaOldDir);
          owner.mem.jescaOldDir = null;
        }
        // the piece stays (退场时返还1个可部署的机动盾牌): back on its tile once ready, while she stands
        t.removed = false;
        t.mem.readyAt = battle.time + battle.redeployTime(t, num(t.mem.respawnCut));
        t.mem.respawnCut = 0;
        // in the automatic deployment pass (Battle.awaitRedeploy: one piece of the field per 0.2 s)
        battle.awaitRedeploy(t, (b) => up(owner) && b.time + 1e-9 >= t.mem.readyAt && b.redeploy(t, { free: false }));
      }, { owner: t, priority: -10 });
    },
  };
}

/**
 * S3's shell as her attack's turn (the profile's `attackTurn`, ai.js startTurn): ExtraBomb, the first child of the S3 mode's attack
 * group, casts while she holds jesca2_s_3_trigger[extra_bomb] (`unit.mem.jescaExtra`), with or without an enemy, and takes the
 * attack interval as an attack does. Its clip Skill_3_Skill has the length and the OnAttack frame of the attack's Skill_3_Loop, so
 * the turn is timed by the attack's own. The tile is the start's (`_selectTargetTiming` 0); the buff goes at the strike
 * (ActionToOwner on ON_SPELL_ON), so a stun before it leaves the shell for the next turn.
 * @param {Battle} battle @param {Unit} unit @param {Bb} b3
 */
function bombTurn(battle, unit, b3) {
  if (!unit.mem.jescaExtra || !skillOn(unit, S3)) return null;
  const [fr, fc] = dirVec(unit.dir);
  const k = farthestAhead(unit.liveRangeGrid);
  const to = { x: unit.tileC + fc * k, y: unit.tileR + fr * k };
  return {
    start: (/** @type {{ action: number }} */ t) => {
      battle._ev(['face', unit.id, 'D']);   // `_faceToTile`: the tile is straight ahead
      // Skill_3_Skill over the cast (render SIGNAL_CLIPS: the S3 role's `signals`) with its START sound; its cast effect comes with the shell
      battle.fx('kitHit', { x: unit.x, y: unit.y, id: unit.id, src: unit.id, k: 'jesca2:s3shell', signal: 'extraBomb', t: t.action });
    },
    strike: () => { unit.mem.jescaExtra = false; fireBomb(battle, unit, b3, to); },
  };
}

/**
 * The shell leaves her muzzle straight for `to`, the centre of the farthest tile of her range, at its record's speed; the
 * first selectable enemy within its collider's radius (`hitR`, ground or air) or the end point sets it off.
 * @param {Battle} battle @param {Unit} unit @param {Bb} b3 @param {{ x: number, y: number }} to
 */
function fireBomb(battle, unit, b3, to) {
  const { speed, ends, flight } = shotPath(unit, opShot(unit)?.signals?.[EXTRA_BOMB], to);
  const bomb = {
    x: unit.x + ends.from[0], y: unit.y + ends.from[1], tx: to.x, ty: to.y,
    scale: num(b3['attack@extrabomb.atk_scale'], 2.5),
    radius: num(b3['attack@extrabomb.projectile_range'], BOMB_BLAST_FALLBACK),
    stun: num(b3['attack@extrabomb.stun'], 5),
    speed,
    hitR: Number(shotRecord(unit, BOMB).radius),
  };
  if (!(bomb.hitR > 0)) throw new Error(`${unit.def?.charId}: ${BOMB} without its collider radius (tools/local-extract/op_projectiles.py collider_radii)`);
  (unit.mem.jescaShells ??= []).push(bomb);
  // `speed`: the view flies the shell's `_mainEffect` at it (render/fx/kitofficial.js 'bombardShell')
  battle.fx('bombardShell', { x: bomb.tx, y: bomb.ty, id: unit.id, r: bomb.radius, t: flight, speed });
}

/** Move the shells one tick; a shell touching an enemy or reaching its end point explodes. @param {Battle} battle @param {Unit} unit @param {number} dt */
function flyShells(battle, unit, dt) {
  const list = unit.mem.jescaShells;
  if (!list || !list.length) return;
  const keep = [];
  for (const s of list) {
    const dx = s.tx - s.x, dy = s.ty - s.y;
    const d = hypot(dx, dy);
    const step = s.speed * dt;
    let hit = battle.foesInRadius(s.x, s.y, s.hitR).length > 0;
    if (!hit) {
      if (d <= step) { s.x = s.tx; s.y = s.ty; hit = true; } else { s.x += (dx / d) * step; s.y += (dy / d) * step; }
      if (!hit && battle.foesInRadius(s.x, s.y, s.hitR).length > 0) hit = true;
    }
    if (hit) explode(battle, unit, s); else keep.push(s);
  }
  unit.mem.jescaShells = keep;
}

/** @typedef {{ x: number, y: number, tx: number, ty: number, scale: number, radius: number, stun: number }} Jesca2Shell S3's shell in flight (fireBomb) */
/** @param {Battle} battle @param {Unit} unit @param {Jesca2Shell} s */
function explode(battle, unit, s) {
  battle.fx('bombard', { x: s.x, y: s.y, id: unit.id, r: s.radius, k: 'jesca2:s3bomb' }); // the shell's STOP
  // projectile_chr_jesca2_s3_explosion, put there as the shell stops, reaches and hits in the next step (projectiles.js)
  attachShot(battle, unit, { x: s.x, y: s.y }, null, (x, y) => {
    for (const e of battle.foesInRadius(x, y, s.radius)) {
      if (!e.alive) continue;
      // the projectile's buffs first (the stun), then its damage — a dodged one keeps the stun
      battle.applyStatus(e, 'stun', { duration: s.stun, source: unit });
      if (e.alive) battle.dealDamage(unit, e, { amount: unit.s.atk * s.scale, type: 'phys', isSkill: true, tags: ['skill', TAG_BOMB] });
    }
  });
}

/** @type {KitFns} */
export default {
  char_1034_jesca2: (bb, chess) => {
    const t0 = talentBb(chess, 0);   // 灵活应变: def (+18 %)
    const t1 = talentBb(chess, 1);   // 蓄能释放: sp, prob (SPT-Y stage 3: + respawn_time, respawn_time_max)
    const tb = traitBb(chess);       // SPT-Y: ability_range_forward_extend
    const b1 = skillBbOf(chess, S1), b2 = skillBbOf(chess, S2), b3 = skillBbOf(chess, S3);
    const s2 = skillRec(chess, S2);
    const mod = moduleOn(chess) ? /** @type {ModuleState} */ (chess.module).id : null;
    /** @param {Unit} unit */
    const shieldDef = (unit) => (skillOn(unit, S1) ? num(b1.def) : 0) + (skillOn(unit, S3) ? num(b3['jesca2_s_3_token[def].def']) : 0);
    return {
      trait: { attackTurn: (/** @type {Battle} */ battle, /** @type {Unit} */ unit) => bombTurn(battle, unit, b3) },
      skills: {
        [S1]: { kind: 'toggle', mods: { atkPct: num(b1.atk), defPct: num(b1.def) } },
        [S2]: {
          kind: 'duration',
          // 2-5, never grown by 攻击距离 (PRTS 备注)
          targeting: { rangeGrid: s2?.rangeGrid ?? null, noRangeExtend: true },
          mods: { atkPct: num(b2.atk), batPct: batMod(b2.base_attack_time, chess), dodgePhys: num(b2.prob), dodgeArts: num(b2.prob) },
        },
        [S3]: {
          kind: 'ammo', ammo: num(b3['attack@trigger_time'], 20),
          targeting: { rangeExtend: num(b3.ability_range_forward_extend, 1) },
          mods: { atkPct: num(b3.atk), defPct: num(b3['jesca2_s_3[def].def']), batPct: batMod(b3.base_attack_time, chess) },
          onStart({ battle, unit }) { unit.mem.jescaBomb = !!markOf(battle, unit); },
          onEnd({ unit }) { unit.mem.jescaBomb = false; unit.mem.jescaExtra = false; },
        },
      },
      talents: [
        { install(battle, unit) { // 灵活应变: her shield pieces run the shield's kit (set up before the battle starts)
          const kit = () => shieldKit(unit, { s1Ext: num(b1.duration) });
          for (const t of battle.allyUnits) {
            if (!isShieldOf(t, unit) || t.alive || t.deployed) continue;
            if (t.kit) battle.offOwner(t); // a piece set up before her: drop its generic kit's hooks
            battle._setupUnit(t, kit());
          }
          // (her shields fall when she leaves: content/tokens.js installOwnerExit) charge_token[born]: her (re)deployment readies a waiting one
          battle.on('deploy', (c) => {
            if (c.unit !== unit) return;
            for (const t of shieldsOf(battle, unit)) if (!t.alive && !t.removed) t.mem.readyAt = battle.time;
          }, { owner: unit });
          // she and the unit on the tile behind her (b-1, 孤立 ones too: ignoreAllyTargetFree) DEF +def while her shield
          // stands next to her
          const d = num(t0.def);
          if (!(d > 0)) return;
          const aura = () => {
            if (!up(unit) || !markOf(battle, unit)) return;
            const [br, bc] = offsetTile(unit.tileR, unit.tileC, 0, -1, unit.dir);
            for (const a of [unit, battle.unitAt(br, bc)]) {
              if (!a || a.side !== 'ally' || a.kind === 'device' || !a.alive) continue;
              const cur = /** @type {BuffRec | null} */ (a.findBuff(DEF_KEY));
              if (cur && cur.source !== unit && (cur.data?.v ?? 0) > d && cur.timeLeft > 0.05) continue;
              battle.addBuff(a, { key: DEF_KEY, duration: AURA_DUR, mods: { defPct: d }, source: unit, data: { v: d }, tags: ['talent', 'aura'] });
            }
          };
          battle.every(AURA, aura, { owner: unit, immediate: true });
          battle.on('deploy', (c) => { if (isShieldOf(c.unit, unit)) aura(); }, { owner: unit });
        } },
        { install(battle, unit) { // 蓄能释放: the shield hurt ⇒ prob: +sp SP to her (SPT-Y stage 3: its next redeploy −1 s, ≤ 14 s)
          const prob = num(t1.prob), sp = num(t1.sp);
          const cut = num(t1.respawn_time), cutMax = num(t1.respawn_time_max);
          if (!(prob > 0)) return;
          // jesca2_t_2[sp] ON_TAKE_DAMAGE Dice → ModifySp without a cancel filter: a hit the shield dodges or cancels too ('voidHit')
          onDamagedOrVoid(battle, unit, (c) => {
            const t = c.target;
            if (!isShieldOf(t, unit) || !up(unit) || !besideOf(unit, t)) return;
            if (!c.dmg || isHpLoss(c.dmg) || c.type === 'element') return;
            if (!battle.rng.chance(prob)) return;
            giveSp(unit, sp, 'talent');
            if (cut > 0 && cutMax > 0) t.mem.respawnCut = Math.min(cutMax, num(t.mem.respawnCut) + Math.abs(cut));
          });
        } },
      ],
      install(battle, unit) {
        // SPT-X “私家英雄”: 攻击范围内敌人的隐匿效果失效
        if (mod === 'uniequip_002_jesca2') installReveal(battle, unit);
        // SPT-Y 未曾风化: 攻击距离+1 — a permanent extension (her initial range too); S2's 2-5 ignores it (noRangeExtend)
        const ext = num(tb.ability_range_forward_extend);
        if (ext > 0) battle.addBuff(unit, { key: 'module:jesca2:range', mods: { rangeExtend: ext }, persist: true, allowDead: true });
        // S1 / S3: her shields on x-5 DEF +def while the skill runs (JckshdBuff / JckshdBuffS3 auras)
        battle.on('tick', (c) => {
          for (const t of shieldsOf(battle, unit)) {
            if (!t.alive) continue;
            const want = up(unit) && besideOf(unit, t) ? shieldDef(unit) : 0;
            const has = /** @type {BuffRec | null} */ (t.findBuff(SHIELD_SKILL_KEY));
            if (want > 0 && (!has || has.mods?.defPct !== want)) {
              battle.addBuff(t, { key: SHIELD_SKILL_KEY, mods: { defPct: want }, source: unit, tags: ['skill'] });
            } else if (!(want > 0) && has) battle.removeBuff(t, SHIELD_SKILL_KEY);
          }
          // jesca2_s_3[bomb], once she is not stunned / frozen / asleep: InterruptCharacterAttack (_resetCD, then
          // _resetAndClearCD: Ability.ResetCooldown(false), no wait for the first period — confirmed in the official client) cuts
          // her swing and readies her attack, whose next turn the shell then takes (bombTurn)
          if (unit.mem.jescaBomb && skillOn(unit, S3) && unit.canAct) {
            unit.mem.jescaBomb = false;
            unit.mem.jescaExtra = true;
            unit.swing = null; unit.castLeft = 0; unit.atkCd = 0;
          }
          flyShells(battle, unit, c.dt ?? battle.dt);
        }, { owner: unit });
      },
    };
  },
};
