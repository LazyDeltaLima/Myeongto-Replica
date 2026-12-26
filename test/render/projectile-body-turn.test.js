// test/render/projectile-body-turn.test.js — a projectile's `_mainEffect` on its body (2026-10-27, effect bundle W2b, official
// client; docs/rules/fx.md 「투사체 꼬리 방향」): `ProjectileEffect.OnBeforePlay` sets the root's rotation on the body from
// `_resetMainDir` / `_mainDir` / `_rotate180Y` and rolls it by up to `_randomAngle` — fx_extract.py projectile_turn writes
// `mainRot` / `roll`, render/fx/face.js bodyTurn turns the trail (the body's +y = the flight). Bundle W2b-2: a body without
// `_rotateToTarget` is not turned (fx_extract.py body_still `still` / `stillBy`).

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, existsSync, readdirSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { bodyStill, bodyTurn } from '../../public/js/render/fx/face.js';
import { lobZ, lobOf } from '../../public/js/render/fx/projectiles.js';
import { presetCamera } from '../../public/js/render/projection.js';
import { liftedPoint, onModelPlane, planePoint } from '../../public/js/render/fxpoints.js';
import { familySource } from '../helpers/sourceFamily.js';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const TOOL = path.join(ROOT, 'tools/local-extract');
const PY = [path.join(ROOT, '.venv-extract/bin/python'), 'python3'].find((p) => spawnSync(p, ['-c', 'import UnityPy'], { encoding: 'utf8' }).status === 0);
const FX = path.join(ROOT, 'public/assets/local/fx');
const ARCHET = path.join(FX, 'archet/archet_skill_03_trail.json');

test('fx_extract.py projectile_turn: the root turn OnBeforePlay gives on the body, its own rotation dropped', { skip: !PY && 'no python with UnityPy' }, () => {
  const src = `import sys, json
sys.path.insert(0, ${JSON.stringify(TOOL)})
import fx_extract as fe
ex = fe.Extractor.__new__(fe.Extractor)
out = []
for pj in ({'reset': True, 'mainDir': 1, 'rotate180Y': False, 'randomAngle': 0.0},
           {'reset': True, 'mainDir': 2, 'rotate180Y': False, 'randomAngle': 0.0},
           {'reset': True, 'mainDir': 3, 'rotate180Y': False, 'randomAngle': 0.0},
           {'reset': True, 'mainDir': 1, 'rotate180Y': True, 'randomAngle': 0.0},
           {'reset': True, 'mainDir': 0, 'rotate180Y': True, 'randomAngle': 0.0},
           {'reset': False, 'mainDir': 2, 'rotate180Y': False, 'randomAngle': 360.0}, None):
    ex.projectile_effect = lambda root, pj=pj: pj
    out.append(ex.projectile_turn(None, [0, 0, -0.0426, 0.9991]))
print(json.dumps(out))`;
  const r = spawnSync(PY, ['-I', '-c', src], { encoding: 'utf8' });
  assert.equal(r.status, 0, r.stderr);
  const s = Math.SQRT1_2;
  const near = (a, b) => a.length === b.length && a.every((v, i) => Math.abs(v - b[i]) < 1e-3);
  const [right, down, left, flip, up, kept, none] = JSON.parse(r.stdout);
  assert.ok(near(right.mainRot, [0, 0, s, s]) && !('roll' in right), 'RIGHT: Euler(0, 0, 90), the prefab\'s own z −5° dropped');
  assert.ok(near(down.mainRot, [0, 0, 1, 0]), 'DOWN: z 180');
  assert.ok(near(left.mainRot, [0, 0, s, -s]), 'LEFT: z 270');
  assert.ok(near(flip.mainRot, [s, s, 0, 0]), 'RIGHT + _rotate180Y: Euler(0, 180, 90)');
  // 2026-11-17 (official client): without a reset the root is not its own either — Misc.Reset parents it at identity and
  // the base Effect.FaceTo(Defaults.EFFECT_DIRECTION, up) sets its `_bodyTransofrm` (the root) to Euler(0, 0, 0)
  assert.ok(near(up.mainRot, [0, 0, 0, 1]), 'UP: OnBeforePlay sets nothing (180Y ignored) — FaceTo\'s identity stays');
  assert.ok(near(kept.mainRot, [0, 0, 0, 1]) && kept.roll === 360, 'no reset: identity, its own rotation dropped; the roll still');
  assert.deepEqual(none, {}, 'another root: no record');
});

async function trail(def) {
  const THREE = await import('../../public/vendor/three.module.js');
  const object = new THREE.Group(), root = new THREE.Group();
  object.add(root);
  return { THREE, inst: { def, object, nodes: [root] } };
}
// where the prefab's own axis `v` points on the board (the instance's object then its root; z turns only)
const axis = (THREE, inst, v) => {
  inst.object.updateMatrixWorld(true);
  return new THREE.Vector3(...v).applyQuaternion(inst.nodes[0].getWorldQuaternion(new THREE.Quaternion()));
};

test('bodyTurn: the body\'s +y along the flight, the root on it — RIGHT keeps the prefab\'s +x on the flight', async () => {
  const s = Math.SQRT1_2;
  for (const a of [0, Math.PI / 2, 2.2]) {
    const { THREE, inst } = await trail({ mainRot: [0, 0, s, s] });
    bodyTurn(inst, THREE, a);
    const x = axis(THREE, inst, [1, 0, 0]);
    assert.ok(Math.abs(x.x - Math.cos(a)) < 1e-6 && Math.abs(x.y - Math.sin(a)) < 1e-6, `${a}: ${x.toArray()}`);
  }
  const { THREE, inst } = await trail({ mainRot: [0, 0, 1, 0] });   // DOWN: the prefab's −y on the flight
  bodyTurn(inst, THREE, 0);
  const y = axis(THREE, inst, [0, -1, 0]);
  assert.ok(Math.abs(y.x - 1) < 1e-6, `DOWN: ${y.toArray()}`);
});

test('bodyTurn: the roll is drawn once per play, about the prefab\'s own x; a root without the record keeps its own rotation on the body', async () => {
  const s = Math.SQRT1_2;
  const { THREE, inst } = await trail({ mainRot: [0, 0, s, s], roll: 360 });
  bodyTurn(inst, THREE, 0, () => 0.25);
  const up = axis(THREE, inst, [0, 1, 0]);
  bodyTurn(inst, THREE, 1, () => 0.75);   // a later frame of the same flight: the root is not turned again
  inst.object.rotation.set(0, 0, -Math.PI / 2);
  const again = axis(THREE, inst, [0, 1, 0]);
  assert.ok(up.distanceTo(again) < 1e-6, 'one roll per play');
  assert.ok(Math.abs(up.z) > 0.99, `rolled 90° about the flight: the prefab's +y stands up (${up.toArray()})`);
  const x = axis(THREE, inst, [1, 0, 0]);
  assert.ok(Math.abs(x.x - 1) < 1e-6, 'its x stays on the flight');
  const own = await trail({});
  bodyTurn(own.inst, own.THREE, 0.7);
  assert.ok(Math.abs(own.inst.object.rotation.z - (0.7 - Math.PI / 2)) < 1e-12, 'the body\'s +y on the flight, the root untouched');
  assert.ok(own.inst.nodes[0].quaternion.equals(new own.THREE.Quaternion()));
});

test('bodyTurn (W2b-2): a body without _rotateToTarget keeps the board\'s frame, the root still turned on it', async () => {
  const s = Math.SQRT1_2;
  for (const a of [0, 1.1, -2.5]) {
    const { THREE, inst } = await trail({ mainRot: [0, 0, s, s], still: 1 });
    bodyTurn(inst, THREE, a);
    assert.equal(inst.object.rotation.z, 0);
    const x = axis(THREE, inst, [1, 0, 0]);
    assert.ok(Math.abs(x.y - 1) < 1e-6, `${a}: RIGHT on an unturned body points the board's UP (${x.toArray()})`);
  }
  const plain = await trail({ still: 1 });
  bodyTurn(plain.inst, plain.THREE, 0.7);
  assert.equal(plain.inst.object.rotation.z, 0);
  // stillBy: only on the projectiles it names (引星棘刺's thorn2_attack_trail: S1–S3 do not turn, her normal attack does)
  const by = { stillBy: ['projectile_chr_thorn2_s1', 'projectile_chr_thorn2_s3'] };
  assert.equal(bodyStill(by, 'projectile_chr_thorn2_s1'), true);
  assert.equal(bodyStill(by, 'Projectile_Chr_Thorn2_S3'), true, 'keys compared in lower case');
  assert.equal(bodyStill(by, 'projectile_chr_thorn2'), false);
  assert.equal(bodyStill(by, null), false, 'no key: the body turns');
  assert.equal(bodyStill({}, 'projectile_chr_thorn2_s1'), false);
  const t = await trail(by);
  bodyTurn(t.inst, t.THREE, 0.7, undefined, 'projectile_chr_thorn2_s1');
  assert.equal(t.inst.object.rotation.z, 0);
  bodyTurn(t.inst, t.THREE, 0.7, undefined, 'projectile_chr_thorn2');
  assert.ok(Math.abs(t.inst.object.rotation.z - (0.7 - Math.PI / 2)) < 1e-12);
});

test('bodyTurn (2026-10-30): a 3D flight direction pitches the body (FaceTo3dUpwardMajor) — level, the board angle\'s turn', async () => {
  for (const a of [0, 1.1, -2.5]) {
    const lvl = await trail({}), ang = await trail({});
    bodyTurn(lvl.inst, lvl.THREE, [Math.cos(a) * 3, Math.sin(a) * 3, 0]);
    bodyTurn(ang.inst, ang.THREE, a);
    assert.ok(lvl.inst.object.quaternion.angleTo(ang.inst.object.quaternion) < 1e-6, `${a}: a level direction = the angle`);
  }
  const { THREE, inst } = await trail({});
  bodyTurn(inst, THREE, [2, 0, -1]);   // muzzle above the hit point: nose down
  const y = new THREE.Vector3(0, 1, 0).applyQuaternion(inst.object.quaternion);
  const z = new THREE.Vector3(0, 0, 1).applyQuaternion(inst.object.quaternion);
  assert.ok(y.distanceTo(new THREE.Vector3(2, 0, -1).normalize()) < 1e-6, `+y along the flight (${y.toArray()})`);
  assert.ok(Math.abs(z.dot(y)) < 1e-6 && z.z > 0 && Math.abs(z.y) < 1e-6, `its z stays square to it in the vertical plane, upward (${z.toArray()})`);
  const still = await trail({ still: 1 });
  bodyTurn(still.inst, still.THREE, [2, 0, -1]);
  assert.ok(still.inst.object.quaternion.equals(new still.THREE.Quaternion()), 'still: unturned');
});

test('fx_extract.py body_still: still when no carrier turns, stillBy when some do, nothing else', { skip: !PY && 'no python with UnityPy' }, () => {
  const src = `import sys, json
sys.path.insert(0, ${JSON.stringify(TOOL)})
import fx_extract as fe
ex = fe.Extractor.__new__(fe.Extractor)
ex.carriers = {'a_trail': {'p_a': False, 'p_a_graphic': False}, 'b_trail': {'p_b': True, 'p_b_s1': False}, 'c_trail': {'p_c': True}}
print(json.dumps([ex.body_still(n) for n in ('A_Trail', 'b_trail', 'c_trail', 'other')]))`;
  const r = spawnSync(PY, ['-I', '-c', src], { encoding: 'utf8' });
  assert.equal(r.status, 0, r.stderr);
  assert.deepEqual(JSON.parse(r.stdout), [{ still: 1 }, { stillBy: ['p_b_s1'] }, {}, {}]);
});

test('the extracted unturned bodies (skipped without public/assets): 赫默\'s heal shot still, 引星棘刺\'s attack trail by projectile', { skip: !existsSync(path.join(FX, 'thorn2/thorn2_attack_trail.json')) && 'no extracted fx' }, () => {
  const silent = JSON.parse(readFileSync(path.join(FX, 'silent/silent_attack_01_trail.json'), 'utf8'));
  assert.equal(silent.still, 1);
  const thorn = JSON.parse(readFileSync(path.join(FX, 'thorn2/thorn2_attack_trail.json'), 'utf8'));
  assert.ok(!('still' in thorn) && thorn.stillBy.includes('projectile_chr_thorn2_s1') && !thorn.stillBy.includes('projectile_chr_thorn2'));
  assert.ok(!('still' in JSON.parse(readFileSync(ARCHET, 'utf8'))), '空弦 S3 turns');
});

test('the extracted 空弦 S3 trail (skipped without public/assets): RIGHT, rolled up to 360°', { skip: !existsSync(ARCHET) && 'no extracted fx' }, () => {
  const d = JSON.parse(readFileSync(ARCHET, 'utf8'));
  assert.deepEqual(d.mainRot, [0, 0, 0.7071, 0.7071]);
  assert.equal(d.roll, 360);
});

test('lobZ (2026-10-30, ParacurveMovement.OnInit): H above the start, an uneven fall to the target, none within 1.3 tiles', () => {
  const near = (a, b, e = 1e-9) => Math.abs(a - b) < e;
  const at = (rec, n = 2000) => Array.from({ length: n + 1 }, (_, i) => lobZ(rec, i / n));
  const line = { x0: 0, y0: 0, z0: 0.6, tx: 3, ty: 0, tz: 0.3, arc: 0 };
  const mid = lobZ(line, 0.5);
  assert.ok(near(mid[0], 0.45) && near(mid[1], -0.3), 'arc 0: the straight line');
  const lob = { x0: 0, y0: 0, z0: 0.6, tx: 3, ty: 0, tz: 0.3, arc: 1 };   // 灰毫: H 1 from a muzzle 0.3 above the hit point
  const zs = at(lob), top = Math.max(...zs.map((p) => p[0])), kTop = zs.findIndex((p) => p[0] === top) / 2000;
  assert.ok(near(lobZ(lob, 0)[0], 0.6) && near(lobZ(lob, 1)[0], 0.3), 'from the muzzle to the hit point');
  assert.ok(near(top, 1.6, 1e-6), `the top H above the start (${top})`);
  const H = 1, D = 0.6 + 1 - 0.3;
  assert.ok(near(kTop, Math.sqrt(H) / (Math.sqrt(H) + Math.sqrt(D)), 1e-3) && kTop < 0.5, `up √H : down √D (${kTop})`);
  for (const k of [0.1, 0.4, 0.8]) {
    const d = (lobZ(lob, k + 1e-6)[0] - lobZ(lob, k - 1e-6)[0]) / 2e-6;
    assert.ok(near(d, lobZ(lob, k)[1], 1e-5), `slope at ${k}`);
  }
  const close = { x0: 0, y0: 0, z0: 0.6, tx: 1, ty: 0.5, tz: 0.3, arc: 1 };   // 1.12 tiles: `_noRaiseHeightThreshold` 1.3
  assert.ok(at(close).every((p) => p[0] <= 0.6 + 1e-12) && near(lobZ(close, 1)[0], 0.3) && near(lobZ(close, 0)[1], 0), 'leaves level, drops to it');
  const inv = { x0: 0, y0: 0, z0: 0.6, tx: 3, ty: 0, tz: 0.6, arc: -0.3 };   // 跃跃's second boomerang
  const zi = at(inv).map((p) => p[0]);
  assert.ok(near(zi[2000], 0.6) && near(Math.min(...zi), 0.3, 1e-6), 'the inverse arc dips H under its start and comes back');
  const high = { x0: 0, y0: 0, z0: 0.2, tx: 3, ty: 0, tz: 2, arc: 0.5 };   // a target above the top: closed along the line
  assert.ok(near(lobZ(high, 1)[0], 2));
});

test('lobZ noRaise (2026-11-16): each lob keeps its projectile\'s own `_noRaiseHeightThreshold`, read by the extract', () => {
  // the cause was one hand-written 1.3 for every lob: “帝国的甲胄”'s projectile_enemy_vtsk is 0.8, 假想敌：械's
  // projectile_enemy_acfnc 0.2 — tools/local-extract/enemy_projectiles.py (and enemy_bindings.py) now read the field and stop on a
  // ParacurveMovement without it; docs/rules/fx.md 「오퍼레이터 포물선 투사체」
  const close = { x0: 0, y0: 0, z0: 0.6, tx: 1, ty: 0.5, tz: 0.3, arc: 1.5 };   // 1.12 tiles
  assert.ok(lobZ({ ...close }, 0)[1] === 0, 'no noRaise (a hand-written lob): the 1.3 tiles passed in, level');
  assert.ok(lobZ({ ...close, noRaise: 0.8 }, 0)[1] > 0, 'noRaise 0.8: it rises beyond 0.8 tiles');
  assert.ok(lobZ({ ...close, noRaise: 0.8 }, 0.3)[0] > 0.6, 'and climbs above its start');
  assert.deepEqual(lobOf({ move: 'PARACURVE', speed: 4, height: 1.5, noRaise: 0.8 }), { arc: 1.5, noRaise: 0.8 });
  assert.deepEqual(lobOf({ key: 'projectile_enemy_vtsk', move: 'OTHER', speed: 4, raise: 1.5, noRaise: 0.8 }), { arc: 1.5, noRaise: 0.8 }, 'an enemy binding');
  assert.equal(lobOf({ move: 'TRACE_TARGET_WITH_SPEED', speed: 8 }), null);
  // every PARACURVE shot the data carries has its threshold (data/*.json and each season's, tools/build-data.mjs spreads the
  // extract's record): a stale extract without it would fall back to the hand-written 1.3 unseen
  const files = ['data/chess.json', 'data/backups.json', 'data/enemies.json'];
  const sd = path.join(ROOT, 'data/seasons');
  if (existsSync(sd)) for (const id of readdirSync(sd)) for (const f of ['chess.json', 'backups.json', 'enemies.json']) if (existsSync(path.join(sd, id, f))) files.push(`data/seasons/${id}/${f}`);
  const seen = new Map(), bad = [];
  const walk = (o, at) => {
    if (Array.isArray(o)) { o.forEach((v, i) => walk(v, `${at}[${i}]`)); return; }
    if (!o || typeof o !== 'object') return;
    if (o.move === 'PARACURVE' && 'height' in o) {
      if (!Number.isFinite(o.noRaise)) bad.push(at);
      else if (typeof o.key === 'string') seen.set(o.key, o.noRaise);
    }
    for (const [k, v] of Object.entries(o)) walk(v, `${at}.${k}`);
  };
  for (const f of files) walk(JSON.parse(readFileSync(path.join(ROOT, f), 'utf8')), f);
  assert.deepEqual(bad, [], 'PARACURVE shots without `noRaise`: rerun tools/local-extract/enemy_projectiles.py / op_projectiles.py, then tools/build-data.mjs (docs/rules/fx.md 「오퍼레이터 포물선 투사체」)');
  assert.ok(seen.get('projectile_enemy_vtsk') === 0.8 && seen.get('projectile_chr_horn') === 1.3, 'the known thresholds were read (the sweep ran)');
});

test('onModelPlane (2026-10-31, the Graphic\'s X −30° under the 30° camera): a drawn model point at its official height, the same spot on screen', () => {
  const cam = presetCamera('normal', { width: 1920, height: 1080 });
  const near = (a, b, e) => Math.abs(a - b) < e;
  const drawn = (x, y, h) => {   // the point drawn h tiles (the root's scale) above the root (x, y, 0), lifted at the unit's row
    const r = cam.project(x, y, 0), o = { x: 0, y: 0, z: 0 };
    return liftedPoint(cam, x, y, 0, r.y, r.x + 0.1 * r.s, r.y - h * r.s, o);
  };
  for (const [x, y] of [[3, 8], [10, 9], [17, 12]]) {
    const lifted = drawn(x, y, 0.55), p = onModelPlane(cam, x, y, 0, lifted, { x: 0, y: 0, z: 0 });
    const a = cam.project(lifted.x, lifted.y, lifted.z), b = cam.project(p.x, p.y, p.z);
    assert.ok(near(a.x, b.x, 1e-6) && near(a.y, b.y, 1e-6), 'drawn at the same spot');
    assert.ok(near(p.z, 0.55 * 0.5, 1e-9) && near(p.y - y, 0.55 * Math.cos(Math.PI / 6), 1e-9) && near(p.x - x, 0.1, 1e-9),
      `h sin 30° up, h cos 30° rows back (${p.z}, ${p.y - y})`);
    assert.ok(lifted.z > 3 * p.z, `the row's lift stood far higher (${lifted.z})`);
  }
  // 号角 (H 0.7) from a muzzle drawn 0.55 up to a hit point drawn 0.35 up 4 tiles away: the fall below the top is shallower
  const end = (k0) => {
    const a = k0 ? drawn(6, 10, 0.55) : onModelPlane(cam, 6, 10, 0, drawn(6, 10, 0.55), { x: 0, y: 0, z: 0 });
    const b = k0 ? drawn(10, 10, 0.35) : onModelPlane(cam, 10, 10, 0, drawn(10, 10, 0.35), { x: 0, y: 0, z: 0 });
    const rec = { x0: a.x, y0: a.y, z0: a.z, tx: b.x, ty: b.y, tz: b.z, arc: 0.7 };
    return -lobZ(rec, 1)[1] / Math.hypot(rec.tx - rec.x0, rec.ty - rec.y0);
  };
  assert.ok(end(false) < 0.75 * end(true), `the 3D fall at the end (${end(false)} vs ${end(true)})`);
});

test('planePoint (2026-10-31): the cast and hit effects at model points on the model\'s plane — onModelPlane of the row\'s lift', () => {
  const cam = presetCamera('normal', { width: 1920, height: 1080 });
  for (const [x, y, z, du, dv] of [[3, 8, 0, 0.2, 0.6], [10, 9, 0.35, -0.1, 1.1], [17, 12, 0, 0, 0.3]]) {
    const r = cam.project(x, y, z), gx = r.x + du * r.s, gy = r.y - dv * r.s;
    const a = planePoint(cam, x, y, z, r.y, gx, gy, { x: 0, y: 0, z: 0 });
    const b = onModelPlane(cam, x, y, z, liftedPoint(cam, x, y, z, r.y, gx, gy, { x: 0, y: 0, z: 0 }), { x: 0, y: 0, z: 0 });
    assert.ok(Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z) < 1e-6, `${[a.x, a.y, a.z]} vs ${[b.x, b.y, b.z]}`);
    const q = cam.project(a.x, a.y, a.z);
    assert.ok(Math.abs(q.x - gx) < 1e-6 && Math.abs(q.y - gy) < 1e-6 && Math.abs(q.s - r.s) < 1e-9, 'drawn there, at the root\'s scale');
  }
  const SRC = familySource('public/js/render/fxgame.js');
  assert.match(SRC, /return planePoint\(camRef, v\.x, v\.y, \(v\.z \|\| 0\) \+ \(v\.hover \|\| 0\), v\.screen\.y, g\.x, g\.y, out, SP_P\);/, 'specialPoint');
  assert.match(readFileSync(path.join(ROOT, 'public/js/render/fxpoints.js'), 'utf8'), /return planePoint\(cam, b\.x, b\.y, b\.z, r\.y,/, 'heldAt');
});
