// test/audio-kit-moments.test.js — sounds whose moment no sweep reaches, because they need something to happen to the unit
// (docs/rules/audio.md, 2026-11-05): 塔露拉's S2 retaliation (test/helpers/audio-sweep.js casts by hand and no enemy attacks),
// 怒潮凛冬 S3 cut by a stun, 雪猎's reload (its enemies never leave the range); and whose sound a moment is: 卡达 S2's drone,
// 阿罗玛 S2's `river`.

import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import { AudioManager } from '../public/js/audio.js';
import { makeBattle, enemyRec } from './helpers/battleHarness.js';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const ASSETS = path.join(ROOT, 'data', 'assets.json');
const OFFICIAL = path.join(ROOT, '.cache', 'gamedata', 'excel', 'audio_data.json');
const skip = existsSync(ASSETS) ? false : 'no data/assets.json';
const manifest = skip ? null : JSON.parse(readFileSync(ASSETS, 'utf8'));
const leaf = (url) => String(url).split('/').pop().replace(/\.\w+$/, '');
const enemy = (key, o = {}) => enemyRec({ key, hp: 1e9, atk: 0, speed: 0, mass: 0, def: 0, res: 0, ...o });
const MS_PER_S = 500;

/** Run `secs` of battle `h` through a manager on a clock that goes with the battle; `each(t)` before every step. */
function listen(h, secs, each = () => {}) {
  const a = new AudioManager({ win: null, getManifest: () => manifest, random: () => 0 });
  a.ctx = { currentTime: 0 };
  a.voice = () => false;
  const clock = performance.now;
  let t = 0;
  performance.now = () => t * MS_PER_S;
  const log = [];
  a._play = (url, o) => {   // a sound still due (`delay`) goes when it is cancelled
    const x = { t: t + (o?.delay ?? 0), f: leaf(url) };
    log.push(x);
    return () => { if (x.t > t) log.splice(log.indexOf(x), 1); };
  };
  try {
    a.setFieldUnits(h.b.fieldMeta().units);
    a.handleBattleEvents(h.events.splice(0).filter((e) => e[0] === 'skill'));
    for (let i = 0, n = Math.round(secs / h.b.dt); i < n; i++) {
      each(t);
      h.step();
      a.ctx.currentTime = (t += h.b.dt);
      const ev = h.events.splice(0);
      log.push(...ev.filter((e) => e[0] === 'dmg' || e[0] === 'voidHit' || e[0] === 'skill').map((e) => ({ t, ev: e })));
      a.handleBattleEvents(ev);
    }
  } finally {
    performance.now = clock;
  }
  return log;
}

describe('塔露拉 S2: her retaliation sounds the skill\'s own HIT', { skip }, () => {
  const C = 'char_4247_oxi', HIT = 'p_imp_xtlfgbwfb_h';
  const defs = { enemies: { dummy: enemy('dummy'), archer: enemy('archer', { atk: 300, bat: 2.3, range: 3, dmgType: 'arts' }) } };
  const field = () => {
    const h = makeBattle({ seed: 31, autoFinish: false, timeLimit: 300, defs, captureNoisy: true,
      units: [{ uid: 1, diy: { slot: 6, charId: C, skillIndex: 1 }, elite: true, potential: 6, row: 10, col: 3, dir: 'RIGHT' }] });
    h.step();
    h.unit(1).skill.charges = 5;
    return { h, u: h.unit(1) };
  };
  /** Each retaliation's moment: the 'dmg' events of her skill's hit, what sounded on them. */
  const strikes = (log, u) => {
    const casts = log.filter((x) => x.ev?.[0] === 'skill' && x.ev[1] === u.id && x.ev[2] === 0).map((x) => x.t);
    return casts.map((t) => ({ t, heard: log.filter((x) => x.f && Math.abs(x.t - t) < 1e-6).map((x) => x.f) }));
  };

  test('the manifest\'s kd[1] is the official ON_ABILITY_HIT.skchr_oxi_2', { skip: existsSync(OFFICIAL) ? false : 'no official audio table' }, () => {
    const banks = Object.values(JSON.parse(readFileSync(OFFICIAL, 'utf8')).soundFXBanks);
    const bank = banks.find((b) => b.name === 'battle.ON_ABILITY_HIT.skchr_oxi_2');
    assert.deepEqual(bank.sounds.map((s) => s.asset.split('/').pop()), [HIT]);
    assert.equal(leaf(manifest.audio.sfx.units[C].kd['1'][0].u), HIT);
  });

  test('away from her, on three enemies: once at each retaliation, no normal impact', () => {
    const { h, u } = field();
    h.spawn('archer', { pos: [10, 6] }); h.spawn('dummy', { pos: [10, 6.5] }); h.spawn('dummy', { pos: [10, 5.6] });
    const s = strikes(listen(h, 8), u);
    assert.ok(s.length >= 2, `${s.length} retaliations`);
    for (const x of s) {
      assert.equal(x.heard.filter((f) => f === HIT).length, 1, `at ${x.t}: ${x.heard}`);
      assert.deepEqual(x.heard.filter((f) => /^p_imp_xtlfgbw_/.test(f)), [], `at ${x.t}: ${x.heard}`);
    }
  });

  test('cutting her own swing: the skill\'s HIT, not that swing\'s impact', () => {
    const { h, u } = field();
    h.spawn('archer', { pos: [10, 4] });
    const log = listen(h, 3);
    const [first] = strikes(log, u);
    assert.ok(first && log.some((x) => x.f === 'p_atk_xtlfgbw_n' && x.t < first.t), 'a swing was under way');
    assert.equal(first.heard.filter((f) => f === HIT).length, 1, String(first.heard));
    assert.deepEqual(log.filter((x) => x.f && /^p_imp_xtlfgbw_/.test(x.f) && x.t <= first.t), [], 'the swing it cut lands no impact');
  });
});

describe('怒潮凛冬 S3: the hammers sound in turn, and a stun leaves no later one', { skip }, () => {
  const C = 'char_1051_headb2';
  const field = () => {
    const h = makeBattle({ seed: 17, autoFinish: false, timeLimit: 300, defs: { enemies: { dummy: enemy('dummy') } }, captureNoisy: true,
      units: [{ uid: 1, diy: { slot: 6, charId: C, skillIndex: 2 }, elite: true, potential: 6, row: 10, col: 5, dir: 'RIGHT' }] });
    h.step();
    h.spawn('dummy', { pos: [10, 6] });
    const u = h.unit(1);
    u.skill.gainSp(999);
    return { h, u };
  };
  const hammers = (log) => log.filter((x) => /^p_imp_brhmx_s\d$/.test(x.f ?? '')).map((x) => x.f);

  test('five hammers: p_imp_brhmx_s1 to s5, once each', () => {
    const { h, u } = field();
    assert.ok(h.runUntil(() => u.skill.active, 1));
    assert.deepEqual(hammers(listen(h, 10)), [1, 2, 3, 4, 5].map((n) => `p_imp_brhmx_s${n}`));
  });

  test('stunned after the second: its two, and nothing after the stun ends', () => {
    const { h, u } = field();
    assert.ok(h.runUntil(() => u.skill.active, 1));
    let stunned = false;
    const log = listen(h, 12, (t) => { if (!stunned && t > 3.5) { stunned = true; h.b.applyStatus(u, 'stun', { duration: 1.5, source: null }); } });
    assert.ok(stunned);
    assert.deepEqual(hammers(log), ['p_imp_brhmx_s1', 'p_imp_brhmx_s2']);
    assert.ok(log.some((x) => x.ev?.[0] === 'skill' && x.ev[1] === u.id && x.ev[2] === 0 && x.t < 4), 'the skill ended with the stun');
  });
});

describe('雪猎: her Reload child sounds its START once per round', { skip }, () => {
  const RELOAD = 'p_atk_sncrbwrld';
  const run = (chessId, shots, secs) => {
    const h = makeBattle({ seed: 5, autoFinish: false, timeLimit: 300, defs: { enemies: { dummy: enemy('dummy') } }, captureNoisy: true,
      units: [{ uid: 1, chessId, elite: true, row: 10, col: 4 }] });
    h.step();
    const u = h.unit(1);
    const e = h.spawn('dummy', { pos: [10, 6] });
    u.skill && (u.skill.sp = 0);
    assert.ok(h.runUntil(() => u.trait.ammo <= u.profile.ammoMax - shots, 30), 'she spent her rounds');
    e.x = 20; // out of range: the reload begins as her attack cooldown ends
    const missing = () => u.profile.ammoMax - u.trait.ammo;
    return { h, u, e, missing, listen: () => listen(h, secs) };
  };

  test('a reload to full: as many as the rounds it loads, and none once full', () => {
    const { u, missing, listen: go } = run('chess_char_3_11_a', 3, 12);
    const n = missing();
    assert.ok(n >= 3, `${n} rounds short`);
    const log = go();
    assert.equal(u.trait.ammo, u.profile.ammoMax, 'full again');
    assert.equal(log.filter((x) => x.f === RELOAD).length, n, `${n} rounds`);
  });

  test('a target coming back stops it after the round under way: no START for the rounds it did not load', () => {
    const { h, u, e, missing } = run('chess_char_3_11_a', 4, 0);
    const n = missing();
    const log = listen(h, 5);   // her attack cooldown, then rounds of 1.6 s each
    const heard = log.filter((x) => x.f === RELOAD).length;
    assert.ok(heard >= 2 && heard < n, `${heard} of ${n}`);
    e.x = 6;
    const after = listen(h, 1.7);   // the round under way comes first, then she attacks
    assert.ok(u.trait.ammo < u.profile.ammoMax);
    assert.equal(after.filter((x) => x.f === RELOAD).length, 0, 'no new Reload cast');
    assert.ok(after.some((x) => x.f === 'p_atk_sncrbw_n'), 'she attacks');
  });

  test('with a target and a round she attacks and does not reload between attacks (HunterBulletTrigger)', () => {
    const { h, u } = run('chess_char_3_11_a', 1, 0);
    h.b.enemies[0].x = 6;
    const forms = [];
    const log = listen(h, 6, () => { if (u.form === 'reload') forms.push(1); });
    assert.equal(forms.length, 0, 'no reload form');
    assert.equal(log.filter((x) => x.f === RELOAD).length, 0);
    assert.ok(log.some((x) => x.f === 'p_atk_sncrbw_n'), 'she attacks');
  });

  test('out of rounds with a target in range: it sounds', () => {
    const { h, u } = run('chess_char_3_11_a', 1, 0);
    h.b.enemies[0].x = 6;
    u.trait.ammo = 0;
    assert.ok(listen(h, 2).some((x) => x.f === RELOAD));
  });
});

describe('卡达 S2: her released drone sounds its own HIT, not her attack\'s', { skip }, () => {
  const DRONE = 'p_atk_camclickfunnel_n', ATTACK = 'p_imp_camclick_h';
  test('one a drone hit, a cancelled one too; her attack\'s only as her attack lands', () => {
    const h = makeBattle({ season: 'act3autochess', seed: 7, autoFinish: false, timeLimit: 300, defs: { enemies: { dummy: enemy('dummy') } }, captureNoisy: true,
      units: [{ uid: 1, chessId: 'chess_char_1_09_b', elite: true, row: 10, col: 5, dir: 'RIGHT' }] });
    h.step();
    const e = h.spawn('dummy', { pos: [10, 6] });
    const u = h.unit(1);
    assert.equal(u.def.charId, 'char_328_cammou');
    u.skill.gainSp(999);
    assert.ok(h.runUntil(() => u.skill.active, 2));
    let voided = false;
    const log = listen(h, 10, (t) => { if (!voided && t > 5) { voided = true; h.b.addBuff(e, { key: 'test:inv', duration: Infinity, flags: { invulnerable: true } }); } });
    const by = (kind, own) => log.filter((x) => x.ev?.[0] === kind && x.ev[5] === u.id && (x.ev[10] != null) === own).map((x) => x.t);
    const heard = (f) => log.filter((x) => x.f === f).map((x) => x.t);
    assert.ok(by('dmg', false).length >= 3 && by('voidHit', false).length >= 3, 'drone hits landed and cancelled');
    assert.deepEqual(heard(DRONE), [...by('dmg', false), ...by('voidHit', false)].sort((x, y) => x - y));
    assert.deepEqual(heard(ATTACK), [...by('dmg', true), ...by('voidHit', true)].sort((x, y) => x - y));
  });
});

describe('阿罗玛 S2: `river` as aroma_s_2[audio] finishes, 1 s after the skill starts', { skip }, () => {
  const RIVER = 'p_atk_bublwlfrver';
  const run = (dieAt) => {
    const h = makeBattle({ seed: 7, autoFinish: false, timeLimit: 300, defs: { enemies: { dummy: enemy('dummy') } }, captureNoisy: true,
      units: [{ uid: 1, chessId: 'chess_char_4_10_b', elite: true, row: 10, col: 4, dir: 'RIGHT' }] });
    h.step();
    h.spawn('dummy', { pos: [10, 6] });
    const u = h.unit(1);
    assert.equal(u.def.charId, 'char_446_aroma');
    let start = null, died = null;
    u.skill.gainSp(999);
    const log = listen(h, 6, (t) => {
      if (start == null && u.skill.active) start = t;
      if (dieAt != null && start != null && died == null && t >= start + dieAt) { died = t; h.b.kill(u, null); }
    });
    assert.ok(start != null, 'S2 ran');
    return { start, died, at: log.filter((x) => x.f === RIVER).map((x) => x.t) };
  };
  test('once', () => {
    const { start, at } = run();
    assert.equal(at.length, 1);
    assert.ok(Math.abs(at[0] - start - 1) < 0.1, `${at[0]} for a start at ${start}`);
  });
  test('she falls before: then, and not again; after it: no second one', () => {
    const early = run(0.4), late = run(2);
    assert.ok(early.died != null && late.died != null);
    assert.equal(early.at.length, 1);
    assert.ok(Math.abs(early.at[0] - early.died) < 0.1, `${early.at[0]}, she fell at ${early.died}`);
    assert.equal(late.at.length, 1);
  });
});
