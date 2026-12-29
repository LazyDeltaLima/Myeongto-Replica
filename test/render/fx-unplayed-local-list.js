// test/render/fx-unplayed-local-list.js — the client-only binding rows (public/assets/local/fx/bindings.json) with an extracted
// prefab that nothing in render/ plays (test/helpers/fxBindings.js unplayed): an operator's or summon's effect the official
// client shows and this one does not. Each has a status:
//   'ok: …'   drawn another way, or never shown in this mode — say which;
//   'todo: …' the official effect is not drawn yet.
// The 重构体's idle and aura effects sat among such rows, unseen, until 2026-11-04. test/render/fx-bindings.test.js checks the
// list both ways, so a new operator's unplayed rows have to be looked at. 'key|prefab' → status.

export const UNPLAYED_LOCAL = Object.freeze({
  // 号角 S2's Full Burst shots: BurstRangedAttack.GetProjectileKey picks `_burstProjectiles`[bullets left − 1] (공식 클라에서 확인) —
  // fired only by the manual early close while overloaded (BurstCastSkill `_burstOnOverload`), which the auto battle never does
  ...Object.fromEntries(['02', '03', '04', '05'].flatMap((i) => [[`full_${i}`, `hit_02_02_${i}`], [`melee_${i}`, `hit_02_02_${i}`], [`full_${i}`, `trail_02_${i}`]]
    .map(([p, n]) => [`projectile_chr_horn_s2_${p}|horn_skill_02_${n}`, "ok: 号角 S2's Full Burst shot (rules/fx.md 「투사체 정지 이펙트·스킬 투사체 명중」): never in the auto battle"]))),
  // 司霆惊蛰 (自选 pick, 2026-12-13)
  'projectile_char_leizi2_t_1[start]|leizi2_talent_02_hit_02': "ok: 司霆惊蛰's thunder ability fires `_projectileKeyList`[projectile_index], and only leizi2_t_1[switch_projectile] sets index 1 — no buff template, her charpack or her three skill prefabs create that buff (official client): never fired here (rules/fx.md 「선발 레이즈 더 썬더브링어·레싱·좌락」)",
  'char_4229_aphris/Modes/Default/Body/Attack|aphris_attack_01_line_01': "todo: AphrisEffectEmitter's bent line is not drawn yet (docs/rules/diy.md 「선발 추가 아프리사」)",
  'char_4229_aphris/Modes/Default/Body/Attack|aphris_attack_line_point_01': "todo: AphrisEffectEmitter's bent line is not drawn yet (docs/rules/diy.md 「선발 추가 아프리사」)",
  'char_4229_aphris/Modes/Sk1_Down/Body/Attack|aphris_attack_01_line_01': "todo: AphrisEffectEmitter's bent line is not drawn yet (docs/rules/diy.md 「선발 추가 아프리사」)",
  'char_4229_aphris/Modes/Sk1_Down/Body/Attack|aphris_attack_line_point_01': "todo: AphrisEffectEmitter's bent line is not drawn yet (docs/rules/diy.md 「선발 추가 아프리사」)",
  'char_4229_aphris/Modes/Sk1/Body/Attack|aphris_attack_01_line_01': "todo: AphrisEffectEmitter's bent line is not drawn yet (docs/rules/diy.md 「선발 추가 아프리사」)",
  'char_4229_aphris/Modes/Sk1/Body/Attack|aphris_attack_line_point_01': "todo: AphrisEffectEmitter's bent line is not drawn yet (docs/rules/diy.md 「선발 추가 아프리사」)",
  'char_4229_aphris/Modes/Sk3_Down/Body/Attack|aphris_skill_03_line_01': "todo: AphrisEffectEmitter's bent line is not drawn yet (docs/rules/diy.md 「선발 추가 아프리사」)",
  'char_4229_aphris/Modes/Sk3_Down/Body/Attack|aphris_skill_03_line_point_01': "todo: AphrisEffectEmitter's bent line is not drawn yet (docs/rules/diy.md 「선발 추가 아프리사」)",
  'char_4229_aphris/Modes/Sk3/Body/Attack|aphris_skill_03_line_01': "todo: AphrisEffectEmitter's bent line is not drawn yet (docs/rules/diy.md 「선발 추가 아프리사」)",
  'char_4229_aphris/Modes/Sk3/Body/Attack|aphris_skill_03_line_point_01': "todo: AphrisEffectEmitter's bent line is not drawn yet (docs/rules/diy.md 「선발 추가 아프리사」)",
  'skchr_aphris_2|aphris_skill_02_line_01': "todo: AphrisEffectEmitter's bent line is not drawn yet (docs/rules/diy.md 「선발 추가 아프리사」)",
  'skchr_aphris_2|aphris_skill_02_line_point_01': "todo: AphrisEffectEmitter's bent line is not drawn yet (docs/rules/diy.md 「선발 추가 아프리사」)",
});

// The client-only rows whose prefab is extracted nowhere (tools/fx-wiring-report.mjs `foreign`: it sits in another bundle or a
// shared one), each looked at (2026-11-15): 'ok: …' never shown in this mode — say why; 'todo: …' shown but not drawn yet.
// A row the client draws here is extracted into its operator's bundle (fx_extract.py --bundle <it> --pack <the bundle> --prefab …)
// and leaves this list. test/render/fx-overlap.test.js checks it both ways. 'key|prefab' → status.
export const FOREIGN_LOCAL = Object.freeze({
  'char_325_bison/Modes/S2/Body/Attack|moeshd_attack_01_hit': "ok: 拜松 S2 holds no attack in this mode (the kit's S2 does not swing)",
  'char_325_bison/Modes/S2/Body/Attack|moeshd_attack_01_start': "ok: 拜松 S2 holds no attack in this mode (the kit's S2 does not swing)",
  'projectile_chr_qiubai_s1_effect|qiubai_skill_01_buff_boom': 'ok: 仇白 S1 is not offered — her pieces carry S3 in both seasons and she is no 补位',
});
