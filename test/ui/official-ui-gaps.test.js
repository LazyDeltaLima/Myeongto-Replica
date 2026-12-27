// UI changes of 2026-10-12 (docs/rules/ui.md 「공식 위수협약 UI」, 「휴대폰 화면 조정」, 「정비 화면 HUD」; maintainer request):
//   - the bond stack number: the prefab's 16 in the HUD number face (docs/rules/ui.md 「HUD 숫자 글꼴」; it was 12.4 in Bender)
//   - phones fold ⚙ / 📖 / ⛶ of the bottom-left corner behind one ⋯ button (the corner covered the 机变 cards' bottom row)
//   - the official pieces still missing: the reconnect mask, the one-button server-lost / solo-resume dialogs, the latency
//     panel and the 卫戍协议 toast (ui/battleArt.js, css/battle-art.css). The 机变 card scroll view: test/ui/playtest6-ui.test.js.

import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { familySource } from '../helpers/sourceFamily.js';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const read = (p) => readFileSync(path.join(ROOT, p), 'utf8');

const { pingTier, soloResumeDue, ReadyTipDialog } = await import('../../public/js/ui/battleArt.js');

describe('bond stack number', () => {
  test('the prefab\'s 16 px on matte_num again, in the HUD number face (12.4 stood in while it drew in Bender)', () => {
    const css = read('public/css/hud-art.css');
    const rule = css.match(/\.gm\.has-hud-art \.bslot \.bond__count \{([^}]*)\}/)[1];
    assert.match(rule, /font-size: calc\(var\(--u\) \* 16\)/);
    assert.match(rule, /min-width: calc\(var\(--u\) \* 42\); height: calc\(var\(--u\) \* 25\)/, 'the matte keeps its size');
  });
});

describe('phones fold the corner tools', () => {
  test('⋯ toggles a tools group holding ⚙ / 📖 / ⛶; a tool\'s tap folds it again', () => {
    const src = familySource('public/js/screens/game.js');
    const corner = src.slice(src.indexOf('<div class=${cx(\'gm__corner'), src.indexOf('${loadArt ?'));
    assert.match(corner, /class=\$\{toolsOpen \? 'gm__gear gm__more is-open' : 'gm__gear gm__more'\} aria-expanded=\$\{String\(toolsOpen\)\}/);
    const tools = corner.slice(corner.indexOf('gm__tools'));
    for (const re of [/setToolsOpen\(false\); setSettingsOpen\(true\)/, /setToolsOpen\(false\); openGuide\(0\)/, /FullscreenButton/]) assert.match(tools, re);
    assert.ok(corner.indexOf('EmoteWheel') < corner.indexOf('gm__more'), '交流 stays outside the fold');
  });

  test('CSS: hidden ⋯ and an unwrapped group by default; on touch phones the group hides until opened', () => {
    const game = read('public/css/screens/game.css');
    assert.match(game, /\.gm__more \{ display: none; \}/);
    assert.match(game, /\.gm__tools \{ display: contents; \}/);
    // any screen: folded while the corner sits over the 机变 cards (it covered the bottom-left card at 1920×1080)
    assert.match(game, /\.gm__corner\.is-over-choice \.gm__more \{ display: grid; \}/);
    assert.match(game, /\.gm__corner\.is-over-choice \.gm__tools:not\(\.is-open\) \{ display: none; \}/);
    const dev = read('public/css/devices.css');
    const block = dev.match(/@media \(max-height: 600px\) and \(pointer: coarse\), \(max-height: 600px\) and \(any-pointer: coarse\),\s*\(max-width: 767px\) and \(pointer: coarse\), \(max-width: 767px\) and \(any-pointer: coarse\) \{([^}]*\}[^}]*\})\s*\}/);
    assert.ok(block, 'the phone block');
    assert.match(block[1], /\.gm__more \{ display: grid; \}/);
    assert.match(block[1], /\.gm__tools:not\(\.is-open\) \{ display: none; \}/);
  });
});

describe('official connection pieces', () => {
  test('latency tiers follow constData pingConds (1 / 60 / 200 ms)', () => {
    assert.equal(pingTier(1), 'low');
    assert.equal(pingTier(59), 'low');
    assert.equal(pingTier(60), 'medium');
    assert.equal(pingTier(199), 'medium');
    assert.equal(pingTier(200), 'high');
    assert.equal(pingTier(null), null);
    const css = read('public/css/battle-art.css');
    for (const [k, c] of [['low', '#7fa826'], ['medium', '#ec7a00'], ['high', '#ff3d3d']]) assert.match(css, new RegExp(`\\.bping__num\\.is-${k} \\{ color: ${c}; \\}`));
  });

  test('solo resume: only on a solo run under way, never at its start or its result', () => {
    for (const phase of ['PREP', 'COMBAT', 'SP_DRAFT', 'ROUND_START', 'FINAL_ASSAULT', 'HIDDEN_CORE', 'SETTLE']) assert.equal(soloResumeDue({ phase }, true), true, phase);
    for (const phase of ['LOBBY', 'INFO_CHECK', 'BAND_DRAFT', 'DIY_CHOOSE', 'BATTLE_CHECK', 'RESULT']) assert.equal(soloResumeDue({ phase }, true), false, phase);
    assert.equal(soloResumeDue({ phase: 'COMBAT' }, false), false, 'co-op: no resume dialog');
    assert.equal(soloResumeDue(null, true), false);
  });

  test('the one-button dialog (auto_chess_only_confirm_view): no cancel button, no check box', () => {
    assert.equal(typeof ReadyTipDialog, 'function');
    const src = read('public/js/ui/battleArt.js');
    assert.match(src, /if \(only\) check = false;/);
    assert.match(src, /\$\{only \? null : html`<button type="button" class="bcd__btn is-cancel"/);
    assert.match(src, /live\.current\.onAnswer\(live\.current\.only, false\)/, 'Esc confirms a one-button dialog');
  });

  test('wiring: the mask replaces the banner while reconnecting in a match; the server-lost dialog holds the match until 确认', () => {
    const banner = read('public/js/ui/connBanner.js');
    assert.match(banner, /if \(conn\.status === 'reconnecting' && inGame && battleArt\('reconnect'\)\.cls\) return html`<\$\{ReconnectMask\} \/>`;/);
    assert.match(banner, /const inGame = useStore\(\(s\) => selectRoute\(s\) === 'game' && !s\.ui\.serverLost\);/, 'no mask over the server-lost dialog');
    assert.match(familySource('public/js/screens/game.js'), /preloadBattleArt\(\['reconnect', 'confirm'\]\)/, 'their sprites load before the server can be gone');
    const main = read('public/js/main.js');
    assert.match(main, /if \(serverLostDue\(store\.get\(\)\)\) \{ serverLost\(text\); return; \}\s*backToLobby\(\);/);
    assert.match(main, /if \(prev\.ui\.serverLost && !s\.ui\.serverLost\) backToLobby\(\);/);
    const game = familySource('public/js/screens/game.js');
    assert.match(game, /serverLostBox \? html`<\$\{OnlyConfirmDialog\} key=\$\{serverLostBox\.text\} text=\$\{serverLostBox\.text\} onOk=\$\{\(\) => store\.patch\('ui', \{ serverLost: null \}\)\} \/>`/);
    assert.match(game, /\$\{paused && !resumeAsk \? html`<\$\{PausedOverlay\}/, 'the pause overlay waits for the resume dialog');
    const hud = read('public/js/ui/hud.js');
    assert.match(hud, /battleArt\('ping'\)\.cls \? html`<\$\{PingPanel\}/);
  });
});

describe('operator card tabs scroll on their own', () => {
  test('the tab pane is a scroll view that takes presses only while it scrolls (bench pads under a short tab stay pressable)', () => {
    const css = read('public/css/hud-art.css');
    assert.match(css, /\.dpanel--chess \.dart__pane \{ flex: 1 1 auto; min-height: 1\.6rem; overflow: hidden auto;/);
    assert.match(css, /padding-bottom: calc\(\.34rem \+ max\(\.56rem, 34px\)\)/, 'its end clears the corner buttons');
    assert.match(css, /\.gm\.has-hud-art \.dpanel--chess \.dart__pane\.is-scroll \{ pointer-events: auto; touch-action: pan-y; \}/);
    assert.match(css, /\.gm\.has-hud-art \.dpanel--chess \.dart__pane \{ pointer-events: none; \}/, 'the 2026-10-06 pass-through stays for the rest');
    // the header and the stats / tiles row pass presses through as well (the right half of a co-op boss prep puts board
    // columns 6–10 under the card): only the tabs and their own buttons / tooltip targets take them (no close button:
    // GitHub #3, maintainer decision 2026-10-14)
    assert.match(css, /\n\.dart__tabs \{ pointer-events: auto; \}/);
    assert.doesNotMatch(css, /dpanel__close/, 'the card has no close button');
    assert.match(css, /\.gm\.has-hud-art \.dpanel--chess :is\(\.dart__head, \.dart__mid\) :is\(button, a, \[title\], \[role="button"\], \.uthumb\) \{ pointer-events: auto; \}/);
    assert.doesNotMatch(css, /\.dart__head, \.dart__mid, \.dart__tabs/, 'the header / stats row no longer take every press');
    // tile widths of the official card (a 16:10 play video, 1920-wide units): 攻击范围 ≈ 110, a bond tile ≈ 91
    assert.match(css, /\.dart__tile, \.dart__tiles \.dbonds \.dbond \{\n  width: \.91rem; height: \.93rem;/);
    assert.match(css, /\.dart__range \{ width: 1\.1rem; \}/);
    const js = read('public/js/ui/detailArt.js');
    assert.match(js, /const edges = useScrollEdges\(paneRef, \[cur\?\.id\]\);/);
    assert.match(js, /ref=\$\{paneRef\} class=\$\{cx\('dart__pane', `dart__pane--\$\{cur\.id\}`, edges\.scroll && 'is-scroll', edges\.up && 'has-up', edges\.down && 'has-down'\)\}/);
  });
});

describe('a stage device\'s card takes the operator card\'s official form (GitHub #3)', () => {
  // the client opens UICharacterInfoPanel on a trap like on an operator (AutoChessHighlightState._OnTileClicked →
  // AutoChessUIPlugin.ReqShowCharacterMenu); maintainer decision 2026-10-14
  test('DetailPanel renders DeviceDetailArt in the .dpanel--chess family while the HUD has its official look', () => {
    const js = read('public/js/ui/detailPanel.js');
    assert.match(js, /const artDevice = detail\.type === 'device' && !!hudArt\(\)\.cls;/);
    assert.match(js, /`dpanel--\$\{detail\.type\}`, \(artDevice \|\| artEnemy \|\| artItem \|\| artToken\) && 'dpanel--chess'/, 'the device card gets the operator card\'s class family: no box, presses pass through');
    assert.match(js, /\$\{detail\.type === 'device' \? html`<\$\{artDevice \? DeviceDetailArt : DeviceDetail\} device=\$\{detail\.device\}/);
    assert.ok(!js.includes('TerrainDetail'), 'no terrain card: the client shows a toast (ui/tileToast.js)');
  });

  test('DeviceDetailArt: the operator card\'s parts — head, stat list, 攻击范围 tile, HP bar, tabs, the scrolling pane', async () => {
    const js = read('public/js/ui/detailArt.js');
    const body = js.slice(js.indexOf('export function DeviceDetailArt('), js.indexOf('/** The first vnode under'));
    assert.ok(body.length > 0);
    for (const cls of ['dart is-device', 'dart__bg', 'dart__head', 'dart__prof', 'dart__name', 'dart__mid', 'dart__stats', 'dart__tile dart__range', 'dart__hp', 'dart__tabs', 'dart__tab']) assert.ok(body.includes(cls), cls);
    assert.match(body, /label: N_\('技能'\)/);
    assert.match(body, /label: N_\('装置机制'\)/);
    assert.match(body, /const edges = useScrollEdges\(paneRef, \[cur\?\.id\]\);/);
    const { DeviceDetailArt } = await import('../../public/js/ui/detailArt.js');
    assert.equal(typeof DeviceDetailArt, 'function');
    const css = read('public/css/hud-art.css');
    assert.match(css, /\.dart\.is-device \.dart__prof \.icon \{/);
  });
});

describe('an enemy\'s card takes the official card form too (GitHub #3)', () => {
  // the client opens no panel for an enemy (AutoChessHighlightState._OnTileClicked finds a Character only; Enemy : Unit
  // is none): the card is the maintainer's choice, in the form of the cards the client does open; maintainer decision
  // 2026-10-14
  test('DetailPanel renders EnemyDetailArt in the .dpanel--chess family while the HUD has its official look', () => {
    const js = read('public/js/ui/detailPanel.js');
    assert.match(js, /const artEnemy = detail\.type === 'enemy' && !!hudArt\(\)\.cls;/);
    assert.match(js, /\(artDevice \|\| artEnemy \|\| artItem \|\| artToken\) && 'dpanel--chess'/, 'no box, presses pass through to the board');
    assert.match(js, /\$\{detail\.type === 'enemy' \? html`<\$\{artEnemy \? EnemyDetailArt : EnemyDetail\} enemy=/);
  });

  test('EnemyDetailArt: head with the icon, rank chips, factions, stat list, red HP bar, tabs 能力 / 说明', async () => {
    const js = read('public/js/ui/detailArt.js');
    const body = js.slice(js.indexOf('export function EnemyDetailArt('), js.indexOf('/** The first vnode under'));
    assert.ok(body.length > 0);
    for (const cls of ["'dart', 'is-enemy'", 'dart__bg', 'dart__head', 'dart__prof', 'dart__name', 'dart__tier', 'dart__factions', 'dart__mid', 'dart__stats', 'dart__hp', 'dart__tabs', 'dart__tab']) assert.ok(body.includes(cls), cls);
    assert.match(body, /label: N_\('能力'\)/);
    assert.match(body, /label: N_\('说明'\)/);
    assert.match(body, /const edges = useScrollEdges\(paneRef, \[cur\?\.id\]\);/);
    const { EnemyDetailArt } = await import('../../public/js/ui/detailArt.js');
    assert.equal(typeof EnemyDetailArt, 'function');
    const css = read('public/css/hud-art.css');
    assert.match(css, /\.dart\.is-enemy\.is-boss \.dart__prof \{/);
    assert.match(css, /\.dart\.is-enemy \.dart__hp > i \{/);
  });
});

// maintainer decision 2026-11-16 (docs/rules/ui.md 「공식 위수협약 UI」 아래 안내 띠): phones show the bottom tip band at its official
// place and size too — the bottom-left folding chip of 2026-11-13 is gone, and no band takes taps (the official one has no fold)
describe('phones show the official bottom tip band', () => {
  test('no media query restyles the band, and BottomTips draws no fold', () => {
    const dir = path.join(ROOT, 'public/css');
    const files = readdirSync(dir, { recursive: true }).filter((f) => String(f).endsWith('.css'));
    let queries = 0;
    for (const f of files) {
      const css = readFileSync(path.join(dir, String(f)), 'utf8');
      for (let i = css.indexOf('@media'); i >= 0; i = css.indexOf('@media', i + 1)) {
        const open = css.indexOf('{', i);
        let depth = 0, j = open;
        for (; j < css.length; j++) { if (css[j] === '{') depth++; else if (css[j] === '}' && --depth === 0) break; }
        if (!/pointer|width|height|orientation|aspect-ratio/.test(css.slice(i, open))) continue; // a screen query, not prefers-*
        queries++;
        assert.doesNotMatch(css.slice(open, j), /\.btip/,
          `${f}: a media query restyles the bottom tip band — phones keep the official band (docs/rules/ui.md 「공식 위수협약 UI」 아래 안내 띠)`);
      }
    }
    assert.ok(queries > 10, 'the sweep read the media queries');
    const css = read('public/css/battle-art.css');
    assert.match(css, /^\.btip \{[^}]*pointer-events: none/m);
    const src = read('public/js/ui/battleArt.js');
    const body = src.slice(src.indexOf('export function BottomTips('), src.indexOf('// ---- waiting for the stage to end'));
    assert.ok(body.length > 200, 'BottomTips found');
    assert.doesNotMatch(body, /onClick|btip__fold|is-chip/, 'the band has no fold (docs/rules/ui.md 「공식 위수협약 UI」 아래 안내 띠)');
  });
});

// docs/rules/ui.md 「공식 위수협약 UI」 아래 안내 띠: img_bg (104 × 54) is a soft-edged sprite whose visible stadium is 33 of
// its 54 (rows 10–42, 10 in from either end, white at 70 %) — a solid 54-tall pill drew the band about 1.6 × too tall
describe('the bottom tip band draws img_bg\'s visible part, not its whole rect', () => {
  test('the 54-tall layout box stays clear; ::after is the 33-tall stadium 10 / 10 / 11 in', () => {
    const css = read('public/css/battle-art.css');
    const pill = css.match(/^\.btip__pill \{[^}]*\}/m)?.[0] || '';
    assert.match(pill, /height: calc\(var\(--pu\) \* 54\)/, 'the layout box keeps the prefab height (icon and text centre in it)');
    assert.doesNotMatch(pill, /background: var\(--tip\)/,
      'the desktop pill box must not be filled: img_bg is transparent outside its 33-tall stadium (docs/rules/ui.md 「공식 위수협약 UI」)');
    const after = css.match(/^\.btip__pill::after \{[^}]*\}/m)?.[0] || '';
    assert.match(after, /inset: calc\(var\(--pu\) \* 10\) calc\(var\(--pu\) \* 10\) calc\(var\(--pu\) \* 11\)/,
      'the visible stadium sits 10 / 10 / 11 inside img_bg (docs/rules/ui.md 「공식 위수협약 UI」)');
    assert.match(after, /color-mix\(in srgb, var\(--tip\) 70%, transparent\)/, 'img_bg\'s stadium is white at 70 % alpha, tinted');
  });
});

describe('规程 mode badge over the ping (mode_info_panel)', () => {
  test('every 规程 mode has the modeinfotitle picture of its modeDifficulty (docs/rules/ui.md 「규정 전투 HUD 모드 표시」)', (t) => {
    const local = (() => { try { return JSON.parse(read('data/local-assets.json')); } catch { return null; } })();
    const group = local?.groups?.['season/act3autochess/modeinfotitle'];
    if (!group) { t.skip('no local client extract (data/local-assets.json season/act3autochess/modeinfotitle)'); return; }
    const modes = JSON.parse(read('data/seasons/act3autochess/config.json')).modes;
    const diffs = new Set(Object.values(modes).map((m) => m.difficulty));
    assert.ok(diffs.has('FAST') && diffs.has('ABYSS'), 'the sweep sees the 规程 modes');
    for (const d of diffs) {
      assert.ok(group[`img_title_mode_${String(d).toLowerCase()}`], `modeDifficulty ${d} has no img_title_mode picture: ModePanel (ui/battleArt.js modePanelArt) would fall back to the tag — see docs/rules/ui.md 「규정 전투 HUD 모드 표시」`);
    }
  });
  test('every 盟约 mode has its modeIcon, which the badge draws in the emblem\'s place (docs/rules/ui.md 「규정 전투 HUD 모드 표시」)', () => {
    const ui = JSON.parse(read('data/assets.json')).ui;
    const modes = Object.values(JSON.parse(read('data/config.json')).modes);
    assert.ok(modes.some((m) => m.difficulty === 'TRAINING') && modes.some((m) => m.difficulty === 'ABYSS'), 'the sweep sees the 盟约 modes');
    for (const m of modes) assert.ok(ui[`modeIcon/mode_${m.difficulty.toLowerCase()}_icon`], `${m.modeId}: no modeIcon for ${m.difficulty} — ModePanel would fall back to the tag`);
    assert.match(read('public/js/ui/battleArt.js'), /const icon = uiUrl\(m, `modeIcon\/mode_\$\{diff\.toLowerCase\(\)\}_icon`\);/);
  });
  test('the HUD draws the badge first and the tag only without it; the ping reads 「{0}ms」 as the CN pingConds', () => {
    const hud = read('public/js/ui/hud.js');
    assert.match(hud, /const modeArt = modePanelArt\(pub\?\.modeId\);/);
    assert.match(hud, /\$\{modeArt \? html`<\$\{ModePanel\}[^`]*`[^}]*\}\s*<\$\{LivePing\} \/>\s*\$\{!modeArt && pub\?\.difficulty \? html`<\$\{DifficultyTag\}/);
    assert.match(read('public/js/ui/battleArt.js'), /data-testid="ping-panel">\$\{num\}ms<\/span>/);
    const pc = JSON.parse(read('data/config.json')).constants.pingConds;
    assert.ok(pc.every((p) => /^<@ping\.\w+>\{0\}<\/>ms$/.test(p.textRaw)), 'the tables\' pingConds still read 「{0}ms」 alone — if they gain words again, PingPanel must draw them');
    assert.match(read('public/css/battle-art.css'), /\.gtop__meta\.has-mode \{ --ui-u: calc\(var\(--exit-h\) \/ 60\); align-self: stretch; justify-content: space-between;/,
      'the badge and the ping stand as high as the exit button');
    assert.match(read('public/css/screens/game.css'), /\.gtop__left \{ --exit-h: \.64rem; --u: calc\(var\(--exit-h\) \/ 69\.8\);/, 'a 64 px plate at 1920 (maintainer decision 2026-12-23)');
    assert.match(read('public/css/screens/game.css'), /\.gtop \.gtop__exit\.btn \{[^}]*width: calc\(var\(--u\) \* 73\.4\); height: calc\(var\(--u\) \* 69\.8\)/, 'the exit button keeps the official picture\'s proportion');
  });
});
