// test/match/custom-borrow-effects.test.js — a custom 规则 match setting a round's enemy effect only another season has
// (shared/seasonBorrow.js, the rounds' `enemies.rounds[r].fx`; maintainer request 2026-12-12: a 盟约 match may take 规程's
// ENEMY effects), on the real match path (harness → Match → buildBattleSpec → createBattleFromSpec): the settings ask for
// it, the match's data borrows its season's record, the round multipliers fold it as the own ones (a 补给线 of 规程 is a
// 补给线 share there too), the fit keeps it and the browser's data store merges the same record.
// docs/rules/ui.md 「규칙 모드 — 커스텀」 「적 강화 효과」.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, existsSync } from 'node:fs';
import { sanitizeCustom } from '../../shared/ruleset.js';
import { customBorrowIds, borrowKey, borrowPlan, fitCustomToSeason, borrowSeasons } from '../../shared/seasonBorrow.js';
import { GameData } from '../../server/match/gamedata.js';
import { borrowedData } from '../../server/match/borrow.js';
import { getData } from '../../server/data.js';
import { hasGeneratedData } from '../../server/sim/simdata.js';
import { buildBattleSpec, createBattleFromSpec } from '../../server/sim/spec.js';
import { createDataStore } from '../../public/js/data.js';
import { DATA, makeMatch } from './harness.js';

const ACT2_ID = 'act2autochess';
const ACT3_ID = 'act3autochess';
const QUIET = { warn() {}, error() {}, info() {}, log() {} };
const ACT3 = hasGeneratedData() ? getData({ log: QUIET, season: ACT3_ID }) : null;
const skip = !ACT3;
const custom = (c) => ({ preset: 'custom', custom: c });
const seasonFiles = (season) => (season === ACT3_ID ? ACT3 : DATA);
/** 攻坚装备XVII (规程 only): ATK ×1.1, HP ×1.2, attack speed +10; 补给线VI (规程 only): HP ×1.2, a 补给线 share */
const TAC = 'aceffect_enemy_8', SUP = 'aceffect_enemy_2_3';

test('the settings: the rounds\' effects are asked for; an own one borrows nothing', { skip }, () => {
  const c = sanitizeCustom({ enemies: { rounds: { 3: { fx: TAC }, 5: { fx: '' }, 6: { fx: TAC }, 7: { fx: 'aceffect_enemy_3', sp: 'shop' } } } });
  assert.deepEqual(customBorrowIds(c), { stages: [], types: [], bosses: [], effects: ['aceffect_enemy_3', TAC] });
  assert.equal(borrowKey(customBorrowIds(c)), `||fx:aceffect_enemy_3,${TAC}`);
  assert.equal(customBorrowIds(sanitizeCustom({ enemies: { rounds: { 5: { fx: '' } } } })), null, 'no effect: nothing asked');
  assert.ok(!Object.hasOwn(DATA.effects, TAC) && ACT3.effects[TAC]?.effectType === 'ENEMY', 'the case: 规程 has it, 盟约 does not');
  const plan = borrowPlan({ effects: DATA.effects }, [[ACT3_ID, ACT3]], customBorrowIds(c));
  assert.deepEqual(plan?.effects, [[TAC, ACT3_ID]], '盟约 borrows only the effect it lacks');
  assert.equal(borrowPlan({ effects: ACT3.effects }, [[ACT2_ID, DATA]], customBorrowIds(c)), null, '规程 owns both');
});

test('GameData: a borrowed effect folds into the round multipliers as an own one; without the borrow it is ignored', { skip }, () => {
  const c = sanitizeCustom({ enemies: { base: 'none', rounds: { 2: { fx: TAC }, 3: { fx: SUP } } } });
  const data = borrowedData(DATA, ACT2_ID, c);
  assert.equal(data.effects[TAC]?.borrowed, ACT3_ID);
  assert.equal(data.effects[SUP]?.borrowed, ACT3_ID);
  assert.equal(data.effects.aceffect_enemy_3, DATA.effects.aceffect_enemy_3, 'an own effect keeps the own record');
  const gd = new GameData(data, 'mode_multi_hard', c);
  assert.deepEqual(gd.enemyScale(1), { hpMul: 1, atkMul: 1, speedMul: 1 });
  assert.deepEqual(gd.enemyScale(2), { hpMul: 1.2, atkMul: 1.1, speedMul: 1, aspdAdd: 10 });
  const r3 = gd.enemyScale(3);
  assert.ok(Math.abs(r3.hpMul - 1.44) < 1e-9 && Math.abs((r3.supplyHpMul ?? 1) - 1.2) < 1e-9,
    `规程's 补给线VI is a 补给线 share in a 盟约 match (its list holds 盟约's 器物 and 规程's): ${JSON.stringify(r3)}`);
  const own = new GameData(DATA, 'mode_multi_hard', c);
  assert.deepEqual(own.enemyScale(2), { hpMul: 1, atkMul: 1, speedMul: 1 }, 'the season\'s data alone does not know it');
});

test('real match path (盟约 solo 险境): round 2\'s field spawns its enemies with the borrowed effect', { skip }, () => {
  const run = (rounds) => {
    const h = makeMatch({ mode: 'solo', difficulty: 'HARD', seed: 5, ruleset: custom({ enemies: { base: 'none', rounds } }) }).start();
    h.toPrep(2);
    const spec = buildBattleSpec({ battleId: 'cbe.normal', ...h.m._normalOpts(h.ps('p_0')) });
    const b = createBattleFromSpec(spec, undefined, { recordEvents: false, quiet: true });
    for (let i = 0; i < 30 * 40 && b.enemies.length < 3; i++) b.step();
    const seen = new Map();
    for (const e of b.units.filter((u) => u.side === 'enemy')) if (!seen.has(e.defId)) seen.set(e.defId, { base: { ...e.base } });
    const out = { seen, sc: h.m.gd.enemyScale(2), borrowed: h.m.data.effects?.[TAC]?.borrowed ?? null };
    h.m.dispose();
    return out;
  };
  const none = run({});
  const lent = run({ 2: { fx: TAC } });
  assert.equal(lent.borrowed, ACT3_ID, 'the match\'s data has 规程\'s record');
  assert.deepEqual(lent.sc, { hpMul: 1.2, atkMul: 1.1, speedMul: 1, aspdAdd: 10 });
  let compared = 0;
  for (const [key, o] of none.seen) {
    const x = lent.seen.get(key);
    if (!x) continue;
    compared++;
    assert.ok(Math.abs(x.base.maxHp - o.base.maxHp * 1.2) <= 1, `${key} hp`);
    assert.ok(Math.abs(x.base.atk - o.base.atk * 1.1) <= 1, `${key} atk`);
  }
  assert.ok(compared > 0, 'the same enemies on both fields');
});

test('fitCustomToSeason: a borrowed effect stays where another season lends it; an unknown one goes', { skip }, () => {
  const fit = (raw, season) => fitCustomToSeason(raw, seasonFiles(season), borrowSeasons(season).map((s) => [s, seasonFiles(s)]), { season });
  const raw = { enemies: { rounds: { 2: { fx: TAC }, 4: { fx: 'aceffect_enemy_99', sp: 'shop' } } } };
  const r2 = fit(raw, ACT2_ID);
  assert.deepEqual(r2.rules.enemies.rounds, { 2: { fx: TAC }, 4: { sp: 'shop' } });
  assert.equal(r2.dropped, 1);
  const r3 = fit(raw, ACT3_ID);
  assert.deepEqual(r3.rules.enemies.rounds, { 2: { fx: TAC }, 4: { sp: 'shop' } }, '规程 owns it');
});

test("browser data store: setBorrow reads the borrowed effect as the server's match does; lendable names one not borrowed", { skip }, async () => {
  const fileOf = (url) => {
    const m = /^\/data\/(?:s\/([^/]+)\/)?([a-z-]+\.json)$/.exec(url);
    if (!m) return null;
    const own = m[1] ? `data/seasons/${m[1]}/${m[2]}` : `data/${m[2]}`;
    const p = existsSync(own) ? own : `data/${m[2]}`;
    return existsSync(p) ? readFileSync(p, 'utf8') : null;
  };
  const fetch = async (url) => {
    const body = fileOf(String(url));
    return body == null ? { ok: false, status: 404 } : { ok: true, status: 200, json: async () => JSON.parse(body) };
  };
  const st = createDataStore({ fetch, retryDelays: [], timeoutMs: 0 });
  const c = sanitizeCustom({ enemies: { rounds: { 2: { fx: TAC } } } });
  await st.loadAll('effects');
  assert.equal(st.getRaw('effects')?.[TAC] ?? null, null, 'nothing borrowed yet');
  await st.setBorrow(customBorrowIds(c));
  assert.equal(st.getRaw('effects')?.[TAC]?.borrowed, ACT3_ID);
  assert.deepEqual(st.getRaw('effects')[TAC].buffs, borrowedData(DATA, ACT2_ID, c).effects[TAC].buffs, "the sim's record is the server's");
  assert.equal(st.lendable('effects', 'aceffect_enemy_9')?.effectId ?? null, 'aceffect_enemy_9', 'another season lends the name of one not borrowed');
});
