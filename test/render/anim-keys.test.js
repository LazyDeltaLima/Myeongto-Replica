// test/render/anim-keys.test.js — render roles from the client's clip keys (tools/assets/anim-keys.mjs, docs/rules/render.md
// 「Spine 클립 커버리지」 J). The keys themselves are client-only (.cache/anim-keys.json, never tracked); these records are made up
// in their shape: an ability's key goes through its mode's pairs and the skin's key table, the skin's mix clips open and close
// a spell of attacks, the modes around a skill's own give its opening / closing clip, a skill without a clip of its own
// attacks with the plain clip.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { keyRoles, attackAbility, overlayKeyRoles, tokenKeyRoles } from '../../tools/assets/anim-keys.mjs';
import { putCombat } from '../../tools/assets/anim-overrides.mjs';
import { namesAll } from '../../tools/assets/spine.mjs';

const clips = (...n) => Object.fromEntries(n.map((x) => [x, 1]));

test('without the key table every committed operator role is kept: each name it holds is a clip of its model', () => {
  // fetch-assets on a machine without .cache/anim-keys.json keeps a model's committed roles only when namesAll finds
  // every name among its clips; a word that is no clip (a facing clip's `by`) would send it back to the name guess.
  const { chars } = JSON.parse(readFileSync(new URL('../../data/assets.json', import.meta.url), 'utf8'));
  const lost = [];
  for (const [id, c] of Object.entries(chars)) {
    for (const [side, s] of Object.entries(c.spine || {})) {
      if (!s.anims) continue;
      const miss = namesAll(s.anims).filter((n) => !Object.hasOwn(s.animations || {}, n));
      if (miss.length) lost.push(`${id} ${side}: ${[...new Set(miss)].join(', ')}`);
    }
  }
  assert.deepEqual(lost, []);
});

test('Idle / Born / Die and the attack through the skin key table; mix clips open and close the attack', () => {
  const op = {
    skin: { keys: { Born: 'Start', Attack: 'Attack_Loop' }, mix: [['Idle', 'Attack_Loop', 'Attack_Begin'], ['Attack_Loop', 'Idle', 'Attack_End']] },
    modes: [{ name: 'Default', pairs: {}, abilities: { 'Body/Attack': { key: 'Attack' } } }],
    skills: [],
  };
  const r = keyRoles(op, clips('Idle', 'Start', 'Die', 'Attack_Begin', 'Attack_Loop', 'Attack_End'));
  assert.deepEqual([r.idle, r.deploy, r.die], ['Idle', 'Start', 'Die']);
  // the mix begin plays when the attack clip follows Idle itself: a swing from rest (`attackBegin`)
  assert.deepEqual(r.attack, { begin: 'Attack_Begin', loop: 'Attack_Loop', end: 'Attack_End', attackBegin: 'Attack_Begin' });
});

test('澄闪: the skin mix clips around a plain Attack and between the S1 mode\'s Skill_Idle and Skill_Attack frame a spell of attacks', () => {
  // the client's record in its shape (anim_keys.py): Default attacks with Attack, S1 with Skill_Attack resting on Skill_Idle;
  // SpineAnimator.TryApplyCustomMixAnimSettings plays the mix clip when the current clip is the row's source
  const op = {
    skin: { keys: { Born: 'Start' }, mix: [['Idle', 'Attack', 'Attack_Start'], ['Attack', 'Idle', 'Attack_End'], ['Skill_Idle', 'Skill_Attack', 'Skill_Start'], ['Skill_Attack', 'Skill_Idle', 'Skill_End']] },
    modes: [
      { name: 'Default', pairs: {}, abilities: { 'Body/Attack': { key: 'Attack' } } },
      { name: 'S1', pairs: { Idle: 'Skill_Idle' }, abilities: { 'Body/Attack': { key: 'Skill_Attack' } } },
    ],
    skills: [{ id: 'skchr_gdglow_1', mode: 1, abilities: {} }],
  };
  const dur = clips('Idle', 'Start', 'Die', 'Attack', 'Attack_Start', 'Attack_End', 'Skill_Idle', 'Skill_Attack', 'Skill_Start', 'Skill_End');
  const r = keyRoles(op, dur);
  assert.deepEqual(r.attack, { begin: 'Attack_Start', loop: 'Attack', end: 'Attack_End', attackBegin: 'Attack_Start' });
  assert.deepEqual([r.skills[0].loop, r.skills[0].idle, r.skills[0].attackBegin, r.skills[0].attackEnd, r.skills[0].begin ?? null, r.skills[0].end ?? null],
    ['Skill_Attack', 'Skill_Idle', 'Skill_Start', 'Skill_End', null, null]);
  // the name guess takes the plain Attack without begin / end: the keys fill them (render/spine.js swing / update)
  const guess = { attack: { begin: null, loop: 'Attack', end: null }, skills: { 0: { loop: 'Skill_Attack', index: 0 } } };
  const a = overlayKeyRoles(guess, r, 'char_x');
  assert.deepEqual(a.attack, { begin: 'Attack_Start', loop: 'Attack', end: 'Attack_End', attackBegin: 'Attack_Start' });
  assert.equal(a.skills[0].attackBegin, 'Skill_Start');
  // a ThreePart first-attack begin is no swing from rest: the table row (putFirst) marks it `firstBegin`, nothing `attackBegin`
  const three = { ...op, modes: [{ name: 'Default', pairs: {}, abilities: { 'Body/Attack': { key: 'Attack', three: { begin: 'Attack_Start', oneshot: 'Attack', first: true } } } }], skills: [] };
  const t = keyRoles(three, dur);
  assert.equal(t.attack.attackBegin, undefined);
  const ta = overlayKeyRoles({ attack: { begin: null, loop: 'Attack', end: null }, skills: {} }, t, 'char_x').attack;
  assert.deepEqual([ta.firstBegin, ta.attackBegin], [true, undefined]);
});

test('a ThreePart attack: its first-attack begin and, without an _endAnim, its ability\'s end key', () => {
  const op = {
    skin: { keys: {}, mix: [] },
    modes: [{ name: 'Default', pairs: {}, abilities: { 'Body/Attack': { key: '', end: 'Attack_End', three: { begin: 'Attack_Begin', oneshot: 'Attack', end: null, first: 1 } } } }],
    skills: [],
  };
  const r = keyRoles(op, clips('Idle', 'Attack_Begin', 'Attack', 'Attack_End'));
  assert.deepEqual(r.attack, { begin: 'Attack_Begin', loop: 'Attack', end: 'Attack_End', firstBegin: true });
});

test('skills: the modes around a `<stem>Loop` mode give its opening and closing clips (타락사쿰 S1_FlyStart, S1_FlyLoop, S1_FlyEnd)', () => {
  const op = {
    skin: { keys: {}, mix: [] },
    modes: [
      { name: 'Default', pairs: {}, abilities: { 'Body/Attack': { key: 'Attack' } } },
      { name: 'S1_FlyStart', pairs: { Die: 'Skill_Die' }, abilities: { 'Body/Attack': { key: 'Skill_1_Begin' } } },
      { name: 'S1_FlyLoop', pairs: { Die: 'Skill_Die', Idle: 'Skill_1_Loop' }, abilities: { 'Body/Attack': { key: '' } } },
      { name: 'S1_FlyEnd', pairs: { Die: 'Skill_Die', Idle: 'Skill_1_Loop' }, abilities: { 'Body/Attack': { key: 'Skill_1_End' } } },
    ],
    skills: [{ id: 's1', abilities: {} }, { id: 'common', abilities: {} }],
  };
  const r = keyRoles(op, clips('Idle', 'Attack', 'Skill_Die', 'Skill_1_Begin', 'Skill_1_Loop', 'Skill_1_End'));
  assert.equal(r.skills[0].begin, 'Skill_1_Begin');
  assert.equal(r.skills[0].end, 'Skill_1_End');
  assert.equal(r.skills[0].loop, 'Skill_1_Loop');
});

test('skills: a mode attack with its Idle pair, a channel on the skill, a clip-less skill, the modes around a skill', () => {
  const op = {
    skin: { keys: {}, mix: [['Idle', 'Skill_1_Idle', 'Skill_1_Begin'], ['Skill_1_Idle', 'Idle', 'Skill_1_End']] },
    modes: [
      { name: 'Default', pairs: {}, abilities: { 'Body/Attack': { key: 'Attack' } } },
      { name: 'S1', pairs: { Idle: 'Skill_1_Idle' }, abilities: { 'Body/Attack': { key: 'Skill_1_Loop' } } },
      { name: 'S3_TakeOff', pairs: {}, abilities: { 'Body/Attack': { key: 'Skill_3_Begin' } } },
      { name: 'S3', pairs: { Attack: 'Skill_3_Loop' }, abilities: { 'Body/Attack': { key: 'Attack' } } },
      { name: 'S3_Landing', pairs: {}, abilities: { 'Body/Attack': { key: 'Skill_3_End' } } },
    ],
    skills: [
      { id: 's1', abilities: {} },
      { id: 's2', abilities: { '': { chan: { begin: 'Skill_2_Begin', loop: 'Skill_2_Loop', end: 'Skill_2_End' } } } },
      { id: 's3', abilities: {} },
    ],
  };
  const r = keyRoles({ ...op, skills: [...op.skills, { id: 'common', abilities: {} }] },
    clips('Idle', 'Attack', 'Skill_1_Begin', 'Skill_1_Loop', 'Skill_1_End', 'Skill_1_Idle', 'Skill_2_Begin', 'Skill_2_Loop', 'Skill_2_End', 'Skill_3_Begin', 'Skill_3_Loop', 'Skill_3_End'));
  assert.deepEqual(r.skills[0], { begin: 'Skill_1_Begin', loop: 'Skill_1_Loop', end: 'Skill_1_End', idle: 'Skill_1_Idle', index: 0, endMix: 'Skill_1_End' }, 'its end is the skin mix back to Idle: endMix');
  assert.deepEqual(r.skills[1], { begin: 'Skill_2_Begin', loop: 'Skill_2_Loop', end: 'Skill_2_End', idle: null, index: 1 });
  assert.deepEqual(r.skills[2], { begin: 'Skill_3_Begin', loop: 'Skill_3_Loop', end: 'Skill_3_End', idle: null, index: 2 });
  assert.equal(r.skills[3].via, 'attack', 'a skill with no clip of its own and no mode attacks with the plain clip');
  assert.equal(r.skills[3].loop, null);
});

test('a key the skeleton lacks gives no clip; the attack ability is the direct one, else the shallowest named attack', () => {
  const op = { skin: { keys: {}, mix: [] }, modes: [{ name: 'Default', pairs: {}, abilities: { 'Body/Attack': { key: 'Attack' } } }], skills: [] };
  assert.equal(keyRoles(op, clips('Idle')).attack, null);
  assert.equal(attackAbility({ 'Body/Attack': { key: '' }, 'Body/Attack/Attack_B': { key: 'B' }, 'Body/Attack/Attack_A': { key: 'A' } }).key, 'A');
  assert.equal(attackAbility({ 'Body/M2Attack/Normal': { key: 'N' }, 'Body/Talents/1': { key: 'T' } }).key, 'N');
});

test('a mode ThreePart\'s first-attack begin and spell end; a skill\'s own ThreePart; a closing ability; a cast before a mode attack', () => {
  const op = {
    skin: { keys: {}, mix: [] },
    modes: [
      { name: 'Default', pairs: {}, abilities: { 'Body/Attack': { key: 'Attack' } } },
      { name: 'S1', pairs: {}, abilities: { 'Body/Attack': { key: '', end: 'Skill_1_End', three: { begin: 'Skill_1_Begin', oneshot: 'Skill_1_Loop', end: null, first: 1 } } } },
      { name: 'S3', pairs: { Idle: 'Skill_3_Idle' }, abilities: { 'Body/Attack': { key: 'Skill_3_Loop' } } },
    ],
    skills: [
      { id: 's1', abilities: {} },
      { id: 's2', abilities: { '': { key: '', three: { begin: 'Skill_2_Begin', oneshot: 'Skill_2_Loop', end: null, first: 0 } } } },
      { id: 's3', abilities: { CastAnimation: { key: 'Skill_3_Begin', end: 'Skill_3_Idle' } } },
      { id: 's4', begin: 'Skill_4_Begin', abilities: { 'Multi/Damage': { key: 'Skill_4_Loop' }, EndAttack: { key: 'Skill_4_End' } } },
    ],
  };
  const r = keyRoles(op, clips('Idle', 'Attack', 'Skill_1_Begin', 'Skill_1_Loop', 'Skill_1_End', 'Skill_2_Begin', 'Skill_2_Loop',
    'Skill_3_Begin', 'Skill_3_Loop', 'Skill_3_Idle', 'Skill_4_Begin', 'Skill_4_Loop', 'Skill_4_End'));
  assert.deepEqual([r.skills[0].begin, r.skills[0].loop, r.skills[0].end, r.skills[0].firstAttackBegin], [null, 'Skill_1_Loop', 'Skill_1_End', 'Skill_1_Begin'],
    'a ThreePart begin opens the first attack only; with no idle its end key closes the attacks');
  assert.deepEqual([r.skills[1].begin, r.skills[1].loop], ['Skill_2_Begin', 'Skill_2_Loop']);
  assert.deepEqual([r.skills[2].begin, r.skills[2].loop, r.skills[2].idle], ['Skill_3_Begin', 'Skill_3_Loop', 'Skill_3_Idle'],
    'a one-shot cast that ends in the mode\'s Idle pair opens the skill; the mode attack is the loop');
  assert.deepEqual([r.skills[3].begin, r.skills[3].loop, r.skills[3].end], ['Skill_4_Begin', 'Skill_4_Loop', 'Skill_4_End'], 'an End ability closes the skill');
});

test('a channel holding the mode\'s Idle beside a clip ability; a held default mode; facing modes; an emitted opening clip', () => {
  const op = {
    skin: { keys: {}, mix: [] },
    modes: [
      { name: 'Default', pairs: {}, abilities: { 'Body/Attack': { key: 'Attack' } } },
      { name: 'S1', pairs: { Idle: 'Idle_2', Attack: 'Attack_2' }, abilities: { 'Body/Attack': { key: 'Attack' } } },
      { name: 'S2(U)', pairs: { Attack: 'Skill_Loop_Up' }, abilities: { 'Body/Attack': { key: 'Attack' } } },
      { name: 'S2(LR)', pairs: { Attack: 'Skill_Loop' }, abilities: { 'Body/Attack': { key: 'Attack' } } },
      { name: 'S3', pairs: { Idle: 'Skill_3_Idle' }, abilities: {} },
      { name: 'S4', pairs: { Attack: 'Skill_4_Loop' }, abilities: { 'Body/Attack': { key: 'Attack' } } },
    ],
    skills: [
      { id: 's1', defaultMode: 1, abilities: {} },
      { id: 's2', abilities: {} },
      { id: 's3', abilities: { '': { chan: { begin: 'Skill_3_Begin', loop: 'Skill_3_Idle', end: 'Skill_3_End' } }, SpawnAnim: { key: 'Skill_3_Attack' } } },
      { id: 's4', abilities: { Damage: { key: '', emit: ['Idle', 'Start_4'] } } },
    ],
  };
  const front = keyRoles(op, clips('Idle', 'Attack', 'Idle_2', 'Attack_2', 'Skill_Loop', 'Skill_3_Begin', 'Skill_3_Idle', 'Skill_3_End', 'Skill_3_Attack', 'Skill_4_Loop', 'Start_4'));
  assert.equal(front.skills[0].via, 'attack', 'the default mode a skill holds from the deployment is not its clip (EQUIP_ROLES)');
  assert.equal(front.skills[1].loop, 'Skill_Loop', 'the side facing mode on the front skeleton');
  assert.equal(keyRoles(op, clips('Idle', 'Attack', 'Skill_Loop_Up')).skills[1].loop, 'Skill_Loop_Up', 'the up one on the back');
  assert.deepEqual([front.skills[2].begin, front.skills[2].loop, front.skills[2].end, front.skills[2].idle], ['Skill_3_Begin', 'Skill_3_Attack', 'Skill_3_End', 'Skill_3_Idle']);
  assert.deepEqual([front.skills[3].begin, front.skills[3].loop], ['Start_4', 'Skill_4_Loop']);
});

test('overlayKeyRoles: every skill from the keys but the held ones', () => {
  const op = {
    skin: { keys: {}, mix: [] },
    modes: [{ name: 'Default', pairs: {}, abilities: { 'Body/Attack': { key: 'Attack' } } }, { name: 'S2', pairs: {}, abilities: { 'Body/Attack': { key: 'Skill_2' } } }],
    skills: [{ id: 's1', abilities: {} }, { id: 's2', abilities: {} }, { id: 's3', abilities: { '': { key: 'Skill_3' } } }],
  };
  const dur = clips('Idle', 'Attack', 'Skill_2', 'Skill_3', 'Skill_1');
  const guess = () => ({ attack: { begin: null, loop: 'Attack', end: null }, skills: { 0: { loop: 'Skill_1', index: 0 }, 1: { loop: 'Skill_3', index: 1 }, 2: { loop: 'Skill_2', index: 2 } } });
  const a = overlayKeyRoles(guess(), keyRoles(op, dur), 'char_x');
  assert.deepEqual([a.skills[0].via, a.skills[1].loop, a.skills[2].loop], ['attack', 'Skill_2', 'Skill_3']);
});

test('a Combat ability\'s own `_upAnimKey` goes with its clip (霜叶): the Back model\'s role only, kept by name', () => {
  const body = { 'Body/Attack': { key: 'Attack' }, 'Body/Combat': { key: 'Combat', up: 'Combat_Up', down: 'Combat_Down' } };
  const op = { skin: { keys: {}, mix: [] }, modes: [{ name: 'Default', pairs: {}, combat: 'Body/Combat', abilities: body }], skills: [] };
  const r = keyRoles(op, clips('Idle', 'Die', 'Attack', 'Combat', 'Combat_Up'));
  assert.deepEqual(r.tables.combat.attack, { loop: 'Combat', up: 'Combat_Up' });
  const a = overlayKeyRoles({ attack: { begin: null, loop: 'Attack', end: null } }, r, 'char_x');
  assert.deepEqual(a.attack.combat, { loop: 'Combat', up: 'Combat_Up' });
  assert.deepEqual(putCombat({ attack: {} }, { attack: { loop: 'Combat', up: 'Combat_Up' } }, ['Combat']).attack.combat, { loop: 'Combat' }, 'a model without the clip');
});

test('table rows from the keys: turns, the blocked-enemy clip, facing up, the held mode, the skill mode\'s pairs, first begins', () => {
  const op = {
    skin: { keys: { Attack_1: 'Attack_A', Attack_2: 'Attack_B' }, mix: [] },
    modes: [
      { name: 'Default', pairs: {}, combat: 'Body/Combat', abilities: {
        'Body/Attack': { key: '', group: { of: ['Body/Attack/a', 'Body/Attack/b', 'Body/Attack/a'], method: 0, diff: 1 } },
        'Body/Attack/a': { key: 'Attack_1', up: 'Attack_Up' }, 'Body/Attack/b': { key: 'Attack_2' }, 'Body/Combat': { key: 'Combat' } } },
      { name: 'S1', pairs: { Die: 'Skill_1_Die', Stun: 'Die' }, combat: 'Body/Combat', abilities: {
        'Body/Attack': { key: '', group: { of: ['Body/Attack/x', 'Body/Attack/y'], method: 1, diff: 0 } },
        'Body/Attack/x': { key: 'Skill_1_A' }, 'Body/Attack/y': { key: 'Skill_1_B' },
        'Body/Combat': { key: '', group: { of: ['Body/Combat/c', 'Body/Combat/d'], method: 0, diff: 0 } },
        'Body/Combat/c': { key: 'Combat_A' }, 'Body/Combat/d': { key: 'Combat_B' } } },
      { name: 'S2', pairs: { Born: 'Start_2', Idle: 'Idle_2' }, abilities: { 'Body/Attack': { key: 'Attack_S2', src: 'Attack_S2', turns: { anims: ['Attack_S2', 'Attack_S3'], loop: 0 } } } },
      { name: 'S3_TakeOff', pairs: {}, abilities: { 'Body/Attack': { key: 'Skill_3_Begin' } } },
      { name: 'S4', pairs: { Idle: 'Skill_4_Idle' }, abilities: { 'Body/Attack': { key: '' } } },
    ],
    skills: [
      { id: 's1', mode: 1, abilities: {} },
      { id: 's2', defaultMode: 2, abilities: {} },
      { id: 's3', defaultMode: 3, abilities: {} },
      { id: 's4', mode: 4, abilities: { '': { chan: { begin: 'Skill_4_Begin', loop: 'Skill_4_Loop', end: 'Skill_4_End' } } } },
    ],
  };
  const dur = clips('Idle', 'Die', 'Attack_A', 'Attack_B', 'Attack_Up', 'Combat', 'Skill_1_A', 'Skill_1_B', 'Combat_A', 'Combat_B', 'Skill_1_Die',
    'Start_2', 'Idle_2', 'Attack_S2', 'Attack_S3', 'Skill_3_Begin', 'Skill_4_Begin', 'Skill_4_Loop', 'Skill_4_End', 'Skill_4_Idle');
  const r = keyRoles(op, dur);
  const t = r.tables;
  assert.deepEqual(t.alts.Attack_A, { alts: ['Attack_A', 'Attack_B'], pick: 'other' }, 'a random group never twice the same clip; a child twice counts once');
  assert.deepEqual(t.alts.Skill_1_A, { alts: ['Skill_1_A', 'Skill_1_B'], pick: 'loop', from: 1 }, 'a Loop group starts from its second child');
  assert.equal(t.combat.attack, 'Combat');
  assert.deepEqual(t.combat.skills[0], { alts: ['Combat_A', 'Combat_B'], pick: 'random' }, 'a combat group: its children');
  assert.equal(t.up.attack, 'Attack_Up');
  assert.deepEqual(t.equip[1], { deploy: 'Start_2', idle: 'Idle_2', attack: { begin: null, loop: 'Attack_S2', end: null, alts: ['Attack_S2', 'Attack_S3'], pick: 'loop' } },
    'the held mode\'s Born / Idle and its emitter turns');
  assert.deepEqual(t.equip[2], { deploy: 'Skill_3_Begin' }, 'a take-off default mode: its one attack is the deploy clip');
  assert.deepEqual(t.states[0], { die: 'Skill_1_Die' }, 'a Stun→Die pair is not drawn');
  assert.equal(r.skills[3].stance, true, 'a channel skill whose mode attacks with no clip keeps it on');
  const a = overlayKeyRoles({ attack: { begin: null, loop: 'Attack_A', end: null }, skills: { 0: { index: 0 }, 1: { index: 1 }, 2: { index: 2 }, 3: { index: 3 } } }, r, 'char_x');
  assert.deepEqual([a.attack.alts, a.attack.combat, a.attack.up], [['Attack_A', 'Attack_B'], { loop: 'Combat' }, 'Attack_Up']);
  assert.deepEqual(Object.keys(a.equip), ['1', '2']);
  const b = overlayKeyRoles({ attack: { begin: null, loop: 'Skill_1_A', end: null } }, r, 'char_x');
  assert.equal(b.attack.combat, undefined, 'the attack role\'s rows only where the keys\' attack is the resolver\'s');
  assert.deepEqual(overlayKeyRoles({ attack: { begin: null, loop: 'Attack_A', end: null } }, r, 'char_x').attack.combat, { loop: 'Combat' },
    'a model without skill roles still takes the attack role\'s rows');
});

test('facing down: ability down keys and ThreePart / channel `_down` bundles by their `by`, a skill\'s down begin and down mode', () => {
  const op = {
    skin: { keys: {}, mix: [['Attack_Down', 'Idle', 'Attack_Down_End'], ['Attack', 'Idle', 'Attack_End'], ['Skill_2_Down_Idle', 'Idle', 'Skill_2_Down_End']] },
    modes: [
      { name: 'Default', pairs: {}, abilities: {
        'Body/Attack': { key: 'Attack', end: 'Idle', down: 'Attack_Down', dby: 'face' },
        'Body/Combat': { key: '', three: { begin: 'Combat_Begin', oneshot: 'Combat', end: null, first: 0,
          down: { begin: 'Combat_Down_Begin', oneshot: 'Combat_Down', end: null, by: 'face' } } },
      } },
      { name: 'S2', pairs: { Idle: 'Skill_2_Idle' }, abilities: { 'Body/Attack': { key: 'Skill_2_Loop' }, 'Body/Attack/Far': { key: 'Skill_2_Far' } } },
      { name: 'S2[Down]', pairs: { Idle: 'Skill_2_Down_Idle' }, abilities: { 'Body/Attack': { key: 'Skill_2_Down_Loop' }, 'Body/Attack/Far': { key: 'Skill_2_Down_Far' } } },
    ],
    skills: [
      { id: 's1', abilities: { '': { key: '', chan: { begin: 'Skill_1_Begin', loop: 'Skill_1_Loop', end: 'Skill_1_End',
        down: { begin: 'Skill_1_Down_Begin', loop: 'Skill_1_Down_Loop', end: 'Skill_1_Down_End', by: 'deploy' } } } } },
      { id: 's2', begin: 'Skill_2_Begin', beginDown: 'Skill_2_Down_Begin', downMode: 2, downBy: 'deploy', abilities: {} },
    ],
  };
  const dur = clips('Idle', 'Attack', 'Attack_End', 'Attack_Down', 'Attack_Down_End', 'Combat_Begin', 'Combat', 'Combat_Down_Begin', 'Combat_Down',
    'Skill_1_Begin', 'Skill_1_Loop', 'Skill_1_End', 'Skill_1_Down_Begin', 'Skill_1_Down_Loop', 'Skill_1_Down_End',
    'Skill_2_Begin', 'Skill_2_Loop', 'Skill_2_Idle', 'Skill_2_Far', 'Skill_2_Down_Begin', 'Skill_2_Down_Loop', 'Skill_2_Down_Idle', 'Skill_2_Down_End', 'Skill_2_Down_Far');
  const r = keyRoles(op, dur);
  assert.deepEqual(r.attackDown, { by: 'face', map: { Attack: 'Attack_Down', Attack_End: 'Attack_Down_End', Combat_Begin: 'Combat_Down_Begin', Combat: 'Combat_Down' } },
    'the mode\'s abilities, with the skin\'s mix out of the down loop; an end key Idle maps nothing');
  assert.deepEqual(r.skills[0].down, { by: 'deploy', map: { Skill_1_Begin: 'Skill_1_Down_Begin', Skill_1_Loop: 'Skill_1_Down_Loop', Skill_1_End: 'Skill_1_Down_End' } });
  const s2 = r.skills[1];
  assert.equal(s2.begin, 'Skill_2_Begin');
  assert.equal(s2.beginDown, 'Skill_2_Down_Begin');
  assert.deepEqual(s2.downMode, { by: 'deploy', loop: 'Skill_2_Down_Loop', idle: 'Skill_2_Down_Idle', end: 'Skill_2_Down_End',
    swap: { Skill_2_Loop: 'Skill_2_Down_Loop', Skill_2_Far: 'Skill_2_Down_Far' } }, 'the down mode keeps the prefab\'s begin; its abilities swap path by path');
  const a = overlayKeyRoles({ attack: { begin: null, loop: 'Attack', end: null }, skills: { 0: { index: 0 }, 1: { index: 1 } } }, r, 'char_x');
  assert.deepEqual(a.attack.down, r.attackDown);
  assert.deepEqual([a.skills[1].beginDown, a.skills[1].downMode], [s2.beginDown, s2.downMode]);
  assert.deepEqual(a.skills[0].down, r.skills[0].down);
});

test('a facing-down end only the skin\'s mix table names is the role\'s endDown (클로저 S2): no end facing right', () => {
  const op = {
    modes: [{ name: 'Default', pairs: {}, abilities: { 'Body/Attack': { key: 'Attack' } } },
      { name: 'S2', pairs: { Idle: 'Skill_2_Idle' }, abilities: { 'Body/Attack': { key: '', dby: 'face', downEnd: 'Skill_Down_2_Idle', end: 'Idle', three: { begin: null, end: null, first: 0, oneshot: 'Skill_2_Loop', down: { begin: null, end: null, by: 'face', oneshot: 'Skill_Down_2_Loop' } } } } }],
    skills: [{ id: 's2', mode: 1, begin: 'Skill_2_Begin', abilities: {} }],
    skin: { keys: {}, mix: [['Skill_Down_2_Idle', 'Idle', 'Skill_Down_2_End'], ['Skill_Down_2_Loop', 'Idle', 'Skill_Down_2_End']] },
  };
  const r = keyRoles(op, clips('Idle', 'Attack', 'Skill_2_Begin', 'Skill_2_Loop', 'Skill_2_Idle', 'Skill_2_End', 'Skill_Down_2_Loop', 'Skill_Down_2_Idle', 'Skill_Down_2_End'));
  assert.equal(r.skills[0].end, null);
  assert.equal(r.skills[0].endDown, 'Skill_Down_2_End');
});

test('a respawn mode named `<mode>_Reborn` (Mon3tr S3): the skill attacks, rests, lands and falls in it, the prefab\'s default mode or not', () => {
  const op = {
    skin: { keys: { Born: 'Start' }, mix: [] },
    modes: [
      { name: 'Default', pairs: {}, abilities: { 'Body/Attack': { key: 'Attack', end: 'Idle' } } },
      { name: 'S3', pairs: {}, abilities: { 'Body/Attack': { key: 'Attack', end: 'Idle' } } },
      { name: 'S3_Restore', pairs: {}, abilities: { 'Body/Attack': { key: 'Attack', end: 'Idle' } } },
      { name: 'S3_Reborn', pairs: { Born: 'Skill_3_ReStart', Idle: 'Skill_3_Idle', Die: 'Skill_3_End', Stun: 'Die' }, combat: 'Body/Combat',
        abilities: { 'Body/Attack': { key: 'Skill_3_Loop', end: 'Idle' }, 'Body/Combat': { key: 'Skill_3_Loop', end: 'Idle' } } },
    ],
    skills: [{ id: 's1', abilities: {} }, { id: 's2', abilities: {} },
      { id: 's3', defaultMode: 1, abilities: { Respawn: { key: 'Skill_3_Begin' }, RespawnEnd: { key: '', emit: ['Skill_3_End'], emitOn: [4], pre: 0.05 } } }],
  };
  const r = keyRoles(op, clips('Idle', 'Die', 'Start', 'Attack', 'Skill_3_Begin', 'Skill_3_Loop', 'Skill_3_Idle', 'Skill_3_End', 'Skill_3_ReStart'));
  assert.deepEqual([r.skills[2].begin, r.skills[2].loop, r.skills[2].idle], ['Skill_3_Begin', 'Skill_3_Loop', 'Skill_3_Idle'], r.why[2]);
  // its closing ability RespawnEnd has no key of its own (an EmptyAnimatedAbility): the clip it emits on its spell is the end
  assert.equal(r.skills[2].end, 'Skill_3_End', r.why[2]);
  // … on its spell (ON_SPELL_ON), its `_preDelay` after the skill's off (render/spine.js _skillEnd)
  assert.equal(r.skills[2].endAt, 0.05);
  const at = (emitOn) => { const o = structuredClone(op); o.skills[2].abilities.RespawnEnd.emitOn = emitOn; return o; };
  assert.equal(keyRoles(at([2]), clips('Idle', 'Die', 'Start', 'Attack', 'Skill_3_Begin', 'Skill_3_Loop', 'Skill_3_Idle', 'Skill_3_End', 'Skill_3_ReStart')).skills[2].endAt, undefined, 'ON_CAST_START: as the skill ends');
  assert.throws(() => keyRoles(at([3]), clips('Idle', 'Skill_3_End')), /emitted on ability event 3/, 'an event the renderer does not time stops the build');
  assert.deepEqual(r.tables.states[2], { die: 'Skill_3_End', deploy: 'Skill_3_ReStart' }, 'the respawn mode\'s Born / Die pairs; Stun→Die not drawn');
});

test('a summon\'s prefab modes: the Default mode rests on its pair, the others are forms with their switch and birth clips', () => {
  // the shape of 缪尔赛思's 流形 (token prefab: Recharge first — the puddle a knock-out falls into —, Default, Melee, Range)
  const tok = {
    modes: [
      { name: 'Recharge', pairs: { Idle: 'Idle_2' } },
      { name: 'Default', pairs: { Die: 'Stun', Idle: 'Idle_1' }, attackKey: 'Attack' },
      { name: 'Melee', pairs: { Attack: 'A_Attack', Combat: 'A_Combat', Idle: 'A_Idle', Stun: 'A_Stun' }, attackKey: 'Attack', combatKey: 'Combat' },
      { name: 'Melee_S3', pairs: { Attack: 'A_Attack', Combat: 'A_Combat', Idle: 'A_Idle', Stun: 'A_Stun' }, attackKey: 'Attack', combatKey: 'Combat' },
    ],
    skin: { keys: { ReBorn: 'Start' }, mix: [['Idle_1', 'Idle_2', 'Die'], ['A_Idle', 'Idle_2', 'A_Die']] },
    die: { Recharge: 'Die', Default: 'Stun', Melee: 'Die', Melee_S3: '' },
    switches: [{ key: 'Change_A', to: [3, 2] }, { key: 'A_Start', to: [3, 2], from: 'Recharge' }, { key: 'ReBorn', to: [1], from: 'Recharge' }],
  };
  const r = tokenKeyRoles(tok, clips('Idle_1', 'Idle_2', 'Start', 'Attack', 'Die', 'Stun', 'A_Idle', 'A_Attack', 'A_Combat', 'A_Stun', 'A_Die', 'A_Start', 'Change_A'));
  assert.equal(r.base.idle, 'Idle_1');
  assert.deepEqual(Object.keys(r.tmodes), ['Melee', 'Melee_S3'], 'not the puddle (Recharge), not the Default mode');
  assert.deepEqual(r.tmodes.Melee, {
    change: 'Change_A',
    roles: { idle: 'A_Idle', attack: { begin: null, loop: 'A_Attack', end: null, combat: { loop: 'A_Combat' } }, stun: { begin: null, loop: 'A_Stun', end: null }, die: 'Die', deploy: 'A_Start' },
  });
  // the Die key's clip per mode (anim_keys.py `die`), not the mix into the puddle; '' = none
  assert.deepEqual([r.base.die, r.tmodes.Melee_S3.roles.die], ['Stun', '']);
  assert.throws(() => tokenKeyRoles({ ...tok, die: undefined }, clips('Idle_1')), /anim_keys\.py again/, 'an old key cache stops');
  // the mode it waits in after a fall: its Idle, the skin's clips into it, the clips out of it by the mode it comes back in
  assert.deepEqual(r.wait, { Recharge: { idle: 'Idle_2', die: 'Die', mix: { Idle_1: 'Die', A_Idle: 'A_Die' }, rise: { Default: 'Start', Melee: 'A_Start', Melee_S3: 'A_Start' } } });
  // a first mode no ability switches out of is no waiting mode
  assert.equal(tokenKeyRoles({ ...tok, switches: [{ key: 'Change_A', to: [3, 2] }] }, clips('Idle_1', 'Idle_2', 'A_Idle', 'Change_A')).wait, null);
  // a summon whose modes all draw the same has none
  assert.equal(tokenKeyRoles({ modes: [{ name: 'Default', pairs: {} }, { name: 'S1', pairs: {} }], skin: { keys: {}, mix: [] }, die: { Default: '', S1: '' } }, clips('Idle')).tmodes, null);
});

test('without the key table a summon\'s committed prefab modes are kept: each name is a clip of its model', () => {
  const { tokens } = JSON.parse(readFileSync(new URL('../../data/assets.json', import.meta.url), 'utf8'));
  const withModes = Object.entries(tokens).filter(([, t]) => t.spine?.anims?.tmodes || t.spine?.anims?.wait);
  assert.ok(withModes.length >= 1, '缪尔赛思\'s 流形 has them');
  for (const [id, t] of withModes) {
    const miss = namesAll(t.spine.anims).filter((n) => !Object.hasOwn(t.spine.animations || {}, n));
    assert.deepEqual(miss, [], id);
  }
});

test('a closing channel (歌蕾蒂娅 S3 FinalAttack): its three clips in a row, its loop until its projectile ends; a wait with no projectile life stops the build', () => {
  // docs/rules/render.md 「스킬 끝 채널의 루프」: ThreePartChannelingAnimation `_waitForAttachFinishEvent` loops until the owner's
  // attack-finish event, which the RangedAttack beside it sends as its projectile ends (anim_keys.py `chan.wait`, `fin`)
  const fa = { chan: { begin: 'Skill_3_Begin', loop: 'Skill_3_Loop', end: 'Skill_3_End', wait: 1 }, key: '', fin: { proj: 'projectile_x', life: 1.3 } };
  const op = (ab) => ({
    modes: [{ name: 'Default', pairs: {}, abilities: { 'Body/Attack': { key: 'Attack' } } }, { name: 'S3', pairs: { Idle: 'Skill_3_Chant' }, abilities: {} }],
    skills: [{ id: 'sk3', mode: 1, abilities: { Chant: { key: 'Skill_3_Startup' }, FinalAttack: ab } }],
    skin: { keys: {}, mix: [] },
  });
  const names = clips('Idle', 'Attack', 'Skill_3_Startup', 'Skill_3_Chant', 'Skill_3_Begin', 'Skill_3_Loop', 'Skill_3_End');
  const s = keyRoles(op(fa), names).skills[0];
  assert.deepEqual(s.end, ['Skill_3_Begin', 'Skill_3_Loop', 'Skill_3_End']);
  assert.equal(s.endProj, 1.3);
  assert.equal(s.loop, 'Skill_3_Startup', 'the channel is the end, not the cast');
  // a channel that does not wait plays its clips as they are
  assert.equal(keyRoles(op({ ...fa, chan: { ...fa.chan, wait: undefined } }), names).skills[0].endProj, undefined);
  assert.throws(() => keyRoles(op({ ...fa, fin: undefined }), names), /no projectile life.*스킬 끝 채널의 루프/);
});

test('the mode a skill ends in (`skillEnd`) orders its side modes: 司霆惊蛰 lands first and takes off as the skill ends', () => {
  // docs/rules/render.md 「착지·이륙 모드의 차례」: char_modes.py skill_end_modes reads the SwitchMode of the skill's own buff on
  // ON_BUFF_FINISH. Without it a `<mode>_TakeOff` is the opening (蒂比 / 安洁莉娜 / 云迹 take off for the skill); 司霆惊蛰 rests
  // in the air and her skills end in their `_TakeOff`, so `_Landing` opens them
  const atk = (key) => ({ 'Body/Attack': { key } });
  const modes = [
    { name: 'Default', pairs: {}, abilities: {} },
    { name: 'S1_Landing', pairs: { Die: 'Die2' }, abilities: { 'Body/Attack/anime': { key: 'Skill_1_Begin', pre: 0.1333 }, 'Body/Attack/damage/s1_m': { key: '', pre: 0.3 } } },
    { name: 'S1_TakeOff', pairs: { Die: 'Die2' }, abilities: atk('Skill_1_End') },
    { name: 'S2_Landing', pairs: {}, abilities: atk('Skill_2_Begin') },
    { name: 'S2', pairs: { Attack: 'Skill_2_Loop', Idle: 'Skill_2_Idle', Die: 'Die2' }, abilities: { 'Body/Attack': { key: 'Attack', end: 'Idle' } } },
    { name: 'S2_TakeOff', pairs: { Die: 'Die2' }, abilities: atk('Skill_2_End') },
  ];
  const op = { modes, skills: [{ id: 's1', abilities: {} }, { id: 's2', abilities: {} }], skin: { keys: { Born: 'Start' }, mix: [] } };
  const names = clips('Idle', 'Start', 'Die', 'Die2', 'Skill_1_Begin', 'Skill_1_End', 'Skill_2_Begin', 'Skill_2_Loop', 'Skill_2_Idle', 'Skill_2_End');
  const info = { modes: modes.map((m) => m.name), skillEnd: [2, 5] };
  const r = keyRoles(op, names, info);
  assert.equal(r.skills[1].begin, 'Skill_2_Begin', 'S2 lands first');
  assert.equal(r.skills[1].end, 'Skill_2_End', 'and takes off as it ends');
  assert.equal(r.skills[1].loop, 'Skill_2_Loop');
  // S1 has no mode of its own: the landing's strike opens it, the take-off closes it
  assert.equal(r.skills[0].begin, 'Skill_1_Begin', 'the strike opens it as it casts');
  assert.equal(r.skills[0].loop, 'Skill_1_Begin', 'and stays the mode\'s attack (the sim times S1 from it)');
  assert.equal(r.skills[0].end, 'Skill_1_End');
  assert.equal(r.skills[0].modeAttack, undefined, 'a clip that opens the skill, not an attack it waits for');
  // without `skillEnd` the take-off opens the skill (the rule before it, for 蒂比's order)
  const old = keyRoles(op, names);
  assert.equal(old.skills[1].begin, 'Skill_2_End');
  assert.equal(old.skills[1].end, 'Skill_2_Begin');
});
