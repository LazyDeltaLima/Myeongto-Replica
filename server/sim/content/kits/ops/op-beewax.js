// server/sim/content/kits/ops/op-beewax.js — 蜜蜡 (char_344_beewax) kit, tier 4 (hidden).
// Conventions of the tier-4 kits: ../shared/tier4.js; kit contract and rules: ../README.md.

import { betterEnemyTiles, summonTiles } from '../shared/tier1.js';
import {
  num, tbb, grid, toggleBuff, skillActive, withDefaults,
} from '../shared/tier4.js';
import { appearStrike } from '../../tokens.js';
/** @import { KitFns } from '../shared/tier1.js' */

export default withDefaults({
  // ===== 蜜蜡 (phalanx, hidden) S2 守卫尖碑 — obelisk on a melee tile in range: 200 % arts burst + stun, blocks 3
  char_344_beewax: (bb, chess, def) => {
    const t0 = tbb(def, 0);
    const tb = def.traitBb || {};
    const tokenId = def.raw?.skill?.overrideTokenKey ?? (def.tokens || [])[0] ?? 'token_10011_beewax_oblisk';
    const keepDef = num(tb['soil_e_002[buff].def'], 0), keepRes = num(tb['soil_e_002[buff].magic_resistance'], 0);
    const obeliskKit = { skill: null, talents: [], trait: { noAttack: true } };
    return {
      skills: {
        skchr_beewax_2: {
          kind: 'duration',
          onStart({ battle, unit }) { if (keepDef || keepRes) battle.addBuff(unit, { key: 'beewax:keep', mods: { defPct: keepDef, resFlat: keepRes } }); },
          // the group's `summon` spells a frame after the cast, the S2 mode two frames later — one, with no tile to summon on (skills.js onLead)
          onLead({ battle, unit }) {
            // a free melee tile of her range by the prefab's TileSelector (BETTER_ENEMY_WITH_COLLIDER, ground enemies); the
            // spawn never checks the deploy limit (`_checkTokenMaxDeployCnt` off): an earlier one stays
            const [best] = betterEnemyTiles(battle, unit, summonTiles(battle, unit), 1, { canHitFly: false });
            if (!best) return false;
            const tok = battle.tokenDef(tokenId, unit); // the owner's skill / module variant (DESIGN §16)
            const dur = num(tok?.talents?.[0]?.bb?.duration, num(def.skill?.duration, 20));
            const ob = battle.spawnToken(unit, tokenId, best[0], best[1], { duration: dur, kit: obeliskKit });
            if (!ob) return;
            unit.mem.obelisk = ob;
            // (`src`: her — the render's plan for the 沙之碑's own skill cast, render/fx/kitofficial.js `obelisk`)
            battle.fx('obelisk', { x: ob.x, y: ob.y, id: ob.id, src: unit.id });
            // the 沙之碑's own appear skill (sktok_beewax, its numbers the token skill's): the ground enemies around it as it
            // appears, struck a frame later — the stun, then her ATK at the strike × atk_scale, dealt by the 沙之碑
            // (content/tokens.js appearStrike; docs/rules/sim.md 「스킬 능력이 시전 중이면 SP가 멈춘다」 소환물의 스킬)
            const tbbs = tok?.skill?.bb || {};
            appearStrike(battle, ob, { grid: grid(tok?.skill?.rangeGrid), amount: () => unit.s.atk * num(tbbs.atk_scale, 0), atk: () => unit.s.atk, type: 'arts', stun: num(tbbs.stun, 0), fx: null });
          },
          onEnd({ battle, unit }) { battle.removeBuff(unit, 'beewax:keep'); },
        },
      },
      talents: [{ install(battle, unit) { // 沙原的庇护: +4 % max HP/s while the skill is off
        const set = () => toggleBuff(battle, unit, 'beewax:regen', unit.alive && !skillActive(unit), { hpRegenRatio: num(t0.hp_recovery_per_sec_by_max_hp_ratio, 0.04) });
        for (const ev of ['deploy', 'skillStart', 'skillEnd']) battle.on(ev, (c) => { if (c.unit === unit) set(); }, { owner: unit });
      } }],
    };
  },
});
