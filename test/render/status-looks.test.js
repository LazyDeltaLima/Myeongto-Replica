// test/render/status-looks.test.js — a status several buffs give at once is drawn by each of them (docs/rules/ui.md 「버프마다 제
// 상태 이펙트」), and a view that opens on a unit already holding statuses draws them (「화면이 열릴 때 걸려 있는 상태」): the sim's
// 'status' events and UnitInfo `status` through render/app/info.js renderInfo and render/fxstatus.js.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createBattleFromSpec } from '../../server/sim/spec.js';
import { DataSource } from '../../server/sim/simdata.js';
import { renderInfo } from '../../public/js/render/app/info.js';
import { statusSource, wantedStatusFx } from '../../public/js/render/fxstatus.js';
import { makeBattle, enemyRec } from '../helpers/battleHarness.js';
import { PLAYS } from '../helpers/fxPlays.js';
import { DATA } from '../match/harness.js';
import { atPrep, normalSpec, opsOf } from '../match/ascension-relics-board.js';

const WHY = 'docs/rules/ui.md 「버프마다 제 상태 이펙트」';
const MEDIC = 'chess_char_2_02_a';   // 赫默
const setup = () => {
  const h = makeBattle({
    defs: { enemies: { enemy_dummy: enemyRec({ key: 'enemy_dummy', hp: 1e9, speed: 0, atk: 0 }) } }, autoFinish: false, timeLimit: 60, seed: 1,
    units: [{ chessId: MEDIC, row: 9, col: 4, dir: 'RIGHT' }], enemies: [{ key: 'enemy_dummy', pos: [9, 9] }],
  });
  h.run(0.5);
  return { h, op: h.unit(MEDIC), e: h.b.aliveEnemies()[0] };
};
/** A stand-in applier of another operator. */
const by = (op, id, spine) => Object.create(op, { id: { value: id }, def: { value: { ...op.def, spine } } });
const drawn = (held, info = {}) => [...wantedStatusFx({ info, isEnemy: true, alive: true, flags: 0, charge: 0, sp: 0, spMax: 0,
  statuses: new Set(held.keys()), statusFrom: held }, new Map(), null, PLAYS).values()].map((s) => s[1]).sort();
/** What a view shows of unit `id` after the 'status' events so far. */
const live = (h, id) => {
  const held = new Map();
  for (const x of h.eventsOf('status')) if (x[1] === id) { if (x[3]) held.set(x[2], statusSource(new Map(), x)); else held.delete(x[2]); }
  return drawn(held);
};
/** … and a view opened now, from the field meta. */
const opened = (h, id) => drawn(renderInfo(JSON.parse(JSON.stringify(h.b.fieldMeta().units.find((u) => u.id === id)))).status);

test('two buffs give one status: both effects, each for its own time; a view opened meanwhile shows the same', () => {
  const { h, op, e } = setup();
  const see = (want, what) => { assert.deepEqual(live(h, e.id), want, `${what} — ${WHY}`); assert.deepEqual(opened(h, e.id), want, `${what}, opened now`); };
  h.b.applyStatus(e, 'stun', { duration: 3, source: op });
  see(['buff_stun'], 'the shared 晕眩');
  h.b.applyStatus(e, 'stun', { duration: 1, source: op, fxTag: 'mostma_s_1' });
  see(['buff_stun', 'mostma_skill_02_buff'], '莫斯提马 S2 hits the stunned enemy');
  h.run(1.5);
  assert.ok(e.s.flags.stun);
  see(['buff_stun'], 'hers ran out');
  h.b.applyStatus(e, 'stun', { duration: 4, source: op, fxTag: 'mostma_s_1' });
  h.run(2);
  see(['mostma_skill_02_buff'], 'the first ran out, hers prolongs the 晕眩');
  const n = h.eventsOf('status').length;
  h.b.applyStatus(e, 'stun', { duration: 4, source: op, fxTag: 'mostma_s_1' });
  assert.equal(h.eventsOf('status').length, n, 'the same buff again sends nothing');
  h.run(4.5);
  see([], 'the 晕眩 is over');
});

test('two operators\' 束缚, whose effect goes by the applier; one buff beside another of its own key', () => {
  const { h, op, e } = setup();
  h.b.applyStatus(e, 'bind', { duration: 2, source: by(op, 901, 'char_469_indigo') });
  h.b.applyStatus(e, 'bind', { duration: 5, source: by(op, 902, 'char_4087_ines') });
  assert.deepEqual(opened(h, e.id), ['indigo_buff_01_start', 'ines_imprison_01'], WHY);
  h.run(2.5);
  assert.deepEqual(opened(h, e.id), ['ines_imprison_01']);
  const own = h.b.addBuff(e, { key: 'x:sleep', status: 'sleep', visible: true, fxTag: 'blemsh_s_2[sleep]' });
  h.b.applyStatus(e, 'sleep', { duration: 5, source: op });
  assert.deepEqual(live(h, e.id).filter((k) => /sleep|blemsh/.test(k)), ['blemsh_skill_02_buff_02', 'buff_sleep']);
  h.b.removeBuff(e, own);
  assert.deepEqual(live(h, e.id).filter((k) => /sleep|blemsh/.test(k)), ['buff_sleep']);
});

test('a stack count sent to the screen comes with the field meta (麻痹 at 3)', () => {
  const { h, op, e } = setup();
  h.b.applyStatus(e, 'palsy', { value: 3, source: op });
  assert.deepEqual(opened(h, e.id), ['common_061_numb_03']);
});

test('real match path: 双模机械臂\'s and 天师古鼎\'s lasting effects, given as the battle is made, come with the unit\'s \'spawn\'', () => {
  for (const [item, key, prefab] of [['chess_item_5_03_e_a', 'item:dualArm', 'map_act1autochess_chaosbuff_01'], ['chess_item_6_03_e_a', 'item:cauldron', 'trap_acarm40_buff']]) {
    const { m, ps } = atPrep();
    const spec = JSON.parse(JSON.stringify(normalSpec(m, ps)));
    const yan = Object.values(DATA.chess).find((x) => x.visible && !x.isGolden && !x.isDiy && x.position === 'MELEE' && x.bonds?.includes('yanShip'));
    for (const u of spec.players[0].units) Object.assign(u, { chessId: yan.chessId ?? yan.id, skillIndex: 0, items: [item] });
    const b = createBattleFromSpec(spec, new DataSource(DATA, null), { recordEvents: true, quiet: true });
    b.drainEvents();   // (public/js/battle/runner.js show)
    while (b._prebuilt !== null) b.step();
    const wear = opsOf(b, ps).filter((u) => u.buffs.some((x) => x.key === key));
    assert.ok(wear.length > 0, `${item}: someone carries its buff`);
    const spawned = new Map(b.drainEvents().filter((x) => x[0] === 'spawn').map((x) => [x[1].id, renderInfo(x[1])]));
    for (const u of wear) assert.ok(drawn(spawned.get(u.id).status, { defId: u.defId }).includes(prefab), `${key} on ${u.defId}`);
  }
});
