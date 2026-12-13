// Skill and talent projectile sounds (docs/rules/audio.md 「스킬·재능 투사체 소리」, 2026-10-29): the banks of skill / talent
// projectiles and drones the sim has a moment for — 寒芒克洛丝 S2's four shots (S2_Sub), 至简 S2's second shot, 耶拉 S2's released
// drone, a 驭械术师's unreleased drone (the 'dmg' 7th field 2), 荒芜拉普兰德 S3's wolves, 引星棘刺 S3's throw, 维什戴尔 S3's mark,
// 溯光星源 S3's links, 新约能天使's 火力电台 bombing, 克莱门莎's carriage, vortex, shells and T1 roll, 塔露拉's S3 fires, 过载 and
// footprints, 冻河's buff signals and S2 shot. The manifest under test is the committed one.

import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import { AudioManager, kitHitKey, kitKeys } from '../public/js/audio.js';
import { KIT_HIT_BANKS } from '../tools/assets/kit-sfx.mjs';
import { indexAudio } from '../tools/assets/audio.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const OFFICIAL = path.join(ROOT, '.cache', 'gamedata', 'excel', 'audio_data.json');
const skip = existsSync(OFFICIAL) ? false : 'no official audio table (.cache/gamedata, tools/build-data.mjs)';
const file = (u) => String(u).split('/').pop();
const manifest = JSON.parse(readFileSync(path.join(ROOT, 'data', 'assets.json'), 'utf8'));

const NEW_KEYS = {
  'kjera:funnel': 'p_imp_funnel_d.mp3', 'whitw2:funnel': 'p_imp_whtolfdrkslfnl_n.mp3', 'rockr:funnelN': 'p_atk_elecwandfunnel_n.mp3',
  'kjera:s2': 'p_imp_funnel_h.mp3', 'kjera:s2end': 'p_imp_funnel_end_h.mp3', 'malist:s2': 'p_imp_staffcannon_h.mp3',
  'whitw2:s3born': 'p_atk_whtolfdrksltr_s.mp3', 'whitw2:mark': 'p_imp_whtolfdrkslfnlmrk.mp3', 'whitw2:s3lock': 'p_imp_whtolfdrkslfnl_s.mp3',
  'thorn2:s3': 'p_atk_trshldacyd_h.mp3', 'wisdel:s3mark': 'p_atk_dkmrcaygnam.mp3', 'halo2:s3link': 'p_imp_strbsvrmk_s.mp3',
  'angel2:t1': 'p_imp_tlsrhgns_n.mp3',
  'clemnt:s2cab': 'p_atk_wtfyswrsp.mp3', 'clemnt:s2tide': 'p_imp_wtfyswrsp.mp3', 'clemnt:s3reach': 'p_atk_wtrbmcn.mp3',
  'clemnt:s3fall': 'p_atk_wtrbmsl.mp3', 'clemnt:s3hit': 'p_imp_wtrbmsl.mp3', 'clemnt:t1': 'p_imp_wtsdrvrtl.mp3',
  'oxi:s3fire': 'p_atk_xtlfgbwfb_s.mp3', 'oxi:s3hit': 'p_imp_xtlfgbwfb_s.mp3', 'oxi:s3ovs': 'p_skill_xtlfgbwvl_s.mp3',
  'oxi:field': 'p_atk_xtlfgfcbrn.mp3',
  'tocka:s1shield': 'p_atk_rylntbwshld.mp3', 'tocka:s2auto': 'p_atk_rylntbwbf_h.mp3', 'tocka:s3bonus': 'p_atk_rylntbwbf_s.mp3',
  'tocka:s3trigger': 'p_imp_rylntbwflt.mp3', 'tocka:s2hit': 'p_imp_rylntbw_h.mp3',
};

function manager() {
  const a = new AudioManager({ win: null, getManifest: () => manifest, random: () => 0 });
  a.ctx = { currentTime: 0 };
  a.played = [];
  a._play = (url, o) => { a.played.push({ f: file(url), bank: o.bank, delay: o.delay ?? null }); };
  a.voice = () => false;
  return a;
}
const field = (a, op, skillIndex) => a.setFieldUnits([
  { id: 1, kind: 'op', side: 'ally', spine: op, defId: 'chess_x', skillIndex },
  { id: 2, kind: 'enemy', side: 'enemy', spine: 'enemy_1006_shield' },
  { id: 3, kind: 'enemy', side: 'enemy', spine: 'enemy_1006_shield' },
]);
const files = (a) => a.played.map((p) => p.f);

describe('skill and talent projectile sounds wired 2026-10-29', () => {
  test('each new kit key sounds its official bank', { skip }, () => {
    const audio = indexAudio(JSON.parse(readFileSync(OFFICIAL, 'utf8')));
    for (const [k, f] of Object.entries(NEW_KEYS)) {
      assert.equal(file(audio.bank(KIT_HIT_BANKS[k])?.[0]), f, k);
      assert.equal(file(manifest.audio.sfx.kit[k]), f, `manifest ${k}`);
    }
  });

  test('寒芒克洛丝 S2: after the four-shot switch its attacks sound S2_Sub (projectile_chr_kroos2_s2_2)', () => {
    const sub = manifest.audio.sfx.units.char_1021_kroos2.modes[1].sub?.quadShot;
    assert.ok(sub, 'sub mode quadShot');
    assert.deepEqual(sub.cues.filter((c) => c.at === 'd').map((c) => file(c.u)), ['p_imp_krossbow_s.mp3']);
    const a = manager();
    field(a, 'char_1021_kroos2', 1);
    a.handleBattleEvents([['skill', 1, 1], ['fx', 'quadShot', 0, 0, { id: 1, form: 'quad' }], ['atk', 1, 2, 'arrow'], ['dmg', 2, 10, 'phys', 0, 1, 0, 0]]);
    assert.ok(files(a).includes('p_imp_krossbow_s.mp3'), files(a).join());
  });

  test('the keys of the kits\' moments', () => {
    const units = new Map([[1, { def: 'char_4013_kjera', skillIndex: 1 }], [2, { def: 'char_1038_whitw2', skillIndex: 2 }],
      [3, { def: 'char_1039_thorn2', skillIndex: 2 }], [4, { def: 'char_1041_angel2', skillIndex: 2 }]]);
    const of = (id) => units.get(id);
    // (the drones', the wolves' and the bombing's keys ride on the kits' events: docs/rules/audio.md 「키트가 사건에 싣는 소리 키」)
    for (const [fx, ex] of [['drone', { id: 1, i: 0 }], ['drone', { id: 2, lock: 1 }], ['droneLock', { id: 9, src: 2 }], ['zone', { id: 3, thrown: 1 }], ['airstrike', { id: 4, tgt: 9 }]]) {
      assert.equal(kitHitKey(fx, ex, of), null, `${fx}: its event carries its \`k\``);
    }
  });

  test('AudioManager: 耶拉 S2 drone hit + its trigger 0.6 s later; an unreleased drone sounds its own projectile', () => {
    const a = manager();
    field(a, 'char_4013_kjera', 1);
    a.handleBattleEvents([['skill', 1, 1]]);
    a.played.length = 0;
    a.handleBattleEvents([['fx', 'drone', 0, 0, { id: 1, i: 0, k: ['kjera:s2', ['kjera:s2end', 0.6]] }], ['fx', 'drone', 0, 0, { id: 1, i: 1 }]]);
    assert.deepEqual(a.played.map((p) => [p.f, p.delay]), [['p_imp_funnel_h.mp3', null], ['p_imp_funnel_end_h.mp3', 0.6]]);
    const b = manager();
    field(b, 'char_4013_kjera', 1);
    b.handleBattleEvents([['skill', 1, 1], ['skill', 1, 0], ['swing', 1, 2, 'arrow', 0.2], ['atk', 1, 2, 'arrow']]);
    b.played.length = 0;
    b.handleBattleEvents([['dmg', 2, 10, 'arts', 0, 1, 0, 0], ['dmg', 2, 4, 'arts', 0, 1, 2, 0, null, 'kjera:funnel']]);
    assert.deepEqual(files(b), ['p_imp_funnel_n.mp3', 'p_imp_funnel_d.mp3'], 'the attack\'s impact, then the drone\'s — not a second impact');
  });

  test('AudioManager: 至简 S2 — the second shot sounds, the first is silent, the drones too', () => {
    const a = manager();
    field(a, 'char_4054_malist', 1);
    a.handleBattleEvents([['skill', 1, 1], ['swing', 1, 2, 'arrow', 0.2], ['atk', 1, 2, 'arrow']]);
    a.played.length = 0;
    a.handleBattleEvents([['dmg', 2, 10, 'arts', 0, 1, 0, 0], ['dmg', 2, 10, 'arts', 0, 1, 0, 1, null, 'malist:s2'], ['dmg', 2, 3, 'arts', 0, 1, 2, 0]]);
    assert.deepEqual(files(a), ['p_imp_staffcannon_h.mp3']);
  });

  test('AudioManager: 荒芜拉普兰德 S3 wolves released, 溯光星源 S3 links, 维什戴尔 S3 mark at the swing', () => {
    const a = manager();
    field(a, 'char_1038_whitw2', 2);
    a.handleBattleEvents([['skill', 1, 1], ['fx', 'drones', 0, 0, { id: 1, n: 3, k: ['whitw2:s3born', 'whitw2:s3born', 'whitw2:s3born'] }]]);
    assert.deepEqual(files(a).filter((f) => f === 'p_atk_whtolfdrksltr_s.mp3').length, 3);
    const h = manager();
    field(h, 'char_1047_halo2', 2);
    h.handleBattleEvents([['skill', 1, 1], ['fx', 'link', 0, 0, { id: 1, ids: [2, 3], k: ['halo2:s3link', 'halo2:s3link'] }], ['fx', 'link', 0, 0, { id: 1, ids: [2, 3] }]]);
    assert.equal(files(h).filter((f) => f === 'p_imp_strbsvrmk_s.mp3').length, 2, 'once per newly linked enemy');
    const w = manager();
    field(w, 'char_1035_wisdel', 2);
    w.handleBattleEvents([['skill', 1, 1], ['swing', 1, 2, 'arrow', 0, null, 0, 0, null, 0, 'wisdel:s3mark']]);
    assert.ok(files(w).includes('p_atk_dkmrcaygnam.mp3'), files(w).join());
  });

  test('AudioManager: 克莱门莎 S2 carriage / vortex, S3 shells (fall 0.5 s before each impact, buff damage silent), T1 roll', () => {
    const a = manager();
    field(a, 'char_4231_clemnt', 1);
    a.handleBattleEvents([['skill', 1, 1]]);
    a.played.length = 0;
    a.handleBattleEvents([['fx', 'anchor', 3, 0, { id: 1, fromX: 0, fromY: 0, dur: 1.5, k: 'clemnt:s2cab' }], ['fx', 'tide', 3, 0, { id: 1, r: 1.5, dur: 5, k: 'clemnt:s2tide' }]]);
    assert.deepEqual(files(a), ['p_atk_wtfyswrsp.mp3', 'p_imp_wtfyswrsp.mp3']);
    const b = manager();
    field(b, 'char_4231_clemnt', 2);
    b.handleBattleEvents([['skill', 1, 1]]);
    b.played.length = 0;
    b.handleBattleEvents([['fx', 'lock', 3, 0, { id: 2, src: 1, dur: 0.5, k: 'clemnt:s3reach' }]]);
    assert.deepEqual(b.played.map((p) => [p.f, p.delay]), [['p_atk_wtrbmcn.mp3', null], ['p_atk_wtrbmsl.mp3', 0], ['p_atk_wtrbmsl.mp3', 1], ['p_atk_wtrbmsl.mp3', 2]]);
    b.played.length = 0;
    b.handleBattleEvents([['fx', 'blast', 3, 0, { id: 1, r: 1.5, k: 'clemnt:s3hit' }], ['dmg', 2, 50, 'phys', 0, 1, 0, null, null, []]]);
    assert.deepEqual(files(b), ['p_imp_wtrbmsl.mp3'], 'the shell\'s damage itself is buff damage: no impact sound');
    const t = manager();
    field(t, 'char_4231_clemnt', 0);
    t.handleBattleEvents([['dmg', 2, 50, 'phys', 0, 1, 0, 0, [['clemnt_t1[dice_damage]', 1]], 'clemnt:t1']]);
    assert.ok(files(t).includes('p_imp_wtsdrvrtl.mp3'), files(t).join());
  });

  test('AudioManager: 塔露拉 S3 — a wave fires its 簇火 (BORN, one at once: the bank keeps 1), each explosion sounds its HIT, the 过载 its trigger; a footprint sounds on a new tile only; S2\'s retaliation blast is not a 簇火', () => {
    const a = manager();
    field(a, 'char_4247_oxi', 2);
    a.handleBattleEvents([['skill', 1, 1]]);
    a.played.length = 0;
    a.handleBattleEvents([['fx', 'oxiWave', 3, 0, { id: 1, w: 1, h: 1, a: 8, z: 12, s: 0, to: 20, v: 2.3, kn: 'oxi:s3fire', n: 5 }]]);
    assert.deepEqual(files(a), ['p_atk_xtlfgbwfb_s.mp3']);
    a.played.length = 0;
    a.handleBattleEvents([['fx', 'blast', 5, 10, { id: 1, r: 1.5, element: 'burn', w: 1, lane: 10, k: 'oxi:s3hit' }], ['fx', 'overload', 3, 0, { id: 1, k: 'oxi:s3ovs' }]]);
    assert.deepEqual(files(a), ['p_imp_xtlfgbwfb_s.mp3', 'p_skill_xtlfgbwvl_s.mp3']);
    const b = manager();
    field(b, 'char_4247_oxi', 1);
    b.handleBattleEvents([['fx', 'blast', 5, 10, { id: 1, r: 1 }], ['fx', 'zone', 5, 10, { id: 1, r: 0.5, dur: 4, tile: 5, n: 1, k: 'oxi:field' }],
      ['fx', 'zone', 5, 10, { id: 1, r: 0.5, dur: 4, tile: 5 }]]);
    assert.deepEqual(files(b).filter((f) => f.includes('xtlfg')), ['p_atk_xtlfgfcbrn.mp3']);
  });

  test('AudioManager: 冻河 — her buffs\' audio signals as they start on an ally (S1 屏障, S2 attack speed, S3 ATK), S3\'s triggered effect put, S2\'s projectile reaching its ally; not S1 / S2 effects put, nor a buff ending', () => {
    const a = manager();
    a.setFieldUnits([{ id: 1, kind: 'op', side: 'ally', spine: 'char_4244_tocka', defId: 'chess_x', skillIndex: 0 },
      { id: 4, kind: 'op', side: 'ally', spine: 'char_1012_skadi2', defId: 'chess_y', skillIndex: 0 }]);
    a.handleBattleEvents([['status', 4, 'tocka:shield:1', 1, 1, null, 'tocka:s1shield'], ['status', 4, 'tocka:auto:1', 1, 1, null, 'tocka:s2auto'], ['status', 4, 'tocka:bonus:1', 1, 1, null, 'tocka:s3bonus'],
      ['status', 4, 'tocka:shield:1', 0]]);
    assert.deepEqual(files(a), ['p_atk_rylntbwshld.mp3', 'p_atk_rylntbwbf_h.mp3', 'p_atk_rylntbwbf_s.mp3']);
    a.played.length = 0;
    a.handleBattleEvents([['fx', 'tockaFx', 3, 0, { id: 4, src: 1, s: 3, k: 'tocka:s3trigger' }], ['fx', 'tockaFx', 3, 0, { id: 4, src: 1, s: 2, shot: 1, k: 'tocka:s2hit' }],
      ['fx', 'tockaFx', 3, 0, { id: 4, src: 1, s: 1 }], ['fx', 'tockaFx', 3, 0, { id: 1, src: 1, s: 2 }]]);
    assert.deepEqual(files(a), ['p_imp_rylntbwflt.mp3', 'p_imp_rylntbw_h.mp3']);
  });

  // CN client projectile_chr_clemnt_s3 `_stopWhenSourceInvalid`: her 'die' stops the shells, so their falls still due
  test('AudioManager: 克莱门莎 S3 falls not yet sounded are cancelled at her die, not at another unit\'s', () => {
    const a = manager(), cancelled = [];
    a._play = (url, o) => { a.played.push({ f: file(url), delay: o.delay ?? null }); return () => cancelled.push([file(url), o.delay ?? null]); };
    field(a, 'char_4231_clemnt', 2);
    a.handleBattleEvents([['skill', 1, 1], ['fx', 'lock', 3, 0, { id: 2, src: 1, dur: 1, n: 3, k: 'clemnt:s3reach' }]]);
    a.handleBattleEvents([['die', 2, 'killed']]);
    assert.deepEqual(cancelled, [], 'the marked enemy\'s death leaves them');
    a.handleBattleEvents([['die', 1, 'killed']]);
    assert.deepEqual(cancelled, [['p_atk_wtrbmsl.mp3', 0.5], ['p_atk_wtrbmsl.mp3', 1.5], ['p_atk_wtrbmsl.mp3', 2.5]]);
    a.handleBattleEvents([['die', 1, 'killed']]);
    assert.equal(cancelled.length, 3, 'once');
  });

  test('real match path: 耶拉\'s drone damage is flagged 2, her S2 drones carry their index', async () => {
    const { makeMatch, give, legalTileFor } = await import('./match/harness.js');
    const { buildBattleSpec, createBattleFromSpec } = await import('../server/sim/spec.js');
    const seats = [{ seat: 0, playerId: 'p_0', name: 'P0', isBot: false, connected: true }];
    const h = makeMatch({ mode: 'solo', difficulty: 'NORMAL', seats, seed: 11 }).start();
    h.toPrep(4);
    const m = h.m, ps = h.ps('p_0');
    for (const p of [...ps.board.values(), ...ps.hand.filter(Boolean)]) if (p.kind === 'chess') ps.returnCopies(p);
    ps.board.clear(); ps.hand.fill(null); ps.recompute();
    give(m, ps, 'chess_char_3_20_a', 'board', legalTileFor(m, ps, 'chess_char_3_20_a'));
    const spec = buildBattleSpec({ ...m._normalOpts(ps), battleId: 'lp', fieldId: 'n:p_0', kind: 'normal', content: m.battleContent });
    const b = createBattleFromSpec(JSON.parse(JSON.stringify(spec)), m.ds);
    b.start();
    const u = b.allyUnits.find((x) => x.kind === 'op');
    m.dispose?.();
    assert.equal(u.def.charId, 'char_4013_kjera');
    const ev = [];
    while (b.time < 40 && !ev.some((e) => e[0] === 'dmg' && e[5] === u.id && e[6] === 2)) { b.step(); ev.push(...b.drainEvents()); }
    assert.ok(ev.some((e) => e[0] === 'dmg' && e[5] === u.id && e[6] === 2), 'a drone\'s additional damage');
    u.skill.activate('manual', { free: true });
    while (b.time < 60 && !ev.some((e) => e[0] === 'fx' && e[1] === 'drone' && e[4]?.id === u.id)) { b.step(); ev.push(...b.drainEvents()); }
    const d = ev.filter((e) => e[0] === 'fx' && e[1] === 'drone' && e[4]?.id === u.id);
    assert.ok(d.length && d.every((e) => Number.isInteger(e[4].i)), 'released drones carry `i`');
  });
});

// 2026-11-17 (docs/rules/audio.md 「선발 소리 뱅크 커버리지」 규정 선발 둘): 焰影苇草 S3's spread — a 灼痕 enemy killed while S3 runs
// gets reed2_t_1[skill_3_diffuse]'s projectile_chr_reed2_aoe_effect at its foot, which reaches at once: its REACH bank
// (p_aoe_fireexplo_h) is the kit's fx scorchBurst. Her 盟约 chess and her 规程 pick (the same kit, op-reed2.js), each on its season.
describe('焰影苇草 S3 spread sound', () => {
  const REED2 = [
    { label: '盟约 chess', unit: { uid: 1, chessId: 'chess_char_6_08_a', row: 10, col: 5 } },
    { label: '规程 pick', season: 'act3autochess', unit: { uid: 1, diy: { slot: 'chess_char_5_diy1_a', charId: 'char_1020_reed2', skillIndex: 2, uniEquipId: null }, row: 10, col: 5 } },
  ];

  test('the key: her scorchBurst only', () => {
    const units = new Map([[1, { def: 'char_1020_reed2' }], [2, { def: 'char_4247_oxi' }]]);
    const of = (id) => units.get(id);
    assert.equal(KIT_HIT_BANKS['reed2:s3boom'], 'battle.ON_PROJECTILE_REACH.projectile_chr_reed2_aoe_effect');
    assert.equal(file(manifest.audio.sfx.kit['reed2:s3boom']), 'p_aoe_fireexplo_h.mp3', 'the manifest carries its file');
    // her kit's burst names it (`k`, docs/rules/audio.md 「키트가 사건에 싣는 소리 키」); nothing maps a scorchBurst by operator
    assert.equal(kitHitKey('scorchBurst', { id: 1, x: 0, y: 0, r: 1 }, of), null);
    assert.deepEqual(kitKeys('scorchBurst', { id: 1, x: 0, y: 0, r: 1, k: 'reed2:s3boom' }), ['reed2:s3boom']);
  });

  for (const c of REED2) test(`${c.label}: once per 灼痕 enemy killed during S3, none after it`, async () => {
    const { makeBattle, enemyRec } = await import('./helpers/battleHarness.js');
    const { onBattleClock } = await import('./helpers/audio-sweep.js');
    const dummy = enemyRec({ key: 'e_d', hp: 1e9, speed: 0, mass: 0, def: 0, res: 0 });
    const h = makeBattle({ season: c.season, defs: { enemies: { e_d: dummy } }, timeLimit: 900, autoFinish: false, seed: 5, flags: { dpPerSec: 0, dpMax: 999 }, captureNoisy: true, units: [c.unit] });
    h.step();
    const u = h.unit(1);
    assert.equal(u.def.charId, 'char_1020_reed2');
    for (const pos of [[10, 6], [10, 7], [9, 6], [11, 6], [9, 7]]) h.spawn('e_d', { pos });
    const a = manager();
    a.setFieldUnits([...h.b.allyUnits, ...h.b.enemies].filter((x) => x.alive).map((x) => (x.side === 'enemy'
      ? { id: x.id, kind: 'enemy', side: 'enemy', spine: 'enemy_1007_slime' }
      : { id: x.id, kind: 'op', side: 'ally', spine: x.def.charId, skillIndex: 2 })));
    let bursts = 0;
    onBattleClock((tick) => {
      let t = 0;
      const run = (secs, f) => {
        for (let i = 0, n = Math.round(secs / h.b.dt); i < n; i++) {
          f?.();
          h.step();
          tick(t += h.b.dt);
          a.ctx.currentTime = t;
          const ev = h.events.splice(0);
          bursts += ev.filter((e) => e[0] === 'fx' && e[1] === 'scorchBurst').length;
          a.handleBattleEvents(ev);
        }
      };
      u.skill.gainSp?.(999);
      run(1, () => { if (!u.skill.active) u.skill.activate?.('test'); });
      assert.ok(u.skill.active, 'S3 runs');
      run(4);
      const scorched = h.enemies().filter((e) => e.findBuff('reed2:scorch'));
      assert.ok(scorched.length >= 2, `scorched: ${scorched.length}`);
      a.played.length = 0;
      bursts = 0;
      for (const e of scorched.slice(0, 2)) { h.b.kill(e, u); run(0.5); }
      assert.equal(bursts, 2, 'two spreads');
      assert.equal(files(a).filter((f) => f === 'p_aoe_fireexplo_h.mp3').length, 2, files(a).join());
      for (let i = 0; i < 60 && u.skill.active; i++) run(1);
      assert.ok(!u.skill.active, 'S3 ended');
      a.played.length = 0;
      bursts = 0;
      const left = h.enemies().find((e) => e.alive);
      h.b.kill(left, u);
      run(0.5);
      assert.equal(bursts, 0, 'no spread outside S3');
      assert.ok(!files(a).includes('p_aoe_fireexplo_h.mp3'), files(a).join());
    });
  });
});

// 2026-11-28 (docs/rules/audio.md 「선발 소리 뱅크 커버리지」 「W의 지뢰·D12」): W's kit sounds. 此面向敌's mine (token skill
// sktok_cqbw_token, `_preDelay` 1.5 with no attack event) spells on 1.5 s after it arms — its ON (e_skill_wc4explo) is the
// blast, nothing as it arms. S3's D12 (projectile_chr_cqbw_s3): its REACH (e_skill_wcountdown) as each bomb sticks, its HIT
// (e_skill_wc4explo) on each enemy it hits as it stops — at most the bank's two, none when its target fell alone.
describe('W mine and D12 sounds', () => {
  const W = (skillIndex) => ({ uid: 1, diy: { slot: 'chess_char_5_diy1_a', charId: 'char_113_cqbw', skillIndex, uniEquipId: null }, row: 10, col: 5 });
  const BLAST = 'e_skill_wc4explo.mp3', TICK = 'e_skill_wcountdown.mp3';

  test('the keys', () => {
    assert.equal(KIT_HIT_BANKS['cqbw:mineHit'], 'battle.ON_ABILITY_ON.sktok_cqbw_token');
    assert.equal(KIT_HIT_BANKS['cqbw:bomb'], 'battle.ON_PROJECTILE_REACH.projectile_chr_cqbw_s3');
    assert.equal(KIT_HIT_BANKS['cqbw:bombHit'], 'battle.ON_PROJECTILE_HIT.projectile_chr_cqbw_s3');
    assert.equal(KIT_HIT_BANKS['cqbw:mineArm'], undefined, 'the mine has no START bank');
    for (const [k, f] of [['cqbw:mineHit', BLAST], ['cqbw:bomb', TICK], ['cqbw:bombHit', BLAST]]) assert.equal(file(manifest.audio.sfx.kit[k]), f, `manifest ${k}`);
    assert.deepEqual(kitKeys('kitHit', { k: 'cqbw:bombHit', n: 0 }), [], 'a bomb that hits nobody');
    assert.deepEqual(kitKeys('kitHit', { k: 'cqbw:bombHit', n: 3 }), ['cqbw:bombHit']);
  });

  /** A battle of W (skill `skillIndex`) and speedless dummies at `pos`; `run` steps it, its kitHit fx and the files played per tick. */
  async function wField(skillIndex, pos) {
    const { makeBattle, enemyRec } = await import('./helpers/battleHarness.js');
    const dummy = enemyRec({ key: 'e_d', hp: 1e9, speed: 0, mass: 0, def: 0, res: 0 });
    const h = makeBattle({ defs: { enemies: { e_d: dummy } }, timeLimit: 900, autoFinish: false, seed: 5, flags: { dpPerSec: 0, dpMax: 999 }, captureNoisy: true, units: [W(skillIndex)] });
    h.step();
    const u = h.unit(1);
    assert.equal(u.def.charId, 'char_113_cqbw');
    for (const p of pos) h.spawn('e_d', { pos: p });
    const a = manager();
    a.setFieldUnits([...h.b.allyUnits, ...h.b.enemies].filter((x) => x.alive).map((x) => (x.side === 'enemy'
      ? { id: x.id, kind: 'enemy', side: 'enemy', spine: 'enemy_1007_slime' }
      : { id: x.id, kind: 'op', side: 'ally', spine: x.def.charId, skillIndex })));
    /** @type {{ ks: { k: string, n?: number }[], f: string[] }[]} */
    const ticks = [];
    let t = 0;
    const run = (secs, f) => {
      for (let i = 0, n = Math.round(secs / h.b.dt); i < n; i++) {
        f?.();
        h.step();
        a.ctx.currentTime = t += h.b.dt;
        const ev = h.events.splice(0);
        const from = a.played.length;
        a.handleBattleEvents(ev);
        ticks.push({ ks: ev.filter((e) => e[0] === 'fx' && e[1] === 'kitHit' && /^cqbw:/.test(e[4]?.k)).map((e) => e[4]), f: a.played.slice(from).map((p) => p.f),
          dies: ev.filter((e) => e[0] === 'die').map((e) => e[1]) });
      }
    };
    return { h, u, a, ticks, run };
  }

  test('S2: the mine sounds its blast once, 1.5 s after it arms, nothing as it arms', async () => {
    const { onBattleClock } = await import('./helpers/audio-sweep.js');
    const w = await wField(1, [[10, 6], [10, 7]]);
    onBattleClock((tick) => {
      const run = (s, f) => { w.run(s, f); tick(w.ticks.length * w.h.b.dt); };
      w.u.skill.gainSp?.(999);
      run(8);
      const arm = w.ticks.findIndex((x) => x.ks.some((k) => k.k === 'cqbw:mineArm'));
      const hit = w.ticks.findIndex((x) => x.ks.some((k) => k.k === 'cqbw:mineHit'));
      assert.ok(arm >= 0 && hit > arm, `a mine armed (${arm}) and went off (${hit})`);
      assert.ok(Math.abs((hit - arm) * w.h.b.dt - 1.5) < 0.1, `1.5 s apart: ${(hit - arm) * w.h.b.dt}`);
      assert.ok(!w.ticks[arm].f.includes(BLAST), `nothing of the blast as it arms: ${w.ticks[arm].f}`);
      const blasts = w.ticks[hit].f.filter((f) => f === BLAST).length;
      assert.equal(blasts, w.ticks[hit].ks.filter((k) => k.k === 'cqbw:mineHit').length, `one ON per mine: ${w.ticks[hit].f}`);
    });
  });

  // docs/rules/audio.md 「소환물·장치의 죽음 소리」: the mine's prefab keys its ON_UNIT_DEAD by its own id
  // (`_useIdForAudioSignalMask` 3) and the table has no such bank — its suicide (DEADLIKE_WITHDRAW, a death reason) is silent
  test('S2: the used-up mine leaves without a death sound (its own-id ON_UNIT_DEAD has no bank)', async () => {
    const { onBattleClock } = await import('./helpers/audio-sweep.js');
    const { deathSfxUrl } = await import('../public/js/audio.js');
    const MINE = 'token_10008_cqbw_box', TOKEN_DEAD = 'b_char_tokendead.mp3';
    assert.equal(manifest.audio.sfx.units[MINE]?.dieOff, 1, 'manifest: the mine dies silent (tools/assets/plan.mjs ownIdSignals)');
    assert.equal(deathSfxUrl(manifest, { side: 'ally', kind: 'token', def: MINE, defId: MINE }, { dead: true }), null);
    // a summon keyed by its class still dies with the token sound (伺夜's wolf pack: `_useIdForAudioSignalMask` 1)
    assert.equal(file(deathSfxUrl(manifest, { side: 'ally', kind: 'token', def: 'token_10028_vigil_wolf', defId: 'token_10028_vigil_wolf' })), TOKEN_DEAD);
    const w = await wField(1, [[10, 6], [10, 7]]);
    onBattleClock((tick) => {
      const run = (s, f) => { w.run(s, f); tick(w.ticks.length * w.h.b.dt); };
      w.u.skill.gainSp?.(999);
      run(8);
      const hit = w.ticks.findIndex((x) => x.ks.some((k) => k.k === 'cqbw:mineHit'));
      assert.ok(hit >= 0, 'a mine went off');
      const mineId = w.ticks[hit].ks.find((k) => k.k === 'cqbw:mineHit').id;
      const gone = w.ticks.findIndex((x) => x.dies.includes(mineId));
      assert.ok(gone >= hit, `the mine leaves as it goes off (${hit} → ${gone})`);
      assert.equal(w.a.units.get(mineId)?.def, MINE, 'the audio manager knows the mine');
      assert.ok(!w.ticks.some((x) => x.f.includes(TOKEN_DEAD)), 'no token death sound');
    });
  });

  test('S3: each bomb ticks as it sticks and blasts on the enemies it hits (at most two), none when its target fell alone', async () => {
    const { onBattleClock } = await import('./helpers/audio-sweep.js');
    // a pair (each bomb's blast hits both) and one apart (a bomb on it hits it alone)
    const w = await wField(2, [[10, 6], [10, 7], [8, 7]]);
    onBattleClock((tick) => {
      const run = (s, f) => { w.run(s, f); tick(w.ticks.length * w.h.b.dt); };
      run(1);   // (the dummies just spawned are no targets yet)
      w.u.skill.gainSp?.(999);
      w.ticks.length = 0;
      run(1.5, () => { if (!w.u.skill.active && !w.ticks.some((x) => x.ks.length)) w.u.skill.activate?.('test'); });
      const stuck = w.ticks.filter((x) => x.ks.some((k) => k.k === 'cqbw:bomb'));
      assert.equal(stuck.length, 1, 'the bombs stick at one moment');
      const nb = stuck[0].ks.filter((k) => k.k === 'cqbw:bomb').length;
      assert.equal(nb, 3, `a bomb on each dummy: ${nb}`);
      assert.equal(stuck[0].f.filter((f) => f === TICK).length, nb, `one REACH per bomb: ${stuck[0].f}`);
      assert.ok(!stuck[0].f.includes(BLAST), 'no blast yet');
      // the one apart falls: its bomb goes off at once, on nobody
      const lone = w.h.enemies().find((e) => e.alive && e.y < 9.5);
      assert.ok(lone, 'the dummy apart');
      const from = w.ticks.length;
      w.h.b.kill(lone, w.u);
      run(0.3);
      const early = w.ticks.slice(from).find((x) => x.ks.some((k) => k.k === 'cqbw:bombHit'));
      assert.ok(early, 'its bomb goes off as it falls');
      assert.deepEqual(early.ks.map((k) => k.n), [0], 'on nobody');
      assert.ok(!early.f.includes(BLAST), `no HIT: ${early.f}`);
      run(4);
      const late = w.ticks.slice(from).filter((x) => x.ks.some((k) => k.k === 'cqbw:bombHit' && k.n > 0));
      assert.equal(late.length, 1, 'the pair\'s bombs go off together');
      const ns = late[0].ks.map((k) => k.n);
      assert.deepEqual(ns, [2, 2], 'each hits both');
      assert.equal(late[0].f.filter((f) => f === BLAST).length, 4, `a HIT on each enemy each bomb hits: ${late[0].f}`);
    });
  });
});

describe('丰川祥子 note births', () => {
  const SAKIKO = (skillIndex) => ({ uid: 1, diy: { slot: 'chess_char_5_diy1_a', charId: 'char_4182_oblvns', skillIndex, uniEquipId: null }, row: 10, col: 5 });
  const ON = 'p_atk_mjckyrdnt_h.mp3', TALENT = 'p_atk_mjckyrdnt.mp3', ORGAN = 'p_atk_mjckyrdnt_p.mp3', S3 = 'p_atk_mjckyrdnt_r.mp3', S3START = 'p_atk_mjckyrdslnt.mp3';
  const count = (fs, f) => fs.filter((x) => x === f).length;

  test('the keys', async () => {
    for (const [k, n, f] of [['oblvns:talentBorn', 'talent', TALENT], ['oblvns:pianoBorn', 's2_t', S3], ['oblvns:organBorn', 's2_slow_t', ORGAN], ['oblvns:s3Born', 's3_phy', S3], ['oblvns:s3mBorn', 's3_mag', ORGAN]]) {
      assert.equal(KIT_HIT_BANKS[k], `battle.ON_PROJECTILE_BORN.projectile_chr_oblvns_${n}`, k);
      assert.equal(file(manifest.audio.sfx.kit[k]), f, `manifest ${k}`);
    }
    // the kit puts the key on its 'oblvnsNote' event (`k`, docs/rules/audio.md 「키트가 사건에 싣는 소리 키」)
    const { noteSound } = await import('../server/sim/content/kits/ops/op-oblvns.js');
    assert.equal(noteSound({ mode: 's3m' }, 'born')?.k, 'oblvns:s3mBorn', 'S3\'s organ notes, attack or not');
    assert.equal(noteSound({ mode: 'organ', blank: true }, 'born')?.k, 'oblvns:organBorn', 'a 持续攻击 note');
    for (const mode of ['base', 'piano', 'organ', 's3', 's1']) assert.equal(noteSound({ mode }, 'born'), null, `an attack's ${mode} note: its attack cue`);
    assert.equal(noteSound({ mode: 's1', blank: true }, 'born'), null, 'no BORN bank');
    assert.equal(noteSound({ mode: 'piano' }, 'hit')?.k, 'oblvns:piano', 'a hit: its projectile\'s HIT');
  });

  /** Her battle (skill `skillIndex`): per tick the note births and the files played; `cast` casts it, `clear` kills the dummies. */
  async function sakikoField(skillIndex) {
    const { makeBattle, enemyRec } = await import('./helpers/battleHarness.js');
    const dummy = enemyRec({ key: 'e_d', hp: 1e9, speed: 0, mass: 0, def: 0, res: 0 });
    const h = makeBattle({ defs: { enemies: { e_d: dummy } }, timeLimit: 900, autoFinish: false, seed: 5, flags: { dpPerSec: 0, dpMax: 999 }, captureNoisy: true, units: [SAKIKO(skillIndex)] });
    h.step();
    const u = h.unit(1);
    assert.equal(u.def.charId, 'char_4182_oblvns');
    for (const p of [[10, 6], [10, 7]]) h.spawn('e_d', { pos: p });
    const a = manager();
    a.setFieldUnits([...h.b.allyUnits, ...h.b.enemies].filter((x) => x.alive).map((x) => (x.side === 'enemy'
      ? { id: x.id, kind: 'enemy', side: 'enemy', spine: 'enemy_1007_slime' }
      : { id: x.id, kind: 'op', side: 'ally', spine: x.def.charId, skillIndex })));
    /** @type {{ born: { m: string, b?: number }[], hit: { m: string }[], f: string[] }[]} */
    const ticks = [];
    const { onBattleClock } = await import('./helpers/audio-sweep.js');
    const run = (secs, f) => onBattleClock((tick) => {
      for (let i = 0, n = Math.round(secs / h.b.dt); i < n; i++) {
        f?.();
        h.step();
        tick(ticks.length * h.b.dt);
        a.ctx.currentTime = ticks.length * h.b.dt;
        const ev = h.events.splice(0);
        const from = a.played.length;
        a.handleBattleEvents(ev);
        const note = (k) => ev.filter((e) => e[0] === 'fx' && e[1] === 'oblvnsNote' && e[4]?.id === u.id && e[4].e === k).map((e) => e[4]);
        ticks.push({ born: note('born'), hit: note('hit'), f: a.played.slice(from).map((p) => p.f) });
      }
    });
    const cast = () => { if (!u.skill.active && !u.skill.activations) { u.skill.gainSp?.(999); u.skill.activate?.('test'); } };
    const clear = () => { for (const e of h.enemies()) h.b.kill(e, u); };
    return { h, u, ticks, run, cast, clear };
  }

  test('a 持续攻击 note sounds its birth and none of the attack\'s cues; an attack\'s note its ON', async () => {
    const s = await sakikoField(0);
    s.run(3);
    const atk = s.ticks.filter((x) => x.born.some((n) => n.m === 'base'));
    assert.ok(atk.length >= 2, `her attacks: ${atk.length}`);
    for (const x of atk) assert.ok(count(x.f, ON) === 1 && !x.f.includes(TALENT), `an attack's note: its ON only — ${x.f}`);
    s.clear();
    s.run(4);
    const blank = s.ticks.filter((x) => x.born.some((n) => n.m === 'talent'));
    assert.ok(blank.length >= 2, `持续攻击 notes: ${blank.length}`);
    for (const x of blank) {
      assert.ok(x.born.every((n) => n.b === 1), 'marked');
      assert.ok(count(x.f, TALENT) === 1 && !x.f.includes(ON), `projectile_chr_oblvns_talent BORN once, no RangedMulti ON — ${x.f}`);
    }
  });

  test('S2 left in organ: its 持续攻击 note sounds the organ one\'s birth', async () => {
    const s = await sakikoField(1);
    s.run(1);
    s.run(1, s.cast);
    const from = s.ticks.length;
    s.clear();
    // (no second cast back to piano: her 持续攻击 keeps her in her attack state, where a full bar is cast — docs/rules/sim.md 「스킬 범위 발동」)
    s.u.skill.blockTicks = Infinity;
    s.run(4);
    const blank = s.ticks.slice(from).filter((x) => x.born.some((n) => n.b === 1));
    assert.ok(blank.length >= 2 && blank.every((x) => x.born.every((n) => n.m === 'organ')), `organ 持续攻击 notes: ${blank.length}`);
    for (const x of blank) assert.ok(count(x.f, ORGAN) === 1 && !x.f.includes(ON), `projectile_chr_oblvns_s2_slow_t BORN once — ${x.f}`);
  });

  test('S3: each organ note sounds its birth; a 持续攻击 attack its _s3_phy birth without the attack\'s START', async () => {
    const s = await sakikoField(2);
    s.run(1);
    s.run(3, s.cast);
    const organ = s.ticks.filter((x) => x.born.some((n) => n.m === 's3m'));
    assert.ok(organ.length >= 4, `organ notes: ${organ.length}`);
    for (const x of organ) assert.equal(count(x.f, ORGAN), x.born.filter((n) => n.m === 's3m').length, `one _s3_mag BORN per organ note — ${x.f}`);
    assert.ok(s.u.skill.active, 'S3 still on');
    const from = s.ticks.length;
    s.clear();
    s.run(3);
    const blank = s.ticks.slice(from).filter((x) => x.born.some((n) => n.m === 's3' && n.b === 1));
    assert.ok(blank.length >= 2, `S3 持续攻击: ${blank.length}`);
    for (const x of blank) assert.ok(count(x.f, S3) === 1 && !x.f.includes(S3START) && !x.f.includes(ON), `_s3_phy BORN once, no START — ${x.f}`);
  });
  // 2026-11-28: one HIT per note — the kit's (kitHitKey `oblvns:<kind>`), never again as the attack's 'd' cue for its damage (S3's two
  // hits sounded it twice more, S2's attack after its instant cast the Default's projectile_chr_oblvns HIT, S1's notes took her last
  // attack's impact)
  for (const [skill, kinds] of [[0, ['base', 's1']], [1, ['piano', 'organ']], [2, ['base', 's3', 's3m']]]) {
    test(`S${skill + 1}: each note that lands sounds its projectile's HIT once and nothing else`, async () => {
      const s = await sakikoField(skill);
      s.run(2);
      s.run(skill === 1 ? 1 : 4, s.cast);
      s.run(3);
      const seen = new Set();
      for (const x of s.ticks) {
        const imp = x.f.filter((f) => f.startsWith('p_imp_')).sort();
        const want = x.hit.map((n) => (seen.add(n.m), file(manifest.audio.sfx.kit[`oblvns:${n.m}`]))).sort();
        assert.deepEqual(imp, want, `a HIT per landing note (${x.hit.map((n) => n.m)})`);
      }
      for (const k of kinds) assert.ok(seen.has(k), `${k} notes landed: ${[...seen]}`);
    });
  }
});

// 2026-11-28 (docs/rules/audio.md 「스킬·재능 투사체 소리」 쏜즈 더 로드스타 S3): the area (projectile_chr_thorn2_s3_polygon) reaching
// sounds its PolygonSelectorHitBehaviour `_audioSignal` thorn2_polygon_appear when it has two tiles or more — the kit's 'seaArea',
// its `delay` (the area's reach) after the strike; her tile alone sounds none. 2026-12-08: each unit thrown at an operator
// (projectile_chr_thorn2_s3) sounds its STOP as it stops, not at the strike: it reaches its tile on the 15th tick, just short of
// its `_lifeTime` 0.5, and lives the skill's `projectile_delay_time` more (AdvancedMovement.DoCheckReached → EnsureLifeTime) —
// 0.5 s + the area's time after the throw, as the area ends: the 'zone' fx's `k` [key, 0.5 + dur].
describe('引星棘刺 S3 area sound', () => {
  const AREA = 'p_atk_trshldacyl_s.mp3';
  const THROW = 'p_atk_trshldacyd_h.mp3';
  const REACH = 'p_imp_trshldacy_s.mp3';

  test('the key', { skip }, () => {
    const audio = indexAudio(JSON.parse(readFileSync(OFFICIAL, 'utf8')));
    assert.equal(KIT_HIT_BANKS['thorn2:s3area'], 'battle.ON_CUSTOM_TRIGGER.thorn2_polygon_appear');
    assert.equal(file(audio.bank(KIT_HIT_BANKS['thorn2:s3area'])?.[0]), AREA);
    assert.equal(file(manifest.audio.sfx.kit['thorn2:s3area']), AREA, 'manifest');
    assert.deepEqual(manifest.audio.sfx.kitLimit['thorn2:s3area'], { max: 2, pop: true }, 'its bank\'s maxSoundAllowed 2, popOldest');
  });

  /** Her S3 cast on the real battle, with `extra` operators beside her: the 'seaArea' fx and the area sounds played. */
  async function cast(extra) {
    const { makeBattle, enemyRec } = await import('./helpers/battleHarness.js');
    const dummy = enemyRec({ key: 'e_d', hp: 1e9, speed: 0, mass: 0, def: 0, res: 0 });
    const h = makeBattle({ defs: { enemies: { e_d: dummy } }, timeLimit: 900, autoFinish: false, seed: 5, flags: { dpPerSec: 0, dpMax: 999 }, captureNoisy: true,
      units: [{ uid: 1, chessId: 'chess_char_5_15_a', skillIndex: 2, row: 10, col: 5 }, ...extra] });
    h.step();
    const u = h.unit(1);
    assert.equal(u.skill.id, 'skchr_thorn2_3');
    h.spawn('e_d', { pos: [10, 6] });
    const a = manager();
    a.setFieldUnits([...h.b.allyUnits, ...h.b.enemies].filter((x) => x.alive).map((x) => (x.side === 'enemy'
      ? { id: x.id, kind: 'enemy', side: 'enemy', spine: 'enemy_1007_slime' }
      : { id: x.id, kind: 'op', side: 'ally', spine: x.def.charId, ...(x === u ? { skillIndex: 2 } : null) })));
    const areas = [], thrown = [];
    for (let i = 0, n = Math.round(3 / h.b.dt); i < n; i++) {
      if (!u.skill.activations) u.skill.gainSp?.(999);
      h.step();
      const ev = h.events.splice(0);
      areas.push(...ev.filter((e) => e[0] === 'fx' && e[1] === 'seaArea').map((e) => e[4]));
      thrown.push(...ev.filter((e) => e[0] === 'fx' && e[1] === 'zone' && e[4]?.thrown).map((e) => e[4]));
      a.handleBattleEvents(ev);
    }
    assert.ok(u.skill.activations > 0, 'S3 cast');
    return { areas, thrown, sounds: a.played.filter((p) => p.f === AREA), throws: a.played.filter((p) => p.f === THROW), reach: a.played.filter((p) => p.f === REACH) };
  }

  test('two tiles: once, as the area reaches', async () => {
    const { areas, sounds } = await cast([{ uid: 2, chessId: 'chess_char_1_18_b', row: 9, col: 5 }]);
    assert.equal(areas.length, 1, 'one area');
    assert.deepEqual(sounds, [{ f: AREA, bank: 'kit:thorn2:s3area', delay: areas[0].delay }], 'one thorn2_polygon_appear at the reach');
    assert.equal(areas[0].delay, 0.5, 'AttachToTarget _delayToStart');
  });

  test('each thrown unit: its STOP once, as her area ends', async () => {
    const { areas, thrown, throws } = await cast([{ uid: 2, chessId: 'chess_char_1_18_b', row: 9, col: 5 }]);
    assert.equal(thrown.length, 2, 'one unit thrown at each operator (her and the one beside her)');
    const end = 0.5 + areas[0].duration;
    assert.ok(areas[0].duration > 10, 'the area\'s time (projectile_delay_time)');
    assert.deepEqual(throws, thrown.map(() => ({ f: THROW, bank: 'kit:thorn2:s3', delay: end })),
      'projectile_chr_thorn2_s3 STOP 0.5 s + the area\'s time after the throw (docs/rules/audio.md 「스킬·재능 투사체 소리」 쏜즈 더 로드스타 S3), not at the strike or its _lifeTime');
  });

  test('her tile alone: none', async () => {
    const { areas, sounds } = await cast([]);
    assert.equal(areas.length, 0);
    assert.deepEqual(sounds, []);
  });

  // 2026-12-12: the polygon's own REACH bank (Projectile.DealProjectileReached) needs no second tile
  test('its REACH once a cast, over one tile or two', async () => {
    for (const extra of [[], [{ uid: 2, chessId: 'chess_char_1_18_b', row: 9, col: 5 }]]) {
      const { reach } = await cast(extra);
      assert.deepEqual(reach, [{ f: REACH, bank: 'kit:thorn2:s3reach', delay: 0.5 }], `${extra.length + 1} tile(s)`);
    }
  });
});

// 2026-12-08 (docs/rules/audio.md 「스킬·재능 투사체 소리」 쏜즈 더 로드스타 S1·S2): her S1 / S2 alchemy unit
// (projectile_chr_thorn2_s1 / _s2, `_lifeTime` 100) reaching its target lives the skill's `projectile_delay_time` more
// (AdvancedMovement.DoCheckReached → EnsureLifeTime): its STOP sounds once, as its zone ends — the zone fx's `k` [key, duration];
// its REACH sounds as it lands. 2026-12-12: the same for 锡人 S1 / S2's units and 波登可 S2's vial (no STOP bank), whose REACH no
// hit sounds: their damage has a sound of its own or none. Each once: no tick repeats the landing.
describe('a thrown unit\'s landing and stop (throwShot)', () => {
  const CASES = [
    { name: '引星棘刺 S1', chessId: 'chess_char_5_15_a', skillIndex: 0, skillId: 'skchr_thorn2_1', reach: ['thorn2:s1', 'p_imp_trshldacy_d.mp3'], stop: ['thorn2:s1stop', 'p_atk_trshldacyd_h.mp3'] },
    { name: '引星棘刺 S2', chessId: 'chess_char_5_15_a', skillIndex: 1, skillId: 'skchr_thorn2_2', reach: ['thorn2:s2', 'p_imp_trshldacy_h.mp3'], stop: ['thorn2:s2stop', 'p_atk_trshldacyd_h.mp3'] },
    { name: '锡人 S1', chessId: 'chess_char_2_19_a', skillIndex: 0, skillId: 'skchr_tinman_1', reach: ['tinman:s1reach', 'p_imp_stmpnklch_d.mp3'], stop: ['tinman:s1stop', 'p_atk_lchmyprdtvsh.mp3'] },
    { name: '锡人 S2', chessId: 'chess_char_2_19_a', skillIndex: 1, skillId: 'skchr_tinman_2', reach: ['tinman:s2reach', 'p_imp_stmpnklch_h.mp3'], stop: ['tinman:s2stop', 'p_atk_lchmyprdtvsh.mp3'] },
    { name: '波登可 S2', chessId: 'chess_char_1_13_a', skillIndex: 1, skillId: 'skchr_podego_2', reach: ['podego:s2reach', 'p_skill_flowerbullet.mp3'], stop: null },
  ];

  test('the keys', { skip }, () => {
    const audio = indexAudio(JSON.parse(readFileSync(OFFICIAL, 'utf8')));
    for (const [k, f] of CASES.flatMap((c) => (c.stop ? [c.reach, c.stop] : [c.reach]))) {
      assert.equal(file(audio.bank(KIT_HIT_BANKS[k])?.[0]), f, k);
      assert.equal(file(manifest.audio.sfx.kit[k]), f, `${k} in the manifest`);
    }
  });

  for (const { name, chessId, skillIndex, skillId, reach, stop } of CASES) {
    test(`${name}: its landing once${stop ? ', then its STOP once as its zone ends' : ''}`, async () => {
      const { makeBattle, enemyRec } = await import('./helpers/battleHarness.js');
      const dummy = enemyRec({ key: 'e_d', hp: 1e9, speed: 0, mass: 0, def: 0, res: 0 });
      const h = makeBattle({ defs: { enemies: { e_d: dummy } }, timeLimit: 900, autoFinish: false, seed: 5, flags: { dpPerSec: 0, dpMax: 999 }, captureNoisy: true,
        units: [{ uid: 1, chessId, skillIndex, row: 10, col: 5 }, { uid: 2, chessId: 'chess_char_1_18_b', row: 9, col: 5 }] });
      h.step();
      const u = h.unit(1);
      assert.equal(u.skill.id, skillId);
      h.spawn('e_d', { pos: [10, 6] });
      h.unit(2).hp = h.unit(2).maxHp * 0.5;
      const a = manager();
      a.setFieldUnits([...h.b.allyUnits, ...h.b.enemies].filter((x) => x.alive).map((x) => (x.side === 'enemy'
        ? { id: x.id, kind: 'enemy', side: 'enemy', spine: 'enemy_1007_slime' }
        : { id: x.id, kind: 'op', side: 'ally', spine: x.def.charId, ...(x === u ? { skillIndex } : null) })));
      const zones = [];
      let hits = 0;
      // to the landing, then 3 s of its ticks
      for (let i = 0, left = Infinity, n = Math.round(5 / h.b.dt); i < n && left > 0; i++, left--) {
        if (!u.skill.activations) u.skill.gainSp?.(999);
        h.step();
        const ev = h.events.splice(0);
        if (zones.length) hits += ev.filter((e) => e[0] === 'dmg' && (e[6] === 1 || e[9] === 'thorn2:s2hit')).length;
        const landed = ev.filter((e) => e[0] === 'fx' && e[1] === 'zone' && e[4]?.k).map((e) => e[4]);
        if (landed.length) { zones.push(...landed); left = Math.round(3 / h.b.dt); }
        a.handleBattleEvents(ev);
      }
      assert.equal(zones.length, 1, 'one unit thrown');
      assert.ok(zones[0].duration > 4, 'its zone time (projectile_delay_time)');
      if (skillId !== 'skchr_thorn2_1') assert.ok(hits >= 2, `it ticks (${hits})`);   // (S1 heals)
      assert.deepEqual(a.played.filter((p) => p.f === reach[1]), [{ f: reach[1], bank: `kit:${reach[0]}`, delay: null }],
        'its REACH once, as it lands (docs/rules/audio.md 「스킬·재능 투사체 소리」)');
      if (stop) assert.deepEqual(a.played.filter((p) => p.f === stop[1]), [{ f: stop[1], bank: `kit:${stop[0]}`, delay: zones[0].duration }],
        'the unit\'s STOP once, as its zone ends (docs/rules/audio.md 「스킬·재능 투사체 소리」 쏜즈 더 로드스타 S1·S2)');
    });
  }
});

// 2026-12-12 (docs/rules/audio.md 「스킬·재능 투사체 소리」 울피아누스 S1): each of 乌尔比安 S1's anchors (NetCatcherProjectile
// projectile_chr_ulpia_s1) sounds its ON_PROJECTILE_STOP once, however it ends: Projectile.StopMe → OnProjectileStop.
describe('乌尔比安 S1 anchor stop', () => {
  const STOP = 'p_imp_wtrbatnchrbf.mp3';

  test('the key', { skip }, () => {
    const audio = indexAudio(JSON.parse(readFileSync(OFFICIAL, 'utf8')));
    assert.equal(file(audio.bank(KIT_HIT_BANKS['ulpia:s1stop'])?.[0]), STOP);
    assert.equal(file(manifest.audio.sfx.kit['ulpia:s1stop']), STOP);
    assert.equal(manifest.audio.sfx.kitLimit['ulpia:s1stop'].max, 2);
  });

  const pulling = (e) => !!e.pulled?.list.length;
  /** @type {Array<{ name: string, upset?: 'flight' | 'pull', act?: (h: any, u: any, e: any) => void }>} */
  const CASES = [
    { name: 'the pull of each lets go' },
    { name: 'one enemy falls in the flight', upset: 'flight', act: (h, u, e) => h.b.kill(e, null) },
    { name: 'one enemy falls on the pull', upset: 'pull', act: (h, u, e) => h.b.kill(e, null) },
    { name: 'a stun cuts the cast in the flight', upset: 'flight', act: (h, u) => h.b.applyStatus(u, 'stun', { duration: 1 }) },
    { name: 'a stun cuts the cast on the pull', upset: 'pull', act: (h, u) => h.b.applyStatus(u, 'stun', { duration: 1 }) },
    { name: 'he falls on the pull', upset: 'pull', act: (h, u) => h.b.kill(u, null) },
  ];
  for (const { name, upset, act } of CASES) {
    test(`${name}: once for each anchor, none before`, async () => {
      const { makeBattle, enemyRec } = await import('./helpers/battleHarness.js');
      const h = makeBattle({ defs: { enemies: { e_d: enemyRec({ key: 'e_d', hp: 1e9, speed: 0, mass: 1, def: 0, res: 0 }) } }, timeLimit: 900, autoFinish: false, seed: 5,
        captureNoisy: true, units: [{ uid: 1, chessId: 'chess_char_5_05_a', skillIndex: 0, row: 10, col: 4, carryState: { sp: 999 } }] });
      h.step();
      const u = h.unit(1);
      assert.equal(u.skill.id, 'skchr_ulpia_1');
      h.spawn('e_d', { pos: [10, 5] });
      const caught = [h.spawn('e_d', { pos: [10, 7] }), h.spawn('e_d', { pos: [10, 7.2] })];
      const a = manager();
      a.setFieldUnits(h.b.units.map((x) => (x.side === 'enemy'
        ? { id: x.id, kind: 'enemy', side: 'enemy', spine: 'enemy_1007_slime' }
        : { id: x.id, kind: 'op', side: 'ally', spine: x.def.charId, ...(x === u ? { skillIndex: 0 } : null) })));
      const step = () => { h.step(); a.handleBattleEvents(h.events.splice(0)); };
      const heard = () => a.played.filter((p) => p.f === STOP);
      const until = (ok, s) => { for (let i = Math.round(s / h.b.dt); i > 0 && !ok(); i--) step(); assert.ok(ok(), name); };
      until(() => u.linkCast?.shots.length === 2, 8);
      const cast = u.linkCast;
      if (upset !== 'flight') until(() => caught.every(pulling), 2);
      assert.deepEqual(heard(), [], 'no stop yet');
      act?.(h, u, caught[0]);
      until(() => u.linkCast !== cast, 4);
      for (let i = 0; i < 3; i++) step();
      assert.deepEqual(heard(), Array(2).fill({ f: STOP, bank: 'kit:ulpia:s1stop', delay: null }),
        'ON_PROJECTILE_STOP once for each anchor (docs/rules/audio.md 「스킬·재능 투사체 소리」 울피아누스 S1; Battle.netToFront onStop)');
    });
  }
});

// 2026-12-10 (docs/rules/audio.md 「키트가 사건에 싣는 소리 키」): a skill's shot, or its strike at the end clip, lands when the skill is
// over; the client sounds that projectile's / ability's HIT all the same. Ours went by "her skill is running" and was silent.
describe('a skill\'s hit landing after the skill has ended still sounds its HIT', () => {
  /** Case `label` for 45 s, its skill cast again 4 s after it ends (8 s after its last cast): the impacts heard while it runs (`on`) and after (`off`), and the events. */
  const run = async (label) => {
    const { sweepCases, sweepBattle, onBattleClock } = await import('./helpers/audio-sweep.js');
    const c = sweepCases().find((x) => x.label === label);
    assert.ok(c, `no case ${label}`);
    const { h, u, a } = sweepBattle(c, manifest);
    const heard = { on: [], off: [] }, events = [];
    let now = heard.on, t = 0, offAt = -Infinity, castAt = -Infinity;
    a._play = (url) => { if (/\/p_imp\//.test(url)) now.push(file(url)); };
    onBattleClock((tick) => {
      for (let i = 0, n = Math.round(45 / h.b.dt); i < n; i++) {
        if (!u.skill.active && t - offAt > 4 && t - castAt > 8) { castAt = t; u.skill.gainSp?.(999); try { u.skill.activate?.('test'); } catch { /* refused */ } }
        const was = u.skill.active;
        h.step();
        tick(t += h.b.dt);
        a.ctx.currentTime = t;
        if (was && !u.skill.active) offAt = t;
        const ev = h.events.splice(0);
        if (ev.some((e) => e[0] === 'skill' && e[1] === u.id && !e[2])) offAt = t;
        now = u.skill.active || offAt === t ? heard.on : heard.off;
        a.handleBattleEvents(ev);
        events.push(...ev);
      }
    });
    return { ...heard, events };
  };
  const n = (list, f) => list.filter((x) => x === `${f}.mp3`).length;
  for (const [name, label, f, min] of [['异客 S3\'s storm', 'chess_char_6_05_b', 'p_imp_thunder_d', 15],
    ['雪猎 S2\'s arrows', 'chess_char_3_11_b', 'p_imp_sncrbw_h', 2], ['维伊 S3\'s bounces', 'char_4226_veen S3', 'p_imp_ergblswd_s', 2]]) {
    test(`${label}: ${name}`, async () => {
      const r = await run(label);
      assert.ok(n(r.off, f) >= min, `${f} after the skill: ${n(r.off, f)} (server/sim/damage.js unnamedSound)`);
    });
  }
  test('锏 S3: slashes and drags while it runs, the finisher\'s own HIT after it', async () => {
    const r = await run('chess_char_6_19_b');
    assert.ok(n(r.on, 'p_imp_blkswrdphyc_s') > 0 && n(r.on, 'p_imp_blkswrdphycdrg_s') > 0, 'MultiAttack: Damage, Pull');
    assert.ok(n(r.off, 'p_imp_blkswrdphycsl_s') > 0, 'EndAttack');
    assert.equal(n(r.off, 'p_imp_blkswrdphycdrg_s') + n(r.off, 'p_imp_blkswrdphyc_s') + n(r.on, 'p_imp_blkswrdphycsl_s'), 0);
  });
  test('歌蕾蒂娅 S3: the tornado\'s HIT while it runs, the closing net\'s after it', async () => {
    const r = await run('chess_char_4_12_b');
    assert.ok(n(r.on, 'p_imp_seasword_s') > 0 && n(r.off, 'p_imp_seasword_h') > 0);
    assert.equal(n(r.on, 'p_imp_seasword_h') + n(r.off, 'p_imp_seasword_s'), 0);
  });
  test('寒檀 S2: each icicle sounds once, its REACH as it is shot', async () => {
    const r = await run('chess_char_5_21_b');
    const shots = r.events.filter((e) => e[0] === 'fx' && e[1] === 'iceSpike').length;
    assert.ok(shots > 10);
    assert.equal(n([...r.on, ...r.off], 'p_imp_icnrgystaff_h'), shots);
  });
});
