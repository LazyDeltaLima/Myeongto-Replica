// ui/gameLogic/phases.js — phase families, banners, the round's result box and 战斗结束 sound, countdowns. Re-exported
// from ../gameLogic.js.

import { BATTLE_PHASES, PHASE, PREP_PHASES } from '../../../../shared/constants.js';
import { bossLevelSeconds } from './matchStatus.js';
import { clamp, int, isSoloMatch, sortedPlayers } from './shared.js';
import { normalizeSp } from './draft.js';
import { ASCENSION_PICK_SECONDS } from '../../../../shared/ascensionCards.js';
import { t } from '../../../../shared/i18n.js';
import { playerName } from '../../../../shared/botNames.js';
import { seasonFeature } from '../../../../shared/seasons.js';
import { isObj } from '../../../../shared/values.js';

/** @import { Bag, Pub } from './shared.js' */

// ---- phases ----------------------------------------------------------------------------------------

/**
 * Which screen family a phase belongs to.
 * @param {string} phase
 * @returns {'loading'|'briefing'|'draft'|'diyChoose'|'boot'|'prep'|'combat'|'settle'|'result'}
 */
export function phaseMode(phase) {
  if (!phase) return 'loading';
  if (phase === PHASE.INFO_CHECK) return 'briefing';
  if (phase === PHASE.BAND_DRAFT) return 'draft';
  // 规程's 3/3 确定自选编队 (screens/diyChoose.js)
  if (phase === PHASE.DIY_CHOOSE) return 'diyChoose';
  if (phase === PHASE.BATTLE_CHECK) return 'boot';
  if (phase === PHASE.RESULT) return 'result';
  if (phase === PHASE.SETTLE) return 'settle';
  if (BATTLE_PHASES.has(phase)) return 'combat';
  if (PREP_PHASES.has(phase)) return 'prep';
  return 'prep';
}

/** @param {string | null | undefined} phase */
export const isCombatPhase = (phase) => BATTLE_PHASES.has(phase);
/**
 * The HUD's "你已被淘汰，可继续观战队友" pill of an eliminated player: outside combat only — in combat and in the SETTLE
 * after it the combat HUD (screens/game.js CombatHud, rendered for mode 'settle' too) already says it, and two
 * elimination banners never show at once.
 * @param {boolean} alive
 * @param {string|null|undefined} phase
 */
export const showDeadPill = (alive, phase) => !alive && !BATTLE_PHASES.has(phase) && phase !== PHASE.SETTLE;
/** @param {string | null | undefined} phase */
export const isBossPhase = (phase) => phase === PHASE.FINAL_ASSAULT || phase === PHASE.HIDDEN_CORE;
/**
 * Whether the bond strip shows its 暂停叠层 / 层数叠加已禁用 state: the phases whose battle gains no bond layers — 联防
 * always, the boss rounds outside 规程 (shared/seasons.js bossLayerGains: there the boss battle stacks like a normal one).
 * @param {string|null|undefined} phase
 * @param {string|null|undefined} season the room's season id
 */
export const bondLayersPaused = (phase, season) =>
  phase === PHASE.UNITE || (isBossPhase(phase) && !seasonFeature(season, 'bossLayerGains'));

/**
 * The round the 最终攻势 comes in: the match's, else the mode's (data/config.json modes[]), else the last round.
 * @param {{ bossRound?: number, lastRound?: number } | null | undefined} pub m.public
 * @param {{ bossRound?: number } | null | undefined} [mode]
 * @returns {number|null} null when none of them has it: the screens leave the number blank
 */
export const bossRoundOf = (pub, mode) => pub?.bossRound ?? mode?.bossRound ?? pub?.lastRound ?? null;

/**
 * Whether the match is in its 隐秘核心 round, from the round's start on (its prep included).
 * @param {{ round?: unknown, bossRound?: unknown, hiddenRound?: unknown } | null | undefined} pub m.public
 */
export const isHiddenRound = (pub) => Number(pub?.round) > 0 && Number(pub?.hiddenRound) === Number(pub?.round) && Number(pub?.bossRound) !== Number(pub?.round);

/**
 * The leader (data/bosses.json bossId) the match meets next or now: the hidden one in the 隐秘核心 round, else the 最终攻势's.
 * @param {{ round?: unknown, bossRound?: unknown, hiddenRound?: unknown, bossId?: unknown, hiddenBossId?: unknown } | null | undefined} pub m.public
 * @returns {string | null}
 */
export const leaderIdOf = (pub) => /** @type {string | null} */ ((isHiddenRound(pub) && pub?.hiddenBossId) || pub?.bossId || null);

/**
 * Banner shown when a phase starts: { title, sub?, tone } or null.
 * @param {string|null|undefined} phase
 * @param {Pub | null | undefined} pub m.public
 * @param {{ alive?: boolean, spectator?: boolean }} [viewer] the local viewer (screens/game.js): `alive` false for an
 *   eliminated player, `spectator` for a spectator seat — it has no row in m.public, so `pub` cannot tell
 */
export function phaseBanner(phase, pub, { alive = true, spectator = false } = {}) {
  const r = int(pub?.round, 0);
  switch (phase) {
    case PHASE.BATTLE_CHECK: return { title: t('协议启动'), micro: 'PROTOCOL START', tone: 'mint', sub: t('模拟即将开始'), duration: 2600 };
    // round income goes to the seats still in only (server/match/match/phases.js startRound; eliminate() zeroes funds
    // and pendingFunds): an eliminated player or a spectator seat reads 观战中, never 资金已到账 (GitHub #236, PR #237)
    case PHASE.ROUND_START: return { title: t('第 {r} 回合', { r }), micro: `ROUND ${String(r).padStart(2, '0')}`, tone: 'mint',
      sub: spectator || alive === false ? t('观战中') : t('资金已到账') };
    case PHASE.SP_DRAFT: return { title: t('机变阶段'), micro: 'CONTINGENCY', tone: 'gold', sub: t('依次选择机变') };
    // no 休整期 band: the official game opens the rest with the round-start dialog alone (回合 NN · 获得 +N, ui/phaseArt.js
    // RoundStartBanner at ROUND_START) — maintainer decision 2026-10-08, docs/LOCAL-PATCH.md 「0.2.0 병합」
    case PHASE.PREP: return null;
    // no 作战开始 band either: the official battle starts with the round bar's trans_battle (开始作战) alone — maintainer
    // report 2026-10-10 「공식은 전투 시작 시 배너가 없음」 (docs/rules/ui.md 「공식 위수협약 UI」)
    case PHASE.COMBAT: return null;
    case PHASE.UNITE: {
      const names = new Map(sortedPlayers(pub).map((p) => [p.playerId, playerName(p.name) || t('博士')]));
      const helpers = Array.isArray(pub?.unite?.helpers) ? pub.unite.helpers.map((/** @type {string} */ id) => names.get(id)).filter(Boolean) : [];
      return { title: t('联防阶段'), micro: 'JOINT DEFENSE', tone: 'orange', sub: helpers.length ? t('联防：{names}', { names: helpers }) : t('完美作战的博士迎战突破防线的敌人') };
    }
    case PHASE.FINAL_ASSAULT: return { title: t('最终攻势'), micro: 'FINAL ASSAULT', tone: 'red', sub: t('击败敌方领袖') };
    case PHASE.HIDDEN_CORE: return { title: t('隐秘核心'), micro: 'HIDDEN CORE', tone: 'red', sub: t('被源石侵蚀的假想敌') };
    case PHASE.SETTLE: return null;
    default: return null;
  }
}

// ---- the own battle's end: banner and 战斗结束 sound ------------------------------------------------------------------
// One announcement per round (docs/LOCAL-PATCH.md 「0.2.0 병합」 — maintainer decision 2026-10-08: keep ours):
// screens/game.js shows the official round_result_dialog (ui/phaseArt.js BattleEndBanner) and plays its BATTLEOVER sound
// (battleOverOf) when the own normal battle's result comes in — in a solo match. In co-op with a teammate
// still in it is held until the round's battles are over (`holdsBattleEnd`): a 联防 may follow, and the official game then
// shows no banner — neither the leaker's nor the perfect players' — until the 联防 is over (the maintainer's recall,
// 2026-10-08); the client cannot tell at its own battle's end whether a teammate will leak — and the official game waits
// too: a co-op round without 联防 announces only once the teammates' battles are over (the maintainer, 2026-10-08), i.e.
// at SETTLE. What it shows is every player's LP charge of the round (m.public.roundLosses, maintainer decision 2026-10-11:
// the client's GetBattleResultStatus): the viewer charged → 目标生命值减少 N, nobody charged → 完美作战, only a teammate
// charged → panel_miss without a number (BATTLEOVER_NORMAL). Upstream's second announcement at SETTLE
// (GitHub #235, PR #112: ResultDialog + its own sound mapping) is gone; what is left of it here is the fallback for a
// round whose own result never came in — server-run combat (SP_COMBAT=server), a reconnect, a battle the client did not
// run — announced at SETTLE from what the round kept (`settleBattleEnd`), and the plain box (`roundResultBox`) a client
// without the dialog's art (no local extraction) shows instead of the banner. A spectator seat, an eliminated player and
// the boss rounds (no SETTLE) get neither [ASSUMED, as upstream].

/**
 * What one player's own normal battle costs at settlement outside a 联防: its counted leaks cut to the round's cap,
 * min(cap, counted) as Match.settle charges them — never the raw leak count (user report 2026-10-09: 17 leaks showed
 * 目标生命值减少 17 while the LP fell by 10). Uncounted leaks cost nothing.
 * @param {{ leaked?: Array<{ counted?: boolean }|null> }|null|undefined} pp that battle's perPlayer
 * @param {number} [cap] lpCapPerRound (no cap known → the official 10; Infinity: a custom 「解除上限」)
 * @returns {number}
 */
export function battleLossOf(pp, cap = 10) {
  const counted = (Array.isArray(pp?.leaked) ? pp.leaked : []).filter((l) => l && l.counted !== false).length;
  return Math.min(cap === Infinity ? Infinity : Number.isFinite(cap) && cap > 0 ? Math.trunc(cap) : 10, counted);
}

/**
 * The own battle's end (round_result_dialog, ui/phaseArt.js BattleEndBanner) as its official state + sound
 * (`ui.ON_ACT1AUTOCHESS_BATTLEOVER_*`, act1autochess custom SE — already in the manifest as sfx.ui.battleOver*), from
 * every player's LP loss in this result — the client's AutoChessBattleUIViewModel.GetBattleResultStatus
 * over the server's per-player hpCost list (maintainer decision 2026-10-11: match the client): every player lost 0 ⇒
 * 'perfect' / BATTLEOVER_NOREDUCE (panel_perfect); the viewer lost 0 but another player lost LP ⇒ 'done' /
 * BATTLEOVER_NORMAL (panel_miss, no number); the viewer lost LP ⇒ 'miss' / BATTLEOVER_REDUCE. The pairs are the
 * client's AutoChessBattleUIRoundResultDialog.OnRender. Leak counts and `perfect` play no part: a solo
 * battle with uncounted leaks only costs 0 ⇒ 'perfect'.
 * Who is in the result: the viewer alone when its own battle ends in a solo match (`{ [me]: battleLossOf(pp) }`), every
 * alive player's settlement charge at SETTLE (m.public.roundLosses) [추정·서버: the client reads the dict from the server
 * packet; ours holds every alive player of the match].
 * @param {Record<string, number>|null|undefined} losses playerId → LP lost in this result
 * @param {string|null|undefined} selfId the viewer's playerId
 * @returns {{ kind: 'perfect'|'miss'|'done', lost: number, sfx: 'battleOverNoReduce'|'battleOverReduce'|'battleOverNormal' }}
 */
export function battleOverOf(losses, selfId) {
  const n = (/** @type {unknown} */ v) => Math.max(0, Math.trunc(Number(v) || 0));
  const all = losses && typeof losses === 'object' ? Object.values(losses) : [];
  const lost = selfId != null && losses && typeof losses === 'object' ? n(losses[selfId]) : 0;
  if (lost > 0) return { kind: 'miss', lost, sfx: 'battleOverReduce' };
  if (all.every((v) => n(v) === 0)) return { kind: 'perfect', lost: 0, sfx: 'battleOverNoReduce' };
  return { kind: 'done', lost: 0, sfx: 'battleOverNormal' };
}

/** How long the plain result box (ui/components.js ResultDialog) stays up, ms — inside SETTLE's 3 s (server DELAYS.SETTLE). */
export const RESULT_BOX_MS = 2800;

/**
 * What this round's own battle cost the viewer: `min(cap, leaks)`, exactly what settlement charges outside a 联防.
 * `cost` is what screens/game.js `roundLossRef` kept while the battle ran — `leaks` = counted enemies that got through
 * (the highest the round showed: the settled state reads 0 again and must not wipe it), `cap` = the per-round LP cap.
 * @param {{ leaks?: number, cap?: number } | null | undefined} cost
 * @returns {number|null} null when this round's battle was never seen (not in the round, a reconnect landing on SETTLE)
 */
export function ownRoundLoss(cost) {
  if (!cost) return null;
  const leaks = Number.isFinite(cost.leaks) ? Math.max(0, Math.trunc(/** @type {number} */ (cost.leaks))) : null;
  if (leaks == null) return null;
  const cap = Number.isFinite(cost.cap) && /** @type {number} */ (cost.cap) > 0 ? Math.trunc(/** @type {number} */ (cost.cap)) : 10; // no cap known → the official 10
  return Math.min(cap, leaks);
}

/**
 * Whether the own battle's end waits for SETTLE instead of showing when its result comes in: any battle of a co-op match
 * with another player still in — the round may go on into a 联防 (server/match/unite.js planUnite: co-op only, ≥ 1 leaker
 * and ≥ 1 perfect player alive), after which the leaker's and the helpers' banners both come. A solo match shows at once.
 * @param {{ kind?: string } | null | undefined} over battleOverOf
 * @param {Pub | null | undefined} pub m.public @param {string|null|undefined} selfId the viewer's playerId
 */
export function holdsBattleEnd(over, pub, selfId) {
  if (!over || !isObj(pub)) return false;
  if (isSoloMatch(pub)) return false;
  return (Array.isArray(pub.players) ? pub.players : []).some((p) => isObj(p) && p.playerId !== selfId && p.alive !== false);
}

/**
 * The own battle's end announced at SETTLE (a held result, and the fallback above), in battleOverOf's
 * shape. The server's charge of this round (`losses` = m.public.roundLosses, every alive player's LP charge — a 联防's
 * redistribution included) decides when it holds the viewer: battleOverOf over all of them — the viewer charged →
 * 'miss' (REDUCE), nobody charged → 'perfect' (NOREDUCE), only another player charged → 'done' (NORMAL; maintainer
 * decision 2026-10-11, the client's GetBattleResultStatus). Else the result held at the own battle's end (`held`, as
 * is); else the round's kept count (`ownRoundLoss(cost)`) as the viewer's only loss.
 * @param {{ leaks?: number, cap?: number } | null | undefined} cost
 * @param {Record<string, number> | null} [losses] m.public.roundLosses
 * @param {string | null} [selfId] the viewer's playerId
 * @param {{ kind: string, lost: number, sfx: string } | null} [held]
 * @returns {{ kind: string, lost: number, sfx: string } | null} null: no battle seen
 */
export function settleBattleEnd(cost, losses = null, selfId = null, held = null) {
  if (!cost && !held) return null; // this round's battle never seen (not in the round, a reconnect landing on SETTLE)
  // the server's figures only when they name the viewer (`losses[me] == null` = no figure: Number(null) would read as 0)
  if (isObj(losses) && selfId != null && losses[selfId] != null && Number.isFinite(Number(losses[selfId]))) return battleOverOf(losses, selfId);
  if (held) return held;
  const lost = ownRoundLoss(cost);
  if (lost == null) return null;
  return battleOverOf({ self: lost }, 'self');
}

/**
 * The plain result box for an LP loss `loss` (a client without the round_result_dialog art): 「作战结束」 + 「全员无伤！」
 * (mint) at 0, else 「生命值减少 −N」 (red) — upstream PR #112's official words.
 * @param {number} loss
 * @returns {{ title: string, micro: string, tone: string, sub: string, duration: number }}
 */
export function roundResultBox(loss) {
  const n = Math.max(0, Math.trunc(Number(loss) || 0));
  return n === 0
    ? { title: t('作战结束'), micro: 'BATTLE OVER', tone: 'mint', sub: t('全员无伤！'), duration: RESULT_BOX_MS }
    : { title: t('作战结束'), micro: 'BATTLE OVER', tone: 'red', sub: t('生命值减少 −{n}', { n }), duration: RESULT_BOX_MS };
}

/** Label of the prep capsule ("休息一下" in the original). @param {string | null | undefined} phase */
export function prepCapsuleLabel(phase) {
  if (phase === PHASE.SP_DRAFT) return t('机变阶段');
  if (phase === PHASE.ASCENSION_PICK) return t('卡牌选择');
  if (phase === PHASE.ROUND_START) return t('回合开始');
  if (phase === PHASE.BATTLE_CHECK) return t('协议启动');
  if (phase === PHASE.SETTLE) return t('回合结算');
  return t('休息一下');
}

// ---- countdown -------------------------------------------------------------------------------------

/**
 * Countdown display state.
 * @param {number|null|undefined} deadline server epoch ms (0/null = untimed)
 * @param {number} now server-corrected epoch ms
 * @param {number} [total] total seconds of the phase (for the 5-bar gauge)
 * @param {number} [warnAt] seconds at/below which the digits turn orange
 * @returns {{ remain: number|null, warn: boolean, bars: number, text: string, frac: number }}
 */
export function countdownState(deadline, now, total, warnAt = 10) {
  if (!(Number.isFinite(deadline) && /** @type {number} */ (deadline) > 0) || !Number.isFinite(now)) {
    return { remain: null, warn: false, bars: 0, text: '--', frac: 0 };
  }
  const remain = Math.max(0, Math.ceil((/** @type {number} */ (deadline) - now) / 1000));
  const t = Number.isFinite(total) && /** @type {number} */ (total) > 0 ? total : null;
  const frac = t ? clamp(remain / t, 0, 1) : 1;
  const bars = remain === 0 ? 0 : t ? clamp(Math.ceil(frac * 5), 0, 5) : 5;
  return { remain, warn: remain <= warnAt, bars, text: String(Math.min(999, remain)).padStart(2, '0'), frac };
}

/**
 * The official warning time of a phase's countdown (s): at or below it the bar turns orange and the countdown cue plays
 * once (client AutoChessCountDownView.SetCountDownNum — ON_ACT1AUTOCHESS_COUNTDOWN when the view enters its emergency
 * state; maintainer decision 2026-10-14). The match steps take theirs from autoChessData.enterStepList `hintTime`
 * (config.timers: INFO_CHECK 5, BAND_CHECK 15, BATTLE_CHECK 0); every other phase from constData
 * hintTime{Normal,Special,Fight,Dot}Phase, all 10.
 * @param {Pub | null | undefined} pub m.public
 * @param {unknown} [config] data/config.json
 * @returns {number}
 */
export function countdownWarnAt(pub, config) {
  const timers = isObj(config) && isObj(config.timers) ? config.timers : {};
  const num = (/** @type {number} */ v) => (Number.isFinite(v) && v >= 0 ? v : null);
  switch (pub?.phase) {
    case PHASE.INFO_CHECK: return num(timers.infoCheckHint) ?? 5;
    case PHASE.BAND_DRAFT: return num(timers.bandDraftHint) ?? 15;
    case PHASE.BATTLE_CHECK: return num(timers.enterSteps?.find?.((/** @type {{ step?: string, hint?: number } | null | undefined} */ s) => s?.step === 'BATTLE_CHECK')?.hint) ?? 0;
    default: return 10;
  }
}

/**
 * Nominal length (s) of the current timed phase from data/config.json, or null when unknown/untimed.
 * @param {Pub | null | undefined} pub m.public
 * @param {Bag | null | undefined} config data/config.json
 * @param {string|null} [myId]
 */
export function phaseTotalSeconds(pub, config, myId = null) {
  if (!isObj(pub)) return null;
  const timers = isObj(config?.timers) ? config.timers : {};
  const mode = isObj(config?.modes) ? config.modes[pub.modeId] : null;
  const num = (/** @type {number} */ v) => (Number.isFinite(v) && v > 0 ? v : null);
  switch (pub.phase) {
    // the co-op briefing's guard (m.public.infoSeconds = timers.infoCheck × timerScale)
    case PHASE.INFO_CHECK: return num(pub.infoSeconds) ?? num(timers.infoCheck) ?? 45;
    // one countdown: the current turn's (m.public.draft.turnSeconds = timers.bandDraft × timerScale; user playtest #4 item 4)
    case PHASE.BAND_DRAFT: return num(pub.draft?.turnSeconds) ?? num(timers.bandDraft) ?? 50;
    case PHASE.DIY_CHOOSE: return num(pub.diyChoose?.seconds) ?? 30;
    case PHASE.BATTLE_CHECK: return num(timers.battleCheck) ?? 3;
    case PHASE.SP_DRAFT: {
      const sp = normalizeSp(pub.sp, pub.players);
      const first = !sp || sp.pickedCount === 0;
      return first ? (num(timers.spFirst) ?? 30) : (num(timers.spTurn) ?? 16);
    }
    // m.public.deadline is the latest end of the phase; the own step has its own (normalizePersonalChoice `total`)
    case PHASE.ASCENSION_PICK: return ASCENSION_PICK_SECONDS.enemyCard + ASCENSION_PICK_SECONDS.relic;
    // a custom match: the prep's own length (m.public.prepSeconds) and the round's source round (srcRound) in the config
    case PHASE.PREP: return num(pub.prepSeconds) ?? num(mode?.rounds?.[String(pub.srcRound ?? pub.round)]?.prepTime);
    case PHASE.COMBAT:
    case PHASE.UNITE: return num(mode?.rounds?.[String(pub.srcRound ?? pub.round)]?.combatTimeLimit);
    // 最终攻势 / 隐秘核心: m.public.deadline is the level's 120 s countdown (maxPlayTime; the battle goes on past it)
    case PHASE.FINAL_ASSAULT:
    case PHASE.HIDDEN_CORE: return bossLevelSeconds(pub, config);
    default: return null;
  }
}
