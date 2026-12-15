// Summons without HP bar (local patch, docs/LOCAL-PATCH.md) — shared by the server and the browser.
//
// 望's 棋子 is a trap (陷阱师): never an attack target, takes no damage (server/sim/content/kits/ops/op-wang.js), so the client
// draws no HP bar over it. (Which summons are placed without the direction step is no hand list: the record's `noDir`,
// from the prefab — ui/facing.js hasFacing.)

// 琳琅诗怀雅's 香槟炸弹 shows no HP bar either — PRTS 香槟炸弹 备注 "即使自身生命值未满，模型下方也不会显示生命值槽" (upstream
// dd23572b, maintainer decision 2026-10-09; its prefab's `_alwaysHideHp`). Its HP never move in this mode: no effect selects
// its entity category (server/sim/content/tokens.js champagne).

// 予愿安洁莉娜's S3 marker “一会儿见！” (token_10071_aglna2_agairp, pkgrps/btl_pfb_tokens_5.ab) hides its HP / SP bars
// (`_alwaysHideHp` / `_alwaysHideSp`, 2026-10-11, maintainer report). Which units have no model of their own is no hand
// list: the record's `noModel` (its prefab draws no skeleton — tools/local-extract/attack_timing.py no_model for summons,
// enemy_bindings.py `skeletons` [] for enemies; render/units.js), and its shadow the prefab's own (render/fxpoints.js
// modelPlace: places.json `shadow` null — 刺胄之弹, the marker) — docs/rules/render.md 「규정 새 적 모델」.

/** Summons drawn without an HP bar (untargetable, invulnerable traps; 香槟炸弹; 一会儿见！'s marker). */
export const NO_HP_TOKENS = Object.freeze(new Set(['token_10064_wang_stone1', 'token_10031_swire2_gdtrap', 'token_10071_aglna2_agairp']));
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
