// The waiting room's official room number box and start button (screens/room.js roomArt, css/screens/room.css
// `.has-room-art`; docs/rules/ui.md 「대기실 초대 코드 상자·시작 단추의 공식 모양」): the art is drawn only when every
// sprite is there, and each variable it sets is one the CSS reads.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const loadRoom = () => import(new URL('../../public/js/screens/room.js', import.meta.url).href);

const root = new URL('../../', import.meta.url);
const read = (f) => readFileSync(new URL(f, root), 'utf8');

test('roomArt: every sprite or nothing, and the CSS reads each variable it sets', async () => {
  const { roomArt } = await loadRoom();
  const all = roomArt((group, name) => `/assets/local/${group}/${name}.png`);
  const names = all.split(';').map((v) => v.split(':')[0]);
  assert.equal(names.length, 8);
  const css = read('public/css/screens/room.css');
  for (const n of names) assert.ok(css.includes(`var(${n})`), `room.css does not read ${n}`);
  for (const missing of ['bg_room_id', 'btn_match_guest_certain']) {
    assert.equal(roomArt((group, name) => (name === missing ? null : `/x/${name}.png`)), '', `${missing} missing: CSS look`);
  }
});

test('the official look is applied only under .has-room-art', () => {
  const css = read('public/css/screens/room.css');
  const block = css.slice(css.indexOf("the event's room number box and start button"), css.indexOf('/* ---- spectator seats'));
  const stray = [...block.matchAll(/^([^\s@/*][^{]*)\{/gm)].map((m) => m[1]).filter((s) => !/has-room-art/.test(s));
  assert.deepEqual(stray, []);
});
