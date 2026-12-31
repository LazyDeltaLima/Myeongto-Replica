// No detail card has a close button (GitHub #3, maintainer decision 2026-10-14: the client's UICharacterInfoPanel and
// its autochess sub-panels have none). Every card closes without one: a card the field opened on the next field press
// (closesOnFieldPress), a card the shop opened on a press elsewhere (ui/shopBar.js), a card a window opened — the
// 敌方情报 / 本局信息 drawer's rows, a bond popup's members — on a press anywhere but the card or a row that opens another
// card, and with its window; Esc closes any of them (screens/game.js). The browser check is in the maintainer's notes.

import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { closesOnOutsidePress, drawerClosesOnPress, openedFromWindow, windowCardGone, closesOnFieldPress, cardUnitGone, WINDOW_CARD_KEEP } from '../../public/js/ui/gameLogic.js';
import { familySource } from '../helpers/sourceFamily.js';
// the inline JSDoc types of a callback's parameters (types/README.md 「Strict」) are not part of the wiring pinned here
const INLINE_TYPES = /\/\*\* @type \{.*?\} \*\/ /g;

const read = (p) => readFileSync(new URL(`../../${p}`, import.meta.url), 'utf8');
/** A stand-in for a pressed element: `closest` answers for the selectors listed in `inside`. */
const el = (...inside) => ({ closest: (sel) => (sel.split(',').map((s) => s.trim()).some((s) => inside.includes(s)) ? {} : null) });

describe('a card a window opened closes on a press elsewhere', () => {
  const drawerCard = { kind: 'enemy', id: 'enemy_1007_slime', count: 3, from: 'drawer' };
  const bondCard = { kind: 'chess', id: 'chess_x', owner: 'p1', from: 'bond' };

  test('which cards follow the rule', () => {
    assert.equal(openedFromWindow(drawerCard), true);
    assert.equal(openedFromWindow(bondCard), true);
    assert.equal(openedFromWindow({ kind: 'piece', uid: 3 }), false, 'a field card: closesOnFieldPress');
    assert.equal(openedFromWindow({ kind: 'item', id: 'x' }), false, 'a shop card: the shop bar closes it');
    assert.equal(openedFromWindow(null), false);
    assert.equal(closesOnFieldPress(drawerCard), false, 'a field press reaches it through closesOnOutsidePress instead');
  });

  test('a press on the board, the window\'s empty area or the HUD closes it', () => {
    for (const card of [drawerCard, bondCard]) {
      assert.equal(closesOnOutsidePress(card, el()), true, 'the board canvas');
      assert.equal(closesOnOutsidePress(card, el('.edrawer')), true, 'the drawer\'s empty area');
      assert.equal(closesOnOutsidePress(card, null), true);
    }
    assert.equal(closesOnOutsidePress(bondCard, el('.bpop')), true, 'the bond popup\'s empty area');
  });

  test('a press on the card, a dialog or a row that opens another card keeps it', () => {
    for (const card of [drawerCard, bondCard]) {
      for (const sel of ['.dpanel', '.modal', '.erow', '.ibanned__one', '.bpop__member', 'button.bpop__harmony']) {
        assert.equal(closesOnOutsidePress(card, el(sel)), false, sel);
      }
    }
    assert.equal(closesOnOutsidePress(drawerCard, el('.bpop')), false, 'a popup the drawer card\'s bond chip opened');
    assert.equal(closesOnOutsidePress({ kind: 'piece', uid: 1 }, el()), false, 'other cards are not this rule\'s');
    assert.match(WINDOW_CARD_KEEP, /\.dpanel/);
  });

  test('the card goes with its window', () => {
    assert.equal(windowCardGone(drawerCard, { drawer: null, bond: { id: 'b' } }), true);
    assert.equal(windowCardGone(drawerCard, { drawer: 'enemies', bond: null }), false);
    assert.equal(windowCardGone(bondCard, { drawer: 'info', bond: null }), true);
    assert.equal(windowCardGone(bondCard, { drawer: null, bond: { id: 'b' } }), false);
    assert.equal(windowCardGone({ kind: 'piece', uid: 1 }, {}), false);
  });
});

describe('the 本局信息 / 敌方情报 drawer closes on a press outside it', () => {
  test('the board, the HUD and the right 🔍 close it', () => {
    assert.equal(drawerClosesOnPress(el()), true, 'the board canvas or the HUD');
    assert.equal(drawerClosesOnPress(el('.gtop')), true, 'the top bar');
    assert.equal(drawerClosesOnPress(null), true);
  });
  test('the drawer, what it opened, a dialog and its own toggle keep it', () => {
    for (const sel of ['.edrawer', '.dpanel', '.modal', '.bpop', '.bpop-nav', '[data-testid="check-player"]']) {
      assert.equal(drawerClosesOnPress(el(sel)), false, sel);
    }
  });
  test('the match screen wires it', () => {
    assert.match(familySource('public/js/screens/game.js').replace(INLINE_TYPES, ''), /const onDown = \(e\) => \{ if \(drawerClosesOnPress\(\(?e\.target\)?\)\) setDrawer\(null\); \};/);
  });
});

describe('the match screen wires it', () => {
  const game = familySource('public/js/screens/game.js');
  test('the drawer rows and the bond members mark where their card came from', () => {
    assert.match(game.replace(INLINE_TYPES, ''), /onEnemy=\$\{\(k, n, grant\) => setDetail\(\{ kind: 'enemy', id: k, count: n, grant: grant \?\? null, from: 'drawer' \}\)\}/);
    assert.match(game.replace(INLINE_TYPES, ''), /onChess=\$\{\(id\) => setDetail\(\{ kind: 'chess', id, foreign: true, from: 'drawer' \}\)\}/);
    assert.match(game, /diy: diy \|\| null, from: 'bond' \}\)\} \/>/);
  });
  test('a window press closes it, its window closing closes it, Esc closes a bond member\'s card before its popup', () => {
    assert.match(game, /window\.addEventListener\('pointerdown', onDown, true\);/);
    assert.match(game.replace(INLINE_TYPES, ''), /setDetail\(\(d\) => \(closesOnOutsidePress\(d, \(?e\.target\)?\) \? null : d\)\)/);
    assert.match(game, /setDetail\(\(d\) => \(windowCardGone\(d, \{ drawer, bond: bondOpen \}\) \? null : d\)\);/);
    assert.ok(game.indexOf("else if (L.detail?.from === 'bond') setDetail(null);") < game.indexOf('else if (L.bondOpen) setBondOpen(null);'));
    assert.match(game, /'\.bpop, \.bpop-nav, \.bslot, \[data-bond\], \.modal, \.dpanel'/, 'a press in the member card keeps its popup');
  });
  test('no card renders a close button', () => {
    assert.doesNotMatch(read('public/js/ui/detailPanel.js'), /dpanel__close/);
    assert.doesNotMatch(read('public/css/screens/game-panels.css'), /dpanel__close/);
    assert.doesNotMatch(read('public/css/hud-art.css'), /dpanel__close/);
  });
});

describe('a card of a battle unit goes with the unit', () => {
  const snap = new Map([[7, [7, 5, 9, 800, 1000]], [8, [8, 6, 9, 0, 1000]]]);
  const card = (unitId, unit = { side: 'ally', kind: 'op' }) => ({ kind: 'unit', unitId, unit });
  const battle = { battle: true };
  test('knocked out (HP 0) or withdrawn (no tuple): an operator or a summon', () => {
    assert.equal(cardUnitGone(card(7), snap, battle), false);
    assert.equal(cardUnitGone(card(8), snap, battle), true);
    assert.equal(cardUnitGone(card(9), snap, battle), true);
    assert.equal(cardUnitGone(card(9, { side: 'ally', kind: 'token' }), snap, battle), true);
  });
  test('kept: an enemy, a walking ally, a prep board card, before the first snapshot, no card', () => {
    assert.equal(cardUnitGone(card(9, { side: 'enemy', kind: 'enemy' }), snap, battle), false);
    assert.equal(cardUnitGone(card(9, { side: 'ally', walks: true }), snap, battle), false);
    assert.equal(cardUnitGone(card(9), snap, { battle: false }), false);
    assert.equal(cardUnitGone(card(9), new Map(), battle), false);
    assert.equal(cardUnitGone({ kind: 'piece', uid: 9 }, snap, battle), false);
    assert.equal(cardUnitGone(null, snap, battle), false);
  });
  test('a device card closes destroyed, as before', () => {
    assert.equal(cardUnitGone({ kind: 'device', device: { unitId: 8 } }, snap), true);
    assert.equal(cardUnitGone({ kind: 'device', device: { unitId: 7 } }, snap), false);
    assert.equal(cardUnitGone({ kind: 'device', device: {} }, snap), false);
  });
  test('the match screen asks it of the open card', () => {
    const src = familySource('public/js/screens/game.js').replace(INLINE_TYPES, '');
    assert.match(src, /cardUnitGone\(detailTarget, snapUnitsRef\.current, \{ battle: !showPrep && !field\?\.prep \}\)\) setDetail\(null\)/);
  });
});
