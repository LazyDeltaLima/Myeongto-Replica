// tools/diy-bonds.mjs — the core bonds a 自选 pick gets from its faction tags (tools/build-data.mjs buildBackups; tests).
// No table field holds a pick's bonds: the official server derives them from the character_table's `mainPower` and
// `subPower` against the core bonds' `powerIdList`, else `constData.fallbackBondId` (协防干员; PRTS 「卫戍协议」
// "甄选加入的干员会根据其实际阵营所属分配核心盟约，若没有可匹配的则改为分配协防干员盟约"). Which tags it reads differs by
// season (docs/rules/diy.md 「선발의 핵심 맹약」):
// - 盟约 (the default): every tag — the nationId, groupId and teamId of `mainPower` and of every `subPower`.
// - 规程 (the season switch pickBondPerPower): one tag per power, its most specific one (teamId, else groupId, else
//   nationId). A group no core bond lists (塔拉, 企鹅物流, 莱茵生命) hides its nation: 焰影苇草 / 死芒 (维多利亚 · 塔拉)
//   and 新约能天使 (龙门 · 企鹅物流, 拉特兰) get 协防干员 there.

/**
 * @typedef {{ nationId?: string | null, groupId?: string | null, teamId?: string | null }} Power
 * @typedef {{ mainPower?: Power | null, subPower?: Power[] | null, nationId?: string | null, groupId?: string | null, teamId?: string | null }} PowerChar
 * @typedef {{ bondId: string, powerIdList: string[] }} CoreBond
 */

/** The character's powers: `mainPower` (the old flat fields when it has none), then every `subPower`. @param {PowerChar} char */
function powerList(char) {
  const main = char.mainPower ?? { nationId: char.nationId, groupId: char.groupId, teamId: char.teamId };
  return [main, ...(char.subPower || [])].filter((p) => p != null);
}

/**
 * Every group tag of a character (`powers` of data/backups.json): nationId, groupId and teamId of `mainPower` and of every
 * `subPower`, in that order, without repeats. Operator talents name factions by these tags, never by bonds (the
 * client's `BattleCharacterData.CheckGroupTag`; server/sim/content/kits/shared/powers.js).
 * @param {PowerChar} char @returns {string[]}
 */
export function powersOf(char) {
  /** @type {string[]} */
  const out = [];
  for (const p of powerList(char)) for (const t of [p.nationId, p.groupId, p.teamId]) if (t && !out.includes(t)) out.push(t);
  return out;
}

/**
 * The tags a pick's core bonds are matched by: every tag (盟约), or with `perPower` (规程) each power's most specific tag.
 * @param {PowerChar} char @param {{ perPower: boolean }} opts @returns {string[]}
 */
export function bondTagsOf(char, { perPower }) {
  if (!perPower) return powersOf(char);
  /** @type {string[]} */
  const out = [];
  for (const p of powerList(char)) {
    const t = p.teamId || p.groupId || p.nationId;
    if (t && !out.includes(t)) out.push(t);
  }
  return out;
}

/**
 * A pick's core bonds: the `core` bonds (in their order) whose `powerIdList` meets its bond tags, else `[fallback]`.
 * @param {PowerChar} char @param {CoreBond[]} core @param {string} fallback @param {{ perPower: boolean }} opts
 * @returns {string[]}
 */
export function pickCoreBonds(char, core, fallback, opts) {
  const tags = bondTagsOf(char, opts);
  const hit = core.filter((b) => b.powerIdList.some((x) => tags.includes(x))).map((b) => b.bondId);
  return hit.length ? hit : [fallback];
}
