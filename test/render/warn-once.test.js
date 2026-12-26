// An exception the field view survives is told once per place (render/app/warn-once.js): the console, and the bug
// report's error log — an effect that throws at every event was invisible.

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createWarnOnce } from '../../public/js/render/app/warn-once.js';
import { errorLog, clearErrorLog } from '../../public/js/diag.js';

test('the first exception of each place goes to the console and the error log, the rest stay quiet', (t) => {
  const warn = t.mock.method(console, 'warn', () => {});
  clearErrorLog();
  const warnOnce = createWarnOnce();
  const e = ['atk', 1, 2];
  for (let i = 0; i < 3; i++) warnOnce('event effect', new Error(`boom ${i}`), e);
  warnOnce('frame', new Error('frame boom'));
  assert.deepEqual(warn.mock.calls.map((c) => c.arguments[0]), ['[render] event effect failed', '[render] frame failed']);
  assert.ok(warn.mock.calls[0].arguments[1] === e, 'the event is in the console');
  assert.deepEqual(errorLog().map((x) => [x.source, x.message, x.detail]), [['render', 'boom 0', 'event effect failed'], ['render', 'frame boom', 'frame failed']]);
  createWarnOnce()('frame', new Error('the next field'));
  assert.equal(errorLog().length, 3, 'a new field view tells again');
  clearErrorLog();
});
