// docs/rules/audio.md 「적 소리」 적 스킬 소리의 때 (2026-12-25): on the real match path, each enemy whose skills an old prefab keeps under
// `Skill/` casts them, and what they sound comes at the moment the client sounds it — START as the cast starts, ON at the
// spell, a ranged ability's HIT as each shot leaves, the attack-finish bank as the channel's end clip starts, a projectile's
// HIT and REACH as it lands, a looping ON from the laser's leaving to its end.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { AudioManager } from '../public/js/audio.js';
import { makeMatch, give } from './match/harness.js';
import { getData } from '../server/data.js';
import { buildBattleSpec, createBattleFromSpec } from '../server/sim/spec.js';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const MANIFEST = join(ROOT, 'data/assets.json');
const NO_DATA = existsSync(MANIFEST) ? false : 'data/assets.json is missing';
const manifest = NO_DATA ? null : JSON.parse(readFileSync(MANIFEST, 'utf8'));
const file = (u) => String(u).split('/').pop().replace('.mp3', '');
const quiet = { info() {}, warn() {}, error() {}, debug() {} };
const HINT = ' — docs/rules/audio.md 「적 소리」 적 스킬 소리의 때';

/**
 * Fight enemy `key` standing by three operators for `time` s: { plays: [{ f, t (its start, its own delay included), cut }], loops:
 * [{ f, on, off }], casts: [{ ability, t, spell }], fx: [{ k, kind, t }] }. `kill`: knock it out once at that time.
 */
function fight(key, { time = 40, block = false, at = block ? [10, 6] : [10, 7], kill = null, speedMul = block ? 1 : 0, season = undefined,
  units = [['1_03', [10, 5]], ['1_03', [12, 5]], ['1_02', [10, 4]]] } = {}) {
  const data = season ? getData({ log: quiet, season }) : null;
  const mh = makeMatch({ mode: 'solo', difficulty: 'NORMAL', humans: 1, seed: 11, ...(season ? { modeId: 'mode_single_1', season, data } : null) }).start();
  mh.toPrep(3, data ? { band: Object.keys(data.bands)[0] } : {});
  const m = mh.m, ps = mh.ps('p_0');
  for (const p of [...ps.board.values(), ...ps.hand.filter(Boolean)]) if (p.kind === 'chess') ps.returnCopies(p);
  ps.board.clear(); ps.hand.fill(null); ps.recompute();
  for (const [c, pos] of units) give(m, ps, `chess_char_${c}_a`, 'board', pos);
  const spec = buildBattleSpec({ ...m._normalOpts(ps), battleId: `skill-sound-${key}`, fieldId: 'n:p_0', kind: 'normal', content: m.battleContent, timeLimit: 120,
    spawns: [{ time: 0, enemyKey: key, routeIndex: 0, count: 1, interval: 0, pos: at, mods: { speedMul } }] });
  const b = createBattleFromSpec(JSON.parse(JSON.stringify(spec)), m.ds);
  const a = new AudioManager({ win: null, getManifest: () => manifest, random: () => 0 });
  a.ctx = { currentTime: 0 };
  a.voice = () => false;
  a.setGameSpeed(1);
  const plays = [], loops = [], casts = [], fx = [], hits = [];
  b.on('damaged', (c) => { if (c.source?.defId === key && c.dmg.type !== 'element') hits.push({ t: b.time, tags: c.dmg.tags || [] }); });
  a._play = (url, o = {}) => {
    const p = { f: file(url), at: b.time, t: b.time + (Number(o.delay) || 0), cut: false };
    plays.push(p);
    return () => { if (b.time < p.t - 1e-9) p.cut = true; };
  };
  a._buffer = (url) => { loops.push({ f: file(url), on: b.time, off: null }); return new Promise(() => {}); };
  a.setFieldUnits([]);
  b.start();
  for (const u of b.allyUnits) if (u.kind === 'op') b.addBuff(u, { key: 'test:tough', duration: Infinity, mods: { hpPct: 200 } });
  let killed = false;
  const realNow = performance.now;
  performance.now = () => b.time * 1000;   // (the manager's impact windows run on the clock: the battle's here)
  try {
  for (let i = 0; i < 40 * time && b.time < time; i++) {   // (a battle that ended stands still)
    b.step();
    const ev = b.drainEvents();
    for (const x of ev) if (x[0] === 'fx') {
      if (x[1] === 'enemySkill') casts.push({ ability: String(x[4].ability).toLowerCase(), t: b.time, spell: Number(x[4].spell) || 0 });
      else fx.push({ k: x[1], kind: x[4]?.kind ?? null, ability: x[4]?.ability ?? null, t: b.time });
    }
    a.handleBattleEvents(ev);
    for (const l of loops) if (l.off == null && !a._skillLoops?.size) l.off = b.time;
    for (const u of b.allyUnits) if (u.alive && u.kind === 'op') u.hp = u.s.maxHp;
    const e = b.enemies.find((x) => x.defId === key);
    if (e && !killed) e.hp = Math.max(e.hp, e.s.maxHp * 0.9);
    if (kill != null && !killed && b.time >= kill && e) { killed = true; b.kill(e, null); }
  }
  } finally { performance.now = realNow; }
  assert.deepEqual(b.errors.map((x) => x.error?.message), []);
  m.dispose?.();
  return { plays: plays.filter((p) => !p.cut), loops, casts, fx, hits };
}

/** Asserts what `r` sounded of `files` after the first cast of `ability` and before the next: [file, s after the cast's start] in order. */
function assertCast(r, ability, files, expected, label) {
  const i = r.casts.findIndex((c) => c.ability === ability);
  assert.ok(i >= 0, `${label}: ${ability} is cast`);
  const t0 = r.casts[i].t, t1 = r.casts.slice(i + 1).find((c) => c.ability === ability)?.t ?? Infinity;
  const got = r.plays.filter((p) => files.includes(p.f) && p.t >= t0 - 1e-9 && p.t < Math.min(t1, t0 + 8)).sort((a, b) => a.t - b.t).map((p) => ({ f: p.f, d: p.t - t0 }));
  const want = expected(r.casts[i], t0);
  assert.deepEqual(got.map((g) => g.f), want.map((w) => w[0]), `${label}: which sounds and how many${HINT}`);
  want.forEach(([f, d], k) => assert.ok(Math.abs(got[k].d - d) <= 0.05, `${label}: ${f} ${got[k].d.toFixed(3)} s after the cast, not ${d.toFixed(3)}${HINT}`));
}
const only = (f) => () => [[f, 0]];

/** [enemy, ability, its files, fight options, the expected sounds of one cast]. @type {[string, string, string[], object, (c: { spell: number }) => [string, number][]][]} */
const CASES = [
  ['enemy_1209_sfden', 'invisibleshield', ['e_skill_copperlamp'], {}, only('e_skill_copperlamp')],
  ['enemy_1502_crowns', 'blink', ['e_skill_crownsflash'], { block: true }, only('e_skill_crownsflash')],
  ['enemy_1525_blkswb', 'blink', ['e_imp_blink'], { block: true }, only('e_imp_blink')],
  ['enemy_1525_blkswb', 'circleattack', ['e_atk_circleatk_n'], { block: true }, only('e_atk_circleatk_n')],
  ['enemy_1525_blkswb', 'circleattack2', ['e_atk_circleatk_h'], { time: 40, kill: 5, at: [10, 5] }, only('e_atk_circleatk_h')],
  ['enemy_1539_reid', 'rush', ['e_atk_reidsprint'], { block: true, at: [10, 7] }, only('e_atk_reidsprint')],
  ['enemy_2004_balloon', 'takeoff', ['e_atk_rocketman'], { block: true }, () => [['e_atk_rocketman', 0.5]]],   // (the bank's delay)
  ['enemy_2016_csphtm', 'aoe', ['e_skill_csphtmsing_u'], { block: true }, only('e_skill_csphtmsing_u')],
  ['enemy_2016_csphtm', 'blink', ['e_skill_crownsflash'], { block: true }, only('e_skill_crownsflash')],
  // ON at the spell, not as the cast starts (扎罗's 4.367 s in)
  ['enemy_1535_wlfmster', 'fearcage', ['e_atk_fearcage', 'e_imp_fearcage'], { time: 62 }, (c) => { assert.ok(c.spell > 4); return [['e_atk_fearcage', 0], ['e_imp_fearcage', c.spell]]; }],
  ['enemy_1521_dslily', 'rockfall', ['e_imp_rock_h'], { time: 48 }, (c) => [['e_imp_rock_h', c.spell]]],
  ['enemy_1521_dslily', 'tidewater', ['e_skill_bigboom'], { time: 48 }, (c) => [['e_skill_bigboom', c.spell]]],
  // the swing as the channel's end clip starts, 1.1 s before the blow
  ['enemy_1513_dekght', 'chargeattack', ['e_skill_charge', 'e_skill_hugeaxe_cast', 'e_skill_hugeaxe_hit'], { block: true, time: 28 },
    (c) => [['e_skill_charge', 0], ['e_skill_hugeaxe_cast', c.spell - 1.1], ['e_skill_hugeaxe_hit', c.spell]]],
  // the countdown as the charge leaves (its bank waits 0.5 s), the blast as it blows
  ['enemy_1504_cqbw', 'c4', ['e_skill_wcountdown', 'e_skill_wc4explo'], { time: 20 }, (c) => [['e_skill_wcountdown', c.spell + 0.5], ['e_skill_wc4explo', c.spell + 3.23]]],
];

for (const [id, ability, files, o, want] of CASES) {
  test(`real match path: ${id} ${ability} sounds ${files.join(', ')} at the official moments`, { skip: NO_DATA }, () => {
    assertCast(fight(id, o), ability, files, want, id);
  });
}

test('real match path: 凋零骑士 TripleAttack — its HIT per arrow leaving, the arrows\' HIT as they land, none at the later blast', { skip: NO_DATA }, () => {
  const r = fight('enemy_1513_dekght_2', { time: 28.6, at: [10, 5] });
  const cast = r.casts.find((c) => c.ability === 'tripleattack');
  assert.ok(cast, 'cast');
  const at = (k, kind = null) => r.fx.filter((x) => x.k === k && x.kind === kind && x.t > cast.t).map((x) => x.t);
  const of = (f) => r.plays.filter((p) => p.f === f && p.t > cast.t).map((p) => p.t);
  const shots = at('enemyShot'), lands = at('telegraph', 'blastArrow'), blasts = at('explode', 'blastArrow');
  assert.ok(shots.length >= 2 && lands.length === shots.length && blasts.length >= 1, 'arrows leave, land and blow');
  assert.deepEqual(of('e_skill_boom'), shots, `e_skill_boom per arrow${HINT}`);
  assert.deepEqual(of('e_imp_blade_n'), lands, `e_imp_blade_n as each lands${HINT}`);
});

test('real match path: 杰斯顿·威廉姆斯 — IronSandStorm\'s projectile sounds HIT and REACH once as it lands; ArmorPiercing each hit', { skip: NO_DATA }, () => {
  const r = fight('enemy_1516_jakill', { time: 24 });
  const t0 = r.casts.find((c) => c.ability === 'ironsandstorm')?.t;
  assert.ok(t0 != null, 'cast');
  const of = (l, f) => l.filter((p) => p.f === f).map((p) => p.t);
  assert.deepEqual(of(r.plays, 'e_skill_sandstorm_cast'), [t0]);
  const hit = of(r.plays, 'e_imp_reinforcement');
  assert.equal(hit.length, 1);
  assert.ok(hit[0] > t0 + 1.4);
  assert.deepEqual(of(r.plays, 'e_skill_mephiimp'), hit, `the REACH beside the HIT${HINT}`);
  const k = fight('enemy_1516_jakill', { time: 32, kill: 5, block: true });
  const c = k.casts.find((x) => x.ability === 'armorpiercing');
  assert.ok(c, 'the killer form casts ArmorPiercing');
  assert.ok(of(k.plays, 'e_skill_hugeaxe_hit').filter((t) => t > c.t && t < c.t + 3).length >= 2, `each hit${HINT}`);
});

/** A manager holding one 聚焦魂灵残迹, its plays and its loops ({ f, live }). */
function wizard(def, id = 7) {
  const a = new AudioManager({ win: null, getManifest: () => manifest, random: () => 0 });
  a.ctx = { currentTime: 0 };
  a.setGameSpeed(1);
  const plays = [];
  a._play = (url, o = {}) => { const p = { f: file(url), d: Number(o.delay) || 0, cut: false }; plays.push(p); return () => { p.cut = true; }; };
  a._buffer = () => new Promise(() => {});
  a.setFieldUnits([{ id, defId: def, side: 'enemy', kind: 'enemy' }]);
  const looping = () => [...(a._skillLoops?.values() ?? [])].map((r) => file(r.url));
  const fx = (k, ex) => a.handleBattleEvents([['fx', k, 0, 0, { id, ...ex }]]);
  return { a, plays, looping, fx, id };
}

test('魂灵残迹 Laser: its ON loop runs from the laser\'s leaving to its end, not from the cast', { skip: NO_DATA }, () => {
  for (const def of ['enemy_1429_lrwzrd', 'enemy_1429_lrwzrd_2']) {
    const w = wizard(def);
    w.fx('enemySkill', { ability: 'Laser', dur: 9, spell: 0.2 });
    assert.deepEqual(w.looping(), [], 'nothing before the spell');
    w.fx('laser', {});
    assert.deepEqual(w.looping(), ['e_atk_mechslar'], def + HINT);
    w.fx('laserEnd', {});
    assert.deepEqual(w.looping(), [], 'its ON_ABILITY_END stops it');
  }
});

test('a cast cut before its spell, or its enemy falling, sounds no ON; its START stands', { skip: NO_DATA }, () => {
  for (const end of ['cut', 'die']) {
    const w = wizard('enemy_1535_wlfmster');
    w.fx('enemySkill', { ability: 'FearCage', spell: 4.367 });
    if (end === 'cut') w.fx('enemySkillEnd', { ability: 'FearCage' }); else w.a.handleBattleEvents([['die', w.id, 'killed']]);
    assert.deepEqual(w.plays.filter((p) => /fearcage/.test(p.f)).map((p) => [p.f, p.cut]), [['e_atk_fearcage', false], ['e_imp_fearcage', true]], end + HINT);
  }
});

// 2026-12-26: PowerAtk is the swing of the attack after the shield (bosses.js kitEel, 'enemySkill' `swing`)
for (const id of ['enemy_9037_aceel', 'enemy_9037_aceel_2']) {
  test(`real match path: ${id} PowerAtk — its own START and one HIT per unit struck, none of the normal attack's; the next attack the normal ones`, { skip: NO_DATA }, () => {
    const r = fight(id, { block: true, season: 'act3autochess', time: 44, at: [9, 8], units: [['1_02', [9, 5]], ['1_02', [10, 4]], ['1_03', [8, 5]]] });
    const c = r.casts.find((x) => x.ability === 'poweratk');
    assert.ok(c, 'PowerAtk is cast');
    const swing = (t0, t1) => r.plays.filter((p) => p.t >= t0 - 1e-9 && p.t < t1 && /^e_(atk|imp)_elctrl(pwr)?_n_u$/.test(p.f)).map((p) => [p.f, p.t]);
    const struck = (t) => r.hits.filter((h) => Math.abs(h.t - t) < 0.05).length;   // (the sounds are noted after the step)
    const pw = swing(c.t, c.t + 2), at = pw[1]?.[1];
    assert.ok(Math.abs(at - c.t - c.spell) <= 0.05, `the HIT as it strikes (${at - c.t})${HINT}`);
    assert.ok(id.endsWith('_2') ? struck(at) > 1 : struck(at) === 1, `${struck(at)} struck: the jumps of the 隐秘核心 one`);
    assert.deepEqual(pw.map((p) => p[0]), ['e_atk_elctrlpwr_n_u', ...Array(struck(at)).fill('e_imp_elctrlpwr_n_u')], HINT);
    // (the Discharge, ready by then, takes the slot between)
    const t2 = swing(c.t + 2, Infinity)[0]?.[1], next = swing(t2, t2 + 2), at2 = next[1]?.[1];
    assert.ok(struck(at2) >= 1, 'a normal attack after it strikes');
    assert.deepEqual(next.map((p) => p[0]), ['e_atk_elctrl_n_u', ...Array(struck(at2)).fill('e_imp_elctrl_n_u')], 'the next attack' + HINT);
  });
}
