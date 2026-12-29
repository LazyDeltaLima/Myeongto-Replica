// shared/local-diy.js — local patch (docs/LOCAL-PATCH.md 「선발 오퍼레이터」): the 自选 picks this server offers and accepts.
// The owner's decisions (2026-10-05, kept on upstream 0.2.0's 自选 framework 2026-10-07; three more 2026-10-11): only these
// owned 6★, in this order — 望, 赤刃明霄陈, 维什戴尔, 丰川祥子 (a collab upstream leaves out), 阿斯卡纶, 凯尔希·思衡托,
// 克莱门莎, 予愿安洁莉娜, since 2026-10-26 酒神 and, since 2026-11-01, 冻河 and 塔露拉 (CN-only so far), the later
// additions of docs/rules/diy.md and, since 2026-11-12, 结城理 (a CN-only collab upstream leaves out) and 淬羽赫默, 赫德雷 and 机械师 (规程 chess, so
// 盟约 offers them only: a season's build leaves its own chess out of its picks), since 2026-11-14 焰影苇草, 新约能天使 and 缇缇
// (盟约 chess, so 规程 offers them only) — and no prototype (原型干员 / 预备干员) at either tier. Since the hard
// fork from 0.2.0 (2026-10-07) they are the whole 自选 data: tools/build-data.mjs
// builds data/backups.json `diy.ownedPool` from this list (`diy.prototypes` empty); each has its operator's one kit
// (kits/index.js KIT_FILES: which operators are picks is this list's, not the kit registry's). The entrance keeps narrowing
// to them, a guard on top of the data — server/lobby.js room.diy (checkDiyPicks `kitted`) and the welcome's `diyKitted`
// the client's 自选编队 picker offers (ui/diyModel.js pickOptions → diyPool `kitted`; the kit list KITTED_CHARS also holds
// the 补位 stand-ins and every other operator with a kit).

/** The 自选 picks offered and accepted, in the picker's order. */
export const LOCAL_DIY_PICKS = Object.freeze(['char_2027_wang', 'char_1050_chen3', 'char_1035_wisdel', 'char_4182_oblvns', 'char_4132_ascln',
  'char_1052_kalts2', 'char_4231_clemnt', 'char_1015_aglna2', 'char_1042_phatm2',
  'char_4244_tocka', 'char_4247_oxi', 'char_485_pallas', 'char_188_helage', 'char_4204_mantra',
  'char_4072_ironmn', 'char_4202_haruka', 'char_179_cgbird', 'char_4065_judge', 'char_4133_logos', 'char_4098_vvana',
  'char_4037_demetr', 'char_4226_veen', 'char_1051_headb2', 'char_4179_monstr', 'char_2025_shu', 'char_322_lmlee', 'char_416_zumama',
  'char_4046_ebnhlz', 'char_1034_jesca2', 'char_4055_bgsnow', 'char_180_amgoat', 'char_293_thorns', 'char_4009_irene', 'char_400_weedy',
  'char_113_cqbw', 'char_4027_heyak', 'char_4228_closur', 'char_4246_dminon', 'char_4217_makoto',
  'char_1031_slent2', 'char_4088_hodrer', 'char_4230_mcnist',
  'char_1020_reed2', 'char_1041_angel2', 'char_4056_titi',
  'char_4138_narant', 'char_377_gdglow', 'char_450_necras', 'char_134_ifrit',
  'char_4152_morphs',
  'char_1043_leizi2', 'char_4011_lessng', 'char_4121_zuole',
  'char_4229_aphris', 'char_4080_lin', 'char_2012_typhon']);

/** Whether `charId` may be picked for a 自选 slot here. @param {string} charId */
export function isLocalDiyPick(charId) {
  return LOCAL_DIY_PICKS.includes(charId);
}

/** The local picks among `pool` (upstream's legal picks of a tier), in LOCAL_DIY_PICKS order. @param {string[]} pool */
export function localDiyPool(pool) {
  const have = new Set(pool);
  return LOCAL_DIY_PICKS.filter((id) => have.has(id));
}

/**
 * The skill a newly chosen pick starts with in the 自选编队 picker (ui/diyModel.js defaultPick), by charId: 0-based
 * skill index. Unlisted picks start with their last skill. Maintainer decision 2026-10-11: 维什戴尔, 阿斯卡纶 and
 * 凯尔希·思衡托 start with S2; maintainer decision 2026-11-30: so do 克莱门莎 and 予愿安洁莉娜. Only the starting
 * choice; the player may still pick any skill.
 */
export const LOCAL_DIY_DEFAULT_SKILL = Object.freeze({
  char_1035_wisdel: 1, char_4132_ascln: 1, char_1052_kalts2: 1, char_4231_clemnt: 1, char_1015_aglna2: 1,
});
