// Bars this fork hides on its own (local patch, docs/LOCAL-PATCH.md) — shared by the server and the browser. The bars a
// summon's prefab never shows are no hand list: its record's `hideHp` / `hideSp` (the prefab's Token `_alwaysHideHp` /
// `_alwaysHideSp`, tools/build-data.mjs tokenBars — 香槟炸弹, 一会儿见！'s marker, the three eagles …; render/units.js
// `noHp` / `noSp`, docs/rules/render.md 「규정 새 적 모델」). Which summons are placed without the direction step and which
// units have no model are no hand lists either (the record's `noDir`, `noModel`).
//
// 望's 棋子 is a trap (陷阱师): never an attack target, takes no damage (server/sim/content/kits/ops/op-wang.js), so its HP
// bar would never move; we draw none. [ASSUMED] its prefab does not hide it (`_alwaysHideHp` 0, official client): how the
// official HUD shows a summon's HP bar by default (Token `_alwaysShowHp`) is not read.

/** Summons drawn without an HP bar by our own rule (望's 棋子, above). */
export const NO_HP_TOKENS = Object.freeze(new Set(['token_10064_wang_stone1']));
/**
 * Summons drawn with an HP bar but no SP row: 炎佑 (enemy_9012_acloon, an ally built from an enemy record — its 祛恶之焰 runs
 * on the enemy skill's cooldown; the official shows it with its HP bar only, by the maintainer's account 2026-10-23).
 */
export const NO_SP_TOKENS = Object.freeze(new Set(['enemy_9012_acloon']));
/**
 * Summons whose HP bar shows only for a moment after their HP moves (hurt or healed), hidden otherwise: 炎佑, by the
 * maintainer's account of the official game 2026-10-23 (render/units.js HP_FLASH: then gone at once, no fade; the time is [ASSUMED]).
 */
export const FLASH_HP_TOKENS = Object.freeze(new Set(['enemy_9012_acloon']));

export const noHpBar = (/** @type {unknown} */ id) => typeof id === 'string' && NO_HP_TOKENS.has(id);
export const noSpBar = (/** @type {unknown} */ id) => typeof id === 'string' && NO_SP_TOKENS.has(id);
export const flashHpBar = (/** @type {unknown} */ id) => typeof id === 'string' && FLASH_HP_TOKENS.has(id);
