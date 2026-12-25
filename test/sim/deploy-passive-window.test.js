// test/sim/deploy-passive-window.test.js — a PASSIVE skill charged ON_DEPLOY with a duration (部署后 … for `duration` s) runs
// as the skill's window from every deployment: a duration skill (`kind: 'duration', activateOnDeploy`) that ends after its
// duration. Written as `kind: 'passive'` the sim keeps it on until death and sends the view nothing — no 'skill' event, no
// UF.SKILL (server/sim/snapshot.js flagsOf) —, so the screen never learns when its mode ends (止颂 S2 虔修对决 stayed on
// Skill_2_Idle / Skill_2_Loop and its S2 mode sounds never played; docs/rules/sim.md 「배치 뒤 지속 패시브의 창」).
// Sweep: every chess's own skill, every 补位 stand-in skill a chess fields, every 自选 pick's skills.

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { makeBattle } from '../helpers/battleHarness.js';
import { LOCAL_DIY_PICKS } from '../../shared/local-diy.js';
import { UF } from '../../shared/constants.js';
import { flagsOf } from '../../server/sim/snapshot.js';

const load = (f) => JSON.parse(readFileSync(new URL(`../../data/${f}.json`, import.meta.url), 'utf8'));
const CHESS = load('chess');
const BACKUPS = load('backups');
const deployPassive = (s) => !!s && s.skillType === 'PASSIVE' && s.spType === 'ON_DEPLOY' && s.duration > 0;

/** Every way a battle fields such a skill: [label, harness unit, the skill's data]. */
function cases() {
  const out = [];
  for (const [id, r] of Object.entries(CHESS)) {
    if (deployPassive(r.skill)) out.push([`${id} ${r.skill.skillId}`, { chessId: id }, r.skill]);
    const sb = r.backup && BACKUPS.units[r.backup.charId];
    if (!sb || r.chessType !== 'NORMAL') continue;
    const form = Object.values(sb.forms || {})[0];
    (form?.skills || []).forEach((s, i) => {
      if (deployPassive(s)) out.push([`${id} stand-in ${r.backup.charId} ${s.skillId}`, { chessId: id, standIn: { skillIndex: i } }, s]);
    });
  }
  for (const charId of LOCAL_DIY_PICKS) {
    const form = Object.values(BACKUPS.units[charId]?.forms || {})[0];
    (form?.skills || []).forEach((s, i) => {
      if (deployPassive(s)) out.push([`自选 ${charId} ${s.skillId}`, { diy: { slot: 'chess_char_5_diy1_a', charId, skillIndex: i, uniEquipId: null } }, s]);
    });
  }
  return out;
}

test('a PASSIVE ON_DEPLOY skill with a duration runs as its window: the skill on from the deployment, UF.SKILL, off after its duration', () => {
  const all = cases();
  const ids = new Set(all.map(([label]) => label.split(' ').pop()));
  // (the case that found it, and one written the right way before: the sweep ran over both)
  assert.ok(ids.has('skchr_lessng_2') && ids.has('skchr_acspec_2'), `the sweep reached 止颂 S2 and Misery S2 (${[...ids]})`);
  const bad = [], seen = [];
  for (const [label, unit, s] of all) {
    const h = makeBattle({ timeLimit: 120, autoFinish: false, seed: 5, flags: { dpPerSec: 0, dpMax: 999 }, units: [{ uid: 1, row: 9, col: 5, ...unit }] });
    h.step(2);   // (its buffs come with the spell, a frame after the deployment casts it)
    const u = h.unit(1);
    const sk = u.skill;
    if (sk?.id !== s.skillId) { bad.push(`${label}: fielded ${sk?.id}`); continue; }
    const on = h.eventsOf('skill').filter((e) => e[1] === u.id && e[2]).length;
    if (sk.kind === 'passive' || !sk.active || !on || !(flagsOf(u) & UF.SKILL)) {
      bad.push(`${label}: kind ${sk.kind}, active ${sk.active}, 'skill' on ${on}, UF.SKILL ${!!(flagsOf(u) & UF.SKILL)}`);
      continue;
    }
    // (its kit's duration: 缄默德克萨斯 S2 / S3 start theirs after the burst's cast)
    h.run(sk.duration + 0.5);
    if (sk.active || !h.eventsOf('skill').some((e) => e[1] === u.id && !e[2])) bad.push(`${label}: still on after ${sk.duration} s`);
    seen.push(label);
  }
  assert.ok(seen.some((l) => l.includes('skchr_lessng_2')), `止颂 S2 ran (${seen})`);
  assert.deepEqual(bad, [], 'write a PASSIVE ON_DEPLOY skill with a duration as `kind: \'duration\', activateOnDeploy: true, spCost: 0, spType: \'none\', trigger: \'NEVER\'` (docs/rules/sim.md 「배치 뒤 지속 패시브의 창」)');
});
