// server/match/finalAssault.js — 最终攻势 (R14 / solo FUNNY R9) and 隐秘核心 (R15) helpers (DESIGN §6.1, research
// 00-INDEX §5, 06 §10).
//
//   * Merged LP: teamLp = Σ LP of the alive players at the start of the Final Assault (no cap); the Hidden Core
//     continues with what is left.
//   * Pairing: alive players by seat → (1,2), (3,4); an odd player is alone on its own field with the `_s` template
//     (solo modes always use `_s`). Field ids 'b1', 'b2'. In a pair the first player is the LEFT side, the second the
//     RIGHT side (the sim mirrors the right side: board col c → field col 20 − c with the piece direction RIGHT ↔
//     LEFT, UP / DOWN unchanged (DESIGN §3, research 09 §1.2 ConvertChessPositionInfoToBossMap); board rows 9–12 →
//     boss rows 2–5, sim/constants BOSS_ROW_OFFSET). `bossFieldPlacement` gives that mapping for UIs / tools.
//   * Shared boss HP pool (DESIGN §20.10, §25.13.4, gamedata.js bossPoolShareOf): one pool shared by every boss field
//     (official tip "所有人将一起对敌方领袖造成伤害"; notice 5114's "敌方领袖的总生命值不变" is about the mirrored copies of
//     a pair field sharing it) = bloodPoint[difficulty] × the players alive when the fight starts (bots and AI 托管 seats
//     count, eliminated and departed seats do not; solo × 1) — the owner's decision of 2026-10-06, adopting PR #209 by
//     @qingjingshenghuo, which replaces the fixed pool of 「保持固定血量」 (config bossHpScale perPlayer false / solo 0.25
//     restores it); × the tuning bossHpMul when data/tuning.json still has one (docs/BALANCE.md); bosses are never scaled
//     by enemyScale and their parts / escorts keep their own HP; in a 临界 match × what the players' relics leave of it
//     and their enemy cards add (leaderHpMul).
//   * Overtime: the level's 120 s maxPlayTime counts REAL seconds and the battle goes on past it; from the moment it
//     runs out (240 game s on the 2× field clock) the team loses bossOvertimeDrainPerSec (1) LP per real second
//     (gamedata.js bossOvertimeStartReal / bossOvertimeDue — maintainer decision 2026-10-09 from official footage, no grace; the
//     data's bossTurnHpReduceTime 150 only without a level time); m.public.deadline = the 120 s countdown,
//     m.public.overtimeAt = the drain start (the same moment). Minion / boss leaks cost their `lpr`; team LP 0 ⇒ defeat (all fields force-ended; PRTS 卫戍协议：盟约 下半
//     "…使目标生命值扣除至0，则无视倒计时直接失败"); pool 0 ⇒ victory. The first of the two the server registers decides
//     (Match._finalEnding): a report that arrives after the team LP ran out credits nothing (user playtest #6 item 5).
//   * Pool HP is a float that never keeps float dust: the hit that would leave less than BOSS_POOL_MIN_HP (1) takes the
//     rest, so the pool is 0 or ≥ 1 and a leader shown at 0 HP is down (sim/constants.js; the browser's LocalBossPool
//     follows the same rule, server/sim/spec.js). Before, the per-player crediting of a report could leave 3.6e-12 that
//     the browser could never deal (user playtest #6 item 5).
//   * No IN_BATTLE layer gains (flags.layerGainsEnabled = false).
//   * BOSS_HIT tickers (BOSS_HIT_STEPS 20 / 50 / 80 %): a player's damage to the round's pool (SharedBossPool.byPlayer)
//     over its size, each threshold once per boss round — the Hidden Core never counts the Final Assault's damage
//     (player report after 0.1.0: "隐藏boss还没打就出了造成50%伤害播报").
//   * Hidden Core eligibility (after an R14 win): difficulty in hiddenCore.difficulties, the mode has a hidden round,
//     Σ activated layers of the alive players measured at the end of the boss round's prep > threshold (solo 350 /
//     co-op 1200) and team LP > minTeamLpExclusive (1).

import { BOSS_ROW_OFFSET, STAGE_COLS, BOSS_POOL_MIN_HP } from '../sim/constants.js';
import { MAX_SEATS } from '../../shared/constants.js';
import { mirrorDir, normDir } from '../sim/dir.js';
import { bossBloodPoint } from './gamedata.js';
import { leaderHpOf } from '../../shared/ascensionCards.js';
import { ascensionRelic } from '../../shared/ascensionRelics.js';
import { ENEMY_HP_RELICS } from '../sim/content/relics.js';
/** @import { AscensionRelic } from '../../shared/ascensionRelics.js' */
/** @import { GameData } from './gamedata.js' */

/**
 * BOSS_HIT ticker thresholds (activity_table autoChessData.broadcastList comment_boss_hit_1..3, paramList 0.2 / 0.5 /
 * 0.8: "{0}博士对敌方领袖造成的伤害超过20%!"): a player's damage to the current leader's pool over that pool
 * (SharedBossPool.byPlayer — one pool per boss round, so the Final Assault and the Hidden Core count apart).
 */
export const BOSS_HIT_STEPS = [0.2, 0.5, 0.8];

/**
 * The BOSS_HIT thresholds of a boss round with `alive` players: the official ones up to four (the 4-player mode, solo);
 * with more — the 8-player mode — scaled by 4 / alive, so a player who does a four-player team's share hears the same
 * line (8 alive: 10 / 25 / 40 %; maintainer decision 2026-10-19 — at 20 / 50 / 80 % an 8-player team's average 12.5 %
 * share almost never reached one).
 * @param {number} alive the players alive at the boss round's start
 * @returns {number[]}
 */
export function bossHitSteps(alive) {
  const f = Math.min(1, MAX_SEATS / Math.max(1, alive | 0));
  return BOSS_HIT_STEPS.map((s) => s * f);
}

/**
 * Where a board piece (board row / col / dir) stands on a boss field for side 'L' | 'R' — the same mapping as the
 * sim (Battle.mapTile / mapDir): rows 9–12 → 2–5; the right side mirrored col c → 20 − c, RIGHT ↔ LEFT.
 * @returns {{ row: number, col: number, dir: 'UP'|'RIGHT'|'DOWN'|'LEFT' }}
 * @param {string} side
 * @param {number} row
 * @param {number} col
 * @param {string} [dir]
 */
export function bossFieldPlacement(side, row, col, dir = 'RIGHT') {
  const d = normDir(dir);
  const r = row >= 7 ? row + BOSS_ROW_OFFSET : row;
  return side === 'R' ? { row: r, col: STAGE_COLS - 1 - col, dir: mirrorDir(d) } : { row: r, col, dir: d };
}

/**
 * The pairs of a boss wave (最终攻势 / 隐秘核心): the alive players shuffled with `rng`, two by two, an odd one alone —
 * drawn anew for every boss wave (upstream #845: the official video BV1VCXyBjEN1 p1 40–45 min pairs seats 1-4 · 2-3 at
 * wave 14 and 1-2 · 3-4 at wave 15). [ASSUMED] the draw is uniform. Each pair in seat order (the lower seat on the left
 * half), the pairs by their first seat: [[a, d], [b, c]] / [[a, c], [b]] / [[a]].
 * @template {{ seat: number }} T
 * @param {T[]} alive
 * @param {{ shuffle: (a: any[]) => any[] }} rng the match's 'pairs' stream (no other stream is touched)
 * @returns {T[][]}
 */
export function pairPlayers(alive, rng) {
  const order = rng.shuffle(alive.slice().sort((a, b) => a.seat - b.seat));
  const groups = [];
  for (let i = 0; i < order.length; i += 2) groups.push(order.slice(i, i + 2).sort((a, b) => a.seat - b.seat));
  return groups.sort((a, b) => a[0].seat - b[0].seat);
}

/**
 * Size of the shared leader HP pool (DESIGN §20.10, §25.13.4): ONE pool for every boss field of the match (official tip
 * "最终攻势中，所有人将一起对敌方领袖造成伤害"; the mirrored copies of a pair field share it — notice 5114 "两侧的敌方领袖共享生命值
 * （敌方领袖的总生命值不变）", which is about those copies). Size = bloodPoint[difficulty] × GameData.bossPoolShare: the table
 * value per player alive when the fight starts (maintainer decision 2026-10-06, PR #209; it replaces the fixed pool of
 * 「保持固定血量」, which config bossHpScale restores — gamedata.js bossPoolShareOf); `aliveCount` omitted ⇒ a full team.
 * Leaders are never scaled by enemyScale ("领袖单位于服务器的生命值加成不受上述加成影响").
 * @param {Pick<GameData, 'boss' | 'modeId' | 'difficulty' | 'bossHpMul' | 'bossPoolShare'>} gd
 * @param {string | null} bossId
 * @param {number} [aliveCount] alive players at the Final Assault / Hidden Core start (co-op)
 * @param {number} [relicMul] what the players' 临界 relics and cards make of it (leaderHpMul)
 */
export function bossPoolHp(gd, bossId, aliveCount, relicMul = 1) {
  const base = bossBloodPoint(gd.boss(bossId), gd.modeId, gd.difficulty) ?? 500000;
  return Math.max(1, Math.round(base * gd.bossPoolShare(aliveCount) * gd.bossHpMul(bossId) * relicMul));
}

/** @typedef {{ solo: boolean, pick: import('../../shared/ascensionCards.js').LeaderPick }} LeaderRound `pick`: the leader round's */

/**
 * What the enemy cards of the players still in make of the leader pool: the geometric mean of their leaderHpOf, for the
 * pool is all of theirs (maintainer decision 2026-12-26). The pool (leaderHpMul) and the prep's screens (m.public
 * `leaderHp`) both read it.
 * @param {readonly { enemyCards: readonly { id: string }[] }[]} alive @param {LeaderRound} round
 */
export const leaderCardsMul = (alive, round) => alive.reduce((m, ps) => m * leaderHpOf(ps.enemyCards, round), 1) ** (1 / Math.max(1, alive.length));

/**
 * What the players' enemy cards (leaderCardsMul) and their 临界 relics make of the leader pool, the relics as a geometric
 * mean too (maintainer decision 2026-12-23).
 * @param {readonly { relics: readonly { id: string }[], enemyCards: readonly { id: string }[] }[]} alive @param {LeaderRound} round
 */
export function leaderHpMul(alive, round) {
  const relics = alive.flatMap((ps) => ps.relics).filter(({ id }) => ENEMY_HP_RELICS.includes(id))
    .reduce((m, { id }) => m * (1 - /** @type {AscensionRelic} */ (ascensionRelic(id)).values.hp), 1);
  return leaderCardsMul(alive, round) * relics ** (1 / Math.max(1, alive.length));
}

/**
 * The one HP pool every boss field damages. `damage(playerId, amount)` is called by the sim (server-run fields) and by
 * Match._creditBoss (client reports, per player); the hit that would leave less than BOSS_POOL_MIN_HP takes the rest.
 */
export class SharedBossPool {
  /** @param {number} hp @param {{ onHit?: ((playerId: string | null, dmg: number) => void) | null }} [opts] */
  constructor(hp, { onHit = null } = {}) {
    this.maxHp = Math.max(1, hp);
    this.hp = this.maxHp;
    /** playerId → damage dealt to this pool (this boss round only; the BOSS_HIT tickers' share) */
    this.byPlayer = new Map();
    this.onHit = onHit;
  }

  /**
   * @param {string | null} playerId
   * @param {number} amount
   */
  damage(playerId, amount) {
    const a = Number(amount);
    if (!Number.isFinite(a) || a <= 0 || this.hp <= 0) return 0;
    const dealt = this.hp - a < BOSS_POOL_MIN_HP ? this.hp : a;
    this.hp -= dealt; // exactly 0 when the rest is taken (x − x): no float dust
    if (playerId != null) this.byPlayer.set(playerId, (this.byPlayer.get(playerId) || 0) + dealt);
    if (this.onHit) {
      try { this.onHit(playerId, dealt); } catch { /* reported by the caller */ }
    }
    return dealt;
  }
}

/**
 * Hidden-core eligibility.
 * @param {import('./gamedata.js').GameData} gd
 * @param {{ layerSum: number, teamLp: number }} s
 */
export function hiddenEligible(gd, { layerSum, teamLp }) {
  const hc = gd.hiddenCore;
  if (!gd.hiddenRound || !hc.difficulties.includes(gd.difficulty)) return false;
  const threshold = gd.isSolo ? hc.single : hc.multi;
  return layerSum > threshold && teamLp > hc.minTeamLpExclusive;
}

/**
 * A boss field the server takes over mid-fight (its client left, DESIGN §14) re-simulates its spec from t = 0. The
 * damage its client already reported (`acked`, cumulative, per player in `ackedBy`) is in the shared pool, so this
 * wrapper credits the real pool only with what the re-simulation deals beyond it. Reads (hp, maxHp) go to the pool.
 */
export class CreditPool {
  /**
   * @param {SharedBossPool} pool
   * @param {{ acked?: number, ackedBy?: Record<string, number>, onCredit?: ((playerId: string|null, amount: number) => void) | null }} [o]
   */
  constructor(pool, { acked = 0, ackedBy = {}, onCredit = null } = {}) {
    this.pool = pool;
    this.acked = Math.max(0, Number(acked) || 0);
    this.ackedBy = { ...ackedBy };
    this.cum = 0;
    this.onCredit = onCredit;
  }

  get hp() { return this.pool.hp; }
  set hp(v) { /* the sim's fallback path writes hp only when damage() threw; the real pool is never written here */ void v; }
  get maxHp() { return this.pool.maxHp; }

  /**
   * @param {string | null} playerId
   * @param {number} amount
   */
  damage(playerId, amount) {
    const a = Number(amount);
    if (!Number.isFinite(a) || a <= 0) return 0;
    const before = this.cum;
    this.cum += a;
    const credit = Math.max(0, this.cum - Math.max(before, this.acked));
    if (credit <= 0) return 0;
    const dealt = this.pool.damage(playerId, credit);
    if (dealt > 0 && this.onCredit) { try { this.onCredit(playerId, dealt); } catch { /* reported by the caller */ } }
    return dealt;
  }
}
