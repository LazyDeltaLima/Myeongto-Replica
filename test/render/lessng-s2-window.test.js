// test/render/lessng-s2-window.test.js — 止颂 (char_4011_lessng) S2 虔修对决: its prefab makes the S2 mode the default one
// (skchr_lessng_2 `_defaultModeIndex` 1) and its buff switches back to mode 0 as it ends (lessng_s2[switch_mode] ON_BUFF_FINISH),
// so the mode lasts the skill's window from every deployment. The sim runs that window as the skill (a duration skill every
// deployment starts: its 'skill' events and UF.SKILL) and the manifest gives the mode's clips as the skill's roles
// (tools/assets/anim-keys.mjs modeEndsWithSkill): he comes in on Start_2, rests on Skill_2_Idle, attacks on Skill_2_Loop, plays
// the skin's mix Skill_2_End as the window ends and then his plain clips; a screen that comes in after the window shows the plain
// ones. docs/rules/render.md 「Spine 클립 커버리지」 I.

import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { installFakePixi, fakeViewCtx } from './fakepixi.js';
import { presetCamera } from '../../public/js/render/projection.js';
import { spineEntry, hasBackSpine } from '../../public/js/assets.js';
import { UF } from '../../shared/constants.js';
import { makeBattle } from '../helpers/battleHarness.js';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const assets = JSON.parse(readFileSync(path.join(ROOT, 'data/assets.json'), 'utf8'));
const LESSNG = 'char_4011_lessng';

let fake, UnitView;
before(async () => {
  fake = installFakePixi();
  ({ UnitView } = await import('../../public/js/render/units.js'));
});
after(() => fake.restore());

const tick = () => new Promise((r) => setImmediate(r));
const cam = () => presetCamera('normal', { width: 1280, height: 720 });
const store = () => ({
  picture: () => null,
  image: async () => null,
  hasBack: (id) => hasBackSpine(assets, id),
  spineEntry: (id, o) => spineEntry(assets, id, o),
  spine: { acquire: async (entry) => ({ animations: Object.keys(entry.animations || {}).map((name) => ({ name })) }), release() {} },
});
async function view(info = {}) {
  const v = new UnitView(fakeViewCtx(fake.P, { assets: store(), cam }), { id: 1, side: 'ally', kind: 'op', defId: LESSNG, spine: LESSNG, tier: 5, x: 5, y: 9, maxHp: 2000, dir: 'RIGHT', skillIndex: 1, ...info });
  await tick(); await tick();
  assert.ok(v.actor, 'Spine model built');
  return v;
}
const secs = (v, s, dt = 1 / 60) => { for (let i = 0; i < Math.round(s * 60); i++) v.update(dt, cam(), i * dt); };

test('止颂 S2: the sim\'s skill window from the deployment for its duration — Start_2, Skill_2_Idle, Skill_2_End as it ends, then Idle', async () => {
  const h = makeBattle({ timeLimit: 120, autoFinish: false, seed: 5, flags: { dpPerSec: 0, dpMax: 999 },
    units: [{ uid: 1, row: 9, col: 5, diy: { slot: 'chess_char_5_diy1_a', charId: LESSNG, skillIndex: 1, uniEquipId: null } }] });
  h.step();
  const u = h.unit(1);
  const dur = u.skill.duration;
  assert.ok(dur > 0 && h.eventsOf('skill').some((e) => e[1] === u.id && e[2] === 1), 'the skill goes on as he deploys');
  h.run(dur + 0.5);
  const off = h.eventsOf('skill').find((e) => e[1] === u.id && e[2] === 0);
  assert.ok(off, `the skill goes off ${dur} s later`);

  // the events in the sim's order: the skill (skill.reset) before the deployment
  const v = await view();
  v.setSkill(true);
  v.onDeploy();
  assert.equal(v.actor.current, 'Start_2', 'he comes in on the S2 mode\'s Born pair');
  secs(v, 1.2);
  assert.equal(v.actor.current, 'Skill_2_Idle', 'he rests in the S2 mode');
  v.setSkill(false);
  assert.equal(v.actor.current, 'Skill_2_End', 'the skin\'s mix back to Idle as the window ends');
  secs(v, 0.5);
  assert.equal(v.actor.current, 'Idle', 'then his plain idle');

  // a screen that comes in after the window: no UF.SKILL, the plain clips
  const late = await view();
  late.sync?.({ id: 1, x: 5, y: 9, hp: 2000, maxHp: 2000, sp: 0, spMax: 0, flags: 0, anim: 0 });
  secs(late, 0.2);
  assert.equal(late.actor.current, 'Idle', 'after the window: Idle');
  const during = await view();
  during.sync?.({ id: 1, x: 5, y: 9, hp: 2000, maxHp: 2000, sp: 0, spMax: 0, flags: UF.SKILL, anim: 0 });
  secs(during, 0.2);
  assert.equal(during.actor.current, 'Skill_2_Idle', 'inside the window: Skill_2_Idle');
});
