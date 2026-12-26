// Bars this fork hides on its own (local patch, docs/LOCAL-PATCH.md) — shared by the server and the browser. The bars a
// summon's prefab never shows are no hand list: its record's `hideHp` / `hideSp` (the prefab's Token `_alwaysHideHp` /
// `_alwaysHideSp`, tools/build-data.mjs tokenBars — 香槟炸弹, 一会儿见！'s marker, the three eagles …; render/units.js
// `noHp` / `noSp`, docs/rules/render.md 「규정 새 적 모델」), and which show at full HP is its `showHp` (docs/rules/ui.md
// 「전투 화면 UI」 ①; 望's 棋子 takes no damage, so its bar never shows). Which summons are placed without the direction step and which
// units have no model are no hand lists either (the record's `noDir`, `noModel`).

/**
 * Summons whose HP bar shows only for a moment after their HP moves (hurt or healed), hidden otherwise: 炎佑, by the
 * maintainer's account of the official game 2026-10-23 (render/units.js HP_FLASH: then gone at once, no fade; the time is [ASSUMED]).
 */
export const FLASH_HP_TOKENS = Object.freeze(new Set(['enemy_9012_acloon']));

export const flashHpBar = (/** @type {unknown} */ id) => typeof id === 'string' && FLASH_HP_TOKENS.has(id);
