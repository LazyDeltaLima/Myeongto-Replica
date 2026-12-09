// test/content/kits_thrown_speed.test.js — a kit reads a thrown projectile's speed from its piece's record (shot.throws), never a hand constant.

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { thrownSpeed } from '../../server/sim/content/kits/shared/tier1.js';
import ulpia from '../../server/sim/content/kits/ops/op-ulpia.js';
import chen3 from '../../server/sim/content/kits/ops/op-chen3.js';
import aglna2 from '../../server/sim/content/kits/ops/op-aglna2.js';

const json = (p) => JSON.parse(readFileSync(new URL(`../../data/${p}`, import.meta.url), 'utf8'));
const CASES = [
  ['char_4145_ulpia', ulpia, 'projectile_chr_ulpia_s3', 15, () => json('chess.json').chess_char_5_05_b],
  ['char_1050_chen3', chen3, 'projectile_chr_chen3_s3', 1.5, () => json('backups.json').units.char_1050_chen3],
  ['char_1015_aglna2', aglna2, 'projectile_chr_aglna2_s2_fly', 6, () => json('backups.json').units.char_1015_aglna2],
];

test('thrownSpeed: the speed of the projectile by key; no record stops with an error naming the piece', () => {
  const def = { shot: { throws: [null, { key: 'p_a', speed: 4 }] } };
  assert.equal(thrownSpeed(def, 'char_x', 'p_a'), 4);
  assert.throws(() => thrownSpeed(def, 'char_x', 'p_b'), /char_x: no flying p_b/);
  assert.throws(() => thrownSpeed(null, 'char_x', 'p_a'), /char_x/);
});

for (const [charId, kit, key, speed, rec] of CASES) {
  test(`${charId}: the thrown ${key} is in its record at ${speed}, and the kit refuses a record without it`, () => {
    const r = rec();
    assert.ok(r, `${charId}: record`);
    const t = r.shot?.throws?.find((x) => x?.key === key);
    assert.equal(t?.speed, speed, `${key} \`_speed\` in shot.throws`);
    assert.throws(() => kit[charId]({}, {}, { shot: { throws: [] } }), new RegExp(`${charId}: no flying ${key}`));
  });
}
