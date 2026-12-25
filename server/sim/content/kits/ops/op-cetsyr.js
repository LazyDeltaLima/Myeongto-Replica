// server/sim/content/kits/ops/op-cetsyr.js — 魔王 (char_4134_cetsyr) kit, tier 4.
// Conventions of the tier-4 kits: ../shared/tier4.js; kit contract and rules: ../README.md.

import { COLS } from '../../../constants.js';
import { rotateOffset } from '../../../dir.js';
import { hypot, sin, cos } from '../../../detmath.js';
import { canTargetEnemy } from '../../../targeting.js';
import { aggregateMods } from '../../../buffs.js';
import {
  AURA, AURA_DUR, num, tbb, moduleBb, grid, enemyHasTag, whileDeployed, toggleBuff, skillActive, isSel, alt,
  withDefaults,
} from '../shared/tier4.js';
import { shotCollider } from '../shared/tier1.js';
/** @import { KitFns } from '../shared/tier1.js' */
/** @import { Battle } from '../../../Battle.js' */
/** @import { Unit } from '../../../units.js' */
/** @import { Profile } from '../../../professions.js' */
/** @import { BuffRec } from '../../bonds/shared.js' */

/** 魔王 T1 微尘: the mote's projectile, whose collider's radius is its collision radius (PRTS 备注 0.4); orbit radius / speed come from the talent bb. */
const MOTE_SHOT = 'projectile_chr_cetsyr_talent';

/**
 * The 魔王 whose 魔王残响 acts for `unit`'s side: the first of that player's 魔王 on the field (alive and deployed — PRTS:
 * 「上阵时」 means 「在场时」), so two copies do not stack. Checked against the official client: the talent is a
 * GlobalAuraAbility (charpack talent 2) giving every allied unit but traps the buff `cetsyr_t_2[damage_resistance]`
 * (template filtertag[reduce_damage], overrideType DEFAULT, no disableOverride / independentCharacterSource, removed
 * when she leaves); each copy adds its own, both land in the one override group of that key, only the first of the
 * queue is enabled, and the ON_TAKE_DAMAGE dispatch skips disabled buffs — one reduction while any of hers is there.
 * @param {Battle} battle @param {Unit} unit @returns {Unit | null}
 */
function echoOf(battle, unit) {
  for (const a of battle.allyUnits) if (a.alive && a.deployed && a.ownerId === unit.ownerId && a.def?.charId === unit.def?.charId) return a;
  return null;
}

/**
 * The targets of her 鼓舞 (S2 `GeneralAbilities/Encourage`, S3 `Encourage`): the allies of her range, 孤立 ones too — both
 * auras' FilterBuffTargetValidator has `ignoreAllyTargetFree` (checked against the official client; her trait's AuraHeal
 * and S3's HP redistribution, which ride that heal aura, do not: alliesInGrid without it). docs/rules/sim.md 「치료 금지와 孤立」
 */
const ENCOURAGE_OPTS = Object.freeze({ ignoreAllyTargetFree: true });

/**
 * 鼓舞 (ba.inspire "获得额外附加的基础属性加成（同类属性取最高）"): +`val` ATK (or max HP) on top of the target's own
 * percentage multipliers (the flat mod is compensated, so an ATK+% skill does not scale it), the strongest source wins
 * (the ATK key `inspire` is shared with 浊心斯卡蒂's 鼓舞); units flagged `mem.noInspire` (bards: 自身不受鼓舞影响) never
 * receive it. Refreshed by an aura: lapses within AURA_DUR once the source stops.
 * @param {Battle} battle @param {Unit} target @param {number} val @param {Unit} src @param {'atk' | 'hp'} [stat]
 */
function inspire(battle, target, val, src, stat = 'atk') {
  if (!(val > 0) || !target || !target.alive || target.mem?.noInspire) return;
  const key = stat === 'hp' ? 'inspire:hp' : 'inspire';
  const cur = /** @type {BuffRec | null} */ (target.findBuff(key));
  if (cur && cur.data && cur.data.src !== src.id && cur.data.val > val && cur.timeLeft > 1e-6) return;
  const { add, mul } = aggregateMods(/** @type {BuffRec[]} */ (target.buffs).filter((b) => b.key !== key));
  const f = stat === 'hp' ? Math.max(0, 1 + (add.hpPct ?? 0)) * (mul.hpMul ?? 1) : Math.max(0, 1 + (add.atkPct ?? 0)) * (mul.atkMul ?? 1);
  const flat = f > 1e-6 ? val / f : val;
  battle.addBuff(target, { key, mods: stat === 'hp' ? { hpFlat: flat } : { atkFlat: flat }, duration: AURA_DUR, source: src, visible: true, data: { src: src.id, val } });
}

export default withDefaults({
  // ===== 魔王 (bard) S3 编织重构现世 — wider range, trait 65 %, motes stay, 鼓舞 +65 % of her max HP, HP redistribution
  //       S1 往昔萦绕身旁 (SP_FULL toggle, 持续时间无限: trait 20 %/28 %, motes respawn in `talent_cool_down` s); S2 明日渺远不及
  //       (motes cap +3 and 6 at once, wider orbit — enemies within outside_radius — no longer touch operators: a mote
  //       hitting an enemy deals 220 %/260 % ATK true damage + 3 s bind and respawns like any mote [ASSUMED]; 鼓舞: other
  //       allies in range ATK + 65 %/80 % of her ATK)
  char_4134_cetsyr: (bb, chess, def) => {
    const t0 = tbb(def, 0), t1 = tbb(def, 1), mb = moduleBb(def), moteHitRadius = shotCollider(def, MOTE_SHOT).radius;
    const g = grid(def.skill?.rangeGrid);
    const redistIv = Math.max(0.5, num(bb['attack@cetsyr_s_3[cal_hp_ratio].interval'], 2));
    const S1 = isSel(def, 'skchr_cetsyr_1'), S2 = isSel(def, 'skchr_cetsyr_2'), S3 = isSel(def, 'skchr_cetsyr_3');
    const baseCnt = Math.max(0, Math.floor(num(t0.cnt, 3)));
    const MOTE_GAP = 0.5; // [ASSUMED] minimal time between two motes hitting the same enemy (s)
    const setTrait = (/** @type {Unit} */ unit, /** @type {unknown} */ v) => { unit.mem.bardBase ??= /** @type {Profile} */ (unit.profile).auraRatio; /** @type {Profile} */ (unit.profile).auraRatio = num(v, unit.mem.bardBase); };
    const resetTrait = (/** @type {Unit} */ unit) => { if (unit.mem.bardBase != null) /** @type {Profile} */ (unit.profile).auraRatio = unit.mem.bardBase; };
    return {
      skills: {
        ...alt(def, {
          skchr_cetsyr_1: () => ({
            kind: 'toggle',
            onStart({ battle, unit }) { setTrait(unit, bb['attack@atk_to_hp_recovery_ratio']); battle.fx('mote', { x: unit.x, y: unit.y, id: unit.id, src: unit.id }); },
            onEnd({ unit }) { resetTrait(unit); },
          }),
          skchr_cetsyr_2: () => ({
            kind: 'duration',
            onStart({ battle, unit }) {
              // “微尘”上限+3，立刻获得6枚“微尘”
              unit.mem.motes = new Array(baseCnt + 3).fill(-Infinity);
              unit.mem.moteHit = new Map();
              battle.fx('reweave', { x: unit.x, y: unit.y, id: unit.id, n: unit.mem.motes.length });
            },
            onTick({ battle, unit }) { // 鼓舞: other allies in range ATK + x % of her ATK
              for (const a of battle.alliesInGrid(unit, ENCOURAGE_OPTS)) if (a !== unit) inspire(battle, a, unit.s.atk * num(bb['attack@atk'], 0.65), unit);
            },
            onEnd({ battle, unit }) {
              // back to the normal cap: the motes that come back first are kept
              unit.mem.motes = (unit.mem.motes || []).slice().sort((/** @type {number} */ a, /** @type {number} */ b) => a - b).slice(0, baseCnt);
              unit.mem.moteHit = null;
            },
          }),
        }),
        skchr_cetsyr_3: {
          kind: 'duration',
          targeting: g ? { rangeGrid: g } : undefined,
          onStart({ battle, unit }) {
            setTrait(unit, bb['attack@atk_to_hp_recovery_ratio']);
            unit.mem.redist = 0;
            battle.fx('reweave', { x: unit.x, y: unit.y, id: unit.id });
          },
          onTick({ battle, unit, dt }) {
            for (const a of battle.alliesInGrid(unit, ENCOURAGE_OPTS)) if (a !== unit) inspire(battle, a, unit.s.maxHp * num(bb.max_hp, 0.65), unit, 'hp');
            unit.mem.redist += dt;
            if (unit.mem.redist + 1e-9 < redistIv) return;
            unit.mem.redist -= redistIv;
            const pool = battle.alliesInGrid(unit); // local patch: 不成为治疗目标 / 禁疗 allies too — not a heal (client S3 selector ignoreHealFree 1; PRTS "所有友方单位"); docs/LOCAL-PATCH.md
            let hp = 0, max = 0;
            for (const a of pool) { hp += a.hp; max += a.s.maxHp; }
            if (!(max > 0) || pool.length < 2) return;
            const ratio = Math.min(1, hp / max);
            for (const a of pool) a.hp = Math.max(1, Math.min(a.s.maxHp, a.s.maxHp * ratio));
            battle.fx('redistribute', { x: unit.x, y: unit.y, id: unit.id, ratio: Math.round(ratio * 1000) / 1000 });
          },
          onEnd({ unit }) { if (unit.mem.bardBase != null) /** @type {Profile} */ (unit.profile).auraRatio = unit.mem.bardBase; },
        },
      },
      talents: [
        { install(battle, unit) { // 过往尘埃: 3 motes orbit her; one touching an operator ⇒ her trait regen ×1.5 on it for 6 s; back after 6 s
          // PRTS 备注: evenly spread, counter-clockwise, orbit radius range_radius 1.15, 30°/s (dynamic_spd), collision radius
          // 0.4; a mote never collides with an operator under a mote's effect; each mote respawns on its own timer
          unit.mem.motes = new Array(baseCnt).fill(-Infinity);
          const orbit = num(t0.range_radius, 1.15), spd = (num(t0.dynamic_spd, 30) * Math.PI) / 180;
          unit.mem.noInspire = true; // trait: 自身不受鼓舞影响 (another bard's 鼓舞 skips her)
          const cooldown = () => (S1 && skillActive(unit) ? num(bb.talent_cool_down, 3) : num(t0.cooldown, 6)); // S1: 重生速度加快
          const takeMote = () => {
            const i = unit.mem.motes.findIndex((/** @type {number} */ t) => t <= battle.time + 1e-9);
            if (i < 0) return false;
            unit.mem.motes[i] = battle.time + cooldown();
            return true;
          };
          // the motes there now, for the client's orbiting projectiles (render/fx/kitofficial.js 'motes': projectile_chr_cetsyr_talent
          // `_mainEffect`, S2 / S3 their own): count `n` of cap `cap`, skill look `sk` (2 / 3, 0 the talent's), orbit radius `r` and
          // speed `spd` (°/s) of the blackboards. The ones back since the last 'motes' of the same cap and look sound their
          // projectile's cooldown_ready (CoolDownAfterHitBehaviour's ON_CUSTOM_TRIGGER <projectile>_cooldown_ready): `kn`, `kc`
          // times — the running skill's projectile, _s1 / _s2 under S1 / S2, else the talent's; S3's never leave and have no
          // such bank (docs/rules/audio.md 「키트가 사건에 싣는 소리 키」)
          const announce = () => {
            const sk = skillActive(unit) ? (S2 ? 2 : S3 ? 3 : 0) : 0;
            const cap = unit.mem.motes.length, n = sk === 3 ? cap : unit.mem.motes.filter((/** @type {number} */ t) => t <= battle.time + 1e-9).length;
            const prev = unit.mem.motesShown;
            if (prev && prev.n === n && prev.cap === cap && prev.sk === sk) return;
            unit.mem.motesShown = { n, cap, sk };
            const r = sk === 2 ? num(bb.outside_radius, 2) : num(t0.range_radius, 1.15), spd = sk === 2 ? num(bb.dynamic_spd, 0.9) : num(t0.dynamic_spd, 30);
            const back = prev && prev.cap === cap && prev.sk === sk && n > prev.n ? n - prev.n : 0;
            const s = skillActive(unit) ? (S1 ? 1 : S2 ? 2 : S3 ? 3 : 0) : 0;
            battle.fx('motes', { x: unit.x, y: unit.y, id: unit.id, n, cap, sk, r, spd, ...(back && s !== 3 ? { kn: `cetsyr:ready${s || ''}`, kc: back } : null) });
          };
          // `k` of a mote reaching an operator (an enemy under S2): its projectile's HIT — the running skill's (2026-11-03,
          // docs/rules/audio.md 「키트가 사건에 싣는 소리 키」)
          const moteHitKey = () => `cetsyr:hit${skillActive(unit) ? (S1 ? 1 : S2 ? 2 : S3 ? 3 : '') : ''}`;
          // a (re)deployed 魔王 starts with every mote there (its talent attaches anew)
          battle.on('deploy', (c) => { if (c.unit === unit) { unit.mem.motes = new Array(baseCnt).fill(-Infinity); unit.mem.motesShown = null; } }, { owner: unit });
          const moteTick = () => {
            if (S2 && skillActive(unit)) {
              // S2: motes orbit wider and hit enemies instead of operators
              const hitAt = unit.mem.moteHit || (unit.mem.moteHit = new Map());
              const foes = battle.foesInRadius(unit.x, unit.y, num(bb.outside_radius, 2)).filter((e) => canTargetEnemy(unit, e, { canHitFly: true }))
                .sort((a, b) => a.id - b.id);
              for (const e of foes) {
                if ((hitAt.get(e.id) ?? -Infinity) > battle.time + 1e-9) continue;
                if (!takeMote()) break;
                hitAt.set(e.id, battle.time + MOTE_GAP);
                battle.dealDamage(unit, e, { amount: unit.s.atk * num(bb.atk_scale, 2.2), type: 'true', isSkill: true, tags: ['skill', 'mote'] });
                battle.fx('mote', { x: e.x, y: e.y, id: e.id, src: unit.id, k: moteHitKey() });
              }
              return;
            }
            const keep = S3 && skillActive(unit); // S3: “微尘”不再消失
            const key = `cetsyr:mote:${unit.id}`;
            const cands = battle.alliesInRadius(unit.x, unit.y, orbit + moteHitRadius + 0.01, unit.ownerId).filter((a) => a !== unit && a.kind === 'op' && !a.findBuff(key));
            if (!cands.length) return;
            const motes = unit.mem.motes, cap = motes.length, t = battle.time - num(unit.deployedAt, 0);
            // the orbit turns with her direction: angle 0 = straight ahead, π/2 = her left hand
            const [fr, fc] = unit.fwd, [lr, lc] = rotateOffset(1, 0, unit.dir);
            for (let k = 0; k < cap; k++) {
              if (!keep && motes[k] > battle.time + 1e-9) continue;
              const ang = spd * t + (2 * Math.PI * k) / cap;
              const mx = unit.x + orbit * (fc * cos(ang) + lc * sin(ang)), my = unit.y + orbit * (fr * cos(ang) + lr * sin(ang));
              let hit = null, hd = Infinity;
              for (const a of cands) {
                if (a.findBuff(key)) continue;
                const d = hypot(a.x - mx, a.y - my);
                if (d <= moteHitRadius + 1e-9 && d < hd) { hd = d; hit = a; }
              }
              if (!hit) continue;
              battle.addBuff(hit, { key, duration: num(t0.talent_duration, 6), visible: true, source: unit });
              if (!keep) motes[k] = battle.time + cooldown();
              battle.fx('mote', { x: hit.x, y: hit.y, id: hit.id, src: unit.id, k: moteHitKey() });
            }
          };
          whileDeployed(battle, unit, 0.25, () => { announce(); moteTick(); announce(); });
          // "受到魔王特性效果提升至1.5倍": her trait's 生命回复速度 on that operator (professions.js bardRegen hook)
          battle.on('bardRegen', (c) => {
            if (c.unit === unit && c.target.findBuff(`cetsyr:mote:${unit.id}`)) c.value *= num(t0['attack@trait_mul'], 1.5);
          }, { owner: unit });
        } },
        { install(battle, unit) { // 魔王残响: every ally takes −15 % damage from 萨卡兹 enemies while she is on the field (one 魔王 per side)
          battle.on('hit', (c) => {
            if (c.target.side === 'ally' && c.target.ownerId === unit.ownerId && enemyHasTag(c.source, 'sarkaz') && echoOf(battle, unit) === unit) c.dmg.mul *= 1 - num(t1.damage_resistance, 0.1);
          }, { owner: unit });
        } },
      ],
      install(battle, unit) {
        // S2's bind is her buff's, not the mote's: cetsyr_s_2 ON_OUTPUT_DAMAGE → cetsyr_s_2[unmoveable] on the target, so every
        // damage she deals while it runs binds, a killing or cancelled hit too (as the 削弱者 module's cut, professions.js)
        if (S2) {
          battle.on('hit', ({ source, target, dmg }) => {
            if (source !== unit || !skillActive(unit) || target.side !== 'enemy' || dmg.type === 'element') return;
            battle.applyStatus(target, 'bind', { duration: num(bb.unmoveable_duration, 3), source: unit });
          }, { owner: unit, priority: -100, calc: true });
        }
        const a = num(mb.atk, 0), cnt = num(mb.cnt, 2); // module (elite): ≥ 2 other operators in her normal range ⇒ ATK +8 %
        if (!a) return;
        whileDeployed(battle, unit, AURA, () => {
          const set = new Set(unit.baseRangeKeys || []);
          // the module's mark aura (cetsyr_e_002_tr[mark]: professionMask 639, no ignoreAllyTargetFree) skips a 孤立 operator
          const n = battle.allies(unit.ownerId).filter((o) => o !== unit && o.kind === 'op' && set.has(o.tileR * COLS + o.tileC) && battle.allySelectable(o, unit)).length;
          toggleBuff(battle, unit, 'cetsyr:module', n >= cnt, { atkPct: a });
        });
      },
    };
  },
});
