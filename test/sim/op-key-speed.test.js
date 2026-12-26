// test/sim/op-key-speed.test.js — an operator's default skin key table (chararts `DefaultSkin` `_animations`) gives each key a
// playback `speed`, and until 2026-12-07 nothing read it (docs/rules/render.md 「적 키 표의 재생 배율」 오퍼레이터): 수르트 S3
// `Skill_3_Attack` and 스즈란 S2 `Skill2` (1.3) swung at their clip's own length, 클리프하트 S1·S2's channel `Skill_Begin` /
// `Skill_End` (2) and 안드레아나 S2's begin `Skill2_Begin` (2) took twice their official time. tools/local-extract/anim_keys.py
// reads the speeds (`skin.speed`), attack_timing.py puts them on the operator's row (`animSpeed`), tools/build-data.mjs applies
// them (an attack: clip ÷ speed, OnAttack ÷ speed²; a channel's begin / end and a 'state' begin: clip ÷ speed, the begin's
// OnAttack ÷ speed) and stops on a key it does not apply (checkOpKeySpeeds).
// Run: node --test test/sim/op-key-speed.test.js

import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { attackTiming } from '../../server/sim/ai.js';

const read = (rel) => JSON.parse(fs.readFileSync(new URL(`../../${rel}`, import.meta.url), 'utf8'));
const TIMING = read('tools/assets/local-attack-timing.json').ops;
const CHARS = read('data/assets.json').chars;
const CAST = read('tools/assets/local-skill-cast.json').skills;
const SEASONS = fs.readdirSync(new URL('../../data/seasons/', import.meta.url)).sort();
const FILES = ['data/chess.json', 'data/backups.json', ...SEASONS.flatMap((s) => [`data/seasons/${s}/chess.json`, `data/seasons/${s}/backups.json`])]
  .filter((rel) => fs.existsSync(new URL(`../../${rel}`, import.meta.url)));
const WHY = 'the operator key table\'s playback speed (local-attack-timing.json ops `animSpeed`) must reach the sim\'s attack and cast '
  + 'records (`node tools/build-data.mjs --offline`, also `--season <id>`) — docs/rules/render.md 「적 키 표의 재생 배율」';
const near = (a, b, eps = 0.0015) => Math.abs(a - b) <= eps;

/** Every operator record of data/ whose timing row lists key speeds: [file, record, speeds]. */
function* sped() {
  for (const rel of FILES) {
    const j = read(rel);
    for (const u of Object.values(rel.endsWith('backups.json') ? j.units ?? {} : j)) {
      const sp = u && typeof u === 'object' ? TIMING[u.charId]?.animSpeed : null;
      if (sp) yield [rel, u, sp];
    }
  }
}

test('every operator key-table speed reaches the attack and skill cast records — both seasons', () => {
  const bad = [], seen = new Map();
  for (const [rel, u, sp] of sped()) {
    const m = CHARS[u.charId]?.spine?.front;
    const len = (c) => m?.animations?.[c], at = (c) => m?.hits?.[c]?.[0];
    const speedOf = (c) => Object.values(sp).find((e) => e.clip === c)?.speed ?? 1;
    for (const [key, { clip, speed }] of Object.entries(sp)) {
      let found = false;
      for (const a of [u.attackAnim?.base, ...(u.attackAnim?.skills ?? [])]) {
        if (a?.clip !== clip) continue;
        found = true;
        if (a.speed !== speed || !near(a.dur, len(clip) / speed) || !near(a.hit, at(clip) / (speed * speed))) bad.push(`${rel} ${u.chessId ?? u.charId}: ${key} ${JSON.stringify(a)}`);
        else seen.set(`${u.charId} ${key}`, [a.dur, a.hit]);
      }
      for (const s of [u.skill, ...(u.skills ?? [])]) {
        const c = s?.cast;
        // a channel's end clip: timed with its begin (the cast record's `dur`, checked at the begin's key)
        if (c?.hold && CAST[s.prefabId ?? s.skillId]?.ability?.chan?.end === clip) found = true;
        if (c?.hold && c.clip === clip) {
          found = true;
          const end = CAST[s.prefabId ?? s.skillId]?.ability?.chan?.end;
          const want = len(clip) / speed + (end ? len(end) / speedOf(end) : 0);
          if (!near(c.dur, want) || !near(c.hit, at(clip) / speed)) bad.push(`${rel} ${u.chessId ?? u.charId}: ${s.skillId} cast ${JSON.stringify(c)} — want ${want}`);
          else seen.set(`${u.charId} ${key}`, [c.dur, c.hit]);
        } else if (c?.begin && !c.clip && speedOf(clip) === speed && len(clip) && near(c.begin, len(clip) / speed)) {
          found = true;
          seen.set(`${u.charId} ${key}`, c.begin);
        }
      }
      if (!found) bad.push(`${rel} ${u.chessId ?? u.charId}: ${key} (${clip}) reaches no record`);
    }
  }
  assert.deepEqual(bad, [], `${WHY}\n${bad.join('\n')}`);
  // the cases that ran at 1× until 2026-12-07 (the sweep really ran over them)
  assert.deepEqual(seen.get('char_350_surtr Skill_3_Attack')?.map((x) => +x.toFixed(3)), [1.026, 0.237], '수르트 S3: 1.333333 s ÷ 1.3, OnAttack 0.4 ÷ 1.69');
  assert.deepEqual(seen.get('char_358_lisa Skill2')?.map((x) => +x.toFixed(3)), [1.333, 0.473], '스즈란 S2: 1.733333 s ÷ 1.3, OnAttack 0.8 ÷ 1.69');
  assert.deepEqual(seen.get('char_173_slchan Skill_Begin')?.map((x) => +x.toFixed(3)), [1.1, 0.583], '클리프하트 S1·S2: (begin + end) ÷ 2, OnAttack 1.166667 ÷ 2');
  assert.equal(+seen.get('char_218_cuttle Skill2_Begin').toFixed(3), 0.333, '안드레아나 S2: Skill2_Begin 0.666667 s ÷ 2');
});

test('스즈란 S2: the swing at 1.3 lasts the clip ÷ 1.3 and strikes at the OnAttack frame ÷ 1.3² (ai.js attackTiming over the record)', () => {
  const a = read('data/chess.json').chess_char_5_10_b.attackAnim.skills[1];
  // (the record through attackTiming's swing-clip path; an interval far above the clip: the scale stops at `max` 1)
  const t = attackTiming(/** @type {any} */ ({ side: 'enemy', profile: { swingClip: a }, s: { interval: 10 } }));
  assert.ok(near(t.action, 1.733 / 1.3, 0.002), `swing ${t.action} (it was 1.733)`);
  assert.ok(near(t.strike, 0.8 / 1.69, 0.002), `strike ${t.strike} (it was 0.8)`);
});
