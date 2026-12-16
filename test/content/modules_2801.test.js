// test/content/modules_2801.test.js — the two elite modules the CN 2.8.01 tables added (docs/rules/diy.md 「쏜즈 더
// 로드스타·르무엔 새 모듈」): 蕾缪安 DEA-X `uniequip_003_lemuen` (特性 distance damage, 跨境追缉许可's own scale for her) and
// 引星棘刺 ALC-Y `uniequip_003_thorn2` (特性 alchemy-unit ATK × atk_up; stages 2 / 3: 视界's special unit doubling the ASPD
// effect on its tile and the 8 around it). Numbers from the loadout-resolved records (data/chess.json, 规程's chess.json).
// Run: node --test test/content/modules_2801.test.js

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { makeBattle, enemyRec, checkInvariants } from '../helpers/battleHarness.js';
import { getDefaultSource } from '../../server/sim/simdata.js';
import { hypot } from '../../server/sim/detmath.js';

const ds = getDefaultSource();
const LEM = 'chess_char_6_01_b';     // 蕾缪安, elite (盟约)
const THORN = 'chess_char_5_15_b';   // 引星棘刺, elite tier 5 (盟约): ALC-Y stage 1
const THORN_ACT3 = 'chess_char_6_01_b';   // 引星棘刺, elite tier 6 (规程): ALC-Y stage 3
const approx = (a, b, msg) => assert.ok(Math.abs(a - b) <= 1e-6 * Math.max(1, Math.abs(b)), `${msg}: ${a} ≈ ${b}`);
const done = (h) => { checkInvariants(h.b); assert.deepEqual(h.b.errors, []); };

/** 蕾缪安 (elite, `moduleId`) on (11,0) and 送葬人 on (9,1); a dummy enemy per entry of `foes` ([key, row, col, rank]). */
function lemField(moduleId, foes) {
  const enemies = Object.fromEntries(foes.map(([key, , , rank]) => [key, enemyRec({ key, rank: rank ?? 'NORMAL', hp: 1e9, speed: 0, atk: 0 })]));
  const h = makeBattle({
    defs: { enemies }, autoFinish: false, timeLimit: 60, flags: { dpInit: 99, dpPerSec: 0, dpMax: 999 },
    units: [{ uid: 1, chessId: LEM, row: 11, col: 0, dir: 'RIGHT', moduleId }, { uid: 2, chessId: 'chess_char_2_01_a', row: 9, col: 1, dir: 'RIGHT' }],
  });
  h.step();
  const es = foes.map(([key, r, c]) => h.spawn(key, { pos: [r, c] }));
  return { h, lem: h.unit(1), other: h.unit(2), es };
}
/** HP one direct attack hit of `amount` physical removes from `e` (DEF 0: the multipliers only). */
const hit = (h, src, e, amount = 1000) => { const hp = e.hp; h.b.dealDamage(src, e, { amount, type: 'phys', isAttack: true }); return hp - e.hp; };

test('蕾缪安 DEA-X uniequip_003_lemuen: every damage she deals × 1 + damage_scale × (distance − min_dist) / (max_dist − min_dist), clamped; none with DEA-Y or no module', () => {
  const tb = ds.getChess(LEM, { moduleId: 'uniequip_003_lemuen' }).traitBb;
  assert.deepEqual([tb.min_dist, tb.max_dist, tb.damage_scale], [1, 4.5, 0.15], 'the 2.8.01 table');
  const foes = [['near', 11, 1], ['mid', 11, 3], ['far', 10, 6], ['farther', 9, 9]];
  const { h, lem, es } = lemField('uniequip_003_lemuen', foes);
  const factors = es.map((e) => {
    const d = hypot(e.x - lem.x, e.y - lem.y);
    const want = 1 + tb.damage_scale * Math.max(0, Math.min(1, (d - tb.min_dist) / (tb.max_dist - tb.min_dist)));
    approx(hit(h, lem, e) / 1000, want, `${e.key} at ${d.toFixed(2)} tiles`);
    return want;
  });
  assert.ok(factors[0] === 1 && factors[3] === 1 + tb.damage_scale && factors[1] > 1 && factors[1] < factors[3], `near / between / capped: ${factors}`);
  // a skill's damage (the S3 shells, the S2 snipe) is her output too (ON_OUTPUT_DAMAGE)
  const hp = es[3].hp;
  h.b.dealDamage(lem, es[3], { amount: 1000, type: 'phys', isSkill: true, isSplash: true, tags: ['skill', 'bombard'] });
  approx(hp - es[3].hp, 1000 * (1 + tb.damage_scale), 'a splash skill hit');
  done(h);
  for (const moduleId of ['uniequip_002_lemuen', 'none']) {
    const f = lemField(moduleId, [['far', 9, 9]]);
    assert.equal(hit(f.h, f.lem, f.es[0]), 1000, `${moduleId}: no distance bonus`);
    done(f.h);
  }
});

test('蕾缪安 DEA-X: 跨境追缉许可 — a wanted enemy takes damage_scale from other Laterano operators and damage_scale + damage_scale_add from 蕾缪安; DEA-Y keeps one scale', () => {
  for (const moduleId of ['uniequip_003_lemuen', 'uniequip_002_lemuen']) {
    const t0 = ds.getChess(LEM, { moduleId }).talents.find((t) => t.index === 0 || t.name === '跨境追缉许可').bb;
    const add = moduleId === 'uniequip_003_lemuen' ? t0.damage_scale_add : 0;
    if (moduleId === 'uniequip_003_lemuen') assert.ok(t0.damage_scale_add > 0, 'the module talent adds damage_scale_add');
    else assert.equal(t0.damage_scale_add, undefined);
    // the elite stands one tile from her (no distance bonus); the plain twin never gets wanted
    const { h, lem, other, es: [elite, plain] } = lemField(moduleId, [['elite', 11, 1, 'ELITE'], ['plain', 12, 1]]);
    h.run(t0.interval + 1.5);
    assert.ok(elite.findBuff('lemuen:wanted') && !plain.findBuff('lemuen:wanted'), `${moduleId}: wanted after ${t0.interval} s`);
    approx(hit(h, lem, elite) / 1000, t0.damage_scale + add, `${moduleId}: 蕾缪安's own damage`);
    approx(hit(h, other, elite) / hit(h, other, plain), t0.damage_scale, `${moduleId}: 送葬人's damage`);
    // char_lemuen_range_aim ON_TAKE_DAMAGE tests only the source's Laterano tag: a talent / DoT damage (neither attack nor
    // skill) takes the scale too, 无来源 damage does not (docs/rules/diy.md 「쏜즈 더 로드스타·르무엔 새 모듈」)
    const raw = (e, d) => { const hp = e.hp; h.b.dealDamage(other, e, { amount: 1000, type: 'true', ...d }); return hp - e.hp; };
    approx(raw(elite, { tags: ['dot'] }) / raw(plain, { tags: ['dot'] }), t0.damage_scale, `${moduleId}: a DoT tick of 送葬人's`);
    assert.equal(raw(elite, { sourceless: true }), raw(plain, { sourceless: true }), `${moduleId}: 无来源 damage is not scaled`);
    done(h);
  }
});

test('引星棘刺 ALC-Y uniequip_003_thorn2 特性: her alchemy units work with ATK × atk_up (S2: atk_scale × 1.15 ATK per second); ALC-X does not', () => {
  for (const [moduleId, up] of [['uniequip_003_thorn2', 1.15], ['uniequip_002_thorn2', 1]]) {
    assert.equal(ds.getChess(THORN, { moduleId }).traitBb.atk_up, up === 1 ? undefined : up, 'the 2.8.01 table');
    const h = makeBattle({
      defs: { enemies: { e: enemyRec({ key: 'e', hp: 1e9, speed: 0, atk: 0 }) } }, autoFinish: false, timeLimit: 30, hooks: ['damaged'], captureNoisy: true,
      flags: { dpInit: 99, dpPerSec: 0, dpMax: 999 }, units: [{ uid: 1, chessId: THORN, row: 11, col: 2, dir: 'RIGHT', skillIndex: 1, moduleId }],
    });
    h.step();
    h.spawn('e', { pos: [11, 4] });
    const t = h.unit(1);
    t.skill.gainSp(999, 'test');
    assert.ok(t.skill.activate('manual'), t.skill.id);
    h.run(4);
    const ticks = h.hooksOf('damaged').filter((c) => c.source === t && (c.dmg?.tags || []).includes('alchemy'));
    assert.ok(ticks.length >= 2, `${moduleId}: the unit burns (${ticks.length})`);
    const scale = ds.getChess(THORN, { moduleId, skillIndex: 1 }).skill.bb.atk_scale;
    for (const c of ticks) approx(c.amount, t.s.atk * scale * up, `${moduleId}: a burn`);
    done(h);
  }
});

test('引星棘刺: each alchemy unit (S1 / S2 / S3) keeps the ATK cached as it was thrown (CacheAtkToBBBehaviour), × atk_up with ALC-Y — a later ATK buff of hers does not reach it', () => {
  for (const skillIndex of [0, 1, 2]) {
    const h = makeBattle({
      defs: { enemies: { e: enemyRec({ key: 'e', hp: 1e9, speed: 0, atk: 0 }) } }, autoFinish: false, timeLimit: 40, hooks: ['damaged'], captureNoisy: true,
      flags: { dpInit: 99, dpPerSec: 0, dpMax: 999 },
      units: [
        { uid: 1, chessId: THORN, row: 11, col: 2, dir: 'RIGHT', skillIndex, moduleId: 'uniequip_003_thorn2' },
        { uid: 2, chessId: 'chess_char_1_02_a', row: 11, col: 3 },
      ],
    });
    h.step();
    const t = h.unit(1), ally = h.unit(2);
    ally.hp = ally.s.maxHp * 0.2;   // S1 picks the lowest HP ratio
    h.spawn('e', { pos: [11, 3] });
    t.skill.gainSp(999, 'test');
    assert.ok(t.skill.activate('manual'), t.skill.id);
    for (let i = 0; i < 40 && !t.mem.zones?.length; i++) h.run(0.1);
    assert.equal(t.mem.zones?.length, 1, `${t.skill.id}: one unit thrown`);
    const thrown = t.s.atk * 1.15;
    const tBuff = h.b.time;
    h.b.addBuff(t, { key: 'test:atk', duration: 99, mods: { atkPct: 1 } });
    h.step();
    const later = t.s.atk * 1.15;   // what a unit thrown from now on caches (S2's second charge)
    assert.ok(later > thrown * 1.5, 'her ATK rose after the throw');
    h.run(5);
    const bb = t.def.skill.bb;
    if (skillIndex === 0) {
      const regen = ally.buffs.find((b) => b.source === t && b.mods?.hpRegen > 0);
      assert.ok(regen, 'S1: the regen buff');
      approx(regen.mods.hpRegen, thrown * bb.hp_recovery_per_sec_ratio, 'S1: 生命回复速度 from the cached ATK');
    } else {
      // S2 burns atk_scale × ATK; S3 its ramp atk_scale + k × atk_scale_per_interval, capped at max_atk_scale
      const scales = skillIndex === 1 ? [bb.atk_scale]
        : Array.from({ length: bb.max_stack_cnt + 1 }, (_, k) => Math.min(bb.max_atk_scale, bb.atk_scale + k * bb.atk_scale_per_interval));
      const from = (amount, atk) => scales.some((sc) => Math.abs(amount - atk * sc) <= 1e-6 * amount);
      const tag = skillIndex === 1 ? 'alchemy' : 'mySea';
      const ticks = h.hooksOf('damaged').filter((c) => c.source === t && (c.dmg?.tags || []).includes(tag) && c.t > tBuff);
      assert.ok(ticks.filter((c) => from(c.amount, thrown)).length >= 2, `${t.skill.id}: the unit thrown before the buff burns on with the cached ATK (${ticks.map((c) => c.amount)})`);
      for (const c of ticks) assert.ok(from(c.amount, thrown) || from(c.amount, later), `${t.skill.id}: ${c.amount} from a cached ATK`);
    }
    done(h);
  }
});

test('引星棘刺 ALC-Y stage 3 (规程): 视界 throws a special unit on the farthest tile ahead in her range as she deploys — the ASPD effect doubles on it and the 8 around once it reaches (0.5 s); stage 1 (盟约) and ALC-X throw none', () => {
  const allies = [[10, 1], [12, 1], [10, 2], [9, 1]];   // high ground (no straight road); the first three around (11,2)
  const run = (season, chessId, moduleId) => {
    const h = makeBattle({
      season, autoFinish: false, timeLimit: 30, flags: { dpInit: 99, dpPerSec: 0, dpMax: 999 },
      units: [{ uid: 1, chessId, row: 11, col: 0, dir: 'RIGHT', moduleId }, ...allies.map(([row, col], i) => ({ uid: 10 + i, chessId: 'chess_char_2_01_a', row, col }))],
    });
    const read = () => allies.map((_, i) => h.unit(10 + i).findBuff('thorn2:vision')?.mods?.aspd);
    h.step();
    h.run(0.4);
    const inFlight = read();
    const early = h.eventsOf('fx').filter((e) => e[1] === 'roadTiles').flatMap((e) => e[4].cells).map(([x, y]) => `${x},${y}`);
    h.run(0.6);
    const aspd = read();
    const fx = h.eventsOf('fx');
    const extra = fx.filter((e) => e[1] === 'thorn2Extra').map((e) => [e[2], e[3], e[4].id]);
    const cells = fx.filter((e) => e[1] === 'roadTiles').flatMap((e) => e[4].cells).map(([x, y]) => `${x},${y}`);
    done(h);
    const reach = fx.filter((e) => e[1] === 'thorn2Extra').map((e) => e[4].reach);
    return { aspd, inFlight, early, extra, cells, reach };
  };
  const act3 = run('act3autochess', THORN_ACT3, 'uniequip_003_thorn2');
  assert.deepEqual(act3.aspd, [20, 20, 20, 10], 'stage 3: +10, doubled around the unit on (11,2)');
  // [추정·CN] counted from its reach, not during its flight (docs/rules/diy.md 「쏜즈 더 로드스타·르무엔 새 모듈」)
  assert.deepEqual(act3.inFlight, [10, 10, 10, 10], 'stage 3: not doubled while the unit flies');
  // the record's `inTime` (projectile_chr_thorn2_e003_s1 `_onlyReachedInTime`, data shot.named — op_projectiles.py reads the
  // module part's thorn2_e_003_deploy): the fx carries it, the renderer flies the unit over it and waits for it
  assert.deepEqual(act3.reach, [0.5], 'the fx carries the reach time the renderer waits for');
  // the special unit drawn (render/fx/kitofficial.js 'thorn2Extra': projectile_chr_thorn2_e003_s*), once, to its tile; the
  // talent's tile effect (thorn2_buff, 'roadTiles') also on its tile and the 8 around it
  assert.deepEqual(act3.extra, [[2, 11, 1]], 'one thorn2Extra from her (uid 1) to (11,2): x = col, y = row');
  const around = [10, 11, 12].flatMap((r) => [1, 2, 3].map((c) => `${c},${r}`));
  assert.deepEqual(around.filter((k) => !act3.cells.includes(k)), [], 'roadTiles holds the 9 tiles around the unit');
  const late = act3.cells.slice(act3.early.length);
  assert.ok(late.every((k) => !act3.early.includes(k)) && new Set(late).size === late.length, 'the 9 tiles not already chosen, once each');
  assert.ok(!act3.early.includes('2,11'), 'the 9 tiles are drawn as the unit reaches, not as she deploys');
  for (const [season, chessId, moduleId, why] of [['act3autochess', THORN_ACT3, 'uniequip_002_thorn2', 'ALC-X'], [null, THORN, 'uniequip_003_thorn2', 'stage 1']]) {
    const r = run(season, chessId, moduleId);
    assert.deepEqual(r.aspd, [5, 5, 5, 5], `${why}: no special unit`);
    assert.deepEqual(r.extra, [], `${why}: none drawn`);
    // the straight-road tiles alone (one event; stage 3's own roads differ: its cnt is 5): the special unit's adds only tiles of the 9
    assert.equal(r.cells.length, r.early.length, `${why}: no second roadTiles`);
    const added = act3.cells.slice(act3.early.length);
    assert.ok(added.length > 0 && added.every((k) => around.includes(k)), `${why}: ${added}`);
  }
});

test('引星棘刺 ALC-Y stage 3 (规程): S3 “我的海疆”\'s area takes her reached special unit\'s tile as one more point (AddRangeTiles / m_extraAnchor); ALC-X does not', () => {
  const run = (moduleId) => {
    const h = makeBattle({
      season: 'act3autochess', autoFinish: false, timeLimit: 30, hooks: ['damaged'], captureNoisy: true, flags: { dpInit: 99, dpPerSec: 0, dpMax: 999 },
      defs: { enemies: { e: enemyRec({ key: 'e', hp: 1e9, speed: 0, atk: 0 }) } },
      // her (11,0) and 送葬人 (10,1) are the cast targets; with S3's range the special unit lands on (11,4) (x = col 4, y = row 11)
      units: [{ uid: 1, chessId: THORN_ACT3, row: 11, col: 0, dir: 'RIGHT', skillIndex: 2, moduleId }, { uid: 10, chessId: 'chess_char_2_01_a', row: 10, col: 1 }],
    });
    h.step();
    h.run(1);   // the special unit has reached its tile (its record's `inTime`)
    const t = h.unit(1);
    const foe = h.spawn('e', { pos: [10.8, 3] });   // inside the triangle (0,11)–(1,10)–(4,11), far from the line (0,11)–(1,10)
    t.skill.gainSp(999, 'test');
    assert.ok(t.skill.activate('manual'), t.skill.id);
    for (let i = 0; i < 40 && !t.mem.zones?.some((z) => z.type === 'sea'); i++) h.run(0.1);
    const pts = h.eventsOf('fx').filter((e) => e[1] === 'seaArea').map((e) => e[4].pts);
    const links = h.eventsOf('fx').filter((e) => e[1] === 'seaArea').map((e) => e[4].link ?? null);
    const extra = t.mem.thorn2Extra;
    h.run(2);
    const burns = h.hooksOf('damaged').filter((c) => c.source === t && c.target === foe && (c.dmg?.tags || []).includes('mySea')).length;
    done(h);
    return { pts, links, extra, burns };
  };
  // [추정·CN] one point (the current unit), at the strike, once it has reached (docs/rules/diy.md 「쏜즈 더 로드스타·르무엔 새 모듈」)
  const y = run('uniequip_003_thorn2');
  assert.deepEqual(y.extra, { x: 4, y: 11 }, 'ALC-Y: the special unit on the farthest tile ahead in her S3 range');
  assert.deepEqual(y.pts, [[[0, 11], [1, 10], [4, 11]]], 'ALC-Y: the area\'s hull runs through the special unit\'s tile');
  assert.ok(y.burns >= 1, `ALC-Y: an enemy inside the larger area burns (${y.burns})`);
  // linked (RegisterLink [추정·CN]): the renderer holds the special unit's reach effect until the area ends (kitofficial.js 'seaArea')
  assert.deepEqual(y.links, [[4, 11]], 'ALC-Y: the area names the special unit it is linked to');
  const x = run('uniequip_002_thorn2');
  assert.deepEqual(x.pts, [[[0, 11], [1, 10]]], 'ALC-X: the targets\' tiles only');
  assert.equal(x.burns, 0, 'ALC-X: that enemy is outside the area');
  assert.deepEqual(x.links, [null], 'ALC-X: no link');
});
