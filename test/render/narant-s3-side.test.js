// test/render/narant-s3-side.test.js — 娜仁图亚 (char_4138_narant) S3 吞日's three boomerangs (2026-12-09, official client;
// docs/rules/fx.md 「선발 나란투야의 재능·S3 회수 폭발 이펙트」): the sim throws them as one attack of `cnt` hits, the view draws
// every strike's projectile (modes.json hitGroups[S3].shots) and swings the second and third to either side
// (NarantS3Movement, hitGroups[S3].side — render/fx/sidecurve.js).

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { sideOffset } from '../../public/js/render/fx/sidecurve.js';
import { familySource } from '../helpers/sourceFamily.js';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const MODES = JSON.parse(readFileSync(path.join(ROOT, 'tools/assets/local-char-modes.json'), 'utf8'));

test('char_modes.py: S3\'s strikes fly projectile_chr_narant_s3 (straight), _s3_1 (left) and _s3_2 (right, `_clockwiseOffset`)', () => {
  const n = MODES.char_4138_narant;
  for (const m of ['S3', 'S3[Down]']) {
    const g = n.hitGroups[n.modes.indexOf(m)];
    assert.deepEqual(g.shots, [['narant_skill_03_trail_01'], ['narant_skill_03_trail_02'], ['narant_skill_03_trail_02']], m);
    assert.equal(g.dt, undefined, `${m}: they leave together (no _triggerDelta) — so the view draws them, not a sim event`);
    assert.deepEqual(g.side, [null, { h: 0.2, b: 0.3, peak: 0.35, min: 1, cw: 0 }, { h: 0.2, b: 0.3, peak: 0.35, min: 1, cw: 1 }], m);
  }
  assert.equal(MODES.char_4100_caper.hitGroups[1].dt, 0.1, '跃跃 S2: its second boomerang still comes as caperBoomerang2');
});

/**
 * The client's step, as NarantS3Movement reads (OnInit: the rise / fall speeds from the flight time dist / speed;
 * _CalculateNextPosition: the progress rises until h + b, then falls, never under b; Comeback: OnInit again, limit reached).
 * @param {{ h: number, b: number, peak: number, min: number }} c @param {number} dist @param {number} k @param {boolean} back
 */
function clientStep(c, dist, k, back, steps = 20000) {
  const T = 1, top = c.h + c.b;
  const far = dist > c.min;
  const rise = far ? top / (c.peak * T) : c.b / T, fall = far ? top / ((1 - c.peak) * T) : 0;
  let p = 0, limit = back;
  const dt = (k * T) / steps;
  for (let i = 0; i < steps; i++) {
    if (!limit) { p += dt * rise; if (top <= p) limit = true; } else p = Math.max(c.b, p - dt * fall);
  }
  return p;
}

test('sideOffset: the client\'s side swing — far, near and on the way back', () => {
  const c = { h: 0.2, b: 0.3, peak: 0.35, min: 1, cw: 0 };
  for (const dist of [3, 0.8]) {
    for (const k of [0.1, 0.35, 0.5, 0.7, 1]) {
      const [, oy] = sideOffset(c, dist, k, false, 1, 0);
      assert.ok(Math.abs(oy - clientStep(c, dist, k, false)) < 1e-3, `out, ${dist} tiles, k ${k}: ${oy} vs ${clientStep(c, dist, k, false)}`);
    }
  }
  assert.ok(Math.abs(sideOffset(c, 3, 0.35, false, 1, 0)[1] - 0.5) < 1e-9, 'its top h + b at `peak`');
  assert.ok(Math.abs(sideOffset(c, 3, 1, false, 1, 0)[1] - 0.3) < 1e-9, 'back down to b at the end');
  assert.ok(Math.abs(sideOffset(c, 3, 0.5, true, 1, 0)[1] - clientStep(c, 3, 0.5, true)) < 1e-9, 'back: b all the way');
  // the side: left of travel (+90°); clockwise the right; out and back on opposite sides of the line
  assert.deepEqual(sideOffset(c, 3, 1, false, 1, 0).map((v) => +v.toFixed(6)), [0, 0.3], 'east: left is +y (row up)');
  assert.deepEqual(sideOffset({ ...c, cw: 1 }, 3, 1, false, 1, 0).map((v) => +v.toFixed(6)), [0, -0.3]);
  assert.deepEqual(sideOffset(c, 3, 1, true, -1, 0).map((v) => +v.toFixed(6)), [0, -0.3], 'coming back west: the other side');
  assert.deepEqual(sideOffset(null, 3, 0.5, false, 1, 0), [0, 0], 'the first one flies straight');
});

test('fxgame.js: every strike\'s boomerang is drawn, each out of her hand, each with its own side swing', () => {
  const s = familySource('public/js/render/fxgame.js');
  const shot = s.slice(s.indexOf('function trailShot('), s.indexOf('const BOUNCE_SHOT'));
  assert.match(shot, /const sg = sg0 && !\(e\[3\] === 'boomerang' && \/\*\* @type \{number\} \*\/ \(sg0\.dt\) > 0\) \? sg0 : null;/,
    'a boomerang\'s strikes that leave together are drawn here (跃跃\'s delayed one is caperSecond\'s)');
  assert.match(shot, /const side = sg\?\.side\?\.\[k \+ 1\] \?\? null;/);
  assert.match(shot, /if \(r\.back\) boomerangThrown\(src\);\n\s+launchTrail\(r, b\.bundle, n\);/,
    'each later boomerang counts out of her hand (render/heldWheel.js): its catch / drop gives one back');
  const place = s.slice(s.indexOf('function placeTrail('), s.indexOf('const flightDir'));
  assert.match(place, /sideOffset\(rec\.side, /);
});
