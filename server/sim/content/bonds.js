// server/sim/content/bonds.js — the bonds (盟约), battle side + prep side (DESIGN §7, research 02).
//
// Entry point imported by content/index.js. bonds/dispatch.js picks each bond's code by the buff templates of its record
// (the nation bonds in bonds/nation/, the add-on bonds in bonds/addon/, another season's add-on template in
// bonds/general/, the prep templates no one bond owns in bonds/templates.js), plus support/meta.js (shared prep→battle
// `contentInfo`).
// Membership (own bonds, 变形同构体 grants, 调和 enjoying active core bonds) lives in support/index.js.

import * as dispatch from './bonds/dispatch.js';
import * as supportMeta from './support/meta.js';
/** @import { Battle } from '../Battle.js' */
/** @import { MetaRegistry } from '../../match/effectsMeta.js' */

/** @param {Battle} battle */
export function reserve(battle) {
  dispatch.reserve(battle);
}

/** @param {Battle} battle */
export function install(battle) {
  dispatch.install(battle);
}

/** @param {MetaRegistry} registry @param {Record<string, any> | null} [data] */
export function registerMeta(registry, data) {
  let first = null;
  try { supportMeta.registerSupportMeta(registry); } catch (e) { first = e; }
  try { dispatch.registerMeta(registry, data ?? undefined); } catch (e) { first = first ?? e; }
  if (first) throw first;
}
