// test/render/attack-group-fx.test.js — the cast effects an attack's own group plays (modes.json clipFx: an
// UberAnimationEffectEmitter's `_replaceGroup`; sideFx: a per-side child) go with that attack only, not with the skill's start:
// the skill prefabs (`[uc]skills`) of these skills have no `_castEffects`, and until 2026-12-30 the `_start` / `_range` name
// rules drew the attacks' effects as the skill came on, all versions at once. docs/rules/fx.md 「공격 묶음의 시전 이펙트」.
// Skips without the extracted effects (npm run setup).

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { activationEffects, attackMode, fxBundleOf } from '../../public/js/render/fxmap.js';
import { withLayer, NO_DATA } from '../helpers/fxDryLayer.js';

const FX = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../public/assets/local/fx');
const json = (f) => (existsSync(path.join(FX, f)) ? JSON.parse(readFileSync(path.join(FX, f), 'utf8')) : null);

// a skill whose activation still names an attack's effect, and what keeps it off the caster
const ELSEWHERE = {
  'char_4207_branch S2 branch_skill_02_range_01': 'her FirstAttack\'s cast (talentAtk): kept for its swing by fxgame.js KIT_OWNED',
};

test('no skill of any operator starts with a cast effect of its mode\'s attacks, unless its own prefab casts it', { skip: NO_DATA }, () => {
  const modes = json('modes.json'), { bundles } = json('index.json');
  const found = [], groups = [];
  for (const [id, bind] of Object.entries(modes)) {
    for (let i = 0; i < (bind?.skills?.length || 0); i++) {
      const n = attackMode(bind, true, i);
      if (!(n > 0)) continue;
      if (bind.clipFx?.[n]) groups.push(`${id} S${i + 1}`);
      const sk = bind.skills[i] || {}, own = new Set([...(sk.cast || []), ...(sk.castLoop || []), ...(sk.buff || []), ...(bind.attach?.[n] || [])]);
      const { start, loops } = activationEffects(bind, bundles[fxBundleOf(id)] || [], i);
      for (const x of [...start, ...loops]) if (bind.castOpt?.[n]?.[x] && !own.has(x)) found.push(`${id} S${i + 1} ${x}`);
    }
  }
  assert.ok(groups.includes('char_4046_ebnhlz S3') && groups.length >= 5, `skills with clip groups read: ${groups.join(', ')}`);
  assert.deepEqual(found, Object.keys(ELSEWHERE), 'an attack\'s effect drawn at the skill\'s start: fxmap.js attackEffects misses the field modes.json keeps it in (docs/rules/fx.md 「공격 묶음의 시전 이펙트」)');
});

// [operator, skill, the form it attacks in, the effects its attacks in the skill take turns with]
const CASES = [
  ['char_4046_ebnhlz', 2, null, ['ebnhlz_skill_03_start_A', 'ebnhlz_skill_03_start_B', 'ebnhlz_skill_03_start_C']],
  ['char_4088_hodrer', 1, null, ['hodrer_skill_02_start_A_01', 'hodrer_skill_02_start_B_01']],
  ['char_4202_haruka', 2, null, ['haruka_skill_03_start']],
  ['char_1042_phatm2', 1, null, ['phatm2_skill_02_start_01', 'phatm2_skill_02_start_02']],
  ['char_4080_lin', 2, null, ['lin_skill_03_range_01', 'lin_skill_03_start_A_01', 'lin_skill_03_start_C_01']],
  ['char_4217_makoto', 0, 'doll', ['makoto_skill_01_start_02']],
  ['char_4217_makoto', 1, 'doll', ['makoto_skill_02_start_01']],
  ['char_4217_makoto', 2, 'doll', ['makoto_skill_03_p1_start_A_01', 'makoto_skill_03_p1_start_B_01']],
];
for (const [id, skill, form, want] of CASES) {
  test(`${id} S${skill + 1}: its attacks cast ${want.join(' / ')}, its start does not`, { skip: NO_DATA }, async () => {
    await withLayer(({ layer, unit, take }) => {
      const src = unit(1, 'ally', id, 0, skill), foe = unit(2, 'enemy', 'enemy_1007_slime', 1);
      const views = new Map([[1, src], [2, foe]]);
      const starts = (l) => l.map((n) => n.split('@')[0]).filter((n) => /_skill_0\d.*_start|_skill_03_range_01/.test(n));
      layer.onEvent(['skill', 1, 1], views);
      const on = starts(take());
      assert.deepEqual(on.filter((n) => want.includes(n)), [], 'as the skill comes on');
      if (form) src.form = form;
      const cast = new Set();
      for (let k = 0; k < 24; k++) {
        layer.update(2, { dist: 20 }, { width: 1, height: 1 });
        take();
        layer.onEvent(['swing', 1, 0.3, 'bolt', null, 2], views);
        for (const n of starts(take())) cast.add(n);
      }
      assert.deepEqual([...cast].sort(), want, 'over its attacks');
    });
  });
}
