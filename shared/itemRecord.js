// shared/itemRecord.js — what an items.json record says, read by the server and the page alike.

/**
 * The merge of a normal item: the identical copies it takes and the strengthened (进阶) item it gives; null for one that
 * never merges (data `mergeable`, tools/build-data.mjs: 寻呼模块, 信标, 拟态物质, 突变细胞, 人事部文档, 变形同构体, a 组合 part, a
 * 秘术, an item already strengthened). 盟约's table still lists a golden record for the first six; no merge reaches it.
 * @param {{ mergeable?: boolean, upgradeNum?: number, upgradeChessId?: string | null } | null | undefined} rec the fields of an items.json record this reads
 * @returns {{ need: number, into: string } | null}
 */
export const itemMerge = (rec) => (rec?.mergeable && rec.upgradeNum && rec.upgradeChessId ? { need: rec.upgradeNum, into: rec.upgradeChessId } : null);

/** The strengthened form a normal item really has, or null: what it merges into. The console offers only these. @param {Parameters<typeof itemMerge>[0]} rec */
export const strengthenedItemId = (rec) => itemMerge(rec)?.into ?? null;

/**
 * Whether an item is consumed on equip (data `kind` consume_on_equip*: it resolves at once and takes no slot).
 * @param {{ kind?: unknown } | null | undefined} rec
 */
export const consumedOnEquip = (rec) => typeof rec?.kind === 'string' && rec.kind.startsWith('consume_on_equip');
