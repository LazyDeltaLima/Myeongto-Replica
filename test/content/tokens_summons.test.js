// Summon regressions from user playtest #2 (docs/DESIGN.md §14/§15; content/tokens.js, kits tier3 琳琅诗怀雅 / tier6
// 缪尔赛思, public/js/audio.js):
//   #4 琳琅诗怀雅's 香槟炸弹 is a summon, not an operator: using it up is no knock-out (no operator-knocked-down sound,
//      no death count, no "干员被击倒" effect); clients hear its explosion.
//   #5 缪尔赛思's 流形: never attacks before it copied an operator (the client's automatic operations choose it by board
//      priority — a knocked-out one or 缪尔赛思 herself too), one respawn 25 s after being killed — never a quick second
//      one (stale timers, her redeploy).
//   audit: official per-class death/deploy sounds for every summon kind (operator / summon / map character / device).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { makeBattle, chessRec, enemyRec, checkInvariants } from '../helpers/battleHarness.js';
import { hasGeneratedData, getDefaultSource } from '../../server/sim/simdata.js';
import { TOKEN_IDS, manifoldCopyTarget } from '../../server/sim/content/tokens.js';
import { AudioManager, deathSfxUrl, deploySfxUrl, unitSoundClass } from '../../public/js/audio.js';
import { onBattleClock } from '../helpers/audio-sweep.js';
import { showsDeathFx } from '../../public/js/render/app.js';

const REAL = { skip: !hasGeneratedData() };
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const manifest = JSON.parse(readFileSync(path.join(ROOT, 'data', 'assets.json'), 'utf8'));
const SFX = manifest.audio.sfx;
const TOKEN_DEAD = SFX.battle.charDie.replace(/b_char_dead\.mp3$/, 'b_char_tokendead.mp3');
const ds = getDefaultSource();
const dummy = (o = {}) => enemyRec({ key: o.key ?? 'enemy_dummy', hp: 1e7, speed: 0, def: 0, res: 0, ...o });
const walker = (o = {}) => enemyRec({ key: o.key ?? 'enemy_walker', hp: 1e6, speed: 1, def: 0, atk: 0, ...o });
const guard = (o = {}) => chessRec({ id: 'test_guard', profession: 'WARRIOR', skill: null, stats: { atk: 600, def: 300, maxHp: 5000, blockCnt: 2, bat: 1 }, rangeGrid: [[0, 0], [0, 1]], ...o });
const MF = TOKEN_IDS.manifold;
const manifolds = (h) => h.b.allyUnits.filter((u) => u.defId === MF && !u.mem.mlyssClone && !u.mem.isClone);
const standing = (h) => manifolds(h).filter((u) => u.alive && u.deployed);
const noErrors = (h) => { assert.deepEqual(h.b.errors.map((e) => `${e.label} ${e.message}`), []); checkInvariants(h.b); };

/** Records every attack (and damage) by a 流形 made while it has no copy (tier6 `mem.mlyss` / tokens.js `mem.copy`). */
function watchUncopied(b, out) {
  const bare = (u) => u && u.defId === MF && !u.mem.mlyss && !u.mem.copy;
  b.on('attack', (c) => { if (bare(c.attacker)) out.push({ t: b.time, id: c.attacker.id, what: 'attack' }); }, { priority: 1000 });
  b.on('damaged', (c) => { if (bare(c.source)) out.push({ t: b.time, id: c.source.id, what: 'damage' }); }, { priority: 1000 });
}
const attacksBy = (b, list) => { b.on('attack', (c) => { if (c.attacker.defId === MF) list.push({ t: b.time, u: c.attacker }); }); };

/** An AudioManager whose sounds are recorded instead of played. */
function recordingAudio() {
  const a = new AudioManager({ win: null, getManifest: () => manifest });
  a.ctx = {}; // "unlocked"
  const played = [];
  a._play = (url) => { played.push(url); };
  return { a, played };
}

// =================================================================================================================
// #4 香槟炸弹

test('#4 香槟炸弹 (琳琅诗怀雅): used up by its blast = no knock-out — no death count, no operator-knocked-down sound, its explosion is heard', REAL, async () => {
  const id = 'chess_char_3_04_a';
  const knocked = [];
  const h = makeBattle({
    defs: { enemies: { enemy_w: walker({ key: 'enemy_w' }) } }, timeLimit: 60, hooks: ['death', 'deploy'],
    units: [{ chessId: id, row: 9, col: 5 }], enemies: [{ key: 'enemy_w', route: 0 }],
    setup: (b) => b.on('death', (c) => { if (c.reason === 'killed' && c.unit.side === 'ally') knocked.push(c.unit.defId); }),
  });
  assert.ok(h.runUntil(() => h.hooksOf('death').some((c) => c.unit.defId === TOKEN_IDS.champagne), 30), 'a bomb went off');
  h.run(0.1);
  const bombDeaths = h.hooksOf('death').filter((c) => c.unit.defId === TOKEN_IDS.champagne);
  for (const c of bombDeaths) {
    assert.equal(c.unit.kind, 'token');
    assert.notEqual(c.reason, 'killed', 'a used-up bomb is not knocked out');
  }
  assert.deepEqual(knocked, [], 'no ally knocked out');
  assert.equal(h.result().perPlayer.p1.deaths, 0, 'result: no operator deaths');
  // the client stream: the blast fx names the bomb as used up right before its `die` event
  const ev = h.events;
  const bombIds = new Set(bombDeaths.map((c) => c.unit.id));
  for (const bid of bombIds) {
    const iDie = ev.findIndex((e) => e[0] === 'die' && e[1] === bid);
    const iBoom = ev.findIndex((e) => e[0] === 'fx' && e[4] && e[4].id === bid && e[4].consumed === true);
    assert.ok(iBoom >= 0 && iBoom < iDie, 'consumed blast fx before the die event');
  }
  // …and the audio manager fed with it plays the bomb's impact sound, never the operator knock-down sound
  const { a, played } = recordingAudio();
  a.setFieldUnits([]);
  a.handleBattleEvents(ev);
  assert.ok(!played.includes(SFX.battle.charDie), 'no 干员被击倒 sound');
  assert.ok(!played.includes(TOKEN_DEAD), 'no token death sound either (it exploded)');
  assert.ok(played.includes(SFX.units[TOKEN_IDS.champagne].hit), 'its explosion (official ON_ABILITY_HIT) is heard');
  // placed in the opening deployment, its sound comes with its own 'deploy' (the sim deploys one by one)
  await new Promise((r) => setTimeout(r, 1500));
  assert.ok(played.includes(SFX.units[TOKEN_IDS.champagne].born), 'placed with its own sound');
  // …and the renderer shows no knock-down particles for it (its blast is its end — integration)
  for (const bid of bombIds) {
    const info = ev.find((e) => e[0] === 'spawn' && e[1]?.id === bid)?.[1] || { kind: 'token' };
    assert.equal(showsDeathFx(info, true), false, 'used-up bomb: no death particles');
    assert.equal(showsDeathFx(info, false), true, 'a summon destroyed otherwise still gets them');
  }
  assert.equal(showsDeathFx({ kind: 'device' }), false, 'stage devices: none');
  noErrors(h);
});

test('#4 audio classes (official ON_UNIT_DEAD/BORN defaults): only operators play the knock-down / operator deploy sounds', () => {
  const op = { side: 'ally', kind: 'op', defId: 'chess_char_1_01_a', def: 'char_x' };
  const tok = { side: 'ally', kind: 'token', defId: TOKEN_IDS.wolfPack, def: TOKEN_IDS.wolfPack };
  const own = { side: 'ally', kind: 'token', defId: MF, def: MF };
  const bomb = { side: 'ally', kind: 'token', defId: TOKEN_IDS.champagne, def: TOKEN_IDS.champagne };
  const mapChar = { side: 'ally', kind: 'token', defId: 'char_605_cmedic', def: 'char_605_cmedic' };
  const crate = { side: 'ally', kind: 'device', defId: 'trap_1105_accrate', def: 'trap_1105_accrate' };
  const enemy = { side: 'enemy', kind: 'enemy', defId: 'enemy_x', def: 'enemy_x' };
  const boss = { ...enemy, boss: true };
  assert.deepEqual([op, tok, bomb, mapChar, crate, enemy].map(unitSoundClass), ['char', 'token', 'token', 'char', 'device', 'enemy']);
  // deaths
  assert.equal(deathSfxUrl(manifest, op), SFX.battle.charDie);
  assert.equal(deathSfxUrl(manifest, tok), TOKEN_DEAD, 'summon ⇒ b_char_tokendead');
  assert.equal(deathSfxUrl(manifest, own), SFX.units[MF].die, 'own ON_UNIT_DEAD first (流形)');
  // its prefab keys ON_UNIT_DEAD by its own id and the table has no such bank (docs/rules/audio.md 「소환물·장치의 죽음 소리」)
  assert.equal(deathSfxUrl(manifest, bomb), null, 'own-id death signal without a bank ⇒ silent (dieOff)');
  assert.equal(deathSfxUrl(manifest, bomb, { consumed: true }), null, 'used up ⇒ silent');
  assert.equal(deathSfxUrl(manifest, mapChar), SFX.battle.charDie, 'band map characters are operators');
  assert.equal(deathSfxUrl(manifest, crate), TOKEN_DEAD, 'act crate trap_1105 ⇒ b_char_tokendead');
  assert.equal(deathSfxUrl(manifest, enemy), SFX.battle.enemyDie);
  assert.equal(deathSfxUrl(manifest, boss), SFX.battle.enemyDieHeavy);
  assert.equal(deathSfxUrl(manifest, op, { dead: false }), null, 'a silent retreat is no death');
  assert.equal(deathSfxUrl(manifest, op, { dead: true }), SFX.battle.charDie);
  assert.equal(deathSfxUrl(null, op), null);
  // deployments
  assert.equal(deploySfxUrl(manifest, op), SFX.battle.deploy);
  assert.equal(deploySfxUrl(manifest, tok), SFX.units[TOKEN_IDS.wolfPack].born);
  assert.equal(deploySfxUrl(manifest, { ...tok, def: 'token_nope', defId: 'token_nope' }), SFX.battle.tokenDeploy, 'summon ⇒ b_char_tokenset');
  assert.equal(deploySfxUrl(manifest, crate), null, 'stage devices are placed silently');
  assert.equal(deploySfxUrl(manifest, enemy), null);
  // through the event handler
  const { a, played } = recordingAudio();
  a.setFieldUnits([{ id: 1, ...op, spine: 'char_x' }, { id: 2, side: 'ally', kind: 'token', defId: 'token_nope', spine: 'token_nope' }, { id: 3, ...crate, spine: crate.def }]);
  a.handleBattleEvents([['die', 2, 'killed'], ['die', 3, 'expired', 1], ['deploy', 3]]);
  assert.deepEqual(played, [TOKEN_DEAD, TOKEN_DEAD], 'summon + crate: token death sound, no operator one');
  a.handleBattleEvents([['die', 1, 'killed']]);
  assert.deepEqual(played.slice(2), [SFX.battle.charDie]);
});

// docs/rules/audio.md 「소환물·장치의 죽음 소리」: the deploy signal follows bit 1 of the prefab's _useIdForAudioSignalMask
// (Character.PlayAudioSignal: ON_UNIT_BORN.<own id> with the bit, else .char / .token; tools/assets/plan.mjs ownIdSignals)
test('deploy sound follows _useIdForAudioSignalMask bit 1: an own-id signal without its bank is silent (안젤리나 더 멜로우 위시, 사막의 오벨리스크)', () => {
  const ca = JSON.parse(readFileSync(path.join(ROOT, 'tools', 'assets', 'local-char-audio.json'), 'utf8'));
  let own = 0, off = 0;
  for (const [id, e] of Object.entries(ca)) {
    const u = SFX.units[id];
    if (!u || typeof e?.idSig !== 'number') continue;
    if (e.idSig & 1) {
      if (u.born) own++;
      else { assert.equal(u.bornOff, 1, `${id}: ON_UNIT_BORN.${id} has no bank → bornOff`); off++; }
    } else {
      assert.ok(!u.born && !u.bornOff, `${id}: keyed by its class (bit 1 unset) → no own deploy sound`);
      for (const d of Object.values(u.dub || {})) assert.ok(!d.born, `${id}: no dub of an own deploy bank it never plays`);
    }
  }
  assert.ok(own >= 40 && off >= 4, `the sweep ran (${own} own deploy banks, ${off} silent)`);
  const AG = 'char_1015_aglna2', OB = 'token_10011_beewax_oblisk';
  const ag = { side: 'ally', kind: 'op', def: AG, defId: AG }, ob = { side: 'ally', kind: 'token', def: OB, defId: OB };
  assert.equal(deploySfxUrl(manifest, ag), null, '안젤리나 더 멜로우 위시: no b_char_set');
  assert.equal(deploySfxUrl(manifest, ob), null, '사막의 오벨리스크: no b_char_tokenset');
  // through the battle event and the prep drop-in
  const { a, played } = recordingAudio();
  a.setFieldUnits([{ id: 1, ...ag, spine: AG }, { id: 2, ...ob, spine: OB }]);
  a.handleBattleEvents([['deploy', 1], ['deploy', 2]]);
  assert.deepEqual(played, [SFX.kit['aglna2:born']], 'her Born clip sound only (AudioWhenPlayAnimation), the obelisk silent');
  a.prepDeploy({ kind: 'op', defId: AG, spine: AG }, 7);
  a.prepDeploy({ kind: 'token', defId: OB, spine: OB }, 8);
  assert.deepEqual(played, [SFX.kit['aglna2:born'], SFX.kit['aglna2:born']], 'the prep piece plays the Born clip too, once; the obelisk silent');
  a.prepDeploy({ kind: 'op', defId: AG, spine: AG }, 9, true);
  assert.equal(played.length, 3, 'a later piece of the same state skips ON_UNIT_BORN, not the clip');
});

test('no operator is dropped in the prep without a sound (docs/rules/audio.md 「소환물·장치의 죽음 소리」: bornOff needs a bornK)', () => {
  let checked = 0;
  const silent = [];
  for (const id of Object.keys(SFX.units)) {
    if (!id.startsWith('char_')) continue;
    const { a, played } = recordingAudio();
    a.prepDeploy({ kind: 'op', defId: id, spine: id }, 1);
    checked++;
    if (!played.length) silent.push(id);
  }
  assert.ok(checked >= 150, `the sweep ran (${checked})`);
  assert.deepEqual(silent, []);
});

test('#4 die events carry their reason: a retreat plays no knock-down sound, a knock-out does (integration)', REAL, () => {
  const h = makeBattle({
    defs: { chess: { test_guard: guard() }, enemies: { enemy_dummy: dummy() } }, timeLimit: 60, autoFinish: false,
    units: [{ chessId: 'test_guard', row: 10, col: 5, uid: 1 }, { chessId: 'test_guard', row: 11, col: 5, uid: 2 }],
    enemies: [{ key: 'enemy_dummy', pos: [9, 8] }],
  });
  h.step();
  const [g1, g2] = h.b.allyUnits.filter((u) => u.defId === 'test_guard');
  h.b.retreat(g1);
  h.b.kill(g2);
  h.step();
  const dies = h.eventsOf('die');
  assert.deepEqual(dies.find((e) => e[1] === g1.id), ['die', g1.id, 'retreat']);
  assert.deepEqual(dies.find((e) => e[1] === g2.id), ['die', g2.id, 'killed']);
  const { a, played } = recordingAudio();
  const op = { side: 'ally', kind: 'op', defId: 'test_guard', def: 'test_guard' };
  a.setFieldUnits([{ id: g1.id, ...op, spine: 'char_x' }, { id: g2.id, ...op, spine: 'char_y' }]);
  a.handleBattleEvents(dies.filter((e) => e[1] === g1.id));
  assert.deepEqual(played, [], 'a retreat is no knock-down');
  a.handleBattleEvents(dies.filter((e) => e[1] === g2.id));
  assert.deepEqual(played, [SFX.battle.charDie], 'a knock-out plays b_char_dead');
  noErrors(h);
});

// =================================================================================================================
// #5 流形

test('#5 流形: never attacks before copying; the automatic operations copy the board operator of the lowest priority (client _GetMlyssCopiedTargetInstId) — knocked out too — and keep it for the tile', REAL, () => {
  const bad = [], atk = [];
  const h = makeBattle({
    defs: { chess: { test_guard: guard() }, enemies: { enemy_dummy: dummy() } }, timeLimit: 120, autoFinish: false,
    units: [{ chessId: 'chess_char_6_11_a', row: 12, col: 2, uid: 1 }, { chessId: 'test_guard', row: 12, col: 9, uid: 2 }, { kind: 'token', tokenId: MF, row: 9, col: 6, uid: 3, ownerUid: 1 }],
    enemies: [{ key: 'enemy_dummy', pos: [9, 6] }], // standing on the 流形's own tile (its uncopied range)
    setup: (b) => { watchUncopied(b, bad); attacksBy(b, atk); },
  });
  h.step();
  const m = standing(h)[0], g = h.unit('test_guard');
  assert.ok(m);
  assert.equal(m.profile.noAttack, true, 'uncopied: no attack');
  // the guard (down-right: 3 rows + 3 columns × 19 rows) comes before 缪尔赛思 (left of it: counted from the edge)
  assert.equal(manifoldCopyTarget(h.b, m), g);
  h.b.dealDamage(null, g, { amount: 1e9, type: 'true' }); // knocked out: its card is still the one copied
  assert.equal(g.alive, false);
  assert.ok(h.runUntil(() => m.mem.mlyss, 10), 'copied');
  assert.equal(m.mem.mlyss.from, g.id, 'the knocked-out guard');
  assert.equal(m.profile.noAttack, false);
  assert.ok(h.runUntil(() => atk.length > 0, 5), 'attacks once copied');
  assert.deepEqual(bad, [], 'no attack / damage without a copy');
  assert.equal(manifoldCopyTarget(h.b, m), g, 'kept for its tile');
  noErrors(h);
});

test('#5 流形: on a tie the client\'s battleChessInsts order decides (lower column, then higher row), not the list order', REAL, () => {
  // (17,7): 8 + 1 column × 19 = 27; (8,6): row 8 below the 流形's 9 counts from the edge, 8 + 19 = 27
  const h = makeBattle({
    defs: { chess: { test_guard: guard(), test_guard2: guard({ id: 'test_guard2' }) }, enemies: { enemy_dummy: dummy() } }, timeLimit: 30, autoFinish: false,
    units: [{ chessId: 'chess_char_6_11_a', row: 12, col: 2, uid: 1 }, { chessId: 'test_guard', row: 17, col: 7, uid: 2 }, { chessId: 'test_guard2', row: 8, col: 6, uid: 4 },
      { kind: 'token', tokenId: MF, row: 9, col: 6, uid: 3, ownerUid: 1 }],
  });
  h.step();
  const m = standing(h)[0];
  assert.ok(m);
  assert.equal(manifoldCopyTarget(h.b, m), h.unit('test_guard2'), 'column 6 before column 7');
  noErrors(h);
});

test('#5 流形: on a shared field it copies another player\'s operator too (the client filters no player)', REAL, () => {
  const h = makeBattle({
    kind: 'unite', defs: { chess: { test_guard: guard() }, enemies: { enemy_dummy: dummy() } }, timeLimit: 30, autoFinish: false,
    players: [
      { playerId: 'p1', seat: 0, side: 'L', colOffset: 0, units: [{ chessId: 'chess_char_6_11_a', row: 12, col: 2, uid: 1 }, { kind: 'token', tokenId: MF, row: 9, col: 6, uid: 3, ownerUid: 1 }] },
      { playerId: 'p2', seat: 1, side: 'R', colOffset: 8, units: [{ chessId: 'test_guard', row: 9, col: 0, uid: 11 }] },
    ],
  });
  h.step();
  const m = standing(h)[0], g = h.unit('test_guard');
  assert.ok(m && g);
  assert.notEqual(g.ownerId, m.ownerId);
  assert.equal(manifoldCopyTarget(h.b, m), g, 'the nearer piece, whoever owns it');
  noErrors(h);
});

test('#5 流形: on a wide 联防 field the priority counts the widened columns (an operator left of it is still a candidate)', REAL, () => {
  const h = makeBattle({
    kind: 'unite', defs: { enemies: { enemy_dummy: dummy() } }, timeLimit: 30, autoFinish: false,
    units: [{ chessId: 'chess_char_6_11_a', row: 12, col: 2, uid: 1 }, { kind: 'token', tokenId: MF, row: 9, col: 6, uid: 3, ownerUid: 1 }],
    setup: (b) => { b.wide = 3; },   // manifoldCopyTarget reads only the halves
  });
  h.step();
  const m = standing(h)[0];
  assert.ok(m);
  assert.equal(manifoldCopyTarget(h.b, m), h.unit('chess_char_6_11_a'));
  noErrors(h);
});

test('#5 流形: with no other operator on the board it copies 缪尔赛思 herself (the client trigger leaves nobody out)', REAL, () => {
  const h = makeBattle({
    defs: { enemies: { enemy_dummy: dummy() } }, timeLimit: 60, autoFinish: false,
    units: [{ chessId: 'chess_char_6_11_a', row: 12, col: 2, uid: 1 }, { kind: 'token', tokenId: MF, row: 9, col: 6, uid: 3, ownerUid: 1 }],
  });
  h.step();
  const m = standing(h)[0], u = h.unit('chess_char_6_11_a');
  assert.ok(h.runUntil(() => m.mem.mlyss, 10));
  assert.equal(m.mem.mlyss.from, u.id);
  noErrors(h);
});

test('#5 流形: a fallen 流形 waits on its tile and stands again after 25 + 1 s with its copy (its Recharge mode, official client)', REAL, () => {
  const h = makeBattle({
    defs: { chess: { test_guard: guard() }, enemies: { enemy_dummy: dummy() } }, timeLimit: 120, autoFinish: false,
    units: [{ chessId: 'chess_char_6_11_a', row: 12, col: 2, uid: 1 }, { chessId: 'test_guard', row: 12, col: 6, uid: 2 }, { kind: 'token', tokenId: MF, row: 9, col: 6, uid: 3, ownerUid: 1 }],
    enemies: [{ key: 'enemy_dummy', pos: [9, 6] }],
  });
  h.step();
  const first = standing(h)[0];
  assert.ok(h.runUntil(() => first.mem.mlyss, 9), 'first copy a block after 95 → 100 SP');
  const copy = first.mem.mlyss, atk = first.base.atk;
  h.b.dealDamage(null, first, { amount: 1e9, type: 'true' });
  const respawn = ds.getToken(MF, 'chess_char_6_11_a').talents.find((t) => t.bb.scale != null).bb.interval;
  const tKill = h.b.time;
  assert.equal(first.alive, false);
  assert.equal(first.removed, false, 'kept on its tile (mlyss_wtrman_t_1[listener]: SwitchRallyPointCategory, mode Recharge)');
  assert.ok(h.runUntil(() => standing(h).length === 1, respawn + 3));
  const again = standing(h)[0];
  assert.ok(again === first, 'the same 流形');
  assert.ok(Math.abs(h.b.time - tKill - respawn - 1) < 0.1, `back after ${respawn} s + the switch's 1 s (${h.b.time - tKill})`);
  assert.deepEqual([again.tileR, again.tileC], [9, 6], 'on its tile');
  assert.ok(again.mem.mlyss === copy, 'still copied (its mark buffs are retained)');
  assert.equal(again.base.atk, atk);
  assert.equal(again.profile.noAttack, false, 'attacks again without copying');
  assert.ok(again.skill.sp < 1, `its SP cleared (ClearCharacterSp: ${again.skill.sp})`);
  // the render's moments (render/fx/kitofficial.js manifoldDown / manifoldUp): her id `by`, the mode it fell in
  const u = h.unit('chess_char_6_11_a');
  const fx = (k) => h.eventsOf('fx').filter((e) => e[1] === k && e[4]?.id === first.id).map((e) => e[4]);
  const mode = copy.ranged ? 'Range' : 'Melee';
  assert.deepEqual(fx('manifoldDown').map((o) => [o.by, o.mode, o.t, o.form]), [[u.id, mode, respawn + 1, 'Recharge']]);
  assert.deepEqual(fx('manifoldUp').map((o) => [o.by, o.mode, !!o.born]), [[u.id, 'Default', true], [u.id, mode, false]], 'born once, then back');
  // its model's forms (render/units.js FORMS token_10030_mlyss_wtrman): the puddle, then the switch cast of its copy
  assert.deepEqual(fx('manifoldUp').map((o) => o.form), [undefined, copy.ranged ? 'rise_Range' : 'rise_Melee']);
  assert.equal(again.form, null, 'standing: no form');
  noErrors(h);
});

test('#5 流形: another 流形 of hers standing ends a fallen one\'s wait for good — its puddle goes (fx manifoldGone, form null)', REAL, () => {
  const h = makeBattle({
    defs: { enemies: { enemy_dummy: dummy() } }, timeLimit: 60, autoFinish: false,
    units: [{ chessId: 'chess_char_6_11_a', row: 12, col: 2, uid: 1 }, { kind: 'token', tokenId: MF, row: 9, col: 6, uid: 3, ownerUid: 1 }],
  });
  h.step();
  const first = standing(h)[0], u = h.unit('chess_char_6_11_a');
  h.b.retreat(first, { reason: 'retreat' });
  assert.equal(first.form, 'Recharge', 'its puddle (render/units.js waitForms)');
  assert.ok(h.b.spawnToken(u, MF, 9, 4), 'another one');
  assert.equal(first.removed, true);
  assert.equal(first.form, null);
  const gone = h.eventsOf('fx').filter((e) => e[1] === 'manifoldGone').map((e) => e[4]);
  assert.deepEqual(gone.map((o) => [o.id, o.form]), [[first.id, null]]);
  noErrors(h);
});

test('#5 流形: each deployment starts off the fight for its switch cast (Recharge, 1 s), and a withdrawal sends it to Recharge as a knock-out does (docs/rules/diy.md 缪尔赛思)', REAL, () => {
  const h = makeBattle({
    defs: { chess: { test_guard: guard() }, enemies: { enemy_dummy: dummy() } }, timeLimit: 120, autoFinish: false,
    units: [{ chessId: 'chess_char_6_11_a', row: 12, col: 2, uid: 1 }, { chessId: 'test_guard', row: 12, col: 6, uid: 2 }, { kind: 'token', tokenId: MF, row: 9, col: 6, uid: 3, ownerUid: 1 }],
    enemies: [{ key: 'enemy_dummy', pos: [9, 6] }],
  });
  h.step();
  const t = standing(h)[0];
  // root RallyPoint `_category` 2, mode 0 Recharge: Passive mlyss_wtrman_state_1 casts BornTrigger → mlyss_wtrman_switch (`_preDelay` 1)
  assert.ok(t.findBuff('mlyss_wtrman_state_1'), 'in Recharge at its deployment');
  for (const f of ['noBlock', 'untargetable', 'invulnerable', 'disarm']) assert.ok(t.s.flags[f], `${f} while the switch is cast`);
  assert.ok(h.runUntil(() => !t.findBuff('mlyss_wtrman_state_1'), 1.5), 'out of Recharge after the switch');
  assert.ok(!t.s.flags.noBlock && !t.s.flags.untargetable && !t.s.flags.invulnerable && !t.s.flags.disarm, 'a plain 流形');
  // RallyPoint.Withdraw in its default category sets the HP to 0: mlyss_wtrman_t_1[listener], as a knock-out
  h.b.retreat(t, { reason: 'retreat' });
  assert.equal(t.alive, false);
  assert.equal(t.removed, false, 'kept on its tile in Recharge (not gone for good)');
  assert.ok(h.runUntil(() => t.alive, 30), 'back after its Recharge');
  noErrors(h);
});

test('#5 流形 sounds: its fall plays mlyss_wtrman_t_1[fakedeath] once and no death sound, its switch cast out of Recharge its T.1 START (born and back), its rise no deploy sound', REAL, () => {
  // docs/rules/audio.md 「재능·소환물 능력 소리」 뮤엘시스의 유동체: a RallyPoint that falls without dying and comes back by
  // RallyPoint.RecoverHpLikeReborn (no Unit.OnBorn) — the sim's 'die' and its redeploy 'deploy' stay silent for it
  const h = makeBattle({
    defs: { chess: { test_guard: guard() }, enemies: { enemy_dummy: dummy() } }, timeLimit: 120, autoFinish: false,
    units: [{ chessId: 'chess_char_6_11_a', row: 12, col: 2, uid: 1 }, { chessId: 'test_guard', row: 12, col: 6, uid: 2 }, { kind: 'token', tokenId: MF, row: 9, col: 6, uid: 3, ownerUid: 1 }],
    enemies: [{ key: 'enemy_dummy', pos: [9, 6] }],
  });
  const a = new AudioManager({ win: null, getManifest: () => manifest, random: () => 0 });
  a.ctx = { currentTime: 0 };
  a.voice = () => false;
  a.setFieldUnits([]);
  const played = [];
  const file = (u) => String(u).split('/').pop();
  a._play = (url) => { played.push({ f: file(url), t: h.b.time }); };
  const respawn = ds.getToken(MF, 'chess_char_6_11_a').talents.find((t) => t.bb.scale != null).bb.interval;
  let tKill = null;
  onBattleClock((tick) => {
    for (let i = 0, n = Math.round((respawn + 12) / h.b.dt); i < n; i++) {
      const m = standing(h)[0];
      if (tKill == null && m?.mem.mlyss) { h.b.dealDamage(null, m, { amount: 1e9, type: 'true' }); tKill = h.b.time; }
      h.step();
      tick(h.b.time);
      a.handleBattleEvents(h.events.splice(0));
    }
  });
  assert.ok(tKill != null && standing(h).length === 1, 'it fell and came back');
  const of = (k) => played.filter((p) => p.f === file(SFX.kit[k]));
  assert.equal(file(SFX.kit['mlyss:fakedeath']), file(SFX.units[MF].die), 'the same file as its ON_UNIT_DEAD — counted once');
  assert.deepEqual(of('mlyss:fakedeath').map((p) => Math.round(p.t - tKill)), [0], 'its fall, once (no ON_UNIT_DEAD beside it)');
  assert.deepEqual(of('mlyss:reborn').map((p) => Math.round(p.t - tKill)), [Math.round(-tKill), respawn], 'T.1 START as it is born and as its switch is cast, 1 s before it stands');
  assert.deepEqual(played.filter((p) => p.f === file(SFX.units[MF].born)).map((p) => Math.round(p.t)), [0], 'its ON_UNIT_BORN at its deployment only');
  noErrors(h);
});

test('#5 流形: a fallen 流形 ends with her (die_to_kill_token: KillTokens takes it in its Recharge mode), and her redeploy brings one fresh', REAL, () => {
  const deploys = [];
  const h = makeBattle({
    defs: { chess: { test_guard: guard() }, enemies: { enemy_dummy: dummy() } }, timeLimit: 200, autoFinish: false, hooks: ['death'],
    units: [{ chessId: 'chess_char_6_11_a', row: 12, col: 2, uid: 1 }, { chessId: 'test_guard', row: 12, col: 7, uid: 2 }, { kind: 'token', tokenId: MF, row: 11, col: 5, uid: 3, ownerUid: 1 }],
    setup: (b) => b.on('deploy', (c) => { if (c.unit.defId === MF && !c.unit.mem.mlyssClone) deploys.push({ t: b.time, id: c.unit.id, tile: [c.unit.tileR, c.unit.tileC] }); }),
  });
  h.step();
  const u = h.unit('chess_char_6_11_a');
  h.run(1);
  const m = standing(h)[0];
  h.b.dealDamage(null, m, { amount: 1e9, type: 'true' }); // 流形 knocked out: its Recharge mode (25 + 1 s)
  h.run(2);
  h.b.dealDamage(null, u, { amount: 1e9, type: 'true' });  // then she is knocked out
  assert.equal(u.alive, false);
  h.step();
  assert.ok(m.removed && !m.mem.mlyssDown, 'the fallen one is gone for good');
  h.run(30);
  assert.equal(standing(h).length, 0, 'nothing stands again while she is down');
  const n = deploys.length;
  if (!u.alive) assert.ok(h.b.redeploy(u, { free: true }));
  h.run(60);
  assert.ok(standing(h).length === 1 && standing(h)[0] !== m, 'one fresh 流形 with her');
  assert.equal(deploys.length, n + 1, 'exactly one');
  noErrors(h);
});

test('#5 流形 (unmanaged token kit): redeploys uncopied (data stats, own tile range), then copies again', REAL, () => {
  const genericNoSkill = () => ({ skill: null, talents: [], generic: true });
  const bad = [];
  const h = makeBattle({
    defs: { chess: { test_guard: guard() }, enemies: { enemy_dummy: dummy() } }, timeLimit: 120, autoFinish: false,
    kits: { chess_char_6_11_a: genericNoSkill },
    units: [{ chessId: 'chess_char_6_11_a', row: 12, col: 2, uid: 1 }, { chessId: 'test_guard', row: 12, col: 6, uid: 2 }, { kind: 'token', tokenId: MF, row: 9, col: 6, uid: 3, ownerUid: 1 }],
    enemies: [{ key: 'enemy_dummy', pos: [9, 6] }],
    setup: (b) => watchUncopied(b, bad),
  });
  h.step();
  const m = standing(h)[0];
  const tdef = ds.getToken(MF, 'chess_char_6_11_a');
  assert.ok(h.runUntil(() => m.mem.copy, 9));
  assert.notEqual(m.base.atk, tdef.stats.atk);
  h.b.dealDamage(null, m, { amount: 1e9, type: 'true' });
  const respawn = tdef.talents.find((t) => t.bb.scale != null).bb.interval;
  assert.ok(h.runUntil(() => m.alive, respawn + 2), 'same piece redeployed');
  assert.equal(m.mem.copy, null);
  assert.equal(m.base.atk, tdef.stats.atk, 'uncopied data ATK');
  assert.equal(m.base.blockCnt, tdef.stats.blockCnt);
  assert.deepEqual(m.rangeGrid, tdef.rangeGrid, 'own tile range again');
  assert.equal(m.profile.noAttack, true);
  assert.ok(h.runUntil(() => m.mem.copy, 8), 'copies again');
  assert.deepEqual(bad, [], 'no attack before either copy');
  noErrors(h);
});

// =================================================================================================================
// adversarial review (workstream "summons")

const fastSniper = (o = {}) => chessRec({
  id: 'test_sniper', profession: 'SNIPER', position: 'RANGED', skill: null, stats: { atk: 300, def: 50, maxHp: 3000, blockCnt: 1, bat: 0.3 },
  rangeGrid: [[0, 0], [0, 1], [0, 2], [0, 3], [1, 0], [1, 1], [1, 2], [-1, 0], [-1, 1], [-1, 2]], ...o,
});

test('#5 流形: her split clones and her fallen 流形 leave with 缪尔赛思, and her redeploy brings one 流形', REAL, () => {
  const h = makeBattle({
    defs: { chess: { test_sniper: fastSniper() }, enemies: { enemy_dummy: dummy({ atk: 0 }) } }, timeLimit: 300, autoFinish: false,
    units: [{ chessId: 'chess_char_6_11_a', row: 12, col: 2, uid: 1 }, { chessId: 'test_sniper', row: 12, col: 6, uid: 2 }, { kind: 'token', tokenId: MF, row: 11, col: 5, uid: 3, ownerUid: 1 }],
    enemies: [{ key: 'enemy_dummy', pos: [11, 8] }],
  });
  h.step();
  const clones = () => h.b.allyUnits.filter((u) => u.defId === MF && u.alive && u.deployed && (u.mem.mlyssClone || u.mem.isClone));
  assert.ok(h.runUntil(() => clones().length > 0, 60), 'the ranged copy split');
  const m = h.unit('chess_char_6_11_a');
  const mf = standing(h)[0];
  h.b.dealDamage(null, mf, { amount: 1e9, type: 'true' });
  h.b.dealDamage(null, m, { amount: 1e9, type: 'true' });
  h.step();
  assert.equal(standing(h).length, 0);
  h.step();
  assert.equal(clones().length, 0, 'the clone leaves with her');
  assert.ok(m.alive || h.b.redeploy(m, { free: true }));
  h.run(60);
  assert.equal(standing(h).length, 1, 'her 流形, once');
  assert.ok(m.trait.reinforcement === standing(h)[0] && standing(h)[0] !== mf, 'a fresh one is her 援军');
  noErrors(h);
});

test('#5 流形 (unmanaged token kit): no respawn while 缪尔赛思 is down, her redeploy brings exactly one back', REAL, () => {
  const genericNoSkill = () => ({ skill: null, talents: [], generic: true });
  const deploys = [];
  const h = makeBattle({
    defs: { chess: { test_guard: guard() } }, timeLimit: 200, autoFinish: false,
    kits: { chess_char_6_11_a: genericNoSkill },
    units: [{ chessId: 'chess_char_6_11_a', row: 12, col: 2, uid: 1 }, { chessId: 'test_guard', row: 12, col: 6, uid: 2 }, { kind: 'token', tokenId: MF, row: 11, col: 4, uid: 3, ownerUid: 1 }],
    setup: (b) => b.on('deploy', (c) => { if (c.unit.defId === MF && !c.unit.mem.isClone) deploys.push(b.time); }),
  });
  h.step();
  const u = h.unit('chess_char_6_11_a');
  const n0 = deploys.length;
  h.b.dealDamage(null, standing(h)[0], { amount: 1e9, type: 'true' });
  h.run(2);
  h.b.dealDamage(null, u, { amount: 1e9, type: 'true' });
  h.run(40); // past the 25 s respawn
  assert.equal(standing(h).length, 0, 'not back while she is down');
  assert.equal(deploys.length, n0);
  assert.ok(h.b.redeploy(u, { free: true }));
  h.step();
  assert.equal(standing(h).length, 1, 'back with her');
  h.run(60);
  assert.equal(deploys.length, n0 + 1, 'exactly once');
  noErrors(h);
});
