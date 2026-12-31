// server/sim/content/kits/ops/op-ulpia.js — 乌尔比安 (char_4145_ulpia) kit, tier 5.
// Conventions of the tier-5 kits: ../shared/tier5.js; kit contract and rules: ../README.md.

import { COLS, PULL_STOP_RADIUS } from '../../../constants.js';
import { linkShot } from '../../../linkcast.js';
import { frontOf } from '../../../dir.js';
import { isHpLoss } from '../../../damage.js';
import { holdInvincible } from '../../tokens.js';
import {
  num, on, talent, traitBb, mods, dist, isAbyssal, isOp, selectedId, lazySkills, instantKind,
  permBuff,
} from '../shared/tier5.js';
import { thrownShot, shotPath, onDamagedOrVoid, shotCollider } from '../shared/tier1.js';
import { netFollow } from '../../../../../shared/shotFlight.js';
/** @import { KitFns } from '../shared/tier1.js' */
/** @import { Battle } from '../../../Battle.js' */
/** @import { Unit } from '../../../units.js' */
/** @import { BuffRec } from '../../bonds/shared.js' */
/** @import { Hook } from '../../../battle/hooks.js' */

/** S3's anchor (TRACE_TARGET_WITH_SPEED): its record in the chess's shot.throws (tools/build-data.mjs opShot) holds its `_speed` and the muzzle it leaves. */
const ANCHOR = 'projectile_chr_ulpia_s3';
/** S1's selector circle around the skill's target (skchr_ulpia_1 `Selector` CircleCollider2D), tiles. */
const NET_REACH = 0.8;
/**
 * The born states of S3's two respawns, seconds: his prefab plays Born at speed 1 (`_useRealBornTimeFromAnim`), so each
 * lasts the clip the mode it lands in plays for Born — the 【移动】's mode 3 S3_Respawn_A: Skill_3_ReStart_A / _B
 * (ulpia_s3_switch_mode[born]), the 【返回】's mode 4 S3_Restore: Skill_3_Back (its animator hooker). The clips' lengths
 * (data/assets.json; test/sim/move-born.test.js holds these to them).
 */
export const MOVE_BORN = 1;
export const BACK_BORN = 0.833;
/**
 * S3's 【返回】 is the cast of its RespawnEnd ability as the skill ends (official client: skill prefab skchr_ulpia_3, its
 * `_restoreAbility`): an EmptyAnimatedAbility on clip Skill_3_End with `_timeMode` 0 (FROM_ATTACK_SPEED) and `_maxAnimScale`
 * 1 — the clip's length, or his attack time when that is shorter (AbstractAnimatedAbility.UpdatePlaybackSpeed, the sim's
 * castTiming; respawnEndTime). ulpia_respawn_end (BuffToOwnerDuringAbility ON_CAST_START → ON_CAST_END: INVINCIBLE,
 * SP_RECOVER_STOPPED, SKILL_NOT_ACTIVATABLE, BLOCK_FREE; abnormalImmunes / abnormalAntis STUNNED, FROZEN) runs for that cast,
 * and the move (WithdrawTokens of the marker, then RespawnCharacter; failing ⇒ InstantKill) is its ON_CAST_END action.
 * RESPAWN_END: the clip's length (data/assets.json; test/sim/move-born.test.js holds it to it).
 */
export const RESPAWN_END = 0.333;
export const RETURN_GUARD_KEY = 'skill:ulpia:respawnEnd';
/** @param {Unit} unit */
const respawnEndTime = (unit) => {
  const iv = unit.s?.interval;
  return iv > 0 ? Math.min(iv, RESPAWN_END) : RESPAWN_END;
};
/**
 * What both 【移动】s of S3 pass on besides the skill's progress: the second talent's stacks (PRTS 备注 "【移动】后仅继承下列效果：
 * 技能进度、第二天赋叠加层数") — Battle.moveRedeploy `keep`; every other buff of his ends with the old character.
 */
const MOVE_KEEP = ['ulpia:blood', 'ulpia:bloodBlock'];

/**
 * S3 ③ 【移动】 as the anchor stops (the skill prefab's anchor ability: `_extraActions` on ON_PROJECTILE_STOP) — always made
 * (PRTS 备注: "目标位置合法性判断必定成功，该【移动】也将必定执行": the legality check ends on his own tile; upstream #903). Only a
 * change of tile leaves the 从不混淆的方向 ("若目标地块不为当前地块，会在原地部署"). An anchor on his own tile, or no legal tile where
 * it fell, is a 【移动】 where he stands: a redeploy there (Battle.moveRedeploy — element gauges emptied, deploy effects again,
 * the enemies he blocks let go and blocked anew), no marker. Checked against the official client: the anchor's arrival
 * (UlpiaS3Ability.OnProjectileReached) writes the target tile — the landing tile if he can be deployed there, else the tile
 * one step back toward him (_TryGetTileSecond: landing − his facing; never tried when the landing is his own tile), else his
 * own tile — and the skill's RespawnCharacter (_forceRespawnInPlace) redeploys him there or, that tile refused, where he
 * stands, recording ulpia_respawn_in_place (Character.MoveLikeRespawnSelf → Deck.SpawnCharacterOrToken: a new unit, born
 * like any deployment); ulpia_s3_switch_mode[born] then plays Born as Skill_3_ReStart_B (else _A; render anims skill
 * `deploys` 'here'). Its born state holds his attacks: MOVE_BORN (docs/rules/sim.md BORN). The throwing clip's own hold
 * (castHolds) ends inside it.
 * That reborn unit is a mover all the same (ulpia_respawn), so the skill's end brings him "back" where he stands:
 * UlpiaS3CastSkill._RespawnToLocatedPos finds his deployment tile under him and runs the same 【返回】 (Skill_3_End,
 * ulpia_s3_restore empties the SP; onEnd — at the end of the RespawnEnd cast, RESPAWN_END), born again too (BACK_BORN).
 * @param {Battle} battle @param {Unit} unit @param {number} sr @param {number} sc @param {number} stop @param {string} tokenId
 */
function move(battle, unit, sr, sc, stop, tokenId) {
  const fromX = unit.x, fromY = unit.y;
  const born = { born: MOVE_BORN, keep: MOVE_KEEP };
  const inPlace = () => {
    if (battle.moveRedeploy(unit, unit.tileR, unit.tileC, { clip: 'here', ...born }) && unit.alive && unit.skill?.active) {
      unit.mem.anchorHome = { r: unit.tileR, c: unit.tileC, marker: null };
    }
  };
  if (stop === 0) { inPlace(); return; }
  // landing tile > the tile one step back from it, toward him (PRTS 备注 "船锚落点后一格处") > his own tile (a
  // deployable, free, unreserved melee tile — never another card's board home, even with that piece away from it:
  // Battle.isReservedTile, the client's _CheckBuildableInBattle; his own home, he being away from it, may be taken).
  // "可部署" is a tile his player may deploy on: his own board (Battle.onOwnBoard) — never the other half of a 联防 or
  // boss field nor a boss field's hand / 临时整备区 rows; a teammate's half stays closed to him even where the 突袭
  // landing may take it (Battle.onFieldBoard, docs/rules/sim.md sim-4). Community report of 2026-10-06 (item 27)
  // 「乌尔比安使用3技能会在联防阶段跳到红门后」: on the one-helper 联防 map (escaped_single, enemies from the middle gate at
  // col 10) an anchor that met no enemy flew on to the right half, where no enemy ever walks, and he moved there for
  // the whole skill
  const ok = (/** @type {number[]} */ [r, c]) => (r !== unit.tileR || c !== unit.tileC) && battle.grid.inRect(r, c) && battle.onOwnBoard(unit.player, r, c) && battle.grid.canStand(r, c) && !battle.grid.isObstacle(r, c) && !battle.isReservedTile(r, c, null, unit);
  const dest = [[sr, sc], frontOf(unit.tileR, unit.tileC, unit.dir, stop - 1)].find(ok);
  if (dest == null) { inPlace(); return; }
  const home = [unit.tileR, unit.tileC];
  // the 【移动】 is a redeploy on the new tile (Battle.moveRedeploy: a new deployment, deploy effects fire again,
  // no exit) that keeps the running skill and the second talent's stacks — "【移动】后仅继承下列效果：技能进度、第二天赋叠加层数";
  // his other buffs end with the old character (MOVE_KEEP). The marker is deployed after the move (备注 ③)
  if (!battle.moveRedeploy(unit, dest[0], dest[1], { clip: 'anchor', ...born }) || !unit.alive || !unit.skill?.active) return;
  // the marker holds 无敌 (ulpia_block_passive, abnormal flags 5 + 15 — its 孤立 is the data's `abnormal`)
  const marker = battle.spawnToken(unit, tokenId, home[0], home[1], { untargetable: true, kit: { skill: null, trait: { noAttack: true }, install: holdInvincible } });
  unit.mem.anchorHome = { r: home[0], c: home[1], marker };
  battle.fx('teleport', { x: unit.x, y: unit.y, id: unit.id, fromX, fromY });
}

/** @type {KitFns} */
export default {
  // ---------------------------------------------------------------------------------------------------------------
  // 乌尔比安 — S3 必须开辟的通路 (25 s, CUSTOM_RANGE row ahead): max HP/ATK +, throws an anchor forward that stops on the
  // first enemy or at max distance — on his own tile while he blocks: 135 % ATK phys + 6 s stun around it
  // (projectile_range); moves onto the anchor tile when deployable (a tile of his own board) and not his own (a 从不混淆的方向
  // marker keeps his tile)
  // and returns at skill end, at the end of the RespawnEnd cast (RESPAWN_END) — both 【移动】, i.e. free redeploys (Battle.moveRedeploy; the return empties his SP). With no
  // such tile — the anchor's tile, then the one back from it toward him — or the anchor on his own tile, the 【移动】 still
  // happens, where he stands, with no marker, and so does the return.
  // Knocked out while moved, he lies and redeploys on his deployment tile, as every operator a 【移动】 took away
  // (Battle.restTile; community report of 2026-10-06, item 28).
  // T1 本性的坚守: heal 100 (160 below 50 %) on every hit taken. T2 血脉的哺养: per kill +120 max HP / +30 ATK (×9),
  // other Abyssal Hunters +50 %. Modules (elite): CRU-X healing received ×1.2; CRU-Y damage to a blocked enemy ×1.1.
  // S1 必须促成的接触 (instant): the anchor flies to the skill's target (an enemy he blocks, else the farthest of the skill range)
  // and, as it reaches, hits up to max_target enemies — those he blocks, then those around it (NET_REACH), chosen as the cast
  // starts — for atk_scale × ATK phys each and drags them in front
  // of him (中等力度); ground enemies only (the selectors' `_targetMotion` WALK). S3's anchor too: its tile selector and its
  // projectile's HitBehaviour are WALK, so a flyer neither stops it nor is hit.
  // S2 必须维系的界限 (toggle, 持续时间无限): T1 ×talent_scale, block +1, max HP +, ATK +.
  char_4145_ulpia: (bb, chess, def) => {
    const t0 = talent(chess, 0), t1 = talent(chess, 1), tb = traitBb(chess);
    const sid = selectedId(chess, def);
    const t0Scale = sid === 'skchr_ulpia_2' ? num(bb.talent_scale, 1) : 1;
    const tokenId = chess?.skill?.overrideTokenKey ?? /** @type {{ skill?: { raw?: { overrideTokenKey?: string } } | null } | null | undefined} */ (def)?.skill?.raw?.overrideTokenKey ?? 'token_10039_ulpia_block';
    const trig = def?.skill?.trigger?.grid ?? chess?.skill?.trigger?.customRangeGrid ?? [[0, 1], [0, 2], [0, 3], [0, 4], [0, 5], [0, 6]];
    const reach = Math.max(1, ...trig.filter((/** @type {number[]} */ p) => p[0] === 0).map((/** @type {number[]} */ p) => p[1]));
    const anchor = thrownShot(def, 'char_4145_ulpia', ANCHOR);
    // the anchor's HitBehaviour loads projectile_range (1 without the key) onto its scalable 1.0 circle (docs/rules/diy.md 「투사체 원의 반경」)
    const radius = shotCollider(def, ANCHOR, bb).radius;
    return {
      skills: lazySkills({
        skchr_ulpia_1: () => ({
          kind: instantKind(chess, def),
          // the skill casts its ability at its trigger's target (skills.js trigTarget: an enemy he blocks, else the farthest ground
          // enemy of the skill range), and the ability picks who it catches as it starts (RangedAttack `_selectTargetTiming` 0, never
          // again): its BlockedOrAdvancedSelector takes the enemies he blocks first, wherever they stand, then fills from the
          // NET_REACH circle around that target, farthest from him first (`_postFilter` DIST_TO_SOURCE_DES), each once, up to
          // max_target; `_alwaysIncludeTarget` puts the target in the last place when it is not among them. The anchors leave at the
          // OnAttack frame of Skill_1_Begin, one for each of them still alive then (AbilityStandard.DoCastOnTargets) — the
          // target fallen meanwhile, the others are still caught, and the anchors still fly to where it stood
          onStart({ battle, unit, skill }) {
            unit.mem.ulpiaNet = null;
            const main = skill.cast?.trig ? skill.trigTarget(skill.cast.trig) : null;
            if (!main) return;
            const max = Math.max(1, num(bb.max_target, 2));
            const ok = (/** @type {Unit} */ e) => e.alive && !e.isFlying && !e.s.flags.untargetable && !e.s.flags.sleep;
            const foes = unit.blocking.filter((e) => e.blockedBy === unit && ok(e)).slice(0, max);
            const near = battle.foesInColliderRadius(main.x, main.y, NET_REACH).filter((e) => ok(e) && !foes.includes(e))
              .sort((a, b) => dist(b, unit) - dist(a, unit) || a.spawnSeq - b.spawnSeq);
            for (const e of near) if (foes.length < max) foes.push(e);
            if (!foes.includes(main)) { foes.pop(); foes.push(main); }   // (AbilityStandard.UpdateTargets: the last one goes, full or not)
            unit.mem.ulpiaNet = { at: { x: main.x, y: main.y }, foes };
          },
          onStrike({ battle, unit, skill }) {
            const net = unit.mem.ulpiaNet;
            unit.mem.ulpiaNet = null;
            // none of them alive: no anchor (DoCastOnTargets finds none, and the ability has no `_emitToInputPosWhenTargetIsInvalid`),
            // and the cost comes back as a forced SP modifier (CastSkill `_recoverSpIfNoTarget`: the ability ends for want of a
            // target before its first spell; docs/rules/sim.md 「스킬 능력이 시전 중이면 SP가 멈춘다」 SP 지급)
            if (!net || !net.foes.some((/** @type {Unit} */ e) => e.alive)) { skill.strikeNoTarget(); return; }
            const { at } = net, force = num(bb.force, 1), seq = unit.deploySeq;
            // projectile_chr_ulpia_s1 (NetCatcherProjectile): its NetCatcherMovement flies to where the target stood as the cast began, not to its own enemy
            const { speed, ends, flight } = shotPath(unit, def?.shot?.skills?.[0], at);
            // 2026-12-14, official client (SnsantSkill2ProjectileEffectBehaviour, docs/rules/fx.md 「다른 필드 투사체」): of the
            // anchors, only the one on the effect's follow target (netFollow, as they leave) draws — its `_mainEffect` flown, then
            // its reach effects — until it stops: fx 'netStop' then (render/fxgame.js planHarpoon / harpoonStop). `foes`
            // (render): the enemies caught, in the cast's order, `br` the block range that follow target is picked by; `speed` its
            // record's (the view's flight without `flight`)
            const mark = netFollow(unit.x, unit.y, net.foes, PULL_STOP_RADIUS);
            battle.fx('anchor', { x: at.x, y: at.y, id: unit.id, fromX: unit.x, fromY: unit.y, r: NET_REACH, flight, speed,
              foes: net.foes.map((/** @type {Unit} */ e) => e.id), br: PULL_STOP_RADIUS });
            // each anchor's ON_PROJECTILE_STOP, however it ends (docs/rules/audio.md 「스킬·재능 투사체 소리」)
            const gone = () => battle.fx('kitHit', { x: at.x, y: at.y, id: unit.id, k: 'ulpia:s1stop' });
            const drawnGone = () => { gone(); battle.fx('netStop', { x: at.x, y: at.y, id: unit.id }); };
            for (const e of net.foes) {
              if (!e.alive) continue;
              const eseq = e.deploySeq, stop = e === mark ? drawnGone : gone;
              linkShot(unit, battle.addProjectile({ from: unit, to: at, speed, ends, visual: 'none', source: unit, fixed: true, onWipe: stop, onHit: () => {
                // (`stopWhenSourceInvalid`; one whose enemy fell in its flight stops as it reaches: NetCatcherMovement, nothing hit)
                if (!unit.alive || unit.deploySeq !== seq || !e.alive || e.deploySeq !== eseq) { stop(); return; }
                battle.dealDamage(unit, e, { amount: unit.s.atk * num(bb.atk_scale), type: 'phys', isSkill: true, tags: ['skill', 'anchorPull'] });
                // "中等力度地拖拽至面前": no `_firstPartTime` and a `_secondPartTime` of 1.3 s
                linkShot(unit, battle.netToFront(e, unit, force, { at, firstTime: 0, time: 1.3, foes: net.foes, onStop: stop }));
              } }));
            }
          },
        }),
        skchr_ulpia_2: () => ({
          kind: 'toggle',
          mods: mods({ atkPct: num(bb.atk), hpPct: num(bb.max_hp), blockCnt: num(bb.block_cnt) }),
        }),
        skchr_ulpia_3: () => ({
          kind: 'duration',
          castHolds: true,   // skchr_ulpia_3 is BuffAbility (`duration` from the cast) → AOEAttack (Skill_3_Begin): no attack before the clip ends (the 【移动】's born state, from inside the clip, holds longer)
          mods: mods({ hpPct: num(bb.max_hp), atkPct: num(bb.atk) }),
          // AOEAttack picks the anchor's tile as the cast starts (`_selectTargetTiming` 0), throws it on the clip's OnAttack and hits where it lands
          // (projectile_chr_ulpia_s3, from its muzzle, on his own tile too; docs/rules/sim.md 「투사체가 닿고 멈추는 때」); he moves as the anchor stops
          // (its ability's `_extraActionEvent` 3 = Projectile.Event.ON_PROJECTILE_STOP, right after it reaches), not as the clip ends
          onStart({ battle, unit }) {
            // PRTS 备注 ② — the anchor's target: his own tile while he blocks an enemy (e.g. just after a 突袭 landing),
            // else the nearest tile ahead in the skill range (straight along his direction) with an enemy on it, else the
            // farthest one. His own tile is a candidate only while he blocks ("自身所在地块（仅阻挡敌人时）"); not taken: the
            // reading of the range's own tile (6-1 starts at [0,0]) as distance 0 for the second rule (a flyer over him)
            let stop = 0;
            if (!unit.blocking.some((e) => e.alive && e.blockedBy === unit)) {
              for (let d = 1; d <= reach; d++) {
                const [r, c] = frontOf(unit.tileR, unit.tileC, unit.dir, d);
                // the anchor stops at the field edge and in front of a ground obstacle (crates, roadblocks)
                if (!battle.grid.inRect(r, c) || battle.grid.isObstacle(r, c)) break;
                stop = d;
                // an enemy standing on the tile (the point): client TileSelector filter ULPIA_SKILL_3 reads Tile.GetEntities, ground enemies
                if (battle.enemiesOnTiles([r * COLS + c], unit, { canHitFly: false }).length) break;
              }
            }
            unit.mem.anchorStop = stop;
          },
          onStrike({ battle, unit, skill }) {
            const stop = unit.mem.anchorStop;
            const [sr, sc] = frontOf(unit.tileR, unit.tileC, unit.dir, stop);
            const seq = unit.deploySeq;
            const { speed, ends } = shotPath(unit, anchor, { x: sc, y: sr });
            battle.fx('anchor', { x: sc, y: sr, id: unit.id, fromX: unit.x, fromY: unit.y, r: radius });
            const land = () => {
              if (!unit.alive || unit.deploySeq !== seq) return;   // it stopped as he fell (`_stopWhenSourceInvalid`)
              skill.castHit();
              battle.fx('kitHit', { x: sc, y: sr, id: unit.id, k: 'ulpia:s3reach' }); // its projectile's REACH, enemies or none
              for (const e of battle.foesInColliderRadius(sc, sr, radius)) {
                if (e.isFlying) continue;
                battle.applyStatus(e, 'stun', { duration: num(bb.stun), source: unit });   // (AOEAttack `_activeBuffs`: before the damage)
                battle.dealDamage(unit, e, { amount: unit.s.atk * num(bb.atk_scale), type: 'phys', isSkill: true, tags: ['skill', 'anchor'], k: [] });
              }
              // the anchor stops: its extra actions (CheckCharSkillAffecting → RespawnCharacter) — on the deployment that threw
              // it, its skill still running [ASSUMED·엔진: a stun after the throw cuts the clip, not the flying anchor nor its stop
              // actions, as its hit above]
              if (unit.alive && unit.deployed && unit.deploySeq === seq && unit.skill?.active) move(battle, unit, sr, sc, stop, tokenId);
            };
            battle.addProjectile({ from: unit, to: { x: sc, y: sr }, speed, ends, visual: 'none', source: unit, onHit: land });
          },
          onEnd({ battle, unit, skill }) {
            const h = unit.mem.anchorHome;
            unit.mem.anchorHome = null;
            if (!h) return;
            const withdraw = () => { if (h.marker && h.marker.alive) battle.retreat(h.marker, { reason: 'expired', permanent: true, dying: false }); };
            if (!unit.alive || !unit.deployed) { withdraw(); return; }
            // the RespawnEnd cast (RESPAWN_END), where he stands: its clip Skill_3_End (the skill's `end` role — the 'skill'
            // off event right after this call), ulpia_respawn_end from its cast start — invincible, blocking nothing, no SP,
            // no skill, no attack (the swing under way too); one stun / freeze he carries ends and none lands meanwhile
            const guard = respawnEndTime(unit);
            skill.endClipScale(guard / RESPAWN_END);   // (that clip fitted into his attack time: the off event's scale)
            unit.swing = null;
            battle.addBuff(unit, { key: RETURN_GUARD_KEY, duration: guard, refresh: 'replace', flags: { invulnerable: true, noBlock: true, noSp: true, skillLock: true, disarm: true }, tags: ['skill'] });
            battle.releaseBlocked(unit);
            battle.removeStatus(unit, 'stun');
            battle.removeStatus(unit, 'freeze');
            const immune = battle.on('beforeStatus', (c) => {
              if (c.target === unit && (c.status === 'stun' || c.status === 'freeze')) c.cancel = true;
            }, { owner: unit });
            const seq = unit.deploySeq;
            // its cast end (ON_CAST_END): WithdrawTokens (the marker: his tile held till now), then RespawnCharacter onto his
            // located tile (in place when he stands on it: `_canRespawnInPlace`)
            battle.after(guard, () => {
              battle.off(/** @type {Hook} */ (immune));
              battle.removeBuff(unit, RETURN_GUARD_KEY);
              withdraw();
              if (!unit.alive || !unit.deployed || unit.deploySeq !== seq) return;
              // ④ 【返回】: a 【移动】 back to his tile "【返回】时将清空技力，但仍可以享受后续由其他效果提供的技力" — the SP is
              // emptied before the deploy effects of the return run (迅捷作战粮, 黄沙罗盘 … still give theirs)
              // (after a 【移动】 where he stood: a 【返回】 where he stands, with no marker to take back)
              const fromX = unit.x, fromY = unit.y, moved = unit.tileR !== h.r || unit.tileC !== h.c;
              // (born again as the move: RespawnCharacter, Born = Skill_3_Back — BACK_BORN)
              if (!battle.moveRedeploy(unit, h.r, h.c, { clearSp: true, clip: 'back', born: BACK_BORN, keep: MOVE_KEEP })) { battle.kill(unit, null); return; }   // its fail branch: InstantKill
              if (moved) battle.fx('teleport', { x: unit.x, y: unit.y, id: unit.id, fromX, fromY });
            }, { owner: unit });
          },
        }),
      }),
      talents: [
        { install(battle, unit) { // 本性的坚守
          // ulpia_t_2 is ON_TAKE_DAMAGE without a filter or a value check: a hit cancelled at him, or one a shield took
          // whole, heals too
          onDamagedOrVoid(battle, unit, (c) => {
            if (c.target !== unit || !on(unit) || unit.hp <= 0 || c.type === 'element' || isHpLoss(c.dmg)) return; // (not a 流失)
            const v = (unit.hpRatio < num(t0.hp_ratio, 0.5) ? num(t0.value2) : num(t0.value1)) * (unit.skill?.active ? t0Scale : 1);
            if (v > 0) battle.heal(unit, unit, v, { self: true, moment: 'ulpia_t_2' });
          });
        } },
        { install(battle, unit) { // 血脉的哺养
          battle.on('kill', (c) => {
            // CRU-Y stages 2/3 (battle_equip_table uniequip_003_ulpia TALENT_DATA_ONLY: add_block_cnt_stack_cnt 9,
            // block_cnt 1): kills credited to any 深海猎人 count while he is on the field, and the 9th stack gives block +1.
            // The mode's tier-5 elite uses module stage 1, whose talent is unchanged — inert unless the blackboard has it
            const threshold = num(t1.add_block_cnt_stack_cnt);
            const hunterKill = threshold > 0 && isOp(c.killer) && isAbyssal(/** @type {Unit} */ (c.killer));   // (tier5 isOp is no type guard)
            if ((c.killer !== unit && !hunterKill) || c.victim.side !== 'enemy' || !on(unit)) return;
            battle.addBuff(unit, { key: 'ulpia:blood', refresh: 'stack', maxStacks: Math.max(1, num(t1.max_stack_cnt, 9)), mods: mods({ hpFlat: num(t1.max_hp), atkFlat: num(t1.atk) }) });
            if (threshold > 0 && /** @type {BuffRec | null} */ (unit.findBuff('ulpia:blood'))?.stacks >= threshold) {
              battle.addBuff(unit, { key: 'ulpia:bloodBlock', mods: { blockCnt: num(t1.block_cnt) }, tags: ['talent'] });
            }
            const share = mods({ hpFlat: num(t1['ulpia_t_1[abyssal].max_hp']), atkFlat: num(t1['ulpia_t_1[abyssal].atk']) });
            if (!Object.keys(share).length) return;
            for (const a of battle.allies()) {
              if (a !== unit && isOp(a) && isAbyssal(a)) battle.addBuff(a, { key: 'ulpia:bloodShare', refresh: 'stack', maxStacks: Math.max(1, num(t1['ulpia_t_1[abyssal].max_stack_cnt'], 9)), mods: share });
            }
          }, { owner: unit });
        } },
      ],
      install(battle, unit) {
        // CRU-Y 「前路」 (uniequip_003_ulpia trait damage_scale 1.1, "对被阻挡的敌人伤害提升至110%"): every hit of his on an enemy
        // blocked by any ally — skill and anchor hits too (upstream 2e122873)
        const blockedScale = num(tb.damage_scale, 1);
        if (blockedScale !== 1) battle.on('hit', (c) => {
          if (c.source === unit && c.target?.side === 'enemy' && c.target.blockedBy) c.dmg.mul *= blockedScale;
        }, { owner: unit, calc: true });
        if (num(tb.heal_scale) > 0) permBuff(battle, unit, 'ulpia:module', { healingTakenMul: num(tb.heal_scale) });
      },
    };
  },
};
