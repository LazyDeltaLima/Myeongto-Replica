// Which abilities of a spawned enemy a silence (沉默) holds, against the data (docs/rules/sim.md 「적 스킬 = 일반 공격 차례」
// 침묵): a skill of the prefab (`e.mem.ab.sk[name].cast`) unless its EnemySkill has `_ignoreSilence` (skillCast `ignoreSil`);
// another ability (a talent) when the enemy's handbook has a SILENCE line — or its client template checks the flag
// (`byTemplate`). A handbook SILENCE line every talent of the kit leaves alone must be a silenceable skill's.

/**
 * The mismatches of enemy `e` (data record `rec`, `byTemplate` = it is silenceable by its template though its line is
 * NORMAL); [] when it follows the rule.
 * @param {{ mem: { ab?: { list: Array<Record<string, unknown> | null | undefined | false>, sk: Record<string, { cast?: { ignoreSil?: unknown } | null }> } | null } }} e
 * @param {{ abilities: Array<{ format?: string, text?: string }> }} rec
 * @param {boolean} [byTemplate]
 * @returns {string[]}
 */
export function silenceMismatches(e, rec, byTemplate = false) {
  const ab = e.mem.ab;
  const out = [];
  let skillSil = false, otherSil = false;
  for (const a of ab ? ab.list : []) {
    if (!a) continue;
    const s = typeof a.name === 'string' ? ab.sk[a.name] : null;
    if (s && s.cast) {
      const want = !s.cast.ignoreSil;
      if (!!a.sil !== want) out.push(`skill ${a.name}: sil ${!!a.sil}, its prefab ${want ? 'checks' : 'ignores (_ignoreSilence)'} 沉默`);
      if (want) skillSil = true;
    } else if (a.sil || a.silAware) otherSil = true;
  }
  const line = rec.abilities.some((x) => x.format === 'SILENCE');
  if (otherSil && !line && !byTemplate) out.push('a talent is silenceable but no handbook line is SILENCE-flagged');
  if ((line || byTemplate) && !otherSil && !skillSil) out.push('a handbook line is SILENCE-flagged but no ability is silenceable');
  return out;
}
