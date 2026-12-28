// shared/itemRecord.js — what an items.json record says, read by the server and the page alike.

/**
 * The strengthened (进阶) form a normal item really has, or null. An item that never merges (upgradeNum 100: 寻呼模块,
 * 信标, 拟态物质, 突变细胞, 人事部文档, 变形同构体) has none: 盟约's table still lists a golden record for them with the same
 * text, 规程's dropped it; the merge never reaches it (PlayerState._itemMergeable's `n < 100`). The console offers only these.
 * @param {{ id?: string, isGolden?: boolean, upgradeNum?: number, upgradeChessId?: string, goldenId?: string } | null | undefined} rec the fields of an items.json record this reads
 * @returns {string|null}
 */
export function strengthenedItemId(rec) {
  if (!rec || rec.isGolden) return null;
  const n = rec.upgradeNum;
  if (typeof n === 'number' && Number.isInteger(n) && n >= 100) return null;
  const gid = rec.upgradeChessId || rec.goldenId;
  return gid && gid !== rec.id ? gid : null;
}

/**
 * Whether an item is consumed on equip (data `kind` consume_on_equip*: it resolves at once and takes no slot).
 * @param {{ kind?: unknown } | null | undefined} rec
 */
export const consumedOnEquip = (rec) => typeof rec?.kind === 'string' && rec.kind.startsWith('consume_on_equip');
