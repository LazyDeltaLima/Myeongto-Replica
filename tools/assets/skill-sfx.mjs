// Skill activation sounds (local patch, docs/LOCAL-PATCH.md): the official audio_data files a skill's sound under
// battle.ON_SKILL_START.<skillId> for many skills, but for others only under the ability the skill fires —
// ON_ABILITY_START.<skillId> (often numbered .1 / .2: 缄默德克萨斯 S3, 维什戴尔 S1, 仇白 S2), ON_CUSTOM_TRIGGER.<skillId>[start]
// (丰川祥子 S3), ON_ABILITY_ON / ON_ABILITY_HIT (流星 S2, 古米 S1). plan.mjs took ON_SKILL_START only, so 34 operators had
// no skill sound for their default skill. The fallbacks below keep ON_SKILL_START first; the client plays the bank
// once when the skill starts (public/js/audio.js unit 'skill'; 2026-11-28: a bank of several files draws one by weight —
// sfx.units[id].skillOr, docs/rules/audio.md 「스킬 시전 능력 소리」).

const EVENTS = ['ON_SKILL_START', 'ON_ABILITY_START', 'ON_CUSTOM_TRIGGER', 'ON_ABILITY_ON', 'ON_ABILITY_HIT'];
const SUFFIXES = ['', '.1', '.2', '[start]'];
/**
 * 2026-11-01, docs/rules/audio.md 「선발 소리 뱅크 커버리지」: the start bank of a skill whose signal id the client builds with a
 * suffix the fallbacks above miss or take wrong. 丰川祥子 S2 (ToggleSkillWithEndAnimation `_appendModeIndexToBeginAudioSignal`:
 * PlayBeginAudio sounds ON_SKILL_START, or ON_SKILL_FINISH once toggled, at `<skill>.<current mode index>`) — her only cast
 * here comes from mode 2 S2_Atk (the skill's `_defaultModeIndex`; the automatic battle never casts a toggled skill), so .2,
 * not the first-found .1; 予愿安洁莉娜 S3 (CN client: its MoveLikeRespawnByProjectileBehaviour's signal) [추정·CN: sounded at
 * the skill's start — the class is CN-only].
 */
const START_BANKS = Object.freeze({
  skchr_oblvns_2: 'battle.ON_SKILL_START.skchr_oblvns_2.2',
  skchr_aglna2_3: 'battle.ON_SKILL_START.skchr_aglna2_3.move_like_projectile.skill_start',
});

/**
 * Sound paths of a skill's activation, from the indexed audio_data (tools/assets/audio.mjs indexAudio).
 * @param {{ skillBanks: Map<string, Map<string, string[]>>, bank: (name: string) => string[] }} audio
 * @param {string} skillId
 * @returns {string[]|null}
 */
export function skillStartSounds(audio, skillId) {
  const name = skillStartBank(audio, skillId);
  if (!name) return null;
  const own = name === `battle.ON_SKILL_START.${skillId}` ? audio.skillBanks?.get(skillId)?.get('ON_SKILL_START') : null;
  return own?.length ? own : audio.bank(name);
}

/**
 * 2026-11-28, docs/rules/audio.md 「스킬 시전 능력 소리」 (시작음의 가중 변형): the name of the bank skillStartSounds sounds —
 * its weighted files (skill-mode-sfx.mjs bankOr: 丰川祥子 S1's d1 / d2 / d3) are that bank's.
 * @param {{ skillBanks: Map<string, Map<string, string[]>>, bank: (name: string) => string[] }} audio
 * @param {string} skillId
 * @returns {string|null}
 */
export function skillStartBank(audio, skillId) {
  if (!skillId) return null;
  if (START_BANKS[skillId] && audio.bank(START_BANKS[skillId])?.length) return START_BANKS[skillId];
  if (audio.skillBanks?.get(skillId)?.get('ON_SKILL_START')?.length) return `battle.ON_SKILL_START.${skillId}`;
  for (const ev of EVENTS) {
    for (const suf of SUFFIXES) {
      const p = audio.bank(`battle.${ev}.${skillId}${suf}`);
      if (p && p.length) return `battle.${ev}.${skillId}${suf}`;
    }
  }
  return null;
}

/**
 * local patch (skill-mode-sfx.mjs deferStart): the skill's start sound is not its own start bank but one of its attack
 * ability's (ON_ABILITY_START / ON / HIT — the official client sounds those on the skill's attacks). A custom start trigger
 * (丰川祥子 S3 `ON_CUSTOM_TRIGGER.skchr_oblvns_3[start]`) is a real start sound.
 */
export function skillStartIsFallback(audio, skillId) {
  if (!skillId || START_BANKS[skillId] || audio.skillBanks?.get(skillId)?.get('ON_SKILL_START')?.length) return false;
  const p = skillStartSounds(audio, skillId);
  if (!p?.length) return false;
  for (const suf of SUFFIXES) if (audio.bank(`battle.ON_CUSTOM_TRIGGER.${skillId}${suf}`) === p) return false;
  return true;
}
