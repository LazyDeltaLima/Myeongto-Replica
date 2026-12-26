// test/local-patch-diy-oblvns.test.js — 丰川祥子 (char_4182_oblvns) 선발 kit (server/sim/content/kits/ops/op-oblvns.js):
// her normal-attack notes hit with the ATK at the shot. Every attack ability of her charpack (all 24) has RangedAttack
// `_useCachedAtkOnly` 1 (EN client, 2026-10-10 check); the kit marks the engine projectile it takes over with
// `projectile.cachedAtk` and ai.js resolveHit uses it. Until then the note read her ATK when it arrived.

import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import { makeBattle, enemyRec } from './helpers/battleHarness.js';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const BACKUPS = JSON.parse(readFileSync(path.join(ROOT, 'data/backups.json'), 'utf8'));
const CHAR = 'char_4182_oblvns';
const pickOf = (elite, sk) => ({ charId: CHAR, skillIndex: sk, uniEquipId: elite ? 'uniequip_002_oblvns' : null });
const op = ({ tier = 6, elite = true, sk = 0, row = 10, col = 4, ...rest } = {}) => ({ diy: { slot: tier, ...pickOf(elite, sk) }, elite, row, col, uid: 1, ...rest });
const POST = enemyRec({ key: 'enemy_post', hp: 1e9, speed: 0, mass: 0 });
const BOOST = { key: 'test:atk', duration: Infinity, mods: { atkPct: 1, atkScaleMul: 2 } };

/**
 * The damage of her first normal attack (its attackId) — `boost`: right after the shot, while the note flies, her ATK
 * doubles and her 攻击倍率 multiplier doubles (a buff).
 */
const firstAttack = (boost) => {
  const h = makeBattle({ seed: 5, timeLimit: 60, autoFinish: false, captureNoisy: true, defs: { enemies: { enemy_post: POST } },
    flags: { dpPerSec: 0, dpMax: 999 }, units: [op({ sk: 0 })] });
  h.step();
  const u = h.unit(1);
  h.spawn('enemy_post', { pos: [10, 6] });
  let id = null;
  h.b.on('attack', (c) => { if (c.attacker === u && c.targets.length && id == null) id = h.b._attackSeq; });
  for (let i = 0; i < 300 && id == null; i++) h.step();
  assert.ok(id != null, 'she attacked the post');
  const atkAtShot = u.s.atk;
  assert.ok(u.mem.noteList?.length, 'the attack flies as a note');
  if (boost) {
    h.b.addBuff(u, BOOST);
    h.step();
    assert.ok(u.s.atk > atkAtShot * 1.5, `her ATK doubled while the note flies (${atkAtShot} → ${u.s.atk})`);
  }
  const t0 = h.b.time;
  h.runUntil(() => h.hooksOf('damaged').some((x) => x.source === u && x.dmg?.attackId === id), 5);
  const hits = h.hooksOf('damaged').filter((x) => x.source === u && x.dmg?.attackId === id);
  assert.ok(hits.length, 'the note landed');
  assert.ok(h.b.time - t0 > 0.2, 'after a flight');
  assert.equal(h.b.errors.length, 0, h.b.errors[0]?.error?.message);
  return hits.reduce((a, x) => a + x.amount, 0);
};

describe('丰川祥子 notes: the ATK at the shot (client RangedAttack `_useCachedAtkOnly` 1)', () => {
  test('a normal-attack note that lands after an ATK / 攻击倍率 buff hits as hard as without it', () => {
    const plain = firstAttack(false), boosted = firstAttack(true);
    assert.ok(plain > 0);
    assert.ok(Math.abs(boosted - plain) < 1e-6, `the same damage (${plain} vs ${boosted}) — before: about 4× with the buff`);
  });

  test('other ranged attacks still hit with the ATK at impact (no cachedAtk on their projectile)', async () => {
    const { resolveHit } = await import('../server/sim/ai.js');
    const h = makeBattle({ seed: 5, timeLimit: 60, autoFinish: false, captureNoisy: true, defs: { enemies: { enemy_post: POST } },
      flags: { dpPerSec: 0, dpMax: 999 }, units: [op({ sk: 0 })] });
    h.step();
    const u = h.unit(1);
    const e = h.spawn('enemy_post', { pos: [10, 6] });
    const prof = { atkScale: 1, dmgType: 'arts' };
    const hp0 = e.hp;
    resolveHit(h.b, u, prof, e, { attackId: 1 }, e.x, e.y);
    const now = hp0 - e.hp;
    resolveHit(h.b, u, prof, e, { attackId: 2, cachedAtk: { atk: u.s.atk / 2, atkScaleMul: u.s.atkScaleMul } }, e.x, e.y);
    const half = hp0 - now - e.hp;
    assert.ok(now > 0 && Math.abs(half - now / 2) < now * 0.02, `cachedAtk halves it (${now} → ${half})`);
  });
});

describe('丰川祥子 through the real match path (seats[].diy → Match board → battleInput → BattleSpec → createBattleFromSpec)', () => {
  test('m04: her first note deals the same damage when her ATK doubles while it flies; no errors', async () => {
    const T6 = 'chess_char_6_diy1_a';
    const { specOf } = await import('./match/harness.js');
    const { createBattleFromSpec } = await import('../server/sim/spec.js');
    assert.ok(BACKUPS.units[CHAR], 'her data');
    const { pickField } = await import('./helpers/diyPickMatch.js');
    const { m, ps } = pickField(pickOf(false, 1), { slot: T6, tile: [10, 7], round: 3 });
    const spec = JSON.stringify(specOf(m, ps));
    // the first of her attacks whose note lands (an earlier note can lose its target): found in a plain run, then the
    // same battle again with her ATK / 攻击倍率 doubled right after that shot
    const run = (want) => {
      const b = createBattleFromSpec(JSON.parse(spec), m.ds);
      b.start();
      const u = b.allyUnits.find((x) => x.kind === 'op');
      assert.equal(u.def.charId, CHAR);
      const dealt = new Map();
      let fired = false, boosted = false;
      b.on('attack', (c) => { if (c.attacker === u && c.targets.length && b._attackSeq === want) fired = true; });
      b.on('damaged', (c) => { if (c.source === u && c.dmg?.attackId) dealt.set(c.dmg.attackId, (dealt.get(c.dmg.attackId) || 0) + c.amount); });
      while (!b.finished && b.time < 60 && !(want == null ? dealt.size : dealt.has(want))) {
        b.step();
        if (fired && !boosted) { b.addBuff(u, BOOST); boosted = true; }
      }
      assert.equal(b.errors.length, 0, b.errors[0]?.error?.message);
      if (want != null) assert.ok(boosted && u.s.atk > 0, 'boosted after the shot');
      return [...dealt][0];
    };
    const [id, plain] = run(null);
    assert.ok(id && plain > 0, 'one of her notes landed');
    const [id2, boosted] = run(id);
    assert.equal(id2, id);
    assert.ok(Math.abs(boosted - plain) < 1e-6, `the same damage (${plain} vs ${boosted})`);
    m.dispose?.();
  });
});

describe('丰川祥子 S1 through the real match path: note 1 leaves counter-clockwise of her facing', () => {
  // the client's LitePhysicsUtil.Rotate about (0,0,−1): the first, 1.0× note (a = −13.125°) turns to the left of
  // her facing (maintainer decision 2026-10-11, [추정: battle world y = screen up]; until then the fan was mirrored)
  test('m04, facing RIGHT: the S1 notes 1…8 go from +13.125° (up, her left) to −13.125° in 3.75° steps', async () => {
    const T6 = 'chess_char_6_diy1_a';
    const { specOf, battleOf } = await import('./match/harness.js');
    const { pickField } = await import('./helpers/diyPickMatch.js');
    const { m, ps } = pickField(pickOf(false, 0), { slot: T6, tile: [10, 7], round: 3 });
    const spec = specOf(m, ps);
    const b = battleOf(m, spec);
    b.start();
    const u = b.allyUnits.find((x) => x.kind === 'op');
    assert.equal(u.def.charId, CHAR);
    assert.equal(u.dir, 'RIGHT');
    const born = [];
    while (!b.finished && b.time < 90 && born.length < 8) {
      b.step();
      for (const e of b.drainEvents()) if (e[0] === 'fx' && e[1] === 'oblvnsNote' && e[4]?.id === u.id && e[4].e === 'born' && e[4].m === 's1') born.push(e[4]);
    }
    assert.equal(b.errors.length, 0, b.errors[0]?.error?.message);
    assert.ok(born.length >= 8, `her S1 cast (${born.length} notes)`);
    for (const n of born.slice(0, 8)) {
      const want = 15 * (1 - 2 * ((2 * (n.i - 1) + 1) / 16));   // facing RIGHT = 0°, + = counter-clockwise (up on screen)
      assert.ok(Math.abs(n.a - want) <= 0.5 + 1e-9, `note ${n.i}: ${n.a}° ≈ ${want}°`);
    }
    assert.ok(born[0].i === 1 && born[0].a > 12, `note 1 first, to her left (${born[0].a}°)`);
    m.dispose?.();
  });
});
