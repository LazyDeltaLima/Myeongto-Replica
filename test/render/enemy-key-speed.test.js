// test/render/enemy-key-speed.test.js — an enemy prefab's animator key table (`_animations`) gives each key a playback
// `speed`, and until 2026-11-27 nothing read it (docs/rules/render.md 「적 키 표의 재생 배율」): 大鲍勃 walked its Move_Loop at 1×
// for the key's 0.45, and 深池逐火战士 / 深池逐火护卫 / 锋盔骑士团学徒 (Attack 1.4) swung their 1.5 s / 2 s clip at its own length.
// The client plays a key's clip at the speed asked × the row's speed (`SpineAnimator.PlayAnimation`), takes the ability's
// clip length as the clip ÷ it (`GetAnimationTimeInternal`) and, for an attack ability, asks once more for it
// (`AbstractAnimatedAbility.UpdatePlaybackSpeed` → `m_spineAnimSpeed`): the swing lasts clip ÷ speed, the strike comes at the
// OnAttack frame ÷ speed². tools/local-extract/attack_timing.py anim_speeds reads the speeds, tools/build-data.mjs applies
// them (and stops on a key it does not apply), tools/fetch-assets.mjs puts the walk's on the model's move role.
// Run: node --test test/render/enemy-key-speed.test.js

import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { makeBattle, chessRec } from '../helpers/battleHarness.js';
import { TICK } from '../../server/sim/constants.js';
import { installFakePixi } from './fakepixi.js';

const read = (rel) => JSON.parse(fs.readFileSync(new URL(`../../${rel}`, import.meta.url), 'utf8'));
const TIMING = read('tools/assets/local-attack-timing.json').enemies;
const ASSETS = read('data/assets.json').enemies;
const SEASONS = fs.readdirSync(new URL('../../data/seasons/', import.meta.url)).sort()
  .filter((s) => fs.existsSync(new URL(`../../data/seasons/${s}/enemies.json`, import.meta.url)));
const DATA = [['data', read('data/enemies.json')], ...SEASONS.map((s) => [s, read(`data/seasons/${s}/enemies.json`)])];
const WHY = 'the key table\'s playback speed (local-attack-timing.json `animSpeed`) must reach the sim\'s swing (data/*/enemies.json '
  + 'attackAnim: clip ÷ speed, strike ÷ speed²; `node tools/build-data.mjs --offline`, also `--season <id>`) and the view\'s walk '
  + '(data/assets.json move role `speed`: `node tools/fetch-assets.mjs --offline`) — docs/rules/render.md 「적 키 표의 재생 배율」';
const near = (a, b, eps = 0.0015) => Math.abs(a - b) <= eps;

let fake, SpineActor;
before(async () => {
  fake = installFakePixi();
  ({ SpineActor } = await import('../../public/js/render/spine.js'));
});
after(() => fake.restore());

/** Every enemy record of both seasons whose prefab row lists key speeds: [season, id, record, speeds]. */
function* sped() {
  for (const [season, j] of DATA) {
    for (const [id, e] of Object.entries(j.enemies ?? j)) {
      const sp = (TIMING[e?.spine] ?? TIMING[id])?.animSpeed;
      if (sp) yield [season, id, e, sp];
    }
  }
}

test('every key-table speed reaches the sim\'s attack record and the view\'s walk — both seasons', () => {
  const bad = [], seen = new Map();
  for (const [season, id, e, sp] of sped()) {
    for (const [key, { clip, speed }] of Object.entries(sp)) {
      if (key === 'Move') {
        if (e.moveAnim?.clip !== clip || e.moveAnim?.speed !== speed) { bad.push(`${id} (${season}): moveAnim ${JSON.stringify(e.moveAnim)}`); continue; }
        const m = ASSETS[e.spine ?? id]?.spineLocal ?? ASSETS[e.spine ?? id]?.spine;
        if (m && Object.hasOwn(m.animations || {}, clip)) {
          if (m.anims?.move?.loop !== clip || m.anims.move.speed !== speed) bad.push(`${id}: model walk ${JSON.stringify(m.anims?.move)}`);
          else seen.set(`${id} Move`, speed);
        }
        continue;
      }
      const a = e.attackAnim;
      if (a?.clip !== clip) continue;   // not this enemy's attack key (the build stops on any other key: checkEnemyKeySpeeds)
      const m = ASSETS[e.spine ?? id]?.spineLocal ?? ASSETS[e.spine ?? id]?.spine;
      const len = m?.animations?.[clip], at = m?.hits?.[clip]?.[0];
      if (a.speed !== speed || !near(a.dur, len / speed) || !near(a.hit, at / (speed * speed))) {
        bad.push(`${id} (${season}): ${key} ${JSON.stringify(a)} — clip ${len} s, OnAttack ${at}, speed ${speed}`);
      } else seen.set(`${id} ${key}`, [a.dur, a.hit]);
    }
  }
  assert.deepEqual(bad, [], `${WHY}\n${bad.join('\n')}`);
  // the cases that ran at 1× until 2026-11-27 (the sweep really ran over them)
  assert.equal(seen.get('enemy_1001_bigbo Move'), 0.45, '大鲍勃 walk');
  assert.equal(seen.get('enemy_2001_duckmi Move'), 0.7, '鸭爵 walk');
  assert.deepEqual(seen.get('enemy_1288_duskls Attack'), [1.071429, 0.272109], '深池逐火战士: 1.5 s ÷ 1.4, OnAttack 0.533333 ÷ 1.96');
  assert.deepEqual(seen.get('enemy_1104_lfkght Attack'), [1.428571, 0.493197], '锋盔骑士团学徒: 2 s ÷ 1.4, OnAttack 0.966667 ÷ 1.96');
  assert.ok([...seen.keys()].filter((k) => k.endsWith(' Move')).length >= 30, `${seen.size} speeds checked`);
});

test('深池逐火战士 blocked: the swing lasts its clip ÷ 1.4 and strikes at the OnAttack frame ÷ 1.4² — the view swings its clip at 1.4²', () => {
  const rec = read('data/enemies.json').enemy_1288_duskls;
  const h = makeBattle({
    defs: { chess: { t_wall: chessRec({ id: 't_wall', stats: { maxHp: 1e9, atk: 0, def: 0 }, skill: null }) }, enemies: { enemy_1288_duskls: { ...rec, stats: { ...rec.stats, moveSpeed: 0 } } } },
    units: [{ chessId: 't_wall', row: 10, col: 6 }], enemies: [{ key: 'enemy_1288_duskls', pos: [10, 6] }],
    content: 'none', autoFinish: false, timeLimit: 30, hooks: ['attack'], captureNoisy: true,
  });
  h.step();
  const e = h.enemy('enemy_1288_duskls');
  const t0 = h.b.time;
  assert.ok(h.runUntil(() => h.hooksOf('attack').some((c) => c.attacker === e), 3), 'it strikes');
  const t = h.hooksOf('attack').find((c) => c.attacker === e).t;
  assert.ok(Math.abs(t - t0 - 0.272) <= 2 * TICK + 1e-9, `the first strike ${(t - t0).toFixed(3)} s after the block — 0.533 ÷ 1.96 (it was 0.533)`);
  // the view: the model's OnAttack frame meets that strike, so the clip plays at 1.96 (render/spine.js swing)
  const m = ASSETS.enemy_1288_duskls.spine;
  const a = new SpineActor({ animations: Object.keys(m.animations).map((name) => ({ name })) }, m);
  assert.ok(a.swing(0.272), 'swings');
  assert.ok(near(a.spine.state.tracks[0].timeScale, m.hits.Attack[0] / 0.272, 0.01) && near(a.spine.state.tracks[0].timeScale, 1.96, 0.02),
    `Attack at ${a.spine.state.tracks[0].timeScale}`);
});

test('大鲍勃 walks its Move_Loop at the key\'s 0.45 (render/spine.js _walkSpeed); its idle at 1', () => {
  const m = ASSETS.enemy_1001_bigbo.spine;
  const a = new SpineActor({ animations: Object.keys(m.animations).map((name) => ({ name })) }, m);
  a.setBase('move');
  assert.equal(a.current, 'Move_Loop');
  assert.equal(a.spine.state.tracks[0].timeScale, 0.45, WHY);
  a.setBase('idle');
  assert.equal(a.spine.state.tracks[0].timeScale, 1, 'the idle');
});

// The walk also follows the move speed: `Enemy.PlayMoveAnim` asks for the move speed attribute's value ÷ its raw value
// (`_scaleMoveBySpeed`: the move speed itself; `_keepMoveAnimScale`: 1; clamped into `_scaleMoveAnimationRange`) and the key
// table's speed is multiplied on top; `Enemy.OnAttributeDirty` plays it again as a slow comes and goes. Until 2026-12-07 the
// view walked every slowed or hastened enemy at its key-table speed alone. attack_timing.py move_scale reads the prefab
// fields (`moveScale`), build-data carries them to data/*/enemies.json, the sim's snapshot sends the speed asked (`walk`:
// snapshot.js walkScale) and render/spine.js setWalkScale plays the walk loop at it.
const WALK_WHY = 'the walk clip follows the move speed (the client\'s Enemy.PlayMoveAnim): the prefab\'s `moveScale` '
  + '(local-attack-timing.json, attack_timing.py move_scale) must reach data/*/enemies.json (`node tools/build-data.mjs --offline`, '
  + 'also `--season <id>`), the snapshot\'s `walk` (server/sim/snapshot.js walkScale) and render/spine.js setWalkScale — '
  + 'docs/rules/render.md 「적 키 표의 재생 배율」';

test('every prefab\'s walk scaling (`moveScale`) reaches the enemy records — both seasons', () => {
  const bad = [], seen = new Map();
  for (const [season, j] of DATA) {
    for (const [id, e] of Object.entries(j.enemies ?? j)) {
      const ms = (TIMING[e?.spine] ?? TIMING[id])?.moveScale;
      const want = ms ? { ...(ms.keep ? { keep: true } : {}), ...(ms.bySpeed ? { bySpeed: true } : {}), ...(ms.range ? { range: ms.range } : {}) } : undefined;
      if (JSON.stringify(e?.moveScale) !== JSON.stringify(want)) bad.push(`${id} (${season}): ${JSON.stringify(e?.moveScale)}, prefab ${JSON.stringify(ms)}`);
      else if (want) seen.set(id, want);
    }
  }
  assert.deepEqual(bad, [], `${WALK_WHY}\n${bad.join('\n')}`);
  assert.deepEqual(seen.get('enemy_2001_duckmi'), { keep: true }, '鸭爵 keeps its walk speed');
  assert.deepEqual(seen.get('enemy_1502_crowns'), { bySpeed: true }, '弑君者 walks by its move speed');
  assert.deepEqual(seen.get('enemy_1309_mhboar_2'), { bySpeed: true, range: [0, 4] }, '狂暴凶豕兽 clamps it into [0, 4]');
  assert.ok(seen.size >= 10, `${seen.size} enemies`);
});

test('a slowed enemy walks its clip slower: the snapshot\'s `walk` is its speed ratio, the view plays the walk loop at it × the key speed', async () => {
  const { normalizeSnapshot } = await import('../../public/js/render/interp.js');
  const enemies = read('data/enemies.json');
  const bigbo = enemies.enemy_1001_bigbo, crowns = enemies.enemy_1502_crowns, duck = enemies.enemy_2001_duckmi;
  const h = makeBattle({
    defs: { chess: {}, enemies: { enemy_1001_bigbo: bigbo, enemy_1502_crowns: crowns, enemy_2001_duckmi: duck } },
    units: [], enemies: [{ key: 'enemy_1001_bigbo' }, { key: 'enemy_1502_crowns' }, { key: 'enemy_2001_duckmi' }],
    content: 'none', autoFinish: false, timeLimit: 30,
  });
  h.step(); h.step();
  const [bob, crown, dk] = ['enemy_1001_bigbo', 'enemy_1502_crowns', 'enemy_2001_duckmi'].map((k) => h.enemy(k));
  for (const u of [bob, crown, dk]) assert.ok(u.moving && !u.blockedBy, `${u.defId} walks`);
  const walkOf = () => new Map((h.b.snapshot().walk || []).map(([id, k]) => [id, k]));
  let w = walkOf();
  assert.equal(w.has(bob.id), false, '大鲍勃 at its own speed: no entry (1)');
  assert.equal(w.get(crown.id), crowns.stats.moveSpeed, `弑君者 asks for its move speed ${crowns.stats.moveSpeed} — ${WALK_WHY}`);
  // the round's speed multiplier is a buff in the client, not a part of the raw value
  const fast = h.b.spawnEnemy('enemy_1001_bigbo', { routeIndex: 0, mods: { speedMul: 1.3 } });
  h.step();
  assert.ok(fast.moving);
  assert.equal(walkOf().get(fast.id), 1.3, `a round that speeds the enemies up by 30 % asks for 1.3 — ${WALK_WHY}`);
  for (const u of [bob, crown, dk]) h.b.addBuff(u, { key: 'test:slow', duration: Infinity, mods: { moveMul: 0.6 } });
  h.step();
  const snap = h.b.snapshot();
  w = new Map((snap.walk || []).map(([id, k]) => [id, k]));
  assert.equal(w.get(bob.id), 0.6, `大鲍勃 slowed to 60 % asks for 0.6 — ${WALK_WHY}`);
  assert.equal(w.get(crown.id), Math.round(crowns.stats.moveSpeed * 0.6 * 100) / 100, '弑君者: its slowed move speed');
  assert.equal(w.has(dk.id), false, '鸭爵 keeps 1 (_keepMoveAnimScale)');
  // the view: the sample carries it, the walk loop plays at 0.6 × the key's 0.45 and changes as the slow ends
  const s = normalizeSnapshot({ ...snap, gt: snap.t });
  assert.equal(s?.units.get(bob.id)?.walk, 0.6, 'normalizeSnapshot keeps `walk`');
  const m = ASSETS.enemy_1001_bigbo.spine;
  const a = new SpineActor({ animations: Object.keys(m.animations).map((name) => ({ name })) }, m);
  a.setWalkScale(0.6);
  a.setBase('move');
  assert.ok(near(a.spine.state.tracks[0].timeScale, 0.27), `Move_Loop at ${a.spine.state.tracks[0].timeScale} (0.6 × 0.45)`);
  a.setWalkScale(1);
  assert.ok(near(a.spine.state.tracks[0].timeScale, 0.45), 'back at the key speed as the slow ends, on the loop playing');
  a.setBase('idle');
  a.setWalkScale(0.5);
  assert.equal(a.spine.state.tracks[0].timeScale, 1, 'the idle is not the walk');
});
