// test/render/aphris-clips.test.js — 谬因 (char_4229_aphris)'s S3 charge and facing-down S1 clips on the real manifest
// (docs/rules/render.md 「충전으로 여는 스킬」): the charge is a three-part channel over the sim's charge time — begin, loop, its
// end clip closing it — before the mode's Idle and attacks; S1 deployed facing down rests and attacks on the mode Sk1_Down's
// clips. Headless fake PIXI; the charge's length and the first attack come from a battle of her kit.

import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { installFakePixi, fakeViewCtx } from './fakepixi.js';
import { presetCamera } from '../../public/js/render/projection.js';
import { makeBattle } from '../helpers/battleHarness.js';

const ID = 'char_4229_aphris';
const RULE = 'docs/rules/render.md 「충전으로 여는 스킬」 (tools/assets/anim-keys.mjs `charge`, render/spine.js castCharge)';
const entry = JSON.parse(readFileSync(new URL('../../data/assets.json', import.meta.url), 'utf8')).chars[ID].spine.front;

let fake, UnitView;
before(async () => { fake = installFakePixi(); ({ UnitView } = await import('../../public/js/render/units.js')); });
after(() => fake.restore());

const tick = () => new Promise((r) => setImmediate(r));
const cam = () => presetCamera('normal', { width: 1280, height: 720 });

/** Her view with skill `i`, deployed facing `dir`. */
async function view(i, dir = 'RIGHT') {
  const assets = {
    picture: () => null, image: async () => null, spineEntry: () => entry,
    spine: { acquire: async () => ({ animations: Object.keys(entry.animations).map((name) => ({ name })) }), release() {} },
  };
  const v = new UnitView(fakeViewCtx(fake.P, { assets, cam }), { id: 7, side: 'ally', kind: 'op', defId: ID, spine: ID, tier: 6, x: 5, y: 5, maxHp: 1000, facing: 1, dir, skillIndex: i });
  await tick(); await tick();
  assert.ok(v.actor, 'Spine model built');
  v.dir = dir;
  return v;
}
/** Logs the clips actor `a` puts on its track or queues there, with the game time. */
function logged(a) {
  /** @type {[string, number][]} */
  const log = [];
  const st = a.spine.state, set = st.setAnimation, add = st.addAnimation;
  st.setAnimation = (n, c, l) => { log.push([c, a.clock]); return set(n, c, l); };
  st.addAnimation = (n, c, l, d) => { log.push([c, a.clock]); return add(n, c, l, d); };
  return log;
}
const run = (a, s, dt = 1 / 60) => { for (let t = 0; t < s - 1e-9; t += dt) a.update(dt); };
/** The fx of her S3's charge and the first swing after it, from a battle of her kit: { t, wait }. */
function charge() {
  const h = makeBattle({
    timeLimit: 900, autoFinish: false, seed: 5, flags: { dpInit: 99, dpPerSec: 0, dpMax: 999 },
    units: [{ uid: 1, diy: { slot: 6, charId: ID, skillIndex: 2 }, elite: true, row: 9, col: 2 }],
  });
  h.step();
  h.spawn('enemy_dummy', { pos: [4, 9] });
  h.unit(1).skill.gainSp(999);
  let at = null;
  for (let i = 0; i < 30 * 8; i++) {
    const n = h.events.length;
    h.step();
    for (const e of h.events.slice(n)) {
      if (e[1] === 'kitHit' && e[4]?.k === 'aphris:s3charge') at = { t: e[4].t, time: h.b.time };
      if (at && e[0] === 'swing' && e[1] === h.unit(1).id) return { t: at.t, wait: h.b.time - at.time };
    }
  }
  return null;
}

test('S3: the charge plays its begin, its loop and its end inside the charge time, then the mode\'s Idle; the first attack is not lost', async () => {
  const c = charge();
  assert.ok(c, 'the kit charges, then attacks');
  assert.equal(c.t, 3);
  assert.ok(c.wait >= c.t - 1e-6, `no attack before the charge ends (${c.wait})`);
  for (const [dir, x] of [['RIGHT', ''], ['DOWN', 'Down_']]) {
    const v = await view(2, dir), a = v.actor;
    a.setSkill(true, null, 1, true);
    const seq = logged(a), t0 = a.clock;
    v.onSkillCharge(c.t);
    run(a, 4);
    assert.deepEqual(seq.map((s) => s[0]).filter((n) => /Charge/.test(n)), [`Skill_${x}3_Charge_Begin`, `Skill_${x}3_Charge_Loop`, `Skill_${x}3_Charge_End`], `${dir}: ${RULE}`);
    const at = (n) => seq.find((s) => s[0] === n)?.[1] - t0;
    assert.ok(Math.abs(at(`Skill_${x}3_Charge_End`) - (3 - 0.267)) < 0.04, `${dir}: the end clip closes the 3 s`);
    assert.ok(Math.abs(at(`Skill_${x}3_Idle`) - 3) < 0.04, `${dir}: the mode's Idle at 3 s`);
    // the swing of the tick the charge ends, this clock a frame behind
    const w = await view(2, dir);
    w.onSkillCharge(c.t);
    run(w.actor, 2.97);
    assert.ok(w.actor.swing(0.5), `${dir}: the first attack swings`);
    assert.equal(w.actor.current, `Skill_${x}3_Loop`);
  }
});

test('S3: a stun inside the charge goes back to its loop, without the begin clip, and the end clip follows the charge', async () => {
  const a = await view(2).then((v) => { v.onSkillCharge(3); return v.actor; });
  run(a, 1);
  a.setBase('stun', 'fall');
  run(a, 1);
  const seq = logged(a), t0 = a.clock;
  a.setBase('idle');
  run(a, 2);
  assert.deepEqual(seq.map((s) => s[0]), ['Skill_3_Charge_Loop', 'Skill_3_Charge_End', 'Skill_3_Idle']);
  assert.ok(Math.abs(seq[1][1] - t0 - 1) < 0.04, `the end clip as the charge ends (${seq[1][1] - t0})`);
});

test('S1: she rests and attacks on the clips of the way she was deployed, both turns of each', async () => {
  for (const [dir, x] of [['RIGHT', ''], ['DOWN', 'Down_']]) {
    const v = await view(0, dir), a = v.actor;
    a.setSkill(true, null, 1, true);
    assert.equal(a.current, `Skill_${x}1_Begin`, dir);
    run(a, 1);
    assert.equal(a._baseName(), `Skill_${x}1_Idle`, `${dir}: ${RULE}`);
    const seen = new Set();
    for (const r of [0, 0.99]) { a.altRandom = () => r; assert.ok(a.swing(0.433)); seen.add(a.current); run(a, 3.2); }
    assert.deepEqual([...seen].sort(), [`Skill_${x}1_Loop_A`, `Skill_${x}1_Loop_B`], dir);
  }
});
