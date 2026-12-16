// test/render/season-pieces-fx.test.js — the official effects of the 规程 season's pieces on the real effect layer (dry)
// (docs/rules/fx.md 「규정 기물의 이펙트 연결」): each plays its client prefab at the moment and on the unit the client names.

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { NO_DATA, withLayer } from '../helpers/fxDryLayer.js';
import { kitOfficialPlan } from '../../public/js/render/fx/kitofficial.js';
import { fxEvent } from '../helpers/fxEvent.js';
import { wantedStatusFx } from '../../public/js/render/fxstatus.js';
import { keyPlays } from '../helpers/fxBindings.js';
import { readFileSync } from 'node:fs';

const count = (list, n) => list.filter((x) => x.split('@')[0] === n).length;

test('사일런스 더 패러디그매틱 S3: 不死 shows slent2_skill_03_buff_02 on the ally it saves, not on her at the cast', { skip: NO_DATA }, () => withLayer(async ({ layer, unit, take }) => {
  const views = new Map([[1, unit(1, 'ally', 'char_1031_slent2', 0, 2)], [5, unit(5, 'ally', 'char_002_amiya', 1)]]);
  layer.onEvent(['skill', 1, 2], views);
  assert.equal(count(take(), 'slent2_skill_03_buff_02'), 0, 'not at the cast');
  layer.onEvent(fxEvent('undying', { x: 1, y: 0, id: 5, src: 1, duration: 5 }), views);
  assert.equal(count(take(), 'slent2_skill_03_buff_02'), 1);
}));

test('외드레르 S1 / S3: hodrer_s[heal]\'s hodrer_skill_01_buff_01 on him as the attack heals him', { skip: NO_DATA }, () => withLayer(async ({ layer, unit, take }) => {
  const views = new Map([[1, unit(1, 'ally', 'char_4088_hodrer', 0, 0)]]);
  layer.onEvent(['heal', 1, 120, 1, [['hodrer_s[heal]', 1]]], views);
  assert.equal(count(take(), 'hodrer_skill_01_buff_01'), 1);
  layer.onEvent(['heal', 1, 120, 1], views);
  assert.equal(count(take(), 'hodrer_skill_01_buff_01'), 0, 'not another heal');
}));

test('메커니스트 S2: its 屏障 breaking plays _end on the holder while the skill runs, _end_02 after it', { skip: NO_DATA }, () => withLayer(async ({ layer, unit, take }) => {
  const views = new Map([[1, unit(1, 'ally', 'char_4230_mcnist', 0, 1)], [5, unit(5, 'ally', 'char_002_amiya', 1)]]);
  layer.onEvent(fxEvent('shieldBreak', { x: 1, y: 0, id: 5, src: 1, on: 1 }), views);
  const a = take();
  assert.deepEqual([count(a, 'mcnist_skill_02_buff_01_end'), count(a, 'mcnist_skill_02_buff_01_end_02')], [1, 0], `${a}`);
  layer.onEvent(fxEvent('shieldBreak', { x: 1, y: 0, id: 5, src: 1, on: 0 }), views);
  const b = take();
  assert.deepEqual([count(b, 'mcnist_skill_02_buff_01_end'), count(b, 'mcnist_skill_02_buff_01_end_02')], [0, 1], `${b}`);
}));

test('아미야 의료 형태: her trait heal plays amiya3_characteristic_01_hit on the ally; S1 amiya3_skill_01_range on her at each damage, not at the cast', { skip: NO_DATA }, () => withLayer(async ({ layer, unit, take }) => {
  const views = new Map([[1, unit(1, 'ally', 'char_1037_amiya3', 0, 0)], [5, unit(5, 'ally', 'char_002_amiya', 1)]]);
  layer.onEvent(['heal', 5, 80, 1, [['trait', 1]]], views);
  assert.equal(count(take(), 'amiya3_characteristic_01_hit'), 1);
  layer.onEvent(['skill', 1, 1], views);
  assert.equal(count(take(), 'amiya3_skill_01_range'), 0, 'not at the cast');
  layer.onEvent(fxEvent('kitHit', { x: 0, y: 0, id: 1, k: 'amiya3:s1' }), views);
  assert.equal(count(take(), 'amiya3_skill_01_range'), 1);
}));

test('체스트넛 S2: a heal on the same ally as the one before it (the \'atk\' signal \'Second\') hits with chnut_skill_02_hit_02, a first one with _hit_01', { skip: NO_DATA }, () => withLayer(async ({ layer, unit, take }) => {
  const views = new Map([[1, unit(1, 'ally', 'char_4041_chnut', 0, 1)], [5, unit(5, 'ally', 'char_002_amiya', 1)]]);
  layer.onEvent(['skill', 1, 1], views);
  take();
  const hits = () => { const a = take(); return [count(a, 'chnut_skill_02_hit_01'), count(a, 'chnut_skill_02_hit_02')]; };
  layer.onEvent(['atk', 1, 5, 'heal'], views);
  layer.onEvent(['heal', 5, 80, 1], views);
  assert.deepEqual(hits(), [1, 0], 'the first heal of the skill');
  layer.update(1);
  layer.onEvent(['atk', 1, 5, 'heal', 'Second'], views);
  layer.onEvent(['heal', 5, 80, 1], views);
  assert.deepEqual(hits(), [0, 1], 'the same ally again: projectile_chr_chnut_3');
}));

test('메테오라이트 S2: the kit\'s shell flies meteo_skill_02_trail and plays meteo_skill_02_hit on the enemy it traces only', { skip: NO_DATA }, () => withLayer(async ({ layer, unit, take }) => {
  const views = new Map([[1, unit(1, 'ally', 'char_219_meteo', 0, 1)], [2, unit(2, 'enemy', 'enemy_1007_slime', 2)], [3, unit(3, 'enemy', 'enemy_1007_slime', 2.5)]]);
  layer.onEvent(['skill', 1, 1], views);
  take();
  layer.onEvent(fxEvent('kitHit', { x: 0, y: 0, id: 1, src: 1, target: 2, k: 'meteo:shell', speed: 8 }), views);   // (`speed`: its record's, the kit's shotPath)
  for (let i = 0; i < 10; i++) layer.update(0.1);
  layer.onEvent(['dmg', 2, 900, 'phys', 0, 1, 0, null], views);
  layer.onEvent(['dmg', 3, 900, 'phys', 0, 1, 0, null], views);
  const a = take();
  assert.deepEqual([count(a, 'meteo_skill_02_trail'), a.filter((x) => x === 'meteo_skill_02_hit@2').length, a.filter((x) => x === 'meteo_skill_02_hit@3').length], [1, 1, 0], `${a}`);
}));

test('메커니스트 S3: the 结构性原理\'s charge flies the trail of its direction and side, its landing and each cross play their own hits', { skip: NO_DATA }, () => withLayer(async ({ layer, unit, take }) => {
  const tok = (dir, facing) => ({ ...unit(7, 'ally', 'token_10069_mcnist_mcgraf', 3), dir, visFacing: facing });
  const run = (dir, facing) => {
    const views = new Map([[1, unit(1, 'ally', 'char_4230_mcnist', 0, 2)], [7, tok(dir, facing)]]);
    layer.onEvent(fxEvent('charge', { x: 3, y: 0, id: 7, src: 1, dir, tx: 3, ty: 4, speed: 20, delay: 0.25 }), views);
    for (let i = 0; i < 6; i++) layer.update(0.1);
    return take().filter((n) => n.includes('_trail_'));
  };
  assert.deepEqual(run('UP', -1), ['token_mcnist_mcgraf_skill_03_trail_02_up_left']);
  assert.deepEqual(run('UP', 1), ['token_mcnist_mcgraf_skill_03_trail_02_up_right']);
  assert.deepEqual(run('DOWN', -1), ['token_mcnist_mcgraf_skill_03_trail_03_down_left']);
  assert.deepEqual(run('DOWN', 1), ['token_mcnist_mcgraf_skill_03_trail_03_down_right']);
  assert.deepEqual(run('LEFT', -1), ['token_mcnist_mcgraf_skill_03_trail_01_left']);
  assert.deepEqual(run('RIGHT', 1), ['token_mcnist_mcgraf_skill_03_trail_01_right']);
  const views = new Map([[1, unit(1, 'ally', 'char_4230_mcnist', 0, 2)]]);
  layer.onEvent(fxEvent('aoe', { x: 3, y: 4, radius: 1.5, id: 1, skill: 'mcnist:charge' }), views);
  layer.onEvent(fxEvent('aoe', { x: 5, y: 2, radius: 2, id: 1, skill: 'mcnist:cross', tiles: [] }), views);
  const a = take();
  assert.deepEqual([count(a, 'token_mcnist_mcgraf_skill_03_hit_01'), count(a, 'mcnist_skill_03_hit_01')], [1, 1], `${a}`);
}));

test('메커니스트 S3 charge plan: from the 结构性原理\'s tile to its stop tile, at its record\'s delay and speed (the event\'s)', () => {
  const [p] = kitOfficialPlan('charge', { x: 3, y: 0, id: 7, src: 1, dir: 'RIGHT', tx: 6, ty: 0, speed: 20, delay: 0.25 }, 'mcnist', {}).play;
  assert.deepEqual([p.start, p.land, p.delay, p.fly, p.bundle], [[3, 0], [6, 0], 0.25, 20, 'mcnist_token']);
  assert.equal(kitOfficialPlan('charge', { x: 3, y: 0, id: 7, src: 1, dir: 'RIGHT', tx: 6, ty: 0 }, 'mcnist', {}), null, 'no record speed: not drawn');
});

test('레이지 아이언하이드 T1 knock-out burst: projectile_chr_acrbot_t2\'s start effect on its tile (the CN char pack, bundle acrbot)', () => {
  assert.deepEqual(kitOfficialPlan('aoe', { x: 3, y: 2, r: 1.7, id: 7, skill: 'acrbot_t2' }, 'acrbot', {}).play,
    [{ n: 'char_acrbot_ability_02_die_01', on: 'point', life: 'once', bundle: 'acrbot' }]);
  assert.equal(kitOfficialPlan('aoe', { x: 3, y: 2, id: 7, skill: 'other' }, 'acrbot', {}), null);
});

test('미스 크리스틴 S2: the spirit flies its trail over the sim\'s flight and its range plays as it lands', { skip: NO_DATA }, () => withLayer(async ({ layer, take }) => {
  const op = { id: 1, x: 4, y: 10, alive: true, info: { id: 1, side: 'ally', defId: 'chess_char_2_09_b', spine: 'char_4198_christ', skillIndex: 1, kind: 'op' } };
  const views = new Map([[1, op], [2, { id: 2, x: 7, y: 10, z: 0, alive: true, info: { id: 2, side: 'enemy', defId: 'enemy_x' } }]]);
  layer.onEvent(['skill', 1, 1], views);
  take();
  // the kit's order (ops/op-christ.js, shared/tier1.js throwShot): 'zone' at the throw, its REACH sound as it lands
  layer.onEvent(fxEvent('zone', { x: 7, y: 10, radius: 1.5, dur: 10.375, flight: 0.375, id: 1, skill: 'christ' }), views);
  const thrown = take();
  assert.deepEqual([count(thrown, 'christ_skill_02_trail_01'), count(thrown, 'christ_skill_02_range')], [1, 0],
    `${thrown}: modes.json skills[1].throw (projectile_chr_christ_s2's main effect) flies first`);
  layer.update(0.4);
  assert.equal(count(take(), 'christ_skill_02_range'), 1, 'its _effectsWhenReached as it lands');
  layer.onEvent(fxEvent('kitHit', { x: 7, y: 10, id: 1, k: 'christ:s2reach' }), views);
  assert.equal(count(take(), 'christ_skill_02_range'), 0, 'the reach sound draws nothing more');
}));

// (2026-12-09) the thrown projectile's own lob: data/seasons/act3autochess/chess.json shot.throws[1] (tools/build-data.mjs opShot)
const ACT3_CHESS = JSON.parse(readFileSync(new URL('../../data/seasons/act3autochess/chess.json', import.meta.url), 'utf8'));
const act3Def = (/** @type {{ defId?: string }} */ info) => ACT3_CHESS[info?.defId] ?? null;
const thrownLob = (recs, n) => recs.filter((p) => p.kind === 'spawn' && p.names[0] === n).map((p) => [p.arc ?? 0, p.noRaise ?? null]);

test('미스 크리스틴 / 지에윈 S2: the thrown projectile flies on its own record\'s lob — the spirit\'s PARACURVE, the disc straight', { skip: NO_DATA }, () => withLayer(async ({ layer, trace }) => {
  const at = (id, defId, spine) => new Map([[1, { id: 1, x: 4, y: 10, alive: true, info: { id: 1, side: 'ally', defId, spine, skillIndex: 1, kind: 'op' } }]]);
  const christ = at(1, 'chess_char_2_09_b', 'char_4198_christ');
  layer.onEvent(['skill', 1, 1], christ);
  trace();
  layer.onEvent(fxEvent('zone', { x: 7, y: 10, radius: 1.5, dur: 10.375, flight: 0.375, id: 1, skill: 'christ' }), christ);
  assert.deepEqual(thrownLob(trace(), 'christ_skill_02_trail_01'), [[0.6, 0.3]],
    'projectile_chr_christ_s2 ParacurveMovement `_raiseHeight` 0.6, `_noRaiseHeightThreshold` 0.3 (shot.throws[1]), not a straight line');
  layer.update(1);
  const disc = at(1, 'chess_char_2_24_a', 'char_4078_bdhkgt');
  layer.onEvent(['skill', 1, 1], disc);
  trace();
  layer.onEvent(fxEvent('zone', { x: 7, y: 10, radius: 1.3, dur: 15.27, flight: 0.27, id: 1, skill: 'bdhkgt' }), disc);
  assert.deepEqual(thrownLob(trace(), 'bdhkgt_skill_02_trail_01'), [[0, null]], 'projectile_chr_bdhkgt_s2 AdvancedMovement: no lob');
}, { unitDef: act3Def }));

test('지에윈 S2: the disc flies its trail over the sim\'s flight, its reach effect plays as it lands, each hit plays its hit, its 减速 its own debuff', { skip: NO_DATA }, () => withLayer(async ({ layer, take }) => {
  const op = { id: 1, x: 4, y: 10, alive: true, info: { id: 1, side: 'ally', defId: 'pre_bdhkgt_a', spine: 'char_4078_bdhkgt', skillIndex: 1, kind: 'op' } };
  const views = new Map([[1, op], [2, { id: 2, x: 7, y: 10, z: 0, alive: true, info: { id: 2, side: 'enemy', defId: 'enemy_x' } }]]);
  layer.onEvent(['skill', 1, 1], views);
  take();
  // the kit's order (ops/op-bdhkgt.js): 'zone' at the throw with `flight`, then each hit with its moment
  layer.onEvent(fxEvent('zone', { x: 7, y: 10, radius: 1.3, dur: 15.27, flight: 0.27, id: 1, skill: 'bdhkgt' }), views);
  const thrown = take();
  assert.deepEqual([count(thrown, 'bdhkgt_skill_02_trail_01'), count(thrown, 'bdhkgt_skill_02_loop_01')], [1, 0],
    `${thrown}: modes.json skills[1].throw (char_modes.py: a timed skill's projectile it waits for) flies first`);
  layer.update(0.3);
  assert.equal(count(take(), 'bdhkgt_skill_02_loop_01'), 1, 'its _effectsWhenReached as it lands');
  for (let i = 0; i < 2; i++) {
    layer.onEvent(['dmg', 2, 695, 'phys', 0, 1, 0, null, [['projectile_chr_bdhkgt_s2', 1]]], views);
    assert.equal(count(take(), 'bdhkgt_skill_02_hit_01'), 1, `hit ${i + 1}: its _effectsWhenHit on the enemy (render/fx/kitofficial.js hit)`);
    layer.update(1);
  }
  const slowed = (src) => ({ info: { defId: 'enemy_x' }, isEnemy: true, alive: true, flags: 0, statuses: new Set(['slow']), statusFrom: new Map([['slow', { src, id: 1, fx: null, n: 0 }]]) });
  const worn = (v) => [...wantedStatusFx(v, undefined, null, keyPlays()).values()].map((s) => s[1]);
  assert.deepEqual(worn(slowed('bdhkgt')), ['bdhkgt_skill_02_dubuff_01'], 'bdhkgt_s_2\'s overrideEffectKey (fxstatus.js SOURCE_FX slow)');
  assert.deepEqual(worn(slowed('indigo')), ['buff_slowdown'], 'another applier keeps the common one (STATUS_FALLBACK)');
}));
