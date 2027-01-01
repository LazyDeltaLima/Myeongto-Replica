// test/audio-buff-trigger-sounds.test.js — buff / custom-trigger sounds of 2026-11-03 (docs/rules/audio.md 「버프·커스텀 트리거
// 소리」, EN client buff templates and charpack prefabs): 魔王's 微尘 HIT / cooldown_ready, 维什戴尔 S2's 过载, 菲莱 S2's blast and
// each enemy of it, 缇缇 S3's sleep spreading and T1's tick on a sleeping enemy, 蕾缪安's attack end (0.76 s after the strike),
// 风丸's 折纸生花 (T.1), 缪尔赛思 S3 on a ranged 流形, a redeployed operator's 凛御银灰 S2 slash. The committed data/assets.json
// may predate these keys: the manifest here is it plus the keys built from the official audio_data.json
// (tools/assets/kit-sfx.mjs kitHitSfx).

import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import {
  AudioManager, kitHitKey, kitEachKey, kitEachCount,
} from '../public/js/audio.js';
import { KIT_HIT_BANKS, kitHitSfx } from '../tools/assets/kit-sfx.mjs';
import { indexAudio } from '../tools/assets/audio.mjs';
import { makeBattle, enemyRec } from './helpers/battleHarness.js';
import { sweepBattle } from './helpers/audio-sweep.js';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const OFFICIAL = path.join(ROOT, '.cache', 'gamedata', 'excel', 'audio_data.json');
const NO_DATA = !existsSync(OFFICIAL) && 'no .cache/gamedata';
const file = (u) => String(u).split('/').pop();
const CETSYR = 'char_4134_cetsyr';

let built = null;
function manifest() {
  if (built) return built;
  const m = JSON.parse(readFileSync(path.join(ROOT, 'data', 'assets.json'), 'utf8'));
  // without the official tables (a clean checkout, the public CI) the committed manifest alone: the event-only cases need no file
  if (NO_DATA) return (built = m);
  const audio = indexAudio(JSON.parse(readFileSync(OFFICIAL, 'utf8')));
  Object.assign(m.audio.sfx.kit, kitHitSfx(audio, (p) => `/assets/audio/sfx/${file(p[0])}`));
  return (built = m);
}
function manager() {
  const a = new AudioManager({ win: null, getManifest: manifest, random: () => 0 });
  a.ctx = { currentTime: 0 };
  a.played = [];
  a._play = (url, o) => { a.played.push(o?.delay ? `${file(url)}@${o.delay}` : file(url)); };
  a.voice = () => false;
  return a;
}

describe('buff / custom-trigger sounds (2026-11-03)', () => {
  test('the banks', { skip: NO_DATA }, () => {
    const out = kitHitSfx(indexAudio(JSON.parse(readFileSync(OFFICIAL, 'utf8'))), (p) => p);
    const want = {
      'cetsyr:hit': 'p_imp_tpartclhel_n', 'cetsyr:hit1': 'p_imp_tpartclhel_n', 'cetsyr:hit2': 'p_imp_tpartcldmge_h',
      'cetsyr:hit3': 'p_imp_tpartclhel_s', 'cetsyr:ready': 'p_atk_tpartclhelbrn', 'cetsyr:ready1': 'p_atk_tpartclhelbrn',
      'cetsyr:ready2': 'p_atk_tpartcldmgebrn', 'wisdel:s2ovs': 'p_atk_dkmrcayvld', 'philae:aoe': 'p_atk_hrnshld_h',
      'philae:aoehit': 'p_imp_hrnshld_h', 'titi:spread': 'p_imp_sdycrtlslnk', 'titi:t1': 'p_imp_sdycrtlsp', 'branch:t1': 'p_skill_brhmshld', 'cello:t1': 'p_imp_shphrt_h',
      'lemuen:atkend': 'p_atk_lmwlcrstrd', 'kazema:t1': 'p_skill_brightenswordborn', 'kazema:t1token': 'p_skill_brightenswordborn_token',
      'mlyss:s3range': 'p_skill_wtrlimesplit', 'svash2:range': 'p_atk_snwsrd_h', 'svash2:s2redhit': 'p_imp_snwlprdg_h',
    };
    for (const [k, f] of Object.entries(want)) {
      assert.ok(KIT_HIT_BANKS[k], k);
      assert.equal(file(out[k]?.[0]).replace(/\.\w+$/, ''), f, k);
    }
  });

  test('魔王\'s 微尘 back in her orbit: the kit\'s `kn`, `kc` times (its `n` is how many orbit her)', () => {
    assert.equal(kitEachKey({ id: 3, n: 3, cap: 3, sk: 0, kn: 'cetsyr:ready', kc: 2 }), 'cetsyr:ready');
    assert.equal(kitEachCount({ id: 3, n: 3, cap: 3, sk: 0, kn: 'cetsyr:ready', kc: 2 }), 2, '`kc` before `n`');
    assert.equal(kitEachKey({ id: 3, n: 3, cap: 3, sk: 0, kn: 'cetsyr:ready', kc: 0 }), null, 'none came back');
    assert.equal(kitEachCount({ id: 1, n: 4, kn: 'philae:aoehit' }), 4, 'else its `n`');
    const hero = { def: CETSYR, skillOn: false };
    assert.equal(kitHitKey('mote', { id: 5, src: 1 }, (id) => (id === 1 ? hero : { def: 'char_y' })), null, 'a mote reaching a unit: the kit\'s `k`');
  });

  test('the blasts\' enemies (the kit\'s `kn`), 缪尔赛思 (pure)', () => {
    assert.equal(kitEachKey({ id: 1, skill: 'philae_2', n: 2, kn: 'philae:aoehit' }), 'philae:aoehit');
    assert.equal(kitEachKey({ id: 1, skill: 'philae_2', n: 0, kn: 'philae:aoehit' }), null, 'no enemy hit');
    assert.equal(kitEachKey({ id: 2, skill: 'svash2', n: 3 }), null, 'none named');
  });

  test('the audio manager plays them', { skip: NO_DATA }, () => {
    const a = manager();
    a.setFieldUnits([
      { id: 1, kind: 'op', side: 'ally', spine: 'char_4148_philae' }, { id: 2, kind: 'op', side: 'ally', spine: 'char_5_titi' },
      { id: 3, kind: 'op', side: 'ally', spine: CETSYR, skillIndex: 2 }, { id: 4, kind: 'op', side: 'ally', spine: 'char_4193_lemuen', skillIndex: 2 },
      { id: 6, kind: 'op', side: 'ally', spine: 'char_249_mlyss', skillIndex: 2 }, { id: 7, kind: 'token', side: 'ally', spine: 'token_10030_mlyss_wtrman' },
      { id: 20, kind: 'enemy', side: 'enemy', spine: 'enemy_1007_slime' },
    ]);
    const heard = (ev) => { a.played.length = 0; a.handleBattleEvents(ev); return [...a.played]; };
    const ph = heard([['fx', 'aoe', 0, 0, { id: 1, skill: 'philae_2', n: 5, k: 'philae:aoe', kn: 'philae:aoehit' }]]);
    assert.deepEqual(ph.filter((f) => f.startsWith('p_imp_hrnshld_h')).length, 2, 'each enemy, at most the bank\'s 2');
    assert.ok(ph.includes('p_atk_hrnshld_h.mp3'));
    assert.deepEqual(heard([['fx', 'wake', 0, 0, { id: 20, scale: 1, to: [21], kn: 'titi:spread', n: 1 }]]).filter((f) => f.startsWith('p_imp_sdycrtlslnk')).length, 1);
    assert.deepEqual(heard([['fx', 'kitHit', 0, 0, { id: 2, k: 'titi:t1', n: 3 }]]).filter((f) => f.startsWith('p_imp_sdycrtlsp')).length, 2);
    assert.deepEqual(heard([['fx', 'kitHit', 0, 0, { id: 2, k: 'titi:spread', n: 1 }]]), ['p_imp_sdycrtlslnk.mp3'], 'a sleeping enemy killed');
    assert.deepEqual(heard([['fx', 'motes', 0, 0, { id: 3, n: 3, cap: 3, sk: 0, kn: 'cetsyr:ready', kc: 2 }]]), ['p_atk_tpartclhelbrn.mp3', 'p_atk_tpartclhelbrn.mp3']);
    assert.deepEqual(heard([['fx', 'motes', 0, 0, { id: 3, n: 3, cap: 3, sk: 0 }]]), [], 'none came back: the `n` that orbit her is no count of sounds');
    assert.ok(heard([['atk', 4, 20, 'ranged', null, null, null, null, [['lemuen:atkend', 0.76]]]]).some((f) => f.startsWith('p_atk_lmwlcrstrd') && f.includes('@')), 'later, its buff\'s end');
    a.handleBattleEvents([['fx', 'copy', 0, 0, { id: 7, src: 3, mode: 'Range', by: 6 }]]);
    assert.ok(heard([['skill', 6, 1, null, null, 'mlyss:s3range']]).includes('p_skill_wtrlimesplit.mp3'));
  });

  // (2026-12-03) the kit counts the returns: since its last 'motes' of the same projectiles (a new deployment and a skill's
  // start or end start over — op-cetsyr.js announce), the running skill's projectile (S2 ready2, the talent's otherwise; S3's never leave)
  test('a battle: 魔王\'s \'motes\' carry `kn` / `kc` exactly when some came back, the key of the running skill', () => {
    const { h, u } = sweepBattle({ label: 'cetsyr', unit: { uid: 1, chessId: 'chess_char_4_25_a', row: 10, col: 4, skillIndex: 1 },
      extra: [{ uid: 2, chessId: 'chess_char_4_17_a', row: 10, col: 5 }] }, manifest());
    h.run(20);
    assert.ok(u.skill.activate('test', { free: true }), 'S2');
    h.run(20);
    const mo = h.eventsOf('fx').filter((x) => x[1] === 'motes' && x[4]?.id === u.id).map((x) => x[4]);
    let prev = null, back = 0;
    for (const o of mo) {
      const n = prev && prev.cap === o.cap && prev.sk === o.sk && o.n > prev.n ? o.n - prev.n : 0;
      assert.equal(o.kc ?? 0, n, JSON.stringify(o));
      assert.equal(o.kn, n ? (o.sk === 2 ? 'cetsyr:ready2' : 'cetsyr:ready') : undefined, JSON.stringify(o));
      back += n;
      prev = o;
    }
    assert.ok(back > 0 && mo.some((o) => o.sk === 2), `returns seen (${back}), S2 ran`);
  });

  /** Steps `h` for `s` seconds; every kitHit goes to `got` with its time. @param {any} h @param {number} s @param {Array<{ t: number, o: any }>} got */
  const runHits = (h, s, got) => { for (let i = 0; i < Math.round(s / h.b.dt); i++) { h.events.length = 0; h.step(); for (const e of h.events) if (e[0] === 'fx' && e[1] === 'kitHit') got.push({ t: h.b.time, o: e[4] }); } };
  /** @param {number[]} got @param {number[]} want */
  const near = (got, want) => { assert.equal(got.length, want.length, `${got} / ${want}`); got.forEach((t, i) => assert.ok(Math.abs(t - want[i]) < 0.08, `${got} / ${want}`)); };

  test('a battle: 缇缇 T1 ticks each enemy on its own beat, 0.6 s after its entry, again from a skill\'s start', () => {
    const h = makeBattle({
      defs: { enemies: { e_d: enemyRec({ key: 'e_d', hp: 1e8, speed: 0, def: 0, res: 0 }) } },
      units: [{ chessId: 'chess_char_5_02_a', row: 9, col: 3 }],
      enemies: [{ key: 'e_d', pos: [9, 6] }], timeLimit: 999, autoFinish: false, captureNoisy: true,
    });
    const got = /** @type {Array<{ t: number, o: any }>} */ ([]);
    runHits(h, 0.3, got);
    const tt = h.b.allyUnits.find((u) => u.def?.charId?.endsWith('_titi'));
    const ticks = (/** @type {any} */ e) => got.filter((x) => x.o.k === 'titi:t1' && x.o.ids.includes(e.id)).map((x) => x.t);
    const sleep = (/** @type {any} */ e) => h.b.applyStatus(e, 'sleep', { duration: 60, source: tt });
    const a = h.b.enemies[0];
    sleep(a);
    runHits(h, 1, got);
    const t1 = h.b.time;
    h.spawn('e_d', { pos: [9, 7] });
    const b = h.b.enemies.find((e) => e !== a);
    sleep(b);
    runHits(h, 1.7, got);
    near(ticks(a), [0.6, 1.6, 2.6]);
    near(ticks(b), [t1 + 0.6, t1 + 1.6]);
    got.length = 0;
    tt.skill.gainSp(999);
    for (let i = 0; i < 60 && !tt.skill.active; i++) { tt.skill.activate('test'); if (!tt.skill.active) runHits(h, h.b.dt, []); }
    assert.ok(tt.skill.active, 'her skill runs');
    const t2 = h.b.time;
    runHits(h, 1.8, got);
    near(ticks(a), [t2 + 0.6, t2 + 1.6]);
    near(ticks(b), [t2 + 0.6, t2 + 1.6]);
  });

  test('a battle: 折桠 T1 sounds as her skill ends, at full HP too, and 塑心 T1 on each enemy of her range every second from 0.9 s', () => {
    const h = makeBattle({
      defs: { enemies: { e_d: enemyRec({ key: 'e_d', hp: 1e8, speed: 0, def: 0, res: 0 }) } },
      units: [{ uid: 1, chessId: 'chess_char_2_17_b', row: 12, col: 3 }, { uid: 2, chessId: 'chess_char_6_09_b', row: 9, col: 3 }],
      enemies: [{ key: 'e_d', pos: [9, 4] }, { key: 'e_d', pos: [9, 5] }, { key: 'e_d', pos: [9, 6] }], timeLimit: 999, autoFinish: false, captureNoisy: true,
    });
    const br = h.unit(1), ce = h.unit(2);
    const got = /** @type {Array<{ t: number, o: any }>} */ ([]);
    runHits(h, 3, got);
    const pulses = got.filter((x) => x.o.k === 'cello:t1');
    near(pulses.map((x) => x.t), [0.9, 1.9, 2.9]);
    for (const x of pulses) { assert.equal(x.o.id, ce.id); assert.equal(x.o.n, 2); } // (the third one stands outside)
    br.skill.gainSp(999);
    for (let i = 0; i < 60 && !br.skill.active; i++) { br.skill.activate('test'); if (!br.skill.active) runHits(h, h.b.dt, got); }
    assert.ok(br.skill.active, 'her skill runs');
    assert.equal(got.some((x) => x.o.k === 'branch:t1'), false);
    for (let i = 0; i < 60 && br.skill.active; i++) runHits(h, 1, got);
    assert.equal(br.hp, br.s.maxHp, 'nobody hurt her');
    assert.deepEqual(got.filter((x) => x.o.k === 'branch:t1').map((x) => x.o.id), [br.id], 'once, as it ends');
  });

  test('a battle: 缇缇 T1 ticks once a second over the sleeping enemies (one kitHit, `n` of them)', () => {
    const h = makeBattle({
      defs: { enemies: { e_d: enemyRec({ key: 'e_d', hp: 1e8, speed: 0, def: 0, res: 0 }) } },
      units: [{ chessId: 'chess_char_5_02_a', row: 9, col: 3 }],
      enemies: [{ key: 'e_d', pos: [9, 6] }, { key: 'e_d', pos: [9, 7] }], timeLimit: 999, autoFinish: false, captureNoisy: true,
    });
    h.step(1);
    const tt = h.b.allyUnits.find((u) => u.def?.charId?.endsWith('_titi'));
    assert.ok(tt, 'she is on the field');
    for (const e of h.b.enemies) h.b.applyStatus(e, 'sleep', { duration: 30, source: tt });
    h.run(3.2);
    const hits = h.eventsOf('fx').filter((x) => x[1] === 'kitHit' && x[4]?.k === 'titi:t1');
    assert.ok(hits.length >= 2, `a tick a second (${hits.length})`);
    assert.ok(hits.every((x) => x[4].n === 2 && x[4].id === tt.id));
  });

  // docs/rules/audio.md 「기물 오퍼레이터의 남은 재능·스킬 소리」
  const arena = (chessId, { enemies = [], season } = {}) => {
    const h = makeBattle({
      season, defs: { enemies: { e_d: enemyRec({ key: 'e_d', hp: 1e8, speed: 0, def: 0, res: 0, rank: 'ELITE' }) } },
      units: [{ chessId, row: 10, col: 5 }], enemies: enemies.map((pos) => ({ key: 'e_d', pos })), timeLimit: 999, autoFinish: false, captureNoisy: true,
    });
    h.step(1);
    return { h, u: h.b.allyUnits[0] };
  };
  const heard = (h, k) => h.eventsOf('fx').filter((x) => x[4]?.k === k);
  const cast = (h, u) => { u.skill.gainSp(999); u.skill.activate('test'); h.step(1); };
  const starts = (h, u) => h.eventsOf('skill').filter((x) => x[1] === u.id && x[5] != null).map((x) => x[5]);

  test('伊内丝 T1 sounds once on each enemy she binds, not on one immune to it', () => {
    const a = arena('chess_char_4_04_b', { enemies: [[10, 6]] });
    a.h.step(Math.round(8 / a.h.b.dt));
    assert.equal(heard(a.h, 'ines:t1').length, 1);
    const { h } = arena('chess_char_4_04_b', { enemies: [[10, 6]] });
    const real = h.b.applyStatus.bind(h.b);
    h.b.applyStatus = (t, key, o) => (key === 'bind' ? false : real(t, key, o));   // immune
    h.step(Math.round(8 / h.b.dt));
    assert.equal(h.eventsOf('fx').filter((x) => x[1] === 'shadowWeave').length, 1);
    assert.equal(heard(h, 'ines:t1').length, 0);
  });

  test('圣聆初雪 T2 sounds once as she survives a knock-out', () => {
    const { h, u } = arena('chess_char_6_02_b', { enemies: [[10, 6]] });
    h.step(Math.round(2 / h.b.dt));
    assert.equal(heard(h, 'sbell2:t2').length, 0);
    h.b.dealDamage(h.b.enemies[0], u, { amount: 1e9, type: 'true' });
    h.step(Math.round(1 / h.b.dt));
    assert.ok(u.alive);
    assert.equal(heard(h, 'sbell2:t2').length, 1);
  });

  test('深靛: a store sounds the running mode\'s charge bank', () => {
    const { h, u } = arena('chess_char_1_17_b');
    h.step(Math.round(5 / h.b.dt));
    const n = heard(h, 'indigo:charge').length;
    assert.ok(n >= 1, 'stores with no enemy');
    assert.equal(heard(h, 'indigo:chargeS').length, 0);
    u.trait.stored = 0;
    cast(h, u);
    h.step(Math.round(5 / h.b.dt));
    assert.ok(heard(h, 'indigo:chargeS').length >= 1);
    assert.equal(heard(h, 'indigo:charge').length, n, 'none of Default\'s while S2 runs');
  });

  test('送葬人 S2: each double shot carries its reload at the cast\'s end', () => {
    const { h, u } = arena('chess_char_2_01_b', { enemies: [[10, 6]] });
    h.step(Math.round(4 / h.b.dt));
    const ends = () => h.eventsOf('swing').filter((x) => x[1] === u.id).map((x) => x[10]);
    assert.ok(ends().length && ends().every((k) => k == null), 'a normal attack has none');
    const before = ends().length;
    cast(h, u);
    h.step(Math.round(6 / h.b.dt));
    const s2 = ends().slice(before).filter((k) => k != null);
    assert.ok(s2.length >= 2);
    assert.ok(s2.every(([[key, t]]) => key === 'excu:s2end' && t > 0 && t <= u.s.interval + 1e-6), JSON.stringify(s2[0]));
  });

  test('送葬人 S2: an attack that ends before its length sounds its reload then, one its skill\'s end clears never', () => {
    const cuts = (h, u) => h.eventsOf('swingCut').filter((x) => x[1] === u.id).map((x) => x.slice(2));
    const swinging = () => {   // (0.2 s into an S2 attack)
      const { h, u } = arena('chess_char_2_01_b', { enemies: [[10, 6]] });
      cast(h, u);
      const n = h.eventsOf('swing').length;
      for (let i = 0; i < 300 && !(h.eventsOf('swing').length > n && u.skill.active && u.atkEndK); i++) h.step(1);
      assert.ok(u.atkEndK, 'an S2 attack runs');
      h.step(6);
      assert.deepEqual(cuts(h, u), [], 'nothing cut it yet');
      return { h, u };
    };
    const why = 'AbilityStandard.OnCastEnd sounds ON_ABILITY_END whatever ended the cast (docs/rules/audio.md 「기물 오퍼레이터의 남은 재능·스킬 소리」)';
    const stun = swinging();
    stun.h.b.applyStatus(stun.u, 'stun', { duration: 1, source: null });
    stun.h.step(2);
    assert.deepEqual(cuts(stun.h, stun.u), [['excu:s2end', 1]], why);
    const dead = swinging();
    dead.h.b.kill(dead.u);
    assert.deepEqual(cuts(dead.h, dead.u), [['excu:s2end', 1]], why);
    const gone = swinging();
    gone.h.b.retreat(gone.u, { dying: false });
    assert.deepEqual(cuts(gone.h, gone.u), [['excu:s2end', 1]], why);
    const over = swinging();
    over.u.skill.end('test');
    over.h.step(2);
    assert.deepEqual(cuts(over.h, over.u), [['excu:s2end', 0]], 'the mode switch detaches the ability without its finish (`_interruptAbilityOnDetach` 0)');
    const whole = swinging();
    whole.h.step(Math.round(6 / whole.h.b.dt));
    assert.deepEqual(cuts(whole.h, whole.u), [], 'attacks that play out keep the time their swing named');
  });

  test('the audio manager takes a cut attack\'s end sound back', { skip: NO_DATA }, () => {
    const a = new AudioManager({ win: null, getManifest: manifest, random: () => 0 });
    a.ctx = { currentTime: 0 };
    a.voice = () => false;
    const out = [];
    a._play = (url, o) => { const p = { f: file(url), d: o?.delay ?? 0, off: false }; out.push(p); return () => { p.off = true; }; };
    const reloads = () => out.filter((p) => p.f === file([manifest().audio.sfx.kit['excu:s2end']].flat()[0])).map((p) => [p.d, p.off]);
    const swing = ['swing', 1, 0.1, 'none', 0, null, 0, 0, null, 0, [['excu:s2end', 1.8]]];
    a.setFieldUnits([{ id: 1, kind: 'op', side: 'ally', spine: 'char_279_excu', skillIndex: 1 }]);
    a.handleBattleEvents([swing]);
    assert.deepEqual(reloads(), [[1.8, false]]);
    a.handleBattleEvents([['swingCut', 1, 'excu:s2end', 1]]);
    assert.deepEqual(reloads(), [[1.8, true], [0, false]], 'now instead');
    a.handleBattleEvents([['swingCut', 1, 'excu:s2end', 1]]);
    assert.equal(reloads().length, 2, 'once');
    out.length = 0;
    a.handleBattleEvents([swing, ['swingCut', 1, 'excu:s2end', 0]]);
    assert.deepEqual(reloads(), [[1.8, true]], 'never');
  });

  test('薇薇安娜 (规程): S3\'s sound by its variant, T2\'s on the first layer only', () => {
    const { h, u } = arena('chess_char_5_11_b', { season: 'act3autochess', enemies: [[10, 6]] });
    h.b.rng.chance = () => true;
    h.step(Math.round(12 / h.b.dt));
    assert.ok(h.eventsOf('fx').filter((x) => x[1] === 'shield' && x[4]?.id === u.id).length >= 1);
    assert.equal(heard(h, 'vvana:t2').length, 1);
    cast(h, u);
    assert.deepEqual(starts(h, u).map((k) => k[0][0]), ['vvana:s3']);
    const later = arena('chess_char_5_11_b', { season: 'act3autochess', enemies: [[10, 6]] });
    later.u.mem.vvanaS3Casts = 1;   // the second cast of a deployment
    cast(later.h, later.u);
    assert.deepEqual(starts(later.h, later.u).map((k) => k[0][0]), ['vvana:s3later']);
  });

  // the banks the coverage sweep missed while it read lower-case names only, and those an effect's own OnPlayAudioPlayer sounds
  const pick = (charId, skillIndex, enemies = []) => {
    const h = makeBattle({
      defs: { enemies: { e_d: enemyRec({ key: 'e_d', hp: 1e8, speed: 0, def: 0, res: 0 }) } },
      units: [{ uid: 1, diy: { slot: 'chess_char_5_diy1_a', charId, skillIndex, uniEquipId: null }, row: 10, col: 5 }],
      enemies: enemies.map((pos) => ({ key: 'e_d', pos })), timeLimit: 999, autoFinish: false, captureNoisy: true,
    });
    h.step(1);
    return { h, u: h.b.allyUnits[0] };
  };

  test('薇薇安娜 S1: the 蓄力 mode coming on sounds, once until it ends', () => {
    const { h, u } = pick('char_4098_vvana', 0);
    assert.equal(heard(h, 'vvana:s1charge').length, 0);
    u.skill.gainSp(999);
    h.step(Math.round(3 / h.b.dt));
    assert.equal(heard(h, 'vvana:s1charge').length, 1);
    assert.equal(heard(h, 'vvana:s1charge')[0][4].form, 'charged');
  });

  test('提丰 S3: a shot sounds its attack\'s finish as it ends, one cut after its strike does not', () => {
    for (const cut of [false, true]) {
      const { h, u } = pick('char_2012_typhon', 2, [[10, 7]]);
      cast(h, u);
      const shots = () => h.eventsOf('atk').filter((x) => x[1] === u.id).length, n = shots();
      for (let i = 0; i < 300 && shots() === n; i++) h.step(1);
      assert.ok(shots() > n && u.skill.active, 'a shot');
      h.step(2);
      assert.ok(u.castLeft > 0.1, 'its attack plays on after the strike');
      assert.equal(heard(h, 'typhon:s3finish').length, 0);
      const end = u.castLeft;
      if (cut) h.b.applyStatus(u, 'stun', { duration: 3, source: null });
      h.step(Math.round(end / h.b.dt) + 3);
      assert.equal(heard(h, 'typhon:s3finish').length, cut ? 0 : 1, cut ? 'AbilityStandard.OnCastEnd takes OnAttackFinished off' : 'as it ends');
    }
  });

  test('提丰 S3: every shot finishes, the last included', () => {
    const { h, u } = pick('char_2012_typhon', 2, [[10, 7]]);
    const before = h.eventsOf('swing').filter((x) => x[1] === u.id).length;
    cast(h, u);
    for (let i = 0; i < 3000 && (u.skill.active || i < 10); i++) h.step(1);
    assert.ok(!u.skill.active, 'its ammo is spent');
    const shots = h.eventsOf('swing').filter((x) => x[1] === u.id).length - before;
    h.step(3);
    assert.ok(shots >= 2);
    assert.equal(heard(h, 'typhon:s3finish').length, shots);
  });

  test('维什戴尔 S3: each shell sounds its stop, 0.15 s after it lands', () => {
    const { h, u } = pick('char_1035_wisdel', 2, [[10, 7]]);
    const stops = () => h.eventsOf('fx').filter((x) => x[1] === 'kitHit' && x[4]?.k?.[0]?.[0] === 'wisdel:s3stop');
    h.step(Math.round(4 / h.b.dt));
    assert.equal(stops().length, 0, 'not her normal attack');
    cast(h, u);
    h.step(Math.round(24 / h.b.dt));
    const aims = h.eventsOf('swing').filter((x) => x[1] === u.id && x[10] === 'wisdel:s3mark').length;
    assert.ok(aims >= 2, `${aims} attacks`);
    assert.ok(stops().length >= aims - 1 && stops().length <= aims, `${stops().length} stops of ${aims} shells`);
    assert.ok(stops().every((x) => x[4].k.length === 1 && x[4].k[0][1] === 0.15));
  });

  test('隐德来希 S3: each 心烛 sounds its birth and its line', () => {
    const { h, u } = arena('chess_char_5_06_b', { enemies: [[10, 6]] });
    assert.equal(u.def.charId, 'char_4010_etlchi');
    cast(h, u);
    h.step(Math.round(1 / h.b.dt));
    const candles = h.eventsOf('fx').filter((x) => x[1] === 'candle');
    assert.ok(candles.length >= 1);
    for (const c of candles) assert.deepEqual(c[4].k, ['etlchi:candle', 'etlchi:candleLine']);
  });

  test('洛洛 S2: each hit of the released drone, then its end 0.6 s later', () => {
    const { h, u } = arena('chess_char_2_10_b', { enemies: [[10, 6]] });
    cast(h, u);
    h.step(Math.round(5 / h.b.dt));
    const hits = h.eventsOf('fx').filter((x) => x[1] === 'drone' && x[4]?.id === u.id);
    assert.ok(hits.length >= 2);
    for (const x of hits) assert.deepEqual(x[4].k, ['rockr:funnel', ['rockr:funnelEnd', 0.6]]);
  });

  test('雪猎 T1: 裂云兽 lands 0.1 s after it is sent, its cold and its sound with the damage', () => {
    const { h, u } = arena('chess_char_3_11_b', { enemies: [[10, 7]] });
    cast(h, u);
    let sent = null, hit = null;
    for (let i = 0; i < Math.round(1 / h.b.dt) && hit == null; i++) {
      if (sent == null && h.eventsOf('fx').some((x) => x[1] === 'strike' && x[4]?.talent === 'snhunt_beast')) sent = h.b.time;
      if (h.eventsOf('dmg').some((x) => x[9] === 'snhunt:beast')) hit = h.b.time;
      h.step(1);
    }
    assert.ok(sent != null && hit != null, `${sent} ${hit}`);
    assert.ok(Math.abs(hit - sent - 0.1) < h.b.dt + 1e-6, `${hit - sent}`);
  });

  test('铸铁 S1 (规程) sounds its start', () => {
    const { h, u } = arena('chess_char_2_21_b', { season: 'act3autochess' });
    cast(h, u);
    assert.deepEqual(starts(h, u), ['sidero:s1']);
  });

  test('real match path (Match → buildBattleSpec → createBattleFromSpec): 魔王\'s 微尘 reach a neighbour and come back', { skip: NO_DATA }, async () => {
    const { makeMatch, give, legalTileFor, clearPieces, specOf, battleOf } = await import('./match/harness.js');
    const seats = [{ seat: 0, playerId: 'p_0', name: 'P0', isBot: false, connected: true }];
    const h = makeMatch({ mode: 'solo', difficulty: 'NORMAL', seats, seed: 11 }).start();
    h.toPrep(4);
    const m = h.m, ps = h.ps('p_0');
    clearPieces(ps);
    const at = legalTileFor(m, ps, 'chess_char_4_25_a');
    give(m, ps, 'chess_char_4_25_a', 'board', at);
    const next = legalTileFor(m, ps, 'chess_char_4_25_a');
    assert.ok(next && Math.abs(next[0] - at[0]) + Math.abs(next[1] - at[1]) === 1, 'a tile beside her');
    give(m, ps, 'chess_char_4_25_a', 'board', next);
    const spec = specOf(m, ps);
    const b = battleOf(m, spec);
    b.start();
    m.dispose?.();
    const ev = [];
    while (!b.finished && b.time < 20) { b.step(); ev.push(...b.drainEvents()); }
    const hers = b.allyUnits.filter((u) => u.def?.charId === CETSYR);
    assert.equal(hers.length, 2);
    const a = manager();
    a.setFieldUnits(b.allyUnits.map((u) => ({ id: u.id, kind: 'op', side: 'ally', spine: u.def?.charId, skillIndex: 2 })));
    a.handleBattleEvents(ev.filter((x) => x[0] === 'fx' || x[0] === 'skill'));
    assert.ok(a.played.includes('p_imp_tpartclhel_n.mp3'), 'a 微尘 reaching the other');
    assert.ok(a.played.includes('p_atk_tpartclhelbrn.mp3'), 'one back after its cool-down');
  });
});
