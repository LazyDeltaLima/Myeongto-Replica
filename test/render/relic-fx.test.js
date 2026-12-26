// test/render/relic-fx.test.js — the 临界 relics drawn by the effect of their 集成战略 original (docs/rules/fx.md 「임계 유물의
// 이펙트」): the battle a match builds sends each as a status of the operator that has it, and render/fxstatus.js draws the
// original's prefab on that operator while it stands. “刀舞”, 凝冰砥石 and 生还者合约 have one drawn operator, 无惧之刃 the one of the
// highest tier, 仇名录 every operator deployed from 500 knock-outs on.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { ascensionRelic } from '../../shared/ascensionRelics.js';
import { createBattleFromSpec } from '../../server/sim/spec.js';
import { DataSource } from '../../server/sim/simdata.js';
import { KEY_FX, statusSource, syncStatusFx, wantedStatusFx } from '../../public/js/render/fxstatus.js';
import { DATA } from '../match/harness.js';
import { atPrep, hold, normalSpec, opsOf } from '../match/ascension-relics-board.js';

const INDEX = new URL('../../public/assets/local/fx/index.json', import.meta.url);
const GRUDGES = 'rogue_6_relic_artifact_7';
/** relic → the prefab its one operator wears (集成战略: the relic's blackboard `effect`). */
const ONE = {
  rogue_1_relic_m10: 'relic/relic_1_m17_buff_01_start', rogue_3_relic_fight_8: 'rogue/rogue_3_relic_fight_8',
  rogue_2_relic_fight_158: 'rogue/rogue_2_relic_fight_158', rogue_4_relic_fight_20: 'rogue/rogue_4_relic_fight_20',
};
const EVERY = 'rogue/rogue_6_relic_artifact_7_buff';
const RELIC_FX = new Set([...Object.values(ONE), EVERY]);

/** The battle with the views a client keeps of its units, fed by its 'status' events alone. */
function watch(spec) {
  const b = createBattleFromSpec(JSON.parse(JSON.stringify(spec)), new DataSource(DATA, null), { recordEvents: true, quiet: true });
  const views = new Map(), playing = new Map();
  const layer = {
    statusReady: () => true, statusLayer: () => true,
    statusOn(v, _bundle, _name, key) { (v._fxStatusOn ||= new Set()).add(key); playing.get(v.id).add(key); },
    statusOff(v, key) { v._fxStatusOn.delete(key); playing.get(v.id).delete(key); },
  };
  b.drainEvents();   // (public/js/battle/runner.js show: what was sent before the view started is not seen)
  /** The relic effects playing on each unit now: unit id → `bundle/prefab`s. */
  const shown = () => {
    for (const e of b.drainEvents()) {
      if (e[0] !== 'status') continue;
      if (!views.has(e[1])) { views.set(e[1], { id: e[1], flags: 0, charge: 0, sp: 0, spMax: 0, statuses: new Set(), statusFrom: new Map() }); playing.set(e[1], new Set()); }
      const v = views.get(e[1]);
      if (e[3]) { v.statuses.add(e[2]); v.statusFrom.set(e[2], statusSource(views, e)); } else { v.statuses.delete(e[2]); v.statusFrom.delete(e[2]); }
    }
    for (const u of b.allyUnits) if (views.has(u.id)) views.get(u.id).alive = u.alive && u.deployed;
    syncStatusFx(views, layer, true);
    return new Map([...playing].map(([id, s]) => [id, [...s].filter((k) => RELIC_FX.has(k))]).filter(([, s]) => s.length));
  };
  // the opening deployment, one piece after another (lifecycle.js _prebuiltStep)
  while (b._prebuilt !== null) b.step();
  return { b, shown };
}
const fell = (b, u) => { b.kill(u, null); assert.ok(!u.alive); };

test('every relic effect of KEY_FX is of a relic of the table, and its prefab is extracted', () => {
  const keys = Object.keys(KEY_FX).filter((k) => k.startsWith('relic:'));
  assert.ok(keys.length >= 5);
  const index = existsSync(INDEX) ? JSON.parse(readFileSync(INDEX, 'utf8')).bundles : null;
  for (const k of keys) {
    assert.ok(ascensionRelic(k.split(':')[1]), k);
    if (index) assert.ok(index[KEY_FX[k][0]]?.includes(KEY_FX[k][1]), `${k}: ${KEY_FX[k][1]} — tools/local-extract/fx_extract.py --bundle ${KEY_FX[k][0]} --prefab ${KEY_FX[k][1]}`);
  }
});

test('“刀舞”, 凝冰砥石, 生还者合约, 无惧之刃: on their one operator, off as it falls, on again as it is redeployed', () => {
  const { m, ps } = atPrep();
  for (const [id, prefab] of Object.entries(ONE)) {
    hold(ps, id);
    const { b, shown } = watch(normalSpec(m, ps));
    b.step();
    const on = shown();
    assert.deepEqual([...on.values()], [[prefab]], id);
    const u = b.allyUnits.find((x) => x.id === [...on.keys()][0]);
    assert.ok(u.buffs.some((x) => x.key === 'relic:own'), `${id}: the operator with its numbers`);
    fell(b, u);
    assert.equal(shown().size, 0, `${id}: off the field`);
    assert.ok(b.redeploy(u));
    b.step();
    assert.deepEqual([...shown()], [[u.id, [prefab]]], `${id}: redeployed`);
    assert.deepEqual(b.errors ?? [], []);
  }
  m.dispose();
});

test('several relics on one operator each show their own effect', () => {
  const v = { flags: 0, statuses: new Set([...Object.keys(ONE).map((id) => `relic:${id}:shown`), `relic:${GRUDGES}:shown`]), statusFrom: new Map() };
  assert.deepEqual([...wantedStatusFx(v, new Map()).keys()].sort(), [...RELIC_FX].sort());
});

test('仇名录: every operator deployed from 500 knock-outs on, not the ones on the field as the count gets there', () => {
  const { m, ps } = atPrep();
  hold(ps, GRUDGES);
  const start = (kills) => { ps.relics[0].kills = kills; const w = watch(normalSpec(m, ps)); w.b.step(); return w; };
  const at500 = start(500);
  assert.deepEqual([...at500.shown()].sort((x, y) => x[0] - y[0]), opsOf(at500.b, ps).map((u) => [u.id, [EVERY]]).sort((x, y) => x[0] - y[0]));
  const { b, shown } = start(499);
  assert.equal(shown().size, 0, 'one short');
  const [u, killer] = opsOf(b, ps);
  while (!b.enemies.some((e) => e.alive)) b.step();
  b.kill(b.enemies.find((e) => e.alive), killer);
  b.step();
  assert.equal(shown().size, 0, 'the 500th: nobody deployed since');
  fell(b, u);
  assert.ok(b.redeploy(u));
  b.step();
  assert.deepEqual([...shown()], [[u.id, [EVERY]]]);
  m.dispose();
});

test('a leaders\' field of two: each half has its own, the mirrored one too', () => {
  const { h, m } = atPrep({ mode: 'coop', humans: 2 });
  h.drive(() => m.phase === 'PREP' && m.round === m.gd.bossRound);
  const both = m.alivePlayers(), BLADE = 'rogue_4_relic_fight_20';
  for (const p of both) { hold(p, BLADE, GRUDGES); p.relics[1].kills = 500; }
  h.drive(() => m.phase === 'FINAL_ASSAULT');
  const { b, shown } = watch(m.fields[0].spec), sides = [];
  b.step();
  const on = shown();
  for (const p of both) {
    const got = opsOf(b, p).map((u) => on.get(u.id));
    assert.ok(got.length >= 3);
    assert.ok(got.every((s) => s?.includes(EVERY)), '仇名录 on every operator');
    assert.equal(got.filter((s) => s.includes(ONE[BLADE])).length, 1, '无惧之刃 on one');
    sides.push(!!b.getPlayer(p.playerId).mirror);
  }
  assert.deepEqual(sides.sort(), [false, true], 'one half is mirrored');
  m.dispose();
});
