// test/audio-skill-silence-list.js — the cases of test/audio-skill-silence.test.js whose hits sound no impact of their skill,
// with the reason; the rules: docs/rules/audio.md 「스킬 타격음 전수」. The test fails on a case missing here and on an entry
// that no longer applies. Each string: what the run shows, then the status and its reason:
//   'silent' — hits land during the skill and no impact sounds at all;
//   'other'  — impacts sound, none of them from the skill's own banks;
//   'none: <evidence>' — the official game has no impact for it, or the run does not reach it;
//   'todo: <where>' — an official bank exists and this moment does not reach it (not heard against the official game).
// A new operator's silent skill does not belong here until its banks are read: `node tools/local-extract/link_sheet.py`.

const NO_BANK = 'no impact bank carries its code for this mode (audio_data.json; modes[i].noHit)';

export const SILENT_SKILLS = {
  chess_char_2_01_b: `silent none: 送葬人 S2 — ${NO_BANK}`,
  chess_char_3_01_b: `silent none: 能天使 S3 — ${NO_BANK}`,
  chess_char_4_02_b: `silent none: 莫斯提马 S3 — ${NO_BANK}; ON_ABILITY_HIT.skchr_mostma_2 is S2's`,
  chess_char_5_01_b: `silent none: 圣约送葬人 S2 — ${NO_BANK}`,
  chess_char_5_18_b: `silent none: 百炼嘉维尔 S2 — ${NO_BANK}`,
  chess_char_6_04_b: 'silent none: 浊心斯卡蒂 S3 — no impact bank carries her code; the periodic damage sounds its p_skill_tidesurging',
  chess_char_6_05_b: 'other none: 异客 S3 — the sweep casts it before its dummies can be targeted, so the ability ends at its strike for want of a target (SkillRuntime.strikeNoTarget: no storm, the Skill state over) and the hits in the window are his normal attack\'s p_imp_thunder_n; the storm of a cast with a target sounds p_imp_thunder_d',
  'char_188_helage S3': 'silent none: 赫拉格 S3 — its strike is ON attack.2 p_skill_huirenzhan, a skill-group file, and it plays',
  'char_4072_ironmn S2': `silent none: 白铁 S2 — ${NO_BANK}`,
  // 伊芙利特 (自选, 2026-11-29; 澄闪 S3 sounds its drones since the same day)
  'char_134_ifrit S1': `silent none: 伊芙利特 S1 — ${NO_BANK}`,
  'char_134_ifrit S3': `silent none: 伊芙利特 S3 — ${NO_BANK}; 灼地's ticks are a skill buff's damage`,
  'char_4065_judge S2': 'other none: 斥罪 S2 — it makes no attack, so its mode\'s p_imp_gavel_n is not cast; each pulse sounds judge_s_2[audio] (p_imp_gavel_h)',
  'char_4037_demetr S3': 'other none: 贝洛内 S3 — the attacks run its teleport sub-mode\'s s1 / s2 banks; the base mode\'s _n is not reached here',
  // 规程's backup operators, on 规程's data (test/helpers/audio-sweep.js sweepCases)
  'act3autochess/chess_char_1_13_b': 'silent none: 霜叶 S2 — its mode\'s p_imp_spear_n is the melee combat ability\'s HIT and the ranged attack has no impact bank; the sim\'s 领主 shoots ranged even while blocking (docs/rules/audio.md 「공식 소리 신호 잇기」)',
  // 2026-12-02 (docs/rules/audio.md 「공격 소리 신호」): a RangedAttack's HIT sounds as it shoots, not on the damage
  'act3autochess/chess_char_2_02_b': 'silent none: 蓝毒 S1 — its HIT p_atk_arrow_h (a Battle_P_SAtk file) sounds as it shoots, at each target; its projectile projectile_bluep has no impact bank',
  'act3autochess/chess_char_5_22_b': 'silent none: “暴躁铁皮” S1 — each hit sounds its mode\'s a_bat_lrgmhcn, a Battle_UI_Important file, so no impact group counts it',
  // 2026-12-25: the 补位 stand-ins. No stand-in has a row in tools/assets/local-char-audio.json yet (char_modes.py pool_char_ids
  // names them; char_audio.py has not run since), so their projectiles are unknown to tools/assets/plan.mjs, whose name guess is projectile_chr_<name>
  'stand-in char_604_ccast S2': 'silent todo: 预备干员-术师 S2 — ON_PROJECTILE_HIT.projectile_char_ccast p_imp_nmag_n is not in the manifest',
  'stand-in char_604_ccast S3': 'silent todo: 预备干员-术师 S3 — as S2',
  'stand-in char_612_accast S3': 'silent todo: Pith S3 — ON_PROJECTILE_HIT.projectile_char_accast(_skill) and ON_CUSTOM_TRIGGER.accast_skill_aoe, p_imp_nmag_n, are not in the manifest',
};
