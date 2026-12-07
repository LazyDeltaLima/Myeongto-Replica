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
const BALLOON = 'enemy_2004_balloon', LANCER = 'enemy_1072_dlancer';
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

/** A dry effect layer on the extracted bindings of `ids`. */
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
    const { L, seen } = await layer([BALLOON]);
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
