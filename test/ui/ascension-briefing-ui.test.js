// 临界 in the match screens (feat, maintainer decisions 2026-12-21; docs/rules/ui.md 「규칙 모드 — 임계」): the briefing's
// 临界 box lists the ladder rules in force at the match's step (ui/matchInfo.js, read from ui/ruleset.js
// ascensionStackRows — the one ladder), and the difficulty tags of the briefing head (ui/matchChrome.js StepChain), the
// HUD (ui/battleArt.js ModePanel, components.js DifficultyTag) and the settlement hero name the match 「临界 An」.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const read = (p) => readFileSync(path.join(ROOT, p), 'utf8');
const RULE = 'docs/rules/ui.md 「규칙 모드 — 임계」';
// the page's /data/<file> and /data/s/<season>/<file> from the repository's data/
globalThis.fetch = async (url) => {
  const m = /\/data\/(?:s\/([a-z0-9]+)\/)?([\w.-]+)$/.exec(String(url));
  try {
    const body = readFileSync(path.join(ROOT, 'data', ...(m?.[1] ? ['seasons', m[1]] : []), m?.[2] ?? ''), 'utf8');
    return { ok: true, status: 200, json: async () => JSON.parse(body) };
  } catch {
    return { ok: false, status: 404, json: async () => ({}) };
  }
};

const { data } = await import('../../public/js/data.js');
const { BondHover, BondTip, matchInfoModel, MatchInfo, AscensionRulesInfo } = await import('../../public/js/ui/matchInfo.js');
const { StepChain } = await import('../../public/js/ui/matchChrome.js');
const { DifficultyTag, difficultyColor } = await import('../../public/js/ui/components.js');
const { loadingArt } = await import('../../public/js/ui/battleArt.js');
const { DEFAULT_SEASON } = await import('../../shared/seasons.js');
const { DIFFICULTY_COLORS } = await import('../../shared/constants.js');
await data.setSeason(DEFAULT_SEASON);
await data.loadAll('config', 'assets', 'bonds', 'chess');

function* walk(v) {
  if (Array.isArray(v)) { for (const x of v) yield* walk(x); return; }
  if (!v || typeof v !== 'object') return;
  yield v;
  yield* walk(v.props?.children);
}
const classes = (v) => (typeof v?.props?.class === 'string' ? v.props.class.split(/\s+/) : []);
const find = (v, c) => [...walk(v)].find((n) => classes(n).includes(c));
const textOf = (v) => (v == null || typeof v === 'boolean' ? '' : typeof v !== 'object' ? String(v) : Array.isArray(v) ? v.map(textOf).join('') : textOf(v.props?.children));

const PUB = { modeId: 'mode_multi_abyss', difficulty: 'ABYSS', ruleset: { preset: 'ascension' }, ascension: 4 };

test('the briefing\'s 临界 box: the rules in force at the step, the co-op or solo leader HP, none without a step', () => {
  const model = (pub) => matchInfoModel(pub, { bonds: data.list('bonds'), chess: (id) => data.lookup('chess', id) });
  const coop = model(PUB).ascension;
  assert.ok(coop, `a 临界 match has the box (${RULE})`);
  assert.equal(coop.step, 4);
  const solo = model({ ...PUB, modeId: 'mode_single_abyss' }).ascension;
  assert.deepEqual(solo.rows.map((r) => r.step), [1, 3, 4], `A2's leader HP gives way to A4's (maintainer decision 2026-12-21, ${RULE})`);
  assert.deepEqual(coop.rows.map((r) => r.step), [3, 4], `co-op's A1 strengthens no enemy (maintainer decision 2026-12-30, ${RULE})`);
  assert.equal(coop.rows.at(-1).text, '领袖生命值 ×1.4');
  assert.equal(solo.rows.at(-1).text, '领袖生命值 ×1.2', 'a solo match: the solo leader HP');
  assert.equal(model({ ...PUB, ascension: undefined, ruleset: null }).ascension, null);
  assert.equal(model({ ...PUB, ascension: 11 }).ascension, null, 'no step past the ladder');

  const box = AscensionRulesInfo({ info: coop });
  assert.ok(classes(box).includes('crs') && classes(box).includes('crs--asc'), 'the custom rules box\'s part in the 临界 colour');
  assert.equal(textOf(find(box, 'crs__h')).replace('CRITICAL RULES', ''), '临界临界4阶规则');
  const all = [...walk(box)].filter((n) => classes(n).includes('crs__i'));
  assert.deepEqual(all.slice(0, 2).map(textOf), ['共通第4、7、10回合的休整期前各选择一张敌人强化卡和一件藏品', '共通领袖限伤放宽：单次造成 300,000 以上的伤害按 300,000 计算'],
    `the two rules every step has, first (maintainer decision 2026-12-24, ${RULE})`);
  const items = all.slice(2);
  assert.deepEqual(items.map(textOf), ['3阶敌方攻击力 +5%', '4阶领袖生命值 ×1.4'], 'the picks of co-op\'s A1 are among the common rows');
  const drawn = [...walk(MatchInfo({ model: model(PUB) }))].filter((n) => n.type === AscensionRulesInfo);
  assert.equal(drawn.length, 1, 'MatchInfo draws the box where a 自定义 match has its custom rules');
  const en = JSON.parse(read('public/i18n/en.json')), ko = JSON.parse(read('public/i18n/ko.json'));
  for (const k of ['共通', '第{rounds}回合的休整期前各选择一张敌人强化卡和一件藏品', '{label}：单次造成 {n} 以上的伤害按 {n} 计算', '临界{n}阶规则', '临界 {n}阶', '临界']) assert.ok(en[k] && ko[k], `${k}: en and ko`);
});

test('the 助力 disc\'s tooltip adds the 临界 second stage in a 临界 match only, not another bond\'s', () => {
  const tips = (pub) => {
    const model = matchInfoModel(pub, { bonds: data.list('bonds'), chess: (id) => data.lookup('chess', id) });
    const rows = [...walk(MatchInfo({ model }))].filter((n) => typeof n.type === 'function' && n.props?.bonds);
    const out = {};
    for (const row of rows) {
      for (const tip of [...walk(row.type(row.props))].filter((n) => n.type === BondHover)) {
        out[tip.props.bond.bondId] = [...walk(BondTip(tip.props))].find((n) => n.props?.class === 'bdt__desc').props.text;
      }
    }
    return out;
  };
  const asc = tips(PUB);
  const plain = tips({ ...PUB, ascension: undefined });
  assert.match(asc.deputShip, /层数达到30层后.*\(10\+0\.3×层数\)/, `maintainer decision 2026-12-24, ${RULE}`);
  assert.ok(asc.deputShip.startsWith(`${plain.deputShip}\n`), 'after the bond\'s own effect');
  assert.ok(Object.keys(asc).length > 20 && Object.entries(asc).every(([id, v]) => id === 'deputShip' || v === plain[id]), 'the other discs keep their tooltip');
});

test('the difficulty tags name a 临界 match 「临界 An」 in the 临界 colour', () => {
  const tag = DifficultyTag({ difficulty: 'ABYSS', modeId: 'mode_multi_abyss', ascension: 4 });
  assert.equal(textOf(find(tag, 'dtag__name')), '临界 4阶');
  assert.match(tag.props.style, /--d-color:var\(--ascension\)/);
  assert.equal(textOf(find(DifficultyTag({ difficulty: 'ABYSS', ascension: 0 }), 'dtag__name')), '终极模拟', 'no step: the difficulty');
  const tint = (n) => [...walk(n)].find((x) => x.props?.class === 'dtag__icon').props.tint;
  assert.equal(tint(tag), true, `the glyph too (maintainer decision 2026-12-27, ${RULE})`);
  assert.equal(tint(DifficultyTag({ difficulty: 'ABYSS' })), false, '终极模拟 keeps its red picture');

  const chain = StepChain({ step: 1, of: 3, title: '确认本局信息', pub: PUB, season: DEFAULT_SEASON });
  const plate = find(chain, 'sh-mode');
  assert.equal(textOf(plate), '临界 4阶', `the briefing head's plate (${RULE})`);
  if (classes(plate).includes('is-tag')) assert.equal(textOf(find(plate, 'dtag__name')), '临界 4阶');
  else { assert.match(plate.props.style, /--mc:var\(--ascension\)/); assert.ok(classes(plate).includes('is-tint'), 'the plate picture in the 临界 colour'); }
  assert.equal(find(chain, 'stephead__tags'), undefined, 'the plate names 临界: no 规则 tag beside it');
  assert.ok(find(StepChain({ step: 1, of: 3, title: 'x', pub: { ...PUB, ascension: undefined, ruleset: { preset: 'custom' } }, season: DEFAULT_SEASON }), 'stephead__tags'),
    'a 自定义 match keeps its tag');

  // Firefox has no mask-box-image: the plate's picture is moved off the screen and its shadow drawn in the colour
  assert.match(read('public/css/screens/briefing.css'), /@supports not \(-webkit-mask-box-image-source: none\) \{\s*\.sh-mode\.is-tint::before \{[^}]*drop-shadow\([^;]*var\(--mc\)\)/, RULE);

  // the screens that colour a whole room by its difficulty: the waiting room (the solo brief's title), a public room's row,
  // 选择模拟协议 (its picture and backdrop keep the difficulty's)
  assert.equal(difficultyColor('ABYSS', 3), 'var(--ascension)', RULE);
  assert.equal(difficultyColor('ABYSS', null), DIFFICULTY_COLORS.ABYSS, '终极模拟 keeps its red');
  assert.match(read('public/js/screens/room.js'), /--d-color:\$\{difficultyColor\(room\.difficulty, room\.ascension\)\}/, RULE);
  assert.match(read('public/js/ui/publicRooms.js'), /--dc:\$\{difficultyColor\(row\.difficulty, row\.ascension\)\}/, RULE);
  assert.match(read('public/js/screens/lobby.js'), /class="proto__body" style=\$\{`--d-color:\$\{asc \? 'var\(--ascension\)' : artColor\}`\}/, RULE);

  // the battle loading screen names the step in the mode's place, its code stays (maintainer decision 2026-12-27)
  assert.deepEqual((({ code, name }) => ({ code, name }))(loadingArt(data.get('config').modes.mode_multi_abyss, 4)), { code: data.get('config').modes.mode_multi_abyss.code, name: '临界 4阶' }, RULE);
  assert.equal(loadingArt(data.get('config').modes.mode_multi_abyss, null).name, data.get('config').modes.mode_multi_abyss.name);
  assert.match(read('public/js/screens/game.js'), /const loadArt = loadingArt\(getMode\(pub\?\.modeId\), pub\?\.ascension\);/, RULE);

  // ModePanel and the hero hold hooks or a whole screen: their wiring is read from the source
  assert.match(read('public/js/ui/hud.js'), /<\$\{ModePanel\} modeId=\$\{pub\?\.modeId\} art=\$\{modeArt\} difficulty=\$\{pub\?\.difficulty\} ascension=\$\{pub\?\.ascension\} \/>/);
  assert.match(read('public/js/ui/hud.js'), /<\$\{DifficultyTag\} difficulty=\$\{pub\.difficulty\} modeId=\$\{pub\.modeId\} ascension=\$\{pub\.ascension\}/);
  assert.match(read('public/js/ui/battleArt.js'), /const name = asc \? ascensionName\(ascension\) :/);
  assert.match(read('public/js/screens/result.js'), /<\$\{DifficultyTag\} difficulty=\$\{r\.difficulty\} modeId=\$\{r\.modeId\} season=\$\{res\?\.season\} ascension=\$\{res\?\.ascension \?\? pub\?\.ascension\}/);
});
