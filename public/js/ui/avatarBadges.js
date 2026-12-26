// 规程's avatar badges and the boss-damage list (the official 规程 HUD; docs/rules/ui.md 「규정 HUD 새 요소」).
// Shown only by a season whose table has them (config.constants winStreakThresholds / bossDamageThresholds /
// bossDamageRowThresholds — tools/build-data.mjs avatarBadgeConstants); 盟约 shows the list alone, its constants borrowed
// from 规程 (build-data.mjs borrowedBossListConstants; maintainer decision 2026-11-27); the numbers are the server's (m.public players[] winStreak / bossPct and
// leaderTop, server/match/match/views.js _badgeView / _leaderTopView).
//   * 完美连胜 (panel_win_streak, player_win_streak_view): the perfect rounds in a row — from the first threshold the
//     theme's triangle win_streak_1_base with the count in black, from the second its star win_streak_2_base with the
//     count in #F68A25 (thresholds [3, 5]), at the avatar's top-right corner.
//   * 领袖伤害 (panel_boss_damage, player_boss_damage_view): in a boss round each avatar glows by its player's share of
//     the leader — step 1 / 2 / 3 from 20 / 50 / 80 % (the BOSS_HIT broadcasts' steps), as the rank's clip moves it
//     (autochess_player_damage_rank_N, a 6 s loop): scan_light (#FFC500 69 % / #FFAE51 55 % / #FF9A5E, its material
//     drawing damage_fx_scan_light — the scan lines flowing, the bright left and right edges, a soft band) and
//     damage_fx_middle_light going down the portrait together over the first 3 s, the third step with the
//     damage_fx_frame_cross frame pulsing and damage_fx_dec above and below (css/screens/game-panels.css .aglow). The
//     share's number is the leader-damage bubble's, once per step (ui/statusBubbles.js; maintainer decision 2026-11-27).
//   * the list (boss_damage_stats_panel / _item): the match's top 3 operators against the leader, any player (one may
//     hold two rows), each row the player's name (the viewer's own #5AF2C2, another's #F0F0F0), the operator's
//     icon_damage n icon_percent on the light of its share, and its portrait (frame #5B5B5B, an elite's #F68E1E with
//     char_avatar_gold_gradient) with its tier; a 隐藏 / 显示 switch above; it comes `bossDamageStatsDelay` seconds into
//     the fight. The light (rowStyleOf: bossDamageRowThresholds 30 / 60 / 100 are the most a row of style bg_1 / 2 / 3
//     holds — an official screenshot has 4 % and 2 % on the orange rank_1 light, 43 % on the red rank_2) is the item's
//     group_ranks rank_N: soft glows fading in and out, from rank_2 triangles drifting outwards, rank_3 with
//     high_damage_dec. Its sprites are the group `bossrank` of tools/local-extract/season_ui.py, for 盟约's list too.
// The theme's sprites are looked up as `seasonSkin/<sprite>` (ui/assetUrls.js withSeasonArt); without them the badges
// are drawn in CSS (css/screens/game-panels.css .abadge / .aglow); so is the list without its own (.bdmg, .has-art with).

import { useEffect, useState } from '../../vendor/hooks.module.js';
import { PHASE } from '../../../shared/constants.js';
import { html } from './components.js';
import { FieldedThumb } from './gameComponents.js';
import { playerSkins } from './skins.js';
import { settingsStore } from './settings.js';
import { uiUrl } from './assetUrls.js';
import { data, localAsset } from '../data.js';
import { t, tc } from '../../../shared/i18n.js';
import { playerName } from '../../../shared/botNames.js';

/** @import { Bag } from './gameLogic/shared.js' */

/**
 * The season's avatar badge and leader ranking constants (config.constants), or null when it has none. 盟约 has only the
 * ranking's (borrowed from 规程, tools/build-data.mjs borrowedBossListConstants; maintainer decision 2026-11-27).
 */
export function badgeConstants(config = data.get('config')) {
  const c = config?.constants;
  if (!c || (!Array.isArray(c.winStreakThresholds) && !Array.isArray(c.bossDamageThresholds) && !Array.isArray(c.bossDamageRowThresholds))) return null;
  return c;
}

/**
 * How many of the ascending `steps` `value` reached (0 = none).
 * @param {number|null|undefined} value @param {number[]|null|undefined} steps
 */
export function stepOf(value, steps) {
  const v = Number(value);
  if (!Number.isFinite(v) || !Array.isArray(steps)) return 0;
  let n = 0;
  for (const s of steps) if (Number.isFinite(s) && v >= s) n++;
  return n;
}

/**
 * The glow step of a boss-damage share: `pct` (whole percent, floored by the server) against the table's fractions.
 * @param {number|null|undefined} pct @param {number[]|null|undefined} fractions
 */
export const bossStep = (pct, fractions) => stepOf(pct, Array.isArray(fractions) ? fractions.map((f) => Math.round(f * 100)) : null);

/**
 * The win-streak badge step: 0, 1 (triangle) or 2 (star, the last threshold and up).
 * @param {number|null|undefined} n @param {number[]|null|undefined} thresholds
 */
export const streakStep = (n, thresholds) => Math.min(2, stepOf(n, thresholds));

/** @param {unknown} phase */
const isBoss = (phase) => phase === PHASE.FINAL_ASSAULT || phase === PHASE.HIDDEN_CORE;

/**
 * A ranking row's style 1…3: the first of the ascending `limits` its percent does not pass (bossDamageStatsStyleList's
 * bg_1 up to 30, bg_2 up to 60, bg_3 up to 100) [ASSUMED·화면: the limit itself still in its style].
 * @param {number} pct @param {number[]} limits
 */
export function rowStyleOf(pct, limits) {
  const i = limits.findIndex((l) => pct <= l);
  return i < 0 ? limits.length : i + 1;
}

/**
 * The ranking's sprites (tools/local-extract/season_ui.py `bossrank`) by the CSS variable each one fills; t1…6 are the
 * tiers as common_chess_level draws them (not the bordered icon of the shop and the outer screens, TierChip).
 */
export const RANK_ART = Object.freeze({
  toggle: 'btn_toggle_back', arrow: 'arrow', sword: 'icon_btn_damage', shadow: 'list_shadow', back: 'back_shadow', dmg: 'icon_damage',
  pc: 'icon_percent', frame: 'char_avatar_frame', gold: 'char_avatar_gold_gradient', dec: 'high_damage_dec', glow: 'tex_soft_glow', tri: 'tex_glow_triangle',
  t1: 'img_chess_level_1', t2: 'img_chess_level_2', t3: 'img_chess_level_3', t4: 'img_chess_level_4', t5: 'img_chess_level_5', t6: 'img_chess_level_6',
});

/** The ranking's art as a style string of `--bd-*` variables, or null unless every sprite is there. @returns {string|null} */
function rankArt() {
  let out = '';
  for (const [k, sprite] of Object.entries(RANK_ART)) {
    const u = localAsset('season/act3autochess/bossrank', sprite);
    if (!u) return null;
    out += `--bd-${k}:url("${u}");`;
  }
  return out;
}

/**
 * How many particles of rank_1…3 are alive at once (rate × mean lifetime): soft_light, triangle_left, triangle_right. The
 * css moves each through its whole life, one after another.
 */
const RANK_LIGHT = Object.freeze([[2, 0, 0], [3, 3, 1], [3, 4, 2]]);

/** The light behind a row's percent (group_ranks rank_N). @param {{ rank: number }} p */
function RankLight({ rank }) {
  const [glow, left, right] = RANK_LIGHT[rank - 1] || RANK_LIGHT[0];
  /** @param {number} n @param {string} cls */
  const some = (n, cls) => Array.from({ length: n }, (_, i) => html`<i key=${`${cls}${i}`} class=${cls} style=${`--i:${i};--n:${n}`}></i>`);
  return html`<i class="bdmg__light" aria-hidden="true">${some(glow, 'bdmg__glow')}${some(left, 'bdmg__tri')}${some(right, 'bdmg__tri is-right')}${rank >= 3 ? html`<i class="bdmg__dec"></i>` : null}</i>`;
}

/**
 * The badges on one team-panel avatar (inside its button; css positions them on the portrait).
 * @param {{ player: { alive?: boolean, winStreak?: number, bossPct?: number, [key: string]: unknown } | null, phase?: string|null }} props
 */
export function AvatarBadges({ player, phase = null }) {
  const c = badgeConstants();
  if (!c || !player || player.alive === false) return null;
  const m = data.get('assets');
  const out = [];
  const s = streakStep(player.winStreak, c.winStreakThresholds);
  if (s > 0) {
    const sprite = uiUrl(m, `seasonSkin/win_streak_${s}_base`);
    out.push(html`<span key="s" class=${`abadge is-r${s}${sprite ? ' has-sprite' : ''}`} style=${sprite ? `--abadge:url("${sprite}")` : undefined}
      title=${t('完美连胜 {n}', { n: player.winStreak })}><b class="num">${player.winStreak}</b></span>`);
  }
  // the glow is 规程's (its table's steps); 盟约 has the ranking alone
  if (isBoss(phase) && Array.isArray(c.bossDamageThresholds) && Number.isFinite(player.bossPct)) {
    const b = bossStep(player.bossPct, c.bossDamageThresholds);
    if (b > 0) {
      /** @param {string} n */
      const art = (n) => uiUrl(m, `seasonSkin/${n}`);
      const ml = art('damage_fx_middle_light'), cr = art('damage_fx_frame_cross'), dec = art('damage_fx_dec'), sc = art('damage_fx_scan_light');
      const vars = [ml && `--aglow-mid:url("${ml}")`, cr && `--aglow-cross:url("${cr}");--aglow-cross-line:none`, dec && `--aglow-dec:url("${dec}")`,
        sc && `--aglow-scan:url("${sc}")`].filter(Boolean).join(';');
      out.push(html`<span key="g" class=${`aglow is-r${b}${sc ? ' has-scan' : ''}`} style=${vars || undefined} aria-hidden="true">
        <i class="aglow__scan"></i><i class="aglow__mid"></i>${b >= 3 ? html`<i class="aglow__cross"></i><i class="aglow__dec"></i><i class="aglow__dec is-down"></i>` : null}
      </span>`);
    }
  }
  return out.length ? out : null;
}

/**
 * The leader ranking at the right edge during a boss round: the match's top 3 operators against the leader
 * (m.public.leaderTop, views.js _leaderTopView) — any player, the viewer too, one player may hold two rows (the official
 * 规程 recording; maintainer decision 2026-11-15) — each with its player's name, the operator's share of the leader and
 * its portrait (FieldedThumb: a 自选 slot's row its picked operator, a 补位 row its stand-in) — the viewer's own operator in this browser's chosen skin, another player's in the one they published
 * (m.public players[].skins) while 其他玩家的皮肤 is on (docs/rules/ui.md 「스킨 고르기」).
 * @param {{ pub: { phase?: string, round?: number, players?: Bag[], leaderTop?: unknown, [key: string]: unknown } | null, myId?: string|null }} props
 */
export function BossDamagePanel({ pub, myId = null }) {
  const c = badgeConstants();
  const phase = pub?.phase;
  const live = !!c && Array.isArray(c.bossDamageRowThresholds) && isBoss(phase);
  const key = `${phase}:${pub?.round}`;
  const [shown, setShown] = useState(/** @type {string | null} */ (null));
  const [hidden, setHidden] = useState(false);
  useEffect(() => {
    if (!live) return undefined;
    const delay = Math.max(0, Number(c.bossDamageStatsDelay) || 0) * 1000;
    const id = setTimeout(() => setShown(key), delay);
    return () => clearTimeout(id);
  }, [live, key]);
  if (!live || shown !== key) return null;
  const names = new Map((pub?.players || []).map((/** @type {Bag | null} */ p) => [p?.playerId, p?.name]));
  const others = settingsStore.get().otherSkins !== false;
  const rows = (Array.isArray(pub?.leaderTop) ? pub.leaderTop : []).filter((/** @type {Bag | null} */ r) => r && typeof r.chess === 'string' && Number.isFinite(r.pct)).slice(0, 3);
  if (!rows.length) return null;
  const art = rankArt();
  return html`<aside class=${`bdmg${hidden ? ' is-hidden' : ''}${art ? ' has-art' : ''}`} style=${art || undefined} aria-label=${t('领袖伤害')}>
    <button type="button" class="bdmg__toggle" aria-expanded=${!hidden} onClick=${() => setHidden((h) => !h)}
      onKeyDown=${(/** @type {KeyboardEvent} */ e) => { if (e.key === ' ') e.stopPropagation(); }}>
      <i class="bdmg__arrow" aria-hidden="true"></i><i class="bdmg__sword" aria-hidden="true"></i><span>${hidden ? tc('toggle', '显示') : tc('toggle', '隐藏')}</span>
    </button>
    <ol class="bdmg__list" aria-hidden=${hidden}>${rows.map((/** @type {Bag} */ r, /** @type {number} */ i) => {
      const rank = rowStyleOf(r.pct, c.bossDamageRowThresholds);
      const kind = !data.lookup('chess', r.chess) && data.lookup('tokens', r.chess) ? 'token' : 'chess';
      // a 自选 slot's row draws its pick, a 补位 row its stand-in (the row's diy / standInFor, views.js _leaderTopView)
      const u = { id: r.chess, kind, diy: r.diy && typeof r.diy.charId === 'string' ? r.diy : null, standInFor: typeof r.standInFor === 'string' ? r.standInFor : null };
      return html`<li key=${`${i}:${r.pid}:${r.chess}`} class=${`bdmg__row is-r${rank}${r.pid === myId ? ' is-self' : ''}`}>
        <${RankLight} rank=${rank} />
        <span class="bdmg__name">${playerName(names.get(r.pid)) || t('博士')}</span>
        <span class="bdmg__pct"><i class="bdmg__x" aria-hidden="true"></i><b class="num">${r.pct}</b><small>%</small></span>
        <span class="bdmg__op"><${FieldedThumb} u=${u}
          ownSkin=${r.pid === myId} skinsOf=${r.pid === myId ? null : playerSkins(pub?.players || [], r.pid, others)} /></span>
      </li>`;
    })}</ol>
  </aside>`;
}
