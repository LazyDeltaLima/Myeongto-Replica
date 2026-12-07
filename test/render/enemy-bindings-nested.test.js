// test/render/enemy-bindings-nested.test.js — nested buff templates in the enemy bindings (tools/local-extract/enemy_bindings.py
// template_info, 2026-11-26, docs/rules/fx.md 「적 이펙트 바인딩」 중첩 버프 템플릿의 사건): a buff a template's nodes create runs its
// own events at its own moments, so its end / trigger effects go under its own key (`subEvent`), not into the parent's event of
// the same number; a template only named by another node (FinishBuffsById, AssignBuffBlackboardFromOthers) runs nothing there;
// a tile effect (CreateTileEffect) is only `tileFx`. Reads the extracted file the repository keeps.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '../..');
const B = JSON.parse(readFileSync(join(ROOT, 'tools/assets/local-enemy-bindings.json'), 'utf8'));
const KINDS = ['buffs', 'activeBuffs', 'passiveBuffs', 'projectileBuffs', 'buffsWhenReachedTarget', 'buffsToBlockee', 'uniqueBuffs'];
const WHY = 'enemy_bindings.py template_info: nested buff templates (docs/rules/fx.md 「적 이펙트 바인딩」 중첩 버프 템플릿의 사건) — rerun the extractor after fixing it';

/** @param {string} eid @param {string} tmpl */
function templates(eid, tmpl) {
  const out = [];
  for (const a of B[eid]?.abilities || []) {
    for (const k of KINDS) for (const b of a[k] || []) if ((b.tmpl || b.key) === tmpl && b.template) out.push(b.template);
  }
  assert.ok(out.length, `${eid} has no buff of template ${tmpl} in the bindings`);
  return out;
}
/** every effect name a template lists for its own events */
const ownEvents = (/** @type {any} */ t) => [...(t.fx || []), ...Object.values(t.onEvent || {}).flat()];

test('제트맨: the take-off and landing effects belong to its nested buffs, under their own keys', () => {
  for (const t of templates('enemy_2004_balloon', 'enemy_balloon_s')) {
    assert.ok(t.subEvent?.['balloon_s[fly]']?.['1']?.includes('enemy_balloon_land_01_start_l'), `fly's end lands — ${WHY}`);
    assert.ok(t.subEvent?.['balloon_s[trigger]']?.['2']?.includes('enemy_balloon_take_off_01_start_l'), `trigger's tick takes off — ${WHY}`);
    assert.ok(!ownEvents(t).some((n) => n.startsWith('enemy_balloon_')), `not as enemy_balloon_s's own events — ${WHY}`);
  }
});

test("'갑주를 부수는 해머': stun_back's end only finishes special_stun — no held stun effect as an end effect", () => {
  for (const eid of ['enemy_9014_acstma', 'enemy_9015_acstmb']) {
    for (const tmpl of [`${eid.slice(-6)}_s_1`]) {
      for (const t of templates(eid, tmpl)) {
        const ends = Object.values(t.subEvent || {}).flatMap((e) => e['1'] || []);
        assert.ok(!ends.includes('buff_stun'), `${eid}: ${WHY}`);
      }
    }
  }
});

test('죄악의 키메라: a template only named by AssignBuffBlackboardFromOthers adds none of its effects', () => {
  for (const eid of ['enemy_1425_lrcmra', 'enemy_1425_lrcmra_2']) {
    for (const t of templates(eid, 'enemy_lrcmra[originum][dmg]')) {
      assert.ok(!Object.values(t.onEvent || {}).flat().includes('mapeff_v050_toxci_debuff_01'), `${eid}: ${WHY}`);
    }
  }
});

test("'제국의 갑옷': the 3×3 tile warning is only a tile effect 0.8 s on, not an effect on the marked unit", () => {
  for (const t of templates('enemy_10027_vtsk', 'enemy_vtsk_skillRange_start')) {
    assert.deepEqual(t.tileFx, [{ fx: 'enemy_vtsk_skill_01_range_01', at: 0.8 }]);
    const all = [...ownEvents(t), ...Object.values(t.subEvent || {}).flatMap((e) => Object.values(e).flat())];
    assert.ok(!all.includes('enemy_vtsk_skill_01_range_01'), `${WHY}`);
  }
});

test('a buff a tick creates is no effect of that tick: its overrideEffectKey is its own held effect, an overrideKey none', () => {
  // (2026-12-07) 萨卡兹穿刺手's dlancer_t[trigger] tick creates a speed layer dlancer_t[core] (overrideEffectKey
  // dlancer_buff_01_start, held with the layers: `derived`); 狂暴凶豕兽 the same; 神勇的帕拉杜利斯's enemy_mnctur_check_target
  // creates enemy_mnctur_check_target_advance, whose overrideKey common_V069_buff only shares an effect's name
  for (const [eid, tmpl, core, fx] of [['enemy_1072_dlancer', 'dlancer_t_listener[c]', 'dlancer_t[core]', 'dlancer_buff_01_start'],
    ['enemy_1309_mhboar_2', 'enemy_mhboar_t_listener[e]', 'mhboar_t[core]', 'enemy_mhboar_buff'],
    ['enemy_10163_mnctur_2', 'enemy_mnctur_direction', 'enemy_mnctur_check_target_advance', 'enemy_mnctur_move_2']]) {
    for (const t of templates(eid, tmpl)) {
      assert.deepEqual(t.subEvent, undefined, `${eid} ${tmpl}: no tick effect of its nested buffs — ${WHY}`);
      assert.deepEqual(t.derived?.[core], [fx], `${eid} ${tmpl}: ${core}'s own effect — ${WHY}`);
    }
  }
});

test('a buff a nested buff\'s start creates is held with it, not an effect of the event that creates the nested one', () => {
  // (2026-12-07) 残党乐团's enemy_act29side[siwtch_mode_enthu] tick creates buff_enthu / buff_depressed, whose start creates
  // depressed_fxx / enthu_fxx (overrideEffectKey common_gloomyl_01 / common_radical_01, derived, INFINITY): their own
  // effects, held with them — the tick itself creates none (and needs env_008_act29side_audio_type_switcher, absent here)
  for (const eid of ['enemy_1373_ltnhor', 'enemy_1375_ltnclr', 'enemy_1376_ltndru']) {
    for (const tmpl of ['enemy_act29side[switchmode_buff_creator]', 'enemy_act29side[siwtch_mode_enthu]', 'enemy_act29side[siwtch_mode_depressed]']) {
      for (const t of B[eid]?.abilities.flatMap((a) => KINDS.flatMap((k) => (a[k] || []).filter((b) => (b.tmpl || b.key) === tmpl && b.template).map((b) => b.template))) || []) {
        assert.deepEqual([t.onEvent, t.subEvent], [undefined, undefined], `${eid} ${tmpl}: no tick effect — ${WHY}`);
      }
    }
    const all = templates(eid, 'enemy_act29side[switchmode_buff_creator]')[0];
    assert.deepEqual(all.derived?.['enemy_act29side[depressed_fxx]'], ['common_gloomyl_01'], `${eid}: depressed_fxx's own effect — ${WHY}`);
  }
});

test('a buff a summon node hands each enemy it summons is `given`, never its own buff\'s effect', () => {
  // (2026-12-07) SummonEnemiesFollowMyRoute `_buffToEnemy`: 蕴核饲育者's dsfull_tr_1[derived][n] ON_OWNER_KILLED gives the sea
  // monster dsfull_tr_1[speed_up] (enemy_dsfull_buff_03); 枯朽萃聚使徒's enemy_wdarft[skill] start each 枯朽之种
  // enemy_wdarft[summon_fx] (enemy_wdarft_skill_summon)
  for (const [eid, tmpl, key, fx] of [['enemy_1437_dsfull', 'dsfull_tr_1', 'dsfull_tr_1[speed_up]', 'enemy_dsfull_buff_03'],
    ['enemy_1437_dsfull_2', 'dsfull_tr_1', 'dsfull_tr_1[speed_up]', 'enemy_dsfull_buff_03'],
    ['enemy_1321_wdarft', 'enemy_wdarft[skill]', 'enemy_wdarft[summon_fx]', 'enemy_wdarft_skill_summon']]) {
    for (const t of templates(eid, tmpl)) {
      assert.deepEqual(t.given?.[key], [fx], `${eid} ${tmpl}: ${key} on each unit summoned — ${WHY}`);
      assert.ok(!ownEvents(t).includes(fx), `${eid} ${tmpl}: not its own effect — ${WHY}`);
    }
  }
});
