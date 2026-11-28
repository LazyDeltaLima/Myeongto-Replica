// public/js/ui/themeVoice.js + audio.themeVoice: the 乌萨斯齐心团 theme's effect voices (docs/rules/audio.md 「테마 효과 음성」).
// The table (which trigger, its probability / cd / priority and lines) is the extract's prefabs.json `voice`
// (tools/local-extract/autochess_themes.py theme_voice — test/local-extract-themes.test.js); here: when the triggers fire,
// the gate, the voice channel, and a buy / upgrade / freeze through the real match path's m.private.

import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, existsSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import { THEME_VOICE_TRIGGERS, HIGH_TIER, ThemeVoiceGate, themeVoiceTable, voiceState, stateTriggers, phaseTriggers } from '../../public/js/ui/themeVoice.js';
import { AudioManager } from '../../public/js/audio.js';
import { makeMatch } from '../match/harness.js';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');

/** A table of three rows: one always speaks (p 1, cd 0), one on a 10 s cooldown, one rare. */
const TABLE = {
  AUTOCHESS_REST_BOSS: { probability: 1, cdMs: 0, priority: 2, urls: ['/b.mp3'] },
  AUTOCHESS_SHOP_UPGRADE: { probability: 1, cdMs: 10_000, priority: 4, urls: ['/u1.mp3', '/u2.mp3'] },
  AUTOCHESS_REST_NO_HP_LOSS: { probability: 0.8, cdMs: 200_000, priority: 5, urls: ['/n.mp3'] },
};

describe('ThemeVoiceGate: one line per check, the smaller priority first, a cooled trigger skipped without a roll', () => {
  test('priority: the boss rest line wins over the no-loss line of the same 休整期', () => {
    const gate = new ThemeVoiceGate({ random: () => 0 });
    assert.deepEqual(gate.pick(['AUTOCHESS_REST_NO_HP_LOSS', 'AUTOCHESS_REST_BOSS'], TABLE, 0), { trigger: 'AUTOCHESS_REST_BOSS', url: '/b.mp3' });
  });

  test('cooldown in seconds: a second upgrade inside 10 s is silent, after it speaks again; a failed roll starts no cooldown', () => {
    let rolls = 0;
    const gate = new ThemeVoiceGate({ random: () => { rolls += 1; return 0.5; } });
    assert.equal(gate.pick(['AUTOCHESS_SHOP_UPGRADE'], TABLE, 0)?.trigger, 'AUTOCHESS_SHOP_UPGRADE');
    rolls = 0;
    assert.equal(gate.pick(['AUTOCHESS_SHOP_UPGRADE'], TABLE, 9_999), null);
    assert.equal(rolls, 0, 'a trigger on its cooldown does not roll');
    assert.equal(gate.pick(['AUTOCHESS_SHOP_UPGRADE'], TABLE, 10_000)?.trigger, 'AUTOCHESS_SHOP_UPGRADE');
    const rare = new ThemeVoiceGate({ random: () => 0.9 });
    assert.equal(rare.pick(['AUTOCHESS_REST_NO_HP_LOSS'], TABLE, 0), null, '0.9 ≥ p 0.8: no line');
    rare.random = () => 0;
    assert.equal(rare.pick(['AUTOCHESS_REST_NO_HP_LOSS'], TABLE, 1)?.trigger, 'AUTOCHESS_REST_NO_HP_LOSS', 'the failed roll left it ready');
  });

  test('a failed roll falls through to the next fired trigger; a trigger the table lacks is ignored', () => {
    const seq = [0.9, 0, 0];
    const gate = new ThemeVoiceGate({ random: () => seq.shift() ?? 0 });
    assert.equal(gate.pick(['AUTOCHESS_FREEZE', 'AUTOCHESS_REST_NO_HP_LOSS', 'AUTOCHESS_SHOP_UPGRADE'], TABLE, 0)?.trigger, 'AUTOCHESS_SHOP_UPGRADE');
    assert.equal(gate.pick([], TABLE, 0), null);
    assert.equal(gate.pick(['AUTOCHESS_REST_BOSS'], null, 0), null);
  });
});

describe('phaseTriggers: 协议启动 and the 休整期', () => {
  const base = { round: 3, bossRound: 9, hiddenRound: 12, foughtLp: null, lp: 100 };
  test('the first phase a page sees says nothing; 协议启动 → GAME_START only on round 1', () => {
    assert.deepEqual(phaseTriggers({ ...base, prev: null, phase: 'PREP' }), []);
    assert.deepEqual(phaseTriggers({ ...base, round: 1, prev: 'BATTLE_CHECK', phase: 'ROUND_START' }), ['AUTOCHESS_GAME_START']);
    assert.deepEqual(phaseTriggers({ ...base, round: 2, prev: 'BATTLE_CHECK', phase: 'ROUND_START' }), []);
  });
  test('the 休整期 after a fight: LP against the fight\'s opening LP; boss / hidden rounds add their own', () => {
    assert.deepEqual(phaseTriggers({ ...base, prev: 'ROUND_START', phase: 'PREP' }), [], 'no fight before it: silent');
    assert.deepEqual(phaseTriggers({ ...base, prev: 'ROUND_START', phase: 'PREP', foughtLp: 100 }), ['AUTOCHESS_REST_NO_HP_LOSS']);
    assert.deepEqual(phaseTriggers({ ...base, prev: 'ROUND_START', phase: 'PREP', foughtLp: 104 }), ['AUTOCHESS_REST_HP_LOSS']);
    assert.deepEqual(phaseTriggers({ ...base, round: 9, prev: 'ROUND_START', phase: 'PREP', foughtLp: 100 }), ['AUTOCHESS_REST_BOSS', 'AUTOCHESS_REST_NO_HP_LOSS']);
    assert.deepEqual(phaseTriggers({ ...base, round: 12, prev: 'ROUND_START', phase: 'PREP' }), ['AUTOCHESS_REST_HIDDEN_BOSS']);
    assert.deepEqual(phaseTriggers({ ...base, prev: 'PREP', phase: 'COMBAT', foughtLp: 100 }), []);
  });
});

describe('stateTriggers over m.private', () => {
  const chess = { a: { tier: 2 }, b: { tier: 5 }, c: { tier: 1 } };
  const getChess = (/** @type {string} */ id) => /** @type {Record<string, { tier: number }>} */ (chess)[id] ?? null;
  const priv = (/** @type {Record<string, unknown>} */ o = {}) => ({
    shop: { level: 2, frozen: false, refreshes: 0, slots: [{ kind: 'chess', id: 'a', sold: false }, { kind: 'chess', id: 'b', sold: false }, { kind: 'chess', id: 'a', sold: false }], ...(/** @type {object} */ (o.shop) || {}) },
    board: [], hand: o.hand || [], temp: [], bonds: o.bonds || [], stats: { merges: o.merges ?? 0 },
  });
  const run = (/** @type {any[]} */ ...privs) => { // any: test fixtures of m.private
    const seen = new Map();
    let prev = null;
    const out = [];
    for (const p of privs) { const cur = voiceState(p, getChess); out.push(stateTriggers(prev, cur, seen)); prev = cur; }
    return out;
  };

  test('the first state is the baseline: an upgraded shop, an active bond, a merge count say nothing', () => {
    assert.deepEqual(run(priv({ shop: { level: 5 }, bonds: [{ bondId: 'x', active: true, tier: 2 }], merges: 3 })), [[]]);
  });

  test('shop level up, 冻结 on (not off), a merge, a bond\'s new tier (once per tier)', () => {
    const x = (/** @type {number} */ tier, active = true) => [{ bondId: 'x', active, tier }];
    const r = run(priv(), priv({ shop: { level: 3 } }), priv({ shop: { level: 3, frozen: true } }), priv({ shop: { level: 3, frozen: false } }),
      priv({ shop: { level: 3 }, merges: 1 }), priv({ shop: { level: 3 }, merges: 1, bonds: x(1) }), priv({ shop: { level: 3 }, merges: 1, bonds: x(1, false) }),
      priv({ shop: { level: 3 }, merges: 1, bonds: x(1) }), priv({ shop: { level: 3 }, merges: 1, bonds: x(2) }));
    assert.deepEqual(r.slice(1), [['AUTOCHESS_SHOP_UPGRADE'], ['AUTOCHESS_FREEZE'], [], ['AUTOCHESS_MERGE_TRIPLE'], ['AUTOCHESS_ALLIANCE_LEVEL'], [], [], ['AUTOCHESS_ALLIANCE_LEVEL']]);
  });

  test(`a buy: a slot sold under the same refresh count — tier ≥ ${HIGH_TIER} HIGH, else LOW; a refresh is no buy`, () => {
    const sold = (/** @type {number} */ i, refreshes = 0) => { const p = priv({ shop: { refreshes } }); /** @type {any} */ (p.shop.slots[i]).sold = true; return p; }; // any: fixture
    assert.deepEqual(run(priv(), sold(1))[1], ['AUTOCHESS_BUY_OPERATOR_HIGH']);
    assert.deepEqual(run(priv(), sold(1, 1))[1], []);
    // bought `a` with another `a` in the shop: the remaining card is now a copy the player owns — 晋升机会 beside the buy
    const after = sold(0);
    after.hand = [{ kind: 'chess', id: 'a' }];
    assert.deepEqual(run(priv(), after)[1], ['AUTOCHESS_BUY_OPERATOR_LOW', 'AUTOCHESS_SAME_OPERATOR']);
  });

  test('a refresh that shows an operator already owned → SAME_OPERATOR; the same card staying says nothing more', () => {
    const own = { hand: [{ kind: 'chess', id: 'b' }] };
    const before = priv({ ...own, shop: { slots: [{ kind: 'chess', id: 'c', sold: false }] } });
    const shown = priv({ ...own, shop: { refreshes: 1 } });
    assert.deepEqual(run(before, shown, priv({ ...own, shop: { refreshes: 1, level: 2 } })).slice(1), [['AUTOCHESS_SAME_OPERATOR'], []]);
  });
});

describe('the real match path: m.private of a buy, an upgrade and a freeze', () => {
  test('a solo prep: buying, levelling the shop and freezing it fire their triggers from privateView', () => {
    const h = makeMatch({ mode: 'solo', seed: 5, fake: true }).start();
    h.toPrep(2);
    const ps = h.ps('p_0');
    ps.addFunds(200);
    const getChess = (/** @type {string} */ id) => h.m.gd.chess(id);
    const seen = new Map();
    let prev = voiceState(ps.privateView(), getChess);
    const step = (/** @type {() => unknown} */ act) => {
      act();
      const cur = voiceState(ps.privateView(), getChess);
      const out = stateTriggers(prev, cur, seen);
      prev = cur;
      return out;
    };
    const slot = ps.shop.slots.findIndex((s) => s && s.kind === 'chess');
    assert.ok(slot >= 0, 'the prep shop has an operator card');
    const tier = Number(h.m.gd.chess(ps.shop.slots[slot].id)?.tier);
    const bought = step(() => assert.equal(ps.buy(slot).ok, true));
    assert.ok(bought.includes(tier >= HIGH_TIER ? 'AUTOCHESS_BUY_OPERATOR_HIGH' : 'AUTOCHESS_BUY_OPERATOR_LOW'), `buy of a tier ${tier}: ${bought}`);
    assert.deepEqual(step(() => assert.notEqual(ps.levelUp().ok, false)).filter((k) => k === 'AUTOCHESS_SHOP_UPGRADE'), ['AUTOCHESS_SHOP_UPGRADE']);
    assert.deepEqual(step(() => ps.freeze()), ['AUTOCHESS_FREEZE']);
    assert.ok(!step(() => ps.refresh()).some((k) => k.startsWith('AUTOCHESS_BUY')), 'a refresh is no buy');
  });
});

describe('audio.themeVoice: the Voice group, outside the battle voice gate', () => {
  /** A stub graph: gains and sources that record what they connect to. */
  const manager = () => {
    const a = new AudioManager({ win: null, getManifest: () => ({}) });
    const sources = /** @type {Array<{ buffer: unknown, out: unknown[] }>} */ ([]);
    const node = () => { const n = { out: /** @type {unknown[]} */ ([]), gain: { value: 1 }, connect(/** @type {unknown} */ d) { n.out.push(d); return d; }, disconnect() {} }; return n; };
    a.ctx = /** @type {any} */ ({ currentTime: 0, createGain: node, createBufferSource: () => { const s = { ...node(), buffer: null, onended: null, start() { sources.push(s); } }; return s; } }); // any: stub context
    a.voiceGain = /** @type {any} */ (node()); // any: stub node
    a._buffer = (url) => Promise.resolve(/** @type {any} */ ({ url, duration: 2 })); // any: stub buffer
    let gated = 0;
    a.voiceGate = /** @type {any} */ ({ request() { gated += 1; return 'ok'; }, start() { gated += 1; }, release() {} }); // any: stub gate
    return { a, sources, gated: () => gated };
  };

  test('plays the file on the voice channel, silent when muted or the voice volume is 0', async () => {
    const { a, sources, gated } = manager();
    assert.equal(a.themeVoice('/assets/local/themes/ac_n_iron/voice/cn_001.mp3'), true);
    await new Promise((r) => setTimeout(r, 0));
    assert.equal(sources.length, 1);
    assert.ok(sources[0].out[0] === a.voiceGain, 'through the 干员语音 channel');
    assert.equal(gated(), 0, 'not the battle voice gate');
    a.volumes.voice = 0;
    assert.equal(a.themeVoice('/x.mp3'), false);
    a.volumes.voice = 0.8; a.volumes.muted = true;
    assert.equal(a.themeVoice('/x.mp3'), false);
  });
});

const manifest = (() => { try { return JSON.parse(readFileSync(path.join(ROOT, 'data/local-assets.json'), 'utf8')); } catch { return null; } })();
const group = manifest?.groups?.['themes/ac_n_iron'];
const docPath = path.join(ROOT, 'public/assets/local/themes/ac_n_iron/prefabs.json');

describe('the extracted 乌萨斯齐心团 voice table', { skip: !(group && existsSync(docPath)) && 'no themes/ac_n_iron extract (tools/local-extract/autochess_themes.py)' }, () => {
  test('every trigger of the table is one this page fires, and every one it fires has lines with URLs', () => {
    const doc = JSON.parse(readFileSync(docPath, 'utf8'));
    assert.ok(doc.voice, 'prefabs.json has `voice`: re-run tools/local-extract/autochess_themes.py');
    assert.deepEqual(Object.keys(doc.voice).sort(), [...THEME_VOICE_TRIGGERS].sort(),
      'a trigger the page does not fire stays silent (public/js/ui/themeVoice.js THEME_VOICE_TRIGGERS, docs/rules/audio.md 「테마 효과 음성」)');
    const table = themeVoiceTable(doc, group);
    assert.ok(table);
    for (const k of THEME_VOICE_TRIGGERS) assert.ok(table[k]?.urls.every((u) => u.startsWith('/assets/local/themes/ac_n_iron/voice/')), k);
    assert.deepEqual(table.AUTOCHESS_GAME_START.urls.length, 3);
    assert.equal(table.AUTOCHESS_REST_NO_HP_LOSS.cdMs, 200_000);
  });
});
