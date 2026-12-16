// test/render/enemy-buff-event-fx.test.js — the events of an enemy's nested buff templates (2026-12-07, docs/rules/fx.md
// 「적 이펙트 바인딩」 중첩 버프 템플릿의 사건, 공식 클라에서 확인).
// 喷气人 (enemy_2004_balloon): its TakeOff buff enemy_balloon_s creates balloon_s[trigger], whose tick (ON_BUFF_TRIGGER, when
// blocked) creates balloon_s[fly] and lays enemy_balloon_take_off_01_start_l / _r / _02 on it; balloon_s[fly]'s end
// (ON_BUFF_FINISH) lays enemy_balloon_land_01_start_* — the extraction keeps them by that buff key and event (enemy-modes.json
// `buffEvent`), the sim names both moments ({ buff, ev } on its takeoff 'telegraph' and its landing 'phase'), the render
// plays them in place of the stand-in. 萨卡兹穿刺手 (enemy_1072_dlancer): its dlancer_t[trigger] tick creates no effect
// itself — it creates a speed layer dlancer_t[core] whose own effect (overrideEffectKey dlancer_buff_01_start) is held with
// the layers (Entity.AddBuffEffect), so the sim's rush status names that buff (`fxTag`). A real battle (the kits); the render
// on the extracted bindings.
import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { createFxLayer } from '../../public/js/render/fxgame.js';
import { makeBattle, chessRec } from '../helpers/battleHarness.js';

const MODES = new URL('../../public/assets/local/fx/enemy-modes.json', import.meta.url);
const NO_FX = !existsSync(MODES) && 'no extracted enemy effects';
const BALLOON = 'enemy_2004_balloon', LANCER = 'enemy_1072_dlancer', MNCRER = 'enemy_10156_mncrer';
const guard = chessRec({ id: 'gd', profession: 'WARRIOR', skill: null, rangeGrid: [[0, 0]], stats: { hp: 1e9, atk: 0, def: 0, bat: 99, blockCnt: 9 } });

/** 喷气人 walking into a guard that never dies: it takes off, flies its 7 s and lands. */
function runBalloon() {
  const h = makeBattle({ defs: { chess: { gd: guard } }, timeLimit: 900, autoFinish: false, seed: 5, flags: { dpPerSec: 0, dpMax: 999 }, units: [{ uid: 1, chessId: 'gd', row: 10, col: 5 }] });
  h.step();
  const e = h.spawn(BALLOON, { pos: [10, 6] });
  const from = h.events.length;
  for (let i = 0; i < 12 * 30; i++) h.step();
  return { h, e, ev: h.events.slice(from) };
}
const named = (ev, id) => ev.filter((x) => x[0] === 'fx' && x[4]?.id === id && typeof x[4].buff === 'string');

test('喷气人 (sim): its takeoff names balloon_s[trigger]\'s tick, its landing balloon_s[fly]\'s end', () => {
  const { e, ev } = runBalloon();
  assert.deepEqual(named(ev, e.id).slice(0, 2).map((x) => [x[1], x[4].buff, x[4].ev]), [['telegraph', 'balloon_s[trigger]', 2], ['phase', 'balloon_s[fly]', 1]]);
});

test('萨卡兹穿刺手 (sim): its rush status names its speed layers\' client buff dlancer_t[core]', () => {
  const h = makeBattle({ timeLimit: 900, autoFinish: false, seed: 5, units: [] });
  h.step();
  const e = h.spawn(LANCER, { pos: [9, 5], routeIndex: 0 });
  const from = h.events.length;
  for (let i = 0; i < 3 * 30; i++) h.step();
  const on = h.events.slice(from).find((x) => x[0] === 'status' && x[1] === e.id && x[2] === 'ab:rush' && x[3]);
  assert.equal(on?.[5]?.fx, 'buff:dlancer_t[core]', 'the rush is shown with its layers\' buff (render/fxstatus.js)');
});

/** A dry effect layer on the extracted bindings of `ids` (the module keeps the first index it loads: every test asks for all). */
async function layer(ids) {
  const M = JSON.parse(readFileSync(MODES, 'utf8'));
  const m = { $fx: {} }, bundles = {};
  for (const id of ids) m[id] = M[id];
  const s = JSON.stringify(ids.map((id) => M[id])).toLowerCase();
  for (const [n, r] of Object.entries(M.$fx)) if (s.includes(`"${n}"`)) { m.$fx[n] = r; (bundles[r[0]] ||= []).push(r[1]); }
  const files = { '/assets/local/fx/index.json': { bundles }, '/assets/local/fx/enemy-modes.json': m };
  globalThis.fetch = async (url) => (files[url] ? { ok: true, json: async () => files[url] } : { ok: false, json: async () => null });
  const seen = [];
  const L = createFxLayer({ host: null, above: null, quality: () => 'high', dry: true, trace: (p) => seen.push(p) });
  await new Promise((r) => setTimeout(r, 10));
  return { L, seen };
}

test('喷气人 (render): the takeoff and landing effects at those moments, no stand-in', { skip: NO_FX }, async () => {
  const fetch0 = globalThis.fetch;
  try {
    const { e, ev } = runBalloon();
    const { L, seen } = await layer([BALLOON, MNCRER, 'enemy_1407_hummbd']);
    const v = { id: e.id, x: e.x, y: e.y, alive: true, isEnemy: true, form: null, flags: 0, statuses: new Set(), info: { id: e.id, side: 'enemy', defId: BALLOON, form: null },
      knowsForm: (/** @type {unknown} */ k) => k == null || k === 'Fly' };
    const views = new Map([[e.id, v]]);
    L.onEvent(['tick'], views);
    const out = named(ev, e.id).slice(0, 2).map((x) => {
      seen.length = 0;
      L.onEvent(x, views);
      return [x[1], seen.filter((p) => Array.isArray(p.names)).flatMap((p) => p.names).sort(), L.ownsFx(x)];
    });
    assert.deepEqual(out, [
      ['telegraph', ['enemy_balloon_take_off_01_start_02', 'enemy_balloon_take_off_01_start_l', 'enemy_balloon_take_off_01_start_r'], true],
      ['phase', ['enemy_balloon_land_01_start_02', 'enemy_balloon_land_01_start_l', 'enemy_balloon_land_01_start_r'], true],
    ]);
  } finally { globalThis.fetch = fetch0; }
});

test('the extracted bindings: 喷气人\'s nested buff events by key and event; 穿刺手\'s tick has none of its own', { skip: NO_FX }, () => {
  const m = JSON.parse(readFileSync(MODES, 'utf8'));
  assert.deepEqual(Object.keys(m[BALLOON].buffEvent || {}).sort(), ['balloon_s[fly]', 'balloon_s[trigger]']);
  for (const n of [...m[BALLOON].buffEvent['balloon_s[trigger]']['2'], ...m[BALLOON].buffEvent['balloon_s[fly]']['1']]) {
    assert.ok(m.$fx[n.toLowerCase()], `${n} extracted (tools/local-extract/enemy_bindings.py --extract --id ${BALLOON})`);
  }
  // a CreateBuff's overrideEffectKey is the created buff's own (held) effect, not one its event creates — and an
  // overrideKey is no effect at all (enemy_bindings.py template_info)
  assert.equal(m[LANCER].buffEvent, undefined);
  assert.deepEqual(m[LANCER].buffFx['dlancer_t[core]'], ['dlancer_buff_01_start']);
});

// 2026-12-16 (docs/rules/fx.md 「적 이펙트 바인딩」 쓰러질 때 재능 이펙트, 공식 클라에서 확인): 新手祭司学徒's talent buff
// enemy_mncrer_heal_water, ON_OWNER_KILLED: CheckAbnormalFlag SILENCED → EmitProjectile (true, though its null-start projectile
// is never born) → CreateEffect enemy_mncrer_die_start on the BUFF_OWNER. The extraction keeps it under that buff's own key
// and event 3; the sim names the moment after its 'die' ('ownerKilled'); the render plays it unowned on the falling body.
test('新手祭司学徒 (sim → render): its death plays enemy_mncrer_die_start from its talent buff\'s ON_OWNER_KILLED', { skip: NO_FX }, async () => {
  const fetch0 = globalThis.fetch;
  try {
    const h = makeBattle({ timeLimit: 900, autoFinish: false, seed: 5, units: [] });
    h.step();
    const e = h.spawn(MNCRER, { pos: [10, 6] });
    const from = h.events.length;
    h.b.kill(e, null);
    h.step();
    const ev = h.events.slice(from);
    const die = ev.findIndex((x) => x[0] === 'die' && x[1] === e.id), k = ev.findIndex((x) => x[0] === 'fx' && x[1] === 'ownerKilled' && x[4]?.id === e.id);
    assert.ok(die >= 0 && k > die, 'the moment comes after its \'die\' (the death hooks run after it)');
    const { L, seen } = await layer([BALLOON, MNCRER, 'enemy_1407_hummbd']);
    const v = { id: e.id, x: e.x, y: e.y, alive: true, isEnemy: true, form: null, flags: 0, statuses: new Set(), info: { id: e.id, side: 'enemy', defId: MNCRER, form: null } };
    const views = new Map([[e.id, v]]);
    L.onEvent(['tick'], views);
    L.onEvent(ev[die], views);
    v.alive = false;
    seen.length = 0;
    L.onEvent(ev[k], views);
    assert.deepEqual(seen.filter((p) => Array.isArray(p.names)).flatMap((p) => p.names), ['enemy_mncrer_die_start']);
    assert.equal(L.ownsFx(ev[k]), true, 'no stand-in');
  } finally { globalThis.fetch = fetch0; }
});

// 2026-12-16 (docs/rules/fx.md 「적 이펙트 바인딩」 쓰러질 때 재능 이펙트): 远眺's death effect rides the sim's 'explode' kind 'expose'
// ({ id, buff, ev: 3 }) that comes after its 'die' in the same tick. The render keeps a killed enemy's view in `views` while it fades
// (app.js: v.alive false, units.js `dying` ≥ 0.25 s, dropped only by the frame's update after the tick's events ran in order), so
// like its dead effect (edeathFx) the ev 3 moment plays on the falling body: here the real sim's order, a view that is down.
test('远眺 (sim → render): its death \'explode\' expose comes after its \'die\' and plays enemy_hummbd_die_02 on the downed view', { skip: NO_FX }, async () => {
  const fetch0 = globalThis.fetch;
  try {
    const HUM = 'enemy_1407_hummbd';
    const h = makeBattle({ timeLimit: 900, autoFinish: false, seed: 5, units: [] });
    h.step();
    const e = h.spawn(HUM, { pos: [10, 6] });
    const from = h.events.length;
    h.b.kill(e, null);
    h.step();
    const ev = h.events.slice(from);
    const die = ev.findIndex((x) => x[0] === 'die' && x[1] === e.id);
    const k = ev.findIndex((x) => x[0] === 'fx' && x[1] === 'explode' && x[4]?.id === e.id && x[4].buff === 'enemy_hummbd_t' && x[4].ev === 3);
    assert.ok(die >= 0 && k > die, 'the moment comes after its \'die\' (the death hooks run after it)');
    const { L, seen } = await layer([BALLOON, MNCRER, HUM]);
    const v = { id: e.id, x: e.x, y: e.y, alive: true, isEnemy: true, form: null, flags: 0, statuses: new Set(), info: { id: e.id, side: 'enemy', defId: HUM, form: null } };
    const views = new Map([[e.id, v]]);
    L.onEvent(['tick'], views);
    L.onEvent(ev[die], views);
    v.alive = false;
    seen.length = 0;
    L.onEvent(ev[k], views);
    assert.deepEqual(seen.filter((p) => Array.isArray(p.names)).flatMap((p) => p.names), ['enemy_hummbd_die_02']);
    assert.equal(L.ownsFx(ev[k]), true, 'no stand-in ring');
  } finally { globalThis.fetch = fetch0; }
});

test('the extracted bindings: an ON_OWNER_KILLED CreateEffect on the buff\'s owner only (新手祭司学徒, 远眺), not one on the units it hands a buff to', { skip: NO_FX }, () => {
  const m = JSON.parse(readFileSync(MODES, 'utf8'));
  assert.deepEqual(m[MNCRER].buffEvent, { enemy_mncrer_heal_water: { 3: ['enemy_mncrer_die_start'] } });
  assert.ok(m.$fx.enemy_mncrer_die_start, `enemy_mncrer_die_start extracted (tools/local-extract/enemy_bindings.py --extract --id ${MNCRER})`);
  // its talent Boom's projectile, from the template's EmitProjectile (enemy_bindings.py emit_part: a root talent's buff template)
  assert.deepEqual(m[MNCRER].skills?.boom?.proj?.hit, ['enemy_mncrer_die_hit_1']);
  assert.ok(m.$fx.enemy_mncrer_die_hit_1, `enemy_mncrer_die_hit_1 extracted (tools/local-extract/enemy_bindings.py --extract --id ${MNCRER})`);
  assert.deepEqual(m.enemy_1407_hummbd.buffEvent, { enemy_hummbd_t: { 3: ['enemy_hummbd_die_02'] } });
  // 狂欢时刻's enemy_cnvbln[killed]: its effect is on the units its CreateBuffInRange reaches
  assert.equal(m.enemy_10040_cnvbln?.buffEvent?.['enemy_cnvbln[killed]'], undefined);
});

// 2026-12-16 (docs/rules/fx.md 「적 이펙트 바인딩」 쓰러질 때 재능 이펙트): 新手祭司学徒's death heal is its talent Boom's
// projectile_enemy_mncrer_heal, which hits every unit of its side in its circle as its 0.7 s life ends; its `_effectsWhenHit`
// enemy_mncrer_die_hit_1 (EffectBehaviour.OnHitTarget) plays on each — the one at full HP too, which gets no 'heal' event. The
// sim's 'explode' names them (`hit`); by then the healer's view is gone (the render keeps the one it left at its 'die').
test('新手祭司学徒 (sim → render): its death heal plays enemy_mncrer_die_hit_1 on every enemy it hits, after its view is gone', { skip: NO_FX }, async () => {
  const fetch0 = globalThis.fetch;
  try {
    const h = makeBattle({ timeLimit: 900, autoFinish: false, seed: 5, units: [] });
    h.step();
    const e = h.spawn(MNCRER, { pos: [10, 6] }), hurt = h.spawn(MNCRER, { pos: [10, 6] }), full = h.spawn(MNCRER, { pos: [10, 6] });
    hurt.hp = hurt.s.maxHp / 2;
    const from = h.events.length;
    h.b.kill(e, null);
    let k = -1, ev = [];
    for (let i = 0; i < 200 && k < 0; i++) {
      h.step();
      ev = h.events.slice(from);
      k = ev.findIndex((x) => x[0] === 'fx' && x[1] === 'explode' && x[4]?.id === e.id);
    }
    assert.ok(k >= 0, 'the heal strikes');
    assert.deepEqual([...ev[k][4].hit].sort(), [hurt.id, full.id].sort(), 'both units in its circle, healed or not');
    assert.equal(ev[k][4].ability, 'Boom');
    assert.ok(ev.some((x) => x[0] === 'heal' && x[1] === hurt.id) && !ev.some((x) => x[0] === 'heal' && x[1] === full.id), 'only the hurt one has a heal event');
    const { L, seen } = await layer([BALLOON, MNCRER, 'enemy_1407_hummbd']);
    const view = (u) => ({ id: u.id, x: u.x, y: u.y, alive: true, isEnemy: true, form: null, flags: 0, statuses: new Set(), info: { id: u.id, side: 'enemy', defId: MNCRER, form: null } });
    const views = new Map([e, hurt, full].map((u) => [u.id, view(u)]));
    L.onEvent(['tick'], views);
    L.onEvent(ev.find((x) => x[0] === 'die' && x[1] === e.id), views);
    views.delete(e.id);   // its fade ended before the strike
    seen.length = 0;
    L.onEvent(ev[k], views);
    const hits = seen.filter((p) => Array.isArray(p.names) && p.names.includes('enemy_mncrer_die_hit_1'));
    assert.equal(hits.length, 2, `one on each unit hit: ${JSON.stringify(seen)}`);
    assert.equal(L.ownsFx(ev[k]), true, 'no stand-in heal ring (the projectile has no effect of its own on the spot)');
  } finally { globalThis.fetch = fetch0; }
});
