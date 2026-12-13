// Summons without HP bar (local patch, docs/LOCAL-PATCH.md) — shared by the server and the browser.
//
// 望's 棋子 is a trap (陷阱师): never an attack target, takes no damage (server/sim/content/kits/ops/op-wang.js), so the client
// draws no HP bar over it. (Which summons are placed without the direction step is no hand list: the record's `noDir`,
// from the prefab — ui/facing.js hasFacing.)

// 琳琅诗怀雅's 香槟炸弹 shows no HP bar either — PRTS 香槟炸弹 备注 "即使自身生命值未满，模型下方也不会显示生命值槽" (upstream
// dd23572b, maintainer decision 2026-10-09; its prefab's `_alwaysHideHp`). Its HP never move in this mode: no effect selects
// its entity category (server/sim/content/tokens.js champagne).

// 予愿安洁莉娜's S3 marker “一会儿见！” has no body at all: its client prefab (pkgrps/btl_pfb_tokens_5.ab
// token_10071_aglna2_agairp) holds an EmptyAnimator and no Spine, no shadow, and hides its HP / SP bars (`_alwaysHideHp` /
// `_alwaysHideSp`); what shows is its effect token_aglna2_agairp_01 (render/fxgame.js) — so the client draws no avatar
// diamond, shadow, bar or facing for it (2026-10-11, maintainer report).

// 规程's 淤困之茧 (enemy_9036_acweb, the 假想敌：茧's summon; CN battle/enm_pfb_37.ab) has an EmptyAnimator and no Spine too, but
// keeps the rest of an enemy: its Shadow (an enabled SpriteRenderer, half alpha), its UIMountPoint and no `_alwaysHideHp` —
// so no model and no avatar diamond, its shadow and bars as any enemy's; what shows of it is the web its acweb[bundling]
// creates on the operator it binds (render/fxstatus.js) (2026-11-12, official client).

/** Summons drawn without an HP bar (untargetable, invulnerable traps; 香槟炸弹; the bodiless markers below). */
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
// 刺胄之弹 (enemy_9016_acstmr, 假想敌：胄's shell; EN battle/enm_pfb_28.ab) is a BObjectFollowerEnemy with an EmptyAnimator and
// no Spine and no Shadow node, but its UIMountPoint and no `_alwaysHideHp`: no model, avatar diamond or shadow, its HP bar
// as any enemy's; what shows of it is the trail of the projectile that carries it, enemy_acstmr_move (render/fxgame.js
// eshellRide) — the icon's missile in its diamond flew with it, pointing right whichever way the shell went
// (2026-12-13, official client; maintainer report).

/** Units with no body of their own: only their effect is drawn, no shadow; bars only by the lists above. */
export const BODYLESS_TOKENS = Object.freeze(new Set(['token_10071_aglna2_agairp', 'enemy_9016_acstmr']));
/**
 * Units with an empty body (EmptyAnimator, no Spine) that keep their shadow and bars: no model, no avatar diamond. 规程's
 * 盐坨子炮 (trap_196_cnnon) is here for another reason: its model is a mesh the 3D board draws (render/board3d), so the
 * unit layer adds only its bars.
 */
export const EMPTY_BODY_UNITS = Object.freeze(new Set(['enemy_9036_acweb', 'trap_196_cnnon']));

export const noHpBar = (/** @type {unknown} */ id) => typeof id === 'string' && NO_HP_TOKENS.has(id);
export const noSpBar = (/** @type {unknown} */ id) => typeof id === 'string' && NO_SP_TOKENS.has(id);
export const flashHpBar = (/** @type {unknown} */ id) => typeof id === 'string' && FLASH_HP_TOKENS.has(id);
export const bodyless = (/** @type {unknown} */ id) => typeof id === 'string' && BODYLESS_TOKENS.has(id);
export const emptyBody = (/** @type {unknown} */ id) => typeof id === 'string' && EMPTY_BODY_UNITS.has(id);
