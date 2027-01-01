// server/sim/snapshot.js — compact serialization for clients (DESIGN §8.2).
//
// b.snap  = { fieldId, t, units: [[id, x, y, hp, maxHp, sp, spMax, flags, anim]], dp, killed, total, resolved }
//   (sp / spMax of a summon with a life bar — unit.countdown, content/tokens.js startCountdown — are the seconds of its life
//   left / its whole life)
// UnitInfo = { id, kind, side, ownerId, defId, name, tier, golden, spine, avatar, x, y, facing, dir, maxHp, motion?, boss?, uid?,
//   form?, swim?, skillIndex?, skillToggle?, skillId?, moduleId?, items?, standInFor?, diy?, skin?, lifeBar?, status? }  (skin = the owning player's outfit skinId — a
//   summon its owner operator's, which the client maps to the summon's own outfit through that skin's tokenSkinMap:
//   display only, docs/rules/upstream.md 「오퍼레이터 스킨」; standInFor = the replaced operator's charId of a 补位
//   stand-in; diy = a 自选 piece's pick { charId, skillIndex, uniEquipId } — defId is its slot, spine / avatar the operator's;
//   form = the unit's current model form — an enemy's, content/enemies/helpers.js setForm:
//   掠海漂移体 'crawl', 暴鸰 'bombed', 转译基底·α's forms, 伊利昂的木驮兽's riders 'half' / 'full' …; a 傀儡师 fighting as its
//   替身 'doll', professions.js — a view built after the change, a field opened mid-battle, draws it: render/units.js FORMS,
//   SKIN_FORMS)
//   dir = 'UP'|'RIGHT'|'DOWN'|'LEFT' (allies: the deploy direction, sim/dir.js); facing = its horizontal sign (±1).
//   items = an ally operator's equipped item ids (absent without any).
//   status = the statuses it holds, [key, sourceId, info] each (battle/status.js statusesOf): a view heard none of their events
//   when it opens mid-battle, nor of a buff given before the unit's 'spawn' (an item's as the battle is made).
// flags bits & anim codes come from shared/constants.js (UF / ANIM); an enemy's stealth bit = its 隐匿 is on (not while it
// is blocked or revealed, nor in the seconds after a block before it hides again — targeting.js enemyStealthed), an
// ally's = 隐匿 / 迷彩 whatever it blocks.

import { UF, ANIM } from '../../shared/constants.js';
import { DIE_ANIM_TIME, ATTACK_ANIM_TIME, DEPLOY_ANIM_TIME } from './constants.js';
import { enemyStealthed } from './targeting.js';
import { ownStun } from './buffs.js';
import { statusesOf } from './battle/status.js';
/** @import { Unit } from './units.js' */

/** @param {number} v */
const r2 = (v) => Math.round(v * 100) / 100;
/** @param {number} v */
const r1 = (v) => Math.round(v * 10) / 10;

/** Static per-unit info sent on spawn / in m.field. @param {Unit} u */
export function unitInfo(u) {
  const d = u.def || {};
  return {
    id: u.id,
    kind: u.kind,
    side: u.side,
    ownerId: u.ownerId ?? null,
    defId: u.defId,
    name: u.name,
    tier: d.tier ?? (d.rank === 'BOSS' ? 3 : d.rank === 'ELITE' ? 2 : 1),
    golden: !!d.golden,
    spine: d.spine ?? d.charId ?? u.defId,
    // operator skins: the owner's skinId, absent without one (undefined: a match without skins sends what it sent)
    skin: u.side === 'ally' && typeof u.skin === 'string' ? u.skin : undefined,
    avatar: d.avatar ?? d.charId ?? u.defId,
    x: r2(u.x),
    y: r2(u.y),
    facing: u.facing ?? 1,
    dir: u.dir ?? 'RIGHT',
    // the side an enemy its walk does not turn faces now (units.js faceLr; the event 'face' as it turns)
    faceLr: u.faceLr ?? undefined,
    maxHp: Math.max(1, Math.round(u.s.maxHp)),
    motion: u.motion === 'FLY' ? 'FLY' : undefined,
    boss: u.isBoss ? true : undefined,
    // a walking ally built from an enemy record (content/bonds/walker.js): the view draws it as that enemy (render/units.js
    // enemyModel) and its attacks with the enemy's effects (render/fxgame.js erec); defId is the record's key
    walks: u.walks ? true : undefined,
    // a 悬赏 card's enemy: the view keeps the 悬赏 mark over its head while it lives (render/fxgame.js stepBountyMarks). A split
    // or summoned child loses bountyId (content/enemies/helpers.js modsWithoutBounty), so it wears none
    bounty: u.side === 'enemy' && u.mods?.bountyId != null ? true : undefined,
    // the 赋予 card (临界, shared/ascensionCards.js) the enemy carries: the view plays its range effect (render/fxgame.js eauraFx)
    grant: u.side === 'enemy' && typeof u.mods?.grant === 'string' ? u.mods.grant : undefined,
    // an enemy whose record has the talent Swim (潜水员; content/enemies/element.js kitDeepsea asks the same record): how deep the
    // view sinks it in deep water (render/units.js deepSink). Read from the record, not from its 'ab:swim' buff: that comes
    // with the talent's 0.2 s check, and the 'spawn' event goes out before the kit is attached
    swim: u.side === 'enemy' && d.talent?.['Swim.atk'] != null ? true : undefined,
    // the unit's current model form (an enemy's content/enemies/helpers.js setForm, a 傀儡师's 替身 — render/units.js FORMS): a
    // view built mid-battle (fieldMeta — a watched teammate's field, 联防 observers, a reconnect) starts on that clip set
    form: typeof u.form === 'string' ? u.form : undefined,
    uid: u.uid ?? undefined,
    // DESIGN §16: the equipped skill's index (the renderer / audio pick that skill's Spine clip and sound)
    // a toggle skill's state is no skill period: its SP bar stays the charge while UF.SKILL is on (render/units.js)
    skillToggle: u.side === 'ally' && d.skill?.cast?.toggle === 1 ? 1 : undefined,
    skillIndex: u.side === 'ally' && Number.isInteger(d.skill?.index) ? d.skill.index : undefined,
    // a summon's skill id when the data has the projectile its skill's ability fires (`skillShots`: 打字机's S2 copy) — the view
    // flies its skill attack on that record (render/fx/speeds.js opShot, as ai.js tokenSkillShot)
    skillId: u.kind === 'token' && d.skillShots && typeof d.skill?.id === 'string' && d.skill.id in d.skillShots ? d.skill.id : undefined,
    // DESIGN §16: an elite ally's equipped module (uniEquipId | 'none'; display only — a teammate's unit in a shared
    // field shows its owner's module in the detail card)
    moduleId: u.side === 'ally' && d.golden && typeof d.loadout?.moduleId === 'string' ? d.loadout.moduleId : undefined,
    // (2026-11-03) the module the unit fights with (its def's record `module` when active: an elite's choice, a 补位 stand-in's
    // or a 自选 pick's on the elite form) — its effects (render/fxgame.js: the module's deploy effects, equipVariant)
    equip: u.side === 'ally' && u.kind === 'op' && d.raw?.module?.active && typeof d.raw.module.id === 'string' ? d.raw.module.id : undefined,
    // an ally operator's equipped item ids (display: a 变形同构体 wearer counts for the bond it grants — the bond popup's
    // member list and the detail card's bond chips of a teammate's unit)
    items: u.side === 'ally' && u.kind === 'op' && Array.isArray(u.items) && u.items.length ? [...u.items] : undefined,
    // 补位: the replaced operator's charId when the chess fights as its stand-in (spine / avatar are the stand-in's; the
    // detail card composes the stand-in record, shared/standIn.js standInRecord)
    standInFor: u.side === 'ally' && u.kind === 'op' && typeof d.standInFor === 'string' ? d.standInFor : undefined,
    // 自选: the pick of a DIY slot's piece (the detail card composes its record, shared/diy.js diyRecord)
    diy: u.side === 'ally' && u.kind === 'op' && d.diyFor && d.loadout?.diy ? { ...d.loadout.diy } : undefined,
    // 0.2.2: an ally operator's potential below 6 and its 练度 tier (a teammate's unit shows ITS owner's numbers; absent:
    // full potential, no 练度 — a stand-in, a prototype 自选 pick)
    potential: u.side === 'ally' && u.kind === 'op' && d.loadout?.potentialIsDefault === false ? d.loadout.potential : undefined,
    cultivate: u.side === 'ally' && u.kind === 'op' && Number.isInteger(u.cultivate) ? u.cultivate : undefined,
    // a summon whose SP bar is its life (data `lifeBar`, content/tokens.js startCountdown): 'cast' — the official cast slider
    // (SpShowBuff without `_isSkillCountDown`: 机动盾牌) — or 'sp' (render/units.js)
    lifeBar: d.lifeBar === 'cast' || d.lifeBar === 'sp' ? d.lifeBar : undefined,
    status: statusesOf(u),
  };
}

/** Status flag bitmask. @param {Unit} u */
export function flagsOf(u) {
  const f = u.s.flags;
  let bits = 0;
  if (u.side === 'enemy' ? !!u.blockedBy : u.blocking.length > 0) bits |= UF.BLOCKED;
  // (a stun beside a freeze shows too: the client's unit is in its StunState then, docs/rules/render.md 「아군 기절 모션」)
  if (f.stun && !f.sleep && (!(f.freeze || f.nightmare) || ownStun(u))) bits |= UF.STUNNED;
  if (f.freeze) bits |= UF.FROZEN;
  // 隐匿 or 迷彩 (buffs.js camou), shown the see-through way. An ally keeps it while blocking (targeting.js
  // canTargetAlly); an enemy's 隐匿 is off while it is blocked or revealed and until it hides again after a block (PRTS
  // 作战机制 §隐匿 "在被阻挡时开关会被关掉从而失去隐匿，阻挡状态解除后3s开关重新被开启"; targeting.js enemyStealthed): a
  // blocked 逐火 余烬 is drawn solid while the team beats it, and for 3 s after it slips away
  if (u.side === 'enemy' ? (f.stealth && enemyStealthed(u)) || f.camou : f.stealth || f.camou) bits |= UF.STEALTH;
  if (f.camou && !(u.side === 'enemy' ? f.stealth && enemyStealthed(u) : f.stealth)) bits |= UF.CAMOU; // 迷彩 icon
  if (u.skill && u.skill.active && u.skill.kind !== 'passive') bits |= UF.SKILL;
  if (u.s.shield > 0 || /** @type {{ shieldHits: number }[]} */ (u.buffs).some((b) => b.shieldHits > 0)) bits |= UF.SHIELD;
  if (f.invulnerable) bits |= UF.INVULN;
  if (f.cold) bits |= UF.COLD;
  if (f.sleep) bits |= UF.SLEEP;   // (a 噩梦 is no sleep: the view draws it by its 'nightmare' status, render/fxstatus.js STATUS_FX)
  if (u.motion === 'FLY') bits |= UF.FLYING;
  if (f.liftoff) bits |= UF.LIFTOFF;   // 起飞: drawn at the flyers' height
  return bits;
}

/**
 * An ally under a stun, freeze or sleep whose state machine has not gone to that state yet, so its clip plays on: the born state
 * asks only as it ends (`BornState.OnTick`), the Skill state of a protected cast only once its ability has spelled (skills.js
 * keepsState). A walking ally is an enemy of the client's, without these states. docs/rules/render.md 「아군 기절 모션」.
 * @param {Unit} u @param {number} t
 */
const stunWaits = (u, t) => u.side === 'ally' && !u.walks && (t < (u.bornUntil ?? -Infinity) - 1e-9 || !!u.skill?.keepsState);

/** Animation code: STUN = the unit is in the state of a stun, freeze, sleep or levitation (the flags say which). @param {Unit} u @param {number} t */
export function animOf(u, t) {
  if (!u.alive) return ANIM.DIE;
  if (u.s.flags.stun && !stunWaits(u, t)) return ANIM.STUN;
  if (t - u.deployedAt < DEPLOY_ANIM_TIME && u.side === 'ally' && u.quietDeployAt !== u.deployedAt) return ANIM.DEPLOY;
  if (u.side === 'ally' && u.s.flags.kitMove) return ANIM.MOVE;   // a kit's flight (予愿安洁莉娜 S3: her Move clip)
  if (t < (u.skillAnimUntil ?? -1)) return ANIM.SKILL;
  if (t - u.lastAttackAt < ATTACK_ANIM_TIME) return u.skill && u.skill.active && u.skill.kind !== 'passive' ? ANIM.SKILL : ANIM.ATTACK;
  if (u.side === 'enemy' && u.moving && !u.blockedBy) return ANIM.MOVE;
  if (u.walks && u.moving) return ANIM.MOVE;   // a walking ally built from an enemy record (content/bonds/walker.js)
  return ANIM.IDLE;
}

/**
 * The speed an enemy's walk clip is asked for, before the key table's `speed` (the view's move role multiplies that in):
 * the client's `Enemy.PlayMoveAnim` — with the prefab's `_keepMoveAnimScale` (data `moveScale.keep`) only `animSlowDown`,
 * else the move speed attribute's value ÷ its raw value (`_scaleMoveBySpeed`, `moveScale.bySpeed`: the move speed itself)
 * × `animSlowDown`, clamped into `_scaleMoveAnimationRange` when that is not (0, 0) (`moveScale.range`); `Enemy
 * .OnAttributeDirty` plays it again whenever an attribute changes while it walks. `animSlowDown` is the SLOW_DOWN attribute,
 * which the sim has none of: 1. The raw value is the enemy record's speed, without the round's speed multiplier: in the
 * client that one is a buff (the round effect's `env_gbuff_new` `enemy_move_speed_mul`, a MOVE_SPEED MULTIPLIER), so an
 * enemy walks its clip faster under it too. The prefab's fields: data `moveScale` (tools/build-data.mjs moveScaleOf).
 * docs/rules/render.md 「적 키 표의 재생 배율」 걷기. @param {Unit} u
 */
export function walkScale(u) {
  // (the enemy's data record: simdata.js normalizeEnemy keeps it as `raw`)
  const ms = /** @type {{ raw?: { moveScale?: { keep?: boolean, bySpeed?: boolean, range?: [number, number] } } }} */ (u.def || {}).raw?.moveScale;
  if (ms?.keep) return 1;
  const v = u.s.moveSpeed;
  const raw = /** @type {{ moveSpeed?: number } | null} */ (u.def)?.moveSpeed ?? u.base.moveSpeed;
  let k = ms?.bySpeed ? v : raw > 0 ? v / raw : 1;
  if (ms?.range) k = Math.min(ms.range[1], Math.max(ms.range[0], k));
  return Number.isFinite(k) && k > 0 ? k : 0;
}

/** Snapshot tuple for one unit. @param {Unit} u @param {number} t */
export function unitTuple(u, t) {
  const sk = u.skill;
  let spMax = sk && !sk.noSkill ? sk.spCost : 0;
  let sp = sk && !sk.noSkill ? sk.sp : 0;
  if (sk && sk.active && sk.isTimed) {
    // show remaining duration/ammo as a draining bar — ammo out of the activation's real total (base + bullets added:
    // 拉特兰, 逃犯引渡手续, refills; community report #35), so every bullet shortens it
    if (sk.kind === 'ammo') sp = spMax * (sk.ammoLeft / Math.max(1, sk.ammoMax || sk.ammo || 0, sk.ammoLeft));
    else if (Number.isFinite(sk.timeLeft) && sk.duration > 0) {
      if (spMax === 0) spMax = sk.duration;
      sp = spMax * (sk.timeLeft / sk.duration);
    }
  }
  if (u.lpAmmo) { sp = u.lpAmmo.left; spMax = u.lpAmmo.max; } // an enemy's bullets (content/enemies/helpers.js spAmmo)
  // a summon's life bar (机动盾牌: content/tokens.js startCountdown) takes the SP bar, as the official HUD's SpShowBuff does
  // (Character.get_hudPluginMask: a shown buff before the skill) — the seconds left of its whole life
  const cd = u.alive ? u.countdown : null;
  if (cd) { spMax = r1(Math.max(0.1, cd.until - cd.from)); sp = Math.max(0, Math.min(spMax, cd.until - t)); }
  // hp is rounded up (a living unit never shows 0) but never above the rounded max HP — the official HP bar is the HP
  // (Unit.get_hpToShow = Entity.hp), never a summon's life
  const maxHp = Math.max(1, Math.round(u.s.maxHp));
  const hp = u.alive ? Math.min(Math.max(1, Math.ceil(u.hp)), maxHp) : 0;
  return [u.id, r2(u.x), r2(u.y), hp, maxHp, r1(sp), spMax, flagsOf(u), animOf(u, t)];
}

/** Units included in a snapshot: deployed & visible, plus recently dead ones (DIE animation).
 * @param {Iterable<Unit>} units @param {number} t */
export function snapshotUnits(units, t) {
  const out = [];
  for (const u of units) {
    if (u.offField) continue;
    if (u.alive && u.deployed) out.push(unitTuple(u, t));
    else if (!u.alive && t - u.deathAt < DIE_ANIM_TIME && u.deathAt > -Infinity) out.push(unitTuple(u, t));
  }
  return out;
}
