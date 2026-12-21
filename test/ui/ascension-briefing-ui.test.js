// 升天 in the match screens (feat, maintainer decisions 2026-12-21; docs/rules/ui.md 「규칙 모드 — 승천」): the briefing's
// 升天 box lists the ladder rules in force at the match's step (ui/matchInfo.js, read from ui/ruleset.js
// ascensionStackRows — the one ladder), and the difficulty tags of the briefing head (ui/matchChrome.js StepChain), the
// HUD (ui/battleArt.js ModePanel, components.js DifficultyTag) and the settlement hero name the match 「升天 An」.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const read = (p) => readFileSync(path.join(ROOT, p), 'utf8');
const RULE = 'docs/rules/ui.md 「규칙 모드 — 승천」';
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
const { matchInfoModel, MatchInfo, AscensionRulesInfo } = await import('../../public/js/ui/matchInfo.js');
const { StepChain } = await import('../../public/js/ui/matchChrome.js');
const { DifficultyTag } = await import('../../public/js/ui/components.js');
const { DEFAULT_SEASON } = await import('../../shared/seasons.js');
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

test('the briefing\'s 升天 box: the rules in force at the step, the co-op or solo leader HP, none without a step', () => {
  const model = (pub) => matchInfoModel(pub, { bonds: data.list('bonds'), chess: (id) => data.lookup('chess', id) });
  const coop = model(PUB).ascension;
  assert.ok(coop, `a 升天 match has the box (${RULE})`);
  assert.equal(coop.step, 4);
  assert.deepEqual(coop.rows.map((r) => r.step), [1, 3, 4], `A2's leader HP gives way to A4's (maintainer decision 2026-12-21, ${RULE})`);
  assert.equal(coop.rows.at(-1).text, '领袖生命值 ×1.4');
  assert.equal(model({ ...PUB, modeId: 'mode_single_abyss' }).ascension.rows.at(-1).text, '领袖生命值 ×1.2', 'a solo match: the solo leader HP');
  assert.equal(model({ ...PUB, ascension: undefined, ruleset: null }).ascension, null);
  assert.equal(model({ ...PUB, ascension: 11 }).ascension, null, 'no step past the ladder');

  const box = AscensionRulesInfo({ info: coop });
  assert.ok(classes(box).includes('crs') && classes(box).includes('crs--asc'), 'the custom rules box\'s part in the 升天 colour');
  assert.equal(textOf(find(box, 'crs__h')).replace('ASCENSION RULES', ''), '升天升天规则 A4');
  const items = [...walk(box)].filter((n) => classes(n).includes('crs__i'));
  assert.deepEqual(items.map(textOf), ['A1敌方攻击力 +10%、生命值 +8%（领袖除外）', 'A3敌方攻击力 +5%', 'A4领袖生命值 ×1.4']);
  const drawn = [...walk(MatchInfo({ model: model(PUB) }))].filter((n) => n.type === AscensionRulesInfo);
  assert.equal(drawn.length, 1, 'MatchInfo draws the box where a 自定义 match has its custom rules');
  const en = JSON.parse(read('public/i18n/en.json')), ko = JSON.parse(read('public/i18n/ko.json'));
  for (const k of ['升天规则 A{n}', '升天 A{n}', '升天']) assert.ok(en[k] && ko[k], `${k}: en and ko`);
});

test('the difficulty tags name a 升天 match 「升天 An」 in the 升天 colour', () => {
  const tag = DifficultyTag({ difficulty: 'ABYSS', modeId: 'mode_multi_abyss', ascension: 4 });
  assert.equal(textOf(find(tag, 'dtag__name')), '升天 A4');
  assert.match(tag.props.style, /--d-color:var\(--ascension\)/);
  assert.equal(textOf(find(DifficultyTag({ difficulty: 'ABYSS', ascension: 0 }), 'dtag__name')), '终极模拟', 'no step: the difficulty');

  const chain = StepChain({ step: 1, of: 3, title: '确认本局信息', pub: PUB, season: DEFAULT_SEASON });
  const plate = find(chain, 'sh-mode');
  assert.equal(textOf(plate), '升天 A4', `the briefing head's plate (${RULE})`);
  if (classes(plate).includes('is-tag')) assert.equal(textOf(find(plate, 'dtag__name')), '升天 A4');
  else assert.match(plate.props.style, /--mc:var\(--ascension\)/);
  assert.equal(find(chain, 'stephead__tags'), undefined, 'the plate names 升天: no 规则 tag beside it');
  assert.ok(find(StepChain({ step: 1, of: 3, title: 'x', pub: { ...PUB, ascension: undefined, ruleset: { preset: 'custom' } }, season: DEFAULT_SEASON }), 'stephead__tags'),
    'a 自定义 match keeps its tag');

  // ModePanel and the hero hold hooks or a whole screen: their wiring is read from the source
  assert.match(read('public/js/ui/hud.js'), /<\$\{ModePanel\} modeId=\$\{pub\?\.modeId\} art=\$\{modeArt\} difficulty=\$\{pub\?\.difficulty\} ascension=\$\{pub\?\.ascension\} \/>/);
  assert.match(read('public/js/ui/hud.js'), /<\$\{DifficultyTag\} difficulty=\$\{pub\.difficulty\} modeId=\$\{pub\.modeId\} ascension=\$\{pub\.ascension\}/);
  assert.match(read('public/js/ui/battleArt.js'), /const name = asc \? ascensionName\(ascension\) :/);
  assert.match(read('public/js/screens/result.js'), /<\$\{DifficultyTag\} difficulty=\$\{r\.difficulty\} modeId=\$\{r\.modeId\} season=\$\{res\?\.season\} ascension=\$\{res\?\.ascension \?\? pub\?\.ascension\}/);
});
