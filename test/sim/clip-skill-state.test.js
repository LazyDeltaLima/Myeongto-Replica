// The Skill state of a timed skill whose ability plays a clip, or whose group casts a clipless ability first: the cast cuts the swing in
// progress, and the first swing comes the frame after the ability's cast ends. docs/rules/sim.md 「즉발 스킬의 시전」 「클립 있는 지속형의 스킬 상태」.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { makeBattle, enemyRec } from '../helpers/battleHarness.js';
import { TICK } from '../../server/sim/constants.js';

const dummy = enemyRec({ key: 'e_d', hp: 1e9, atk: 0, speed: 0, mass: 0, def: 0, res: 0 });
const ENEMIES = { defs: { enemies: { e_d: dummy } } };
const frames = (s) => Math.round(s / TICK);

/** A battle of one operator with an enemy in reach, cast by the automatic operations in the middle of a swing: her events by frame from the cast. */
function castMidSwing(unit, { at = [10, 6], left = 4, more = null } = {}) {
  const h = makeBattle({ ...ENEMIES, timeLimit: 900, autoFinish: false, seed: 5, captureNoisy: true, units: [{ row: 10, col: 5, ...unit }] });
  const u = h.b.allyUnits.find((x) => x.kind === 'op');
  h.spawn('e_d', { pos: at });
  if (more) more(h);
  const out = { u, h, swings: [], strikes: [], cast: null, start: null, end: null, summons: [] };
  h.b.on('attack', (c) => { if (c.attacker === u) out.strikes.push(out.cast != null); });
  h.b.on('skillCast', (c) => { if (c.unit === u) out.cast ??= h.b.time; });
  h.b.on('skillStart', (c) => { if (c.unit === u) out.start ??= h.b.time; });
  h.b.on('skillEnd', (c) => { if (c.unit === u) out.end ??= h.b.time; });
  assert.ok(h.runUntil(() => out.strikes.length > 0, 20), 'she attacks');
  assert.ok(h.runUntil(() => u.swing && Math.round(u.swing.left / TICK) === left, 20), 'in a swing');
  out.strikes.length = 0;
  u.skill.gainSp(999, 'test');
  h.events.splice(0);
  const step = () => {
    const t = h.b.time;
    h.step();
    for (const e of h.events.splice(0)) if (e[0] === 'swing' && e[1] === u.id && out.cast != null) out.swings.push(frames(t - out.cast));
  };
  for (let i = 0; i < 6 && out.cast == null; i++) step();
  assert.ok(out.cast != null, 'cast at once');
  assert.ok(h.b.errors.length === 0, String(h.b.errors[0]?.error?.stack));
  return Object.assign(out, { step });
}
/** Steps until her first swing after the cast; returns its frame. */
function firstSwing(o, sec) {
  for (let i = 0; i < frames(sec) && !o.swings.length; i++) o.step();
  assert.ok(o.swings.length, 'she swings again');
  return o.swings[0];
}

test('a channel attack is cast for the whole skill: 星熊 S3 and 莫斯提马 S2 cut the swing in progress and swing again the frame after it', () => {
  const firsts = {};
  // (cast at each of the last frames of a swing: one due in the cast's own coroutine turn is cut too, and her attack search, every third
  // frame, falls on each frame at the skill's end)
  for (const left of [1, 2, 3, 4, 5]) for (const [unit, at] of [[{ chessId: 'chess_char_4_17_a', skillIndex: 2 }, [10, 6]], [{ chessId: 'chess_char_4_02_a', skillIndex: 1 }, [10, 7]]]) {
    const o = castMidSwing(unit, { at, left });
    const n = frames(o.u.skill.duration);
    o.step();
    assert.equal(o.u.swing, null, `${unit.chessId}: the swing is cut`);
    assert.deepEqual(o.strikes.filter(Boolean), [], `${unit.chessId}: nothing strikes after the cast`);
    (firsts[unit.chessId] ??= []).push(firstSwing(o, o.u.skill.duration + 3) - n);
  }
  for (const [id, f] of Object.entries(firsts)) assert.equal(Math.min(...f), 1, `${id}: cast in the coroutine turn of frame 0, over in the last frame's (${f})`);
});

test('怒潮凛冬 S3: its clip is the whole skill; the hammers fall in the coroutine turn, and she swings again the frame after the clip', () => {
  const o = castMidSwing({ diy: { slot: 'chess_char_5_diy1_a', charId: 'char_1051_headb2', skillIndex: 2, uniEquipId: null } }, { at: [10, 6] });
  const hits = new Set();
  o.h.b.on('hit', (c) => { if (c.source === o.u && c.dmg.tags?.includes('headb2Hammer')) hits.add(frames(o.h.b.time - o.cast)); });
  assert.equal(firstSwing(o, 12), 278, 'the clip is 277 frames');
  assert.deepEqual(o.strikes.filter(Boolean), [], 'no attack after the cast');
  assert.deepEqual([...hits], [34, 85, 134, 183, 234], 'the turn after the late tick that reaches the clip\'s OnAttack frames 33, 84 … (docs/rules/sim.md 「전투 코루틴 차례」)');
});

test('歌蕾蒂娅 S3: the opening clip comes before the S3 mode, whose ability is cast for `duration`; the closing 捕网 after it', () => {
  const o = castMidSwing({ chessId: 'chess_char_4_12_a' }, { at: [10, 7] });
  assert.equal(o.u.skill.id, 'skchr_glady_3');
  assert.equal(o.u.swing, null, 'the swing is cut');
  const slowed = [];
  let i = 0;
  while (o.end == null && i++ < 400) o.step();
  // Skill_3_Startup 15 frames, then the buff ability: 240 frames from its cast — over before her tick of the next frame
  assert.equal(frames(o.end - o.cast), 15 + frames(o.u.skill.duration) + 1);
  assert.equal(o.swings.length, 0, 'no swing meanwhile');
  const e = o.h.b.enemies.find((x) => x.alive);
  for (let k = 0; k < 40; k++) { slowed.push(!!e.findBuff?.(`glady:slow:${o.u.id}`)); o.step(); }
  assert.ok(slowed[5], 'the tornado blows on: its link lasts `hit_duration` 9 s');
});

test('迷迭香 S3: `summon`, then the S3 mode two frames later — one, with no tile to summon on; the swing is cut and the first one comes the frame after', () => {
  const S3 = { chessId: 'chess_char_6_12_a', skillIndex: 2 };
  const at = (o) => o.h.b.allyUnits.filter((x) => x.kind === 'token' && x.ownerUnit === o.u || /rosmon_shield/.test(x.defId ?? '')).map((x) => frames(x.deployedAt - o.cast));
  const o = castMidSwing(S3, { at: [10, 6] });
  assert.equal(o.u.swing, null, 'the swing is cut');
  while (o.start == null) o.step();
  assert.equal(frames(o.start - o.cast), 3, 'her buffs, and with them the time');
  assert.deepEqual(at(o), [1, 1], 'the 战术装备 at the spell of `summon`');
  const none = castMidSwing(S3, { at: [10, 6], more: (h) => { const k = h.b.allyUnits.find((x) => x.kind === 'op').kit.skills.skchr_rosmon_3; k.onLead = () => false; } });
  while (none.start == null) none.step();
  assert.equal(frames(none.start - none.cast), 2);
});
