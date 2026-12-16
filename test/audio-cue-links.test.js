// test/audio-cue-links.test.js — the official sound signals wired from the linking sheet (docs/rules/audio.md 「공식 소리 신호 잇기」,
// tools/local-extract/link_sheet.py), each through a battle fed to the audio manager: how many times a file plays, not only whether one
// did. The start sound of a buff skill with attacks too (`deferStart`).

import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import { AudioManager, kitHitKey, kitKeys } from '../public/js/audio.js';
import { KIT_HIT_BANKS } from '../tools/assets/kit-sfx.mjs';
import { field, cast } from './helpers/seasonPieces.js';
import { readData, onBattleClock, sweepBattle, sweepCases } from './helpers/audio-sweep.js';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const NO_DATA = !existsSync(path.join(ROOT, 'data', 'assets.json')) && 'no data/assets.json';
const manifest = NO_DATA ? null : readData('assets.json');
const stem = (u) => String(u).split('/').pop().replace(/\.\w+$/, '');
/** The file of a kit key: two keys can share one, so a case counts what it asks for through the key's own file. */
const fileOf = (k) => stem(manifest.audio.sfx.kit[k]);

function managerFor(h, u, skillIndex) {
  const a = new AudioManager({ win: null, getManifest: () => manifest, random: () => 0 });
  a.ctx = { currentTime: 0 };
  a.voice = () => false;
  const played = [];
  let now = 0;
  a._play = (url) => { played.push({ f: stem(url), t: now }); };
  a.setFieldUnits([...h.b.allyUnits, ...h.b.enemies].filter((x) => x.alive).map((x) => (x.side === 'enemy'
    ? { id: x.id, kind: 'enemy', side: 'enemy', spine: 'enemy_1007_slime' }
    : { id: x.id, kind: x.kind === 'token' ? 'token' : 'op', side: 'ally', spine: x.def?.charId ?? x.defId, ...(x === u ? { skillIndex } : null) })));
  return { a, played, at: (t) => { now = t; } };
}

/** Runs `secs` of game time; `act(t, u, h)` each tick. Returns the plays. */
function run(h, u, skillIndex, secs, act = () => {}) {
  const { a, played, at } = managerFor(h, u, skillIndex);
  return onBattleClock((tick) => {
    let t = 0;
    for (let i = 0, n = Math.round(secs / h.b.dt); i < n; i++) {
      act(t, u, h);
      h.step();
      tick(t += h.b.dt);
      a.ctx.currentTime = t;
      at(t);
      a.handleBattleEvents(h.events.splice(0));
    }
    return played;
  });
}

const count = (played, k) => { const f = fileOf(k); return played.filter((p) => p.f === f).length; };
/** Cast it once, at `at` s, as soon as it may. */
const castAt = (at) => { let done = false; return (t, u) => { if (!done && t >= at) { done = true; cast(u); } }; };
const pick = (charId, skill) => sweepBattle({ label: charId, skill, unit: { uid: 1, diy: { slot: 'chess_char_5_diy1_a', charId, skillIndex: skill, uniEquipId: null }, row: 10, col: 5 } }, manifest);

describe('official sound signals of the linking sheet', { skip: NO_DATA }, () => {
  test('홈바운드: the throw at an enemy — no ON, its landing once, a tick a second, its stop once', () => {
    const { h, u } = field('chess_char_3_05_b', { skill: 0 });
    h.spawn('enemy_dummy', { pos: [10, 6] });
    const played = run(h, u, 0, 28, castAt(1));
    assert.equal(count(played, 'hbound:s1on'), 0, 'HitEnemy has no ON bank');
    assert.equal(count(played, 'hbound:s1reach'), u.skill.activations, 'one landing a throw');
    assert.ok(count(played, 'hbound:s1stop') >= 1 && count(played, 'hbound:s1stop') <= u.skill.activations, 'one stop a throw that ended');
    assert.ok(count(played, 'hbound:s1dot') >= 5, `${count(played, 'hbound:s1dot')} ticks`);
  });

  test('홈바운드: no enemy in range — the throw at a tile sounds its ON once', () => {
    const { h, u } = field('chess_char_3_05_b', { skill: 0 });
    const played = run(h, u, 0, 4, castAt(1));
    assert.equal(count(played, 'hbound:s1on'), 1);
    assert.equal(count(played, 'hbound:s1reach'), 1);
  });

  test('홈바운드 S2: only an enemy heavy enough ticks its sound', () => {
    const ticks = (key) => {
      const { h, u } = field('chess_char_3_05_b', { skill: 1 });
      h.spawn(key, { pos: [10, 6] });
      return count(run(h, u, 1, 12, castAt(1)), 'hbound:s2dot');
    };
    assert.equal(ticks('enemy_light'), 0, 'a light enemy holds no hbound_s_2[heavy_damage]');
    assert.ok(ticks('enemy_heavy') >= 3, 'each tick of [heavy_damage]');
  });

  test('리프레사 S2: its ON once a cast, a landing for each shot', () => {
    const { h, u } = field('chess_char_2_07_b', { skill: 1 });
    for (const pos of [[10, 5], [10, 6], [9, 6]]) h.spawn('enemy_dummy', { pos });
    const played = run(h, u, 1, 5, castAt(1));
    assert.equal(count(played, 'liesel:s2on'), 1);
    assert.ok(count(played, 'liesel:s2reach') >= 1, 'the landings (the bank\'s limit may hold some back)');
  });

  test('체르니 S2: FinalAttack\'s start once', () => {
    const { h, u } = field('chess_char_3_01_b', { skill: 1 });
    h.spawn('enemy_dummy', { pos: [10, 5] });
    const played = run(h, u, 1, 25, castAt(1));
    assert.equal(count(played, 'pianst:final'), 1);
  });

  test('브리지드 S2: a cut sounds once, whichever of its three prefabs `n` names', () => {
    const { h, u } = field('chess_char_3_15_b', { skill: 1 });
    const { a, played } = managerFor(h, u, 1);
    const f = fileOf('brigid:cut');
    for (const n of [1, 2, 3]) {
      played.length = 0;
      a.handleBattleEvents([['fx', 'kitHit', 0, 0, { id: u.id, src: u.id, k: 'brigid:cut', n }]]);
      assert.equal(played.filter((p) => p.f === f).length, 1, `n = ${n}`);
    }
  });

  test('미스 크리스틴 S2 and 그레이 더 라이트닝베어러 S2: the orb lands once and each tick sounds once, enemies or none', () => {
    const ch = (() => { const { h, u } = field('chess_char_2_09_b', { skill: 1 }); h.spawn('enemy_dummy', { pos: [10, 6] }); return run(h, u, 1, 20, castAt(1)); })();
    assert.equal(count(ch, 'christ:s2reach'), 1);
    assert.ok(count(ch, 'christ:s2tick') >= 3, `${count(ch, 'christ:s2tick')} ticks`);
    const { h, u } = field('chess_char_2_14_b', { skill: 1 });
    h.spawn('enemy_dummy', { pos: [10, 6] });
    const gr = run(h, u, 1, 16, castAt(1));
    assert.equal(count(gr, 'greyy2:s2on'), 1);
    assert.equal(count(gr, 'greyy2:s2reach'), 1);
    assert.ok(count(gr, 'greyy2:s2tick') >= 3, `${count(gr, 'greyy2:s2tick')} ticks`);
  });

  test('무스: 연격\'s two hits each sound its own HIT, and neither an impact of the attack or of S2', () => {
    for (const skill of [0, 1]) {
      const { h, u } = field('chess_char_1_05_b', { skill });
      h.spawn('enemy_dummy', { pos: [10, 5] });
      let doubles = 0, others = 0;
      h.b.on('attack', (c) => { if (c.attacker !== u) return; if (u.mem.frncatSecond) doubles++; else others++; });
      const played = run(h, u, skill, 40, castAt(1));
      assert.ok(doubles >= 3 && others >= 3, `${doubles} doubles, ${others} others`);
      const own = fileOf('frncat:t1hit'), n = played.filter((p) => p.f === own).length;
      assert.ok(Math.abs(n - 2 * doubles) <= 1, `S${skill + 1}: ${n} sounds for ${doubles} doubles`);
      const imp = played.filter((p) => /^p_imp/.test(p.f) && p.f !== own).length;
      assert.ok(imp <= others, `S${skill + 1}: ${imp} other impacts for ${others} single hits`);
    }
  });

  test('미틈\'s and 로베르타\'s device moments reach their keys', () => {
    const units = new Map([[1, { def: 'char_4147_mitm' }], [2, { def: 'token_10037_mitm_trshrb' }], [3, { def: 'token_10018_robrta_mach' }], [4, { def: 'char_4228_closur' }], [5, { def: 'token_10066_closur_ourbase' }]]);
    const of = (id) => units.get(id);
    // their keys ride on the kits' events (`k`: test/content/op_mitm.test.js, op_robrta.test.js, op_closur.test.js see them)
    for (const [fx, ex] of [['aoe', { id: 1, skill: 'mitm:s1' }], ['mitmSkill', { id: 2 }], ['mitmReborn', { id: 2 }], ['machRun', { id: 3, form: 'running' }],
      ['shield', { id: 9, src: 4 }], ['disappear', { id: 5 }]]) assert.equal(kitHitKey(fx, ex, of), null, fx);
    for (const k of ['mitm:s1', 'mitm:s2', 'mitm:reborn', 'robrta:run', 'closur:s1block', 'closur:fakedeath']) assert.ok(KIT_HIT_BANKS[k], k);
  });

  // docs/rules/audio.md 「키트가 사건에 싣는 소리 키」: the kits put these keys on their events (`k`) in a real battle — audio.js no
  // longer picks them by charId and skill
  test('the kits\' events carry their sound keys in a battle', () => {
    // [piece, the event kind, its key]; 리프레사·怒潮凛冬·遥·铁钳号·魔王·丰川祥子·澄闪: the battles above
    // and test/audio-diy-pick-sounds.test.js, test/audio-skill-projectiles.test.js hear theirs; 미틈·로베르타·可露希尔·뮤엘시스: test/content
    const cases = [
      ['chess_char_2_10_a', 'drone', 'rockr:funnel'], ['chess_char_3_20_a', 'drone', 'kjera:s2'], ['chess_char_6_18_a', 'droneLock', 'whitw2:mark'],
      ['chess_char_6_18_a', 'drone', 'whitw2:s3lock'], ['chess_char_6_18_a', 'drone', 'whitw2:s3'], ['chess_char_6_13_a', 'airstrike', 'angel2:t1'],
      ['chess_char_5_14_a', 'aoe', 'svash2:s2'], ['chess_char_2_11_a', 'aoe', 'kazema:t1token'],
    ];
    // (菲莱 S2 needs an attacker, 歌蕾蒂娅 S3 and 协律 S2 a board these dummies do not make: test/render/kit-event-fx.test.js reads their kits)
    const missed = [];
    for (const [piece, kind, key] of cases) {
      const { h, castOnce } = sweepBattle({ label: piece, unit: { uid: 1, chessId: piece, row: 10, col: 5 } }, manifest);
      let seen = false;
      for (let i = 0; i < 30 * 20 && !seen; i++) { castOnce(); h.step(); seen = h.eventsOf('fx').some((x) => x[1] === kind && kitKeys(kind, x[4]).includes(key)); }
      if (!seen) missed.push(`${piece} ${kind} ${key}`);
    }
    assert.deepEqual(missed, []);
  });

  // (2026-12-03) the buff / custom-trigger sounds signalFxKey used to pick, and the per-enemy `kn` — a 自选 pick with its skill
  // or a chess piece; [unit, the event kind, its key]; a key the kit puts in a list counts too
  test('the kits\' events carry their buff and trigger sound keys in a battle', () => {
    const diy = (charId, skillIndex) => ({ uid: 1, diy: { slot: 'chess_char_5_diy1_a', charId, skillIndex, uniEquipId: null }, row: 10, col: 5 });
    const chess = (chessId) => ({ uid: 1, chessId, row: 10, col: 5 });
    const cases = [
      [diy('char_4247_oxi', 2), 'overload', 'oxi:s3ovs'], [diy('char_1035_wisdel', 1), 'wisdelOverload', 'wisdel:s2ovs'],
      [diy('char_4204_mantra', 0), 'mantraGate', 'mantra:t2'], [diy('char_4202_haruka', 0), 'shield', 'haruka:t1'],
      [diy('char_4133_logos', 0), 'logosLexicon', 'logos:t1hit'],
      [diy('char_4226_veen', 0), 'mysticStore', 'veen:store'], [diy('char_4046_ebnhlz', 1), 'mysticStore', 'ebnhlz:charge'],
      [diy('char_322_lmlee', 1), 'explode', 'lmlee:s2burst'],
      [diy('char_4065_judge', 1), 'aoe', 'judge:s2hit', 'kn'],
      [chess('chess_char_5_08_a'), 'overload', /^horn:[23]:ovs$/], [chess('chess_char_6_01_a'), 'lock', 'lemuen:s3lock'],
      [chess('chess_char_6_02_a'), 'snow', 'sbell2:snow'], [chess('chess_char_6_06_a'), 'stacks', /^pepe:s3:[123]$/],
      [chess('chess_char_6_11_a'), 'copy', /^mlyss:(melee|range)$/],
      // (2026-12-03) the moments audio.js's event handling used to pick by charId: a key with its delay (`[key, s]`) counts
      [chess('chess_char_6_18_a'), 'drones', 'whitw2:s3born'], [chess('chess_char_3_20_a'), 'drone', 'kjera:s2end'],
      [diy('char_377_gdglow', 0), 'drone', 'gdglow:s1end'], [diy('char_4247_oxi', 2), 'oxiWave', 'oxi:s3fire', 'kn'],
      [diy('char_1015_aglna2', 1), 'dash', 'aglna2:s2begin'], [chess('chess_char_6_16_a'), 'link', 'halo2:s3link'], [chess('chess_char_5_02_a'), 'wake', 'titi:spread', 'kn'],
      // (2026-12-10) 维什戴尔's aftershocks — her shot's own HIT again as it stops, S1's two later projectiles theirs —, 娜仁图亚's boomerang
      // turning back (S2) and caught (S3)
      [diy('char_1035_wisdel', 2), 'kitHit', 'wisdel:n'], [diy('char_1035_wisdel', 2), 'kitHit', 'wisdel:s3'], [diy('char_1035_wisdel', 1), 'kitHit', 'wisdel:s2'],
      [diy('char_1035_wisdel', 0), 'kitHit', 'wisdel:s1'], [diy('char_1035_wisdel', 0), 'kitHit', 'wisdel:shock'], [diy('char_1035_wisdel', 0), 'kitHit', 'wisdel:shock2'],
      [diy('char_4138_narant', 1), 'boomerangAhead', 'narant:comeback'], [diy('char_4138_narant', 2), 'aoe', 'narant:s3stop'],
      // (2026-12-10) 死芒's S2 shot (its ticks below; S1's strike, the upgrades: test/content/op_necras.test.js)
      [diy('char_450_necras', 1), 'kitHit', 'necras:s2'],
    ];
    // (引星棘刺 S3's area: test/audio-skill-projectiles.test.js's battle hears it; 本能的召唤 leaving needs a lured enemy:
    // test/render/kit-event-fx.test.js reads its kit)
    // (卡涅利安·灵知: their real match paths in test/audio-skill-hit-signals.test.js hear their 'charges'; the rest these dummies do
    // not make — 贝洛内·Mon3tr·黍·新约能天使 S3·流明 and the other kits named in docs/rules/audio.md: test/render/kit-event-fx.test.js
    // reads their kits)
    const has = (k, key) => [k].flat(2).some((x) => typeof x === 'string' && (key instanceof RegExp ? key.test(x) : x === key));
    const missed = [];
    for (const [unit, kind, key, field = 'k'] of cases) {
      const { h, castOnce } = sweepBattle({ label: String(key), unit }, manifest);
      let seen = false;
      for (let i = 0; i < 30 * 20 && !seen; i++) { if (key !== 'wisdel:n' || i > 30 * 5) castOnce(); h.step(); seen = h.eventsOf('fx').some((x) => x[1] === kind && has(x[4]?.[field], key)); }
      if (!seen) missed.push(`${unit.chessId ?? unit.diy.charId} ${kind} ${key}`);
    }
    assert.deepEqual(missed, []);
  });

  // 2026-12-10, docs/rules/audio.md 「키트가 사건에 싣는 소리 키」: the events that are no fx carry theirs in a field of their own — the
  // 'swing' 11th, the 'atk' 9th, the 'dmg' 10th; audio.js plays only what they name
  test('the kits\' swings, attacks and hits carry their sound keys in a battle', () => {
    const diy = (charId, skillIndex) => ({ uid: 1, diy: { slot: 'chess_char_5_diy1_a', charId, skillIndex, uniEquipId: null }, row: 10, col: 5 });
    const chess = (chessId) => ({ uid: 1, chessId, row: 10, col: 5 });
    const AT = { swing: 10, atk: 8, dmg: 9 };
    const drone = (e) => e[6] === 2;
    const cases = [
      [chess('chess_char_4_06_a'), 'swing', 'kroos2:t1s', (e) => e[8] === 'T.1'], [chess('chess_char_4_06_a'), 'atk', 'kroos2:t1', (e) => e[4] === 'T.1'],
      [chess('chess_char_5_01_a'), 'atk', 'excu2:t1', (e) => e[4] === 'T.1'], [chess('chess_char_6_01_a'), 'atk', 'lemuen:atkend', (e) => e[3] !== 'none'],
      [chess('chess_char_3_20_a'), 'dmg', 'kjera:funnel', drone], [chess('chess_char_6_18_a'), 'dmg', 'whitw2:funnel', drone],
      // (荒芜拉普兰德's S1 drones: test/content/kits_alt_t6.test.js; 홈바운드·무스 above, 유키 마코토 in test/audio-makoto-sounds.test.js)
      [chess('chess_char_2_10_a'), 'dmg', 'rockr:funnelN', drone], [diy('char_377_gdglow', 0), 'dmg', 'gdglow:funnel', drone],
      [diy('char_4231_clemnt', 0), 'dmg', 'clemnt:t1'], [chess('chess_char_5_15_a'), 'dmg', 'thorn2:s2hit'],
      [chess('chess_char_2_19_a'), 'dmg', 'tinman:s2'], [diy('char_450_necras', 1), 'dmg', 'necras:s2dot'],
    ];
    const missed = [];
    for (const [unit, kind, key, all] of cases) {
      const { h, castOnce } = sweepBattle({ label: key, unit }, manifest);
      const names = (e) => [e[AT[kind]]].flat(2).includes(key);
      let seen = 0, not = 0;
      for (let i = 0; i < 30 * 40 && !(seen && i > 30 * 20); i++) {
        if (i > 30 * 10) castOnce();   // her normal attacks first: a released drone takes the attached one away
        h.step();
        for (const e of h.events.splice(0)) if (e[0] === kind) { if (names(e)) seen++; else if (all?.(e) && !key.startsWith('lemuen')) not++; }
      }
      if (!seen || not) missed.push(`${unit.chessId ?? unit.diy.charId} ${kind} ${key}: ${seen} carry it, ${not} do not`);
    }
    assert.deepEqual(missed, []);
  });

  // 2026-12-10: … and the ones that used to be picked in audio.js by charId: a skill's own strike / swing / shot, its start and end, a
  // deployment, a status. `never`: that event of the unit carries no key then (a hit of 락락's drone, a skill her fall ends)
  test('the kits\' strikes, skills, deployments and statuses carry their sound keys in a battle', () => {
    const all = sweepCases();
    const AT = { swing: 10, atk: 8, dmg: 9, skill: 5, deploy: 4, status: 6, heal: 6 };
    const cases = [
      ['chess_char_5_08_a S3', 'atk', /^horn:3:normal:(melee|ranged)$/], ['chess_char_5_08_a S2', 'atk', /^horn:2:overload:(melee|ranged)$/],
      ['char_4040_rockr S2', 'atk', 'rockr:atk'], ['char_4040_rockr S2', 'dmg', 'rockr:hit'], ['char_4040_rockr S2', 'atk', 'rockr:atko'],
      ['char_4040_rockr S2', 'dmg', 'rockr:hito'],   // (its overload's finish, fx 'kitHit' rockr:ovf: test/sim/feedback3-stunsp.test.js)
      ['char_1035_wisdel S3', 'swing', 'wisdel:s3mark'], ['char_1035_wisdel S1', 'dmg', 'wisdel:s1'], ['char_4037_demetr S2', 'atk', 'demetr:s2atk'],
      ['char_388_mint S2', 'skill', 'mint:s2end'], ['char_484_robrta S2', 'skill', 'robrta:s2end'],
      ['char_1015_aglna2 S1', 'skill', 'aglna2:born'], ['char_1015_aglna2 S1', 'deploy', 'aglna2:born'], ['char_1015_aglna2 S2', 'status', 'aglna2:levitate'],
      ['char_4046_ebnhlz S1', 'deploy', 'ebnhlz:born'], ['chess_char_5_06_a S2', 'dmg', 'etlchi:s2'], ['char_4054_malist S2', 'dmg', 'malist:s2'],
      ['chess_char_5_14_a S3', 'skill', 'svash2:s3born'], ['chess_char_5_14_a S3', 'dmg', 'svash2:s3hit'], ['char_4211_snhunt S2', 'dmg', 'skill'],
    ];
    const missed = [];
    for (const [name, kind, key] of cases) {
      const c = all.find((x) => x.pair === name || x.label === name) ?? { label: name, skill: Number(name.slice(-1)) - 1, unit: { uid: 1, chessId: name.split(' ')[0], skillIndex: Number(name.slice(-1)) - 1, row: 10, col: 5 } };
      const { h, u, castOnce } = sweepBattle(c, manifest);
      if (name.startsWith('chess_char_5_08')) for (const pos of [[10, 8], [10, 9]]) h.spawn('e_d', { pos });   // 号角's range leaves out the tiles beside her
      const names = (e) => [e[AT[kind]]].flat(2).some((k) => typeof k === 'string' && (key instanceof RegExp ? key.test(k) : k === key));
      let seen = false;
      for (let i = 0; i < 30 * 60 && !seen; i++) { castOnce(); h.step(); seen = h.events.splice(0).some((e) => e[0] === kind && names(e)); }
      if (!seen) missed.push(`${name} ${kind} ${key}`);
      if (seen && kind === 'skill' && /s2end$/.test(String(key))) {   // a skill her fall ends sounds none
        u.skill.gainSp(999); u.skill.activate('test'); h.run(0.5);
        assert.ok(u.skill.active, `${name} runs again`);
        h.events.length = 0;
        h.b.kill(u);
        h.step();
        assert.ok(!h.events.some((e) => e[0] === 'skill' && names(e)), `${name}: her fall`);
      }
    }
    assert.deepEqual(missed, []);
  });

  // a buff's own damage has no HIT in the client: the kits' `[]` on it (its sound, if any, is the kit's fx), and a bond's or an item's
  test('a kit\'s buff damage carries the empty `k`, and so does a bond\'s or an item\'s (docs/rules/audio.md 「키트가 사건에 싣는 소리 키」)', () => {
    const all = sweepCases();
    const silent = (e) => Array.isArray(e[9]) && !e[9].length;
    const missed = [];
    for (const name of ['char_1050_chen3 S2', 'char_4182_oblvns S1', 'char_1020_reed2 S3', 'char_4056_titi S3', 'char_4246_dminon S1', 'char_4065_judge S2']) {
      const c = all.find((x) => x.pair === name || x.label === name);
      if (!c) { missed.push(`${name}: no case`); continue; }
      const { h, castOnce } = sweepBattle(c, manifest);
      let seen = false;
      for (let i = 0; i < 30 * 40 && !seen; i++) { castOnce(); h.step(); seen = h.events.splice(0).some((e) => e[0] === 'dmg' && silent(e)); }
      if (!seen) missed.push(name);
    }
    assert.deepEqual(missed, []);
    const { h, u } = sweepBattle({ label: 'proc', unit: { uid: 1, chessId: 'chess_char_5_08_a', row: 10, col: 5 } }, manifest);
    const e = h.b.enemies[0];
    h.events.length = 0;
    h.b.dealDamage(u, e, { amount: 50, type: 'true', tags: ['bond:siracusa', 'addition'] });
    h.b.dealDamage(u, e, { amount: 50, type: 'phys', tags: ['item', 'item:gunknight'] });
    h.b.dealDamage(u, e, { amount: 50, type: 'phys', tags: ['skill'] });
    h.step();
    assert.deepEqual(h.events.filter((x) => x[0] === 'dmg').map(silent), [true, true, false]);
  });

  // 圣聆初雪's snow events name the refresh only when a tile's effect is created anew (its band — none / _01 at 1 layer / _02 at
  // 2–4 / _03 at 5 — appears or changes), never for a kept or an emptied tile (op-sbell2.js flush)
  test('圣聆初雪\'s snow events: the refresh key exactly when a tile effect is created anew', () => {
    const { h } = sweepBattle({ label: 'sbell2', unit: { uid: 1, chessId: 'chess_char_6_02_a', row: 10, col: 5 } }, manifest);
    h.run(60);
    const snow = h.eventsOf('fx').filter((x) => x[1] === 'snow' && Array.isArray(x[4]?.cells));
    const band = (L) => (L >= 5 ? 3 : L >= 2 ? 2 : L >= 1 ? 1 : 0), tiles = new Map();
    let kept = 0, made = 0;
    for (const x of snow) {
      let anew = false;
      for (const [cx, cy, L] of x[4].cells) {
        const k = `${cx},${cy}`, b = band(L);
        if (b && b !== tiles.get(k)) anew = true;
        if (b) tiles.set(k, b); else tiles.delete(k);
      }
      assert.equal(x[4].k === 'sbell2:snow', anew, JSON.stringify(x[4]));
      if (anew) made++; else kept++;
    }
    assert.ok(made > 0 && kept > 0, `both kinds seen (${made} anew, ${kept} kept)`);
  });

  test('로베르타 S2: its end clip\'s ATTACK_FINISH once', () => {
    const { h, u } = field('chess_char_3_19_b', { skill: 1 });
    const { a, played } = managerFor(h, u, 1);
    const f = fileOf('robrta:s2end');
    a.handleBattleEvents([['skill', u.id, 1]]);
    a.handleBattleEvents([['skill', u.id, 0, null, null, 'robrta:s2end']]);
    assert.equal(played.filter((p) => p.f === f).length, 1);
  });

  test('클로저: S2\'s range loop starts once, 0.6 s on, only with her 지휘 센터 up', () => {
    const { h, u, a, skillIndex } = pick('char_4228_closur', 1);
    const fx = () => h.eventsOf('fx').filter((e) => e[1] === 'kitHit' && e[4]?.k === 'closur:range2');
    assert.equal(skillIndex, 1);
    assert.ok(a);
    h.step();
    u.skill.gainSp(u.skill.spCost + 1, 'test');
    assert.ok(u.skill.activate('test'));
    assert.ok(h.runUntil(() => fx().length > 0, 2), 'the loop\'s start');
    assert.equal(fx().length, 1);
  });

  test('쏜즈 더 로드스타: T2\'s sound once as she deploys', () => {
    const { h } = sweepBattle({ label: 'thorn2', unit: { uid: 1, chessId: 'chess_char_5_15_b', row: 10, col: 5 } }, manifest);
    h.step();
    assert.equal(h.eventsOf('fx').filter((e) => e[1] === 'kitHit' && e[4]?.k === 'thorn2:t2').length, 1);
  });

  test('가상적: 관 and 현: the swing sounds the strike once (관 phase 2 its START, 현 its ON at the strike), its REACH at the burst', () => {
    const units = new Map([[1, { def: 'enemy_9021_acduml' }], [2, { def: 'enemy_9021_acduml_2' }], [3, { def: 'enemy_9022_acdumm' }]]);
    const of = (id) => units.get(id);
    // (bosses.js pipeCore sends a swing since 2026-12-16: the 'beam' as it starts sounds nothing more — it sounded the
    // strike when no swing came, and with the swing 관 phase 2's START would sound twice)
    for (const [id, kind] of [[1, 'acdumlStrike'], [2, 'acdumlStrike'], [3, 'acdummStrike']]) assert.equal(kitHitKey('beam', { from: id, kind }, of), null, `${id}`);
    const a = new AudioManager({ win: null, getManifest: () => manifest, random: () => 0 });
    a.ctx = { currentTime: 0 };
    a.voice = () => false;
    const played = [];
    a._play = (url, o) => { played.push({ f: stem(url), delay: o?.delay ?? null }); };
    a.setFieldUnits([{ id: 2, kind: 'enemy', side: 'enemy', spine: 'enemy_9021_acduml_2' }, { id: 3, kind: 'enemy', side: 'enemy', spine: 'enemy_9022_acdumm' }, { id: 9, kind: 'op', side: 'ally', spine: 'char_002_amiya' }]);
    // the kit's events (bosses.js pipeCore): its swing (the 11th field 현's ON key at the strike), then its 'beam'
    a.handleBattleEvents([['swing', 2, 0.833, 'enemy', 0, 9, 0, null, null, 0, null], ['fx', 'beam', 0, 0, { from: 2, to: 9, kind: 'acdumlStrike' }]]);
    const start = manifest.audio.sfx.units.enemy_9021_acduml_2.cues.find((c) => c.at === 's');
    assert.equal(played.filter((p) => p.f === stem(start.u)).length, 1, '관 phase 2: its START once, from its swing');
    played.length = 0;
    a.handleBattleEvents([['swing', 3, 0.5, 'enemy', 0, 9, 0, null, null, 0, [['acdumm:strike', 0.5]]], ['fx', 'beam', 0, 0, { from: 3, to: 9, kind: 'acdummStrike' }]]);
    const on = played.filter((p) => p.f === fileOf('acdumm:strike'));
    assert.equal(on.length, 1, '현: its ON once');
    assert.equal(on[0].delay, 0.5, '현: its ON at the strike');
    assert.equal(kitHitKey('explode', { kind: 'acdumlHit' }, of), 'acduml:reach');
    assert.equal(kitHitKey('explode', { kind: 'acdummHit' }, of), 'acdumm:reach');
    assert.ok(manifest.audio.sfx.kit['acduml:reach'] && manifest.audio.sfx.kit['acdumm:reach']);
  });

  test('a telegraphed enemy skill sounds its impact once when it lands, however long the charge', () => {
    const a = new AudioManager({ win: null, getManifest: () => manifest, random: () => 0 });
    a.ctx = { currentTime: 0 };
    a.voice = () => false;
    const played = [];
    a._play = (url) => { played.push(stem(url)); };
    a.setFieldUnits([{ id: 1, kind: 'op', side: 'ally', spine: 'char_102_texas' }, { id: 2, kind: 'enemy', side: 'enemy', spine: 'enemy_10144_xdelk_2' }]);
    onBattleClock((tick) => {
      tick(1);
      a.handleBattleEvents([['fx', 'enemySkill', 0, 0, { id: 2, ability: 'skill', n: 1 }], ['fx', 'telegraph', 0, 0, { id: 2, ability: 'skill', caster: 2, dur: 8 }]]);
      assert.ok(played.includes('e_atk_snwmsph'), 'its START at the cast');
      played.length = 0;
      tick(9);
      a.handleBattleEvents([['dmg', 1, 2000, 'phys', 0, 2, 0, null]]);
      assert.deepEqual(played, ['e_imp_snwmsph'], 'its HIT, 8 s on');
      played.length = 0;
      tick(30);
      a.handleBattleEvents([['dmg', 1, 10, 'phys', 0, 2, 0, null]]);
      assert.deepEqual(played, [], 'only that once');
    });
  });

  test('a start bank the mode never sounds plays at the cast, attacks or none; one its attack sounds still waits', () => {
    const U = manifest.audio.sfx.units;
    for (const [id, i] of [['char_193_frostl', 1], ['char_488_buildr', 1], ['char_4198_christ', 1], ['char_1027_greyy2', 1], ['char_103_angel', 1]]) {
      assert.ok(!U[id].modes[i].deferStart, `${id} S${i + 1}: its own start`);
    }
    assert.equal(U.char_4132_ascln.modes['0'].deferStart, true, '아스카론 S1: its attack sounds that file');
    const { h, u } = field('chess_char_1_13_b', { skill: 1 });
    h.spawn('enemy_dummy', { pos: [10, 5] });
    const played = run(h, u, 1, 6, castAt(1));
    assert.equal(played.filter((p) => p.f === 'b_char_atkboost').length, 1, '프로스트리프 S2\'s start once, with attacks running');
  });
});

