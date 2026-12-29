// Builds the asset plan: which files the game needs, where they come from and
// where they go, as a *manifest template* that mirrors data/assets.json.
//
// Template leaves:
//   { alts: [{ rel, urls[], kind, bytes? }, …] }  one file; the first alternative
//        that ends up on disk wins (later alts are fallbacks: other URLs for the
//        same file, or other sounds of the same bank);
//   { model: '<key>' }  a Spine model (skel + atlas + page PNGs) from plan.models;
//   literal(value)  a value emitted as it is (no files: enemies[id] / tokens[id].spineLocal).
// Inputs are the research JSONs (docs/research/03, 05, 07), the official
// audio_data.json and Ark-Models' models_data.json.
//
// Scope (research 07 §1, DESIGN §0): all 138 pool charIds (incl. backup
// operators), the 自选 owned-6★ picks of data/backups.json (`extraOperators`:
// research 07 does not list them — their URLs follow its patterns) and their
// summons, the module type icons of every module the data offers
// (`moduleTypes`), the 20 pool tokens, every enemy that can appear in an
// act2autochess match (07 enemy list ∪ act1autochess wave/boss levels used by
// act2 modes ∪ bosses ∪ their summons ∪ enemy units spawned by operator kits),
// the 23 bonds, 59 shop items, 40 bands,
// default-skill icons, profession icons, autochess UI sprites (the 36 battle
// emotes, the 19 玩法说明 pages and the 临界 relics' pictures included: UI_EXTRAS),
// BGM and SFX.

import { RAW, joinUrl, safeName, urlBase, urlDir } from './sources.mjs';
import { PRTS_AUDIO } from '../../public/js/resource-entries.js';
import { kindOf } from './formats.mjs';
import { pickUnitSfx, UI_SFX, SEASON_UI_SFX, BATTLE_SFX, resolveSpec, indexVoice, VOICE_DIRS, VOICE_BATTLE_SLOTS, assetToPath } from './audio.mjs';
import { literal } from './manifest.mjs';
import { EMOTE_CATALOG } from '../../shared/constants.js';
import { ASCENSION_RELICS } from '../../shared/ascensionRelics.js';
import { voiceTwin, VOICE_TWINS } from './voice.mjs'; // local patch
import { skillStartSounds, skillStartIsFallback, skillStartBank } from './skill-sfx.mjs'; // local patch
import { loadCharModes, loadSkillCast, castCues, dropCastCues, skillModeIndex, skillModes, modeNamesFile, unitGroups, skillLoops, skillExtras, defaultModeBanks, snapshotSfx, dubbedSfx, skillEnds, bankPlayTable, loadCharAudio, soundSet, heldModeSets, skillHitCues, spineCues, enemySkillCues, enemyModeSets, tokenModeSets, tokenSkillModes, loadTokenSkills, loadEnemySkillCasts, loadSkillBegin, skillBeginLeads, bankOr } from './skill-mode-sfx.mjs'; // local patch
import { kitHitSfx, kitHitGroups, kitHitLimits, kitHitOr, kitHitVolumes, kitHitChances, KIT_HIT_BANKS } from './kit-sfx.mjs'; // local patch

/**
 * The voice slots are read from the zh_CN charword table, whose voiceIds are always `CN_*`: the other dubs
 * (`--voice-lang=jp|en|kr`) share the very same slot numbering and file names, only the dump folder differs.
 */
const VOICE_ID_LANG = 'CN';

/**
 * Enemies whose Spine no community dump carries: the web model is another enemy's (research 07 §5.6). Their official
 * models come from the local client only (tools/local-extract ENEMY_SPINES): `localEnemySpines` adds them as the
 * optional `spineLocal` overlay, which the client draws when data/local-assets.json lists its files (user feedback
 * after 0.1.0, D3: 灼热源石虫 / 炽焰源石虫 were drawn as the plain 源石虫 everywhere).
 *
 * Why no dump carries them: isHarryh/Ark-Models *indexes* `1305_mhslim` / `1305_mhslim_2` but with an EMPTY
 * `assetList` — registered, never uploaded — so `arkModel()` returns nothing for them and the alias chain below falls
 * back to `enemy_1007_slime`: a different enemy rather than a variant of it, which is why the renderer tints it
 * (render/units.js ALIAS_TINT). The *mobile* build does ship their own model
 * (`enemy_spine/<enemyId>/<enemyId>.{skel,atlas,png}`), but the only public mirror of that build is a community wiki,
 * not a GitHub dump, so downloading from it would add a source the project deliberately does not use (docs/ASSETS.md
 * "Enemy aliases"). The tinted alias therefore stays the web model until a GitHub dump carries these two.
 */
export const ENEMY_SPINE_ALIAS = Object.freeze({
  enemy_1305_mhslim: 'enemy_1007_slime',
  enemy_1305_mhslim_2: 'enemy_1007_slime',
});

/** Loading illustrations referenced by act2autochess modeDataDict (non-training). */
const LOADING_USED = new Set(['loading_ac_core', 'loading_ac_prototype', 'loading_ac_hard', 'loading_ac_abyss']);

const PROFESSIONS = ['caster', 'medic', 'pioneer', 'sniper', 'special', 'support', 'tank', 'warrior'];

/**
 * The 19 official 玩法说明 (tutorial) pages, in the reading order of public/js/ui/guide.js GUIDE_CHAPTERS (a test keeps
 * the two identical): 基础规则 home 1–9, 调度手册 shop 1–6, 进阶图鉴 handbook 1–4.
 */
export const GUIDE_PAGES = Object.freeze([
  ...[1, 2, 3, 4, 5, 6, 7, 8, 9].map((i) => `autochess_home_${i}`),
  ...[1, 2, 3, 4, 5, 6].map((i) => `autochess_shop_${i}`),
  ...[1, 2, 3, 4].map((i) => `autochess_handbook_${i}`),
]);

/**
 * Extra UI sprites (not in 07-assets.json groups): [group, key, path under ArknightsAssets2 cn assets/dyn].
 * The last two blocks are art that used to come from the local client only (tools/local-extract, DESIGN §13) and that
 * the mirror carries too (GitHub issue #42: a server without the client showed default emote icons): the 36 battle
 * emotes (shared/constants.js EMOTE_CATALOG; the bundle ui/emoticon/theme/[uc]<themeId>.ab → its icon/<picId>.png) and
 * the 19 玩法说明 pages (arts/guidebookpages/[pack]autochess.ab, 1024² like the local copies: displayed at 16:9). Their
 * manifest keys are the data/local-assets.json group and name — ui['emoticon/<dir>/<picId>'], ui['guide/<key>'] — so
 * the client looks both up by the same names (public/js/data.js artUrls: the local file first, then this copy).
 * The pictures of a 临界 match's relics (shared/ascensionRelics.js; maintainer decision 2026-12-24) likewise, as
 * ui['relic/<relicId>']: 集成战略's collectible icons, arts/ui/rogueliketopic/itempic/<relicId>.png. The mirror's are cut
 * to their opaque box, so their sizes differ, where the local extraction writes 180×180.
 */
/** The waiting room's seat card sprites (player_solt_item_room) beyond icon_card / host_top_tag / icon_self_room: ui['room/<name>']. */
export const SEAT_SPRITES = Object.freeze(['bg_normal2', 'bg_frame', 'front_matte_normal', 'front_matte_select1', 'front_matte_select2',
  'bg_top_normal', 'bg_top_ready', 'select_glow_up', 'select_deco_line', 'select_deco_down1', 'select_deco_down2', 'icon_prepared',
  'card_deco_self', 'btn_card_detail', 'unfold_matte', 'unfold_bg_normal', 'bg_empty', 'card_empty', 'bg_plus', 'bg_guest', 'card_line',
  'btn_kick', 'bg_disconnect', 'icon_disconnect']);

export const UI_EXTRAS = (() => {
  const L = [];
  const mc = 'ui/autochess/[uc]autochessouter/modechoice/auto_chess_mode_choice_state/';
  for (const m of ['normal', 'hard', 'abyss', 'funny']) L.push(['modeChoice', `${m}_rhodes_island`, `${mc}${m}_rhodes_island.png`]);
  const br = 'ui/autochess/[uc]autochessouter/battleready/auto_chess_battle_ready_state/';
  for (const k of ['bg_mountain1', 'bg_mountain2', 'bg_terrain', 'bg_ring', 'rhodes', 'rhodes_white', 'rhodes_outline']) L.push(['battleReady', k, `${br}${k}.png`]);
  const bn = 'arts/ui/[uc]battlecommon/ui_battle_new/';
  for (const k of ['btn_speed_1x', 'btn_speed_2x', 'btn_pause', 'slider_hp_back', 'slider_hp_fill', 'attack_range_attack', 'attack_range_stand']) L.push(['battleUi', k, `${bn}${k}.png`]);
  L.push(['battleUi', 'boss_avatar_bg', `${bn}enemybossinfo/sprite_enemy_boss_avatar_bg.png`]);
  L.push(['battleUi', 'skill_ready', 'arts/ui/[uc]battlecommon/ui_battle/sprite_skill_ready.png']);
  L.push(['skillIcon', 'empty', 'arts/ui/[uc]charcommon/skills/empty_skill.png']);
  L.push(['skillIcon', 'empty_large', 'arts/ui/[uc]charcommon/skills/empty_skill_large.png']);
  L.push(['entry', 'season_logo_settle', 'activity/[uc]act2autochess/arts/seasonlogo/season_logo_settle_game.png']);
  const ec = 'ui/autochess/[uc]autochessbattle/effectchoose/';
  for (const k of ['bg_circle', 'bg_grad', 'bottom', 'deco_glow_top', 'plus', 'square_1', 'square_2', 'square_fill_1', 'square_fill_2', 'tip_glow', 'tip_wait', 'title']) {
    L.push(['effectChoose', k, `${ec}autochess_battle_effect_choose_panel/${k}.png`]);
  }
  for (const k of ['bg_normal', 'bg_selected', 'btn_bg', 'btn_icon', 'select_frame', 'select_glow']) L.push(['effectChoose', `card_${k}`, `${ec}card_small_item/${k}.png`]);
  for (const k of ['head_bg', 'head_outline']) L.push(['effectChoose', `avatar_${k}`, `${ec}card_avatar_item/${k}.png`]);
  const er = 'ui/autochess/[uc]autochessbattle/equipreplace/equip_replace_dialog/equip_replace_';
  for (const k of ['bg', 'arrow_head', 'arrow_line', 'avatart_bg', 'avatart_frame', 'close', 'replace_icon', 'opiton_bg']) L.push(['equipReplace', k, `${er}${k}.png`]);
  const bd = 'ui/autochess/[uc]autochessbattle/hud/dialog/autochess_hud_bond_detail_dialog/';
  for (const k of ['active_icon', 'active_stack_bg', 'arrow', 'detail_bg', 'matte_circle', 'title_char_icon']) L.push(['bondDetail', k, `${bd}${k}.png`]);
  const pr = 'ui/autochess/[uc]autochessbattle/prepready/';
  for (const k of ['cancel_bg', 'cancel_icon', 'player_bg', 'player_frame', 'player_ready', 'ready_bg', 'ready_frame', 'ready_icon']) L.push(['prepReady', k, `${pr}panel_prep_ready/${k}.png`]);
  L.push(['prepReady', 'countdown_arrow', `${pr}countdown_arrow.png`]);
  const si = 'ui/autochess/[uc]autochessouter/stageinfo/auto_chess_stage_info_state/';
  for (const k of ['img_title_mode_abyss', 'img_title_mode_funny', 'img_title_mode_hard', 'img_title_mode_normal', 'btn_confirm', 'btn_confirmed']) L.push(['stageInfo', k, `${si}${k}.png`]);
  // the room's group_mode bar (auto_chess_room_state: bg_mode, the difficulty's light and icon, btn_switch_mode), the
  // matching range's two icons (wide_icon / accurate_icon: the mirror files them under the room state, which shows them
  // too; 选择模拟协议's 快速匹配 switch draws them as auto_chess_mode_choice_pop_view's btn_range_switch does) and the
  // seat card's 名片 icon and host tag (player_solt_item_room)
  const rm = 'ui/autochess/[uc]autochessouter/room/';
  for (const k of ['bg_mode', 'btn_switch_mode', 'light_mode', 'icon_easy', 'icon_normal', 'icon_hard', 'icon_abyss', 'wide_icon', 'accurate_icon']) L.push(['room', k, `${rm}auto_chess_room_state/${k}.png`]);
  for (const k of ['icon_card', 'host_top_tag', 'icon_self_room']) L.push(['room', k, `${rm}playercard/player_solt_item_room/${k}.png`]);
  // the rest of the seat card (player_solt_item_room): the card and its frame, the top strips, the mattes and lines of a
  // ready card, the name card's frame and ⋯ tag, its menu, the empty seat, the kick button, the disconnected band
  for (const k of SEAT_SPRITES) L.push(['room', k, `${rm}playercard/player_solt_item_room/${k}.png`]);
  // the strategy draft's player list rows (prefab_auto_chess_band_choose_player_card_item; its arrow is the band item's)
  const bc = 'ui/autochess/[uc]autochessouter/bandchoose/';
  for (const k of ['player_card_self_frame', 'icon_self_room', 'player_card_waiting', 'player_card_selecting', 'shallow_main', 'player_card_team_frame', 'player_card_ready']) {
    L.push(['bandChoose', k, `${bc}prefab_auto_chess_band_choose_player_card_item/${k}.png`]);
  }
  L.push(['bandChoose', 'team_list_selected_arrow', `${bc}prefab_auto_chess_band_item/team_list_selected_arrow.png`]);
  for (const e of EMOTE_CATALOG) L.push([`emoticon/${e.dir}`, e.picId, `ui/emoticon/theme/[uc]${e.themeId}/icon/${e.picId}.png`]);
  for (const k of GUIDE_PAGES) L.push(['guide', k, `arts/guidebookpages/[pack]autochess/${k}.png`]);
  for (const r of ASCENSION_RELICS) L.push(['relic', r.id, `arts/ui/rogueliketopic/itempic/${r.id}.png`]);
  return Object.freeze(L.map((x) => Object.freeze(x)));
})();

/** Renames of research 07 `arts` groups to manifest UI groups. */
const ARTS_GROUPS = Object.freeze({
  rarityStars: 'rarity', rarityStarsYellow: 'rarityYellow', eliteIcon: 'elite', eliteIconLarge: 'eliteLarge',
  campLogo: 'campLogo', loadingIllust: 'loading', battleCommon: 'battle', act2Entry: 'entry', itemRarityBg: 'itemRarity',
});

// ---------------------------------------------------------------------------
// helpers

/**
 * One download alternative.
 * @param {string} rel path under public/assets
 * @param {string|string[]} urls
 * @param {number} [bytes] expected size
 */
function alt(rel, urls, bytes) {
  const a = { rel, urls: [].concat(urls).filter((u) => typeof u === 'string' && u), kind: kindOf(rel) };
  if (Number.isInteger(bytes) && bytes > 0) a.bytes = bytes;
  return a;
}

/** A leaf with the given alternatives (null alternatives are dropped). */
function leaf(...alts) {
  const list = alts.flat().filter((a) => a && a.urls && a.urls.length);
  return list.length ? { alts: list } : null;
}

/**
 * The download URLs of a file under sound_beta_2: the ArknightsAssets2 voice branch, then PRTS's asset server, which has
 * a new CN operator's sounds and voice days before that branch (maintainer decision 2026-12-03). Never PRTS first: its
 * files are the same sound with other encoder header bytes, so a fresh install would take every audio file from it and
 * lose the GitHub copies the browser downloads them from (public/js/resource-entries.js PRTS_AUDIO). Never PRTS for the
 * Korean or English dub: it carries the sounds and the Japanese and Chinese dubs only, and the new CN operators it stands
 * in for have no Korean dub yet — asking it would be a request that cannot succeed, on every run, for every CN-only
 * operator's Korean lines (its CDN answers a burst of requests with a script page instead of the file).
 * @param {string} path
 */
export const audioUrls = (path) => [joinUrl(RAW.aa2voice, path), ...(/^voice_(kr|en)\//.test(path) ? [] : [joinUrl(PRTS_AUDIO, path)])];

/** One operator voice line: charword voiceAsset ('char_263_skadi/CN_023') → `audio/voice/<lang>/<charId>/cn_023.mp3`. */
function voiceAlt(asset, lang) {
  const [charId, voiceId] = String(asset).split('/');
  if (!charId || !voiceId || !/^[a-z0-9_]+$/i.test(charId) || !/^[a-z]{2}_\d+$/i.test(voiceId)) return null;
  const file = `${charId}/${voiceId.toLowerCase()}.mp3`;
  return alt(`audio/voice/${lang}/${file}`, audioUrls(`${VOICE_DIRS[lang]}/${file}`));
}

/** Sound path under sound_beta_2 → alternative under public/assets/audio/<sub>. */
function soundAlt(path, sub = 'sfx') {
  const rel = `audio/${sub}/` + path.split('/').map(safeName).join('/');
  return alt(rel, audioUrls(path));
}

/** The first bank of `names` with sounds (local patch). */
function firstBank(audio, names) {
  for (const n of names) { const p = audio.bank(n); if (p && p.length) return p; }
  return [];
}

/** 2026-10-10: sound leaf → the path list it was built from (skill-mode-sfx.mjs bankPlayTable: sfx.bank). */
const leafPaths = new WeakMap();
/**
 * 2026-11-11: the BGM of the other 卫戍协议 seasons (shared/seasons.js ids), where it differs from the default season's
 * (public/js/audio.js resolveBgm reads `audio.seasonBgm[<season>]` first). 规程 (act3autochess), from its CN level files'
 * `bgmEvent` and its activity's lobby bank: its own lobby track (`sys.ON_ACTIVITY_LOADED.act3autochess`); the 开战 tracks
 * by round as the default's (`combatAlts` in the same order: [0] the late rounds — levels h01–h06 `act3mainss_bat2` —,
 * [1] rounds 1–7 — levels 01–07 `chernobog`); its new bosses' levels `act3autochess_boss` (假想敌：械 / 茧 / 鳍 h07_08–10
 * = boss_11–13, 矩兽 h07_11 = boss_17) and the 隐秘核心 `act3autochess_hideBoss` (h08_04–06 = boss_14–16; boss ids:
 * data/seasons/act3autochess/bosses.json). Its other bosses' levels, the prep maps (`act1autochess_shop`) and 联防
 * (`corrosion`) keep the default's tracks.
 */
export const SEASON_BGM = Object.freeze({
  act3autochess: Object.freeze({
    lobby: 'sys.ON_ACTIVITY_LOADED.act3autochess',
    combatAlts: Object.freeze(['battle.ON_GAME_READY.act3mainss_bat2', 'battle.ON_GAME_READY.chernobog']),
    bossBgm: Object.freeze({
      boss_11: 'battle.ON_GAME_READY.act3autochess_boss', boss_12: 'battle.ON_GAME_READY.act3autochess_boss',
      boss_13: 'battle.ON_GAME_READY.act3autochess_boss', boss_17: 'battle.ON_GAME_READY.act3autochess_boss',
      boss_14: 'battle.ON_GAME_READY.act3autochess_hideBoss', boss_15: 'battle.ON_GAME_READY.act3autochess_hideBoss',
      boss_16: 'battle.ON_GAME_READY.act3autochess_hideBoss',
    }),
  }),
});
/**
 * The CN banks of SEASON_BGM an older cached audio_data.json lacks (CN `bgmBanks`, 2026-11-08: a loop each, no intro),
 * as the asset ids the table gives — read only when the index has no bank of that name.
 */
export const SEASON_BGM_BANKS = Object.freeze({
  'sys.ON_ACTIVITY_LOADED.act3autochess': 'Audio/Sound_Beta_2/Music/act3autochess/m_sys_act3autochess_loop',
  'battle.ON_GAME_READY.act3autochess_boss': 'Audio/Sound_Beta_2/Music/act3autochess/m_boss1_act3autochess_loop',
  'battle.ON_GAME_READY.act3autochess_hideBoss': 'Audio/Sound_Beta_2/Music/act3autochess/m_boss2_act3autochess_loop',
});

function soundLeaf(paths, sub = 'sfx', max = 4) {
  const l = leaf((paths || []).slice(0, max).map((p) => soundAlt(p, sub)));
  if (l && typeof l === 'object' && Array.isArray(paths)) leafPaths.set(l, paths);
  return l;
}

/**
 * A dub's bank (docs/rules/audio.md 「더빙 효과음」: `voice_kr/char_1012_skadi2/fx_025_3.mp3` …) → one leaf per file under
 * `audio/voice/<lang>/<charId>/`, beside the dub's voice lines (the background download keeps the chosen dub only:
 * public/js/voice.js voiceWanted); several files stay a list (different lines: the client draws one, as the bank's equal
 * weights do), one file a leaf. Paths outside the dub's folder are left out.
 */
function dubLeaf(paths, lang) {
  const dir = VOICE_DIRS[lang];
  const leaves = [...new Set((paths || []).filter((p) => typeof p === 'string' && p.startsWith(`${dir}/`)))]
    .map((p) => leaf(alt(`audio/voice/${lang}/` + p.slice(dir.length + 1).split('/').map(safeName).join('/'), audioUrls(p))))
    .filter(Boolean);
  for (const l of leaves) if (Array.isArray(paths)) leafPaths.set(l, paths); // its bank's play values (sfx.bank)
  return leaves.length > 1 ? leaves : leaves[0] ?? null;
}

/**
 * A unit's SFX roles (pickUnitSfx) → { roles: { attack?, hit?, die?, born? } sound leaves, mix: { [role]: { p?, vol? } }
 * | null } — the official play chance / volume of each role's bank (audio.mjs bankMix; community report #30: 猎狗's
 * attack bank is 80 % silence). The caller stores `mix` last in the unit's entry (sfx.units[id].mix).
 */
function unitSounds(audio, sfx) {
  const roles = {};
  let mix = null;
  for (const r of ['attack', 'on', 'hit', 'die', 'born']) { // 2026-10-10: + on (START and ON both sound)
    if (!sfx[r]) continue;
    roles[r] = soundLeaf(sfx[r]);
    const m = typeof audio.mixOf === 'function' ? audio.mixOf(sfx[r]) : null;
    if (m) (mix || (mix = {}))[r] = m;
  }
  return { roles, mix };
}

/**
 * 2026-12-08, docs/rules/audio.md 「소환물·장치의 죽음 소리」: Character.PlayAudioSignal keys an operator's / summon's
 * ON_UNIT_BORN (bit 1 of its prefab's `_useIdForAudioSignalMask`, local-char-audio.json `idSig`) and ON_UNIT_DEAD (bit 2)
 * by its own id when the bit is set, else by its class (`battle.ON_UNIT_BORN.char` / `.token`, `ON_UNIT_DEAD.…`), and the
 * middleware plays a missing bank as nothing. So a unit keyed by its own id without a bank is silent there (`bornOff`:
 * 안젤리나 더 멜로우 위시, 사막의 오벨리스크 …; `dieOff`: W's 此面向敌), and one keyed by its class drops its own bank
 * (and a dub of it, skill-mode-sfx.mjs dubbedSfx). A skill whose prefab overrides the signal id (`idSkill`: AppearSkill
 * `_overrideAudioSignalId`, 槐琥 S1) keys them by the skill id instead — not built: the generation stops on it.
 * Call it on the pickUnitSfx result before unitSounds / unitGroups; store the flags in the unit's entry.
 * @param {Record<string, unknown>} sfx @param {string} id @param {any} ca its local-char-audio.json entry
 * @returns {{ bornOff: boolean, dieOff: boolean }} the signal is the unit's own and has no bank
 */
function ownIdSignals(sfx, id, ca) {
  if (!ca) return { bornOff: false, dieOff: false };
  if (typeof ca.idSig !== 'number') {
    throw new Error(`${id}: its tools/assets/local-char-audio.json entry has no idSig (_useIdForAudioSignalMask) — re-extract it: `
      + `.venv-extract/bin/python tools/local-extract/char_audio.py --id ${id} (docs/rules/audio.md 「소환물·장치의 죽음 소리」)`);
  }
  if ((ca.idSig & 3) && Array.isArray(ca.idSkill) && ca.idSkill.length) {
    throw new Error(`${id}: skill ${ca.idSkill.join(', ')} overrides its own-id sound signal (AppearSkill _overrideAudioSignalId: `
      + `ON_UNIT_BORN / ON_UNIT_DEAD keyed by the skill id) — build that per skill first (docs/rules/audio.md 「소환물·장치의 죽음 소리」)`);
  }
  if (!(ca.idSig & 1)) delete sfx.born;
  if (!(ca.idSig & 2)) delete sfx.die;
  return { bornOff: !!(ca.idSig & 1) && !sfx.born, dieOff: !!(ca.idSig & 2) && !sfx.die };
}

/**
 * 2026-12-26, docs/rules/audio.md 「소환물·장치의 죽음 소리」: the sfx.kit key of the sound a model's Born clip carries (its
 * AudioWhenPlayAnimation, local-char-audio.json `clipSig`: 안젤리나 더 멜로우 위시), sounded wherever the unit is born — in
 * battle and as a prep piece (public/js/audio.js _bornClip). The generation stops on a signal no kit key names.
 * @param {string} id @param {any} ca its local-char-audio.json entry
 * @returns {string | null}
 */
function bornClipKey(id, ca) {
  const signal = ca?.clipSig?.Born;
  if (!signal) return null;
  const bank = `battle.ON_PLAY_ANIMATION.${signal}`;
  const key = Object.keys(KIT_HIT_BANKS).find((k) => KIT_HIT_BANKS[k] === bank);
  if (!key) throw new Error(`${id}: its Born clip sounds ${bank}, which no key of tools/assets/kit-sfx.mjs KIT_HIT_BANKS names — add one`);
  return key;
}

/** Expected bytes for a 07 {url, bytes} record when it matches `url`. */
function bytesOf(rec, url) {
  return rec && typeof rec === 'object' && rec.url === url && Number.isInteger(rec.bytes) ? rec.bytes : undefined;
}

/** Local file stem for a skeleton URL or file name ('…/char_102_texas.skel' → 'char_102_texas'). */
function skelStem(urlOrName) {
  return safeName(urlBase(urlOrName).replace(/\.skel$/i, ''));
}

/** Collect every enemy key referenced under a wave/branch structure. */
function walkKeys(node, add) {
  if (Array.isArray(node)) { for (const x of node) walkKeys(x, add); return; }
  if (node && typeof node === 'object') {
    if (typeof node.key === 'string') add(node.key);
    for (const v of Object.values(node)) walkKeys(v, add);
  }
}

/**
 * A research-07-shaped operator record of a character research 07 does not list (the 自选 owned-6★ picks): every URL
 * from the patterns of 07-assets.json `meta.patterns` — avatar / portrait (E0–E1 and E2), the default-skin battle Spine
 * Front / Back, the skill icons, the sub-profession icon. No expected byte counts (the downloader validates the files);
 * a file the mirrors lack is a miss the client falls back from (the E2 art to the E0–E1 one, a missing Back to Front).
 * @param {string} id charId
 * @param {{ subProfessionId?: string|null, nationId?: string|null, skills?: Array<{ index: number, skillId: string, iconId?: string|null }> }} x
 */
export function patternOperator(id, x = {}) {
  const sp = (side) => {
    const b = `${RAW.fexli}spine/${id}/${id}/${side}/${id}`;
    return { skel: `${b}.skel`, atlas: `${b}.atlas`, png: `${b}.png` };
  };
  return {
    name: x.name ?? null, subProfessionId: x.subProfessionId ?? null, nationId: x.nationId ?? null, chess: [],
    avatar: { e0e1: { url: `${RAW.yuanyan}avatar/${id}.png` }, e2: { url: `${RAW.yuanyan}avatar/${id}_2.png` } },
    portrait: { e0e1: { url: `${RAW.yuanyan}portrait/${id}_1.png` }, e2: { url: `${RAW.yuanyan}portrait/${id}_2.png` } },
    skills: (x.skills || []).map((s) => ({
      index: s.index, skillId: s.skillId, iconId: s.iconId || s.skillId,
      icon: { url: `${RAW.yuanyan}skill/skill_icon_${encodeURIComponent(s.iconId || s.skillId)}.png` },
    })),
    battleSpine: { front: sp('Front'), back: sp('Back'), note: null },
    subProfessionIcon: x.subProfessionId ? joinUrl(RAW.aa2, `arts/ui/subprofessionicon/sub_${x.subProfessionId}_icon.png`) : null,
  };
}

// ---------------------------------------------------------------------------
// id sets

/**
 * Per-charId skill indices used by the pool (0-based; primary first).
 * @param {any} ops03 docs/research/03-operators.json
 * @returns {Map<string, number[]>}
 */
export function skillIndicesByChar(ops03) {
  const primary = new Map();
  const all = new Map();
  const add = (id, idx, isPrimary) => {
    if (typeof id !== 'string' || !Number.isInteger(idx) || idx < 0) return;
    if (!all.has(id)) all.set(id, new Set());
    all.get(id).add(idx);
    if (isPrimary && !primary.has(id)) primary.set(id, idx);
  };
  const chess = Array.isArray(ops03?.chess) ? ops03.chess : [];
  for (const c of chess) if (c.charId) add(c.charId, c.defaultSkillIndex, !c.isGolden);
  for (const c of chess) if (c.backup?.charId) add(c.backup.charId, c.backup.skillIndex, true);
  const out = new Map();
  for (const [id, set] of all) {
    const p = primary.has(id) ? primary.get(id) : Math.min(...set);
    out.set(id, [p, ...[...set].filter((i) => i !== p).sort((a, b) => a - b)]);
  }
  return out;
}

/**
 * Every enemy id that can appear in an act2autochess match.
 * @param {{ assets07:any, enemies05:any, maps05:any, ops03?:any }} r
 *   ops03 (optional): enemy units spawned by operator kits (e.g. 隐德来希's S3 summons
 *   `enemy_5601_entlec` 心烛 via a talent blackboard `take_extra_enemy_key`)
 * @returns {string[]} sorted ids
 */
export function collectEnemyIds({ assets07, enemies05, maps05, ops03 }) {
  const known = (id) => !!(enemies05?.enemies?.[id] || assets07?.enemies?.[id]);
  const set = new Set(Object.keys(assets07?.enemies || {}));
  const add = (k) => { if (typeof k === 'string' && /^enemy_\d+_[a-z0-9_]+$/i.test(k)) set.add(k); };
  for (const c of Array.isArray(ops03?.chess) ? ops03.chess : []) {
    const kit = JSON.stringify([c?.skill ?? null, c?.talents ?? null, c?.tokens ?? null]);
    for (const m of kit.match(/enemy_\d+_[a-z0-9_]+/gi) || []) add(m);
  }
  for (const lv of Object.values(maps05?.roundLevels || {})) {
    const usedBy = Array.isArray(lv?.usedBy) ? lv.usedBy : [];
    if (usedBy.length && usedBy.every((u) => String(u).startsWith('mode_training'))) continue; // tutorial is out of scope
    for (const ref of lv?.enemyDbRefs || []) add(Array.isArray(ref) ? ref[0] : ref);
    walkKeys(lv?.waves, add);
    walkKeys(lv?.branches, add);
  }
  for (const b of Object.values(enemies05?.bosses || {})) { add(b?.enemyId); for (const s of b?.spawns || []) add(s); }
  // Closure over summons: randomEnemyAttribute spawns + `enemy_key` blackboard references.
  let changed = true;
  while (changed) {
    changed = false;
    for (const id of [...set]) {
      const e = enemies05?.enemies?.[id];
      if (!e) continue;
      const refs = new Set(e.ac?.rand?.spawns || []);
      for (const m of JSON.stringify([e.skills ?? null, e.talent ?? null]).match(/enemy_\d+_[a-z0-9_]+/gi) || []) refs.add(m);
      for (const r of refs) if (!set.has(r) && known(r)) { set.add(r); changed = true; }
    }
  }
  return [...set].sort();
}

// ---------------------------------------------------------------------------
// plan

/**
 * Build the asset plan.
 * @param {object} p
 * @param {any} p.assets07 docs/research/07-assets.json
 * @param {any} p.ops03 docs/research/03-operators.json
 * @param {any} p.enemies05 docs/research/05-enemies.json
 * @param {any} p.maps05 docs/research/05-maps.json
 * @param {ReturnType<import('./audio.mjs').indexAudio>} p.audio indexed audio_data.json
 * @param {any} p.modelsData Ark-Models models_data.json
 * @param {any} [p.charword] parsed excel/charword_table.json — the operators' official voice slots (voice)
 * @param {string} [p.voiceLang] voice dump to plan: cn (default) | jp | en | kr
 * @param {Iterable<string>|null} [p.voiceSlots] which voice slots to plan: VOICE_BATTLE_SLOTS (default) plans only the
 *   lines a battle can play, null plans every slot of audio.mjs VOICE_SLOTS (`--voice-all`). The prep-only slots
 *   (干员报到 / 编入队伍 / 任命队长) are never requested by the client and cost 360 files / 19.3 MB of downloads.
 * @param {string[]} [p.extraEnemyIds] more enemy ids that can spawn (e.g. keys of data/enemies.json)
 * @param {string[]} [p.extraTokenIds] more token ids (e.g. token_* keys of data/tokens.json)
 * @param {Record<string,string>} [p.extraHandbook] enemyId → handbook/model id (e.g. from data/bosses.json)
 * @param {Record<string, import('./spine.mjs').LocalSpineMeta>} [p.localEnemySpines] metadata of the enemy models the
 *   local client has (the committed tools/assets/local-enemy-spines.json, never the disk): each planned enemy listed
 *   gets `spineLocal` = { group: 'spine/enemy/<id>', ...meta } beside its web `spine`
 * @param {Record<string, import('./spine.mjs').LocalSpineMeta>} [p.localTokenSpines] the same for the token (summon)
 *   models (tools/assets/local-token-spines.json): each planned token listed gets `spineLocal` = { group:
 *   'spine/token/<id>', ...meta } beside its web `spine`, if any (most have none: the client drew the avatar)
 * @param {Record<string, import('./spine.mjs').LocalSpineMeta>} [p.localItemSpines] the equipment models of the local client
 *   (tools/assets/local-item-spines.json, trapId → meta): `itemSpines[trapId]` = { group: 'spine/item/<trapId>', ...meta }
 * @param {Record<string, any>} [p.extraOperators] charId → { subProfessionId, nationId, skills: [{ index, skillId, iconId }] }
 *   of characters research 07 does not list (the 自选 owned-6★ picks, data/backups.json `units`): planned like the pool
 *   operators from patternOperator
 * @param {string[]} [p.cardOperators] charIds that only a waiting-room seat card shows (shared/cardOperators.js
 *   CARD_EXTRA_OPERATORS): `chars[id]` = its avatar, portrait and battle Front model (the 协议启动！ screen) from
 *   patternOperator, no Back model, skills or sounds
 * @param {string[]} [p.moduleTypes] module type icon ids (`typeIcon`, e.g. 'sol-x') → manifest `modules[typeIcon]`, the
 *   official type icon (arts/ui/uniequiptype) the 干员调配 / 自选 module tiles draw when the local-client art lacks it
 * @param {string[]} [p.itemSkillIcons] the equipment's skill icon ids (data items `skillIconId`) → manifest `skills[iconId]`
 * @returns {{ template: any, models: Map<string, any>, notes: string[] }}
 */
export function buildPlan({ assets07, ops03, enemies05, maps05, audio, modelsData, charword = null, voiceLang = 'cn',
  voiceSlots = VOICE_BATTLE_SLOTS,
  extraEnemyIds = [], extraTokenIds = [], extraHandbook = {}, localEnemySpines = {}, localTokenSpines = {}, localItemSpines = {}, extraOperators = {}, cardOperators = [],
  moduleTypes = [], itemSkillIcons = [], statsTemplate = [], charModes = loadCharModes(), charAudio = loadCharAudio(), tokenSkills = loadTokenSkills(), enemySkillCasts = loadEnemySkillCasts(), skillCast = loadSkillCast(), skillBegin = loadSkillBegin() }) { // local patch: charModes, charAudio (2026-10-10)
  const notes = [];
  /** @type {Map<string, any>} */
  const models = new Map();
  const skillIdx = skillIndicesByChar(ops03);

  // --- Spine model helpers -------------------------------------------------
  const addModel = (key, def) => { if (!models.has(key)) models.set(key, { key, ...def }); return { model: key }; };
  const fexliModel = (key, kind, dir, rec, skillIndices) => {
    // rec: 07 { skel:{url,bytes}|url|url[], atlas, png } — arrays are candidate folders (same order for all three)
    const us = (x) => (Array.isArray(x) ? x : [typeof x === 'string' ? x : x?.url]).filter((v) => typeof v === 'string' && v);
    const b = (x) => (x && typeof x === 'object' && !Array.isArray(x) ? x.bytes : undefined);
    if (!us(rec?.skel).length || !us(rec?.atlas).length || !us(rec?.png).length) return null;
    const stem = skelStem(us(rec.skel)[0]);
    return addModel(key, {
      kind, dir, pma: false, skillIndices,
      baseUrl: urlDir(us(rec.atlas)[0]),
      skel: alt(`${dir}${stem}.skel`, us(rec.skel), b(rec.skel)),
      // pixi-spine finds the atlas by swapping the .skel extension: keep the same stem.
      atlas: { ...alt(`${dir}${stem}.atlas`, us(rec.atlas), b(rec.atlas)), mutable: true },
      pngs: [alt(dir + safeName(urlBase(us(rec.png)[0])), us(rec.png), b(rec.png))],
    });
  };

  // --- operators -----------------------------------------------------------
  const chars = {};
  const skills = {};
  const skillsById = {};
  const unitsSfx = {};
  const kitBanks = new Set(Object.values(KIT_HIT_BANKS)); // castCues: a bank a kit key sounds at the kit's moment
  const known = assets07?.operators || {};
  const extraOps = {};
  for (const [id, x] of Object.entries(extraOperators || {})) if (/^char_\d+_[a-z0-9]+$/i.test(id) && !known[id]) extraOps[id] = patternOperator(id, x);
  const operators = { ...known, ...extraOps };
  const charIds = Object.keys(operators).sort();
  for (const id of charIds) {
    const o = operators[id];
    // DESIGN §16 operator loadouts: any skill of the character can be equipped — the icons, skill SFX and Spine skill
    // clips of every skill index (the pool's primary index first, as before)
    const idx0 = skillIdx.get(id) || [0];
    const idx = [...idx0, ...(o.skills || []).map((k) => k.index).filter((i) => Number.isInteger(i) && i >= 0 && !idx0.includes(i)).sort((a, b) => a - b)];
    const c = {};
    c.avatar = leaf(alt(`char/avatar/${id}.png`, o.avatar?.e0e1?.url, o.avatar?.e0e1?.bytes));
    if (o.avatar?.e2?.url) c.avatarE2 = leaf(alt(`char/avatar/${id}_2.png`, o.avatar.e2.url, o.avatar.e2.bytes));
    c.portrait = leaf(alt(`char/portrait/${id}_1.png`, o.portrait?.e0e1?.url, o.portrait?.e0e1?.bytes));
    if (o.portrait?.e2?.url) c.portraitE2 = leaf(alt(`char/portrait/${id}_2.png`, o.portrait.e2.url, o.portrait.e2.bytes));
    c.spine = {};
    const front = fexliModel(`op:${id}:front`, 'op', `spine/op/${id}/front/`, o.battleSpine?.front, idx);
    if (front) c.spine.front = front; else notes.push(`${id}: no Front battle Spine in research data`);
    const back = fexliModel(`op:${id}:back`, 'op', `spine/op/${id}/back/`, o.battleSpine?.back, idx);
    if (back) c.spine.back = back;
    chars[id] = c;
    // skill icons (+ skill SFX) of every skill index; normal-mode attack / impact sounds only (a ranged operator's own
    // projectile banks projectile_chr_<name> as fallbacks — user playtest #4 item 6, audio.mjs pickUnitSfx)
    const short = id.replace(/^char_\d+_/, '');
    // local patch (maintainer report 2026-10-07): an operator with known modes sounds its normal attack from its Default mode
    // only (skill-mode-sfx.mjs defaultModeBanks: 银灰 S3's p_atk_silver_n rang on every attack), and the Default mode's own
    // projectiles (charpack _projectileKey: 银灰 projectile_svrash) come before the name guess
    const info = charModes[id];
    const defProj = Array.isArray(info?.proj?.[0]) ? info.proj[0] : [];
    const proj = {
      born: firstBank(audio, [...defProj.map((k) => `battle.ON_PROJECTILE_BORN.${k}`), `battle.ON_PROJECTILE_BORN.projectile_chr_${short}`]),
      // local patch: a projectile named <name>_default (维什戴尔's normal shot) when there is no plain one
      hit: firstBank(audio, [...defProj.flatMap((k) => [`battle.ON_PROJECTILE_HIT.${k}`, `battle.ON_PROJECTILE_REACH.${k}`]),
        `battle.ON_PROJECTILE_HIT.projectile_chr_${short}`, `battle.ON_PROJECTILE_HIT.projectile_chr_${short}_default`]) };
    const sfx = pickUnitSfx(defaultModeBanks(audio.unitBanks.get(id), info), { operator: true, defaultZero: !!info, projectile: proj });
    const { bornOff, dieOff } = ownIdSignals(sfx, id, charAudio[id]);
    const { roles: u, mix } = unitSounds(audio, sfx);
    if (bornOff) u.bornOff = 1;
    if (dieOff) u.dieOff = 1;
    const bornK = bornClipKey(id, charAudio[id]);
    if (bornK) u.bornK = bornK;
    const skillSfx = {};
    const skillPaths = {}; // local patch: start sound paths per index (their mixer groups, skill-mode-sfx.mjs unitGroups)
    const skillMix = {}; // local patch: their bank mix (audioOfficial.js officialGain: skill start volume)
    // 2026-11-28, docs/rules/audio.md 「스킬 시전 능력 소리」: a start bank of several files, one drawn by weight (丰川祥子 S1 d1 / d2 / d3)
    const skillOr = {};
    for (const i of idx) {
      const s = (o.skills || []).find((k) => k.index === i);
      if (!s) { notes.push(`${id}: skill index ${i} missing in research data`); continue; }
      const iconId = s.iconId || s.skillId;
      if (s.icon?.url && !skills[iconId]) skills[iconId] = leaf(alt(`skill/${safeName(iconId)}.png`, s.icon.url, s.icon.bytes));
      if (s.skillId) skillsById[s.skillId] = iconId;
      const ss = skillStartSounds(audio, s.skillId); // local patch: + ON_ABILITY_* / ON_CUSTOM_TRIGGER fallbacks (skill-sfx.mjs)
      if (ss?.length) { skillSfx[String(i)] = soundLeaf(ss); skillPaths[String(i)] = ss; } // local patch: skillPaths
      const sm = ss?.length && typeof audio.mixOf === 'function' ? audio.mixOf(ss) : null; // local patch: its bank volume
      if (sm) skillMix[String(i)] = sm;
      const so = ss?.length ? bankOr(audio, skillStartBank(audio, s.skillId), soundLeaf) : null;
      if (so) skillOr[String(i)] = so;
    }
    const primarySkill = skillSfx[String(idx[0])];
    if (primarySkill) u.skill = primarySkill;
    // local patch (maintainer report 2026-10-08 「望 S3 전용 사운드가 안나와」): one sounding skill that is not the pool's primary
    // index (望: only S3 skchr_wang_3 has ON_SKILL_START p_skill_stwctp_s) was dropped — neither `skill` nor `skills`
    // 2026-11-03: an operator with several skills always lists them — a skill without a start bank of its own sounds none
    // (薇薇安娜 S3 rang S1's p_atk_shdswrd_dcast as the unit's `skill`)
    if (Object.keys(skillSfx).length && (idx.length > 1 || !primarySkill)) u.skills = skillSfx;
    if (mix) u.mix = mix;
    // local patch: skill-mode attack / impact sounds and the mixer groups (tools/assets/skill-mode-sfx.mjs)
    // 2026-11-28, docs/rules/audio.md 「스킬 시전 능력 소리」: a CastSkill whose start sound is its ability's START sounds it as it
    // casts (CastSkill.DoCast), whatever its attacks do — never held for the skill's end (deferStart)
    const castStart = (sid) => skillCast[sid]?.cls === 'cast' && audio.bank(`battle.ON_ABILITY_START.${sid}`) === skillStartSounds(audio, sid);
    const modes = skillModes(audio, id, (o.skills || []).filter((k) => idx.includes(k.index)), charModes[id], soundLeaf, (sid, e) => skillStartIsFallback(audio, sid) && !castStart(sid) && (skillStartSounds(audio, sid) ?? []).some((p) => modeNamesFile(e, p)), charAudio[id], skillCast);
    if (modes) u.modes = modes;
    // 2026-10-10, docs/rules/audio.md 「공격 소리 신호」: the Default mode's attack signals (START at the swing, ON
    // and the projectiles' BORN at the strike, HIT / REACH on the hit — variants, melee / ranged), the skills' own damage, the
    // spine events (skill-mode-sfx.mjs soundSet / skillHitCues / spineCues)
    if (charAudio[id]) {
      const set = soundSet(audio, id, charAudio[id], 0, soundLeaf);
      if (set.cues.length) u.cues = set.cues;
      if (set.sel) u.sel = set.sel;
      const kd = {};
      for (const k of (o.skills || []).filter((x) => idx.includes(x.index))) {
        const c = skillHitCues(audio, k.skillId, charAudio[id].skillProj?.[k.index], soundLeaf, skillCast[k.skillId]?.hit);
        if (c.length) kd[String(k.index)] = c;
      }
      if (Object.keys(kd).length) u.kd = kd;
      // 2026-11-13: the modes a 傀儡师's <替身> form holds (结城理's personas, skill-mode-sfx.mjs heldModeSets)
      const hm = heldModeSets(audio, id, charAudio[id], info?.modes, soundLeaf);
      if (hm) u.hm = hm;
    }
    const spine = spineCues(audio, id, soundLeaf);
    if (spine) u.spine = spine;
    const grp = unitGroups(audio, sfx, skillPaths);
    if (grp) u.grp = grp;
    if (Object.keys(skillMix).length) u.skillMix = skillMix;
    if (Object.keys(skillOr).length) u.skillOr = skillOr;
    const loops = skillLoops(audio, id, (o.skills || []).filter((k) => idx.includes(k.index)), soundLeaf, skillPaths); // local patch
    if (loops) u.loops = loops;
    const extras = skillExtras(audio, id, (o.skills || []).filter((k) => idx.includes(k.index)), soundLeaf, skillPaths); // local patch
    if (extras) u.extras = extras;
    // 2026-10-29, docs/rules/audio.md 「스킬 시전 능력 소리」: a CastSkill's own ability signals (skill-mode-sfx.mjs castCues)
    const cc = castCues(audio, (o.skills || []).filter((k) => idx.includes(k.index)), skillCast, soundLeaf, skillPaths, kitBanks);
    if (cc) u.castCues = cc;
    // 2026-11-28: a CastSkill without a mode keeps those banks (and its START start sound) out of its skill's attack cues, which
    // sound only its cast's strike (`cast: 1`) — its other attacks are the Default's
    const ownCast = (o.skills || []).filter((k) => idx.includes(k.index) && skillCast[k.skillId]?.cls === 'cast' && !(info && skillModeIndex(info.modes, k.index, info.skillMode) > 0));
    if (modes && ownCast.length) {
      dropCastCues(modes, cc, Object.fromEntries(ownCast.filter((k) => castStart(k.skillId)).map((k) => [String(k.index), skillSfx[String(k.index)]])), (i) => ownCast.some((k) => k.index === i));
    }
    // 2026-11-12, docs/rules/audio.md 「스킬 효과음」: the begin clip a 'state' cast plays before its skill ability is cast — the
    // ability's START (extras, castCues 's') sounds that long after the 'skill' event (skill-mode-sfx.mjs skillBeginLeads)
    const begin = skillBeginLeads((o.skills || []).filter((k) => idx.includes(k.index)), skillBegin,
      (i) => !!extras?.[String(i)]?.length || !!cc?.[String(i)]?.some((c) => c.at === 's'));
    if (begin) u.begin = begin;
    const ends = skillEnds(audio, (o.skills || []).filter((k) => idx.includes(k.index)), soundLeaf, id, charModes[id], charAudio[id]); // 2026-10-10: skill-end banks (2026-10-29: + the end mode's)
    if (ends) u.ends = ends;
    // docs/rules/audio.md 「더빙 효과음」: the deploy / skill-start banks a dub replaces (浊心斯卡蒂), in the planned dubs
    const dub = dubbedSfx(audio, id, (o.skills || []).filter((k) => idx.includes(k.index)), [voiceLang, ...Object.values(VOICE_TWINS)], dubLeaf);
    // a dub replaces the bank of the signal played: an operator deployed as `ON_UNIT_BORN.char` (ownIdSignals) never sounds its own
    if (dub && charAudio[id] && !(charAudio[id].idSig & 1)) {
      for (const [lang, d] of Object.entries(dub)) { delete d.born; if (!Object.keys(d).length) delete dub[lang]; }
    }
    if (dub && Object.keys(dub).length) u.dub = dub;
    if (Object.keys(u).length) unitsSfx[id] = u;
  }
  const cardOnly = new Set();
  for (const id of cardOperators) {
    if (chars[id] || !/^char_\d+_[a-z0-9]+$/i.test(id)) continue;
    cardOnly.add(id);
    const o = patternOperator(id);
    chars[id] = { avatar: leaf(alt(`char/avatar/${id}.png`, o.avatar.e0e1.url)), portrait: leaf(alt(`char/portrait/${id}_1.png`, o.portrait.e0e1.url)) };
    // its battle Front model too (maintainer decision 2026-11-28): the 协议启动！ screen draws a player's card operator
    // (public/js/ui/battleReady.js) — the fexli files the other operators come from; no Back, skills or sounds
    const front = fexliModel(`op:${id}:front`, 'op', `spine/op/${id}/front/`, o.battleSpine.front, [0]);
    if (front) chars[id].spine = { front };
  }

  // --- tokens --------------------------------------------------------------
  const chessById = new Map((ops03?.chess || []).map((c) => [c.chessId, c]));
  const tokens = {};
  const tokenIds = new Set(Object.keys(assets07?.tokens || {}));
  // token_* summons and trap_* stage tokens (a leader's 子代 trap_039_dstnta: an enemy-side unit, the model a token's)
  for (const id of extraTokenIds) if (typeof id === 'string' && /^(token|trap)_\d+_[a-z0-9_]+$/i.test(id)) tokenIds.add(id);
  for (const id of [...tokenIds].sort()) {
    // Tokens unknown to research 07: default avatar/Spine locations (misses are tolerated).
    const t = assets07?.tokens?.[id] ?? {
      avatar: { url: `${RAW.yuanyan}avatar/${id}.png` },
      battleSpineDefault: null,
      battleSpineSkinVariantsOnly: [id],
    };
    const usedBy = ops03?.tokensUsedByPool?.[id]?.usedByChess || [];
    const ownerChess = usedBy.map((cid) => chessById.get(cid)).find(Boolean);
    const entry = { owner: ownerChess?.charId || ownerChess?.backup?.charId || null };
    entry.avatar = t.avatar?.url ? leaf(alt(`token/avatar/${id}.png`, t.avatar.url, t.avatar.bytes)) : null;
    let model = null;
    if (t.battleSpineDefault) {
      model = fexliModel(`token:${id}`, 'token', `spine/token/${id}/`, t.battleSpineDefault, [0]);
    } else if (Array.isArray(t.battleSpineSkinVariantsOnly) && t.battleSpineSkinVariantsOnly.length) {
      // Skin-variant models live in a `Spine/` folder, or `Front/` for directional ones.
      const v = t.battleSpineSkinVariantsOnly[0];
      const bases = ['Spine', 'Front'].map((f) => `${RAW.fexli}spine/${encodeURIComponent(id)}/${encodeURIComponent(v)}/${f}/${encodeURIComponent(v)}`);
      model = fexliModel(`token:${id}`, 'token', `spine/token/${id}/`, {
        skel: bases.map((b) => b + '.skel'), atlas: bases.map((b) => b + '.atlas'), png: bases.map((b) => b + '.png'),
      }, [0]);
      if (model) entry.spineVariant = v;
    }
    entry.spine = model;
    // the official model from the local client, drawn instead of the avatar (or of `spine`) when extracted (optional)
    const loc = localTokenSpines && Object.hasOwn(localTokenSpines, id) ? localTokenSpines[id] : null;
    if (loc && typeof loc === 'object') {
      entry.spineLocal = literal({ group: `spine/token/${id}`, ...loc });
      notes.push(`${id}: official Spine from the local client when extracted (spineLocal)`);
    }
    tokens[id] = entry;
    const tokenSfx = pickUnitSfx(audio.unitBanks.get(id)); // local patch: kept for its mixer groups
    const { bornOff, dieOff } = ownIdSignals(tokenSfx, id, charAudio[id]);
    const { roles: u, mix } = unitSounds(audio, tokenSfx);
    if (bornOff) u.bornOff = 1;
    if (dieOff) u.dieOff = 1;
    if (mix) u.mix = mix;
    const tokenGrp = unitGroups(audio, tokenSfx); if (tokenGrp) u.grp = tokenGrp; // local patch
    // 2026-10-10, docs/rules/audio.md 「공격 소리 신호」: a summon's attack signals from its own Default mode (유동체's
    // modes start with Recharge) and its skill's start sound
    const ta = charAudio[id];
    if (ta) {
      const set = soundSet(audio, id, ta, Math.max(0, (ta.modes || []).indexOf('Default')), soundLeaf);
      if (set.cues.length) u.cues = set.cues;
      if (set.sel) u.sel = set.sel;
      // 2026-10-11: its other modes by name (`tm`, 유동체's Melee / Range / Range_S2 / Melee_S3 — public/js/audio.js)
      const tm = tokenModeSets(audio, id, ta, soundLeaf, set);
      if (tm) u.tm = tm;
      // 2026-11-04: its skill's own attack sounds, by its skill index (鸿雪's 打字机: the copy of her S2 / S3)
      const tsm = tokenSkillModes(audio, id, ta, soundLeaf);
      if (tsm) u.modes = tsm;
    }
    const tsk = (tokenSkills && tokenSkills[id]) || null;
    const tss = tsk ? skillStartSounds(audio, tsk) : null;
    if (tss?.length) u.skill = soundLeaf(tss);
    const tso = tss?.length ? bankOr(audio, skillStartBank(audio, tsk), soundLeaf) : null;
    if (tso) u.skillOr = { 0: tso }; // its one skill (audio.js unit 'skill': no `skills` = the one key)
    const tsp = spineCues(audio, id, soundLeaf);
    if (tsp) u.spine = tsp;
    if (Object.keys(u).length) unitsSfx[id] = u;
  }

  // --- enemies -------------------------------------------------------------
  const handbookOf = new Map();
  for (const b of Object.values(enemies05?.bosses || {})) if (b?.enemyId && b.handbookId && b.handbookId !== b.enemyId) handbookOf.set(b.enemyId, b.handbookId);
  for (const [eid, hb] of Object.entries(extraHandbook || {})) if (typeof hb === 'string' && hb !== eid && !handbookOf.has(eid)) handbookOf.set(eid, hb);
  const mdData = modelsData?.data || {};
  const enemyDir = modelsData?.storageDirectory?.Enemy || 'models_enemies';
  const pick = (v) => (Array.isArray(v) ? (v.find((x) => typeof x === 'string' && !x.includes('$')) ?? v[0]) : v);
  const arkModel = (eid) => {
    const key = eid.replace(/^enemy_/, '');
    const al = mdData[key]?.assetList;
    const skel = pick(al?.['.skel']); const atlas = pick(al?.['.atlas']); const png = pick(al?.['.png']);
    if (![skel, atlas, png].every((x) => typeof x === 'string' && x)) return null;
    const base = `${RAW.arkModels}${enemyDir}/${encodeURIComponent(key)}/`;
    const rec07 = assets07?.enemies?.[eid]?.battleSpine;
    const dir = `spine/enemy/${eid}/`;
    const stem = skelStem(skel);
    const mk = (file, r, rel) => alt(rel ?? dir + safeName(file), base + encodeURIComponent(file), bytesOf(r, base + encodeURIComponent(file)));
    return addModel(`enemy:${eid}`, {
      kind: 'enemy', dir, pma: true, skillIndices: [0], baseUrl: base,
      skel: mk(skel, rec07?.skel, `${dir}${stem}.skel`),
      atlas: { ...mk(atlas, rec07?.atlas, `${dir}${stem}.atlas`), mutable: true },
      pngs: [mk(png, rec07?.png)],
    });
  };
  const baseIdOf = (eid) => { const m = /^(enemy_\d+_[a-z0-9]+?)_\d+$/i.exec(eid); return m ? m[1] : null; };
  const enemyIdSet = new Set(collectEnemyIds({ assets07, enemies05, maps05, ops03 }));
  for (const id of extraEnemyIds) if (typeof id === 'string' && /^enemy_\d+_[a-z0-9_]+$/i.test(id)) enemyIdSet.add(id);
  // Boss handbook ids (their own icon/model ids) are addressable too.
  for (const hb of handbookOf.values()) if (/^enemy_\d+_[a-z0-9_]+$/i.test(hb)) enemyIdSet.add(hb);
  const enemyIds = [...enemyIdSet].sort();
  const enemies = {};
  for (const id of enemyIds) {
    const e = {};
    const icon07 = assets07?.enemies?.[id]?.icon;
    const iconAlts = [alt(`enemy/icon/${id}.png`, `${RAW.yuanyan}enemy/${id}.png`, bytesOf(icon07, `${RAW.yuanyan}enemy/${id}.png`))];
    for (const other of [handbookOf.get(id), baseIdOf(id)]) if (other) iconAlts.push(alt(`enemy/icon/${id}.png`, `${RAW.yuanyan}enemy/${other}.png`));
    e.icon = leaf(iconAlts);
    // Spine: own model, else alias chain (research 07 §5.6).
    let spine = arkModel(id);
    if (!spine) {
      const seen = new Set([id]);
      const queue = [ENEMY_SPINE_ALIAS[id], baseIdOf(id), handbookOf.get(id)].filter(Boolean);
      while (!spine && queue.length) {
        const cand = queue.shift();
        if (seen.has(cand)) continue;
        seen.add(cand);
        spine = arkModel(cand);
        if (spine) e.spineAliasOf = cand;
        else queue.push(...[ENEMY_SPINE_ALIAS[cand], baseIdOf(cand), handbookOf.get(cand)].filter(Boolean));
      }
      if (!spine) notes.push(`${id}: no enemy Spine upstream (client draws the icon, if any, or a glyph)`);
      else notes.push(`${id}: Spine aliased to ${e.spineAliasOf}`);
    }
    e.spine = spine;
    // the official model from the local client, drawn instead of `spine` when the extraction is installed (optional)
    const localOf = (k) => (k && localEnemySpines && Object.hasOwn(localEnemySpines, k) && typeof localEnemySpines[k] === 'object' ? localEnemySpines[k] : null);
    let loc = localOf(id), locId = id;
    // (2026-11-10) a `_2` form with no model of its own (web or local) draws its base's local one: 规程's 假想敌：械 / 鳍
    // (隐秘核心) — their prefabs' Spine renderer reads the base enemy's skeleton (tools/local-extract/extract.py ENEMY_SPINES)
    if (!loc && (!spine || e.spineAliasOf) && localOf(baseIdOf(id))) { locId = baseIdOf(id); loc = localOf(locId); }
    if (loc) {
      e.spineLocal = literal({ group: `spine/enemy/${locId}`, ...loc });
      notes.push(`${id}: official Spine from the local client when extracted (spineLocal${locId !== id ? ` of ${locId}` : ''})`);
    }
    enemies[id] = e;
    let banks = audio.unitBanks.get(id);
    for (const other of [handbookOf.get(id), e.spineAliasOf, baseIdOf(id)]) {
      if (banks?.size) break;
      if (other) banks = audio.unitBanks.get(other);
    }
    const enemySfx = pickUnitSfx(banks); // local patch: kept for its mixer groups
    const { roles: u, mix } = unitSounds(audio, enemySfx);
    if (mix) u.mix = mix;
    const enemyGrp = unitGroups(audio, enemySfx); if (enemyGrp) u.grp = enemyGrp; // local patch
    // 2026-10-10, docs/rules/audio.md 「적 소리」: the Default mode's attack signals (+ its projectile's HIT — 25
    // ranged enemies had no impact sound) and each skill ability's banks by its name (the sim names it: docs/SIM.md)
    const owner = [id, handbookOf.get(id), e.spineAliasOf, baseIdOf(id)].find((x) => x && audio.unitBanks.get(x)?.size) || id;
    const ea = charAudio[id] || charAudio[baseIdOf(id)];
    if (ea) {
      const set = soundSet(audio, owner, ea, 0, soundLeaf);
      if (set.cues.length) u.cues = set.cues;
      if (set.sel) u.sel = set.sel;
      // its other modes' attack signals (`em[n]`, public/js/audio.js enemyMode: the renderer reports the official mode)
      const em = enemyModeSets(audio, owner, ea, soundLeaf, set);
      if (em) u.em = em;
      const sk = enemySkillCues(audio, owner, ea, soundLeaf, enemySkillCasts[id]);
      if (sk) u.sk = sk;
    }
    // its Spine clip events' sounds (battle.ON_SPINE_EVENT_TRIGGER.<entity id>.<event>: the variant's own id first)
    const esp = spineCues(audio, id, soundLeaf) || (owner !== id ? spineCues(audio, owner, soundLeaf) : null);
    if (esp) u.spine = esp;
    if (Object.keys(u).length) unitsSfx[id] = u;
  }

  // --- bonds / items / bands -------------------------------------------------
  const bonds = {};
  for (const [bondId, b] of Object.entries(assets07?.bonds || {})) {
    bonds[bondId] = leaf(alt(`bond/${bondId}.png`, b.icon?.url, b.icon?.bytes), b.fallbackCampLogo ? alt(`bond/${bondId}.png`, b.fallbackCampLogo) : null);
  }
  const items = {};
  for (const [trapId, it] of Object.entries(assets07?.items || {})) items[trapId] = leaf(alt(`item/${trapId}.png`, it.icon?.url, it.icon?.bytes));
  // the equipment models of the local client (tools/assets/local-item-spines.json), drawn on the hand slots in place of
  // the icon plate when data/local-assets.json lists their files (public/js/assets.js itemSpineEntry; the plate stays
  // the fallback: a missing or failed model, the magic items whose prefab draws none)
  const itemSpines = {};
  for (const [trapId, loc] of Object.entries(localItemSpines || {}).sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0))) {
    if (loc && typeof loc === 'object' && /^trap_\d+_[a-z0-9_]+$/i.test(trapId)) itemSpines[trapId] = literal({ group: `spine/item/${trapId}`, ...loc });
  }
  // the equipment's skill icons (fetch-assets.mjs itemSkillIconIds): the official card draws the item with the icon of its
  // trap's skill (grey plate _1, gold _2), not with the bare item picture
  for (const iconId of itemSkillIcons) {
    if (!skills[iconId]) skills[iconId] = leaf(alt(`skill/${safeName(iconId)}.png`, `${RAW.yuanyan}skill/skill_icon_${encodeURIComponent(iconId)}.png`));
  }
  const bands = {};
  for (const [bandId, b] of Object.entries(assets07?.bands || {})) bands[bandId] = leaf(alt(`band/${bandId}.png`, b.icon?.url, b.icon?.bytes));

  // --- professions ----------------------------------------------------------
  const prof = { icon: {}, large: {}, battlecard: {}, sub: {} };
  for (const p of PROFESSIONS) {
    const i = assets07?.arts?.professionIcon?.[p];
    if (i) prof.icon[p] = leaf(alt(`prof/icon_${p}.png`, i));
    const l = assets07?.arts?.professionIconLargeWhite?.[p];
    if (l) prof.large[p] = leaf(alt(`prof/large_${p}.png`, l));
  }
  for (const p of [...PROFESSIONS, 'token']) {
    prof.battlecard[p] = leaf(alt(`prof/battlecard_${p}.png`, joinUrl(RAW.aa2, `arts/ui/[uc]battlecommon/ui_battle_new/battlecard/icon_profession_${p}.png`)));
  }
  for (const o of Object.values(operators)) {
    const sub = o.subProfessionId;
    if (typeof sub === 'string' && sub && !prof.sub[sub] && o.subProfessionIcon) prof.sub[sub] = leaf(alt(`prof/sub/${safeName(sub)}.png`, o.subProfessionIcon));
  }

  // --- UI ------------------------------------------------------------------
  const ui = {};
  const addUi = (group, key, url) => {
    const k = safeName(key);
    const name = `${group}/${k}`;
    if (!ui[name] && url) ui[name] = leaf(alt(`ui/${group}/${k}.png`, url));
  };
  for (const [group, entries] of Object.entries(assets07?.autochessUi || {})) {
    for (const [key, url] of Object.entries(entries || {})) addUi(group, key, url);
  }
  const nations = new Set(Object.values(operators).map((o) => o.nationId).filter(Boolean));
  const logos = new Set(['logo_rhodes', ...[...nations].map((n) => `logo_${n}`)]);
  for (const b of Object.values(assets07?.bonds || {})) if (b.fallbackCampLogo) logos.add(urlBase(b.fallbackCampLogo).replace(/\.png$/i, ''));
  for (const [src, group] of Object.entries(ARTS_GROUPS)) {
    for (const [key, url] of Object.entries(assets07?.arts?.[src] || {})) {
      if (src === 'campLogo' && !logos.has(key)) continue;
      if (src === 'loadingIllust' && !LOADING_USED.has(key)) continue;
      addUi(group, key, url);
    }
  }
  for (const [group, key, path] of UI_EXTRAS) addUi(group, key, joinUrl(RAW.aa2, path));
  // the official statistics template (tools/assets/stats-template.mjs): one file per job, CDN files and the pictures
  // embedded in its stylesheet (data URLs); a job without a URL keeps a file already on disk
  for (const { name, ...job } of statsTemplate) ui[`statistics/${name}`] = { alts: [job] };

  // --- audio ----------------------------------------------------------------
  const bgmLeaf = (bankName) => {
    const b = audio.bgm(bankName) || (SEASON_BGM_BANKS[bankName] ? { intro: null, loop: assetToPath(SEASON_BGM_BANKS[bankName]) } : null);
    if (!b?.loop) { notes.push(`BGM bank ${bankName} not found`); return null; }
    const out = { loop: soundLeaf([b.loop], 'bgm', 1) };
    if (b.intro) out.intro = soundLeaf([b.intro], 'bgm', 1);
    return out;
  };
  // BGM files are flattened to audio/bgm/<basename>.
  const flatBgm = (node) => {
    if (!node) return node;
    for (const k of Object.keys(node)) {
      const l = node[k];
      if (l?.alts) for (const a of l.alts) a.rel = 'audio/bgm/' + safeName(a.rel.split('/').pop());
    }
    return node;
  };
  // 联防 BGM: the official 联防 levels (`escaped_single` / `escaped_multi`) declare `bgmEvent = corrosion` — a
  // 卡西米尔 act13d5d0 battle track — so the rescue phase does NOT reuse the 作战's track. Kept out of `bgm` when the
  // bank is missing (the client then falls back to `bgm.combat`; public/js/audio.js resolveBgm), so the manifest stays
  // valid for an older audio_data.
  const unite = flatBgm(bgmLeaf('battle.ON_GAME_READY.corrosion'));
  // 开战 BGM: the two official battle tracks of the mode's own 卡西米尔 act (music_act13side_1 骑士之日 /
  // music_act13side_2 无畏者, 塞壬唱片). The client does not draw them: the round decides (audio.js combatTrackFor —
  // 无畏者 for rounds 1–7, 骑士之日 from round 8 on), so index 0 must stay `bat_kazimierz2_1` and index 1
  // `bat_kazimierz2_2` (test/ui/audio.test.js pins both the order and the round table).
  // Kept out of `bgm` below when the index has neither bank, so the manifest stays valid for an older audio_data.
  const combatAlts = ['battle.ON_GAME_READY.bat_kazimierz2_1', 'battle.ON_GAME_READY.bat_kazimierz2_2']
    .map((n) => flatBgm(bgmLeaf(n))).filter(Boolean);
  const bgm = {
    lobby: flatBgm(bgmLeaf('sys.ON_ACTIVITY_LOADED.act2autochess')),
    prep: flatBgm(bgmLeaf('battle.ON_GAME_READY.act1autochess_shop')),
    combat: flatBgm(bgmLeaf('battle.ON_GAME_READY.act1autochess_shop')),
    boss: flatBgm(bgmLeaf('battle.ON_GAME_READY.rglk1phantomcastle')),
    ...(combatAlts.length ? { combatAlts } : {}),
    ...(unite ? { unite } : {}),
  };
  const bossBgm = {};
  for (const lv of Object.values(maps05?.roundLevels || {})) {
    if (typeof lv?.bgm !== 'string') continue;
    for (const u of lv.usedBy || []) {
      const m = /\(boss:(boss_\d+)\)/.exec(String(u));
      if (m && !bossBgm[m[1]] && !String(u).startsWith('mode_training')) bossBgm[m[1]] = flatBgm(bgmLeaf(`battle.ON_GAME_READY.${lv.bgm}`));
    }
  }
  // the other seasons' own tracks (SEASON_BGM): a bank the index lacks leaves its slot to the default's
  const seasonBgm = {};
  for (const [season, spec] of Object.entries(SEASON_BGM)) {
    const own = {};
    if (spec.lobby) { const l = flatBgm(bgmLeaf(spec.lobby)); if (l) own.lobby = l; }
    const alts = (spec.combatAlts || []).map((n) => flatBgm(bgmLeaf(n)));
    if (alts.length && alts.every(Boolean)) own.combatAlts = alts;
    const bosses = {};
    for (const [id, n] of Object.entries(spec.bossBgm || {})) { const l = flatBgm(bgmLeaf(n)); if (l) bosses[id] = l; }
    if (Object.keys(bosses).length) own.bossBgm = Object.fromEntries(Object.entries(bosses).sort(([a], [b]) => a.localeCompare(b, 'en', { numeric: true })));
    if (Object.keys(own).length) seasonBgm[season] = own;
  }
  const sfxUi = {};
  for (const [name, spec] of Object.entries(UI_SFX)) { const l = soundLeaf(resolveSpec(spec, audio.bank)); if (l) sfxUi[name] = l; else notes.push(`UI SFX ${name}: no sound`); }
  // the other seasons' own UI sounds (SEASON_UI_SFX — public/js/audio.js sfx reads them first)
  const seasonUi = {};
  for (const [season, specs] of Object.entries(SEASON_UI_SFX)) {
    const own = {};
    for (const [name, spec] of Object.entries(specs)) { const l = soundLeaf(resolveSpec(spec, audio.bank)); if (l) own[name] = l; else notes.push(`UI SFX ${season}.${name}: no sound`); }
    if (Object.keys(own).length) seasonUi[season] = own;
  }
  const sfxBattle = {};
  for (const [name, spec] of Object.entries(BATTLE_SFX)) { const l = soundLeaf(resolveSpec(spec, audio.bank)); if (l) sfxBattle[name] = l; else notes.push(`battle SFX ${name}: no sound`); }

  // --- module type icons ----------------------------------------------------
  const modules = {};
  for (const t of [...new Set(moduleTypes || [])].filter((x) => typeof x === 'string' && /^[a-z0-9-]+$/i.test(x)).sort()) {
    // the client's file name, else its lower-case form (the type id of a few modules is mixed case: WAH-Y → wah-y.png).
    // One lower-case file per type: the official data spells one DEC X module 'dec-X' (uniequip_003_aglina) and the
    // others 'dec-x'; two paths that differ only in case are one file on Windows / macOS (and in a release zip built or
    // extracted there), so a case-sensitive server would miss one of them.
    modules[t] = leaf(alt(`module/${safeName(t).toLowerCase()}.png`, [...new Set([t, t.toLowerCase()])].map((n) => joinUrl(RAW.aa2, `arts/ui/uniequiptype/${n}.png`))));
  }

  // --- 干员战斗语音 (excel/charword_table.json → audio.voice) ---------------------------------------------
  // The official lines of every operator the mode can field, for the slots a battle can actually play: 行动出发 start /
  // 行动开始 faceEnemy / 选中干员 select / 部署 place / 作战中1-4 skillN / 结算 result* (charword `placeType`,
  // audio.mjs VOICE_BATTLE_SLOTS). A slot with several lines stays an array — the client draws one at random
  // (public/js/audio.js voice). Operators without official battle voice keep no entry at all: the 17 预备干员
  // (char_60x_c*, char_617_sharp2) and the mode's own 盟约·辅助干员 (char_616_pithst).
  // The three prep-only slots (干员报到 gacha / 编入队伍 squad / 任命队长 squadFirst) are NOT planned by default: the
  // client never requests them, and downloading them adds 360 files / 19.3 MB to every `npm run assets` — pass --voice-all for
  // the complete official set (`voiceSlots: null`, reviewer note on the voice PR).
  const voice = {};
  for (const [charId, slots] of indexVoice(charword, VOICE_ID_LANG, voiceSlots)) {
    if (!chars[charId] || cardOnly.has(charId)) continue; // only the operators this game can field (`chars`: the 138 pool charIds and the 自选 picks; not a seat card's)
    const v = {};
    for (const [slot, assets] of Object.entries(slots)) {
      // one leaf per line (部署1 / 部署2 …): an array stays an array so the client can draw one — chaining them as
      // alternatives of a single leaf would keep only the first line that landed on disk.
      const lines = assets.map((a) => leaf(voiceAlt(a, voiceLang))).filter(Boolean);
      if (!lines.length) continue;
      v[slot] = lines.length === 1 ? lines[0] : lines;
    }
    if (Object.keys(v).length) voice[charId] = v;
  }
  if (!Object.keys(voice).length) notes.push('battle voice: charword_table.json has no slots (index missing?)');

  const template = {
    chars, enemies, tokens, bonds, items, itemSpines, bands, skills, skillsById, modules, ui, prof,
    audio: {
      bgm,
      bossBgm: Object.fromEntries(Object.entries(bossBgm).sort(([a], [b]) => a.localeCompare(b, 'en', { numeric: true }))),
      ...(Object.keys(seasonBgm).length ? { seasonBgm } : {}),
      voice,
      sfx: { ui: sfxUi, ...(Object.keys(seasonUi).length ? { seasonUi } : {}), battle: sfxBattle, units: unitsSfx },
    },
  };
  for (const [key, lang] of Object.entries(VOICE_TWINS)) template.audio[key] = voiceTwin(voice, voiceLang, lang, audioUrls); // local patch: the other dub (tools/assets/voice.mjs)
  template.audio.sfx.kit = kitHitSfx(audio, soundLeaf, notes); // local patch: the kits' skill hit sounds (tools/assets/kit-sfx.mjs)
  template.audio.sfx.kitGrp = kitHitGroups(audio); // local patch: their mixer groups (public/js/audioOfficial.js)
  template.audio.sfx.kitLimit = kitHitLimits(audio); // local patch: their banks' popOldest / maxSoundAllowed (audio.js)
  template.audio.sfx.kitOr = kitHitOr(audio, soundLeaf); // a key whose bank has several files: one drawn by weight per play
  template.audio.sfx.kitVol = kitHitVolumes(audio); // a one-file key's bank volume (audio.js _kitFile)
  template.audio.sfx.kitP = kitHitChances(audio); // a key whose bank may sound nothing (audio.js _kitSound)
  const snap = snapshotSfx(audio, soundLeaf, template.audio.sfx); // local patch: mixer snapshots (audioOfficial.js)
  if (snap) template.audio.sfx.snap = snap;
  const bank = bankPlayTable(audio, leafPaths, template.audio.sfx); // 2026-10-10: pitch range + per-bank cap (audio.js _play)
  if (bank) template.audio.sfx.bank = bank;
  return { template, models, notes };
}
