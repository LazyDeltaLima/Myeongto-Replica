// 规程 enemies the 2026-12-02 patch tables (V3_1_1) no longer list. Their kits stay (content/enemies/critic.js,
// special.js), as do the operator kits the same tables dropped (矩, 乌有), in case a later patch brings them back
// (maintainer decision 2026-12-02); a test that needs one skips while it is out of the tables, and
// test/seasons-act3-enemies.test.js fails when one comes back, so this list and those skips go then.
export const ENEMIES_LEFT_THE_TABLES = Object.freeze({
  enemy_1405_boomer_2: '无畏掷弹兵',
  enemy_10163_mnctur_2: '神勇的帕拉杜利斯',
  enemy_10196_ubba_2: '搏命享受者',
});

/** true when `key` is one of the 规程 enemies the tables left (see above). */
export const leftTheTables = (key) => Object.hasOwn(ENEMIES_LEFT_THE_TABLES, key);
