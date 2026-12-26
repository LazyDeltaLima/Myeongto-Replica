// The operator kit layout (server/sim/content/kits/README.md): every file of kits/ops/ is listed once in kits/index.js
// KIT_FILES or STANDIN_KIT_FILES and nothing else is; one kit per operator (maintainer decision 2026-12-02): an operator
// file `op-<codename>.js` registers exactly the kit of the operator whose charId (or a chess's character template) has
// that code name in some season's data and writes every skill of a 自选 pick under `skills`; a 补位 file
// `standin-<codename>.js` registers exactly the kit of the stand-in character with that code name (data/backups.json
// `units`); every chess of every season and every pick finds its operator's kit; the registry is KIT_FILES in order,
// then the stand-ins, and content/index.js serves that object; KITTED_CHARS = the 预备干员 + every registered charId; no
// kit file imports a Node-only or server-only module or reads the clock / Math.random (the sim is deterministic and
// also runs in the browser, /sim/).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { KIT_FILES, KITS, STANDIN_KIT_FILES, STANDIN_KITS, GENERIC_KIT_CHARS, KITTED_CHARS } from '../../server/sim/content/kits/index.js';
import { KITS as CONTENT_KITS, kitOf } from '../../server/sim/content/index.js';
import { diyRecord } from '../../shared/diy.js';
import { allSeasonData } from '../helpers/seasonPicks.js';
import { normalizeChess } from '../../server/sim/simdata.js';
import { kitSources } from '../helpers/sourceFamily.js';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '../..');
const BACKUPS = JSON.parse(readFileSync(join(ROOT, 'data/backups.json'), 'utf8'));
/** The .js files of a kits/ folder, those of its subfolders too (by their path in it). */
const jsIn = (dir) => kitSources().map((k) => k.file.slice('server/sim/content/kits/'.length)).filter((f) => f.startsWith(`${dir}/`)).map((f) => f.slice(dir.length + 1)).sort();
const SEASONS = Object.values(allSeasonData());
/** The body a chess fights with (its character template, else its charId). @param {any} c */
const bodyOf = (c) => c?.tmplId || c?.charId || null;
/** Every operator charId of every season's chess (their bodies) and 自选 picks. */
const OPERATORS = [...new Set(SEASONS.flatMap((d) => [...Object.values(d.chess).map(bodyOf), ...d.backups.diy.ownedPool]).filter(Boolean))];

test('kits/index.js lists every kit file of kits/ops/ exactly once, and only those', () => {
  const listed = [...KIT_FILES, ...STANDIN_KIT_FILES];
  assert.equal(new Set(listed).size, listed.length, 'a file listed twice');
  assert.deepEqual([...listed].sort(), jsIn('ops'));
});

test('a stand-in kit file standin-<codename>.js registers the kit of that stand-in charId (data/backups.json units)', async () => {
  const units = Object.keys(BACKUPS.units);
  for (const file of STANDIN_KIT_FILES) {
    const m = /^standin-([a-z0-9]+)\.js$/.exec(file);
    assert.ok(m, `${file}: name`);
    const charId = units.find((id) => id.replace(/^char_\d+_/, '') === m[1]);
    assert.ok(charId, `${file}: no stand-in with the code name ${m[1]}`);
    const mod = await import(`../../server/sim/content/kits/ops/${file}`);
    assert.deepEqual(Object.keys(mod.default), [charId], `${file}: default export`);
    assert.equal(typeof mod.default[charId], 'function', `${file}: kit builder`);
    assert.equal(STANDIN_KITS[charId], mod.default[charId], `${file}: registered`);
    assert.equal(KITS[charId], mod.default[charId], `${file}: in the merged registry`);
  }
});

test('an operator kit file op-<codename>.js registers the kit of that operator\'s charId, a 自选 pick\'s with every skill under `skills`', async () => {
  // every season's picks (盟约's own chess are 规程 picks: test/helpers/seasonPicks.js), each with that season's data
  const pool = [...new Set(SEASONS.flatMap((d) => d.backups.diy.ownedPool))];
  const dataOf = (charId) => SEASONS.find((d) => d.backups.diy.ownedPool.includes(charId));
  let picks = 0;
  for (const file of KIT_FILES) {
    const m = /^op-([a-z0-9]+)\.js$/.exec(file);
    assert.ok(m, `${file}: name`);
    const mod = await import(`../../server/sim/content/kits/ops/${file}`);
    const [charId, ...more] = Object.keys(mod.default);
    assert.equal(more.length, 0, `${file}: one key (one kit per operator)`);
    assert.match(charId, /^char_\d+_/, `${file}: keyed by a charId`);
    assert.equal(charId.replace(/^char_\d+_/, ''), m[1], `${file}: code name of ${charId}`);
    assert.equal(typeof mod.default[charId], 'function', `${file}: kit builder`);
    assert.equal(KITS[charId], mod.default[charId], `${file}: registered`);
    if (!pool.includes(charId)) continue;
    picks++;
    // every skill of every slot form is authored (a 自选 piece has no default skill: the pick chooses any), built from the
    // composed record and its def as the sim does (shared/diy.js diyRecord, simdata normalizeChess)
    for (const slot of ['chess_char_5_diy1_a', 'chess_char_6_diy1_a']) {
      for (const elite of [false, true]) {
        const rec = diyRecord(slot, { charId, skillIndex: 0 }, { elite, data: dataOf(charId) });
        assert.ok(rec, `${file}: a legal pick of ${slot}`);
        const kit = mod.default[charId](rec.skill.bb, rec, normalizeChess(rec));
        assert.deepEqual(Object.keys(kit.skills || {}).sort(), rec.skills.map((s) => s.skillId).sort(), `${file}@${slot}${elite ? ' elite' : ''}: skills`);
      }
    }
  }
  assert.equal(picks, pool.length, 'a kit file for every owned pick of any season (shared/local-diy.js)');
});

test('every chess of every season and every 自选 pick finds its own operator\'s kit (kitOf: tmplId ?? charId)', () => {
  assert.ok(OPERATORS.length > 150, 'the seasons\' operators were read');
  const missing = OPERATORS.filter((id) => typeof KITS[id] !== 'function');
  assert.deepEqual(missing, [], 'an operator without a kit file');
  for (const d of SEASONS) {
    for (const c of Object.values(d.chess)) {
      if (!bodyOf(c)) continue; // a DIY slot: its pick's body
      const def = normalizeChess(c);
      assert.equal(kitOf(def, KITS), KITS[bodyOf(c)], `${c.chessId} (${bodyOf(c)})`);
    }
  }
  // a stand-in / 自选 piece: its own charId, never the chess id it keeps
  assert.equal(kitOf({ id: 'chess_char_1_01_a', baseId: 'chess_char_1_01_a', charId: 'char_609_acguad', standInFor: 'char_4064_mlynar' }, KITS), KITS.char_609_acguad);
});

test('the registry is KIT_FILES in order, then the stand-ins, one key per file; content/index.js serves the same object', async () => {
  const keys = [];
  for (const f of KIT_FILES) keys.push(...Object.keys((await import(`../../server/sim/content/kits/ops/${f}`)).default));
  assert.deepEqual(Object.keys(KITS), [...keys, ...Object.keys(STANDIN_KITS)]);
  assert.equal(Object.keys(KITS).length, KIT_FILES.length + STANDIN_KIT_FILES.length, 'one key per file, none twice');
  assert.equal(CONTENT_KITS, KITS);
  assert.deepEqual([...KITTED_CHARS].sort(), [...new Set([...GENERIC_KIT_CHARS, ...Object.keys(KITS)])].sort());
});

test('kit files stay browser-safe and deterministic: no Node-only or server-only import, no clock, no Math.random', () => {
  for (const { file: f, text: src } of kitSources()) {
    assert.ok(!/from\s+['"]node:|import\(\s*['"]node:|\brequire\(|nodeData\.js/.test(src), `${f}: Node-only import`);
    const specifiers = [...src.matchAll(/^(?:import|export)\s[^;]*?\sfrom\s+['"]([^'"]+)['"]/gm), ...src.matchAll(/\bimport\(\s*['"`]([^'"`]+)['"`]/g)];
    for (const [, p] of specifiers) {
      assert.ok(p.startsWith('.'), `${f}: bare import ${p}`);
      // never server / browser modules, never an index module (content/index.js, kits/index.js: an import cycle)
      assert.ok(!/(^|\/)(match|net|public)\/|(^|\/)index\.js$/.test(p), `${f}: imports ${p}`);
    }
    assert.ok(!/Math\.random|Date\.now|performance\.now|setTimeout|setInterval/.test(src), `${f}: clock / Math.random (use battle.rng, battle.after / every)`);
  }
});
