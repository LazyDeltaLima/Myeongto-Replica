// server/sim/content/kits/ops/op-aphris.js — 谬因 (char_4229_aphris) 自选 operator kit: 6★ 轰击术师 (术师), an owned-6★ pick
// of the tier-5 and tier-6 自选 slots; every skill, both talents, the trait, her module and her summon “中继器” at every form.
// Kit contract and the 自选 rules: ../README.md ("How to add an operator (自选)").
//
// Forms (data/backups.json units.char_4229_aphris, the DIY slot statuses): normal = E2 Lv1, skills at rank 4, no module;
// elite = E2 Lv60, rank 7, the picked module at stage 1 (tier 5) or 3 (tier 6). Full potential (the owner's decision of 2026-10-07).
// Summon: tokens.token_10070_aphris_pc “中继器” (talent 链路协议; a hand piece the player places with a facing — data
// `placeable`, a talent summon: it deploys with the board, docs/SIM.md §1.1 token pieces).
// Sources: character_table / skill_table / battle_equip_table (zh_CN, as built into backups.json); PRTS 谬因, 中继器 (备注) and
// 卫戍协议/帮助 §作战阶段 ("若战场区初始部署有召唤物，若召唤物在战斗期间退场，将在满足条件后立即原地再部署1个"); the official client: her
// charpack's modes, the skill prefabs skchr_aphris_1/2/3, the 中继器's prefab, the buff templates aphris_* and the classes
// AphrisRange / AphrisMeleeAttack / CharacterNonPhysicsAuraAbility. docs/rules/diy.md 「선발 추가 아프리사」.
// - Range (AphrisRange): a path, not her data grid — from her tile along her facing, one tile at a time, as many tiles as her
//   5-1 has (her own included). A living 中继器 of hers on the next tile, while tiles are left, adds 2
//   (`_extendLengthEveryValidateChar`) and turns the path to the piece's facing; a tile the path already holds or the map's edge
//   ends it. The path is her range (`unit.rangeGrid`): her attacks, the DEFAULT trigger, 取样优化 and the detail card read it.
//   It lists the entities of its tiles (`Tile.GetEntities`), a huge enemy on every tile it covers: profile `rangeTiles`.
// - Trait (轰击术师) "攻击造成超远距离的群体法术伤害": every selectable enemy of her path, air units too (`rangeAoe`). The
//   enemies past the path's k-th turn are struck k × `_hitInterval` (0.05 s) after the first ones (AphrisMeleeAttack: one spell
//   per turn of the path, `hitLater`). Module BLA-Y “第三相态”: 部署费用 −8 and stats, no trait change; stage 3 changes T1.
// - T1 链路协议: one 中继器 lasting the token talent's duration (25 s; BLA-Y stage 3: its hidden module talent, 35 s) from each
//   deployment (aphris_pc_t[with-draw]: it withdraws when that time is up unless it holds aphris_sk1_token — given to every
//   piece of hers when 连续映射 starts, and to a piece taking the field while 连续映射 or 混沌的本质 runs), shown on its SP bar.
//   Back on its tile its respawnTime (30 / 20 s) after it left, paying its 3 DP, only while 谬因 stands: her leaving takes it
//   along (die_to_kill_token, data `leavesWithOwner`), her (re)deployment makes it ready at once (charge_token[born]).
//   ATK +atk while one of hers stands (aphris_token_add_atk_tohost: one buff aphris_t1[atk], "不可叠加"). The piece is 无敌
//   (aphris_pc[invincible]); its 禁疗, 孤立 and "不会受到攻击" are the data's.
// - T2 取样优化: aphris[t2] (法术穿透) on the allied operators — profession mask 639 — of her path, herself too (`_selfOption`
//   does not exclude her), refreshed every AURA_IV s; several sources keep the strongest.
// - S1 连续映射 (AUTO, 持续时间无限): ATK +atk (aphris_sk1) and the 中继器 marks above; `toggle`.
// - S2 临界瞬爆 (MANUAL, DEFAULT, 8 s): mode 4 has no attack; ChannelingMeleeAttack — `_preDelay` 0.167, then every `interval`
//   (`_triggerDelta` 0.5) s every selectable enemy on her path takes atk_scale × ATK arts (16 hits in the 8 s); a stun after the first ends
//   it. The path has no length limit then (`_infinite`) and turns at her 中继器 and at every allied operator it reaches (mask 639; a 孤立 one too).
// - S3 混沌的本质 (MANUAL, DEFAULT — 规程's table: ALWAYS —, 20 发弹药): an ability sequence, first Charge: for charge_time (3) s
//   强制缴械 (aphris_sk3[sheltering]) and aphris_sk3[token-withdraw]: every 中继器 of hers withdrawn, its redeploy time cleared
//   (ResetTokenRespawnTime). Then aphris_sk3[on_finish]: attack interval +base_attack_time (−1.1 s on 2.9 s), ATK +atk; each
//   attack attack@atk_scale × ATK on her path, and aphris_sk3 on every enemy it hits: 停顿 origin_sluggish +
//   extra_sluggish × n s and n hits of extra_atk_scale × ATK arts, n = the 中继器 of the path up to the enemy's tile, the piece's
//   own tile included (`extendTimes`), at most max_times (1). An attack is one bullet however
//   many turns its path has (AbilityEventCounter without `_ignoreTriggerOnce`), and the last one's cast plays out before the
//   skill ends (skills.js ammoSpent). The buff's end withdraws every 中继器
//   and clears their redeploy time again. [ASSUMED] the two extra pieces it hands out (token_recharge_cnt) stay unused: the
//   auto battle only redeploys what the player placed (server-side rule: no source shows a second piece placed there).

import { num, talentBb, skillRec, up, batMod, toggleBuff } from '../shared/tier1.js';
import { stepOf, STEP_PER_TICK } from '../shared/bounds.js';
import { COLS } from '../../../constants.js';
import { bodyKeys } from '../../../body.js';
import { startCountdown } from '../../tokens.js';
import { dirVec, toLocal } from '../../../dir.js';
import { laterSpell } from '../../../ai.js';

/** @import { KitFns } from '../shared/tier1.js' */
/** @import { Battle } from '../../../Battle.js' */
/** @import { SkillRuntime } from '../../../skills.js' */
/** @import { Unit } from '../../../units.js' */

const S1 = 'skchr_aphris_1';
const S2 = 'skchr_aphris_2';
const S3 = 'skchr_aphris_3';
/** Her summon “中继器” (talent 链路协议). */
const RELAY = 'token_10070_aphris_pc';
/** Extra path length per 中继器 (the selectors' `_extendLengthEveryValidateChar`; "使该次攻击距离+2"). */
const RELAY_REACH = 2;
/** Talent-2 aura refresh period and buff length (the non-stacking aura convention of the kits). */
const AURA_IV = 0.25;
const AURA_DUR = 0.4;
/** S2 临界瞬爆: the first beam hit (skchr_aphris_2 `_preDelay`, the Skill_2_Begin clip's length), then every `interval` s. */
const BEAM_FIRST = 0.167;
/** AphrisMeleeAttack `_hitInterval`: the enemies past each turn of the path are struck this long after the ones before it. */
const HIT_INTERVAL = 0.05;
const LINK_KEY = 'aphris:link';
const SAMPLING_KEY = 'aphris:sampling';
const CHARGE_KEY = 'aphris:charge';
const RELAY_ABNORMAL_KEY = 'aphris:relayAbnormal';
const S3_KEY = 'aphris:s3';

/** @param {Parameters<typeof skillRec>[0]} chess @param {string} id */
const bbOf = (chess, id) => skillRec(chess, id)?.bb ?? {};
/** A 中继器 of `unit`. @param {Unit | null | undefined} t @param {Unit} unit */
const isRelayOf = (t, unit) => !!t && t.kind === 'token' && t.defId === RELAY && t.ownerUnit === unit;
/** @param {Battle} battle @param {Unit} unit */
const relaysOf = (battle, unit) => battle.allyUnits.filter((t) => isRelayOf(t, unit));
/** 连续映射 / 混沌的本质 running: a 中继器 taking the field now gets the no-withdraw mark (aphris_pc_t[with-draw]). @param {Unit} unit */
const marksRelays = (unit) => !!(unit.skill && unit.skill.active && (unit.skill.id === S1 || unit.skill.id === S3));
/** How many tiles her own path has, hers included: her data grid's (6 on her E2 5-1). @param {Unit} unit */
const baseTiles = (unit) => (unit.def?.rangeGrid ?? []).length;
/** A 中继器's lifetime: the last `duration` of its talents (the BLA-Y stage-3 hidden talent after the base one). @param {Unit} t */
function relayLife(t) {
  let life = 0;
  for (const x of t.def?.talents ?? []) if (x && x.bb && x.bb.duration != null) life = num(x.bb.duration, life);
  return life;
}

/**
 * Her 延伸 path (header; AphrisRange._InitImpl): absolute tiles in order from her own, `index` (tile key → position) and, per
 * position, `relays` — the 中继器 up to it, its own tile included — and `turns` — the changes of direction up to it (a piece
 * facing straight back is none) —, `blocked` (it ended before a tile it already holds) and `last`, its last direction.
 * `beam` = S2: no length limit, every allied operator turns it too.
 * @param {Battle} battle @param {Unit} unit
 */
function aphrisPath(battle, unit, beam = false) {
  const tiles = [], relays = [], turns = [];
  const index = new Map();
  let dir = unit.dir, r = unit.tileR, c = unit.tileC, nRelay = 0, nTurn = 0, blocked = false;
  let left = beam ? Infinity : baseTiles(unit);
  while (left > 0 && battle.grid.inBounds(r, c)) { // loop-cap: grid: each turn adds a tile not on the path yet
    index.set(r * COLS + c, tiles.length);
    tiles.push([r, c]);
    relays.push(nRelay);
    turns.push(nTurn);
    left--;
    const [dr, dc] = dirVec(dir);
    r += dr; c += dc;
    if (index.has(r * COLS + c)) { blocked = true; break; }
    if (!(left > 0)) break;
    const o = battle.grid.inBounds(r, c) ? battle.unitAt(r, c) : null;
    if (!o || o === unit || !up(o)) continue;
    const relay = isRelayOf(o, unit);
    if (!relay && !(beam && o.kind === 'op' && o.side === 'ally')) continue;
    if (relay) { nRelay++; left += RELAY_REACH; }
    if (o.dir !== dir) {
      const [or, oc] = dirVec(o.dir);
      if (or !== -dr || oc !== -dc) nTurn++;
      dir = o.dir;
    }
  }
  return { tiles, index, relays, turns, blocked, last: dir };
}

/** Rebuild her range from the path when it changed (the relative grid of the path in her facing-RIGHT frame). @param {Battle} battle @param {Unit} unit */
function refreshPath(battle, unit) {
  if (!up(unit)) return;
  const beam = !!(unit.skill && unit.skill.active && unit.skill.id === S2);
  const p = aphrisPath(battle, unit, beam);
  const sig = p.tiles.map(([r, c]) => r * COLS + c).join(',');
  unit.mem.aphrisPath = p;
  if (unit.mem.aphrisSig === sig) return;
  unit.mem.aphrisSig = sig;
  unit.rangeGrid = p.tiles.map(([r, c]) => toLocal(r - unit.tileR, c - unit.tileC, unit.dir));
  battle.refreshRange(unit);
  if (beam && unit.mem.beamDrawn) beamLine(battle, unit);
}

/** `e`'s position on her path: a huge enemy's farthest tile of it (AphrisRange.TryGetGridIndex); -1 off it. @param {Unit} unit @param {Unit} e */
function pathIndex(unit, e) {
  const p = unit.mem.aphrisPath;
  let i = -1;
  if (p) for (const k of bodyKeys(e)) i = Math.max(i, p.index.get(k) ?? -1);
  return i;
}
/** @param {Unit} unit @param {Unit} e */
const relaysTo = (unit, e) => unit.mem.aphrisPath?.relays[pathIndex(unit, e)] ?? 0;
/** @param {Unit} unit @param {Unit} e */
const turnsTo = (unit, e) => unit.mem.aphrisPath?.turns[pathIndex(unit, e)] ?? 0;

/** The tiles where her path turns, in order (AphrisAudioBehaviour._UpdateWaypointIndices): the k-th is reached by the (k+1)-th spell. @param {Unit} unit @returns {[number, number][]} */
function turnTiles(unit) {
  const p = unit.mem.aphrisPath;
  return p ? p.tiles.filter((/** @type {unknown} */ _t, /** @type {number} */ i) => i > 0 && p.turns[i] > p.turns[i - 1]) : [];
}
/** The sound of her attack or beam at turn tile [r, c]. @param {Battle} battle @param {Unit} unit @param {[number, number]} tile @param {string} k */
const turnSound = (battle, unit, [r, c], k) => battle.fx('kitHit', { x: c, y: r, id: unit.id, k });

/**
 * The line of spell `n` of her attack along her path (render/fx/kitofficial.js 'bentLine'; AphrisEffectEmitter._CreateSegmentForGroup):
 * from her — `null` — or from the n-th turn, to the next turn or, `end`, to the path's end. `p` = the path and `tiles` its
 * turns when the attack struck. @param {Battle} battle @param {Unit} unit @param {string} k @param {ReturnType<typeof aphrisPath>} p @param {[number, number][]} tiles @param {number} n
 */
function attackLine(battle, unit, k, p, tiles, n) {
  if (!p?.tiles.length) return;
  const end = n >= tiles.length;
  const [r, c] = end ? p.tiles[p.tiles.length - 1] : tiles[n];
  battle.fx('bentLine', { x: unit.x, y: unit.y, id: unit.id, k, pts: [n > 0 ? [tiles[n - 1][1], tiles[n - 1][0]] : null, [c, r]], ...(end ? { end: 1 } : null), ...(p.blocked ? { blocked: 1 } : null) });
}
/** S2's line, whole: through every turn to the path's end, past the map unless the path met itself (`far`, a direction; _CreateOrReuseFullLine). @param {Battle} battle @param {Unit} unit */
function beamLine(battle, unit) {
  const p = unit.mem.aphrisPath;
  if (!p?.tiles.length) return;
  unit.mem.beamDrawn = true;
  const [dr, dc] = dirVec(p.last);
  battle.fx('bentLine', { x: unit.x, y: unit.y, id: unit.id, k: 'aphris:line2', pts: [null, ...[...turnTiles(unit), p.tiles[p.tiles.length - 1]].map(([r, c]) => [c, r])], end: 1, ...(p.blocked ? { blocked: 1 } : { far: [dc, dr] }) });
}

/** Withdraw every 中继器 of hers that stands; `clear` = their redeploy time cleared (ResetTokenRespawnTime). @param {Battle} battle @param {Unit} unit @param {boolean} clear */
function withdrawRelays(battle, unit, clear) {
  for (const t of relaysOf(battle, unit)) {
    if (t.alive) {
      t.mem.relayCleared = clear;
      battle.retreat(t, { reason: 'expired', permanent: true, dying: true });
    } else if (clear && !t.removed) t.mem.relayReadyAt = battle.time;
  }
}

/** aphris_sk1_token: this 中继器 no longer withdraws at its time, and its SP bar no longer shows it. @param {Unit} t */
function keepRelay(t) {
  t.mem.relayKept = true;
  t.countdown = null;
}

/** A 中继器 of hers took the field: its 无敌 and redeploy rule once, its lifetime and mark every time. @param {Battle} battle @param {Unit} unit @param {Unit} t */
function relayDeployed(battle, unit, t) {
  if (!t.mem.aphrisRelay) {
    t.mem.aphrisRelay = true;
    battle.addBuff(t, { key: RELAY_ABNORMAL_KEY, flags: { invulnerable: true }, persist: true, allowDead: true });
    // back on its tile its respawnTime after it left (at once when its redeploy time was cleared), while she stands, paying its
    // DP, in the automatic deployment pass (Battle.awaitRedeploy); the piece is kept (`removed = false`) so its hooks survive
    battle.on('death', (c) => {
      if (c.unit !== t || battle.finished) return;
      t.removed = false;
      t.mem.relayReadyAt = battle.time + (t.mem.relayCleared ? 0 : Math.max(0, num(t.base.respawnTime)));
      t.mem.relayCleared = false;
      battle.awaitRedeploy(t, (/** @type {Battle} */ b) => up(unit) && b.time + 1e-9 >= t.mem.relayReadyAt && b.redeploy(t, { free: false }));
    }, { owner: t, priority: -10 });
  }
  t.mem.relayKept = false;
  if (marksRelays(unit)) { keepRelay(t); return; }   // aphris_pc_t[with-draw] ON_BUFF_START: aphris_sk1_token
  const life = relayLife(t);
  if (!(life > 0)) return;
  startCountdown(battle, t, life);
  const seq = t.deploySeq;
  battle.after(life, () => {
    if (!t.alive || t.deploySeq !== seq || t.mem.relayKept) return; // 连续映射's mark: "不再进行自动撤退"
    battle.retreat(t, { reason: 'expired', permanent: true, dying: true });
  }, { owner: t });
}

/** @type {KitFns} */
export default {
  char_4229_aphris: (bb, chess) => {
    const t0 = talentBb(chess, 0), t1 = talentBb(chess, 1);
    const b1 = bbOf(chess, S1), b2 = bbOf(chess, S2), b3 = bbOf(chess, S3);
    return {
      // her range lists the units of its tiles, never the 0.1 collider (PRTS 链路协议 备注 "索敌与攻击始终采用格子判定")
      trait: { rangeTiles: true, hitLater: (/** @type {Battle} */ _battle, /** @type {Unit} */ u, /** @type {Unit} */ e) => turnsTo(u, e) * HIT_INTERVAL },
      skills: {
        [S1]: {
          kind: 'toggle', mods: { atkPct: num(b1.atk) },
          onStart({ battle, unit }) { for (const t of relaysOf(battle, unit)) if (t.alive) keepRelay(t); }, // aphris_sk1 → aphris_sk1_token
        },
        [S2]: {
          kind: 'duration',
          attack: { noAttack: true },
          onStart({ unit }) {
            unit.mem.beamAt = 0;
            unit.mem.beamNext = BEAM_FIRST;
            unit.mem.beamTurns = [];
            unit.mem.beamDrawn = false;
          },
          onTick({ battle, unit, skill, dt }) {
            const iv = stepOf('interval', num(b2.interval, 0.5), 0.5);
            if (!(iv > 0)) return;
            // a stun, freeze or sleep ends the Skill state and the channel with it — not before its first beam
            // (`_uninterruptibleOnAbilityPredelay`: `CastSkill.get_stateUninterruptible`)
            if (!unit.canAct && unit.mem.beamNext > BEAM_FIRST) { skill.end('interrupted'); return; }
            const t = (unit.mem.beamAt = (unit.mem.beamAt ?? 0) + dt);
            let guard = 0;
            while (t >= unit.mem.beamNext - 1e-6 && skill.active && unit.alive && guard++ < STEP_PER_TICK) { // loop-cap: stepOf interval
              unit.mem.beamNext += iv;
              // every turn of the path sounds once a cast, one that comes later with the spell that finds it (_PlayAllWaypointsAudio)
              const tiles = turnTiles(unit), heard = unit.mem.beamTurns;
              for (const t of tiles) if (!heard.some((/** @type {[number, number]} */ [r, c]) => r === t[0] && c === t[1])) turnSound(battle, unit, t, 'aphris:turn2');
              unit.mem.beamTurns = tiles;
              if (!unit.mem.beamDrawn) beamLine(battle, unit);
              for (const e of battle.enemiesInKeys(unit.rangeKeys, unit, unit.profile)) {
                battle.dealDamage(unit, e, { amount: unit.s.atk * num(b2.atk_scale), type: 'arts', isSkill: true, tags: ['skill', 'aphris:beam'] });
              }
            }
          },
        },
        [S3]: {
          kind: 'ammo', ammo: num(b3['attack@trigger_time'], 20),
          attack: {
            atkScale: num(b3['attack@atk_scale'], 1),
            onEachHit({ battle, unit, target }) { // aphris_sk3 on every enemy the attack hits
              if (!target || target.side !== 'enemy' || !target.alive) return;
              const max = num(b3['attack@max_times'], 1);
              const n = max >= 0 ? Math.min(max, relaysTo(unit, target)) : relaysTo(unit, target);
              const slow = num(b3['attack@origin_sluggish']) + num(b3['attack@extra_sluggish']) * n;
              if (slow > 0) battle.applyStatus(target, 'sluggish', { duration: slow, source: unit });
              const ex = num(b3['attack@extra_atk_scale']);
              for (let i = 0; i < n && target.alive && ex > 0; i++) battle.dealDamage(unit, target, { amount: unit.s.atk * ex, type: 'arts', isSkill: true, tags: ['skill', 'aphris:relay'] });
            },
          },
          onStart({ battle, unit }) {
            const ct = num(b3.charge_time);
            if (ct > 0) battle.addBuff(unit, { key: CHARGE_KEY, duration: ct, flags: { disarm: true }, tags: ['skill'] }); // 强制缴械
            if (ct > 0) battle.fx('kitHit', { x: unit.x, y: unit.y, id: unit.id, k: 'aphris:s3charge', t: ct });
            withdrawRelays(battle, unit, true);   // aphris_sk3[token-withdraw]
            const sk = /** @type {SkillRuntime} */ (unit.skill), { activations } = sk, seq = unit.deploySeq;
            battle.after(ct, () => {   // the sequence's second ability: aphris_sk3[on_finish]'s attributes
              if (!sk.active || sk.activations !== activations || unit.deploySeq !== seq) return;
              battle.addBuff(unit, { key: S3_KEY, mods: { atkPct: num(b3.atk), batPct: batMod(b3.base_attack_time, chess) }, tags: ['skill'] });
              battle.fx('kitHit', { x: unit.x, y: unit.y, id: unit.id, k: 'aphris:s3on' });
            }, { owner: unit });
          },
          onEnd({ battle, unit }) {
            battle.removeBuff(unit, CHARGE_KEY);
            battle.removeBuff(unit, S3_KEY);
            withdrawRelays(battle, unit, true);   // aphris_sk3[on_finish]
          },
        },
      },
      talents: [
        { install(battle, unit) { // 链路协议: ATK +atk while one of her 中继器 stands (one buff however many)
          const a = num(t0.atk);
          if (a) toggleBuff(battle, unit, LINK_KEY, () => relaysOf(battle, unit).some((/** @type {Unit} */ t) => t.alive && t.deployed), { atkPct: a });
          // charge_token[born]: her (re)deployment makes a waiting one ready
          battle.on('deploy', (c) => {
            if (c.unit !== unit) return;
            for (const t of relaysOf(battle, unit)) if (!t.alive && !t.removed) t.mem.relayReadyAt = battle.time;
          }, { owner: unit });
        } },
        { install(battle, unit) { // 取样优化: 法术穿透 +v on the allied operators of her path
          const v = num(t1.magic_resist_penetrate_fixed);
          if (!(v > 0)) return;
          battle.every(AURA_IV, () => {
            if (!up(unit) || !unit.rangeKeySet) return;
            for (const a of battle.alliesFor(unit)) {
              if (a.kind !== 'op' || !unit.rangeKeySet.has(a.tileR * COLS + a.tileC)) continue;
              const cur = /** @type {{ source?: unknown, data?: { v?: number }, timeLeft: number } | null} */ (a.findBuff(SAMPLING_KEY));
              if (cur && cur.source !== unit && (cur.data?.v ?? 0) > v && cur.timeLeft > 0.05) continue;
              battle.addBuff(a, { key: SAMPLING_KEY, duration: AURA_DUR, mods: { resIgnoreFlat: v }, source: unit, data: { v }, tags: ['aura'] });
            }
          }, { owner: unit, immediate: true });
        } },
      ],
      install(battle, unit) {
        // the 延伸 path: rebuilt on any ally's arrival / departure (her 中继器, an operator S2 bends on), her skill's
        // start / end, and checked every tick
        battle.on('deploy', (c) => {
          const t = c.unit;
          if (t === unit) unit.mem.aphrisSig = null;
          else if (isRelayOf(t, unit)) relayDeployed(battle, unit, t);
          if (t && t.side === 'ally') refreshPath(battle, unit);
        }, { owner: unit });
        battle.on('death', (c) => { if (c.unit && c.unit.side === 'ally' && c.unit !== unit) refreshPath(battle, unit); }, { owner: unit });
        battle.on('skillStart', (c) => { if (c.unit === unit) refreshPath(battle, unit); }, { owner: unit });
        battle.on('skillEnd', (c) => { if (c.unit === unit) refreshPath(battle, unit); }, { owner: unit });
        battle.on('tick', () => refreshPath(battle, unit), { owner: unit });
        // each spell of an attack draws its stretch of the path, a later one sounds the turn it goes round, whether or not that
        // stretch has an enemy (AphrisEffectEmitter.OnEmitEvent, _PlayProgressiveAudio)
        battle.on('attack', (c) => {
          if (c.attacker !== unit) return;
          const spells = Math.max(0, ...c.targets.map((/** @type {Unit} */ e) => turnsTo(unit, e)));
          const s3 = !!unit.skill?.active && unit.skill.id === S3, k = s3 ? 'aphris:turn3' : 'aphris:turn', line = s3 ? 'aphris:line3' : 'aphris:line';
          const p = unit.mem.aphrisPath, tiles = turnTiles(unit);
          attackLine(battle, unit, line, p, tiles, 0);
          tiles.slice(0, spells).forEach((/** @type {[number, number]} */ t, /** @type {number} */ i) => laterSpell(battle, unit, (i + 1) * HIT_INTERVAL, () => { turnSound(battle, unit, t, k); attackLine(battle, unit, line, p, tiles, i + 1); }));
        }, { owner: unit });
      },
    };
  },
};
