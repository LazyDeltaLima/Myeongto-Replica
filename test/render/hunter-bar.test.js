// A 猎手's rounds beside it (docs/rules/ui.md 「사냥꾼의 탄 막대」): the client's hunter_bullet_bar_plugin (UIFollowHunterBulletSlider,
// HunterBulletBarPluginTalent). The sim lists them in b.snap `hunt` (server/sim/local-hud.js hunterRounds), interp hands them to
// the view, render/hud-bars.js HunterBar draws them. bulletCells is the shader's block rule, shared with the ammo bars.
import { test, describe, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { installFakePixi, fakeViewCtx } from './fakepixi.js';
import { presetCamera } from '../../public/js/render/projection.js';
import { hudLists } from '../../server/sim/local-hud.js';
import { normalizeSnapshot } from '../../public/js/render/interp.js';
import { makeBattle } from '../helpers/battleHarness.js';
import { NO_DATA, withPlayingLayer } from '../helpers/fxDryLayer.js';

let fake, UnitView, HB;
before(async () => {
  fake = installFakePixi();
  ({ UnitView } = await import('../../public/js/render/units.js'));
  HB = await import('../../public/js/render/hud-bars.js');
});
after(() => fake.restore());

const near = (a, b, m, e = 1e-6) => assert.ok(Math.abs(a - b) < e, `${m}: ${a} ≠ ${b}`);
const PIECE = 'chess_char_3_11_a';   // 雪猎
const rounds = (snap, id) => (snap.hunt || []).find((e) => e[0] === id) ?? null;

describe('bulletCells (UIBulletBar.ShowBulletCount and its shader)', () => {
  test('the last block ends at the bar\'s end, the gap grows with the bullets, one bullet and 40 have none', () => {
    for (const [n, g] of [[2, 0.06], [6, 0.09], [7, 0.06], [8, 0.09], [5, 0.04]]) {
      const c = HB.bulletCells(n, g);
      near((n - 1) * c.pitch + c.size, 1, `${n} bullets fill the bar`);
      near((c.pitch - c.size) / c.pitch, (n / 5 + 1) * g, `${n} bullets: the gap`);
    }
    assert.equal(HB.bulletCells(1, 0.06).size, 1);
    near(HB.bulletCells(40, 0.06).size, 1 / 40, 'no gap from 40');
    // official 1920×1080 captures: 7 bullets 16–17 px blocks 2 px apart, 19 ~4.5 px; 猎手 2 of 6: 6 px at a 7.5 px pitch
    near(HB.bulletCells(7, 0.06).size * 125, 15.6, '7 bullets', 0.1);
    near(HB.bulletCells(19, 0.06).size * 125, 4.4, '19 bullets', 0.1);
    near(HB.bulletCells(6, 0.09).pitch * 45.02 * 0.965, 7.49, '6 rounds: pitch', 0.01);
  });
});

describe('sim: b.snap `hunt`', () => {
  test('雪猎 shows her rounds once her born state is over, as they are spent and reloaded', () => {
    const h = makeBattle({ seed: 3, timeLimit: 90, flags: { bornTime: 1 }, units: [{ chessId: PIECE, row: 9, col: 4, uid: 1 }], enemies: [{ key: 'enemy_1007_slime', time: 3, route: 0, count: 60, interval: 1 }] });
    const u = h.battle.allyUnits.find((x) => x.kind === 'op');
    const max = u.profile.ammoMax, seen = new Set();
    let born = false;
    h.runUntil(() => {
      const s = h.battle.snapshot(), r = rounds(s, u.id);
      if (u.alive && u.deployed && h.battle.time < u.bornUntil - 1e-6) { born = true; assert.equal(r, null, 'none in the born state'); }
      if (r) { assert.deepEqual(r.slice(1), [u.trait.ammo, max]); seen.add(r[1]); }
      return seen.size >= 3;
    }, 80);
    assert.ok(born && seen.has(max) && seen.size >= 3, `the counts seen: ${[...seen]}`);
  });
  test('not while an ammo skill runs, and only a 猎手', () => {
    const u = { id: 1, alive: true, deployed: true, side: 'ally', buffs: [], trait: { reload: {}, ammo: 2 }, profile: { ammoMax: 6 }, bornUntil: 1, skill: null };
    assert.deepEqual(hudLists([u], 1).hunt, [[1, 2, 6]]);
    assert.equal(hudLists([u], 0.9).hunt, undefined);
    assert.equal(hudLists([{ ...u, skill: { kind: 'ammo', active: true, ammoLeft: 1, ammoMax: 1 } }], 2).hunt, undefined);
    assert.equal(hudLists([{ ...u, trait: {} }], 2).hunt, undefined);
  });
});

describe('view: HunterBar', () => {
  test('snapshot → view: the frame beside the unit, the rounds from the bottom up, faded in over 0.2 s', () => {
    const snap = (t, hunt) => ({ t: 'b.snap', gt: t, units: [[1, 4, 9, 100, 100, 0, 10, 0, 0]], hunt });
    assert.deepEqual(normalizeSnapshot(snap(1, [[1, 2, 6]])).units.get(1).hunt, [2, 6]);
    const VP = { width: 1920, height: 1080 };
    const v = new UnitView(fakeViewCtx(fake.P, { assets: null, cam: () => presetCamera('normal', VP), viewport: () => VP }), { id: 1, defId: PIECE, kind: 'op', side: 'ally', x: 4, y: 9, maxHp: 100 }, {});
    const cam = presetCamera('normal', VP);
    const s = (hunt) => ({ x: 4, y: 9, vx: 0, vy: 0, hp: 100, maxHp: 100, sp: 0, spMax: 10, flags: 0, anim: 0, hunt });
    v.sync(s(null), 0); v.update(0.1, cam, 0);
    assert.equal(v.lpHunter, null, 'no rounds, no bar made');
    v.sync(s([2, 6]), 0); v.update(0.1, cam, 0);
    const bar = v.lpHunter;
    near(bar.root.alpha, 0.75, 'half way in (OutQuad)');
    v.update(0.1, cam, 0);
    near(bar.root.alpha, 1, 'in after 0.2 s');
    const cx = v.hudPt.x + 52.9, cy = v.hudPt.y - v.hudAnchor + 6.7;
    near(bar.bg.position.x, cx, 'x', 1e-3); near(bar.bg.position.y, cy, 'y', 1e-3);
    near(bar.bg.width, 22.1, 'w'); near(bar.bg.height, 52.38, 'h');
    const shown = bar.blocks.filter((b) => b.visible);
    assert.equal(shown.length, 2);
    near(shown[0].position.y + shown[0].height / 2, cy + 45.02 / 2, 'the first stands on the bar\'s bottom', 1e-3);
    assert.ok(shown[1].position.y < shown[0].position.y, 'the next above it');
    v.sync(s([1, 6]), 0); v.update(0.01, cam, 0);
    assert.equal(bar.blocks.filter((b) => b.visible).length, 1);
    v.sync(s(null), 0); v.update(0.1, cam, 0);
    assert.ok(bar.root.visible && bar.root.alpha < 1, 'fading out');
    v.update(0.11, cam, 0);
    assert.equal(bar.root.visible, false);
    assert.equal(bar.at.on, false);
  });
  test('the last round going in plays common_hunter_bullet_01 on the plugin\'s root — not each round, nor a bar that comes up full', () => {
    const VP = { width: 1920, height: 1080 }, played = [];
    const ctx = fakeViewCtx(fake.P, { assets: null, cam: () => presetCamera('normal', VP), viewport: () => VP });
    ctx.hudFx = (...a) => played.push(a);
    const v = new UnitView(ctx, { id: 1, defId: PIECE, kind: 'op', side: 'ally', x: 4, y: 9, maxHp: 100 }, {});
    const cam = presetCamera('normal', VP);
    const see = (hunt) => { v.sync({ x: 4, y: 9, vx: 0, vy: 0, hp: 100, maxHp: 100, sp: 0, spMax: 10, flags: 0, anim: 0, hunt }, 0); v.update(0.1, cam, 0); return played.length; };
    assert.equal(see([6, 6]), 0, 'deployed full');
    assert.equal(see([4, 6]), 0);
    assert.equal(see([5, 6]), 0, 'a round that is not the last');
    assert.equal(see([6, 6]), 1, 'the last one');
    assert.equal(see([6, 6]), 1, 'once');
    see([5, 6]); see(null); see(null);
    assert.equal(see([6, 6]), 1, 'filled while the bar was away (an ammo skill)');
    const [bundle, name, at, owner] = played[0];
    assert.deepEqual([bundle, name, owner], ['snhunt', 'common_hunter_bullet_01', 1]);
    near(at.x, v.hudPt.x + 56.5, 'x', 1e-3); near(at.y, v.hudPt.y - v.hudAnchor, 'y', 1e-3);
  });
});

describe('fxgame playHud', () => {
  test('the prefab stands at its place on the HUD in UI camera units, follows it, and ends with its owner', { skip: NO_DATA }, async () => {
    await withPlayingLayer(async ({ layer, unit, frame, loads, shown }) => {
      const views = new Map([[1, unit(1, 'ally', 'char_4211_snhunt')]]), at = { x: 640, y: 300, on: true };
      const mine = () => shown().filter((o) => o.name === 'common_hunter_bullet_01');
      const play = async () => { layer.playHud('snhunt', 'common_hunter_bullet_01', at, 1); await loads(); frame(); };
      await play();
      assert.equal(mine().length, 1);
      near(mine()[0].x, 6.4, 'x: 100 px a unit'); near(mine()[0].y, -3, 'y down the screen');
      at.x = 700; frame();
      near(mine()[0].x, 7, 'follows');
      frame(4);
      assert.equal(mine().length, 0, 'ends by itself');
      await play();
      layer.onEvent(['die', 1], views); frame(0.1);
      assert.equal(mine().length, 0, 'gone with its owner');
    });
  });
});
