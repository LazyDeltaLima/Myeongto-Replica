// test/content/diy_both_season_picks.test.js — 娜仁图亚, 澄闪, 死芒 and 伊芙利特 (2026-11-29): 自选 picks of both seasons, chess of
// neither — offered in 盟约 and 规程 at tiers 5 and 6, and every skill cast through the real match path of each season
// (seats[].diy → Match board → battleInput → BattleSpec → createBattleFromSpec, CONTRIBUTING §6). Their kits' own rules:
// test/content/op_{narant,gdglow,necras,ifrit}.test.js; docs/rules/diy.md 「선발 추가 나란투야·골든글로우·네크라스·이프리트」.
// Run: node --test test/content/diy_both_season_picks.test.js

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { hasGeneratedData } from '../../server/sim/simdata.js';
import { KITTED_CHARS, OPERATOR_KITS } from '../../server/sim/content/kits/index.js';
import { realPickMatch } from '../helpers/diyPickMatch.js';
import { ACT3_ON_BASE_FIELD } from '../helpers/seasonPieces.js';

const REAL = { skip: !hasGeneratedData() };
const load = (f) => JSON.parse(readFileSync(new URL(`../../data/${f}.json`, import.meta.url), 'utf8'));
const BASE = { chess: load('chess'), backups: load('backups') };
const ACT3 = { chess: load('seasons/act3autochess/chess'), backups: load('seasons/act3autochess/backups') };
const IDS = ['char_4138_narant', 'char_377_gdglow', 'char_450_necras', 'char_134_ifrit'];

test('offered as picks in 盟约 and 规程 (kitted, in both pools, the same forms), chess of neither season', () => {
  for (const id of IDS) {
    assert.ok(KITTED_CHARS.includes(id) && typeof OPERATOR_KITS[id] === 'function', `${id}: kitted`);
    for (const [name, d] of [['盟约', BASE], ['规程', ACT3]]) {
      assert.ok(d.backups.diy.ownedPool.includes(id), `${id}: a ${name} pick`);
      assert.ok(!Object.values(d.chess).some((c) => c.charId === id), `${id}: no ${name} chess`);
      assert.deepEqual(Object.keys(d.backups.units[id].forms), ['2/1/4/0', '2/60/7/1', '2/60/7/3'], `${id}: ${name} forms`);
    }
  }
});

test('every skill is cast on the real match path of both seasons, no handler error', REAL, async () => {
  for (const id of IDS) {
    for (let skillIndex = 0; skillIndex < 3; skillIndex++) {
      for (const [name, o] of [['盟约', {}], ['规程', { data: ACT3_ON_BASE_FIELD, season: 'act3autochess', band: 'band_amiya' }]]) {
        const label = `${id} S${skillIndex + 1} (${name})`;
        const { u, b, casts } = await realPickMatch(id, skillIndex, { ...o, slot: 'chess_char_6_diy1_b', secs: 120 });
        assert.equal(u.def.charId, id, label);
        assert.equal(u.skill.id, BASE.backups.units[id].forms['2/60/7/3'].skills[skillIndex].skillId, label);
        // (澄闪 S2: 70 SP over time, more than an m04 battle lasts — it charges)
        if (id === 'char_377_gdglow' && skillIndex === 1) assert.ok(u.skill.sp > 0 || casts >= 1, `${label}: charging`);
        else assert.ok(casts >= 1, `${label}: cast`);
        assert.equal(b.errors.length, 0, `${label}: ${JSON.stringify(b.errors[0])}`);
      }
    }
  }
});
