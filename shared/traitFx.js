// shared/traitFx.js — the effect a 特质 plays over its operator when it takes effect (docs/rules/fx.md 「특질 발동 이펙트」).
//
// Two official sources. (1) A gain of bond layers: the season's `garrisonHintEffect` (battle_misc_table
// miscConfig.AUTOCHESS effectConfig): 盟约 common_067_trail_01, a light that flies from the
// operator's tile to the bond bar; 规程 map_v079_buff01, the chain link at the head. The client makes it once per
// trigger, however many bonds rose. (2) 规程's garrison table gives every other 特质 an `eventEffect`: map_v079_buff02
// (support), _03 (battle: crossed swords) or _04 (gold); 盟约's table has no such field and those play nothing.
//
// tools/build-data.mjs writes (1) into the bond 特质's `eventEffect` (garrisons.json; null in the official table) and into every
// bond's `gainEffect` (bonds.json), which a battle's gains (content/support/index.js gainLayers) and the prep gains that come from no
// 特质 (ctx.addLayers `over`, server/match/effectsMeta.js) read.

/**
 * The effect a 特质 plays when it takes effect, or null: its record's `eventEffect`.
 * @param {{ eventEffect?: string|null }|null|undefined} g a garrisons.json record
 */
export function traitEventFx(g) {
  return typeof g?.eventEffect === 'string' && g.eventEffect ? g.eventEffect : null;
}
