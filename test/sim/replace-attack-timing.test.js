// The attack an instant / charge 'replace' cast takes over, when its kit plays it as an attack override (`spec.attack`), is
// timed by the skill ability, not by the attack's clip: the client's `Character.get_attack` returns the registered
// replacement (`ReplacementSkill.ApplyModification` → `Character.RegisterReplacement`), and that ability's
// `AbstractAnimatedAbility.UpdatePlaybackSpeed` / `DoAttach` scale its own clip — `_timeMode` 1 at its own speed,
// `_waitForAttackEvent` off striking at its `_preDelay` (server/sim/ai.js replacementTiming → SkillRuntime.castTiming). Sweep:
// every pool skill and every 自选 pick's skill of that kind swings with its cast's strike; the next attack still comes one
// attack interval after the swing's start — also for a skill with an attack mode of its own (斥罪 S1, 薇薇安娜 S1, 锏 S1): only
// that mode's hooker renames the ability's key (SkillRuntime.castClip). docs/rules/sim.md 「즉발 스킬의 시전」 (`replace`).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { makeBattle, enemyRec } from '../helpers/battleHarness.js';
import { getDefaultSource } from '../../server/sim/simdata.js';
import { LOCAL_DIY_PICKS } from '../../shared/local-diy.js';

const ds = getDefaultSource();
const dummy = enemyRec({ key: 'e_d', hp: 1e9, atk: 0, speed: 0, mass: 0, def: 0, res: 0 });
const roundMs = (/** @type {number} */ x) => Math.round(x * 1000) / 1000;

/**
 * One field: the unit as uid 1 at (10, 5) facing right, an enemy on the tile in front of it, one three tiles on and a hurt ally beside it
 * (for the heals); its skill cast for free once the field has settled. Returns the cast swing ('swing' with the 10th
 * field 1), the next swing, and the skill's timing as the swing started.
 * @param {Record<string, unknown>} unit @param {boolean} [full] cast from a full bar (every charge), else from one charge
 */
function castSwing(unit, full = true) {
  const h = makeBattle({ defs: { enemies: { e_d: dummy } }, timeLimit: 900, autoFinish: false, seed: 5, flags: { dpPerSec: 0, dpMax: 999 }, captureNoisy: true,
    units: [{ uid: 1, row: 10, col: 5, ...unit }, { uid: 2, chessId: 'chess_char_1_01_a', row: 9, col: 5 }] });
  h.step();
  const u = h.unit(1);
  const ally = h.unit(2);
  h.spawn('e_d', { pos: [10, 6] });
  h.spawn('e_d', { pos: [10, 8] });   // (one beyond the tiles around it: a 要塞 casts at range — 号角 S1)
  for (let i = 0; i < Math.round(3 / h.b.dt); i++) h.step();
  const sk = u.skill;
  if (!sk || sk.cast?.mode !== 'replace' || !sk.spec.attack || sk.isTimed) return null;
  if (ally) ally.hp = Math.max(1, ally.maxHp * 0.3);
  u.hp = Math.max(1, u.maxHp * 0.6);
  // (the first swing after the cast: the cooldown of the swing in progress and its recovery first)
  sk.gainSp(full ? 999 : Math.max(0, sk.spCost - sk.sp));
  if (!sk.activate('test', { free: true })) return { id: sk.id, swing: null };
  let swing = null, next = null, want = null;
  for (let i = 0; i < Math.round(12 / h.b.dt) && !next; i++) {
    h.events.splice(0);
    h.step();
    for (const e of h.events) {
      if (e[0] !== 'swing' || e[1] !== u.id) continue;
      if (!swing) { if (e[9] === 1) { swing = { e, at: h.b.time, iv: u.s.interval }; want = { ...sk.castTiming() }; } } else next = { e, at: h.b.time };
    }
  }
  return { id: sk.id, swing, next, want };
}

test('an attack a \'replace\' cast takes over as an attack override swings with the skill ability\'s timing (docs/rules/sim.md 「즉발 스킬의 시전」)', () => {
  const seen = new Set();
  const missed = [];
  const check = (/** @type {ReturnType<typeof castSwing>} */ r, /** @type {string} */ tag) => {
    if (!r) return;
    if (!r.swing) { missed.push(`${tag} ${r.id}`); return; }
    assert.ok(Math.abs(r.swing.e[2] - r.want.strike) < 0.0015,
      `${tag} ${r.id}: the swing of the attack its 'replace' cast took over strikes at the skill ability's frame (SkillRuntime.castTiming ${roundMs(r.want.strike)} s, swung ${r.swing.e[2]} s), not the attack clip's — server/sim/ai.js replacementTiming, docs/rules/sim.md 「즉발 스킬의 시전」`);
    if (r.next) assert.ok(r.next.at - r.swing.at >= r.swing.iv - 1 / 30 - 1e-6, `${tag} ${r.id}: the next swing waits an attack interval from the cast swing's start (${r.next.at - r.swing.at} vs ${r.swing.iv}; next ${JSON.stringify(r.next.e)})`);
    seen.add(r.id);
  };
  for (const id of ds.chessIds()) {
    if (!id.endsWith('_a')) continue;
    const raw = ds.rawChess(id);
    for (const s of raw?.skills ?? []) check(castSwing({ chessId: id, skillIndex: s.index }), id);
  }
  for (const charId of LOCAL_DIY_PICKS) for (const skillIndex of [0, 1, 2]) check(castSwing({ diy: { slot: 'chess_char_6_diy1_a', charId, skillIndex, uniEquipId: null }, elite: true }), charId);
  for (const k of ['skchr_ifrit_2', 'skchr_vulpis_1', 'skchr_humus_1', 'skchr_wisdel_1', 'skchr_judge_1', 'skchr_vvana_1', 'skchr_blkkgt_1', 'skchr_slchan_1']) assert.ok(seen.has(k), `the sweep reached ${k}`);
  assert.deepEqual(missed, [], 'every such cast swung within 12 s');
});

test('斥罪 S1: the 蓄力 swing plays Attack renamed by her S1_Charge mode (Skill_1_Attack, 0.3 s), a plain one Attack (0.567 s); 锏 S1 its Skill_1, not the mode\'s Attack', () => {
  const judge = { diy: { slot: 'chess_char_6_diy1_a', charId: 'char_4065_judge', skillIndex: 0, uniEquipId: null }, elite: true };
  const full = castSwing(judge);
  assert.ok(full?.swing, 'her 蓄力 swing');
  assert.equal(full.swing.e[2], 0.3, 'a cast from a full bar swings in S1_Charge, whose hooker renames Attack → Skill_1_Attack (skills.js castClip, data cast.full)');
  // the view plays the clip the sim timed (the 13th field), not the skill role's mode clip (docs/rules/render.md 「Spine 클립 커버리지」)
  assert.equal(full.swing.e[12], 'Skill_1_Attack', 'the 蓄力 swing names its clip');
  const plain = castSwing(judge, false);
  assert.ok(plain?.swing, 'her plain swing');
  assert.equal(plain.swing.e[2], 0.567, 'a cast from one charge swings in the Default mode: the ability\'s own Attack');
  assert.equal(plain.swing.e[12], 'Attack', 'the plain swing names Attack (the view\'s S1 role is the mode\'s Skill_1_Attack)');
  const blk = castSwing({ chessId: 'chess_char_6_19_a', skillIndex: 0 });
  assert.ok(blk?.swing, '锏 S1 swing');
  assert.ok(Math.abs(blk.swing.e[2] - blk.want.strike) < 0.0015 && Math.abs(blk.want.strike - 0.467 * blk.swing.iv / 1.333) < 0.002,
    `锏 S1: Skill_1's frame scaled to the interval (${blk.swing.e[2]} s, interval ${blk.swing.iv} s)`);
  assert.equal(blk.swing.e[12], 'Skill_1', '锏 S1 names Skill_1 (her S1 role attacks with the plain Attack)');
});

test('伊芙利特 S2 炎爆: the attack plays Attack at its own speed and strikes at the ability\'s _preDelay 1.25 s (`_timeMode` 1, `_waitForAttackEvent` 0)', () => {
  const r = castSwing({ diy: { slot: 'chess_char_6_diy1_a', charId: 'char_134_ifrit', skillIndex: 1, uniEquipId: null }, elite: true });
  assert.ok(r?.swing, 'her S2 swing');
  assert.equal(r.swing.e[2], 1.25, 'its strike: the _preDelay');
  assert.equal(r.swing.e[11], 1, 'the 12th field: its clip scale 1 — the view plays Attack at its own speed, not fitted to the strike (render/spine.js swing)');
});
