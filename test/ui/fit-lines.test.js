// The bond popup's member names (docs/rules/ui.md 「정비 화면 HUD」 맹약 팝업 「구성원 이름」): the official
// char_name_text (112.39×35.52, 16) wraps and its MultilineBestFit takes the font down one whole size at a time until the
// wrapped lines fit the box's height. Without it a three-line name (리드 더 플레임 섀도우) ran over the next row's
// portraits. ui/fitLine.js fitLines does the fit; the box is the CSS max-height.

import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { fitLines } from '../../public/js/ui/fitLine.js';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const read = (p) => readFileSync(path.join(ROOT, p), 'utf8');
const WHY = 'docs/rules/ui.md 「정비 화면 HUD」 맹약 팝업 「구성원 이름」: char_name_text wraps and MultilineBestFit shrinks the font until the lines fit 35.52';

/**
 * A stand-in element: `width` px of text at 1 px font, wrapped in `boxW`, lines of 1.1 × font, `pad` px above and below.
 * @param {{ width: number, boxW: number, fs: number, maxH: string, pad: number }} o
 */
function fakeName({ width, boxW, fs, maxH, pad }) {
  const style = { fontSize: '' };
  const size = () => (style.fontSize ? parseFloat(style.fontSize) : fs);
  const el = {
    style,
    get scrollHeight() { const f = size(); return Math.round(Math.ceil((width * f) / boxW) * 1.1 * f + 2 * pad); },
  };
  const cs = () => ({ fontSize: `${size()}px`, maxHeight: maxH, paddingTop: `${pad}px`, paddingBottom: `${pad}px`, boxSizing: 'border-box', borderTopWidth: '0px', borderBottomWidth: '0px' });
  return { el, cs, size };
}

describe('MultilineBestFit (ui/fitLine.js fitLines)', () => {
  /** @param {ReturnType<typeof fakeName>} f */
  const run = (f) => {
    const was = globalThis.getComputedStyle;
    globalThis.getComputedStyle = /** @type {typeof getComputedStyle} */ (/** @type {unknown} */ (() => f.cs()));
    try { fitLines(/** @type {HTMLElement} */ (/** @type {unknown} */ (f.el)), { sizes: 16 }); } finally { globalThis.getComputedStyle = was; }
    return f.size();
  };
  const u = 1.5; // px per official unit at 1920×1080
  const box = { boxW: 112 * u, fs: 16 * u, maxH: `${(35.52 + 8) * u}px`, pad: 4 * u };

  test('a name that wraps to three lines at 16 goes down whole sizes until its lines fit the 35.52 box', () => {
    const got = run(fakeName({ ...box, width: 2.2 * 112 * u / (16 * u) }));
    assert.ok(got < 16 * u, `the font did not shrink — ${WHY}`);
    assert.ok(Math.abs(got / u - Math.round(got / u)) < 1e-9, `${got / u} units: the client's sizes are whole — ${WHY}`);
    const lines = Math.ceil((2.2 * 112 * u / (16 * u)) * got / (112 * u));
    assert.ok(lines * 1.1 * got <= 35.52 * u + 1, `${lines} lines at ${got / u} overflow the box — ${WHY}`);
    assert.equal(run(fakeName({ ...box, width: 2.2 * 112 * u / (16 * u) })) / u, 14, 'the largest size that fits (two lines at 14, the client steps down from 16)');
  });

  test('one or two lines at 16 keep 16; a box without max-height (the CSS fallback look) is left alone', () => {
    assert.equal(run(fakeName({ ...box, width: 0.5 * 112 * u / (16 * u) })), 16 * u);
    assert.equal(run(fakeName({ ...box, width: 1.8 * 112 * u / (16 * u) })), 16 * u);
    assert.equal(run(fakeName({ ...box, maxH: 'none', width: 3 * 112 * u / (16 * u) })), 16 * u);
  });

  test('the popup wires it: the official look gives the name its box, every name fits by fitLines', () => {
    const css = read('public/css/hud-art.css').replace(/\/\*[\s\S]*?\*\//g, '');
    const rule = css.match(/\.gm\.has-hud-art \.bpop__mname \{([^}]*)\}/)?.[1] || '';
    assert.match(rule, /max-height: calc\(var\(--u\) \* \(35\.52 \+ 8\)\)/, `the box: char_name_text's 35.52 plus the 4 + 4 ink padding — ${WHY}`);
    assert.match(rule, /padding: calc\(var\(--u\) \* 4\) 0/, `the padding the max-height counts — ${WHY}`);
    assert.match(rule, /white-space: normal/, `the name wraps (horizontal overflow Wrap) — ${WHY}`);
    const js = read('public/js/ui/bondStrip.js');
    assert.match(js, /fitLinesRef\('\.bpop__mname', \{ sizes: 16 \}\)/, `char_name_text is 16 — ${WHY}`);
    assert.match(js, /<span key=\$\{name\} class="bpop__mname" ref=\$\{fitMemberName\}>/, `the name span fits on mount, a new name remounts — ${WHY}`);
  });
});
