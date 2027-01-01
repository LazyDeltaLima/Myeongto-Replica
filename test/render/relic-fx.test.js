// test/render/relic-fx.test.js — the 临界 relics drawn by the effect of their 集成战略 original (docs/rules/fx.md 「임계 유물의
// 이펙트」): the battle a match builds sends each as a status of the operator that has it, and render/fxstatus.js draws the
// original's prefab on that operator while it stands. “刀舞”, 凝冰砥石 and 生还者合约 have one drawn operator, 无惧之刃 the one of the
// highest tier, 仇名录 every operator deployed from 500 knock-outs on. Ten more show theirs at one moment, by its name on a unit
// (the 'tplfx' event, content/support tplFx): on each enemy hit, or once on the enemy picked, at the goal or where a unit fell.
// Nine show theirs while the relic's own buff is on the unit.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { ascensionRelic } from '../../shared/ascensionRelics.js';
import { UF } from '../../shared/constants.js';
import { COLS } from '../../server/sim/constants.js';
import { createBattleFromSpec } from '../../server/sim/spec.js';
import { DataSource } from '../../server/sim/simdata.js';
import { createFxLayer } from '../../public/js/render/fxgame.js';
import { KEY_FX, STACK_FX, statusSource, syncStatusFx, wantedStatusFx } from '../../public/js/render/fxstatus.js';
import { DATA } from '../match/harness.js';
import { atPrep, hold, melee, normalSpec, opsOf, ranged } from '../match/ascension-relics-board.js';

const INDEX = new URL('../../public/assets/local/fx/index.json', import.meta.url);
const GRUDGES = 'rogue_6_relic_artifact_7';
/** The knock-outs that make its ATK +100 %, where the effect shows. */
const GRUDGES_SHOWN = Math.ceil(1 / ascensionRelic(GRUDGES).values.atk);
/** relic → the prefab its one operator wears (集成战略: the relic's blackboard `effect`). */
const ONE = {
  rogue_1_relic_m10: 'relic/relic_1_m17_buff_01_start', rogue_3_relic_fight_8: 'rogue/rogue_3_relic_fight_8',
  rogue_2_relic_fight_158: 'rogue/rogue_2_relic_fight_158', rogue_4_relic_fight_20: 'rogue/rogue_4_relic_fight_20',
};
const EVERY = 'rogue/rogue_6_relic_artifact_7_buff';
const RELIC_FX = new Set([...Object.values(ONE), EVERY]);
/** relic → the prefab(s) its buff holds (the `overrideEffectKey` of the buff its original makes; 修习雷针: below its most steps, at it). */
const HELD = {
  rogue_5_relic_legacy_144: ['rogue/rogue_2_relic_fight_136_buff'], rogue_5_relic_legacy_145: ['rogue/rogue_2_relic_fight_136_buff'],
  rogue_1_relic_q29: ['relic/relic_1_q15_buff_01_start'], rogue_1_relic_q31: ['relic/relic_1_q15_buff_01_start'],
  rogue_3_relic_fight_4: ['rogue/rogue_3_relic_fight_4_buff'], rogue_2_relic_fight_133: ['rogue/rogue_2_relic_fight_133_buff'],
  rogue_2_relic_fight_132: ['rogue/rogue_2_relic_fight_132_buff'], rogue_3_relic_fight_13: ['rogue/rogue_3_relic_fight_13_buff'],
  rogue_5_relic_fight_15: ['rogue/rogue_2_relic_fight_135_buff', 'rogue/rogue_2_relic_fight_135_buff_02'],
};
const HELD_FX = new Set(Object.values(HELD).flat());
const COMMON_CAMOU = 'camou';   // (the STATUS_FX key of the common 迷彩 effect)

/** The battle with the views a client keeps of its units, fed by its 'status' events alone. */
function watch(spec, of = RELIC_FX) {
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
      // (render/app.js: a buff's steps now — units.js onStatusCount)
      if (e[0] === 'fx' && e[1] === 'stacks') { const x = e[4], v = views.get(x.id); if (v?.statuses.has(x.buff)) v.statusFrom.set(x.buff, { ...v.statusFrom.get(x.buff), n: x.n, max: x.max }); }
      if (e[0] !== 'status') continue;
      if (!views.has(e[1])) { views.set(e[1], { id: e[1], flags: 0, charge: 0, sp: 0, spMax: 0, statuses: new Set(), statusFrom: new Map() }); playing.set(e[1], new Set()); }
      const v = views.get(e[1]);
      if (e[3]) { v.statuses.add(e[2]); v.statusFrom.set(e[2], statusSource(views, e)); } else { v.statuses.delete(e[2]); v.statusFrom.delete(e[2]); }
    }
    for (const u of b.allyUnits) if (views.has(u.id)) Object.assign(views.get(u.id), { alive: u.alive && u.deployed, flags: u.s.flags.camou ? UF.STEALTH | UF.CAMOU : 0 });
    syncStatusFx(views, layer, true);
    return new Map([...playing].map(([id, s]) => [id, [...s].filter((k) => of.has(k.split('#')[0]))]).filter(([, s]) => s.length));
  };
  // the opening deployment, one piece after another (lifecycle.js _prebuiltStep)
  while (b._prebuilt !== null) b.step();
  return { b, shown };
}
const fell = (b, u) => { b.kill(u, null); assert.ok(!u.alive); };

test('every relic effect a status draws is of a relic of the table, and its prefab is extracted', () => {
  const rows = Object.entries(KEY_FX).filter(([k]) => k.startsWith('relic:')).map(([k, spec]) => [k, spec]);
  for (const [k, list] of Object.entries(STACK_FX)) if (k.startsWith('relic:')) for (const [, spec] of list) rows.push([k, spec]);
  assert.deepEqual(new Set(rows.map(([, s]) => `${s[0]}/${s[1]}`)), new Set([...RELIC_FX, ...HELD_FX]));
  const index = existsSync(INDEX) ? JSON.parse(readFileSync(INDEX, 'utf8')).bundles : null;
  for (const [k, spec] of rows) {
    if (k !== 'relic:evade') assert.ok(ascensionRelic(k.split(':')[1]), k);   // (one buff of two relics)
    if (index) assert.ok(index[spec[0]]?.includes(spec[1]), `${k}: ${spec[1]} — tools/local-extract/fx_extract.py --bundle ${spec[0]} --prefab ${spec[1]}`);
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

test('仇名录: every operator deployed from +100 % ATK on, not the ones on the field as the count gets there', () => {
  const { m, ps } = atPrep();
  hold(ps, GRUDGES);
  const start = (kills) => { ps.relics[0].kills = kills; const w = watch(normalSpec(m, ps)); w.b.step(); return w; };
  const full = start(GRUDGES_SHOWN);
  assert.deepEqual([...full.shown()].sort((x, y) => x[0] - y[0]), opsOf(full.b, ps).map((u) => [u.id, [EVERY]]).sort((x, y) => x[0] - y[0]));
  const { b, shown } = start(GRUDGES_SHOWN - 1);
  assert.equal(shown().size, 0, 'one short');
  const [u, killer] = opsOf(b, ps);
  while (!b.enemies.some((e) => e.alive)) b.step();
  b.kill(b.enemies.find((e) => e.alive), killer);
  b.step();
  assert.equal(shown().size, 0, 'the last one: nobody deployed since');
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
  for (const p of both) { hold(p, BLADE, GRUDGES); p.relics[1].kills = GRUDGES_SHOWN; }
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

// ---- the effects of a relic's own buff ----------------------------------------------------------------------------
/** The holder's battle, its operators idle and no enemy for a minute: `on(u)` the relic effects on `u` now, `later(s)`. */
function worn(...ids) {
  const { m, ps } = atPrep();
  hold(ps, ...ids);
  const spec = JSON.parse(JSON.stringify(normalSpec(m, ps)));
  for (const x of spec.spawns) x.time += 60;
  const { b, shown } = watch(spec, new Set([...HELD_FX, COMMON_CAMOU])), ops = opsOf(b, ps);
  for (const u of ops) u.profile = { ...u.profile, noAttack: true };
  const later = (s) => { const t = b.time + s; while (b.time < t - 1e-6) { assert.ok(!b.finished); b.step(); } };
  const on = (u) => shown().get(u.id) ?? [];
  return { b, ops, on, shown, later, done: () => { assert.deepEqual(b.errors ?? [], []); m.dispose(); } };
}
const cast = (b, u) => b.emit('skillCast', { unit: u });

test('铁卫-临时要塞: on the melee operators for its seconds from each deployment', () => {
  const id = 'rogue_2_relic_fight_133', { b, ops, on, shown, later, done } = worn(id), u = ops.find(melee);
  b.step();
  assert.deepEqual([...shown().keys()].sort(), ops.filter(melee).map((x) => x.id).sort());
  later(ascensionRelic(id).values.t + 0.1);
  assert.equal(shown().size, 0);
  fell(b, u);
  assert.ok(b.redeploy(u));
  b.step();
  assert.deepEqual(on(u), HELD[id]);
  done();
});

test('鳞皮壳盾: on a ranged operator until its last hit is stopped', () => {
  const id = 'rogue_3_relic_fight_13', { b, ops, on, shown, done } = worn(id), u = ops.find(ranged), { hits } = ascensionRelic(id).values;
  b.step();
  assert.deepEqual([...shown().keys()].sort(), ops.filter(ranged).map((x) => x.id).sort());
  for (let i = 1; i <= hits; i++) {
    b.dealDamage(null, u, { amount: 10, type: 'true', canDodge: false });
    assert.deepEqual(on(u), i < hits ? HELD[id] : [], `hit ${i}`);
  }
  done();
});

test('捕鳞蓑: its own effect and not the common 迷彩 one, off while the operator blocks', () => {
  const id = 'rogue_2_relic_fight_132', { b, ops, on, later, done } = worn(id), u = ops.find(ranged);
  later(0.4);
  assert.ok(u.s.flags.camou);
  assert.deepEqual(on(u), HELD[id]);
  const e = { alive: true };
  u.blocking.push(e);
  later(0.4);
  assert.deepEqual(on(u), []);
  u.blocking.splice(u.blocking.indexOf(e), 1);
  later(0.4);
  assert.deepEqual(on(u), HELD[id]);
  b.applyStatus(u, 'camou', { duration: 5 });
  assert.deepEqual(new Set(on(u)), new Set([...HELD[id], COMMON_CAMOU]), 'another 迷彩 shows its own beside it');
  done();
});

test('冰结的躯壳 / 设计师量尺: from the damage or the dodge on, a second one does not start it anew', () => {
  for (const [id, set] of [['rogue_3_relic_fight_4', (b, u) => b.dealDamage(null, u, { amount: 10, type: 'true', canDodge: false })],
    ['rogue_5_relic_legacy_144', (b, u) => b.emit('dodge', { target: u })]]) {
    const { b, ops, on, later, done } = worn(id), u = ops.find(melee), { t } = ascensionRelic(id).values;
    b.step();
    assert.deepEqual(on(u), []);
    set(b, u);
    assert.deepEqual(on(u), HELD[id], id);
    later(t - 0.5);
    set(b, u);
    later(t - 0.5);
    assert.deepEqual(on(u), HELD[id], `${id}: lengthened`);
    later(0.7);
    assert.deepEqual(on(u), [], id);
    done();
  }
});

test('绿叶菜罐头 / 叙拉古人的愤怒: for the second of a cast; one within it starts the effect over, unless both relics hold it', () => {
  for (const ids of [['rogue_1_relic_q29'], ['rogue_1_relic_q29', 'rogue_1_relic_q31']]) {
    const { b, ops, on, later, done } = worn(...ids), u = ops[0], [prefab] = HELD[ids[0]];
    b.step();
    cast(b, u);
    const first = on(u);
    assert.deepEqual(first.map((k) => k.split('#')[0]), [prefab], 'one effect');
    later(0.5);
    cast(b, u);
    const again = on(u);
    assert.deepEqual(again.map((k) => k.split('#')[0]), [prefab]);
    assert.equal(again[0] !== first[0], ids.length === 1, 'started over');
    later(1.1);
    assert.deepEqual(on(u), []);
    done();
  }
});

test('修习雷针: from the first cast on, another effect at its most steps; 《拳经三问》 has none', () => {
  const id = 'rogue_5_relic_fight_15', { b, ops, on, done } = worn(id, 'rogue_5_relic_fight_2'), u = ops[0], { max } = ascensionRelic(id).values;
  b.step();
  assert.deepEqual(on(u), []);
  for (let i = 1; i <= max + 1; i++) { cast(b, u); assert.deepEqual(on(u), [HELD[id][i < max ? 0 : 1]], `step ${i}`); }
  fell(b, u);
  assert.deepEqual(on(u), []);
  assert.ok(b.redeploy(u));
  b.step();
  assert.deepEqual(on(u), [], 'a new deployment has no step');
  done();
});

// ---- the effects of a moment ------------------------------------------------------------------------------------
const WALKER = 'enemy_1000_gopro_2', FLYER = 'enemy_1005_yokai';
/** relic → [the prefab, its bundle]…, as the buff template, the ability prefab or the projectile of its original names them. */
const ONCE = {
  rogue_1_relic_q24: [['relic_1_q20_attack_01_hit', 'relic']], rogue_1_relic_q25: [['relic_1_q20_attack_01_hit', 'relic']],
  rogue_3_relic_fight_30: [['rogue_3_relic_fight_30', 'rogue']], rogue_2_relic_fight_82: [['relic_1_p51_attack_01_hit', 'relic']],
  rogue_3_relic_hand_3: [['relic_1_p51_attack_01_hit', 'relic']],
  rogue_3_relic_fight_2: [['rogue_3_relic_fight_2_hit', 'rogue']],
  rogue_1_relic_n16: [['relic_1_n16_attack_01_start', 'relic'], ['relic_1_n16_attack_01_range', 'relic']],
  rogue_2_relic_fight_147: [['bslime_die_01_start', 'bslime']],
  rogue_2_relic_fight_125: [['relic_1_sp06_attack_01_range', 'relic']], rogue_2_relic_fight_126: [['relic_1_sp07_attack_01_range', 'relic']],
  rogue_6_relic_artifact_6: [['rogue_6_relic_artifact_6_start', 'rogue'], ['rogue_6_relic_artifact_6_hit', 'rogue']],
};
const nameOf = (id, i = 0) => ONCE[id][i][0];

/** The holder's battle after its opening deployment, its operators idle and the wave a minute later; `shots(f)`: the effects `f` sets off, [unit id, prefab]…. */
const field = (...ids) => fieldOf('normal', ...ids);
function fieldOf(kind, ...ids) {
  const { m, ps } = atPrep();
  hold(ps, ...ids);
  const spec = { ...JSON.parse(JSON.stringify(normalSpec(m, ps))), kind };
  for (const x of spec.spawns) x.time += 60;
  const b = createBattleFromSpec(spec, new DataSource(DATA, null), { recordEvents: true, quiet: true });
  let on = false;
  b.on('battleStart', () => { on = true; }, { priority: -1000 });
  while (!on) { assert.ok(b.time < 60); b.step(); }
  const ops = opsOf(b, ps), names = new Set(Object.values(ONCE).flat().map(([n]) => n));
  for (const u of ops) { u.profile = { ...u.profile, noAttack: true }; u.skill = null; }
  const foe = (row, col, key = WALKER) => b.spawnEnemy(key, { pos: [row, col], routeIndex: spec.spawns[0].routeIndex, mods: { hpMul: 1000, speedMul: 0 } });
  const later = (s) => { const t = b.time + s; while (b.time < t - 1e-6) { assert.ok(!b.finished); b.step(); } };
  const shots = (f) => { b.drainEvents(); f(); return b.drainEvents().filter((e) => e[0] === 'tplfx' && names.has(e[2])).map((e) => [e[1], e[2]]); };
  return { b, ops, foe, later, shots, done: () => { assert.deepEqual(b.errors ?? [], []); m.dispose(); } };
}

test('悬丝傀儡 / “童趣玩偶”: on the enemy at each second\'s damage, none for one that is cancelled', () => {
  const { b, foe, later, shots, done } = field('rogue_1_relic_q24', 'rogue_1_relic_q25');
  const [e, safe] = [foe(14, 3), foe(14, 5)], n = nameOf('rogue_1_relic_q24');
  b.addBuff(safe, { key: 'x', flags: { invulnerable: true } });
  assert.deepEqual(shots(() => later(1.5)), [], 'no status');
  for (const x of [e, safe]) b.applyStatus(x, 'stun', { duration: 2.05 });
  assert.deepEqual(shots(() => later(3)), Array.from({ length: 4 }, () => [e.id, n]), 'two seconds of two relics');
  done();
});

test('“小格兰法洛” / “碎片大厦的回忆”: one on the enemy at the goal, none for an unharmful one', () => {
  const { b, foe, later, shots, done } = field('rogue_2_relic_fight_125', 'rogue_2_relic_fight_126');
  const out = [foe(14, 5), foe(14, 6), foe(14, 7)];
  foe(14, 3);
  later(0.1);
  assert.deepEqual(shots(() => b.leak(out[0], { unharmful: true })), []);
  const both = (e) => [[e.id, nameOf('rogue_2_relic_fight_125')], [e.id, nameOf('rogue_2_relic_fight_126')]];
  assert.deepEqual(shots(() => b.leak(out[1])), both(out[1]));
  done();
});

test('… by the clock in a leaders\' round: one at the leader, at another enemy without one, none on an empty field', () => {
  const { b, foe, later, shots, done } = fieldOf('boss', 'rogue_2_relic_fight_126'), n = nameOf('rogue_2_relic_fight_126');
  assert.deepEqual(shots(() => later(10.1)), []);
  const e = foe(14, 3);
  assert.deepEqual(shots(() => later(10)), [[e.id, n]]);
  const leader = foe(14, 8);
  leader.isBoss = true;
  assert.deepEqual(shots(() => later(10)), [[leader.id, n]]);
  done();
});

test('藤蔓炮手 / “荣耀套餐”: one where the unit fell, with nobody around it too', () => {
  const { b, ops, foe, later, shots, done } = field('rogue_3_relic_fight_30', 'rogue_2_relic_fight_147');
  const [walks, flies, nobodys] = [foe(14, 5), foe(2, 8, FLYER), foe(14, 8, FLYER)], u = ops[0];
  later(0.1);
  assert.deepEqual(shots(() => { b.kill(walks, u); b.kill(nobodys, null); }), []);
  assert.deepEqual(shots(() => b.kill(flies, u)), [[flies.id, nameOf('rogue_3_relic_fight_30')]]);
  assert.deepEqual(shots(() => b.kill(u, null)), [[u.id, nameOf('rogue_2_relic_fight_147')]]);
  done();
});

test('“聚焦” / 垂降劫掠装置: on the enemy picked at the redeployment; 垂降劫掠装置\'s other one on each enemy struck', () => {
  for (const [id, delay] of [['rogue_1_relic_n16', 0.667], ['rogue_6_relic_artifact_6', 0.2]]) {
    const { b, ops, foe, later, shots, done } = field(id), u = ops[0], foes = [foe(13, 5), foe(13, 6), foe(14, 6)], ids = foes.map((e) => e.id).sort();
    later(0.1);
    b.kill(u, null);
    const now = shots(() => assert.ok(b.redeploy(u))), casts = id === 'rogue_1_relic_n16' ? ONCE[id].map(([n]) => n) : [nameOf(id)];
    assert.deepEqual(now.map((x) => x[1]), casts);
    assert.ok(ids.includes(now[0][0]) && now.every((x) => x[0] === now[0][0]), 'one enemy');
    const struck = shots(() => later(delay + 0.1));
    assert.deepEqual(struck.sort(), id === 'rogue_1_relic_n16' ? [] : ids.map((i) => [i, nameOf(id, 1)]).sort(), id);
    done();
  }
});

test('“奉献” / 扼喉之手: on the enemy its damage goes to', () => {
  const { b, ops, foe, later, shots, done } = field('rogue_3_relic_fight_2', 'rogue_2_relic_fight_82');
  const r = ops.find(ranged), k = ops.find(melee), at = r.rangeKeys[r.rangeKeys.length - 1], e = foe(Math.floor(at / COLS), at % COLS, FLYER);
  later(0.1);
  assert.deepEqual(shots(() => { for (const u of [k, r]) b.emit('attack', { attacker: u, targets: [u], isSkill: false, spell: 0 }); }), [[e.id, nameOf('rogue_3_relic_fight_2')]]);
  e.hp = e.s.maxHp * 0.1;
  assert.deepEqual(shots(() => b.dealDamage(r, e, { amount: 1, type: 'true', canDodge: false })), [[e.id, nameOf('rogue_2_relic_fight_82')]]);
  assert.ok(!e.alive);
  done();
});

test('the layer draws each on its unit, one that has just left too', async () => {
  const fetch0 = globalThis.fetch, all = Object.values(ONCE).flat(), bundles = {};
  for (const [n, b] of all) (bundles[b] ||= new Set()).add(n);
  const of = (...bs) => ({ bundles: Object.fromEntries(bs.map((b) => [b, [...bundles[b]]])) });
  const files = { '/assets/local/fx/index.json': of('relic', 'rogue'), '/assets/local/fx/enemy-index.json': of('bslime') };
  globalThis.fetch = async (url) => (files[url] ? { ok: true, json: async () => files[url] } : { ok: false, json: async () => null });
  try {
    const seen = [], L = createFxLayer({ host: null, above: null, quality: () => 'high', dry: true, trace: (p) => { if (p.tag === 'tplfx') seen.push(`${p.names.join('+')} on ${p.on}`); } });
    await new Promise((r) => { setTimeout(r, 10); });
    const view = (id, alive) => [id, { id, info: { id, side: 'enemy' }, isEnemy: true, x: 1, y: 1, z: 0, alive, facing: 1 }], views = new Map([view(7, true), view(8, false)]);
    const names = [...new Set(all.map(([n]) => n))];
    for (const n of names) for (const id of [7, 8]) L.onEvent(['tplfx', id, n, null], views);
    await new Promise((r) => { setImmediate(r); });
    assert.deepEqual(seen.sort(), names.flatMap((n) => [`${n} on 7`, `${n} on 8`]).sort());
  } finally { globalThis.fetch = fetch0; }
});

test('an effect that stays is pinned: a full board of them neither ends nor is ended by the other lasting effects', async () => {
  const fetch0 = globalThis.fetch, names = [...RELIC_FX, ...HELD_FX].map((k) => k.split('/')), bundles = {};
  for (const [b, n] of names) (bundles[b] ||= []).push(n);
  globalThis.fetch = async (url) => (url === '/assets/local/fx/index.json' ? { ok: true, json: async () => ({ bundles }) } : { ok: false, json: async () => null });
  try {
    const seen = new Map(), L = createFxLayer({ host: null, above: null, quality: () => 'high', dry: true, trace: (p) => { if (p.kind === 'status') seen.set(p.names[0], !!p.pinned); } });
    await new Promise((r) => { setTimeout(r, 10); });
    const v = { id: 7, info: { id: 7, side: 'ally' }, x: 1, y: 1, z: 0, alive: true, facing: 1 };
    for (const [b, n] of names) L.statusOn(v, b, n, `${b}/${n}`, 'own');
    await new Promise((r) => { setImmediate(r); });
    assert.deepEqual([...seen].sort(), names.map(([, n]) => [n, true]).sort(), 'docs/rules/fx.md 「임계 유물의 이펙트」: fxgame.js RELIC_BUNDLES');
  } finally { globalThis.fetch = fetch0; }
});

test('every effect of a moment is extracted and ends by itself', { skip: !existsSync(INDEX) && 'no extracted effects' }, () => {
  for (const [id, list] of Object.entries(ONCE)) {
    assert.ok(ascensionRelic(id), id);
    for (const [n, b] of list) assert.ok(JSON.parse(readFileSync(new URL(`${b}/${n}.json`, INDEX), 'utf8')).duration > 0, n);
  }
});
