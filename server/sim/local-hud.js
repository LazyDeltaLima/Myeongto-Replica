// Local patch (docs/LOCAL-PATCH.md 「전투 화면 UI」): extra b.snap lists for the official battle HUD.
//
//   ammo: [[id, left, max]] — an allied unit whose HUD shows the official bullet bar (`char_bullet_bar`, one block per
//         bullet, render/hud-bars.js) — the client's rule (code `Character.get_hudPluginMask`): the skill's
//         `_showSpAsBulletMode` (data `bulletMode`, tools/local-extract/skill_hud.py) while the skill is affecting — a
//         passive one always, any other while it runs (else the SP / SP cast slider) —, and the bar shows (UIHudCharBulletBar
//         .UpdatePlugin):
//           * an ammo skill (skills.js kind 'ammo'; client CastSkillWithLimitTimes): the bullets left out of the
//             activation's real total (ammoMax: base + bullets added — 拉特兰, 逃犯引渡手续, refills). The unit tuple's SP
//             keeps its draining share (upstream), which is what the cast slider of an ammo skill without the flag shows
//             (新约能天使 S2 / S3, 予愿安洁莉娜 S3). A skill whose flag was not read (null) shows its bullets as before;
//           * any other skill: its SP out of its max SP (UIBulletBar.ShowBulletCount(maxSp, sp)) — 琳琅诗怀雅's coins
//             are her SP: her kit keeps them in `mem.coins` (0 before the first one), out of the selected skill's
//             blackboard `sp` (「携带此技能时金币上限为N」; skill table spCost 0) — spBullets().
//   shield: [[id, amount]] — an allied unit's barrier HP (屏障 / 护盾: the buffs' `shield` left, damage.js absorbs them), for
//         the official HP bar's barrier part (client UIHudCharHpSlider + shieldUIController.shieldToShow; render/hud-bars.js
//         shieldedBar). Allies only, as the client: its enemy HP slider shows none — an ally built from an enemy record (炎佑,
//         the walkers) has that one too. A hit-count barrier (`shieldHits`) has
//         no amount and is not listed.
//   charge: [[id, n]] — an allied unit with `n` ≥ 1 stored charges of an AUTO skill that can be charged more than once
//         (可充能N次: 瑕光 / 塞雷娅 S1 …), for the official mark over it (client UIHudCharSkillMarkPanel.UpdatePlugin: an
//         AUTO skill whose maxChargeTime > 1 and whose prefab leaves `_hideHudSkillStackCount` off — none of the pool sets
//         it — shows `auto_skill_ready` with `text_skill_cnt` = BasicSkill.availableCnt while it is above 0; render/hud-bars.js
//         SkillMark). MANUAL skills show nothing: their mark needs UNIT_HUD_SKILL_CAST_MASK, which 卫戍协议 turns off
//         (AutoChessUIPlugin.OnGameInit DisableFunction 0xF07B). chargeMark().
//   ovl:  [[id, 1?]] — an allied unit whose running skill is a 过载 skill (data `overload`: the prefab's `_isOverloadSkill`,
//         tools/local-extract/skill_hud.py — 号角 S2 / S3, 洛洛 S2, 维什戴尔 S2, 塔露拉 S3). Its HUD splits the SP cast slider
//         / bullet bar at the client's overload ratio (render/hud-bars.js overloadBar); the share left rides on the unit
//         tuple's SP and `ammo` as for any skill. The second field: the skill has overloaded (`BasicSkill.m_isOverloaded`,
//         one way: 号角 S2's `mem.hornS2Over`), which bullets refilled above the ratio do not undo. overloadMark().
//   hunt: [[id, left, max]] — the rounds of a 猎手 (professions.js installHunter), for the official bar beside it (client
//         HunterBulletBarPluginTalent.get_needDisplay: once the trait shows its rounds — from its start —, but not in the
//         born state nor while an ammo skill runs; render/hud-bars.js HunterBar). hunterRounds().
//   bsp:  [[id, sp, max, cast?]] — an enemy's official SP (`e.mem.lpSp`, content/bosses.js: 管 / 弦 skillSp, 阿利斯泰尔) for the
//         boss SP bar (render/hud-bars.js; only bosses draw it). `cast`, while a skill of its with an SP cost is cast: the
//         share of the cast's time left (EnemyGiantBoss.get_skillRemainingProgress). spCast().
// The sim runs in the browser (public/js/battle/runner.js serves server/sim at /sim/), so this is client-side data.

import { ENEMY_RECORD } from './targeting.js';

/** @import { Battle } from './Battle.js' */
/** @import { Unit } from './units.js' */
/** @import { SkillRuntime } from './skills.js' */

/** The `ammo` list of a snapshot (null when empty). @param {Iterable<Unit>} units */
export function ammoList(units) {
  return hudLists(units).ammo || null;
}

/** `{ ammo?, shield?, charge?, ovl?, hunt?, bsp? }` of a snapshot — each only when non-empty — in one pass over the units; `now` = battle time.
 * @param {Iterable<Unit>} units @param {number} [now] */
export function hudLists(units, now = Infinity) {
  /** @type {{ ammo?: number[][], shield?: number[][], charge?: number[][], ovl?: number[][], hunt?: number[][], bsp?: number[][] }} */
  const out = {};
  for (const u of units) {
    if (!u.alive || !u.deployed || u.hidden) continue;
    if (u.side === 'ally') {
      let sh = 0;
      if (!ENEMY_RECORD.test(u.defId)) for (const b of /** @type {{ shield: number }[]} */ (u.buffs || [])) if (b && b.shield > 0) sh += b.shield;
      if (sh >= 0.5) (out.shield || (out.shield = [])).push([u.id, Math.round(sh)]);
      const bar = bulletView(u.skill, u);
      if (bar) (out.ammo || (out.ammo = [])).push([u.id, bar[0], bar[1]]);
      const n = chargeMark(u.skill);
      if (n) (out.charge || (out.charge = [])).push([u.id, n]);
      const r = hunterRounds(u, now);
      if (r) (out.hunt || (out.hunt = [])).push([u.id, r[0], r[1]]);
      if (overloadMark(u.skill)) (out.ovl || (out.ovl = [])).push(u.mem?.hornS2Over ? [u.id, 1] : [u.id]);
    } else {
      const v = u.mem && u.mem.lpSp;
      if (v && v[1] > 0) {
        const c = spCast(u, now), row = [u.id, Math.round(v[0] * 10) / 10, v[1]];
        if (c != null) row.push(c);
        (out.bsp || (out.bsp = [])).push(row);
      }
    }
  }
  return out;
}

/**
 * The share (0..1) left at `now` of the cast of enemy `u`'s skill with an SP cost, or null while it casts none. As the
 * client: its last skill `isSpCostSkill` (spCost > 0) and `isSkillAffecting` (the ability casting), 1 − the ability's
 * cooldownProgress, whose timer restarts as the cast begins: its period the attack interval (`_timeMode` 0: 械's SP
 * skills) or the cast itself, the clip as it is (1: 管's, 阿利斯泰尔's) — castLength in content/enemies.js.
 * @param {Unit} u @param {number} now
 */
export function spCast(u, now) {
  const ab = u.mem?.ab, k = ab?.casting;
  if (!k || !(k.dur > 0) || !(now < k.until - 1e-9) || !(ab.sk?.[k.a?.name]?.sp > 0)) return null;
  const period = (k.cast?.time ?? 0) === 0 ? u.s.interval : k.dur;
  return period > 0 ? Math.round(Math.min(1, Math.max(0, 1 - (k.dur - (k.until - now)) / period)) * 1000) / 1000 : 0;
}

/**
 * The stored charges the official mark shows over a unit whose skill is `sk` (see the header `charge`), or 0: an AUTO
 * skill of more than one charge, its charges ready now (BasicSkill.availableCnt — the SP over its cost, whole).
 * @param {SkillRuntime | null} sk
 */
export function chargeMark(sk) {
  if (!sk || sk.noSkill || sk.kind === 'passive' || !(sk.maxCharges > 1)) return 0;
  if (String(sk.def?.skillType ?? '').toUpperCase() !== 'AUTO') return 0;
  return Math.max(0, Math.min(sk.maxCharges, sk.charges | 0));
}

/**
 * `[left, max]` of the rounds a 猎手 shows at `now` (see the header `hunt`), or null.
 * @param {Unit} u @param {number} now
 * @returns {[number, number] | null}
 */
export function hunterRounds(u, now) {
  if (!u.trait?.reload || now < (u.bornUntil ?? -Infinity) - 1e-9) return null;
  if (u.skill && !u.skill.noSkill && u.skill.kind === 'ammo' && u.skill.active) return null;
  return [Math.max(0, Number(u.trait.ammo) || 0), Number(u.profile?.ammoMax ?? 8)];
}

/** Whether a unit's skill `sk` is a 过载 skill running now (see the header `ovl`). @param {SkillRuntime | null} sk */
export function overloadMark(sk) {
  return !!(sk && !sk.noSkill && sk.active && sk.kind !== 'passive' && sk.def?.overload === 1);
}

/**
 * `[left, max]` of the bullet bar a unit's skill `sk` shows now (see the header), or null: an ammo skill while it runs
 * (unless the client gives it the cast slider: `bulletMode` 0), a skill with `bulletMode` 1 while it is affecting.
 * @param {SkillRuntime | null} sk @param {Unit | null} [u]
 * @returns {[number, number] | null}
 */
export function bulletView(sk, u) {
  if (!sk || sk.noSkill) return null;
  const mode = sk.def?.bulletMode ?? null;
  if (sk.kind === 'ammo') {
    if (!sk.active || mode === 0) return null;
    const max = Math.max(1, sk.ammoMax || sk.ammo || 0, sk.ammoLeft);
    return [Math.max(0, sk.ammoLeft | 0), max | 0];
  }
  if (mode !== 1 || !(sk.kind === 'passive' || sk.active)) return null;
  return spBullets(sk, u);
}

/**
 * The SP of a non-ammo bullet-mode skill as `[sp, maxSp]` (whole numbers, sp ≤ maxSp), or null when it has no max: 琳琅诗怀雅's
 * purse (her kit's `mem.coins`, out of the skill's blackboard `sp`), else the skill's own SP out of its cost.
 * @param {SkillRuntime} sk @param {Unit | null} [u]
 * @returns {[number, number] | null}
 */
function spBullets(sk, u) {
  const purse = typeof sk.id === 'string' && sk.id.startsWith('skchr_swire2_');
  const max = Math.floor(Number(purse ? sk.bb?.sp : sk.spCost));
  if (!(max >= 1)) return null;
  const v = Math.floor(Number(purse ? (u?.mem?.coins ?? 0) : sk.sp));
  return [Math.min(max, Math.max(0, Number.isFinite(v) ? v : 0)), max];
}

/**
 * The 'dmg' event's 5th field (render/num-official.js): 1 = a critical hit (client `Modifier.get_isCritical`,
 * BattleConsts.MODIFIER_CRIT_THRESHOLD 1.5): `final` (after 脆弱, damage multipliers and 穿透) ≥ 1.5 × `expected`, the damage the
 * client expects of it (damage.js expectedOf) — whatever its attack type, and a 无来源 or 持续 one too; 2 = one the data
 * force to show: 蕾缪安 S2's aimed shot ('snipe') and S3's shells ('bombard') (FixedValueDamage `_forceDisplayDamageNum` of
 * projectile_chr_lemuen_s2 and lemuen_s3_attack); 0 = none. A 流失 is no damage instance.
 */
const CRIT_THRESHOLD = 1.5;
/** @param {{ tags?: string[] }} dmg @param {number} expected @param {number} final */
export function damageNumberFlag(dmg, expected, final) {
  const tags = dmg.tags || [];
  if (tags.includes('bombard') || tags.includes('snipe')) return 2;
  if (tags.includes('hpLoss')) return 0;
  return expected > 0 && final >= expected * CRIT_THRESHOLD - 1e-6 ? 1 : 0;
}

/**
 * Blocked numbers (PRTS 作战机制 「强制红字与蓝字」: a hit whose red number is forced but is stopped by a 屏障 / 护盾 shows
 * a blue number when that block allows it, else a yellow 「BLOCK」; maintainer decision 2026-10-07 「파란 숫자랑 BLOCK 넣어줘」).
 * An ordinary critical hit stopped whole shows nothing: `flag` is read on what the block left (damage.js numberLeft).
 * the 'blk' event [id, damage, shown] (shown 1 = blue — client battle/[pack]common.ab `block_text` #3a35d9 —, 0 = BLOCK).
 * Allowed = the client's BlockDamage `_showDamageNumber` (17 of 115 block nodes): in our roster the shields of xi
 * (enemy_xi_s2), mdrock (enemy_mdrock_s_2) and mousek (mousek_shield) — their sim keys below; `key` null: a block of a `hit`
 * handler (damage.js blockHit), none of which shows its number.
 */
const BLOCK_SHOWN = new Set(['ab:xiShield', 'ab:xiShield[a]', 'ab:xiShield[b]', 'ab:xiShield[c]', 'ab:sandDef', 'ab:rockPower']);
/** @param {Battle} battle @param {Unit | null} target @param {number} final @param {number} flag @param {string | null} key */
export function blockedEvent(battle, target, final, flag, key) {
  if (!(flag > 0) || !(final > 0) || !target) return;
  battle._ev(['blk', target.id, Math.round(final), key !== null && BLOCK_SHOWN.has(key) ? 1 : 0]);
}
