# DATA.md — generated game data (`data/*.json`)

All files in `data/` except `data/assets.json` and `data/i18n/` are produced by **`node tools/build-data.mjs`** (task F1) from the
official zh_CN client data ([Kengxxiao/ArknightsGameData](https://github.com/Kengxxiao/ArknightsGameData)) joined
with `docs/research/*.json`. Do not edit them by hand — change the build script and rebuild.
`data/i18n/en.json` (the official English texts of these files by record id and field) is written by
`node tools/build-i18n.mjs`, which `tools/build-data.mjs` runs after every build into `data/` together with the other
languages' overlays (docs/I18N.md §2; `test/i18n-data.test.js` fails while it is stale).
`data/assets.json` is written by `tools/fetch-assets.mjs`, which keeps the current file rather than drop entries whose
downloads failed on this machine unless `--allow-shrink` (or `--prune`) is passed (docs/ASSETS.md, DESIGN §21.25).

```
node tools/build-data.mjs              # build (downloads missing official files into .cache/gamedata/)
node tools/build-data.mjs --offline    # never download; fail if a cached file is missing
node tools/build-data.mjs --refresh    # re-download every official file; fail if any download fails
node tools/build-data.mjs --out /tmp/x # build into another dir
node tools/build-data.mjs --cache <dir> --report <file> # other cache dir / report file (tests, CI)
node tools/build-data.mjs --force      # write data/ even when integrity checks fail (debugging only)
node tools/build-data.mjs --season <id> # another season of shared/seasons.js → data/seasons/<id>/ (see Seasons below)
node --test test/data.test.js          # integrity tests (+ raw-data cross-check and rebuild check when .cache/gamedata exists)
```
Unknown options or a missing option value are errors (exit code 2); `--refresh` and `--offline` are exclusive.

- **Cache.** Official files live under `.cache/gamedata/<repo path>` (`excel/activity_table.json`,
  `levels/enemydata/enemy_database.json`, `levels/activities/act1autochess/level_*.json`, `battle/buff_template_data.json` (about 30 MB), `battle/battle_misc_table.json`, …) and are fetched from
  `https://raw.githubusercontent.com/Kengxxiao/ArknightsGameData/master/zh_CN/gamedata/<path>` when missing. `excel/activity_table.json` is read at a fixed commit, the last with the 卫戍协议 sections, and so are the two enemy tables (`excel/enemy_handbook_table.json`, `levels/enemydata/enemy_database.json`): the current season keeps the enemies it was played with, while the operators' changes of later tables apply to it (maintainer decision 2026-11-08; `tools/gamedata-url.mjs`).
  Downloads are validated (must parse as JSON) and written atomically. With `--refresh`, a download that still fails
  after four attempts aborts the build (exit code 1), even if an older cached file exists. Generated files and the
  previous report remain untouched, including with `--force`; successfully downloaded cache entries are not rolled
  back. Retry `--refresh` to complete the refresh; cached files are not verified to share an upstream revision.
- **Report.** A run that reaches integrity validation writes `.cache/build-data-report.json` (counts, byte sizes, warnings (each once), notes, errors, `written`).
  Integrity errors (see §17) make the exit code 1 **and leave the previous output untouched** (unless `--force`);
  so does an anomaly (`warn`: a code, key or row of the tables the script does not know) that `KNOWN_ANOMALIES` does not
  list with its reason, and an entry of that list which no longer happens. A committed input that is absent or broken
  (`loadCommitted`: tools/assets/local-*.json, data/assets.json, docs/research) and an official constant gone from its
  table (`required`) stop the build at once. `notes` are expected states (a trigger row only the CN client reads, another
  season's item without a research 04 entry) and stop nothing. Each output file is written atomically (temp file + rename).
- **Determinism.** Same inputs ⇒ byte-identical outputs (stable key order, no timestamps, no randomness).
- **Size.** ≈3.7 MB total (limit 6 MB; `chess.json` ≈1.69 MB with the loadout choices, `backups.json` ≈0.17 MB), compact JSON (no indentation).
- **Seasons.** `data/*.json` is the default season (`shared/seasons.js` `DEFAULT_SEASON`, the activity `act2autochess`).
  Another season (an id of the registry, maintainer decision 2026-10-24: it runs beside the current one, chosen per
  room) keeps only the files that differ in `data/seasons/<id>/`: `--season <id>` writes there and drops every file
  byte-identical to the default's. The server reads a season as the default's files with the season's own in their
  place (`server/data.js` `seasonData`), the browser through `/data/s/<id>/<file>.json` (`server/http/static.js`).
  规程 (`act3autochess`) reads its tables from a FlatBuffers-decoded dump in fexli/ArknightsResource's spelling
  (`tools/gamedata-url.mjs` `SEASON_GAMEDATA`, cache `.cache/gamedata-act3autochess/`) that leaves default-valued fields out
  and writes some enums as numbers, put back into Kengxxiao's spelling by `tools/gamedata-flat.mjs`, downloaded at one
  fexli commit (client 2.8.01, its update of 2026-12-02; the build from it is byte-identical to the one made earlier from
  the CN client's own tables decoded with the OpenArknightsFBS schemas, while fexli had not carried that update). Its section is
  `activity.AUTOCHESS.act3autochess.<version>`, the version with the greatest `autoChessData.versionInfoDict` `sortId`
  (`V3_1_1`; an update adds its version beside the old one). It reuses the default season's chess, item and 特质 ids for other content, so
  its records carry what joins them to the default season's code: `items[*].handlerKey` (the default season's key of
  the item with the same trap, else `act3autochess:<own key>`), `garrisons[*].handlerKey` (the default season's id of
  the same 特质 effect, else `act3autochess:<own id>`); `bosses[*].bloodByMode` (leader HP per mode, its table has one
  per mode), `bands[*].inactiveModeIds` (the modes a strategy is not offered in; it lists no `modeTypeList`),
  `chess[*].tmplId` (a chess built from a character template: 阿米娅's 医疗 form, char_patch_table) and
  `skills[*].trigger.rawRules` (the trigger row's condition list). Its levels come in another frame, put back into the
  19×21 one by `tools/level-fields.mjs`: a stage level is a 36×55 scene of every field whose battle fields are three
  sub-levels (`level_<stage>/level_<stage>_sub_01…03`: the own field with an enemy area beside it, two fields side by
  side, the boss field over the enemy area), set into the frame where the default season has them (their
  configBlackBoard is the default season's, rects of the 19×21 frame); the part of sub_01 beside the own field, which
  the frame has no place for, is the stage's `soloSide` (`{ row0, col0, rows, pen }`: its glyph rows in frame
  coordinates and the enemy preview rect on it) — read by the screen only, which shows it while one field is on
  screen (`docs/rules/render.md` 「규정 전장 공식 씬」); a wave level's routes are on its field's
  placeholder (5×9 one field, 6×17 the boss field, 5×17 联防's two), moved by its origin, (1, 2) for a placeholder with
  teleport entries, else (9, 2) — the shift that turns the routes of every template both seasons have into the default
  season's. Its 临时整备区 slots are `tile_acbag` (glyph `A`), its hand `tile_achand` without isValidHand (glyph `a`). Its
  device aliases repeat per field and name no single device (no 规程 effect toggles one). The default season's files
  have none of these fields.
- **Derived paths.** `stages.json groundPaths*` come from the sim's own `server/sim/grid.js` pathing: a change there
  needs a rebuild (the offline-rebuild test catches a stale `data/`).

## 0. Conventions used by every file

| Convention | Meaning |
|---|---|
| ids | Always the official ids: `chess_char_1_01_a` (normal) / `_b` (精锐 golden), `chess_item_1_01_e_a`, `garrison_16_a`, `bondeffect_yan`, `enemy_1422_lrsldr`, `band_bldsk`, `boss_1`, `act1autochess_03` (wave template = level file name, lower-case), `act2autochess_m01` (stage). |
| `desc` / `descRaw` | `descRaw` keeps the official rich-text markup (`<@ba.vup>+15%</>`, `<$ba.sluggish>停顿</>`), `desc` is plain text. Literal trigger labels such as `<获得时>`, `<在场6名不同【炎】干员>` are part of the text and kept in both. `\n` escapes are real newlines. Placeholders (`{atk:0%}`, `{-x}`, `{x:0.0}`) are already **resolved** at the record's level, except bond `effectDesc` (see bonds). |
| `bb` / `bbStr` | Flattened official blackboard. `bb[key]` = number; `bbStr[key]` = the official `valueStr` when present. A string-valued entry (value 0 + valueStr) appears **only** in `bbStr`. Duplicate keys get `_1`, `_2` suffixes. Numbers are float-noise-cleaned (6 decimals). |
| `params` | Effects/items/bands: `{…bb, …bbStr}` of all buffs merged, first occurrence wins (convenience; use `buffs` for exact semantics). |
| positions | `[row, col]`, **row 0 = bottom**, col 0 = left, 19 × 21 grid (DESIGN §3). |
| `rangeGrid` | `[[dRow, dCol], …]` relative to the unit facing **right** (`[0,0]` = own tile). Rotated for the unit's direction (DESIGN §3, `server/sim/dir.js rotateOffset`): RIGHT `(dr,dc)`, UP `(dc,−dr)`, LEFT `(−dr,−dc)`, DOWN `(−dc,dr)`; `rangeExtend` grows +dCol before rotating. (Every grid in the data is symmetric top-to-bottom, so LEFT equals mirroring `dCol`.) |
| round-keyed maps | JSON object keys are strings: `rounds["14"]`. |
| `[ASSUMED]` / `assumed: true` | Value is a documented reconstruction (research), not client data. Keep it tunable. |

---

## 1. `config.json` — modes, economy and all global tunables

Top level: `{ season, seasonName, modes, economy, lpCapPerRound, bossOvertimeAfter, bossOvertimeDrainPerSec, bossHpScale, hiddenCore, dp, unite, finalAssault, eightPlayer, timers, bans, bandDraft, titles, titleRule, tips, broadcasts, trophies, roundScores, rewards, constants, uiThemes, ascension }` (`uiThemes` only in a season with official UI themes: 规程; `ascension` only in a season with 临界: 盟约).

### 1.1 `modes[modeId]` (9 modes; `modeId = mode_${single|multi}_${difficulty}` + `mode_training_1`)

| Field | Example | Meaning |
|---|---|---|
| `modeId`, `name`, `code`, `sortId` | `"mode_multi_abyss"`, `"终极模拟"`, `"AC-4"`, `5` | official |
| `type` | `"MULTI"` | `SINGLE` 独立 / `MULTI` 同盟 / `LOCAL` training |
| `difficulty` | `"ABYSS"` | `FUNNY` `NORMAL` `HARD` `ABYSS` (`TRAINING`) |
| `inScope` | `true` | false for training (out of scope v1) |
| `color`, `iconId`, `backgroundId` | `"#ff0024"`, `"mode_abyss_icon"` | UI |
| `desc`, `effectDescList`, `unlockText` | | official texts |
| `specialPhaseTime` | `16` | official 机变 phase time field (multi 16 s per picker, solo 150) |
| `activeBondIds` / `inactiveBondIds` | FUNNY: 13 / 10 | static bond availability |
| `inactiveEnemyKeys` | 18 keys (FUNNY/NORMAL) | enemies never used in this mode |
| `lastRound` | `14` (solo FUNNY `9`) | last regular round (boss round) |
| `bossRound` | `14` | round of the Final Assault |
| `hiddenRound` | `15` or `null` | 隐秘核心 round (NORMAL+) |
| `rounds[r]` | see below | per-round schedule |
| `spRounds` | `[3,9,11]` | rounds whose prep opens with a 机变 draft |
| `combatTimeLimit[r]` | `{"1":45,…,"14":null}` | = `rounds[r].combatTimeLimit`: **real** seconds of the forced-2× battle (DESIGN §4) |
| `enemyScale[r]` | `{"atk":1.1,"hp":1.2,"speed":1,"kAtk":1,"kHp":1}` | non-boss enemy multipliers (research 01 A3): `atk = atkBase·1.1^kAtk`, `hp = hpBase·1.2^kHp·extra`, `speed` 1.15 on ABYSS from R3; `supplyHp` (only when ≠ 1: the rounds from a 规程 measured order's first 补给线 buff on) = the share of `hp` from 补给线 / 补给线II (1.2^(kHp − kAtk) · extra; in a measured order, every max_hp buff whose own `enemy_exclude` is the 补给线II list — an HP-only buff on the 攻坚装备 list, 攻坚装备XXV, is not one: `shared/ruleset.js enemySupplyBuff`), which the 器物 hit-count keys do not take (their `enemy_exclude`). `aspdAdd` (only when ≠ 0: 规程's co-op 终极) = attack speed added to the data's. A mode with a measured round-effect order (`tools/build-data.mjs SEASON_ENEMY_ROUND_EFFECTS`: 规程's four co-op difficulties and solo 规程等级15–20) folds those effects' blackboards from ×1 instead (a round without a new effect repeats the row before) (`kAtk` / `kHp` count its ATK / HP buffs). Apply to level-0 stats after special-enemy replacement, also to bounty/special enemies and to the leaders and their mid-fight summons (`aspdAdd` included). **Leader HP pools excluded.** |
| `enemyEffects[r]` | `"aceffect_enemy_3"`, `null` or `{"atk":1.1,"hp":1.08,"supplyHp":0.9}` | the round's ENEMY effect behind `enemyScale` (`tools/build-data.mjs enemyRoundEffects`; the custom rules' official order): a measured order as it is, otherwise the stack table unfolded — `null` when the row repeats the one before, else the first effect of the season whose buffs turn the row before into this one (攻坚装备III / II stand for the base before round 1), else the round's own share (factors on the row before; 盟约 co-op 终极 rounds 6, 7, 13, 14 and 规程's single grades 9–14 rounds 13, 14). The generator stops when the entries do not fold back to `enemyScale`. |
| `enemyEffectsAssumed` | `false` | the order comes from no source: 规程's single grades 1–14 (the 盟约 step counts with 规程's steps), 极速模拟 (`mode_single_funny`: grade 1's rows, maintainer decision 2026-12-29) and modes without a table |
| `bossHpScale` | `{"bloodPointKey":"bloodPointAbyss","unaffectedByEnemyScale":true}` | which `bloodPoint` column the mode reads; the pool rule's keys live in the global `bossHpScale` below — one set here would override it for this mode (`gamedata.js bossPoolShareOf`) |
| `upgradePrices` | `[5,8,11,12,13]` | base price L1→2 … L5→6 (−1 per round start, floor 0, reset after upgrade) |
| `maxShopLevel` | `6` | |
| `shopSlots[level]` | `{"1":{"chess":3,"item":1},…}` | operator + item slots per shop level |
| `stages` | `["act1autochess_m02",…]` | active stages allowed (pick by `stages[id].weight`, 50 each): 标准 FUNNY (and training) = `act1autochess_m01` 战场#01 only; 险境 NORMAL = the 8 active stages; 绝境 HARD / 终极 ABYSS = 7 (no 战场#01) — official mode data |
| `bossWeights` / `hiddenBossWeights` | `{"boss_1":6,…}` / `{"boss_8":50,…}` | weighted boss picks |

`rounds[r]`:

| Field | Example | Meaning |
|---|---|---|
| `template` | `"act1autochess_03"` | wave template (`waves.json`) for non-boss rounds; `null` for boss rounds |
| `bossTemplates` | `{"boss_1":"act1autochess_h07_01",…}` | boss rounds: template per bossId (solo uses `_s`) |
| `combatTimeLimit` | `55` | **real** seconds (= template `maxPlayTime`) of the forced-2× battle: the Battle / 联防 limit is 2 × this in game seconds (`gamedata.js combatTimeLimit`, `config.combatTimeScale` default 2; docs/BALANCE.md §2.1); `null` for boss rounds (no hard stop) |
| `levelMaxPlayTime` | `120` | raw `maxPlayTime` of the (first) template in real seconds; boss rounds: the Final Assault / Hidden Core countdown (`m.public.deadline`, `gamedata.js bossLevelTime`) — not a hard stop, the battle goes on |
| `prepTime` | `65` | multi/training prep timer (real seconds); **`null` for solo** (untimed in 下半) |
| `isBoss`, `isHidden` | | leader round / 隐秘核心 (the rounds with a 机变 before the prep: the mode's `spRounds`) |
| `bossOvertimeAfter` | `150` | boss rounds: official `bossTurnHpReduceTime` — the overtime's length in **real** seconds: team LP −1 per real second from the end of the `levelMaxPlayTime` countdown for this long, then the server ends the battle (`gamedata.js bossOvertimeWindowReal`; official client `AutoChessBattleUICountdownViewModel._GetBossBattleTimeInfo`); the drain's start only without a level time |

### 1.2 `economy`

| Field | Example | Meaning |
|---|---|---|
| `income` | `[0,4,5,6,…,11]` | index = round (index 0 unused): `min(3+r, 11)`. A mode with its own curve carries `modes[m].income`, read first (规程 `mode_single_funny`: `min(5+r, 11)`) |
| `leftoverFundsKeptByBands` | `["band_cannot"]` | |
| `chessPrice[tier]` / `chessSell[tier]` | `{"normal":2,"golden":2}` / `{"normal":1,"golden":1}` | |
| `chessStatus[tier]` | `{"normal":{"phase":1,"level":55,"skillLevel":4,"equipLevel":0,…},"golden":{…}}` | training status per tier |
| `refreshPrice` | `1` | |
| `freeze` | `{"scope":"allUnsoldSlots","price":0,"consumedAtRoundStart":true,"refreshWhileFrozenRerollsAll":true,…}` | one toggle freezes all unsold slots |
| `itemDestroyRefund` | `0` | items can only be destroyed |
| `benchSize`, `tempSize`, `deployCap`, `storeCntMax` | `10`, `5`, `8`, `6` | |
| `equipPerChess`, `maxArtsPerRound` | `2`, `2` | |
| `poolCopies[tier]` + `poolCopiesOverrides` + `coopPoolMultiplier` | `{"1":12,"2":14,"3":18,"4":16,"5":8,"6":5}`; overrides `{"chess_char_1_07_a":10,…}` (Ⅰ 普罗旺斯/德克萨斯/跃跃/古米/格雷伊 10, Ⅱ 风丸 8, Ⅱ 赫默/休谟斯/砾/蒂比/调香师 12; 规程: 缪尔赛思 4); `2` | shared pool copies per base chess: the 独立模拟 (solo) table; a 同盟模拟 (co-op) match has `coopPoolMultiplier` × it, exceptions included (路标月报#2, bilibili BV1eLXXBqEgF; `GameData.poolCopies`); a 自选 slot's private stock doubles with it [ASSUMED] |
| `itemPoolCopies[tier]` + `itemPoolCopiesOverrides` | `{"1":4,"2":6,"3":7,"4":8,"5":7,"6":3}`; overrides `{"chess_item_2_06_e_a":5,…,"chess_item_5_07_e_a":2}` (简易通讯机 5, 蜂鸣器/防暴盾/浓缩嗅盐 6, 寻呼模块/伪装服/拉特兰桥夹 7, 商业包装方案 2; 规程's own 16: `tools/build-data.mjs SEASON_STOCK_EXCEPTIONS`) | shared shop-equipment stock per normal item, the same in solo and co-op (路标月报#2, bilibili BV1eLXXBqEgF; GitHub #466; upstream 6bfc0827; `GameData.itemPoolCopies`, `pool.js SharedItemPool`): owned copies across all players, normal 1, advanced 2; the equipment a 〈获得时〉 trait gives outright (SERVER_GAIN_EQUIP: 盟约之币 / 迅捷作战粮 / 谢拉格不融冰 / 变形同构体, also when a strategy grants the same item — `GameData.isTraitFixedItem`, upstream PR #496) holds none and is never refused; non-shop effect-only equipment uncapped |
| `goldenCopies` | `3` | pool copies an elite holds; how many copies merge is each chess / item record's `upgradeNum` |
| `rewardOffer` | `{"count":3,"tierOffset":1,"maxTier":6,"price":0,…}` | merge reward: 3 **different** free chess of tier `min(shopLevel+1,6)` (a short tier tops up from the tier below; `PlayerState.pushRewardOffer`, user playtest #6 item 19) |
| `handFillOrder` | `"rightToLeft"` | not read: the order is `shared/drop.js fillSlot` |
| `borrowCount`, `fallbackBondId`, `defaultBandId`, `defaultStartLp` | `20`, `"emptyShip"`, `"band_bldsk"`, `28` | |
| `diyCharLimitForLevels` | `{"5":2,"6":2}` (规程 only) | the 自选 picks each tier brings into a match from the 12-slot 自选编队, chosen in the CUSTOM_CHECK step (`PHASE.DIY_CHOOSE`, server/match/match/diyChoose.js); absent = every pick plays (盟约) |

### 1.3 Other global keys

| Key | Example | Meaning |
|---|---|---|
| `lpCapPerRound` | `10` | max LP lost per player per normal round |
| `bossOvertimeAfter`, `bossOvertimeDrainPerSec` | `150`, `1` | official `bossTurnHpReduceTime` (150 **real** s): the overtime's length (fallback for `rounds[r].bossOvertimeAfter`) — the merged team LP loses 1 per whole real second from the end of the `levelMaxPlayTime` countdown (120 s; `gamedata.js bossOvertimeStartReal` / `bossOvertimeDue`; first point at 121 s — local patch, maintainer decision 2026-10-09) for at most 150 s, when the server ends the battle |
| `bossHpScale` | `{"formula":"one pool for every boss field …","perPlayer":true,"coop":1,"solo":1,"aliveFull":4,"aliveScaling":false,"aliveAssumed":true,…}` | the leader pool (one for every boss field) = `bosses[id].bloodPoint[difficulty]` × share: `perPlayer` true (the owner's decision of 2026-10-06, adopting PR #209 — it replaces the fixed pool of 「保持固定血量」) — co-op share = `coop` × the players alive when the fight starts (bots and AI 托管 seats count, eliminated and departed seats do not; at most `aliveFull`), solo share = `solo` (1). `perPlayer: false` with `solo: 0.25` restores the fixed pool of 0.1.x (co-op × `coop` whatever the count; `aliveScaling: true` would make it × alive / `aliveFull`, the proportion [ASSUMED, flagged `aliveAssumed`]). `finalAssault.js bossPoolHp(gd, bossId, aliveCount)` / `GameData.bossPoolShare` implement it (DESIGN §20.10, §25.13.4) |
| `hiddenCore` | `{"single":350,"multi":1200,"minTeamLpExclusive":1,"difficulties":["NORMAL","HARD","ABYSS"],"checkedAfterRound":14}` | Σ activated layers must be **>** threshold and LP **>** 1 |
| `dp` | `{"init":10,"perSec":1,"max":99}` | |
| `unite` | `{"maxHelpers":2,"helperOrder":"unitsOnField>activeBond>undownedUnits; pair: unitsOnField>activeBond>activeLayers>undownedUnits, first = right field (PRTS 帮助)","layerGainsEnabled":false,"templates":{"1":"act1autochess_escaped_single","2":"act1autochess_escaped_multi"},…}` | 联防; `helperOrder` documents the rule `server/match/unite.js helperOrder` implements (research 08 §5; ties → seat) |
| `finalAssault` | `{"pairing":"seatOrderPairs","oddPlayerAlone":true,"movableBossPerAlivePlayerSide":true,"layerGainsEnabled":false}` | |
| `eightPlayer` | `{"seats":8,"coopPoolMultiplier":4,"itemPoolMultiplier":2,"bossOvertimeDrainPerSec":2,"hiddenCoreMulti":2400,"aliveFull":8,"spDraftCards":12,"unite":{"maxHelpers":4,"wideFrom":3,"wideTimePerHalf":0.5}}` | the 8-player co-op mode (a remake feature, maintainer decisions 2026-10-16 / 2026-10-19, every value [ASSUMED]): `GameData` (`seats` 8, `large`) reads it over the 4-player values — the shop pool multiplier, × the item stock, the bans when it has a `bans` table (it has none: the 4-player bans, maintainer decision 2026-10-22), the overtime drain, the 隐秘核心 threshold, the leader head count, the 机变 cards, and 联防 up to 4 helpers, 3–4 of them on a wide field of a half each (`server/sim/wideStage.js`: 3 = the 1-helper half + the 2-helper field, 4 = the 2-helper field twice) for the round's limit × halves × `wideTimePerHalf` |
| `timers` | `{"infoCheck":45,"infoCheckHint":5,"bandDraft":50,"bandDraftHint":15,"battleCheck":3,"spFirst":30,"spTurn":16,"chatCd":1,"chatBubble":3,"enterSteps":[…]}` | seconds |
| `bans[difficulty]` | `{"core":3,"addon":4}` (FUNNY `{0,1}`; 规程 `{"core":5,"addon":5}`, maintainer decision 2026-11-13) + `rule` | per-match disabled-bond draw (research 01 A2; no table field — `tools/build-data.mjs seasonBans`) |
| `bandDraft` | `{"skipsPerPlayer":1,"order":"random","duplicatesAllowed":true,"timeoutBandId":"band_bldsk"}` | |
| `titles[]` | `{"id":"comment_1","picId":"comment_icon_1","name":"卫戍之星","stat":"bossDamage","rule":"max","onlyOnWin":true,"text":"…"}` | 评语 + [ASSUMED] criteria; `titleRule` explains assignment |
| `tips[]` | `{"tip":"只有在联合模拟中才能获得奖杯","weight":50}` | gameTipsList |
| `broadcasts[]` | `{"id":"comment_boss_hit_1","type":"BOSS_HIT","priority":30,"text":"{0}博士对敌方领袖造成的伤害超过20%!","textRaw":"<@ba.vup>{0}博士</>…","params":["0.2"]}` | `{0}` player, `{1}` operator/level, `{2}` amount |
| `trophies` | `{"byRoundsPassed":[{"maxRound":4,"FUNNY":0,…},…],"hiddenCore":{…},"multiOnly":true,"medals":[{"count":0,"iconId":"trophy_level1_icon"},…]}` | |
| `roundScores[]` | `{"round":4,"score":50}` | |
| `rewards` | `{"itemId":"act2autochess_token_chess","baseByRoundsPassed":[{"round":1,"count":10,"dailyPoint":10},…],"formula":"…","difficultyFactor":{…},"modeFactor":{…},"milestones":[{"level":1,"tokens":100},…],"daily":{"name":"每日防卫目标","need":200,"bonus":300,"resetHour":4,"rule":"…"}}` | 卫戍认证; `milestones` the levels (milestoneList, cumulative), `daily` the 每日防卫目标 (constData dailyMission*; the bonus and the hour read from its rule text) |
| `constants` | `{"maxLevelCnt":15,"bossTrailerStartRound":3,"singleReconnectTime":86400,…,"pingConds":[…]}` | misc official constData; `singleReconnectTime` (s) = how long a dropped **solo** run stays resumable (server/lobby.js; co-op keeps the 10-minute window) |
| `uiThemes` | `{"ac_n_iron":{"id":"ac_n_iron","name":"乌萨斯齐心团","desc":"…","sortId":2,"thumbnail":"thumbnail_ac_n_iron","preview":"skin_pre_iron","voice":"SINGLE"},…}` | the settings' theme picker: the default skin (`skinConsts.defaultAutoChessSkinId`, our own look) and the themes `shared/protocol.js` `UI_THEME_SEASONS` lists for the season, from autoChessData `skinDataDict` (`name`, `skinDesc`, `sortId`, `thumbnailPicId`, `previewPicId`, `voicePackType`), by id in sortId order; absent when the season lists none (盟约), and the build stops when the table lacks a listed one |
| `ascension` | `{"season":"act3autochess","effects":{"aceffect_enemy_19":{"effectId":"aceffect_enemy_19","effectType":"ENEMY","buffs":[…]},…}}` | 临界 (a remake feature, maintainer decisions 2026-12-18 / 2026-12-21, [ASSUMED]; a season with `shared/seasons.js` `ascension`): the ENEMY effects `shared/ruleset.js` `ASCENSION_LADDER` names — id, type and buffs as `season`'s generated `effects.json` has them (their names stay that season's texts) (build that season first; an id it lacks stops the build) — `GameData.ascensionScales` folds them as round effects (`docs/rules/sim.md` 「임계 사다리」) |

---

## 2. `chess.json` — `{ [chessId]: Chess }` (266 = 133 normal + 133 golden)

112 are `visible` (non-hidden, non-DIY) normal chess: per tier 16/17/19/22/19/19. 17 are `isHidden` (retired
上半 entries or effect-only such as `chess_char_1_15_a` 盟约·辅助干员 from band Pith); 4 are DIY (甄选) slots.

| Field | Example | Meaning |
|---|---|---|
| `chessId`, `baseId`, `goldenId`, `isGolden` | `"chess_char_1_01_b"`, `"chess_char_1_01_a"`, `"chess_char_1_01_b"`, `true` | normal/golden pair |
| `tier` | `1` | 阶 I–VI (shop tier) |
| `identifier`, `shopSortId` | `133`, `1` | official ordering |
| `isHidden`, `isDiy`, `visible` | | `visible = !isHidden && !isDiy` (only visible chess enter the shop pool) |
| `chessType` | `"PRESET"` | `PRESET` / `NORMAL` / `DIY` |
| `backup` | `{"charId":"char_611_acnipe","tmplId":null,"skillIndex":2,"uniEquipId":"uniequip_002_acnipe","potRank":0}` (`chess_char_5_22_a/_b`, 妮芙) | the shop row's official stand-in fields, verbatim (`backupCharId`, `backupTmplId`, `backupCharSkillIndex`, `backupCharUniEquipId`, `backupCharPotRank`), the same on both forms: PRESET (特许) = itself, NORMAL = the 补位 stand-in fielded when the player marked the operator as not owned (干员持有, §18), DIY = none (`charId` null) |
| `charId` | `"char_498_inside"` | operator (null for DIY) |
| `name`, `appellation` | `"隐现"`, `"Insider"` | |
| `rarity` | `5` | stars 1–6 |
| `profession`, `subProfessionId`, `subProfessionName`, `position` | `"SNIPER"`, `"fastshot"`, `"速射手"`, `"RANGED"` | |
| `placement` | | not stored. A MELEE chess may also stand on a 高台 when its trait without a module (`traitBase`, else `trait`) reads 「可以放置于远程位」 — the 钩索师 / 推击手 branch trait: 歌蕾蒂娅, 崖心, 见行者, normal and elite; the module does not matter (every module of the three keeps the line). Read at place time (`shared/highGround.js meleeOnHighGround`, `board.js positionClass`); the owner's decision of 2026-10-05, following PRTS (it reverses the 2026-10-04 one: elite 歌蕾蒂娅 with HOK-Y only). `position` stays MELEE for the battle |
| `nationId` | `"laterano"` | |
| `powers` | `["lungmen","penguin","siracusa"]` | the group tags: `nationId` / `groupId` / `teamId` of `mainPower` and of every `subPower`, no repeats — operator talents name factions by these, never by the bonds (docs/rules/sim.md 「진영 판정은 소속 태그」) |
| `bonds[]` | `["lateranoShip","swiftShip"]` | bondIds (→ `bonds.json`) |
| `garrisonIds[]` | `["garrison_16_b"]` | 特质 (→ `garrisons.json`); first = displayed trait |
| `price`, `sellPrice` | `2`, `1` | |
| `upgradeNum`, `upgradeChessId` | `3`, `"chess_char_1_01_b"` | copies needed to merge (风丸 2; golden 0) |
| `status` | `{"phase":2,"level":50,"skillLevel":7,"equipLevel":1}` | training status used for all numbers |
| `stats` | `{"maxHp":1421,"atk":531,"def":167,"res":0,"cost":12,"blockCnt":1,"bat":1,"aspd":100,"respawnTime":70,"spRecovery":1,"hpRecoveryPerSec":0,"moveSpeed":1,"tauntLevel":0,"massLevel":0,"deployLimit":1,"deckStack":0}` | keyframes linearly interpolated at `status` **plus every potential attribute modifier** (full potential, 潜能 6 — the default; character_table `potentialRanks` 1–5 — 「攻击力+N」, 「部署费用-1」, 「再部署时间-N秒」, 生命 / 防御 / 法抗 / 攻速 — added to the raw values: the official records carry no potential, a tournament video shows 刺玫 at ATK 435 / cost 15 = her E1 Lv55 413 / 17 + 攻击力+22 and two 部署费用-1; a lower potential — the player's 干员调配 setting since 0.2.2 — reads `potDown`, §2.3), hp/atk/def/cost/block/respawn rounded; **golden includes the module attribute bonus**. `aspd` 100 = base (module attack_speed added). Talent stat boosts are NOT folded in. |
| `immunities` | `{"stun":false,"silence":false,"sleep":false,"frozen":false,"levitate":false}` | |
| `rangeId`, `rangeGrid` | `"3-3"`, `[[1,0],[1,1],…]` | attack range at `status` |
| `dmgType` | `"phys"` | `phys` / `arts` / `heal` (derived, see §2.1) |
| `attackKind` | `"ranged"` | `melee` / `ranged` / `heal` / `none` |
| `projectile` | `"arrow"` | `arrow` (phys ranged) / `bolt` (arts ranged) / `orb` (heal) / `none` |
| `canHitFly` | `true` | |
| `targetPriority` | `"fly"` | from trait text: `fly` (优先攻击空中单位), `lowestDef` (防御力最低), else `null` |
| `trait` | `{"desc":"优先攻击空中单位","descRaw":"…","bb":{"atk_scale":1.1},"bbStr":{},"rangeGrid":null,"moduleDesc":"攻击空中单位时攻击力提升至110%","moduleDescRaw":"…"}` | profession trait (+ golden module trait upgrade merged into `bb`; `rangeGrid` = trait-effect area, e.g. 散射手 front row — **not** the attack range). `desc` = the class trait, or the module's rewrite of it (official `overrideDescripton`); `moduleDesc` = the module's added line (official `additionalDescription`, PRTS 「特性追加」), which the client shows after `desc`, never alone (0.2.0, community report item 16.2). A module part that only adds a display line (official target `DISPLAY`, no rewrite) fills that line with its blackboard and leaves `desc` at the class trait's numbers — 圣约送葬人 REA-Y: `desc` heals 50, `moduleDesc` 攻击速度+12 (0.2.2, GitHub #400); `bb` still merges every part (what the kits read). Flags from `moduleDesc`, present only when true — `rangeUp` (reads 攻击范围扩大: the module's own range grid is the attack range) and `otherMode` (reads 集成战略: its 攻击距离 works in another mode only): shared/loadoutRecord.js attackRangeGrid / traitRangeExtend read them, because the game-text overlays (data/i18n) translate `moduleDesc` |
| `skill` | see below | default skill at `status.skillLevel` (normal 4, golden 7) |
| `skills[]` | `[{…skill record…, "index":0, "isDefault":false}, {…, "index":1, "isDefault":true}]` | **loadout choices** (DESIGN §16): every skill unlocked at `status` (E1 ⇒ S1–S2, E2 ⇒ S1–S3; the default is always listed), same shape as `skill` + `isDefault`, at the chess skill level, `trigger` resolved **for that skill index** (§2.2). The `isDefault` entry equals `skill` |
| `modules[]`, `statsBase`, `traitBase`, `talentsBase` | see §2.2 | golden chess with `equipLevel > 0` only: selectable modules + the no-module base they apply to |
| `loadoutDefault` | `{"skill":0,"module":"none"}` | a few normal chess only: the 干员调配 default in place of the official one (maintainer decisions 2026-10-22 盟约, 2026-11-14 规程; tools/build-data.mjs `LOADOUT_DEFAULTS` per season, the build stops on an entry naming another operator or no choice; read by shared/protocol.js `loadoutOptions`). Not an official field: `skill` / `skills[].isDefault` / the elite's module stay official |
| `talents[]` | `{"index":0,"name":"火力支援","desc":"…","descRaw":"…","bb":{"self_ammo":3,"duration":20,"ally_ammo":1},"bbStr":{},"rangeGrid":null,"tokenKey":null,"hidden":false,"fromModule":false}` | best unlocked candidate at `status` at full potential (candidates up to `requiredPotentialRank` 5: the 「天赋效果增强」 steps; module talent candidates the same — an entry a lower potential changes chains its lower candidates, `potMin` / `potBelow`, §2.3); golden: module talent upgrades applied (`fromModule`); module data-only talents have `name:null, hidden:true`. A module upgrade of an existing talent **merges** blackboards (module keys win, base keys it does not restate are kept — e.g. 宴 keeps `min_attack_speed`; 仇白's upgrade adds `atk_scale_t` next to the old `atk_scale`: prefer the key the text uses). Module parts flagged `isToken` are **not** applied to the operator; they upgrade its summons (tokens.json variants). `containerTokenKey`: the official talent token id when it is a container missing from character_table (凛御银灰), `tokenKey` then holds the default skill's token. `attackRange: true` (present only when true): the talent's `rangeGrid` replaces the default attack range — the charpack's `Talents/<prefabKey>` with `_overrideDefaultRangeId` (tools/assets/local-char-modes.json `rangeTalents`), 霜叶's elite 掩护打击; shared/loadoutRecord.js attackRangeGrid draws it |
| `tokens[]` | `["token_10028_vigil_wolf"]` | summons (→ `tokens.json`): displayTokenDict + default-skill `overrideTokenKey` + talent `tokenKey`; `tokens.json → variants[chessId].sources` tells which (a `display`-only token is not produced by this chess's default skill or talents) |
| `module` | `{"id":"uniequip_002_inside","name":"“最初的惊喜”","type":"MAR-X","level":1,"active":true}` | active only on golden chess |
| `assets` | `{"avatar":"char_498_inside_2","portrait":"char_498_inside_2","spine":"char_498_inside","skillIcon":"skchr_inside_2","subProfIcon":"sub_fastshot_icon"}` | asset **ids** (URLs in `data/assets.json`); golden uses the E2 art when it exists |
| `attackAnim` | `{"base":{"clip":"Attack","dur":1.633,"hit":0.533,"max":-1,"sel":1},"skills":[null,null]}` (送葬人) | the attack clip of each attack mode (`noClip` 1: its ability plays none, `clip` is the clip on the track meanwhile — the Default mode's `Idle`, a skill mode's stance — timed by `pre`, that clip's next OnAttack `hit` (looping `dur` s from `loopAt` s after the mode began) or the interval) — `base` its Default mode, `skills[i]` the mode skill index i switches to (null: it keeps the Default one; shared/skill-modes.js) — with the clip's length and first OnAttack frame (`hit`, absent: none; the Front skeleton of data/assets.json) and its attack ability's timing: `max` `_maxAnimScale` (−1 = no bound), `pre` `_preDelay` (only when not 0), `wait: 0` (`_waitForAttackEvent` off), `sel` `_selectTargetTiming` (only when not 0), `noT: 1` `_allowNoTarget`, `toPos: 1` `_emitToInputPosWhenTargetIsInvalid` (with it: it fires where its target stood, `ai.js shootAt`). Not in the game tables: `tools/build-data.mjs opAttackAnim` reads tools/assets/local-attack-timing.json (tools/local-extract/attack_timing.py, from the client's charpack prefabs). sim/ai.js `attackTiming`; null = unknown (the strike as the swing starts). A 要塞's record carries `ranged`, the same fields for its ranged swing, when that clip times differently (`Body/Attack/RangedAttack`; server/sim/ai.js attackTiming). `signals` (only where the model's attack role names such clips — data/assets.json `anims.attack.signals`): the same fields for each clip another ability of the attack group plays (琳琅诗怀雅's `healAlly` / `spawnToken`, read by ai.js startTurn). |
| `shot` | `{"base":{"key":"projectile_silent","mount":"MUZZLE","height":0.3,"life":10,"move":"PARACURVE","speed":5},"skills":[null,null]}` (赫默) | the official projectile of each attack mode's normal attack (heal), indexed as `attackAnim` (`skills[i]` null: the skill keeps the Default mode's): `key` / `mount` / `move` / `speed` … as enemies.json `proj` (§9); `{"move":"NONE","speed":0}` without a key = the attack has no projectile (能天使's Default mode, 夕, 白面鸮: the hit lands at the strike); `land` = when the hit of an AttachToTarget shot that is not instant lands, s after it is fired (迷迭香 S2 1.2: reached only when its life ends; 寒檀 S2 0.6: `_delayTime` after it reaches — tools/local-extract/enemy_projectiles.py `attach_land`); `combat: 1` = the mode's blocked attack (`Body/Combat`) has none (拉普兰德: the enemies she blocks are hit at the strike); `melee` = the projectile a 要塞's blocked attack fires instead (号角 S2); `drone` = [the projectile of each attached drone of a 驭械术师's attack in that mode, with its own `mount` / `from`]; `signals` = { ability: shot } the ones other abilities of the mode's attack group shoot (蕾缪安 S2's Aim); `from` { F, B?, D?, by?, o? } = where it leaves the model, on the Front / Back skeleton and in the facing-down clip (`D`, played as `by` says: `face` / `deploy` / `deploy+face`); a skill's own flying shot carries `clip` / `at` too, as `throws`; `throws[i]` (absent when no skill has one) = the projectile a timed skill i's prefab throws by an ability of its own, as a shot, with `clip` / `at` the clip of that ability and the clip second it leaves at (its `from` is posed there) (`char_4198_christ` S2's spirit, PARACURVE `height` 0.6: her kit flies it from its muzzle at its `speed` and render/fxgame.js `skillShotOut` flies it on its lob), null for the other skills; `move` `OTHER` = a movement behaviour the extract does not read (丰川祥子's notes), or a skill mode with no attack ability read (灵知 S2) — the kind's speed. Not in the game tables: `tools/build-data.mjs opShot` reads tools/assets/local-op-projectiles.json (tools/local-extract/op_projectiles.py, from the charpack prefabs and [uc]projectiles.ab). sim/ai.js `opShot` times the hit by it, render/fx/speeds.js `opProjSpeed` draws it over the same time; null = not read (the profile's `PROJECTILE_SPEEDS` kind). A flying shot (`speed` > 0) carries `from` `{F:[du,dv],B?:[du,dv]}`: where it leaves the default model, the mount point at the strike of the mode's attack clip in tiles from the model's root (du along the Front model's facing, dv up; B the Back model's; `GROUND` `[0,0]`) — tools/build-data.mjs `opMounts` from tools/assets/op-mount-poses.json (tools/assets/mount-poses.mjs) |
| `hitAt` | `{"F":[0,0.486]}` | the operator's hit point on its default model (where shots aimed at it end), as `from`; tools/build-data.mjs `opHitAt` from tools/assets/local-char-points.json `hit` |
| `lift` | `{"height":0.8,"start":[[0.8,0,0.8333],[0.8,0,0.8333]],"end":[[0,0,0.8333],[0,0,0.8333]]}` (蒂比) | only an operator whose charpack moves its model's height (ModifyGraphicHolderHeight): `height` while it takes off (起飞), `high` / `highSkill` where that skill's 【移动】 lands it on a high-ground tile (予愿安洁莉娜 S3 0.4); `born` / `start[]` / `end[]` = [height, wait s, duration s] from its deployment and each skill's start and end when every skill has both (render/units.js runs them on that clock; a skill in `chant[]` counts its start from its chant's end) — tools/build-data.mjs `opLift` from tools/assets/local-char-modes.json `height` (docs/rules/render.md 「이륙 높이」) |
| `diyRequirement` | `"TIER_6"` | DIY only |
| `potDown` | `{"0":{"stats.cost":17},"1":{"stats.respawnTime":70},"2":{"stats.atk":413},"4":{"stats.cost":16}}` (`chess_char_1_06_a`, 刺玫) | what a lower potential changes (§2.3; absent when nothing does: the DIY slots, 盟约·辅助干员) |

`skill`:

| Field | Example | Meaning |
|---|---|---|
| `skillId`, `iconId`, `name`, `level`, `index` | `"skchr_inside_2"`, `"skchr_inside_2"`, `"“解决麻烦”"`, `7`, `1` | `index` = character skill slot |
| `desc`, `descRaw` | `"攻击力+100%，…攻击装有14发弹药…"` | placeholders resolved |
| `skillType` | `"MANUAL"` | `MANUAL` / `AUTO` / `PASSIVE` |
| `durationType` | `"AMMO"` | `NONE` / `AMMO` |
| `duration` | `0` | seconds (0 = instant/ammo) |
| `spType` | `"INCREASE_WITH_TIME"` | also `INCREASE_WHEN_ATTACK`, `INCREASE_WHEN_TAKEN_DAMAGE`, `ON_DEPLOY` (passive, no SP) |
| `spCost`, `initSp`, `maxChargeTime`, `increment` | `20`, `10`, `1`, `1` | `maxChargeTime > 1` ⇒ charges |
| `bb`, `bbStr` | `{"atk":1,"base_attack_time":-0.3,"attack@trigger_time":14}` | kit input (DESIGN §5.6) |
| `rangeId`, `rangeGrid` | `null` | skill range override |
| `passiveRange` | `true` | present only when true: with this skill the operator fights with its `rangeGrid` from its deployment — the text reads "被动效果：攻击范围扩大" (引星棘刺 S3), or the skill prefab deploys it in a mode of the skill's range modes (`_defaultModeIndex` is its `_rangeIdModeIndex` or in `_extraRangeIdModeIndices`: tools/assets/local-char-modes.json `rangeSkills`, 云迹 S1, 予愿安洁莉娜 S1) and the skill has a `rangeId`; shared/loadoutRecord.js attackRangeGrid draws it |
| `prefabId`, `overrideTokenKey` | | |
| `trigger` | `{"rule":"DEFAULT","rawRule":"DEFAULT","customRangeGrid":null}` | auto-cast rule (the official 技能策略, PRTS 卫戍协议/帮助 §作战阶段 技能操作; §2.2). `rule` ∈ `DEFAULT` (basic strategy, client `AutoChessBattleTrigger._DefaultTriggerSkill` — maintainer decision 2026-10-11, docs/rules/sim.md 「스킬 범위 발동」: a MANUAL skill with a `rangeId` has `customRangeGrid` = its `rangeGrid` — a selectable enemy, ground or air, in that box casts it, a heal skill too; an attack-range change included, its `rangeId` is the new range; one without has `customRangeGrid` `null` — the unit attacking), `TAKE_DAMAGE` (every MANUAL 重装 skill, the stand-ins' and 自选 forms' too — the deviations of DESIGN §21.29 / §22.10 are gone, maintainer decision 2026-10-28; a hit casts it, and so does a target of its attack at the 0.2 s pass), `SP_FULL` (official `ALWAYS`: 执旗手 / 战术家 / 吟游者 MANUAL skills), `CUSTOM_RANGE` (official `CUSTOM_RANGE_SEARCH_ENEMY`, uses `customRangeGrid`), `SEARCH` (解放者 / 阵法术师 MANUAL skills, 安洁莉娜 S2/S3 — with or without a `rangeId`, `customRangeGrid` `null`). Until 2026-10-11 the owner's provisional rules gave a MANUAL skill with a 技能范围 of its own `SKILL_RANGE` and one whose running range strictly contained the operator's `ACTIVE_RANGE`; the data has neither now (the build fails on `ACTIVE_RANGE`), `MLYSS_WTRMAN` (缪尔赛思), `GDGLOW_SKILL_2` (荒芜拉普兰德, 纯烬艾雅法拉 S3: "全场存在可选目标时释放技能" — any enemy on the field). `allies: true` (only then present): an ally row the engine plays as one of its rules on an injured, healable ally of `customRangeGrid` — 黍 S3 (data/backups.json): official `TRY_SEARCH_ALLY_SKILL` ("技能范围内存在可治疗的我方单位时释放技能") → `SKILL_RANGE` on its x-2 (`tools/build-data.mjs TRIGGER_ALLY_RULES`). |
| `bulletMode` | `1` | the client's `_showSpAsBulletMode` of the skill prefab (`tools/local-extract/skill_hud.py` → `tools/assets/local-skill-hud.json`; absent when not read): 1 = while the skill is affecting (a passive one always) the unit's HUD shows the bullet bar instead of the SP row — an ammo skill's bullets left, any other skill's SP (琳琅诗怀雅's coins); 0 = never (an ammo skill keeps the draining cast bar: 新约能天使 S2 / S3). Display only (`server/sim/local-hud.js bulletView`, docs/rules/ui.md 「탄환형 스킬」) |
| `charWord` | `false` | the skill prefab's `_playCharWordVoice` is off (`tools/local-extract/skill_cast.py` `word` 0 → `tools/assets/local-skill-cast.json`; absent = on): the skill is cast without the operator's 作战中 line (client `VoicePlayer._OnSkillCasted`; `public/js/voicePolicy.js`). 浊心斯卡蒂's S1–S3, whose dubbed start sound carries the line (docs/rules/audio.md 「더빙 효과음」) |

### 2.1 Combat classification heuristic (`dmgType` / `attackKind` / `projectile` / `canHitFly`)
- `dmgType`: MEDIC (except `incantationmedic`) and `bard` → `heal`; trait text containing 法术伤害 or profession CASTER → `arts` — but a trait whose 法术伤害 comes only with a running skill ("技能开启时普通攻击会造成法术伤害": 驭法铁卫, 斩业星熊) keeps the normal attack's `phys` (display / the bot; the kit switches to arts while a skill runs; 0.2.0); else `phys`.
- `attackKind`: `bard`, `phalanx`, `librator` → `none` (no normal attack); heal → `heal`; position RANGED or melee sub-professions with a ranged normal attack (`lord`, `fortress`, `shotprotector`, `agent`, `hookmaster`) → `ranged`; else `melee`. The two lists of sub-professions are `shared/subprofessions.js`, which the sim's profession table reads too.
- `canHitFly`: ranged attackers unless the trait says 地面敌人 (投掷手) or the sub-profession is `fortress` (要塞: 灰毫, 号角 — DESIGN §22.13); `skywalker` (蒂比) true (both rows of `shared/subprofessions.js`).
- These are defaults for the generic engine; kits may override.

### 2.2 Loadout choices: skills & modules (DESIGN §16)

Before a match the player may pick, per base chess, the equipped **skill** (any index legal for both the normal and the
elite record — `shared/protocol.js loadoutOptions`) and, for the elite, the **module** (or none). The data carries
everything needed to resolve a unit for `(chessId, skillIndex, moduleId)` (`simdata resolveLoadout / loadoutRecord`,
`DataSource.getChess(id, loadout)`):

- `skills[]` — see the table above. Triggers per skill (`tools/build-data.mjs resolveTrigger`): charId rows (exact
  `skillIndex`, or −1 = every skill) → subProfession rows → profession rows. The class rows apply to **every skill
  index** — PRTS names whole classes ("重装干员", "先锋-战术家、先锋-执旗手、辅助-吟游者分支干员", "近卫-解放者、术师-阵法术师
  分支干员"; a phalanx never attacks with its skill off, so the row must cover 薄绿's default S2) — but only to **MANUAL**
  skills: an AUTO skill keeps its own rule (DEFAULT; kits add a base-game rule where needed, e.g. 古米 S1). Then a
  MANUAL skill on DEFAULT (no row, or a DEFAULT row)
  with a `rangeId` gets `customRangeGrid` = its `rangeGrid` (client `_DefaultTriggerSkill`, maintainer decision
  2026-10-11; stand-in and 自选 forms alike), one without keeps `null`. `customRangeGrid` of `CUSTOM_RANGE` from
  `skillRangeDict[skillId]`. (Until 2026-10-11: `SKILL_RANGE` for a 技能范围 that was no attack-range change and the
  owner's `ACTIVE_RANGE` for a larger running range, the SEARCH row included — docs/rules/sim.md 「되돌리기」.) (Research 03 Addendum C1 read the rows'
  `skillIndex 0` as "skill 1 only" after BWIKI's transcription; superseded by user playtest #6.)
- `modules[]` (golden, `equipLevel > 0`): every **ADVANCED** `uniequip` of the character (the INITIAL `uniequip_001_*`
  is "no module" = choice `'none'`), in official order, at the chess `equipLevel` (1, T6: 3):

| Field | Example (`chess_char_6_11_b`) | Meaning |
|---|---|---|
| `uniEquipId`, `name`, `typeName`, `typeIcon`, `icon` | `"uniequip_003_mlyss"`, `"落叶四季"`, `"TAC-Y"`, `"tac-y"`, `"uniequip_003_mlyss"` | |
| `isDefault`, `level` | `false`, `3` | default = `defaultUniEquipId` (= `module.id`) |
| `attr` | `{"maxHp":170,"atk":28,"def":28}` | flat stat additions (stat field names): `stats = statsBase[f] + attr[f]` (float-noise cleaned) |
| `traitOverride` | `{"desc":"…提升至165%","descRaw":…,"bb":{"atk_scale":1.65},"bbStr":{},"rangeGrid":null,"moduleDesc"?:…}` \| `null` | the full trait with this module (`desc`, then the added line `moduleDesc` when present, and its `rangeUp` / `otherMode` flags — see `trait` above); `null` ⇒ `traitBase` |
| `talentChanges[]` | `{"talentIndex":1,"name":"开源节流","desc":…,"descRaw":…,"bb":{"cost":-2,"runtime_cost":-2},"bbStr":{},"rangeGrid":null,"tokenKey":null,"hidden":false}` | talent additions/overrides (`talentIndex` −1 = new hidden data-only talent); applied to `talentsBase` with the build's merge rule (`simdata composeTalents`: override of an existing index merges blackboards, module keys win) |

- `statsBase` / `traitBase` / `talentsBase` — the golden record **without** any module (`stats` / `trait` / `talents`
  keep the default module, unchanged). `test/data.test.js` proves that composing the default module onto the base
  reproduces `stats`, `trait` and `talents` exactly for every golden chess.
- Goldens without a default module (蒂比; 凛御银灰 until the tables of 2026-11-01, which give it 邀约 as a choice): no module is the default, `modules` holds the choices (`[]` for 蒂比), base = own values. Normal chess have none of these fields.
- Module parts flagged `isToken` and the per-token attribute blackboards go to the summons: `tokens.json →
  variants[owner].byModule` (§14). Module choices never change the combat classification (`dmgType`…; the build warns
  if one ever would).

### 2.3 Potential below full potential: `potDown` and chained talents (0.2.2)

Potential (潜能 1–6) is the player's per-operator setting (干员调配, the owner's decision of 2026-10-08 — default 潜能 6;
official: 调度手册 「卫戍协议中干员潜能由自身已持有干员潜能决定」). Every record is built at **full potential** and carries
what each lower one changes; `shared/potential.js atPotential(rec, potential)` composes the record at a potential
(data rank r = potential − 1, character_table's `potentialRanks[r]` being the step from rank r to r + 1). The same
annotation is on chess records, `backups.json` unit forms (§18) and token variants (`tokens.json` and `backups.json`
`tokens` variants, §14 — the owner's potential; a token record's top-level defaults stay full):

- `potDown`: `{ "<rank>": { "<dotted.path>": value } }` — for each rank 0–4, the exact value at that rank of every leaf
  that differs from the rank above (`stats.*` / `statsBase.*` of a record, `stats.*` of a form; a variant's
  `stats.deployLimit`, `stats.deckStack`, `count`, `bySkill.<i>.count`, `byModule.<id>.stats.*`). Applied from rank 4
  down to the wanted rank, each value overwriting, so every leaf ends at its value for that rank.
- a talent entry (`talents`, `talentsBase`, `modules[].talentChanges`; a variant's `talents` and `byModule[*].talents`)
  that a lower rank changes: `potMin` = the lowest rank it holds for, `potBelow` = the fields the entry below it
  changes (`desc`, `descRaw`, `bb` …), itself chained the same way — the candidates by `requiredPotentialRank`
  (刺玫's 土壤基肥改良 `potMin` 4: 11% → 8%; Mon3tr's 不毁重构 below its owner's rank 4: 3 s / 1200).

`tools/build-data.mjs` runs the chess / backups / tokens builders at every rank (`ctx.potRank`) and annotates the
full-rank build from the others; the build fails unless `atRank` rebuilds every rank exactly, and the unit-form parity
(§18) holds at every rank. Nothing else depends on potential (no skill, trait or list length). The data translations
(`data/i18n/*.json`) translate the chained texts too. 练度 (the 自持有 bonus) is no record field: it is the
`char_attribute_mul` of the effects.json CHAR_MAP records `aceffect_char_1…4` (§7), applied to the unit.

---

## 3. `bonds.json` — `{ [bondId]: Bond }` (23 bonds, 8 core)

| Field | Example (`deputShip`) | Meaning |
|---|---|---|
| `bondId`, `name`, `identifier` | `"deputShip"`, `"助力"`, `14` | |
| `isCore`, `bondType`, `bondOrder`, `powerIdList` | `false`, `"REGULAR"`, `2`, `[]` | core = `isPower` (SEASON); `powerIdList` = nation/group/team ids for DIY bond derivation (`backups.json diy.operators[*].bonds`, §18) |
| `iconId` | `"icon_deputShip"` | |
| `activeCount` | `2` | official activation count |
| `thresholds` | `[2,3]` | ascending member counts that raise the tier (tier = number of thresholds reached). yan `[3,6,9]`, egir `[3,5]`, sunt `[2,5]`, solo `[1]` |
| `maxCount` | `null` (solo `1`) | `count_threshold_downward`: active only while `count ≤ maxCount` |
| `thresholdTemplate` | `"count_threshold_upward"` | also `_downward` (独行), `_upward_golden` (绝技) |
| `countMode` | `"BOARD"` | `BOARD` (distinct base chess on board), `BOARD_AND_DECK` (+hand: 远见/奇迹/投资人), `BOARD_ALL_CHESS` (绝技: every golden chess on board, duplicates count) |
| `countsHand`, `countsGoldenOnly` | `false`, `false` | convenience flags |
| `activeType`, `isActiveInDeck`, `noStack`, `weight`, `maxInactiveBondCount` | `"BATTLE"`, `false`, `false`, `10`, `-1` | `weight` 0 ⇒ never drawn for per-match bans |
| `layerMilestones[]` | `[{"layer":25,"mode":"every","effect":"bond_layer_added_reward_equip"}]` | layer-based powers: `reach` (while L ≥ layer), `every` (each multiple), `first` (latched once) |
| `phase` | 规程 only: `{"by":"members","at":[2,3]}` (远见 `{"by":"layers","at":[80,150]}`, 独行 `null`) | the HUD's 阶段 Ⅰ·Ⅱ: `effectDescParamDataDict[effectId]` phaseType (`PEOPLE_COUNT` → `members`, `STACK_COUNT` → `layers`, `NONE` → `null`) and bondPhaseCountList; the phase is how many of `at` the active bond's count or stacks reached (`ui/bondStrip.js bondPhaseOf`). The 33 effects.json records with an entry carry the same `phase` for a direction switch; 盟约 has no such table, and no field |
| `desc`, `descRaw` | | bond panel text |
| `effectId`, `effectName`, `effectDesc`, `effectDescRaw` | `"bondeffect_deput"`, …, `"所有干员防御力+{0:0%}（受层数影响）…"` | in-battle text with **positional** placeholders |
| `effectDescParams[]` | `[{"index":0,"format":"0%","base":"base_def","perStack":"def_per_stack"}]` | `{i:fmt}` = `bb[base] + bb[perStack] × layers` — layers never exceed 999 (the official `MAX_GARRISON_STACK`, not in any table: shared/constants.js `BOND_LAYER_CAP`, research 11) |
| `bb`, `bbStr` | `{"base_def":0.15,"def_per_stack":0.012,"respawn_time":-0.3,"layer":2,"count":3,"more_layer":4}` | all buffs merged (first wins) |
| `buffs[]` | `[{"key":"env_gbuff_new","bb":{…},"bbStr":{"key":"act1autochess_bond_eff_deput"}}, …]` | exact official buffs (e.g. 萨尔贡 has a second buff valid only with `band_narant`) |
| `baseParams`, `perStackParams` | `["base_def"]`, `["def_per_stack"]` | official descParamBaseList / descParamPerStackList (盟约); 规程 keeps them on the effect instead — `effectDescParamDataDict[effectId].descParamInfos` (descParamBase / descParamPerStack, and descParamMax: a cap, 0 for none, which `effectDescParams[].max` carries); its effects.json records carry the same keys as `descParams` for a direction switch |
| `members[]`, `visibleMembers[]` | `["chess_char_1_06_a",…]` | base (normal) chessIds incl. hidden / only visible |
| `gainEffect` | `"common_067_trail_01"` | the season's `garrisonHintEffect` (`battle/battle_misc_table.json`), the same for every bond: played for a gain of its layers that comes from no 特质 |
| `spec` | `{"tiers":[{"need":"…","effect":"…"}],"formulas":{…},"layerGain":"…",…}` | research 02 implementer spec (null without research) |

## 4. `garrisons.json` — `{ [garrisonId]: Garrison }` (249; 43 distinct `effectKey`s)

| Field | Example | Meaning |
|---|---|---|
| `garrisonId` | `"garrison_30_a"` | `_a` normal, `_b` golden version |
| `desc`, `descRaw` | `"<获得时>获得等于当前调度中心等级的【炎】层数（无需激活盟约）"` | |
| `eventType`, `eventTypeDesc`, `eventTypeIcon` | `"SERVER_GAIN"`, `"单次叠加"`, `"icon_bond"` | `IN_BATTLE`, `SERVER_GAIN` 获得时, `SERVER_PREP_START` 进入休整期时, `SERVER_PREP_FIN` 休整期结束时, `SERVER_CHESS_SOLD`, `SERVER_PRICE`, `SERVER_REFRESH_SHOP` |
| `effectType` | `"SERVER_ADD_BOND_METHOD"` | |
| `effectKey` | `"SERVER_ADD_BOND_METHOD"` / `"act1autochess_gar_eff_attrByBond"` | handler key: `bbStr.key` (battle runes) else `effectType` |
| `battleRuneKey`, `charLevel` | `null`, `0` | |
| `eventEffect` | `"map_v079_buff03"` / `"common_067_trail_01"` / `null` | the effect over the operator when the 特质 takes effect (`shared/traitFx.js`): 规程's table names one for every type but `icon_bond`; an `icon_bond` one takes the season's `garrisonHintEffect` (`battle/battle_misc_table.json`); `null` for the other 盟约 ones, whose table has no such field |
| `bb`, `bbStr` | `{"multi":1}`, `{"add_method":"shoplv","bond":"yanShip"}` | |
| `owners[]` | `["chess_char_1_03_a"]` | chess carrying it (includes garrisons referenced by other garrisons, which may have no owner) |

## 5. `items.json` — `{ [itemChessId]: Item }` (115 = 56 EQUIP × 2 + 3 MAGIC)

| Field | Example (`chess_item_1_01_e_a`) | Meaning |
|---|---|---|
| `id`, `baseId`, `goldenId`, `isGolden` | `"chess_item_1_01_e_a"`, …, `"chess_item_1_01_e_b"`, `false` | |
| `trapId`, `iconId` | `"trap_1041_acarm041"` | icon id = trapId |
| `identifier`, `shopSortId` | `267`, `1` | |
| `name` | `"维式重锤"` | |
| `itemType` | `"EQUIP"` | `EQUIP` (equipped, max 2) / `MAGIC` (Arts, dropped on a tile) |
| `tier`, `price`, `hideInShop` | `1`, `1`, `false` | golden price 5 (never sold in shop) |
| `shopExcluded`, `shopExcludedBy` | `false`, `null` / `true`, `"维多利亚盟约每25层 / 洛洛的定制品"` | effect-only items the shop never sells although the official table does not hide them (`tools/build-data.mjs`, sourced: the 4 special 维式重锤 — 战栗 / 坚固 / 加速 / 灼燃, the kinds the season's effects list as `hammer_N`, `specialHammerIds` — and 突变细胞, `SHOP_EXCLUDED_ITEMS`; user playtest #4 item 5), normal and golden. `sim/simdata.js isShopItem` (non-golden EQUIP, not `hideInShop`, not `shopExcluded`) is the one predicate of every shop-item draw (the shop's item slot, 道具补给 / 机密商店 cards, `pool_equip_normal` / `_shop_1` / `_narant`, `Match.rollItemId`): 51 of the 56 normal items; a pool may additionally name effect-only ids in its own `plus` list (`pool_equip_kathe` → 突变细胞, upstream #631: still never sold, but the 定向投放 roll offers it at any shop level) — the shop's own draws never read `plus`; the item card shows `shopExcludedBy` as the source. In 规程 the special hammers of `specialHammerIds` (the four and 电流维式重锤) are the ones left out (maintainer decision 2026-11-11 [ASSUMED]: the shop pool is server-side) |
| `mergeable`, `upgradeNum`, `upgradeChessId` | `true`, `2`, `"chess_item_1_01_e_b"` | 2 copies → golden; `upgradeNum` 100 = never merges |
| `duration` | `-1` | trapDuration |
| `giveBondId`, `givePowerId`, `canGiveBond` | `"victoriaShip"`, `null`, `false` | 变形同构体 (`canGiveBond`) grants the `giveBondId` of the *other* equipped item |
| `requiresBondId` | `null` / `"yanShip"` | VI-tier bond signature items (research 04) |
| `effectId`, `effectName`, `desc`, `descRaw` | `"eff_acarm041"`, …, `"攻击力+15%"` | |
| `noDiy` | `true` (absent otherwise) | the effect text reads 「无法装备给自编干员」 (信标, every season's key): the equip gate (`player/items.js`), the client's `equipCheck` and the bot's `itemTarget` refuse a 自选 carrier |
| `noDir` | `true` (absent otherwise) | its trap prefab's build condition asks for no direction (as a summon's `noDir`): every equipment and every Art but 画卷 — an Art used with it skips the wheel and faces RIGHT (`ui/gameLogic/facing.js hasFacing`, `PlayerState.useArt`) |
| `buffs[]`, `params` | `[{"key":"env_gbuff_new_with_verify","countType":"NONE","bb":{"atk":0.15},"bbStr":{"key":"attr_common_global_buff"}}]` | |
| `category`, `kind`, `family` | `"STAT"`, `"passive"`, `null` | research 04 (categories: STAT, ON_HIT, SURVIVAL, SP, ECONOMY, RECRUIT, BOND, BOND_GRANT, SET, BOND_SIGNATURE, MAGIC) |
| `note` | `null` / `"生效时原干员销毁，突变细胞与其他装备退回整备区，可再次配发；随后获得一名高一阶的随机初始干员（最高6阶），进入整备区，需要重新部署"` | a rule the official text leaves out (`ITEM_RULES`, sourced; normal and golden), shown under the effect in the item card — 突变细胞 is not consumed (player feedback after 0.1.0: PRTS 下半 记录 备注 "生效时，原干员销毁…", players re-inject it every round) and its new operator joins the 整备区, the carrier's tile left empty (official footage; PR #2) |
| `rangeGrid` | `[[0,0]]` | Arts area (画卷 `[[0,0],[0,1]]`) |
| `flavor` | | |

## 6. `bands.json` — `{ [bandId]: Band }` (40)

| Field | Example | Meaning |
|---|---|---|
| `bandId`, `sortId`, `name`, `iconId` | `"band_bldsk"`, `1`, `"华法琳"`, `"icon_bldsk"` | |
| `modeTypeList` | `["LOCAL","SINGLE","MULTI"]` | |
| `totalHp` | `28` | starting LP (20–45) |
| `effectId`, `effectName`, `desc`, `descRaw` | `"aceffect_band_21"`, `"重点监护"`, `"【重点监护】开始作战时…"` | |
| `buffs[]`, `params` | `[{"key":"prep_finish_char_bond_add_layer","bb":{"layer":2},"bbStr":{}}]` | |
| `victorCount`, `rewardModulus` | `3`, `1` | |
| `bondIds` | `["lateranoShip"]` (潘格尼尼) / `[]` | the bonds the strategy is built around (`shared/bandBonds.js`: the bond names in <…> of its text — the official note "在<X>部分干员缺席时体验可能不完整" among them — and the bond ids / bond pools of its blackboards, `pool` → choices.json `pools[pool].bond`); 9 bands are tied. The bot never picks, and the strategy draft marks 本局禁用, a band whose bond the mode switches off (DESIGN §21.26) |

## 7. `effects.json` — `{ [effectId]: Effect }` (361: every effect of the season)

Types: `BAND_INITIAL` 41, `BOND` 23, `EQUIP` 115, `ENEMY_GAIN` 129 (悬赏), `BUFF_GAIN` 43 (战术决策), `ENEMY` 6 (`aceffect_enemy_*` global modifiers), `CHAR_MAP` 4 (角色练度映射 — the 自持有 练度 tiers `aceffect_char_1…4`, 未精英化 / 精英阶段1 / 精英阶段2 / 精英阶段2-60级, in `autoChessData.cultivateEffectList` order: their `char_attribute_mul` buff — `atk` / `def` / `max_hp` 1, 1.05, 1.1 — is the unit's 练度 multiplier, `shared/potential.js cultivateMul`, 0.2.2).

| Field | Example | Meaning |
|---|---|---|
| `effectId`, `effectType`, `name` | `"aceffect_band_21"`, `"BAND_INITIAL"`, `"重点监护"` | |
| `desc`, `descRaw` | | |
| `decoIconId`, `enemyPrice` | `null`, `0` | `enemyPrice` = bounty coins |
| `buffs[]` | `{"key":"…","countType":"NONE","bb":{…},"bbStr":{…}}` | |
| `params` | `{"layer":2}` | merged convenience view |

## 8. `choices.json` — 机变 draft data

| Key | Example | Meaning |
|---|---|---|
| `events[id]` | `{"id":"enemy_initial_1","choiceType":"BOUNTY_HUNT","effectType":"ENEMY_GAIN","name":"悬赏决策","desc":"…","color":"#35d8b4","family":"bounty","solo":false,"training":false}` | 109 official choice events; `_s` = solo copies; `usedBy` on events opened by items (`hunter_band_1` ← 教鞭 / “神秘顾客”) |
| `families` | `{"bounty":{"name":"悬赏决策",…},"supply":{…},"shop":{…},"tactic":{…}}` | 悬赏决策 / 道具补给 / 机密商店 / 战术决策; `desc` = the overlay header after the name, the official event text (战术决策 "进行协同调整，做好迎战准备。", as on the official screens and in effectChoiceInfoDict `buff_select_*`) |
| `format` | `{"multi":{"cards":6,"pickOrder":"random","firstPickSec":30,"otherPickSec":16,"onTimeout":"autoPickRandom","eachPlayerPicks":1},"solo":{"cards":3,"timer":null},"opensAfterIncome":true}` | |
| `cards.bounty[]` | `{"effectId":"enemyeffect_10_4","name":"悬赏·飞行I","tier":1,"coin":1,"payout":"kill","rounds":2,"multiRound":false,"enemyKey":"enemy_1005_yokai","count":1,"adds":[…],"draft":true,"draftExcluded":null,"draftPool":"initial","series":10}` | `payout` `kill` (killer gets coins, 联防 helpers too) / `perfect` (chooser's own phase perfect); `rounds` = battles affected (99 = all remaining); `tier` from the I/II/III suffix (else coin value); `enemyKey` = the effect's `enemy_id` (fixed per card; the title only names category and tier); `draft` = offered by a 悬赏决策 draft (86 cards); else `draftExcluded` `perfect` (战术特训: "仅由法术教鞭生成" — the 教鞭 Art's cards; 20) / `hidden` (鸭爵 / 高普尼克 / 流泪小子 / 圆仔; 4) / `unseen` (in none of the 59 official bounty drafts of the user's 66 screenshots: the 7 multi-round cards, enemyeffect_3_*, the boss bounties of no seen R9 group; 19, [ASSUMED] not offered) — build-data `bountyDraftExclusion`, `server/match/choices.js draftBounty`, user playtest #6 item 4, player feedback after 0.1.0 report #2; `draftPool` = the kind of draft that offers it: `initial` (R3: the 42 "接下来两场作战" cards), `boss` (R9: 19 boss bounties + 源石虫·特训), `hunter` (R11: the faction _7 / _8 and 特异 series 16 "下场战斗" cards, 24), null when not drafted; `series` = N of `enemyeffect_N_M` (null otherwise) |
| `cards.tactic[]` | `{"effectId":"map_m01_1","name":"模拟战场演变·模式一","kind":"terrain","stageId":"act1autochess_m01","team":false}` | `kind` `ally` / `enemyDebuff` / `terrain` (only for the match stage); `team` = also given to teammates. A 战术决策 draws each card on its own, with replacement, so the same card can be offered twice (official match 7 R11: 补给 ×2; `tacticDraft`) |
| `bountyDrafts[kind]` | `{"initial":{"events":[…],"slots":10,"pick":"slot","groups":[{"cards":[…6],"seen":[1,3,5,9,17]},…],"rule":{"series":[10,…,15,20],"tiers":[1,1,1,2,2,3],"perSeries":2,"prefer":["enemyeffect_10_6","enemyeffect_20_6"]},"count":6},"boss":{"events":[…],"slots":6,"pick":"seen","groups":[{"cards":[…9],"seen":[7,…,21],"weights":[12,13,…]},…],"count":6},"hunter":{"events":[…],"slots":7,"pick":"slot","groups":[{"cards":[…7],"seen":[1,6,21,22],"weights":[…]},{"cards":[…6],"open":1,…},…],"rule":{"size":7,"onePerSeries":[10,…,15],"maxSeries16":2,"giants":[…],"cards":[…]},"count":6}}` | the official 悬赏决策 card lists, read from 66 screenshots of 22 official co-op 绝境 / 终极 matches (player feedback after 0.1.0 report #2; build-data `BOUNTY_INITIAL_SETS` / `BOUNTY_BOSS_GROUPS` / `BOUNTY_HUNTER_GROUPS`, readings in `test/fixtures/official-bounty-drafts.json`, `seen` = its match numbers). A draft = one group (`pick` `slot`: one of `slots` events, uniform — a seen group or, for an unseen event, a list built by `rule`; `seen`: a group by the matches it came in), then `count` different cards of its `cards` drawn one by one by `weights` (1 + the drafts of the group the card showed in; a rule-built card 1). `initial`: 9 seen sets of 6 (all six shown), the 10th by `rule` — tiers I I I II II III, ≤ `perSeries` a series, the III one of `prefer` (the two-battle cards no draft showed) [ASSUMED]; `boss`: the 6 groups of 9, 9, 9, 9, 8 and 6 cards (one per bossInitial event; 9 where three named bosses came; the three single-draft groups completed only with the base cards they lack [ASSUMED] — match 4's base-only group may instead be a draft of the 泥岩 group), the 鼠王 group in 14 of 22 matches — every one on the dark grey board — so picked by `seen` [ASSUMED: the per-match cause is open]; `hunter`: the 7 seen lists of 7, `slots` 7 so one of them uniform, so no list is built from nothing [ASSUMED] (which of the 15 events R11 fires is open: by the blocks of effectChoiceInfoDict it would be bounty_hunter_8..15, beside artifact_paid_4 / 5 and hardbuff_select; with 8 events an unseen list would come in about 1 R11 bounty draft in 8); `open` = cards still unseen, drawn by `rule`: a giant for a list without one, else tier I / II cards, one per `onePerSeries` series, ≤ `maxSeries16` of 16_9..12 [ASSUMED] — the only way 12_8 / 16_2 / 16_6 (in no draft) come, about 1 R11 bounty draft in 15. The 规程 season (`data/seasons/act3autochess/`) has its own lists, `shopDraft` and `tacticDraft`, from 15 official co-op 终极 matches (build-data `ACT3_DRAFTS`, readings in `test/fixtures/official-regulation-drafts.json`; an R3 list of 7 shows 6, an R11 list may hold two tier-III cards; docs/rules/sim.md 「규정 机变 결정 카드 표」) |
| `schedule[modeId]` | `{"spRounds":[3,6,9],"rounds":{"3":{"families":[{"family":"bounty","weight":50},…],"cards":6,"supplyTiers":[1,4],"bountyDraft":"initial","events":{"bounty":[…],"supply":[…],"shop":[…],"tactic":[…]},"assumed":true}}}` | research 01 A4 defaults: pick a family by weight; `supplyTiers` = item tier window for 道具补给; 机密商店 draws `shopDraft` at its `rounds` (R11), else any normal shop item of tiers I–VI per card (duplicates allowed); `bountyDraft` = the `bountyDrafts` kind of the round's 悬赏决策 (R3 / 险境 R6 `initial`, R9 `boss`, R11 `hunter`); 绝境 / 终极 R11 = 悬赏决策 14 / 机密商店 4 / 战术决策 4 (the official co-op R11s of 22 matches, no 道具补给; weights = those counts [ASSUMED]; solo takes the same weights [ASSUMED: no solo screenshot — extrapolated from co-op, the data has solo R11 悬赏决策 events `bounty_hunter_*_s`]); `events` = the official event ids of that kind (`enemy_initial_*`, `bossInitial_*`, `bounty_hunter_*`), usable as the phase header |
| `shopDraft` | `{"rounds":[11],"slots":[{"6":1},{"6":1},{"5":1},{"coin":1},{"3":1,"4":2,"5":3,"coin":2},{"3":1,"4":2,"5":3,"coin":2}],"coin":"chess_item_1_03_e_a","itemWeights":{"chess_item_6_09_e_a":5,…},"seen":[2,4,5,8],"count":6}` | the official 机密商店 (R11 of matches 2, 4, 5, 8; build-data `SHOP_DRAFT`; the user: "机密商店按官方改成可以重复吧"): six slots, each drawn on its own — with replacement, so an item can come twice (official: 盟约之币 ×2, 变形同构体 ×2) — a tier (or `coin` = 盟约之币) by the slot's weights, then an item of that tier by `itemWeights` (1 + the official cards it showed on; unlisted 1). Every official shop: exactly two tier VI, ≥ 1 V, ≥ 1 盟约之币, no other tier I / II; the slot split and the weights [ASSUMED]; solo 3 of the 6 [ASSUMED]; only at `rounds` (R11 = 绝境 / 终极, the rounds of the screenshots) — the earlier 机密商店 of 标准 R3 / R9 and 险境 R3 / R6 / R9 (no screenshot; the data's shop events sit in three blocks) keep the previous draw, any normal shop item of tiers I–VI per card, with replacement [ASSUMED]; free (price 0) |
| `tacticDraft` | `{"rounds":[11],"kinds":["ally"],"weights":{"allybuff_select_4":4,…},"seen":[7,9,18,20],"count":6}` | the official 战术决策 (R11 of matches 7, 9, 18, 20; build-data `TACTIC_DRAFT`; the user: "战术决策也按官方改成可以重复吧"): six cards, each drawn on its own — with replacement, so a card can come twice (official: 补给 ×2 in match 7; the other three drafts show six different cards). All 24 official cards are `ally` cards (no 排斥 / 责罚 / 裁决, no 模拟战场演变; four drafts without a debuff: about 0.04 % for the previous draw, 6 different cards of the 26 ally + 9 debuff cards), and 列装 / 财富 / 补给 / 整备 / 升华 made 12 of them (uniform: about 4.6), so at `rounds` (R11 = 绝境 / 终极, the round of the screenshots) only the cards of `kinds`, each by `weights` (1 + the official cards it showed on; unlisted 1) [ASSUMED: the weights; no terrain card at R11 — the maps of the 4 matches are unknown]; each card independent, no slots like `shopDraft` [ASSUMED, open: all 4 drafts hold a 驰援, a 盟誓 and two of 列装 / 财富 / 补给 / 整备 / 升华 — about 3 % under independent draws, a pattern spotted after the fact]; solo 3 [ASSUMED]; other rounds (标准 R3 / R9, 险境 R3 / R6 / R9, 险境 solo R9; no screenshot) every card uniform, terrain cards only for the match stage, with replacement too [ASSUMED]. A card acting only on dead bonds is never offered (`Match.bondLive`). `assumed` lists the assumed parts |
| `pools[poolId]` | `{"kind":"equip","items":[…]}` / `{"kind":"chess","tier":2,"rule":"shopEligible"}` | server-side reward pools referenced by effects (`pool_equip_*`, `pool_chess_shop_N_reward`, `pool_char_later`, …), all [ASSUMED]; `rule:"shopEligible"` = visible/non-hidden entries, `maxTier:"shopLevel"` = ≤ current shop level, `weighted` = `[[id, weight]]`. `pool_equip_vict` (维多利亚, every 25 layers: "获得一件带有随机特殊效果的维式重锤") = the 4 special 维式重锤, uniform; `pool_equip_rockr` (洛洛's 定制品) = the measured 8-item pool of 路标月报#2 item 6 — 10维式重锤 2战栗 2坚固 2加速 2灼燃 1有限加速器 4护盾无人机 4激光发射器 (a subset of the shared equipment pool: the four shop-sold entries draw through the item stock; supersedes both the research 04 §8 guess and the playtest-#4 4-hammer reading); `pool_char_pinus` (焰尾) = 野鬃 10 / 灰毫 10 / 远牙 3 (same source). `pool_equip_kathe` and `pool_equip_narant` omit `maxTier` (every shop-eligible tier, uniform [ASSUMED]). Another season keeps a default-season pool only when all its entries exist there; 规程 adds its own (`pool_equip_kathe_0`, `pool_equip_rockr` — 凯瑟琳's, not 洛洛's — and `pool_equip_pasngr`), and its `pool_equip_vict` is the five special hammers of 终极维式重锤's `hammer_N` list (build-data `specialHammerIds`) |

## 9. `enemies.json` — `{ [enemyKey]: Enemy }` (252 keys that can appear)

Collected from all wave templates (spawns, branches, enemyDbRefs), special-enemy entries and pools, bounty
effects, band effects, bosses, placeholders, mode bans, the 来袭 cards of a season with 临界 (`shared/ascensionCards.js`), plus summons (`extraEnemyKeyList`) and enemy keys in enemy
blackboards (transitively). Level = `randomEnemyAttributeDict[key].level` (0 for all); the season override level
`level_autochess_enemy_data` is applied (灼藤/元核孽生者 ATK 400, …).

| Field | Example (`enemy_1422_lrsldr`) | Meaning |
|---|---|---|
| `key`, `name`, `level`, `rank`, `handbookIndex` | …, `"萨卡兹枯朽前锋"`, `0`, `"NORMAL"`, `"NAC18"` | `rank` NORMAL / ELITE / BOSS |
| `desc`, `descRaw`, `applyWay` | …, `"MELEE"` | `applyWay` MELEE / RANGED / ALL / NONE |
| `stats` | `{"maxHp":4700,"atk":300,"def":100,"res":40,"moveSpeed":0.8,"bat":3,"aspd":100,"rangeRadius":0,"rawRangeRadius":-1,"blockCnt":1,"massLevel":1,"lpr":1,"hpRecoveryPerSec":0,"elementRes":0,"elementDmgRes":0,"hitRateArts":0,"dmgType":"phys","dmgTypes":["phys","arts"],"motion":"WALK","immunities":{…},"otherImmunities":[],"tauntLevel":0}` | level-0 (unscaled). **`rangeRadius` ≥ 0 is the normal-attack radius under the DESIGN §5.5 contract: `> 0` ⇔ the enemy attacks units it is not blocked by; always 0 for `applyWay` MELEE** (melee enemies only hit their blocker; 粉碎攻坚手/宿主士兵/深池方阵步兵 carry an official 1.2–2.5 used by abilities) and negative sentinels become 0. `rawRangeRadius` = the official value. `blockCnt` = block slots it consumes; `lpr` = lifePointReduce (LP cost of a leak; except the 鸭爵 strategy's four swapped-in `_2` enemies — the `round_start_all_player_change_enemy_2` enemylist — which cost 1, not the database's roguelike 0: PRTS 下半/PRTS盟约记录 鸭爵 备注 "进入保护目标点将减少1点目标生命值"; build-data `bandSwapEnemyKeys`); `dmgType` = first handbook damage type (`phys`/`arts`/`heal`/`none`/…), full list in `dmgTypes`. `elementRes` = 损伤抵抗 (official `epResistance` = EP_RESISTANCE, % off every element gauge fill; 10 on 转译基底·α, 0 on every other enemy here) and `elementDmgRes` = 元素抗性 (`epDamageResistance`, % off 元素伤害 — the bursts' HP damage; 0 on every enemy here — newer event enemies of the full database reach 10–15 on both) — PRTS 元素 / 游戏数据基础 and the enemy pages' 损伤抵抗 / 元素抗性 rows. Undefined database fields (`m_defined:false`) holding the zero value fall back to the defaults `lpr` 1, `bat` 1, `aspd` 100, `moveSpeed` 1 (see §15) |
| `abilities[]` | `{"text":"位于源石污染区内时，攻击造成法术伤害","textRaw":"…","format":"NORMAL"}` | handbook ability list |
| `talents` | `{"bb":{"1.hp_ratio":0.2,"1.damage_scale":0.5},"bbStr":{}}` | talentBlackboard |
| `skills[]` | `{"prefabKey":"2","priority":0,"cooldown":50,"initCooldown":0,"spCost":0,"bb":{"hp_ratio":0.02},"bbStr":{"branch_id":"boss_summon_enemy","enemy_key":"enemy_1005_yokai"}}` | `branch_id` → `waves[t].branches` |
| `sp` | `{"type":"INCREASE_WHEN_ATTACK","maxSp":3,"initSp":0,"increment":1}` | enemy_database `spData` of the 22 enemies with SP skills (e.g. 假想敌：黑云 `enemy_9009_acfort`: `INCREASE_WITH_TIME`, `maxSp` 3 = its ammo cap); absent otherwise |
| `notCountInTotal`, `tags` | `false`, `["sarkaz"]` | |
| `be`, `beFactor`, `attrPower`, `isFlyEnemy` | `6620`, `1`, `6620`, `false` | `attrPower` = the official float32 attribute power `P = atk·5 + maxHp + def·3 + res·3` of the **enemy_database** record (season override NOT applied: 灼藤 / 元核孽生者 count with their database ATK) — the input of the replacement count (§10); `beFactor` = `randomEnemyAttributeDict.enemyBattleEffectivenessFactor`; `be` = round(P'/f) on the spawned stats (informative); `isFlyEnemy` = the official movement class |
| `tokenOnly` | `false` | only ever spawned by other enemies (summons / blackboards / level refs) — a token for 联防 routing (research 08 §5) |
| `acTypes`, `acType` | `[]`, `null` | 特训 type(s): FLY/TIMES/ELEMENT/DOT/INVISIBLE/REFLECTION/SPECIAL |
| `templateSlot` | `"N"` | placeholder slot when the key is a template key |
| `summons[]` | | spawned enemies |
| `abnormal[]` | `["healFree"]` (`enemy_9025_aclts`) | **bond summons built from an enemy only** (the keys `tools/assets/local-token-abnormal.json` has a row for: 炎佑 and the enemies a bond's buff template summons to the player's side — 规程's walking allies): the abnormal flags its prefab holds, as tokens.json `abnormal` (`tokenAbnormal`); `bonds/walker.js` gives them to the walking ally |
| `leavesWithOwner` | `'dead'` | it leaves the field with its operator, whatever ends the operator: `'dead'` as a death, `'silent'` at once; absent = it stays until its own end. From the operator's own buffs (`tools/local-extract/token_exits.py` → `tools/assets/local-token-exits.json`, build-data `tokenLeaves`); a summon without a row there stops the build |
| `iconId`, `spine` | `"enemy_1422_lrsldr"` | asset ids |
| `hitArea` | `{"w":4.95,"h":2.95,"dx":0,"dy":1}` (`enemy_9013_acstmk`) | **enemies whose prefab root has a BoxCollider2D** — the giant bosses (巨型单位: the prefab root is the client's EnemyGiantBoss — 7 keys: 假想敌：胄 ×2, 假想敌：管 ×2 — the 隐秘核心 one `dx` 1 —, 盐风主教昆图斯, 阿利斯泰尔，帝国余晖, “萨米的意志”; 规程's `data/seasons/act3autochess/enemies.json` adds 假想敌：械 ×2 and 假想敌：茧 ×2) and 规程's 冲击之械 (`enemy_9027_acfnca`, 1 × 2.95, no EnemyGiantBoss): the hit rectangle, `w` tiles along the columns × `h` along the rows, centred on the unit's position moved `dx` columns right / `dy` rows up (sim/body.js; user playtest #5) — the prefab's root BoxCollider2D (PRTS "巨型单位：受击判定区域为长4.95、宽2.95的长方形，向上偏移1.0"). Not in the game tables: `tools/local-extract/enemy_bindings.py` reads the prefab (tools/assets/local-enemy-bindings.json `hitBox`), `tools/build-data.mjs enemyGiantBoss` writes it; absent = a point. The 7 default-season ones are also 自缚 + 无法被阻挡 (PRTS 天赋 — not a data field: content/bosses.js `SELF_BOUND`); 械 and 茧 are held in place and unblockable by their own abilities, 冲击之械 flies and is held or moved by its kit (content/bosses.js) |
| `hitRadius` | `0.25` (`enemy_1428_lrsoul`) | **enemies whose prefab root CircleCollider2D is not the regular 0.1** — in both seasons' data only 规程's 魂灵涡流: the radius of its collider circle (sim/body.js colliderRadius: the tiles a range takes it on, `foesInColliderRadius`). `tools/local-extract/enemy_bindings.py` reads every root circle (tools/assets/local-enemy-bindings.json `hitRadius`), `tools/build-data.mjs enemyGiantBoss` writes it when it is not 0.1 (`ENEMY_COLLIDER_RADIUS`) and stops on an enemy whose root has no collider, both a box and a circle, or a circle off its centre; absent = 0.1 |
| `giantBoss` | `{"sx":0.35,"off":[0,0]}` (`enemy_9013_acstmk`) | **giant bosses only** (the `hitArea` keys but 冲击之械): its HP panel — the prefab's `_bossHudScale.x` and `_bossHudOffset` [x, y] in tiles (render/hud-bars.js giantBossOf). A giant boss is never moved by 余 S2, 黍 S3's mark or 克莱门莎 S2 (the client's ForceSetToTilePosition refuses an `isGiantBoss` unit) |
| `staticBody` | `true` (`enemy_1005_yokai` 妖怪) | **静态刚体 only** (28 keys: every air unit of the mode except “炎佑” — 妖怪 ×3, 御4, 暴鸰, 法术大师 ×2, 寒霜, 帝国炮火先兆者 ×2, 枯朽之种, 枯朽萃聚使徒, 护障 ×2, 远眺, 愧悔魂灵圣杯, 假想敌：黑云, “斩胄之剑”, “破胄之锤”, 刺胄之弹, 未装配刀片, 防护背心, 冲击式施术单元, 节日气球, “萨科塔之翼 / 之眼 / 昂首” — plus the ground boss 盐风主教昆图斯; 规程 adds 冲击之械, 开天汽水瓶 and 遮天面包机): pushes and pulls never move it, the skills still hit it (sim `Battle._displaceable`; player report after 0.1.0). PRTS 特殊机制 静态刚体: "该单位的Unity刚体的刚体类型为部分静态（Kinematic）或静态（Static）…无法产生任何速度或移动…※是否为静态刚体与单位的行动方式无关". Not in the game tables (the rigidbody lives in the prefab): `tools/build-data.mjs enemyStaticBody` from the prefab root's Rigidbody2D type (`tools/assets/local-enemy-bindings.json` `bodyType`, not 0 Dynamic); absent = a dynamic body |
| `devices[]` | `[{"key":"trap_185_vtlntw","name":"黄金回响","stats":{…},"rangeGrid":[…],"dmgType":"arts"}]` (`enemy_9032_aclionk` 阿利斯泰尔) | **a skill that puts a device down only** (1 key): the device's record as a wave template's `devices[]` entry (character_table name, attributes at the client's token inst — level 1, PHASE_0 —, talents, skill) without a position, plus its `rangeGrid` (range_table) and `dmgType` (the token prefab's Attack `_damageType`). `tools/build-data.mjs enemySkillDevices` follows the buffs the enemy's skills put on their target (`tools/assets/local-enemy-bindings.json` `activeBuffs`) into the official buff templates (`battle/buff_template_data.json`), and only the damage type is a hand table (`SKILL_DEVICE_DMG`) — 阿利斯泰尔's 【莫非王土】 on a 冲击式施术单元 (`enemy_vtlionk_s2` → SpawnTokenOnTargetTile) puts 黄金回响 on its tile (content/bosses.js `kitGolden`) |
| `modelScale` | `0.5926` (`enemy_1005_yokai_3` 威龙) | official drawn size of the enemy's Spine model relative to the standard (user playtest #6): the battle prefab's transform scale down to its Spine renderer (Graphic × FaceSwitcher × Spine; SkeletonDataAsset.scale is 0.01 for every enemy skeleton) ÷ 0.27, the standard of 1454 of the client's 2147 enemy prefabs (2080 have exactly one Spine renderer) and of the operators' battle skins. The renderer multiplies `UNIT.modelScale` by it (render/units.js `enemyModelScale`). 125 keys (122 prefabs) carry one, from 0.5926 (威龙 0.16; 妖怪 0.7407, 寒霜 0.6667) to 2.2222 (青铜镜 / 青瓷茶器 0.6); absent = 1. Not in the game tables: read from the local client by `tools/local-extract/enemy_bindings.py` (`tools/assets/local-enemy-bindings.json` `skeletons`, by `prefabKey`) into `tools/build-data.mjs enemyModelSize` (2026-12-14; it was a hand table, which 29 later enemies missed) |
| `modelScaleY` | `1.2632` (`enemy_1112_emppnt` 帝国炮火先兆者) | **vertically stretched models only** (2 keys, the 先兆者 pair): the official prefab's `Graphic` scale sy ÷ sx — 1.2632 because the pair's scale is (0.19, 0.24, 0.24), i.e. the game draws them 26 % taller than `modelScale` (which only carries the horizontal product) implies. The renderer multiplies the skeleton's **Y** scale (and the bar height) by it (render/units.js `enemyModelScaleY`). Not in the game tables: the same `skeletons` row as `modelScale` (`tools/build-data.mjs enemyModelSize`), docs/research/12 §3.1 (PR #211 by @xcdoge; the owner's decision of 2026-10-06) |
| `mirrorX` | `true` (`enemy_1196_msfyin` 木制瑞印) | **mirrored models only** (1 key): the official prefab's `Graphic` X scale is negative (−0.4), so the game draws the authored model flipped; the size pipeline takes `abs(sx)`, and the renderer flips this model on top of the usual direction flip (render/units.js `mirrorX`). Same extraction as `modelScale` (`tools/build-data.mjs enemyModelSize`) |
| `attackAnim` | `{"clip":"Attack","dur":1,"hit":0.533,"max":1}` (`enemy_1019_jshoot` 隐形弩手) | the enemy's attack clip — the one the client plays for its attacks (data/assets.json `anims.attack.loop` of its model, not an Idle stand-in) —, its length (s) and first strike frame (`hits`, the OnAttack event; absent when the clip has none). An unblocked ranged enemy stands for this clip at each attack (sim/ai.js `attackStand`, GitHub #58) — any enemy for the rest of it after a strike once its block ends meanwhile (0.2.0) —, and every enemy attack strikes at `hit` × the clip scale after its swing starts — a stun before it cuts the swing (sim/ai.js `attackWindup`, 0.2.0). `max` / `pre` / `wait` / `sel`: its attack ability's timing as chess.json `attackAnim` (§2) — the blocked one (the ability its first mode's `_combat` points at, attack_timing.py `mode_pointers`; none when that is unset: `tools/build-data.mjs meleePick`) of a melee enemy, else the one its `_attack` points at; `empty: 1` = that ability is an EmptyAnimatedAbility, a swing that deals nothing (sim/ai.js `enemyStrike`); tools/assets/local-attack-timing.json; absent = `max` 1, the old rule (sim/ai.js `attackTiming`). `chan` `{ ability, begin, loop, end, down?, up? }`: a normal attack that is a three-part channel (“喷射罐”'s `Flame`, the ability its mode's `_attack` points at — attack_timing.py `mode_channels`), the clips the view plays as the kit's fx 'enemySkill' names that ability (render/units.js `onEnemySkill`). 213 keys; absent = no attack clip known (御4, 寒霜, the 岁 relics …: the sim keeps `ATTACK_PAUSE`). Not in the game tables: `tools/build-data.mjs enemyAttackAnim` reads the committed asset manifest (tools/fetch-assets.mjs, from the Spine skeletons) |
| `proj` | `{"key":"projectile_lslime","mount":"MUZZLE","height":0.3,"life":5,"move":"PARACURVE","speed":6}` (`enemy_1050_lslime` “庞贝”) | the official projectile of its normal attack (the unblocked Attack ability's `_projectileKey`, else the blocked Combat one's) of its first mode: `key` the projectile prefab, `mount` the model point it leaves from (Entity.MountPointType: MUZZLE, SPECIAL_0 …), `move` its movement — TRACE_TARGET_WITH_SPEED (AdvancedMovement), PARACURVE (ParacurveMovement: `speed` is horizontal, `height` the arc), HARPOON (a line that extends, `link` its `_linkDuration`), FIXED_DIRECTION (`dir`), ATTACH (AttachToTarget: no flight, `delay` the `_delayToStart`), NONE — `speed` tiles per second, `stay` how long it lingers after reaching, `life` its `_lifeTime`, `born` the most seconds it waits, at random, to be born (`_randomDelayToBorn`; operators' `shot` records: 逻各斯 T1's, the swords of 德克萨斯 S2 and 缄默德克萨斯 S3, 霍尔海雅 S3's). **`null`** (enemies with a range only): the prefab was read and the attack has no projectile — the hit lands at the strike (妖怪MKII, 萨卡兹百夫长 …). Absent: not read (no range, or not in the extract). sim/ai.js `enemyShot` times the shot by it; the renderer / sound plan bind `key`. 65 keys with a shot, 40 null. Not in the game tables: `tools/build-data.mjs enemyProjectiles` reads tools/assets/local-enemy-projectiles.json (tools/local-extract/enemy_projectiles.py, from the client's enm_pfb / [uc]projectiles bundles) |
| `projModes` | `{"Fly":{"key":"projectile_enemy_dugago",…}}` (`enemy_1172_dugago` 守墓石像) | **a later mode that shoots another projectile only** (4 keys): mode name (the prefab's `_modes`) → a shot as `proj`; the sim matches it to the enemy's form case-insensitively (`setForm` 'fly') |
| `attackMotion`, `attackMotionModes` | `1`, `{"Default":1,"Shooting":3}` (`enemy_10098_crhro` 主角阵营角色) | **enemies whose normal attack takes some of our side only**: the client's MotionMask (WALK_ONLY 1, FLY_ONLY 2, ALL 3) of its UnitMode `_attack` selector, joined with the `_attackTrigger`'s when the input target is included (tools/local-extract/enemy_projectiles.py `attack_motion`) — `attackMotion` the mode it comes in (its first that attacks), `attackMotionModes` only when its modes differ; the sim keeps a flyer out of a mode without the FLY bit (server/sim/content/enemies.js `holdAttackMotion`, targeting.js `attackMotionOf`; a walking ally of the player reads it too, bonds/walker.js) |
| `hitAt` | `{"F":[0,0.459],"modes":{"Fly":{"F":[-0.084,0.994]}}}` (`enemy_1172_dugago` 守墓石像) | its hit point (where the shots aimed at it end), as chess.json `hitAt` (§2) — tools/build-data.mjs `enemyHitAt` from tools/assets/local-enemy-bindings.json `points.hit` × its frame scale `sc`; a point that follows a bone is posed in the first frame of each attack clip (tools/assets/op-mount-poses.json), `modes` where an attack mode puts it elsewhere (docs/rules/sim.md 「투사체의 출발·도착 점」) |
| `recycle` | `3.333` (`enemy_1504_cqbw`) | how long (s) after its death it stays in the battle's unit list, when its prefab's root unit has `_useSpecificDeadAnim`: its 「Die」 clip's length ÷ the key table's speed (absent = the engine's 1 s; a leak stays 1 s) — `tools/build-data.mjs enemyRecycle` from tools/assets/local-attack-timing.json `die` (tools/local-extract/attack_timing.py `dead_keys`); server/sim/battle/deploy.js `recycleDelay` |
| `skills[i].proj`, `skills[i].projAlt` | `{"key":"projectile_enemy_rockman",…,"move":"TRACE_TARGET_WITH_SPEED","speed":10}` (`enemy_2003_rockman` 迷路的巨像 StunAttack) | a skill's official projectile (the prefab's `Skills/<prefabKey>` ability, case-insensitive) as `proj`; `projAlt` its other ones (32 skills). Content kits time their shots by it (重弩突袭者, 迷路的巨像, 萨卡兹枯朽战车) |
| `talentProj` | `{"1":{"key":"projectile_enemy_actoxi",…}}` (`enemy_9006_actoxi` 假想敌：蚀裂) | **talents that shoot only** (3 keys): talent name → a shot (named by the talent's buff blackboard) |
| `attackMoves` | `true` | **「不停止移动」 attackers only**: the handbook ability text says it attacks on the move (“十字路口”量产型's 四向攻击) — it never stops to attack (sim/ai.js `attackStand`). No enemy of the mode has it (build-data `attacksOnTheMove`) |
| `stealth` | `{"node":"Combat","delay":0}` (`enemy_2034_sythef_2` 流泪小子) | **enemies with a 隐匿 that a block lifts only** (23 keys over both seasons): how soon it comes back after a block ends — `delay` the prefab's `_restoreDelay` of its 隐匿 toggle's AdvancedCompoundToggleChecker (3 for most, 0 / 1 where the PRTS page says 「解除阻挡N秒后恢复」), `node` the ability's object name (a talent bb `<node>.delay` stands for the checker's blackboard `delay` and comes first). Not in the game tables: `tools/build-data.mjs enemyStealth` reads tools/assets/local-enemy-stealth.json (tools/local-extract/enemy_stealth.py); content/enemies/archetypes.js `stealth` gives it to the 隐匿 buff (`data.stealthRestore`, Battle._stealthSwitch); absent = constants.js STEALTH_RESTORE (3) |

## 10. `factions.json` — special enemies (特训敌人)

| Key | Example | Meaning |
|---|---|---|
| `templateSlots` | `{"N":"enemy_1422_lrsldr","E":"enemy_1427_lrnazg","S":"enemy_1425_lrcmra","NF":"enemy_1005_yokai","EF":"enemy_1042_frostd","SF":"enemy_1040_bombd","T":"enemy_1000_gopro_2","TF":"enemy_1041_lazerd"}` | placeholder keys in wave templates |
| `types[type]` | `{"type":"FLY","name":"特训敌人·飞行","desc":"…","icon":"fly_icon","sortId":2,"typeIdentifier":2,"involveRandom":true,"count":3,"weight":3,"pool":[…],"entries":[…]}` | 7 types |
| `entries[key]` | `{"key":"enemy_1041_lazerd","type":"FLY","weight":10,"firstHalf":true,"fly":true,"N":[{"key":"enemy_10083_hlbird"}],"E":[{"key":"enemy_1005_yokai_2"}],"inactiveIn":[]}` | 67 entries (`specialEnemyInfoDict`); `fly` = the movement class shared by the special, normal and elite keys; `inactiveIn` = modes whose `inactiveEnemyKey` bans the SPECIAL key (attached keys are never filtered) |
| `generation` | `{"specialEnemyNum":3,"maxLevelCnt":15,"fillType":"SPECIAL","typeSlots":{"FLY":3,…},"firstHalfMaxRound":7,"minReplacedEnemyCount":1,"maxReplacedEnemyCount":5,"minActionIntervalRatio":0.05,"beFactors":{…},"placeholders":{"enemy_1422_lrsldr":{"slot":"N","cls":"normal","fly":false},…},"powerFormula":"…","timingFormula":"…","notes":[…]}` | parameters of the **official** generator (client `RandomEnemyGenerater`, research 08 §2 — normative). The replacement count of a placeholder SPAWN of `n`: `n' = clamp(roundHalfEven(f32(f32(f32(n·P(tpl))/f(tpl)) / f32(P(new)/f(new)))), minReplacedEnemyCount, maxReplacedEnemyCount)`, `f` = `beFactor`; a custom ruleset's `types` (count, never / always drawn types) picks the match's types instead — shared/ruleset.js customEnemyTypes |
| `handbookLevels` | `[{"level":"E","maxHp":[0,1000],"atk":[0,200],…,"interval":[6.9,null]},…,{"level":"SS",…}]` | the official enemy handbook's ten letter grades (enemy_handbook_table `levelInfoList`), weakest first: per stat a `[min, max)` band, `null` open-ended; `interval` is the base attack time (the S.W.E.E.P. report's enemy codex) |

The official generator (implemented by `server/match/waves.js`):
1. **Match:** 3 random types (shuffle the 6 `involveRandom` types, keep 3); each owns `typeSlots[t]` (3) of the 15 round
   slots, `fillType` (SPECIAL) the other 6; the slots are shuffled → one type per round. All 15 round picks are drawn
   at match start (weighted entry of that type and half whose SPECIAL key the mode allows; random attached N / E).
2. **Round:** every template SPAWN action whose key is a `placeholders` key becomes the pick's normal / elite /
   special key, or is **skipped** when that key's movement class differs from the placeholder's (ground rounds drop
   NF/EF/SF, FLY rounds drop N/E/S). Its count `n' = clamp(roundHalfEven(f32(f32(f32(n·P(tpl))/f(tpl)) /
   f32(P(new)/f(new)))), 1, 5)` (P = `enemies[k].attrPower`, f = `beFactor`), unit *i* at
   `time + i·max(n·interval/n', 0.05·n·interval)`. Literal keys and the T / TF token keys are kept.
3. **Leader / hidden rounds** use the pick of their own slot (14 / 15; solo 标准 9): only E **or** EF escorts spawn.

## 11. `waves.json` — `{ [templateId]: Wave }` (38 templates)

Non-boss rounds use `act1autochess_01…07`, `h01…h06`; leaders `h07_0X` (+`_s` solo; boss_5 is `act2autochess_h07_05`);
hidden core `h08_0X`; 联防 `act1autochess_escaped_single|multi`; training `tr01/02/04`.

| Field | Example | Meaning |
|---|---|---|
| `id`, `kind`, `solo` | `"act1autochess_03"`, `"normal"`, `false` | `kind` normal / boss / hidden / escaped / training |
| `bossId` | `null` / `"boss_8"` | |
| `maxPlayTime` | `55` | **real** seconds of the forced-2× battle (DESIGN §4; spawn `time`s below are game seconds) |
| `dp`, `characterLimit`, `moveMultiplier`, `bgm` | `{"init":10,"perSec":1,"max":99}`, `8`, `0.5`, `"bat_kazimierz2_2"` | level options |
| `routes[]` | `{"motion":"FLY","start":[9,10],"end":[9,2],"checkpoints":[[9,9],[12,9],…]}` | WALK routes have 0–1 checkpoints (usually the end) ⇒ pathfind between them on the stage grid; `motion:"E_NUM"` (start/end `[0,0]`) = dummy route of a non-SPAWN action (only `ACTIVATE_PREDEFINED` in boss_4 branches) |
| `routes[].steps` | `[{"t":"move","p":[1,17]},{"t":"disappear"},{"t":"wait","s":3},{"t":"appear","p":[5,10]}]` | present only when a route has non-MOVE checkpoints (`move`, `patrol`, `wait` s, `disappear`, `appear` p); authoritative when present |
| `routes[].spawnRandom` | `[0.3,0.3]` | random spawn offset (tiles), optional |
| `extraRoutes[]` | same shape | routes used by `branches` |
| `spawns[]` | `{"time":6,"key":"enemy_1422_lrsldr","count":10,"interval":6,"routeIndex":0,"slot":"N"}` | `time` = absolute game seconds of the first unit; unit i spawns at `time + i·interval`. Optional: `slot` (placeholder N/E/S/NF/EF/SF/T/TF → replace per `factions`), `tag` (`boss` / `part`), `hidden`/`hiddenGroup`, `group`/`pack`/`weight` (random spawn group: `group:"local"` = only on the local side), `unharmful` (counts as killed), `previewRoute` (level `autoPreviewRoute`: the client runs 2 route preview cursors 3 s before the action's first unit — docs/rules/render.md), `action` (non-SPAWN action, e.g. `ACTIVATE_PREDEFINED` with `key` = device alias) |
| `branches[name]` | `{"boss_summon_enemy":[[{"time":0,"key":"enemy_1005_yokai","count":1,"interval":1,"routeIndex":5}]]}` | script-triggered spawns (`skills[].bbStr.branch_id`, `dragon` = 炎佑, `boss_escaped_walk/fly`, `boss_battle_multi_player` = mirrored boss sharing HP); array of **phases**, times relative to the phase start, `routeIndex` → `extraRoutes`. [ASSUMED] phase *i* runs on the *i*-th trigger (clamped to the last) |
| `overrides[enemyKey]` | `{"enemy_1430_lrrook":{"stats":{"maxHp":60000}}}` | per-template enemy overrides (bosses): partial `stats`, `talents`, `skills` |
| `devices[]` | `{"key":"trap_039_dstnta","alias":"trap_039_dstnta#1","pos":[5,9],"dir":"…","hidden":true,"name":"子代","stats":{"maxHp":3000,"atk":150,…},"talent":{"1.grow_duration":12,"1.duration":35},"skill":{"skillId":"sktok_dstnta","spCost":1,"bb":{"ep_damage_ratio":1},…}}` | template predefines (activated by branches): the unit a branch's `ACTIVATE_PREDEFINED` switches on — character_table name and attributes at its inst level, talent blackboards keyed `<talent prefabKey>.<key>`, its skill (`tools/build-data.mjs templateDevice`; 盐风主教昆图斯's 子代, `server/sim/content/bosses.js kitBrood`) |
| `usedBy[]` | `{"modeId":"mode_multi_normal","round":3,"bossId":null}` | |

Timing: templates have one wave with one fragment, so `time = wave.preDelay + fragment.preDelay + action.preDelay`
exactly (the builder warns if a multi-fragment template ever appears).

## 12. `stages.json` — `{ [stageId]: Stage }` (11 terrains, 8 active, + the 2 escaped levels' maps)

The 11 battle stages of `stageDatasDict` — every field of a match is fought on its stage: the own boards, the boss fields
and the 联防 field (both halves, `GEO.UNITE_RECT`; the owner's decision of 2026-10-07) — then the maps of the two escaped
levels: act2autochess constData `escapedBattleTemplateMapSinglePlayer` / `MultiPlayer` name the level of the 联防 wave
(`level_act1autochess_escaped_single` / `_multi`, the wave templates of the same id in `waves.json`). Their map is the
placeholder grid every wave template level carries, tile for tile (the round templates `01…07` and `h01…h08`, the
training `trXX` too): two road halves (cols 3–9 and 11–17, rows 9–12) joined at col 10, the objective at (9,2), no devices or
special terrain. 0.2.0 fought the 联防 battle on it (GitHub #41); no field uses these two records since 0.2.1 — they stay
as official level data, and sim tests use them as a plain two-halves road.

| Field | Example | Meaning |
|---|---|---|
| `id`, `name` | `"act2autochess_m01"`, `"战场#05(下半) 源石流发生装置"` | player-facing name from research 05 `stages[id].name`, PRTS's battlefield list (the official tables and the client's stage-info view carry none; 规程's are PRTS 卫戍协议·规程/战场一览: `战场#10 盐坨子炮`). A stage research 05 does not name stops the build. The build drops bracketed segments containing Latin letters (research notes such as `战场#01 (upper half #01)` → `战场#01`), records a note, and fails validation if Latin text remains. The escaped levels' maps: `联防阵地（1名玩家）` / `联防阵地（2名玩家）`, the remake's own label [ASSUMED] (no table or PRTS page names them; no screen shows it) |
| `weight`, `active`, `modes` | `50`, `true`, `["mode_single_normal",…]` | match-start pick weight (act1 m05–m07 weight 0; a custom ruleset's `stages.firstHalf` adds m06 at m01's weight — shared/ruleset.js customStagePool); the escaped levels' maps: `0`, `false`, `[]` (never a match stage) |
| `kind`, `helpers` | `"unite"`, `1` | only on the escaped levels' two maps: the helper count of their wave template (= `config.unite.templates`; the build fails when they disagree); no field is fought on them |
| `size` | `[19,21]` | |
| `rows[]` | `rows[9] = "##Errr#rrrSrrr#rrrS##"` | 19 strings, **index = row (0 = bottom)**, one glyph per col |
| `tiles[glyph]` | `{"tileKey":"tile_road","height":"LOW","buildable":"ALL","passable":"ALL","groundPassable":true,"flyPassable":true,"special":null,"bb":{}}` | actual tile properties of each glyph used. `buildable` is the **effective** deploy type: the level's buildableType, except a tile whose mechanism refuses deployment — 深水区 `tile_deepsea` (PRTS 深水区 地形信息 "部署类型 全部位 … 地形机制 拒绝部署（待补充）"; player report #3 after 0.1.0) — which is `NONE` and keeps the level's value in `buildableType` (`server/sim/grid.js DEPLOY_REFUSED_TILES`, shared with the builder) |
| `devices[]` | `{"key":"trap_013_blower","name":"源石流发生装置","alias":"trap_013_blower#001","pos":[13,5],"dir":"DOWN","hidden":false,"role":"blower","active":true,"stats":{…},"rangeGrid":[[0,0],…],"rangeTiles":[[13,5],[12,5],[11,5],[10,5]],"skill":{"skillId":"sktok_blower","bb":{"blower_s_character[equal].atk":0.3,…}},"desc":null}` | predefined devices; `role` ∈ crate, platform, mound, blower, mireController, tideController, turret (双眼皮, activated by band 机械援助), coldWind, sandstorm, waterPlatform, sealedFloor, bush, bossSpawn; `active` = present at match start (= not `hidden` in the level file); `rangeGrid` is facing right, `rangeTiles` = absolute tiles after rotating by `dir` (RIGHT `(dr,dc)`, UP `(dc,−dr)`, LEFT `(−dr,−dc)`, DOWN `(−dc,dr)`), clipped to the grid (null without a range). Terrain cards / band effects toggle devices by `alias` |
| `mapChars[]` | `{"key":"char_605_cmedic","alias":"char_605_cmedic#1","pos":[10,2],…}` | band_amedic map characters (→ `tokens.json`) |
| `special` | `{"mire":{"intervalSec":1,"aspdPerStack":-0.05,"moveMulPerStack":-0.05,"maxStacks":10,"heavyWeight":3,…}}`, `{"infection":{"bb":{"damage":70,"atk":0.2,"attack_speed":20,"duration":300}}}`, `{"deepsea":{"skillId":"sktok_tidectrl_3","bb":{…}}}`, `{"smog":{"rule":"operatorsNotTargetableByEnemyRanged"}}`, `{"blower":{…}}` | special-terrain parameters |
| `runes[]`, `globalBuffs[]` | `{"key":"map_tile_blackb_assign","bb":{…},"bbStr":{…}}` | level runes (act2 m03 reed rune has no reed tiles — leftover) |
| `deployTiles` | `{"normal":{"melee":[[9,3],…],"rangedOnly":[[10,4],…]},"bossLeft":{…},"bossRight":{…}}` | deployable tiles at match start: `melee` = LOW (effective) buildable ALL/MELEE (ranged may use them too) — and a 深水区 under an active 特制水上平台 (`waterPlatform`, "在水上建立可以部署任意单位的平台"; act1 m05 only — the prep's deploy map only: the sim does not model the canoes, so its Grid keeps those tiles NONE, automatic placements avoid them and the path tie-break counts them as non-blockable [ASSUMED, weight 0 this season]) —, `rangedOnly` = high ground / active platforms; tiles under active crates/mounds and the 深水区 excluded. `bossLeft` / `bossRight` (field coordinates, boss rows 1–5) are what a player may deploy on in a boss round's prep: board (r, c) = boss (r − 7, c) / the right half mirrored (r − 7, 20 − c) (server/match/board.js `field`, user playtest #5 item 7) |
| `groundPaths` / `groundPathsWithDevices` | `{"12,10->9,2":[[12,10],[12,9],…,[12,3],[11,3],[10,3],[9,3],[9,2]]}` | the ground route of the sim's own `server/sim/grid.js` flow field (research 08 §3.4: 4-direction SPFA from the goal, crates cost 1000, Bresenham line-of-sight smoothing — official route lengths — kept unless the remake's (0.1.0's) road-over-floor preference route crosses strictly fewer non-blockable floor / gate / 深水区 tiles and no more 深水区 (GitHub #375) — the fewest among equal-length chains, smoothing that never cuts across floor its grid route does not walk; a corner touch does not count as a crossing — e.g. 战场#01's lower gate takes the col-8 road, not the col-9 floor lane, while 战场#04's keeps the official diagonal from row 9 into row 10; DESIGN §14 corrections, test/sim/pathing-official.test.js) as the tiles an enemy crosses, over the whole map, without / with the match-start devices (crates cost 1000, platforms / mounds blocking [ASSUMED]); the battle re-reads its flow fields live |
| `options`, `config` | `{"characterLimit":8,"moveMultiplier":0.5}`, `{…configBlackBoard strings…}` | |

Glyph legend (`rows`):

| Glyph | tileKey | Height | Build | Ground | Meaning |
|---|---|---|---|---|---|
| `#` | tile_forbidden | HIGH | NONE | no (fly yes) | void |
| `X` | tile_forbidden | HIGH | NONE | no (fly no) | hard separator (rows 6, 13) |
| `r` | tile_road | LOW | ALL | yes | deployable ground |
| `R` | tile_road | LOW | NONE | yes | non-deployable road |
| `f` | tile_floor | LOW | NONE | yes | lane col 9 / preview pen |
| `p` | tile_floor | LOW | NONE | yes | preview row (previewNotAlloed) |
| `h` | tile_wall | HIGH | RANGED | no | high ground |
| `b` | tile_fence_bound | LOW | ALL | no | fenced lowland (deployable, blocks ground) |
| `a` | tile_achand | HIGH | ALL | no | hand slot (row 7 cols 0–9; row 0 boss benches; 规程: every tile_achand) |
| `A` | tile_achand / tile_acbag | HIGH | ALL | no | temp hand slot (row 8 cols 4–8; 规程: tile_acbag) |
| `S` / `E` | tile_start / tile_end | LOW | NONE | yes | red gate / blue objective |
| `I` / `O` | tile_telin / tile_telout | LOW | NONE | yes | teleport in / out (boss field) |
| `m` `g` `i` | tile_mire / tile_smog / tile_infection | LOW | ALL | yes | special terrain (see `special`) |
| `u` `G` | tile_speedup / tile_duel_grassland | LOW | ALL | yes | 规程 terrain (`special.speedup.bb` = the tile blackboard attack_speed / move_speed; `special.grassland`: ground units 隐匿, an enemy unless blocked) |
| `d` | tile_deepsea | LOW | NONE (level: ALL) | yes | 深水区 (see `special.deepsea`): enemies wade through it; no unit may be deployed on it (PRTS 深水区 地形信息 "拒绝部署（待补充）") — 战场#08's pool at board (10–12, 6), (10–12, 14), boss (3–5, 6) / (3–5, 14) |

## 13. `bosses.json` — `{ [bossId]: Boss }` (10; boss_8–10 hidden)

| Field | Example (`boss_5`) | Meaning |
|---|---|---|
| `bossId`, `enemyKey`, `handbookId`, `name`, `sortId` | `"boss_5"`, `"enemy_2016_csphtm"`, …, `"卢西恩，“猩红血钻”"`, `5` | `enemyKey` = activity_table `autoChessData.bossInfoDict[*].enemyId`, the official `IsBossEnemy` list: the units 限伤 applies to (one hit ≥ 300000 in a boss battle deals 0; shared/constants.js `BOSS_HIT_LIMIT`, research 11 §2.3) — the wave templates tag exactly these keys `boss` |
| `weight`, `hidden` | `10`, `false` | pick weight within its round |
| `bloodPoint` | `{"FUNNY":200000,"NORMAL":390000,"HARD":780000,"ABYSS":3000000}` | shared leader HP pool per difficulty: bossInfoDict `bloodPoint` / `bloodPointNormal` / `bloodPointHard` / `bloodPointAbyss` of the current data (PRTS 盟约记录's leader table is an older revision: 铳 险境, 胄 / 铳 / 萨米 绝境 differ, no 终极, no 卢西恩); no single hit of ≥ 300000 counts toward it (限伤, `BOSS_HIT_LIMIT`) |
| `lpr` | `30` | LP cost if it leaks |
| `templates[modeId]` | `{"round":14,"template":"act2autochess_h07_05"}` | |
| `escortsByTemplate[templateId]` | `[{"key":"enemy_2009_csaudc","slot":null,"count":4},…]` | non-boss spawns (slot = still a placeholder) |
| `parts[]` | `["enemy_9014_acstma","enemy_9015_acstmb"]` | boss parts (random local groups / unharmful); not leaders — 限伤 never applies to them |
| `abilities[]` | handbook texts | |

## 14. `tokens.json` — `{ [tokenId]: Token }` (22)

`kind`: `summon` (19 chess summons), `bondSummon` (`enemy_9012_acloon` 炎佑 for 炎 6/9), `mapChar` (`char_605_cmedic`
预备干员-医疗 / `char_613_acmedc` Touch placed by band `band_amedic`).

| Field | Example (`token_10028_vigil_wolf`) | Meaning |
|---|---|---|
| `tokenId`, `kind`, `name`, `appellation`, `desc`, `descRaw` | …, `"summon"`, `"狼群"` | |
| `profession`, `subProfessionId`, `position` | `"TOKEN"`, `"notchar1"`, `"MELEE"` | `position` = the token row's, except where PRTS records the client's row as wrong (`tools/build-data.mjs TOKEN_POSITION_CORRECTIONS`): 望's 棋子 `ALL` (PRTS 棋子 部署位置 "全部位", 备注 "游戏内召唤物信息与实际不符（显示为仅部署在近战位）") — the prep's placement class (board.js `positionClass`) |
| `displayType`, `placeable` | `"DEFAULT"`, `true` | `shopStateTokenDict` DEFAULT / HIDDEN (battle-only) / `null` (no 卫戍协议 table lists it: tools/build-data.mjs `UNLISTED_HAND_SUMMONS`, and the build stops on any other such summon; a summon only another season's table lists takes that entry, and the build stops when it is in the list as well — 莫菲丝's 卡尔顿 and 凯尔希·思衡托's 战术锚点, HIDDEN in 规程's). `placeable` (a prep hand piece) = a manually deployable summon (PRTS 卫戍协议/帮助 "可手动部署的附属召唤物…加入手牌区"; user playtest #6): not HIDDEN and made by an owner's talent or skill — 医疗探机 (赫默 S2), 诅咒娃娃 (巫恋 S2), 海嗣, 狼群, 流形 and 爬行号·防护单元 (凯瑟琳's talent device — the only pool summon missing from `shopStateTokenDict`, read as shown: placed by hand in the base game, by the friend's report, and confirmed by the user after playtest #6, DESIGN §20); 投递坐标 (HIDDEN) is not; nor is a summon no owner shows (its `display` source, the owner's displayTokenDict — a skill's own object: every such summon is HIDDEN but 予愿安洁莉娜 S3's “一会儿见！”, which the 盟约 table does not list (规程's: HIDDEN); PRTS 予愿安洁莉娜 S3 备注, 0.2.0). In battle a skill's summon deploys once at the battle start, then on its tile each time the skill gives one (SIM.md, token pieces) |
| `ownerRange` | `true` | the token text reads "只能部署在召唤者攻击范围内" (`desc`; the tacticians' 援军 — 狼群, 流形; PRTS 狼群 特性) — or, data/backups.json, an owner's talent naming the token reads "可以在攻击范围内(的地面)部署 / 使用…" (Mon3tr's 重构体; 莱伊's 沙地兽 says both): its hand piece may only stand on a tile of its owner's attack range (server/match/board.js `ownerRangeKeys`, `PlayerState._legal`, the client's `gameLogic.summonRange`; player report #9 after 0.1.0). `false` for every other token |
| `ownerRangeOutside`, `rangedTilesOnly` | `true` (present only then) | data/backups.json: the token text reads "部署在…攻击范围外" / "仅可以部署在…远程位" — 凯尔希·思衡托's 战术锚点 "仅可以部署在凯尔希·思衡托攻击范围外的远程位" (PRTS 战术锚点 特性): no hand piece is dealt (HIDDEN); one would stand only outside its owner's attack range (`PlayerState.summonExcluded`, the client's `gameLogic.summonExcluded`) and on a ranged (高台) tile (board.js placement class `high`; the mode's "所有行动内远程干员可部署在近战位" is an operators' rule [ASSUMED]) (0.2.0) |
| `ownerBeside` | `true` (present only then) | data/backups.json: an owner's talent reads "…只能放置于…四周" — 涤火杰西卡's 机动盾牌: its hand piece may only stand on one of the four tiles next to its owner, whatever the owner's facing (`board.js ownerBesideKeys`, `PlayerState.summonRange`, the client's `gameLogic.summonRange`) |
| `noDir` | `true` (present only then) | placed without the direction step: its prefab's build condition (`Character._buildCondition.needSpecifyDirection`, tools/local-extract/build_direction.py → tools/assets/local-build-direction.json) is false — the official prep board then places it at once facing RIGHT. The client skips the direction wheel and the facing chevron (`ui/gameLogic/facing.js hasFacing`, `render/units.js`), the server stores RIGHT whatever dir comes (`PlayerState.move`). docs/rules/ui.md 「방향 없이 놓는 유닛」 |
| `owners[]` | `["chess_char_3_19_a","chess_char_3_19_b"]` | |
| `stats`, `rangeGrid`, `dmgType`, `attackKind`, `projectile`, `canHitFly` | first owner's values | defaults |
| `skill` | `{"skillId":"sktok_vigil_wolf_3","bb":{…}}` | default token skill (same slot as the owner's skill) |
| `deployLimit`, `count` | `1`, `1` | `deployLimit` = the first owner's `stats.deployLimit`. `count` = copies sent to the hand / spawned (talent/skill `cnt`); `null` ⇒ use `deployLimit` |
| `abnormal[]` | `["healFree"]` | abnormal effects the summon holds from deployment, no official table carries them — the buffs its own prefab gives it (`tools/local-extract/token_abnormal.py` → `tools/assets/local-token-abnormal.json`, read by `tools/build-data.mjs tokenAbnormal`; docs/rules/sim.md 「치료 금지와 孤立」): `healFree` = 禁疗 (`HEAL_FREE`), `isolated` = 孤立 "无法被同阵营选中" (`ALLY_TARGET_FREE`), `blockFree` = 不可阻挡, blocks nothing (`BLOCK_FREE`); `[]` otherwise. The prefab's other flags are named in `ABNORMAL_FLAGS` and left to the kits; an unknown one stops the build. The sim sets `noHeal` / `isolated` / `noBlock` (docs/SIM.md §3) |
| `bornTime` | `0.333333` (`token_10019_nearl2_sword`), `0` (`token_10000_silent_healrb`) | only a summon whose born state is not the common 1 s: its Born clip's length when its prefab plays it at its own speed (`_useRealBornTimeFromAnim`), 0 when the prefab plays no such clip — `tools/build-data.mjs tokenBornTime`; server/sim/battle/deploy.js |
| `attackAnim` | `{"clip":"Attack","dur":1,"hit":0.433,"max":-1}` (`token_10015_dusk_drgn`), `{"noClip":1,"max":-1}` (`token_10006_vodfox_doll`) | its prefab's attack ability in its Default mode (`combat`: its separate blocked one; `mode0` + `modes`: the other modes' that differ, used once the kit calls ai.js allyMode — `token_10030_mlyss_wtrman`), as chess.json `attackAnim` `base` (§2) — `tools/build-data.mjs tokenAttackAnim`; `noClip`: the ability plays no clip of its skeleton, so its strike ends the attack time (server/sim/ai.js attackTiming); absent: no attack ability |
| `hitAt` | `{"F":[0,0.486]}` | its prefab's hit point, as chess.json `hitAt` (§2) — `summonRecord` from tools/assets/local-char-points.json (炎佑: its enemy record's; the band map characters: the operator's); backups.json `tokens` too |
| `recycle` | `{"Default":0.333,"Dragon":1,"Skill":1}` (`token_10043_necras_skeltn`) | as enemies.json `recycle` (§9), per prefab mode (the 「Die」 key goes through the mode's `_replaceAnimPairs`; the engine takes the mode its kit's `prefabMode(unit)` names, else `Default`) — `summonRecord` (`recycleDelays`); absent = 1 s; backups.json `tokens` too |
| `variants[ownerChessId]` | `{"phase":2,"level":1,"stats":{…},"immunities":{…},"rangeGrid":…,"trait":{…},"dmgType":…,"skill":{full skill record},"talents":[…],"count":1,"sources":["talent","display"]}` | stats at the owner's phase/level (clamped to the token's max level) — **none of the owner's potential attribute modifiers** (a token has no potential ranks) — + golden module `tokenAttributeBlackboard` + the token's own talent additions to `deployLimit` / `deckStack` (blackboard `max_deploy_count` / `max_deck_stack_cnt` — the hidden "TOKEN数" talent of 麦哲伦's / 令's summons and 白铁's devices, 夜莺's 幻影; a module token part of the same talent replaces it: `tools/build-data.mjs tokenTalentDeckBonus`, 0.2.0 — no tokens.json summon has one; PRTS 幻影 备注 "最大可部署数量为3", the owners' "最多同时部署3个"); its `talents` / `trait` candidates are picked at the **owner's potential** (full; their `requiredPotentialRank` mirrors the owner's 「天赋效果增强」 — 夕's “小自在” 18 层, 凯尔希's Mon3tr, 望's 棋子 +1 持有 / 部署 — and the variant chains the lower ones, §2.3: `atPotential(variant, ownerPotential)`); the owner's module parts flagged `isToken` upgrade the variant's `trait` (+`moduleDesc`) and `talents` (伺夜's wolves, 缪尔赛思's 流形 `scale` 1, 浊心斯卡蒂's 海嗣 30 s, “耀阳” `atk_scale` 1.15). `sources` ⊆ `talent`/`skill`/`display`: how the owner produces it (`display` only = listed on the character but unused by its default skill/talents, e.g. 迷迭香 S2, 凛御银灰 eagle1/3). `count` = copies from a talent `cnt` or the default skill's `cnt` when that skill overrides this token; `null` ⇒ use `deployLimit` |
| `variants[o].bySkill[i]` | `{"skill":{…},"count":1,"sources":["talent","display"]}` | owner loadout with the non-default skill index `i` (one entry per other selectable owner skill): the token skill of that slot (伺夜's wolves, 缪尔赛思's 流形, 凛御银灰's eagles…), the count and how the chess then produces it (`sources` may be `[]`: 风丸 S1 makes no 纸偶; 赫默 / 巫恋 S1 only `display` ⇒ no hand piece). The sim resolves them for an owner loadout: `simdata getToken(id, ownerChessId, loadout)` → `def.sources` / `def.count` |
| `variants[o].byModule[m]` | `{"stats":{…},"immunities":{…},"trait":{…},"talents":[…]}` | golden owner with another module `m` or `'none'`: the token as that module makes it (module `tokenAttributeBlackboard`, `isToken` trait/talent parts) |
| `assets` | `{"avatar":"token_10028_vigil_wolf","spine":"token_10028_vigil_wolf"}` | |
| mapChar extras | `phase`, `level`, `trait`, `talents`, `positions:[{"alias":"char_613_acmedc#2_multi_only","pos":[10,10],"dir":"RIGHT","multiOnly":true}]`, `source` | |
| bondSummon extras | `bondId`, `motion`, `skills`, `talents`, `assets.isEnemyModel` | 炎佑 base template (600 ATK / 12000 HP); at battle start 30 % of the 炎 operators' ATK / HP sums are **added** to it (PRTS "（最终加算）", bonds.yanShip; the 9-炎 ATK ×1.5 on the whole ATK [ASSUMED]) |

---

## 15. Anomalies found while joining (also in `.cache/build-data-report.json`)

1. **凛御银灰 container token** `token_10057_svash2_eagle` (talent tokenKey) is not in `character_table`: the talent's
   `tokenKey` is remapped to the default skill's token (S2 → `…_eagle2`, `containerTokenKey` keeps the official id).
   `…_eagle1/3` stay listed (`sources:["display"]`, belong to S1/S3). With another skill selected (DESIGN §16) the
   talent follows that skill's eagle (`simdata loadoutRecord`; `variants[o].bySkill[i].sources`).
2. **DIY chess** (`chess_char_5_diy1/2`, `chess_char_6_diy1/2`, `_a` and `_b` = 8 records): no `charId`, no stats/skill; `visible:false`,
   name placeholder `甄选干员`, not in the shop. Their picks and bond rule are in `backups.json diy` (§18); a slot fights
   only as a 自选 piece — a PlayerBattleInput entry with its `diy` pick (docs/SIM.md §12; shared/diy.js) — and a slot
   without a legal pick fields nothing. Played since 0.2.0: the player fills the slots on the 自选编队 tab (`room.diy`)
   and its own shop sells them (server/match/player/diy.js; §18).
3. **Module-less chess**: 蒂比 (`chess_char_2_13`) and 凛御银灰 (`chess_char_5_14`) have no module; their golden
   record has `module:{id:null,active:false}` and no module stat bonus.
4. **Hidden chess (17)** are kept with `visible:false`; several operators exist in two tiers with one hidden
   (锡人, 耶拉, 录武官, 白面鸮, 百炼嘉维尔, 魔王, 华法琳, 妮芙).
5. **Every non-DIY chess (258 records: 129 normal + 129 golden) has a resolvable default skill, stats and range** — no
   skill anomalies.
6. **Skill triggers** (§2.2): the class rows cover every MANUAL skill of the class (all 重装 MANUAL skills are
   `TAKE_DAMAGE` — the deviations of DESIGN §21.29 / §22.10 are gone, maintainer decision 2026-10-28, and the build fails on a `TAKE_DAMAGE` row played as anything else; the 12 MANUAL skills of the `SEARCH` row
   (薄绿 / 蜜蜡 / 卡涅利安 / 玛恩纳 S1 / S2 …, 安洁莉娜 S2 / S3, 圣聆初雪 S1); 伺夜 / 魔王 / 浊心斯卡蒂 S3 `SP_FULL`) and no AUTO skill (古米 /
   雷蛇 / 瑕光 / 塞雷娅 / 号角 / 信仰搅拌机 S1, 伺夜 S1/S2, 魔王 S1); 50 MANUAL skills (100 normal + elite records) on
   DEFAULT with a `rangeId` check that box (`customRangeGrid` = `rangeGrid`: 德克萨斯 S2, 凛御银灰 S2, 银灰 S2 / S3, 忍冬 S2 / S3,
   烛煌 S2 / S3 …, and 深巡 S2 over its deviation), plus 郁金香 S3, Sharp S1, Touch S2 / S3, Raidian S3 and the 自选 望 S3,
   赤刃明霄陈 S2 / S3, 丰川祥子 S3, 阿斯卡纶 S3 in `backups.json`; no record is `ACTIVE_RANGE` (the build checks it).
7. **Trait candidate `rangeId`** (送葬人, 松果 1-3; 风丸, 归溟幽灵鲨 x-4) is the trait-effect area, exposed as
   `trait.rangeGrid`, not the attack range.
8. **Passive skills** use numeric `spType 8` in skill_table → normalized to `ON_DEPLOY`.
9. **Bond `effectDesc`** keeps positional placeholders by design (`effectDescParams`).
10. **Hidden module talents**: module data-only talent candidates have no name/text; kept as `hidden:true,fromModule:true`.
11. **act1 m02** crates and platforms are all `hidden` in the 下半 level file and absent from the PRTS 下半 screenshot
    ⇒ **no crates at start** (`active` = `!hidden` for every device; research 08 §3.3 — an earlier build kept
    #001–#004 active, which blocked the top road). Its terrain cards can only act on hidden devices.
    Platforms/mounds block ground movement [ASSUMED]; crates are obstacle-like (cost 1000), not walls.
12. **Boss per-template overrides** (e.g. 愧悔魂灵圣杯 HP 60 000, 昆图斯 ATK 480, 卢西恩 ATK 700/600) live in
    `waves[t].overrides`, not in `enemies.json`.
13. `act1autochess_h08_01` spawns 15 enemies besides its two unharmful hand parts (research counted 17).
14. Escaped (联防) templates have `maxPlayTime 1` in data; use the round's `combatTimeLimit`.
15. 炎佑 name in the enemy DB is `"炎佑"` with literal ASCII quotes.
16. Research-only fields (null without `docs/research`): stage `name`, item `category/kind/family/
    requiresBondId/rangeGrid/flavor`, bond `spec`, E2 art availability (falls back to "char has an E2 phase").
17. [ASSUMED] content (flagged in data): 机变 family schedule and server pools, title criteria, the shop-only item list
    (`specialHammerIds` and `SHOP_EXCLUDED_ITEMS`, from play), the alive / 4 proportion of the fixed pool's optional alive scaling
    (`bossHpScale.aliveAssumed`; `aliveScaling` off). The special-enemy generator, the leader table (`bloodPoint`, one
    pool for every field) and the 联防 timing are official; the pool's × players alive is the owner's decision of
    2026-10-06 (PR #209: players' observation, no official text).
18. **Module parts flagged `isToken`** (伺夜, 浊心斯卡蒂, 缪尔赛思, 耀骑士临光 golden) upgrade the summon only; they are
    applied to `tokens.json` variants, never to the operator's talents/trait.
19. **Undefined enemy-database fields** (`m_defined:false`): a zero `m_value` means "never set" and falls back to the
    default (`lifePointReduce` 1 — 萨卡兹王庭军战士, 深池逐火战士, 圣堂剑士…; `attackSpeed` 100 — 卢西恩, 萨卡兹枯朽战车…;
    `baseAttackTime` 1 — 枯朽之种); a non-zero `m_value` is the prefab value and is kept (boss-part immunities).
    Defined values are never changed: 假想敌：铳/管/弦 have an official `aspd` 0 (skill-driven; engines clamp).
20. **MELEE enemies with an official radius** (粉碎攻坚手 2.5, 宿主士兵 2.5, 迷路的巨像 2.5, 清明/堂皇 2, 雪怪小队破冰者
    1.9, 冰爆源石虫 1.75, 深池方阵步兵 1.5, 深池伙友卫队 1.4, 山海众头目 1.2 …): `rangeRadius` 0, value in `rawRangeRadius`.
21. **Token counts**: a skill `cnt` is only used as a token count when that skill overrides the token (夕's S1 `cnt` 2
    is a charge count ⇒ “小自在” `count` null).
22. **联防 spawn timing** (client `GenerateHelpBattleEnemyData` → `_GetSpEnemyActionData` →
    `_CalculateActionPredelayConsiderUid`; `server/match/waves.js buildUniteWave`): every
    leaked enemy is a 1-unit action on the route of the escaped template's first `lrsldr` (walker) / `yokai` (flyer) /
    `gopro_2` / `lazerd` (token) action, else action 0. Per host action, with W = count·interval of that action and
    M = the largest per-owner group, step = min(max(W/M, 0.05·W), 5 s); the k-th owner (first-leak order) starts
    0.5·k s after the action's preDelay (no cap) and its i-th unit spawns i·step later.
23. **Preview zones** (`waves.js gateOf`, client `AutoChessEnemyPreviewManager`): target row = route start row + 6
    (leader / hidden rounds + 13); the upper pen zone (anchor (18,7)) needs target row ≥ 18, everything else goes to the
    lower zone (15,7). Normal fields: only the (12,10) gate is upper; boss fields: (5,10) upper, the (2,10) gate and the
    leaders starting at (3,x) / (4,x) lower.

## 16. Counts (current build)

`chess 266 (112 visible; 283 selectable skills over the visible chess, 184 module choices over 129 goldens; 74 PRESET / 55 NORMAL / 4 DIY base chess)`, `bonds 23`, `garrisons 249 (43 effect keys)`, `items 115`, `bands 40`, `effects 361`,
`enemies 249`, `factions 67 entries`, `waves 38`, `stages 11 (8 active)`, `bosses 10`, `tokens 22`, `choice events 109`,
`bounty cards 129`, `tactic cards 43`, `backups: 70 units (17 stand-ins, 53 owned-6★ picks; 202 forms), 23 自选 summons, 4 DIY slots, no prototype picks, 53 owned-6★ picks` (this server's fifty-three — shared/local-diy.js; upstream 0.2.0 built 71 picks and 15 / 9 prototype picks), potential (§2.3): `256 chess records, 36 forms / variants with potDown; 442 + 63 + 19 chained talent entries (chess, backups, tokens)`.

## 17. Integrity guarantees (checked by the builder and `test/data.test.js`)

Every PRESET chess is its own backup and the stand-in builder gives it back field for field (§18); every NORMAL chess
(both forms) composes into its stand-in with an unlocked backup skill and, on the elite form, its module at that level;
every DIY prototype pick has a form for both slot statuses and its locked skill / module there; every owned pick has
both slot forms with its three skills, every module of the character at the elite's stage and a `tokens` variant per
summon; derived DIY bonds exist; no 自选 summon id is a tokens.json record (`test/backups.test.js` also re-derives the
backup fields, the stand-in numbers, the owned pool and the faction ids from the raw tables).
Chess bonds/garrisons/tokens/base/golden ids resolve; talent tokens are in `chess.tokens`; every non-DIY chess has
`skills[]` with exactly one default equal to `skill` (and every skill token listed in `chess.tokens`); golden module
choices are consistent (one default iff `module.active`, base fields present; composing the default reproduces the
record); token variants carry `bySkill` / `byModule` for exactly the other owner choices; bond members exist and
carry the bond; items/bands/bonds reference existing effects; wave spawn keys and branch keys resolve in
`enemies.json`, route indices exist; every mode round has a template (or boss templates) present in `waves.json`;
stages are 19 × 21 with known glyphs and contiguous helper paths; bosses/factions/tokens/choice pools resolve; token
variants carry `sources`; enemies have `maxHp`/`bat` > 0, `aspd`/`moveSpeed`/`lpr` ≥ 0 and `rangeRadius` ≥ 0 (0 for
MELEE); no non-finite numbers; total size < 6 MB. `test/data.test.js` additionally re-derives every chess/enemy stat
from the raw official tables (incl. the float32 `attrPower`) and rebuilds offline to prove `data/` is not stale (both
skipped without the cache); faction entries carry no `k` copies and share one movement class; every device's
`active` = `!hidden`; the helper lanes of act1 m02 / m04 / act2 m02 are the official ones (research 08 §3.2).
`test/match/waves-official.test.js` checks the generator against 429 official entry × round compositions
(`test/fixtures/official-waves.json`); with the cache, `test/match/waves-crosscheck.test.js` re-implements the client
generator and preview zones on the raw level files for every mode × round × template (leader and hidden rounds
included) × allowed entry, and `test/sim/pathing-crosscheck.test.js` re-implements the client SPFA + smoothing over the
whole map for every walkable tile of the normal / 联防 / boss fields of the 8 stages (extended by the road-over-floor
preference; against the pure official algorithm: identical route lengths, never more non-blockable tiles crossed).

## 18. `backups.json` — 补位 stand-ins and 自选 (DIY) data — `{ units, tokens, diy }`

The data of two official features: **补位** — a NORMAL chess whose operator the player does not own is fielded as its
official stand-in (原型干员); played since 0.2.0: the player marks operators as not owned on the 干员持有 tab
(`room.ownership { notOwned }`, DESIGN §25.3, docs/PLAYING.md §3), the match fields those chess with
`standIn: true` — and **自选编队** — two tier-5 and two tier-6 DIY slots, each filled with a 6★ the player owns or a
prototype. Built by `tools/build-data.mjs buildBackups`; `shared/standIn.js` composes it into chess-shaped records,
`shared/diy.js` adds the 自选 rules on top. The sim fields both (docs/SIM.md §12). Played since 0.2.0: the player fills
the four slots on the 自选编队 tab (`room.diy { picks }`, docs/PLAYING.md §3; shared/protocol.js checkDiyPicks keeps the
legal picks), the match takes the picks the seat had at its start (`PlayerState.diy`), and each slotted piece is sold in
that player's shop only — its own stock (the tier's pool copies, 8 / 5 solo, 16 / 10 co-op [ASSUMED]), from the 调度中心 level `shopLevel`,
none when every bond of it is banned this match — and is the operator for every rule of that player (its data view:
server/match/player/diy.js, docs/META.md §3). The rules in the data (activity_table act2autochess `charShopChessDatas`; PRTS 卫戍协议, 卫戍协议：盟约
下半/PRTS盟约记录):

- PRESET (74, 特许干员) always fields the real operator (`backup.charId` = itself); NORMAL (55) names one of 17 stand-ins —
  the 4★ 预备干员 `char_600–607`, the 6★ `char_608–615` and 领主·Sharp `char_617` (the "其它分支"); DIY (4) has none.
- A stand-in keeps the chess's bonds, 特质, tier, price, merge and status (the elite form uses the same backup at the
  elite row) and fights as `backup.charId` at that status with skill `backup.skillIndex` (fixed by the chess: the same
  character takes S2 on one chess and S3 on another), module `backup.uniEquipId` (null at tiers 3–4 and for every 4★, so
  even their elite form has none) and the row's potential (`potRank` 0 on all 55) — moot: the 17 原型干员 have no
  potential ranks, and a stand-in takes neither the player's potential nor the 自持有 练度 (0.2.2).

`units[charId]` — first the 17 stand-ins, then the 5 owned-6★ 自选 picks (`diy.ownedPool`); no unit for a PRESET or DIY
chess:

| Field | Example (`char_611_acnipe`) | Meaning |
|---|---|---|
| `charId`, `name`, `appellation`, `rarity`, `profession`, `subProfessionId`, `subProfessionName`, `position`, `nationId`, `powers`, `isNotObtainable` | `"char_611_acnipe"`, `"Stormeye"`, `"Stormeye"`, `6`, `"SNIPER"`, `"fastshot"`, `"速射手"`, `"RANGED"`, `null`, `[]`, `true` | as on a chess record (`isNotObtainable` false for the owned picks) |
| `assets` | `{"avatar":"char_611_acnipe","avatarGolden":"char_611_acnipe","portrait":"char_611_acnipe_1","portraitGolden":"char_611_acnipe_1","spine":"char_611_acnipe","subProfIcon":"sub_fastshot_icon"}` | art ids (URLs in `data/assets.json`, which carries all 89 — the owned picks since 0.2.0, ASSETS.md); the elite form takes the E2 art when it exists — of the stand-ins only 领主·Sharp has it, every owned pick does |
| `moduleNames` | `{"uniequip_001_acnipe":{"name":"Stormeye证章","typeName":"ORIGINAL"},"uniequip_002_acnipe":{"name":"Stormeye证章","typeName":"MAR-X"}}` | every module of the character (a composed record names its module on the normal form too) |
| `attackAnim` | as chess.json `attackAnim` (§2) | the character's attack clips and their timing; a composed record carries it (shared/standIn.js composeUnitRecord) |
| `shot` | as chess.json `shot` (§2) | the official projectile of each attack mode's normal attack; a composed record carries it (shared/standIn.js composeUnitRecord) |
| `hitAt` | as chess.json `hitAt` (§2) | the model's hit point; a composed record carries it |
| `lift` | as chess.json `lift` (§2) | how high its model is drawn when it takes off; a composed record carries it |
| `recycle` | as tokens.json `recycle` | per prefab mode, when its prefab plays a specific 「Die」 (none in the pool); a chess operator is recycled at once anyway (server/sim/battle/deploy.js `recycleDelay`) |
| `standsIn[]` | `["chess_char_3_21_a","chess_char_4_02_a","chess_char_5_18_a","chess_char_5_22_a","chess_char_6_01_a","chess_char_6_05_a"]` | the NORMAL base chess it replaces (`[]` for an owned pick) |
| `preTable` | `{"tier":1}` | only a unit of `tools/build-data.mjs` PRE_TABLE_PIECES: an operator a season's coming update adds, built at that tier's two piece statuses before the update's tables (no chess, shop, bond or 自选 pick reads it; docs/rules/diy.md) |
| `forms[statusKey]` | keys `"2/1/4/0"`, `"2/60/7/1"`, `"2/60/7/3"` | the character at every status it fights at — of the chess it stands in for and of the DIY slots it may fill (`statusKey(status)` = `phase/level/skillLevel/equipLevel`): 3 forms per 6★ (an owned pick: exactly the three DIY slot statuses — E2 Lv1 skill rank 4 without a module, E2 Lv60 rank 7 with every module at stage 1 and at stage 3), 2 per 4★ |

A **form** holds the operator fields of a chess record with **nothing selected**: `status`; `stats`, `trait`, `talents`
**without** a module, at full potential as on a chess (`potDown` / chained talents for the lower ones, §2.3); `immunities`, `rangeId`, `rangeGrid`, `dmgType`, `attackKind`, `projectile`, `canHitFly`,
`targetPriority`; `skills[]` — every skill unlocked at the status, at its skill level, `trigger` resolved per skill, no
`isDefault`; `displayTokens` / `tokens` (summons — none of the 17 stand-ins has one; 27 of the owned picks do, their
records in `tokens` below); at `equipLevel > 0` `modules[]` (§2.2 shape without `isDefault`). `buildUnitForm` uses buildChess's helpers and rules, and the build fails when `buildUnitForm` +
`composeUnitRecord` do not give back every PRESET chess field for field (each is its own backup), so a later change to
buildChess that the stand-ins would miss stops the build. The forms take the official trigger rows like any chess: every
skill of the 重装 stand-ins 预备干员-重装 and Mechanist is `TAKE_DAMAGE` on every form (their `DEFAULT` deviation of
2026-10-05 is gone, maintainer decision 2026-10-28).

**Composition** (`shared/standIn.js`, pure ESM for the server, the sim and the client): `standInRecord(chess, backups)` is
the NORMAL chess as its stand-in — `IDENTITY_FIELDS` (ids, tier, `isHidden` / `visible`, `chessType`, `backup`, `bonds`,
`garrisonIds`, prices, merge, `status`) from the chess, every other field from the unit's form at the chess's status
with `backup.skillIndex` / `backup.uniEquipId` as the defaults, plus `standInFor` (the replaced charId: the official 补位
mark on the avatar). The result is shaped exactly like a chess record (`skill` = the `isDefault` entry of `skills[]`;
elite `statsBase` / `traitBase` / `talentsBase` / `modules[]`), so `normalizeChess`, `resolveLoadout` (no loadout ⇒ the
backup selection) and `loadoutRecord` read it unchanged; null for a PRESET or DIY chess. `isDroppableChess(chess)` says
which chess a player may mark as not owned (the 55 NORMAL base chess; `shared/protocol.js checkNotOwned` keeps those of a
`room.ownership` list). **In the match** (`server/match/player/basics.js`: `PlayerState.standIns`, `fieldsStandIn`,
`fieldRecord` = `gd.standIn(id)`) the player's piece keeps the chess's identity for every meta rule (price, bonds,
特质, merges, pools) and is deployed as the stand-in (placement class, summon / bot ranges; no summons — none of the 17
has one); what shows the piece shows the stand-in (the prep scouting art of board and bench pieces, the m.result
lineup's `standInFor`, the elite and gift tickers' names — the owner's recall of the official mode, 2026-10-06). **In battle** a PlayerBattleInput entry with `standIn: true` (PlayerState.battleInput:
the player's own field, 联防 and the boss fields alike) is fielded as `getChess(chessId, { standIn: true })` (docs/SIM.md
§12: this record, normalised), and its kit is found by its `charId` (`server/sim/content/index.js kitOf`;
kits/README.md "Stand-in kits") — never by the chess id it keeps, which names the replaced operator's kit. The client
composes the same record (`public/js/ui/gameLogic/standIn.js standInOf`, the renderer's `data.standIn`) to show the
stand-in on the shop / reward cards, the own pieces' models (hand, 临时整备区, board), the detail card, bond popups and the
result lineup, with a small 「替补」 mark.
A 自选 piece is composed by `shared/diy.js`:
`checkDiyPick(slotId, pick, data)` checks one pick `{ charId, skillIndex?, uniEquipId? }` against a slot (a pick of the
slot's tier; a prototype takes its `diy.locked` selection, another skill is refused; an owned pick names one of its three
skills and optionally a module of its elite form at the slot's stage), `diySlot(id, data)` names a slot's tier, elite
twin and `shopLevel`, `diyRecord(slotId, pick, { elite, data })` /
`diyRecordOf(slot, pick, data)` give the record — the slot's identity (tier, price, merge, status; no 特质), the pick's
derived bonds, the operator's form at the slot's status with that skill and module (active on the elite only), plus
`diyFor` = the slot's base id —, `diyPool(tier, { data, kitted })` the legal picks of a tier (prototypes, then the owned
pool; with `kitted`, only operators with a kit: server/sim/content/kits/index.js `KITTED_CHARS`) and
`validateDiyPicks(picks, { data, kitted })` a roster (a prototype may fill a tier-5 and a tier-6 slot, an owned operator
one slot, the picks of a tier differ, no module of another game mode — `isDiyModule` / `DIY_EXCLUDED_MODULE_TYPE`: the
集成战略 modules ISW-A (凯尔希, 傀影, 菲亚梅塔, 提丰, 艾丽妮, 霍尔海雅) and SO-A / SO-B (电弧, 机械师 — "在【岁的界园志异】中",
"在【沉沦者的黑流树海】中") and the 生息演算 module RA-A (森蚺) are never a player's choice [ASSUMED], the owner's decision of
2026-10-05 for ISW-A and the same reason for SO / RA, while the record and the sim still compose them for the kits' tests). **In battle** a PlayerBattleInput entry of a DIY slot carries `diy` (the pick) and
is fielded as `getChess(slotId, { diy })` (docs/SIM.md §12); its kit is `KITS[charId]` (kits/README.md "How to add an
operator (自选)").

`diy`:

| Field | Example | Meaning |
|---|---|---|
| `slots[slotId]` | `{"tier":5,"goldenId":"chess_char_5_diy1_b","shopLevel":5,"requirement":"TIER_6"}` | the four DIY chess `chess_char_5_diy1/2_a`, `chess_char_6_diy1/2_a` (chess.json: price 4, sell 1, `diyRequirement`, empty `bonds` / `garrisonIds`); `shopLevel` = the 调度中心 level whose `shopLevelDisplayDataDict.charChessDiySlotIdList` lists the slot |
| `prototypes[tier]` | `{"5":[],"6":[]}` | the legal prototype picks — none on this server (the hard fork from 0.2.0, 2026-10-07; upstream's rule follows): the nine 6★ at both tiers, at tier 5 also the six 4★ that are not 先锋 / 特种 ("第5阶可额外从6名四星原型干员（先锋、特种职业除外）中选取"; `DIY_EXTRA_PROTOTYPES`). A prototype may fill a tier-5 and a tier-6 slot ("原型干员可于5、6阶之间重复选取") |
| `locked[tier][charId]` | `{"5":{},"6":{}}` here; upstream e.g. `{"skillIndex":2,"uniEquipId":"uniequip_002_acguad","from":["chess_char_5_06_a","chess_char_5_13_a"]}` | empty on this server (no prototype pick); upstream: the skill and module a prototype carries in a slot of that tier — "技能携带规则与系统补位时一致" (PRTS 卫戍协议), read as [ASSUMED] (the owner's decision of 2026-10-05) the selection of its 补位 rows at that tier (`from`): the eight 6★ elites S3 with their own module, 领主·Sharp S1, the reserves S3 without a module; 预备干员-医疗 has no tier-5 row: S3 by analogy (`from` `[]`, upstream's `DIY_PROTOTYPE_FALLBACK_SKILL`) |
| `ownedPool[]` | 38 charIds | the owned 6★ a player may slot — this server's thirty-eight (`shared/local-diy.js LOCAL_DIY_PICKS`, tools/build-data.mjs `DIY_OWNED_PICKS`), each checked legal: obtainable, rarity = the requirement, and no chess names it — hidden chess included ("不可甄选加入已在名单中的固定干员"); each at most once per roster ("玩家已拥有干员不可重复选取") |
| `operators[charId]` | `{"name":"煌","rarity":6,"profession":"WARRIOR","subProfessionId":"centurion","obtainable":true,"powers":["rhodes","elite","yan","victoria"],"bonds":["yanShip","victoriaShip"]}` | every pick (owned pool + prototypes): `powers` = the `nationId` / `groupId` / `teamId` of `mainPower` and of every `subPower` (隐藏势力); `bonds` = the core bonds whose `powerIdList` meets them — one or several — else `economy.fallbackBondId` 协防干员 ("甄选加入的干员会根据其实际阵营所属分配核心盟约，若没有可匹配的则改为分配协防干员盟约"), which tags count is the season's (`tools/diy-bonds.mjs`: every tag in 盟约; in 规程, season switch `pickBondPerPower`, each power's most specific tag — teamId, else groupId, else nationId — so 焰影苇草 / 死芒 (维多利亚 · 塔拉) and 新约能天使 get 协防干员); every prototype gets `["emptyShip"]` |

`tokens[tokenId]` — the summons of the owned picks (38 tokens of 27 operators): a tokens.json record (§14: name, text,
`placeable`, `ownerRange`, `abnormal`, `assets`) whose `variants` are keyed by the owner FORM `<charId>@<statusKey>`
(`owners` = those keys; shared/diy.js `diyTokenOwner`) instead of a chess id — a DIY piece is a slot, and two players may
fill one slot with different operators. A variant is the token at the owner's status for its first skill and no module,
`bySkill[i]` the token skill / count / sources under each other skill, `byModule[id]` each module's token attributes,
trait and talents (`tools/build-data.mjs buildDiyTokens`); simdata `getToken` merges them with the pick as the owner's
loadout. No id is also a tokens.json record.

Not in this data: a player's ownership roster and 自选 picks (browser settings sent with `room.ownership` / `room.diy`),
the DIY stock (per player in the match, `PlayerState.diyStock`: `config.economy.poolCopies` of the slot's tier, ×`coopPoolMultiplier` in co-op like the shared pool — no excel
field), 助战 borrows (`borrowCount` 20), and a player's potential / 练度 per operator (the 干员调配 settings sent with
`room.loadout`; the forms are built at full potential and carry the lower ranks, §2.3; 练度 = effects.json
`aceffect_char_1…4`).

## 19. `cards.json` — the seat card operators of every season — `{ operators: [Card] }`

Written by `tools/build-data.mjs` (`writeCards`, after the season's own files) through `shared/cardOperators.js`
`buildCards`: that run's chess / backups and the other seasons' as they are in `data/` (a season's own file, else the
default's; a season with no folder yet is left out), so building either season writes the same file. It sits in `data/`
only (one file for every season). `Card` = `{ charId, name, appellation, rarity, assets: { avatar, portrait }, body?, seasons,
pool }`, sorted by charId (`body`: the chess record's `tmplId` where it is not the charId — the model the operator fights
as, which the 规程 协议启动！ screen draws, public/js/ui/battleReady.js): an operator is listed for a season with a visible, non-自选 chess record of it (the golden
form's art) or a 自选 pick this server offers (`backups.diy.ownedPool` ∩ `shared/local-diy.js`, art `<charId>_2`);
`pool` = the seasons where it is a 5★ / 6★ chess record (the default seat card's pool: `shared/cardOperators.js`
`cardPool` / `defaultCard`, which the seat cards and the match's `players[].card` both draw by). The operators of
`CARD_EXTRA_OPERATORS` (maintainer decision 2026-11-20: no season fields them) are listed for every season with an empty
`pool` and their E0 art (`assets` = the charId); their `name` / `appellation` / `rarity` come from this run's
character_table (`cardExtra`, which stops the build on an id the table lacks). `name` is the Chinese (the
browser localizes it with the overlays' `names` map, `data.localeName`). Read by the server's `room.card` check
(`server/lobby.js cardAllowed`: a season the server offers) and the browser's picker (`public/js/ui/seatArt.js`
`cardOperators`); `test/ui/room-cards.test.js` checks it against the current chess / backups.

## 20. `kit-only.json` — the units only a kit keeps — `{ operators: { charId: Op }, enemies: { id: { name } } }`

Written by `tools/build-data.mjs` (`writeKitOnly`, after `cards.json`): the operator kits (`server/sim/content/kits/index.js`
`KITS`) whose charId no season's data has as a chess body (`shared/standIn.js` `chessBody`) or a `backups.json` unit, and
the enemy kits (`server/sim/content/enemies.js` `KITS`) no season's `enemies.json` names — units a later table left out
while their kits stay (the 2026-12-02 规程 tables: 鼠 `char_4221_ju`, 乌有 `char_455_nothin`, 无畏掷弹兵
`enemy_1405_boomer_2`, 神勇的帕拉杜利斯 `enemy_10163_mnctur_2`, 搏命享受者 `enemy_10196_ubba_2`). Every season counts, this
run's own data and the others' as written in `data/` (as `cards.json`), so building either season writes the same file.
`Op` = `{ name, subProfessionId, nationId, skills: [{ index, skillId, iconId, prefabId, duration }], modules: [{ typeIcon }] }`
from this run's character_table / skill_table (`duration`: the top level's) / uniequip_table (the modules past the
INITIAL one); an enemy's `name` from enemy_handbook_table. An id the tables lack stops the build. The game never reads
it: the tools that work per unit read it so that a full run keeps these units' rows — `tools/fetch-assets.mjs` plans
their models, icons, sounds and module icons (`dataExtras`), and `tools/local-extract/client_path.py` `kit_only` feeds
`char_modes.py` `backup_operators` (every extractor's operator list), `enemy_keys`, `enemy_bindings.py` `enemy_table`
and `char_audio.py`'s enemies (maintainer decision 2026-12-08: their kits stay, so do their effects).
