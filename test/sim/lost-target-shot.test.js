// An attack whose target is gone at the strike still fires at the spot that target stood on as the swing began, when its
// ability says so (docs/rules/sim.md 「일반 공격 타이밍」 「대상 없는 타격의 투사체」): `RangedAttack.DoCastOnTargets` with
// `_allowNoTarget` + `_emitToInputPosWhenTargetIsInvalid` (data `attackAnim…toPos`, server/sim/ai.js shootAt).
// Run: node --test test/sim/lost-target-shot.test.js

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { makeBattle, enemyRec, checkInvariants } from '../helpers/battleHarness.js';
import { AudioManager } from '../../public/js/audio.js';

const RULE = 'docs/rules/sim.md 「일반 공격 타이밍」 「대상 없는 타격의 투사체」';
const load = (f) => JSON.parse(readFileSync(new URL(`../../data/${f}.json`, import.meta.url), 'utf8'));
const CHESS = load('chess');
const dummy = enemyRec({ key: 'dummy', hp: 1e9, atk: 0, speed: 0 });

/**
 * `charId` (a board piece, else its 自选 form) `col` − 5 tiles from its target, a second enemy 0.6 beside that one; in the middle of a
 * swing (of its running skill with `cast`) the target dies. Returns what came of it by its strike.
 */
function lost(charId, { skillIndex = 0, cast = false, col = 7 } = {}) {
  const c = Object.values(CHESS).find((x) => x.charId === charId && x.isGolden) ?? Object.values(CHESS).find((x) => x.charId === charId);
  const entry = c ? { chessId: c.chessId, skillIndex } : { diy: { slot: 'chess_char_5_diy1_a', charId, skillIndex } };
  const h = makeBattle({ autoFinish: false, timeLimit: 900, defs: { enemies: { dummy } }, flags: { dpPerSec: 0, dpMax: 999 }, units: [{ uid: 1, ...entry, row: 10, col: 5 }], hooks: ['attack'], captureNoisy: true });
  h.step();
  const u = h.unit(1), activate = u.skill.activate.bind(u.skill);
  u.skill.activate = () => false;
  const main = h.spawn('dummy', { pos: [10, col] });
  if (cast) { h.step(); u.skill.gainSp(999, 'test', false, { ignoreLock: true }); activate('manual'); for (let i = 0; i < 60 && !u.skill.active; i++) h.step(); assert.ok(u.skill.active, `${charId}: its skill runs`); }
  for (let i = 0; i < 300 && !(u.swing?.targets?.includes(main) && (!cast || u.swing.isSkill)); i++) h.step();
  assert.ok(u.swing?.targets?.includes(main), `${charId}: a swing at its target`);
  const at = { x: main.x, y: main.y }, out = u.trait.boomerangsOut || 0;
  const beside = h.spawn('dummy', { pos: [10.6, col] }), t0 = h.b.time;
  h.b.dealDamage(null, main, { amount: 1e12, type: 'true' });
  const hits = [], shots = [];
  h.b.on('hit', (e) => { if (e.source === u) hits.push(e.target.id); });
  const add = h.b.addProjectile.bind(h.b);
  h.b.addProjectile = (p) => { shots.push({ t: h.b.time - t0, visual: p.visual, x: p.to?.x, y: p.to?.y }); return add(p); };
  let empty = null;
  for (let i = 0; i < 300 && !empty; i++) { h.step(); empty = h.eventsOf('atk').find((e) => e[1] === u.id && e[2] == null && e[4] !== 'RangedAlways') ?? null; }
  const thrown = (u.trait.boomerangsOut || 0) - out;
  return { h, u, at, beside, hits, shots, empty, thrown };
}

test('the attacks that do so: the five operators of the pool, and only with `noT`', () => {
  const found = new Set();
  const walk = (o, id) => {
    if (!o || typeof o !== 'object') return;
    if (o.toPos) { assert.equal(o.noT, 1, `${id}: _allowNoTarget too`); assert.ok(!o.sel, `${id}: its targets are taken as the swing begins`); found.add(id); }
    for (const v of Object.values(o)) walk(v, id);
  };
  for (const c of Object.values(CHESS)) walk(c.attackAnim, c.charId);
  for (const [id, r] of Object.entries(load('backups').units)) walk(r, id);
  assert.deepEqual([...found].sort(), ['char_253_greyy', 'char_4100_caper', 'char_4138_narant', 'char_4182_oblvns', 'char_431_ashlok'], RULE);
});

for (const [charId, o] of [['char_253_greyy', {}], ['char_253_greyy', { skillIndex: 1, cast: true }], ['char_431_ashlok', { col: 8 }], ['char_431_ashlok', { col: 8, skillIndex: 1, cast: true }]]) {
  test(`${charId}${o.cast ? ' S2' : ''}: the shell bursts where its target stood, on who is within its radius`, () => {
    const { h, u, at, beside, hits, shots, empty } = lost(charId, o);
    assert.deepEqual([empty?.[12], empty?.[13]], [at.x, at.y], `the 'atk' carries the spot: ${RULE}`);
    assert.deepEqual(shots.map((s) => [s.x, s.y]), [[at.x, at.y]], 'one projectile, at that spot');
    const n = h.hooksOf('attack').filter((c) => c.attacker === u).length;
    for (let i = 0; i < 40 && !hits.length; i++) h.step();
    assert.ok(n >= 1 && hits.includes(beside.id), 'the enemy beside it is struck');
    if (charId === 'char_253_greyy') assert.ok(beside.findBuff('status:sluggish') || beside.findBuff('sluggish'), '静电场 goes with the projectile, to every enemy it hits');
    checkInvariants(h.b);
  });
}

for (const [charId, skillIndex, n] of [['char_4100_caper', 1, 2], ['char_4138_narant', 2, 1]]) {
  test(`${charId}: the boomerang flies to the spot and back, hits nobody, and the next attack waits for it`, () => {
    const { h, u, at, hits, shots, thrown } = lost(charId, { skillIndex, cast: true });
    assert.equal(thrown, 1, `out: ${RULE}`);
    h.run(0.15);
    const outs = shots.filter((s) => s.visual === 'boomerang');
    assert.deepEqual(outs.slice(0, n).map((s) => [s.x, s.y]), Array(n).fill([at.x, at.y]), `${n} thrown at the spot (a later spell too)`);
    assert.ok(!u.swing, 'no swing while it is out');
    const before = hits.length;
    for (let i = 0; i < 120 && u.trait.boomerangsOut > 0; i++) h.step();
    assert.equal(before, 0, 'nobody is hit');
    assert.ok(shots.some((s) => s.visual === 'boomerangReturn'), 'it came back');
    assert.equal(h.b.errors.length, 0, JSON.stringify(h.b.errors[0]));
    checkInvariants(h.b);
  });
}

for (const skillIndex of [0, 2]) {
  test(`丰川祥子${skillIndex ? ' S3' : ''}: her note leaves without its target and seeks one of its own`, () => {
    const { h, u, empty } = lost('char_4182_oblvns', { skillIndex, cast: skillIndex === 2 });
    assert.ok(empty, 'the attack, not a 持续攻击 one');
    h.run(0.3);
    const born = h.eventsOf('fx').filter((e) => e[1] === 'oblvnsNote' && e[4].e === 'born');
    assert.ok(born.length >= (skillIndex ? 4 : 1), `${born.length} notes: ${RULE}`);
    if (!skillIndex) assert.ok(born.some((e) => e[4].t == null), 'at nobody');
    assert.ok(u.mem.noteList.length > 0 && h.b.errors.length === 0, JSON.stringify(h.b.errors[0]));
  });
}

test('sound: the projectile of such a strike has its BORN; the ability no HIT', () => {
  const manifest = load('assets');
  const cue = manifest.audio.sfx.units.char_4193_lemuen.cues.find((c) => c.at === 'a' && c.o);
  const heard = (at) => {
    const a = new AudioManager({ win: null, getManifest: () => manifest, random: () => 0 }), out = [];
    a.ctx = { currentTime: 0 };
    a.voice = () => false;
    a._play = (url) => { out.push(url); };
    a.setFieldUnits([{ id: 1, kind: 'op', side: 'ally', spine: 'char_4193_lemuen' }]);
    a.handleBattleEvents([['atk', 1, null, 'arrow', null, null, null, null, null, null, ...(at ? [null, 7, ...at] : [])]]);
    return out.some((u) => u.includes(cue.u.split('/').pop()));
  };
  assert.deepEqual([heard(null), heard([7, 10])], [false, true], RULE);
});
