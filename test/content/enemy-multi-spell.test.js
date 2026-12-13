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
import { attackTiming, enemyMode } from '../../server/sim/ai.js';
import { TICK } from '../../server/sim/constants.js';

const read = (p) => JSON.parse(fs.readFileSync(new URL(p, import.meta.url), 'utf8'));
const SEASONS = [[null, read('../../data/enemies.json')], ['act3autochess', read('../../data/seasons/act3autochess/enemies.json')]];

/** Enemies whose kit makes the multi-hit attack itself — the engine must not spell again. */
const KIT_OWN = {
  enemy_9021_acduml: 'no engine attack: bosses.js pipeCore shoots its own loop (multiHitTimes)',
  enemy_9021_acduml_2: 'the same',
  enemy_10162_mnctpt: 'profile.deferHit: special.js catapultVolley throws the blackboard `times` stones',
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
  let ran = 0;
  for (const [season, id, m, rec] of all) {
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
    const hits = [];
    h.b.on('damaged', (c) => { if (c.source === e && c.dmg?.isAttack && !(c.dmg.tags || []).length) hits.push(h.b.time); });
    const n = 1 + rec.times;
    h.runUntil(() => hits.length >= n, 30);
    const where = `${season ?? 'base'} ${id}${m ? ` mode ${m}` : ''}`;
    assert.ok(hits.length >= n, `${where}: ${n} hits of one attack (ai.js laterEnemySpells; docs/rules/sim.md 「적 스킬 = 일반 공격 차례」 다중 타격), got ${hits.length}`);
    const scale = attackTiming(e).scale;
    for (let i = 1; i < n; i++) {
      const want = rec.allEv && rec.hits ? (rec.hits[i] - rec.hits[0]) * scale : i * (rec.delta || 0) * scale;
      assert.ok(Math.abs(hits[i] - hits[0] - want) <= TICK + 1e-6, `${where}: spell ${i} ${want.toFixed(3)} s after the first, got ${(hits[i] - hits[0]).toFixed(3)}`);
    }
    // no further hit of this attack: the next comes one attack interval after the first
    h.run(0.05);
    const extra = hits.slice(n).filter((t) => t - hits[0] < e.s.interval - 0.1);
    assert.equal(extra.length, 0, `${where}: no hit beyond 1 + times in one attack (a kit hitting again?)`);
    ran++;
  }
  assert.ok(ran >= 4, `the sweep ran (${ran} of ${all.length} records)`);
});
