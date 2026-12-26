// The browser client's binary frames (public/js/net.js header): a binary frame is a message's JSON compressed with
// deflate-raw (server/net.js deflateFrame); it is inflated and handled as its text, and the frames after it wait, so the
// messages are handled in the order they came.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { deflateRawSync } from 'node:zlib';
import { INFLATES, Net, inflateFrame } from '../public/js/net.js';
import { deflateFrame } from '../server/net.js';

function connected() {
  const sockets = [];
  class Socket {
    constructor() { this.readyState = 1; this.sent = []; sockets.push(this); }
    send(raw) { this.sent.push(raw); }
    close() { this.readyState = 3; }
  }
  const net = new Net({ WebSocket: Socket, url: 'ws://test/ws' });
  net.connect();
  const ws = sockets[0];
  ws.onopen?.();
  /** @type {string[]} */
  const seen = [];
  for (const t of ['lobby.rooms', 'a.after', 'b.later']) net.on(t, (m) => seen.push(`${t}:${JSON.stringify(m.rooms ?? m.n ?? null)}`));
  const binary = (msg) => { const b = deflateRawSync(JSON.stringify(msg)); return b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength); };
  return { net, ws, seen, binary, done: () => net.close() };
}
const settle = () => new Promise((r) => setTimeout(r, 50));
/** Wait until `n` frames were handled (the inflate runs on another thread) and the queue behind them is empty. */
async function arrived(seen, n) {
  for (const end = performance.now() + 5000; seen.length < n && performance.now() < end;) await new Promise((r) => setTimeout(r, 5));
  await new Promise((r) => setTimeout(r, 0));   // (the last frame's place in the queue is given up in a later microtask)
}

test('INFLATES: Node, like a current browser, has DecompressionStream; the server\'s frame inflates to its text', async () => {
  assert.equal(INFLATES, true);
  const text = JSON.stringify({ t: 'lobby.rooms', rooms: [{ code: 'ABCD', custom: { enemies: { base: 'HARD' } } }] });
  const buf = deflateFrame(text);
  assert.ok(buf && buf.length < text.length + 16);
  assert.equal(await inflateFrame(buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.byteLength)), text);
  assert.equal(deflateFrame(null), null);
});

test('a binary frame is handled as its text, and a text frame after it waits for it', async (t) => {
  const c = connected();
  t.after(c.done);
  c.ws.binaryType === 'arraybuffer' || assert.fail('the client asks for ArrayBuffer frames');
  c.ws.onmessage({ data: c.binary({ t: 'lobby.rooms', rooms: [1, 2] }) });
  c.ws.onmessage({ data: JSON.stringify({ t: 'a.after', n: 1 }) });
  assert.deepEqual(c.seen, [], 'nothing handled before the inflate');
  await arrived(c.seen, 2);
  c.ws.onmessage({ data: JSON.stringify({ t: 'b.later', n: 2 }) });
  assert.deepEqual(c.seen, ['lobby.rooms:[1,2]', 'a.after:1', 'b.later:2'], 'in the order they came; with nothing waiting a text frame is handled at once');
  assert.ok(c.net.rx.n === 3 && c.net.rx.bytes > 0);
});

test('a binary frame that does not inflate is dropped; the frames behind it still come', async (t) => {
  const c = connected();
  t.after(c.done);
  const warn = t.mock.method(console, 'warn', () => {});
  c.ws.onmessage({ data: new Uint8Array([1, 2, 3, 4]).buffer });
  c.ws.onmessage({ data: JSON.stringify({ t: 'a.after', n: 1 }) });
  await arrived(c.seen, 1);
  assert.deepEqual(c.seen, ['a.after:1']);
  assert.equal(warn.mock.callCount(), 1);
});

test('a frame of a socket replaced while it inflated is not handled', async (t) => {
  const c = connected();
  t.after(c.done);
  c.ws.onmessage({ data: c.binary({ t: 'lobby.rooms', rooms: [] }) });
  c.net.reconnectNow();
  await settle();
  assert.deepEqual(c.seen, []);
});
