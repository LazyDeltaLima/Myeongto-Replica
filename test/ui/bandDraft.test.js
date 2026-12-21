// Strategy draft 队友已选 (research 09 §5 / §7, DESIGN §14 corrections): a strategy a teammate already picked cannot be
// chosen again — the server refuses it (server/match/match/phases.js pickBand → BAD_TARGET '队友已选'), bots re-draw, and the
// UI marks it (screens/bandDraft.js teammateBands). Automatic assignments (a turn that runs out, a departing seat) give
// the official default 「华法琳」 only while no teammate holds it, else the first free strategy (match/phases.js defaultBand; the
// UI names it: bandDraft.js timeoutBand) — a timed-out turn takes the highlighted band first (g.bandFocus, match/phases.js
// timeoutBand; user playtest #4 item 4: one countdown, BAND_TURN_SECONDS per turn, no separate step cap).

import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import { ERR, PHASE } from '../../shared/constants.js';
import { normalizeDraft } from '../../public/js/ui/gameLogic.js';
import { makeMatch, DATA } from '../match/harness.js';
import { draftCanPass, teammateBands, timeoutBand, allowedBands, autoPickBand, draftClock, draftTip, draftSelection, presetPreviewPicks, presetChoiceTags, presetOptions, draftArt, cutSkipArrow, bandEffectHead } from '../../public/js/screens/bandDraft.js';
import { BAND_TURN_SECONDS } from '../../server/match/Match.js';
import { withoutNameHead } from '../../public/js/ui/gameComponents.js';

const TURN_MS = BAND_TURN_SECONDS * 1000;

function draftOf(o) {
  const h = makeMatch({ mode: 'coop', ...o }).start();
  for (const ps of h.m.players.values()) if (!ps.isBot) h.m.handle(ps.playerId, { t: 'g.infoReady' });
  h.sched.advance(1);
  assert.equal(h.m.phase, PHASE.BAND_DRAFT);
  return h;
}

describe('skip requires a successor and remaining quota (upstream PR #546)', () => {
  for (const humans of [2, 3, 4]) test(`${humans} humans: the final unpicked player cannot pass to a finished player`, () => {
    const h = draftOf({ humans, seed: 5 });
    const m = h.m;
    try {
      const order = m.draft.order.slice();
      for (let i = 0; i < order.length - 1; i++) {
        const pid = order[i];
        assert.equal(m.draftTurn(), pid);
        assert.deepEqual(m.handle(pid, { t: 'g.band', bandId: m.defaultBand(pid) }), { ok: true });
      }
      const last = order.at(-1);
      assert.equal(m.draftTurn(), last);
      const pub = m.publicView().draft;
      assert.equal(pub.order.length, humans, 'the published order retains finished players');
      assert.equal(draftCanPass(normalizeDraft(pub)), false, 'the client disables 跳过 for the last picker');
      assert.equal(m.draft.skipsLeft[last], 1);
      assert.deepEqual(m.handle(last, { t: 'g.bandSkip' }), { error: ERR.BAD_TARGET, detail: 'nobody to pass to' });
      assert.equal(m.draftTurn(), last);
      assert.equal(m.draft.skipsLeft[last], 1, 'a refused skip consumes no quota');
      assert.deepEqual(m.handle(last, { t: 'g.band', bandId: m.defaultBand(last) }), { ok: true });
    } finally { m.dispose(); }
  });

  test('passing works before the final position, but a spent quota cannot be used again', () => {
    const h = draftOf({ humans: 3, seed: 5 });
    const m = h.m;
    try {
      const [first, second, third] = m.draft.order;
      assert.equal(draftCanPass(normalizeDraft(m.publicView().draft)), true);
      assert.deepEqual(m.handle(first, { t: 'g.bandSkip' }), { ok: true });
      assert.equal(m.draftTurn(), second);
      assert.deepEqual(m.handle(second, { t: 'g.bandSkip' }), { ok: true });
      assert.equal(m.draftTurn(), third);
      assert.deepEqual(m.handle(third, { t: 'g.band', bandId: m.defaultBand(third) }), { ok: true });
      assert.equal(m.draftTurn(), first);
      assert.equal(m.draft.order.length - m.draft.idx, 2);
      assert.equal(draftCanPass(normalizeDraft(m.publicView().draft)), true, 'two unpicked players left');
      assert.deepEqual(m.handle(first, { t: 'g.bandSkip' }), { error: ERR.ALREADY, detail: 'no skip left' });
      assert.equal(m.draftTurn(), first);
    } finally { m.dispose(); }
  });
});

describe('server: no duplicate strategies in the co-op draft', () => {
  test('a band picked by a teammate is refused with 队友已选; a free one is accepted', () => {
    const h = draftOf({ humans: 3, seed: 5 });
    const m = h.m;
    const [first, second, third] = m.draft.order;
    assert.deepEqual(m.handle(first, { t: 'g.band', bandId: 'band_sarkazb' }), { ok: true });
    const dup = m.handle(second, { t: 'g.band', bandId: 'band_sarkazb' });
    assert.equal(dup.error, ERR.BAD_TARGET, 'duplicate refused');
    assert.equal(m.draftTurn(), second, 'still their turn');
    assert.equal(m.bandTaken('band_sarkazb', second), true);
    assert.equal(m.bandTaken('band_sarkazb', first), false, 'your own pick is not "taken by a teammate"');
    assert.deepEqual(m.handle(second, { t: 'g.band', bandId: 'band_lisa' }), { ok: true });
    assert.equal(m.handle(third, { t: 'g.band', bandId: 'band_lisa' }).error, ERR.BAD_TARGET);
    assert.deepEqual(m.handle(third, { t: 'g.band', bandId: 'band_amiya' }), { ok: true });
    const picks = Object.values(m.publicView().draft?.picks || m.draft.picks);
    assert.equal(new Set(picks).size, picks.length, 'all different');
    // 编队确认 (after the last pick) ends once every human is done
    for (const id of [first, second, third]) m.handle(id, { t: 'g.draftReady' });
    h.sched.advance(1);
    assert.equal(m.phase, PHASE.DIY_CHOOSE);
    m.dispose();
  });

  test('bots never take a strategy a teammate already holds', () => {
    for (const seed of [1, 2, 3, 4, 6, 9, 11]) {
      const h = draftOf({ humans: 1, bots: 3, seed });
      const m = h.m;
      // the human picks first when it is their turn; bots pick by themselves
      h.run(() => m.phase !== PHASE.BAND_DRAFT || m.draftTurn() === 'p_0', { maxTime: 20000 });
      if (m.phase === PHASE.BAND_DRAFT) assert.deepEqual(m.handle('p_0', { t: 'g.band', bandId: 'band_bldsk' }), { ok: true });
      h.run(() => m.phase !== PHASE.BAND_DRAFT, { maxTime: 60000 });
      const ids = [...m.players.values()].map((p) => p.bandId);
      assert.equal(new Set(ids).size, ids.length, `seed ${seed}: distinct strategies ${ids}`);
      for (const id of ids) assert.ok(DATA.bands[id], id);
      m.dispose();
    }
  });

  test('solo: the rule has nothing to compare against', () => {
    const h = makeMatch({ mode: 'solo', seed: 2 }).start();
    h.m.handle('p_0', { t: 'g.infoReady' });
    h.sched.advance(1);
    assert.equal(h.m.bandTaken('band_orchid', 'p_0'), false);
    assert.deepEqual(h.m.handle('p_0', { t: 'g.band', bandId: 'band_orchid' }), { ok: true });
    h.m.dispose();
  });
});

describe('UI: teammateBands', () => {
  test('maps each band a teammate picked to its pickers; never the viewer', () => {
    const picks = new Map([['a', 'band_x'], ['b', 'band_y'], ['c', 'band_x'], ['me', 'band_z']]);
    const t = teammateBands(picks, 'me');
    assert.deepEqual([...t.keys()].sort(), ['band_x', 'band_y']);
    assert.deepEqual(t.get('band_x'), ['a', 'c']);
    assert.equal(t.has('band_z'), false);
    assert.equal(teammateBands(null, 'me').size, 0);
  });
});

describe('UI: draftSelection (review regression)', () => {
  test('on my turn a selection a teammate took meanwhile moves to the first free band; otherwise it is kept', async () => {
    const { draftSelection } = await import('../../public/js/screens/bandDraft.js');
    const bands = [{ bandId: 'a' }, { bandId: 'b' }, { bandId: 'c' }];
    const taken = new Map([['a', ['p1']]]);
    assert.equal(draftSelection(null, { bands, taken, myPick: null, myTurn: false }), 'b', 'default: first free');
    assert.equal(draftSelection(null, { bands, taken, myPick: 'c', myTurn: false }), 'c', 'default: my pick');
    assert.equal(draftSelection('a', { bands, taken, myPick: null, myTurn: false }), 'a', 'browsing a taken band is fine while waiting');
    assert.equal(draftSelection('a', { bands, taken, myPick: null, myTurn: true }), 'b', 'my turn: off the taken band');
    assert.equal(draftSelection('c', { bands, taken, myPick: null, myTurn: true }), 'c', 'a free selection is kept');
    assert.equal(draftSelection('a', { bands, taken, myPick: 'c', myTurn: false }), 'a', 'after my pick nothing moves');
    assert.equal(draftSelection('x', { bands: [], taken, myPick: null, myTurn: true }), 'x', 'no bands: unchanged');
  });
});

describe('server: automatic assignments never duplicate a teammate\'s strategy', () => {
  const distinct = (m) => {
    const ids = [...m.players.values()].map((p) => p.bandId);
    assert.equal(new Set(ids).size, ids.length, `distinct strategies ${ids}`);
    for (const id of ids) assert.ok(DATA.bands[id], id);
    return ids;
  };

  test('a turn that runs out (no highlight): 华法琳 when free, else the first free strategy (sortId order)', () => {
    const h = draftOf({ humans: 3, seed: 5 });
    const m = h.m;
    const [first, second, third] = m.draft.order;
    assert.deepEqual(m.handle(first, { t: 'g.band', bandId: 'band_bldsk' }), { ok: true });
    assert.equal(m.defaultBand(second), 'band_amiya', 'the next free strategy by sortId');
    h.sched.advance(TURN_MS - 1);
    assert.equal(m.draft.picks[second], undefined, `the whole ${BAND_TURN_SECONDS} s`);
    h.sched.advance(2);
    assert.equal(m.draft.picks[second], 'band_amiya', 'timeout never assigns 队友已选 华法琳');
    assert.equal(h.ps(second).lp, DATA.bands.band_amiya.totalHp, 'the LP of the assigned strategy');
    assert.equal(m.draftTurn(), third);
    h.sched.advance(TURN_MS + 1);
    assert.equal(m.draft.picks[third], 'band_duyaoy');
    distinct(m);
    m.dispose();
  });

  test('a turn that runs out takes the highlighted strategy (g.bandFocus) while it is free', () => {
    const h = draftOf({ humans: 3, seed: 5 });
    const m = h.m;
    const [first, second, third] = m.draft.order;
    // highlights may come before the turn; the last one counts; null clears it
    assert.deepEqual(m.handle(third, { t: 'g.bandFocus', bandId: 'band_lisa' }), { ok: true });
    assert.deepEqual(m.handle(second, { t: 'g.bandFocus', bandId: 'band_amiya' }), { ok: true });
    assert.deepEqual(m.handle(second, { t: 'g.bandFocus', bandId: 'band_sarkazb' }), { ok: true });
    assert.equal(m.handle(second, { t: 'g.bandFocus', bandId: 'band_nope' }).error, ERR.BAD_TARGET);
    assert.deepEqual(m.handle(first, { t: 'g.band', bandId: 'band_lisa' }), { ok: true });
    assert.equal(m.handle(first, { t: 'g.bandFocus', bandId: 'band_amiya' }).error, ERR.ALREADY, 'nothing to highlight after the pick');
    h.sched.advance(TURN_MS + 1);
    assert.equal(m.draft.picks[second], 'band_sarkazb', 'the highlighted strategy');
    assert.equal(h.ps(second).lp, DATA.bands.band_sarkazb.totalHp);
    // the third player highlighted 华法琳's neighbour band_lisa — a teammate took it meanwhile: the default instead
    assert.equal(m.timeoutBand(third), 'band_bldsk', '队友已选: never assigned');
    h.sched.advance(TURN_MS + 1);
    assert.equal(m.draft.picks[third], 'band_bldsk');
    distinct(m);
    m.dispose();
    const h2 = draftOf({ humans: 2, seed: 5 });
    const [a] = h2.m.draft.order;
    assert.deepEqual(h2.m.handle(a, { t: 'g.bandFocus', bandId: 'band_amiya' }), { ok: true });
    assert.deepEqual(h2.m.handle(a, { t: 'g.bandFocus' }), { ok: true }, 'cleared');
    h2.sched.advance(TURN_MS + 1);
    assert.equal(h2.m.draft.picks[a], 'band_bldsk', 'no highlight: the default');
    assert.equal(h2.m.handle(a, { t: 'g.bandFocus', bandId: 'band_amiya' }).error, ERR.ALREADY);
    h2.m.dispose();
  });

  test('the default stays 华法琳 while nobody holds it (also for a player whose teammates picked others)', () => {
    const h = draftOf({ humans: 2, seed: 5 });
    const m = h.m;
    const [first, second] = m.draft.order;
    assert.deepEqual(m.handle(first, { t: 'g.band', bandId: 'band_amiya' }), { ok: true });
    assert.equal(m.defaultBand(second), 'band_bldsk');
    h.sched.advance(TURN_MS + 1);
    assert.equal(m.draft.picks[second], 'band_bldsk');
    m.dispose();
  });

  test('every human idle: the turn timeouts assign distinct strategies (no separate step cap)', () => {
    const h = draftOf({ humans: 4, seed: 9 });
    const m = h.m;
    h.run(() => m.phase !== PHASE.BAND_DRAFT, { maxTime: 4 * TURN_MS + 10000 });
    assert.equal(m.phase, PHASE.DIY_CHOOSE);
    const ids = distinct(m);
    assert.ok(ids.includes('band_bldsk'), 'the first idle player still gets the official default');
    for (const ps of m.players.values()) assert.equal(ps.lp, DATA.bands[ps.bandId].totalHp, `${ps.playerId} LP follows its strategy`);
    m.dispose();
  });

  test('the step cap (finishBandDraft) assigns the remaining seats one after another without duplicates', () => {
    const h = draftOf({ humans: 3, seed: 5 });
    const m = h.m;
    const [first] = m.draft.order;
    assert.deepEqual(m.handle(first, { t: 'g.band', bandId: 'band_bldsk' }), { ok: true });
    m.finishBandDraft(true);
    distinct(m);
    assert.equal(m.phase, PHASE.DIY_CHOOSE);
    m.dispose();
  });

  test('a departing seat passes with a free strategy; mixed with bots nobody shares one', () => {
    const h = draftOf({ humans: 3, seed: 5 });
    const m = h.m;
    const [first, second] = m.draft.order;
    assert.deepEqual(m.handle(first, { t: 'g.band', bandId: 'band_bldsk' }), { ok: true });
    m.onLeave(second);
    assert.notEqual(m.draft.picks[second], 'band_bldsk', 'the leaver does not duplicate 华法琳');
    assert.ok(DATA.bands[m.draft.picks[second]]);
    m.dispose();
    for (const seed of [1, 2, 3, 4]) {
      const h2 = draftOf({ humans: 2, bots: 2, seed });
      h2.run(() => h2.m.phase !== PHASE.BAND_DRAFT, { maxTime: 120000 });
      distinct(h2.m);
      h2.m.dispose();
    }
  });
});

describe('UI: timeoutBand (the tip names what a timeout gives me)', () => {
  const bands = allowedBands([
    { bandId: 'band_amiya', sortId: 2 }, { bandId: 'band_bldsk', sortId: 1 }, { bandId: 'band_duyaoy', sortId: 3 },
    { bandId: 'band_solo', sortId: 0, modeTypeList: ['SINGLE'] },
  ], 'MULTI');
  test('allowedBands keeps the server order (sortId, then id) and the mode filter', () => {
    assert.deepEqual(bands.map((b) => b.bandId), ['band_bldsk', 'band_amiya', 'band_duyaoy']);
  });
  test('华法琳 while free; else the first free one; never a taken one', () => {
    assert.equal(timeoutBand(bands, new Map()), 'band_bldsk');
    assert.equal(timeoutBand(bands, new Map([['band_amiya', ['a']]])), 'band_bldsk');
    assert.equal(timeoutBand(bands, new Map([['band_bldsk', ['a']]])), 'band_amiya');
    assert.equal(timeoutBand(bands, new Map([['band_bldsk', ['a']], ['band_amiya', ['b']]])), 'band_duyaoy');
    assert.equal(timeoutBand([], new Map()), 'band_bldsk', 'no data yet: the official default');
    assert.equal(timeoutBand(bands, null), 'band_bldsk');
  });
  test('matches the server for every combination of taken strategies', () => {
    const h = draftOf({ humans: 4, seed: 3 });
    const m = h.m;
    const all = allowedBands(Object.values(DATA.bands), 'MULTI');
    assert.deepEqual(all.map((b) => b.bandId), m.gd.bandIds(), 'same order as gd.bandIds');
    const [a, b, c, d] = m.draft.order;
    for (const picks of [[], ['band_bldsk'], ['band_bldsk', 'band_amiya'], ['band_amiya', 'band_duyaoy'], ['band_bldsk', 'band_amiya', 'band_duyaoy']]) {
      m.draft.picks = Object.fromEntries(picks.map((id, i) => [[a, b, c][i], id]));
      const taken = teammateBands(new Map(Object.entries(m.draft.picks)), d);
      assert.equal(timeoutBand(all, taken), m.defaultBand(d), `picks ${picks}`);
    }
    m.dispose();
  });
});

describe('UI: one countdown and the highlighted band (user playtest #4 item 4)', () => {
  const bands = allowedBands([
    { bandId: 'band_amiya', sortId: 2 }, { bandId: 'band_bldsk', sortId: 1 }, { bandId: 'band_duyaoy', sortId: 3 },
  ], 'MULTI');

  test('draftClock: the step header counts the current turn down (m.public.deadline = draft.turnDeadline); untimed ⇒ none', () => {
    assert.deepEqual(draftClock({ deadline: 5000, draft: { turnDeadline: 5000, turnSeconds: 30 } }), { deadline: 5000, total: 30 });
    assert.deepEqual(draftClock({ deadline: 0, draft: { turnDeadline: 7000, turnSeconds: 30 } }), { deadline: 7000, total: 30 }, 'the turn deadline stands in');
    assert.equal(draftClock({ deadline: 0, draft: { turnDeadline: 0, untimed: true, turnSeconds: 0 } }), null);
    assert.equal(draftClock({ deadline: 9000, draft: { untimed: true } }), null, 'an untimed draft shows no clock');
    assert.equal(draftClock({ deadline: 0, draft: { turnDeadline: 0 } }), null);
    assert.equal(draftClock(null), null);
    assert.deepEqual(draftClock({ deadline: 4000, draft: {} }), { deadline: 4000, total: null });
    assert.deepEqual(draftClock({ deadline: 6000, draft: { turnDeadline: 0, turnSeconds: 50, confirm: { deadline: 6000, seconds: 10 } } }),
      { deadline: 6000, total: 10 }, '编队确认 counts its own 10 s');
  });

  test('전략별 선발 프리셋: the 自选预设 row previews the roster a choice applies and tags it', () => {
    const st = { presets: { laterano: { a: 1 } }, base: { b: 2 } };
    assert.deepEqual(presetPreviewPicks('laterano', st, { c: 3 }), { a: 1 });
    assert.deepEqual(presetPreviewPicks('yan', st, { c: 3 }), {}, 'a faction without a preset: its empty roster (maintainer decision 2026-10-29)');
    assert.deepEqual(presetPreviewPicks('base', st, { c: 3 }), { b: 2 });
    assert.deepEqual(presetPreviewPicks('keep', st, { c: 3 }), { c: 3 });
    assert.deepEqual(presetChoiceTags('laterano', { link: 'laterano', rec: 'laterano' }), ['linked']);
    assert.deepEqual(presetChoiceTags('laterano', { link: null, rec: 'laterano' }), ['rec']);
    assert.deepEqual(presetChoiceTags('yan', { link: 'laterano', rec: 'laterano' }), [], 'this match\'s other choice: no tag');
    assert.deepEqual(presetChoiceTags('siracusa', { off: ['siracusaShip'] }), ['off'], 'a disabled bond is still offered, tagged');
    assert.deepEqual(presetChoiceTags('keep', { off: ['siracusaShip'] }), []);
    assert.deepEqual(presetChoiceTags('keep', { link: 'keep', rec: 'laterano' }), [], 'a turned-off recommendation reads as no link');
    assert.deepEqual(presetChoiceTags('laterano', { link: 'keep', rec: 'laterano' }), [], 'picked again this match: no 推荐 tag');
    // the dropdown: 保持当前编队, 不使用预设, then the eight factions with their icon record, 未设置 / 本局禁用
    const opts = presetOptions({ yan: { a: 1 } }, ['siracusaShip']);
    assert.deepEqual(opts.map((o) => o.v), ['keep', 'base', 'yan', 'sargon', 'victoria', 'kjerag', 'laterano', 'aegir', 'siracusa', 'kazimierz']);
    assert.equal(opts.find((o) => o.v === 'yan').f.id, 'yan');
    assert.equal(opts.find((o) => o.v === 'yan').empty, false);
    assert.equal(opts.find((o) => o.v === 'sargon').empty, true);
    assert.equal(opts.find((o) => o.v === 'siracusa').off, true);
    assert.equal(opts[0].f, undefined, 'no icon for 保持当前编队');
  });

  test('the server publishes one clock: deadline = turnDeadline, turnSeconds = the turn length; AI seats pick at once', () => {
    const h = draftOf({ humans: 2, bots: 2, seed: 9 });
    const m = h.m;
    h.sched.advance(1);
    const turn = m.draftTurn();
    assert.ok(turn && !turn.startsWith('ai_'), `a human's turn after the AI seats picked at once (${m.draft.order})`);
    const pub = m.publicView();
    assert.equal(pub.deadline, pub.draft.turnDeadline, 'one countdown');
    assert.equal(pub.draft.turnSeconds, BAND_TURN_SECONDS);
    assert.ok(Math.abs(pub.deadline - h.sched.now() - TURN_MS) <= 2, 'a whole turn left');
    assert.deepEqual(draftClock(pub), { deadline: pub.deadline, total: BAND_TURN_SECONDS });
    m.dispose();
  });

  test('autoPickBand: the highlighted band while free, else timeoutBand; nothing after my pick', () => {
    assert.equal(autoPickBand('band_duyaoy', { bands, taken: new Map() }), 'band_duyaoy');
    assert.equal(autoPickBand('band_duyaoy', { bands, taken: new Map([['band_duyaoy', ['a']]]) }), 'band_bldsk', '队友已选 ⇒ the default');
    assert.equal(autoPickBand(null, { bands, taken: new Map() }), 'band_bldsk');
    assert.equal(autoPickBand('band_unknown', { bands, taken: new Map() }), 'band_bldsk', 'not a band of the mode');
    assert.equal(autoPickBand('band_amiya', { bands, taken: new Map([['band_bldsk', ['a']], ['band_amiya', ['b']]]) }), 'band_duyaoy');
    assert.equal(autoPickBand('band_amiya', { bands, taken: new Map(), myPick: 'band_amiya' }), null);
  });

  test('the selection starts on what a timeout gives (华法琳 while free), so the tip names the highlighted band', () => {
    assert.equal(draftSelection(null, { bands, taken: new Map(), myPick: null, myTurn: false }), 'band_bldsk');
    assert.equal(draftSelection(null, { bands, taken: new Map([['band_bldsk', ['a']]]), myPick: null, myTurn: true }), 'band_amiya');
    assert.equal(draftSelection('band_bldsk', { bands, taken: new Map([['band_bldsk', ['a']]]), myPick: null, myTurn: true }), 'band_amiya', 'taken on my turn ⇒ the default');
    assert.match(draftTip({ timed: true, turnSeconds: 30, autoName: '华法琳' }), /每位博士有 30 秒，超时将自动选择当前选中的「华法琳」/);
    assert.match(draftTip({ timed: true, turnSeconds: 30, autoName: '阿米娅', selected: false }), /超时将自动选择「阿米娅」$/);
    assert.equal(draftTip({ timed: true, turnSeconds: 30, autoName: null }), '联合模拟在选择策略时可以进行一次跳过；每位博士有 30 秒');
    assert.equal(draftTip({ timed: false, autoName: '华法琳' }), '联合模拟在选择策略时可以进行一次跳过；本局不限时');
  });

  test('a single human with AI teammates: the draft is untimed (soloUntimed), keeps the co-op order and its skip', () => {
    const h = draftOf({ humans: 1, bots: 3, seed: 4 });
    const m = h.m;
    h.run(() => m.draftTurn() === 'p_0' || m.phase !== PHASE.BAND_DRAFT, { maxTime: 1000 });
    assert.equal(m.draftTurn(), 'p_0');
    const pub = m.publicView();
    assert.equal(pub.deadline, 0);
    assert.equal(pub.draft.untimed, true);
    assert.equal(pub.draft.turnSeconds, 0);
    assert.equal(draftClock(pub), null);
    h.sched.advance(10 * 60_000);
    assert.equal(m.phase, PHASE.BAND_DRAFT, 'waits for the player');
    assert.equal(m.draftTurn(), 'p_0');
    if (m.draft.order.length - m.draft.idx > 1) assert.deepEqual(m.handle('p_0', { t: 'g.bandSkip' }), { ok: true }, 'the co-op skip stays');
    m.dispose();
  });
});

// the official look (maintainer decision 2026-11-08): a part draws the bandChoose sprites only with all of them, else its CSS look
describe('draft art: the official sprites per part', () => {
  const ORDER = ['player_list_back', 'player_list_back_dec', 'player_list_dec_back', 'player_card_self_frame', 'icon_self_room',
    'team_list_selected_arrow', 'player_card_waiting', 'player_card_selecting', 'player_card_team_frame', 'player_card_ready'];
  const DETAIL = ['team_info_back', 'team_icon_frame', 'team_hp_back', 'team_id_title', 'team_intro_title'];
  const manifest = (names) => ({ ui: Object.fromEntries(names.map((n) => [`bandChoose/${n}`, `/assets/ui/bandChoose/${n}.png`])) });
  test('every sprite present: one CSS variable each, pointing at the manifest URL', () => {
    const m = manifest([...ORDER, ...DETAIL]);
    const order = draftArt('order', m);
    for (const n of ORDER) assert.ok(order.includes(`url("/assets/ui/bandChoose/${n}.png")`), n);
    assert.equal(order.split(';').length, ORDER.length);
    const detail = draftArt('detail', m);
    for (const n of DETAIL) assert.ok(detail.includes(`/${n}.png`), n);
    assert.ok(!detail.includes('player_card'), 'the detail part carries only its own sprites');
  });
  test('one sprite missing (a mirror without the new ones): that part keeps its CSS look, the other still draws', () => {
    const m = manifest([...ORDER.filter((n) => n !== 'player_card_ready'), ...DETAIL]);
    assert.equal(draftArt('order', m), '');
    assert.ok(draftArt('detail', m).length > 0);
    assert.equal(draftArt('order', null), '');
    assert.equal(draftArt('detail', { ui: {} }), '');
  });
  test('the 跳过 arrow is cut only where a canvas exists: no DOM → null (the button keeps its icon)', async () => {
    assert.equal(await cutSkipArrow('/assets/ui/bandChoose/btn_skip.png'), null);
  });
});

// ---- 规程's strategy sections (泛用型策略 / 盟约型策略; docs/rules/ui.md 「upstream v0.4.0 규정 화면 작은 것들」) ----------------

test('规程 draft sections: every bandType has a header, each type is one run in sortId order (one header each); 盟约 has none', async () => {
  const { BAND_SECTIONS } = await import('../../public/js/screens/bandDraft.js');
  const { readFileSync, existsSync } = await import('node:fs');
  const file = new URL('../../data/seasons/act3autochess/bands.json', import.meta.url);
  if (!existsSync(file)) return;
  const bands = Object.values(JSON.parse(readFileSync(file, 'utf8')));
  for (const s of ['MULTI', 'SINGLE']) {
    const shown = allowedBands(bands, s);
    const runs = shown.map((b) => b.bandType).filter((t, i, a) => t !== a[i - 1]);
    assert.deepEqual(runs, ['GENERAL', 'BONDRELEVANT'], `${s}: one run per type — a header for each, GENERAL first`);
    for (const b of shown) assert.ok(BAND_SECTIONS[b.bandType], `${b.bandId}: bandType ${b.bandType} has a header`);
  }
  assert.ok(Object.values(DATA.bands).every((b) => b.bandType == null), '盟约 strategies have no bandType, so no header');
});

describe('strategy detail: the effect is named once (bandEffectHead)', () => {
  test('every strategy of every season and language: no 【effect】 head in front of a text that already names it', async () => {
    const { readFileSync, readdirSync } = await import('node:fs');
    const dir = new URL('../../data/i18n/', import.meta.url);
    let seen = 0;
    /** @param {string} where @param {Record<string, { effectName?: string, desc?: string, descRaw?: string }>} bands */
    const check = (where, bands) => {
      for (const [id, b] of Object.entries(bands || {})) {
        const text = String(b.descRaw || b.desc || '');
        if (!b.effectName || !text) continue;
        seen++;
        const head = bandEffectHead(b, text);
        assert.ok(head === '' || !text.includes(b.effectName),
          `${where} ${id}: the detail would show 「${head}${text.slice(0, 30)}…」 — the effect name twice; bandEffectHead must see the [ ] form too (ui/gameComponents.js namesHead; docs/rules/ui.md 「전략 효과 이름은 한 번」)`);
      }
    };
    check('zh', DATA.bands);
    for (const f of readdirSync(dir).filter((x) => x.endsWith('.json'))) check(f, JSON.parse(readFileSync(new URL(f, dir), 'utf8')).files?.bands);
    assert.ok(seen > 100, `the sweep ran over the strategies (${seen})`);
    assert.equal(bandEffectHead({ effectName: '重点监护' }, '开始作战时'), '【重点监护】', 'a text without the name still gets its head');
  });

  test('views titled with the effect name drop the text\'s own head (withoutNameHead): every strategy, season and language', async () => {
    const { readFileSync, readdirSync } = await import('node:fs');
    const read = (/** @type {URL} */ u) => JSON.parse(readFileSync(u, 'utf8'));
    const dir = new URL('../../data/i18n/', import.meta.url);
    let cut = 0;
    /** @param {string} where @param {Record<string, { effectName?: string, desc?: string, descRaw?: string }>} bands */
    const check = (where, bands) => {
      for (const [id, b] of Object.entries(bands || {})) {
        const text = String(b.descRaw || b.desc || '');
        if (!b.effectName || !text) continue;
        const body = withoutNameHead(text, b.effectName);
        if (body !== text) cut++;
        assert.ok(!body.startsWith(`【${b.effectName}】`) && !body.startsWith(`[${b.effectName}]`) && !/^\s/.test(body),
          `${where} ${id}: a view titled 「${b.effectName}」 would show 「${body.slice(0, 30)}…」 — the effect name twice (docs/rules/ui.md 「전략 효과 이름은 한 번」)`);
      }
    };
    check('zh', DATA.bands);
    check('zh act3autochess', read(new URL('../../data/seasons/act3autochess/bands.json', import.meta.url)));
    for (const f of readdirSync(dir).filter((x) => x.endsWith('.json'))) check(f, read(new URL(f, dir)).files?.bands);
    assert.ok(cut > 200, `the sweep cut heads off the strategies' texts (${cut})`);
    assert.equal(withoutNameHead('【溃心领域-1级】\n拖拽使用', '溃心领域'), '【溃心领域-1级】\n拖拽使用', 'a stage head carrying its level stays');
    assert.equal(withoutNameHead('[협력 전진]\n패시브 효과', '협력 전진'), '패시브 효과');
  });
});
