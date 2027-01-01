// Shared enums & constants (server + browser). Pure ESM, no Node APIs.

import { N_ } from './i18n.js';

export const PROTOCOL_VERSION = 1;
/** Release version shown to players (title screen, server banner, /healthz). Kept equal to package.json "version"
 * (test/version.test.js); PROTOCOL_VERSION above is the separate wire-format number. Since 1.2.0 this is our own version
 * (docs/rules/README.md 「버전 표기」): the hard fork left upstream at 0.2.0, and the old LOCAL_VERSION / BASE pair became one
 * number. major = a big direction change, minor = a deploy with new features / screens, patch = a fix-only deploy. */
export const APP_VERSION = '2.2.2';
/** A development build (the public `dev` branch): the title screen, the boot banner and the README say so, and
 * tools/package.mjs refuses to build a release zip from it without --allow-dev. */
export const DEV_BUILD = /-dev$/.test(APP_VERSION);
// local version (docs/rules/README.md 「버전 표기」): since 1.2.0 it is APP_VERSION itself — the hard fork has no
// upstream base to show beside it. Kept for /healthz `local` and the feedback records, which the operator's deploy and
// feedback scripts read (a server before 1.2.0 sends its own number there and the upstream base as `app`).
/** @returns {string} the version */
export const localVersion = () => APP_VERSION;

export const MAX_SEATS = 4;
/**
 * The 8-player co-op mode (maintainer decisions 2026-10-16, 2026-10-19 — a remake feature, the official room holds 1–4):
 * a separate co-op room size with its own numbers (config.json eightPlayer), humans only and no AI seat. Every other
 * room keeps MAX_SEATS. `size` of a room / a match is one of ROOM_SIZES.
 */
export const LARGE_SEATS = 8;
/**
 * The fewest Doctors an 8-seat room starts with (maintainer decision 2026-11-01; until then all eight): its numbers
 * follow the head count (server/match/gamedata.js largeAt).
 */
export const LARGE_MIN_PLAYERS = 5;
export const ROOM_SIZES = Object.freeze([MAX_SEATS, LARGE_SEATS]);
/**
 * The 8-player numbers' share in an 8-seat match that starts with `players` seats filled: 0 at MAX_SEATS or fewer, 1 at
 * LARGE_SEATS, linear between (and 1 when `players` is not a positive integer) — server/match/gamedata.js largeAt, and the
 * custom rules' shop pool table for a room's head count.
 * @param {unknown} players
 */
export const largeShareOf = (players) => (Number.isInteger(players) && /** @type {number} */ (players) > 0
  ? Math.min(1, Math.max(0, (/** @type {number} */ (players) - MAX_SEATS) / (LARGE_SEATS - MAX_SEATS))) : 1);
/** The seat count of a room / match size (anything else is the 4-seat co-op room). @param {unknown} size */
export const seatsOf = (size) => (size === LARGE_SEATS ? LARGE_SEATS : MAX_SEATS);
/**
 * Spectator seats of a co-op room (community report #26, owner's decision 2026-10-04) — a remake feature: the official
 * room has 1–4 players and no spectator seat (there only eliminated players and 联防 bystanders watch, research 09 §3.1).
 * A spectator never counts as a player, may not act, and watches like an eliminated player (server/lobby.js spectate,
 * server/match/match/watch.js addSpectator). The host picks how many, SPECTATOR_SEATS, two by default (room.setSpectatorSeats,
 * maintainer decision 2026-11-05).
 */
export const MIN_SPECTATORS = 2;
export const MAX_SPECTATORS = 6;
export const SPECTATOR_SEATS = Object.freeze([2, 3, 4, 5, 6]);
/**
 * 대기실 호출 (maintainer decision 2026-12-01, a remake feature — server/lobby.js 「Room nudge」): a waiting-room seat
 * shows 「자리 비움」 once its page has been hidden this long (maintainer decision 2026-12-02: one minute, so a quick tab
 * switch never shows it), and the host's room.nudge of one Doctor waits NUDGE_COOLDOWN_MS before the next.
 */
export const ROOM_AWAY_MS = 60_000;
export const NUDGE_COOLDOWN_MS = 60_000;
export const ROOM_CODE_LEN = 4;
export const NAME_MAX_LEN = 12;

export const DIFFICULTIES = ['FUNNY', 'NORMAL', 'HARD', 'ABYSS'];
export const DIFFICULTY_NAMES = { FUNNY: N_('标准模拟'), NORMAL: N_('险境模拟'), HARD: N_('绝境模拟'), ABYSS: N_('终极模拟') };
export const DIFFICULTY_COLORS = { FUNNY: '#f6a329', NORMAL: '#e85a1a', HARD: '#e73118', ABYSS: '#ff0024' };

/**
 * 规程等级 (the 规程 season's solo modes, shared/seasons.js `soloGrades`; maintainer decision 2026-11-08: its solo room
 * offers 规程等级 1–20 and 极速模拟, every one open): a solo room of such a season carries a `grade`, 1–20 =
 * `mode_single_<grade>`, FAST_GRADE = 极速模拟 `mode_single_funny`. The grade's difficulty is its mode record's
 * (`modeDifficulty`: 1–4 标准, 5–8 险境, 9–14 绝境, 15–20 终极); 极速模拟's is FAST in the tables, the room says FUNNY
 * (its mode id is the FUNNY one).
 */
export const MAX_GRADE = 20;
export const FAST_GRADE = 0;
/** A 规程等级 value of a room (FAST_GRADE or 1–MAX_GRADE). @param {unknown} v */
export const isGrade = (v) => Number.isInteger(v) && /** @type {number} */ (v) >= FAST_GRADE && /** @type {number} */ (v) <= MAX_GRADE;
/** @type {Readonly<Record<string, number>>} */
const GRADE_FIRST = Object.freeze({ FUNNY: 1, NORMAL: 5, HARD: 9, ABYSS: 15 });
/** The difficulty of a 规程等级 (FAST_GRADE: FUNNY). @param {number} grade */
export const gradeDifficulty = (grade) => (grade >= GRADE_FIRST.ABYSS ? 'ABYSS' : grade >= GRADE_FIRST.HARD ? 'HARD' : grade >= GRADE_FIRST.NORMAL ? 'NORMAL' : 'FUNNY');
/** The first 规程等级 of a difficulty: a graded room asked for a difficulty alone. @param {string} difficulty */
export const firstGrade = (difficulty) => GRADE_FIRST[difficulty] ?? 1;

/**
 * 临界 steps (feat, maintainer decisions 2026-12-21; shared/ruleset.js the `ascension` preset, shared/seasons.js
 * `ascension`): a room of that preset, solo or co-op, carries a step 1–MAX_ASCENSION (room.state / m.public
 * `ascension`) and plays 终极模拟 (ASCENSION_DIFFICULTY) — the step stands where the difficulty would.
 */
export const MAX_ASCENSION = 10;
/** The step a room takes when it turns 临界 without naming one. */
export const FIRST_ASCENSION = 1;
/** The difficulty every 临界 room plays. */
export const ASCENSION_DIFFICULTY = 'ABYSS';
/** A 临界 step of a room (1–MAX_ASCENSION). @param {unknown} v */
export const isAscensionStep = (v) => Number.isInteger(v) && /** @type {number} */ (v) >= FIRST_ASCENSION && /** @type {number} */ (v) <= MAX_ASCENSION;
/**
 * The step a clear of `step` newly unlocks, null when it was open before or there is none after it.
 * @param {number} step @param {number} unlocked the highest step open before the clear @returns {number | null}
 */
export const ascensionUnlock = (step, unlocked) => (step < MAX_ASCENSION && step + 1 > unlocked ? step + 1 : null);

// modeId in data/config.json = `mode_${type}_${difficulty.toLowerCase()}` with type single|multi; a solo room with a
// 规程等级 (above): `mode_single_<grade>`, 极速模拟 `mode_single_funny`
/** @param {string} roomMode @param {string} difficulty @param {number|null} [grade] */
export const modeIdFor = (roomMode, difficulty, grade = null) =>
  roomMode === 'solo' && isGrade(grade)
    ? `mode_single_${grade === FAST_GRADE ? 'funny' : grade}`
    : `mode_${roomMode === 'solo' ? 'single' : 'multi'}_${difficulty.toLowerCase()}`;

export const PHASE = Object.freeze({
  LOBBY: 'LOBBY',
  INFO_CHECK: 'INFO_CHECK',
  BAND_DRAFT: 'BAND_DRAFT',
  // 确定自选编队 (GameData.diyChoose; server/match/match/diyChoose.js)
  DIY_CHOOSE: 'DIY_CHOOSE',
  BATTLE_CHECK: 'BATTLE_CHECK',
  ROUND_START: 'ROUND_START',
  SP_DRAFT: 'SP_DRAFT',
  // the enemy card and relic picks of a 临界 match (server/match/match/ascension.js)
  ASCENSION_PICK: 'ASCENSION_PICK',
  PREP: 'PREP',
  COMBAT: 'COMBAT',
  UNITE: 'UNITE',
  SETTLE: 'SETTLE',
  FINAL_ASSAULT: 'FINAL_ASSAULT',
  HIDDEN_CORE: 'HIDDEN_CORE',
  RESULT: 'RESULT',
});

/** The phases before a round's battle: 回合开始, 机变, the 临界 picks, 休整期. @type {ReadonlySet<unknown>} */
export const PREP_PHASES = new Set([PHASE.ROUND_START, PHASE.SP_DRAFT, PHASE.ASCENSION_PICK, PHASE.PREP]);
/** The phases a battle runs in: a field can surrender, the page shows its combat screen, a skill's loop sounds. @type {ReadonlySet<unknown>} */
export const BATTLE_PHASES = new Set([PHASE.COMBAT, PHASE.UNITE, PHASE.FINAL_ASSAULT, PHASE.HIDDEN_CORE]);
/** The battle phases a solo match may pause (it has no 联防). @type {ReadonlySet<unknown>} */
export const PAUSE_PHASES = new Set([PHASE.COMBAT, PHASE.FINAL_ASSAULT, PHASE.HIDDEN_CORE]);
/** The phases a restart can be proposed in: from the first round on — never the briefing (重新抽取) or the draft. @type {ReadonlySet<unknown>} */
export const RESTART_PHASES = new Set([PHASE.BATTLE_CHECK, ...PREP_PHASES, ...BATTLE_PHASES, PHASE.SETTLE]);
/**
 * The start steps, where only the waiting-room vote opens (maintainer decision 2026-11-26): the way back to the room
 * before the first round; a new match there stays the briefing's 重新抽取.
 * @type {ReadonlySet<unknown>}
 */
export const ROOM_VOTE_START_PHASES = new Set([PHASE.INFO_CHECK, PHASE.BAND_DRAFT, PHASE.DIY_CHOOSE]);

export const PHASE_NAMES = {
  LOBBY: N_('等待中'), INFO_CHECK: N_('确认本局信息'), BAND_DRAFT: N_('选择策略'), DIY_CHOOSE: N_('确定自选编队'), BATTLE_CHECK: N_('协议启动'),
  ROUND_START: N_('回合开始'), SP_DRAFT: N_('机变阶段'), ASCENSION_PICK: N_('卡牌选择'), PREP: N_('休整期'), COMBAT: N_('作战中'), UNITE: N_('联防阶段'),
  SETTLE: N_('结算'), FINAL_ASSAULT: N_('最终攻势'), HIDDEN_CORE: N_('隐秘核心'), RESULT: N_('模拟结束'),
};

// Board geometry on the 19x21 stage grid (row 0 = bottom). See DESIGN §3.
export const GEO = Object.freeze({
  ROWS: 19, COLS: 21,
  FIELD: { r0: 9, r1: 12, c0: 2, c1: 10 },        // own deployable board region
  NORMAL_RECT: { r0: 9, r1: 12, c0: 0, c1: 10 },  // simulation rect for a normal battle
  UNITE_RECT: { r0: 9, r1: 12, c0: 0, c1: 20 },
  // the widest field: the 8-player mode's 联防 of 4 helpers, the 2-helper field twice side by side (maintainer decision
  // 2026-10-19; 3 helpers: 29 columns — server/sim/wideStage.js)
  WIDE_COLS: 37,
  BOSS_RECT: { r0: 0, r1: 5, c0: 0, c1: 20 },
  HAND_ROW: 7, HAND_SIZE: 10,                      // hand slot idx = col 0..9
  TEMP_ROW: 8, TEMP_C0: 4, TEMP_SIZE: 5,           // temp slot idx 0..4 = cols 4..8
  PARTNER_COL_OFFSET: 8,
});

/** Row offset mapping board rows (9..12) onto boss-field rows (2..5): the official player_map_ud_offset 7. */
export const BOSS_ROW_OFFSET = -7;

export const AREA = Object.freeze({ BOARD: 'board', HAND: 'hand', TEMP: 'temp', OUTSIDE: 'outside' });

/**
 * Whether the placed piece of a skill's summon (赫默's 医疗探机, 巫恋's 诅咒娃娃) also deploys once, for free, at the
 * battle start. true = the PRTS reading (卫戍协议/帮助 §作战阶段: "所有手动部署的召唤物，无视所属干员的持有状态…作战开始时
 * 立即部署一次", example 赫默's drone), settled by the user on 2026-10-01 after playtest #6 (DESIGN §20); false = the
 * playtest #4 reading ("是赫默开技能释放一次，不是开局直接就部署了"): it takes its tile only when the owner's skill gives one.
 * Either way the piece re-appears on its tile each time the owner's skill gives one.
 * One switch for everything that depends on it: the sim (server/sim/content/tokens.js dockSkillSummons) and the summon
 * card's hint (public/js/ui/detailPanel.js summonDeployHint). docs/PLAYING.md §4 and docs/SIM.md (token pieces) state
 * the rule in prose — test/ui/playtest6_summons.test.js fails until they match the value.
 */
export const SKILL_SUMMON_START_DEPLOY = true;

/**
 * The seconds a unit's born state lasts after a deployment (the client's `Consts.CHARACTER_BORN_TIME`): the sim's
 * (server/sim/constants.js) and the speed the view plays the Born clip at (render/spine.js bornRate).
 */
export const BORN_TIME = 1;
/**
 * The seconds a 傀儡师's switch to the <替身> or back takes (server/sim/professions.js installDollkeeper): its leaving clip, then
 * its coming clip, half each; the mode switches as it ends.
 */
export const DOLL_SWITCH = 2;
/**
 * The battle-start deployment, one piece at a time (docs/rules/sim.md 「작전 시작 차례 배치」, maintainer decision 2026-10-10):
 * the client's `MainGameInBattle._StartBattle` runs `_Prebuilt` first — each board piece `Deck.SpawnCharacterOrToken`, then
 * `WaitForFixedSeconds(0.2)` (a constant) — and only after the last wait fires ON_BATTLE_STARTED and starts the wave
 * scheduler (`Scheduler.Init` / `DoSchedule`). Game seconds between two deployments (battle flag `prebuiltInterval`; the
 * test harness and the stats preview, Match._unitStatsOf, pass 0: all at once, the rule before 2026-10-10). Re-exported by server/sim/constants.js; the browser's
 * audio.js times the battle start's 部署 line by it.
 */
export const PREBUILT_INTERVAL = 0.2;

/**
 * State of a knocked-out operator waiting to redeploy on the tile it lies on (b.snap `down` entries, Battle.snapshot):
 * its respawn timer runs (COUNTING), then it waits for the player's DP to reach its cost (WAIT_DP) or for its tile to be
 * free (WAIT_TILE — a safeguard: no ally deploys on a body's tile, Battle.downOn). render/units.js draws the ring by it.
 */
export const DOWN_STATE = Object.freeze({ COUNTING: 0, WAIT_DP: 1, WAIT_TILE: 2 });
/**
 * Removal reason of an operator that enters a battle already knocked out: a 联防 helper's operator down at the end of
 * its own combat (PlayerBattleInput `carryState.down`; PRTS 卫戍协议/帮助 §联防阶段 "上一阶段为退场状态的干员强制退场").
 * Battle.start deploys it with everyone, then withdraws it at once with HP 0 — down on its own tile like a knocked-out
 * operator (Battle.isDown, b.snap `down`), its redeploy timer running from then — without the knock-out hooks (`kill`,
 * `death` with reason 'killed'), which fired in its own combat. Its view goes straight to the held knocked-down pose
 * (render/app.js, UnitView.die(true)): no fall, no death burst.
 */
export const FORCED_EXIT = 'forcedExit';

/** Bond id of 调和 (bonds.json maniShip, "激活时使场上核心盟约的激活人数+1"). */
export const HARMONY_BOND = 'maniShip';

/**
 * Official per-bond layer cap (docs/research/11-limits-official.md §1): the client's
 * `Torappu.Battle.AutoChessBattleConst.MAX_GARRISON_STACK = 999`, and its bond counter (`AddBondCount`) stores
 * `min(L + n, 999)` — each bond stops at 999 on its own; the community reports bonds sitting at 999 while fed (巴哈姆特
 * 12534 "每把都能999层", 12316 "999謝"; research 02 §layers). The only implementation of the cap (DESIGN §20.12). Every
 * writer of a bond's layers goes through `layerGainRoom`: the prep-side gains (server/match/player/economy.js addLayers —
 * 特质, items, bands, 机变 cards, bonds), the settle of the in-battle gains (server/match/match/settle.js) and the live in-battle
 * copy (server/sim/battle/economy.js addLayers, as the client's AddBondCount) — and the dev tools' direct writes (tools/matchrun.mjs
 * --layers, tools/balance.mjs applyBoard); a gain at the cap adds 0 (no onLayers, no 'layer'
 * event), and the client-result check (server/match/fields.js) bounds a reported gain by the room left. Milestones paid
 * per N layers (远见, 奇迹, 维多利亚 …) stop with the count. 0 / Infinity = no cap. A custom 规则 match may lift it
 * (shared/ruleset.js `noLayerCap`, maintainer decision 2026-10-18): the match reads its cap from GameData.layerCap, a
 * battle from its spec flag `noLayerCap` (layerCapOf) — the milestones then go on past 999.
 */
export const BOND_LAYER_CAP = 999;

/** Preview pen upper zone anchor row ((18,7); the lower anchor is (15,7)) and the client's row offsets. */
const PEN_UPPER_ROW = 18;
const PREVIEW_ROW_OFFSET = 6;
const PREVIEW_ROW_OFFSET_LEADER = 13;

/**
 * 'upper' | 'lower' preview zone of a route start (client `AutoChessEnemyPreviewManager`, research 08 §4.2): target row =
 * start row + 6 (leader rounds: + 13); the zone is the Manhattan-nearest anchor among those with anchor row ≤ target
 * row — (18,7) upper, (15,7) lower — so only a target row ≥ 18 reaches the upper zone: normal fields row 12 (upper
 * gate (12,10); rows 9–11 lower), boss fields row 5 (rows 2–4 lower: the leaders at (3,x)/(4,x) and the (2,10) gate).
 * A target below row 15 has no zone (the client picks a random pen tile) and is reported 'lower'.
 * @param {number[]|null} start [row, col]
 * @param {boolean} [leader] leader / hidden round (default: a boss-field row, ≤ 8)
 */
export function gateOf(start, leader) {
  const r = Array.isArray(start) ? start[0] : null;
  if (!Number.isFinite(r)) return 'lower';
  const lead = typeof leader === 'boolean' ? leader : /** @type {number} */ (r) <= 8;
  const target = /** @type {number} */ (r) + (lead ? PREVIEW_ROW_OFFSET_LEADER : PREVIEW_ROW_OFFSET);
  // both anchors share col 7, so with target ≥ 18 the upper one is always the nearer; below it only (15,7) qualifies
  return target >= PEN_UPPER_ROW ? 'upper' : 'lower';
}


/**
 * The per-bond layer cap of a battle spec's flags: BOND_LAYER_CAP, or none (Infinity) under `flags.noLayerCap` (the
 * custom 规则 setting, shared/ruleset.js simRuleFlags).
 * @param {{ noLayerCap?: unknown } | null | undefined} flags
 */
export function layerCapOf(flags) {
  if (flags && flags.noLayerCap === true) return Infinity;
  return BOND_LAYER_CAP > 0 ? BOND_LAYER_CAP : Infinity;
}

/**
 * The layers a gain of `n` actually adds to a bond holding `before` under the cap (BOND_LAYER_CAP unless given:
 * GameData.layerCap, layerCapOf): min(n, cap − before), never negative (a count already at or over the cap gains 0 and
 * is never lowered); 0 for a non-positive / non-finite `n` except +Infinity (= "the room left").
 * @param {number} before @param {number} n @param {number} [cap]
 */
export function layerGainRoom(before, n, cap = BOND_LAYER_CAP) {
  if (!(n > 0)) return 0;
  const c = cap > 0 ? cap : Infinity;
  const b = Number.isFinite(before) && before > 0 ? before : 0;
  return Math.max(0, Math.min(n, c - b));
}

/**
 * Official boss-hit limit "限伤" (docs/research/11-limits-official.md §2): `AutoChessBattleConst.MAX_BATTLE_DAMAGE =
 * 300000`. In a boss battle outside training — our battle kinds 'boss' (Final Assault) and 'hidden' (Hidden Core) — a
 * single hit on a leader (`AutoChessBattleUtil.IsBossEnemy`: an enemyId of activity_table autoChessData.bossInfoDict
 * = data/bosses.json `enemyKey`; in the sim the tag-'boss' units: those leaders and their mirrored copies, never parts,
 * escorts or drones) whose `ceil(final damage)` ≥ this is CANCELLED: 0 damage, nothing credited to the shared pool
 * (`AutoChessStepModeManager._OnBossEnemyTakeDamage` → `modifier.Cancel()`). It is not a clamp: a hit of 299999 lands.
 * Checked in server/sim/damage.js (dealDamage after DEF / RES and every multiplier, before shields; Battle.loseHp — not
 * the 胄 drone link's pool share, `noHitLimit`, DESIGN §25.13.4). Minions, normal rounds and 联防 are unaffected.
 * 0 / Infinity = off. A battle's spec flag `bossHitLimit` (a custom 规则 match's value, or 0 = none) replaces it
 * (bossHitLimitOf).
 */
export const BOSS_HIT_LIMIT = 300000;

/**
 * The 限伤 of a battle spec's flags: `flags.bossHitLimit` when it is a number ≥ 0 (0 = no limit; shared/ruleset.js
 * simRuleFlags), else BOSS_HIT_LIMIT. Infinity for none.
 * @param {{ bossHitLimit?: unknown } | null | undefined} flags
 */
export function bossHitLimitOf(flags) {
  const v = flags ? flags.bossHitLimit : undefined;
  const n = typeof v === 'number' && Number.isFinite(v) && v >= 0 ? v : BOSS_HIT_LIMIT;
  return n > 0 ? n : Infinity;
}

/** Snapshot unit flag bits (DESIGN §8.2; server/sim/snapshot.js flagsOf). */
export const UF = Object.freeze({
  BLOCKED: 1, STUNNED: 2, FROZEN: 4, STEALTH: 8, SKILL: 16, SHIELD: 32, INVULN: 64, COLD: 128, SLEEP: 256, FLYING: 512,
  // CAMOU: the see-through state (STEALTH) is 迷彩 (위장, buffs.js camou), not 隐匿 — render/units.js shows its own icon (docs/LOCAL-PATCH.md "위장 아이콘"). Set only when no 隐匿 is in effect.
  CAMOU: 1024,
  // LIFTOFF: 起飞 (an airborne operator, buffs.js `liftoff`: 予愿安洁莉娜's skills, 凯尔希·思衡托's talent, 蒂比 …): render/units.js draws it at the
  // flyers' height (FLY_HOVER) — the client lifts it as it does a flying unit (maintainer decision 2026-10-11; evidence: 予愿安洁莉娜 S3's
  // range ring is authored 0.666 below / 0.414 in front of her feet, which puts it on her tile only from that height — docs/rules/render.md
  // 「이륙 높이」)
  LIFTOFF: 2048,
});

// the deploy's restart countdown (server/local-restart.js, public/js/ui/restartNotice.js): in its last RESTART_FINAL_MIN
// minutes no new match starts and the connection banner counts down (maintainer 2026-10-09: 「재시작 직전 5분 전에 판을 막고,
// 5분부터는 띠도 표시」)
export const RESTART_FINAL_MIN = 5;

/** The layer choices of the console's 완성 보드 (con.presetBoard `layers`; server/local-debug-board.js says what each puts on). */
export const DEBUG_LAYER_LEVELS = Object.freeze(['keep', 'normal', 'strong', 'max']);

export const ANIM = Object.freeze({ IDLE: 0, MOVE: 1, ATTACK: 2, SKILL: 3, DIE: 4, STUN: 5, DEPLOY: 6 });

export const ERR = Object.freeze({
  BAD_MSG: 'BAD_MSG',             // malformed / unknown message
  SESSION_IN_USE: 'SESSION_IN_USE', // a local recovery candidate cannot replace the connected holder
  RATE: 'RATE',                   // rate limited
  NOT_IN_ROOM: 'NOT_IN_ROOM',
  ROOM_NOT_FOUND: 'ROOM_NOT_FOUND',
  ROOM_FULL: 'ROOM_FULL',
  ROOM_STARTED: 'ROOM_STARTED',
  NOT_HOST: 'NOT_HOST',
  NOT_READY: 'NOT_READY',
  WRONG_PHASE: 'WRONG_PHASE',
  NO_FUNDS: 'NO_FUNDS',
  HAND_FULL: 'HAND_FULL',
  BAG_FULL: 'BAG_FULL',
  BOARD_FULL: 'BOARD_FULL',
  BAD_TILE: 'BAD_TILE',
  BAD_TARGET: 'BAD_TARGET',
  SOLD_OUT: 'SOLD_OUT',
  MAX_LEVEL: 'MAX_LEVEL',
  NOT_YOUR_TURN: 'NOT_YOUR_TURN',
  ALREADY: 'ALREADY',
  TEMP_NOT_EMPTY: 'TEMP_NOT_EMPTY',
  ELIMINATED: 'ELIMINATED',
  SPECTATOR: 'SPECTATOR',         // a spectator seat only watches (MAX_SPECTATORS)
  RESTARTING: 'RESTARTING',       // no new match this close to a deploy restart (server/local-restart.js, last 5 min)
  NEW_VERSION: 'NEW_VERSION',     // a draining server (server/local-generation.js): the new version takes new rooms
  BOT_LIMIT: 'BOT_LIMIT',         // the server's AI-teammate budget (SP_MAX_BOTS_TOTAL / _PER_ADDR, server/local-patch.js) is used
  KICKED: 'KICKED',               // room.join of a room whose host kicked the player in the last 10 minutes (server/lobby.js room.kick)
  SEATS_OPEN: 'SEATS_OPEN',       // an 8-player room starts only with LARGE_MIN_PLAYERS Doctors or more (server/lobby.js)
  INTERNAL: 'INTERNAL',
});

export const ERR_TEXT = {
  SESSION_IN_USE: N_('此对局仍在其他窗口中，或当前浏览器无法安全恢复。请关闭原窗口后重试。'),
  BAD_MSG: N_('无效的请求'), RATE: N_('操作过于频繁'), NOT_IN_ROOM: N_('你不在房间中'), ROOM_NOT_FOUND: N_('未找到该同盟密钥对应的房间'),
  ROOM_FULL: N_('房间已满'), ROOM_STARTED: N_('模拟已开始'), NOT_HOST: N_('只有房主可以操作'), NOT_READY: N_('仍有玩家未就绪'),
  WRONG_PHASE: N_('当前阶段无法进行该操作'), NO_FUNDS: N_('资金不足'), HAND_FULL: N_('整备区已满'), BAG_FULL: N_('装备区已满'), BOARD_FULL: N_('已达到部署上限'),
  BAD_TILE: N_('无法部署在该位置'), BAD_TARGET: N_('无效的目标'), SOLD_OUT: N_('已售出'), MAX_LEVEL: N_('调度中心已达最高等级'),
  NOT_YOUR_TURN: N_('尚未轮到你'), ALREADY: N_('已完成该操作'), TEMP_NOT_EMPTY: N_('临时整备区不为空'), ELIMINATED: N_('你已被淘汰'),
  SPECTATOR: N_('观战中无法进行该操作'), RESTARTING: N_('服务器即将重启，暂时无法开始新的模拟'),
  NEW_VERSION: N_('新版本已上线，请刷新页面'),
  BOT_LIMIT: N_('服务器的 AI 队友名额已满，请稍后再试'), KICKED: N_('你已被移出该同盟，10 分钟内无法再次加入'),
  SEATS_OPEN: N_('八人同盟需至少 5 名博士才能开始'), INTERNAL: N_('服务器内部错误'),
};

// ---- Emotes (交流, research 09 §4) -----------------------------------------------------------------------------
// The 36 official in-match emotes: display_meta_table emoticonData, scene AUTOCHESS_BATTLE, 6 themes × 6, one wheel
// page per theme in activity_table autoChessData.enabledEmoticonThemeIdList order, emotes by sortId. `g.emote { id }`
// / `m.emote { playerId, id }` carry the official emoji id. Generated reference: data/emotes.json
// (tools/build-emotes.mjs); test/ui/emotes.test.js keeps this table identical to it.
// Official emotes have no text (desc is null): `label` is ours and only ever an aria-label, never displayed.
// Art: extracted from a local client (tools/local-extract) to /assets/local/emoticon/<dir>/<picId>.png and listed in
// data/local-assets.json group `emoticon/<dir>`; also downloaded from the public mirror by tools/fetch-assets.mjs
// (tools/assets/plan.mjs UI_EXTRAS → data/assets.json ui['emoticon/<dir>/<picId>'], GitHub issue #42). The UI takes the
// local picture first, then the mirror copy, and shows a neutral glyph when neither is there. The picId is not
// derived from the id (autochess_battle_fooldoctor_03…06 → pic_fooldoctor_04/05/06/08_battle).
/** @param {string} id @param {number} sortId @param {string} picId @param {string} label */
const emo = (id, sortId, picId, label) => Object.freeze({ id, sortId, picId, label });
export const EMOTE_THEMES = Object.freeze([
  { themeId: 'emoticon_autochess_basic', dir: 'basic', sortId: 100000, isBasic: true, name: N_('表情套组：卫戍协议'), emotes: [
    emo('autochess_battle_happy', 1001, 'pic_happy_battle', N_('开心')),
    emo('autochess_battle_scared', 1002, 'pic_scared_battle', N_('害怕')),
    emo('autochess_battle_sorry', 1003, 'pic_sorry_battle', N_('对不起')),
    emo('autochess_battle_thanks', 1004, 'pic_thanks_battle', N_('谢谢')),
    emo('autochess_battle_thinking', 1005, 'pic_thinking_battle', N_('思考')),
    emo('autochess_battle_nice_cooperate', 1006, 'pic_cooperate_battle', N_('合作愉快')),
  ] },
  { themeId: 'emoticon_originium_slug', dir: 'slug', sortId: 1001, isBasic: false, name: N_('表情套组：虫动'), emotes: [
    emo('slug_autochess_battle_nice_work', 2001, 'pic_nice_work_battle', N_('合作愉快！')),
    emo('slug_autochess_battle_thanks', 2002, 'pic_thanks_battle', N_('谢谢！')),
    emo('slug_autochess_battle_sorry', 2003, 'pic_sorry_battle', N_('对不起！')),
    emo('slug_autochess_battle_bye', 2004, 'pic_bye_battle', N_('再见！')),
    emo('slug_autochess_battle_distrust', 2005, 'pic_distrust_battle', '？？？'),
    emo('slug_autochess_battle_very_soon', 2006, 'pic_very_soon_battle', N_('很快就好！')),
  ] },
  { themeId: 'emoticon_autochess_basic_2', dir: 'basic_2', sortId: 100001, isBasic: true, name: N_('表情套组：卫戍协议'), emotes: [
    emo('autochess_battle_noproblem', 1007, 'pic_noproblem_battle', N_('没问题！')),
    emo('autochess_battle_respect', 1008, 'pic_respect_battle', N_('敬礼！')),
    emo('autochess_battle_call', 1009, 'pic_call_battle', N_('欢呼！')),
    emo('autochess_battle_playingcool', 1010, 'pic_playingcool_battle', N_('酷！')),
    emo('autochess_battle_sad', 1011, 'pic_sad_battle', N_('伤心')),
    emo('autochess_battle_dying', 1012, 'pic_dying_battle', N_('快死了')),
  ] },
  { themeId: 'emoticon_foolsday_doctor', dir: 'fooldoctor', sortId: 1002, isBasic: false, name: N_('表情套组：博士士'), emotes: [
    emo('autochess_battle_fooldoctor_01', 1020, 'pic_fooldoctor_01_battle', N_('博士士 1')),
    emo('autochess_battle_fooldoctor_02', 1021, 'pic_fooldoctor_02_battle', N_('博士士 2')),
    emo('autochess_battle_fooldoctor_03', 1022, 'pic_fooldoctor_04_battle', N_('博士士 3')),
    emo('autochess_battle_fooldoctor_04', 1023, 'pic_fooldoctor_05_battle', N_('博士士 4')),
    emo('autochess_battle_fooldoctor_05', 1024, 'pic_fooldoctor_06_battle', N_('博士士 5')),
    emo('autochess_battle_fooldoctor_06', 1025, 'pic_fooldoctor_08_battle', N_('博士士 6')),
  ] },
  { themeId: 'emoticon_foolsday_amiya', dir: 'foolamiya', sortId: 1003, isBasic: false, name: N_('表情套组：米米子'), emotes: [
    emo('autochess_battle_foolamiya_01', 1040, 'pic_foolamiya_01_battle', N_('米米子 1')),
    emo('autochess_battle_foolamiya_02', 1041, 'pic_foolamiya_02_battle', N_('米米子 2')),
    emo('autochess_battle_foolamiya_03', 1042, 'pic_foolamiya_03_battle', N_('米米子 3')),
    emo('autochess_battle_foolamiya_04', 1043, 'pic_foolamiya_04_battle', N_('米米子 4')),
    emo('autochess_battle_foolamiya_05', 1044, 'pic_foolamiya_05_battle', N_('米米子 5')),
    emo('autochess_battle_foolamiya_06', 1045, 'pic_foolamiya_06_battle', N_('米米子 6')),
  ] },
  { themeId: 'emoticon_foolsday_wisdel', dir: 'foolwisdel', sortId: 1004, isBasic: false, name: N_('表情套组：维维美'), emotes: [
    emo('autochess_battle_foolwisdel_01', 1060, 'pic_foolwisdel_01_battle', N_('维维美 1')),
    emo('autochess_battle_foolwisdel_02', 1061, 'pic_foolwisdel_02_battle', N_('维维美 2')),
    emo('autochess_battle_foolwisdel_03', 1062, 'pic_foolwisdel_03_battle', N_('维维美 3')),
    emo('autochess_battle_foolwisdel_04', 1063, 'pic_foolwisdel_04_battle', N_('维维美 4')),
    emo('autochess_battle_foolwisdel_05', 1064, 'pic_foolwisdel_05_battle', N_('维维美 5')),
    emo('autochess_battle_foolwisdel_06', 1065, 'pic_foolwisdel_06_battle', N_('维维美 6')),
  ] },
].map((t) => Object.freeze({ ...t, emotes: Object.freeze(t.emotes) })));
/** Every emote with its theme: `{ id, sortId, picId, label, themeId, dir }`, in wheel order. */
export const EMOTE_CATALOG = Object.freeze(EMOTE_THEMES.flatMap((t) => t.emotes.map((e) => Object.freeze({ ...e, themeId: t.themeId, dir: t.dir }))));
/** The 36 official emote ids (protocol whitelist: `EMOTES.includes(id)`). */
export const EMOTES = Object.freeze(EMOTE_CATALOG.map((e) => e.id));
const EMOTE_INDEX = new Map(EMOTE_CATALOG.map((e) => [e.id, e]));
/** Catalog record of an emote id, or null (safe for any input, including '__proto__'). @param {unknown} id */
export const emoteInfo = (id) => (typeof id === 'string' && EMOTE_INDEX.get(id)) || null;
// id-keyed maps without a prototype: a wire id like '__proto__' / 'toString' looks up undefined, never an Object method
const emoteMap = (/** @type {(e: (typeof EMOTE_CATALOG)[number]) => string} */ pick) => Object.freeze(Object.assign(Object.create(null), Object.fromEntries(EMOTE_CATALOG.map((e) => [e.id, pick(e)]))));
/** Emote id → theme id. */
export const EMOTE_THEME = emoteMap((e) => e.themeId);
/** Emote id → our aria-label (never displayed). */
export const EMOTE_LABEL = emoteMap((e) => e.label);
/** data/local-assets.json group of an emote's art (`emoticon/<dir>`), or null. @param {unknown} id */
export const emoteArtGroup = (id) => { const e = emoteInfo(id); return e ? `emoticon/${e.dir}` : null; };
/** Canonical URL of an emote's extracted art (`/assets/local/emoticon/<dir>/<picId>.png`), or null for unknown ids. @param {unknown} id */
export const emoteArtPath = (id) => { const e = emoteInfo(id); return e ? `/assets/local/emoticon/${e.dir}/${e.picId}.png` : null; };
export const EMOTE_COOLDOWN_MS = 1000; // activity_table autoChessData.constData.chatCD (s)
export const EMOTE_BUBBLE_MS = 3000;   // constData.chatTime (s): how long a bubble stays up
