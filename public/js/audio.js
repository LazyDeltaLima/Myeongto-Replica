// Audio manager (Web Audio): BGM per phase, UI SFX, per-unit battle SFX, operator battle voice. Never throws.
//
// Sources: data/assets.json → audio (docs/ASSETS.md):
//   bgm { lobby, prep, combat, combatAlts?: [ {intro?, loop}, … ], boss: { intro?, loop } },
//   bossBgm { [bossId]: { intro?, loop } },
//   voice { [charId]: { start, faceEnemy, select, place, skill1…skill4, squad, squadFirst, result*, gacha } },
//   sfx.ui { click, buy, sell, refresh, freeze, levelup, merge, equip, ready, timer, yourTurn, … },
//   sfx.battle { deploy, tokenDeploy, charDie, tokenDie?, enemyDie, enemyHit, heal, killCoin, … },
//   sfx.units { [charId|tokenId|enemyId]: { attack?, hit?, skill?, die?, born?, mix?: { [role]: { p?, vol? } } } }.
//
// - The AudioContext is created on the first user gesture (pointerdown/keydown/touchend), so browsers
//   never block or warn; everything requested before that is remembered (BGM) or dropped (SFX).
// - Channels: master → { bgm, sfx, voice, chat } gains; volumes from settings (0..1) + mute. Tab hidden ⇒ suspend
//   (except while `keepAwake` — the 랜덤 매칭 wait: UI sounds only, BGM and voice silent).
// - Chat notification (`chatNotification`, ui/chat.js): another player's new chat line plays the official emote sound
//   (`sfx.ui.emote`) on its own channel (settings 聊天提示音 / 提示音音量), one at a time and at most once per
//   `chatCooldown` s (settings 提示间隔, at least the sound's length + 0.5 s); a line arriving meanwhile is dropped,
//   never queued. A hidden tab plays none, `keepAwake` or not.
// - BGM: `intro` then `loop` (1 s crossfade); switching tracks fades out/in (0.8 s). The same loop URL
//   keeps playing across phases (prep and combat share a track).
// - 开战 BGM: `bgm.combatAlts` are the mode's own battle tracks (塞壬唱片 骑士之日 / 无畏者). The track is fixed per
//   round, not drawn: 无畏者 through rounds 1–7 and 骑士之日 from round 8 on (`combatTrackFor`, the official
//   schedule), so every client of a match hears the same one, a fight never switches track halfway through and the
//   联防 that follows a 作战 keeps its round's track.
// - 干员战斗语音 (`audio.voice`, user request): an operator says the official line of the moment it is in —
//   行动出发 start, 行动开始 faceEnemy, 选中干员 select, 部署 place, 作战中1-4 skillN and the settlement's
//   结算 result* (all battle-only; the 休整期 is silent). Voices are seconds long and a battle deploys eight
//   operators, then fires dozens of skills, so they run on their own channel (own gain, settings 干员语音) through
//   VoiceGate: one line at a time, a global gap, a per-unit per-slot cooldown, and a higher-priority line taking the
//   channel over — the official scheduling of `audio_data.json battleVoice.voiceTypeOptions`.
// - Battle SFX from `b.ev` tuples (`handleBattleEvents`): (2026-10-10, docs/rules/audio.md 「효과음 재생: 피치·
//   동시 재생 상한」) the official SoundFXBank.Play — a bank at its maxSoundAllowed cuts its oldest sound for the new one
//   (popOldest) or drops the new one, and every play draws its pitch in the sound's [minPitch, maxPitch] (manifest
//   `sfx.bank`); no per-unit or per-URL gap. MAX_VOICES concurrent battle sounds at most (SfxLimiter).
// - Impact sounds (user playtest #4 item 6): a 'dmg' plays the `hit` sound of the unit whose hostile attack ('atk' on a
//   unit of the other side) aimed at the target — once, within IMPACT_WINDOW_MS, and only for phys / arts / true damage. A 'voidHit' (a hit dodged,
//   cancelled or all shielded) is the same; damage without a source (无来源) is no hit.
//   A heal "attack" ('atk' of a healer on an ally, chain heals) never makes the healer the author of the next damage
//   on that ally (纯烬艾雅法拉's heals made every later hit on a healed ally ring her impact sound), element gauge fills
//   and DoTs play none, and a chain bounce ('chain' / 'chainHeal': its first id is the previous target) plays no attack
//   sound of that target. An operator's attack / hit sound that is a skill-mode file of its own (official names end in
//   `_n` for the normal attack, `_d` / `_h` / `_s` for its skill modes — the manifest picked 纯烬艾雅法拉's S3 impact
//   p_imp_gtshpbrnch_s as her `hit`) never plays for a normal attack (normalAttackSfx).
// - The official bank mix of a unit's own attack / hit / die / born sound (`mix`, tools/assets/audio.mjs bankMix; community
//   report #30): it plays with chance `p` — 猎狗pro / 深池侦察犬's attack bank is 80 % silence, so they bark on about one
//   attack in five (never replaced by the generic enemy sound) — at its base gain × `vol`, capped at 1: an official volume
//   below 1 is quieter (妖怪's 0.7), none is louder than before (unitGain).
// - Deaths/deployments follow the official per-class defaults (unitSoundClass): only operators play the
//   operator-knocked-down sound; summons use the token sounds; a summon used up by its own effect (fx `consumed`,
//   香槟炸弹) plays its impact sound instead of a death sound. A unit whose prefab keys its death signal by its own id
//   and has no bank of that name dies silent (sfx.units[id].dieOff: W's 此面向敌; docs/rules/audio.md 「소환물·장치의 죽음 소리」).
// - Buffers are fetched once and cached (LRU); failed fetch/decode ⇒ silent (logged once as a warning).
//
// `bgmKeyFor(route, pub)` picks the track for the current screen/phase (main.js calls `audio.install()`,
// which follows the store).

import { BATTLE_PHASES, PHASE, PREBUILT_INTERVAL, UF } from '../../shared/constants.js';
import { CHAIN_KINDS } from '../../shared/faceTurn.js';
import { dieIsDeath, leakIsHarmful } from '../../shared/protocol.js';
import { enemyRecordMode } from '../../shared/skill-modes.js'; // 2026-10-23: an ally from an enemy record (炎佑)
import { mediaUrl } from './media.js';
import { officialGain, groupGain, battleGain, modeEntry, BATTLE_GROUP, VOICE_GAIN, startSkillLoop, stopSkillLoop, stopSkillLoops, holdsSkillLoop, skillLoopOf, loopGain, stopUnitLoops, skillExtrasOf, castCuesOf, skillBeginOf, bankPlayOf, sitePlayOf, battleSitePlay, playPitch, skillEndOf, modeOn, roleGroup, cueSetOf, cueAbility, pickVariant, cuesAt, cueFile } from './audioOfficial.js'; // local patch: official mix + skill-mode sounds + skill loops / extras + bank play values
/**
 * @typedef {{ [key: string]: any }} SoundUnit a tracked battle unit (AudioManager._track: def, defId, kind, side, skillIndex …) (any: read field by field)
 *   and what the event handlers keep on it, read field by field
 * @typedef {{ [key: string]: any } | null | undefined} FxExtra a sim fx event's extra (its 5th field) (any: read field by field)
 * @typedef {(id: unknown) => (SoundUnit | undefined)} UnitOf the tracked unit of a battle unit id
 * @typedef {{ volume?: number, rate?: number | null, limited?: boolean, bank?: string | null, unitKey?: string | number | null,
 *   pop?: { max: number, pop?: boolean } | null, delay?: number | null, channel?: string | null, play?: unknown }} PlayOpts AudioManager._play's
 */
import { holdSnapshot, sfxOut, snapshotHookOf } from './audioSnapshot.js'; // local patch: mixer snapshots (归溟幽灵鲨's 替身 switch)

/**
 * 2026-10-10: concurrent battle sounds at most the client's real voice count (its AudioManager setting m_RealVoiceCount, 32);
 * the old 8 + 160 ms per unit + 45 ms per URL + 2 per URL had no official basis.
 */
const MAX_VOICES = 32;
/** A bank the manifest has no values for: the official majority (maxSoundAllowed 2, popOldest — 9,950 of 13,000 banks). */
const DEFAULT_BANK = Object.freeze([1, 1, 2, 1]);
/**
 * 2026-11-28, docs/rules/audio.md 「효과음 재생: 피치·동시 재생 상한」: the SfxLimiter list of a unit's sound — the client caps
 * in the bank object (SoundFXBank.Play), so a sound whose bank the manifest numbers (`b` / `bk`, skill-mode-sfx.mjs cueBanks)
 * is held to `bank:<b>` wherever it plays (its cues, its named sounds, other models), `other` without one.
 * @param {unknown} b @param {string} other
 */
const bankKey = (b, other) => (Number.isInteger(b) ? `bank:${b}` : other);
/**
 * 2026-11-28, docs/rules/audio.md 「배치 효과음」: the seasons whose items arriving in the hand / 装备区 sound as an operator
 * piece placed (ON_UNIT_BORN `.char`, b_char_set) — 规程, from an official recording (an equipped operator sold, its
 * equipment back in the 装备区); the last season's client makes them token dummies (`.token`, b_char_tokenset).
 */
const CHAR_ITEM_SEASONS = new Set(['act3autochess']);
/**
 * The bond layer-up cue (`bondUp`, upstream #482; docs/rules/audio.md 「맹약 층 효과음」): the official bank
 * battle.ON_ACT1AUTOCHESS_ADD_BOND holds one sound (maxSoundAllowed 1, popOldest) — one channel, a new cue cuts the one on
 * air, no cooldown. BOND_BANK is its SfxLimiter key; BOND_POP its values when the manifest has none for the file.
 */
const BOND_BANK = 'ui:bondUp';
const BOND_POP = Object.freeze({ max: 1, pop: true });
/** Its volume (the activation cue's since before #482). */
const BOND_VOLUME = 0.7;
/** A second trigger of one preparation update (a layer gain and a bond turning on) within this many ms keeps the cue. */
const BOND_SAME_UPDATE_MS = 400;
/** local patch: a battle 'deploy' this soon (real ms) after a prep drop-in of the same model stays silent (round start). */
const PREP_DEPLOY_OVERLAP_MS = 1500;
/**
 * The battle-start deployment (docs/rules/audio.md 「오퍼레이터 음성」): the sim deploys one piece group every PREBUILT_INTERVAL
 * game s (server/sim/battle/lifecycle.js _prebuiltStep, client `_Prebuilt`) and starts the wave clock one interval after the
 * last — the client's ON_BATTLE_STARTED, which has no event of its own. A field's opening = its first deploys while each
 * comes within one interval (+ OPENING_SLACK_MS of delivery jitter) of the one before; the battle start's line plays
 * when that much time passed after the last.
 */
const OPENING_SLACK_MS = 80;
/** The first of these events in a field ends its opening deployment (the fighting began). */
const OPENING_ENDS = new Set(['atk', 'dmg', 'die', 'leak']);
/**
 * 漏怪: the original Arknights exit alarm (`sfx.battle.leak`, `battle/b_ui/b_ui_alarmenter`) runs **1.44 s**, and the
 * official bank is a one-shot: `battle.ON_ENEMY_REACHED_EXIT` carries `maxSoundAllowed: 1` with `popOldest: true` on the
 * `Battle_UI_Important` mixer, i.e. **never two at once** (a new escape replaces the one still ringing). We keep the
 * "never two at once" half and leave the rest of the cue alone: leaks closer together than the cue is long are the same
 * disaster and share one alarm, so a line that breaks costs one clear ring per 1.5 s instead of a stutter of restarts.
 * (The SFX limiter still applies on top.)
 */
const LEAK_SFX_GAP_MS = 1500;
const BUFFER_CACHE = 180;
/** Decoded-PCM budget of the buffer cache beside its entry count: a voice line decodes to 0.4–1.3 MB (see _buffer). */
const BUFFER_BYTES = 64 * 1024 * 1024;
const XFADE_S = 1;
const FADE_S = 0.8;
/** Voice: shortest gap between two lines, and the crossfade of a higher-priority line taking the channel (official 0.1 s). */
const VOICE_GAP_MS = 1200;
const VOICE_XFADE_S = 0.1;
/** 'dmg' types that are an attack's impact (element gauge fills / 元素伤害 carry the element's name instead). */
const IMPACT_TYPES = new Set(['phys', 'arts', 'true']);
/** The Spine clip events the client sounds (AnimationConsts ON_PLAY_AUDIO_EVENT[_1–3]; AudioManager.spineEvent). */
const SPINE_AUDIO_EVENT = /^OnPlayAudio(?:_[1-3])?$/;
/**
 * The `sfx.kit` key of a 卫戍协议 template effect (sim status event 'tplfx') whose buff carries an `audioSignal`, played
 * as it starts (bank battle.ON_BUFF_START.<signal>). The mode's templates have one: 卡西米尔 [ex]'s [ex_damage_effect].
 */
/** @type {Readonly<Record<string, string>>} */
export const TPL_FX_SOUNDS = Object.freeze({ common_071_bond_kazimierz_hit_01_new: 'kazimierz:ex' });
/** 昆图斯's 物种爆发: dslily_doom[effect] lasts 3.2 s from the Doom's ON_SPELL_ON and triggers every 1 s (its BuffData). */
const DSLILY_DOOM_TICKS = Object.freeze([1, 2, 3]);
/** “萨米的意志”'s Doom: enemy_smdeer_doom[audio] (1.8 s from ON_CAST_START) plays its sound as it ends. */
const SMDEER_DOOM_AFTER = 1.8;
/** “帝国的甲胄”'s barrage: Skills/Appear/effect puts enemy_vtsk_skillRange on its target, whose 0.8 s inner buff ends into the
 *  range tile effect and its sound (2026-11-03, EN client prefab + buff templates). */
const VTSK_RANGE_AFTER = 0.8;
/** @type {Readonly<Record<string, string>>} */
const REBORN_SOUNDS = Object.freeze({ enemy_1512_mcmstr: 'mcmstr:reborn' });
/** @type {Readonly<Record<string, string>>} */
const STATUE_SOUNDS = Object.freeze({ enemy_1172_dugago: 'dugago:reborn', enemy_1172_dugago_2: 'dugago:reborn' });
/** @type {Readonly<Record<string, string>>} */
const REVIVE_SOUNDS = Object.freeze({
  enemy_1288_duskls: 'duskls:revive', enemy_1288_duskls_2: 'duskls:revive', enemy_1292_duskld: 'duskld:revive', enemy_9010_acpupp: 'acpupp:revive',
});
/** An enemy's kit buff whose end sounds: 喷气人's flight (ab:takeoff) ends into balloon_s[land] (its audioSignal). */
/** @type {Readonly<Record<string, Readonly<Record<string, string>>>>} */
const ENEMY_STATUS_OFF_SOUNDS = Object.freeze({ enemy_2004_balloon: Object.freeze({ 'ab:takeoff': 'balloon:land' }) });
/** @param {string} key @param {string} holderDef */
export function enemyStatusOffSound(key, holderDef) { return ENEMY_STATUS_OFF_SOUNDS[holderDef]?.[key] ?? null; }
/**
 * 2026-11-12, docs/rules/audio.md 「원소 폭발 소리」: the `sfx.kit` keys of an element burst (sim fx 'burst' { id, element }) as it
 * starts, by the sim's element (burn 灼燃 = FIRE, erosion 侵蚀 = WATER, neural 神经损伤 = SANITY, apoptosis 凋亡 = DARK, rampage
 * 狂躁 = ANGER). Both sides sound, except an operator's 狂躁 (ep_break_anger_char creates no buff with a signal).
 */
/** @type {Readonly<Record<string, readonly string[]>>} */
const BURST_SOUNDS = Object.freeze({
  burn: Object.freeze(['ep:fire', 'ep:fireshow']), erosion: Object.freeze(['ep:water']), neural: Object.freeze(['ep:sanity']),
  apoptosis: Object.freeze(['ep:dark']), rampage: Object.freeze(['ep:anger']),
});
/** @param {FxExtra} ex @param {UnitOf} unitOf */
export function elementBurstSounds(ex, unitOf) {
  const keys = ex && BURST_SOUNDS[ex.element];
  if (!keys) return [];
  return ex.element === 'rampage' && unitOf(ex.id)?.side !== 'enemy' ? [] : keys;
}
/**
 * 2026-11-12: a 萨卡兹子裔's knock-out sound (sim 'die' with reason 'killed'): the template that summons its 重生造物 sounds
 * as it falls (enemy_vampires[bloodsucker_summon] — 战士 / 工匠 / 链术师 / 集恨者 —, enemy_dthrow_summon[dzoms] — 轰击者 /
 * 责罚者; EN client prefabs), not when the summon comes `delay` s later.
 */
/** @type {Readonly<Record<string, string>>} */
const REBORN_SUMMON_SOUNDS = Object.freeze({
  enemy_1222_dpvt: 'bloodsucker:summon', enemy_1222_dpvt_2: 'bloodsucker:summon', enemy_1223_dmech: 'bloodsucker:summon',
  enemy_1223_dmech_2: 'bloodsucker:summon', enemy_1225_dkmage: 'bloodsucker:summon', enemy_1225_dkmage_2: 'bloodsucker:summon',
  enemy_1226_dklord: 'bloodsucker:summon', enemy_1226_dklord_2: 'bloodsucker:summon',
  enemy_1361_dthrow: 'dzoms:summon', enemy_1361_dthrow_2: 'dzoms:summon', enemy_1362_dfat: 'dzoms:summon', enemy_1362_dfat_2: 'dzoms:summon',
});
/** @param {string} def @param {string | null} reason */
export function knockOutSound(def, reason) { return reason === 'killed' ? REBORN_SUMMON_SOUNDS[def] ?? null : null; }
const MNCTUR = /^enemy_10163_mnctur/;
/**
 * 2026-11-12: 神勇的帕拉杜利斯's charge ending (sim fx 'enemySkill' rushEndNormal): its collision's sound when it struck a unit
 * in this batch (its 'dmg', 6th field = the attacker — in Run it has no attack, so its only damage is the collision; the
 * sim plays rushEndNormal right after it), none when it reached the spot with nobody met.
 * @param {FxExtra} ex @param {UnitOf} unitOf @param {unknown} batch the batch's events
 */
export function mncturHitSound(ex, unitOf, batch) {
  if (!ex || ex.ability !== 'rushEndNormal' || !MNCTUR.test(unitOf(ex.id)?.def || '') || !Array.isArray(batch)) return null;
  return batch.some((x) => Array.isArray(x) && x[0] === 'dmg' && x[5] === ex.id) ? 'mnctur:hit' : null;
}
/**
 * 2026-11-03, docs/rules/audio.md 「적 버프·커스텀 트리거 소리」: the `sfx.kit` keys (with a delay in game seconds, or null) an
 * enemy's buff or custom-trigger sound plays on for a sim fx event, from the EN client's enemy prefabs and buff templates —
 * a prisoner's 【解放】 (fx 'liberate', `forced` when another freed it), 阿利斯泰尔's piece picked up and vest taken, 绯红歌伶's
 * war song, a hand of 假想敌：胄 shot down, “余音”'s ensembles · pulse · hit switch, 昆图斯's and “萨米的意志”'s dooms; 灼藤's
 * first burst, “萨科塔之眼”'s bullet theft, “帝国的甲胄”'s barrage range.
 * @returns {([string, number|null]|[string, null, number])[]} a third field: once per unit, `n` units
 * @param {string} fx @param {FxExtra} ex @param {UnitOf} unitOf
 */
export function enemyBuffSounds(fx, ex, unitOf) {
  if (!ex || typeof ex !== 'object') return [];
  const def = (/** @type {unknown} */ id) => unitOf(id)?.def || '';
  switch (fx) {
    case 'liberate': return ex.forced ? [['liberty:force', null], ['liberty:state', null]] : [['liberty:state', null]];
    case 'equip': return ex.kind === 'pickup' ? [['vtmstr:equip', null]] : [];
    case 'vest': return def(ex.id) === 'enemy_9032_aclionk' ? [['vtlionk:shld', null]] : [];
    case 'telegraph':
      if (ex.kind === 'songOfWar') return [['csdcr:skill', null]];
      if (ex.kind === 'speciesBurst') return DSLILY_DOOM_TICKS.map((t) => ['dslily:doom', t]);
      if (ex.kind === 'reborn') return def(ex.id) === 'enemy_1535_wlfmster' ? [['wlfmster:reborn', null]] : [];
      if (ex.kind === 'barrage') return def(ex.id) === 'enemy_10027_vtsk' ? [['vtsk:range', VTSK_RANGE_AFTER]] : [];
      return ex.kind === 'samiDoom' ? [['smdeer:doom', SMDEER_DOOM_AFTER]] : [];
    case 'phase': {
      if (ex.kind === 'float') return def(ex.id) === 'enemy_10045_parrot' ? [['parrot:fly', null]] : [];   // floating again
      if (ex.kind === 'shotDown') { const d = def(ex.id); return d === 'enemy_9014_acstma' ? [['acstma:stun', null]] : d === 'enemy_9015_acstmb' ? [['acstmb:stun', null]] : []; }
      // acdums_t_1's switch after its hits (not the form a summon starts in or a 管 / 弦 hands it): to Passion switch_a
      if (ex.hit && (ex.kind === 'echo_gold' || ex.kind === 'echo_dark')) return [[ex.kind === 'echo_gold' ? 'acdums:switcha' : 'acdums:switchb', null]];
      // 2026-11-12: 神勇的帕拉杜利斯 setting off on its charge (Skills/rush's ActionToOwner: SwitchMode Run, PlayAudio)
      if (ex.form === 'Run' && MNCTUR.test(def(ex.id))) return [['mnctur:run', null]];
      return [];
    }
    // 2026-11-12: 魂灵法骸 / 魂灵残迹 taking a soul (…[captureSoul]: soulBuff with its audioSignal, below 3 souls)
    case 'capture': { const d = def(ex.id); return /^enemy_1431_lrmzrd/.test(d) ? [['lrmzrd:capture', null]] : /^enemy_1429_lrwzrd/.test(d) ? [['lrwzrd:capture', null]] : []; }
    case 'explode': return ex.kind === 'echoPulse' ? [['acdums:aoe', null]] : ex.kind === 'boil' && ex.n > 0 ? [['cjhot:hit', null, ex.n]]
      : ex.kind === 'flameVine' ? [['ftsjc:aoe', null]] : [];
    case 'steal': return /^enemy_10084_hlegle/.test(def(ex.from)) ? [['hlegle:steal', null]] : [];
    case 'pulse': return ex.n > 0 && /^enemy_1234_dsubrl/.test(def(ex.id)) ? [['dsubrl:hit', null, ex.n]] : [];
    case 'link': return ex.kind === 'faithLink' && ex.n > 0 ? [['achunt:chain', null, ex.n]] : [];
    case 'revive': { // the end of a 重生 (archetypes.js reborn / statue), a husk's second one beginning ('rise': its listener buff's trigger)
      const k = ex.kind === 'reborn' ? REBORN_SOUNDS[def(ex.id)] : ex.kind === 'fly' ? STATUE_SOUNDS[def(ex.id)] : ex.kind === 'rise' ? REVIVE_SOUNDS[def(ex.id)] : null;
      return k ? [[k, null]] : [];
    }
    case 'enemySkill':
      if (def(ex.id) !== 'enemy_9023_acdums') return [];
      return ex.ability === 'PassionSkill' ? [['acdums:passion', null], ['acdums:passion2', null]]
        : ex.ability === 'DepassionSkill' ? [['acdums:depassion', null], ['acdums:depassion2', null]] : [];
    default: return [];
  }
}
/** 2026-11-12: 暴走食人花 (and the main story's 食人花, whose banks are the same) — its digesting (AudioManager._seasonState). */
const TRWLPL = /^enemy_10003_trwlpl/;
/** 2026-11-12: 赘生甲壳 (the ally-side TRAP a 微核沉积者 leaves): its own ON_UNIT_BORN / ON_UNIT_DEAD banks. */
const DSSHELL = 'trap_156_dsshell';
/**
 * 2026-11-12, docs/rules/audio.md 「규정 새 적 소리 — 셋째」·diy.md 「선발 추가 …」 소리: the `sfx.kit` keys (with a delay in game
 * seconds, or null) a sim fx event of the 悬赏 enemies and 赘生甲壳's makers plays —
 * 遮天面包机's bomb dropped (`telegraph` nsbomb: enemy_nsbomb[passive] → TriggerAbility Bomb, ON of T.Passive) and landed
 * (`explode` nsbomb: projectile_enemy_nsbomb REACH, target or none); 聆风猎手's Blink (`teleport` shkrbt: Skills/Blink START,
 * then shkrbt_blink_end [추정·CN: the end's moment — no EN node carries the signal, BlinkState / BlinkNode sound nothing; the
 * sim's blink is instant, so both at once]); 염괴포 taking an enemy aboard (`cannon` carry 1: cnnon_carry_enemy's audioSignal
 * — the 规程 shot EnemyCannon00D and its _small_death shell have no banks). (The 规程 chess picks 淬羽赫默 and 机械师: their
 * kits' `k`, op-slent2.js / op-mcnist.js — 「키트가 사건에 싣는 소리 키」.)
 * @returns {[string, number|null][]}
 * @param {string} fx @param {FxExtra} ex
 */
export function seasonSounds(fx, ex) {
  if (!ex || typeof ex !== 'object') return [];
  switch (fx) {
    case 'telegraph': return ex.kind === 'nsbomb' ? [['nsbomb:drop', null]] : [];
    case 'explode': return ex.kind === 'nsbomb' ? [['nsbomb:reach', null]] : [];
    case 'teleport': return ex.kind === 'shkrbt' ? [['shkrbt:blink', null], ['shkrbt:blinkend', null]] : [];
    case 'cannon': return ex.carry === 1 ? [['cnnon:carry', null]] : [];   // 염괴포 takes an enemy aboard (its shot / landing: no banks)
    default: return [];
  }
}
/** 2026-11-13: the sim fx that switch a 傀儡师's form (professions.js installDollkeeper; op-makoto.js toOrpheus 'persona'). */
const DOLL_FORM_FX = new Set(['substitute', 'persona', 'swap', 'dollEnd']);
/**
 * 2026-11-12: an enemy skill whose ON sounds once per shot, not as it is cast — the 'atk' kind each shot sends (sim) → the
 * skill (sfx.units[def].sk key). 破城者's SkyProjectile: a sequence whose MultiRangedAttack (child 2, ON SkyProjectile.2)
 * fires each missile; its START (child 1) as it is cast. “帝国的甲胄”'s Appear: the empty shots of its `attack` child.
 */
/** @type {Readonly<Record<string, string>>} */
const ENEMY_SHOT_SKILLS = Object.freeze({ uareapMissile: 'skyprojectile', vtskShot: 'appear' });
const ENEMY_SHOT_OF = Object.freeze(Object.fromEntries(Object.entries(ENEMY_SHOT_SKILLS).map(([k, v]) => [v, k])));
/**
 * docs/rules/audio.md 「키트가 사건에 싣는 소리 키」 (maintainer decision 2026-12-02, one source per fact): the `sfx.kit` keys
 * (tools/assets/kit-sfx.mjs) a battle.fx event carries itself — its `k`, one key or a list of them in the order they sound
 * (a skill's going-off sound before its impact). Which moment of which skill an event is, the kit that sends it knows;
 * the client only plays what it names. 2026-11-28: W's D12 sounds its HIT on each enemy it hits (`n`, the more of them:
 * the kitHit loop) — none when its target fell alone.
 * @param {string} fx @param {FxExtra} ex
 * @returns {string[]}
 */
export function kitKeys(fx, ex) {
  return kitSteps(fx, ex).map(([k]) => k);
}
/**
 * The keys of kitKeys with their delays: an entry of the `k` list may be `[key, s]`, a sound the kit's moment plays `s`
 * game seconds later (a prefab's `_preDelay`, an area reaching after the strike, 澄闪's blast projectile stopping); a bare
 * key has none (null).
 * @param {string} fx @param {FxExtra} ex
 * @returns {Array<[string, number | null]>}
 */
export function kitSteps(fx, ex) {
  const k = ex && typeof ex === 'object' ? ex.k : null;
  return fx === 'kitHit' && k === 'cqbw:bombHit' && ex?.n === 0 ? [] : soundSteps(k);
}
/**
 * The steps of a `k` value itself (server/sim/damage.js SoundKeys) — an fx event's `extra.k`, and the field of an event that is no
 * fx: the 'swing' 11th, the 'atk' 9th, the 'dmg' 10th, the 'heal' 7th, the 'skill' 6th, the 'deploy' 5th, the 'status' 7th
 * (docs/rules/audio.md 「키트가 사건에 싣는 소리 키」).
 * @param {unknown} k @returns {Array<[string, number | null]>}
 */
export function soundSteps(k) {
  if (typeof k === 'string') return [[k, null]];
  if (!Array.isArray(k)) return [];
  /** @type {Array<[string, number | null]>} */
  const out = [];
  for (const x of k) {
    if (typeof x === 'string') out.push([x, null]);
    else if (Array.isArray(x) && typeof x[0] === 'string') out.push([x[0], Math.max(0, Number(x[1]) || 0)]);
  }
  return out;
}
/**
 * docs/rules/audio.md 「키트가 사건에 싣는 소리 키」: the `sfx.kit` key a battle.fx event sounds once on each unit it hit — its
 * `kn`, played kitEachCount times at most the bank's own limit (菲莱 S2's blast, 斥罪 S2's pulse, a redeployed operator's 凛御银灰 S2
 * slash: the kit names it) — or null.
 * @param {FxExtra} ex
 */
export function kitEachKey(ex) {
  if (!ex || typeof ex !== 'object') return null;
  return typeof ex.kn === 'string' && kitEachCount(ex) > 0 ? ex.kn : null;
}
/**
 * How many times kitEachKey sounds: the event's `kc`, where its `n` says something else (魔王's 'motes': `n` is how many 微尘
 * orbit her, `kc` how many came back), else its `n`.
 * @param {FxExtra} ex
 */
export function kitEachCount(ex) {
  if (!ex || typeof ex !== 'object') return 0;
  return Number(ex.kc ?? ex.n) || 0;
}
/**
 * local patch: the `sfx.kit` key of a battle.fx event that does not carry its own (kitKeys), or null — the enemies', the
 * bond's and the block's; the operators' events carry theirs (docs/rules/audio.md 「키트가 사건에 싣는 소리 키」).
 * @param {string} fx the fx kind (b.ev ['fx', kind, x, y, extra])
 * @param {any} ex its extra (any: data read field by field)
 * @param {(id: any) => ({ def?: string, skillIndex?: number|null, over?: boolean }|undefined)} unitOf the tracked unit of an id (any: read field by field)
 */
export function kitHitKey(fx, ex, unitOf) {
  if (!ex || typeof ex !== 'object') return null;
  switch (fx) {
    // 2026-10-22: 帝国炮火先兆者's aim (a shell fired at a spot)
    case 'bombardShell': return emppnt(unitOf(ex.id)) ? 'emppnt:aim' : null;
    // 2026-11-07: 가상적: 관's and 현's shot arriving (projectile_enemy_acduml / _acdumm REACH, its burst)
    case 'explode': return ex.kind === 'acdumlHit' ? 'acduml:reach' : ex.kind === 'acdummHit' ? 'acdumm:reach' : null;
    // (their strike — 관's phase 2 START, 현's ON — is their swing's since 2026-12-16: the START its own cue, 현's ON the kit's key on
    // the 'swing' 11th field at the strike, bosses.js pipeCore; until then this 'beam' sounded both as the attack started)
    // 2026-10-30: 叙拉古 [ex]'s proc — act2autochess_bond_eff_siracusa[ex][buff] PlayAudio siracusa_ex_attack on the target
    // after its effect (the bond's only 'bondProc')
    case 'bondProc': return ex.src === 'bond:siracusaShip' ? 'siracusa:ex' : null;
    // 2026-10-30: a hit a block layer stops whole (BlockDamage.Execute: with the block effect it plays ON_DAMAGE_BLOCK at the
    // holder) — not a barrier layer the hit broke through (`whole` 0)
    case 'parry': return ex.whole === 0 ? null : 'block';
    default: return null;
  }
}
/**
 * 2026-12-02, docs/rules/audio.md 「공격 소리 신호」: whether swing `sw`'s set sounds its ability's HIT as it shoots (a cue `h`,
 * skill-mode-sfx.mjs hitAt) — its landing then has no impact of the skill to stand in for it (_strikeSkillImpact).
 * @param {{ set?: { cues?: unknown } } | null | undefined} sw
 */
const shotHit = (sw) => { const l = sw?.set?.cues; return Array.isArray(l) && l.some((/** @type {{ h?: unknown } | null} */ c) => !!c?.h); };
/**
 * 2026-10-22 (maintainer request): 帝国炮火先兆者 / 中枢先兆者 (enemy_1112_emppnt / _2) — their shell attack's own banks, which
 * their unit cues cannot play (the shell lands 3 s later as 无来源 damage, content/enemies/fly.js kitShell): the attack's
 * ON_ABILITY_END (e_atk_aim) as it fires [추정·엔진: at the shot — the client sounds it at the cast's end, a moment the sim lacks], and for each unit
 * the landing hits (the 无来源 'dmg' of the 'bombard' moment: AudioManager `_shellAt`) the projectile's ON_PROJECTILE_HIT
 * (e_imp_grenade_n) — per unit hit (each bank keeps 2 at once, popOldest); a shell that hits nobody is silent (the projectile
 * has no REACH bank). 2026-12-02: its ON_ABILITY_HIT (e_atk_energyshotcast) is the attack's cue `h`, as it fires at its target
 * (a RangedAttack: docs/rules/audio.md 「공격 소리 신호」), no longer on the landing.
 */
const emppnt = (/** @type {SoundUnit | undefined} */ u) => typeof (u?.defId ?? u?.def) === 'string' && (/** @type {SoundUnit} */ (u).defId ?? /** @type {SoundUnit} */ (u).def).startsWith('enemy_1112_emppnt');
/**
 * 2026-10-11, docs/rules/audio.md 「재능·소환물 능력 소리」: the prefab mode a summon attacks in (`sfx.units[def].tm[name]`) — 뮤엘시스's
 * 流形 after its copy (sim fx 'copy' `mode` Melee / Range, its owner `by`): Melee_S3 while her S3 runs, Range_S2 while her S2 runs
 * (buff templates mlyss_wtrman_switch_melee / _range: SwitchMode 5 / 4 when the owner holds mlyss_s_3[buff] / mlyss_s_2[buff];
 * mlyss_s_3[token_buff_melee_finish] / mlyss_s_2[token_buff_range_finish] switch back as it ends). 2026-12-10: 死芒's 悲叹的仆役 in
 * the mode its kit names (sim fx 'tokenMode': the special form's Dragon, Skill while 怨火缠身 runs). null = its Default.
 * @param {{ tmode?: string|null }} su the tracked summon @param {{ skillOn?: boolean, skillIndex?: number|null }|undefined} owner
 */
export function tokenModeName(su, owner) {
  const m = su?.tmode;
  if (!m) return null;
  if (owner?.skillOn && m === 'Range' && owner.skillIndex === 1) return 'Range_S2';
  if (owner?.skillOn && m === 'Melee' && owner.skillIndex === 2) return 'Melee_S3';
  return m;
}
/** A shot with no attack number (aimShot) lands within this (real ms) of its 'atk' or not at all. */
const IMPACT_WINDOW_MS = 2500;
/**
 * An attack that struck: `def` / `id` its unit, `at` its 'atk' (real ms), `mode` the skill mode it was made in, `sw` its swing
 * (_swingOf; none: a unit without attack cues), `spell` a later spell of a cast, `talent` a talent's own attack.
 * `esk` the enemy skill (lower-case ability) whose cast that swing was.
 * @typedef {{ id: unknown, def: string, at: number, mode: number | null, sw?: any, spell?: boolean, talent?: boolean, esk?: string, reachAt?: number, reachSplash?: boolean }} Shot (any: data read field by field)
 */
/** The numbered attacks remembered (trackAttack): a second or two of the busiest 8-player field, and the slowest shot's flight. */
const ATTACKS_KEPT = 2048;
/**
 * Notes attack `n` (the 'atk' 12th field) aimed at `target`: its hits name it ('dmg' / 'voidHit' 11th field, 'heal' 8th), so each
 * sounds its own attack's HIT whatever else its unit did meanwhile (Projectile.OnHitTarget). `targets`: the units it was aimed at
 * and has not reached. docs/rules/audio.md 「공격 소리 신호」 「나는 중인 공격」.
 * @param {Map<unknown, Shot & { targets: Set<unknown> }>} attacks @param {unknown} n @param {unknown} target @param {Shot} shot
 */
function trackAttack(attacks, n, target, shot) {
  const rec = attacks.get(n);
  if (rec) { rec.targets.add(target); return; }
  attacks.set(n, { ...shot, targets: new Set([target]) });
  if (attacks.size > ATTACKS_KEPT) attacks.delete(attacks.keys().next().value);
}
/**
 * The attacks with no number — a kit's own 'atk' whose damage it deals itself (暴鸰's bomb): target id → those aimed at it and not
 * landed yet, oldest first. The unit's next hit there with no number either lands the oldest (landShot).
 * @param {Map<unknown, Shot[]>} aimed @param {unknown} target @param {Shot} shot
 */
function aimShot(aimed, target, shot) {
  const list = (aimed.get(target) ?? []).filter((x) => shot.at - x.at <= IMPACT_WINDOW_MS);
  list.push(shot);
  aimed.set(target, list);
}
/**
 * Takes the oldest numberless shot of unit `id` at `target` still in flight (aimShot), or null.
 * @param {Map<unknown, Shot[]>} aimed @param {unknown} target @param {unknown} id @param {number} now
 * @returns {Shot | null}
 */
function landShot(aimed, target, id, now) {
  const list = aimed.get(target);
  const i = list ? list.findIndex((x) => x.id === id && now - x.at <= IMPACT_WINDOW_MS) : -1;
  return i >= 0 ? /** @type {Shot[]} */ (list).splice(i, 1)[0] : null;
}
/**
 * 2026-10-10: a skill-damage impact (a 'dmg' carrying its attacker with no attack of its own, docs/SIM.md) of one
 * attacker at most this often (real ms) [추정·자료 없음: the client sounds a skill's own impacts through its projectiles / abilities,
 * not per damage tick]. A DoT tick credited to its applier never gets here (2026-10-11: the 'dmg' 7th field, skipped first).
 */
const SKILL_HIT_GAP_MS = 120;
/** The `k` of a hit that lands after the skill that fired it has ended, and is still that skill's HIT (server/sim/damage.js unnamedSound; 维伊 S3's bounces). */
const SKILL_HIT = 'skill';
/** The attack child of a 猎手 that loads a round (AbilitySelectableGroup `_abilityConfigs`). */
const RELOAD_CHILD = 'Reload';
/** 2026-10-10: the game speed assumed before a swing → strike pair measured it (render/app.js local feed: 2). */
const DEFAULT_GAME_SPEED = 2;
/** Official operator sound files of a skill mode: `…_d` / `…_h` / `…_s` (+ digits) — the normal attack's end in `_n`. */
const SKILL_MODE_FILE = /_(d|h|s)\d*\.mp3$/i;

// ---- pure helpers (unit-tested) -----------------------------------------------------------------------

/**
 * BGM key for a route + match phase.
 * @param {'title'|'lobby'|'room'|'game'|string} route
 * @param {any} pub m.public (may be null) (any: data read field by field)
 * @param {0|1|null} [combatTrack] the round's own 开战 track index into `bgm.combatAlts` (combatTrackFor; omitted ⇒
 *   plain 'combat', i.e. the manifest's default combat track)
 * @returns {string|null} 'lobby' | 'prep' | 'combat' | 'combat:<i>' | 'unite' | 'boss' | 'boss:<bossId>' | null
 */
export function bgmKeyFor(route, pub, combatTrack = null) {
  if (route !== 'game') return route === 'title' || route === 'lobby' || route === 'room' ? 'lobby' : null;
  const phase = pub?.phase;
  if (!phase) return 'lobby';
  switch (phase) {
    // the start steps (规程's 3/3 确定自选编队 too — it fell through to the prep's track) and the result
    case PHASE.INFO_CHECK: case PHASE.BAND_DRAFT: case PHASE.DIY_CHOOSE: case PHASE.BATTLE_CHECK: case PHASE.RESULT: case PHASE.LOBBY:
      return 'lobby';
    case PHASE.UNITE:
      // 联防 has its own track: the official `escaped_single` / `escaped_multi` levels declare
      // `bgmEvent = corrosion` (level_act1autochess_escaped_*.json), so the rescue phase is not the 作战's track.
      // resolveBgm falls back to `bgm.combat` when a manifest predates it.
      return 'unite';
    case PHASE.COMBAT:
      // 开战 BGM: the round's own track — 骑士之日 / 无畏者 are fixed per round, not drawn (combatTrackFor)
      return combatTrack == null ? 'combat' : `combat:${combatTrack ? 1 : 0}`;
    case PHASE.FINAL_ASSAULT:
      return pub.bossId ? `boss:${pub.bossId}` : 'boss';
    case PHASE.HIDDEN_CORE:
      return pub.hiddenBossId ? `boss:${pub.hiddenBossId}` : pub.bossId ? `boss:${pub.bossId}` : 'boss';
    default:
      return 'prep';
  }
}

/**
 * Resolve a BGM key to { intro?, loop } URLs from the manifest: `boss:<id>` falls back to the generic boss track,
 * `combat:<i>` to the i-th `bgm.combatAlts` entry (and to `bgm.combat` when the manifest has none), and `unite`
 * (联防's own track) to `bgm.combat` when the manifest predates it. 2026-11-11: `season` (shared/seasons.js id — the
 * room's, else the one picked on the title; ui/season.js activeSeason) reads that season's own tracks first
 * (`audio.seasonBgm[season]`: `lobby`, `combatAlts`, `bossBgm` — tools/assets/plan.mjs SEASON_BGM), the default's
 * where it has none.
 * @param {any} manifest (any: data read field by field)
 * @param {string|null} key
 * @param {string|null} [season]
 * @returns {{ intro: string|null, loop: string }|null}
 */
export function resolveBgm(manifest, key, season = null) {
  const a = manifest?.audio;
  if (!a || !key) return null;
  const sb = typeof season === 'string' && season ? a.seasonBgm?.[season] ?? null : null;
  let t = null;
  if (key.startsWith('boss:')) t = sb?.bossBgm?.[key.slice(5)] || a.bossBgm?.[key.slice(5)] || a.bgm?.boss;
  else if (key.startsWith('combat:')) {
    const i = Number(key.slice('combat:'.length));
    t = sb?.combatAlts?.[i] || a.bgm?.combatAlts?.[i] || a.bgm?.combat;
  } else if (key === 'unite') t = sb?.unite || a.bgm?.unite || a.bgm?.combat;
  else t = sb?.[key] || a.bgm?.[key];
  if (!t || typeof t.loop !== 'string') return null;
  return { intro: typeof t.intro === 'string' ? t.intro : null, loop: t.loop };
}

/**
 * The last round that plays 无畏者 (1–7); from the next round on it is 骑士之日 (8–13) — the official schedule
 * (docs/ASSETS.md "BGM"; the two tracks are the 塞壬唱片 act13side battle themes).
 */
export const COMBAT_TRACK_SWITCH_ROUND = 7;

/**
 * The round's own 开战 track index into `bgm.combatAlts` (plan.mjs order: 0 = `m_bat_kazimierz2_1` 骑士之日,
 * 1 = `m_bat_kazimierz2_2` 无畏者). The mode does not draw these: the official schedule plays one per round, 无畏者
 * through the early rounds (1–7) and 骑士之日 from round 8 to the last normal round (8–13). Everything after that is
 * the boss rounds (最终攻势 / 隐秘核心), which have their own tracks and never ask for `combat:<i>`.
 * @param {number|null|undefined} round m.public.round
 * @returns {0|1|null} null when the round is unknown ⇒ the manifest's plain `combat` track
 */
export function combatTrackFor(round) {
  const r = Number(round);
  if (!Number.isFinite(r) || r < 1) return null;
  return r <= COMBAT_TRACK_SWITCH_ROUND ? 1 : 0;
}

/**
 * Official sound class of a battle unit (audio_data `battle.ON_UNIT_DEAD|BORN.<class>` defaults):
 * 'enemy' | 'char' (operators: b_char_dead “干员被击倒” / b_char_set) | 'token' (summons: b_char_tokendead /
 * b_char_tokenset) | 'device' (stage devices: the act crate trap_1105 dies with b_char_tokendead, no born sound).
 * Band map characters (预备干员-医疗 / Touch, `char_*` ids) are characters although the sim runs them as tokens.
 * @param {{ side?: string, kind?: string|null, defId?: string|null, def?: string, walks?: boolean }|null} info tracked unit (UnitInfo subset)
 */
export function unitSoundClass(info) {
  if (!info) return 'char';
  if (info.side === 'enemy') return 'enemy';
  // 2026-11-12, docs/rules/audio.md 「규정 새 적 소리」: a walking ally (UnitInfo `walks`: 莱塔尼亚's summons, 谢拉格's giant) is
  // an enemy unit on the player's side — the client's Enemy.PlayAudioSignal keys its born / dead banks by the class ('enemy',
  // its own id only when its prefab has a start / dead effect, which theirs have not), whatever its side: no born bank,
  // ON_UNIT_DEAD.enemy as it falls
  if (info.walks) return 'enemy';
  const id = String(info.defId ?? info.def ?? '');
  if (info.kind === 'device') return 'device';
  if (info.kind === 'token') return /^char_/.test(id) ? 'char' : 'token';
  return 'char';
}

/** 2026-10-29: 克莱门莎 S3 — the cancels of the fall sounds a unit's shells scheduled (her 'die' runs them; a new field clears). */
/**
 * 2026-11-11: the ability a walking ally's form switch casts, by the form it switches to (sim fx 'phase' `form`) —
 * 谢拉格's giant 不眠雪山 (CN prefab enemy_9024_acsgnt: Switch2Snowy into SnowyMountain, Switch2Giant back).
 */
/** @type {Readonly<Record<string, Readonly<Record<string, string>>>>} */
const WALKER_SWITCH = Object.freeze({ enemy_9024_acsgnt: Object.freeze({ SnowyMountain: 'switch2snowy', Giant: 'switch2giant' }) });
/** 假想敌：鳍 (隐秘核心): its storm talent's sound as it comes (AudioManager 'spawn'). */
const ACEEL_STORM = 'enemy_9037_aceel_2';

/** @param {any} mgr the AudioManager @param {unknown} id (any: its private fields, set where they are first used) */
function shellFalls(mgr, id) {
  const m = (mgr._shellFalls ||= new Map());
  if (!m.has(id)) m.set(id, []);
  return m.get(id);
}

/**
 * URL of the generic token death sound (b_char_tokendead): sfx.battle.tokenDie, else next to charDie.
 * @param {any} manifest data/assets.json (any: data read field by field)
 */
function tokenDieUrl(manifest) {
  const b = manifest?.audio?.sfx?.battle;
  if (typeof b?.tokenDie === 'string') return b.tokenDie;
  return typeof b?.charDie === 'string' && /b_char_dead\.mp3$/.test(b.charDie) ? b.charDie.replace(/b_char_dead\.mp3$/, 'b_char_tokendead.mp3') : null;
}

/**
 * Death sound of a battle unit ('die' event): the unit's own ON_UNIT_DEAD sound, else its class default — only
 * operators play the operator-knocked-down sound (charDie). An end that is no death (`dead` false: shared/protocol.js
 * dieIsDeath — BattleController.OnUnitFinished sends ON_UNIT_DEAD for a death alone) is silent, and so is a summon that
 * fired and was used up (`consumed`).
 * 2026-12-08, docs/rules/audio.md 「소환물·장치의 죽음 소리」: a unit whose prefab keys its death signal by its own id and
 * has no bank of that name (sfx.units[def].dieOff, tools/assets/plan.mjs ownIdSignals — W's 此面向敌) dies silent.
 * @param {any} manifest data/assets.json (any: data read field by field)
 * @param {{ side?: string, kind?: string, defId?: string, def?: string, boss?: boolean }|null} info
 * @param {{ consumed?: boolean, dead?: boolean }} [o]
 * @returns {string|null} sound URL
 */
export function deathSfxUrl(manifest, info, { consumed = false, dead = true } = {}) {
  if (!info || consumed || !dead) return null;
  const cls = unitSoundClass(info);
  const mine = manifest?.audio?.sfx?.units?.[/** @type {string} */ (info.def)];
  if (mine?.dieOff) return null;
  const own = mine?.die;
  if (typeof own === 'string') return own;
  const b = manifest?.audio?.sfx?.battle ?? {};
  if (cls === 'enemy') return (info.boss ? b.enemyDieHeavy : null) ?? b.enemyDie ?? null;
  if (cls === 'char') return typeof b.charDie === 'string' ? b.charDie : null;
  return tokenDieUrl(manifest);
}

/**
 * Deployment sound of an allied unit ('deploy' event): its own ON_UNIT_BORN sound, else operators b_char_set
 * (sfx.battle.deploy), summons b_char_tokenset (tokenDeploy); stage devices have none.
 * 2026-12-08, docs/rules/audio.md 「소환물·장치의 죽음 소리」: a unit whose prefab keys its deploy signal by its own id and
 * has no bank of that name (sfx.units[def].bornOff, tools/assets/plan.mjs ownIdSignals — 안젤리나 더 멜로우 위시) is silent.
 * @returns {string|null}
 * @param {any} manifest data/assets.json @param {Parameters<typeof unitSoundClass>[0]} info (any: data read field by field)
 */
export function deploySfxUrl(manifest, info) {
  if (!info || info.side === 'enemy') return null;
  const mine = manifest?.audio?.sfx?.units?.[/** @type {string} */ (info.def)];
  if (mine?.bornOff) return null;
  const own = mine?.born;
  if (typeof own === 'string') return own;
  const b = manifest?.audio?.sfx?.battle ?? {};
  const cls = unitSoundClass(info);
  if (cls === 'device' || cls === 'enemy') return null;   // (an enemy unit has no ON_UNIT_BORN.enemy bank: a walking ally)
  const url = cls === 'token' ? (b.tokenDeploy ?? b.deploy) : b.deploy;
  return typeof url === 'string' ? url : null;
}

/**
 * docs/rules/audio.md 「더빙 효과음」: the file a dub plays in place of a unit's deploy (`born`) / skill start (`skill`,
 * by its skill index) — `sfx.units[def].dub[lang]` (浊心斯卡蒂: the tide / deploy sound with her line mixed in; the client
 * replaces the bank, VoiceLangManager.TryHookAudioByFxLang) — one line drawn at random; null without a dub or with the
 * voice off (the base sound then).
 * @param {any} entry sfx.units[def] @param {'born'|'skill'} kind @param {number|null|undefined} skillIndex (any: data read field by field)
 * @param {string|null|undefined} lang the voice language (public/js/voice.js: 'kr' | 'jp' | 'off') @param {() => number} [random]
 * @returns {string|null}
 */
export function unitDub(entry, kind, skillIndex, lang, random = Math.random) {
  if (typeof lang !== 'string' || lang === 'off') return null;
  const d = entry?.dub?.[lang];
  const e = kind === 'born' ? d?.born : kind === 'skill' && Number.isInteger(skillIndex) ? d?.skills?.[/** @type {number} */ (skillIndex)] : null;
  const list = (Array.isArray(e?.url) ? e.url : [e?.url]).filter((/** @type {unknown} */ u) => typeof u === 'string' && u);
  return list.length ? list[Math.min(list.length - 1, Math.floor(random() * list.length))] : null;
}

/**
 * Whether a unit's manifest `attack` / `hit` sound may play for its normal attacks: an operator's (`char_*`) sound file
 * of one of its skill modes (`_d` / `_h` / `_s`, see header) may not. Enemy files use `_h` for heavy weapons (always
 * allowed), and so may summons.
 * @param {string} defId the unit's model id (sfx.units key)
 * @param {string} url
 */
export function normalAttackSfx(defId, url) {
  return typeof url === 'string' && !(typeof defId === 'string' && defId.startsWith('char_') && SKILL_MODE_FILE.test(url));
}

/**
 * Gain of a unit's own sound with its manifest mix (sfx.units[id].mix[role]: the official bank's volume): `base` × `vol`,
 * never above `base` (a bank louder than 1 plays as before — community report #30 asked for quieter, not louder).
 * @param {number} base the role's base gain (attack / hit 0.55, die / born / skill 0.8)
 * @param {{ vol?: number }|null|undefined} mix
 */
export function unitGain(base, mix) {
  const v = mix && Number(mix.vol);
  return Number.isFinite(v) && /** @type {number} */ (v) >= 0 ? base * Math.min(1, /** @type {number} */ (v)) : base;
}

/**
 * Whether a unit's own sound plays this time: its official bank's chance `mix.p` (sounds with a file over all the weights;
 * 猎狗pro's attack bank 20 of 100). `roll` ∈ [0, 1).
 * @param {{ p?: number } | null | undefined} mix @param {number} roll
 */
export function unitSoundPlays(mix, roll) {
  const p = mix && Number(mix.p);
  return !(Number.isFinite(p) && /** @type {number} */ (p) >= 0 && /** @type {number} */ (p) < 1) || roll < /** @type {number} */ (p);
}

/**
 * Voice priorities — the official battle voice types (`audio_data.json battleVoice.voiceTypeOptions`) mapped onto the
 * manifest's slots: BATTLE_START 100, BATTLE_FACE_ENEMY 90, SKILL_ACTIVE 70, PASSIVE_IMP 60, PASSIVE_NOR 50,
 * PLACE_CHAR 20, FOCUS_CHAR 10. The settlement lines are no battle voice of the official scheduler: they sit at 85,
 * above 作战中 (70) but below 接敌 (90), so a battle's last word is never cut off by an ordinary line. The four prep
 * slots (部署 / 编入队伍 / 任命队长 / 干员报到) keep their levels although the 休整期 is silent (see the header).
 */
/** @type {Readonly<Record<string, number>>} */
export const VOICE_PRIORITY = Object.freeze({
  start: 100, faceEnemy: 90,
  skill1: 70, skill2: 70, skill3: 70, skill4: 70,
  resultFour: 85, resultThree: 85, resultTwo: 85, resultLose: 85,
  gacha: 60, squadFirst: 45, squad: 30, place: 20, select: 10,
});

/** Per-unit per-slot cooldowns (ms): the official 10 s of the 作战中 (passive skill) lines, 3 s between 接敌 lines. */
/** @type {Readonly<Record<string, number>>} */
export const VOICE_COOLDOWN_MS = Object.freeze({
  start: 0, faceEnemy: 3000,
  skill1: 10000, skill2: 10000, skill3: 10000, skill4: 10000,
  resultFour: 0, resultThree: 0, resultTwo: 0, resultLose: 0,
  gacha: 0, squadFirst: 0, squad: 0, place: 0, select: 1500,
});

/**
 * The settlement slot of a finished 作战: 完美作战 ⇒ 3星结束行动 (绝境 / 终极 ⇒ 完成高难行动 instead), a leaked enemy
 * ⇒ 非3星结束行动, nothing killed at all ⇒ 行动失败.
 * @param {{perfect?:boolean, leaked?:number, killed?:number, total?:number, hard?:boolean}} [o]
 * @returns {'resultFour'|'resultThree'|'resultTwo'|'resultLose'}
 */
export function resultVoiceSlot(o = {}) {
  const leaked = Number.isFinite(o.leaked) ? /** @type {number} */ (o.leaked) : 0;
  const killed = Number.isFinite(o.killed) ? /** @type {number} */ (o.killed) : 0;
  const total = Number.isFinite(o.total) ? /** @type {number} */ (o.total) : 0;
  if (o.perfect) return o.hard ? 'resultFour' : 'resultThree';
  if (total > 0 && killed <= 0) return 'resultLose';
  if (leaked > 0) return 'resultTwo';
  return o.hard ? 'resultFour' : 'resultThree';
}

/**
 * Who says a battle's **result** line (结算): an operator of THAT battle's own field. Never the field the player happens
 * to be looking at (review on #73): reading the tracked units of the field on screen made a teammate's operator say the
 * viewer's 作战结束 line while the viewer was watching them.
 * `pp` is that battle's own `perPlayer` entry (BattleResult, sim/Battle.js): `unitsEnd` lists what stood on its field
 * when the battle ended. Its `defId` names the CHESS (`chess_char_*`) or a summon piece (`token_*`, which does not talk);
 * the voice bank belongs to the operator (`char_*`), so `charOf` maps a chess id to its charId (the chess record's
 * `charId`). Without it only ids that already are a charId count — a real result then has no speaker, which is how the
 * line stayed silent in every battle until 0.1.4's fix.
 * Survivors speak first — the line reports how the battle went, and a wiped-out squad is the only case where a fallen
 * operator ends up saying it. Ties are drawn like every other unit sound.
 * @param {{ unitsEnd?: Array<{ defId?: string|null, alive?: boolean }> } | null | undefined} pp that battle's perPlayer
 * @param {() => number} [random]
 * @param {((defId: string) => string|null|undefined) | null} [charOf] chess id → charId
 * @returns {string|null} charId, or null when that battle fielded no operator at all
 */
export function resultSpeaker(pp, random = Math.random, charOf = null) {
  const ops = [];
  for (const u of Array.isArray(pp?.unitsEnd) ? pp.unitsEnd : []) {
    if (!u || typeof u.defId !== 'string') continue;
    const id = u.defId.startsWith('char_') ? u.defId : charOf ? charOf(u.defId) : null;
    if (typeof id === 'string' && id.startsWith('char_')) ops.push({ id, alive: !!u.alive });
  }
  const standing = ops.filter((o) => o.alive);
  const pool = standing.length ? standing : ops;   // only a wiped-out squad is spoken for by a fallen operator
  if (!pool.length) return null;
  return pool[Math.min(pool.length - 1, Math.floor(random() * pool.length))].id;
}

/** Gestures that may unlock audio: iOS Safari only accepts touchend / click / keydown; pointerdown covers the rest. */
const UNLOCK_EVENTS = ['pointerdown', 'touchend', 'click', 'keydown'];

/**
 * Concurrency of battle SFX. 2026-10-10, docs/rules/audio.md 「효과음 재생: 피치·동시 재생 상한」: the official
 * SoundFXBank.Play — a bank (`key`) at its maxSoundAllowed (> 0) stops its oldest sounds for the new
 * one when popOldest, else refuses the new one; 0 = no cap. Beside it one cap for all battle sounds (MAX_VOICES). No per-unit
 * or per-URL gap (the client has none). Pure bookkeeping: `acquire` hands out a slot whose `cut` the caller sets (popOldest
 * calls it), `release(slot)` when the sound ends.
 */
export class SfxLimiter {
  /** @param {{ maxVoices?: number }} [o] */
  constructor(o = {}) {
    this.maxVoices = o.maxVoices ?? MAX_VOICES;
    this.active = 0;
    this.byBank = new Map(); // bank key → slots, oldest first
  }

  /**
   * A slot for a new sound of bank `key`, or null when it may not play.
   * @param {string} key the bank (a unit model + role, a named battle sound, a kit key …)
   * @param {number} [max] maxSoundAllowed (0 = no cap)
   * @param {boolean} [pop] popOldest
   * @returns {{ key: string, cut: (() => void)|null, done: boolean }|null}
   */
  acquire(key, max = DEFAULT_BANK[2], pop = true) {
    const list = this.byBank.get(key);
    if (max > 0 && list && list.length >= max) {
      if (!pop) return null;
      while (list.length >= max) { const old = list[0]; this.release(old); try { old.cut?.(); } catch { /* ignore */ } }
    }
    if (this.active >= this.maxVoices) return null;
    const slot = { key, cut: null, done: false };
    if (!this.byBank.has(key)) this.byBank.set(key, []);
    this.byBank.get(key).push(slot);
    this.active += 1;
    return slot;
  }

  /** A sound started by acquire ended (or was cut). @param {{ key: string, cut: (() => void) | null, done: boolean } | null} slot */
  release(slot) {
    if (!slot || slot.done) return;
    slot.done = true;
    this.active = Math.max(0, this.active - 1);
    const list = this.byBank.get(slot.key);
    const i = list ? list.indexOf(slot) : -1;
    if (i >= 0) list.splice(i, 1);
    if (list && !list.length) this.byBank.delete(slot.key);
  }

  /** Sounds of bank `key` playing now. @param {string} key */
  count(key) { return this.byBank.get(key)?.length || 0; }

  /** Cut every sound of bank `key` (playing or still loading). @param {string} key */
  cut(key) {
    for (const slot of [...(this.byBank.get(key) || [])]) { this.release(slot); try { slot.cut?.(); } catch { /* ignore */ } }
  }
}

/**
 * Voice gate: one line at a time, a global gap between two lines, a per-unit per-slot cooldown, and takeover by a
 * clearly more important line (the caller fades the playing one out first). Pure — the clock is passed in.
 */
export class VoiceGate {
  /** @param {{ gapMs?: number, preemptMargin?: number, maxUnits?: number }} [o] */
  constructor(o = {}) {
    this.gapMs = Number.isFinite(o.gapMs) ? /** @type {number} */ (o.gapMs) : VOICE_GAP_MS;
    // a line only takes the channel over when its priority beats the playing one by this margin: an equal-priority
    // line (two 作战中 of different operators) waits for its turn instead of cutting the other off
    this.preemptMargin = Number.isFinite(o.preemptMargin) ? /** @type {number} */ (o.preemptMargin) : 10;
    this.maxUnits = Number.isFinite(o.maxUnits) ? /** @type {number} */ (o.maxUnits) : 400;
    this.playing = null;      // { slot, pri } of the line on air
    this.lastAt = -Infinity;
    this.unitUntil = new Map();
  }

  /** Drop all state (a new field must not inherit the previous battle's cooldowns). */
  reset() {
    this.playing = null;
    this.lastAt = -Infinity;
    this.unitUntil.clear();
  }

  /**
   * May a `slot` line from `unitKey` start now?
   * @param {string} slot
   * @param {string|number|null} unitKey the cooldown key (a battle unit id; null = no per-unit cooldown)
   * @param {number} now ms
   * @returns {'play'|'preempt'|'drop'}
   */
  request(slot, unitKey, now) {
    const pri = VOICE_PRIORITY[slot] ?? 0;
    if (this.playing) {
      if (pri < this.playing.pri + this.preemptMargin) return 'drop';
      return 'preempt';                       // a clearly more important line takes the channel
    }
    if (now - this.lastAt < this.gapMs) return 'drop';
    if (unitKey != null && now < (this.unitUntil.get(`${unitKey}:${slot}`) || 0)) return 'drop';
    return 'play';
  }

  /**
   * Record a line that started (call right after request() answered play / preempt).
   * @param {string} slot @param {string|number|null} unitKey @param {number} now
   */
  start(slot, unitKey, now) {
    this.playing = { slot, pri: VOICE_PRIORITY[slot] ?? 0 };
    this.lastAt = now;
    const cd = VOICE_COOLDOWN_MS[slot] ?? 0;
    if (unitKey != null && cd > 0) {
      if (this.unitUntil.size > this.maxUnits) this.unitUntil.clear();
      this.unitUntil.set(`${unitKey}:${slot}`, now + cd);
    }
  }

  /** The line ended (naturally, by takeover or by a stop). */
  release() { this.playing = null; }
}

// ---- manager -----------------------------------------------------------------------------------------------

/**
 * Could Web Audio decode this response? A host without the `/media/` route answers 404; some static hosts answer a
 * missing path with 200 + the SPA's index.html instead, and fetching *that* would fail to decode as silently as a
 * 404 would — so the fallback looks at the declared type too.
 *
 * A response that declares no type at all is not treated as wrong: absence of a header is not evidence of an HTML
 * page, and fetch stubs / minimal hosts legitimately omit it.
 * @param {{ ok?: boolean, headers?: { get?: (n: string) => string | null } }} res
 */
function isAudioResponse(res) {
  if (!res || !res.ok) return false;
  const type = res.headers?.get?.('content-type');
  return !type || /^\s*audio\//i.test(type);
}
export class AudioManager {
  /**
   * @param {{ getManifest?: () => any, win?: any, random?: () => number }} [opts] (any: read field by field)
   */
  constructor(opts = {}) {
    this.getManifest = typeof opts.getManifest === 'function' ? opts.getManifest : () => null;
    this.random = typeof opts.random === 'function' ? opts.random : Math.random;   // a unit sound's chance (mix.p)
    this.win = opts.win ?? (typeof window !== 'undefined' ? window : null);
    this.ctx = null;
    this.master = null;
    this.bgmGain = null;
    this.sfxGain = null;
    this.voiceGain = null;
    this.bus = null;          // local patch: BattleGameSound — the channels a mixer snapshot filters (audioSnapshot.js)
    this.sfxOutside = null;   // local patch: sfx outside it (Independent banks, UI one-shots)
    this.chatGain = null;
    this.volumes = { bgm: 0.6, sfx: 0.8, voice: 0.8, chat: 0.5, muted: false };
    this.awake = false;       // keepAwake: a hidden tab keeps the context running (UI sounds only)
    this.awakeBy = new Set(); // keepAwake: who asks for it (the 랜덤 매칭 queue, the waiting room's call)
    this.chatOn = true;          // settings chatSound
    this.chatCooldown = 2;       // settings chatCooldown (s)
    this.chatNode = null;        // the notification on air
    this.chatPending = false;    // its buffer is loading
    this.chatToken = 0;          // bumped by stopChatNotification: a load in flight then plays nothing
    this.chatLast = null;        // { at, ms }: start time and length of the last notification (the gap counts from it)
    this.buffers = new Map(); // url → Promise<AudioBuffer|null> (insertion order = LRU)
    this.bufBytes = new Map(); // url → decoded PCM bytes (the byte budget of the LRU, see _buffer)
    this.warned = new Set();
    this.limiter = new SfxLimiter();
    // (any: voice.js puts the official gate in — voicePolicy.js OfficialVoiceGate, which takes the line type as well)
    this.voiceGate = /** @type {any} */ (new VoiceGate()); // any: voice.js swaps in OfficialVoiceGate (the comment above)
    this.voiceNode = null;    // { src, gain, url, token } of the line on air
    this.voiceToken = 0;
    this.startVoiceDone = false; // 行动出发 of this field (the first operator deployed says it)
    this.uiVoices = 0;
    this.bondCue = null;      // { scope: 'prep' | 'battle', at } of the last bond layer-up cue (BOND_BANK)
    this.wantBgm = null;      // desired key (kept while locked)
    this.bgmSeason = null;    // the season whose tracks the key resolves to (resolveBgm)
    /** @type {string | null} the season on screen (installAudio follows it): its own UI sounds (sfx), its item placement (prepDeploy) */
    this.season = null;
    this.bgm = null;          // { key, loopUrl, nodes: [{src, gain}], gain }
    this.bgmToken = 0;
    this.lastBgmKey = null;   // the key the screen asked for last (ui/entryFilm.js holdBgm starts it after the film)
    this.units = new Map();   // battle unit id → defId
    /** @type {Map<unknown, Shot & { targets: Set<unknown> }>} the attacks and heal attacks by their number (trackAttack) — their impact sounds */
    this.attacks = new Map();
    /** @type {Map<unknown, Shot[]>} the hostile attacks without one, by target (aimShot) */
    this.aimedAttacks = new Map();
    /** @type {Map<unknown, { at: number, by: unknown }>} unit id → the chain bounce that struck it (sim 'atk' 'chain': its 'dmg' is a bounce's), of shooter `by` (null: not named) */
    this.chainStruck = new Map();
    /** @type {Map<unknown, Shot[]>} the heal attacks without one, by ally (_healImpact) */
    this.aimedHeals = new Map();
    this.consumed = new Set();     // summons used up by their own effect (香槟炸弹 exploded): no death sound
    this.installed = false;
    this._unlock = this._unlock.bind(this);
    this._onVis = this._onVis.bind(this);
  }

  /** Attach gesture unlock + visibility handling. Idempotent. */
  install() {
    if (this.installed || !this.win) return;
    this.installed = true;
    try {
      for (const ev of UNLOCK_EVENTS) this.win.addEventListener(ev, this._unlock, { capture: true, passive: true });
      this.win.document?.addEventListener?.('visibilitychange', this._onVis);
      // iOS / iPadOS: a phone call, Siri or another app puts the context into 'interrupted'; coming back to the page
      // (pageshow / focus) resumes it (plus the next gesture, below)
      this.win.addEventListener?.('pageshow', this._onVis);
      this.win.addEventListener?.('focus', this._onVis);
    } catch { /* ignore */ }
  }

  get unlocked() { return !!this.ctx; }

  /**
   * First user gesture: create the context. The gesture listeners stay until the context actually runs — iOS Safari
   * only counts touchend / click (not pointerdown / touchstart) as activation, so a context created on pointerdown can
   * stay 'suspended' until the finger lifts. A 1-sample silent buffer is played inside the gesture (older WebKit only
   * unlocks output after something was started in a gesture).
   */
  _unlock() {
    if (this.ctx) {
      const st = this.ctx.state;
      if (st === 'running') { this._dropUnlock(); return; }
      if (!this.win?.document?.hidden) {
        this._primeOutput();
        const p = this.ctx.resume?.();
        if (p && typeof p.then === 'function') p.then(() => { if (this.ctx?.state === 'running') this._dropUnlock(); }, () => {});
      }
      return;
    }
    try {
      const AC = this.win?.AudioContext || this.win?.webkitAudioContext;
      if (!AC) return;
      this.ctx = new AC();
      this.master = this.ctx.createGain();
      this.bgmGain = this.ctx.createGain();
      this.sfxGain = this.ctx.createGain();
      this.voiceGain = this.ctx.createGain();
      // the chat notification is not part of the battle mix: straight to the master, outside the snapshot bus
      this.chatGain = this.ctx.createGain();
      this.chatGain.connect(this.master);
      // local patch (report follow-up): the channels meet on `bus` (BattleGameSound) so a mixer snapshot can filter
      // them (audioSnapshot.js); `sfxOutside` carries the sfx outside that bus straight to the master
      this.bus = this.ctx.createGain();
      this.sfxOutside = this.ctx.createGain();
      this.bgmGain.connect(this.bus);
      this.sfxGain.connect(this.bus);
      this.voiceGain.connect(this.bus);
      this.bus.connect(this.master);
      this.sfxOutside.connect(this.master);
      this.master.connect(this.ctx.destination);
      // iOS / iPadOS: a call, Siri or another app's audio moves a running context to 'interrupted' (or 'suspended');
      // a resume without a gesture may then be refused — listen for the next gesture again (dropped once it runs)
      try {
        this.ctx.addEventListener?.('statechange', () => {
          const s = this.ctx?.state;
          if (s && s !== 'running' && s !== 'closed' && !this.win?.document?.hidden) this._armUnlock();
        });
      } catch { /* ignore */ }
      this._applyVolumes();
      this._primeOutput();
      if (this.ctx.state === 'running') this._dropUnlock();
      else {
        const p = this.ctx.resume?.();
        if (p && typeof p.then === 'function') p.then(() => { if (this.ctx?.state === 'running') this._dropUnlock(); }, () => {});
      }
      if (this.wantBgm) { const k = this.wantBgm; this.wantBgm = null; this.playBgm(k, this.bgmSeason); }
    } catch (err) {
      this._warn('ctx', err);
      this.ctx = null;
    }
  }

  /** (Re-)attach the gesture listeners after the context stopped running while visible (see _unlock / _onVis). */
  _armUnlock() {
    if (!this._unlockDropped || !this.win) return;
    this._unlockDropped = false;
    try { for (const ev of UNLOCK_EVENTS) this.win.addEventListener(ev, this._unlock, { capture: true, passive: true }); } catch { /* ignore */ }
  }

  /** Remove the first-gesture listeners (the context runs). */
  _dropUnlock() {
    if (this._unlockDropped || !this.win) return;
    this._unlockDropped = true;
    try { for (const ev of UNLOCK_EVENTS) this.win.removeEventListener(ev, this._unlock, { capture: true }); } catch { /* ignore */ }
  }

  /** Start a silent 1-sample buffer (inside a user gesture: unlocks output on older WebKit). */
  _primeOutput() {
    try {
      const c = this.ctx;
      if (!c || typeof c.createBuffer !== 'function') return;
      const src = c.createBufferSource();
      src.buffer = c.createBuffer(1, 1, c.sampleRate || 44100);
      src.connect(c.destination);
      src.start ? src.start(0) : src.noteOn?.(0);
    } catch { /* ignore */ }
  }

  /**
   * Keep the context running while the tab is hidden (랜덤 매칭: the match-found cue has to reach a player who waits on
   * another tab, maintainer decision 2026-10-14). A hidden tab then hears the UI sounds only: BGM and voice stay
   * silent there (_applyVolumes). Off again ⇒ a hidden tab suspends as before. Each reason asks on its own (`by`: the
   * queue, ui/matchQueue.js; the waiting room's call, ui/roomNudge.js): the context stays up while any of them asks.
   * @param {boolean} on @param {string} [by]
   */
  keepAwake(on, by = 'queue') {
    if (this.awakeBy.has(by) === !!on) return;
    if (on) this.awakeBy.add(by);
    else this.awakeBy.delete(by);
    const awake = this.awakeBy.size > 0;
    if (this.awake === awake) return;
    this.awake = awake;
    this._onVis();
  }

  _onVis() {
    try {
      if (!this.ctx) return;
      this._applyVolumes();
      if (this.win?.document?.hidden && !this.awake) this.ctx.suspend().catch(() => {});
      else if (this.ctx.state !== 'running') {
        // back on the page: resume, and keep a gesture ready in case the browser wants one first (iOS after a call)
        this._armUnlock();
        this.ctx.resume().then(() => { if (this.ctx?.state === 'running') this._dropUnlock(); }, () => {});
      }
    } catch { /* ignore */ }
  }

  /** @param {string} key @param {unknown} err */
  _warn(key, err) {
    if (this.warned.has(key)) return;
    this.warned.add(key);
    try { console.warn(`[audio] ${key} unavailable`, err instanceof Error ? err.message : err || ''); } catch { /* ignore */ }
  }

  /**
   * Set channel volumes (0..1) and mute, and the chat notification's switch and gap (the settings store's shape).
   * @param {{ bgm?: number, sfx?: number, voice?: number, chatVolume?: number, muted?: boolean, chatSound?: boolean,
   *   chatCooldown?: number }} v
   */
  setVolumes(v) {
    const n = (/** @type {number | undefined} */ x, /** @type {number} */ d) => (Number.isFinite(x) ? Math.max(0, Math.min(1, /** @type {number} */ (x))) : d);
    this.volumes = {
      bgm: n(v?.bgm, this.volumes.bgm),
      sfx: n(v?.sfx, this.volumes.sfx),
      voice: n(v?.voice, this.volumes.voice),
      chat: n(v?.chatVolume, this.volumes.chat),
      muted: typeof v?.muted === 'boolean' ? v.muted : this.volumes.muted,
    };
    if (typeof v?.chatSound === 'boolean') this.chatOn = v.chatSound;
    if (Number.isFinite(v?.chatCooldown)) this.chatCooldown = Math.max(1, Math.min(5, Math.round(/** @type {number} */ (v.chatCooldown))));
    if (!this.chatOn || this.volumes.muted || this.volumes.chat <= 0) this.stopChatNotification();
    if (this.volumes.muted || this.volumes.sfx <= 0) this.stopBondCue();
    this._applyVolumes();
  }

  _applyVolumes() {
    if (!this.ctx) return;
    try {
      const t = this.ctx.currentTime;
      this.master.gain.setTargetAtTime(this.volumes.muted ? 0 : 1, t, 0.03);
      const away = this.awake && !!this.win?.document?.hidden; // keepAwake in a hidden tab: UI sounds only
      // perceptual curve
      this.bgmGain.gain.setTargetAtTime(away ? 0 : this.volumes.bgm ** 2 * 0.55, t, 0.05);
      this.sfxGain.gain.setTargetAtTime(this.volumes.sfx ** 2, t, 0.03); // local patch: the mixer groups carry the SFX bus (audioOfficial.js)
      this.sfxOutside?.gain.setTargetAtTime(this.volumes.sfx ** 2, t, 0.03); // local patch: the same channel outside the snapshot bus
      // no 0.9: a voice line is already mastered as loud as the rest of the official mix (settings 干员语音 tunes it)
      this.voiceGain.gain.setTargetAtTime(away ? 0 : this.volumes.voice ** 2 * VOICE_GAIN, t, 0.03); // local patch: the Voice group
      this.chatGain?.gain.setTargetAtTime(this.volumes.chat ** 2, t, 0.03);
    } catch { /* ignore */ }
  }

  /** Fetch + decode (cached, LRU). Resolves null on failure. @param {string} url @returns {Promise<AudioBuffer | null>} */
  _buffer(url) {
    if (!this.ctx || typeof url !== 'string' || !url) return Promise.resolve(null);
    const hit = this.buffers.get(url);
    if (hit) {
      this.buffers.delete(url);
      this.buffers.set(url, hit);
      return hit;
    }
    const p = (async () => {
      try {
        // Extension-less URL first so download managers leave the BGM alone; a host without /media/ still works.
        const media = mediaUrl(url);
        let res = await fetch(media);
        if (media !== url && !isAudioResponse(res)) {
          // Drop the unusable response (404, or a 200 that is really index.html) before trying the original URL.
          try { await res.body?.cancel?.(); } catch { /* the fallback request matters more than draining this one */ }
          res = await fetch(url);
        }
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        const ab = await res.arrayBuffer();
        return await new Promise((resolve) => {
          try {
            const r = this.ctx.decodeAudioData(ab, resolve, () => resolve(null));
            if (r && typeof r.then === 'function') r.then(resolve, () => resolve(null));
          } catch { resolve(null); }
        });
      } catch (err) {
        this._warn(url, err);
        return null;
      }
    })();
    this.buffers.set(url, p);
    p.then((buf) => {
      if (!buf) return;
      try {
        this.bufBytes.set(url, (buf.length || 0) * (buf.numberOfChannels || 1) * 4);
        this._trimBuffers();
      } catch { /* ignore */ }
    }, () => {});
    this._trimBuffers();
    return p;
  }

  /**
   * Evict least-recently-used buffers until both the entry count and the decoded-PCM budget hold. The count alone is
   * not enough once voice lines are in the cache: 180 of them are ~100 MB of PCM (a voice decodes to 0.4–1.3 MB).
   */
  _trimBuffers() {
    let bytes = 0;
    for (const n of this.bufBytes.values()) bytes += n;
    if (this.buffers.size <= BUFFER_CACHE && bytes <= BUFFER_BYTES) return;
    for (const url of [...this.buffers.keys()]) {
      if (this.buffers.size <= BUFFER_CACHE && bytes <= BUFFER_BYTES) break;
      // never evict the playing BGM (a voice keeps its own reference to its buffer)
      if (this.bgm && url === this.bgm.loopUrl) continue;
      bytes -= this.bufBytes.get(url) || 0;
      this.buffers.delete(url);
      this.bufBytes.delete(url);
    }
  }

  /** Preload a list of URLs (e.g. UI SFX) once unlocked. @param {unknown} urls */
  preload(urls) {
    if (!this.ctx) return;
    for (const u of Array.isArray(urls) ? urls : []) this._buffer(u);
  }

  // ---- BGM ------------------------------------------------------------------------------------------------

  /**
   * Switch BGM (null stops). Same loop URL ⇒ no restart.
   * @param {string|null} key see bgmKeyFor
   * @param {string|null} [season] the season whose tracks it plays (resolveBgm)
   */
  playBgm(key, season = null) {
    try {
      this.lastBgmKey = key;
      this.bgmSeason = typeof season === 'string' && season ? season : null;
      if (!this.ctx) { this.wantBgm = key; return; }
      const track = resolveBgm(this.getManifest(), key, this.bgmSeason);
      if (this.bgm && track && this.bgm.loopUrl === track.loop) { this.bgm.key = key; return; }
      if (!track && !this.bgm) return;
      const token = ++this.bgmToken;
      this._fadeOutBgm();
      if (!track) return;
      this._startBgm(key, track, token);
    } catch (err) { this._warn('bgm', err); }
  }

  /** @param {string | null} key @param {{ intro?: string | null, loop: string }} track @param {number} token */
  async _startBgm(key, track, token) {
    const [intro, loop] = await Promise.all([track.intro ? this._buffer(track.intro) : null, this._buffer(track.loop)]);
    if (token !== this.bgmToken || !this.ctx || !loop) return;
    try {
      const ctx = this.ctx;
      const gain = ctx.createGain();
      gain.connect(this.bgmGain);
      const t0 = ctx.currentTime + 0.05;
      gain.gain.setValueAtTime(0, t0);
      gain.gain.linearRampToValueAtTime(1, t0 + FADE_S);
      const nodes = [];
      let loopAt = t0;
      if (intro) {
        const s = ctx.createBufferSource();
        s.buffer = intro;
        const g = ctx.createGain();
        s.connect(g); g.connect(gain);
        s.start(t0);
        const end = t0 + intro.duration;
        const xf = Math.min(XFADE_S, intro.duration / 2);
        g.gain.setValueAtTime(1, Math.max(t0, end - xf));
        g.gain.linearRampToValueAtTime(0, end);
        nodes.push({ src: s, gain: g });
        loopAt = end - xf;
      }
      const s = ctx.createBufferSource();
      s.buffer = loop;
      s.loop = true;
      const g = ctx.createGain();
      s.connect(g); g.connect(gain);
      if (intro) {
        g.gain.setValueAtTime(0, loopAt);
        g.gain.linearRampToValueAtTime(1, loopAt + Math.min(XFADE_S, intro.duration / 2));
      }
      s.start(loopAt);
      nodes.push({ src: s, gain: g });
      this.bgm = { key, loopUrl: track.loop, nodes, gain };
    } catch (err) { this._warn('bgm-start', err); }
  }

  _fadeOutBgm() {
    const cur = this.bgm;
    this.bgm = null;
    if (!cur || !this.ctx) return;
    try {
      const t = this.ctx.currentTime;
      cur.gain.gain.cancelScheduledValues(t);
      cur.gain.gain.setValueAtTime(cur.gain.gain.value, t);
      cur.gain.gain.linearRampToValueAtTime(0, t + FADE_S);
      for (const n of cur.nodes) { try { n.src.stop(t + FADE_S + 0.05); } catch { /* ignore */ } }
      setTimeout(() => { try { cur.gain.disconnect(); } catch { /* ignore */ } }, (FADE_S + 0.3) * 1000);
    } catch { /* ignore */ }
  }

  // ---- SFX ------------------------------------------------------------------------------------------------

  /**
   * Play one sound. 2026-10-10, docs/rules/audio.md 「효과음 재생: 피치·동시 재생 상한」: its bank's values
   * (manifest `sfx.bank[url]` = [minPitch, maxPitch, maxSoundAllowed, popOldest], audioOfficial.js bankPlayOf) — a random
   * pitch in the range on every play (playbackRate, like Unity's AudioSource.pitch it also changes the length), and for a
   * `limited` (battle) sound its bank's cap: `bank` names the bank (default: the URL), `pop` = a kit key's { max, pop }
   * when the table has no values for the file. `channel` holds a UI sound to its bank's cap the same way, under that key
   * (the bond layer-up cue, BOND_BANK). 2026-11-28: `play` = the place's own bank values (audioOfficial.js sitePlayOf: a
   * cue's `pl`, sfx.units[id].pl, sfx.pl), before the file table — which holds the first bank's when two banks share a file.
   * @param {string} url @param {PlayOpts} [o]
   */
  _play(url, { volume = 1, rate = null, limited = false, bank = null, unitKey = null, pop = null, delay: ownDelay = null, channel = null, play = null } = {}) {
    if (!this.ctx || !url || this.volumes.muted || this.volumes.sfx <= 0) return;
    const info = sitePlayOf(play) ?? bankPlayOf(this.getManifest(), url) ?? (pop && Number.isInteger(pop.max) ? [1, 1, pop.max, pop.pop ? 1 : 0] : DEFAULT_BANK);
    const pitch = Number.isFinite(rate) && /** @type {number} */ (rate) > 0 ? /** @type {number} */ (rate) : playPitch(info, Math.random);
    // 2026-10-10, docs/rules/audio.md 「공격 소리 신호」: the sound's own delay — SoundFXBank.Play
    // waits `delay / Time.timeScale` (a battle sound: the game speed; a UI one plays at time scale 1)
    const d0 = Number.isFinite(ownDelay) ? /** @type {number} */ (ownDelay) : info.length > 4 ? info[4] : 0; // a cue's own bank delay first (_playCue)
    const delay = d0 > 0 ? d0 / (limited ? this.gameSpeed() : 1) : 0;
    let slot = null;
    const capped = limited || channel != null;
    if (capped) { slot = this.limiter.acquire(String(channel ?? bank ?? unitKey ?? url), info[2], !!info[3]); if (!slot) return; }
    else if (this.uiVoices >= 12) return;
    else this.uiVoices += 1;
    let done = false, /** @type {AudioBufferSourceNode | null} */ s = null, /** @type {GainNode | null} */ g = null,
      /** @type {(() => void) | null} */ unsnap = null, /** @type {number | null} */ at = null;
    const end = () => {
      if (done) return;
      done = true;
      unsnap?.(); // local patch: a hook's mixer snapshot ends with it (audioSnapshot.js)
      if (capped) this.limiter.release(slot); else this.uiVoices = Math.max(0, this.uiVoices - 1);
      try { g?.disconnect(); } catch { /* ignore */ }
    };
    if (slot) slot.cut = () => { try { s?.stop(); } catch { /* ignore */ } end(); };   // local patch: popOldest
    this._buffer(url).then((buf) => {
      if (done) return;   // local patch: cut while it loaded
      if (!buf || !this.ctx) { end(); return; }
      try {
        s = /** @type {AudioBufferSourceNode} */ (this.ctx.createBufferSource());
        s.buffer = buf;
        s.playbackRate.value = pitch;
        g = /** @type {GainNode} */ (this.ctx.createGain());
        g.gain.value = Math.max(0, Math.min(1.5, volume));
        s.connect(g); g.connect(sfxOut(this, url, !limited)); // local patch: outside the snapshot bus (audioSnapshot.js)
        s.onended = end;
        setTimeout(end, (buf.duration / pitch + delay) * 1000 + 250); // safety if onended never fires
        at = /** @type {number} */ (this.ctx.currentTime + delay);
        if (delay > 0) s.start(at); else s.start();
        const hook = snapshotHookOf(this, url); // local patch: 归溟幽灵鲨's switch sinks the rest of the mix (audioSnapshot.js)
        if (hook) unsnap = holdSnapshot(this, delay > 0 ? { ...hook, delay: (Number(hook.delay) || 0) + delay } : hook);
      } catch { end(); }
    }, end);
    // 2026-10-29: cancels it while it has not started yet (still loading or waiting its delay); a playing one is left
    return () => { if (done || (at != null && at <= this.ctx.currentTime)) return; try { s?.stop(); } catch { /* ignore */ } end(); };
  }

  /**
   * UI sound by name (sfx.ui keys). Unknown names are ignored. `bondUp` plays on its own channel (_bondCue).
   * 2026-11-28, docs/rules/audio.md 「시즌별 UI 소리」: the season's own sound first (`sfx.seasonUi[season][name]`,
   * tools/assets/audio.mjs SEASON_UI_SFX — `o.season`, else the one on screen); a key only there is silent in the other
   * seasons. Any sound whose bank caps it (`sfx.bank` maxSoundAllowed > 0: PLAYER_READY, SHOP_LOCK, GOODEVALUATION,
   * PLAYER_JOINROOM … one at a time, popOldest) is held to that cap on channel `ui:<name>`, the official
   * SoundFXBank.Play; an uncapped one, or a file the table has no values for (not DEFAULT_BANK's 2), shares the UI
   * voices. Returns whether the name has a sound, so a caller can fall back to another
   * (`audio.sfx('strategyDetail') || audio.sfx('tab')`).
   * @param {string} name
   * @param {{ volume?: number, scope?: 'prep' | 'battle', channel?: string, season?: string | null }} [o]
   * @returns {boolean}
   */
  sfx(name, o = {}) {
    try {
      const sfx = this.getManifest()?.audio?.sfx;
      const season = o.season !== undefined ? o.season : this.season;
      const own = typeof season === 'string' && season ? sfx?.seasonUi?.[season]?.[name] : undefined;
      const url = typeof own === 'string' ? own : sfx?.ui?.[name];
      if (typeof url !== 'string') return false;
      // 2026-11-28: its own bank's values where the file table holds another bank's (sfx.pl)
      const play = sitePlayOf(typeof own === 'string' ? sfx?.pl?.seasonUi?.[/** @type {string} */ (season)]?.[name] : sfx?.pl?.ui?.[name]);
      if (name === 'bondUp') this._bondCue(url, o.volume ?? BOND_VOLUME, o.scope, play);
      // `channel`: the official bank's cap (its sfx.bank maxSoundAllowed / popOldest) instead of the shared UI voices
      else this._play(url, { volume: o.volume ?? 0.9, play, channel: o.channel ?? (((play ?? bankPlayOf(this.getManifest(), url))?.[2] ?? 0) > 0 ? `ui:${name}` : null) });
      return true;
    } catch { return false; }
  }

  // ---- bond layer-up cue (upstream #482) -------------------------------------------------------------------------

  /**
   * A bond's layers rose by `add` (m.layer in 回合开始 / 机变 / 休整期, a battle's 'layer' tuple): one cue per real gain,
   * however many layers and whether or not the bond is active. `scope` is where it came from ('prep' | 'battle').
   * @param {string} bondId
   * @param {number} add
   * @param {'prep' | 'battle'} [scope]
   */
  layerGain(bondId, add, scope = 'prep') {
    if (typeof bondId === 'string' && bondId && Number.isFinite(add) && add > 0) this.sfx('bondUp', { scope });
  }

  /**
   * True while a cue of `scope` started less than `ms` ago: one preparation update can both add layers (m.layer) and turn
   * a bond on (screens/game.js) — the second trigger keeps the cue on air instead of cutting it and starting it again.
   * A later gain still replaces the cue at once.
   * @param {string} scope @param {number} [ms]
   */
  bondCueRecent(scope, ms = BOND_SAME_UPDATE_MS) {
    const c = this.bondCue;
    if (!c || c.scope !== scope) return false;
    return (typeof performance !== 'undefined' ? performance.now() : Date.now()) - c.at < ms;
  }

  /** Cut the bond cue (playing or loading) — only one of `scope` when it is given. @param {string | null} [scope] */
  stopBondCue(scope = null) {
    if (scope && this.bondCue?.scope !== scope) return;
    this.bondCue = null;
    this.limiter.cut(BOND_BANK);
  }

  /** @param {string} url @param {number} volume @param {string | null | undefined} scope @param {unknown} [play] its own bank values (sfx.pl) */
  _bondCue(url, volume, scope, play = null) {
    if (!this.ctx || this.volumes.muted || this.volumes.sfx <= 0) return;
    this.bondCue = { scope: scope === 'battle' ? 'battle' : 'prep', at: typeof performance !== 'undefined' ? performance.now() : Date.now() };
    // the bank's cap (1, popOldest) cuts the cue on air, or one still loading, for this one
    this._play(url, { volume, channel: BOND_BANK, pop: BOND_POP, play });
  }

  // ---- chat notification ------------------------------------------------------------------------------------

  /** Stop the notification on air and drop one still loading. */
  stopChatNotification() {
    this.chatToken += 1;
    this.chatPending = false;
    const node = this.chatNode;
    this.chatNode = null;
    if (node) { try { node.stop(); } catch { /* already ended */ } }
  }

  /**
   * Play the chat notification (the emote sound) on the chat channel. `preview` (the settings' volume slider) plays it
   * even while switched off, cuts the one on air and leaves the gap alone. Resolves whether it played.
   * @param {{ preview?: boolean }} [o]
   * @returns {Promise<boolean>}
   */
  async chatNotification({ preview = false } = {}) {
    const url = this.getManifest()?.audio?.sfx?.ui?.emote;
    const now = () => (typeof performance !== 'undefined' ? performance.now() : Date.now());
    const blocked = () => !this.ctx || this.ctx.state !== 'running' || !!this.win?.document?.hidden
      || this.volumes.muted || this.volumes.chat <= 0 || (!preview && !this.chatOn);
    if (typeof url !== 'string' || blocked()) return false;
    if (preview) this.stopChatNotification();
    else if (this.chatPending || this.chatNode
      || (this.chatLast && now() < this.chatLast.at + Math.max(this.chatCooldown * 1000, this.chatLast.ms + 500))) return false;
    const token = this.chatToken;
    const asked = now();
    this.chatPending = true;
    try {
      const buf = await this._buffer(url);
      // a first load slower than 2 s is late news: drop it rather than ring long after the line
      if (token !== this.chatToken || !buf || now() - asked > 2000 || blocked()) return false;
      const src = this.ctx.createBufferSource();
      src.buffer = buf;
      src.connect(this.chatGain);
      src.onended = () => {
        if (this.chatNode === src) this.chatNode = null;
        try { src.disconnect(); } catch { /* ignore */ }
      };
      this.chatNode = src;
      src.start();
      if (!preview) this.chatLast = { at: now(), ms: buf.duration * 1000 };
      return true;
    } catch (err) {
      this._warn('chat', err);
      return false;
    } finally {
      if (token === this.chatToken) this.chatPending = false;
    }
  }

  /** Battle sound by name (sfx.battle keys), limited like unit sounds. @param {string} name @param {{ volume?: number }} [o] */
  battle(name, o = {}) {
    try {
      const url = this.getManifest()?.audio?.sfx?.battle?.[name];
      const volume = Object.hasOwn(BATTLE_GROUP, name) ? battleGain(name) : (o.volume ?? 0.7); // local patch: official mix
      if (typeof url === 'string') this._play(url, { volume, limited: true, bank: `b:${name}`, play: this.getManifest()?.audio?.sfx?.pl?.battle?.[name] }); // one bank per name
    } catch { /* ignore */ }
  }

  /**
   * Per-unit sound (attack/on/hit/skill/die/born) through its bank's cap.
   * @param {string} defId charId/tokenId/enemyId (or chess id — mapped via its spine/char id by the caller)
   * @param {'attack'|'on'|'hit'|'skill'|'die'|'born'} kind `on`: (2026-10-10) the ability's ON bank beside its
   *   START swing (both sound, docs/rules/audio.md 「START·ON·HIT」)
   * @param {number|string} unitId battle unit id
   * @returns {boolean} whether a unit-specific sound exists
   * @param {number|null} [skillIndex] @param {number|null} [mode] the running skill's mode
   */
  unit(defId, kind, unitId, skillIndex, mode = null) {
    try {
      const u = this.getManifest()?.audio?.sfx?.units?.[defId];
      // 2026-10-10: a running skill mode with its own attack sounds only its own ON bank (none = none)
      if (kind === 'on') { const mo = modeOn(u, mode); if (mo !== undefined) return this._unitOn(defId, u, mo, mode); }
      // local patch: an attack / impact made while skill `mode` (its index) runs sounds that skill's mode (audioOfficial.js)
      const m = kind === 'attack' || kind === 'hit' ? modeEntry(u, mode, kind) : null;
      // local patch (maintainer report): a mode whose ability has no impact bank sounds none (缄默德克萨斯 S2, modes[i].noHit)
      if (kind === 'hit' && !m && Number.isInteger(mode) && u?.modes?.[/** @type {number} */ (mode)]?.noHit) return true;
      // DESIGN §16: the equipped skill's own ON_SKILL_START sound (`skills[index]`) when the manifest has it
      const own = kind === 'skill' && Number.isInteger(skillIndex) && u?.skills ? u.skills[/** @type {number} */ (skillIndex)] : null;
      // docs/rules/audio.md 「더빙 효과음」: the chosen dub's copy of the skill start (浊心斯卡蒂: the tide with her line)
      const dub = kind === 'skill' && !m ? unitDub(u, 'skill', skillIndex, this.voiceLang?.(), this.random) : null;
      // 2026-11-03: a listed skill without a start sound of its own sounds none (not the unit's first skill's)
      if (kind === 'skill' && Number.isInteger(skillIndex) && u?.skills && typeof own !== 'string' && dub == null) return false;
      let url = m ? m[kind] : dub ?? (typeof own === 'string' ? own : u?.[kind]);
      if (typeof url !== 'string') return false;
      // 2026-11-28: its own bank's values where the file table holds another bank's (sfx.units[id].pl, like `grp`; a dub has
      // its own file)
      let play = dub != null ? null : m ? u?.pl?.modes?.[/** @type {number} */ (mode)]?.[kind] : typeof own === 'string' ? u?.pl?.skills?.[/** @type {number} */ (skillIndex)] : u?.pl?.[kind];
      // 2026-11-28: its bank's number at the same path (sfx.units[id].bk, skill-mode-sfx.mjs cueBanks) — the limiter list
      const b = dub != null ? null : m ? u?.bk?.modes?.[/** @type {number} */ (mode)]?.[kind] : typeof own === 'string' ? u?.bk?.skills?.[/** @type {number} */ (skillIndex)] : u?.bk?.[kind];
      if (!m && (kind === 'attack' || kind === 'hit') && !normalAttackSfx(defId, url)) return false;
      // the official bank's mix (header): a silent roll still counts as the unit's own sound (no generic fallback)
      const mix = m ? m.mix?.[kind] : kind === 'skill' ? null : u?.mix?.[kind];
      if (!unitSoundPlays(mix, this.random())) return true;
      let smix = kind === 'skill' ? u?.skillMix?.[/** @type {number} */ (skillIndex)] : mix;
      let delay = null;
      // 2026-11-28, docs/rules/audio.md 「스킬 시전 능력 소리」: a start bank of several files draws one by weight
      // (SoundFXBank._GenerateWeightedRandomSound — 丰川祥子 S1 d1 / d2 / d3); `skillOr` is keyed by the skill index, a unit
      // without `skills` has one sounding skill and so one key
      const sor = kind === 'skill' && dub == null && u?.skillOr ? u.skillOr[typeof own === 'string' ? /** @type {number} */ (skillIndex) : Object.keys(u.skillOr)[0]] : null;
      const f = Array.isArray(sor) ? cueFile({ or: sor }, this.random) : null;
      if (f) { url = f.url; smix = { ...smix, vol: f.vol }; delay = f.delay; play = f.pl ?? null; }
      // local patch: the official mixer group × bank volume (audioOfficial.js) instead of unitGain(0.55 | 0.8, mix)
      const volume = officialGain(defId, kind, u, smix, m ? { grp: m.grp, mode: true } : { skillIndex });
      // 2026-11-28, docs/rules/audio.md 「효과음 재생: 피치·동시 재생 상한」: the bank's own list (`bank:<b>`, one for every model
      // that plays it and for its cues — a skill start's weighted files are of the start bank); the model's role / skill / mode
      // key (2026-10-10) only for a sound of no known bank (a dub: its file is another bank)
      this._play(url, { volume, limited: true, delay, play, bank: bankKey(b, `${defId}:${kind}${kind === 'skill' ? `:${skillIndex ?? ''}` : m ? `:m${mode}` : ''}`) });
      return true;
    } catch { return false; }
  }

  /**
   * 2026-10-10: a running mode's own ON sound (`modes[i].on`, null = the mode has none).
   * @param {string} defId @param {any} u sfx.units[defId] @param {string | null} url @param {number | null} mode (any: data read field by field)
   */
  _unitOn(defId, u, url, mode) {
    if (typeof url !== 'string') return false;
    const m = u.modes[/** @type {number} */ (mode)];
    this._play(url, { volume: officialGain(defId, 'on', u, m.mix?.on, { grp: m.grp, mode: true }), limited: true, bank: bankKey(u.bk?.modes?.[/** @type {number} */ (mode)]?.on, `${defId}:on:m${mode}`), play: u.pl?.modes?.[/** @type {number} */ (mode)]?.on });
    return true;
  }

  // ---- attack sound signals (2026-10-10, docs/rules/audio.md 「공격 소리 신호」) ---------------------------------

  /**
   * The battle's game speed (game seconds per real second) for a sound's delay (SoundFXBank.Play: `delay / Time.timeScale`):
   * the one set (setGameSpeed: the field's speed), else the one measured from swings (`swing` windup → its strike), else 2.
   */
  gameSpeed() {
    const v = Number.isFinite(this._speed) && /** @type {number} */ (this._speed) > 0 ? this._speed : Number.isFinite(this._speedEst) && this._speedEst > 0 ? this._speedEst : DEFAULT_GAME_SPEED;
    return Math.max(0.25, Math.min(16, v));
  }

  /** Set the battle's game speed (null = measure it from the swings). @param {number | null} v */
  setGameSpeed(v) { this._speed = Number.isFinite(v) && /** @type {number} */ (v) > 0 ? v : null; }

  /**
   * Play one cue of unit model `def` (audioOfficial.js cueFile: one file of the bank, drawn by weight): its chance, its mixer
   * group × bank volume, its bank's cap. 2026-11-28, docs/rules/audio.md 「효과음 재생: 피치·동시 재생 상한」: the cap is the
   * bank's (SoundFXBank.Play), so the cue's bank `b` is the limiter list (`bank:<b>`, every model that plays the bank, all its
   * files) — 텍사스's normal impact and its skill impact are one file of two banks; `def:at:url` only for a cue of no known
   * bank. Returns whether a cue was there.
   * @param {string} def @param {any} c a cue (audioOfficial.js cueSetOf) @param {boolean} mode @param {number} [after] (any: data read field by field)
   * @param {Array<() => void> | null} [held]
   */
  _playCue(def, c, mode, after = 0, held = null) {
    if (!c) return false;
    // one draw per play, like SoundFXBank._GenerateWeightedRandomSound: the empty assets' share is silence (`p`), the rest
    // picks the file by weight
    const r = this.random();
    const p = Number.isFinite(c.p) ? c.p : 1;
    if (!unitSoundPlays(Number.isFinite(c.p) ? { p } : null, r)) return true;
    const f = cueFile(c, () => Math.min(0.999999, p > 0 ? r / p : r));
    if (!f) return false;
    const role = c.at === 'd' ? 'hit' : 'attack';
    const volume = groupGain(typeof c.g === 'string' ? c.g : roleGroup(def, role, mode)) * (f.vol > 0 ? f.vol : 1);
    const delay = (Number(f.delay) > 0 ? Number(f.delay) : 0) + (after > 0 ? after : 0); // `after`: castCuesOf
    // (a weighted file carries its own bank, `or[i].b`; the files of one `or` are distinct)
    const b = Array.isArray(c.or) ? (c.or.find((/** @type {{ u?: unknown }} */ x) => x?.u === f.url)?.b ?? c.b) : c.b;
    const bank = bankKey(b, `${def}:${c.at}:${f.url}`);
    const cancel = this._play(f.url, { volume, limited: true, bank, delay: delay > 0 ? delay : f.delay, play: f.pl });
    if (held && cancel) held.push(cancel);   // (`held`: the caller may cancel it before it starts — a cast lost in its begin clip)
    return true;
  }

  /**
   * The swing of tracked unit `su` (id `id`) as it starts — its mode's cue set, the ability (melee 'combat' / ranged
   * 'attack') and the group child it sounds (audioOfficial.js pickVariant) — or null without cues (the role path).
   * `kind` = the swing / strike's projectile kind ('none' = a melee strike); `signal` = the child ability the sim says took
   * the swing ('swing' 9th field: an AbilityFirstSucceedGroup's, pickVariant `first`). `cast`: the swing is the strike of the
   * skill's cast (the sim's 'swing' 10th field) — 2026-11-28, docs/rules/audio.md 「스킬 시전 능력 소리」: a CastSkill without a
   * mode (`modes[i].cast`) switches none, so only that strike sounds its entry's cues and its other attacks the Default's.
   * @param {SoundUnit} su @param {string} kind @param {number} now @param {number} [windup] @param {string | null} [signal]
   * @param {boolean} [cast]
   */
  _swingOf(su, kind, now, windup = 0, signal = null, cast = false) {
    const ue = this.getManifest()?.audio?.sfx?.units?.[su.def];
    const mode = su.skillOn ? su.skillIndex : null;
    const own = Number.isInteger(mode) && !!ue?.modes?.[/** @type {number} */ (mode)]?.cast && !cast;   // (the Default's set: its key 'd')
    // an enemy in another prefab mode (enemyMode): that mode's attack signals
    const em = Number.isInteger(su.emode) && su.emode > 0 ? ue?.em?.[su.emode] : null;
    // 2026-10-11: a summon in a named prefab mode (tokenModeName: 뮤엘시스's 流形 after its copy)
    const tn = !em && su.tmode ? tokenModeName(su, this.units.get(su.tby)) : null;
    const tm = tn ? ue?.tm?.[tn] : null;
    // 2026-11-13, docs/rules/audio.md 「유키 마코토 페르소나 소리」: a mode its form holds (a 傀儡师's <替身>: 结城理's personas,
    // shared/skill-modes.js FORM_HELD_MODES) — its signals, whatever skill runs (the one that switched him ended at once)
    const hm = !em && !tm && typeof su.hform === 'string' && Number.isInteger(su.skillIndex) ? ue?.hm?.[su.skillIndex]?.[su.hform] : null;
    const set = em && Array.isArray(em.cues) ? { cues: em.cues, sel: em.sel, mode: true }
      : tm && Array.isArray(tm.cues) ? { cues: tm.cues, sel: tm.sel, mode: false }
        : hm && Array.isArray(hm.cues) ? { cues: hm.cues, sel: hm.sel, mode: true } : cueSetOf(ue, own ? null : mode, su.skillOn ? su.sub : null);
    if (!set) return null;
    const melee = kind === 'none' || kind == null;
    const ab = cueAbility(set, melee);
    const key = `${em ? `e${su.emode}` : tm ? `t${tn}` : hm ? `h${su.hform}` : set.mode ? `${mode}${su.skillOn && su.sub ? `/${su.sub}` : ''}` : 'd'}:${ab ?? ''}`;
    const mem = ((su.vm ||= new Map()).get(key)) || {};
    su.vm.set(key, mem);
    const k = pickVariant(set.sel, ab, { melee, mem, random: this.random, signal });
    return { set, mode, ab, k, at: now, windup: Number(windup) > 0 ? Number(windup) : 0, n: 0, h: 0 };
  }

  /**
   * 2026-10-10, docs/rules/audio.md 「공격 소리 신호」: the impact of damage unit `au` deals with no attack of its own
   * (a kit's skill damage, an enemy skill's): its running skill's impact sound — the skill prefab's projectile HIT / REACH or
   * its ability's HIT (`kd[skill]`), else its mode's impact; an enemy's from the skill it cast last (3 s). It stands in for a hit
   * that names no sound of its own (the 'dmg' 10th field, `[]` for none — the kits'), at most once per SKILL_HIT_GAP_MS.
   * @param {SoundUnit} au @param {number} now @param {boolean} [fired] what its skill, over by now, fired (SKILL_HIT)
   */
  _skillImpact(au, now, fired = false) {
    if (now - (au.kdAt ?? -Infinity) < SKILL_HIT_GAP_MS) return false;
    const ue = this.getManifest()?.audio?.sfx?.units?.[au.def];
    let c = null;
    if (au.side === 'enemy' || au.walks) {
      // 2026-11-07: a cast with a telegraph (검은 뿔의 루울's 8 s charge) lands past those 3 s: its first damage is still that skill's
      // 2026-12-25: `landed` — its projectile's HIT sounded as it landed; the damage its buff deals later has no bank (凋零骑士)
      const ek = au.eskill;
      if (ek?.landed && now - ek.at <= 3000) return true;
      if (ek && (ek.held || now - ek.at <= 3000)) {
        const cs = (ue?.sk?.[ek.name] || []).filter((/** @type {{ at?: string }} */ x) => x.at === 'd');
        c = cs[0] ?? null;
        // a projectile's REACH sounds with its HIT as it lands (`r`: 杰斯顿's IronSandStorm)
        if (c && now - (au.kdAt ?? -Infinity) >= SKILL_HIT_GAP_MS) for (const x of cs.slice(1)) if (x.r) this._playCue(au.def, x, true);
        if (ek.held) ek.at = now;   // the held cast lands now: its other targets' damage too (W's charges)
      }
      if (ek) ek.held = false;
    } else if ((au.skillOn || fired) && Number.isInteger(au.skillIndex)) {
      const kd = ue?.kd?.[au.skillIndex];
      c = Array.isArray(kd) && kd.length ? kd[0] : null;
      if (!c) {
        const set = cueSetOf(ue, au.skillIndex, au.sub);
        if (set?.mode) c = cuesAt(set, 'd', cueAbility(set, false), null, undefined)[0] ?? null;
      }
    }
    if (!c) return false;
    au.kdAt = now;
    return this._playCue(au.def, c, true);
  }

  /**
   * 2026-12-25, docs/rules/audio.md 「적 소리」 적 스킬 소리의 때: what an enemy skill sounds on its cast's later events — a ranged
   * ability's HIT (`h`) as each shot leaves (fx 'enemyShot', W's 'telegraph' c4: the fx its cast makes name `caster` and
   * `ability`), its projectile's HIT as an arrow lands that blows later (凋零骑士's 'telegraph' blastArrow), a looping ON from the
   * laser's leaving to its end (魂灵残迹's 'laser' / 'laserEnd').
   * @param {unknown} fx @param {FxExtra} ex @param {number} now
   */
  _enemySkillShot(fx, ex, now) {
    const laser = fx === 'laser' || fx === 'laserEnd';
    const leaves = ex?.caster != null && (fx === 'enemyShot' || (fx === 'telegraph' && ex.kind === 'c4'));
    const lands = fx === 'telegraph' && ex?.kind === 'blastArrow';
    if (!laser && !leaves && !lands) return;
    const id = leaves ? ex?.caster : ex?.id;
    const eu = this.units.get(id);
    if (!eu || (eu.side !== 'enemy' && !eu.walks) || !eu.eskill) return;
    const cues = this.getManifest()?.audio?.sfx?.units?.[eu.def]?.sk?.[leaves ? String(ex?.ability).toLowerCase() : eu.eskill.name];
    if (!Array.isArray(cues)) return;
    if (leaves) { for (const c of cues) if (c.h) this._playCue(eu.def, c, true); return; }
    if (lands) {
      for (const c of cues) if (c.at === 'd') this._playCue(eu.def, c, true);
      eu.eskill.landed = true;
      eu.eskill.at = now;
      return;
    }
    const c = cues.find((x) => x.loop && x.at === 'a');
    if (!c) return;
    if (fx === 'laserEnd') { stopSkillLoop(this, `${id}:esk`); return; }
    const f = cueFile(c, this.random);
    if (f) startSkillLoop(this, `${id}:esk`, f.url, groupGain(c.g) * (f.vol > 0 ? f.vol : 1), { fade: 0.2, play: f.pl });
  }

  /**
   * docs/rules/audio.md 「적 소리」 「빈 칸으로 쏘는 공격」: an enemy's normal-attack shots whose kit tells their landing (自制投石机's
   * stones) — each shot's projectile REACH as it lands (fx 'explode' `reach`), whoever it hits (Projectile.OnProjectileReached).
   * (The ON of an attack with no target comes with its 'atk'.)
   * @param {unknown} fx @param {FxExtra} ex @param {number} now
   */
  _tileShot(fx, ex, now) {
    if (fx !== 'explode' || !ex?.reach) return;
    const su = this.units.get(ex?.id);
    const sw = su && (su.sw ?? this._swingOf(su, 'enemy', now));
    if (sw) this._swingCues(su, sw, 'd', null, (c) => !!c.r);
  }

  /**
   * 2026-11-04, docs/rules/audio.md 「스킬 타격음 전수」: a strike whose mode has no impact of its own, cast during skill `sw.mode`,
   * sounds the skill's (`kd`: its projectile's HIT / REACH or its ability's HIT — 斥罪 S1, 鸿雪 S2, 艾雅法拉 S2, 塑心 S1, 妮芙 S2,
   * whose skill can end before the shot lands, so the swing says which skill). Once per target: a strike's second damage
   * instance is the same HIT. Not for a hit that names its own sounds (the 'dmg' 10th field).
   * @param {SoundUnit} au @param {Record<string, any>} sw its swing (_swingOf) @param {unknown} target @param {number} now (any: data read field by field)
   */
  _strikeSkillImpact(au, sw, target, now) {
    if (!sw.set?.mode || !Number.isInteger(sw.mode)) return false;
    const c = this.getManifest()?.audio?.sfx?.units?.[au.def]?.kd?.[sw.mode]?.[0];
    if (!c || (au.kdTarget === target && au.kdTargetAt === now)) return false;
    au.kdTarget = target;
    au.kdTargetAt = now;
    return this._playCue(au.def, c, true);
  }

  /**
   * 2026-11-05, docs/rules/audio.md 「공격 소리 신호」: the START of unit `su`'s `Reload` attack child, if it has one (雪猎: its only bank,
   * p_atk_sncrbwrld). That child is an attack group's, so a swing never picks it (test/audio-cond-group-list.js).
   * @param {SoundUnit} su
   */
  _reloadCue(su) {
    const ue = su ? this.getManifest()?.audio?.sfx?.units?.[su.def] : null;
    const k = ue?.sel?.attack?.sig?.[RELOAD_CHILD];
    const c = k != null ? ue.cues?.find((/** @type {{ at?: string, k?: unknown }} */ x) => x.at === 's' && x.k === k) : null;
    return c ? this._playCue(su.def, c, false) : false;
  }

  /**
   * A unit whose model reports no Spine clip events (spineEvent: no model drawn — the fallback diamond, a crowded low-quality
   * field, a renderer that does not report them; the client always has its model) gets a strike in their place (the event sits in the attack clip, so it
   * sounds near the strike]: during skill k the unit's `Skill_<k>_<n>` events in turn (마운틴 S2 / S3 punches — their mode
   * signals have no bank), otherwise its `Attack_<n>` / `Attact_<n>` ones (파투스's reload).
   * @param {SoundUnit} su
   */
  _spineStrike(su) {
    if (su.spineLive) return;
    const sp = this.getManifest()?.audio?.sfx?.units?.[su.def]?.spine;
    if (!sp || typeof sp !== 'object') return;
    const re = su.skillOn && Number.isInteger(su.skillIndex) ? new RegExp(`^Skill_${su.skillIndex + 1}_\\d+$`) : /^Atta(c|ck)?t?_\d+$/i;
    const names = Object.keys(sp).filter((n) => re.test(n)).sort();
    if (!names.length) return;
    const key = su.skillOn ? `s${su.skillIndex}` : 'd';
    const mem = (su.spineLoop ||= {});
    const i = (mem[key] = ((mem[key] ?? -1) + 1) % names.length);
    this._playCue(su.def, { ...sp[names[i]], at: 'a' }, !!su.skillOn);
  }

  /**
   * 2026-11-28, docs/rules/audio.md 「선발 소리 뱅크 커버리지」 「치료 착탄 뱅크」: a heal that lands from its healer's attack sounds
   * that shot's own HIT / REACH (the swing's 'd' cues, else the skill's kd: Mon3tr's projectile_chr_monstr and _s1, 遥's skill shots,
   * 夜莺 S2's 法术护盾) besides
   * the common ON_MODIFIER_HEAL — the client's Projectile.OnHitTarget sounds ON_PROJECTILE_HIT for every projectile but a
   * graphic-only copy (type 2; a heal shot is NORMAL), and Entity.OnAppliedModifier sounds ON_MODIFIER_HEAL for every heal not
   * flagged continuous. A chain heal's bounce ('chainHeal') sounds the HIT only and the chain sound once per moment, as a
   * damage chain's does. A heal with no heal attack aimed at that ally (a talent's, a skill's own, a regeneration) sounds none.
   * @param {SoundUnit} hu the healer @param {unknown} target the healed unit's id @param {unknown} hid the healer's id @param {number} now
   * @param {unknown} [n] the number of the attack it is of (the 'heal' 8th field)
   */
  _healImpact(hu, target, hid, now, n = undefined) {
    const rec = n != null ? this.attacks.get(n) : null;
    if (this._bounced(target, hid, now)) {
      const sw = rec ? rec.sw : hu.sw;
      if (!sw) return;
      this._swingCues(hu, sw, 'd', sw.h++, (c) => !c.r);
      if (hu.lastChainAt !== now) { hu.lastChainAt = now; this._swingCues(hu, sw, 'c'); }
      return;
    }
    const by = n != null ? (rec?.targets.delete(target) ? rec : null) : landShot(this.aimedHeals, target, hid, now); // one impact per shot
    if (!by) return;
    // as a damage's (the 'dmg' branch): a mode with no impact of its own sounds the skill's projectile (kd — Mon3tr S1's)
    if (by.sw) { if (!this._swingCues(hu, by.sw, 'd', by.sw.h++) && !shotHit(by.sw)) this._strikeSkillImpact(hu, by.sw, target, now); }
    else this.unit(hu.def, 'hit', `h${target}`, undefined, by.mode);
  }

  /**
   * Whether the damage / heal of unit `by` at `target` now is a chain's bounce (chainStruck), taken once.
   * @param {unknown} target @param {unknown} by @param {number} now
   */
  _bounced(target, by, now) {
    const c = this.chainStruck.get(target);
    if (!c || c.at !== now || (c.by != null && c.by !== by)) return false;
    return this.chainStruck.delete(target);
  }

  /**
   * Play the cues at moment `at` of swing `sw` (spell index `sp`).
   * @param {SoundUnit} su @param {Record<string, any>} sw its swing (_swingOf) @param {string} at @param {number | null} [sp] (any: data read field by field)
   * @param {((c: any) => boolean) | null} [keep] (any: read field by field)
   */
  _swingCues(su, sw, at, sp, keep = null) {
    let any = false;
    for (const c of cuesAt(sw.set, at, sw.ab, sw.k, sp)) {
      if (keep && !keep(c)) continue;
      if (c.loop && sw.held) {   // a channel's looping bank: once, until its ON_ABILITY_END (ctrlStop 0.2 s) — fx 'channel' on 0
        if (holdsSkillLoop(/** @type {{ _skillLoops?: Map<string, unknown> }} */ (/** @type {unknown} */ (this)), sw.held)) continue;
        const f = cueFile(c, this.random);
        if (f) startSkillLoop(this, sw.held, f.url, groupGain(c.g) * (f.vol > 0 ? f.vol : 1), { fade: 0.2, play: f.pl });
        any = true;
      } else any = this._playCue(su.def, c, sw.set.mode) || any;
    }
    return any;
  }

  /**
   * A unit's spine-event sound (`sfx.units[def].spine[value]`, battle.ON_SPINE_EVENT_TRIGGER.<id>.<value> — 마운틴 S2 / S3
   * punches, 파투스 reload, 필라에's shield): the renderer calls this when the unit's Spine clip reaches event `event` with
   * string value `value` (render/spine.js onEvent). The client's SpineAnimator._OnEvent sounds only the audio events
   * (OnPlayAudio, OnPlayAudio_1–3: AnimationConsts) and names the signal by the event's string (Spine Event.String, not its
   * name; → _PlayBattleAudio `{0}.{1}`; an empty string sounds nothing). `event` null = the unit's model is up and reports
   * its events from now on (no strike stand-in, _spineStrike). Returns whether one played.
   * @param {unknown} unitId @param {string | null} event @param {string | null} [value]
   */
  spineEvent(unitId, event, value = null) {
    try {
      const su = this.units.get(unitId);
      if (!su) return false;
      su.spineLive = true;
      if (typeof event !== 'string' || !SPINE_AUDIO_EVENT.test(event) || typeof value !== 'string' || !value) return false;
      const c = this.getManifest()?.audio?.sfx?.units?.[su.def]?.spine?.[value];
      return c ? this._playCue(su.def, { ...c, at: 'a' }, !!su.skillOn) : false;
    } catch { return false; }
  }

  /**
   * 2026-10-23, docs/rules/audio.md 「적 소리」: the skill of an ally built from an enemy record (`su.erec`, shared/skill-modes.js —
   * 炎佑's 祛恶之焰 = its Skill_2) sounds that enemy ability's banks (sfx.units[id].sk): START as it starts, the looping ON
   * (`loop`) held while it runs and cut as it ends — its ON_ABILITY_END bank is only a ctrlStop of that loop (0.2 s fade).
   * 2026-11-11: a walking ally's 'skill' names its ability (`ability`: 谢拉格's giant's Skills/Attract → `attract`).
   * @param {unknown} id @param {SoundUnit} su @param {any} ue sfx.units[su.def] @param {boolean} on @param {number} now (any: data read field by field)
   * @param {string | null} [ability]
   */
  _enemyRecordSkill(id, su, ue, on, now, ability = null) {
    const key = `${id}:esk`;
    if (!on) { stopSkillLoop(this, key); su.eskill = null; return; }
    const name = /** @type {string} */ (String(ability ?? su.erec?.skill ?? '').split('/').pop()).toLowerCase();
    if (!name) return;
    const cues = ue?.sk?.[name];
    if (!Array.isArray(cues)) return;
    for (const c of cues) {
      if (c.at === 'd') continue;
      if (!c.loop) { this._playCue(su.def, c, true); continue; }
      const f = cueFile(c, this.random);
      if (f) startSkillLoop(this, key, f.url, groupGain(c.g) * (f.vol > 0 ? f.vol : 1), { fade: 0.2, play: f.pl });
    }
    su.eskill = { name, at: now };
  }

  /**
   * docs/rules/audio.md 「적 소리」: the renderer saw enemy `unitId` (model `defId`) switch to prefab mode `modeIndex` (the
   * `_modes` order of its prefab, from `prevModeIndex`; render/fxgame.js — IMPL contract 「적 모드 전환」). Its attacks sound
   * that mode's signals from now on (`sfx.units[def].em[mode]`, mode 0 = its Default cues). The client's switch
   * (`Unit.SwitchMode` → InactiveMode / ActivateMode) sounds nothing of its own: the change clip's spine events
   * (spineEvent) and the mode's abilities do. Returns whether the unit's attack sounds changed.
   * @param {unknown} unitId @param {string} defId @param {number} modeIndex @param {number} prevModeIndex
   */
  enemyMode(unitId, defId, modeIndex, prevModeIndex) {
    try {
      const su = this.units.get(unitId);
      if (!su || (su.side !== 'enemy' && !su.walks) || !Number.isInteger(modeIndex) || modeIndex < 0) return false;
      if (typeof defId === 'string' && defId && su.def !== defId && su.defId !== defId) return false;
      const prev = Number.isInteger(su.emode) ? su.emode : Number.isInteger(prevModeIndex) ? prevModeIndex : 0;
      su.emode = modeIndex;
      if (prev === modeIndex) return false;
      su.sw = null; su.vm = null; // a new mode run: its groups start over (a conditional group's first attack)
      const em = this.getManifest()?.audio?.sfx?.units?.[su.def]?.em;
      return !!(em?.[modeIndex] || em?.[prev]);
    } catch { return false; }
  }

  // ---- operator battle voice ----------------------------------------------------------------------------------

  /**
   * Play an operator's battle line (`audio.voice[charId][slot]`; a slot with several lines draws one at random).
   * Only in battle: every caller is a running battle's own event stream or its settlement (user request — the 休整期
   * is silent). The line must pass VoiceGate: one at a time, a global gap, a per-unit cooldown, higher priority wins.
   * @param {string} charId e.g. 'char_263_skadi'
   * @param {string} slot 'start' | 'faceEnemy' | 'select' | 'place' | 'skill1'–'skill4' | 'squad' | 'squadFirst' |
   *   'resultFour' | 'resultThree' | 'resultTwo' | 'resultLose' | 'gacha' (the voice table's slots, voicePolicy.js picks some)
   * @param {{ unitKey?: string|number|null, volume?: number, type?: string }} [o] `unitKey` = the cooldown key (a battle
   *   unit id); `type`: the official line type the gate's cooldown runs by (voicePolicy.js OfficialVoiceGate)
   * @returns {boolean} whether such a line exists and started
   */
  voice(charId, slot, o = {}) {
    try {
      if (!this.ctx || !this.voiceGain || this.volumes.muted || this.volumes.voice <= 0) return false;
      if (typeof charId !== 'string' || typeof slot !== 'string') return false;
      // local patch: the dub the player picked (public/js/voice.js voiceTable: audio.voice Korean / audio.voiceJp, null = off)
      const table = this.voiceTable ? this.voiceTable() : this.getManifest()?.audio?.voice;
      const line = table?.[charId]?.[slot];
      const url = Array.isArray(line) ? line[Math.floor(Math.random() * line.length)] : line;
      if (typeof url !== 'string' || !url) return false;
      const now = typeof performance !== 'undefined' ? performance.now() : Date.now();
      // local patch: `o.type` = the official voice type for voicePolicy.js's gate (upstream's ignores it)
      const verdict = this.voiceGate.request(slot, o.unitKey ?? null, now, o.type);
      if (verdict === 'drop') return false;
      if (verdict === 'preempt') this._stopVoice();
      this.voiceGate.start(slot, o.unitKey ?? null, now, o.type);
      const token = ++this.voiceToken;
      this._playVoice(url, token, o.volume);
      return true;
    } catch (err) { this._warn('voice', err); return false; }
  }

  /** Fetch/decode and start one voice line through the voice channel. @param {string} url @param {number} token @param {number} [volume] */
  _playVoice(url, token, volume) {
    // `token` is the line's own `voiceToken`. Every deferred step below — the decode, a failed fetch, `onended` and the
    // safety timer — can land AFTER this line was taken over or stopped: `voiceToken` has moved on and the channel then
    // belongs to the line that replaced it. So each step re-checks its token and, when it is stale, touches NOTHING:
    // `_stopVoice` (takeover / stop) and `setFieldUnits` released the gate themselves. An unconditional release here let
    // a stale callback free the channel the NEW line had just taken, and the next line walked in on top of it (review
    // on #73).
    this._buffer(url).then((buf) => {
      if (token !== this.voiceToken) return;   // taken over / stopped while it decoded: not ours to release
      if (!buf || !this.ctx || !this.voiceGain) { this.voiceGate.release(); return; }
      try {
        const src = this.ctx.createBufferSource();
        src.buffer = buf;
        const gain = this.ctx.createGain();
        gain.gain.value = Math.max(0, Math.min(1.5, Number.isFinite(volume) ? /** @type {number} */ (volume) : 1));
        src.connect(gain); gain.connect(this.voiceGain);
        const node = { src, gain, url, token };
        let done = false;
        const end = () => {
          if (done) return;
          done = true;
          // this line's own end (natural, or the safety timer): only the line that still owns the channel may free it.
          // A stale end is the takeover's leftovers — `_stopVoice` already faded it out and released the gate.
          if (token === this.voiceToken) {
            if (this.voiceNode === node) this.voiceNode = null;
            this.voiceGate.release();
          }
          try { gain.disconnect(); } catch { /* ignore */ }
        };
        src.onended = end;
        setTimeout(end, (buf.duration + 0.3) * 1000); // safety if onended never fires
        src.start();
        this.voiceNode = node;
        this.voiceGate.lineLength?.(buf.duration * 1000); // 2026-10-10: its type's cooldown runs from its end (voicePolicy.js)
      } catch (err) {
        this._warn('voice-play', err);
        if (token === this.voiceToken) this.voiceGate.release();
      }
    }, () => { if (token === this.voiceToken) this.voiceGate.release(); });
  }

  /**
   * A UI theme's effect voice (ui/themeVoice.js; docs/rules/audio.md 「테마 효과 음성」): the bank
   * battle.ON_AC_SKIN_SE.<theme>.<clip> of audio_data.json — mixer group Voice (the 干员语音 volume), volume and pitch 1,
   * no delay, no cap. It is no battle voice type, so it bypasses VoiceGate and leaves an operator's line on air alone.
   * @param {string} url @returns {boolean} whether it started (muted or the voice volume at 0: silent)
   */
  themeVoice(url) {
    try {
      if (!this.ctx || !this.voiceGain || this.volumes.muted || this.volumes.voice <= 0 || typeof url !== 'string' || !url) return false;
      this._buffer(url).then((buf) => {
        if (!buf || !this.ctx || !this.voiceGain) return;
        try {
          const src = this.ctx.createBufferSource();
          src.buffer = buf;
          src.connect(this.voiceGain);
          src.onended = () => { try { src.disconnect(); } catch { /* ignore */ } };
          src.start();
        } catch (err) { this._warn('theme-voice', err); }
      }, () => {});
      return true;
    } catch (err) { this._warn('theme-voice', err); return false; }
  }

  /** Fade the line on air out (a higher priority line is taking the channel over). */
  _stopVoice() {
    const cur = this.voiceNode;
    this.voiceNode = null;
    this.voiceToken += 1;              // a line still decoding must not start afterwards
    this.voiceGate.release();
    if (!cur || !this.ctx) return;
    try {
      const t = this.ctx.currentTime;
      cur.gain.gain.cancelScheduledValues(t);
      cur.gain.gain.setValueAtTime(cur.gain.gain.value, t);
      cur.gain.gain.linearRampToValueAtTime(0, t + VOICE_XFADE_S);
      cur.src.stop(t + VOICE_XFADE_S + 0.02);
    } catch { /* ignore */ }
  }

  // ---- battle events ------------------------------------------------------------------------------------------

  /**
   * (Re)arm the battle start's line `ms` from now (audio.js deploy: one PREBUILT_INTERVAL after the opening's last deploy +
   * OPENING_SLACK_MS): when no further opening deploy came by then, the opening is over and voicePolicy.battleStart picks
   * one of its own operators to say 部署.
   * @param {number} ms
   */
  _armBattleStartLine(ms) {
    const op = this._opening;
    if (!op || this.startVoiceDone) return;
    if (op.pending) { clearTimeout(op.pending); this._openingTimers?.delete(op.pending); }
    const timer = setTimeout(() => {
      this._openingTimers?.delete(timer);
      if (this._opening !== op) return;
      op.pending = null; op.over = true;
      this.startVoiceDone = true;
      const ops = /** @type {unknown[]} */ (op.ids).map((id) => ({ id, u: this.units.get(id) }))
        .filter(({ u: o }) => o && o.side !== 'enemy' && o.kind !== 'token' && o.kind !== 'device' && unitSoundClass(o) === 'char')
        .map(({ id, u: o }) => ({ id, def: o.def, ownerId: o.ownerId }));
      const t = typeof performance !== 'undefined' ? performance.now() : Date.now();
      for (const l of this.voicePolicy?.battleStart(t, ops) || []) this.voice(l.def, l.slot, { unitKey: l.id, type: l.type });
    }, ms);
    op.pending = timer;
    (this._openingTimers ||= new Set()).add(timer);
  }

  /** The battle is over or left: the battle start's line still waiting for the opening's end (_armBattleStartLine) is dropped. */
  stopOpeningLine() {
    for (const timer of this._openingTimers || []) clearTimeout(timer);
    this._openingTimers?.clear();
    if (this._opening) { this._opening.pending = null; this._opening.over = true; }
  }

  /** Reset the unit map for a new field (m.field.units = UnitInfo[]). @param {unknown} units */
  setFieldUnits(units) {
    this.stopBondCue(); // upstream #482: no layer-up cue carries into a new field
    this.units.clear();
    this._shellFalls?.clear();
    this.attacks.clear();
    this.aimedAttacks.clear();
    this.chainStruck.clear();
    this.aimedHeals.clear();
    this.consumed.clear();
    // a new field is a new battle: the first operator deployed says 行动出发 again and no cooldown carries over
    this.startVoiceDone = false;
    this.stopOpeningLine();
    /** @type {{ at: number, n?: number, ids?: unknown[], over: boolean, pending?: ReturnType<typeof setTimeout> | null } | null} */
    this._opening = null; // a new field's opening deployment (OPENING_SLACK_MS); none of the last one's pending line
    try { this.voiceGate.reset(); this._stopVoice(); this.voicePolicy?.reset(); } catch { /* ignore */ } // local patch: voicePolicy
    stopSkillLoops(this); // local patch: no skill loop carries into a new field
    /** @type {Map<unknown, unknown[][]> | null} */
    this._skillEarly = null; // local patch: nor a skill event held for its unit's spawn
    this._skillSeen = new Set(); // 2026-11-05: the units whose skill state its events said since this field (syncRunningSkills)
    this._skillsUnsynced = true;
    const hadEnemy = !!this._enemies?.size; // 2026-10-10: the new field's enemies (noEnemyMs)
    this._enemies = new Set();
    for (const u of Array.isArray(units) ? units : []) this._track(u);
    if (hadEnemy && !this._enemies.size) this._noEnemySince = typeof performance !== 'undefined' ? performance.now() : Date.now();
  }

  /**
   * 2026-11-05, docs/rules/audio.md 「스킬 타격음 전수」: a field entered late (watching another field, a reconnect, a tab brought back)
   * replays no 'skill' event, so a skill that runs already would sound its unit's normal attack until it ends. `early`: the events
   * buffered before the entry; the last of each unit's says whether its skill runs. Silent: that start sounded for nobody here, only
   * a looping bank is picked up.
   * @param {unknown} early
   */
  resumeSkills(early) {
    const on = new Map();
    for (const e of Array.isArray(early) ? early : []) {
      if (!Array.isArray(e)) continue;
      if (e[0] === 'skill') on.set(e[1], !!e[2]);
      else if (e[0] === 'die') on.set(e[1], false);
    }
    for (const [id, running] of on) {
      this._skillSeen?.add(id);
      if (running) this._resumeSkill(id);
    }
  }

  /**
   * 2026-11-05: the same from a field's first snapshot (`units`: its tuples), for the skills cast before the buffer began. UF.SKILL
   * leaves out passives, which sound the same either way (test/audio-late-entry.test.js). Once per field: later, the events say it,
   * and right after an 'off' the flag can still be set.
   * @param {unknown} units
   */
  syncRunningSkills(units) {
    if (!this._skillsUnsynced || !Array.isArray(units)) return;
    this._skillsUnsynced = false;
    for (const t of units) if (Array.isArray(t) && ((t[7] | 0) & UF.SKILL) && !this._skillSeen?.has(t[0])) this._resumeSkill(t[0]);
  }

  /** @param {unknown} id */
  _resumeSkill(id) {
    const su = this.units.get(id);
    if (!su || su.side === 'enemy' || su.skillOn) return;
    su.skillOn = true;
    const loop = skillLoopOf(this.getManifest()?.audio?.sfx?.units?.[su.def], su.skillIndex);
    if (loop) startSkillLoop(this, id, loop.url, loopGain(loop), { play: loop.pl });
  }

  /** 2026-10-10: an enemy is on the field. @param {unknown} id */
  _enemyIn(id) { (this._enemies ||= new Set()).add(id); }

  /** 2026-10-10: an enemy left the field (killed / leaked) at `now`. @param {unknown} id @param {number} now */
  _enemyOut(id, now) { if (this._enemies?.delete(id) && !this._enemies.size) this._noEnemySince = now; }

  /**
   * 2026-10-10: how long (ms) no enemy has been on the field (the client's BattleController.timeDeltaNoEnemy,
   * the 行动开始 condition — voice.js voiceForRoutePreview); Infinity before any.
   */
  noEnemyMs(now = typeof performance !== 'undefined' ? performance.now() : Date.now()) {
    return this._enemies?.size ? 0 : now - (this._noEnemySince ?? -Infinity);
  }

  /** @param {Record<string, any> | null | undefined} u UnitInfo (any: data read field by field) */
  _track(u) {
    if (!u || typeof u !== 'object' || u.id == null) return;
    // UnitInfo.spine is the model id (charId / tokenId / enemyId) — the key of sfx.units; kind/defId pick the
    // official class sounds (operator vs summon vs device)
    const prev = this.units.get(u.id);
    // 2026-10-23: an ally from an enemy record attacks in its one prefab mode (炎佑: mode 2, the only attack with banks)
    const rec = u.side !== 'enemy' ? enemyRecordMode(u.defId) : null;
    this.units.set(u.id, { def: u.spine || u.defId, defId: u.defId ?? null, kind: u.kind ?? null, side: u.side, boss: !!u.boss,
      skillIndex: Number.isInteger(u.skillIndex) ? u.skillIndex : null, ownerId: u.ownerId ?? null, // ownerId (the battle start's own pieces)
      emode: rec ? rec.mode : undefined, erec: rec,
      // 2026-11-11: a walking ally built from an enemy record (UnitInfo `walks`: 规程's 莱塔尼亚 summons, 谢拉格's giant) sounds
      // as that enemy — its prefab mode (enemyMode), its abilities' banks (_enemyRecordSkill, _skillImpact)
      walks: !!u.walks,
      // 2026-11-13: a 傀儡师's form (UnitInfo `form`: 'doll' / 结城理's 'orpheus'), whose held mode its attacks sound (sfx.units[id].hm)
      hform: typeof u.form === 'string' ? u.form : null,
      spineLive: !!prev?.spineLive && prev.def === (u.spine || u.defId) }); // its model still reports its clip events (spineEvent)
    if (u.side === 'enemy') this._enemyIn(u.id); // 2026-10-10: the time without an enemy (noEnemyMs)
  }

  /**
   * Play a resolved battle sound for a unit event, limited like unit sounds.
   * @param {string} url @param {string} bank @param {number} [volume] @param {unknown} [play] its own bank values (sitePlayOf)
   */
  _playUnitUrl(url, bank, volume = 0.8, play = null) {
    if (typeof url === 'string') this._play(url, { volume, limited: true, bank, play }); // `bank` (was a unit key)
  }

  /**
   * local patch (maintainer report 2026-10-07): the deploy sound of an allied unit — its own ON_UNIT_BORN sound
   * (望 b_char_stwctpbn, 余 p_skill_frbytrtn_bn …), else b_char_set / b_char_tokenset (deploySfxUrl) — through the
   * official mix. A battle 'deploy' and a prep drop-in (screens/game.js 'pieceDeploy') both come here.
   * @param {{ def?: string, defId?: string|null, kind?: string|null, side?: string }} u tracked unit (`def` = model id)
   * @param {number|string} [_key] the battle unit id / prep piece uid (unused since 2026-10-10: the sound's bank is the model's)
   * @returns {boolean} whether a sound was started
   */
  playDeploySfx(u, _key) {
    const clip = this._bornClip(u);
    const m = this.getManifest();
    // docs/rules/audio.md 「더빙 효과음」: the chosen dub's copy of its deploy sound (浊心斯卡蒂: with her 部署 line)
    const dub = u?.side === 'enemy' ? null : unitDub(m?.audio?.sfx?.units?.[/** @type {string} */ (u?.def)], 'born', null, this.voiceLang?.(), this.random);
    const url = dub ?? deploySfxUrl(m, u);
    if (!url) return clip;
    const own = !!dub || url === m?.audio?.sfx?.units?.[/** @type {string} */ (u.def)]?.born;
    const mix = own ? m.audio.sfx.units[/** @type {string} */ (u.def)].mix?.born : null;
    if (!unitSoundPlays(mix, this.random())) return clip;
    // local patch: the official mix (audioOfficial.js) instead of unitGain(0.8, mix) / 0.5
    // 2026-11-28: its own bank's values where the file table holds another bank's (b_char_tokenset: MAGIC's 손에 놓기 first, cap 1)
    const play = dub ? null : own ? m.audio.sfx.units[/** @type {string} */ (u.def)].pl?.born : battleSitePlay(m, url);
    this._playUnitUrl(url, own ? bankKey(dub ? null : m.audio.sfx.units[/** @type {string} */ (u.def)].bk?.born, `${u.def}:born`) : `b:born:${unitSoundClass(u)}`, own ? officialGain(/** @type {string} */ (u.def), 'born', m.audio.sfx.units[/** @type {string} */ (u.def)], mix) : battleGain('deploy'), play); // the bank
    return true;
  }

  /**
   * The sound the model's Born clip carries (sfx.units[def].bornK, a sfx.kit key: tools/assets/plan.mjs bornClipKey), beside
   * the unit's ON_UNIT_BORN or alone where that is silent (안젤리나 더 멜로우 위시). The client's prep pieces play the clip too
   * (AutoChessDummyManager._OnCharacterPlaced → Character.PlayBornAnimationAndEffect). Returns whether it has one.
   * @param {{ def?: unknown, side?: string } | null | undefined} u
   */
  _bornClip(u) {
    if (!u || u.side === 'enemy') return false;
    return this._kitSound(this.getManifest()?.audio?.sfx?.units?.[/** @type {string} */ (u.def)]?.bornK ?? null);
  }

  /**
   * local patch (maintainer report 2026-10-07): an own prep piece dropped in (bought, a reward, moved onto the board or
   * back to the bench — render/app.js prepDeployed): its deploy sound. `unit` is the view's piece info.
   * An item arriving in the hand / 装备区 sounds as the client's AutoChessDummyManager._PlayAudioWhenCharacterPlaced has it
   * (docs/rules/audio.md 「배치 효과음」): MAGIC (神秘顾客 / 画卷 / 教鞭) ON_ACT1AUTOCHESS_MAGIC_PLACE_HAND (sfx.ui.buy, the
   * bank tools/assets/audio.mjs UI_SFX.buy names), any other type ON_UNIT_BORN of its dummy — a token dummy, so its own
   * bank when it has one, else `.token` (b_char_tokenset). A golden (进阶) EQUIP — an item merge's or a 规程 组合's result, or
   * one gained golden — first sounds ON_ACT1AUTOCHESS_EQUIP_BONUS (sfx.ui.itemMerge): the client's
   * ChessMapInfo._OnSelfGainedNewChess plays it for every new golden equip instance of the own map in the prep.
   * `queued`: the state brought a later piece of the same item type — the client's _PlayAudioWhenCharacterPlaced skips
   * the placement sound while its create queue holds one (render/promote.js placementSoundsOf); EQUIP_BONUS stays.
   * @param {{ kind?: string, defId?: string, spine?: string|null, trapId?: string|null, itemType?: string|null, golden?: boolean }} unit
   * @param {number|string} uid
   * @param {boolean} [queued]
   */
  prepDeploy(unit, uid, queued = false) {
    try {
      if (!this.ctx || !unit) return;
      if (unit.kind === 'item') {
        if (unit.golden && unit.itemType === 'EQUIP') this.sfx('itemMerge');
        if (queued) return;
        if (unit.itemType === 'MAGIC') this._play(this.getManifest()?.audio?.sfx?.ui?.buy, { volume: groupGain('Battle_UI_Important'), limited: true, bank: 'b:magicHand', play: this.getManifest()?.audio?.sfx?.pl?.ui?.buy });
        // 2026-11-28: 规程 sounds it as an operator piece (b_char_set — an official recording, docs/rules/audio.md 「배치 효과음」)
        else if (typeof (unit.trapId || unit.defId) === 'string') this.playDeploySfx({ def: unit.trapId || unit.defId, defId: unit.trapId || unit.defId, kind: CHAR_ITEM_SEASONS.has(this.season ?? '') ? 'char' : 'token', side: 'ally' }, `prep:${uid}`);
        return;
      }
      const def = unit.spine || unit.defId;
      if (typeof def !== 'string') return;
      if (queued) { this._bornClip({ def }); return; }   // the skip is ON_UNIT_BORN's: every piece still plays its Born clip
      const now = typeof performance !== 'undefined' ? performance.now() : Date.now();
      if (this.playDeploySfx({ def, defId: unit.defId ?? null, kind: unit.kind === 'token' ? 'token' : 'char', side: 'ally' }, `prep:${uid}`)) {
        (this._prepDeployAt ||= new Map()).set(def, now);
        if (this._prepDeployAt.size > 40) this._prepDeployAt.delete(this._prepDeployAt.keys().next().value);
      }
    } catch (err) { this._warn('prep-deploy', err); }
  }

  /** local patch (maintainer report): replay the 'skill' events held for unit `id` until its spawn / deploy. @param {unknown} id */
  _flushSkillEarly(id) {
    const held = this._skillEarly?.get(id);
    this._skillEarly?.delete(id);
    if (held?.length) this.handleBattleEvents(held);
  }

  /**
   * The file one play of sfx.kit key `k` sounds (null without one), docs/rules/audio.md 「키트 소리 키의 여러 파일·볼륨」: a bank
   * of several files draws one by weight on every play (sfx.kitOr — SoundFXBank._GenerateWeightedRandomSound, cueFile), with
   * that file's own volume and bank values; else `sfx.kit[k]`, its volume (sfx.kitVol) and its place's bank values (sfx.pl.kit).
   * `gain`: the key's mixer group (sfx.kitGrp, else `grp`) × that volume.
   * @param {any} sfx manifest audio.sfx (any: data read field by field) @param {string} k @param {string} grp
   * @returns {{ url: string, gain: number, play: unknown } | null}
   */
  _kitFile(sfx, k, grp) {
    const url = sfx?.kit?.[k];
    if (typeof url !== 'string') return null;
    const or = sfx.kitOr?.[k];
    const f = Array.isArray(or) ? cueFile({ or }, this.random) : null;
    const g = groupGain(sfx.kitGrp?.[k] ?? grp);
    if (f) return { url: f.url, gain: g * f.vol, play: f.pl ?? null };
    const v = Number(sfx.kitVol?.[k]);
    return { url, gain: g * (Number.isFinite(v) && v >= 0 ? v : 1), play: sfx.pl?.kit?.[k] };
  }

  /**
   * Play sfx.kit key `hk` (null = nothing) — its mixer group (sfx.kitGrp), its bank's popOldest (sfx.kitLimit), one bank per key;
   * the file and its volume by _kitFile. Returns whether the key has a sound.
   * @param {string | null} hk @param {number | null} [delay] @param {Array<() => void> | null} [held]
   */
  _kitSound(hk, delay = null, held = null) {
    const sfx = hk ? this.getManifest()?.audio?.sfx : null;
    const f = hk ? this._kitFile(sfx, hk, 'Battle_P_SImp') : null;
    if (!f) return false;
    const p = sfx.kitP?.[/** @type {string} */ (hk)];
    if (p != null && !unitSoundPlays({ p }, this.random())) return true;   // (its bank's empty entry was drawn)
    // 2026-11-28: its own bank's values where the file table holds another bank's (sfx.pl.kit: 포로 풀림 liberty:force, cap 2)
    const cancel = this._play(f.url, { volume: f.gain, limited: true, bank: `kit:${hk}`, pop: sfx.kitLimit?.[/** @type {string} */ (hk)] ?? null, delay, play: f.play });
    if (held && cancel) held.push(cancel); // `held`: the caller's list of sounds it may cancel before they start
    return true;
  }

  /**
   * 2026-11-11: 假想敌：茧 (隐秘核心)'s 悲惨之雨 on a field (sim fx 'zone' acspiderRain { field, id, dur }) — its tile listeners'
   * end sound (`_effectSettings` endAudioSignal acid_rain; bank ON_CUSTOM_TRIGGER.acid_rain, one at a time and no pop) as the
   * rain ends: `dur` after it, at once when the 茧 dies or a new rain on that field takes its place (render/fxgame.js
   * acRainFx ends the floor at the same moments). [추정·엔진: the delay in game seconds, as 克莱门莎's falls]
   * @param {{ field?: string, id?: unknown, dur?: number }} o
   */
  _acidRain(o) {
    const field = o.field ?? '-';
    this._acidRainCut((r, f) => f === field);
    /** @type {Array<() => void>} */
    const held = [];
    const dur = Math.max(0, Number(o.dur) || 0);
    if (!this._kitSound('acspider:rainend', dur, held)) return;
    (this._acidRains ||= new Map()).set(field, { by: o.id ?? null, held, until: (this.ctx?.currentTime ?? 0) + dur });
  }

  /**
   * 2026-11-12, docs/rules/audio.md 「규정 새 적 소리 — 셋째」: the sounds that need what a unit did before — 暴走食人花 back from
   * digesting (its 'phase' with no form after its `eat` one: enemy_trwlpl_s ON_BUFF_FINISH → enemy_trwlpl_eat_complete;
   * `su.digesting` also says whether a kill is the vomit — 'die'). (机械师 S3's charge landing: the kit's `k`, op-mcnist.js.)
   * @param {string} fx @param {FxExtra} ex @param {UnitOf} unitOf
   */
  _seasonState(fx, ex, unitOf) {
    if (!ex || typeof ex !== 'object') return;
    if (fx === 'phase' && ex.id != null) {
      const u = unitOf(ex.id);
      if (!u || !TRWLPL.test(u.def || '')) return;
      if (ex.form === 'eat') u.digesting = true;
      else if (ex.form == null && u.digesting) { u.digesting = false; this._kitSound('trwlpl:digested'); }
    }
  }

  /**
   * The rains `pick` chooses that have not ended yet end now: their end sound at once instead of when due.
   * @param {(r: { by: unknown, held: Array<() => void>, until: number }, field: string) => boolean} pick
   */
  _acidRainCut(pick) {
    if (!this._acidRains) return;
    for (const [f, r] of this._acidRains) {
      if (!pick(r, f)) continue;
      this._acidRains.delete(f);
      if ((this.ctx?.currentTime ?? 0) >= r.until) continue;   // already sounded
      for (const cancel of r.held) cancel();
      this._kitSound('acspider:rainend');
    }
  }

  /**
   * 2026-11-03: sfx.kit key `hk` `n` times at once, at most its bank's own limit (sfx.kitLimit, else 2).
   * @param {string | null} hk @param {number} n
   */
  _kitSounds(hk, n) {
    const max = this.getManifest()?.audio?.sfx?.kitLimit?.[/** @type {string} */ (hk)]?.max ?? 2;
    for (let i = 0; i < Math.min(n, max); i++) if (!this._kitSound(hk)) break;
  }

  /**
   * A kit event's held sound (`khold` = [sfx.kit key, game seconds until it starts, the fade its cut takes], docs/rules/audio.md
   * 「키트가 사건에 싣는 소리 키」): one per unit, cut by the unit's next form switch or its death (stopUnitLoops).
   * @param {unknown} id @param {unknown} hold
   */
  _formHold(id, hold) {
    stopSkillLoop(this, `${id}:doll`);
    if (!Array.isArray(hold)) return;
    const [key, wait, fade] = hold;
    const h = this._kitFile(this.getManifest()?.audio?.sfx, key, 'Battle_Skill_Important');
    if (h) startSkillLoop(this, `${id}:doll`, h.url, h.gain, { loop: false, fade, play: h.play, delay: Math.max(0, Number(wait) || 0) / this.gameSpeed() });
  }

  /**
   * React to `b.ev` tuples (DESIGN §8.2).
   * @param {any[]} ev (any: data read field by field)
   */
  handleBattleEvents(ev) {
    if (!this.ctx || !Array.isArray(ev)) return;
    try {
      const now = typeof performance !== 'undefined' ? performance.now() : Date.now();
      for (const e of ev) {
        if (!Array.isArray(e)) continue;
        const kind = e[0];
        if (kind === 'spawn') {
          // 2026-11-04, docs/rules/audio.md 「스킬 타격음 전수」: the opening's units are already tracked (field.units), so a skill that
          // starts on deployment arrives first and this 'spawn' must not forget it (宴 S2, 予愿安洁莉娜 S1 sounded their normal attack)
          const was = this.units.get(e[1]?.id);
          const started = was?.skillOn && ev.some((x) => Array.isArray(x) && x[0] === 'skill' && x[1] === e[1]?.id && x[2]);
          this._track(e[1]);
          if (started) this.units.get(e[1].id).skillOn = true;
          // 2026-11-11: 假想敌：鳍 (隐秘核心)'s storm talent starts as it comes (aceel[thurder-trigger] audioSignal Aceel_ThurderEnv)
          if (e[1]?.defId === ACEEL_STORM) this._kitSound('aceel:thunder');
          if (e[1]?.defId === DSSHELL) this._kitSound('dsshell:born');   // 2026-11-12: ON_UNIT_BORN.trap_156_dsshell
          // local patch (maintainer report): a skill that starts on deployment (缄默德克萨斯 S1–S3, Skill.reset activateOnDeploy)
          // sends its 'skill' before the unit's 'spawn' — held until then; with a 'deploy' in this batch, until that sounds
          const id = e[1]?.id;
          if (this._skillEarly?.has(id) && !ev.some((x) => Array.isArray(x) && x[0] === 'deploy' && x[1] === id)) this._flushSkillEarly(id);
          continue;
        }
        if (OPENING_ENDS.has(kind)) { if (this._opening) this._opening.over = true; else this._opening = { at: -Infinity, n: 0, over: true }; }
        if (kind === 'skill' && !this.units.has(e[1])) { // local patch: before its unit's spawn (see 'spawn')
          if (e[1] != null) { const m = (this._skillEarly ||= new Map()); m.set(e[1], [...(m.get(e[1]) || []), e]); }
          continue;
        }
        if (kind === 'skill') { // local patch: the running skill (its mode sounds, audioOfficial.js)
          this._skillSeen?.add(e[1]);
          const su = this.units.get(e[1]);
          if (su) {
            su.skillOn = !!e[2];
            su.skillAt = now;
            su.sw = null; su.vm = null; // 2026-10-10: a new mode run — its groups start over (a conditional group's first attack)
            su.sub = null; // 2026-10-29: a mode it switched to on the way ends with the skill run (SKILL_SUB_MODES)
            const ue = this.getManifest()?.audio?.sfx?.units?.[su.def];
            if (su.erec) this._enemyRecordSkill(e[1], su, ue, !!e[2], now);
            else if (su.walks) this._enemyRecordSkill(e[1], su, ue, !!e[2], now, typeof e[3] === 'string' ? e[3] : null);
            const loop = skillLoopOf(ue, su.skillIndex); // its looping bank (music, field)
            if (loop && e[2]) startSkillLoop(this, e[1], loop.url, loopGain(loop), { play: loop.pl });
            else if (!e[2]) stopSkillLoop(this, e[1]);
            // 2026-11-12, docs/rules/audio.md 「스킬 효과음」: a cast with a begin clip casts its skill ability once the clip has
            // played (`begin`, skill-mode-sfx.mjs skillBeginLeads) — the ability's START waits it, and a cast lost meanwhile
            // (the sim's 'skill' off before the start) never sounds it
            for (const cancel of su.beginHeld ?? []) cancel();
            su.beginHeld = null;
            const lead = e[2] ? skillBeginOf(ue, su.skillIndex) : 0;
            /** @type {Array<() => void> | null} */
            const held = lead > 0 ? (su.beginHeld = []) : null;
            // local patch (maintainer report): its extra one-shots (耀骑士临光 S3, 塑心 S3's melody — held ones cut at its end)
            if (e[2]) {
              skillExtrasOf(ue, su.skillIndex).forEach((x, k) => {
                const gain = loopGain(x);
                if (Number.isFinite(x.stop)) startSkillLoop(this, `${e[1]}:x${k}`, x.url, gain, { loop: false, fade: x.stop, play: x.pl });
                else {
                  const cancel = this._play(x.url, { volume: gain, limited: true, bank: bankKey(x.b, `${su.def}:x${su.skillIndex}:${k}`), delay: lead > 0 ? lead : null, play: x.pl });
                  if (held && cancel) held.push(cancel);
                }
              });
            } else skillExtrasOf(ue, su.skillIndex).forEach((x, k) => stopSkillLoop(this, `${e[1]}:x${k}`));
            // 2026-10-29, docs/rules/audio.md 「스킬 시전 능력 소리」: its skill ability's own START / ON / HIT (the sim's
            // [strike, end] in e[4], which counts the begin clip; its START waits the clip too — `lead`)
            if (e[2]) for (const { cue, after } of castCuesOf(ue, su.skillIndex, e[4], lead)) this._playCue(su.def, cue, true, after, cue.at === 's' ? held : null);
            // modes[i].deferStart: a fallback start sound — it plays only for a skill that ended without an attack (its
            // attacks sound the skill's own attack sound, as the official ability signals do)
            if (!e[2] && su.startHeld) this.unit(su.def, 'skill', e[1], su.skillIndex ?? undefined);
            su.startHeld = false;
            // 2026-10-10, docs/rules/audio.md 「스킬 종료음」: its ON_SKILL_FINISH / ON_ABILITY_END bank as it ends
            // (2026-10-29: `mode` = the START of the mode its end switches to — 蒂比's landing, 蕾缪安 S3's closing call — which
            // a unit leaving the field in this batch never casts)
            const fin = !e[2] ? skillEndOf(ue, su.skillIndex) : null;
            if (fin && !(fin.mode && ev.some((x) => x[0] === 'die' && x[1] === e[1]))) this._play(fin.url, { volume: loopGain(fin), limited: true, bank: bankKey(fin.b, `${su.def}:end:${su.skillIndex}`), play: fin.pl });
            // the sounds the kit names for its start or its end (the 6th field, skills.js `startK` / `endK`)
            for (const [k, d] of soundSteps(e[5])) this._kitSound(k, d);
          }
        }
        if (kind === 'swing') {
          // 2026-10-10, docs/rules/audio.md 「공격 소리 신호」: a normal attack's swing starts — its START banks now
          // (AbilityStandard.OnCastStart), its group child chosen for the whole attack (sim ai.js 'swing')
          const su = this.units.get(e[1]);
          if (!su) continue;
          // 2026-10-30: a talent ability cast in place of the attack (9th field) with sounds of its own (11th) — its START, none of the attack's cues
          if (e[8] && e[10] != null) { su.sw = null; for (const [k, d] of soundSteps(e[10])) this._kitSound(k, d); continue; }
          // 2026-12-26, docs/rules/audio.md 「적 소리」 적 스킬 소리의 때: a swing that is an enemy skill's cast (its 'enemySkill' `swing`,
          // before or after it in this batch): that ability's START, none of the normal attack's
          if (ev.some((/** @type {unknown[]} */ x) => {
            if (x[0] !== 'fx' || x[1] !== 'enemySkill') return false;
            const cast = /** @type {{ id?: unknown, swing?: unknown } | null | undefined} */ (x[4]);
            return !!cast?.swing && cast.id === e[1];
          })) { su.sw = null; continue; }
          su.sw = this._swingOf(su, e[3], now, e[2], e.length > 8 ? e[8] : null, e[9] === 1);
          if (su.sw) this._swingCues(su, su.sw, 's');
          // its own sounds beside the cues (维什戴尔 S3's mark); one still to come may be taken back by 'swingCut'
          su.swingHeld = null;
          for (const [k, d] of soundSteps(e[10])) {
            /** @type {Array<() => void>} */
            const held = [];
            this._kitSound(k, d, d ? held : null);
            if (held.length) (su.swingHeld ||= new Map()).set(k, held);
          }
          continue;
        }
        if (kind === 'swingCut') {
          // that swing ended before its length (sim ai.js cutEndSound): its end sound is not due then, but now — or, its ability
          // cleared in silence (4th field 0), never
          const su = this.units.get(e[1]);
          const held = su?.swingHeld?.get(e[2]);
          if (!su || !held) continue;
          su.swingHeld?.delete(e[2]);
          for (const cancel of held) cancel();
          if (e[3] === 1) this._kitSound(e[2]);
          continue;
        }
        if (kind === 'atk') {
          // a chain bounce: its first id is the previous target, whose attack sound this is not (see header)
          if (CHAIN_KINDS.has(e[3])) { this.chainStruck.set(e[2], { at: now, by: e[5] ?? null }); continue; }
          const src = this.units.get(e[1]);
          if (!src) continue;
          // 2026-11-12: a shot of an enemy skill (ENEMY_SHOT_SKILLS — 破城者's missiles): that skill's ON, not the normal attack's
          // cues; its impact is the skill's (_skillImpact, the cast's eskill)
          // 2026-11-26: the strike of a skill cast as this swing ('enemySkill' `swing`: 咸鳞汁推荐者's BlockedBoom) — none of the normal
          // attack's cues and no attack impact: its damage sounds the skill's (_skillImpact — its projectile's REACH)
          // (2026-12-26) that attack's hits name it (12th field): each unit it strikes sounds the skill's HIT (`esk`, the 'dmg' below)
          if (src.eskill?.swing && now - src.eskill.at <= 3000) {
            src.eskill.swing = false;
            src.eskill.at = now;
            if (e[11] != null && e[2] != null) trackAttack(this.attacks, e[11], e[2], { def: src.def, id: e[1], at: now, mode: null, spell: false, esk: src.eskill.name });
            continue;
          }
          const shot = ENEMY_SHOT_SKILLS[e[3]];
          if (shot) {
            const cues = this.getManifest()?.audio?.sfx?.units?.[src.def]?.sk?.[shot];
            if (Array.isArray(cues)) for (const c of cues) if (c.at === 'a') this._playCue(src.def, c, true);
            if (src.eskill?.name === shot) src.eskill.at = now;
            continue;
          }
          // only a hostile attack authors the target's next impact (a heal — an ally aiming at an ally — never does)
          const tgt = this.units.get(e[2]);
          // (docs/rules/audio.md 「공격 소리 신호」 「대상 없는 타격」: a strike with no target — its ON only: no HIT, no projectile's BORN, no hit to come)
          // … unless it fires its projectile at the spot its target stood on (13th field, server/sim/ai.js shootAt): then its BORN, and its hits there
          const empty = e[2] == null, noShot = empty && e[12] == null;
          // local patch: the running skill's mode sounds (audioOfficial.js); a later spell ('atk' 8th field) is its swing's, also once the skill is off
          // (a later spell of a cast is that cast's, also when a charge skill ended on its strike and took the swing: 至简 S2)
          const mode = Number(e[7]) > 0 && (src.sw || src.lastAtkMode !== undefined) ? (src.sw ? src.sw.mode : src.lastAtkMode)
            // (a swing under way as the skill went on in this very step strikes after it, in the coroutine turn: still its own)
            : src.sw && src.skillOn && src.skillAt === now && src.sw.at < now ? src.sw.mode : src.skillOn ? src.skillIndex : null;
          src.lastAtkMode = mode;
          // the attack its hits name (12th field), or one without a number
          const aim = (/** @type {any} */ x) => {   // (any: the swing's data, read field by field)
            if (noShot) return;
            const shot = { def: src.def, id: e[1], at: now, mode, spell: Number(e[7]) > 0, ...x }, foe = tgt?.side !== src.side;
            if (foe && e[3] === 'mortar') return;
            if (e[11] != null) trackAttack(this.attacks, e[11], e[2], shot);
            else if (tgt) aimShot(foe ? this.aimedAttacks : this.aimedHeals, e[2], shot);
          };
          // 2026-10-11, docs/rules/audio.md 「재능·소환물 능력 소리」: a talent's own attack (sim 'atk' 5th field, docs/SIM.md)
          // with sounds of its own (9th; an empty list: none) — its T.<n> banks once per moment instead of the normal attack's
          // cues; its impact is no normal attack's (`talent`)
          if (e[4] && e[8] != null) {
            if (src.lastTalentAt !== now) for (const [k, d] of soundSteps(e[8])) this._kitSound(k, d);
            src.lastTalentAt = now;
            if (tgt?.side !== src.side) aim({ talent: true });
            continue;
          }
          src.startHeld = false; // local patch
          // 2026-10-10, docs/rules/audio.md 「공격 소리 신호」: the strike of the open swing (else a swing of its own
          // now: a kit's attack without one) — its ON banks and its projectiles' BORN; the spell index for a multi-hit attack
          let sw = src.sw;
          const open = sw && sw.mode === mode && (!!sw.held || now - sw.at <= (sw.windup / this.gameSpeed()) * 1000 + 600);
          if (open && sw.n === 0 && sw.windup >= 0.15 && now - sw.at > 20) {
            const est = (sw.windup * 1000) / (now - sw.at); // the game speed, measured (gameSpeed)
            if (est >= 0.25 && est <= 16) this._speedEst = Number.isFinite(this._speedEst) ? this._speedEst * 0.7 + est * 0.3 : est;
          }
          if (!open) {
            sw = this._swingOf(src, e[3], now, 0, e.length > 4 ? e[4] : null);
            src.sw = sw;
            if (sw) this._swingCues(src, sw, 's');
          }
          if (sw) {
            // one strike per moment: the client emits ON once per spell (AbilityStandard.DoEmitAudioSignalForSpellOn), not once
            // per target — the sim's 'atk' of each target of the same strike shares its time
            if (!(open && src.lastAtkAt === now && sw.n > 0)) {
              this._swingCues(src, sw, 'a', sw.n++, (c) => !c.h && !(noShot && c.o));
              this._spineStrike(src);
              for (const [k, d] of soundSteps(e[8])) this._kitSound(k, d); // its own sounds beside the cues (蕾缪安's attack-end buff, 号角 S2 / S3)
            }
            // 2026-12-02 (docs/rules/audio.md 「공격 소리 신호」 「원거리 능력의 HIT도 쏠 때다」): a ranged ability's HIT (cue `h`) sounds
            // as it shoots, at each cast target — every 'atk' of the strike (AbilityStandard.OnCastOnTarget); `f`: only on its
            // first spell (a MultiRangedAttack that fires its later spells at the first one's spots: 迷迭香 S1)
            if (!empty) { const spell = sw.n - 1; this._swingCues(src, sw, 'a', spell, (c) => !!c.h && (!c.f || spell === 0)); }
            src.lastAtkAt = now;
            // 2026-10-22: a shell fired at a spot (kind 'mortar') hits by itself 3 s later as 无来源 damage, sounding its own banks
            // (kitHitKey 'bombard') — no impact of this attack for that damage to take (at a high game speed it fell inside the window)
            aim({ sw });
            // (2026-10-22: a shell fired at a spot — kind 'mortar' — sounds its own banks: kitHitKey 'emppnt:aim')
            if (src.side === 'enemy' && !empty && e[3] !== 'mortar' && !sw.set.cues.some((/** @type {{ at?: string }} */ c) => c.at === 's' || c.at === 'a')) this.battle('enemyHit', { volume: 0.35 });
            continue;
          }
          aim(null);
          if (!this.unit(src.def, 'attack', e[1], undefined, mode) && src.side === 'enemy' && !empty && e[3] !== 'mortar') this.battle('enemyHit', { volume: 0.35 });
          this.unit(src.def, 'on', e[1], undefined, mode); // 2026-10-10: its ON bank too (START and ON both sound)
        // 2026-12-11 (docs/rules/audio.md 「공격 소리 신호」): a hit whose damage never reached the HP (dodged, 无敌, all shielded: sim
        // damage.js voidHitEvent, the 'dmg' fields at the same places) sounds as one that did — AbilityStandard.OnCastOnTarget
        // sounds the ability's HIT before its damage, Projectile.OnHitTarget the projectile's without looking at the result
        } else if (kind === 'dmg' || kind === 'voidHit') {
          // the sounds this hit itself makes (the 10th field: its DamageInfo's `k`), beside the impact below — a buff's PlayAudio on
          // the target, a drone's own projectile's HIT, a talent ability's second hit
          // (an empty list: a hit with no sound at all — a buff's damage, or one whose projectile's HIT the kit's fx sounds — which
          // takes no attack's impact either)
          const ks = e[9] === SKILL_HIT ? [] : soundSteps(e[9]);
          if (e[9] != null && e[9] !== SKILL_HIT && !ks.length) continue;
          for (const [k, d] of ks) this._kitSound(k, d);
          if (!IMPACT_TYPES.has(e[3])) continue;
          // 2026-10-11 (user report: 아스카론's 死亡拘审 ticks sounded as her attack, docs/rules/audio.md 「지속 피해 틱」): a damage-over-time
          // tick (the sim's 7th field, damage.js dotFlag) is a buff's damage in the client — no ability HIT, no sound — and
          // neither an attack's impact (it must not take the shot aimedAttacks keeps for the real hit) nor a skill impact
          // 2026-10-22: … unless its buff plays a sound of its own (`k` above: 锡人's alchemy unit)
          if (e[6] === 1) continue;
          // 2026-10-29 (docs/rules/audio.md 「스킬·재능 투사체 소리」): an unreleased drone's additional damage — its own Funnel
          // projectile's HIT (`k` above), not one of the attack's impacts
          if (e[6] === 2) continue;
          // 2026-11-04 (maintainer report: Mon3tr S3's impact sound over and over): an HP loss (the 7th field 3, Battle.loseHp) and
          // a unit's damage to itself are no hit — they must not sound one, nor take the impact of a real one (aimedAttacks)
          if (e[6] === 3 || (e.length > 5 && e[5] != null && e[5] === e[1])) continue;
          // 2026-10-22: a unit 帝国炮火先兆者's shell hit as it landed (the 'bombard' of this moment; its damage has no source)
          // (2026-12-02: its ability's HIT sounded as it fired — the attack's cue `h`, docs/rules/audio.md 「공격 소리 신호」)
          if (e.length > 5 && e[5] == null && this._shellAt === now) { this._kitSound('emppnt:shell'); continue; }
          // 2026-12-11: 无来源 damage (an element burst, a periodic damage, an execute) is no ability's hit: no impact, nor does it
          // take the one another unit's attack is about to make (an event without the field, an older sim's, falls through)
          if (e.length > 5 && e[5] == null) continue;
          // 2026-10-10, docs/rules/audio.md 「공격 소리 신호」: the attacker the sim names (6th field, docs/SIM.md) —
          // the impact of its normal attack aimed at this target, or a splash of it (the same moment as its strike / impact), else
          // its skill's own damage (a kit's dealDamage: no attack of its own) → the skill's impact sound
          const aid = e.length > 5 ? e[5] : undefined;
          if (aid != null) {
            const au = this.units.get(aid);
            if (!au) continue;
            // 2026-12-25: a hit of an attack names it (11th field) — whichever unit it strikes and however late (a splash, a chain, a
            // later strike, a boomerang on its way back), it sounds that attack's HIT; damage that names none is the kit's own and
            // never one of an attack that has a number (docs/rules/audio.md 「공격 소리 신호」 「나는 중인 공격」)
            const rec = e[10] != null ? this.attacks.get(e[10]) : undefined;
            const own = e[10] != null ? (rec?.targets.delete(e[1]) ? rec : null) : landShot(this.aimedAttacks, e[1], aid, now);
            // (a kit's own chain names no attack: its bounces are the shot's that hit this moment)
            const bounce = this._bounced(e[1], aid, now), by = rec ?? own ?? (bounce && au.hitAt === now ? au.hitBy : null);
            if (by?.talent) continue; // 2026-10-11: a talent attack's impact (its ability has no HIT bank)
            // a cast's later spell whose shot names its own HIT (`_additionalProjectile`: 至简 S2's second): no impact of the attack beside it
            if (by?.spell && ks.length) continue;
            if (by?.esk) {   // 2026-12-26: a skill cast as the enemy's swing (the 'atk' above)
              au.hitAt = now;
              au.hitBy = by;
              if (!ks.length) for (const c of this.getManifest()?.audio?.sfx?.units?.[au.def]?.sk?.[by.esk] || []) if (c.at === 'd') this._playCue(au.def, c, true);
            } else if (by) {
              au.hitAt = now;
              au.hitBy = by;
              // 2026-10-16 (docs/rules/audio.md 「연쇄 공격 소리」): a chain bounce's unit — the shot's per-target HIT sounds
              // only (its REACH sounded at the first unit), and its chain sound once per moment
              const sw = by.sw;
              if (sw && bounce) {
                this._swingCues(au, sw, 'd', sw.h++, (c) => !c.r);
                if (au.lastChainAt !== now) { au.lastChainAt = now; this._swingCues(au, sw, 'c'); }
              } else if (sw) {
                // a projectile's REACH sounds once, as it reaches (Projectile.OnProjectileReached), its HIT on each unit it strikes: the
                // attack's hit on a unit it was not aimed at (a splash, an aftershock) sounds no REACH after the shot's own
                const again = rec?.reachAt != null && (!own || (!!rec.reachSplash && rec.reachAt === now));
                let reach = false;
                const played = this._swingCues(au, sw, 'd', sw.h++, (c) => { if (c.r) reach = true; return !c.r || !again; });
                if (rec && reach && !again) { rec.reachAt = now; rec.reachSplash = !own; }
                if (!played && !reach && !ks.length && !shotHit(sw)) this._strikeSkillImpact(au, sw, e[1], now);
              }
              else if (own) this.unit(au.def, 'hit', `h${e[1]}`, undefined, own.mode);
            // (damage of its own at the moment one of its attacks hits rides on that hit — a module's, a talent's buff, a kit's splash of
            // it: the HIT has sounded)
            } else if (!ks.length && au.hitAt !== now) this._skillImpact(au, now, e[9] === SKILL_HIT);   // (a hit with a sound of its own has no stand-in)
            continue;
          }
          const by = this.aimedAttacks.get(e[1])?.pop();
          this.aimedAttacks.delete(e[1]); // one impact per attack
          if (!by || now - by.at > IMPACT_WINDOW_MS || by.talent) continue;
          if (by.sw) { const au = this.units.get(by.id); if (au) this._swingCues(au, by.sw, 'd', by.sw.h++); }
          else this.unit(by.def, 'hit', `h${e[1]}`, undefined, by.mode); // local patch: by.mode
        } else if (kind === 'heal') {
          // the common heal sound (ON_MODIFIER_HEAL) — not for a heal flagged continuous (e[5] 1: a heal ability with
          // `_isCont`, 白面鸮 / 医疗探机): Entity.OnAppliedModifier sounds it only without IS_CONTINUOUS
          if (e[5] !== 1) this.battle('heal', { volume: 0.35 });
          const hu = e[3] != null ? this.units.get(e[3]) : null;
          if (hu) this._healImpact(hu, e[1], e[3], now, e[7]);
          // the sounds the heal itself makes (the 7th field; 结城理 S1's hit effect 0.5 s later): one still due ends with the healer's next
          // form switch or its death (kitHeld)
          for (const [k, d] of soundSteps(e[6])) this._kitSound(k, d, hu && d ? (hu.kitHeld ||= []) : null);
        } else if (kind === 'skill' && e[2]) {
          const u = this.units.get(e[1]);
          if (u) {
            const ue = this.getManifest()?.audio?.sfx?.units?.[u.def]; // local patch
            if (modeEntry(ue, u.skillIndex)?.deferStart) u.startHeld = true; // local patch
            else if (!skillLoopOf(ue, u.skillIndex)?.start) this.unit(u.def, 'skill', e[1], u.skillIndex ?? undefined); // local patch: a start bank that loops plays as the loop
            // 作战中N: the equipped skill's own slot (0-based; 作战中4 is the fallback of a 4th slot)
            if (unitSoundClass(u) === 'char') {
              const n = Number.isInteger(u.skillIndex) ? Math.min(4, u.skillIndex + 1) : 1;
              const pick = this.voicePolicy?.skill(u); // local patch: official type + a random 作战中 (voicePolicy.js)
              if (pick) { if (pick.slot) this.voice(u.def, pick.slot, { unitKey: e[1], type: pick.type }); } // slot null: no line
              else this.voice(u.def, `skill${n}`, { unitKey: e[1] });
            }
          }
        } else if (kind === 'engage') {
          // 行动开始: the first attack a unit makes on an enemy (the sim's ENGAGE, official ENCOUNTER_ENEMY, 3 s apart)
          // 2026-10-10: with the official rules (voicePolicy.js) never from an engagement — the client says it on an
          // enemy route preview cursor, and not at all in 卫戍协议 (voice.js voiceForRoutePreview)
          const u = this.units.get(e[1]);
          if (u && unitSoundClass(u) === 'char' && !this.voicePolicy) this.voice(u.def, 'faceEnemy', { unitKey: e[1] });
        } else if (kind === 'die') {
          stopUnitLoops(this, e[1]); // local patch: its loop and held one-shots
          for (const cancel of this.units.get(e[1])?.beginHeld ?? []) cancel(); // 2026-11-12: a skill START still waiting its begin clip
          for (const cancel of this.units.get(e[1])?.eskHeld ?? []) cancel(); // 2026-12-25: an enemy skill's ON still waiting its spell
          for (const cancel of this.units.get(e[1])?.kitHeld ?? []) cancel(); // 2026-11-13: 结城理's switch / heal sounds still due (`kcut`)
          for (const cancel of this._shellFalls?.get(e[1]) ?? []) cancel(); // 2026-10-29: 克莱门莎 S3's falls still due
          this._shellFalls?.delete(e[1]);
          this._acidRainCut((r) => r.by === e[1]); // 2026-11-11: its rain ends with the 茧
          const u = this.units.get(e[1]);
          if (!u) continue;
          if (u.side === 'enemy') this._enemyOut(e[1], now);
          this._kitSound(knockOutSound(u.def, typeof e[2] === 'string' ? e[2] : null)); // 2026-11-12: a 萨卡兹子裔's summon sound
          // 2026-11-12: 暴走食人花 killed while digesting (enemy_trwlpl_s ON_BEFORE_TRY_SET_HP_ZERO out of mode 0 → eat_failed)
          if (u.digesting && e[2] === 'killed') this._kitSound('trwlpl:vomit');
          // 2026-11-12: 赘生甲壳 broken or eaten — its own ON_UNIT_DEAD bank, not a summon's (a death reason only: Entity.IfReasonIsDeath)
          if (u.defId === DSSHELL) { if (e[2] === 'killed') this._kitSound('dsshell:dead'); continue; }
          const consumed = this.consumed.delete(e[1]);
          // 2026-12-10: a RallyPoint summon falling to come back (流形, 狼群, 樱桃三号, 指挥中心): no death in the client, so no
          // ON_UNIT_DEAD — the kit's event of that fall says so (`fake`) and carries the fall's own sound (`k`), if it has one
          if (ev.some((x) => Array.isArray(x) && x[0] === 'fx' && x[4]?.fake && x[4].id === e[1])) continue;
          const m = this.getManifest();
          const url = deathSfxUrl(m, u, { consumed, dead: dieIsDeath(e) });
          if (!url) continue;
          const own = url === m?.audio?.sfx?.units?.[u.def]?.die;
          const mix = own ? m.audio.sfx.units[u.def].mix?.die : null;
          if (!unitSoundPlays(mix, this.random())) continue;
          // local patch: the official mix (audioOfficial.js) instead of unitGain(0.8, mix) / 0.7
          this._playUnitUrl(url, own ? bankKey(m.audio.sfx.units[u.def].bk?.die, `${u.def}:die`) : `b:die:${unitSoundClass(u)}`, own ? officialGain(u.def, 'die', m.audio.sfx.units[u.def], mix) : battleGain(u.side === 'enemy' ? 'enemyDie' : 'charDie'),
            own ? m.audio.sfx.units[u.def].pl?.die : battleSitePlay(m, url)); // the bank (2026-11-28: its own values, sitePlayOf)
        } else if (kind === 'leak') {
          // 漏怪: an enemy reached its goal (Battle.leak emits the sim's own EV.LEAK — it is NOT a `die`, so until now a
          // leak was completely silent, for the player's own field and for a 联防 the helpers could not hold alike).
          // The cue is the ORIGINAL Arknights stage alarm — the one an enemy entering the exit plays in any normal
          // stage (manifest `sfx.battle.leak`, bank battle.ON_ENEMY_REACHED_EXIT, file b_ui_alarmenter).
          // `LEAK_SFX_GAP_MS` keeps it to one alarm at a time (the official bank's own maxSoundAllowed 1).
          this._enemyOut(e[1], now); // 2026-10-10: the time without an enemy (noEnemyMs)
          // an unharmful enemy's reach exit sounds no alarm: the client's Enemy.OnFinish skips OnEnemyReachedExit for it
          // (shared/protocol.js leakIsHarmful)
          if (!leakIsHarmful(e)) continue;
          if (now - (this.lastLeakSfxAt ?? -Infinity) < LEAK_SFX_GAP_MS) continue;
          if (typeof this.getManifest()?.audio?.sfx?.battle?.leak !== 'string') continue;
          this.lastLeakSfxAt = now;
          this.battle('leak', { volume: 0.85 });
        } else if (kind === 'deploy') {
          const u = this.units.get(e[1]);
          if (!u || u.side === 'enemy' || e[2] === 1) continue;   // (e[2] 1: a flight's landing, sim moveRedeploy inPlace — silent)
          // the opening deployment (OPENING_SLACK_MS): the sim brings it in one piece group per PREBUILT_INTERVAL, each
          // piece sounds with its own 'deploy'
          let opening = false;
          const step = (PREBUILT_INTERVAL * 1000) / this.gameSpeed() + OPENING_SLACK_MS;
          if (unitSoundClass(u) !== 'device') {
            const op = this._opening;
            if (!op) { this._opening = { at: now, ids: [e[1]], over: false }; opening = true; }
            else if (!op.over && now - op.at <= step) { op.at = now; /** @type {unknown[]} */ (op.ids).push(e[1]); opening = true; }
            if (opening && this.voicePolicy) this._armBattleStartLine(step); // summons come last: they move it on too
          }
          if (this._skillEarly?.has(e[1])) this._flushSkillEarly(e[1]); // local patch: its deploy-time skill (see 'spawn')
          // the battle start's line (the opening deployment, below) and the 部署 line of a later deployment
          // (a knocked-out operator redeploying in the same battle is one of the others; a summon says nothing).
          // Kept ahead of the deploy-SFX guards below: the voice channel is independent of the unit sound's roll.
          // local patch (maintainer's decision 2026-10-08 「C」): a 复活 (M3茧甲 / 埃芒加德 reviveNow — a redeploy in the
          // knock-out's tick, its 'revive' fx in the same batch) keeps the drop and b_char_set but says no 部署 line
          const revived = ev.some((x) => Array.isArray(x) && x[0] === 'fx' && x[1] === 'revive' && x[4]?.id === e[1]);
          if (unitSoundClass(u) === 'char' && !revived && this.voicePolicy) {
            // 2026-10-10, docs/rules/audio.md 「오퍼레이터 음성」: the battle start — one random own piece's 部署
            // (voicePolicy.js battleStart; no 行动出发 in 卫戍协议) at the client's ON_BATTLE_STARTED: one PREBUILT_INTERVAL
            // after the opening's last deploy (each opening deploy moves it on); the rest of the opening stays silent, a
            // later deployment (a redeploy) says its 部署
            if (!opening && !this._opening?.pending && this.voicePolicy.place(now)) this.voice(u.def, 'place', { unitKey: e[1], type: 'PLACE_CHAR' });
          } else if (unitSoundClass(u) === 'char' && !revived) { // upstream's own rule (no voicePolicy installed)
            if (!this.startVoiceDone) {
              this.startVoiceDone = true;
              if (!this.voice(u.def, 'start')) this.voice(u.def, 'place', { unitKey: e[1] });
            } else this.voice(u.def, 'place', { unitKey: e[1] });
          }
          // (no deploy sound — a device, or an own-id signal without its bank (bornOff) — still lets the clip sounds below play)
          // local patch (maintainer report 2026-10-07): a piece dropped in by the prep just before the battle began sounded there
          const prep = this._prepDeployAt?.get(u.def);
          if (prep != null && now - prep < PREP_DEPLOY_OVERLAP_MS) continue;
          // local patch (maintainer report 2026-10-07): 望's 跟子 is a projectile of hers (PRTS) — it lands with
          // ON_PROJECTILE_BORN (its summon fx `follower` carries 'wang:thrown', in the same tick), not as a stone's birth
          if (ev.some((x) => Array.isArray(x) && x[0] === 'fx' && x[1] === 'summon' && x[4]?.follower && x[4].id === e[1])) continue;
          if (e[5] === 1) continue;   // a RallyPoint summon back on its tile (RallyPoint.RecoverHpLikeReborn): no Unit.OnBorn, so no ON_UNIT_BORN
          this.playDeploySfx(u, e[1]);
          for (const [k, d] of soundSteps(e[4])) this._kitSound(k, d);   // what the kit names beside the deploy sound (`deployK`)
        } else if (kind === 'fx') {
          if (e[1] === 'bombard' && e[4]?.kind === 'emppnt') this._shellAt = now;   // 2026-10-22: its hits follow in this batch (dmg)
          // 2026-10-10, docs/rules/audio.md 「적 소리」: an enemy skill's cast (sim fx 'enemySkill' { id, ability }) —
          // its ability's START / ON banks and projectiles' BORN now, its impacts on the damage it deals (_skillImpact)
          if (e[1] === 'enemySkill' && e[4]?.id != null && typeof e[4].ability === 'string') {
            const eu = this.units.get(e[4].id);
            const cues = eu ? this.getManifest()?.audio?.sfx?.units?.[eu.def]?.sk?.[e[4].ability.toLowerCase()] : null;
            if (eu && Array.isArray(cues)) {
              // (2026-11-12: a skill whose ON sounds per shot — ENEMY_SHOT_SKILLS — sounds it on each shot's 'atk')
              const perShot = !!ENEMY_SHOT_OF[e[4].ability.toLowerCase()];
              // (2026-11-26) a looping bank (`loop`: 水遁忍者's SwitchModeTrigger START) is held as the unit's skill loop until
              // that ability's 'enemySkillEnd' (its ctrlStop, 0.2 s) or the unit's death
              // (2026-12-25) the ON and the projectile's BORN sound at the ability's spell (`spell` s in), its attack-finish bank
              // (`f`) `lead` s before it as the channel's end clip starts; nothing when the cast is cut or the enemy falls first.
              // A HIT with `h` sounds as each shot leaves (below); 魂灵残迹's laser loop with the laser
              const spell = Number(e[4].spell) > 0 ? Number(e[4].spell) : 0;
              for (const cancel of eu.eskHeld ?? []) cancel();
              /** @type {Array<() => void>} */
              const held = eu.eskHeld = [];
              for (const c of cues) {
                if (c.at === 'd' || c.h || (perShot && c.at === 'a') || (c.loop && c.at === 'a' && spell)) continue;
                if (c.at === 'f') { if (spell > c.lead) this._playCue(eu.def, c, true, spell - c.lead, held); continue; }
                const f = c.loop ? cueFile(c, this.random) : null;
                if (f) startSkillLoop(this, `${e[4].id}:esk`, f.url, groupGain(c.g) * (f.vol > 0 ? f.vol : 1), { fade: 0.2, play: f.pl });
                else if (c.at === 'a' && spell) this._playCue(eu.def, c, true, spell, held);
                else this._playCue(eu.def, c, true);   // (a START signalled already plays on, its bank's delay too: 喷气人's 0.5 s)
              }
              // (2026-11-26) `swing`: the cast is its swing now (咸鳞汁推荐者's BlockedBoom) — its strike is the cast's (the 'atk' below)
              eu.eskill = { name: e[4].ability.toLowerCase(), at: now, ...(e[4].swing ? { swing: true } : null), ...(cues.some((c) => c.loop) ? { loop: true } : null) };
            }
          }
          if (e[1] === 'enemySkillEnd' && e[4]?.id != null && typeof e[4].ability === 'string') {
            const eu = this.units.get(e[4].id);
            if (eu?.eskHeld && eu.eskill?.name === e[4].ability.toLowerCase()) { for (const cancel of eu.eskHeld) cancel(); eu.eskHeld = null; }
            if (eu?.eskill?.loop && eu.eskill.name === e[4].ability.toLowerCase()) { stopSkillLoop(this, `${e[4].id}:esk`); eu.eskill.loop = false; }
          }
          // 2026-11-28, docs/rules/audio.md 「적 소리」: a skill ability's HIT on its cast target with no damage of its own (sim fx
          // 'enemySkillHit' { id, ability, sub? }: 鼠王's Mark children) — the HIT banks of that child (`k` = `sub`; none = the
          // skill's own), not its projectiles'
          if (e[1] === 'enemySkillHit' && e[4]?.id != null && typeof e[4].ability === 'string') {
            const eu = this.units.get(e[4].id);
            const cues = eu ? this.getManifest()?.audio?.sfx?.units?.[eu.def]?.sk?.[e[4].ability.toLowerCase()] : null;
            const sub = Number(e[4].sub) || 0;
            if (eu && Array.isArray(cues)) for (const c of cues) if (c.at === 'd' && (Number(c.k) || 0) === sub) this._playCue(eu.def, c, true);
          }
          this._enemySkillShot(e[1], e[4], now);   // 2026-12-25
          this._tileShot(e[1], e[4], now);
          if (e[1] === 'telegraph' && e[4]?.caster != null) { const eu = this.units.get(e[4].caster); if (eu?.eskill) eu.eskill.held = true; }
          // local patch: a kit's skill hit — its official hit sound (sfx.kit, tools/assets/kit-sfx.mjs), one at a time per key
          // local patch (maintainer report 2026-10-07): the skill's going-off sound first, then its impact (kitKeys: the event's own
          // keys in order; kitHitKey: the enemies', the bond's and the block's events)
          const unitOf = (/** @type {unknown} */ id) => this.units.get(id);
          // 2026-10-29: the running skill switches its owner's mode on the way (维什戴尔's 过载, 乌尔比安 S3's anchor —
          // shared/skill-modes.js SKILL_SUB_MODES): its attacks sound that mode's signals until the skill ends (cueSetOf)
          if (e[4]?.id != null) {
            const ou = unitOf(e[4].id);
            if (ou?.skillOn && ou.sub !== e[1] && this.getManifest()?.audio?.sfx?.units?.[ou.def]?.modes?.[ou.skillIndex]?.sub?.[e[1]]) { ou.sub = e[1]; ou.sw = null; ou.vm = null; }
          }
          // 2026-10-11: a summon's prefab mode from now on (tokenModeName) — 流形's copy names it, a split copy keeps its origin's
          if ((e[1] === 'copy' || e[1] === 'split') && e[4]?.id != null) {
            const tu = unitOf(e[4].id);
            const from = e[1] === 'split' ? unitOf(e[4].src) : null;
            const tmode = e[1] === 'copy' ? e[4].mode : from?.tmode;
            if (tu && (tmode === 'Melee' || tmode === 'Range')) { tu.tmode = tmode; tu.tby = e[1] === 'copy' ? e[4].by ?? null : from.tby; tu.sw = null; tu.vm = null; }
          }
          // 2026-12-10: the mode a summon's kit names (tokenModeName)
          if (e[1] === 'tokenMode' && e[4]?.id != null) {
            const tu = unitOf(e[4].id);
            if (tu) { tu.tmode = typeof e[4].mode === 'string' ? e[4].mode : null; tu.tby = e[4].src ?? null; tu.sw = null; tu.vm = null; }
          }
          // 2026-12-10, docs/rules/audio.md 「재능·소환물 능력 소리」: one cast whose spells strike until it ends (the Skill mode's
          // ChannelingMeleeAttack): its START as it is cast, its strikes one swing's (`held`), its looping ON until its end
          if (e[1] === 'channel' && e[4]?.id != null) {
            const cu = unitOf(e[4].id);
            stopSkillLoop(this, `${e[4].id}:ch`);
            if (cu) {
              cu.sw = e[4].on ? this._swingOf(cu, 'none', now) : null;
              if (cu.sw) { cu.sw.held = `${e[4].id}:ch`; this._swingCues(cu, cu.sw, 's'); }
            }
          }
          // 2026-11-13: a 傀儡师's form from now on (its attacks: the held mode's signals, _swingOf); what the last form still had
          // due ends with it (结城理's switch / heal sounds — the kit drops S3's heals on the way back), before this event's own
          if (DOLL_FORM_FX.has(e[1]) && e[4]?.id != null) {
            const fu = unitOf(e[4].id);
            if (fu) { fu.hform = typeof e[4].form === 'string' ? e[4].form : null; fu.sw = null; fu.vm = null; }
            for (const cancel of fu?.kitHeld ?? []) cancel();
            if (fu) fu.kitHeld = null;
            this._formHold(e[4].id, e[4].khold);
          }
          // `kcut` (docs/rules/audio.md 「키트가 사건에 싣는 소리 키」): the event's sounds still due end with its unit's next form
          // switch or its death
          const cu = e[4]?.kcut && e[4].id != null ? unitOf(e[4].id) : null;
          /** @type {Array<[string | null, number | null]>} */
          const steps = [...kitSteps(e[1], e[4]), [kitHitKey(e[1], e[4], unitOf), null]];
          for (const [hk, d] of steps) {
            this._kitSound(hk, d, cu ? (cu.kitHeld ||= []) : null);
            // 2026-10-29: 克莱门莎 S3 — the shell's fall sound 0.5 s before each of its `n` impacts, 1 s apart from `dur` after it
            // reached (the prefab's fall behaviour: 0.5 s after it reached, then every 1 s). The shell stops with her
            // (`_stopWhenSourceInvalid`): her 'die' cancels the falls not yet sounded
            if (hk === 'clemnt:s3reach') {
              const held = shellFalls(this, e[4].src);
              for (let n = 0; n < (Number(e[4].n) || 3); n++) this._kitSound('clemnt:s3fall', Math.max(0, (Number(e[4].dur) || 0) - 0.5) + n, held);
            }
          }
          // 2026-11-05: 雪猎's Reload child casts once per round, with no round or no target (the sim's 猎手 reload says so: `cast`)
          if ((e[1] === 'hunterReload' || e[1] === 'hunterRound') && e[4]?.cast && e[4].id != null) this._reloadCue(unitOf(e[4].id));
          for (const [k, d, n] of enemyBuffSounds(e[1], e[4], unitOf)) if (n) this._kitSounds(k, n); else this._kitSound(k, d);
          for (const [k, d] of seasonSounds(e[1], e[4])) this._kitSound(k, d);   // 2026-11-12
          this._seasonState(e[1], e[4], unitOf);
          if (e[1] === 'burst') for (const k of elementBurstSounds(e[4], unitOf)) this._kitSound(k);   // 2026-11-12
          if (e[1] === 'enemySkill') this._kitSound(mncturHitSound(e[4], unitOf, ev));                  // 2026-11-12
          if (e[1] === 'zone' && e[4]?.kind === 'acspiderRain') this._acidRain(e[4]);
          // 2026-11-11: 谢拉格's giant switching form (sim fx 'phase' { id, form } at the switch's start) — that ability's banks
          if (e[1] === 'phase' && e[4]?.id != null && typeof e[4].form === 'string') {
            const wu = unitOf(e[4].id);
            const ab = wu?.walks ? WALKER_SWITCH[wu.def]?.[e[4].form] : null;
            const cues = ab ? this.getManifest()?.audio?.sfx?.units?.[wu.def]?.sk?.[ab] : null;
            if (Array.isArray(cues)) for (const c of cues) if (c.at !== 'd') this._playCue(wu.def, c, true);
          }
          // 2026-11-03, docs/rules/audio.md 「버프·커스텀 트리거 소리」: one sound per unit, at most the bank's own limit — the kit's
          // `kn` (kitEachKey: a blast's enemies, the enemies a waking one puts to sleep, 塔露拉's lanes, 魔王's 微尘 back in her orbit, …)
          this._kitSounds(kitEachKey(e[4]), kitEachCount(e[4]));
          // 2026-10-22: a kitHit for `n` units at once (圣聆初雪 S2's tick) — one per unit, at most the bank's own limit
          // (布丽吉德's `n` is which of the cut's three prefabs, not a count)
          if (e[1] === 'kitHit' && Number(e[4]?.n) > 1 && e[4].k !== 'brigid:cut') {
            const hk = kitKeys(e[1], e[4])[0] ?? null;
            const max = this.getManifest()?.audio?.sfx?.kitLimit?.[/** @type {string} */ (hk)]?.max ?? 2;
            for (let i = 1; i < Math.min(Number(e[4].n), max); i++) this._kitSound(hk);
          }
          // a summon used up by its own effect (香槟炸弹 exploding: `consumed`): its impact sound now, no death sound
          const ex = e[4];
          if (!ex || typeof ex !== 'object' || !ex.consumed || ex.id == null) continue;
          const u = this.units.get(ex.id);
          if (!u || u.side === 'enemy') continue;
          this.consumed.add(ex.id);
          if (this.consumed.size > 200) this.consumed.delete(this.consumed.values().next().value);
          this.unit(u.def, 'hit', `${ex.id}:boom`);
        } else if (kind === 'tplfx') {
          // 2026-11-01: a template effect whose buff also carries an audio signal (['tplfx', target, effectKey, source])
          this._kitSound(TPL_FX_SOUNDS[e[2]] ?? null);
        } else if (kind === 'status' && e[3]) {
          // a buff whose client buff carries an audio signal, as it starts on its holder (the 7th field: the buff's `k`)
          for (const [k, d] of soundSteps(e[6])) this._kitSound(k, d);
        } else if (kind === 'status') {
          // 2026-11-03: an enemy's kit buff whose end sounds (enemyStatusOffSound)
          this._kitSound(enemyStatusOffSound(e[2], this.units.get(e[1])?.def));
        } else if (kind === 'bounty') {
          this.battle('killCoin');
        } else if (kind === 'layer') {
          // upstream #482: a bond's layers rose in this battle ([layer, playerId, bondId, add], sim battle/economy.js)
          this.layerGain(e[2], e[3], 'battle');
        }
      }
    } catch (err) { this._warn('events', err); }
  }
}

let manifestGetter = () => null;
/** App-wide audio manager. */
export const audio = new AudioManager({ getManifest: () => manifestGetter() });

/** @typedef {any} StateAny the store state / the manifest (any: read field by field) */

/**
 * Wire the singleton to the app (called once by main.js): manifest source, settings and store-driven BGM. Without
 * `subscribe` / `getState` (the debug page's arena) no BGM follows a store and `selectRoute` is not read.
 * @param {{ getManifest: () => StateAny, subscribe?: (fn: (s:StateAny, prev:StateAny) => void) => () => void, getState?: () => StateAny,
 *   selectRoute?: (s:StateAny) => string, selectSeason?: (s:StateAny) => string|null,
 *   settings?: { bgm?: number, sfx?: number, voice?: number, muted?: boolean } }} deps
 */
export function installAudio(deps) {
  try {
    manifestGetter = typeof deps?.getManifest === 'function' ? deps.getManifest : manifestGetter;
    audio.install();
    if (deps?.settings) audio.setVolumes(deps.settings);
    if (typeof deps?.subscribe === 'function' && typeof deps?.getState === 'function') {
      const seasonOf = (/** @type {any} */ s) => (typeof deps.selectSeason === 'function' ? deps.selectSeason(s) : null); // any: a store state, read field by field
      const sync = (/** @type {any} */ s) => { // any: a store state, read field by field
        try {
          const pub = s.match?.public ?? null;
          // 开战 BGM: the round's own track out of bgm.combatAlts (骑士之日 / 无畏者 are fixed per round, not drawn),
          // so every client of a room hears the same one, a mid-fight re-render (or a teammate view) never switches,
          // and the next round moves on by the table. 联防 shares its round ⇒ same key ⇒ the loop keeps playing.
          // 2026-11-11: in the season's own tracks (the room's, else the picked one — resolveBgm)
          audio.season = seasonOf(s) ?? null; // its own UI sounds (sfx) and item placement (prepDeploy)
          audio.playBgm(bgmKeyFor(/** @type {(s: any) => string} */ (deps.selectRoute)(s), pub, combatTrackFor(pub?.round)), seasonOf(s)); // any: a store state, read field by field
          // a skill's held sounds never outlive its battle: a battle that ends sends no skill off / 'die' for the units
          // still on the field, so 薄绿's field loop played on through the 休整期 (maintainer report 2026-10-10)
          // Nor does the battle start's line still waiting for its opening deployment to end.
          // a skill's loop plays while a battle runs; 结算 stops the client's combat (match/settle.js)
          if (!pub?.phase || !BATTLE_PHASES.has(pub.phase)) { stopSkillLoops(audio); audio.stopOpeningLine(); }
          // upstream #482: the layer-up cue stays in the game screen; a battle's cue ends with its battle (a prep gain's
          // m.layer can come before the m.public of the phase it belongs to — only the battle's cue is cut)
          if (/** @type {(s: any) => string} */ (deps.selectRoute)(s) !== 'game') audio.stopBondCue(); // any: a store state, read field by field
          else if (!pub?.phase || !BATTLE_PHASES.has(pub.phase)) audio.stopBondCue('battle');
        } catch { /* ignore */ }
      };
      sync(deps.getState());
      return deps.subscribe((s, prev) => {
        if (s.match?.public?.phase !== prev?.match?.public?.phase || s.room !== prev?.room || s.session !== prev?.session
          || s.match?.public?.bossId !== prev?.match?.public?.bossId || seasonOf(s) !== seasonOf(prev)) sync(s);
      });
    }
  } catch (err) { console.warn('[audio] install failed', err); }
  return () => {};
}
