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
import { shotEnds } from '../shared/shotFlight.js';
import { shotEnd } from '../server/sim/ai.js';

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

describe('丰川祥子 notes: where they leave and what they trace (docs/rules/sim.md 「투사체의 출발·도착 점」)', () => {
  const field = (sk, pos, { organ = false } = {}) => {
    const h = makeBattle({ seed: 5, timeLimit: 60, autoFinish: false, captureNoisy: true, defs: { enemies: { enemy_post: POST } },
      flags: { dpPerSec: 0, dpMax: 999 }, units: [op({ sk })] });
    h.step();
    const u = h.unit(1);
    if (organ) { u.mem.timbre = 'organ'; u.mem.applyTimbre(); }
    const e = h.spawn('enemy_post', { pos });
    const notes = new Map();
    const fx0 = h.b.fx.bind(h.b);
    h.b.fx = (k, p) => { if (k === 'oblvnsNote') notes.set(p.n, [...(notes.get(p.n) ?? []), { ...p, at: h.b.time }]); return fx0(k, p); };
    return { h, u, e, notes };
  };

  test('a note is born at her muzzle and ends on its target\'s hit point', () => {
    const { h, u, e, notes } = field(0, [10, 6]);
    h.runUntil(() => [...notes.values()].some((n) => n.at(-1).e === 'hit' && n[0].m === 'base'), 10);
    const n = [...notes.values()].find((x) => x.at(-1).e === 'hit' && x[0].m === 'base');
    const { from, to } = shotEnds(u.def.shot.base, shotEnd(u), shotEnd(e));
    assert.ok(from[0] > 0.1 && from[1] > 0.1, `her muzzle is off her root: ${from}`);
    assert.ok(Math.hypot(n[0].x - u.x - from[0], n[0].y - u.y - from[1]) < 1e-9, `born at the muzzle (${n[0].x}, ${n[0].y})`);
    const end = n.at(-1);
    assert.ok(Math.hypot(end.x - e.x - to[0], end.y - e.y - to[1]) <= 0.1, `reached the hit point (${end.x}, ${end.y})`);
    assert.equal(h.b.errors.length, 0);
  });

  test('the controller looks every `_tickTime`: a note free for 0.1 s starts tracing at its second look, 0.4 s on', () => {
    const { h, notes } = field(0, [10, 6]);
    h.runUntil(() => [...notes.values()].some((n) => n.some((x) => x.e === 'track')), 10);
    const n = [...notes.values()].find((x) => x.some((y) => y.e === 'track'));
    const t = n.find((x) => x.e === 'track').at - n[0].at;
    assert.ok(t >= 0.4 - 1e-6 && t <= 0.4 + 2.5 / 30, `traces ${t.toFixed(3)} s after its birth`);
  });

  // a note kept at full speed in a turn circles a target nearer than its turning circle for good (0.4 tiles for the organ's)
  test('S2 organ notes land on an enemy right beside her', () => {
    for (const pos of [[10, 4.5], [10, 5], [10.4, 4.3]]) {
      const { h, notes } = field(1, pos, { organ: true });
      h.run(12);
      const organ = [...notes.values()].filter((n) => n[0].m === 'organ' && n[0].at < 5);
      assert.ok(organ.length >= 2, `${organ.length} organ notes`);
      for (const n of organ) assert.equal(n.at(-1).e, 'hit', `${pos}: note ${n[0].n} ends ${n.at(-1).e}`);
    }
  });
});

describe('丰川祥子 S2 满月的舞会: a toggle the automatic operations cast once a deployment (docs/rules/diy.md 「사키코 S2」)', () => {
  const field = (pos = [10, 6]) => {
    const h = makeBattle({ seed: 5, timeLimit: 400, autoFinish: false, captureNoisy: true, defs: { enemies: { enemy_post: POST } },
      flags: { dpPerSec: 0, dpMax: 999 }, units: [op({ sk: 1 })] });
    h.step();
    const u = h.unit(1);
    const e = h.spawn('enemy_post', { pos });
    return { h, u, e, casts: () => h.hooksOf('skillToggle').filter((x) => x.unit === u).length };
  };
  const timbre = (u) => u.buffs.filter((b) => b.key === 'oblvns:timbre').map((b) => b.mods);

  test('her SP fills again after the cast and stays full: no second cast, no skill running', () => {
    const { h, u, casts } = field();
    const bb = u.skill.bb;
    assert.deepEqual(timbre(u), [{ atkPct: bb['attack@atk'] }]);
    h.run(60);
    assert.equal(casts(), 1);
    assert.equal(u.form, 'organ');
    assert.deepEqual(timbre(u), [{ aspd: bb['attack@attack_speed'] }]);
    assert.equal(u.profile.dmgType, 'arts');
    assert.ok(u.skill.ready && !u.skill.active && u.skill.sp === u.skill.spCost, `SP ${u.skill.sp}/${u.skill.spCost}`);
    assert.equal(h.b.errors.length, 0, h.b.errors[0]?.error?.message);
  });

  test('a redeployment is a new character: the piano again with its ATK, then one more cast', () => {
    const { h, u, casts } = field();
    h.runUntil(() => casts() === 1, 30);
    h.run(1);
    h.b.retreat(u, { reason: 'retreat' });
    h.run(1);
    assert.ok(h.b.redeploy(u), 'redeployed');
    assert.equal(u.mem.timbre, 'piano');
    assert.equal(u.form, null);
    h.step();
    assert.deepEqual(timbre(u), [{ atkPct: u.skill.bb['attack@atk'] }]);
    assert.equal(u.profile.dmgType, 'phys');
    h.run(40);
    assert.equal(casts(), 2);
    assert.equal(u.form, 'organ');
    assert.deepEqual(timbre(u), [{ aspd: u.skill.bb['attack@attack_speed'] }]);
  });

  test('a cast from another operator\'s buff (TriggerSkill) does not ask the toggle: back to the piano, and the automatic cast follows', () => {
    const { h, u, casts } = field();
    h.runUntil(() => casts() === 1 && u.skill.ready, 40);
    assert.ok(u.skill.activate('tocka'));
    assert.ok(h.runUntil(() => casts() === 2, 1), 'its begin clip played');
    assert.equal(u.mem.timbre, 'piano');
    assert.ok(h.runUntil(() => casts() === 3, 40), 'switched on again');
    assert.equal(u.mem.timbre, 'organ');
  });

  test('a cast that sets the Fever off keeps the piano, in the Fever and after it', () => {
    const { h, u, e, casts } = field();
    for (let i = 0; i < 200; i++) h.b.dealDamage(u, e, { amount: 1, type: 'true' });   // the gauge: +3 each, 450 full
    assert.ok(h.runUntil(() => casts() === 1, 30));
    h.run(40);
    assert.equal(h.eventsOf('fx').filter((x) => x[1] === 'sunBurst').length, 1, 'the Fever began with the cast');
    assert.equal(casts(), 1, 'toggled: no cast in the Fever, none after it');
    assert.equal(u.mem.timbre, 'piano');
    assert.equal(u.form ?? null, null);
  });

  test('LOR-Y stage 2+: S2 equipped always counts as 技能期间 — her notes are not cut to 80 %', () => {
    const { h, u } = field();
    h.b.addBuff(u, { key: 'test:pen', duration: Infinity, mods: { defIgnorePct: 1, resIgnorePct: 1 } });
    h.step();
    const atk = u.s.atk;
    assert.ok(h.runUntil(() => h.hooksOf('damaged').some((x) => x.source === u), 20));
    const hit = h.hooksOf('damaged').find((x) => x.source === u);
    assert.ok(Math.abs(hit.amount - atk) <= 1, `${hit.amount} = her whole ATK ${atk}`);
  });
});

describe('丰川祥子 S2 through the real match path', () => {
  test('m04: one cast in the whole battle, the organ to its end, the bar full again', async () => {
    const { createBattleFromSpec } = await import('../server/sim/spec.js');
    const { specOf } = await import('./match/harness.js');
    const { pickField } = await import('./helpers/diyPickMatch.js');
    const { m, ps } = pickField(pickOf(false, 1), { slot: 'chess_char_6_diy1_a', tile: [10, 7], round: 3 });
    const b = createBattleFromSpec(JSON.parse(JSON.stringify(specOf(m, ps))), m.ds);
    b.start();
    const u = b.allyUnits.find((x) => x.kind === 'op');
    assert.equal(u.def.charId, CHAR);
    let casts = 0, full = 0;
    const forms = new Set();
    b.on('skillToggle', (c) => { if (c.unit === u) casts++; });
    while (!b.finished && b.time < 200) {
      b.step();
      if (casts && u.alive && u.skill.ready) { full++; forms.add(u.form); }
    }
    assert.equal(casts, 1);
    assert.ok(full > 30, `a full bar for ${full} ticks without a cast`);
    assert.deepEqual([...forms], ['organ']);
    assert.equal(b.errors.length, 0, b.errors[0]?.error?.message);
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
