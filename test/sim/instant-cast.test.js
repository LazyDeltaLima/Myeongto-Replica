// How an instant / charge skill with no attack of its own is cast (server/sim/skills.js _paceInstant / fireReplacement,
// ai.js startReplacement; docs/rules/sim.md 「즉발 스킬의 시전」, maintainer decision 2026-10-11): the client's skill class,
// data `cast` (tools/build-data.mjs skillCast ← tools/assets/local-skill-cast.json).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { makeBattle, chessRec, enemyRec, checkInvariants, castNow } from '../helpers/battleHarness.js';
import { TICK } from '../../server/sim/constants.js';

const close = (a, b, eps, msg) => assert.ok(Math.abs(a - b) <= eps, `${msg}: ${a} ≈ ${b}`);
const DUMMY = { e: enemyRec({ key: 'e', hp: 1e9, atk: 0, speed: 0, blockCnt: 0 }) };

/** One operator (interval 1 s, attack clip 1 s striking at 0.5) with an AUTO SP_FULL instant skill cast as `cast`. */
function field(cast, { enemy = true, kit = {} } = {}) {
  const rec = chessRec({
    id: 'c_op', profession: 'SNIPER', rangeGrid: [[0, 0], [0, 1], [0, 2], [0, 3]], stats: { bat: 1 },
    skill: { skillType: 'AUTO', durationType: 'NONE', duration: 0, spCost: 5, initSp: 0, trigger: { rule: 'SP_FULL' }, cast },
  });
  rec.attackAnim = { base: { clip: 'Attack', dur: 1, hit: 0.5, max: 1 }, skills: [] };
  const h = makeBattle({
    seed: 3, autoFinish: false, timeLimit: 60, hooks: ['attack', 'skillStart'], captureNoisy: true,
    defs: { chess: { c_op: rec }, enemies: DUMMY },
    kits: { c_op: () => ({ skill: { kind: 'instant', trigger: 'SP_FULL', onStart: ({ battle, unit }) => { (unit.mem.casts ??= []).push(battle.time); }, ...kit } }) },
    units: [{ chessId: 'c_op', row: 10, col: 4 }],
    enemies: enemy ? [{ key: 'e', route: { motion: 'WALK', start: [10, 6], end: [10, 6], checkpoints: [] } }] : [],
  });
  h.step();
  const u = h.unit('c_op');
  if (enemy) assert.ok(h.b.enemiesInKeys(u.rangeKeys, u, u.profile).length, 'an enemy in range');
  return { h, u };
}
const attacksOf = (h, u, from = -Infinity, to = Infinity) => h.hooksOf('attack').filter((c) => c.attacker === u && c.t >= from - 1e-9 && c.t <= to + 1e-9);

test("'state' (CastSkill _switchToState 1): the swing in progress is cut, no attack until the skill ability ends, the next cast after its action and cooldown", () => {
  // FROM_ANIMATION, a 2 s clip: the Skill state lasts 2 s, the ability's cooldown is that clip too
  const { h, u } = field({ mode: 'state', time: 1, clip: 'Skill', dur: 2, hit: 1, max: 1 });
  assert.equal(u.skill.cast.mode, 'state');
  assert.ok(h.runUntil(() => u.swing, 3), 'a swing starts');
  const cd = u.atkCd;
  u.skill.gainSp(5, 'test');
  h.step();
  const t0 = h.b.time;
  assert.equal(u.mem.casts?.length, 1, 'cast at once');
  assert.equal(u.swing, null, 'the swing in progress is cut');
  close(u.skillStateUntil, u.mem.casts[0] + 2, 1e-9, 'the Skill state ends with the skill ability (2 s)');
  assert.ok(u.atkCd < cd, 'the attack cooldown is kept and keeps running');
  const a0 = attacksOf(h, u).length;
  h.run(1.9);
  assert.equal(attacksOf(h, u).length, a0, 'no attack in the Skill state');
  assert.ok(h.runUntil(() => attacksOf(h, u).length > a0, 1.5), 'attacks again after it');
  close(u.skill.nextCastAt - u.mem.casts[0], 2, 1e-9, 'the next cast: the action end and the clip-long cooldown');
  // SP back at once: the second cast waits for the skill ability (2 s), not for her attacks
  const g = field({ mode: 'state', time: 1, clip: 'Skill', dur: 2, hit: 1, max: 1 });
  g.u.skill.gainSp(5, 'test');
  g.h.step();
  g.u.skill.gainSp(5, 'test', false, { ignoreLock: true });   // (inside the cast: only a forced gift lands)
  assert.ok(g.h.runUntil(() => g.u.mem.casts.length === 2, 3));
  close(g.u.mem.casts[1] - g.u.mem.casts[0], 2, 1 / 30 + 1e-9, 'the second cast when the ability is ready again');
  assert.ok(t0 > 0);
  checkInvariants(h.b);
});

test("'state': FROM_ATTACK_SPEED scales the clip to the attack interval; `resetCd` frees the next cast at the action's end", () => {
  // clip 0.5 s at most ×1 (interval 1 s): action 0.5 s, cooldown 1 s
  const a = field({ mode: 'state', time: 0, clip: 'Skill', dur: 0.5, max: 1 });
  a.u.skill.gainSp(5, 'test');
  a.h.step();
  const c0 = a.u.mem.casts[0];
  close(a.u.skillStateUntil - c0, 0.5, 1e-9, 'action = the unstretched clip');
  close(a.u.skill.nextCastAt - c0, 1, 1e-9, 'cooldown = the attack interval');
  const b = field({ mode: 'state', time: 0, clip: 'Skill', dur: 0.5, max: 1, resetCd: 1 });
  b.u.skill.gainSp(5, 'test');
  b.h.step();
  close(b.u.skill.nextCastAt - b.u.mem.casts[0], 0.5, 1e-9, '_resetAbilityCooldownWhenCastEnd: the action end only');
  // no clip known (an `_animKey` the skeleton lacks): the attack time itself
  const c = field({ mode: 'state', time: 0, max: -1 });
  c.u.skill.gainSp(5, 'test');
  c.h.step();
  close(c.u.skillStateUntil - c.u.mem.casts[0], c.u.s.interval, 1e-9, 'no clip: one attack interval');
});

test("'state': a stun ends the Skill state (SkillState.OnTick)", () => {
  const { h, u } = field({ mode: 'state', time: 1, clip: 'Skill', dur: 3, max: 1 });
  u.skill.gainSp(5, 'test');
  h.step();
  assert.ok(u.skillStateUntil > h.b.time + 2);
  h.b.applyStatus(u, 'stun', { duration: 0.3 });
  h.step();
  assert.equal(u.skillStateUntil, 0, 'ended');
  const a0 = attacksOf(h, u).length;
  assert.ok(h.runUntil(() => attacksOf(h, u).length > a0, 2), 'attacks once the stun is over');
});

test("'free' (CastSkill _switchToState 0): attacks go on; the next cast waits for the skill ability's cooldown only — none for a buff-only cast", () => {
  const { h, u } = field({ mode: 'free', time: 0, clip: 'Attack', dur: 1, hit: 0.5, max: 1 });
  const a0 = attacksOf(h, u).length;
  for (let i = 0; i < 90; i++) { u.skill.gainSp(5, 'test'); h.step(); }
  const n = u.mem.casts.length;
  assert.ok(n >= 3 && n <= 4, `one cast per attack interval (the ability's FROM_ATTACK_SPEED cooldown): ${n} in 3 s`);
  assert.ok(attacksOf(h, u).length - a0 >= 2, 'her attacks go on');
  assert.ok(!(u.skillStateUntil > 0), 'no Skill state');
  const b = field({ mode: 'free' });
  for (let i = 0; i < 30; i++) { b.u.skill.gainSp(5, 'test'); b.h.step(); }
  assert.ok(b.u.mem.casts.length >= 29, `a buff-only cast waits for SP only: ${b.u.mem.casts.length} in 30 ticks`);
});

test("'replace' (ReplacementSkill): the SP is spent at the cast, the skill goes out as the next attack — with no enemy too —, the attack after it one interval later", () => {
  for (const enemy of [true, false]) {
    const { h, u } = field({ mode: 'replace', time: 0, clip: 'Skill', dur: 1, hit: 0.4, max: 1, trig: { sel: 'self' } }, { enemy });
    h.run(0.6);
    const a0 = attacksOf(h, u).length;
    u.skill.gainSp(5, 'test');
    assert.ok(h.runUntil(() => u.skill.activations === 1 && !u.skill._spell, 0.1), 'cast by its trigger\'s next search');
    assert.equal(u.skill.sp, 0, 'SP spent');
    assert.ok(u.skill.replacing, 'waits for the next attack');
    assert.equal(u.mem.casts, undefined, 'no effect yet');
    assert.ok(h.runUntil(() => u.mem.casts?.length === 1, 2), `the skill goes out (enemy: ${enemy})`);
    const fired = h.b.time;
    assert.ok(!u.skill.replacing && !u.skill.active);
    const start = fired - 0.4;
    close(u.atkCd, 1 - 0.4, 1 / 30 + 1e-9, 'the attack cooldown restarted at the replaced swing\'s start');
    assert.equal(attacksOf(h, u, start - 0.01, fired).length, 0, 'no normal attack in that cycle');
    if (enemy) {
      assert.ok(h.runUntil(() => attacksOf(h, u).length > a0, 2), 'attacks again');
      const next = attacksOf(h, u).at(-1).t;
      close(next - start, 1 + 0.5, 2 / 30 + 1e-9, 'the next swing one interval after the replaced one (+ its strike)');
    }
    checkInvariants(h.b);
  }
});

test("'replace': a swing of the cast cut before its strike (stun) spends it — no effect, no SP back, nothing waits for the next attack", () => {
  const { h, u } = field({ mode: 'replace', time: 0, clip: 'Skill', dur: 1, hit: 0.4, max: 1 });
  h.run(0.6);
  u.skill.gainSp(5, 'test');
  assert.ok(h.runUntil(() => u.swing?.replace, 2), 'the cast went out as her swing');
  assert.ok(h.b.applyStatus(u, 'stun', { duration: 0.5 }), 'stunned in the wind-up');
  h.step();
  assert.ok(!u.skill.active && !u.skill.replacing, 'the cast is spent with the cut swing (the client\'s CancelAfterAttack)');
  assert.ok(u.skill.sp < 1, `no SP back (only its time SP since the cast): ${u.skill.sp}`);
  h.run(2);
  assert.equal(u.mem.casts, undefined, 'its effect never went out');
  checkInvariants(h.b);
});

test('the real match path: 引星棘刺 S2 (a Skill-state cast) holds her attacks while its skill ability plays', async () => {
  const { makeMatch } = await import('../match/harness.js');
  const { buildBattleSpec, createBattleFromSpec } = await import('../../server/sim/spec.js');
  const mh = makeMatch({ mode: 'solo', difficulty: 'NORMAL', seed: 5 }).start();
  mh.toPrep(3);
  const m = mh.m, ps = mh.ps('p_0');
  for (const p of [...ps.board.values(), ...ps.hand.filter(Boolean)]) if (p.kind === 'chess') ps.returnCopies(p);
  ps.board.clear(); ps.hand.fill(null); ps.recompute();
  const w = ps.acquireChess('chess_char_5_15_a', { source: 'buy' });
  assert.ok(w);
  let placed = false;
  for (const [r, c] of [[10, 7], [9, 7], [10, 6], [11, 7], [8, 7], [10, 8]]) {
    if (m.handle('p_0', { t: 'g.move', uid: w.uid, to: { area: 'board', row: r, col: c }, dir: 'RIGHT' }).ok) { placed = true; break; }
  }
  assert.ok(placed, 'on the board');
  const spec = buildBattleSpec({ ...m._normalOpts(ps), battleId: 'ic', fieldId: 'n:p_0', kind: 'normal', content: m.battleContent });
  const b = createBattleFromSpec(JSON.parse(JSON.stringify(spec)), m.ds);
  b.start();
  const u = b.allyUnits.find((x) => x.kind === 'op');
  assert.equal(u.skill.id, 'skchr_thorn2_2');
  assert.equal(u.skill.cast?.mode, 'state');
  const attacks = [];
  b.on('attack', (c) => { if (c.attacker === u) attacks.push(b.time); });
  let castAt = null, until = null;
  b.on('skillStart', (c) => { if (c.unit === u && castAt == null) castAt = b.time; });
  u.skill.gainSp(1000, 'test');
  while (!b.finished && b.time < 40 && castAt == null) b.step();
  assert.ok(castAt != null, 'cast in the round');
  until = u.skillStateUntil;
  // (whole frames; cast in the coroutine turn, behind her tick of that frame, it ends behind her tick of its last one: a tick more)
  close(until - castAt, (Math.round(u.skill.castTiming().action / TICK) + 1) * TICK, 1e-6, 'the Skill state = the skill ability\'s action');
  while (!b.finished && b.time < until + 0.1) b.step();
  assert.equal(attacks.filter((t) => t > castAt + 1e-9 && t < until - 1e-9).length, 0, 'no attack while it plays');
  assert.equal(b.errors.length, 0, b.errors[0]?.error?.message);
  m.dispose?.();
});

// docs/rules/render.md 「공격 방향」: a skill ability turns its unit by its own flags as it is cast (the client's
// `AbstractAnimatedAbility.OnCastStart` → `DealWithFaceDirection`; data `cast.face`, ai.js castFace) — a 'replace' cast as
// its attack starts, not at its strike; a CastSkill as it casts; a buff-only cast (no ability) not at all
test('a skill ability turns its unit as it is cast: [face, unit, turn] at a replace swing\'s start and at a CastSkill\'s cast', () => {
  const faces = (h, u) => h.eventsOf('face').filter((e) => e[1] === u.id && e.length > 2);
  const r = field({ mode: 'replace', time: 0, clip: 'Skill', dur: 1, hit: 0.5, max: 1 });
  const foe = r.h.b.units.find((e) => e.side === 'enemy');
  r.u.skill.gainSp(5, 'test');
  assert.ok(r.h.runUntil(() => r.u.swing?.replace, 3), 'the replaced attack starts');
  const t0 = r.h.b.time;
  assert.deepEqual(faces(r.h, r.u).map((e) => e[2]), [foe.id], 'turned to its target as the swing starts');
  assert.ok(!r.u.mem.casts?.length, 'before its strike');
  assert.ok(r.h.runUntil(() => r.u.mem.casts?.length, 2) && r.h.b.time > t0, 'the skill strikes later');
  for (const [face, want, aimSelf] of [[1, [foe.id]], [2, ['D']], [3, ['F']], [0, []], [1, [], 1], [2, ['D'], 1]]) {
    const s = field({ mode: 'state', time: 1, clip: 'Skill', dur: 1, max: 1, ...(face === 1 ? {} : { face }), ...(aimSelf ? { aimSelf } : {}) });
    s.u.skill.gainSp(5, 'test');
    s.h.step();
    assert.equal(s.u.mem.casts?.length, 1);
    // `aimSelf` (no `_trigger`: `CastSkill.DoCast` → `CastDirectly` at the unit's own place): `_faceToTarget` turns nothing
    assert.deepEqual(faces(s.h, s.u).map((e) => e[2]), want, `state cast, face ${face}${aimSelf ? ', cast at its own place' : ''}`);
  }
  const buff = field({ mode: 'free' });
  buff.u.skill.gainSp(5, 'test');
  buff.h.step();
  assert.equal(buff.u.mem.casts?.length, 1);
  assert.deepEqual(faces(buff.h, buff.u), [], 'a buff-only cast turns nowhere');
  checkInvariants(r.h.b);
});

// docs/rules/render.md 「공격 방향」: a CastSkill with a `_trigger` casts its skill ability at `_trigger.target` — the first
// of its selector's targets by its `_postFilter` (targeting.js trigFirst), the blocked enemy first for a
// BlockedOrAdvancedSelector; a self selector turns nothing; an AbilitySelectableGroup root (`cast.aimBy`) at the first config
// trigger that holds a target (skills.js aimTarget → ai.js castFace)
test('a CastSkill turns to its trigger\'s target as it casts: the selector\'s _postFilter order, a self selector not at all, a picked config\'s', () => {
  const near = enemyRec({ key: 'near', hp: 1e9, atk: 0, speed: 0, blockCnt: 0 });
  const far = enemyRec({ key: 'far', hp: 2e9, atk: 0, speed: 0, blockCnt: 0 });
  const box = { sel: 'range', side: 2, motion: 3, min: 1 };
  const turnOf = (cast) => {
    const rec = chessRec({
      id: 'c_op', profession: 'SNIPER', rangeGrid: [[0, 0], [0, 1], [0, 2], [0, 3]], stats: { bat: 1 },
      skill: { skillType: 'AUTO', durationType: 'NONE', duration: 0, spCost: 5, initSp: 0, trigger: { rule: 'SP_FULL' },
        cast: { mode: 'state', time: 1, clip: 'Skill', dur: 1, max: 1, ...cast } },
    });
    rec.attackAnim = { base: { clip: 'Attack', dur: 1, hit: 0.5, max: 1 }, skills: [] };
    const h = makeBattle({
      seed: 3, autoFinish: false, timeLimit: 60, captureNoisy: true,
      defs: { chess: { c_op: rec }, enemies: { near, far } },
      kits: { c_op: () => ({ skill: { kind: 'instant', trigger: 'SP_FULL', onStart: ({ unit }) => { unit.mem.cast = true; } } }) },
      units: [{ chessId: 'c_op', row: 10, col: 4 }],
      enemies: [{ key: 'near', route: { motion: 'WALK', start: [10, 5], end: [10, 5], checkpoints: [] } },
        { key: 'far', route: { motion: 'WALK', start: [10, 7], end: [10, 7], checkpoints: [] } }],
    });
    h.step();
    const u = h.unit('c_op');
    const ids = Object.fromEntries(h.b.units.filter((e) => e.side === 'enemy').map((e) => [e.defId.replace(/^enemy_/, ''), e.id]));
    u.skill.gainSp(5, 'test');
    h.step();
    assert.ok(u.mem.cast, 'cast');
    const f = h.eventsOf('face').filter((e) => e[1] === u.id && e.length > 2).map((e) => e[2]);
    checkInvariants(h.b);
    return { f, ids };
  };
  // no trigger read: the target its attack takes (the first spawned, the same route left)
  const base = turnOf({});
  assert.deepEqual(base.f, [base.ids.near], 'the attack target');
  for (const [post, want, why] of [[4, 'near', 'HATRED_DES: the same taunt and route → the first spawned'], [10, 'far', 'DIST_TO_SOURCE_DES'],
    [11, 'near', 'DIST_TO_SOURCE_ASC'], [15, 'far', 'HP_DES: the higher HP']]) {
    const r = turnOf({ trig: { ...box, post } });
    assert.deepEqual(r.f, [r.ids[want]], `_postFilter ${post} (${why})`);
  }
  assert.deepEqual(turnOf({ trig: { sel: 'self', min: 1 } }).f, [], 'a self selector: cast at the unit itself, no turn');
  // 홈바운드 S2 / 틴맨 S2 / 쏜즈 더 로드스타 S2: the skill trigger is a self selector, the AbilitySelectableGroup root picks
  // HitEnemy at its own trigger's enemy, else HitTile at the unit itself
  const picked = turnOf({ trig: { sel: 'self', min: 1 }, aimBy: [{ ...box, post: 10 }, { sel: 'self', min: 1 }] });
  assert.deepEqual(picked.f, [picked.ids.far], 'the first config that holds a target');
  assert.deepEqual(turnOf({ trig: { sel: 'self', min: 1 }, aimBy: [{ ...box, motion: 2, post: 4 }, { sel: 'self', min: 1 }] }).f, [],
    'no flyer for the first config: the second, at the unit itself');
});

// docs/rules/render.md 「공격 방향」: the data carries where a CastSkill casts its ability (tools/local-extract/skill_cast.py
// `aim`, tools/build-data.mjs skillCast `aimSelf`): no `_trigger` → its own place; a `_trigger` → that trigger's target
test('pool CastSkills say whether their skill ability is cast at the unit itself (data `cast.aimSelf`: no `_trigger`)', () => {
  const casts = new Map();
  const walk = (o) => {
    if (!o || typeof o !== 'object') return;
    if (typeof o.prefabId === 'string' && o.cast) casts.set(o.prefabId, o.cast);
    for (const v of Object.values(o)) walk(v);
  };
  for (const f of ['chess.json', 'backups.json']) walk(JSON.parse(readFileSync(new URL(`../../data/${f}`, import.meta.url), 'utf8')));
  // 블레이즈 디 이그나이팅 스파크 S1 / 토스카 S1 have a `SkillTrigger`; 벤델라 S2, 위셔델 S3 (an extra its start buff casts at
  // her) and 필라에 S1 none: their face-to-target flag turns nothing
  for (const id of ['skchr_blaze2_1', 'skchr_tocka_1']) assert.ok(casts.has(id) && !casts.get(id).aimSelf, `${id}: cast at its trigger's target`);
  for (const id of ['skchr_vendla_2', 'skchr_wisdel_3', 'skchr_philae_1']) assert.equal(casts.get(id)?.aimSelf, 1, `${id}: cast at its own place`);
  for (const [id, c] of casts) if (c.aimSelf) assert.equal(c.mode === 'replace', false, `${id}: only a CastSkill casts directly`);
  // an ability below the root by path: through the root's groups with no trigger (텍사스 디 오메르토사 S2 1Frame, 왕 S3
  // InstantSpawn), cast at her by the start buff (클로저 S1 ApplyShield) → its own place; an AbilitySelectableGroup root with a
  // trigger (틴맨 S2) → its configs' triggers
  for (const id of ['skchr_texas2_2', 'skchr_wang_3', 'skchr_closur_1']) assert.equal(casts.get(id)?.aimSelf, 1, `${id}: cast at its own place`);
  assert.deepEqual(casts.get('skchr_tinman_2')?.aimBy?.map((t) => t.sel), ['range', 'self'], 'skchr_tinman_2: HitEnemy, else HitTile');
  assert.equal(casts.get('skchr_chen3_2')?.trig?.post, 11, 'skchr_chen3_2: its trigger takes the nearest enemy');
});

// docs/rules/render.md 「공격 방향」: every pool CastSkill whose skill ability turns to its target (`face` 1) says where it is
// cast — at its own place (`aimSelf`), at a trigger's target (`trig`, `aimBy`). Its skill ability is only one the skill casts
// as it starts (tools/local-extract/skill_cast.py skill_entry): not an ability a behaviour casts later (안젤리나 더 멜로우 위시 S3
// RestoreAbility, her flight home) or that no node names (켈시 에스페란타 S2 S3_Spawn, a copy of 위셔델 S3's) — those two skills
// cast a clip-less root ability (no `time`: nothing turns); 실버애쉬 더 레인프로스트 S3 casts BirdAura_Self at himself (its start
// buff), not BirdAttack (`_faceToDefault`)
test('every pool CastSkill that turns to its target says where its skill ability is cast (data cast.aimSelf / trig / aimBy)', () => {
  const casts = new Map();
  const walk = (o) => {
    if (!o || typeof o !== 'object') return;
    if (typeof o.prefabId === 'string' && o.cast) casts.set(o.prefabId, o.cast);
    for (const v of Object.values(o)) walk(v);
  };
  for (const f of ['chess.json', 'backups.json', 'seasons/act3autochess/chess.json', 'seasons/act3autochess/backups.json']) {
    walk(JSON.parse(readFileSync(new URL(`../../data/${f}`, import.meta.url), 'utf8')));
  }
  let told = 0;
  for (const [id, c] of casts) {
    if (c.mode === 'replace' || c.time == null || (c.face ?? 1) !== 1) continue;
    assert.ok(c.aimSelf || c.trig || c.aimBy, `${id}: its skill ability turns to a target, but the data does not say where it is cast — read how the skill prefab's root reaches it (tools/local-extract/skill_cast.py path_route / skill_entry; docs/rules/render.md 「공격 방향」)`);
    told++;
  }
  assert.ok(told > 20, `the sweep saw ${told} CastSkills that turn to a target`);
  for (const id of ['skchr_aglna2_3', 'skchr_kalts2_2']) {
    assert.ok(casts.has(id) && casts.get(id).time == null, `${id}: its skill ability is the root's clip-less one, not an ability below it the skill does not cast (skill_cast.py skill_entry)`);
  }
  assert.equal(casts.get('skchr_svash2_3')?.aimSelf, 1, 'skchr_svash2_3: BirdAura_Self, cast at his own place by his start buff');
  assert.equal(casts.get('skchr_svash2_3')?.face, undefined, 'skchr_svash2_3: not BirdAttack (`_faceToDefault`), which the skill does not cast as it starts');
});

test("a timed skill's 'state' cast holds its unit's attacks as well, through the skill ability's action (森蚺 S3 on the real kit: first swing after Hensin, 1.5 s)", () => {
  const dummy = enemyRec({ key: 'e_d', hp: 1e9, atk: 0, speed: 0, mass: 0, def: 0, res: 0 });
  const h = makeBattle({ defs: { enemies: { e_d: dummy } }, timeLimit: 900, autoFinish: false, seed: 5, flags: { dpPerSec: 0, dpMax: 999 }, captureNoisy: true,
    units: [{ uid: 1, diy: { slot: 'chess_char_5_diy1_a', charId: 'char_416_zumama', skillIndex: 2, uniEquipId: null }, row: 9, col: 5 }] });
  h.step();
  const u = h.unit(1);
  h.spawn('e_d', { pos: [9, 6] });
  assert.ok(h.runUntil(() => u.swing, 8), 'she attacks before the skill');
  h.events.splice(0);
  assert.ok(castNow(u.skill, 'test', { free: true }));
  const t0 = h.b.time;
  assert.equal(u.swing, null, 'the swing in progress is cut');
  close(u.skillStateUntil, t0 + 1.5, 1e-9, 'the Skill state: Skill_2_Begin');
  const swings = [];
  let ended = null;
  for (let i = 0; i < Math.round(36 / h.b.dt); i++) {
    h.step();
    for (const e of h.events.splice(0)) if (e[0] === 'swing' && e[1] === u.id) swings.push(h.b.time - t0);
    if (ended == null && !u.skill.active) ended = h.b.time - t0;
  }
  assert.ok(swings[0] >= 1.5 - 1e-9, `first swing ${swings[0]}`);
  assert.ok(swings[0] < 1.5 + 0.1, `first swing ${swings[0]}: the cooldown ran on meanwhile`);
  close(ended, 32.5, 2 * h.b.dt, 'the 31 s run from the end of the cast');
  checkInvariants(h.b);
});

test('贝洛内 S3 and Mon3tr S3 hold their attacks through their skill clips too', () => {
  const dummy = enemyRec({ key: 'e_d', hp: 1e9, atk: 0, speed: 0, mass: 0, def: 0, res: 0 });
  const cases = [
    { charId: 'char_4037_demetr', hold: 0.2, gap: 0, extra: [] },
    { charId: 'char_4179_monstr', hold: 0.667, gap: TICK, extra: [{ uid: 2, kind: 'token', tokenId: 'token_10050_monstr_prosts', ownerUid: 1, row: 9, col: 6 }] },
  ];
  for (const { charId, hold, gap, extra } of cases) {
    const h = makeBattle({ defs: { enemies: { e_d: dummy } }, timeLimit: 900, autoFinish: false, seed: 5, flags: { dpPerSec: 0, dpMax: 999 }, captureNoisy: true,
      units: [{ uid: 1, diy: { slot: 'chess_char_5_diy1_a', charId, skillIndex: 2, uniEquipId: null }, row: 10, col: 5 }, ...extra] });
    h.step();
    const u = h.unit(1);
    h.spawn('e_d', { pos: [9, 7] });
    for (let i = 0; i < Math.round(3 / h.b.dt); i++) h.step();
    h.events.splice(0);
    u.skill.gainSp(999);
    assert.ok(castNow(u.skill, 'test'), charId);
    // its begin clip first (skills.js _beginCast): no swing meanwhile; the skill clip's hold counts from the start, as it ends
    const t0 = u.skill._begin?.until ?? h.b.time;
    const t1 = u.skill._begin ? t0 + TICK : t0;   // (the spell of its buff ability)
    while (u.skill._begin || u.skill._spell) {
      h.step();
      assert.ok(!h.events.splice(0).some((e) => e[0] === 'swing' && e[1] === u.id), `${charId}: no swing in the begin clip`);
    }
    while (u.skill._spell) h.step();   // (its buffs' spell, a frame later: her FlyToTarget is that buff's, Respawn the sequence's next ability)
    close(u.skillStateUntil, t1 + Math.round((hold + gap) / TICK) * TICK, 1e-9, `${charId}: the Skill state`);
    let first = null;
    for (let i = 0; i < Math.round(8 / h.b.dt) && first == null; i++) {
      h.step();
      for (const e of h.events.splice(0)) if (e[0] === 'swing' && e[1] === u.id && first == null) first = h.b.time - t0;
    }
    assert.ok(first != null, `${charId}: she attacks`);
    assert.ok(first >= hold - 1e-9, `${charId}: first swing ${first}`);
  }
});

// Every other timed skill whose CastSkill has `_switchToState` 1 and a skill clip (docs/rules/sim.md 「즉발 스킬의 시전」). `after`: the
// skill's time comes from a buff after the clip in its sequence group; without it the time runs from the cast.
const TIMED_HOLDS = [
  { name: '刺玫 S2', chessId: 'chess_char_1_06_a', skillIndex: 1, hold: 0.5, after: true },
  { name: '菲莱 S1', chessId: 'chess_char_3_06_a', skillIndex: 0, hold: 1.667, after: false, pos: [9, 5] },
  { name: '瑕光 S2', chessId: 'chess_char_3_12_a', skillIndex: 1, hold: 1, after: true },
  { name: '乌尔比安 S3', chessId: 'chess_char_5_05_a', skillIndex: 2, hold: 1, gap: TICK, after: false },
  { name: '归溟幽灵鲨 S1', chessId: 'chess_char_5_13_a', skillIndex: 0, hold: 1, after: false },
  { name: '余 S2', chessId: 'chess_char_6_03_a', skillIndex: 1, hold: 1.6, after: true, pos: [9, 5] },
  { name: '余 S3', chessId: 'chess_char_6_03_a', skillIndex: 2, hold: 1.6, after: false, pos: [9, 5] },
  { name: '焰影苇草 S2', chessId: 'chess_char_6_08_a', skillIndex: 1, hold: 0.5, after: true },
  { name: '仇白 S2', chessId: 'chess_char_6_15_a', skillIndex: 1, hold: 1.167, after: true },
];

for (const { name, chessId, skillIndex, hold, gap = 0, after, pos = [9, 6] } of TIMED_HOLDS) {
  test(`${name}: the swing is cut, no attack through its skill clip (${hold} s), its time runs from ${after ? 'the end of the clip' : 'the cast'}`, () => {
    const dummy = enemyRec({ key: 'e_d', hp: 1e9, atk: 0, speed: 0, mass: 0, def: 0, res: 0 });
    const h = makeBattle({ defs: { enemies: { e_d: dummy } }, timeLimit: 900, autoFinish: false, seed: 5, flags: { dpPerSec: 0, dpMax: 999 }, captureNoisy: true,
      units: [{ uid: 1, chessId, skillIndex, row: 9, col: 5 }] });
    h.step();
    const u = h.unit(1);
    h.spawn('e_d', { pos });   // (菲莱 and 余 reach their own tile only)
    assert.ok(h.runUntil(() => u.swing, 8), 'an attack before the skill');
    h.events.splice(0);
    const d = u.skill.duration;
    assert.ok(d > 0, 'a timed skill');
    assert.ok(castNow(u.skill, 'test', { free: true }));
    const t0 = h.b.time;
    assert.equal(u.swing, null, 'the swing in progress is cut');
    close(u.skillStateUntil, t0 + hold + gap, 1e-3, 'the Skill state');   // (AOEAttack is cast as the sequence's BuffAbility ends)
    const swings = [];
    let ended = null;
    for (let i = 0; i < Math.round((d + hold + 1) / h.b.dt) && ended == null; i++) {
      h.step();
      for (const e of h.events.splice(0)) if (e[0] === 'swing' && e[1] === u.id) swings.push(h.b.time - t0);
      if (!u.skill.active) ended = h.b.time - t0;
    }
    assert.ok(!swings.some((t) => t < hold - 1e-3), `no swing before ${hold}: ${swings[0]}`);
    close(ended, after ? d + hold : d, 2 * h.b.dt, 'the skill ends');
    checkInvariants(h.b);
  });
}

// The closing FinalAttack's channel fits Skill_3_Begin + Skill_3_End (0.633 + 1.167 s) into her attack time (`_timeMode` 0,
// ThreePartChannelingAnimation.UpdatePlaybackSpeed): k = min(1, attack time ÷ 1.8); the 捕网 on the begin clip's OnAttack (0.367 k),
// until it is gone (linkcast.js), then the end clip (1.167 k, after the begin clip) or max(attack
// time − time so far, 1 s), whichever first — on the real match path (docs/rules/sim.md 「글래디아 S3 끝 FinalAttack」)
/** The Skill state from the end of the skill: the 捕网 gone at `gone`, the cast's attack time `T0` and scale `k0`, the end clip's `k1`. */
const closingHold = (gone, T0, k0, k1) => gone + Math.min(Math.max(0, 0.633 * k0 - gone) + 1.167 * k1, Math.max(T0 - gone, 1));
for (const [aspd, k] of [[0, 1], [80, 1 / 1.8], [-50, 1]]) {
  test(`歌蕾蒂娅 S3: the closing FinalAttack at attack speed ${aspd >= 0 ? '+' : ''}${aspd}: its clips at ${k.toFixed(3)}, the end clip as the 捕网 is gone`, async () => {
    const { makeMatch, give } = await import('../match/harness.js');
    const { buildBattleSpec, createBattleFromSpec } = await import('../../server/sim/spec.js');
    const seats = [{ seat: 0, playerId: 'p_0', name: 'P0', isBot: false, connected: true }];
    const h = makeMatch({ mode: 'solo', difficulty: 'NORMAL', seats, seed: 11 }).start();
    h.toPrep(1);
    h.setStage('act2autochess_m04');
    const m = h.m, ps = h.ps('p_0');
    for (const p of [...ps.board.values(), ...ps.hand.filter(Boolean)]) if (p.kind === 'chess') ps.returnCopies(p);
    ps.board.clear(); ps.hand.fill(null); ps.recompute();
    const p = give(m, ps, 'chess_char_4_12_a', 'hand');
    assert.ok(m.handle('p_0', { t: 'g.move', uid: p.uid, to: { area: 'board', row: 9, col: 4 }, dir: 'RIGHT' }).ok, 'on the board');
    const spec = buildBattleSpec({ ...m._normalOpts(ps), battleId: 'lp', fieldId: 'n:p_0', kind: 'normal', content: m.battleContent });
    const b = createBattleFromSpec(JSON.parse(JSON.stringify(spec)), m.ds);
    /** @type {unknown[][]} */
    const evs = [];
    const ev = b._ev.bind(b);
    b._ev = (e) => { evs.push(e); return ev(e); };
    b.start();
    const u = b.allyUnits.find((x) => x.kind === 'op' && x.def.charId === 'char_474_glady');
    assert.ok(u, '歌蕾蒂娅 on the field');
    if (aspd) b.addBuff(u, { key: 'test:aspd', duration: Infinity, mods: { aspd } });
    let tries = 0;
    while (!(u.skill.id === 'skchr_glady_3' && u.skill.active) && tries++ < Math.round(60 / b.dt)) {
      b.step();
      if (u.skill.id === 'skchr_glady_3' && !u.skill.active && b.enemiesInKeys(u.rangeKeys, u, u.profile).length) castNow(u.skill, 'test', { free: true });
    }
    assert.ok(u.skill.active, 'her S3 runs');
    close(u.s.interval, 1.8 * 100 / (100 + aspd), 1e-6, 'her attack time');
    let t1 = b.time;
    while (u.skill.active) { t1 = b.time; b.step(); }   // (the tick that ends it runs at t1)
    assert.equal(u.skillStateUntil, Infinity, 'the Skill state of FinalAttack, until its 捕网 is gone');
    const off = evs.filter((e) => e[0] === 'skill' && e[1] === u.id && e[2] === 0).at(-1);
    assert.ok(off, "the 'skill' off event");
    if (k < 1) close(/** @type {number} */ (off[3]), k, 1e-4, "the off event's clip scale");
    else assert.equal(off.length, 3, 'no scale at 1');
    evs.length = 0;
    let swing = null, net = null, gone = null, action = Infinity;
    while (b.time < t1 + Math.min(action, 5) + 1) {
      b.step();
      // (the throw: the closing cast's `fire` taken, linkcast.js — an empty 捕网 sends no 'pull' fx since 2026-12-14)
      if (net == null && u.linkCast?.close && u.linkCast.close.fire == null) net = b.time - t1;
      for (const e of evs.splice(0)) {
        if (e[0] === 'endScale' && e[1] === u.id) {
          gone = b.time - b.dt - t1;
          action = /** @type {number} */ (u.skillStateUntil) - t1;
          close(/** @type {number} */ (e[2]), k, 1e-4, "the end clip's scale");
        }
        if (e[0] === 'swing' && e[1] === u.id && swing == null) swing = b.time - t1;
      }
    }
    assert.ok(net != null && gone != null && gone >= net - b.dt, `the end clip after the throw: ${gone}`);
    close(action, closingHold(gone, 1.8 * 100 / (100 + aspd), k, k), 1e-3, 'the Skill state to the end clip');
    assert.ok(swing == null || swing >= action - 2 * b.dt, `no attack before the hold ends: ${swing}`);
    // (seen after the tick that throws it: the first tick at or past the OnAttack frame)
    assert.ok(net != null && net - b.dt >= 0.367 * k - 1e-6 && net - b.dt < 0.367 * k + b.dt + 1e-6, `the 捕网 on the begin clip's OnAttack: ${net}`);
    assert.equal(b.errors.length, 0, JSON.stringify(b.errors[0]));
  });
}

// An attack-speed change during that channel re-fits its scale (AbstractAnimatedAbility.OnAttackTimeChanged, `_timeMode` 0), which
// only the end clip picks up — it plays from the moment the 捕网 is gone; the begin clip and its OnAttack (the 捕网) keep the cast's
// scale (DoPlayAnimation waits each clip for the length its play call gave) and the cap keeps the cast's attack time
// (m_cachedDuration) — linkcast.js, the 'endScale' event (docs/rules/sim.md 「글래디아 S3 끝 FinalAttack」)
for (const [from, to] of [[0, 80], [80, 0]]) {
  const T0 = 1.8 * 100 / (100 + from), k0 = Math.min(1, T0 / 1.8), k1 = Math.min(1, 1.8 * 100 / (100 + to) / 1.8);
  test(`歌蕾蒂娅 S3: attack speed ${from} → ${to} during the closing FinalAttack: the end clip at ${k1.toFixed(3)}`, async () => {
    const { makeMatch, give } = await import('../match/harness.js');
    const { buildBattleSpec, createBattleFromSpec } = await import('../../server/sim/spec.js');
    const seats = [{ seat: 0, playerId: 'p_0', name: 'P0', isBot: false, connected: true }];
    const h = makeMatch({ mode: 'solo', difficulty: 'NORMAL', seats, seed: 11 }).start();
    h.toPrep(1);
    h.setStage('act2autochess_m04');
    const m = h.m, ps = h.ps('p_0');
    for (const p of [...ps.board.values(), ...ps.hand.filter(Boolean)]) if (p.kind === 'chess') ps.returnCopies(p);
    ps.board.clear(); ps.hand.fill(null); ps.recompute();
    const p = give(m, ps, 'chess_char_4_12_a', 'hand');
    assert.ok(m.handle('p_0', { t: 'g.move', uid: p.uid, to: { area: 'board', row: 9, col: 4 }, dir: 'RIGHT' }).ok, 'on the board');
    const spec = buildBattleSpec({ ...m._normalOpts(ps), battleId: 'lp', fieldId: 'n:p_0', kind: 'normal', content: m.battleContent });
    const b = createBattleFromSpec(JSON.parse(JSON.stringify(spec)), m.ds);
    /** @type {unknown[][]} */
    const evs = [];
    const ev = b._ev.bind(b);
    b._ev = (e) => { evs.push(e); return ev(e); };
    b.start();
    const u = b.allyUnits.find((x) => x.kind === 'op' && x.def.charId === 'char_474_glady');
    assert.ok(u, '歌蕾蒂娅 on the field');
    if (from) b.addBuff(u, { key: 'test:aspd', duration: Infinity, mods: { aspd: from } });
    let tries = 0;
    while (!(u.skill.id === 'skchr_glady_3' && u.skill.active) && tries++ < Math.round(60 / b.dt)) {
      b.step();
      if (u.skill.id === 'skchr_glady_3' && !u.skill.active && b.enemiesInKeys(u.rangeKeys, u, u.profile).length) castNow(u.skill, 'test', { free: true });
    }
    assert.ok(u.skill.active, 'her S3 runs');
    let t1 = b.time;
    while (u.skill.active) { t1 = b.time; b.step(); }
    // the attack speed changes in the channel's begin clip
    b.step();
    if (from) b.removeBuff(u, 'test:aspd');
    if (to) b.addBuff(u, { key: 'test:aspd', duration: Infinity, mods: { aspd: to } });
    evs.length = 0;
    let net = null, scaled = null;
    while (b.time < t1 + 4) {
      b.step();
      // (the throw: the closing cast's `fire` taken, linkcast.js — an empty 捕网 sends no 'pull' fx since 2026-12-14)
      if (net == null && u.linkCast?.close && u.linkCast.close.fire == null) net = b.time - t1;
      for (const e of evs.splice(0)) {
        if (e[0] === 'endScale' && e[1] === u.id) { assert.equal(scaled, null, 'one endScale event'); scaled = { t: b.time - b.dt - t1, k: e[2], until: /** @type {number} */ (u.skillStateUntil) - t1 }; }
      }
    }
    assert.ok(net != null && net - b.dt >= 0.367 * k0 - 1e-6 && net - b.dt < 0.367 * k0 + b.dt + 1e-6, `the 捕网 at the cast's scale: ${net}`);
    assert.ok(scaled, "the 'endScale' event");
    close(/** @type {number} */ (scaled.k), Math.round(k1 * 1e4) / 1e4, 1e-9, 'its scale');
    assert.ok(scaled.t >= net - b.dt, 'as the 捕网 is gone');
    close(scaled.until, closingHold(scaled.t, T0, k0, k1), 1e-3, 'the Skill state to the re-fit end clip');
    assert.equal(b.errors.length, 0, JSON.stringify(b.errors[0]));
  });
}

// A stun in the step the 捕网 is thrown cuts it before it reaches (linkcast.js stopLinked: ProjectileSystem.cut → wipe): the net the
// screen draws stops there, so the sim says so at once — fx 'netStop' (projectiles.js attachShot `onWipe`; the official
// OnProjectileStop finishes its effects then) — not leaving its line and moving effect to the screen's cap (docs/rules/fx.md
// 「다른 필드 투사체」 歌蕾蒂娅 S3 끝)
test('歌蕾蒂娅 S3 through the real match path: a 捕网 cut in the step it is thrown still sends its netStop', async () => {
  const { makeMatch, give } = await import('../match/harness.js');
  const { buildBattleSpec, createBattleFromSpec } = await import('../../server/sim/spec.js');
  const seats = [{ seat: 0, playerId: 'p_0', name: 'P0', isBot: false, connected: true }];
  const h = makeMatch({ mode: 'solo', difficulty: 'NORMAL', seats, seed: 11 }).start();
  h.toPrep(1);
  h.setStage('act2autochess_m04');
  const m = h.m, ps = h.ps('p_0');
  for (const p of [...ps.board.values(), ...ps.hand.filter(Boolean)]) if (p.kind === 'chess') ps.returnCopies(p);
  ps.board.clear(); ps.hand.fill(null); ps.recompute();
  const p = give(m, ps, 'chess_char_4_12_a', 'hand');
  assert.ok(m.handle('p_0', { t: 'g.move', uid: p.uid, to: { area: 'board', row: 9, col: 4 }, dir: 'RIGHT' }).ok, 'on the board');
  const spec = buildBattleSpec({ ...m._normalOpts(ps), battleId: 'lp', fieldId: 'n:p_0', kind: 'normal', content: m.battleContent });
  const b = createBattleFromSpec(JSON.parse(JSON.stringify(spec)), m.ds);
  /** @type {unknown[][]} */
  const evs = [];
  const ev = b._ev.bind(b);
  b._ev = (e) => { evs.push(e); return ev(e); };
  b.start();
  const u = b.allyUnits.find((x) => x.kind === 'op' && x.def.charId === 'char_474_glady');
  assert.ok(u, '歌蕾蒂娅 on the field');
  let tries = 0;
  while (!(u.skill.id === 'skchr_glady_3' && u.skill.active) && tries++ < Math.round(60 / b.dt)) {
    b.step();
    if (u.skill.id === 'skchr_glady_3' && !u.skill.active && b.enemiesInKeys(u.rangeKeys, u, u.profile).length) castNow(u.skill, 'test', { free: true });
  }
  assert.ok(u.skill.active, 'her S3 runs');
  // (the enemies in the net live through the tornado)
  for (const e of b.enemies) b.addBuff(e, { key: 'test:tough', duration: Infinity, flags: { invulnerable: true } });
  while (u.skill.active) b.step();
  evs.length = 0;
  for (let i = 0; i < Math.round(2 / b.dt) && !(u.linkCast?.close && u.linkCast.close.fire == null); i++) b.step();
  assert.ok(u.linkCast?.close && u.linkCast.close.fire == null, 'the 捕网 thrown');
  const pull = evs.find((e) => e[0] === 'fx' && e[1] === 'pull' && /** @type {{ id?: number }} */ (e[4])?.id === u.id);
  assert.ok(pull, 'a 捕网 drawn (an enemy caught)');
  assert.ok(!evs.some((e) => e[0] === 'fx' && e[1] === 'netStop'), 'not stopped yet');
  const t0 = b.time;
  b.applyStatus(u, 'stun', { duration: 2, source: null });
  let stop = null;
  while (stop == null && b.time < t0 + 1) {
    b.step();
    if (evs.some((e) => e[0] === 'fx' && e[1] === 'netStop' && /** @type {{ id?: number }} */ (e[4])?.id === u.id)) stop = b.time - t0;
  }
  assert.ok(stop != null && stop <= 2 * b.dt + 1e-9, `netStop as the cut net stops, not later: ${stop}`);
  assert.equal(b.errors.length, 0, JSON.stringify(b.errors[0]));
});

test('锏 S3: no attack through Skill_3_End after her slashes, 1.567 s from the end of the skill', () => {
  const dummy = enemyRec({ key: 'e_d', hp: 1e9, atk: 0, speed: 0, mass: 0, def: 0, res: 0 });
  const h = makeBattle({ defs: { enemies: { e_d: dummy } }, timeLimit: 900, autoFinish: false, seed: 5, flags: { dpPerSec: 0, dpMax: 999 }, captureNoisy: true,
    units: [{ uid: 1, chessId: 'chess_char_6_19_a', skillIndex: 2, row: 9, col: 5 }] });
  h.step();
  const u = h.unit(1);
  h.spawn('e_d', { pos: [9, 6] });
  assert.ok(castNow(u.skill, 'test', { free: true }));
  assert.ok(h.runUntil(() => u.skill.active, 2), 'the slashes start (after its begin clip: skills.js _beginCast)');
  assert.ok(h.runUntil(() => !u.skill.active, 8), 'the slashes end');
  const t1 = h.b.time;
  close(u.skillStateUntil, t1 + 1.567, 2 * h.b.dt, 'the Skill state of EndAttack');
  h.events.splice(0);
  const swings = [];
  for (let i = 0; i < Math.round(4 / h.b.dt); i++) {
    h.step();
    for (const e of h.events.splice(0)) if (e[0] === 'swing' && e[1] === u.id) swings.push(h.b.time - t1);
  }
  assert.ok(swings.length, 'she attacks again');
  assert.ok(swings[0] >= 1.567 - 2 * h.b.dt, `first swing ${swings[0]}`);
  checkInvariants(h.b);
});

test('刺玫 S2 through the real match path: no attack through her clip, its time from the end of the clip', async () => {
  const { makeMatch, give } = await import('../match/harness.js');
  const { buildBattleSpec, createBattleFromSpec } = await import('../../server/sim/spec.js');
  const seats = [{ seat: 0, playerId: 'p_0', name: 'P0', isBot: false, connected: true }];
  const h = makeMatch({ mode: 'solo', difficulty: 'NORMAL', seats, seed: 11 }).start();
  h.toPrep(1);
  h.setStage('act2autochess_m04');
  const m = h.m, ps = h.ps('p_0');
  for (const p of [...ps.board.values(), ...ps.hand.filter(Boolean)]) if (p.kind === 'chess') ps.returnCopies(p);
  ps.board.clear(); ps.hand.fill(null); ps.recompute();
  const p = give(m, ps, 'chess_char_1_06_a', 'hand');
  assert.ok(m.handle('p_0', { t: 'g.move', uid: p.uid, to: { area: 'board', row: 9, col: 4 }, dir: 'RIGHT' }).ok, 'on the board');
  const spec = buildBattleSpec({ ...m._normalOpts(ps), battleId: 'lp', fieldId: 'n:p_0', kind: 'normal', content: m.battleContent });
  const b = createBattleFromSpec(JSON.parse(JSON.stringify(spec)), m.ds);
  b.start();
  while (b.waveT0 == null) b.step();
  const u = b.allyUnits.find((x) => x.kind === 'op' && x.def.charId === 'char_494_vendla');
  assert.ok(u && u.skill.id === 'skchr_vendla_2', 'her S2');
  assert.ok(castNow(u.skill, 'test', { free: true }));
  const t0 = b.time;
  close(u.skillStateUntil, t0 + 0.5, 1e-3, 'the Skill state');
  let held = true, ended = null;
  for (let i = 0; i < Math.round(17 / b.dt) && ended == null; i++) {
    b.step();
    if (b.time < t0 + 0.5 - 1e-3 && u.swing) held = false;
    if (!u.skill.active) ended = b.time - t0;
  }
  assert.ok(held, 'no swing during the cast');
  close(ended, u.skill.duration + 0.5, 2 * b.dt, 'the skill ends');
  assert.equal(b.errors.length, 0, JSON.stringify(b.errors[0]));
});

test('歌蕾蒂娅 S3: no attack through the closing FinalAttack: its 捕网, then 1 s of its end clip', () => {
  const dummy = enemyRec({ key: 'e_d', hp: 1e9, atk: 0, speed: 0, mass: 0, def: 0, res: 0 });
  const h = makeBattle({ defs: { enemies: { e_d: dummy } }, timeLimit: 900, autoFinish: false, seed: 5, flags: { dpPerSec: 0, dpMax: 999 }, captureNoisy: true,
    units: [{ uid: 1, chessId: 'chess_char_4_12_a', skillIndex: 2, row: 9, col: 5 }] });
  h.step();
  const u = h.unit(1);
  h.spawn('e_d', { pos: [9, 6] });
  h.step();
  assert.ok(castNow(u.skill, 'test', { free: true }));
  assert.ok(h.runUntil(() => !u.skill.active, 12), 'the skill ends');
  const t1 = h.b.time;
  assert.ok(h.runUntil(() => Number.isFinite(u.skillStateUntil), 4), 'the 捕网 is gone');
  assert.ok(h.b.time - t1 > 0.8, `its first pull 0.3 s, then one to her front: ${h.b.time - t1}`);
  const hold = /** @type {number} */ (u.skillStateUntil) - t1;
  close(hold, h.b.time - t1 + 1, 2 * h.b.dt, 'the Skill state of FinalAttack: 1 s of the end clip');
  h.events.splice(0);
  const swings = [];
  for (let i = 0; i < Math.round(6 / h.b.dt); i++) {
    h.step();
    for (const e of h.events.splice(0)) if (e[0] === 'swing' && e[1] === u.id) swings.push(h.b.time - t1);
  }
  assert.ok(swings.length, 'an attack after it');
  assert.ok(swings[0] >= hold - 2 * h.b.dt, `first swing ${swings[0]}`);
  checkInvariants(h.b);
});

test('the SP recovery stops while the skill ability is cast (server/sim/skills.js _spHeld; docs/rules/sim.md 「스킬 능력이 시전 중이면 SP가 멈춘다」)', () => {
  // 'state', a 2 s clip: nothing for the 2 s of the Skill state — recovery, gifts —, then 1 SP / s again
  const a = field({ mode: 'state', time: 1, clip: 'Skill', dur: 2, hit: 1, max: 1 });
  a.u.skill.gainSp(5, 'test');
  a.h.step();
  assert.equal(a.u.mem.casts?.length, 1);
  a.h.run(1.9);
  assert.equal(a.u.skill.sp, 0, 'no SP while its ability is cast');
  assert.equal(a.u.skill.gainSp(1, 'attack'), 0, 'nor an attack recovery');
  // a gift is a ModifySp node: dropped like the recoveries unless the node is forced (`_forceFlag` — ignoreLock)
  assert.equal(a.u.skill.gainSp(1, 'talent'), 0, 'docs/rules/sim.md 「스킬 능력이 시전 중이면 SP가 멈춘다」: an unforced SP gift is dropped while the ability is cast');
  assert.equal(a.u.skill.gainSp(1, 'talent', false, { ignoreLock: true }), 1, 'a forced gift lands');
  a.u.skill.sp = 0;
  a.h.run(1.1);
  close(a.u.skill.sp, 1, 2 / 30 + 1e-9, 'the recovery starts again as the ability ends');
  // a stun ends the cast, and the hold with it
  const s = field({ mode: 'state', time: 1, clip: 'Skill', dur: 2, hit: 1, max: 1 });
  s.u.skill.gainSp(5, 'test');
  s.h.step();
  s.h.run(0.5);
  s.h.b.applyStatus(s.u, 'stun', { duration: 0.2 });
  s.h.run(1);
  close(s.u.skill.sp, 1, 3 / 30 + 1e-9, 'a stun cut the ability: the SP recovers from then');
  // 'free': for its action all the same, attacks or not
  const f = field({ mode: 'free', time: 1, clip: 'Skill', dur: 2, hit: 1, max: 1 });
  f.u.skill.gainSp(5, 'test');
  f.h.step();
  f.h.run(1.9);
  assert.equal(f.u.skill.sp, 0, "a 'free' cast holds it for its action");
  f.h.run(1.1);
  close(f.u.skill.sp, 1, 2 / 30 + 1e-9, 'and no longer');
  // the prefab's `_allowSpRecoveryWhenAffecting` (data `cast.spAffect`): the SP recovers through the cast
  const k = field({ mode: 'state', time: 1, clip: 'Skill', dur: 2, hit: 1, max: 1, spAffect: 1 });
  k.u.skill.gainSp(5, 'test');
  k.h.step();
  k.h.run(1.5);
  close(k.u.skill.sp, 1.5, 2 / 30 + 1e-9, 'spAffect: no hold');
  // 'replace': not while the cast waits for the attack, through that attack's swing and recovery
  const r = field({ mode: 'replace', time: 0, clip: 'Skill', dur: 1, hit: 0.5, max: 1, trig: { sel: 'self' } });
  assert.ok(r.h.runUntil(() => r.u.swing && !r.u.atkCastSkill, 3), 'a normal swing');
  r.u.skill.gainSp(5, 'test');
  assert.ok(r.h.runUntil(() => r.u.skill.replacing, 0.1), 'the cast waits for the next attack');
  const w0 = r.u.skill.sp;
  r.h.step();
  assert.ok(r.u.skill.sp > w0, 'the SP recovers while it waits');
  assert.ok(r.h.runUntil(() => r.u.atkCastSkill, 3), 'its attack starts');
  const sp0 = r.u.skill.sp, t0 = r.h.b.time;
  assert.ok(r.h.runUntil(() => !r.u.atkCastSkill, 3), 'and ends');
  close(r.u.skill.sp, sp0, 1 / 30 + 1e-9, 'no SP through the swing that is the skill ability (the tick it ends recovers again)');
  close(r.h.b.time - t0, 1, 2 / 30 + 1e-9, 'the whole swing');
  r.h.run(0.5);
  assert.ok(r.u.skill.sp > sp0, 'the recovery starts again after it');
});

test('a timed skill holds the SP through the closing clip of its sequence group too (server/sim/skills.js end; docs/rules/sim.md 「스킬 능력이 시전 중이면 SP가 멈춘다」 지속형으로 적은 스킬)', () => {
  // `endHolds`: after the 1 s of the skill, the group's closing ability plays its 2 s clip in the Skill state — still the
  // skill ability's cast, so no SP until it ends
  const { h, u } = field({ mode: 'state', time: 1, clip: 'Skill', dur: 2, hit: 1, max: 1 }, { kit: { kind: 'duration', duration: 1, endHolds: true } });
  u.skill.gainSp(5, 'test');
  h.step();
  assert.ok(u.skill.active, 'the skill runs');
  assert.ok(h.runUntil(() => !u.skill.active, 2), 'it ends after its time');
  const t0 = h.b.time;
  close(u.skillStateUntil, t0 + 2, 1 / 30 + 1e-9, 'the closing clip holds the Skill state');
  h.run(u.skillStateUntil - h.b.time - 0.1);
  assert.equal(u.skill.sp, 0, 'docs/rules/sim.md 「스킬 능력이 시전 중이면 SP가 멈춘다」: the closing clip is the skill ability\'s cast — no SP until it ends');
  assert.equal(u.skill.gainSp(1, 'attack'), 0, 'nor an attack recovery');
  h.run(1.1);
  close(u.skill.sp, 1, 3 / 30 + 1e-9, 'the recovery starts again as the closing clip ends');
});
