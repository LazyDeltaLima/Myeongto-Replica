// test/content/op_bdhkgt.test.js — 지에윈 (char_4078_bdhkgt; kit ops/op-bdhkgt.js): a tier-2 piece the 规程 update of 2026-12-02 adds,
// written before its tables (tools/build-data.mjs PRE_TABLE_PIECES), its chess chess_char_2_24_a|b since: both forms, both skills,
// the talent, ART-Y, and the real match path with each skill chosen in 干员调配.
// Run: node --test test/content/op_bdhkgt.test.js

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { ACT3, ACT3_ON_BASE_FIELD, field, done, cast, pieceRec } from '../helpers/seasonPieces.js';
import { enemyRec } from '../helpers/battleHarness.js';
import { legalTileFor, makeMatch } from '../match/harness.js';
import { checkLoadout } from '../../shared/protocol.js';

const CHAR = 'char_4078_bdhkgt';
const A = 'chess_char_2_24_a', B = 'chess_char_2_24_b';
const FORMS = [A, B];
// the disc's AdvancedMovement `_speed` 11, which the kit reads from the record (tools/build-data.mjs opShot `throws`)
const DISC_SPEED = ACT3.chess[A].shot.throws[1].speed;
const S2_PRE_DELAY = ACT3.chess[A].skills[1].cast.pre;
const S1 = 'skchr_bdhkgt_1', S2 = 'skchr_bdhkgt_2';
const near = (a, b, m, e = 1e-6) => assert.ok(Math.abs(a - b) < e * Math.max(1, Math.abs(b)), `${m}: ${a} vs ${b}`);
const bbOf = (id, sk) => pieceRec(id, sk === S1 ? 0 : 1).skills.find((s) => s.skillId === sk).bb;
const ENEMIES = { bare: enemyRec({ key: 'bare', hp: 1e9, speed: 0, mass: 0, def: 0 }), armoured: enemyRec({ key: 'armoured', hp: 1e9, speed: 0, mass: 0, def: 300 }) };
const discHits = (h, e) => h.hooksOf('damaged').filter((c) => c.target === e && c.dmg?.tags?.includes('bdhkgt:disc'));

test('the chess: tier 2 at (E1 Lv60 rank 4 / E2 Lv55 rank 7 with ART-Y), both skills', () => {
  assert.equal(ACT3.backups.units[CHAR]?.preTable, undefined, 'the tables list her: no pre-table unit (tools/build-data.mjs PRE_TABLE_PIECES)');
  assert.equal(ACT3.backups.diy.ownedPool.includes(CHAR), false, 'no 自选 pick');
  const a = ACT3.chess[A], b = ACT3.chess[B];
  for (const r of [a, b]) assert.equal(r.charId, CHAR);
  assert.equal(a.tier, 2);
  assert.deepEqual(a.bonds, ['yanShip', 'preciShip']);
  assert.deepEqual(a.status, { phase: 1, level: 60, skillLevel: 4, equipLevel: 0 });
  assert.deepEqual(b.status, { phase: 2, level: 55, skillLevel: 7, equipLevel: 1 });
  assert.equal(b.module.id, 'uniequip_002_bdhkgt');
  assert.equal(b.trait.bb.def_penetrate_fixed, 100);
  for (const r of [a, b]) assert.deepEqual(r.skills.map((s) => s.skillId), [S1, S2]);
});

test('S1: ATK +atk and ASPD +attack_speed for its time', () => {
  for (const id of FORMS) {
    const b = bbOf(id, S1);
    const { h, u } = field(id, { skill: 0 });
    const atk0 = u.s.atk, aspd0 = u.s.aspd, t1 = pieceRec(id).talents[0].bb.atk;   // (T1 on: her first deployment)
    cast(u);
    h.step();
    near(u.s.atk / atk0, (1 + t1 + b.atk) / (1 + t1), `${id}: ATK`, 1e-3);
    near(u.s.aspd - aspd0, b.attack_speed, `${id}: ASPD`, 1e-3);
    h.run(31);
    assert.equal(u.skill.active, false, `${id}: over`);
    done(h);
  }
});

test('S2: the disc flies 3 tiles ahead hitting every enemy around it on its way and there each 1 s (atk_scale physical, slowed) while she does not attack; the skill ends with it', () => {
  for (const id of FORMS) {
    const b = bbOf(id, S2);
    const { h, u } = field(id, { skill: 1, dir: 'RIGHT', enemies: ENEMIES });
    const on = h.spawn('bare', { pos: [10, 7] });          // the disc's tile
    const edge = h.spawn('bare', { pos: [11, 7] });        // 1 tile off: inside projectile_range 1.3
    const path = h.spawn('bare', { pos: [10, 5] });        // on its way, 2 tiles short of its tile
    const out = h.spawn('bare', { pos: [12, 6] });         // 2 rows off its way and its tile
    assert.ok(h.b.grid.inRect(12, 6), 'the off-path enemy stands on the field');
    const t0 = h.b.time;
    cast(u);
    const atk = u.s.atk;
    // the circle is sized from projectile_range when the disc is made and hits from the throw (no _hitAfterReached): docs/rules/diy.md 「규정 12-02 지에윈」
    h.runUntil(() => discHits(h, path).length > 0, 3);
    assert.ok(h.b.time - t0 < S2_PRE_DELAY + 3 / DISC_SPEED - 0.05, `${id}: the one on its way is hit in flight, before it lands`);
    h.runUntil(() => discHits(h, on).length > 0, 3);
    near(h.b.time - t0, S2_PRE_DELAY + (3 - b.projectile_range) / DISC_SPEED, `${id}: its tile once the flying circle reaches it`, 0.1);   // (each wait ends on a tick)
    near(discHits(h, on)[0].amount, atk * b.atk_scale, `${id}: atk_scale × ATK physical`, 1e-3);
    h.run(0.3);
    assert.ok(discHits(h, edge).length === 1, `${id}: the one beside it too`);
    const slow = on.buffs.find((x) => x.key === 'bdhkgt_s_2');
    assert.ok(slow, `${id}: slowed`);
    near(slow.mods.moveMul, 1 + b.move_speed, `${id}: move speed`);
    const swings = h.hooksOf('damaged').filter((c) => c.source === u && !c.dmg?.tags?.includes('bdhkgt:disc')).length;
    h.run(4.7);
    assert.equal(discHits(h, on).length, 5, `${id}: again 31 turns after the last (_keepAlreadyHitTime 1 s)`);   // (0.3 + 4.7 s: turns 0, 31, 62, 93, 124)
    assert.equal(discHits(h, out).length, 0, `${id}: not the one outside`);
    assert.equal(h.hooksOf('damaged').filter((c) => c.source === u && !c.dmg?.tags?.includes('bdhkgt:disc')).length, swings, `${id}: no attack meanwhile`);
    assert.ok(u.skill.active, `${id}: still on`);
    h.run(b.projectile_delay_time - 5 + 0.2);
    assert.equal(u.skill.active, false, `${id}: over as the disc goes`);
    near(discHits(h, on).length, b.projectile_delay_time, `${id}: one hit a second of its whole stay — not cut by the disc's 10 s _lifeTime (EnsureLifeTime on arrival): docs/rules/diy.md 「규정 12-02 지에윈」`, 0.1);
    const n = discHits(h, on).length;
    h.run(3);
    assert.equal(discHits(h, on).length, n, `${id}: no disc left`);
    done(h);
  }
});

test('S2 by the field edge: the disc takes the farthest tile ahead within the field (FIXED_DIST_IN_FRONT_LINE_FALLBACK_FARTHEST)', () => {
  const probe = field(A, { skill: 1 });
  let last = 4;
  while (probe.h.b.grid.inRect(10, last + 1)) last++;
  const { h, u } = field(A, { skill: 1, dir: 'RIGHT', col: last - 1, enemies: ENEMIES });
  const edge = h.spawn('bare', { pos: [10, last] });
  cast(u);
  h.runUntil(() => discHits(h, edge).length > 0, 3);
  assert.equal(discHits(h, edge).length, 1, 'on the last tile ahead');
  done(h);
});

test('T1: ATK +atk on her first deployment only', () => {
  for (const id of FORMS) {
    const t = pieceRec(id).talents[0].bb;
    const { h, u } = field(id, { skill: 0 });
    const buff = u.buffs.find((x) => x.key === 'bdhkgt_t_1');
    assert.ok(buff, `${id}: on`);
    near(buff.mods.atkPct, t.atk, `${id}: atk`);
    h.b.dealDamage(null, u, { amount: 1e9, type: 'true' });
    h.runUntil(() => !u.alive, 2);
    assert.ok(h.b.redeploy(u, { free: true }), `${id}: back`);
    assert.ok(!u.buffs.some((x) => x.key === 'bdhkgt_t_1'), `${id}: not on the second`);
    done(h);
  }
});

test('ART-Y (elite): her damage ignores def_penetrate_fixed DEF; the normal form none', () => {
  for (const [id, pen] of [[A, 0], [B, 100]]) {
    const { h, u } = field(id, { skill: 1, dir: 'RIGHT', enemies: ENEMIES });
    const e = h.spawn('armoured', { pos: [10, 7] });
    cast(u);
    const atk = u.s.atk, scale = bbOf(id, S2).atk_scale;
    h.runUntil(() => discHits(h, e).length > 0, 3);
    near(discHits(h, e)[0].amount, atk * scale - (300 - pen), `${id}: DEF ignored`, 1e-3);
    done(h);
  }
});

test('real match path: a 规程 match buys, places and fights her piece with each skill chosen in 干员调配 — no handler error', async () => {
  const { buildBattleSpec, createBattleFromSpec } = await import('../../server/sim/spec.js');
  const data = ACT3_ON_BASE_FIELD;
  for (const skill of [0, 1]) {
    const loadout = checkLoadout({ [A]: { skill } }, (id) => data.chess[id]).loadout;
    const seats = [{ seat: 0, playerId: 'p_0', name: 'P0', isBot: false, connected: true, loadout }];
    const h = makeMatch({ mode: 'solo', difficulty: 'NORMAL', seats, seed: 5, data, season: 'act3autochess' }).start();
    h.toPrep(3, { band: 'band_amiya' });
    const m = h.m, ps = h.ps('p_0');
    for (const p of [...ps.board.values(), ...ps.hand.filter(Boolean)]) if (p.kind === 'chess') ps.returnCopies(p);
    ps.board.clear(); ps.hand.fill(null); ps.recompute();
    const piece = ps.acquireChess(A, { source: 'buy' });
    const [row, col] = legalTileFor(m, ps, A, new Set());
    assert.equal(m.handle('p_0', { t: 'g.move', uid: piece.uid, to: { area: 'board', row, col }, dir: 'RIGHT' }).ok, true);
    const spec = buildBattleSpec({ ...m._normalOpts(ps), battleId: 'n1', fieldId: 'n:p_0', kind: 'normal', content: m.battleContent });
    const bt = createBattleFromSpec(JSON.parse(JSON.stringify(spec)), m.ds);
    for (let i = 0; i < 2400; i++) bt.step();
    const u = bt.allyUnits.find((x) => x.kind === 'op' && x.defId === A);
    assert.ok(u, 'on the field');
    assert.equal(u.def.charId, CHAR);
    assert.equal(u.skill?.id, skill ? S2 : S1);
    assert.deepEqual(bt.errors, [], 'no handler error');
    m.dispose?.();
  }
});

test('S2: the disc\'s record — its timed skill\'s own projectile (shot.throws), not the mode\'s attack — in both forms', () => {
  for (const id of FORMS) {
    const t = ACT3.chess[id].shot.throws;
    assert.equal(t[0], null, `${id}: S1 throws nothing of its own`);
    assert.deepEqual([t[1].key, t[1].move, t[1].speed, t[1].height], ['projectile_chr_bdhkgt_s2', 'TRACE_TARGET_WITH_SPEED', 11, undefined],
      `${id}: projectile_chr_bdhkgt_s2 AdvancedMovement \`_speed\` 11, no lob`);
  }
});
