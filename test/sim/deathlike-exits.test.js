// test/sim/deathlike-exits.test.js — an exit that is no knock-out is a death in the client's sense or a silent one
// (docs/rules/sim.md 「죽음인 퇴장과 조용한 퇴장」): Battle.retreat `dying` → the 'die' tuple's fourth item → shared/protocol.js
// dieIsDeath, which the sound, the dead effect and the model's dead state read. (That every caller states `dying` is the
// parameter's type: `npm run typecheck`.)

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { makeBattle } from '../helpers/battleHarness.js';
import { dieIsDeath } from '../../shared/protocol.js';
import { deathSfxUrl } from '../../public/js/audio.js';
import { showsDeathFx } from '../../public/js/render/app/info.js';

const manifest = JSON.parse(readFileSync(new URL('../../data/assets.json', import.meta.url), 'utf8'));
const STAGE = 'act2autochess_m01';

/** The 'die' tuples of `id` while `h` runs up to `s` seconds (collected before the harness drains them). */
function dieOf(h, u, s) {
  const out = [];
  const ev = h.b._ev;
  h.b._ev = function (e) { if (e[0] === 'die' && e[1] === u.id) out.push(e); return ev.call(this, e); };
  h.runUntil(() => !u.alive, s);
  h.b._ev = ev;
  return out;
}

test('a summon\'s time running out: a death by suicide_after_buff[switch_to_dead], a silent exit by 医疗探机\'s skcom_withdraw', () => {
  for (const [owner, id, s, dead] of [
    ['chess_char_6_04_a', 'token_10017_skadi2_dedant', 30, true],
    ['chess_char_4_05_a', 'token_10011_beewax_oblisk', 60, true],
    ['chess_char_2_02_a', 'token_10000_silent_healrb', 30, false],
  ]) {
    const h = makeBattle({ stageId: STAGE, units: [{ chessId: owner, row: 11, col: 4, uid: 1 }, { kind: 'token', tokenId: id, row: 10, col: 8, ownerUid: 1 }] });
    h.step();
    const t = h.b.allyUnits.find((u) => u.defId === id);
    assert.ok(t?.alive, id);
    const ev = dieOf(h, t, s);
    assert.deepEqual(ev, [dead ? ['die', t.id, 'expired', 1] : ['die', t.id, 'expired']], id);
    assert.equal(dieIsDeath(ev[0]), dead, id);
  }
});

test('耀骑士临光 S2\'s end (nearl2_s_2[withdraw], _switchToDeadState) is a death: the knock-down sound, and Touch\'s 超脱 (ON_OWNER_KILLED) gives its SP', () => {
  const h = makeBattle({ stageId: STAGE, units: [
    { chessId: 'chess_char_6_17_a', row: 10, col: 4, uid: 1, skillIndex: 1 },
    { chessId: 'chess_char_5_11_a', row: 10, col: 3, uid: 2, standIn: true },
  ], autoFinish: false });
  h.step();
  const u = h.unit(1), touch = h.unit(2);
  assert.equal(u.skill.id, 'skchr_nearl2_2');
  const gains = [];
  h.b.on('spGain', (c) => { if (c.unit === touch && c.reason === 'talent') gains.push(c.amount); });
  if (!u.skill.active) u.skill.activate('test', { free: true });
  h.b.on('death', (c) => { if (c.unit === u) gains.push(['exit', c.reason, c.dying]); }, { priority: 1e6 });
  const ev = dieOf(h, u, 60);
  assert.deepEqual(ev, [['die', u.id, 'retreat', 1]]);
  const at = gains.findIndex((g) => Array.isArray(g));
  assert.deepEqual(gains.slice(at, at + 2), [['exit', 'retreat', true], 5], '超脱');
  const info = { side: 'ally', kind: 'op', def: 'char_1014_nearl2', defId: u.defId };
  assert.equal(typeof deathSfxUrl(manifest, info, { dead: dieIsDeath(ev[0]) }), 'string');
});

test('a silent exit has no sound and no death particles, whatever the unit', () => {
  const ev = ['die', 1, 'expired'];
  for (const info of [{ side: 'ally', kind: 'token', def: 'token_10040_siege2_vlion', defId: 'token_10040_siege2_vlion' }, { side: 'ally', kind: 'op', def: 'char_1014_nearl2', defId: 'chess_char_6_17_a' }]) {
    assert.equal(deathSfxUrl(manifest, info, { dead: dieIsDeath(ev) }), null);
    assert.equal(typeof deathSfxUrl(manifest, info, { dead: dieIsDeath([...ev, 1]) }), 'string');
    assert.equal(showsDeathFx(info, false, dieIsDeath(ev)), false);
    assert.equal(showsDeathFx(info, false, dieIsDeath(['die', 1, 'killed'])), true);
  }
});
