// Mock harness for the in-match UI (see game-mock.html). Fabricates a 4-player co-op match from the real
// data files and answers `g.*` intents with a small in-browser mock server (buy / sell / move / equip /
// refresh / freeze / level / ready / reward / choice / band …), so drag & drop and every button can be
// exercised. Combat phases stream b.snap / b.ev at 20 Hz through net._emit like the real socket.

import '/js/ui/compat.js';
import { render } from '/vendor/preact.module.js';
import { installDeviceSupport } from '/js/ui/device.js';
import { html, UiHosts } from '/js/ui/components.js';
import { ToastHost, toast } from '/js/ui/toasts.js';
import { ConnectionBanner } from '/js/ui/connBanner.js';
import { GuideHost } from '/js/ui/guide.js';
import { GameScreen } from '/js/screens/game.js';
import { store, emptyMatch, selectRoute } from '/js/store.js';
import { net, NetError } from '/js/net.js';
import { data } from '/js/data.js';
import { installAudio } from '/js/audio.js';
import { settingsStore, updateSettings } from '/js/ui/settings.js';
import { awayStore } from '/js/ui/matchChrome.js';
import { GAME_FILES } from '/js/ui/gameComponents.js';
import { initLang } from '/js/ui/lang.js';
import { PHASE, GEO } from '/shared/constants.js';
import { bondsOff } from '/shared/seasons.js';
import { ENEMY_CARDS, ASCENSION_PICKS, ASCENSION_RELIC_REROLLS, enemyCard } from '/shared/ascensionCards.js';
import { ASCENSION_RELICS, ascensionRelic } from '/shared/ascensionRelics.js';
import { battleRunner } from '/js/battle/runner.js';

const params = new URLSearchParams(location.search);
const SHOT = params.get('shot') === '1';
const VARIANTS = new Set((params.get('variant') || '').split(',').filter(Boolean));
// ?season=act3autochess reads that season's data (its stages: ?stage=act3autochess_m01); ?bandSkill=<bandId> gives the own
// player that strategy and its active 指令 (ui/bandSkill.js), answered by the g.bandSkill mock below — or, for a strategy
// without one, its passive portrait with a sample progress (?bandStage=<i> shows that stage)
const SEASON = params.get('season') || null;
const BAND_SKILL = params.get('bandSkill') || null;
const COMMAND = Number.parseInt(params.get('command') ?? '', 10) || 0; // ?command=<n>: a 更换指令 choice of n 指令 open at the start
const ASC = (params.get('asc') || '').split(',').filter(Boolean); // ?asc=<ids>: a 临界 pick of these cards / relics open (mockAscensionPick)
const TOOK = params.get('took');
let ASC_REROLLS = params.has('rerolled') ? 0 : ASCENSION_RELIC_REROLLS; // &rerolled=1: the relics were drawn again already
const CARD = params.get('card'); // with ?held: the own card (an id of shared/ascensionCards.js) in place of the first of MOCK_HELD
const HELD = params.get('held'); // ?held=1: a 临界 match at round 11, every player holding a card and three relics (mockAscensionHeld); 8 = an 8-player room
// ?relics=<ids>: the own player holds these 临界 relics (m.private.relics and their public row); with one that counts as a
// member of a bond (shared/ascensionRelics.js `bond`) the board holds exactly one real member of that bond, so the
// bond's entry carries `relic` (computeBonds) and its popup shows the relic row: ?relics=rogue_1_relic_a20,rogue_1_relic_a21
const RELICS = (params.get('relics') || '').split(',').filter((id) => ascensionRelic(id));
const STAGE_ID = params.get('stage') || (SEASON === 'act3autochess' ? 'act3autochess_m01' : 'act2autochess_m01'); // local patch: ?stage= (e.g. a desert stage)
// ?theme=ac_n_iron: the official UI theme (settings.uiTheme; it shows in a 规程 room: ?season=act3autochess), ?themeMotion=0
// still (ui/prefab/, docs/rules/ui.md 「우르수스 단결단 테마 HUD」)
if (params.has('theme')) updateSettings({ uiTheme: params.get('theme') || '', themeMotion: params.get('themeMotion') !== '0' });
// ?seatTheme=ac_n_iron: the teammate Doctor·B (p3) wears that theme (m.public players[].theme — their bond discs in the
// 队员信息 dialog, their strip and bond dialog)
const SEAT_THEME = params.get('seatTheme') || '';

// ---- deterministic rng ----------------------------------------------------------------------------------
let seed = 20260927;
const rnd = () => { seed = (seed * 1664525 + 1013904223) >>> 0; return seed / 2 ** 32; };
const pick = (arr) => arr[Math.floor(rnd() * arr.length)];
const shuffle = (arr) => { const a = [...arr]; for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(rnd() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };

const ME = 'p1';
const PLAYERS = [
  { playerId: 'p1', seat: 0, name: '凯尔希', isBot: false, bandId: 'band_bldsk' },
  { playerId: 'ai_2', seat: 1, name: 'AI·华法琳', isBot: true, bandId: 'band_sarkazb' },
  { playerId: 'p3', seat: 2, name: 'Doctor·B', isBot: false, bandId: 'band_amiya' },
  { playerId: 'p4', seat: 3, name: '灰烬', isBot: false, bandId: 'band_amedic' },
];

let uidSeq = 100;
const nextUid = () => ++uidSeq;
let S = null; // mock server state

// ---- builders ------------------------------------------------------------------------------------------------
function visibleChess(tier) {
  return data.list('chess').filter((c) => c.visible && !c.isGolden && (!tier || c.tier === tier));
}
function shopItems() { return data.list('items').filter((i) => !i.isGolden && i.itemType === 'EQUIP' && !i.hideInShop); }

function makeSlot(level) {
  const tier = Math.max(1, Math.min(level, 1 + Math.floor(rnd() * level)));
  const c = pick(visibleChess(tier));
  const base = c.price;
  const r = rnd();
  const price = r < 0.15 ? Math.max(1, base - 1) : r > 0.9 ? base + 1 : base;
  return { kind: 'chess', id: c.chessId, price, basePrice: base, sold: false };
}
function makeItemSlot() {
  const it = pick(shopItems());
  return { kind: 'item', id: it.id, price: it.price, basePrice: it.price, sold: false };
}
function chessPiece(c, golden = false) {
  const id = golden ? (c.goldenId || c.chessId) : c.chessId;
  return { uid: nextUid(), kind: 'chess', id, golden, tier: c.tier, items: [] };
}
function itemPiece(it) { return { uid: nextUid(), kind: 'item', id: it.id, golden: !!it.isGolden, tier: it.tier }; }

// the mock server's bond counts: BOARD distinct members, plus 调和 (maniShip) like server/match/bondsMeta.js — a 调和
// operator on the board adds 1 to every core bond that has a member and marks the entry `harmony: 1` (the server sends it);
// the mode's inactive bonds (标准) are left out, as the server does. 临界's relics the same way (`relicMembers` there): the
// held relics' `members` are added to their bond's count while it has a real member, the entry marked `relic: n`
function computeBonds(priv) {
  const counts = new Map();
  const seen = new Set();
  const inactive = new Set(data.get('config')?.modes?.[S?.pub?.modeId]?.inactiveBondIds || []);
  for (const p of priv.board) {
    if (p.kind !== 'chess') continue;
    const c = data.lookup('chess', p.id);
    const base = c?.baseId || p.id;
    if (seen.has(base)) continue;
    seen.add(base);
    for (const b of c?.bonds || []) if (!inactive.has(b)) counts.set(b, (counts.get(b) || 0) + 1);
  }
  const harmony = counts.get('maniShip') > 0;
  const relicMembers = new Map();
  for (const r of (priv.relics || []).map(ascensionRelic)) if (r?.bond) relicMembers.set(r.bond, (relicMembers.get(r.bond) || 0) + r.values.members);
  const out = [];
  for (const [bondId, raw] of counts) {
    const b = data.lookup('bonds', bondId);
    const plus = harmony && b?.isCore ? 1 : 0;
    const relic = relicMembers.get(bondId) || 0;
    const count = raw + plus + relic;
    const thresholds = b?.thresholds || [2];
    let tier = 0;
    for (const t of thresholds) if (count >= t) tier++;
    const layers = S?.layers?.[bondId] ?? (tier ? Math.floor(rnd() * 40) + 4 : Math.floor(rnd() * 6));
    if (S) S.layers[bondId] = layers;
    out.push({ bondId, count, active: tier > 0, tier, layers, ...(plus ? { harmony: plus } : {}), ...(relic ? { relic } : {}), thresholds, countsHand: !!b?.countsHand });
  }
  // ?variant=idlebond: a bond whose members all left the board but whose layers stay (0/N, inactive, no lit segment) —
  // with 9 layers it leads the inactive bonds of the strip
  if (VARIANTS.has('idlebond')) {
    const b = data.list('bonds').find((x) => !counts.has(x.bondId) && !inactive.has(x.bondId) && (x.thresholds?.[0] ?? 0) >= 3);
    if (b) out.push({ bondId: b.bondId, count: 0, active: false, tier: 0, layers: 9, thresholds: b.thresholds, countsHand: !!b.countsHand });
  }
  return out.sort((a, b) => (b.active - a.active) || (b.layers - a.layers));
}

function refreshPrivate() {
  const p = S.priv;
  p.deployCount = p.board.filter((x) => x.kind === 'chess').length;
  p.bonds = computeBonds(p);
  p.canReady = !p.personalChoice && !p.temp.some(Boolean);
  const upg = [5, 8, 11, 12, 13];
  p.shop.maxLevel = 6;
  if (p.shop.upgradePrice == null) p.shop.upgradePrice = upg[p.shop.level - 1] ?? 0;
  p.shop.refreshPrice = p.shop.freeRefreshes > 0 ? 0 : 1;
  store.patch('match', { private: JSON.parse(JSON.stringify(p)) });
  const me = S.pub.players.find((x) => x.playerId === ME);
  if (me) { me.bonds = p.bonds; me.boardCount = p.deployCount; me.lp = p.lp; me.ready = p.ready; if (S.pub.phase === PHASE.PREP) me.status = p.ready ? 'ready' : 'acting'; }
  pushPublic();
}
function pushPublic() {
  S.pub.serverNow = Date.now();
  store.patch('match', { public: JSON.parse(JSON.stringify(S.pub)) });
}

/** m.private.bandSkill as server/match/match/bandSkill.js bandSkillView builds it, from the strategy's first ACTIVE stage. */
function mockBandSkill(bandId, st) {
  const rec = data.lookupRaw('bands', bandId);
  const stages = Array.isArray(rec?.skills) ? rec.skills : [];
  // the strategy's bond direction switches (server _bandBondSwaps; the mock takes every one the table names)
  const bondSwaps = {};
  for (const sk of stages) for (const b of sk?.buffs || []) {
    if (b?.key !== 'auto_chess_effect_replace') continue;
    for (const [from, to] of Object.entries(b.bbStr || {})) { const bond = data.list('bonds').find((x) => x.effectId === from); if (bond) bondSwaps[bond.bondId] ??= to; }
  }
  // the progress a stage shows (server content/bands/progress.js): a fixed sample — ?bandStage=<i> picks the stage
  const sample = (p) => (p ? { value: Math.max(0, Math.min(p, 2)), target: p } : null);
  const pick = Number.parseInt(params.get('bandStage') ?? '', 10);
  if (!stages.some((x) => x && x.type === 'ACTIVE') || Number.isInteger(pick)) {
    const j = Number.isInteger(pick) ? Math.max(0, Math.min(stages.length - 1, pick)) : 0;
    const sg = stages[j];
    if (!sg) return null;
    const bb = (sg.buffs || []).map((b) => b?.bb || {}).find((x) => x.count || x.max_count || x.refresh_count || x.n) || {};
    const target = Number(bb.max_count || bb.refresh_count || bb.count || bb.n) || null;
    const u = sg.next?.unlockParams || [];
    const unlockTarget = Number(sg.next?.unlockType === 'band_skill_load_by_bond_act_count' ? u[1] : u[0]) || null;
    if (sg.type !== 'ACTIVE') {
      return { stage: j, stageCount: stages.length, effectId: sg.effectId, type: sg.type || 'PASSIVE', target: null, cost: 0, avail: { type: 'DEFAULT', count: 0 },
        usesLeft: null, cooldown: 0, usable: false, blocked: sg.type === 'PASSIVE' ? 'passive' : 'mock', showTag: sg.showTag ?? null,
        tag: sg.showTag === 'value_target' ? sample(target) : null, unlock: unlockTarget ? { value: Math.round(unlockTarget * 0.4), target: unlockTarget } : null,
        bondSwaps, marks: [], chests: [] };
    }
  }
  const i = Number.isInteger(pick) ? Math.max(0, Math.min(stages.length - 1, pick)) : Math.max(0, stages.findIndex((x) => x && x.type === 'ACTIVE'));
  const stage = stages[i];
  if (!stage) return null;
  const avail = stage.avail || { type: 'DEFAULT', count: 0 };
  const usesLeft = avail.type === 'ROUND_RESET' || avail.type === 'ALL_LIMIT' ? Math.max(0, avail.count - st.used) : null;
  const cooldown = avail.type === 'COOLDOWN' ? Math.max(0, st.round) : 0;
  const cost = Number(stage.cost) || 0;
  const usable = usesLeft !== 0 && cooldown === 0 && cost <= (S?.priv?.funds ?? 13) && !(S?.priv?.ready);
  return { stage: i, stageCount: stages.length, effectId: stage.effectId, type: stage.type, target: { type: stage.target?.type || 'NO_TARGET', filter: stage.target?.filter ?? null },
    cost, avail: { type: avail.type, count: avail.count }, usesLeft, cooldown, usable, blocked: usable ? null : 'mock',
    showTag: stage.showTag ?? null, tag: null, unlock: stage.next ? { value: 0, target: Number(stage.next.unlockParams?.[0]) || 1 } : null, bondSwaps, marks: [], chests: [] };
}

/** m.private.bandSkill of the 指令 in use: the taken strategy's (更换指令) carries commandBandId (server bandSkillView). */
function mockCommandView(bandId, st) {
  const v = mockBandSkill(bandId, st);
  return v && S?.commandBandId ? { ...v, commandBandId: S.commandBandId } : v;
}

/**
 * A 更换指令 choice as server/match/match/bandSkill.js offerBandSkillChoice + bandCommandCard show it: n strategies with
 * an ACTIVE stage (not the current 指令's), each card the strategy's first ACTIVE stage.
 */
function mockCommandChoice(priv, n, round) {
  const current = S?.commandBandId || priv.bandId;
  const pool = data.list('bands').filter((b) => b.bandId !== current && Array.isArray(b.skills) && b.skills.some((x) => x && x.type === 'ACTIVE'));
  const cards = shuffle(pool).slice(0, Math.max(1, Math.min(3, n))).map((b) => {
    const i = Math.max(0, b.skills.findIndex((x) => x && x.type === 'ACTIVE'));
    const sg = b.skills[i];
    return { kind: 'bandSkill', id: sg.effectId ?? b.bandId, bandId: b.bandId, bandName: b.name ?? null, iconId: b.iconId ?? null, name: sg.name ?? '', desc: sg.desc ?? '',
      descRaw: sg.descRaw ?? null, stage: i, stageCount: b.skills.length, type: sg.type, cost: Number(sg.cost) || 0 };
  });
  return { id: `mock.choice.${nextUid()}`, round, kind: 'bandSkill', choiceEvent: 'skill_change_1', sourceItemId: 'chess_item_5_06_e_a', sourceBandId: null, cards };
}

/**
 * A 临界 pick as server/match/match/ascension.js opens it (?asc=<enemy card or relic ids>[&took=<the card taken before>]): the
 * match is a 临界 one before the prep of the card's round (phase=ASCENSION_PICK), two teammates still choose; g.choice
 * takes a card and goes on to three relics of its grade. ?picked=1 with the card in `took`: both taken, asc's first the relic.
 */
function mockAscensionPick(priv, pub) {
  const kind = enemyCard(ASC[0]) ? 'enemyCard' : 'relic';
  const took = kind === 'relic' ? enemyCard(TOOK) : null;
  pub.round = ASCENSION_PICKS[(took || enemyCard(ASC[0]) || { pick: 1 }).pick - 1].round;
  pub.difficulty = 'ABYSS';
  priv.enemyCards = took ? [took.id] : [];
  priv.relics = [];
  priv.personalChoice = ascensionChoice(kind, ASC.map((id) => enemyCard(id) || ascensionRelic(id)), pub.round);
  priv.canReady = false;
  priv.personalChoice.deadline = Date.now() + 20000;
  if (params.has('picked')) { // with what the picks before took: one card and one relic each
    const before = ASCENSION_PICKS.slice(0, took.pick - 1);
    priv.enemyCards = [...before.map((_, i) => ENEMY_CARDS.find((c) => c.pick === i + 1).id), took.id];
    priv.relics = [...ASCENSION_RELICS.filter((r) => r.id !== ASC[0]).slice(0, before.length).map((r) => r.id), ASC[0]];
    priv.personalChoice = null;
  }
  pub.players.forEach((p, i) => { p.ready = false; p.status = i === 1 || i === 2 ? 'deciding' : 'ready'; if (i === 1 || i === 2) p.choosing = i === 1 ? 'relic' : 'enemyCard'; });
}
/**
 * A 临界 match in its last card's rounds (?held=1 | 8): what every player holds, as Match.ascensionView sends it — the own
 * in m.private, everybody's in the rows of m.public; `relicNow` of the relics that add up.
 */
const MOCK_HELD = [
  ['asc3_2_delay', ['rogue_3_relic_fight_29', 'rogue_1_relic_q27', 'rogue_6_relic_artifact_7'],
    { rogue_3_relic_fight_29: { stat: 'aspd', value: 45, n: 3, max: 5 }, rogue_1_relic_q27: { stat: 'aspd', value: 15 }, rogue_6_relic_artifact_7: { stat: 'atk', value: 0.374 } }],
  ['asc3_1_sentinel_add', ['rogue_1_relic_a20', 'rogue_5_relic_legacy_162', 'rogue_1_relic_a23'], { rogue_5_relic_legacy_162: { stat: 'atkFinal', value: 0.16 } }],
  ['asc3_3_count', ['rogue_1_relic_a08', 'rogue_2_relic_fight_158', 'rogue_3_relic_fight_8'], { rogue_2_relic_fight_158: { stat: 'atkDef', value: 1 } }],
  ['asc3_1_defUp', ['rogue_1_relic_r30', 'rogue_1_relic_q35'], { rogue_1_relic_q35: { used: true } }],
];
function mockAscensionHeld(priv, pub) {
  pub.round = 11;
  pub.difficulty = 'ABYSS';
  if (HELD === '8') pub.players.push(...pub.players.slice(0, 4).map((p, i) => ({ ...p, playerId: `x${i}`, seat: 4 + i })));
  pub.players.forEach((p, i) => { const [card, relics, relicNow] = MOCK_HELD[i % MOCK_HELD.length]; Object.assign(p, { enemyCards: [card], relics, relicNow }); });
  const own = pub.players.find((p) => p.playerId === priv.playerId) || pub.players[0];
  if (enemyCard(CARD)) own.enemyCards = [CARD];
  Object.assign(priv, { enemyCards: own.enemyCards, relics: own.relics, relicNow: own.relicNow });
  // the preview as waves.js previewOf marks it for the own card: a 赋予 card on the elites, a 来袭 one adding its enemy,
  // 「增援」 one unit a group, any other card putting the round's elite in a group's place
  const rule = enemyCard(own.enemyCards[0]).rule;
  if (rule.kind === 'grant') for (const e of priv.nextEnemies) { if (e.elite) e.grant = own.enemyCards[0]; }
  else if (rule.kind === 'raid') priv.nextEnemies.push({ enemyKey: rule.enemy, count: rule.count, gate: 'lower', t: 9, fly: false, elite: false, boss: false, source: 'wave', tag: null, added: rule.count });
  else if (rule.kind === 'count') for (const e of priv.nextEnemies) { if (!e.elite) e.added = 1; }
  else Object.assign(priv.nextEnemies.find((e) => !e.elite), { swapped: true });
}
/**
 * The settlement of that match (?held with phase=RESULT): what every player took at each pick, as m.result players[]
 * carry it ({ id, round }) — the last player was eliminated before the third pick.
 */
const MOCK_TAKEN = [
  [['asc1_2_upgrade', 'asc2_1_sentinel_add', 'asc3_2_delay'], ['rogue_1_relic_q27', 'rogue_1_relic_a20', 'rogue_3_relic_fight_29']],
  [['asc1_2_count', 'asc2_2_upgrade', 'asc3_1_sentinel_add'], ['rogue_5_relic_legacy_162', 'rogue_1_relic_a08', 'rogue_1_relic_a23']],
  [['asc1_1_herald_add', 'asc2_3_delay', 'asc3_3_count'], ['rogue_1_relic_r30', 'rogue_2_relic_fight_158', 'rogue_6_relic_fight_12']],
  [['asc1_1_stealth', 'asc2_3_sentinel_swap'], ['rogue_1_relic_a26', 'rogue_1_relic_q16']],
];
const mockTaken = (i) => {
  const [cards, relics] = MOCK_TAKEN[i % MOCK_TAKEN.length];
  const at = (ids) => ids.map((id, k) => ({ id, round: ASCENSION_PICKS[k].round }));
  return { enemyCards: at(cards), relics: at(relics) };
};
const ascensionChoice = (kind, records, round) => ({ id: `mock.choice.${nextUid()}`, round, kind, choiceEvent: null, sourceItemId: null,
  ...(kind === 'relic' ? { rerolls: ASC_REROLLS } : {}), cards: records.map(({ id, grade, name }) => ({ kind, id, grade, name })) });

function buildState() {
  uidSeq = 100;
  seed = 20260927;
  const stage = data.lookup('stages', STAGE_ID);
  const melee = stage.deployTiles.normal.melee.slice();
  const ranged = stage.deployTiles.normal.rangedOnly.slice();
  const bonds = data.list('bonds');
  const core = shuffle(bonds.filter((b) => b.isCore && b.weight > 0)).slice(0, 3).map((b) => b.bondId);
  const addon = shuffle(bonds.filter((b) => !b.isCore && b.weight > 0)).slice(0, 4).map((b) => b.bondId);
  const disabled = new Set([...core, ...addon]);
  const banned = visibleChess().filter((c) => c.bonds.length && c.bonds.every((b) => disabled.has(b))).map((c) => c.chessId);
  const pool = visibleChess().filter((c) => !banned.includes(c.chessId));

  // board: 7 units on legal tiles
  const board = [];
  const used = new Set();
  const preferBond = pool.filter((c) => c.bonds.includes('yanShip') || c.bonds.includes('preciShip'));
  const lineup = shuffle(preferBond).slice(0, 5).concat(shuffle(pool).slice(0, 4));
  for (const c of lineup) {
    if (board.length >= 7) break;
    const tiles = c.position === 'MELEE' ? melee : [...ranged, ...melee];
    const t = tiles.find((x) => !used.has(`${x[0]},${x[1]}`));
    if (!t) continue;
    used.add(`${t[0]},${t[1]}`);
    const golden = board.length === 1;
    const piece = { ...chessPiece(c, golden), row: t[0], col: t[1] };
    if (board.length === 0) piece.items = [{ uid: nextUid(), id: shopItems()[3].id }, { uid: nextUid(), id: shopItems()[9].id }];
    if (board.length === 2) piece.items = [{ uid: nextUid(), id: shopItems()[5].id }];
    board.push(piece);
  }
  const hand = new Array(GEO.HAND_SIZE).fill(null);
  const hc = shuffle(pool).slice(0, 5);
  hand[9] = chessPiece(hc[0]);
  hand[8] = chessPiece(hc[1]);
  hand[7] = chessPiece(board[3] ? data.lookup('chess', board[3].id) : hc[2]); // a merge pair
  hand[6] = chessPiece(hc[3], true);
  hand[5] = itemPiece(shopItems()[12]);
  hand[4] = itemPiece(shopItems()[20]);
  const tokenOwner = data.list('tokens').find((t) => t.tokenId === 'token_10028_vigil_wolf');
  if (tokenOwner) hand[3] = { uid: nextUid(), kind: 'token', id: tokenOwner.tokenId, golden: false, count: 2 };
  const temp = new Array(GEO.TEMP_SIZE).fill(null);
  if (VARIANTS.has('temp')) { temp[0] = chessPiece(hc[4]); temp[1] = itemPiece(shopItems()[2]); }

  const level = 4;
  const slots = [];
  for (let i = 0; i < 5; i++) slots.push(makeSlot(level));
  slots[2].sold = true;
  // make one card complete a merge
  if (board[4]) { const c4 = data.lookup('chess', board[4].id); slots[0] = { kind: 'chess', id: c4.chessId, price: c4.price, basePrice: c4.price, sold: false }; hand[2] = chessPiece(c4); }
  slots.push(makeItemSlot());

  const enemies = data.list('enemies');
  const byRank = (r) => enemies.filter((e) => e.rank === r && !e.key.includes('template'));
  // m.private.nextEnemies (server/match/waves.js previewOf): one entry per spawn action, in spawn order
  const flyOf = (e) => e.stats?.motion === 'FLY' || !!e.isFlyEnemy;
  const nextEnemies = [
    ...shuffle(byRank('NORMAL')).slice(0, 4).map((e, i) => ({ enemyKey: e.key, count: [8, 6, 4, 3][i], gate: i % 2 ? 'upper' : 'lower', t: [3, 5, 12, 15][i], fly: flyOf(e), elite: false, boss: false, source: 'wave', tag: null })),
    ...shuffle(byRank('ELITE')).slice(0, 2).map((e, i) => ({ enemyKey: e.key, count: 1, gate: i ? 'upper' : 'lower', t: 18 + i * 6, fly: flyOf(e), elite: true, boss: false, source: 'wave', tag: null })),
    (() => { const e = pick(byRank('ELITE')); return { enemyKey: e.key, count: 1, gate: 'lower', t: 20, fly: flyOf(e), elite: true, boss: false, source: 'bounty', tag: 'bounty' }; })(),
  ].sort((a, b) => a.t - b.t);

  const priv = {
    playerId: ME, seat: 0, alive: !VARIANTS.has('dead'), lp: 24, funds: 13, bandId: 'band_bldsk', ready: false, canReady: true, personalChoice: null,
    shop: { level, maxLevel: 6, upgradePrice: 9, refreshPrice: 1, freeRefreshes: 0, frozen: VARIANTS.has('frozen'), slots, rewardOffer: null },
    hand, temp, board, deployCap: 8, deployCount: 0, bonds: [],
    effects: [
      { id: 'aceffect_band_21', name: '重点监护', desc: data.lookup('bands', 'band_bldsk')?.descRaw || '', iconKind: 'band', iconId: 'band_bldsk' },
      { id: 'allybuff_select_5', name: '补给', desc: '获得<@ba.vup>2</>次免费刷新机会，若存在其他队友则他们也获得', iconKind: 'team', iconId: 'icon_team_buff', counter: 2 },
      { id: 'enemyeffect_3', name: '悬赏·飞行I', desc: '为自身<@ba.vup>下场作战</>添加1只悬赏敌人，将其击倒者获得<@ba.vup>1</>资金', iconKind: 'choice', iconId: 'icon_player_buff', counter: 1 },
    ],
    nextEnemies,
    stats: { dmgDealt: 184230, kills: 96, leaks: 3, gold: 58, refreshes: 11, merges: 3 },
  };
  if (VARIANTS.has('loadout')) priv.loadout = mockLoadout(board, slots);
  if (BAND_SKILL) { priv.bandId = BAND_SKILL; priv.bandSkill = mockBandSkill(BAND_SKILL, { used: 0, round: 0 }); }
  if (VARIANTS.has('reward')) {
    priv.shop.rewardOffer = { tier: 5, slots: shuffle(visibleChess(5)).slice(0, 3).map((c) => ({ kind: 'chess', id: c.chessId, price: 0, sold: false })) };
  }

  const players = PLAYERS.map((p, i) => ({
    ...p, connected: i !== 3 || true, alive: true, lp: [24, 31, 18, 5][i], shopLevel: [4, 5, 3, 4][i], boardCount: [7, 8, 6, 7][i],
    ready: [false, true, false, false][i], bonds: [], fieldId: `n:${p.playerId}`, status: ['acting', 'ready', 'acting', 'acting'][i],
  }));
  players[3].connected = false;
  if (SEAT_THEME) players[2].theme = SEAT_THEME;
  // boss-round prep (最终攻势 prep on the own half of the boss field): `boss` = the left half; `bossR` = seats swapped so
  // I am the second of the first pair → the mirrored right half (no bossPairs here: the client pairs by seat, camera.js bossPairOf)
  if (VARIANTS.has('bossR')) { players[0].seat = 1; players[1].seat = 0; }
  if (VARIANTS.has('dead')) { players[0].alive = false; players[0].status = 'dead'; players[0].lp = 0; priv.lp = 0; }
  // 规程's 完美连胜 badges (server views.js _badgeView winStreak; shown when the season's config has the thresholds)
  [5, 4, 2, 0].forEach((n, i) => { if (n) players[i].winStreak = n; });
  // the 队员信息 dialog (server views.js _lineupView, players[].bonds): each player's board operators — the field's
  // equipment bar on a few, a golden item's gold pill on one — and lit bonds
  players.forEach((p, i) => {
    p.lineup = shuffle(pool).slice(0, [8, 9, 6, 7][i]).map((c, k) => ({ char: c.charId, tier: c.tier, ...(k === 1 ? { golden: true } : {}),
      ...(k === 0 ? { equip: [0, 1] } : k === 2 ? { equip: [0] } : k === 3 ? { equip: [0, 0] } : {}) })).sort((a, b) => b.tier - a.tier);
    p.bonds = shuffle(bonds.filter((b) => b.weight > 0)).slice(0, [2, 3, 4, 1][i])
      .map((b, k) => ({ bondId: b.bondId, active: true, layers: [14, 33, 5, 48][(i + k) % 4], count: b.thresholds?.[0] ?? 2, tier: 1 }));
  });

  const pub = {
    phase: PHASE.PREP, round: 6, lastRound: 14, bossRound: 14, hiddenRound: 15, deadline: Date.now() + 74000, serverNow: Date.now(), modeId: 'mode_multi_hard', difficulty: 'HARD',
    stageId: STAGE_ID, factions: ['FLY', 'TIMES', 'SPECIAL'], disabledBonds: [...disabled], bannedChess: banned, bossId: 'boss_5',
    hiddenBossId: 'boss_8', teamLp: null, bossHp: null, draft: null, sp: null, players, fields: [],
    // client-side combat, as a real match: the battle HUD draws the official 观战 caption (panel_ob_info), not the server pill
    combatMode: 'client',
  };
  if (VARIANTS.has('boss') || VARIANTS.has('bossR')) pub.round = pub.bossRound;
  if (COMMAND) { priv.personalChoice = mockCommandChoice(priv, COMMAND, pub.round); priv.canReady = false; }
  if (ASC.length) mockAscensionPick(priv, pub);
  if (HELD) mockAscensionHeld(priv, pub);
  S = { stage, pub, priv, layers: {}, battle: null, pool, requests: [] };
}

/**
 * The 0.1.1 gaps (DESIGN §21.26): `funny` — the match is 标准 (its 本局禁用 bonds: 5 of 变形同构体's 14 pairings off);
 * `morph` — a 变形同构体 in the hand and in the shop's item slot, the first board operator wearing 变形同构体 + 维式重锤 (its
 * card highlights that pairing); `harmony` — 缪尔赛思 (调和) in place of the second board operator, so the core bonds with a
 * member count +1 and carry `harmony` (the bond popup's 调和 row).
 */
function applyGapVariants() {
  if (VARIANTS.has('funny')) { S.pub.modeId = 'mode_multi_funny'; S.pub.difficulty = 'FUNNY'; }
  if (VARIANTS.has('morph')) {
    const iso = data.list('items').find((i) => i.canGiveBond && !i.isGolden);
    const hammer = data.list('items').filter((i) => i.giveBondId === 'victoriaShip' && !i.isGolden).sort((a, b) => a.tier - b.tier)[0];
    if (iso) {
      S.priv.hand[5] = itemPiece(iso);
      const slot = S.priv.shop.slots.findIndex((s) => s && s.kind === 'item');
      if (slot >= 0) S.priv.shop.slots[slot] = { kind: 'item', id: iso.id, price: iso.price, basePrice: iso.price, sold: false };
      if (S.priv.board[0] && hammer) S.priv.board[0].items = [{ uid: nextUid(), id: iso.id }, { uid: nextUid(), id: hammer.id }];
    }
  }
  if (VARIANTS.has('harmony')) {
    const mani = visibleChess().find((c) => c.bonds.includes('maniShip'));
    const at = S.priv.board[1];
    if (mani && at) S.priv.board[1] = { ...chessPiece(mani), row: at.row, col: at.col };
  }
  if (RELICS.length) {
    S.priv.relics = [...RELICS];
    const own = S.pub.players.find((p) => p.playerId === S.priv.playerId);
    if (own) own.relics = [...RELICS];
    const bond = RELICS.map((id) => ascensionRelic(id).bond).find(Boolean);
    const one = bond ? visibleChess().filter((c) => c.bonds.length === 1 && c.bonds[0] === bond).sort((a, b) => a.tier - b.tier)[0] : null;
    if (one) { // every member of the bond leaves the board and the hand, then one comes in: 1 real member + the relics
      const has = (/** @type {string} */ id) => (data.lookup('chess', id)?.bonds || []).includes(bond);
      const held = new Set([...S.priv.board, ...S.priv.hand].filter(Boolean).map((p) => p.id));
      const spare = visibleChess().filter((c) => !c.bonds.includes(bond) && !held.has(c.chessId) && c.tier <= 3 && c.bonds.length);
      const swap = (/** @type {{ kind: string, id: string, tier: number, golden: boolean } | null} */ p) => {
        const c = p && p.kind === 'chess' && has(p.id) ? spare.shift() : null;
        if (c) Object.assign(p, { id: c.chessId, tier: c.tier, golden: false });
      };
      S.priv.board.forEach(swap); S.priv.hand.forEach(swap);
      const at = S.priv.board.find((p) => p.kind === 'chess' && !p.golden && !(p.items || []).length);
      if (at) Object.assign(at, { id: one.chessId, tier: one.tier });
      S.layers[bond] = 12;
    }
  }
}

/**
 * `loadout` variant (DESIGN §16): the first board operator and the first shop card fight with a non-default skill, the
 * elite board operator with its module unequipped (m.private.loadout). Data without `skills[]` / `modules[]` (before the
 * loadout data build) gets a stand-in second skill / module list on those records — mock only.
 */
function mockLoadout(board, slots) {
  const out = {};
  const withSkills = (c) => {
    if (!c) return null;
    const recs = [c, c.goldenId ? data.lookup('chess', c.goldenId) : null, c.baseId && c.baseId !== c.chessId ? data.lookup('chess', c.baseId) : null].filter(Boolean);
    for (const r of recs) {
      if (Array.isArray(r.skills) && r.skills.length > 1) continue;
      const d = r.skill || {};
      const alt = { ...d, index: (d.index ?? 0) + 1, skillId: `${d.skillId || 'sk'}_mockalt`, iconId: d.iconId || r.assets?.skillIcon || d.skillId, name: `${d.name || '技能'}·改`, isDefault: false,
        desc: '（模拟）调配的第二技能：攻击力+60%，持续 20 秒', descRaw: '（模拟）调配的第二技能：攻击力<@ba.vup>+60%</>，持续 20 秒', spCost: 30, initSp: 10, duration: 20 };
      r.skills = [{ ...d, isDefault: true }, alt];
    }
    const base = c.isGolden ? data.lookup('chess', c.baseId) || c : c;
    const alt = (base.skills || []).find((x) => x && !x.isDefault);
    return alt ? { base, alt } : null;
  };
  const b0 = board[0] ? data.lookup('chess', board[0].id) : null;
  const s0 = slots.find((x) => x && x.kind === 'chess' && !x.sold);
  for (const c of [b0, s0 ? data.lookup('chess', s0.id) : null]) {
    const r = withSkills(c);
    if (r) out[r.base.chessId] = { skill: r.alt.index, module: r.base.goldenId ? 'none' : null };
  }
  const gold = board.find((p) => p.golden);
  const g = gold ? data.lookup('chess', gold.id) : null;
  if (g && g.isGolden) {
    const r = withSkills(g);
    if (g.module && !Array.isArray(g.modules)) g.modules = [{ uniEquipId: g.module.id, name: g.module.name, typeName: g.module.type, isDefault: true }];
    if (r) out[r.base.chessId] = { skill: r.alt.index, module: 'none' };
  }
  return out;
}

// ---- phases ---------------------------------------------------------------------------------------------------------
function setPhase(phase, variant) {
  stopBattle();
  buildState();
  for (const v of (variant || '').split(',').filter(Boolean)) VARIANTS.add(v);
  if (VARIANTS.has('reward') && !S.priv.shop.rewardOffer) S.priv.shop.rewardOffer = { tier: 5, slots: shuffle(visibleChess(5)).slice(0, 3).map((c) => ({ kind: 'chess', id: c.chessId, price: 0, sold: false })) };
  if (VARIANTS.has('temp') && !S.priv.temp.some(Boolean)) { S.priv.temp[0] = chessPiece(pick(S.pool)); S.priv.temp[1] = itemPiece(shopItems()[2]); }
  applyGapVariants();
  const pub = S.pub;
  if (params.has('ruleset')) pub.ruleset = params.get('ruleset');
  // the custom rules' 干员 tab: three operators the ruleset bans one by one (matchInfo 个别禁用 group)
  if (VARIANTS.has('opban')) {
    const ops = visibleChess().filter((c) => !pub.bannedChess.includes(c.chessId)).slice(0, 3);
    pub.ruleset = { preset: 'custom', custom: { ops: { pick: Object.fromEntries(ops.map((c) => [c.charId, 'ban'])) } } };
    pub.bannedChess = [...pub.bannedChess, ...ops.map((c) => c.chessId)];
  }
  pub.phase = phase;
  store.set({ match: emptyMatch(), ticker: [], emotes: [] });
  awayStore.set({ away: false });
  const solo = VARIANTS.has('solo');
  if (solo) {
    pub.players = pub.players.slice(0, 1);
    pub.modeId = 'mode_single_hard';
    if (ASC.length) pub.deadline = 0;
    store.set({ room: { ...store.get().room, mode: 'solo' } });
  } else {
    store.set({ room: { ...store.get().room, mode: 'coop' } });
  }
  if (solo && VARIANTS.has('groups')) mockBondGroups(pub);
  switch (phase) {
    case PHASE.INFO_CHECK:
      pub.round = 0; pub.deadline = Date.now() + 21000;
      pub.players.forEach((p, i) => { p.ready = i === 1 || i === 2; p.status = p.ready ? 'ready' : 'deciding'; p.bandId = null; p.lp = 0; });
      S.priv.bandId = null;
      break;
    case PHASE.BAND_DRAFT:
      pub.round = 0; pub.deadline = Date.now() + 9000;
      pub.players.forEach((p) => { p.bandId = null; p.status = 'deciding'; p.ready = false; });
      S.priv.bandId = null;
      if (!solo) {
        pub.draft = { order: ['p3', 'p1', 'ai_2', 'p4'], turn: 'p1', picks: { p3: 'band_sarkazb' }, skipsLeft: { p1: 1, p3: 1, ai_2: 1, p4: 1 }, turnDeadline: Date.now() + 9000 };
        pub.players.find((p) => p.playerId === 'p3').bandId = 'band_sarkazb';
      } else pub.deadline = 0;
      break;
    case PHASE.BATTLE_CHECK:
      pub.round = 0; pub.deadline = Date.now() + 3000;
      // ?variant=auto: on to round 1's ROUND_START in place after the 3 s (the loading screen, then game_start_dialog)
      if (VARIANTS.has('auto')) setTimeout(() => { S.pub.phase = PHASE.ROUND_START; S.pub.round = 1; S.pub.deadline = Date.now() + 2000; pushPublic(); }, 3000);
      // ?season=act3autochess&variant=vs4: the 规程 VS screen (ui/battleReady.js) in the state of the official bright
      // capture — four Doctors with their card operators (players[].card), the leader 假想敌：械 and 持续·频次·隐匿;
      // vslong: every name at the 12-character limit
      if (VARIANTS.has('vs4') || VARIANTS.has('vslong')) {
        const cards = ['char_002_amiya', 'char_291_aglina', 'char_103_angel', 'char_2025_shu'];
        const long = ['닥터청록하늘아래푸른숲길', '눈꽃이내리는겨울밤의끝', 'ABCDEFGHIJKL', 'WWWWWWWWWWWW'];
        pub.players.forEach((p, i) => { p.isBot = false; p.card = cards[i]; if (VARIANTS.has('vslong')) p.name = long[i]; });
        pub.bossId = 'boss_11';
        pub.factions = ['DOT', 'TIMES', 'INVISIBLE', 'SPECIAL'];
      }
      // vs8 / vs6: an 8-seat co-op room's VS with eight / six Doctors (two rows, two card columns), in seat order; the
      // second one's name at the 12-character limit; vsshort: short names only (the second column comes nearer)
      if (VARIANTS.has('vs8') || VARIANTS.has('vs6')) {
        const n = VARIANTS.has('vs8') ? 8 : 6;
        const cards = ['char_002_amiya', 'char_291_aglina', 'char_103_angel', 'char_2025_shu', 'char_2015_dusk', 'char_1012_skadi2', 'char_1016_agoat2', 'char_179_cgbird'];
        const names = VARIANTS.has('vsshort') ? ['켈시', 'Doctor·B', '잿빛', '로도스의별', '박사', 'Mon3tr', '하얀늑대', 'A']
          : ['켈시', '닥터청록하늘아래푸른숲길', 'Doctor·B', '잿빛', '로도스의별', 'Mon3tr', '하얀늑대', '박사'];
        const base = pub.players[2];
        const list = [];
        for (let i = 0; i < n; i++) {
          const src = pub.players[i] || { ...base, lineup: base.lineup, bonds: base.bonds };
          list.push({ ...src, playerId: i === 0 ? ME : `p${i + 1}`, seat: i, name: names[i], isBot: false, card: cards[i], connected: true });
        }
        pub.players = list;
        pub.bossId = 'boss_11';
        pub.factions = ['DOT', 'TIMES', 'INVISIBLE', 'SPECIAL'];
      }
      break;
    case PHASE.ROUND_START: // local patch: the round-start banner (ui/phaseArt.js) — round 3, the round's income credited
      pub.round = 3; pub.deadline = Date.now() + 2000;
      if (S.priv) S.priv.funds = (S.priv.funds || 0) + 6;
      break;
    case PHASE.SP_DRAFT: {
      pub.round = 9; pub.deadline = Date.now() + 14000;
      const fam = VARIANTS.has('supply') ? 'supply' : VARIANTS.has('shop') ? 'shop' : VARIANTS.has('tactic') ? 'tactic' : 'bounty';
      const ch = data.get('choices');
      let cards;
      if (fam === 'supply') cards = shuffle(shopItems().filter((i) => i.tier >= 3)).slice(0, 6).map((i) => ({ itemId: i.id }));
      // the official 机密商店 of match 8 R11 (test/fixtures/official-bounty-drafts.json): the same item twice
      // (by id: the names are translated in a Korean / English browser) 变形同构体 盟约之币 商业包装方案 变形同构体 天马之盔 双模机械臂
      else if (fam === 'shop') cards = ['chess_item_6_09_e_a', 'chess_item_1_03_e_a', 'chess_item_5_07_e_a', 'chess_item_6_09_e_a', 'chess_item_5_09_e_a', 'chess_item_5_03_e_a'].map((itemId) => ({ itemId }));
      // the official 战术决策 of match 7 R11 (test/fixtures/official-bounty-drafts.json): the same card twice
      // 补给 补给 谢拉格驰援 列装 莫斯提马的盟誓 升华
      else if (fam === 'tactic') cards = ['allybuff_select_4', 'allybuff_select_4', 'allybuff_select_7_2', 'allybuff_select_1', 'allybuff_select_2_5', 'allybuff_select_6'].map((effectId) => ({ effectId }));
      else cards = shuffle(ch.cards.bounty.filter((b) => b.draft !== false)).slice(0, 6).map((b) => ({ effectId: b.effectId }));
      if (solo) { cards = cards.slice(0, 3); pub.deadline = 0; }
      pub.sp = { family: fam, cards, order: solo ? ['p1'] : ['p4', 'p1', 'ai_2', 'p3'], turn: solo ? 'p1' : 'p1', picks: solo ? {} : { p4: 2 }, untimed: solo };
      pub.players.forEach((p) => { p.status = p.playerId === 'p4' ? 'ready' : 'deciding'; });
      break;
    }
    case PHASE.COMBAT: case PHASE.UNITE: case PHASE.SETTLE: case PHASE.FINAL_ASSAULT: case PHASE.HIDDEN_CORE:
      startCombat(phase);
      break;
    case PHASE.RESULT:
      pub.round = 14;
      store.patch('match', { result: buildResult(!VARIANTS.has('defeat')) });
      break;
    default:
      break;
  }
  refreshPrivate();
  applyUiVariants();
}

// m.result in the exact shape of server/match/results.js buildResult (title = config.titles record, stats.gold = spent)
function buildResult(victory) {
  const titles = (data.get('config')?.titles || []).filter((t) => victory || !t.onlyOnWin);
  const pickTitle = (i) => { const t = titles[[0, 3, 5, 2][i] % Math.max(1, titles.length)]; return t ? { id: t.id, name: t.name, picId: t.picId, text: t.text } : null; };
  // the 伤害 / 联防 tabs (screens/resultCharts.js): ?variant=hidden adds a Hidden Core round
  const hidden = victory && VARIANTS.has('hidden');
  const solo = VARIANTS.has('solo');
  const leader = victory ? [912000, 610000, 240000, 0] : [0, 0, 0, 0];
  const hiddenLeader = hidden ? [402000, 251000, 88000, 0] : [0, 0, 0, 0];
  const factions = ['kjerag', 'victoria', null, 'aegir']; // the chat factions (bots pick none); 에기르 falls back (≈ 쉐라그)
  const ids = S.pub.players.map((p) => p.playerId);
  // 联防 knock-outs of other players' enemies, helper seat → { leaker seat: n }
  const assists = [{ 1: 9, 2: 5, 3: 12 }, { 0: 2, 2: 1, 3: 4 }, { 0: 1, 1: 3, 3: 3 }, { 1: 1, 2: 2 }];
  const sent = [4, 15, 9, 21], through = [1, 2, 1, 2];
  const SHARES = [0.31, 0.22, 0.16, 0.11, 0.08, 0.06, 0.04, 0.02, 0];
  const split = (total, k) => Math.round(total * SHARES[Math.min(k, SHARES.length - 1)]);
  return {
    victory, roundsPassed: victory ? 14 : 11, hiddenReached: hidden, hiddenCleared: false, reason: victory ? 'victory' : 'defeat',
    bossId: 'boss_5', hiddenBossId: 'boss_8', ...(HELD ? { difficulty: 'ABYSS', modeId: 'mode_multi_abyss', ascension: 4 } : { difficulty: 'HARD', modeId: 'mode_multi_hard' }), stageId: S.pub.stageId, durationMs: 52 * 60000,
    bossPools: {
      final: { maxHp: 1762000, dealt: victory ? 1762000 : 1240000 },
      hidden: hidden ? { maxHp: 900000, dealt: 741000 } : null,
    },
    uniteRounds: solo ? null : 6,
    players: S.pub.players.map((p, i) => {
      const lineup = shuffle(S.pool).slice(0, 8 + (i % 2)).map((c, k) => ({ id: k < 3 ? c.goldenId : c.chessId, golden: k < 3, tier: c.tier, row: 9 + (k % 4), col: 2 + k, items: [] }));
      const dmgDealt = [2310000, 1720000, 980000, 402000][i];
      const units = lineup.map((u, k) => ({ id: u.id, golden: u.golden, tier: u.tier, dmg: split(dmgDealt, k), final: split(leader[i], k), hidden: split(hiddenLeader[i], k) }));
      // by damage type (物理, 法术, 真实, 元素): an operator deals one type, or a mix of two or three
      const MIX = [[.78, .12, .1, 0], [0, .86, 0, .14], [1, 0, 0, 0], [.35, .45, .2, 0], [0, 1, 0, 0], [.6, 0, .4, 0], [0, .55, .05, .4]];
      units.forEach((u, k) => { const by = (n) => MIX[(k + i * 2) % MIX.length].map((v) => Math.round(v * n)); Object.assign(u, { byType: by(u.dmg), finalByType: by(u.final), hiddenByType: by(u.hidden) }); });
      // the first unit has a summon behind it, one operator was sold mid-match
      units[0].summon = true;
      units.push({ id: S.pool[(i * 5 + 3) % S.pool.length].chessId, golden: false, tier: 5, dmg: Math.round(dmgDealt * 0.05), final: 0, hidden: 0, sold: true });
      if (!solo) Object.entries(assists[i]).forEach(([leaker, n], j) => {
        const u = units[j % units.length];
        u.assist = { ...(u.assist || {}), [ids[+leaker]]: n };
      });
      return {
        playerId: p.playerId, seat: p.seat, name: p.name, isBot: p.isBot, left: false, alive: i !== 3, victory, lp: [12, 12, 12, 0][i], bandId: p.bandId,
        roundsPassed: i === 3 ? 9 : victory ? 14 : 11, eliminatedRound: i === 3 ? 10 : null, title: pickTitle(i),
        lineup,
        bonds: shuffle(data.list('bonds')).slice(0, 4).map((b, k) => ({ bondId: b.bondId, count: 3 - (k % 3), layers: [359, 136, 34, 12][k], active: k < 3, tier: k < 3 ? 1 : 0 })),
        stats: {
          dmgDealt, kills: [412, 388, 301, 150][i], leaks: [3, 6, 9, 31][i], gold: [188, 164, 231, 90][i],
          refreshes: [22, 18, 30, 8][i], merges: [7, 5, 9, 2][i], itemsEquipped: [9, 6, 11, 3][i], bossDamage: leader[i] + hiddenLeader[i],
          activatedLayers: [541, 402, 377, 120][i], lpLost: [16, 19, 12, 24][i], perfectRounds: [11, 12, 9, 4][i],
        },
        trophies: i === 3 ? 1 : 5, reward: i === 3 ? 170 : 425,
        units, unite: solo ? null : { sent: sent[i], through: through[i] }, faction: p.isBot || solo ? null : factions[i],
        ...(HELD ? mockTaken(i) : {}),
      };
    }),
  };
}

// ---- combat simulation ------------------------------------------------------------------------------------------------
function stopBattle() { if (S?.battle?.timer) clearInterval(S.battle.timer); if (S) S.battle = null; }

function startCombat(phase) {
  const pub = S.pub;
  const boss = phase === PHASE.FINAL_ASSAULT || phase === PHASE.HIDDEN_CORE;
  pub.round = boss ? (phase === PHASE.HIDDEN_CORE ? 15 : 14) : 6;
  pub.deadline = boss ? Date.now() + 95000 : Date.now() + 40000;
  // boss rounds (server Match: deadline = the level's 120 s countdown, overtimeAt = the drain start at 150 s):
  // `overtime` = the level time ran out, the drain starts in 18 s; `drain` = draining for 7 s
  if (boss) {
    const now = Date.now();
    if (VARIANTS.has('drain')) { pub.deadline = now - 37000; pub.overtimeAt = now - 7000; }
    else if (VARIANTS.has('overtime')) { pub.deadline = now - 12000; pub.overtimeAt = now + 18000; }
    else pub.overtimeAt = pub.deadline + 30000;
  }
  // solo pause (g.pause → m.public.paused)
  if (VARIANTS.has('paused')) pub.paused = true;
  pub.players.forEach((p, i) => { p.status = phase === PHASE.SETTLE ? 'done' : i === 1 ? 'done' : 'combat'; });
  // 规程's boss-damage glow and leader ranking (views.js _badgeView bossPct, _leaderTopView leaderTop): shares, and the
  // match's top 3 operators — one player in two rows, the viewer's too
  if (boss) {
    pub.players.forEach((p, i) => { p.bossPct = [52, 24, 82, 3][i]; });
    const ids = pub.players.map((p) => p.playerId);
    const op = (i) => (S.priv.board || [])[i]?.id || null;
    pub.leaderTop = [[ids[3], op(0), 22], [ids[1], op(1), 6], [ids[3], op(2), 4]]
      .filter(([pid, chess]) => pid && chess).map(([pid, chess, pct]) => ({ pid, chess, pct }));
  }
  if (phase === PHASE.UNITE) { pub.players[1].status = 'helping'; pub.players[0].status = 'helping'; }
  // 联防 live counter (user playtest #6 item 7; server m.public unite / players[].uniteLeft / pendingLp): ?variant=leaker
  // — you and 灰烬 let enemies through, the AI and Doctor·B help; otherwise Doctor·B leaked. The first leaker's count of
  // enemies still standing (uncapped: the ×N tag) falls with every kill below.
  const leakMock = phase === PHASE.UNITE && VARIANTS.has('leaker');
  const leftOf = (pid, n) => { const p = pub.players.find((x) => x.playerId === pid); if (p) { p.uniteLeft = n; p.pendingLp = Math.min(10, n) || undefined; } };
  if (phase === PHASE.UNITE) {
    pub.unite = leakMock ? { helpers: ['ai_2', 'p3'], leakers: ['p1', 'p4'] } : { helpers: ['p1', 'ai_2'], leakers: ['p3'] };
    if (leakMock) { leftOf('p1', 13); leftOf('p4', 3); pub.players[0].status = 'done'; pub.players[2].status = 'helping'; } else leftOf('p3', 12);
  }
  // the SETTLE view after a 联防 (server settle → m.public.uniteResult; GitHub #235): ?phase=SETTLE&variant=unite — you
  // (p1) leaked and the helpers stopped every enemy: nobody paid; `unite,through` — 3 got through and you were charged 3;
  // `unite,through,helper` — you HELPED, a teammate leaked and paid; `unite,dead` — you were eliminated before the round,
  // so `losses` (alive players only, like the server) does not list you. The screen reads the viewer's charge only when
  // the own battle's end was not announced yet this round (ui/gameLogic/phases.js settleBattleEnd).
  if (phase === PHASE.SETTLE && VARIANTS.has('unite')) {
    const helpers = ['ai_2', 'p3'], leakers = ['p1', 'p4'];
    pub.uniteResult = VARIANTS.has('through')
      ? { through: 3, helpers, leakers, losses: { p1: 3, p4: 0, ai_2: 0, p3: 0 } }
      : { through: 0, helpers, leakers, losses: { p1: 0, p4: 0, ai_2: 0, p3: 0 } };
    if (VARIANTS.has('helper')) pub.uniteResult = { through: 3, helpers: ['p1', 'ai_2'], leakers: ['p3'], losses: { p1: 0, ai_2: 0, p3: 4, p4: 0 } };
    if (VARIANTS.has('dead')) delete pub.uniteResult.losses.p1;
  }
  const countKill = () => {
    if (phase !== PHASE.UNITE) return;
    const pid = leakMock ? 'p1' : 'p3';
    const p = S.pub.players.find((x) => x.playerId === pid);
    if (p && p.uniteLeft > 0) { leftOf(pid, p.uniteLeft - 1); pushPublic(); }
  };
  if (VARIANTS.has('done')) pub.players[0].status = 'done';
  let fields;
  let rect;
  let kind;
  if (boss) {
    kind = phase === PHASE.HIDDEN_CORE ? 'hidden' : 'boss';
    fields = pub.players.length === 1 ? [{ fieldId: 'b1', kind, players: ['p1'], live: true }]
      : [{ fieldId: 'b1', kind, players: ['p1', 'ai_2'], live: true }, { fieldId: 'b2', kind, players: ['p3', 'p4'], live: true }];
    rect = { ...GEO.BOSS_RECT };
    pub.teamLp = 61;
    pub.bossHp = { hp: 1_240_000, max: 1_990_000 };
  } else if (phase === PHASE.UNITE) {
    kind = 'unite';
    fields = [{ fieldId: 'u', kind: 'unite', players: ['p1', 'ai_2'], live: true }];
    rect = { ...GEO.UNITE_RECT };
  } else {
    kind = 'normal';
    fields = pub.players.map((p) => ({ fieldId: `n:${p.playerId}`, kind: 'normal', players: [p.playerId], live: true }));
    rect = { ...GEO.NORMAL_RECT };
  }
  for (const f of fields) f.battleId = `mock.${nextUid()}.${f.fieldId}`;
  pub.fields = fields;
  // like the server's m.public players[].fieldId (Match.fieldOf): the field each player fights on, null without one
  for (const p of pub.players) p.fieldId = fields.find((f) => f.players.includes(p.playerId))?.fieldId ?? null;
  const fieldRef = { id: fields[0].fieldId };
  const fieldId = fieldRef.id;
  const units = [];
  let id = 1;
  const board = S.priv.board;
  for (const p of board) {
    const c = data.lookup('chess', p.id);
    const colOff = 0;
    const r = boss ? p.row - 7 : p.row;
    units.push({ id: id++, kind: 'op', side: 'ally', ownerId: ME, defId: p.id, name: c?.name, tier: c?.tier, golden: !!p.golden, spine: c?.charId, avatar: c?.assets?.avatar, x: p.col + colOff, y: r, facing: 1, maxHp: c?.stats?.maxHp || 1000, uid: p.uid });
  }
  if (kind !== 'normal') {
    for (const p of board.slice(0, 5)) {
      const c = data.lookup('chess', pick(S.pool).chessId);
      const r = boss ? p.row - 7 : p.row;
      // 联防: the second helper's board on the other half, shifted 8 columns (server unite.js); boss pairs: mirrored
      const x = kind === 'unite' ? p.col + 8 : 20 - p.col;
      units.push({ id: id++, kind: 'op', side: 'ally', ownerId: 'ai_2', defId: c.chessId, name: c.name, tier: c.tier, golden: false, spine: c.charId, avatar: c.assets.avatar, x, y: r, facing: kind === 'unite' ? 1 : -1, maxHp: c.stats.maxHp });
    }
  }
  const enemyKeys = S.priv.nextEnemies.map((e) => e.enemyKey);
  const enemies = [];
  const nEnemy = boss ? 10 : 12;
  for (let i = 0; i < nEnemy; i++) {
    const key = enemyKeys[i % enemyKeys.length];
    const e = data.lookup('enemies', key);
    const y = boss ? [2, 5, 3][i % 3] : [9, 12][i % 2];
    const startX = boss ? (i % 2 ? 17 : 3) : kind === 'unite' ? 18 : 10; // escaped_multi: the right half's gates
    enemies.push({ id: id++, kind: 'enemy', side: 'enemy', ownerId: ME, defId: key, name: e?.name, spine: key, avatar: key, x: startX + rnd() * 0.3, y, facing: -1, maxHp: e?.stats?.maxHp || 3000, hp: e?.stats?.maxHp || 3000, spawnAt: i * 0.9, dir: boss ? (i % 2 ? -1 : 1) : -1, dead: false });
  }
  if (boss) {
    // (规程's boss table has no boss_5: its first leader)
    const bossRec = data.lookup('bosses', phase === PHASE.HIDDEN_CORE ? 'boss_8' : 'boss_5') || data.lookup('bosses', Object.keys(data.get('bosses') || {})[0]);
    const e = data.lookup('enemies', bossRec.enemyKey);
    enemies.push({ id: id++, kind: 'enemy', side: 'enemy', ownerId: ME, defId: bossRec.enemyKey, name: bossRec.name, spine: bossRec.enemyKey, avatar: bossRec.enemyKey, x: 10, y: 3, facing: -1, maxHp: e?.stats?.maxHp || 1e5, hp: (e?.stats?.maxHp || 1e5) * 0.62, spawnAt: 0, dir: 0, boss: true, dead: false });
  }
  // ?variant=devices — the stage's crates inside the rect are device UNITS (kind 'device', defId = the device key), as in the
  // real sim: absent from the field meta (a battle shown from its start), they come in with 'spawn' events once it steps;
  // __MOCK__.hurtDevice(i, dmg) damages one (destroyed: hp 0 for a second in the snapshots, then gone). A stage with crates
  // on the field: ?stage=act1autochess_m01 (the default act2autochess_m01 keeps its blowers and turrets off it)
  const deviceUnits = !VARIANTS.has('devices') ? [] : (S.stage.devices || [])
    .filter((d) => d.role === 'crate' && (typeof d.active === 'boolean' ? d.active : !d.hidden)
      && d.pos[0] >= rect.r0 && d.pos[0] <= rect.r1 && d.pos[1] >= rect.c0 && d.pos[1] <= rect.c1)
    .map((d) => ({ id: id++, kind: 'device', side: 'ally', ownerId: null, defId: d.key, name: d.name, x: d.pos[1], y: d.pos[0], facing: 1, maxHp: 100, hp: 100, deadAt: null }));
  // every field — 联防 too — is fought on the round's battlefield (server unite.js; 0.2.0's escaped-level map withdrawn)
  // as the battle runner's field meta: a two-half field (联防, boss pair) is `local` and names its players — the screen
  // offers the ‹ › halves of those only (battle/observe.js cameraLayers)
  const halves = kind === 'normal' ? {} : { local: true, players: fields[0].players };
  const field = { fieldId, kind, rect, stageId: pub.stageId, units: units.map((u) => ({ ...u })), ...halves };
  store.patch('match', { field });
  const allyState = units.map((u) => ({ ...u, hp: u.maxHp * (0.55 + rnd() * 0.45), sp: rnd() * 20, spMax: 20 }));
  const t0 = performance.now();
  const total = enemies.length;
  let killed = phase === PHASE.SETTLE ? total : 0;
  if (phase === PHASE.SETTLE) enemies.forEach((e) => { e.dead = true; });
  const spawned = new Set();
  let pausedFor = 0;
  let pausedSince = null;
  const tick = () => {
    // a paused solo battle stands still (the server's runner stops the clock too)
    if (S.pub.paused) { if (pausedSince == null) pausedSince = performance.now(); return; }
    if (pausedSince != null) { pausedFor += performance.now() - pausedSince; pausedSince = null; }
    const t = (performance.now() - t0 - pausedFor) / 1000 + 4;
    const ev = [];
    for (const d of deviceUnits) if (!spawned.has(d.id)) { spawned.add(d.id); ev.push(['spawn', { ...d }]); }
    for (const e of enemies) {
      if (e.dead || t < e.spawnAt) continue;
      if (!spawned.has(e.id)) { spawned.add(e.id); ev.push(['spawn', { ...e }]); }
      if (e.dir) e.x = Math.max(rect.c0 + 2.2, Math.min(rect.c1 - 2, e.x + e.dir * 0.035));
    }
    // attacks
    const liveEnemies = enemies.filter((e) => !e.dead && t >= e.spawnAt);
    for (const a of allyState) {
      if (!liveEnemies.length || rnd() > 0.2) continue;
      const tgt = liveEnemies[Math.floor(rnd() * liveEnemies.length)];
      const dmg = Math.round(200 + rnd() * 700);
      tgt.hp -= e2boss(tgt) ? dmg * 3 : dmg;
      ev.push(['atk', a.id, tgt.id, 'arrow'], ['dmg', tgt.id, dmg, rnd() < 0.3 ? 'arts' : 'phys']);
      a.sp = (a.sp + 1) % a.spMax;
      if (tgt.hp <= 0 && !tgt.boss && !tgt.dead) { tgt.dead = true; killed++; ev.push(['die', tgt.id]); countKill(); }
    }
    if (rnd() < 0.15) { const a = pick(allyState); a.hp = Math.min(a.maxHp, a.hp + 180); ev.push(['heal', a.id, 180]); }
    const snapUnits = [
      ...allyState.map((a) => [a.id, a.x, a.y, a.hp, a.maxHp, a.sp, a.spMax, a.sp > 15 ? 16 : 0, 2]),
      ...deviceUnits.filter((d) => d.deadAt == null || t - d.deadAt < 1).map((d) => [d.id, d.x, d.y, Math.max(0, d.hp), d.maxHp, 0, 0, 0, 2]),
      ...enemies.filter((e) => !e.dead && t >= e.spawnAt).map((e) => [e.id, e.x, e.y, Math.max(1, e.hp), e.maxHp, 0, 0, e.y === 5 ? 512 : 0, e.dir ? 1 : 2]),
    ];
    // wire frames exactly like server/match/fields.js: `t` is the frame type, game time travels as `gt`; b.ev first
    const snap = { t: 'b.snap', fieldId: fieldRef.id, gt: t, units: snapUnits, dp: Math.min(99, 10 + Math.floor(t)), killed, total };
    if (boss) snap.boss = { hp: S.pub.bossHp.hp, max: S.pub.bossHp.max };
    if (ev.length) net._emit('b.ev', { t: 'b.ev', fieldId: fieldRef.id, gt: t, ev });
    net._emit('b.snap', snap);
  };
  const e2boss = (e) => !!e.boss;
  S.battle = { timer: setInterval(tick, 50), fieldRef, devices: deviceUnits, hurtDevice: (i = 0, dmg = 100) => {
    const d = deviceUnits[i];
    if (!d || d.deadAt != null) return false;
    d.hp = Math.max(0, d.hp - dmg);
    if (d.hp <= 0) { d.deadAt = (performance.now() - t0 - pausedFor) / 1000 + 4; net._emit('b.ev', { t: 'b.ev', fieldId: fieldRef.id, gt: d.deadAt, ev: [['die', d.id]] }); }
    return true;
  } };
  setTimeout(tick, 60);
}

/**
 * The field meta on screen again, under `fieldId`. Server Battle.fieldMeta: the meta of a running battle names the units
 * standing now — the stage devices among them, whose 'spawn' events a screen still mounting has missed (the battle's
 * first tick can come before it listens).
 */
function resendField(fieldId) {
  const cur = store.get().match.field;
  if (!cur) return;
  const have = new Set((cur.units || []).map((u) => u.id));
  const standing = (S.battle?.devices || []).filter((d) => d.deadAt == null && !have.has(d.id)).map((d) => ({ ...d }));
  const players = cur.players && S.pub.fields.find((x) => x.fieldId === fieldId)?.players;
  store.patch('match', { field: { ...cur, fieldId, ...(players ? { players } : {}), units: [...cur.units, ...standing] } });
}

// ---- mock server --------------------------------------------------------------------------------------------------------
const fail = (code) => { throw new NetError(code); };
function findPiece(uid) {
  const p = S.priv;
  let i = p.board.findIndex((x) => x.uid === uid);
  if (i >= 0) return { area: 'board', i, piece: p.board[i] };
  i = p.hand.findIndex((x) => x && x.uid === uid);
  if (i >= 0) return { area: 'hand', i, piece: p.hand[i] };
  i = p.temp.findIndex((x) => x && x.uid === uid);
  if (i >= 0) return { area: 'temp', i, piece: p.temp[i] };
  return null;
}
function removeAt(loc) {
  const p = S.priv;
  if (loc.area === 'board') p.board.splice(loc.i, 1);
  else if (loc.area === 'hand') p.hand[loc.i] = null;
  else p.temp[loc.i] = null;
}
/**
 * ?variant=solo,groups (with ?season=act3autochess): 规程 solo's two core bond groups (server match/pool.js drawDisabledBonds
 * + phases.js pickBondGroup) — 规程等级5, the mode's core bonds split in two (the left one picked), five add-on bonds drawn;
 * the absent bonds and the banned operators follow the pick (g.bondGroup below, mockPickGroup).
 */
function mockBondGroups(pub) {
  pub.modeId = 'mode_single_5';
  pub.difficulty = 'NORMAL';
  const mode = data.get('config')?.modes?.[pub.modeId] || {};
  const inactive = new Set(mode.inactiveBondIds || []);
  const bonds = data.list('bonds').filter((b) => !inactive.has(b.bondId));
  const core = shuffle(bonds.filter((b) => b.isCore).map((b) => b.bondId));
  const half = Math.floor(core.length / 2);
  S.groups = { groups: [core.slice(half), core.slice(0, half)], addon: shuffle(bonds.filter((b) => !b.isCore).map((b) => b.bondId)).slice(0, 5) };
  mockPickGroup(pub, 0);
}
function mockPickGroup(pub, idx) {
  const g = S.groups;
  const inactive = data.get('config')?.modes?.[pub.modeId]?.inactiveBondIds || [];
  const drawn = [...g.groups[1 - idx], ...g.addon].sort();
  const off = new Set([...drawn, ...inactive]);
  const isCore = (id) => !!data.lookup('bonds', id)?.isCore;
  pub.drawnDisabledBonds = drawn;
  pub.disabledBonds = [...off].sort();
  pub.bannedChess = visibleChess().filter((c) => bondsOff(c.bonds, off, { coreBan: true, isCore })).map((c) => c.chessId);
  pub.bondGroups = { groups: g.groups.map((x) => x.slice()), picked: idx };
}
function freeHandIdx() { for (let i = GEO.HAND_SIZE - 1; i >= 0; i--) if (!S.priv.hand[i]) return i; return -1; }

async function mockRequest(t, f = {}) {
  await new Promise((r) => setTimeout(r, 40 + Math.random() * 60));
  if (!S) fail('WRONG_PHASE');
  S.requests.push([t, JSON.parse(JSON.stringify(f ?? {}))]); // E2E: what the UI sent
  const p = S.priv;
  const pub = S.pub;
  const prepOnly = () => { if (pub.phase !== PHASE.PREP) fail('WRONG_PHASE'); if (p.ready && t !== 'g.ready') fail('ALREADY'); };
  switch (t) {
    case 'g.bondGroup': {
      if (!S.groups || pub.phase !== PHASE.INFO_CHECK) fail('BAD_TARGET');
      if (pub.players.find((x) => x.playerId === ME)?.ready) fail('ALREADY');
      mockPickGroup(pub, f.idx); pushPublic(); return {};
    }
    case 'g.infoReady': { const me = pub.players.find((x) => x.playerId === ME); me.ready = true; me.status = 'ready'; pushPublic(); return {}; }
    case 'g.band': {
      p.bandId = f.bandId; const me = pub.players.find((x) => x.playerId === ME); me.bandId = f.bandId;
      if (pub.draft) { pub.draft.picks[ME] = f.bandId; pub.draft.turn = 'ai_2'; pub.draft.turnDeadline = Date.now() + 12000; }
      refreshPrivate(); return {};
    }
    case 'g.bandSkill': {
      prepOnly();
      const bs = p.bandSkill;
      if (!bs || !bs.usable) fail('WRONG_PHASE');
      const want = bs.target.type === 'COMMON_CHESS' ? ['uid'] : bs.target.type === 'SHOP_SLOT' ? ['slot'] : bs.target.type === 'MAP_TILE' ? ['row', 'col'] : [];
      const given = ['uid', 'slot', 'row', 'col'].filter((k) => f[k] != null);
      if (given.join() !== want.join()) fail('BAD_TARGET');
      p.funds -= bs.cost;
      S.bandSkillUses = (S.bandSkillUses || 0) + 1;
      p.bandSkill = mockCommandView(S.commandBandId || p.bandId, { used: S.bandSkillUses, round: bs.avail.type === 'COOLDOWN' ? bs.avail.count : 0 });
      refreshPrivate(); return {};
    }
    case 'g.bandSkip': {
      if (!pub.draft) fail('WRONG_PHASE');
      if (pub.draft.skipsLeft?.[ME] === 0) fail('ALREADY');
      pub.draft.order = pub.draft.order.filter((x) => x !== ME).concat(ME); pub.draft.skipsLeft = { ...pub.draft.skipsLeft, [ME]: 0 }; pub.draft.turn = 'ai_2'; pushPublic(); return {};
    }
    case 'g.buy': {
      prepOnly();
      const s = p.shop.slots[f.slot];
      if (!s || s.sold) fail('SOLD_OUT');
      if (s.price > p.funds) fail('NO_FUNDS');
      const idx = freeHandIdx();
      if (idx < 0) fail('HAND_FULL');
      p.funds -= s.price; s.sold = true;
      p.hand[idx] = s.kind === 'item' ? itemPiece(data.lookup('items', s.id)) : chessPiece(data.lookup('chess', s.id));
      refreshPrivate(); return {};
    }
    case 'g.refresh': {
      prepOnly();
      if (p.shop.refreshPrice > p.funds) fail('NO_FUNDS');
      if (p.shop.freeRefreshes > 0) p.shop.freeRefreshes--; else p.funds -= 1;
      const n = p.shop.slots.filter((s) => s.kind !== 'item').length;
      p.shop.slots = [...Array.from({ length: n }, () => makeSlot(p.shop.level)), makeItemSlot()];
      refreshPrivate(); return {};
    }
    case 'g.freeze': prepOnly(); p.shop.frozen = !p.shop.frozen; refreshPrivate(); return {};
    case 'g.levelUp': {
      prepOnly();
      if (p.shop.level >= 6) fail('MAX_LEVEL');
      if (p.shop.upgradePrice > p.funds) fail('NO_FUNDS');
      p.funds -= p.shop.upgradePrice; p.shop.level++; p.shop.upgradePrice = [5, 8, 11, 12, 13][p.shop.level - 1] ?? 0;
      const n = p.shop.level >= 4 ? 5 : 4;
      while (p.shop.slots.filter((s) => s.kind !== 'item').length < n) p.shop.slots.splice(p.shop.slots.length - 1, 0, makeSlot(p.shop.level));
      toast(`调度中心等级提升至 ${p.shop.level}`, 'success');
      refreshPrivate(); return {};
    }
    case 'g.sell': {
      prepOnly();
      const loc = findPiece(f.uid); if (!loc) fail('BAD_TARGET');
      if (loc.piece.kind === 'item') fail('BAD_TARGET');
      removeAt(loc); p.funds += 1; refreshPrivate(); return {};
    }
    case 'g.destroy': { prepOnly(); const loc = findPiece(f.uid); if (!loc) fail('BAD_TARGET'); removeAt(loc); refreshPrivate(); return {}; }
    case 'g.move': {
      prepOnly();
      const loc = findPiece(f.uid); if (!loc) fail('BAD_TARGET');
      const to = f.to;
      if (to.area === 'hand') {
        const occ = p.hand[to.idx];
        removeAt(loc);
        if (occ) {
          if (loc.area === 'board') { p.board.push({ ...occ, row: loc.piece.row, col: loc.piece.col }); }
          else if (loc.area === 'hand') p.hand[loc.i] = occ;
          else p.temp[loc.i] = occ;
        }
        const { row, col, dir, ...rest } = loc.piece; // eslint-disable-line no-unused-vars
        p.hand[to.idx] = rest;
      } else {
        // the deploy wheel's facing, like PlayerState.move: top-level dir, else to.dir, else RIGHT (research 09 §1.2)
        const d = ['UP', 'RIGHT', 'DOWN', 'LEFT'].includes(f.dir) ? f.dir : ['UP', 'RIGHT', 'DOWN', 'LEFT'].includes(to.dir) ? to.dir : 'RIGHT';
        const oi = p.board.findIndex((x) => x.row === to.row && x.col === to.col);
        const occ = oi >= 0 ? p.board[oi] : null;
        if (occ && occ.uid === f.uid) { // re-orient in place; the direction it had: accepted, and no m.private, like the server
          if ((occ.dir || 'RIGHT') !== d) { occ.dir = d; refreshPrivate(); }
          return {};
        }
        if (!occ && loc.area !== 'board' && loc.piece.kind === 'chess' && p.board.filter((x) => x.kind === 'chess').length >= p.deployCap) fail('BOARD_FULL');
        if (occ) p.board.splice(oi, 1);
        const locNow = findPiece(f.uid);
        removeAt(locNow);
        if (occ) {
          if (loc.area === 'board') p.board.push({ ...occ, row: loc.piece.row, col: loc.piece.col });
          else { const { row, col, dir, ...rest } = occ; if (loc.area === 'hand') p.hand[loc.i] = rest; else p.temp[loc.i] = rest; } // eslint-disable-line no-unused-vars
        }
        p.board.push({ ...loc.piece, row: to.row, col: to.col, dir: d });
      }
      refreshPrivate(); return {};
    }
    case 'g.equip': {
      // like server PlayerState.equip: a third item replaces the equipped item the dialog picked (replaceUid, which
      // must be one of the target's items), else the oldest; the replaced item is destroyed
      prepOnly();
      const it = findPiece(f.itemUid); const tg = findPiece(f.targetUid);
      if (!it || !tg || tg.piece.kind !== 'chess') fail('BAD_TARGET');
      if (f.replaceUid != null && !(tg.piece.items || []).some((x) => x.uid === f.replaceUid)) fail('BAD_TARGET');
      removeAt(it);
      const target = findPiece(f.targetUid).piece;
      const items = [...(target.items || [])];
      if (items.length >= 2) {
        const i = f.replaceUid != null ? items.findIndex((x) => x.uid === f.replaceUid) : 0;
        items.splice(i >= 0 ? i : 0, 1);
      }
      target.items = [...items, { uid: it.piece.uid, id: it.piece.id }];
      refreshPrivate(); return {};
    }
    case 'g.pause': {
      // solo battles only (server: g.pause {on} → m.public.paused)
      if (S.pub.players.length > 1) fail('WRONG_PHASE');
      if (![PHASE.COMBAT, PHASE.FINAL_ASSAULT, PHASE.HIDDEN_CORE].includes(pub.phase)) fail('WRONG_PHASE');
      const now = Date.now();
      if (f.on && !pub.paused) { pub.paused = true; pub.pausedAt = now; }
      else if (!f.on && pub.paused) {
        // the clocks resume where they stopped
        const d = now - (pub.pausedAt || now);
        if (pub.deadline) pub.deadline += d;
        if (pub.overtimeAt) pub.overtimeAt += d;
        pub.paused = false; delete pub.pausedAt;
      }
      pushPublic(); return {};
    }
    case 'g.surrender': {
      const field = pub.fields.find(x => x.fieldId === f.fieldId && x.battleId === f.battleId && x.live);
      if (!field || !field.players.includes(ME)) fail('WRONG_PHASE');
      const finish = () => {
        field.live = false; delete field.surrenderVote;
        field.progress = { ...field.progress, done: true };
        for (const player of pub.players) if (field.players.includes(player.playerId)) player.status = 'done';
        if (S.battle?.fieldRef.id === field.fieldId) stopBattle();
      };
      if (f.op === 'propose') {
        if (field.surrenderVote) fail('WRONG_PHASE');
        const voters = pub.players.filter(p => field.players.includes(p.playerId) && !p.isBot && !p.autoplay).map(p => p.playerId);
        if (voters.length <= 1) finish();
        else {
          const v = field.surrenderVote = { by: ME, yes: [ME], voters, deadline: Date.now() + 30000, ms: 30000 };
          setTimeout(() => { if (S.pub === pub && field.surrenderVote === v) { delete field.surrenderVote; pushPublic(); } }, 30000);
        }
      } else {
        const v = field.surrenderVote;
        if (!v || !v.voters.includes(ME)) fail('WRONG_PHASE');
        if (f.op === 'yes') {
          v.yes = [...new Set([...v.yes, ME])];
          if (v.voters.every(id => v.yes.includes(id))) finish();
        } else if (f.op === 'no' || f.op === 'cancel' && v.by === ME) delete field.surrenderVote;
        else fail('BAD_TARGET');
      }
      pushPublic(); return {};
    }
    case 'g.restart': {
      // the vote's own rules are the server's (server/match/match/restart.js): here it opens, gathers this seat's answer and closes
      const v = pub.restartVote;
      if (f.op === 'propose') {
        if (v) fail('WRONG_PHASE');
        pub.restartVote = { target: f.target ?? 'restart', by: ME, yes: [ME], deadline: Date.now() + 30_000, ms: 30_000 };
      } else if (!v) fail('WRONG_PHASE');
      else if (f.op === 'yes') v.yes = [...new Set([...v.yes, ME])];
      else delete pub.restartVote;
      pushPublic(); return {};
    }
    case 'g.art': {
      prepOnly(); const it = findPiece(f.itemUid); if (!it) fail('BAD_TARGET');
      if (it.piece.id === 'chess_item_6_03_m') {
        if (p.personalChoice) fail('BAD_TARGET');
        const cards = data.get('choices').cards.bounty.filter((c) => c.payout === 'perfect' && c.rounds < 90).slice(0, 3)
          .map((c) => ({ ...c, kind: 'bounty', id: c.effectId, descRaw: data.lookup('effects', c.effectId)?.descRaw }));
        p.personalChoice = { id: `mock.choice.${nextUid()}`, round: pub.round, sourceItemId: it.piece.id, cards };
      }
      removeAt(it); toast('奇术已生效', 'success'); refreshPrivate(); return {};
    }
    case 'g.reward': {
      if (!p.shop.rewardOffer) fail('WRONG_PHASE');
      const s = p.shop.rewardOffer.slots[f.idx]; if (!s) fail('BAD_TARGET');
      const idx = freeHandIdx(); if (idx < 0) fail('HAND_FULL');
      p.hand[idx] = chessPiece(data.lookup('chess', s.id)); p.shop.rewardOffer = null; refreshPrivate(); return {};
    }
    case 'g.reroll': {
      const open = p.personalChoice;
      if (open?.kind !== 'relic' || open.id !== f.choiceId) fail('BAD_TARGET');
      if (ASC_REROLLS <= 0) fail('ALREADY');
      ASC_REROLLS -= 1;
      p.personalChoice = ascensionChoice('relic', shuffle(ASCENSION_RELICS.filter((r) => r.grade === open.cards[0].grade && !open.cards.some((c) => c.id === r.id))).slice(0, 3), pub.round);
      refreshPrivate(); return {};
    }
    case 'g.choice': {
      if (f.choiceId !== undefined) {
        const choice = p.personalChoice;
        if (choice?.kind !== 'enemyCard' && choice?.kind !== 'relic') prepOnly();
        else if (pub.phase !== PHASE.ASCENSION_PICK) fail('WRONG_PHASE');
        if (!choice || choice.id !== f.choiceId || choice.round !== pub.round || !choice.cards[f.idx]) fail('BAD_TARGET');
        const card = choice.cards[f.idx];
        if (choice.kind === 'enemyCard') {
          p.enemyCards.push(card.id);
          p.personalChoice = ascensionChoice('relic', shuffle(ASCENSION_RELICS.filter((r) => r.grade === card.grade)).slice(0, 3), pub.round);
          refreshPrivate(); return {};
        }
        if (choice.kind === 'relic') { p.relics.push(card.id); p.personalChoice = null; refreshPrivate(); return {}; }
        if (choice.kind === 'bandSkill') {
          // 更换指令: the 指令 becomes the card's strategy's (server setBandCommand), its uses afresh
          S.commandBandId = card.bandId === p.bandId ? null : card.bandId;
          S.bandSkillUses = 0;
          p.bandSkill = mockCommandView(S.commandBandId || p.bandId, { used: 0, round: 0 });
          p.personalChoice = null;
          refreshPrivate(); return {};
        }
        p.effects.push({ id: choice.id, name: card.name, desc: card.descRaw || card.desc, iconKind: 'choice', iconId: card.id });
        p.personalChoice = null;
        refreshPrivate(); return {};
      }
      if (!pub.sp) fail('WRONG_PHASE');
      const taken = Object.values(pub.sp.picks).includes(f.idx);
      if (taken) fail('BAD_TARGET');
      pub.sp.picks[ME] = f.idx; pub.sp.turn = 'ai_2'; pushPublic(); return {};
    }
    case 'g.ready': {
      if (pub.phase !== PHASE.PREP) fail('WRONG_PHASE');
      if (f.ready && p.personalChoice) fail('BAD_TARGET');
      if (f.ready && !p.canReady) fail('TEMP_NOT_EMPTY');
      p.ready = !!f.ready; refreshPrivate(); return {};
    }
    case 'g.emote': {
      store.set((s) => ({ emotes: [...s.emotes.slice(-19), { seq: Date.now(), playerId: ME, id: f.id, at: Date.now() }] }));
      return {};
    }
    case 'g.watch': {
      // server Match.watch rules: any live field (the other boss pair's too, maintainer decision 2026-11-20); no dead targets
      const target = (pub.fields || []).find((x) => x.fieldId === f.fieldId);
      if (!target && String(f.fieldId).startsWith('n:') && pub.players.find((x) => x.playerId === f.fieldId.slice(2))?.alive === false) fail('BAD_TARGET');
      if ([PHASE.COMBAT, PHASE.UNITE, PHASE.FINAL_ASSAULT, PHASE.HIDDEN_CORE, PHASE.SETTLE].includes(pub.phase)) {
        if (S.battle?.fieldRef) S.battle.fieldRef.id = f.fieldId;
        resendField(f.fieldId);
      } else {
        const who = f.fieldId.replace(/^n:/, '');
        if (who !== ME) {
          const units = shuffle(S.pool).slice(0, 6).map((c, i) => ({ id: 900 + i, kind: 'op', side: 'ally', ownerId: who, defId: c.chessId, name: c.name, tier: c.tier, golden: i === 0, spine: c.charId, avatar: c.assets.avatar, x: [3, 4, 5, 7, 8, 5][i], y: [9, 9, 10, 11, 12, 12][i], facing: 1, maxHp: c.stats.maxHp }));
          // like server/match/match/views.js prepFieldMeta: a read-only prep board with THEIR coming enemies (the pen shows them)
          const theirs = S.priv.nextEnemies.filter((e) => e.source !== 'bounty').slice(0, 3).map((e) => ({ ...e, gate: 'upper', count: e.count + 1 }));
          store.patch('match', { field: { fieldId: f.fieldId, kind: 'normal', rect: { ...GEO.NORMAL_RECT }, stageId: pub.stageId, units, prep: true, nextEnemies: theirs } });
        }
      }
      return {};
    }
    case 'g.theme': { const me = pub.players.find((x) => x.playerId === ME); if (f.theme) me.theme = f.theme; else delete me.theme; pushPublic(); return {}; }
    case 'g.autoplay': case 'g.leave': case 'room.leave': return {};
    default: return {};
  }
}

// ---- UI variants (open panels for screenshots) ------------------------------------------------------------------------------
function applyUiVariants() {
  const clickSel = (sel, delay = 250) => setTimeout(() => document.querySelector(sel)?.click(), delay);
  // ?variant=console: the console panel (m.private.console as server/local-console.js builds it; candidates, enemies and bosses
  // left empty) — for screenshots and tools/ui-check measure specs of the panel
  if (VARIANTS.has('console') && S.priv) {
    S.priv.console = { console: true, fundsPin: false, pinValue: 99, bandUnlimited: SEASON ? false : null, candidates: [], enemies: [],
      bountyBosses: ['enemy_1500_skulsr', 'enemy_1501_demonk', 'enemy_2052_smgia'], boss: { round: 14, bossId: null, bosses: [] },
      rounds: { last: 14, sp: [] }, layers: {}, layersEdited: false, layersBase: null, layerCap: 999, note: null };
    refreshPrivate();
  }
  if (VARIANTS.has('intel')) clickSel('[data-testid="match-intel-open"]', 400);
  // the enemy list is the 敌方情报 tab of the 本局信息 dialog (left 🔍); the right 🔍▶▶ pans to the pen
  if (VARIANTS.has('drawer')) { clickSel('.gtop__iconbtn', 400); clickSel('.edrawer .tabs__tab:nth-child(2)', 700); }
  if (VARIANTS.has('info')) clickSel('.gtop__iconbtn', 400);
  if (VARIANTS.has('pen')) {
    // the pen needs the field view: wait for it to mount
    const t0 = Date.now();
    const tryPen = () => {
      if (globalThis.__SP_VIEW__ && document.querySelector('.enemybtn')) { setTimeout(() => document.querySelector('.enemybtn')?.click(), 300); return; }
      if (Date.now() - t0 < 15000) setTimeout(tryPen, 100);
    };
    tryPen();
  }
  if (VARIANTS.has('bond')) clickSel('.bslot .bond', 500);
  if (VARIANTS.has('emote')) {
    clickSel('.ewheel__btn', 400);
    setTimeout(() => {
      const now = Date.now();
      store.set({ emotes: [{ seq: now, playerId: 'p3', id: 'autochess_battle_nice_cooperate', at: now }, { seq: now + 1, playerId: 'ai_2', id: 'slug_autochess_battle_thanks', at: now }] });
    }, 300);
  }
  // (the ⚙ itself: the phones' ⋯ comes first among the .gm__gear buttons, screens/game.js)
  if (VARIANTS.has('settings')) clickSel('.gm__gear[aria-label]:not(.gm__more):not(.gm__guide)', 400);
  if (VARIANTS.has('collapsed')) clickSel('.funds__collapse', 400);
  // the first tap on a shop card selects it and opens its detail (there is no ⓘ corner)
  if (VARIANTS.has('detail')) clickSel('.shopbar__cards .scard:not(.scard--sold)', 500);
  if (VARIANTS.has('detailpiece')) setTimeout(() => {
    const el = document.querySelector('.ff-piece.is-golden') || document.querySelector('.ff-piece');
    el?.dispatchEvent(new MouseEvent('contextmenu', { bubbles: true, clientX: 10, clientY: 10 }));
  }, 600);
  if (VARIANTS.has('ticker')) setTimeout(() => store.set((s) => ({ ticker: [...s.ticker, { id: Date.now(), text: '<@ba.vup>Doctor·B博士</>对敌方领袖造成的伤害超过20%!', at: Date.now() }] })), 900);
  if (VARIANTS.has('toast')) setTimeout(() => toast('资金不足', 'error'), 500);
}

// ---- switcher --------------------------------------------------------------------------------------------------------------
const SWITCH = [
  ['INFO_CHECK', PHASE.INFO_CHECK, ''], ['BAND_DRAFT', PHASE.BAND_DRAFT, ''], ['BAND_DRAFT solo', PHASE.BAND_DRAFT, 'solo'],
  ['BATTLE_CHECK', PHASE.BATTLE_CHECK, ''], ['ROUND_START', PHASE.ROUND_START, ''], ['PREP', PHASE.PREP, ''], ['PREP + reward', PHASE.PREP, 'reward'],
  ['PREP + temp', PHASE.PREP, 'temp'], ['PREP frozen', PHASE.PREP, 'frozen'], ['PREP dead', PHASE.PREP, 'dead'],
  ['PREP boss (L)', PHASE.PREP, 'boss'], ['PREP boss (R)', PHASE.PREP, 'bossR'], ['PREP 标准 同构体 + 调和', PHASE.PREP, 'funny,morph,harmony'],
  ['临界 pick', PHASE.ASCENSION_PICK, ''], ['SP bounty', PHASE.SP_DRAFT, 'bounty'], ['SP supply', PHASE.SP_DRAFT, 'supply'], ['SP shop', PHASE.SP_DRAFT, 'shop'], ['SP tactic', PHASE.SP_DRAFT, 'tactic'], ['SP solo', PHASE.SP_DRAFT, 'solo'],
  ['COMBAT', PHASE.COMBAT, ''], ['COMBAT done', PHASE.COMBAT, 'done'], ['UNITE', PHASE.UNITE, ''], ['UNITE leaker', PHASE.UNITE, 'leaker'], ['SETTLE', PHASE.SETTLE, ''],
  ['FINAL_ASSAULT', PHASE.FINAL_ASSAULT, ''], ['FA overtime soon', PHASE.FINAL_ASSAULT, 'overtime'], ['FA draining', PHASE.FINAL_ASSAULT, 'drain'],
  ['HIDDEN_CORE', PHASE.HIDDEN_CORE, ''], ['COMBAT solo (pause)', PHASE.COMBAT, 'solo'], ['FA solo paused', PHASE.FINAL_ASSAULT, 'solo,paused'],
  ['RESULT win', PHASE.RESULT, ''], ['RESULT lose', PHASE.RESULT, 'defeat'],
];
function Switcher() {
  const cur = store.get().match.public?.phase;
  return html`<h4>PHASE</h4>${SWITCH.map(([label, ph, v]) => html`<button class=${cur === ph ? 'on' : ''} onClick=${() => { VARIANTS.clear(); setPhase(ph, v); renderBar(); }}>${label}</button>`)}
    <h4>EVENTS</h4>
    <button onClick=${() => { const now = Date.now(); store.set((s) => ({ emotes: [...s.emotes, { seq: now, playerId: pick(['p3', 'ai_2', 'p4']), id: pick(['autochess_battle_happy', 'slug_autochess_battle_thanks', 'autochess_battle_call', 'autochess_battle_fooldoctor_05', 'autochess_battle_foolamiya_03', 'autochess_battle_foolwisdel_01']), at: now }] })); }}>teammate emote</button>
    <button onClick=${() => store.set((s) => ({ ticker: [...s.ticker, { id: Date.now(), text: `<@ba.vup>${pick(['Doctor·B', '灰烬'])}博士</>将调度中心等级提升为5级`, at: Date.now() }] }))}>ticker</button>
    <button onClick=${() => toast('资金不足', 'error')}>error toast</button>
    <button onClick=${mockOffer}>merge reward</button>
    <button onClick=${() => { S.priv.funds += 10; refreshPrivate(); }}>+10 funds</button>`;
}
let mockOfferSeq = 0;
/** A new merge-reward offer, numbered as the server numbers them (server/local-patch.js shop.rewardOffer.seq), so the row plays the special refresh (also F8). */
function mockOffer() {
  if (!S.priv) return;
  S.priv.shop.rewardOffer = { seq: ++mockOfferSeq, tier: 5, slots: shuffle(visibleChess(5)).slice(0, 3).map((c) => ({ kind: 'chess', id: c.chessId, price: 0, sold: false })) };
  refreshPrivate();
}
const bar = document.getElementById('mockbar');
function renderBar() { render(html`<${Switcher} />`, bar); }
window.addEventListener('keydown', (e) => { if (e.key === '`') bar.classList.toggle('hidden'); if (e.key === 'F8') mockOffer(); });
if (SHOT) bar.classList.add('hidden');

// ---- round damage panel (ui/roundDamage.js) ----------------------------------------------------------------------------------
// the previous round's m.roundDmg for the board's operators, and — the mock streams frames instead of running the browser
// sim — a stand-in for the runner's live reading of the own battle that grows over 40 s of a combat phase
const MOCK_DMG = [182400, 121300, 96800, 64200, 41900, 18300, 9600, 5200, 2100, 800];
function mockRoundDamage() {
  const ops = () => (S.priv?.board || []).filter((p) => p && p.kind === 'chess');
  const units = ops().map((p, i) => [p.uid, MOCK_DMG[i % MOCK_DMG.length]]).sort((a, b) => b[1] - a[1]);
  net._emit('m.roundDmg', { t: 'm.roundDmg', round: Math.max(1, (S.pub?.round || 2) - 1), units });
  if (!battleRunner) return;
  const t0 = performance.now();
  battleRunner.ownDamage = () => {
    const k = Math.min(1, (performance.now() - t0) / 40000);
    return { battleId: 'mock', kind: 'normal', done: k >= 1, units: ops().map((p, i) => ({ uid: p.uid, ownerUid: null, dmg: MOCK_DMG[(i + 2) % MOCK_DMG.length] * (0.45 + 0.55 * k) * (1 - (i % 3) * 0.07) })) };
  };
}

// ---- boot ---------------------------------------------------------------------------------------------------------------------
async function boot() {
  net.request = mockRequest;
  store.set({
    session: { entered: true },
    me: { playerId: ME, name: '凯尔希', token: null },
    connection: { status: 'online', ping: 42, attempt: 0, retryAt: 0, lastError: null, everOnline: true },
    clock: { offset: 0, rtt: 20, synced: true },
    room: { code: 'MOCK', hostId: ME, mode: 'coop', difficulty: 'HARD', inMatch: true, seats: PLAYERS.map((p) => ({ seat: p.seat, playerId: p.playerId, name: p.name, isBot: p.isBot, ready: true, connected: true })),
      ...(SEASON ? { season: SEASON } : {}) },
  });
  // the language as the app picks it (?lang=ko|en|ja|zh-TW, else the stored choice): before the data, so the game texts follow
  await initLang().catch((err) => console.warn('[mock] language setup failed', err));
  if (SEASON) await data.setSeason(SEASON);
  await data.loadAll(GAME_FILES);
  installDeviceSupport();
  installAudio({ getManifest: () => data.get('assets'), subscribe: store.subscribe, getState: store.get, selectRoute, settings: settingsStore.get() });
  const phase = params.get('phase') || 'PREP';
  setPhase(PHASE[phase] || PHASE.PREP, params.get('variant') || '');
  render(html`<div class="app-root"><div class="app-bg" aria-hidden="true"></div><${GameScreen} /><${ConnectionBanner} /><${ToastHost} /><${UiHosts} /><${GuideHost} /></div>`, document.getElementById('app'));
  renderBar();
  store.subscribe(() => renderBar());
  mockRoundDamage();
  // a replaced view asks the runner for the `local` field again (ui/fieldHost.js retry): the mock answers for it
  if (battleRunner) battleRunner.reshow = () => { if (S.battle) resendField(S.battle.fieldRef.id); };
  globalThis.__MOCK__ = { store, S: () => S, setPhase, mutate: (fn) => { fn(S); refreshPrivate(); }, pushPublic: () => pushPublic(),
    hurtDevice: (i, dmg) => S?.battle?.hurtDevice?.(i, dmg) ?? false };
}
boot().catch((err) => console.error('[mock] boot failed', err));
