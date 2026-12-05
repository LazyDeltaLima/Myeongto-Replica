// @ts-check
// 盐坨子炮 (`trap_196_cnnon`, 规程 m10 — docs/rules/sim.md 「규정 전장을 19×21 틀로」 대포 「염괴포」): what the battle sim
// (server/sim/content/devices.js buildCannons) and the board's effects (public/js/render/fxgame.js stageCannons) both
// read of a stage's cannon — its lane, the tile its shells fall on, how often it shoots. One source: the renderer's
// cannon of the rest phase shoots on its own clock, with no battle to tell it when.

export const CANNON_KEY = 'trap_196_cnnon';
/** sktok_cnnon: SP 6, 1 SP a second (spType 1), from 0 — a shot every 6 s, × the level's char_skill_cd_mul (cannonStats). */
export const CANNON_EVERY = 6;
/** EnemyCannon00D's and SelectNormalTarget's range 4-1 at the device's level 1 (character_table talents): its own tile
 * and the four ahead. */
export const CANNON_REACH = 4;

/**
 * The level's runes that reach the entity of table key `key` (`stage.runes`): a rune's `char` string becomes the
 * selector's id filter, compared with the entity's table key — so a rune naming the aliases trap_196_cnnon#1|…|#4
 * matches no cannon, its twin naming trap_196_cnnon does (공식 클라에서 확인 2026-11-14).
 * @param {unknown} runes
 * @param {string} key
 * @returns {{ key?: string, bb?: Record<string, unknown>, bbStr?: Record<string, unknown> }[]}
 */
export function runesFor(runes, key) {
  return (Array.isArray(runes) ? runes : []).filter((r) => {
    const ids = typeof r?.bbStr?.char === 'string' ? r.bbStr.char.split('|') : null;
    return !ids || ids.includes(key);
  });
}

/** @param {unknown} v @param {number} d */
const num = (v, d) => (typeof v === 'number' && Number.isFinite(v) ? v : d);

/**
 * A cannon's attack, HP and seconds between shots: its table stats with the level's runes on them (m10's scene:
 * char_attribute_add ATK −300 / MAX_HP +30000, char_skill_cd_mul scale 3 — 900 a shot, 60000 HP, one shot every 18 s).
 * @param {{ atk?: unknown, maxHp?: unknown } | null | undefined} stats the device's table stats
 * @param {unknown} runes the stage's runes
 * @returns {{ atk: number, hp: number, every: number }}
 */
export function cannonStats(stats, runes) {
  let atk = num(stats?.atk, 0), hp = num(stats?.maxHp, 1), every = CANNON_EVERY;
  for (const r of runesFor(runes, CANNON_KEY)) {
    if (r.key === 'char_attribute_add') { atk += num(r.bb?.ATK, 0); hp += num(r.bb?.MAX_HP, 0); }
    else if (r.key === 'char_skill_cd_mul') every = Math.round(every * num(r.bb?.scale, 1));
  }
  return { atk: Math.max(0, atk), hp: Math.max(1, hp), every: Math.max(1, every) };
}

/**
 * The tiles of a cannon's lane on a field: its own tile and the CANNON_REACH ahead along [`dr`, `dc`] that `on` keeps
 * (the battle's rect; every tile without one), nearest first. The last is where every shell falls and where its target
 * mark lies (TileSelector `_filterType` 12 DIST_DES_IN_FRONT_LINE: the farthest tile of the line it faces).
 * @param {number} row @param {number} col @param {number} dr @param {number} dc
 * @param {((r: number, c: number) => boolean) | null} [on]
 * @returns {[number, number][]}
 */
export function cannonLane(row, col, dr, dc, on = null) {
  /** @type {[number, number][]} */
  const out = [];
  for (let k = 0; k <= CANNON_REACH; k++) {
    const r = row + dr * k, c = col + dc * k;
    if (!on || on(r, c)) out.push([r, c]);
  }
  return out;
}
