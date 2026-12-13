// test/audio-bank-coverage-list.js — every official sound bank of a 선발 operator (zh_CN audio_data.json, a `battle.` bank
// whose name carries the operator's codename, or one of her summons' own codes, as a word) whose sound file the asset
// manifest (data/assets.json `audio`) never plays, per charId, with its status. test/audio-bank-coverage.test.js fails on a
// bank missing here and on an entry that no longer applies (its file is played now); the rules: docs/rules/audio.md
// 「선발 소리 뱅크 커버리지」. Where a bank's signal comes from: tools/local-extract/link_sheet.py.
//
// Status (one string, the reason after the colon):
//   'none: <evidence>' — the official client does not sound it in this mode (cite the prefab field / client method);
//   'todo: <where>' — the client sounds it and we do not yet (where it fires, as far as known).
// The first listing (2026-11-01) had 25; all its `todo` entries were wired the same day. The 白铁 / 遥 / 真言 ones
// (2026-11-03) too, the 贝洛内 / 维伊 / 怒潮凛冬 / Mon3tr ones the same day, and the 黍 / 老鲤 / 黑键 ones (2026-11-04) the day
// after they joined; the 涤火杰西卡 / 鸿雪 and 棘刺 ones (2026-11-04) the same day; the 结城理 ones (2026-11-12) the day after.

export const UNSOUNDED = {
  char_377_gdglow: {
    'ON_ABILITY_ON.char_377_gdglow.attack_sanrio#1': "none: her 'sanrio#1' outfit's bank — this mode draws the default model",
    'ON_PROJECTILE_HIT.projectile_chr_gdglow_sanrio#1': "none: her 'sanrio#1' outfit's bank — this mode draws the default model",
    'ON_PROJECTILE_HIT.projectile_chr_gdglow_funnel_sanrio#1': "none: her 'sanrio#1' outfit's bank — this mode draws the default model",
    'ON_PROJECTILE_HIT.projectile_chr_gdglow_s1_sanrio#1': "none: her 'sanrio#1' outfit's bank — this mode draws the default model",
    'ON_PROJECTILE_HIT.projectile_chr_gdglow_funnel_s1_sanrio#1': "none: her 'sanrio#1' outfit's bank — this mode draws the default model",
    'ON_PROJECTILE_BEHAVIOUR_TRIGGER.projectile_chr_gdglow_funnel_s1_sanrio#1': "none: her 'sanrio#1' outfit's bank — this mode draws the default model",
    'ON_ABILITY_START.skchr_gdglow_2_sanrio#1': "none: her 'sanrio#1' outfit's bank — this mode draws the default model",
    'ON_PROJECTILE_HIT.projectile_chr_gdglow_s2_sanrio#1': "none: her 'sanrio#1' outfit's bank — this mode draws the default model",
    'ON_PROJECTILE_HIT.projectile_chr_gdglow_funnel_s2_sanrio#1': "none: her 'sanrio#1' outfit's bank — this mode draws the default model",
    'ON_PROJECTILE_BEHAVIOUR_TRIGGER.projectile_chr_gdglow_funnel_s2_sanrio#1': "none: her 'sanrio#1' outfit's bank — this mode draws the default model",
    'ON_PROJECTILE_STOP.projectile_chr_gdglow_funnel_s12_boom_sanrio#1': "none: her 'sanrio#1' outfit's bank — this mode draws the default model",
    'ON_ABILITY_START.skchr_gdglow_3_sanrio#1': "none: her 'sanrio#1' outfit's bank — this mode draws the default model",
    'ON_PROJECTILE_HIT.projectile_chr_gdglow_funnel_s3_sanrio#1': "none: her 'sanrio#1' outfit's bank — this mode draws the default model",
    'ON_PROJECTILE_BEHAVIOUR_TRIGGER.projectile_chr_gdglow_funnel_s3_sanrio#1': "none: her 'sanrio#1' outfit's bank — this mode draws the default model",
    'ON_PROJECTILE_STOP.projectile_chr_gdglow_funnel_s3_boom_sanrio#1': "none: her 'sanrio#1' outfit's bank — this mode draws the default model",
  },
  // 莫菲丝 (CN 2.8.01, 2026-12-02): her five banks ride on her kit's events (2026-12-03). "ghost" is also her 卡尔顿's code
  // (token_10073_morphs_ghost), so four banks of other units match it as a word
  char_4152_morphs: {
    'ON_BUFF_START.create_ghost': "none: not hers — the enemy “红标”渗透者's (enemy_1136_redace) talent template redace_tal_trigger",
    'ON_BUFF_START.enemy_ghking_ghost_burn[audio]': "none: not hers — the enemy 湮灭者's (enemy_7031_ghking) bank",
    'ON_CUSTOM_TRIGGER.ghost_begin': "none: not hers — 斩业星熊's (char_1044_hsgma2) S3 template hsgma2_s_3[before_dead]",
    'ON_CUSTOM_TRIGGER.ghost_begin_2': "none: not hers — 斩业星熊's (char_1044_hsgma2) S3 template hsgma2_s_3[before_dead]",
  },
  // 新约能天使 (2026-11-14, a 规程 pick of 盟约's chess kits; its 盟约 chess the same). 焰影苇草's S3 spread
  // (projectile_chr_reed2_aoe_effect REACH) was wired 2026-11-17: kit key reed2:s3boom on the kit's fx scorchBurst
  char_1041_angel2: {
    // mode 5 = S1 (her _modes: Default, S2, S2_Down, S3, S3_Down, S1, S1_Burst_Mode); its ON bank shares attack.5's START file
    'ON_ABILITY_START.char_1041_angel2.attack.5.Burst': 'none: S1\'s burst — the S1 mode attack group\'s _burstAttack (S1_Burst: the remaining bullets); skchr_angel2_1 is a BurstCastSkill (_canDiscardRemainingCount 1, _burstOnOverload 0) that casts it only on a hand stop (UseDiscardAbility; OnCastFinish does not), and the automatic battle never stops a skill by hand',
  },
  // 클로저: closur_ourbase_signal picks the 指挥中心's range by CheckSkillIndex and plays nothing — no buff template or prefab node of the EN or CN
  // client carries closur_ourbase_s1 … _s3 (_s2's and _s3's files are the range loops' own, so only _s1 shows here)
  char_4228_closur: {
    'ON_CUSTOM_TRIGGER.closur_ourbase_s1': 'none: no client node carries the signal',
  },
  char_4202_haruka: {
    // no buff template, prefab node or ability of the EN client plays this signal (S3's levitation ending sounds nothing)
    'ON_CUSTOM_TRIGGER.haruka_shield_break_enemy': 'none: no source plays it — haruka_s_3_debuff carries haruka_shield_start_enemy (START / TRIGGER banks only)',
  },
  char_179_cgbird: {
    'ON_BUFF_START.mstrfd_bird_crash[audio]': 'none: not hers — an mstrfd_ bank (no unit of this mode); "bird" is also her 幻影\'s code',
  },
  char_4182_oblvns: {
    // S2 is a ToggleSkillWithEndAnimation (`_appendModeIndexToBeginAudioSignal`): PlayBeginAudio sounds ON_SKILL_START, or
    // ON_SKILL_FINISH once toggled, at skchr_oblvns_2.<current mode index>; here her one cast comes from mode 2 (S2_Atk)
    'ON_SKILL_START.skchr_oblvns_2.1': 'none: an untoggled cast from mode 1 (S2_AttackSpeed) — her only cast here is from mode 2, the skill\'s _defaultModeIndex',
    'ON_SKILL_FINISH.skchr_oblvns_2.1': 'none: a toggled cast — the automatic battle never casts a toggled skill (AutoChessBattleTrigger._CheckToggleSkill)',
  },
  // 鸿雪's 打字机: its skill's START signal is its skill id (BasicSkill._GenerateSignalId: sktok_bgsnow_<n>, no prefab key
  // override in character_table) — these banks name the token instead and nothing sounds them
  char_4055_bgsnow: {
    'ON_ABILITY_START.sktok_bgsnow_subbow_2': 'none: the typewriter\'s S2 copy signals sktok_bgsnow_2 (its skill id), which has no bank',
    'ON_ABILITY_START.sktok_bgsnow_subbow_3': 'none: the typewriter\'s S3 copy signals sktok_bgsnow_3 (its skill id), which has no bank',
  },
  char_180_amgoat: {
    'ON_ABILITY_START.char_180_amgoat_sanrio#2.attack': 'none: her \'sanrio#2\' outfit\'s bank — this mode draws the default model',
    'ON_PROJECTILE_REACH.projectile_amgoat_sanrio#2': 'none: her \'sanrio#2\' outfit\'s bank — this mode draws the default model',
    'ON_ABILITY_START.skchr_amgoat_2_sanrio#2': 'none: her \'sanrio#2\' outfit\'s bank — this mode draws the default model',
    'ON_PROJECTILE_REACH.projectile_amgoat_s2_sanrio#2': 'none: her \'sanrio#2\' outfit\'s bank — this mode draws the default model',
    'ON_SKILL_START.skchr_amgoat_3_sanrio#2': 'none: her \'sanrio#2\' outfit\'s bank — this mode draws the default model',
    'ON_PROJECTILE_REACH.projectile_amgoat_s3_sanrio#2': 'none: her \'sanrio#2\' outfit\'s bank — this mode draws the default model',
  },
  char_400_weedy: {
    // "cannon" is also her 工程蓄水炮's code (token_10009_weedy_cannon, whose skill is sktok_weedy_token)
    'ON_ABILITY_ON.sktok_cannon_1': 'none: not hers — 脉冲防御模组 (trap_028_cannon, a stage device)\'s skill',
    'ON_ABILITY_ON.sktok_cannon_2': 'none: not hers — 脉冲防御模组 (trap_028_cannon, a stage device)\'s skill',
    'ON_OPERA_TRIGGER.cannon_hit': 'none: not hers — a stage script\'s (ON_OPERA_TRIGGER) bank',
  },
  char_4246_dminon: {
    // 国度 (2026-11-08): the kit's own damage — 此身为界's flight, 实质坍缩's tick, S3's spread — carries no sound moment yet
    'ON_PROJECTILE_BORN.projectile_chr_dminon_dead': 'todo: 此身为界 after a knock-out (op-dminon.js boundary, KO_DELAY later)',
    'ON_PROJECTILE_REACH.projectile_chr_dminon_dead': 'todo: 此身为界 after a knock-out, its landing (op-dminon.js boundary)',
    'ON_PROJECTILE_REACH.projectile_chr_dminon_withdraw': 'todo: 此身为界 on a retreat, its landing (op-dminon.js boundary)',
    'ON_CUSTOM_TRIGGER.dminon_talent_hit': 'todo: 实质坍缩\'s 1 s tick (op-dminon.js COLLAPSE)',
    'ON_CUSTOM_TRIGGER.dminon_s3_expand': 'todo: S3\'s spread (op-dminon.js spread)',
  },
  char_4230_mcnist: {
    // 机械师 (a 规程 chess, a 盟约 pick since 2026-11-12): her code is also the event enemy enemy_8010_mcnist's (the test
    // leaves out the banks that name the enemy; these four name only the code)
    'ON_CUSTOM_TRIGGER.mcnist_shield': "none: not hers — the enemy's 屏障 (buff enemy_mcnist_shield / _advance PlayAudio)",
    'ON_CUSTOM_TRIGGER.mcnist_shield_break': "none: not hers — the enemy's 屏障 (buff enemy_mcnist_shield / _advance PlayAudio)",
    'ON_CUSTOM_TRIGGER.mcnist_shield_advance': "none: not hers — the enemy's 屏障 (buff enemy_mcnist_shield / _advance PlayAudio)",
    'ON_CUSTOM_TRIGGER.mcnist_shield_break_advance': "none: not hers — the enemy's 屏障 (buff enemy_mcnist_shield / _advance PlayAudio)",
  },
  // 司霆惊蛰, 止颂, 左乐 (2026-12-13): joined with their effects; their sounds are wired in a pass of their own
  char_1043_leizi2: {
    'ON_PROJECTILE_STOP.projectile_char_leizi2_t_1': "todo: the 2026-12-13 picks' sound pass has not wired it yet (her kit's events carry no `k` for it): 明断's strike lands (op-leizi2.js cast 'lightning')",
    'ON_BUFF_START.leizi2_t_1[s1]': "todo: the 2026-12-13 picks' sound pass has not wired it yet (her kit's events carry no `k` for it): S1's cast",
    'ON_BUFF_START.leizi2_t_1[s2]': "todo: the 2026-12-13 picks' sound pass has not wired it yet (her kit's events carry no `k` for it): S2's cast",
    'ON_CUSTOM_TRIGGER.leizi2_skill_03_hit[audio]': "todo: the 2026-12-13 picks' sound pass has not wired it yet (her kit's events carry no `k` for it): an S3 attack's hit",
    'ON_BUFF_START.leizi2_s3_hit[audio]': "todo: the 2026-12-13 picks' sound pass has not wired it yet (her kit's events carry no `k` for it): an S3 attack's hit",
  },
  char_4011_lessng: {
    'ON_BUFF_START.lessng_s3_special_audio': "todo: the 2026-12-13 picks' sound pass has not wired it yet (her kit's events carry no `k` for it): S3 cast under a 异常状态 (op-lessng.js S3 onStart)",
  },
  char_4121_zuole: {
    'ON_BUFF_SHOW_EFFECT.zuole_skill_3_shield': "todo: the 2026-12-13 picks' sound pass has not wired it yet (her kit's events carry no `k` for it): S3's barrier (op-zuole.js gainS3Barrier)",
  },
};
