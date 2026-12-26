// test/render/wang-follower-exit.test.js — 望's 跟子 leaves at once (a silent exit, docs/rules/sim.md 「죽음인 퇴장과 조용한 퇴장」; player report 2026-10-10: the
// stones looked laid on top of each other). A stone coming back onto a 跟子's tile removes the 跟子 in the same tick
// (op-wang.js 'deploy' hook, PRTS 铸子 备注); its view used to play the ≥ 0.9 s death fade under the returning stone. In the
// client a 跟子 is a projectile (projectile_chr_wang_stone1/2/3: no `_mainEffect`, `_clearEffectsOnTileOnStop` 1) — no fall,
// no fade, no death particles.

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { familySource } from '../helpers/sourceFamily.js';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const APP = familySource('public/js/render/app.js');
const KIT = readFileSync(path.join(ROOT, 'server/sim/content/kits/ops/op-wang.js'), 'utf8');

test('the sim marks a 跟子 birth (summon fx `follower`, `src` her — the throw\'s start effect)', () => {
  assert.match(KIT, /battle\.fx\('summon', \{ x: f\.x, y: f\.y, id: f\.id, follower: true, src: unit\.id, k: 'wang:thrown' \}\);/);
});

test('every exit of a 跟子 is silent (Battle.retreat `dying` false): its view goes on the next frame, without death particles (shared/protocol.js dieIsDeath)', () => {
  const exits = KIT.split('\n').filter((l) => /battle\.retreat\((t|f|unit), \{ reason: 'expired'/.test(l)).map((l) => /dying: (.+?) \}/.exec(l)?.[1]);
  assert.deepEqual(exits, ['false', 'false', 'false'], 'with her, under a newcomer, used up');
  assert.match(APP, /\.die\(e\[2\] === FORCED_EXIT, !dieIsDeath\(e\)\);/);
});
