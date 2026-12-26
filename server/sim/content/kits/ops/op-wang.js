// server/sim/content/kits/ops/op-wang.js — 望 (char_2027_wang) 自选 operator kit — local patch: this fork's 선발 kit
// (formerly kits/diy.js, docs/LOCAL-PATCH.md 「선발 오퍼레이터」 — the owner's decisions are recorded there) on upstream's
// 自选 framework; it replaces upstream's op-wang.js (the owner's rule: where the two differ, ours wins). Kit contract:
// ../README.md ("How to add an operator (自选)"); `chess` = the composed 自选 record (shared/diy.js diyRecordOf). Her 棋子
// get their kit here: the placed pieces in a talent install (battle._setupUnit, as upstream's), every spawned stone and
// 跟子 through spawnToken `kit` (content/index.js resolves no token kit for it).
// fx kinds the client draws / sounds from (render/fxgame.js stoneFx, audio.js kitKeys: their `k`): 'zone' { token, skill 1|2|3,
// axes, line, follower, consumed } (a trigger), 'wangLink' { axes, first }, 'summon', 'wangThrow' { id: her, r, c } (a 跟子
// thrown at a tile: the cast start, its 'summon' FOLLOWER_PRE_DELAY later).
//
// 望 (陷阱师) — 铸子 / 料敌机先; S1 取势, S2 连星, S3 天下劫; 棋子 (token_10064_wang_stone1)
//
// Sources: the official tables (character_table / skill_table: talents, skills, the token's sktok_wang_1..3 and its
// x-6 range, overridden by the sktok_wang_3 prefab's x-1) and PRTS 「望」 备注 (fetched 2026-10-05). Rules followed:
// - 棋子 = 陷阱: not an attack target, takes no damage (persistent untargetable + invulnerable; the client shows its HP bar only
//   while not full, i.e. never — docs/rules/ui.md 「전투 화면 UI」 ①). A stone is 激活 once orthogonally connected to another stone or 跟子 of hers, and stays
//   active after that neighbour leaves (latched; namu: "연결된 바둑돌이 사라져도 유지"); a selectable enemy (flyers too; no unrevealed 隐匿 one —
//   stoneSelectable) on the trigger area of an activated stone — one already standing there when it activates too
//   (maintainer decision 2026-10-07, W2), looked for by the stone's skill trigger every 3 frames (SkillRuntime.trigSearch;
//   every tick until 2026-12-25) — triggers it and USES IT UP (陷阱师 traps: "踩上去的
//   第一个敌人会触发其效果"; the token has an ON_UNIT_DEAD sound; maintainer report 2026-10-05). A used-up placed stone comes back
//   on its own tile like the mode's redeploys (Battle.redeploy / tokens.js enableRespawn): after its respawnTime, for its
//   DP cost (卫戍协议 in-battle DP: 10, +1/s), once no walking enemy stands there (during S3 on a tile of her range it may
//   come back onto one: 「在攻击范围内手动部署棋子时可部署至敌人所在位置」, maintainer decision 2026-10-07, W10) — and it takes
//   one stone of the stock, as every summon of the mode (confirmed in the official client: a token leaving the field gives
//   its card no count back — Deck.Card.OnRecycle only re-arms the card's respawn timer, Deck.TokenCard.OnRecycle lowers its
//   deployed count —, and the automatic deployment draws a card, Deck.Card.Draw with `freely` false; the stone's prefab is
//   no infinite card). Maintainer decision 2026-11-11: as the client (2026-10-08 – 2026-11-11 a return took no stone,
//   from PRTS 「若召唤物在战斗期间退场，将在满足条件后立即原地再部署1个」 and the maintainer's memory of those DP payments
//   draining a 行商 like 琳琅诗怀雅 off the field — the DP payment stays). The trigger area is the
//   stone's own tile, with S3 equipped (its passive: "棋子的触发和伤害范围扩大") x-1, a radius-2 diamond of 13 tiles (the
//   sktok_wang_3 prefab's SkillTrigger / Selector and PRTS 天下劫 "携带该技能时…x-1"; the table's x-6 cross is in no prefab —
//   owner's decision 2026-10-06: the official diamond)
//   and every enemy in it is hit — a high-ground stone thus catches ground enemies with S3; with S2 only a flyer
//   on its tile triggers it, and the line blast then hits ground enemies too.
// - Stones are hand pieces placed in the prep (any deployable tile, ground or high ground — owner's decision 2026-10-05,
//   tools/build-diy.mjs makes the token position ALL). They stay exactly where they were placed. Every birth of a placed
//   stone brings 铸子's 跟子 — the battle-start deployment too (maintainer decision 2026-10-11: the client's automatic
//   deployment spawns with `spawnManually: true`, the client's AutoChessBattleTrigger._AutoDeploy, and
//   wang_stone1_t_1[trigger] ON_OWNER_BORN has no manual-only filter; 2026-10-07 – 2026-10-11 there was none at the battle
//   start — docs/rules/diy.md 「되돌리기」). A 跟子 counts under no deploy limit.
// - 跟子 (铸子, E1+): PRTS "通过天赋'额外部署的棋子'实为望自身发射的弹道 由此其不具有单位相关的性质（例如占据空位等）" — not a unit: it never counts under the stone deploy limit
//   (maxDeployCount) and occupies no tile; ≤ attack@max_spawn_cnt of them. Tile: one of the 4 neighbours in the client's
//   WangTileSelector order (followerOrder, 2026-10-10): ground first, then an enemy on it, then undeployable, then
//   up > right > down > left in field coordinates (the client's WangTileSelector._GetDirectionPriority — on a
//   mirrored field too: maintainer decision 2026-10-11, the W8 swap of 2026-10-07 reverted; until 2026-10-10 enemy tiles
//   came first, as PRTS words it) — never undeployable
//   high ground; only where no character unit stands and no knocked-out operator lies (downOn, as upstream; user
//   decision 2026-10-07). Several in a row are built one per 4 frames. It needs no stock and is drawn as a stone. It
//   links like a stone (armed 30 frames after the link, as a stone); its damage comes from 望.
// - Stock (手牌): 铸子's cnt (7) every time she is born — the battle start and every return of hers — ≤ maxDeckStackCnt (the
//   client's wang_t_1 = charge_token[refresh], ON_OWNER_BORN RechargeToken with `_refreshRemainingCnt`: Deck.TokenCard.Recharge
//   sets the count to min(cnt, maxDeckStackCnt)). The stones placed in the prep spend none: the battle-start deployment is
//   free (MainGameInBattle._Prebuilt → Deck.SpawnCharacterOrToken with `freely` true; Card.Draw takes a card only when not
//   free). Until 2026-11-11 the stock was the deploy limit − the stones placed (maintainer decision 2026-10-07).
//   S1 / S2: "立即获得两枚棋子", 阻回 while the stock is full (PRTS 备注). S3: gains cnt, the stones above the stock limit
//   go out as 跟子 on tiles of her range (PRTS: "技能开启时自动部署的为第一天赋的跟子"; the client's InstantSpawn order:
//   ground, enemy tiles, undeployable first, otherwise random — followerOrder); a stone of hers deployed in her range
//   during S3 may go on an enemy tile and brings the talent's 跟子 (free) + up to 3 extra 跟子, one ammo each — ≤ 3 ammo a
//   deployment (「第一天赋额外至多部署3枚棋子并消耗等量弹药」: one manual stone = the talent's 1 + S3's ≤ 3 — confirmed in game by
//   the maintainer 2026-10-07, W12); it ends when stopped, out of ammo or out of stones, the ammo left returns as stones.
// - The stock is only what the used-up placed stones come back from: no stone of the hand is ever put on a new tile
//   (maintainer decision 2026-10-11 — the client's only in-battle deployment, AutoChessBattleTrigger.
//   _TryDeployAvailableCharacter, deploys the pieces placed in the prep on their prep tiles). The
//   [ASSUMED] stand-in of 2026-10-06 – 2026-10-11 (S1 / S2 put new stones next to hers, S3 one a second on an enemy tile
//   of her range or an empty one) is gone — docs/rules/diy.md 「되돌리기」.
// - 取势: 停顿 + atk_scale × 望's ATK arts per second for `sluggish` s (independent per trigger, from 望).
//   连星: arts atk_scale × 望's ATK to the enemies within 3 tiles on both sides along the link direction (vertical
//   when linked up / down, horizontal when left / right; once activated a direction stays, PRTS 备注) + slow: independent
//   stacks, each on its own timer, 直接乘算 (their percentages add up in that stage), move speed ≥ 0.1 (addWangSlow; user
//   decision 2026-10-07, W7).
//   料敌机先: per stone on the continuous straight line through the triggering stone, +per_atk_scale damage and
//   per_magic_resist_penetrate_fixed flat RES ignore (≤ max_trigger_cnt); latched per stone at the longest line it
//   has seen (namu: 3 linked, one leaves → the others keep 3).

import { COLS, ROWS, TICK } from '../../../constants.js';
import { lifeTurns } from '../../../projectiles.js';
import { atRootTile, bodyInRange } from '../../../body.js';
import { enemyStealthed } from '../../../targeting.js';
import { DEPLOY_REFUSED_TILES } from '../../../grid.js';
import { talentBb } from '../shared/tier1.js';
import { ownVariant } from '../../tokens.js';
import { powi } from '../../../detmath.js';
/** @import { KitFns, KitFn, KitSpec, KitChess, KitDef, Grid, Bb } from '../shared/tier1.js' */
/** @import { Battle } from '../../../Battle.js' */
/** @import { Unit } from '../../../units.js' */
/** @import { SkillRuntime } from '../../../skills.js' */
/** @import { BuffRec } from '../../bonds/shared.js' */

/** @param {unknown} v */
const num = (v, d = 0) => (typeof v === 'number' && Number.isFinite(v) ? v : d);
/** @param {Unit | null | undefined} u */
const live = (u) => !!u && u.alive && u.deployed && !u.removed && !u.hidden;
/** @param {KitChess} chess @param {KitDef} def */
const selectedSkill = (chess, def) => chess?.skill?.skillId ?? def?.skill?.id ?? null;
/** @param {KitDef} def */
const skillGridOf = (def) => (def?.skill?.rangeGrid?.length ? def.skill.rangeGrid : null);
const ANY = Object.freeze({ canHitFly: true });

const STONE_ID = 'token_10064_wang_stone1';
/**
 * A stone's sounds as it goes off (sfx.kit keys, audio.js kitKeys): its pop — a placed stone's sktok_wang_<n> ON_ABILITY_START
 * (a 跟子 sounds the same file through its projectile_chr_wang_stone<n> bank, but for S2: ON_PROJECTILE_BEHAVIOUR_TRIGGER) —
 * then S2 / S3's impact (S1's impact is its DoT's, every tick: kitHit wang:1, wang_stone1_t[damage_audio]).
 * @param {number} skill 1 | 2 | 3 @param {boolean} follower
 */
const stoneSounds = (skill, follower) => [follower && skill === 2 ? 'wang:2fs' : `wang:${skill}s`, ...(skill === 1 ? [] : [`wang:${skill}`])];
/** Her summon 棋子 (named as upstream's tests import it). */
export const STONE = STONE_ID;
const ORTHO = [[1, 0], [0, 1], [-1, 0], [0, -1]]; // up > right > down > left (row 0 = bottom), field coordinates
/**
 * Tiles no 跟子 may take (local patch 2026-10-06, user: "적 공격 포인트"): the client 跟子 selector has `exceptTileTypes`
 * with tileTypesMask 14. Client enum Torappu.Battle.TileTypesMask ([Flags]): NONE 0, DEFAULT 1, HOLE 2, END 4, START 8,
 * FAKE_HIGHLAND 16 (2026-10-10; until then guessed from the tileTypeDict order) → 14 = HOLE | END | START (the tile key
 * → mask map is BattleMiscDB.GetTileTypesMask over battle_misc tileTypeDict): tile_end / tile_end_cooperate /
 * tile_allygoal, tile_start / tile_start_cooperate / tile_enemygoal, tile_hole [the key list not re-checked against
 * tileTypeDict].
 */
const FOLLOWER_EXCEPT_TILES = new Set(['tile_end', 'tile_end_cooperate', 'tile_allygoal', 'tile_start', 'tile_start_cooperate', 'tile_enemygoal', 'tile_hole']);
/**
 * Nor a tile whose mechanism refuses deployment (grid.js DEPLOY_REFUSED_TILES: 深水区 tile_deepsea), although the grid
 * makes it 「不可部署地块」 ground, the 跟子's first class — maintainer decision 2026-10-08 (report: 跟子 stood in
 * act2 m04's deep water; 「해당 타일은 발판 같은 기물이 있어야 배치가 가능한 특수 타일」, the 特制水上平台 the sim does not model)
 * [not in the client mask 14 above]. Every 跟子 tile goes through followerClass: the talent's, S3's on enemy tiles.
 */
const FOLLOWER_REFUSED_TILES = DEPLOY_REFUSED_TILES;
/** @typedef {{ r: number, c: number, cls: number, foe: boolean, dir?: number }} FollowerCand a 跟子 tile candidate (followerOrder) */
/** @typedef {{ sk: string | null, n: number, foes: Unit[] }} StoneShot what a stone going off hits: her skill, the 料敌机先 count, the enemies (aim) */
/** @typedef {{ v: number, until: number }} WangSlowStack one stack of 连星's slow (addWangSlow `data.list`) */
const WANG_S3_EXTRA = 3; // "第一天赋额外至多部署3枚棋子"
/**
 * Official battle frames (2026-10-10): the client's fixed step is 1/30 s — globalgamemanagers TimeManager
 * 'Fixed Timestep' 0.0333333 (EN client 2026-08; GlobalConsts.TIME_ROUGH_LOGIC_RATE 30) — one sim tick (constants.js TICK).
 * env_043_stone_trigger (WangStoneTriggerManager): a stone / 跟子 linked at frame F arms (its onStoneTriggered →
 * wang_stone_triggered, the trigger condition) once `fixedFrameCnt > F + _tokenStoneExplodeDelay` (`_projectileStoneExplodeDelay`
 * for a 跟子; both 30) — the client's WangStoneTriggerManager._TryTriggerStones / OnTick → _DoStoneExplode; the link shows
 * at once. Queued 跟子 are built one per `_stoneBuildDelay` 4 frames (WangStoneTriggerManager.OnTick buildStoneRequests).
 */
const STONE_ARM_FRAMES = 30, STONE_BUILD_FRAMES = 4;
/**
 * An armed 跟子 looks for an enemy in its first turn and then every `_interval` 0.1 s, 4 turns (projectile_chr_wang_stone1 / 2 / 3's
 * WangStoneHitBehaviour: its timer runs only once triggered, `checkHitWhenTick` — projectiles.js lifeTurns), until it goes off
 * (`_limitedHitTimes` 1 counts the looks that found one). Until 2026-12-11 every frame.
 */
const FOLLOWER_LOOK_FRAMES = lifeTurns(0.1);
/**
 * The buff of an armed placed stone (the client's name): its skill trigger searches without it but casts only with it
 * (sktok_wang_1 / 2 / 3 SkillTrigger: SelectorTriggerWithCertainCondition `_buffKeys` — data `cast.trig.hasBuff`).
 */
const STONE_TRIGGERED = 'wang_stone_triggered';
/**
 * A 跟子 is thrown, not set down (docs/rules/diy.md 「跟子 던지기 지연」, maintainer decision 2026-10-10 「클라 타이밍」): the
 * talent's BuildStone (`skchr_wang_3/SpawnTokenS3/BuildStone`, `…InSkill/BuildStone`, the talent's own) and S3's
 * InstantSpawn are projectile abilities (`projectile_chr_wang_stone3`) with `_preDelay` 0.25 — each 跟子 lands 0.25 s after
 * its request; S3's InstantSpawn takes one tile a cast (`_maxNum` 1) and casts again after its `_cooldown` 0.25. No
 * flight time follows: the projectile moves by AttachToTarget with `_immediatelyReach` 1, set on the tile as it is made
 * (official client, 2026-10-31). The tile is the cast's (`CastOnTileAbility.m_castTiles`, picked at its cast start:
 * `_selectTargetTiming` 0 AT_BEGINING, and OnCastStart creates the throw's `_startEffect` there — official client;
 * 2026-10-31, before that the sim picked it as the 跟子 landed): throwFollower.
 */
const FOLLOWER_PRE_DELAY = 0.25, S3_SPAWN_COOLDOWN = 0.25;

/** @param {Battle} battle @param {Unit} owner */
function stonesOf(battle, owner) {
  return battle.allies(owner.ownerId).filter((a) => a.kind === 'token' && a.defId === STONE_ID && a.ownerUnit === owner && a.alive);
}
/** @param {Unit | null | undefined} s */
const isFollower = (s) => !!s?.mem?.wangFollower;
/** @param {Unit[]} stones @param {number} r @param {number} c */
const stoneAt = (stones, r, c) => stones.find((s) => s.tileR === r && s.tileC === c) || null;
/** Stones on the continuous straight line (row or column) through `s`, the longer one. @param {Unit[]} stones @param {Unit} s */
function lineCount(stones, s) {
  let best = 1;
  for (const [dr, dc] of [[0, 1], [1, 0]]) {
    let n = 1;
    for (const k of [1, -1]) for (let i = 1; stoneAt(stones, s.tileR + dr * i * k, s.tileC + dc * i * k); i++) n++;
    best = Math.max(best, n);
  }
  return best;
}
/** The S3-equipped stone's x-1 trigger / damage area (radius-2 diamond, 13 tiles) as [dr, dc] offsets. */
const DIAMOND2 = Object.freeze([[0, 0], [1, 0], [2, 0], [-1, 0], [-2, 0], [0, 1], [0, 2], [0, -1], [0, -2], [1, 1], [1, -1], [-1, 1], [-1, -1]]);
/** @param {Battle} battle @param {number} r @param {number} c */
const enemiesOnTile = (battle, r, c) => battle.enemies.filter((e) => e.alive && !e.hidden && Math.round(e.y) === r && Math.round(e.x) === c);
/** Walking enemies on a tile: the only ones that block a stone's placement / redeploy (client _excludeOccupiedByWalkEnemy). @param {Battle} battle @param {number} r @param {number} c */
const walkersOnTile = (battle, r, c) => enemiesOnTile(battle, r, c).filter((e) => !e.isFlying);
/**
 * An enemy a stone can select (trigger on, hit): PRTS 作战机制 §AOE伤害判定 "AOE的判定是对攻击范围内的每个可以被选中的敌人进行
 * 判定" and 隐匿 "一般无法被敌方的索敌机制和Buff选择器选中为目标" (Battle.foesInRadius: no untargetable, no unrevealed 隐匿 one);
 * PRTS 望 备注 "棋子的索敌…" — the stones select like any summon (maintainer report 2026-10-05: 은신 enemies took the blast).
 * @param {Unit} e
 */
const stoneSelectable = (e) => e.alive && !e.hidden && !e.s.flags.untargetable && !(e.s.flags.stealth && enemyStealthed(e));
/**
 * The client's 跟子 tile order (WangTileSelector._SortCandidates comparator, ascending keys; 2026-10-10 — it
 * replaced PRTS's enemy-first order): ground before high ground (`!tile.isLowland`), then a tile with an enemy on it (any
 * valid enemy, _CheckContainsEnemies), then an undeployable one (`buildableType != NONE` sorts after), then — the
 * talent's 跟子 only (TALENT), not S3's InstantSpawn (SKILL_3_INSTANT: equal) — the direction from the centre stone
 * (_GetDirectionPriority: row+ 0, col+ 1, row− 2, col− 3 = up > right > down > left). `x` = { cls (followerClass), foe, dir }.
 * @param {FollowerCand} a @param {FollowerCand} b
 */
const followerOrder = (a, b) => (Number(a.cls === 2) - Number(b.cls === 2)) || ((b.foe ? 1 : 0) - (a.foe ? 1 : 0))
  || (Number(a.cls !== 0) - Number(b.cls !== 0)) || ((a.dir ?? 0) - (b.dir ?? 0));
/** @param {Unit | null | undefined} owner */
const wangSkill = (owner) => owner?.skill?.id ?? owner?.def?.skill?.id ?? null;

/** @type {KitFn} */
function wang(bb, chess, def) {
  const sid = selectedSkill(chess, def);
  const t0 = talentBb(chess, 0);
  const followerCap = Math.max(0, num(t0['attack@max_spawn_cnt'], 0));
  // the 棋子 variant of her form / skill / module (a 自选 piece's token variants are keyed by its owner form)
  /** @param {Battle} battle @param {Unit} unit */
  const stoneDef = (battle, unit) => battle.tokenDef(STONE_ID, unit);
  /**
   * deployLimit / deckStack of her stone variant with her module (normalizeToken drops both from `stats`; tokens.js
   * deployLimitOf reads the raw variant the same way). local patch (2026-10-08): the module raises the deploy limit
   * 6 → 7 (uniequip_002_wang `byModule` stats) — the kit used to fall back to 6 always (maintainer's video: 7 stones in the prep).
   * @param {Battle} battle @param {Unit} unit
   */
  const stoneLimits = (battle, unit) => {
    const raw = stoneDef(battle, unit)?.raw;
    // tokens.js ownVariant: her form's variant (`_b` → `_a`) at her potential with her skill / module (the module's `stats` is a full table)
    const vs = ownVariant(raw, unit)?.stats ?? {};
    return { deployLimit: vs.deployLimit ?? raw?.deployLimit ?? raw?.stats?.deployLimit, deckStack: vs.deckStack ?? raw?.stats?.deckStack };
  };
  // stock = the stone cards in her hand, ≤ deckCap ("最多拥有": the client's card counts — wang_s3_charge_token
  // max_cnt / remaining_cnt via AssignTokenCardCntToBB, _stopSpWhenTokenIsFull; local patch 2026-10-06: not field + hand)
  /** @param {Unit} unit */
  const st = (unit) => unit.mem.wang || (unit.mem.wang = { stock: 0, deckCap: 7, fieldCap: 6, prepPlaced: 0 });
  /**
   * 铸子 on her birth (the client's wang_t_1 = charge_token[refresh]: ON_OWNER_BORN RechargeToken `_refreshRemainingCnt` →
   * Deck.TokenCard.Recharge sets the card count to min(cnt, maxDeckStackCnt), whatever was left).
   * @param {Unit} unit
   */
  const refreshStock = (unit) => { const s = st(unit); s.stock = Math.min(s.deckCap, Math.max(0, Math.floor(num(t0.cnt, 0)))); };
  /** @param {Battle} battle @param {Unit} unit */
  const placed = (battle, unit) => stonesOf(battle, unit).filter((s) => !isFollower(s));
  /** @param {Battle} battle @param {Unit} unit */
  const followers = (battle, unit) => stonesOf(battle, unit).filter(isFollower);
  /**
   * A consumed stone comes back on its own tile like any redeploy of the mode (tokens.js enableRespawn /
   * Battle.redeploy): after its respawnTime, paying its DP cost; the tile must be free of units and enemies (trait).
   * She must be on the field (the token card's readyToSpawn: host alive — Deck.TokenCard.get_isHiddenByCardState).
   * Each return takes one stone of the stock (maintainer decision 2026-11-11, as the official client: a token card's count
   * never comes back when its token leaves, and the automatic deployment draws one — Deck.Card.OnRecycle / Card.Draw); with
   * the stock out a used stone waits for S1 / S2 「立即获得两枚棋子」 or S3's charge. 2026-10-08 – 2026-11-11 a return took
   * none (PRTS 卫戍协议 「若召唤物在战斗期间退场，将在满足条件后立即原地再部署1个」).
   * @param {Unit} unit @param {number} r @param {number} c
   */
  const inHerRange = (unit, r, c) => !!(unit.rangeKeySet?.has(r * COLS + c) ?? unit.rangeKeys?.includes(r * COLS + c));
  /**
   * S3 「第一天赋额外至多部署3枚棋子并消耗等量弹药」 (maintainer decision 2026-10-07, W12; confirmed in game by the maintainer the same day): a deployment during S3
   * brings the talent's ordinary single 跟子 for free plus ≤ WANG_S3_EXTRA extra ones, one ammo each — so ≤ 3 ammo a
   * deployment (the first 跟子 built is the free one). Formerly ≤ 4 跟子 and one ammo for every one (client
   * SpawnTokenS3InSkill BuildStone counter `_countEvent 4, _expendPerTrigger 1`, maintainer 2026-10-06); upstream: ≤ 3 in all,
   * every one paid, no free one.
   * @param {number} ammo
   */
  const s3Followers = (ammo) => 1 + Math.min(WANG_S3_EXTRA, ammo);
  /** @param {Unit} unit */
  const s3Running = (unit) => !!unit.skill?.active && unit.skill.id === 'skchr_wang_3';
  /** One S3 ammo for a paid 跟子 just built; the last ammo ends S3. @param {Unit} unit */
  const spendS3 = (unit) => {
    /** @type {SkillRuntime} */ (unit.skill).ammoLeft = st(unit).ammo = Math.max(0, Math.floor(num(/** @type {SkillRuntime} */ (unit.skill).ammoLeft, 0)) - 1);
    if (/** @type {SkillRuntime} */ (unit.skill).ammoLeft <= 0) { /** @type {SkillRuntime} */ (unit.skill).end('ammo'); return true; }
    return false;
  };
  /**
   * A used stone's try in the engine's automatic deployment pass (Battle.awaitRedeploy: the client's
   * AutoChessBattleTrigger._TryDeployAvailableCharacter, one piece of the field per 0.2 s pass, in the board pieces'
   * order — her stones by their tiles, after every operator; 2026-10-11 – this change her stones alone went one per 0.2 s,
   * the earliest used first, beside the operators' redeploys; until 2026-10-11 all those due in a 0.25 s pass at once).
   * True when it came back.
   * @param {Battle} battle @param {Unit} unit @param {Unit} t
   */
  const returnStone = (battle, unit, t) => {
    if (!live(unit) || !t.mem.wangUsed) return false;
    if (battle.time + 1e-9 < t.mem.respawnAt) return false;
    // trait 「陷阱无法放置于敌人已在的格子中」: no return while a walking enemy stands on its tile — except during S3 on a
    // tile of her range: 天下劫 「在攻击范围内手动部署棋子时可部署至敌人所在位置」 (maintainer decision 2026-10-07, W10: the
    // return is her deployment of the stone in the mode, as below)
    const s3 = unit.skill?.active && unit.skill.id === 'skchr_wang_3';
    const s3Here = s3 && inHerRange(unit, t.homeR, t.homeC);
    if (!s3Here && walkersOnTile(battle, t.homeR, t.homeC).length) return false;
    // nor while a placed stone of hers stands there (S3 put one on its tile). A 跟子 there does not hold it: the return
    // is a deployment on that tile, and PRTS 铸子 备注 「跟子所在格进行部署（或进行类似部署的行为）时，该跟子会随之消失」 —
    // the `deploy` hook below removes the 跟子 (maintainer decision 2026-10-09, upstream 5a045731 (b); until then [추정]
    // maintainer decision 2026-10-08: the stone waited for the 跟子 to go off)
    const occupant = stoneAt(stonesOf(battle, unit), t.homeR, t.homeC);
    if (occupant && !isFollower(occupant)) return false;
    if (placed(battle, unit).length >= st(unit).fieldCap) return false; // at the deploy limit nothing more is placed (Deck.TokenCard.readyToSpawn)
    if (st(unit).stock <= 0) return false; // the stock is out: wait for S1 / S2 / S3 to charge it
    if (!battle.redeploy(t, { free: false })) return false;
    st(unit).stock--;
    Object.assign(t.mem, { wangUsed: false, active: false, armAt: 0, line: 0, axes: new Set(), shot: null });
    battle.fx('summon', { x: t.x, y: t.y, id: t.id });
    // every stone birth brings its 跟子 (client wang_stone1_t_1[trigger] ON_OWNER_BORN)
    // local patch (2026-10-06, user: "S3 ammo never drops"): while S3 runs, a used stone coming back IS her deployment
    // of a stone in the mode (the client's only in-battle deployment) — it builds the S3 跟子 around it (s3Followers:
    // the talent's one free + ≤ 3 extra, one ammo each)
    const ammo = s3 ? Math.max(0, Math.floor(num(/** @type {SkillRuntime} */ (unit.skill).ammoLeft, 0))) : 0;
    followAround(battle, unit, t, s3 ? s3Followers(ammo) : 1, s3);
    syncSpLock(battle, unit);
    return true;
  };
  /** 阻回 while the stock is full (S1 / S2). @param {Battle} battle @param {Unit} unit */
  const syncSpLock = (battle, unit) => {
    if (sid === 'skchr_wang_3') return;
    const s = st(unit);
    const full = s.stock >= s.deckCap;
    const has = /** @type {BuffRec[]} */ (unit.buffs).some((b) => b.key === 'wang:stockFull');
    if (full && !has) battle.addBuff(unit, { key: 'wang:stockFull', duration: Infinity, flags: { noSp: true } });
    else if (!full && has) battle.removeBuff(unit, 'wang:stockFull');
  };
  /** A 跟子 on (r, c): a projectile of hers — never under the stone deploy limit, holds no tile. @param {Battle} battle @param {Unit} unit @param {number} r @param {number} c */
  const placeFollower = (battle, unit, r, c, from = 'build') => {
    const tdef = stoneDef(battle, unit);
    if (!tdef) return null;
    const kit = wangStone(tdef.skill?.bb ?? {}, tdef.raw ?? tdef, tdef); // no fromTokens: no placed stone, outside the deploy limit
    kit.follower = true;
    kit.followerFrom = from; // 'build': around a deployed stone (BuildStone) · 'instant': S3's start (InstantSpawn)
    const f = battle.spawnToken(unit, STONE_ID, r, c, { anySource: true, force: true, kit });
    if (!f) return null;
    f.mem.wangFollower = true;
    if (battle.unitAt(r, c) === f) battle._occ[r * COLS + c] = null; // occupies no tile
    // local patch: `follower` — its own effect (render/fxgame.js: projectile_chr_wang_stone* wang_passive_01_buff, and the
    // throw's BuildStone / InstantSpawn `_startEffect` on its tile); `src` her, the thrower
    battle.fx('summon', { x: f.x, y: f.y, id: f.id, follower: true, src: unit.id, k: 'wang:thrown' }); // its ON_PROJECTILE_BORN
    return f;
  };
  /**
   * Her 跟子 in the air: [{ r, c }] — they count toward followerCap and hold their tile for other picks until they land.
   * @param {Unit} unit @returns {{ r: number, c: number }[]}
   */
  const throwsOf = (unit) => (st(unit).throws ||= []);
  /** @param {Battle} battle @param {Unit} unit */
  const flying = (battle, unit) => followers(battle, unit).length + throwsOf(unit).length;
  /** @param {Unit} unit @param {number} r @param {number} c */
  const thrownAt = (unit, r, c) => throwsOf(unit).some((t) => t.r === r && t.c === c);
  /**
   * A 跟子 thrown at (r, c) now (the cast start: fx 'wangThrow', the render's falling stone), landing FOLLOWER_PRE_DELAY
   * later (`_finishStartEffectsOnCastOnTile`) as placeFollower; `land(f)` gets the 跟子, or null when she left the field or
   * the tile can no longer take one (a stone came back there, an operator was deployed on it). Official client
   * (2026-10-31): the cast (DoCastOnTargets on the `m_castTiles` tiles) runs WangVisualStoneMarkAbility
   * .CreateProjectileOnTile, which makes the projectile only when WangStoneTriggerManager.TryMarkVisualStone marks the
   * tile — no stone or 跟子 marked there (CheckStoneMarkable) and no character on it (Tile.GetCharacter) — and otherwise
   * runs `_actionsOnMarkFailed` (empty for both of hers).
   * @param {Battle} battle @param {Unit} unit @param {number} r @param {number} c @param {string} from @param {((f: Unit | null) => void) | null} [land]
   */
  const throwFollower = (battle, unit, r, c, from, land = null) => {
    const seq = unit.deploySeq, t = { r, c };
    throwsOf(unit).push(t);
    battle.fx('wangThrow', { x: c, y: r, id: unit.id, r, c });
    battle.after(FOLLOWER_PRE_DELAY, () => {
      const list = throwsOf(unit), i = list.indexOf(t);
      if (i >= 0) list.splice(i, 1);
      const ok = unit.deploySeq === seq && live(unit) && followerClass(battle, r, c, stonesOf(battle, unit)) != null;
      const f = ok ? placeFollower(battle, unit, r, c, from) : null;
      land?.(f);
    }, { owner: unit });
  };
  /** Follower tile class (PRTS 备注): 0 undeployable ground, 1 deployable ground, 2 deployable high ground, null = none. @param {Battle} battle @param {number} r @param {number} c @param {Unit[]} stones @param {Unit | null} [unit] */
  const followerClass = (battle, r, c, stones, unit = null) => {
    if (!battle.grid.inRect(r, c) || stoneAt(stones, r, c) || battle.grid.isObstacle(r, c)) return null;
    if (unit && thrownAt(unit, r, c)) return null; // another 跟子 of hers is falling there
    if (battle.downOn(r, c)) return null; // a knocked-out operator lies there (maintainer decision 2026-10-07, as upstream's downOn)
    const occ = battle.unitAt(r, c);
    if (occ && !isFollower(occ)) return null; // no character unit
    const t = battle.grid.tile(r, c);
    if (FOLLOWER_EXCEPT_TILES.has(t.key) || FOLLOWER_REFUSED_TILES.has(t.key) || t.special === 'start' || t.special === 'end') return null; // local patch
    if (t.build === 'NONE') return t.pass === 'ALL' && t.height === 'LOW' ? 0 : null;
    return t.height === 'LOW' ? 1 : 2;
  };
  /**
   * One 铸子 跟子 next to the tile (r0, c0) — the client's BuildStone selector (`_maxNum` 1) with WangTileSelector TALENT:
   * the 4 neighbours a 跟子 may take (followerClass), the best by followerOrder when there is more than one. Ties are
   * impossible (the direction key differs). The direction is the field's up / col+ / down / col− on a mirrored field too
   * (maintainer decision 2026-10-11): the client mirrors only the positions of the right player's pieces on a boss map
   * (the client's AutoChessMapAreaManager.ConvertChessPositionInfoToRightMap: col' = 2·boundary − col), not
   * the map, and _GetDirectionPriority compares grid offsets. 2026-10-07 – 2026-10-11 (W8) a mirrored
   * field swapped col+ and col− (ORTHO_MIRRORED) — docs/rules/diy.md 「되돌리기」.
   * @param {Battle} battle @param {Unit} unit @param {number} r0 @param {number} c0 @param {(f: Unit | null) => void} land
   */
  const buildOne = (battle, unit, r0, c0, land) => {
    if (flying(battle, unit) >= followerCap) return false;
    const stones = stonesOf(battle, unit);
    /** @type {FollowerCand[]} */
    const cand = [];
    ORTHO.forEach(([dr, dc], dir) => {
      const r = r0 + dr, c = c0 + dc;
      const cls = followerClass(battle, r, c, stones, unit);
      if (cls != null) cand.push({ r, c, cls, foe: enemiesOnTile(battle, r, c).length > 0, dir });
    });
    if (cand.length > 1) cand.sort(followerOrder);
    if (!cand.length) return false;
    throwFollower(battle, unit, cand[0].r, cand[0].c, 'build', land);
    return true;
  };
  /**
   * 铸子 跟子 around `s`: `n` of them, the first thrown at the stone's birth and landing FOLLOWER_PRE_DELAY later (BuildStone
   * `_preDelay` 0.25; until 2026-10-10 evening it landed at the birth), then one cast per STONE_BUILD_FRAMES (the client queues
   * them — WangStoneTriggerManager buildStoneRequests, `_stoneBuildDelay` 4; 2026-10-10, until then all at once). Each picks
   * its tile as it is thrown (throwFollower; until 2026-10-31 as it landed). `s3`: the S3 deployment's — the first is the talent's (free), every
   * later one built takes one ammo (spendS3; the last ammo ends S3). A build finding no tile is skipped (the client counts
   * the request down either way). While builds are pending S3 does not end for want of stones (the client's
   * WangS3CastSkillWithLimitTimes: hand 0 and `!hasRemainingBuildCnt`).
   * @param {Battle} battle @param {Unit} unit @param {Unit} s
   */
  const followAround = (battle, unit, s, n = 1, s3 = false) => {
    if (!(n > 0)) return;
    const w = st(unit), seq = unit.deploySeq, r0 = s.tileR, c0 = s.tileC;
    let i = 0, open = true;
    w.building = (w.building || 0) + 1;
    const done = () => {
      if (!open) return;
      open = false;
      w.building = Math.max(0, (w.building || 0) - 1);
      if (s3 && s3Running(unit) && w.stock <= 0 && !w.building) /** @type {SkillRuntime} */ (unit.skill).end('stones');
    };
    const step = () => {
      if (unit.deploySeq !== seq || !live(unit)) { done(); return; }
      const paid = s3 && i > 0;
      if (paid && !s3Running(unit)) { done(); return; }
      const last = ++i >= n;
      // the ammo is paid as it lands (the last ammo ends S3); the build stays pending until the last one is down
      const land = (/** @type {Unit | null} */ f) => { if ((f && paid && spendS3(unit)) || last) done(); };
      if (!buildOne(battle, unit, r0, c0, land) && last) { done(); return; }
      if (!last) battle.after(STONE_BUILD_FRAMES * TICK, step, { owner: unit });
    };
    step();
  };
  /** "获得N枚棋子" (ChargeToken): charge = min(deckCap − hand, n) cards; returns the count above it. @param {Unit} unit @param {number} n */
  const addOwned = (unit, n) => {
    const s = st(unit);
    const add = Math.max(0, Math.min(n, s.deckCap - s.stock));
    s.stock += add;
    return n - add;
  };
  /** S1 / S2 「立即获得两枚棋子」: cards in her hand only — no stone goes on a new tile (maintainer decision 2026-10-11). @param {Battle} battle @param {Unit} unit @param {number} n */
  const gain = (battle, unit, n) => {
    addOwned(unit, n);
    syncSpLock(battle, unit);
  };
  return {
    skills: {
      // AUTO, no attack of their own: "立即获得两枚棋子" as soon as the SP is full (阻回 while the stock is full); the stones
      // come with the buff ability's spell (trigger_charge_token), a frame after the cast — skills.js _instantStrike
      skchr_wang_1: { kind: 'instant', onStrike({ battle, unit }) { gain(battle, unit, Math.max(1, num(bb.cnt, 2))); } },
      skchr_wang_2: { kind: 'instant', onStrike({ battle, unit }) { gain(battle, unit, Math.max(1, num(bb.cnt, 2))); } },
      skchr_wang_3: {
        kind: 'ammo', ammo: Math.max(1, num(bb.trigger_time, 20)),
        targeting: { rangeGrid: skillGridOf(def), showOwnRange: true },
        attack: { noAttack: true },
        onStart({ battle, unit }) {
          const s = st(unit);
          const seq = unit.deploySeq;
          const running = () => unit.deploySeq === seq && unit.skill?.active && unit.skill.id === 'skchr_wang_3';
          s.ammo = /** @type {SkillRuntime} */ (unit.skill).ammoLeft; // mirrored: SkillRuntime.end zeroes ammoLeft before onEnd (the refund needs it)
          // no stone placed in the prep at all: nothing is charged or placed and the skill never ends (user's observation
          // of the real game, 2026-10-06 — no deployment ever spends ammo or stones)
          if (!s.prepPlaced) return;
          // client: ChargeToken (min(max − remaining, cnt) cards), then InstantSpawn of the rest as 跟子, ≤ max_spawn_cnt
          // alive, on tiles of her range, no adjacency. Tile order (2026-10-10, the client's WangTileSelector
          // SKILL_3_INSTANT `_DoFilter`): the candidates (_FilterWangNormal ≈ followerClass) shuffled with the battle rng,
          // then — only when there are more than it places — sorted by followerOrder without the direction key: ground
          // first, then enemy tiles, then undeployable ones; equal tiles stay in the shuffled order, i.e. at random.
          // Until 2026-10-10: enemy tiles first, the enemy closest to its goal first (goalFirst, maintainer decision 2026-10-06
          // [추정]) — no such order in the client. [ASSUMED] all at once: the client's InstantSpawn (`_preDelay` /
          // `_cooldown` 0.25, one tile a cast) may spread them out — not traced. Since 2026-10-10 evening (maintainer
          // decision 「클라 타이밍」): one a cast — the first cast at the start, landing FOLLOWER_PRE_DELAY later, then one cast per
          // S3_SPAWN_COOLDOWN — each cast drawing its tile anew (`_maxNum` 1) as it is thrown (throwFollower; until 2026-10-31
          // as it landed).
          let over = addOwned(unit, Math.max(1, num(bb.cnt, 8)));
          const instant = () => {
            if (!running() || over <= 0 || flying(battle, unit) >= followerCap) return false;
            const stones0 = stonesOf(battle, unit);
            const cand = [];
            for (const k of unit.rangeKeys || []) {
              const r = Math.floor(k / COLS), c = k % COLS, cls = followerClass(battle, r, c, stones0, unit);
              if (cls != null) cand.push({ r, c, cls, foe: enemiesOnTile(battle, r, c).length > 0 });
            }
            if (!cand.length) return false;
            battle.rng.shuffle(cand);
            if (cand.length > 1) cand.sort(followerOrder);
            throwFollower(battle, unit, cand[0].r, cand[0].c, 'instant');
            return --over > 0;
          };
          const cast = () => { if (instant()) battle.after(S3_SPAWN_COOLDOWN, cast, { owner: unit }); };
          cast();
          // no stone of the hand goes on a new tile (maintainer decision 2026-10-11, the client's AutoChessBattleTrigger.
          // _TryDeployAvailableCharacter: the prep pieces only): her deployments during S3 are the used stones coming back
          // (returnStone — on an enemy tile of her range too, with the S3 跟子 for ammo). It ends when stopped, out of
          // ammo, or out of stones with no 跟子 build pending (followAround — the client's WangS3CastSkillWithLimitTimes).
        },
        onEnd({ unit }) {
          // the ammo left returns as stones (ammoLeft is already 0 here: the mirrored count)
          const s = st(unit);
          addOwned(unit, Math.max(0, Math.floor(num(s.ammo, 0))));
          s.ammo = 0;
        },
      },
    },
    talents: [
      { install(battle, unit) { // 铸子: the stock at the battle start; a 跟子 with every placed stone's birth
        // her placed 棋子 (hand pieces from the prep) run the stone kit: set up here, before the battle starts (formerly
        // content/index.js resolved kits/diy.js tokenKits; upstream's op-wang.js does the same as this)
        for (const t of battle.allyUnits) {
          if (t.kind !== 'token' || t.defId !== STONE_ID || t.ownerUnit !== unit || t.alive || t.deployed) continue;
          if (t.kit) battle.offOwner(t);
          battle._setupUnit(t, placedStoneKit(t.def));
        }
        battle.on('battleStart', () => {
          const ss = stoneLimits(battle, unit);
          const s = st(unit);
          s.deckCap = Math.max(1, num(ss.deckStack, 7));
          s.fieldCap = Math.max(1, num(ss.deployLimit, 6));
          // the stones placed in the prep stand (a free deployment); her birth fills the stock (refreshStock)
          s.prepPlaced = placed(battle, unit).length;
          refreshStock(unit);
          syncSpLock(battle, unit);
        }, { owner: unit });
        // 望 leaves the field (retreat / knock-out): every stone and 跟子 of hers dies (client die_to_kill_token,
        // ON_OWNER_FINISH → KillTokens). [ASSUMED] the placed stones are cards again and come back on their tiles,
        // for DP, once she stands again (returnStone waits for her)
        battle.on('death', (ctx) => {
          if (ctx.unit !== unit) return;
          for (const t of stonesOf(battle, unit)) {
            if (!isFollower(t)) t.mem.wangUsed = true;   // (it leaves as every summon does: content/tokens.js installOwnerExit)
            else battle.retreat(t, { reason: 'expired', permanent: true, dying: false });   // (a 跟子 is a projectile in the client)
          }
        }, { owner: unit });
        // PRTS 铸子 备注 「跟子所在格进行部署（或进行类似部署的行为）时，该跟子会随之消失」: any ally deploying on the tile of a
        // 跟子 of hers — a placed stone coming back, a later piece of the battle-start deployment, an operator's redeploy or
        // move — removes it (maintainer decision 2026-10-09, upstream 5a045731 (b); the client's StoneTriggerMap.UpdateStoneMap
        // on every born unit)
        battle.on('deploy', (ctx) => {
          const a = ctx.unit;
          if (!a || a.side !== 'ally' || isFollower(a)) return;
          if (a === unit && !ctx.initial && !ctx.move) { refreshStock(unit); syncSpLock(battle, unit); } // her return: 铸子 again (ON_OWNER_BORN)
          for (const f of followers(battle, unit)) {
            if (f !== a && f.tileR === a.tileR && f.tileC === a.tileC) battle.retreat(f, { reason: 'expired', permanent: true, dying: false });
          }
          // the battle-start deployment of a placed stone is a birth like any other: its 跟子 (maintainer decision
          // 2026-10-11 — the client's automatic deployment spawns with `spawnManually: true`, AutoChessBattleTrigger.
          // _AutoDeploy; until then [decision 2026-10-07] none at the battle start). The returns build
          // theirs in returnStone.
          if (ctx.initial && a.kind === 'token' && a.defId === STONE_ID && a.ownerUnit === unit) followAround(battle, unit, a, 1);
        }, { owner: unit, priority: 50 });
        // a placed stone used up by its trigger waits for its redeploy (a 跟子 — a projectile — is simply gone)
        battle.on('death', (ctx) => {
          const t = ctx.unit;
          if (!t || t.kind !== 'token' || t.defId !== STONE_ID || t.ownerUnit !== unit || isFollower(t) || !t.mem.wangUsed || battle.finished) return;
          t.removed = false;
          t.mem.respawnAt = battle.time + Math.max(0, num(t.base.respawnTime, 2));
          battle.awaitRedeploy(t, (b) => returnStone(b, unit, t));
        }, { owner: unit, priority: -10 });
      } },
    ],
  };
}

/** 棋子 / 跟子: a trap — untargetable, no damage taken, no attack; triggers when an enemy enters its area while activated. @param {Bb} bb @param {unknown} raw @param {unknown} def */
function wangStone(bb, raw, def) {
  /** @type {KitSpec} */
  const kit = {
    skill: {
      kind: 'passive',
      onTick({ battle, unit, skill }) {
        const owner = unit.ownerUnit;
        if (!unit.alive || !owner) return;
        const stones = stonesOf(battle, owner);
        const links = ORTHO.filter(([dr, dc]) => stoneAt(stones, unit.tileR + dr, unit.tileC + dc));
        // 连星: a link direction, once seen, stays activated (PRTS 备注)
        const axes = unit.mem.axes || (unit.mem.axes = new Set());
        const nAxes = axes.size;
        for (const [dr] of links) axes.add(dr ? 'v' : 'h');
        // link fx (official ON_CUSTOM_TRIGGER wang_stone1_line_up): on activation and on each new link direction
        if (axes.size > nAxes) battle.fx('wangLink', { x: unit.x, y: unit.y, id: unit.id, axes: [...axes], first: !unit.mem.active, follower: isFollower(unit), ...(!unit.mem.active ? { k: 'wang:link' } : {}) });
        // 激活 and 料敌机先 stacks are latched (PRTS / namu): once linked a stone stays active, and keeps the longest
        // straight line it has seen (≤ max_trigger_cnt) after a linked stone leaves. It arms (may trigger) only
        // STONE_ARM_FRAMES after the link, on the frame after that (the client's `fixedFrameCnt > finishFrame`; local
        // patch 2026-10-10 — it armed at once before); the link and its line stack count at once
        if (links.length) {
          if (!unit.mem.active) unit.mem.armAt = battle.time + (STONE_ARM_FRAMES + 1) * TICK - 1e-9;
          unit.mem.active = true;
          unit.mem.line = Math.max(unit.mem.line ?? 0, lineCount(stones, unit));
        }
        const armed = !!unit.mem.active && battle.time >= unit.mem.armAt;
        if (!isFollower(unit)) { placedTick(battle, unit, owner, skill, stones, armed, axes); return; }
        if (!armed) return;
        if ((unit.mem.looks = (unit.mem.looks ?? 0) + 1) % FOLLOWER_LOOK_FRAMES !== 1) return;
        const wide = wangSkill(owner) === 'skchr_wang_3'; // S3 equipped: x-1 trigger / damage area
        // presence (maintainer decision 2026-10-07, W2): an armed 跟子 goes off whenever a selectable enemy IS on its trigger
        // area as it looks — one already standing there when it activates too, not only one entering it
        for (const e of battle.enemies) {
          if (!stoneSelectable(e)) continue;
          // the enemy's root tile (client _checkTargetRootTile) — but S3's, the enemy's collider on its area (body.js bodyInRange)
          const on = wide ? inArea(e, unit) : atRootTile(e, unit.tileR, unit.tileC);
          if (!on) continue;
          burst(battle, unit, owner, aim(battle, unit, owner, stones, e, axes));
          useUp(battle, unit);
          return;
        }
      },
    },
    trait: { noAttack: true },
    install(battle, unit) {
      // persistent + allowDead: the kit installs before the deployment (the unit is not alive yet — a plain buff was
      // refused, so stones were attacked and took damage)
      battle.addBuff(unit, { key: 'wang:stone', duration: Infinity, persist: true, allowDead: true, flags: { untargetable: true, invulnerable: true } });
    },
  };
  return kit;

  /**
   * A trap is used up by its trigger (陷阱师 traps: "踩上去的第一个敌人会触发其效果"; the stone has an ON_UNIT_DEAD sound) — its
   * fx carries `consumed` so the client plays no knock-out sound.
   * @param {Battle} battle @param {Unit} unit
   */
  function useUp(battle, unit) {
    unit.mem.wangUsed = true;
    battle.retreat(unit, { reason: 'expired', permanent: true, dying: false });
  }

  /**
   * A placed stone's tick: its skill sktok_wang_<n> is an AUTO CastSkill (SP cost 0) cast by its prefab's trigger alone —
   * a search every 3 frames from its birth, armed or not (SkillRuntime.trigSearch), that casts it when it finds an enemy
   * and the stone holds STONE_TRIGGERED: the first by the selector's order (trigTarget: `_postFilter` 4, the taunt, then
   * the nearest to its goal), on the stone's own tile by its root tile, S3's on the x-1 area by its collider. The cast's
   * spell comes a frame after it (an ability without a clip still waits one, docs/rules/sim.md 「주문은 시전 한 프레임 뒤부터」)
   * and its end withdraws the stone (ON_SPELL_END → Withdraw) — S2's spell only casts the line's own ability
   * (ExplodeRow / Col / Cross), which takes its targets then and strikes a frame later still. S1 / S3 take theirs at the
   * cast. With all of them gone at the strike S1's ability ends there (no `_allowNoTarget`: `cast.noT`) and the stone
   * stays, to be cast again; S2 and S3 go on and are used up. Official client (2026-12-25): the three prefabs.
   * @param {Battle} battle @param {Unit} unit @param {Unit} owner @param {SkillRuntime} skill @param {Unit[]} stones
   * @param {boolean} armed @param {Set<string>} axes
   */
  function placedTick(battle, unit, owner, skill, stones, armed, axes) {
    /** @type {{ shot: StoneShot | null, target: Unit } | null | undefined} */
    const cast = unit.mem.shot;
    if (cast && !cast.shot) { cast.shot = aim(battle, unit, owner, stones, cast.target, axes); return; }
    if (cast?.shot) {
      unit.mem.shot = null;
      if (!skill.cast?.noT && !cast.shot.foes.some((v) => v.alive)) return;
      burst(battle, unit, owner, cast.shot);
      useUp(battle, unit);
      return;
    }
    if (armed && !unit.findBuff(STONE_TRIGGERED)) battle.addBuff(unit, { key: STONE_TRIGGERED, duration: Infinity });
    const target = skill.trigSearch() && skill.cast?.trig ? skill.trigTarget(skill.cast.trig) : null;
    if (!target) return;
    unit.mem.shot = { target, shot: wangSkill(owner) === 'skchr_wang_2' ? null : aim(battle, unit, owner, stones, target, axes) };
  }

  /**
   * The enemies a stone's blast selects on tiles (dr, dc) around it: Battle.enemiesInKeys with canTargetEnemy — the
   * engine's selection (no 隐匿 unless revealed, no untargetable; 沉睡 is 无敌 anyway), flyers included, an enemy whose
   * 0.1 collider overlaps one of the tiles, a huge enemy's body on any of them (checklist: never loop battle.enemies to
   * deal damage; review 2026-10-06). Collider, not the position's tile (upstream keeps the tile): maintainer decision
   * 2026-10-17 [ASSUMED: no client check of the blast].
   * @param {Battle} battle @param {Unit} unit @param {Grid} offsets
   */
  function blastFoes(battle, unit, offsets) {
    const keys = [];
    for (const [dr, dc] of offsets) {
      const r = unit.tileR + dr, c = unit.tileC + dc;
      if (battle.grid.inRect(r, c)) keys.push(r * COLS + c);
    }
    return battle.enemiesInKeys(keys, unit, ANY);
  }
  /** The enemy's collider overlaps the stone's S3 diamond (bodyInRange; off-grid tiles dropped). @param {Unit} e @param {Unit} unit */
  function inArea(e, unit) {
    const keys = [];
    for (const [dr, dc] of DIAMOND2) {
      const r = unit.tileR + dr, c = unit.tileC + dc;
      if (r >= 0 && r < ROWS && c >= 0 && c < COLS) keys.push(r * COLS + c);
    }
    return bodyInRange(e, keys);
  }

  /**
   * What a stone / 跟子 going off on `e` hits — `foes`: S1 `e`, S2 the enemies of its lines, S3 those of its area — with its
   * 料敌机先 count `n`, taken now; its trigger / explosion fx goes out.
   * @param {Battle} battle @param {Unit} unit @param {Unit} owner @param {Unit[]} stones @param {Unit} e @param {Set<string>} axes
   * @returns {StoneShot}
   */
  function aim(battle, unit, owner, stones, e, axes) {
    const tal = talentBb(owner.def?.raw ?? owner.def, 1);
    const n = Math.min(num(tal['attack@max_trigger_cnt'], 3), unit.mem.line ?? lineCount(stones, unit));
    const sk = wangSkill(owner), wide = sk === 'skchr_wang_3';
    // trigger / explosion fx: `skill` 1 | 2 | 3 = the effect of the stone (3 = S3 equipped, x-1 diamond), `axes` the
    // activated link directions (S2 line blast), `follower` = a 跟子; the stone is used up right after (`consumed`)
    battle.fx('zone', { x: unit.x, y: unit.y, id: unit.id, r: wide ? 2.5 : 0.6, dur: 0.6, consumed: true, token: STONE_ID,
      skill: wide ? 3 : sk === 'skchr_wang_2' ? 2 : 1, axes: [...axes], line: n, target: e.id, follower: isFollower(unit),
      k: stoneSounds(wide ? 3 : sk === 'skchr_wang_2' ? 2 : 1, isFollower(unit)) });
    if (wide) return { sk, n, foes: blastFoes(battle, unit, DIAMOND2) };
    if (sk !== 'skchr_wang_2') return { sk, n, foes: [e] };
    // 连星: the enemies within 3 tiles on both sides along each activated link direction
    const span = Math.max(1, Math.floor(num(bb.tile_count, 6) / 2));
    /** @type {Set<Unit>} */
    const hit = new Set();
    for (const axis of axes) {
      const line = [];
      for (let d = -span; d <= span; d++) line.push(axis === 'h' ? [0, d] : [d, 0]);
      for (const v of blastFoes(battle, unit, line)) hit.add(v);
    }
    return { sk, n, foes: [...hit] };
  }

  /** The strike of a stone / 跟子 on the enemies of its aim still alive. @param {Battle} battle @param {Unit} unit @param {Unit} owner @param {StoneShot} shot */
  function burst(battle, unit, owner, { sk, n, foes }) {
    const tal = talentBb(owner.def?.raw ?? owner.def, 1);
    const mul = 1 + num(tal['attack@per_atk_scale'], 0.1) * n;
    const resFlat = num(tal['attack@per_magic_resist_penetrate_fixed'], 9) * n;
    const atk = owner.s?.atk ?? unit.s.atk;
    const src = isFollower(unit) ? owner : unit; // a 跟子's damage comes from 望 (PRTS 备注)
    if (sk === 'skchr_wang_3') {
      for (const v of foes) {
        if (!v.alive) continue;
        battle.dealDamage(src, v, { amount: atk * num(bb.atk_scale, 3.2) * mul, type: 'arts', resIgnoreFlat: resFlat, isSkill: true, canDodge: false, tags: ['summon', 'trap'], k: [] });
        // its effect moment, owned by 望 whoever deals it: the `_extraActions` buff wang_stone3_t[damage]'s own effect
        // (`overrideEffectKey` doroth_bomb_hit) on each enemy it hits — the buff's, so on a cancelled hit too (render/fx/kitofficial.js hit)
        battle.hitFx(v, 'wang_stone3_t[damage]', owner, undefined, true);
      }
      return;
    }
    if (sk === 'skchr_wang_2') {
      for (const v of foes) {
        if (!v.alive) continue;
        // (the slow is the buff wang_stone2_t[damage] itself, whose ON_BUFF_START deals the damage)
        addWangSlow(battle, owner, v, -Math.abs(num(bb.move_speed, -0.4)), num(bb.duration, 6));
        battle.dealDamage(src, v, { amount: atk * num(bb.atk_scale, 4.8) * mul, type: 'arts', resIgnoreFlat: resFlat, isSkill: true, canDodge: false, tags: ['summon', 'trap'], k: [] });
      }
      return;
    }
    // 取势 (default): 停顿 + atk_scale × 望's ATK arts per second for `sluggish` s (independent stacks per trigger)
    const e = foes[0];
    const dur = num(bb.sluggish, 6.5), scale = num(bb.atk_scale, 1.2);
    battle.applyStatus(e, 'sluggish', { duration: dur, source: owner });
    // PRTS S1 备注: "由望依自身属性预计算伤害后、以无来源的形式施加给目标" — 无来源 (望 keeps the credit) for a stone's DoT; a
    // 跟子's damage keeps 望 as its source (client: the 跟子 is her projectile)
    // local patch (maintainer report 2026-10-07): every tick sounds — the client's wang_stone1_t[damage_audio] child buff
    // (triggerInterval 1, first at once) plays p_imp_stwctp_d on each trigger; `kitHit` is the sound-only fx (audio.js)
    const tick = (/** @type {Unit} */ t) => {
      battle.fx('kitHit', { x: t.x, y: t.y, id: owner.id, k: 'wang:1' });
      battle.dealDamage(owner, t, { amount: atk * scale * mul, type: 'arts', resIgnoreFlat: resFlat, canDodge: false, ignoreSelect: true, sourceless: !isFollower(unit), tags: ['dot', 'trap'] });
    };
    // client buff: triggerInterval 1.0, waitFirstTriggerInterval false, lifetime 6.5 s → ticks at 0, 1, … 6 (7 in all)
    tick(e);
    if (e.alive) battle.addBuff(e, { key: 'wang:dot', refresh: 'independent', duration: dur, interval: 1, source: owner, visible: true, onTick: ({ unit: t }) => tick(t) });
  }
}

const WANG_SLOW_KEY = 'wang:slow';
/** 连星's move speed floor (PRTS S2 备注 「移动速度存在0.1数值下限」; PRTS 数值范围 移动速度 min 0.1). */
const WANG_SLOW_FLOOR = 0.1;
/**
 * 连星's slow (maintainer decision 2026-10-07, W7): client BT wang_stone2_s — MOVE_SPEED `MULTIPLIER` with `disableOverride`
 * (every trigger its own modifier) — and PRTS S2 备注 「移动速度降低为直接乘算，可无限叠加，每层独立计时（但移动速度存在0.1数值
 * 下限）」: every application is its own stack with its own timer, none replaces another. 直接乘算 = PRTS 属性基本公式's
 * (1 + D_t) stage, whose percentages add up (「除最终乘算为变化数值之间相乘外，其余均为相加」; research/battle-mechanics-reference.md):
 * the stage is max(0, 1 + Σ move_speed), e.g. 0.6 / 0.2 / 0 for 1 / 2 / 3 stacks of −0.4 — upstream's addSlow model. The
 * floor: the enemy's move speed never drops under 0.1 through it (the stage is raised to 0.1 ÷ the speed the other effects
 * leave; nothing to raise when they stop it outright). One buff per enemy holds the stacks (`data.list`); shown as 'slow'.
 * Exported for the tests.
 * @param {Battle} battle @param {Unit} src @param {Unit} e @param {number} value @param {number} duration
 */
export function addWangSlow(battle, src, e, value, duration) {
  if (!e?.alive || !(duration > 0) || !value) return null;
  /** @param {Unit} unit @param {BuffRec} b */
  const refresh = (unit, b) => {
    const now = battle.time;
    b.data.list = b.data.list.filter((/** @type {WangSlowStack} */ x) => x.until > now + 1e-9);
    if (!b.data.list.length) { battle.removeBuff(unit, b); return; }
    const stage = Math.max(0, 1 + b.data.list.reduce((/** @type {number} */ a, /** @type {WangSlowStack} */ x) => a + x.v, 0));
    // the speed the other effects leave: (base + Σ moveFlat) × Π moveMul of the other buffs
    let flat = num(unit.base.moveSpeed, 0), mul = 1;
    for (const o of /** @type {BuffRec[]} */ (unit.buffs)) {
      if (o === b || !o.mods) continue;
      if (typeof o.mods.moveFlat === 'number') flat += o.mods.moveFlat * o.stacks;
      if (typeof o.mods.moveMul === 'number') mul *= powi(o.mods.moveMul, o.stacks);
    }
    const others = flat * mul;
    const m = others > 1e-9 ? Math.max(stage, Math.min(1, WANG_SLOW_FLOOR / others)) : stage;
    if (b.mods?.moveMul !== m) { b.mods = { moveMul: m }; unit.markDirty(); }
  };
  /** @type {BuffRec | null | undefined} */
  let b = /** @type {BuffRec[]} */ (e.buffs).find((x) => x.key === WANG_SLOW_KEY);
  if (!b) {
    b = battle.addBuff(e, { key: WANG_SLOW_KEY, status: 'slow', source: src, tags: ['skill'], data: { list: [] }, mods: { moveMul: 1 },
      onTick: ({ unit, buff }) => refresh(unit, buff) });
  }
  if (!b) return null;
  b.data.list.push({ v: value, until: battle.time + duration });
  refresh(e, b);
  return b;
}

/** The kit of a placed 棋子 (a hand piece; not a 跟子), marked `fromTokens`; it alone counts under the stone deploy limit. @param {{ skill?: { bb?: Bb } | null, raw?: unknown } | null | undefined} tdef */
function placedStoneKit(tdef) {
  const k = wangStone(tdef?.skill?.bb ?? {}, tdef?.raw ?? tdef ?? {}, tdef ?? null);
  k.fromTokens = true;
  return k;
}

/** @type {KitFns} */
export default {
  char_2027_wang: (bb, chess, def) => wang(bb, chess, def),
};
