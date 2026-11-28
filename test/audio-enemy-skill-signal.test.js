// test/audio-enemy-skill-signal.test.js — an enemy skill's sound signal (docs/rules/audio.md 「적 소리」 적 스킬의 신호 id,
// 2026-11-28): EnemySkill.AssignData signals a skill `'{enemy id}.{name}'` only when its EnemySkill sets `_addEnemyIdToSignalId`,
// else by its bare GameObject name (tools/local-extract/char_audio.py → local-char-audio.json `skillSig`, read by
// tools/assets/skill-mode-sfx.mjs enemySkillCues). “自在” (enemy_1517_xi): its second form's 纬地经天 mark
// (CrossAttackMarkReborn, an AbilityParallelGroup — child i signals `.{i + 1}`) sounds battle.ON_ABILITY_START.CrossAttackMarkReborn.1
// as it is cast; the mark buffs' own audioSignal enemy_xi_mark_audio has no bank, so the marks themselves are silent.
// Every enemy skill carries its form; a bare skill owns the name's `.<k>` banks only as a group's children (`skillKids`).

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
  // Mark is a group of two (skillKids): its bare `.1` is its child's; Boom is flagged: the enemy id before it
  assert.deepEqual(got({ skills: { Mark: [], Boom: [] }, skillSig: { Mark: 0, Boom: 1 }, skillKids: { Mark: 2 } }), { mark: ['s:bare_start.mp3'], boom: ['a:own_on.mp3'] });
  // a bare skill that is one ability owns none of the name's `.<k>` banks (another enemy's group children)
  assert.deepEqual(got({ skills: { Mark: [] }, skillSig: { Mark: 0 } }), {});
  // a skill without its `skillSig` stops the build — guessing the form was what left the bare-name skills silent
  assert.throws(() => enemySkillCues(audio, 'enemy_x', { skills: { Mark: [], Boom: [] } }, leaf), /enemy_x skill Mark has no skillSig.*char_audio\.py.*적 스킬의 신호 id/);
});

test('local-char-audio.json: every enemy skill has its signal form (skillSig) — the manifest build stops on one without', () => {
  const all = loadCharAudio(ROOT);
  const missing = [];
  let n = 0;
  for (const [id, e] of Object.entries(all)) {
    for (const name of Object.keys(e.skills || {})) { n++; if (e.skillSig?.[name] !== 0 && e.skillSig?.[name] !== 1) missing.push(`${id}:${name}`); }
    for (const [name, k] of Object.entries(e.skillKids || {})) assert.ok(name in (e.skills || {}) && Number.isInteger(k) && k > 1, `${id} skillKids.${name}`);
  }
  assert.ok(n > 150, `the enemy skills were read (${n})`);
  assert.deepEqual(missing, [], 're-extract them: tools/local-extract/char_audio.py --id <enemy> (CN-only enemies with --client <CN client>) — docs/rules/audio.md 「적 소리」 적 스킬의 신호 id');
  assert.equal(all.enemy_1509_mousek?.skillKids?.Mark, 2, '鼠王\'s Mark (MaxHpAsc / MaxHpDes)');
  assert.equal(all.enemy_1104_lfkght?.skillSig?.AtkDesWeaken, 0);
  assert.equal(all.enemy_1104_lfkght?.skillKids?.AtkDesWeaken, undefined, '锋盔骑士团学徒\'s AtkDesWeaken is one ability');
});

test('the bare-name skills sound their official banks in the manifest (暴鸰, 鼠王, 泥岩, 萨卡兹子裔工匠); 锋盔骑士团学徒 none', { skip: NO_DATA }, () => {
  const u = manifest.audio.sfx.units;
  const cues = (id, k) => (u[id]?.sk?.[k] ?? []).map((c) => `${c.at}:${file(c.u)}`);
  const hint = ' — rebuild with tools/fetch-assets.mjs (--add-only when the file is missing)';
  assert.deepEqual(cues('enemy_1040_bombd', 'boomb'), ['s:e_atk_uav_nbomb.mp3', 'd:e_imp_uav_nbomb.mp3'], `暴鸰 Boomb START (bare) + its bomb's HIT${hint}`);
  assert.deepEqual(cues('enemy_1509_mousek', 'driftsand'), ['s:e_skill_driftsand_cast.mp3', 'a:e_skill_driftsand.mp3'], `鼠王 DriftSand${hint}`);
  assert.deepEqual(cues('enemy_1509_mousek', 'sandstorm'), ['s:e_skill_sandstorm_cast.mp3', 'a:e_skill_sandstorm.mp3', 'd:e_imp_mousek_n.mp3'], `鼠王 SandStorm${hint}`);
  assert.deepEqual(cues('enemy_1511_mdrock', 'refreshshield'), ['s:e_skill_refreshshield.mp3'], `泥岩 RefreshShield${hint}`);
  assert.deepEqual(cues('enemy_1223_dmech', 'charge_gunctrl'), ['a:e_atk_chargevibe.mp3', 'd:e_skill_chargeloop.mp3'], `萨卡兹子裔工匠 charge_gunctrl ON${hint}`);
  assert.equal(u.enemy_1104_lfkght?.sk, undefined, 'AtkDesWeaken signals its bare name, which has no bank: .1 / .2 are not its own');
});

test('real match path: 泥岩\'s shield refresh sounds e_skill_refreshshield once per cast', async () => {
  const { makeMatch, give } = await import('./match/harness.js');
  const { buildBattleSpec, createBattleFromSpec } = await import('../server/sim/spec.js');
  const mh = makeMatch({ mode: 'solo', difficulty: 'NORMAL', humans: 1, seed: 11 }).start();
  mh.toPrep(3);
  const m = mh.m, ps = mh.ps('p_0');
  for (const p of [...ps.board.values(), ...ps.hand.filter(Boolean)]) if (p.kind === 'chess') ps.returnCopies(p);
  ps.board.clear(); ps.hand.fill(null); ps.recompute();
  give(m, ps, 'chess_char_1_03_a', 'board', [10, 5]);
  const spec = buildBattleSpec({ ...m._normalOpts(ps), battleId: 'mdrock-shield-sound', fieldId: 'n:p_0', kind: 'normal', content: m.battleContent, timeLimit: 90,
    spawns: [{ time: 0, enemyKey: 'enemy_1511_mdrock', routeIndex: 0, count: 1, interval: 0, pos: [10, 7], mods: { speedMul: 0 } }] });
  const b = createBattleFromSpec(JSON.parse(JSON.stringify(spec)), m.ds);
  const a = new AudioManager({ win: null, getManifest: () => manifest, random: () => 0 });
  a.ctx = { currentTime: 0 };
  a.voice = () => false;
  const played = [];
  a._play = (url) => { played.push({ f: file(url), t: b.time }); };
  a.setFieldUnits([]);
  const casts = [];
  b.start();
  for (const u of b.allyUnits) if (u.kind === 'op') b.addBuff(u, { key: 'test:tough', duration: Infinity, flags: { invulnerable: true } });
  while (b.time < 40) {
    b.step();
    const ev = b.drainEvents();
    for (const x of ev) if (x[0] === 'fx' && x[1] === 'enemySkill' && x[4]?.ability === 'RefreshShield') casts.push(b.time);
    a.handleBattleEvents(ev);
  }
  assert.ok(casts.length >= 1, 'the shield is refreshed');
  assert.deepEqual(played.filter((p) => p.f === 'e_skill_refreshshield.mp3').map((p) => p.t), casts, 'once, at each cast');
  assert.deepEqual(b.errors.map((x) => x.error?.message), []);
  m.dispose?.();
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

// 鼠王 (enemy_1509_mousek) Skills/Mark (docs/rules/audio.md 「적 소리」 적 스킬의 신호 id, 2026-11-28): each child's spell signals its HIT on
// its cast target (AbilityStandard.OnCastOnTarget) — battle.ON_ABILITY_HIT.Mark.1 is the first child's (MaxHpAsc, the lowest max
// HP: its `_abilities[0]`), MaxHpDes's .2 has no bank; the sim names the child (fx 'enemySkillHit' `sub`), the manifest the
// bank's child (`k`). Before, the cue waited for damage the mark never deals: silent.
test('enemySkillCues: a group child\'s HIT bank carries its child index (k); START / ON and the skill\'s own HIT none', () => {
  const banks = {
    'battle.ON_ABILITY_HIT.Mark.1': 'hit1', 'battle.ON_ABILITY_START.Mark.2': 'start2', 'battle.ON_ABILITY_HIT.enemy_x.Boom': 'own_hit',
  };
  const audio = indexAudio({ soundFXBanks: Object.entries(banks).map(([name, f]) => ({ name, sounds: [{ asset: `Audio/Sound_Beta_2/Enemy/e_skill/${f}`, weight: 1 }], maxSoundAllowed: 1, customMixerGroup: 'Battle_Skill_Important' })) });
  const got = enemySkillCues(audio, 'enemy_x', { skills: { Mark: [], Boom: [] }, skillSig: { Mark: 0, Boom: 1 }, skillKids: { Mark: 2 } }, leaf);
  assert.deepEqual(got.mark.map((c) => `${c.at}:${file(c.u)}:${c.k ?? '-'}`), ['s:start2.mp3:-', 'd:hit1.mp3:1']);
  assert.deepEqual(got.boom.map((c) => `${c.at}:${file(c.u)}:${c.k ?? '-'}`), ['d:own_hit.mp3:-']);
});

test('鼠王\'s Mark: the manifest\'s HIT cue is MaxHpAsc\'s (Mark.1 → k 1, e_skill_mousekmarkhigh)', { skip: NO_DATA }, () => {
  const sk = manifest.audio.sfx.units.enemy_1509_mousek?.sk ?? {};
  assert.deepEqual((sk.mark ?? []).map((c) => `${c.at}:${file(c.u)}:${c.k}`), ['d:e_skill_mousekmarkhigh.mp3:1'],
    'sfx.units.enemy_1509_mousek.sk.mark — rebuild with tools/fetch-assets.mjs (--add-only)');
});

test('AudioManager: fx enemySkillHit plays only the HIT cues of the child it names', () => {
  const man = { audio: { sfx: { units: { enemy_y: { sk: { mark: [{ at: 'd', u: '/x/one.mp3', k: 1 }, { at: 'd', u: '/x/two.mp3', k: 2 }, { at: 's', u: '/x/start.mp3' }, { at: 'd', u: '/x/own.mp3' }] } } } } } };
  const a = new AudioManager({ win: null, getManifest: () => man, random: () => 0 });
  a.ctx = { currentTime: 0 };
  a.voice = () => false;
  const played = [];
  a._play = (url) => { played.push(file(url)); };
  a.setFieldUnits([]);
  a.units.set(7, { def: 'enemy_y', side: 'enemy' });
  a.handleBattleEvents([['fx', 'enemySkillHit', 0, 0, { id: 7, ability: 'Mark', sub: 1, tgt: 3 }]]);
  assert.deepEqual(played, ['one.mp3']);
  a.handleBattleEvents([['fx', 'enemySkillHit', 0, 0, { id: 7, ability: 'Mark', sub: 2, tgt: 3 }]]);
  assert.deepEqual(played, ['one.mp3', 'two.mp3']);
  a.handleBattleEvents([['fx', 'enemySkillHit', 0, 0, { id: 7, ability: 'Mark', tgt: 3 }]]);
  assert.deepEqual(played, ['one.mp3', 'two.mp3', 'own.mp3']);
});

test('real match path: 鼠王\'s mark sounds e_skill_mousekmarkhigh once, at the spell on the lowest-max-HP unit; the mark moving sounds nothing', { skip: NO_DATA }, async () => {
  const { makeMatch, give } = await import('./match/harness.js');
  const { buildBattleSpec, createBattleFromSpec } = await import('../server/sim/spec.js');
  const mh = makeMatch({ mode: 'solo', difficulty: 'NORMAL', humans: 1, seed: 11 }).start();
  mh.toPrep(3);
  const m = mh.m, ps = mh.ps('p_0');
  for (const p of [...ps.board.values(), ...ps.hand.filter(Boolean)]) if (p.kind === 'chess') ps.returnCopies(p);
  ps.board.clear(); ps.hand.fill(null); ps.recompute();
  give(m, ps, 'chess_char_1_03_a', 'board', [10, 5]);
  give(m, ps, 'chess_char_1_01_a', 'board', [12, 5]);
  give(m, ps, 'chess_char_1_02_a', 'board', [8, 5]);
  const spec = buildBattleSpec({ ...m._normalOpts(ps), battleId: 'mousek-mark-sound', fieldId: 'n:p_0', kind: 'normal', content: m.battleContent, timeLimit: 90,
    spawns: [{ time: 0, enemyKey: 'enemy_1509_mousek', routeIndex: 0, count: 1, interval: 0, pos: [10, 7], mods: { speedMul: 0 } }] });
  const b = createBattleFromSpec(JSON.parse(JSON.stringify(spec)), m.ds);
  const a = new AudioManager({ win: null, getManifest: () => manifest, random: () => 0 });
  a.ctx = { currentTime: 0 };
  a.voice = () => false;
  const played = [];
  a._play = (url) => { played.push({ f: file(url), t: b.time }); };
  a.setFieldUnits([]);
  const casts = [], hits = [], moves = [];
  b.start();
  const ops = b.allyUnits.filter((u) => u.kind === 'op');
  assert.equal(ops.length, 3);
  for (const u of ops) b.addBuff(u, { key: 'test:tough', duration: Infinity, flags: { invulnerable: true } });
  const step = () => {
    b.step();
    const ev = b.drainEvents();
    for (const x of ev) {
      if (x[0] === 'fx' && x[1] === 'enemySkill' && x[4]?.ability === 'Mark') casts.push(b.time);
      if (x[0] === 'fx' && x[1] === 'enemySkillHit') hits.push({ t: b.time, sub: x[4].sub, tgt: x[4].tgt });
      if (x[0] === 'status' && x[2] === 'ab:mousekMark[a]' && x[3] === 1) moves.push(x[1]);
    }
    a.handleBattleEvents(ev);
  };
  while (b.time < 20 && !casts.length) step();
  assert.equal(casts.length, 1, 'the mark is cast');
  while (b.time < casts[0] + 3) step();
  // (the marks' selectors: the lowest / highest max HP among the units its skill selector can take)
  const low = ops.find((u) => u.findBuff('ab:mousekMark[a]')), high = ops.find((u) => u.findBuff('ab:mousekMark[b]'));
  assert.ok(low && high && low !== high, 'two units marked');
  assert.equal(low, [...ops].sort((p, q) => p.s.maxHp - q.s.maxHp)[0], '[a] on the lowest max HP');
  assert.deepEqual(hits.map((h) => [h.sub, h.tgt]), [[1, low.id], [2, high.id]], 'each child\'s HIT on its cast target');
  assert.deepEqual(moves, [low.id], 'mousek_mark[a] on the lowest max HP');
  // the mark moves to the next lowest once its unit leaves (GloballUniqueBuffAbility._DoUpdateTarget): no HIT, no sound
  b.removeBuff(low, 'test:tough');
  b.kill(low, null);
  const t1 = b.time;
  while (b.time < t1 + 3) step();
  assert.equal(moves.length, 2, 'the mark moved');
  const snd = played.filter((p) => p.f === 'e_skill_mousekmarkhigh.mp3');
  assert.deepEqual(snd.map((p) => p.t), [hits[0].t], 'once, at the first child\'s spell');
  assert.equal(hits.length, 2);
  assert.deepEqual(b.errors.map((x) => x.error?.message), []);
  m.dispose?.();
});
