// The summons that fall without dying and come back on their tile (a RallyPoint: 伺夜's 狼群, 渡桥's 樱桃三号, 可露希尔's 指挥中心;
// 缪尔赛思's 流形 in test/content/tokens_summons.test.js): the fall has no ON_UNIT_DEAD — only the sound its own buff makes — and
// the rise no ON_UNIT_BORN (docs/rules/audio.md 「재능·소환물 능력 소리」). Real kits' battles heard through the AudioManager:
// what sounds, how often and when.

import { test } from 'node:test';
import assert from 'node:assert/strict';

import { makeBattle } from './helpers/battleHarness.js';
import { onBattleClock, readData } from './helpers/audio-sweep.js';
import { field as seasonField } from './helpers/seasonPieces.js';
import { getDefaultSource, hasGeneratedData } from '../server/sim/simdata.js';
import { AudioManager } from '../public/js/audio.js';

const WOLF = 'token_10028_vigil_wolf', CAR = 'token_10037_mitm_trshrb', BASE = 'token_10066_closur_ourbase';
const manifest = readData('assets.json');
const SFX = manifest?.audio?.sfx;
const skip = hasGeneratedData() && SFX?.kit?.['vigil:enhance'] ? false : 'no generated data / asset manifest';
const file = (u) => String(u).split('/').pop();

/** Runs `h` to time `until`, `at` = [[time, fn], …] on the way; the sounds played as [file, time] (a delayed one when it is due). */
function hear(h, until, at = []) {
  const a = new AudioManager({ win: null, getManifest: () => manifest, random: () => 0 });
  a.ctx = { currentTime: 0 };
  a.voice = () => false;
  a.setFieldUnits([]);
  const played = [];
  a._play = (url, o) => {
    const p = { f: file(url), t: h.b.time + (o?.delay ?? 0) };
    played.push(p);
    return () => { if (p.t > h.b.time) played.splice(played.indexOf(p), 1); };
  };
  const todo = at.slice();
  onBattleClock((tick) => {
    const batch = () => { tick(h.b.time); a.handleBattleEvents(h.events.splice(0)); };
    batch();
    while (h.b.time < until) {
      while (todo.length && h.b.time + 1e-9 >= todo[0][0]) todo.shift()[1]();
      h.step();
      batch();
    }
  });
  assert.equal(h.b.errors.length, 0, JSON.stringify(h.b.errors[0]));
  return (url) => played.filter((p) => p.f === file(url)).map((p) => Math.round(p.t * 2) / 2);
}
const TOKEN_DEAD = '/b_char_tokendead.mp3';
const die = (h, u) => h.b.dealDamage(null, u, { amount: 1e9, type: 'true' });

test('狼群: its ON_UNIT_BORN at a deployment only, vigil_wolf_enhance as each further wolf comes, its fall [fakedeath] alone', { skip }, () => {
  const ds = getDefaultSource(), id = 'chess_char_3_19_a';
  const iv = ds.getToken(WOLF, id).talents.map((t) => t.bb['vigil_wolf_t_1_enhance[trigger].interval']).find((x) => x != null);
  for (const piece of [false, true]) {   // the kit's own pack, and a piece placed in the prep phase (content/tokens.js)
    const h = makeBattle({
      defs: { chess: { [id]: { ...ds.rawChess(id), garrisonIds: [] } } }, timeLimit: 300, autoFinish: false, flags: { dpPerSec: 0 },
      units: piece ? [{ chessId: id, row: 12, col: 3, uid: 1 }, { kind: 'token', tokenId: WOLF, ownerUid: 1, row: 11, col: 5, uid: 2 }] : [{ chessId: id, row: 10, col: 3, uid: 1 }],
    });
    h.step();
    const u = h.unit(1), pack = () => u.trait.reinforcement;
    const fall = iv + 3, back = fall + iv + 1, left = back + iv + 3;   // it stands 1 s (its switch) after the interval
    const heard = hear(h, left + 8, [
      [fall, () => { for (let i = 0; i < 3; i++) die(h, pack()); assert.ok(!pack().alive && !pack().removed, '3 wolves: the third hit is its fall'); }],
      [left, () => die(h, u)],                                           // 伺夜 leaves with his pack,
      [left + 1, () => h.b.redeploy(u, { free: true })],                  // a fresh one with him
      [left + 4, () => die(h, u)],
      [left + 5, () => h.b.redeploy(u, { free: true })],
      [left + 5.5, () => die(h, u)],                                     // … gone before its switch ends: its second wolf never comes
    ]);
    const tag = piece ? 'piece' : 'kit pack';
    assert.deepEqual(heard(SFX.units[WOLF].born), [0, left + 1, left + 5], `${tag}: born at each deployment, not as it comes back`);
    assert.deepEqual(heard(SFX.kit['vigil:enhance']), [1, 1 + iv, back + iv, left + 2], `${tag}: the second wolf as the switch ends, the third an interval later; back with one`);
    assert.deepEqual(heard(SFX.kit['vigil:fakedeath']), [fall], `${tag}: its fall, not a lost wolf's nor its leaving`);
    assert.deepEqual(heard(TOKEN_DEAD), [left, left + 4, left + 5.5], `${tag}: a death only as it leaves with him (die_to_kill_token), not its fall`);
  }
});

test('樱桃三号: its fall is silent (trshrb_t_1[fakedeath] has no bank), its switch cast sounds; a 残骸 knocked out dies', { skip }, () => {
  const { h } = seasonField('chess_char_2_17_a', { skill: 1, others: [{ uid: 2, kind: 'token', tokenId: CAR, ownerUid: 1, row: 10, col: 6 }] });
  h.unit(1).skill.locked = true;
  const waste = () => h.b.allyUnits.find((t) => t.defId === CAR && t.mem.mitmWaste && t.alive);
  const heard = hear(h, 25, [[3, () => die(h, h.unit(2))], [5, () => { assert.ok(waste(), 'a 残骸 stands'); die(h, waste()); }]]);
  assert.ok(h.unit(2).alive, 'it came back');
  assert.deepEqual(heard(TOKEN_DEAD), [5], 'the 残骸\'s death only');
  assert.equal(heard(SFX.kit['mitm:reborn']).length, 2, 'trshrb_switch at its deployment and its return');
});

test('指挥中心: its fall [fake_death] alone, its return silent', { skip: skip || (SFX.kit['closur:fakedeath'] ? false : 'no 指挥中心 sounds') }, () => {
  const h = makeBattle({
    timeLimit: 300, autoFinish: false, flags: { dpPerSec: 0 },
    units: [{ uid: 1, diy: { slot: 'chess_char_5_diy1_a', charId: 'char_4228_closur', skillIndex: 0, uniEquipId: null }, row: 10, col: 4 }, { uid: 2, kind: 'token', tokenId: BASE, ownerUid: 1, row: 10, col: 6 }],
  });
  h.step();
  const heard = hear(h, 25, [[3, () => die(h, h.unit(2))], [22, () => { assert.ok(h.unit(2).alive, 'it came back'); die(h, h.unit(1)); }]]);
  assert.deepEqual(heard(SFX.kit['closur:fakedeath']), [3]);
  assert.deepEqual(heard(TOKEN_DEAD), [22], 'a death only as it leaves with her (die_to_kill_token)');
  assert.deepEqual(heard(SFX.units[BASE].born), [0]);
});
