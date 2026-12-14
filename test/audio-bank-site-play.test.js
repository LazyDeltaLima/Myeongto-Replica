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
  /** @type {{ url: string, play: unknown, bank?: string | null }[]} */
  const played = [];
  a._play = (/** @type {string} */ url, /** @type {{ play?: unknown, bank?: string | null }} */ o) => { played.push({ url, play: o?.play ?? null, bank: o?.bank ?? null }); return () => {}; };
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
  // a kit key's weighted files (sfx.kitOr, audio.js _kitFile): the roll lands on each file with its own values
  for (const [k, or] of Object.entries(sfx.kitOr ?? {})) {
    const tot = or.reduce((/** @type {number} */ s, /** @type {any} */ x) => s + x.w, 0);
    let before = 0;
    for (const x of or) {
      const r = (before + x.w / 2) / tot;
      before += x.w;
      if (!Array.isArray(x.pl)) continue;
      const { a, played } = recorder();
      a.random = () => r;
      a._kitSound(k);
      check(`kit ${k} weighted file`, x.u, x.pl, played);
    }
  }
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

// One unit's two cues of one file from two banks keep two limiter lists (2026-11-28): the cue carries its bank (`b`,
// tools/assets/skill-mode-sfx.mjs cueBanks) and audio.js _playCue holds it to that bank's list — the client caps in the bank
// (SoundFXBank.Play), not per model and file.
test('bankPlayTable gives every cue the bank its leaf came from (`b`): one per bank, the same across units, none for skillOr', () => {
  const snd = (rel) => ({ asset: `Audio/Sound_Beta_2/Player/p_imp/${rel}`, weight: 1, minPitch: 1, maxPitch: 1, minVolume: 1, maxVolume: 1 });
  const audio = indexAudio({ soundFXBanks: [
    { name: 'battle.ON_ABILITY_HIT.char_a.attack', sounds: [snd('p_imp_x')], maxSoundAllowed: 2, popOldest: true },
    { name: 'battle.ON_PROJECTILE_HIT.projectile_rain', sounds: [snd('p_imp_x'), snd('p_imp_y')], maxSoundAllowed: 5, popOldest: false },
  ] });
  const hitBank = audio.bank('battle.ON_ABILITY_HIT.char_a.attack'), rain = 'battle.ON_PROJECTILE_HIT.projectile_rain';
  assert.equal(audio.nameOf(hitBank), 'battle.ON_ABILITY_HIT.char_a.attack');
  assert.equal(audio.nameOf(['player/p_imp/p_imp_x.mp3']), null, 'a list of no bank (a path-only spec)');
  const lp = new WeakMap();
  const f = 'audio/sfx/player/p_imp/p_imp_x.mp3';
  const or = /** @type {any[]} */ (bankOr(audio, rain, (p) => p)).map((x) => ({ ...x, u: leafOf(lp, `audio/sfx/${x.u[0]}`, x.u) })); // any: bankOr's entries, their u a path list here
  const tree = /** @type {any} */ ({ units: { // any: the tree with the written values
    char_a: { cues: [{ at: 'd', u: leafOf(lp, f, hitBank) }], kd: { 1: [{ at: 'd', u: leafOf(lp, f, audio.bank(rain)) }] },
      skillOr: { 0: [{ u: leafOf(lp, f, audio.bank(rain)), w: 1 }] } },
    enemy_b: { cues: [{ at: 'd', u: leafOf(lp, f, audio.bank(rain)), or }] },
  } });
  bankPlayTable(audio, lp, tree);
  const { char_a: a, enemy_b: b } = tree.units;
  assert.ok(Number.isInteger(a.cues[0].b) && Number.isInteger(a.kd[1][0].b), 'both cues carry a bank');
  assert.notEqual(a.cues[0].b, a.kd[1][0].b, `the attack's HIT and the projectile's HIT are two banks of one file — ${WHY}`);
  assert.equal(b.cues[0].b, a.kd[1][0].b, 'one bank, one list: another model that plays it shares it');
  assert.deepEqual(b.cues[0].or.map((/** @type {any} */ x) => x.b), [a.kd[1][0].b, a.kd[1][0].b], 'a weighted file: its own bank (audio.mjs fileOf)'); // any: a written entry
  assert.equal(a.skillOr[0][0].b, undefined, 'skillOr: the skill sound reads it, one bank per skill already');
  assert.equal(tree.banks, undefined, 'only an identity: no names in the manifest');
});

test('the committed manifest: 텍사스\'s normal impact and skill impact are one file of two banks; every cue carries its bank', () => {
  const t = sfx.units.char_102_texas;
  const hit = t.cues.find((/** @type {any} */ c) => c.at === 'd'), kd = t.kd['1'][0]; // any: a manifest cue
  assert.equal(hit.u, kd.u, 'p_imp_sword_n');
  assert.ok(Number.isInteger(hit.b) && Number.isInteger(kd.b) && hit.b !== kd.b, `two banks, two lists — ${WHY}`);
  /** @type {string[]} */
  const missing = [];
  let n = 0;
  const walk = (/** @type {any} */ o, /** @type {string} */ at, /** @type {string} */ k) => { // any: any manifest node
    if (!o || typeof o !== 'object' || k === 'skillOr' || k === 'pl') return;
    if (!Array.isArray(o) && typeof o.u === 'string') { n += 1; if (!Number.isInteger(o.b)) missing.push(at); }
    for (const [kk, x] of Object.entries(o)) walk(x, `${at}.${kk}`, kk);
  };
  for (const [id, u] of Object.entries(sfx.units)) walk(u, id, '');
  assert.deepEqual(missing, [], `a cue without its bank shares the model+file list (audio.js _playCue) — audio.mjs nameOf does not know the list it was built from; ${WHY}`);
  assert.ok(n > 2000, `${n} cues`);
});

test('every cue of the committed manifest plays under its bank\'s limiter list (_playCue → bank:<b>)', () => {
  let n = 0;
  for (const [id, u] of Object.entries(sfx.units)) {
    const walk = (/** @type {any} */ o, /** @type {string} */ k) => { // any: any manifest node
      if (!o || typeof o !== 'object' || k === 'skillOr' || k === 'pl') return;
      if (!Array.isArray(o) && typeof o.u === 'string' && Number.isInteger(o.b)) {
        const cues = Array.isArray(o.or) ? o.or.map((/** @type {any} */ x) => ({ at: o.at ?? 'a', or: [x], want: x.b ?? o.b })) : [{ ...o, at: o.at ?? 'a', p: 1, want: o.b }]; // any: a weighted file
        for (const c of cues) {
          const { a, played } = recorder();
          a._playCue(id, c, true);
          assert.equal(played[0]?.bank, `bank:${c.want}`, `${id}: ${played[0]?.url ?? o.u} — its bank's list — ${WHY}`);
          n += 1;
        }
      }
      for (const [kk, x] of Object.entries(o)) if (kk !== 'or') walk(x, kk);
    };
    walk(u, '');
  }
  assert.ok(n > 2000, `${n} cues played`);
});

test('the real _playCue and its limiter: 텍사스\'s normal impact cuts none of its skill impacts (two banks, not one list)', async () => {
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
  const t = sfx.units.char_102_texas;
  const hit = t.cues.find((/** @type {any} */ c) => c.at === 'd'), kd = t.kd['1'][0]; // any: a manifest cue
  for (let i = 0; i < 3; i += 1) { a._playCue('char_102_texas', kd, true); await tick(); }
  a._playCue('char_102_texas', hit, false); await tick();
  a._playCue('char_102_texas', hit, false); await tick();
  assert.deepEqual(sources.map((s) => s.stopped), [false, false, false, false, false],
    `the normal impact (cap 2, popOldest) cuts none of the three skill impacts — ${WHY}`);
  assert.equal(a.limiter.count(`bank:${kd.b}`), 3);
  assert.equal(a.limiter.count(`bank:${hit.b}`), 2);
  a._playCue('char_102_texas', hit, false); await tick();
  assert.deepEqual(sources.map((s) => s.stopped), [false, false, false, true, false, false], 'its own third cuts its own oldest');
});

// The sounds outside the cues are held to their bank's list too (2026-11-28): a unit's named sound carries its bank's number at
// the same path of `sfx.units[id].bk`, an extra one-shot and an end sound their own `b` (skill-mode-sfx.mjs cueBanks), and
// audio.js plays them under `bank:<b>` — one list for every model that plays the bank and for its cues (SoundFXBank.Play).
test('bankPlayTable numbers a unit\'s named sounds (`bk`), its extra one-shots and end sounds (`b`) in the cues\' list', () => {
  const snd = (rel) => ({ asset: `Audio/Sound_Beta_2/Player/p_imp/${rel}`, weight: 1, minPitch: 1, maxPitch: 1, minVolume: 1, maxVolume: 1 });
  const audio = indexAudio({ soundFXBanks: [
    { name: 'battle.ON_ABILITY_HIT.char_a.attack', sounds: [snd('p_imp_x')], maxSoundAllowed: 2, popOldest: true },
    { name: 'battle.ON_SKILL_START.skcom_x', sounds: [snd('p_imp_y')], maxSoundAllowed: 1, popOldest: true },
    { name: 'battle.ON_SKILL_FINISH.skchr_a_1', sounds: [snd('p_imp_z')], maxSoundAllowed: 1, popOldest: true },
  ] });
  const hit = audio.bank('battle.ON_ABILITY_HIT.char_a.attack'), start = audio.bank('battle.ON_SKILL_START.skcom_x');
  const fin = audio.bank('battle.ON_SKILL_FINISH.skchr_a_1');
  const lp = new WeakMap();
  const f = (/** @type {string[]} */ p) => leafOf(lp, `audio/sfx/${p[0]}`, p);
  const tree = /** @type {any} */ ({ units: { // any: the tree with the written values
    char_a: { hit: f(hit), skills: { 1: f(start) }, modes: { 1: { hit: f(hit) } }, cues: [{ at: 'd', u: f(hit) }],
      extras: { 1: [{ url: f(start) }, { url: f(start), stop: 0.2 }] }, ends: { 1: { url: f(fin) } },
      dub: { kr: { skills: { 1: { url: f(start) } } } }, attack: leafOf(lp, 'audio/sfx/p.mp3', ['p.mp3']) },
    char_b: { skill: f(start) },
  } });
  bankPlayTable(audio, lp, tree);
  const { char_a: a, char_b: b } = tree.units;
  assert.ok(Number.isInteger(a.bk?.hit), `a named sound: its bank at the same path of bk — ${WHY}`);
  assert.equal(a.bk.hit, a.cues[0].b, 'a named sound and a cue of one bank: one list');
  assert.equal(a.bk.modes[1].hit, a.bk.hit);
  assert.equal(b.bk.skill, a.bk.skills[1], 'a shared skill start: one list for every model that casts it');
  assert.equal(a.extras[1][0].b, a.bk.skills[1], 'an extra one-shot: its own b');
  assert.equal(a.extras[1][1].b, undefined, 'a held extra (startSkillLoop, no cap): none');
  assert.ok(Number.isInteger(a.ends[1].b) && a.ends[1].b !== a.bk.hit, 'an end sound: its own bank');
  assert.equal(a.dub.kr.skills[1].b, undefined, 'a dub: none (another bank)');
  assert.equal(a.bk.attack, undefined, 'a leaf of no known bank (a path-only spec): none');
});

test('the committed manifest: every named, extra and end sound of a unit plays under its bank\'s limiter list', () => {
  /** @type {string[]} */
  const bad = [];
  let n = 0;
  /** @param {string} what @param {unknown} b @param {{ bank?: string | null }[]} played */
  const check = (what, b, played) => {
    if (!Number.isInteger(b)) { bad.push(`${what}: no bank number`); return; }
    if (!played.some((p) => p.bank === `bank:${b}`)) bad.push(`${what}: ${played.map((p) => p.bank).join()}`);
    n += 1;
  };
  for (const [id, u] of Object.entries(sfx.units)) {
    const x = /** @type {any} */ (u); // any: a manifest unit entry, read field by field
    for (const k of ['attack', 'hit', 'skill']) {
      if (typeof x[k] !== 'string' || x.skillOr) continue;
      const { a, played } = recorder();
      a.unit(id, /** @type {any} */ (k), 1, null); // any: the role names of the manifest
      if (!played.length && (k === 'attack' || k === 'hit')) continue; // a skill-mode file (normalAttackSfx) or a silent roll
      check(`${id} ${k}`, x.bk?.[k], played);
    }
    for (const [i, url] of Object.entries(x.skills ?? {})) {
      if (typeof url !== 'string' || x.skillOr) continue;
      const { a, played } = recorder();
      a.unit(id, 'skill', 1, Number(i));
      if (played.length) check(`${id} skills[${i}]`, x.bk?.skills?.[i], played);
    }
    for (const [m, o] of Object.entries(x.modes ?? {})) {
      for (const r of ['attack', 'hit', 'on']) {
        if (typeof o?.[r] !== 'string') continue;
        const { a, played } = recorder();
        a.unit(id, /** @type {any} */ (r), 1, null, Number(m)); // any: the role names of the manifest
        if (played.length) check(`${id} modes[${m}].${r}`, x.bk?.modes?.[m]?.[r], played);
      }
    }
    if (typeof x.die === 'string') {
      const { a, played } = recorder();
      const kind = id.startsWith('enemy_') ? 'enemy' : id.startsWith('token_') || id.startsWith('trap_') ? 'token' : 'op';
      a.handleBattleEvents([['spawn', { id: 1, spine: id, defId: id, kind, side: kind === 'enemy' ? 'enemy' : 'ally' }], ['die', 1, 'killed']]);
      if (played.some((p) => p.url === x.die)) check(`${id} die`, x.bk?.die, played.filter((p) => p.url === x.die));
    }
    if (typeof x.born === 'string' && !id.startsWith('enemy_')) {
      const { a, played } = recorder();
      a.playDeploySfx({ def: id, side: 'ally', kind: id.startsWith('char_') ? 'op' : 'token' });
      if (played.some((p) => p.url === x.born)) check(`${id} born`, x.bk?.born, played.filter((p) => p.url === x.born));
    }
    for (const [i, l] of Object.entries(x.extras ?? {})) {
      for (const e of l) {
        if (Number.isFinite(e.stop)) continue;
        const { a, played } = recorder();
        a.setFieldUnits([{ id: 1, kind: 'op', side: 'ally', spine: id, defId: 'chess_x', skillIndex: Number(i) }]);
        a.handleBattleEvents([['skill', 1, 1]]);
        check(`${id} extras[${i}]`, e.b, played.filter((p) => p.url === e.url));
      }
    }
    for (const [i, e] of Object.entries(x.ends ?? {})) {
      const { a, played } = recorder();
      a.setFieldUnits([{ id: 1, kind: 'op', side: 'ally', spine: id, defId: 'chess_x', skillIndex: Number(i) }]);
      a.handleBattleEvents([['skill', 1, 1]]);
      played.length = 0;
      a.handleBattleEvents([['skill', 1, 0]]);
      check(`${id} ends[${i}]`, e.b, played.filter((p) => p.url === e.url));
    }
  }
  assert.deepEqual(bad, [], `a unit's sound outside the cues on its model's list cuts or is cut by the wrong sounds — ${WHY}`);
  assert.ok(n > 1500, `${n} sounds played`);
});

test('the real limiter: 고프닉 and its variant share one attack bank (cap 2, popOldest); 텍사스\'s hit and its impact cue one list', async () => {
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
  const g1 = /** @type {any} */ (sfx.units.enemy_2002_bearmi), g2 = /** @type {any} */ (sfx.units.enemy_2002_bearmi_2); // any: manifest entries
  assert.ok(Number.isInteger(g1.bk?.attack) && g1.bk.attack === g2.bk?.attack, 'one bank (battle.ON_ABILITY_START …bearmi)');
  a.unit('enemy_2002_bearmi', 'attack', 1); await tick();
  a.unit('enemy_2002_bearmi_2', 'attack', 2); await tick();
  a.unit('enemy_2002_bearmi', 'attack', 3); await tick();
  assert.deepEqual(sources.map((s) => s.stopped), [true, false, false], `two models, one bank: the third cuts the oldest — ${WHY}`);
  assert.equal(a.limiter.count(`bank:${g1.bk.attack}`), 2);
  const t = /** @type {any} */ (sfx.units.char_102_texas); // any: a manifest entry
  const cue = t.cues.find((/** @type {any} */ c) => c.at === 'd'); // any: a manifest cue
  assert.equal(t.bk?.hit, cue.b, '텍사스\'s hit and its impact cue: one bank');
  sources.length = 0;
  a._playCue('char_102_texas', cue, false); await tick();
  a.unit('char_102_texas', 'hit', 'h1'); await tick();
  a._playCue('char_102_texas', cue, false); await tick();
  assert.deepEqual(sources.map((s) => s.stopped), [true, false, false], 'its third (cap 2, popOldest) cuts the oldest across both');
});
