// A ranged ability's HIT sounds as it shoots, at each cast target — not on its projectile's landing, not on a splash target
// (docs/rules/audio.md 「공격 소리 신호」 「원거리 능력의 HIT도 쏠 때다」; the extractor's `hit`, tools/assets/skill-mode-sfx.mjs
// hitAt, public/js/audio.js cue `h`). The real match path: 메테오 (char_126_shotst), whose RangedAttack splashes.

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import { AudioManager } from '../public/js/audio.js';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const MANIFEST = path.join(ROOT, 'data', 'assets.json');
const NO_DATA = !existsSync(MANIFEST);
const file = (u) => String(u).split('/').pop();

test('real match path: 메테오\'s HIT sounds on each \'atk\' of her shot, once per target, never on the landing', { skip: NO_DATA }, async () => {
  const manifest = JSON.parse(readFileSync(MANIFEST, 'utf8'));
  const cues = manifest.audio.sfx.units.char_126_shotst.cues;
  const hit = cues.find((c) => c.h);
  assert.ok(hit, '메테오\'s Default HIT is a shot cue (`h`): re-run tools/local-extract/char_audio.py and fetch-assets');
  const HIT = file(hit.u);
  const { makeMatch, give, legalTileFor } = await import('./match/harness.js');
  const { buildBattleSpec, createBattleFromSpec } = await import('../server/sim/spec.js');
  const seats = [{ seat: 0, playerId: 'p_0', name: 'P0', isBot: false, connected: true }];
  const h = makeMatch({ mode: 'solo', difficulty: 'NORMAL', seats, seed: 11 }).start();
  h.toPrep(4);
  const m = h.m, ps = h.ps('p_0');
  for (const p of [...ps.board.values(), ...ps.hand.filter(Boolean)]) if (p.kind === 'chess') ps.returnCopies(p);
  ps.board.clear(); ps.hand.fill(null); ps.recompute();
  const chess = JSON.parse(readFileSync(path.join(ROOT, 'data', 'chess.json'), 'utf8'));
  const c = Object.values(chess.chess ?? chess).find((x) => x?.charId === 'char_126_shotst' && /_a$/.test(x.chessId));
  give(m, ps, c.chessId, 'board', legalTileFor(m, ps, c.chessId));
  const spec = buildBattleSpec({ ...m._normalOpts(ps), battleId: 'rh', fieldId: 'n:p_0', kind: 'normal', content: m.battleContent });
  const b = createBattleFromSpec(JSON.parse(JSON.stringify(spec)), m.ds);
  b.start();
  m.dispose?.();
  const me = b.units.find((u) => u.side === 'ally' && u.defId === c.chessId) ?? b.units.find((u) => u.side === 'ally');
  const a = new AudioManager({ win: null, getManifest: () => manifest, random: () => 0 });
  a.ctx = { currentTime: 0 };
  a.voice = () => false;
  let plays = [];
  a._play = (url) => { plays.push(file(url)); };
  a.handleBattleEvents(b.drainEvents());
  let shots = 0, landings = 0;
  while (b.time < 30 && (shots < 3 || landings < 3)) {
    b.step();
    const ev = b.drainEvents();
    plays = [];
    a.handleBattleEvents(ev);
    const atk = ev.filter((e) => e[0] === 'atk' && e[1] === me.id).length;
    const dmg = ev.filter((e) => e[0] === 'dmg' && e[5] === me.id && !e[6]).length;
    const n = plays.filter((f) => f === HIT).length;
    if (atk) { shots++; assert.equal(n, atk, `t=${b.time.toFixed(2)}: ${atk} 'atk' of her shot, ${n} HIT`); }
    else if (dmg) { landings++; assert.equal(n, 0, `t=${b.time.toFixed(2)}: her shot landed (${dmg} damage) and sounded its HIT again`); }
  }
  assert.ok(shots >= 3 && landings >= 3, `her shots ${shots} / landings ${landings}: the run must reach both`);
});
