// test/audio-pick-reach-list.js — the 선발 operators' official banks (the set of test/audio-bank-coverage.test.js) whose file
// the asset manifest holds only through another unit's or another moment's entry, and that her own sweep runs never sound,
// per charId, with the status. test/audio-pick-reach.test.js fails on such a bank missing here and on an entry that no longer
// applies (the bank is sounded now, or one of her own entries names its file); the rules: docs/rules/audio.md 「선발 소리
// 뱅크 커버리지」 「도달 시험」. Where a bank's signal comes from: tools/local-extract/link_sheet.py.
//
// Status (one string, the reason after the colon), as in test/audio-bank-coverage-list.js:
//   'none: <evidence>' — the official client does not sound it in this mode, or it is not hers;
//   'todo: <where>' — the client sounds it at a moment of hers and nothing of hers plays it yet.
// The first listing (2026-11-17) had 21: the 16 manual-stop banks below and five (나이팅게일 S3's ability START was sounded
// the same day: skill-mode-sfx.mjs castCues).

/**
 * Every ON_SKILL_SPECIAL_POINT bank: the client sounds it when a skill is stopped by hand
 * (CastSkillWithLimitTimes.DiscardRemainingCountInternal, CastSkillWithSuspendable.TriggerSpecialAudioSignal,
 * ToggleSkillWithEndAnimation.PlayBeginEffectAndAudio), and the automatic battle has no such stop (docs/rules/audio.md
 * 「공격 소리 신호」 「안 한 것」). Its file b_char_boostclose is in the manifest as other skills' end sound.
 */
export const MANUAL_STOP = /^ON_SKILL_SPECIAL_POINT\./;

export const UNREACHED = {
  char_179_cgbird: {
    // "bird" is also her 幻影's code (token_<n>_cgbird_bird); the files are 凛御银灰's kit keys svash2:s3hit / s3allyhit / s3allyborn
    'ON_PROJECTILE_HIT.projectile_chr_svash2_s3_bird': 'none: not hers — 凛御银灰 S3\'s bird (buff svash2_s_3[bird_on_target])',
    'ON_PROJECTILE_BORN.projectile_chr_svash2_s3_bird': 'none: not hers — 凛御银灰 S3\'s bird from another operator (buff svash2_s_3[bird_on_target])',
    'ON_PROJECTILE_HIT.projectile_chr_svash2_s3_bird_self': 'none: not hers — 凛御银灰 S3\'s bird (buff svash2_s_3[bird_on_self])',
  },
  char_180_amgoat: {
    'ON_PROJECTILE_REACH.projectile_amgoat_s2_b': 'none: no client node carries the key — S2\'s projectile is projectile_amgoat_s2 (skills:skchr_amgoat_2 _projectileKey, its HIT bank)',
  },
  char_113_cqbw: {
    'ON_PROJECTILE_REACH.projectile_cqbw': 'none: no client node carries the key — her attack\'s projectile is projectile_chr_cqbw (charpack Modes/Default/Body/Attack _projectileKey)',
  },
  // "ghost" is also her 卡尔顿's code (token_10073_morphs_ghost): these are 幽灵鲨's own attack banks
  char_4152_morphs: {
    'ON_ABILITY_ON.char_143_ghost.attack': 'none: not hers — 幽灵鲨 (char_143_ghost)\'s attack',
    'ON_ABILITY_START.char_143_ghost.attack': 'none: not hers — 幽灵鲨 (char_143_ghost)\'s attack',
  },
};

/**
 * Banks one of her own entries plays (so the test above passes them) that her runs still never sound, per charId, with the
 * reason the runs cannot reach that moment — what the runs' board (test/audio-pick-reach.test.js onBoard: her hand summons
 * placed, three ground dummies that never move nor hit, two flying ones, allies wounded now and then, her DP kept up) lacks.
 * A reason that starts with 'gap:' is a moment the runs do reach where our sounds play another file (docs/rules/audio.md
 * 「선발 소리 뱅크 커버리지」 「도달 시험」 says what is open). Listed by the pick (2026-11-17: 望 and 机械师, whose 22 and 15 came
 * from her hand summons missing on the board; then 凯尔希·思衡托, 遥, 结城理, Mon3tr and 涤火杰西卡; then the other 20); a bank
 * without a reason fails, and so does an entry whose bank her runs reach now.
 */
const NO_HIT = 'no dummy deals damage';
const NO_MOVE = 'the dummies never move';
/** The runs field her and her summons only. */
const ALONE = 'the runs field no other operator';
const DUMMY_HP = 'the dummies keep 1e9 HP';
/** 凯尔希·思衡托 S3's transport: the shop state lists her 战术锚点 HIDDEN (docs/rules/diy.md 「선발 추가 3명」). */
const NO_ANCHOR = 'S3 flies to a placed 战术锚点, and the mode deals none (data `placeable` false) — test/content/op_kalts2.test.js runs the flight';
/** 新约能天使 S3's strike at a 投递坐标: HIDDEN in both seasons' shop state too (docs/rules/sim.md 「죽음인 퇴장과 조용한 퇴장」). */
const NO_COORDINATE = 'S3 strikes a placed 投递坐标, and the mode deals none (data `placeable` false) — test/content/kits_alt_t6.test.js runs the strike';
/** Her model's clip events (render/spine.js → AudioManager.spineEvent); the runs draw no model. */
const SPINE = 'a Spine event of her model, and the runs draw none; the stand-in for a model without events (audio.js _spineStrike) takes only Attack_<n> / Skill_<k>_<n> values';

export const OUT_OF_REACH = {
  char_450_necras: {
    'ON_ABILITY_START.token_10043_necras_skeltn.attack.2': 'her special 悲叹的仆役 is made as the last dummies are killed, at the runs\' end: 怨火缠身 (15 SP) never starts — test/local-patch-talent-sounds.test.js sounds its channel',
    'ON_ABILITY_ON.token_10043_necras_skeltn.attack.2': 'her special 悲叹的仆役 is made as the last dummies are killed, at the runs\' end: 怨火缠身 (15 SP) never starts — test/local-patch-talent-sounds.test.js sounds its channel',
    'ON_ABILITY_HIT.token_10043_necras_skeltn.attack.2': 'her special 悲叹的仆役 is made as the last dummies are killed, at the runs\' end: 怨火缠身 (15 SP) never starts — test/local-patch-talent-sounds.test.js sounds its channel',
  },
  char_4228_closur: {
    'ON_UNIT_DEAD.token_10066_closur_ourbase': 'her 指挥中心 dies only as she leaves the field, and no dummy hits her; a knock-out of its own is a fall (op-closur.js \'disappear\' `fake`), [fake_death] alone — test/audio-rally-summons.test.js',
  },
  char_4152_morphs: {
    'ON_CUSTOM_TRIGGER.morphs_nightmare_wake_aoe': 'the wake of an S2 噩梦 (op-morphs.js wake \'aoe\' `k` morphs:wake): it needs 40 % of the sleeper\'s max HP within one 3.5 s sleep, which the sweep runs never deal',
  },
  char_4230_mcnist: {
    'ON_CUSTOM_TRIGGER.mcnist_s_2_shield': 'the break of an S2 屏障 (op-mcnist.js shieldBreak `k` mcnist:s2shield), and no dummy deals damage',
  },
  char_1041_angel2: {
    'ON_ABILITY_START.char_1041_angel2.attack.3.1': NO_COORDINATE,
    'ON_PROJECTILE_REACH.projectile_chr_angel2_s3_start': NO_COORDINATE,
    'ON_UNIT_BORN.token_10056_angel2_target': NO_COORDINATE,
    'ON_UNIT_DEAD.token_10056_angel2_target': NO_COORDINATE,
  },
  char_1052_kalts2: {
    'ON_UNIT_BORN.token_10068_kalts2_mtship': NO_ANCHOR,
    'ON_ABILITY_START.char_1052_kalts2.T.-1': NO_ANCHOR,
    'ON_PROJECTILE_REACH.projectile_chr_kalts2_s3_2': NO_ANCHOR,
    'ON_BUFF_START.kalts2_respawn_range': NO_ANCHOR,
    // S2's HealAlly child (op-kalts2.js s2CanAttack): with no enemy to select in her y-11
    'ON_ABILITY_ON.char_1052_kalts2.attack.4.2': 'S2 shoots an ally only with no enemy in her range, and the dummies stand until her 10 S2 shots are spent',
    'ON_PROJECTILE_REACH.projectile_chr_kalts2_s2_heal': 'S2\'s shot at an ally (its heal\'s impact, audio.js _healImpact), and only with no enemy in her range while S2 runs',
    'ON_PROJECTILE_STOP.projectile_chr_kalts2_s2_sub_heal': 'S2\'s shot at an ally (its heal\'s impact, audio.js _healImpact), and only with no enemy in her range while S2 runs',
  },
  char_4202_haruka: {
    // T1: a bubble breaks 0.5 s after an enemy's damage lowered its holder's HP; S3 levitates that enemy
    'ON_CUSTOM_TRIGGER.haruka_shield_break_ally': `a bubble breaks on an enemy's damage to its holder (op-haruka.js T1), and ${NO_HIT}`,
    'ON_BUFF_START.haruka_shield_start_enemy': `S3 levitates the enemy whose damage set a bubble off, and ${NO_HIT}`,
    'ON_BUFF_TRIGGER.haruka_shield_start_enemy': `the damage ticks on that levitated enemy (S3), and ${NO_HIT}`,
    'ON_CUSTOM_TRIGGER.haruka_shield_break_enemy': `that levitation's end (S3), and ${NO_HIT}`,
  },
  char_4217_makoto: {
    'ON_CUSTOM_TRIGGER.makoto_skill_02_execute': 'S2 塔纳托斯 knocks out a feared enemy under kill_atk_scale × ATK HP, and the dummies keep 1e9 HP',
    // the switch to 俄耳甫斯: a lethal hit on his S3 <替身>
    'ON_CUSTOM_TRIGGER.makoto_skill_03_2_range_appear': `S3 switches to 俄耳甫斯 on a lethal hit, and ${NO_HIT}`,
    'ON_CUSTOM_TRIGGER.makoto_skill_03_heal_hit': `S3 俄耳甫斯's heals, after the switch on a lethal hit, and ${NO_HIT}`,
  },
  char_1034_jesca2: {
    // a Spine event value of her model's clips (render/spine.js → AudioManager.spineEvent)
    'ON_SPINE_EVENT_TRIGGER.char_1034_jesca2.skill_1': SPINE,
    'ON_SPINE_EVENT_TRIGGER.char_1034_jesca2.skill_3': SPINE,
  },
  char_1042_phatm2: {
    'ON_ABILITY_START.sktok_phatm2_encdool_2.extra.0': `the Boom of 本能的召唤: an enemy it lures reaches it (op-phatm2.js \`callBoom\`), and ${NO_MOVE}`,
  },
  char_4244_tocka: {
    'ON_BUFF_SHOW_EFFECT.tocka_s1_shield_start_audio': `S1's 屏障 starts on the first damage its ally takes, and ${NO_HIT}`,
    'ON_PROJECTILE_HIT.projectile_chr_tocka_s2': `S2's shot flies to the latest deployed other operator (none: she takes it herself, no shot), and ${ALONE}`,
    'ON_BUFF_START.tocka_s3_trigger_start_audio': `S3 puts its effect on an operator of her range but herself, and ${ALONE}`,
    'ON_BUFF_SHOW_EFFECT.tocka_s3_bonus_start_audio': `S3's effect goes off as its holder (not she) starts a skill, and ${ALONE}`,
  },
  char_4204_mantra: {
    'ON_CUSTOM_TRIGGER.mantra_s_1_proj_element': 'S1\'s rider on an enemy in its 神经 burst, and the runs\' three S1 shots (15 % of each as 神经 损伤) fill no dummy\'s gauge',
    'ON_CUSTOM_TRIGGER.mantra_s_3_element': `S3's 溢出麻痹 needs 麻痹 above the cap 2: her cast gives 2, the next grant comes as another operator of her range starts a skill, and ${ALONE}`,
  },
  char_4072_ironmn: {
    // 铁钳号·原型机 (S3's device): its skill charges only from the attacks that select it, after every real enemy (嘲讽 −2)
    'ON_ABILITY_START.sktok_ironmn_pile3': '铁钳号·原型机 gains SP only from attacks at it, and an attack takes it only with no real enemy (嘲讽 −2): the dummies stand till the kill phase, and then its skill has no enemy',
    'ON_PROJECTILE_REACH.projectile_chr_ironmn_pile3': '铁钳号·原型机\'s shot — its skill is never cast (the START above)',
  },
  char_4133_logos: {
    'ON_CUSTOM_TRIGGER.logos_s1_kill': `S1 executes an enemy of his range under kill_atk_scale × ATK HP, and ${DUMMY_HP}`,
    'ON_PROJECTILE_BORN.projectile_chr_logos_s1_2': `the shot leaving an enemy S1 executed, and ${DUMMY_HP}`,
  },
  char_4098_vvana: {
    'ON_SPINE_EVENT_TRIGGER.char_4098_vvana.Audio_Attack_S1': SPINE,
    // vvana_s_3[check]: from the second S3 of a deployment its attacks are mode 4 S3_2 (fx vvanaS3Later)
    'ON_ABILITY_START.char_4098_vvana.attack.4': 'S3\'s second cast of a deployment (mode 4 S3_2), and the runs cast each skill once',
    'ON_ABILITY_HIT.char_4098_vvana.attack.4': 'S3\'s second cast of a deployment (mode 4 S3_2), and the runs cast each skill once',
    'ON_BUFF_SHOW_EFFECT.ON_VVANA_ENHANCE_S3': 'S3\'s second cast of a deployment (mode 4 S3_2), and the runs cast each skill once',
    'ON_BUFF_START.ON_VVANA_ENHANCE_S1': 'S1\'s 蓄力 mode needs both charges stored, and the runs\' S1 fires at the dummies at every charge',
    'ON_BUFF_SHOW_EFFECT.ON_VVANA_ADD_BLOCK': 'T2\'s 护盾 comes from an attack on an elite or a leader, and the dummies are neither',
  },
  char_4132_ascln: {
    'ON_CUSTOM_TRIGGER.ASCLN_S_2_BOMB': `an enemy of her range knocked out while S2 runs, and ${DUMMY_HP} until the skill is over`,
  },
  char_4037_demetr: {
    'ON_UNIT_DEAD.token_10065_demetr_dmtpos': 'his S3\'s end withdraws 牵绊 without a death (RespawnEnd WithdrawTokens, _switchToDeadState false: docs/rules/sim.md 「죽음인 퇴장과 조용한 퇴장」); only a knock-out of it sounds, and no dummy deals damage',
    'ON_ABILITY_START.skchr_demetr_3.extra.1': 'S3\'s next 【移动】 (FlyToTargetSecond): 1 s without his damage or the elite he attacked last falling — he hits a dummy all along, and the dummies are no elites',
  },
  char_4226_veen: {
    // the trait: she stores an energy only with no valid target (every enemy of her range under her 战争技艺), 3 make one 转置能量
    'ON_PROJECTILE_HIT.projectile_chr_veen_merged': 'a 转置能量 merges from 3 stored energies, and she stores only when every enemy of her range carries her 战争技艺: five dummies keep one unmarked (one store, at her deployment)',
    'ON_PROJECTILE_HIT.projectile_chr_veen_s2_merged': 'S2\'s 转置能量 — no 转置能量 merges (the line above)',
  },
  char_1051_headb2: {
    'ON_CUSTOM_TRIGGER.headb2_highland_aoe': 'the 高台 splash needs a 高台 within 1.0 of her target, and the dummy she fights (10,6) has none around it (the field\'s 高台 rows end at row 8)',
    'ON_SPINE_EVENT_TRIGGER.char_1051_headb2.s3_attack_audio_1': SPINE,
    'ON_SPINE_EVENT_TRIGGER.char_1051_headb2.s3_attack_audio_2': SPINE,
    'ON_SPINE_EVENT_TRIGGER.char_1051_headb2.s3_attack_audio_3': SPINE,
    'ON_SPINE_EVENT_TRIGGER.char_1051_headb2.s3_attack_audio_4': SPINE,
    'ON_SPINE_EVENT_TRIGGER.char_1051_headb2.s3_attack_audio_5': SPINE,
  },
  char_2025_shu: {
    // the trait: her normal attack is a melee strike on her own tile (range 0-1)
    'ON_ABILITY_START.char_2025_shu.attack': 'her normal attack strikes only an enemy on her own tile (one she blocks), and the dummies stand beside her',
    'ON_ABILITY_HIT.char_2025_shu.attack': 'her normal attack strikes only an enemy on her own tile (one she blocks), and the dummies stand beside her',
    'ON_ABILITY_ON.char_2025_shu.attack.2.2': 'S3\'s Heal child: an attack with no target heals (S3 备注), and the dummies stand in her S3 range until it ends',
    'ON_BUFF_TRIGGER.shu_s_3[enemy][mark]': `S3 puts a marked enemy back once it walked far from its tile, and ${NO_MOVE}`,
  },
  char_416_zumama: {
    // the trait: no SP while she blocks nobody, so the runs never cast her skills
    'ON_SKILL_START.skchr_zumama_2': 'she gains no SP while she blocks nobody (her trait), and the dummies stand beside her unblocked: no skill of hers is cast',
    'ON_ABILITY_HIT.char_416_zumama.attack.1': 'S2\'s attacks — no skill of hers is cast (she blocks nobody)',
    'ON_SKILL_START.skchr_zumama_3': 'she gains no SP while she blocks nobody (her trait), and the dummies stand beside her unblocked: no skill of hers is cast',
    'ON_ABILITY_HIT.char_416_zumama.attack.2': 'S3\'s attacks — no skill of hers is cast (she blocks nobody)',
    'ON_ABILITY_START.skchr_zumama_3': 'S3\'s cast — no skill of hers is cast (she blocks nobody)',
    'ON_SKILL_FINISH.skchr_zumama_3': 'S3\'s end — no skill of hers is cast (she blocks nobody)',
    'ON_SPINE_EVENT_TRIGGER.char_416_zumama.skill': SPINE,
  },
  char_4046_ebnhlz: {
    'ON_ABILITY_ON.char_4046_ebnhlz.attack.2': 'S3 attacks only an elite or leader enemy, and the dummies are of the normal level',
    'ON_PROJECTILE_HIT.projectile_chr_ebnhlz_s3_elite': 'S3 attacks only an elite or leader enemy, and the dummies are of the normal level',
  },
  char_293_thorns: {
    // the 领主 trait: his melee ability (combat) strikes an enemy he blocks
    'ON_ABILITY_ON.char_293_thorns.combat': 'his melee strike (combat) is at an enemy he blocks, and the dummies never walk into his block',
    'ON_ABILITY_HIT.char_293_thorns.combat': 'his melee strike (combat) is at an enemy he blocks, and the dummies never walk into his block',
    'ON_BUFF_START.thorns_s_2[audio]': `S2's Thorn cast is set off by 普通伤害 an enemy deals him, and ${NO_HIT}`,
    'ON_ABILITY_ON.char_293_thorns.combat.2': 'S3\'s melee strike (combat) is at an enemy he blocks, and the dummies never walk into his block',
    'ON_ABILITY_HIT.char_293_thorns.combat.2': 'S3\'s melee strike (combat) is at an enemy he blocks, and the dummies never walk into his block',
  },
  char_4009_irene: {
    'ON_SPINE_EVENT_TRIGGER.char_4009_irene.Skill_3_Attack': SPINE,
  },
  char_400_weedy: {
    // until 2026-12-04 her cannon's 液氮炮 counted as her damage and sounded this while S1 waited for its strike
    'ON_ABILITY_HIT.skchr_weedy_1': 'S1\'s strike hits the enemies she blocks, and the dummies never walk into her block',
  },
  char_1031_slent2: {
    'ON_BUFF_START.slent2_shallow_grave_audio': `S3 keeps an operator of her range alive on lethal damage, and ${NO_HIT}`,
  },
  char_1020_reed2: {
    'ON_PROJECTILE_REACH.projectile_chr_reed2_aoe_effect': 'S3\'s spread goes off when an enemy holding its mark falls while S3 runs, and the runs kill the dummies after the skill\'s end',
  },
  // 止颂 (2026-12-14)
  char_4229_aphris: {
    'ON_CUSTOM_TRIGGER.aphris_atk_change_dir': 'only with a 中继器 on her path (AphrisAudioBehaviour): test/content/op_aphris.test.js 「the sounds of her path」',
    'ON_CUSTOM_TRIGGER.skchr_aphris_2_change_dir': 'only with a 中继器 on her path (AphrisAudioBehaviour): test/content/op_aphris.test.js 「the sounds of her path」',
    'ON_CUSTOM_TRIGGER.skchr_aphris_3_change_dir': 'only with a 中继器 on her path (AphrisAudioBehaviour): test/content/op_aphris.test.js 「the sounds of her path」',
  },
  char_2012_typhon: {
    'ON_SPINE_EVENT_TRIGGER.char_2012_typhon.draw_bow': SPINE,
    'ON_SPINE_EVENT_TRIGGER.char_2012_typhon.skill_storage': SPINE,
  },
  char_4080_lin: {
    'ON_BUFF_START.lin_t_1[audio]': `her 琉璃璧 breaks on a hit over 200, and ${NO_HIT}: test/content/op_lin.test.js sees its 'lin:burst' events`,
  },
  char_4011_lessng: {
    'ON_BUFF_START.lessng_s3_special_audio': 'S3 cast under an 异常状态 (lessng_s3[anti]\'s damaging branch, op-lessng.js startK): the dummies inflict none — test/content/op_lessng.test.js casts it so',
  },
};
