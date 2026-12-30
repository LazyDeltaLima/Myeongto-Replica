// test/render/first-succeed-fx.test.js — the children of an attack group that is an AbilityFirstSucceedGroup play effects of
// their own (docs/rules/fx.md 「첫 성공 묶음의 자식별 이펙트」): char_modes.py mode_parts writes every child but the last as the
// mode's talentAtk, the mode's lists are the last child's (the plain attack). The groups are read from the client by
// char_audio.py (local-char-audio.json `g: 'first'`), so a new one is swept without a list here.

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

import { createFxLayer } from '../../public/js/render/fxgame.js';
import { fxEvent } from '../helpers/fxEvent.js';

const at = (p) => fileURLToPath(new URL(`../../${p}`, import.meta.url));
const FX = 'public/assets/local/fx/';
const skip = !existsSync(at(`${FX}modes.json`)) && 'no extracted effects';
const json = (p) => JSON.parse(readFileSync(at(p), 'utf8'));
const LEMUEN = 'char_4193_lemuen', SHU = 'char_2025_shu';
const WHY = 'docs/rules/fx.md 「첫 성공 묶음의 자식별 이펙트」 (tools/local-extract/char_modes.py mode_parts)';

test('every first-succeed attack group: each child but the last has lists of its own, the mode\'s are the last child\'s', { skip }, () => {
  const modes = json(`${FX}modes.json`), audio = json('tools/assets/local-char-audio.json');
  const seen = [];
  for (const [id, r] of Object.entries(audio)) {
    if (!id.startsWith('char_')) continue;
    (r.ab ?? []).forEach((ab, i) => {
      if (ab?.attack?.g !== 'first') return;
      for (const kid of ab.attack.names.slice(0, -1)) {
        const part = modes[id]?.talentAtk?.[i]?.[kid];
        assert.ok(part, `${id} mode ${i}: ${kid} has no lists of its own — ${WHY}`);
        seen.push(`${id}:${kid}`);
      }
    });
  }
  for (const known of [`${LEMUEN}:Aim`, `${SHU}:Attack`, 'char_4244_tocka:T2Attack']) assert.ok(seen.includes(known), known);
  const l = modes[LEMUEN], s = modes[SHU];
  assert.deepEqual([l.cast[2], l.trail[2], l.hit[2]], [l.cast[0], l.trail[0], l.hit[0]], '蕾缪安 S2: Normal fires the Default attack\'s projectile');
  assert.deepEqual(l.talentAtk[2].Aim, { cast: ['lemuen_skill_02_start_02', 'lemuen_skill_02_start_01'], trail: ['lemuen_skill_02_trail_02'], hit: ['lemuen_skill_02_hit_01'] });
  assert.deepEqual([s.hit[2], s.talentAtk[2].Attack.hit], [['shu_skill_03_hit'], ['shu_skill_03_attack_hit']], '黍 S3: Heal, Attack');
});

async function withLayer(run) {
  const modes = json(`${FX}modes.json`), bundles = json(`${FX}index.json`).bundles;
  const files = {
    '/assets/local/fx/index.json': { bundles: { lemuen: bundles.lemuen, shu: bundles.shu } },
    '/assets/local/fx/modes.json': { [LEMUEN]: modes[LEMUEN], [SHU]: modes[SHU] },
    '/assets/local/fx/plays.json': json(`${FX}plays.json`),
    '/assets/local/fx/enemy-index.json': { bundles: {} },
    '/assets/local/fx/enemy-modes.json': { $fx: {} },
  };
  const fetch0 = globalThis.fetch;
  globalThis.fetch = async (url) => (files[url] ? { ok: true, json: async () => files[url] } : { ok: false, json: async () => null });
  try {
    const seen = [];
    const layer = createFxLayer({ host: null, above: null, quality: () => 'high', dry: true, trace: (p) => seen.push(p) });
    await new Promise((r) => setTimeout(r, 10));
    const unit = (id, side, defId, x, skillIndex = 0) => ({ id, x, y: 0, alive: true, info: { id, side, defId, skillIndex } });
    const take = () => seen.splice(0).flatMap((p) => p.names);
    await run({ layer, unit, take });
  } finally { globalThis.fetch = fetch0; }
}

test('蕾缪安 S2: the aim, its shot and its hit play Aim\'s effects, her attack Normal\'s', { skip }, () => withLayer(async ({ layer, unit, take }) => {
  const views = new Map([[1, unit(1, 'ally', LEMUEN, 0, 1)], [9, unit(9, 'enemy', 'enemy_x', 3)]]);
  const aim = (on) => fxEvent('lemuenAim', { x: 0, y: 0, id: 1, signal: 'aim', on });
  const ev = (...l) => { for (const e of l) layer.onEvent(e, views); return take(); };
  ev(['skill', 1, 1]);
  layer.update(0.5);
  take();
  const s1 = ev(aim(1), ['swing', 1, 2.533, 'arrow', 0, 9, 0, 0, 'Aim']);
  assert.ok(s1.includes('lemuen_skill_02_start_01') && !s1.includes('lemuen_skill_02_start_02') && !s1.some((n) => n.startsWith('lemuen_attack')), `the aim: ${s1}`);
  layer.update(1);
  const s2 = ev(['atk', 1, 9, 'arrow', 'Aim', null, null, null, null, null, null, 7], aim(0));
  assert.ok(s2.some((n) => n.startsWith('lemuen_skill_02_start_02')) && !s2.some((n) => n.startsWith('lemuen_attack')) && !s2.includes('lemuen_skill_02_hit_01'), `the shot: ${s2}`);
  layer.update(0.2);
  const s3 = ev(['dmg', 9, 300, 'phys', 0, 1, 0, 0, null, null, 7]);
  assert.ok(s3.includes('lemuen_skill_02_hit_01') && !s3.includes('lemuen_attack_hit_02'), `its hit: ${s3}`);
  layer.update(2);
  take();
  const n = ev(['swing', 1, 0.2, 'arrow', 0, 9], ['atk', 1, 9, 'arrow', null, null, null, null, null, null, null, 8], ['dmg', 9, 100, 'phys', 0, 1, 0, 0, null, null, 8]);
  assert.ok(n.includes('lemuen_attack_hit_02') && !n.some((x) => x.startsWith('lemuen_skill_02')), `Normal: ${n}`);
}));

test('黍 S3: an attack plays Attack\'s effects, a heal Heal\'s', { skip }, () => withLayer(async ({ layer, unit, take }) => {
  const views = new Map([[1, unit(1, 'ally', SHU, 0, 2)], [2, unit(2, 'ally', LEMUEN, 1)], [9, unit(9, 'enemy', 'enemy_x', 1)]]);
  const ev = (...l) => { for (const e of l) layer.onEvent(e, views); return take(); };
  ev(['skill', 1, 1]);
  layer.update(0.5);
  take();
  const a = ev(['swing', 1, 0.3, 'none', 0, 9, 0, 0, 'Attack'], ['atk', 1, 9, 'none', 'Attack'], ['dmg', 9, 100, 'phys', 0, 1]);
  assert.ok(a.includes('shu_skill_03_attack_start') && a.includes('shu_skill_03_attack_hit') && !a.includes('shu_skill_03_start') && !a.includes('shu_skill_03_hit'), `Attack: ${a}`);
  layer.update(2);
  take();
  const h = ev(['atk', 1, 2, 'none', 'Heal'], ['heal', 2, 100, 1]);
  assert.ok(h.includes('shu_skill_03_start') && h.includes('shu_skill_03_hit') && !h.some((x) => x.startsWith('shu_skill_03_attack')), `Heal: ${h}`);
}));
