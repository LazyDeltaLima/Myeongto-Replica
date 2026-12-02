// server/sim/content/kits/shared/chessPick.js — the default skill of an operator whose kit serves a chess and a 自选 pick
// (ops/op-reed2.js, op-angel2.js, op-titi.js: 盟约 chess that 规程 offers as picks, maintainer decision 2026-11-14).
//
// A kit writes every skill under `skills[skillId]`, and some of its hooks ask whether the default skill is the selected
// one (tier6.js / tier2.js onDefaultSkill: the record's skills[] flag). A chess record flags its default; a 自选 piece's
// record flags none (a backups.json form has none): withDefaultSkill hands the builder the record with the chess's
// default flagged when it flags none. Every number still comes from the record.

/** @import { KitChess } from './tier1.js' */

/** The record with `skillId` flagged as the default skill, when it flags none. @param {KitChess} rec @param {string} skillId */
function flagDefault(rec, skillId) {
  if (!rec || !Array.isArray(rec.skills) || rec.skills.some((s) => s && s.isDefault)) return rec;
  return { ...rec, skills: rec.skills.map((s) => (s ? { ...s, isDefault: s.skillId === skillId } : s)) };
}

/**
 * The 自选 kit builder of a chess kit builder `build` whose chess's default skill is `defaultSkillId`.
 * @typedef {(bb: any, rec: any, def: any) => any} KitBuilder a chess kit builder (bb, record, def) => Kit
 * @param {KitBuilder} build
 * @param {string} defaultSkillId
 * @returns {KitBuilder}
 */
export function chessKitAsPick(build, defaultSkillId) {
  return (bb, rec, def) => build(bb, flagDefault(rec, defaultSkillId), def);
}

/**
 * A kit registry whose builders flag `defaultSkillId` as the default skill of a record that flags none (chessKitAsPick).
 * @param {string} defaultSkillId
 * @param {Record<string, KitBuilder>} kits
 * @returns {Record<string, KitBuilder>}
 */
export function withDefaultSkill(defaultSkillId, kits) {
  return Object.fromEntries(Object.entries(kits).map(([key, build]) => [key, chessKitAsPick(build, defaultSkillId)]));
}
