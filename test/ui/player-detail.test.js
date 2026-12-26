// The 队员信息 dialog's client half (ui/playerDetail.js, ui/teamPanel.js; docs/rules/ui.md 「팀원 정보 창」): an avatar
// tap opens the dialog instead of watching, 前往查看 moved onto the avatar inside it, one row per player at the list's
// rows, the lit bonds only, NOINFO for an empty list, the name's #number (the lobby's), the cards as tall as the list avatar, the
// field's equipment bar, the official 前往观战 frame over the whole avatar. The server half (m.public players[].lineup) is
// test/match/player-detail.test.js.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { familySource } from '../helpers/sourceFamily.js';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const read = (p) => readFileSync(path.join(ROOT, p), 'utf8');

const { PlayerDetail, detailBonds, detailLineup, goFrameStyle, streakTopStyle, CARD_H } = await import('../../public/js/ui/playerDetail.js');
const { doctorNo } = await import('../../public/js/ui/components.js');
const { H_SCROLL } = await import('../../public/js/ui/bondStrip.js');

function* walk(v) {
  if (Array.isArray(v)) { for (const x of v) yield* walk(x); return; }
  if (!v || typeof v !== 'object') return;
  yield v;
  if (typeof v.type === 'function' && /^(Operators|Bonds|NoInfo)$/.test(v.type.name)) yield* walk(v.type(v.props));
  yield* walk(v.props?.children);
}
const hasClass = (v, c) => typeof v?.props?.class === 'string' && v.props.class.split(/\s+/).includes(c);

test('the dialog lists the lit bonds only (the official NOINFO of a teammate with none) and well-formed operators', () => {
  const bonds = [
    { bondId: 'a', active: true, layers: 3, count: 2 },
    { bondId: 'b', active: false, layers: 9, count: 1 },
    { bondId: 'c', active: true, off: true, count: 2 },
    { bondId: 'd', active: true, layers: 7, count: 3 },
  ];
  assert.deepEqual(detailBonds(bonds).map((b) => b.bondId), ['d', 'a'], 'lit, not mode-off, by layers');
  assert.deepEqual(detailBonds(null), []);
  assert.deepEqual(detailLineup([{ char: 'char_1' }, null, { tier: 3 }, { char: '' }]).map((u) => u.char), ['char_1']);
});

test('one row per player at the measured places; an eliminated player is covered, the own row marked', () => {
  const players = [
    { playerId: 'p_0', name: 'A', alive: true, shopLevel: 3, bonds: [], lineup: [] },
    { playerId: 'p_1', name: 'B', alive: false, shopLevel: 9, winStreak: 4, bonds: [{ bondId: 'x', active: true, layers: 2 }],
      lineup: [{ char: 'char_x', tier: 6, golden: true, equip: [0, 1] }, { char: 'char_y', tier: 5, equip: [1, 0, 0], slots: 4 }] },
  ];
  const geo = { left: -8, top: -10, width: 900, height: 200, k: 1,
    rows: [{ top: -10, height: 100, hole: 98, at: 10, ah: 80 }, { top: 90, height: 100, hole: 98, at: 10, ah: 80 }] };
  const v = PlayerDetail({ players, myId: 'p_0', geo });
  assert.ok(hasClass(v, 'pdetail'));
  const rows = [...walk(v)].filter((n) => hasClass(n, 'pdetail__row'));
  assert.equal(rows.length, 2);
  assert.ok(hasClass(rows[0], 'is-self') && !hasClass(rows[0], 'is-dead'));
  assert.ok(hasClass(rows[1], 'is-dead'));
  assert.match(rows[1].props.style, /top:100px;height:100px/, 'rows touch: each at its own measured top, the list row plus the gap');
  assert.match(rows[1].props.style, /--at:10px;--ah:80px/, 'the cards level with the list avatar and as tall (docs/rules/ui.md 「팀원 정보 창」)');
  const tag = [...walk(rows[1])].find((n) => hasClass(n, 'pdetail__tag'));
  assert.equal([tag?.props.children].flat().join(''), `#${doctorNo('p_1')}`,
    "the name card carries the lobby's own DOCTOR #number (docs/rules/ui.md 「팀원 정보 창」)");
  const bars = [...walk(rows[1])].filter((n) => hasClass(n, 'pdetail__eq'));
  assert.equal(bars.length, 1, "the field's equipment bar on the two-slot operator, none past two slots (as on the field)");
  const pills = [...walk(bars[0])].filter((n) => n.type === 'i');
  assert.deepEqual(pills.map((n) => n.props.class), ['is-l', 'is-r is-gold'], 'a pill per item, the golden item gold');
  assert.ok([...walk(rows[1])].some((n) => hasClass(n, 'pdetail__combo')), '完美连胜 n on the name card');
  assert.ok(![...walk(rows[0])].some((n) => hasClass(n, 'pdetail__combo')), 'none without a streak');
  const lvl = [...walk(rows[1])].find((n) => hasClass(n, 'pdetail__shop'));
  assert.ok(lvl, 'the shop level');
});

test("each row's bond discs wear the theme its player wears (official: the row's own theme board)", async () => {
  const players = [
    { playerId: 'p_0', name: 'A', alive: true, shopLevel: 3, bonds: [{ bondId: 'x', active: true, layers: 2, count: 3 }], lineup: [] },
    { playerId: 'p_1', name: 'B', alive: true, shopLevel: 3, bonds: [{ bondId: 'x', active: true, layers: 2, count: 3 }], lineup: [] },
  ];
  const geo = { left: 0, top: 0, width: 900, height: 200, k: 1,
    rows: [{ top: 0, height: 100, hole: 98, at: 10, ah: 80 }, { top: 100, height: 100, hole: 98, at: 10, ah: 80 }] };
  const iron = { on: '/assets/on.webp', off: '/assets/off.webp', total: 'rgb(1 2 3 / 1)', lit: '#123456' };
  // the ring pieces (ui/hudArt.js boardPiece) from the local extract; the bond has no record here: a 1-segment ring
  const { data } = await import('../../public/js/data.js');
  const get = data.get;
  data.get = (n) => (n === 'local' ? { groups: { 'season/act3autochess/bondboardicon': { '1_1': { path: '/assets/r/1_1.webp' } } } } : get.call(data, n));
  /** @type {any[]} any: preact vnodes */ let lists; /** @type {any[]} any: preact vnodes */ let slots;
  try {
    const v = PlayerDetail({ players, myId: 'p_0', geo, bondBacks: (id) => (id === 'p_1' ? iron : null) });
    const rows = [...walk(v)].filter((n) => hasClass(n, 'pdetail__row'));
    lists = rows.map((row) => [...walk(row)].find((n) => hasClass(n, 'pdetail__bonds')));
    slots = rows.map((row) => [...walk(row)].find((n) => hasClass(n, 'bslot')));
  } finally { data.get = get; }
  assert.ok(!hasClass(lists[0], 'pdetail__bonds--pf') && !/--bbt/.test(slots[0].props.style), 'my row: the default look');
  assert.ok(hasClass(lists[1], 'pdetail__bonds--pf'), "the teammate's row wears the theme class css/prefab-theme.css hangs its rules on");
  assert.match(slots[1].props.style, /--bb:url\("\/assets\/on\.webp"\).*--bba-c:#123456/, 'their theme board (a lit bond: the on back)');
});

test('wiring: an avatar tap toggles the dialog (no watch), 前往查看 is the dialog tag, the stylesheet is linked', () => {
  const panel = read('public/js/ui/teamPanel.js');
  const at = panel.indexOf('<button type="button" class="team__btn"');
  const btn = panel.slice(at, panel.indexOf('</button>', at));
  assert.match(btn, /onClick=\$\{\(\) => setDetail\(\(d\) => !d\)\}/, 'the avatar opens / closes the dialog');
  assert.doesNotMatch(btn, /onWatch/, 'the avatar no longer watches');
  assert.match(panel, /class="team__ob pdetail__go"[^\n]*\n[^\n]*onClick=\$\{\(\) => go\(p\)\}/, '前往查看 on the avatar while the dialog is open');
  assert.match(panel, /<\$\{PlayerDetail\} players=\$\{players\}/);
  assert.match(read('public/index.html'), /<link rel="stylesheet" href="\/css\/player-detail\.css" \/>/);
  assert.match(read('public/css/player-detail.css'), /\.gm__side\.has-pdetail \{ z-index: 19; \}/, 'above the HUD panels while open');
});

test("the #number is the lobby's DOCTOR #number: the same function, no numbering of the dialog's own", () => {
  // maintainer report 2026-11-19 「로비에서 나오는 숫자를 그대로」: the lobby hub and the room's seat cards show
  // DOCTOR #doctorNo(playerId); the dialog shows that number, never one it makes itself (docs/rules/ui.md 「팀원 정보 창」)
  const src = read('public/js/ui/playerDetail.js');
  assert.match(src, /#\$\{doctorNo\(p\.playerId\)\}/, 'the name card calls doctorNo on the player id');
  assert.match(read('public/js/screens/room.js'), /DOCTOR #\$\{doctorNo\(seat\.playerId\)\}/, "the room's seat card shows the same");
  assert.match(read('public/js/screens/lobby.js'), /DOCTOR #\$\{doctorNo\(me\.playerId\)\}/, 'the lobby hub shows the same');
});

test('the win-streak mark stays above the 前往查看 frame (the official win_streak_holder after normal_ob_part)', () => {
  // maintainer report 2026-11-19 「보러가기의 파란 효과가 연승 삼각형을 덮고 있어」; docs/rules/ui.md 「팀원 정보 창」
  assert.equal(streakTopStyle({ x: 1, y: 2, w: 94, h: 94 }), 'left:1px;top:2px;width:94px;height:94px');
  const panel = read('public/js/ui/teamPanel.js');
  const go = panel.indexOf('class="team__ob pdetail__go"'), top = panel.indexOf('class="pdetail__streak"');
  assert.ok(go > 0 && top > go, 'the mark is drawn after the frame, in the row');
  assert.match(panel.slice(top, panel.indexOf('\n', top)), /<\$\{AvatarBadges\} player=\$\{p\}/, "the button's own badges");
  const css = read('public/css/player-detail.css');
  const z = (sel) => Number(css.match(new RegExp(`${sel.replace(/[.]/g, '\\.')}[^{]*\\{[^}]*z-index: (\\d+)`))?.[1]);
  assert.ok(z('.pdetail__streak') > z('.team .team__ob.pdetail__go'), 'above the frame');
  assert.match(css, /\.team__row\.has-go > \.team__btn \.abadge \{ visibility: hidden; \}/, 'the copy under the frame hidden');
});

test('前往查看: the official frame over the whole avatar (93 × 84.6 over the 72 avatar, 4 above its centre)', () => {
  const st = goFrameStyle({ x: 0, y: 0, w: 72, h: 72 });
  assert.match(st, /left:-10\.5px;top:-10\.3px;width:93px;height:84\.6px;--a:1px;/);
  const css = read('public/css/player-detail.css');
  assert.match(css, /\.pdetail__gobar \{[^}]*width: calc\(72 \* var\(--a\)\)/, 'the caption band spans the avatar width');
  const panel = read('public/js/ui/teamPanel.js');
  assert.match(panel, /class="team__ob pdetail__go" style=\$\{goFrameStyle\(av\)\}/, 'the button is the frame over the avatar');
});

test('white sprites the client tints are masks, never backgrounds (drawn as is they show white plates)', () => {
  // detail_list_back (#2f2f2f 60 %), char_avatar_frame, btn_ob_other: white in the bundle, coloured by the Image — maintainer
  // report 2026-11-19 「배경이 흰색으로 깨진듯이」; docs/rules/ui.md 「팀원 정보 창」
  const css = read('public/css/player-detail.css');
  for (const v of ['--pd-list', '--pd-frame', '--pd-ob']) {
    const uses = [...css.matchAll(new RegExp(`([a-z-]+):\\s*var\\(${v}\\b`, 'g'))].map((m) => m[1]);
    assert.ok(uses.length, `${v} is used`);
    assert.deepEqual([...new Set(uses)].filter((p) => !/mask(-box-image-source)?$/.test(p)), [], `${v} only as a mask (the white sprite is tinted by its colour)`);
  }
  // detail_list_back is Sliced (border L 7 · B 10 · R 9 · T 11): a 9-slice mask, never one mask stretched 100 % × 100 % —
  // that stretched its corners into long flat curves (maintainer report 2026-11-19; docs/rules/ui.md 「팀원 정보 창」)
  assert.doesNotMatch(css, /mask:\s*var\(--pd-list/, 'detail_list_back is not stretched whole as one mask');
  assert.match(css, /-webkit-mask-box-image-slice: 11 9 10 7 fill;/, 'detail_list_back keeps its 9-slice corners');
  assert.match(css, /\.pdetail__card \{[^}]*height: var\(--ah\)/);
  assert.match(css, /\.pdetail__part \{[^}]*height: var\(--ah\)/);
  assert.equal(CARD_H, 78);
});

test("the bond and operator lists scroll as the HUD strip does: a vertical wheel and a mouse drag (docs/rules/ui.md 「팀원 정보 창」)", () => {
  const players = [{ playerId: 'p_0', name: 'A', alive: true, shopLevel: 3,
    bonds: [{ bondId: 'a', active: true, layers: 2, count: 2 }], lineup: [{ char: 'char_x', tier: 3 }] }];
  const geo = { left: 0, top: 0, width: 900, height: 100, k: 1, rows: [{ top: 0, height: 100, hole: 98, at: 10, ah: 80 }] };
  const lists = [...walk(PlayerDetail({ players, myId: 'p_0', geo }))].filter((n) => hasClass(n, 'pdetail__list'));
  assert.equal(lists.length, 2, 'the bond list and the operator list');
  for (const l of lists) {
    for (const k of Object.keys(H_SCROLL)) {
      assert.ok(l.props[k] === H_SCROLL[k], `${l.props.class}: ${k} is the HUD strip's (ui/bondStrip.js H_SCROLL) — without it a long list cannot be scrolled with a mouse`);
    }
  }
  let prevented = 0;
  const el = { scrollWidth: 300, clientWidth: 100, scrollLeft: 0 };
  H_SCROLL.onWheel({ currentTarget: el, deltaX: 0, deltaY: 40, preventDefault: () => { prevented++; } });
  assert.equal(el.scrollLeft, 40, 'a vertical wheel scrolls the list sideways');
  assert.equal(prevented, 1);
  const fits = { scrollWidth: 100, clientWidth: 100, scrollLeft: 0 };
  H_SCROLL.onWheel({ currentTarget: fits, deltaX: 0, deltaY: 40, preventDefault: () => { prevented++; } });
  assert.equal(fits.scrollLeft, 0, 'a list that fits leaves the wheel alone');
  assert.equal(prevented, 1);
});

test("the strategy 🔍 opens a small window of that player's strategy over the dialog, its text naming the effect once", async () => {
  // maintainer decision 2026-12-21 (mockup C): the right HUD's 查看 panel beside the 🔍; the dialog stays under it, a press
  // outside or Esc closes the window alone (docs/rules/ui.md 「팀원 정보 창」). The browser data store reads the strategies
  // from disk (the default season's file: band_fang).
  const saved = globalThis.fetch;
  globalThis.fetch = async (url) => {
    const name = String(url).split('?')[0].split('/').pop();
    try { const body = read(`data/${name}`); return { ok: true, status: 200, json: async () => JSON.parse(body) }; } catch { return { ok: false, status: 404, json: async () => ({}) }; }
  };
  try {
    const { data } = await import('../../public/js/data.js');
    const { nextBandLook, bandLookKey, bandLookView } = await import('../../public/js/ui/playerDetail.js');
    await data.loadAll('bands');
    const players = [{ playerId: 'p_0', name: 'A', bandId: 'band_fang' }, { playerId: 'p_1', name: 'B', bandId: 'band_fang' }, { playerId: 'p_2', name: 'C' }];
    const geo = { left: 0, top: 0, width: 900, height: 300, k: 1,
      rows: [0, 1, 2].map((i) => ({ top: i * 100, height: 100, hole: 98, at: 10, ah: 80 })) };
    const acts = [];
    const onLook = (kind, pid) => acts.push(pid ? `${kind}:${pid}` : kind);
    const cells = (v) => [...walk(v)].filter((n) => hasClass(n, 'pdetail__band'));
    const on = cells(PlayerDetail({ players, myId: 'p_0', geo, onLook }));
    assert.deepEqual(on.map((n) => n.type), ['button', 'button', 'div'], 'a strategy portrait is the 🔍 button; a player without one keeps the plain cell');
    on[1].props.onClick();
    on[1].props.onPointerEnter({ pointerType: 'mouse' });
    on[1].props.onPointerLeave({ pointerType: 'mouse' });
    on[1].props.onPointerEnter({ pointerType: 'touch' });
    assert.deepEqual(acts, ['press:p_1', 'enter:p_1', 'leave:p_1'], "the 🔍 reports its row's player: a press, a mouse over and off (a touch only presses)");
    assert.ok(cells(PlayerDetail({ players, myId: 'p_0', geo })).every((n) => n.type === 'div'), 'no onLook: the portrait only shows');

    // the window's state: a press opens and closes it, a mouse opens it until it leaves, a pressed one outlasts the mouse
    let l = nextBandLook(null, 'press', 'p_1');
    assert.deepEqual(l, { pid: 'p_1', by: 'press' });
    assert.deepEqual(nextBandLook(l, 'press', 'p_0'), { pid: 'p_0', by: 'press' }, "another row's 🔍 moves the window there");
    assert.equal(nextBandLook(l, 'press', 'p_1'), null, 'its own 🔍 again closes it');
    assert.equal(nextBandLook(l, 'leave'), l, 'a pressed window stays as the mouse leaves');
    assert.equal(nextBandLook(l, 'enter', 'p_0'), l, 'and a mouse over another 🔍 does not take it');
    assert.equal(nextBandLook(l, 'close'), null);
    l = nextBandLook(null, 'enter', 'p_1');
    assert.deepEqual(l, { pid: 'p_1', by: 'hover' });
    assert.equal(nextBandLook(l, 'leave'), null, 'a hovered window closes as the mouse leaves');
    assert.deepEqual(nextBandLook(l, 'press', 'p_1'), { pid: 'p_1', by: 'press' }, "a mouse's press on the hovered 🔍 keeps the window (it was there first)");

    // the open window: the row's 🔍 marked, the window in the dialog, its veil only when pressed
    const dlg = PlayerDetail({ players, myId: 'p_0', geo, look: { pid: 'p_1', by: 'press' }, onLook });
    assert.ok(hasClass(dlg, 'pdetail') && hasClass(dlg, 'is-looking'), 'the dialog stays, under the window');
    assert.deepEqual(cells(dlg).map((n) => hasClass(n, 'is-on')), [false, true, false]);
    const win = [...walk(dlg)].find((n) => n.type?.name === 'BandLook');
    assert.ok(win && win.props.player.playerId === 'p_1' && win.props.by === 'press', 'the window of the pressed row');
    assert.ok(![...walk(PlayerDetail({ players, myId: 'p_0', geo, look: { pid: 'p_2', by: 'press' }, onLook }))].some((n) => n.type?.name === 'BandLook'),
      'none for a player without a strategy');

    acts.length = 0;
    const [veil, box] = bandLookView({ player: players[1], by: 'press', onLook });
    let stopped = 0;
    veil.props.onPointerDown({ preventDefault() {}, stopPropagation() { stopped++; } });
    assert.deepEqual(acts, ['close'], 'a press outside closes the window');
    assert.equal(stopped, 1, "and goes no further: the dialog's own veil does not close the dialog");
    assert.equal(bandLookView({ player: players[1], by: 'hover', onLook })[0], null, 'a hovered window puts no veil up');
    acts.length = 0;
    let esc = 0;
    assert.equal(bandLookKey({ key: 'Escape', preventDefault() {}, stopImmediatePropagation() { esc++; } }, onLook), true);
    assert.equal(bandLookKey({ key: 'a', preventDefault() {}, stopImmediatePropagation() { esc++; } }, onLook), false);
    assert.deepEqual(acts, ['close'], 'Esc closes the window alone');
    assert.equal(esc, 1, 'before the other Esc listeners');

    // the panel is the HUD 查看 detail's (one part), titled with the strategy's name: its text names the effect once
    const band = data.lookup('bands', 'band_fang');
    const tip = [...walk(box)].find((n) => n.type?.name === 'BandTip');
    assert.ok(tip && tip.props.class === 'pdetail__look' && tip.props.name === band.name, 'the shared BandTip panel, the strategy name as its title');
    const panel = tip.type(tip.props);
    assert.ok(hasClass(panel, 'bskill__detail'), "the HUD 查看 detail's own panel class");
    const desc = [...walk(panel)].find((n) => n.props?.class === 'bskill__desc');
    const shown = String(desc.props.text);
    assert.ok(band.effectName, 'the case: a strategy with an effect name');
    assert.equal(shown.split(band.effectName).length - 1, 1, `the effect named once: ${shown}`);
    assert.ok(shown.startsWith(`【${band.effectName}】`) || shown.startsWith(`[${band.effectName}]`), 'and as its head');

    const panelSrc = read('public/js/ui/teamPanel.js');
    assert.doesNotMatch(panelSrc, /onBand/, 'the 🔍 no longer closes the dialog for the 本局信息 drawer');
    assert.doesNotMatch(familySource('public/js/screens/game.js'), /bandPid|onBand/, 'game.js no longer opens the drawer for it');
    assert.match(read('public/js/ui/bandSkill.js'), /<\$\{BandTip\} role="tooltip"/, 'the HUD 查看 detail is the same panel');
  } finally {
    globalThis.fetch = saved;
  }
});
