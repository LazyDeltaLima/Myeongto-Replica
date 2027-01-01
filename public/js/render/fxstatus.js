// render/fxstatus.js — local patch (docs/LOCAL-PATCH.md 「전투 화면 UI」 ⑤): the official status effects on battle units.
//
// The client shows a status by an effect prefab, not an icon row (maintainer captures 9 / 10: a snowflake over 寒冷 enemies,
// the ice block of 冻结, a fist over 战栗; 隐匿 / 迷彩 have no icon). The prefabs live in battle/prefabs/effects/buff.ab and
// common.ab (extracted by tools/local-extract/fx_extract.py --bundle buff / common); each is a loop ( _isLoop 1) placed at
// its `_spawnLocation` (EN client data: 1 feet, 2 body / HIT point, 4 head, 5 ground centre). The client maps no status to a
// prefab: the buff that gives the status names its effect (`overrideEffectKey` — its own, or its buff table row's when
// `loadFromDB`), so the rows below are the effects of the shared buffs, and a buff with an effect of its own draws that
// instead (HINT_FX, SOURCE_FX, SKILL_HIDDEN). `Consts.COMMON_EFFECT_PREFIX` ('common_') is no part of it: only
// `CharacterSkinHooker.GatherEffectsBlackList` reads it (the effects a skin does not replace):
//   stun 晕眩 → buff_stun (head)              freeze 冻结 → by its client buff: FROZEN_FX (2026-10-31)
//   cold 寒冷 → buff_cold (head)              sleep 沉睡 → buff_sleep (body)
//   silence 沉默 → buff_silence (head)        fear 恐惧 → common_buff_fear (head)
//   tremble 战栗 → common_buff_thrill (head, the fist — maintainer capture 10)   disarm 缴械 → common_disarm_icon (head)
//   sluggish 迟缓 → buff_sluggish (feet)      aspdDown → buff_attack_speed_reduction_01 (feet)
//   weaken 虚弱 / slow 减速 → none (2026-12-25, official client: no row of the client buff table and no template gives an ATK cut
//     or a slow an effect; the few buffs that name buff_weak / buff_slowdown do it themselves — HINT_FX, SOURCE_FX slow, a buff
//     named after its client key)               nightmare 噩梦 → common_nightmare_debuff (feet — the buff table row `nightmare`)
//   defDown → buff_defdown (head)             resDown → buff_magic_resistance_down (head)
//   levitate 浮空 → common_levitate_01 (ground)
//   palsy 麻痹 → common_061_numb_01 / _02 / _03 by its stacks (head; STACK_FX — the client buff palsy[stack])
//   fragile 脆弱 (all kinds) → none (maintainer decision 2026-10-31): the client buff table's weak rows name no
//     effect but weak[limit] (坚守's thorn, 暴露 — HINT_FX / KEY_FX buff_weak[limit]); the common 'buff_ fragile_01' drawn
//     until then is named by no buff of this mode (only the sktok_mine / sktok_dqmine tokens' take_damage_scale_up[mine])
//   stealth 隐匿 → common_invisible on both sides (feet; its ColorModifier greys the model to α .894 — units.js) —
//     local patch (maintainer report 2026-10-07: a big green leaf on 望's stone on an 排气格栅 tile): the leaf was
//     common_stealth (texture common_leaf), which only the 生息演算 buildings use (trap_405/406/459 talents' overrideEffectKey);
//     an operator's own 隐匿 is common_invisible (skchr_milu_1 overrideEffectKey, dynamicabilities Invisible); a tile's 隐匿
//     is its tile buff's own effect (KEY_FX 'terrain:smog' / 'terrain:grassland', 2026-11-17), common_invisible only
//     beside it when another 隐匿 is known       camou 迷彩 → common_buff_micai_01 (body: the one the shared 迷彩 buffs name)
//   lemuen:wanted 通缉 (蕾缪安's talent) → lemuen/lemuen_talent_buff_01 (head: its _spawnLocation 4)
//   reed2:scorch 灼痕 (焰影苇草's talent) → reed2/reed2_debuff_01 (body: its _spawnLocation 2)
//   talent:archet_shield 铁弦 (空弦's 护盾 layer) → archet/archet_buff_01_start (feet: its _spawnLocation 1)
// Beyond this table the client has no status effect of its own: every buff names its effect (`overrideEffectKey`, client
// `Entity.AddBuffEffect`), and a status with none shows nothing — no 无敌 / 束缚 / 护盾 / 嘲讽 badge (EN buff templates: 21
// of 46 INVINCIBLE buffs, 12 of 22 UNMOVABLE, 42 of 110 shield buffs carry none; `common_invincible_0N`,
// `common_unmovable_01`, `common_shield_01` belong to single enemies / one 装备 / 凯恩's S2). SOURCE_FX / KEY_FX / LAYER_FX / STACK_FX
// below draw the effects of the buffs this fork's statuses stand for, by the applier or the buff key
// (docs/rules/ui.md ⑤ 「버프 이펙트」). The drawn status icons (units.js _iconKeys) are only the fallback while the effect
// layer is off (quality 'low', no WebP, no extracted effects: `view._statusIcons`, maintainer decision 2026-10-14).
// Synced once per frame from the views' flags and 'status' keys (render/app.js).

import { UF } from '../../../shared/constants.js';
import { cite } from './fx/cite.js';
import { whenPlays } from './fx/conds.js';

/** @import { WhenRow } from './fx/conds.js' */
/**
 * A status effect spec: [bundle, prefab — or `{ tpl, when? }`, the client key of a `keyed` spec —, height share (0 feet,
 * .5 body, HEAD head) or OWN, hold (s: frozen there), kept]; a PlaySpec names its prefab.
 * @typedef {{ readonly tpl: string, readonly when?: Readonly<import('./fx/conds.js').FxState> }} KeyRef
 * @typedef {readonly [bundle: string, prefab: string | KeyRef, frac: number | string, hold?: number | null, kept?: boolean]} FxSpec
 * @typedef {readonly [bundle: string, prefab: string, frac: number | string, hold?: number | null, kept?: boolean]} PlaySpec
 */
/**
 * What the client needs of a status (statusSource; `max` / `mid` with a kit's fx 'stacks').
 * `next`: the same status by another buff at the same time, which the client draws beside this one's.
 * @typedef {{ src?: string | null, id?: unknown, def?: string | null, fx?: unknown, n?: number, max?: unknown, mid?: unknown, next?: StatusFrom | null }} StatusFrom
 */
/**
 * The loaded plays.json (tools/build-fx-plays.mjs): client key → what its buffs hold (`held`), create once (`once`) and as
 * they end (`end`), a projectile's trail and hit, what they hold behind conditions (`when`), its bundle (`b`) and whether a
 * kit's buff wears it (`worn`).
 * @typedef {{ held?: string[], end?: string[], once?: string[], trail?: string[], hit?: string[], when?: WhenRow[], b?: string,
 *   worn?: unknown }} PlaysKey
 * @typedef {{ keys?: Record<string, PlaysKey> }} Plays
 */
/**
 * What these syncs read and set on a unit view (render/units.js UnitView).
 * @typedef {object} StatusView
 * @property {number} flags UF bits
 * @property {number} charge
 * @property {number} sp
 * @property {number} spMax
 * @property {unknown} [isEnemy]
 * @property {unknown} [alive]
 * @property {unknown} [prep]
 * @property {unknown} [remove]
 * @property {{ spine?: string, defId?: string, skillIndex?: number, side?: string }} [info]
 * @property {Set<string>} [statuses]
 * @property {Map<string, StatusFrom | null>} [statusFrom] status key → statusSource()
 * @property {number} [visFacing]
 * @property {number} [facing]
 * @property {unknown} [_fxSkillOn]
 * @property {boolean} [_fxReady]
 * @property {number} [_fxSouls]
 * @property {unknown} [_statusIcons]
 * @property {Set<string>} [_fxStatusOn]
 * @property {Map<string, unknown>} [_fxStatusBy]
 * @property {Set<string>} [_fxTint] of `_fxStatusOn`, the effects that colour the model (COLOR_MODIFIER_FX)
 */
/**
 * An enemy's own buff effects (fxgame.js enemyBuffFx).
 * @typedef {{ on: readonly PlaySpec[], ends?: Map<string, readonly PlaySpec[]>, once?: Set<string> }} EnemyBuffs
 * @typedef {(view: StatusView, kind: string, tag?: string | null) => EnemyBuffs | null} EnemyBuffFn
 */
/** A skill's ReadySkillEffect (fxmap.js readySpecs). @typedef {{ stop: boolean, specs: readonly (readonly [string, FxSpec])[] }} ReadyFx */
/**
 * The effect layer's status calls these syncs use (render/fxgame.js).
 * @typedef {{
 *   statusOn(view: object, bundle: string, name: string, key: string, frac?: number | string, hold?: number | null,
 *     under?: boolean, once?: boolean, kept?: boolean, src?: object | null): void,
 *   statusOff(view: object, key: string, now?: boolean): void,
 *   statusReady(bundle: string, name: string): boolean,
 *   statusStandIn?(bundle?: string, name?: string): unknown,
 *   statusOnce?(view: object, bundle: string, name: string, src?: object | null): void,
 *   templateOnce?(view: object, name: string): void,
 *   statusLayer?(): unknown,
 *   enemyBuffFx?(view: object, kind: string, tag?: string | null): EnemyBuffs | null,
 *   plays?(): Plays | null,
 *   readyFx?(view: object): ReadyFx | null,
 *   summonFx?(view: object): SummonState | null,
 * }} StatusFxApi
 */

/** The client's HEAD_POINT sits a little over the drawn head (the 战栗 fist of capture 10 floats above it) [추정 share]. */
const HEAD = 1.1;
/**
 * 2026-10-23 (묶음 K2, docs/rules/fx.md 「바인딩 표」 「클라 키로 재생」): a spec naming the client key `key` in its prefab slot —
 * `[bundle, { tpl: key }, height, hold?]`: the prefabs that key's buff holds with no condition (tools/build-fx-plays.mjs
 * `held`, public/assets/local/fx/plays.json; specsOf), and what it creates as it ends (`end`: as END_FX). None without the file.
 * @param {string} key
 * @param {string} bundle
 * @param {number | string} frac
 * @param {[hold?: number]} rest
 * @returns {FxSpec}
 */
const keyed = (key, bundle, frac, ...rest) => Object.freeze(cite(key, /** @type {FxSpec} */ ([bundle, Object.freeze({ tpl: key }), frac, ...rest])));
/**
 * 2026-10-23 (묶음 K3): a `keyed` spec whose buff stands for every condition of its key's rows (`{ all: true }`, render/fx/conds.js):
 * the status is the buff those rows create, so their conditions (a dice roll, a damage filter, a stack count …) held — the key
 * holds one prefab or one condition set, never a choice between prefabs (test/render/fx-bindings.test.js).
 * @param {string} key
 * @param {string} bundle
 * @param {number | string} frac
 * @param {[hold?: number]} rest
 * @returns {FxSpec}
 */
const keyedAll = (key, bundle, frac, ...rest) => Object.freeze(cite(key, /** @type {FxSpec} */ ([bundle, Object.freeze({ tpl: key, when: ALL }), frac, ...rest])));
const ALL = Object.freeze({ all: true });
/**
 * status → [bundle, prefab, height share (0 feet, .5 body, HEAD head), hold (s: frozen there — local patch)]; `stealth` takes the side's prefab.
 */
export const STATUS_FX = Object.freeze(/** @type {Record<string, FxSpec>} */ ({
  stun: ['buff', 'buff_stun', HEAD], freeze: ['buff', 'buff_frozen', 0], cold: ['buff', 'buff_cold', HEAD],
  sleep: ['buff', 'buff_sleep', 0.5], silence: ['buff', 'buff_silence', HEAD], fear: ['common', 'common_buff_fear', HEAD],
  tremble: ['common', 'common_buff_thrill', HEAD], disarm: ['common', 'common_disarm_icon', HEAD],
  nightmare: ['common', 'common_nightmare_debuff', 0], sluggish: ['buff', 'buff_sluggish', 0], aspdDown: ['buff', 'buff_attack_speed_reduction_01', 0],
  defDown: ['buff', 'buff_defdown', HEAD], resDown: ['buff', 'buff_magic_resistance_down', HEAD],
  levitate: ['common', 'common_levitate_01', 0],
  stealth: ['common', 'common_invisible', 0], stealthAlly: ['common', 'common_invisible', 0], camou: ['common', 'common_buff_micai_01', 0.5],
  // local patch (maintainer report 2026-10-07): 蕾缪安's talent 跨境追缉许可 'lemuen:wanted' — the client's char_lemuen_range_aim[effect]
  // buff (overrideEffectKey lemuen_talent_buff_01, the crosshair on the wanted enemy) at the head (its _spawnLocation 4)
  // its systems loop in / pulse / out every 2.5 s; the maintainer (2026-10-07): once shown it stays — held at 2.0 s (the X steady)
  wanted: keyed('char_lemuen_range_aim', 'lemuen', HEAD, 2.0),
  // local patch (maintainer report 2026-10-07, video: orange X strokes on her marked enemies): 焰影苇草's 灼痕 'reed2:scorch' —
  // buff reed2_t_1 effectKey reed2_debuff_01, on the body (its _spawnLocation 2)
  scorch: keyedAll('reed2_t_1', 'reed2', 0.5),
  // 空弦's 铁弦 'talent:archet_shield' — its buff archet_t_2 carries overrideEffectKey archet_buff_01_start (EN charpack
  // char_332_archet Talents/2), a looping mesh at the feet (_spawnLocation 1) while the layer holds. Other 护盾 layers have
  // no buff effect (凯尔希·思衡托's kalts2_t_2[shield]: effectKey "", overrideEffectKey null — CN client)
  archet_shield: keyed('archet_t_2', 'archet', 0),
}));
/** @type {Readonly<Record<string, string>>} */
const ALIAS = Object.freeze({ artsFragile: 'fragile', physFragile: 'fragile', elemFragile: 'fragile' });
/**
 * 2026-10-31: 冻结 is a BuffDB buff (gamedata buff_table, loadFromDB) whose row names its effect. On an operator (an enemy's
 * cold pair, e2c_freeze) buff_frozen at the feet — STATUS_FX.freeze. On an enemy (the operators' cold pair, c2e_freeze)
 * buff_frozen_to_enemy, an empty root whose two OnPlayEmitterIfs check the holder's motion mode as it plays: WALK
 * buff_frozen_to_walk (feet), FLY buff_frozen_to_fly (body) — since 2026-11-16 the extract reads them (node `onPlayIf`) and
 * fxgame.js stepOnEmit picks, each child at its own `_spawnLocation`. Until 2026-10-31 every 冻结 drew buff_autochess_frozen by
 * its name, which no buff of the client tables names.
 */
/** @param {{ isEnemy?: unknown }} v @returns {FxSpec} */
const frozenFx = (v) => (v.isEnemy ? FROZEN_ENEMY : STATUS_FX.freeze);

// ---- buff effects (docs/rules/ui.md ⑤ 「버프 이펙트」; EN buff templates, charpacks, [uc]skills.ab, 2026-10-14) ----------
// A spec is [bundle, prefab, height share] as STATUS_FX (spawn 1 feet / 5 ground → 0, 2 body → 0.5, 4 head → HEAD), or
// OWN for the prefab's own `_spawnLocation` (its special points too: fxgame.js statusOn); a `keyed` spec names the client
// key in the prefab slot (its rows give the prefabs). These effects are keyed by
// `bundle/prefab`: the client keeps one effect per name on a unit (Entity.AddBuffEffect refCounter).

/** A spec height: where the prefab's own `_spawnLocation` puts it (fxgame.js playStatus → lifted). */
export const OWN = 'own';
// (冻结 on an enemy: frozenFx above)
const FROZEN_ENEMY = Object.freeze(/** @type {FxSpec} */ (['buff', 'buff_frozen_to_enemy', OWN]));

/**
 * A catalogue status whose official buff depends on who applies it: status key → the applier's fx code (render/fxmap.js
 * fxBundleOf of its charId — the holder's own when the buff has no source) → spec, or { [buff `fx` hint]: spec } when only
 * one of the applier's buffs has an effect. An applier missing here draws nothing (the client's buff has no effect).
 */
export const SOURCE_FX = Object.freeze(/** @type {Record<string, Readonly<Record<string, FxSpec | Readonly<Record<string, FxSpec>>>>>} */ ({
  bind: Object.freeze({
    indigo: keyed('indigo_t[unmovable]', 'indigo', 0),   // charpack S2_T1/Talents/1
    billro: keyed('billro_s_2[enhance][root]', 'billro', 0),
    mizuki: keyed('mizuki_s_2[unmovable]', 'mizuki', 0),
    cetsyr: keyed('cetsyr_s_2[unmoveable]', 'cetsyr', 0),   // template, spawn 5
    ines: keyedAll('ines_t_1[enemy][unmove]', 'ines', 0.5),
    glady: keyed('skchr_glady_3/ChantAttack1', 'glady', 0),   // _activeBuffs[0]
    mlyss: keyedAll('mlyss_s_3[unmoveable]', 'mlyss_token', 0),   // the 流形's S3 bind
    phatm2: keyed('phatm2_s_1[unmove]', 'phatm2', 0),   // 酒神 S1 (2026-10-26): skchr_phatm2_1 `_activeBuffs`, spawn 5
    ethan: keyed('ethan_t_1', 'ethan', OWN),   // 伊桑 T1: `_additiveActiveBuffs` of the attacks
    frostl: keyed('frostl_s_2[frozen]', 'frostl', OWN),   // 霜叶 S2: skchr_frostl_2 `_additiveActiveBuffs`
    kichi: keyedAll('skchr_kichi_02[unmovable]', 'kichi', OWN),   // 키치세이 S2: kichi_skchr_02[debuff] CreateBuff, its second state
    // every bind of hers: S1's, 落英's (qiubai_t_2) and the module's (qiubai_e_003_t) are the one template qiubai_s_1[unmovable_effect]
    qiubai: keyedAll('qiubai_s_1[unmovable_effect]', 'qiubai', 0.5),
  }),
  // 抵抗: gnosis_t_2[effect] on the 谢拉格 operators (charpack Talents/2/karlan); 寒檀's is KEY_FX 'sntlla:born'
  resist: Object.freeze({ gnosis: keyed('gnosis_t_2[effect]', 'common', 0) }),
  // 禁疗: 史尔特尔's 余烬 surtr_t_2[withdraw] (charpack Talents/2; the sim buff has no source: the holder's code)
  healFree: Object.freeze({ surtr: keyed('surtr_t_2[withdraw]', 'surtr', 0) }),
  // (2026-10-24, 묶음 S6) 浮空 from 予愿安洁莉娜 S2: aglna2_s_2[enemy] gives a ground enemy (!CheckMotionMode FLY — the sim levitates
  // only those) aglna2_s_2[enemy][levitate], whose overrideEffectKey aglna2_levitate_01_emit stands for the common one. Another
  // applier keeps STATUS_FX's (STATUS_FALLBACK).
  // (2026-11-21) 浮空 from 오올헤약: her 浮空 buffs heyak_s_1[levitate] (S1) and heyak_s[levitate] (S2 / S3 hits) carry the
  // overrideEffectKey heyak_cyclone_01_emit — the buff's effect for as long as the 浮空 lasts (an emitting wrapper: its kid
  // heyak_cyclone_01 ends 0.2 s after it), in place of the common one; both keys hold the same prefab
  levitate: Object.freeze({
    aglna2: keyedAll('aglna2_s_2[enemy][levitate]', 'aglna2', 0),
    heyak: Object.freeze(cite(['heyak_s_1[levitate]', 'heyak_s[levitate]'], /** @type {FxSpec} */ (['heyak', Object.freeze({ tpl: 'heyak_s[levitate]', when: ALL }), OWN]))),
  }),
  // 诱导 from 圣聆初雪 S3: sbell2_s3[attract_core] creates sbell2_s3[attract_effect] (sbell2_skill_03_hint) on the enemy once its
  // pull to her (AddAttractToTargetNearestTileUseAbilitySelector) is set — the sim's 'attract' status, given only then
  attract: Object.freeze({ sbell2: keyedAll('sbell2_s3[attract_effect]', 'sbell2', 0) }),
  // (2026-10-24, 묶음 S11) 迷彩 by its buff: 维什戴尔's 魂灵之影 gives her token_wisdel_host[Camouflage] (token_wisdel_passive[to_host]
  // CreateBuffInRange, overrideEffectKey wisdel_camouflage_buff_01); 忍冬's S3 迷彩 vulpis_s_3[cam] carries none — its effect is
  // KEY_FX 'vulpis:camouShown', only while she blocks no one. Another applier keeps STATUS_FX's (STATUS_FALLBACK)
  camou: Object.freeze({ token_10035_wisdel_wward: keyed('token_wisdel_host[Camouflage]', 'wisdel', OWN), vulpis: Object.freeze(cite('vulpis_s_3[cam]', {})) }),
  // (2026-12-02) 减速 from 지에윈 S2's disc: skchr_bdhkgt_2 `_activeBuffs` bdhkgt_s_2 (overrideEffectKey bdhkgt_skill_02_dubuff_01)
  // on each enemy it hits. The other appliers' slows name no effect (阿斯卡纶 S2's ascln_s_2[enemy], 莫斯提马 T2's mostma_t_2,
  // 望 S2's stones — official client, 2026-12-25)
  slow: Object.freeze({ bdhkgt: keyed('bdhkgt_s_2', 'bdhkgt', OWN) }),
}));
/** SOURCE_FX statuses whose other appliers draw STATUS_FX's common effect (the client's buff without an override). */
const STATUS_FALLBACK = new Set(['levitate', 'camou']);

const BURN_BURST = keyed('ep_fire_magic_res_down', 'buff', 0.5);
// 2026-10-31: the client buff weak[limit] (脆弱 ×damage_scale for weak[limit] s), whose BuffDB row (gamedata buff_table:
// loadFromDB) names overrideEffectKey buff_weak[limit] — a loop over the head (spawn 4). Its users here: 坚守's thorn
// (act1autochess_bond_eff_stead[ex] CreateBuffById), 重装侦察兵 / 远眺 (enemy_tgshd_t, enemy_hummbd_t[expose] CreateBuff)
const WEAK_LIMIT = Object.freeze(cite('weak[limit]', /** @type {FxSpec} */ (['buff', 'buff_weak[limit]', OWN])));
/** (2026-12-25, official client) A 伏击客 AMB-X slow: the module part's aura buff of client key `key` names buff_slowdown. @param {string} key */
const AMBX_SLOW = (key) => Object.freeze(cite(key, /** @type {FxSpec} */ (['buff', 'buff_slowdown', OWN])));
/** 艾丽妮's 浮空, by the client key of the skill's buff. @param {string} key */
const IRENE_WIND = (key) => Object.freeze(cite(key, /** @type {FxSpec} */ (['irene', 'irene_wind_01', OWN])));
const EROSION_DOWN = keyed('ep_water_def_down', 'buff', HEAD);
// (each of the two keys' rows holds both prefabs: the holder picks — not by key)
const ANGEL2_SELF = Object.freeze(/** @type {FxSpec} */ (['angel2', 'angel2_skill_2_buff_01', 0]));
const ANGEL2_OTHER = Object.freeze(/** @type {FxSpec} */ (['angel2', 'angel2_skill_2_buff_02', 0]));
const CETSYR_HEAL = Object.freeze(/** @type {FxSpec} */ (['cetsyr', 'cetsyr_buff_02', OWN]));
const TOCKA_VISIT = Object.freeze(['tocka_skill_03_buff_01', 'tocka_skill_03_buff_02', 'tocka_skill_03_buff_03'].map((n) => Object.freeze(/** @type {FxSpec} */ (['tocka', n, OWN]))));
const HUMUS_PEAK = Object.freeze([Object.freeze(/** @type {FxSpec} */ (['humus', 'humus_buff_01', OWN])), Object.freeze(/** @type {FxSpec} */ (['humus', 'humus_buff_02', OWN]))]);
/** 帕拉斯 精力充沛 by the sim buff's `fxTag` bit (op-pallas.js PEAK_T1 1, PEAK_S3 2): T1's effect, S3's. */
const PALLAS_PEAK = Object.freeze([Object.freeze(/** @type {FxSpec} */ (['pallas', 'pallas_buff_01_start', OWN])), Object.freeze(/** @type {FxSpec} */ (['pallas', 'pallas_skill_03_buff_03', OWN]))]);
/**
 * Mon3tr T2 战术协同 on an ally (2026-11-03): monstr_t_2[atk_spd_up][effect] holds [eff_1] token_monstr_prosts_buff_01_2 /
 * [eff_1][r] _01 (the ASPD buff monstr_t_2[atk_spd_up]) or, while her S2 one [m2] holds, [eff_2] _02_2 / [eff_2][r] _02 —
 * the [r] ones while the ally faces right (CheckFaceLOrR RIGHT). [given under S1 / other, under S2][right, left].
 */
const MONSTR_T2 = Object.freeze([['token_monstr_prosts_buff_01', 'token_monstr_prosts_buff_01_2'], ['token_monstr_prosts_buff_02', 'token_monstr_prosts_buff_02_2']]
  .map((p) => Object.freeze(p.map((n) => Object.freeze(/** @type {FxSpec} */ (['monstr_token', n, OWN]))))));
/**
 * blower_s[atk]'s two effects: [ATK up, ATK down]. Their `_spawnLocation` is 4 HEAD_POINT, which the client reads from the
 * model's `FaceSwitcher/HeadPoint` — 400 skeleton units up on 219 of 222 operators whatever the model's height, so OWN drew
 * them about a tile over a short model's head (베토치키, on the next row's operator). Drawn over the drawn head as the other
 * head marks (HEAD) — maintainer decision 2026-11-18 (docs/rules/fx.md 「전장 #05 오리지늄 기류 발생 장치의 바람·기류 표식」).
 */
const WIND_BUFF = Object.freeze([Object.freeze(/** @type {FxSpec} */ (['wind', 'wind_buff_02', HEAD])), Object.freeze(/** @type {FxSpec} */ (['wind', 'wind_buff_01', HEAD]))]);
/**
 * An operator's skill that hides it by a buff with an effect of its own (official client: the skill prefab's `overrideEffectKey`):
 * charId code → the skill's index, whether it is 迷彩, the effect. The sim sends these as flags, without a status.
 * @type {Readonly<Record<string, { skill: number, camou: boolean, spec: FxSpec }>>}
 */
const SKILL_HIDDEN = Object.freeze({
  kroos2: Object.freeze({ skill: 0, camou: true, spec: Object.freeze(cite('kroos2_s_2[switch_mode]', /** @type {FxSpec} */ (['kroos2', 'kroos2_skill_01_buff', OWN]))) }),
  ines: Object.freeze({ skill: 1, camou: false, spec: Object.freeze(cite('ines_s_2', /** @type {FxSpec} */ (['ines', 'ines_skill_02_buff_01', OWN]))) }),
});
/** Whether `st` (a view's statuses) holds a tile 隐匿 (KEY_FX below): a 隐匿 it explains is drawn by it alone. @param {Set<string> | null | undefined} st */
const tileStealth = (st) => !!st?.has?.('terrain:smog') || !!st?.has?.('terrain:grassland');
/** … a 迷彩 whose buff has its own effect without the 迷彩 status: 捕鳞蓑's (KEY_FX), 'turdus_s2[camouflage]' (namedSpec). @param {Set<string> | null | undefined} st */
const ownCamou = (st) => !!st?.has?.('relic:rogue_2_relic_fight_132:camou') || !!st?.has?.('turdus_s2[camouflage]');
/** 绿叶菜罐头's and 叙拉古人的愤怒's (KEY_FX): one effect for both. */
const SKILL_ATK_RELIC = Object.freeze(cite('[g]atk_up_on_skill_start', /** @type {FxSpec} */ (['relic', 'relic_1_q15_buff_01_start', OWN])));
/**
 * The effects whose prefab colours its holder's model (official client: a ColorModifier, grey .5 at α .894 on both): the shared
 * 隐匿 and 锏's second form's. units.js greys the model while one is on (`_fxTint`); the other hiding effects — 迷彩, a tile's, 伊内丝
 * S2's, and the ones of 业余竞演者, 家族灭迹人, 假想敌：骨刺 … — have none.
 */
export const COLOR_MODIFIER_FX = Object.freeze(new Set(['common_invisible', 'enemy_blkswb_buff_03']));
/**
 * A kit buff → the official buff's effect: by its key; a list of specs when the buff stands for several; a function picks by
 * the holder (`view`) and its statusSource() (`from`) or returns null for none.
 * @typedef {(view: StatusView, from: StatusFrom | null) => FxSpec | readonly FxSpec[] | null} KeyFxFn
 */
export const KEY_FX = Object.freeze(/** @type {Record<string, FxSpec | readonly FxSpec[] | KeyFxFn>} */ ({
  // (2026-11-17) a tile's 隐匿 (content/devices.js enterTerrain, a `visible` buff): 排气格栅 tile_smog's buff tile_smog (EN·CN
  // battle/prefabs/[uc]tiles.ab, the tile's BuffTile `_buffs`: overrideEffectKey common_invisible_02 — on the ground, paused
  // while the holder is immune to 隐匿) and 规程 草地's dule_grassland[invisible] (CN buff template tile_duel_grassland, on an
  // ally or an enemy: overrideEffectKey common_079_stealth_01). Neither prefab has common_invisible's ColorModifier: the
  // model keeps its colour (PLAIN_STEALTH_FX, units.js); the common one is drawn beside them only for a 隐匿 status (wantedStatusFx)
  'terrain:smog': cite('tile_smog', ['common', 'common_invisible_02', OWN]),
  'terrain:grassland': cite('dule_grassland[invisible]', ['common', 'common_079_stealth_01', OWN]),
  // 重装侦察兵 / 远眺's 暴露 on the operators (content/enemies/helpers.js expose): their weak[limit]
  'ab:exposed': WEAK_LIMIT,
  // (2026-12-25, official client) 纠缠藤蔓's weakness to terrain damage (content/enemies/leaders.js): enemy_smgia_t_weak
  // ON_TAKE_DAMAGE creates weak[limit] and, beside it, enemy_smgia_weak[effect] (overrideEffectKey enemy_smgia_debuff)
  'ab:natureWeak': cite(['weak[limit]', 'enemy_smgia_weak[effect]'], [WEAK_LIMIT, ['pfx_enemy_11', 'enemy_smgia_debuff', OWN]]),
  'papyrs:shield': keyedAll('papyrs_t_1[shield_core]', 'papyrs', 0.5),
  // (2026-12-14, official client) 左乐's barriers (kits op-zuole.js): 行险's zuole_s_2[shield_core] holds zuole_s_2[shield_fx_1] /
  // [shield_fx_2] (zuole_shield_front_01, zuole_shield_02) from its start, 佑序有炎's zuole_s_3[shield] creates the same two as it
  // starts with a barrier (FilterByBlackboardValue) — the sim's barrier buff, gone when spent or timed out
  'skill:zuole:barrier2': keyed('zuole_s_2[shield_core]', 'zuole', OWN),
  'skill:zuole:barrier3': keyedAll('zuole_s_3[shield]', 'zuole', OWN),
  // (2026-12-14, official client) 止颂 T2 痛楚砺刃: lessng_t2[add_atk] (LIMITED add_atk_duration, overrideEffectKey lessng_buff_01)
  // on him at each damage he takes — the sim's talent buff, refreshed as it is
  'talent:typhon:fang': cite('typhon_t_1[def_penetrate]', ['typhon', 'typhon_buff_01', OWN]),   // 提丰 锐如兽牙 while it holds a stack
  'talent:lessng:pain': keyed('lessng_t2[add_atk]', 'lessng', OWN),
  // (2026-12-14, official client) 止颂 S1's ready hint: lessng_a[s1_eff] creates lessng_s1[eff] (INFINITY, lessng_skill_01_hint)
  // while his SP ratio is 1 (FilterByTargetSpRatio) and his next damage output finishes it — the sim's status (op-lessng.js)
  'skill:lessng:s1Hint': keyedAll('lessng_s1[eff]', 'lessng', OWN),
  // 休谟斯 再回收 (2026-10-24, 묶음 S6): humus_t_1[effect] holds humus_t_1[effect_holder] (humus_buff_03) while her barrier's
  // `dynamic` is above 0 — the sim's barrier buff, gone when spent
  'humus:recycle': keyedAll('humus_t_1[effect_holder]', 'humus', 0),
  // 摆渡人 S2: varkis_s2[effect] holds varkis_s2[effect_holder] (varkis_skill_02_shield_1) while the 屏障's `dynamic` is
  // above 0 — the sim's shield buff, gone when spent
  'varkis_s2[shield_core]': keyedAll('varkis_s2[effect_holder]', 'varkis', OWN),
  // (2026-11-03) 逻各斯 T2 剜魂具辞: logos_t_2 ON_CALCULATE_DAMAGE gives the target logos_t_2[core] (logos_talent_debuff_01 for
  // its `duration`) — the sim's 'logos:soulRend', one per enemy whoever gives it
  'logos:soulRend': keyed('logos_t_2[core]', 'logos', OWN),
  // (2026-11-03) 薇薇安娜 T2 散华: her melee-only 护盾 layer vvana_t_2[block_melee] (vvana_buff_01 while she holds one) — the
  // sim's layer buff (its elite-enemy filter and dice held)
  'talent:vvana:shield': keyedAll('vvana_t_2[block_melee]', 'vvana', OWN),
  // (2026-11-16) 遥 T1 浮光泡影: the bubble haruka_t_1 (the talent ability's `_activeBuffs`, INFINITY: haruka_talent_01_buff) on the
  // ally while it holds one — the sim's 'haruka:bubble', ended by haruka_t_1_delay's FinishBuffsById as it breaks (its prefab's
  // OnFinishEmitter then plays haruka_talent_01_buff_hit)
  'haruka:bubble': keyed('haruka_t_1', 'haruka', OWN),
  // (2026-11-15) 能天使 T2 天使的祝福 on the ally it picks (her own copy: fxmap.js TALENT_ALWAYS) — angel_t_2's angle_buff_00_start
  'talent:angel_bless_ally': keyed('angel_t_2', 'angel', OWN),
  // (2026-11-15) 缇缇 T2 勇气的报偿: 精力充沛 on a 萨尔贡 / 米诺斯 ally above the HP ratio — titi_t_2[peak_performance] (template
  // peak_performance: FilterByTargetHpRatio) gives peak_performance[effect], whose CreateEffect is common_full_of_energy_buff_02
  // in her charpack (humus's is its own prefab, so the key is cited with the prefab)
  'titi:vigor': cite('peak_performance[effect]', ['titi', 'common_full_of_energy_buff_02', OWN]),
  // (2026-11-16) 帕拉斯 精力充沛 (the sim's 'talent:pallas:peak', `fxTag` bits: which source's condition holds). Each source is
  // its own peak_performance[inf] (client buff table: disableOverride), whose peak_performance[effect] creates the source's
  // blackboard `effect` while the owner's HP is above the ratio: T1 英雄的诞生 (an aura on every 米诺斯 ally) pallas_buff_01_start,
  // S3 英勇的祝福 (its holder; pallas_s_3[peak] ON_BUFF_ENABLE) pallas_skill_03_buff_03 — whose `pauseOther` holds the T1 one
  // while both play
  'talent:pallas:peak': cite('peak_performance[effect]', (v, from) => {
    const bits = Number(from?.fx) || 0, out = PALLAS_PEAK.filter((_, i) => bits & (1 << i));
    return out.length ? out : null;
  }),
  // (2026-11-03) 贝洛内 T1 家族手段: the acting 【手段】 on an enemy — demetr_t1[def_dec] creates demetr_t1[def_dec_core]
  // (overrideEffectKey demetr_buff_01), one per enemy whichever 贝洛内 gives it (the sim's 'talent:demetr:means')
  'talent:demetr:means': keyed('demetr_t1[def_dec_core]', 'demetr', OWN),
  // (2026-11-03) 维伊 T2 战争技艺: veen_t_2[damage] on the enemy (veen_talent_02_debuff_01; the sim's 'veen:war:<her id>');
  // S2 “以鲜血洗去” at its stack cap: veen_s_2_buff_full[effect] (veen_skill_02_buff_03) on her till the skill ends
  'veen:war': keyed('veen_t_2[damage]', 'veen', OWN),
  'veen:s2full': keyedAll('veen_s_2_buff_full[effect]', 'veen', OWN),
  // (2026-12-03) 妮芙 T1 失魂: nymph_t_1[listener]'s CreateBuff nymph_t_1[ep_damage] (overrideEffectKey nymph_talent_buff_01) on
  // an enemy in an 凋亡 burst — the sim's 'nymph:soul:<her id>' while it stands (the burst's end or her leaving finishes it:
  // Entity.OnBuffFinish → RemoveBuffEffect); the S2's own buff of that key is invisible (no effect named)
  'nymph:soul': keyedAll('nymph_t_1[listener]', 'nymph', OWN),
  // (2026-11-10) 외드레르 (규정 기물) S3: hodrer_s_3[damage] gives an enemy hitting him / hit by him (not 无敌) hodrer_s_3[burn]
  // (overrideEffectKey hodrer_skill_03_Debuff_01, INFINITY, one per source) — the sim's 'skill:hodrer:smoke:<his id>'
  'skill:hodrer:smoke': keyedAll('hodrer_s_3[burn]', 'hodrer', OWN),
  // (2026-11-10) 메커니스트 (규정 기물) S2: mcnist_s_2_shield (overrideEffectKey mcnist_skill_02_buff_01, INFINITY) on her and
  // her 结构性原理 while the 屏障 holds — the sim's S2 barrier (its T2 生命方程 barrier, mcnist_t_2, has no effect of its own)
  'mcnist:s2:barrier': keyedAll('mcnist_s_2_shield', 'mcnist', OWN),
  // (2026-11-10) 시데로카 (규정 기물) T1: the times-th kill gives sidero_t_1[attack_speed] (overrideEffectKey sidero_buff_01_start,
  // INFINITY) — the sim's buff of that key
  'sidero_t_1[attack_speed]': keyedAll('sidero_t_1[attack_speed]', 'sidero', OWN),
  // (2026-11-10) 올가 (규정 기물) T1: her Talents/1 aura gives every operator of the talent grid alga[check_enemy] (overrideEffectKey
  // alga_buff), her too; the S2 mode's copy is the same buff (`disableOverride`: outside the override group, not the effect off) —
  // the sim's aura buff 'alga[check_enemy]:<her id>'
  'alga[check_enemy]': keyedAll('alga[check_enemy]', 'alga', OWN),
  // (2026-11-15) 战场#05's 气流 (sktok_blower's aura, content/devices.js tickAirflowAlly): blower_s[atk] on the operator —
  // wind_buff_02 from blower_s_character[equal] (ATK up, `fxTag` 2), wind_buff_01 from [opposite] / [vertical] (down, 1)
  'terrain:airflow': cite(['blower_s_character[equal]', 'blower_s_character[opposite]'], (v, from) => WIND_BUFF[Number(from?.fx) === 2 ? 0 : 1]),
  // (2026-11-03) Mon3tr T2 战术协同 on an ally neither a Mon3tr nor a 重构体 (the sim's 'talent:monstr:aspd', `fxTag` 2 = given
  // under her S2), by the side the ally faces
  'talent:monstr:aspd': cite(['monstr_t_2[eff_1]', 'monstr_t_2[eff_1][r]', 'monstr_t_2[eff_2]', 'monstr_t_2[eff_2][r]'],
    (v, from) => MONSTR_T2[Number(from?.fx) === 2 ? 1 : 0][(v.visFacing ?? v.facing ?? 1) < 0 ? 1 : 0]),
  // (2026-11-04) 老鲤 T1 (Talents/1): lmlee_t_1[self] lmlee_buff_01_start on him and lmlee_t_1[enemy] lmlee_debuff_01_start on the
  // enemy he blocks, while he blocks (ToggleablePassiveBuffAbility, BlockedToggleChecker)
  'talent:lmlee:self': keyed('lmlee_t_1[self]', 'lmlee', OWN),
  'talent:lmlee:foe': keyed('lmlee_t_1[enemy]', 'lmlee', OWN),
  // (2026-11-04) the 重构体's ATK aura (its Talents/1 AuraAbility prosts[atk_up], overrideEffectKey token_monstr_prosts_buff_03,
  // `_selfOption` EXCLUDE) on each ally it covers — the sim's aura buff
  'talent:monstr:prostsAtk': keyed('prosts[atk_up]', 'monstr_token', OWN),
  // (2026-12-25, official client) the 伏击客 AMB-X slows on the enemies in range (`<client key>:<id>` in the kits op-ethan.js,
  // op-mizuki.js, op-ascln.js, op-dminon.js): each module part's AuraAbility buff has overrideEffectKey buff_slowdown
  'ethan_e_trait[slowdown]': AMBX_SLOW('ethan_e_trait[slowdown]'),
  'miuzki_e_trait[slowdown]': AMBX_SLOW('miuzki_e_trait[slowdown]'),
  'ascln_e_tr': AMBX_SLOW('ascln_e_tr'),
  'dminon_e_tr': AMBX_SLOW('dminon_e_tr'),
  // (2026-12-26) 归溟幽灵鲨 T1 拥抱自我: her 替身's aura buff ghost2_t_1[stand] (the Stand mode's Talents/1 AuraAbility `_buffs`,
  // overrideEffectKey ghost2_beidong_buff_02) on each ground enemy in range while it is there — the sim's 'ghost2:embrace:<her id>'
  'ghost2:embrace': cite('ghost2_t_1[stand]', ['ghost2', 'ghost2_beidong_buff_02', OWN]),
  // (2026-11-06) 慕斯 S1's frncat_s_1, overrideEffectKey common_next_atk_buff: on while its attack runs (the kit's NEXT_ATK_FX)
  'skill:frncat:nextAtk': keyed('frncat_s_1', 'frncat', OWN),
  // 休谟斯 S2 精力充沛 (2026-10-24, 묶음 S11): humus_s_2[peak_1] / [peak_2] each run peak_performance with their blackboard
  // `peak_performance.effect` humus_buff_01 / _02 (CreateBuffWithOverrideEffect peak_performance[effect]) above their HP ratio;
  // the sim's buff is the highest peak (`fxTag` 1 / 2) — above peak_2 both hold [추정: disableOverride keeps both derived buffs]
  'humus:peak': cite(['humus_s_2[peak_1]', 'humus_s_2[peak_2]'], (v, from) => (Number(from?.fx) === 2 ? [HUMUS_PEAK[0], HUMUS_PEAK[1]]
    : Number(from?.fx) === 1 ? HUMUS_PEAK[0] : null)),
  // 余 T1 礼尚往来 while he blocks: yu_t_1[self] holds yu_t_1[damage_resistance] (yu_talent_01) — CheckBlocked on
  // ON_OWNER_BLOCKEE_CHANGED (the sim's 'yu:guard')
  'yu:guard': keyedAll('yu_t_1[damage_resistance]', 'yu', OWN),
  // 忍冬 S3 迷彩 while she blocks no one: vulpis_s_3[cam] holds vulpis_s_3[cam][interval] (vulpis_buff_02), !CheckBlocked on
  // each trigger (the sim's 'vulpis:camouShown'; the 迷彩 status draws nothing of its own — SOURCE_FX camou)
  'vulpis:camouShown': keyedAll('vulpis_s_3[cam][interval]', 'vulpis', OWN),
  'svash2:barrier': cite('svash2_s_1[build]', ['svash2', 'svash2_skill_01_shield_01', 0]),   // the deployed card's 屏障
  // 凯瑟琳's device: its end creates token_cathy_catsld_shield_01_end (the key's `end`) — the mark's end, its shield broken
  // (catsld_t_1[core] ON_TAKE_DAMAGE FinishBuffsById) or its timer out ([timer][interval] ON_BUFF_FINISH)
  'cathy:shield': keyed('catsld_t_1[shield_mark]', 'cathy_token', 0),
  'reckpr:guard': keyed('reckpr_02[listener]', 'reckpr', 0),   // S2's healed operator
  'sntlla:born': keyed('sntlla_t_1[atk]', 'common', 0),   // its 抵抗 with it
  // angel2_s_2[shield][trigger] on her, angel2_s_2[select_target] on the teammate she takes ASPD from (its source gets the extra
  // ammo: her) — another 新约能天使 may be that teammate
  'angel2:barrier': cite(['angel2_s_2[shield][trigger]', 'angel2_s_2[select_target]'], (v, from) => (fxCode(v) === 'angel2' && (from?.id == null || from.id === /** @type {{ id?: unknown }} */ (v).id) ? ANGEL2_SELF : ANGEL2_OTHER)),
  // element bursts (ep_break_*): 凋亡 ep_break_dark[damage] on both sides; 灼燃 ep_fire_magic_res_down and 侵蚀
  // ep_water_def_down (the DEF cut, `erosionDown`) on operators only — an enemy's 灼燃 / 侵蚀 burst has its hit effect only
  // (2026-11-11) 蕴核饲育者 / 异光体饲育者's child (规程): dsfull_tr_1[derived][n] ON_OWNER_KILLED summons it and gives it
  // dsfull_tr_1[speed_up] (overrideEffectKey enemy_dsfull_buff_03, INFINITY) — the sim's 'ab:dsfullSpeed' (content/enemies/reborn.js kitBreeder)
  'ab:dsfullSpeed': cite('dsfull_tr_1[speed_up]', ['pfx_enemy_3', 'enemy_dsfull_buff_03', 0]),
  apoptosisBurst: keyed('ep_break_dark[damage]', 'common', 0.5),
  burnBurst: cite('ep_fire_magic_res_down', (v) => (v.isEnemy ? null : BURN_BURST)),
  erosionDown: cite('ep_water_def_down', (v) => (v.isEnemy ? null : EROSION_DOWN)),
  // 2026-10-15: 阿利斯泰尔's pieces held by an operator (bosses.js HELD_BUFF) — enemy_vtmstr_equip_A/C/B[char]'s
  // overrideEffectKey (the pieces' Talents/2 `…[char]` templates), INFINITY: for the battle; `_spawnLocation` 2 = its HIT point
  'boss:heldSword': cite('enemy_vtmstr_equip_A[char]', ['pfx_enemy_13', 'enemy_vtswd_buff_01', 0.5]),
  'boss:heldVest': cite('enemy_vtmstr_equip_C[char]', ['pfx_enemy_13', 'enemy_vtshld_buff_01', 0.5]),
  'boss:heldWand': cite('enemy_vtmstr_equip_B[char]', ['pfx_enemy_13', 'enemy_vtwand_buff_01', 0.5]),
  // 2026-10-23: 扎罗's 【远古威慑】 (leaders.js kitWolfLord awe) — its CommonAbilities/FearAura/Aura buff enemy_wlfmster_fear's
  // overrideEffectKey on every operator in range
  'ab:ancientAwe': cite('enemy_wlfmster_fear', ['pfx_enemy_14', 'enemy_wlfmster_B_buff_02_02', OWN]),
  // and on 扎罗 while it runs (leaders.js kitWolfLord onKo): that AuraAbility's own `_effects`, its range on the ground
  // (enemy-modes.json `auraNested`; DoAttach creates it on the owner, Detach finishes it)
  'ab:aweAura': cite('enemy_1535_wlfmster/CommonAbilities/FearAura/Aura', ['pfx_enemy_14', 'enemy_wlfmster_B_buff_02', OWN]),
  // 2026-10-16 (이펙트 연결 전수 묶음 3, docs/rules/fx.md 「재능 버프·시전 이펙트」): talent buffs' overrideEffectKey (EN charpacks
  // Talents/N; a key ending in `:<id>` — one buff per applier — matches without it)
  'lin:glass': keyedAll('lin_t_1[effect]', 'lin', OWN),   // 林's 琉璃璧 while it stands, on each holder (op-lin.js `lin:glass:<林>`)
  'agoat2:mist': keyed('agoat2_t_1', 'agoat2', OWN),   // (Talents/1 _additiveActiveBuffs) on the healed ally
  'pasngr:enhance': keyedAll('pasngr_t_1[enhance]', 'pasngr', OWN),   // pasngr_t_1 → pasngr_t_1[enhance] on the enemy
  'udflow:dot': keyed('udflow_t_1', 'udflow', OWN),   // on the enemy
  'rosmon:stable': keyed('rosmon_t_2', 'rosmon', OWN),   // (Talents/2/Aura) on her and the 术师
  'inside:ammo': keyed('inside_t_1[active]', 'inside', OWN),   // (CommonAbilities/AddAmmoWrapper) on the ally
  'dusk:pending': keyed('dusk_t_2[spawn]', 'dusk', OWN),   // until 点睛's summon
  'halo2:t2': keyed('halo2_t_2[fx]', 'halo2', OWN),   // (_passiveBuffs) until the stacks are full …
  'halo2:t2full': keyedAll('halo2_t_2[full]', 'halo2', OWN),   // … then halo2_t_2[full]
  'texas2:drizzleDot': Object.freeze(cite('texas2_s_1[dot]', /** @type {FxSpec} */ (['texas2', 'texas2_skill_01_hit_buff', OWN]))),   // S1's dot
  'texas2:swordplay': keyed('texas2_t_2', 'texas2', OWN),   // ended by ON_TARGET_KILLED
  // texas2_t_1[recast_effect] and [recast_effect_02]'s derived buff until the recast. (2026-10-21) The second is off while S3
  // runs and she is not stunned: skchr_texas2_3's AppearSwordRain creates texas2_s[no_effect_02] as the skill starts
  // (texas2_s_3[create_no_effect_02], an immediate buff), ModeWithSwordRain's texas2_s_3 (life `duration`) ends it, and
  // [recast_effect_02]'s trigger (every 0.1 s) finishes the effect while it is there unless STUNNED (EN buff templates)
  'texas2:recast': cite(['texas2_t_1[recast_effect]', 'texas2_t_1[recast_effect_02]'], (v) => {
    const s3 = !!v?._fxSkillOn && v.info?.skillIndex === 2 && !((v.flags | 0) & UF.STUNNED);
    /** @type {FxSpec} */
    const first = ['texas2', 'texas2_buff_02_start', OWN];
    return s3 ? [first] : [first, ['texas2', 'texas2_buff_02_start_02', OWN]];
  }),
  // 2026-10-21 (docs/rules/fx.md 「버프 스택 수로 바뀌는 이펙트」): 佩佩 S2 from its second cast, pepe_s_2[attack_speed]'s
  // derived [effect_1/2/3] by the casts left (`cnt`: ≤ 0 → _03, ≤ 1 → _01, else _02; the kit's `fx` hint) until the skill ends
  'pepe:rage': cite('pepe_s_2[attack_speed]', (v, from) => {
    const lv = Number(from?.fx);
    return lv >= 1 && lv <= 3 ? ['pepe', `pepe_buff_level_0${lv}`, OWN] : null;
  }),
  // the held dodge: 赤刃明霄陈 T2 chen3_t2[evade] chen3_Shield_buff_01, 蒂比 T tippi_t[evade] tippi_buff_01 (each ended by its Evade)
  // 2026-10-24 (묶음 S2): 塑心 S3 自由的探戈 — the operators of her range with the highest max HP / ATK / DEF (the sim's
  // 'cello:tango:*', 0.75 s and renewed): cello_s_3[max_hp] / [atk] / [def] make [effect_hp] / [effect_atk] / [effect_def] on
  // them (cello_skill_03_buff_04 / _03 / _05), held while that buff is (cello_s[effect_holder])
  'cello:tango:hp': keyed('cello_s_3[effect_hp]', 'cello', OWN),
  'cello:tango:atk': keyed('cello_s_3[effect_atk]', 'cello', OWN),
  'cello:tango:def': keyed('cello_s_3[effect_def]', 'cello', OWN),
  // 2026-11-01: 冻河's buffs on the ally (and her) — S1's 屏障 tocka_s1[shield] (tocka_skill_01_buff_01), S2's ASPD
  // tocka_s2[auto_skill] (_02_buff_01), S3's ATK tocka_s3[bonus] (_03_buff_04); each created by a condition the sim decided
  // (the 触发型效果 set off), and the marks her S3 effect leaves where it has been — tocka_s3[trigger_effect_a] / [_b] / [_c]
  // (_03_buff_01 / _02 / _03, all kept: the 1st, 2nd, 3rd arrival; the sim's `fx` the count)
  'tocka:shield': keyedAll('tocka_s1[shield]', 'tocka', OWN),
  'tocka:auto': keyedAll('tocka_s2[auto_skill]', 'tocka', OWN),
  'tocka:bonus': keyedAll('tocka_s3[bonus]', 'tocka', OWN),
  // 2026-11-02: 帕拉斯 S3 英勇的祝福's holder (the sim's 'pallas:blessing': the operator on the low-ground tile in front, else
  // her) — pallas_s_3[peak] holds pallas_s_3[effect] (ON_BUFF_ENABLE, pallas_skill_03_buff_02) on it while it holds the buff
  'pallas:blessing': keyed('pallas_s_3[effect]', 'pallas', OWN),
  // 塔露拉 S2's stacks (the sim's oxi_s_2_stack, refreshed by each cast): their buff's oxi_skill_02_buff_01 while they last
  oxi_s_2_stack: keyed('oxi_s_2_stack', 'oxi', OWN),
  'tocka:visit': cite(['tocka_s3[trigger_effect_a]', 'tocka_s3[trigger_effect_b]', 'tocka_s3[trigger_effect_c]'],
    (v, from) => TOCKA_VISIT.slice(0, Math.max(0, Math.min(3, Number(from?.fx) || 0)))),
  // 2026-10-24 (묶음 S2): 百炼嘉维尔 S3's end — gvial2_s_3's ON_BUFF_FINISH creates gvial2_s_3[final_bleed] (LIMITED final_duration,
  // gvial2_skill_3_bleed) on her: the kit's self bleed after the skill
  'gvial:bleed': keyed('gvial2_s_3[final_bleed]', 'gvial2', OWN),
  // 2026-10-24 (묶음 S9): talent / skill buffs the sim now sends as statuses — each the official buff that carries the effect:
  // 新约能天使 T2 on an AMMO-skill ally (angel2_t_2 → angel_t_2[atk]), 水月 T2 while an enemy in range is low (mizuki_t_2 →
  // [atk]), 异客 T2 孤卒 (pasngr_t_2 → [atk_up]), 锡人 S2 on an ally in its zone (tinman_s_2[buff] → [buff][ally]), 引星棘刺 T1 at
  // its full extension (thorn2_t_1 → [effect]), 流明 T2 ready again (lumen_t_2[cooldown]'s end → [enable], ended by her heal)
  'angel2:covenant': keyedAll('angel_t_2[atk]', 'angel2', OWN),
  'mizuki:t2': keyedAll('mizuki_t_2[atk]', 'mizuki', OWN),
  'pasngr:lone': keyedAll('pasngr_t_2[atk_up]', 'pasngr', OWN),
  'tinman:zoneAlly': keyedAll('tinman_s_2[buff][ally]', 'tinman', OWN),
  'thorn2:full': keyedAll('thorn2_t_1[effect]', 'thorn2', OWN),
  'lumen:ready': keyed('lumen_t_2[enable]', 'lumen', OWN),
  // 浊心斯卡蒂 T2's eye: skadi2_t_2[atk][2] (an abyssal operator covered), and with her module both of skadi2_e_003_t_2's [atk]
  'skadi2:eye': cite(['skadi2_t_2[atk][2]', 'skadi2_e_003_t_2[atk][1]', 'skadi2_e_003_t_2[atk][2]'], ['skadi2', 'skadi2_buff_01_eye', OWN]),
  // a 吟游者's 生命回复速度 on an ally (sim 'trait:bard:<id>'): its AuraHeal ability's buff — 魔王's cetsyr_heal carries
  // cetsyr_buff_02; 浊心斯卡蒂's skadi2_heal none (her range effect is skadi2_heal[effect]'s)
  'trait:bard': cite('cetsyr_heal', (v, from) => (from?.src === 'cetsyr' ? CETSYR_HEAL : null)),
  'chen3:evade': keyedAll('chen3_t2[evade]', 'chen3', OWN),
  'tippi:evade': keyedAll('tippi_t[evade]', 'tippi', OWN),
  // 2026-11-05: 重伤 (矩 T1's cripple, overrideEffectKey saga_buff_01_start): a key with no underscore, which tools/build-fx-plays.mjs kitNamedKeys does not read
  cripple: keyedAll('cripple', 'saga', OWN),
  // 2026-10-24 (묶음 S12): equipment buffs whose effect stays on the carrier — 双模机械臂's global buff gives
  // act1autochess_acarm067_buff (INFINITY, map_act1autochess_chaosbuff_01), 天师古鼎's act1autochess_acarm077_buff creates [attr]
  // on a 炎 carrier (INFINITY, trap_acarm40_buff) — the sim's 'item:dualArm' / 'item:cauldron'
  'item:dualArm': cite('act1autochess_acarm067_buff', ['map', 'map_act1autochess_chaosbuff_01', OWN]),
  'item:cauldron': cite('act1autochess_acarm077_buff[attr]', ['trap', 'trap_acarm40_buff', OWN]),
  // 2026-10-25 (묶음 U): two this-season equipment buffs under the other mode's template names — 炎国短刀's acarm_024_buff[atk]
  // (act1vautochess_acarm024_buff, INFINITY, trap_acarm40_buff) while it has stacks, 有限加速器's
  // autochess_acarm037_buff[attack_speed] (act1vautochess_acarm037_buff, trap_acgarm_buff_03) made again with each stack (RENEWED)
  'item:yanDagger': cite('act1vautochess_acarm024_buff', ['trap', 'trap_acarm40_buff', OWN]),
  'item:accel': cite('act1vautochess_acarm037_buff', ['trap', 'trap_acgarm_buff_03', OWN]),
  // 2026-11-11 (묶음 fx-B): 规程's equipment buffs (CN templates, prefabs in the CN client's trap.ab) — 灵巧涡轮手套's
  // [atk_speed] (effectKey trap_acarm132_buff_01, a loop) from each deployment until a hit lowers HP, 动能加速器's layer_max
  // buff (overrideEffectKey trap_acarm149_buff_01), 汲取者之镰's skill-long [heal_free] (overrideEffectKey trap_acarm154_buff_01)
  'item:turboGlove': cite('act3autochess_equip_acarm132_global_buff[atk_speed]', ['trap', 'trap_acarm132_buff_01', OWN]),
  'item:kineticMax': cite('act3autochess_equip_acarm149_global_buff', ['trap', 'trap_acarm149_buff_01', OWN]),
  'item:reaperScythe': cite('act3autochess_equip_acarm154_global_buff', ['trap', 'trap_acarm154_buff_01', OWN]),
  // 战场#06's 沙尘暴 on an unsheltered operator (EN template sand_storm[ally], ON_BUFF_TRIGGER): storm[attr_to_ally] — its
  // SwitchDirection on the storm's direction (the buff's `fx`, devices.js tickStorm) creates map_desert_03_<the side the
  // wind comes from> (DOWN → _up) at the HIT point — and storm[attr_to_ally_mark] buff_desert_01 over the head
  'terrain:sandstorm': cite('sand_storm[ally]', (v, from) => [['map', `map_desert_03_${STORM_FROM[/** @type {string} */ (from?.fx)] || 'up'}`, OWN], ['buff', 'buff_desert_01', OWN]]),
  // … and on an enemy: sand_storm[enemy] creates sand_storm[slow_down], which names no effect (not the 'slow' fallback)
  'terrain:sandstormSlow': cite('sand_storm[enemy]', () => null),
  // the 临界 relics whose 集成战略 original stands on its operator from every deployment on (content/relics.js showsOn; docs/rules/fx.md
  // 「임계 유물의 이펙트」): “刀舞”, 凝冰砥石, 生还者合约 and 无惧之刃 give their one operator the ability EmptyEffect, whose buff
  // override_effect holds the prefab the relic's blackboard names (`effect`); 仇名录's global buff makes its own on every operator
  // deployed from 500 knock-outs on
  'relic:rogue_1_relic_m10:shown': cite('override_effect', ['relic', 'relic_1_m17_buff_01_start', OWN]),
  'relic:rogue_3_relic_fight_8:shown': cite('override_effect', ['rogue', 'rogue_3_relic_fight_8', OWN]),
  'relic:rogue_2_relic_fight_158:shown': cite('override_effect', ['rogue', 'rogue_2_relic_fight_158', OWN]),
  'relic:rogue_4_relic_fight_20:shown': cite('override_effect', ['rogue', 'rogue_4_relic_fight_20', OWN]),
  'relic:rogue_6_relic_artifact_7:shown': cite('rogue6_relic_fight_63', ['rogue', 'rogue_6_relic_artifact_7_buff', OWN]),
  // … and the ones whose own buff holds the effect while it lasts: 设计师量尺 / “法术杀手” (one buff), 绿叶菜罐头 / 叙拉古人的愤怒 (one each,
  // RENEWED), 冰结的躯壳, 鳞皮壳盾 (while a hit is left), 捕鳞蓑 (while nothing is blocked); 铁卫-临时要塞's is named by its global buff's
  // prefab. 修习雷针's changes with its steps: STACK_FX
  'relic:evade': cite('rogue_2_attr_up[evade]', ['rogue', 'rogue_2_relic_fight_136_buff', OWN]),
  'relic:rogue_1_relic_q29:for': SKILL_ATK_RELIC, 'relic:rogue_1_relic_q31:for': SKILL_ATK_RELIC,
  'relic:rogue_3_relic_fight_4:for': cite('rogue_3_atk_speed_boost', ['rogue', 'rogue_3_relic_fight_4_buff', OWN]),
  'relic:rogue_3_relic_fight_13': cite('rogue_3_blockDmg_effect', ['rogue', 'rogue_3_relic_fight_13_buff', OWN]),
  'relic:rogue_2_relic_fight_132:camou': cite('rogue_2_camouflage', ['rogue', 'rogue_2_relic_fight_132_buff', OWN]),
  'relic:rogue_2_relic_fight_133:for': cite('rogue_2_attr_up[limited][effect]', ['rogue', 'rogue_2_relic_fight_133_buff', OWN]),
}));
/**
 * A catalogue status whose buff names the client buff it is (its `fxTag`, sent as the status's `fx` hint) → that buff's
 * effect, before the status's common one (STATUS_FX): the client draws each buff's own effect key.
 */
export const HINT_FX = Object.freeze(/** @type {Record<string, FxSpec>} */ ({
  // 坚守's thorn: the 脆弱 is weak[limit] (content/bonds/addon/battle.js) — any other 脆弱 draws none
  'weak[limit]': WEAK_LIMIT,
  // (2026-12-25, official client) 山 T1's ATK cut (kits op-f12yin.js, status 'weaken'): the one ATK cut here whose buff names
  // an effect (his attacks' `_additiveActiveBuffs`, overrideEffectKey buff_weak) — any other 虚弱 draws none
  'f12yin_t_1[reduceAtk]': Object.freeze(cite('f12yin_t_1[reduceAtk]', /** @type {FxSpec} */ (['buff', 'buff_weak', HEAD]))),
  // (official client) 浮空, 晕眩 and 沉睡 from a skill's own buff, not the shared one, by the client key its kit tags the status
  // with; 'zumama[stun]' is 森蚺 S2's buff `stun`, written in her prefab with its own effect, not the buff table's row
  'irene_s_1[levitate]': IRENE_WIND('irene_s_1[levitate]'),
  'irene_s_2_levitate': IRENE_WIND('irene_s_2_levitate'),
  'irene_s_3[levitate]': IRENE_WIND('irene_s_3[levitate]'),
  'haruka_s_3_debuff': Object.freeze(cite('haruka_s_3_debuff', /** @type {FxSpec} */ (['haruka', 'haruka_skill_03_hit_buff', OWN]))),
  'mostma_s_1': Object.freeze(cite('mostma_s_1', /** @type {FxSpec} */ (['mostma', 'mostma_skill_02_buff', OWN]))),
  'zumama[stun]': Object.freeze(cite('stun', /** @type {FxSpec} */ (['zumama', 'zumama_skill_02_buff_02', OWN]))),
  'blemsh_s_2[sleep]': Object.freeze(cite('blemsh_s_2[sleep]', /** @type {FxSpec} */ (['blemsh', 'blemsh_skill_02_buff_02', OWN]))),
  // 提缇's sleeping allies are in 浅睡 (buff table row doze[inf]), not in the 沉睡 her enemies get
  'doze[inf]': Object.freeze(cite('doze[inf]', /** @type {FxSpec} */ (['buff', 'buff_doze', OWN]))),
  // 寻路者传令兵's shot: one buff for the 缴械 and the 沉默 (its two statuses share this effect)
  'disarmed_and_cant_use_skill': Object.freeze(cite('disarmed_and_cant_use_skill', /** @type {FxSpec} */ (['common', 'common_disarm_01', OWN]))),
  // (2026-11-14) 萨尔贡 6's 流沙 on an enemy (content/bonds/nation/sargon.js SAND_SLOW_FX / SAND_BIND_FX): its 迟钝 is the shared
  // slow_down template, whose `{0}[internal]` names common_slow_01 (CN common.ab, spawn 4 head — the maintainer's official
  // capture: the »⌛« over the enemy), not the 减速 buff_slowdown; its 束缚 [tile_buff][unmovable] common_unmovable_01 (spawn 1)
  'act3autochess_bond_eff_sargon_power[tile_buff][slow_down][internal]': Object.freeze(cite('act3autochess_bond_eff_sargon_power[tile_buff][slow_down][internal]', /** @type {FxSpec} */ (['common', 'common_slow_01', OWN]))),
  'act3autochess_bond_eff_sargon_power[tile_buff][unmovable]': Object.freeze(cite('act3autochess_bond_eff_sargon_power[tile_buff][unmovable]', /** @type {FxSpec} */ (['common', 'common_unmovable_01', OWN]))),
}));
/**
 * 2026-10-25 (묶음 U): KEY_FX buffs the client finishes and makes again on each stack (FinishDerivedBuff + CreateBuff): the
 * effect starts over each time — keyed by the count of the sim's fx 'stacks' (UnitView.onStatusCount), so a new count ends
 * the old effect (statusOff, as Effect.FinishMe) and starts a new one.
 */
const RENEWED = new Set(['item:accel', 'relic:rogue_1_relic_q29:for', 'relic:rogue_1_relic_q31:for']);
/** A storm direction → the suffix of its map_desert_03 operator effect (sand_storm[ally]: RIGHT → _left …). @type {Readonly<Record<string, string>>} */
const STORM_FROM = Object.freeze({ DOWN: 'up', UP: 'down', LEFT: 'right', RIGHT: 'left' });

/**
 * A kit buff whose official effect is one prefab per layer left: nearl2_s_2 creates [shield][a..d] while `times` ≥ 1..4;
 * 泥岩's mudrok_t_1 (max_times 3) its bottom layer [shield_c] mudrok_buff_03_start, then [shield_b] _02_start, then the top
 * [shield_a] _01_start — a hit breaks the top one first ([shield_a], then [shield_b], [shield_c]: their ON_DAMAGE nodes).
 * The count comes with the status (app.js `n`), drops with each fx 'parry' of the buff (UnitView.onStatusHit) and is set
 * by a kit's fx 'stacks' (UnitView.onStatusCount: 泥岩's layer gains).
 */
export const LAYER_FX = Object.freeze(/** @type {Record<string, readonly FxSpec[]>} */ ({
  'nearl2:shield': Object.freeze(cite('nearl2_s_2', [2, 3, 4, 5].map((i) => Object.freeze(/** @type {FxSpec} */ (['nearl2', `nearl2_skill_02_buff_0${i}`, 0]))))),
  'mudrok:layers': Object.freeze(cite(['mudrok_t_1[init]', 'mudrok_t_1[recharge]'], [3, 2, 1].map((i) => Object.freeze(/** @type {FxSpec} */ (['mudrok', `mudrok_buff_0${i}_start`, 0]))))),
}));

/**
 * A kit buff whose official effects come with its stack count (a kit's fx 'stacks', UnitView.onStatusCount): [from stacks,
 * spec, below?] entries, each one shown while the count is ≥ `from` (and < `below` when given). A bound may be 'max' / 'mid':
 * the event's `max` / `mid` (the official blackboard's max_stack_cnt / mid_stack_cnt, which the kit reads). A key ending in
 * `:<id>` (one buff per applier) matches without it. 卡涅利安's S3 mark: billro_s_3[mark_effect] creates [part] at 1 stack and
 * [full] at 5 (billro_s_3[charge][enhance] stacks), [part] staying. The rest (2026-10-21, EN buff templates; docs/rules/fx.md
 * 「버프 스택 수로 바뀌는 이펙트」): a STACK buff's overrideEffectKey from its first stack, and the derived buff a
 * FilterByBuffStackCount creates at its count. 2026-10-23 (묶음 K3): an entry may instead be `stacked` — the key's rows judged
 * at the count (卡涅利安's mark, 阿斯卡纶, 夕, 洛洛, 玛恩纳); the arrays left are the ones the rows cannot pick by the count
 * alone (信仰搅拌机's swap is its prefab's SwitchableEffectByBuffStackCnt, 琳琅诗怀雅's [max] sits behind CheckCost, 妮芙's
 * behind the 凋亡 burst type). 2026-12-14: an entry may be `{ by }` — one per holder's fx code, for a status several operators'
 * kits share with each their own template (the 解放者 trait ramp: 玛恩纳's mlynar_tr, 司霆惊蛰's leizi2_tr); a holder it does
 * not name draws none.
 * @typedef {number | 'max' | 'mid'} StackBound
 * @typedef {readonly [from: StackBound, spec: FxSpec, below?: StackBound]} StackRow
 * @typedef {{ readonly tpl: string, readonly counted: string, readonly bundle: string, readonly frac: number | string }} StackedFx
 * @typedef {{ readonly by: Readonly<Record<string, StackedFx | readonly StackRow[]>> }} StackBy
 * @param {string} bundle
 * @param {string} name
 * @returns {FxSpec}
 */
const st = (bundle, name) => Object.freeze(/** @type {FxSpec} */ ([bundle, name, OWN]));
/**
 * 2026-10-23 (묶음 K3): a STACK_FX entry by the client key `key` — the prefabs its buffs hold at the count of `counted`
 * (its FilterByBuffStackCount buff; the rows creating it hold while it has a stack), the count info's `max` / `mid` as the
 * blackboard max_stack_cnt / mid_stack_cnt, a derived buff kept once created (render/fx/conds.js whenPlays) — at `frac`.
 * @param {string} key
 * @param {string} counted
 * @param {string} bundle
 * @param {number | string} [frac] a share of the height, or OWN
 */
const stacked = (key, counted, bundle, frac = OWN) => Object.freeze(cite(key, { tpl: key, counted, bundle, frac }));
/**
 * 2026-12-14: the prefabs of STACK_FX rows a skill's `_buff` name rule would also play at its cast (render/fxmap.js
 * activationEffects): drawn by their status alone, as a kit's worn buff's are (wornPrefabs).
 * @type {Set<string>}
 */
const STACK_WORN = new Set();
/** STACK_FX rows whose prefabs are their status's alone (STACK_WORN). @param {readonly StackRow[]} rows */
const worn = (rows) => { for (const [, spec] of rows) if (typeof spec[1] === 'string') STACK_WORN.add(spec[1]); return rows; };
export const STACK_FX = Object.freeze(/** @type {Record<string, StackedFx | readonly StackRow[] | StackBy>} */ ({
  'billro:mark': stacked('billro_s_3[mark_effect]', 'billro_s_3[charge][enhance]', 'billro', HEAD),
  // 信仰搅拌机 T1 rmixer_t1[attr_stack] rmixer_buff_01, whose SwitchableEffectByBuffStackCnt (`_stackCnt` 3, GE) swaps it for
  // rmixer_buff_02 at 3 stacks (the first paused — official client)
  'rmixer:t1': Object.freeze(cite('rmixer_t1', /** @type {readonly StackRow[]} */ ([[1, st('rmixer', 'rmixer_buff_01'), 3], [3, st('rmixer', 'rmixer_buff_02')]]))),
  // 琳琅诗怀雅 T1 大买家: swire2_tr's swire2_t_1[atk] swire2_buff_01_start, at max_stack_cnt also [max] _01_start_02
  'talent:swire2_buyer': Object.freeze(cite('swire2_tr', /** @type {readonly StackRow[]} */ ([[1, st('swire2', 'swire2_buff_01_start')], ['max', st('swire2', 'swire2_buff_01_start_02')]]))),
  // 阿斯卡纶 T1 on the enemy: ascln_t_1[debuff] ascln_buff_01; at max_stack_cnt [max_eff] ascln_buff_02, ended when the
  // stacks drop below (its 1 s ON_BUFF_TRIGGER FinishDerivedBuff)
  'ascln:judg': stacked('ascln_t_1', 'ascln_t_1[debuff]', 'ascln'),
  // 夕 T1 化境: dusk_t_1[atk] dusk_buff_03_start; at max_stack_cnt (EQUALS) [effect] dusk_buff_03_start_02
  'dusk:realm': stacked('dusk_t_1', 'dusk_t_1[atk]', 'dusk'),
  // 塞雷娅 T1 莱茵充能护服: demkni_t_1[stack] demkni_buff_01_self
  'saria:suit': Object.freeze(cite('demkni_t_1', /** @type {readonly StackRow[]} */ ([[1, keyed('demkni_t_1', 'demkni', OWN)]]))),
  // 妮芙 T2 窥心钥: at max_stack_cnt (the module's stack_cnt_check) nymph_t_2[atk][effect] nymph_talent_buff_02
  'nymph:key': Object.freeze(cite('nymph_t_2', /** @type {readonly StackRow[]} */ ([['max', st('nymph', 'nymph_talent_buff_02')]]))),
  // 洛洛 T1: at max_stack_cnt (EQUALS) rockr_t_1[effect_1] rockr_buff_01
  'rockr:rock': stacked('rockr_t_1', 'rockr_t_1[atk]', 'rockr'),
  // the 解放者 trait ramp (professions.js librator: its stack count each second), by whose trait it is. 玛恩纳: mlynar_tr's stack
  // per second — [a] _L_01 from the first, [b] _L_02 from mid_stack_cnt, [c] _L_03 at max_stack_cnt (set while the skill is
  // off; mlynar_s_cast's finish ends them with the stacks). 司霆惊蛰: leizi2_tr makes leizi2_tr_effect[b] (leizi2_modao_buff_01)
  // from mid_stack_cnt and at max_stack_cnt finishes it for [c] (_02) — rows, as `stacked` keeps a held row on past the
  // count that finishes it; while no skill runs, kept through it, finished with the stacks by leizi2_s_cast (S1: with the
  // last charge) — official client
  'trait:libratorRamp': Object.freeze({ by: Object.freeze({
    mlynar: stacked('mlynar_tr', 'mlynar_tr_atk', 'mlynar'),
    leizi2: Object.freeze(cite('leizi2_tr', /** @type {readonly StackRow[]} */ ([['mid', st('leizi2', 'leizi2_modao_buff_01'), 'max'], ['max', st('leizi2', 'leizi2_modao_buff_02')]]))),
  }) }),
  // 司霆惊蛰 S1's charge marks (op-leizi2.js: the status's count is her ready charges): the skill's extra ability holds
  // leizi2_s_1[effect_controller], which keeps [effect_1] / [effect_2] / [effect_3] (leizi2_skill_01_buff_01 / _02 / _03)
  // while 1 / 2 / 3 charges are ready (CompareCharSkillAvailableCnt), skill or not — not the `_buff` name rule's two for the skill
  'skill:leizi2:chargeMark': Object.freeze(cite('leizi2_s_1[effect_controller]', worn(/** @type {readonly StackRow[]} */ ([[1, st('leizi2', 'leizi2_skill_01_buff_01')],
    [2, st('leizi2', 'leizi2_skill_01_buff_02')], [3, st('leizi2', 'leizi2_skill_01_buff_03')]])))),
  // 2026-10-31: 麻痹 (the sim's 'palsy' stacks) is the BuffDB buff palsy[stack] (gamedata buff_table), overrideEffectKey
  // common_061_numb_01 over the head, whose SwitchableMultiEffectByBuffStackCnt on palsy[stack] creates common_061_numb_02 at
  // 2 stacks (EQUALS) and _03 from 3 (GE), pausing itself — a paused particle effect is inactive (official client)
  palsy: Object.freeze(cite('palsy[stack]', /** @type {readonly StackRow[]} */ ([[1, st('common', 'common_061_numb_01'), 2], [2, st('common', 'common_061_numb_02'), 3],
    [3, st('common', 'common_061_numb_03')]]))),
  // 临界 relic 修习雷针: rogue_2_sp_recovery_up[stack] creates [effect] (rogue_2_relic_fight_135_buff) at the first cast, and at
  // max_stack_cnt finishes it for [effect_2] (_buff_02)
  'relic:rogue_5_relic_fight_15': Object.freeze(cite('rogue_2_sp_recovery_up[stack]', /** @type {readonly StackRow[]} */ ([[1, st('rogue', 'rogue_2_relic_fight_135_buff'), 'max'],
    ['max', st('rogue', 'rogue_2_relic_fight_135_buff_02')]]))),
}));
/** A STACK_FX bound: a number, or the count info's `max` / `mid`. @param {StackBound} b @param {StatusFrom | null} from */
const bound = (b, from) => (typeof b === 'number' ? b : Number(from?.[b]) || Infinity);

/**
 * The fx code of a view's character (fxmap.js fxBundleOf: 'char_469_indigo' → 'indigo'), or ''.
 * @param {{ info?: { spine?: string, defId?: string } } | null | undefined} v
 */
function fxCode(v) { return codeOf(v && v.info && (v.info.spine || v.info.defId)); }
/** The fx code of a character's art id. @param {string | null | undefined | false} id */
function codeOf(id) { return id ? String(id).replace(/^char_\d+_/, '') : ''; }

/**
 * An enemy applier's defId by its unit id, as statusSource last saw its view (kept past the view; only read for an id
 * with no view, so an id a later battle reuses is read as its own view). Bounded: cleared at 512.
 * @type {Map<unknown, string>}
 */
const APPLIER_DEF = new Map();

/**
 * What the client needs of a 'status' on-event `e` (['status', id, key, 1, sourceId?, { fx?, n?, max?, mid?, by?, def?, also? }?],
 * sim battle/status.js lookInfo): the applier's fx code (resolved now: the applier may be gone by the next frame; `by` / `def`
 * name one this screen may not have seen), the buff's `fx` hint and its layer or stack count; `also`: the other buffs that
 * give the status now (`next`). null when the event carries none.
 * @param {Map<unknown, StatusView | null | undefined>} views
 * @param {readonly unknown[]} e
 * @returns {StatusFrom | null}
 */
export function statusSource(views, e) {
  const info = /** @type {{ fx?: unknown, n?: unknown, max?: unknown, mid?: unknown, by?: unknown, def?: unknown, also?: unknown } | null} */ (e[5] && typeof e[5] === 'object' ? e[5] : null);
  if (e[4] == null && !info) return null;
  /** @type {StatusFrom | null} */
  let next = null;
  if (Array.isArray(info?.also)) for (let i = info.also.length - 1; i >= 0; i--) {
    const one = statusSource(views, [e[0], e[1], e[2], 1, ...info.also[i]]);
    if (one) next = { ...one, next };
  }
  // `id`: the applier's unit id (2026-11-11 — wantedStatusFx's bySrc finds an enemy applier's view by it; `src` is its fx code);
  // `def` (2026-11-27): an enemy applier's defId, its binding once its view has left the field — what it left behind outlives
  // it (咸鳞汁推荐者's barrel zone buffs the enemies walking in after it died: APPLIER_DEF, the defId last seen for that id)
  const a = e[4] != null ? views.get(e[4]) : null;
  let def = a && a.isEnemy && typeof a.info?.defId === 'string' ? a.info.defId : null;
  if (def) { if (APPLIER_DEF.get(e[4]) !== def) { if (APPLIER_DEF.size >= 512) APPLIER_DEF.clear(); APPLIER_DEF.set(e[4], def); } }
  else if (!a && e[4] != null) def = typeof info?.def === 'string' ? info.def : APPLIER_DEF.get(e[4]) ?? null;
  return { src: (a ? fxCode(a) : codeOf(typeof info?.by === 'string' && info.by)) || null, id: e[4] ?? null, ...(def ? { def } : null), fx: info?.fx ?? null, n: Number(info?.n) || 0,
    ...(Number(info?.max) > 0 ? { max: Number(info?.max) } : null), ...(Number(info?.mid) > 0 ? { mid: Number(info?.mid) } : null), ...(next ? { next } : null) };
}

/**
 * The statuses a unit already holds as its view's info comes (UnitInfo `status`, sim battle/status.js statusesOf): key →
 * statusSource; app.js keeps it by the 'status' events for a view built later.
 * @param {unknown} list
 * @returns {Map<string, StatusFrom>}
 */
export function heldStatuses(list) {
  /** @type {Map<string, StatusFrom>} */
  const out = new Map();
  if (Array.isArray(list)) for (const x of list) if (Array.isArray(x) && typeof x[0] === 'string') out.set(x[0], statusSource(NO_VIEWS, ['status', null, x[0], 1, x[1], x[2]]) ?? { src: null, fx: null, n: 0 });
  return out;
}
/** @type {Map<unknown, StatusView>} */
const NO_VIEWS = new Map();

/** The STATUS_FX key of a sim 'status' key ('tremble', 'talent:weak_fragile' …), or null. @param {unknown} key @returns {string | null} */
export function statusFxKey(key) {
  if (typeof key !== 'string' || !key) return null;
  if (STATUS_FX[key] && key !== 'stealthAlly') return key;
  if (ALIAS[key]) return ALIAS[key];
  const tail = key.includes(':') ? key.slice(key.lastIndexOf(':') + 1) : key;
  if (STATUS_FX[tail] && tail !== 'stealthAlly') return tail;
  if (ALIAS[tail]) return ALIAS[tail];
  // keyword fallbacks as render/style.js STATUS_GUESS (the content buffs' own keys)
  if (/trembl/i.test(tail)) return 'tremble';
  if (/fear/i.test(tail)) return 'fear';
  if (/fragil|vulner/i.test(tail) && !/invul/i.test(tail)) return 'fragile';   // 'invulnerable' is no 脆弱
  if (/aspd/i.test(tail)) return /gain|up/i.test(tail) ? null : 'aspdDown';
  if (/slugg/i.test(tail)) return 'sluggish';
  if (/silen/i.test(tail)) return 'silence';
  if (/stun|daze/i.test(tail)) return 'stun';
  if (/sleep|slumber/i.test(tail)) return 'sleep';
  if (/levit/i.test(tail)) return 'levitate';
  if (/disarm/i.test(tail)) return 'disarm';
  return null;
}

/**
 * 2026-12-08 (official client; docs/rules/fx.md 「소환물의 공격 이펙트」 「유동체의 스킬 버프」): the buff a summon holds by its
 * mode while its owner's skill runs — fxgame.js summonFx says which (SummonState). 缪尔赛思's 流形: mlyss_s_N[buff] ON_BUFF_START
 * gives every 流形 mlyss_wtrman_s_N[effect_trigger], which makes mlyss_wtrman_s_N[effect] (INFINITY) by the 流形's mode
 * (CheckUnitCurrentMode: Default c1, Melee / Melee_S3 c2, Range / Range_S2 c3, none in Recharge); every mode it switches to
 * gives it again (mlyss_wtrman_t_1[listener] ON_BUFF_START → TriggerHostsBuffsByKeys mlyss_s_N[buff]), her skill's end
 * finishes it (FinishTokenBuffsById), its fall keeps none (`_retainedBuffsWhenDead`). An S3 split copy
 * (mlyss_wtrman_s3[summon_mark]) has it from mlyss_s_3[buff_refresh] instead, c2 in its Range mode as the template says.
 * `skills[n]`: skill n's key, played by mode (`when`); `copy`: the S3 copy's.
 * @type {Readonly<Record<string, { skills: readonly FxSpec[], copy?: FxSpec }>>}
 */
export const SUMMON_FX = Object.freeze({
  token_10030_mlyss_wtrman: Object.freeze({
    skills: Object.freeze([1, 2, 3].map((n) => keyed(`mlyss_wtrman_s_${n}[effect_trigger]`, 'mlyss_token', OWN))),
    copy: Object.freeze(cite('mlyss_s_3[buff_refresh]', /** @type {FxSpec} */ (['mlyss_token', 'token_10030_mlyss_wtrman_c2_skill_03_buff_01', OWN]))),
  }),
});
/** A summon's state for SUMMON_FX: its owner's running skill index, its mode index, whether it is an S3 split copy. @typedef {{ skill: number, mode: number, copy?: boolean }} SummonState */
/** @type {Map<FxSpec, Map<number, FxSpec>>} */
const BY_MODE = new Map();   // a SUMMON_FX `skills` spec → mode index → the spec with that mode as its state
/**
 * The SUMMON_FX spec of a summon `v` in state `s`, or null.
 * @param {StatusView} v
 * @param {SummonState} s
 * @returns {FxSpec | null}
 */
function summonSpec(v, s) {
  const e = SUMMON_FX[/** @type {string} */ (v.info?.defId)];
  if (!e) return null;
  if (s.copy) return e.copy ?? null;
  const base = e.skills[s.skill];
  if (!base) return null;
  let by = BY_MODE.get(base);
  if (!by) BY_MODE.set(base, (by = new Map()));
  let spec = by.get(s.mode);
  if (!spec) {
    const t = /** @type {KeyRef} */ (base[1]);
    by.set(s.mode, (spec = Object.freeze(/** @type {FxSpec} */ ([base[0], Object.freeze({ tpl: t.tpl, when: Object.freeze({ mode: s.mode }) }), base[2]]))));
  }
  return spec;
}

/** @type {Map<string, FxSpec>} */
const WANT = new Map();
/**
 * 2026-10-21 (docs/rules/fx.md 「적 상태의 버프 이펙트」): what a buff's end creates (its template's ON_BUFF_FINISH CreateEffect,
 * once — Nodes.CreateEffect.Execute), by the effect key of the buff's own effect: played as that effect ends
 * on a living unit (syncStatusFx), not as the unit dies or leaves.
 */
export const END_FX = Object.freeze(/** @type {Record<string, readonly PlaySpec[]>} */ ({
  // (a `keyed` spec's end comes with its key: specsOf) 泥岩 T1: mudrok_t_1[shield_c] (her last layer, LAYER_FX's first) — a hit with neither [shield_a] nor [shield_b] left creates
  // mudrok_buff_01_end on her (ON_TAKE_DAMAGE CreateEffect TARGET) as it breaks
  'mudrok/mudrok_buff_03_start': Object.freeze(cite('mudrok_t_1[shield_c]', [Object.freeze(/** @type {PlaySpec} */ (['mudrok', 'mudrok_buff_01_end', 'own']))])),
}));
/** @type {Map<string, readonly PlaySpec[]>} */
const END_OF = new Map();   // effect key → its end specs: an enemy buff's (wantedStatusFx, from fxgame.js enemyBuffFx), a keyed spec's (specsOf)
/** @type {Set<string>} */
const ONCE_OF = new Set();  // 2026-10-23: effect keys of an enemy's IMMEDIATELY buffs (enemyBuffFx `once`): flashed once as the status comes on
/** Every effect key syncStatusFx turns on (and so may turn off): not the prep 'golden' glow of fxgolden.js. */
const MINE = new Set(Object.keys(STATUS_FX));

/** @type {readonly FxSpec[]} */
const NO_SPECS = Object.freeze([]);
/** @type {WeakMap<Plays, Map<FxSpec, readonly FxSpec[]>>} */
const KEYED = new WeakMap();   // plays document → keyed spec → its specs
/**
 * The concrete specs of a `keyed` spec: the prefabs its key holds in `plays` (the loaded plays.json) — none without it —,
 * each ending into the key's `end` prefabs (END_OF). Memoised per plays document.
 * @param {FxSpec} spec
 * @param {Plays | null} plays
 * @returns {readonly FxSpec[]}
 */
function specsOf(spec, plays) {
  const t = /** @type {KeyRef} */ (spec[1]);
  if (!plays) return NO_SPECS;
  let memo = KEYED.get(plays);
  if (!memo) KEYED.set(plays, (memo = new Map()));
  let out = memo.get(spec);
  if (!out) {
    const k = plays.keys?.[t.tpl];
    const held = [...new Set([...(k?.held || []), ...whenPlays(k, t.when).filter((r) => r.role === 'held').map((r) => r.n)])];
    out = /** @type {readonly FxSpec[]} */ (Object.freeze(held.map((n) => Object.freeze([spec[0], n, ...spec.slice(2)]))));
    /** @type {readonly PlaySpec[]} */
    const ends = (k?.end || []).map((n) => Object.freeze(/** @type {PlaySpec} */ ([spec[0], n, OWN])));
    if (ends.length) for (const s of out) END_OF.set(`${s[0]}/${s[1]}`, ends);
    memo.set(spec, out);
  }
  return out;
}

/** @type {WeakMap<Plays, Map<string, readonly FxSpec[]>>} */
const STACKED = new WeakMap();   // plays document → `stacked` entry|count|max|mid → its specs
/**
 * The specs of a `stacked` STACK_FX entry at count `n` (`from`: the count info's max / mid) — none without `plays`.
 * @param {StackedFx} e
 * @param {number} n
 * @param {StatusFrom | null} from
 * @param {Plays | null} plays
 * @returns {readonly FxSpec[]}
 */
function stackedSpecs(e, n, from, plays) {
  if (!plays) return NO_SPECS;
  let memo = STACKED.get(plays);
  if (!memo) STACKED.set(plays, (memo = new Map()));
  const max = Number(from?.max) || null, mid = Number(from?.mid) || null;
  const id = `${e.tpl}|${n}|${max}|${mid}`;
  let out = memo.get(id);
  if (!out) {
    const k = plays.keys?.[e.tpl];
    const bb = { ...(max ? { max_stack_cnt: max } : {}), ...(mid ? { mid_stack_cnt: mid } : {}) };
    const on = whenPlays(k, { stacks: { [e.counted]: n }, bb, buffs: [] }).filter((r) => r.role === 'held').map((r) => r.n);
    out = Object.freeze([...new Set([...(k?.held || []), ...on])].map((name) => Object.freeze(/** @type {FxSpec} */ ([e.bundle, name, e.frac]))));
    memo.set(id, out);
  }
  return out;
}

/** @type {WeakMap<Plays, Map<string, FxSpec>>} */
const NAMED = new WeakMap();   // plays document → client key → its spec
/**
 * 2026-11-05: a status named after its client key, `:<id>` aside (a kit's buff, tools/build-fx-plays.mjs `b`), needs no KEY_FX
 * row: what that buff holds, from the prefab's own `_spawnLocation`, in the key's bundle. A key that only holds behind
 * conditions stands for them, as `keyedAll`: the sim gave the buff. null for every other status.
 * @param {string} status
 * @param {Plays | null} plays
 * @returns {FxSpec | null}
 */
function namedSpec(status, plays) {
  const keys = plays?.keys;
  if (!keys) return null;
  const last = status.charCodeAt(status.length - 1);   // (per frame: no regular expression for a key that ends in no digit)
  const key = !keys[status] && last >= 48 && last <= 57 ? status.replace(/:\d+$/, '') : status;
  const k = keys[key];
  if (!k?.b) return null;
  let memo = NAMED.get(plays);
  if (!memo) NAMED.set(plays, (memo = new Map()));
  let spec = memo.get(key);
  if (!spec) memo.set(key, (spec = Object.freeze(/** @type {FxSpec} */ ([k.b, Object.freeze(k.held?.length ? { tpl: key } : { tpl: key, when: ALL }), OWN]))));
  return spec;
}

/** @type {WeakMap<Plays, Set<string>>} */
const WORN = new WeakMap();   // plays document → its worn prefabs
/** (without plays.json: STACK_FX's own) @type {Set<string>} */
const NOT_WORN = STACK_WORN;
/**
 * 2026-11-06: the prefabs a kit's buff holds as a status (tools/build-fx-plays.mjs `worn`). namedSpec draws them on whoever wears
 * the buff, so a skill's name rule does not (fxgame.js ownedNow): 바이슨 S2's own buff started twice, his allies' on him.
 * With the STACK_FX rows' that the name rule would also play (STACK_WORN: 司霆惊蛰 S1's charge marks).
 * @param {Plays | null | undefined} plays
 * @returns {Set<string>}
 */
export function wornPrefabs(plays) {
  const keys = plays?.keys;
  if (!keys) return NOT_WORN;
  let set = WORN.get(plays);
  if (!set) {
    set = new Set(STACK_WORN);
    for (const k of Object.values(keys)) {
      if (!k.worn) continue;
      for (const n of k.held || []) set.add(n);
      for (const w of k.when || []) if (w.role === 'held') set.add(w.n);
    }
    WORN.set(plays, set);
  }
  return set;
}

/** @param {Map<string, FxSpec>} out @param {string} k @param {FxSpec | null | undefined} spec */
function put(out, k, spec) { if (spec && !out.has(k)) { out.set(k, spec); if (byNow != null) WANT_BY.set(k, byNow); } }
/**
 * 2026-11-17 (docs/rules/render.md 「스킨 모델 소재」): who applied the status each wanted effect key comes from (its applier's
 * unit id, statusSource `id`) — the client hooks a buff's effect by the buff's source (Entity.AddBuffEffect →
 * BattleController.CreateEffect → source TryHookEffect), so an applier drawn in a skin shows its skin's effect on the holder.
 * A key without one (the flag statuses, a status the sim sends without an applier, the ready effects) is the holder's own.
 * @type {Map<string, unknown>}
 */
const WANT_BY = new Map();
/** @type {unknown} */
let byNow = null;
/** @type {Plays | null} */
let playsNow = null;   // wantedStatusFx's `plays` (byName, keyed specs)
/**
 * 2026-11-11 (docs/rules/fx.md 「규정 살카즈 후예 무리」): an enemy's own status whose official effect follows a count on the
 * field — status key → (count) → the client buff keys (`own('key', …)`, its binding's buffFx) or null. 萨卡兹子裔集恨者 /
 * 集怒者 (sim 'ab:dklord', content/enemies/reborn.js kitLord): its GlobalAuraAbility enemy_dklord_aura on every 重生造物 puts
 * one stack of enemy_dklord_atk on the 集恨者 itself (`_buffOwner` BUFF_SOURCE); ON_BUFF_LATE_ENABLE creates
 * ememy_dklord_atk[effect_1] (overrideEffectKey enemy_dklord_buff_01) above 2 stacks and [effect_2] (enemy_dklord_buff_02)
 * from 5, ON_BUFF_FINISH ends [effect_2] under 5 and [effect_1] at 2 or fewer — the count is the 重生造物 on its field
 * (the stack count is uncapped, maxStackCnt −1; the sim caps only the ATK at max_valid_stack_cnt).
 */
/** @type {Set<unknown>} */
const BLOODSUCKER_MARK = new Set(['enemy_1220_dzoms', 'enemy_1220_dzoms_2', 'enemy_1221_dzomg', 'enemy_1221_dzomg_2']);   // their CommonAbility/mark
const COUNTED_TAGS = Object.freeze(/** @type {Record<string, { count: (v: StatusView) => unknown, tag: (n: number) => string | null }>} */ ({
  'ab:dklord': Object.freeze({ count: (v) => v.isEnemy && BLOODSUCKER_MARK.has(v.info?.defId),
    tag: (n) => (n >= 5 ? 'ememy_dklord_atk[effect_1]|ememy_dklord_atk[effect_2]' : n > 2 ? 'ememy_dklord_atk[effect_1]' : null) }),
}));
const COUNTED = Object.entries(COUNTED_TAGS);
/**
 * 2026-11-12 (docs/rules/fx.md 「규정 영혼의 유해 무리」): enemy_lrmzrd[fx_ctrl] / enemy_lrwzrd[fx_ctrl] by the souls held
 * (soulBuff ≥ 1 / 2 / 3: enemy_v050[fx][stack_1] / _2 / _3, each kept once created, finished as the count drops below it).
 */
const SOUL_TAGS = Object.freeze([null, 1, 2, 3].map((n) => (n ? Array.from({ length: n }, (_, i) => `enemy_v050[fx][stack_${i + 1}]`).join('|') : null)));
/** Live views on the field that each COUNTED_TAGS entry counts (syncStatusFx sets them once per frame). @type {Map<string, number>} */
const countedNow = new Map();
/** Count the views COUNTED_TAGS counts (`views`: the field's views; alive, not leaving). @param {Map<unknown, StatusView | null | undefined>} views */
export function countForStatus(views) {
  countedNow.clear();
  for (const [k, c] of COUNTED) {
    let n = 0;
    for (const v of views.values()) if (v && v.alive && !v.remove && c.count(v)) n++;
    countedNow.set(k, n);
  }
}
/** @param {Map<string, FxSpec>} out @param {FxSpec | null | undefined} spec */
const byName = (out, spec) => {
  if (!spec) return;
  if (typeof spec[1] === 'string') put(out, `${spec[0]}/${spec[1]}`, spec);
  else for (const s of specsOf(spec, playsNow)) put(out, `${s[0]}/${s[1]}`, s);
};

/**
 * 2026-11-06: whether a skill's ReadySkillEffect shows on `v` now (official client: OnTick creates its effects once the skill IsAvailable —
 * SP enough, the owner in no abnormal state —, OnSkillStart ends them when `_stopBeforeCast`, OnSkillEnd always). Latched in `v._fxReady`: a
 * stun starting later does not end it, as nothing in the client looks again once they are created. A second stored charge shows on through the
 * skill: the client ends and recreates it the next tick.
 */
const NO_SKILL = UF.STUNNED | UF.FROZEN | UF.SLEEP;
/** @param {StatusView} v @param {unknown} stop @param {number} [f] @returns {boolean} */
export function readyHolds(v, stop, f = v.flags | 0) {
  const active = !!(f & UF.SKILL);
  const avail = v.charge > 0 || (!active && v.spMax > 0 && v.sp / v.spMax >= 0.999);
  if (!avail && (stop || !active)) return (v._fxReady = false);
  if (avail && !v._fxReady && !(f & NO_SKILL)) v._fxReady = true;
  return !!v._fxReady;
}

/**
 * The effects `v` should show now: effect key → spec. STATUS_FX keys for the catalogue statuses (`stealth` already
 * resolved to the side's prefab key), `bundle/prefab` for the buff effects (SOURCE_FX / KEY_FX / LAYER_FX / STACK_FX).
 * `v.statusFrom` (UnitView.onStatus): status key → statusSource(). `plays`: the loaded plays.json (`keyed` specs).
 * @param {StatusView} v
 * @param {Map<string, FxSpec>} [out]
 * @param {EnemyBuffFn | null} [ebuff]
 * @param {Plays | null} [plays]
 * @param {((view: StatusView) => ReadyFx | null) | null} [readyOf]
 * @param {((id: unknown) => StatusView | null | undefined) | null} [viewOf]
 * @param {((view: StatusView) => SummonState | null) | null} [summonOf] a summon's state for SUMMON_FX (fxgame.js summonFx)
 * @returns {Map<string, FxSpec>}
 */
export function wantedStatusFx(v, out = WANT, ebuff = null, plays = null, readyOf = null, viewOf = null, summonOf = null) {
  out.clear();
  WANT_BY.clear();
  byNow = null;
  playsNow = plays;
  const f = v.flags | 0;
  // 2026-10-21: an enemy's own buff effects (fxgame.js enemyBuffFx — its prefab's buffs; ebuff(view, kind, tag) → { on, ends })
  /** @type {((kind: string, tag?: string | null) => EnemyBuffs | null) | null} */
  const own = v.isEnemy && typeof ebuff === 'function' ? (kind, tag) => ebuff(v, kind, tag) : null;
  // 2026-11-10: a buff an enemy's ability puts on an ally (its `fxTag` 'buff:…', the status's applier `src`) — that enemy's
  // binding of the buff, drawn on the ally: 淤困之茧's acweb[vfx], which its acweb[bundling] creates on the operator it binds
  // (`viewOf`: the field's views by id). 2026-11-27 (docs/rules/render.md 「적 프리팹 모드의 클립 — 액젓 추천자·수둔 닌자」):
  // on an enemy too, when its own binding lacks the key — 咸鳞汁推荐者's barrel zone puts wintun_t[attack_speed] on the
  // enemies in it; an applier whose view has left is found by its defId (statusSource `def`)
  /** @type {((from: StatusFrom | null, tag: string) => EnemyBuffs | null) | null} */
  const bySrc = typeof ebuff === 'function' && typeof viewOf === 'function'
    ? (from, tag) => {
      if (from?.id == null || from.id === /** @type {{ id?: unknown }} */ (v).id) return null;
      const s = viewOf(from.id);
      if (s) return s.isEnemy ? ebuff(s, 'key', tag) : null;
      return from.def ? ebuff({ flags: 0, charge: 0, sp: 0, spMax: 0, isEnemy: true, info: { side: 'enemy', defId: from.def } }, 'key', tag) : null;
    } : null;
  /** @param {EnemyBuffs} r */
  const byOwn = (r) => {
    for (const s of r.on) {
      byName(out, s);
      const k = `${s[0]}/${s[1]}`, e = r.ends?.get(k);
      if (e) END_OF.set(k, e);
      if (r.once?.has(k)) ONCE_OF.add(k);
    }
  };
  // 2026-10-23: the passive buffs of the mode an enemy with several modes is in (prisoners' 【解放】, 守墓石像's statue, the
  // 逐火 ember …) — held while the mode is on; one a status names too is the same `bundle/prefab` key, drawn once
  if (own) { const r = own('mode'); if (r) byOwn(r); }
  // 2026-11-12: the souls a 魂灵法骸 / 魂灵残迹 holds (fxgame.js soulFx counts them) — its [fx_ctrl]'s stack buffs, 1 … n together
  if (own && /** @type {number} */ (v._fxSouls) > 0) { const r = own('key', SOUL_TAGS[Math.min(SOUL_TAGS.length - 1, /** @type {number} */ (v._fxSouls))]); if (r) byOwn(r); }
  // the 晕眩 and 沉睡 effects are their statuses' (below): the STUNNED bit also stands for a 浮空 and a rebirth, whose buffs
  // name none. The flags alone draw them only on a view told of no status
  const told = !!v.statuses?.size;
  if (f & UF.STUNNED && !told) put(out, 'stun', STATUS_FX.stun);
  if (f & UF.FROZEN) put(out, 'freeze', frozenFx(v));
  if (f & UF.COLD) put(out, 'cold', STATUS_FX.cold);
  if (f & UF.SLEEP && !told) put(out, 'sleep', STATUS_FX.sleep);
  if (f & UF.STEALTH) {
    const k = f & UF.CAMOU ? 'camou' : v.isEnemy ? 'stealth' : 'stealthAlly';
    // a 迷彩 whose applier SOURCE_FX names draws its buff's own effect (the statuses below), not the common one
    // (another 迷彩 beside it, by a buff that names none, still draws it)
    let camouOwn = false;
    if (k === 'camou') for (let s = v.statusFrom?.get?.('camou') ?? null; s; s = s.next ?? null) if (!(camouOwn = s.src != null && s.src in SOURCE_FX.camou)) break;
    // an enemy's 隐匿 is its own invisible buff's effect: common_invisible for most, 假想敌：骨刺's enemy_acbunn_buff, 家族灭迹人's
    // enemy_sgkill_buff, 锏's second form enemy_blkswb_buff_03 (enemy-modes.json `stealth`: its buffs with the INVISIBLE flag)
    const r = k === 'stealth' && own ? own('stealth') : null;
    // 2026-11-17: a 隐匿 a tile gives is that tile buff's effect (the statuses below) — the common one only for a 隐匿 status
    // beside it (another 隐匿 the sim sends without a status cannot be told from the tile's)
    const tileOnly = k !== 'camou' && !r && !v.statuses?.has?.('stealth') && tileStealth(v.statuses);
    const camouOnly = k === 'camou' && !v.statuses?.has?.('camou') && ownCamou(v.statuses);   // (as a tile's)
    const hide = !v.isEnemy && f & UF.SKILL ? SKILL_HIDDEN[fxCode(v)] : null;
    const bySkill = hide && hide.skill === v.info?.skillIndex ? hide : null;
    if (bySkill) byName(out, bySkill.spec);
    const skillOnly = !!bySkill && bySkill.camou === (k === 'camou') && !v.statuses?.has?.(bySkill.camou ? 'camou' : 'stealth');
    if (r) byOwn(r); else if (!skillOnly && !tileOnly && !camouOnly && !camouOwn) put(out, k, STATUS_FX[k]);
  }
  if (v.statuses) {
    for (const k of v.statuses) {
      /** @type {StatusFrom | null} */
      let from = v.statusFrom?.get?.(k) || null;
      // each buff that gives the status now draws its own (`next`; the `continue`s below go on to it)
      do {
        byNow = from?.id ?? null;
        const counted = own ? COUNTED_TAGS[k] : null;
        if (counted) {
          const tag = counted.tag(countedNow.get(k) || 0), r = tag ? /** @type {NonNullable<typeof own>} */ (own)('key', tag) : null;
          if (r) byOwn(r);
          continue;
        }
        // the client buff an enemy's own status stands for (its `fxTag` 'buff:<client buff keys>'), a rebirth's 无敌 (`ab:…:inv`,
        // reborn() in server/sim/content/enemies/archetypes.js): the enemy's own buff effects — none bound, nothing drawn
        const tag = typeof from?.fx === 'string' && from.fx.startsWith('buff:') ? from.fx.slice(5) : null;
        if (tag != null || /^ab:.*:inv$/.test(k)) {
          // (2026-12-24) a tag that names its enemy ('<enemy id>/<key>') is read in that enemy's binding, whoever wears the buff
          const r = tag?.includes('/') ? (typeof ebuff === 'function' ? ebuff(v, 'key', tag) : null)
            : (own ? (tag != null ? own('key', tag) : own('inv')) : null) ?? (bySrc && tag != null ? bySrc(from, tag) : null);
          if (r) byOwn(r);
          continue;
        }
        // a buff named by its `fxTag` (HINT_FX) draws its own effect before the status's applier table: 萨尔贡's 流沙 束缚 is a
        // sourceless 'bind', which SOURCE_FX would draw as nothing
        const hinted = typeof from?.fx === 'string' ? HINT_FX[from.fx] : null;
        if (hinted) { byName(out, hinted); continue; }
        const per = SOURCE_FX[k];
        const e = per ? per[from?.src || fxCode(v)] : null;
        if (per && (e || !STATUS_FALLBACK.has(k))) {
          byName(out, Array.isArray(e) ? /** @type {FxSpec} */ (e) : e && from?.fx != null ? /** @type {Readonly<Record<string, FxSpec>>} */ (e)[/** @type {string} */ (from.fx)] : null);
          continue;
        }
        const kf = KEY_FX[k] ?? KEY_FX[k.replace(/:\d+$/, '')];
        // (a RENEWED key's row is a spec)
        if (kf && RENEWED.has(k)) { if (/** @type {FxSpec} */ (kf)[0]) put(out, `${/** @type {FxSpec} */ (kf)[0]}/${/** @type {FxSpec} */ (kf)[1]}#${from?.n || 0}`, /** @type {FxSpec} */ (kf)); continue; }
        if (kf) {
          const spec = typeof kf === 'function' ? kf(v, from) : kf;
          if (spec && Array.isArray(spec[0])) for (const s of /** @type {readonly FxSpec[]} */ (spec)) byName(out, s); else byName(out, /** @type {FxSpec | null} */ (spec));
          continue;
        }
        const layers = LAYER_FX[k];
        if (layers) { for (let i = 0; i < Math.min(layers.length, from?.n || 0); i++) byName(out, layers[i]); continue; }
        const entry = STACK_FX[k] ?? STACK_FX[k.replace(/:\d+$/, '')];
        // (a `by` entry: the holder's own — none for a holder it does not name)
        const stacks = entry && 'by' in entry ? /** @type {StackBy} */ (entry).by[fxCode(v)] ?? null : /** @type {StackedFx | readonly StackRow[] | undefined} */ (entry);
        if (entry && !stacks) continue;
        if (stacks) {
          const n = from?.n || 1;
          if (/** @type {StackedFx} */ (stacks).tpl) for (const s of stackedSpecs(/** @type {StackedFx} */ (stacks), n, from, plays)) put(out, `${s[0]}/${s[1]}`, s);
          else for (const [min, spec, below] of /** @type {readonly StackRow[]} */ (stacks)) if (n >= bound(min, from) && (below == null || n < bound(below, from))) byName(out, spec);
          continue;
        }
        const named = namedSpec(k, plays);
        if (named) { byName(out, named); continue; }
        const s = statusFxKey(k);
        if (s === 'stealth' || s === 'camou') continue; // by the flags above (side, 迷彩)
        if (s === 'freeze') { put(out, s, frozenFx(v)); continue; }
        if (s && STATUS_FX[s]) put(out, s, typeof STATUS_FX[s][1] === 'string' ? STATUS_FX[s] : specsOf(STATUS_FX[s], plays)[0]);
      } while ((from = from?.next ?? null));
    }
  }
  byNow = null;
  // 2026-12-08: the buff its owner's skill gives a summon, by its mode (SUMMON_FX)
  const sm = summonOf && !v.isEnemy ? summonOf(v) : null;
  if (sm) byName(out, summonSpec(v, sm));
  const ready = readyOf && !v.isEnemy ? readyOf(v) : null;
  if (ready && readyHolds(v, ready.stop, f)) for (const [k, spec] of ready.specs) put(out, k, spec);
  return out;
}

/** Whether the effect layer draws status effects now (fxgame.js statusLayer). @param {StatusFxApi} fxGame */
function layerOn(fxGame) { return typeof fxGame.statusLayer === 'function' ? !!fxGame.statusLayer() : true; }
/**
 * Whether the drawn icons stand in (fxgame.js statusStandIn: only where the effects cannot play — while the effect index
 * loads neither shows; 2026-11-15, the icons used to flash first). A layer without the question: while it is off.
 * @param {StatusFxApi} fxGame
 */
function iconsOn(fxGame) { return typeof fxGame.statusStandIn === 'function' ? !!fxGame.statusStandIn() : !layerOn(fxGame); }

/**
 * Sync every live unit's status effects with `fxGame` (render/fxgame.js statusOn / statusOff). `views`: the field's
 * views (Map). Units not in battle (prep), dead or culled show none. Sets `view._statusIcons` (units.js): the drawn icons
 * only while the layer is off.
 * @param {Map<unknown, StatusView | null | undefined>} views
 * @param {StatusFxApi | null | undefined} fxGame
 * @param {unknown} battle
 */
export function syncStatusFx(views, fxGame, battle) {
  if (!fxGame || typeof fxGame.statusOn !== 'function') return;
  const icons = iconsOn(fxGame);
  const ebuff = typeof fxGame.enemyBuffFx === 'function' ? fxGame.enemyBuffFx : null;
  const plays = typeof fxGame.plays === 'function' ? fxGame.plays() : null;
  const readyOf = typeof fxGame.readyFx === 'function' ? fxGame.readyFx : null;
  const summonOf = typeof fxGame.summonFx === 'function' ? fxGame.summonFx : null;
  const viewOf = (/** @type {unknown} */ id) => views.get(id);
  countForStatus(views);
  for (const v of views.values()) {
    if (!v || typeof v.flags !== 'number') continue;
    v._statusIcons = icons;
    const on = v._fxStatusOn;
    const live = battle && v.alive && !v.prep && !v.remove;
    const want = live ? wantedStatusFx(v, WANT, ebuff, plays, readyOf, viewOf, summonOf) : (WANT.clear(), WANT);
    for (const [k, spec] of want) {
      if (on && on.has(k)) continue;
      const [bundle, name, frac, hold, kept] = spec;
      // (an IMMEDIATELY buff's effect, ONCE_OF: finished as it starts — kept in `on` till the status ends, so not again)
      // (2026-11-17) `src`: the unit whose skin it shows — its applier (WANT_BY; null once gone from the field), else the holder
      // (a wanted spec names its prefab: byName resolved the keyed ones)
      if (fxGame.statusReady(bundle, /** @type {string} */ (name))) {
        const by = WANT_BY.get(k);
        if (by != null) (v._fxStatusBy ||= new Map()).set(k, by);
        MINE.add(k);
        if (COLOR_MODIFIER_FX.has(/** @type {string} */ (name))) (v._fxTint ||= new Set()).add(k);
        fxGame.statusOn(v, bundle, /** @type {string} */ (name), k, frac, hold, false, ONCE_OF.has(k), !!kept, by == null ? v : views.get(by) ?? null);
      }
    }
    // local patch: not the prep 'golden' glow (fxgolden.js); local patch (maintainer report 2026-10-08): `now` — an ended
    // status takes its effect's particles with it (buff_stun's mark lives 10 s: it hung on beside the next stun's), after
    // the prefab's `_delayToFinish` as the client's Effect.FinishMe does (2026-10-11, fxgame.js statusOff; buff_stun 0)
    if (on) {
      for (const k of [...on]) {
        if (want.has(k) || !MINE.has(k)) continue;
        fxGame.statusOff(v, k, true);
        v._fxTint?.delete(k);
        const by = v._fxStatusBy?.get(k);
        if (by != null) /** @type {Map<string, unknown>} */ (v._fxStatusBy).delete(k);
        // 2026-10-21: a buff's end effect, once, when the buff ends on a living unit (END_FX, an enemy buff's `buffEnd`)
        const end = live ? END_FX[k] || END_OF.get(k) : null;
        if (end && typeof fxGame.statusOnce === 'function') for (const [b, n] of end) fxGame.statusOnce(v, b, n, by == null ? v : views.get(by) ?? null);
      }
    }
  }
}
