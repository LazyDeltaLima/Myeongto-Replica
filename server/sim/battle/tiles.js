// server/sim/battle/tiles.js — Battle methods: field tiles: obstacles, relocation and 【移动】, knocked-out operators'
// bodies (isDown, downOn, restTile), the pieces' board positions (moveBoardPos) and the tiles no automatic placement may
// take, tactical points and the enemies' ground paths.
// Installed on Battle.prototype by server/sim/Battle.js (a method container: never instantiated; `this` is the battle).

/** @import { Battle } from '../Battle.js' */
/** @import { Unit } from '../units.js' */
/** @typedef {NonNullable<ReturnType<typeof import('../simdata.js').normalizeRoute>>} RouteSpec */
import { ROWS, COLS, DOWN_STATE } from '../constants.js';
import { localOrder, localBefore } from '../dir.js';
import { soundsOf } from '../damage.js';

export class BattleTiles {
  /**
   * Toggle a ground obstacle (enemies re-read their flow field). `kind` 'block' (default, impassable) | 'crate'.
   * @param {number} r @param {number} c @param {boolean} on @param {string} [kind]
   * @this {Battle}
   */
  setObstacle(r, c, on, kind = 'block') { this.grid.setObstacle(r, c, on, kind); }

  /**
   * Move an ally to another tile (keeps state); never onto a living unit or a knocked-out operator (downOn).
   * @param {Unit} unit @param {number} r @param {number} c
   * @this {Battle}
   */
  relocate(unit, r, c) {
    // only a living, deployed ally moves, and only onto an integer tile of this field (a dead unit left in _occ
    // would later "block" from a tile it no longer stands on once it redeploys at home)
    if (!unit || unit.side !== 'ally' || !unit.alive || !unit.deployed) return false;
    if (!Number.isInteger(r) || !Number.isInteger(c) || !this.grid.inRect(r, c)) return false;
    const k = r * COLS + c;
    const fly = unit.motion === 'FLY', free = fly || !!unit.walks; // a flying or walking ally holds no tile (_deploy)
    if (!free && this._occ[k] && this._occ[k] !== unit && this._occ[k].alive) return false;
    if (!free && this.downOn(r, c)) return false;
    const ok = unit.tileR * COLS + unit.tileC;
    if (this._occ[ok] === unit) this._occ[ok] = null;
    this.releaseBlocked(unit);
    if (unit.obstacle) this.grid.setObstacle(unit.tileR, unit.tileC, false, unit.obstacleKind);
    unit.tileR = r; unit.tileC = c; unit.x = c; unit.y = r;
    unit.ground = !fly && this.grid.isLow(r, c) && !this._elevated?.has(k);
    if (!free) this._occ[k] = unit;
    if (unit.obstacle) this.grid.setObstacle(r, c, true, unit.obstacleKind);
    this._refreshRange(unit); // current + base range, CUSTOM_RANGE trigger keys
    return true;
  }

  /**
   * 【移动】 (PRTS 术语释义 移动: "不退场，以当前血量在目标位置部署 … 本质上为一次特殊的撤退-再部署行为"): `unit` leaves its
   * tile (relocate: same checks, false = refused, nothing changed) and is deployed on (r, c) at once. A new deployment —
   * deploySeq / aggroSeq / deployedAt (the deploy animation; once-per-deployment effects re-arm) — announced by
   * `deploy` { initial: false, move: true }: deploy effects fire again ("可以通过移动行为多次触发部署时触发的效果"). Not an
   * exit: no `die` / `death`, so no knock-out, no redeploy timer or cost ("因移动撤退时不会积累再部署惩罚") — 不屈 and
   * 阿戈尔's revive, which act on exits "因移动之外的原因" (PRTS 阿戈尔 备注), never see it. The HP ratio stays
   * ("以当前血量"; 予愿安洁莉娜 S3 备注 "立刻流失一次生命值以匹配移动前的生命比例"): checked against the official client, the new character starts at full HP and the skill's initSp, and each mover's own
   * buff puts back the ratio its old character had (`*_hp_ratio_sync`: AssignHpRatioToBB at the MOVE_LIKE_RESPAWN_SELF
   * finish, FetchHpToBlackboard by ratio at the born) and empties the SP (ClearCharacterSp) — here the unit stays and its
   * HP follows each max-HP change by ratio (units.js), and a running one-charge skill holds no SP.
   * Checked against the official client: the mover is a new character — Character.MoveLikeRespawnSelf finishes the old one
   * (FinishMe, reason MOVE_LIKE_RESPAWN_SELF: Entity.OnFinish clears its buffs, each running its ON_BUFF_FINISH) and
   * spawns the card again the way a deployment does (Deck.SpawnCharacterOrToken); the function itself hands nothing over.
   * So the unit's buffs end here, as at any finish (_finishAllBuffs: onRemove = ON_BUFF_FINISH), but for what the new character has
   * again: `persist` buffs — its talents, trait and module, the global buffs BattleController.RegisterUnit puts on every
   * new unit (bonds, items, 特质; the `deploy` handlers judge them anew), what the card's shared blackboard keeps
   * (阿戈尔's devour gains: `egir_bond_atk` …, put back by the bond's global buff) —, the running skill's own buff, and
   * the buffs `keep` names. The running skill goes on: every 【移动】 here is its mover's own skill, which passes its
   * progress to the new character (乌尔比安 S3: "【移动】后仅继承下列效果：技能进度、第二天赋叠加层数"; the other movers too, checked
   * against the official client but 予愿安洁莉娜's CN-only one, docs/rules/sim.md 「【移动】과 전역 버프」); `keep`: the
   * other buffs that skill passes on (乌尔比安's second-talent stacks). The element gauges are emptied as on a deployment
   * (upstream #903). Since maintainer decision 2026-11-25; before it every buff stayed (the owner's deviation of
   * docs/history/0.1.2.md §22.3). (r, c) may be the unit's own tile: a 【移动】 where it stands. `clearSp`: the 技力 is emptied before the
   * deploy handlers run ("部署时将清空技力"; 乌尔比安's 【返回】 "将清空技力，但仍可以享受后续由其他效果提供的技力").
   * `inPlace`: the unit flew there itself and only lands — the 'deploy' event carries a 1 and the snapshot no deploy
   * animation (quietDeployAt), so the client shows no drop-in, ring or deploy sound (予愿安洁莉娜 S3: the client respawns
   * her where her flight projectile ends, kits/ops/op-aglna2.js); the deployment itself is the same. `clip`: the deploy
   * clip's key for the client, the event's 4th field (乌尔比安 S3: 'anchor' / 'back'; render anims skill `deploys`) — display only.
   * `born`: a born state (constants.js BORN_TIME, ai.js updateAlly: no attack before it ends), for a mover the client
   * respawns as a new unit (the skills' RespawnCharacter node: Character.MoveLikeRespawnSelf → Deck.SpawnCharacterOrToken —
   * 乌尔比安 S3, Mon3tr S3, 贝洛内 S3, 赤刃明霄陈 S2, 凯尔希·思衡托 S3): `true` = the common one (`flags.bornTime`, the Born
   * clip played at the speed of its own length), seconds = the Born clip of a prefab with `_useRealBornTimeFromAnim` (the
   * clip the mode it lands in plays for Born). None while `flags.bornTime` is 0 (the harness's default). Without it the
   * move leaves the born state as it is.
   * @param {Unit} unit @param {number} r @param {number} c
   * @param {{ clearSp?: boolean, inPlace?: boolean, clip?: string | null, born?: boolean | number | null, keep?: readonly string[] | null }} [opts]
   * @this {Battle}
   */
  moveRedeploy(unit, r, c, { clearSp = false, inPlace = false, clip = null, born = null, keep = null } = {}) {
    if (!this.relocate(unit, r, c)) return false;
    // the old character's buffs end (above), an element burst's lock among them (its onRemove empties the gauges too);
    // the element gauges start empty like a deployment's (deploy.js) — upstream #903
    const sk0 = unit.skill;
    const skillKey = sk0 && sk0.active ? sk0._buffKey : null;
    // (Entity.OnFinish: the marked ones first, then Clear front to back — battle/status.js _finishAllBuffs)
    this._finishAllBuffs(unit, (x) => !!x.persist || x.key === skillKey || !!(keep && keep.includes(x.key)));
    for (const k in unit.elem) /** @type {Record<string, number>} */ (unit.elem)[k] = 0;
    unit.markDirty();
    unit.deploySeq = ++this._deploySeq;
    unit.aggroSeq = unit.deploySeq;
    unit.blockSearchTick = 0;   // a new unit for the client too: its block search starts again (Battle._blockSearchDue)
    unit.swing = null;          // ... and it has no swing under way (battle/deploy.js: a new deployment swings anew)
    unit.deployedAt = this.time;
    unit.quietDeployAt = inPlace ? this.time : null;
    if (born != null && born !== false) unit.bornUntil = this.time + (this.flags.bornTime > 0 ? Math.max(0, born === true ? this.flags.bornTime : Number(born) || 0) : 0);
    const sk = unit.skill;
    if (clearSp && sk && !sk.noSkill && sk.kind !== 'passive' && !(sk.active && sk.isTimed)) {
      sk.sp = 0;
      sk.charges = sk.spCost <= 0 ? sk.maxCharges : 0; // (a free skill is available once per deployment: skills.js reset)
    }
    const bornK = inPlace ? null : soundsOf(unit.profile?.deployK, this, unit, /** @type {NonNullable<Unit['profile']>} */ (unit.profile));
    this._ev(bornK != null ? ['deploy', unit.id, 0, clip ?? null, bornK] : clip ? ['deploy', unit.id, inPlace ? 1 : 0, clip] : inPlace ? ['deploy', unit.id, 1] : ['deploy', unit.id]);
    if (this._hooks.deploy) this.emit('deploy', { unit, initial: false, move: true });
    return true;
  }

  /**
   * `unit` takes the battle's global buffs anew where it stands, without a deployment — the official client's
   * `Character.OnRallyPointLikeReborn` → `BattleController.OnRallyPointLikeReborn` (공식 클라에서 확인): every global buff (bonds,
   * items, 特质, bands) is taken off the unit (`TryRemoveBuff`) and put on again (`TryAddBuff`), so each starts over: its
   * ON_BUFF_START runs again, its own counters and once-only locks are new. What counts on the field or the player (bond
   * layers, kazimierz_born) goes on. A RallyPoint summon (狼群, 流形, 樱桃三号) takes them so as the switch its deployment
   * starts with ends (content/tokens.js standsUp): until then its category TRAP_OR_ITEM keeps them off it. No ON_OWNER_BORN / ON_OWNER_LOCATE: a 'deploy' effect those give does not repeat.
   * Hook `rejoin` { unit }; docs/rules/sim.md 「블레이즈 디 이그나이팅 스파크 재능 2의 쓰러짐과 일어남」.
   * @param {Unit} unit
   * @this {Battle}
   */
  rejoinGlobalBuffs(unit) {
    if (unit.alive && unit.deployed && this._hooks.rejoin) this.emit('rejoin', { unit });
  }

  /**
   * A tile no automatic placement may take (the 突袭 landing tile, tactical points, summon / device tiles): a living
   * unit stands on it, a unit on the field holds it (holdTile), or it is the rest tile (restTile) of an ally piece that has not deployed yet or waits to
   * redeploy — the tile a knocked-out operator lies on ("倒地干员所在地块…所有我方单位在此处的部署行为将被阻止", PRTS
   * 卫戍协议/帮助 §作战阶段 单位部署), else its home tile (a token parked there would keep that unit off the field).
   * And the home tile of another card's board operator, wherever that operator is now (a 【移动】 took it
   * away; a 突袭 landing takes the home along, moveBoardPos): checked against the official client — every buildable check of a battle in this mode
   * (`BuildCondition._CheckBuildable` → `AutoChessGameMode.CheckBuildable` → `_CheckBuildableInBattle`) refuses a field
   * tile that is the board position (`ChessInst.pos`) of a `battleChessInsts` CHAR piece of another card than the one
   * placing (`sourceData`: a summon counts as its host's card) — not of a summon piece (TOKEN). `src`: the unit placing,
   * or the host whose summon is placed; its own card's home is not refused by this rule. Without it every board
   * operator's home is (a stage device belongs to no card). A piece gone for good (`removed`: switched out by a bond, a 特质
   * or a band) holds its home no more; the one switched in holds the tile it came in on (its home from then) [추정·CN: the
   * 整备区 switch is CN-only; the EN in-battle switch node `AutoChessSwitchCharacter` rewrites each piece's board
   * position (`ChessInst.pos`) to its new tile].
   * A summon whose time was up (`mem.cardBack`, content/tokens.js enableRespawn) is a card again and holds nothing.
   * `except(a)` (local patch): a waiting piece it returns true for reserves nothing (望's own used stones, kits/ops/op-wang.js).
   * @param {number} r @param {number} c @param {((a: Unit) => boolean) | null} [except] @param {Unit | null} [src]
   * @this {Battle}
   */
  isReservedTile(r, c, except = null, src = null) {
    if (!Number.isInteger(r) || !Number.isInteger(c) || r < 0 || r >= ROWS || c < 0 || c >= COLS) return true;
    const u = this._occ[r * COLS + c];
    if (u && u.alive) return true;
    if (this._heldTiles.size) for (const [o, k] of this._heldTiles) if (k === r * COLS + c && /** @type {Unit} */ (o).alive && /** @type {Unit} */ (o).deployed) return true;
    const card = src && src.kind === 'token' && src.ownerUnit ? src.ownerUnit : src;
    for (const a of this.allyUnits) {
      if (a.kind === 'op' && a.uid != null && !a.removed && a !== card && a.homeR === r && a.homeC === c && !(except && except(a))) return true;
      if (a.alive || a.removed || (a.kind !== 'op' && a.kind !== 'token') || (a.kind === 'token' && a.mem.cardBack) || (except && except(a))) continue; // local patch: except
      const [tr, tc] = this.restTile(a);
      if (tr === r && tc === c) return true;
    }
    return false;
  }

  /**
   * Hold (r, c) for `owner` while it stands elsewhere: isReservedTile refuses the tile to every automatic placement as
   * long as `owner` is alive and on the field — the marker a unit leaves on the tile it returns to (Mon3tr S3's 路标形态
   * 重构体, kits/ops/op-monstr.js). One tile per owner; `releaseTile(owner)` frees it.
   * @param {Unit} owner @param {number} r @param {number} c
   * @this {Battle}
   */
  holdTile(owner, r, c) { this._heldTiles.set(owner, r * COLS + c); }

  /**
   * Free the tile `owner` holds (holdTile).
   * @param {Unit} owner
   * @this {Battle}
   */
  releaseTile(owner) { this._heldTiles.delete(owner); }

  /**
   * The knocked-out operator (isDown) lying on (r, c), other than `except`, or null. Official (PRTS 卫戍协议/帮助 §作战阶段
   * 单位部署): "干员退场后…原地留下一个“倒地干员”…满足再部署条件时，移除场上的该倒地干员并自动部署至该位置" and "倒地干员所在
   * 地块视为可部署，但所有我方单位在此处的部署行为将被阻止" — its tile (restTile) takes no other ally: `_deploy`
   * (initial deploys, redeploys, the 突袭 landing, summons), `spawnDevice` and `relocate` refuse it.
   * @param {number} r @param {number} c @param {Unit | null} [except] @returns {Unit | null}
   * @this {Battle}
   */
  downOn(r, c, except = null) {
    for (const a of this.allyUnits) {
      if (a === except || !this.isDown(a)) continue;
      if (a.homeR === r && a.homeC === c) return a;
    }
    return null;
  }

  /**
   * The tile an ally that left the field lies and comes back on (redeploy, _autoDeployPass): its home, its piece's board
   * position — wherever it fell. Checked against the official client: `AutoChessBattleUtil.DestroyEntityToDummy` puts the
   * 倒地干员 on the piece's `ChessInst.pos` and `AutoChessBattleTrigger._AutoDeploy` deploys on that dummy's tile. Only a
   * 突袭 landing moves the position (moveBoardPos); a 【移动】 does not, so an operator knocked out away from home after one
   * lies at home. x / y / tileR / tileC keep where it fell, so the `kill` / `death` handlers (被击倒时 effects) act there.
   * @param {Unit} u @returns {number[]}
   * @this {Battle}
   */
  restTile(u) {
    return [u.homeR, u.homeC];
  }

  /**
   * The board position of the piece on (r0, c0) becomes (r1, c1): its home from then on — where it lies and comes back
   * (restTile), what isReservedTile holds for it. The official client's `ChessMapInfo.ReqChangePositionInBattle`, whose
   * only caller is the 突袭 landing (`AutoChessRebuildCharacterOnTile`, with the tile the member stands on and the landing
   * tile): nothing happens when the new tile is a piece's board position already (another card's operator, a summon piece
   * gone from it, the member's own) or no piece has the old one (the member stood elsewhere, a 【移动】 away from it). A
   * 【移动】 (`RespawnCharacter`) never calls it. A piece switched out (`removed`) has no position any more (isReservedTile);
   * a summon piece keeps its own for the whole battle.
   * @param {number} r0 @param {number} c0 @param {number} r1 @param {number} c1 @returns {Unit | null} the piece moved
   * @this {Battle}
   */
  moveBoardPos(r0, c0, r1, c1) {
    const pieceAt = (/** @type {number} */ r, /** @type {number} */ c) => this.allyUnits.find((a) => a.uid != null
      && (a.kind === 'token' || (a.kind === 'op' && !a.removed)) && a.homeR === r && a.homeC === c) ?? null;
    if (pieceAt(r1, c1)) return null;
    const u = pieceAt(r0, c0);
    if (u) { u.homeR = r1; u.homeC = c1; }
    return u;
  }

  /**
   * Tactical point (战术点) for tactician reinforcements: a free (isReservedTile) walkable ground tile of the unit's
   * initial range (baseRangeKeys), on an enemy ground path first (groundPathTiles — where a player would put the
   * blocker), then nearest to the unit (Chebyshev; the smaller sideways offset — in the unit's facing-RIGHT frame, so
   * its forward line — breaks ties), then the lowest local (row, col) offset (sim/dir.js localOrder: for a RIGHT-facing
   * unit exactly the lowest tile key). The choice turns with the unit's direction. null when none.
   * @param {Unit} unit @returns {number[] | null}
   * @this {Battle}
   */
  findTacticalPoint(unit) {
    if (!unit) return null;
    const onPath = this.groundPathTiles();
    let best = null, bp = 2, bd = Infinity, bo = null;
    for (const k of unit.baseRangeKeys || unit.rangeKeys || []) {
      const r = (k / COLS) | 0, c = k % COLS;
      if (!this.grid.groundPassable(r, c) || !this.grid.canStand(r, c)) continue;
      if (this.isReservedTile(r, c, null, unit)) continue;
      const o = localOrder(r - unit.tileR, c - unit.tileC, unit.dir);
      const d = Math.max(Math.abs(r - unit.tileR), Math.abs(c - unit.tileC)) + 0.01 * Math.abs(o[0]);
      if (!(d > 0)) continue;
      const p = onPath.has(k) ? 0 : 1;
      if (p < bp || (p === bp && (d < bd - 1e-9 || (Math.abs(d - bd) <= 1e-9 && localBefore(o, bo))))) { bp = p; bd = d; bo = o; best = [r, c]; }
    }
    return best;
  }

  /**
   * Ground tiles the enemies of this field walk on: the flow-field routes (grid.findPath, live obstacles) of the
   * non-FLY routes this battle's wave spawns on (every non-FLY route when no queued spawn names one — e.g. content-only
   * battles), leg by leg (start → MOVE/APPEAR checkpoints → end, clamped to the rect). R1–R3 spawn at the lower gate
   * only (research 08 §4.1), so the unused upper lane does not attract tactical points. Set of tile keys, cached per
   * grid version.
   * @returns {Set<number>}
   * @this {Battle}
   */
  groundPathTiles() {
    const ver = this.grid.version ?? 0;
    const used = (this._pathRoutesUsed ??= new Set());
    const before = used.size;
    for (const p of this._pending || []) if (!p.route && Number.isInteger(p.routeIndex)) used.add(p.routeIndex);
    if (this._pathTiles && this._pathTilesVer === ver && used.size === before) return this._pathTiles;
    const set = new Set();
    const R = this.rect;
    const clampPt = (/** @type {number[]} */ p) => [Math.max(R.r0, Math.min(R.r1, Math.round(p[0]))), Math.max(R.c0, Math.min(R.c1, Math.round(p[1])))];
    const ok = (/** @type {unknown} */ p) => Array.isArray(p) && Number.isFinite(p[0]) && Number.isFinite(p[1]);
    const walk = /** @type {(route: RouteSpec | null | undefined) => route is RouteSpec & { start: number[] }} */ ((route) => route && route.motion !== 'FLY' && ok(route.start));
    const routes = /** @type {Array<RouteSpec | null>} */ (this.routes || []);
    const any = [...used].some((i) => walk(routes[i]));
    routes.forEach((route, i) => {
      if (!walk(route) || (any && !used.has(i))) return;
      const pts = [clampPt(route.start)];
      for (const cp of route.checkpoints || []) if ((cp.type === 'MOVE' || cp.type === 'PATROL' || cp.type === 'APPEAR') && ok(cp.pos)) pts.push(clampPt(cp.pos));
      if (ok(route.end)) pts.push(clampPt(/** @type {number[]} */ (route.end)));
      for (let j = 1; j < pts.length; j++) {
        const [a, b] = [pts[j - 1], pts[j]];
        const p = this.grid.findPath(a[0], a[1], b[0], b[1]) || this.grid.findPath(a[0], a[1], b[0], b[1], { ignoreObstacles: true });
        for (const [r, c] of p || []) set.add(r * COLS + c);
      }
    });
    this._pathTiles = set;
    /** @type {number} */
    this._pathTilesVer = ver;
    return set;
  }

  /**
   * An operator lying on the field, waiting to redeploy on that tile (DESIGN §5.5: after its respawn time, when the tile
   * is free and DP ≥ cost; restTile, downOn). PRTS 卫戍协议/帮助 §作战阶段 单位部署: "干员退场后，将返回隐藏的待部署区，并原地
   * 留下一个“倒地干员”以供查看信息，满足再部署条件时，移除场上的该倒地干员并自动部署至该位置。" — every 退场 (GitHub #60, the owner's
   * decision of 2026-10-04): knocked out ('killed'), entering the battle knocked out (FORCED_EXIT, 联防) and forced out
   * by its own effects ('retreat': 史尔特尔's 余烬, 耀骑士临光 S2, 骑士戒律 + 竞技旗, 伊内丝 S3; 'merchant': a 商人 that cannot
   * pay) — except the 突袭 retreat ('raid', redeployed at once on its landing tile); not removed for good, after it was
   * deployed. A forced exit stays no kill: its 'die' / `death` reason is not 'killed' (no 被击倒 effect, 阿戈尔, no
   * knock-down count — but 不屈 rolls on it, and Touch's 超脱 counts a `dying` one: 史尔特尔's 余烬, 骑士戒律 + 竞技旗). The
   * client keeps its model on that tile knocked down with a redeploy countdown (b.snap `down`, render/units.js); summons,
   * devices and enemies simply leave.
   * @param {Unit | null | undefined} u
   * @this {Battle}
   */
  isDown(u) {
    return !!u && u.side === 'ally' && u.kind === 'op' && !u.alive && !u.removed && u.removeReason !== 'raid'
      && u.deploySeq > 0 && Number.isFinite(u.respawnAt);
  }

  /**
   * constants.js DOWN_STATE of a down operator: its timer runs, or it waits for its tile / the DP — the same checks as
   * _redeployOp (a living unit or another body on its rest tile). No ally may take the tile it lies on (downOn), so
   * WAIT_TILE is a safeguard only.
   * @param {Unit} u
   * @this {Battle}
   */
  _downState(u) {
    if (this.time + 1e-9 < u.respawnAt) return DOWN_STATE.COUNTING;
    const [r, c] = this.restTile(u);
    const occ = this._occ[r * COLS + c];
    if ((occ && occ.alive && occ !== u) || this.downOn(r, c, u)) return DOWN_STATE.WAIT_TILE;
    const ps = this.getPlayer(u.ownerId);
    return !ps || ps.dp + 1e-9 < u.base.cost ? DOWN_STATE.WAIT_DP : DOWN_STATE.COUNTING;
  }
}
