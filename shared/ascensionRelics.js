// shared/ascensionRelics.js — the relics of a 飞升 match (feat, maintainer decision 2026-12-12): taking an enemy card
// (shared/ascensionCards.js) opens a pick of three relics of the card's grade, kept for the rest of the match.
// The table is still empty: while it holds no relic of a grade, the card is the whole pick
// (server/match/match/ascension.js offerRelicChoice).
// Pure ESM: shared by the server and the browser.

/** @typedef {{ id: string, grade: import('./ascensionCards.js').AscensionGrade, name: string }} AscensionRelic */

/** @type {readonly AscensionRelic[]} */
export const ASCENSION_RELICS = Object.freeze([]);
