// test/audio-impact-sweep.test.js — every operator × skill on the battle path, fed to the audio manager (docs/rules/audio.md
// 「공격 소리 신호」, 2026-11-04). The client sounds an impact from an ability's or a projectile's HIT, never from damage as such; ours
// starts from the 'dmg' event, so damage that is no hit has sounded as one three times: 아스카론's DoT ticks (2026-10-11), the
// drones' additions (2026-10-29), Mon3tr S3's 流失 (2026-11-04, ten impacts a second). Tests of one operator asked "did her
// impact play" and passed. Here: damage that is no hit plays nothing, and no unit's skill-damage fallback runs like a tick.

import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import { readData, sweepCases, sweepBattle, onBattleClock, PASSIVE, chessPair, standInPair, operatorChess, listedFor } from './helpers/audio-sweep.js';
import { allSeasonData } from './helpers/seasonPicks.js';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const NO_DATA = !existsSync(path.join(ROOT, 'data', 'assets.json')) && 'no data/assets.json';
const SECS = 12;
/**
 * More fallback impacts than this in SECS seconds is a tick sounding as a hit, not a skill's strikes (Mon3tr S3's 流失: ten a
 * second, 120), unless the case is listed below. On a clock that follows the battle: a flat-out one squeezed every case under 2.
 */
const FALLBACK_MAX = 6;
/** The cases above it, what their fallback impacts are, and their most. An entry that no longer applies fails. */
const REPEATED = Object.freeze({
  // (娜仁图亚 S2 was listed at 8: her boomerang's hits name their attack now, and sound it)
  // (耶拉 S2, chess_char_3_20_b / 4_03_b, was listed at 9: her locked drones' HIT rides on the kit's fx 'drone', the damage puts `k: []`)
  // her locked drone's own HIT (projectile_chr_cammou_funnel_s2: p_atk_camclickfunnel_n) is not in the manifest yet: her shot's stands in
  'act3autochess/chess_char_1_09_b': [10, 'strikes: 卡达 S2\'s locked drone, one a hit'],
  'char_1020_reed2 S2': [7, 'strikes: her fireballs, kd[1] p_imp_firespear_d (ON_PROJECTILE_HIT.projectile_chr_reed2_fire)'],
  // (澄闪 S1 / S2 were listed at 14 / 10: her skill drones' hits and 信标的愤怒's blasts took her own shot's impact on top of the sounds
  // their kit events carry. The kit puts `k: []` on both: none now)
  'char_4009_irene S3': [10, 'strikes: the skill\'s run of slashes'],
  // (a 规程 backup operator, on 规程's data. Each tick the orb's SelectorHitBehaviour sounds its `_playAudioWhenSelect` — the kit's
  // christ:s2tick, ON_PROJECTILE_BEHAVIOUR_TRIGGER — then hits every enemy it finds, and Projectile.OnHitTarget sounds each hit's
  // ON_PROJECTILE_HIT: two banks a tick in the official client too, the hits of one tick one sound here (SKILL_HIT_GAP_MS))
  'act3autochess/chess_char_2_09_b': [12, 'strikes: each 1 s tick of 克里斯汀 S2\'s orb hitting, kd[1] p_imp_blkcrstn_h (ON_PROJECTILE_HIT.projectile_chr_christ_s2)'],
  // (水灯心 S2, act3autochess/chess_char_3_15_b, was listed at 13: her mode's impact sounded on top of each cut's brigid:cut. The cuts
  // are buff damage with no HIT — the kit puts `k: []` on them: none now)
});

/**
 * The attacks whose hit the kit deals itself without the attack's number (`attackId`, else `hitOf`: docs/SIM.md the 'dmg' 11th
 * field): its shot's HIT is then lost, or the skill's stands in for it.
 */
const UNNUMBERED = Object.freeze({
  'char_4230_mcnist S3': 'her cross lands 0.8 s after the throw on the tiles around, and sounds mcnist_skill_attack_hit (the skill\'s, _skillImpact)',
});

/**
 * The cases where the kit's own damage sounds the impact of the skill mode's attack: neither the skill's prefab nor its ability has
 * an impact bank (`kd`), so that damage has another sound or none, and the kit is to name it (`k`, `[]` for none).
 */
const BORROWED = Object.freeze({
  'act3autochess/chess_char_1_09_b': 'gap: 卡达 S2\'s locked drone has a HIT of its own (projectile_chr_cammou_funnel_s2: p_atk_camclickfunnel_n), whose file is not downloaded yet',
});

function hear(c, manifest) {
  const { h, u, a, castOnce } = sweepBattle(c, manifest);
  let plays = 0, fallback = 0, borrowed = 0;
  a._play = () => { plays++; };
  const skillImpact = a._skillImpact.bind(a);
  a._skillImpact = (au, now) => { const n = plays; const r = skillImpact(au, now); if (plays > n) { fallback++; if (au.side !== 'enemy' && !manifest.audio.sfx.units[au.def]?.kd?.[au.skillIndex]?.length) borrowed++; } return r; };
  const noHit = [];
  let t = 0, losses = 0;
  /** @type {{ n: number, by: unknown, tgt: unknown, t: number, own: number, bare: number }[]} */
  const shots = [];
  return onBattleClock((tick) => {
    for (let i = 0, n = Math.round(SECS / h.b.dt); i < n; i++) {
      castOnce();
      h.step();
      tick(t += h.b.dt);
      a.ctx.currentTime = t;
      for (const e of h.events.splice(0)) {
        const before = plays;
        a.handleBattleEvents([e]);
        if (e[0] === 'atk' && e[11] != null) shots.push({ n: e[11], by: e[1], tgt: e[2], t, own: 0, bare: 0 });
        if ((e[0] === 'dmg' || e[0] === 'voidHit') && !e[6]) {
          if (e[10] != null) { for (const x of shots) if (x.n === e[10]) x.own++; }
          else if (e[9] == null) { const x = shots.find((y) => y.by === e[5] && y.tgt === e[1] && !y.own && t - y.t <= 5); if (x) x.bare++; }
        }
        if (e[0] === 'dmg' && e[6] === 3) losses++;
        if (e[0] === 'dmg' && (e[6] === 3 || (e[5] != null && e[5] === e[1])) && plays > before) noHit.push(e);
      }
    }
    return { shots: shots.length, lost: shots.filter((x) => !x.own && x.bare && t - x.t > 3).length, noHit, fallback, borrowed, cast: !u.skill || u.skill.activations > 0, losses };
  });
}

describe('impact sounds across every operator and skill', () => {
  const manifest = NO_DATA ? null : readData('assets.json');
  // docs/rules/diy.md 「선발 훑기 시험」: 规程 reuses 盟约's backup chess keys for other operators, so a 规程 chess run on 盟约's
  // data fields 盟约's operator under the same key without an error
  test('the sweep fields every season\'s chess operators, stand-ins and their skills, each on its season\'s data', { skip: NO_DATA }, () => {
    const want = new Set(Object.values(allSeasonData()).flatMap(({ chess }) => operatorChess(chess).flatMap((k) => [chessPair(chess[k]), ...(chess[k].chessType === 'NORMAL' ? [standInPair(chess[k])] : [])])));
    const fields = sweepCases().filter((c) => c.unit.chessId);
    assert.deepEqual([...want].filter((x) => !fields.some((c) => c.pair === x)), [], 'a chess\'s operator × skill the sweep leaves out (test/helpers/audio-sweep.js sweepCases)');
    const later = fields.filter((c) => c.season);
    assert.ok(later.length >= 80, `${later.length} operators × skills only a later season's chess field`);
    const fielded = (c) => { try { const { u } = sweepBattle(c, manifest); return `${u.def.charId} S${u.def.skill.index + 1}`; } catch { return null; /* nothing fielded */ } };
    const wrong = fields.filter((c) => fielded(c) !== c.pair).map((c) => c.label);
    assert.deepEqual(wrong, [], 'cases that did not field the operator and skill they are counted as: count the chess\'s own, not its 补位 `backup` (chessPair), and run it with its `season` (battleHarness makeBattle)');
  });
  for (const c of NO_DATA ? [] : sweepCases()) {
    test(c.label, () => {
      const r = hear(c, manifest);
      if (!PASSIVE.has(c.label)) assert.ok(r.cast, 'its skill never ran: this case tests nothing of it');
      assert.deepEqual(r.noHit.slice(0, 2), [], 'an HP loss or damage to itself sounded');
      assert.equal(r.lost > 0, !!listedFor(UNNUMBERED, c), `${r.lost} of ${r.shots} attacks land without their number: pass the attack's \`attackId\` (or \`hitOf\`) in the kit's damage — docs/rules/audio.md 「공격 소리 신호」 「나는 중인 공격」`);
      assert.equal(r.borrowed > 0, !!listedFor(BORROWED, c), `${r.borrowed} hits of the kit's own damage sound the mode's attack impact: name their sound in the kit (\`k\`, \`[]\` for none) — docs/rules/audio.md 「공격 소리 신호」 「나는 중인 공격」`);
      const listed = listedFor(REPEATED, c);
      if (listed) assert.ok(r.fallback > FALLBACK_MAX, `${r.fallback} skill-damage impacts: its entry in REPEATED no longer applies`);
      assert.ok(r.fallback <= (listed?.[0] ?? FALLBACK_MAX), `${r.fallback} skill-damage impacts in ${SECS} s: is a tick sounding as a hit? (AudioManager._skillImpact)`);
    });
  }
});
