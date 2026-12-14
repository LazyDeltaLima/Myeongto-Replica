// test/render/fx-overlap.test.js — no prefab a hand table (or a key a kit names) draws is played on the caster again by a skill
// activation's name rule (docs/rules/fx.md 「바인딩 표 — 손 표를 클라 키로 대조」, 겹침). The report's `overlap` over every
// operator (tools/fx-wiring-report.mjs): 12 such prefabs sat there until 2026-11-15, each drawn at the cast on the caster
// besides on the ally / enemy / later moment its table draws it at (新约能天使 S2's 屏障 on her twice, 水月 S2's 束缚 on her …),
// and a newly added operator's bundle can bring more. Each one is looked at: fxgame.js KIT_OWNED silences the name rule, or
// it goes into OVERLAP_OK with the reason the caster's copy is the official one. The report's `foreign` (a client row's prefab
// extracted nowhere) is held to fx-unplayed-local-list.js FOREIGN_LOCAL the same way (2026-11-15).

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { localWiringReport } from '../../tools/fx-wiring-report.mjs';
import { FOREIGN_LOCAL } from './fx-unplayed-local-list.js';

/** 'bundle|S<n>|prefab' → why the name rule's copy on the caster at the cast is right. */
const OVERLAP_OK = Object.freeze({
  // the S2 skill prefab skchr_gvial2_2 holds gvial2_s_1 in its `_buffs` on her for the skill (LIMITED @duration); the kit names
  // the key for the S1 template of the same name (heal_via_damage's moment, kitofficial.js plays gvial2_skill_1_heal instead)
  'gvial2|S2|gvial2_skill_2_buff_02': 'ok: S2\'s own buff on her for the skill; the kit names the S1 template that shares its key',
  // skchr_etlchi_2/Self `_buffs` hold etlchi_s_2[aoe] on her for the skill as /Ally `_activeBuffs` hold it on the other 血镰's
  // carrier: kitofficial.js aoe.etlchi draws the carrier's copy only (docs/rules/fx.md 「엔텔레키아 S2 혈낫의 이펙트」)
  'etlchi|S2|etlchi_skill_02_buff_01': 'ok: S2\'s own buff on her for the skill; the hand plan draws the same buff on the other carrier',
  // his own aura BirdAura_Self (projectile_chr_svash2_s3, `_effectsAlignToTargetDirection` svash2_skill_03_range_01) is on him for the
  // skill; kitofficial.js svashBird draws the same aura (BirdAura) on the operator his 【协同攻击】 bird is on (2026-12-14)
  'svash2|S3|svash2_skill_03_range_01': 'ok: S3\'s own aura on him for the skill; the hand plan draws the same aura on the operator his bird is on',
  // BirdAura_Self's UberEffectEmitter `_castEffects` (ON_CAST_START) svash2_skill_03_deploy_01 is made on him as S3 starts (its
  // svash2_s_3[self_bird_onuse] casts it); kitofficial.js svashBird draws BirdAura's — the same prefab, on him too — each time
  // his bird lands on an operator later (2026-12-14)
  'svash2|S3|svash2_skill_03_deploy_01': 'ok: S3\'s own BirdAura_Self cast effect on him at its start; the hand plan draws BirdAura\'s on him as the bird lands on an operator',
});

const report = localWiringReport();

test('no prefab a hand table draws plays again on the caster by the skill name rule, unless OVERLAP_OK says why', { skip: !report && 'needs the extracted effects' }, () => {
  const got = new Set(Object.entries(report).flatMap(([b, r]) => r.overlap.map((o) => `${b}|S${o.skill}|${o.fx}`)));
  assert.ok(report.angel2?.char === 'char_1041_angel2' && report.gvial2, 'the report ran over the operators (新约能天使, 百炼嘉维尔)');
  const fresh = [...got].filter((k) => !(k in OVERLAP_OK)).sort();
  assert.deepEqual(fresh, [], 'a prefab a hand table draws elsewhere (fxstatus.js / kitofficial.js / a named key) is also played on the caster at '
    + 'the cast by the `_buff` / `_range` / `_start` / `_hit` name rule: add it to fxgame.js KIT_OWNED, or to OVERLAP_OK with the reason the '
    + 'caster\'s copy is official (docs/rules/fx.md 「바인딩 표 — 손 표를 클라 키로 대조」 겹침; node tools/fx-wiring-report.mjs shows the rows)');
  const stale = Object.keys(OVERLAP_OK).filter((k) => !got.has(k));
  assert.deepEqual(stale, [], 'an OVERLAP_OK entry the report no longer shows: delete it');
});

test('the rows whose prefab is extracted nowhere (the report\'s foreign) are exactly FOREIGN_LOCAL', { skip: !report && 'needs the extracted effects' }, () => {
  const got = new Set(Object.values(report).flatMap((r) => r.foreign.map((f) => `${f.key}|${f.fx}`)));
  assert.ok(got.has('projectile_chr_qiubai_s1_effect|qiubai_skill_01_buff_boom'), 'the report ran over the client-only rows (仇白 S1)');
  const fresh = [...got].filter((k) => !(k in FOREIGN_LOCAL)).sort();
  assert.deepEqual(fresh, [], 'a client row names a prefab no bundle of ours holds: extract it into its operator\'s bundle (fx_extract.py --bundle <it> '
    + '--pack <the client bundle> --prefab …) and play it, or list it in fx-unplayed-local-list.js FOREIGN_LOCAL with why this mode never shows it '
    + '(docs/rules/fx.md 「바인딩 표 — 손 표를 클라 키로 대조」 foreign)');
  const stale = Object.keys(FOREIGN_LOCAL).filter((k) => !got.has(k));
  assert.deepEqual(stale, [], 'a FOREIGN_LOCAL row the report no longer shows (extracted now, or the row is gone): delete it');
});
