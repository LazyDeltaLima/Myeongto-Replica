// test/ui/loadout.test.js — 干员调配 client logic (DESIGN §16): the loadout model (storage parsing, options, choices,
// sanitising a stale browser loadout so the server never refuses it, roster filters, display helpers), the server
// sync (room.loadout after welcome / edits, debounce, lock / rate handling, never on missing data) and the overlay's
// auto-close rule.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync, existsSync } from 'node:fs';
import { deflateRawSync } from 'node:zlib';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import { checkLoadout, loadoutOptions, loadoutDeviation, LOADOUT_DEFAULT_DEVIATIONS, MODULE_NONE } from '../../shared/protocol.js';
import { PHASE } from '../../shared/constants.js';
import {
  parseStored, toStored, chessOptions, effectiveChoice, setChoice, resetChoice, sanitizeEntries, rosterOf, filterRoster,
  changedCount, moduleBadge, attrRows, skillTags, skillLabel, selectedSkill, selectedModule, recordsOf,
  exportPayload, serializeExport, parseImport, LOADOUT_EXPORT_KIND, LOADOUT_VERSION, LOADOUT_IMPORT_MAX_BYTES,
  encodeLoadoutCode, expandLoadoutCode, MODULES_PENDING_KIT,
} from '../../public/js/ui/loadoutModel.js';
import { installLoadoutSync, flushLoadoutSync, SYNC_DEBOUNCE_MS, RETRY_MS, applyLoadoutEntries, setEntries, loadoutStore, openLoadout, closeLoadout } from '../../public/js/ui/loadoutSync.js';
import { createStore } from '../../public/js/store.js';
import { shouldAutoClose } from '../../public/js/screens/loadout.js';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const CHESS = JSON.parse(readFileSync(path.join(ROOT, 'data/chess.json'), 'utf8'));
const BONDS = JSON.parse(readFileSync(path.join(ROOT, 'data/bonds.json'), 'utf8'));
const get = (id) => (Object.hasOwn(CHESS, id) ? CHESS[id] : null);
const getBond = (id) => (Object.hasOwn(BONDS, id) ? BONDS[id] : null);
const INSIDE = 'chess_char_1_01_a';
const SWIRE = 'chess_char_3_04_a';
const { base: IB, golden: IG } = recordsOf(INSIDE, get);
const { base: SB, golden: SG } = recordsOf(SWIRE, get);
const SWIRE_ALT = SG.modules.find((m) => !m.isDefault).uniEquipId;

test('parseStored: tolerant of junk, keeps structurally valid entries; toStored round trip', () => {
  assert.deepEqual(parseStored(null), {});
  assert.deepEqual(parseStored('x'), {});
  assert.deepEqual(parseStored({ v: 1, entries: { [INSIDE]: { skill: 0, module: 'none', junk: 1 }, 'bad id': { skill: 1 }, [SWIRE]: { skill: -1 } } }),
    { [INSIDE]: { skill: 0, module: 'none' } });
  assert.deepEqual(parseStored({ [INSIDE]: { skill: 1 } }), { [INSIDE]: { skill: 1 } }, 'bare map (older build)');
  const e = { [INSIDE]: { skill: 0 } };
  assert.deepEqual(parseStored(JSON.parse(JSON.stringify(toStored(e)))), e);
});

test('exportPayload / serializeExport: versioned envelope, entries copied; parseImport round trip', () => {
  const entries = { [INSIDE]: { skill: 0 }, [SWIRE]: { module: SWIRE_ALT } };
  const p = exportPayload(entries, { now: Date.UTC(2026, 9, 3, 4, 5, 6) });
  assert.deepEqual(Object.keys(p).sort(), ['count', 'entries', 'exportedAt', 'kind', 'ops', 'skins', 'v'],
    'exactly the envelope (0.2.2: + the 潜能 / 练度 ops; + the skin choice), no unused field');
  assert.deepEqual(p.ops, {}, 'no settings: an empty map (an import then resets the settings to the defaults)');
  assert.deepEqual(p.skins, {}, 'no skin chosen: an empty map (an import then puts every operator back in its default skin)');
  assert.equal(p.kind, LOADOUT_EXPORT_KIND);
  assert.equal(p.v, LOADOUT_VERSION);
  assert.equal(p.count, 2);
  assert.equal(p.exportedAt, '2026-10-03T04:05:06.000Z');
  assert.deepEqual(p.entries, entries);
  assert.notEqual(p.entries, entries, 'a copy — later edits must not mutate an already-built payload');
  assert.notEqual(p.entries[INSIDE], entries[INSIDE]);
  assert.equal(exportPayload(null).count, 0);

  const back = parseImport(serializeExport(entries, { now: 0 }));
  assert.equal(back.ok, true);
  assert.deepEqual(back.entries, entries);
});

test('parseImport: accepts the envelope, the stored form, a bare map and text; refuses junk, newer data and hostile keys', () => {
  const entries = { [INSIDE]: { skill: 0 } };
  assert.deepEqual(parseImport(exportPayload(entries)).entries, entries, 'envelope');
  assert.deepEqual(parseImport(toStored(entries)).entries, entries, 'stored { v, entries }');
  assert.deepEqual(parseImport(entries).entries, entries, 'bare map (hand-written / older build)');
  assert.deepEqual(parseImport(JSON.stringify(exportPayload(entries))).entries, entries, 'serialised text');
  assert.deepEqual(parseImport(`\n  ${JSON.stringify(entries)}  \n`).entries, entries, 'padded text');

  for (const junk of ['', '   ', 'not a payload', '{', 42, null, undefined, [], true]) {
    assert.equal(parseImport(junk).ok, false, `${JSON.stringify(junk)} is refused`);
  }
  const newer = parseImport({ v: LOADOUT_VERSION + 1, entries });
  assert.equal(newer.ok, false, 'a NEWER payload is refused, never mis-read');
  assert.match(newer.error, /请先更新游戏/, 'the player is told to update the game');
  assert.equal(parseImport({ kind: 'some.other.tool', entries }).ok, false, "another tool's payload");
  assert.equal(parseImport({ v: LOADOUT_VERSION, entries: {} }).ok, false, 'nothing to import');
  assert.equal(parseImport({ v: LOADOUT_VERSION, entries: { 'bad id': { skill: 0 } } }).ok, false, 'no structurally valid entry');
  assert.equal(parseImport('x'.repeat(LOADOUT_IMPORT_MAX_BYTES + 1)).ok, false, 'an oversized payload is refused before parsing');

  // hostile keys: JSON.parse keeps `__proto__` as an own key, and assigning it would rewrite an object's prototype
  const hostile = JSON.parse(`{"entries":{"__proto__":{"skill":0},"constructor":{"skill":0},"prototype":{"skill":0},"${INSIDE}":{"skill":0}}}`);
  assert.deepEqual(Object.keys(hostile.entries), ['__proto__', 'constructor', 'prototype', INSIDE], 'fixture: parsed as own keys');
  const safe = parseImport(hostile);
  assert.deepEqual(safe.entries, { [INSIDE]: { skill: 0 } }, 'only the real chess survives');
  assert.equal(Object.getPrototypeOf(safe.entries), Object.prototype, 'the entry map keeps a clean prototype');
  assert.equal({}.skill, undefined, 'Object.prototype was not polluted');
});

test('the one-line code: entries, settings and skins round trip; wrapped, uncompressed and JSON payloads import; broken codes are refused', async () => {
  const SKADI = 'char_1012_skadi2';
  const entries = { [INSIDE]: { skill: 0 }, [SWIRE]: { module: SWIRE_ALT } };
  const ops = { [SKADI]: { potential: 2, cultivate: 1 } };
  const skins = { [SKADI]: `${SKADI}@boc#4`, 'chess_char_1_01_a': 'x', char_2_x: 'bad id!' };
  const code = await encodeLoadoutCode(entries, { ops, skins });
  assert.match(code, new RegExp(`^SPL${LOADOUT_VERSION}\\.[A-Za-z0-9_-]+$`), 'one line of URL-safe characters, compressed');
  assert.ok(code.length < JSON.stringify(exportPayload(entries, { ops, skins })).length, `shorter than the compact JSON (${code.length})`);
  const back = parseImport(await expandLoadoutCode(code));
  assert.equal(back.ok, true);
  assert.deepEqual(back.entries, entries);
  assert.deepEqual(back.ops, ops);
  assert.deepEqual(back.skins, { [SKADI]: `${SKADI}@boc#4` }, 'the skin choice travels, keyed by charId; junk pairs dropped');
  // a chat app wraps a long line: spaces and line breaks inside a code are ignored
  const wrapped = `  ${code.slice(0, 17)}\n ${code.slice(17, 40)}\r\n${code.slice(40)}  `;
  assert.deepEqual(parseImport(await expandLoadoutCode(wrapped)).skins, back.skins, 'a wrapped code');
  // a browser without CompressionStream writes the uncompressed form, which every browser reads
  const CS = globalThis.CompressionStream;
  globalThis.CompressionStream = undefined;
  let plain;
  try { plain = await encodeLoadoutCode(entries, { ops, skins }); } finally { globalThis.CompressionStream = CS; }
  assert.match(plain, new RegExp(`^SPL${LOADOUT_VERSION}j\\.`));
  assert.deepEqual(parseImport(await expandLoadoutCode(plain)).entries, entries, 'the uncompressed code');
  // the file (下载文件) and an older export stay JSON and still import; one without skins leaves the choice alone
  const file = serializeExport(entries, { ops, skins });
  assert.equal(await expandLoadoutCode(file), file, 'JSON passes through untouched');
  assert.deepEqual(parseImport(await expandLoadoutCode(file)).skins, back.skins, 'the JSON file carries the skins too');
  const older = parseImport(await expandLoadoutCode(JSON.stringify({ kind: LOADOUT_EXPORT_KIND, v: 1, entries, ops })));
  assert.equal(older.ok, true);
  assert.equal('skins' in older, false, 'an export made before skins: no `skins` (the current choice stays)');
  // skins alone are something to import
  const only = parseImport({ v: LOADOUT_VERSION, entries: {}, ops: {}, skins: { [SKADI]: `${SKADI}@boc#4` } });
  assert.equal(only.ok, true, 'a payload of skins only imports');
  assert.equal(parseImport({ v: LOADOUT_VERSION, entries: {}, skins: { 'not a charId': 'x' } }).ok, false, 'no valid pair: nothing to import');
  // broken codes are refused with parseImport's usual message, never mis-read
  const b64 = (buf) => Buffer.from(buf).toString('base64url');
  const bomb = `SPL${LOADOUT_VERSION}.${b64(deflateRawSync(Buffer.alloc(LOADOUT_IMPORT_MAX_BYTES * 4, 32)))}`;
  assert.ok(bomb.length < 4096, 'fixture: a short code that inflates past the import limit');
  for (const [bad, why] of [[code.slice(0, -8), 'cut short'], [`SPL${LOADOUT_VERSION}.`, 'empty'], [`SPL${LOADOUT_VERSION}.ab*cd`, 'not base64url'],
    [`SPL${LOADOUT_VERSION}j.AAAA`, 'not JSON inside'], [bomb, 'inflates past LOADOUT_IMPORT_MAX_BYTES']]) {
    const r = parseImport(await expandLoadoutCode(bad));
    assert.equal(r.ok, false, `${why}: refused`);
  }
  const newer = parseImport(await expandLoadoutCode(`SPL${LOADOUT_VERSION + 1}.${b64(deflateRawSync(JSON.stringify({ v: LOADOUT_VERSION + 1, entries })))}`));
  assert.equal(newer.ok, false, 'a code of a newer version is refused like a newer file');
  assert.match(newer.error, /请先更新游戏/);
});

test('applyLoadoutEntries: sanitises against the loaded data and reports what was dropped', () => {
  const before = loadoutStore.get().entries;
  try {
    const res = applyLoadoutEntries({ [INSIDE]: { skill: 0 }, chess_nope_999: { skill: 0 } }, get);
    assert.deepEqual(res, { applied: 1, dropped: 1 }, 'the unknown chess is dropped, the real one applied');
    assert.deepEqual(loadoutStore.get().entries, { [INSIDE]: { skill: 0 } }, 'the store got the sanitised entries');
  } finally {
    setEntries(before);
  }
});

test('applyLoadoutEntries: an import that keeps nothing changes nothing (review: it used to wipe the loadout)', () => {
  setEntries({ [INSIDE]: { skill: 0 } });
  const before = loadoutStore.get().entries;
  try {
    assert.deepEqual(applyLoadoutEntries({ chess_nope_999: { skill: 0 } }, get), { applied: 0, dropped: 1 }, 'every chess unknown');
    assert.equal(loadoutStore.get().entries, before, 'the current loadout is untouched (not even replaced by an equal one)');
    const def = IB.skills.find((s) => s.isDefault).index;
    assert.deepEqual(applyLoadoutEntries({ [INSIDE]: { skill: def } }, get), { applied: 0, dropped: 1 }, 'every choice already the default');
    assert.equal(loadoutStore.get().entries, before, 'still untouched');
  } finally {
    setEntries(before);
  }
});

test('options: skill records at Lv4 (normal) and Lv7 (elite); modules + 不装备 with defaults flagged', () => {
  const o = chessOptions(IB, IG);
  assert.deepEqual(o.skillOptions.map((s) => s.index), [0, 1]);
  assert.equal(o.skillOptions.find((s) => s.isDefault).index, 1);
  for (const s of o.skillOptions) {
    assert.equal(s.normal.level, IB.status.skillLevel, 'normal record at the normal skill level');
    assert.equal(s.elite.level, IG.status.skillLevel, 'elite record at the elite skill level');
    assert.equal(s.normal.skillId, s.elite.skillId);
  }
  assert.deepEqual(o.moduleOptions.map((m) => m.id), ['uniequip_002_inside', MODULE_NONE]);
  assert.ok(o.moduleOptions[0].isDefault && o.moduleOptions[0].rec.typeName === 'MAR-X');
  assert.equal(o.moduleOptions[1].rec, null);
  const s = chessOptions(SB, SG);
  assert.equal(s.moduleOptions.length, SG.modules.length + 1);
});

test('choices: set / reset keep only non-default entries; effectiveChoice falls back to defaults', () => {
  let e = {};
  assert.deepEqual(effectiveChoice(e, IB, IG), { skill: 1, module: 'uniequip_002_inside', changed: false });
  e = setChoice(e, IB, IG, { skill: 0 });
  assert.deepEqual(e, { [INSIDE]: { skill: 0 } });
  e = setChoice(e, IB, IG, { module: MODULE_NONE });
  assert.deepEqual(e, { [INSIDE]: { skill: 0, module: MODULE_NONE } });
  assert.deepEqual(effectiveChoice(e, IB, IG), { skill: 0, module: MODULE_NONE, changed: true });
  e = setChoice(e, IB, IG, { skill: 1, module: 'uniequip_002_inside' });
  assert.deepEqual(e, {}, 'back to the defaults ⇒ no entry');
  e = setChoice(e, IB, IG, { skill: 5 }); // not selectable: ignored
  assert.deepEqual(e, {});
  e = setChoice(setChoice({}, SB, SG, { module: SWIRE_ALT }), IB, IG, { skill: 0 });
  assert.equal(changedCount(e, get), 2);
  e = resetChoice(e, SWIRE);
  assert.deepEqual(e, { [INSIDE]: { skill: 0 } });
  // stale entries resolve to the defaults
  assert.deepEqual(effectiveChoice({ [INSIDE]: { skill: 9, module: 'gone' } }, IB, IG), { skill: 1, module: 'uniequip_002_inside', changed: false });
});

test('MODULES_PENDING_KIT: the screens neither offer nor send a module its kit does not read yet; the server still accepts it', () => {
  const kits = path.join(ROOT, 'server/sim/content/kits/ops');
  const kitText = readdirSync(kits).map((f) => readFileSync(path.join(kits, f), 'utf8')).join('\n');
  for (const id of MODULES_PENDING_KIT) {
    assert.ok(!kitText.includes(id), `a kit now reads ${id}: delete it from MODULES_PENDING_KIT (public/js/ui/loadoutModel.js; docs/rules/ui.md 「아직 키트가 읽지 않는 모듈」)`);
  }
  let seen = 0;
  for (const file of ['data/chess.json', 'data/seasons/act3autochess/chess.json']) {
    const chess = JSON.parse(readFileSync(path.join(ROOT, file), 'utf8'));
    const getS = (/** @type {string} */ id) => (Object.hasOwn(chess, id) ? chess[id] : null);
    for (const base of rosterOf(Object.values(chess))) {
      const golden = getS(base.goldenId);
      const pending = (golden?.modules ?? []).map((m) => m.uniEquipId).filter((id) => MODULES_PENDING_KIT.has(id));
      if (!pending.length) continue;
      const id = pending[0];
      seen++;
      assert.ok(loadoutOptions(base, golden).modules.includes(id), `${file} ${base.chessId}: the server still offers ${id}`);
      const o = chessOptions(base, golden);
      assert.ok(!o.moduleOptions.some((x) => x.id === id) && !o.modules.includes(id), `${file} ${base.chessId}: ${id} is not offered`);
      assert.ok(o.moduleOptions.length >= 2 && o.moduleOptions.some((x) => x.isDefault), `${file} ${base.chessId}: the default and 不装备 stay`);
      assert.deepEqual(setChoice({}, base, golden, { module: id }), {}, 'picking it changes nothing');
      assert.equal(effectiveChoice({ [base.chessId]: { module: id } }, base, golden).module, o.defaultModule, 'a stored pick falls back to the default');
      const other = o.skills.find((i) => i !== o.defaultSkill);
      assert.deepEqual(sanitizeEntries({ [base.chessId]: { skill: other, module: id } }, getS), { [base.chessId]: { skill: other } }, 'a stored pick is not sent');
    }
  }
  assert.ok(seen >= 2 * MODULES_PENDING_KIT.size, `every pending module was met in both seasons (${seen})`);
});

test('sanitizeEntries: drops unknown chess / illegal parts one by one, and the result always passes checkLoadout', () => {
  const stale = {
    [INSIDE]: { skill: 0, module: SWIRE_ALT }, // the module belongs to another character: the skill part survives
    [SWIRE]: { module: SWIRE_ALT },
    chess_char_9_99_a: { skill: 0 }, // removed from the data
    [IG.chessId]: { skill: 0 }, // an elite id
    [SB.chessId + 'x']: { skill: 1 },
  };
  const out = sanitizeEntries(stale, get);
  assert.deepEqual(out, { [INSIDE]: { skill: 0 }, [SWIRE]: { module: SWIRE_ALT } });
  assert.ok(checkLoadout(out, get).ok);
  // every visible chess × every choice sanitises to an accepted loadout
  const all = {};
  for (const c of rosterOf(Object.values(CHESS))) {
    const o = chessOptions(c, get(c.goldenId));
    all[c.chessId] = { skill: o.skills.find((i) => i !== o.defaultSkill), module: o.modules[o.modules.length - 1] };
  }
  const s = sanitizeEntries(all, get);
  assert.equal(Object.keys(s).length, 112);
  assert.ok(checkLoadout(s, get).ok);
});

test('selectedSkill / selectedModule for the in-match UI (shop cards, detail panel)', () => {
  const lo = checkLoadout({ [INSIDE]: { skill: 0, module: MODULE_NONE } }, get).loadout;
  assert.equal(selectedSkill(lo, IB, get).index, 0);
  assert.equal(selectedSkill(lo, IG, get).level, IG.status.skillLevel);
  assert.equal(selectedModule(lo, IG, get), null);
  assert.equal(selectedModule({}, IG, get).uniEquipId, 'uniequip_002_inside');
  assert.equal(selectedModule(lo, IB, get), null, 'normal chess have no module');
  // 琳琅诗怀雅 starts on S1 (LOADOUT_DEFAULT_DEVIATIONS), not the record's official default S2
  assert.equal(selectedSkill(null, SB, get).index, 0);
  assert.equal(SB.skill.index, 1);
});

test('LOADOUT_DEFAULT_DEVIATIONS: 砾 S1 without a module, 琳琅诗怀雅 S1; the records keep the official defaults', () => {
  const { base: GB, golden: GG } = recordsOf('chess_char_2_12_a', get);
  assert.deepEqual([GB.skill.index, GG.modules.find((m) => m.isDefault)?.uniEquipId], [1, 'uniequip_002_gravel']);
  const g = loadoutOptions(GB, GG);
  assert.deepEqual([g.defaultSkill, g.defaultModule], [0, MODULE_NONE]);
  const s = loadoutOptions(SB, SG);
  assert.deepEqual([s.defaultSkill, s.defaultModule], [0, SG.modules.find((m) => m.isDefault).uniEquipId]);
  // the official default is a choice that is kept, not dropped
  assert.deepEqual(checkLoadout({ chess_char_2_12_a: { skill: 1, module: 'uniequip_002_gravel' } }, get).loadout,
    { chess_char_2_12_a: { skill: 1, module: 'uniequip_002_gravel' } });
  assert.deepEqual(checkLoadout({ chess_char_2_12_a: { skill: 0, module: MODULE_NONE } }, get).loadout, {});
});

test('LOADOUT_DEFAULT_DEVIATIONS across seasons: an entry moves only the operator it names, and every entry is used', () => {
  // A season reuses the chess ids for other operators (规程's chess_char_2_12_a is 蛇屠箱): the table is keyed by chess id
  // AND charId (docs/rules/ui.md 「오퍼레이터 구성 기본 스킬·모듈」), so another season's operator keeps its official default.
  /** @type {Record<string, any>} */
  const seasons = { act2autochess: CHESS };
  const dir = path.join(ROOT, 'data/seasons');
  for (const s of readdirSync(dir)) {
    const f = path.join(dir, s, 'chess.json');
    if (existsSync(f)) seasons[s] = JSON.parse(readFileSync(f, 'utf8'));
  }
  assert.ok(seasons.act3autochess, 'the 规程 season data is there');
  const used = new Set();
  for (const [season, C] of Object.entries(seasons)) {
    for (const c of Object.values(C)) {
      if (c.isGolden || !c.visible) continue;
      const dev = loadoutDeviation(c);
      const entry = Object.hasOwn(LOADOUT_DEFAULT_DEVIATIONS, c.chessId) ? LOADOUT_DEFAULT_DEVIATIONS[c.chessId] : null;
      if (entry && !dev) assert.notEqual(entry.charId, c.charId);
      if (dev) used.add(c.chessId);
      const o = loadoutOptions(c, C[c.goldenId] || null);
      assert.equal(o.defaultSkill, dev?.skill ?? c.skill.index,
        `${season} ${c.chessId} (${c.charId}): 干员调配 default skill — a deviation applies only to its own charId (docs/rules/ui.md)`);
      if (dev?.skill != null) assert.ok(o.skills.includes(dev.skill), `${season} ${c.chessId}: the deviation's skill is selectable`);
      if (dev?.module != null) assert.equal(o.defaultModule, dev.module, `${season} ${c.chessId}: 干员调配 default module (docs/rules/ui.md)`);
    }
  }
  assert.deepEqual(Object.keys(LOADOUT_DEFAULT_DEVIATIONS).filter((id) => !used.has(id)), [], 'every deviation names a real chess + operator');
  // the 规程 ones (maintainer decision 2026-11-14)
  const R = seasons.act3autochess;
  const def = (id) => loadoutOptions(R[id], R[R[id].goldenId]).defaultSkill;
  assert.deepEqual(['chess_char_2_14_a', 'chess_char_4_18_a', 'chess_char_5_02_a', 'chess_char_3_26_a', 'chess_char_6_09_a', 'chess_char_1_13_a', 'chess_char_5_08_a'].map(def), [0, 0, 2, 1, 0, 0, 1]);
  // 凛御银灰 is 盟约's chess too, under another id (chess_char_5_14_a): it keeps its official default there; 盟约's
  // chess_char_5_08_a is 号角, which the 规程 entry does not touch either
  const A = seasons.act2autochess;
  const sv = A.chess_char_5_14_a;
  assert.equal(sv.charId, 'char_1045_svash2');
  assert.equal(loadoutOptions(sv, A[sv.goldenId]).defaultSkill, sv.skill.index, '盟约 凛御银灰: official default');
  assert.equal(A.chess_char_5_08_a.charId, 'char_4039_horn');
  assert.equal(loadoutOptions(A.chess_char_5_08_a, A[A.chess_char_5_08_a.goldenId]).defaultSkill, A.chess_char_5_08_a.skill.index, '盟约 号角: official default');
  // 规程's 砾 is chess_char_2_06_a: S1 (its official default) without a module, as in 盟约
  const gr = loadoutOptions(R.chess_char_2_06_a, R[R.chess_char_2_06_a.goldenId]);
  assert.equal(R.chess_char_2_06_a.charId, 'char_237_gravel');
  assert.deepEqual([gr.defaultSkill, gr.defaultModule], [0, MODULE_NONE]);
  // 规程's chess_char_2_12_a (蛇屠箱) keeps its official S2 + module, not 砾's S1 without one
  const k = loadoutOptions(R.chess_char_2_12_a, R[R.chess_char_2_12_a.goldenId]);
  assert.deepEqual([k.defaultSkill, k.defaultModule], [1, 'uniequip_002_snakek']);
});

test('roster and filters: 112 visible chess in shop order; tier / class / bond / search / changed-only', () => {
  const roster = rosterOf(Object.values(CHESS));
  assert.equal(roster.length, 112);
  assert.ok(roster.every((c) => !c.isGolden && c.visible));
  for (let i = 1; i < roster.length; i++) assert.ok(roster[i - 1].tier <= roster[i].tier);
  const t3 = filterRoster(roster, { tier: 3 }, {}, get, getBond);
  assert.ok(t3.length > 0 && t3.every((c) => c.tier === 3));
  const snipers = filterRoster(roster, { prof: 'SNIPER' }, {}, get, getBond);
  assert.ok(snipers.length > 0 && snipers.every((c) => c.profession === 'SNIPER'));
  const bond = IB.bonds[0];
  assert.ok(filterRoster(roster, { bond }, {}, get, getBond).every((c) => c.bonds.includes(bond)));
  assert.deepEqual(filterRoster(roster, { query: '隐现' }, {}, get, getBond).map((c) => c.chessId), [INSIDE]);
  const bondName = getBond(bond).name;
  assert.ok(filterRoster(roster, { query: bondName }, {}, get, getBond).some((c) => c.chessId === INSIDE), 'search matches bond names');
  assert.deepEqual(filterRoster(roster, { changedOnly: true }, { [INSIDE]: { skill: 0 }, [SWIRE]: { skill: loadoutOptions(SB, SG).defaultSkill } }, get, getBond).map((c) => c.chessId), [INSIDE]);
});

test('display helpers: module badge, stat rows, skill tags', () => {
  assert.equal(moduleBadge({ typeName: 'MAR-X' }), 'X');
  assert.equal(moduleBadge({ typeName: 'ISW-α' }), 'α');
  assert.equal(moduleBadge(null, MODULE_NONE), '—');
  assert.deepEqual(attrRows({ maxHp: 80, atk: 22, def: 0 }).map((r) => [r.label, r.text, r.positive]), [['生命上限', '+80', true], ['攻击力', '+22', true]]);
  assert.deepEqual(attrRows({ cost: -1, respawnTime: -4 }).map((r) => [r.label, r.text, r.positive]), [['部署费用', '-1', true], ['再部署时间', '-4秒', true]]);
  assert.deepEqual(attrRows(null), []);
  const t = skillTags(IB.skills[1]);
  assert.equal(t.sp, '自动回复');
  assert.equal(t.cost, IB.skills[1].spCost);
  assert.equal(t.duration, '弹药');
  assert.equal(skillLabel(2), 'S3');
  const passive = skillTags({ skillType: 'PASSIVE', spType: 8 });
  assert.equal(passive.passive, true);
  assert.equal(passive.cost, null);
});

// ---- sync ---------------------------------------------------------------------------------------------------------------

function fakeNet() {
  const listeners = new Map();
  const net = {
    status: 'online',
    sent: [],
    replies: [],
    on(t, fn) { if (!listeners.has(t)) listeners.set(t, new Set()); listeners.get(t).add(fn); return () => listeners.get(t).delete(fn); },
    emit(t, msg) { for (const fn of listeners.get(t) || []) fn(msg); },
    request(t, fields) {
      net.sent.push({ t, ...fields });
      const r = net.replies.shift();
      return r && r.error ? Promise.reject(Object.assign(new Error(r.error), { code: r.error })) : Promise.resolve({ t: 'ok' });
    },
  };
  return net;
}
function fakeTimers() {
  let now = 0;
  let seq = 0;
  const q = new Map();
  return {
    setTimeout: (fn, ms) => { const id = ++seq; q.set(id, { at: now + ms, fn }); return id; },
    clearTimeout: (id) => q.delete(id),
    async advance(ms) {
      const end = now + ms;
      for (;;) {
        const next = [...q.entries()].filter(([, t]) => t.at <= end).sort((a, b) => a[1].at - b[1].at)[0];
        if (!next) break;
        q.delete(next[0]);
        now = next[1].at;
        next[1].fn();
        for (let i = 0; i < 5; i++) await Promise.resolve();
      }
      now = end;
      for (let i = 0; i < 5; i++) await Promise.resolve();
    },
  };
}
const syncStore = (entries = {}) => createStore({ entries, open: false, from: null, sel: null, filters: {}, sync: 'idle' });

test('sync: welcome sends the sanitised loadout; edits are debounced; identical content is not resent', async () => {
  const net = fakeNet();
  const T = fakeTimers();
  const target = syncStore({ [INSIDE]: { skill: 0 }, chess_char_9_99_a: { skill: 1 } });
  const s = installLoadoutSync({ net, timers: T, target, getChessReady: async () => CHESS, lookupChess: get });
  net.emit('welcome', {});
  await T.advance(100);
  assert.deepEqual(net.sent, [{ t: 'room.loadout', entries: { [INSIDE]: { skill: 0 } }, ops: {} }], 'stale entry dropped (no 潜能 / 练度 set: ops {})');
  assert.equal(target.get().sync, 'synced');
  target.set({ entries: { [INSIDE]: { skill: 0 }, [SWIRE]: { module: SWIRE_ALT } } });
  target.set({ entries: { [INSIDE]: { skill: 0 }, [SWIRE]: { module: MODULE_NONE } } });
  await T.advance(SYNC_DEBOUNCE_MS - 10);
  assert.equal(net.sent.length, 1, 'debounced');
  await T.advance(20);
  assert.equal(net.sent.length, 2);
  assert.deepEqual(net.sent[1].entries, { [INSIDE]: { skill: 0 }, [SWIRE]: { module: MODULE_NONE } });
  target.set({ entries: { ...target.get().entries } }); // same content, new object
  await T.advance(SYNC_DEBOUNCE_MS + 10);
  assert.equal(net.sent.length, 2, 'unchanged content is not resent');
  net.emit('welcome', {}); // a new / resumed session always gets it again
  await T.advance(100);
  assert.equal(net.sent.length, 3);
  s.dispose();
});

test('sync: locked match (WRONG_PHASE) is not an error; RATE retries; offline waits for the next welcome; missing data never sends', async () => {
  const net = fakeNet();
  const T = fakeTimers();
  const target = syncStore({ [INSIDE]: { skill: 0 } });
  const s = installLoadoutSync({ net, timers: T, target, getChessReady: async () => CHESS, lookupChess: get });
  net.replies.push({ error: 'WRONG_PHASE' });
  net.emit('welcome', {});
  await T.advance(100);
  assert.equal(target.get().sync, 'locked');
  // back in the lobby (room.state without a match): sent again
  net.emit('room.state', { inMatch: false });
  await T.advance(SYNC_DEBOUNCE_MS + 10);
  assert.equal(net.sent.length, 2);
  assert.equal(target.get().sync, 'synced');
  // RATE → retried after RETRY_MS
  net.replies.push({ error: 'RATE' });
  target.set({ entries: {} });
  await T.advance(SYNC_DEBOUNCE_MS + 10);
  assert.equal(net.sent.length, 3);
  assert.equal(target.get().sync, 'pending');
  await T.advance(RETRY_MS + 10);
  assert.equal(net.sent.length, 4);
  assert.deepEqual(net.sent[3].entries, {});
  assert.equal(target.get().sync, 'synced');
  // offline: nothing sent until the next welcome
  net.status = 'reconnecting';
  target.set({ entries: { [INSIDE]: { skill: 0 } } });
  await T.advance(SYNC_DEBOUNCE_MS + 10);
  assert.equal(net.sent.length, 4);
  net.status = 'online';
  net.emit('welcome', {});
  await T.advance(100);
  assert.equal(net.sent.length, 5);
  s.dispose();
  // chess data missing: never sanitise everything away (that would clear the server's copy)
  const net2 = fakeNet();
  const t2 = syncStore({ [INSIDE]: { skill: 0 } });
  const s2 = installLoadoutSync({ net: net2, timers: T, target: t2, getChessReady: async () => null, lookupChess: () => null });
  net2.emit('welcome', {});
  await T.advance(100);
  assert.equal(net2.sent.length, 0);
  assert.equal(t2.get().sync, 'error');
  s2.dispose();
});

test('sync: closing the overlay sends a pending edit at once (the next click — 准备就绪 / 开始模拟 — must not overtake it)', async () => {
  const net = fakeNet();
  const T = fakeTimers();
  const target = syncStore({});
  const s = installLoadoutSync({ net, timers: T, target, getChessReady: async () => CHESS, lookupChess: get });
  net.emit('welcome', {});
  await T.advance(100);
  assert.equal(net.sent.length, 1);
  target.set({ open: true, from: 'briefing' });
  target.set({ entries: { [INSIDE]: { skill: 0 } } });
  await T.advance(50); // well inside the debounce
  assert.equal(net.sent.length, 1, 'still debounced while the overlay is open');
  target.set({ open: false });
  for (let i = 0; i < 5; i++) await Promise.resolve(); // microtasks only: no timer ran
  assert.equal(net.sent.length, 2, 'sent on close, before any later task (e.g. the g.infoReady click)');
  assert.deepEqual(net.sent[1].entries, { [INSIDE]: { skill: 0 } });
  await T.advance(SYNC_DEBOUNCE_MS + 10);
  assert.equal(net.sent.length, 2, 'the cancelled debounce does not send it twice');
  // closing without a pending edit sends nothing
  target.set({ open: true });
  target.set({ open: false });
  await T.advance(SYNC_DEBOUNCE_MS + 10);
  assert.equal(net.sent.length, 2);
  s.dispose();
});

test('sync: flushLoadoutSync (the strategy draft\'s 确认选择) sends a debounced edit at once and waits for its reply', async () => {
  const net = fakeNet();
  const T = fakeTimers();
  const target = syncStore({});
  const s = installLoadoutSync({ net, timers: T, target, getChessReady: async () => CHESS, lookupChess: get });
  net.emit('welcome', {});
  await T.advance(100);
  assert.equal(net.sent.length, 1);
  target.set({ entries: { [INSIDE]: { skill: 0 } } });
  await T.advance(50); // inside the debounce
  await flushLoadoutSync();
  assert.equal(net.sent.length, 2, 'sent before the pick that follows');
  assert.deepEqual(net.sent[1].entries, { [INSIDE]: { skill: 0 } });
  await flushLoadoutSync();
  await T.advance(SYNC_DEBOUNCE_MS + 10);
  assert.equal(net.sent.length, 2, 'nothing new: neither the second flush nor the old debounce resends it');
  s.dispose();
  await flushLoadoutSync(); // disposed: a no-op
  assert.equal(net.sent.length, 2);
});

test('overlay auto-close: briefing entry closes when INFO_CHECK ends, draft entry when BAND_DRAFT ends; lobby / room entry closes when a match starts', () => {
  const open = (from) => ({ open: true, from });
  assert.equal(shouldAutoClose(open('briefing'), PHASE.INFO_CHECK, true, true), false);
  assert.equal(shouldAutoClose(open('briefing'), PHASE.BAND_DRAFT, true, true), true);
  assert.equal(shouldAutoClose(open('room'), null, false, false), false);
  assert.equal(shouldAutoClose(open('room'), null, true, false), true);
  assert.equal(shouldAutoClose(open('lobby'), PHASE.INFO_CHECK, true, true), false, 'reopened during the briefing from elsewhere');
  assert.equal(shouldAutoClose({ open: false, from: 'briefing' }, PHASE.PREP, true, true), false);
  assert.equal(shouldAutoClose(open('draft'), PHASE.BAND_DRAFT, true, true), false, 'the strategy draft (编队确认 included) keeps it');
  assert.equal(shouldAutoClose(open('draft'), PHASE.PREP, true, true), true, 'the prep takes over');
});

test('untimed phases show no countdown: the "无倒计时" placeholder of Countdown is hidden (user playtest #11)', () => {
  const css = readFileSync(path.join(ROOT, 'public/css/screens/loadout.css'), 'utf8');
  assert.match(css, /\.countdown\[aria-label="无倒计时"\]\s*\{\s*display:\s*none;/);
  const html = readFileSync(path.join(ROOT, 'public/index.html'), 'utf8');
  assert.match(html, /<link rel="stylesheet" href="\/css\/screens\/loadout\.css" \/>/, 'loaded on every page');
  // contract with ui/components.js: a missing deadline renders the Countdown with exactly that aria-label (or nothing)
  const comp = readFileSync(path.join(ROOT, 'public/js/ui/components.js'), 'utf8');
  const fn = comp.slice(comp.indexOf('export function Countdown'), comp.indexOf('export function Countdown') + 2500);
  assert.ok(/'无倒计时'/.test(fn) || /return null/.test(fn), 'Countdown marks (or skips) the untimed state');
});

test('the background layer (.lo__bg: mint glow + grid) keeps position: absolute — no later rule of the same specificity overrides it (PR #14)', () => {
  const css = readFileSync(path.join(ROOT, 'public/css/screens/loadout.css'), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '');
  assert.match(css, /\.lo__bg\s*\{[^}]*position:\s*absolute;/);
  // `.lo > *` (one class, after .lo__bg) used to set position: relative on it, a 0-px flex item that never drew
  assert.ok(!/\.lo\s*>\s*\*\s*\{[^}]*position/.test(css), 'no universal child rule setting position');
  assert.match(css, /\.lo > :where\(:not\(\.lo__bg\)\) \{ position: relative; \}/, 'the other layers still stack above it, at one class of specificity');
  const after = css.slice(css.indexOf('.lo__bg'));
  for (const m of after.matchAll(/([^{}]+)\{([^}]*)\}/g)) {
    if (!/\.lo__bg\b/.test(m[1]) || /:not\(\.lo__bg\)/.test(m[1])) continue;
    for (const v of m[2].matchAll(/position:\s*([a-z-]+)/g)) assert.equal(v[1], 'absolute', `${m[1].trim()} changes the layer's position`);
  }
});

// ---- review fixes (adversarial review of the loadout workstream) -------------------------------------------------------

/** A net whose replies are released by hand (the socket is ordered: replies come back in request order). */
function deferredNet() {
  const listeners = new Map();
  const net = {
    status: 'online',
    sent: [],
    pending: [],
    on(t, fn) { if (!listeners.has(t)) listeners.set(t, new Set()); listeners.get(t).add(fn); return () => listeners.get(t).delete(fn); },
    emit(t, msg) { for (const fn of listeners.get(t) || []) fn(msg); },
    request(t, fields) {
      net.sent.push({ t, ...fields });
      return new Promise((resolve, reject) => net.pending.push({ resolve, reject }));
    },
    async reply(error = null) {
      const p = net.pending.shift();
      if (error) p.reject(Object.assign(new Error(error), { code: error })); else p.resolve({ t: 'ok' });
      for (let i = 0; i < 5; i++) await Promise.resolve();
    },
  };
  return net;
}
const ticks = async () => { for (let i = 0; i < 6; i++) await Promise.resolve(); };

test('sync: an edit closed while an earlier room.loadout is still in flight is sent at once, not after that reply', async () => {
  const net = deferredNet();
  const T = fakeTimers();
  const target = syncStore({ [INSIDE]: { skill: 0 } });
  const s = installLoadoutSync({ net, timers: T, target, getChessReady: async () => CHESS, lookupChess: get, notify: () => {} });
  net.emit('welcome', {});
  await T.advance(100);
  assert.equal(net.sent.length, 1, 'welcome send in flight (no reply yet)');
  target.set({ open: true, from: 'briefing' });
  target.set({ entries: { [INSIDE]: { skill: 0, module: MODULE_NONE } } });
  target.set({ open: false });
  await ticks(); // microtasks only: the player's next click (准备就绪) is a later task
  assert.equal(net.sent.length, 2, 'the edit went out before the first reply (the same ordered socket)');
  assert.deepEqual(net.sent[1].entries, { [INSIDE]: { skill: 0, module: MODULE_NONE } });
  // the older reply must not mark the newer content as synced / the newer reply wins
  await net.reply();
  assert.equal(target.get().sync, 'sending', 'the older reply does not settle the state');
  await net.reply();
  assert.equal(target.get().sync, 'synced');
  await T.advance(SYNC_DEBOUNCE_MS + 10);
  assert.equal(net.sent.length, 2, 'nothing resent');
  // reverting to the content of a request that is still in flight is not sent twice; reverting to the last accepted
  // content while a different one is in flight is sent (the server applies the newest frame)
  target.set({ entries: { [INSIDE]: { skill: 0 } } });
  await T.advance(SYNC_DEBOUNCE_MS + 10);
  assert.equal(net.sent.length, 3);
  target.set({ entries: { [INSIDE]: { skill: 0, module: MODULE_NONE } } });
  await T.advance(SYNC_DEBOUNCE_MS + 10);
  assert.equal(net.sent.length, 4, 'back to the accepted content while another is in flight: sent');
  target.set({ entries: { [INSIDE]: { skill: 0, module: MODULE_NONE } } });
  await T.advance(SYNC_DEBOUNCE_MS + 10);
  assert.equal(net.sent.length, 4, 'identical to the one in flight: not duplicated');
  await net.reply();
  await net.reply();
  assert.equal(target.get().sync, 'synced');
  s.dispose();
});

test('sync: an edit refused because the match locked its loadout is told to the player once; a resync is not', async () => {
  const net = deferredNet();
  const T = fakeTimers();
  const told = [];
  const target = syncStore({ [INSIDE]: { skill: 0 } });
  const s = installLoadoutSync({ net, timers: T, target, getChessReady: async () => CHESS, lookupChess: get, notify: (t) => told.push(t) });
  net.emit('welcome', {}); // reconnect during a running match: the resync is refused, nothing to tell
  await T.advance(100);
  await net.reply('WRONG_PHASE');
  assert.equal(target.get().sync, 'locked');
  assert.deepEqual(told, []);
  // an edit (the briefing overlay closed by INFO_CHECK ending) arrives too late
  target.set({ open: true, from: 'briefing' });
  target.set({ entries: { [INSIDE]: { skill: 1 } } });
  target.set({ open: false });
  await ticks();
  assert.equal(net.sent.length, 2);
  await net.reply('WRONG_PHASE');
  assert.equal(target.get().sync, 'locked');
  assert.equal(told.length, 1);
  assert.match(told[0], /下一局生效/);
  s.dispose();
});

test('sync: an empty loadout is sent without loading chess.json (no 1.6 MB download in the lobby for it)', async () => {
  const net = deferredNet();
  const T = fakeTimers();
  let loads = 0;
  const target = syncStore({});
  const s = installLoadoutSync({ net, timers: T, target, getChessReady: async () => { loads++; return CHESS; }, lookupChess: get, notify: () => {} });
  net.emit('welcome', {});
  await T.advance(100);
  assert.deepEqual(net.sent, [{ t: 'room.loadout', entries: {}, ops: {} }]);
  assert.equal(loads, 0);
  await net.reply();
  target.set({ entries: { [INSIDE]: { skill: 0 } } });
  await T.advance(SYNC_DEBOUNCE_MS + 10);
  assert.equal(loads, 1, 'a real loadout is sanitised against the data');
  assert.deepEqual(net.sent[1].entries, { [INSIDE]: { skill: 0 } });
  s.dispose();
});

test('entry badge (review fix): counts like the screen once chess.json is loaded (stale entries of retired chess do not count)', async () => {
  const { badgeCount } = await import('../../public/js/screens/loadout.js');
  // unknown id, a retired (hidden) chess on a non-default skill (红豆 S1), an elite id
  const entries = { [INSIDE]: { skill: 0 }, chess_char_9_99_a: { skill: 1 }, chess_char_1_05_a: { skill: 0 }, [IB.goldenId]: { skill: 0 } };
  assert.equal(get('chess_char_1_05_a').isHidden, true, 'fixture: 红豆 is retired');
  assert.equal(badgeCount(entries, null), 4, 'before the data: the stored entries');
  assert.equal(badgeCount(entries, get), 1, 'with the data: only chess the screen shows as 已调整');
  assert.equal(badgeCount(entries, get), changedCount(entries, get));
  assert.equal(badgeCount({}, get), 0);
});

test('openLoadout hands the 自选编队 tab a slot to fill (the draft\'s empty preset slot) only with the diy tab', () => {
  openLoadout('draft', null, 'diy', 'chess_char_5_diy1_a');
  assert.equal(loadoutStore.get().tab, 'diy');
  assert.equal(loadoutStore.get().diyPick, 'chess_char_5_diy1_a');
  openLoadout('draft', null, 'diy');
  assert.equal(loadoutStore.get().diyPick, null, 'the edit button opens no picker');
  openLoadout('draft', null, 'loadout', 'chess_char_5_diy1_a');
  assert.equal(loadoutStore.get().diyPick, null, 'another tab: no picker');
  closeLoadout();
});
