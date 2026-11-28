// Two banks that share a sound file play with their own cap, popOldest and pitch (docs/rules/audio.md 「효과음 재생: 피치·동시
// 재생 상한」): the file table `sfx.bank` keeps the first bank's values, every other place that plays the file from a bank with
// other values carries its own (tools/assets/skill-mode-sfx.mjs bankPlayTable → sitePlays), and public/js/audio.js plays
// those first. The client caps by bank (SoundFXBank.Play), not by file.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { AudioManager } from '../public/js/audio.js';
import { bankPlayTable, bankOr } from '../tools/assets/skill-mode-sfx.mjs';
import { indexAudio } from '../tools/assets/audio.mjs';

const WHY = 'docs/rules/audio.md 「효과음 재생: 피치·동시 재생 상한」';
const man = JSON.parse(readFileSync(new URL('../data/assets.json', import.meta.url), 'utf8'));
const sfx = man.audio.sfx;

/** A leaf of one file (plan.mjs leaf) built from `paths`, which `leafPaths` remembers. */
function leafOf(leafPaths, rel, paths) {
  const l = { alts: [{ rel, urls: [`https://x/${rel}`] }] };
  leafPaths.set(l, paths);
  return l;
}

test('bankPlayTable: the file keeps its first bank\'s values; every other bank that plays it carries its own', () => {
  const A = ['a'], B = ['b']; // two banks' path lists of the same file
  const plays = new Map([[A, [0.9, 1.1, 1, 1]], [B, [0.9, 1.1, 2, 1]]]);
  const audio = { playOf: (/** @type {string[]} */ p) => plays.get(p) ?? null };
  const lp = new WeakMap();
  const f = 'audio/sfx/x.mp3';
  const tree = {
    ui: { buy: leafOf(lp, f, A) },
    battle: { tokenDeploy: leafOf(lp, f, B) },
    kit: { 'liberty:force': leafOf(lp, f, B) },
    units: { e1: { hit: leafOf(lp, f, A), die: leafOf(lp, f, B), skills: { 1: leafOf(lp, f, B) }, modes: { 2: { hit: leafOf(lp, f, B) } },
      cues: [{ at: 'd', u: leafOf(lp, f, B), or: [{ u: leafOf(lp, f, B), w: 1 }, { u: leafOf(lp, f, A), w: 1 }] }],
      loops: { 0: { url: leafOf(lp, f, B) } } } },
  };
  const table = bankPlayTable(audio, lp, tree);
  assert.deepEqual(table, { '/assets/audio/sfx/x.mp3': [0.9, 1.1, 1, 1] }, 'the file table: the first bank met (ui.buy)');
  const t = /** @type {any} */ (tree); // any: the tree with the written values
  assert.deepEqual(t.pl, { battle: { tokenDeploy: [0.9, 1.1, 2, 1] }, kit: { 'liberty:force': [0.9, 1.1, 2, 1] } }, `named sounds: sfx.pl — ${WHY}`);
  assert.deepEqual(t.units.e1.pl, { die: [0.9, 1.1, 2, 1], skills: { 1: [0.9, 1.1, 2, 1] }, modes: { 2: { hit: [0.9, 1.1, 2, 1] } } }, 'a unit\'s named sounds: its pl, like grp');
  assert.deepEqual(t.units.e1.cues[0].pl, [0.9, 1.1, 2, 1], 'a cue: its own pl');
  assert.deepEqual(t.units.e1.cues[0].or.map((/** @type {any} */ x) => x.pl ?? null), [[0.9, 1.1, 2, 1], null], 'a weighted file of the first bank\'s values carries none');
  assert.deepEqual(t.units.e1.loops[0].pl, [0.9, 1.1, 2, 1]);
  assert.equal(t.ui.pl, undefined, 'the first bank\'s place carries nothing');
});

test('bankPlayTable stops on a place audio.js does not read, and on two battle sounds of one file that disagree', () => {
  const A = ['a'], B = ['b'];
  const plays = new Map([[A, [1, 1, 1, 1]], [B, [1, 1, 2, 1]]]);
  const audio = { playOf: (/** @type {string[]} */ p) => plays.get(p) ?? null };
  const lp = new WeakMap();
  const f = 'audio/sfx/x.mp3';
  assert.throws(() => bankPlayTable(audio, lp, { ui: { buy: leafOf(lp, f, A) }, snap: { x: { y: leafOf(lp, f, B) } } }),
    /snap\.x\.y .*no reader/, 'an unknown place is an error, not a silent first-bank value');
  assert.throws(() => bankPlayTable(audio, lp, { battle: { a: leafOf(lp, f, A), b: leafOf(lp, f, B) } }), /two battle sounds/);
});

test('a weighted file of a bank plays as that bank (audio.mjs fileOf), not as the first bank that sounds the file', () => {
  const s = (pitch) => ({ asset: 'Audio/Sound_Beta_2/Player/p_imp/p_imp_x', weight: 1, minPitch: pitch, maxPitch: pitch, minVolume: 1, maxVolume: 1 });
  const s2 = { asset: 'Audio/Sound_Beta_2/Player/p_imp/p_imp_y', weight: 1, minPitch: 1, maxPitch: 1, minVolume: 1, maxVolume: 1 };
  const audio = indexAudio({ soundFXBanks: [
    { name: 'battle.ON_ABILITY_HIT.char_a.attack', sounds: [s(1)], maxSoundAllowed: 1, popOldest: true },
    { name: 'battle.ON_ABILITY_HIT.char_b.attack', sounds: [s(0.8), s2], maxSoundAllowed: 3, popOldest: false },
  ] });
  const or = bankOr(audio, 'battle.ON_ABILITY_HIT.char_b.attack', (p) => p);
  assert.ok(or && or.length === 2);
  assert.deepEqual(audio.playOf(or[0].u), [0.8, 0.8, 3, 0], `its own bank's pitch and cap — ${WHY}`);
  assert.deepEqual(audio.playOf([or[0].u[0]]), [1, 1, 1, 1], 'a path-only spec (a list of its own): the first bank\'s');
});

test('the committed manifest: 포로 풀림 keeps its cap of 2 beside 머드락\'s Occupy (1); 소환물 배치음 its 2 beside MAGIC\'s 손에 놓기 (1)', () => {
  const force = sfx.kit['liberty:force'];
  assert.equal(sfx.bank[force]?.[2], 1, 'the file table: 머드락 Occupy HIT first (cap 1)');
  assert.deepEqual(sfx.pl?.kit?.['liberty:force']?.slice(2, 4), [2, 1], `ON_BUFF_START.enemy_liberty_force: two at a time, popOldest — ${WHY}`);
  assert.equal(sfx.battle.tokenDeploy, sfx.ui.buy, 'b_char_tokenset: one file, two banks');
  assert.deepEqual(sfx.bank[sfx.ui.buy].slice(2, 4), [1, 1]);
  assert.deepEqual(sfx.pl?.battle?.tokenDeploy?.slice(2, 4), [2, 1]);
  assert.deepEqual(sfx.units.char_102_texas.kd['1'][0].pl?.slice(2, 4), [5, 0], '텍사스\'s skill impact: its bank\'s 5, no popOldest');
});

/** An AudioManager on the committed manifest whose _play records the url and the own values it was handed. */
function recorder() {
  const a = new AudioManager({ win: null, getManifest: () => man, random: () => 0 });
  a.ctx = /** @type {any} */ ({ currentTime: 0 }); // any: a stand-in context, _play is replaced
  /** @type {{ url: string, play: unknown }[]} */
  const played = [];
  a._play = (/** @type {string} */ url, /** @type {{ play?: unknown }} */ o) => { played.push({ url, play: o?.play ?? null }); return () => {}; };
  return { a, played };
}

test('every place of the committed manifest with its own values hands them to _play (unit sounds, cues, named sounds)', () => {
  let n = 0;
  const seen = new Set();
  /** @param {string} what @param {string} url @param {unknown} want @param {{ url: string, play: unknown }[]} played */
  const check = (what, url, want, played) => {
    const p = played.find((x) => x.url === url);
    assert.ok(p, `${what}: ${url} did not play`);
    assert.deepEqual(p.play, want, `${what}: its own bank's values — ${WHY}`);
    n += 1;
  };
  for (const [id, u] of Object.entries(sfx.units)) {
    const kind = id.startsWith('enemy_') ? 'enemy' : id.startsWith('token_') || id.startsWith('trap_') ? 'token' : 'op';
    const side = kind === 'enemy' ? 'enemy' : 'ally';
    for (const [k, v] of Object.entries(/** @type {any} */ (u).pl ?? {})) {
      const { a, played } = recorder();
      if (k === 'die') {
        a.handleBattleEvents([['spawn', { id: 1, spine: id, defId: id, kind, side }], ['die', 1, 'killed']]);
        check(`${id} die`, u.die, v, played);
      } else if (k === 'born') {
        a.playDeploySfx({ def: id, side, kind: kind === 'op' ? 'op' : 'token' });
        check(`${id} born`, u.born, v, played);
      } else if (k === 'skills') {
        for (const [i, w] of Object.entries(v)) { played.length = 0; a.unit(id, 'skill', 1, Number(i)); check(`${id} skills[${i}]`, u.skills[i], w, played); }
      } else if (k === 'modes') {
        for (const [m, o] of Object.entries(v)) {
          for (const [r, w] of Object.entries(o)) {
            played.length = 0;
            a.unit(id, /** @type {any} */ (r), 1, null, Number(m)); // any: the role names of the manifest
            check(`${id} modes[${m}].${r}`, u.modes[m][r], w, played);
          }
        }
      } else {
        a.unit(id, /** @type {any} */ (k), 1, null); // any: the role names of the manifest
        // an operator's skill-mode file is not its normal attack (normalAttackSfx): the role sounds through its mode / cue
        if (!played.length && (k === 'attack' || k === 'hit')) { seen.add(`skip ${k}`); continue; }
        check(`${id} ${k}`, u[k], v, played);
      }
      seen.add(k);
    }
    // cues and weighted files (cueFile)
    const walk = (/** @type {any} */ o) => {
      if (!o || typeof o !== 'object') return;
      if (typeof o.u === 'string' && o.at && Array.isArray(o.pl) && !o.or) {
        const { a, played } = recorder();
        a._playCue(id, o, true);
        check(`${id} cue`, o.u, o.pl, played);
        seen.add('cue');
      }
      if (typeof o.u === 'string' && o.at && Array.isArray(o.or)) {
        for (const x of o.or) {
          if (!Array.isArray(x.pl)) continue;
          const { a, played } = recorder();
          a._playCue(id, { at: o.at, or: [x] }, true);
          check(`${id} weighted file`, x.u, x.pl, played);
          seen.add('or');
        }
      }
      for (const [k, x] of Object.entries(o)) if (k !== 'pl') walk(x);
    };
    walk(u);
  }
  for (const [k, v] of Object.entries(sfx.pl?.kit ?? {})) { const { a, played } = recorder(); a._kitSound(k); check(`kit ${k}`, sfx.kit[k], v, played); seen.add('kit'); }
  for (const [k, v] of Object.entries(sfx.pl?.battle ?? {})) { const { a, played } = recorder(); a.battle(k); check(`battle ${k}`, sfx.battle[k], v, played); seen.add('battle'); }
  // a summon's deploy sound (deploySfxUrl → tokenDeploy) is known by its url
  const { a, played } = recorder();
  a.playDeploySfx({ def: 'token_none', side: 'ally', kind: 'token' });
  check('a summon\'s deploy', sfx.battle.tokenDeploy, sfx.pl.battle.tokenDeploy, played);
  for (const k of ['die', 'born', 'skills', 'skill', 'modes', 'hit', 'attack', 'on', 'cue', 'or', 'kit', 'battle']) assert.ok(seen.has(k), `the sweep met ${k}`);
  assert.ok(n > 250, `${n} places checked`);
});

test('the real _play and its limiter: 포로 풀림 twice keeps both, the third cuts the oldest (its bank\'s 2, not the file\'s 1)', async () => {
  /** @type {{ stopped: boolean, onended: (() => void) | null }[]} */
  const sources = [];
  const a = new AudioManager({ win: null, getManifest: () => man, random: () => 0 });
  a.ctx = /** @type {any} */ ({ // any: a stand-in AudioContext with the calls _play makes
    currentTime: 0,
    createGain: () => ({ gain: { value: 1 }, connect() {}, disconnect() {} }),
    createBufferSource: () => {
      const s = { buffer: null, playbackRate: { value: 1 }, onended: /** @type {(() => void) | null} */ (null), stopped: false,
        connect() {}, disconnect() {}, start() {}, stop() { this.stopped = true; this.onended?.(); } };
      sources.push(s);
      return s;
    },
  });
  a.sfxGain = /** @type {any} */ ({}); // any: a stand-in output node
  a._buffer = async () => /** @type {any} */ ({ duration: 0 }); // any: a stand-in AudioBuffer
  const tick = () => new Promise((r) => setTimeout(r, 0));
  a._kitSound('liberty:force'); await tick();
  a._kitSound('liberty:force'); await tick();
  assert.deepEqual(sources.map((s) => s.stopped), [false, false], `two at a time — ${WHY}`);
  a._kitSound('liberty:force'); await tick();
  assert.deepEqual(sources.map((s) => s.stopped), [true, false, false], 'the third cuts the oldest (popOldest)');
  assert.equal(a.limiter.count('kit:liberty:force'), 2);
});
