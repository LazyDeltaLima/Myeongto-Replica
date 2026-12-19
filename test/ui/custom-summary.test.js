// The custom rules summary of a 自定义 match (public/js/ui/customSummary.js; maintainer decision 2026-10-18): one line per
// setting group that differs from the official rules, with its value; the difficulty's own bond ban counts and round
// count are no difference; the co-op-only settings are left out of a solo match. The briefing, the draft's 本局信息 dialog
// (ui/matchInfo.js MatchInfo) and the in-game 本局信息 tab (ui/enemyDrawer.js) show it; the step header tags 休闲 / 自定义.
// The model is checked on a match started through the real match path (test/match/harness.js).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const read = (p) => readFileSync(path.join(ROOT, p), 'utf8');

globalThis.fetch = async (url) => {
  const name = String(url).split('/').pop();
  try {
    const body = readFileSync(path.join(ROOT, 'data', name), 'utf8');
    return { ok: true, status: 200, json: async () => JSON.parse(body) };
  } catch {
    return { ok: false, status: 404, json: async () => ({}) };
  }
};

const { customSummary } = await import('../../public/js/ui/customSummary.js');
const { matchInfoModel } = await import('../../public/js/ui/matchInfo.js');
const { data, getMode } = await import('../../public/js/data.js');
const { customDiffs, CUSTOM_OFFICIAL, rulesetWire } = await import('../../shared/ruleset.js');
const { makeMatch } = await import('../match/harness.js');

await data.loadAll('chess', 'bonds', 'bosses', 'stages', 'config', 'factions');

const keys = (lines) => lines.map((l) => l.key);
const custom = (c) => ({ preset: 'custom', custom: c });

test('the official settings give no line; the difficulty\'s own ban counts and round count are no difference', () => {
  assert.deepEqual(customSummary(CUSTOM_OFFICIAL), []);
  assert.deepEqual(customSummary({ bonds: { banCore: 3, banAddon: 4 }, flow: { rounds: 14 } }, { bans: { core: 3, addon: 4 }, rounds: 14 }), []);
  const l = customSummary({ bonds: { banCore: 1 }, flow: { rounds: 8 } }, { bans: { core: 3, addon: 4 }, rounds: 14 });
  assert.deepEqual(keys(l), ['bonds.banCore', 'flow.rounds']);
  assert.equal(l[0].text, '核心盟约随机禁用 1');
  assert.equal(l[1].text, '回合数 8');
});

test('one line per group, in the dialog\'s tab order, with the values (not the official ones) and the names', () => {
  const c = {
    bonds: { noLayerCap: true, pick: { yanShip: 'ban', sargonShip: 'ban', egirShip: 'allow' } },
    leaders: { res: 200 },
    bosses: { ban: ['boss_1'], hitMode: 'clamp', hitLimit: 500000 },
    stages: { info: true, reroll: true, firstHalf: true, ban: ['s1'] },
    flow: { prep: 'x1.5', lpCapOff: true, lpShared: true, routePreview: true },
    pool: { chess: 150, items: 50 },
  };
  const name = (kind, id) => `${kind}:${id}`;
  const l = customSummary(c, { name });
  assert.deepEqual(keys(l), ['bonds.noLayerCap', 'bonds.pick.ban', 'bonds.pick.allow', 'leaders.stats',
    'bosses.ban.final', 'bosses.hit', 'stages.info', 'stages.reroll', 'stages.firstHalf', 'stages.ban', 'flow.prep', 'flow.lpCapOff', 'flow.lpShared', 'pool.chess', 'pool.items',
    'flow.routePreview']);
  const text = Object.fromEntries(l.map((x) => [x.key, x.text]));
  assert.equal(text['stages.firstHalf'], '收录上半战场：stage:act1autochess_m06');
  assert.equal(text['bonds.pick.ban'], '始终禁用盟约：bond:sargonShip、bond:yanShip');
  assert.equal(text['leaders.stats'], '敌方领袖：法术抗性 200%');
  assert.equal(text['bosses.hit'], '领袖限伤：500,000（按上限计算）');
  assert.equal(text['flow.prep'], '休整期 ×1.5');
  assert.equal(text['pool.chess'], '干员卡池 150%');
  assert.equal(text['pool.items'], '装备库存 50%');
  // the 最终攻势 and 隐秘核心 leaders apart (the 假想敌 ones are in both groups under one name)
  const hidden = (id) => ['boss_8', 'boss_9', 'boss_10'].includes(id);
  assert.deepEqual(customSummary({ bosses: { ban: ['boss_2', 'boss_1', 'boss_10'] } }, { name, hidden }).map((x) => [x.key, x.text]),
    [['bosses.ban.final', '禁用最终攻势领袖 「boss:boss_1」 「boss:boss_2」'], ['bosses.ban.hidden', '禁用隐秘核心领袖 「boss:boss_10」']]);
  // every tab of the dialog that counts a difference has a line
  const tabs = new Set(customDiffs(c).map((d) => d.split('.')[0]));
  assert.deepEqual(new Set(l.map((x) => x.tab)), tabs);
});

test('回合 (maintainer decisions 2026-12-04 / 2026-12-07): the base order, the 机变 and the effects of the rounds set by hand, after the round count', () => {
  const name = (kind, id) => `${kind}:${id}`;
  const c = { enemies: { base: 'ABYSS', rounds: { 11: { sp: 'tactic' }, 5: { fx: 'aceffect_enemy_8' }, 6: { sp: 'random', w: { bounty: 14, supply: 0, shop: 4, tactic: 4 } }, 13: { fx: '' },
    9: { w: { bounty: 1, supply: 1, shop: 0, tactic: 0 } }, 3: { sp: '' } } }, flow: { rounds: 16 }, leaders: { hp: 150 } };
  const l = customSummary(c, { name, rounds: 14, difficulty: 'HARD' });
  assert.deepEqual(l.map((x) => [x.key, x.text]), [
    ['flow.rounds', '回合数 16'], ['enemies.base', '基础顺序：终极'],
    ['enemies.rounds.sp', '机变回合：第 3 回合 无、第 6 回合 随机 (悬赏 64 %、商店 18 %、战术 18 %)、第 9 回合 随机 (悬赏 50 %、补给 50 %)、第 11 回合 战术'],
    ['enemies.rounds.fx', '敌方强化效果：第 5 回合 effect:aceffect_enemy_8、第 13 回合 无效果'], ['leaders.stats', '敌方领袖：生命值 150%'],
  ]);
  assert.ok(!customSummary(c, { name, rounds: 14, difficulty: 'ABYSS' }).some((x) => x.key === 'enemies.base'), "the room's own difficulty as the base is no line (as customDiffs)");
  assert.deepEqual(customSummary({ enemies: { base: 'none' } }).map((x) => x.text), ['基础顺序：清空']);
  assert.deepEqual(new Set(l.map((x) => x.tab)), new Set(customDiffs(c, { rounds: 14, difficulty: 'HARD' }).map((d) => d.split('.')[0])));
});

test('限伤: none, a cancelled hit at another value, a fixed prep; solo leaves the co-op-only lines out', () => {
  assert.equal(customSummary({ bosses: { hitMode: 'none' } })[0].text, '领袖限伤：不限制');
  assert.equal(customSummary({ bosses: { hitLimit: 1000000 } })[0].text, '领袖限伤：1,000,000');
  assert.equal(customSummary({ flow: { prep: 'fixed', prepSec: 45 } })[0].text, '休整期每回合 45 秒');
  const coop = { flow: { prep: 'x2', lpCapOff: true, lpShared: true, routePreview: true } };
  assert.deepEqual(keys(customSummary(coop)), ['flow.prep', 'flow.lpCapOff', 'flow.lpShared', 'flow.routePreview']);
  assert.deepEqual(keys(customSummary(coop, { solo: true })), ['flow.routePreview']);
});

test('敌人类型: the count and the fixed / banned types as lines (the 「特训敌人·」 of the names dropped); the official 3 is no line', () => {
  const name = (kind, id) => (kind === 'type' ? `特训敌人·${id}` : id);
  assert.deepEqual(customSummary({ types: { count: 3 } }, { name }), []);
  const l = customSummary({ types: { count: 0, pick: { FLY: 'force', DOT: 'ban', TIMES: 'ban' } } }, { name });
  assert.deepEqual(l.map((x) => [x.key, x.text]), [
    ['types.count', '特训敌人类型 0 种'], ['types.pick.force', '固定特训敌人：FLY'], ['types.pick.ban', '禁用特训敌人：DOT、TIMES'],
  ]);
  assert.deepEqual(customDiffs({ types: { count: 0, pick: { FLY: 'force' } } }), ['types.count', 'types.pick.FLY']);
});

test('other seasons (maintainer decision 2026-11-15): borrowed types and stages', () => {
  const name = (kind, id) => (kind === 'type' ? `特训敌人·${id}` : `<${id}>`);
  const l = customSummary({ types: { pick: { CRITIC: 'allow', REBORN: 'force' } }, stages: { extra: ['act3autochess_m10'] } }, { name });
  assert.deepEqual(l.map((x) => [x.key, x.text]), [
    ['types.pick.force', '固定特训敌人：REBORN'],
    ['types.pick.allow', '加入抽取的其他赛季特训敌人：CRITIC'], ['stages.extra', '加入其他赛季战场：<act3autochess_m10>'],
  ]);
});

test('a custom match on the real match path: matchInfoModel names the bonds, leaders and stages; other presets have no lines', () => {
  const stages = getMode('mode_multi_hard').stages;
  const c = { bonds: { pick: { yanShip: 'ban' } }, types: { pick: { FLY: 'force' } }, bosses: { ban: ['boss_1', 'boss_10'] }, stages: { ban: [stages[0]] }, flow: { rounds: 10, lpShared: true } };
  const h = makeMatch({ mode: 'coop', difficulty: 'HARD', humans: 1, seed: 3, fake: true, ruleset: custom(c) }).start();
  // the public view as the client gets it (JSON over the wire)
  const pub = JSON.parse(JSON.stringify(h.m.publicView()));
  assert.equal(pub.ruleset.preset, 'custom');
  const mode = getMode(pub.modeId);
  const model = matchInfoModel(pub, { bonds: data.list('bonds'), chess: (id) => data.lookup('chess', id), mode });
  const text = Object.fromEntries(model.custom.map((x) => [x.key, x.text]));
  assert.deepEqual(Object.keys(text), ['bonds.pick.ban', 'flow.rounds', 'types.pick.force', 'bosses.ban.final', 'bosses.ban.hidden', 'stages.ban', 'flow.lpShared']);
  assert.equal(text['bonds.pick.ban'], `始终禁用盟约：${data.lookup('bonds', 'yanShip').name}`);
  assert.equal(text['types.pick.force'], `固定特训敌人：${data.get('factions').types.FLY.name.replace('特训敌人·', '')}`);
  assert.ok(h.m.factions.includes('FLY'), 'the fixed type is drawn');
  assert.equal(text['bosses.ban.final'], `禁用最终攻势领袖 「${data.lookup('bosses', 'boss_1').name}」`);
  assert.equal(text['bosses.ban.hidden'], `禁用隐秘核心领袖 「${data.lookup('bosses', 'boss_10').name}」`);
  assert.equal(text['stages.ban'], `禁用战场：${data.lookup('stages', stages[0]).name}`);
  assert.equal(text['flow.rounds'], '回合数 10');
  // the same settings in a solo match: no co-op-only line
  const solo = makeMatch({ mode: 'solo', difficulty: 'HARD', seed: 3, fake: true, ruleset: custom(c) }).start();
  const spub = JSON.parse(JSON.stringify(solo.m.publicView()));
  assert.ok(!matchInfoModel(spub, { bonds: data.list('bonds'), mode: getMode(spub.modeId) }).custom.some((x) => x.key === 'flow.lpShared'));
  // 经典 / 休闲: no custom block
  for (const preset of ['classic', 'casual']) {
    const o = makeMatch({ mode: 'coop', difficulty: 'HARD', humans: 1, seed: 3, fake: true, ruleset: rulesetWire(preset) }).start();
    assert.equal(matchInfoModel(JSON.parse(JSON.stringify(o.m.publicView())), { bonds: data.list('bonds') }).custom, null, preset);
  }
});

test('enemy effects carry their values; the multipliers against the room\'s official order at the 最终攻势, and the 隐秘核心 when it differs', () => {
  const config = JSON.parse(read('data/seasons/act3autochess/config.json'));
  const effects = JSON.parse(read('data/seasons/act3autochess/effects.json'));
  const mode = config.modes.mode_multi_hard;
  const ctx = { mode, modes: config.modes, effects, rounds: mode.lastRound, difficulty: 'HARD', name: (_k, id) => effects[id].name };
  const of = (rounds) => customSummary({ enemies: { rounds } }, ctx);
  const text = (l) => l.map((x) => [x.key, x.text]);
  const xix = '攻坚装备XIX (攻击力 +10%、生命值 +20%)';
  // two rounds: 5 replaces the official 补给线II, 8 has none officially; the change carries to the end
  const mid = of({ 5: { fx: 'aceffect_enemy_9' }, 8: { fx: 'aceffect_enemy_13' } });
  assert.deepEqual(text(mid), [
    ['enemies.rounds.fx', `敌方强化效果：第 5 回合 ${xix}、第 8 回合 攻坚装备XXIX (攻击力 +13%、生命值 +20%)`],
    ['enemies.cum.final', '对比官方绝境的最终攻势：攻击力 ×1.24、生命值 ×1.11'],
  ]);
  assert.deepEqual(mid[0].group?.items, [`第 5 回合：敌方效果 ${xix}`, '第 8 回合：敌方效果 攻坚装备XXIX (攻击力 +13%、生命值 +20%)']);
  // a round with both its 机变 and its enemy effect set: one item, the 机变 first; the 机变 line shares the group
  const both = of({ 5: { sp: 'shop', fx: 'aceffect_enemy_9' }, 7: { sp: '' }, 8: { fx: '' } });
  assert.deepEqual(both[0].group?.items, [`第 5 回合：机变 商店 / 敌方效果 ${xix}`, '第 7 回合：机变 无', '第 8 回合：敌方效果 无']);
  assert.ok(both[0].key === 'enemies.rounds.sp' && both[1].key === 'enemies.rounds.fx' && both[0].group === both[1].group, 'the two round lines share one group');
  // a higher-looking effect in the place of the official one may leave the HP lower
  assert.equal(of({ 5: { fx: 'aceffect_enemy_9' } })[1].text, '对比官方绝境的最终攻势：攻击力 ×1.10、生命值 ×0.92');
  // the 隐秘核心 alone: named, not numbered, and only its multiplier line
  assert.deepEqual(text(of({ [mode.lastRound + 1]: { fx: 'aceffect_enemy_9' } })), [
    ['enemies.rounds.fx', `敌方强化效果：隐秘核心 ${xix}`],
    ['enemies.cum.hidden', '对比官方绝境的隐秘核心：攻击力 ×1.10、生命值 ×1.11'],
  ]);
  // nothing set: no line at all; another base order alone: the multipliers
  assert.deepEqual(of({}), []);
  assert.deepEqual(customSummary({ enemies: { base: 'ABYSS' } }, ctx).map((x) => x.key).slice(0, 2), ['enemies.base', 'enemies.cum.final']);
});

test('the screens show it: MatchInfo (briefing, draft dialog), the in-game 本局信息 tab, the step header tag, the briefing\'s battlefield count', () => {
  const info = read('public/js/ui/matchInfo.js');
  assert.match(info, /model\.custom \? html`<\$\{CustomRulesInfo\} lines=\$\{model\.custom\}/);
  // the in-game tab draws MatchInfo itself (docs/rules/ui.md 「본판 정보의 맹약·결장 오퍼레이터를 공식 정보 화면 모양으로」), custom lines included
  assert.match(read('public/js/ui/enemyDrawer.js'), /<\$\{MatchInfo\} model=\$\{model\} onChess=\$\{onChess\} \/>/);
  // the briefing's battlefield count is the pool the custom settings add (上半 stages) and the stage bans leave (as the
  // server draws it)
  assert.match(read('public/js/ui/matchIntel.js'), /keepUnbanned\(customStagePool\(mode\.stages, custom, ownStage\), \(id\) => id, custom\?\.stages\?\.ban\)\.length/);
  assert.match(read('public/js/ui/matchChrome.js'), /rules\.preset !== 'classic' \? html`<span class="stephead__tags"><span class=\$\{`rtag rtag--\$\{rules\.preset\}`\} data-testid="match-ruleset">/);
});

test('干员 (ops.pick): one line for the banned and one for the allowed operators, named; a long list counts the rest', () => {
  const name = (/** @type {string} */ k, /** @type {string} */ id) => (k === 'op' ? `N:${id}` : id);
  const l = customSummary({ ops: { pick: { a: 'ban', b: 'allow', c: 'ban' } } }, { name });
  assert.deepEqual(l.map((x) => [x.key, x.tab]), [['ops.pick.ban', 'ops'], ['ops.pick.allow', 'ops']]);
  assert.match(l[0].text, /N:a.*N:c/);
  assert.match(l[1].text, /N:b/);
  const many = Object.fromEntries(Array.from({ length: 14 }, (_, i) => [`o${String(i).padStart(2, '0')}`, 'ban']));
  const [line] = customSummary({ ops: { pick: many } }, { name });
  assert.ok(line.text.includes('N:o09') && !line.text.includes('N:o10') && line.text.includes('14'), line.text);
});
