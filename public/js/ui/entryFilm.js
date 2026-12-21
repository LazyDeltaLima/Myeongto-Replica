// The 卫戍协议：盟约 entry animation (ui/allianceScene.js) before the title screen, on every page load, with the event's
// sound as the recording has it: the entry cue act1autochess_g_ui_load at video 1.686 s, then the lobby music from its
// very start at 2.144 s with audio.js's own 0.8 s fade-in (a cross-correlation of the recording's soundtrack against the
// official files: r 0.988 / 0.998, nothing else is in it). A fresh page may not play sound before a user gesture, so a
// black 点击进入 card waits for the tap that unlocks it (audio.js listens for the same gesture), then the film runs.
// Volumes / mute are the settings' (sfx · bgm channels). A tap / click / key skips. Whether the film plays is decided once,
// when the title is entered: a phone that is portrait then gets no film, and turning it landscape later does not
// start one. Reduced motion, or a sprite that fails to load, gets no film (the title screen shows at once). Never over
// a room or a match: the route is watched from the card on, and a session restored into a room / a match while the card
// waits or the film runs takes the overlay down at once, silences the cue and hands the music back to that screen.
// main.js calls playEntryFilm once at boot with the season on screen, and each season plays its own event's film: 盟约
// this one, 规程 its hub's entry clip (ui/clipFilm.js: the official keyframes; its cue autochess_b_ui_load_3, the hub
// music as the clip ends, and the clip's hub part played on the title screen as the film fades), another season none.
// Ported by hand from upstream 0.3.3 (GPL-3.0, the entry film of upstream PR #878 by @isomerpoi); upstream's own lobby
// music (audio.setLobbyTrack) is not taken.
import { store, selectRoute } from '../store.js';
import { audio, resolveBgm } from '../audio.js';
import { data } from '../data.js';
import { reducedMotion } from './device.js';
import { mountAllianceIntro, preloadSprites, setCycleOrigin, INTRO_AUDIO, INTRO_SPAN } from './allianceScene.js';
import { hasClipFilm, loadClipFilm, mountClipFilm, titleReveal, FILM_AUDIO, FILM_END, FILM_OFF } from './clipFilm.js';
import { seasonOf, DEFAULT_SEASON } from '../../../shared/seasons.js';
import { t } from '../../../shared/i18n.js';
import { scriptOf } from '../../../shared/i18nPacks.js';
/** @import { AudioManager } from '../audio.js' */
/** @import { LoadedFilm } from './clipFilm.js' */

// The cue for a manifest that does not list it: the manifest's own entry (audio.sfx.ui.load) carries the content hash, so
// the worker answers it from a finished download (upstream #725).
const ENTRY_SFX = '/assets/audio/sfx/customse/act1autochess/act1autochess_g_ui_load.mp3';
// the cue against the music as the recording mixes them (cue ×0.28, music ×0.18 of their files), at the default
// volumes (sfx 0.8 → ×0.576, bgm 0.6 → ×0.198 in audio.js _applyVolumes)
const SFX_GAIN = 0.54;

const CSS = `
.spa-entry{position:fixed;inset:0;z-index:2147483647;width:100vw;height:100vh;max-width:none;max-height:none;margin:0;padding:0;
  border:0;outline:0;overflow:hidden;background:#000;cursor:pointer;color:#dfe9ea}
.spa-entry::backdrop{background:transparent}
.spa-entry__gate{position:absolute;inset:0;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:10px;
  font-family:Bender,"Microsoft YaHei","Noto Sans SC",sans-serif;color:#dfe9ea;animation:spa-pulse 1.8s ease-in-out infinite}
.spa-entry__gate b{font:700 22px/1 "Microsoft YaHei","Noto Sans SC",sans-serif;letter-spacing:.4em;padding-left:.4em}
.spa-entry__gate i{font-style:normal;font-size:12px;letter-spacing:.5em;color:#47c9a9}
@keyframes spa-pulse{0%,100%{opacity:.55}50%{opacity:1}}
.spa-entry__skip{position:absolute;right:3%;bottom:3.5%;z-index:2;font:12px/1 "Microsoft YaHei","Noto Sans SC",sans-serif;
  letter-spacing:.2em;color:rgba(220,240,236,.45);pointer-events:none;transition:opacity .3s}`;

const mq = (/** @type {string} */ q) => { try { return !!globalThis.matchMedia(q).matches; } catch { return false; } };
/** A phone / tablet: a coarse (touch) pointer and no mouse. */
const touchDevice = () => (mq('(pointer: coarse)') || mq('(any-pointer: coarse)')) && !mq('(any-pointer: fine)');
/** Phones play the opening in landscape (in portrait the game shows its rotate hint; a 16:9 film would be a strip). */
function phoneReady() {
  return globalThis.innerWidth > globalThis.innerHeight;
}

/**
 * Decode the cue (and warm the lobby music) while the pictures load; null when nothing can be heard now.
 * @param {string} cueKey the cue's name in the manifest's audio.sfx.ui @param {string|null} fallback its path when unlisted
 * @param {string|null} season the season whose lobby track follows
 */
async function prepareSound(cueKey, fallback, season) {
  const ctx = audio.ctx;
  if (!ctx || ctx.state !== 'running' || audio.volumes?.muted) return null;
  const manifest = data.get('assets');
  const track = resolveBgm(manifest, 'lobby', season);
  const listed = manifest?.audio?.sfx?.ui?.[cueKey];
  const cue = typeof listed === 'string' && listed ? listed : fallback;
  /** @template T @param {T} p @returns {Promise<Awaited<T> | null>} */
  const wait = (p) => Promise.race([Promise.resolve(p).catch(() => null), /** @type {Promise<null>} */ (new Promise((r) => setTimeout(() => r(null), 2500)))]);
  const [sfx] = await Promise.all([wait(cue ? audio._buffer(cue) : null), wait(track?.intro ? audio._buffer(track.intro) : null), wait(track ? audio._buffer(track.loop) : null)]);
  return { sfx };
}

/**
 * A season's film for run(): its pictures (preload), its scene (mount: render(T) / destroy, grain optional), its span
 * in its own seconds (from → to, the cover fading from fadeAt), its sound (cue key, when the cue and the music start),
 * and what it does as it starts and ends.
 * @typedef {{ render: (T: number) => void, destroy: () => void, grain?: () => void }} FilmScene  a mounted film; a film
 *   with grainUntil has grain()
 * @typedef {{ label: string, preload: (ms: number) => Promise<boolean>, mount: (host: HTMLElement) => FilmScene,
 *   span: { from: number, fadeAt: number, to: number }, cue: { key: string, fallback: string|null, at: number },
 *   bgmAt: number, season: string|null, clear?: boolean, onStart?: (t0: number) => void, onEnd?: () => void,
 *   grainUntil?: number }} Film
 */

/**
 * 盟约: the event's opening rebuilt from its recording (ui/allianceScene.js).
 * @param {typeof mountAllianceIntro} [mount] @returns {Film}
 */
export function allianceFilm(mount = mountAllianceIntro) {
  return {
    label: t('卫戍协议') + t('：') + t('盟约'),
    preload: (ms) => preloadSprites(undefined, ms),
    mount,
    span: INTRO_SPAN,
    cue: { key: 'load', fallback: ENTRY_SFX, at: INTRO_AUDIO.sfxAt },
    bgmAt: INTRO_AUDIO.bgmAt,
    season: null,
    grainUntil: 3.2,
    // the backdrop under the opening shows the same moment of the cycle
    onStart: (t0) => setCycleOrigin(t0 + (3.12 - INTRO_SPAN.from) * 1000),
  };
}

/**
 * A later season: its hub's entry clip (ui/clipFilm.js). The dialog is see-through once the film is up (the film's
 * own black back covers the page until it fades), and the clip's hub part plays on the title screen under it.
 * @param {string} season @returns {Film}
 */
export function clipSeasonFilm(season) {
  let loaded = /** @type {LoadedFilm | null} */ (null), reveal = /** @type {ReturnType<typeof titleReveal> | null} */ (null);
  return {
    label: t('卫戍协议') + t('：') + t('规程'),
    preload: async (ms) => { loaded = await loadClipFilm(season, ms); return !!loaded; },
    mount: (host) => {
      const scene = mountClipFilm(host, /** @type {LoadedFilm} */ (loaded));
      reveal = titleReveal(/** @type {LoadedFilm} */ (loaded).film);
      return {
        render: (T) => { scene.render(T); reveal?.render(T); },
        destroy: () => { scene.destroy(); reveal?.clear(); reveal = null; },
      };
    },
    span: { from: 0, fadeAt: FILM_OFF, to: FILM_END },
    cue: { key: 'load3', fallback: null, at: FILM_AUDIO.sfxAt },
    bgmAt: FILM_AUDIO.bgmAt,
    season,
    clear: true,
    onEnd: () => { reveal?.clear(); reveal = null; },
  };
}

/** The film of the season on screen, or null (a season whose film is not extracted). @param {unknown} season */
export function filmFor(season) {
  const id = seasonOf(season);
  if (id === DEFAULT_SEASON) return allianceFilm();
  return hasClipFilm(id) ? clipSeasonFilm(id) : null;
}
/**
 * Hold the screen's music for the opening: the playing track fades out and every playBgm meanwhile is only remembered;
 * the release starts the remembered (else the last) track from its top — audio.js's own start, fade-in included.
 * Null when the music cannot play now.
 * @param {AudioManager} [a] the audio manager (tests pass a stand-in)
 * @returns {(() => void) | null} the release
 */
export function holdBgm(a = audio) {
  if (!a.ctx || Object.prototype.hasOwnProperty.call(a, 'playBgm')) return null;
  // the key and its season (resolveBgm): a key alone played the default season's lobby track after 规程's film
  /** @type {{ key: string | null, season: string | null } | undefined} */
  let asked;
  /** @param {string | null} key @param {string | null} [season] */
  const placeholder = (key, season = null) => { asked = { key, season }; };
  a.playBgm = placeholder;
  try { ++a.bgmToken; a._fadeOutBgm(); } catch { /* ignore */ }
  let held = true;
  return () => {
    if (!held) return;
    held = false;
    if (a.playBgm === placeholder) delete /** @type {{ playBgm?: unknown }} */ (a).playBgm;
    const { key, season } = asked ?? { key: a.lastBgmKey ?? 'lobby', season: a.bgmSeason ?? null };
    try { a.playBgm(key, season); } catch { /* ignore */ }
  };
}

let playing = false;

/**
 * @param {() => boolean} allowed  false once the film must go (a room / a match, the caller's skip)
 * @param {Film} film
 */
function run(allowed, film) {
  if (playing || !allowed()) return;
  playing = true;
  if (!document.getElementById('spa-entry-style')) {
    const st = document.createElement('style');
    st.id = 'spa-entry-style';
    st.textContent = CSS;
    document.head.append(st);
  }
  // a modal <dialog>: the top layer, so it also covers the fullscreen prompt (fullscreen-guide.js, a modal dialog too)
  const el = document.createElement('dialog');
  el.className = 'spa-entry';
  el.setAttribute('aria-label', film.label);
  el.innerHTML = '<span class="spa-entry__skip"></span>';
  /** @type {ChildNode} */ (el.firstChild).textContent = t('点击跳过');
  const locked = !(audio.ctx && audio.ctx.state === 'running');
  const skipLabel = /** @type {HTMLElement} */ (el.querySelector('.spa-entry__skip'));
  let gate = Promise.resolve(), gateKey = /** @type {(() => void) | null} */ (null);
  if (locked) {
    skipLabel.style.opacity = '0';
    const card = document.createElement('div');
    card.className = 'spa-entry__gate';
    card.innerHTML = '<b></b><i>TAP TO START</i>';
    /** @type {ChildNode} */ (card.firstChild).textContent = t('点击进入');
    // the Latin line is a decoration under a CJK prompt; a Latin translation already says it
    if (scriptOf(t('点击进入')) === 'alphabetic') /** @type {ChildNode} */ (card.lastChild).remove();
    el.append(card);
    gate = new Promise((resolve) => {
      const go = () => {
        removeEventListener('keydown', go, true);
        card.remove(); skipLabel.style.opacity = '';
        // audio.js creates / resumes the context on this same gesture; give it a moment to start running
        const until = performance.now() + 600;
        const wait = () => (audio.ctx?.state === 'running' || performance.now() > until ? resolve() : setTimeout(wait, 30));
        setTimeout(wait, 0);
      };
      gateKey = go;
      el.addEventListener('pointerdown', go, { once: true });
      addEventListener('keydown', go, true);
    });
  }
  document.body.append(el);
  try { el.showModal(); } catch { el.setAttribute('open', ''); }

  let scene = /** @type {FilmScene | null} */ (null), raf = 0, release = /** @type {(() => void) | null} */ (null), bgmTimer = 0, done = false,
    src = /** @type {{ node: AudioBufferSourceNode, gain: GainNode, when: number } | null} */ (null);
  const cleanup = () => {
    cancelAnimationFrame(raf);
    try { scene?.destroy(); } catch { /* ignore */ }
    try { film.onEnd?.(); } catch { /* ignore */ }
    try { el.close(); } catch { /* ignore */ }
    el.remove();
    playing = false;
  };
  /** @param {'end' | 'skip' | 'leave'} how 'end' (the film ran out), 'skip' (a tap / key) or 'leave' (the route left the title / lobby) */
  const finish = (how) => {
    if (done) return;
    done = true;
    unwatch();
    clearTimeout(bgmTimer);
    removeEventListener('keydown', onKey, true);
    if (gateKey) removeEventListener('keydown', gateKey, true);
    if (how === 'leave') {
      // a restored room / match: nothing of the film may sit over it or be heard in it.
      // stop() throws InvalidStateError when its time is before the scheduled start, which used to skip the
      // disconnect in the same try and let the cue play inside the match. Disconnect first; stop on its own,
      // at a time that is not before that start.
      const cue = src;
      try { cue?.gain.disconnect(); } catch { /* ignore */ }
      try {
        if (cue?.node) {
          const now = audio.ctx?.currentTime ?? cue.when ?? 0;
          cue.node.stop(cue.when == null ? now : Math.max(now, cue.when));
        }
      } catch { /* ignore */ }
      release?.(); // the music goes back to audio.js, which plays the new screen's track
      cleanup();
      return;
    }
    release?.();
    if (how === 'skip') {
      // a skip: the cue stops with the picture (the music starts now, from its top); a cue not started yet is cut off
      // like the leave's (a fade-out stop before its start time would throw and let it play)
      const cue = src, now = audio.ctx?.currentTime ?? 0;
      if (cue?.node && cue.when != null && now < cue.when) {
        try { cue.gain.disconnect(); } catch { /* ignore */ }
        try { cue.node.stop(cue.when); } catch { /* ignore */ }
      } else {
        try { cue?.gain.gain.setTargetAtTime(0, now, 0.08); cue?.node.stop(now + 0.5); } catch { /* ignore */ }
      }
      el.style.transition = 'opacity .3s ease';
      el.style.opacity = '0';
      el.style.pointerEvents = 'none';
      setTimeout(cleanup, 320);
    } else cleanup();
  };
  const onKey = () => finish('skip');
  el.addEventListener('cancel', (e) => { e.preventDefault(); if (!locked) finish('skip'); }); // Esc skips like any other key
  // skipping is armed once the film runs (the gate's own tap must not skip it)
  const armSkip = () => { el.addEventListener('pointerdown', () => finish('skip')); addEventListener('keydown', onKey, true); };
  // the route, from the card on: a session restored into a room / a match takes the film down at once
  const unwatch = store.subscribe(() => { if (!done && !allowed()) finish('leave'); });

  const fonts = document.fonts?.load
    ? Promise.race([Promise.all(['300 40px Bender', '400 40px Bender'].map((f) => document.fonts.load(f).catch(() => null))), new Promise((r) => setTimeout(r, 1200))])
    : null;
  const pictures = film.preload(3000);
  gate.then(() => Promise.all([pictures, fonts, prepareSound(film.cue.key, film.cue.fallback, film.season)])).then((res) => {
    if (done) return;
    // a sprite that 404'd (or never loaded) is not a film: take the cover down instead of playing blank frames
    if (!res || res[0] !== true) { finish('end'); return; }
    if (!allowed()) { finish('leave'); return; }
    const sound = res[2];
    armSkip();
    try { scene = film.mount(el); } catch (err) { console.warn('[intro] could not start', err); finish('end'); return; }
    if (film.clear) el.style.background = 'transparent';
    const { from, fadeAt, to } = film.span;
    const lead = 0.04;
    const t0 = performance.now() + lead * 1000; // the film's second `from` is on screen at t0
    film.onStart?.(t0);
    if (sound && audio.ctx?.state === 'running') {
      const ctx = audio.ctx;
      if (sound.sfx && audio.sfxGain) {
        try {
          const node = ctx.createBufferSource(), gain = ctx.createGain();
          node.buffer = sound.sfx; gain.gain.value = SFX_GAIN;
          node.connect(gain); gain.connect(audio.sfxGain);
          const when = ctx.currentTime + lead + (film.cue.at - from);
          node.start(when);
          src = { node, gain, when };
        } catch { /* ignore */ }
      }
      release = holdBgm();
      // audio.js starts a track 50 ms after it is asked for
      if (release) bgmTimer = setTimeout(() => release?.(), Math.max(0, (lead + film.bgmAt - from - 0.05) * 1000));
    }
    const frame = () => {
      if (done) return;
      const T = from + (performance.now() - t0) / 1000;
      if (T >= to) { finish('end'); return; }
      if (film.grainUntil && T < film.grainUntil) /** @type {() => void} */ (/** @type {FilmScene} */ (scene).grain)();
      /** @type {FilmScene} */ (scene).render(Math.max(from, T));
      const fade = Math.min(1, Math.max(0, (T - fadeAt) / (to - fadeAt)));
      el.style.opacity = (1 - fade).toFixed(3);
      if (fade > 0) { el.style.pointerEvents = 'none'; skipLabel.style.opacity = '0'; }
      raf = requestAnimationFrame(frame);
    };
    scene.render(from);
    raf = requestAnimationFrame(frame);
  });
}

/**
 * Play the film once per page load, before the title screen — also when a reload lands in the lobby; never over a
 * room or a match, never under reduced motion, and never unless every sprite actually loads. A phone that is
 * portrait when this is called does not play it later, after a rotation.
 * @param {{ skip?: () => boolean, season?: string|null, mount?: typeof mountAllianceIntro }} [opts]  skip() → true when
 *   it must not (or no longer) play; season: the season on screen (its film, filmFor; default 盟约); mount: 盟约's
 *   scene (tests pass a stand-in)
 */
export async function playEntryFilm(opts = {}) {
  const { skip = () => false, season = DEFAULT_SEASON, mount } = opts;
  // reduced motion, or a page driven by automation (the browser tests: it waits for a tap and covers the page for
  // seconds) unless the driver asks for it (a screen check sets __SP_ENTRY_FILM__ before the page loads)
  if (reducedMotion() || (globalThis.navigator?.webdriver === true && globalThis.__SP_ENTRY_FILM__ !== true)) return;
  // once, as the title is entered — a later rotation does not get a second look
  if (touchDevice() && !phoneReady()) return;
  try { await Promise.all([data.load('assets'), data.load('local').catch(() => null)]); } catch { return; }
  const allowed = () => { const r = selectRoute(store.get()); return r !== 'room' && r !== 'game' && !skip(); };
  if (!allowed()) return;
  const film = seasonOf(season) === DEFAULT_SEASON && mount ? allianceFilm(mount) : filmFor(season);
  if (!film) return;
  // a short look: the title is already on screen, so a film that would only cover it seconds later is skipped this
  // time (the sprites it did load are cached for the next page load)
  let pictures;
  try { pictures = await film.preload(1200); } catch { return; }
  if (pictures !== true || !allowed()) return;
  run(allowed, film);
}
