// 规程's own UI sounds (docs/rules/audio.md 「시즌별 UI 소리」): the season table (tools/assets/audio.mjs SEASON_UI_SFX →
// data/assets.json audio.sfx.seasonUi), audio.sfx reading it first, and the places that sound its keys.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { AudioManager } from '../../public/js/audio.js';
import { SEASON_UI_SFX, UI_SFX } from '../../tools/assets/audio.mjs';
import { seatedCue } from '../../public/js/ui/matchQueue.js';
import { bandSkillCues } from '../../public/js/ui/bandSkill.js';
import { PHASE } from '../../shared/constants.js';

const WHY = 'docs/rules/audio.md 「시즌별 UI 소리」';
const man = JSON.parse(readFileSync(new URL('../../data/assets.json', import.meta.url), 'utf8'));
const ACT3 = 'act3autochess';

/** An AudioManager on the committed manifest whose _play only records. */
function manager(season = /** @type {string | null} */ (null)) {
  const a = new AudioManager({ win: null, getManifest: () => man, random: () => 0 });
  a.ctx = /** @type {any} */ ({}); // any: a stand-in context, _play is replaced
  a.season = season;
  /** @type {{ url: string, channel: string | null }[]} */
  const played = [];
  a._play = (/** @type {string} */ url, /** @type {{ channel?: string | null }} */ o) => { played.push({ url, channel: o.channel ?? null }); };
  return { a, played };
}

test('规程\'s own UI sounds are in the committed manifest with their banks\' play values (YOURTURN: one at a time)', () => {
  const own = man.audio?.sfx?.seasonUi?.[ACT3];
  assert.ok(own, `data/assets.json lacks audio.sfx.seasonUi.${ACT3} (node tools/fetch-assets.mjs) — ${WHY}`);
  const keys = Object.keys(SEASON_UI_SFX[ACT3]);
  assert.deepEqual(Object.keys(own).sort(), [...keys].sort(), `every SEASON_UI_SFX key has its file — ${WHY}`);
  for (const k of keys) {
    assert.match(SEASON_UI_SFX[ACT3][/** @type {keyof typeof SEASON_UI_SFX.act3autochess} */ (k)].bank, /^ui\.ON_AUTOCHESS_/, `${k}: a 规程 bank`);
    assert.ok(Array.isArray(man.audio.sfx.bank?.[own[k]]), `${k}: the play values of ${own[k]} — ${WHY}`);
  }
  const cap = man.audio.sfx.bank[own.yourTurn];
  assert.equal(cap[2], 1, 'ON_AUTOCHESS_YOURTURN holds one sound');
  assert.equal(cap[3], 1, '… and a new one cuts it (popOldest)');
  // the season-only keys are not default UI sounds: the other seasons stay silent there
  for (const k of ['admission', 'standbyCheck', 'strategyDetail', 'activation', 'cursorDrag', 'skillSwap']) {
    assert.equal(/** @type {Record<string, unknown>} */ (UI_SFX)[k], undefined, `${k} is 规程's only`);
  }
});

test('audio.sfx plays the season\'s own sound first, on its bank\'s channel; the default elsewhere; a season-only key nowhere else', () => {
  const own = man.audio.sfx.seasonUi[ACT3];
  let { a, played } = manager(ACT3);
  assert.equal(a.sfx('yourTurn'), true);
  assert.deepEqual(played, [{ url: own.yourTurn, channel: 'ui:yourTurn' }], `规程: ON_AUTOCHESS_YOURTURN held to its cap — ${WHY}`);
  played.length = 0;
  assert.equal(a.sfx('confirm'), true);
  assert.deepEqual(played, [{ url: man.audio.sfx.ui.confirm, channel: null }], 'a key the season lacks: the default sound');

  ({ a, played } = manager('act2autochess'));
  assert.equal(a.sfx('yourTurn'), true);
  assert.deepEqual(played, [{ url: man.audio.sfx.ui.yourTurn, channel: null }], 'the last season: its own bank, as before');
  played.length = 0;
  for (const k of ['admission', 'standbyCheck', 'strategyDetail', 'activation', 'cursorDrag', 'skillSwap']) assert.equal(a.sfx(k), false, `${k}: no sound outside 规程`);
  assert.equal(played.length, 0);
  // a caller's season (the matched group's) wins over the one on screen
  assert.equal(a.sfx('admission', { season: ACT3 }), true);
  assert.deepEqual(played, [{ url: own.admission, channel: 'ui:admission' }]);
});

test('a formed group seated sounds its season\'s ADMISSION once; a queue without a group, nothing', () => {
  assert.deepEqual(seatedCue({ season: ACT3, found: { season: ACT3 } }), { key: 'admission', season: ACT3 }, WHY);
  assert.deepEqual(seatedCue({ season: ACT3, found: {} }), { key: 'admission', season: ACT3 }, 'the queue\'s season when the group names none');
  assert.equal(seatedCue({ season: ACT3, found: null }), null, 'a room joined from the queue without a group (the list\'s 参加)');
  assert.equal(seatedCue(null), null);
});

test('the active 指令: a replaced 指令 sounds SKILLSWAP, a cost lowered in the prep ACTIVATION; a first state, a new phase or a use nothing', () => {
  const s = (/** @type {Partial<import('../../public/js/ui/bandSkill.js').BandCueState>} */ o = {}) => ({ phase: PHASE.PREP, bandId: 'band_ursus', command: null,
    stage: 0, cost: 5, usesLeft: 1, cooldown: null, ...o });
  assert.deepEqual(bandSkillCues(null, s()), [], 'a mount / reconnect');
  assert.deepEqual(bandSkillCues(s(), s({ cost: 4 })), ['activation'], `怒潮凛冬: a 乌萨斯 piece bought — ${WHY}`);
  assert.deepEqual(bandSkillCues(s(), s({ cost: 6 })), [], 'a cost raised');
  assert.deepEqual(bandSkillCues(s(), s({ cost: 4, usesLeft: 0 })), [], 'a use (its success sounds ACTIVATION already)');
  assert.deepEqual(bandSkillCues(s({ phase: PHASE.COMBAT }), s({ cost: 2 })), [], 'the round\'s reset');
  assert.deepEqual(bandSkillCues(s({ phase: PHASE.COMBAT }), s({ phase: PHASE.COMBAT, cost: 2 })), [], 'not in a battle');
  assert.deepEqual(bandSkillCues(s({ bandId: 'band_random' }), s({ bandId: 'band_random', command: 'band_fund', cost: 0 })), ['skillSwap'], `“追随者们”'s pick — ${WHY}`);
  assert.deepEqual(bandSkillCues(s({ command: 'band_fund' }), s({ command: 'band_gain' })), ['skillSwap']);
  assert.deepEqual(bandSkillCues(s(), s({ bandId: 'band_x', cost: 1 })), [], 'another match\'s strategy');
});

test('the confirms and the strategy list sound 规程\'s keys first, the default\'s after (ui/gameActions.js, screens/bandDraft.js)', () => {
  const src = (/** @type {string} */ f) => readFileSync(new URL(`../../public/js/${f}`, import.meta.url), 'utf8');
  const actions = src('ui/gameActions.js');
  assert.match(actions, /'g\.band': \['standbyCheck', 'confirm'\]/, `the strategy pick: STANDBYCHECK, else confirm — ${WHY}`);
  assert.match(actions, /act\('g\.diyReady'[^\n]*sfx: cancel \? false : 'standbyCheck'/, `the 自选编队 confirmed: STANDBYCHECK — ${WHY}`);
  assert.match(actions, /act\('g\.bandSkill', fields, \{ sfx: \['activation', 'confirm'\] \}\)/, `a 指令 used: ACTIVATION — ${WHY}`);
  assert.match(actions, /for \(const n of typeof s === 'string' \? \[s\] : s\) if \(audio\.sfx\(n\)\) break;/, 'a list plays its first key with a sound');
  assert.match(src('screens/bandDraft.js'), /if \(!audio\.sfx\('strategyDetail'\)\) audio\.sfx\('tab'/, `the list: STRATEGYDETAIL, else tab — ${WHY}`);
  assert.match(src('ui/bandSkill.js'), /p\.moved = true;[^]{0,80}audio\.sfx\('cursorDrag'\)/, `a drag from the portrait: CURSORDRAG — ${WHY}`);
});
