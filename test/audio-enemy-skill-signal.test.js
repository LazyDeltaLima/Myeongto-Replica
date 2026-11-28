// test/audio-enemy-skill-signal.test.js — an enemy skill's sound signal (docs/rules/audio.md 「적 소리」 적 스킬의 신호 id,
// 2026-11-28): EnemySkill.AssignData signals a skill `'{enemy id}.{name}'` only when its EnemySkill sets `_addEnemyIdToSignalId`,
// else by its bare GameObject name (tools/local-extract/char_audio.py → local-char-audio.json `skillSig`, read by
// tools/assets/skill-mode-sfx.mjs enemySkillCues). “自在” (enemy_1517_xi): its second form's 纬地经天 mark
// (CrossAttackMarkReborn, an AbilityParallelGroup — child i signals `.{i + 1}`) sounds battle.ON_ABILITY_START.CrossAttackMarkReborn.1
// as it is cast; the mark buffs' own audioSignal enemy_xi_mark_audio has no bank, so the marks themselves are silent.

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import { AudioManager, statusSoundKey } from '../public/js/audio.js';
import { enemySkillCues, loadCharAudio } from '../tools/assets/skill-mode-sfx.mjs';
import { indexAudio } from '../tools/assets/audio.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const OFFICIAL = path.join(ROOT, '.cache', 'gamedata', 'excel', 'audio_data.json');
const NO_DATA = !existsSync(OFFICIAL) && 'no .cache/gamedata';
const manifest = JSON.parse(readFileSync(path.join(ROOT, 'data', 'assets.json'), 'utf8'));
const file = (u) => String(u).split('/').pop();
const leaf = (paths) => (paths?.length ? `/x/${file(paths[0])}` : null);

test('enemySkillCues: the bare skill name for a skill without _addEnemyIdToSignalId (skillSig 0), the enemy id before it otherwise', () => {
  const banks = {
    'battle.ON_ABILITY_START.Mark.1': 'bare_start', 'battle.ON_ABILITY_START.enemy_x.Mark.1': 'own_start',
    'battle.ON_ABILITY_ON.enemy_x.Boom': 'own_on', 'battle.ON_ABILITY_ON.Boom': 'bare_on',
  };
  const audio = indexAudio({ soundFXBanks: Object.entries(banks).map(([name, f]) => ({ name, sounds: [{ asset: `Audio/Sound_Beta_2/Enemy/e_skill/${f}`, weight: 1 }], maxSoundAllowed: 1, customMixerGroup: 'Battle_Skill_Important' })) });
  const got = (entry) => Object.fromEntries(Object.entries(enemySkillCues(audio, 'enemy_x', entry, leaf) ?? {}).map(([k, cs]) => [k, cs.map((c) => `${c.at}:${file(c.u)}`)]));
  assert.deepEqual(got({ skills: { Mark: [], Boom: [] }, skillSig: { Mark: 0, Boom: 1 } }), { mark: ['s:bare_start.mp3'], boom: ['a:own_on.mp3'] });
  // an entry the extraction has not given `skillSig` yet keeps the enemy id (the form before 2026-11-28)
  assert.deepEqual(got({ skills: { Mark: [], Boom: [] } }), { mark: ['s:own_start.mp3'], boom: ['a:own_on.mp3'] });
});

test('“自在”: its skills\' signal forms from the prefab — ShieldBurst / ShieldBurstReborn with the enemy id, the cross and the marks bare', () => {
  const xi = loadCharAudio(ROOT)?.enemy_1517_xi;
  assert.ok(xi, 'local-char-audio.json has enemy_1517_xi');
  assert.deepEqual(xi.skillSig, { CrossAttack: 0, CrossAttackMarkReborn: 0, CrossAttackMark: 0, ShieldBurstReborn: 1, ShieldBurst: 1 });
});

test('“自在”: the manifest sounds CrossAttackMarkReborn\'s START (e_skill_burst), the first form\'s mark and the mark buffs nothing', { skip: NO_DATA }, () => {
  const names = new Set(JSON.parse(readFileSync(OFFICIAL, 'utf8')).soundFXBanks.map((b) => b.name));
  assert.ok(names.has('battle.ON_ABILITY_START.CrossAttackMarkReborn.1'), 'the official bank');
  assert.ok(![...names].some((n) => /xi_mark/.test(n)), 'no bank for the mark buffs\' audioSignal enemy_xi_mark_audio (silent: no fallback bank)');
  assert.ok(![...names].some((n) => /\.CrossAttackMark(\.|$)/.test(n)), 'none for the first form\'s CrossAttackMark');
  const sk = manifest.audio.sfx.units.enemy_1517_xi?.sk ?? {};
  assert.deepEqual((sk.crossattackmarkreborn ?? []).map((c) => `${c.at}:${file(c.u)}`), ['s:e_skill_burst.mp3'],
    'sfx.units.enemy_1517_xi.sk.crossattackmarkreborn — rebuild with tools/fetch-assets.mjs (--add-only when the file is missing)');
  assert.equal(sk.crossattackmark, undefined);
  for (const k of ['ab:xiMark', 'ab:xiMark2[a]', 'ab:xiMark2[b]']) assert.equal(statusSoundKey(k, 'enemy_1517_xi'), null, k);
});

test('real match path: “自在”\'s second-form mark sounds e_skill_burst once, as it is cast; its first-form mark and the marks moving sound none of it', async () => {
  const { makeMatch, give } = await import('./match/harness.js');
  const { buildBattleSpec, createBattleFromSpec } = await import('../server/sim/spec.js');
  const mh = makeMatch({ mode: 'solo', difficulty: 'NORMAL', humans: 1, seed: 11 }).start();
  mh.toPrep(3);
  const m = mh.m, ps = mh.ps('p_0');
  for (const p of [...ps.board.values(), ...ps.hand.filter(Boolean)]) if (p.kind === 'chess') ps.returnCopies(p);
  ps.board.clear(); ps.hand.fill(null); ps.recompute();
  give(m, ps, 'chess_char_1_03_a', 'board', [10, 5]);   // 惊蛰 (caster)
  give(m, ps, 'chess_char_1_03_a', 'board', [12, 5]);
  const spec = buildBattleSpec({ ...m._normalOpts(ps), battleId: 'xi-mark-sound', fieldId: 'n:p_0', kind: 'normal', content: m.battleContent, timeLimit: 90,
    spawns: [{ time: 0, enemyKey: 'enemy_1517_xi', routeIndex: 0, count: 1, interval: 0, pos: [10, 7], mods: { speedMul: 0 } }] });
  const b = createBattleFromSpec(JSON.parse(JSON.stringify(spec)), m.ds);
  const a = new AudioManager({ win: null, getManifest: () => manifest, random: () => 0 });
  a.ctx = { currentTime: 0 };
  a.voice = () => false;
  const played = [];
  a._play = (url) => { played.push({ f: file(url), t: b.time }); };
  a.setFieldUnits([]);
  const casts = {};
  b.start();
  for (const u of b.allyUnits) if (u.kind === 'op') b.addBuff(u, { key: 'test:tough', duration: Infinity, flags: { invulnerable: true } });
  let e = null;
  const step = () => {
    b.step();
    const ev = b.drainEvents();
    for (const x of ev) if (x[0] === 'fx' && x[1] === 'enemySkill' && /^CrossAttackMark/.test(x[4]?.ability)) (casts[x[4].ability] ??= []).push(b.time);
    a.handleBattleEvents(ev);
    e = e ?? b.enemies.find((x) => x.defId === 'enemy_1517_xi');
  };
  while (b.time < 20 && !casts.CrossAttackMark) step();
  assert.equal(casts.CrossAttackMark?.length, 1, 'the first form\'s mark is cast');
  b.kill(e, null);
  const t0 = b.time;
  while (b.time < t0 + 40 && !casts.CrossAttackMarkReborn) step();
  assert.equal(e.form, 'form2');
  assert.equal(casts.CrossAttackMarkReborn?.length, 1, 'the second form\'s mark is cast');
  while (b.time < casts.CrossAttackMarkReborn[0] + 20) step();
  const burst = played.filter((p) => p.f === 'e_skill_burst.mp3');
  assert.deepEqual(burst.map((p) => p.t), [casts.CrossAttackMarkReborn[0]], 'once, at the cast');
  assert.deepEqual(b.errors.map((x) => x.error?.message), []);
  m.dispose?.();
});
