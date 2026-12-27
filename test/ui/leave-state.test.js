// Leaving a match or a room leaves nothing of it behind (docs/rules/ui.md 「시뮬레이션을 나갈 때 비우는 것」): the broadcast lines and
// emotes in the store, and the battle start's voice line that waits for the opening deployment to end (audio.js). The
// lines and the battle come from a real match (test/match/harness.js); quitMatch, the store, the battle runner and the
// audio manager are the page's own.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { DATA, makeMatch } from '../match/harness.js';
import { getData } from '../../server/data.js';
import { hasGeneratedData, DataSource } from '../../server/sim/simdata.js';
import * as specMod from '../../server/sim/spec.js';
import { PHASE, PREBUILT_INTERVAL } from '../../shared/constants.js';
import { net } from '../../public/js/net.js';
import { store, initialState, emptyMatch, selectRoute } from '../../public/js/store.js';
import { quitMatch } from '../../public/js/ui/matchChrome.js';
import { activeBubbles } from '../../public/js/ui/gameLogic.js';
import { scheduleBubbles, statusBubbleFields } from '../../public/js/ui/statusBubbles.js';
import { audio, installAudio } from '../../public/js/audio.js';
import { createBattleRunner } from '../../public/js/battle/runner.js';
import '../../public/js/voice.js';

const quiet = { warn() {}, error() {}, info() {}, debug() {} };
const ACT3 = hasGeneratedData() ? getData({ log: quiet, season: 'act3autochess' }) : null;
const JS = fileURLToPath(new URL('../../public/js/', import.meta.url));

/** The page's store in a running match of p_0; restored after the test. */
function inMatch(t, pub) {
  const previous = store.get();
  t.after(() => store.set(previous));
  store.set({ ...initialState, me: { playerId: 'p_0', name: 'A', token: null }, session: { entered: true },
    room: { code: 'QTES', mode: 'coop', inMatch: true }, match: { ...emptyMatch(), public: pub } });
}

test('a match left for good takes its broadcast lines and emotes along: none shows in the next match', { skip: !ACT3 }, async (t) => {
  const h = makeMatch({ mode: 'coop', modeId: 'mode_multi_normal', humans: 2, seed: 5, data: ACT3, season: 'act3autochess', fake: true }).start();
  h.toPrep(1);
  h.ps('p_0').addFunds?.(99);
  assert.equal(h.m.handle('p_0', { t: 'g.levelUp' })?.ok, true, 'the case under test ran: a shop level broadcast');
  assert.equal(h.m.handle('p_0', { t: 'g.emote', id: 'autochess_battle_happy' }).ok, true);
  const line = h.lastBc('m.ticker');
  const emote = h.lastBc('m.emote');
  assert.equal(line.type, 'SHOP_LEVEL');
  h.m.dispose();

  inMatch(t, { phase: PHASE.PREP, round: 1, players: [] });
  const now = Date.now();
  // as main.js keeps them
  store.set({
    ticker: [{ id: 1, text: 'x', at: now, type: line.type, playerId: line.playerId, round: 1, priority: line.priority, ...statusBubbleFields(line) }],
    emotes: [{ seq: 2, playerId: emote.playerId, id: emote.id, set: 'official', at: now }],
  });
  const shown = () => [scheduleBubbles(store.get().ticker, now + 100, 1).shown.size, activeBubbles(store.get().emotes, now + 100).size];
  assert.deepEqual(shown(), [1, 1], 'both show in the match they belong to');
  t.mock.method(net, 'request', async () => ({ t: 'ok' }));
  await quitMatch();
  store.set({ room: { code: 'NEXT', mode: 'coop', inMatch: true }, match: { ...emptyMatch(), public: { phase: PHASE.PREP, round: 1, players: [] } } });
  assert.deepEqual(shown(), [0, 0], 'the next match shows neither');
});

/** The b.start of a round with a board, for p_0 of a client-combat match. */
function realStart() {
  const h = makeMatch({ mode: 'coop', difficulty: 'NORMAL', humans: 1, bots: 1, seed: 7301, captureFrames: false, clientCombat: true, clients: false });
  h.autoHumans();
  h.m.start();
  h.run(() => h.m.phase === PHASE.COMBAT && h.m.round === 2, { maxSteps: 3e6 });
  const msg = h.lastTo('p_0', 'b.start');
  h.m.dispose();
  return msg;
}

/** Play the battle's opening deployment into the page's audio, run `then`, and return the voice lines said afterwards. */
async function openingLines(t, start, then) {
  inMatch(t, { phase: PHASE.COMBAT, round: 2, players: [] });
  const said = [];
  const { ctx, voice, playBgm } = audio;
  audio.ctx = /** @type {any} */ ({});            // any: handleBattleEvents only asks whether there is a context
  audio.voice = (id, slot) => { said.push([id, slot]); return true; };
  audio.playBgm = () => {};
  const off = installAudio({ getManifest: () => ({ audio: { sfx: { units: {}, battle: {} } } }), subscribe: store.subscribe, getState: store.get, selectRoute });
  let clock = 1000;
  let frames = [];
  const handlers = new Map();
  const runner = createBattleRunner({
    net: { on: (k, fn) => { handlers.set(k, fn); return () => {}; }, send: () => true, request: async () => ({ t: 'ok' }) },
    store, doc: { hidden: false, addEventListener() {} }, now: () => clock,
    raf: (fn) => { frames.push(fn); return frames.length; }, caf: () => {}, setInterval: () => 1, clearInterval: () => {},
    loadSim: async () => ({ spec: specMod, ds: new DataSource(DATA, null) }), logger: { ...quiet, log() {} },
  });
  let deploys = 0;
  runner.on('field', (f) => audio.setFieldUnits((f.field ?? f).units));
  runner.on('ev', (e) => { deploys += e.ev.filter((x) => x[0] === 'deploy').length; audio.handleBattleEvents(e.ev); });
  try {
    handlers.get('b.start')(start);
    for (let i = 0; i < 400 && !deploys; i++) {
      await new Promise((res) => setImmediate(res));
      clock += 1000 / 60;
      const q = frames; frames = [];
      for (const fn of q) fn(clock);
    }
    assert.ok(deploys > 0, 'the opening deployment ran');
    assert.deepEqual(said, [], 'nothing while the opening drops in');
    await then();
    await new Promise((res) => setTimeout(res, PREBUILT_INTERVAL * 1000 + 800));
    return said;
  } finally {
    off();
    audio.setFieldUnits([]);
    Object.assign(audio, { ctx, voice, playBgm });
  }
}

test("a match left during the opening deployment says no battle start line in the lobby", async (t) => {
  const start = realStart();
  const stayed = await openingLines(t, start, () => {});
  assert.deepEqual(stayed.map((x) => x[1]), ['place'], 'a player who stays hears the line');
  t.mock.method(net, 'request', async () => ({ t: 'ok' }));
  const left = await openingLines(t, start, quitMatch);
  assert.equal(selectRoute(store.get()), 'lobby');
  assert.deepEqual(left, [], 'the line of the match left (docs/rules/audio.md 「스킬 효과음」: a battle\'s sounds end with it)');
});

test('store.js is the only place that empties the match: every way out goes through leaveMatch / leaveRoom', () => {
  const files = fs.readdirSync(JS, { recursive: true }).map(String).filter((f) => f.endsWith('.js') && f !== 'store.js');
  const own = files.filter((f) => /\bemptyMatch\b|\bmatch: \{ public: null/.test(fs.readFileSync(path.join(JS, f), 'utf8')));
  assert.ok(files.length > 100);
  assert.deepEqual(own, [], 'these clear the match by hand and leave its lines and emotes behind: call leaveMatch / leaveRoom (docs/rules/ui.md 「시뮬레이션을 나갈 때 비우는 것」)');
});
