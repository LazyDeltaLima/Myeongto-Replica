// The bond popup of 助力 in a 临界 match (feat, shared/ruleset.js ASCENSION_DEPUT; docs/rules/sim.md 「임계 조력 2단계」):
// 盟约效果 adds the 临界 rule, 当前效果 its ASPD at the bond's layers (or what it waits for below 20); another bond and a
// match outside 临界 are unchanged. The battle side is test/match/ascension-deput.test.js.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
globalThis.fetch = async (url) => {
  const name = String(url).split('/').pop();
  try {
    const body = readFileSync(path.join(ROOT, 'data', name), 'utf8');
    return { ok: true, status: 200, json: async () => JSON.parse(body) };
  } catch {
    return { ok: false, status: 404, json: async () => ({}) };
  }
};
const { BondPopup } = await import('../../public/js/ui/bondStrip.js');
const { ascensionDeputLines } = await import('../../public/js/ui/bondInfo.js');
const { store } = await import('../../public/js/store.js');
const { data } = await import('../../public/js/data.js');
await data.loadAll('chess', 'bonds', 'assets', 'config');

function* walk(v) {
  if (Array.isArray(v)) { for (const x of v) yield* walk(x); return; }
  if (!v || typeof v !== 'object') return;
  yield v;
  if (typeof v.type === 'function' && !v.props?.children) return;
  yield* walk(v.props?.children);
}
const texts = (v) => [...walk(v)].map((n) => n.props?.text).filter((x) => typeof x === 'string');
const entry = (bondId, layers) => ({ bondId, count: 2, active: true, tier: 1, layers, thresholds: [2, 3] });
const popup = (bondId, layers, ascension) => {
  store.set({ match: { ...store.get().match, public: { ascension } } });
  return texts(BondPopup({ bondId, entry: entry(bondId, layers), priv: { board: [], hand: [] }, onClose() {} }));
};

test('ascensionDeputLines: the rule with its numbers; the ASPD at 20 layers and up, the threshold below', () => {
  const at40 = ascensionDeputLines('deputShip', 4, 40, '助力');
  assert.match(at40.rule, /^<临界>层数达到20层后，【助力】干员攻击或治疗时.*\+\(10\+0\.3×层数\).*持续5秒/);
  assert.match(at40.now, /攻击速度<@ba\.vup>\+22<\/>，持续5秒$/);
  assert.match(ascensionDeputLines('deputShip', 4, 19, '助力').now, /^<临界>层数达到20层后/);
  assert.equal(ascensionDeputLines('deputShip', null, 40, '助力'), null, 'no 临界 step');
  assert.equal(ascensionDeputLines('preciShip', 4, 40, '精准'), null, 'another bond');
});

test('BondPopup of 助力: the 临界 lines under 当前效果 and 盟约效果 in a 临界 match only', () => {
  const asc = popup('deputShip', 40, 3);
  assert.equal(asc.filter((s) => s.includes('<临界>')).length, 2, 'both sections');
  assert.ok(asc.some((s) => s.endsWith('攻击速度<@ba.vup>+22</>，持续5秒')), '当前效果 at 40 layers');
  assert.ok(asc.some((s) => s.includes('（再次触发时刷新）')), '盟约效果: the rule');
  assert.ok(popup('deputShip', 40, null).every((s) => !s.includes('<临界>')), 'outside 临界: the official text only');
  assert.ok(popup('preciShip', 40, 3).every((s) => !s.includes('<临界>')), 'another bond: unchanged');
  store.set({ match: { ...store.get().match, public: null } });
});
