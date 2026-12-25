// test/local-patch-audio.test.js — skill-mode attack / impact sounds and the official battle mix (local patch,
// docs/LOCAL-PATCH.md 「스킬 모드 효과음·믹서 볼륨」): tools/local-extract/char_modes.py → tools/assets/local-char-modes.json,
// tools/assets/skill-mode-sfx.mjs (plan.mjs: sfx.units[id].modes / grp / skillMix, sfx.kitGrp), public/js/audioOfficial.js
// and its hooks in public/js/audio.js.

import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import { AudioManager } from '../public/js/audio.js';
import { GROUP_GAIN, VOICE_GAIN, officialGain, battleGain, roleGroup, modeEntry } from '../public/js/audioOfficial.js';
import { skillModeIndex, modeSounds, abilitySounds, loadCharModes } from '../tools/assets/skill-mode-sfx.mjs';
import { indexAudio } from '../tools/assets/audio.mjs';
import { fxEvent } from './helpers/fxEvent.js';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const manifest = JSON.parse(readFileSync(path.join(ROOT, 'data', 'assets.json'), 'utf8'));
const UNITS = manifest.audio.sfx.units;
const OFFICIAL = path.join(ROOT, '.cache', 'gamedata', 'excel', 'audio_data.json');
const close = (a, b) => Math.abs(a - b) < 1e-9;

/** An audio manager with a context, recording what it would play: [{ url, volume, unitKey }]. */
function manager() {
  const a = new AudioManager({ win: null, getManifest: () => manifest, random: () => 0 });
  a.ctx = {};
  a.played = [];
  a._play = (url, o) => { a.played.push({ url, volume: o.volume, bank: o.bank ?? o.unitKey }); };
  a.voice = () => false;
  return a;
}
const file = (u) => String(u).split('/').pop();

describe('skill-mode sounds: the data (local-char-modes.json, plan.mjs)', () => {
  test('skillModeIndex: S<k>, ranges, Sk<k>, variants; Default and non-skill modes never', () => {
    assert.equal(skillModeIndex(['Default', 'S2', 'S2_Overload', 'S3'], 1), 1);
    assert.equal(skillModeIndex(['Default', 'S2', 'S2_Overload', 'S3'], 2), 3);
    assert.equal(skillModeIndex(['Default', 'S2', 'S2_Overload', 'S3'], 0), -1);
    assert.equal(skillModeIndex(['Default', 'S2-3'], 2), 1, 'a range');
    assert.equal(skillModeIndex(['Default', 'S1_TakeOff', 'S1'], 0), 2, 'the exact name before a variant');
    assert.equal(skillModeIndex(['Default', 'Sk2', 'Sk3_Zero', 'Sk3'], 2), 3);
    assert.equal(skillModeIndex(['Default', 'S2Respawn'], 1), 1, 'a variant when it is the only one');
    assert.equal(skillModeIndex(['Default', 'Reborn', 'Stand'], 0), -1);
  });

  test('skillModeIndex: the skills\' own prefab modes (char_modes.py skillMode) — 莫斯提马 S3 / 水月 S2·S3 (maintainer report 2026-10-07)', () => {
    // 莫斯提马 [Default, S2]: her S3 switches to mode 1 (skchr_mostma_3 switch_mode_restart_fsm mode 1), her S2 to none
    assert.equal(skillModeIndex(['Default', 'S2'], 2, [null, null, 1]), 1);
    assert.equal(skillModeIndex(['Default', 'S2'], 1, [null, null, 1]), -1, 'a mode another skill\'s prefab claims');
    // 水月 [Default, T1, S1, S2]: S2 → 2, S3 → 3
    assert.equal(skillModeIndex(['Default', 'T1', 'S1', 'S2'], 1, [null, 2, 3]), 2);
    assert.equal(skillModeIndex(['Default', 'T1', 'S1', 'S2'], 2, [null, 2, 3]), 3);
    // a name the prefabs do not contradict stays (新约能天使 S3 → S3, not its prefab's S2_Down)
    assert.equal(skillModeIndex(['Default', 'S2', 'S2_Down', 'S3', 'S3_Down', 'S1', 'S1_Burst_Mode'], 2, [5, null, 2]), 3);
    const lcm = loadCharModes(ROOT);
    assert.deepEqual(lcm.char_213_mostma?.skillMode, [null, null, 1]);
    assert.equal(UNITS.char_213_mostma.modes?.[2]?.attack, '/assets/audio/sfx/player/p_atk/p_atk_whitetimewand_s.mp3', 'S3 attacks with the white time wand');
    assert.equal(UNITS.char_213_mostma.modes?.[1], undefined);
  });

  test('local-char-modes.json: every operator of the pool, Default first, one projectile list per mode', () => {
    const modes = loadCharModes(ROOT);
    const chess = JSON.parse(readFileSync(path.join(ROOT, 'data', 'chess.json'), 'utf8'));
    const ids = new Set(Object.values(chess.chess ?? chess).map((c) => c && c.charId).filter((id) => typeof id === 'string' && id.startsWith('char_')));
    for (const id of ids) {
      assert.ok(modes[id], `${id} listed (run tools/local-extract/char_modes.py)`);
      assert.equal(modes[id].modes[0], 'Default', id);
      assert.equal(modes[id].proj.length, modes[id].modes.length, id);
    }
  });

  test('the manifest: 阿斯卡纶 S2 / S3 and 维什戴尔 S3 attack with their mode files, groups and bank volumes', () => {
    const a = UNITS.char_4132_ascln;
    assert.match(file(a.modes['1'].attack), /^p_atk_smksndrt_h\.mp3$/);
    assert.match(file(a.modes['1'].hit), /^p_imp_smksndrt_h\.mp3$/);
    assert.equal(a.modes['1'].mix.attack.vol, 1.8);
    assert.deepEqual(a.modes['2'].grp, { attack: 'Battle_P_SAtk', on: 'Battle_P_SAtk', hit: 'Battle_P_SImp' }, 'START swing + its ON bank (2026-10-10: both sound)');
    assert.match(file(a.modes['2'].attack), /_s\.mp3$/);
    assert.equal(a.grp.attack, 'Battle_P_NAtk');
    assert.match(file(UNITS.char_1035_wisdel.modes['2'].attack), /^p_atk_dkmrcaygnfr_s\.mp3$/, 'S3 = mode 3 (attack.3.1)');
    assert.match(file(UNITS.char_1035_wisdel.modes['2'].hit), /^p_imp_/, 'S3 impact: its projectile bank');
    assert.equal(a.modes['0'].deferStart, true, 'S1 (an attack ability, no ON_SKILL_START): its start sound waits for its attack');
    assert.ok(!a.modes['1'].deferStart, 'S2 has its own start bank');
    assert.equal(manifest.audio.sfx.kitGrp['wisdel:s2'], 'Battle_P_SImp');
    const enemy = Object.entries(UNITS).find(([k, v]) => k.startsWith('enemy_') && v.grp?.attack)?.[1];
    assert.match(enemy.grp.attack, /^Battle_(E|BE)_/, 'enemies carry their groups');
  });

  test('modeSounds / abilitySounds from the official audio_data (when the gamedata cache is there)', { skip: !existsSync(OFFICIAL) && 'no .cache/gamedata' }, () => {
    const audio = indexAudio(JSON.parse(readFileSync(OFFICIAL, 'utf8')));
    const s3 = modeSounds(audio, 'char_1035_wisdel', 3, ['projectile_chr_wisdel_s3']);
    assert.deepEqual(s3.attack, ['player/p_atk/p_atk_dkmrcaygnfr_s.mp3']);
    assert.ok(s3.hit?.length, 'the S3 projectile impact');
    assert.deepEqual(modeSounds(audio, 'char_1035_wisdel', 9), {}, 'an unknown mode: nothing');
    assert.ok(abilitySounds(audio, 'skchr_ascln_1').hit?.length, 'an attack ability skill');
    assert.equal(audio.groupOf(audio.bank('battle.ON_ABILITY_START.char_4132_ascln.attack.1')), 'Battle_P_SAtk');
  });
});

describe('the official mix and mode sounds in audio.js (audioOfficial.js)', () => {
  test('group gains: operator attack 0.348, enemy attack 0.163, voice 0.978; a bank volume above 1 stays louder', () => {
    assert.equal(GROUP_GAIN.Battle_P_NAtk, 0.348);
    assert.equal(VOICE_GAIN, 0.978);
    assert.ok(close(officialGain('char_x', 'attack', { grp: { attack: 'Battle_P_NAtk' } }, { vol: 2 }), 0.696));
    assert.ok(close(officialGain('enemy_x', 'attack', null, null), GROUP_GAIN.Battle_E_NAtk), 'no group: the role\'s official group');
    assert.equal(roleGroup('char_x', 'hit', true), 'Battle_P_SImp');
    assert.ok(close(officialGain('char_x', 'skill', { grp: { skills: { 2: 'Battle_UI_Boost' } } }, { vol: 1.8 }, { skillIndex: 2 }), 0.67 * 1.8));
    assert.ok(close(battleGain('heal'), GROUP_GAIN.SFX_Battle * 0.8));
    assert.equal(modeEntry({ modes: { 1: { hit: 'x' } } }, 1, 'attack'), null, 'a mode without that role');
  });

  test('阿斯卡纶: S3 attacks and impacts sound S3; before and after it the normal ones; groups × bank volumes', () => {
    const a = manager();
    const U = UNITS.char_4132_ascln;
    a.setFieldUnits([{ id: 1, kind: 'op', side: 'ally', spine: 'char_4132_ascln', defId: 'chess_x', skillIndex: 2 }, { id: 2, kind: 'enemy', side: 'enemy', spine: 'enemy_1006_shield' }]);
    a.handleBattleEvents([['atk', 1, 2, 'none'], ['dmg', 2, 100, 'phys']]);
    a.handleBattleEvents([['skill', 1, 1], ['atk', 1, 2, 'none'], ['dmg', 2, 100, 'phys']]);
    a.handleBattleEvents([['skill', 1, 0], ['atk', 1, 2, 'none'], ['dmg', 2, 100, 'phys']]);
    const urls = a.played.map((p) => file(p.url));
    // 2026-10-10: the ON bank beside each START swing sounds too (p_atk_smksndrtspd_*)
    assert.deepEqual(urls, [file(U.attack), file(U.on), file(U.hit), file(U.skills['2']), file(U.modes['2'].attack), file(U.modes['2'].on), file(U.modes['2'].hit),
      file(U.attack), file(U.on), file(U.hit)]);
    assert.match(file(U.on), /^p_atk_smksndrtspd_n\.mp3$/);
    assert.ok(close(a.played[0].volume, 0.348 * (U.mix?.attack?.vol ?? 1)), 'normal attack: Battle_P_NAtk × its bank volume');
    assert.ok(close(a.played[4].volume, 0.428 * 1.3), 'S3 attack: Battle_P_SAtk × 1.3');
  });

  test('an attack-ability skill (阿斯卡纶 S1): its attack sounds the skill, no separate start sound; one without an attack plays it at its end', () => {
    const a = manager();
    const U = UNITS.char_4132_ascln;
    a.setFieldUnits([{ id: 1, kind: 'op', side: 'ally', spine: 'char_4132_ascln', defId: 'chess_x', skillIndex: 0 }, { id: 2, kind: 'enemy', side: 'enemy', spine: 'enemy_1006_shield' }]);
    a.handleBattleEvents([['skill', 1, 1], ['atk', 1, 2, 'none'], ['dmg', 2, 100, 'phys'], ['skill', 1, 0]]);
    assert.deepEqual(a.played.map((p) => file(p.url)), [file(U.modes['0'].attack), file(U.modes['0'].on), file(U.modes['0'].hit)]);
    a.played.length = 0;
    a.handleBattleEvents([['skill', 1, 1]]);
    assert.equal(a.played.length, 0, 'held while the skill waits for its attack');
    a.handleBattleEvents([['atk', 1, 2, 'none']]);
    assert.deepEqual(a.played.map((p) => file(p.url)), [file(U.modes['0'].attack), file(U.modes['0'].on)], 'the attack of a later batch: the skill\'s attack sounds only');
    a.handleBattleEvents([['skill', 1, 0]]);
    a.played.length = 0;
    a.handleBattleEvents([['skill', 1, 1], ['skill', 1, 0]]);
    // (2026-11-28: a named sound plays under its bank's limiter list, `bank:<bk>`, docs/rules/audio.md 「효과음 재생: 피치·동시 재생 상한」)
    assert.deepEqual(a.played.map((p) => p.bank), [`bank:${U.bk.skills['0']}`], 'ended without an attack: the start sound then');
  });

  test('skill loops: 丰川祥子 S3\'s music runs while the skill does, stops at its end / a new field; a looping start bank plays only as the loop', () => {
    const U = UNITS.char_4182_oblvns;
    assert.match(file(U.loops['2'].url), /^p_atk_mjckyrdslnt_lp\.mp3$/, 'ON_BUFF_START.oblvns_s_3[loop]');
    assert.ok(!U.modes['2'].deferStart, 'her S3 start (ON_CUSTOM_TRIGGER …[start]) is a real start sound');
    assert.equal(UNITS.char_174_slbell.loops['0'].start, true, 'a field whose start bank loops');
    const a = manager();
    a._buffer = async () => null;
    a.setFieldUnits([{ id: 1, kind: 'op', side: 'ally', spine: 'char_4182_oblvns', defId: 'chess_x', skillIndex: 2 }]);
    a.handleBattleEvents([['skill', 1, 1]]);
    assert.ok(a._skillLoops?.has(1), 'loop started');
    assert.deepEqual(a.played.map((p) => p.bank), [`bank:${U.bk.skills['2']}`], 'and its start sound');
    a.handleBattleEvents([['skill', 1, 0]]);
    assert.ok(!a._skillLoops.has(1), 'stopped with the skill');
    a.handleBattleEvents([['skill', 1, 1]]);
    a.setFieldUnits([]);
    assert.equal(a._skillLoops.size, 0, 'a new field stops it');
    const b = manager();
    b._buffer = async () => null;
    b.setFieldUnits([{ id: 3, kind: 'op', side: 'ally', spine: 'char_174_slbell', defId: 'chess_y', skillIndex: 0 }]);
    b.handleBattleEvents([['skill', 3, 1]]);
    assert.ok(b._skillLoops.has(3));
    assert.deepEqual(b.played.filter((p) => p.url === UNITS.char_174_slbell.loops['0'].url), [], 'the looping start bank is not also played once');
    // 2026-11-17: what it plays once is its skill ability's own START (castCues, docs/rules/audio.md 「스킬 시전 능력 소리」)
    assert.deepEqual(b.played.map((p) => file(p.url)), ['b_char_tactboost.mp3'], 'its cast START, once');
  });

  test('skill end (2026-10-10, BasicSkill.OnSkillEnd → ON_SKILL_FINISH.<skillId>): 银灰 S2 ends with b_char_tactboost, 玛恩纳 S2 / 荒芜拉普兰德 S1 b_char_boostclose', () => {
    assert.equal(file(UNITS.char_172_svrash.ends?.['1']?.url), 'b_char_tactboost.mp3');
    assert.equal(file(UNITS.char_4064_mlynar.ends?.['1']?.url), 'b_char_boostclose.mp3');
    assert.equal(file(UNITS.char_1038_whitw2.ends?.['0']?.url), 'b_char_boostclose.mp3');
    assert.equal(UNITS.char_1014_nearl2.ends, undefined, 'no end bank, no end sound');
    const a = manager();
    a.setFieldUnits([{ id: 1, kind: 'op', side: 'ally', spine: 'char_172_svrash', defId: 'chess_x', skillIndex: 1 }]);
    a.handleBattleEvents([['skill', 1, 1]]);
    assert.ok(!a.played.some((p) => file(p.url) === 'b_char_tactboost.mp3'), 'not at its start');
    a.handleBattleEvents([['skill', 1, 0]]);
    const end = a.played.filter((p) => p.bank === `bank:${UNITS.char_172_svrash.ends['1'].b}`);
    assert.deepEqual(end.map((p) => file(p.url)), ['b_char_tactboost.mp3'], 'at its end');
    assert.ok(close(end[0].volume, GROUP_GAIN[UNITS.char_172_svrash.ends['1'].grp]), 'its bank\'s mixer group');
  });

  test('enemies attack at Battle_E_NAtk or their own group (−9 dB under the old 0.55)', () => {
    const [id, U] = Object.entries(UNITS).find(([k, v]) => k.startsWith('enemy_') && typeof v.attack === 'string' && !v.mix?.attack?.p);
    const a = manager();
    a.setFieldUnits([{ id: 5, kind: 'enemy', side: 'enemy', spine: id }, { id: 6, kind: 'op', side: 'ally', spine: 'char_4132_ascln' }]);
    a.handleBattleEvents([['atk', 5, 6, 'none']]);
    assert.ok(close(a.played[0].volume, GROUP_GAIN[U.grp?.attack ?? 'Battle_E_NAtk'] * (U.mix?.attack?.vol ?? 1)), id);
    assert.ok(a.played[0].volume < 0.4);
  });
});

describe('normal attacks sound only their Default mode (maintainer report 2026-10-07: 银灰 S3 on every attack)', () => {
  test('defaultModeBanks: skill modes\' numbered attack banks leave the table; Default .0, combat, talent modes stay', async () => {
    const { defaultModeBanks } = await import('../tools/assets/skill-mode-sfx.mjs');
    const sv = new Map([['ON_ABILITY_HIT.combat', ['spear_n']], ['ON_ABILITY_START.attack.2', ['silver_n']], ['ON_ABILITY_HIT.attack.1', ['sword_n']],
      ['ON_UNIT_DEAD', ['die']]]);
    assert.deepEqual([...defaultModeBanks(sv, { modes: ['Default', 'S2', 'S3'] }).keys()], ['ON_ABILITY_HIT.combat', 'ON_UNIT_DEAD']);
    const ob = new Map([['ON_ABILITY_ON.attack.0.1', ['a_h']], ['ON_ABILITY_START.attack.4.1', ['slnt']]]);
    assert.deepEqual([...defaultModeBanks(ob, { modes: ['Default', 'S2_AttackSpeed', 'S2_Atk', 'S2_Fever', 'S3'] }).keys()], ['ON_ABILITY_ON.attack.0.1']);
    const ind = new Map([['ON_ABILITY_ON.attack.1', ['t1']], ['ON_ABILITY_ON.attack.2', ['s1']]]);
    assert.deepEqual([...defaultModeBanks(ind, { modes: ['Default', 'Default_T1', 'S1'] }).keys()], ['ON_ABILITY_ON.attack.1'], 'Default_T1 is a talent mode');
    assert.equal(defaultModeBanks(sv, undefined), sv, 'no mode info: unchanged');
    // 2026-10-10 (UnitMode.GenerateSignalId, no middleware fallback): no Default attack bank at all (玛恩纳 — only S1's) = silent
    const ml = new Map([['ON_ABILITY_HIT.attack.1', ['loyal_n']]]);
    assert.equal(defaultModeBanks(ml, { modes: ['Default', 'S1', 'S2', 'S3'] }).size, 0);
  });

  test('the manifest: 银灰 / 号角 / 丰川祥子 / 圣约送葬人 / 雷蛇 normal attacks without their skill-mode sounds', () => {
    const sv = UNITS.char_172_svrash;
    assert.equal(sv.attack, undefined, '银灰: no Default attack sound (not S3\'s p_atk_silver_n)');
    assert.match(file(sv.hit), /^p_imp_spear_n\.mp3$/, '银灰: his Default combat impact');
    assert.ok(!/blackcannon/.test(UNITS.char_4039_horn.attack || ''), '号角: not S2\'s cannon cast');
    assert.match(file(UNITS.char_4039_horn.hit), /^p_imp_heavygun_n\.mp3$/);
    assert.match(file(UNITS.char_4182_oblvns.attack), /^p_atk_mjckyrdnt_h\.mp3$/, '丰川祥子: her Default ON.attack.0.1, not S3\'s slnt');
    assert.equal(UNITS.char_1032_excu2.hit, undefined, '圣约送葬人: not S3_End\'s p_imp_bngel');
    assert.equal(UNITS.char_107_liskam.hit, undefined, '雷蛇: not S2\'s lightning');
    // 2026-10-10: the official normal attack of 玛恩纳 / 蜜蜡 / 薄绿 / 卡涅利安 / sbell2 has no bank — silent
    for (const id of ['char_4064_mlynar', 'char_344_beewax', 'char_388_mint', 'char_426_billro', 'char_1046_sbell2']) {
      for (const r of ['attack', 'on', 'hit']) assert.equal(UNITS[id][r], undefined, `${id}.${r}`);
    }
    assert.match(file(UNITS.char_172_svrash.modes['2'].attack), /^p_atk_silver_n\.mp3$/, 'S3 keeps its own');
  });

  test('蕾缪安 S3: lock mark, bombardment start, each shell landing (maintainer report)', async () => {
    // her kit's events carry these keys (`k`: the S3 lock, the first shell, each landing — op-lemuen.js)
    for (const k of ['lemuen:mark', 'lemuen:s3end', 'lemuen:shell']) assert.match(manifest.audio.sfx.kit?.[k] || '', /\/p_(imp|atk)\/p_(imp|atk)_lmwlcrstr/, k);
    assert.equal(manifest.audio.sfx.kitGrp['lemuen:shell'], 'Battle_P_SImp');
  });

  // 2026-12-02: the attack's HIT sounds as it fires (a RangedAttack — its cue `h`, docs/rules/audio.md 「공격 소리 신호」), not at the landing
  test('帝国炮火先兆者: its shell\'s aim as it fires, the projectile\'s hit at the landing (2026-10-22)', async () => {
    const { kitHitKey, kitKeys } = await import('../public/js/audio.js');
    const units = new Map([[5, { def: 'enemy_1112_emppnt', defId: 'enemy_1112_emppnt' }], [6, { def: 'enemy_1112_emppnt_2', defId: 'enemy_1112_emppnt_2' }],
      [7, { def: 'enemy_1007_slime', defId: 'enemy_1007_slime' }]]);
    const of = (id) => units.get(id);
    assert.equal(kitHitKey('bombardShell', { id: 5, x: 1, y: 1, t: 3 }, of), 'emppnt:aim');
    assert.equal(kitHitKey('bombardShell', { id: 6, x: 1, y: 1, t: 3 }, of), 'emppnt:aim');
    assert.equal(kitHitKey('bombardShell', { id: 7, x: 1, y: 1, t: 3 }, of), null);
    assert.equal(kitHitKey('bombard', { x: 1, y: 1, r: 1.2, kind: 'emppnt' }, of), null, 'the landing sounds per unit it hits (AudioManager)');
    assert.deepEqual(kitKeys('bombard', { x: 1, y: 1, r: 1.2, kind: 'emppnt' }), []);
    assert.match(manifest.audio.sfx.kit?.['emppnt:aim'] || '', /\/e_atk\/e_atk_aim\.mp3$/);
    assert.equal(manifest.audio.sfx.kit?.['emppnt:hit'], undefined, 'its HIT is the attack\'s cue, not a kit key');
    assert.ok(manifest.audio.sfx.units.enemy_1112_emppnt.cues.some((c) => c.h && /\/e_atk\/e_atk_energyshotcast\.mp3$/.test(c.u)), 'the attack\'s HIT at the shot');
    assert.match(manifest.audio.sfx.kit?.['emppnt:shell'] || '', /\/e_imp\/e_imp_grenade_n\.mp3$/);
    assert.equal(manifest.audio.sfx.kitGrp['emppnt:shell'], 'Battle_E_NImp');
  });
});

describe('every bank plays like the official SoundFXBank.Play: popOldest / maxSoundAllowed per bank, a random pitch (2026-10-10; 蕾缪安 S3 shells, maintainer report)', () => {
  /** A manager with a fake Web Audio context: every source it starts / stops is recorded. */
  function live() {
    const a = new AudioManager({ win: null, getManifest: () => manifest, random: () => 0 });
    const started = [], stopped = [];
    a.ctx = {
      createBufferSource: () => ({ buffer: null, playbackRate: { value: 1 }, onended: null, connect() {},
        start() { started.push(this); }, stop() { stopped.push(this); this.onended?.(); } }),
      createGain: () => ({ gain: { value: 1 }, connect() {}, disconnect() {} }),
    };
    a.sfxGain = {};
    a._buffer = async () => ({ duration: 30 });
    a.voice = () => false;
    return { a, started, stopped };
  }
  const tick = () => new Promise((r) => setTimeout(r, 0));

  test('the manifest carries the official limits of the kit banks (sfx.kitLimit)', () => {
    assert.deepEqual(manifest.audio.sfx.kitLimit?.['lemuen:shell'], { max: 3, pop: true });
    assert.deepEqual(manifest.audio.sfx.kitLimit?.['lemuen:mark'], { max: 1, pop: true });
  });

  test('five shells landing: all five sound, at most 3 at once, the oldest cut', async () => {
    const { a, started, stopped } = live();
    a.setFieldUnits([{ id: 1, kind: 'op', side: 'ally', spine: 'char_4193_lemuen', defId: 'chess_x', skillIndex: 2 }]);
    const url = manifest.audio.sfx.kit['lemuen:shell'];
    for (let i = 0; i < 5; i++) { a.handleBattleEvents([['fx', 'bombard', 3, 3, { id: 1, r: 1, k: 'lemuen:shell' }]]); await tick(); }
    const shells = started.filter((s) => s.buffer);
    assert.equal(shells.length, 5, 'every landing starts its sound');
    assert.equal(stopped.length, 2, 'the two oldest were cut');
    assert.equal(a.limiter.count('kit:lemuen:shell'), 3, 'three playing');
    assert.deepEqual(manifest.audio.sfx.bank[url]?.slice(2), [3, 1], 'its bank values in sfx.bank');
  });

  test('帝国炮火先兆者 (2026-10-22): its shot sounds the aim and its HIT (2026-12-02; no stand-in enemy hit), the landing the shell\'s hit', async () => {
    const { a, started } = live();
    a._buffer = async (u) => ({ duration: 30, u });
    a.setFieldUnits([{ id: 5, kind: 'enemy', side: 'enemy', spine: 'enemy_1112_emppnt', defId: 'enemy_1112_emppnt' },
      { id: 2, kind: 'op', side: 'ally', spine: 'char_4193_lemuen', defId: 'chess_x' }]);
    const k = manifest.audio.sfx.kit;
    a.handleBattleEvents([['atk', 5, 2, 'mortar'], fxEvent('bombardShell', { x: 3, y: 1, id: 5, r: 1.2, t: 3 })]);
    await tick();
    const hit = manifest.audio.sfx.units.enemy_1112_emppnt.cues.find((c) => c.h).u;
    assert.deepEqual(started.map((s) => s.buffer?.u).filter(Boolean).sort(), [hit, k['emppnt:aim']].sort());
    started.length = 0;
    a.handleBattleEvents([fxEvent('bombard', { x: 3, y: 1, r: 1.2, kind: 'emppnt' }), ['dmg', 2, 900, 'phys', 0, null, 0, null]]);
    await tick();
    assert.deepEqual(started.map((s) => s.buffer?.u).filter(Boolean), [k['emppnt:shell']], 'one unit hit');
    started.length = 0;
    a.handleBattleEvents([fxEvent('bombard', { x: 3, y: 1, r: 1.2, kind: 'emppnt' }), ['dmg', 2, 900, 'phys', 0, null, 0, null],
      ['dmg', 3, 900, 'phys', 0, null, 0, null]]);
    await tick();
    assert.equal(started.filter((s) => s.buffer?.u === k['emppnt:shell']).length, 2, 'two units hit: two landing sounds (the client\'s HIT is per unit)');
    started.length = 0;
    a.handleBattleEvents([fxEvent('bombard', { x: 3, y: 1, r: 1.2, kind: 'emppnt' })]);
    await tick();
    assert.equal(started.length, 0, 'nobody hit: silent (no REACH bank)');
  });

  test('a unit bank (maxSoundAllowed 2, popOldest): a third copy cuts the oldest; a non-popOldest bank drops the new one; no per-unit gap', async () => {
    const { a, started, stopped } = live();
    const url = UNITS.char_4132_ascln.attack;
    assert.deepEqual(manifest.audio.sfx.bank[url]?.slice(2), [2, 1]);
    a.setFieldUnits([1, 2, 3].map((id) => ({ id, kind: 'op', side: 'ally', spine: 'char_4132_ascln', defId: 'chess_x' })));
    for (const id of [1, 2, 3]) { a.unit('char_4132_ascln', 'attack', id); await tick(); }
    assert.equal(started.filter((s) => s.buffer).length, 3, 'all three start — three units, one bank, no 160 ms gap');
    assert.equal(stopped.length, 1, 'the oldest was cut');
    assert.equal(a.limiter.count(`bank:${UNITS.char_4132_ascln.bk.attack}`), 2);
    const b = live();
    b.a.getManifest = () => ({ ...manifest, audio: { ...manifest.audio, sfx: { ...manifest.audio.sfx, bank: { '/x/hit.mp3': [1, 1, 2, 0] } } } });
    for (let i = 0; i < 3; i++) { b.a._play('/x/hit.mp3', { limited: true, bank: 'x' }); await tick(); }
    assert.equal(b.started.length, 2, 'popOldest false: the third is dropped');
    assert.equal(b.stopped.length, 0);
  });

  test('pitch: a random playbackRate in the sound\'s [minPitch, maxPitch] (most battle sounds 0.8–1.2); 1 without values', async () => {
    const { a, started } = live();
    const url = UNITS.char_4132_ascln.attack;
    const [lo, hi] = manifest.audio.sfx.bank[url];
    assert.ok(lo < hi, 'a range');
    for (let i = 0; i < 20; i++) { a._play(url, { limited: true, bank: `p${i}` }); await tick(); }
    const rates = started.map((s) => s.playbackRate.value);
    assert.ok(rates.every((r) => r >= lo && r <= hi), rates.join(','));
    assert.ok(new Set(rates).size > 1, 'random per play');
    a._play('/x/unknown.mp3', { limited: true, bank: 'u' }); await tick();
    assert.equal(started.at(-1).playbackRate.value, 1);
    const kinds = {};
    for (const v of Object.values(manifest.audio.sfx.bank)) kinds[`${v[0]}-${v[1]}`] = (kinds[`${v[0]}-${v[1]}`] || 0) + 1;
    assert.ok(kinds['0.8-1.2'] > kinds['1-1'], JSON.stringify(kinds));
  });
});

describe('deploy sounds on every placement (maintainer report 2026-10-07, audio.js playDeploySfx / prepDeploy)', () => {
  test('a prep drop-in sounds the operator\'s own ON_UNIT_BORN (望, 余), else b_char_set; summons theirs / b_char_tokenset', () => {
    const a = manager();
    a.prepDeploy({ kind: 'op', defId: 'chess_diy_wang_6_a', spine: 'char_2027_wang' }, 1);
    a.prepDeploy({ kind: 'op', defId: 'x', spine: 'char_2026_yu' }, 2);
    a.prepDeploy({ kind: 'op', defId: 'x', spine: 'char_263_skadi' }, 3);
    a.prepDeploy({ kind: 'token', defId: 'token_10064_wang_stone1', spine: 'token_10064_wang_stone1' }, 4);
    a.prepDeploy({ kind: 'token', defId: 'token_10017_skadi2_dedant', spine: 'token_10017_skadi2_dedant' }, 5);
    assert.deepEqual(a.played.map((p) => file(p.url)),
      ['b_char_stwctpbn.mp3', 'p_skill_frbytrtn_bn.mp3', 'b_char_set.mp3', 'p_imp_stwctptkin.mp3', 'b_char_tokenset.mp3']);
    assert.ok(a.played.every((p, i) => close(p.volume, GROUP_GAIN.Battle_UI_Important * (i === 1 ? 0.75 : 1))), 'Battle_UI_Important (× 余\'s bank volume 0.75)');
  });

  test('an item arriving in the hand / 装备区 (every item of both seasons): MAGIC → ON_ACT1AUTOCHESS_MAGIC_PLACE_HAND, any other type → its token dummy\'s ON_UNIT_BORN (.token; 规程 .char)', async () => {
    const why = 'docs/rules/audio.md 「배치 효과음」: the client\'s _PlayAudioWhenCharacterPlaced plays MAGIC_PLACE_HAND for a MAGIC piece '
      + 'placed in the hand and ON_UNIT_BORN (a token dummy: `.token`) for any other — render/app.js prepDeployed must pass items '
      + 'with their itemType, audio.js prepDeploy must sound them';
    const { UI_SFX } = await import('../tools/assets/audio.mjs');
    assert.equal(UI_SFX.buy?.bank, 'battle.ON_ACT1AUTOCHESS_MAGIC_PLACE_HAND', `sfx.ui.buy is that bank — ${why}`);
    assert.equal(file(manifest.audio.sfx.ui.buy), 'b_char_tokenset.mp3', why);
    const items = new Map();
    for (const [season, f] of [['act2autochess', 'items.json'], ['act3autochess', path.join('seasons', 'act3autochess', 'items.json')]]) {
      for (const r of Object.values(JSON.parse(readFileSync(path.join(ROOT, 'data', f), 'utf8')))) items.set(`${season}:${r.id}`, { ...r, season });
    }
    const seen = { MAGIC: 0, EQUIP: 0, act3: 0 };
    for (const r of items.values()) {
      const a = manager();
      a.season = r.season; // the room's (installAudio follows the season on screen)
      // the piece info render/app.js pieceInfo builds for an item
      a.prepDeploy({ kind: 'item', defId: r.id, trapId: r.trapId, itemType: r.itemType, golden: !!r.isGolden }, 1);
      const magic = r.itemType === 'MAGIC';
      seen[magic ? 'MAGIC' : 'EQUIP'] += 1;
      // a golden EQUIP's ON_ACT1AUTOCHESS_EQUIP_BONUS comes first (the next test); the placement sound is the last one
      const bonus = !!r.isGolden && r.itemType === 'EQUIP' ? 1 : 0;
      assert.equal(a.played.length, 1 + bonus, `${r.id} (${r.itemType}): one placement sound — ${why}`);
      const p = a.played[bonus];
      // 规程 sounds an item as an operator piece placed (an official recording, 2026-11-28): ON_UNIT_BORN `.char`
      const act3 = r.season === 'act3autochess';
      if (act3) seen.act3 += 1;
      assert.equal(p.bank, magic ? 'b:magicHand' : act3 ? 'b:born:char' : 'b:born:token', `${r.id} (${r.season}): its bank — ${why}`);
      assert.equal(file(p.url), magic || !act3 ? 'b_char_tokenset.mp3' : 'b_char_set.mp3', `${r.id} (${r.season}): no item trap has an ON_UNIT_BORN bank of its own — ${why}`);
      assert.ok(close(p.volume, GROUP_GAIN.Battle_UI_Important), `${r.id}: Battle_UI_Important (both banks, volume 1)`);
    }
    assert.equal(seen.MAGIC, 3, '神秘顾客 / 画卷 / 教鞭 (chess_item_6_0*_m) ran');
    assert.ok(seen.EQUIP > 100, `the equipment of both seasons ran (${seen.EQUIP})`);
    assert.ok(seen.act3 > 100, `规程's equipment ran (${seen.act3})`);
  });

  test('a golden EQUIP arriving in the hand / 装备区 (an item merge, a 规程 组合) sounds ON_ACT1AUTOCHESS_EQUIP_BONUS once, before its placement sound; no other item does', async () => {
    const why = 'docs/rules/audio.md 「배치 효과음」 「장비 합성음」: the client\'s ChessMapInfo._OnSelfGainedNewChess plays …_EQUIP_BONUS '
      + 'for every new golden equip of the own map in the prep — audio.js prepDeploy must sound sfx.ui.itemMerge for a golden EQUIP, '
      + 'render/app.js pieceInfo must say an item is golden';
    const { UI_SFX } = await import('../tools/assets/audio.mjs');
    assert.equal(UI_SFX.itemMerge?.bank, 'battle.ON_ACT1AUTOCHESS_EQUIP_BONUS', why);
    const bonus = manifest.audio.sfx.ui.itemMerge;
    assert.equal(file(bonus), 'act1autochess_b_ui_equipupgrade.mp3', `the manifest's file of that bank — ${why}`);
    const app = readFileSync(path.join(ROOT, 'public', 'js', 'render', 'app.js'), 'utf8');
    assert.match(app, /return \{ kind: 'item', [^\n]*golden: !!\(piece\.golden \|\| rec\?\.isGolden\)/, `an item's piece info carries golden — ${why}`);
    const seen = { golden: 0, fused: 0, other: 0 };
    for (const f of ['items.json', path.join('seasons', 'act3autochess', 'items.json')]) {
      const recs = Object.values(JSON.parse(readFileSync(path.join(ROOT, 'data', f), 'utf8')));
      const fused = new Set(recs.map((r) => r.fuseResult).filter(Boolean));
      for (const r of recs) {
        const a = manager();
        a.prepDeploy({ kind: 'item', defId: r.id, trapId: r.trapId, itemType: r.itemType, golden: !!r.isGolden }, 1);
        const n = a.played.filter((p) => p.url === bonus).length;
        if (r.isGolden && r.itemType === 'EQUIP') {
          seen.golden += 1;
          if (fused.has(r.id)) seen.fused += 1;
          assert.equal(n, 1, `${f} ${r.id}: one EQUIP_BONUS — ${why}`);
          assert.equal(a.played[0].url, bonus, `${f} ${r.id}: EQUIP_BONUS first (UpdateData, before the dummy's ON_UNIT_BORN)`);
        } else {
          seen.other += 1;
          assert.equal(n, 0, `${f} ${r.id} (${r.itemType}, not golden): no EQUIP_BONUS — ${why}`);
        }
      }
    }
    assert.ok(seen.golden > 100, `the golden equipment of both seasons ran (${seen.golden})`);
    assert.equal(seen.fused, 5, '规程\'s five 组合 results (golden in the table) ran');
    assert.ok(seen.other > 100, `the normal equipment and MAGIC ran (${seen.other})`);
  });

  test('ON_ACT1AUTOCHESS_CHAR_BONUS once for every elite operator new to the own prep (a merge — a second one while the first reward waits —, a granted elite), none for a move or the reward offer (real match path)', async () => {
    const why = 'docs/rules/audio.md 「배치 효과음」 「정예 합성음」: the client\'s ChessMapInfo._OnSelfGainedNewChess plays …_CHAR_BONUS '
      + 'for every new elite operator instance of the own map in the prep — render/promote.js newElitesOf picks them, render/app.js '
      + 'setPrep emits \'eliteGained\' for each, screens/game.js plays sfx.ui.merge on it (not on the promotion reward\'s offer)';
    const { UI_SFX } = await import('../tools/assets/audio.mjs');
    assert.equal(UI_SFX.merge?.bank, 'battle.ON_ACT1AUTOCHESS_CHAR_BONUS', why);
    const { newElitesOf } = await import('../public/js/render/promote.js');
    const { makeMatch, DATA, chessOfTier, legalTileFor } = await import('./match/harness.js');
    const chessOf = (id) => DATA.chess[id] || null;
    // the entries render/app.js setPrep builds from m.private
    const entries = (pv) => ['hand', 'temp', 'board'].flatMap((area) => (pv[area] || []).filter(Boolean).map((piece) => ({ uid: piece.uid, area, piece })));
    const h = makeMatch({ mode: 'solo', difficulty: 'NORMAL', seed: 23 }).start();
    try {
      h.toPrep(1);
      const ps = h.ps('p_0');
      for (const p of [...ps.board.values(), ...ps.hand.filter(Boolean)]) if (p.kind === 'chess') ps.returnCopies(p);
      ps.board.clear();
      ps.hand.fill(null);
      ps.recompute();
      const [a, b, c, d, e] = chessOfTier(1, (r) => !r.isDiy && !!r.goldenId).filter((id) => h.m.pool.left(id) >= 3);
      assert.ok(e, 'five tier-1 operators with three copies left');
      let last = entries(ps.privateView());
      const step = () => { const next = entries(ps.privateView()); const got = newElitesOf(last, next, chessOf); last = next; return got; };
      const eliteOf = (id) => [...ps.hand, ...ps.temp, ...ps.board.values()].find((p) => p && p.id === DATA.chess[id].goldenId);
      for (let i = 0; i < 2; i++) ps.acquireChess(a, { source: 'grant' });
      assert.deepEqual(step(), [], 'two normal copies: no elite');
      ps.acquireChess(a, { source: 'grant' });
      const ea = eliteOf(a);
      assert.ok(ea, 'the third copy merged');
      assert.deepEqual(step(), [ea.uid], `a merge's elite: once — ${why}`);
      assert.equal(ps.privateView().shop.rewardOffer?.source, 'merge', 'its promotion reward is offered');
      for (let i = 0; i < 3; i++) ps.acquireChess(b, { source: 'grant' });
      assert.equal(ps.privateView().shop.rewardOffer.queued, 1, 'the second reward waits behind the first: the offer shown did not change');
      assert.deepEqual(step(), [eliteOf(b).uid], `a second merge while the first reward waits: once more — ${why}`);
      for (let i = 0; i < 3; i++) { ps.acquireChess(c, { source: 'grant' }); ps.acquireChess(d, { source: 'grant' }); }
      assert.deepEqual(step().sort(), [eliteOf(c).uid, eliteOf(d).uid].sort(), `two merges in one update: twice — ${why}`);
      const offers = ps.offers.length;
      const ge = ps.acquireChess(DATA.chess[e].goldenId, { source: 'grant' });
      assert.ok(ge && DATA.chess[ge.id]?.isGolden, 'an elite granted as such (a strategy, a reward, a 特质)');
      assert.equal(ps.offers.length, offers, 'it brings no promotion reward');
      assert.deepEqual(step(), [ge.uid], `a granted elite: once — ${why}`);
      const tile = legalTileFor(h.m, ps, ea.id);
      assert.deepEqual(h.m.handle('p_0', { t: 'g.move', uid: ea.uid, to: { area: 'board', row: tile[0], col: tile[1] }, dir: 'RIGHT' }), { ok: true });
      assert.deepEqual(step(), [], `an elite moved to the board is no new instance — ${why}`);
      ps.acquireChess(a, { source: 'grant' });
      assert.deepEqual(step(), [], 'a normal copy: none');
      const n = ps.hand.find((p) => p && p.id === a);
      assert.ok(n && ps.promote(n), 'an in-place promotion (博士投影, PlayerState.promote)');
      assert.deepEqual(step(), [], 'an in-place promotion keeps its uid [추정·서버]: none');
      assert.deepEqual(newElitesOf([], last, chessOf).length, 6, 'an empty previous state counts every elite (setPrep gates it: not a page\'s first state)');
    } finally { h.m.dispose(); }
    const app = readFileSync(path.join(ROOT, 'public', 'js', 'render', 'app.js'), 'utf8');
    assert.match(app, /if \(before\.length \|\| prepSynced\) for \(const uid of newElitesOf\(before, list, \(id\) => data\.chess\(id\)\)\) emit\('eliteGained', \{ uid \}\);\n\s+const byUid = /,
      `setPrep emits one 'eliteGained' per new elite, after the previous state is known and before the pieces' placement sounds — ${why}`);
    const game = readFileSync(path.join(ROOT, 'public', 'js', 'screens', 'game.js'), 'utf8');
    assert.match(game, /view\.on\('eliteGained', \(\) => audio\.sfx\('merge'\)\)/, `the game screen sounds it — ${why}`);
    assert.doesNotMatch(game, /rewardOffer[^\n]*'merge'/, `the promotion reward's offer has no sound of its own — ${why}`);
  });

  test('a merge\'s elite sounds its placement (ON_UNIT_BORN) after the promotion cue, on the board and on the bench', () => {
    const why = 'docs/rules/audio.md 「배치 효과음」 「정예 합성음」: the client makes a new dummy for the merge\'s new elite instance '
      + '(MainGameInPrepare._UpdateDummyOnTile → the create queue → SetCharacter → _PlayAudioWhenCharacterPlaced → ON_UNIT_BORN), '
      + 'so render/app.js setPrep\'s promotion branch must call prepDeployed, after the \'eliteGained\' cue';
    const app = readFileSync(path.join(ROOT, 'public', 'js', 'render', 'app.js'), 'utf8');
    const branch = app.match(/if \(promoFrom\.has\(e\.uid\)\) \{[\s\S]*?\n {8}\} else if/);
    assert.ok(branch, `setPrep's promotion branch is where it was — ${why}`);
    assert.match(branch[0], /fx\.promote\(v, [^\n]*\n\s+prepDeployed\(e, info\);/, `the promotion branch sounds the elite's placement after its cue — ${why}`);
    assert.doesNotMatch(branch[0], /e\.area === 'board'\) prepDeployed/, `on the bench too, not only on the board — ${why}`);
    const cue = app.indexOf("emit('eliteGained'");
    assert.ok(cue > 0 && cue < app.indexOf(branch[0]), `the promotion cue is emitted before the pieces' placement sounds — ${why}`);
    // an elite operator piece's prep drop-in: its character's ON_UNIT_BORN (the elite shares the model of its normal form)
    const a = manager();
    a.prepDeploy({ kind: 'op', defId: 'chess_diy_wang_6_b', spine: 'char_2027_wang', golden: true }, 1);
    a.prepDeploy({ kind: 'op', defId: 'x_elite', spine: 'char_263_skadi', golden: true }, 2);
    assert.deepEqual(a.played.map((p) => file(p.url)), ['b_char_stwctpbn.mp3', 'b_char_set.mp3'], `an elite's placement: its own bank, else b_char_set — ${why}`);
  });

  test('a kept piece the client builds again drops in with its placement sound: an in-place promotion, a board → board move, a swap, a turn on its tile, a hand slot move, a return to the hand (real match path)', async () => {
    const why = 'docs/rules/audio.md 「배치 효과음」 「합성 정예의 배치음」: the client\'s MainGameInPrepare._UpdateDummyOnTile makes a new dummy '
      + '(born animation + ON_UNIT_BORN) when a tile\'s piece has another chess id, or a board piece another direction; a dragged '
      + 'dummy goes back to its first tile (MarkReturned), so a moved piece\'s new tile is built again, on the hand tiles too — '
      + 'render/promote.js remadeOf picks them, render/app.js setPrep drops them in and calls prepDeployed (both where the view is '
      + 'rebuilt and where it is kept)';
    const { remadeOf } = await import('../public/js/render/promote.js');
    const { makeMatch, DATA, chessOfTier, legalTileFor } = await import('./match/harness.js');
    const entries = (pv) => ['hand', 'temp', 'board'].flatMap((area) => (pv[area] || []).filter(Boolean)
      .map((piece) => (area === 'board' ? { uid: piece.uid, area, row: piece.row, col: piece.col, piece } : { uid: piece.uid, area, idx: (pv[area] || []).indexOf(piece), piece })));
    const h = makeMatch({ mode: 'solo', difficulty: 'NORMAL', seed: 23 }).start();
    try {
      h.toPrep(1);
      const ps = h.ps('p_0');
      for (const p of [...ps.board.values(), ...ps.hand.filter(Boolean)]) if (p.kind === 'chess') ps.returnCopies(p);
      ps.board.clear();
      ps.hand.fill(null);
      ps.recompute();
      const [a, b, c] = chessOfTier(1, (r) => !r.isDiy && !!r.goldenId && r.position === 'MELEE').filter((id) => h.m.pool.left(id) >= 3);
      assert.ok(c, 'three tier-1 melee operators with an elite form');
      const pa = ps.acquireChess(a, { source: 'grant' });
      const pb = ps.acquireChess(b, { source: 'grant' });
      const pc = ps.acquireChess(c, { source: 'grant' });
      const move = (uid, to, dir = 'RIGHT') => assert.deepEqual(h.m.handle('p_0', { t: 'g.move', uid, to, dir }), { ok: true });
      const t1 = legalTileFor(h.m, ps, a);
      move(pa.uid, { area: 'board', row: t1[0], col: t1[1] });
      const t2 = legalTileFor(h.m, ps, b);
      move(pb.uid, { area: 'board', row: t2[0], col: t2[1] });
      let last = entries(ps.privateView());
      const step = () => { const next = entries(ps.privateView()); const got = [...remadeOf(last, next)].sort(); last = next; return got; };
      assert.deepEqual(step(), [], 'nothing changed: none');
      const t3 = legalTileFor(h.m, ps, a);
      move(pa.uid, { area: 'board', row: t3[0], col: t3[1] });
      assert.deepEqual(step(), [pa.uid], `a board → board move: the moved piece — ${why}`);
      move(pa.uid, { area: 'board', row: t3[0], col: t3[1] }, 'LEFT');
      assert.deepEqual(step(), [pa.uid], `a turn on its own tile: built again — ${why}`);
      move(pa.uid, { area: 'board', row: t3[0], col: t3[1] }, 'LEFT');
      assert.deepEqual(step(), [], 'dropped back on its tile facing the same way: none (the client keeps the dummy)');
      move(pa.uid, { area: 'board', row: t2[0], col: t2[1] }, 'LEFT');
      assert.deepEqual(step(), [pa.uid, pb.uid].sort(), `a swap: both pieces on their new tiles — ${why}`);
      move(pb.uid, { area: 'hand', idx: 5 });
      assert.deepEqual(step(), [pb.uid], `board → bench: a new dummy on the hand tile (no longer silent: maintainer decision 2026-11-28 「공식처럼」) — ${why}`);
      const pcIdx = ps.hand.indexOf(pc);
      move(pc.uid, { area: 'hand', idx: pcIdx === 7 ? 8 : 7 });
      assert.deepEqual(step(), [pc.uid], `a move to another hand slot: built again there — ${why}`);
      move(pc.uid, { area: 'hand', idx: 5 });
      assert.deepEqual(step(), [pb.uid, pc.uid].sort(), `a swap in the hand: both on their new slots — ${why}`);
      move(pc.uid, { area: 'hand', idx: 5 });
      assert.deepEqual(step(), [], 'dropped back on its own slot: none');
      move(pb.uid, { area: 'board', row: t3[0], col: t3[1] });
      assert.deepEqual(step(), [], 'bench → board: setPrep\'s own branch (it sounds as a new board piece)');
      assert.ok(ps.promote(pa), 'an in-place promotion on the board (博士投影, PlayerState.promote)');
      assert.ok(DATA.chess[pa.id]?.isGolden, 'its chess id is the elite\'s now');
      assert.deepEqual(step(), [pa.uid], `an in-place promotion on the board: its new chess id builds it again — ${why}`);
      assert.ok(ps.promote(pc), 'an in-place promotion on the bench');
      assert.deepEqual(step(), [pc.uid], `on the bench too — ${why}`);
      assert.deepEqual([...remadeOf([], last)], [], 'no previous state (a page\'s first sync): none');
    } finally { h.m.dispose(); }
    const app = readFileSync(path.join(ROOT, 'public', 'js', 'render', 'app.js'), 'utf8');
    assert.match(app, /const remade = remadeOf\(before, list\);/, `setPrep compares with the previous state — ${why}`);
    assert.match(app, /else if \(remade\.has\(e\.uid\)\) \{ v\.onDeploy\?\.\(\); fx\.deploy\(v\); prepDeployed\(e, info\); \}[^\n]*\n\s+(?:\/\/[^\n]*\n\s+)*else if \(backFromBattle\)/,
      `a rebuilt view (an in-place promotion: its model key changed) drops in and sounds, before the back-from-battle branch — ${why}`);
    assert.match(app, /else if \(remade\.has\(e\.uid\)\) \{ dropped = v\.onDeploy\?\.\(\); fx\.deploy\(v\); prepDeployed\(e, info\); \}/,
      `a kept view moved or turned on the board, moved in the hand or back from the board drops in on its tile and sounds (an item too) — ${why}`);
    assert.doesNotMatch(app, /prevBoard\.has\(e\.uid\) && v\.onDeploy\) dropped = v\.onDeploy\(\);/, `no silent board → bench branch left — ${why}`);
    assert.match(app, /!\(e\.area === 'board' && !prevBoard\.has\(e\.uid\)\) && !remade\.has\(e\.uid\)\) \{/,
      `a move the direction wheel held on its tile is not taken for a state before the server applied it — ${why}`);
  });

  test('every operator set on a board tile in the main prep stage says 部署 — a merge\'s elite, a hand piece taking a deployed one\'s tile; the state a prep opens with and the lineup after a battle none (real match path)', async () => {
    const why = 'docs/rules/audio.md 「오퍼레이터 음성」 로컬 2: _OnCharacterPlaced emits ON_PLACE_AT_BATTLE_FIELD for every dummy on a '
      + 'battle-field tile and _OnCharacterPlacedAtBattle wants PREPARE in its MAIN sub state; GameStartInPrepare sets the lineup '
      + 'in BEGIN and ends only when its queue is empty';
    const { promotionsOf } = await import('../public/js/render/promote.js');
    const { makeMatch, DATA, chessOfTier, legalTileFor } = await import('./match/harness.js');
    const { PHASE } = await import('../shared/constants.js');
    const entries = (pv) => ['hand', 'temp', 'board'].flatMap((area) => (pv[area] || []).filter(Boolean).map((piece) => ({ uid: piece.uid, area, piece })));
    const h = makeMatch({ mode: 'solo', difficulty: 'NORMAL', seed: 23 });
    // the order a browser gets them in: each m.private with the phase its m.public said until then
    const seen = [];
    let phase = null;
    h.onSend.push((id, msg) => { if (msg.t === 'm.private') seen.push(['private', phase]); });
    h.onBroadcast.push((msg) => { if (msg.t === 'm.public' && msg.phase !== phase) { phase = msg.phase; seen.push(['phase', phase]); } });
    h.start();
    try {
      h.toPrep(1);
      const at = seen.findIndex(([what, p]) => what === 'phase' && p === PHASE.PREP);
      assert.ok(at > 0, 'the prep was announced');
      assert.ok(seen.slice(0, at).some(([what]) => what === 'private') && !seen.slice(at).some(([what]) => what === 'private'),
        `the state the prep opens with comes before its phase, not after it (it would count as the main stage's) — ${why}`);
      const ps = h.ps('p_0');
      for (const p of [...ps.board.values(), ...ps.hand.filter(Boolean)]) if (p.kind === 'chess') ps.returnCopies(p);
      ps.board.clear();
      ps.hand.fill(null);
      ps.recompute();
      const [a, b] = chessOfTier(1, (r) => !r.isDiy && !!r.goldenId && r.position === 'MELEE').filter((id) => h.m.pool.left(id) >= 3);
      assert.ok(b, 'two tier-1 melee operators with an elite form');
      const pa = ps.acquireChess(a, { source: 'grant' });
      const pb = ps.acquireChess(b, { source: 'grant' });
      const t1 = legalTileFor(h.m, ps, a);
      assert.deepEqual(h.m.handle('p_0', { t: 'g.move', uid: pa.uid, to: { area: 'board', row: t1[0], col: t1[1] }, dir: 'RIGHT' }), { ok: true });
      let last = entries(ps.privateView());
      // setPrep's branch for a piece new on the board: on it now, not in the state before
      const step = () => {
        const next = entries(ps.privateView());
        const was = new Set(last.filter((e) => e.area === 'board').map((e) => e.uid));
        const out = { fresh: next.filter((e) => e.area === 'board' && !was.has(e.uid)).map((e) => e.uid), promo: [...promotionsOf(last, next, (id) => DATA.chess[id]).keys()] };
        last = next;
        return out;
      };
      assert.deepEqual(h.m.handle('p_0', { t: 'g.move', uid: pb.uid, to: { area: 'board', row: t1[0], col: t1[1] }, dir: 'RIGHT' }), { ok: true });
      assert.deepEqual(step(), { fresh: [pb.uid], promo: [] }, `a hand piece dropped on a deployed one: it stands on the board — ${why}`);
      for (let i = 0; i < 2; i++) ps.acquireChess(b, { source: 'grant' });
      const elite = [...ps.board.values()].find((p) => p.id === DATA.chess[b].goldenId);
      assert.ok(elite, 'the merge put its elite on the deployed copy\'s tile');
      assert.deepEqual(step(), { fresh: [elite.uid], promo: [elite.uid] }, `a merge's elite on the board — ${why}`);
    } finally { h.m.dispose(); }
    const app = readFileSync(path.join(ROOT, 'public', 'js', 'render', 'app.js'), 'utf8');
    assert.match(app, /fx\.promote\(v, [^\n]*\n\s+prepDeployed\(e, info\);/, `the merge branch reports its drop-in — ${why}`);
    assert.match(app, /if \(e\.area === 'board' && !prevBoard\.has\(e\.uid\) && v\.onDeploy\) \{ dropped = v\.onDeploy\(\); fx\.deploy\(v\); prepDeployed\(e, info\); \}/, `a kept view new on the board reports its drop-in — ${why}`);
    assert.match(app, /flushDeploys\(backFromBattle\);/, `the lineup after a battle is not \`built\` — ${why}`);
    assert.match(app, /queued: !sounding\.has\(e\.uid\), built: !restored \}\);/, why);
    const game = readFileSync(path.join(ROOT, 'public', 'js', 'screens', 'game.js'), 'utf8');
    assert.match(game, /if \(e\?\.area === 'board' && e\.built && prepMainRef\.current\) voiceForPlace\(e\.unit, e\.uid\);/, why);
    const main = game.indexOf('useEffect(() => { prepMainRef.current = phase === PHASE.PREP; }, [phase]);');
    assert.ok(main > game.indexOf('view.setPrep(priv, { editable') && game.indexOf('view.setPrep(priv, { editable') > 0,
      `the main stage is noted after setPrep's effect, so a state rendered together with the phase is not its — ${why}`);
  });

  test('several drop-ins in one prep state sound only the last of each item type (CHAR · TOKEN · EQUIP · MAGIC); the others keep EQUIP_BONUS and the 部署 line (real match path)', async () => {
    const why = 'docs/rules/audio.md 「배치 효과음」 「합성 정예의 배치음」: the client queues a dummy per changed tile (board tiles, then the hand) '
      + 'and its _PlayAudioWhenCharacterPlaced skips the sound while the queue holds one of the same AutoChessItemType — '
      + 'render/promote.js placementSoundsOf picks the last of each type, render/app.js setPrep collects its drop-ins (prepDeployed) '
      + 'and emits them after its loop with `queued`, audio.js prepDeploy sounds no placement for a queued one';
    const { placementSoundsOf, dummyTypeOf } = await import('../public/js/render/promote.js');
    const { makeMatch, chessOfTier, legalTileFor, giveItem } = await import('./match/harness.js');
    const h = makeMatch({ mode: 'solo', difficulty: 'NORMAL', seed: 23 }).start();
    let drops;
    let ids;
    try {
      h.toPrep(1);
      const ps = h.ps('p_0');
      for (const p of [...ps.board.values(), ...ps.hand.filter(Boolean)]) if (p.kind === 'chess') ps.returnCopies(p);
      ps.board.clear();
      ps.hand.fill(null);
      ps.recompute();
      const picks = chessOfTier(1, (r) => !r.isDiy && r.position === 'MELEE').filter((id) => h.m.pool.left(id) >= 1).slice(0, 3);
      assert.equal(picks.length, 3, 'three tier-1 melee operators');
      const pieces = picks.map((id) => ps.acquireChess(id, { source: 'grant' }));
      const before = new Set([...ps.hand.filter(Boolean), ...ps.board.values()].map((p) => p.uid));
      // one state: three bench → board placements and two items into the hand (an auto-deploy, a reward's handful)
      for (const p of pieces) {
        const t = legalTileFor(h.m, ps, p.id);
        assert.deepEqual(h.m.handle('p_0', { t: 'g.move', uid: p.uid, to: { area: 'board', row: t[0], col: t[1] }, dir: 'RIGHT' }), { ok: true });
      }
      const e1 = giveItem(h.m, ps, 'chess_item_1_01_e_a');
      const e2 = giveItem(h.m, ps, 'chess_item_1_01_e_b');
      const pv = ps.privateView();
      // setPrep's order (hand, temp, board) and its sounding branches: new on the board, new in the hand
      drops = ['hand', 'temp', 'board'].flatMap((area) => (pv[area] || []).filter((p) => p && (area === 'board' || !before.has(p.uid)))
        .map((p) => ({ uid: p.uid, area, type: dummyTypeOf(p.kind === 'item' ? { kind: 'item', itemType: h.m.gd.item(p.id)?.itemType } : { kind: p.kind === 'token' ? 'token' : 'op' }) })));
      ids = { board: pv.board.map((p) => p.uid), e1: e1.uid, e2: e2.uid };
    } finally { h.m.dispose(); }
    assert.equal(drops.length, 5, 'three operators and two items dropped in');
    assert.deepEqual([...placementSoundsOf(drops)].sort(), [ids.board[ids.board.length - 1], ids.e2].sort(),
      `the last operator on the board and the last item in the hand sound, the other three are skipped — ${why}`);
    // the queue goes through the board tiles before the hand: a board piece after a bench arrival in setPrep's order is not last
    assert.deepEqual([...placementSoundsOf([{ uid: 1, area: 'board', type: 'CHAR' }, { uid: 2, area: 'hand', type: 'CHAR' }, { uid: 3, area: 'board', type: 'CHAR' }])], [2], `the hand after the board — ${why}`);
    assert.deepEqual([...placementSoundsOf([{ uid: 1, area: 'board', type: 'CHAR' }, { uid: 2, area: 'board', type: 'TOKEN' }, { uid: 3, area: 'hand', type: 'MAGIC' }, { uid: 4, area: 'hand', type: 'EQUIP' }])].sort(), [1, 2, 3, 4],
      `one of each type: every one sounds — ${why}`);
    assert.deepEqual([dummyTypeOf({ kind: 'op' }), dummyTypeOf({ kind: 'token' }), dummyTypeOf({ kind: 'item', itemType: 'MAGIC' }), dummyTypeOf({ kind: 'item', itemType: 'EQUIP' })], ['CHAR', 'TOKEN', 'MAGIC', 'EQUIP'], why);
    // a queued drop-in: no placement sound; a golden EQUIP's EQUIP_BONUS (ChessMapInfo, another path) stays
    const a = manager();
    a.prepDeploy({ kind: 'op', defId: 'chess_diy_wang_6_a', spine: 'char_2027_wang' }, 1, true);
    a.prepDeploy({ kind: 'token', defId: 'token_10064_wang_stone1', spine: 'token_10064_wang_stone1' }, 2, true);
    a.prepDeploy({ kind: 'item', defId: 'chess_item_6_01_m', itemType: 'MAGIC' }, 3, true);
    a.prepDeploy({ kind: 'item', defId: 'chess_item_1_01_e_a', trapId: 'chess_item_1_01_e_a', itemType: 'EQUIP' }, 4, true);
    assert.deepEqual(a.played, [], `queued: no placement sound — ${why}`);
    a.prepDeploy({ kind: 'item', defId: 'chess_item_1_01_e_b', trapId: 'chess_item_1_01_e_b', itemType: 'EQUIP', golden: true }, 5, true);
    assert.deepEqual(a.played.map((p) => p.url), [manifest.audio.sfx.ui.itemMerge], `a queued golden EQUIP keeps its EQUIP_BONUS — ${why}`);
    a.prepDeploy({ kind: 'op', defId: 'chess_diy_wang_6_a', spine: 'char_2027_wang' }, 6);
    assert.equal(file(a.played[1].url), 'b_char_stwctpbn.mp3', `the last one sounds its own bank — ${why}`);
    const app = readFileSync(path.join(ROOT, 'public', 'js', 'render', 'app.js'), 'utf8');
    assert.match(app, /function prepDeployed\(e, info\) \{\n\s+deployBatch\.push\(\{ e, info \}\);\n\s+\}/, `prepDeployed collects — ${why}`);
    assert.match(app, /const sounding = placementSoundsOf\([^\n]*dummyTypeOf\([^\n]*\n\s+for \(const \{ e, info \} of batch\) emit\('pieceDeploy', \{ uid: e\.uid, area: e\.area, unit: info, queued: !sounding\.has\(e\.uid\), built: !restored \}\);/,
      `flushDeploys emits every drop-in, the skipped ones queued — ${why}`);
    const loopEnd = app.indexOf('    flushDeploys(backFromBattle);');
    assert.ok(loopEnd > app.indexOf('const remade = remadeOf(before, list);\n    deployBatch = [];') && loopEnd < app.indexOf("if (String(k).startsWith('p:') && !seen.has("),
      `setPrep flushes after its loop over the pieces — ${why}`);
    const game = readFileSync(path.join(ROOT, 'public', 'js', 'screens', 'game.js'), 'utf8');
    assert.match(game, /audio\.prepDeploy\(e\?\.unit, e\?\.uid, !!e\?\.queued\);/, `the game screen passes it on (the 部署 line stays) — ${why}`);
  });

  test('an Art (MAGIC: 神秘顾客 / 画卷 / 教鞭) the server accepts on the field sounds ON_ACT1AUTOCHESS_MAGIC_PLACE_BATTLE once; a refused one only the error', async () => {
    const why = 'docs/rules/audio.md 「배치 효과음」: the client plays …_MAGIC_PLACE_BATTLE when a MAGIC piece is placed to the battle '
      + '(_PlayAudioWhenCharacterPlaced); here g.art\'s success sound (ui/gameActions.js SUCCESS_SFX → sfx.ui.artPlace)';
    const { UI_SFX } = await import('../tools/assets/audio.mjs');
    assert.equal(UI_SFX.artPlace?.bank, 'battle.ON_ACT1AUTOCHESS_MAGIC_PLACE_BATTLE', why);
    assert.equal(file(manifest.audio.sfx.ui.artPlace), 'act1autochess_a_bat_usmgbf.mp3', `the manifest's file of that bank — ${why}`);
    const { net } = await import('../public/js/net.js');
    const { actions } = await import('../public/js/ui/gameActions.js');
    const { audio } = await import('../public/js/audio.js');
    const played = [];
    const orig = { request: net.request, sfx: audio.sfx };
    audio.sfx = (name) => { played.push(name); };
    try {
      net.request = async () => ({});
      assert.equal(await actions.art(9, 11, 6, 'LEFT'), true);
      assert.equal(await actions.art(9, 11, 6), true, 'the drag path without the direction wheel');
      assert.deepEqual(played, ['artPlace', 'artPlace'], `one per use, nothing else — ${why}`);
      played.length = 0;
      net.request = async () => { throw Object.assign(new Error('art limit'), { code: 'BAD_TARGET' }); };
      assert.equal(await actions.art(9, 11, 6), false);
      assert.deepEqual(played, ['error'], 'a refused Art is not placed: no placement sound');
    } finally { net.request = orig.request; audio.sfx = orig.sfx; }
  });

  test('battle: a deploy sounds once — not again right after the same model\'s prep drop-in; a 跟子 lands with its projectile birth, not a stone\'s', () => {
    const a = manager();
    a.handleBattleEvents([['spawn', { id: 7, spine: 'char_2027_wang', defId: 'chess_diy_wang_6_a', kind: 'op', side: 'ally' }], ['deploy', 7]]);
    assert.deepEqual(a.played.map((p) => file(p.url)), ['b_char_stwctpbn.mp3']);
    const b = manager();
    b.prepDeploy({ kind: 'op', defId: 'chess_diy_wang_6_a', spine: 'char_2027_wang' }, 1);
    b.handleBattleEvents([['spawn', { id: 7, spine: 'char_2027_wang', defId: 'chess_diy_wang_6_a', kind: 'op', side: 'ally' }], ['deploy', 7]]);
    assert.equal(b.played.length, 1, 'the prep drop-in already sounded');
    const c = manager();
    const S = 'token_10064_wang_stone1';
    c.handleBattleEvents([['spawn', { id: 8, spine: S, defId: S, kind: 'token', side: 'ally' }], ['deploy', 8],
      ['spawn', { id: 9, spine: S, defId: S, kind: 'token', side: 'ally' }], ['deploy', 9], ['fx', 'summon', 0, 0, { id: 9, follower: true, k: 'wang:thrown' }]]);
    assert.deepEqual(c.played.map((p) => file(p.url)), ['p_imp_stwctptkin.mp3', 'p_imp_stwctptkpa.mp3']);
  });

  test('battle start: each opening deploy sounds with its own event (the sim deploys one by one); the battle start\'s 部署 one interval after the last', async () => {
    const src = readFileSync(path.join(ROOT, 'public', 'js', 'audio.js'), 'utf8');
    assert.doesNotMatch(src, /OPENING_DEPLOY_STAGGER_MS/, 'no audio-side stagger on top of the sim\'s (it would double the delay)');
    const { OfficialVoiceGate, createVoicePolicy } = await import('../public/js/voicePolicy.js');
    const wait = (ms) => new Promise((r) => setTimeout(r, ms));
    const a = manager();
    a.setGameSpeed(2);                                   // PREBUILT_INTERVAL 0.2 game s = 100 ms, + OPENING_SLACK_MS 80
    const said = [];
    a.voice = (def, slot) => { said.push([def, slot]); return true; };
    a.voiceGate = new OfficialVoiceGate();
    a.voicePolicy = createVoicePolicy({ random: () => 0 });
    const ops = ['char_2027_wang', 'char_2026_yu', 'char_263_skadi'];
    for (const [i, spine] of ops.entries()) {
      a.handleBattleEvents([['spawn', { id: i + 1, spine, defId: 'x', kind: 'op', side: 'ally' }], ['deploy', i + 1]]);
      assert.equal(a.played.length, i + 1, 'its deploy sound at once');
      assert.deepEqual(said, [], 'no line while the opening comes in');
      await wait(100);                                   // the sim's next group
    }
    await wait(120);
    assert.deepEqual(said, [['char_2027_wang', 'place']], 'one 部署 line after the last piece + one interval');
    // a later deploy (a redeploy) is not part of it and says its own 部署 after the start burst
    a.handleBattleEvents([['spawn', { id: 9, spine: 'char_263_skadi', defId: 'x', kind: 'op', side: 'ally' }]]);
    a.voicePolicy.reset();
    a.handleBattleEvents([['deploy', 9]]);
    assert.equal(a.played.length, 4, 'a redeploy sounds at once');
    assert.deepEqual(said.map((x) => x[1]), ['place', 'place']);
    const b = manager();
    b.setGameSpeed(2);
    const bs = [];
    b.voice = (def, slot) => { bs.push(slot); return true; };
    b.voicePolicy = createVoicePolicy({ random: () => 0 });
    b.handleBattleEvents(ops.flatMap((spine, i) => [['spawn', { id: i + 1, spine, defId: 'x', kind: 'op', side: 'ally' }], ['deploy', i + 1]]));
    assert.equal(b.played.length, 3, 'a batch fed at once sounds at once');
    b.setFieldUnits([]);
    await wait(300);
    assert.deepEqual(bs, [], 'the pending line is cancelled with the field');
  });

  test('a 复活 (M3茧甲 / 埃芒加德: die + deploy + \'revive\' fx in one tick) keeps the deploy sound but says no 部署 line', () => {
    const a = manager();
    const said = [];
    a.voice = (def, slot) => { said.push(slot); return true; };
    a.handleBattleEvents([['spawn', { id: 1, spine: 'char_263_skadi', defId: 'x', kind: 'op', side: 'ally' }], ['deploy', 1]]);
    a._opening.at -= 5000;
    a.handleBattleEvents([['die', 1, 'killed'], ['deploy', 1], ['fx', 'revive', 0, 0, { id: 1, src: 'item:chess_item_4_12_e', key: 'r', left: 0 }]]);
    assert.deepEqual(said, ['start'], 'no 部署 line on the revive');
    assert.equal(a.played.filter((p) => file(p.url) === 'b_char_set.mp3').length, 2, 'b_char_set both times');
    a.handleBattleEvents([['deploy', 1]]);
    assert.deepEqual(said, ['start', 'place'], 'a plain redeploy still speaks');
  });

  test('望 stone pop: the token ability start (p_atk_stwctp_*) with its impact; S1\'s impact rides the DoT ticks', () => {
    const a = manager();
    const S = 'token_10064_wang_stone1';
    a.handleBattleEvents([['fx', 'zone', 0, 0, { token: S, skill: 1, id: 3, k: ['wang:1s'] }], ['fx', 'kitHit', 0, 0, { k: 'wang:1', id: 1 }],
      ['fx', 'zone', 0, 0, { token: S, skill: 2, id: 4, k: ['wang:2s', 'wang:2'] }], ['fx', 'zone', 0, 0, { token: S, skill: 2, id: 5, follower: true, k: ['wang:2fs', 'wang:2'] }],
      ['fx', 'zone', 0, 0, { token: S, skill: 3, id: 6, k: ['wang:3s', 'wang:3'] }]]);
    assert.deepEqual(a.played.map((p) => file(p.url)),
      ['p_atk_stwctp_d.mp3', 'p_imp_stwctp_d.mp3', 'p_atk_stwctp_h.mp3', 'p_imp_stwctp_h.mp3', 'p_atk_stwctps_h.mp3', 'p_imp_stwctp_h.mp3', 'p_atk_stwctp_s.mp3', 'p_imp_stwctp_s.mp3']);
  });
});

describe('a lone non-primary skill start sound is kept (maintainer report 2026-10-08: 望 S3 had no sound, tools/assets/plan.mjs)', () => {
  test('望 S3 skchr_wang_3 = ON_SKILL_START p_skill_stwctp_s (Battle_UI_Boost) — her S1 / S2 have none', () => {
    assert.equal(file(UNITS.char_2027_wang.skills?.['2']), 'p_skill_stwctp_s.mp3');
    assert.equal(UNITS.char_2027_wang.skills['0'], undefined);
    const a = manager();
    a.handleBattleEvents([['spawn', { id: 7, spine: 'char_2027_wang', defId: 'chess_diy_wang_6_a', kind: 'op', side: 'ally', skillIndex: 2 }], ['skill', 7, 1]]);
    assert.deepEqual(a.played.filter((p) => /p_skill/.test(p.url)).map((p) => file(p.url)), ['p_skill_stwctp_s.mp3']);
    const b = manager();
    b.handleBattleEvents([['spawn', { id: 7, spine: 'char_2027_wang', defId: 'chess_diy_wang_6_a', kind: 'op', side: 'ally', skillIndex: 0 }], ['skill', 7, 1]]);
    assert.equal(b.played.filter((p) => /p_skill/.test(p.url)).length, 0, 'S1 stays silent (no bank)');
    // the same gap left 3 more operators silent: 琳琅诗怀雅 S3, 普罗旺斯 S2, 华法琳 S2 (b_char_atkboost / healboost)
    for (const [id, i] of [['char_1033_swire2', '2'], ['char_145_prove', '1'], ['char_171_bldsk', '1']]) assert.equal(typeof UNITS[id].skills?.[i], 'string', id);
  });
});
