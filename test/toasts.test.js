// public/js/ui/toasts.js: the toast stack's lifetime (merging and describeError are in client-static.test.js).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { toast, dismissToast, toastIds } from '../public/js/ui/toasts.js';

test('toasts: dismissing a toast that is already leaving still removes it', (t) => {
  t.mock.timers.enable({ apis: ['setTimeout'] });
  const id = toast('该队友当前没有战场', 'warn');
  dismissToast(id); // the first press: the exit animation starts
  dismissToast(id); // a second press while it fades used to cancel the removal and leave it on screen, invisible
  t.mock.timers.tick(200);
  assert.ok(!toastIds().includes(id), 'the faded toast left the stack');
});

test('toasts: in a match the stack behaves like the client\'s (3.4 s, no repeat of a showing text, at most 5)', (t) => {
  t.mock.timers.enable({ apis: ['setTimeout'] });
  const had = Object.getOwnPropertyDescriptor(globalThis, 'document');
  const classes = new Set(['sp-in-match']);
  Object.defineProperty(globalThis, 'document', { configurable: true, value: { documentElement: { classList: { contains: (/** @type {string} */ c) => classes.has(c) } } } });
  t.after(() => { if (had) Object.defineProperty(globalThis, 'document', had); else Reflect.deleteProperty(globalThis, 'document'); });

  const a = toast('资金不足', 'error');
  t.mock.timers.tick(3000);
  assert.equal(toast('资金不足', 'warn'), a, 'a text that is showing is not shown again');
  t.mock.timers.tick(399);
  assert.ok(toastIds().includes(a));
  t.mock.timers.tick(1); // 3.4 s: it slides out, and the repeat did not make it stay longer
  assert.notEqual(toast('资金不足', 'error'), a, 'a leaving toast does not hold its text');
  t.mock.timers.tick(399);
  assert.ok(toastIds().includes(a), 'still sliding out');
  t.mock.timers.tick(1);
  assert.ok(!toastIds().includes(a));
  t.mock.timers.tick(3000);
  t.mock.timers.tick(400);
  assert.deepEqual(toastIds(), []);

  const ids = ['1', '2', '3', '4', '5', '6'].map((x) => toast(x));
  assert.deepEqual(toastIds(), ids, 'a new toast goes below the others; the oldest slides out');
  t.mock.timers.tick(400);
  assert.deepEqual(toastIds(), ids.slice(1), 'at most 5');
  t.mock.timers.tick(3000);
  t.mock.timers.tick(400);
  assert.deepEqual(toastIds(), []);
});
