// public/js/render/app/info.js — battle-unit info handed to a view, and which deaths draw particles.

/**
 * 'die' reason of an operator that enters the battle already knocked out — a 联防 helper's operator down at the end of
 * its own combat, deployed and forced out at once (server/sim/constants.js FORCED_EXIT, user playtest #5 item 2): its
 * view goes straight to the held knocked-down pose (UnitView.die(true)) without the death burst; b.snap `down` keeps it.
 */
export const FORCED_EXIT = 'forcedExit';

/**
 * Generic death particles for a battle unit's 'die' event: never for stage devices, nor for a summon used up by its
 * own effect (user playtest #2 item 4: 香槟炸弹's blast — sim fx `{ consumed: true, id }` before its 'die' — is its end,
 * not a knock-out), nor for an end that is no death (`dead` false: shared/protocol.js dieIsDeath —
 * a silent withdrawal, an operator entering the battle knocked out).
 * @param {{ kind?: unknown } | null | undefined} info the view's info (renderInfo) @param {boolean} [consumed] @param {boolean} [dead]
 */
export const showsDeathFx = (info, consumed = false, dead = true) => !consumed && dead && info?.kind !== 'device';

/**
 * A UnitInfo as renderInfo reads it: the wire types sim snapshot.js unitInfo writes for the fields copied as they are,
 * `unknown` for the ones checked here.
 * @typedef {{ id?: unknown, uid?: unknown, kind?: string, side?: unknown, ownerId?: number | string | null, defId?: string,
 *   name?: string, tier?: number, golden?: unknown, spine?: string | null, avatar?: string | null, facing?: unknown, motion?: string,
 *   diy?: { charId?: unknown, skillIndex?: unknown, uniEquipId?: unknown } | null, [key: string]: unknown }} RenderInfoSource
 */

/**
 * The views' info of a battle unit from its UnitInfo (m.field / fieldMeta `units`, a 'spawn' event; snapshot.js
 * unitInfo), sanitised; null for a malformed entry. `form` — the unit's current model form (an enemy's, content/enemies.js
 * setForm: 转译基底·α's forms, a 逐火 余烬, a leader after its 重生, 掠海漂移体's crawl; a 傀儡师 fighting as its 替身, sim
 * professions.js) — makes a view built mid-battle (a teammate's
 * field watched later, 联防 observers, a reconnect, server-run watchers: no fx of the change is replayed) start on that
 * clip set (render/units.js FORMS); it used to be dropped here, so such views drew the first form (player report #5).
 * Every UnitInfo field is kept or listed with its reason (test/render/render-info-fields.test.js): a field dropped here
 * reaches tests that build views by hand but never a real match (`walks`, then `bounty` and `equip`).
 * @param {RenderInfoSource} u a UnitInfo
 */
export function renderInfo(u) {
  if (!u || typeof u !== 'object' || (typeof u.id !== 'number' && typeof u.id !== 'string')) return null;
  return {
    id: u.id, uid: typeof u.uid === 'number' ? u.uid : null, kind: u.kind || 'enemy', side: u.side === 'ally' ? 'ally' : 'enemy', ownerId: u.ownerId ?? null,
    defId: typeof u.defId === 'string' ? u.defId : '', name: u.name ?? '', tier: u.tier ?? 1, golden: !!u.golden, spine: u.spine ?? u.defId ?? null,
    avatar: u.avatar ?? u.defId ?? null, x: Number(u.x) || 0, y: Number(u.y) || 0, facing: u.facing === -1 ? -1 : 1,
    maxHp: Number(u.maxHp) || 1, boss: !!u.boss, motion: u.motion,
    // deploy direction of allies (UnitInfo.dir, DESIGN §3): the model (Back for UP, mirrored for LEFT) and the
    // ground wedge follow it; absent = unknown (legacy frames) → derived from `facing`, no wedge
    dir: typeof u.dir === 'string' ? u.dir : undefined,
    // the side (±1) of an enemy its walk does not turn (UnitInfo.faceLr: 圆仔): the view keeps it until a 'face' event
    faceLr: u.faceLr === -1 || u.faceLr === 1 ? u.faceLr : undefined,
    // the unit's current model form (UnitInfo.form: an enemy's mode, a 傀儡师's 替身): the view starts in it (UnitView reads info.form)
    form: typeof u.form === 'string' ? u.form : undefined,
    // a walking ally built from an enemy record (UnitInfo `walks`: 规程's 莱塔尼亚 summons, 谢拉格's giant — sim snapshot.js
    // unitInfo): drawn as that enemy (render/units.js enemyModel, fxgame.js erec). 2026-11-12: it was dropped here, so a
    // real match drew them as plain summons — only views built straight from UnitInfo in tests saw it
    walks: u.walks === true ? true : undefined,
    // a 悬赏 card's enemy in 规程 (UnitInfo `bounty`, match/waves.js markBounties): fxgame.js stepBountyMarks keeps the 悬赏
    // mark over its head. 2026-11-29: it was dropped here, so no real match drew the mark (docs/rules/fx.md 「규정 수배 적
    // 머리 위 표식」)
    bounty: u.bounty === true ? true : undefined,
    // the 赋予 card an enemy of a 临界 match carries (UnitInfo `grant`): its range effect (fxgame.js eauraFx)
    grant: typeof u.grant === 'string' && u.grant ? u.grant : undefined,
    // an enemy with the talent Swim (UnitInfo `swim`: 潜水员): it sinks less in deep water (render/units.js deepSink)
    swim: u.swim === true ? true : undefined,
    // the module an ally operator fights with (UnitInfo `equip`): its deploy effects and equipFx variants (fxgame.js
    // moduleFx, equipVariant). 2026-11-29: it was dropped here, so a real match drew no module effect
    equip: typeof u.equip === 'string' && u.equip ? u.equip : undefined,
    // 0.2.2: a teammate operator's potential below 6 and its 练度 tier (UnitInfo `potential` / `cultivate`): the detail card
    // of a tapped battle unit shows its owner's numbers (ui/gameLogic/loadout.js). 2026-11-29: dropped here before
    potential: typeof u.potential === 'number' && Number.isInteger(u.potential) ? u.potential : undefined,
    cultivate: typeof u.cultivate === 'number' && Number.isInteger(u.cultivate) ? u.cultivate : undefined,
    // DESIGN §16 loadout of an ally (UnitInfo.skillIndex / moduleId): the Spine actor plays that skill's clip, and a
    // tap hands them to the detail card (a teammate's unit shows its owner's skill / module)
    skillIndex: typeof u.skillIndex === 'number' && Number.isInteger(u.skillIndex) ? u.skillIndex : undefined,
    // a summon's skill whose ability fires a projectile of its own (UnitInfo.skillId: 打字机's S2 copy — fx/speeds.js opShot)
    skillId: typeof u.skillId === 'string' ? u.skillId : undefined,
    moduleId: typeof u.moduleId === 'string' ? u.moduleId : undefined,
    // Scouted hand and temp units have details but no field attack range.
    area: typeof u.area === 'string' ? u.area : undefined,
    // the ally's equipped item ids (UnitInfo.items, DESIGN §16 / §21.11): the detail card needs them for a teammate's
    // unit (resolveDetail `unitItems` → the read-only 装备 section and the 变形同构体 pairing chips); the owner's own
    // unit takes its items from the piece instead, so only other players' boards ever read this field
    items: Array.isArray(u.items) ? u.items.filter((x) => typeof x === 'string') : undefined,
    // 0.2.0 补位: the replaced operator's charId of a chess fighting as its stand-in (UnitInfo.standInFor; spine / avatar /
    // name are already the stand-in's) — the detail card and the view's data lookups (attack interval, splash FX) follow it
    standInFor: typeof u.standInFor === 'string' && u.standInFor ? u.standInFor : undefined,
    // 0.2.0 自选编队: the pick of a DIY slot's unit (UnitInfo.diy { charId, skillIndex, uniEquipId }; spine / avatar / name
    // are already the operator's) — the detail card composes the operator from it, the data lookups follow it
    diy: u.diy && typeof u.diy === 'object' && typeof u.diy.charId === 'string'
      ? { charId: u.diy.charId, skillIndex: typeof u.diy.skillIndex === 'number' && Number.isInteger(u.diy.skillIndex) ? u.diy.skillIndex : null, uniEquipId: typeof u.diy.uniEquipId === 'string' ? u.diy.uniEquipId : null }
      : undefined,
    // operator skins (UnitInfo.skin: the owning player's skinId, a summon its owner operator's): display only — the view
    // draws it when the skin gate lets it (render/skin-gate.js, docs/rules/render.md 「스킨 렌더 게이트」)
    skin: u.side === 'ally' && typeof u.skin === 'string' && u.skin ? u.skin : undefined,
    // a summon whose SP bar is its life (UnitInfo `lifeBar`, sim snapshot.js unitInfo): 'cast' draws it as the official
    // cast slider (render/units.js lifeCast — 机动盾牌)
    lifeBar: u.lifeBar === 'cast' || u.lifeBar === 'sp' ? u.lifeBar : undefined,
  };
}

/**
 * 2026-11-12 (docs/rules/fx.md 「규정 액티브 전략의 표식·칸 이펙트」): a device made of an enemy record `rec` (宝藏探机's chest
 * enemy_9038_achest — the client's ally unit) as the view draws it: the walking-ally path (`walks`: that enemy's model, size
 * and bindings, an ally's bars) with the record's model and names. Any other unit (no record) unchanged — a DeviceView box.
 * @template {{ kind?: unknown, name?: unknown, defId?: unknown } | null | undefined} I
 * @param {I} info the view's info (renderInfo) @param {{ name?: unknown, spine?: unknown, iconId?: unknown, avatar?: unknown } | null | undefined} rec
 */
export function deviceAsEnemy(info, rec) {
  if (!info || info.kind !== 'device' || !rec || typeof rec !== 'object') return info;
  return { ...info, walks: true, name: info.name || rec.name || info.defId, spine: rec.spine || info.defId, avatar: rec.iconId || rec.avatar || info.defId };
}
