// test/render/fly-feet-fx.test.js — docs/rules/render.md 「이륙 높이」: an effect at the feet (_spawnLocation FOOT / NONE) of an
// airborne operator or of a flying enemy rides its drawn height (the client's entity place includes the fly height); before
// 2026-10-21 a flying enemy's stayed on the road under it. (2026-12-15) Any body drawn off the ground (`hover`: an enemy's prefab
// height below the road — 吉祥物 −0.3 — or a levitation's rise, docs/rules/render.md 「적 몸의 높이」) rides it too.

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const SRC = readFileSync(path.join(ROOT, 'public/js/render/fxgame.js'), 'utf8');

test('lifted(): the feet point of a liftoff operator, a flying unit or any body off the ground is its hover height, 5 GROUND_CENTER the ground under it', () => {
  const at = SRC.indexOf('function followed(v, def, buff)');
  const body = SRC.slice(at, SRC.indexOf('\n  }\n', at));
  assert.match(body, /if \(v && spawn !== 5 && \(v\.liftoff \|\| v\.flying \|\| v\.hover\)\) \{\n\s+return \{\n\s+get x\(\) \{ return ex\(v\) \+ fdx\(\); \}, get y\(\) \{ return ey\(v\) \+ fdy\(\); \}, get z\(\) \{ return \(v\.z \|\| 0\) \+ \(v\.hover \|\| 0\) \+ fdz\(\); \}/);
});
