// The bond popup's relic row (feat, maintainer decision 2026-12-26; docs/rules/ui.md 「맹약 팝업의 유물 줄」): 临界's Max HP
// relics count as members of 坚守, the DEF ones of 助力 (docs/rules/sim.md 「임계의 유물」 「맹약 인원수」). The server's bond
// entry says how many (`relic`); the row names the relics the bond's player holds whose record names the bond
// (shared/ascensionRelics.js `bond` — the field the server's handler reads too), on the real match path: the relic is
// picked with g.choice, the entry and the held relics come from the match's views through ui/watchBonds.js popupView.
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
const { PickArt, bondRelics } = await import('../../public/js/ui/ascensionPicks.js');
const { popupView } = await import('../../public/js/ui/watchBonds.js');
const { data } = await import('../../public/js/data.js');
await data.loadAll('chess', 'bonds', 'assets', 'config');
const { ascensionRelic } = await import('../../shared/ascensionRelics.js');
const { DATA, makeMatch, give, legalTileFor, clearPieces } = await import('../match/harness.js');

const [DEVICE, KIT, MIRROR, HEMO] = ['a22', 'a21', 'a12', 'a20'].map((x) => `rogue_1_relic_${x}`); // 未知仪器, 急救药箱 (Max HP), 军团护心镜 (DEF), 难闻的止血剂 (Max HP without a member)
const WHY = 'docs/rules/ui.md 「맹약 팝업의 유물 줄」: ui/bondStrip.js BondPopup reads the entry\'s `relic` and the held relics\' `bond`';

function* walk(v) {
  if (Array.isArray(v)) { for (const x of v) yield* walk(x); return; }
  if (!v || typeof v !== 'object') return;
  yield v;
  yield* walk(v.props?.children);
}
const hasClass = (v, c) => typeof v?.props?.class === 'string' && v.props.class.split(/\s+/).includes(c);
const byClass = (v, c) => [...walk(v)].filter((x) => hasClass(x, c));
const textOf = (v) => {
  if (v == null || typeof v === 'boolean') return '';
  if (typeof v === 'string' || typeof v === 'number') return String(v);
  if (Array.isArray(v)) return v.map(textOf).join('');
  return textOf(v.props?.children);
};
const pics = (row) => [...walk(row)].filter((x) => x.type === PickArt).map((x) => [x.props.kind, x.props.id]);
const popup = (view, extra = {}) => BondPopup({ bondId: view.bondId, entry: view.entry, priv: view.priv, relics: view.relics, owner: view.name, onClose() {}, ...extra });

/** A 临界 match at round 4 (its picks, or after them the prep), `pid` with one 坚守 operator alone on the board and the relics taken. */
function held(relics, o = {}, pid = 'p_0') {
  const h = makeMatch({ difficulty: 'ABYSS', ruleset: 'ascension', ascension: 1, clientCombat: true, seed: 7, ...o }).start();
  assert.ok(h.drive(() => h.m.phase === 'ASCENSION_PICK' && h.m.round === 4, { picks: false }));
  const m = h.m, ps = h.ps(pid);
  clearPieces(ps, { temp: true, recompute: false });
  const op = DATA.bonds.steadShip.visibleMembers[0];
  give(m, ps, op, 'board', legalTileFor(m, ps, op));
  // the first relic through the pick itself (g.choice: the card, then the relic), the others as the pick's handler takes them
  Object.assign(ps, { lp: 400, bounties: [] });
  m.ascensionRelics = () => [ascensionRelic(relics[0])];
  assert.equal(m.handle(pid, { t: 'g.choice', idx: ascensionRelic(relics[0]).grade - 1, choiceId: ps.personalChoice.id }).ok, true);
  assert.equal(m.handle(pid, { t: 'g.choice', idx: 0, choiceId: ps.personalChoice.id }).ok, true);
  for (const id of relics.slice(1)) m.takeRelic(ps, ascensionRelic(id));
  h.drive(() => m.phase === 'PREP', { ready: false });
  return { h, m, ps };
}

test('bondRelics: the held relics whose record names the bond, in the order held', () => {
  assert.deepEqual(bondRelics([MIRROR, DEVICE, 'nope', HEMO, KIT], 'steadShip').map((r) => r.id), [DEVICE, KIT]);
  assert.deepEqual(bondRelics([MIRROR, DEVICE], 'deputShip').map((r) => r.id), [MIRROR]);
  assert.deepEqual(bondRelics([MIRROR, DEVICE], 'yanShip'), []);
  assert.deepEqual(bondRelics(null, 'steadShip'), []);
});

test('the own popup of 坚守: one row with the held relics\' pictures, 藏品 +n and their names; none in another bond\'s popup', () => {
  const { h, m, ps } = held([DEVICE, MIRROR, KIT], { mode: 'solo' });
  const view = popupView({ open: { id: 'steadShip' }, pub: m.publicView(), priv: ps.privateView(), myId: 'p_0' });
  assert.deepEqual([view.entry.count, view.entry.relic], [3, 2], 'the server\'s entry: 1 operator + 2 relics');
  const row = byClass(popup(view), 'bpop__relic');
  assert.equal(row.length, 1, WHY);
  assert.equal(row[0].type, 'div');
  assert.equal(row[0].props.role, 'note', 'not a button: nothing to tap');
  const notes = byClass(popup(view), 'bpop__hnote').filter((x) => x.props['data-relic']);
  assert.deepEqual(notes.map((x) => [x.props['data-relic'], textOf(x)]), [[2, '（含藏品 +2）']], 'the count in the head says the relics are in it, like 调和\'s');
  assert.equal(row[0].props['data-relic'], 2);
  assert.deepEqual(pics(row[0]), [['relic', DEVICE], ['relic', KIT]], 'the 坚守 relics only, not the DEF one');
  assert.equal(textOf(row[0]).replace(/\s+/g, ' ').trim(), '藏品 +2持有未知仪器、急救药箱：坚守激活人数 +2', WHY);
  // 助力: the DEF relic is held but the bond has no operator on the board — the server adds nothing, the popup shows no row
  const deput = popupView({ open: { id: 'deputShip' }, pub: m.publicView(), priv: ps.privateView(), myId: 'p_0' });
  assert.equal(byClass(BondPopup({ bondId: 'deputShip', entry: deput.entry, priv: deput.priv, relics: deput.relics, onClose() {} }), 'bpop__relic').length, 0,
    'the client does not re-derive the rule from the held relics');
  h.invariants(); m.dispose();
});

test('a teammate\'s popup reads their relics from m.public, not the viewer\'s', () => {
  const { m, ps } = held([KIT], { mode: 'coop', humans: 2 }, 'p_1');
  const me = m.players.get('p_0');
  const view = popupView({ open: { id: 'steadShip', ownerId: 'p_1' }, pub: m.publicView(), priv: me.privateView(), myId: 'p_0', field: m.prepFieldMeta(ps) });
  assert.equal(view.name, ps.name);
  assert.deepEqual(view.relics, [KIT]);
  assert.equal(view.entry.relic, 1);
  const row = byClass(popup(view), 'bpop__relic');
  assert.equal(row.length, 1, WHY);
  assert.deepEqual(pics(row[0]), [['relic', KIT]]);
  assert.match(textOf(row[0]), /藏品 \+1持有急救药箱：坚守激活人数 \+1/);
  m.dispose();
});

test('without the server\'s `relic` no row; with it but no known holder the row still says the +n; a 本局禁用 popup never shows it', () => {
  const plain = { bondId: 'steadShip', count: 2, active: true, tier: 1, layers: 0, thresholds: [2] };
  const priv = { board: [], hand: [], temp: [] };
  assert.equal(byClass(BondPopup({ bondId: 'steadShip', entry: plain, priv, relics: [DEVICE], onClose() {} }), 'bpop__relic').length, 0, 'the held relic alone adds nothing');
  const blind = byClass(BondPopup({ bondId: 'steadShip', entry: { ...plain, relic: 1 }, priv, relics: null, onClose() {} }), 'bpop__relic');
  assert.equal(blind.length, 1);
  assert.deepEqual(pics(blind[0]), []);
  assert.equal(textOf(blind[0]).replace(/\s+/g, ' ').trim(), '藏品 +1坚守激活人数 +1');
  assert.equal(byClass(BondPopup({ bondId: 'steadShip', entry: { ...plain, relic: 1 }, priv, relics: [DEVICE], onClose() {}, off: true }), 'bpop__relic').length, 0);
});
