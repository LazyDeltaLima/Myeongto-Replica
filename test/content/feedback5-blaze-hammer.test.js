// Community report of 2026-10-06 「维多利亚的锁血锤和烛煌的锁血只生效了一个」 (item 5). The official client answers one lethal hit
// with every buff the unit holds (constants.js FATAL_PRIO, docs/rules/sim.md 「치명타 한 번에 도는 불사의 차례」): 烛煌's
// blaze2_t_2 puts her 倒地 and 坚固维式重锤's buff opens its 8 s of 不死 on the same hit, neither asking about the other. The
// hammer used to wait for a lethal hit while she was 倒地 (maintainer decision 2026-10-07, withdrawn 2026-12-10).
// Right after that hit blaze2_switchbegin clears her buffs — the hammer's 8 s too, a plain buff — and takes the global
// buffs anew: the hammer's lock is a new one, so the lethal hit while she is 倒地 opens it again (docs/rules/sim.md
// 「블레이즈 디 이그나이팅 스파크 재능 2의 쓰러짐과 일어남」).

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { makeBattle, enemyRec } from '../helpers/battleHarness.js';
import { hasGeneratedData } from '../../server/sim/simdata.js';
import { holdsUndying } from '../../server/sim/content/items/battle.js';

const REAL = { skip: !hasGeneratedData() };

/** 烛煌 (elite) carrying `items`, hit for 3000 true damage every 2 s by a far enemy; the timeline of her savers. */
function run(items) {
  const h = makeBattle({
    units: [{ chessId: 'chess_char_5_03_b', row: 9, col: 4, items }],
    enemies: [{ key: 'enemy_far', time: 0, route: 0 }],
    defs: { enemies: { enemy_far: enemyRec({ key: 'enemy_far', hp: 1e9, atk: 0, bat: 99, speed: 0.0001 }) } },
    timeLimit: 120, seed: 3,
  });
  const u = h.unit('chess_char_5_03_b');
  const out = { downedAt: null, heldAt: null, heldTo: null, deathAt: null };
  h.b.every(2, () => { const e = h.b.enemies.find((x) => x.alive); if (e && u.alive) h.b.dealDamage(e, u, { amount: 3000, type: 'true', canDodge: false }); });
  h.b.on('death', (c) => { if (c.unit === u && out.deathAt == null) out.deathAt = h.b.time; }, { priority: -1000 });
  h.step(); // the battle-start deployment
  while (!h.b.finished && h.b.time < 60 && u.alive) {
    h.step();
    if (out.downedAt == null && u.mem.downed) out.downedAt = h.b.time;
    if (holdsUndying(h.b, u)) { out.heldAt ??= h.b.time; out.heldTo = h.b.time; }
  }
  return out;
}

test('烛煌 + 坚固维式重锤: the hit that puts her 倒地 spends the lock, the fall gives it anew: 8 s of 不死 at the next lethal hit', REAL, () => {
  const w = run(['chess_item_3_09_e_a']);
  assert.ok(w.downedAt != null && w.downedAt < 2.1, `倒地 at the first lethal hit (2 s), got ${w.downedAt}`);
  assert.equal(w.heldAt, w.downedAt, 'the lock at the same hit (and her own 0.3 s)');
  assert.ok(Math.abs(w.heldTo - 16) < 0.1, `the 6000 barrier is gone at 6 s, the lethal hit at 8 s opens the new lock's 8 s, got ${w.heldTo}`);
  assert.ok(w.deathAt > 15.9 && w.deathAt < 18.1, `she falls after that window, got ${w.deathAt}`);
  const bare = run([]);
  assert.ok(Math.abs(bare.heldAt - bare.downedAt) < 0.01 && Math.abs(bare.heldTo - bare.downedAt - 0.3) < 0.1,
    `without the hammer: 绝处重燃's own 0.3 s (inv_duration), got ${bare.heldAt}–${bare.heldTo}`);
  assert.ok(Math.abs(bare.deathAt - 8) < 0.1, `without the hammer she falls at 8 s, got ${bare.deathAt}`);
});
