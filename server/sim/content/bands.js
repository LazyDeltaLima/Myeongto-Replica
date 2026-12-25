// server/sim/content/bands.js — the 40 strategies (bands, 策略/分队), battle side + prep side (DESIGN §7, research 01 §11).
//
// Entry point imported by content/index.js:
//   reserve(battle)          the 整备区 operators a 规程 mark may call (消解空间) — bands/battle.js
//   install(battle)          IN_BATTLE band buffs of every player of the battle, 规程's marks — bands/battle.js
//   registerMeta(registry)   prep-side band effects (band:<bandId>) + the 鸭爵 global — bands/meta.js
// Starting LP (totalHp), the draft and 坎诺特's kept leftover funds are the match's own rules (Match / PlayerState).

import * as battlePart from './bands/battle.js';
import * as metaPart from './bands/meta.js';
/** @import { Battle } from '../Battle.js' */
/** @import { MetaRegistry } from '../../match/effectsMeta.js' */

/** @param {Battle} battle */
export function reserve(battle) {
  battlePart.reserve(battle);
}

/** @param {Battle} battle */
export function install(battle) {
  battlePart.install(battle);
}

/** @param {MetaRegistry} registry @param {Record<string, any> | null} [data] */
export function registerMeta(registry, data) {
  metaPart.registerMeta(registry, data);
}
