// test/render/solo-side.test.js — 规程 with one field on screen (docs/rules/render.md 「규정 전장 공식 씬」 판 하나를 볼 때):
// the official game shows sub_01 — the own field with the enemy area beside it — where the 19×21 frame the sim reads
// has sub_02's right-hand field. The data carries that part of sub_01 as the stage's `soloSide`
// (tools/level-fields.mjs SOLO_SIDE), the screen puts it in the frame's place while one field is shown
// (render/app/view.js soloSideStage): its tiles, the enemy preview pen on its floor, the pen camera, the built area,
// and the 3D board draws that side of the official scene (board3d/official.js setSide). The sim keeps the frame.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { soloSideStage, sidePenOf, boardArea, bandFor, fieldRows, penShown } from '../../public/js/render/app/view.js';
import { penZones, layoutPen, parsePenRect, PEN_RECT } from '../../public/js/render/pen.js';
import { presetCamera, stageCameraConfig } from '../../public/js/render/projection.js';
import { AREAS } from '../../public/js/render/board3d/layout.js';
import { stageCannons } from '../../public/js/render/fxgame.js';
import { GEO } from '../../shared/constants.js';
import { getData } from '../../server/data.js';
import { familySource } from '../helpers/sourceFamily.js';

const quiet = { warn() {}, error() {}, info() {} };
const ACT3 = getData({ log: quiet, season: 'act3autochess' });
const DEFAULT = getData({ log: quiet });
const WHY = 'docs/rules/render.md 「규정 전장 공식 씬」 판 하나를 볼 때';
const stages = Object.values(ACT3.stages).filter((s) => /^act3autochess_m\d+$/.test(s.id));

test('data: every 规程 stage carries the part of sub_01 beside the own field — the frame\'s pen, moved', () => {
  assert.ok(stages.length >= 10, `${stages.length} stages`);
  for (const st of stages) {
    const side = st.soloSide;
    assert.ok(side && side.row0 === 7 && side.col0 === 11 && side.rows.length === 7, `${st.id}: soloSide (${WHY})`);
    const pen = parsePenRect(side.pen), frame = parsePenRect(st.config.enemy_place_rect);
    assert.deepEqual(frame, { ...PEN_RECT }, `${st.id}: the frame's pen`);
    assert.deepEqual(pen, { r0: 8, r1: 12, c0: 12, c1: 18 }, `${st.id}: the pen beside the own field`);
    // tile for tile the frame's pen (rows 14–18, cols 7–13): the two gates, the row no figure stands on
    for (let r = pen.r0; r <= pen.r1; r++) {
      assert.equal(side.rows[r - side.row0].slice(pen.c0 - side.col0, pen.c1 - side.col0 + 1), st.rows[r - pen.r0 + frame.r0].slice(frame.c0, frame.c1 + 1), `${st.id} row ${r}`);
    }
    // around it nothing: the frame's forbidden tile
    for (const [i, line] of side.rows.entries()) {
      for (let j = 0; j < line.length; j++) {
        const r = side.row0 + i, c = side.col0 + j;
        if (r < pen.r0 || r > pen.r1 || c < pen.c0 || c > pen.c1) assert.equal(st.tiles[line[j]].tileKey, 'tile_forbidden', `${st.id} (${r},${c})`);
      }
    }
  }
  // the default season's levels are the frame: no side
  assert.ok(Object.values(DEFAULT.stages).every((s) => !s.soloSide));
});

test('soloSideStage: the side in the place of the right-hand field — tiles, no device of that field, the pen on its floor; the sim\'s stage untouched', () => {
  const st = ACT3.stages.act3autochess_m10;
  const before = JSON.stringify(st);
  const solo = soloSideStage(st);
  assert.equal(JSON.stringify(st), before, 'the stage record the sim reads is not changed');
  assert.equal(solo._side, 'solo');
  for (let r = 0; r < st.rows.length; r++) {
    assert.equal(solo.rows[r].slice(0, 11), st.rows[r].slice(0, 11), `row ${r}: the own field's columns stay`);
    assert.equal(solo.rows[r].slice(11), r >= 7 && r <= 13 ? st.soloSide.rows[r - 7] : st.rows[r].slice(11), `row ${r}`);
    assert.equal(solo.rows[r].length, 21);
  }
  // m10: the right-hand field's 盐坨子炮 (13,14) and 冷风装置 go with their field; the own board's and the boss field's stay
  const at = (s) => s.devices.map((d) => d.pos.join(',')).sort();
  assert.ok(at(st).includes('13,14') && !at(solo).includes('13,14'));
  assert.deepEqual(at(solo), at(st).filter((p) => { const [r, c] = p.split(',').map(Number); return !(r >= 7 && r <= 13 && c >= 11); }));
  assert.ok(at(solo).includes('13,6') && at(solo).includes('6,14'));
  assert.deepEqual(stageCannons(solo, GEO.NORMAL_RECT).map((k) => `${k.r},${k.c}`), ['13,6'], 'the own rest phase: one cannon');
  assert.deepEqual(sidePenOf(solo), { r0: 8, r1: 12, c0: 12, c1: 18 });
  assert.equal(sidePenOf(st), null);
  // a stage without the side (the default season, a unite template) is returned as it is
  const plain = Object.values(DEFAULT.stages)[0];
  assert.ok(soloSideStage(plain) === plain);
});

test('the pen beside the own field: the frame pen\'s zones and figures, 6 rows down and 5 columns right', () => {
  const st = ACT3.stages.act3autochess_m03, solo = soloSideStage(st);
  const move = ([r, c]) => [r - 6, c + 5];
  const a = penZones(st), b = penZones(solo);
  for (const z of ['lower', 'upper']) {
    assert.deepEqual(b[z].anchor, move(a[z].anchor), `${z} gate`);
    assert.deepEqual(b[z].tiles, a[z].tiles.map(move), `${z} zone tiles`);
    assert.equal(b[z].tiles.length, 13);
  }
  assert.deepEqual(b.upper.anchor, [12, 12]);
  assert.deepEqual(b.lower.anchor, [9, 12]);
  const wave = Object.values(ACT3.waves || {}).find((w) => Array.isArray(w?.preview) && w.preview.length);
  const list = wave ? wave.preview : [{ enemyKey: 'enemy_1007_slime', count: 12, start: [12, 10], t: 0 }, { enemyKey: 'enemy_1000_gopro', count: 6, start: [9, 10], t: 3 }];
  const fa = layoutPen(list, { stage: st }).figures, fb = layoutPen(list, { stage: solo }).figures;
  assert.ok(fb.length > 0 && fb.length === fa.length);
  for (const [i, f] of fb.entries()) {
    assert.deepEqual([f.row, f.col, f.zone, f.enemyKey], [fa[i].row - 6, fa[i].col + 5, fa[i].zone, fa[i].enemyKey]);
    assert.ok(Math.abs(f.x - fa[i].x - 5) < 1e-9 && Math.abs(f.y - fa[i].y + 6) < 1e-9, 'the same spot in its tile');
  }
});

test('views: the pen\'s block is built with the field, its rows are the field\'s, its figures show in the prep', () => {
  const pen = sidePenOf(soloSideStage(ACT3.stages.act3autochess_m01));
  const block = { r0: 7, r1: 13, c0: 11, c1: 19 };
  for (const vk of ['prep', 'normal', 'pen']) assert.deepEqual(boardArea(vk, 0, pen), [AREAS.normal[0], block], vk);
  // two fields side by side (联防) and the boss field never take the side's block
  assert.deepEqual(boardArea('unite', 0, null), boardArea('unite'));
  assert.deepEqual(boardArea('boss', 0, pen), AREAS.boss);
  assert.deepEqual([bandFor('pen', pen), fieldRows('pen', pen)], [[6, 13], [6, 13]]);
  assert.ok(penShown('prep', null, pen) && penShown('normal', 'pen', pen) && penShown('pen', null, pen) && !penShown('boss', null, pen));
  // the frame's pen above the field (the default season, a 联防 battle): as before
  assert.deepEqual(boardArea('pen'), AREAS.normal);
  assert.deepEqual(boardArea('prep'), [AREAS.normal[0]]);
  assert.deepEqual([bandFor('pen'), fieldRows('pen')], [[6, 18], [6, 18]]);
  assert.ok(!penShown('prep') && penShown('pen') && penShown('prep', 'pen'));
});

test('the pen camera goes with the pen: its floor lands where the frame\'s pen did', () => {
  const st = ACT3.stages.act3autochess_m03, solo = soloSideStage(st);
  const vp = { width: 1920, height: 1080 };
  const frame = presetCamera('pen', vp, { config: stageCameraConfig(st) });
  const side = presetCamera('pen', vp, { config: stageCameraConfig(solo), pen: sidePenOf(solo) });
  for (const [r, c] of [[14, 7], [18, 13], [16, 10]]) {
    const p = frame.project(c, r, 0), q = side.project(c + 5, r - 6, 0);
    assert.ok(Math.hypot(p.x - q.x, p.y - q.y) < 0.5, `(${r},${c}) → (${r - 6},${c + 5}): ${p.x.toFixed(1)},${p.y.toFixed(1)} vs ${q.x.toFixed(1)},${q.y.toFixed(1)}`);
  }
  const mid = side.project(15, 10, 0);
  assert.ok(mid.x > 480 && mid.x < 1440 && mid.y > 270 && mid.y < 810, `the pen's middle in the middle of the screen (${mid.x.toFixed(0)},${mid.y.toFixed(0)})`);
  // a portrait screen fits the pen where it stands
  const tall = presetCamera('pen', { width: 600, height: 1000 }, { config: stageCameraConfig(solo), pen: sidePenOf(solo) }).project(15, 10, 0);
  assert.ok(tall.x > 150 && tall.x < 450, `fitted: ${tall.x.toFixed(0)}`);
});

test('render/app.js shows the side while one field is on screen and the frame for a 联防 battle', () => {
  const app = familySource('public/js/render/app.js');
  assert.match(app, /return !\(mode === 'battle' && battleMeta && battleMeta\.kind === 'unite'\);/, 'soloShown');
  assert.match(app, /\} else if \(soloShown\(\) && st\.soloSide\) \{/, 'showStage takes the side');
  assert.match(app, /\(stageRec\?\._side === 'solo'\) !== \(soloShown\(\) && !!stageRec\?\.soloSide\)\) showStage\(\);/, 'enterBattle changes the side');
  assert.match(app, /if \(stageRec\?\._wide \|\| \(!!stageRec\?\.soloSide && stageRec\._side !== 'solo'\)\) showStage\(\);/, 'enterPrepMode goes back to it');
  assert.match(app, /config: stageCameraConfig\(stageRec\), pen: sidePen\(\),/, 'the pen camera gets the pen');
  const scene = readFileSync(new URL('../../public/js/render/board3d/scene.js', import.meta.url), 'utf8');
  assert.match(scene, /this\.officialBuilt\.setSide\?\.\(stage\._side\);/, 'the 3D board draws the stage\'s side');
});
