// The effect of a bond layer gain in 盟约 (docs/rules/fx.md 「특질 발동 이펙트」): the sim's ['tplfx', unit, common_067_trail_01],
// once per trigger that added layers, on the unit the template's node names — a 特质's holder, the operator 阿戈尔 devours,
// the operator knocked out under 克莱门莎's strategy; 规程's chain link on the 乌萨斯 member that knocks a unit out and on the
// wearer of 多功能补剂. The last test keeps every gain on the two entry points that show it.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { makeBattle, chessRec, enemyRec } from '../helpers/battleHarness.js';
import { ACT3 } from '../helpers/seasonPieces.js';
import { DataSource, getDefaultSource } from '../../server/sim/simdata.js';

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

/** A battle on 规程's data with enemies that stand still at `foes` ([r, c]). */
function regulation({ chess, units, bonds, foes }) {
  const data = new DataSource({ ...ACT3, chess: { ...ACT3.chess, ...chess }, enemies: { ...ACT3.enemies, foe: enemyRec({ key: 'foe', hp: 1e7, speed: 0, atk: 0 }) } }, getDefaultSource());
  const h = makeBattle({ data, units, bonds, enemies: foes.map((pos) => ({ key: 'foe', pos })), timeLimit: 999, autoFinish: false });
  h.step(2);
  return h;
}
const links = (h) => h.eventsOf('tplfx').filter((e) => e[2] === 'map_v079_buff01').map((e) => e[1]);

test('规程 乌萨斯: the chain link over the member that knocks a unit out — one for a crowd at once, none without a gain', () => {
  const chess = { u_a: op('u_a', { bonds: ['ursusShip'] }), v_a: op('v_a', { bonds: ['ursusShip'] }), n_a: op('n_a') };
  const units = [{ chessId: 'u_a', row: 10, col: 3 }, { chessId: 'v_a', row: 10, col: 4 }, { chessId: 'n_a', row: 11, col: 3 }];
  const fight = (layers, active = true) => regulation({ chess, units, bonds: { ursusShip: { ...on(layers), active } }, foes: [[12, 9], [12, 9], [12, 9], [12, 9]] });
  const kill = (h, by) => h.b.dealDamage(by, h.b.enemies.find((e) => e.alive), { amount: 1e9, type: 'true' });

  const h = fight(0), u = h.unit('u_a'), v = h.unit('v_a');
  assert.deepEqual(links(h), [], 'premise: none before a knock-out');
  kill(h, u); kill(h, u); kill(h, v);
  assert.equal(h.eventsOf('layer').length, 3, 'every knock-out gains');
  assert.deepEqual(links(h), [u.id, v.id], 'one each at that moment');
  h.step(2);
  kill(h, u);
  assert.deepEqual(links(h), [u.id, v.id, u.id], 'a later one again');

  const other = fight(0);
  kill(other, other.unit('n_a'));
  assert.deepEqual(links(other), [], 'not a member');
  const full = fight(999);
  kill(full, full.unit('u_a'));
  assert.deepEqual([links(full), full.eventsOf('layer').length], [[], 0], 'the cap leaves no gain');
  const off = fight(0, false);
  kill(off, off.unit('u_a'));
  assert.deepEqual(links(off), [], 'the bond is off');
});

test('规程 多功能补剂: the chain link over its wearer, one per gain however many bonds rose, none past its limit', () => {
  const h = regulation({
    chess: { t_a: op('t_a', { bonds: ['ursusShip', 'kazimierzShip'], stats: { atk: 0 } }) },
    units: [{ chessId: 't_a', row: 10, col: 4, items: ['chess_item_3_13_e_a'] }], bonds: { ursusShip: on(), kazimierzShip: on() }, foes: [[12, 9]],
  });
  const u = h.unit('t_a'), hit = () => h.b.dealDamage(u, h.b.enemies[0], { amount: 100, type: 'true' });
  hit();
  assert.equal(h.eventsOf('layer').length, 2, 'two bonds rose');
  assert.deepEqual(links(h), [u.id]);
  for (let i = 0; i < 20; i++) { h.step(1); hit(); }
  assert.equal(h.b.tempLayerGainsOf('p1').ursusShip, 12, 'premise: its limit in a battle');
  assert.equal(links(h).length, 12);
});

test('every gain goes through the entry points that show the effect: S.gainLayers in a battle, ctx.addLayers with `over` in the prep', () => {
  const root = new URL('../../server/', import.meta.url);
  const files = readdirSync(root, { recursive: true }).map((f) => String(f).replaceAll('\\', '/')).filter((f) => f.endsWith('.js'));
  const battle = [], prep = [], bare = [];
  for (const f of files) {
    readFileSync(new URL(f, root), 'utf8').split('\n').forEach((line, i) => {
      if (/^\s*(\/\/|\*|\/\*)/.test(line)) return;
      if (/\bbattle\.addLayers\(/.test(line)) battle.push(f);
      if (!/\bctx\.addLayers\(/.test(line)) return;
      prep.push(f);
      // a 特质's own piece shows its 特质's effect (EffectDispatcher._traitFx)
      if (!f.startsWith('sim/content/garrisons/prep/') && !/\bover: /.test(line)) bare.push(`${f}:${i + 1}`);
    });
  }
  assert.deepEqual(battle, ['sim/content/support/index.js'], 'a battle gain calls S.gainLayers, which shows the effect (docs/rules/fx.md 「특질 발동 이펙트」)');
  assert.ok(prep.length >= 10, 'the scan found the prep gains');
  assert.deepEqual(bare, [], 'a prep gain names the piece it comes from (`over: uid`), or `over: null` when it is of no one piece (docs/rules/fx.md 「특질 발동 이펙트」)');
});
