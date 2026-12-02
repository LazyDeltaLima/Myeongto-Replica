// A chess kit's `skill` spec is written for its own chess's default skill (kits/home-skills.js, generated from the default
// season's data/chess.json): another season fielding the operator under a chess with another default skill gives that
// skill the same spec, not the generic one (docs/rules/sim.md 「다른 시즌 기물의 키트 스킬」). 规程's 卡涅利安 defaults to S3,
// and her S2 ran the generic spec there — 束缚 on every attack, charged or not.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { makeBattle, enemyRec, seasonSource } from '../helpers/battleHarness.js';
import { skillSpecSource } from '../../server/sim/content/index.js';
import { KIT_HOME_SKILLS } from '../../server/sim/content/kits/index.js';
import { ACT3_ON_BASE_FIELD } from '../helpers/seasonPieces.js';
import { makeMatch, legalTileFor } from '../match/harness.js';

const RULE = 'docs/rules/sim.md 「다른 시즌 기물의 키트 스킬」';
const ACT3 = 'act3autochess';
/**
 * Skills whose spec kind differs for another cause than the kit's home skill (each says why).
 * @type {Readonly<Record<string, string>>}
 */
const OTHER_CAUSE = Object.freeze({
  // 规程 fields 妮芙 as chess_char_6_10_a, the id of 盟约's hidden tier-6 twin, whose kit (chess_char_6_10-nymph.js) writes
  // only her default S2; 盟约's visible chess_char_5_22_a kit writes S1 and S3 too. Same default skill in both: not a
  // home-skill case — which kit a same-id twin plays is the open maintainer's-notes line
  'char_4146_nymph skchr_nymph_1': 'same-id hidden twin kit',
  'char_4146_nymph skchr_nymph_3': 'same-id hidden twin kit',
});

/** The visible normal chess of a season's data source: charId → { chessId, skills: skill ids }. */
function visible(ds) {
  /** @type {Map<string, { chessId: string, n: number }>} */
  const out = new Map();
  for (const c of Object.values(ds.all?.chess ?? ds.raw?.chess ?? {})) {
    if (!c || c.isGolden || !c.visible || c.isDiy || c.isHidden || !Array.isArray(c.skills)) continue;
    out.set(c.charId, { chessId: c.chessId, n: c.skills.length });
  }
  return out;
}

test('every operator both seasons field gets the same kind of skill spec for each skill in both (kits/home-skills.js)', () => {
  const base = seasonSource(null), act3 = seasonSource(ACT3);
  const A = visible(base), B = visible(act3);
  assert.ok(A.size > 100 && B.size > 100, `both seasons' chess listed (${A.size}, ${B.size})`);
  const hand = (/** @type {string} */ s) => s === 'skills' || s === 'kit';
  const bad = [];
  let carnelianS2 = null;
  for (const [charId, a] of A) {
    const b = B.get(charId);
    if (!b) continue;
    for (let i = 0; i < a.n; i++) {
      const da = base.getChess(a.chessId, { skillIndex: i }), db = act3.getChess(b.chessId, { skillIndex: i });
      if (!da || !db || da.skill?.id !== db.skill?.id) continue;
      const sa = skillSpecSource(da), sb = skillSpecSource(db);
      if (hand(sa) !== hand(sb) && !OTHER_CAUSE[`${charId} ${da.skill.id}`]) bad.push(`${charId} ${da.skill.id}: ${sa} (${a.chessId}) vs ${sb} (${b.chessId})`);
      if (da.skill.id === 'skchr_billro_2') carnelianS2 = sb;
    }
  }
  assert.equal(carnelianS2, 'kit', `规程 卡涅利安 S2 (non-default there) runs her kit's spec (${RULE})`);
  assert.deepEqual(bad, [], `a kit's skill spec must follow the skill it is written for in every season (${RULE})`);
});

test('every chess kit file has its home skill in kits/home-skills.js (tools/build-data.mjs writeKitHomeSkills)', async () => {
  const { KIT_FILES, chessKitCode, HIDDEN_CHESS_KITS } = await import('../../server/sim/content/kits/index.js');
  const { KITS } = await import('../../server/sim/content/index.js');
  const keys = Object.keys(KITS).filter((k) => chessKitCode(k) != null);
  assert.ok(keys.length > 120 && KIT_FILES.length === 6, `${keys.length} chess kit keys`);
  const missing = keys.filter((k) => typeof KIT_HOME_SKILLS[k] !== 'string' && !HIDDEN_CHESS_KITS.includes(k) && k !== 'chess_char_1_15_a');
  assert.deepEqual(missing, [], `run node tools/build-data.mjs --offline (${RULE})`);
});

/** 卡涅利安's S2 casts in 规程 against a standing dummy: [{ charges stored, binds, sluggish }] per cast. */
function act3S2Casts() {
  const dummy = enemyRec({ key: 'enemy_dummy', hp: 1e9, speed: 0, atk: 0 });
  const id = 'chess_char_3_02_a';
  const h = makeBattle({ season: ACT3, defs: { enemies: { enemy_dummy: dummy } }, units: [{ chessId: id, row: 10, col: 4, skillIndex: 1 }], timeLimit: 300, seed: 3 });
  h.step();
  const u = h.unit(id), sk = u.skill;
  assert.equal(u.def.charId, 'char_426_billro');
  assert.equal(u.def.skill.id, 'skchr_billro_2');
  /** @type {{ charges: number, bind: number, sluggish: number }[]} */
  const casts = [];
  h.b.on('skillStart', (c) => { if (c.unit === u) casts.push({ charges: sk.castCharges, bind: 0, sluggish: 0 }); }, { owner: u });
  const apply = h.b.applyStatus.bind(h.b);
  h.b.applyStatus = (/** @type {any} */ e, /** @type {string} */ key, /** @type {any} */ o) => {
    const c = casts.at(-1);
    if (c && o?.source === u && (key === 'bind' || key === 'sluggish')) c[key]++;
    return apply(e, key, o);
  };
  h.spawn('enemy_dummy', { pos: [10, 5] });
  h.run(25);
  return { casts, u };
}

test('规程 卡涅利安 S2 with one charge stored: 停顿 only, no 束缚 — her kit\'s spec, not the generic one', () => {
  const { casts, u } = act3S2Casts();
  assert.ok(casts.length >= 1, 'she cast');
  assert.equal(casts[0].charges, 1, 'cast with one charge');
  assert.equal(u.kit?.skillSource, undefined, `the kit's own skill spec, not ${u.kit?.skillSource} (${RULE})`);
  assert.ok(casts[0].sluggish > 0, 'her attacks slow');
  assert.equal(casts[0].bind, 0, `no 束缚 without the charge (${RULE})`);
});

test('real match path: a 规程 卡涅利安 with S2 selected fields her kit\'s S2 spec (buildBattleSpec → createBattleFromSpec)', async () => {
  const { buildBattleSpec, createBattleFromSpec } = await import('../../server/sim/spec.js');
  const id = 'chess_char_3_02_a';
  const seats = [{ seat: 0, playerId: 'p_0', name: 'P0', isBot: false, connected: true }];
  const h = makeMatch({ mode: 'solo', difficulty: 'NORMAL', seats, seed: 5, data: ACT3_ON_BASE_FIELD, season: ACT3 }).start();
  h.toPrep(3, { band: 'band_amiya' });
  const m = h.m, ps = h.ps('p_0');
  assert.ok(ps.setLoadout({ [id]: { skill: 1 } }), 'S2 selected');
  for (const p of [...ps.board.values(), ...ps.hand.filter(Boolean)]) if (p.kind === 'chess') ps.returnCopies(p);
  ps.board.clear(); ps.hand.fill(null); ps.recompute();
  const piece = ps.acquireChess(id, { source: 'buy' });
  const [row, col] = legalTileFor(m, ps, id, new Set());
  assert.equal(m.handle('p_0', { t: 'g.move', uid: piece.uid, to: { area: 'board', row, col }, dir: 'RIGHT' }).ok, true);
  const spec = buildBattleSpec({ ...m._normalOpts(ps), battleId: 'n1', fieldId: 'n:p_0', kind: 'normal', content: m.battleContent });
  const b = createBattleFromSpec(JSON.parse(JSON.stringify(spec)), m.ds);
  let started = false;
  b.on('battleStart', () => { started = true; });
  while (!started && b.time < 10) b.step();
  const u = b.allyUnits.find((x) => x.kind === 'op' && x.defId === id);
  assert.ok(u, 'on the field');
  assert.equal(u.def.skill?.id, 'skchr_billro_2', 'her S2');
  assert.equal(u.kit?.skillSource, undefined, `her kit's own S2 spec, not ${u.kit?.skillSource} (${RULE})`);
  assert.equal(typeof u.kit?.skill?.castVariant, 'function', 'the S2 spec of chess_char_4_24-billro.js');
  assert.deepEqual(b.errors, []);
  m.dispose?.();
});
