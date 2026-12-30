// docs/rules/sim.md 「탄약 스킬의 끝」: an ammo skill ends as the cast that shot its last bullet does (the client's
// AbilityEventCounter resets at ON_CAST_END, CastSkillWithLimitTimes.OnTick finishes the skill then), 'shot' ones already as that
// cast's projectiles are gone, and those whose counter is not their attack's where their kit spends it. Every ammo skill of
// the data, on the engine's own attack loop.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { makeBattle, enemyRec } from '../helpers/battleHarness.js';
import { CHESS, BACKUPS, SLOT } from '../helpers/opKit.js';
import { SkillRuntime } from '../../server/sim/skills.js';

const TICK = 1 / 30;
const RULE = 'docs/rules/sim.md 「탄약 스킬의 끝」';
// skills whose bullets this field does not make them spend: another test of theirs does
const NOT_HERE = {
  skchr_lumen_3: 'a heal on an ally with an abnormal state only (kits_alt_t6)',
  skchr_lemuen_2: 'the snipe at a wanted enemy only (kits_alt_t6)',
  skchr_wang_3: "the player's stones (op_wang)",
  skchr_veen_3: 'stored energy (op_veen)',
  skchr_mcnist_2: "her barrier's bursts (op_mcnist)",
};

/** Every ammo skill of the data once: { sid, end, unit } — `unit` its entry of the field. */
function ammoSkills() {
  const out = new Map();
  for (const [id, c] of Object.entries(CHESS)) {
    for (const s of c.skills ?? []) if (s?.ammoEnd && !out.has(s.skillId)) out.set(s.skillId, { sid: s.skillId, end: s.ammoEnd, unit: { chessId: id, skillIndex: s.index } });
  }
  for (const charId of Object.keys(BACKUPS.diy.operators)) {
    for (const f of Object.values(BACKUPS.units[charId]?.forms ?? {})) {
      for (const s of f.skills ?? []) if (s.ammoEnd && !out.has(s.skillId)) out.set(s.skillId, { sid: s.skillId, end: s.ammoEnd, unit: { diy: { slot: SLOT[6], charId, skillIndex: s.index, uniEquipId: null } } });
    }
  }
  return [...out.values()];
}
const ALL = ammoSkills();

/** Cast with two bullets left: { u, last: the last bullet's { t, castLeft }, end: { t, castLeft, reason } }. */
function lastBullet({ unit }) {
  const h = makeBattle({
    seed: 5, autoFinish: false, timeLimit: 400, hooks: [],
    defs: { enemies: { e: enemyRec({ key: 'e', hp: 1e9, speed: 0, mass: 0, atk: 10, range: 3, bat: 1 }) } },
    units: [{ uid: 1, ...unit, row: 10, col: 4, carryState: { sp: 999 } }],
    enemies: [{ key: 'e', pos: [10, 5] }, { key: 'e', pos: [10, 6] }, { key: 'e', pos: [10, 8] }],   // (号角 shoots none nearer)
  });
  h.step();
  const u = h.b.units.find((x) => x.side === 'ally' && x.kind === 'op');
  const rec = { h, u, last: null, end: null };
  h.b.on('ammoUsed', (c) => { if (c.unit === u && c.left <= 0) rec.last ??= { t: h.b.time, castLeft: u.castLeft, until: c.skill.ammoCastUntil }; });
  h.b.on('skillEnd', (c) => { if (c.unit === u) rec.end ??= { t: h.b.time, castLeft: u.castLeft, reason: c.reason, link: !!u.linkCast }; });
  if (!u.skill.active) u.skill.gainSp(999, 'test');
  assert.ok(h.runUntil(() => u.skill.active, 30), `${u.skill.id}: cast`);
  u.skill.ammoLeft = Math.min(u.skill.ammoLeft, 2);
  h.runUntil(() => rec.end, 60);
  return rec;
}

test('every skill its kit runs on bullets carries the counter the extraction read', () => {
  assert.ok(ALL.length >= 23, `${ALL.length} ammo skills`);
  for (const s of ALL) {
    const h = makeBattle({ seed: 1, autoFinish: false, units: [{ uid: 1, ...s.unit, row: 10, col: 4 }] });
    h.step();
    const u = h.b.units.find((x) => x.side === 'ally' && x.kind === 'op');
    assert.deepEqual([u.skill.id, u.skill.kind, u.skill.def.ammoEnd], [s.sid, 'ammo', s.end], RULE);
  }
});

for (const s of ALL) {
  if (NOT_HERE[s.sid]) continue;
  test(`${s.sid} (${s.end}): ends with the cast of its last bullet`, () => {
    const { u, last, end } = lastBullet(s);
    assert.ok(last && end, `${s.sid}: the last bullet was spent and the skill ended`);
    assert.equal(end.reason, 'ammo');
    const gap = end.t - last.t;
    if (s.end === 'now' || s.end === 'own') { assert.ok(gap < TICK * 1.5, `${gap}`); return; }
    assert.equal(u.skill.active, false);
    if (s.end === 'shot') {
      assert.equal(last.castLeft, Infinity, 'its cast waits for the projectiles');
      assert.ok(gap > 0 && end.castLeft !== Infinity && !end.link, `${RULE}: ends once they are gone (${gap})`);
      return;
    }
    const rest = Math.max(last.castLeft, last.until - last.t);
    assert.ok(rest > 0, `the cast plays on after the strike (${rest})`);
    assert.ok(Math.abs(gap - rest) < TICK * 1.5, `${RULE}: ${gap} s after the last bullet, its cast ${rest} s`);
  });
}

/** A bare ammo skill with `left` bullets on a unit whose swing plays `castLeft` s more. */
const bare = (left, castLeft, ammoEnd = 'cast') => {
  const unit = { castLeft, canAct: true };
  const ended = [];
  const s = Object.assign(Object.create(SkillRuntime.prototype), {
    active: true, kind: 'ammo', def: { ammoEnd }, spec: {}, ammoLeft: left, ammoMax: 5, ammoRecovered: 0, ammoCastUntil: -Infinity, unit, battle: { time: 0, _hooks: {} },
    end(r) { ended.push(r); this.active = false; },
  });
  return { s, unit, ended };
};

test('bullets given back before the last cast ends keep the skill running; a cut cast ends it', () => {
  const { s, unit, ended } = bare(1, 0.5);
  s.onAttackPerformed([], false);
  assert.deepEqual([s.ammoLeft, s.ammoSpent, ended], [0, false, []]);
  assert.equal(s.recoverAmmo(2), 2);
  unit.castLeft = 0;
  assert.equal(s.ammoSpent, false, 'two bullets again');
  s.ammoLeft = 0;
  assert.equal(s.ammoSpent, true, 'none left and no cast (cut or played out)');
});
