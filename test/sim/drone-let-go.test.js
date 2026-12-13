// test/sim/drone-let-go.test.js — a lock drone let go of an enemy that still stands comes back on the screen too
// (docs/rules/fx.md 「驭械术师 드론」): every 驭械术师 whose drones lock a target (modes.json `funnels` … `lock`) has its kit
// send 'fx' 'droneBack' { tid } when the drone stops on a living enemy it can no longer target (the client's
// MultiFunnelHitBehaviour.StopProjectile: the projectile stops and the drone returns). The screen sees only a fallen
// target by itself (fxgame.js droneLock `watch`), so a kit that stops without it leaves the drone drawn on the enemy.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { makeBattle, enemyRec, checkInvariants } from '../helpers/battleHarness.js';
import { field as pieceField } from '../helpers/seasonPieces.js';

const MODES = new URL('../../public/assets/local/fx/modes.json', import.meta.url);
const NO_MODES = !existsSync(MODES);
const ENEMIES = { enemy_dummy: enemyRec({ key: 'enemy_dummy', hp: 1e9, speed: 0, mass: 0 }) };

/** @param {object} unit */
function plain(unit) {
  const h = makeBattle({
    defs: { enemies: ENEMIES }, timeLimit: 120, autoFinish: false, seed: 5, captureNoisy: true, flags: { dpPerSec: 0, dpMax: 999 },
    units: [{ uid: 1, row: 10, col: 4, ...unit }],
  });
  h.step();
  return { h, u: h.unit(1) };
}

// Each lock-drone operator fielded with a skill whose drones lock (a new one needs its line here: the sweep fails without it)
const FIELD = {
  char_4013_kjera: () => plain({ chessId: 'chess_char_3_20_a', skillIndex: 1 }),            // 耶拉 S2
  char_4040_rockr: () => plain({ chessId: 'chess_char_2_10_a', skillIndex: 1 }),            // 洛洛 S2
  char_1038_whitw2: () => plain({ chessId: 'chess_char_6_18_a', skillIndex: 0 }),           // 荒芜拉普兰德 S1
  char_377_gdglow: () => plain({ diy: { slot: 'chess_char_5_diy1_a', charId: 'char_377_gdglow', skillIndex: 0, uniEquipId: null }, elite: false }),   // 澄闪 S1
  char_328_cammou: () => pieceField('chess_char_1_09_a', { skill: 1 }),                      // 卡达 S2
};

test('every lock drone let go of a standing enemy it can no longer target sends droneBack with that enemy', { skip: NO_MODES && 'no extracted modes.json' }, () => {
  const modes = JSON.parse(readFileSync(MODES, 'utf8'));
  const lockOps = Object.keys(modes).filter((id) => (modes[id]?.funnels || []).some((l) => Array.isArray(l) && l.some((f) => f?.lock)));
  assert.ok(lockOps.includes('char_4013_kjera') && lockOps.includes('char_328_cammou'), `the sweep reads the lock drones: ${lockOps}`);
  for (const id of lockOps) {
    assert.ok(FIELD[id], `${id} has lock drones (modes.json funnels): field it in FIELD with a skill whose drones lock`);
    const { h, u } = FIELD[id]();
    const e = h.spawn('enemy_dummy', { pos: [10, 6] });
    assert.ok(u.skill.activate('test', { free: true }), `${id}: its skill`);
    const mine = (kind) => h.eventsOf('fx').filter((x) => x[1] === kind && x[4]?.id === u.id);
    assert.ok(h.runUntil(() => mine('drone').length > 0, 10), `${id}: a drone hits`);
    h.b.addBuff(e, { key: 'test:untargetable', flags: { untargetable: true } });
    const hits = mine('drone').length;
    h.run(2);
    const back = mine('droneBack');
    assert.ok(back.length > 0, `${id}: the drone let go of a standing enemy comes back (kits/ops: battle.fx('droneBack') where it stops)`);
    assert.ok(back.every((x) => x[4].tid === e.id), `${id}: droneBack names the enemy it left`);
    assert.equal(mine('drone').length, hits, `${id}: no drone hit after it`);
    assert.ok(e.alive);
    checkInvariants(h.b);
  }
});
