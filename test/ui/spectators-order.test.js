// The in-match spectator roster puts the seat reservations first, in the order they will be seated
// (docs/rules/ui.md 「플레이 중 관전자 수·명단」).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { rosterOrder } from '../../public/js/ui/spectators.js';

test('rosterOrder: reservations by their place first, the rest keep the server order', () => {
  const rows = [{ playerId: 'a' }, { playerId: 'b', reserved: 2 }, { playerId: 'c' }, { playerId: 'd', reserved: 1 }, { playerId: 'e', connected: false }];
  assert.deepEqual(rosterOrder(rows).map((s) => s.playerId), ['d', 'b', 'a', 'c', 'e']);
  assert.deepEqual(rows.map((s) => s.playerId), ['a', 'b', 'c', 'd', 'e'], 'the store row list is not reordered in place');
  assert.deepEqual(rosterOrder([]), []);
});
