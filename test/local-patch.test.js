// test/local-patch.test.js — the local patch (server/local-patch.js, server/sim/content/local-patch.js,
// shared/local.js, the chat / faction / emote-set / resource-download client modules), kept out of the upstream test
// files so that merging upstream releases stays conflict-free. Boots real servers in-process on random ports like
// test/lobby.test.js.

import { describe, test, before, after, afterEach } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

import { startServer } from '../server/index.js';
import { StubMatch } from './helpers/StubMatch.js';
import { TestClient } from './helpers/wsClient.js';
import { makeMatch, specOf, battleOf } from './match/harness.js';
import { ERR, EMOTES } from '../shared/constants.js';
import { botCap, liveBots } from '../server/local-patch.js';
import { CHAT_MAX_LEN, CHAT_COOLDOWN_MS, CHAT_FACTIONS, chatFaction, chatFactionsOf, seasonChatFaction } from '../shared/local.js';
import { validateC2S, C2S, S2C } from '../shared/protocol.js';
import { USER_EMOTE_PAGES, userEmoteArt, emoteSet } from '../shared/emote-art.js';
import { bossPoolHp } from '../server/match/finalAssault.js';
import { makeBattle, chessRec } from './helpers/battleHarness.js';
import * as enemiesMod from '../server/sim/content/enemies.js';
import * as simPatch from '../server/sim/content/local-patch.js';
import * as bossesMod from '../server/sim/content/bosses.js';
import { BOSS_HIT_LIMIT } from '../shared/constants.js';
import { COLS } from '../server/sim/constants.js';
import { fakeIndexedDB } from './helpers/fake-indexeddb.js';
import { familySource } from './helpers/sourceFamily.js';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const mod = (rel) => import(pathToFileURL(path.join(ROOT, 'public', 'js', rel)).href);

// ---- shared/local.js -----------------------------------------------------------------------------------------------

describe('protocol extension (shared/local.js)', () => {
  test('room chat, chat factions and the emote set are part of the protocol tables', () => {
    assert.ok(C2S['room.chat'] && C2S['room.chatFaction']);
    for (const t of ['room.chat', 'room.chatlog', 'room.factions']) assert.ok(S2C.includes(t), t);
    assert.equal(validateC2S({ t: 'room.chat', text: 'hi' }), null);
    assert.equal(validateC2S({ t: 'room.chatFaction', faction: 'yan' }), null);
    assert.equal(validateC2S({ t: 'room.chatFaction', faction: '__proto__' }), 'bad field faction');
    assert.equal(validateC2S({ t: 'g.emote', id: EMOTES[0], set: 'user' }), null);
    assert.equal(validateC2S({ t: 'g.emote', id: EMOTES[0] }), null, 'set is optional (older clients)');
    assert.equal(validateC2S({ t: 'g.emote', id: EMOTES[0], set: 'mine' }), 'bad field set');
    assert.equal(validateC2S({ t: 'g.emote', id: 'happy', set: 'user' }), 'bad field id', 'upstream id check kept');
  });

  test('chat factions: every season\'s nations with a color and a bond icon; lookups are safe', () => {
    assert.equal(CHAT_FACTIONS.length, 11);
    for (const f of CHAT_FACTIONS) assert.match(`${f.id} ${f.color} ${f.bond}`, /^[a-z]+ #[0-9a-f]{6} [a-zA-Z]+Ship$/);
    assert.equal(new Set(CHAT_FACTIONS.map((f) => f.color)).size, CHAT_FACTIONS.length, 'one color each');
    for (const id of ['__proto__', 'constructor', null, 1]) assert.equal(chatFaction(id), null);
    for (const id of ['__proto__', 'constructor', null, 1]) assert.equal(seasonChatFaction(id, 'act3autochess'), null);
  });

  test('chat factions per season = the season\'s nation bonds (bondType SEASON); 规程 has no 拉特兰 (maintainer decision 2026-11-13)', () => {
    const nations = (file) => Object.values(JSON.parse(readFileSync(new URL(file, import.meta.url), 'utf8')))
      .filter((b) => b.bondType === 'SEASON').map((b) => b.bondId).sort();
    assert.deepEqual(chatFactionsOf('act2autochess').map((f) => f.bond).sort(), nations('../data/bonds.json'));
    assert.deepEqual(chatFactionsOf('act3autochess').map((f) => f.bond).sort(), nations('../data/seasons/act3autochess/bonds.json'));
    assert.equal(chatFactionsOf(undefined), chatFactionsOf('act2autochess'), 'no season = the default');
    assert.equal(seasonChatFaction('laterano', 'act3autochess'), null);
    assert.equal(seasonChatFaction('ursus', 'act2autochess'), null);
    assert.equal(seasonChatFaction('ursus', 'act3autochess')?.bond, 'ursusShip');
  });
});

// ---- server: room chat, factions, SP_MAX_BOTS ---------------------------------------------------------------------

describe('room chat, chat factions and SP_MAX_BOTS (server/local-patch.js)', () => {
  let srv;
  const open = new Set();
  const player = async (name) => {
    const c = await TestClient.connect(`ws://127.0.0.1:${srv.port}/ws`);
    open.add(c);
    const w = await c.hello(name);
    c.id = w.playerId;
    return c;
  };
  const expectOk = async (c, msg) => { const r = await c.request(msg); assert.equal(r.t, 'ok', `${msg.t}: ${JSON.stringify(r)}`); return r; };
  const expectError = async (c, msg, code) => { const r = await c.request(msg); assert.equal(r.code, code, `${msg.t}: ${JSON.stringify(r)}`); return r; };
  const createRoom = async (c, mode = 'coop', difficulty = 'NORMAL') => {
    await expectOk(c, { t: 'room.create', mode, difficulty });
    return c.waitFor('room.state', (s) => s.hostId === c.id && s.mode === mode);
  };
  const joinRoom = async (c, code) => {
    await expectOk(c, { t: 'room.join', code });
    return c.waitFor('room.state', (s) => s.code === code && s.seats.some((x) => x && x.playerId === c.id));
  };
  const errors = [];
  before(async () => {
    srv = await startServer({ port: 0, host: '127.0.0.1', MatchClass: StubMatch,
      log: { info() {}, warn() {}, debug() {}, error: (...a) => errors.push(a.map(String).join(' ')) } });
  });
  afterEach(async () => { await Promise.all([...open].map((c) => c.terminate().catch(() => {}))); open.clear(); });
  after(async () => { await srv?.close(); assert.deepEqual(errors, [], 'no server errors logged'); });

  test('room chat: sanitized lines to the whole room, cooldown, history for a late joiner, co-op only', async () => {
    const host = await player('Talk');
    const st = await createRoom(host);
    const guest = await player('Hear');
    await joinRoom(guest, st.code);
    await expectOk(host, { t: 'room.chat', text: '  hi​   there\n ' });
    for (const c of [host, guest]) {
      const m = await c.waitFor('room.chat');
      assert.deepEqual([m.text, m.name, m.playerId, m.seq, m.faction], ['hi there', 'Talk', host.id, 1, null]);
    }
    await expectError(host, { t: 'room.chat', text: 'again' }, ERR.RATE);
    await expectError(guest, { t: 'room.chat', text: ' ​ ' }, ERR.BAD_MSG);
    await expectOk(guest, { t: 'room.chat', text: 'x'.repeat(CHAT_MAX_LEN + 30) });
    assert.equal((await host.waitFor('room.chat', (m) => m.seq === 2)).text.length, CHAT_MAX_LEN);
    const late = await player('Late');
    await joinRoom(late, st.code);
    assert.deepEqual((await late.waitFor('room.chatlog')).lines.map((l) => l.seq), [1, 2]);
    const lone = await player('Lone');
    await expectError(lone, { t: 'room.chat', text: 'hello?' }, ERR.NOT_IN_ROOM);
    await createRoom(lone, 'solo', 'FUNNY');
    await expectError(lone, { t: 'room.chat', text: 'hello?' }, ERR.BAD_MSG);
  });

  test('spectators get the history and chat with a marked line, but pick no faction', async () => {
    const host = await player('Room');
    const st = await createRoom(host);
    await expectOk(host, { t: 'room.chat', text: 'before' });
    const spec = await player('Watch');
    await expectOk(spec, { t: 'room.spectate', code: st.code });
    assert.deepEqual((await spec.waitFor('room.chatlog')).lines.map((l) => l.text), ['before']);
    await expectOk(spec, { t: 'room.chat', text: 'hi from the stands' });
    const line = await host.waitFor('room.chat', (m) => m.playerId === spec.id);
    assert.deepEqual([line.text, line.spectator, line.faction], ['hi from the stands', true, null]);
    await expectError(spec, { t: 'room.chatFaction', faction: 'yan' }, ERR.SPECTATOR);
  });

  test('chat faction: announced line, room.factions to all and to joiners, tag on later lines, cleared when the match ends', async () => {
    const host = await player('Flag');
    const st = await createRoom(host);
    assert.equal('chatFaction' in st.seats[0], false, 'room.state stays upstream-shaped');
    const guest = await player('Seen');
    await joinRoom(guest, st.code);
    await expectOk(host, { t: 'room.chatFaction', faction: 'siracusa' });
    const line = await guest.waitFor('room.chat');
    assert.deepEqual([line.kind, line.faction, line.playerId, line.text], ['faction', 'siracusa', host.id, '']);
    assert.deepEqual((await guest.waitFor('room.factions')).factions, { [host.id]: 'siracusa' });
    await expectError(host, { t: 'room.chatFaction', faction: 'yan' }, ERR.RATE); // shares the chat cooldown
    await expectError(host, { t: 'room.chatFaction', faction: 'rhodes' }, ERR.BAD_MSG);
    await expectError(host, { t: 'room.chatFaction', faction: 'ursus' }, ERR.BAD_MSG); // 规程's, not this 盟约 room's
    const late = await player('Late');
    await joinRoom(late, st.code);
    assert.deepEqual((await late.waitFor('room.factions')).factions, { [host.id]: 'siracusa' }, 'a joiner gets the factions');

    await expectOk(guest, { t: 'room.ready', ready: true });
    await expectOk(late, { t: 'room.ready', ready: true });
    await new Promise((r) => setTimeout(r, CHAT_COOLDOWN_MS + 200));
    await expectOk(host, { t: 'room.start' });
    await host.waitFor('room.state', (s) => s.inMatch);
    await expectOk(host, { t: 'room.chat', text: 'go' });
    assert.equal((await guest.waitFor('room.chat', (m) => m.text === 'go')).faction, 'siracusa');
    guest.clearInbox();
    for (const c of [host, guest, late]) await expectOk(c, { t: 'g.infoReady' });
    assert.deepEqual((await guest.waitFor('room.factions')).factions, {}, 'cleared at the match end');
    await guest.waitFor('room.state', (s) => !s.inMatch);
    await expectOk(guest, { t: 'room.chat', text: 'gg' });
    assert.equal((await host.waitFor('room.chat', (m) => m.text === 'gg')).faction, null);
  });

  test('SP_MAX_BOTS: room.state maxBots (null when unset) and the cap on AI teammates (0 = none)', async () => {
    const prev = process.env.SP_MAX_BOTS;
    try {
      delete process.env.SP_MAX_BOTS;
      assert.equal((await createRoom(await player('Free'))).maxBots, null);
      process.env.SP_MAX_BOTS = '1';
      const host = await player('Cap');
      assert.equal((await createRoom(host)).maxBots, 1);
      await expectOk(host, { t: 'room.addBot' });
      await expectError(host, { t: 'room.addBot' }, ERR.ROOM_FULL);
      process.env.SP_MAX_BOTS = '0';
      const none = await player('NoBots');
      await createRoom(none);
      await expectError(none, { t: 'room.addBot' }, ERR.ROOM_FULL);
    } finally {
      if (prev === undefined) delete process.env.SP_MAX_BOTS;
      else process.env.SP_MAX_BOTS = prev;
    }
  });

  test('SP_MAX_BOTS_TOTAL: the server-wide AI teammate budget refuses the next bot with BOT_LIMIT', async () => {
    const prev = process.env.SP_MAX_BOTS_TOTAL;
    try {
      // the earlier tests' rooms are closed (their clients terminated) or hold no bots
      process.env.SP_MAX_BOTS_TOTAL = '2';
      const a = await player('BudgetA');
      await createRoom(a);
      await expectOk(a, { t: 'room.addBot' });
      await expectOk(a, { t: 'room.addBot' });
      const b = await player('BudgetB');
      await createRoom(b);
      await expectError(b, { t: 'room.addBot' }, ERR.BOT_LIMIT);
      await expectOk(a, { t: 'room.removeBot', seat: 1 });
      await expectOk(b, { t: 'room.addBot' });
    } finally {
      if (prev === undefined) delete process.env.SP_MAX_BOTS_TOTAL;
      else process.env.SP_MAX_BOTS_TOTAL = prev;
    }
  });
});

test('AI teammate budget: only rooms with a connected seated human count; the per-network cap counts the rooms it created', () => {
  const human = (connected = true) => ({ isBot: false, left: false, connected });
  const bot = { isBot: true, left: false };
  const room = (ownerKey, ...seats) => ({ ownerKey, seats: [...seats, null, null, null].slice(0, 4) });
  const parked = room('k1', human(false), bot, bot, bot);
  assert.equal(liveBots(parked), 0, 'nobody connected: the room parks, it holds no budget');
  assert.equal(liveBots(room('k1', human(true), bot, { ...human(true), left: true })), 1);
  const env = { SP_MAX_BOTS: process.env.SP_MAX_BOTS, SP_MAX_BOTS_TOTAL: process.env.SP_MAX_BOTS_TOTAL, SP_MAX_BOTS_PER_ADDR: process.env.SP_MAX_BOTS_PER_ADDR };
  const warned = [];
  const lobby = (...rooms) => ({ rooms: new Map(rooms.map((r, i) => [String(i), r])), limitWarn: (t) => warned.push(t) });
  try {
    delete process.env.SP_MAX_BOTS;
    process.env.SP_MAX_BOTS_TOTAL = '6';
    process.env.SP_MAX_BOTS_PER_ADDR = '3';
    const mine = room('k1', human(), bot, bot);
    const other = room('k2', human(), bot, bot, bot);
    const me = { limitKey: 'k1', addr: '203.0.113.1' };
    assert.equal(botCap(mine, lobby(mine, other, parked), me), null, '2 of mine + 3 others, the parked room not counted');
    const full = room('k1', human(), bot, bot, bot);
    assert.equal(botCap(full, lobby(full, parked), me)?.error, ERR.BOT_LIMIT, 'my network holds 3');
    assert.equal(botCap(full, lobby(full, parked), { limitKey: null })?.error, undefined, 'local peers have no per-network cap');
    const third = room('k3', human(), bot, bot);
    assert.equal(botCap(mine, lobby(mine, other, third), me)?.error, ERR.BOT_LIMIT, '7 live bots ≥ 6');
    assert.equal(botCap(mine, null, me), null, 'without the lobby only SP_MAX_BOTS applies');
    assert.equal(warned.length, 2);
  } finally {
    for (const [k, v] of Object.entries(env)) if (v === undefined) delete process.env[k]; else process.env[k] = v;
  }
});

// ---- match: emote sets ---------------------------------------------------------------------------------------------

test('emote sets: g.emote set "user" is relayed with the emote; the official set adds nothing (upstream shape)', () => {
  const h = makeMatch({ mode: 'coop', humans: 2, seed: 67, fake: true }).start();
  assert.deepEqual(h.m.handle('p_0', { t: 'g.emote', id: 'autochess_battle_happy' }), { ok: true });
  assert.deepEqual(h.lastBc('m.emote'), { t: 'm.emote', playerId: 'p_0', id: 'autochess_battle_happy' });
  assert.deepEqual(h.m.handle('p_1', { t: 'g.emote', id: 'autochess_battle_sad', set: 'user' }), { ok: true });
  assert.equal(h.lastBc('m.emote').set, 'user');
  assert.deepEqual(['user', 'official', undefined, 'x'].map(emoteSet), ['user', 'official', 'official', 'official']);
});

test('emote sets: user pictures for all 36 ids exist on disk, six pages of six', () => {
  const paths = EMOTES.map(userEmoteArt);
  assert.equal(new Set(paths).size, 36);
  for (const p of paths) assert.ok(existsSync(path.join(ROOT, 'public', p)), p);
  assert.deepEqual(USER_EMOTE_PAGES.map((pg) => pg.emotes.length), [6, 6, 6, 6, 6, 6]);
  assert.deepEqual(USER_EMOTE_PAGES.flatMap((pg) => pg.emotes.map((e) => e.id)).sort(), [...EMOTES].sort());
  for (const id of ['__proto__', 'happy', null]) assert.equal(userEmoteArt(id), null);
});

// ---- client helpers ------------------------------------------------------------------------------------------------

describe('client helpers', () => {
  test('chat: mergeLines / feedLines / pinnedLines / unreadCount / historySeen / notifiesChat / isChatHotkey', async () => {
    const { mergeLines, feedLines, pinnedLines, unreadCount, historySeen, notifiesChat, isChatHotkey, FEED_MS } = await mod('ui/chat.js');
    const l = (seq, playerId = 'g', rx = 0) => ({ seq, playerId, name: playerId, text: `t${seq}`, at: seq, rx });
    assert.deepEqual(mergeLines([l(2), l(1)], [l(3), l(2)]).map((x) => x.seq), [1, 2, 3], 'sorted, deduplicated');
    assert.deepEqual(mergeLines([], [l(1), l(2), l(3)], 2).map((x) => x.seq), [2, 3], 'keeps the newest');
    assert.deepEqual(mergeLines([], [null, { seq: 'x' }, { seq: 4 }]), [], 'malformed lines dropped');
    const now = 60 * 60_000;
    const lines = [l(1, 'g', 0), l(2, 'h', now - 10), l(3, 'g', now - FEED_MS - 1), l(4, 'g', now - 10), l(5, 'g', now - 5)];
    assert.deepEqual(feedLines(lines, { myId: 'h', seenSeq: 0, now }).map((x) => x.seq), [4, 5], 'others, fresh, not history');
    assert.deepEqual(feedLines(lines, { myId: 'h', seenSeq: 4, now }).map((x) => x.seq), [5]);
    const recent = lines.map((line) => ({ ...line, at: now - 30 * 60_000 + line.seq }));
    assert.deepEqual(pinnedLines(recent, now).map((x) => x.seq), [3, 4, 5], 'the latest three eligible messages, mine or history included');
    assert.deepEqual(pinnedLines([...recent, { ...recent[4], seq: 6, kind: 'faction' }], now).map((x) => x.seq), [3, 4, 5], 'faction picks left out');
    assert.deepEqual(pinnedLines(recent, now + 3).map((x) => x.seq), [4, 5], 'messages exactly 30 minutes old or older are left out');
    assert.deepEqual(pinnedLines(recent, now + 5), []);
    assert.equal(unreadCount(lines, 'h', 1), 3);
    assert.equal(historySeen([], [l(1), l(2), l(3)], 0), 3, 'history on joining is read');
    assert.equal(historySeen([l(1), l(4)], [l(1), l(2), l(3)], 1), 3, 'missed lines from a resync are read');
    assert.equal(historySeen([l(1), l(2), l(3)], [l(1), l(2), l(3)], 1), 1, 'lines already received keep their unread state');
    const ring = (line, o = {}) => notifiesChat(line, { myId: 'h', known: [l(1)], factionAlerts: false, ...o });
    assert.equal(ring(l(2, 'g')), true, "another player's new line");
    assert.equal(ring(l(2, 'h')), false, 'my own line');
    assert.equal(ring(l(1, 'g')), false, 'a line already kept');
    assert.equal(ring({ seq: 'x', playerId: 'g' }), false, 'malformed');
    assert.equal(ring({ ...l(2, 'g'), kind: 'faction' }), false, 'a faction pick: only with its switch');
    assert.equal(ring({ ...l(2, 'g'), kind: 'faction' }, { factionAlerts: true }), true);
    const doc = { querySelector: () => null };
    const key = (o) => ({ key: 'Enter', target: { tagName: 'DIV' }, ...o });
    assert.equal(isChatHotkey(key(), doc), true);
    assert.equal(isChatHotkey(key({ target: { tagName: 'INPUT' } }), doc), false, 'typing elsewhere');
    assert.equal(isChatHotkey(key({ target: { tagName: 'BUTTON' } }), doc), false, 'Enter on a focused button clicks it');
    assert.equal(isChatHotkey(key({ isComposing: true }), doc), false, 'IME composition');
    assert.equal(isChatHotkey(key({ shiftKey: true }), doc), false);
    assert.equal(isChatHotkey(key(), { querySelector: () => ({}) }), false, 'a dialog is open');
    assert.equal(isChatHotkey({ key: 'a', target: {} }, doc), false);
  });

  test('resources: download sources, order and list validation', async () => {
    const { sourcesOf, priorityOf, validPath, validEntry } = await mod('resources.js');
    const raw = 'https://raw.githubusercontent.com/yuanyan3060/ArknightsGameResource/main/avatar/char_002_amiya.png';
    assert.deepEqual(sourcesOf({ p: '/assets/char/avatar/x.png', u: raw }),
      ['https://cdn.jsdelivr.net/gh/yuanyan3060/ArknightsGameResource@main/avatar/char_002_amiya.png', raw], 'jsDelivr, then GitHub raw, never this server');
    const voice = 'https://raw.githubusercontent.com/ArknightsAssets/ArknightsAssets2/voice/assets/dyn/audio/x.mp3';
    assert.deepEqual(sourcesOf({ p: '/assets/audio/x.mp3', u: voice }), [voice], 'no jsDelivr mirror of the voice branch');
    assert.deepEqual(sourcesOf({ p: '/assets/local/map/autochess/a.png' }), ['/assets/local/map/autochess/a.png'], 'local files from this server');
    assert.deepEqual(sourcesOf({ p: '/assets/x.png', u: 'https://example.com/x.png' }), [], 'unknown hosts are never fetched');
    // the audio's second source (resource-entries.js PRTS_AUDIO): the page fetches it as it is, the worker falls back to
    // this server — the worker's copy of the pattern must accept the same URLs
    const { PRTS_AUDIO } = await mod('resource-entries.js');
    const prts = PRTS_AUDIO + 'voice/char_4152_morphs/cn_001.mp3';
    assert.deepEqual(sourcesOf({ p: '/assets/audio/voice/jp/char_4152_morphs/cn_001.mp3', u: prts }), [prts], 'PRTS audio, as it is');
    assert.deepEqual(sourcesOf({ p: '/assets/x.png', u: PRTS_AUDIO.replace('/audio/', '/x/') + 'x.png' }), [], 'only PRTS audio');
    const vm = await import('node:vm');
    const worker = { self: { addEventListener: () => {} } };
    vm.runInNewContext(readFileSync(path.join(ROOT, 'public', 'resource-worker.js'), 'utf8'), worker);
    assert.deepEqual([...worker.sourcesOf({ p: '/assets/a.mp3', u: prts })], [prts, '/assets/a.mp3'], 'the worker: PRTS audio, then this server');
    const order = ['/assets/audio/bgm/a.mp3', '/assets/spine/x.skel', '/assets/local/map/a.png', '/assets/char/avatar/a.png', '/assets/ui/a.png', '/img/emotes/a0.webp']
      .sort((a, b) => priorityOf(a) - priorityOf(b));
    assert.deepEqual(order.map(priorityOf), [0, 0, 1, 2, 3, 5]);
    for (const p of ['/assets/ui/a.png', '/assets/local/map/x y.png', '/img/emotes/a0.webp']) assert.equal(validPath(p), true, p);
    for (const p of ['//evil.host/x.png', '/assets/../server/index.js', '/assets/./a.png', '/assets/a.png?x', '/assets/a%2e.png', '/assets/a\\b.png',
      '/js/main.js', '/img/other.png', 'assets/a.png', null]) assert.equal(validPath(p), false, String(p));
    const h = 'a'.repeat(64);
    assert.equal(validEntry({ p: '/assets/a.png', s: 1, h }), true);
    assert.equal(validEntry({ p: '/assets/a.png', s: 1, h, u: raw }), true);
    assert.equal(validEntry({ p: '/assets/a.png', s: 1, h, u: 'https://evil.host/a.png' }), false, 'unknown upstream host');
    assert.equal(validEntry({ p: '/assets/a.png', s: 1, h: 'xyz' }), false, 'bad hash');
    assert.equal(validEntry({ p: '/assets/a.png', h }), false, 'no size');
  });

  test('resource worker: a cached file is served only when its hash is the listed one; a page load revalidates the list', async () => {
    const { createHash } = await import('node:crypto');
    const vm = await import('node:vm');
    const sha = (s) => createHash('sha256').update(s).digest('hex');
    let list = { files: [{ p: '/assets/local/fx/a.json', s: 3, h: sha('new') }] }, listTag = '"1"', listFetches = 0;
    const idb = fakeIndexedDB();
    idb.seed('/assets/local/fx/a.json', 'old', sha('old'), 'application/json');
    const handlers = {};
    const ctx = {
      self: { location: { origin: 'https://x.test' }, addEventListener: (k, f) => { handlers[k] = f; }, skipWaiting: async () => {}, clients: { claim: async () => {} } },
      indexedDB: idb.indexedDB, caches: { match: async () => undefined },
      fetch: async (url) => {
        const u = typeof url === 'string' ? url : url.url;
        if (u === '/assets/browser-resources.json') { listFetches++; return new Response(JSON.stringify(list), { headers: { ETag: listTag } }); }
        if (u === '/assets/local/fx/a.json') return new Response('new');
        return new Response('server', { status: 200 });
      },
      Response, Headers, URL, AbortSignal, crypto: globalThis.crypto, decodeURIComponent,
    };
    vm.runInNewContext(readFileSync(path.join(ROOT, 'public', 'resource-worker.js'), 'utf8'), ctx);
    const get = async (p, mode = 'cors') => {
      let out = null;
      handlers.fetch({ request: { method: 'GET', mode, destination: '', url: `https://x.test${p}`, headers: new Headers() }, respondWith: (r) => { out = r; } });
      return out && (await out).text();
    };
    const { PAST_WORKER } = await mod('resources.js');
    assert.equal(await get('/assets/local/fx/a.json' + PAST_WORKER), null,
      'the page\'s download (a query string) is left to the network — docs/rules/render.md 「서버 출처 파일은 미리 받기만 받아 씀」');
    assert.equal(await get('/assets/bundles/text-local-0123456789ab.pack'), null,
      'a bundle (a type the cache never answers) is left to the network, not passed through respondWith — docs/rules/render.md 「리소스 묶음 받기」');
    assert.equal(await get('/assets/local/fx/a.json'), 'new', 'the old deploy\'s copy is fetched again, not served');
    assert.deepEqual(idb.files().get('/assets/local/fx/a.json'), { h: sha('new'), body: 'new' }, 'and the store holds the listed version, with its hash');
    assert.equal(await get('/assets/local/fx/a.json'), 'new');
    assert.equal(listFetches, 1);
    // the next deploy changes the file again: a page load (a reload) revalidates the list before the cache answers
    list = { files: [{ p: '/assets/local/fx/a.json', s: 5, h: sha('newer') }] }; listTag = '"2"';
    ctx.fetch = ((f) => async (url) => (url === '/assets/local/fx/a.json' ? new Response('newer') : f(url)))(ctx.fetch);
    assert.equal(await get('/assets/local/fx/a.json'), 'new', 'within the list\'s age the worker keeps the last list');
    await get('/', 'navigate');
    assert.equal(await get('/assets/local/fx/a.json'), 'newer', 'after a page load: the list again, the new file');
    assert.equal(listFetches, 2);
    await get('/', 'navigate');
    assert.equal(await get('/assets/local/fx/a.json'), 'newer', 'an unchanged list (same ETag) keeps the parsed one');
    // the page's report asks for the answer counts (resources.js askWorker)
    let counts = null;
    handlers.message({ data: { t: 'sp-res-stats' }, ports: [{ postMessage: (d) => { counts = d; } }] });
    assert.deepEqual({ ...counts }, { hit: 3, stale: 2, fetched: 2, bytes: 8, server: 0, unstored: 0, inflight: 0, db: 'open' });
  });

  test('resources: reconcile lists the stale entries; the cleanup deletes them outside a match and keeps what was replaced since', async () => {
    const { installResources, resourceStatus } = await mod('resources.js');
    const { store } = await mod('store.js');
    const h = (c) => c.repeat(64);
    const origin = 'https://x.test';
    const idb = fakeIndexedDB();
    idb.seed('/assets/a.json', 'x', h('1'));     // changed by the deploy; the worker stores the new one during the match
    idb.seed('/assets/gone.png', 'x', h('2'));   // left the list
    idb.seed('/assets/old.json', 'x', h('0'));   // changed by the deploy
    idb.seed('/assets/keep.png', 'x', h('4'));
    const stored = () => [...idb.files().keys()].sort();
    const list = { files: [{ p: '/assets/a.json', s: 1, h: h('5') }, { p: '/assets/old.json', s: 1, h: h('3') }, { p: '/assets/keep.png', s: 1, h: h('4') }] };
    const saved = { window: globalThis.window, location: globalThis.location, indexedDB: globalThis.indexedDB, fetch: globalThis.fetch,
      navigator: Object.getOwnPropertyDescriptor(globalThis, 'navigator') };
    const before = store.get();
    try {
      globalThis.window = { isSecureContext: true };
      globalThis.location = { origin };
      globalThis.indexedDB = idb.indexedDB;
      Object.defineProperty(globalThis, 'navigator', { value: { serviceWorker: { register: async () => {} } }, configurable: true });
      globalThis.fetch = async (u) => (u === '/assets/browser-resources.json' ? new Response(JSON.stringify(list)) : new Response('', { status: 404 }));
      store.set({ session: { entered: true }, room: { inMatch: true } });   // a match is on screen
      await installResources();
      const s0 = resourceStatus();
      assert.deepEqual([s0.reconcile.keys, s0.reconcile.stale], [4, 3]);
      assert.equal(stored().length, 4, 'reconcile deletes nothing itself');
      assert.equal(s0.download.queued, 2, 'a.json and old.json');
      await new Promise((r) => setTimeout(r, 300));
      assert.equal(resourceStatus().cleanup.held, true);
      assert.equal(stored().length, 4, 'no deletion while a match is on screen');
      idb.seed('/assets/a.json', 'y', h('5')); // the worker stored the listed file on demand meanwhile
      store.set({ session: { entered: true }, room: null });
      for (let i = 0; i < 60 && resourceStatus().cleanup.left > 0; i++) await new Promise((r) => setTimeout(r, 50));
      assert.deepEqual(stored(), ['/assets/a.json', '/assets/keep.png'],
        'the changed and the unlisted entries are deleted; the one the worker replaced since is kept');
      assert.equal(resourceStatus().cleanup.deleted, 2);
      assert.equal(resourceStatus().download.queued, 1, 'and taken as stored: old.json alone is still to download');
    } finally {
      store.set(before);
      for (const k of ['window', 'location', 'indexedDB', 'fetch']) { if (saved[k] === undefined) delete globalThis[k]; else globalThis[k] = saved[k]; }
      if (saved.navigator) Object.defineProperty(globalThis, 'navigator', saved.navigator); else delete globalThis.navigator;
    }
  });

  test('resources: an upstream file every source serves with other bytes is not downloaded again until the list changes', async () => {
    const { installResources, acceptResources, resStore, resourceStatus, PAST_WORKER } = await mod('resources.js');
    const { store } = await mod('store.js');
    const { createHash } = await import('node:crypto');
    const sha = (s) => createHash('sha256').update(s).digest('hex');
    const origin = 'https://x.test';
    const raw = (n) => `https://raw.githubusercontent.com/o/r/main/${n}`;
    const idb = fakeIndexedDB();
    // drift.png: both sources serve other bytes; down.png: one source fails on the network; local.json: this server's file differs
    let list = { version: 'v1', files: [
      { p: '/assets/drift.png', s: 3, h: sha('old'), u: raw('drift.png') },
      { p: '/assets/down.png', s: 3, h: sha('old'), u: raw('down.png') },
      { p: '/assets/local.json', s: 3, h: sha('old') },
    ] };
    const asked = [];
    const saved = { window: globalThis.window, location: globalThis.location, indexedDB: globalThis.indexedDB, fetch: globalThis.fetch,
      navigator: Object.getOwnPropertyDescriptor(globalThis, 'navigator'), warn: console.warn };
    const before = store.get();
    // settled: the download is done and no reconcile runs (the end of a download may start a resync, whose reconcile
    // the report reads as running until it ends)
    const settled = () => resStore.get().phase === 'done' && resourceStatus().reconcile?.ms !== null;
    const run = async () => {
      await installResources();
      if (resStore.get().phase !== 'done') await acceptResources();
      for (let i = 0; i < 100 && !settled(); i++) await new Promise((r) => setTimeout(r, 20));
    };
    try {
      globalThis.window = { isSecureContext: true };
      globalThis.location = { origin };
      globalThis.indexedDB = idb.indexedDB;
      Object.defineProperty(globalThis, 'navigator', { value: { serviceWorker: { register: async () => {} } }, configurable: true });
      console.warn = () => {};
      globalThis.fetch = async (u) => {
        if (u === '/assets/browser-resources.json') return new Response(JSON.stringify(list));
        asked.push(u);
        if (u.includes('down.png') && u.startsWith('https://cdn.jsdelivr.net/')) throw new TypeError('network');
        return new Response('new');
      };
      store.set({ session: { entered: true }, room: null });
      await run();
      assert.equal(asked.filter((u) => u.includes('drift.png')).length, 2, 'jsDelivr and GitHub raw were asked');
      assert.deepEqual(asked.filter((u) => u.startsWith('/')), ['/assets/local.json' + PAST_WORKER],
        'this server\'s file is requested past the resource worker (a query string), else the worker hashes and stores it and the page does it again'
        + ' — docs/rules/render.md 「서버 출처 파일은 미리 받기만 받아 씀」');
      const differ = idb.storeOf('meta').get('differ');
      assert.deepEqual(Object.keys(differ), ['/assets/drift.png'],
        'only the upstream file every source answered with other bytes is recorded (a network failure or this server\'s file is tried again)');
      assert.equal(resourceStatus().download.queued, 2, 'the recorded file leaves the queue');
      asked.length = 0;
      await run();
      assert.equal(asked.some((u) => u.includes('drift.png')), false, 'the next visit does not download it again');
      assert.ok(asked.some((u) => u.includes('down.png')) && asked.includes('/assets/local.json' + PAST_WORKER), 'the other failures are tried again');
      assert.equal(resourceStatus().reconcile.differ, 1);
      // the list names another hash for it (the file was rebuilt): tried again
      list = { version: 'v2', files: list.files.map((f) => (f.p === '/assets/drift.png' ? { ...f, h: sha('new') } : f)) };
      asked.length = 0;
      await run();
      assert.ok(asked.some((u) => u.includes('drift.png')), 'a changed list entry is downloaded again');
      assert.equal(idb.files().get('/assets/drift.png').body, 'new');
      assert.equal(resourceStatus().reconcile.differ, 0, 'and its record is dropped');
    } finally {
      store.set(before);
      console.warn = saved.warn;
      for (const k of ['window', 'location', 'indexedDB', 'fetch']) { if (saved[k] === undefined) delete globalThis[k]; else globalThis[k] = saved[k]; }
      if (saved.navigator) Object.defineProperty(globalThis, 'navigator', saved.navigator); else delete globalThis.navigator;
    }
  });

  test('room: SP_MAX_BOTS facts (room.state maxBots)', async () => {
    const { roomFacts } = await mod('screens/room.js');
    const room = { code: 'ABCD', hostId: 'h', mode: 'coop', difficulty: 'HARD', seats: [
      { seat: 0, playerId: 'h', name: 'Host', isBot: false, ready: false, connected: true },
      { seat: 1, playerId: 'g', name: 'Guest', isBot: false, ready: false, connected: true },
      null,
      { seat: 3, playerId: 'ai_1', name: 'AI·华法琳', isBot: true, ready: true, connected: true },
    ] };
    assert.equal(roomFacts(room, 'h').maxBots, null);
    assert.equal(roomFacts(room, 'h').canAddBot, true, 'no limit: the seats alone limit the AI');
    assert.equal(roomFacts({ ...room, maxBots: 1 }, 'h').canAddBot, false, '1 AI already seated');
    assert.equal(roomFacts({ ...room, maxBots: 2 }, 'h').canAddBot, true);
    assert.equal(roomFacts({ ...room, maxBots: 2 }, 'g').canAddBot, false, 'guests never add AI');
    assert.equal(roomFacts({ ...room, maxBots: 0 }, 'h').botCount, 1);
  });

  test('activeBubbles carries the emote set', async () => {
    const { activeBubbles } = await mod('ui/gameLogic.js');
    const m = activeBubbles([{ seq: 1, playerId: 'a', id: 'hello', at: 9_000, set: 'user' }], 10_000, 3000);
    assert.equal(m.get('a').set, 'user');
  });
});

// ---- emote wheel tabs (public/js/ui/emotes.js) ------------------------------------------------------------------------

describe('operator voice: Korean / Japanese / off and the 休整期 lines on upstream #73 (tools/assets/voice.mjs, public/js/voice.js)', () => {
  test('pipeline: the Japanese twin mirrors the build voice slot for slot (rel + source folder); empty slots and voice misses are tidied', async () => {
    const { voiceTwin, tidyVoice } = await import('../tools/assets/voice.mjs');
    const leaf = (lang, dir, n) => ({ alts: [{ rel: `audio/voice/${lang}/char_002_amiya/cn_0${n}.mp3`, urls: [`https://raw.x/voice/assets/dyn/audio/sound_beta_2/${dir}/char_002_amiya/cn_0${n}.mp3`], kind: 'audio', bytes: 9 }] });
    const kr = { char_002_amiya: { start: leaf('kr', 'voice_kr', 20), place: [leaf('kr', 'voice_kr', 23), leaf('kr', 'voice_kr', 24)] } };
    const jp = voiceTwin(kr, 'kr', 'jp');
    assert.equal(jp.char_002_amiya.start.alts[0].rel, 'audio/voice/jp/char_002_amiya/cn_020.mp3');
    assert.match(jp.char_002_amiya.place[1].alts[0].urls[0], /sound_beta_2\/voice\/char_002_amiya\/cn_024\.mp3$/, 'Japanese = the default voice folder');
    assert.equal(jp.char_002_amiya.place[1].alts[0].bytes, undefined, 'no size carried over from the other dub');
    assert.equal(kr.char_002_amiya.start.alts[0].rel, 'audio/voice/kr/char_002_amiya/cn_020.mp3', 'the build voice is untouched');
    // the audio's sources (docs/rules/render.md 「오디오 둘째 출처 PRTS」): aa2's voice branch, then PRTS — never for the Korean
    // dub PRTS lacks; the Japanese twin of a Korean line gets its own sources, PRTS included
    const { audioUrls } = await import('../tools/assets/plan.mjs');
    const { PRTS_AUDIO } = await mod('resource-entries.js');
    const aa2 = 'https://raw.githubusercontent.com/ArknightsAssets/ArknightsAssets2/voice/assets/dyn/audio/sound_beta_2/';
    assert.deepEqual(audioUrls('player/p_atk/x.mp3'), [aa2 + 'player/p_atk/x.mp3', PRTS_AUDIO + 'player/p_atk/x.mp3'], 'aa2, then PRTS');
    assert.deepEqual(audioUrls('voice_kr/c/cn_001.mp3'), [aa2 + 'voice_kr/c/cn_001.mp3'], 'no PRTS for the Korean dub');
    const jp2 = voiceTwin({ c: { start: { alts: [{ rel: 'audio/voice/kr/c/cn_001.mp3', urls: audioUrls('voice_kr/c/cn_001.mp3'), kind: 'audio' }] } } }, 'kr', 'jp', audioUrls);
    assert.deepEqual(jp2.c.start.alts[0].urls, [aa2 + 'voice/c/cn_001.mp3', PRTS_AUDIO + 'voice/c/cn_001.mp3'], 'the twin: aa2, then PRTS');
    const body = { audio: { voice: { a: { select: '/k', place: ['/k1', null] }, b: { select: null } }, voiceJp: { a: { select: null, place: [] } } } };
    const resolved = { misses: ['audio.voiceJp.a.select', 'audio.voice.b.select', 'chars.x.avatar'] };
    const r = tidyVoice(body, resolved);
    assert.deepEqual(body.audio.voice, { a: { select: '/k', place: ['/k1'] } });
    assert.deepEqual(body.audio.voiceJp, {});
    assert.deepEqual(resolved.misses, ['chars.x.avatar']);
    assert.deepEqual(r, { lines: 2, missing: 2 });
  });

  test('client: preference, the chosen dub feeds audio.voice, download filter', async () => {
    const { sanitizeVoice, voiceTableOf, voiceWanted, wantedFiles, voiceStore } = await mod('voice.js');
    const { audio } = await mod('audio.js');
    assert.deepEqual(sanitizeVoice(null), { lang: 'kr' });
    assert.deepEqual(sanitizeVoice({ lang: 'jp', vol: 2 }), { lang: 'jp' });
    assert.equal(sanitizeVoice({ lang: 'cn' }).lang, 'kr');
    const m = { audio: { voice: { c: { select: ['/k1', '/k2'] } }, voiceJp: { c: { select: '/j1' } } } };
    assert.deepEqual(voiceTableOf(m, 'kr'), m.audio.voice);
    assert.deepEqual(voiceTableOf(m, 'jp'), m.audio.voiceJp);
    assert.equal(voiceTableOf(m, 'off'), null);
    // an operator the Korean dub lacks speaks Japanese with Korean picked — the whole operator, never line by line
    // (maintainer decision 2026-11-13)
    const m2 = { audio: { voice: { c: { select: '/k1' }, e: {} }, voiceJp: { c: { select: '/j1', place: '/j2' }, d: { select: '/jd' }, e: { select: '/je' } } } };
    assert.deepEqual(voiceTableOf(m2, 'kr'), { c: { select: '/k1' }, d: { select: '/jd' }, e: { select: '/je' } });
    assert.ok(voiceTableOf(m2, 'kr') === voiceTableOf(m2, 'kr'), 'built once per manifest');
    assert.deepEqual(voiceTableOf(m2, 'jp'), m2.audio.voiceJp);
    assert.equal(typeof audio.voiceTable, 'function', 'voice.js hands audio.voice() the chosen table');
    const prev = voiceStore.get();
    try {
      voiceStore.set({ lang: 'jp' });
      assert.equal(voiceWanted({ p: '/assets/audio/voice/jp/c/cn_021.mp3' }), true);
      assert.equal(voiceWanted({ p: '/assets/audio/voice/kr/c/cn_021.mp3' }), false);
      assert.equal(voiceWanted({ p: '/assets/audio/sfx/x.mp3' }), true, 'other files untouched');
      voiceStore.set({ lang: 'off' });
      assert.equal(voiceWanted({ p: '/assets/audio/voice/jp/c/cn_021.mp3' }), false);
      // Korean: the Japanese files of an operator without Korean ones come along
      const listed = ['/assets/audio/voice/kr/c/cn_021.mp3', '/assets/audio/voice/jp/c/cn_021.mp3', '/assets/audio/voice/jp/d/cn_021.mp3', '/assets/audio/sfx/x.mp3'].map((p) => ({ p }));
      voiceStore.set({ lang: 'kr' });
      assert.deepEqual(wantedFiles(listed).map((f) => f.p), ['/assets/audio/voice/kr/c/cn_021.mp3', '/assets/audio/voice/jp/d/cn_021.mp3', '/assets/audio/sfx/x.mp3']);
      voiceStore.set({ lang: 'jp' });
      assert.deepEqual(wantedFiles(listed).map((f) => f.p), ['/assets/audio/voice/jp/c/cn_021.mp3', '/assets/audio/voice/jp/d/cn_021.mp3', '/assets/audio/sfx/x.mp3']);
    } finally { voiceStore.set(prev); }
  });

  test('client: 选中 lines on a tap only — a tapped piece / battle operator (a re-tap too), none on a drag start or a purchase / reward (owner 2026-10-08)', async () => {
    const v = await mod('voice.js');
    const { audio } = await mod('audio.js');
    const calls = [];
    const orig = audio.voice;
    audio.voice = (id, slot, o) => { calls.push([id, slot, o?.unitKey]); return true; };
    try {
      v.voiceForPiece({ kind: 'item', id: 'x' });
      v.voiceForPiece({ kind: 'token', id: 'x' });
      v.voiceForUnit({ side: 'enemy', spine: 'enemy_1007_slime' }, 3);
      v.voiceForUnit({ side: 'ally', kind: 'token', spine: 'token_10000_silent_healrb' }, 4);
      assert.equal(calls.length, 0);
      assert.equal(v.voiceForBuy, undefined, 'no 部署 line on a purchase / reward');
      const { data } = await mod('data.js');
      const lookup = data.lookup;
      data.lookup = (name, id) => (name === 'chess' && id === 'chess_x' ? { charId: 'char_002_amiya' } : lookup.call(data, name, id));
      try {
        v.voiceForPiece({ kind: 'chess', id: 'chess_x', uid: 7 });
        v.voiceForUnit({ side: 'ally', kind: 'op', spine: 'char_002_amiya' }, 12);
      } finally { data.lookup = lookup; }
      assert.deepEqual(calls, [['char_002_amiya', 'select', 'prep:7'], ['char_002_amiya', 'select', 'battle:12']]);
    } finally { audio.voice = orig; }
    const game = familySource('public/js/screens/game.js');
    const dragStart = game.slice(game.indexOf("view.on('pieceDragStart'"), game.indexOf("view.on('pieceDragStart'") + 600);
    assert.ok(!/voiceFor/.test(dragStart), 'no line when a drag to place starts');
    assert.match(game, /\n\s+const tapped = L\.placeCtx\?\.pieces\.get\(e\.uid\)\?\.piece;\n(\s+\/\/.*\n)*\s+voiceForPiece\(tapped, tapped && tapped\.kind !== 'item' && tapped\.kind !== 'token' \? ownShown\(tapped\.id\) : null\);/,
      'every tap, the re-tap of the selected one too — in the voice of what the piece shows');
    assert.match(game, /if \(isCombatPhase\(live\.current\.pub\?\.phase\)\) voiceForUnit\(e\.unit, e\.unitId\);/);
    assert.ok(!/voice=\$\{combat\}/.test(game), "the detail panel's once-per-target line is replaced by the tap's");
  });

  test('client: a 自选 / 补位 piece speaks and casts as the operator it fields', async () => {
    const v = await mod('voice.js');
    const { audio } = await mod('audio.js');
    const { skillVoiceType } = await import('../public/js/voicePolicy.js');
    const { diyRecordOf } = await import('../shared/diy.js');
    const { standInRecord } = await import('../shared/standIn.js');
    const chess = JSON.parse(readFileSync(path.join(ROOT, 'data', 'chess.json'), 'utf8'));
    const backups = JSON.parse(readFileSync(path.join(ROOT, 'data', 'backups.json'), 'utf8'));
    const slot = chess.chess_char_6_diy1_a;
    assert.equal(slot.charId, null, '0.2.0: a 自选 slot record has no operator of its own');
    assert.equal(v.chessVoiceId(slot.chessId), null);
    const wang = diyRecordOf(slot, { charId: 'char_2027_wang', skillIndex: 0, uniEquipId: null }, { chess, backups });
    const titi = chess.chess_char_5_02_a; // 补位: 预备干员-术师 (char_604_ccast) fields for it
    const si = standInRecord(titi, backups);
    assert.equal(si.charId, 'char_604_ccast');
    const calls = [];
    const orig = audio.voice;
    audio.voice = (id, s, o) => { calls.push([id, s, o?.unitKey]); return true; };
    try {
      v.voiceForPiece({ kind: 'chess', id: slot.chessId, uid: 2 }, wang);
      v.voiceForPiece({ kind: 'chess', id: titi.chessId, uid: 1 }, si);
    } finally { audio.voice = orig; }
    assert.deepEqual(calls, [['char_2027_wang', 'select', 'prep:2'], ['char_604_ccast', 'select', 'prep:1']],
      "the 自选 operator's line; the stand-in's (no voice bank: silent, like its battle unit) — not the replaced operator's");
    // the battle's skill voice type: the fielded operator's skill at the chess's status, by the unit's skill index
    const type = (rec, def, i) => skillVoiceType(v.unitSkillOf(rec, def, i, backups));
    assert.equal(type(slot, 'char_2027_wang', 0), 'SKILL_PASSIVE_IMP', '望 S1 AUTO (SP 21)');
    assert.equal(type(slot, 'char_2027_wang', 1), 'SKILL_PASSIVE_IMP', '望 S2 AUTO (SP 17)');
    assert.equal(type(slot, 'char_2027_wang', 2), 'SKILL_ACTIVE', '望 S3 MANUAL');
    assert.equal(type(slot, 'char_1035_wisdel', 0), 'SKILL_PASSIVE_NOR', '维什戴尔 S1 AUTO (SP 4)');
    assert.equal(type(chess.chess_char_5_diy1_a, 'char_4132_ascln', 0), 'SKILL_PASSIVE_IMP', '阿斯卡纶 S1 AUTO (SP 10)');
    const mostma = chess.chess_char_4_02_a; // own skills MANUAL, its stand-in 预备干员-狙击's S1 AUTO
    assert.equal(type(mostma, standInRecord(mostma, backups).charId, standInRecord(mostma, backups).skill.index), 'SKILL_PASSIVE_IMP');
    assert.equal(type(mostma, mostma.charId, mostma.skill.index), skillVoiceType(mostma.skill), 'an ordinary chess keeps its own record');
    const game = familySource('public/js/screens/game.js');
    assert.match(game, /voiceForPiece\(tapped, [^\n]*ownShown\(tapped\.id\)/, 'the tap passes the record the own piece shows');
  });

  test('client: 部署 line of every operator set on the board in the main prep stage (docs/rules/audio.md 「오퍼레이터 음성」)', async () => {
    const v = await mod('voice.js');
    const { audio } = await mod('audio.js');
    const calls = [];
    const orig = audio.voice;
    audio.voice = (id, slot, o) => { calls.push([id, slot, o?.unitKey]); return true; };
    try {
      v.voiceForPlace({ kind: 'item', defId: 'x' }, 1);
      v.voiceForPlace({ kind: 'token', spine: 'token_10064_wang_stone1' }, 2);
      v.voiceForPlace(null, 3);
      assert.equal(calls.length, 0, 'no line for an item / summon');
      v.voiceForPlace({ kind: 'chess', defId: 'chess_diy_wang_6_a', spine: 'char_2027_wang' }, 7);
      assert.deepEqual(calls, [['char_2027_wang', 'place', 'prep:7']], 'the model shown speaks (a 自选 slot: its operator)');
    } finally { audio.voice = orig; }
    const game = familySource('public/js/screens/game.js');
    // every dummy the client sets on a battle-field tile in the main prep stage (test/local-patch-audio.test.js has the
    // states that bring one); the prep's main stage starts after the state it opens with
    assert.match(game, /if \(e\?\.area === 'board' && e\.built && prepMainRef\.current\) voiceForPlace\(e\.unit, e\.uid\);/);
    assert.equal((game.match(/voiceForPlace\(/g) || []).length, 1, 'no other path (a purchase, a return, the lineup after a battle) speaks');
  });

  test('client: 结算 lines wait for the won settlement (silent at a round\'s end, none for a knocked-out player)', async () => {
    const v = await mod('voice.js');
    const { audio } = await mod('audio.js');
    const { store, emptyMatch } = await mod('store.js');
    const held = { charId: 'char_002_amiya', slot: 'resultThree' };
    const won = (alive = true) => ({ victory: true, players: [{ playerId: 'p1', alive }, { playerId: 'p2', alive: true }] });
    assert.deepEqual(v.matchEndVoice(held, won(), 'p1'), held);
    assert.equal(v.matchEndVoice(held, won(false), 'p1'), null, 'knocked out during the run: nothing');
    assert.equal(v.matchEndVoice(held, { ...won(), victory: false }, 'p1'), null, 'a lost run: nothing');
    assert.equal(v.matchEndVoice(null, won(), 'p1'), null);
    assert.equal(v.matchEndVoice({ ...held, slot: 'resultLose' }, won(), 'p1').slot, 'resultTwo', '行动失败 never on a win');
    const game = familySource('public/js/screens/game.js');
    assert.ok(!/audio\.voice\(charId, resultVoiceSlot\(/.test(game), 'onResult no longer speaks');
    assert.match(game, /holdResultVoice\(\{ charId, slot: resultVoiceSlot\(/);
    const calls = [];
    const orig = audio.voice;
    audio.voice = (id, slot) => { calls.push([id, slot]); return true; };
    try {
      v.holdResultVoice({ charId: 'char_002_amiya', slot: 'resultTwo' });
      v.holdResultVoice({ charId: 'char_002_amiya', slot: 'resultThree' }); // the last battle's line wins
      v.playMatchEndVoice(won(), 'p1');
      v.playMatchEndVoice(won(), 'p1'); // once
      assert.deepEqual(calls, [['char_002_amiya', 'resultThree']]);
      store.set({ match: { ...emptyMatch(), public: { phase: 'PREP' } } });
      v.holdResultVoice(held);
      store.set({ match: emptyMatch() }); // left the match: the kept line goes
      v.playMatchEndVoice(won(), 'p1');
      assert.equal(calls.length, 1);
    } finally { audio.voice = orig; store.set({ match: emptyMatch() }); }
  });
});

describe('official shop look (public/js/ui/shopArt.js, css/shop-art.css)', () => {
  test('sprite variables from the web manifest (+ the local cost hexagon); none without the frames; the watermark is the 特质 type icon', async () => {
    const { data } = await mod('data.js');
    const { shopArt, garrisonMarkUrl } = await mod('ui/shopArt.js');
    const get = data.get, lookup = data.lookup;
    const ui = { 'shopCard/frame_lv1': '/f1.png', 'shopPanel/bg_close': '/c.png', 'shopPanel/refresh_bg_normal': '/r.png', 'garrisonTypeIcon/icon_gold': '/g.png' };
    try {
      let local = { groups: { 'ui/battle': { cost_bg_1: { path: '/l/c1.png' } } } };
      data.get = (n) => (n === 'assets' ? { ui } : n === 'local' ? local : get.call(data, n));
      data.lookup = (n, id) => (n === 'garrisons' && id === 'g1' ? { eventTypeIcon: 'icon_gold' } : lookup.call(data, n, id));
      const a = shopArt();
      assert.match(a.cls, /has-shop-art/);
      assert.match(a.cls, /has-shop-cost/);
      assert.match(a.style, /--sa-card-frame1:url\("\/f1\.png"\)/);
      assert.match(a.style, /--sa-cost:url\("\/l\/c1\.png"\)/);
      assert.equal(garrisonMarkUrl({ garrisonIds: ['g1'] }), '/g.png');
      assert.equal(garrisonMarkUrl({ garrisonIds: [] }), null);
      local = { groups: {} };
      data.get = (n) => (n === 'assets' ? { ui: { 'shopCard/frame_lv1': '/f1.png' } } : n === 'local' ? local : get.call(data, n));
      assert.deepEqual(shopArt(), { cls: '', style: '' }, 'without the close box / buttons the bar keeps the upstream look');
    } finally { data.get = get; data.lookup = lookup; }
  });
});

describe('official prep-screen HUD (public/js/ui/hudArt.js, css/hud-art.css)', () => {
  test('bond disc board: <max>_<tier> while active, the grey 1_0 ring otherwise; the black icon only at the top tier; no look without the sprites', async () => {
    const { data } = await mod('data.js');
    const { hudArt, bondBoardStyle, bondBoardOf } = await mod('ui/hudArt.js');
    const get = data.get;
    const ui = {};
    for (const k of ['1_0', '2_1', '2_2', '3_1', '4_4']) ui[`bondBoardIcon/${k}`] = `/b/${k}.png`;
    try {
      data.get = (n) => (n === 'assets' ? { ui } : get.call(data, n));
      assert.deepEqual(bondBoardStyle(2, 1), { style: '--bb:url("/b/2_1.png")', full: false });
      assert.deepEqual(bondBoardStyle(2, 2), { style: '--bb:url("/b/2_2.png")', full: true });
      assert.deepEqual(bondBoardStyle(3, 0), { style: '--bb:url("/b/1_0.png")', full: false });
      assert.equal(bondBoardStyle(6, 6).style, '--bb:url("/b/4_4.png")', 'more than 4 tiers: clamped to the 4-tier boards');
      // segments = units to activate (thresholds[0]), lit = units present, full disc once active (KR captures 2026-10-06)
      for (const k of ['3_2', '3_3']) ui[`bondBoardIcon/${k}`] = `/b/${k}.png`;
      assert.deepEqual(bondBoardOf([3, 6], 2, false), { style: '--bb:url("/b/3_2.png")', full: false }, 'core bond, 2 of 3: two of three segments');
      assert.deepEqual(bondBoardOf([3, 6], 6, true), { style: '--bb:url("/b/3_3.png")', full: true }, 'active at its 2nd tier: still the full disc');
      assert.deepEqual(bondBoardOf([2, 3], 1, false), { style: '--bb:url("/b/2_1.png")', full: false }, 'add-on bond: two segments');
      assert.deepEqual(bondBoardOf([2], 0, false).style, '--bb:url("/b/1_0.png")', 'nobody counted: the grey ring');
      assert.deepEqual(bondBoardOf([1], 2, false).style, '--bb:url("/b/1_0.png")', '独行 over its cap: the grey ring');
      // 界面大小 (the PC client's UI_SCALER .9–1): default .9, clamped, steps of .01
      const { sanitizeUiScale } = await mod('ui/hudArt.js');
      assert.deepEqual([sanitizeUiScale(null), sanitizeUiScale('x'), sanitizeUiScale(.5), sanitizeUiScale(1.2), sanitizeUiScale(.954)], [.9, .9, .9, 1, .95]);
      assert.deepEqual(hudArt(), { cls: '', style: '' }, 'without the round bar / ready sprites: upstream look');
      Object.assign(ui, { 'hudPanel/bg_board': '/h/b.png', 'hudPanel/bg_rest': '/h/r.png', 'prepReady/ready_bg': '/h/ok.png' });
      data.get = (n) => (n === 'assets' ? { ui: { ...ui } } : get.call(data, n));
      const a = hudArt();
      assert.equal(a.cls, 'has-hud-art');
      assert.match(a.style, /--ha-board:url\("\/h\/b\.png"\)/);
    } finally { data.get = get; }
  });
});

test('skill sounds: ON_SKILL_START first, then the ability / custom-trigger banks (tools/assets/skill-sfx.mjs)', async () => {
  const { skillStartSounds } = await import('../tools/assets/skill-sfx.mjs');
  const banks = { 'battle.ON_ABILITY_START.sk_a.2': ['a.mp3'], 'battle.ON_CUSTOM_TRIGGER.sk_b[start]': ['b.mp3'], 'battle.ON_ABILITY_START.sk_c': ['c2.mp3'] };
  const audio = { skillBanks: new Map([['sk_c', new Map([['ON_SKILL_START', ['c.mp3']]])]]), bank: (n) => banks[n] || [] };
  assert.deepEqual(skillStartSounds(audio, 'sk_c'), ['c.mp3'], 'the skill start bank wins');
  assert.deepEqual(skillStartSounds(audio, 'sk_a'), ['a.mp3'], 'numbered ability bank');
  assert.deepEqual(skillStartSounds(audio, 'sk_b'), ['b.mp3'], 'custom trigger [start]');
  assert.equal(skillStartSounds(audio, 'sk_none'), null);
});

test('/healthz through the proxy: build only, no counters (server/local-patch.js proxiedRequest)', async () => {
  const { proxiedRequest } = await import('../server/local-patch.js');
  assert.equal(proxiedRequest({ headers: { 'x-forwarded-for': '1.2.3.4' } }), true);
  assert.equal(proxiedRequest({ headers: {} }), false, 'in-container checks keep the counters');
  const srv = await startServer({ port: 0, host: '127.0.0.1', MatchClass: StubMatch, log: { info() {}, warn() {}, debug() {}, error() {} } });
  try {
    const url = `http://127.0.0.1:${srv.port}/healthz`;
    const direct = await (await fetch(url)).json();
    assert.ok('sockets' in direct && 'rooms' in direct && direct.build);
    const viaProxy = await (await fetch(url, { headers: { 'X-Forwarded-For': '1.2.3.4' } })).json();
    // + the deploy's generation for the page (server/local-generation.js): its name and whether it is draining
    assert.deepEqual(Object.keys(viaProxy).sort(), ['app', 'build', 'draining', 'gen', 'local', 'ok', 'version']);
    assert.match(viaProxy.local, /^\d+\.\d+\.\d+$/, '`local` repeats APP_VERSION since 1.2.0 (shared/local.js localVersion) for the deploy script');
    assert.equal(viaProxy.build, direct.build);
  } finally { await srv.close(); }
});

test('debug page: served only with SP_DEBUG_PAGE=1 (server/local-patch.js debugPageHidden)', async () => {
  const { debugPageHidden } = await import('../server/local-patch.js');
  for (const p of ['/debug.html', '/DEBUG.html', '/js/debug.js', '/fxlab.html', '/js/debug/arena.js', '/js/debug/sandbag.js']) {
    assert.equal(debugPageHidden(p, {}), true, `${p} hidden by default`);
    assert.equal(debugPageHidden(p, { SP_DEBUG_PAGE: '1' }), false, `${p} served with the flag`);
  }
  assert.equal(debugPageHidden('/js/render/fxplayer.js', {}), false, 'the game files stay');
  assert.equal(debugPageHidden('/', {}), false);
});

describe('emote wheel sets (public/js/ui/emotes.js)', () => {
  const store = new Map();
  globalThis.localStorage = {
    getItem: (k) => (store.has(k) ? store.get(k) : null),
    setItem: (k, v) => { store.set(k, String(v)); },
    removeItem: (k) => { store.delete(k); },
  };
  const manifest = { version: 1, groups: {
    'emoticon/fooldoctor': { pic_fooldoctor_08_battle: { path: '/assets/local/emoticon/fooldoctor/pic_fooldoctor_08_battle.png', w: 115, h: 115 } },
  } };
  const realFetch = globalThis.fetch;

  test('official tab: only the themes with art; user tab: the six user pages; art URLs per set', async () => {
    globalThis.fetch = async (url) => (String(url).endsWith('/local-assets.json')
      ? { ok: true, status: 200, json: async () => manifest } : { ok: false, status: 404, json: async () => ({}) });
    try {
      const { data } = await mod('data.js');
      await data.invalidate('local');
      await data.load('local');
      await data.load('assets').catch(() => {});
      const { emotePages, emoteSetArtUrls } = await mod('ui/emotes.js');
      assert.deepEqual(emotePages('official').map((p) => p.themeId), ['emoticon_foolsday_doctor']);
      assert.equal(emotePages('user'), USER_EMOTE_PAGES);
      assert.deepEqual(emoteSetArtUrls('autochess_battle_fooldoctor_06', 'user'), [userEmoteArt('autochess_battle_fooldoctor_06')]);
      assert.deepEqual(emoteSetArtUrls('autochess_battle_fooldoctor_06', 'official'), ['/assets/local/emoticon/fooldoctor/pic_fooldoctor_08_battle.png']);
    } finally {
      globalThis.fetch = realFetch;
    }
  });
});

// ---- co-op leader HP (server/local-patch.js) -----------------------------------------------------------------------


// ---- “帝国的甲胄” (server/sim/content/enemies/special.js vtskAppear / vtskTriple) -------------------------------------

describe('“帝国的甲胄” barrage and charged triple (docs/rules/sim.md 「“帝国的甲胄”」)', () => {
  const VTSK = 'enemy_10027_vtsk', STEP = 16 / 30;
  const WALL = (id, hp) => chessRec({ id, profession: 'TANK', stats: { atk: 0, maxHp: hp, def: 0, res: 0, blockCnt: 3 }, rangeGrid: [[0, 0]], skill: null });
  const NOATK = () => ({ trait: { noAttack: true } });
  const arena = (units, extra = []) => makeBattle({
    content: 'generic', extraContent: [enemiesMod, simPatch, ...extra], seed: 7, autoFinish: false, timeLimit: 600, captureNoisy: true, hooks: ['damaged'],
    defs: { chess: { t_wall: WALL('t_wall', 2e7), t_wall2: WALL('t_wall2', 1e7) } }, kits: { t_wall: NOATK, t_wall2: NOATK }, units,
  });
  const put = (h, pos) => h.spawn(VTSK, { pos, routeIndex: 0, mods: { speedMul: 0 } });
  const skillHits = (h, e) => h.hooksOf('damaged').filter((c) => c.source === e && !c.dmg.isAttack);
  const near = (a, b, why = '') => assert.ok(Math.abs(a - b) < 0.05, `${why} ${a} ≈ ${b}`);
  /** Record every event of the battle with its time. */
  const record = (h) => { const rec = [], ev = h.b._ev.bind(h.b); h.b._ev = (x) => { rec.push([h.b.time, x]); return ev(x); }; return rec; };

  test('barrage: cast in place of its first attack; 0.8 s + 0.5333 s later the first hit, then every 0.5333 s, 8 at most, the highest-HP ally in the 3×3', () => {
    const h = arena([{ chessId: 't_wall', row: 10, col: 3 }, { chessId: 't_wall2', row: 11, col: 4 }]);
    h.step();
    const rec = record(h);
    const e = put(h, [10, 8]);
    const t0 = h.b.time;
    h.run(1.2);
    assert.equal(skillHits(h, e).length, 0, 'nothing before 1.33 s');
    assert.ok(e.castLeft > 0, 'it casts Skill_1');
    h.run(5);
    const hits = skillHits(h, e);
    assert.equal(hits.length, 8);
    hits.forEach((c, k) => near(c.t - t0, 0.8 + (k + 1) * STEP));
    assert.ok(hits.every((c) => c.target === h.unit('t_wall')), 'the highest-HP ally inside the zone');
    hits.forEach((c) => near(c.amount, e.s.atk));
    const casts = rec.filter(([, x]) => x[0] === 'fx' && x[1] === 'enemySkill' && x[4].id === e.id && x[4].ability === 'Appear');
    assert.equal(casts.length, 1, 'one Appear cast');
    assert.equal(casts[0][1][4].face, h.unit('t_wall').id, 'turned to its target');
    // Skill_1 (6.033 s, event 1.033 s) plays over the 5 s attack interval; its eight empty shots `_triggerDelta` 0.5333 ×
    // that scale apart (Multi*Attack.OnWaitForTriggerDelta: `m_animScale` × it, each wait whole frames — 13.26 is 13)
    const shots = rec.filter(([, x]) => x[0] === 'atk' && x[1] === e.id && x[3] === 'vtskShot').map(([t]) => t - t0);
    assert.equal(shots.length, 8);
    const sc = 5 / 6.033;
    shots.forEach((t, k) => near(t, 1.033 * sc + k * 13 / 30, `shot ${k}`));
    h.run(40);
    assert.equal(rec.filter(([, x]) => x[0] === 'fx' && x[1] === 'enemySkill' && x[4].ability === 'Appear').length, 1, 'once (`_maxTriggerTime` 1)');
  });

  test('barrage: the zone stays where its target stood as it left (AttachToTarget without `_keepUpdate` / `_followTarget`)', () => {
    const h = arena([{ chessId: 't_wall', row: 10, col: 3 }, { chessId: 't_wall2', row: 12, col: 12 }]);
    h.step();
    const e = put(h, [10, 8]);
    h.run(0.1);
    h.b.kill(h.unit('t_wall'), null);
    h.run(7);
    assert.equal(skillHits(h, e).length, 0);
  });

  test('barrage: the projectile is its own — a stun cuts the cast and the empty shots, neither it nor the death of the enemy stops the hits', () => {
    const h = arena([{ chessId: 't_wall', row: 10, col: 3 }]);
    h.step();
    const rec = record(h);
    const e = put(h, [10, 8]), other = h.spawn(VTSK, { pos: [12, 12], routeIndex: 0, mods: { speedMul: 0 } });
    h.run(2);
    const before = skillHits(h, e).length;
    h.b.applyStatus(e, 'stun', 1);
    h.run(0.2);
    assert.ok(!(e.castLeft > 0), 'the cast is cut');
    const atk = e.base.atk;
    h.b.kill(e, null);
    h.run(5);
    assert.ok(other.alive);
    const hits = skillHits(h, e);
    assert.equal(hits.length, 8, `all eight hits (${before} before)`);
    near(hits[7].amount, atk);
    assert.ok(rec.filter(([, x]) => x[0] === 'atk' && x[1] === e.id && x[3] === 'vtskShot').length < 8, 'the empty shots end with the cast');
  });

  test('barrage: with no ally to pick it is cast on itself', () => {
    const h = arena([{ chessId: 't_wall', row: 10, col: 3 }]);
    h.step();
    h.b.kill(h.unit('t_wall'), null);
    const rec = record(h);
    const e = put(h, [10, 8]);
    h.run(0.5);
    const tele = rec.find(([, x]) => x[0] === 'fx' && x[1] === 'telegraph' && x[4].kind === 'barrage');
    assert.ok(tele && Math.abs(tele[1][2] - e.x) < 1e-6 && Math.abs(tele[1][3] - e.y) < 1e-6, 'the zone at its own place');
    assert.ok(e.castLeft > 0);
  });

  test('charged triple: never while unblocked; blocked, the cast itself lands three 100 % hits 0.1 s apart at its clip\'s event', () => {
    const h = arena([{ chessId: 't_wall', row: 10, col: 7 }]);
    h.step();
    const e = put(h, [10, 8]);
    h.run(40);
    assert.equal(e.blockedBy, null);
    assert.equal(skillHits(h, e).length, 8, 'only the barrage');
    assert.ok(h.hooksOf('damaged').some((c) => c.source === e && c.dmg.isAttack), 'it did attack (ranged)');

    const hb = arena([{ chessId: 't_wall', row: 10, col: 7 }]);
    hb.step();
    const rec = record(hb);
    const eb = put(hb, [10, 7]);
    hb.run(45);
    assert.equal(eb.blockedBy, hb.unit('t_wall'));
    const casts = rec.filter(([, x]) => x[0] === 'fx' && x[1] === 'enemySkill' && x[4].ability === 'MultiCombat').map(([t]) => t).filter((t) => t < hb.b.time - 4);
    assert.ok(casts.length >= 2, `casts ${casts.length}`);
    const hits = hb.hooksOf('damaged').filter((c) => c.source === eb);
    for (const t of casts) {
      const got = hits.filter((c) => c.t > t + 1e-6 && c.t < t + 4.9);
      assert.equal(got.length, 3, `the cast at ${t}: three hits and no other (${got.map((c) => (c.t - t).toFixed(2))})`);
      got.forEach((c, i) => { near(c.t - t, 3.033 + i * 0.1); near(c.amount, eb.s.atk); assert.ok(!c.dmg.isAttack && c.target === hb.unit('t_wall')); });
    }
  });

  test('charged triple: a stun before its event gives no hit; a blocker gone leaves no hit on another', () => {
    for (const how of ['stun', 'gone']) {
      const h = arena([{ chessId: 't_wall', row: 10, col: 7 }, { chessId: 't_wall2', row: 10, col: 6 }]);
      h.step();
      const rec = record(h);
      const e = put(h, [10, 7]);
      assert.ok(h.runUntil(() => rec.some(([, x]) => x[0] === 'fx' && x[1] === 'enemySkill' && x[4].ability === 'MultiCombat'), 40), 'cast');
      const n0 = skillHits(h, e).length;
      h.run(1);
      if (how === 'stun') h.b.applyStatus(e, 'stun', 0.5); else h.b.kill(e.blockedBy, null);
      h.run(2.4);
      assert.equal(skillHits(h, e).length, n0, how);
    }
  });
});

// ---- 圣堂剑士 ammo (server/sim/content/enemies.js kitForeverEnhance) ------------------------------------------------

describe('圣堂剑士 spends ammo for 赐我力量！ (server/sim/content/enemies.js kitForeverEnhance)', () => {
  const KEY = 'enemy_10087_hlchgr';
  const WALL = chessRec({ id: 't_wall', profession: 'TANK', stats: { atk: 0, maxHp: 2e7, def: 0, res: 0, blockCnt: 3 }, rangeGrid: [[0, 0]], skill: null });
  const arena = (extra) => makeBattle({
    content: 'generic', extraContent: extra, seed: 7, autoFinish: false, timeLimit: 600,
    defs: { chess: { t_wall: WALL } }, kits: { t_wall: () => ({ trait: { noAttack: true } }) }, units: [{ chessId: 't_wall', row: 10, col: 3 }],
  });
  const put = (h) => h.spawn(KEY, { pos: [10, 8], routeIndex: 0, mods: { speedMul: 0 } });
  const near = (a, b) => assert.ok(Math.abs(a - b) < 1e-6, `${a} ≈ ${b}`);
  const ATK = 400;

  test('5 ammo shown as its SP; every 6 s one cast: ammo −1, ATK +20 %, move speed ×(1 + 20 % × casts), Skill clip; stops at 0 ammo', async () => {
    const { unitTuple } = await import('../server/sim/snapshot.js');
    const { ANIM } = await import('../shared/constants.js');
    const h = arena([enemiesMod]);
    h.step();
    const e = put(h);
    const t0 = h.b.time;
    let tu = unitTuple(e, h.b.time);
    assert.deepEqual([tu[5], tu[6]], [5, 5], 'ammo 5 / 5');
    h.run(5.9);
    near(e.s.atk, ATK);
    h.runUntil(() => e.s.atk > ATK, 1);
    // (cast at 6 s; the ATK comes at its Skill clip's attack event, 0.333 s in — content/enemies.js kitForeverEnhance)
    assert.ok(Math.abs(h.b.time - t0 - 6.333) < 0.06, `first cast at 6 s, its ATK 0.333 s later (${h.b.time - t0})`);
    tu = unitTuple(e, h.b.time);
    assert.equal(tu[5], 4, 'one bullet spent');
    assert.equal(tu[8], ANIM.SKILL, 'plays its Skill clip');
    near(e.s.atk, ATK * 1.2);
    h.run(30);
    near(e.s.atk, ATK * 2);
    assert.equal(e.findBuff('ab:enhance').mods.moveMul, 2, 'FINAL_SCALER move speed 100 % + 5 × 20 %');
    assert.equal(unitTuple(e, h.b.time)[5], 0, 'out of ammo');
    h.run(30);
    near(e.s.atk, ATK * 2);
  });

  test('a trigger while stunned fails: no bullet spent, tried again 6 s later', async () => {
    const { unitTuple } = await import('../server/sim/snapshot.js');
    const h = arena([enemiesMod]);
    h.step();
    const e = put(h);
    h.run(5);
    h.b.applyStatus(e, 'stun', { duration: 2 });
    h.run(2);
    near(e.s.atk, ATK);
    assert.equal(unitTuple(e, h.b.time)[5], 5);
    h.run(5.5);
    near(e.s.atk, ATK * 1.2);
    assert.equal(unitTuple(e, h.b.time)[5], 4);
  });

  test('real match path (悬赏·特异II enemyeffect_18_4 → buildBattleSpec → createBattleFromSpec): ammo bar and casts', async () => {
    const { makeMatch, DATA } = await import('./match/harness.js');
    const { bountyOf } = await import('../server/sim/content/choices.js');
    const h = makeMatch({ mode: 'solo', difficulty: 'NORMAL', seed: 11 }).start();
    h.toPrep(1);
    const m = h.m, ps = h.ps('p_0');
    m.addBounty(ps, bountyOf(DATA.effects.enemyeffect_18_4));
    const spec = specOf(m, ps);
    const b = battleOf(m, spec);
    b.start();
    const seen = [];
    let spawnT = null;
    while (!b.finished && b.time < 60) {
      b.step(); b.drainEvents();
      const e = b.enemies.find((x) => x.defId === KEY && x.alive);
      if (!e) continue;
      if (spawnT == null) spawnT = b.time;
      const row = b.snapshot().units.find((u) => u[0] === e.id); // what the client draws
      if (row && (!seen.length || seen[seen.length - 1][1] !== row[5])) seen.push([+(b.time - spawnT).toFixed(1), row[5], row[6]]);
    }
    assert.ok(spawnT != null, 'the bounty 圣堂剑士 appeared');
    assert.deepEqual(seen.slice(0, 3).map((x) => x.slice(1)), [[5, 5], [4, 5], [3, 5]], JSON.stringify(seen));
  });
});

// ---- 深池暗影术师 never attacks a flying ally (server/sim/content/local-patch.js) ------------------------------------

describe('深池暗影术师 / 队长: 不会攻击飞行单位 (server/sim/content/local-patch.js)', () => {
  const WALL = (id) => chessRec({ id, profession: 'TANK', stats: { atk: 0, maxHp: 2e7, def: 0, res: 0, blockCnt: 0 }, rangeGrid: [[0, 0]], skill: null });
  // a flying ally (the 炎佑 dragon is one) deployed after the ground wall: the engine's order (latest deployed) picks it first
  const field = (extra, key, secs = 10, season = undefined, minAttacks = 3) => {
    const h = makeBattle({
      season, content: 'generic', extraContent: extra, seed: 7, autoFinish: false, timeLimit: 600,
      defs: { chess: { t_wall: WALL('t_wall'), t_wall2: WALL('t_wall2') } }, kits: { t_wall: () => ({ trait: { noAttack: true } }), t_wall2: () => ({ trait: { noAttack: true } }) },
      units: [{ chessId: 't_wall', row: 10, col: 6 }, { chessId: 't_wall2', row: 10, col: 8 }],
    });
    h.step();
    const w = h.unit('t_wall'), fly = h.unit('t_wall2');
    fly.motion = 'FLY';
    assert.ok(fly.isFlying && fly.deploySeq > w.deploySeq);
    const e = h.spawn(key, { pos: [10, 7], routeIndex: 0, mods: { speedMul: 0 } });
    h.run(secs);
    assert.ok(e.stats.attacks >= minAttacks, 'it attacked');
    return { w, fly };
  };

  test('upstream: it shoots the flying ally (drop the patch when this fails)', () => {
    const { fly } = field([enemiesMod], 'enemy_1168_dumage');
    assert.ok(fly.stats.taken > 0);
  });

  // sweep 2026-10-06: client prefab normal-attack target filter _targetMotion 1 (ground) + PRTS 「不会攻击飞行单位」/「不可对空」,
  // upstream lets them shoot a flyer (docs/LOCAL-PATCH.md 「적 비행 유닛 공격 전수 조사」)
  const SWEPT = ['enemy_1019_jshoot', 'enemy_1019_jshoot_2', 'enemy_1023_jmage', 'enemy_1050_lslime', 'enemy_1158_divman', 'enemy_1162_magmot',
    'enemy_1183_mlasrt', 'enemy_1203_sfhu', 'enemy_1203_sfhu_2', 'enemy_1283_sgkill', 'enemy_1283_sgkill_2', 'enemy_1501_demonk', 'enemy_1517_xi',
    'enemy_2005_axetro', 'enemy_10027_vtsk'];
  const FLYER = { isFlying: true, ground: true, s: { flags: {} } }, GROUNDED = { isFlying: false, ground: true, s: { flags: {} } };
  const ruleOf = (extra, key) => {
    const h = makeBattle({ content: 'generic', extraContent: extra, seed: 7, autoFinish: false, timeLimit: 60, units: [] });
    h.step();
    const e = h.spawn(key, { pos: [6, 8], routeIndex: 0, mods: { speedMul: 0 } });
    h.run(0.2);
    const ct = e.profile.canTarget;
    return { air: typeof ct !== 'function' || !!ct(FLYER), ground: typeof ct !== 'function' || !!ct(GROUNDED) };
  };

  test('sweep: upstream lets every swept enemy shoot a flyer (drop a key when this fails for it)', () => {
    for (const key of SWEPT) assert.deepEqual(ruleOf([enemiesMod, bossesMod], key), { air: true, ground: true }, key);
  });

  // the ground-only normal attack is data: the prefab's attack selector, read by tools/local-extract/enemy_projectiles.py
  // (attack_motion) into data/enemies.json `attackMotion` (docs/rules/sim.md 「적 비행 유닛 공격 전수 조사」)
  const motionOf = (key, season) => {
    const rec = JSON.parse(readFileSync(new URL(season ? `../data/seasons/${season}/enemies.json` : '../data/enemies.json', import.meta.url), 'utf8'))[key];
    return rec ? [rec.attackMotion, rec.attackMotionModes ?? null] : null;
  };

  test('sweep: patched, every swept enemy keeps ground targets and skips flyers', () => {
    for (const key of SWEPT) {
      assert.deepEqual(motionOf(key), [1, null], `${key}: its data attackMotion is WALK_ONLY (rerun tools/local-extract/enemy_projectiles.py, then tools/build-data.mjs)`);
      assert.deepEqual(ruleOf([enemiesMod, bossesMod, simPatch], key), { air: false, ground: true }, key);
    }
  });

  // maintainer decision 「공식 클라이언트를 따라 막아」: client normal attack 1 though PRTS is silent / forms or selectors mixed
  const CLIENT_ONLY = ['enemy_2010_csdcr', 'enemy_1252_lysytb_2', 'enemy_1427_lrnazg', 'enemy_1509_mousek', 'enemy_1504_cqbw', 'enemy_1516_jakill',
    'enemy_10098_crhro', 'enemy_10099_crvln'];
  // upstream 0.2.2 grounds these itself (c250ff66 假想敌：骨刺, 977215e1 斩胄之剑 / 破胄之锤 — ported 2026-10-09): the data rule then changes nothing for them
  const NOW_UPSTREAM = ['enemy_9008_acbunn', 'enemy_9014_acstma', 'enemy_9015_acstmb'];

  test('now upstream\'s own rule: 假想敌：骨刺 and the 胄 blades skip flyers without the patch (their data says so too)', () => {
    for (const key of NOW_UPSTREAM) {
      assert.equal(motionOf(key)?.[0], 1, `${key}: data attackMotion WALK_ONLY`);
      assert.deepEqual(ruleOf([enemiesMod, bossesMod], key), { air: false, ground: true }, key);
      assert.deepEqual(ruleOf([enemiesMod, bossesMod, simPatch], key), { air: false, ground: true }, `${key} patched`);
    }
  });

  test('client-only: upstream lets them shoot a flyer; patched, ground only (主角阵营角色 in its Default mode, 扎罗 in both)', () => {
    for (const key of CLIENT_ONLY) {
      assert.equal(motionOf(key)?.[0], 1, `${key}: data attackMotion WALK_ONLY in the mode it comes in`);
      assert.deepEqual(ruleOf([enemiesMod, bossesMod], key), { air: true, ground: true }, `upstream ${key}`);
      assert.deepEqual(ruleOf([enemiesMod, bossesMod, simPatch], key), { air: false, ground: true }, key);
    }
    const wolf = (extra) => {
      const h = makeBattle({ content: 'generic', extraContent: extra, seed: 7, autoFinish: false, timeLimit: 60, units: [] });
      h.step();
      const e = h.spawn('enemy_1535_wlfmster', { pos: [6, 8], routeIndex: 0, mods: { speedMul: 0 } });
      h.run(0.2);
      const air = () => typeof e.profile.canTarget !== 'function' || !!e.profile.canTarget(FLYER);
      const form1 = air();
      e.form = 'form2';
      return [form1, air()];
    };
    assert.deepEqual(wolf([enemiesMod, bossesMod]), [true, true], 'upstream 扎罗');
    // its M1 `_attack` has a NeverTrigger (it only fights its blocker): the data holds M2's Attack/Trigger 1 alone
    assert.deepEqual(motionOf('enemy_1535_wlfmster'), [1, null]);
    assert.deepEqual(wolf([enemiesMod, bossesMod, simPatch]), [false, false], '扎罗: ground only (M2 Attack/Trigger 1; M1 never attacks unblocked)');
    // a mode of its own: 主角阵营角色's Shooting mode takes ALL (the sim has no such form)
    assert.deepEqual(motionOf('enemy_10098_crhro'), [1, { Default: 1, Shooting: 3 }]);
    const hero = (() => {
      const h = makeBattle({ content: 'generic', extraContent: [enemiesMod, bossesMod, simPatch], seed: 7, autoFinish: false, timeLimit: 60, units: [] });
      h.step();
      const e = h.spawn('enemy_10098_crhro', { pos: [6, 8], routeIndex: 0, mods: { speedMul: 0 } });
      h.run(0.2);
      const first = e.profile.canTarget(FLYER);
      e.form = 'shooting';
      return [first, e.profile.canTarget(FLYER), e.profile.canTarget(GROUNDED)];
    })();
    assert.deepEqual(hero, [false, true, true], '主角阵营角色: Default 1, Shooting 3 (attackMotionModes, matched to the form without case)');
  });

  // 规程's enemies, swept 2026-11-20 in both clients' prefabs: every mode's normal-attack selector _targetMotion 1
  const REGULATION = ['enemy_10123_uareap', 'enemy_1104_lfkght', 'enemy_1104_lfkght_3', 'enemy_1133_harchn', 'enemy_1133_harchn_2',
    'enemy_1213_mtrsnp', 'enemy_1216_cansld', 'enemy_1219_mtrbty', 'enemy_1224_dsuply', 'enemy_1224_dsuply_2', 'enemy_1429_lrwzrd',
    'enemy_1429_lrwzrd_2', 'enemy_1436_dsdivi', 'enemy_1436_dsdivi_2', 'enemy_2135_shkrbt', 'enemy_9029_acfnc', 'enemy_9029_acfnc_2',
    'enemy_9034_acblk', 'enemy_9035_acspider', 'enemy_9035_acspider_2'];
  const ruleIn = (season, extra, key) => {
    const h = makeBattle({ season, content: 'generic', extraContent: extra, seed: 7, autoFinish: false, timeLimit: 60, units: [] });
    h.step();
    const e = h.spawn(key, { pos: [6, 8], routeIndex: 0, mods: { speedMul: 0 } });
    h.run(0.2);
    const ct = e.profile.canTarget;
    return { air: typeof ct !== 'function' || !!ct(FLYER), ground: typeof ct !== 'function' || !!ct(GROUNDED) };
  };

  test('规程 sweep: without the patch they shoot a flyer; patched, ground only (docs/rules/sim.md 「적 비행 유닛 공격 전수 조사」)', () => {
    for (const key of REGULATION) {
      assert.equal(motionOf(key, 'act3autochess')?.[0], 1, `${key}: data attackMotion WALK_ONLY (rerun tools/local-extract/enemy_projectiles.py --season-new, then tools/build-data.mjs --season act3autochess)`);
      assert.deepEqual(ruleIn('act3autochess', [enemiesMod, bossesMod], key), { air: true, ground: true }, `unpatched ${key}`);
      assert.deepEqual(ruleIn('act3autochess', [enemiesMod, bossesMod, simPatch], key), { air: false, ground: true }, key);
    }
  });

  test('寻路者传令兵 (规程): its HeadShot picks and the 3 × 3 shell of 寻路者破阵者 never take the flyer beside the ground wall', () => {
    for (const [key, ammo] of [['enemy_1219_mtrbty', 1], ['enemy_1216_cansld', 2]]) {
      const { w, fly } = field([enemiesMod, bossesMod, simPatch], key, 40, 'act3autochess', ammo); // (a HeadShot for each round of ammo)
      assert.equal(fly.stats.taken ?? 0, 0, `${key}: the flyer is never hit`);
      assert.ok(w.stats.taken > 0, `${key}: the ground wall is`);
    }
  });

  test('寻路者传令兵 (规程): its second HeadShot, the first target disarmed, goes to the other ground ally, not the flyer', () => {
    const h = makeBattle({
      season: 'act3autochess', content: 'generic', extraContent: [enemiesMod, bossesMod, simPatch], seed: 7, autoFinish: false, timeLimit: 600,
      defs: { chess: { t_wall: WALL('t_wall'), t_wall2: WALL('t_wall2'), t_wall3: WALL('t_wall3') } },
      kits: { t_wall: () => ({ trait: { noAttack: true } }), t_wall2: () => ({ trait: { noAttack: true } }), t_wall3: () => ({ trait: { noAttack: true } }) },
      units: [{ chessId: 't_wall3', row: 11, col: 7 }, { chessId: 't_wall', row: 10, col: 6 }, { chessId: 't_wall2', row: 10, col: 8 }],
    });
    h.step();
    const a = h.unit('t_wall'), c = h.unit('t_wall3'), fly = h.unit('t_wall2');
    fly.motion = 'FLY';
    const e = h.spawn('enemy_1219_mtrbty', { pos: [10, 7], routeIndex: 0, mods: { speedMul: 0 } });
    e.lpAmmo.left = 2;   // two HeadShots
    h.run(30);
    assert.equal(fly.stats.taken ?? 0, 0, 'the flyer is never hit');
    assert.ok(a.stats.taken > 0 && c.stats.taken > 0, `both ground allies are shot (${a.stats.taken}, ${c.stats.taken})`);
  });

  test('a kit that picks its own attack targets (“灵幛”: everyone in reach) still skips the flyer', () => {
    const { w, fly } = field([enemiesMod, bossesMod, simPatch], 'enemy_1427_lrnazg', 16);
    assert.equal(fly.stats.taken ?? 0, 0, 'the flyer is never hit');
    assert.ok(w.stats.taken > 0, 'the ground wall is');
  });

  for (const key of ['enemy_1168_dumage', 'enemy_1168_dumage_2']) {
    test(`${key}: only the ground ally in range is shot`, () => {
      const { w, fly } = field([enemiesMod, simPatch], key);
      assert.equal(fly.stats.taken ?? 0, 0, 'the flyer is never hit');
      assert.ok(w.stats.taken > 0, 'the ground wall is');
    });
  }

  for (const [EFF, KEY] of [['enemyeffect_15_5', 'enemy_1168_dumage'], ['enemyeffect_14_4', 'enemy_1019_jshoot']]) test(`real match path (bounty ${EFF} → buildBattleSpec → createBattleFromSpec): the 炎佑 dragon is never ${KEY}'s target`, async () => {
    const { makeMatch, give, legalTileFor, DATA } = await import('./match/harness.js');
    const { bountyOf } = await import('../server/sim/content/choices.js');
    const h = makeMatch({ mode: 'solo', difficulty: 'NORMAL', seed: 11 }).start();
    h.toPrep(1);
    const m = h.m, ps = h.ps('p_0');
    // six different 炎 operators: the bond summons the flying 炎佑 (power_bond_char_cnt 6)
    for (const id of ['chess_char_1_03_a', 'chess_char_2_04_a', 'chess_char_3_03_a', 'chess_char_3_04_a', 'chess_char_4_17_a', 'chess_char_5_03_a']) { const at = legalTileFor(m, ps, id); if (at) give(m, ps, id, 'board', at); }
    m.addBounty(ps, bountyOf(DATA.effects[EFF]));
    const spec = specOf(m, ps);
    const b = battleOf(m, spec);
    const hits = [];
    b.on('damaged', (c) => { if (c.source && c.source.defId === KEY) hits.push(c.target); });
    b.start();
    let checked = false;
    while (!b.finished && b.time < 90) {
      b.step(); b.drainEvents();
      const e = b.enemies.find((x) => x.defId === KEY && x.alive);
      const y = b.allies().find((u) => u.isFlying);
      if (e && y && !checked) { checked = true; assert.equal(e.profile.canTarget(y), false, 'the dragon is filtered out'); }
    }
    assert.ok(checked, 'the bounty caster and the 炎佑 dragon met');
    assert.ok(hits.every((u) => !u.isFlying), 'no hit on a flyer');
  });
});

// ---- enemy skills whose client selector is ground only (sim/content/local-patch.js NO_AIR_PICKS + enemies.js) -----------
// EN client: the skill's Trigger / Selector _targetMotion 1 picks a ground target; a projectile whose own collision is 3
// (鼠王 唱沙 / 沙狱, “自在” 纬地经天 — PRTS 「弹道可击中飞行单位」) still hits a flyer around that target. 杰斯顿 铁砂暴's
// stuns (PRTS 「禁锢装置/飞行单位以外的我方单位」), “自在” 破桎而出 (「所有非飞行我方单位」) and “巨大的丑东西”'s 重生 bomb
// (bomb[reborning]/Trigger 1) are ground only. docs/LOCAL-PATCH.md 「적 비행 유닛 공격 전수 조사」.

describe('enemy skills with a ground-only client selector skip a flying ally', () => {
  const ALLY = (id, maxHp) => chessRec({ id, profession: 'TANK', stats: { atk: 0, maxHp, def: 0, res: 0, blockCnt: 0 }, rangeGrid: [[0, 0]], skill: null });
  // allies: [chessId, row, col, maxHp, flying]
  const field = (extra, allies, key, pos, mods = {}) => {
    const chess = {}, kits = {};
    for (const [id, , , hp] of allies) { chess[id] = ALLY(id, hp); kits[id] = () => ({ trait: { noAttack: true } }); }
    const h = makeBattle({
      content: 'generic', extraContent: extra, seed: 7, autoFinish: false, timeLimit: 600, hooks: ['damaged', 'statusApplied'], captureNoisy: true,
      defs: { chess }, kits, units: allies.map(([chessId, row, col]) => ({ chessId, row, col })),
    });
    h.step();
    const u = {};
    for (const [id, , , , fly] of allies) { u[id] = h.unit(id); if (fly) u[id].motion = 'FLY'; assert.equal(u[id].isFlying, !!fly, id); }
    const e = h.spawn(key, { pos, routeIndex: 0, mods: { speedMul: 0, hpMul: 1e3, ...mods } });
    return { h, u, e };
  };
  // every skill ready at once; each is cast at an attack slot of its own (content/enemies.js onSkillSlot): wait that many slots
  const fireSkills = (e) => { for (const a of e.mem.ab.list) if (a && a.fire && a.cd != null) a.left = 0.1; };
  const slotsFor = (e) => e.mem.ab.list.filter((a) => a && a.fire && a.cd != null).length * e.s.interval;
  const skillHits = (h, e, t) => h.hooksOf('damaged').filter((c) => c.target === t && c.source === e && c.dmg && !c.dmg.isAttack).length;
  const stuns = (h, t) => h.hooksOf('statusApplied').filter((c) => c.status === 'stun' && c.target === t).length;
  const UP = [enemiesMod, bossesMod], PATCHED = [enemiesMod, bossesMod, simPatch];

  // 鼠王: 唱沙 on the highest max HP, 沙狱 on the lowest — both flyers here; t_near flies next to the ground target
  const MOUSE = [['t_g', 10, 6, 2e7], ['t_near', 10, 7, 1e7, true], ['t_hi', 12, 2, 3e7, true], ['t_lo', 9, 10, 1e5, true]];
  const mouse = (extra) => {
    const r = field(extra, MOUSE, 'enemy_1509_mousek', [12, 9], { atkMul: 0.01 });
    r.h.run(0.5);
    fireSkills(r.e);
    r.h.run(2 + slotsFor(r.e));
    return r;
  };
  test('鼠王 upstream: 唱沙 / 沙狱 centre on a flyer (drop NO_AIR_PICKS when this fails)', () => {
    const { h, u, e } = mouse(UP);
    assert.ok(skillHits(h, e, u.t_hi) > 0 || !!u.t_lo.findBuff('ab:sandStorm'), 'a flyer is the centre');
  });
  test('鼠王 patched: 唱沙 / 沙狱 centre on the ground unit; their projectiles (collision 3) still take the flyer next to it', () => {
    const { h, u, e } = mouse(PATCHED);
    assert.equal(skillHits(h, e, u.t_hi), 0, '唱沙 not on the highest-HP flyer');
    assert.ok(!u.t_lo.findBuff('ab:sandStorm'), '沙狱 not on the lowest-HP flyer');
    assert.ok(skillHits(h, e, u.t_g) > 0 && u.t_g.findBuff('ab:sandStorm'), 'both centre on the ground unit');
    assert.ok(skillHits(h, e, u.t_near) > 0 && u.t_near.findBuff('ab:sandStorm'), 'the flyer in the cross / circle is still hit (弹道可对空)');
  });

  // 杰斯顿 狱警: 铁砂暴 stuns up to max_target 2 in range — the ground target and (upstream) the flyer next to it
  const jakill = (extra) => {
    const r = field(extra, [['t_g', 10, 6, 2e7], ['t_fly', 10, 7, 2e7, true]], 'enemy_1516_jakill', [10, 8], { atkMul: 0.01 });
    r.h.run(40);
    return r;
  };
  test('杰斯顿 upstream: 铁砂暴 stuns the flyer too (drop NO_AIR_PICKS when this fails)', () => {
    const { h, u } = jakill(UP);
    assert.ok(stuns(h, u.t_fly) > 0);
  });
  test('杰斯顿 patched: 铁砂暴 stuns the ground unit only', () => {
    const { h, u } = jakill(PATCHED);
    assert.ok(stuns(h, u.t_g) > 0, 'the ground target is stunned');
    assert.equal(stuns(h, u.t_fly), 0, 'the flyer is not');
  });

  // “自在”: 纬地经天 on the nearest (a flyer here), 破桎而出 within 3 (the flyer inside, the ground unit outside); t_row flies on
  // the ground unit's row, out of the burst
  const XI = [['t_g', 10, 4, 2e7], ['t_row', 10, 5, 2e7, true], ['t_fly', 11, 8, 2e7, true]];
  const xi = (extra) => {
    const r = field(extra, XI, 'enemy_1517_xi', [10, 9], { atkMul: 1 });
    r.h.run(0.5);
    fireSkills(r.e);
    // the 15 s barrier holds (no ally attacks) ⇒ burst; “自在” channels it standing, so the cross waits for a slot after it
    // (content/enemies.js castLength: ShieldBurst `_timeMode` 3 = its `duration`)
    r.h.run(18 + 2 * slotsFor(r.e));
    return r;
  };
  test('“自在” upstream: 纬地经天 centres on the nearest flyer (drop NO_AIR_PICKS when this fails)', () => {
    const { h, u, e } = xi(UP);
    assert.ok(skillHits(h, e, u.t_fly) > 0);
  });
  test('“自在” patched: no skill on the flyer; the cross on the ground unit still hits the flyer in its line (弹道可击中飞行单位)', () => {
    const { h, u, e } = xi(PATCHED);
    assert.ok(h.hooksOf('damaged').some((c) => c.source === e && c.dmg && (c.dmg.tags || []).includes('enemyAbility')), 'it cast');
    assert.equal(u.t_fly.stats.taken ?? 0, 0, 'neither the cross nor the burst on the flyer');
    assert.ok(skillHits(h, e, u.t_g) > 0, 'the cross centres on the ground unit');
    assert.ok(skillHits(h, e, u.t_row) > 0, 'its line still takes the flyer next to it');
  });

  // “巨大的丑东西”: knocked out, its 重生 bomb (radius 3, 16 s stun) 2.17 s later
  const ugly = (extra) => {
    const r = field(extra, [['t_g', 10, 6, 2e7], ['t_fly', 10, 7, 2e7, true]], 'enemy_1512_mcmstr', [10, 8], { atkMul: 0 });
    r.h.run(0.5);
    r.h.b.dealDamage(null, r.e, { amount: 1e12, type: 'true', canDodge: false });
    r.h.run(4);
    return r;
  };
  // (the bomb's filter is an edit inside enemies.js — no upstream variant to run here; before it, the flyer was stunned)
  test('“巨大的丑东西” patched: the 重生 bomb stuns the ground unit only (bomb[reborning]/Trigger 1)', () => {
    const { h, u } = ugly(PATCHED);
    assert.ok(stuns(h, u.t_g) > 0, 'the ground unit is stunned');
    assert.equal(stuns(h, u.t_fly), 0, 'the flyer is not');
  });

  test('real match path (bounty “鼠王” → buildBattleSpec → createBattleFromSpec): 唱沙 / 沙狱 never centre on the 炎佑 dragon', async () => {
    const { makeMatch, give, legalTileFor, DATA } = await import('./match/harness.js');
    const { bountyOf } = await import('../server/sim/content/choices.js');
    const KEY = 'enemy_1509_mousek';
    const h = makeMatch({ mode: 'solo', difficulty: 'NORMAL', seed: 11 }).start();
    h.toPrep(1);
    const m = h.m, ps = h.ps('p_0');
    for (const id of ['chess_char_1_03_a', 'chess_char_2_04_a', 'chess_char_3_03_a', 'chess_char_3_04_a', 'chess_char_4_17_a', 'chess_char_5_03_a']) { const at = legalTileFor(m, ps, id); if (at) give(m, ps, id, 'board', at); }
    m.addBounty(ps, bountyOf(DATA.effects.enemyeffect_b_11));
    const spec = specOf(m, ps);
    const b = battleOf(m, spec);
    const centres = [];
    const fx = b.fx.bind(b);
    b.fx = (kind, p) => {
      if (p && ((kind === 'telegraph' && p.kind === 'driftSand') || (kind === 'zone' && p.kind === 'sandStorm'))) {
        const at = b.allies().filter((u) => (kind === 'zone' ? u.x === p.x && u.y === p.y : u.tileC === p.x && u.tileR === p.y));
        centres.push({ kind: p.kind, fly: at.length > 0 && at.every((u) => u.isFlying) });
      }
      return fx(kind, p);
    };
    b.start();
    let withDragon = 0, last = -Infinity;
    while (!b.finished && b.time < 90) {
      b.step(); b.drainEvents();
      const e = b.enemies.find((x) => x.defId === KEY && x.alive);
      const y = b.allies().find((u) => u.isFlying && u.alive);
      if (!e || !y) continue;
      e.hp = e.s.maxHp;                                                   // keep it casting
      // 炎佑 is the field's highest max HP (唱沙) — or make it the lowest (沙狱) every other cast
      if (b.time - last >= 3) { last = b.time; withDragon++; if (withDragon % 2 === 0) y.s.maxHp = 1; for (const a of e.mem.ab.list) if (a && a.fire && a.cd != null) a.left = 0.05; }
    }
    assert.ok(withDragon >= 4, `the bounty 鼠王 and the 炎佑 dragon met (${withDragon})`);
    assert.ok(centres.length >= 4, `it cast (${centres.length})`);
    assert.ok(centres.every((c) => !c.fly), JSON.stringify(centres));
  });
});

test('frozen shop: a manual refresh that is also a special refresh (佩佩 / 杜遥夜) cancels the freeze for the slots it replaces too (upstream #584; server/match/effectsMeta.js setShopSlot)', async () => {
  const { makeMatch } = await import('./match/harness.js');
  const h = makeMatch({ mode: 'solo', humans: 1, seed: 1 }).start();
  h.toPrep(1);
  const m = h.m, ps = h.ps('p_0');
  ps.bandId = 'band_pepe'; ps.funds = 99; ps.shop.upgradePrice = 0;
  assert.equal(m.handle('p_0', { t: 'g.freeze' }).ok, true);
  assert.equal(m.handle('p_0', { t: 'g.levelUp' }).ok, true); // Lv2 → 1 special refresh (free)
  assert.equal(m.handle('p_0', { t: 'g.refresh' }).ok, true);
  const chess = ps.shop.slots.filter((s) => s && s.kind === 'chess');
  assert.ok(chess.some((s) => m.gd.chess(s.id).bonds.includes('sargonShip')), 'the special refresh happened');
  assert.equal(ps.shop.frozen, false, 'the manual refresh cancels the freeze');
  assert.ok(chess.every((s) => !s.frozen), 'the slots the special refresh replaced are not frozen either');
  ps.bandId = 'band_duyaoy';
  m.handle('p_0', { t: 'g.refresh' });
  assert.ok(ps.shop.slots.every((s) => !s || !s.frozen), 'an unfrozen shop stays unfrozen');
});

test('佩佩 博学多通: special refreshes do not stack — one saved from Lv2 plus Lv4 is still one (official play report; server/sim/content/bands/meta.js)', async () => {
  const { makeMatch } = await import('./match/harness.js');
  const h = makeMatch({ mode: 'solo', humans: 1, seed: 1 }).start();
  h.toPrep(1);
  const m = h.m, ps = h.ps('p_0');
  ps.bandId = 'band_pepe'; ps.funds = 99;
  for (let lv = 2; lv <= 4; lv++) {
    ps.shop.upgradePrice = 0;
    assert.equal(m.handle('p_0', { t: 'g.levelUp' }).ok, true);
    assert.equal(ps.shop.level, lv);
  }
  assert.equal(ps.counters['band:pepe:special'], 1, 'Lv2 and Lv4 leave one pending special refresh');
  assert.equal(m.handle('p_0', { t: 'g.refresh' }).ok, true);
  assert.equal(ps.counters['band:pepe:special'], 0, 'the first refresh uses it');
  assert.equal(m.handle('p_0', { t: 'g.refresh' }).ok, true);
  assert.equal(ps.counters['band:pepe:special'], 0, 'none left for the second');
  m.dispose();
});

test('갱신 버튼 강조: 佩佩\'s pending special refresh makes the refresh button glow in 盟约 and in 规程, whose table names the rule shop_up_bond_refresh_once (the same handler under both names: bands/meta.js onNextRefresh; docs/rules/README.md)', async () => {
  const { ACT3 } = await import('./helpers/seasonPieces.js');
  for (const season of [null, 'act3autochess']) {
    const h = makeMatch({ mode: 'solo', humans: 1, seed: 1, ...(season ? { data: ACT3, season, modeId: 'mode_single_1' } : {}) }).start();
    h.toPrep(1, { band: 'band_pepe' });
    const m = h.m, ps = h.ps('p_0');
    const name = season ?? '盟约';
    assert.equal(ps.bandId, 'band_pepe', name);
    ps.funds = 99; ps.shop.upgradePrice = 0;
    assert.equal(ps.privateView().shop.refreshBoost, false, `${name}: no special refresh pending yet`);
    assert.equal(m.handle('p_0', { t: 'g.levelUp' }).ok, true);
    assert.equal(ps.counters['band:pepe:special'], 1, `${name}: Lv2 leaves a special refresh`);
    assert.equal(ps.privateView().shop.refreshBoost, true, `${name}: the refresh button glows while it waits (${ps.gd.band('band_pepe').buffs[0].key})`);
    assert.equal(m.handle('p_0', { t: 'g.refresh' }).ok, true);
    assert.equal(ps.privateView().shop.refreshBoost, false, `${name}: the refresh used it`);
    m.dispose();
  }
});

// Every strategy that acts on the manual refresh lights the button exactly when the next refresh sets it off: what the
// refresh did (the strategy's grant, funds, bond cards) is compared with what the view said before it, over two rounds.
test('갱신 버튼 강조: the button glows before a refresh exactly when that refresh sets the strategy off — 두요야·오키드·키아베 (맹약), 피구리노·키아베 (규정), and a 지령 of 피구리노 taken from it (bands/meta.js onNextRefresh and onRefresh ask one function)', async () => {
  const { ACT3 } = await import('./helpers/seasonPieces.js');
  const act3 = { data: ACT3, season: 'act3autochess', modeId: 'mode_single_1' };
  // expected: the glow before refresh 1, 2, … of round 1, then of round 2
  const T = true, F = false;
  const cases = [
    { name: '두요야', band: 'band_duyaoy', expect: [[T, T, F, F], [T, T, F]] },
    { name: '오키드', band: 'band_orchid', expect: [[T, T, T], [T]] },
    // 맹약 키아베: every 6th refresh of the match, so round 2 goes on counting
    { name: '키아베', band: 'band_chiave', grants: true, expect: [[F, F, F, F], [F, T, F, F, F, F, F, T, F]] },
    { name: '전략 없음', band: null, expect: [[F, F], [F]] },
    { name: '규정 피구리노', band: 'band_siracusa', season: act3, funds: true, expect: [[T, F, F], [T, F]] },
    // 규정 키아베: the 4th of the round, once a round
    { name: '규정 키아베', band: 'band_bond', season: act3, grants: true, expect: [[F, F, F], [F, F, F, T, F, F, F, F]] },
    { name: '규정, 피구리노의 지령을 받음', band: 'band_amiya', command: 'band_siracusa', season: act3, funds: true, expect: [[T, F, F], [T, F]] },
  ];
  for (const c of cases) {
    // a match whose shop holds the 시라쿠사 operators 키아베 gives, at shop level 4
    const start = (/** @type {number} */ seed) => makeMatch({ mode: 'solo', humans: 1, seed, ...(c.season ?? {}) }).start();
    let h = start(1);
    for (let seed = 2; [...h.m.disabledBonds].includes('siracusaShip'); seed++) { h.m.dispose(); h = start(seed); }
    h.toPrep(1, c.season ? { band: 'band_amiya' } : {});
    const m = h.m, ps = h.ps('p_0');
    ps.shop.level = 4; ps.bandId = c.band; ps.counters = {};
    if (c.command) ps.bandCommand = c.command;
    let gifts = 0;
    const acquire = ps.acquireChess;
    ps.acquireChess = function (id, o) { if (o?.source === 'band') gifts++; return acquire.call(this, id, o); };
    c.expect.forEach((glows, k) => {
      m.round = 1 + k; ps.round.refreshes = 0;
      glows.forEach((want, i) => {
        const at = `${c.name}, round ${m.round}, refresh ${i + 1}`;
        ps.funds = 50; ps.shop.freeRefreshes = 0;
        for (const p of [...ps.hand, ...ps.temp]) if (p && p.kind === 'chess') ps._detach(ps.find(p.uid));
        assert.equal(ps.privateView().shop.refreshBoost, want, at);
        const before = gifts;
        assert.equal(m.handle('p_0', { t: 'g.refresh' }).ok, true, at);
        if (c.grants) assert.equal(gifts - before, want ? 1 : 0, `${at}: the operator given`);
        if (c.funds) assert.equal(ps.funds - 50 + m.gd.refreshPrice, want ? 1 : 0, `${at}: the funds given`);
      });
    });
    assert.equal(m.dispatcher.errors, 0, c.name);
    m.dispose();
  }
});

test('라운드 시작 획득 재화: m.private roundGold is what the round start credited — also under the console\'s funds pin — and nothing earned later in the round (Match.startRound, PlayerEconomy.addFunds)', async () => {
  const h = makeMatch({ mode: 'solo', humans: 1, seed: 1 }).start();
  const m = h.m, ps = h.ps('p_0');
  assert.equal('roundGold' in ps.privateView(), false, 'no round has started');
  h.toPrep(1);
  assert.deepEqual(ps.privateView().roundGold, { round: 1, gain: m.gd.income(1) });
  ps.addFunds(7);
  assert.equal(ps.privateView().roundGold.gain, m.gd.income(1), 'a later gain is not the round start\'s');
  ps.pendingFunds = 3; ps.funds = 0;
  m.startRound(2);
  assert.deepEqual(ps.privateView().roundGold, { round: 2, gain: m.gd.income(2) + 3 });
  assert.equal(ps.funds, m.gd.income(2) + 3);
  // the pin's accessor (local-console.js installFundsPin): the funds read the same before and after the credit
  Object.defineProperty(ps, 'funds', { configurable: true, get: () => 99, set() {} });
  m.startRound(3);
  assert.deepEqual(ps.privateView().roundGold, { round: 3, gain: m.gd.income(3) });
  m.dispose();
});

test('특수 상품 연출: each pick-one offer the shop row shows carries a new shop.rewardOffer.seq; a 特殊刷新 refresh sends no special mark (Offer.seq, server/match/player/acquire.js)', async () => {
  const { makeMatch } = await import('./match/harness.js');
  const h = makeMatch({ mode: 'solo', humans: 1, seed: 1 }).start();
  h.toPrep(1);
  const m = h.m, ps = h.ps('p_0');
  ps.bandId = 'band_orchid'; ps.funds = 99; // 梓兰: every manual refresh is a 「特殊刷新」 — normal goods all the same
  assert.equal(m.handle('p_0', { t: 'g.refresh' }).ok, true);
  let v = ps.privateView().shop;
  assert.equal(v.rewardOffer, null);
  assert.equal('specialRefreshAt' in v, false, 'no refresh is marked special');
  assert.ok(ps.pushRewardOffer('merge'), 'a 晋升奖励 (COMB)');
  const items = Object.keys(m.gd._items).slice(0, 3);
  assert.ok(ps.pushItemOffer(items, { label: 'test' }), 'an item offer (BUFF)');
  v = ps.privateView().shop;
  assert.equal(v.rewardOffer.seq, 1);
  assert.equal(v.rewardOffer.queued, 1);
  assert.equal(ps.privateView().shop.rewardOffer.seq, 1, 'the same offer keeps its number');
  ps.offers.shift();
  assert.equal(ps.privateView().shop.rewardOffer.seq, 2, 'the next offer is a new one');
  m.dispose();
});

test('SP_DEBUG_FUNDS: parsed only as an integer 0..999, unset on deployed servers (server/local-patch.js debugFunds)', async () => {
  const { debugFunds } = await import('../server/local-patch.js');
  assert.equal(debugFunds({}), null);
  assert.equal(debugFunds({ SP_DEBUG_FUNDS: '' }), null);
  assert.equal(debugFunds({ SP_DEBUG_FUNDS: '99' }), 99);
  assert.equal(debugFunds({ SP_DEBUG_FUNDS: '0' }), 0);
  assert.equal(debugFunds({ SP_DEBUG_FUNDS: 'lots' }), null);
  assert.equal(debugFunds({ SP_DEBUG_FUNDS: '5000' }), null);
});

// 频次 enemies (特殊生命值机制, content/enemies.js `times`, damage.js flag hitCount): PRTS 特殊机制 "该目标在成功受到伤害，
// 应用生命值变化时令生命值只降低1点（不论伤害多少）". User report 2026-10-06: they lost several hits at once.
describe('频次 enemies lose exactly 1 HP per damage instance (server/sim/content/kits/tier5.js 隐德来希)', () => {
  const TIMES = 'enemy_1200_msfjin'; // 青铜镜 · 30 hits
  const run = (chessId, skillIndex, { enemies, units = [], secs = 15, at = [10, 5] } = {}) => {
    const h = makeBattle({ seed: 5, timeLimit: 60, captureNoisy: true,
      units: [{ chessId, row: at[0], col: at[1], uid: 1, skillIndex, carryState: { sp: 999 } }, ...units],
      enemies: enemies ?? [{ key: TIMES, time: 0, route: 0, count: 3, interval: 1.5 }, { key: TIMES, time: 1, route: 1, count: 3, interval: 1.5 }] });
    // per tick: the HP a 频次 enemy lost never exceeds the damage instances it took (HP loss 流失 aside)
    let inst = new Map();
    const over = [];
    h.b.on('damaged', (c) => {
      if (c.target?.side === 'enemy' && c.type !== 'element' && c.amount > 0 && !c.dmg?.tags?.includes('hpLoss')) inst.set(c.target, (inst.get(c.target) ?? 0) + c.amount);
    });
    const last = new Map();
    for (let i = 0; i < Math.round(secs * 30); i++) {
      inst = new Map();
      h.step(1);
      for (const e of new Set([...last.keys(), ...h.b.enemies])) {   // (a dead enemy may already be off the list)
        if (!(e.s.flags.hitCount || e.s.flags.hitCountArts) && last.get(e) == null) continue;
        const cur = e.alive ? e.hp : 0, prev = last.get(e);
        last.set(e, cur);
        if (prev != null && prev - cur > (inst.get(e) ?? 0) + 1e-6) over.push(`${e.defId} t=${h.b.time.toFixed(2)} −${(prev - cur).toFixed(2)} for ${inst.get(e) ?? 0}`);
      }
    }
    return { h, over };
  };

  test('萃血 steals no max HP from a 频次 enemy (PRTS 备注: "无法对…拥有特殊生命值机制的敌人…生效"); others keep the steal', () => {
    const { h, over } = run('chess_char_5_06_b', 0);
    const u = h.unit('chess_char_5_06_b');
    assert.deepEqual(over, [], 'one HP per damage instance');
    const hit = h.b.enemies.filter((e) => e.hp < 30 || !e.alive);
    assert.ok(hit.length >= 1, 'she hit a 青铜镜');
    for (const e of hit) { assert.equal(e.s.maxHp, 30); assert.equal(e.findBuff(`etlchi:steal:${u.id}`), null); }
    assert.equal(u.mem.stolen ?? 0, 0, 'nothing stolen, nothing gained');
    const n = run('chess_char_5_06_b', 0, { enemies: [{ key: 'enemy_1422_lrsldr', time: 0, route: 0, count: 2, interval: 1.5 }] });
    assert.ok(n.h.unit('chess_char_5_06_b').mem.stolen > 0, 'a regular enemy still loses max HP (upstream behaviour)');
  });

  test('心烛 (S3): the loss passed on to a 频次 original is one true damage instance = 1 HP (PRTS 备注 心烛)', () => {
    const { h, over } = run('chess_char_5_06_b', 2);
    assert.deepEqual(over, [], 'one HP per damage instance');
    const passed = h.hooksOf('damaged').filter((d) => d.dmg?.tags?.includes('etlchiCandle'));
    assert.ok(passed.length >= 1, 'a candle passed damage on');
    assert.ok(passed.every((d) => d.amount === 1 && d.dmg.sourceless && d.type === 'true'), passed.map((d) => d.amount).join(','));
  });
});

describe('荒芜拉普兰德 S3 wolves: the drones\' positions reach the client (kits/tier6.js hook, render/fxgame.js)', () => {
  test('S3 sends whitw2Drones with one (x, y) per drone every 0.15 s; the fallback draws nothing for it', async () => {
    const { makeBattle } = await import('./helpers/battleHarness.js');
    const { FX_KINDS } = await import('../public/js/render/fx.js');
    const h = makeBattle({ seed: 5, timeLimit: 60, captureNoisy: true,
      units: [{ chessId: 'chess_char_6_18_a', row: 11, col: 4, uid: 1, skillIndex: 2, carryState: { sp: 999 } }],
      enemies: [{ key: 'enemy_1422_lrsldr', time: 0, route: 0, count: 6, interval: 1.2 }] });
    const ev = [];
    for (let i = 0; i < 600 && ev.filter((e) => e[0] === 'fx' && e[1] === 'whitw2Drones').length < 5; i++) { h.b.step(); ev.push(...h.b.drainEvents()); }
    const pos = ev.filter((e) => e[0] === 'fx' && e[1] === 'whitw2Drones');
    assert.ok(pos.length >= 5, 'positions while S3 runs');
    const u = h.unit('chess_char_6_18_a');
    const last = pos[pos.length - 1][4];
    assert.equal(last.id, u.id);
    assert.equal(last.d.length, 2 * u.mem.drones.length, 'one (x, y) per drone');
    assert.ok(last.d.every(Number.isFinite));
    assert.equal(FX_KINDS.whitw2Drones?.a, 'none');
  });
});

describe('kit skill hit sounds (tools/assets/kit-sfx.mjs → sfx.kit, public/js/audio.js kitHitKey)', () => {
  test('every kit hit key has its official sound in the manifest; 维什戴尔 has her normal hit (projectile_chr_wisdel_default)', async () => {
    const { KIT_HIT_BANKS } = await import('../tools/assets/kit-sfx.mjs');
    const { readFileSync } = await import('node:fs');
    const m = JSON.parse(readFileSync(path.join(ROOT, 'data/assets.json'), 'utf8'));
    // (+ p_skill: 归溟幽灵鲨's 替身 switch, maintainer report — test/local-patch-skill-music.test.js; e_atk / e_imp: 帝国炮火先兆者's shell;
    // a_bat: 叙拉古 [ex]'s proc, test/audio-bond-block-sounds.test.js; b_char: 予愿安洁莉娜's Born clip, test/audio-link-sheet.test.js;
    // e_skill: the enemy buff sounds, test/audio-enemy-buff-sounds.test.js; p_aoe: 焰影苇草 S3's spread, test/audio-skill-projectiles.test.js)
    for (const key of Object.keys(KIT_HIT_BANKS)) assert.match(m.audio.sfx.kit?.[key] || '', /\/(p_(imp|atk|skill|aoe)|e_(imp|atk|skill)|a_bat|b_char)\/.+\.mp3$/, key);
    assert.match(m.audio.sfx.units.char_1035_wisdel.hit, /p_imp_dkmrcaygn_n\.mp3$/);
  });

  test('the kits\' fx events map to their keys (and nothing else does)', async () => {
    const { kitHitKey, kitKeys } = await import('../public/js/audio.js');
    const units = new Map([[4, { def: 'char_1038_whitw2', skillIndex: 2 }], [5, { def: 'char_4182_oblvns' }], [6, { def: 'char_263_skadi' }]]);
    const of = (id) => units.get(id);
    const cases = [
      // (the operators' events carry their keys — `k`, below — and the old charId mapping is gone)
      ['oblvnsNote', { e: 'hit', m: 'piano', id: 5 }, null], ['oblvnsNote', { e: 'born', m: 'piano', id: 5 }, null],
      ['drone', { id: 4 }, null], ['drone', { id: 6 }, null], ['zone', { token: 'x', skill: 1 }, null],
      ['zone', { token: 'token_10064_wang_stone1', skill: 3 }, null], ['swordStorm', { id: 1 }, null],
    ];
    for (const [fx, ex, want] of cases) assert.equal(kitHitKey(fx, ex, of), want, `${fx} ${JSON.stringify(ex)}`);
    // an event's own keys (docs/rules/audio.md 「키트가 사건에 싣는 소리 키」): a key, or a list in the order they sound
    assert.deepEqual(kitKeys('kitHit', { k: 'wang:1', id: 7 }), ['wang:1']);
    assert.deepEqual(kitKeys('zone', { k: ['wang:3s', 'wang:3'] }), ['wang:3s', 'wang:3']);
    assert.deepEqual(kitKeys('zone', { token: 'token_10064_wang_stone1', skill: 3 }), [], 'no `k`: nothing of its own');
  });
});

describe('operator voice: the official scheduling (public/js/voicePolicy.js over audio.js VoiceGate, owner 2026-10-06; official client 2026-10-10)', () => {
  test('gate: no global gap, same priority overlaps by type, AUTO skills 10 s / MANUAL 0 s, 60 / 50 by SP cost', async () => {
    const { OfficialVoiceGate, skillVoiceType } = await import('../public/js/voicePolicy.js');
    const g = new OfficialVoiceGate();
    assert.equal(g.request('place', 1, 0), 'play');
    g.start('place', 1, 0); g.release();
    assert.equal(g.request('place', 2, 10), 'play', 'no global gap between two lines');
    g.start('skill1', 'a', 20, 'SKILL_ACTIVE');
    assert.equal(g.request('skill2', 'b', 30, 'SKILL_ACTIVE'), 'preempt', 'SKILL_ACTIVE overlaps an equal line');
    assert.equal(g.request('skill2', 'b', 30, 'SKILL_PASSIVE_IMP'), 'drop', 'a lower line is dropped');
    assert.equal(g.request('start', 'b', 30), 'preempt', 'a higher line takes over');
    g.release();
    g.start('skill1', 'a', 200, 'SKILL_ACTIVE'); g.release();
    assert.equal(g.request('skill1', 'a', 201, 'SKILL_ACTIVE'), 'play', 'MANUAL skill: no cooldown');
    g.start('faceEnemy', 'x', 300);
    assert.equal(g.request('faceEnemy', 'y', 301), 'drop', 'ENCOUNTER_ENEMY does not overlap');
    g.release();
    // maintainer question 2026-10-08 (선택 대사 쿨타임?): FOCUS_CHAR is cooldown 0 + overlapIfSamePriority in audio_data.json
    // battleVoice — selecting the same operator again replaces its playing 选中 line (0.1 s crossfade), no cooldown
    g.start('select', 'p:7', 400);
    assert.equal(g.request('select', 'p:7', 401), 'preempt', 'FOCUS_CHAR: the same operator again takes its own line over');
    g.release();
    assert.equal(g.request('select', 'p:7', 402), 'play', 'FOCUS_CHAR: no cooldown');
    assert.equal(skillVoiceType({ skillType: 'MANUAL', spCost: 3 }), 'SKILL_ACTIVE');
    assert.equal(skillVoiceType({ skillType: 'AUTO', spCost: 10 }), 'SKILL_PASSIVE_IMP');
    assert.equal(skillVoiceType({ skillType: 'AUTO', spCost: 9 }), 'SKILL_PASSIVE_NOR');
  });

  test('gate cooldown (VoicePlayer._PlayVoice): per TYPE for every operator, from the end of the line; the last line\'s type again from a new line', async () => {
    const { OfficialVoiceGate } = await import('../public/js/voicePolicy.js');
    const g = new OfficialVoiceGate();
    g.start('skill1', 'a', 1000, 'SKILL_PASSIVE_IMP'); g.lineLength(3000); g.release();
    assert.equal(g.request('skill2', 'b', 5000, 'SKILL_PASSIVE_IMP'), 'drop', 'another operator: the same type waits too');
    assert.equal(g.request('skill2', 'b', 13900, 'SKILL_PASSIVE_IMP'), 'drop', '3 s line + 10 s');
    assert.equal(g.request('skill2', 'b', 14000, 'SKILL_PASSIVE_IMP'), 'play');
    assert.equal(g.request('skill2', 'b', 5000, 'SKILL_PASSIVE_NOR'), 'play', 'another type is free');
    const h = new OfficialVoiceGate();
    h.start('skill1', 'a', 0, 'SKILL_PASSIVE_NOR'); h.lineLength(1000); h.release();   // next 11 s
    h.start('select', 'c', 20000); h.release();                                        // a new line: NOR again from now
    assert.equal(h.request('skill1', 'a', 25000, 'SKILL_PASSIVE_NOR'), 'drop', 'max(11 s, 20 s + 10 s)');
    assert.equal(h.request('skill1', 'a', 30000, 'SKILL_PASSIVE_NOR'), 'play');
  });

  test('battle events: each battle start one random own piece\'s 部署 after the opening drop-in, no 行动出发 (卫戍协议: no card list); no 行动开始 on an engagement; a random 作战中', async () => {
    const { AudioManager } = await import('../public/js/audio.js');
    const { OfficialVoiceGate, createVoicePolicy, CARD_LIST_ON } = await import('../public/js/voicePolicy.js');
    assert.equal(CARD_LIST_ON, false, 'AutoChessUIPlugin.OnGameInit disables CARD_LIST');
    const a = new AudioManager({ getManifest: () => ({ audio: { sfx: { units: {}, battle: {} } } }), win: null });
    a.ctx = {};                                        // handleBattleEvents only needs a context to run
    const said = [];
    a.voice = (id, slot, o = {}) => { said.push([id, slot, o.type ?? null]); return true; };
    a.voiceGate = new OfficialVoiceGate();
    let r = 0;
    a.voicePolicy = createVoicePolicy({
      skillOf: () => ({ skillType: 'AUTO', spCost: 4 }), slotsOf: () => ['start', 'skill1', 'skill2', 'skill3'],
      own: (u) => u.ownerId === 'p1',
      random: () => [0.9, 0.1][r++ % 2],
    });
    const wait = (ms) => new Promise((res) => setTimeout(res, ms));
    const ops = [1, 2, 3].map((id) => ({ id, spine: `char_${id}`, defId: `chess_${id}`, kind: 'op', side: 'ally', skillIndex: 0, ownerId: 'p1' }));
    const mate = { id: 4, spine: 'char_4', defId: 'chess_4', kind: 'op', side: 'ally', skillIndex: 0, ownerId: 'p2' };
    a.setFieldUnits([...ops, mate]);
    a.handleBattleEvents([['deploy', 1], ['deploy', 2], ['deploy', 3], ['deploy', 4]]);
    assert.deepEqual(said, [], 'nothing while the opening drops in (ON_BATTLE_STARTED follows _Prebuilt)');
    await wait(600);                                   // one PREBUILT_INTERVAL (+ slack) after the last deploy
    assert.deepEqual(said.map((x) => [x[1], x[2]]), [['place', 'PLACE_CHAR']], 'the plugin\'s 部署 only — no 行动出发 (no card list)');
    assert.ok(said.every((x) => x[0] !== 'char_4'), 'never a teammate\'s piece');
    assert.equal(said[0][0], 'char_3', 'a random own piece (0.9 → the last)');
    a.handleBattleEvents([['engage', 2], ['engage', 3]]);
    assert.equal(said.filter((x) => x[1] === 'faceEnemy').length, 0, 'no 行动开始 on an engagement');
    a.handleBattleEvents([['skill', 1, true], ['skill', 2, true]]);
    const skills = said.filter((x) => /^skill/.test(x[1]));
    assert.equal(skills.length, 2);
    assert.ok(skills.every((x) => x[2] === 'SKILL_PASSIVE_NOR'), 'typed by the equipped skill (AUTO, SP 4)');
    said.length = 0;
    a.setFieldUnits(ops);
    a.handleBattleEvents([['deploy', 1], ['deploy', 2], ['deploy', 3]]);
    await wait(500);
    assert.deepEqual(said.map((x) => x[1]), ['place'], 'a later round: 部署 only');
    a._opening.at -= 5000; a._opening.over = true;
    a.voicePolicy.reset();
    a.handleBattleEvents([['deploy', 2]]);
    assert.deepEqual(said.map((x) => x[1]), ['place', 'place'], 'a redeploy says its 部署 at once');
    said.length = 0;
    a.setFieldUnits(ops);
    a.handleBattleEvents([['deploy', 1], ['deploy', 2], ['deploy', 3]]);
    a.setFieldUnits(ops);                              // the field left before its opening is over: no line from it
    await wait(500);
    assert.deepEqual(said, [], 'a new field cancels the pending battle-start line');
    // where the card list is on (not 卫戍协议), 行动出发 once per game before the 部署
    const b = createVoicePolicy({ cardList: true, random: () => 0 });
    const us = [{ id: 1, def: 'char_1' }];
    assert.deepEqual(b.battleStart(0, us).map((l) => l.slot), ['start', 'place']);
    assert.deepEqual(b.battleStart(1, us).map((l) => l.slot), ['place']);
    b.newGame();
    assert.deepEqual(b.battleStart(2, us).map((l) => l.slot), ['start', 'place'], 'a new game: 行动出发 again');
  });

  test('行动开始 (VoicePlayer._OnPreviewCursorSpawn): never in 卫戍协议; with a card list the first cursor at once, later ones after 3 s without an enemy, not the last speaker', async () => {
    const { createVoicePolicy } = await import('../public/js/voicePolicy.js');
    assert.equal(createVoicePolicy({ random: () => 0 }).encounter(['char_a'], Infinity), null, '卫戍协议 (no card list): never');
    const p = createVoicePolicy({ random: () => 0, cardList: true });
    assert.equal(p.encounter([], Infinity), null, 'no card, no line');
    assert.equal(p.encounter(['char_a', 'char_b'], 0), 'char_a', 'the first time even with enemies on the field');
    p.encountered('char_a');
    assert.equal(p.encounter(['char_a', 'char_b'], 2999), null, 'later: 3 s without an enemy first');
    assert.equal(p.encounter(['char_a', 'char_b'], 3000), 'char_b', 'not the last one who said it');
    p.newGame();
    assert.equal(p.encounter(['char_a'], 0), 'char_a', 'a new game: at once again');
    const { AudioManager } = await import('../public/js/audio.js');
    const a = new AudioManager({ getManifest: () => ({ audio: { sfx: { units: {}, battle: {} } } }), win: null });
    a.ctx = {};
    a.setFieldUnits([{ id: 9, side: 'enemy', spine: 'enemy_x' }]);
    assert.equal(a.noEnemyMs(1000), 0);
    a.handleBattleEvents([['die', 9, 'killed']]);
    const t = performance.now();
    assert.ok(a.noEnemyMs(t + 3000) >= 3000, 'the field empty since the kill');
  });
});

