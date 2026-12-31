// A strike that finds none of its targets still makes the spell's own sound (ON) and cast effects (docs/rules/sim.md
// 「일반 공격 타이밍」 「대상 없는 타격의 소리와 이펙트」): `AbilityStandard.OnSpellStart` runs OnEvent(ON_SPELL_ON) and
// DoEmitAudioSignalForSpellOn before it looks at a target — an 'atk' event with no target (server/sim/ai.js emptySpell).
// Run: node --test test/sim/empty-strike.test.js

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { makeBattle, enemyRec, chessRec, checkInvariants } from '../helpers/battleHarness.js';
import { AudioManager } from '../../public/js/audio.js';

const RULE = 'docs/rules/sim.md 「일반 공격 타이밍」 「대상 없는 타격의 소리와 이펙트」';
const HIT = 0.4;
const wall = (id) => chessRec({ id, stats: { maxHp: 1e9, atk: 0, def: 0 }, skill: null });
const clip = (sel, noT) => ({ clip: 'Attack', dur: 1, hit: HIT, max: 1, ...(sel ? { sel } : null), ...(noT ? { noT } : null) });
const emptyAtks = (h, u) => h.eventsOf('atk').filter((e) => e[1] === u.id && e[2] == null);

/** An operator whose one target dies mid-swing. */
function opStrike(sel, noT) {
  const op = { ...chessRec({ id: 't_op', stats: { atk: 100, bat: 2 }, skill: null, rangeGrid: [[0, 0], [0, 1]] }), attackAnim: { base: clip(sel, noT), skills: [] } };
  const h = makeBattle({ defs: { chess: { t_op: op }, enemies: { e: enemyRec({ key: 'e', hp: 1e9, speed: 0 }) } },
    units: [{ chessId: 't_op', row: 10, col: 4 }], enemies: [{ key: 'e', pos: [10, 5] }], content: 'none', autoFinish: false, timeLimit: 60, hooks: ['attack'], captureNoisy: true });
  h.step();
  const u = h.unit('t_op');
  h.b.dealDamage(null, u.swing.targets[0], { amount: 1e10, type: 'true' });
  h.run(HIT + 0.2);
  return { h, u };
}

/** A ranged enemy whose one target leaves mid-swing; `palsy` stacks on it. */
function enemyStrike(sel, noT, palsy = 0) {
  const rec = { ...enemyRec({ key: 'enemy_sw', hp: 1e9, atk: 100, bat: 2, speed: 0, range: 3 }), attackAnim: clip(sel, noT) };
  const h = makeBattle({ defs: { chess: { t_wall: wall('t_wall') }, enemies: { enemy_sw: rec } }, units: [{ chessId: 't_wall', row: 10, col: 7 }],
    enemies: [{ key: 'enemy_sw', pos: [10, 9] }], content: 'none', autoFinish: false, timeLimit: 60, hooks: ['attack', 'enemyAttackStart', 'palsyTrigger'], captureNoisy: true });
  h.step();
  const e = h.enemy('enemy_sw');
  if (palsy) h.b.applyStatus(e, 'palsy', { stacks: palsy });
  h.b.retreat(e.swing.targets[0], { reason: 'retreat', permanent: true });
  h.run(HIT + 0.2);
  return { h, e };
}

for (const [who, strike] of [['operator', opStrike], ['enemy', enemyStrike]]) {
  test(`${who}: a strike with its targets gone sends its spell, whiff or TARGET_DEAD; one that selects again and finds nobody does not`, () => {
    for (const [sel, noT, n, attacks] of [[0, 0, 1, 0], [0, 1, 1, 1], [1, 1, 1, 1], [1, 0, 0, 0]]) {
      const { h, u, e } = strike(sel, noT);
      const by = u ?? e;
      assert.equal(emptyAtks(h, by).length, n, `sel ${sel} noT ${noT}: ${n} 'atk' without a target (ai.js emptySpell; ${RULE})`);
      assert.equal(h.hooksOf('attack').filter((c) => c.attacker === by).length, attacks, `sel ${sel} noT ${noT}: attacks made`);
      if (e && n) assert.equal(emptyAtks(h, by)[0][3], h.eventsOf('swing').find((x) => x[1] === e.id)[3], 'the kind its swing showed');
      checkInvariants(h.b);
      assert.equal(h.b.errors.length, 0, JSON.stringify(h.b.errors[0]));
    }
  });
}

test('enemy: 麻痹 stops the spell before it looks at a target (Enemy.CanDoAbilitySpellOn): a stack used, no spell, no cooldown back', () => {
  const { h, e } = enemyStrike(0, 0, 3);
  assert.equal(h.hooksOf('enemyAttackStart').length, 1, 'Entity.OnBeforeAbilitySpellOn comes before the targets');
  assert.equal(h.hooksOf('palsyTrigger').length, 1, RULE);
  assert.equal(emptyAtks(h, e).length, 0);
  assert.ok(e.atkCd > 1, `the cooldown runs on (${e.atkCd})`);
});

test('sound: an \'atk\' with no target sounds the attack\'s ON, not its HIT nor its projectile\'s BORN', () => {
  const manifest = JSON.parse(readFileSync(new URL('../../data/assets.json', import.meta.url), 'utf8'));
  const stem = (u) => u.split('/').pop();
  const heard = (def, tgt) => {
    const a = new AudioManager({ win: null, getManifest: () => manifest, random: () => 0 });
    a.ctx = { currentTime: 0 };
    a.voice = () => false;
    const out = [];
    a._play = (url) => { out.push(stem(url)); };
    a.setFieldUnits([{ id: 1, kind: 'op', side: 'ally', spine: def }, { id: 2, kind: 'enemy', side: 'enemy', spine: 'enemy_1007_slime' }]);
    a.handleBattleEvents([['atk', 1, tgt, 'arrow', null, null, null, null, null, null]]);
    return out;
  };
  const cues = (def, f) => manifest.audio.sfx.units[def].cues.filter((c) => c.at === 'a' && f(c)).map((c) => stem(c.u));
  // 格雷伊: an ON bank and an ability HIT as it shoots (`h`)
  const [on] = cues('char_253_greyy', (c) => !c.h), [hit] = cues('char_253_greyy', (c) => c.h);
  assert.ok(on && hit);
  assert.ok(heard('char_253_greyy', 2).includes(hit));
  assert.ok(heard('char_253_greyy', null).includes(on), 'the ON (public/js/audio.js \'atk\')');
  assert.ok(!heard('char_253_greyy', null).includes(hit), 'no HIT without a target');
  // 蕾缪安: her attack's one sound as it leaves is its projectile's BORN (`o`: tools/assets/skill-mode-sfx.mjs projCues)
  const [born] = cues('char_4193_lemuen', (c) => c.o);
  assert.ok(born && heard('char_4193_lemuen', 2).includes(born));
  assert.ok(!heard('char_4193_lemuen', null).includes(born), 'no projectile, no BORN');
});
