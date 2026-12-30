// ui/gameLogic/draft.js — 机变 and band-draft normalisation. Re-exported from ../gameLogic.js.

/** @import { Bag, Pub, PubPlayer } from './shared.js' */
import { isObj } from '../../../../shared/values.js';
import { PHASE } from '../../../../shared/constants.js';
import { ASCENSION_PICK_SECONDS, ascensionPickOf } from '../../../../shared/ascensionCards.js';
import { N_, t } from '../../../../shared/i18n.js';
import { sortedPlayers } from './shared.js';


// ---- 机变 / band draft normalisation ----------------------------------------------------------------------

/**
 * Normalise m.public.draft ({order, turn, picks, skips?}) — tolerant of index/playerId turns and
 * object/array picks.
 * @param {Bag | null | undefined} draft
 * @param {PubPlayer[]} [players]
 * @returns {{ order: string[], turnPid: string|null, picks: Map<string,string>, skipsLeft: Map<string, number>, done: boolean }}
 */
export function normalizeDraft(draft, players = []) {
  const ids = (Array.isArray(players) ? players : []).filter(isObj).map((p) => p.playerId);
  /** @type {string[]} */
  const order = Array.isArray(draft?.order) && draft.order.length ? draft.order.filter((/** @type {unknown} */ x) => typeof x === 'string') : ids;
  let turnPid = null;
  const turn = draft?.turn;
  if (typeof turn === 'string') turnPid = turn;
  else if (Number.isInteger(turn) && turn >= 0 && turn < order.length) turnPid = order[turn];
  const picks = new Map();
  const src = draft?.picks;
  if (Array.isArray(src)) {
    src.forEach((v, i) => {
      if (typeof v === 'string' && order[i]) picks.set(order[i], v);
      else if (isObj(v) && typeof v.playerId === 'string' && typeof v.bandId === 'string') picks.set(v.playerId, v.bandId);
    });
  } else if (isObj(src)) {
    for (const [k, v] of Object.entries(src)) if (typeof v === 'string' && v) picks.set(k, v);
  }
  const skipsLeft = new Map();
  const sk = draft?.skipsLeft ?? draft?.skips;
  if (isObj(sk)) for (const [k, v] of Object.entries(sk)) if (Number.isFinite(v)) skipsLeft.set(k, v);
  const done = order.length > 0 && order.every((pid) => picks.has(pid));
  return { order, turnPid, picks, skipsLeft, done };
}

/**
 * Normalise m.public.sp ({family, cards, turn, picks, order?}).
 * Cards: string ids or objects; picks: {playerId: cardIdx} | [{playerId, idx}] | card.takenBy.
 * @param {unknown} sp
 * @param {PubPlayer[]} [players]
 */
export function normalizeSp(sp, players = []) {
  if (!isObj(sp)) return null;
  const ids = (Array.isArray(players) ? players : []).filter(isObj).map((p) => p.playerId);
  const order = Array.isArray(sp.order) && sp.order.length ? sp.order.filter((x) => typeof x === 'string') : ids;
  // up to 12: an 8-player match draws 12 cards (GameData.spDraftCards), every other match 6 or fewer
  const cards = (Array.isArray(sp.cards) ? sp.cards : []).slice(0, 12).map((c, idx) => {
    /** @type {Bag} */
    const card = typeof c === 'string' ? { id: c } : isObj(c) ? { ...c } : {};
    return { ...card, idx, takenBy: typeof card.takenBy === 'string' ? card.takenBy : null };
  });
  const takenBy = new Map(); // idx → playerId
  const pickOf = new Map(); // playerId → idx
  const src = sp.picks;
  const add = (/** @type {unknown} */ pid, /** @type {number} */ idx) => {
    if (typeof pid !== 'string' || !Number.isInteger(idx) || idx < 0 || idx >= cards.length) return;
    takenBy.set(idx, pid);
    pickOf.set(pid, idx);
  };
  if (Array.isArray(src)) src.forEach((v, i) => { if (isObj(v)) add(v.playerId, v.idx); else if (Number.isInteger(v) && order[i]) add(order[i], v); });
  else if (isObj(src)) for (const [k, v] of Object.entries(src)) add(k, v);
  if (isObj(sp.taken)) for (const [k, v] of Object.entries(sp.taken)) add(v, Number(k));
  for (const c of cards) if (c.takenBy) add(c.takenBy, c.idx);
  for (const c of cards) c.takenBy = takenBy.get(c.idx) ?? null;
  let turnPid = null;
  if (typeof sp.turn === 'string') turnPid = sp.turn;
  else if (Number.isInteger(sp.turn) && sp.turn >= 0 && sp.turn < order.length) turnPid = order[sp.turn];
  return {
    family: typeof sp.family === 'string' ? sp.family : null,
    name: typeof sp.name === 'string' && sp.name ? sp.name : null,
    desc: typeof sp.desc === 'string' && sp.desc ? sp.desc : null,
    untimed: !!sp.untimed,
    cards, order, turnPid, pickOf, takenBy, pickedCount: pickOf.size,
  };
}

/**
 * The words of a 临界 pick's two steps, by the choice's `kind` (server/match/match/ascension.js): the screen's title and
 * request, the line under them, what the end of its time does without a pick (ascensionDefaultPick), the step's name — on the
 * step row and the folded button — and why 准备 waits.
 */
export const ASCENSION_STEPS = Object.freeze({
  enemyCard: Object.freeze({ n: 1, title: N_('敌人强化'), ask: N_('请选择一张敌人强化卡'), notice: N_('刻度越多的卡，之后可选的藏品越好'),
    timeout: N_('时间结束时选定左侧的卡'), name: N_('敌人强化卡'), wait: N_('请先选择敌人强化卡') }),
  relic: Object.freeze({ n: 2, title: N_('藏品'), ask: N_('请选择一件藏品'), notice: N_('效果持续到本局结束'),
    timeout: N_('时间结束时随机选定'), name: N_('藏品'), wait: N_('请先选择藏品') }),
});
/** The step of a choice `kind`, null for any other choice. @param {unknown} kind */
export const ascensionStep = (kind) => (kind === 'enemyCard' || kind === 'relic' ? ASCENSION_STEPS[kind] : null);

/** Why the enemy preview waits while a 临界 pick is open (as 准备 does), null otherwise. @param {{ family?: unknown } | null | undefined} choice normalizePersonalChoice's */
export const pickWait = (choice) => { const step = ascensionStep(choice?.family); return step && t(step.wait); };

/**
 * Adapt only the recipient's current choice — of the PREP, or a 临界 pick's step in its own phase (`deadline` and `total`:
 * its clock, 0 when untimed; `rerolls`: how often its relics may still be drawn again, null for the card step); never
 * write it into the public draft.
 * @param {Pub | null | undefined} pub @param {Bag | null | undefined} priv @param {string} myId
 */
export function normalizePersonalChoice(pub, priv, myId) {
  const choice = priv?.personalChoice;
  const step = ascensionStep(choice?.kind);
  if (pub?.phase !== (step ? PHASE.ASCENSION_PICK : PHASE.PREP) || !priv || priv.playerId !== myId || priv.alive === false
    || !choice || choice.round !== pub.round) return null;
  if (choice.kind === 'bandSkill') {
    // 规程's 更换指令 (server/match/match/bandSkill.js offerBandSkillChoice): cards of 指令, the source (投机骰子 — an item —
    // or the own strategy's 好多委托) and the 指令 it replaces (the taken one, else the own strategy's)
    const bs = isObj(priv.bandSkill) ? priv.bandSkill : null;
    return {
      ...normalizeSp({ family: 'command', name: t('更换指令'), desc: t('请选择一项指令'),
        cards: choice.cards, turn: myId, order: [myId], picks: {} }),
      id: choice.id,
      command: {
        sourceItemId: typeof choice.sourceItemId === 'string' ? choice.sourceItemId : null,
        ownBandId: typeof priv.bandId === 'string' ? priv.bandId : null,
        currentBandId: (typeof bs?.commandBandId === 'string' && bs.commandBandId) || (typeof priv.bandId === 'string' ? priv.bandId : null),
        currentStage: Number.isInteger(bs?.stage) ? /** @type {Bag} */ (bs).stage : null,
      },
    };
  }
  if (step) {
    // a 临界 pick: the enemy card, then the relic of its grade — `taken` is the card the relic follows
    return {
      ...normalizeSp({ family: choice.kind, name: t(step.title), desc: t(step.ask), cards: choice.cards, turn: myId, order: [myId], picks: {} }),
      id: choice.id,
      deadline: Number(choice.deadline) || 0,
      total: ASCENSION_PICK_SECONDS[/** @type {'enemyCard' | 'relic'} */ (choice.kind)],
      taken: choice.kind === 'relic' && Array.isArray(priv.enemyCards) ? priv.enemyCards.at(-1) ?? null : null,
      rerolls: choice.kind === 'relic' && Number.isInteger(choice.rerolls) ? choice.rerolls : null,
    };
  }
  return {
    ...normalizeSp({ family: 'bounty', name: t('教鞭：战术特训'), desc: t('请选择一项战术特训'),
      cards: choice.cards, turn: myId, order: [myId], picks: {} }),
    id: choice.id,
  };
}

/**
 * The 临界 picks once the own two steps are done and a teammate still chooses, null otherwise: the card and the relic taken
 * this round (`cards`, as normalizePersonalChoice's) and the players still in, each with the step it is at (null: done).
 * `priv` says the own pick is done: the own row of m.public comes later.
 * @param {Pub | null | undefined} pub @param {Bag | null | undefined} priv @param {string} myId
 */
export function normalizePicksDone(pub, priv, myId) {
  const pick = pub?.phase === PHASE.ASCENSION_PICK ? ascensionPickOf(Number(pub.round)) : 0;
  if (!pick || !priv || priv.playerId !== myId || priv.alive === false || priv.personalChoice) return null;
  const own = (/** @type {unknown} */ ids) => (Array.isArray(ids) && ids.length >= pick ? ids.at(-1) : null);
  const card = own(priv.enemyCards), relic = own(priv.relics);
  if (!card) return null;
  const players = sortedPlayers(pub).filter((p) => p.alive !== false && p.status !== 'left')
    .map((p) => ({ playerId: p.playerId, name: p.name, step: p.playerId === myId ? null : ascensionStep(p.choosing) }));
  if (!players.some((p) => p.step)) return null;
  const cards = [{ idx: 0, kind: 'enemyCard', id: card }, ...(relic ? [{ idx: 1, kind: 'relic', id: relic }] : [])];
  return { id: `picks-done.${pub?.round}`, family: 'picksDone', cards, players };
}

// ---- 规程's 确定自选编队 (screens/diyChoose.js; server/match/match/diyChoose.js) ----------------------------------------

/** The tier of an official 自选 slot id (chess_char_<tier>_diy<n>_a), or null. @param {unknown} id */
export function diySlotTier(id) {
  const n = Number(/^chess_char_(\d+)_diy/.exec(typeof id === 'string' ? id : '')?.[1]);
  return Number.isInteger(n) ? n : null;
}

/**
 * Whether the season's start has 确定自选编队 (config.timers.enterSteps CUSTOM_CHECK: 规程, and 盟约 since 2026-11-19): its 自选预设 is picked
 * there, not in the strategy draft (maintainer decision 2026-11-13). @param {Bag | null | undefined} config the season's config.json
 */
export function hasDiyChooseStep(config) {
  const steps = Array.isArray(config?.timers?.enterSteps) ? config.timers.enterSteps : [];
  return steps.some((/** @type {unknown} */ s) => isObj(s) && s.step === 'CUSTOM_CHECK');
}

/**
 * How many start steps a match of the season has before 协议启动: config.timers.enterSteps without BATTLE_CHECK — 3 in
 * both seasons (确认本局信息, 选择策略, CUSTOM_CHECK 确定自选编队: 盟约's data gains the last, maintainer decision
 * 2026-11-19). 2 when the list is absent. The step headers' 「n/…」.
 * @param {Bag | null | undefined} config the season's config.json
 */
export function startStepCount(config) {
  const steps = Array.isArray(config?.timers?.enterSteps) ? config.timers.enterSteps : null;
  const n = steps ? steps.filter((/** @type {unknown} */ s) => isObj(s) && typeof s.step === 'string' && s.step !== 'BATTLE_CHECK').length : 0;
  return n > 0 ? n : 2;
}

/**
 * The tier rows of 确定自选编队 (m.private.diyChoose { lineup, chosen, ready, perTier }): one per tier with a limit, in
 * tier order (5, 6 — the official screen's Ⅴ row above Ⅵ), each with its 自选编队 slots in lineup order, whether each is
 * chosen or out this match (`isOff`: all its bonds are off — the server leaves such a piece out of the shop, so the card
 * is 本局禁用 and cannot be chosen), and the count against the limit.
 * @param {Bag | null | undefined} view m.private.diyChoose
 * @param {string[]} [chosen] the chosen slots (default the view's)
 * @param {(slotId: string, pick: Bag) => boolean} [isOff]
 * @returns {Array<{ tier: number, limit: number, count: number, slots: Array<{ slotId: string, pick: Bag, chosen: boolean, off: boolean }> }>}
 */
export function diyChooseRows(view, chosen = view?.chosen, isOff = () => false) {
  const per = isObj(view?.perTier) ? view.perTier : {};
  const lineup = isObj(view?.lineup) ? view.lineup : {};
  const on = new Set(Array.isArray(chosen) ? chosen : []);
  return Object.keys(per).map(Number).filter((tier) => Number.isInteger(tier) && Number(per[tier]) > 0).sort((a, b) => a - b).map((tier) => {
    const slots = Object.keys(lineup).filter((id) => diySlotTier(id) === tier && isObj(lineup[id]))
      .map((slotId) => ({ slotId, pick: lineup[slotId], chosen: on.has(slotId), off: !!isOff(slotId, lineup[slotId]) }));
    return { tier, limit: Number(per[tier]), count: slots.filter((s) => s.chosen).length, slots };
  });
}

/**
 * A tap on a 确定自选编队 card: the chosen slots after it, in the order they were chosen. A chosen card leaves the choice;
 * another joins it, and when its tier is already at the limit the tier's earliest choice makes room (maintainer
 * decision 2026-11-11 [ASSUMED·화면: the official screens show no tap on a full tier]).
 * @param {string[]} order the chosen slots, earliest first
 * @param {string} slotId
 * @param {Record<number, number>} perTier
 * @returns {string[]}
 */
export function toggleDiyChoice(order, slotId, perTier) {
  const cur = (Array.isArray(order) ? order : []).filter((id) => typeof id === 'string');
  if (cur.includes(slotId)) return cur.filter((id) => id !== slotId);
  const tier = diySlotTier(slotId);
  const limit = Number(isObj(perTier) ? perTier[/** @type {number} */ (tier)] : 0) || 0;
  if (limit <= 0) return cur;
  const same = cur.filter((id) => diySlotTier(id) === tier);
  const drop = new Set(same.slice(0, Math.max(0, same.length - limit + 1)));
  return [...cur.filter((id) => !drop.has(id)), slotId];
}

/**
 * The choice the 确定自选编队 screen shows once none of its g.diyChoose requests is on the wire: the server's (`srv`,
 * m.private diyChoose.chosen — what the match fields), kept in the screen's tap order where the two agree so a full tier
 * still drops its earliest choice; the server's slots the taps lack follow in lineup order. A request that failed
 * (offline, timed out, refused) thus never leaves a card shown as chosen that the server does not hold (a player report
 * of 2026-11-20: chosen on the screen, no 自选 operator in the match). Returns `order` itself when it already holds the
 * same slots (no re-render).
 * @param {string[]} order the screen's choice, earliest first
 * @param {string[]} srv the server's chosen slots (lineup order)
 * @returns {string[]}
 */
export function settleDiyChoice(order, srv) {
  const cur = Array.isArray(order) ? order : [];
  const held = (Array.isArray(srv) ? srv : []).filter((id) => typeof id === 'string');
  if (cur.length === held.length && cur.every((id) => held.includes(id))) return cur;
  const kept = cur.filter((id) => held.includes(id));
  return [...kept, ...held.filter((id) => !kept.includes(id))];
}
