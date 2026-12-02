// test/render/fx-module-equips.test.js — every module this server offers (any season's data/**/chess.json, backups.json)
// has its deploy effect in the extracted index's `equips` with the prefabs extracted (docs/rules/fx.md 「모듈 장비 배치
// 이펙트·선발 키트 순간 이펙트」). The index is written by `fx_extract.py --equips` and is not tracked: an operator or a
// season added after the last run draws no module effect (2.8.01's 引星棘刺 / 蕾缪安 and 规程's operators went without
// one). Skips without the extracted effects.

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), '../..');
const FX = path.join(ROOT, 'public/assets/local/fx');
const INDEX = path.join(FX, 'index.json');

/** Modules whose BattleUniEquipSetting has no `_effects` in either client: no deploy effect to draw. */
const NO_EFFECT = {
  uniequip_002_acfend: 'reserve operator (预备干员) module: no _effects in the client',
  uniequip_002_acguad: 'reserve operator (预备干员) module: no _effects in the client',
  uniequip_002_acmedc: 'reserve operator (预备干员) module: no _effects in the client',
  uniequip_002_acspec: 'reserve operator (预备干员) module: no _effects in the client',
  uniequip_002_acsupo: 'reserve operator (预备干员) module: no _effects in the client',
};

function offeredModules() {
  const files = ['chess.json', 'backups.json'].flatMap((n) => [
    path.join(ROOT, 'data', n),
    ...readdirSync(path.join(ROOT, 'data/seasons')).map((s) => path.join(ROOT, 'data/seasons', s, n)).filter(existsSync),
  ]);
  const out = new Set();
  for (const f of files) for (const m of readFileSync(f, 'utf8').matchAll(/"uniEquipId":\s*"(uniequip_[^"]+)"/g)) out.add(m[1]);
  return out;
}

test('every offered module has its deploy effect extracted (fx_extract.py --equips)', { skip: !existsSync(INDEX) && 'needs the extracted effects (public/assets/local/fx/index.json)' }, () => {
  const index = JSON.parse(readFileSync(INDEX, 'utf8'));
  const bundle = new Set(index.bundles?.uniequip ?? []);
  const offered = offeredModules();
  assert.ok(offered.has('uniequip_003_thorn2') && offered.has('uniequip_002_acfend'), 'the sweep reads the data');
  const bad = [];
  for (const id of [...offered].sort()) {
    const names = index.equips?.[id];
    if (id in NO_EFFECT) {
      if (names?.length) bad.push(`${id}: listed in NO_EFFECT but the index has ${names.join(', ')} — drop it from the list`);
      continue;
    }
    if (!names?.length) {
      bad.push(`${id}: no row in the index's equips`);
      continue;
    }
    for (const n of names) if (!bundle.has(n) || !existsSync(path.join(FX, 'uniequip', `${n}.json`))) bad.push(`${id}: ${n} not extracted`);
  }
  assert.ok(index.equips?.uniequip_003_thorn2?.includes('equipment_system_alchemist_buff_y'), 'a known module ran');
  assert.deepEqual(bad, [], 'modules this server offers without their deploy effect: re-run `fx_extract.py --equips` (EN, then CN for what '
    + 'EN lacks) after adding an operator or a season — docs/rules/fx.md 「모듈 장비 배치 이펙트·선발 키트 순간 이펙트」');
});
