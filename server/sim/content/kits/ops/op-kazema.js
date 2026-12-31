// server/sim/content/kits/ops/op-kazema.js — 风丸 (char_4016_kazema) kit, tier 2.
// Conventions of the tier-2 kits: ../shared/tier2.js; kit contract and rules: ../README.md.

import { absoluteRangeKeys } from '../../../targeting.js';
import { DOLL_SWITCH } from '../../../professions.js';
import { num, talentBb, traitBb, up, cheb, betterEnemyTiles, summonTiles } from '../shared/tier1.js';
/** @import { KitFns } from '../shared/tier1.js' */
/** @import { Battle } from '../../../Battle.js' */
/** @import { Unit } from '../../../units.js' */

/** 折纸生花 of the summoned <替身>: the life of its kazema_standin[damage] buff (token prefab, `lifeTime` 0.2), whose finish deals the damage. */
const TOKEN_ORIGAMI = 0.2;
/** 折纸生花 of her own <替身>: the switch's first clip (Die_2, half of DOLL_SWITCH) and Start_B's attack event (data/assets.json `hits`). */
const STAND_BEGIN = DOLL_SWITCH / 2, STAND_ORIGAMI = 8 / 30;

/** The range of skchr_kazema_2's summon selector (`_rangeId` x-4): her tile and the 8 around. */
const AROUND = [[1, -1], [1, 0], [1, 1], [0, -1], [0, 0], [0, 1], [-1, -1], [-1, 0], [-1, 1]];

/** @type {KitFns} */
export default {
  // ---------------------------------------------------------------------------------------------------------------
  // 2_11 风丸 纸艺·双影: lose hp_ratio of current HP, ATK +atk, summon the <替身> (overrideTokenKey) on a free melee tile
  // around her for the skill's duration, the tile by the prefab's TileSelector (range x-4, BETTER_ENEMY_WITH_COLLIDER, air
  // units too: tier1 betterEnemyTiles). The summon takes the skill's ATK +atk too for that time (`_buffsToToken`
  // kazema_s_2[token]: ATK MULTIPLIER `atk`, LIMITED `duration`; PRTS 技能2 备注 "享受与风丸相同的攻击力加成（先于天赋的群体伤害
  // 生效）"). 折纸生花: whenever a <替身> appears (the summon, and the dollkeeper substitution) ground enemies on its tile and
  // the 8 around take damage_scale × its ATK arts (official kazema_standin[damage]: ON_BUFF_FINISH AOEDamage, range x-4,
  // WALK_ONLY targets — never air units; until 2026-11-03 air units too). When (공식 클라에서 확인): the summon's AppearTalent
  // casts it as the token is born and the buff lasts TOKEN_ORIGAMI = 0.2 s (its effect starts with it, the damage ends it);
  // her own is cast by the birth clip of the switch to the <替身> (kazema[switch2stand] StandBorn's `kazema_stand_damage`,
  // an IMMEDIATELY buff) at Start_B's attack event — STAND_ORIGAMI into it, the clip after the switch's first (STAND_BEGIN), still inside the switch.
  // Trait substitution: the <替身> is a mode of herself, so her own attributes (docs/rules/sim.md 「인형사의 교대」; until
  // 2026-12-24 the 纸偶 token's ATK / DEF / max HP). Elite module (PUM-X, trait atk): while substituted, ATK +atk
  // (kazema_standin[switch], the engine's 'trait:standin' from `dollMods`).
  // S1 纸艺·迅击 (alt, attack SP): the next attack hits at atk_scale × ATK and she loses hp_ratio of her MAX HP (PRTS:
  // ten casts knock her out — the loss can be fatal and so sets off the <替身> substitution).
  char_4016_kazema: (bb, chess) => {
    const t = talentBb(chess, 0);
    const tb = traitBb(chess);
    const tokId = chess?.skill?.overrideTokenKey ?? (chess?.tokens ?? []).find((x) => /shadow|doll/.test(String(x))) ?? 'token_10022_kazema_shadow';
    const ds = num(t.damage_scale);
    // `k` (2026-11-03, docs/rules/audio.md 「키트가 사건에 싣는 소리 키」): the talent ability Talents/1 (ActiveBuffAbility
    // kazema_standin[damage]) of the summoned <替身> (its AppearTalent) or of her stand-in state — the buff's start (header)
    const origamiFx = (/** @type {Battle} */ battle, /** @type {Unit} */ src, /** @type {string | null} */ k) => {
      battle.fx('aoe', { x: src.x, y: src.y, radius: 1.5, id: src.id, skill: 'origami', ...(k ? { k } : null) });
    };
    // the buff's finish: its ATK as it stands then
    const origami = (/** @type {Battle} */ battle, /** @type {Unit} */ src) => {
      if (!(ds > 0)) return;
      const atk = src.s.atk;
      for (const e of battle.enemies) {
        if (!e.alive || e.hidden || e.isFlying || e.s.flags.untargetable || cheb(src, e) > 1) continue;
        battle.dealDamage(src, e, { amount: atk * ds, type: 'arts', isSkill: true, tags: ['talent'] });
      }
    };
    const bonus = num(tb.atk);
    return {
      // PRTS 特性备注 「<替身>状态下可对空，由技能产生的召唤物不可对空」: the trait's <替身> state targets flyers (targeting.js
      // canTargetEnemy reads `dollHitsFly` with Unit.trait.doll); S2's summoned <替身> (a token with its own profile) does not
      trait: { dollHitsFly: true, dollMods: bonus > 0 ? { atkPct: bonus } : null },
      skills: {
        skchr_kazema_2: {
          kind: 'duration', mods: { atkPct: num(bb.atk) },
          onStart({ battle, unit }) {
            const loss = unit.hp * num(bb.hp_ratio);
            // (silent: kazema_s_2's DamageViaCurHpRatio creates no effect — docs/rules/fx.md 「효과 없는 주기적 유실」)
            if (loss > 0 && unit.hp - loss >= 1) battle.loseHp(unit, loss, { silent: true, source: unit });
            const keys = absoluteRangeKeys(AROUND, unit.tileR, unit.tileC, unit.dir, 0);
            const [tile] = betterEnemyTiles(battle, unit, summonTiles(battle, unit, { keys }), 1, { canHitFly: true }, keys);
            if (!tile) return;
            const doll = battle.spawnToken(unit, tokId, tile[0], tile[1], {});
            if (!doll) return;
            unit.mem.doll = doll;
            if (num(bb.atk)) battle.addBuff(doll, { key: 'kazema:s2token', source: unit, mods: { atkPct: num(bb.atk) }, tags: ['skill'] });
            battle.fx('summon', { x: doll.x, y: doll.y, id: doll.id, token: tokId });
            origamiFx(battle, doll, doll.defId === 'token_10022_kazema_shadow' ? 'kazema:t1token' : null);
            battle.after(TOKEN_ORIGAMI, () => { if (doll.alive && doll.deployed) origami(battle, doll); }, { owner: doll });
          },
          onEnd({ battle, unit }) {
            const d = unit.mem.doll;
            if (d && d.alive) battle.retreat(d, { reason: 'expired', permanent: true, dying: true });
            unit.mem.doll = null;
          },
        },
        skchr_kazema_1: {
          kind: 'instant', attack: { atkScale: num(bb.atk_scale, 1) },
          onAttack({ battle, unit }) {
            const loss = unit.s.maxHp * num(bb.hp_ratio);
            // (silent: kazema_s_1's DamageViaMaxHpRatio creates no effect)
            if (loss > 0 && unit.alive) battle.loseHp(unit, loss, { silent: true, source: unit, tags: ['skill'] });
          },
        },
      },
      talents: [{ install(battle, unit) {
        battle.on('dollSwap', ({ unit: u, form, fx }) => {
          if (u !== unit) return;
          if (form !== 'doll') {
            // kazema_switchend[audio] as Die_B ends (Die2Normal BuffAfterAffecting): the first clip of the switch back
            if (fx) Object.assign(fx, { k: [['kazema:normal', STAND_BEGIN]], kcut: 1 });
            return;
          }
          const dep = unit.deploySeq;
          battle.after(battle.eventWait(STAND_ORIGAMI, STAND_BEGIN), () => {
            if (!up(unit) || unit.deploySeq !== dep || !unit.trait.doll) return;
            origamiFx(battle, unit, 'kazema:t1');
            origami(battle, unit);
          }, { owner: unit, coroutine: true, late: true });
        }, { owner: unit });
      } }],
    };
  },
};
