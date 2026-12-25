// test/audio-shots-in-flight.test.js — every shot sounds its own impact as it lands (docs/rules/audio.md 「공격 소리 신호」 「나는 중인
// 공격」; the client's Projectile.OnHitTarget). The manager once kept one attack per target, the last aimed at it: a shot still in
// flight lost its impact to the next one at the same enemy — another unit's (silent), or the shooter's own in another mode (that
// mode's sound).

import { describe, test } from 'node:test';
import assert from 'node:assert/strict';

import { AudioManager } from '../public/js/audio.js';
import { makeBattle, enemyRec } from './helpers/battleHarness.js';
import { onBattleClock, readData, sweepBattle, sweepCases } from './helpers/audio-sweep.js';

const MANIFEST = readData('assets.json');
const name = (u) => String(u).split('/').pop().replace(/\.\w+$/, '');
const HORN = 'char_4039_horn', GNOSIS = 'char_206_gnosis', LUMEN = 'char_4042_lumen', PTILO = 'char_128_plosis', LEIZI = 'char_306_leizi', CHEN3 = 'char_1050_chen3', NARANT = 'char_4138_narant', SKYFIRE = 'char_180_amgoat';

function manager(units) {
  const a = new AudioManager({ win: null, getManifest: () => MANIFEST, random: () => 0 });
  a.ctx = { currentTime: 0 };
  a.voice = () => false;
  a.battle = () => false;   // the common sounds (heal): not what this file is about
  let played = [];
  a._play = (u) => { played.push(name(u)); };
  a.setFieldUnits(units);
  return { a, heard: (...ev) => { played = []; a.handleBattleEvents(ev); return played; } };
}
const op = (id, spine, skillIndex = 0) => ({ id, kind: 'op', side: 'ally', spine, skillIndex });
/** An attack's 'atk' and a hit of it, by its number `n` (docs/SIM.md: the 'atk' 12th field, the 'dmg' 11th). */
const atk = (src, tgt, kind, n) => ['atk', src, tgt, kind, null, null, null, null, null, null, null, n];
const dmg = (tgt, by, n, { strike = 0, k = null } = {}) => ['dmg', tgt, 50, 'phys', 0, by, 0, strike, null, k, ...(n == null ? [] : [n])];
const foe = (id, spine = 'enemy_1007_slime') => ({ id, kind: 'enemy', side: 'enemy', spine });

describe('the impacts of shots in flight', () => {
  // (on the battle clock: a landing within 100 ms of its shooter's strike sounds as a splash of it anyway)
  test('two shooters aim at one enemy: each impact is its own, whichever lands first', () => onBattleClock((tick) => {
    for (const order of [[1, 2], [2, 1]]) {
      const { heard } = manager([op(1, HORN), op(2, GNOSIS), foe(9)]);
      tick(0);
      heard(['atk', 1, 9, 'arrow'], ['atk', 2, 9, 'bolt']);
      tick(0.5);
      const imp = { 1: 'p_imp_heavygun_n', 2: 'p_imp_iceprick_n' };
      for (const id of order) assert.deepEqual(heard(['dmg', 9, 50, 'phys', 0, id, 0, 0]), [imp[id]], `shooter ${id}, order ${order}`);
    }
  }));

  test('two healers aim at one ally: each heal sounds its own shot', () => {
    const { heard } = manager([op(1, LUMEN), op(2, PTILO), op(3, HORN)]);
    heard(['atk', 1, 3, 'heal'], ['atk', 2, 3, 'heal']);
    assert.deepEqual(heard(['heal', 3, 50, 1]), ['p_imp_fishheal_n']);
    assert.deepEqual(heard(['heal', 3, 50, 2]), ['p_imp_heal_n']);
    assert.deepEqual(heard(['heal', 3, 50, 1]), [], 'one impact per shot');
  });

  test('a silent hit leaves its attack\'s next hits, and the next attack, their own HIT', () => {
    // 첸 더 던스트릭 S2: her sword waves sound through her kit's fx (`k` []); the normal attack after it is no longer S2's
    const { heard } = manager([op(1, CHEN3, 1), foe(9)]);
    heard(['skill', 1, 1], atk(1, 9, 'none', 1), dmg(9, 1, 1, { k: [] }), ['skill', 1, 0]);
    heard(['swing', 1, 0.3, 'none'], atk(1, 9, 'none', 2));
    assert.deepEqual(heard(dmg(9, 1, null, { strike: null, k: [] })), [], 'a buff\'s: of no attack');
    assert.deepEqual(heard(dmg(9, 1, 2)), ['p_imp_hljdswd_n']);
  });

  test('a kit\'s own damage while a shot flies takes none of its impact', () => onBattleClock((tick) => {
    const { heard } = manager([op(1, HORN), foe(9)]);
    heard(atk(1, 9, 'arrow', 1));
    tick(0.1);
    assert.deepEqual(heard(dmg(9, 1, null, { strike: null })), [], 'of no attack: no skill runs to stand in for it');
    tick(0.4);
    assert.deepEqual(heard(dmg(9, 1, 1)), ['p_imp_heavygun_n']);
  }));

  test('a hit of a shot sounds its attack\'s HIT on every unit and however late: the other mode\'s swing started since is not its', () => onBattleClock((tick) => {
    const { heard } = manager([op(1, NARANT, 1), foe(8), foe(9)]);
    heard(['skill', 1, 1], ['swing', 1, 0.3, 'boomerang'], atk(1, 9, 'boomerang', 1));
    tick(0.5);
    const hit = heard(dmg(9, 1, 1));
    assert.equal(hit.length, 1);
    heard(['skill', 1, 0], ['swing', 1, 0.3, 'boomerang'], atk(1, 9, 'boomerang', 2));
    tick(0.55);
    assert.deepEqual(heard(dmg(8, 1, 1)), hit, 'another unit on the way back, 25 ms later');
    assert.notDeepEqual(heard(dmg(9, 1, 2)), hit, 'the normal attack has its own');
  }));

  test('a shot\'s REACH sounds once, whichever of the units it strikes comes first; its next shot\'s again', () => onBattleClock((tick) => {
    // 스카이파이어: ON_PROJECTILE_REACH alone, so a splash on three enemies is one sound (Projectile.OnProjectileReached)
    const { heard } = manager([op(1, SKYFIRE, 1), foe(7), foe(8), foe(9)]);
    let t = 0, n = 0;
    for (const order of [[9, 8, 7], [8, 9, 7]]) {
      tick(t += 2);
      heard(['swing', 1, 0.3, 'bolt'], atk(1, 9, 'bolt', ++n));
      tick(t += 0.5);
      assert.equal(heard(...order.map((x) => dmg(x, 1, n))).length, 1, `struck in the order ${order}`);
      tick(t += 0.5);
      assert.deepEqual(heard(dmg(8, 1, n)), [], 'a later strike of the same projectile');
    }
    heard(['swing', 1, 0.3, 'bolt'], atk(1, 9, 'bolt', ++n), atk(1, 8, 'bolt', n));
    assert.equal(heard(dmg(9, 1, n), dmg(8, 1, n)).length, 2, 'two aimed shots of one attack: each its own REACH');
  }));

  test('a battle: 机械师 S1 sounds its projectile\'s REACH once an attack, though it strikes five times', () => onBattleClock((tick) => {
    const { h, u, a } = sweepBattle(sweepCases().find((c) => c.label === 'char_4230_mcnist S1'), MANIFEST);
    let t = 0, reach = 0, strikes = 0;
    const attacks = new Set();
    a._play = (url) => { if (name(url) === 'p_imp_megnrlg_d') reach++; };
    u.skill.gainSp(999);
    for (let i = 0; i < Math.round(9 / h.b.dt); i++) {
      h.step();
      tick(t += h.b.dt);
      a.ctx.currentTime = t;
      const ev = h.events.splice(0);
      for (const e of ev) if (e[0] === 'dmg' && e[5] === u.id && attacks.size <= 3) { if (e[10] != null) attacks.add(e[10]); else strikes++; }
      a.handleBattleEvents(ev);
    }
    assert.ok(attacks.size >= 3 && strikes >= 24, `${attacks.size} attacks, ${strikes} later strikes`);
    assert.equal(reach, 3, 'three bullets');
  }));

  test('a chain bounce leaves another shooter\'s shot at that enemy its impact', () => onBattleClock((tick) => {
    const { heard } = manager([op(1, HORN), op(2, LEIZI), foe(8), foe(9)]);
    heard(['atk', 1, 9, 'arrow'], ['atk', 2, 8, 'chain_bolt']);
    heard(['dmg', 8, 50, 'arts', 0, 2, 0, 0], ['atk', 8, 9, 'chain', null, 2, 8], ['dmg', 9, 40, 'arts', 0, 2, 0, null]);
    tick(0.5);
    assert.deepEqual(heard(['dmg', 9, 50, 'phys', 0, 1, 0, 0]), ['p_imp_heavygun_n']);
  }));

  test('battles: every attack that lands sounds its shooter\'s impact, with shots of others in the air', () => onBattleClock((tick) => {
    const dummy = enemyRec({ key: 'e_d', hp: 1e9, speed: 0, mass: 0, def: 0, res: 0 });
    // 初雪, 至简 and 锡人 on one enemy
    const units = [['chess_char_3_14_b', 10, 4], ['chess_char_3_13_b', 9, 4], ['chess_char_2_19_b', 11, 4]].map(([chessId, row, col], i) => ({ uid: i + 1, chessId, row, col }));
    const h = makeBattle({ defs: { enemies: { e_d: dummy } }, timeLimit: 900, autoFinish: false, seed: 5, flags: { dpPerSec: 0, dpMax: 999 }, units });
    h.step();
    h.spawn('e_d', { pos: [10, 6] });
    const { heard } = manager([...h.b.allyUnits.map((u) => ({ id: u.id, kind: u.kind === 'token' ? 'token' : 'op', side: 'ally', spine: u.def?.charId ?? u.defId, skillIndex: u.def?.skill?.index })),
      ...h.b.enemies.map((e) => foe(e.id))]);
    const inAir = new Map(), landed = new Map(), silent = [];
    let crossed = 0, t = 0;
    for (let i = 0; i < Math.round(20 / h.b.dt); i++) {
      h.step();
      tick(t += h.b.dt);
      for (const e of h.events.splice(0)) {
        const played = heard(e);
        if (e[0] === 'atk') { for (const [id, x] of inAir) if (id !== e[1]) x.crossed = true; inAir.set(e[1], { crossed: false }); }
        const u = e[0] === 'dmg' && e[7] === 0 && !e[6] && e[9] == null ? h.b.allyUnits.find((x) => x.id === e[5]) : null;
        const cue = u && !u.skill?.active ? MANIFEST.audio.sfx.units[u.def.charId]?.cues?.find((c) => c.at === 'd') : null;
        if (!cue) continue;
        if (inAir.get(u.id)?.crossed) crossed++;
        inAir.delete(u.id);
        landed.set(u.def.charId, (landed.get(u.def.charId) ?? 0) + 1);
        if (!played.includes(name(cue.u))) silent.push([Math.round(t / h.b.dt), u.def.charId, played]);
      }
    }
    assert.equal(landed.size, 3, `all three attack (${[...landed]})`);
    assert.ok(crossed >= 2, `shots overtaken by another unit's (${crossed})`);
    assert.deepEqual(silent, []);
  }));

  test('a battle: each of 레싱 S2\'s two strikes sounds (the second has no attack event of its own)', () => onBattleClock((tick) => {
    const h = makeBattle({ defs: { enemies: { e_d: enemyRec({ key: 'e_d', hp: 1e9, speed: 0, mass: 0, def: 0, res: 0 }) } }, timeLimit: 900, autoFinish: false, seed: 5, flags: { dpPerSec: 0, dpMax: 999 },
      units: [{ uid: 1, diy: { slot: 'chess_char_5_diy1_a', charId: 'char_4011_lessng', skillIndex: 1, uniEquipId: null }, row: 10, col: 5 }] });
    h.spawn('e_d', { pos: [10, 6] });
    const { heard } = manager([op(h.unit(1).id, 'char_4011_lessng', 1), ...h.b.enemies.map((e) => foe(e.id))]);
    let t = 0, strikes = 0, impacts = 0, attacks = 0;
    for (let i = 0; i < Math.round(8 / h.b.dt); i++) {
      h.step();
      tick(t += h.b.dt);
      for (const e of h.events.splice(0)) {
        const n = heard(e).filter((f) => f === 'p_imp_shpbygrd_n').length;
        impacts += n;
        if (e[0] === 'atk') attacks++;
        if (e[0] === 'dmg' && e[7] === 0) { strikes++; assert.equal(n, 1, `strike ${strikes}`); }
      }
    }
    assert.ok(attacks >= 3 && strikes >= 2 * attacks - 1, `two strikes an attack (${strikes} of ${attacks})`);
    assert.equal(impacts, strikes);
  }));
});
