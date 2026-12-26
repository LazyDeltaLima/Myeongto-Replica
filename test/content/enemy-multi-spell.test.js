// An enemy's normal attack that is a MultiMeleeAttack / MultiRangedAttack spells 1 + `times` times, each later spell at the
// clip's next OnAttack (`allEv` + `hits`) or `delta` after the one before, × the swing's scale — the engine's
// (ai.js laterEnemySpells; docs/rules/sim.md 「적 스킬 = 일반 공격 차례」 다중 타격). A sweep over every enemy whose attack
// record (or a mode's) carries `times`, in every season's data; those whose kit makes the attack itself are listed with why.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { makeBattle, chessRec } from '../helpers/battleHarness.js';
import * as enemiesMod from '../../server/sim/content/enemies.js';
import * as bossesMod from '../../server/sim/content/bosses.js';
import { attackTiming, enemyMode, multiHitTimes } from '../../server/sim/ai.js';
import { stopSteps } from '../../server/sim/projectiles.js';
import { TICK } from '../../server/sim/constants.js';

const read = (p) => JSON.parse(fs.readFileSync(new URL(p, import.meta.url), 'utf8'));
const SEASONS = [[null, read('../../data/enemies.json')], ['act3autochess', read('../../data/seasons/act3autochess/enemies.json')]];

/** Enemies whose kit makes the multi-hit attack itself — the engine must not spell again. */
const KIT_OWN = {
  enemy_9021_acduml: 'no engine attack: bosses.js pipeCore shoots its own loop (multiHitTimes)',
  enemy_9021_acduml_2: 'the same',
  enemy_10162_mnctpt: 'profile.ownSpell: special.js catapultThrow throws a stone at each spell, blackboard `times` (test/sim/catapult-volley.test.js)',
  enemy_1385_winbom: 'profile.deferHit: critic.js kitJetCanister channels its own hits',
  enemy_1385_winbom_2: 'the same',
};

const WALL = chessRec({ id: 't_wall', profession: 'TANK', stats: { atk: 0, maxHp: 1e9, def: 0, res: 0, blockCnt: 9 }, rangeGrid: [[0, 0]], skill: null });

/** [season, enemy id, mode name or null, record] for every record with `times`. */
function cases() {
  const out = [];
  for (const [season, E] of SEASONS) {
    for (const [id, d] of Object.entries(E)) {
      const a = d.attackAnim;
      if (!a) continue;
      if (a.times > 0) out.push([season, id, null, a]);
      for (const [m, r] of Object.entries(a.modes || {})) if (r && r.times > 0) out.push([season, id, m, r]);
    }
  }
  return out;
}

test('every enemy normal attack with `times` spells 1 + times times on its target, at the clip\'s OnAttack frames or `delta` apart × the swing\'s scale', () => {
  const all = cases();
  let ran = 0, scaled = 0;
  // (`aspd`: also at a clip scale whose events and waits fall between two frames)
  for (const [season, id, m, rec, aspd] of all.flatMap((c) => [[...c, 0], [...c, 400]])) {
    if (KIT_OWN[id]) continue;
    const h = makeBattle({
      content: 'generic', extraContent: [enemiesMod, bossesMod], seed: 7, autoFinish: false, timeLimit: 600, season: season ?? undefined,
      defs: { chess: { t_wall: WALL } }, kits: { t_wall: () => ({ trait: { noAttack: true } }) }, units: [{ chessId: 't_wall', row: 9, col: 5 }],
    });
    h.step();
    const e = h.spawn(id, { pos: [9, 5], routeIndex: 0, mods: { speedMul: 0 } });
    // (its skills held back: only its normal attack on the wall — 锏's 速杀 would carry it past its blocker)
    for (const a of e.mem.ab.list) if ('left' in a) a.cond = () => false;
    if (m != null) enemyMode(h.b, e, m);
    if (aspd) h.b.addBuff(e, { key: 'test:aspd', persist: true, mods: { aspd } });
    const hits = [];
    h.b.on('damaged', (c) => { if (c.source === e && c.dmg?.isAttack && !(c.dmg.tags || []).length) hits.push(h.b.time); });
    const n = 1 + rec.times;
    h.runUntil(() => hits.length >= n, 30);
    const where = `${season ?? 'base'} ${id}${m ? ` mode ${m}` : ''} aspd +${aspd}`;
    assert.ok(hits.length >= n, `${where}: ${n} hits of one attack (ai.js laterEnemySpells; docs/rules/sim.md 「적 스킬 = 일반 공격 차례」 다중 타격), got ${hits.length}`);
    const scale = attackTiming(e).scale, frame = (s) => Math.ceil(s * scale / TICK - 1e-6);
    if (scale !== 1) scaled++;
    for (let i = 1; i < n; i++) {
      const want = rec.allEv && rec.hits ? frame(rec.hits[i]) - frame(rec.hits[0]) : i * stopSteps((rec.delta || 0) * scale);
      assert.equal(Math.round((hits[i] - hits[0]) / TICK), want, `${where}: frames from the first spell to spell ${i} (scale ${scale}; ai.js multiHitTimes)`);
    }
    // no further hit of this attack: the next comes one attack interval after the first
    h.run(0.05);
    const extra = hits.slice(n).filter((t) => t - hits[0] < e.s.interval - 0.1);
    assert.equal(extra.length, 0, `${where}: no hit beyond 1 + times in one attack (a kit hitting again?)`);
    ran++;
  }
  assert.ok(ran >= 8 && scaled >= 4, `the sweep ran (${ran} of ${all.length * 2}, ${scaled} at another scale than 1)`);
});

test('multiHitTimes: whole frames — each wait rounded on its own, each event at its own frame from the clip\'s start', () => {
  const frames = (...a) => multiHitTimes(...a).map((t) => Math.round(t / TICK * 1e6) / 1e6);
  assert.deepEqual(frames({ times: 2, delta: 0.25, dur: 3, hit: 1 }, 1, 3, null), [31, 39, 47], '0.25 s is 8 frames, twice 16');
  assert.deepEqual(frames({ times: 2, delta: 0.25, dur: 3, hit: 0.51 }, 0.51, 3, null), [16, 24, 32], 'from the frame of the first event');
  assert.deepEqual(frames({ times: 1, dur: 3, hit: 1 }, 1, 3, null), [31, 32], 'no wait is still one frame');
  assert.deepEqual(frames({ times: 1, dur: 3, wait: 0, pre: 0.5 }, 0.5, 3, null), [15, 16], 'a time before the first one is its own frames, no event\'s');
  assert.deepEqual(frames({ times: 1, allEv: 1, hits: [0.5, 0.9], dur: 2 }, 0.35, 1.4, null), [11, 19], '10.5 and 18.9');
});

test('假想敌：管: the three shots of her attack leave 8 frames apart (0.25 s each)', () => {
  for (const id of ['enemy_9021_acduml', 'enemy_9021_acduml_2']) {
    const h = makeBattle({ timeLimit: 120, autoFinish: false, seed: 3, units: [{ chessId: 't_wall', row: 10, col: 4 }], enemies: [], defs: { chess: { t_wall: WALL } } });
    h.step();
    const e = h.spawn(id, { pos: [10, 8], tag: 'boss', mods: { speedMul: 0 } });
    const shots = [], add = h.b.addProjectile.bind(h.b);
    h.b.addProjectile = (p) => { if (p.source === e) shots.push(h.b.tickCount); return add(p); };
    h.runUntil(() => shots.length >= 3, 20);
    assert.deepEqual(shots.map((t) => t - shots[0]), [0, 8, 16], `${id} (docs/rules/sim.md 「전투 코루틴 차례」)`);
  }
});

// A DuoRangedAttack (`duo`: tools/local-extract/attack_timing.py duo_fields) casts on up to `n` targets in one spell, and with
// `last` a spell that found one target casts on it once more at once — “自在”'s second form 「普通攻击进行两次」, until
// 2026-12-13 a kit's non-attack second hit (docs/rules/sim.md 「적 스킬 = 일반 공격 차례」 다중 타격 DuoRangedAttack).
/** [season, enemy id, mode name or null, record] for every record (or its `combat`) with `duo`. */
function duoCases() {
  const out = [];
  for (const [season, E] of SEASONS) {
    for (const [id, d] of Object.entries(E)) {
      const a = d.attackAnim;
      if (!a) continue;
      for (const [m, r] of [[null, a], ...Object.entries(a.modes || {})]) if (r && (r.duo || r.combat?.duo)) out.push([season, id, m, r.duo || r.combat.duo]);
    }
  }
  return out;
}

test('every enemy DuoRangedAttack strikes up to `n` targets in one spell, and one target twice at once when `last`', () => {
  const all = duoCases();
  let ran = 0;
  for (const [season, id, m, duo] of all) {
    for (const walls of [1, 2]) {
      const units = [{ chessId: 't_wall', row: 9, col: 5 }, { chessId: 't_wall', row: 9, col: 6 }].slice(0, walls);
      const h = makeBattle({
        content: 'generic', extraContent: [enemiesMod, bossesMod], seed: 7, autoFinish: false, timeLimit: 600, season: season ?? undefined,
        defs: { chess: { t_wall: WALL } }, kits: { t_wall: () => ({ trait: { noAttack: true } }) }, units,
      });
      h.step();
      const e = h.spawn(id, { pos: [9, 5], routeIndex: 0, mods: { speedMul: 0 } });
      for (const a of e.mem.ab?.list ?? []) if ('left' in a) a.cond = () => false;
      if (m != null) enemyMode(h.b, e, m);
      const hits = [];
      h.b.on('damaged', (c) => { if (c.source === e && c.dmg?.isAttack && !(c.dmg.tags || []).length) hits.push([h.b.time, c.target]); });
      h.runUntil(() => e.stats.attacks >= 1, 30);
      h.run(1.5);   // (its shots land)
      const first = hits.filter(([t]) => t - hits[0][0] < e.s.interval - 0.1);
      const where = `${season ?? 'base'} ${id}${m ? ` mode ${m}` : ''}, ${walls} target(s)`;
      const want = walls === 1 ? (duo.last ? 2 : 1) : Math.min(2, duo.n || 2);
      assert.equal(first.length, want, `${where}: ${want} hits of its first attack (ai.js enemyStrike duoOf; docs/rules/sim.md 「적 스킬 = 일반 공격 차례」 다중 타격)`);
      if (walls === 2) assert.equal(new Set(first.map(([, t]) => t)).size, want, `${where}: one hit on each target`);
      // (one target: both shots leave at the one spell and fly alike; two targets at other distances land apart)
      if (walls === 1) assert.ok(first.every(([t]) => Math.abs(t - first[0][0]) <= TICK + 1e-6), `${where}: its shots in one spell`);
      ran++;
    }
  }
  assert.ok(all.some(([, id, m, d]) => id === 'enemy_1517_xi' && m === 'Reborn' && d.last === 1) && ran >= 4, `the sweep ran (${ran} of ${all.length * 2})`);
});
