// shared/aglnaGlide.js — 予愿安洁莉娜 (char_1015_aglna2) S2's glide: when her model is back home.
//
// One moment read by three places, so they cannot drift apart: the sim kit (server/sim/content/kits/ops/op-aglna2.js
// glide — the Skill_2_Begin sound, the clip's AudioWhenPlayAnimation signal), the view (public/js/render/units.js glide —
// the model and its Skill_2_Begin clip) and the effects (public/js/render/fxgame.js 'dash' — aglna2_s_2[chant_end]'s
// fly_end_01–03). Until 2026-12-17 the kit sounded Skill_2_Begin as the 吟唱 ended (2.5 s) while the view played that clip
// here (about 1.67 s on a 4-tile sweep) (docs/rules/diy.md 「안젤리나 더 멜로우 위시 S2 활공 모션」).
// Pure: no Node API (the sim imports it).

/**
 * Her model takes off upward with Skill_2_Takeoff_End (1 s) as soon as it reaches the end of the sweep (`travel` game s),
 * and is back on her tile as that clip ends — the skill's `_interruptProjectileOnEndAnim` puts it home (projectile follower
 * `_restoreOnEnd`) and its `_afterEndAnim` Skill_2_Begin plays there with aglna2_s_2[chant_end] (maintainer report
 * 2026-10-12 「끝점에 닿자마자 이륙」). Never past the 2.5 s 吟唱. [ASSUMED: the return as the end clip ends — the class
 * (ChantWithProjectileBeforeSkill) is CN-only and its methods cannot be read.]
 */
export const AGL_S2_TAKEOFF_END = 1;

/** When (game s after the cast) her model is back home: see AGL_S2_TAKEOFF_END. @param {unknown} travel @param {number} chant */
export function aglGlideBack(travel, chant) {
  const t = Math.max(0, Number(travel) || 0) + AGL_S2_TAKEOFF_END;
  return chant > 0 ? Math.min(chant, t) : t;
}
