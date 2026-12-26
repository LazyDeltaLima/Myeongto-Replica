// test/render/line-tween.test.js — a LineEffectEmitterDynamic line with `_tweenEndPosition` (2026-11-16, docs/rules/fx.md
// 「선 끝이 시작에서 자라남」): the official client's `_UpdateMountPoint` draws the end at lerp(start point, end point,
// clamp(t / `_tweenDuration`)) + the end offset from the line's OnPlay; fx_extract.py carries it as `lineDyn.tween` and
// render/fxgame.js stepLine grows the end with lineTween / lineTweenEnd. 逻各斯 S2's lock line logos_skill2_line_01 (0.2 s)
// jumped to its target at once before.
import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { lineTween, lineTweenEnd } from '../../public/js/render/fxgame.js';
import { familySource } from '../helpers/sourceFamily.js';

const SRC = familySource('public/js/render/fxgame.js');
const LOGOS = new URL('../../public/assets/local/fx/logos/logos_skill2_line_01.json', import.meta.url);

test('lineTween: t / duration clamped to [0, 1]; a line without a tween is grown at once', () => {
  assert.equal(lineTween(0.2, 0), 0);
  assert.equal(lineTween(0.2, 0.05), 0.25);
  assert.equal(lineTween(0.2, 0.5), 1);
  assert.equal(lineTween(0.2, -1), 0);
  assert.equal(lineTween(0, 0), 1);
});

test('lineTweenEnd: the end lerped out of the start point, then the end offset (Unity +x, +y → scene x, z)', () => {
  const e = lineTweenEnd({ x: 0, y: 0, z: 1 }, { x: 4, y: 2, z: 3 }, 0.25, [0.5, 0.25]);
  assert.deepEqual(e, { x: 1.5, y: 0.5, z: 1.75 });
  assert.deepEqual(lineTweenEnd({ x: 0, y: 0, z: 0 }, { x: 4, y: 2, z: 3 }, 1, null), { x: 4, y: 2, z: 3 });
});

test('stepLine grows a line by its `lineDyn.tween` from its first frame (the start offset is not in the lerp)', () => {
  const body = SRC.slice(SRC.indexOf('function stepLine(rec)'), SRC.indexOf('function stepLine(rec)') + 900);
  assert.match(body, /const tw = Number\(rec\.dyn\.tween\) \|\| 0;/, 'stepLine reads lineDyn.tween (docs/rules/fx.md 「선 끝이 시작에서 자라남」)');
  assert.match(body, /if \(tw > 0 && rec\.t0 == null\) rec\.t0 = clockS;/, 'its time starts at the first step (the client\'s OnPlay)');
  assert.match(body, /lineTweenEnd\(elinePoint\((?:\/\*\* @type \{View\} \*\/ \()?rec\.src\)?, rec\.dyn\.sMount, lineT, null\), elinePoint\((?:\/\*\* @type \{View\} \*\/ \()?rec\.tgt\)?, rec\.dyn\.eMount, lineB, null\), k, rec\.dyn\.eOff\)/);
});

test('the extracted 逻各斯 S2 lock line carries its 0.2 s tween (when the local effects are installed)', (t) => {
  if (!existsSync(LOGOS)) return t.skip('local effects not extracted');
  assert.equal(JSON.parse(readFileSync(LOGOS, 'utf8')).lineDyn?.tween, 0.2);
});

// 2026-12-09 (official client `LineEffectEmitterDynamic._TryUpdateEffects` / `get_endEffect` / `OnFinish`; docs/rules/fx.md
// 「사라진 적의 이펙트 멈춤」 → 「선의 시작·끝 이펙트」): the `_startEffect` and `_endEffect` sit on the line's first and
// last points and finish with the line. Only the start one was drawn, for its own length; 隐德来希 S3's
// etlchi_skill_03_ghosting_02 and 蕾缪安 S2's lemuen_skill_02_crosshair_01 (both `_endEffect`s) never showed.
test('startLine makes the line\'s start and end effects at its two ends, stepLine moves them, and they finish with the line', () => {
  const start = SRC.slice(SRC.indexOf('function startLine('), SRC.indexOf('function lineEndsDone('));
  assert.match(start, /for \(const end of \/\*\* @type \{const\} \*\/ \(\['start', 'end'\]\)\) \{/, 'both ends\' effects (docs/rules/fx.md 「선의 시작·끝 이펙트」)');
  assert.match(start, /spawn\(r\[0\], r\[1\], pt, \{ owner: null, buff: false, until: null,/, 'held until the line ends (a loop: ghosting_02, crosshair_01)');
  assert.match(start, /if \(nrec\.ended \|\| !elines\.has\(key\)\) \{ s2\.inst\.stop\(\); return; \}/, 'a line gone while its end effect loaded');
  const step = SRC.slice(SRC.indexOf('function stepLine(rec)'), SRC.indexOf('function stepLine(rec)') + 1300);
  assert.match(step, /if \(rec\.ep\) \{ rec\.ep\.x = b\.x; rec\.ep\.y = b\.y; rec\.ep\.z = b\.z; \}/, 'the end effect follows the last point');
  const lines = SRC.slice(SRC.indexOf('function stepLines()'), SRC.indexOf('function stepLines()') + 2600);
  assert.equal((lines.match(/lineEndsDone\(rec, null\);/g) || []).length, 2, 'a held line past its end, an end owner gone: at once');
  assert.match(lines, /rec\.fade = clockS \+ 0\.5; rec\.l\.until = rec\.fade; lineEndsDone\(rec, rec\.fade\);/, 'a fading line: with its fade');
  assert.match(SRC, /for \(const l of \[rec\.spLive, rec\.epLive\]\) if \(l\) \{ if \(until == null\) l\.inst\.stop\(\); else l\.until = until; \}/);
});

test('the extracted lines name their end effects (when the local effects are installed)', (t) => {
  const fx = (n) => new URL(`../../public/assets/local/fx/${n}.json`, import.meta.url);
  if (!existsSync(fx('etlchi/etlchi_skill_03_line_01'))) return t.skip('local effects not extracted');
  assert.equal(JSON.parse(readFileSync(fx('etlchi/etlchi_skill_03_line_01'), 'utf8')).lineDyn?.end, 'etlchi_skill_03_ghosting_02');
  assert.equal(JSON.parse(readFileSync(fx('lemuen/lemuen_skill_02_trail_01'), 'utf8')).lineDyn?.end, 'lemuen_skill_02_crosshair_01');
});
