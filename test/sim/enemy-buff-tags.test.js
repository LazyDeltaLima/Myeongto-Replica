// test/sim/enemy-buff-tags.test.js — 2026-10-21 (docs/rules/fx.md 「적 상태의 버프 이펙트」): an enemy's sim status that stands
// for one of its client buffs names that buff in its status event (`fxTag` 'buff:<client buff keys>', sent as `fx`), so the
// render draws the enemy's own buff effect; and 重弩突袭者's 直击 picks its target with the client's uneven same-line
// offsets (AdvancedSelectorWithTrapSheltr `_checkOnTheSameLine`: X −0.5…0.5, Y −0.5…0.1 of its position minus the target's).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { makeBattle, chessRec } from '../helpers/battleHarness.js';
import * as enemiesMod from '../../server/sim/content/enemies.js';
import * as bossesMod from '../../server/sim/content/bosses.js';

const E = JSON.parse(fs.readFileSync(new URL('../../data/enemies.json', import.meta.url), 'utf8'));
const WALL = (id) => chessRec({ id, profession: 'TANK', stats: { atk: 0, maxHp: 1e7, def: 0, res: 0, blockCnt: 3 }, rangeGrid: [[0, 0]], skill: null });
const NOATK = () => ({ trait: { noAttack: true } });
function arena(o = {}) {
  return makeBattle({
    content: 'generic', extraContent: [enemiesMod, bossesMod], seed: 7, autoFinish: false, timeLimit: 600,
    defs: { chess: { t_wall: WALL('t_wall') } }, kits: { t_wall: NOATK }, enemies: [], ...o,
  });
}
const put = (h, key, pos) => h.spawn(key, { pos, routeIndex: 0, mods: { speedMul: 0 } });
const tagOf = (h, id, key) => h.eventsOf('status').find((x) => x[1] === id && x[2] === key && x[3] === 1)?.[5]?.fx ?? null;

test('leaders: the statuses standing for their client buffs name them (杰斯顿 狱警, 扎罗 first form, 鼠王 / 泥岩 barriers)', () => {
  const h = arena();
  h.step();
  const jakill = put(h, 'enemy_1516_jakill', [5, 8]);
  const wolf = put(h, 'enemy_1535_wlfmster', [6, 8]);
  const mouse = put(h, 'enemy_1509_mousek', [7, 8]);
  const rock = put(h, 'enemy_1511_mdrock', [8, 8]);
  h.run(0.2);
  assert.equal(tagOf(h, jakill.id, 'ab:warden'), 'buff:jakill_enhance#0');
  assert.equal(tagOf(h, wolf.id, 'ab:wolfGuard'), 'buff:enemy_wlfmster_reduce_damage');
  // a barrier of three client layers: one status per layer (docs/rules/sim.md 「리더 방벽 층 셋」)
  assert.deepEqual([1, 2, 3].map((i) => tagOf(h, mouse.id, `ab:sandDef[${i}]`)), ['buff:mousek_shield[a]', 'buff:mousek_shield[b]', 'buff:mousek_shield[c]']);
  assert.deepEqual([1, 2, 3].map((i) => tagOf(h, rock.id, `ab:rockPower[${i}]`)),
    ['buff:enemy_mdrock_s_2[shield_a]', 'buff:enemy_mdrock_s_2[shield_b]', 'buff:enemy_mdrock_s_2[shield_c]']);
});

test('a half-HP rage names its client toggle buff', () => {
  const h = arena();
  h.step();
  const e = put(h, 'enemy_1500_skulsr', [5, 8]);
  h.run(0.1);
  h.b.dealDamage(null, e, { amount: e.s.maxHp * 0.6, type: 'true' });
  h.run(0.2);
  assert.equal(tagOf(h, e.id, 'ab:lowhp'), 'buff:skulsr_t_1');
});

// 2026-10-23: “碎铳之簧”'s chase (the client's MoveToHunter mode) names that mode's Ability0 buff achunt_dog_silence — an
// IMMEDIATELY buff the render flashes once; 扎罗's 【远古威慑】 holds a status for its range effect from the knock-out on
test('“碎铳之簧” 追逐模式 names achunt_dog_silence; 扎罗 holds `ab:aweAura` from its knock-out, through the 重生', () => {
  const h = arena();
  h.step();
  put(h, 'enemy_9017_achunt_2', [5, 8]);
  const spring = put(h, 'enemy_9018_actrpa', [8, 8]);
  const wolf = put(h, 'enemy_1535_wlfmster', [8, 3]);
  h.run(0.2);
  assert.ok(!wolf.findBuff('ab:aweAura'), 'first form: none');
  h.b.kill(wolf, null);
  h.run(0.1);
  assert.ok(wolf.alive && wolf.form === 'reborn' && wolf.findBuff('ab:aweAura'), 'the 重生: on');
  h.run(25);
  assert.equal(tagOf(h, spring.id, 'boss:dash'), 'buff:achunt_dog_silence');
  h.run(20);   // Reborn.duration 40 s
  assert.ok(wolf.form === 'form2' && wolf.findBuff('ab:aweAura'), 'second form: still on');
  assert.equal(h.eventsOf('status').filter((x) => x[1] === wolf.id && x[2] === 'ab:aweAura' && x[3] === 1).length, 1);
});

test('the 逐火 ember\'s 无敌 over its 1 s born clip is a visible `…:inv` status (the render draws the enemy\'s INVINCIBLE buff effect)', () => {
  const h = arena();
  h.step();
  const e = put(h, 'enemy_1288_duskls', [5, 8]);
  h.run(0.1);
  h.b.dealDamage(null, e, { amount: e.s.maxHp * 2, type: 'true' });
  h.run(0.1);
  assert.ok(e.alive && e.form === 'fallen' && !e.findBuff('ab:ember:inv'), 'the 重生 before it: the warrior\'s fall, no effect of the ember');
  h.run(1);
  assert.ok(e.form === 'husk');
  assert.ok(h.eventsOf('status').some((x) => x[1] === e.id && x[2] === 'ab:ember:inv' && x[3] === 1));
  h.run(1.2);
  assert.ok(!e.findBuff('ab:ember:inv'), 'over after the born clip');
});

test('重弩突袭者 直击: a unit up to 0.5 above it is in line, one 0.4 below is not (client Y offsets −0.5…0.1)', () => {
  const s = E.enemy_1404_msnip.skills.find((x) => x.prefabKey === 'CrossAttack');
  const shotAt = (dy) => {
    const h = arena({ units: [{ chessId: 't_wall', row: 9, col: 4 }] });
    h.step();
    const e = put(h, 'enemy_1404_msnip', [9, 8]);
    e.y += dy;
    h.run(s.initCooldown + 0.3);
    return !!e.findBuff('ab:revealed');
  };
  assert.equal(shotAt(0), true, 'the same row');
  assert.equal(shotAt(-0.4), true, 'the unit 0.4 above it (its y − the unit\'s = −0.4)');
  assert.equal(shotAt(0.4), false, 'the unit 0.4 below it: out of line (until 2026-10-21 ±0.5 took it)');
  assert.equal(shotAt(0.05), true, 'within the 0.1');
});
