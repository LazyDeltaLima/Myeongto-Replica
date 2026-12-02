// Official theme prefabs (ui/prefab/, hand-ported from upstream v0.4.0 + 6870c725b): the Unity layout rules, clip poses,
// status drivers, keyframe thinning and the 规程 HUD bindings on synthetic prefabs; then the 乌萨斯齐心团 extract
// (local, skipped without it): every field the drawn prefabs carry is known to the renderer, the HUD lays out, the
// theme's colours are the official table's. docs/rules/ui.md 「우르수스 단결단 테마 HUD」.
import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { layoutPrefab, applySliders, scriptRef } from '../../public/js/ui/prefab/layout.js';
import { createPose, evalKeys, evalVecKeys, clipTime, resolvePath, clipPose, applyStatuses } from '../../public/js/ui/prefab/anim.js';
import { buildPose, imageStyle, makePack, indexIds, effectStyle, effectScroll, effectImageStyle, maskStyle, prefabPackUrl, layoutRelay, holderParticles, particleStarts, enteredClips, carryStarts } from '../../public/js/ui/prefab/view.js';
import { hudStatus, hudBinds, countdownStatus, cornerOffset, staticText, themeBondBacks, seatThemes } from '../../public/js/ui/prefab/hud.js';
import { sampleClip, nodeKeyframes, keptFrames, KEYFRAME_TOLERANCE, resizesLikeScale, relaidNodes, runClips } from '../../public/js/ui/prefab/player.js';
import { clipPeak, scriptAnim, bannerText, packBanners } from '../../public/js/ui/prefab/banners.js';
import { OFFICIAL_THEMES, matchTheme, themeAssetUrl, unknownPrefabFields, DRAWN_PREFABS, packSlot } from '../../public/js/ui/prefab/theme.js';
import { tintFilter, tintSteps } from '../../public/js/ui/prefab/color.js';
import { sanitizeSettings, DEFAULT_SETTINGS } from '../../public/js/ui/gameLogic/settings.js';
import { pauseAvailable } from '../../public/js/ui/matchStatus.js';
import { PauseButton } from '../../public/js/ui/hud.js';
import { PHASE } from '../../shared/constants.js';

const R = (size, pos = [0, 0], extra = {}) => ({ anchors: { min: [0.5, 0.5], max: [0.5, 0.5] }, pivot: [0.5, 0.5], sizeDelta: size, anchoredPosition: pos, ...extra });
/** child box by name, depth-first */
function boxOf(box, name) {
  if (box.node.name === name) return box;
  for (const c of box.children) {
    const hit = boxOf(c, name);
    if (hit) return hit;
  }
  return null;
}
const measure = (text, node) => ({ w: String(text).length * (node.text?.fontSize || 10), h: 12 });

describe('Unity RectTransform', () => {
  test('a centred child sits at its anchored position; a stretched one follows the parent; pivot moves the box', () => {
    const root = {
      name: 'root', rect: R([200, 100]),
      children: [
        { name: 'mid', rect: R([20, 10], [30, -10]) },
        { name: 'fill', rect: { anchors: { min: [0, 0], max: [1, 1] }, pivot: [0.5, 0.5], sizeDelta: [-20, -10], anchoredPosition: [0, 0] } },
        { name: 'left', rect: { anchors: { min: [0, 0.5], max: [0, 0.5] }, pivot: [0, 0.5], sizeDelta: [40, 20], anchoredPosition: [5, 0] } },
      ],
    };
    const { box } = layoutPrefab(root);
    const mid = boxOf(box, 'mid');
    // parent 200×100: centre (100, 50) top-left based; +30 right, −10 (up in Unity) is down 10 here
    assert.deepEqual([mid.left, mid.top, mid.w, mid.h], [120, 55, 20, 10]);
    const fill = boxOf(box, 'fill');
    assert.deepEqual([fill.left, fill.top, fill.w, fill.h], [10, 5, 180, 90]);
    const left = boxOf(box, 'left');
    assert.deepEqual([left.left, left.top, left.w, left.h], [5, 40, 40, 20]);
  });

  test('a horizontal layout group under a preferred-size fitter: texts, a LayoutElement, spacing, an ignored child', () => {
    const root = {
      name: 'row', rect: R([0, 30]), layout: { axis: 'h', align: 4, spacing: 2, control: [1, 0], expand: [0, 0] }, fit: [2, 0],
      children: [
        { name: 'title', rect: { anchors: { min: [0, 0], max: [0, 0] }, pivot: [0.5, 0.5], sizeDelta: [0, 16], anchoredPosition: [0, 0] }, text: { fontSize: 10, text: 'ab' } },
        { name: 'num', rect: { anchors: { min: [0, 0], max: [0, 0] }, pivot: [0.5, 0.5], sizeDelta: [0, 20], anchoredPosition: [0, 0] }, element: { min: [40, -1], pref: [40, -1] } },
        { name: 'shadow', rect: { anchors: { min: [0, 0], max: [1, 1] }, pivot: [0.5, 0.5], sizeDelta: [10, 0], anchoredPosition: [0, 0] }, element: { ignore: 1 } },
      ],
    };
    const { box } = layoutPrefab(root, { measure });
    assert.equal(box.w, 20 + 2 + 40, 'preferred width = 20 (text) + spacing + 40 (LayoutElement)');
    const title = boxOf(box, 'title');
    const num = boxOf(box, 'num');
    assert.deepEqual([title.left, title.w], [0, 20]);
    assert.deepEqual([num.left, num.w], [22, 40]);
    // the cross axis is not controlled: own heights, middle aligned in the 30-unit row
    assert.deepEqual([title.top, title.h, num.top, num.h], [7, 16, 5, 20]);
    const shadow = boxOf(box, 'shadow');
    assert.deepEqual([shadow.left, shadow.w], [-5, 72], 'the ignored child stretches over the fitted row by its own anchors');
  });

  test('a group that does not control widths keeps each child\'s width and centres the run', () => {
    const root = {
      name: 'g', rect: R([100, 20]), layout: { axis: 'h', align: 4, spacing: 0, control: [0, 0], expand: [0, 0] },
      children: [{ name: 'a', rect: R([10, 10]) }, { name: 'b', rect: R([30, 10]) }],
    };
    const { box } = layoutPrefab(root);
    assert.deepEqual([boxOf(box, 'a').left, boxOf(box, 'b').left], [30, 40]);
  });

  test('a slider value moves its fill\'s anchors (left to right, and bottom to top)', () => {
    const root = {
      name: 's', id: 1, rect: R([100, 10]), slider: { dir: 0, min: 0, max: 1, value: 1, fill: 2 },
      children: [{ name: 'fill', id: 2, rect: { anchors: { min: [0, 0], max: [1, 1] }, pivot: [0.5, 0.5], sizeDelta: [0, 0], anchoredPosition: [0, 0] } }],
    };
    const pose = applySliders(root, new Map([[1, 0.25]]), createPose());
    const { box } = layoutPrefab(root, { pose });
    assert.deepEqual([boxOf(box, 'fill').left, boxOf(box, 'fill').w], [0, 25]);
    root.slider.dir = 2;
    const up = layoutPrefab(root, { pose: applySliders(root, new Map([[1, 0.5]]), createPose()) }).box;
    assert.deepEqual([boxOf(up, 'fill').top, boxOf(up, 'fill').h], [5, 5]);
  });
});

describe('legacy clips', () => {
  test('Hermite between keys, an infinite slope holds, vectors evaluate per axis', () => {
    const keys = [[0, 0, 0, 0], [1, 1, 0, 0]];
    assert.equal(evalKeys(keys, 0.5), 0.5, 'flat tangents: the smoothstep midpoint');
    assert.equal(evalKeys(keys, 2), 1);
    assert.equal(evalKeys([[0, 0, 0, 1e9], [1, 1, 1e9, 0]], 0.99), 0, 'a step holds the left value');
    assert.deepEqual(evalVecKeys([[0, [0, 2], [0, 0], [0, 0]], [2, [2, 4], [0, 0], [0, 0]]], 1), [1, 3]);
  });

  test('wrap modes: loop, ping-pong, clamp', () => {
    assert.equal(clipTime({ len: 2, wrap: 2 }, 5), 1);
    assert.equal(clipTime({ len: 2, wrap: 4 }, 3), 1);
    assert.equal(clipTime({ len: 2, wrap: 0 }, 5), 2);
  });

  test('a clip pose reaches nodes by path and sets alpha, colour, position, scale and rotation', () => {
    const root = { name: 'w', children: [{ name: 'a', children: [{ name: 'b' }] }] };
    const b = resolvePath(root, 'a/b');
    assert.equal(b?.name, 'b');
    assert.equal(resolvePath(root, 'a/x'), null);
    const clip = {
      len: 1, wrap: 0, curves: [
        ['a', 'alpha', [[0, 0, 0, 0], [1, 1, 0, 0]]],
        ['a/b', 'img.a', [[0, 1, 0, 0], [1, 0.5, 0, 0]]],
        ['a/b', 'ay', [[0, 0, 0, 0], [1, -7, 0, 0]]],
        ['a', 'scale', [[0, [1, 1, 1], [0, 0, 0], [0, 0, 0]], [1, [0.5, 0.5, 1], [0, 0, 0], [0, 0, 0]]]],
        ['a', 'rot', [[0, [0, 0, 0, 1], [0, 0, 0, 0], [0, 0, 0, 0]], [1, [0, 0, Math.SQRT1_2, Math.SQRT1_2], [0, 0, 0, 0], [0, 0, 0, 0]]]],
      ],
    };
    const pose = clipPose(clip, root, 1, createPose());
    const a = root.children[0];
    assert.equal(pose.alpha.get(a), 1);
    assert.deepEqual(pose.color.get(b), { a: 0.5 });
    assert.deepEqual(pose.pos.get(b), [null, -7]);
    assert.deepEqual(pose.scale.get(a), [0.5, 0.5]);
    assert.ok(Math.abs(pose.rot.get(a) - 90) < 1e-6);
  });

  test('a status sets nodes active, then its clip ends; a switch clip shown backwards is at its start', () => {
    const root = {
      name: 'hud', id: 1,
      status: [
        { name: 'on', ops: [{ t: 2, anim: { clip: 'sw', on: 1 } }, { t: 1, node: 2, on: 1 }] },
        { name: 'off', ops: [{ t: 3, anim: { clip: 'sw', on: 1 } }] },
        { name: 'show', ops: [{ t: 3, anim: { clip: 'sw', on: 1 }, show: 1 }] },
      ],
      children: [{ name: 'panel', id: 2, active: false }, { name: 'glow', alpha: 0 }],
    };
    const clips = { sw: { len: 1, wrap: 0, curves: [['glow', 'alpha', [[0, 0, 0, 0], [1, 1, 0, 0]]]] } };
    const ids = indexIds(root);
    const on = createPose();
    applyStatuses(root, clips, ['on'], on, (id) => ids.get(id) || null);
    assert.equal(on.active.get(root.children[0]), true);
    assert.equal(on.alpha.get(root.children[1]), 1);
    const off = createPose();
    applyStatuses(root, clips, ['off'], off, (id) => ids.get(id) || null);
    assert.equal(off.alpha.get(root.children[1]), 0);
    const show = createPose();
    applyStatuses(root, clips, ['show'], show, (id) => ids.get(id) || null);
    assert.equal(show.alpha.get(root.children[1]), 1);
  });
});

describe('image layers', () => {
  const sprite = (name, file) => (name ? `/s/${file || name}` : '');
  test('a white sprite stretches; a coloured one is tinted through its own mask; sliced keeps its borders', () => {
    const plain = imageStyle({ type: 'simple', color: '#FFFFFF', sprite: 'a', w: 10, h: 10 }, sprite);
    assert.equal(plain.backgroundImage, 'url("/s/a")');
    assert.equal(plain.WebkitMaskImage, undefined);
    const tinted = imageStyle({ type: 'simple', color: '#FF000080', sprite: 'a' }, sprite);
    assert.equal(tinted.backgroundColor, 'rgb(255 0 0)');
    assert.equal(tinted.WebkitMaskImage, 'url("/s/a")');
    assert.equal(tinted.opacity, '0.502');
    const sliced = imageStyle({ type: 'sliced', color: '#FFFFFF', sprite: 'f', slice: [4, 6, 4, 6], ppu: 2 }, sprite);
    assert.equal(sliced.borderImage, 'url("/s/f") 4 6 4 6 fill / 0.02rem 0.03rem 0.02rem 0.03rem stretch');
    const own = imageStyle({ type: 'simple', color: '#FFFFFF', sprite: 'img_tv', file: 'sprites/img_tv_3.webp' }, sprite);
    assert.equal(own.backgroundImage, 'url("/s/sprites/img_tv_3.webp")', 'same-name sprites: the node\'s own file');
  });

  test('left out: an external sprite, a sprite-less Image with a shader material, a zero alpha; a plain one is a colour quad', () => {
    assert.equal(imageStyle({ type: 'simple', color: '#FFFFFF', sprite: null, external: true }, sprite), null);
    assert.equal(imageStyle({ type: 'simple', color: '#FFFFFF80', sprite: null, material: { name: 'wireline_red', fx: 1 } }, sprite), null);
    assert.equal(imageStyle({ type: 'simple', color: '#FF000000', sprite: 'a' }, sprite), null);
    assert.equal(imageStyle({ type: 'simple', color: '#DB3F67', sprite: null }, sprite).backgroundColor, 'rgb(219 63 103)');
    assert.equal(imageStyle({ type: 'simple', color: '#FFFFFF', sprite: 'g', material: { name: 'm_add' } }, sprite).mixBlendMode, 'screen');
  });
});

describe('effect materials', () => {
  test('a sprite-less Image with the effect shader: base × colour × tint through the base (and mask) alpha, blended like light', () => {
    const texture = (n) => `/t/${n}`;
    const img = { type: 'simple', color: '#FFFFFF80', sprite: null, material: { name: 'wireline_red', fx: 1, base: 'wireline_solid', tint: '#DE1E4D', mask: 'm' } };
    const st = effectStyle(img, null, texture);
    assert.equal(st.backgroundColor, 'rgb(222 30 77)');
    assert.equal(st.maskImage, 'url("/t/wireline_solid"), url("/t/m")');
    assert.equal(st.maskComposite, 'intersect');
    assert.equal(st.mixBlendMode, 'screen');
    assert.equal(st.opacity, '0.502');
    assert.deepEqual(imageStyle(img, () => '', null, null, texture), st, 'imageStyle hands the effect material over');
    assert.equal(imageStyle(img, () => ''), null, 'without textures it stays undrawn');
  });

  test('the base texture\'s UV scroll is a mask-position loop of one tile', () => {
    const sc = effectScroll({ base: 'f', speed: [-1, 0], tile: [0.6, 1] }, { w: 30, h: 20 });
    assert.equal(sc.animation, `${sc.name} 1s linear infinite`);
    assert.match(sc.body, /to \{ -webkit-mask-position: 0\.5rem 0rem; mask-position: 0\.5rem 0rem; \}/, 'u −1 a second moves one 50-unit tile right');
    assert.equal(effectScroll({ base: 'f' }, { w: 30, h: 20 }), null);
  });
});

/** A small group_hud with the official controller fields. */
function miniHud() {
  return {
    name: 'group_hud', id: 1, rect: R([510, 68]),
    scripts: [
      { refs: { _statusDriver: 1, _restPanel: 6, _normalPanel: 7, _helpPanel: 12, _bossPanel: 13 } },
      { refs: { _roundText: 2, _playerHpText: 3, _loseHpGrp: 4, _lostHpText: 5 } },
    ],
    status: [{ name: 'hud_rest_settled', ops: [{ t: 1, node: 6, on: 1 }, { t: 1, node: 7, on: 0 }] }],
    children: [
      { name: 'text_num', id: 2, rect: R([30, 25]), text: { fontSize: 20 } },
      { name: 'text_hp', id: 3, rect: R([30, 25]), text: { fontSize: 20 } },
      { name: 'root_lost_hp', id: 4, rect: R([60, 40]), alpha: 1, children: [{ name: 'text_lost', id: 5, rect: R([30, 18]), text: { fontSize: 19 } }] },
      { name: 'group_rest', id: 6, active: false, rect: R([157, 45]) },
      {
        name: 'group_battle', id: 7, active: false, rect: R([157, 45]),
        scripts: [{ refs: { _enemyCurCountText: 8, _enemyTotalCountText: 9, _lostEnemyGrp: 10, _lostEnemyText: 11 } }],
        children: [
          { name: 'text_current', id: 8, rect: R([11, 34]), text: { fontSize: 18 } },
          { name: 'text_total', id: 9, rect: R([11, 34]), text: { fontSize: 18 } },
          { name: 'tag_miss', id: 10, rect: R([80, 28]), children: [{ name: 'text_num', id: 11, rect: R([24, 18]), text: { fontSize: 15 } }] },
        ],
      },
      { name: 'group_coop', id: 12, active: false, rect: R([157, 45]) },
      {
        name: 'group_boss', id: 13, active: false, rect: R([482, 56]),
        scripts: [{ refs: { _bossHpSlider: 14, _enemyCurCountText: 15, _enemyTotalCountText: 16 } }],
        children: [
          { name: 'hp_slider', id: 14, rect: R([190, 11]), slider: { dir: 0, min: 0, max: 1, value: 1, fill: 17 },
            children: [{ name: 'Fill', id: 17, rect: { anchors: { min: [0, 0], max: [1, 1] }, pivot: [0.5, 0.5], sizeDelta: [0, 0], anchoredPosition: [0, 0] }, image: { type: 'simple', color: '#DB3F67', sprite: null } }] },
          { name: 'text_current', id: 15, rect: R([10, 34]), text: { fontSize: 17 } },
          { name: 'text_total', id: 16, rect: R([20, 34]), text: { fontSize: 17 } },
        ],
      },
    ],
  };
}

describe('规程 HUD bindings', () => {
  test('the mid-screen status follows the phase', () => {
    assert.equal(hudStatus('PREP', null), 'hud_rest_settled');
    assert.equal(hudStatus('COMBAT', {}), 'hud_battle_settled');
    assert.equal(hudStatus('UNITE', {}), 'hud_coop', 'the prefabs have no settled 联防 status');
    assert.equal(hudStatus('FINAL_ASSAULT', {}), 'hud_boss_settled');
    assert.equal(hudStatus('SETTLE', { total: 12 }), 'hud_battle_settled');
    assert.equal(hudStatus('SETTLE', null), 'hud_rest_settled');
  });

  test('round, HP, the lost-HP tag, kill counts and the boss bar go where the controllers point', () => {
    const hud = miniHud();
    assert.equal(scriptRef(hud, '_roundText'), 2);
    const b = hudBinds(hud, { phase: 'FINAL_ASSAULT', round: '7', lp: 24, pending: 3, hud: { resolved: 5, total: 12 }, miss: null, boss: { hp: 250, max: 1000 } });
    assert.equal(b.texts.get(2), '7');
    assert.equal(b.texts.get(3), '24');
    assert.equal(b.texts.get(5), '-3');
    assert.equal(b.alpha.get(4), 1);
    assert.equal(b.texts.get(8), '5');
    assert.equal(b.texts.get(9), '12');
    assert.equal(b.texts.get(15), '5');
    assert.equal(b.sliders.get(14), 0.25);
    assert.equal(b.active.get(10), false, 'the miss tag belongs to 联防 only');
    const quiet = hudBinds(hud, { phase: 'PREP', round: '1', lp: null, pending: 0, hud: null, miss: null, boss: null });
    assert.equal(quiet.alpha.get(4), 0, 'no loss: the lost-HP tag hides');
    assert.equal(quiet.texts.get(3), '--');
  });

  test('the countdown statuses: ready, last seconds, untimed', () => {
    assert.deepEqual(countdownStatus({ remain: 40, ready: false }), ['countdown', 'cd_color_normal', 'content_timer']);
    assert.deepEqual(countdownStatus({ remain: 8, ready: true }), ['ready_continue', 'cd_color_last', 'content_timer']);
    assert.deepEqual(countdownStatus({ remain: 0, ready: false }), ['countdown', 'cd_color_normal', 'content_timer']);
    assert.deepEqual(countdownStatus({ remain: null, ready: false }), ['countdown', 'cd_color_normal', 'content_single_plain']);
  });

  test('a pose from statuses, id-keyed texts and slider values', () => {
    const hud = miniHud();
    const pack = makePack({}, 'themes/x', { spPrefabs: 1, prefabs: { group_hud: hud }, clips: {} });
    const pose = buildPose(pack, hud, { status: ['hud_rest_settled'], texts: new Map([[2, '9']]), sliders: new Map([[14, 0.5]]) });
    const ids = indexIds(hud);
    assert.equal(pose.active.get(ids.get(6)), true);
    assert.equal(pose.active.get(ids.get(7)), false);
    assert.equal(pose.texts.get(ids.get(2)), '9');
    assert.deepEqual(pose.anchors.get(ids.get(17)), { min: [0, 0], max: [0.5, 1] });
  });

  test('the ready face sits where both roots meet', () => {
    const cd = { name: 'panel_countdown', rect: R([0, 0]), children: [{ name: 'tv', rect: R([100, 80], [-50, 0]), image: { type: 'simple', color: '#FFFFFF', sprite: 'tv' } }] };
    const ready = {
      name: 'panel_prep_ready', rect: R([0, 0]),
      scripts: [{ anims: { _animationLocation: { clip: 'btn_ready_switch', on: 2 } } }],
      children: [{ name: 'btn_ready', id: 2, rect: R([60, 20], [-40, -50]), image: { type: 'simple', color: '#FFFFFF', sprite: 'b' } }],
    };
    const pack = makePack({}, 'themes/x', { spPrefabs: 1, prefabs: { panel_countdown: cd, panel_prep_ready: ready }, clips: {} });
    // tv box: x −100…0, y −40…40 (y down); button: x −70…−10, y 40…60 → offset (30, 80) units in the HUD unit
    assert.deepEqual(cornerOffset(pack), { x: 'calc(0.3rem * var(--pf-k, 1.5))', y: 'calc(0.8rem * var(--pf-k, 1.5))' });
  });

  test('the theme countdown hangs from the HUD layer\'s top right corner: the top bar\'s padding is taken back', () => {
    // a maintainer report: the countdown stood .2rem / .3rem off the corner (.gtop's padding), where the official
    // holder stretches over the page and the view hangs from its top right at (0, 0)
    const strip = (/** @type {string} */ s) => s.replace(/\/\*[\s\S]*?\*\//g, '');
    const block = (/** @type {string} */ text, /** @type {string} */ sel) => {
      const m = [...strip(text).matchAll(/([^{}]+)\{([^}]*)\}/g)].find((r) => r[1].split(',').map((x) => x.trim()).includes(sel));
      return m ? m[2] : '';
    };
    const four = (/** @type {string} */ decl, /** @type {string} */ v) => {
      const parts = (v.match(new RegExp(`(?:^|;)\\s*${decl}\\s*:\\s*([^;]+)`)) || [])[1]?.trim().split(/\s+/) || [];
      const [t, r = t, b = t, l = r] = parts;
      return { t, r, b, l };
    };
    const pad = four('padding', block(readFileSync(new URL('../../public/css/screens/game.css', import.meta.url), 'utf8'), '.gtop'));
    const margin = four('margin', block(readFileSync(new URL('../../public/css/prefab-theme.css', import.meta.url), 'utf8'), '.gtop__clock--pf'));
    const neg = (/** @type {string|undefined} */ v) => (v == null ? null : v === '0' ? '0' : v.startsWith('-') ? v.slice(1) : `-${v}`);
    assert.ok(pad.t && pad.r, 'screens/game.css still pads .gtop');
    assert.equal(neg(margin.t), pad.t, '.gtop__clock--pf takes back .gtop\'s top padding (docs/rules/ui.md 「우르수스 단결단 테마 HUD」 자리)');
    assert.equal(neg(margin.r), pad.r, '.gtop__clock--pf takes back .gtop\'s right padding (docs/rules/ui.md 「우르수스 단결단 테마 HUD」 자리)');
  });

  test('a solo pause button takes the ready face\'s place under the theme countdown, which keeps the corner', () => {
    // the pause button came after the countdown in .gtop__clock--pf and pushed it off the corner by the button's width;
    // the row's flex item is the button's tooltip anchor, so a rule on .pausebtn itself does nothing
    const why = 'docs/rules/ui.md 「우르수스 단결단 테마 HUD」 카운트다운 상자 안';
    const root = PauseButton({ paused: false, onToggle() {} });
    assert.equal(root.props.class, 'pausebtn-anchor', `the row's flex item is the tooltip anchor .pausebtn-anchor (${why})`);
    const css = readFileSync(new URL('../../public/css/prefab-theme.css', import.meta.url), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '');
    const m = [...css.matchAll(/([^{}]+)\{([^}]*)\}/g)].find((r) => r[1].split(',').map((x) => x.trim()).includes('.gtop__clock--pf > .pausebtn-anchor'));
    assert.ok(m, `prefab-theme.css places .gtop__clock--pf > .pausebtn-anchor (${why})`);
    const sel = m[1].split(',').map((x) => x.trim());
    assert.ok(sel.includes('.readywrap.readywrap--pf'), `the same rule as the ready face's (${why})`);
    assert.match(m[2], /position:\s*absolute;\s*left:\s*var\(--pf-rx, 0\);\s*top:\s*var\(--pf-ry, 100%\)/, `out of the row, at the ready face's offset (${why})`);
    // the slot is free: the pause button (battle phases) and the ready face (PREP) never show together
    const pub = (/** @type {string} */ phase) => ({ phase });
    assert.equal(pauseAvailable(pub(PHASE.PREP), { solo: true }), false, 'no pause button in PREP, where the ready face sits on the countdown');
    assert.equal(pauseAvailable(pub(PHASE.COMBAT), { solo: true }), true, 'the pause button shows in a solo battle');
  });

  test('the 机变 pick\'s countdown hangs from the choice screen\'s top right corner, outside the title row', () => {
    const css = readFileSync(new URL('../../public/css/prefab-theme.css', import.meta.url), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '');
    const rule = (css.match(/\.spov > \.spov__clock--pf\s*\{([^}]*)\}/) || [])[1] || '';
    assert.match(rule, /position:\s*absolute/, 'the clock is placed against .spov (docs/rules/ui.md 「우르수스 단결단 테마 HUD」 카운트다운 자리)');
    assert.match(rule, /top:\s*var\(--sa-t, 0px\)/);
    assert.match(rule, /right:\s*var\(--sa-r, 0px\)/);
    const src = readFileSync(new URL('../../public/js/ui/choiceOverlay.js', import.meta.url), 'utf8');
    assert.match(src, /<div class="spov__clock--pf">[^`]*panel_countdown_effect_choose/, 'the theme countdown is a child of .spov, not of the title row');
    assert.ok(!/spov__turn">[\s\S]{0,1500}panel_countdown_effect_choose/.test(src.split('</header>')[0]), 'not inside .spov__turn');
  });

  test('the default theme\'s hand countdown hangs from the same corner: .gtop\'s padding is taken back (has-hud-cd)', () => {
    const strip = (/** @type {string} */ x) => x.replace(/\/\*[\s\S]*?\*\//g, '');
    const css = strip(readFileSync(new URL('../../public/css/hud-art.css', import.meta.url), 'utf8'));
    const m = [...css.matchAll(/([^{}]+)\{([^}]*)\}/g)].find((r) => r[1].split(',').map((x) => x.trim()).includes('.gm.has-hud-art.has-hud-cd .gtop__clock'));
    assert.ok(m, 'hud-art.css moves .gtop__clock under has-hud-cd (docs/rules/ui.md 「정비 화면 HUD」 카운트다운 자리)');
    assert.match(m[2], /margin:\s*-\.2rem\s+-\.3rem\s+0\s+0/, 'it takes back .gtop\'s top .2rem and right .3rem padding');
  });

  test('the default theme\'s hand countdown lays its parts out as the official view does (has-hud-cd, has-hud-cd-skin)', () => {
    const strip = (/** @type {string} */ x) => x.replace(/\/\*[\s\S]*?\*\//g, '');
    const css = strip(readFileSync(new URL('../../public/css/hud-art.css', import.meta.url), 'utf8'));
    const rule = (/** @type {string} */ sel) => {
      const m = [...css.matchAll(/([^{}]+)\{([^}]*)\}/g)].find((r) => r[1].split(',').map((x) => x.trim()).includes(sel));
      assert.ok(m, `hud-art.css has ${sel} (docs/rules/ui.md 「정비 화면 HUD」 카운트다운 상자 안)`);
      return m[2].replace(/\s+/g, ' ');
    };
    const why = 'docs/rules/ui.md 「정비 화면 HUD」 카운트다운 상자 안';
    const box = rule('.gm.has-hud-art.has-hud-cd .gtop__right .countdown');
    assert.match(box, /width: calc\(var\(--u\) \* 180\); height: calc\(var\(--u\) \* 100\)/, `the view's 180×100 box (${why})`);
    // 盟约: the EN battle page's panel_container puts the view's top right 22.4 right of the corner, its centre 37.7 down
    assert.match(box, /--cd-x: calc\(var\(--u\) \* 112\.4\); --cd-y: calc\(var\(--u\) \* 37\.7\)/, `盟约's content centre (${why})`);
    // 规程 ac_n_initial: the view fills panel_countdown, the parts sit in panel_timer 6 above its centre
    assert.match(rule('.gm.has-hud-art.has-hud-cd.has-hud-cd-skin .gtop__right .countdown'), /--cd-x: calc\(var\(--u\) \* 90\); --cd-y: calc\(var\(--u\) \* 44\)/,
      `规程's panel_timer centre (${why})`);
    assert.match(rule('.gm.has-hud-art.has-hud-cd .gtop__right .countdown__label'), /left: calc\(var\(--cd-x\) - var\(--u\) \* \(31\.9 \+ 35\)\); top: calc\(var\(--cd-y\) \+ var\(--u\) \* \(41\.8 - 10\.5\)\)/,
      `desc 70×21 centred at C + (−31.9, 41.8) (${why})`);
    assert.match(rule('.gm.has-hud-art.has-hud-cd .gtop__right .countdown__gauge'), /left: calc\(var\(--cd-x\) \+ var\(--u\) \* \(20\.81 - 12\)\); top: calc\(var\(--cd-y\) \+ var\(--u\) \* \(6\.1 - 31\.5\)\)/,
      `the Fill 24×63 centred at C + (20.81, 6.1) (${why})`);
    assert.match(rule('.gm.has-hud-art.has-hud-cd .gtop__right .countdown .seg'), /right: calc\(100% - var\(--cd-x\) - var\(--u\) \* 3\.2\)/, `the numerals end 3.2 right of C (${why})`);
    assert.match(rule('.gm.has-hud-art.has-hud-cd .gtop__right .countdown::before'), /left: calc\(var\(--cd-x\) \+ var\(--u\) \* 113\.6\); top: var\(--cd-y\)/, `the lights at C + (113.6, 0) (${why})`);
    assert.match(rule('.gm.has-hud-art.has-hud-cd .gtop__clock:not(.gtop__clock--pf) > .pausebtn-anchor'), /order: -1/, `a pause button does not push the countdown off the corner (${why})`);
    assert.match(rule('.gm.has-hud-art.has-hud-cd .gtop__clock:not(.gtop__clock--pf)'), /height: calc\(var\(--u\) \* 77\.9 - \.1rem\)/, `the ready frame from 77.9 under the corner (${why})`);
    const art = readFileSync(new URL('../../public/js/ui/hudArt.js', import.meta.url), 'utf8');
    assert.match(art, /uiUrl\(m, 'seasonSkin\/countdown'\) && 'has-hud-cd-skin'/, `ui/hudArt.js marks a season with its own default theme (${why})`);
  });
});

describe('clip playback and banners', () => {
  test('a clip becomes per-node keyframes: opacity, a translation from where the layout drew it, scale and rotation', () => {
    const root = { name: 'w', children: [{ name: 'a' }] };
    const clip = { len: 1, wrap: 0, curves: [
      ['a', 'alpha', [[0, 0, 0, 0], [1, 1, 0, 0]]],
      ['a', 'ay', [[0, 10, 0, 0], [1, 0, 0, 0]]],
      ['a', 'scale', [[0, [0.5, 0.5, 1], [0, 0, 0], [0, 0, 0]], [1, [1, 1, 1], [0, 0, 0], [0, 0, 0]]]],
    ] };
    const { frames, tracks } = sampleClip(clip, root);
    assert.equal(frames, 30);
    const tr = tracks.get(root.children[0]);
    const kf = nodeKeyframes(tr, frames, { pos: [0, 0], size: [20, 20], scale: [1, 1], rot: 0, alpha: 1, color: null, tinted: false, text: false });
    // the ease-in-out curves keep the frames the straight lines between them cannot reproduce, not all 31
    assert.ok(kf.box.length > 2 && kf.box.length < 31, `kept ${kf.box.length} of 31 frames`);
    assert.equal(kf.box[0].offset, 0);
    assert.equal(kf.box.at(-1).offset, 1);
    assert.equal(kf.box[0].opacity, '0');
    assert.equal(kf.box.at(-1).opacity, '1');
    assert.equal(kf.box[0].transform, 'translate(0rem, -0.1rem) rotate(0deg) scale(0.5, 0.5)', 'up 10 units in Unity is up 0.1rem on screen');
    assert.equal(kf.box.at(-1).transform, 'translate(0rem, 0rem) rotate(0deg) scale(1, 1)');
    assert.equal(kf.gfx, null);
  });

  test('a graphic colour clip moves the layer\'s opacity and, tinted, its colour', () => {
    const root = { name: 'w', children: [{ name: 'g' }] };
    const clip = { len: 0.5, wrap: 0, curves: [['g', 'img.a', [[0, 0, 0, 0], [0.5, 1, 0, 0]]], ['g', 'img.r', [[0, 0, 0, 0], [0.5, 1, 0, 0]]]] };
    const { frames, tracks } = sampleClip(clip, root);
    const kf = nodeKeyframes(tracks.get(root.children[0]), frames, { pos: [0, 0], size: [1, 1], scale: [1, 1], rot: 0, alpha: 1, color: '#0000FF', tinted: true, text: false });
    assert.equal(kf.box, null);
    assert.equal(kf.gfx[0].opacity, '0');
    assert.equal(kf.gfx[0].backgroundColor, 'rgb(0 0 255)');
    assert.equal(kf.gfx.at(-1).backgroundColor, 'rgb(255 0 255)');
  });

  test('keyframes keep only the frames a straight line cannot reproduce (upstream PR #973: Firefox drove 1052-frame loops)', () => {
    // a straight line or a constant needs its two ends; a step keeps both frames around the change; a NaN keeps its frame
    const line = Array.from({ length: 31 }, (_, i) => i / 30);
    assert.deepEqual(keptFrames([{ v: line, eps: 0.002 }], 30), [0, 30]);
    assert.deepEqual(keptFrames([{ v: line.map(() => 0.5), eps: 0.002 }], 30), [0, 30]);
    const step = line.map((_, i) => (i >= 12 ? 1 : 0));
    assert.deepEqual(keptFrames([{ v: step, eps: KEYFRAME_TOLERANCE.step }], 30), [0, 11, 12, 30]);
    const gap = line.slice();
    gap[7] = NaN;
    assert.ok(keptFrames([{ v: gap, eps: 0.002 }], 30).includes(7));
    // two channels: a constant one does not hide a moving one
    const bump = line.map((_, i) => (i === 20 ? 0.5 : 0));
    assert.deepEqual(keptFrames([{ v: line.map(() => 0), eps: 1 }, { v: bump, eps: 0.002 }], 30), [0, 19, 20, 21, 30]);
  });

  test('a long looping clip plays from a few keyframes that reproduce every sampled frame within tolerance', () => {
    // 35 s like 可露希尔's countdown_bg_loop: a drift, a sway with soft keys and a light that switches on and off
    const root = { name: 'w', children: [{ name: 'a' }] };
    const sway = Array.from({ length: 15 }, (_, i) => [i * 2.5, i % 2 ? 6 : -6, 0, 0]);
    const clip = { len: 35, wrap: 2, curves: [
      ['a', 'ax', [[0, 0, 0, 0], [35, 70, 2, 2]]],
      ['a', 'ay', sway],
      ['a', 'active', [[0, 1, 0, 1e9], [10, 0, 1e9, 1e9], [10.5, 1, 1e9, 1e9]]],
    ] };
    const { frames, tracks } = sampleClip(clip, root);
    assert.equal(frames, 1050);
    const tr = tracks.get(root.children[0]);
    const kf = nodeKeyframes(tr, frames, { pos: [0, 0], size: [20, 20], scale: [1, 1], rot: 0, alpha: 1, color: null, tinted: false, text: false });
    assert.ok(kf.box.length < 200, `kept ${kf.box.length} of ${frames + 1} frames`);
    const at = (k) => k.transform.match(/-?[\d.]+(?=rem)/g).map(Number);
    const tol = KEYFRAME_TOLERANCE.pos / 100 + 0.00005; // units → rem, plus the 4-decimal rem rounding
    let s = 0;
    for (let i = 0; i <= frames; i++) {
      const off = i / frames;
      while (s < kf.box.length - 2 && kf.box[s + 1].offset <= off + 1e-12) s++;
      const a = kf.box[s];
      const b = kf.box[s + 1];
      const u = (off - a.offset) / (b.offset - a.offset);
      const [ax, ay] = at(a);
      const [bx, by] = at(b);
      const dx = Number(tr.ax[i]) / 100;
      const dy = -Number(tr.ay[i]) / 100;
      assert.ok(Math.abs(ax + (bx - ax) * u - dx) <= tol, `x at frame ${i}`);
      assert.ok(Math.abs(ay + (by - ay) * u - dy) <= tol, `y at frame ${i}`);
      // the light switches on the same frames as the 30 fps sampling: a kept frame on each side of every change
      const want = Number(tr.active[i]) > 0.5 ? 'visible' : 'hidden';
      if (u === 0) assert.equal(a.visibility, want, `visibility at frame ${i}`);
      else assert.ok(a.visibility === want || b.visibility === want, `visibility around frame ${i}`);
    }
    const flips = kf.box.filter((k, i) => i && k.visibility !== kf.box[i - 1].visibility);
    assert.equal(flips.length, 2);
    for (const k of flips) {
      const prev = kf.box[kf.box.indexOf(k) - 1];
      assert.ok(Math.abs((k.offset - prev.offset) * frames - 1) < 1e-9, 'a switch spans one sampled frame, as before');
    }
  });

  test('a size clip scales only what scaling draws the same; a mask, a sliced frame or anchored children are laid out per frame', () => {
    const stretch = { anchors: { min: [0, 0], max: [1, 1] }, pivot: [0.5, 0.5], sizeDelta: [0, 0], anchoredPosition: [0, 0] };
    assert.equal(resizesLikeScale({ name: 'light', image: { type: 'simple', sprite: 'l' }, children: [{ name: 'add', image: { type: 'simple', sprite: 'l' }, rect: stretch }] }), true,
      'a plain picture whose child fills it (the ready button\'s light loop stays a compositor scale)');
    assert.equal(resizesLikeScale({ name: 'bg', image: { type: 'sliced', sprite: 's', slice: [0, 9, 0, 9] } }), false, 'a sliced frame keeps its borders');
    assert.equal(resizesLikeScale({ name: 'm', mask: { rect: 1 } }), false);
    assert.equal(resizesLikeScale({ name: 'g', children: [{ name: 't', rect: R([10, 10]) }] }), false, 'a child at its own size');
    // a mask growing from its left edge (pivot 0) over a text anchored at its left: the mask widens, the text stays
    const textRect = { anchors: { min: [0, 0.5], max: [0, 0.5] }, pivot: [0.5, 0.5], sizeDelta: [100, 20], anchoredPosition: [50, 0] };
    const root = { name: 'w', rect: R([400, 100]), children: [
      { name: 'mask', mask: { rect: 1, soft: [10, 0] }, rect: { ...R([100, 20]), pivot: [0, 0.5] }, children: [{ name: 'text', text: { text: 'ROUND', fontSize: 10 }, rect: textRect }] },
      { name: 'light', image: { type: 'simple', sprite: 'l' }, rect: R([50, 10]) },
    ] };
    const clip = { len: 1, wrap: 0, curves: [['mask', 'sw', [[0, 1, 0, 0], [1, 100, 0, 0]]], ['light', 'sw', [[0, 25, 0, 0], [1, 50, 0, 0]]]] };
    assert.deepEqual([...relaidNodes(clip, root)].map((n) => n.name), ['mask']);
    const pose = createPose();
    const { box } = layoutPrefab(root, { pose, measure });
    const relay = layoutRelay(root, box, pose, null);
    const calls = new Map();
    const el = (name) => ({ animate: (kf) => { calls.set(name, [...(calls.get(name) || []), kf]); return { cancel() {} }; }, querySelector: () => null });
    const els = new Map();
    const elOf = (n) => { if (!els.has(n)) els.set(n, el(n.name)); return els.get(n); };
    const refs = new Map();
    (function walk(b) { refs.set(b.node, { pos: b.node.rect?.anchoredPosition || [0, 0], size: [b.w, b.h], scale: [1, 1], rot: 0, alpha: 1, color: null, tinted: false, text: !!b.node.text }); b.children.forEach(walk); })(box);
    runClips([{ clip, on: root }], elOf, (n) => refs.get(n) || null, relay);
    const [maskKf] = calls.get('mask');
    assert.equal(maskKf[0].width, '0.01rem');
    assert.equal(maskKf.at(-1).width, '1rem');
    assert.equal(maskKf[0].left, maskKf.at(-1).left, 'the left edge holds (pivot 0)');
    assert.equal(maskKf.at(-1).maskSize, '1rem 0.2rem, 1rem 0.2rem', 'the soft mask image follows the box');
    assert.ok(maskKf.every((k) => !k.transform), 'the mask is resized, never scaled');
    assert.equal(calls.get('text'), undefined, 'the text inside is not stretched: its box never changes');
    const [lightKf] = calls.get('light');
    assert.match(lightKf[0].transform, /scale\(0\.5, 1\)$/, 'a plain picture still scales on the compositor');
    // without a relay (no drawn prefab) the old scale stands in
    calls.clear();
    runClips([{ clip, on: root }], elOf, (n) => refs.get(n) || null);
    assert.match(calls.get('mask')[0][0].transform, /scale\(0\.01, 1\)$/);
  });

  test('a status clip holds none of its laid-out frames after the run: the slider under it keeps following its value (#33)', () => {
    // a status that widens a slider (the Ursus band's trans_boss): the frames are the layout as the run began, so held
    // they froze the fill at the HP the run started with (docs/rules/ui.md 「우르수스 단결단 테마 HUD」 그리는 것)
    const fill = { name: 'fill', id: 3, image: { type: 'simple', sprite: 'w' }, rect: { anchors: { min: [0, 0], max: [1, 1] }, pivot: [0.5, 0.5], sizeDelta: [0, 0], anchoredPosition: [0, 0] } };
    const bar = { name: 'bar', id: 2, slider: { dir: 0, min: 0, max: 1, value: 1, fill: 3 }, rect: R([100, 10]), children: [fill] };
    const root = { name: 'w', id: 1, rect: R([200, 40]), children: [bar],
      status: [{ name: 'boss', ops: [{ t: 2, anim: { clip: 'grow', on: 1 } }] }] };
    const clips = { grow: { len: 1, wrap: 0, curves: [['bar', 'sw', [[0, 10, 0, 0], [1, 100, 0, 0]]]] } };
    const pose = applySliders(root, new Map([[2, 0.6]]), createPose());
    const { box } = layoutPrefab(root, { pose, measure });
    const relay = layoutRelay(root, box, pose, null);
    const refs = new Map();
    (function walk(b) { refs.set(b.node, { pos: b.node.rect?.anchoredPosition || [0, 0], size: [b.w, b.h], scale: [1, 1], rot: 0, alpha: 1, color: null, tinted: false, text: !!b.node.text }); b.children.forEach(walk); })(box);
    const fills = (/** @type {object[]} */ jobs) => {
      const seen = new Map();
      const elOf = (n) => ({ animate: (kf, timing) => { if (kf.some((k) => k.width)) seen.set(n.name, timing.fill); return { cancel() {} }; }, querySelector: () => null });
      runClips(jobs, elOf, (n) => refs.get(n) || null, relay);
      return seen;
    };
    const entered = enteredClips(root, ['boss'], []).map((e) => ({ clip: clips[e.clip], on: root, reverse: e.reverse, settled: e.settled }));
    const settled = fills(entered);
    assert.equal(settled.get('fill'), 'backwards', 'the fill under the widened slider is laid out per frame and let go at the end');
    assert.equal(settled.get('bar'), 'backwards');
    // a `play` request (a banner's in clip) is not in the drawn pose: its frames stay held
    assert.equal(fills([{ clip: clips.grow, on: root }]).get('fill'), 'both');
  });

  test('a banner lays out at its show clip\'s peak: the end of an in clip, the middle of one that comes and goes', () => {
    const inClip = { len: 1.2, curves: [['', 'alpha', [[0, 0, 0, 0], [1.2, 1, 0, 0]]]] };
    const showClip = { len: 3, curves: [['', 'alpha', [[0, 0, 0, 0], [0.5, 1, 0, 0], [2.5, 1, 0, 0], [3, 0, 0, 0]]]] };
    assert.equal(clipPeak(inClip), 1.2);
    assert.equal(clipPeak(showClip), 1.5);
    const prefab = { name: 'b', scripts: [{ anims: { _showAnim: { clip: 'x_show', on: 2 } } }], children: [] };
    assert.deepEqual(scriptAnim(prefab, '_showAnim'), { clip: 'x_show', on: 2 });
    assert.equal(scriptAnim(prefab, '_inAnim'), null);
  });
});

describe('ours beyond upstream', () => {
  test('a Radial360 fill starts at its origin and turns its own way (the countdown ring: top, clockwise)', () => {
    const sprite = (name) => `/s/${name}`;
    const cw = imageStyle({ type: 'filled', color: '#FFFFFF', sprite: 'r', fillMethod: 4, fillOrigin: 2, clockwise: 1, fillAmount: 0.25 }, sprite);
    assert.equal(cw.maskImage, 'conic-gradient(from 0deg, #000 90deg, transparent 0)');
    const ccw = imageStyle({ type: 'filled', color: '#FFFFFF', sprite: 'r', fillMethod: 4, fillOrigin: 0, clockwise: 0, fillAmount: 0.25 }, sprite);
    assert.equal(ccw.maskImage, 'conic-gradient(from 180deg, transparent 270deg, #000 0)', 'from the bottom, anticlockwise');
  });

  test('a RectMask2D with padding and softness clips its padded rect with soft edges; a plain one hides the overflow', () => {
    assert.deepEqual(maskStyle({ rect: 1 }, { w: 100, h: 20 }), { overflow: 'hidden' });
    const st = maskStyle({ rect: 1, pad: [-24, 0, -24, 0], soft: [24, 0] }, { w: 140, h: 20 });
    assert.equal(st.maskSize, '1.88rem 0.2rem, 1.88rem 0.2rem', '24 units wider on each side');
    assert.equal(st.maskPosition, '-0.24rem 0rem, -0.24rem 0rem');
    assert.equal(st.maskImage, 'linear-gradient(90deg, transparent, #000 0.24rem), linear-gradient(270deg, transparent, #000 0.24rem)',
      'each soft edge a ramp of its own length, so a clip resizing the mask changes only its size');
    assert.equal(st.maskComposite, 'intersect, intersect');
    assert.equal(maskStyle({ rect: 1, pad: [-24, 0, -24, 0], soft: [24, 0] }, { w: 1, h: 20 }).maskImage, st.maskImage);
    assert.equal(st.overflow, undefined);
  });

  test('_RgbCtrl: the colour is the dissolve control, drawn in the material tint', () => {
    const st = effectImageStyle({ type: 'simple', color: '#00800080', sprite: 'glow', material: { name: 'mat_light_add', fx: 1, blend: 'add', rgbCtrl: 1, tint: '#F6B60B' } }, (n) => `/s/${n}`);
    assert.equal(st.backgroundColor, 'rgb(246 182 11)');
    assert.equal(st.opacity, '0.252', 'alpha × green');
    assert.equal(st.mixBlendMode, 'screen');
  });

  test('controller-less words are the hand-made HUD\'s and banners\'', () => {
    assert.equal(staticText({ name: 't', text: { textId: 'AUTO_CHESS_BATTLE_PREP_READY' } }, null), '准备就绪');
    assert.equal(staticText({ name: 'text_splitter', text: {} }, null), '/');
    assert.equal(bannerText({ name: 't', text: { textId: 'AUTO_CHESS_BATTLE_ROUND_END_LOST' } }), '目标生命值减少');
    assert.equal(bannerText({ name: 't', text: { textId: 'AUTO_CHESS_BATTLE_HELP_BATTLE' } }), '联防阶段');
  });

  test('a theme is worn in its own season only, chosen in the settings; asset URLs are local paths', () => {
    assert.equal(matchTheme('ac_n_iron', 'act3autochess'), OFFICIAL_THEMES.ac_n_iron);
    assert.equal(matchTheme('ac_n_iron', 'act2autochess'), null, '规程 only (maintainer decision 2026-11-15)');
    assert.equal(matchTheme('ac_n_iron', null), null, 'a room without a season is 盟约');
    assert.equal(matchTheme('ac_s_closur', 'act3autochess'), null, '可露希尔 is never drawn');
    assert.equal(matchTheme('', 'act3autochess'), null);
    assert.equal(DEFAULT_SETTINGS.uiTheme, '');
    assert.equal(DEFAULT_SETTINGS.themeMotion, true);
    assert.equal(sanitizeSettings({ uiTheme: 'ac_n_iron' }).uiTheme, 'ac_n_iron');
    assert.equal(sanitizeSettings({ uiTheme: 'ac_s_closur' }).uiTheme, '');
    assert.equal(sanitizeSettings({ themeMotion: false }).themeMotion, false);
    assert.equal(themeAssetUrl({ path: '/assets/local/themes/ac_n_iron/sprites/a.webp' }), '/assets/local/themes/ac_n_iron/sprites/a.webp');
    assert.equal(themeAssetUrl({ path: 'https://x/a.webp' }), '');
    assert.equal(themeAssetUrl({ path: '/assets/a b.webp' }), '');
    const groups = { 'themes/ac_n_iron': { 'prefabs.json': { path: '/assets/local/themes/ac_n_iron/prefabs.json' } } };
    assert.equal(prefabPackUrl(groups, 'ac_n_iron'), '/assets/local/themes/ac_n_iron/prefabs.json');
    assert.equal(prefabPackUrl({}, 'ac_n_iron'), null, 'a server without the extract keeps the hand-made HUD');
    assert.equal(prefabPackUrl(groups, null), null);
  });

  test('the field check names what the renderer does not know (a newer extractor), and a layout scale over a scaled child', () => {
    const doc = { spPrefabs: 1, clips: { c: { len: 1, wrap: 0, curves: [['', 'alpha', []], ['', 'mat.float9', []]] } }, prefabs: {
      group_hud: { name: 'group_hud', rect: R([1, 1]), autoClip: 'c', glowMask: { source: 1 }, image: { type: 'simple', color: '#FFFFFF', sprite: null, wobble: 1 },
        layout: { axis: 'h', scale: [1, 0] }, children: [{ name: 'k', scale: [2, 1] }] },
    } };
    assert.deepEqual(unknownPrefabFields(doc).sort(), [
      'image.wobble @ group_hud/group_hud', 'layout.scale over a scaled child @ group_hud/group_hud/k',
      'node.glowMask @ group_hud/group_hud', 'prop.mat.float9 @ clip c/',
    ]);
  });

  test('tintFilter: the filter chain paints a white sprite in the colour asked, every channel within one level', () => {
    const num = (/** @type {string} */ f, /** @type {RegExp} */ re) => Number(re.exec(f)?.[1]);
    const levels = [0, 1, 3, 40, 83, 128, 186, 215, 239, 252, 254, 255];
    let n = 0;
    for (const r of levels) for (const g of levels) for (const b of levels) {
      const hex = `#${[r, g, b].map((v) => v.toString(16).padStart(2, '0')).join('')}`;
      const f = /** @type {string} */ (tintFilter(hex));
      if (r === g && g === b) assert.equal(f, `brightness(0) invert(${+(r / 255).toFixed(5)})`, `${hex}: a grey is the invert alone`);
      else assert.match(f, /^brightness\(0\) invert\([\d.]+\) sepia\([\d.]+\) (saturate\([\d.]+\) hue-rotate\([-\d.]+deg\)|hue-rotate\([-\d.]+deg\) saturate\([\d.]+\))$/, hex);
      const out = tintSteps({ x: num(f, /invert\(([\d.]+)\)/), sep: num(f, /sepia\(([\d.]+)\)/) || 0, sat: num(f, /saturate\(([\d.]+)\)/) || 0, deg: num(f, /hue-rotate\(([-\d.]+)deg\)/) || 0 });
      const off = Math.max(...out.map((v, i) => Math.abs(Math.round(v * 255) - [r, g, b][i])));
      assert.ok(off <= 1, `${hex}: ${f} paints ${out.map((v) => Math.round(v * 255))} (docs/rules/ui.md 「우르수스 단결단 테마 HUD」)`);
      n++;
    }
    assert.equal(n, levels.length ** 3);
    assert.equal(tintFilter('#BAD7CF'), tintFilter('#bad7cfff'), 'case and an alpha byte do not matter');
    assert.equal(tintFilter('nope'), null);
    assert.equal(tintFilter(undefined), null);
  });

  test('the full theme disc\'s glyph: its colour and filter come from the board style and outrank hud-art.css\'s black glyph', () => {
    // a hand chain in css/prefab-theme.css lost to `.gm.has-hud-art .bslot[data-full] .bond__icon` (5 classes against 4)
    // and the lit glyph drew black; now the colour travels as --bbg-c / --bbg-f (ui/hudArt.js bondBoardStyle)
    const css = readFileSync(new URL('../../public/css/prefab-theme.css', import.meta.url), 'utf8');
    const art = readFileSync(new URL('../../public/css/hud-art.css', import.meta.url), 'utf8');
    /** selectors of the rules whose block contains `decl` @param {string} text @param {string} sel @param {string} decl */
    const rule = (text, sel, decl) => [...text.matchAll(/([^{}]+)\{([^}]*)\}/g)]
      .filter((m) => m[2].includes(decl)).flatMap((m) => m[1].replace(/\/\*[\s\S]*?\*\//g, '').split(',').map((x) => x.trim()))
      .filter((x) => x.includes(sel));
    /** classes, attributes and pseudo-classes, then elements @param {string} sel */
    const spec = (sel) => [(sel.match(/\.[\w-]+|\[[^\]]+\]|:(?!:)[\w-]+/g) || []).length, (sel.match(/(^|[\s>+~])[a-z][\w-]*/g) || []).length];
    const beats = (/** @type {string} */ a, /** @type {string} */ b) => spec(a)[0] > spec(b)[0] || (spec(a)[0] === spec(b)[0] && spec(a)[1] >= spec(b)[1]);
    const black = rule(art, '.bslot[data-full] .bond__icon', 'brightness(0)');
    const blackDialog = rule(art, '.bpop__disc[data-full] .bglyph img', 'brightness(0)');
    assert.ok(black.length && blackDialog.length, 'hud-art.css still draws the default theme\'s full glyph black');
    for (const [sel, rivals] of /** @type {[string, string[]][]} */ ([['.gm__bonds--pf .bslot[data-full] .bond__icon', black],
      ['.pdetail__bonds--pf .bslot[data-full] .bond__icon', black], ['.bpop--pf .bpop__disc[data-full] .bglyph img', blackDialog]])) {
      const ours = rule(css, sel, 'filter: var(--bbg-f)');
      assert.equal(ours.length, 1, `css/prefab-theme.css paints ${sel} with var(--bbg-f)`);
      for (const r of rivals) assert.ok(beats(ours[0], r), `${ours[0]} must outrank ${r} (docs/rules/ui.md 「우르수스 단결단 테마 HUD」)`);
    }
    assert.doesNotMatch(css.replace(/\/\*[\s\S]*?\*\//g, ''), /hue-rotate|#BAD7CF;/i, 'no hand-tuned glyph colour left in css/prefab-theme.css');
    const hudArt = readFileSync(new URL('../../public/js/ui/hudArt.js', import.meta.url), 'utf8');
    assert.match(hudArt, /--bbg-c:\$\{backs\.glyph\};--bbg-f:\$\{backs\.glyphFilter\}/, 'bondBoardStyle hands the glyph colour and filter to the board');
  });

  test('a theme layer whose mask variable is absent shows nothing (an inactive disc has no lit segment, no --bba)', () => {
    // `mask-image: var(--bba, none)` painted the whole lit layer in skinDarkColor when no segment was lit: a mint square
    // over every inactive bond disc of the strip and the bond dialog (maintainer report 2026-11-29)
    const css = readFileSync(new URL('../../public/css/prefab-theme.css', import.meta.url), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '');
    const masks = [...css.matchAll(/(?:-webkit-)?mask(?:-image)?\s*:\s*var\((--[\w-]+)\s*(?:,\s*([^;}]*?))?\)\s*(?:[^;}]*)[;}]/g)];
    assert.ok(masks.some((m) => m[1] === '--bba'), 'the lit layer\'s mask is still read from --bba');
    for (const m of masks) {
      assert.ok(m[2] == null || !/^none\b/.test(m[2].trim()), `css/prefab-theme.css masks with var(${m[1]}, none): without the variable the layer paints its whole box — fall back to a transparent mask (docs/rules/ui.md 「우르수스 단결단 테마 HUD」 원판)`);
    }
  });
});

const local = (id) => new URL(`../../public/assets/local/themes/${id}/prefabs.json`, import.meta.url);
const IRON = local('ac_n_iron');
describe('乌萨斯齐心团 extract (local; skipped without it)', { skip: !existsSync(IRON) && 'no local ac_n_iron extract' }, () => {
  const doc = () => JSON.parse(readFileSync(IRON, 'utf8'));

  test('every field the drawn prefabs and their clips carry is drawn or listed with a reason', () => {
    const d = doc();
    for (const name of DRAWN_PREFABS) assert.ok(d.prefabs[name], `${name} extracted`);
    assert.deepEqual(unknownPrefabFields(d), [], 'a field ui/prefab/ does not know: draw it or list it in theme.js PREFAB_FIELDS with its reason');
  });

  test('the round start\'s in clip lays its mask, sliced plate and gains row out per frame (the text is uncovered, not stretched)', () => {
    const d = doc();
    const pack = makePack({}, 'themes/ac_n_iron', d);
    const prefab = d.prefabs['banner/round_start'];
    const show = scriptAnim(prefab, '_inAnim');
    const clip = d.clips[show.clip];
    const on = indexIds(prefab).get(show.on);
    assert.deepEqual([...relaidNodes(clip, on)].map((n) => n.name).sort(), ['bg', 'group_sources', 'mask'], 'the two lights stay a scale');
    const pose = buildPose(pack, prefab, { poses: [{ on: show.on, clip: show.clip, at: clipPeak(clip) }], texts: new Map([[7, '3']]), textFor: bannerText });
    const { box } = layoutPrefab(prefab, { pose, measure, skip: (n) => !!n.fx });
    const relay = layoutRelay(prefab, box, pose, null);
    const calls = new Map();
    const els = new Map();
    const elOf = (n) => { if (!els.has(n)) els.set(n, { animate: (kf) => { calls.set(n, [...(calls.get(n) || []), kf]); return { cancel() {} }; }, querySelector: () => null }); return els.get(n); };
    const refs = new Map();
    (function walk(b) { refs.set(b.node, { pos: b.node.rect?.anchoredPosition || [0, 0], size: [b.w, b.h], scale: [1, 1], rot: 0, alpha: 1, color: null, tinted: false, text: !!b.node.text }); b.children.forEach(walk); })(box);
    runClips([{ clip, on }], elOf, (n) => refs.get(n) || null, relay);
    const named = (path) => resolvePath(on, path);
    const widths = (path) => (calls.get(named(path)) || []).flat().filter((k) => k.width).map((k) => k.width);
    assert.equal(widths('round_countdown/mask')[0], '0.01rem', 'the mask opens from 1 unit');
    assert.equal(widths('round_countdown/mask').at(-1), '1.4rem');
    assert.equal(widths('round_countdown/mask/text_round').length, 0, '第 N 回合 keeps its size inside');
    assert.equal(widths('round_countdown/bg').at(-1), '3.84rem', 'the sliced plate widens to 384');
    assert.equal(widths('panel_sources/group_sources')[0], '0rem', 'the gains row starts closed (maxw 0)');
    assert.ok(Number.parseFloat(widths('panel_sources/group_sources').at(-1)) > 0, 'and opens');
    for (const path of ['round_countdown/mask', 'round_countdown/bg']) {
      for (const k of (calls.get(named(path)) || []).flat()) assert.ok(!/scale\((?!1, 1\))/.test(k.transform || ''), `${path} is not scaled: ${k.transform}`);
    }
  });

  test('the round start\'s gains sparks (panel_sources/ui_particle → spot) draw from when the in clip switches the holder on (docs/rules/ui.md 「우르수스 단결단 테마 HUD」 입자)', () => {
    const d = doc();
    // the extract's own texture table (the manifest that serves the files is not needed here)
    const pack = { ...makePack({}, 'themes/ac_n_iron', d), texture: (/** @type {string} */ n) => (d.textures?.[n]?.file ? `/t/${n}` : '') };
    const prefab = d.prefabs['banner/round_start'];
    const show = scriptAnim(prefab, '_inAnim');
    const out = scriptAnim(prefab, '_outAnim');
    const holder = resolvePath(indexIds(prefab).get(show.on), 'panel_sources/ui_particle');
    assert.ok(holder?.uiParticle, 'the holder');
    const fx = holderParticles(pack, holder);
    assert.ok(fx, 'the holder draws');
    assert.deepEqual(fx.skipped, [], 'spot is drawn: bursts, simulation speed 2, limit velocity, a cone base');
    const slots = fx.layers.flatMap((l) => l.slots);
    assert.ok(slots.length === 20 && slots.every((s) => s.name === 'spot' && s.once), `spot's 6 + 6 + 10 under its max 20 (${slots.length})`);
    assert.deepEqual([...new Set(slots.map((s) => s.delay))], [0, 70, 130], 'its bursts at 0, 0.14, 0.26 s of its time, twice as fast');
    assert.equal(holderParticles(pack, holder), fx, 'built once per pack');
    assert.equal(particleStarts(prefab, d.clips, [{ clip: show.clip, on: show.on }]).get(holder), 833, 'iron_round_start_in switches it on at 0.8333 s');
    assert.equal(particleStarts(prefab, d.clips, [{ clip: out.clip, on: out.on, rate: 2 }]).get(holder), false, 'the out clip switches it off: no replay');
    assert.equal(particleStarts(prefab, d.clips, [{ clip: show.clip, on: show.on, rate: 2, delay: 100 }]).get(holder), 517, 'rate and delay taken');
  });

  test('the countdowns\' light (bg_2/ui_particle → light): placed by its Transform pos, from its origin, its texture\'s own colour dissolving in by the colour keys, switched on 33 ms into ready_continue and not replayed by the colour switch (docs/rules/ui.md 「우르수스 단결단 테마 HUD」 입자)', () => {
    const d = doc();
    const pack = { ...makePack({}, 'themes/ac_n_iron', d), texture: (/** @type {string} */ n) => (d.textures?.[n]?.file ? `/t/${n}` : '') };
    for (const key of ['panel_countdown', 'panel_countdown_effect_choose']) {
      const prefab = d.prefabs[key];
      const holder = resolvePath(prefab, 'auto_chess_countdown_view/group_countdown/state/bg_2/ui_particle');
      assert.ok(holder?.uiParticle, `${key}: the holder`);
      const light = holder.children?.find((c) => c.name === 'light');
      assert.ok(light && !light.rect && light.pos && !light.fx.shape, `${key}: light is a plain Transform with pos and no shape`);
      // UI-Fx-Common with _RgbCtrl 1: its colour over the life (yellow → orange) is the first dissolve's threshold
      // (2 × green − 1), drawn as alpha; the colour is the texture's own
      assert.equal(light.fx.render.mat.shader, 'Torappu/UI/UI-Fx-Common', key);
      const fx = holderParticles(pack, holder);
      assert.deepEqual(fx?.skipped, [], `${key}: light is drawn, not skipped for its colour over the life`);
      const slots = fx?.layers.flatMap((l) => l.slots) || [];
      assert.equal(slots.length, 1, `${key}: one particle`);
      const [s] = slots;
      assert.ok(s.once && s.ms === 600 && s.delay === 0, `${key}: once, for 0.6 s (${s.ms}, ${s.delay})`);
      const [x, y, w] = ['left', 'top', 'width'].map((k) => Number(new RegExp(`${k}:(-?[\\d.]+)rem`).exec(s.style)?.[1]) * 100);
      assert.ok(Math.abs(w - 104) < 0.01, `${key}: one 104 quad (${w})`);
      assert.ok(Math.abs(x + w / 2 - light.pos[0]) < 0.01 && Math.abs(y + w / 2 + light.pos[1]) < 0.01, `${key}: centred at pos (${light.pos}) of the 0 × 0 holder: ${s.style}`);
      assert.ok(s.frames.every((f) => /^translate\(0%,0%\)/.test(String(f.transform))), `${key}: along +z, still on the canvas`);
      assert.match(s.style, /background:url\("\/t\/iflled_img_ready"\)/, `${key}: the ring texture as its own colour`);
      assert.doesNotMatch(s.style, /mask:|background-color/, `${key}: not a mask in the vertex colour`);
      const op = (/** @type {number} */ o) => Number(s.frames.find((f) => Math.abs(Number(f.offset) - o) < 1e-4)?.opacity);
      // green 1 until 0.1401 of the life: all dissolved although the colour key's alpha rises; then it dissolves in
      assert.equal(op(0.1401), 0, `${key}: green 1 = all dissolved (a colour key is a keyframe)`);
      assert.ok(op(0.222) > 0.3 && op(0.222) < 0.4, `${key}: alpha 1 × green 0.82 → threshold 0.64 leaves about a third (${op(0.222)})`);
      assert.equal(op(0.5603), 1, `${key}: green under 0.5 leaves all of it`);
      assert.equal(op(0.8254), 0.298, `${key}: then the colour key's alpha alone`);
      // the holder's switch: countdown_continue_switch forward on entering ready_continue (its key at 0.0333 s)
      const cd = (/** @type {boolean} */ ready, remain = 50) => countdownStatus({ remain, ready });
      const at = (/** @type {string[]} */ status, /** @type {string[]|null} */ before) => particleStarts(prefab, d.clips, enteredClips(prefab, status, before)).get(holder);
      assert.equal(at(cd(true), cd(false)), 33, `${key}: ready_continue switches it on at 0.0333 s`);
      assert.equal(at(cd(true), null), undefined, `${key}: drawn straight in ready, it plays from the drawing`);
      assert.equal(at(cd(false), cd(true)), undefined, `${key}: back to countdown the switch runs backwards — no start`);
      const held = carryStarts(new Map(), prefab, d.clips, cd(true), cd(false));
      carryStarts(held, prefab, d.clips, cd(true, 5), cd(true));
      assert.equal(held.get(holder), 33, `${key}: the last seconds' colour does not replay it`);
    }
  });

  test('group_hud: each status shows its own panel, the round number sits right of 回合, the boss bar fills', () => {
    const d = doc();
    const pack = makePack({}, 'themes/ac_n_iron', d);
    const hud = d.prefabs.group_hud;
    for (const [status, panel] of [['hud_rest_settled', 'group_rest'], ['hud_battle_settled', 'group_battle'], ['hud_coop', 'group_coop'], ['hud_boss_settled', 'group_boss']]) {
      const pose = buildPose(pack, hud, { status: [status], textFor: (n) => (n.text?.textId?.endsWith('ROUND_TEXT') ? '回合' : '12') });
      const { box } = layoutPrefab(hud, { pose, measure, skip: (n) => !!n.fx });
      const mid = boxOf(box, 'group_mid_screen');
      assert.deepEqual(mid.children.map((c) => c.node.name), [panel], status);
    }
    const { box } = layoutPrefab(hud, { pose: buildPose(pack, hud, { status: ['hud_rest_settled'] }), measure });
    assert.deepEqual([box.w, box.h], [510, 68], 'the band is the skin_config slot (510×68)');
    const b = hudBinds(hud, { phase: 'FINAL_ASSAULT', round: '9', lp: 30, pending: 2, hud: { resolved: 3, total: 10 }, miss: null, boss: { hp: 1, max: 4 } });
    assert.equal([...b.sliders.values()][0], 0.25);
    assert.ok([...b.texts.values()].includes('9') && [...b.texts.values()].includes('-2'));
  });

  test('every status clip that resizes a node lets its laid-out frames go at the end (#33: the boss bar froze after trans_boss)', () => {
    const d = doc();
    const pack = makePack({}, 'themes/ac_n_iron', d);
    const ran = [];
    for (const name of DRAWN_PREFABS) {
      const prefab = d.prefabs[name];
      const statuses = new Set();
      (function walk(n) { for (const s of n.status || []) if (s?.name) statuses.add(s.name); (n.children || []).forEach(walk); })(prefab);
      for (const status of statuses) {
        const ids = indexIds(prefab);
        const pose = buildPose(pack, prefab, { status: [status] });
        const { box } = layoutPrefab(prefab, { pose, measure, skip: (n) => !!n.fx });
        const relay = layoutRelay(prefab, box, pose, null);
        const refs = new Map();
        (function walk(b) { refs.set(b.node, { pos: b.node.rect?.anchoredPosition || [0, 0], size: [b.w, b.h], scale: [1, 1], rot: 0, alpha: 1, color: null, tinted: false, text: !!b.node.text }); b.children.forEach(walk); })(box);
        const jobs = enteredClips(prefab, [status], []).map((e) => ({ clip: d.clips[e.clip], on: (e.on != null ? ids.get(e.on) : null) || prefab, reverse: e.reverse, settled: e.settled }));
        // runClips swallows what animate throws (an element gone mid-run): note the fills, assert after
        const elOf = (n) => ({ animate: (kf, timing) => {
          if (kf.some((k) => k.width)) ran.push({ at: `${name}/${status}/${n.name}`, fill: timing.fill });
          return { cancel() {} };
        }, querySelector: () => null });
        runClips(jobs, elOf, (n) => refs.get(n) || null, relay);
      }
    }
    assert.ok(ran.some((r) => r.at === 'group_hud/hud_boss/Fill'), `the boss bar's fill is laid out by trans_boss (ran: ${ran.length})`);
    const held = ran.filter((r) => r.fill === 'both').map((r) => r.at);
    assert.deepEqual(held, [], 'these laid-out frames are held after their status clip — they freeze the box at the layout the run began with (docs/rules/ui.md 「우르수스 단결단 테마 HUD」 그리는 것)');
  });

  test('the countdowns: the last seconds switch the colour, the bitmap font has its ten digits; the ready switch clip', () => {
    const d = doc();
    const pack = makePack({ 'themes/ac_n_iron': { [d.fonts[0].file]: { path: `/assets/local/themes/ac_n_iron/${d.fonts[0].file}` } } }, 'themes/ac_n_iron', d);
    assert.deepEqual([...pack.fonts.font_ac_s_iron_1.glyphs.keys()].sort((a, b) => a - b), [...'0123456789'].map((c) => c.codePointAt(0)));
    for (const key of ['panel_countdown', 'panel_countdown_effect_choose']) {
      const cd = d.prefabs[key];
      const last = buildPose(pack, cd, { status: countdownStatus({ remain: 5, ready: false }) });
      const normal = buildPose(pack, cd, { status: countdownStatus({ remain: 50, ready: false }) });
      const differs = [...last.alpha.keys(), ...last.active.keys()].some((n) => last.alpha.get(n) !== normal.alpha.get(n) || last.active.get(n) !== normal.active.get(n));
      assert.ok(differs, `${key}: cd_color_last changes the picture`);
      assert.equal(typeof scriptRef(cd, '_textCountDown'), 'number');
      // the root stretches over the holder and the drawn view hangs from its top right: css/prefab-theme.css puts that
      // corner on the HUD layer's (docs/rules/ui.md 「우르수스 단결단 테마 HUD」 자리)
      const b = layoutPrefab(cd, { skip: (n) => !!n.fx, pose: buildPose(pack, cd, { status: countdownStatus({ remain: 30, ready: false }), hide: ['root_sp'] }) }).bounds;
      assert.ok(Math.abs(b.top) < 1e-6 && Math.abs(b.left + b.w) < 1e-6, `${key}: the drawn view's top right is the root's (${JSON.stringify(b)})`);
    }
    assert.ok(d.clips.btn_ready_switch, 'the ready button\'s switch clip');
    assert.deepEqual(scriptAnim(d.prefabs['banner/effect_choose_self_select'], '_showAnim'), { clip: 'iron_panel_your_turn_show', on: 1 });
    const banners = packBanners(makePack({}, 'themes/ac_n_iron', d));
    assert.deepEqual(banners, { roundStart: true, roundResult: true, helpBattle: true, yourTurn: true });
  });

  test('the bond discs: the theme\'s own backs, bg_total\'s colour and skinDarkColor', () => {
    const d = doc();
    const at = (/** @type {string} */ f) => ({ path: `/assets/local/themes/ac_n_iron/${f}` });
    const groups = { 'themes/ac_n_iron': { 'sprites/bg_active.webp': at('sprites/bg_active.webp'), 'sprites/bg_inactive.webp': at('sprites/bg_inactive.webp') } };
    const parts = themeBondBacks(makePack(groups, 'themes/ac_n_iron', d));
    assert.deepEqual(parts, { on: at('sprites/bg_active.webp').path, off: at('sprites/bg_inactive.webp').path, total: 'rgb(83 83 83 / 0.8)', lit: '#BAD7CF',
      glyph: d.colors?.bondIconColor, glyphFilter: tintFilter(d.colors?.bondIconColor) });
    assert.equal(themeBondBacks(makePack(groups, 'themes/ac_n_iron', { ...d, colors: undefined })), null, 'no prefabs.json colors: no theme discs');
    assert.equal(themeBondBacks(makePack(groups, 'themes/ac_n_iron', { ...d, colors: { ...d.colors, bondIconColor: undefined } })), null, 'no bondIconColor: no theme discs');
  });

  test('the ring pieces the theme board lays over its back are whole sprite rects, the size of bg_total / bg_actual', (t) => {
    // css/prefab-theme.css masks each piece over the whole board (93.75 %): a piece packed tight (3_1 is a 27×40 texture
    // at (10, 10) of its 75×75 rect) is stretched over the disc and its arc lands at the wrong angle
    const man = new URL('../../data/local-assets.json', import.meta.url);
    if (!existsSync(man)) return t.skip('no local manifest');
    const pieces = JSON.parse(readFileSync(man, 'utf8')).groups?.['season/act3autochess/bondboardicon'];
    if (!pieces) return t.skip('no 规程 season extract');
    const view = doc().prefabs['bondicon/bond_icon_view_item'];
    const [w, h] = (view.children.find((/** @type {{ name: string }} */ c) => c.name === 'bg_total')).rect.sizeDelta;
    assert.ok(Object.keys(pieces).length >= 10, 'every <max>_<n> piece');
    for (const [name, e] of Object.entries(pieces)) {
      assert.deepEqual([e.w, e.h], [w, h], `bondboardicon/${name} is not at its sprite rect: tools/local-extract/season_ui.py saves it with {'full': True} (docs/rules/ui.md 「우르수스 단결단 테마 HUD」 원판)`);
    }
  });

  test('the bond detail dialog draws the theme board for the own bond (BondPopup theme → bpop--pf)', () => {
    const src = readFileSync(new URL('../../public/js/ui/bondStrip.js', import.meta.url), 'utf8');
    assert.match(src, /bondBoardOf\(th, count, active, theme\)/, 'BondPopup passes its theme to bondBoardOf (docs/rules/ui.md 「우르수스 단결단 테마 HUD」)');
    assert.match(src, /theme && 'bpop--pf'/, 'the themed dialog wears bpop--pf, the class css/prefab-theme.css hangs its disc rules on');
    const game = readFileSync(new URL('../../public/js/screens/game.js', import.meta.url), 'utf8');
    assert.match(game, /theme=\$\{bondPop\.self \? bondTheme : seatBacks\(bondPop\.ownerId\)\}/, 'the own bond dialog in my theme, a teammate\'s in theirs (m.public players[].theme)');
    const css = readFileSync(new URL('../../public/css/prefab-theme.css', import.meta.url), 'utf8');
    assert.match(css, /\.bpop--pf \.bpop__disc::before/, 'the dialog disc ring rules');
  });

  test('the 🔍 and 强化效果 buttons come from the theme\'s skin_config slots, the count colours from their `_count` slots', () => {
    const d = doc();
    const sl = /** @type {Record<string, { sprite?: string }>} */ (/** @type {any} */ (d).slots);
    const groups = { 'themes/ac_n_iron': Object.fromEntries(Object.values(sl).filter((e) => e.sprite).map((e) => [e.sprite, { path: `/assets/local/themes/ac_n_iron/${e.sprite}` }])) };
    const pack = makePack(groups, 'themes/ac_n_iron', d);
    for (const [slot, file] of [['img_check_player', 'btn_check_player_normal'], ['img_check_enemy', 'btn_check_enemy'],
      ['img_check_buff_normal', 'buff_btn_clickable'], ['img_check_buff_back', 'buff_btn_opened']]) {
      assert.ok(packSlot(pack, slot)?.url.includes(file), `${slot} draws ${file}`);
    }
    assert.equal(packSlot(pack, 'img_check_buff_normal_count')?.color, '#03FBB9');
    assert.equal(packSlot(pack, 'img_check_buff_back_count')?.color, '#02140F');
    assert.equal(packSlot(pack, 'no_such_slot'), null);
    assert.equal(packSlot(null, 'img_check_player'), null);
    const css = readFileSync(new URL('../../public/css/screens/game.css', import.meta.url), 'utf8');
    assert.ok(/\.buffs__n \{[^}]*color: var\(--buff-n, #03fbb9\)/.test(css), 'css/screens/game.css: the count colour reads --buff-n (effectsList.js sets it from the slot)');
  });
});

test('other players wear their own theme (m.public players[].theme): 规程 only, mine from my settings, unknown ids none', () => {
  const players = [
    { playerId: 'me', theme: 'ac_n_iron' }, { playerId: 'b', theme: 'ac_n_iron' }, { playerId: 'c' },
    { playerId: 'd', theme: 'ac_n_closure' }, { playerId: 'e', theme: '' },
  ];
  assert.deepEqual([...seatThemes(players, 'act3autochess', 'me')], [['b', 'ac_n_iron']],
    'a teammate in 乌萨斯齐心团; the default look, an unknown id and my own row (my settings draw mine) left out');
  assert.equal(seatThemes(players, 'act2autochess', 'me').size, 0, '盟约: every seat on the default look (maintainer decision 2026-11-15)');
  assert.equal(seatThemes(null, 'act3autochess', 'me').size, 0);
  const game = readFileSync(new URL('../../public/js/screens/game.js', import.meta.url), 'utf8');
  assert.match(game, /net\.request\('g\.theme', \{ theme: wornTheme \}\)/, 'the page tells the server the theme it wears (g.theme)');
  assert.match(game, /const stripBacks = strip\.self \? bondTheme : seatBacks\(strip\.ownerId\)/, 'a teammate\'s strip in their theme');
  assert.match(game, /<\$\{TeamPanel\}[^\n]*bondBacks=\$\{seatBacks\}/, 'the 队员信息 rows get each player\'s board');
  const css = readFileSync(new URL('../../public/css/prefab-theme.css', import.meta.url), 'utf8');
  assert.match(css, /\.pdetail__bonds--pf \.bslot \.bond__disc::before/, 'the 队员信息 rows\' theme ring rules (docs/rules/ui.md 「우르수스 단결단 테마 HUD」)');
});
