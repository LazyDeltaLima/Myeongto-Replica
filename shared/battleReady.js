// shared/battleReady.js — what the 协议启动！ VS screen (the season's official autochess_battle_ready_state,
// public/js/ui/battleReady.js) draws on the enemy side besides the leader: one enemy for each 特训敌人 type of the match
// (m.public factions). The official client fills those slots by a rule only its CN client holds (not read), so the
// enemy of each type is a hand table (maintainer decision 2026-11-28; 은신·굴절, whose type pool has several 9000-series
// enemies, picked by the maintainer). Every enemy is in its type's pool of the season's factions.json and has a battle
// Spine in data/assets.json: test/ui/battle-ready.test.js sweeps every non-SPECIAL type key (docs/rules/ui.md
// 「협의 가동 VS 화면」).
//
// A season without a table keeps the older 协议启动！ card screen (public/js/ui/protocolBoot.js): the VS screen is the
// 规程 one (maintainer decision 2026-11-28).

/** Season id → 特训敌人 type key → its enemy on the VS screen. */
export const VS_TYPE_ENEMIES = Object.freeze({
  act3autochess: Object.freeze({
    CRITIC: 'enemy_9040_accrit', // 특훈 적 - 치명 · 가상적: 군생
    REFLECTION: 'enemy_9011_acrefr', // 특훈 적 - 굴절 · 가상적: 경막 (not 9031_acrefd / 9039_acrefm of the same pool)
    TIMES: 'enemy_9010_acpupp', // 특훈 적 - 빈도 · 가상적: 재생
    DOT: 'enemy_9006_actoxi', // 특훈 적 - 지속 · 가상적: 침식
    REBORN: 'enemy_9030_acpara', // 특훈 적 - 소생 · 살카즈 후예 기생자
    INVISIBLE: 'enemy_9008_acbunn', // 특훈 적 - 은신 · 가상적: 골극 (not 9034_acblk of the same pool)
    FLY: 'enemy_9009_acfort', // 특훈 적 - 비행 · 가상적: 흑운
    ELEMENT: 'enemy_9007_acelem', // 특훈 적 - 원소 · 가상적: 정체
  }),
});

/**
 * The season's type → enemy table, or null: the season keeps the older 协议启动！ screen.
 * @param {unknown} season @returns {Readonly<Record<string, string>> | null}
 */
export function vsTypeEnemies(season) {
  return typeof season === 'string' && Object.hasOwn(VS_TYPE_ENEMIES, season)
    ? /** @type {Readonly<Record<string, string>>} */ (VS_TYPE_ENEMIES[/** @type {keyof typeof VS_TYPE_ENEMIES} */ (season)]) : null;
}

/** The type the official screen never lists (always in a match's factions): 特训敌人·特异. */
export const VS_SKIP_TYPE = 'SPECIAL';
