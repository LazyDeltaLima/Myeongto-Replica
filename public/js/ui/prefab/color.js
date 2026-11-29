// Colours of the official theme prefabs (prefabs.json stores #RRGGBB / #RRGGBBAA).

/** #RRGGBB / #RRGGBBAA → [r, g, b, a] (0–255, a 0–1); white when unreadable. @param {string|null|undefined} hex */
export function parseHex(hex) {
  const m = /^#([0-9a-f]{6})([0-9a-f]{2})?$/i.exec(String(hex || ''));
  if (!m) return [255, 255, 255, 1];
  const n = parseInt(m[1], 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255, m[2] ? parseInt(m[2], 16) / 255 : 1];
}

/** Base colour with a pose's channel overrides (0–1). @param {string|null|undefined} hex @param {{ r?: number, g?: number, b?: number, a?: number }|null|undefined} over */
export function mixColor(hex, over) {
  const [r, g, b, a] = parseHex(hex);
  if (!over) return [r, g, b, a];
  return [
    over.r != null ? Math.round(over.r * 255) : r,
    over.g != null ? Math.round(over.g * 255) : g,
    over.b != null ? Math.round(over.b * 255) : b,
    over.a != null ? over.a : a,
  ];
}

// The CSS filter matrices (Filter Effects 1: sepia, saturate, hue-rotate; sRGB, each step clamped to 0–1)
const SEPIA = [[0.393, 0.769, 0.189], [0.349, 0.686, 0.168], [0.272, 0.534, 0.131]];
const LUM = [0.213, 0.715, 0.072];
/** @param {number[][]} m @param {number[]} v @param {boolean} clamp */
const apply = (m, v, clamp) => m.map((r) => {
  const y = r[0] * v[0] + r[1] * v[1] + r[2] * v[2];
  return clamp ? Math.min(1, Math.max(0, y)) : y;
});
/** @param {number} a */
const sepiaM = (a) => SEPIA.map((r, i) => r.map((k, j) => (i === j ? 1 - a : 0) + k * a));
/** @param {number} s */
const saturateM = (s) => [0, 1, 2].map((i) => [0, 1, 2].map((j) => LUM[j] + (i === j ? 1 - LUM[j] : -LUM[j]) * s));
/** @param {number} deg */
function hueM(deg) {
  const c = Math.cos(deg * Math.PI / 180), s = Math.sin(deg * Math.PI / 180);
  return [
    [0.213 + c * 0.787 - s * 0.213, 0.715 - c * 0.715 - s * 0.715, 0.072 - c * 0.072 + s * 0.928],
    [0.213 - c * 0.213 + s * 0.143, 0.715 + c * 0.285 + s * 0.140, 0.072 - c * 0.072 - s * 0.283],
    [0.213 - c * 0.213 - s * 0.787, 0.715 - c * 0.715 + s * 0.715, 0.072 + c * 0.928 + s * 0.072],
  ];
}
/** @param {number[]} v */
const lum = (v) => LUM[0] * v[0] + LUM[1] * v[1] + LUM[2] * v[2];
/** @param {number[][]} m @param {number[]} y 3×3 m·d = y (Cramer); null when singular */
function solve3(m, y) {
  /** @param {number[][]} a */
  const det = (a) => a[0][0] * (a[1][1] * a[2][2] - a[1][2] * a[2][1]) - a[0][1] * (a[1][0] * a[2][2] - a[1][2] * a[2][0])
    + a[0][2] * (a[1][0] * a[2][1] - a[1][1] * a[2][0]);
  const d = det(m);
  if (!Number.isFinite(d) || Math.abs(d) < 1e-12) return null;
  return [0, 1, 2].map((c) => det(m.map((r, i) => r.map((k, j) => (j === c ? y[i] : k)))) / d);
}

/**
 * @typedef {{ x: number, sep: number, sat: number, deg: number }} TintSteps
 * brightness(0) invert(x) sepia(sep), then hue-rotate(deg) and saturate(sat) — the order that keeps the step between
 * inside 0–1 (towards grey first when sat < 1, last when it grows)
 */
/** @param {TintSteps} p @param {boolean} clamp @returns {number[]} 0–1 */
export function tintSteps(p, clamp = true) {
  let v = apply(sepiaM(p.sep), [p.x, p.x, p.x], clamp);
  if (p.sat >= 1) v = apply(saturateM(p.sat), apply(hueM(p.deg), v, clamp), clamp);
  else v = apply(hueM(p.deg), apply(saturateM(p.sat), v, clamp), clamp);
  return v;
}

/**
 * The CSS filter that paints a white (or any) mask sprite in exactly `hex` (each channel within one level), for an
 * `<img>` that CSS cannot tint with a colour: black (brightness 0), the grey of the target's luminance (invert), a
 * tint (sepia — less when the target is so light it would clip), then the target's hue and chroma (hue-rotate and
 * saturate both keep the luminance; a grey is the invert alone). Solved from the filter matrices, so a theme colour from prefabs.json `colors`
 * needs no hand-tuned chain (docs/rules/ui.md 「우르수스 단결단 테마 HUD」). null for an unreadable colour.
 * @param {string|null|undefined} hex #RRGGBB (an alpha byte is ignored)
 * @returns {string|null}
 */
export function tintFilter(hex) {
  if (!/^#[0-9a-f]{6}([0-9a-f]{2})?$/i.test(String(hex || ''))) return null;
  const [r, g, b] = parseHex(hex);
  const t = [r / 255, g / 255, b / 255];
  if (r === g && g === b) return `brightness(0) invert(${+(r / 255).toFixed(5)})`; // a grey needs no hue
  /** @param {number} a */
  const unitOf = (a) => sepiaM(a).map((row) => row[0] + row[1] + row[2]);
  // the most sepia whose grey of the target's luminance stays below 1 on every channel (a clipped step loses the hue)
  /** @param {number} a */
  const clips = (a) => Math.max(...unitOf(a)) * lum(t) / lum(unitOf(a)) > 1 - 1e-4;
  let sep = 1;
  if (clips(1)) {
    let lo = 0, hi = 1;
    for (let i = 0; i < 20; i++) { const mid = (lo + hi) / 2; if (clips(mid)) hi = mid; else lo = mid; }
    sep = Math.floor(lo * 1e4) / 1e4;
  }
  const unit = unitOf(sep);
  // first guess: the sepia's chroma turned and scaled onto the target's (hue-rotate = L + cos·A + sin·B on the chroma)
  const x0 = lum(t) / lum(unit);
  const c0 = unit.map((k) => (k - lum(unit)) * x0);
  const ct = t.map((k) => k - lum(t));
  const A = [[0.787, -0.715, -0.072], [-0.213, 0.285, -0.072], [-0.213, -0.715, 0.928]];
  const B = [[-0.213, -0.715, 0.928], [0.143, 0.140, -0.283], [-0.787, 0.715, 0.072]];
  const a = apply(A, c0, false), bv = apply(B, c0, false);
  /** @param {number[]} u @param {number[]} w */
  const dot = (u, w) => u[0] * w[0] + u[1] * w[1] + u[2] * w[2];
  const den = dot(a, a) * dot(bv, bv) - dot(a, bv) ** 2;
  const al = den ? (dot(a, ct) * dot(bv, bv) - dot(bv, ct) * dot(a, bv)) / den : 0;
  const be = den ? (dot(bv, ct) * dot(a, a) - dot(a, ct) * dot(a, bv)) / den : 0;
  /** @type {TintSteps} */
  let p = { x: x0, sep, sat: Math.hypot(al, be), deg: Math.atan2(be, al) * 180 / Math.PI };
  // then Newton on the unclamped chain over (x, sat, deg): the rounded matrix constants keep the luminance only nearly
  const keys = /** @type {const} */ (['x', 'sat', 'deg']);
  const step = [1e-6, 1e-6, 1e-4];
  for (let it = 0; it < 4; it++) {
    const f = tintSteps(p, false).map((k, i) => k - t[i]);
    const cols = keys.map((k, j) => tintSteps({ ...p, [k]: p[k] + step[j] }, false).map((v, i) => (v - t[i] - f[i]) / step[j]));
    const d = solve3([0, 1, 2].map((i) => [cols[0][i], cols[1][i], cols[2][i]]), f.map((k) => -k));
    if (!d || d.some((k) => !Number.isFinite(k))) break;
    p = { ...p, x: p.x + d[0], sat: p.sat + d[1], deg: p.deg + d[2] };
  }
  const x = +Math.min(1, Math.max(0, p.x)).toFixed(5), sat = +Math.max(0, p.sat).toFixed(5), deg = +p.deg.toFixed(3);
  const hs = sat >= 1 ? `hue-rotate(${deg}deg) saturate(${sat})` : `saturate(${sat}) hue-rotate(${deg}deg)`;
  return `brightness(0) invert(${x}) sepia(${sep}) ${hs}`;
}

/**
 * How much of a box one dissolve of a dissolve shader leaves (0–1) at threshold `th`: the double-dissolve shader and
 * UI-Fx-Common keep a pixel by smoothstep(saturate((d − th) / smooth)) of its dissolve texture's red d (1 − d when
 * reverted; a missing texture reads white, d = 1) — 공식 클라에서 확인. CSS has no per-pixel threshold, so a textured
 * dissolve is drawn as its mean over a noise taken as even on 0–1 (it thins away as a fade, not grain by grain). Used by
 * ui/shopArt.js (the upgrade box's outline) and ui/prefab/particles.js (the countdown's light).
 * @param {{ smooth?: number[], revert?: number[], tex?: number[] }} dd @param {number} i 0 or 1 @param {number} th
 */
export function dissolveCover(dd, i, th) {
  const s = Math.max(1e-4, Number(dd.smooth?.[i] ?? 1));
  const keep = (/** @type {number} */ d) => { const x = Math.max(0, Math.min(1, (d - th) / s)); return x * x * (3 - 2 * x); };
  if (!dd.tex?.[i]) return keep(dd.revert?.[i] ? 0 : 1);
  const n = 64;
  let sum = 0;
  for (let j = 0; j < n; j++) sum += keep((j + 0.5) / n);
  return sum / n;
}
