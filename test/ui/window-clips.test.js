// The battle windows move by the official clips (docs/rules/ui.md 「공식 창이 뜨고 닫히는 모습」): css/window-clips.css is generated
// from them (tools/local-extract/window_clips.py), and each window stays exactly as long as its clip — a window closed by
// its timer before the clip's fold, or left empty after it, is what this file guards.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const read = (/** @type {string} */ p) => readFileSync(path.join(ROOT, p), 'utf8');
const css = read('public/css/window-clips.css');
const { ROUND_START_MS, ROUND_RESULT_MS } = await import('../../public/js/ui/phaseArt.js');
const { GAME_START_MS, HELP_BATTLE_MS, BOSS_PREP_MS, ENDINGS, SELF_DEAD_HIDE_MS, DIALOG_FADE_MS } = await import('../../public/js/ui/battleArt.js');
const RULE = 'docs/rules/ui.md 「공식 창이 뜨고 닫히는 모습」';

/** root selector → the seconds its root rule animates for */
const roots = new Map([...css.matchAll(/^(\.[^\s,{]+) \{ animation: ([\d.]+)s /gm)].map((m) => [m[1], Number(m[2])]));

test('every window stays as long as its official clip', () => {
  const want = {
    '.parb.is-start.is-leaving': ROUND_START_MS.out, '.prb.is-perfect': ROUND_RESULT_MS, '.prb.is-miss': ROUND_RESULT_MS,
    '.bhelp': HELP_BATTLE_MS, '.bgs': GAME_START_MS, '.bbp.is-single': BOSS_PREP_MS.single, '.bbp.is-hidden': BOSS_PREP_MS.hidden, '.bbp.is-multi': BOSS_PREP_MS.multi,
    '.bse.is-norm_boss_win': ENDINGS.NORM_BOSS_WIN.ms, '.bse.is-hide_boss_fail': ENDINGS.HIDE_BOSS_FAIL.ms, '.bse.is-hide_boss_win': ENDINGS.HIDE_BOSS_WIN.ms,
    '.bse.is-game_over': ENDINGS.GAME_OVER.ms, '.bsd.is-leaving': SELF_DEAD_HIDE_MS,
  };
  for (const [sel, ms] of Object.entries(want)) assert.equal(Math.round((roots.get(sel) ?? 0) * 1000), ms, `${sel}: its timer and its clip — ${RULE}`);
  // the round start waits a second between its two clips
  assert.equal(ROUND_START_MS.stay, Math.round((roots.get('.parb.is-start') ?? 0) * 1000) + 1000, `the in clip + _normalWaitTime — ${RULE}`);
  assert.equal([...roots.keys()].length, 15, 'every window of the table has its rule');
});

test('the figures repeat their official emoji loops, 1 s without end', () => {
  for (const sel of ['.parb.is-start .parb__blank.is-5', '.parb.is-start .parb__head', '.prb.is-perfect .prb__spark.is-2', '.prb.is-miss .prb__head', '.bhelp .bhelp__fig.is-1']) {
    const rule = css.split('\n').find((l) => l.includes(sel) && l.includes('{ animation: 1s ') && l.includes(' infinite;'));
    assert.ok(rule, `${sel} — ${RULE}`);
  }
});

test('every name a rule plays is a keyframes block, and every part it moves is drawn', () => {
  const blocks = new Set([...css.matchAll(/@keyframes ([\w-]+)/g)].map((m) => m[1]));
  const played = [...css.matchAll(/animation-name: ([^;]+);/g)].flatMap((m) => m[1].split(', '));
  assert.ok(played.length > 300, `the rules play their clips (${played.length})`);
  for (const n of played) assert.ok(blocks.has(n), `@keyframes ${n}`);
  const js = read('public/js/ui/battleArt.js') + read('public/js/ui/phaseArt.js');
  const parts = new Set([...css.matchAll(/^(\.[^{]*)\{/gm)].flatMap((m) => [...m[1].matchAll(/\.((?:parb|prb|bhelp|bgs|bbp|bse|bsd)__[\w-]+)/g)].map((x) => x[1])));
  assert.ok(parts.size > 60);
  for (const [, sel] of css.matchAll(/^(\.[^{]*)\{/gm)) for (const s of sel.split(', ')) {
    const names = [...s.matchAll(/\.(parb|prb|bhelp|bgs|bbp|bse|bsd)(?=[.\s:]|$)/g)];
    assert.equal(names.length, 1, `${s}: the window's root once — ${RULE}`);
  }
  for (const c of parts) assert.ok(js.includes(c), `.${c} is in the markup — ${RULE}`);
});

test('the common fades: the waiting dialog and the bottom band 0.16 s', () => {
  const art = read('public/css/battle-art.css');
  assert.match(art, new RegExp(`\\.bwait\\.is-leaving, \\.btip\\.is-leaving \\{ animation: bart-out ${String(DIALOG_FADE_MS / 1000).replace(/^0/, '')}s`));
});

test('the round start rolls the last round\'s number away, the title alone sits lower', () => {
  const src = read('public/js/ui/phaseArt.js');
  assert.match(src, /parb__round is-before/);
  assert.match(src, /const rightY = perfect \|\| n > 0 \? 1\.8 : -15\.1;/);
});
