// A kit sound key whose official bank has several files draws one by weight on every play, and every key plays at its bank's
// volume (docs/rules/audio.md 「키트 소리 키의 여러 파일·볼륨」): `sfx.kit[key]` is one file — a leaf's other paths are only
// download fallbacks (tools/assets/plan.mjs soundLeaf) — so 司霆惊蛰's lightning (ON_PROJECTILE_STOP.projectile_char_leizi2_t_1,
// `_ls` / `_lb` 50·50) sounded `_ls` alone, and the bank volumes (承曦格雷伊 S2's 2.5, 斥罪 S2's 0.5 …) were never read.

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import { AudioManager } from '../public/js/audio.js';
import { groupGain } from '../public/js/audioOfficial.js';
import { KIT_HIT_BANKS } from '../tools/assets/kit-sfx.mjs';
import { indexAudio } from '../tools/assets/audio.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const OFFICIAL = path.join(ROOT, '.cache', 'gamedata', 'excel', 'audio_data.json');
const NO_DATA = !existsSync(OFFICIAL) && 'no .cache/gamedata';
const WHY = 'tools/assets/kit-sfx.mjs kitHitOr / kitHitVolumes, docs/rules/audio.md 「키트 소리 키의 여러 파일·볼륨」';
const man = JSON.parse(readFileSync(path.join(ROOT, 'data', 'assets.json'), 'utf8'));
const sfx = man.audio.sfx;
const file = (/** @type {unknown} */ u) => String(u).split('/').pop()?.toLowerCase();

test('every kit key of a bank of several files lists them with their weights and volumes (sfx.kitOr); a one-file key its volume (sfx.kitVol)', { skip: NO_DATA }, () => {
  const audio = indexAudio(JSON.parse(readFileSync(OFFICIAL, 'utf8')));
  const seen = { or: [], vol: [] };
  for (const [key, bank] of Object.entries(KIT_HIT_BANKS)) {
    if (typeof sfx.kit[key] !== 'string') continue;
    const snd = audio.soundsOf(bank).filter((x) => x.path);
    const files = [...new Set(snd.map((x) => x.path))];
    if (files.length > 1) {
      seen.or.push(key);
      const want = files.map((p) => {
        const xs = snd.filter((x) => x.path === p);
        return [file(p), Math.round(xs.reduce((a, x) => a + x.w, 0) * 1000) / 1000, xs[0].vol];
      });
      const got = (sfx.kitOr?.[key] ?? []).map((/** @type {any} */ x) => [file(x.u), x.w, x.v ?? 1]);
      assert.deepEqual(got, want, `${key} (${bank}): its bank's files, else the manager plays only ${file(sfx.kit[key])} — ${WHY}`);
      assert.equal(sfx.kitVol?.[key], undefined, `${key}: its files carry their own volumes — ${WHY}`);
    } else {
      const v = snd[0]?.vol ?? 1;
      if (v !== 1) seen.vol.push(key);
      assert.equal(sfx.kitVol?.[key] ?? 1, v, `${key} (${bank}): its bank volume — ${WHY}`);
      assert.equal(sfx.kitOr?.[key], undefined, `${key}: one file`);
    }
  }
  assert.ok(seen.or.includes('leizi2:thunder'), `司霆惊蛰's lightning was checked (${seen.or.join(', ')})`);
  assert.ok(seen.vol.includes('greyy2:s2on') && seen.vol.includes('judge:s2hit'), `the volumes were checked (${seen.vol.join(', ')})`);
});

test('a kit key of a bank with an empty entry sounds by its chance (sfx.kitP)', { skip: NO_DATA }, () => {
  const audio = indexAudio(JSON.parse(readFileSync(OFFICIAL, 'utf8')));
  const want = Object.fromEntries(Object.entries(KIT_HIT_BANKS).map(([key, bank]) => [key, audio.mixOf(audio.bank(bank))?.p]).filter(([, p]) => Number.isFinite(p)));
  assert.deepEqual(sfx.kitP, want, 'tools/assets/kit-sfx.mjs kitHitChances');
  assert.equal(want['acpion:s3on'], 0.1, '郁金香 S3\'s ON: 10 of 100');
  for (const [r, n] of [[0.05, 1], [0.5, 0]]) {
    const { a, played } = recorder(r);
    a._kitSound('acpion:s3on');
    assert.equal(played.length, n, `roll ${r}`);
  }
});

/** An AudioManager on the committed manifest whose _play records the file and the volume it was handed. */
function recorder(r) {
  const a = new AudioManager({ win: null, getManifest: () => man, random: () => r });
  a.ctx = /** @type {any} */ ({ currentTime: 0 }); // any: a stand-in context, _play is replaced
  /** @type {{ f: string | undefined, volume: number, bank: unknown }[]} */
  const played = [];
  a._play = (/** @type {string} */ url, /** @type {any} */ o) => { played.push({ f: file(url), volume: o.volume, bank: o.bank }); return () => {}; };
  return { a, played };
}

test('the manager: 司霆惊蛰\'s lightning sounds _ls or _lb by the roll (50·50, _lb at 0.9), one bank list for both', () => {
  const g = groupGain(sfx.kitGrp['leizi2:thunder']);
  const at = (/** @type {number} */ r) => { const { a, played } = recorder(r); a._kitSound('leizi2:thunder', 0.15); return played; };
  assert.deepEqual(at(0), [{ f: 'p_atk_lzxqlkl_ls.mp3', volume: g, bank: 'kit:leizi2:thunder' }]);
  assert.deepEqual(at(0.49), [{ f: 'p_atk_lzxqlkl_ls.mp3', volume: g, bank: 'kit:leizi2:thunder' }]);
  assert.deepEqual(at(0.5), [{ f: 'p_atk_lzxqlkl_lb.mp3', volume: g * 0.9, bank: 'kit:leizi2:thunder' }]);
  assert.deepEqual(at(0.99), [{ f: 'p_atk_lzxqlkl_lb.mp3', volume: g * 0.9, bank: 'kit:leizi2:thunder' }]);
});

test('the manager: a one-file key plays at its group gain × its bank volume (承曦格雷伊 S2 on 2.5, 斥罪 S2 hit 0.5; a key of volume 1 as before)', () => {
  const vol = (/** @type {string} */ k) => { const { a, played } = recorder(0); a._kitSound(k); return played[0]?.volume; };
  assert.equal(vol('greyy2:s2on'), groupGain(sfx.kitGrp['greyy2:s2on']) * 2.5);
  assert.equal(vol('judge:s2hit'), groupGain(sfx.kitGrp['judge:s2hit']) * 0.5);
  assert.equal(vol('leizi2:s1'), groupGain(sfx.kitGrp['leizi2:s1']));
});
