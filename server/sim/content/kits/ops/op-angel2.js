// server/sim/content/kits/ops/op-angel2.js — 新约能天使 (char_1041_angel2) kit, tier 6.
// Conventions of the tier-6 kits: ../shared/tier6.js; kit contract and rules: ../README.md.
// One kit for 盟约's tier-6 chess and a 规程 自选 pick since 2026-11-14 (maintainer decision: a 6★ of 盟约's chess that 规程 does not
// field; 盟约 leaves its own chess out of its picks). A 自选 form's record flags no default skill: withDefaultSkill (../shared/chessPick.js)
// flags the chess's default, S2, and every number is read from the record (E2 Lv1 rank 4; E2 Lv60 rank 7, the module at stage 3; the tier-5 elite's stage-1 module parts come from its record).
// Test: test/content/diy_act2_chess_picks.test.js.

import { sortEnemyTargets, aggroCmp, absoluteRangeKeys } from '../../../targeting.js';
import { TOKEN_IDS } from '../../tokens.js';
import { lifeTurns } from '../../../projectiles.js';
import { TICK } from '../../../constants.js';
import { num, bv, tbb, live, hasPower, ANY, isTok, selectedSkill, batOf, aura } from '../shared/tier6.js';
import { namedRec, shotRecord, shotCollider } from '../shared/tier1.js';
import { withDefaultSkill } from '../shared/chessPick.js';
/** @import { KitFns, KitFn, KitSkill } from '../shared/tier1.js' */
/** @import { Battle } from '../../../Battle.js' */
/** @import { Unit } from '../../../units.js' */

/** Barrier of `total` HP from `source` on `u`, losing total / dur each second. @param {Battle} battle @param {Unit} source @param {Unit} u @param {string} key @param {number} total @param {number} dur */
function decayingShield(battle, source, u, key, total, dur) {
  if (!(total > 0)) return null;
  const decays = dur > 0;
  return battle.addBuff(u, {
    key, source, shield: total, duration: decays ? dur : Infinity, visible: true, interval: decays ? 0.5 : 0,
    onTick: decays ? ({ unit, buff }) => { buff.shield = Math.max(0, buff.shield - (total * 0.5) / dur); unit.markDirty(); } : null,
  });
}

// ------------------------------------------------------------------------------------------------------------------
// 新约能天使 chess_char_6_13 (怪杰) — S2 开火成瘾症; 火力电台; 铳弹协约; module 新朋友圣城生活套组
// S2 (PRTS 备注): the ally is the friendly operator of her attack range with the highest 仇恨值 ("选择的友方干员为攻击范围内
// 仇恨值最高的我方干员": highest taunt level, then the latest deployed — targeting.js aggroCmp, the order enemies attack
// in; it used to be the highest ASPD, so the shield often went to a back-row shooter instead of the operator in front);
// both barriers are shield_max_hp_ratio × HER max HP ("获得的屏障均以自身生命上限为标准计算"), losing
// initial/shield_max_duration per second ("屏障每秒衰减量为：初始屏障量/30"); a new one replaces the old one ("重复获得此
// 屏障时，重置屏障量与衰减速度").

// S3's 投递坐标 splash: her S3 mode's S3FireToToken fires projectile_chr_angel2_s3_start (its CircleCollider2D — the record's
// `radius`, shotRecord: 1.8 —; hits every enemy once when it stops — `_hitNumType` INFINITY, `_onlyCheckHitWhenStop`)
const AIRSTRIKE = 'projectile_chr_angel2_s3_start';
// 火力电台's bombing: PRTS 新约能天使 天赋 备注 「轰炸半径1.3，单轮多次轰炸之间间隔0.1s」; the client's TalentBomb
// (`_triggerDelta` 0.1) fires projectile_chr_angel2_t1 (its record's `radius` 1.3 and `life` 0.3 s: it hits when it stops,
// at the end of its life — projectiles.js lifeTurns)
const BOMB = 'projectile_chr_angel2_t1', BOMB_GAP = 0.1;

/** @type {KitFn} */
function angel2(bb, chess, def) {
  /** the S3 strike's radius, the bombing's radius and its delay (s) — from `unit`'s shot records @param {Unit} unit */
  const recs = (unit) => {
    const b = shotRecord(unit, BOMB);
    if (!(Number(b.life) > 0)) throw new Error(`${unit.def?.charId}: ${BOMB} without a life (tools/local-extract/op_projectiles.py)`);
    // both circles scale with projectile_range, which none of her blackboards carries: as drawn (docs/rules/diy.md 「투사체 원의 반경」)
    return { airstrike: shotCollider(unit.def, AIRSTRIKE, null).radius, bomb: shotCollider(unit.def, BOMB, null).radius, delay: lifeTurns(Number(b.life)) * TICK };
  };
  const t0 = tbb(def, 0), t1 = tbb(def, 1), tb = def?.traitBb || {};
  const sid = selectedSkill(chess, def);
  const steal = num(bb.steal), extra = Math.floor(num(bb.addtional_ammo_each));
  const shieldRatio = num(bb.shield_max_hp_ratio), shieldDur = num(bb.shield_max_duration);
  const coordId = (chess?.tokens || []).find((t) => /angel2_target/.test(String(t))) || TOKEN_IDS.deliveryTarget;
  const perAttack = 5; // S3 "每次攻击消耗5发" (the 5 连击)
  /** @param {Battle} battle @param {Unit} unit */
  const coord = (battle, unit) => battle.allyUnits.find((t) => isTok(t, coordId, unit) && t.alive) ?? null;
  /** @type {Record<string, KitSkill>} */
  const skills = {
    // S1 天空大扫除: 8 bullets at attack@atk_scale × ATK, flyers first; stopped by hand ⇒ the remaining bullets are fired
    // at random enemies of her range
    skchr_angel2_1: {
      kind: 'ammo',
      ammo: Math.max(1, Math.floor(num(bb['attack@trigger_time'], 8))),
      attack: { atkScale: num(bb['attack@atk_scale'], 1) },
      targeting: { priority: 'fly' },
      onAttack({ unit, skill }) { unit.mem.angelLeft = skill.ammoLeft - 1; },
      onEnd({ battle, unit, skill, reason }) {
        const left = Math.max(0, Math.floor(num(unit.mem.angelLeft)));
        unit.mem.angelLeft = 0;
        if (reason !== 'stopped' || !unit.alive || !left) return;
        for (let i = 0; i < left; i++) {
          const c = battle.enemiesInKeys(unit.rangeKeys, unit, ANY);
          const e = battle.rng.pick(c);
          if (!e) break;
          battle.dealDamage(unit, e, { amount: unit.s.atk * num(bb['attack@atk_scale'], 1), type: 'phys', isAttack: true, isSkill: true, expect: { cached: unit.s.atk }, tags: ['skill', 'volley'] });
          battle.emit('ammoUsed', { unit, left: left - i - 1, skill });
        }
      },
    },
    // S3 使命必达！: ATK +atk; attacks are 5 hits of attack@atk_scale × ATK spending 5 of the 50 bullets. At the
    // start, with a 投递坐标 standing: attack@cannon_atk_scale × ATK physical splash there and the knocked-out ground operator with
    // the longest remaining redeploy time lands on that very tile (Angel2DeployCharacterOnTileBySelector: the TileSelector
    // ANGEL2_S3 over the range 0-1 of the struck tile) with attack@sp SP. The coordinate is a card
    // its player places (no ability or buff puts one down), and the mode deals it to no hand — HIDDEN in both seasons' shop
    // state, PRTS 「携带技能【使命必达！】的新约能天使，不会提供所属召唤物」 — so in a match the strike and the landing never come
    // (docs/rules/sim.md 「죽음인 퇴장과 조용한 퇴장」, 배달 좌표)
    skchr_angel2_3: {
      kind: 'ammo',
      ammo: Math.max(1, Math.floor(num(bb['attack@trigger_time'], 50))),
      mods: { atkPct: num(bb.atk) },
      attack: { atkScale: num(bb['attack@atk_scale'], 1), hits: perAttack },
      onStart({ battle, unit }) {
        const c = coord(battle, unit);
        if (!c) return;
        const r = c.tileR, col = c.tileC;
        // `signal`: her S3 mode's first attack S3FireToToken (_animKey "Skill_3_Skill") — the client plays its clip; `speed`: its
        // projectile_chr_angel2_s3_start's record (data `shot.named`), at which the view flies its `_mainEffect`
        const R = recs(unit).airstrike;
        battle.fx('airstrike', { x: col, y: r, id: unit.id, r: R, signal: 'fireToToken', speed: namedRec(unit, AIRSTRIKE).speed, k: 'angel2:s3fire' });
        for (const e of battle.foesInRadius(col, r, R)) {
          if (e.alive && !e.s.flags.untargetable) battle.dealDamage(unit, e, { amount: unit.s.atk * num(bb['attack@cannon_atk_scale'], 1), type: 'phys', isSkill: true, isSplash: true, tags: ['skill', 'delivery'] });
        }
        const waiting = battle.allyUnits.filter((a) => a.kind === 'op' && a.ownerId === unit.ownerId && !a.alive && !a.removed && a !== unit
          && a.def?.position !== 'RANGED' && battle.grid.canStand(r, col, { ranged: false }));
        if (!waiting.length) return;
        waiting.sort((a, b) => (b.respawnAt ?? 0) - (a.respawnAt ?? 0) || b.base.respawnTime - a.base.respawnTime || a.id - b.id);
        const a = waiting[0];
        battle.retreat(c, { reason: 'expired', permanent: true, dying: false });
        if (battle.redeploy(a, { free: true, tile: [r, col] })) {
          if (a.skill) a.skill.gainSp(num(bb['attack@sp']), 'skill');
          battle.fx('appear', { x: col, y: r, id: a.id, src: unit.id });
        }
      },
      onAttack({ battle, unit, skill }) { // bullets 2..5 of the 5 连击 (the engine spends the 1st)
        for (let i = 1; i < perAttack && skill.ammoLeft > 1; i++) {
          skill.ammoLeft--;
          battle.emit('ammoUsed', { unit, left: skill.ammoLeft, skill });
        }
      },
    },
  };
  return {
    skills: {
      ...skills,
      skchr_angel2_2: {
        kind: 'ammo',
        ammo: Math.max(1, Math.floor(num(bb['attack@trigger_time'], 10))),
        mods: { batPct: batOf(bb.base_attack_time, def) },
        attack: { atkScale: num(bb['attack@atk_scale'], 1) },
        onStart({ battle, unit, skill }) {
          const cands = battle.alliesInGrid(unit).filter((a) => a !== unit && a.kind === 'op' && live(a));
          cands.sort(aggroCmp);
          const victim = steal > 0 ? cands[0] ?? null : null;
          unit.mem.angelVictim = victim;
          const barrier = unit.s.maxHp * shieldRatio;   // both: angel2_s_2[shield] reads the MAX_HP of its BUFF_SOURCE, her
          decayingShield(battle, unit, unit, 'angel2:barrier', barrier, shieldDur);
          if (victim) {
            battle.addBuff(victim, { key: 'angel2:stolen', mods: { aspd: -steal }, source: unit, visible: true });
            battle.addBuff(unit, { key: 'angel2:steal', mods: { aspd: steal } });
            decayingShield(battle, unit, victim, 'angel2:barrier', barrier, shieldDur);
            if (extra > 0) skill.addAmmo(extra);
            battle.fx('steal', { x: victim.x, y: victim.y, id: victim.id, src: unit.id });
          }
        },
        onEnd({ battle, unit }) {
          const v = unit.mem.angelVictim;
          unit.mem.angelVictim = null;
          if (v) battle.removeBuff(v, 'angel2:stolen');
          battle.removeBuff(unit, 'angel2:steal');
        },
      },
    },
    install(battle, unit) {
      if (sid === 'skchr_angel2_1') { // bullets loaded at the start (after every skillStart ammo bonus: 逃犯引渡手续 …)
        battle.on('skillStart', ({ unit: u, skill }) => { if (u === unit) unit.mem.angelLeft = skill.ammoLeft; }, { owner: unit, priority: -500 });
      }
    },
    talents: [
      { install(battle, unit) { // 火力电台
        // PRTS 备注 and the official client (angel2_t_1[target], TalentBomb): one round per consumption (the bullets one
        // action spends: the engine's 1st and a kit's further ones in the same tick); each bullet heals and rolls the
        // chance, and each success adds a bombing to the round. The target is chosen once per round, by her selector
        // (「始终使用默认索敌逻辑」: HATRED_DES, each enemy's own hatred — sortEnemyTargets with her, whose position plays
        // no part here), among the enemies of the range of the consumer's current attack — CreateBuffInRange marks the
        // enemies of that attack's rangeId box, which no 攻击距离 change reaches (「不受对方的攻击距离增减」), nor the
        // permanent +N of modules (`ability_range_forward_extend`, our `s.baseRangeExtend`): its own grid (`u.rangeGrid`,
        // a module-replaced one included), or, while it runs a skill with a range of its own, that skill's grid (the
        // skill mode's attack takes the skill's rangeId). TalentBomb clears every mark when it starts casting: the
        // round's later bombings, BOMB_GAP apart, go to that target only while it is alive. Each one is born where the
        // target stands (AttachToTarget, not following it) and hits its collider's radius there when its life
        // ends, even if the target or she has died meanwhile, with the damage computed when the round is made
        // (「预计算的物理普通伤害」). Until upstream 0.3.2 every success chose its own target with the consumer's sort, in its
        // current range, and hit radius 1 at once. Her 视野遮挡 rule is not modelled (the engine has no line of sight).
        // Once she has died mid-round no further bombing is fired (official client): each bombing's turn starts with
        // AbilityStandard.OnSpellStart, which ends the cast when its owner is not alive (TalentBomb has no
        // `_ignoreIfOwnerDead`), and her death detaches TalentBomb (Entity.OnFinish → ClearAbilities; its
        // `_interruptAbilityOnDetach` 1 and Ability.CleanupForNextCast stop the cast's coroutine).
        const hr = num(t0.hp_ratio), prob = num(t0.prob), sc = num(t0.aoe_atk_scale, num(t0.damage_scale));
        const rounds = /** @type {Map<Unit, { t: number, target: Unit, n: number, amount: number }>} */ (new Map()); // consumer → { t, target, n, amount }
        /** @param {Unit} u */
        const gridOf = (u) => {
          const tg = u.skill?.active ? u.skill.spec?.targeting : null;
          return (tg?.rangeGrid && !tg.showOwnRange ? tg.rangeGrid : u.rangeGrid) || [[0, 0]];
        };
        /** @param {{ target: Unit, amount: number }} r @param {number} k */
        const bomb = (r, k) => {
          const t = r.target;
          if (!live(unit) || (k > 0 && !t.alive)) return;
          const x = t.x, y = t.y, b = recs(unit);
          battle.after(b.delay, () => {
            // `k` (2026-10-29): the bombing landing — projectile_chr_angel2_t1 REACH (S3's fire-to-token strike has none)
            battle.fx('airstrike', { x, y, id: unit.id, r: b.bomb, tgt: t.id, k: 'angel2:t1' });
            for (const e of battle.foesInRadius(x, y, b.bomb, true)) { // splash around the target: 中点判定
              if (e.alive && !e.s.flags.untargetable) battle.dealDamage(unit, e, { amount: r.amount, type: 'phys', isSkill: true, isSplash: true, tags: ['talent', 'airstrike'], k: [] });   // (no HIT bank: the fx above sounds its REACH)
            }
          });
        };
        battle.on('ammoUsed', ({ unit: u }) => {
          if (!live(unit) || !u || u.side !== 'ally') return;
          if (hr > 0) battle.heal(unit, unit, unit.s.maxHp * hr, { self: true, silent: true });
          if (!(prob > 0) || !(sc > 0) || battle.rng() >= prob) return;
          let r = rounds.get(u);
          if (!r || r.t !== battle.time) {
            const cands = battle.enemiesInKeys(absoluteRangeKeys(gridOf(u), u.tileR, u.tileC, u.dir, 0), unit, ANY);
            if (!cands.length) { rounds.delete(u); return; }
            sortEnemyTargets(battle, unit, cands, null);
            r = { t: battle.time, target: cands[0], n: 0, amount: unit.s.atk * sc };
            rounds.set(u, r);
          }
          const k = r.n++;
          if (k === 0) bomb(r, 0);
          else battle.after(k * BOMB_GAP, () => bomb(r, k), { owner: unit });
        }, { owner: unit });
      } },
      { install(battle, unit) { // 铳弹协约
        const atk = num(t1.atk), mult = num(t1.mult, 1);
        // `visible`: angel2_t_2's angel_t_2[atk] on the ally carries overrideEffectKey angel2_buff_02 (render/fxstatus.js KEY_FX)
        if (atk) aura(battle, unit, 0.5, () => {
          for (const a of battle.allyUnits) {
            if (!live(a) || a.kind !== 'op' || !a.skill || a.skill.kind !== 'ammo') continue;
            battle.addBuff(a, { key: 'angel2:covenant', mods: { atkPct: atk * (hasPower(a, 'laterano') ? mult : 1) }, duration: 0.75, refresh: 'replace', visible: true, source: unit });
          }
        });
      } },
      { install(battle, unit) { // elite module: HP > 80 % ⇒ SP +0.25/s
        const thr = bv(tb, 'hp_ratio', 0), spr = bv(tb, 'sp_recovery_per_sec', 0);
        if (spr > 0 && tb['angel2_tr[e].hp_ratio'] != null) aura(battle, unit, 0.25, () => {
          if (unit.hpRatio > num(tb['angel2_tr[e].hp_ratio'], thr)) battle.addBuff(unit, { key: 'angel2:calm', mods: { spRecoveryFlat: spr }, duration: 0.4, refresh: 'replace' });
        });
      } },
    ],
  };
}

export default withDefaultSkill('skchr_angel2_2', /** @type {KitFns} */ ({
  char_1041_angel2: angel2,
}));
