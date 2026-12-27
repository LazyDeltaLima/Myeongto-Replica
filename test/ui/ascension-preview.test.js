// The enemy preview of a 临界 match says what the card in play did (docs/rules/ui.md 「임계 적 미리보기」, maintainer
// decisions 2026-12-24): the server's preview list (server/match/waves.js previewOf) marks the units a card added, the
// enemies it put in another's place and the enemies that carry a 赋予 card's effect; the pen lays the marks on its
// figures (render/pen.js penMarks), the 敌方情报 list and the enemy's detail card name the 赋予 card.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { makeMatch } from '../match/harness.js';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
globalThis.fetch = async (url) => {
  const name = String(url).split('?')[0].split('/').pop();
  try {
    const body = readFileSync(path.join(ROOT, 'data', name), 'utf8');
    return { ok: true, status: 200, json: async () => JSON.parse(body) };
  } catch {
    return { ok: false, status: 404, json: async () => ({}) };
  }
};
const { grantText, PenCardBand, PickArt, GradeMark } = await import('../../public/js/ui/ascensionPicks.js');
const { layoutPen, penMarks, penSignature, penEntries } = await import('../../public/js/render/pen.js');
const { groupEnemies } = await import('../../public/js/ui/gameLogic.js');
const { resolveDetail } = await import('../../public/js/ui/detailPanel.js');
const { enemyCard } = await import('../../shared/ascensionCards.js');
const { data } = await import('../../public/js/data.js');
await data.loadAll('bands', 'assets', 'enemies');

const ASC = { mode: 'solo', difficulty: 'ABYSS', ruleset: 'ascension', ascension: 1 };
const sum = (list, f) => list.reduce((s, e) => s + (f(e) || 0), 0);
const textOf = (v) => (v == null || v === false ? '' : typeof v !== 'object' ? String(v) : Array.isArray(v) ? v.map(textOf).join('') : textOf(v.props?.children));

/** The own preview of round 4's prep with `id` in play (null: no card), as m.private carries it. */
function previewWith(id) {
  const h = makeMatch({ seed: 7, ...ASC });
  h.start().toPrep(4);
  const ps = h.ps('p_0');
  ps.personalChoice = null;
  ps.enemyCards = id ? [{ id, round: 4 }] : [];
  ps.dirty();
  h.flushAll();
  return { h, ps, list: h.lastTo('p_0', 'm.private').nextEnemies };
}

test('the preview list of the real match marks what the card did; no card, no mark', () => {
  const plain = previewWith(null).list;
  assert.ok(plain.length > 0, 'round 4 has a wave');
  assert.ok(plain.every((e) => !('added' in e) && !('swapped' in e) && !('grant' in e)), 'no card: the entries are as they were');

  const count = previewWith('asc1_3_count').list;
  assert.equal(sum(count, (e) => e.count) - sum(plain, (e) => e.count), sum(count, (e) => e.added), '增援: the marked units are the ones added');
  assert.ok(sum(count, (e) => e.added) > 0);
  assert.ok(count.every((e) => !e.added || e.added === enemyCard('asc1_3_count').rule.add), 'one unit a group');

  const raid = previewWith('asc1_3_breadwinner_add').list;
  const raiders = raid.filter((e) => e.enemyKey === enemyCard('asc1_3_breadwinner_add').rule.enemy);
  assert.equal(sum(raiders, (e) => e.count), 1);
  assert.ok(raiders.every((e) => e.added === e.count), 'a 来袭 card\'s own units are all added');
  assert.ok(raid.every((e) => raiders.includes(e) || !e.added));

  const swap = previewWith('asc1_2_breadwinner_swap').list;
  const put = swap.filter((e) => e.swapped);
  assert.ok(put.length > 0 && put.every((e) => e.enemyKey === enemyCard('asc1_2_breadwinner_swap').rule.enemy), 'the swapped group is the card\'s enemy');

  const half = previewWith('asc1_2_elite_half');
  assert.ok(half.list.some((e) => e.swapped) && half.list.filter((e) => e.swapped).every((e) => e.enemyKey === half.h.m.wave.pick.elite),
    'the round\'s elite put in a normal group\'s place');

  const { list: grant, h, ps } = previewWith('asc1_1_defUp');
  assert.ok(grant.some((e) => e.grant === 'asc1_1_defUp') && grant.some((e) => !e.grant), 'the elite groups carry the card, the others not');
  // the same enemies as the battle's: the specs _normalOpts marks
  const marked = new Set(h.m._normalOpts(ps, { preview: true }).spawns.filter((s) => s.mods?.grant).map((s) => s.enemyKey));
  assert.deepEqual([...new Set(grant.filter((e) => e.grant).map((e) => e.enemyKey))].sort(), [...marked].sort());
});

test('the pen marks its figures: all of a granted or swapped group, the last of a group for the units added — also thinned', () => {
  const base = { gate: 'lower', t: 1, fly: false, elite: false, boss: false };
  const list = [
    { ...base, enemyKey: 'a', count: 4, added: 1 },
    { ...base, enemyKey: 'b', count: 2, t: 2, swapped: true },
    { ...base, enemyKey: 'c', count: 1, t: 3, elite: true, grant: 'asc1_1_defUp' },
    { ...base, enemyKey: 'd', count: 3, t: 4 },
  ];
  const marks = layoutPen(list).figures.map((f) => `${f.enemyKey}:${f.mark ?? '-'}`);
  assert.deepEqual(marks, ['a:-', 'a:-', 'a:-', 'a:add', 'b:swap', 'b:swap', 'c:grant', 'd:-', 'd:-', 'd:-']);
  assert.equal(layoutPen(list).figures.find((f) => f.enemyKey === 'c').grant, 'asc1_1_defUp');
  const [e] = penEntries([{ ...base, enemyKey: 'a', count: 100, added: 20 }]);
  assert.equal(penMarks(e, 50).filter((m) => m === 'add').length, 10, 'a thinned group keeps the share');
  assert.equal(penMarks({ ...e, added: 1 }, 50).filter((m) => m === 'add').length, 1, 'one at least');
  assert.notEqual(penSignature(list), penSignature(list.map((x) => ({ ...x, added: 0, swapped: false, grant: null }))), 'a card taken or gone redraws the pen');
});

test('the list and the detail card name the 赋予 card; the band names the card in play', () => {
  const rows = groupEnemies([
    { enemyKey: 'enemy_1042_frostd', count: 1, grant: 'asc1_1_defUp' }, { enemyKey: 'enemy_1042_frostd', count: 2, grant: 'asc1_1_defUp' },
    { enemyKey: 'enemy_1042_frostd', count: 1 },
  ], (k) => data.lookup('enemies', k));
  assert.deepEqual(rows.map((r) => [r.grant, r.count]).sort((a, b) => b[1] - a[1]), [['asc1_1_defUp', 3], [null, 1]]);
  const g = grantText('asc1_1_defUp');
  assert.equal(g.name, enemyCard('asc1_1_defUp').name);
  assert.match(g.text, /300/);
  assert.equal(grantText('asc1_3_count'), null, 'only a 赋予 card');
  assert.equal(grantText(undefined), null);
  assert.equal(resolveDetail({ kind: 'enemy', id: 'enemy_1042_frostd', grant: 'asc1_1_defUp' }, [], {}).grant, 'asc1_1_defUp');
  assert.equal(resolveDetail({ kind: 'unit', unit: { side: 'enemy', defId: 'enemy_1042_frostd', id: 5, grant: 'asc1_1_defUp' } }, [], {}).grant, 'asc1_1_defUp');
  assert.equal(resolveDetail({ kind: 'enemy', id: 'enemy_1042_frostd' }, [], {}).grant, null);
  const band = PenCardBand({ id: 'asc3_2_delay' });
  assert.equal(band.props['data-pick'], 'asc3_2_delay');
  assert.match(textOf(band), /10-13/);
  assert.ok(textOf(band).includes(enemyCard('asc3_2_delay').name));
  assert.equal(PenCardBand({ id: 'nope' }), null);
  assert.ok(PickArt && GradeMark);
});
