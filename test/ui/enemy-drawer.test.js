// The 敌方情报 tab of the match-info drawer (ui/enemyDrawer.js EnemiesTab) on the real match path: in the 隐秘核心 round
// the leader box names the hidden leader, not the 最终攻势's (gameLogic leaderIdOf), and a viewer without a wave of its own
// — a spectator seat — lists the followed player's enemies, in the prep (m.field) and in the battle (b.start).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
globalThis.fetch = /** @type {any} */ (async (url) => {
  try {
    const body = readFileSync(path.join(ROOT, 'data', String(url).split('/').pop()), 'utf8');
    return { ok: true, status: 200, json: async () => JSON.parse(body) };
  } catch { return { ok: false, status: 404, json: async () => ({}) }; }
});

const { EnemiesTab } = await import('../../public/js/ui/enemyDrawer.js');
const { data } = await import('../../public/js/data.js');
const { leaderIdOf, isHiddenRound } = await import('../../public/js/ui/gameLogic.js');
const { makeMatch } = await import('../match/harness.js');
const { PHASE } = await import('../../shared/constants.js');
await data.loadAll('enemies', 'bosses', 'factions', 'assets', 'config');

const S = 's_spec';
const FINAL = 'boss_4';
const HIDDEN = 'boss_9';
const HIDDEN_KEY = 'enemy_9017_achunt_2';

function* walk(v) {
  if (Array.isArray(v)) { for (const x of v) yield* walk(x); return; }
  if (v == null || typeof v === 'boolean') return;
  yield v;
  if (typeof v === 'object') yield* walk(v.props?.children);
}
const classed = (tree, c) => [...walk(tree)].filter((n) => typeof n?.props?.class === 'string' && n.props.class.split(/\s+/).includes(c));
const textOf = (v) => [...walk(v)].filter((n) => typeof n === 'string' || typeof n === 'number').join('');
const tab = (pub, enemies) => {
  const tree = EnemiesTab({ pub, enemies, onEnemy: () => {} });
  return { rows: classed(tree, 'erow').length, leader: textOf(classed(tree, 'eboss')) };
};
const nameOf = (id) => data.lookup('bosses', id).name;

test('leaderIdOf: the hidden leader in the hidden round only, from its start on', () => {
  const pub = { bossRound: 14, hiddenRound: 15, bossId: FINAL, hiddenBossId: HIDDEN };
  assert.equal(leaderIdOf({ ...pub, round: 3 }), FINAL);
  assert.equal(leaderIdOf({ ...pub, round: 14 }), FINAL);
  assert.equal(leaderIdOf({ ...pub, round: 15 }), HIDDEN);
  assert.equal(isHiddenRound({ round: 14, bossRound: 14, hiddenRound: null }), false);
  assert.equal(leaderIdOf(null), null);
});

test('敌方情报 in the 隐秘核心: a spectator and a player both read the hidden leader and the wave, in the prep and in the battle', () => {
  const h = makeMatch({ mode: 'coop', difficulty: 'NORMAL', humans: 2, seed: 77, fake: true, clientCombat: true, spectators: [S],
    script: (b) => (b.kind === 'boss' ? { bossDps: 1e9 } : b.kind === 'hidden' ? { bossDps: 1 } : {}) }).start();
  const m = h.m;
  m.bossId = FINAL;
  m.hiddenBossId = HIDDEN;
  h.autoHumans();
  h.drive(() => m.phase === PHASE.PREP && m.round === m.gd.bossRound);
  const before = tab(m.publicView(), h.lastTo(S, 'm.field').nextEnemies);
  assert.ok(before.leader.includes(nameOf(FINAL)) && before.leader.includes('最终攻势'), `the Final Assault's prep: ${before.leader}`);
  // the hidden round opens (Σ activated layers above the threshold)
  for (const p of m.players.values()) { p.bondCountBonus.yanShip = 3; p.layers.yanShip = 601; p.recompute(); }
  h.drive(() => m.phase === PHASE.PREP && m.round === m.gd.hiddenRound);
  assert.equal(m.phase, PHASE.PREP);

  const check = (what, own, followed) => {
    assert.ok(followed?.some((e) => e.enemyKey === HIDDEN_KEY), `${what}: the spectator's list has the hidden leader`);
    for (const [who, list] of [['player', own], ['spectator', followed]]) {
      const v = tab(m.publicView(), list);
      assert.ok(v.rows > 0, `${what}, ${who}: the wave is listed`);
      assert.ok(v.leader.includes(nameOf(HIDDEN)) && v.leader.includes('隐秘核心'), `${what}, ${who}: ${v.leader}`);
      assert.ok(!v.leader.includes(nameOf(FINAL)), `${what}, ${who}: not the leader already beaten`);
    }
  };
  check('prep', m.nextEnemiesFor(h.ps('p_0')), h.lastTo(S, 'm.field').nextEnemies);

  h.drive(() => m.phase === PHASE.HIDDEN_CORE);
  assert.equal(m.phase, PHASE.HIDDEN_CORE);
  const start = h.lastTo(S, 'b.start');
  assert.equal(start.kind, 'hidden');
  check('battle', m.nextEnemiesFor(h.ps('p_0')), start.nextEnemies);
  assert.equal(h.lastTo('p_0', 'b.start').nextEnemies, undefined, 'a player reads its own list (m.private)');
});
