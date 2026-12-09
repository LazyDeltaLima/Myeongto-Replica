// test/render/wdarft-summon-fx.test.js — 枯朽萃聚使徒 (enemy_1321_wdarft) BornBugs: the official enemy_wdarft[skill] start runs
// three SummonEnemiesFollowMyRoute nodes (one 枯朽之种 each, `_delayTime` 0.7 s, `_useMapPosition` + `_offset` x 1 / 0 / −1) that
// give each seed enemy_wdarft[summon_fx] (1 s, enemy_wdarft_skill_summon). The sim (server/sim/content/enemies/fly.js bornBugs)
// puts that buff on each seed from the 使徒; the render draws it from the 使徒's binding (render/fxstatus.js wantedStatusFx
// bySrc, enemy-modes.json `buffFx`). docs/rules/fx.md 「적 이펙트 바인딩」 중첩 버프 템플릿의 사건 ②.
import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { createFxLayer } from '../../public/js/render/fxgame.js';
import { wantedStatusFx, statusSource } from '../../public/js/render/fxstatus.js';
import { makeBattle } from '../helpers/battleHarness.js';
import * as enemiesMod from '../../server/sim/content/enemies.js';
import * as bossesMod from '../../server/sim/content/bosses.js';

const MODES = new URL('../../public/assets/local/fx/enemy-modes.json', import.meta.url);
const NO_FX = !existsSync(MODES) && 'no extracted enemy effects';
const WDARFT = 'enemy_1321_wdarft', SEED = 'enemy_1269_nhfly', KEY = 'ab:wdarftSummon', TAG = 'buff:enemy_wdarft[summon_fx]';
const WHY = 'server/sim/content/enemies/fly.js bornBugs: enemy_wdarft[skill]\'s three summon nodes (docs/rules/fx.md 「적 이펙트 바인딩」 중첩 버프 템플릿의 사건 ②)';

/** The 使徒 standing at (9, 8) up to its first BornBugs + 2 s; `kill`: it falls right after the cast. */
function cast(kill = false) {
  const h = makeBattle({ content: 'generic', extraContent: [enemiesMod, bossesMod], seed: 7, autoFinish: false, timeLimit: 600 });
  h.step();
  const e = h.spawn(WDARFT, { pos: [9, 8], routeIndex: 0, mods: { speedMul: 0 } });
  const from = h.events.length;
  let at = null;
  for (let i = 0; i < 30 * 30 && at == null; i++) {
    h.step();
    if (h.events.slice(from).some((x) => x[0] === 'fx' && x[1] === 'enemySkill' && x[4]?.id === e.id)) at = h.b.time;
  }
  assert.ok(at != null, 'BornBugs cast');
  const x0 = e.x, y0 = e.y;
  if (kill) h.b.kill(e, null);
  /** @type {Map<number, number>} */
  const born = new Map();
  for (let i = 0; i < 60; i++) {
    h.step();
    for (const s of h.b.enemies) if (s.defId === SEED && !born.has(s.id)) born.set(s.id, h.b.time);
  }
  return { h, e, at, x0, y0, born, ev: h.events.slice(from) };
}

test('枯朽萃聚使徒 (sim): three 枯朽之种 0.7 s after BornBugs at x +1 / 0 / −1, each with the 1 s summon buff from it', () => {
  const { h, e, at, x0, y0, born, ev } = cast();
  const seeds = h.b.enemies.filter((s) => s.defId === SEED);
  assert.equal(seeds.length, 3, `one seed per summon node — ${WHY}`);
  for (const s of seeds) assert.ok(Math.abs(born.get(s.id) - at - 0.7) < 0.05, `born 0.7 s after the spell (${born.get(s.id) - at}) — ${WHY}`);
  assert.deepEqual(seeds.map((s) => [+(s.x - x0).toFixed(3), +(s.y - y0).toFixed(3)]), [[1, 0], [0, 0], [-1, 0]], `the nodes' _offset, in order — ${WHY}`);
  const on = ev.filter((x) => x[0] === 'status' && x[2] === KEY && x[3]);
  assert.deepEqual(on.map((x) => [x[1], x[4], x[5]?.fx]), seeds.map((s) => [s.id, e.id, TAG]), `each seed's buff from the 使徒 — ${WHY}`);
  const off = ev.filter((x) => x[0] === 'status' && x[2] === KEY && !x[3]);
  assert.equal(off.length, 3, 'the buff ends (LIMITED 1 s)');
  for (const s of seeds) assert.ok(!s.findBuff(KEY), 'gone by now');
});

test('枯朽萃聚使徒 (sim): fallen after its spell, its seeds still come (_stopSummonIfHostDead off)', () => {
  const { h } = cast(true);
  assert.equal(h.b.enemies.filter((s) => s.defId === SEED).length, 3, WHY);
});

test('枯朽萃聚使徒 (render): enemy_wdarft_skill_summon on each seed — by the 使徒\'s binding, also once its view has left', { skip: NO_FX }, async () => {
  const fetch0 = globalThis.fetch;
  try {
    const { h, e, ev } = cast();
    const M = JSON.parse(readFileSync(MODES, 'utf8'));
    const m = { $fx: {} }, bundles = {};
    for (const id of [WDARFT, SEED]) {
      m[id] = M[id];
      const s = JSON.stringify(M[id]).toLowerCase();
      for (const [n, r] of Object.entries(M.$fx)) if (s.includes(`"${n}"`)) { m.$fx[n] = r; (bundles[r[0]] ||= []).push(r[1]); }
    }
    const files = { '/assets/local/fx/index.json': { bundles }, '/assets/local/fx/enemy-modes.json': m };
    globalThis.fetch = async (url) => (files[url] ? { ok: true, json: async () => files[url] } : { ok: false, json: async () => null });
    const L = createFxLayer({ host: null, above: null, quality: () => 'high', dry: true });
    await new Promise((r) => setTimeout(r, 10));
    const viewOf = (u) => ({ id: u.id, x: u.x, y: u.y, alive: true, isEnemy: true, form: null, flags: 0, statuses: new Set(), statusFrom: new Map(),
      info: { id: u.id, side: 'enemy', defId: u.defId, form: null } });
    const seeds = h.b.enemies.filter((s) => s.defId === SEED);
    const vs = new Map([[e.id, viewOf(e)], ...seeds.map((s) => [s.id, viewOf(s)])]);
    const FX = 'pfx_enemy_13/enemy_wdarft_skill_summon';
    const want = (u) => [...wantedStatusFx(vs.get(u.id), new Map(), L.enemyBuffFx, null, null, (id) => vs.get(id)).keys()].filter((k) => k.includes('wdarft'));
    for (const x of ev.filter((y) => y[0] === 'status' && y[2] === KEY && y[3])) {
      const v = vs.get(x[1]);
      v.statuses.add(x[2]);
      v.statusFrom.set(x[2], statusSource(vs, x) || {});
    }
    for (const s of seeds) assert.deepEqual(want(s), [FX], 'on each seed: the 使徒\'s binding (the seed\'s own has no such buff)');
    vs.delete(e.id);
    for (const s of seeds) assert.deepEqual(want(s), [FX], 'its view gone: found by the defId the status kept');
    vs.get(seeds[0].id).statusFrom.set(KEY, { fx: TAG, n: 0 });
    assert.deepEqual(want(seeds[0]), [], 'no applier: none');
  } finally { globalThis.fetch = fetch0; }
});
