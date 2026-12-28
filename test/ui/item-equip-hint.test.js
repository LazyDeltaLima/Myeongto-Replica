// The line under an equipment card's text (ui/detailPanel.js equipHint, both forms of the card): the slots of an operator,
// the operators that have more and the copies a merge takes are the season's own data, never numbers in the text.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const ROOT = new URL('../../', import.meta.url);
globalThis.fetch = async (url) => {
  try {
    const body = readFileSync(new URL(String(url).replace(/^.*?\/?data\//, 'data/').replace('data/s/', 'data/seasons/').replace(/\?.*$/, ''), ROOT), 'utf8');
    return { ok: true, status: 200, json: async () => JSON.parse(body) };
  } catch {
    return { ok: false, status: 404, json: async () => ({}) };
  }
};
const { equipHint, ChessDetail } = await import('../../public/js/ui/detailPanel.js');
const { data } = await import('../../public/js/data.js');

const FILES = ['config', 'chess', 'items', 'assets', 'garrisons', 'bonds', 'backups', 'effects'];
const HAMMER = 'chess_item_1_01_e_a'; // 维式重锤
const microOf = (v) => {
  if (Array.isArray(v)) return v.map(microOf).find(Boolean);
  if (!v || typeof v !== 'object') return undefined;
  return String(v.props?.micro || '').startsWith('EQUIP') ? v.props.micro : microOf(v.props?.children);
};

test('盟约: 2 slots, a merge of 2; an elite item has no merge', async () => {
  await data.loadAll(...FILES);
  assert.equal(equipHint(data.lookup('items', HAMMER)), '拖拽至干员身上进行配发（每名干员最多 2 件，配发后无法取下）；2 件相同装备自动合成进阶装备');
  assert.equal(equipHint(data.lookup('items', 'chess_item_1_01_e_b')), '拖拽至干员身上进行配发（每名干员最多 2 件，配发后无法取下）');
});

test('规程: the “暴躁铁皮” is named with its 4 / 6 slots, and a teammate\'s one counts them on its card', async () => {
  await data.setSeason('act3autochess');
  await data.loadAll(...FILES);
  assert.equal(equipHint(data.lookup('items', HAMMER)), '拖拽至干员身上进行配发（每名干员最多 2 件，“暴躁铁皮” 4 件、其精锐 6 件，配发后无法取下）；2 件相同装备自动合成进阶装备');
  const card = (id) => microOf(ChessDetail({ chess: data.lookup('chess', id), bonds: null, unitItems: [HAMMER], onSell() {} }));
  assert.equal(card('chess_char_5_22_a'), 'EQUIP 1/4');
  assert.equal(card('chess_char_5_22_b'), 'EQUIP 1/6');
  assert.equal(card('chess_char_1_01_a'), 'EQUIP 1/2');
});
