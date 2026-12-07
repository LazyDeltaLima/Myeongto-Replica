// test/match/custom-sp.test.js — the custom 规则 mode's 机变 rounds (maintainer decision 2026-12-07; shared/ruleset.js
// customSpDefault / customSpRound / customPlanMode, read by server/match/gamedata.js spRounds / customSp and
// server/match/choices.js generateDraft): the base order sets the 机变 rounds with the round effects, a round set by hand
// to none / 随机 / one family, the 随机 weights (set by hand, the round's own, the nearest official mix, else even), the
// cards of a family built as the nearest round where it comes officially, fewer rounds keeping the 机变 rounds, solo
// drafts of 3 cards — and an untouched custom match drafting exactly as the official one.
import { test } from 'node:test';
import assert from 'node:assert/strict';

import { GameData } from '../../server/match/gamedata.js';
import { generateDraft } from '../../server/match/choices.js';
import { createRng } from '../../server/sim/rng.js';
import { getData } from '../../server/data.js';
import { PHASE } from '../../shared/constants.js';
import {
  sanitizeCustom, customSpDefault, customSpRound, customRoundPlan, customPlanMode, withCustomRound, CUSTOM_SP_EVEN,
} from '../../shared/ruleset.js';
import { DATA, makeMatch } from './harness.js';

const ACT3 = getData({ log: { warn() {}, error() {}, info() {} }, season: 'act3autochess' });
const gdOf = (modeId, custom, data = DATA) => new GameData(data, modeId, custom ? sanitizeCustom(custom) : null);
const w = (bounty, supply, shop, tactic) => ({ bounty, supply, shop, tactic });
/** customSpDefault of a room's official round plan. */
const dflt = (data, modeId, base, r) => {
  const modes = data.config.modes;
  return customSpDefault(data.choices.schedule, modes, modeId, base, customRoundPlan(customPlanMode(modes[modeId], modes, base), null), r);
};

test('an untouched custom match drafts every official 机变 exactly as the official one (both seasons, every mode)', () => {
  let seen = 0;
  for (const data of [DATA, ACT3]) {
    for (const modeId of Object.keys(data.config.modes)) {
      const off = gdOf(modeId, null, data), cus = gdOf(modeId, {}, data);
      assert.deepEqual(cus.spRounds(), off.spRounds(), modeId);
      for (const r of off.spRounds()) {
        for (const seed of [1, 2, 3, 4]) {
          const a = generateDraft(off, createRng(seed * 97 + r), r), b = generateDraft(cus, createRng(seed * 97 + r), r);
          assert.equal(JSON.stringify(b), JSON.stringify(a), `${modeId} R${r} seed ${seed}`);
          seen++;
        }
      }
    }
  }
  assert.ok(seen > 200, `drafts compared: ${seen}`);
});

test('defaults: the base mode\'s kind per round; 随机 weights from the round, the nearest official mix, else even', () => {
  const S = DATA.choices.schedule;
  // 盟约 co-op 极限: 3·9 悬赏决策, 11 随机 14 · 0 · 4 · 4; round 6 has none, its 随机 default is round 11's
  assert.deepEqual(dflt(DATA, 'mode_multi_hard', null, 3), { sp: 'bounty', w: w(14, 0, 4, 4), from: 11 });
  assert.deepEqual(dflt(DATA, 'mode_multi_hard', null, 11), { sp: 'random', w: w(14, 0, 4, 4), from: 11 });
  assert.deepEqual(dflt(DATA, 'mode_multi_hard', null, 6), { sp: '', w: w(14, 0, 4, 4), from: 11 });
  // the final assault and past it: no 机变
  assert.equal(dflt(DATA, 'mode_multi_hard', null, 14), null);
  assert.equal(dflt(DATA, 'mode_multi_hard', null, 15), null);
  // 标准 co-op: every 机变 mixes 45 · 35 · 20; round 5 takes the nearer one (3 and 9 alike: the earlier)
  assert.deepEqual(dflt(DATA, 'mode_multi_funny', null, 5), { sp: '', w: w(0, 45, 20, 35), from: 3 });
  // 盟约 solo 险境 never mixes (6 道具补给, 9 战术决策): the four families alike
  assert.deepEqual(dflt(DATA, 'mode_single_normal', null, 6), { sp: 'supply', w: { ...CUSTOM_SP_EVEN }, from: null });
  assert.deepEqual(dflt(DATA, 'mode_single_normal', null, 4), { sp: '', w: { ...CUSTOM_SP_EVEN }, from: null });
  // 规程 solo grade 5 (NORMAL) the same; grade 1 (FUNNY) mixes
  assert.deepEqual(dflt(ACT3, 'mode_single_5', null, 9), { sp: 'tactic', w: { ...CUSTOM_SP_EVEN }, from: null });
  assert.deepEqual(dflt(ACT3, 'mode_single_1', null, 7), { sp: '', w: w(0, 45, 20, 35), from: 6 });
  // the base order names the kinds: 险境 co-op under 极限 has 3 · 9 · 11, under 'none' none (the weights: the room's)
  assert.deepEqual(dflt(DATA, 'mode_multi_normal', 'ABYSS', 11), { sp: 'random', w: w(14, 0, 4, 4), from: 11 });
  assert.equal(dflt(DATA, 'mode_multi_normal', 'ABYSS', 6).sp, '');
  assert.deepEqual(dflt(DATA, 'mode_multi_normal', 'none', 6), { sp: '', w: w(50, 25, 10, 15), from: 6 });
  // the default drops out of a round set by hand (withCustomRound): the dialog's way to edit
  const d6 = dflt(DATA, 'mode_multi_hard', null, 6);
  assert.deepEqual(withCustomRound({}, 6, { sp: 'random', w: { ...d6.w } }, d6), { 6: { sp: 'random' } });
  assert.deepEqual(withCustomRound({}, 6, { sp: '' }, d6), {});
  const d11 = dflt(DATA, 'mode_multi_hard', null, 11);
  assert.deepEqual(withCustomRound({}, 11, { sp: 'random', w: w(14, 0, 4, 4) }, d11), {});
  assert.deepEqual(withCustomRound({}, 11, { w: w(8, 4, 4, 4) }, d11), { 11: { w: w(8, 4, 4, 4) } });
  void S;
});

test('rounds set by hand: none, one family, 随机 with the weights set or the default ones; cards built as the nearest official round', () => {
  const gd = gdOf('mode_multi_hard', { enemies: { rounds: { 3: { sp: 'supply' }, 6: { sp: 'shop' }, 7: { sp: 'random' }, 11: { sp: '' }, 14: { sp: 'tactic' } } } });
  // the final assault (14) never drafts; 11 set to none
  assert.deepEqual(gd.spRounds(), [3, 6, 7, 9]);
  // 道具补给 never comes in 极限: built as the nearest 道具补给 of another co-op difficulty (标准 R3: tiers I–IV)
  assert.deepEqual(gd.customSp.get(3).cards, { supply: { mode: 'mode_multi_funny', round: 3 } });
  // 机密商店 at R6: R11's official 机密商店 (six slots, the first two tier VI)
  assert.deepEqual(gd.customSp.get(6).cards, { shop: { mode: 'mode_multi_hard', round: 11 } });
  // 随机 at a round with no official mix: R11's weights, each family's cards from its nearest round
  assert.deepEqual(gd.customSp.get(7), {
    kind: 'random', families: [['bounty', 14], ['shop', 4], ['tactic', 4]],
    cards: { bounty: { mode: 'mode_multi_hard', round: 9 }, shop: { mode: 'mode_multi_hard', round: 11 }, tactic: { mode: 'mode_multi_hard', round: 11 } },
  });
  for (let seed = 1; seed <= 12; seed++) {
    const s3 = generateDraft(gd, createRng(seed), 3);
    assert.equal(s3.family, 'supply');
    assert.equal(s3.cards.length, 6);
    assert.ok(s3.cards.every((c) => c.kind === 'item' && c.tier <= 4), `seed ${seed}: 标准 R3 tiers I–IV`);
    const s6 = generateDraft(gd, createRng(seed), 6);
    assert.equal(s6.family, 'shop');
    assert.equal(s6.cards.length, 6);
    assert.ok(s6.cards.filter((c) => c.tier === 6).length >= 2, `seed ${seed}: the official 机密商店's two tier VI slots`);
    const b9 = generateDraft(gd, createRng(seed), 9);
    assert.equal(b9.family, 'bounty', 'an untouched official round stays');
  }
  // weights set by hand (the round keeps its official kind 随机): only the families above 0 come, each of them
  const mix = gdOf('mode_multi_hard', { enemies: { rounds: { 11: { w: w(0, 3, 1, 0) } } } });
  assert.deepEqual(mix.spRounds(), [3, 9, 11]);
  const fams = new Set();
  for (let seed = 1; seed <= 40; seed++) fams.add(generateDraft(mix, createRng(seed), 11).family);
  assert.deepEqual([...fams].sort(), ['shop', 'supply']);
  // weights beside a fixed family do nothing
  assert.deepEqual(gdOf('mode_multi_hard', { enemies: { rounds: { 9: { w: w(0, 3, 1, 0) } } } }).customSp.get(9).families, [['bounty', 1]]);
});

test('the base order: its 机变 rounds; \'none\' has none; fewer rounds keep the base\'s and the hand-made 机变 rounds', () => {
  assert.deepEqual(gdOf('mode_multi_normal', { enemies: { base: 'none' } }).spRounds(), []);
  assert.deepEqual(gdOf('mode_multi_normal', { enemies: { base: 'ABYSS' } }).spRounds(), [3, 9, 11]);
  // 'none' with a round set by hand: the room's own schedule gives its cards
  const none = gdOf('mode_multi_normal', { enemies: { base: 'none', rounds: { 5: { sp: 'bounty' } } } });
  assert.deepEqual(none.spRounds(), [5]);
  assert.deepEqual(none.customSp.get(5).cards, { bounty: { mode: 'mode_multi_normal', round: 6 } });
  // 8 rounds under 极限 in a 险境 room: the plan keeps the base's 3 · 9 · 11 (not the room's 6)
  const short = gdOf('mode_multi_normal', { enemies: { base: 'ABYSS' }, flow: { rounds: 8 } });
  const srcs = Array.from({ length: 8 }, (_, i) => short.srcRound(i + 1));
  assert.deepEqual(short.spRounds().map((r) => short.srcRound(r)), [3, 9, 11]);
  assert.ok(!srcs.includes(6), `dropped R6: ${srcs}`);
  // a hand-made 机变 round is a place of the plan: it stays at its place whatever the count
  for (const n of [14, 10, 7]) {
    const g = gdOf('mode_multi_hard', { flow: { rounds: n }, enemies: { rounds: { 5: { sp: 'tactic' } } } });
    assert.equal(g.customSp.get(5)?.kind, 'tactic', `${n} rounds: R5`);
    const official = Array.from({ length: n }, (_, i) => i + 1).filter((r) => [3, 9, 11].includes(g.srcRound(r)));
    assert.equal(official.length, 3, `${n} rounds: the plan keeps R3 · R9 · R11`);
    assert.deepEqual(g.spRounds(), [...new Set([...official, 5])].sort((a, b) => a - b), `${n} rounds`);
  }
  // an added round (more rounds) has no 机变 of its own, but may be given one
  const long = gdOf('mode_multi_hard', { flow: { rounds: 17 }, enemies: { rounds: { 16: { sp: 'shop' } } } });
  assert.deepEqual(long.spRounds(), [3, 9, 11, 16]);
});

test('shared customSpRound reads the same 机变 as the match (the dialog\'s source)', () => {
  const modes = DATA.config.modes;
  const enemies = sanitizeCustom({ enemies: { rounds: { 6: { sp: 'random', w: w(1, 1, 0, 0) } } } }).enemies;
  const plan = customRoundPlan(customPlanMode(modes.mode_multi_hard, modes, null), null);
  assert.deepEqual(customSpRound(DATA.choices.schedule, modes, 'mode_multi_hard', enemies, plan, 6).families, [['bounty', 1], ['supply', 1]]);
  assert.equal(customSpRound(DATA.choices.schedule, modes, 'mode_multi_hard', enemies, plan, 5), null);
});

test('real match path: co-op drafts at the custom 机变 rounds (6 cards), solo too (3 cards)', () => {
  for (const [mode, custom, want, cards] of [
    ['coop', { flow: { rounds: 10 }, enemies: { rounds: { 6: { sp: 'shop' }, 4: { sp: 'tactic' } } } }, null, 6],
    ['solo', { enemies: { rounds: { 5: { sp: 'tactic' }, 3: { sp: '' } } } }, [5, 9, 11], 3],
  ]) {
    const h = makeMatch({ mode, difficulty: 'HARD', humans: 1, bots: mode === 'coop' ? 2 : 0, seed: 4, fake: true, ruleset: { preset: 'custom', custom } });
    const m = h.m;
    const expect = want ?? [...m.gd.spRounds()];
    if (mode === 'coop') {
      assert.ok(expect.includes(6) && expect.includes(4), `${expect}`);
      assert.deepEqual(expect.filter((r) => r !== 4 && r !== 6).map((r) => m.gd.srcRound(r)), [3, 9, 11]);
    }
    h.start();
    /** @type {Map<number, { family: string, n: number }>} */
    const drafts = new Map();
    h.drive(() => {
      if (m.phase === PHASE.SP_DRAFT && m.sp && !drafts.has(m.round)) drafts.set(m.round, { family: m.sp.family, n: m.sp.cards.length });
      return h.ended != null;
    }, { maxSteps: 4e6 });
    assert.ok(h.ended, `${mode}: the match ended`);
    assert.equal(m.errorCount, 0);
    assert.deepEqual([...drafts.keys()], expect, `${mode}: the 机变 rounds`);
    for (const d of drafts.values()) assert.equal(d.n, cards, `${mode}: cards`);
    if (mode === 'coop') {
      assert.equal(drafts.get(6).family, 'shop');
      assert.equal(drafts.get(4).family, 'tactic');
    } else assert.equal(drafts.get(5).family, 'tactic');
    m.dispose();
  }
});
