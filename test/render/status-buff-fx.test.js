// test/render/status-buff-fx.test.js — the official buff effects of statuses (docs/rules/ui.md ⑤ 「버프 이펙트」): the client
// names an effect per buff (`overrideEffectKey`), so a 束缚 / 抵抗 / 禁疗 shows the applier's buff effect or nothing, a kit
// 护盾 its own; the drawn status icons stand in only while the effect layer is off (maintainer decision 2026-10-14).

import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import { makeBattle, enemyRec } from '../helpers/battleHarness.js';
import * as F from '../../public/js/render/fxstatus.js';
import { statusIconKey } from '../../public/js/render/style.js';
import { UF } from '../../shared/constants.js';
import { PLAYS } from '../helpers/fxPlays.js';
import { activationEffects } from '../../public/js/render/fxmap.js';
import { keyPlays } from '../helpers/fxBindings.js';
import { bindingRows } from '../../tools/build-fx-plays.mjs';
import { blockOf, familySource } from '../helpers/sourceFamily.js';
import { SAND_SLOW_FX, SAND_BIND_FX } from '../../server/sim/content/bonds/nation/sargon.js';

const DUMMY = enemyRec({ key: 'enemy_dummy', hp: 1e9, speed: 0, atk: 0 });
const MEDIC = 'chess_char_2_02_a';   // 赫默

describe('sim: the status on-event carries the applier, the fx hint and the 护盾 layers', () => {
  const setup = () => makeBattle({
    defs: { enemies: { enemy_dummy: DUMMY } }, autoFinish: false, timeLimit: 60, seed: 1,
    units: [{ chessId: MEDIC, row: 9, col: 4, dir: 'RIGHT' }],
    enemies: [{ key: 'enemy_dummy', pos: [9, 9] }],
  });
  test('applier id, then { fx } / { n } only when set; the off-event stays short', () => {
    const h = setup();
    h.run(0.5);
    const op = h.unit(MEDIC), e = h.b.aliveEnemies()[0];
    h.b.applyStatus(e, 'bind', { duration: 1, source: op });
    h.b.applyStatus(op, 'silence', { duration: 1 });
    h.b.applyStatus(e, 'sluggish', { duration: 1, source: op, fxTag: 's1' });
    h.b.addBuff(op, { key: 'nearl2:shield', shieldHits: 3, duration: 5, visible: true });
    h.run(1.5);
    const ev = h.eventsOf('status');
    const on = (id, k) => ev.find((x) => x[1] === id && x[2] === k && x[3] === 1);
    assert.deepEqual(on(e.id, 'bind'), ['status', e.id, 'bind', 1, op.id]);
    assert.deepEqual(on(op.id, 'silence'), ['status', op.id, 'silence', 1], 'no source: the old shape');
    assert.deepEqual(on(e.id, 'sluggish'), ['status', e.id, 'sluggish', 1, op.id, { fx: 's1' }]);
    assert.deepEqual(on(op.id, 'nearl2:shield'), ['status', op.id, 'nearl2:shield', 1, null, { n: 3 }]);
    assert.deepEqual(ev.find((x) => x[1] === e.id && x[2] === 'bind' && x[3] === 0), ['status', e.id, 'bind', 0]);
  });
  test('同名效果取最高 keeps the hint per application: a stronger tagged 脆弱 sends it, a resumed weaker one its own', () => {
    const h = setup();
    h.run(0.5);
    const op = h.unit(MEDIC), e = h.b.aliveEnemies()[0];
    h.b.applyStatus(e, 'fragile', { duration: 3, value: 0.2, source: op });
    h.b.applyStatus(e, 'fragile', { duration: 1, value: 0.4, source: op, fxTag: 'weak[limit]' });
    assert.equal(e.findBuff('fragile').fxTag, 'weak[limit]');
    h.run(1.5);
    const on = h.eventsOf('status').filter((x) => x[1] === e.id && x[2] === 'fragile' && x[3] === 1);
    assert.deepEqual(on.map((x) => x[5]?.fx ?? null), [null, 'weak[limit]', null], 'plain, then the takeover, then the weaker one resumed');
    assert.equal(e.findBuff('fragile').fxTag, null);
  });
  test('麻痹 sends its stack count as it changes (fx \'stacks\' { buff: \'palsy\', n }); a refresh at the cap sends none', () => {
    const h = setup();
    h.run(0.5);
    const op = h.unit(MEDIC), e = h.b.aliveEnemies()[0];
    for (let i = 0; i < 4; i++) h.b.applyStatus(e, 'palsy', { value: 1, source: op });
    h.run(0.1);
    const n = h.eventsOf('fx').filter((x) => x[1] === 'stacks' && x[4]?.buff === 'palsy' && x[4].id === e.id).map((x) => x[4].n);
    assert.deepEqual(n, [1, 2, 3]);
    // the 抵抗 decay (buffs.js resistPalsyDecay) sends the count it leaves
    h.b.applyStatus(e, 'resist', { duration: 12, value: 0.5 });
    h.run(5.5);
    const after = h.eventsOf('fx').filter((x) => x[1] === 'stacks' && x[4]?.buff === 'palsy' && x[4].id === e.id).map((x) => x[4].n);
    assert.deepEqual(after.slice(3, 4), [2]);
  });
});

describe('client: status → the official buff effect', () => {
  const unit = (spine, extra = {}) => ({ info: { spine, defId: spine }, isEnemy: false, alive: true, flags: 0, statuses: new Set(), ...extra });
  const enemy = (statuses, from) => ({ info: { defId: 'enemy_1001_bigbo' }, isEnemy: true, alive: true, flags: 0, statuses: new Set(statuses), statusFrom: new Map(from) });
  const names = (v) => [...F.wantedStatusFx(v, undefined, null, PLAYS).values()].map((s) => s[1]).sort();

  test('statusSource: the applier\'s fx code (resolved at the event), the hint and the layer count', () => {
    const views = new Map([[7, unit('char_469_indigo')]]);
    assert.deepEqual(F.statusSource(views, ['status', 1, 'bind', 1, 7]), { src: 'indigo', id: 7, fx: null, n: 0 });
    assert.deepEqual(F.statusSource(views, ['status', 1, 'bind', 1, 9, { fx: 's1' }]), { src: null, id: 9, fx: 's1', n: 0 });
    assert.deepEqual(F.statusSource(views, ['status', 1, 'x', 1, null, { n: 4 }]), { src: null, id: null, fx: null, n: 4 });
    assert.equal(F.statusSource(views, ['status', 1, 'stun', 1]), null);
  });

  test('塑心 S3\'s lifted allies and 百炼嘉维尔\'s bleed after S3 by client key (2026-10-24, 묶음 S2)', () => {
    const tpl = (v) => [...F.wantedStatusFx(v, undefined, null, keyPlays()).values()].map((s) => s[1]).sort();   // template rows
    for (const [k, n] of [['hp', 'cello_skill_03_buff_04'], ['atk', 'cello_skill_03_buff_03'], ['def', 'cello_skill_03_buff_05']]) {
      assert.deepEqual(tpl(unit('char_1028_texas2', { statuses: new Set([`cello:tango:${k}`]) })), [n]);
    }
    assert.deepEqual(tpl(unit('char_1026_gvial2', { statuses: new Set(['gvial:bleed']) })), ['gvial2_skill_3_bleed']);
  });

  test('talent / skill buffs the sim shows since 묶음 S9 (2026-10-24), by client key; a bard\'s regen by its applier', () => {
    const tpl = (v) => [...F.wantedStatusFx(v, undefined, null, keyPlays()).values()].map((s) => s[1]).sort();
    for (const [k, n] of [['angel2:covenant', 'angel2_buff_02'], ['mizuki:t2', 'mizuki_buff_01'], ['pasngr:lone', 'pasngr_beidong_buff_02'],
      ['tinman:zoneAlly', 'tinman_skill_02_heal_01'], ['thorn2:full', 'thorn2_weapon_buff_05'], ['lumen:ready', 'lumen_buff_01_start'],
      ['skadi2:eye', 'skadi2_buff_01_eye']]) {
      assert.deepEqual(tpl(unit('char_4042_lumen', { statuses: new Set([k]) })), [n], k);
    }
    const bard = (src) => unit('char_1028_texas2', { statuses: new Set(['trait:bard:12']), statusFrom: new Map([['trait:bard:12', { src, fx: null, n: 0 }]]) });
    assert.deepEqual(tpl(bard('cetsyr')), ['cetsyr_buff_02'], '魔王\'s cetsyr_heal');
    assert.deepEqual(tpl(bard('skadi2')), [], '浊心斯卡蒂\'s skadi2_heal has none');
    assert.equal(statusIconKey('trait:bard:12'), null, 'no icon either');
  });

  test('the new season\'s statuses: 伊桑\'s and 霜叶\'s 束缚 by their own buffs, 摆渡人\'s 屏障 while it holds, 霜叶\'s slow', () => {
    const tpl = (v) => [...F.wantedStatusFx(v, undefined, null, keyPlays()).values()].map((s) => `${s[0]}/${s[1]}`).sort();
    const bound = (src) => enemy(['bind'], [['bind', { src, fx: null, n: 0 }]]);
    assert.deepEqual(tpl(bound('ethan')), ['ethan/ethan_attack_01_buff']);
    assert.deepEqual(tpl(bound('frostl')), ['frostl/frostl_skill_02_buff_02']);
    assert.deepEqual(tpl(unit('char_4166_varkis', { statuses: new Set(['varkis_s2[shield_core]']) })), ['varkis/varkis_skill_02_shield_1']);
    assert.deepEqual(tpl(unit('char_4166_varkis')), [], 'no 屏障, no effect');
    assert.deepEqual(tpl(enemy(['frostl_s_2[slow]'], [])), ['buff/buff_slowdown']);
  });

  test('묶음 S11 (2026-10-24): 余 blocking, 休谟斯\'s peaks, 迷彩 by its buff (维什戴尔\'s shade, 忍冬 only while not blocking)', () => {
    const tpl = (v) => [...F.wantedStatusFx(v, undefined, null, keyPlays()).values()].map((s) => s[1]).sort();
    assert.deepEqual(tpl(unit('char_2026_yu', { statuses: new Set(['yu:guard']) })), ['yu_talent_01']);
    assert.deepEqual(tpl(unit('char_4026_vulpis', { statuses: new Set(['vulpis:camouShown']) })), ['vulpis_buff_02']);
    const peak = (fx) => names(unit('char_491_humus', { statuses: new Set(['humus:peak']), statusFrom: new Map([['humus:peak', { src: null, fx, n: 0 }]]) }));
    assert.deepEqual(peak(1), ['humus_buff_01']);
    assert.deepEqual(peak(2), ['humus_buff_01', 'humus_buff_02'], 'above peak_2 both derived buffs hold');
    // (2026-11-16) 帕拉斯 精力充沛 by source (op-pallas.js PEAK_T1 / PEAK_S3 bits; docs/rules/fx.md 「팔라스 기운 충만 — 출처별 이펙트」)
    const pallas = (fx) => names(unit('char_485_pallas', { statuses: new Set(['talent:pallas:peak']), statusFrom: new Map([['talent:pallas:peak', { src: null, fx, n: 0 }]]) }));
    assert.deepEqual(pallas(1), ['pallas_buff_01_start'], 'T1 英雄的诞生');
    assert.deepEqual(pallas(2), ['pallas_skill_03_buff_03'], 'S3 英勇的祝福 on a holder that is not 米诺斯');
    assert.deepEqual(pallas(3), ['pallas_buff_01_start', 'pallas_skill_03_buff_03'], 'both: S3\'s pauses T1\'s (pauseOther)');
    const camou = (src) => tpl(unit('char_1035_wisdel', { flags: UF.STEALTH | UF.CAMOU, statuses: new Set(['camou']), statusFrom: new Map([['camou', { src, fx: null, n: 0 }]]) }));
    assert.deepEqual(camou('token_10035_wisdel_wward'), ['wisdel_camouflage_buff_01'], 'token_wisdel_host[Camouflage]');
    assert.deepEqual(camou('vulpis'), [], 'her own 迷彩 draws nothing: vulpis:camouShown does');
    assert.deepEqual(camou('kroos2'), ['common_buff_micai_01'], 'another applier keeps the common one');
    // (2026-12-27) a 迷彩 without the status, its buff with an effect of its own: 'turdus_s2[camouflage]' and 捕鳞蓑's
    const alone = (key) => tpl(unit('char_1035_wisdel', { flags: UF.STEALTH | UF.CAMOU, statuses: new Set([key]) }));
    assert.deepEqual(alone('turdus_s2[camouflage]'), ['turdus_skill_02_buff_01'], 'not the common one beside it');
    assert.deepEqual(alone('relic:rogue_2_relic_fight_132:camou'), ['rogue_2_relic_fight_132_buff']);
    // 묶음 S12: the equipment buffs held on their carrier
    assert.deepEqual(names(unit('char_1026_gvial2', { statuses: new Set(['item:dualArm']) })), ['map_act1autochess_chaosbuff_01']);
    assert.deepEqual(names(unit('char_1026_gvial2', { statuses: new Set(['item:cauldron']) })), ['trap_acarm40_buff']);
    // 묶음 U (2026-10-25): 炎国短刀's stacks; 有限加速器's buff made again with each stack — a new count, a new effect key
    assert.deepEqual(names(unit('char_1026_gvial2', { statuses: new Set(['item:yanDagger']) })), ['trap_acarm40_buff']);
    const accel = (n) => [...F.wantedStatusFx(unit('char_1026_gvial2', { statuses: new Set(['item:accel']), statusFrom: new Map([['item:accel', { src: null, fx: null, n }]]) })).entries()];
    assert.deepEqual(accel(3).map(([, s]) => s[1]), ['trap_acgarm_buff_03']);
    assert.notEqual(accel(3)[0][0], accel(4)[0][0], 'the next stack ends the effect and starts it again');
  });

  test('2026-11-15: 战场#05\'s 气流 on an operator — blower_s[atk]\'s wind_buff_02 (ATK up, tag 2) / wind_buff_01 (down, tag 1)', () => {
    const tpl = (fx) => [...F.wantedStatusFx(unit('char_1_02_yak', { statuses: new Set(['terrain:airflow']), statusFrom: new Map([['terrain:airflow', { src: null, fx, n: 0 }]]) }), undefined, null, keyPlays()).values()].map((s) => `${s[0]}/${s[1]}`);
    assert.deepEqual(tpl(2), ['wind/wind_buff_02'], '[equal]: with the flow');
    assert.deepEqual(tpl(1), ['wind/wind_buff_01'], '[opposite]: against it');
    // 2026-11-18: over the drawn head (HEAD 1.1), not the prefab's own HEAD_POINT — the fixed HeadPoint (400 skeleton units)
    // floated a tile over a short model (docs/rules/fx.md 「전장 #05 오리지늄 기류 발생 장치의 바람·기류 표식」)
    for (const fx of [2, 1]) {
      const [s] = F.wantedStatusFx(unit('char_4207_branch', { statuses: new Set(['terrain:airflow']), statusFrom: new Map([['terrain:airflow', { src: null, fx, n: 0 }]]) }), undefined, null, keyPlays()).values();
      assert.equal(s[2], 1.1, `tag ${fx}: the drawn head's height share (HEAD), not OWN — the fixed HeadPoint sits a tile over a short model (docs/rules/fx.md 「전장 #05 오리지늄 기류 발생 장치의 바람·기류 표식」)`);
    }
  });

  test('2026-11-03: Mon3tr T2 on an ally by its tag (2: given under her S2) and the side it faces; 贝洛内\'s 【手段】, 维伊\'s mark and S2 cap', () => {
    const tpl = (v) => [...F.wantedStatusFx(v, undefined, null, keyPlays()).values()].map((s) => `${s[0]}/${s[1]}`).sort();
    const aspd = (fx, visFacing) => tpl(unit('char_1_02_yak', { visFacing, statuses: new Set(['talent:monstr:aspd']), statusFrom: new Map([['talent:monstr:aspd', { src: null, fx, n: 0 }]]) }));
    assert.deepEqual(aspd(1, 1), ['monstr_token/token_monstr_prosts_buff_01'], '[eff_1][r] facing right');
    assert.deepEqual(aspd(1, -1), ['monstr_token/token_monstr_prosts_buff_01_2'], '[eff_1] facing left');
    assert.deepEqual(aspd(2, 1), ['monstr_token/token_monstr_prosts_buff_02']);
    assert.deepEqual(aspd(2, -1), ['monstr_token/token_monstr_prosts_buff_02_2']);
  });

  // The keyed ones need the client binding rows (extracted locally): the template rows alone give 老鲤's lmlee_t_1[self]
  // only under its conditions and no held effect for the 重构体's aura, so nothing is drawn.
  test('the talent and skill marks a status key binds: 老鲤 T1, the 重构体\'s ATK aura, 외드레르, 올가, 메커니스트, 시데로카', { skip: !bindingRows().local && 'no client binding rows' }, () => {
    const tpl = (v) => [...F.wantedStatusFx(v, undefined, null, keyPlays()).values()].map((s) => `${s[0]}/${s[1]}`).sort();
    // 老鲤 T1 while he blocks, and the 重构体's ATK aura on an ally it covers (2026-11-04)
    assert.deepEqual(tpl(unit('char_322_lmlee', { statuses: new Set(['talent:lmlee:self']) })), ['lmlee/lmlee_buff_01_start']);
    assert.deepEqual(tpl(unit('enemy_1007_slime', { statuses: new Set(['talent:lmlee:foe:7']) })), ['lmlee/lmlee_debuff_01_start']);
    assert.deepEqual(tpl(unit('char_1_02_yak', { statuses: new Set(['talent:monstr:prostsAtk']) })), ['monstr_token/token_monstr_prosts_buff_03']);
    assert.deepEqual(tpl(unit('enemy_1007_slime', { isEnemy: true, statuses: new Set(['talent:demetr:means']) })), ['demetr/demetr_buff_01']);
    assert.deepEqual(tpl(unit('enemy_1007_slime', { isEnemy: true, statuses: new Set(['veen:war:12']) })), ['veen/veen_talent_02_debuff_01']);
    assert.deepEqual(tpl(unit('char_4226_veen', { statuses: new Set(['veen:s2full']) })), ['veen/veen_skill_02_buff_03']);
    assert.deepEqual(tpl(unit('enemy_1007_slime', { isEnemy: true, statuses: new Set(['skill:hodrer:smoke:12']) })), ['hodrer/hodrer_skill_03_Debuff_01'], '외드레르 S3');
    assert.deepEqual(tpl(unit('enemy_1007_slime', { isEnemy: true, statuses: new Set(['alga_2']) })), ['alga/alga_skill_02_debuff'], '올가 S2 (a kit buff named by its client key)');
    assert.deepEqual(tpl(unit('char_4230_mcnist', { statuses: new Set(['mcnist:s2:barrier']) })), ['mcnist/mcnist_skill_02_buff_01'], '메커니스트 S2');
    assert.deepEqual(tpl(unit('char_333_sidero', { statuses: new Set(['sidero_t_1[attack_speed]']) })), ['sidero/sidero_buff_01_start'], '시데로카 T1');
    // 올가 T1: her aura's alga[check_enemy] on each operator of its grid (another operator here), one per 올가 ('…:<her id>')
    assert.deepEqual(tpl(unit('char_002_amiya', { statuses: new Set(['alga[check_enemy]:4']) })), ['alga/alga_buff'], '올가 T1 on an ally');
  });

  test('a status is drawn by the effect its buff names, not by its name: 晕眩 / 沉睡 / 浮空 / 缴械 / 迷彩 / 隐匿 buffs with an effect of their own', () => {
    const at = (key, fx, src = null) => names(enemy([key], [[key, { src, fx, n: 0 }]]));
    for (const [key, fx, n] of [['levitate', 'irene_s_1[levitate]', 'irene_wind_01'], ['levitate', 'irene_s_2_levitate', 'irene_wind_01'], ['levitate', 'irene_s_3[levitate]', 'irene_wind_01'],
      ['levitate', 'haruka_s_3_debuff', 'haruka_skill_03_hit_buff'], ['stun', 'mostma_s_1', 'mostma_skill_02_buff'], ['stun', 'zumama[stun]', 'zumama_skill_02_buff_02'],
      ['sleep', 'blemsh_s_2[sleep]', 'blemsh_skill_02_buff_02'], ['sleep', 'doze[inf]', 'buff_doze'], ['disarm', 'disarmed_and_cant_use_skill', 'common_disarm_01']]) assert.deepEqual(at(key, fx), [n], fx);
    for (const [key, n] of [['levitate', 'common_levitate_01'], ['stun', 'buff_stun'], ['sleep', 'buff_sleep'], ['disarm', 'common_disarm_icon']]) assert.deepEqual(at(key, null, 'aroma'), [n], `${key}: the shared buff's`);
    // the STUNNED bit of a 浮空 or a rebirth is no 晕眩 buff; a view told of no status keeps the flag's
    const flagged = (statuses) => names({ ...enemy(statuses, []), flags: UF.STUNNED });
    assert.deepEqual(flagged(['levitate']), ['common_levitate_01']);
    assert.deepEqual(flagged(['levitate', 'stun']), ['buff_stun', 'common_levitate_01']);
    assert.deepEqual(flagged(['ab:x:reborn']), []);
    assert.deepEqual(flagged([]), ['buff_stun']);
    // 寒芒克洛丝 S1's 迷彩 and 伊内丝 S2's 隐匿, by the skill; another 隐匿 beside it keeps the common effect
    const op = (id, skillIndex, flags, statuses = []) => names(unit(id, { info: { spine: id, defId: id, skillIndex }, flags, statuses: new Set(statuses) }));
    const KROOS = 'char_1021_kroos2', INES = 'char_4087_ines';
    assert.deepEqual(op(KROOS, 0, UF.STEALTH | UF.CAMOU | UF.SKILL), ['kroos2_skill_01_buff']);
    assert.deepEqual(op(INES, 1, UF.STEALTH | UF.SKILL), ['ines_skill_02_buff_01']);
    assert.deepEqual(op(INES, 1, UF.STEALTH | UF.SKILL, ['stealth']), ['common_invisible', 'ines_skill_02_buff_01']);
    assert.deepEqual(op(INES, 1, UF.STEALTH, ['stealth']), ['common_invisible']);
    assert.deepEqual(op(KROOS, 1, UF.STEALTH | UF.CAMOU | UF.SKILL), ['common_buff_micai_01']);
  });
  test('the sim tags those buffs: 艾丽妮\'s 浮空 on the battle path', () => {
    const h = makeBattle({ defs: { enemies: { enemy_dummy: DUMMY } }, autoFinish: false, timeLimit: 60, seed: 1,
      units: [{ uid: 1, diy: { slot: 'chess_char_5_diy1_a', charId: 'char_4009_irene', skillIndex: 2, uniEquipId: null }, row: 9, col: 4 }], enemies: [{ key: 'enemy_dummy', pos: [9, 5] }] });
    h.step();
    const u = h.unit(1);
    u.skill.gainSp(999); u.skill.activate('test');
    h.run(4);
    const lev = h.eventsOf('status').filter((x) => x[2] === 'levitate' && x[3] === 1);
    assert.ok(lev.length > 0 && lev.every((x) => x[5]?.fx === 'irene_s_3[levitate]'), JSON.stringify(lev));
  });

  test('束缚: the applier\'s buff effect; an applier without one (or none) draws nothing — no common badge', () => {
    assert.deepEqual(names(enemy(['bind'], [['bind', { src: 'indigo' }]])), ['indigo_buff_01_start']);
    assert.deepEqual(names(enemy(['bind'], [['bind', { src: 'ines' }]])), ['ines_imprison_01']);
    assert.deepEqual(names(enemy(['bind'], [['bind', { src: 'aglna2' }]])), []);
    assert.deepEqual(names(enemy(['bind'], [])), []);
    // 仇白: every bind of hers, S1's and 落英's, is the template qiubai_s_1[unmovable_effect]
    assert.deepEqual(names(enemy(['bind'], [['bind', { src: 'qiubai', fx: null }]])), ['qiubai_skill_01_buff']);
  });

  test('抵抗 / 禁疗 / kit buffs: 灵知 → common_ resistance_01, 史尔特尔 by her own code, 寒檀 by her talent buff', () => {
    assert.deepEqual(names(unit('char_4207_branch', { statuses: new Set(['resist']), statusFrom: new Map([['resist', { src: 'gnosis' }]]) })), ['common_ resistance_01']);
    assert.deepEqual(names(unit('char_4042_lumen', { statuses: new Set(['resist']), statusFrom: new Map([['resist', { src: 'lumen' }]]) })), []);
    assert.deepEqual(names(unit('char_350_surtr', { statuses: new Set(['healFree']) })), ['surtr_buff_01_start']);
    assert.deepEqual(names(unit('char_341_sntlla', { statuses: new Set(['sntlla:born', 'resist']), statusFrom: new Map([['resist', { src: 'sntlla' }]]) })), ['common_ resistance_01']);
    assert.deepEqual(names(unit('char_4139_papyrs', { statuses: new Set(['papyrs:shield', 'generic:shield:skchr_x_2']) })), ['papyrs_talent_01'], 'a generic 护盾 has none');
  });

  test('talent buffs (2026-10-16): per-applier keys match without their id, a buff standing for two prefabs shows both', () => {
    const e = (k) => ({ info: { defId: 'enemy_1001_bigbo' }, isEnemy: true, alive: true, flags: 0, statuses: new Set([k]) });
    assert.deepEqual(names(e('pasngr:enhance:12')), ['pasngr_beidong_buff_01']);
    assert.deepEqual(names(e('udflow:dot:3')), ['udflow_debuff_01']);
    assert.deepEqual(names(unit('char_4130_mlynar', { statuses: new Set(['agoat2:mist:7', 'inside:ammo:9', 'rosmon:stable']) })), ['agoat2_recover_01', 'inside_buff_01_start', 'rosmon_buff_01_start']);
    assert.deepEqual(names(unit('char_1028_texas2', { statuses: new Set(['texas2:swordplay', 'texas2:recast']) })), ['texas2_buff_01_start', 'texas2_buff_02_start', 'texas2_buff_02_start_02']);
    // (2026-10-21) S3's texas2_s[no_effect_02] window: the second is off while S3 runs, back when she is stunned or it ends
    const s3 = (o) => unit('char_1028_texas2', { statuses: new Set(['texas2:recast']), _fxSkillOn: true, ...o });
    assert.deepEqual(names(s3({ info: { defId: 'char_1028_texas2', skillIndex: 2 } })), ['texas2_buff_02_start']);
    assert.deepEqual(names(s3({ info: { defId: 'char_1028_texas2', skillIndex: 2 }, flags: UF.STUNNED })).filter((n) => n.startsWith('texas2')), ['texas2_buff_02_start', 'texas2_buff_02_start_02']);
    assert.deepEqual(names(s3({ info: { defId: 'char_1028_texas2', skillIndex: 1 } })), ['texas2_buff_02_start', 'texas2_buff_02_start_02'], 'S2: no window');
    assert.deepEqual(names(s3({ info: { defId: 'char_1028_texas2', skillIndex: 2 }, _fxSkillOn: false })), ['texas2_buff_02_start', 'texas2_buff_02_start_02'], 'S3 over');
    assert.deepEqual(names(unit('char_1047_halo2', { statuses: new Set(['halo2:t2full']) })), ['halo2_talent_02']);
    assert.deepEqual(names(unit('char_2015_dusk', { statuses: new Set(['dusk:pending']) })), ['dusk_buff_04_start']);
    // at the prefab's own spawn point (fxgame.js playStatus → lifted), and no drawn icon while the layer is off
    for (const k of ['agoat2:mist:7', 'pasngr:enhance:1', 'udflow:dot:1', 'rosmon:stable', 'inside:ammo:9', 'dusk:pending', 'halo2:t2', 'halo2:t2full', 'texas2:swordplay', 'texas2:recast']) {
      const raw = F.KEY_FX[k.replace(/:\d+$/, '')];
      const spec = typeof raw === 'function' ? raw({ info: {}, flags: 0 }, null) : raw;
      for (const s of Array.isArray(spec[0]) ? spec : [spec]) assert.equal(s[2], F.OWN, k);
      assert.equal(statusIconKey(k), null, `${k}: no icon`);
    }
  });

  test('新约能天使 S2 barrier by holder; element bursts by side', () => {
    assert.deepEqual(names(unit('char_1041_angel2', { statuses: new Set(['angel2:barrier']) })), ['angel2_skill_2_buff_01']);
    assert.deepEqual(names(unit('char_1014_nearl2', { statuses: new Set(['angel2:barrier']) })), ['angel2_skill_2_buff_02']);
    const other = new Map([['angel2:barrier', { id: 99, src: 'angel2', fx: null, n: 0 }]]);
    assert.deepEqual(names(unit('char_1041_angel2', { id: 1, statuses: new Set(['angel2:barrier']), statusFrom: other })), ['angel2_skill_2_buff_02'], 'another 新约能天使 took her ASPD');
    assert.deepEqual(names(unit('char_1014_nearl2', { statuses: new Set(['apoptosisBurst', 'burnBurst', 'erosionDown']) })), ['buff_burn', 'buff_defdown', 'common_darkdamage_debuff']);
    assert.deepEqual(names(enemy(['apoptosisBurst', 'burnBurst', 'erosionDown'], [])), ['common_darkdamage_debuff']);
  });

  test('战场#06 沙尘暴: an operator in the wind wears map_desert_03_<the side it comes from> and buff_desert_01, an enemy nothing', () => {
    const op = (fx) => unit('char_002_amiya', { statuses: new Set(['terrain:sandstorm']), statusFrom: new Map([['terrain:sandstorm', { src: null, fx, n: 0 }]]) });
    assert.deepEqual(names(op('DOWN')), ['buff_desert_01', 'map_desert_03_up'], 'the m06 storm blows DOWN');
    assert.deepEqual(names(op('RIGHT')), ['buff_desert_01', 'map_desert_03_left']);
    for (const s of F.wantedStatusFx(op('DOWN'), undefined, null, PLAYS).values()) assert.equal(s[2], F.OWN, `${s[1]} at its own spawn point`);
    // sand_storm[enemy]'s slow_down names no effect: not the 'slow' fallback
    assert.deepEqual(names(enemy(['terrain:sandstormSlow'], [])), []);
  });

  test('weak[limit] (2026-10-31): 坚守\'s thorn 脆弱 and 重装侦察兵 / 远眺\'s 暴露 wear buff_weak[limit] over the head, a plain 脆弱 none', () => {
    const fragile = (fx) => enemy(['fragile'], [['fragile', { src: 'amiya', fx, n: 0 }]]);
    assert.deepEqual(names(fragile('weak[limit]')), ['buff_weak[limit]'], 'the buff-table row of weak[limit] names its own effect');
    assert.deepEqual(names(fragile(null)), [], 'any other 脆弱: the client buff table\'s weak rows name no effect');
    assert.deepEqual(names(enemy(['artsFragile', 'talent:weak_fragile'], [])), []);
    assert.deepEqual(names(unit('char_002_amiya', { statuses: new Set(['ab:exposed']) })), ['buff_weak[limit]']);
    for (const s of F.wantedStatusFx(fragile('weak[limit]'), undefined, null, PLAYS).values()) assert.equal(s[2], F.OWN, 'its own spawn point (4: head)');
  });

  test('虚弱 and 噩梦 (2026-12-25): an ATK cut draws nothing but 山\'s (its buff names buff_weak); a 噩梦 its own effect, not the sleep\'s; 纠缠藤蔓\'s weakness weak[limit] and enemy_smgia_debuff', () => {
    const weak = (src, fx) => enemy(['weaken'], [['weaken', { src, fx, n: 0 }]]);
    assert.deepEqual(names(weak('tocka', null)), [], 'attr_down[atk]: no overrideEffectKey in the client buff table');
    assert.deepEqual(names(weak('f12yin', 'f12yin_t_1[reduceAtk]')), ['buff_weak']);
    assert.deepEqual(names(enemy(['nightmare'], [])), ['common_nightmare_debuff']);
    assert.deepEqual(names(enemy(['ab:natureWeak'], [])).sort(), ['buff_weak[limit]', 'enemy_smgia_debuff']);
  });

  test('the 伏击客 AMB-X slows and 初雪 S1\'s ASPD cut draw what their client buffs name, at its own spawn point', () => {
    for (const k of ['ethan_e_trait[slowdown]', 'miuzki_e_trait[slowdown]', 'ascln_e_tr', 'dminon_e_tr']) {
      const w = F.wantedStatusFx(enemy([`${k}:12`, `${k}:13`], []), undefined, null, PLAYS);
      assert.deepEqual([...w.values()].map((s) => s.slice(0, 3)), [['buff', 'buff_slowdown', F.OWN]], `${k}: one look for two sources`);
    }
    const w = F.wantedStatusFx(enemy(['slbell_s_1[aura]:7'], []), undefined, null, PLAYS);
    assert.deepEqual([...w.values()].map((s) => s.slice(0, 3)), [['buff', 'buff_weak', F.OWN]], 'and not the common ASPD cut');
  });

  test('凯瑟琳 S1: her own buff and the one her aura gives each wear cathy_skill_01_buff once, by the status alone', () => {
    for (const k of ['cathy_s_1[attr]', 'cathy_s_1[attr]:7']) {
      const w = F.wantedStatusFx({ ...enemy([k], []), info: { defId: 'chess_char_1_02_a' }, isEnemy: false }, undefined, null, PLAYS);
      assert.deepEqual([...w.values()].map((s) => [s[0], s[2]]), [['cathy', F.OWN]], k);
      assert.equal(statusIconKey(k), null, 'no icon');
    }
    const bind = { modes: ['Default', 'S1', 'S2'], skillMode: [1, 2], attach: [[], ['cathy_skill_01_buff'], []], skills: [{}, {}] };
    const cast = (owned) => activationEffects(bind, ['cathy_skill_01_buff'], 0, owned).loops;
    assert.deepEqual(cast(new Set()), ['cathy_skill_01_buff'], 'her mode holds it too (the case ran)');
    assert.deepEqual(cast(F.wornPrefabs(PLAYS)), [], 'not played a second time at the skill\'s start');
  });

  test('引星棘刺 S1: an ally in her alchemy unit\'s area wears thorn2_skill_01_buff at its own spawn point; her skill does not start it on her', () => {
    const w = F.wantedStatusFx(unit('char_1028_texas2', { statuses: new Set(['thorns2_s_1[buff]']) }), undefined, null, PLAYS);
    assert.deepEqual([...w].map(([k, s]) => [k, s[2]]), [['thorn2/thorn2_skill_01_buff', F.OWN]]);
    assert.equal(statusIconKey('thorns2_s_1[buff]'), null, 'no icon');
    const cast = (owned) => activationEffects({ modes: ['Default'], skills: [{}] }, ['thorn2_skill_01_buff'], 0, owned).loops;
    assert.deepEqual(cast(new Set()), ['thorn2_skill_01_buff'], 'the name rule would (the case ran)');
    assert.deepEqual(cast(F.wornPrefabs(PLAYS)), []);
  });

  test('归溟幽灵鲨\'s 替身: the enemies in its aura wear ghost2_beidong_buff_02 at its own spawn point', () => {
    const w = F.wantedStatusFx(enemy(['ghost2:embrace:7'], []), undefined, null, PLAYS);
    assert.deepEqual([...w.values()].map((s) => s.slice(0, 3)), [['ghost2', 'ghost2_beidong_buff_02', F.OWN]]);
    assert.equal(statusIconKey('ghost2:embrace:7'), null, 'no icon');
  });

  test('萨尔贡 6\'s 流沙 (2026-11-14): its 迟钝 wears common_slow_01 over the head, its 束缚 common_unmovable_01 at the feet; other 减速 / 束缚 as before', () => {
    const sand = (k, fx) => enemy([k], [[k, { src: null, fx, n: 0 }]]);
    assert.deepEqual(names(sand('slow', SAND_SLOW_FX)), ['common_slow_01'], 'the slow_down template\'s [internal], not buff_slowdown');
    assert.deepEqual(names(sand('bind', SAND_BIND_FX)), ['common_unmovable_01'], 'before SOURCE_FX, whose sourceless 束缚 draws nothing');
    assert.deepEqual(names(sand('slow', null)), [], 'another 减速: none');
    assert.deepEqual(names(enemy(['frostl_s_2[slow]'], [])), ['buff_slowdown'], 'a slow whose buff names one, by its client key');
    assert.deepEqual(names(sand('bind', null)), [], 'another sourceless 束缚: none');
    for (const s of F.wantedStatusFx(sand('slow', SAND_SLOW_FX), undefined, null, PLAYS).values()) assert.equal(s[2], F.OWN, 'its own spawn point (4: head)');
    for (const s of F.wantedStatusFx(sand('bind', SAND_BIND_FX), undefined, null, PLAYS).values()) assert.equal(s[2], F.OWN, 'its own spawn point (1: feet)');
  });

  test('冻结 (2026-10-31) by its client buff: an operator buff_frozen, an enemy buff_frozen_to_enemy (its OnPlayEmitterIfs pick walk / fly)', () => {
    const frozen = (isEnemy, flying = false) => ({ info: {}, isEnemy, flying, alive: true, flags: UF.FROZEN, statuses: new Set(['freeze']) });
    assert.deepEqual(names(frozen(false)), ['buff_frozen'], 'e2c_freeze');
    // (2026-11-16) the root itself: its `onPlayIf` children by the motion mode are fxgame.js stepOnEmit's (on-emitter-fx.test.js)
    assert.deepEqual(names(frozen(true)), ['buff_frozen_to_enemy'], 'c2e_freeze, motion WALK');
    assert.deepEqual(names(frozen(true, true)), ['buff_frozen_to_enemy'], 'c2e_freeze, motion FLY');
    for (const s of F.wantedStatusFx(frozen(true), undefined, null, PLAYS).values()) assert.equal(s[2], F.OWN, 'its children\'s own spawn points');
    const early = { ...frozen(true), flags: 0 };   // the status event before the snapshot's flag
    assert.deepEqual(names(early), ['buff_frozen_to_enemy']);
  });

  test('麻痹 (2026-10-31): palsy[stack]\'s common_061_numb_01, _02 at 2 stacks, _03 from 3 — one at a time', async () => {
    const { UnitView } = await import('../../public/js/render/units.js');
    const e = enemy(['palsy'], [['palsy', { src: 'amiya', fx: null, n: 0 }]]);
    assert.deepEqual(names(e), ['common_061_numb_01'], 'no count yet: one stack');
    UnitView.prototype.onStatusCount.call(e, 'palsy', 2);
    assert.deepEqual(names(e), ['common_061_numb_02']);
    UnitView.prototype.onStatusCount.call(e, 'palsy', 3);
    assert.deepEqual(names(e), ['common_061_numb_03']);
    UnitView.prototype.onStatusCount.call(e, 'palsy', 1);
    assert.deepEqual(names(e), ['common_061_numb_01']);
  });

  test('耀骑士临光 S2: one shield per layer left, one fewer per parry (UnitView.onStatusHit)', async () => {
    const v = unit('char_1014_nearl2', { statuses: new Set(['nearl2:shield']), statusFrom: new Map([['nearl2:shield', { src: null, fx: null, n: 3 }]]) });
    assert.deepEqual(names(v), ['nearl2_skill_02_buff_02', 'nearl2_skill_02_buff_03', 'nearl2_skill_02_buff_04']);
    const { UnitView } = await import('../../public/js/render/units.js');
    UnitView.prototype.onStatusHit.call(v, 'nearl2:shield');
    UnitView.prototype.onStatusHit.call(v, 'nearl2:shield');
    assert.deepEqual(names(v), ['nearl2_skill_02_buff_02']);
  });

  test("泥岩's layers: bottom _03_start, then _02_, top _01_ — set by fx 'stacks' (onStatusCount), one fewer per parry", async () => {
    const { UnitView } = await import('../../public/js/render/units.js');
    const v = unit('char_311_mudrok', { statuses: new Set(['mudrok:layers']), statusFrom: new Map([['mudrok:layers', { src: null, fx: null, n: 1 }]]) });
    assert.deepEqual(names(v), ['mudrok_buff_03_start']);
    UnitView.prototype.onStatusCount.call(v, 'mudrok:layers', 3);
    assert.deepEqual(names(v), ['mudrok_buff_01_start', 'mudrok_buff_02_start', 'mudrok_buff_03_start']);
    UnitView.prototype.onStatusHit.call(v, 'mudrok:layers');
    assert.deepEqual(names(v), ['mudrok_buff_02_start', 'mudrok_buff_03_start'], 'the top one breaks first');
    // a count for a status the view does not have is dropped
    UnitView.prototype.onStatusCount.call(v, 'other', 2);
    assert.equal(v.statusFrom.has('other'), false);
  });

  test("卡涅利安's S3 mark: [part] from 1 stack, [full] added at 5", async () => {
    const { UnitView } = await import('../../public/js/render/units.js');
    const e = enemy(['billro:mark'], [['billro:mark', { src: 'billro', fx: null, n: 0 }]]);
    assert.deepEqual(names(e), ['billro_skill_03_buff_03_01'], 'no count yet: one stack');
    UnitView.prototype.onStatusCount.call(e, 'billro:mark', 4);
    assert.deepEqual(names(e), ['billro_skill_03_buff_03_01']);
    UnitView.prototype.onStatusCount.call(e, 'billro:mark', 5);
    assert.deepEqual(names(e), ['billro_skill_03_buff_03_01', 'billro_skill_03_buff_03_02']);
  });

  test('sync: buff effects are keyed by bundle/prefab (one per name, as the client) and end with the status; icons off with the layer', () => {
    const v = enemy(['bind'], [['bind', { src: 'mizuki' }]]);
    const calls = [];
    let layer = true;
    const fxGame = {
      statusLayer: () => layer, statusReady: () => true, plays: () => PLAYS,
      statusOn: (u, b, n, k) => { (u._fxStatusOn ||= new Set()).add(k); calls.push(`on:${k}`); },
      statusOff: (u, k) => { u._fxStatusOn.delete(k); calls.push(`off:${k}`); },
    };
    F.syncStatusFx(new Map([[1, v]]), fxGame, true);
    assert.deepEqual(calls, ['on:mizuki/mizuki_skill_02_buff_02']);
    assert.equal(v._statusIcons, false);
    v.statuses.delete('bind');
    F.syncStatusFx(new Map([[1, v]]), fxGame, true);
    assert.deepEqual(calls.slice(1), ['off:mizuki/mizuki_skill_02_buff_02']);
    v._fxStatusOn.add('golden');   // fxgolden.js's prep glow is not ours to end
    layer = false;
    F.syncStatusFx(new Map([[1, v]]), fxGame, true);
    assert.ok(v._fxStatusOn.has('golden'));
    assert.equal(v._statusIcons, true, 'quality low: the drawn icons stand in');
  });
});


// 2026-10-14 (maintainer report, YouTube captures of 伊内丝's / 卡涅利安's bind): a status effect's sortingOrder < 0
// renderers are behind the model (render/fxgame.js playStatus splits 'backOnly' at 'high'), the rest stays in front
describe('status effects: sortingOrder < 0 behind the unit', () => {
  const mat = { shader: 'Torappu/Particles/Additive', tex: {}, floats: {}, colors: {} };
  const node = (name, parent, extra = {}) => ({ name, parent, active: true, pos: [0, 0, 0], rot: [0, 0, 0, 1], scale: [1, 1, 1], ...extra });
  const k = (s) => ({ m: 0, s });
  const ps = (order) => ({ dur: 1, loop: true, delay: k(0), speedMul: 1, space: 0, scaling: 1, prewarm: false, life: k(1), speed: k(0), color: { m: 0, a: [1, 1, 1, 1] },
    size: k(1), rot: k(0), max: 1, gravity: k(0), flipRot: 0, rate: k(1), bursts: [], mods: {},
    render: { mode: 0, mesh: null, mat: 'm', lengthScale: 2, velScale: 0, align: 2, pivot: [0, 0, 0], order, fudge: 0, maxSize: 2, streams: [0, 1, 3, 4] } });
  const def = (orders) => ({ name: 'x', duration: 4, materials: { m: mat }, clips: [], geoms: {}, lib: null,
    nodes: [node('x', -1), ...orders.map((o, i) => node(`p${i}`, 0, { pos: [0, 0.609, 0.152], ps: ps(o) }))] });

  test("FxInstance split 'backOnly': only order < 0 on FX_BACK — order 0 stays in front even behind the unit (the 冻结 block)", async () => {
    const fxp = await import('../../public/js/render/fxplayer.js');
    const F2 = 1 << fxp.FX_FRONT, B = 1 << fxp.FX_BACK;
    const layers = (split) => { const i = new fxp.FxInstance(def([-1, 0, 7]), { quality: 'high', split }); const m = i.systems.map((s) => s.mesh.layers.mask); i.dispose(); return m; };
    assert.deepEqual(layers('backOnly'), [B, F2, F2]);
    assert.deepEqual(layers(true), [B, B, F2], 'a caster effect: order 0 behind the unit stays back (unchanged)');
    assert.equal(fxp.hasBackOrder(def([0, 7])), false);
    assert.equal(fxp.hasBackOrder(def([-1, 0])), true);
  });

  test('the bind prefabs: 伊内丝 glow and 卡涅利安 sand planes behind, their lines / strands in front', async (t) => {
    const fs = await import('node:fs');
    const fxp = await import('../../public/js/render/fxplayer.js');
    const load = (k) => { const f = new URL(`../../public/assets/local/fx/${k}.json`, import.meta.url); return fs.existsSync(f) ? JSON.parse(fs.readFileSync(f, 'utf8')) : null; };
    const ines = load('ines/ines_imprison_01'), billro = load('billro/billro_skill_02_buff_03');
    if (!ines || !billro) return t.skip('effects not extracted');
    const back = (d) => d.nodes.filter((n) => [n.mesh, n.ps?.render].some((r) => (r?.order || 0) < 0)).map((n) => n.name);
    assert.ok(fxp.hasBackOrder(ines) && fxp.hasBackOrder(billro));
    assert.deepEqual(back(ines), ['glow_01 (3)', 'bg_01'], 'bg_01: a built-in Quad (order -5)');
    assert.deepEqual(back(billro), ['plane01 (6)', 'plane01_2', 'baoshan2']);
    assert.equal(fxp.hasBackOrder(load('buff/buff_sleep') || { nodes: [] }), false, 'no back renderer: not split');
    assert.ok(fxp.hasBackOrder(load('mizuki/mizuki_skill_02_buff_02') || { nodes: [{ mesh: { order: -1 } }] }), 'its built-in Quads an / bg (order -1)');
  });

  test("a kit's play on a unit splits the same way: 灵知 S2 charge 1's dark backdrop `andi` behind him", async (t) => {
    const fs = await import('node:fs');
    const body = blockOf(familySource('public/js/render/fxgame.js'), 'async function spawn(');
    assert.match(body, /const split = !over \? splitOn\(\) : unit && splitOn\(\) && mod\.fxp\.hasBackOrder\(def\) \? 'backOnly' : false;/);
    assert.match(body, /addLive\(inst, e, split \? layers\.split : over \? layers\.over : layers\.under\)/);
    const f = new URL('../../public/assets/local/fx/gnosis/gnosis_skill_02_buff_01.json', import.meta.url);
    if (!fs.existsSync(f)) return t.skip('effects not extracted');
    const d = JSON.parse(fs.readFileSync(f, 'utf8'));
    assert.deepEqual(d.nodes.filter((n) => (n.mesh?.order || 0) < 0).map((n) => n.name), ['andi']);
  });
});

// 2026-11-07: 키치세이 S2's second state; her third, 晕眩, keeps the common buff_stun (its field is `overrideKey`, no effect)
test('키치세이 S2: her bind draws skchr_kichi_02[unmovable], the name rules leave that prefab off her cast', async () => {
  const { SOURCE_FX } = await import('../../public/js/render/fxstatus.js');
  assert.deepEqual(SOURCE_FX.bind.kichi.slice(0, 1), ['kichi']);
  assert.equal(SOURCE_FX.bind.kichi[1].tpl, 'skchr_kichi_02[unmovable]');
  assert.equal(SOURCE_FX.stun?.kichi, undefined);
  const owned = /const KIT_OWNED = new Set\(\[([\s\S]*?)\]\)/.exec(familySource('public/js/render/fxgame.js'));
  assert.match(owned?.[1] ?? '', /'kichi_skill_02_buff_02'/);
});

