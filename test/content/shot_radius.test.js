// The radius of a projectile's circle as it is made (server/sim/projectiles.js shotRadius, read by tier1.js shotCollider and
// professions.js resolveProfile): a circle its hit behaviour loads (the record's `load`, op_projectiles.py collider_radii) takes
// the blackboard's projectile_range — docs/rules/diy.md 「투사체 원의 반경」.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { shotRadius } from '../../server/sim/projectiles.js';
import { shotCollider } from '../../server/sim/content/kits/shared/tier1.js';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const read = (/** @type {string} */ f) => JSON.parse(fs.readFileSync(path.join(ROOT, f), 'utf8'));
const PROJ = /** @type {Record<string, { radius?: number, load?: string }>} */ (read('tools/assets/local-op-projectiles.json').projectiles);
const UNITS = read('data/backups.json').units;
const KITS = path.join(ROOT, 'server/sim/content/kits/ops');

test('shotRadius: a loaded circle takes projectile_range (1 without it) — × its radius when it scales, alone when fixed', () => {
  const gd = { key: 'projectile_chr_gdglow_funnel_s12_3', ...PROJ.projectile_chr_gdglow_funnel_s12_3 };
  assert.deepEqual([gd.radius, gd.load], [1.1, 'set'], '澄闪 信标的愤怒 blast: a fixed 1.1 circle its hit behaviour loads');
  assert.equal(shotRadius(gd, null), 1, 'no blackboard key → 1 (the prefab 1.1 is not used)');
  const anchor = { key: 'projectile_chr_ulpia_s3', ...PROJ.projectile_chr_ulpia_s3 };
  assert.equal(anchor.load, 'scale');
  assert.equal(shotRadius(anchor, { projectile_range: 1.8 }), 1.8 * Number(anchor.radius));
  const pith = { key: 'projectile_char_accast_skill', ...PROJ.projectile_char_accast_skill };
  assert.deepEqual([pith.radius, pith.load], [1.3, 'set']);
  assert.equal(shotRadius(pith, { 'attack@projectile_range': 1.5 }, 'attack@'), 1.5);
  assert.equal(shotRadius(pith, { projectile_range: 1.5 }, 'attack@'), 1, 'the prefix decides which key it reads');
  const rosmon = { key: 'projectile_chr_rosmon_A', ...PROJ.projectile_chr_rosmon_A };
  assert.equal(rosmon.load, undefined, '迷迭香 normal attack: no hit behaviour loads it');
  assert.equal(shotRadius(rosmon, { 'attack@projectile_range': 2 }, 'attack@'), rosmon.radius);
  assert.throws(() => shotRadius(pith, { 'attack@projectile_range': 'x-4' }, 'attack@'), /range id/);
  assert.throws(() => shotRadius({ key: 'k', radius: 1, load: 'grow' }, null), /unknown circle load/);
});

test('shotCollider: a loaded record needs the blackboard its projectile carries', () => {
  // a kit def is the normalised chess record; shotCollider reads only charId and raw.shot
  const def = /** @type {Parameters<typeof shotCollider>[0]} */ (/** @type {unknown} */ ({ charId: 'char_377_gdglow', raw: { shot: UNITS.char_377_gdglow.shot } }));
  assert.throws(() => shotCollider(def, 'projectile_chr_gdglow_funnel_s3_4'), /pass shotCollider the blackboard/);
  assert.equal(shotCollider(def, 'projectile_chr_gdglow_funnel_s3_4', null).radius, 1);
});

/**
 * Kits that name a loaded projectile and size its circle without shotCollider, and why that is the official radius.
 * @type {Record<string, string>}
 */
const OWN_RADIUS = {
  'op-bdhkgt.js': 'S2 disc projectile_chr_bdhkgt_s2: a fixed circle, so its radius is S2\'s projectile_range, which the kit reads',
  'op-narant.js': 'S2 projectile_chr_narant_s2: a fixed circle, so its radius is S2\'s attack@projectile_range, which the kit reads',
};

test('every kit naming a projectile whose circle is loaded sizes it through shotCollider (or says why not)', () => {
  /** @type {string[]} */
  const bad = [];
  const checked = new Set();
  for (const f of fs.readdirSync(KITS)) {
    const src = fs.readFileSync(path.join(KITS, f), 'utf8');
    const keys = [...new Set([...src.matchAll(/['`](projectile_[a-z0-9_]+)['`]/g)].map((m) => m[1]))].filter((k) => PROJ[k]?.load);
    if (!keys.length) continue;
    checked.add(f);
    if (!src.includes('shotCollider(') && !OWN_RADIUS[f]) bad.push(`${f}: ${keys.join(', ')}`);
  }
  assert.ok(checked.has('op-gdglow.js') && checked.has('standin-accast.js'), 'the sweep reached the known kits');
  for (const f of Object.keys(OWN_RADIUS)) assert.ok(checked.has(f), `${f} is listed but names no loaded projectile: drop it`);
  assert.deepEqual(bad, [], 'these kits name a projectile whose hit behaviour resizes its circle from the blackboard but do not read it through shotCollider (docs/rules/diy.md 「투사체 원의 반경」)');
});
