// server/sim/content/kits/ops/op-veen.js — 维伊 (char_4226_veen) 自选 operator kit: 6★ 秘术师 (术师), an owned-6★ pick of the
// tier-5 and tier-6 自选 slots; every skill, both talents, the trait and the module (MSC-Y) at every form.
// Kit contract and the 自选 rules: ../README.md ("How to add an operator (自选)").
//
// Forms (data/backups.json units.char_4226_veen, the DIY slot statuses): normal = E2 Lv1, skills at rank 4, no module;
// elite = E2 Lv60, rank 7, MSC-Y at stage 1 (tier 5) or 3 (tier 6). Full potential (the owner's decision of 2026-10-07).
// Sources: character_table / skill_table / battle_equip_table (zh_CN, as built into backups.json) and PRTS 维伊 (the 备注
// quoted below).
// - Trait (秘术师) "攻击造成法术伤害，在找不到攻击目标时可以将攻击能量储存起来之后一齐发射" (ranged arts, hits air units,
//   targetable by ground enemies). PRTS 分支特性信息 秘术师: "能量储存与攻击占用相同的攻击间隔：在进行攻击判定时，若范围内存在
//   有效目标，则进行普通攻击；若无有效目标且能量储存数未满，则改为储存一份攻击能量（属于攻击行为）" — when her attack is ready
//   and she has no valid target she stores one energy and her attack interval starts again (the shared 秘术师 profile,
//   professions.js installMystic, with this kit's `storeEnergy`); the energies fly with her next attack, at its target
//   ("由储存能量形成的弹道造成攻击力100%的法术普通伤害").
//   T1 “在挥刀之前” "特性储存的能量达到3个时，合成为1个转置能量（至多储存等同于9倍的能量）" (trait bb merge_cnt 3, times 9):
//   3 stored make 1 转置能量, at most times / merge_cnt of those, then no more storing (备注 "转置能量数量达到上限时，停止储存
//   攻击能量"); a 转置能量 hits for merge_cnt × ATK (备注 "攻击力300%的法术普通伤害"). Every shot uses the ATK it left with
//   (备注 "所有攻击、储存能量、转置能量的弹道均使用脱手时的缓存攻击力"), released 转置能量 → main attack → stored energies (S2
//   备注 "弹道创建顺序"); one volley flies to one target and lands at once, so the kit resolves all its hits as the main bolt
//   lands (the engine's own hit makes none: `hitsFn` 0), with that attack's attackId, the later ones only on a target still
//   alive. A new deployment starts with nothing stored: every deployment is a fresh unit in the official client (docs/rules/
//   sim.md 「누가 막나」 주기: `OnAllocate` → `Character.OnReset`).
// - T1 “在挥刀之前” "拥有转置能量时攻击力+10%，未拥有转置能量时攻击速度+15" (full potential: ATK +12 %; bb atk / attack_speed):
//   two toggles on her stored state (checked every tick — the 备注's "攻击力加成失效存在短暂延迟": the volley that spends the
//   转置能量 keeps it).
// - T2 战争技艺 "攻击和储存的能量使目标在5秒内每秒受到90点法术伤害（至多叠加3次，发射转置能量可以叠加3次），维伊不以该效果影响的
//   敌人为攻击目标" (bb attack@duration / attack@value / attack@max_stack_cnt; MSC-Y stage 3: 120 / 4): each hit adds 1
//   stack (a 转置能量 3, an S3 bounce 1 — S3 备注 "相当于一发储存能量"), each stack attack@value arts per second, the 5 s
//   restarting with every stack (veen_t_2[damage]: overrideType STACK, one timer — `clearAllStackCntWhenTimeUp` — renewed by
//   each application, at the cap too — `refreshRemainingTimeWhenStackMax`); she never picks a marked enemy (canAttack / beforeAttack, as 深靛 skips bound
//   enemies — with only marked enemies in range she stores energy).
// - MSC-Y “军械库” "拥有已储存的攻击能量时，攻击速度+30" (hidden module talent attack_speed): while she holds any energy.
// - S1 “自呼号生发” (AUTO, 18 s): ASPD +attack_speed — an AUTO skill acting on herself fires at full SP (kits/README.md
//   checklist 5: `trigger: 'SP_FULL'`; its skill prefab skchr_veen_1 has no `_trigger` search, checked in the official client).
// - S2 “以鲜血洗去” (MANUAL, 28 s, data DEFAULT): attack interval base_attack_time (a flat −0.5 s on 3.0 s); every released
//   main attack or stored energy adds a stack (a 转置能量 3), at most …max_stack_cnt: ATK +…atk and ASPD +…attack_speed each,
//   until the skill ends; a shot leaving later in the same volley already has the stacks of those before it (备注).
// - S3 “用赤铁铭记” (MANUAL, 21 / 18 bullets, data DEFAULT): ASPD +attack_speed; 备注 "技能期间发射的储存能量与转置能量不会
//   产生伤害，维伊仅在每次攻击时根据当前储存能量与转置能量消耗相应数量的弹药（不考虑是否足够），并令本次攻击获得相应弹射次数":
//   an attack spends 1 bullet per stored energy and merge_cnt per 转置能量 (none without) and its main hit
//   (attack@base_atk_scale × ATK) bounces that many times within 1.7 tiles (备注 "弹射半径1.7": its selector circle), to the
//   enemy it has hit the fewest times, never the one it is on while another is in reach, the nearest of equals
//   (projectile_chr_veen_s3: `_sortTargetsByHitCountAsc`, `_allowRepetitionIfNoTarget` — text "优先不同目标"), each
//   attack@bounce_atk_scale × the cached ATK arts as the bolt reaches that enemy: it waits attack@delay (0.4 s) and flies on at
//   its `_speedAfterFirstReach` — the 备注's "弹射间隔0.5" is that wait and a short leg (`bounces`, checked against the official
//   client). The skill ends when the bullets run out.

import { num, talentBb, moduleBb, traitBb, skillRec, batMod, toggleBuff, namedRec, shotPath } from '../shared/tier1.js';
import { canTargetEnemy, sortEnemyTargets } from '../../../targeting.js';
import { hypot } from '../../../detmath.js';
/** @import { KitFns, KitChess } from '../shared/tier1.js' */
/** @import { Unit } from '../../../units.js' */
/** @import { Battle } from '../../../Battle.js' */

const S1 = 'skchr_veen_1';
const S2 = 'skchr_veen_2';
const S3 = 'skchr_veen_3';
const ANY = Object.freeze({ canHitFly: true });
/** 用赤铁铭记 备注 "弹射半径1.7" (projectile_chr_veen_s3's selector circle, `_ignoreRangeScale`). */
const BOUNCE_R = 1.7;
/** S3's attack projectile: its record (data shot.skills) holds the bounce legs' speed (`bounce`). */
const S3_SHOT = 'projectile_chr_veen_s3';
const S2_STACK = 'veen:s2stack';
/** S2 at its stack cap: veen_s_2_buff_full[effect] (veen_skill_02_buff_03) on her until the skill ends (render/fxstatus.js KEY_FX). */
const S2_FULL = 'veen:s2full';

/** @param {KitChess} chess @param {string} id */
const bbOf = (chess, id) => skillRec(chess, id)?.bb ?? {};
/** @param {Unit} unit */
const warKey = (unit) => `veen:war:${unit.id}`;
/** @param {Unit} unit @param {Unit} e */
const marked = (unit, e) => !!e.findBuff(warKey(unit));
/** @param {Unit} unit @param {string} id */
const skillOn = (unit, id) => !!(unit.skill && unit.skill.active && unit.skill.id === id);
/**
 * One stored energy / 转置能量 of a volley (`m`: a 转置能量) and the volley an attack sends to one target (state `q`).
 * @typedef {{ atk: number, scale: number, stacks: number, s2: boolean, m?: boolean }} VeenShot
 * @typedef {{ pre: VeenShot[], main: { atk: number, scale: number, bounces: number }, post: VeenShot[] }} VeenVolley
 * @typedef {{ s: number, t: number, q: Map<Unit['id'], VeenVolley[]>, use: number, k: number }} VeenState
 */
/**
 * Her stored energies (per deployment): `s` stored, `t` 转置能量, `q` the volleys in flight per target, `use` the S3 bullets of
 * the attack just made, `k` the S2 stacks.
 * @param {Unit} unit @returns {VeenState}
 */
const stateOf = (unit) => unit.trait.veen ?? (unit.trait.veen = { s: 0, t: 0, q: new Map(), use: 0, k: 0 });

/** Enemies she may pick: in her range (or blocked by her), none under her 战争技艺. @param {Battle} battle @param {Unit} unit @param {Record<string, unknown>} prof */
function validTargets(battle, unit, prof) {
  const cands = battle.enemiesInKeys(unit.rangeKeys, unit, prof);
  for (const e of battle.blockedTargets(unit, prof)) if (!cands.includes(e)) cands.push(e);
  return cands.filter((e) => !marked(unit, e));
}

/** @type {KitFns} */
export default {
  char_4226_veen: (bb, chess) => {
    const t0 = talentBb(chess, 0);
    const t1 = talentBb(chess, 1);
    const tb = traitBb(chess);
    const hidden = moduleBb(chess);   // MSC-Y: attack_speed
    const b1 = bbOf(chess, S1), b2 = bbOf(chess, S2), b3 = bbOf(chess, S3);
    const merge = Math.max(1, Math.floor(num(tb.merge_cnt, 3)));
    const tMax = Math.max(1, Math.floor(num(tb.times, 9) / merge));
    const war = { dur: num(t1['attack@duration']), value: num(t1['attack@value']), max: Math.max(1, Math.floor(num(t1['attack@max_stack_cnt'], 1))) };
    const s2 = { atk: num(b2['attack@veen_s_2_buff[stack].atk']), aspd: num(b2['attack@veen_s_2_buff[stack].attack_speed']), max: Math.max(0, Math.floor(num(b2['attack@veen_s_2_buff[stack].max_stack_cnt']))) };

    /** 战争技艺: `n` stacks on `e`. @param {Battle} battle @param {Unit} unit @param {Unit | null} e @param {number} n */
    function warOn(battle, unit, e, n) {
      if (!e || !e.alive || !(war.value > 0) || !(war.dur > 0) || !(n > 0)) return;
      battle.addBuff(e, {
        key: warKey(unit), duration: war.dur, refresh: 'stack', stacks: Math.min(n, war.max), maxStacks: war.max, source: unit,
        // shown (`visible`): veen_t_2[damage]'s veen_talent_02_debuff_01 on the enemy (render/fxstatus.js KEY_FX)
        interval: 1, data: { value: war.value }, visible: true,
        onTick: ({ battle: b, unit: t, buff }) => { b.dealDamage(unit, t, { amount: buff.data.value * buff.stacks, type: 'arts', canDodge: false, noCalc: true, tags: ['talent', 'dot', 'veenWar'] }); },   // (FixedValueDamage)
      });
    }
    /** S2: `n` more stacks (a released shot). @param {Battle} battle @param {Unit} unit @param {number} n */
    function s2Stack(battle, unit, n) {
      if (!skillOn(unit, S2) || !(s2.max > 0)) return;
      const v = stateOf(unit);
      v.k = Math.min(s2.max, v.k + n);
      battle.addBuff(unit, { key: S2_STACK, mods: { atkPct: s2.atk * v.k, aspd: s2.aspd * v.k }, tags: ['skill'] });
      // veen_s_2_buff[stack] at max_stack_cnt: FilterByBuffStackCount → veen_s_2_buff_full[effect] (once: !CheckContainsBuff)
      if (v.k >= s2.max && !unit.findBuff(S2_FULL)) battle.addBuff(unit, { key: S2_FULL, tags: ['skill'], visible: true });
    }
    /** One hit of the volley: `atk` (cached at release) × `scale` arts, then `stacks` of 战争技艺. @param {Battle} battle @param {Unit} unit @param {Unit} t @param {number} atk @param {number} scale @param {number} stacks @param {number} attackId @param {boolean} isSkill */
    function hitOnce(battle, unit, t, atk, scale, stacks, attackId, isSkill) {
      battle.dealDamage(unit, t, { amount: atk * scale * unit.s.atkScaleMul, type: 'arts', isAttack: true, isSkill, attackId, tags: ['veen'] });
      warOn(battle, unit, t, stacks);
    }
    /**
     * S3: the main bolt (projectile_chr_veen_s3) reached `from` and bounces on `n` times, each bounce × the cached `atk` as it
     * reaches the enemy it flies to. Checked against the official client: on each reach its BounceHitBehaviour (`_onlyCheckHitWhenReachTarget`)
     * hits the enemy it traced (none that fell on the way: `_dontHitWhenTargetDead`), then at once picks the next from that enemy's
     * spot — its selector circle (BOUNCE_R), the fewest hits first (`_sortTargetsByHitCountAsc`), the nearest of equals, not the one
     * it is on while another is in reach (`_allowRepetitionIfNoTarget`) — and BouncedAdvancedMovement.ChangeTraceTarget sends it
     * from where it is to that one's hit point at `_speedAfterFirstReach` (the record's `bounce`) after the projectile blackboard's
     * `delay` (the skill's attack@delay; `_delayToBounce` without it). Nobody in reach: the bounces left are lost.
     * @param {Battle} battle @param {Unit} unit @param {Unit} from @param {number} n @param {number} atk @param {number} attackId
     */
    function bounces(battle, unit, from, n, atk, attackId) {
      const shot = unit.def?.shot?.skills?.find((/** @type {{ key?: string } | null} */ r) => r?.key === S3_SHOT);
      const speed = Number(shot?.bounce);
      if (!(speed > 0)) throw new Error(`${unit.def?.charId ?? unit.id}: ${S3_SHOT} has no \`bounce\` speed (tools/local-extract/enemy_projectiles.py movement)`);
      const wait = Math.max(0, num(b3['attack@delay'], 0));
      const hit = new Map();
      /** It reaches `cur` (null: that one fell on the way) at (x, y), `left` bounces to go. @param {Unit | null} cur @param {number} x @param {number} y @param {number} left */
      const reach = (cur, x, y, left) => {
        if (cur) hit.set(cur, (hit.get(cur) ?? 0) + 1);
        if (left <= 0) return;
        const cx = cur ? cur.x : x, cy = cur ? cur.y : y;
        const near = battle.enemiesInRadius(cx, cy, BOUNCE_R).filter((e) => canTargetEnemy(unit, e, ANY));
        let pool = near.filter((e) => e !== cur);
        if (!pool.length) pool = near;
        let next = null, bn = Infinity, bd = Infinity;
        for (const e of pool) {
          const k = hit.get(e) ?? 0, d = hypot(e.x - cx, e.y - cy);
          if (k < bn || (k === bn && (d < bd - 1e-9 || (Math.abs(d - bd) <= 1e-9 && next && e.spawnSeq < next.spawnSeq)))) { bn = k; bd = d; next = e; }
        }
        if (!next) return;
        const to = next;
        // from the hit point it reached (the enemy's, as the bolt at it aimed; its spot once that one fell) to the next one's
        const ends = { from: cur ? shotPath(unit, shot, cur).ends.to : [0, 0], to: shotPath(unit, shot, to).ends.to };
        // sent as it reaches: `from` the enemy it reached (render/fx/kitofficial.js veenBounce holds veen_skill_03_trail_02 there
        // `wait` s — SetDelayToStart — then flies it to `target` at `speed`)
        battle.fx('veenBounce', { x: cx, y: cy, id: unit.id, target: to.id, ...(cur ? { from: cur.id } : null), speed, wait });
        battle.after(wait, () => {
          battle.addProjectile({
            from: { x: cx, y: cy }, target: to, speed, ends, visual: 'none', source: unit, hitDead: true,
            onHit: (/** @type {{ target: Unit | null, x: number, y: number }} */ { target: t, x: hx, y: hy }) => {
              if (t && t.alive) {
                battle.dealDamage(unit, t, { amount: atk * num(b3['attack@bounce_atk_scale'], 1) * unit.s.atkScaleMul, type: 'arts', isAttack: true, attackId, tags: ['veen', 'veenBounce'], k: 'skill' });   // projectile_chr_veen_s3's HIT on each enemy it bounces to, S3 over or not
                warOn(battle, unit, t, 1);
              }
              reach(t, hx, hy, left - 1);
            },
          });
        });
      };
      reach(from, from.x, from.y, n);
    }
    /**
     * A stored energy / 转置能量 of the volley landing: its projectile's HIT sound — her ChargeAttack ability's
     * projectile_chr_veen / _merged, under S2 ChargeAttackS2's _s2 / _s2_merged (public/js/audio.js kitHit).
     * @param {Battle} battle @param {Unit} unit @param {Unit} victim @param {VeenShot} p
     */
    function landSound(battle, unit, victim, p) {
      battle.fx('kitHit', { x: victim.x, y: victim.y, id: unit.id, k: `veen:${p.s2 ? 's2' : ''}${p.m ? 'm' : ''}hit` });
    }
    /** The main bolt of an attack lands on `victim`: every hit of its volley (released in order), then the S3 bounces. @param {Battle} battle @param {Unit} unit @param {Unit} victim @param {number} attackId @param {boolean} isSkill */
    function land(battle, unit, victim, attackId, isSkill) {
      const v = stateOf(unit);
      const list = v.q.get(victim.id);
      const rec = list ? list.shift() : null;
      if (list && !list.length) v.q.delete(victim.id);
      if (!rec) { hitOnce(battle, unit, victim, unit.s.atk, 1, 1, attackId, isSkill); return; }
      for (const p of rec.pre) { if (!victim.alive) return; landSound(battle, unit, victim, p); hitOnce(battle, unit, victim, p.atk, p.scale, p.stacks, attackId, isSkill); }
      if (!victim.alive) return;
      hitOnce(battle, unit, victim, rec.main.atk, rec.main.scale, 1, attackId, isSkill);
      if (rec.main.bounces > 0) bounces(battle, unit, victim, rec.main.bounces, rec.main.atk, attackId);
      for (const p of rec.post) { if (!victim.alive) return; landSound(battle, unit, victim, p); hitOnce(battle, unit, victim, p.atk, p.scale, p.stacks, attackId, isSkill); }
    }

    return {
      trait: {
        hitsFn: () => 0,   // the volley's hits are the kit's (land)
        onEachHit(/** @type {Battle} */ battle, /** @type {Unit} */ unit, /** @type {Unit} */ victim, /** @type {{ kind?: unknown, attackId: number, isSkill?: unknown, [key: string]: unknown }} */ hc) { if (hc.kind === 'main' && victim && victim.side === 'enemy') land(battle, unit, victim, hc.attackId, !!hc.isSkill); },
        // only enemies under her 战争技艺 in range: no valid target — she holds her fire (and stores energy)
        canAttack(battle, u) { return validTargets(battle, u, u.profile).length > 0; },
        // the mystic store (the shared profile calls it at her attack check with no valid target — professions.js
        // installMystic: an attack action, the interval restarts): one energy, 3 merge into a 转置能量; none once the
        // 转置能量 are at their cap (a full store: she idles)
        storeEnergy(battle, unit) {
          const v = stateOf(unit);
          if (v.t >= tMax) return false;
          const merged = ++v.s >= merge;
          if (merged) { v.s -= merge; v.t++; }
          // the store is her attack ability's charge behaviour (`_chargeAnimKey` Charge — render/units.js: the fx `signal` →
          // the role's `signals` clip); `n` the energies stored now, a 转置能量 counting merge_cnt (the shared 秘术师 rule's
          // charge effects, fxgame.js chargeStore); `merged`: this store made a 转置能量 — its sound is the merge's instead of
          // the store's (MergeableChargeUberEffectEmitter: `k`)
          battle.fx('mysticStore', { x: unit.x, y: unit.y, id: unit.id, signal: 'store', n: v.s + merge * v.t, k: merged ? 'veen:merge' : 'veen:store', ...(merged ? { merged: 1 } : null) });
          return true;
        },
        install(battle, unit) {
          battle.on('deploy', (ctx) => { if (ctx.unit === unit) unit.trait.veen = null; }, { owner: unit });
          battle.on('death', (ctx) => { if (ctx.unit && ctx.unit.side === 'enemy') stateOf(unit).q.delete(ctx.unit.id); }, { owner: unit });
        },
      },
      skills: {
        [S1]: { kind: 'duration', trigger: { rule: 'SP_FULL' }, mods: { aspd: num(b1.attack_speed) } },
        [S2]: {
          kind: 'duration',
          mods: { batPct: batMod(b2.base_attack_time, chess) },
          onStart({ battle, unit }) { stateOf(unit).k = 0; battle.removeBuff(unit, S2_STACK); battle.removeBuff(unit, S2_FULL); },
          onEnd({ battle, unit }) { stateOf(unit).k = 0; battle.removeBuff(unit, S2_STACK); battle.removeBuff(unit, S2_FULL); },
        },
        [S3]: {
          kind: 'ammo',
          ammo: num(b3['attack@trigger_time'], 1),
          mods: { aspd: num(b3.attack_speed) },
          // bullets: 1 per stored energy, merge_cnt per 转置能量 the attack released (none without)
          onAttack(ctx) {
            ctx.noAmmo = true;
            const { battle, unit, skill } = ctx;
            const v = stateOf(unit);
            const n = v.use;
            v.use = 0;
            for (let i = 0; i < n && skill.active; i++) {
              skill.ammoLeft--;
              battle.emit('ammoUsed', { unit, left: skill.ammoLeft, skill });
              if (skill.ammoLeft <= 0) skill.end('ammo');
            }
          },
        },
      },
      talents: [
        { install(battle, unit) { // “在挥刀之前”: ATK while holding a 转置能量, ASPD while holding none
          const atk = num(t0.atk), aspd = num(t0.attack_speed);
          if (atk) toggleBuff(battle, unit, 'talent:veen:merged', () => stateOf(unit).t > 0, { atkPct: atk });
          if (aspd) toggleBuff(battle, unit, 'talent:veen:unmerged', () => stateOf(unit).t === 0, { aspd });
        } },
        { install(battle, unit) { // 战争技艺: the stacks come with every hit (warOn); she never picks a marked enemy
          battle.on('beforeAttack', (ctx) => {
            if (ctx.attacker !== unit || ctx.targets.every((/** @type {Unit} */ e) => !marked(unit, e))) return;
            const prof = ctx.profile || unit.profile;
            const cands = validTargets(battle, unit, prof);
            sortEnemyTargets(battle, unit, cands, prof.priority);
            ctx.targets = cands.slice(0, Math.max(1, ctx.targets.length));
          }, { owner: unit });
        } },
      ],
      install(battle, unit) {
        // the ability the attack is (Default / S1 / S2: an ability group): AttackWithMergeBall while she holds a 转置能量 — its
        // Selector asks for veen_charge_ball_merged, the Trait ChargeableGroup's buff once merge_cnt energies merged (T1 reads
        // the same buff) — else AttackBase; its 'atk' signal picks that child's shot hit (char_modes.py talentAtk:
        // veen_attack_rank_02_hit_01, AttackBase's _01). S3's attack is one ability.
        battle.on('beforeAttack', (ctx) => {
          if (ctx.attacker === unit && stateOf(unit).t > 0 && !skillOn(unit, S3)) ctx.signal = 'AttackWithMergeBall';
        }, { owner: unit });
        // MSC-Y: ASPD while she holds stored energy
        const msc = num(hidden.attack_speed);
        if (msc) toggleBuff(battle, unit, 'trait:veen:stored', () => { const v = stateOf(unit); return v.s + v.t > 0; }, { aspd: msc });
        // the volley leaves with the attack: 转置能量 → main → stored, each with the ATK of its release (S2 stacks between)
        battle.on('attack', (ctx) => {
          if (ctx.attacker !== unit || !ctx.targets.length) return;
          const v = stateOf(unit);
          const t = v.t, s = v.s;
          v.t = 0; v.s = 0;
          const s3 = skillOn(unit, S3);
          const pre = /** @type {VeenShot[]} */ ([]), post = /** @type {VeenShot[]} */ ([]);
          const s2on = skillOn(unit, S2);
          for (let i = 0; i < t; i++) { if (!s3) pre.push({ atk: unit.s.atk, scale: merge, stacks: merge, s2: s2on, m: true }); s2Stack(battle, unit, merge); }
          const main = { atk: unit.s.atk, scale: s3 ? num(b3['attack@base_atk_scale'], 1) : 1, bounces: s3 ? s + merge * t : 0 };
          s2Stack(battle, unit, 1);
          for (let i = 0; i < s; i++) { if (!s3) post.push({ atk: unit.s.atk, scale: 1, stacks: 1, s2: s2on }); s2Stack(battle, unit, 1); }
          v.use = s3 ? s + merge * t : 0;
          ctx.targets.forEach((tg, i) => {
            const list = v.q.get(tg.id) ?? [];
            list.push(i === 0 ? { pre, main, post } : { pre: [], main: { atk: main.atk, scale: main.scale, bounces: 0 }, post: [] });
            v.q.set(tg.id, list);
          });
          // (`s2` / `s3`: the skill mode — its ChargeAttack ability's projectiles, render/fx/kitofficial.js —; `speed` / `mspeed` the
          // records' of the stored and the merged one it fires: ChargeAttackDefault projectile_chr_veen / _merged, ChargeAttackS2 _s2 / _s2_merged)
          if (t || s) {
            const pk = s2on ? 'projectile_chr_veen_s2' : 'projectile_chr_veen';
            const fly = s3 ? null : { speed: namedRec(unit, pk).speed, mspeed: namedRec(unit, `${pk}_merged`).speed };
            battle.fx('veenVolley', { x: unit.x, y: unit.y, id: unit.id, target: ctx.targets[0].id, stored: s, merged: t, ...(s3 ? { s3: 1 } : s2on ? { s2: 1 } : null), ...fly });
          }
        }, { owner: unit });
      },
    };
  },
};
