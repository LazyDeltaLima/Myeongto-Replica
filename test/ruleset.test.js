// test/ruleset.test.js — 규칙 모드 (shared/ruleset.js): the option table's invariants (classic = every official value, casual
// = every casual value), preset resolution, the matchmaking key and the battle spec flags; the custom preset's settings
// (sanitizeCustom, the options read from them, customDiffs), its round plan and curves (maintainer decisions 2026-10-18).
import { test, describe } from 'node:test';
import { readFileSync } from 'node:fs';
import assert from 'node:assert/strict';

import {
  RULE_OPTIONS, RULE_PRESETS, QUEUE_PRESETS, DEFAULT_PRESET, PRESET_LABELS, isRulePreset, isQueuePreset, resolveRuleset, rulesetKey,
  simRuleFlags, sanitizeCustom, optionsOfCustom, customDiffs, sameRuleset, rulesetWire, customRoundPlan, customEnemyRows, withCustomRound, enemySupplyBuff,
  customPrepSeconds, keepUnbanned, customPoolCount, seasonOfficialOptions,
  CUSTOM_OFFICIAL, CUSTOM_CASUAL, CUSTOM_LIMITS, CUSTOM_VERSION,
} from '../shared/ruleset.js';

const config = JSON.parse(readFileSync(new URL('../data/config.json', import.meta.url), 'utf8'));

test('every option has an official and a casual boolean, a scope and a label; sim options name their flag', () => {
  assert.ok(Object.keys(RULE_OPTIONS).length > 0);
  for (const [k, o] of Object.entries(RULE_OPTIONS)) {
    assert.equal(typeof o.official, 'boolean', k);
    assert.equal(typeof o.casual, 'boolean', k);
    assert.ok(['ui', 'match', 'sim'].includes(o.scope), k);
    assert.ok(typeof o.label === 'string' && o.label.length > 0, k);
    if (o.scope === 'sim') assert.ok(typeof o.flag === 'string' && o.flag.length > 0, k);
    assert.ok(Object.isFrozen(o), k);
  }
});

test('classic is every official value, casual every casual value; both list every option', () => {
  const classic = resolveRuleset('classic');
  const casual = resolveRuleset('casual');
  for (const [k, o] of Object.entries(RULE_OPTIONS)) {
    assert.equal(classic.options[k], o.official, `classic.${k}`);
    assert.equal(casual.options[k], o.casual, `casual.${k}`);
  }
  assert.deepEqual(Object.keys(classic.options).sort(), Object.keys(RULE_OPTIONS).sort());
  assert.deepEqual(Object.keys(casual.options).sort(), Object.keys(RULE_OPTIONS).sort());
});

test('the casual preset turns on the maintainer-chosen conveniences and relaxes 限伤 to a clamp (maintainer decision 2026-10-15)', () => {
  const { options } = resolveRuleset('casual');
  assert.equal(options.battlefieldInfo, true);
  assert.equal(options.infoReroll, true);
  assert.equal(options.bossRoutePreview, true);
  assert.equal(options.bossHitClamp, true);
  const c = resolveRuleset('classic').options;
  assert.deepEqual([c.battlefieldInfo, c.infoReroll, c.bossRoutePreview, c.bossHitClamp], [false, false, false, false]);
});

test('飞升 plays the classic options with the relaxed 限伤 (maintainer decisions 2026-12-21, 2026-12-23)', () => {
  assert.deepEqual({ ...resolveRuleset('ascension').options },
    { battlefieldInfo: false, infoReroll: false, bossRoutePreview: false, bossHitClamp: true });
  assert.deepEqual(simRuleFlags('ascension', 3), { ascension: 3, bossHitClamp: true });
  assert.deepEqual(simRuleFlags('classic', 3), {}, 'a step under another preset is nothing');
});

test('presets: menu order, labels, default classic; anything unknown resolves to the default; results are shared frozen objects', () => {
  assert.deepEqual([...RULE_PRESETS], ['classic', 'casual', 'custom']);
  assert.deepEqual([...QUEUE_PRESETS], ['classic', 'casual'], 'custom never queues (maintainer decision 2026-10-18)');
  assert.equal(DEFAULT_PRESET, 'classic');
  for (const p of RULE_PRESETS) assert.ok(PRESET_LABELS[p], p);
  assert.equal(isRulePreset('casual'), true);
  assert.equal(isRulePreset('custom'), true);
  assert.equal(isQueuePreset('custom'), false);
  for (const bad of [undefined, null, '', 'zany', 'CASUAL', 1, {}, []]) {
    assert.equal(isRulePreset(bad), false, JSON.stringify(bad));
    assert.equal(resolveRuleset(bad).preset, 'classic', JSON.stringify(bad));
  }
  assert.equal(resolveRuleset({ preset: 'casual' }), resolveRuleset('casual'));
  assert.equal(resolveRuleset(resolveRuleset('casual')), resolveRuleset('casual'));
  assert.ok(Object.isFrozen(resolveRuleset('casual')) && Object.isFrozen(resolveRuleset('casual').options));
});

test('matchmaking key = the preset; sim flags only where a preset leaves the official value', () => {
  assert.equal(rulesetKey('casual'), 'casual');
  assert.equal(rulesetKey(null), 'classic');
  assert.deepEqual(simRuleFlags('classic'), {}, 'a classic battle spec is unchanged');
  assert.deepEqual(simRuleFlags(null), {});
  assert.deepEqual(simRuleFlags('casual'), { bossHitClamp: true });
});

test('the switch tooltip: one line per preset without a colon inside, then the 限伤 footnote with BOSS_HIT_LIMIT', async () => {
  const { rulesetTips } = await import('../public/js/ui/ruleset.js');
  const { BOSS_HIT_LIMIT } = await import('../shared/constants.js');
  const lines = rulesetTips(RULE_PRESETS).split('\n');
  assert.equal(lines.length, RULE_PRESETS.length + 1);
  assert.equal(lines[0], '【经典】与官方规则相同');
  assert.equal(lines[1], '【休闲】使用战场信息、重新抽取、移动型领袖路线预览、领袖限伤放宽');
  assert.equal(lines[2], '【自定义】由创建者逐项设置，不能用于同盟匹配');
  for (const l of lines) assert.ok(!/[:：]/.test(l), `no colon in ${l}`);
  assert.ok(lines[3].startsWith('※ 领袖限伤放宽，') && lines[3].includes(BOSS_HIT_LIMIT.toLocaleString('en-US')), lines[3]);
  assert.equal(rulesetTips(QUEUE_PRESETS).split('\n').length, QUEUE_PRESETS.length + 1, 'the stats / queue lists name their presets only');
  const asc = rulesetTips(['classic', 'ascension', 'custom']).split('\n');
  assert.equal(asc.length, 4, '飞升 relaxes 限伤: the footnote stays');
  assert.equal(asc[1], '【飞升】终极模拟上逐级增强敌方（A1–A10），通关后解锁下一级；使用领袖限伤放宽');
  assert.ok(asc[3].startsWith('※ 领袖限伤放宽，'), asc[3]);
  for (const l of asc) assert.ok(!/[:：]/.test(l), `no colon in ${l}`);
});

test("规程's briefing shows the battlefield in every mode (its official stage-info view has the map preview); 盟约 keeps it 休闲", async () => {
  assert.deepEqual({ ...seasonOfficialOptions('act3autochess') }, { battlefieldInfo: true });
  assert.deepEqual({ ...seasonOfficialOptions('act2autochess') }, {});
  assert.deepEqual({ ...seasonOfficialOptions(null) }, {}, 'no season = the default');
  const { rulesetTips } = await import('../public/js/ui/ruleset.js');
  const lines = rulesetTips(QUEUE_PRESETS, 'act3autochess').split('\n');
  assert.equal(lines[0], '【经典】与官方规则相同');
  assert.equal(lines[1], '【休闲】使用重新抽取、移动型领袖路线预览、领袖限伤放宽', 'the battlefield is no 休闲 extra in 规程');
  assert.equal(rulesetTips(QUEUE_PRESETS, 'act2autochess').split('\n')[1], '【休闲】使用战场信息、重新抽取、移动型领袖路线预览、领袖限伤放宽');
  const brief = readFileSync(new URL('../public/js/screens/briefing.js', import.meta.url), 'utf8');
  assert.match(brief, /const rules = \{ \.\.\.resolveRuleset\(pub\.ruleset\)\.options, \.\.\.seasonOfficialOptions\(season\) \};/);
  assert.match(brief, /const season = useStore\(\(s\) => s\.room\?\.season \?\? null\);/);
});

test('queueCountOf: a queue-count table\'s count of one ruleset and difficulty (0 when absent)', async () => {
  const { queueCountOf } = await import('../public/js/ui/ruleset.js');
  const counts = { casual: { NORMAL: 2 }, classic: { NORMAL: 1 } };
  assert.equal(queueCountOf(counts, 'casual', 'NORMAL'), 2);
  assert.equal(queueCountOf(counts, 'classic', 'HARD'), 0);
  assert.equal(queueCountOf(null, 'classic', 'NORMAL'), 0);
});

test('custom settings: every field at its official value by default; numbers clamped and rounded, unknown values and keys dropped, lists sorted', () => {
  const none = sanitizeCustom(null);
  assert.deepEqual(none, CUSTOM_OFFICIAL);
  assert.equal(none.v, CUSTOM_VERSION);
  const c = sanitizeCustom({
    v: 99, extra: 1,
    bonds: { banCore: 9, banAddon: -2.4, noLayerCap: 'yes', pick: { yanShip: 'ban', raidShip: 'allow', bad: 'maybe', 'x y': 'ban' } },
    enemies: { hp: 5000, atk: 1, stepHp: 130, curve: 'gentle', base: 'EXTREME', rounds: {
      0: { fx: 'aceffect_enemy_3' }, 22: { fx: 'aceffect_enemy_3' }, '05': { fx: 'aceffect_enemy_3' }, x: {},
      12: { fx: 'bad id!', sp: 'gamble', w: { bounty: 5 } },
      11: { sp: 'random', w: { bounty: 150, supply: -3, shop: 4.4, tactic: 'x' }, junk: 1 },
      9: { fx: '', sp: 'shop', w: { bounty: 1, shop: 1 } }, 3: { w: { bounty: 0, supply: 7, shop: 0, tactic: 0 } },
    } },
    leaders: { hp: 250 },
    bosses: { ban: ['boss_5', 'boss_1', 'boss_5', 7, ''], hitMode: 'none', hitLimit: 1 },
    stages: { info: true, ban: ['b', 'a'] },
    flow: { rounds: 99, prep: 'x2', prepSec: 5, lpShared: true },
    pool: { chess: 2000, items: 44.6, extra: 1 },
  });
  assert.equal(c.v, CUSTOM_VERSION);
  assert.equal('extra' in c, false);
  assert.equal(c.bonds.banCore, CUSTOM_LIMITS.banCore[1]);
  assert.equal(c.bonds.banAddon, 0);
  assert.equal(c.bonds.noLayerCap, false);
  assert.deepEqual({ ...c.bonds.pick }, { raidShip: 'allow', yanShip: 'ban' });
  assert.deepEqual(Object.keys(c.bonds.pick), ['raidShip', 'yanShip'], 'sorted keys');
  // the former percents, steps and curve read as the official order (maintainer decision 2026-12-04); round keys
  // 1–21, a 随机 round's weights clamped, fewer than two above 0 = the default (maintainer decision 2026-12-07)
  assert.deepEqual(c.enemies, { base: null, rounds: {
    9: { fx: '', sp: 'shop' }, 11: { sp: 'random', w: { bounty: 100, supply: 0, shop: 4, tactic: 0 } },
  } });
  assert.deepEqual(Object.keys(c.enemies.rounds), ['9', '11']);
  assert.equal(sanitizeCustom({ enemies: { base: 'ABYSS' } }).enemies.base, 'ABYSS');
  assert.equal(c.leaders.hp, 250);
  assert.deepEqual([...c.bosses.ban], ['boss_1', 'boss_5']);
  assert.equal(c.bosses.hitMode, 'none');
  assert.equal(c.bosses.hitLimit, CUSTOM_LIMITS.hitLimit[0]);
  assert.deepEqual([...c.stages.ban], ['a', 'b']);
  assert.deepEqual([c.flow.rounds, c.flow.prep, c.flow.prepSec, c.flow.lpShared], [20, 'x2', 30, true]);
  assert.deepEqual({ ...c.pool }, { chess: 1000, items: 45 });
  assert.ok(Object.isFrozen(c) && Object.isFrozen(c.bonds.pick) && Object.isFrozen(c.bosses.ban));
  assert.deepEqual(sanitizeCustom(JSON.parse(JSON.stringify(c))), c, 'idempotent');
});

test('custom ruleset: options read from the settings; casual settings give the casual options; sim flags only for what differs', () => {
  const off = resolveRuleset({ preset: 'custom' });
  assert.equal(off.preset, 'custom');
  assert.deepEqual({ ...off.options }, { ...resolveRuleset('classic').options });
  assert.deepEqual(simRuleFlags(off), {});
  const cas = resolveRuleset({ preset: 'custom', custom: CUSTOM_CASUAL });
  assert.deepEqual({ ...cas.options }, { ...resolveRuleset('casual').options });
  assert.deepEqual(simRuleFlags(cas), { bossHitClamp: true });
  assert.deepEqual(simRuleFlags({ preset: 'custom', custom: { bosses: { hitMode: 'none', hitLimit: 500000 } } }), { bossHitLimit: 0 }, 'no limit: 0, not a clamp');
  assert.deepEqual(simRuleFlags({ preset: 'custom', custom: { bosses: { hitLimit: 500000 } } }), { bossHitLimit: 500000 }, 'another value, still cancelled');
  assert.deepEqual(simRuleFlags({ preset: 'custom', custom: { bosses: { hitMode: 'clamp', hitLimit: 1e6 } } }), { bossHitClamp: true, bossHitLimit: 1e6 });
  assert.deepEqual(simRuleFlags({ preset: 'custom', custom: { bosses: { hitMode: 'clamp', hitLimit: 300000 } } }), { bossHitClamp: true }, 'the official value: no flag');
  assert.deepEqual(simRuleFlags({ preset: 'custom', custom: { bonds: { noLayerCap: true } } }), { noLayerCap: true });
  assert.deepEqual(simRuleFlags({ preset: 'custom', custom: { enemies: { hp: 500 }, leaders: { atk: 20 } } }), {}, 'the stats travel as spawn mods, not flags');
  assert.deepEqual({ ...optionsOfCustom(sanitizeCustom({ flow: { routePreview: true } })) },
    { battlefieldInfo: false, infoReroll: false, bossRoutePreview: true, bossHitClamp: false });
  assert.equal(rulesetKey(cas), 'custom');
  assert.equal(resolveRuleset(cas), cas, 'a resolved custom ruleset comes back as it is');
  assert.ok(Object.isFrozen(cas) && Object.isFrozen(cas.custom));
});

test('sameRuleset / rulesetWire: custom rulesets compare by their sanitized settings; the wire form round-trips', () => {
  const a = resolveRuleset({ preset: 'custom', custom: { enemies: { hp: 1500 }, stages: { ban: ['b', 'a'] } } });
  const b = resolveRuleset({ preset: 'custom', custom: { stages: { ban: ['a', 'b', 'a'] }, enemies: { hp: 1000 } } });
  assert.equal(sameRuleset(a, b), true);
  assert.equal(sameRuleset(a, { preset: 'custom', custom: { enemies: { hp: 900 } } }), false);
  assert.equal(sameRuleset('casual', { preset: 'casual' }), true);
  assert.equal(sameRuleset('casual', 'classic'), false);
  assert.equal(sameRuleset({ preset: 'custom' }, 'classic'), false, 'custom at official values is still custom');
  assert.deepEqual(rulesetWire('casual'), { preset: 'casual' });
  const w = JSON.parse(JSON.stringify(rulesetWire(a)));
  assert.equal(sameRuleset(resolveRuleset(w), a), true);
});

test('customDiffs: one path per differing setting (one per bond, leader and stage); a difficulty default given explicitly is none', () => {
  assert.deepEqual(customDiffs(null), []);
  assert.deepEqual(customDiffs(CUSTOM_CASUAL), ['bosses.hitMode', 'stages.info', 'stages.reroll', 'flow.routePreview']);
  const d = customDiffs({ bonds: { banCore: 3, pick: { yanShip: 'ban', sargonShip: 'allow' } }, enemies: { base: 'HARD', rounds: { 6: { sp: 'random', w: { shop: 1, tactic: 2 } } } }, leaders: { res: 50 },
    bosses: { ban: ['boss_5'], hitLimit: 500000 }, stages: { ban: ['m1', 'm2'] }, flow: { rounds: 14, prep: 'x2', lpCapOff: true } },
  { bans: { core: 3, addon: 4 }, rounds: 14 });
  assert.deepEqual(d, ['bonds.pick.sargonShip', 'bonds.pick.yanShip', 'enemies.base', 'enemies.rounds.6.sp', 'enemies.rounds.6.w', 'leaders.res', 'bosses.ban.boss_5', 'bosses.hitLimit',
    'stages.ban.m1', 'stages.ban.m2', 'flow.prep', 'flow.lpCapOff']);
  assert.deepEqual(customDiffs({ bonds: { banCore: 3 }, flow: { rounds: 14 } }), ['bonds.banCore', 'flow.rounds'], 'no base: explicit is a difference');
  assert.deepEqual(customDiffs({ bosses: { hitMode: 'none', hitLimit: 500000 } }), ['bosses.hitMode'], 'no limit: its value does not count');
  assert.deepEqual(customDiffs({ pool: { chess: 150, items: 100 } }), ['pool.chess']);
  assert.deepEqual(customDiffs({ enemies: { base: 'HARD' } }, { difficulty: 'HARD' }), [], "the room's own difficulty as the base");
});

test('customPoolCount: the official count × percent, rounded, at least 1 while the count is above 0; 100 % or none is the count', () => {
  assert.deepEqual([customPoolCount(24, 150), customPoolCount(24, 50), customPoolCount(5, 10), customPoolCount(5, 1000)], [36, 12, 1, 50]);
  assert.deepEqual([customPoolCount(7, 100), customPoolCount(7, undefined), customPoolCount(0, 300)], [7, 7, 0]);
});

describe('custom round plan and curves', () => {
  const mode = (id) => config.modes[id];
  test('the official count is the official rounds; the final assault is last, the 机变 rounds keep their kind', () => {
    const p = customRoundPlan(mode('mode_multi_hard'), null);
    assert.deepEqual(p.rounds.map((r) => r.src), Array.from({ length: 14 }, (_, i) => i + 1));
    assert.deepEqual(p.rounds.filter((r) => r.kind === 'sp').map((r) => r.src), [3, 9, 11]);
    assert.equal(p.rounds.at(-1).kind, 'boss');
    assert.equal(p.hidden.src, 15);
    assert.equal(customRoundPlan(mode('mode_multi_funny'), null).hidden, null, '标准 has no hidden core');
  });
  test('fewer rounds drop normal rounds from the middle, those with stats another kept round has first; round 1, 机变 and the final assault stay', () => {
    const p = customRoundPlan(mode('mode_multi_hard'), 10);
    assert.equal(p.rounds.length, 10);
    assert.deepEqual(p.rounds.map((r) => r.src), [1, 2, 3, 4, 9, 10, 11, 12, 13, 14]);
    const six = customRoundPlan(mode('mode_multi_hard'), 6).rounds;
    assert.equal(six.length, 6);
    for (const keep of [1, 3, 9, 11, 14]) assert.ok(six.some((r) => r.src === keep), `keeps ${keep}`);
    assert.equal(customRoundPlan(mode('mode_single_funny'), 6).rounds.length, 6);
  });
  test('more rounds cycle the three late waves before the final assault, each adding the effect of the round it repeats', () => {
    const p = customRoundPlan(mode('mode_multi_hard'), 18);
    assert.equal(p.rounds.length, 18);
    assert.deepEqual(p.rounds.slice(13).map((r) => `${r.src}${r.kind[0]}`), ['11e', '12e', '13e', '11e', '14b']);
    assert.deepEqual(p.rounds.slice(12).map((r) => r.fx), [[13], [11], [12], [13], [11], [14]]);
    assert.deepEqual(p.hidden, { src: 15, fx: [15] });
    // fewer rounds: a kept round adds the effects of the rounds dropped before it
    const ten = customRoundPlan(mode('mode_multi_hard'), 10).rounds;
    assert.deepEqual(ten.map((r) => r.fx.join('+')), ['1', '2', '3', '4', '5+6+7+8+9', '10', '11', '12', '13', '14']);
  });
  test('customEnemyRows: an untouched plan plays the config.json rows to the last digit; the added rounds rise on by their effects', () => {
    const effects = JSON.parse(readFileSync(new URL('../data/effects.json', import.meta.url), 'utf8'));
    for (const id of Object.keys(config.modes)) {
      const m = mode(id);
      if (!m.enemyScale?.[1]) continue;
      for (const n of [null, 8]) {
        const plan = customRoundPlan(m, n);
        const rows = customEnemyRows(m, config.modes, effects, null, plan);
        rows.rounds.forEach((r, i) => {
          const o = m.enemyScale[plan.rounds[i].src];
          assert.deepEqual([r.hp, r.atk, r.speed, r.supplyHp, r.aspdAdd], [o.hp, o.atk, o.speed, o.supplyHp ?? 1, o.aspdAdd ?? 0], `${id} ${n} R${i + 1}`);
        });
      }
    }
    const m = mode('mode_multi_abyss');
    const rows = customEnemyRows(m, config.modes, effects, null, customRoundPlan(m, 16)).rounds;
    assert.ok(rows[13].hp > m.enemyScale[13].hp && rows[15].hp > m.enemyScale[14].hp);
  });
  test('withCustomRound: a value equal to the default is never stored; weights only beside 随机 or none', () => {
    const dflt = { fx: 'aceffect_enemy_3', sp: 'random', w: { bounty: 14, supply: 0, shop: 4, tactic: 4 } };
    let r = withCustomRound({}, 11, { fx: 'aceffect_enemy_3', sp: 'random', w: { bounty: 14, supply: 0, shop: 4, tactic: 4 } }, dflt);
    assert.deepEqual(r, {}, 'all defaults: nothing stored');
    r = withCustomRound(r, 11, { w: { bounty: 8, supply: 4, shop: 4, tactic: 4 } }, dflt);
    assert.deepEqual(r, { 11: { w: { bounty: 8, supply: 4, shop: 4, tactic: 4 } } });
    r = withCustomRound(r, 11, { sp: 'shop' }, dflt);
    assert.deepEqual(r, { 11: { sp: 'shop' } }, 'a fixed family drops the weights');
    r = withCustomRound(r, 11, { sp: undefined }, dflt);
    assert.deepEqual(r, {}, 'reverted: the round goes');
  });
  test('enemySupplyBuff: a max_hp buff is a 补给线 share when it leaves out the 补给线II list', () => {
    const fx = (list, bb = { max_hp: 1.2 }) => ({ key: 'enemy_attribute_mul', bb, bbStr: { enemy_exclude: list } });
    const effects = { aceffect_enemy_2_2: { effectType: 'ENEMY', buffs: [fx('a|h1|h2')] } };
    const isSupply = enemySupplyBuff(effects);
    assert.equal(isSupply(fx('h2|a|h1')), true);
    assert.equal(isSupply(fx('a')), false, 'an HP-only buff the hit-count enemies take');
    assert.equal(isSupply(fx('a|h1|h2|h9')), true, "another season's 补给线 (a borrowed effect) lists its own 器物 too");
    assert.equal(enemySupplyBuff({})(fx('a')), true, 'without 补给线II: every HP-only buff');
    assert.equal(enemySupplyBuff({})(fx('a', { atk: 1.1, max_hp: 1.2 })), false);
  });
});

test('customPrepSeconds: the official prep × the setting (rounded) or the fixed seconds; untimed stays untimed', () => {
  assert.equal(customPrepSeconds({ prep: 'official', prepSec: 90 }, 65), 65);
  assert.equal(customPrepSeconds({ prep: 'x1.5', prepSec: 90 }, 65), 98);
  assert.equal(customPrepSeconds({ prep: 'x2', prepSec: 90 }, 65), 130);
  assert.equal(customPrepSeconds({ prep: 'fixed', prepSec: 45 }, 195), 45);
  assert.equal(customPrepSeconds({ prep: 'fixed', prepSec: 45 }, null), null);
});

test('keepUnbanned: the bans leave one at least (all banned = the official list)', () => {
  const list = [['a', 1], ['b', 2], ['c', 3]];
  assert.deepEqual(keepUnbanned(list, ([id]) => id, ['a', 'c']), [['b', 2]]);
  assert.equal(keepUnbanned(list, ([id]) => id, ['a', 'b', 'c']), list);
  assert.equal(keepUnbanned(list, ([id]) => id, []), list);
});

// ---- 干员 tab: ops.pick (maintainer decision 2026-12-18) -------------------------------------------------------------

test('ops.pick: kept as ban / allow by charId (the rest dropped), one diff per operator, version 3', async () => {
  const { sanitizeCustom: san, customDiffs: diffs, CUSTOM_VERSION: V, CUSTOM_LIMITS: L } = await import('../shared/ruleset.js');
  const c = san({ ops: { pick: { char_1050_chen3: 'ban', char_498_inside: 'allow', char_x: 'maybe', 'a b': 'ban' } } });
  assert.deepEqual({ ...c.ops.pick }, { char_1050_chen3: 'ban', char_498_inside: 'allow' });
  assert.equal(c.v, V);
  assert.equal(V, 3);
  assert.deepEqual(diffs(c).filter((d) => d.startsWith('ops.')), ['ops.pick.char_1050_chen3', 'ops.pick.char_498_inside']);
  assert.deepEqual({ ...san({}).ops.pick }, {});
  const many = Object.fromEntries(Array.from({ length: L.ops + 20 }, (_, i) => [`char_${String(i).padStart(4, '0')}`, 'ban']));
  assert.equal(Object.keys(san({ ops: { pick: many } }).ops.pick).length, L.ops);
});

test('customOperators: the shop operators (GameData.visibleChess) by tier, then the 自选 picks, each charId once', async () => {
  const { customOperators, isShopChess } = await import('../shared/ruleset.js');
  const { GameData } = await import('../server/match/gamedata.js');
  const { getData } = await import('../server/data.js');
  const data = getData();
  const ops = customOperators(data.chess, data.backups);
  const gd = new GameData(data, 'mode_multi_hard');
  const shop = ops.filter((o) => o.tier != null);
  assert.deepEqual(shop.map((o) => o.charId).sort(), gd.visibleChess.map((id) => gd.chess(id).charId).sort());
  assert.deepEqual(shop.map((o) => o.tier), shop.map((o) => o.tier).sort((a, b) => a - b));
  assert.deepEqual(ops.filter((o) => o.tier == null).map((o) => o.charId), Object.keys(data.backups.diy.operators));
  assert.equal(new Set(ops.map((o) => o.charId)).size, ops.length);
  assert.ok(!isShopChess({ ...data.chess.chess_char_1_01_a, isGolden: true }) && isShopChess(data.chess.chess_char_1_01_a));
});

test('customOperators: every operator of every season draws an avatar in the 干员 tab (its own assets.avatar first)', async () => {
  // docs/rules/ui.md 「커스텀 규칙」: an operator whose art is filed under another id than its charId (阿米娅
  // char_002_amiya draws char_1037_amiya3) lost its icon when the tab looked the avatar up by charId alone
  const { customOperators } = await import('../shared/ruleset.js');
  const { chessAvatarUrl } = await import('../public/js/ui/assetUrls.js');
  const { SEASONS } = await import('../shared/seasons.js');
  const { getData } = await import('../server/data.js');
  const manifest = JSON.parse(readFileSync(new URL('../data/assets.json', import.meta.url), 'utf8'));
  const missing = [];
  let amiya = 0;
  for (const season of Object.keys(SEASONS)) {
    const data = getData({ season });
    for (const o of customOperators(data.chess, data.backups)) {
      const url = chessAvatarUrl(manifest, { charId: o.charId, assets: o.avatar ? { avatar: o.avatar } : undefined });
      if (!url) missing.push(`${season} ${o.charId}`);
      if (o.charId === 'char_002_amiya') { amiya++; assert.ok(url, '阿米娅 draws its assets.avatar (char_1037_amiya3)'); }
    }
  }
  assert.ok(amiya > 0, 'the sweep reached 阿米娅 (char_002_amiya), whose art is not filed under its charId');
  assert.deepEqual(missing, [], 'operators with no avatar in the custom rules 干员 tab: customOperators must carry the record\'s assets.avatar (docs/rules/ui.md 「커스텀 규칙」)');
});

test('fitCustomToSeason drops the operators the season does not have', async () => {
  const { fitCustomToSeason } = await import('../shared/seasonBorrow.js');
  const { getData } = await import('../server/data.js');
  const data = getData();
  const { rules, dropped } = fitCustomToSeason({ ops: { pick: { char_1050_chen3: 'ban', char_9999_none: 'allow' } } }, data, []);
  assert.deepEqual({ ...rules.ops.pick }, { char_1050_chen3: 'ban' });
  assert.equal(dropped, 1);
});

test('operatorOff: the ruleset\'s setting first (ban / allow), else the bonds (bondsOff)', async () => {
  const { operatorOff } = await import('../shared/seasons.js');
  const off = new Set(['a']);
  const pick = { x: 'ban', y: 'allow' };
  assert.equal(operatorOff('x', ['b'], new Set(), { pick }), true, 'banned with nothing off');
  assert.equal(operatorOff('y', ['a'], off, { pick }), false, 'allowed with its bond off');
  assert.equal(operatorOff('z', ['a'], off, { pick }), true);
  assert.equal(operatorOff('z', ['a', 'b'], off, { pick }), false);
  assert.equal(operatorOff('z', ['a'], off), true);
});
