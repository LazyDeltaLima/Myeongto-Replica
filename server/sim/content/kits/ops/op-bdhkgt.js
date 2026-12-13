// server/sim/content/kits/ops/op-bdhkgt.js — 截云 Jieyun (char_4078_bdhkgt) kit: 5★ 范围狙击 (狙击), a tier-2 piece the 规程 (act3autochess)
// update of 2026-12-02 adds (docs/rules/diy.md 「규정 12-02 지에윈」); both skills, the talent and ART-Y in both forms.
//
// Built before the update's tables (tools/build-data.mjs PRE_TABLE_PIECES): its forms are the tier-2 piece statuses — normal = E1 Lv60,
// skills at rank 4, no module; elite = E2 Lv55, rank 7, ART-Y stage 1. Which skill the piece fields comes with the tables: both are written.
// Sources: the operator tables; the EN charpack char_4078_bdhkgt, skill prefabs skchr_bdhkgt_1 / _2, projectile projectile_chr_bdhkgt_s2,
// the buff templates bdhkgt_t_1, switch_mode_restart_fsm; TileSelector filter FIXED_DIST_IN_FRONT_LINE_FALLBACK_FARTHEST (official client).
// - T1 初出荒野 (bdhkgt_t_1, CheckBuildCnt ≤ 1): ATK +atk on her first deployment only; `runtime_cost` is a DP cost (none in battle here).
//   The count (BattleCharacterData.SharedData.buildCnt, +1 per build) starts anew each battle: the mode converts the board into new
//   character data before every battle (official client) — so the kit counts this battle's deployments.
// - S1 探前路 (mode S1, bdhkgt_s_1): ATK +atk, ASPD +attack_speed; the mode's attack only changes the projectile's look.
// - S2 掷旧尘 (ProjectileToTileAbility, `_preDelay` 0.367; mode 2 = EmptyActiveAbility + NeverTrigger: no attack while it runs): the disc
//   goes to the tile `_fixedDistance` 3 straight ahead of her (TileSelector FIXED_DIST_IN_FRONT_LINE_FALLBACK_FARTHEST over her range:
//   the tiles of her front line and her own, the farthest within 3 — fewer near the field's edge) at speed 11 and stays there
//   projectile_delay_time s (AdvancedMovement `_delayAfterReached` −1 → the blackboard) — the whole stay: its SimpleProjectile
//   `_lifeTime` 10 does not cut it, as on arrival AdvancedMovement.DoCheckReached calls Projectile.EnsureLifeTime(delay), which sets
//   the life left to the stay (official client). MultiHitBehaviour over its CircleRange
//   (projectile_range, collider overlap, ground and air) from the throw — on its way too (HitBehaviour.Init sizes the circle when the
//   disc is made; no `_hitAfterReached` / `_onlyCheckHitWhenReachTarget`): every enemy in it takes atk_scale × her ATK physical, each
//   again only after `_keepAlreadyHitTime` 1 s, and bdhkgt_s_2 (move speed × (1 + move_speed), slow_down_duration s, refreshed). The
//   skill waits for the disc (`_waitForProjectileInvalid`, `_fireAttackFinishWhenProjectileInvalid`, `_earlySkillFinishAtAttackFinished`):
//   it ends as the disc does, and its cast end, for any reason (her leaving the field too), interrupts the disc
//   (ProjectileToTileAbility.OnCastEnd with `_waitForProjectileInvalid`).
// - ART-Y (elite, trait bb def_penetrate_fixed): her damage ignores that much DEF.

import { stopSteps, lifeTurns } from '../../../projectiles.js';
import { frontOf } from '../../../dir.js';
import { COLS, TICK } from '../../../constants.js';
import { num, talentBb, traitBb, skillRec, up, statBuff, throwShot, shotPath, stopThrown, thrownShot } from '../shared/tier1.js';
/** @import { KitFns, KitChess } from '../shared/tier1.js' */
/** @import { Battle } from '../../../Battle.js' */
/** @import { Unit } from '../../../units.js' */

const S1 = 'skchr_bdhkgt_1';
const S2 = 'skchr_bdhkgt_2';
const T1 = 'bdhkgt_t_1';
const SLOW = 'bdhkgt_s_2';
/** The disc's projectile: each hit is its `_effectsWhenHit` moment (render/fx/kitofficial.js `hit`). */
const DISC = 'projectile_chr_bdhkgt_s2';   // (its record in the chess's shot.throws — tools/build-data.mjs opShot — holds its AdvancedMovement `_speed` and the muzzle it leaves)
/** skchr_bdhkgt_2 TileSelector `_fixedDistance`. */
export const DISC_TILES = 3;
/** projectile_chr_bdhkgt_s2 `_keepAlreadyHitTime` 1 s: the same enemy again this many turns later. */
const REHIT_TURNS = lifeTurns(1);
/** @param {KitChess} chess @param {string} id */
const bbOf = (chess, id) => skillRec(chess, id)?.bb ?? {};

/**
 * The disc's tile (TileSelector FIXED_DIST_IN_FRONT_LINE_FALLBACK_FARTHEST over her range): of her own tile and the tiles straight ahead
 * of her in her range, the farthest within DISC_TILES.
 * @param {Battle} battle @param {Unit} unit @returns {[number, number]}
 */
export function discTile(battle, unit) {
  const keys = unit.rangeKeySet ?? new Set(unit.rangeKeys);
  for (let k = DISC_TILES; k > 0; k--) {
    const [r, c] = frontOf(unit.tileR, unit.tileC, unit.dir, k);
    if (battle.grid.inRect(r, c) && keys.has(r * COLS + c)) return [r, c];
  }
  return [unit.tileR, unit.tileC];
}

/** @type {KitFns} */
export default {
  char_4078_bdhkgt: (_bb, chess, def) => {
    const t0 = talentBb(chess, 0), tb = traitBb(chess), b1 = bbOf(chess, S1), b2 = bbOf(chess, S2);
    const discShot = thrownShot(def, 'char_4078_bdhkgt', DISC);
    const preDelay = num(skillRec(chess, S2)?.cast?.pre);   // (its ability's `_preDelay`)
    return {
      skills: {
        [S1]: { kind: 'duration', mods: { atkPct: num(b1.atk), aspd: num(b1.attack_speed) } },
        [S2]: {
          kind: 'duration', attack: { noAttack: true },
          onStart({ battle, unit, skill }) {
            const seq = skill.activations;
            const live = () => up(unit) && skill.active && skill.activations === seq;
            const [y, x] = discTile(battle, unit);
            const stay = num(b2.projectile_delay_time), radius = num(b2.projectile_range), scale = num(b2.atk_scale);
            const slowMul = Math.max(0, 1 + num(b2.move_speed)), slowFor = num(b2.slow_down_duration);
            // the skill lasts until the disc is gone (it ends it below); a tick's rounding of each wait to spare
            const wait = stopSteps(preDelay) * TICK;
            skill.timeLeft = wait + shotPath(unit, discShot, { x, y }).flight + stay + 1;
            battle.after(wait, () => {
              if (!live()) return;
              const key = `disc${seq}`;
              let f = 0, end = Infinity;
              // the view flies skills[1].throw (the disc's trail) to the tile over `flight` and plays its reach effect as it lands (fxgame.js zoneFx)
              const shot = throwShot(battle, unit, discShot, { x, y }, { dur: stay, key, zone: { radius, skill: 'bdhkgt' }, onReach() { end = f + stopSteps(stay); } });
              unit.mem.disc = { shot, key };
              // the disc's circle hits from the throw (HitBehaviour.Init sizes it from projectile_range; no _hitAfterReached), moving with it
              /** @type {Map<Unit, number>} the turn each enemy may be hit again from */
              const next = new Map();
              battle.every(TICK, (/** @type {Battle} */ b, /** @type {{ cancel(): void }} */ sc) => {
                if (!live()) { sc.cancel(); return; }
                if (++f >= end) { sc.cancel(); skill.end('disc'); return; }
                for (const e of b.foesInColliderRadius(shot.x, shot.y, radius)) {
                  if (f < (next.get(e) ?? 0)) continue;
                  next.set(e, f + REHIT_TURNS);
                  b.addBuff(e, { key: SLOW, source: unit, duration: slowFor, refresh: 'replace', mods: { moveMul: slowMul }, status: 'slow', visible: true, tags: ['skill'] });
                  // the disc's `_effectsWhenHit`, whatever the damage comes to: on a cancelled hit too ('voidHit')
                  if (e.alive) b.dealDamage(unit, e, { amount: unit.s.atk * scale, type: 'phys', isAttack: true, isSkill: true, tags: ['skill', 'bdhkgt:disc'], moment: DISC, momentOnVoid: true });
                }
              });
            }, { owner: unit });
          },
          onEnd({ battle, unit }) {
            const s = unit.mem.disc;
            unit.mem.disc = null;
            if (s) stopThrown(battle, unit, s.shot, s.key);
          },
        },
      },
      talents: [{ install(battle, unit) {
        const atk = num(t0.atk);
        if (!(atk > 0)) return;
        let builds = 0;   // CheckBuildCnt: this deployment's count
        battle.on('deploy', (c) => {
          if (c.unit !== unit) return;
          builds++;
          battle.removeBuff(unit, T1);
          if (builds <= 1) battle.addBuff(unit, { key: T1, mods: { atkPct: atk }, visible: true, tags: ['talent'] });
        }, { owner: unit });
      } }],
      install(battle, unit) {
        statBuff(battle, unit, 'trait:bdhkgt:pierce', { defIgnoreFlat: num(tb.def_penetrate_fixed) });
      },
    };
  },
};
