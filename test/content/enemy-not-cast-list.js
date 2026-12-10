// test/content/enemy-not-cast-list.js — enemy skills of the data (`skillCast` of data/enemies.json and the seasons'
// enemies.json) that the sim never casts as an enemy skill in this mode, each with why. Written once here and read by
// every coverage test that would otherwise list them as exceptions: the link lines (test/render/eskill-lasso-coverage, by
// the skill of the ability path) and the projectile-waiting casts (test/content/enemy-proj-wait-coverage). test/content/enemy-not-cast.test.js checks that each one is a skill of the data
// and that its enemy's kit builds no ability of that name, and that every one-clip skill of the data is built, sent by its
// kit, listed here or open there. Keys: `<enemy key> <skill, lower case>`.

export const NOT_CAST = Object.freeze({
  'enemy_10042_prtrop buildbridge': 'no bridges in this mode (content/enemies/invisible.js: stealth only)',
  'enemy_10042_prtrop_2 buildbridge': 'no bridges in this mode (content/enemies/invisible.js: stealth only)',
  'enemy_10098_crhro read': 'its kit casts no `read` (content/enemies/special.js)',
  'enemy_10099_crvln read': 'its kit casts no `read` (content/enemies/special.js)',
  'enemy_1223_dmech charge_gunctrl': 'no 伦蒂尼姆城防副炮 to charge in this mode (content/enemies/reborn.js kitMech)',
  'enemy_1223_dmech_2 charge_gunctrl': 'no 伦蒂尼姆城防副炮 to charge in this mode (content/enemies/reborn.js kitMech)',
  'enemy_10003_trwlpl_2 initeat': 'a talent only a stage that sets its mode starts (content/enemies/bounty.js)',
  'enemy_1535_wlfmster wildcalling': 'its kit builds no WildCalling (content/enemies/leaders.js kitWolfLord: 血债账款 / 【狂暴怒嗥】 not modelled)',
  'enemy_9012_acloon skill': '炎佑 runs its mode 2 only (shared/skill-modes.js ENEMY_RECORD_MODES); on our side it is a bond summon whose 祛恶之焰 is content/tokens.js yanyouKit (模式乙 Skill_2)',
  // One-clip skills (2026-12-10 sweep, test/content/enemy-not-cast.test.js) whose kit plays them as its attack: the skill's
  // clip, length and hit are its attack's (data `skillCast` = `attackAnim`), so the swing draws the cast
  'enemy_1045_hammer stuncombat': 'every (spCost+1)th attack stuns (enemies/archetypes.js kitStun3): its clip Attack 1.9 / 0.933 s is the attack\'s',
  'enemy_1045_hammer_2 stuncombat': '(as enemy_1045_hammer)',
  'enemy_1160_hvyslr stuncombat': 'every (spCost+1)th attack stuns (enemies/element.js, kitStun3): its clip Attack 1.4 / 0.667 s is the attack\'s',
  'enemy_1160_hvyslr_2 stuncombat': '(as enemy_1160_hvyslr)',
  'enemy_1272_nhtank pollutedrangedatk': 'its SP-2 attack (enemies/dot.js kitTank): the group\'s clip Attack 1 / 0.5 s is the attack\'s',
  'enemy_1272_nhtank_2 pollutedrangedatk': '(as enemy_1272_nhtank)',
  'enemy_1299_ymkilr invisiblecombat': 'the marked attack (enemies/invisible.js kitShadowKiller): its clip Attack 1.4 / 0.5 s is the attack\'s',
  'enemy_1299_ymkilr_2 invisiblecombat': '(as enemy_1299_ymkilr)',
  'enemy_1320_wdrrl_2 aoeattack': 'its first attack (enemies/special.js kitFirstAoe): its clip Attack 1.833 / 0.7 s is the attack\'s',
  'enemy_9037_aceel poweratk': 'the attack after the shield goes (bosses.js kitEel, `_castLikeAttack`): its clip Attack 1.367 / 0.967 s is the attack\'s',
  'enemy_9037_aceel_2 poweratk': '(as enemy_9037_aceel)',
  // … whose kit switches the form whose change clip (render/units.js FORMS) is the skill's clip
  'enemy_10065_ftzlc onfire': 'ignited: form OnFire, change 1to2 (enemies/element.js kitIgnitable)',
  'enemy_10141_xdpeng_2 switch': 'losing its egg: form Speed, change Die_3 (enemies/leaders.js)',
  'enemy_10116_ymgtop beginanim': 'spinning: form M1, change Skill_Begin (enemies/special.js)',
  'enemy_10116_ymgtop endanim': 'spinning ends: form M1\'s leave clip Skill_End (enemies/special.js)',
  'enemy_10081_mpplai changetob': 'form translator_fuchou, change A_Die_B (enemies/leaders.js kitTranslator)',
  'enemy_10081_mpplai changetoc': 'form translator_youling, change A_Die_C (enemies/leaders.js kitTranslator)',
  'enemy_10081_mpplai changetod': 'form translator_shushi, change A_Die_D (enemies/leaders.js kitTranslator)',
  'enemy_1425_lrcmra triggeranim': 'activated: form Originium, change Skill (enemies/special.js kitChimera)',
  'enemy_1425_lrcmra_2 triggeranim': '(as enemy_1425_lrcmra)',
  'enemy_1288_duskls bornanim': 'the ember begins: form husk, change Start, its 1 s guarded (enemies/archetypes.js husk `born`)',
  'enemy_1288_duskls_2 bornanim': '(as enemy_1288_duskls)',
  'enemy_1292_duskld bornanim': '(as enemy_1288_duskls)',
  'enemy_2025_syufo recoveranim': 'mode Normal\'s own skill, cast as it comes: form crawl, change Change (enemies/element.js kitSyufo)',
  // … not used in this mode
  'enemy_1373_ltnhor attacktwotarget_enthu': 'the 激昂 mode\'s: no 乐团 mode switch here (enemies/critic.js: no env_008 audio switcher in any level)',
  'enemy_1373_ltnhor_2 attacktwotarget_enthu': '(as enemy_1373_ltnhor)',
  'enemy_1376_ltndru aoeattack_enthu': 'the 激昂 mode\'s: no 乐团 mode switch here (enemies/critic.js: no env_008 audio switcher in any level)',
  'enemy_1376_ltndru_2 aoeattack_enthu': '(as enemy_1376_ltndru)',
  'enemy_10045_parrot throwenemy': '搬运模式 needs a level checkpoint (ThrowEnemy.checkpoint 0 = never; enemies/special.js kitParrot)',
  'enemy_10127_rkmbst_2 m1start': 'mode M1 comes when its stone breaks, which only the 矿工游击队 do — none in this mode (enemies/special.js)',
  'enemy_1512_mcmstr cuttree': 'its TileSelector (ONLY_CERTAIN_TILE_KEY) takes only a trap_015_tree / tile_wooden_wall tile — none in this mode, so its trigger never fires',
  'enemy_1511_mdrock occupy': 'seizes a L-44“留声机”: its trigger takes only a unit tagged `tower` (trap_014_tower) — none in this mode, so it never fires',
  'enemy_9013_acstmk 3': 'not in its data skills (only the 隐秘核心 enemy_9013_acstmk_2 has skill 3): the shared prefab\'s',
  'enemy_9024_acsgnt switch2snowy': 'an ally here, the 谢拉格 bond giant (content/bonds/giant.js): its forms draw A_Change',
  'enemy_9024_acsgnt switch2giant': 'an ally here, the 谢拉格 bond giant (content/bonds/giant.js): its forms draw B_Change',
  'enemy_9024_acsgnt attract': 'an ally here, the 谢拉格 bond giant (content/bonds/giant.js): its form\'s skill role draws B_Skill',
  'enemy_9024_acsgnt powerattack': 'an ally here, the 谢拉格 bond giant (content/bonds/giant.js): its form\'s attack draws B_Attack',
});
