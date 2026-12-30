// 临界 on the lobby and waiting room screens (feat, maintainer decisions 2026-12-21; docs/rules/ui.md 「규칙 모드 —
// 임계」): the step list's lines and the rules in force read the one ladder (shared/ruleset.js ascensionStack) and the
// effects' records (config.json `ascension.effects`), a 临界 room has no AI teammates, the 临界 queue offers 以公开联合等待
// at once and no 8-player vote, the screens send the step and the host's unlocks.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const read = (p) => readFileSync(path.join(ROOT, p), 'utf8');
const load = (p) => import(pathToFileURL(path.join(ROOT, p)).href);
const CONFIG = JSON.parse(read('data/config.json'));

test('ascensionStack: the rules in force — an earlier leader HP row left out, every effect kept; ascensionRules folds it', async () => {
  const { ascensionStack, ascensionRules, ASCENSION_LADDER } = await load('shared/ruleset.js');
  assert.equal(ascensionStack(0, true), null);
  assert.deepEqual(ascensionStack(4, true).map((r) => r.step), [1, 3, 4]);
  assert.deepEqual(ascensionStack(9, true).map((r) => r.step), [1, 3, 5, 7, 8, 9], 'A8 takes A6\'s place, A9 adds to A3');
  assert.deepEqual([1, 9].map((n) => ascensionStack(n, false).map((r) => r.step)), [[], [3, 5, 7, 8, 9]], 'co-op\'s A1 has no rule of its own');
  for (const solo of [true, false]) for (let n = 1; n <= ASCENSION_LADDER.length; n++) {
    const r = ascensionRules(n, solo);
    assert.deepEqual(r.effects.map((e) => e.id), ascensionStack(n, solo).filter((x) => 'effect' in x.rule).map((x) => x.rule.effect));
  }
});

test('the step lines: what a step adds, the rules in force a line each, from the effect records', async () => {
  const { ascensionStepLine, ascensionStackLines } = await load('public/js/ui/ruleset.js');
  assert.equal(ascensionStepLine(1, false, CONFIG), '敌方攻击力 +10%、生命值 +8%（领袖除外）');
  assert.equal(ascensionStepLine(1, true, CONFIG), '选择敌人强化卡和藏品', 'co-op\'s A1 adds the picks alone (maintainer decision 2026-12-30)');
  for (const coop of [true, false]) assert.deepEqual([ascensionStepLine(0, coop, CONFIG), ascensionStackLines(0, coop, CONFIG)], ['', []], 'no step');
  assert.equal(ascensionStepLine(4, false, CONFIG), '领袖生命值 ×1.2');
  assert.equal(ascensionStepLine(4, true, CONFIG), '领袖生命值 ×1.4');
  assert.equal(ascensionStepLine(5, true, CONFIG), '所有敌人攻击速度 +10');
  assert.equal(ascensionStepLine(7, true, CONFIG), '敌方生命值 +4%、攻击速度 +5');
  assert.equal(ascensionStepLine(9, true, CONFIG), '敌方攻击力 +5%');
  assert.deepEqual(ascensionStackLines(4, false, CONFIG), ['1阶：敌方攻击力 +10%、生命值 +8%（领袖除外）', '3阶：敌方攻击力 +5%', '4阶：领袖生命值 ×1.2']);
  assert.deepEqual(ascensionStackLines(4, true, CONFIG), ['1阶：选择敌人强化卡和藏品', '3阶：敌方攻击力 +5%', '4阶：领袖生命值 ×1.4']);
  assert.deepEqual(ascensionStackLines(1, true, CONFIG), ['1阶：选择敌人强化卡和藏品']);
  assert.deepEqual(ascensionStackLines(9, true, CONFIG).filter((l) => l.endsWith('敌方攻击力 +5%')), ['3阶：敌方攻击力 +5%', '9阶：敌方攻击力 +5%'], 'both of them stand in the rules in force');
  const en = JSON.parse(read('public/i18n/en.json')), ko = JSON.parse(read('public/i18n/ko.json'));
  for (const k of ['敌方{list}', '（领袖除外）', '领袖生命值 ×{mul}', '所有敌人攻击速度 +{n}', '{n}阶：{rule}', '选择敌人强化卡和藏品', '临界模拟', '我的最高记录 {v}',
    '由创建者选择（创建者已解锁至{n}阶）', '临界匹配不会自动组队。以公开联合等待，匹配临界的博士会加入']) {
    assert.ok(en[k] && ko[k], `${k}: en and ko`);
  }
});

test('a 临界 room has no 添加 AI 队友 (server/lobby.js room.addBot refuses)', async () => {
  const { roomFacts } = await load('public/js/screens/room.js');
  const room = { code: 'AAAA', mode: 'coop', size: 4, hostId: 'h', seats: [{ seat: 0, playerId: 'h', name: 'H', isBot: false, ready: false, connected: true }, null, null, null] };
  assert.equal(roomFacts(room, 'h').canAddBot, true);
  assert.equal(roomFacts({ ...room, ruleset: { preset: 'ascension' }, ascension: 3 }, 'h').canAddBot, false);
  // the empty seat says no 「AI 队友已达上限」 there either (maxBots is null: the line would read 「（）」)
  assert.match(read('public/js/screens/room.js'), /const capped = [^;]*room\.ascension == null;/);
});

test('the 临界 queue: 以公开联合等待 at once, no 8-player vote; a quick queue is none', async () => {
  const { ascensionQueue, canProposeStart } = await load('public/js/ui/matchQueue.js');
  assert.equal(ascensionQueue({ ruleset: 'ascension' }), true);
  assert.equal(ascensionQueue({ ruleset: 'ascension', quick: true }), false);
  assert.equal(ascensionQueue({ ruleset: 'classic' }), false);
  assert.equal(canProposeStart({ size: 8, count: 6, ruleset: 'classic' }), true);
  assert.equal(canProposeStart({ size: 8, count: 6, ruleset: 'ascension' }), false);
  const src = read('public/js/ui/matchQueue.js');
  assert.equal((src.match(/const late = !!onPublic && \(asc \|\| Date\.now\(\) - queue\.since >= PUBLIC_OFFER_MS\);/g) || []).length, 2, 'the dialog and QueueWait');
});

test('the screens send the step and the host\'s unlocks; the 规则 switch takes the season\'s presets', async () => {
  const lobby = read('public/js/screens/lobby.js');
  assert.match(lobby, /const ascFields = ascRoom \? \{ difficulty: 'ABYSS', ascension: step, ascensionOpen: asc\.unlocked \} : \{\};/);
  assert.match(lobby, /\.\.\.gradeFields, \.\.\.ascFields, ruleset: roomRuleset/);
  assert.match(lobby, /const roomRuleset = seasonPreset\(ruleset, season, features\);/, 'a remembered 休闲 is 经典 where 临界 took its place');
  assert.match(lobby, /joinQueue\(queueDifficulty, shownQueue,/, 'the 临界 queue is 终极模拟');
  assert.match(lobby, /presets=\$\{presets\}/);
  const room = read('public/js/screens/room.js');
  assert.match(room, /net\.request\('room\.setDifficulty', \{ difficulty: 'ABYSS', ascension: step, ascensionOpen: own\.unlocked \}\)/, '确认 always sends the step');
  assert.match(room, /net\.request\('room\.setDifficulty', \{ difficulty: 'ABYSS', ascension: room\.ascension, ascensionOpen: ascensionOf\(room\.season\)\.unlocked \}\)/, 'a new host\'s page');
  const { seasonPresets } = await load('shared/ruleset.js');
  assert.deepEqual(seasonPresets('act2autochess', ['ascension']), ['classic', 'ascension', 'custom']);
});
