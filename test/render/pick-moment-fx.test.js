// test/render/pick-moment-fx.test.js — kit moments of 黍, 老鲤, 黑键, W, 클로저, 브리지드, 크리스틴, 체르니, 리프레사 and 锏 on the real effect layer (dry): each plays
// its client prefab at the moment, on the unit the client names (docs/rules/fx.md 「선발 슈·리·에벤홀츠 키트 순간 이펙트」, 「W·클로저·브리지드·크리스틴·체르니·리프레사 키트 순간 이펙트」).

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { NO_DATA, withLayer } from '../helpers/fxDryLayer.js';
import { fxEvent } from '../helpers/fxEvent.js';

const has = (list, n) => list.some((x) => x.split('@')[0] === n);
const on = (id, side, defId, x = 0) => [id, { id, x, y: 0, alive: true, info: { id, side, defId, skillIndex: 2 } }];

test('黍 S3: the mark sits on the enemy, the put-back plays where it stood and where it lands', { skip: NO_DATA }, () => withLayer(async ({ layer, take }) => {
  const views = new Map([on(1, 'ally', 'char_2025_shu'), on(9, 'enemy', 'enemy_x', 2)]);
  layer.onEvent(['skill', 1, 2], views);
  take();
  layer.onEvent(fxEvent('kitHit', { x: 2, y: 0, id: 1, tgt: 9, k: 'shu:mark' }), views);
  assert.ok(has(take(), 'shu_talent_buff_03'));
  layer.onEvent(fxEvent('teleport', { x: 5, y: 0, id: 9, src: 1 }), views);
  const t = take();
  assert.ok(has(t, 'shu_teleport_hit') && has(t, 'shu_teleport_hit_02'), `${t}`);
}));

test('老鲤 T2: the guard holds until it stops a stun, its stun on the one who tried; S3 a push on the enemy struck', { skip: NO_DATA }, () => withLayer(async ({ layer, take }) => {
  const views = new Map([on(1, 'ally', 'char_322_lmlee'), on(9, 'enemy', 'enemy_x', 2)]);
  layer.onEvent(fxEvent('shield', { x: 0, y: 0, id: 1, kind: 'lmlee' }), views);
  assert.ok(has(take(), 'lmlee_buff_02_start'));
  layer.onEvent(fxEvent('counter', { x: 0, y: 0, id: 1, tgt: 9, t: 2 }), views);
  assert.ok(has(take(), 'lmlee_buff_02_hit'));
  layer.onEvent(fxEvent('counter', { x: 0, y: 0, id: 1 }), views);
  assert.ok(!has(take(), 'lmlee_buff_02_hit'), 'nobody to stun');
  layer.onEvent(fxEvent('kitHit', { x: 2, y: 0, id: 1, tgt: 9, k: 'lmlee:s3push' }), views);
  assert.ok(has(take(), 'lmlee_skill_03_range_hit'));
}));

test('黑键 T2: the target alone plays beidong_hit, with others round it the module\'s mozu_hit', { skip: NO_DATA }, () => withLayer(async ({ layer, take }) => {
  const views = new Map([on(1, 'ally', 'char_4046_ebnhlz'), on(9, 'enemy', 'enemy_x', 2)]);
  layer.onEvent(fxEvent('kitHit', { x: 2, y: 0, id: 1, tgt: 9, k: 'ebnhlz:yiyin' }), views);
  const a = take();
  assert.ok(has(a, 'ebnhlz_beidong_hit') && !has(a, 'ebnhlz_mozu_hit'), `${a}`);
  layer.onEvent(fxEvent('kitHit', { x: 2, y: 0, id: 1, tgt: 9, k: 'ebnhlz:yiyinAoe' }), views);
  const b = take();
  assert.ok(has(b, 'ebnhlz_mozu_hit') && !has(b, 'ebnhlz_beidong_hit'), `${b}`);
}));

test('W: the damage of the moment plays no S1 / S3 prefab of hers: the grenade lands once, the bombs sit on their targets', { skip: NO_DATA }, () => withLayer(async ({ layer, take }) => {
  for (const [skill, names] of [[0, ['cqbw_skill_01_hit']], [2, ['cqbw_skill_03_buff', 'cqbw_skill_03_buff_02', 'cqbw_skill_03_buff_03', 'cqbw_skill_03_hit']]]) {
    const u = on(1, 'ally', 'char_113_cqbw');
    u[1].info.skillIndex = skill;
    const views = new Map([u, on(8, 'enemy', 'enemy_x', 2), on(9, 'enemy', 'enemy_x', 3)]);
    layer.onEvent(['skill', 1, 1], views);
    layer.onEvent(['castHit', 1], views);
    take();
    layer.onEvent(['dmg', 8, 100, 'phys', 0, 1, 0, null], views);
    layer.onEvent(['dmg', 9, 100, 'phys', 0, 1, 0, null], views);
    const t = take();
    for (const n of names) assert.ok(!has(t, n), `${n} on a damaged enemy: ${t}`);
    layer.onEvent(['skill', 1, 0], views);
    take();
  }
}));

test('브리지드 S2: the cuts go through her three prefabs by the buff\'s count', { skip: NO_DATA }, () => withLayer(async ({ layer, take }) => {
  const views = new Map([on(1, 'ally', 'char_4177_brigid'), on(9, 'enemy', 'enemy_x', 2)]);
  const cut = (n) => { layer.onEvent(fxEvent('kitHit', { x: 2, y: 0, id: 1, src: 1, tgt: 9, k: 'brigid:cut', n }), views); return take(); };
  assert.deepEqual(cut(1), ['brigid_skill_02_hit_02']);
  assert.deepEqual(cut(2), ['brigid_skill_02_hit_02_02']);
  assert.deepEqual(cut(3), ['brigid_skill_02_hit_02_03']);
}));

test('체르니: T1 on the attacker; S2 opens without FinalAttack\'s prefabs, which come with its own moments', { skip: NO_DATA }, () => withLayer(async ({ layer, take }) => {
  const u = on(1, 'ally', 'char_4047_pianst');
  u[1].info.skillIndex = 1;
  const views = new Map([u, on(9, 'enemy', 'enemy_x', 2)]);
  layer.onEvent(fxEvent('kitHit', { x: 2, y: 0, id: 1, src: 1, tgt: 9, k: 'pianst:echo' }), views);
  assert.deepEqual(take(), ['pianst_beidong_hit']);
  layer.onEvent(['skill', 1, 1], views);
  layer.onEvent(['dmg', 9, 100, 'arts', 0, 1, 0, null], views);
  const start = take();
  for (const n of ['pianst_skill_02_end', 'pianst_skill_02_end_range', 'pianst_skill_02_end_hit']) assert.ok(!has(start, n), `${n} at the start: ${start}`);
  layer.onEvent(fxEvent('kitHit', { x: 0, y: 0, id: 1, src: 1, k: 'pianst:final', signal: 'final', t: 1.567 }), views);
  const cast = take();
  assert.ok(has(cast, 'pianst_skill_02_end') && has(cast, 'pianst_skill_02_end_range'), `${cast}`);
  layer.onEvent(fxEvent('kitHit', { x: 2, y: 0, id: 1, src: 1, tgt: 9, k: 'pianst:finalHit' }), views);
  assert.deepEqual(take(), ['pianst_skill_02_end_hit']);
}));

test('리프레사 S2: each shot lands with her prefab', { skip: NO_DATA }, () => withLayer(async ({ layer, take }) => {
  const u = on(1, 'ally', 'char_4031_liesel');
  u[1].info.skillIndex = 1;
  const views = new Map([u]);
  layer.onEvent(fxEvent('aoe', { x: 2, y: 0, id: 1, r: 1.7, skill: 'liesel' }), views);
  assert.ok(has(take(), 'liesel_skill_02_hit_01'));
}));

test('클로저 S3 and 크리스틴 T1 play their prefabs at their moments', { skip: NO_DATA }, () => withLayer(async ({ layer, take }) => {
  const views = new Map([on(1, 'ally', 'char_4228_closur'), on(2, 'ally', 'char_4198_christ'), on(9, 'enemy', 'enemy_x', 2)]);
  layer.onEvent(fxEvent('kitHit', { x: 2, y: 0, id: 1, src: 1, tgt: 9, k: 'closur:plane' }), views);
  assert.deepEqual(take(), ['closur_skill_03_airplane_01']);
  layer.onEvent(fxEvent('kitHit', { x: 0, y: 0, id: 2, k: 'christ:aura' }), views);
  assert.ok(has(take(), 'christ_buff_01'));
}));

test('체르니 S2: FinalAttack\'s damage right after an attack draws no attack hit (its castHit claims it)', { skip: NO_DATA }, () => withLayer(async ({ layer, take }) => {
  const u = on(1, 'ally', 'char_4047_pianst');
  u[1].info.skillIndex = 1;
  const views = new Map([u, on(9, 'enemy', 'enemy_x', 2)]);
  layer.onEvent(['skill', 1, 1], views);
  layer.onEvent(['atk', 1, 9, 'none'], views);
  take();
  layer.onEvent(['castHit', 1], views);
  layer.onEvent(['dmg', 9, 100, 'arts', 0, 1, 0, null], views);
  const t = take();
  assert.ok(!has(t, 'pianst_skill_02_hit'), `${t}`);
}));

test('锏 S3: the finisher\'s hit effect goes on the targets its castHit names, with no damage (a dodge) — once, its damage claimed (docs/rules/fx.md 「공식 전투 이펙트」 end.hit)', { skip: NO_DATA }, () => withLayer(async ({ layer, take }) => {
  const views = new Map([on(1, 'ally', 'char_4116_blkkgt'), on(8, 'enemy', 'enemy_x', 1), on(9, 'enemy', 'enemy_x', 2)]);
  layer.onEvent(['skill', 1, 1], views);
  layer.onEvent(['skill', 1, 0], views);
  take();
  layer.onEvent(['castHit', 1, 'end', []], views);
  layer.onEvent(['dmg', 9, 100, 'phys', 0, 1, 0, null], views);
  assert.ok(!has(take(), 'blkkgt_skill_03_hit_2'), 'no target named, none — not from a damage of the moment');
  layer.onEvent(['castHit', 1, 'end', [8, 9]], views);
  const t = take();
  assert.equal(t.filter((x) => x.split('@')[0] === 'blkkgt_skill_03_hit_2').length, 2, `one on each target named, no damage needed: ${t}`);
  layer.onEvent(['dmg', 9, 100, 'phys', 0, 1, 0, null], views);
  assert.ok(!has(take(), 'blkkgt_skill_03_hit_2'), 'its damage plays it no second time');
}));

test('a hit whose damage was dodged (\'voidHit\') plays the hit effects a \'dmg\' would: the attack\'s, a castHit moment\'s — once (docs/rules/fx.md 「공식 전투 이펙트」 voidHit)', { skip: NO_DATA }, () => withLayer(async ({ layer, take }) => {
  const tx = new Map([on(1, 'ally', 'char_1028_texas2'), on(9, 'enemy', 'enemy_x', 1)]);
  layer.onEvent(['atk', 1, 9, 'none'], tx);
  take();
  layer.onEvent(['voidHit', 9, 0, 'phys', 0, 1, 0, null], tx);
  assert.ok(has(take(), 'texas2_attack_01_hit'), 'the attack\'s hit on its dodging target');
  const u = on(1, 'ally', 'char_4082_qiubai');
  u[1].info.skillIndex = 1;
  const qb = new Map([u, on(9, 'enemy', 'enemy_x', 1)]);
  layer.onEvent(['skill', 1, 1], qb);
  layer.onEvent(['castHit', 1], qb);
  take();
  layer.onEvent(['voidHit', 9, 0, 'phys', 0, 1, 0, null], qb);
  assert.ok(has(take(), 'qiubai_skill_02_hit_01'), '치우바이 S2: the cast\'s hit on its dodging target');
  layer.onEvent(['dmg', 9, 100, 'phys', 0, 1, 0, null], qb);
  assert.ok(!has(take(), 'qiubai_skill_02_hit_01'), 'a damage of the same moment plays it no second time');
}));

test('圣约送葬人: his talent\'s own shot (\'T.1\') hits beside the attack it follows on the same target in the same moment (docs/rules/fx.md 「공식 전투 이펙트」 voidHit)', { skip: NO_DATA }, () => withLayer(async ({ layer, take }) => {
  const u = on(1, 'ally', 'char_1032_excu2');
  u[1].info.skillIndex = 0;
  const views = new Map([u, on(9, 'enemy', 'enemy_x', 1)]);
  layer.onEvent(['atk', 1, 9, 'none'], views);
  layer.onEvent(['voidHit', 9, 0, 'phys', 0, 1, 0, 0], views);
  layer.onEvent(['atk', 1, 9, 'none', 'T.1'], views);
  layer.onEvent(['dmg', 9, 3, 'phys', 0, 1, 0, 0], views);
  assert.ok(has(take(), 'excu2_beidong_hit'), 'the T.1 shot\'s own hit, not thinned by the dodged attack\'s');
}));

// 2026-12-09 (docs/rules/fx.md 「선발 나란투야의 재능·S3 회수 폭발 이펙트」): S1 旋刃's bounce hits with her S1 mode's hit (also with no
// trail drawn — a dry layer loads none, so the bounce keeps its stand-in here); S2 恶魇's way back plays projectile_chr_narant_s2's hit
test('娜仁图亚 S1 / S2: the bounce hit is her S1 mode\'s, S2\'s way back plays the projectile\'s hit on each enemy it passes', { skip: NO_DATA }, () => withLayer(async ({ layer, take }) => {
  const views = new Map([on(1, 'ally', 'char_4138_narant'), on(5, 'enemy', 'enemy_x', 2), on(6, 'enemy', 'enemy_x', 3)]);
  /** @type {any} */ (views.get(1)).info.skillIndex = 0;
  layer.onEvent(['skill', 1, 30], views);
  take();
  layer.onEvent(['dmg', 6, 100, 'phys', 0, 1, 0, null], views);
  assert.ok(!take().includes('narant_skill_01_hit_01@6'), 'no bounce: no hit of hers');
  const bounce = fxEvent('bounce', { x: 2, y: 0, id: 1, target: 6, speed: 6 });
  layer.onEvent(bounce, views);
  assert.ok(!layer.ownsFx(bounce), 'no trail of hers out (dry): the stand-in');
  layer.onEvent(['dmg', 6, 100, 'phys', 0, 1, 0, null], views);
  assert.ok(take().includes('narant_skill_01_hit_01@6'), 'the bounce hit is her S1 mode\'s');
  layer.onEvent(['dmg', 6, 100, 'phys', 0, 1, 0, null, [['projectile_chr_narant_s2', 1]]], views);
  assert.ok(has(take(), 'narant_skill_02_hit_01'), 'S2\'s way back: the projectile\'s hit');
}));
