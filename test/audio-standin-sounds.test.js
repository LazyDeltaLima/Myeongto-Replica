// test/audio-standin-sounds.test.js — the 补位 stand-ins' skill hits that the kit deals itself sound their own banks (docs/rules/audio.md
// 「예비 오퍼레이터의 소리」). The sweep of test/audio-skill-silence.test.js casts before its dummies can be targeted, so these cast a second later.

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readData, sweepCases, sweepBattle, onBattleClock } from './helpers/audio-sweep.js';

/** The files `label`'s unit sounds, by the time after its cast. */
function hear(label, secs) {
  const { h, u, a, castOnce } = sweepBattle(sweepCases().find((c) => c.label === label), readData('assets.json'), () => 0.5);
  return onBattleClock((tick) => {
    /** @type {{ f: string | undefined, t: number }[]} */
    const played = [];
    let t = 0, castAt = Infinity;
    a._play = (/** @type {string} */ url) => { played.push({ f: url.split('/').pop(), t: t - castAt }); };
    while (t < 1 + secs) {
      if (t > 1) castOnce();
      h.step();
      tick(t += h.b.dt);
      a.ctx.currentTime = t;
      if (castAt === Infinity && u.skill.activations) castAt = t;
      a.handleBattleEvents(h.events.splice(0));
    }
    return played.filter((p) => p.t >= 0);
  });
}

test('郁金香 S3: every slash sounds its HIT (ON_ABILITY_HIT.skchr_acpion_3.1), 1/6 s apart', () => {
  const hits = hear('stand-in char_608_acpion S3', 1.75).filter((p) => /p_imp_apisword_d[13]/.test(p.f ?? ''));
  assert.equal(hits.length, 8);
  assert.ok(hits.every((p, i) => !i || Math.abs(p.t - hits[i - 1].t - 1 / 6) < 0.04));
});

test('Pith S3: her cast sounds accast_skill_aoe on each enemy it hits, before any shot lands', () => {
  const hits = hear('stand-in char_612_accast S3', 0.2).filter((p) => p.f === 'p_imp_nmag_n.mp3');
  assert.equal(hits.length, 3);
});
