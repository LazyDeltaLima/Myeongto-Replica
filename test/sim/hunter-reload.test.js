// test/sim/hunter-reload.test.js — 猎手 reload (server/sim/professions.js installHunter; docs/rules/sim.md 「사냥꾼 장전」):
// the client's attack group attacks with a target and a round; only otherwise, not full, it casts ReloadAnimatedAbility, whose
// time is the base attack time + `reload_interval`, at attack speed 100, the round coming as that time ends.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { makeBattle, enemyRec } from '../helpers/battleHarness.js';

const ID = 'chess_char_3_11_a';   // 스노우헌터
// her chess in the other seasons (规程 reuses 盟约's chess keys for other operators)
const SEASON_IDS = { act3autochess: 'chess_char_2_05_a' };
const PERIOD = 1.6;               // her base attack time; her trait has no reload_interval
const dummy = (o = {}) => enemyRec({ key: 'dummy', hp: 1e9, atk: 0, speed: 0, mass: 0, def: 0, res: 0, ...o });
/** @param {string} [season] a season other than the default: her chess of SEASON_IDS on that season's data */
const setup = (season) => {
  const h = makeBattle({ seed: 5, autoFinish: false, timeLimit: 300, defs: { enemies: { dummy: dummy() } }, ...(season ? { season } : null),
    units: [{ uid: 1, chessId: season ? SEASON_IDS[season] : ID, elite: true, row: 10, col: 4 }] });
  h.step();
  const u = h.unit(1);
  u.skill && (u.skill.sp = 0);
  h.runUntil(() => h.b.time >= (u.bornUntil ?? 0), 5);
  return { h, u };
};
/** Battle times at which her round count grows, over `secs`. */
const roundTimes = (h, u, secs) => {
  const out = [];
  let last = u.trait.ammo;
  const end = h.b.time + secs;
  while (h.b.time < end) {
    h.step();
    if (u.trait.ammo > last) out.push(h.b.time);
    last = u.trait.ammo;
  }
  return out;
};

test('with a target and a round: no reload between attacks, one round per attack', () => {
  const { h, u } = setup();
  h.spawn('dummy', { pos: [10, 6] });
  const max = u.profile.ammoMax;
  let forms = 0;
  const end = h.b.time + PERIOD * 5.5;
  while (h.b.time < end) { h.step(); if (u.trait.reloading || u.form === 'reload') forms++; }
  assert.equal(forms, 0, 'she never reloads with a target and a round');
  assert.ok(u.trait.ammo <= max - 5, `${u.trait.ammo} left of ${max}`);
});

test('no target: a round each base attack time, at the end of each cast; attack speed does not change it', () => {
  for (const aspd of [0, 100]) {
    const { h, u } = setup();
    u.trait.ammo = 2;
    if (aspd) { h.b.addBuff(u, { key: 'test:aspd', mods: { aspd }, persist: true }); u._recalc(); }
    const t0 = h.b.time;
    const times = roundTimes(h, u, PERIOD * 3.5);
    assert.equal(times.length, 3, `aspd +${aspd}: ${times}`);
    assert.ok(Math.abs(times[0] - t0 - PERIOD) < 0.1, `first round ${times[0] - t0}`);
    // (each Reload starts in the tick the last one ends: its strike ends its cast — ai.js tickAlly)
    assert.ok(Math.abs(times[1] - times[0] - PERIOD) < 1e-6, `period ${times[1] - times[0]}`);
  }
});

test('out of rounds with a target: a round, then her attack spends it, then the next reload', () => {
  const { h, u } = setup();
  h.spawn('dummy', { pos: [10, 6] });
  u.trait.ammo = 0;
  u.atkCd = 0;
  u.atkSearchAt = 0;   // (her attack trigger may search now)
  const t0 = h.b.time;
  let spent = 0, last = 0;
  while (h.b.time < t0 + PERIOD * 6) {
    h.step();
    if (u.trait.ammo < last) spent++;
    last = u.trait.ammo;
    assert.ok(u.trait.ammo <= 1, 'never more than the one round');
  }
  // reload + attack cooldown: an attack every two periods, half her rate with rounds
  assert.ok(spent >= 2 && spent <= 3, `${spent} attacks in six periods`);
});

test('a target found during a cast is attacked after the round', () => {
  const { h, u } = setup();
  u.trait.ammo = 3;
  u.atkSearchAt = 0;   // (her attack trigger may search now)
  h.step();
  assert.ok(u.trait.reloading, 'casting');
  h.spawn('dummy', { pos: [10, 6] });
  const shot = (() => { let a = u.trait.ammo; return () => { const less = u.trait.ammo < a; a = u.trait.ammo; return less; }; })();
  let t = null;
  const t0 = h.b.time;
  while (t == null && h.b.time < t0 + 5) { h.step(); assert.ok(!(u.trait.reloadCd > 0 && u.swing && !u.swing.turn), 'no attack swing during the cast'); if (shot()) t = h.b.time; }
  assert.ok(t != null, 'she attacks');
  assert.ok(t - t0 >= PERIOD - 0.1, `attack ${t - t0} s later: the cast finished first`);
  assert.equal(u.trait.ammo, 3, 'the round came, the shot spent it');
});

test('a stun cuts the cast: its round is lost, its cooldown runs on', () => {
  const { h, u } = setup();
  u.trait.ammo = 3;
  u.atkSearchAt = 0;   // (her attack trigger may search now)
  h.step();
  assert.ok(u.trait.reloading, 'casting');
  h.b.applyStatus(u, 'stun', { duration: 0.3, source: null });
  const times = roundTimes(h, u, PERIOD - 0.1);
  assert.deepEqual(times, [], 'no round from the cut cast');
  assert.equal(u.trait.ammo, 3);
  const later = roundTimes(h, u, PERIOD + 0.2);
  assert.equal(later.length, 1, 'the next cast starts once the cooldown is over and loads one');
});

// The Reload is a cast of her ATTACK state, as the client's attack group casts it (ai.js startTurn through the profile's
// noTargetTurn): the automatic operations see her attack state throughout (skills.js _autoDefault), so 风雪连弩 is cast by
// their pass with an empty magazine — no kit hook. docs/rules/sim.md 「사냥꾼 장전」.
test('the Reload is a cast of her attack state: every pass sees it, and her S2 is cast by a pass with no round', () => {
  const { h, u } = setup();
  h.spawn('dummy', { pos: [10, 6] });
  u.trait.ammo = 0;
  h.step();
  assert.ok(u.trait.reloading, 'casting');
  let off = 0;
  while (u.trait.reloading) { h.step(); if (u.trait.reloading && !(u.atkSpell > 0)) off++; }
  assert.equal(off, 0, 'in her attack state for the whole Reload (docs/rules/sim.md 「사냥꾼 장전」)');
  // S2 (2 charges): a full bar with no round left
  const sk = u.skill;
  assert.ok(sk && sk.id === 'skchr_snhunt_2', `${sk?.id}`);
  while (u.trait.ammo > 0 || u.trait.reloading === false) h.step();   // her next Reload, with no round
  let castAt = null, castTick = null;
  h.b.on('skillStart', (c) => { if (c.unit === u && castAt == null) { castAt = h.b.time; castTick = h.b.tickCount; } });
  sk.sp = sk.spCost * sk.maxCharges; sk.charges = sk.maxCharges; sk.blockTicks = 0;
  h.runUntil(() => castAt != null, 2);
  assert.ok(castAt != null, 'cast during the Reload, no round');
  assert.equal(castTick % h.b._autoTriggerTicks, 0, 'by the automatic pass (every 0.2 s)');
});

for (const season of [undefined, ...Object.keys(SEASON_IDS)]) test(`${season ? `${season}: ` : ''}her S2 finds no enemy for its skill ability: a pass in her Reload with no enemy casts nothing, spends nothing and cuts her to IDLE`, () => {
  // docs/rules/sim.md 「스킬 범위 발동」 대상 없는 시전: data `cast.need` (skill_cast.py need_entry) → skills.js _needFound. Her
  // S2 is a `_switchToState` 1 CastSkill: `UseSkill` switches her to the Skill state and the pass counts it, `DoCast` refuses.
  // Every season's data carries the `need` (a season's data/seasons/<id>/ once lagged the generator: test/data.test.js)
  const { h, u } = setup(season);
  const sk = u.skill;
  assert.ok(sk && sk.id === 'skchr_snhunt_2' && sk.cast?.mode === 'state' && sk.cast.need?.length, `${sk?.id}: a state cast with a need (data \`cast.need\`; a season's data lagging the generator: node tools/build-data.mjs --offline --season <id>)`);
  u.trait.ammo = 0;
  h.step();
  assert.ok(u.trait.reloading && u.atkSpell > 0, 'reloading in her attack state, no enemy');
  let casts = 0;
  h.b.on('skillStart', (c) => { if (c.unit === u) casts++; });
  sk.sp = sk.spCost * sk.maxCharges; sk.charges = sk.maxCharges; sk.blockTicks = 0;
  const before = sk.charges;
  h.runUntil(() => sk.blockTicks > 0, 1);
  assert.ok(sk.blockTicks > 0, 'the pass took her (UseSkill true): her unit sits out the next passes');
  assert.equal(casts, 0, 'no cast: no enemy for the skill ability to take (AbilityStandard.CastDirectly → UpdateTargets)');
  assert.equal(sk.charges, before, 'the SP stays (CastSkill.DoCast spends only on a cast)');
  assert.ok(!(u.atkSpell > 0), 'her Skill state failed to start: IDLE (SkillState._DoStartSkill)');
  h.spawn('dummy', { pos: [10, 6] });
  h.runUntil(() => casts > 0, 4);
  assert.ok(casts > 0, 'with an enemy in her range the next pass casts it');
});

test('the attack after a Reload is a first attack (its group\'s _firstAttackIfAbilityChanged: ReloadAttack opens on Reload_Break)', () => {
  const { h, u } = setup();
  h.spawn('dummy', { pos: [10, 6] });
  u.trait.ammo = 1;
  h.runUntil(() => u.trait.ammo === 0, 5);
  h.eventsOf('swing');
  h.runUntil(() => u.trait.ammo === 1 && !u.trait.reloading, 5);
  h.runUntil(() => u.trait.ammo === 0, 5);
  const sw = h.eventsOf('swing').filter((e) => e[1] === u.id);
  assert.ok(sw.length >= 1, 'she attacks after the round');
  assert.equal(sw.at(-1)[7], 1, 'a first attack opening on its begin clip (the 8th field)');
});
