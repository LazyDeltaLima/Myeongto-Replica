// 커스텀 규칙 on the client (maintainer decisions 2026-10-18): the preset store (public/js/ui/customRulesStore.js — the
// stored envelope cleaned, presets added / saved / renamed / deleted, the lobby's settings), the share code (only the
// settings that differ from the official ones, compressed; a pasted code is sanitized), the switch's 自定义 option with
// its ⚙ and the 同盟匹配 lock (ui/ruleset.js), and how the lobby and the room use them (screens/lobby.js, room.js).
import { test, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
// the inline JSDoc types of a callback's parameters (types/README.md 「Strict」) are not part of the wiring pinned here
const INLINE_TYPES = /\/\*\* @type \{.*?\} \*\/ /g;

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const read = (f) => readFileSync(path.join(ROOT, f), 'utf8');

// a localStorage for the store (loaded at import)
const mem = new Map();
globalThis.localStorage = {
  getItem: (k) => (mem.has(k) ? mem.get(k) : null),
  setItem: (k, v) => { mem.set(k, String(v)); },
  removeItem: (k) => { mem.delete(k); },
};
mem.set('sp.pref.customRules', JSON.stringify({
  v: 1,
  presets: [{ id: 'p1', name: '  Hard   leaders ', rules: { leaders: { hp: 150 } } }, { id: 'p1', name: 'dup' }, { name: 'no id' }, 'junk'],
  active: 'p1',
  draft: { leaders: { hp: 99999 } },
}));

const S = await import('../../public/js/ui/customRulesStore.js');
const { CUSTOM_OFFICIAL, sanitizeCustom } = await import('../../shared/ruleset.js');
const stored = () => JSON.parse(mem.get('sp.pref.customRules'));

beforeEach(() => {
  S.customRulesStore.set(S.parseStoredCustom({ presets: [{ id: 'p1', name: 'Hard leaders', rules: { leaders: { hp: 150 } } }], active: 'p1', draft: null }));
});

test('the stored envelope is cleaned: duplicate / id-less presets dropped, names trimmed, every rules object sanitized', () => {
  const st = S.parseStoredCustom(JSON.parse(JSON.stringify({
    presets: [{ id: 'p1', name: '  Hard   leaders ', rules: { leaders: { hp: 150 } } }, { id: 'p1', name: 'dup' }, { name: 'no id' }, 'junk'],
    active: 'p1', draft: { leaders: { hp: 99999 } },
  })));
  assert.equal(st.presets.length, 1);
  assert.equal(st.presets[0].name, 'Hard leaders');
  assert.equal(st.presets[0].rules.leaders.hp, 150);
  assert.equal(st.active, 'p1');
  assert.equal(st.draft.leaders.hp, 1000);
  const empty = S.parseStoredCustom(null);
  assert.deepEqual(empty.presets, []);
  assert.equal(empty.active, null);
  assert.deepEqual(empty.draft, CUSTOM_OFFICIAL);
  assert.equal(S.parseStoredCustom({ presets: [], active: 'gone' }).active, null);
});

test('presets: add (shown in the picker), save, rename, delete; the lobby settings (draft) are their own', () => {
  const id = S.addPreset('Mine', { leaders: { atk: 200 } });
  assert.ok(id && id !== 'p1');
  assert.equal(S.customRulesStore.get().active, id);
  assert.equal(S.presetOf(id).rules.leaders.atk, 200);
  assert.equal(S.savePreset(id, { leaders: { atk: 300 } }), true);
  assert.equal(S.presetOf(id).rules.leaders.atk, 300);
  assert.equal(S.savePreset('nope', {}), false);
  assert.equal(S.renamePreset(id, '   '), false, 'an empty name is refused');
  assert.equal(S.renamePreset(id, 'x'.repeat(40)), true);
  assert.equal(S.presetOf(id).name.length, S.CUSTOM_NAME_MAX);
  assert.equal(S.nextPresetName('Preset'), 'Preset 1');
  S.setDraft({ flow: { rounds: 18 } });
  assert.equal(S.customDraft().flow.rounds, 18);
  assert.equal(stored().draft.flow.rounds, 18, 'persisted');
  assert.deepEqual(S.selectPreset('p1'), S.presetOf('p1').rules);
  assert.equal(S.customRulesStore.get().active, 'p1');
  S.deletePreset('p1');
  assert.equal(S.presetOf('p1'), null);
  assert.equal(S.customRulesStore.get().active, null, 'the shown preset was deleted');
  assert.equal(S.customDraft().flow.rounds, 18, 'the lobby settings stay');
  assert.equal(stored().v, 3);
});

test('the preset list is bounded', () => {
  S.customRulesStore.set(S.parseStoredCustom(null));
  for (let i = 0; i < S.CUSTOM_PRESET_MAX; i++) assert.ok(S.addPreset(`n${i}`, {}));
  assert.equal(S.addPreset('one more', {}), null);
});

test('per season: each season keeps its own settings and presets; the default season reads the key stored before', () => {
  // docs/rules/ui.md 「규칙 모드」: one envelope for both seasons turned a stage borrowed in one into an own stage of the other
  assert.equal(S.customRulesSeasonOf(), 'act2autochess');
  S.setDraft({ stages: { extra: ['act3autochess_m09'] } });
  assert.deepEqual(stored().draft.stages.extra, ['act3autochess_m09'], 'the default season under customRules itself');
  S.setCustomRulesSeason('act3autochess');
  assert.equal(S.customRulesSeasonOf(), 'act3autochess');
  assert.deepEqual(S.customDraft(), CUSTOM_OFFICIAL, 'the other season starts at the official settings');
  assert.deepEqual(S.customRulesStore.get().presets, [], 'and with no presets');
  S.setDraft({ stages: { extra: ['act2autochess_m03'] } });
  S.addPreset('Ursus', { bonds: { banCore: 5 } });
  const other = JSON.parse(mem.get('sp.pref.customRules@act3autochess'));
  assert.deepEqual(other.draft.stages.extra, ['act2autochess_m03']);
  assert.equal(other.presets[0].name, 'Ursus');
  assert.deepEqual(stored().draft.stages.extra, ['act3autochess_m09'], 'the default season untouched');
  S.setCustomRulesSeason('act2autochess');
  assert.deepEqual(S.customDraft().stages.extra, ['act3autochess_m09'], 'back: the default season again');
  assert.ok(!S.customRulesStore.get().presets.some((p) => p.name === 'Ursus'));
  S.setCustomRulesSeason('act2autochess');
  assert.equal(S.customRulesSeasonOf(), 'act2autochess', 'the same season: nothing happens');
});

test('share code: only the settings that differ from the official ones, compressed; decoding fills the rest and sanitizes', async () => {
  const rules = sanitizeCustom({ leaders: { hp: 150 }, bonds: { pick: { yanShip: 'ban' } }, stages: { ban: ['act2autochess_m02'] },
    enemies: { rounds: { 6: { sp: 'random', w: { bounty: 1, shop: 2 } } } } });
  assert.deepEqual(S.customDelta(rules), { bonds: { pick: { yanShip: 'ban' } }, enemies: { rounds: { 6: { sp: 'random', w: { bounty: 1, supply: 0, shop: 2, tactic: 0 } } } },
    leaders: { hp: 150 }, stages: { ban: ['act2autochess_m02'] } });
  assert.deepEqual(S.customDelta(CUSTOM_OFFICIAL), {});
  const code = await S.encodeCustomCode(rules);
  assert.match(code, /^SPC3j?\.[A-Za-z0-9_-]+$/);
  assert.ok(code.length < 240, `short: ${code.length}`);
  const back = await S.decodeCustomCode(` ${code.slice(0, 20)}\n${code.slice(20)} `);
  assert.equal(back.ok, true);
  assert.deepEqual(back.rules, rules);
  assert.equal(back.newer, false);
  // the code names the season it was made in (docs/rules/ui.md 「규칙 모드」: the dialog fits a code of another season
  // to its own with shared/seasonBorrow.js fitCustomToSeason, test/match/custom-borrow.test.js); none or an unknown one = null
  assert.equal(back.season, 'act2autochess');
  assert.equal((await S.decodeCustomCode(await S.encodeCustomCode(rules, 'act3autochess'))).season, 'act3autochess');
  const plain = (o) => `SPC1j.${Buffer.from(JSON.stringify(o)).toString('base64url')}`;
  assert.equal((await S.decodeCustomCode(plain({ enemies: { hp: 120 } }))).season, null);
  assert.equal((await S.decodeCustomCode(plain({ s: 'nowhere' }))).season, null);
  const dlg = read('public/js/ui/customRules.js');
  assert.match(dlg, /encodeCustomCode\(work, data\.season\(\)\)/, 'the dialog\'s code names the season on screen');
  assert.match(dlg, /await fitToSeason\(r\.rules, r\.season\)/, 'a pasted code is fitted to the season on screen');
  for (const bad of ['', 'junk', 'SPC1.@@@', 'SPC1.AAAA', null, 42]) assert.equal((await S.decodeCustomCode(bad)).ok, false, String(bad));
  // a hand-made code: out-of-range values come back clamped; a newer version is read with a warning
  const raw = Buffer.from(JSON.stringify({ leaders: { hp: 99999 } })).toString('base64url');
  const hand = await S.decodeCustomCode(`SPC9j.${raw}`);
  assert.equal(hand.ok, true);
  assert.equal(hand.rules.leaders.hp, 1000);
  assert.equal(hand.newer, true);
});

test('the switch: 自定义 with its ⚙ after it; 同盟匹配 locks it with the reason on top of the tooltip; the lobby remembers the queue preset', async () => {
  const src = read('public/js/ui/ruleset.js');
  assert.match(src, /data-testid="custom-rules-gear"/);
  assert.match(src, /customLock \? `\$\{customLock\}\\n\$\{tips\}` : tips/);
  const R = await import('../../public/js/ui/ruleset.js');
  mem.delete('sp.pref.lobby.ruleset');
  mem.delete('sp.pref.lobby.queueRuleset');
  assert.equal(R.lobbyRuleset(), 'classic');
  R.saveLobbyRuleset('casual');
  R.saveLobbyRuleset('custom');
  assert.equal(R.lobbyRuleset(), 'custom');
  assert.equal(R.lobbyQueueRuleset(), 'casual', '开始匹配 takes the last queue preset');
  R.saveLobbyRuleset('zany');
  assert.equal(R.lobbyRuleset(), 'custom');
});

test('the lobby and the room: room.create / room.setRuleset carry the settings; a custom room matchmakes for 快速匹配; the bar line-up', () => {
  const lobby = read('public/js/screens/lobby.js');
  // (规程: the remembered 8 seats stand aside — `big`; its 自定义 is open (maintainer request 2026-11-15); a solo room's
  // grade in gradeFields)
  assert.match(lobby, /roomRuleset === 'custom'\s*\? \{ mode: roomMode, \.\.\.gradeFields, ruleset: roomRuleset, custom: customDraft\(\), \.\.\.sizeFields\(roomMode, big \? LARGE_SEATS : MAX_SEATS\), \.\.\.seasonFields\(season\) \}/);
  assert.doesNotMatch(lobby, /limited && ruleset === 'custom'/, '规程 keeps a remembered 自定义');
  assert.match(lobby, /joinQueue\(queueDifficulty, shownQueue, big \? LARGE_SEATS : MAX_SEATS, queueSeason, anySeason\)/);
  assert.match(lobby, /<\$\{CustomRulesDialog\} \/>/);
  const room = read('public/js/screens/room.js');
  // the host edits a custom room's settings (sent at once); 确认 of 选择模拟协议 sends the lobby's for a new 自定义
  assert.match(room, /net\.request\('room\.setRuleset', \{ preset: 'custom', custom \}\)/);
  assert.match(room, /net\.request\('room\.setRuleset', ruleset === 'custom' \? \{ preset: ruleset, custom: customDraft\(\) \} : \{ preset: ruleset \}\)/);
  assert.match(room, /readonly: true/);
  // 匹配补位 is gone (a public room does its work: room.queueRoom answers BAD_MSG)
  assert.doesNotMatch(room, /net\.request\('room\.queueRoom'|fillOption|room-fill/);
  // the mode bar (the event's group_mode): one button — 赛季 · 规则 · 难度 · 人数 — opening 选择模拟协议, no ⚙ menu; 人数 is a
  // row of that dialog; 「AI 队友最后选择」 ends the status line
  const bar = room.slice(room.indexOf('function ModeBar('), room.indexOf('/**', room.indexOf('function ModeBar(')));
  assert.match(bar, /<button type="button" class=\$\{`rs-mode/);
  assert.equal((bar.match(/<button /g) || []).length, 1, 'the bar is one button');
  assert.match(bar, /data-testid="room-difficulty"/);
  assert.match(bar, /<\$\{ModeSegs\} [^>]*ids=\$\{true\}/, 'the 规则 / 人数 parts keep room-ruleset / room-size (ui/modeCapsule.js)');
  assert.doesNotMatch(room, /room-gear|RoomOptions|rs-pill/);
  assert.match(room.replace(INLINE_TYPES, ''), /onSize=\$\{sizeOpt \? \(n\) => setProto\(\{ \.\.\.proto, size: n \}\) : null\}/);
  const hint = room.slice(room.indexOf('<div class="rs-hint">'), room.indexOf('</div>', room.indexOf('<div class="rs-hint">')));
  assert.match(hint, /<\$\{AiLastToggle\}/);
  assert.match(read('public/index.html'), /css\/screens\/custom-rules\.css/);
});

test('the dialog has its seven tabs and no 「后续更新生效」 tag (a match reads every setting); every text has its English', async () => {
  const { CUSTOM_TABS } = await import('../../public/js/ui/customRules.js');
  assert.deepEqual([...CUSTOM_TABS], ['bonds', 'ops', 'enemies', 'types', 'bosses', 'stages', 'flow']);
  assert.doesNotMatch(read('public/js/ui/customRules.js'), /后续更新生效|PENDING/);
  const en = JSON.parse(read('public/i18n/en.json'));
  const src = read('public/js/ui/customRules.js');
  for (const m of src.matchAll(/\bt\('((?:[^'\\]|\\.)*)'/g)) {
    assert.equal(typeof en[m[1]], 'string', `en.json: ${m[1]}`);
    assert.ok(!/[一-鿿]/.test(en[m[1]]), `English for ${m[1]}`);
  }
});

test('the 「策略」 section (flow.bandDup) is not drawn for a solo simulation and has no 「仅同盟」 tag (maintainer request 2026-11-25)', () => {
  const src = read('public/js/ui/customRules.js');
  assert.match(src, /\$\{solo \? null : html`<\$\{Sec\} title=\$\{t\('策略'\)\}>/);
  assert.doesNotMatch(src, /title=\$\{t\('策略'\)\} sub=/);
});

test('the stat curve chart leaves out the custom line while it is the official one (maintainer request 2026-10-18)', async () => {
  const { CurveChart } = await import('../../public/js/ui/customRules.js');
  const mode = JSON.parse(read('data/config.json')).modes.mode_multi_hard;
  const lines = (c) => {
    const svg = CurveChart({ work: sanitizeCustom(c), mode });
    return JSON.stringify(svg, (k, v) => (typeof v === 'function' ? undefined : v)).match(/crx-chart__(off|cus)/g);
  };
  assert.deepEqual(lines({}), ['crx-chart__off'], 'official curve, hp 100 %, official rounds: the official line only');
  assert.deepEqual(lines({ flow: { rounds: 14 } }), ['crx-chart__off'], 'the official round count given explicitly');
  for (const c of [{ enemies: { base: 'none' } }, { flow: { rounds: 16 } }, { flow: { rounds: 8 } }]) {
    assert.deepEqual(lines(c), ['crx-chart__off', 'crx-chart__cus'], JSON.stringify(c));
  }
  const atk = (c) => JSON.stringify(CurveChart({ work: sanitizeCustom(c), mode, stat: 'atk' }), (k, v) => (typeof v === 'function' ? undefined : v)).match(/crx-chart__(off|cus)/g);
  assert.deepEqual(atk({ enemies: { base: 'none' } }), ['crx-chart__off', 'crx-chart__cus'], 'the ATK curve');
});

test('every round plan of the dialog is the match\'s: customRoundPlan(customPlanMode(…)) — the base order keeps its 机变 rounds when rounds are dropped', () => {
  // server/match/gamedata.js builds its plan from customPlanMode (the base order's spRounds): a plan of the dialog built
  // from the room's mode alone drops other rounds than the match does once the base differs from the room's difficulty
  // the cumulative rows and the summary's multipliers come from shared/ruleset.js customMatchRows, checked here too
  const calls = (p) => [...read(p).matchAll(/(?<!function )customRoundPlan\(([^,]+?),/g)].map((m) => [p, m[1].trim()]);
  const dialog = calls('public/js/ui/customRules.js');
  assert.ok(dialog.length >= 2, `the 回合 tab and 进程's prep table build plans (${dialog.length})`);
  assert.match(read('public/js/ui/customRules.js'), /cus: customMatchRows\(/, 'the cumulative rows');
  assert.match(read('shared/ruleset.js'), /customEnemyRows\(mode, modes, effects, enemies, customRoundPlan\(customPlanMode\(/, 'customMatchRows');
  for (const [p, a] of [...dialog, ...calls('public/js/ui/customSummary.js')]) assert.match(a, /^customPlanMode\(/, `customRoundPlan(${a}, …) in ${p}: pass customPlanMode(mode, modes, enemies.base)`);
});

test('the 回合 tab (maintainer decision 2026-12-07): its diffs, the round count moved from 进程, the leaders\' percents in 敌方领袖', async () => {
  const { CUSTOM_ROUNDS_HELPERS: H } = await import('../../public/js/ui/customRules.js');
  const { customDiffs } = await import('../../shared/ruleset.js');
  const diffs = customDiffs({ enemies: { base: 'none', rounds: { 6: { sp: 'shop' }, 11: { w: { bounty: 8, supply: 4, shop: 4, tactic: 4 } } } },
    flow: { rounds: 16, prep: 'x2' }, leaders: { hp: 150 } }, { rounds: 14, difficulty: 'ABYSS' });
  assert.deepEqual(Object.fromEntries(diffs.map((d) => [d, H.tabOf(d)])), {
    'enemies.base': 'enemies', 'enemies.rounds.6.sp': 'enemies', 'enemies.rounds.11.w': 'enemies', 'leaders.hp': 'bosses',
    'flow.rounds': 'enemies', 'flow.prep': 'flow',
  });
  const src = read('public/js/ui/customRules.js');
  assert.doesNotMatch(src.slice(src.indexOf('function FlowPane')), /testid="custom-rounds"/, 'the round count is no row of 进程');
});

test('the 回合 tab: the 随机 weights as whole percents summing to 100, the effects as the match folds them', async () => {
  const { CUSTOM_ROUNDS_HELPERS: H } = await import('../../public/js/ui/customRules.js');
  assert.deepEqual(H.weightPct({ bounty: 14, supply: 0, shop: 4, tactic: 4 }), { bounty: 64, supply: 0, shop: 18, tactic: 18 });
  assert.deepEqual(H.weightPct({ bounty: 1, supply: 1, shop: 1, tactic: 0 }), { bounty: 34, supply: 33, shop: 33, tactic: 0 });
  const fx = H.fxInfos(JSON.parse(read('data/seasons/act3autochess/effects.json')));
  const fams = fx.reduce((a, f) => ({ ...a, [f.fam]: (a[f.fam] ?? 0) + 1 }), {});
  assert.deepEqual(fams, { march: 1, sup: 5, tac: 37 }, '规程: 43 ENEMY effects — 攻坚装备 37 · 补给线 5 · 急行军 1');
  const by = Object.fromEntries(fx.map((f) => [f.id, f]));
  assert.equal(by.aceffect_enemy_8.roman, 'XVII');
  assert.deepEqual([by.aceffect_enemy_8.atk, by.aceffect_enemy_8.hp, by.aceffect_enemy_8.aspdAdd], [1.1, 1.2, 10]);
  assert.equal(by.aceffect_enemy_7.count, false, '攻坚装备XIV: its HP reaches the hit-count enemies');
  assert.equal(by.aceffect_enemy_2_2.count, false, 'the tag is for 攻坚装备 only (every 补给线 skips them)');
  assert.ok(fx.some((f) => f.count), 'some 攻坚装备 carry the 补给线 exclusions');
});
