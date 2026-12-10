// test/audio-void-hit.test.js — the impact sounds of hits whose damage never reached the HP (docs/rules/audio.md 「공격 소리 신호」
// 「HP에 안 닿은 타격」) and of damage nobody's attack dealt (「무출처 피해」). The client sounds an ability's HIT before its damage
// (AbilityStandard.OnCastOnTarget) and a projectile's whatever the damage came to (Projectile.OnHitTarget); the sim says such a
// hit as 'voidHit', the 'dmg' fields at the same places.

import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import { readData, sweepCases, sweepBattle, onBattleClock } from './helpers/audio-sweep.js';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const NO_DATA = !existsSync(path.join(ROOT, 'data', 'assets.json')) && 'no data/assets.json';
const RULE = 'docs/rules/audio.md 「공격 소리 신호」';

describe('hits that never reach the HP', { skip: NO_DATA }, () => {
  const manifest = NO_DATA ? null : readData('assets.json');
  /** Case `pair` for `secs` s, every enemy dodging everything when `dodge`: the impacts heard (by file) and the events. */
  const run = (pair, { dodge, secs = 15 }) => {
    const c = sweepCases().find((x) => x.pair === pair || x.label === pair);
    assert.ok(c, `no case ${pair}`);
    const { h, u, a, castOnce } = sweepBattle(c, manifest);
    const imp = {}, all = {}, events = [];
    a._play = (url) => { const f = String(url).split('/').pop().replace('.mp3', ''); all[f] = (all[f] || 0) + 1; if (/\/p_imp\//.test(url)) imp[f] = (imp[f] || 0) + 1; };
    let t = 0;
    onBattleClock((tick) => {
      for (let i = 0, n = Math.round(secs / h.b.dt); i < n; i++) {
        if (dodge) for (const e of h.b.enemies) if (e.alive && !e.findBuff('test:evade')) h.b.addBuff(e, { key: 'test:evade', persist: true, mods: { dodgePhys: 1, dodgeArts: 1 } });
        castOnce();
        h.step();
        tick(t += h.b.dt);
        a.ctx.currentTime = t;
        const ev = h.events.splice(0);
        a.handleBattleEvents(ev);
        events.push(...ev);
      }
    });
    return { u, a, imp, all, events, of: (kind) => events.filter((e) => e[0] === kind && e[5] === u.id) };
  };

  test('澄闪 S1: her dodged shots sound their impact, her drones their own HIT and no impact of hers', () => {
    const r = run('char_377_gdglow S1', { dodge: true });
    assert.equal(r.of('dmg').length, 0, 'every hit dodged');
    const own = r.of('voidHit').filter((e) => e[9] == null);
    const drones = r.of('voidHit').filter((e) => Array.isArray(e[9]) && !e[9].length);
    assert.ok(own.length > 3 && drones.length > 3, `${own.length} shots, ${drones.length} drone hits`);
    assert.ok(r.imp.p_imp_sparklight_d > 3, `her shots' HIT — ${RULE}`);
    assert.ok(r.imp.p_imp_sparklight_d <= own.length, `${r.imp.p_imp_sparklight_d} impacts of ${own.length} shots: a drone hit or a blast sounded one — ${RULE}`);
    assert.ok(r.imp.p_imp_sparklightfunnel_n > 3, 'the drones\' HIT');
  });

  test('a PlayAudio behind the damage node of a buff graph stays silent when the damage is cancelled (DamageInfo `voidK`)', () => {
    const on = run('char_450_necras S2', { dodge: false, secs: 30 }), off = run('char_450_necras S2', { dodge: true, secs: 30 });
    const tick = (r, kind) => r.of(kind).filter((e) => (kind === 'dmg' ? e[9] === 'necras:s2dot' : Array.isArray(e[9]) && !e[9].length)).length;
    assert.ok(tick(on, 'dmg') > 0 && tick(off, 'voidHit') > 0, 'its ticks');
    const bank = String([manifest.audio.sfx.kit['necras:s2dot']].flat(2).map((x) => x?.u ?? x)[0]).split('/').pop().replace('.mp3', '');
    assert.ok(on.all[bank] > 0, `${bank} on a tick that lands`);
    assert.equal(off.all[bank] ?? 0, 0, `${bank} on a dodged tick — ${RULE}`);
  });

  test('damage without a source sounds no impact and leaves the attack\'s to its own hit', () => {
    const { a, u } = run('char_377_gdglow S1', { dodge: false, secs: 1 });
    const id = u.id, foe = 999;
    const heard = [];
    a._play = (url) => heard.push(String(url).split('/').pop());
    a.setFieldUnits([{ id, kind: 'op', side: 'ally', spine: 'char_377_gdglow', defId: 'x', skillIndex: 0 }, { id: foe, kind: 'enemy', side: 'enemy', spine: 'enemy_1006_shield' }]);
    a.handleBattleEvents([['swing', id, 0.1, 'bolt'], ['atk', id, foe, 'bolt']]);
    const n = heard.length;
    a.handleBattleEvents([['dmg', foe, 60, 'true', 0, null, 0, null]]);
    assert.deepEqual(heard.slice(n), [], `a burst's damage — ${RULE} 「무출처 피해」`);
    a.handleBattleEvents([['voidHit', foe, 0, 'arts', 0, id, 0, 0]]);
    assert.equal(heard.slice(n).filter((f) => f.startsWith('p_imp_')).length, 1, 'the shot\'s own hit');
  });

  test('real match path: an operator whose every hit is dodged sounds its impacts (seats → BattleSpec → createBattleFromSpec)', async () => {
    const { makeMatch } = await import('./match/harness.js');
    const { buildBattleSpec, createBattleFromSpec } = await import('../server/sim/spec.js');
    const { AudioManager } = await import('../public/js/audio.js');
    const mh = makeMatch({ mode: 'solo', difficulty: 'NORMAL', seats: [{ seat: 0, playerId: 'p_0', name: 'P0', isBot: false, connected: true }], seed: 11 }).start();
    mh.toPrep(3);
    mh.setStage('act2autochess_m04');
    const m = mh.m, ps = mh.ps('p_0');
    for (const p of [...ps.board.values(), ...ps.hand.filter(Boolean)]) if (p.kind === 'chess') ps.returnCopies(p);
    ps.board.clear(); ps.hand.fill(null); ps.recompute();
    const w = ps.acquireChess('chess_char_1_07_a', { source: 'buy' });
    assert.ok(m.handle('p_0', { t: 'g.move', uid: w.uid, to: { area: 'board', row: 10, col: 7 }, dir: 'RIGHT' }).ok);
    const b = createBattleFromSpec(JSON.parse(JSON.stringify(buildBattleSpec({ ...m._normalOpts(ps), battleId: 'avh', fieldId: 'n:p_0', kind: 'normal', content: m.battleContent }))), m.ds);
    b.start();
    const u = b.allyUnits.find((x) => x.kind === 'op');
    const a = new AudioManager({ win: null, getManifest: () => manifest, random: () => 0 });
    a.ctx = { currentTime: 0 };
    a.voice = () => false;
    let on = false, impacts = 0, hits = 0, t = 0;
    a._play = (url) => { if (on && /_imp\//.test(url)) impacts++; };
    a.setFieldUnits([...b.units].map((x) => b.unitInfo?.(x) ?? x.info?.()).filter(Boolean));
    onBattleClock((tick) => {
      while (!b.finished && b.time < 60 && hits < 3) {
        for (const x of b.units) if (x.side === 'enemy' && !x.findBuff('test:evade')) b.addBuff(x, { key: 'test:evade', persist: true, mods: { dodgePhys: 1, dodgeArts: 1 } });
        b.step();
        tick(t += b.dt);
        a.ctx.currentTime = t;
        for (const ev of b.drainEvents()) { on = ev[0] === 'voidHit' && ev[5] === u.id; if (on) hits++; a.handleBattleEvents([ev]); }
      }
    });
    m.dispose?.();
    assert.ok(hits >= 3, `${hits} dodged hits`);
    assert.equal(impacts, hits, `each dodged hit sounds its impact — ${RULE}`);
  });
});
