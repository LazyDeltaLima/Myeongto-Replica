// test/render/summon-hpbar.test.js — when an ally's HUD has its HP bar (docs/rules/ui.md 「전투 화면 UI」 ① 아군 바; official
// client): `Character.get_showHpSlider` always (operators, map characters, 幻影), a summon's `Token.get_showHpSlider` at full
// HP only with `_alwaysShowHp` or a UNIQUE card (the record's `showHp`, tools/build-data.mjs tokenBars), else while its HP or
// element gauge is not full; an ally built from an enemy record as `Enemy.get_hudPluginMask`, without SP. The SP row stands
// apart from the HP bar.
// Run: node --test test/render/summon-hpbar.test.js

import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { installFakePixi, fakeViewCtx } from './fakepixi.js';
import { presetCamera } from '../../public/js/render/projection.js';
import { hudUnit } from '../../public/js/render/hud-bars.js';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const read = (f) => JSON.parse(readFileSync(path.join(ROOT, f), 'utf8'));
const S3 = 'data/seasons/act3autochess';
const RECORDS = { ...read(`${S3}/enemies.json`), ...read('data/enemies.json'), ...read(`${S3}/backups.json`).tokens, ...read('data/backups.json').tokens,
  ...read(`${S3}/tokens.json`), ...read('data/tokens.json') };
const SUMMONS = Object.keys(RECORDS).filter((k) => k.startsWith('token_'));

let fake, UnitView;
before(async () => {
  fake = installFakePixi();
  ({ UnitView } = await import('../../public/js/render/units.js'));
});
after(() => fake.restore());

const cam = () => presetCamera('normal', { width: 1280, height: 720 });
const ally = (defId, extra = {}) => new UnitView(fakeViewCtx(fake.P, { cam, lookupDef: (info) => RECORDS[info.defId] ?? null }),
  { id: 1, side: 'ally', kind: 'token', defId, tier: 1, x: 11, y: 10, maxHp: 1000, hp: 1000, ...extra }, {});
const at = (v, hp, sp = 0, spMax = 0) => { v.sync({ x: 11, y: 10, hp, maxHp: 1000, sp, spMax, flags: 0, anim: 0 }, (v._t = (v._t ?? 0) + 1)); v.update(1 / 60, cam(), 0.1); };
const hpShown = (v) => v.lpBars.root.visible && v.lpBars.hp.visible;
const spShown = (v) => v.lpBars.root.visible && !!v.lpBars.sp?.visible;

test('every summon: at full HP its bar shows only with the record\'s `showHp`, once hurt unless `hideHp`', () => {
  assert.equal(SUMMONS.length, 44);
  assert.deepEqual(SUMMONS.filter((k) => RECORDS[k].showHp).sort(), [
    'token_10003_cgbird_bird', 'token_10009_weedy_cannon', 'token_10011_beewax_oblisk', 'token_10012_rosmon_shield',
    'token_10017_skadi2_dedant', 'token_10019_nearl2_sword', 'token_10022_kazema_shadow', 'token_10026_bgsnow_subbow',
    'token_10027_ironmn_pile3', 'token_10030_mlyss_wtrman', 'token_10032_jesca2_jckshd', 'token_10035_wisdel_wward',
    'token_10043_necras_skeltn', 'token_10050_monstr_prosts', 'token_10069_mcnist_mcgraf', 'token_10073_morphs_ghost',
  ], 'the prefabs (tools/local-extract/attack_timing.py token_bars)');
  for (const id of SUMMONS) {
    const v = ally(id);
    at(v, 1000);
    assert.equal(hpShown(v), !!RECORDS[id].showHp, `${id} at full HP (docs/rules/ui.md 「전투 화면 UI」 ①)`);
    at(v, 600);
    assert.equal(hpShown(v), !RECORDS[id].hideHp, `${id} hurt`);
    at(v, 1000);
    assert.equal(hpShown(v), !!RECORDS[id].showHp, `${id} healed to full`);
  }
});

test('a summon\'s element gauge below full shows its HP bar; an operator\'s and a map character\'s bar always shows', () => {
  const wolf = ally('token_10028_vigil_wolf');
  at(wolf, 1000);
  assert.equal(hpShown(wolf), false);
  wolf.el = 'burn'; wolf.elFill = 0.4;
  wolf.update(1 / 60, cam(), 0.2);
  assert.equal(hpShown(wolf), true, 'Token.get_showHpSlider asks epIsFull');
  for (const v of [ally('char_605_cmedic'), ally('chess_char_1_01', { kind: 'chess' })]) { at(v, 1000); assert.equal(hpShown(v), true, v.info.defId); }
});

test('the SP row alone stands at the middle of the two rows, and moves under the HP bar once hurt', () => {
  const v = ally('token_10064_wang_stone1');
  at(v, 1000, 3, 10);
  assert.deepEqual([hpShown(v), spShown(v), v.lpBars.ghost.visible], [false, true, false]);
  const y = v.lpBars.sp.position.y, h = v.lpBars.sp.height;
  at(v, 500, 3, 10);
  assert.deepEqual([hpShown(v), spShown(v)], [true, true]);
  assert.ok(Math.abs(v.lpBars.hp.position.y - (y - h / 2)) < 1e-6 && Math.abs(v.lpBars.sp.position.y - (y + h / 2)) < 1e-6);
});

test('an ally built from an enemy record (炎佑, 莱塔尼亚\'s and 谢拉格\'s walkers): HP while hurt, however long ago, never SP', () => {
  for (const id of ['enemy_9012_acloon', 'enemy_9024_acsgnt', 'enemy_9025_aclts', 'enemy_9026_acltm']) {
    const v = ally(id, { walks: id !== 'enemy_9012_acloon' });
    at(v, 1000, 3, 10);
    assert.equal(v.lpBars.root.visible, false, `${id} at full HP`);
    at(v, 500, 3, 10);
    assert.deepEqual([hpShown(v), spShown(v)], [true, false], `${id} hurt`);
    // the client's class is Enemy: its bar (enemy_hp_slider, 105 × 7 at 55.3), coloured by side (COLOR_FOR_ALLY_HP)
    const b = v.lpBars, u = hudUnit(v.ctx.viewport?.());
    assert.equal(b.kind, 'normal');
    assert.deepEqual([b.hp.tint, b.hp.alpha], [0x49b2e3, 0.7]);
    assert.ok(Math.abs(b.hp.width - 105 * 0.5 * u) < 1e-6 && Math.abs(b.hp.position.y - (v.hudPt.y + (55.3 - v.hudAnchor) * u)) < 1e-6, `${id}: size and place`);
    assert.deepEqual([b.spRow, b.blocks.length, v.lpMark], [null, 0, null]);
    for (let i = 0; i < 300; i++) v.update(1 / 60, cam(), 0.1 + i / 60);
    assert.equal(hpShown(v), true, `${id} 5 s after the hit: no timer in the client's mask`);
    at(v, 1000, 3, 10);
    assert.equal(v.lpBars.root.visible, false, `${id} healed to full`);
  }
});
