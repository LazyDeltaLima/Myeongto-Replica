// The shut shop (docs/rules/ui.md 「접힌 상점」): the client opens the shop only in the prep's main step and while the player is
// not ready (AutoChessGameStatus.shopValid). The screen folds and locks the bar from this alone (screens/game.js; the browser
// check is test/ui/ready-fold.e2e.test.js).

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { PHASE } from '../../shared/constants.js';

const { shopShut } = await import('../../public/js/ui/gameLogic.js');

test('shopShut: open in the prep until the player is ready, shut in every other phase', () => {
  assert.equal(shopShut(PHASE.PREP, { ready: false }), false);
  assert.equal(shopShut(PHASE.PREP, {}), false, 'a missing flag is not ready');
  assert.equal(shopShut(PHASE.PREP, { ready: true }), true);
  for (const p of Object.values(PHASE)) if (p !== PHASE.PREP) assert.equal(shopShut(p, { ready: false }), true, p);
});
