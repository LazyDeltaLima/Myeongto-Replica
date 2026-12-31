// test/render/catapult-stone-fx.test.js — 自制投石机's three stones as the client shows and sounds them, on the real match path:
// each flies (the 'atk' of the first, an fx 'enemyShot' of the others and of every one thrown at the tile of a target gone),
// and each plays its projectile's reach effect and REACH sound once where it lands, whomever it hits or nobody
// (Projectile.OnProjectileReached, EffectBehaviour.OnProjectileReached; docs/rules/sim.md 「自制投石机(사제 투석기) 일제 사격」).
import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { createFxLayer } from '../../public/js/render/fxgame.js';
import { AudioManager } from '../../public/js/audio.js';
import { getData } from '../../server/data.js';
import { makeMatch, give, clearPieces, specOf, battleOf } from '../match/harness.js';

const KEY = 'enemy_10162_mnctpt', TRAIL = 'enemy_mnctpt_attack_trail', HIT = 'enemy_mnctpt_attack_hit';
const ON = 'e_atk_stnhwrfr', REACH = 'e_imp_stnhwr';
const RULE = ' — docs/rules/sim.md 「自制投石机(사제 투석기) 일제 사격」';
const MANIFEST = new URL('../../data/assets.json', import.meta.url);
const manifest = existsSync(MANIFEST) ? JSON.parse(readFileSync(MANIFEST, 'utf8')) : null;
const DEF = getData({ log: { info() {}, warn() {}, error() {}, debug() {} } }).enemies[KEY];

// the parts of the extracted binding these cases read (enemy-modes.json, enemy_bindings.py)
const PART = { cast: [], opt: {}, hit: [], proj: { key: 'projectile_enemy_mnctpt', mount: 2, trail: [TRAIL], reached: [HIT], move: 'OTHER', speed: 8, raise: 0.3, noRaise: 1.3 } };
const FILES = {
  '/assets/local/fx/index.json': { bundles: { b: [TRAIL, HIT] } },
  '/assets/local/fx/enemy-modes.json': { $fx: { [TRAIL]: ['b', TRAIL], [HIT]: ['b', HIT] }, [KEY]: { modes: [{ name: 'Default', anim: ['Attack'], melee: PART, ranged: PART }] } },
};

/** The first volley at two operators, `gone(b, victim, thrown)` run each step until it returns true: what the view and the sound make of it. */
async function volley(gone = null) {
  const mh = makeMatch({ mode: 'solo', difficulty: 'NORMAL', humans: 1, seed: 11 }).start();
  mh.toPrep(3, {});
  const m = mh.m, ps = mh.ps('p_0');
  clearPieces(ps);
  give(m, ps, 'chess_char_1_03_a', 'board', [10, 5]);
  const b = battleOf(m, specOf(m, ps, { timeLimit: 60, spawns: [{ time: 0, enemyKey: KEY, routeIndex: 0, count: 1, interval: 0, pos: [10, 7], mods: { speedMul: 0 } }] }));
  let thrown = 0;
  const add = b.addProjectile.bind(b);
  b.addProjectile = (p) => { if (p.source?.defId === KEY) thrown++; return add(p); };
  const fetch0 = globalThis.fetch, now0 = performance.now;
  globalThis.fetch = async (url) => (FILES[url] ? { ok: true, json: async () => FILES[url] } : { ok: false, json: async () => null });
  try {
    const seen = [], plays = [], evs = [];
    const L = createFxLayer({ host: null, above: null, quality: () => 'high', dry: true, enemyDef: () => DEF, trace: (p) => seen.push(p) });
    await new Promise((r) => setTimeout(r, 10));
    const a = new AudioManager({ win: null, getManifest: () => manifest, random: () => 0 });
    a.ctx = { currentTime: 0 };
    a.voice = () => false;
    a.setGameSpeed(1);
    a._play = (url) => { plays.push(String(url).split('/').pop().replace('.mp3', '')); return () => {}; };
    a.setFieldUnits([]);
    performance.now = () => b.time * 1000;
    b.start();
    let done = !gone, land = null;
    const victim = b.allyUnits.find((u) => u.kind === 'op');
    victim.base.maxHp = victim.s.maxHp = victim.hp = 1e6;
    const views = new Map();
    while (b.time < 30 && (land == null || b.time < land + 1.2)) {
      b.step();
      const ev = b.drainEvents();
      evs.push(...ev);
      for (const u of [...b.allyUnits, ...b.enemies]) {
        const v = views.get(u.id) ?? { id: u.id, form: null, info: { id: u.id, side: u.side === 'enemy' ? 'enemy' : 'ally', defId: u.defId, form: null } };
        views.set(u.id, Object.assign(v, { x: u.x, y: u.y, alive: u.alive }));
      }
      L.update(1 / 30, { liftFor: () => 0, scaleAt: () => 64, dist: 20 }, { width: 100, height: 100 });
      for (const e of ev) L.onEvent(e, views);
      a.handleBattleEvents(ev);
      if (thrown && land == null) land = b.time;
      if (!done) done = gone(b, victim, thrown);
    }
    assert.deepEqual(b.errors.map((x) => x.error?.message), []);
    const fx = (k) => evs.filter((e) => e[0] === 'fx' && e[1] === k && e[4]?.id === b.enemies[0]?.id).map((e) => ({ x: e[2], y: e[3], ...e[4] }));
    return { thrown, victim, atks: evs.filter((e) => e[0] === 'atk' && e[1] === b.enemies[0]?.id).length, shots: fx('enemyShot'), lands: fx('explode'),
      hits: seen.filter((p) => p.kind === 'spawn' && p.names.includes(HIT)).map((p) => p.on ?? null), sounds: (f) => plays.filter((x) => x === f).length };
  } finally { globalThis.fetch = fetch0; performance.now = now0; m.dispose?.(); }
}

test('at a target that stands: one leaving sound, a reach effect on it and a REACH sound per stone', async () => {
  const r = await volley();
  assert.deepEqual([r.thrown, r.atks, r.shots.length, r.lands.length], [3, 1, 2, 3]);
  assert.ok(r.shots.every((s) => s.tgt === r.victim.id && s.tx === undefined));
  assert.deepEqual(r.hits, [r.victim.id, r.victim.id, r.victim.id], `the reach effect once per stone${RULE}`);
  if (manifest) assert.deepEqual([r.sounds(ON), r.sounds(REACH)], [1, 3], `ON once, REACH once per stone${RULE}`);
});

test('its target gone before the strike: three stones fly to its tile and burst there, on nobody', async () => {
  const r = await volley((b, u) => { if (!b.enemies[0]?.swing) return false; b.kill(u, null); return true; });
  assert.deepEqual([r.thrown, r.atks, r.shots.length, r.lands.length], [3, 1, 3, 3]);   // (its one 'atk' names no target)
  assert.ok(r.shots.every((s) => s.tgt === null && s.tx === 5 && s.ty === 10 && s.t > 0 && s.key === 'projectile_enemy_mnctpt'), `the tile in the event${RULE}`);
  assert.ok(r.lands.every((s) => Math.abs(s.x - 5) < 1e-6 && Math.abs(s.y - 10) < 1e-6));
  assert.deepEqual(r.hits, [null, null, null], `the reach effect on the spot${RULE}`);
  if (manifest) assert.deepEqual([r.sounds(ON), r.sounds(REACH)], [1, 3], `sounded with nobody hit${RULE}`);
});

test('its target falls with the first stone in the air: that stone bursts where it comes down too', async () => {
  const r = await volley((b, u, thrown) => { if (!thrown) return false; b.kill(u, null); return true; });
  assert.deepEqual([r.thrown, r.atks, r.shots.length, r.lands.length], [3, 1, 2, 3]);
  assert.deepEqual(r.hits, [null, null, null], RULE);
  if (manifest) assert.deepEqual([r.sounds(ON), r.sounds(REACH)], [1, 3], RULE);
});
