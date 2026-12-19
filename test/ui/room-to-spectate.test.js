// The room screen's 前往观战席 (maintainer decision 2026-11-15; server: room.spectate of one's own room, server/lobby.js
// header): a Doctor seated in a co-op room's lobby moves to a spectator seat from the own seat card's ⋯ menu. Offered
// only where the server takes it; disabled while every spectator seat is taken; the texts go through t().
// The host's 移至观战席 (maintainer decision 2026-12-02; server: room.moveToSpectator, test/lobby-host-spectate.test.js): the
// same ⋯ tag and menu on another human Doctor's card, to the host only, one item, sent at once (the menu is the second press).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const EN = JSON.parse(readFileSync(path.join(ROOT, 'public/i18n/en.json'), 'utf8'));
const KO = JSON.parse(readFileSync(path.join(ROOT, 'public/i18n/ko/ui.json'), 'utf8'));
const mod = () => import(pathToFileURL(path.join(ROOT, 'public/js/screens/room.js')).href);

const human = (seat, playerId) => ({ seat, playerId, name: playerId, isBot: false, ready: false, connected: true });
const room = (o = {}) => ({
  code: 'ABCD', hostId: 'h', mode: 'coop', difficulty: 'NORMAL', spectators: [], spectatorSeats: 2,
  seats: [human(0, 'h'), human(1, 'g'), null, null],
  ...o,
});

test('toSpectateOption: a seated Doctor of a co-op lobby with another Doctor; disabled when the spectator seats are full', async () => {
  const { roomFacts, toSpectateOption } = await mod();
  const opt = (r, me) => toSpectateOption(r, roomFacts(r, me));
  assert.deepEqual(opt(room(), 'g'), { enabled: true });
  assert.deepEqual(opt(room(), 'h'), { enabled: true }, 'the host too (the role passes on)');
  assert.deepEqual(opt(room({ spectators: [{ playerId: 'x' }, { playerId: 'y' }] }), 'g'), { enabled: false }, 'every spectator seat taken');
  assert.equal(opt(room({ seats: [human(0, 'h'), { seat: 1, playerId: 'b', isBot: true }, null, null] }), 'h'), null, 'the last Doctor: an AI keeps no room');
  assert.equal(opt(room({ mode: 'solo', seats: [human(0, 'h')] }), 'h'), null);
  assert.equal(opt(room({ inMatch: true }), 'g'), null);
  assert.equal(opt(room({ spectators: [{ playerId: 's' }] }), 's'), null, 'a spectator');
  assert.equal(opt(null, 'g'), null);
});

test('前往观战席 texts are translated', () => {
  for (const k of ['前往观战席', '观战席已满', '你是同盟的创建者，前往观战席后创建者身份将移交给其他博士。确定前往吗？', '前往']) {
    assert.ok(EN[k], `en: ${k}`);
    assert.ok(KO[k], `ko: ${k}`);
  }
});

const ROOM_SRC = () => readFileSync(path.join(ROOT, 'public/js/screens/room.js'), 'utf8');
const seatCardSrc = () => { const s = ROOM_SRC(); const a = s.indexOf('function SeatCard('); return s.slice(a, s.indexOf('\n}\n', a)); };

test('SeatCard ⋯: the host\'s on another human Doctor\'s card with 移至观战席 only; locked while every spectator seat is taken', () => {
  const src = seatCardSrc();
  assert.match(src, /const canMove = !isMe && !seat\.isBot && facts\.isHost;/, 'the host, another Doctor, never an AI seat (the server refuses it)');
  assert.match(src, /const specFull = facts\.spectators\.length >= facts\.spectatorSeats;/);
  assert.match(src, /\$\{canPick \|\| canMove \? html`<div class="rseat__menu-root" ref=\$\{menu\.ref\}>/, 'one ⋯ part for both cards');
  const list = src.slice(src.indexOf('<div class="rseat__menu-list">'), src.indexOf('</div>', src.indexOf('<div class="rseat__menu-list">')));
  const own = list.slice(0, list.indexOf('data-testid="seat-card-tospec"'));
  assert.match(own, /\$\{canPick \? html`<button[^>]*data-testid="seat-card-pick"/, 'the own card keeps 更换立绘 and 前往观战席');
  assert.match(own, /data-testid="seat-card-spectate"/);
  const item = list.slice(list.indexOf('data-testid="seat-card-tospec"'));
  assert.match(item, /disabled=\$\{specFull \|\| busy === `tospec\$\{index\}`\} title=\$\{specFull \? t\('观战席已满'\) : t\('将这位博士移至观战席'\)\}/);
  assert.match(item, /onClick=\$\{\(\) => \{ menu\.setOpen\(false\); onMoveToSpectator\(index, \/\*\* @type \{string\} \*\/ \(seat\.playerId\)\); \}\}><\$\{Icon\} name="eye" \/><span>\$\{t\('移至观战席'\)\}/);
  const room = ROOM_SRC();
  assert.match(room, /const moveToSpectator = \(seat, playerId\) => run\(`tospec\$\{seat\}`, \(\) => net\.request\('room\.moveToSpectator', \{ seat, playerId \}\)\);/,
    'sent at once (no confirm dialog: the ⋯ menu is the second press), with the player the host saw');
  assert.doesNotMatch(room, /confirmDialog\(\{ title: t\('移至观战席'\)/);
  assert.match(room, /onMoveToSpectator=\$\{moveToSpectator\}/);
});

test('SeatCard ⋯: the tag and every item carry the touch area; the items\' areas never reach each other', () => {
  const src = seatCardSrc();
  assert.match(src, /class="rseat__more tapx"/);
  const items = src.match(/class="rseat__pick(?: [^"]*)?"/g) || [];
  assert.equal(items.length, 3, '更换立绘, 前往观战席, 移至观战席');
  for (const c of items) assert.equal(c, 'class="rseat__pick tapx"');
  const css = readFileSync(path.join(ROOT, 'public/css/screens/room.css'), 'utf8');
  assert.match(css, /\.rseat__more \{ --tap-top: 0%; --tap-ty: 0%; \}/, 'the ⋯ grows downwards only: centred, the own card\'s reached into the next card\'s open menu item');
  assert.match(css, /\.rseat__menu-list \{ display: grid; gap: calc\(14 \* var\(--u\)\); --tap-h: 100%; \}/, 'not up or down into the other item (14 units apart)');
  assert.doesNotMatch(css, /\.sp-coarse[^{]*\.rseat__pick/, 'the item keeps the desktop height on a touch screen (24 px or more, spec tap.except): the two items are 14 units apart, a 44 px item would hide the card art');
});

test('移至观战席 texts are translated', () => {
  for (const k of ['移至观战席', '将这位博士移至观战席']) {
    assert.ok(EN[k], `en: ${k}`);
    assert.ok(KO[k], `ko: ${k}`);
  }
});
