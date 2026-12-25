// test/content/kits_nocalc.test.js — the damage a kit deals for a buff whose node calculates without its source's
// ON_CALCULATE_DAMAGE (FixedValueDamage without `_triggerOnCalculateDamage`, DamageViaAttr, an InverseDamage with
// `_skipSourceEvent`) carries `noCalc` (docs/rules/sim.md 「주는 쪽의 계산 사건이 돌지 않는 피해」): the `hit` handlers that
// stand for that event (a 弩's roll, char_4166_varkis's talent …) skip it. Each case fields the operator beside three dummies
// that never die, casts the skill once, has a dummy strike it every second (the counters) and keeps the allies wounded (the
// heals), and reads the `hit` hook: the damage with the case's tags must have been dealt, every time with `noCalc`.

import { describe, test } from 'node:test';
import assert from 'node:assert/strict';

import { makeBattle, enemyRec } from '../helpers/battleHarness.js';
import { allSeasonData } from '../helpers/seasonPicks.js';

const SEASONS = allSeasonData();
const PICK_SLOT = 'chess_char_5_diy1_a';
const pick = (charId, skillIndex, uniEquipId = null) => ({ elite: !!uniEquipId, diy: { slot: PICK_SLOT, charId, skillIndex, uniEquipId } });
const TICKS_PER_S = 30, RUN_S = 25, CAST_AT = 3, POKE = 50, WOUNDED = 0.5;

/**
 * `name`: the kit file's codename and the part; `unit`: the harness entry (a chess id's elite form `_b` carries its module); `skill`: field the chess with another of its
 * own skills (no chess of this mode fields ines S1 or texas2 S1: the kit keeps them); `extra`: more units; `deals`:
 * the tag sets (with the damage type) of the damage that must carry `noCalc`, each with the buff template it stands for.
 */
const CASES = [
  { name: 'ascln T1', unit: pick('char_4132_ascln', 0), deals: [['arts', ['ascln:dread'], 'ascln_t_1[debuff]']] },
  { name: 'ayer module', season: 'act2autochess', unit: { chessId: 'chess_char_3_02_b' }, deals: [['arts', ['module', 'addition'], 'ayer_e_002_tr']] },
  { name: 'frostl module', season: 'act3autochess', unit: { chessId: 'chess_char_1_13_b' }, deals: [['arts', ['module', 'addition'], 'frostl_e_002_tr']] },
  { name: 'qiubai module, T1', season: 'act2autochess', unit: { chessId: 'chess_char_6_15_b' }, deals: [['arts', ['module', 'addition'], 'qiubai_e_002_tr'], ['arts', ['talent', 'addition'], 'qiubai_t_1[damage]']] },
  { name: 'svrash module', season: 'act2autochess', unit: { chessId: 'chess_char_4_22_b' }, deals: [['arts', ['module', 'addition'], 'svrash_e_002_tr']] },
  { name: 'thorns module, T1', unit: pick('char_293_thorns', 0, 'uniequip_002_thorns'), deals: [['arts', ['thorns:lorx'], 'thorns_e_002_tr'], ['arts', ['thorns:poison'], 'thorns_t_1']] },
  { name: 'whitew module', season: 'act2autochess', unit: { chessId: 'chess_char_2_16_b' }, deals: [['arts', ['module', 'addition'], 'whitew_e_002_tr']] },
  { name: 'bubble S2', season: 'act2autochess', unit: { chessId: 'chess_char_2_08_b' }, deals: [['phys', ['counter'], 'bubble_s_2']] },
  { name: 'etlchi T1', season: 'act2autochess', unit: { chessId: 'chess_char_5_06_b' }, deals: [['arts', ['talent', 'dot'], 'etlchi_t_1[magic_dot_core]']] },
  { name: 'haruka S2', unit: pick('char_4202_haruka', 1), deals: [['arts', ['haruka:s2'], 'haruka_s_2[damage]']] },
  { name: 'indigo S2', season: 'act2autochess', unit: { chessId: 'chess_char_1_17_b' }, deals: [['arts', ['dot'], 'indigo_s_2[damage]']] },
  { name: 'ines S1', season: 'act2autochess', unit: { chessId: 'chess_char_4_04_b' }, skill: '0', deals: [['arts', ['skill', 'dot'], 'ines_s_1[damage]']] },
  { name: 'lemuen S3', season: 'act2autochess', unit: { chessId: 'chess_char_6_01_b' }, deals: [['phys', ['bombard'], 'lemuen_s3_attack']] },
  { name: 'mlynar T2, S3', season: 'act2autochess', unit: { chessId: 'chess_char_5_19_b' }, deals: [['true', ['reflect'], 'mlynar_t_2[inverse]'], ['true', ['mlynarMark', 'addition'], 'mlynar_s_3[aura]']] },
  { name: 'phatm2 S2', unit: pick('char_1042_phatm2', 1), extra: [{ kind: 'token', tokenId: 'token_10054_phatm2_encdool', ownerUid: 1, row: 11, col: 6 }], deals: [['arts', ['phatm2:delirium'], 'phatm2_s_2[damage]']] },
  { name: 'texas2 S1', season: 'act2autochess', unit: { chessId: 'chess_char_4_16_b' }, skill: '0', deals: [['arts', ['skill', 'dot'], 'texas2_s_1[dot]']] },
  { name: 'tocka T2', unit: pick('char_4244_tocka', 0), deals: [['arts', ['dot', 'talent'], 'tocka_mx_a[t2_dot]']] },
  { name: 'udflow T1', season: 'act2autochess', unit: { chessId: 'chess_char_1_04_b' }, deals: [['arts', ['dot'], 'udflow_t_1']] },
  { name: 'veen T2', unit: pick('char_4226_veen', 0), deals: [['arts', ['veenWar'], 'veen_t_2[damage]']] },
];

/** The `hit` records of case `c`'s unit on the enemies: [type, tags, noCalc]. */
function run(c) {
  const season = c.season ?? 'act2autochess';
  const chess = SEASONS[season].chess;
  const id = c.unit.chessId;
  const defs = { enemies: { e_d: enemyRec({ key: 'e_d', hp: 1e9, speed: 0, mass: 0, def: 0, res: 0 }) }, ...(c.skill ? { chess: { [id]: { ...chess[id], skill: chess[id].skills[c.skill] } } } : null) };
  const h = makeBattle({ season, defs, timeLimit: 900, autoFinish: false, seed: 5, flags: { dpPerSec: 0, dpMax: 999 }, units: [{ uid: 1, row: 10, col: 5, ...c.unit }, ...(c.extra ?? []).map((x, i) => ({ uid: 2 + i, ...x }))] });
  h.step();
  const u = h.unit(1);
  for (const pos of [[10, 6], [10, 7], [9, 6]]) h.spawn('e_d', { pos });
  const seen = [];
  h.b.on('hit', (ev) => { if (ev.source === u && ev.target && ev.target.side === 'enemy') seen.push([ev.dmg.type, ev.dmg.tags, ev.dmg.noCalc]); }, { priority: 1e9 });
  let cast = false;
  for (let i = 0; i < RUN_S * TICKS_PER_S; i++) {
    h.step();
    if (h.b.time > CAST_AT && !cast && u.skill && !u.skill.active && u.alive) {
      u.skill.gainSp?.(999);
      try { u.skill.activate?.('test'); } catch { /* refused: tried again next step */ }
      cast = !!(u.skill.active || u.skill.activations);
    }
    if (i % TICKS_PER_S !== TICKS_PER_S / 2) continue;
    const e = h.b.enemies.find((x) => x.alive);
    if (!e || !u.alive) continue;
    h.b.dealDamage(e, u, { amount: POKE, type: 'phys', isAttack: true });
    for (const a of h.b.allyUnits) if (a.alive && a.hp > a.s.maxHp * WOUNDED) a.hp = a.s.maxHp * WOUNDED;
  }
  return seen;
}

describe('kit buff damage calculated without its source\'s ON_CALCULATE_DAMAGE carries noCalc', () => {
  for (const c of CASES) {
    test(c.name, () => {
      const seen = run(c);
      for (const [type, tags, template] of c.deals) {
        const mine = seen.filter(([t, ts]) => t === type && tags.every((x) => ts.includes(x)));
        assert.ok(mine.length > 0, `${c.name}: the run never dealt the ${type} damage tagged ${tags.join(' + ')} (${template}) — the case no longer reaches it`);
        const calc = mine.filter(([, , noCalc]) => !noCalc).length;
        assert.equal(calc, 0, `${c.name}: ${calc} of ${mine.length} ${template} damage instances lack noCalc — that node calculates without its source's `
          + 'ON_CALCULATE_DAMAGE, so a 弩 would roll on it (docs/rules/sim.md 「주는 쪽의 계산 사건이 돌지 않는 피해」)');
      }
    });
  }
});
