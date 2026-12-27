// Boundary checker: fixture rules, plus the real tree (no violations; CI runs it strict).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdtempSync, mkdirSync, writeFileSync, rmSync, readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { findSpecifiers, scan } from '../tools/check-imports.mjs';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');

function fixture(files) {
  const root = mkdtempSync(join(tmpdir(), 'sp-imp-'));
  for (const [rel, body] of Object.entries(files)) {
    const abs = join(root, rel);
    mkdirSync(dirname(abs), { recursive: true });
    writeFileSync(abs, body);
  }
  return root;
}

test('comments are not imports, and a multiline import is', () => {
  const specs = findSpecifiers(`
    // import fs from 'node:fs'
    /* require('node:path') */
    import {
      a,
      b,
    } from './tier1.js';
    export function fromThing() { return 1; }
    const io = { mode: 'import', kind: 'a' };
  `);
  assert.deepEqual(specs.map((s) => s.spec), ['./tier1.js']);
});

test('sim and match rules on a fixture tree', () => {
  const root = fixture({
    'server/sim/clean.js': `
      // import fs from 'node:fs'
      import { a } from './other.js';
      export function load() { return 1; }
      export { a };
    `,
    'server/sim/bad.js': `
      import '../match/Match.js';
      import '../lobby.js';
      import '../index.js';
      import '../net.js';
      import '../../public/js/main.js';
      import fs from 'node:fs';
      import 'fs';
      export { z } from '../match/board.js';
      const p = await import('node:path');
    `,
    'server/match/ok.js': `
      import '../sim/rng.js';
      import 'node:fs';
      import '../data.js';
    `,
    'server/match/bad.js': `
      import '../../public/js/main.js';
      import 'node:http';
      import 'ws';
      import '../net.js';
      import '../index.js';
    `,
  });
  try {
    const keys = scan(root).violations.map((v) => `${v.file} ${v.spec} ${v.code}`).sort();
    assert.deepEqual(keys, [
      'server/match/bad.js ../../public/js/main.js match-client',
      'server/match/bad.js ../index.js match-http',
      'server/match/bad.js ../net.js match-http',
      'server/match/bad.js node:http match-http',
      'server/match/bad.js ws match-http',
      'server/sim/bad.js ../../public/js/main.js sim-client',
      'server/sim/bad.js ../index.js sim-entry',
      'server/sim/bad.js ../lobby.js sim-lobby',
      'server/sim/bad.js ../match/Match.js sim-match',
      'server/sim/bad.js ../match/board.js sim-match',
      'server/sim/bad.js ../net.js sim-http',
      'server/sim/bad.js fs sim-node',
      'server/sim/bad.js node:fs sim-node',
      'server/sim/bad.js node:path sim-node',
    ]);
    assert.equal(scan(root).notes.length, 0);
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});

test('a Node-only file of server/sim (server/http/simPrivate.js) may use Node builtins, nothing else', () => {
  const root = fixture({
    'server/sim/nodeData.js': `
      import fs from 'node:fs';
      import '../match/Match.js';
    `,
    'server/sim/other.js': `
      import fs from 'node:fs';
    `,
  });
  try {
    const { violations, notes } = scan(root);
    assert.deepEqual(violations.map((v) => `${v.file} ${v.spec} ${v.code}`).sort(), [
      'server/sim/nodeData.js ../match/Match.js sim-match',
      'server/sim/other.js node:fs sim-node',
    ]);
    assert.deepEqual(notes.map((n) => `${n.file} ${n.spec}`), ['server/sim/nodeData.js node:fs']);
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});

test('the client\'s layers on a fixture tree', () => {
  const root = fixture({
    'public/js/battle/a.js': `
      import { PHASE } from '../../../shared/constants.js';
      import { h } from '../../vendor/preact.module.js';
      import '../data.js';
      import '../ui/toasts.js';
      import '../render/app.js';
      const sim = await import('/sim/index.js');
    `,
    'public/js/render/app/a.js': `
      /** @typedef {import('../../ui/gameLogic/facing.js').Dir} Dir */
      import '../../ui/components.js';
      const s = await import('../../screens/game.js');
    `,
    'public/js/ui/a.js': `
      import '../render/app.js';
      import '../screens/diy.js';
      import '../main.js';
      import '../debug/arena.js';
      import '../../../server/data.js';
      import 'preact';
    `,
    'public/js/screens/a.js': `
      import '../ui/a.js';
    `,
    'public/js/i18n/a.js': `
      import '../data.js';
    `,
    'public/js/debug.js': `
      import './debug/arena.js';
      import './ui/a.js';
    `,
    'public/js/data.js': `
      import './util.js';
      import './ui/a.js';
      import './battle/a.js';
    `,
    'public/js/ui/gameLogic/a.js': `
      import { PHASE } from '../../../../shared/constants.js';
      import './b.js';
      import '../../render/pen.js';
      import '../../render/app.js';
      import '../facingWheel.js';
      import '../../data.js';
    `,
  });
  try {
    assert.deepEqual(scan(root).violations.map((v) => `${v.file} ${v.spec} ${v.code}`).sort(), [
      'public/js/battle/a.js ../render/app.js client-layer',
      'public/js/battle/a.js ../ui/toasts.js client-layer',
      'public/js/data.js ./battle/a.js client-top',
      'public/js/data.js ./ui/a.js client-top',
      'public/js/i18n/a.js ../data.js client-i18n',
      'public/js/render/app/a.js ../../screens/game.js client-layer',
      'public/js/render/app/a.js ../../ui/components.js client-layer',
      'public/js/ui/a.js ../../../server/data.js client-outside',
      'public/js/ui/a.js ../debug/arena.js client-debug',
      'public/js/ui/a.js ../main.js client-entry',
      'public/js/ui/a.js ../screens/diy.js client-layer',
      'public/js/ui/a.js preact client-outside',
      'public/js/ui/gameLogic/a.js ../../data.js client-logic',
      'public/js/ui/gameLogic/a.js ../../render/app.js client-logic',
      'public/js/ui/gameLogic/a.js ../facingWheel.js client-logic',
    ]);
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});

test('this repo: no violations; only the Node data loader crosses the sim boundary, as notes', () => {
  const { violations, notes } = scan(ROOT);
  assert.deepEqual(violations.map((v) => `${v.file}:${v.line}: ${v.spec} [${v.code}]`), [],
    'an import crosses a boundary (tools/check-imports.mjs header): server/sim runs in the browser, and the client\'s layers point one way — move the shared part to the lower layer');
  assert.ok(notes.some((n) => n.file === 'server/sim/nodeData.js' && n.resolved === 'server/data.js'));
  assert.ok(notes.every((n) => n.resolved === 'server/data.js' || n.file === 'server/sim/nodeData.js'));
});

test('the CLI lists hits and fails only with --strict; npm run check:imports is strict', () => {
  const root = fixture({ 'server/sim/bad.js': `import fs from 'node:fs';\n` });
  try {
    const loose = spawnSync(process.execPath, ['tools/check-imports.mjs', '--root', root], { cwd: ROOT, encoding: 'utf8' });
    assert.equal(loose.status, 0);
    assert.match(loose.stdout, /server\/sim\/bad\.js:1: node:fs \[sim-node\]/);
    const strict = spawnSync(process.execPath, ['tools/check-imports.mjs', '--strict', '--root', root], { cwd: ROOT, encoding: 'utf8' });
    assert.equal(strict.status, 1);
    assert.match(strict.stdout, /node:fs/);
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
  const pkg = JSON.parse(readFileSync(join(ROOT, 'package.json'), 'utf8'));
  assert.match(pkg.scripts['check:imports'], /--strict/, 'CI runs npm run check:imports: without --strict a new violation does not stop it');
});
