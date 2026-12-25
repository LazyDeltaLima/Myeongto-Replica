// test/helpers/seasonPieces.js — fielding a piece of 卫戍协议：规程 (shared/seasons.js `act3autochess`) in the kit tests:
// its record of data/seasons/act3autochess/chess.json with the skill asked for selected, and the real match path
// (test/seasons-act3.test.js).

import assert from 'node:assert/strict';
import { getData } from '../../server/data.js';
import { makeBattle, enemyRec, checkInvariants, castNow, spellNow } from './battleHarness.js';
import { legalTileFor, makeMatch } from '../match/harness.js';
import { composeUnitRecord, unitForm } from '../../shared/standIn.js';

const quiet = { warn() {}, error() {}, info() {} };
export const ACT3 = getData({ log: quiet, season: 'act3autochess' });
const BASE = getData({ log: quiet });

/**
 * The season's data on the default season's battlefield: the real match path of a piece test fields its pieces, bonds,
 * items and 特质 on the default season's modes, stages, waves, enemies and leaders, so a kit test does not depend on the
 * season's rooms (their mode ids are not the default season's) or on its new enemies' behaviour. The season's own stages,
 * waves and enemies are fought in test/seasons-act3-stages.test.js.
 */
export const ACT3_ON_BASE_FIELD = Object.freeze({
  ...ACT3,
  config: { ...ACT3.config, modes: BASE.config.modes },
  stages: BASE.stages, waves: BASE.waves, enemies: BASE.enemies, bosses: BASE.bosses, factions: BASE.factions,
});

/** The piece's record with its skill `i` selected (the tables will name one; a kit writes both); `pre_<codename>_a|b`: preTableRec. */
export function pieceRec(id, i = 1) {
  const pre = /^pre_(.+)_([ab])$/.exec(id);
  if (pre) return preTableRec(pre[1], { elite: pre[2] === 'b', skill: i });
  const rec = ACT3.chess[id];
  assert.ok(rec, id);
  return { ...rec, skill: rec.skills[i] };
}

/**
 * The piece of an operator the season's next update adds before its tables reach this server (tools/build-data.mjs
 * PRE_TABLE_PIECES → backups.json `units[charId]` with `preTable.tier`): its unit form at its tier's normal or elite status,
 * in the identity of a shop chess of that tier (price, upgrade) with no bond, as `pre_<codename>_a|b`; skill `skill`
 * selected, the elite's first module on. The tables replace it with the real chess record.
 * @param {string} code the charId without `char_<n>_` @param {{ elite?: boolean, skill?: number }} [o]
 */
export function preTableRec(code, { elite = false, skill = 1 } = {}) {
  const charId = Object.keys(ACT3.backups.units).find((k) => k.replace(/^char_\d+_/, '') === code);
  const unit = charId ? ACT3.backups.units[charId] : null;
  assert.ok(unit?.preTable, `${code}: no pre-table unit (tools/build-data.mjs PRE_TABLE_PIECES)`);
  const twin = Object.values(ACT3.chess).find((c) => c.chessType === 'PRESET' && !c.isDiy && !c.isHidden && !c.isGolden && c.tier === unit.preTable.tier);
  const like = elite ? ACT3.chess[twin.goldenId] : twin;
  const a = `pre_${code}_a`, b = `pre_${code}_b`;
  const identity = { ...like, chessId: elite ? b : a, baseId: a, goldenId: b, upgradeChessId: elite ? null : b, bonds: [], garrisonIds: [], backup: null };
  const form = unitForm(ACT3.backups, charId, like.status);
  const moduleId = form?.modules?.[0]?.uniEquipId ?? null;
  const rec = composeUnitRecord(identity, unit, form, { skillIndex: skill, moduleId, bonds: [] });
  assert.ok(rec?.skill, `${code}: skill ${skill}`);
  return rec;
}

const dummy = (key, o = {}) => enemyRec({ key, hp: 1e9, speed: 0, mass: 0, ...o });
export const ENEMIES = Object.freeze({
  enemy_dummy: dummy('enemy_dummy'), enemy_fly: dummy('enemy_fly', { motion: 'FLY' }), enemy_heavy: dummy('enemy_heavy', { mass: 3 }),
  enemy_light: dummy('enemy_light', { mass: 1 }), enemy_biter: dummy('enemy_biter', { atk: 400, range: 1.2, bat: 1 }),
  enemy_runner: dummy('enemy_runner', { speed: 1, hp: 1e6 }),
});

/**
 * A battle with the piece `id` as uid 1 at (10, 4) facing RIGHT, skill `skill`, plus `others` (harness units). `units`: more pieces of
 * this season: [{ uid, id, skill, row, col }].
 */
export function field(id, { skill = 1, row = 10, col = 4, dir, others = [], more = [], seed = 5, dp = 99, enemies = {}, hooks = [] } = {}) {
  const chess = { [id]: pieceRec(id, skill) };
  for (const m of more) chess[m.id] = pieceRec(m.id, m.skill ?? 1);
  const h = makeBattle({
    defs: { enemies: { ...ENEMIES, ...enemies }, chess, tokens: ACT3.tokens }, timeLimit: 900, autoFinish: false, seed,
    flags: { dpInit: dp, dpPerSec: 0, dpMax: 999 },
    hooks: ['damaged', 'heal', 'skillStart', 'skillEnd', 'statusApplied', 'death', 'kill', 'deploy', ...hooks], captureNoisy: true,
    units: [{ uid: 1, chessId: id, row, col, ...(dir ? { dir } : {}) }, ...more.map((m) => ({ uid: m.uid, chessId: m.id, row: m.row, col: m.col })), ...others],
  });
  h.step();
  for (const x of h.b.allyUnits) if (x.skill) spellNow(x.skill);   // (the skills the deployment casts: AppearSkill)
  return { h, u: h.unit(1) };
}

export function done(h) {
  checkInvariants(h.b);
  assert.equal(h.b.errors.length, 0, JSON.stringify(h.b.errors[0]));
}

/** The skill's SP full (a charge skill: one charge more). */
// (forced past an instant cast's hold — skills.js _spHeld drops an unforced gift there —, not past a running timed skill)
export const fill = (u) => u.skill.gainSp(u.skill.spCost + 1, 'test', false, { ignoreLock: !(u.skill.active && u.skill.isTimed) });

/** The skill as if its SP had filled, cast now. */
export function cast(u, reason = 'test') {
  fill(u);
  assert.ok(castNow(u.skill, reason), `cast ${u.skill.id}`);
}

/** Through a cast's begin clip (data `cast.begin`, server/sim/skills.js _beginCast): the skill has started when it returns. */
export function begun(h, u, max = 3) {
  h.runUntil(() => !u.skill._begin, max);
  assert.ok(!u.skill._begin, `${u.skill.id}: its begin clip is over`);
  spellNow(u.skill);
}

/** Real match path: a 规程 match buys, places and fights the piece (`id`) of that season's data (ACT3_ON_BASE_FIELD): no handler error. */
export async function realMatch(id, charId) {
  const { buildBattleSpec, createBattleFromSpec } = await import('../../server/sim/spec.js');
  const seats = [{ seat: 0, playerId: 'p_0', name: 'P0', isBot: false, connected: true }];
  const h = makeMatch({ mode: 'solo', difficulty: 'NORMAL', seats, seed: 5, data: ACT3_ON_BASE_FIELD, season: 'act3autochess' }).start();
  h.toPrep(3, { band: 'band_amiya' });
  const m = h.m, ps = h.ps('p_0');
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
  assert.equal(u.def.charId, charId);
  for (let i = 0; i < 1800; i++) b.step();
  assert.deepEqual(b.errors, [], 'no handler error');
  m.dispose?.();
  return u;
}

/**
 * The two forms of a 规程 piece seen as a 自选 kit test sees them, for a kit test ported from one (the upstream 自选 kits kept
 * as season kits): `formOf(elite)` = the record of the normal (`_a`) or the elite (`_b`) piece — the elite's stats, trait and
 * talents without a module (its `statsBase` / `traitBase` / `talentsBase`) —, `modOf(mod)` = one of the elite's module
 * choices (`modules`: attributes, trait override, talent changes at the season's stage), `unit({ uid, elite, mod, skill, row,
 * col })` = the harness unit (an elite without `mod` fields no module), `chess` = the two records for `defs.chess`.
 */
export function pieceForms(baseId) {
  const A = baseId, B = ACT3.chess[baseId]?.goldenId ?? baseId.replace(/_a$/, '_b');
  const ra = ACT3.chess[A], rb = ACT3.chess[B];
  assert.ok(ra && rb, baseId);
  const elite = { ...rb, stats: rb.statsBase ?? rb.stats, trait: rb.traitBase ?? rb.trait, talents: rb.talentsBase ?? rb.talents };
  return {
    A, B, chess: { [A]: ra, [B]: rb },
    formOf: (isElite) => (isElite ? elite : ra),
    modOf: (mod) => (mod ? (rb.modules ?? []).find((m) => m.uniEquipId === mod) ?? null : null),
    unit: ({ uid = 1, elite: e = false, mod = null, skill = 0, row = 10, col = 4, ...rest } = {}) => ({
      uid, chessId: e ? B : A, skillIndex: skill, ...(e ? { moduleId: mod ?? 'none' } : {}), row, col, ...rest,
    }),
  };
}
