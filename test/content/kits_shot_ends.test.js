// test/content/kits_shot_ends.test.js — a kit's own projectile from the operator flies from her muzzle to the target's hit
// point, as her attack's shot does (docs/rules/sim.md 「투사체의 출발·도착 점」 비행): a `battle.addProjectile` that leaves
// the unit itself (`from: unit`) at a unit carries the `ends` of its shot record (shared/tier1.js shotPath →
// shared/shotFlight.js shotEnds), not a hand speed from the unit's spot. The exceptions say why.

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';

const DIR = new URL('../../server/sim/content/kits/ops/', import.meta.url);

/** file → why its shot from the unit has no `ends` yet (its projectile is not in the shot record: data/*.json `shot.skills`). */
const NO_RECORD = Object.freeze({
  'op-tocka.js': "S2's projectile_chr_tocka_s2 is fired by its trigger buff, not the skill ability tools/build-data.mjs opShot reads",
  'op-logos.js': "T1's projectile_chr_logos_t is a talent's: no talent projectile in the shot record",
  'op-ironmn.js': "the crab device's projectile_chr_ironmn_pile3 is a summon's skill: no token shot record",
});

test('kit projectiles from the operator carry the muzzle → hit point ends (shotPath)', () => {
  const missing = [], seen = [];
  for (const f of readdirSync(DIR).filter((n) => n.endsWith('.js'))) {
    const s = readFileSync(new URL(f, DIR), 'utf8');
    for (let i = s.indexOf('addProjectile('); i >= 0; i = s.indexOf('addProjectile(', i + 1)) {
      // the call's options up to its first callback: where it leaves, what it flies at, at what speed
      const head = s.slice(i, s.indexOf('on', s.indexOf('{', i) + 1) > 0 ? Math.min(s.length, i + 400) : i + 400);
      const opts = head.slice(0, head.search(/\bon[A-Z]\w*\s*[:(]/) > 0 ? head.search(/\bon[A-Z]\w*\s*[:(]/) : head.length);
      if (!/\bfrom: unit\b/.test(opts) || !/\btarget\b/.test(opts) || !/\bspeed\b/.test(opts)) continue;
      seen.push(f);
      if (!/\bends\b/.test(opts) && !NO_RECORD[f]) missing.push(`${f}: ${opts.split('\n')[0].trim()}`);
    }
  }
  assert.deepEqual(missing, [], 'a kit projectile from the operator without `ends` — fly it through shared/tier1.js shotPath with its '
    + 'shot record (docs/rules/sim.md 「투사체의 출발·도착 점」), or list why it has none');
  for (const f of ['op-meteo.js', 'op-cqbw.js', 'op-greyy2.js', 'op-snhunt.js', 'op-slchan.js', ...Object.keys(NO_RECORD)]) {
    assert.ok(seen.includes(f), `${f}: its projectile from the operator was found (the sweep ran)`);
  }
});
