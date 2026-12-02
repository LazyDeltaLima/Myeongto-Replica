// test/helpers/chessKits.js — the default season's (盟约) chess of one tier with their operator's kit, for the tier kit
// tests that name a kit by its chess: chessId (`…_a`) → KITS[its body]. One kit per operator (kits/index.js): the
// registry is keyed by charId (the character template's, when a chess has one), never by a chess id.
import { KITS } from '../../server/sim/content/kits/index.js';
import { getDefaultSource } from '../../server/sim/simdata.js';

/**
 * The tier-`tier` chess of the default season (DIY slots aside) → the kit their operator plays.
 * @param {number} tier
 * @returns {Readonly<Record<string, Function>>}
 */
export function chessKitsOfTier(tier) {
  const ds = getDefaultSource();
  const out = {};
  for (const id of ds.chessIds().filter((c) => new RegExp(`^chess_char_${tier}_\\d+_a$`).test(c))) {
    const rec = ds.rawChess(id);
    const kit = KITS[rec.tmplId || rec.charId];
    if (kit) out[id] = kit;
  }
  return Object.freeze(out);
}
