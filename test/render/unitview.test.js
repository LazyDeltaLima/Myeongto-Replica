// test/render/unitview.test.js — render/units.js UnitView and render/textures.js caches against a headless fake PIXI
// (test/render/fakepixi.js): tier chips (tokens have no tier), fallback-portrait allocation (no throw-away
// placeholder canvases, nothing built when the Spine model is already there), and the per-mount texture helpers
// (mountain silhouette, tier-chip redraw) that must not allocate a new canvas each time.

import { test, describe, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { installFakePixi, fakeViewCtx } from './fakepixi.js';
import { presetCamera } from '../../public/js/render/projection.js';
import { setPlaces } from '../../public/js/render/fxpoints.js';
import { familySource } from '../helpers/sourceFamily.js';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const ASSETS = JSON.parse(readFileSync(path.join(ROOT, 'data/assets.json'), 'utf8'));

let fake, UnitView, T;
before(async () => {
  fake = installFakePixi();
  ({ UnitView } = await import('../../public/js/render/units.js'));
  T = await import('../../public/js/render/textures.js');
});
after(() => fake.restore());

const tick = () => new Promise((r) => setImmediate(r));
const cam = () => presetCamera('prep', { width: 1280, height: 720 });
const diamonds = () => fake.canvases.filter((c) => c.width === 160 && c.height === 160);

/** Asset store stub: avatar image + (optionally) a Spine model, both resolved asynchronously. */
function store({ image = true, spine = false, imageDelay = 0 } = {}) {
  const img = { width: 180, height: 180 };
  const entry = { skel: '/s/x.skel', atlas: '/s/x.atlas', textures: ['/s/x.png'], anims: { idle: 'Idle' }, animations: { Idle: 1 } };
  return {
    picture: (id) => (id ? `/pic/${id}.png` : null),
    image: (u) => new Promise((r) => (imageDelay ? setTimeout(() => r(image ? img : null), imageDelay) : r(image ? img : null))),
    spineEntry: () => (spine ? entry : null),
    spine: { acquire: async () => ({ animations: [{ name: 'Idle' }] }), release() {} },
  };
}

function view(info, opts = {}, assets = store()) {
  const ctx = fakeViewCtx(fake.P, { assets, cam: cam });
  return new UnitView(ctx, { id: 1, side: 'ally', kind: 'chess', defId: 'char_x', tier: 3, x: 5, y: 12, maxHp: 1000, ...info }, opts);
}

describe('tier chips', () => {
  test('summon tokens in the hand show no tier chip (tokens have no tier)', async () => {
    const v = view({ kind: 'token', defId: 'token_10028_vigil_wolf', avatar: 'token_10028_vigil_wolf' }, { prep: true });
    for (let i = 0; i < 3; i++) v.update(1 / 60, cam(), i / 60);
    assert.ok(!v.chip || !v.chip.visible, 'no chip on a token');
  });

  // local patch (LOCAL-PATCH.md 「전투 화면 UI」): the official shows the level chip in the prep only — none in battle
  test('operators show their chip in prep, not in battle; enemies never have one', () => {
    const p = view({ kind: 'chess', tier: 4 }, { prep: true });
    p.update(1 / 60, cam(), 0);
    assert.ok(p.chip && p.chip.visible);
    const b = view({ kind: 'chess', tier: 2 });
    b.update(1 / 60, cam(), 0);
    assert.ok(!b.chip || !b.chip.visible, 'no chip in battle');
    const e = view({ side: 'enemy', kind: 'enemy', defId: 'enemy_1007_slime' });
    e.update(1 / 60, cam(), 0);
    assert.equal(e.chip, null);
  });

  // the client gives every prep dummy on a tile or in the hand, items too, the same shop_hud chip with its itemLevel
  // (docs/rules/ui.md 「전투 화면 UI」 기물 레벨)
  test('hand items wear the operators\' prep chip at the same place (official sprite, else the drawn one)', async () => {
    const { ItemView } = await import('../../public/js/render/units.js');
    const official = { ...store(), ui: (n) => `/web/${n}.png` };
    const op = view({ kind: 'chess', tier: 3 }, { prep: true }, official);
    op._applyPlace(); op.modelPlace = { off: null }; op.hudAnchor = 0; // an operator at its prefab place: hud_unit on its point
    op.update(1 / 60, cam(), 0);
    const it = new ItemView(fakeViewCtx(fake.P, { assets: official, cam }), { id: 'p:9', uid: 9, kind: 'item', defId: 'chess_item_x', tier: 3, x: 5, y: 12 });
    it.update(1 / 60, cam(), 0);
    assert.ok(it.chip.visible, 'the item shows its chip');
    assert.ok(it.chip.texture === op.chip.texture, 'the same official sprite as an operator of its tier');
    const rel = (v) => [v.chip.position.x - v.screen.x, v.chip.position.y - v.screen.y];
    const [ix, iy] = rel(it), [ox, oy] = rel(op);
    assert.ok(Math.abs(ix - ox) < 1e-6 && Math.abs(iy - oy) < 1e-6 && iy < 0, 'at the same place over its point');
    assert.ok(Math.abs(it.chip.scale.x - op.chip.scale.x) < 1e-9);
    const bare = new ItemView(fakeViewCtx(fake.P, { assets: store(), cam }), { id: 'p:8', uid: 8, kind: 'item', defId: 'chess_item_y', tier: 5, x: 5, y: 12 });
    bare.update(1 / 60, cam(), 0);
    assert.ok(bare.chip.visible && bare.chip.texture === T.tierChip(5, false), 'no official art: the drawn chip of its tier');
    it.destroy(); bare.destroy();
  });
});

// docs/rules/ui.md 「HUD 숫자 글꼴」: the official shop_hud token_cnt — "X{0}" in NotoSansHans-Medium 22, white, on token_cnt_bg
describe('hand token stack count', () => {
  const token = (assets) => view({ kind: 'token', defId: 'token_10028_vigil_wolf', avatar: 'token_10028_vigil_wolf' }, { prep: true }, assets);
  test('on the official plate where an operator\'s equip bar sits: "X{n}" in Noto Sans SC 500, white, no outline', async () => {
    const { PREP_TOKEN, PREP_CHIP } = await import('../../public/js/render/hud-bars.js');
    assert.ok(Math.abs(PREP_TOKEN.y - (PREP_CHIP.y + (29 - 28.2) * 1.25)) < 1e-9,
      'the count plate stands in the tier chip\'s row (shop_hud token_bg 29 vs chess_level_icon 28.2), following PREP_CHIP.y — not at the prefab\'s own height, which the chip left (docs/rules/ui.md 「HUD 숫자 글꼴」 2026-11-16 ③)');
    const urls = [];
    const v = token({ ...store(), localUrl: (g, n) => { urls.push(`${g}/${n}`); return g === 'ui/battlecommon' && n === 'token_cnt_bg' ? '/l/token_cnt_bg.png' : null; } });
    v.setCount(3);
    v.update(1 / 60, cam(), 0);
    const style = v.countText.style;
    for (let i = 1; i < 4; i++) v.update(1 / 60, cam(), i / 60);
    assert.ok(urls.includes('ui/battlecommon/token_cnt_bg'));
    assert.equal(v.countText.text, 'X3', 'a Latin X, as the client formats it');
    assert.match(v.countText.style.fontFamily, /^"Noto Sans SC"/);
    assert.equal(v.countText.style.fontWeight, '500');
    assert.equal(v.countText.style.fill, '#ffffff');
    assert.ok(!v.countText.style.strokeThickness, 'no outline on the plate');
    assert.ok(v.countText.style === style, 'the style is set once, not every frame (no re-raster)');
    const p = v.countPlate;
    assert.ok(p.visible && p.texture.baseTexture.resource === '/l/token_cnt_bg.png');
    const u = p.width / PREP_TOKEN.w;
    assert.ok(u > 0 && Math.abs(p.height - PREP_TOKEN.h * u) < 1e-9);
    assert.ok(Math.abs(p.position.x - v.screen.x - PREP_TOKEN.x * u) < 1e-6);
    assert.ok(Math.abs(p.position.y - (v.screen.y - v.hudAnchor * u - PREP_TOKEN.y * u)) < 1e-6, 'the chip\'s row over hud_unit');
    assert.ok(v.countText.position.x === p.position.x && v.countText.position.y === p.position.y, 'centred on the plate');
    assert.ok(Math.abs(v.countText.scale.x - PREP_TOKEN.font * u / 22) < 1e-9, 'the prefab\'s 22 × 0.75 × 1.25');
    v.setCount(1);
    assert.ok(!v.countText.visible && !v.countPlate.visible, 'a single token shows no count');
    v.destroy();
  });

  test('without the plate\'s art: the same text, outlined, no plate', () => {
    const v = token(store());
    v.setCount(2);
    for (let i = 0; i < 3; i++) v.update(1 / 60, cam(), i / 60);
    assert.equal(v.countText.text, 'X2');
    assert.match(v.countText.style.fontFamily, /^"Noto Sans SC"/);
    assert.ok(v.countText.style.strokeThickness > 0, 'outlined');
    assert.ok(!v.countPlate.visible);
    v.destroy();
  });
});

describe('fallback portraits (avatar diamonds)', () => {
  test('an avatar that loads builds one diamond — no image-less placeholder first', async () => {
    const before = diamonds().length;
    const v = view({ defId: 'char_a', avatar: 'char_a' });
    v.update(1 / 60, cam(), 0);
    await tick(); await tick();
    v.update(1 / 60, cam(), 1 / 60);
    assert.equal(diamonds().length - before, 1, 'one 160×160 canvas');
    assert.notEqual(v.fallback.texture, fake.P.Texture.EMPTY, 'the diamond shows');
  });

  test('a unit whose Spine model is ready before its first frame builds no diamond at all', async () => {
    const before = diamonds().length;
    const v = view({ defId: 'char_b', avatar: 'char_b' }, {}, store({ spine: true }));
    await tick(); await tick();
    assert.ok(v.spineReady, 'spine ready');
    for (let i = 0; i < 30; i++) v.update(1 / 60, cam(), i / 60);
    assert.equal(diamonds().length - before, 0);
  });

  test('a missing avatar falls back to the procedural placeholder (once)', async () => {
    const before = diamonds().length;
    const v = view({ defId: 'char_c', avatar: 'char_c' }, {}, store({ image: false }));
    await tick(); await tick();
    for (let i = 0; i < 3; i++) v.update(1 / 60, cam(), i / 60);
    assert.equal(diamonds().length - before, 1);
    assert.notEqual(v.fallback.texture, fake.P.Texture.EMPTY);
  });

  test('圣聆初雪 S2: the frozen gate (保护目标（冻结状态）, no art in the data) is an ice diamond, not the plain placeholder', async () => {
    const before = diamonds().length;
    const v = view({ kind: 'token', defId: 'token_10058_sbell2_icetgt' }, {}, store());   // (an owner avatar would load)
    await tick(); await tick();
    for (let i = 0; i < 3; i++) v.update(1 / 60, cam(), i / 60);
    assert.equal(v._frameColor(), 0x9fe6ff, 'ice frame');
    assert.equal(diamonds().length - before, 1);
    assert.notEqual(v.fallback.texture, T.diamondTexture('token_10058_sbell2_icetgt', null, 0x9fe6ff), 'its own (ice) glyph, not the procedural one');
    assert.equal(v.fallback.texture, T.diamondTexture('token_10058_sbell2_icetgt', null, 0x9fe6ff, { ice: true }));
  });

  test('a slow avatar shows the placeholder meanwhile, then the picture', async () => {
    const before = diamonds().length;
    let release;
    const gate = new Promise((r) => { release = r; });
    const assets = { ...store(), image: () => gate };
    const v = view({ defId: 'char_d', avatar: 'char_d' }, {}, assets);
    v.update(1 / 60, cam(), 0);
    assert.equal(diamonds().length - before, 0, 'nothing built while the avatar may still arrive quickly');
    const t0 = Date.now();
    while (v.fallback.texture === fake.P.Texture.EMPTY && Date.now() - t0 < 5000) { await new Promise((r) => setTimeout(r, 40)); v.update(1 / 60, cam(), 0); }
    assert.ok(Date.now() - t0 >= 300, 'placeholder only after the wait');
    assert.notEqual(v.fallback.texture, fake.P.Texture.EMPTY, 'placeholder while waiting');
    release({ width: 180, height: 180 });
    await tick(); await tick();
    v.update(1 / 60, cam(), 0);
    assert.equal(diamonds().length - before, 2, 'placeholder + picture');
  });

  test('two views of the same unit share the cached diamond', async () => {
    const a = view({ defId: 'char_e', avatar: 'char_e' });
    a.update(1 / 60, cam(), 0);
    await tick(); await tick();
    a.update(1 / 60, cam(), 0);
    const before = diamonds().length;
    const b = view({ defId: 'char_e', avatar: 'char_e' });
    b.update(1 / 60, cam(), 0);
    await tick(); await tick();
    b.update(1 / 60, cam(), 0);
    assert.equal(diamonds().length, before);
    assert.equal(a.fallback.texture, b.fallback.texture);
  });
});

describe('diamond cache', () => {
  test('bounded LRU; eviction never destroys a texture a view may still show', () => {
    const first = T.diamondTexture('lru_0', null, 0xffffff);
    for (let i = 1; i < 400; i++) {
      T.diamondTexture(`lru_${i}`, null, 0xffffff);
      if (i % 50 === 0) assert.equal(T.diamondTexture('lru_0', null, 0xffffff), first, 'recently used stays cached');
    }
    assert.ok(!first.destroyed && !first.baseTexture.destroyed);
    const n0 = diamonds().length;
    T.diamondTexture('lru_1', null, 0xffffff);
    assert.equal(diamonds().length, n0 + 1, 'the least recently used ones were evicted');
  });
});

describe('per-mount textures', () => {
  test('silhouetteTexture is cached per image (the field view builds it on every mount)', () => {
    const img = { width: 1024, height: 236 };
    const n0 = fake.canvases.length;
    const t1 = T.silhouetteTexture(img);
    const t2 = T.silhouetteTexture(img);
    assert.equal(t1, t2);
    assert.equal(fake.canvases.length - n0, 1);
    assert.notEqual(T.silhouetteTexture({ width: 512, height: 100 }), t1);
  });

  test('refreshTierChips redraws the chip atlas in place (no new canvas, chips handed out stay valid)', () => {
    const chip = T.tierChip(3, false);
    const n0 = fake.canvases.length;
    const b0 = fake.baseTextures.length;
    for (let i = 0; i < 5; i++) T.refreshTierChips();
    const again = T.tierChip(3, false);
    assert.equal(fake.canvases.length, n0, 'no new canvas');
    assert.equal(fake.baseTextures.length, b0, 'no new base texture');
    assert.equal(again.baseTexture, chip.baseTexture);
    assert.ok(!chip.destroyed && !chip.baseTexture.destroyed);
  });
});

describe('field view teardown (app.js releaseGl)', () => {
  test('drops the dead renderer’s GL copies of shared textures, buffers, geometries and cached programs', async () => {
    const { releaseGl } = await import('../../public/js/render/app.js');
    const UID = 7;
    const listeners = [];
    const mkBt = () => ({ _glTextures: { [UID]: { texture: {} }, 3: { texture: {} } } });
    const shared = [mkBt(), mkBt()];
    const deleted = [];
    const ts = {
      managedTextures: shared.slice(),
      destroyTexture(bt, skipRemove) {
        deleted.push(bt);
        delete bt._glTextures[UID];
        listeners.push('off');
        if (!skipRemove) this.managedTextures.splice(this.managedTextures.indexOf(bt), 1);
      },
    };
    const disposed = [];
    const sys = (name) => ({ disposeAll(lost) { disposed.push([name, lost]); } });
    const prog = { glPrograms: { [UID]: { program: 'p7' }, 3: { program: 'p3' } } };
    const gl = { deleted: [], deleteProgram(p) { this.deleted.push(p); } };
    const prevPixi = globalThis.PIXI;
    globalThis.PIXI = { ...prevPixi, utils: { ...(prevPixi?.utils || {}), ProgramCache: { src: prog } } };
    try {
      releaseGl({ CONTEXT_UID: UID, gl, texture: ts, geometry: sys('geometry'), buffer: sys('buffer'), framebuffer: sys('framebuffer') });
    } finally { globalThis.PIXI = prevPixi; }
    assert.deepEqual(deleted, shared);
    assert.equal(ts.managedTextures.length, 0);
    for (const bt of shared) assert.deepEqual(Object.keys(bt._glTextures), ['3'], 'other contexts untouched');
    assert.deepEqual(disposed.map((d) => d[0]).sort(), ['buffer', 'framebuffer', 'geometry']);
    assert.ok(disposed.every((d) => d[1] === false));
    assert.deepEqual(Object.keys(prog.glPrograms), ['3']);
    assert.deepEqual(gl.deleted, ['p7']);
    assert.doesNotThrow(() => releaseGl(null));
    assert.doesNotThrow(() => releaseGl({}));
  });
});

// user playtest #4 item 1: picking is by tile (render/pick.js); bounds() is the body's screen rect for tooltips / overlays
describe('bounds (view.pieceScreenRect)', () => {
  test('a unit: 0.7 tile wide, from its head (UNIT.headroom) to just below its feet; an enemy by its model height', async () => {
    const v = view({ defId: 'char_p1', avatar: 'char_p1' }, { prep: true });
    v.update(1 / 60, cam(), 0);
    const { x, y, s } = v.screen;
    const r = v.bounds();
    assert.ok(Math.abs(r.x - (x - 0.35 * s)) < 1e-6 && Math.abs(r.width - 0.7 * s) < 1e-6);
    assert.ok(Math.abs(r.y - (y - 1.02 * s)) < 1e-6 && Math.abs(r.y + r.height - (y + 0.1 * s)) < 1e-6);
    assert.equal(typeof v.pickShape, 'undefined', 'no hit shapes any more');
    const foe = view({ side: 'enemy', kind: 'enemy', defId: 'enemy_big' }, {}, store({ spine: true }));
    await tick(); await tick();
    foe.actor.entry.bounds = { height: 640 }; // setup-pose bounds: 1.73 tiles (UNIT.modelScale 0.0027) × 0.92
    foe.update(1 / 60, cam(), 0);
    const fr = foe.bounds();
    assert.ok(Math.abs(fr.y - (foe.screen.y - foe._headTiles * foe.screen.s)) < 1e-6 && foe._headTiles > 1.5, 'its own height');
  });

  test('no screen rect before the first draw: `placed` turns on with the first update (upstream 1df530f2)', async () => {
    // a view built this frame still has its unprojected (0, 0) screen record: pieceScreenRect returns null until then
    // instead of a rect in the canvas corner (a 补位 tag or a browser test would aim there for a frame)
    const { ItemView } = await import('../../public/js/render/units.js');
    const v = view({ defId: 'char_p1', avatar: 'char_p1' }, { prep: true });
    const it = new ItemView(fakeViewCtx(fake.P, { assets: store(), cam }), { id: 'p:9', uid: 9, defId: 'item_x', x: 3, y: 7 });
    assert.equal(v.placed, false);
    assert.equal(it.placed, false);
    v.update(1 / 60, cam(), 0);
    it.update(1 / 60, cam(), 0);
    assert.equal(v.placed, true);
    assert.equal(it.placed, true);
    const app = familySource('public/js/render/app.js');
    assert.match(app, /pieceScreenRect\(uid\) \{[\s\S]*?if \(!v \|\| v\.destroyed \|\| !v\.placed\) return null;/);
  });

  test('item plates: floating above the slot; dragged, the plate stays and its copy has the pointer at its lower right', async () => {
    const { ItemView } = await import('../../public/js/render/units.js');
    const ctx = fakeViewCtx(fake.P, { assets: store(), cam });
    const it = new ItemView(ctx, { id: 'p:9', uid: 9, defId: 'item_x', x: 3, y: 7 });
    it.setWorld(3, 7, 0.16);
    it.update(1 / 60, cam(), 0);
    const r0 = it.bounds();
    assert.ok(Math.abs(r0.y + r0.height - it.screen.y) < 1e-6, 'resting: the plate above its anchor');
    const g = cam().project(5, 9, 0.16);
    it.holdAt(g.x, g.y);
    it.update(1 / 60, cam(), 0);
    assert.deepEqual(it.bounds(), r0, 'dragged: the plate stays in its slot');
    assert.equal(it.plate.anchor.y, 1);
    const c = it.copy;
    assert.ok(c && c.plate.visible && c.plate.texture === it.plate.texture);
    const size = c.plate.scale.x * 128;
    assert.ok(Math.abs(c.root.x + size / 2 - g.x) < 1e-6 && Math.abs(c.root.y - g.y) < 1e-6, 'the copy: the pointer at its lower right');
    assert.equal(it.ring, null, 'no outline for a plate');
    it.endHold();
    it.destroy();
  });
});

describe('enemy preview pen figures (lod idle)', () => {
  /** A UnitView of a pen figure with a Spine model, an impostor atlas (full or not) and a counting renderer. */
  async function penFigure(full) {
    let frame = 0;
    const renders = [];
    const atlas = {
      alloc: (w, h) => (full ? null : { w, h, tex: new fake.P.Texture(), clip: false }),
      free() {}, park(o) { o.visible = false; }, unpark(o) { o.visible = true; }, draw() {},
    };
    const ctx = fakeViewCtx(fake.P, {
      assets: store({ spine: true }), cam, frameNo: () => frame, impostors: atlas,
      renderer: { resolution: 1, render: (obj, o) => renders.push(o?.renderTexture || null) },
    });
    const v = new UnitView(ctx, { id: 'e:0', side: 'enemy', kind: 'enemy', defId: 'enemy_1007_slime', tier: 1, x: 9, y: 15, maxHp: 1, facing: -1 }, { prep: true, lod: 'idle' });
    await tick(); await tick();
    assert.ok(v.spineReady, 'spine ready');
    let steps = 0;
    const upd = v.actor.update.bind(v.actor);
    v.actor.update = (dt) => { steps++; return upd(dt); };
    const step = () => { v.update(1 / 60, cam(), frame / 60); frame++; };
    return { v, step, renders, steps: () => steps };
  }

  test('with room in the shared atlas: an impostor refreshed every 3rd frame, never a private render target', async () => {
    const { v, step, renders, steps } = await penFigure(false);
    for (let i = 0; i < 30; i++) step();
    assert.ok(v.imp && v.imp.slot, 'atlas slot');
    assert.equal(renders.length, 0, 'drawn by the atlas flush, no per-figure render call');
    assert.ok(steps() <= 12, `idle loop stepped ≈ every 3rd frame (${steps()} of 30)`);
  });
});

// The impostor refreshes of a frame are spread evenly over the interval (app.js impostorSlot: each frame the impostor
// units take slots 0, 1, 2 … in update order): a frame refreshes ⌊n/k⌋ or ⌈n/k⌉ of n units. With a random phase per
// unit, the busiest frame did 20–66% more refreshes than that (16–48 units, intervals 2–6) — the frame-time peaks of a
// crowded battle on a slow device.
describe('impostor refresh slots', () => {
  /** n pen figures (lod idle: interval 3) in one context; `slotOf(frame, i)` gives view i its slot, or null: no slots. */
  async function crowd(n, slotOf) {
    let frame = 0;
    let i = 0;
    const atlas = {
      alloc: (w, h) => ({ w, h, tex: new fake.P.Texture(), clip: false }),
      free() {}, park(o) { o.visible = false; }, unpark(o) { o.visible = true; }, draw() {},
    };
    const ctx = fakeViewCtx(fake.P, {
      assets: store({ spine: true }), cam, frameNo: () => frame, impostors: atlas,
      renderer: { resolution: 1, render() {} },
      ...(slotOf ? { impostorSlot: () => slotOf(frame, i) } : {}),
    });
    const views = [];
    for (let k = 0; k < n; k++) {
      views.push(new UnitView(ctx, { id: `e:${k}`, side: 'enemy', kind: 'enemy', defId: 'enemy_1007_slime', tier: 1, x: 9, y: 15, maxHp: 1, facing: -1 }, { prep: true, lod: 'idle' }));
    }
    await tick(); await tick();
    const refreshed = views.map(() => []);
    views.forEach((v, k) => {
      assert.ok(v.spineReady, 'spine ready');
      const upd = v.actor.update.bind(v.actor);
      v.actor.update = (dt) => { refreshed[k].push(frame); return upd(dt); };
    });
    const step = () => { views.forEach((v, k) => { i = k; v.update(1 / 60, cam(), frame / 60); }); frame++; };
    return { step, refreshed, frames: () => frame };
  }
  const perFrame = (refreshed, from, to) => {
    const c = new Map();
    for (const list of refreshed) for (const f of list) if (f >= from && f < to) c.set(f, (c.get(f) || 0) + 1);
    return Array.from({ length: to - from }, (_, j) => c.get(from + j) || 0);
  };

  test('slots in update order: every frame refreshes ⌊n/3⌋ or ⌈n/3⌉ units, each unit every 3rd frame', async () => {
    for (const n of [7, 16, 24]) {
      const { step, refreshed } = await crowd(n, (frame, k) => k);
      for (let f = 0; f < 31; f++) step();
      // frame 0: every new impostor is drawn once (dirty); from frame 1 on, the interval rules
      const counts = perFrame(refreshed, 1, 31);
      assert.ok(counts.every((c) => c === Math.floor(n / 3) || c === Math.ceil(n / 3)), `${n} units: ${counts.join(' ')}`);
      for (const list of refreshed) {
        const after = list.filter((f) => f >= 1);
        assert.equal(after.length, 10, `each unit refreshed 10 times in 30 frames (${after.join(',')})`);
        assert.ok(after.every((f, j) => j === 0 || f - after[j - 1] === 3), 'exactly every 3rd frame');
      }
    }
  });

  test('a slot that moves with the frame never starves a unit: refreshed at least every 2 intervals', async () => {
    // (frame + slot) % 3 is never 0: the turn alone would never come
    const { step, refreshed } = await crowd(3, (frame) => 4 - (frame % 3));
    for (let f = 0; f < 31; f++) step();
    for (const list of refreshed) {
      const after = list.filter((f) => f >= 1);
      assert.ok(after.length >= 5, `refreshed ${after.length} times`);
      assert.ok([0, ...after].every((f, j, a) => j === 0 || f - a[j - 1] <= 6), `gaps ≤ 6 frames (${after.join(',')})`);
    }
  });

  test('without slots (a context that has none) the random phase still refreshes every 3rd frame', async () => {
    const { step, refreshed } = await crowd(5, null);
    for (let f = 0; f < 31; f++) step();
    for (const list of refreshed) assert.equal(list.filter((f) => f >= 1).length, 10);
  });
});

// Player report 2026-10-05: 「无人机等飞行单位贴图位置明显偏低」, and the follow-up "绝对不止 0.35" with an official
// screenshot of 帝国炮火先兆者 over a tile (PR #211 by @xcdoge; the owner's decision of 2026-10-06). The lift is the
// official client's own single constant — Vector3(0, 0.35, 0) written by Torappu.Battle.CharacterAnimator's constructor
// (docs/research/12-flying-visuals-official.md) — measured in the client's character space, whose unit is the standard
// battle-prefab scale 0.27, so the tile-space lift is 0.35 / 0.27 ≈ 1.3 tiles (the screenshot measures 1.2–1.4). The
// client applies it to the model's root transform and nothing per model (its battle prefabs carry no flyer-specific
// vertical offset), so a model whose art hangs below its origin keeps that hang and flies with it — 妖怪 at ≈ 0.9 tiles
// of rotor clearance. The previous flat 0.32 left every flyer ~1 tile too low (the two 妖怪 drones even had their art
// under the tile).
// docs/rules/render.md 「적 몸의 높이」 (official client): an enemy's body is drawn at its prefab root's `Enemy._height` (data
// `height`, absent = 0), which its HeightController moves to 0.1 tiles a tick (3 tiles a game second, straight); a
// levitation raises the target 0.65 and shakes the model from 0.2 s in; a dead flyer stays up. FLY_HOVER (1.3) is left for
// the flyers no Enemy prefab draws (it was every flyer's lift before).
describe('an enemy body stands at its prefab height (Enemy.HeightController)', () => {
  const ENEMIES = { ...JSON.parse(readFileSync(path.join(ROOT, 'data/enemies.json'), 'utf8')), ...JSON.parse(readFileSync(path.join(ROOT, 'data/seasons/act3autochess/enemies.json'), 'utf8')) };
  const TOKENS = JSON.parse(readFileSync(path.join(ROOT, 'data/tokens.json'), 'utf8'));
  const ctxOf = () => fakeViewCtx(fake.P, { assets: store(), cam, lookupDef: (info) => (info.side === 'enemy' ? ENEMIES[info.defId] : TOKENS[info.defId]) ?? null });
  const enemy = (defId, extra = {}) => new UnitView(ctxOf(), { id: 1, side: 'enemy', kind: 'enemy', defId, x: 5, y: 12, maxHp: 100, motion: ENEMIES[defId].stats.motion, ...extra }, {});
  const run = (v, s, t0 = 0) => { for (let i = 0; i < Math.round(s * 60); i++) v.update(1 / 60, cam(), t0 + i / 60); };

  test('FLY_HOVER is the client constant 0.35 in character space, i.e. 0.35 / 0.27 tiles (flyers without an Enemy prefab)', async () => {
    const { FLY_HOVER } = await import('../../public/js/render/units.js');
    const want = 0.35 / 0.27;
    assert.ok(Math.abs(FLY_HOVER - want) < 0.02, `FLY_HOVER ${FLY_HOVER} ≈ ${want.toFixed(3)} 格`);
  });

  test('the data carries the prefab heights: 妖怪 1.2, 黑云 1.0, 주\'s 刃 1.5, a flyer at 0, 吉祥物 −0.3', () => {
    assert.equal(ENEMIES.enemy_1005_yokai.height, 1.2);
    assert.equal(ENEMIES.enemy_9009_acfort.height, 1);
    assert.equal(ENEMIES.enemy_9014_acstma.height, 1.5);
    assert.equal(ENEMIES.enemy_10146_nscola.height, 0.6);
    assert.equal(ENEMIES.enemy_2124_dyjsfg.height, -0.3);
    assert.equal(ENEMIES.enemy_10028_vtswd.stats.motion, 'FLY');
    assert.equal(ENEMIES.enemy_10028_vtswd.height, undefined, 'a flyer whose prefab height is 0');
    assert.equal(TOKENS.enemy_9012_acloon.height, 1, '炎佑\'s record carries its enemy prefab\'s height');
  });

  test('it rises to its height at 3 tiles a game second, straight — its body and HP bar ride it, its shadow stays on the ground', async (t) => {
    setPlaces({ enemy_1005_yokai: { face: [0, 0, 0], scale: 0.2, shadow: { at: [0, 0], sx: 0.06, sy: 0.06 } } });
    t.after(() => setPlaces(null));
    const fly = enemy('enemy_1005_yokai');
    await tick(); await tick();
    run(fly, 0.2);
    assert.ok(Math.abs(fly.hover - 0.6) < 0.06, `0.2 s in: ${fly.hover.toFixed(3)} ≈ 0.6 (straight, not an ease)`);
    run(fly, 1, 0.2);
    assert.ok(Math.abs(fly.hover - 1.2) < 1e-9, `its prefab's 1.2, not FLY_HOVER: ${fly.hover}`);
    const ground = new UnitView(ctxOf(), { id: 2, side: 'enemy', kind: 'enemy', defId: 'enemy_1005_yokai', x: 5, y: 12, maxHp: 100 }, {});
    await tick(); await tick();
    run(ground, 1);
    // a kit's motion change moves no height (the client's ChangeMotionMode leaves the HeightController's target alone)
    assert.ok(Math.abs(ground.hover - 1.2) < 1e-9, `a unit on the ground against its data (a kit landed it) keeps its prefab's height: ${ground.hover}`);
    ground.prefabH = 0;            // the same model standing at 0: the reference for the lift
    run(ground, 1, 1);
    assert.equal(ground.hover, 0);
    const c = cam();
    const lift = c.project(5, 12, 0).y - c.project(5, 12, fly.hover).y;
    assert.ok(Math.abs((ground.screen.y - fly.screen.y) - lift) < 1e-6, 'the body is lifted by the projected height');
    assert.ok(ground.screen.top - fly.screen.top > 0.9 * lift, 'the HP bar rides the body');
    assert.ok(Math.abs(fly.shadow.position.y - ground.shadow.position.y) < 1e-9, 'the shadow stays on the ground');
  });

  test('a flyer whose prefab height is 0 stays on the road; 吉祥物 walks 0.3 below it', async () => {
    const v = enemy('enemy_10028_vtswd');
    const w = enemy('enemy_2124_dyjsfg');
    await tick(); await tick();
    run(v, 1); run(w, 1);
    assert.equal(v.hover, 0);
    assert.ok(Math.abs(w.hover + 0.3) < 1e-9, `${w.hover}`);
  });

  test('王权号令\'s piece lands on a high-ground tile standing on its top from the first frame; one the sim made walk stays on the road', async () => {
    // docs/rules/render.md 「적 몸의 높이」: enemy_vtmstr_equip_tr's ON_BUFF_START — AdjustEnemyHeightToRootTile `_instant` on HIGHLAND
    for (const k of ['enemy_10028_vtswd', 'enemy_10029_vtshld', 'enemy_10030_vtwand']) assert.deepEqual(ENEMIES[k].tileLift, { low: 'WALK' }, k);
    const at = (h) => fakeViewCtx(fake.P, { assets: store(), cam, heightAt: () => h, lookupDef: (info) => ENEMIES[info.defId] ?? null });
    const { UF } = await import('../../shared/constants.js');
    const FLY = UF.FLYING;
    const high = new UnitView(at(0.6), { id: 1, side: 'enemy', kind: 'enemy', defId: 'enemy_10028_vtswd', x: 5, y: 12, maxHp: 1, motion: 'FLY' }, {});
    const low = new UnitView(at(0.6), { id: 2, side: 'enemy', kind: 'enemy', defId: 'enemy_10029_vtshld', x: 5, y: 12, maxHp: 1 }, {});
    await tick(); await tick();
    high.sync({ x: 5, y: 12, hp: 1, maxHp: 1, sp: 0, spMax: 0, flags: FLY, anim: 0 }, 0);
    low.sync({ x: 5, y: 12, hp: 1, maxHp: 1, sp: 0, spMax: 0, flags: 0, anim: 0 }, 0);
    assert.ok(Math.abs(high.hover - 0.6) < 1e-9, `at once on the tile's top, not at 3 tiles a second: ${high.hover}`);
    high.update(1 / 60, cam(), 0); run(high, 1);
    assert.ok(Math.abs(high.hover - 0.6) < 1e-9, `it stays there: ${high.hover}`);
    run(low, 1);
    assert.equal(low.hover, 0, 'walking (the sim\'s ChangeMotionMode on a low tile): no lift');
  });

  test('a levitation raises it 0.65 and shakes the model from 0.2 s in; it comes down at the same speed, also when it dies', async () => {
    const { LEVITATE } = await import('../../public/js/render/units.js');
    const v = enemy('enemy_1005_yokai');
    await tick(); await tick();
    run(v, 1);
    v.onStatus('levitate', true);
    run(v, 0.15, 1);
    assert.deepEqual(v.levShake, [0, 0], 'no shake before SHAKE_DELAY_TIME');
    run(v, 0.5, 1.15);
    assert.ok(Math.abs(v.hover - (1.2 + LEVITATE.raise)) < 1e-9, `raised to 1.85: ${v.hover}`);
    let moved = 0;
    for (let i = 0; i < 60; i++) { run(v, 1 / 60, 2 + i / 60); moved = Math.max(moved, Math.hypot(v.levShake[0], v.levShake[1])); }
    assert.ok(moved > 0.005 && moved <= Math.hypot(0.02, 0.02) + 1e-9, `it shakes within (0.02, 0.02): ${moved}`);
    v.onStatus('levitate', false);
    run(v, 0.1, 3);
    assert.deepEqual(v.levShake, [0, 0], 'released: back in place');
    assert.ok(Math.abs(v.hover - (1.85 - 0.3)) < 0.06, `coming down at 3 tiles/s: ${v.hover}`);
    run(v, 1, 3.1);
    assert.equal(v.hover, 1.2);
    v.onStatus('levitate', true);
    run(v, 1, 4.1);
    v.die();
    run(v, 0.2, 5.1);
    assert.ok(v.hover < 1.85 && v.hover >= 1.2, `dead: it comes down to its prefab height, no lower (${v.hover})`);
  });

  test('炎佑 (an ally its enemy prefab draws, motion FLY) flies at its prefab\'s 1.0', async () => {
    const y = new UnitView(ctxOf(), { id: 3, side: 'ally', kind: 'token', defId: 'enemy_9012_acloon', x: 5, y: 12, maxHp: 100, dir: 'RIGHT', motion: 'FLY' }, {});
    await tick(); await tick();
    run(y, 1);
    assert.ok(Math.abs(y.hover - 1) < 1e-9, `${y.hover}`);
  });

  test('开天汽水瓶 / 遮天面包机 (`_useSpineLikeHeightUpdate`) stand their height along the model\'s up from the first frame; on the ground straight up', async (t) => {
    // docs/rules/render.md 「적 몸의 높이」 몸 기울기: HeightController.OnInit moves the first tick at once, and
    // _UpdateSpineHeightControl puts the Graphic (0, h cos θ, h sin θ + R) off the root while it flies, 10 % a tick
    const { SPINE_LIKE } = await import('../../public/js/render/units.js');
    assert.equal(ENEMIES.enemy_10146_nscola.spineLike, true);
    assert.equal(ENEMIES.enemy_10147_nsbomb.spineLike, true);
    assert.equal(ENEMIES.enemy_1005_yokai.spineLike, undefined, 'the other flyers lift straight up');
    assert.ok(Math.abs(SPINE_LIKE.cos - Math.cos(Math.PI / 6)) < 1e-6 && Math.abs(SPINE_LIKE.up - 0.5) < 1e-6, 'the Graphic\'s X −30°');
    setPlaces({ enemy_10146_nscola: { face: [0, 0, 0], scale: 0.27, shadow: { at: [0, 0], sx: 0.08, sy: 0.08 } } });
    t.after(() => setPlaces(null));
    const v = enemy('enemy_10146_nscola');
    const h = 0.6, dy = h * Math.cos(Math.PI / 6), dz = h * 0.5 - h;
    assert.equal(v.hover, h, 'its root at its height before its first frame (not rising at 3 tiles a second)');
    assert.ok(Math.abs(v.spineDY - dy) < 1e-6 && Math.abs(v.spineDZ - dz) < 1e-6, `${v.spineDY}, ${v.spineDZ}`);
    await tick(); await tick();
    run(v, 0.5);
    const c = cam();
    assert.ok(Math.abs(v.root.position.y - c.project(5, 12 + dy, h + dz).y) < 1e-6, 'the body h cos 30° rows back and h sin 30° up');
    assert.ok(c.project(5, 12, 0).y - v.root.position.y > 1.9 * (c.project(5, 12, 0).y - c.project(5, 12, h * 0.5).y), 'the drawn lift is not the straight one');
    v.flying = false;              // a kit grounds it: the extra transform eases back to 0, 10 % a tick
    run(v, 1 / 30, 0.5);
    assert.ok(Math.abs(v.spineDY - dy * 0.9) < 0.01 * dy, `one tick: ${v.spineDY} ≈ ${dy * 0.9}`);
    run(v, 3, 0.6);
    assert.ok(Math.abs(v.spineDY) < 1e-3 && Math.abs(v.spineDZ) < 1e-3 && v.hover === h, 'on the ground its root\'s straight lift');
  });
});

// docs/rules/render.md 「이륙 높이」 (레이즈 더 썬더브링어): 司霆惊蛰 (char_1043_leizi2) is airborne whenever no skill of hers
// runs, at her charpack's height_offset 0.4 — not FLY_HOVER (she flew at 1.3 when the view had no height for her) —
// and her height moves on the client's own clock: up 0.2 s after her deployment over 0.8 s, down at a skill's start
// (S2: at once, over 0.1333 s), up again at its end (S2: after 0.1333 s, over 0.2667 s) though the sim's 起飞 flag comes
// back only when the take-off clip is over. The heights and clocks are her data record's `lift` (tools/build-data.mjs
// opLift over char_modes.py height_moves), the record the field view's lookupDef hands the view.
describe('司霆惊蛰 rises and lands on her charpack heights and clock', () => {
  const LIFTOFF = 2048, SKILL = 16;   // shared/local.js UF_LIFTOFF, shared/constants.js UF.SKILL
  const UNITS = JSON.parse(readFileSync(path.join(ROOT, 'data/backups.json'), 'utf8')).units;
  const lookupDef = () => UNITS.char_1043_leizi2;
  const sample = (flags) => ({ x: 5, y: 12, hp: 100, maxHp: 100, sp: 0, spMax: 0, flags, anim: 0 });
  const at = (v, flags, to, clock) => { // game s on her clock, 1/60 steps
    for (; clock.t < to - 1e-9; clock.t += 1 / 60) { v.sync(sample(flags), clock.t); v.update(1 / 60, cam(), clock.t); }
    return v.hover;
  };

  test('0.4 tiles, on the born / land / take-off steps of her mode buffs', async () => {
    const { FLY_HOVER } = await import('../../public/js/render/units.js');
    assert.ok(UNITS.char_1043_leizi2.lift?.born, 'her record carries her clocked lift (node tools/build-data.mjs --offline)');
    const ctx = fakeViewCtx(fake.P, { assets: store(), cam, lookupDef });
    const v = new UnitView(ctx, { id: 1, side: 'ally', kind: 'chess', defId: 'char_1043_leizi2', x: 5, y: 12, maxHp: 100, dir: 'RIGHT', skillIndex: 1 }, {});
    v.onDeploy();
    const c = { t: 0 };
    assert.ok(at(v, LIFTOFF, 0.18, c) < 1e-6, 'still on her tile until leizi2_t_0[height] ends (0.2 s)');
    const mid = at(v, LIFTOFF, 0.6, c);
    assert.ok(mid > 0.1 && mid < 0.4, `rising over 0.8 s (${mid})`);
    assert.ok(Math.abs(at(v, LIFTOFF, 1.05, c) - 0.4) < 1e-6, 'up at height_offset 0.4');
    assert.ok(Math.abs(at(v, LIFTOFF, 2, c) - 0.4) < 1e-6 && Math.abs(0.4 - FLY_HOVER) > 0.5, 'held there, not at FLY_HOVER');
    // S2: the skill starts — S2_Landing lowers her at once over 0.1333 s
    const land = at(v, SKILL, 2.05, c);
    assert.ok(land > 0 && land < 0.4, `landing (${land})`);
    assert.ok(at(v, SKILL, 2.2, c) < 1e-6, 'down on her tile within the landing clip');
    assert.ok(at(v, SKILL, 3, c) < 1e-6);
    // the skill ends: the sim's 起飞 comes back only after the 0.933 s take-off clip, the height rises within it
    assert.ok(at(v, 0, 3.1, c) < 1e-6, 'S2_TakeOff waits its _preDelay 0.1333 s');
    const rise = at(v, 0, 3.25, c);
    assert.ok(rise > 0 && rise < 0.4, `rising (${rise})`);
    assert.ok(Math.abs(at(v, 0, 3.5, c) - 0.4) < 1e-6, 'up after 0.1333 + 0.2667 s, before the sim flag returns');
    assert.ok(Math.abs(at(v, 0, 3.9, c) - 0.4) < 1e-6, 'held up while the take-off clip still plays');
    assert.ok(Math.abs(at(v, LIFTOFF, 4.2, c) - 0.4) < 1e-6);
    v.destroy();
  });

  test('a view that first sees her airborne (no deployment shown) draws her up at once', () => {
    const ctx = fakeViewCtx(fake.P, { assets: store(), cam, lookupDef });
    const v = new UnitView(ctx, { id: 2, side: 'ally', kind: 'chess', defId: 'char_1043_leizi2', x: 5, y: 12, maxHp: 100, dir: 'RIGHT', skillIndex: 0 }, {});
    const c = { t: 0 };
    assert.ok(Math.abs(at(v, LIFTOFF, 1 / 60, c) - 0.4) < 1e-6);
    v.destroy();
  });
});

// docs/rules/render.md 「이륙 높이」 (2026-12-16): 蒂比 (char_4191_tippi) takes off as a skill starts — her S1_TakeOff mode's
// tippi_height_ctrl[tween] at ON_CAST_START, to her skill's attack@height_offset 0.8 over 0.8333 s — and lands as it ends
// (S1_Landing: to 0 over 0.8333 s), while the sim's 起飞 flag stays on through the landing clip: the view follows the
// skill flag on her record's clock (`lift` start / end), not the flag.
describe('蒂比 takes off and lands on her charpack clock', () => {
  const LIFTOFF = 2048, SKILL = 16;
  const rec = Object.values(JSON.parse(readFileSync(path.join(ROOT, 'data/chess.json'), 'utf8'))).find((c) => c.charId === 'char_4191_tippi');
  const sample = (flags) => ({ x: 5, y: 12, hp: 100, maxHp: 100, sp: 0, spMax: 0, flags, anim: 0 });
  const at = (v, flags, to, clock) => {
    for (; clock.t < to - 1e-9; clock.t += 1 / 60) { v.sync(sample(flags), clock.t); v.update(1 / 60, cam(), clock.t); }
    return v.hover;
  };

  test('up over 0.8333 s at the skill start, down over 0.8333 s at its end', () => {
    assert.ok(rec?.lift?.start, 'her record carries her clocked lift (node tools/build-data.mjs --offline)');
    const ctx = fakeViewCtx(fake.P, { assets: store(), cam, lookupDef: () => rec });
    const v = new UnitView(ctx, { id: 3, side: 'ally', kind: 'chess', defId: rec.chessId, spine: 'char_4191_tippi', x: 5, y: 12, maxHp: 100, dir: 'RIGHT', skillIndex: 0 }, {});
    v.onDeploy();
    const c = { t: 0 };
    assert.ok(at(v, 0, 1, c) < 1e-6, 'on her tile while no skill runs');
    const mid = at(v, SKILL | LIFTOFF, 1.4, c);
    assert.ok(mid > 0.4 && mid < 0.8, `rising, easing out (${mid})`);
    assert.ok(Math.abs(at(v, SKILL | LIFTOFF, 2, c) - 0.8) < 1e-6, 'up at attack@height_offset 0.8');
    const land = at(v, LIFTOFF, 2.4, c);
    assert.ok(land > 0 && land < 0.4, `landing from the skill's end, the 起飞 flag still on (${land})`);
    assert.ok(at(v, LIFTOFF, 2.9, c) < 1e-6, 'down after 0.8333 s though the landing clip still holds the flag');
    v.destroy();
  });
});

// docs/rules/render.md 「이륙 높이」 (2026-12-16, 안젤리나 더 멜로우 위시): 予愿安洁莉娜 (char_1015_aglna2) runs on her record's
// clock too. S1 is her mode from the deployment (skchr_aglna2_1 `_defaultModeIndex` → S1_TakeOff), whose ability lifts her
// as the born state ends; S3_TakeOff lifts her to her trait's 0.8 also on high ground (aglna2_height_ctrl[tween] has no
// high-ground branch); only where S3's 【移动】 lands her is the height set at once, 0.4 on high ground (aglna2_s_3[mode]'s
// respawn branch); S3 ending away from the tile it started on lands her only once she is back there (the tween's
// located-tile check). S2's rise after the chant: test/render/aglna2-s2-glide.test.js.
describe('予愿安洁莉娜 takes off and lands on her record clock', () => {
  const LIFTOFF = 2048, SKILL = 16;
  const rec = JSON.parse(readFileSync(path.join(ROOT, 'data/backups.json'), 'utf8')).units.char_1015_aglna2;
  const HIGH = new Set([5, 8]);   // high-ground columns on row 12 ('h', TILE_H.wall)
  const heightAt = (r, c) => (r === 12 && HIGH.has(c) ? 0.42 : 0);
  const at = (v, flags, to, clock, x = () => 5) => {
    for (; clock.t < to - 1e-9; clock.t += 1 / 60) {
      v.sync({ x: x(clock.t), y: 12, hp: 100, maxHp: 100, sp: 0, spMax: 0, flags, anim: 0 }, clock.t); v.update(1 / 60, cam(), clock.t);
    }
    return v.hover;
  };
  const view = (id, skillIndex) => new UnitView(fakeViewCtx(fake.P, { assets: store(), cam, heightAt, lookupDef: () => rec }),
    { id, side: 'ally', kind: 'chess', defId: 'char_1015_aglna2', x: 5, y: 12, maxHp: 100, dir: 'RIGHT', skillIndex }, {});

  test('S1 (on from the deployment): up after the born state over 0.8333 s, down at its end', () => {
    assert.ok(rec?.lift?.start && rec.lift.chant, 'her record carries her clocked lift (node tools/build-data.mjs --offline)');
    const v = view(1, 0);
    v.onDeploy();
    const c = { t: 0 };
    assert.ok(at(v, SKILL | LIFTOFF, 0.98, c) < 1e-6, 'on her tile through the born state (1 s)');
    const mid = at(v, SKILL | LIFTOFF, 1.4, c);
    assert.ok(mid > 0.4 && mid < 0.8, `rising, easing out (${mid})`);
    assert.ok(Math.abs(at(v, SKILL | LIFTOFF, 1.9, c) - 0.8) < 1e-6, 'up at her trait height_offset 0.8');
    const land = at(v, LIFTOFF, 2.3, c);
    assert.ok(land > 0 && land < 0.8, `landing from the skill's end (${land})`);
    assert.ok(at(v, LIFTOFF, 2.8, c) < 1e-6, 'down after 0.8333 s');
    v.destroy();
  });

  test('S3: 0.8 from a high-ground tile; at once where its move lands her — 0.4 on high ground; ending away, down only back home', () => {
    const v = view(2, 2);
    v.onDeploy();
    const c = { t: 0 };
    at(v, 0, 1.5, c);
    assert.ok(Math.abs(at(v, SKILL | LIFTOFF, 2.4, c) - 0.8) < 1e-6, 'S3_TakeOff: her trait 0.8, not 0.4, on her high-ground tile');
    const out = (to, t0) => (t) => Math.min(to, 5 + (t - t0) * 2.4);
    assert.ok(Math.abs(at(v, SKILL | LIFTOFF, 3.5, c, out(7, 2.4)) - 0.8) < 1e-6, 'landed on low ground: 0.8');
    assert.equal(at(v, SKILL | LIFTOFF, 4.5, c, out(8, 2.4)), 0.4, 'landed on high ground: 0.4 at once');
    assert.equal(at(v, LIFTOFF, 5, c, () => 8), 0.4, 'S3 ended away from home: no landing there');
    const back = (t) => Math.max(5, 8 - (t - 5) * 2);
    assert.equal(at(v, LIFTOFF, 6.4, c, back), 0.4, 'held through the flight home');
    assert.ok(at(v, LIFTOFF, 6.7, c, back) < 0.4, 'landing once back on her tile');
    assert.ok(at(v, LIFTOFF, 7.4, c, back) < 1e-6, 'down after 0.8333 s');
    v.destroy();
  });
});

// GitHub #277 (@FrogThai): 飞机经过一格方块时会跟走楼梯一样，有高低差 — a flyer crossing one raised tile (high ground,
// a forbidden block) rose onto the block and dropped back like a step, because the view added the tile's height under
// it before its FLY_HOVER. The official lift is one constant over the route (docs/research/12: Vector3(0, 0.35, 0) added
// while flying), so an enemy flyer hovers from the road (z 0) whatever tile it crosses; its shadow lies on the tile top
// under it. Ground enemies keep to the road as before, and an operator on high ground keeps standing on the block.
describe('an enemy flyer crossing a raised tile keeps its height (GitHub #277)', () => {
  const RAISED = { row: 12, col: 6, h: 0.42 };   // one high-ground block ('h', TILE_H.wall) on the flyer's row
  const heightAt = (r, c) => (r === RAISED.row && c === RAISED.col ? RAISED.h : 0);
  const sample = (x, flags) => ({ x, y: 12, hp: 100, maxHp: 100, sp: 0, spMax: 0, flags, anim: 1, vx: 0.5 });

  test('the body stays FLY_HOVER above the road over the block; the shadow lies on the block top', async () => {
    const { FLY_HOVER } = await import('../../public/js/render/units.js');
    const ctx = fakeViewCtx(fake.P, { assets: store(), cam, heightAt });
    const fly = new UnitView(ctx, { id: 1, side: 'enemy', kind: 'enemy', defId: 'enemy_1005_yokai', x: 4, y: 12, maxHp: 100, motion: 'FLY' }, {});
    await tick(); await tick();
    let t = 0;
    const step = (x) => { fly.sync(sample(x, 512), t); fly.update(1 / 60, cam(), t); t += 1 / 60; };
    for (let i = 0; i < 180; i++) step(4);                       // settle the lift on the road
    const heights = [];
    for (let i = 0; i <= 80; i++) { step(4 + i * 0.05); heights.push(fly.z + fly.hover); }   // x 4 → 8 across col 6
    const rise = Math.max(...heights) - Math.min(...heights);
    assert.ok(rise < 1e-6, `the body height never changes over the block (rose ${rise.toFixed(3)} tiles; before: +${RAISED.h})`);
    assert.ok(Math.abs(heights[0] - FLY_HOVER) < 1e-3, `FLY_HOVER above the road (${heights[0].toFixed(3)})`);
    for (let i = 0; i < 60; i++) step(6);                        // hold over the block
    assert.equal(fly.z, 0, 'the flyer hovers from the road plane');
    const c = cam();
    assert.ok(Math.abs(fly.screen.y - c.project(6, 12, FLY_HOVER).y) < 1e-6, 'drawn FLY_HOVER above the road, not above the block');
    assert.ok(Math.abs(fly.shadow.position.y - c.project(6, 12, RAISED.h).y) < 0.05, 'its shadow lies on the block top under it');
    for (let i = 0; i < 60; i++) step(8);                        // back over the road
    assert.ok(Math.abs(fly.shadow.position.y - c.project(8, 12, 0).y) < 0.05, 'and on the road again past it');
  });

  test('ground enemies stay on the road and an operator on the block stands on its top', async () => {
    const ctx = fakeViewCtx(fake.P, { assets: store(), cam, heightAt });
    const walker = new UnitView(ctx, { id: 2, side: 'enemy', kind: 'enemy', defId: 'enemy_1007_slime', x: 6, y: 12, maxHp: 100 }, {});
    const op = new UnitView(ctx, { id: 3, side: 'ally', kind: 'chess', defId: 'char_x', tier: 1, x: 6, y: 12, maxHp: 100 }, {});
    await tick(); await tick();
    for (let i = 0; i < 60; i++) {
      walker.sync(sample(6, 0), i / 60); walker.update(1 / 60, cam(), i / 60);
      op.sync({ ...sample(6, 0), anim: 0, vx: 0 }, i / 60); op.update(1 / 60, cam(), i / 60);
    }
    assert.equal(walker.z, 0, 'a ground enemy is never popped onto a block');
    assert.ok(Math.abs(op.z - RAISED.h) < 1e-6, `the operator stands on the high ground (${op.z})`);
  });
});

// 推拉 (player report): the sim displaces instantly (battle/displacement.js walks 0.1-tile steps inside one call) and the
// snapshot only carries the destination, so the view eases there (app.js `displace` fx → UnitView.slideTo) instead of
// appearing at the end of the path.
describe('a push / pull slide (推拉: the official impulse under friction)', () => {
  const view = async (id = 1) => {
    const ctx = fakeViewCtx(fake.P, { assets: store({ spine: true }), cam });
    const v = new UnitView(ctx, { id, side: 'enemy', kind: 'enemy', defId: 'enemy_1007_slime', x: 5, y: 12, maxHp: 100 }, {});
    await tick(); await tick();
    return v;
  };
  // 推进 n 帧（update 会把单帧 dt 截到 0.1 s，所以必须多帧走完）
  const step = (v, dur, n = 60) => { for (let i = 0; i < n; i++) v.update(dur / n, cam(), 0); };

  test('slideTo runs a real deceleration: the velocity falls every frame and stops on the destination', async () => {
    const v = await view();
    v.slideTo(7.7, 12);
    const sl = v.slide;
    assert.ok(sl, 'a slide is in flight');
    assert.ok(sl.v > 0 && sl.a > 0, 'it starts with a speed and a deceleration');
    assert.ok(Math.abs(sl.v * sl.v / (2 * sl.a) - 2.7) < 1e-6, 'v²/2a = the distance (constant deceleration)');
    let prev = sl.v;
    let monotone = true;
    for (let i = 0; i < 40; i++) {
      v.update(sl.dur / 80, cam(), 0);
      if (v.slide && v.slide.v > prev + 1e-9) monotone = false;
      if (!v.slide) break;
      prev = v.slide.v;
    }
    assert.ok(monotone, 'the velocity only ever decreases');
    step(v, sl.dur);
    assert.equal(v.x, 7.7, 'it arrives exactly on the authoritative destination');
    assert.equal(v.y, 12, 'the cross axis holds');
    assert.equal(v.slide, null);
  });

  test('starting a slide from the destination is a no-op (why app.js pre-scans the frame)', async () => {
    // The trap this guards: app.js's snapshot loop runs before processEvents, and the snapshot already carries the
    // displacement's destination, so a fx handler that runs after it finds the view there and has nothing to animate —
    // the reported pause with no frames. app.js therefore starts the slide from the pre-snapshot position.
    const v = await view(8);
    v.sync({ x: 7.7, y: 12, hp: 100, maxHp: 100, sp: 0, spMax: 0, flags: 0, anim: 0 });
    assert.equal(v.x, 7.7);
    v.slideTo(7.7, 12);
    assert.equal(v.slide, null, 'no slide when the view is already there');
  });

  test('a second request for the same destination never restarts the slide in flight', async () => {
    const v = await view(9);
    v.slideTo(7.7, 12);
    const first = v.slide;
    for (let i = 0; i < 10; i++) v.update(first.dur / 40, cam(), 0);
    const mid = v.x, done = v.slide.done;
    v.slideTo(7.7, 12);                       // the fx handler, later in the same frame
    assert.equal(v.slide, first, 'the same slide object, not a restart');
    assert.equal(v.x, mid, 'the position is untouched');
    assert.equal(v.slide.done, done);
    step(v, first.dur);
    assert.equal(v.x, 7.7, 'and it still lands');
  });

  test('an unmarked raw displacement faces its travel', async () => {
    const v = await view(10);
    v.sync({ x: 5, y: 12, hp: 100, maxHp: 100, sp: 0, spMax: 0, flags: 0, anim: 0, vx: -1.2 });
    assert.equal(v.visFacing, -1, 'walking left before the move');
    v.slideTo(7.7, 12);                       // a raw move to the right
    assert.equal(v.visFacing, 1, 'faces the move at once');
    for (let i = 0; i < 20; i++) v.update(v.slide.dur / 40, cam(), 0);
    assert.equal(v.visFacing, 1, 'still facing the move in flight');
    v.slideTo(5.2, 12);                       // and back to the left
    assert.equal(v.visFacing, -1, 'and the other way');
  });

  test('a pushed enemy faces the pusher (against its travel) through the slide; a pulled one keeps its facing', async () => {
    // the client's Enemy.KnockBack → FaceTo(-direction) for the push nodes; DragTowardSource / hook pulls never turn it
    const v = await view(14);
    v.sync({ x: 5, y: 12, hp: 100, maxHp: 100, sp: 0, spMax: 0, flags: 0, anim: 1, vx: 1 });
    assert.equal(v.visFacing, 1, 'walking right before the push');
    v.slideTo(6.7, 12, { dur: 0.8, face: 'push' });   // pushed to the right, from its left
    assert.equal(v.visFacing, -1, 'turns to the pusher at once');
    v.sync({ x: 6.7, y: 12, hp: 100, maxHp: 100, sp: 0, spMax: 0, flags: 0, anim: 1, vx: 20 });
    step(v, v.slide.dur / 2);
    assert.equal(v.visFacing, -1, 'the sampled velocity does not flip it in flight');
    step(v, v.slide.dur);
    assert.equal(v.slide, null, 'lands');
    v.sync({ x: 6.8, y: 12, hp: 100, maxHp: 100, sp: 0, spMax: 0, flags: 0, anim: 1, vx: 1 });
    assert.equal(v.visFacing, 1, 'snapshot facing resumes after the slide');

    v.slideTo(5, 12, { dur: 0.6, face: 'keep' });       // pulled back to the left
    assert.equal(v.visFacing, 1, 'a pull keeps the facing');
    step(v, v.slide.dur / 2);
    assert.equal(v.visFacing, 1, 'in flight too');

    const w = await view(15);
    w.sync({ x: 5, y: 12, hp: 100, maxHp: 100, sp: 0, spMax: 0, flags: 0, anim: 1, vx: -1 });
    w.slideTo(5, 13.5, { dur: 0.6, face: 'push' });     // pushed straight down: no left / right part
    assert.equal(w.visFacing, -1, 'a push with no left / right part leaves it as it was');
  });

  test('a snapshot in flight does not teleport it (the slide owns the position until it lands)', async () => {
    const v = await view(7);
    v.slideTo(7.7, 12);
    const dur = v.slide.dur;
    for (let i = 0; i < 12; i++) v.update(dur / 40, cam(), 0);
    const mid = v.x;
    assert.ok(mid > 5.2 && mid < 7.6, `mid-flight (${mid})`);
    // the sim's snapshots already carry the destination (it displaced the enemy inside one call), so a plain sync
    // would snap the view there — the reported "no frames in between"
    v.sync({ x: 7.7, y: 12, hp: 100, maxHp: 100, sp: 0, spMax: 0, flags: 0, anim: 0 });
    assert.equal(v.x, mid, 'the snapshot does not move a sliding view');
    assert.equal(v.y, 12);
    step(v, dur);
    assert.equal(v.x, 7.7, 'and it still lands on the destination');
    // once landed, snapshots drive it again
    v.update(dur, cam(), 0);
    v.sync({ x: 6.4, y: 12, hp: 100, maxHp: 100, sp: 0, spMax: 0, flags: 0, anim: 0 });
    assert.equal(v.x, 6.4, 'a landed view follows the snapshot again');
  });

  test('a slippery floor (a smaller friction factor) slides longer and lands just the same', async () => {
    const dry = await view(2), ice = await view(3);
    dry.slideTo(7.7, 12);
    ice.slideTo(7.7, 12, { friction: 0.5 });
    assert.ok(ice.slide.dur > dry.slide.dur * 1.5, `ice ${ice.slide.dur} > dry ${dry.slide.dur}`);
    step(ice, ice.slide.dur * 1.05, 90);
    assert.equal(ice.x, 7.7, 'the destination is authoritative whatever the floor');
  });

  test('the slide takes the sim\'s 失衡 time: the fx `dur` (game s) at the playback rate — 0.8 s at 2× is 0.4 real s', async () => {
    const at2 = async (id) => {
      const ctx = fakeViewCtx(fake.P, { assets: store({ spine: true }), cam, animRate: () => 2 });
      const v = new UnitView(ctx, { id, side: 'enemy', kind: 'enemy', defId: 'enemy_1007_slime', x: 5, y: 12, maxHp: 100 }, {});
      await tick(); await tick();
      return v;
    };
    const push = await at2(11), pull = await at2(12), old = await at2(13);
    push.slideTo(6.7, 12, { dur: 0.8 });                    // a 受力等级 0 push (1.7 tiles, PRTS 位移时间 0.8 s)
    assert.ok(Math.abs(push.slide.dur - 0.4) < 1e-9, `${push.slide.dur}`);
    pull.slideTo(3, 12, { dur: 1 });                        // a pull's force window
    assert.ok(Math.abs(pull.slide.dur - 0.5) < 1e-9, `${pull.slide.dur}`);
    old.slideTo(6.7, 12);                                   // an fx without `dur` (an older recording): the fallback
    assert.ok(Math.abs(old.slide.dur - Math.min(0.45, Math.max(0.12, 0.14 * Math.sqrt(1.7)))) < 1e-9, `${old.slide.dur}`);
    step(push, push.slide.dur);
    assert.equal(push.x, 6.7, 'lands on the destination');
  });

  test('the duration follows √distance, not distance', async () => {
    const near = await view(4), far = await view(5);
    near.slideTo(6.2, 12); far.slideTo(10.5, 12);          // 1.2 vs 5.5 tiles
    assert.ok(far.slide.dur > near.slide.dur, `${far.slide.dur} > ${near.slide.dur}`);
    assert.ok(far.slide.dur / near.slide.dur < 2.6, 'sub-linear (∝ √d)');
  });

  test('a trivial move snaps, an unknown target is ignored; a unit that dies on the way lies where it was pushed', async () => {
    const v = await view(6);
    v.slideTo(5.01, 12);
    assert.equal(v.slide, null); assert.equal(v.x, 5.01, 'a sub-0.05 tile move is not a displacement');
    v.slideTo(NaN, 12);
    assert.equal(v.slide, null); assert.equal(v.x, 5.01);
    v.slideTo(7.7, 12);
    step(v, v.slide.dur / 3, 20);
    assert.ok(v.x > 5 && v.x < 7.7, `moving (${v.x})`);
    // the sim's displacement already put the body at the destination (a Weedy wall kill dies there): the corpse
    // finishes the slide and stays — PR #380 sent it back to where it stood, and the next snapshot then jumped it
    v.die();
    v.update(1, cam(), 0);
    v.update(0.1, cam(), 0);
    assert.equal(v.x, 7.7, 'the corpse lies where the push put it');
    assert.equal(v.slide, null);
    const dead = await view(11);
    dead.die();
    dead.slideTo(7.7, 12);
    assert.equal(dead.slide, null, 'a dead view does not start a slide');
    assert.equal(dead.x, 7.7, 'it is placed on the destination');
  });

  test('held until the snapshot with the destination is shown (`at`), then eased into the sampled position — the walk it resumes included — with no jump on landing', async () => {
    const v = await view(12);
    v.sync({ x: 5, y: 12, hp: 100, maxHp: 100, sp: 0, spMax: 0, flags: 0, anim: 1, vx: -0.8 }, 2.9);
    v.slideTo(7.7, 12, { at: 3 });              // app.js: the interval ending on the destination's snapshot is shown
    for (const [x, t] of [[5.9, 2.93], [6.8, 2.96]]) {   // the interpolator lerps there in the meantime
      v.sync({ x, y: 12, hp: 100, maxHp: 100, sp: 0, spMax: 0, flags: 0, anim: 1, vx: 27 }, t);
      v.update(1 / 60, cam(), 0);
      assert.equal(v.x, 5, `held where it stood at ${t}`);
    }
    // from the destination's snapshot on the sample anchors the slide, and the enemy walks back down its route
    let live = 7.7, prev = v.x, maxStep = 0, frames = 0;
    for (let t = 3; v.slide && frames < 120; t += 1 / 30, frames++) {
      v.sync({ x: live, y: 12, hp: 100, maxHp: 100, sp: 0, spMax: 0, flags: 0, anim: 1, vx: -0.8 }, t);
      v.update(1 / 60, cam(), 0);
      maxStep = Math.max(maxStep, Math.abs(v.x - prev)); prev = v.x;
      live -= 0.8 / 30;
    }
    assert.ok(frames >= 8, `a slide of ${frames} frames, not a jump`);
    assert.equal(v.slide, null);
    assert.ok(maxStep < 0.4, `no frame moves more than ${maxStep.toFixed(3)} tiles`);
    const landed = v.x;
    v.sync({ x: live, y: 12, hp: 100, maxHp: 100, sp: 0, spMax: 0, flags: 0, anim: 1, vx: -0.8 }, 3 + frames / 30);
    assert.ok(Math.abs(v.x - landed) < 0.05, `landed on the walking enemy (${landed.toFixed(3)} → ${v.x.toFixed(3)})`);
  });

  test('a slide whose destination snapshot never shows (the unit left the snapshots) goes to the fx\'s destination', async () => {
    const v = await view(13);
    v.slideTo(7.7, 12, { at: 3 });
    for (let i = 0; i < 24; i++) v.update(1 / 60, cam(), 0);
    assert.equal(v.x, 5, 'held while the snapshot may still come');
    for (let i = 0; i < 30; i++) v.update(1 / 60, cam(), 0);
    assert.equal(v.slide, null);
    assert.equal(v.x, 7.7, 'then slid to where the push put it');
    v.sync({ x: 6.1, y: 12, hp: 100, maxHp: 100, sp: 0, spMax: 0, flags: 0, anim: 1 }, 3.4);
    assert.equal(v.x, 6.1, 'snapshots drive it again');
  });
});

// the app.js frame order (render/app.js: processEvents takes the events ≤ renderT — a 'die' kills the view —, then
// syncBattle's look-ahead starts a slide for a `displace` fx still queued up to the next snapshot, then each sampled unit
// goes through syncView — a dying view takes only the position —, then update) run over a real battle: a pushed enemy is
// drawn sliding, not snapped, and one killed by the push lies where the sim put it
describe('a push through SnapshotBuffer and UnitView in the app.js frame order (PR #380)', () => {
  /**
   * A real battle: an enemy (`kind` 'route': on its route; 'summon': spawned mid-battle; 'flyer': a flying one) pushed
   * 1.7 tiles at 3 s, killed `killDelay` ticks later when `kill`. Returns the drawn x of every frame from renderT 2.8 to
   * 4.6, the sim's position right after the push and where the body lies (the sim's position at the kill).
   */
  async function pushed({ kill = false, killDelay = 0, kind = 'route' } = {}) {
    const { makeBattle, enemyRec } = await import('../helpers/battleHarness.js');
    const { SnapshotBuffer } = await import('../../public/js/render/interp.js');
    const { snapFrame } = await import('../../server/match/fields.js');
    const { syncView } = await import('../../public/js/render/units.js');
    const rec = enemyRec({ key: 'enemy_walker', hp: 1e6, speed: 0.8, ...(kind === 'flyer' ? { motion: 'FLY' } : {}) });
    const h = makeBattle({ defs: { enemies: { enemy_walker: rec } }, enemies: kind === 'summon' ? [] : [{ key: 'enemy_walker', time: 0, route: 0 }],
      content: 'none', autoFinish: false, timeLimit: 60 });
    const frames = [];
    let e = null, info = null, moved = 0, dest = null, since = -1, body = null;
    for (let i = 0; i < 30 * 7; i++) {
      h.b.step();   // the battle's own step: h.step() would drain the events into h.events
      if (kind === 'summon' && !e && h.b.time >= 1) e = h.b.spawnEnemy('enemy_walker', { pos: [10, 8] });   // (h.spawn drains too)
      e = e || h.enemy('enemy_walker');
      if (!moved && e && h.b.time >= 3) { moved = h.b.displace(e, { x: 1, y: 0 }, 1.7); dest = e.x; since = 0; }
      else if (since >= 0) since++;
      if (kill && since === killDelay) { h.b.kill(e, null); body = e.x; }
      if (i % 3 === 2) {
        const ev = h.b.drainEvents();
        info = info || ev.find((x) => x[0] === 'spawn' && e && x[1].id === e.id)?.[1];
        const s = h.b.snapshot();
        frames.push({ at: s.t / 2, snap: snapFrame('f', s), ev, gt: s.t });
      }
    }
    assert.ok(moved > 1, `the sim pushed it ${moved} tiles`);
    assert.equal(e.alive, !kill);
    const v = new UnitView(fakeViewCtx(fake.P, { cam }), info, {});
    const buf = new SnapshotBuffer(), sample = new Map(), xs = [];
    const start = (ev, at) => { if (ev[0] === 'fx' && ev[1] === 'displace' && ev[4]?.id === e.id) v.slideTo(Number(ev[2]), Number(ev[3]), at == null ? {} : { at }); };
    for (let f = 0, fi = 0; f < 60 * 4; f++) {
      const now = f / 60;
      for (; fi < frames.length && frames[fi].at <= now; fi++) { buf.push(frames[fi].snap, frames[fi].at); buf.pushEvents(frames[fi].ev, frames[fi].at, frames[fi].gt); }
      const renderT = buf.update(now);
      if (!Number.isFinite(renderT)) continue;
      for (const ev of buf.takeEvents(renderT, [])) { start(ev); if (ev[0] === 'die' && ev[1] === e.id && v.alive) v.die(); }
      const at = buf.nextSnapT(renderT);
      if (at > renderT) buf.forEachUpcoming(renderT, at, (ev) => start(ev, at));
      buf.sample(renderT, sample);
      if (sample.get(e.id)) syncView(v, sample.get(e.id), renderT);
      v.update(1 / 60, cam(), now);
      if (renderT > 2.8 && renderT < 4.6) xs.push(v.x);
    }
    return { xs, dest, body };
  }
  /** The largest frame-to-frame step, the frames moving, the slide's first frame and any step back after it. */
  const steps = (xs) => {
    let big = 0, moving = 0, back = false;
    const from = xs.findIndex((x, i) => i > 0 && x > xs[i - 1] + 0.01);   // the slide's first frame (it walked left before)
    for (let i = 1; i < xs.length; i++) {
      const d = xs[i] - xs[i - 1];
      big = Math.max(big, Math.abs(d)); if (Math.abs(d) > 0.02) moving++;
      if (from > 0 && i > from && d < -1e-9) back = true;
    }
    return { big, moving, from, back };
  };

  test('a 1.7-tile push is drawn over a dozen frames, every frame a step under 0.35 tiles', async () => {
    const { xs } = await pushed();
    const { big, moving } = steps(xs);
    assert.ok(moving >= 8, `${moving} frames show it moving (the bare interpolator: 3)`);
    assert.ok(big < 0.35, `largest step ${big.toFixed(3)} tiles (the bare interpolator: 0.58)`);
  });

  // a unit killed on the very step of its push: its 'die' comes due with the displace fx, so its view is dying before the
  // slide can anchor — and syncBattle gives a dying view only its position (syncView). The slide used to stay on hold,
  // be dropped after 0.5 s, past the 0.8 s DIE window, and leave the body on its pre-push tile (Grok's review of fb7-render)
  for (const [name, o] of [
    ['killed on the step of the push', { kind: 'route', killDelay: 0 }],
    ['a summoned enemy killed on the step of the push', { kind: 'summon', killDelay: 0 }],
    ['a flyer killed on the step of the push', { kind: 'flyer', killDelay: 0 }],
    ['killed 6 ticks after the push', { kind: 'route', killDelay: 6 }],
  ]) {
    test(`${name}: the body slides on to where the sim put it and stays there, no frame stepping 0.35 tiles`, async () => {
      const { xs, dest, body } = await pushed({ kill: true, ...o });
      const { big, moving, from, back } = steps(xs);
      if (!o.killDelay) assert.equal(body, dest, 'killed where the push put it');
      assert.ok(Math.abs(xs[xs.length - 1] - body) < 0.011, `lies at ${xs[xs.length - 1].toFixed(3)}, the sim's body at ${body.toFixed(3)}`);
      assert.ok(from > 0 && moving >= 8, `${moving} frames show it sliding`);
      assert.ok(big < 0.35, `largest step ${big.toFixed(3)} tiles`);
      // (killed later, it walked back down its route a little first: the body eases onto that)
      if (!o.killDelay) assert.ok(!back, 'never back towards where it stood');
    });
  }
});

// An enemy's death follows the client's Enemy.States.DeadState (docs/rules/render.md 「적의 쓰러짐」): without
// `_useSpecificDeadAnim` its Die clip is fitted into the engine's 1 s recycle delay under the dead colour tween (a third
// waiting, a third to black, a third to transparent), and a skeleton without a Die goes on with the clip it was playing;
// with the flag (data `recycle`) the clip plays at its own speed and the unit is recycled whole when it ends. A flyer
// keeps its lift until then. PR #380's longer death (the whole clip, then a 0.55 s fade) stays for the other units.
describe('an enemy dies as the client DeadState shows it (PR #380 superseded for enemies)', () => {
  test('a dying flyer keeps FLY_HOVER until it is recycled; a walker stays down', async () => {
    const { FLY_HOVER, UF } = { ...(await import('../../public/js/render/units.js')), ...(await import('../../shared/constants.js')) };
    const ctx = fakeViewCtx(fake.P, { cam });
    const fly = new UnitView(ctx, { id: 21, side: 'enemy', kind: 'enemy', defId: 'enemy_fly', motion: 'FLY', x: 5, y: 12, maxHp: 100 }, {});
    fly.sync({ x: 5, y: 12, hp: 100, maxHp: 100, sp: 0, spMax: 0, flags: UF.FLYING, anim: 1 }, 1);
    for (let i = 0; i < 120; i++) fly.update(1 / 60, cam(), 0);
    assert.ok(Math.abs(fly.hover - FLY_HOVER) < 1e-3, 'aloft while alive');
    fly.die();                                   // no flag: the engine's 1 s
    assert.ok(Math.abs(fly.dying - 1) < 1e-9, `recycled after 1 s (${fly.dying})`);
    for (let i = 0; i < 54; i++) fly.update(1 / 60, cam(), 0);
    assert.ok(Math.abs(fly.hover - FLY_HOVER) < 1e-3, `still aloft at 0.9 s (${fly.hover.toFixed(3)})`);
    for (let i = 0; i < 8; i++) fly.update(1 / 60, cam(), 0);
    assert.ok(fly.remove, 'recycled');
    const walker = new UnitView(ctx, { id: 22, side: 'enemy', kind: 'enemy', defId: 'enemy_walk', x: 5, y: 12, maxHp: 100 }, {});
    walker.die();
    walker.update(1 / 60, cam(), 0);
    assert.equal(walker.hover, 0);
  });

  test('without the flag a 7.97 s Die is fitted into 1 s under the colour tween; with it (data recycle) the clip plays whole and the unit leaves unfaded', async () => {
    const { DIE_CLIP_MAX, dieClipDur } = await import('../../public/js/render/units.js');
    const durs = Object.values(ASSETS.enemies).map((e) => dieClipDur(e && e.spine)).filter((d) => d > 0);
    assert.ok(durs.length > 200, `${durs.length} enemy Die clips`);
    const longest = Math.max(...durs);
    assert.ok(longest <= DIE_CLIP_MAX, `longest Die clip ${longest} s ≤ ${DIE_CLIP_MAX}`);
    const entry = { skel: '/s/q.skel', atlas: '/s/q.atlas', textures: ['/s/q.png'], anims: { idle: 'Idle', die: 'Die' }, animations: { Idle: 1, Die: longest } };
    const assets = { ...store({ spine: true }), spineEntry: () => entry, spine: { acquire: async () => ({ animations: [{ name: 'Idle', duration: 1 }, { name: 'Die', duration: longest }] }), release() {} } };
    const view = async (id, def) => {
      const v = new UnitView(fakeViewCtx(fake.P, { assets, cam, lookupDef: () => def }), { id, side: 'enemy', kind: 'enemy', defId: 'enemy_1521_dslily', x: 5, y: 12, maxHp: 100 }, {});
      await tick(); await tick();
      assert.ok(v.actor, 'the model is up');
      return v;
    };
    const plain = await view(23, null);
    plain.die();
    assert.ok(Math.abs(plain.dying - 1) < 1e-9, `the engine's 1 s (${plain.dying})`);
    assert.equal(plain.actor.current, 'Die');
    assert.ok(Math.abs(plain.actor.spine.state.tracks[0].timeScale - longest) < 1e-6, 'the clip at clip ÷ 1 s');
    for (let i = 0; i < 18; i++) plain.update(1 / 60, cam(), 0);   // 0.3 s: still waiting
    assert.ok(plain.alpha > 0.99 && plain.actor.spine.tint === 0xffffff, `untouched in the first third (${plain.alpha}, ${plain.actor.spine.tint.toString(16)})`);
    for (let i = 0; i < 21; i++) plain.update(1 / 60, cam(), 0);   // 0.65 s: nearly black, the alpha untouched
    assert.ok(plain.actor.spine.tint < 0x101010 && plain.alpha > 0.99, `black at the end of the second third (${plain.actor.spine.tint.toString(16)}, ${plain.alpha})`);
    for (let i = 0; i < 18; i++) plain.update(1 / 60, cam(), 0);   // 0.95 s
    assert.ok(plain.alpha < 0.05 && !plain.remove, `nearly transparent (${plain.alpha})`);
    for (let i = 0; i < 4; i++) plain.update(1 / 60, cam(), 0);
    assert.ok(plain.remove, 'recycled after 1 s');
    const flagged = await view(24, { recycle: longest });
    flagged.die();
    assert.ok(Math.abs(flagged.dying - longest) < 1e-9, `its clip's length (${flagged.dying})`);
    assert.equal(flagged.actor.spine.state.tracks[0].timeScale, 1);
    const frames = Math.floor(longest * 60) - 6;   // 0.1 s before it ends
    for (let i = 0; i < frames; i++) flagged.update(1 / 60, cam(), 0);
    assert.ok(!flagged.remove && flagged.alpha > 0.99 && flagged.actor.spine.tint === 0xffffff, `whole until it is recycled (${flagged.alpha})`);
    for (let i = 0; i < 12; i++) flagged.update(1 / 60, cam(), 0);
    assert.ok(flagged.remove, 'recycled as the clip ends');
  });

  test('an enemy without a Die clip goes on with the clip it was playing (no idle pose held)', async () => {
    const entry = { skel: '/s/m.skel', atlas: '/s/m.atlas', textures: ['/s/m.png'], anims: { idle: 'Idle', move: { loop: 'Move' } }, animations: { Idle: 1, Move: 0.8 } };
    const assets = { ...store({ spine: true }), spineEntry: () => entry, spine: { acquire: async () => ({ animations: [{ name: 'Idle', duration: 1 }, { name: 'Move', duration: 0.8 }] }), release() {} } };
    const v = new UnitView(fakeViewCtx(fake.P, { assets, cam }), { id: 25, side: 'enemy', kind: 'enemy', defId: 'enemy_1202_msfzhi_2', x: 5, y: 12, maxHp: 100 }, {});
    await tick(); await tick();
    assert.ok(v.actor, 'the model is up');
    v.actor._play('Move', true);
    v.die();
    const e = v.actor.spine.state.tracks[0];
    assert.equal(v.actor.current, 'Move');
    assert.ok(e && e.loop && e.timeScale === 1, 'the walk loop goes on');
    assert.ok(Math.abs(v.dying - 1) < 1e-9, `recycled after the engine's 1 s under the tween (${v.dying})`);
  });

  test('… but one that dies in its attack is back on its idle clip: the cut attack plays its `_endAnimKey`', async () => {
    const entry = { skel: '/s/n.skel', atlas: '/s/n.atlas', textures: ['/s/n.png'], anims: { idle: 'Idle', attack: { loop: 'Attack' } }, animations: { Idle: 1, Attack: 1.2 } };
    const assets = { ...store({ spine: true }), spineEntry: () => entry, spine: { acquire: async () => ({ animations: [{ name: 'Idle', duration: 1 }, { name: 'Attack', duration: 1.2 }] }), release() {} } };
    const v = new UnitView(fakeViewCtx(fake.P, { assets, cam }), { id: 26, side: 'enemy', kind: 'enemy', defId: 'enemy_10001_trslim', x: 5, y: 12, maxHp: 100 }, {});
    await tick(); await tick();
    assert.ok(v.actor.swing(0.5), 'it swings');
    assert.equal(v.actor.current, 'Attack');
    v.die();
    assert.equal(v.actor.current, 'Idle');
    assert.ok(v.actor.spine.state.tracks[0].loop, 'the idle loop, under the dead colour tween');
  });
});

// PR #275 (@xcdoge): 猎狗pro ships Move_Loop 0.80 s next to Run_Loop 0.53 s and its moveSpeed is 1.9, so a fast enemy
// walks on its model's own Run cycle (anims.run) while a standard one keeps Move. (Upstream's `cast` slot is not ported.)
describe('a fast enemy walks on its Run cycle (PR #275)', () => {
  const entry = {
    skel: '/s/x.skel', atlas: '/s/x.atlas', textures: ['/s/x.png'],
    anims: {
      idle: 'Idle', deploy: 'Idle', die: 'Die', attack: null,
      move: { begin: 'Move_Begin', loop: 'Move_Loop', end: 'Move_End' },
      run: { begin: 'Run_Begin', loop: 'Run_Loop', end: 'Run_End' },
      skill: { begin: null, loop: 'Skill_01', end: null, index: 0, idle: null },
    },
    animations: { Idle: 1, Die: 0.67, Move_Begin: 0.17, Move_Loop: 0.8, Move_End: 0.17, Run_Begin: 0.17, Run_Loop: 0.53, Run_End: 0.17, Skill_01: 1 },
  };
  const assets = {
    picture: () => null, image: async () => null, spineEntry: () => entry,
    spine: { acquire: async () => ({ animations: Object.keys(entry.animations).map((name) => ({ name })) }), release() {} },
  };
  const enemyView = async (id, speed, side = 'enemy') => {
    const ctx = fakeViewCtx(fake.P, { assets, cam, lookupDef: () => ({ stats: { moveSpeed: speed } }) });
    const v = new UnitView(ctx, { id, side, kind: side === 'enemy' ? 'enemy' : 'op', defId: 'enemy_1000_gopro_2', x: 5, y: 12, maxHp: 100 }, {});
    await tick(); await tick();
    assert.ok(v.actor, 'spine actor built');
    return v;
  };

  test('moveSpeed 1.9 moves on Run, 1 on Move; a form in force keeps over the Run cycle', async () => {
    const hound = await enemyView(1, 1.9);
    assert.equal(hound.actor.roles.move.loop, 'Run_Loop');
    const slug = await enemyView(2, 1);
    assert.equal(slug.actor.roles.move.loop, 'Move_Loop');
    // the MOVE anim code plays it
    hound.sync({ x: 5, y: 12, hp: 100, maxHp: 100, sp: 0, spMax: 0, flags: 0, anim: 1, vx: 0.5 }, 1);
    for (let i = 0; i < 20; i++) hound.update(1 / 60, cam(), i / 60);
    assert.match(String(hound.actor.current), /^Run/, `playing ${hound.actor.current}`);
    hound.actor.setForm({ idle: 'Skill_01' });
    hound.actor.setRunMode(false);
    assert.equal(hound.actor.roles.move.loop, 'Move_Loop');
    assert.equal(hound.actor.roles.idle, 'Skill_01', 'the form in force survives the Run switch');
  });
});
