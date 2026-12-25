// server/match/configCheck.js — the keys of data/config.json the match engine reads (server/match/gamedata.js), each with
// the shape it must have. The data is their only source: no value is repeated in code, and a config without one is an
// error, never a default. tools/build-data.mjs checks every season's config with it before writing the file, GameData the
// one it is given.

/** @param {unknown} v */
const num = (v) => typeof v === 'number' && Number.isFinite(v) && v >= 0;
/** @param {unknown} v */
const count = (v) => Number.isInteger(v) && /** @type {number} */ (v) >= 0;
/** @param {unknown} v */
const posInt = (v) => count(v) && /** @type {number} */ (v) > 0;
/** @param {unknown} v */
const pos = (v) => num(v) && /** @type {number} */ (v) > 0;
/** @param {unknown} v */
const id = (v) => typeof v === 'string' && v !== '';
/** @param {unknown} v */
const ids = (v) => Array.isArray(v) && v.every(id);

/** The chess tiers (and the shop levels: a mode's maxShopLevel is one of them). */
const TIERS = [1, 2, 3, 4, 5, 6];

/** @typedef {readonly [path: string, ok: (v: unknown) => boolean]} Rule */

/** @type {readonly Rule[]} */
const CONFIG_RULES = [
  ...TIERS.flatMap((t) => /** @type {Rule[]} */ ([
    [`economy.chessPrice.${t}.normal`, num], [`economy.chessPrice.${t}.golden`, num],
    [`economy.chessSell.${t}.normal`, num], [`economy.chessSell.${t}.golden`, num],
    [`economy.poolCopies.${t}`, count],
  ])),
  ['economy.refreshPrice', num],
  ['economy.benchSize', posInt],
  ['economy.tempSize', posInt],
  ['economy.deployCap', posInt],
  ['economy.equipPerChess', posInt],
  ['economy.maxArtsPerRound', posInt],
  ['economy.goldenCopies', posInt],
  ['economy.mergeCount', posInt],
  ['economy.itemMergeCount', posInt],
  ['economy.leftoverFundsKeptByBands', ids],
  ['economy.defaultBandId', id],
  ['economy.defaultStartLp', posInt],
  ['economy.rewardOffer.count', posInt],
  ['economy.rewardOffer.tierOffset', Number.isInteger],
  ['economy.rewardOffer.maxTier', posInt],
  ['economy.rewardOffer.price', num],
  ['lpCapPerRound', posInt],
  ['bossOvertimeAfter', num],
  ['bossOvertimeDrainPerSec', num],
  ['hiddenCore.single', num],
  ['hiddenCore.multi', num],
  ['hiddenCore.minTeamLpExclusive', num],
  ['hiddenCore.difficulties', ids],
  ['dp.init', num],
  ['dp.perSec', num],
  ['dp.max', num],
  ['unite.maxHelpers', posInt],
  ['unite.templates.1', id],
  ['unite.templates.2', id],
  ['timers.battleCheck', pos],
  ['timers.spFirst', pos],
  ['timers.spTurn', pos],
  ['bandDraft.skipsPerPlayer', count],
  ['bandDraft.timeoutBandId', id],
  ['constants.singleReconnectTime', pos],
  ['eightPlayer.coopPoolMultiplier', pos],
  ['eightPlayer.itemPoolMultiplier', pos],
  ['eightPlayer.bossOvertimeDrainPerSec', num],
  ['eightPlayer.hiddenCoreMulti', num],
  ['eightPlayer.aliveFull', posInt],
  ['eightPlayer.spDraftCards', posInt],
  ['eightPlayer.unite.maxHelpers', posInt],
  ['eightPlayer.unite.wideFrom', posInt],
  ['eightPlayer.unite.wideTimePerHalf', pos],
];

/** @param {unknown} o @param {string} path */
const at = (o, path) => path.split('.').reduce((v, k) => (v && typeof v === 'object' && Object.hasOwn(v, k) ? /** @type {Record<string, unknown>} */ (v)[k] : undefined), o);

/**
 * What `config` lacks: one line per key that is missing or has another shape ([] = complete). Every mode needs its shop
 * (upgradePrices, shopSlots up to its maxShopLevel), its rounds up to the last (the hidden one included) with their combat
 * limit (a boss round, which has none, its level time) and prep time (null = untimed, single modes only) and its difficulty's ban counts; a season with the 确定自选编队 step its
 * length.
 * @param {unknown} config data/config.json
 * @returns {string[]}
 */
export function configProblems(config) {
  /** @type {string[]} */
  const out = [];
  /** @param {string} path @param {(v: unknown) => boolean} ok */
  const need = (path, ok) => {
    const v = at(config, path);
    if (!ok(v)) out.push(v === undefined ? `${path}: missing` : `${path}: ${JSON.stringify(v)}`);
  };
  for (const [path, ok] of CONFIG_RULES) need(path, ok);
  const steps = at(config, 'timers.enterSteps');
  if (at(config, 'economy.diyCharLimitForLevels') && Array.isArray(steps)) {
    const step = steps.find((s) => s?.step === 'CUSTOM_CHECK');
    if (step && !posInt(step.time)) out.push(`timers.enterSteps CUSTOM_CHECK time: ${JSON.stringify(step.time) ?? 'missing'}`);
  }
  const modes = at(config, 'modes');
  if (!modes || typeof modes !== 'object' || !Object.keys(modes).length) return [...out, 'modes: missing'];
  for (const modeId of Object.keys(modes)) {
    const m = `modes.${modeId}`;
    need(`${m}.lastRound`, posInt);
    const hidden = at(config, `${m}.hiddenRound`), last = posInt(hidden) ? hidden : at(config, `${m}.lastRound`);
    const single = at(config, `${m}.type`) === 'SINGLE';
    for (let r = 1; r <= (posInt(last) ? Number(last) : 0); r++) {
      need(`${m}.rounds.${r}.${at(config, `${m}.rounds.${r}.isBoss`) === true ? 'levelMaxPlayTime' : 'combatTimeLimit'}`, pos);
      need(`${m}.rounds.${r}.prepTime`, (v) => pos(v) || (single && v === null));
    }
    need(`${m}.maxShopLevel`, (v) => posInt(v) && /** @type {number} */ (v) <= TIERS.length);
    const levels = Number(at(config, `${m}.maxShopLevel`)) || 0;
    need(`${m}.upgradePrices`, (v) => Array.isArray(v) && v.length >= levels - 1 && v.every(num));
    for (let l = 1; l <= levels; l++) {
      need(`${m}.shopSlots.${l}.chess`, count);
      need(`${m}.shopSlots.${l}.item`, count);
    }
    need(`${m}.difficulty`, id);
    const difficulty = at(config, `${m}.difficulty`);
    if (id(difficulty)) {
      need(`bans.${difficulty}.core`, count);
      need(`bans.${difficulty}.addon`, count);
    }
  }
  return [...new Set(out)];
}

/**
 * Throw when `config` lacks a key the match engine reads (configProblems), naming all of them.
 * @param {unknown} config @param {string} where the config's name in the message
 */
export function assertConfig(config, where) {
  const problems = configProblems(config);
  if (problems.length) throw new Error(`${where}: ${problems.length} key(s) the match engine reads are missing or malformed (server/match/configCheck.js): ${problems.join('; ')}`);
}
