// S2C (shared/protocol.js) against the server's source: every frame the server sends is on the list, and nothing on the
// list has stopped being sent. The list is written by hand and no code reads it, so only this sweep keeps it true.
// Run: node --test test/s2c-messages.test.js
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { C2S, S2C } from '../shared/protocol.js';

const SERVER = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'server');
const PLAIN = ['welcome', 'ok', 'error', 'pong']; // the names without a dot

/** Every `t: '<name>'` of the server's code (comments left out): name → the files. The sim's own `t:` tags have no dot. */
function sentFrames() {
  const out = new Map();
  for (const f of fs.readdirSync(SERVER, { recursive: true }).map(String).filter((x) => x.endsWith('.js')).sort()) {
    const src = fs.readFileSync(path.join(SERVER, f), 'utf8').replace(/^\s*(?:\/\/|\/?\*).*$/gm, '');
    for (const [, name] of src.matchAll(/\bt: '([a-z]+(?:\.[A-Za-z]+)?)'/g)) {
      if (name.includes('.') || PLAIN.includes(name)) out.set(name, [...(out.get(name) ?? []), f]);
    }
  }
  return out;
}

test('every message type the server sends is in S2C, and every S2C type is sent', () => {
  const sent = sentFrames();
  assert.ok(sent.has('m.public') && sent.has('m.roundDmg') && sent.has('room.state'), 'the sweep reads the frames');
  // a client message's name in the server's code (a replayed b.result) is no frame it sends
  const unlisted = [...sent].filter(([name]) => !S2C.includes(name) && !Object.hasOwn(C2S, name)).map(([name, files]) => `${name} (${files.join(', ')})`);
  assert.deepEqual(unlisted, [], 'sent, but not in S2C: add it to shared/protocol.js S2C (or shared/local.js LOCAL_S2C) with its fields');
  assert.deepEqual(S2C.filter((name) => !sent.has(name)), [], 'in S2C, but the server never sends it: drop it from the list');
});
