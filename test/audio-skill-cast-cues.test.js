// test/audio-skill-cast-cues.test.js — a CastSkill's own ability sounds (2026-10-29, docs/rules/audio.md 「스킬 시전 능력
// 소리」): the client casts the skill ability as the skill starts and emits its START as it starts, ON at its OnAttack frame,
// HIT on its targets — `.<k>` banks for the k-th child of a group ability, a sequence group's later child as the animated one
// ends. The builder (skill-mode-sfx.mjs castCues → sfx.units[def].castCues), the sim's 'skill' event timing
// (skills.js _evOn: [strike, end]) and the manager's waits; 薄绿 S2's ON_ABILITY_ATTACK_FINISH as her skill ends.

import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import { AudioManager, kitHitKey } from '../public/js/audio.js';
import { castCuesOf } from '../public/js/audioOfficial.js';
import { indexAudio } from '../tools/assets/audio.mjs';
import { bankOr, castCues, dropCastCues, loadSkillCast } from '../tools/assets/skill-mode-sfx.mjs';
import { KIT_HIT_BANKS } from '../tools/assets/kit-sfx.mjs';
import { enemyRec, makeBattle } from './helpers/battleHarness.js';
import { skillStartBank, skillStartSounds } from '../tools/assets/skill-sfx.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const OFFICIAL = path.join(ROOT, '.cache', 'gamedata', 'excel', 'audio_data.json');
const NO_DATA = !existsSync(OFFICIAL) && 'no .cache/gamedata';
const manifest = JSON.parse(readFileSync(path.join(ROOT, 'data', 'assets.json'), 'utf8'));
const file = (u) => String(u).split('/').pop();

// ten signals of the 2026-10-22 diagnosis (焰尾 S2's is her kit's, below) and the 10 shared-cue STARTs of 2026-11-17: charId, skill index, skillId, [file, at] in bank order (START, ON, HIT)
const CASES = [
  ['char_1050_chen3', 1, 'skchr_chen3_2', [['p_atk_hljdswd_h', 's']]],
  ['char_4036_forcer', 1, 'skchr_forcer_2', [['p_imp_fgun_s', 'a']]],
  ['char_474_glady', 2, 'skchr_glady_3', [['p_atk_seasword_h', 's']]], // .2 after the clip-less FinalAttack: the kit's 'kitHit'
  ['char_206_gnosis', 1, 'skchr_gnosis_2', [['p_atk_iceprick_h', 'a'], ['p_imp_iceprick_h', 'a']]],
  ['char_373_lionhd', 1, 'skchr_lionhd_2', [['p_skill_magblast', 'a']]],
  ['char_213_mostma', 1, 'skchr_mostma_2', [['p_skill_blacktimewand_shot', 'a']]],
  ['char_4194_rmixer', 2, 'skchr_rmixer_3', [['p_atk_ftmxbrtlm_skiiop', 's']]],
  ['char_4145_ulpia', 2, 'skchr_ulpia_3', [['p_atk_wtrbatnchr_s', 's'], ['p_atk_wtrbatnchrfr_s', 'a']]],
  ['char_494_vendla', 1, 'skchr_vendla_2', [['p_imp_brmblhl_h', 'e']]],
  // 2026-11-17: an ability START on a shared start cue (b_char_…) that differs from the skill's start sound sounds too —
  // 나이팅게일 S3's b_char_defboost after her field loop; a start sound's own file stays out (첸 더 던스트릭 S2, below)
  ['char_179_cgbird', 2, 'skchr_cgbird_3', [['b_char_defboost', 's']]],
  ['char_180_amgoat', 2, 'skchr_amgoat_3', [['b_char_atkboost', 's']]],
  ['char_195_glassb', 1, 'skchr_glassb_2', [['b_char_tactboost', 's']]],
  ['char_183_skgoat', 1, 'skchr_skgoat_2', [['b_char_tactboost', 's']]],
  ['char_174_slbell', 0, 'skchr_slbell_1', [['b_char_tactboost', 's']]],
  ['char_174_slbell', 1, 'skchr_slbell_2', [['b_char_tactboost', 's']]],
  ['char_173_slchan', 1, 'skchr_slchan_2', [['b_char_atkboost', 's']]],
  ['char_341_sntlla', 1, 'skchr_sntlla_2', [['b_char_atkboost', 's']]],
  ['char_199_yak', 0, 'skchr_yak_1', [['b_char_healboost', 's']]],
  ['char_199_yak', 1, 'skchr_yak_2', [['b_char_defboost', 's']]],
  // 2026-11-28: a CastSkill without a mode — its ability's banks sat among its mode's attack cues (abilityCues), and the cast
  // ends before any attack; the HIT of a cast that picks allies (trig.side 1) lands on the ally (冻河 S1's mark, 褐果 S1's heal)
  ['char_4244_tocka', 0, 'skchr_tocka_1', [['p_atk_rylntbwfr_d', 'a'], ['p_imp_rylntbw_d', 'a']]], // START = her start sound
  ['char_4244_tocka', 1, 'skchr_tocka_2', [['p_atk_rylntbwfr_h', 'a']]],
  // 2026-12-02: its HIT too — a RangedAttack sounds it as it shoots, at the cast's strike (docs/rules/audio.md 「공격 소리 신호」)
  ['char_400_weedy', 2, 'skchr_weedy_3', [['p_skill_bigwatercannon', 'a'], ['p_imp_bigwatercannon', 'a']]],
  ['char_113_cqbw', 0, 'skchr_cqbw_1', [['p_atk_grenade3_h', 'a']]],
  ['char_4041_chnut', 0, 'skchr_chnut_1', [['p_atk_staff_d', 'a'], ['p_imp_staff_d', 'a']]],
  ['char_258_podego', 1, 'skchr_podego_2', [['p_skill_flowerbullet_cast', 's']]],
];

function manager() {
  const a = new AudioManager({ win: null, getManifest: () => manifest, random: () => 0 });
  a.ctx = { currentTime: 0 };
  a.played = [];
  a._play = (url, o) => { a.played.push({ f: file(url), delay: o.delay ?? 0 }); };
  a.voice = () => false;
  return a;
}

describe('castCues: a CastSkill\'s own ability banks', () => {
  test('the builder: START at the cast, ON / HIT at the strike, a sequence child after the clip at the end', { skip: NO_DATA }, () => {
    const audio = indexAudio(JSON.parse(readFileSync(OFFICIAL, 'utf8')));
    const cast = loadSkillCast(ROOT);
    const kit = new Set(Object.values(KIT_HIT_BANKS));
    const leaf = (p) => p[0];
    for (const [charId, index, skillId, want] of CASES) {
      const start = skillStartSounds(audio, skillId); // the start sound (plan.mjs skillPaths: 벤델라 S2's is its .1 START)
      const out = castCues(audio, [{ index, skillId }], cast, leaf, start?.length ? { [index]: start } : {}, kit);
      const built = (out?.[String(index)] || []).map((c) => [file(c.u).replace(/\.mp3$/, ''), c.at]);
      assert.deepEqual(built, want, `${charId} S${index + 1} (builder)`);
      const got = (manifest.audio.sfx.units[charId]?.castCues?.[index] || []).map((c) => [file(c.u).replace(/\.mp3$/, ''), c.at]);
      assert.deepEqual(got, want, `${charId} S${index + 1} (manifest)`);
    }
  });

  test('the banks the start sound / extras / attack cues already play stay out (모스티마 S2 START layer, 플레임테일 S2 HIT)', () => {
    const files = (id, i) => (manifest.audio.sfx.units[id]?.castCues?.[i] || []).map((c) => file(c.u));
    assert.ok(!files('char_213_mostma', 1).includes('p_skill_blacktimewand_layer.mp3'), 'an extra (skillExtras)');
    assert.ok(!files('char_420_flamtl', 1).includes('p_imp_lightsword_n.mp3'), 'an impact-group HIT (skillHitCues)');
    assert.ok(!files('char_1050_chen3', 1).includes('b_char_atkboost.mp3'), 'the start sound');
    // 2026-11-28: a bank a kit key sounds at the kit's moment (그레이디어 S2 greyy2:s2on, 리젤로테 S2 liesel:s2on)
    assert.deepEqual(files('char_1027_greyy2', 1), [], 'greyy2:s2on (kit-sfx.mjs)');
    assert.deepEqual(files('char_4031_liesel', 1), [], 'liesel:s2on (kit-sfx.mjs)');
  });

  // `_onlyTrigAudioSignalForFirstSpell` 0: the ON signal goes out at every spell of the cast, and the kit times the later ones
  test('焰尾 S2 / 雪猎 S2: the ability\'s ON sounds at each of the cast\'s two spells', () => {
    for (const [chessId, skillIndex, f, gap] of [['chess_char_4_19_b', 1, 'p_skill_lightsword.mp3', 0.2], ['chess_char_3_11_b', 1, 'p_atk_sncrbw_h.mp3', null]]) {
      const h = makeBattle({ seed: 5, autoFinish: false, timeLimit: 60, flags: { dpPerSec: 0 }, captureNoisy: true, defs: { enemies: { d: enemyRec({ key: 'd', hp: 1e9, speed: 0 }) } },
        units: [{ uid: 1, chessId, skillIndex, row: 10, col: 5 }] });
      h.step();
      const u = h.unit(1), a = manager(), at = [];
      assert.equal(u.def.skill.index, skillIndex, chessId);
      h.spawn('d', { pos: [10, 6] });
      a.setFieldUnits([{ id: u.id, kind: 'op', side: 'ally', spine: u.def.charId, defId: u.def.charId, skillIndex }]);
      h.events.splice(0);
      u.skill.gainSp(999);
      for (let i = 0; i < 90 && !(h.b.time > at[0] + 1); i++) {   // (her second charge casts again later)
        if (!u.skill.activations) u.skill.activate('test');
        h.step();
        a.played.length = 0;
        a.handleBattleEvents(h.events.splice(0));
        for (const p of a.played) if (p.f === f) at.push(h.b.time + p.delay);
      }
      assert.equal(at.length, 2, `${chessId}: ${at.join()}`);
      assert.ok(at[1] > at[0] + 0.05 && (gap == null || Math.abs(at[1] - at[0] - gap) < 1e-6), `${chessId}: ${at.join()}`);
    }
  });

  test('a CastSkill without a mode: its cast\'s banks leave the skill\'s attack cues, and a START start sound is never held', () => {
    const units = manifest.audio.sfx.units;
    const modeFiles = (id, i) => (units[id]?.modes?.[i]?.cues || []).map((c) => file(c.u));
    // a kit that strikes the cast as an attack (鸿雪 S2) would sound it twice
    for (const [id, i, f] of [['char_4244_tocka', 0, 'p_atk_rylntbwfr_d.mp3'], ['char_4244_tocka', 0, 'p_atk_rylntbw_d.mp3'], ['char_4055_bgsnow', 1, 'p_atk_penarrow_h.mp3'], ['char_400_weedy', 2, 'p_skill_bigwatercannon.mp3'], ['char_4247_oxi', 0, 'p_atk_xtlfgbw_d.mp3']]) {
      assert.ok(Array.isArray(units[id]?.modes?.[i]?.cues), `${id} S${i + 1} keeps its mode cue list`);
      assert.ok(!modeFiles(id, i).includes(f), `${id} S${i + 1}: ${f} is the cast's, not an attack's`);
    }
    assert.ok(modeFiles('char_420_flamtl', 1).includes('p_imp_lightsword_n.mp3'), 'an impact-group HIT of a melee ability stays with the damage');
    assert.ok(!modeFiles('char_400_weedy', 2).includes('p_imp_bigwatercannon.mp3'), '温蒂 S3: a RangedAttack\'s HIT is the cast\'s (castCues), not the damage\'s');
    for (const [id, i] of [['char_4244_tocka', 0], ['char_4244_tocka', 1], ['char_4247_oxi', 0], ['char_1040_blaze2', 0]]) {
      assert.ok(!units[id].modes[i].deferStart, `${id} S${i + 1}: its START start sound sounds as it casts`);
    }
    assert.ok(units.char_245_cello.modes[0].deferStart, '塑心 S1: an ON fallback start still waits (not the ability\'s START)');
  });

  // 2026-11-28: such a skill switches no mode, so the attacks it runs are the Default's (`Character.get_attack` = the current
  // mode's `_attack`); only the attack a kit strikes the cast as (the sim's 'swing' 10th field 1) keeps the entry's cues
  test('a CastSkill without a mode is marked `cast` and loses its role sounds (the builder, every such entry of the manifest)', () => {
    const leaf = (u) => ({ u, at: 'a' });
    const modes = { 0: { cues: [leaf('x'), leaf('y')], attack: 'x', on: 'y', hit: 'z', grp: { attack: 'g' }, mix: { attack: {} }, deferStart: true }, 1: { cues: [leaf('m')], attack: 'm' } };
    dropCastCues(modes, { 0: [{ u: 'x', at: 'a' }] }, {}, (i) => i === 0);
    assert.deepEqual(modes[0], { cues: [leaf('y')], deferStart: true, cast: 1 }, 'cast: 1, the cast\'s cue out, no attack / on / hit / grp / mix');
    assert.deepEqual(modes[1], { cues: [leaf('m')], attack: 'm' }, 'a skill with a mode keeps its entry');
    const bare = { 0: { attack: 'x' } };
    dropCastCues(bare, null, {}, () => true);
    assert.deepEqual(bare[0], { cues: [], cast: 1 }, 'no cue list of its own: [] (its cast\'s strike sounds no attack cue)');
    const units = manifest.audio.sfx.units;
    let n = 0;
    for (const [id, u] of Object.entries(units)) for (const [i, m] of Object.entries(u.modes || {})) {
      if (!m?.cast) continue;
      n++;
      assert.ok(Array.isArray(m.cues), `${id} S${+i + 1}: a cue list`);
      for (const k of ['attack', 'on', 'hit', 'grp', 'mix', 'noHit']) assert.ok(!(k in m), `${id} S${+i + 1}: no ${k} — its other attacks are the Default's`);
    }
    assert.ok(n >= 30, `the CastSkills without a mode carry the mark (${n})`);
    for (const [id, i] of [['char_1040_blaze2', 0], ['char_4244_tocka', 0], ['char_4146_nymph', 1], ['char_4055_bgsnow', 1], ['char_4247_oxi', 0]]) assert.equal(units[id].modes[i].cast, 1, `${id} S${i + 1}`);
    assert.ok(!units.char_1040_blaze2.modes[1].cast, '烛煌 S2 switches to its mode: no mark');
  });

  test('the manager: during 烛煌 S1 an attack sounds the Default\'s cues; the strike the sim names the cast\'s sounds none of them', () => {
    const a = manager();
    a.setFieldUnits([{ id: 1, kind: 'op', side: 'ally', spine: 'char_1040_blaze2', defId: 'char_1040_blaze2', skillIndex: 0 }, { id: 2, kind: 'enemy', side: 'enemy', spine: 'enemy_1007_slime' }]);
    a.handleBattleEvents([['skill', 1, 1]]);
    a.played.length = 0;
    a.handleBattleEvents([['swing', 1, 0.3, 'none'], ['atk', 1, 2, 'none'], ['dmg', 2, 100, 'phys', 0, 1]]);
    assert.deepEqual(a.played.map((p) => p.f).filter((f) => /hcnsrfr/.test(f)), ['p_atk_hcnsrfr_n.mp3', 'p_imp_hcnsrfr_n.mp3'], 'a normal attack while S1 runs');
    a.played.length = 0;
    a.handleBattleEvents([['swing', 1, 0.3, 'none', 0, null, 0, 0, null, 1], ['atk', 1, 2, 'none'], ['dmg', 2, 100, 'phys', 0, 1]]);
    assert.deepEqual(a.played.map((p) => p.f).filter((f) => /hcnsrfr_n/.test(f)), [], 'the cast\'s strike: none of the Default\'s');
    // 烛煌 S2 switches to its mode: its attacks keep sounding that mode's
    a.handleBattleEvents([['skill', 1, 0]]);
    a.setFieldUnits([{ id: 1, kind: 'op', side: 'ally', spine: 'char_1040_blaze2', defId: 'char_1040_blaze2', skillIndex: 1 }, { id: 2, kind: 'enemy', side: 'enemy', spine: 'enemy_1007_slime' }]);
    a.handleBattleEvents([['skill', 1, 1]]);
    a.played.length = 0;
    a.handleBattleEvents([['swing', 1, 0.3, 'none'], ['atk', 1, 2, 'none']]);
    assert.deepEqual(a.played.map((p) => p.f).filter((f) => /hcnsrfr/.test(f)), ['p_atk_hcnsrfr_h.mp3']);
  });

  test('real match path: 妮芙 S2 — the attack it waits for carries the 10th field, sounds no attack cue; her other attacks the Default\'s', async () => {
    const { makeMatch, give, legalTileFor, clearPieces, specOf, battleOf } = await import('./match/harness.js');
    const seats = [{ seat: 0, playerId: 'p_0', name: 'P0', isBot: false, connected: true }];
    const h = makeMatch({ mode: 'solo', difficulty: 'NORMAL', seats, seed: 11 }).start();
    h.toPrep(4);
    const m = h.m, ps = h.ps('p_0');
    clearPieces(ps);
    give(m, ps, 'chess_char_5_22_a', 'board', legalTileFor(m, ps, 'chess_char_5_22_a'));
    const spec = specOf(m, ps);
    const b = battleOf(m, spec);
    b.start();
    m.dispose?.();
    const nymph = b.allyUnits.find((u) => u.def?.charId === 'char_4146_nymph');
    assert.ok(nymph, 'she is on the field');
    const a = manager();
    a.setFieldUnits([{ id: nymph.id, kind: 'op', side: 'ally', spine: 'char_4146_nymph', defId: 'chess_char_5_22_a', skillIndex: 1 }, ...b.enemies.map((e) => ({ id: e.id, kind: 'enemy', side: 'enemy', spine: 'enemy_1007_slime' }))]);
    let casts = 0, normal = 0, on = false;
    while (!b.finished && b.time < 150 && (casts < 1 || normal < 2)) {
      b.step();
      const ev = b.drainEvents();
      for (const x of ev) {
        if (x[0] === 'spawn' && x[1]?.side === 'enemy') a.handleBattleEvents([x]);
        if (x[1] !== nymph.id) continue;
        if (x[0] === 'skill') on = !!x[2];
        if (x[0] !== 'swing') { if (x[0] === 'skill') a.handleBattleEvents([x]); continue; }
        a.played.length = 0;
        a.handleBattleEvents([x]);
        const starts = a.played.map((p) => p.f).filter((f) => f === 'p_atk_scbslck_n.mp3');
        if (x[9] === 1) { casts++; assert.ok(on && nymph.skill.pending, 'only the attack S2 waits for'); assert.deepEqual(starts, [], 'the cast\'s strike: no Default START'); }
        else { normal++; assert.deepEqual(starts, ['p_atk_scbslck_n.mp3'], 'a normal attack: the Default START'); }
      }
    }
    assert.ok(casts >= 1 && normal >= 2, `her S2 was cast as an attack (${casts}) beside normal attacks (${normal})`);
  });

  test('the manager: 冻河 S1 — START as it casts, ON and the ally\'s HIT at the strike, once', () => {
    const a = manager();
    a.gameSpeed = () => 1;
    a.setFieldUnits([{ id: 1, kind: 'op', side: 'ally', spine: 'char_4244_tocka', defId: 'char_4244_tocka', skillIndex: 0 }]);
    a.handleBattleEvents([['skill', 1, 1, null, [0.367, 1.167]]]);
    a.handleBattleEvents([['castHit', 1], ['skill', 1, 0]]);
    assert.deepEqual(a.played.filter((p) => /rylntbw/.test(p.f)).map((p) => [p.f, p.delay]),
      [['p_atk_rylntbwfr_d.mp3', 0.367], ['p_imp_rylntbw_d.mp3', 0.367], ['p_atk_rylntbw_d.mp3', 0]]);
  });

  test('a group skill ability is its first child with a clip (인포서 S2: knock_back `Skill`, not the clip-less aura)', () => {
    const chess = JSON.parse(readFileSync(path.join(ROOT, 'data', 'chess.json'), 'utf8'));
    const c = (chess.chess || chess).chess_char_3_07_a.skill.cast;
    assert.equal(c.clip, 'Skill');
    assert.ok(c.hit > 0 && c.hit < c.dur, `its strike frame ${c.hit} inside the clip ${c.dur}`);
    assert.equal(c.face, 2, 'knock_back turns to its deploy direction');
  });

  test('castCuesOf: the waits from the skill event\'s [strike, end]', () => {
    const entry = { castCues: { 1: [{ at: 's', u: 'a' }, { at: 'a', u: 'b' }, { at: 'e', u: 'c' }] } };
    assert.deepEqual(castCuesOf(entry, 1, [0.3, 1.1]).map((x) => x.after), [0, 0.3, 1.1]);
    assert.deepEqual(castCuesOf(entry, 1, undefined).map((x) => x.after), [0, 0, 0], 'no timing: at once');
    assert.deepEqual(castCuesOf(entry, 2, [0.3, 1.1]), []);
  });

  test('the manager: 벤델라 S2 .2 START waits for the cast\'s end, 노시스 S2 HIT keeps its own 0.1 s', () => {
    const a = manager();
    a.gameSpeed = () => 1;
    a.setFieldUnits([
      { id: 1, kind: 'op', side: 'ally', spine: 'char_494_vendla', defId: 'chess_char_1_06_a', skillIndex: 1 },
      { id: 2, kind: 'op', side: 'ally', spine: 'char_206_gnosis', defId: 'chess_char_4_13_a', skillIndex: 1 },
    ]);
    a.handleBattleEvents([['skill', 1, 1, null, [0.2, 0.6]]]);
    assert.deepEqual(a.played.filter((p) => p.f === 'p_imp_brmblhl_h.mp3').map((p) => p.delay), [0.6]);
    a.played.length = 0;
    a.handleBattleEvents([['skill', 2, 1, null, [0.5, 1.2]]]);
    const d = Object.fromEntries(a.played.filter((p) => /iceprick/.test(p.f)).map((p) => [p.f, p.delay]));
    assert.deepEqual(d, { 'p_atk_iceprick_h.mp3': 0.5, 'p_imp_iceprick_h.mp3': 0.6 });
  });

  test('real match path (Match → buildBattleSpec → createBattleFromSpec): 레온하르트 S2\'s event carries its strike, the blast waits for it', async () => {
    const { makeMatch, give, legalTileFor, clearPieces, specOf, battleOf } = await import('./match/harness.js');
    const seats = [{ seat: 0, playerId: 'p_0', name: 'P0', isBot: false, connected: true }];
    const h = makeMatch({ mode: 'solo', difficulty: 'NORMAL', seats, seed: 11 }).start();
    h.toPrep(4);
    const m = h.m, ps = h.ps('p_0');
    clearPieces(ps);
    give(m, ps, 'chess_char_4_14_a', 'board', legalTileFor(m, ps, 'chess_char_4_14_a'));
    const spec = specOf(m, ps);
    const b = battleOf(m, spec);
    b.start();
    m.dispose?.();
    const lion = b.allyUnits.find((u) => u.def?.charId === 'char_373_lionhd');
    let on = null;
    while (!b.finished && b.time < 150 && !on) { b.step(); on = b.drainEvents().find((x) => x[0] === 'skill' && x[1] === lion.id && x[2]); }
    assert.ok(on, 'his S2 was cast');
    const t = lion.skill.castTiming();
    assert.deepEqual(on[4], [Math.round(t.strike * 1000) / 1000, Math.round(t.action * 1000) / 1000]);
    assert.ok(on[4][0] > 0 && on[4][0] < on[4][1], `strike ${on[4][0]} inside the cast ${on[4][1]}`);
    const a = manager();
    a.gameSpeed = () => 1;
    a.setFieldUnits([{ id: lion.id, kind: 'op', side: 'ally', spine: 'char_373_lionhd', defId: 'chess_char_4_14_a', skillIndex: 1 }]);
    a.handleBattleEvents([on]);
    assert.deepEqual(a.played.filter((p) => p.f === 'p_skill_magblast.mp3').map((p) => p.delay), [on[4][0]]);
  });
});

describe('薄绿 S2: ON_ABILITY_ATTACK_FINISH as the skill ends', () => {
  test('the kit key, its bank and the manifest; the burst 0.6 s later sounds nothing of its own', () => {
    assert.equal(KIT_HIT_BANKS['mint:s2end'], 'battle.ON_ABILITY_ATTACK_FINISH.skchr_mint_2');
    assert.equal(file(manifest.audio.sfx.kit['mint:s2end']), 'p_skill_magend.mp3');
    const unitOf = (id) => (id === 7 ? { def: 'char_388_mint' } : { def: 'char_1045_svash2' });
    assert.equal(kitHitKey('aoe', { id: 7, skill: 'mint_2', radius: 2 }, unitOf), null);
  });

  test('the manager: her S2 \'skill\' off sounds it, not her S1', () => {
    const run = (skillIndex, k = []) => {
      const a = manager();
      a.setFieldUnits([{ id: 7, kind: 'op', side: 'ally', spine: 'char_388_mint', defId: 'chess_char_3_08_a', skillIndex }]);
      a.handleBattleEvents([['skill', 7, 1]]);
      a.played = [];
      a.handleBattleEvents([['skill', 7, 0, null, null, ...k]]);
      return a.played.filter((p) => p.f === 'p_skill_magend.mp3').length;
    };
    assert.equal(run(1, ['mint:s2end']), 1);
    assert.equal(run(0), 0);
  });

  test('歌蕾蒂娅 S3: the Chant\'s spell (kit fx \'kitHit\', one frame after the cast) sounds its ON, skchr_glady_3.2', () => {
    assert.equal(KIT_HIT_BANKS['glady:s3'], 'battle.ON_ABILITY_ON.skchr_glady_3.2');
    assert.equal(file(manifest.audio.sfx.kit['glady:s3']), 'p_skill_seasummon.mp3');
    assert.equal(kitHitKey('tornado', { id: 7, tgt: 2 }, () => ({ def: 'char_474_glady' })), null, 'the kit\'s event carries its key (`k`)');
  });
});

// 2026-11-28, docs/rules/audio.md 「스킬 시전 능력 소리」 (시작음의 가중 변형): a skill start bank of several files draws one by
// weight per play (SoundFXBank._GenerateWeightedRandomSound) — the start leaf alone kept only the first file (丰川祥子 S1 d1).
describe('a skill start bank of several files: one drawn by weight', () => {
  const SKILLS = path.join(ROOT, '.cache', 'gamedata', 'excel', 'skill_table.json');
  test('every multi-file start bank of a manifest unit\'s start sound is its `skillOr`, with the bank\'s weights', { skip: NO_DATA || (!existsSync(SKILLS) && 'no skill_table') }, () => {
    const audio = indexAudio(JSON.parse(readFileSync(OFFICIAL, 'utf8')));
    const units = Object.entries(manifest.audio.sfx.units);
    const seen = [];
    for (const sid of Object.keys(JSON.parse(readFileSync(SKILLS, 'utf8')))) {
      const or = bankOr(audio, skillStartBank(audio, sid), (p) => p[0]);
      if (!or) continue;
      const want = or.map((x) => [file(x.u).toLowerCase(), x.w]);
      for (const [id, u] of units) {
        const starts = u.skills ? Object.entries(u.skills) : typeof u.skill === 'string' ? [[Object.keys(u.skillOr ?? {})[0] ?? '?', u.skill]] : [];
        for (const [i, url] of starts) {
          if (typeof url !== 'string' || file(url).toLowerCase() !== want[0][0]) continue;
          seen.push(`${id}:${i}`);
          const got = (u.skillOr?.[i] || []).map((x) => [file(x.u).toLowerCase(), x.w]);
          assert.deepEqual(got, want, `${id} skill ${i} (${sid}): its start bank's files, else the manager plays only ${want[0][0]} — plan.mjs skillOr, docs/rules/audio.md 「스킬 시전 능력 소리」`);
        }
      }
    }
    for (const k of ['char_4182_oblvns:0', 'char_4182_oblvns:2', 'char_245_cello:0']) assert.ok(seen.includes(k), `${k} was checked (${seen.join(', ')})`);
  });

  test('the manager: 丰川祥子 S1 sounds d1 / d2 / d3 by the roll (40·30·30), S3 s1 / s2 (50·50) — one file per start', () => {
    const run = (skillIndex, r) => {
      const a = manager();
      a.random = () => r;
      a.setFieldUnits([{ id: 1, kind: 'op', side: 'ally', spine: 'char_4182_oblvns', defId: 'char_4182_oblvns', skillIndex }]);
      a.handleBattleEvents([['skill', 1, 1]]);
      return a.played.map((p) => p.f).filter((f) => /^p_skill_mjckyrd(glsnt_d|slnt_s)\d/.test(f));
    };
    assert.deepEqual(run(0, 0), ['p_skill_mjckyrdglsnt_d1.mp3']);
    assert.deepEqual(run(0, 0.5), ['p_skill_mjckyrdglsnt_d2.mp3']);
    assert.deepEqual(run(0, 0.8), ['p_skill_mjckyrdglsnt_d3.mp3']);
    assert.deepEqual(run(2, 0.2), ['p_skill_mjckyrdslnt_s1.mp3']);
    assert.deepEqual(run(2, 0.6), ['p_skill_mjckyrdslnt_s2.mp3']);
  });
});
