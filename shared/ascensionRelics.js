// shared/ascensionRelics.js — the relics of a 临界 match (feat, maintainer decisions 2026-12-12 … 2026-12-23; the official
// game has none in this mode): taking an enemy card (shared/ascensionCards.js) opens a pick of three relics of the card's
// grade, kept for the rest of the match (server/match/match/ascension.js offerRelicChoice).
// One table: grade, name, what it does and its numbers. The effects read their numbers here and hold none of their own
// (server/sim/content/relics.js, by id), and the description's numbers are filled in from the same record
// (relicDescParams), so a text cannot disagree with what plays. docs/rules/sim.md 「임계의 유물」.
// Pure ESM: shared by the server and the browser.
//
// A relic is a collectible of 集成战略: `id` is its id there, the name is the official one. Where two collectibles share
// one effect the table has one of them: “断剑” (“分浪”), “聚焦” (“岁怒”), “时光之末” (《世间的美与丑》).
// The grade (1 下 · 2 中 · 3 上) is internal like a card's: the screens show a colour, never a word.
// [ASSUMED·자료 없음: which relics, grades and numbers are not the official mode's — chosen by the maintainer, some numbers
// changed from 集成战略's; a relic is not re-tuned to what it was measured to be worth]

import { N_ } from './i18n.js';
import { ASCENSION_GRADES } from './ascensionCards.js';

/**
 * `values`: the numbers of the effect, as magnitudes — the description says which way each goes. A ratio is a fraction
 * (0.15 = 15 %). A ratio of the operators' ATK / DEF / Max HP whose text says 最终 (`atkFinal` where a record has both)
 * multiplies the final value, the relics' of them added up; every other one adds up in the ordinary percentage. `t` seconds, `radius` / `dist` / `from` / `to` tiles, `max` the cap of what
 * adds up, `every` the seconds between two of what also runs by the clock in the leaders' rounds. `members`: what the relic adds to the member count of `bond` (server/match/bondsMeta.js `relicMembers`).
 * `bond`: the id of the bond the description names for `members` (MEMBERS_BOND, the one place that says which: the
 * server's handler and the bond popup's relic row read it here), null for a relic without `members`.
 * `weakensEnemies`: ENEMY_RELIC_COOP_NOTE holds for it.
 * @typedef {{ id: string, grade: import('./ascensionCards.js').AscensionGrade, name: string, desc: string,
 *   values: Readonly<Record<string, number>>, bond: string | null, weakensEnemies: boolean }} AscensionRelic
 */

/** The descriptions more than one relic has: the same effect in another size. */
const TEXT = Object.freeze({
  ENEMY_ATK: N_('敌人攻击力-{atk}%'),
  SP_RECOVERY: N_('所有自然回复技能的技力回复速度+{sp}/秒'),
  ENEMY_HP: N_('敌人最大生命值-{hp}%'),
  ENEMY_ARTS: N_('敌人受到的法术伤害+{arts}%'),
  ENEMY_ARTS_INJURY: N_('敌人受到的法术伤害+{arts}%，受到的元素损伤+{elem}%'),
  ENEMY_PHYS: N_('敌人受到的物理伤害+{phys}%'),
  SPENT_ASPD: N_('本回合每消耗{funds}资金，本场战斗中所有我方单位攻击速度+{aspd}'),
  DEPLOY_ASPD: N_('所有干员部署后{t}秒内攻击速度+{aspd}'),
  DEF: N_('所有我方单位最终防御力+{def}%'),
  DEF_MEMBERS: N_('所有我方单位最终防御力+{def}%；场上有【助力】干员时，【助力】的激活人数+{members}'),
  ENEMY_DEF: N_('敌人防御力-{def}%'),
  FUNDS: N_('立即获得{funds}资金'),
  MAX_HP: N_('所有我方单位最终最大生命值+{hp}%'),
  MAX_HP_MEMBERS: N_('所有我方单位最终最大生命值+{hp}%；场上有【坚守】干员时，【坚守】的激活人数+{members}'),
  REGEN: N_('所有我方单位每秒回复{regen}%最大生命值'),
  MELEE_ATK: N_('所有我方近战单位最终攻击力+{atk}%'),
  RANGED_ATK: N_('所有我方远程单位最终攻击力+{atk}%'),
  SKILL_ATK: N_('所有干员释放技能后{t}秒内最终攻击力+{atkFinal}%'),
  SKILL_END_SP: N_('干员的技能结束时，回复{sp}点技力'),
  STATUS_DAMAGE: N_('处于晕眩、冻结、束缚的敌人每秒受到{dmg}点法术伤害，层数最高的已激活盟约每有1层，该伤害+{layer}%'),
});

/** The bond a description's `members` counts for (【坚守】 = steadShip, 【助力】 = deputShip), by the description that names it. @type {Map<string, string>} */
const MEMBERS_BOND = new Map([[TEXT.MAX_HP_MEMBERS, 'steadShip'], [TEXT.DEF_MEMBERS, 'deputShip']]);

/**
 * The bond of a record's `members`; stops on a record that has one of the two without the other.
 * @param {string} id @param {string} desc @param {Record<string, number>} values @returns {string | null}
 */
function membersBond(id, desc, values) {
  const bond = MEMBERS_BOND.get(desc) ?? null;
  if (!bond !== !('members' in values)) throw new Error(`ascensionRelics: ${id} has ${bond ? 'a bond without `members`' : '`members` without a bond (MEMBERS_BOND)'}`);
  return bond;
}

/** grade → id → [name, description, values]. @type {Record<number, Record<string, [string, string, Record<string, number>]>>} */
const TABLE = {
  1: {
    rogue_1_relic_a20: [N_('难闻的止血剂'), TEXT.MAX_HP, { hp: 0.15 }],
    rogue_1_relic_a11: [N_('异铁小圆盾'), TEXT.DEF, { def: 0.15 }],
    rogue_1_relic_a14: [N_('皇帝的恩宠'), TEXT.MELEE_ATK, { atk: 0.15 }],
    rogue_1_relic_a17: [N_('显圣吊坠'), TEXT.RANGED_ATK, { atk: 0.15 }],
    rogue_1_relic_a26: [N_('制式防暴用具'), TEXT.ENEMY_ARTS, { arts: 0.15 }],
    rogue_1_relic_a23: [N_('锈蚀刀片'), TEXT.ENEMY_PHYS, { phys: 0.15 }],
    rogue_1_relic_a02: [N_('开裂的束缚带'), TEXT.ENEMY_ATK, { atk: 0.07 }],
    rogue_1_relic_a09: [N_('“黑夜呢喃”'), TEXT.ENEMY_HP, { hp: 0.07 }],
    rogue_1_relic_a06: [N_('作者的喉舌'), TEXT.ENEMY_DEF, { def: 0.21 }],
    rogue_3_relic_fight_26: [N_('移云者图腾'), N_('敌人移动速度-{speed}%，且失重时重量额外下降{mass}个等级'), { speed: 0.15, mass: 2 }],
    rogue_5_relic_fight_16: [N_('留春'), N_('敌人被击倒时，其周围的敌人寒冷{t}秒'), { t: 3, radius: 1.5 }],
    rogue_1_relic_q14: [N_('香草沙士汽水'), TEXT.SP_RECOVERY, { sp: 0.2 }],
    rogue_5_relic_legacy_144: [N_('设计师量尺'), N_('所有我方单位物理闪避+{dodge}%，闪避后{t}秒内攻击力+{atk}%（不可叠加）'), { dodge: 0.15, t: 6, atk: 0.3 }],
    rogue_5_relic_legacy_145: [N_('“法术杀手”'), N_('所有我方单位法术闪避+{dodge}%，闪避后{t}秒内攻击力+{atk}%（不可叠加）'), { dodge: 0.15, t: 6, atk: 0.3 }],
    rogue_3_relic_fight_12: [N_('活木甲'), N_('战斗开始时，我方近战单位获得相当于最大生命值{shield}%的屏障'), { shield: 0.3 }],
    rogue_5_relic_blockg_3: [N_('炭面'), N_('敌人首次被阻挡时恐惧{t}秒（领袖除外）'), { t: 2 }],
    rogue_5_relic_legacy_158: [N_('虚实线团'), N_('周围8格内有其他我方单位的干员，防御力+{def}，法术抗性+{res}'), { def: 75, res: 5 }],
    rogue_1_relic_q24: [N_('悬丝傀儡'), TEXT.STATUS_DAMAGE, { dmg: 1000, layer: 0.015 }],
    rogue_6_relic_fight_6: [N_('渴血钳兽'), N_('干员击倒敌人时，回复相当于最大生命值{heal}%的生命值'), { heal: 0.1 }],
    rogue_1_relic_q26: [N_('投币玩具'), TEXT.SPENT_ASPD, { funds: 3, aspd: 3 }],
    rogue_2_relic_fight_138: [N_('疗养体验卡'), TEXT.DEPLOY_ASPD, { t: 15, aspd: 40 }],
    rogue_1_relic_sp05: [N_('涌动之餐'), N_('所有我方单位受到的治疗和生命回复效果+{heal}%，受到的元素损伤-{elem}%'), { heal: 0.4, elem: 0.3 }],
    rogue_1_relic_n09: [N_('皇族金胸针'), N_('所有我方单位法术抗性+{res}，每次部署后抵挡{hits}次伤害'), { res: 15, hits: 1 }],
    rogue_1_relic_q13: [N_('《第二经济改革法》'), N_('所有干员初始技力+{sp}'), { sp: 18 }],
    rogue_6_relic_fight_9: [N_('战术背心'), N_('战斗开始时，干员获得相当于最大生命值{shield}%的屏障，持续{t}秒；拥有屏障的干员造成的伤害+{dmg}%'), { shield: 0.15, t: 20, dmg: 0.4 }],
    rogue_3_relic_fight_30: [N_('藤蔓炮手'), N_('空中敌人被击倒时，对其周围的敌人造成相当于击倒者攻击力{atk}%的物理伤害'), { atk: 5, radius: 1.7 }],
    rogue_1_relic_r11: [N_('古旧钱币'), TEXT.FUNDS, { funds: 4 }],
    rogue_1_relic_r30: [N_('幸运硬币'), N_('每回合开始时额外获得{funds}资金'), { funds: 1 }],
    rogue_1_relic_n17: [N_('罗德岛战术电台'), N_('晋升奖励的可选干员变为{choices}名'), { choices: 4 }],
    rogue_1_relic_r33: [N_('维多利亚“废铁”勋章'), N_('此后调度中心每次升级的费用-{cost}'), { cost: 2 }],
    rogue_1_relic_r02: [N_('特殊抑制器'), N_('立即获得{lp}目标生命值'), { lp: 3 }],
    rogue_1_relic_q22: [N_('“绽放”'), N_('干员每次受到伤害（含闪避）或元素损伤时，回复{sp}点技力'), { sp: 1 }],
    rogue_2_relic_fight_82: [N_('扼喉之手'), N_('远程干员的攻击会直接击倒生命值低于{hp}%的敌人（领袖与频次敌人除外）'), { hp: 0.2 }],
    rogue_6_relic_fight_2: [N_('黑夜披肩'), N_('近战干员对每个敌人首次造成的伤害提升至{dmg}%'), { dmg: 3 }],
    rogue_3_relic_fight_4: [N_('冰结的躯壳'), N_('近战干员受到伤害后{t}秒内攻击速度+{aspd}'), { t: 5, aspd: 40 }],
    rogue_1_relic_n05: [N_('女皇之愿'), N_('所有我方单位物理与法术闪避+{dodge}%'), { dodge: 0.15 }],
    rogue_3_relic_fight_2: [N_('“奉献”'), N_('远程干员攻击或治疗时，对攻击范围内随机一名敌人造成相当于攻击力{atk}%的法术伤害'), { atk: 0.2 }],
    rogue_2_relic_fight_133: [N_('铁卫-临时要塞'), N_('近战干员部署后{t}秒内攻击力与防御力+{stat}%，阻挡数+{block}'), { t: 20, stat: 1, block: 1 }],
    rogue_5_relic_custog_8: [N_('“见花”'), N_('干员释放技能时，获得相当于最大生命值{shield}%的屏障，持续{t}秒（不可叠加）'), { shield: 0.15, t: 10 }],
    rogue_3_relic_book_5: [N_('铁卫-垒沙'), N_('场上每有1名近战干员，所有我方单位受到的物理伤害-{phys}%（最多计{max}名）'), { phys: 0.03, max: 8 }],
    rogue_4_relic_fight_30: [N_('妙用涂鸦'), N_('每次有敌人进入目标点时，所有干员回复{sp}点技力，领袖战中每{every}秒也会发动一次'), { sp: 20, every: 60 }],
    rogue_3_relic_fight_13: [N_('鳞皮壳盾'), N_('我方远程单位每次部署时获得护盾，可抵挡{hits}次伤害'), { hits: 2 }],
    rogue_1_relic_n16: [N_('“聚焦”'), N_('战斗开始后每次部署我方单位时，对随机一名敌人及其周围造成相当于该单位攻击力{atk}%的法术伤害'), { atk: 5, radius: 1.5 }],
    rogue_2_relic_fight_147: [N_('“荣耀套餐”'), N_('我方单位被击倒时，周围4格的敌人晕眩{t}秒'), { t: 6, radius: 1.25 }],
    rogue_6_relic_fight_27: [N_('黄金平原'), TEXT.SKILL_END_SP, { sp: 3 }],
    rogue_4_relic_fight_19: [N_('讴歌者面纱'), TEXT.ENEMY_ARTS_INJURY, { arts: 0.1, elem: 0.5 }],
  },
  2: {
    rogue_6_relic_fight_12: [N_('染血辞典'), N_('干员生命值低于{hp}%时，获得相当于最大生命值{shield}%的屏障，每场战斗一次'), { hp: 0.1, shield: 1 }],
    rogue_1_relic_a03: [N_('奇渊面具'), TEXT.ENEMY_ATK, { atk: 0.12 }],
    rogue_1_relic_q16: [N_('羽兽肝酱'), TEXT.SP_RECOVERY, { sp: 0.35 }],
    rogue_3_relic_fight_20: [N_('不灭的火炬'), N_('周围4格内每有1名干员，攻击速度+{aspd}（最多+{max}）'), { aspd: 8, max: 32 }],
    rogue_6_relic_fight_4: [N_('“撕咬的渴望”'), N_('干员击倒敌人后{t}秒内攻击速度+{aspd}'), { aspd: 100, t: 2 }],
    rogue_1_relic_a08: [N_('镶金骨骰'), TEXT.ENEMY_HP, { hp: 0.1 }],
    rogue_5_relic_fight_2: [N_('《拳经三问》'), N_('干员每次释放技能，自身攻击力+{atk}%（最多{max}次，退场后清零）'), { atk: 0.05, max: 40 }],
    rogue_5_relic_fight_17: [N_('墙眼'), N_('干员受到来自自身攻击范围外的物理与法术伤害-{dmg}%'), { dmg: 0.3 }],
    rogue_2_relic_fight_125: [N_('“小格兰法洛”'), N_('每次有敌人进入目标点时，场上所有敌人晕眩{t}秒，领袖战中每{every}秒也会发动一次'), { t: 5, every: 10 }],
    rogue_1_relic_q08: [N_('《杜林地上环游记》'), N_('每场战斗中，最先进入目标点的{leaks}名敌人不扣除目标生命值'), { leaks: 3 }],
    rogue_6_relic_fight_8: [N_('种植者保单'), N_('干员{t}秒内未受到伤害时，获得相当于最大生命值{shield}%的屏障'), { t: 5, shield: 0.15 }],
    rogue_2_relic_fight_141: [N_('紧急活性剂'), N_('干员生命值越低，攻击速度越高，生命值为{hp}%时达到最大（+{aspd}）'), { hp: 0.3, aspd: 100 }],
    rogue_6_relic_fight_15: [N_('止痛片'), N_('干员生命值越低，自然回复技能的技力回复速度越高，生命值为{hp}%时达到最大（+{sp}/秒）'), { hp: 0.3, sp: 2 }],
    rogue_6_relic_fight_24: [N_('特种作战防暴盾'), N_('被阻挡的敌人造成的伤害-{dmg}%'), { dmg: 0.3 }],
    rogue_1_relic_a31: [N_('演出用香水'), TEXT.REGEN, { regen: 0.01 }],
    rogue_1_relic_a27: [N_('皇帝的收藏'), TEXT.ENEMY_ARTS, { arts: 0.25 }],
    rogue_5_relic_blockg_1: [N_('枣面'), N_('干员受到自身阻挡的敌人的物理与法术伤害-{taken}%，对其造成的物理与法术伤害+{dealt}%'), { taken: 0.25, dealt: 0.15 }],
    rogue_1_relic_a24: [N_('赶车夫的长鞭'), TEXT.ENEMY_PHYS, { phys: 0.25 }],
    rogue_2_relic_fight_140: [N_('古乔治营养原浆'), N_('干员生命值高于{hp}%时，生命值越高，攻击力越高，满生命值时达到最大（+{atk}%）'), { hp: 0.3, atk: 0.15 }],
    rogue_6_relic_fight_7: [N_('“庇护”'), N_('战斗开始时，远程干员获得相当于最大生命值{shield}%的屏障'), { shield: 0.5 }],
    rogue_1_relic_q29: [N_('绿叶菜罐头'), TEXT.SKILL_ATK, { t: 1, atkFinal: 0.6 }],
    rogue_1_relic_q27: [N_('骑士戒律·新编'), TEXT.SPENT_ASPD, { funds: 3, aspd: 5 }],
    rogue_2_relic_fight_139: [N_('疗养特供卡'), TEXT.DEPLOY_ASPD, { t: 15, aspd: 70 }],
    rogue_1_relic_m06: [N_('眼熟的雕像'), N_('敌人攻击速度-{aspd}'), { aspd: 15 }],
    rogue_3_relic_book_6: [N_('残弩-连珠'), N_('场上每有1名远程干员，所有我方单位攻击速度+{aspd}（最多计{max}名）'), { aspd: 4, max: 8 }],
    rogue_1_relic_a12: [N_('军团护心镜'), TEXT.DEF_MEMBERS, { def: 0.12, members: 1 }],
    rogue_1_relic_q25: [N_('“童趣玩偶”'), TEXT.STATUS_DAMAGE, { dmg: 2000, layer: 0.015 }],
    rogue_1_relic_a07: [N_('迷迭香之拥'), TEXT.ENEMY_DEF, { def: 0.3 }],
    rogue_1_relic_r13: [N_('无瑕宝玉'), TEXT.FUNDS, { funds: 8 }],
    rogue_2_relic_fight_155: [N_('断杖-破解'), N_('场上每有1名远程干员，敌人法术抗性-{res}'), { res: 4 }],
    rogue_1_relic_a15: [N_('贵族刺剑'), TEXT.MELEE_ATK, { atk: 0.25 }],
    rogue_1_relic_a18: [N_('银餐叉'), TEXT.RANGED_ATK, { atk: 0.25 }],
    rogue_1_relic_a21: [N_('急救药箱'), TEXT.MAX_HP_MEMBERS, { hp: 0.1, members: 1 }],
    rogue_6_relic_fight_1: [N_('红日冠冕'), N_('远程干员对每个敌人首次造成的伤害提升至{dmg}%'), { dmg: 3 }],
    rogue_1_relic_q33: [N_('荣耀绶带'), N_('我方单位仅阻挡1名敌人时，攻击力+{atk}%'), { atk: 1 }],
    rogue_4_relic_book_5: [N_('锈刃-遗世独立'), N_('周围4格内没有其他我方单位的干员，攻击力+{atk}%'), { atk: 1 }],
    rogue_2_relic_fight_131: [N_('刻勋之手'), N_('层数最高的核心盟约的干员每击倒1名敌人，本场战斗中该盟约的所有干员攻击力与最大生命值+{stat}%，攻击速度+{aspd}（最多{max}次）'), { stat: 0.01, aspd: 1, max: 50 }],
    rogue_2_relic_fight_129: [N_('药枚'), N_('所有我方单位每次部署时获得护盾，可抵挡{hits}次伤害'), { hits: 2 }],
    rogue_6_relic_cargo_17: [N_('羽蛇翁'), N_('地面干员最终最大生命值+{hp}%，且单次受到的伤害不会超过最大生命值的{cap}%'), { hp: 0.2, cap: 0.6 }],
    rogue_5_relic_legacy_156: [N_('鸣脊兽'), N_('技能未开启时，我方单位的攻击速度在{t}秒内逐渐提高，最多+{aspd}，技能结束时重新计算'), { t: 40, aspd: 40 }],
    rogue_6_relic_fight_28: [N_('第一法则'), TEXT.SKILL_END_SP, { sp: 4 }],
    rogue_4_relic_fight_11: [N_('灾难之源'), TEXT.ENEMY_ARTS_INJURY, { arts: 0.2, elem: 1 }],
    rogue_5_relic_legacy_154: [N_('手镯轮'), N_('干员阻挡敌人时，攻击力+{atk}%'), { atk: 0.5 }],
    rogue_4_relic_fight_24: [N_('衣卡兹'), N_('干员每次部署后，首次技能结束时回复{sp}点技力'), { sp: 30 }],
  },
  3: {
    rogue_1_relic_m10: [N_('“刀舞”'), N_('每场战斗开始时，随机一名干员最终攻击力与最终最大生命值+{stat}%'), { stat: 1 }],
    rogue_3_relic_fight_6: [N_('“永夜的窥视”'), N_('所有干员最终攻击力+{atk}%，攻击速度+{aspd}，但每秒流失{drain}点生命值'), { atk: 0.25, aspd: 25, drain: 25 }],
    rogue_2_relic_fight_42: [N_('“海洋的脉搏”'), N_('所有我方单位攻击速度+{aspd}，敌人攻击速度-{enemyAspd}'), { aspd: 15, enemyAspd: 10 }],
    rogue_2_relic_fight_126: [N_('“碎片大厦的回忆”'), N_('每次有敌人进入目标点时，对场上所有敌人造成{dmg}点真实伤害，领袖战中每{every}秒也会发动一次；层数最高的已激活盟约每有1层，该伤害+{layer}%'), { dmg: 5000, layer: 0.015, every: 10 }],
    rogue_5_relic_legacy_162: [N_('得胜琴'), N_('本局中每失去1点目标生命值，所有干员最终攻击力+{atkFinal}%（最多+{max}%）'), { atkFinal: 0.03, max: 0.6 }],
    rogue_1_relic_a28: [N_('“璀璨悲泣”'), TEXT.ENEMY_ARTS, { arts: 0.4 }],
    rogue_1_relic_a04: [N_('教母的信物'), TEXT.ENEMY_ATK, { atk: 0.17 }],
    rogue_2_relic_fight_158: [N_('生还者合约'), N_('每场战斗开始时，随机一名干员最终攻击力与防御力+{stat}%，此后每经过一场战斗，该加成再+{step}%'), { stat: 0.2, step: 0.2 }],
    rogue_1_relic_a16: [N_('老近卫军之锋'), TEXT.MELEE_ATK, { atk: 0.35 }],
    rogue_1_relic_a19: [N_('损坏的左轮弹巢'), TEXT.RANGED_ATK, { atk: 0.35 }],
    rogue_1_relic_a22: [N_('未知仪器'), TEXT.MAX_HP_MEMBERS, { hp: 0.25, members: 1 }],
    rogue_1_relic_a13: [N_('古旧的蒸汽甲胄'), TEXT.DEF_MEMBERS, { def: 0.35, members: 1 }],
    rogue_3_relic_fight_8: [N_('凝冰砥石'), N_('每场战斗开始时，随机一名干员最终最大生命值、攻击力、防御力与法术抗性+{stat}%，阻挡数、初始技力与部署费用变为{mul}倍'), { stat: 1, mul: 2 }],
    rogue_1_relic_n04: [N_('“迷醉荷谟伊”'), TEXT.REGEN, { regen: 0.02 }],
    rogue_1_relic_q17: [N_('迷梦香精'), TEXT.SP_RECOVERY, { sp: 0.5 }],
    rogue_1_relic_a25: [N_('“复仇者”'), TEXT.ENEMY_PHYS, { phys: 0.35 }],
    rogue_1_relic_q32: [N_('“文明的存续”'), N_('敌人受到的真实伤害+{pure}%'), { pure: 1.5 }],
    rogue_3_relic_hand_3: [N_('溃决之手'), N_('敌人生命值越低，远程干员对其造成的伤害越高，生命值为{hp}%时达到最大（+{dmg}%）；远程干员的攻击会直接击倒生命值低于{hp}%的敌人（领袖与频次敌人除外）'), { dmg: 0.5, hp: 0.2 }],
    rogue_6_relic_artifact_7: [N_('仇名录'), N_('所有干员最终攻击力+{atkFinal}%；本局中干员每击倒1名敌人，所有干员攻击力+{atk}%（最多+{max}%）'), { atkFinal: 0.02, atk: 0.004, max: 1 }],
    rogue_1_relic_a10: [N_('《大静谧》'), TEXT.ENEMY_HP, { hp: 0.2 }],
    rogue_4_relic_fight_20: [N_('无惧之刃'), N_('战斗开始时，阶级最高的一名干员（阶级相同时取战斗开始时攻击力最高者）最终攻击力与防御力+{stat}%'), { stat: 0.5 }],
    rogue_5_relic_cardg_5: [N_('艺影'), N_('战斗开始时，位于作战区最左侧的一名干员（并列时取最下方者）最终攻击力+{atk}%，攻击速度+{aspd}，初始技力+{sp}'), { atk: 0.6, aspd: 30, sp: 10 }],
    rogue_1_relic_q31: [N_('叙拉古人的愤怒'), TEXT.SKILL_ATK, { t: 1, atkFinal: 1 }],
    rogue_5_relic_fight_15: [N_('修习雷针'), N_('干员每次释放技能，自身自然回复技能的技力回复速度+{sp}/秒（最多{max}次，退场后清零）'), { sp: 0.4, max: 5 }],
    rogue_1_relic_q28: [N_('金酒之杯'), TEXT.SPENT_ASPD, { funds: 3, aspd: 7 }],
    rogue_1_relic_m05: [N_('“断剑”'), N_('所有干员再部署时间-{redeploy}%，但最终最大生命值-{hp}%'), { redeploy: 0.7, hp: 0.1 }],
    rogue_1_relic_q35: [N_('“时光之末”'), N_('仅一次，最终攻势前目标生命值归零时不会被淘汰，目标生命值变为{lp}'), { lp: 3 }],
    rogue_3_relic_fight_29: [N_('Friston.P'), N_('本局中每次达成完美作战，或漏掉的敌人在联防中被全部拦下，所有我方单位攻击速度+{aspd}（最多{max}次）'), { aspd: 15, max: 5 }],
    rogue_1_relic_r28: [N_('一份演讲稿'), N_('每回合最先购买的{count}名干员，购买价格-{cost}（最低为0）'), { count: 3, cost: 1 }],
    rogue_2_relic_grace_54: [N_('立体艺术装置'), N_('立即获得{lp}目标生命值，此后每场战斗结束后获得{each}目标生命值'), { lp: 3, each: 2 }],
    rogue_6_relic_legacy_123: [N_('Blaze的电锯'), N_('我方单位对敌人造成的伤害，距离越近越高（最多+{dmg}%）'), { dmg: 0.45, dist: 4 }],
    rogue_1_relic_n11: [N_('老蒲扇'), N_('每有1个已激活的盟约，所有干员最终攻击力+{atk}%'), { atk: 0.07 }],
    rogue_6_relic_fight_14: [N_('热辣可可'), N_('干员生命值越低，攻击力越高，生命值为{hp}%时达到最大（+{atk}%）'), { hp: 0.3, atk: 2 }],
    rogue_1_relic_p10: [N_('折戟-破釜沉舟'), N_('近战干员最终防御力-{def}%，但最终攻击力+{atk}%，攻击速度+{aspd}'), { def: 0.4, atk: 0.4, aspd: 30 }],
    rogue_2_relic_fight_132: [N_('捕鳞蓑'), N_('我方远程单位获得迷彩：未阻挡敌人时，不会成为敌人普通攻击的目标'), {}],
    rogue_6_relic_artifact_6: [N_('垂降劫掠装置'), N_('所有干员再部署时间-{redeploy}%，再部署时对随机一名敌人及其周围造成相当于自身攻击力{atk}%的物理伤害'), { redeploy: 0.3, atk: 4 }],
    rogue_1_relic_n14: [N_('Scout的狙击镜'), N_('我方单位对敌人造成的伤害，距离越远越高（最多+{dmg}%）'), { dmg: 1, from: 1, to: 6 }],
    rogue_3_relic_fight_19: [N_('岩角号'), N_('周围4格内每有1名干员，攻击力+{atk}%'), { atk: 0.2 }],
    rogue_6_relic_fight_13: [N_('液体化肥'), N_('干员每次攻击或释放技能时，流失{lose}点生命值（至少保留1点），并获得{shield}点屏障（最多累积至最大生命值的{cap}%）'), { lose: 50, shield: 100, cap: 1 }],
    rogue_5_relic_legacy_155: [N_('老磨盘'), N_('我方单位每次受到伤害（含闪避）或元素损伤时，攻击速度+{aspd}（最多{max}次，退场后清零）'), { aspd: 6, max: 10 }],
  },
};

/** The relics that change the enemies' numbers: in co-op they follow the rule of ENEMY_RELIC_COOP_NOTE. */
const WEAKENS_ENEMIES = new Set([
  'rogue_1_relic_a23', 'rogue_1_relic_a24', 'rogue_1_relic_a25', // Physical damage taken
  'rogue_1_relic_a26', 'rogue_1_relic_a27', 'rogue_1_relic_a28', // Arts damage taken
  'rogue_4_relic_fight_19', 'rogue_4_relic_fight_11', // … and Elemental Injury taken
  'rogue_1_relic_q32', // True damage taken
  'rogue_1_relic_a02', 'rogue_1_relic_a03', 'rogue_1_relic_a04', // ATK
  'rogue_1_relic_a09', 'rogue_1_relic_a08', 'rogue_1_relic_a10', // Max HP
  'rogue_1_relic_a06', 'rogue_1_relic_a07', 'rogue_2_relic_fight_155', // DEF, RES
  'rogue_1_relic_m06', 'rogue_2_relic_fight_42', 'rogue_3_relic_fight_26', // ASPD, movement speed
]);

/** What the screens add to such a relic's description in a co-op match (maintainer decision 2026-12-23). */
export const ENEMY_RELIC_COOP_NOTE = N_('合作模式：对敌人的削弱在联防中只作用于自己漏过的敌人；在最终攻势与隐藏核心中，领袖的生命值按存活全队的平均计算，其余按同一战场两名玩家的平均计算');

/** Every relic, by grade. @type {readonly AscensionRelic[]} */
export const ASCENSION_RELICS = Object.freeze(ASCENSION_GRADES.flatMap((grade) => Object.entries(TABLE[grade])
  .map(([id, [name, desc, values]]) => Object.freeze({ id, grade, name, desc, values: Object.freeze(values), bond: membersBond(id, desc, values), weakensEnemies: WEAKENS_ENEMIES.has(id) }))));

const BY_ID = new Map(ASCENSION_RELICS.map((r) => [r.id, r]));
/** The relic of an id, null for none. @param {unknown} id @returns {AscensionRelic | null} */
export const ascensionRelic = (id) => BY_ID.get(/** @type {string} */ (id)) ?? null;

/**
 * The parameters of a relic's description, `t(relic.desc, relicDescParams(relic))`: its values, a ratio (a placeholder
 * the text follows with %) in percent.
 * @param {AscensionRelic} relic @returns {Record<string, number>}
 */
export function relicDescParams({ desc, values }) {
  /** @type {Record<string, number>} */
  const out = {};
  for (const [, key, percent] of desc.matchAll(/\{(\w+)\}(%?)/g)) out[key] = percent ? Math.round(values[key] * 1000) / 10 : values[key];
  return out;
}
