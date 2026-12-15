// tools/ui-check browser steps: the `eval` step hands its text to the page as an async function body (no browser: a
// stub page records what it was given), and an unknown step still stops.
import test from 'node:test';
import assert from 'node:assert/strict';
import { runSteps } from '../tools/ui-check/browser.mjs';

const stubPage = () => {
  const calls = [];
  return { calls, evaluate: async (fn) => { calls.push(fn); return true; } };
};

test('ui-check steps: eval runs the text as the body of an async function in the page', async () => {
  const page = stubPage();
  await runSteps(page, [{ eval: "globalThis.__SP__.store.patch('ui', { queue: null })" }]);
  const first = page.calls[0];
  assert.equal(typeof first, 'string', 'a string goes to Runtime.evaluate (no page CSP), not a function');
  assert.match(first, /^\(async \(\) => \{ globalThis\.__SP__\.store\.patch\('ui', \{ queue: null \}\)\n\}\)\(\)$/);
});

test('ui-check steps: a step it does not know stops the run', async () => {
  await assert.rejects(() => runSteps(stubPage(), [{ evl: 'x' }]), /unknown step/);
});
