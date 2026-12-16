// test/sim/void-hit-event.test.js — the 'voidHit' event of damage.js (voidHitEvent): a hit whose damage never reaches the HP —
// dodged, cancelled by 无敌, all taken by a shield — still hits its target for the view, with the 'dmg' fields a hit is bound by
// (attacker, dot, strike) at the same places, because the official client's AbilityStandard.OnCastOnTarget runs the ability's
// hit behaviours (`_hitEffects`) after the damage without looking at the result (docs/rules/fx.md 「공식 전투 이펙트」, the
// cancelled hit line). A hit of no damage at all sends none; one that lands sends its 'dmg' only.
// Run: node --test test/sim/void-hit-event.test.js

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { makeBattle, enemyRec, checkInvariants } from '../helpers/battleHarness.js';
import { hasGeneratedData } from '../../server/sim/simdata.js';

const RULE = 'docs/rules/fx.md 「공식 전투 이펙트」 (a cancelled hit still plays its hit effects: damage.js voidHitEvent)';

function arena() {
  const h = makeBattle({
    defs: { enemies: { enemy_dummy: enemyRec({ key: 'enemy_dummy', hp: 1e6, speed: 0, mass: 0, atk: 0 }) } },
    units: [{ uid: 1, chessId: 'chess_char_1_02_a', row: 10, col: 5 }], timeLimit: 60, autoFinish: false, content: 'none',
  });
  h.step();
  const u = h.unit(1), e = h.spawn('enemy_dummy', { pos: [10, 8] });
  return { h, u, e };
}
const evs = (h, kind, id) => h.eventsOf(kind).filter((x) => x[1] === id);

test('voidHit: a dodged, a 无敌 and a wholly shielded hit each send one, naming the attacker; no \'dmg\'', () => {
  const { h, u, e } = arena();
  const cases = [
    ['dodge', () => h.b.addBuff(e, { key: 'test:evade', persist: true, mods: { dodgePhys: 1, dodgeArts: 1 } }), 'test:evade'],
    ['invulnerable', () => h.b.addBuff(e, { key: 'test:inv', duration: Infinity, flags: { invulnerable: true } }), 'test:inv'],
    ['shield', () => h.b.addBuff(e, { key: 'test:shield', shield: 1e5 }), 'test:shield'],
  ];
  for (const [what, put, key] of cases) {
    put();
    const v = evs(h, 'voidHit', e.id).length, d = evs(h, 'dmg', e.id).length;
    assert.equal(h.b.dealDamage(u, e, { amount: 500, type: 'phys', strike: 1 }), 0, `${what}: no HP lost`);
    assert.equal(evs(h, 'dmg', e.id).length, d, `${what}: no 'dmg'`);
    const got = evs(h, 'voidHit', e.id).slice(v);
    assert.deepEqual(got, [['voidHit', e.id, 0, 'phys', 0, u.id, 0, 1]], `${what}: its hit for the view — ${RULE}`);
    h.b.removeBuff(e, key);
  }
  checkInvariants(h.b);
});

test('voidHit: none for a hit that lands (its \'dmg\') nor a hit of no damage', () => {
  const { h, u, e } = arena();
  const v = () => evs(h, 'voidHit', e.id).length;
  assert.ok(h.b.dealDamage(u, e, { amount: 500, type: 'phys' }) > 0);
  assert.equal(v(), 0, 'a landed hit');
  assert.equal(evs(h, 'dmg', e.id).length, 1);
  h.b.addBuff(e, { key: 'test:evade', persist: true, mods: { dodgePhys: 1, dodgeArts: 1 } });
  h.b.dealDamage(u, e, { amount: 0, type: 'phys' });
  assert.equal(v(), 0, 'nothing to cancel');
  checkInvariants(h.b);
});

test('voidHit carries the sounds of its hit (docs/rules/audio.md 「공격 소리 신호」): its `k`, or the `voidK` of one that only a landed damage sounds', () => {
  const { h, u, e } = arena();
  h.b.addBuff(e, { key: 'test:evade', persist: true, mods: { dodgePhys: 1, dodgeArts: 1 } });
  const said = (d) => { h.b.dealDamage(u, e, { amount: 500, type: 'arts', isAttack: true, ...d }); return evs(h, 'voidHit', e.id).at(-1).slice(8); };
  assert.deepEqual(said({}), [], 'nothing of its own');
  assert.deepEqual(said({ k: 'x:hit' }), [null, 'x:hit'], 'a HIT');
  assert.deepEqual(said({ k: [] }), [null, []], 'a hit with no sound');
  assert.deepEqual(said({ k: 'x:after', voidK: null }), [], 'a PlayAudio after the damage');
  assert.deepEqual(said({ k: 'x:after', voidK: [] }), [null, []], 'the same, on a hit that has no HIT either');
  assert.deepEqual(said({ moment: 'x[effect]' }), [], 'no effect moment');
  checkInvariants(h.b);
});

const CALC_RULE = 'docs/rules/sim.md 「무적·수면 대상에게 간 피해의 계산」 (damage.js unhurtable: the source\'s `calc` hit handlers run first)';

test('a hit on a 无敌 / 沉睡 target runs the source\'s `calc` hit handlers (ON_CALCULATE_DAMAGE) before it is voided — no other', () => {
  const { h, u, e } = arena();
  const ran = [];
  h.b.on('hit', (c) => { if (c.source === u) { ran.push('calc'); c.dmg.type = 'arts'; c.dmg.moment = 'x[calc]'; c.dmg.momentOnVoid = true; } }, { calc: true });
  h.b.on('hit', (c) => { if (c.source === u) ran.push('source'); });
  h.b.on('hit', (c) => { if (c.target === e) ran.push('target'); });
  for (const [what, flags] of [['无敌', { invulnerable: true }], ['沉睡', { sleep: true }]]) {
    ran.length = 0;
    h.b.addBuff(e, { key: 'test:inv', duration: Infinity, flags });
    assert.equal(h.b.dealDamage(u, e, { amount: 500, type: 'phys', strike: 1 }), 0, `${what}: no HP lost`);
    assert.deepEqual(ran, ['calc'], `${what}: only the calc handler — ${CALC_RULE}`);
    assert.deepEqual(evs(h, 'voidHit', e.id).at(-1), ['voidHit', e.id, 0, 'arts', 0, u.id, 0, 1, [['x[calc]', u.id]]], `${what}: the hit as it was calculated — ${CALC_RULE}`);
    h.b.removeBuff(e, 'test:inv');
  }
  ran.length = 0;
  h.b.dealDamage(u, e, { amount: 500, type: 'phys' });
  assert.deepEqual(ran, ['calc', 'source', 'target'], 'a hit that lands: every handler once, as before');
  ran.length = 0;
  h.b.addBuff(e, { key: 'test:inv', duration: Infinity, flags: { invulnerable: true } });
  h.b.dealDamage(null, e, { amount: 500, type: 'true' });
  assert.deepEqual(ran, [], 'no source: no calculation of its');
  checkInvariants(h.b);
});

test('a 无敌 target still gets what the source\'s ON_CALCULATE_DAMAGE puts on before the cancel: 古米 T1\'s stun, 逻各斯 T2\'s mark', { skip: !hasGeneratedData() }, () => {
  const h = makeBattle({ seed: 3, autoFinish: false, timeLimit: 60,
    defs: { enemies: { enemy_dummy: enemyRec({ key: 'enemy_dummy', hp: 1e6, speed: 0, mass: 0, atk: 0 }) } },
    units: [
      { uid: 1, chessId: 'chess_char_1_10_b', elite: true, row: 9, col: 3, dir: 'RIGHT' },
      { uid: 2, diy: { slot: 'chess_char_6_diy1_a', charId: 'char_4133_logos', skillIndex: 0 }, elite: true, row: 10, col: 3, dir: 'RIGHT' },
    ] });
  h.step();
  const gummy = h.unit(1), logos = h.unit(2);
  /** @param {[number, number]} pos */
  const inv = (pos) => { const e = h.spawn('enemy_dummy', { pos }); h.b.addBuff(e, { key: 'test:inv', duration: Infinity, flags: { invulnerable: true } }); return e; };
  const a = inv([9, 8]);
  const chance = h.b.rng.chance;
  h.b.rng.chance = () => true;   // her critical_stun's Dice
  try { h.b.dealDamage(gummy, a, { amount: 300, type: 'phys', isAttack: true }); } finally { h.b.rng.chance = chance; }
  assert.ok(a.s.flags.stun, `古米 T1 (critical_stun: Dice → AtkScaleUp → stun, her ON_CALCULATE_DAMAGE): the stun on a 无敌 enemy — ${CALC_RULE}`);
  const b = inv([10, 8]);
  h.b.dealDamage(logos, b, { amount: 300, type: 'arts', isAttack: true });
  assert.ok(b.buffs.some((x) => String(x.key).startsWith('logos:soulRend')), `逻各斯 T2 (logos_t_2 ON_CALCULATE_DAMAGE → [core]): the mark on a 无敌 enemy — ${CALC_RULE}`);
  assert.equal(evs(h, 'dmg', a.id).length + evs(h, 'dmg', b.id).length, 0, 'nothing landed');
  checkInvariants(h.b);
});

test('结城理 (char_4217_makoto) S3 塔纳托斯 on a 无敌 enemy: its hits still carry makoto_s3_1_standin\'s moment and 弱点 type', { skip: !hasGeneratedData() }, async () => {
  const { DOLL_SWITCH } = await import('../../server/sim/professions.js');
  const h = makeBattle({ seed: 7, autoFinish: false, timeLimit: 300,
    defs: { enemies: { armored: enemyRec({ key: 'armored', hp: 1e8, atk: 0, speed: 0, def: 3000, res: 0 }) } },
    units: [{ uid: 1, diy: { slot: 6, charId: 'char_4217_makoto', skillIndex: 2, uniEquipId: null }, elite: true, potential: 6, row: 10, col: 3, dir: 'RIGHT' }] });
  h.step();
  const u = h.unit(1);
  u.skill.sp = u.skill.spCost; u.skill.charges = 1;
  assert.ok(u.skill.activate('test'));
  h.run(DOLL_SWITCH + 0.05);
  const e = h.spawn('armored', { pos: [10, 4] });
  h.b.addBuff(e, { key: 'test:inv', duration: Infinity, flags: { invulnerable: true } });
  h.run(4);
  const hits = evs(h, 'voidHit', e.id).filter((x) => x[5] === u.id);
  assert.ok(hits.length > 0, 'his hits on it');
  assert.ok(hits.every((x) => x[3] === 'arts' && Array.isArray(x[8]) && x[8][0][0] === 'makoto_s3_1_standin[arts]'), `the 弱点 type and its moment — ${CALC_RULE}`);
  assert.equal(evs(h, 'dmg', e.id).length, 0, 'none landed');
  checkInvariants(h.b);
});

const MOMENT_RULE = 'docs/rules/fx.md 「공식 전투 이펙트」 취소된 피해의 타격 (the 9th field only with `momentOnVoid`)';

test('voidHit carries a kit\'s effect moment only where its DamageInfo says `momentOnVoid` — an effect that does not wait for the damage', () => {
  const { h, u, e } = arena();
  h.b.addBuff(e, { key: 'test:evade', persist: true, mods: { dodgePhys: 1, dodgeArts: 1 } });
  const said = (d) => { h.b.dealDamage(u, e, { amount: 500, type: 'arts', isAttack: true, ...d }); return evs(h, 'voidHit', e.id).at(-1).slice(8); };
  assert.deepEqual(said({ moment: 'x[after]' }), [], `a CreateEffect after the damage node stops with it — ${MOMENT_RULE}`);
  assert.deepEqual(said({ moment: 'x[hit]', momentOnVoid: true }), [[['x[hit]', u.id]]], `a hit effect that plays anyway — ${MOMENT_RULE}`);
  assert.deepEqual(said({ moment: 'x[hit]', momentOnVoid: true, k: 'x:hit' }), [[['x[hit]', u.id]], 'x:hit'], 'beside its sound');
  assert.deepEqual(said({ momentOnVoid: true }), [], 'no moment, nothing');
  checkInvariants(h.b);
});

// Every kit that names an effect moment on its damage decides whether the moment plays when that damage is cancelled
// (`momentOnVoid`): the number of marks each file must carry and why. A new kit file with a damage moment fails here until it
// is read and listed. (A heal's moment is not a damage's.)
const VOID_MOMENTS = {
  'op-archet.js': [1, 'S2 projectile_chr_archet_s2: BounceHitBehaviour.DealHitTarget → Projectile.DealHitTarget → OnHitTarget → `_effectsWhenHit` before the damage'],
  'op-bdhkgt.js': [1, 'S2 disc projectile_chr_bdhkgt_s2: MultiHitBehaviour → Projectile.DealHitTarget → `_effectsWhenHit`, no damage result read'],
  'op-blkkgt.js': [1, 'S2 blkkgt_s_2[blocked]/[not_blocked]: the buff\'s own effect, on before its first damage (check_block CreateBuff)'],
  'op-caledo.js': [0, 'type element: no voidHit at all'],
  'op-christ.js': [0, 'christ_t_1[damage]: AdvancedApplyDamage ELEMENT → CreateEffect'],
  'op-clemnt.js': [0, 'clemnt_t1[dice_damage]: ON_AFTER_OUTPUT_DAMAGE'],
  'op-dminon.js': [0, 'dminon_t_1[dmg]: CreateEffect after the damage node'],
  'op-etlchi.js': [1, 'S2 etlchi_s_2 AOEDamage._DealDamageAndEffect: CreateEffect after ApplyModifier without its result'],
  'op-ghost2.js': [0, 'ghost2_s_3[attack]: AdvancedApplyDamage → CreateEffect'],
  'op-hbound.js': [0, 'hbound_s_1[dot] / hbound_s_2[buff]: CreateEffect after the damage node'],
  'op-ines.js': [1, 'S3 projectile_chr_ines_guard_back: HitBehaviour.DealHitTarget → Projectile.DealHitTarget → OnHitTarget → `_effectsWhenHit` before the damage'],
  'op-ju.js': [0, 'ju_s_2[damage]: AdvancedApplyDamage → PlayAudio → AlwaysNext → CreateEffect (ends at the PlayAudio)'],
  'op-kaitou.js': [0, 'kaitou_s_*[ep_damage]: AdvancedApplyDamage ELEMENT → CreateEffect'],
  'op-makoto.js': [1, 'S3 makoto_s3_1_standin: ON_CALCULATE_DAMAGE; S2 makoto_s2_fear_damage / fear_aura_inst_kill after the damage'],
  'op-mantra.js': [0, 'mantra_t_1: AdvancedApplyDamage ELEMENT → CreateEffect'],
  'op-morphs.js': [1, 'S1 skchr_morphs_1: the MeleeAttack ability\'s `_hitEffects` — AbilityStandard.OnCastOnTarget, no damage result read'],
  'op-narant.js': [1, 'S2 projectile_chr_narant_s2: NarantS2HitBehaviour.DealHitTarget → `_effectsWhenHit`'],
  'op-necras.js': [0, 'necras_s_2: CreateEffect after the damage node'],
  'op-nymph.js': [0, 'S3 Attack `_actions`: MAGICAL damage → AlwaysNext → ELEMENT damage → CreateEffect (both cancelled alike)'],
  'op-phatm2.js': [0, 'phatm2_s_2[damage]: CreateEffect after the damage node'],
  'op-philae.js': [0, 'philae_s_2[ep]: AdvancedApplyDamage → ApplyElementDamage → CreateEffect'],
  'op-pianst.js': [0, 'pianst_t_1: its effect is the kitHit sent before the counter, not the moment'],
  'op-sbell2.js': [0, 'sbell2_t1[enemy_enter] / [s2_dot]: AdvancedApplyDamage → CreateEffect'],
  'op-snhunt.js': [1, 'T1 ability `_actions`: CreateEffect before AdvancedApplyDamage'],
  'op-svash2.js': [1, 'S3 【协同攻击】 projectile_chr_svash2_s3_bird: MultiHitBehaviour → Projectile.DealHitTarget → `_effectsWhenHit`'],
  'op-thorn2.js': [0, 'thorn2_s2_damage / thorn2_s3_enemy_buff: NoSourceDamage → CreateEffectHookProjectileEffect'],
  'op-weedy.js': [1, 'S3 projectile_weedy_s3: `_effectsWhenReached` / `_effectsWhenHit`'],
  'op-yu.js': [0, 'yu_t_1[enemy]: ApplyElementDamage → AlwaysNext → AdvancedApplyDamage → CreateEffect'],
  'tier6.js': [0, 'elementDmg: type element, no voidHit at all'],
};

test('every kit damage moment is decided for a cancelled hit (`momentOnVoid` marks per file)', async () => {
  const { readdirSync, readFileSync } = await import('node:fs');
  const root = new URL('../../server/sim/content/kits/', import.meta.url);
  const found = {};
  for (const dir of ['ops', 'shared']) {
    for (const f of readdirSync(new URL(dir + '/', root))) {
      if (!f.endsWith('.js')) continue;
      const lines = readFileSync(new URL(`${dir}/${f}`, root), 'utf8').split('\n');
      const hits = lines.filter((l) => !/^\s*(\/\/|\*)/.test(l) && !/\.heal\(/.test(l) && !/moment(?:On|:\s*'trait')/.test(l.replace(/momentOnVoid/g, ''))
        && /\bmoment(?::|\s*\|\|=|\s*=(?![=>]))|\{ moment[ },]/.test(l));
      if (hits.length) found[f] = lines.filter((l) => /momentOnVoid/.test(l)).length;
    }
  }
  assert.ok(found['op-makoto.js'] != null && found['op-weedy.js'] != null, 'the sweep reads the kits');
  for (const [f, n] of Object.entries(found)) {
    assert.ok(VOID_MOMENTS[f], `${f} names an effect moment on its damage: decide whether it plays on a cancelled hit and list it here — ${MOMENT_RULE}`);
    assert.equal(n, VOID_MOMENTS[f][0], `${f}: ${VOID_MOMENTS[f][1]} — ${MOMENT_RULE}`);
  }
  for (const f of Object.keys(VOID_MOMENTS)) assert.ok(f in found, `${f}: no damage moment any more — drop it from the list`);
});

test('voidHit on the real match path: an operator whose every hit is dodged still sends its hits (seats → BattleSpec → createBattleFromSpec)', { skip: !hasGeneratedData() }, async () => {
  const { makeMatch } = await import('../match/harness.js');
  const { buildBattleSpec, createBattleFromSpec } = await import('../../server/sim/spec.js');
  const seats = [{ seat: 0, playerId: 'p_0', name: 'P0', isBot: false, connected: true }];
  const mh = makeMatch({ mode: 'solo', difficulty: 'NORMAL', seats, seed: 11 }).start();
  mh.toPrep(3);
  mh.setStage('act2autochess_m04');
  const m = mh.m, ps = mh.ps('p_0');
  for (const p of [...ps.board.values(), ...ps.hand.filter(Boolean)]) if (p.kind === 'chess') ps.returnCopies(p);
  ps.board.clear(); ps.hand.fill(null); ps.recompute();
  const w = ps.acquireChess('chess_char_1_07_a', { source: 'buy' });
  assert.ok(w, 'the piece');
  assert.ok(m.handle('p_0', { t: 'g.move', uid: w.uid, to: { area: 'board', row: 10, col: 7 }, dir: 'RIGHT' }).ok);
  const spec = buildBattleSpec({ ...m._normalOpts(ps), battleId: 'vh', fieldId: 'n:p_0', kind: 'normal', content: m.battleContent });
  const b = createBattleFromSpec(JSON.parse(JSON.stringify(spec)), m.ds);
  b.start();
  const u = b.allyUnits.find((x) => x.kind === 'op');
  assert.ok(u, 'the operator');
  const evade = (x) => { if (x.side === 'enemy' && !x.findBuff('test:evade')) b.addBuff(x, { key: 'test:evade', persist: true, mods: { dodgePhys: 1, dodgeArts: 1 } }); };
  const hits = [], dmg = [];
  while (!b.finished && b.time < 60 && hits.length < 3) {
    for (const x of b.units) evade(x);
    b.step();
    for (const ev of b.drainEvents()) {
      if (ev[0] === 'voidHit' && ev[5] === u.id) hits.push(ev);
      if (ev[0] === 'dmg' && ev[5] === u.id) dmg.push(ev);
    }
  }
  assert.ok(hits.length >= 3, `its dodged hits reach the view (${hits.length}) — ${RULE}`);
  assert.equal(dmg.length, 0, 'every one dodged');
  assert.equal(b.errors.length, 0, b.errors[0]?.error?.message);
  m.dispose?.();
});

const ONVOID_RULE = 'docs/rules/fx.md 「공식 전투 이펙트」 취소된 피해의 타격 (hitFx `onVoid`: a moment that does not wait for the damage)';

test('hitFx puts a moment on a cancelled hit\'s \'voidHit\' only with `onVoid` — and on a wholly shielded one from its `damaged` handler', () => {
  const { h, u, e } = arena();
  const on = { void: false, voidKey: null };
  h.b.on('voidHit', (c) => { if (c.target === e) h.b.hitFx(e, on.voidKey, u, undefined, on.void); });
  const last = () => evs(h, 'voidHit', e.id).at(-1).slice(8);
  h.b.addBuff(e, { key: 'test:evade', persist: true, mods: { dodgePhys: 1, dodgeArts: 1 } });
  on.voidKey = 'x[after]';
  h.b.dealDamage(u, e, { amount: 500, type: 'arts', isAttack: true });
  assert.deepEqual(last(), [], `a moment that waits for the damage stays off — ${ONVOID_RULE}`);
  on.voidKey = 'x[buff]'; on.void = true;
  h.b.dealDamage(u, e, { amount: 500, type: 'arts', isAttack: true });
  assert.deepEqual(last(), [[['x[buff]', u.id]]], `an \`onVoid\` one goes on it — ${ONVOID_RULE}`);
  h.b.removeBuff(e, 'test:evade');
  h.b.addBuff(e, { key: 'test:wall', duration: Infinity, shield: 1e6 });
  const off = h.b.on('damaged', (c) => { if (c.target === e) h.b.hitFx(e, 'x[shield]', u, undefined, true); });
  h.b.dealDamage(u, e, { amount: 500, type: 'arts', isAttack: true });
  assert.deepEqual(last(), [[['x[shield]', u.id]]], 'a hit the shield took all of: its `damaged` handler finds its voidHit');
  h.b.off(off);
  h.b.removeBuff(e, 'test:wall');
  h.b.dealDamage(u, e, { amount: 500, type: 'arts', isAttack: true });
  h.b.hitFx(e, 'x[late]', u, undefined, true);
  assert.deepEqual(evs(h, 'dmg', e.id).at(-1).slice(8, 9), [[['x[late]', u.id]]], 'a landed hit: its \'dmg\' as before');
  checkInvariants(h.b);
});

// Every hitFx call decides whether its moment plays on a cancelled hit (`onVoid`, its last argument `true`): the number of
// such calls each file must carry and why. A new call fails here until it is read and listed.
const HIT_FX = {
  'op-ascln.js': [0, 'ascln_s_2[enemy]: ON_OWNER_KILLED — the killing blow landed'],
  'op-bubble.js': [1, 'bubble_t_1: ON_TAKE_DAMAGE VertifyTarget → CreateBuff [atk_down] (its effect) — runs after the cancel too'],
  'op-excu2.js': [1, 'excu2_s_3[mark][effect]: ON_OUTPUT_DAMAGE CreateBuff [mark] — before the target\'s cancel'],
  'op-haini.js': [0, 'haini_s_2[modify_talent]: on a kill — the killing blow landed'],
  'op-indigo.js': [1, 'indigo_s_2[damage]: the buff\'s own effectKey, held whatever its damage comes to'],
  'op-malist.js': [1, 'malist_t_1: ON_CALCULATE_DAMAGE CreateEffect — before the cancel'],
  'op-skadi2.js': [0, 'skadi2_s_1[protect]: DamageSplit is false on a cancelled modifier — the CreateEffects after it never run'],
  'op-thorns.js': [1, 'thorns_t_1: the attack\'s `_additiveActiveBuffs` (overrideEffectKey), on before the damage'],
  'op-vulpis.js': [0, 'vulpis_t_1: CreateBuff [vfx] after the addition\'s damage node'],
  'op-wang.js': [1, 'wang_stone3_t[damage]: `_extraActions` buff, overrideEffectKey doroth_bomb_hit'],
  'critic.js': [0, 'enemy_mhboar_crash / enemy_mnctur_collide_char: CreateEffect after the damage node'],
  'special.js': [0, 'wintun_m1_s1[real_damage] / ymgtop_m1_t[rotate_attack]: CreateEffect after the damage node'],
};

test('every hitFx call is decided for a cancelled hit (`onVoid` per file)', async () => {
  const { readdirSync, readFileSync } = await import('node:fs');
  const root = new URL('../../server/sim/content/', import.meta.url);
  const found = {};
  for (const dir of ['kits/ops', 'kits/shared', 'enemies']) {
    for (const f of readdirSync(new URL(dir + '/', root))) {
      if (!f.endsWith('.js')) continue;
      const calls = readFileSync(new URL(`${dir}/${f}`, root), 'utf8').split('\n').filter((l) => !/^\s*(\/\/|\*)/.test(l) && /\bhitFx\(/.test(l));
      if (calls.length) found[f] = calls.filter((l) => /hitFx\([^;]*,\s*true\)/.test(l)).length;
    }
  }
  assert.ok(found['op-thorns.js'] != null && found['critic.js'] != null, 'the sweep reads the kits and the enemies');
  for (const [f, n] of Object.entries(found)) {
    assert.ok(HIT_FX[f], `${f} calls hitFx: decide whether its moment plays on a cancelled hit and list it here — ${ONVOID_RULE}`);
    assert.equal(n, HIT_FX[f][0], `${f}: ${HIT_FX[f][1]} — ${ONVOID_RULE}`);
  }
  for (const f of Object.keys(HIT_FX)) assert.ok(f in found, `${f}: no hitFx call any more — drop it from the list`);
});

const TAKE_RULE = 'docs/rules/sim.md 「무적·수면 대상에게 간 피해의 계산」 (a cancelled hit still runs the graphs before its cancel)';

test('a cancelled hit still runs what comes before the cancel: 泡泡 T1 / S2, 棘刺 T1\'s poison, 酒神 T1\'s addition', { skip: !hasGeneratedData() }, () => {
  const h = makeBattle({ seed: 3, autoFinish: false, timeLimit: 60,
    defs: { enemies: { enemy_dummy: enemyRec({ key: 'enemy_dummy', hp: 1e6, speed: 0, mass: 0, atk: 100 }) } },
    units: [
      { uid: 1, chessId: 'chess_char_2_08_b', elite: true, row: 9, col: 3, dir: 'RIGHT' },
      { uid: 2, diy: { slot: 5, charId: 'char_293_thorns', skillIndex: 0, uniEquipId: null }, elite: true, row: 10, col: 3, dir: 'RIGHT' },
      { uid: 3, chessId: 'chess_char_3_18_b', elite: true, row: 11, col: 3, dir: 'RIGHT' },
    ] });
  h.step();
  const bubble = h.unit(1), thorns = h.unit(2), vulpis = h.unit(3);
  const e = h.spawn('enemy_dummy', { pos: [9, 8] });
  h.b.addBuff(bubble, { key: 'test:evade', persist: true, mods: { dodgePhys: 1, dodgeArts: 1 } });
  h.b.dealDamage(e, bubble, { amount: 300, type: 'phys', isAttack: true });
  assert.ok(e.findBuff('bubble:spike'), `泡泡 T1: the attacker's ATK down on a dodged hit — ${TAKE_RULE}`);
  const t = h.spawn('enemy_dummy', { pos: [10, 8] });
  h.b.addBuff(t, { key: 'test:inv', duration: Infinity, flags: { invulnerable: true } });
  h.b.dealDamage(thorns, t, { amount: 300, type: 'phys', isAttack: true });
  assert.ok(t.buffs.some((b) => String(b.key).startsWith('thorns:poison')), `棘刺 T1: the poison on a 无敌 enemy — ${TAKE_RULE}`);
  assert.ok(evs(h, 'voidHit', t.id).at(-1)?.[8]?.some?.((m) => m[0] === 'thorns_t_1'), 'and its look on that cancelled hit');
  const v = h.spawn('enemy_dummy', { pos: [11, 8] });
  h.b.addBuff(v, { key: 'test:evade', persist: true, mods: { dodgePhys: 1, dodgeArts: 1 } });
  h.b.dealDamage(vulpis, v, { amount: 300, type: 'phys', isAttack: true });
  assert.ok(evs(h, 'dmg', v.id).some((x) => x[5] === vulpis.id && x[3] === 'arts'), `酒神 T1: the arts addition of a dodged hit lands — ${TAKE_RULE}`);
  const w = h.spawn('enemy_dummy', { pos: [11, 9] });
  h.b.addBuff(w, { key: 'test:inv', duration: Infinity, flags: { invulnerable: true } });
  h.b.dealDamage(vulpis, w, { amount: 300, type: 'phys', isAttack: true });
  assert.equal(evs(h, 'dmg', w.id).length + evs(h, 'voidHit', w.id).filter((x) => x[3] === 'arts').length, 0, '… not on a 无敌 one: cancelled with it');
  checkInvariants(h.b);
});

test('a cancelled hit still runs what comes before the cancel: 阿斯卡纶 T1\'s 死亡拘审 (ON_OUTPUT_DAMAGE), 霍尔海雅 CCR-Y\'s SP (ON_CALCULATE_DAMAGE)', { skip: !hasGeneratedData() }, () => {
  const h = makeBattle({ seed: 3, autoFinish: false, timeLimit: 60,
    defs: { enemies: {
      enemy_dummy: enemyRec({ key: 'enemy_dummy', hp: 1e6, speed: 0, mass: 0 }),
      enemy_elite: enemyRec({ key: 'enemy_elite', hp: 1e6, speed: 0, mass: 0, rank: 'ELITE' }),
    } },
    units: [
      { uid: 1, diy: { slot: 5, charId: 'char_4132_ascln', skillIndex: 0, uniEquipId: null }, elite: true, row: 9, col: 3, dir: 'RIGHT' },
      { uid: 2, diy: { slot: 5, charId: 'char_4027_heyak', skillIndex: 1, uniEquipId: 'uniequip_003_heyak' }, elite: true, row: 11, col: 3, dir: 'RIGHT' },
    ] });
  h.step();
  const ascln = h.unit(1), heyak = h.unit(2);
  const dread = `ascln:judg:${ascln.id}`;
  const d = h.spawn('enemy_dummy', { pos: [9, 8] });
  h.b.addBuff(d, { key: 'test:evade', persist: true, mods: { dodgePhys: 1, dodgeArts: 1 } });
  h.b.dealDamage(ascln, d, { amount: 300, type: 'phys', isAttack: true });
  assert.ok(d.findBuff(dread), `阿斯卡纶 T1: a dodged attack still judges — ${TAKE_RULE}`);
  const i = h.spawn('enemy_dummy', { pos: [9, 9] });
  h.b.addBuff(i, { key: 'test:inv', duration: Infinity, flags: { invulnerable: true } });
  h.b.dealDamage(ascln, i, { amount: 300, type: 'phys', isAttack: true });
  assert.ok(i.findBuff(dread), `阿斯卡纶 T1: so does one on a 无敌 enemy — ${TAKE_RULE}`);
  const el = h.spawn('enemy_elite', { pos: [11, 8] });
  h.b.addBuff(el, { key: 'test:inv', duration: Infinity, flags: { invulnerable: true } });
  const sp = heyak.skill.sp;
  h.b.dealDamage(heyak, el, { amount: 300, type: 'arts', isAttack: true });
  assert.ok(heyak.skill.sp > sp, `霍尔海雅 CCR-Y: an attack on a 无敌 elite still gives its SP — ${TAKE_RULE}`);
  checkInvariants(h.b);
});

test('a cancelled hit still runs what comes before the cancel: 逻各斯 CCR-Y\'s SP (ON_CALCULATE_DAMAGE), 斥罪 T2\'s strike back (InverseDamage, `_filterModifierCancelled` off)', { skip: !hasGeneratedData() }, () => {
  const h = makeBattle({ seed: 3, autoFinish: false, timeLimit: 60,
    defs: { enemies: {
      enemy_dummy: enemyRec({ key: 'enemy_dummy', hp: 1e6, speed: 0, mass: 0 }),
      enemy_elite: enemyRec({ key: 'enemy_elite', hp: 1e6, speed: 0, mass: 0, rank: 'ELITE' }),
    } },
    units: [
      { uid: 1, diy: { slot: 5, charId: 'char_4133_logos', skillIndex: 0, uniEquipId: 'uniequip_003_logos' }, elite: true, row: 9, col: 3, dir: 'RIGHT' },
      { uid: 2, diy: { slot: 5, charId: 'char_4065_judge', skillIndex: 0, uniEquipId: null }, elite: true, row: 11, col: 3, dir: 'RIGHT' },
    ] });
  h.step();
  const logos = h.unit(1), judge = h.unit(2);
  const el = h.spawn('enemy_elite', { pos: [9, 8] });
  h.b.addBuff(el, { key: 'test:inv', duration: Infinity, flags: { invulnerable: true } });
  const sp = logos.skill.sp;
  h.b.dealDamage(logos, el, { amount: 300, type: 'arts', isAttack: true });
  assert.ok(logos.skill.sp > sp, `逻各斯 CCR-Y: an attack on a 无敌 elite still gives its SP — ${TAKE_RULE}`);
  const foe = h.spawn('enemy_dummy', { pos: [11, 4] });
  h.b.addBuff(judge, { key: 'test:evade', persist: true, mods: { dodgePhys: 1, dodgeArts: 1 } });
  h.b.dealDamage(foe, judge, { amount: 300, type: 'phys', isAttack: true });
  assert.ok(evs(h, 'dmg', foe.id).some((x) => x[5] === judge.id), `斥罪 T2: a dodged hit still strikes back while she holds barrier — ${TAKE_RULE}`);
  checkInvariants(h.b);
});

test('a cancelled hit still runs what comes before the cancel: 深巡 T1\'s 侵蚀 (`_additiveActiveBuffs`), 乌尔比安 T2\'s heal (ON_TAKE_DAMAGE, no filter)', { skip: !hasGeneratedData() }, () => {
  const h = makeBattle({ seed: 3, autoFinish: false, timeLimit: 60,
    defs: { enemies: { enemy_dummy: enemyRec({ key: 'enemy_dummy', hp: 1e6, speed: 0, mass: 0, atk: 100 }) } },
    units: [
      { uid: 1, chessId: 'chess_char_1_04_b', elite: true, row: 9, col: 3, dir: 'RIGHT' },
      { uid: 2, chessId: 'chess_char_5_05_b', elite: true, row: 11, col: 3, dir: 'RIGHT' },
    ] });
  h.step();
  const udflow = h.unit(1), ulpia = h.unit(2);
  const d = h.spawn('enemy_dummy', { pos: [9, 8] });
  h.b.addBuff(d, { key: 'test:evade', persist: true, mods: { dodgePhys: 1, dodgeArts: 1 } });
  h.b.dealDamage(udflow, d, { amount: 300, type: 'phys', isAttack: true });
  assert.ok(d.findBuff(`udflow:dot:${udflow.id}`), `深巡 T1: a dodged attack still puts its 侵蚀 on — ${TAKE_RULE}`);
  const foe = h.spawn('enemy_dummy', { pos: [11, 8] });
  ulpia.hp = ulpia.s.maxHp * 0.8;
  h.b.addBuff(ulpia, { key: 'test:evade', persist: true, mods: { dodgePhys: 1, dodgeArts: 1 } });
  const hp = ulpia.hp;
  h.b.dealDamage(foe, ulpia, { amount: 300, type: 'phys', isAttack: true });
  assert.ok(ulpia.hp > hp, `乌尔比安 T2: a hit he dodged still heals him — ${TAKE_RULE}`);
  checkInvariants(h.b);
});
