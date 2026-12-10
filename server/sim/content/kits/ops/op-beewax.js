// server/sim/content/kits/ops/op-beewax.js — 蜜蜡 (char_344_beewax) kit, tier 4 (hidden).
// Conventions of the tier-4 kits: ../shared/tier4.js; kit contract and rules: ../README.md.

import { betterEnemyTiles, summonTiles } from '../shared/tier1.js';
import {
  num, tbb, grid, targetsInGrid, toggleBuff, skillActive, withDefaults,
} from '../shared/tier4.js';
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
          onStart({ battle, unit }) {
            if (keepDef || keepRes) battle.addBuff(unit, { key: 'beewax:keep', mods: { defPct: keepDef, resFlat: keepRes } });
            // a free melee tile of her range by the prefab's TileSelector (BETTER_ENEMY_WITH_COLLIDER, ground enemies); the
            // spawn never checks the deploy limit (`_checkTokenMaxDeployCnt` off): an earlier one stays
            const [best] = betterEnemyTiles(battle, unit, summonTiles(battle, unit), 1, { canHitFly: false });
            if (!best) return;
            const tok = battle.tokenDef(tokenId, unit); // the owner's skill / module variant (DESIGN §16)
            const dur = num(tok?.talents?.[0]?.bb?.duration, num(def.skill?.duration, 20));
            const ob = battle.spawnToken(unit, tokenId, best[0], best[1], { duration: dur, kit: obeliskKit });
            if (!ob) return;
            unit.mem.obelisk = ob;
            // (`src`: her — the render's plan for the 沙之碑's own skill cast, render/fx/kitofficial.js `obelisk`)
            battle.fx('obelisk', { x: ob.x, y: ob.y, id: ob.id, src: unit.id });
            const tokGrid = grid(tok?.skill?.rangeGrid) || [[-1, -1], [-1, 0], [-1, 1], [0, -1], [0, 0], [0, 1], [1, -1], [1, 0], [1, 1]];
            for (const e of targetsInGrid(battle, ob, tokGrid)) {
              battle.dealDamage(unit, e, { amount: unit.s.atk * num(bb.atk_scale, 2), type: 'arts', isSkill: true, tags: ['skill', 'burst'] });
              if (e.alive) battle.applyStatus(e, 'stun', { duration: num(bb.stun, 1), source: unit });
            }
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
