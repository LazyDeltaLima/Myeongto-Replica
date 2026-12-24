// test/match/ascension-deput.test.js — 临界's second stage of 助力 (feat, maintainer decisions 2026-12-12 / 2026-12-19,
// provisional; shared/ruleset.js ASCENSION_DEPUT / simRuleFlags `ascension`, server/sim/content/bonds/addon/battle.js;
// docs/rules/sim.md 「임계 조력 2단계」) on the real match path (harness → _normalOpts → buildBattleSpec →
// createBattleFromSpec): at 30 layers a member's attack or heal gives every operator in its attack range ASPD
// +(10 + 0.3 × layers) for 5 s (a member that is no healer brings it by attacking); below 30 layers, on a 生命回复 tick and
// in a match of any other preset nothing.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { ASCENSION_DEPUT, ascensionDeputAspd, simRuleFlags } from '../../shared/ruleset.js';
import { buildBattleSpec, createBattleFromSpec } from '../../server/sim/spec.js';
import { heal } from '../../server/sim/damage.js';
import { bodyInRange } from '../../server/sim/body.js';
import { DATA, makeMatch, give, legalTileFor } from './harness.js';

const KEY = 'bond:deputShip:aspd';
const VENDLA = 'chess_char_1_06_a', PERFUMER = 'chess_char_2_14_a'; // 刺玫 / 调香师: 助力 medics
const KJERA = 'chess_char_3_20_a', CARNELIAN = 'chess_char_4_24_a'; // 耶拉 / 卡涅利安: 助力 casters (no healers)
const TANK = Object.values(DATA.chess).find((c) => c.visible && !c.isGolden && c.tier === 1 && c.profession === 'TANK' && !(c.bonds || []).includes('deputShip'))?.chessId;

/** The p_0 field of a solo ABYSS match at round 2 with two 助力 members (medics unless given) and a defender, 助力 at `layers`. */
function field(ruleset, ascension, layers, members = [VENDLA, PERFUMER]) {
  const h = makeMatch({ mode: 'solo', difficulty: 'ABYSS', seed: 7, ruleset, ascension }).start();
  h.toPrep(2);
  const m = h.m, ps = h.ps('p_0');
  for (const p of [...ps.board.values(), ...ps.hand.filter(Boolean)]) if (p.kind === 'chess') ps.returnCopies(p);
  ps.board.clear(); ps.hand.fill(null); ps.recompute();
  for (const id of [...members, TANK]) give(m, ps, id, 'board', legalTileFor(m, ps, id));
  ps.layers.deputShip = layers;
  ps.recompute();
  const spec = buildBattleSpec({ battleId: 'asc.deput', ...m._normalOpts(ps) });
  const b = createBattleFromSpec(spec, undefined, { recordEvents: false, quiet: true });
  m.dispose();
  return { spec, b };
}

/** Deploy, then hurt every operator and run until `until` holds or 40 s pass; the member heals seen (not regen). */
function run(b, until = () => false) {
  for (let i = 0; i < 30 * 5 && b.allyUnits.filter((u) => u.kind === 'op' && u.deployed).length < 3; i++) b.step();
  const ops = b.allyUnits.filter((u) => u.kind === 'op' && u.deployed && u.alive);
  assert.equal(ops.length, 3, 'the three operators on the field');
  for (const u of ops) u.hp = u.s.maxHp * 0.4;
  const heals = [];
  b.on('heal', (c) => { if (c.source && c.source.kind === 'op' && !c.opts?.regen) heals.push(c); });
  for (let i = 0; i < 30 * 40 && !until(heals); i++) b.step();
  return { ops, heals };
}

test('the rule: 30 layers, ASPD +(10 + 0.3 × layers) for 5 s; the battle flag only in a 临界 match', () => {
  assert.deepEqual({ ...ASCENSION_DEPUT }, { bond: 'deputShip', minLayers: 30, aspdBase: 10, aspdPerLayer: 0.3, duration: 5 });
  assert.equal(ascensionDeputAspd(29), 0);
  assert.ok(Math.abs(ascensionDeputAspd(30) - 19) < 1e-9);
  assert.ok(Math.abs(ascensionDeputAspd(100) - 40) < 1e-9);
  assert.deepEqual(simRuleFlags('ascension', 3), { ascension: 3, bossHitClamp: true });
  assert.deepEqual(simRuleFlags('classic', 3), {}, 'a step outside 临界 is no flag');
  assert.deepEqual(simRuleFlags('ascension', null), { bossHitClamp: true }, 'no step: only the preset\'s relaxed 限伤');
});

test('real match path: at 30 layers a 助力 member\'s heal gives every operator in its attack range the ASPD for 5 s', () => {
  assert.ok(TANK, 'a tier-1 defender outside 助力');
  const { spec, b } = field('ascension', 1, 30);
  assert.equal(spec.flags.ascension, 1, 'the spec carries the step');
  const p = b.players.find((x) => x.playerId === 'p_0');
  let checked = 0;
  const { ops, heals } = run(b, (hs) => {
    if (!hs.length || checked) return !!checked;
    // the first step with member heals: the kit's handler ran before this test's (registered at install)
    const s = hs[0].source;
    const rangeOf = (/** @type {any} */ x) => x.rangeKeySet ?? new Set(x.rangeKeys ?? []);
    const healers = [...new Set(hs.map((c) => c.source))];
    for (const u of b.allyUnits.filter((x) => x.kind === 'op' && x.deployed && x.alive)) {
      const buff = u.findBuff(KEY);
      if (bodyInRange(u, rangeOf(s))) {
        assert.ok(buff, `${u.defId} in ${s.defId}'s range has the ASPD`);
        assert.ok(Math.abs(buff.mods.aspd - 19) < 1e-9, `+19 at 30 layers (${buff.mods.aspd})`);
        assert.ok(buff.timeLeft > 4.9 && buff.timeLeft <= 5, `5 s (${buff.timeLeft} left)`);
        checked++;
      } else if (!healers.some((x) => bodyInRange(u, rangeOf(x)))) assert.equal(buff, null, `${u.defId} outside the healers' range has none`);
    }
    return true;
  });
  assert.ok(p, 'p_0 in the battle');
  assert.ok(heals.length > 0, 'a 助力 member healed');
  assert.ok(checked > 0, 'some operator in range');
  // a 生命回复 tick is no heal
  const member = heals[0].source;
  for (const u of ops) if (u.findBuff(KEY)) b.removeBuff(u, KEY);
  heal(b, member, ops[0], 10, { regen: true });
  assert.ok(ops.every((u) => !u.findBuff(KEY)), 'a regen tick gives none');
});

test('real match path: a 助力 member that is no healer gives it by attacking (docs/rules/sim.md 「임계 조력 2단계」)', () => {
  const { b } = field('ascension', 1, 30, [KJERA, CARNELIAN]);
  for (let i = 0; i < 30 * 5 && b.allyUnits.filter((u) => u.kind === 'op' && u.deployed).length < 3; i++) b.step();
  const ops = b.allyUnits.filter((u) => u.kind === 'op' && u.deployed && u.alive);
  assert.equal(ops.length, 3, 'the three operators on the field');
  const members = ops.filter((u) => u.defId === KJERA || u.defId === CARNELIAN);
  assert.equal(members.length, 2, 'the two casters');
  let heals = 0, checked = 0;
  /** @type {any} */ let first = null;
  b.on('heal', (c) => { if (members.includes(c.source) && !c.opts?.regen) heals++; });
  b.on('attack', (c) => { if (!first && members.includes(c.attacker)) first = c.attacker; });
  assert.ok(ops.every((u) => !u.findBuff(KEY)), 'none before a member acted');
  for (let i = 0; i < 30 * 90 && !first; i++) b.step();
  assert.ok(first, 'a caster attacked: without it this test checks nothing');
  assert.equal(heals, 0, 'no member healed');
  const keys = first.rangeKeySet ?? new Set(first.rangeKeys ?? []);
  for (const u of ops.filter((x) => x.alive && x.deployed)) {
    if (!bodyInRange(u, keys)) continue;
    const buff = u.findBuff(KEY);
    assert.ok(buff, `${u.defId} in ${first.defId}'s range has the ASPD after its attack — the 临界 助力 stage counts a member's attack (docs/rules/sim.md 「임계 조력 2단계」)`);
    assert.ok(Math.abs(buff.mods.aspd - 19) < 1e-9, `+19 at 30 layers (${buff.mods.aspd})`);
    checked++;
  }
  assert.ok(checked > 0, 'some operator in the caster\'s range (itself)');
});

test('below 30 layers, and in a classic match at any layers: no ASPD from an attack or a heal', () => {
  for (const [ruleset, ascension, layers] of [['ascension', 1, 29], [undefined, 1, 40]]) {
    const { spec, b } = field(ruleset, ascension, layers);
    assert.equal(spec.flags.ascension, ruleset ? 1 : undefined);
    let any = false;
    const { heals } = run(b, (hs) => { any ||= b.allyUnits.some((u) => u.findBuff(KEY)); return hs.length > 3; });
    assert.ok(heals.length > 0, `${ruleset ?? 'classic'} ${layers}: a member healed`);
    assert.ok(!any, `${ruleset ?? 'classic'} ${layers}: no ASPD`);
  }
});
