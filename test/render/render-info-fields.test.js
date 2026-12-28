// test/render/render-info-fields.test.js — every UnitInfo field (sim snapshot.js unitInfo) reaches the battle views
// through render/app/info.js renderInfo, or is listed here with its reason (docs/rules/render.md 「함정」 「유닛 정보는
// renderInfo를 지나야 화면에 닿는다」). renderInfo copies a fixed set of fields, so a field the sim adds and renderInfo does
// not name is dropped on the real match path (m.field, 'spawn' events) while tests that build a view from UnitInfo by hand
// still pass: `walks` (2026-11-12), then `bounty`, `equip`, `potential`, `cultivate` (2026-11-29) went that way.
import test from 'node:test';
import assert from 'node:assert/strict';
import { unitInfo } from '../../server/sim/snapshot.js';
import { renderInfo } from '../../public/js/render/app/info.js';

/** UnitInfo fields the views do not take, each with why. */
const NOT_RENDERED = new Map(/** @type {[string, string][]} */ ([]));

const sample = { id: 1, side: 'enemy', kind: 'enemy', defId: 'x', s: { maxHp: 1 }, mods: {}, buffs: [] };

test('renderInfo keeps every UnitInfo field (or the field is listed with its reason)', () => {
  // unitInfo writes every key, absent ones as undefined, so its keys are the whole field list
  const fields = Object.keys(unitInfo(sample));
  assert.ok(fields.length >= 20 && fields.includes('walks') && fields.includes('bounty'), `the sweep reads the real field list (${fields.join(', ')})`);
  const kept = new Set(Object.keys(renderInfo({ id: 1 }) || {}));
  const dropped = fields.filter((k) => !kept.has(k) && !NOT_RENDERED.has(k));
  assert.deepEqual(dropped, [], `UnitInfo fields renderInfo drops: ${dropped.join(', ')} — a real match's views never see them `
    + '(add them to render/app/info.js renderInfo, or to NOT_RENDERED with the reason; docs/rules/render.md 「함정」 「유닛 정보는 renderInfo를 지나야 화면에 닿는다」)');
  for (const k of NOT_RENDERED.keys()) assert.ok(fields.includes(k), `NOT_RENDERED lists ${k}, which UnitInfo no longer has`);
});

test('renderInfo passes the values of the fields it was missing', () => {
  const info = renderInfo({ id: 1, side: 'ally', kind: 'op', defId: 'char_x', bounty: true, equip: 'uniequip_002_x', potential: 3, cultivate: 2 });
  assert.ok(info);
  assert.equal(info.bounty, true);
  assert.equal(info.equip, 'uniequip_002_x');
  assert.equal(info.potential, 3);
  assert.equal(info.cultivate, 2);
  const none = renderInfo({ id: 2, defId: 'x', bounty: 'yes', equip: '', potential: 1.5 });
  assert.ok(none);
  assert.equal(none.bounty, undefined);
  assert.equal(none.equip, undefined);
  assert.equal(none.potential, undefined);
});
