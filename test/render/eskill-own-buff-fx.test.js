// test/render/eskill-own-buff-fx.test.js — an enemy cast's own buff effect (enemy-modes.json `skills.*.buff`) and the sim's
// status naming that client buff (`fxTag` 'buff:<key>') are one buff: drawn once (docs/rules/render.md 「적 프리팹 모드의
// 클립 — 액젓 추천자·수둔 닌자」 가상적: 기계·충격지계). A status already on keeps the cast from playing it (eskillFx,
// statusHeldFx); one the kit adds after the cast's fx 'enemySkill' — “自在” (enemy_1517_xi)'s ShieldBurst, whose three
// barrier layers enemy_xi_s2[shield][a/b/c] come as the cast fires (server/sim/content/enemies/leaders.js) — takes the
// effect over as it starts: the cast's copy ends (fxgame.js statusOn, trace 'eskillBuffOff'). The render on the extracted
// bindings, the statuses through render/fxstatus.js syncStatusFx as the battle screen syncs them each frame.
import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { createFxLayer } from '../../public/js/render/fxgame.js';
import { syncStatusFx } from '../../public/js/render/fxstatus.js';

const MODES = new URL('../../public/assets/local/fx/enemy-modes.json', import.meta.url);
const NO_FX = !existsSync(MODES) && 'no extracted enemy effects';
const XI = 'enemy_1517_xi';
const LAYERS = ['a', 'b', 'c'];
const BUFF_FX = ['enemy_xi_skill_02_buff', 'enemy_xi_skill_02_buff_01', 'enemy_xi_skill_02_buff_02'];

/** A dry effect layer on the extracted bindings of “自在”. */
async function layer() {
  const M = JSON.parse(readFileSync(MODES, 'utf8'));
  const m = { $fx: {}, [XI]: M[XI] }, bundles = {};
  const s = JSON.stringify(M[XI]).toLowerCase();
  for (const [n, r] of Object.entries(M.$fx)) if (s.includes(`"${n}"`)) { m.$fx[n] = r; (bundles[r[0]] ||= []).push(r[1]); }
  const files = { '/assets/local/fx/index.json': { bundles }, '/assets/local/fx/enemy-modes.json': m };
  globalThis.fetch = async (url) => (files[url] ? { ok: true, json: async () => files[url] } : { ok: false, json: async () => null });
  const seen = [];
  const L = createFxLayer({ host: null, above: null, quality: () => 'high', dry: true, trace: (p) => seen.push(p) });
  await new Promise((r) => setTimeout(r, 10));
  return { L, seen };
}

test('“自在” ShieldBurst: the barrier layers\' statuses, added after the cast, take its three buff effects over (one copy each)', { skip: NO_FX }, async () => {
  const fetch0 = globalThis.fetch;
  try {
    const { L, seen } = await layer();
    const view = (/** @type {number} */ id) => ({ id, x: 5, y: 4, alive: true, isEnemy: true, form: null, flags: 0, statuses: new Set(), statusFrom: new Map(),
      info: { id, side: 'enemy', defId: XI, form: null } });
    const xi = view(1), bare = view(2);
    const views = new Map([[1, xi], [2, bare]]);
    L.onEvent(['tick'], views);
    assert.deepEqual(LAYERS.map((l) => L.enemyBuffFx(xi, 'key', `enemy_xi_s2[shield][${l}]`)?.on.map((sp) => sp[1])), BUFF_FX.map((n) => [n]),
      'each layer\'s buff draws one of the cast\'s three buff effects');
    seen.length = 0;
    L.onEvent(['fx', 'enemySkill', 5, 4, { id: 1, ability: 'ShieldBurst', n: 1, spell: 14.7, len: 15 }], views);
    L.onEvent(['fx', 'enemySkill', 5, 4, { id: 2, ability: 'ShieldBurst', n: 1, spell: 14.7, len: 15 }], views);
    const played = (/** @type {number} */ by) => seen.filter((p) => p.kind === 'spawn' && p.by === by && p.tag === 'cast').flatMap((p) => p.names).filter((n) => BUFF_FX.includes(n)).sort();
    assert.deepEqual(played(1), BUFF_FX, 'no status yet: the cast plays them');
    // the kit's fire adds the three layers in the same tick (as the sim does: content/enemies.js castSkill → `fire`)
    for (const l of LAYERS) { xi.statuses.add(`ab:xiShield[${l}]`); xi.statusFrom.set(`ab:xiShield[${l}]`, { fx: `buff:enemy_xi_s2[shield][${l}]` }); }
    seen.length = 0;
    L.update(0.1, null, null);
    syncStatusFx(views, L, true);
    const off = seen.filter((p) => p.kind === 'eskillBuffOff');
    assert.deepEqual(off.map((p) => p.by), [1, 1, 1], 'only the enemy whose status came');
    assert.deepEqual(off.flatMap((p) => p.names).sort(), BUFF_FX, 'its cast\'s copies of the three end as the statuses draw them');
    assert.deepEqual(seen.filter((p) => p.kind === 'status' && p.by === 1).flatMap((p) => p.names).filter((n) => BUFF_FX.includes(n)).sort(), BUFF_FX);
    // a status that comes again (the layers ended and added anew) takes nothing more
    for (const l of LAYERS) xi.statuses.delete(`ab:xiShield[${l}]`);
    syncStatusFx(views, L, true);
    for (const l of LAYERS) xi.statuses.add(`ab:xiShield[${l}]`);
    seen.length = 0;
    syncStatusFx(views, L, true);
    assert.equal(seen.filter((p) => p.kind === 'eskillBuffOff').length, 0, 'taken over once');
  } finally { globalThis.fetch = fetch0; }
});

test('a status whose buff the cast played comes long after the cast: nothing of it is taken (a later buff of its own)', { skip: NO_FX }, async () => {
  const fetch0 = globalThis.fetch;
  try {
    const { L, seen } = await layer();
    const xi = { id: 1, x: 5, y: 4, alive: true, isEnemy: true, form: null, flags: 0, statuses: new Set(), statusFrom: new Map(),
      info: { id: 1, side: 'enemy', defId: XI, form: null } };
    const views = new Map([[1, xi]]);
    L.onEvent(['tick'], views);
    L.onEvent(['fx', 'enemySkill', 5, 4, { id: 1, ability: 'ShieldBurst', n: 1, spell: 0.5, len: 1 }], views);
    for (let i = 0; i < 30; i++) L.update(0.1, null, null);
    xi.statuses.add('ab:xiShield[a]'); xi.statusFrom.set('ab:xiShield[a]', { fx: 'buff:enemy_xi_s2[shield][a]' });
    seen.length = 0;
    syncStatusFx(views, L, true);
    assert.equal(seen.filter((p) => p.kind === 'eskillBuffOff').length, 0);
    assert.ok(seen.some((p) => p.kind === 'status' && p.names.includes('enemy_xi_skill_02_buff')), 'its status draws it');
  } finally { globalThis.fetch = fetch0; }
});
