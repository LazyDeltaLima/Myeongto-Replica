// The effect of a bond layer gain in 盟约 (docs/rules/fx.md 「특질 발동 이펙트」): the sim's ['tplfx', unit, common_067_trail_01],
// once per trigger that added layers, on the unit the client's AutoChessTriggerGarrisonAbility names — a 特质's holder, the
// operator 阿戈尔 devours, the operator knocked out under 克莱门莎's strategy.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { makeBattle, chessRec, enemyRec } from '../helpers/battleHarness.js';

const read = (f) => JSON.parse(readFileSync(new URL(`../../data/${f}.json`, import.meta.url), 'utf8'));
const TRAIL = 'common_067_trail_01';
const op = (id, o = {}) => chessRec({ id, profession: 'WARRIOR', bonds: [], tier: 1, rangeGrid: [[0, 0]], ...o, stats: { maxHp: 20000, atk: 1000, def: 0, res: 0, aspd: 100, bat: 1, blockCnt: 1, ...o.stats } });
const on = (layers = 0, thresholds = [3]) => ({ count: 3, active: true, tier: 1, layers, thresholds });
const trails = (h) => h.eventsOf('tplfx').filter((e) => e[2] === TRAIL).map((e) => e[1]);

test('the data: every bond and every bond 特质 names the season\'s effect, no other 特质 of 盟约 has one', () => {
  for (const [dir, name] of [['', TRAIL], ['seasons/act3autochess/', 'map_v079_buff01']]) {
    assert.deepEqual([...new Set(Object.values(read(`${dir}bonds`)).map((b) => b.gainEffect))], [name]);
    assert.deepEqual([...new Set(Object.values(read(`${dir}garrisons`)).filter((g) => g.eventTypeIcon === 'icon_bond').map((g) => g.eventEffect))], [name]);
  }
  assert.ok(Object.values(read('garrisons')).every((g) => g.eventTypeIcon === 'icon_bond' || g.eventEffect === null));
});

test('a battle 特质: one light over its holder per trigger, however many bonds rose; none when no bond is active', () => {
  const g = Object.values(read('garrisons')).find((x) => x.bbStr.key === 'act2autochess_gar_event_onstart' || x.effectKey === 'act2autochess_gar_event_onstart');
  assert.ok(g, 'an onstart 特质');
  const run = (bonds) => {
    const h = makeBattle({ defs: { chess: { h_a: { ...op('h_a', { bonds: ['yanShip', 'preciShip'] }), garrisonIds: [g.garrisonId] } } }, units: [{ chessId: 'h_a', row: 10, col: 4 }], bonds, enemies: [], timeLimit: 999, autoFinish: false });
    h.run(1);
    return h;
  };
  const h = run({ yanShip: on(), preciShip: on() }), gains = h.eventsOf('layer');
  assert.ok(gains.length >= 1, `premise: ${g.garrisonId} added layers`);
  assert.deepEqual(trails(h), [h.unit('h_a').id]);
  assert.deepEqual(trails(run({})), []);
});

test('阿戈尔: a light on each unit devoured, once', () => {
  const chess = { g1_a: op('g1_a', { bonds: ['egirShip'] }), g2_a: op('g2_a', { bonds: ['egirShip'] }), f_a: op('f_a', { tier: 4 }) };
  const h = makeBattle({ defs: { chess }, units: [{ chessId: 'g1_a', row: 10, col: 3 }, { chessId: 'g2_a', row: 10, col: 4 }, { chessId: 'f_a', row: 10, col: 5 }], bonds: { egirShip: on(10, [3, 5]) }, enemies: [], timeLimit: 999, autoFinish: false });
  h.step(1);
  assert.equal(h.eventsOf('layer').length, 2);
  assert.deepEqual(trails(h).sort(), ['g2_a', 'f_a'].map((id) => h.unit(id).id).sort());
});

test('克莱门莎 崇高牺牲: a light on the operator knocked out, only while the bond is active', () => {
  const run = (bonds) => {
    const h = makeBattle({ defs: { chess: { e_a: op('e_a', { bonds: ['egirShip'], tier: 3 }) }, enemies: { foe: enemyRec({ key: 'foe', hp: 1e7, speed: 0, atk: 0 }) } }, units: [{ chessId: 'e_a', row: 10, col: 4 }], bonds, bandId: 'band_clementia', enemies: [{ key: 'foe', pos: [10, 9] }], timeLimit: 999, autoFinish: false });
    h.step(2);
    const u = h.unit('e_a');
    h.b.dealDamage(h.b.enemies[0], u, { amount: 1e6, type: 'true' });
    return [trails(h), u.id];
  };
  const [seen, id] = run({ egirShip: on() });
  assert.deepEqual(seen, [id]);
  assert.deepEqual(run({})[0], []);
});
