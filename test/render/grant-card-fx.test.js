// test/render/grant-card-fx.test.js — an enemy a 赋予 card of a 临界 match marks shows the effects of the official enemy
// whose ability it was given (docs/rules/fx.md 「부여 카드의 이펙트」): its range on the holder (UnitInfo `grant` → the card's
// `rangeOf`), the buff's own effect on whoever has the buff (`fxTag` 'buff:<enemy>/<key>', enemies/archetypes.js BUFF_OF) —
// and the official enemies themselves (寒霜, 御4, 逐腐兽, 寻仇者) the same way. The holder's real battle; the bindings are the
// parts of enemy-modes.json these cases read, compared with the extracted table at the end.
import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { createFxLayer } from '../../public/js/render/fxgame.js';
import { syncStatusFx, statusSource } from '../../public/js/render/fxstatus.js';
import { renderInfo } from '../../public/js/render/app/info.js';
import { ENEMY_CARDS } from '../../shared/ascensionCards.js';
import { unitInfo } from '../../server/sim/snapshot.js';
import { buildBattleSpec, createBattleFromSpec } from '../../server/sim/spec.js';
import { buildNormalWave } from '../../server/match/waves.js';
import { createRng } from '../../server/sim/rng.js';
import { makeMatch, give, chessOfTier, legalTileFor } from '../match/harness.js';

const MODES = new URL('../../public/assets/local/fx/enemy-modes.json', import.meta.url);
const FROST = 'enemy_1042_frostd', DEF = 'enemy_1017_defdrn', RES = 'enemy_1355_mrfly', REVENGE = 'enemy_1025_reveng', BLEED = 'enemy_1270_nhstlk';
const BIND = {
  [FROST]: { aura: ['frostd_buff_01_range'], buffFx: { frostd_t_attack_speed_down: ['firstar_skill_01_buff'] } },
  [DEF]: { aura: ['defdrn_buff_01_range'], buffFx: { defdrn_t_defup: ['defdrn_buff_01_self'] } },
  [RES]: { aura: ['enemy_mrfly_buff_01'] },
  [REVENGE]: { buffFx: { reveng_t_atkup: ['reveng_buff_01_self'] } },
  [BLEED]: { buffFx: { enemy_nhstlk_talent: ['enemy_nhstlk_attack_buff_01'] }, hitBuff: ['enemy_nhstlk_attack_buff_01'] },
};
BIND.enemy_1169_duphlx = { buffFx: { duphlx_t_aura: ['enemy_duphx_2_buff'] } };
BIND.enemy_10054_cjhot = { buffFx: { 'enemy_cjhot_t[aoe]': ['enemy_cjhot_debuff'] } };
const NAMES = ['enemy_duphx_2_buff', 'enemy_cjhot_debuff', 'frostd_buff_01_range', 'firstar_skill_01_buff', 'defdrn_buff_01_range', 'defdrn_buff_01_self', 'enemy_mrfly_buff_01',
  'reveng_buff_01_self', 'enemy_nhstlk_attack_buff_01'];
const files = {
  '/assets/local/fx/index.json': { bundles: { b: NAMES } },
  '/assets/local/fx/enemy-modes.json': { $fx: Object.fromEntries(NAMES.map((n) => [n, ['b', n]])) },
};
/** The binding of any other enemy: one with no effect of its own. */
const table = files['/assets/local/fx/enemy-modes.json'];
const bind = (id) => {
  const { hitBuff, ...b } = BIND[id] || {};
  table[id] ||= { modes: [{ name: 'Default', anim: ['Attack'], melee: { cast: [], opt: {}, hit: [], ...(hitBuff ? { hitBuff } : null) } }], ...b };
};
for (const id of Object.keys(BIND)) bind(id);

const seen = [];
let L = null;
test.before(async () => {
  globalThis.fetch = async (url) => (files[url] ? { ok: true, json: async () => files[url] } : { ok: false, json: async () => null });
  L = createFxLayer({ host: null, above: null, quality: () => 'high', dry: true, trace: (p) => seen.push(p) });
  await new Promise((r) => setTimeout(r, 10));
});

/** The holder's real battle of the card `id` up to its first granted enemy, alone with one operator, and the views of both. */
function granted(id) {
  const h = makeMatch({ seed: 7, mode: 'solo', difficulty: 'ABYSS', ruleset: 'ascension', ascension: 1 });
  h.start().toPrep(4);
  const ps = h.m.alivePlayers()[0], pick = ENEMY_CARDS.find((c) => c.id === id).pick, round = pick * 3 + 1;
  if (round !== 4) { h.m.round = round; h.m.wave = buildNormalWave(h.m.gd, createRng(1), h.m.factions, round); }
  ps.personalChoice = null; ps.bounties = []; ps.enemyCards = [{ id, round }];
  const chess = chessOfTier(1, (c) => c.position === 'MELEE').find((x) => h.m.pool.has(x));
  assert.ok(give(h.m, ps, chess, 'board', legalTileFor(h.m, ps, chess)));
  const b = createBattleFromSpec(buildBattleSpec({ ...h.m._normalOpts(ps), data: h.m.ds }), undefined, { recordEvents: true, quiet: true });
  let e = null;
  for (let i = 0; i < 6000 && !e && !b.finished; i++) { b.step(); e = b.enemies.find((x) => x.alive && !x.hidden && x.mods?.grant === id) ?? null; }
  const u = b.allyUnits.find((x) => x.alive);
  assert.ok(e && u, `${id}: a granted enemy in the battle`);
  for (const x of b.enemies) if (x.alive && x !== e) b.dealDamage(null, x, { amount: 1e7, type: 'true' });
  b.addBuff(u, { key: 'test:quiet', persist: true, flags: { disarm: true, undying: true } });
  e.base.moveSpeed = 0; e.markDirty();
  b.drainEvents();
  L.clear();
  const views = new Map();
  for (const x of [u, e]) join(views, x);
  return { b, e, u, views };
}
function join(views, x, spawn = true) {
  const info = renderInfo(JSON.parse(JSON.stringify(unitInfo(x))));
  if (info.side === 'enemy') bind(info.defId);
  views.set(x.id, { id: x.id, x: x.x, y: x.y, alive: true, isEnemy: info.side === 'enemy', form: null, flags: 0, statuses: new Set(), statusFrom: new Map(), info });
  if (spawn) L.onEvent(['spawn', unitInfo(x)], views);
}
/** Runs `n` ticks as the view does: the events, the statuses, one frame. Returns the effects started: 'name>unit id'. */
function run({ b, views }, n, each = () => {}) {
  seen.length = 0;
  for (let i = 0; i < n; i++) {
    each();
    b.step();
    for (const ev of b.drainEvents()) {
      const v = ev[0] === 'status' ? views.get(ev[1]) : null;
      if (v) { if (ev[3]) { v.statuses.add(ev[2]); v.statusFrom.set(ev[2], statusSource(views, ev)); } else { v.statuses.delete(ev[2]); v.statusFrom.delete(ev[2]); } }
      if (ev[0] === 'dmg') L.onEvent(ev, views);
    }
    syncStatusFx(views, { ...L, statusLayer: () => true, statusReady: () => true }, true);
    L.update(1 / 30, { dist: 20 }, { width: 100, height: 100 });
  }
  return seen.filter((p) => p.names.some((x) => NAMES.includes(x))).map((p) => `${p.names[0]}>${p.on ?? p.by}`);
}
const worn = (views, id) => [...(views.get(id)._fxStatusOn || [])];

test('迟滞: 寒霜\'s range on the enemy that carries it, its slow on the operator in it, gone out of it', () => {
  const g = granted('asc1_2_delay'), { e, u, views } = g;
  assert.equal(views.get(e.id).info.grant, 'asc1_2_delay', 'UnitInfo grant reaches the view');
  const at = (d) => () => { e.x = u.x + d; e.y = u.y; };
  assert.deepEqual(run(g, 20, at(6)), [`frostd_buff_01_range>${e.id}`]);
  assert.deepEqual(run(g, 20, at(0.3)), [`firstar_skill_01_buff>${u.id}`]);
  assert.deepEqual(worn(views, u.id), ['b/firstar_skill_01_buff']);
  run(g, 40, at(6));
  assert.deepEqual(worn(views, u.id), []);
});

test('坚固: 御4\'s range on the holder and its buff on the other enemy only; 抗魔: 护障\'s range, its buff shows nothing', () => {
  for (const [id, range, buff] of [['asc1_1_defUp', 'defdrn_buff_01_range', 'defdrn_buff_01_self'], ['asc1_1_resUp', 'enemy_mrfly_buff_01', null]]) {
    const g = granted(id), { b, e, views } = g;
    const o = b.spawnEnemy('enemy_1007_slime', { pos: [e.y, e.x], mods: null });
    join(views, o);
    const got = run(g, 20, () => { o.x = e.x + 1; o.y = e.y; });
    assert.deepEqual(got.sort(), [`${range}>${e.id}`, ...(buff ? [`${buff}>${o.id}`] : [])].sort(), id);
    assert.deepEqual(worn(views, e.id), [], 'not its own buff');
  }
});

test('复仇: 寻仇者\'s effect at half HP, not before; 流血: 逐腐兽\'s on the operator hit until a heal', () => {
  const r = granted('asc1_1_revenge');
  assert.deepEqual(run(r, 5), []);
  r.e.hp = r.e.s.maxHp * 0.5;
  assert.deepEqual(run(r, 3), [`reveng_buff_01_self>${r.e.id}`]);
  const g = granted('asc1_1_bleed'), { b, e, u, views } = g;
  assert.deepEqual(run(g, 5), []);
  b.dealDamage(e, u, { amount: 1, type: 'phys', isAttack: true, canDodge: false });
  assert.deepEqual(run(g, 40), [`enemy_nhstlk_attack_buff_01>${u.id}`]);
  assert.deepEqual(worn(views, u.id), ['b/enemy_nhstlk_attack_buff_01'], 'held while it bleeds');
  b.heal(u, u, 1);
  run(g, 2);
  assert.deepEqual(worn(views, u.id), []);
});

test('再生, 闪避, 折射, 隐匿: no range effect', () => {
  for (const id of ['asc2_1_regen', 'asc1_1_dodge', 'asc1_1_refraction', 'asc1_1_stealth']) assert.deepEqual(run(granted(id), 5), [], id);
});

test('a battle opened midway (no \'spawn\' event) shows the range effect too; an enemy that has the effect itself shows it once', () => {
  const g = granted('asc1_1_defUp');
  L.clear();
  g.views.clear();
  join(g.views, g.e, false);
  assert.deepEqual(run(g, 3), [`defdrn_buff_01_range>${g.e.id}`]);
  const d = g.b.spawnEnemy(DEF, { pos: [g.e.y, g.e.x + 6], mods: { grant: 'asc1_1_defUp' } });
  join(g.views, d);
  assert.deepEqual(run(g, 3, () => { d.x = g.e.x + 6; }), [`defdrn_buff_01_range>${d.id}`]);
});

test('the official enemies themselves: 御4\'s DEF buff on the others, 寒霜\'s slow on the operator, 逐腐兽\'s bleed once however often it hits', () => {
  const g = granted('asc1_1_stealth'), { b, e, u, views } = g;
  const put = (key) => { const x = b.spawnEnemy(key, { pos: [u.y, u.x], mods: null }); x.base.moveSpeed = 0; x.markDirty(); join(views, x); return x; };
  const d = put(DEF), f = put(FROST);
  run(g, 20, () => { for (const x of [d, f, e]) { x.x = u.x + 0.4; x.y = u.y; } });
  assert.deepEqual(worn(views, u.id), ['b/firstar_skill_01_buff']);
  for (const x of [e, f]) assert.ok(worn(views, x.id).includes('b/defdrn_buff_01_self'), x.defId);
  assert.ok(!worn(views, d.id).includes('b/defdrn_buff_01_self'));
  const n = put(BLEED);
  const got = run(g, 90, () => { n.x = u.x + 0.3; n.y = u.y; });
  assert.ok(u.findBuff('ab:bleed'), 'it hit');
  assert.ok(got.filter((x) => x === `enemy_nhstlk_attack_buff_01>${u.id}`).length <= 2, 'the hit\'s own start and the status that takes it over, not one per hit');
  assert.ok(worn(views, u.id).includes('b/enemy_nhstlk_attack_buff_01'));
  b.dealDamage(null, n, { amount: 1e7, type: 'true' });
  b.heal(u, u, 1);
  run(g, 3);
  assert.ok(!worn(views, u.id).includes('b/enemy_nhstlk_attack_buff_01'), 'a heal ends it');
});

test('two more auras whose buff shows an effect: 深池方阵步兵 beside another of its kind, 鼎沸 on the operator in its range', () => {
  const g = granted('asc1_1_stealth'), { b, u, views } = g;
  const put = (key) => { const x = b.spawnEnemy(key, { pos: [u.y, u.x], mods: null }); x.base.moveSpeed = 0; x.markDirty(); join(views, x); return x; };
  const p = put('enemy_1169_duphlx'), q = put('enemy_1169_duphlx'), h = put('enemy_10054_cjhot');
  const place = (d) => () => { p.x = u.x + 2; q.x = p.x + d; h.x = u.x + d; for (const x of [p, q, h]) x.y = u.y; };
  run(g, 40, place(1));
  for (const x of [p, q]) assert.deepEqual(worn(views, x.id), ['b/enemy_duphx_2_buff']);
  assert.deepEqual(worn(views, u.id), ['b/enemy_cjhot_debuff']);
  run(g, 60, place(5));
  for (const x of [p, q, u]) assert.deepEqual(worn(views, x.id), []);
});

test('the extracted table holds these bindings', { skip: !existsSync(MODES) && 'no extracted effects' }, () => {
  const m = JSON.parse(readFileSync(MODES, 'utf8'));
  for (const [id, { hitBuff, ...b }] of Object.entries(BIND)) for (const [k, v] of Object.entries(b)) assert.deepEqual(m[id][k], v, `${id} ${k}`);
  for (const c of ENEMY_CARDS) if (c.rule.rangeOf) assert.ok(m[c.rule.rangeOf]?.aura?.length, `${c.id}: ${c.rule.rangeOf} has a range effect`);
});
