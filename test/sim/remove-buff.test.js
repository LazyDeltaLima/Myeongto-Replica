// docs/SIM.md §3 (removeBuff): synthetic callbacks exercise the public API's re-entrant removal contract.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { makeBattle, chessRec, enemyRec, checkInvariants } from '../helpers/battleHarness.js';

const KEY = 'test:stack';
const make = () => makeBattle({
  defs: { chess: { remove_a: chessRec({ id: 'remove_a', skill: null }) } },
  units: [{ chessId: 'remove_a', row: 10, col: 4 }], content: 'none', autoFinish: false,
});

test('removeBuff: nested removals retain reverse callback order, real counts, flags and status events', () => {
  const h = make(); h.step();
  const u = h.unit('remove_a'), calls = [], nested = [];
  let expired = 0;
  const record = name => calls.push([name, u.buffs.filter(b => b.key === KEY).length, u.s.aspd, !!u.flags.disarm]);
  h.b.addBuff(u, { key: 'test:other', visible: true, onRemove: () => record('other') });
  const add = (name, onRemove) => h.b.addBuff(u, {
    key: KEY, refresh: 'independent', maxStacks: 10, visible: true,
    mods: { aspd: 1 }, flags: { disarm: true },
    onRemove: () => { record(name); onRemove?.(); }, onExpire: () => expired++,
  });
  add('oldest');
  const middle = add('middle');
  add('next');
  add('latest', () => {
    nested.push(h.b.removeBuff(u, middle));
    nested.push(h.b.removeBuff(u, 'test:other'));
  });

  assert.equal(h.b.removeBuff(u, KEY), 3, 'the nested removals are counted by their own calls');
  assert.deepEqual(nested, [1, 1]);
  assert.deepEqual(calls, [
    ['latest', 3, 103, true], ['middle', 2, 102, true], ['other', 2, 102, true],
    ['next', 1, 101, true], ['oldest', 0, 100, false],
  ]);
  assert.equal(expired, 0, 'explicit removal never calls onExpire');
  assert.deepEqual(u.buffs, []);
  assert.deepEqual(h.eventsOf('status'), [
    ['status', u.id, 'test:other', 1], ['status', u.id, KEY, 1],
    ['status', u.id, 'test:other', 0], ['status', u.id, KEY, 0],
  ]);
  assert.equal(h.b.removeBuff(u, middle), 0, 'an already removed object is a no-op');
  assert.equal(h.b.removeBuff(u, KEY), 0);
  assert.equal(h.b.removeBuff(null, KEY), 0);
  assert.deepEqual(h.b.errors, []);
  checkInvariants(h.b);
});

test('removeBuff: a callback can replace a pending match without removing the new same-key instance', () => {
  const h = make(); h.step();
  const u = h.unit('remove_a'), calls = [];
  let nestedCount, added;
  const add = (name, onRemove) => h.b.addBuff(u, {
    key: KEY, refresh: 'independent', maxStacks: 10,
    onRemove: () => { calls.push(name); onRemove?.(); },
  });
  add('oldest');
  const middle = add('middle');
  add('latest', () => {
    nestedCount = h.b.removeBuff(u, middle);
    added = add('new');
  });

  assert.equal(h.b.removeBuff(u, KEY), 2);
  assert.equal(nestedCount, 1);
  assert.deepEqual(calls, ['latest', 'middle', 'oldest']);
  assert.equal(u.buffs.length, 1);
  assert.equal(u.buffs[0], added);
  assert.equal(h.b.removeBuff(u, middle), 0, 'same key does not make an absent object match');
  assert.equal(h.b.removeBuff(u, added), 1);
  assert.equal(h.b.removeBuff(u, added), 0);
  assert.deepEqual(calls, ['latest', 'middle', 'oldest', 'new']);
  assert.deepEqual(h.b.errors, []);
  checkInvariants(h.b);
});

// docs/rules/sim.md 「버프 끝 표시와 다음 버프 검사」: the client's Buff.MarkFinish (FinishBuffsById / FinishBuff) turns a buff
// off at once and runs its ON_BUFF_FINISH at the unit's next BuffContainer._CheckFinishedBuffs.
test('finishBuff: off at once, its finish (status end, onRemove) at the unit\'s next buff check — tick end, new buff, damage, leaving', () => {
  const h = make(); h.step();
  const u = h.unit('remove_a');
  const ends = [];
  const mark = (key) => h.b.addBuff(u, { key, visible: true, mods: { aspd: 10 }, flags: { disarm: true }, onRemove: () => ends.push([key, h.b.time]) });
  const aspd0 = u.s.aspd;
  mark('test:a');
  assert.equal(h.b.finishBuff(u, 'test:a'), 1);
  assert.equal(u.findBuff('test:a'), null, 'off the list at once');
  assert.equal(u.s.aspd, aspd0, 'its mods leave with the mark (MarkFinish → OnDisable)');
  assert.ok(!u.flags.disarm, 'its flags too');
  assert.deepEqual(ends, [], 'its finish waits');
  assert.ok(!h.eventsOf('status').some((e) => e[2] === 'test:a' && e[3] === 0), 'no status end yet');
  h.step();
  assert.deepEqual(ends.map((e) => e[0]), ['test:a'], 'ended at the end of its buff tick');
  assert.ok(h.eventsOf('status').some((e) => e[2] === 'test:a' && e[3] === 0), 'status end at the finish');
  // a new buff checks first (NewBuff)
  mark('test:b'); h.b.finishBuff(u, 'test:b');
  h.b.addBuff(u, { key: 'test:c', onRemove: () => ends.push(['test:c']) });
  assert.deepEqual(ends.map((e) => e[0]), ['test:a', 'test:b'], 'a new buff ends the marked one first');
  // a damage instance on it checks after (OnTakeDamage)
  mark('test:d'); h.b.finishBuff(u, 'test:d');
  h.b.dealDamage(u, u, { amount: 1, type: 'true' });
  assert.deepEqual(ends.map((e) => e[0]), ['test:a', 'test:b', 'test:d'], 'a damage instance ends it');
  // the latest marked ends first (the client walks its list backwards)
  mark('test:e'); mark('test:f'); h.b.finishBuff(u, 'test:e'); h.b.finishBuff(u, 'test:f');
  h.b.retreat(u, { dying: false });
  assert.deepEqual(ends.slice(-3).map((e) => e[0]), ['test:f', 'test:e', 'test:c'], 'its leaving ends both, the latest first, then every buff left (BuffContainer.Clear)');
  assert.equal(h.b.finishBuff(u, 'test:none'), 0);
  assert.deepEqual(h.b.errors, []);
  checkInvariants(h.b);
});

test('finishBuff from a finish: an older buff ends in the same check, a newer one at the next (_CheckFinishedBuffs walks its list backwards)', () => {
  const h = make(); h.step();
  const u = h.unit('remove_a');
  const ends = [];
  const add = (key, onRemove) => h.b.addBuff(u, { key, onRemove: () => { ends.push(key); onRemove?.(); } });
  add('test:old');
  add('test:mid', () => { h.b.finishBuff(u, 'test:old'); h.b.finishBuff(u, 'test:new'); });
  add('test:new');
  h.b.finishBuff(u, 'test:mid');
  h.b._buffCheck(u);
  assert.deepEqual(ends, ['test:mid', 'test:old'], 'the older one, still ahead of the walk, ends with it (docs/rules/sim.md 「버프 끝 표시와 다음 버프 검사」)');
  assert.equal(u.findBuff('test:new'), null, 'the newer one is marked');
  h.step();
  assert.deepEqual(ends, ['test:mid', 'test:old', 'test:new'], 'and ends at the next check');
  assert.deepEqual(h.b.errors, []);
  checkInvariants(h.b);
});

test('a broken shield: its onBreak at once, its finish (status end, onRemove) at the next check after the hit\'s ON_TAKE_DAMAGE (BlockDamage → FinishBuff → ON_BUFF_FINISH)', () => {
  const h = make(); h.step();
  const u = h.unit('remove_a');
  const order = [];
  h.b.on('hpDamage', (c) => { if (c.target === u) order.push('hpDamage'); });
  h.b.on('damaged', (c) => { if (c.target === u) order.push(`damaged ${u.findBuff('test:shield') ? 'with' : 'without'} it`); });
  for (const [what, shield] of [['amount', { shield: 5 }], ['hits', { shieldHits: 1 }]]) {
    order.length = 0;
    h.b.addBuff(u, { key: 'test:shield', visible: true, ...shield, onBreak: () => order.push('break'), onRemove: () => order.push('finish') });
    h.b.drainEvents();
    h.b.dealDamage(null, u, { amount: 10, type: 'true' });
    const want = what === 'amount' ? ['break', 'hpDamage', 'damaged without it', 'finish'] : ['break', 'damaged without it', 'finish'];
    assert.deepEqual(order, want, `${what}: the cause — damage.js absorbShields ends a broken shield at once (docs/rules/sim.md 「버프 끝 표시와 다음 버프 검사」)`);
    const evs = h.b.drainEvents();
    const end = evs.findIndex((e) => e[0] === 'status' && e[2] === 'test:shield' && e[3] === 0);
    assert.ok(end > evs.findIndex((e) => e[0] === 'dmg' || e[0] === 'voidHit'), `${what}: the status ends after the hit`);
  }
  assert.deepEqual(h.b.errors, []);
  checkInvariants(h.b);
});

test('finishBuff: every event of the unit\'s buff container ends a marked buff — the heal and damage it deals, a status on it, its kill (BuffContainer.On… → _CheckFinishedBuffs)', () => {
  const h = makeBattle({
    defs: { chess: { remove_a: chessRec({ id: 'remove_a', skill: null }), remove_b: chessRec({ id: 'remove_b', skill: null }) } },
    units: [{ chessId: 'remove_a', row: 10, col: 4 }, { chessId: 'remove_b', row: 10, col: 5 }], content: 'none', autoFinish: false,
  });
  h.step();
  const u = h.unit('remove_a'), v = h.unit('remove_b');
  const ends = [];
  // each case marks a buff on `u` and fires one event of u's buff container; the finish must come before any buff tick
  const cases = [
    ['heal it deals (OnAfterOutputHeal)', () => { v.hp = v.s.maxHp / 2; h.b.heal(u, v, 1); }],
    ['damage it deals (OnCalculateDamage, OnAfterOutputDamage)', () => h.b.dealDamage(u, v, { amount: 1, type: 'true' })],
    ['a status on it (OnOwnerAbnormalFlagDirty)', () => h.b.applyStatus(u, 'stun', { duration: 0.1, force: true })],
    ['its kill (OnTargetKilled)', () => h.b.kill(v, u)],
  ];
  for (const [what, fire] of cases) {
    h.b.addBuff(u, { key: 'test:mark', onRemove: () => ends.push(what) });
    h.b.finishBuff(u, 'test:mark');
    assert.equal(ends.at(-1) === what, false);
    fire();
    assert.equal(ends.at(-1), what, `${what} ends the marked buff at once — the cause: an engine event of the unit without _buffCheck (docs/rules/sim.md 「버프 끝 표시와 다음 버프 검사」)`);
  }
  assert.deepEqual(h.b.errors, []);
});

test('a buff that runs out ends at the end of its unit\'s buff tick, after the other buffs ticked (Buff.OnTick → DecStackCntOrMarkFinish)', () => {
  const h = make(); h.step();
  const u = h.unit('remove_a');
  const order = [];
  h.b.addBuff(u, { key: 'test:short', duration: h.b.dt / 2, onExpire: () => order.push('expire') });
  h.b.addBuff(u, { key: 'test:later', onTick: () => order.push('tick') });
  h.step();
  assert.deepEqual(order, ['tick', 'expire']);
  assert.deepEqual(h.b.errors, []);
});

test('event priority: the buff list keeps higher prio first, equal ones in the order gained — its ticks, its shields, its buff check backwards (SortedDoubleBufferedBuffList.Add)', () => {
  const h = make(); h.step();
  const u = h.unit('remove_a');
  const ticks = [], ends = [];
  const add = (key, prio, extra = {}) => h.b.addBuff(u, { key, prio, interval: 0.001, onTick: () => { ticks.push(key); }, onRemove: () => { ends.push(key); }, ...extra });
  add('test:d1', 0);
  add('test:low', -1000, { onRemove: () => { ends.push('test:low'); h.b.finishBuff(u, 'test:high'); h.b.finishBuff(u, 'test:d1'); } });
  add('test:high', 2000);
  add('test:d2', 0);
  const why = 'docs/rules/sim.md 「버프 끝 표시와 다음 버프 검사」 — the buff list follows the template onEventPriority (buffs.js prio, battle/status.js addBuff)';
  assert.deepEqual(u.buffs.map((b) => b.key), ['test:high', 'test:d1', 'test:d2', 'test:low'], why);
  h.step();
  assert.deepEqual([...new Set(ticks)], ['test:high', 'test:d1', 'test:d2', 'test:low'], `ticks in list order: ${why}`);
  // finishing low and d2: the backward walk meets low first; low's finish marks high and d1, both still ahead of the walk
  h.b.finishBuff(u, 'test:d2'); h.b.finishBuff(u, 'test:low');
  h.b._buffCheck(u);
  assert.deepEqual(ends, ['test:low', 'test:d2', 'test:d1', 'test:high'], `the check walks the list backwards: ${why}`);
  // shields: the higher priority one is spent first, a lower one after the plain one
  h.b.addBuff(u, { key: 'test:shPlain', shield: 100 });
  h.b.addBuff(u, { key: 'test:shLow', shield: 100, prio: -1000 });
  h.b.addBuff(u, { key: 'test:shHigh', shield: 100, prio: 2000 });
  h.b.dealDamage(null, u, { amount: 150, type: 'true', sourceless: true, tags: ['test'] });
  assert.equal(u.findBuff('test:shHigh'), null, `the higher priority shield broke first: ${why}`);
  assert.equal(u.findBuff('test:shPlain').shield, 50, 'then the plain one');
  assert.equal(u.findBuff('test:shLow').shield, 100, 'the lower one untouched');
  assert.deepEqual(h.b.errors, []);
  checkInvariants(h.b);
});

// docs/rules/sim.md 「버프 끝 표시와 다음 버프 검사」 필드를 떠날 때: Entity.OnFinish → BuffContainer.OnOwnerFinish → Clear
// runs every buff's ON_BUFF_FINISH (here onRemove) after the `death` handlers (they read the buffs as the client's
// ON_OWNER_KILLED graphs do) — an operator's but its persistent buffs, an enemy's all
test('leaving the field ends every buff with its finish, front to back, after the `death` handlers — ally and enemy', () => {
  const h = makeBattle({
    defs: { chess: { remove_a: chessRec({ id: 'remove_a', skill: null }) }, enemies: { remove_e: enemyRec({ key: 'remove_e', hp: 100, atk: 0, speed: 0 }) } },
    units: [{ chessId: 'remove_a', row: 10, col: 4 }], enemies: [{ key: 'remove_e', time: 0, pos: [10, 7] }],
    content: 'none', autoFinish: false,
  });
  h.step();
  const u = h.unit('remove_a'), e = h.enemies()[0];
  const ends = [];
  const add = (x, key, o = {}) => h.b.addBuff(x, { key, visible: true, onRemove: () => ends.push(key), ...o });
  add(u, 'test:a1'); add(u, 'test:a2'); add(u, 'test:keep', { persist: true });
  add(e, 'test:e1'); add(e, 'test:e2');
  const seen = [];
  h.b.on('death', (c) => seen.push([c.unit === u ? 'ally' : 'enemy', ends.length, c.unit.buffs.map((b) => b.key)]));
  h.b.retreat(u, { dying: false });
  assert.deepEqual(seen[0], ['ally', 0, ['test:a1', 'test:a2', 'test:keep']], 'the operator\'s death handlers still see its buffs');
  assert.deepEqual(ends, ['test:a1', 'test:a2'], 'which end after them in the list\'s order (Clear walks it front to back)');
  assert.deepEqual(u.buffs.map((b) => b.key), ['test:keep'], 'the persistent one stays');
  h.b.kill(e, null);
  assert.deepEqual(seen[1], ['enemy', 2, ['test:e1', 'test:e2']], 'the enemy\'s death handlers still see its buffs');
  assert.deepEqual(ends.slice(2), ['test:e1', 'test:e2'], 'which end after them');
  assert.equal(e.buffs.length, 0);
  assert.ok(h.eventsOf('status').some((x) => x[1] === e.id && x[2] === 'test:e2' && x[3] === 0), 'with their status end');
  assert.deepEqual(h.b.errors, []);
});

// the same: a `death` handler that deploys the operator again (不屈, 复活) ends the old character's buffs first; the redeploy
// timer is read once the buffs ended (Deck.RecycleCard after Entity.OnFinish) — a card buff an ending buff or a `death`
// handler gives counts in it
test('a redeploy from a `death` handler ends the old buffs first; the redeploy timer counts the card buffs the leave gave', () => {
  const h = makeBattle({
    defs: { chess: { remove_r: chessRec({ id: 'remove_r', skill: null }) } },
    units: [{ chessId: 'remove_r', row: 10, col: 4 }],
    content: 'none', autoFinish: false,
  });
  h.step();
  const u = h.unit('remove_r');
  const base = u.base.respawnTime;
  assert.ok(base > 0);
  const ends = [];
  h.b.addBuff(u, { key: 'test:old', onRemove: () => ends.push('test:old') });
  let revive = true;
  /** @type {string[][]} */
  const atDeploy = [];
  h.b.on('deploy', (c) => { if (c.unit === u) atDeploy.push(u.buffs.map((b) => b.key)); });
  h.b.on('death', (c) => { if (c.unit === u && revive) h.b.redeploy(u, { free: true }); });
  h.b.retreat(u, { dying: false });
  assert.ok(u.alive, 'deployed again by the death handler');
  assert.deepEqual(ends, ['test:old'], 'the old character\'s buff ended');
  assert.deepEqual(atDeploy.at(-1), [], 'before the new one stands');
  revive = false;
  // an ending buff's card buff (耀骑士临光 S2's nearl2_s_2[end]) and a death handler's (伊内丝's module) both count
  h.b.addBuff(u, { key: 'test:end', onRemove: ({ battle, unit }) => battle.addBuff(unit, { key: 'test:card1', mods: { redeployMul: 0.5 }, persist: true, allowDead: true }) });
  h.b.on('death', (c) => { if (c.unit === u) h.b.addBuff(u, { key: 'test:card2', mods: { redeployMul: 0.5 }, persist: true, allowDead: true }); });
  h.b.retreat(u, { dying: false });
  assert.ok(!u.alive && h.b.isDown(u));
  assert.ok(Math.abs(u.respawnAt - (h.b.time + base * 0.25)) < 1e-9, `redeploy timer ${u.respawnAt - h.b.time} = ${base} × 0.5 × 0.5`);
  assert.deepEqual(h.b.errors, []);
});
