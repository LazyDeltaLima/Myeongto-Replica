// test/render/fx-bindings.test.js — the hand-written effect tables of render/ checked against the binding table
// (docs/rules/fx.md 「바인딩 표」, maintainer decision 2026-10-22). Each `cite`d entry (render/fx/cite.js) names the client key
// it stands for; the rows of that key (tools/assets/fx-templates.json, tracked; public/assets/local/fx/bindings.json, the
// client-only rows, git-ignored) must hold the entry's prefabs with a lifetime and a side that agree — or the entry is in
// KNOWN with the reason. The template rows nothing in render/ plays are listed in UNPLAYED (local: it needs the extracted
// effects). Without the client-only rows only what the template rows show is judged (test/helpers/fxBindings.js judge).

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { familySource } from '../helpers/sourceFamily.js';
import { loadTables, handEntries, judge, unplayed, renderNames, planTpls } from '../helpers/fxBindings.js';
import { buildPlays, PLAYS_FILE } from '../../tools/build-fx-plays.mjs';
import { KIT_OFFICIAL } from '../../public/js/render/fx/kitofficial.js';
import { KEY_FX, HINT_FX, SOURCE_FX, LAYER_FX, STACK_FX, END_FX, STATUS_FX } from '../../public/js/render/fxstatus.js';
import { PLAYS as FIXED } from '../helpers/fxPlays.js';
import { UNPLAYED_LOCAL } from './fx-unplayed-local-list.js';
import { TALENT_ALWAYS, SKILL_HELD, SKILL_EDGE, NOTE_FX } from '../../public/js/render/fxmap.js';

const T = loadTables();
const LOCAL = !!T.local;

/**
 * fxgame.js: the prefab names its functions hold (not the KIT_OWNED list: kitofficial.js plays those) → the client key
 * each stands for. Checked like the tables' cites (presence only: the functions decide the lifetime).
 */
const FXGAME = {
  token_wang_skill_01_hit: 'projectile_chr_wang_stone1', token_wang_skill_02_hit: 'projectile_chr_wang_stone2',
  token_wang_skill_02_hit_02: 'projectile_chr_wang_stone2', token_wang_skill_03_hit: 'projectile_chr_wang_stone3',
  token_wang_skill_03_hit_02: 'projectile_chr_wang_stone3',
  token_wang_birth_01_buff: 'token_10064_wang_stone1', token_wang_01_buff: 'token_10064_wang_stone1',
  token_wang_passive_01_line: 'token_10064_wang_stone1',
  wang_passive_01_buff: 'projectile_chr_wang_stone1', wang_passive_01_buff_02: 'projectile_chr_wang_stone1',
  wang_passive_01_start: 'char_2027_wang/Modes/Default/Body/GeneralAbilities/SpawnToken/BuildStone',
  screen_desert_up_to_down: 'sand_storm[camera_effect]', screen_desert_down_to_up: 'sand_storm[camera_effect]',
  screen_desert_right_to_left: 'sand_storm[camera_effect]', screen_desert_left_to_right: 'sand_storm[camera_effect]',
  map_desert_02_left: 'sand_storm[trap]',
  yu_skill3_range_01_root: 'skchr_yu_3', yu_skill3_range_01: 'skchr_yu_3', yu_skill3_range_01_R: 'skchr_yu_3',
  yu_skill3_range_01_L_end: 'skchr_yu_3', yu_skill3_range_01_R_end: 'skchr_yu_3', yu_skill3_annex_01: 'skchr_yu_3/Aura/EnemyAura',
  whitw2_skill_03_token_trail_01: 'projectile_chr_whitw2_funnel_s3_1', whitw2_skill_03_token_hit_01: 'whitw2_s3_p[create_projectile]',
  common_buff_parry_01: 'DefaultEffects.BLOCK', mudrok_buff_01_hit: 'mudrok_t_1',
  common_firedamage_hit: 'ep_break_fire_enemy', common_waterElementExplosion: 'ep_break_water_char',
  common_waterdamage_hit: 'ep_break_water_enemy', common_darkdamage_hit: 'ep_break_dark_enemy',
  common_nerve_injury_01_hit: 'ep_break_sanity_char',
  clemnt_skill_02_bullet_01: 'projectile_chr_clemnt_s2_lr', clemnt_skill_02_bullet_02: 'projectile_chr_clemnt_s2_ud',
  clemnt_skill_02_bullet_range_01: 'projectile_chr_clemnt_s2_range',
  clemnt_skill_02_mark_01: 'clemnt_s2[emit_projectile]', clemnt_skill_02_mark_02: 'clemnt_s2[sync_passenger_info]',
  clemnt_skill_02_mark_enemy: 'clemnt_s2[projectile_hit]', clemnt_skill_03_Mark_all_01: 'projectile_chr_clemnt_s3',
  kalts2_skill_02_range_heal_01: 'projectile_chr_kalts2_s2_heal', kalts2_skill_02_range_damage_01: 'projectile_chr_kalts2_s2_dmg',
  kalts2_skill_02_indicator_heal_01: 'projectile_chr_kalts2_s2_heal', kalts2_skill_02_range_damage_01_delay: 'projectile_chr_kalts2_s2_heal',
  kalts2_skill_02_indicator_damage_01: 'projectile_chr_kalts2_s2_dmg', kalts2_skill_02_range_heal_01_delay: 'projectile_chr_kalts2_s2_dmg',
  kalts2_skill_03_teleport_01: 'char_1052_kalts2/Others/Direction/Talents/-1', kalts2_skill_03_teleport_trail_01: 'projectile_chr_kalts2_s3_2',
  kalts2_skill_03_teleport_end_01: 'char_1052_kalts2/Others/Direction/CommonAbility/RespawnBorn',
  aglna2_skill_03_fly_trail_01: 'char_1015_aglna2/Modes/S3Move/Body/GeneralAbilities/Ability0', aglna2_skill_03_buff_right_01: 'aglna2_s_3[mode]',
  aglna2_skill_02_fly_trail_up_01: 'skchr_aglna2_2', aglna2_skill_02_fly_range_01: 'skchr_aglna2_2',
  aglna2_skill_02_fly_end_01: 'skchr_aglna2_2', aglna2_skill_02_fly_end_02: 'skchr_aglna2_2', aglna2_skill_02_fly_end_03: 'skchr_aglna2_2',
  token_aglna2_agairp_01: 'token_10071_aglna2_agairp/Others/Direction/CommonAbilities/Passive',
  phatm2_skill_03_prison_01: 'token_phatm2_mndclv[passive]', token_encdool_skill_02_range_02: 'token_phatm2_encdool_kill',
  token_encdool_skill_02_debuff_01: 'token_phatm2_encdool_target',
  svash2_skill_03_trail_02: 'projectile_chr_svash2_s3_bird_self', archet_skill_02_trail_02: 'projectile_chr_archet_s2',
  svash2_skill_03_trail_right_01: 'projectile_chr_svash2_s3_bird', svash2_skill_03_trail_left_01: 'projectile_chr_svash2_s3_bird',
  vigil_token_start: 'token_10028_vigil_wolf/Modes/Recharge/Body/Talents/1', vigil_token_ghost: 'token_10028_vigil_wolf/Modes/Recharge/Body/Talents/1',
  vigil_token_sub_start_1: 'vigil_wolf_t_1_enhance[holder]', vigil_token_sub_die_1: 'vigil_wolf_t_1[listener]',
  vigil_token_die: 'vigil_wolf_t_1[listener]', vigil_token_buff_1: 'vigil_wolf_t_1[block_cnt]',
  vigil_token_sub_attack_1: 'token_10028_vigil_wolf/Modes/Default/Body/Attack', vigil_token_skill_02_ready: 'vigil_s_2',
  vigil_token_skill_02_hint: 'vigil_wolf_s_2', vigil_token_heal: 'vigil_wolf_s_1[enhance]',
  vigil_token_attack_hit_1: 'vigil_wolf_hit_effect', vigil_token_attack_hit_extra: 'vigil_wolf_hit_effect',
  chen3_skill_02_hit_01: 'skchr_chen3_2', wisdel_bomb_01_hit: 'wisdel_t_1[projectile_shock]',
  reed2_debuff_boom_01: 'skchr_reed2_3',
  lemuen_skill_03_crosshair_01: 'lemuen_proj_s3_effect', lemuen_skill_03_trail_01: 'projectile_chr_lemuen_s3_aim',
  lemuen_skill_03_crosshair_range: 'projectile_chr_lemuen_s3', lemuen_skill_03_crosshair_02: 'projectile_chr_lemuen_s3_aim',
  lemuen_skill_03_hit_01: 'projectile_chr_lemuen_s3_attack', lemuen_skill_03_trail_02: 'projectile_chr_lemuen_s3_attack',
};

/**
 * Known disagreements, 'TABLE entry|prefab' (prefab '*': the entry's keys have no row) → [kind, reason]. A bug candidate
 * stays here until it is fixed (then the line goes) or judged (the reason says why the hand entry is right).
 */
const KNOWN = {
  'KIT_OFFICIAL candle.etlchi|etlchi_skill_03_ghosting_01': ['missing', 'the overrideEffectKey of entlec_effect, a buff etlchi_s3[to_enemy]\'s SummonEnemiesOnAttackRange puts on the summoned 心烛 through `_buffsUseTargetAsSource` — a node list tools/build-fx-templates.mjs does not read, so no buff row'],
  'KIT_OFFICIAL candle.etlchi|etlchi_skill_03_line_01': ['life', 'entlec_a[line_effect_core] CreateLineEffect at ON_BUFF_START creates it once; the prefab is `_holdByOwner` (extract face.hold), so it stays while both stand, as drawn'],
  'KIT_OFFICIAL lock.lemuen|lemuen_skill_02_trail_01': ['life', 'lemuen_s2_aim_attack[effect] CreateLineEffect at ON_BUFF_START creates it once; the prefab is `_holdByOwner` (extract face.hold), so it stays while the aim buff does — until the aim ends (\'lemuenAim\' on 0)'],
  'KIT_OFFICIAL hit.blkkgt|blkkgt_skill_02_hit_2': ['life', 'blkkgt_s_2[blocked] / [not_blocked] are INFINITY in name only: their template blkkgt_s_2[dot] finishes them after its trig_cnt slashes (CheckTriggerable), and the sim deals those at once — played once, for the prefab\'s own duration [추정]'],
  'KIT_OFFICIAL link.halo2|halo2_skill_03_buff_02': ['target', 'the row has the ability\'s owner; LockTargetAbility puts its `_buff` halo2_s_3_link on each enemy it locks (2026-12-26)'],
  'KIT_OFFICIAL whitw2Drones.whitw2|whitw2_skill_03_mark_01': ['target', 'the row\'s OWNER is the wolf projectile whose MovementController holds it: `_traceTargetBuff` goes onto the enemy it chases (2026-10-24, 묶음 S8)'],
  'KIT_OFFICIAL whitw2Drones.whitw2|whitw2_skill_03_mark_02': ['target', 'the attached wolf projectile\'s buff whitw2_s3_p[aura_effect] (its OWNER) sits on the enemy it holds'],
  'KIT_OFFICIAL airstrike.angel2|angel2_skill_3_begin_start_001': ['life', 'S3FireToToken `_castEffects` hold for the cast; an empty prefab, played once'],
  'STACK_FX rmixer:t1|rmixer_buff_02': ['missing', 'swapped in by rmixer_buff_01\'s own SwitchableEffectByBuffStackCnt (a component of the prefab), not a buff row'],
  'KEY_FX ab:ancientAwe|*': ['untabled', '扎罗\'s AuraAbility buff enemy_wlfmster_fear (its prefab, enemy-modes.json) goes onto the operators: the binding table holds the charpacks\' rows only'],
  'KEY_FX item:dualArm|*': ['untabled', '双模机械臂\'s global buff (the client\'s [uc]globalbuffs prefab) and the mode\'s buff templates: the binding table holds the pool operators\' rows only (묶음 S12)'],
  'KEY_FX item:cauldron|*': ['untabled', 'as item:dualArm — 天师古鼎\'s act1autochess_acarm077_buff [attr]'],
  'KEY_FX item:yanDagger|*': ['untabled', 'as item:dualArm — 炎国短刀\'s act1vautochess_acarm024_buff (this season\'s eff_acarm040, 묶음 U)'],
  'KEY_FX item:accel|*': ['untabled', 'as item:dualArm — 有限加速器\'s act1vautochess_acarm037_buff (this season\'s eff_acarm052, 묶음 U)'],
  'KEY_FX item:turboGlove|*': ['untabled', 'as item:dualArm — 规程\'s 灵巧涡轮手套: the CN template act3autochess_equip_acarm132_global_buff[atk_speed] (test/render/season-equip-fx checks it)'],
  'KEY_FX item:kineticMax|*': ['untabled', 'as item:turboGlove — 动能加速器\'s act3autochess_equip_acarm149_global_buff'],
  'KEY_FX item:reaperScythe|*': ['untabled', 'as item:turboGlove — 汲取者之镰\'s act3autochess_equip_acarm154_global_buff'],
  'KEY_FX ab:exposed|*': ['untabled', 'weak[limit] is a BuffDB buff (loadFromDB): its overrideEffectKey buff_weak[limit] is in the client buff table (gamedata buff_table), not a template row'],
  'HINT_FX weak[limit]|*': ['untabled', 'as KEY_FX ab:exposed'],
  'HINT_FX doze[inf]|*': ['untabled', 'as KEY_FX ab:exposed — the row doze[inf] (overrideEffectKey buff_doze)'],
  'HINT_FX disarmed_and_cant_use_skill|*': ['untabled', 'as KEY_FX ab:exposed — that row (overrideEffectKey common_disarm_01)'],
  'HINT_FX act3autochess_bond_eff_sargon_power[tile_buff][slow_down][internal]|*': ['untabled', '规程 萨尔贡 6\'s 流沙 迟钝: the shared template slow_down creates `{0}[internal]` (overrideEffectKey common_slow_01) — a 规程 bond template: the binding table holds the charpacks\' rows only (2026-11-14)'],
  'HINT_FX act3autochess_bond_eff_sargon_power[tile_buff][unmovable]|*': ['untabled', 'as the 流沙 迟钝 — [mag_damage]\'s CreateBuff (overrideEffectKey common_unmovable_01)'],
  'STACK_FX palsy|*': ['untabled', 'as KEY_FX ab:exposed — palsy[stack] (overrideEffectKey common_061_numb_01, its prefab switching to _02 / _03 by the stacks)'],
  'KEY_FX ab:natureWeak|*': ['untabled', '纠缠藤蔓\'s enemy_smgia_t_weak (an enemy buff template): weak[limit] as KEY_FX ab:exposed, and its enemy_smgia_weak[effect] — the binding table holds the charpacks\' rows only'],
  'KEY_FX ethan_e_trait[slowdown]|*': ['untabled', '에단\'s AMB-X: the AuraAbility of the module part ethan_equip_1_*_p1 (battle/prefabs/[uc]equips.ab) — the binding table holds no module part'],
  'KEY_FX miuzki_e_trait[slowdown]|*': ['untabled', 'as KEY_FX ethan_e_trait[slowdown] — 미즈키\'s mizuki_equip_1_*_p1'],
  'KEY_FX ascln_e_tr|*': ['untabled', 'as KEY_FX ethan_e_trait[slowdown] — 아스카론\'s ascln_equip_1_*_p1'],
  'KEY_FX dminon_e_tr|*': ['untabled', 'as KEY_FX ethan_e_trait[slowdown] — 테리토리야\'s dminon_equip_1_*_p1 (CN client)'],
  'KEY_FX ab:dsfullSpeed|*': ['untabled', '蕴核饲育者\'s dsfull_tr_1[derived][n] (an enemy buff template, ON_OWNER_KILLED) gives the child it summons dsfull_tr_1[speed_up] (enemy_dsfull_buff_03): the binding table holds the charpacks\' rows only'],
  'KEY_FX terrain:smog|*': ['untabled', '排气格栅\'s tile buff tile_smog (battle/prefabs/[uc]tiles.ab BuffTile `_buffs`, overrideEffectKey common_invisible_02): the binding table holds no tile prefab\'s buffs'],
  'KEY_FX terrain:grassland|*': ['untabled', '规程 草地\'s dule_grassland[invisible] (buff template tile_duel_grassland, overrideEffectKey common_079_stealth_01): the template table holds the operators\' templates only'],
  'KEY_FX relic:rogue_1_relic_m10:shown|*': ['untabled', '临界 relic “刀舞”: the 集成战略 relic\'s blackboard `effect` names the prefab (roguelike_topic_table) for its ability EmptyEffect → override_effect (the client\'s [uc]dynamicabilities prefab): the binding table holds no relic\'s blackboard'],
  'KEY_FX relic:rogue_3_relic_fight_8:shown|*': ['untabled', 'as KEY_FX relic:rogue_1_relic_m10:shown — 凝冰砥石'],
  'KEY_FX relic:rogue_2_relic_fight_158:shown|*': ['untabled', 'as KEY_FX relic:rogue_1_relic_m10:shown — 生还者合约'],
  'KEY_FX relic:rogue_4_relic_fight_20:shown|*': ['untabled', 'as KEY_FX relic:rogue_1_relic_m10:shown — 无惧之刃'],
  'KEY_FX relic:rogue_2_relic_fight_133:for|*': ['untabled', '铁卫-临时要塞: its global buff\'s prefab (the client\'s [uc]globalbuffs) names the effect (`overrideEffectKey` rogue_2_relic_fight_133_buff): the binding table holds no global buff\'s prefab'],
  'KEY_FX relic:rogue_6_relic_artifact_7:shown|rogue_6_relic_artifact_7_buff': ['life', '仇名录\'s global buff creates it once at ON_BUFF_START; the prefab loops and is `_holdByOwner` (extract face.hold), so it stays until its operator leaves the field'],
  'KEY_FX ab:aweAura|*': ['untabled','扎罗\'s FearAura AuraAbility `_effects` (its prefab, enemy-modes.json `auraNested`): the binding table holds the charpacks\' rows only'],
  'KIT_OFFICIAL burst.wisdel|*': ['untabled', '위셔델\'s shade strikes through its skill prefab sktok_wisdel_wward and projectile_chr_wisdel_token: the binding table holds no row of a token\'s skill prefab'],
  'KIT_OFFICIAL obelisk.beewax|*': ['untabled', '비즈왁스\'s 沙之碑 casting its skill sktok_beewax (`_castEffects` token_beewax_skill_02_range): the binding table holds no row of a token\'s skill prefab'],
  'KIT_OFFICIAL refresh.mlyss|token_10030_mlyss_wtrman_split_start_01': ['missing', '뮤엘시스\'s casting 流形: sktok_mlyss_wtrman_3/SpawnTokenS3 `_castEffects` — the binding table holds no row of a token\'s skill prefab (its other cite, the refill, has rows)'],
  'DEPLOY_FX DEPLOY_FX|*': ['untabled', 'the client\'s default effects (DefaultEffects), not a binding row'],
  'fxgame screen_desert_up_to_down|screen_desert_up_to_down': ['missing', 'sand_storm[camera_effect] creates screen_desert_*_empty (SwitchDirection branches), a wrapper whose `_effects` is this looping prefab (not extracted itself): the hand plays the inner one'],
  'fxgame screen_desert_down_to_up|screen_desert_down_to_up': ['missing', 'as screen_desert_up_to_down'],
  'fxgame screen_desert_right_to_left|screen_desert_right_to_left': ['missing', 'as screen_desert_up_to_down'],
  'fxgame screen_desert_left_to_right|screen_desert_left_to_right': ['missing', 'as screen_desert_up_to_down'],
  'fxgame yu_skill3_range_01_root|yu_skill3_range_01_root': ['missing', '余 S3 wall pieces: picked by name in fxgame.js yuWallPieces; no client field names them'],
  'fxgame yu_skill3_range_01|yu_skill3_range_01': ['missing', 'as yu_skill3_range_01_root'],
  'fxgame yu_skill3_range_01_R|yu_skill3_range_01_R': ['missing', 'as yu_skill3_range_01_root'],
  'fxgame yu_skill3_range_01_L_end|yu_skill3_range_01_L_end': ['missing', 'as yu_skill3_range_01_root'],
  'fxgame yu_skill3_range_01_R_end|yu_skill3_range_01_R_end': ['missing', 'as yu_skill3_range_01_root'],
  'fxgame token_wang_01_buff|token_wang_01_buff': ['missing', '望\'s stone glow: not in the stone token\'s fields (maintainer capture 2026-10-07)'],
  'fxgame token_wang_passive_01_line|token_wang_passive_01_line': ['missing', '望\'s link line: not in the stone token\'s fields (maintainer capture 2026-10-07)'],
  'fxgame common_buff_parry_01|*': ['untabled', 'the client\'s default block effect (a shield buff without `_specifyBlockEffect`)'],
  'fxgame mudrok_buff_01_hit|*': ['untabled', 'mudrok_t_1\'s charpack blackboard `effect`, not an effect field'],
  'fxgame kalts2_skill_02_indicator_heal_01|kalts2_skill_02_indicator_heal_01': ['missing', '凯尔希·思衡托 S2 follow-up shot: not in projectile_chr_kalts2_s2_* fields [추정: emitted by the range prefab]'],
  'fxgame kalts2_skill_02_range_damage_01_delay|kalts2_skill_02_range_damage_01_delay': ['missing', 'as kalts2_skill_02_indicator_heal_01'],
  'fxgame kalts2_skill_02_indicator_damage_01|kalts2_skill_02_indicator_damage_01': ['missing', 'as kalts2_skill_02_indicator_heal_01'],
  'fxgame kalts2_skill_02_range_heal_01_delay|kalts2_skill_02_range_heal_01_delay': ['missing', 'as kalts2_skill_02_indicator_heal_01'],
  'fxgame aglna2_skill_02_fly_trail_up_01|aglna2_skill_02_fly_trail_up_01': ['missing', '予愿安洁莉娜 S2 flight (CN client): picked by direction in fxgame.js; no client field names it'],
  'fxgame aglna2_skill_02_fly_range_01|aglna2_skill_02_fly_range_01': ['missing', 'as aglna2_skill_02_fly_trail_up_01'],
  'fxgame aglna2_skill_02_fly_end_01|aglna2_skill_02_fly_end_01': ['missing', 'as aglna2_skill_02_fly_trail_up_01'],
  'fxgame aglna2_skill_02_fly_end_02|aglna2_skill_02_fly_end_02': ['missing', 'as aglna2_skill_02_fly_trail_up_01 (also a trail\'s OnFinishEmitter child)'],
  'fxgame aglna2_skill_02_fly_end_03|aglna2_skill_02_fly_end_03': ['missing', 'as aglna2_skill_02_fly_trail_up_01'],
};

/** The template rows whose prefab nothing in render/ plays: 'key|prefab' → reason (test/helpers/fxBindings.js unplayed). */
const UNPLAYED = {
  // 谬因, 2026-12-30: the end of S3's charge, drawn with her path's lines (docs/rules/diy.md 「선발 추가 아프리사」)
  'aphris_sk3[charge-vfx]|aphris_skill_03_charge_01_end': 'unconditional',
  // 国度 (自选), 赫德雷 and 机械师 (规程 pieces), 2026-11-08: kit events not wired to their template rows yet (bundle fx-V)
  // 奥尔佳 and 阿米娅's 医疗 form (规程 pieces), 2026-11-08: S2's debuff on her target, the trait heal's hit — kit events not wired yet (bundle fx-V)
  // 铸铁 (a 规程 piece), 2026-11-10: 佣兵之韧's ASPD buff once her kill count is done — the kit's buff not wired to its row yet (bundle fx-V)
  // 묶음 S6 (2026-10-24) — condition rows left: a condition no sim event tells
  'nearl2_s_3[combo_effect]|nearl2_buff_01_start': 'condOther',   // 耀骑士临光 S3: CheckContainsCardBuff (a card's buff nearl2_t_1)
  'ines_t_2[effect2]|ines_range_02': 'cond',   // 伊内丝 T2 by her mode as the talent buff starts (S2's mode 1) [추정: its S2 talent re-creates it]
  // 佩佩's third module (CN client): its pepe_e_003_t[trigger] works on 生息演算 cards and treasure tiles
  // (BuffAoeTargetForPepeEquipSandbox, TresureTileSelector) — never reached in this mode
  'pepe_e_003_t[aoe]|pepe_skill_01_hit_01_optimize': 'unconditional',
  'pepe_e_003_t[aoe][finish]|pepe_skill_01_hit_01_optimize': 'unconditional',
  // 森蚺 RA-A's skill range: its buff needs a 生息演算 food buff (SandboxCheckHasFoodBuff), so never on a roster here
  'zumama_e_4|zumama_equipment_range_01': 'unconditional',
  'bgsnow_s3[eff_up]|token_bgsnow_subbow_skill_03_buff_01_up': 'directional',          // 鸿雪 the typewriter's S3 copy
  'bgsnow_s3[eff_down]|token_bgsnow_subbow_skill_03_buff_01_down': 'directional',
};

const entries = () => [
  ...handEntries(),
  ...Object.entries(FXGAME).map(([n, k]) => ({ table: 'fxgame', entry: n, src: [k].flat(), plays: [{ n }] })),
];

test('the template table: rows of the template source, in the row shape', () => {
  assert.ok(T.template.length > 300, 'tools/assets/fx-templates.json has its rows (node tools/build-fx-templates.mjs)');
  for (const r of T.template) {
    assert.equal(r.src, 'template');
    for (const f of ['key', 'moment', 'kind', 'fx']) assert.equal(typeof r[f], 'string', `${r.key}: ${f}`);
    assert.ok(Array.isArray(r.conds) && r.conds.every((c) => typeof c === 'string'), `${r.key}: conds are node names`);
  }
});

test('every hand-table entry cites the client key it stands for', () => {
  const none = [];
  for (const [ev, by] of Object.entries(KIT_OFFICIAL)) for (const [b, fn] of Object.entries(by)) if (!fn.src) none.push(`KIT_OFFICIAL ${ev}.${b}`);
  for (const [name, t] of Object.entries({ KEY_FX, HINT_FX, LAYER_FX, STACK_FX, END_FX, TALENT_ALWAYS, NOTE_FX })) {
    // (a STACK_FX `by` entry: each holder's own)
    for (const [k, v] of Object.entries(t)) for (const [c, e] of v.by ? Object.entries(v.by) : [[null, v]]) if (!e.src) none.push(`${name} ${k}${c ? `.${c}` : ''}`);
  }
  for (const [name, t] of Object.entries({ SKILL_HELD, SKILL_EDGE })) for (const [k, by] of Object.entries(t)) for (const [i, v] of Object.entries(by)) if (!v.src) none.push(`${name} ${k}.${i}`);
  for (const [k, per] of Object.entries(SOURCE_FX)) {
    for (const [b, v] of Object.entries(per)) if (!v.src && !Object.values(v).every((x) => x.src)) none.push(`SOURCE_FX ${k}.${b}`);
  }
  assert.deepEqual(none, []);
});

test("the cited keys' rows hold each entry's prefabs, lifetime and side (KNOWN aside)", () => {
  const got = {};
  let skipped = 0;
  for (const e of entries()) {
    const r = judge(e, T);
    if (r.skipped) { skipped++; continue; }
    for (const m of r.out) got[`${e.table} ${e.entry}|${m.n}`] = m.kind;
  }
  const unknown = Object.entries(got).filter(([k, kind]) => KNOWN[k]?.[0] !== kind).map(([k, kind]) => `${k}: ${kind}`);
  assert.deepEqual(unknown, [], 'fix the entry or its cite, or add it to KNOWN with the reason');
  // with the client-only rows every KNOWN line must still disagree (a fixed one leaves the list)
  if (LOCAL) assert.deepEqual(Object.keys(KNOWN).filter((k) => !got[k]), [], 'no longer a disagreement: drop it from KNOWN');
  else assert.ok(skipped >= 0);
});

test('the fxgame.js names are still in fxgame.js', () => {
  const src = familySource('public/js/render/fxgame.js');
  const { patterns } = renderNames();
  for (const n of Object.keys(FXGAME)) assert.ok(src.includes(`'${n}'`) || patterns.some((r) => r.test(n)), n);
});

test('the client-only rows nothing plays are exactly UNPLAYED_LOCAL', { skip: !(T.index && LOCAL) && 'needs the extracted effects and client-only rows' }, () => {
  const got = new Set(unplayed(T).filter((x) => x.src !== 'template').map((x) => `${x.key}|${x.fx}`));
  const diff = [...new Set([...got, ...Object.keys(UNPLAYED_LOCAL)])].filter((k) => got.has(k) !== k in UNPLAYED_LOCAL)
    .map((k) => `${k}: ${got.has(k) ? '(new: list it)' : '(played now: drop it)'}`);
  assert.deepEqual(diff, []);
  for (const [k, v] of Object.entries(UNPLAYED_LOCAL)) assert.match(v, /^(ok|todo): \S/, k);
});

test('the template rows nothing plays are exactly UNPLAYED', { skip: !T.index && 'needs the extracted effects (public/assets/local/fx/index.json)' }, () => {
  const got = Object.fromEntries(unplayed(T).filter((x) => x.src === 'template').map((x) => [`${x.key}|${x.fx}`, x.reason]));
  const diff = [...new Set([...Object.keys(got), ...Object.keys(UNPLAYED)])].filter((k) => got[k] !== UNPLAYED[k])
    .map((k) => `${k}: ${UNPLAYED[k] ?? '(new)'} → ${got[k] ?? '(played now: drop it)'}`);
  assert.deepEqual(diff, []);
});

test('a plan\'s `tpl` plays name keys the plan cites, each with plays in the tables', () => {
  const plays = buildPlays();
  for (const [ev, by] of Object.entries(KIT_OFFICIAL)) for (const [b, fn] of Object.entries(by)) {
    for (const k of planTpls(fn)) {
      assert.ok(fn.src.includes(k), `${ev}.${b}: tpl ${k} is not one of its cited keys`);
      if (LOCAL) assert.ok(plays.keys[k], `${ev}.${b}: tpl ${k} has no plays (no row without a condition at that moment)`);
    }
  }
});

test('a keyed status spec, an always-on talent and a note name a key they cite, each with plays in the tables', () => {
  const plays = buildPlays();
  const keys = [];
  const walk = (v, src, at) => {
    if (Array.isArray(v) && v[1] && typeof v[1] === 'object' && v[1].tpl) keys.push([at, v[1].tpl, src]);
    else if (v && typeof v === 'object' && !Array.isArray(v) && typeof v.tpl === 'string') keys.push([at, v.tpl, v.src || src]);   // a `stacked` entry
    else if (v && typeof v === 'object') for (const [k, x] of Object.entries(v)) walk(x, x?.src || src, `${at}.${k}`);
  };
  for (const [name, t] of Object.entries({ STATUS_FX, SOURCE_FX, KEY_FX, STACK_FX })) walk(t, null, name);
  // (a talent with `born` prefabs only — 凛御银灰's ON_OWNER_BORN 战鹰 — has no plays of its key: the born row is no role)
  for (const [id, t] of Object.entries(TALENT_ALWAYS)) if (!t.born) keys.push([`TALENT_ALWAYS.${id}`, t.tpl, t.src]);
  for (const [id, t] of Object.entries(TALENT_ALWAYS)) if (t.born) assert.ok(t.src?.includes(t.tpl), `TALENT_ALWAYS.${id}: ${t.tpl} is not one of its cited keys`);
  for (const [id, by] of Object.entries(SKILL_HELD)) for (const [i, t] of Object.entries(by)) for (const k of [t.tpl].flat()) keys.push([`SKILL_HELD.${id}.${i}`, k, t.src]);
  for (const [id, by] of Object.entries(SKILL_EDGE)) for (const [i, t] of Object.entries(by)) for (const k of [t.start, t.end].filter(Boolean)) keys.push([`SKILL_EDGE.${id}.${i}`, k, t.src]);
  for (const [m, n] of Object.entries(NOTE_FX)) for (const k of n.shots) keys.push([`NOTE_FX.${m}`, k, n.src]);
  assert.ok(keys.length >= 30);
  for (const [at, k, src] of keys) {
    assert.ok(src?.includes(k), `${at}: ${k} is not one of its cited keys`);
    if (LOCAL) assert.ok(plays.keys[k], `${at}: ${k} has no plays`);
  }
});

test('the tests\' fixed plays (test/helpers/fxPlays.js) are the tables\'', { skip: !LOCAL && 'needs the client-only rows' }, () => {
  const plays = buildPlays();
  const full = (p) => ({ held: [], once: [], end: [], ...p });
  for (const [k, p] of Object.entries(FIXED.keys)) assert.deepEqual(full(p), plays.keys[k], k);
});

test('public/assets/local/fx/plays.json is current (node tools/build-fx-plays.mjs)', { skip: !(LOCAL && existsSync(PLAYS_FILE)) && 'needs the client-only rows and the file' }, () => {
  assert.deepEqual(JSON.parse(readFileSync(PLAYS_FILE, 'utf8')), buildPlays(), 'run node tools/build-fx-plays.mjs');
});
