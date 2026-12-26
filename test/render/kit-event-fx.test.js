// test/render/kit-event-fx.test.js — what an operator with official effects draws for each kit 'fx' event whose procedural
// stand-in fxgame.js standInOff drops (2026-10-16, docs/rules/fx.md 「키트 이벤트의 공식 이펙트」). Every such event of every
// kit has a verdict here or a rule in render/fx/kitofficial.js, so a new kit event cannot silently draw nothing; the rules'
// plans follow the client's buff templates (config/buff_template_holder.ab).

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync, readdirSync, statSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { fxSpec } from '../../public/js/render/fx/kinds.js';
import { KIT_NO_STAND_IN, KIT_OFFICIAL, kitOfficialPlan, kitOperator, tplPlays } from '../../public/js/render/fx/kitofficial.js';
import { keyPlays, HIT_KEYS } from '../helpers/fxBindings.js';
import { createFxLayer, buffProgressOn } from '../../public/js/render/fxgame.js';
import { activationEffects, KIT_CAST } from '../../public/js/render/fxmap.js';
// the fixed plays of the client keys the cases assert (they run without the client-only rows)
import { PLAYS as FIXED } from '../helpers/fxPlays.js';
import { PICK_EVENTS, UNJUDGED, UNJUDGED_MAX } from './pick-event-list.js';
import { fxEvent } from '../helpers/fxEvent.js';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const GAME = readFileSync(path.join(ROOT, 'public/js/render/fxgame.js'), 'utf8');
const MODES = JSON.parse(readFileSync(path.join(ROOT, 'tools/assets/local-char-modes.json'), 'utf8'));
const KITS = path.join(ROOT, 'server/sim/content/kits');
/** The code names of the operators of the default season's chess (data/chess.json). */
const CHESS_CODES = new Set(Object.values(JSON.parse(readFileSync(path.join(ROOT, 'data/chess.json'), 'utf8')))
  .map((c) => c?.charId?.replace(/^char_\d+_/, '')).filter(Boolean));
// the extracted effects (git-ignored, `npm run setup`): the skill activation's name rules need the bundle's prefab list
const FX_INDEX = path.join(ROOT, 'public/assets/local/fx/index.json');
const BUNDLES = existsSync(FX_INDEX) ? JSON.parse(readFileSync(FX_INDEX, 'utf8')).bundles : null;
// the plans' client keys → prefabs (tools/build-fx-plays.mjs, from the binding tables on disk; a key only the client-only rows
// hold is missing without them)
const PLAYS = keyPlays();
const LOCAL_ROWS = existsSync(path.join(ROOT, 'public/assets/local/fx/bindings.json'));
const STAND_IN = new Set(/const STAND_IN = new Set\(\[([^\]]+)\]/.exec(GAME)[1].match(/'([^']+)'/g).map((s) => s.slice(1, -1)));

/**
 * Verdict per kit event and the bundle of the kit that sends it ('*': a shared kit):
 *   ['skill', n]  sent as skill n starts / acts: that skill's own bindings (modes.json skills[n − 1]) or the activation's
 *                 name rules (fxmap.js activationEffects) draw the moment
 *   ['attack']    an attack's hit: the attack bindings draw it
 *   ['none', …]   the client creates no effect there
 *   ['covered', …] another event of the same moment draws it
 *   ['standIn', …] the event's unit is no operator with official effects (a token, an enemy): its stand-in stays
 *   ['pending', …] not judged yet (the maintainer's open list)
 */
const VERDICT = {
  appear: { angel2: ['covered', "the redeployed operator's own 'deploy' effect [추정]"] },
  bloodBattle: { bldsk: ['skill', 2] },
  burst: { oblvns: ['covered', "the note's 'oblvnsNote' hit (noteFx: projectile_chr_oblvns_s1_N `_effectsWhenHit`)"] },
  cleanse: { '*': ['covered', "流明's cleansing heal: its S2 hit / S3 attack hit (lumen_s_2 / lumen_s_3[ammo] create no effect of their own)"] },
  dilemma: { mizuki: ['skill', 2] },
  ember: { surtr: ['covered', "the 'healFree' status of her 余烬 buff (fxstatus.js SOURCE_FX: surtr_t_2 surtr_buff_01_start)"] },
  explosion: { lionhd: ['skill', 2], amgoat: ['attack', "S2's shot: projectile_amgoat_s2's _effectsWhenReached amgoat_skill_02_range and _effectsWhenHit amgoat_skill_02_hit"] },
  extraAttack: { excu2: ['attack', "the T1 shot's 'atk' (signal T.1): charpack Modes/*/Body/Talents/1's cast / hit are in the mode's bindings"] },
  flame: { flamtl: ['skill', 3] },
  grow: { morphs: ['none', "卡尔顿's stacking: morphs_t_1[upgrade] creates no effect, only its PlayAudio morphs_upgrade (the kit's `k`); an all-stacked heal (morphs_token_heal) nothing"] },
  frostNova: { gnosis: ['skill', 2], sbell2: ['skill', 1, 'its cast; the snow tiles it lays are the open snow-tile item (snow)'], weedy: ['attack', "S3's shot: projectile_weedy_s3's _effectsWhenReached weedy_skill_03_hit"] },
  healField: { plosis: ['skill', 2] },
  iceSpike: { gnosis: ['skill', 3] },
  jungleSoul: { gvial2: ['skill', 3] },
  meltdown: { blaze2: ['standIn', "sent on the enemy (the burn burst's own effect; blaze2_t_1 creates none)"] },
  overclock: { cathy: ['skill', 2], hsguma: ['skill', 3] },
  overload: { rmixer: ['skill', 2], gvial2: ['skill', 2], oxi: ['none', 'S3 过载: the client only sounds oxi_s_3_overload (an AudioOnEventBehaviour on event 8)'] },
  reweave: { cetsyr: ['skill', 3, "the name rules' S3 buffs (charpack S3 AuraHeal / skchr_cetsyr_3 Encourage passives); S2: each refilled mote's cetsyr_skill_02_trail_start (kitofficial.js motes `ready`)"] },
  ripple: { mostma: ['skill', 3], mizuki: ['skill', 3] },
  rockslide: { mudrok: ['skill', 2] },
  saltWard: { rosesa: ['skill', 2] },
  sermon: { rmixer: ['skill', 3] },
  sleepGuard: { titi: ['skill', 2, 'S2 start; an S3 doze (titi_s_3[doze] → doze[inf]) creates no effect of hers: the sleep status draws it'] },
  snow: { svrash: ['skill', 2] },
  sonic: { akkord: ['skill', 2] },
  splash: { blaze2: ['attack'] },
  sword: { qiubai: ['skill', 2] },
  truesilver: { svrash: ['skill', 3] },
  undying: {
    nearl2: ['none', 'module 骑士家族 nearl2_e_003_tr creates no effect (nearl2_buff_01_start is S3 combo_effect)'],
    demetr: ['none', 'S3 清算 demetr_s3[undeadable] ON_BEFORE_TRY_SET_HP_ZERO: demetr_s3[undeadable_core] (template empty) and the skill interrupted'],
    monstr: ['none', 'S3 策略：熔毁 monstr_s_3[undead] ON_BEFORE_TRY_SET_HP_ZERO: monstr_s_3[undeadable] (template empty), the HP ratio kept, the skill interrupted'],
  },
  wake: { glady: ['skill', 2] },
};

/** The kit events per sending kit: [event, bundle] (bundle = the kit's codename; '*' for shared/). */
function kitEvents() {
  const out = new Map();
  const walk = (d) => {
    for (const f of readdirSync(d)) {
      const p = path.join(d, f);
      if (statSync(p).isDirectory()) { walk(p); continue; }
      if (!f.endsWith('.js')) continue;
      const rel = path.relative(KITS, p);
      const bundle = rel.startsWith('ops') ? f.replace(/\.js$/, '').replace(/^.*-|^op-/, '') : '*';
      for (const m of readFileSync(p, 'utf8').matchAll(/\.fx\(\s*'([A-Za-z0-9_]+)'/g)) out.set(`${m[1]}|${bundle}`, [m[1], bundle]);
    }
  };
  walk(KITS);
  return [...out.values()];
}
// (2026-10-21) the element bursts' branch (the sim's fx 'burst' with an `element`, damage.js — fxgame.js burstFx) is not a kit
// event's: 丰川祥子's / 维什戴尔's 'burst' carries none and goes on to the stand-in rules
const GAME_KIT = GAME.replace(/if \(e\[1\] === 'burst' && e\[4\]\?\.element\)[^\n]*/, '');
const silenced = () => kitEvents().filter(([n]) => STAND_IN.has(fxSpec(n, {}).a) && !new RegExp(`'${n}'`).test(GAME_KIT));
const charOf = (bundle) => Object.keys(MODES).find((k) => k.endsWith(`_${bundle}`));

test('every kit event whose stand-in an operator with official effects drops has a rule or a verdict', () => {
  const missing = [];
  for (const [n, b] of silenced()) if (!KIT_OFFICIAL[n]?.[b] && !VERDICT[n]?.[b]) missing.push(`${n} (${b})`);
  assert.deepEqual(missing, [], 'judge these in render/fx/kitofficial.js or in VERDICT');
  // no stale verdicts, and a pair is either drawn by a rule or judged, never both
  const sent = new Set(silenced().map(([n, b]) => `${n}|${b}`));
  for (const [n, by] of Object.entries(VERDICT)) {
    for (const b of Object.keys(by)) {
      assert.ok(sent.has(`${n}|${b}`), `${n} (${b}) is no longer sent (or no longer silenced)`);
      assert.ok(!KIT_OFFICIAL[n]?.[b], `${n} (${b}) has a rule and a verdict`);
    }
  }
});

test('every event a 自选 or 规程-only kit sends with a visual has a plan or says what draws it (no event borrowed from another operator unseen)', () => {
  const seen = new Set();
  const missing = [];
  for (const [n, b] of kitEvents()) {
    if (!readdirSync(path.join(KITS, 'ops')).includes(`op-${b}.js`)) continue;
    // the kit of an operator the default season fields as a chess (焰影苇草, 新约能天使, 缇缇 are 规程 picks too): its events
    // are judged as the chess's above
    if (CHESS_CODES.has(b)) continue;
    if (fxSpec(n, {}).a === 'none' || KIT_OFFICIAL[n]?.[b]) continue;
    seen.add(`${b}|${n}`);
    if (!PICK_EVENTS[`${b}|${n}`]) missing.push(`${b}|${n}`);
  }
  assert.deepEqual(missing, [], 'a plan in render/fx/kitofficial.js, or an entry in test/render/pick-event-list.js');
  assert.deepEqual(Object.keys(PICK_EVENTS).filter((k) => !seen.has(k)), [], 'no stale entry');
  const unjudged = Object.values(PICK_EVENTS).filter((v) => v === UNJUDGED).length;
  assert.ok(unjudged <= UNJUDGED_MAX, `${unjudged} unjudged, at most ${UNJUDGED_MAX}: a new pair says what draws it`);
});

test("a 'skill' verdict names a skill whose activation draws something", () => {
  for (const [n, by] of Object.entries(VERDICT)) {
    for (const [b, v] of Object.entries(by)) {
      if (v[0] !== 'skill') continue;
      const s = MODES[charOf(b)]?.skills?.[v[1] - 1];
      assert.ok(s, `${n} (${b}): no S${v[1]}`);
      if (['cast', 'castLoop', 'buff', 'target', 'targetBuff'].some((r) => s[r]?.length)) continue;
      // no binding of its own: the name rules of the activation (only checkable with the effects extracted)
      if (!BUNDLES?.[b]) continue;
      const a = activationEffects(MODES[charOf(b)], BUNDLES[b], v[1] - 1, new Set());
      assert.ok(a.start.length || a.loops.length, `${n} (${b}): S${v[1]} draws nothing`);
    }
  }
});

/** The 'kitHit' moment keys the rules answer (`k`; undefined: 灵知's, which reads none). */
/** 'bundle|prefab' of a rule whose client row names another operator's prefab (extracted into this bundle with --pack): why. */
const OTHER_OPERATOR_PREFAB = Object.freeze({
  'wang|doroth_bomb_hit': "wang_stone3_t[damage]'s `_extraActions` create 多萝西's hit (skchr_wang_3/SpawnTokenS3/BuildStone)",
});
const KIT_HIT_KEYS = [undefined, 'mantra:s1', 'mantra:s2', 'mantra:s1el', 'mantra:s3', 'mantra:s2jump', 'mantra:s3jump', 'robrta:end', 'closur:plane', 'christ:aura', 'brigid:cut', 'pianst:echo', 'pianst:final', 'pianst:finalHit', 'cqbw:grenade', 'heyak:wind', 'haruka:break', 'ironmn_t_2', 'titi:t1', 'titi:spread', 'judge:barrier', 'logos:lock', 'logos:t1shot', 'logos:s1shot', 'shu:mark', 'lmlee:s3push', 'ebnhlz:yiyin', 'ebnhlz:yiyinAoe', 'amiya3:s1', 'meteo:shell', 'makoto:heal', 'mizuki_s_3[damage]', 'morphs:rush', 'rockr:ovf'];
test('the rules name prefabs the client binds for that operator', () => {
  // each rule's prefab belongs to its operator's bundle (a typo plays nothing); the names come from the buff templates
  for (const [n, by] of Object.entries(KIT_OFFICIAL)) {
    for (const [b, rule] of Object.entries(by)) {
      assert.equal(typeof rule, 'function');
      const o = { left: 0, t: 2, id: 1, of: 2, n: 2, cap: 3, name: 'extradition', cells: [[1, 1, 1], [2, 1, 3], [3, 1, 5], [4, 1, 0]], skill: 'swire2_3', targets: [2], token: 'token_10058_sbell2_icetgt', ids: [2], off: [3], picks: [2], src: 2, cd: 1.5, speed: 10, mspeed: 10, espeed: 10 };   // (`speed` / `mspeed` / `espeed`: a kit's record speeds)
      if (n === 'whitw2Drones') o.t = [[2, 0], [3, 1]];
      if (n === 'tokenMode') o.born = 1;
      if (n === 'volley') Object.assign(o, { skill: 'archet_1', from: 3, speed: 6 });   // (空弦 S1's scattered arrows)
      if (n === 'tockaFx') Object.assign(o, { s: 2, shot: 1 });
      if (n === 'tockaMove') Object.assign(o, { speed: 6 });   // (冻河 S3's effect moving on: its record's speed)
      if (n === 'seaArea') Object.assign(o, { pts: [[4, 9], [7, 10], [4, 12]], delay: 0.5, duration: 19 });
      if (n === 'shield' && b === 'lmlee') o.kind = 'lmlee';
      if (n === 'buff' && b === 'jesca2') Object.assign(o, { kind: 'turn', shield: 2 });
      if (n === 'counter') Object.assign(o, { tgt: 2, t: 2 });
      if (n === 'summon' && b === 'mitm') o.waste = 1;
      if (n === 'aoe') o.skill = b === 'branch' ? 'resolve' : b === 'mitm' ? 'mitm:s1' : b === 'headb2' ? 'headb2:highland' : b === 'ebnhlz' ? 'ebnhlz:flashback' : b === 'ironmn' ? 'ironmn:crab' : b === 'dminon' ? 'dminon:spread' : b === 'mcnist' ? 'mcnist:charge' : b === 'acrbot' ? 'acrbot_t2' : b === 'morphs' ? 'morphs:wake' : b === 'etlchi' ? 'etlchiSickle' : b === 'narant' ? 'narant:sunswallower' : b === 'necras' ? 'necras:s1' : 'judge:atonement';   // 折桠's opening blast, 斥罪's S2 pulse (the shared 'aoe' event: their skills only)
      if (n === 'aoe' && b === 'etlchi') o.carrier = 2;   // (隐德来希 S2: the other 血镰's carrier)
      // ('hit' rules answer their own moment keys)
      const plans = [{ skill: 0 }, { skill: 1 }, { skill: 2, back: true }].map((c) => ({ ...c, plays: PLAYS }))
        .flatMap((ctx) => (n === 'hit' ? HIT_KEYS : n === 'kitHit' ? KIT_HIT_KEYS : [undefined]).map((k) => kitOfficialPlan(n, { ...o, k, heal: 1 }, b, ctx))).filter(Boolean);
      assert.ok(plans.length, `${n} (${b}) plans nothing`);
      for (const plan of plans) {
        for (const p of plan.play) {
          // (the shared module effects, bundle uniequip, are named by the module's sub-profession or its own number)
          if (!p.off && !OTHER_OPERATOR_PREFAB[`${b}|${p.n}`]) assert.ok(p.bundle === 'uniequip' ? p.n.startsWith('uniequip_') : p.bundle ? p.n.includes(`_${b}_`) : p.n.startsWith(`${b}_`), `${n} (${b}): ${p.n}`);
          if (p.ready) assert.ok(p.ready.startsWith(`${b}_`), `${n} (${b}): ${p.ready}`);
          for (const x of [p.rope, p.pass?.n, p.harpoon?.moving, p.end, ...(p.hit || [])].filter(Boolean)) assert.ok(p.bundle ? x.includes(`_${b}_`) : x.startsWith(`${b}_`), `${n} (${b}): ${x}`);
        }
      }
    }
  }
});

// 2026-11-07: 위셔델's kit reused 蕾缪安's 'bombardShell', and a shade's strike and arrival drew the generic ring (the shade has no bundle of
// its own name, so without `src` the stand-in stayed)
test("위셔델: the shade's strike is sktok_wisdel_wward's, and the shade's events name her", () => {
  const strike = kitOfficialPlan('burst', { id: 2, src: 1, target: 3, speed: 15 }, 'wisdel');
  assert.deepEqual(strike.play.map((p) => [p.n, p.bundle]), [['token_wisdel_attack_01_start', 'wisdel_token'], ['token_wisdel_attack_01_line', 'wisdel_token'], ['token_wisdel_attack_01_hit', 'wisdel_token']]);
  // (`speed`: projectile_chr_wisdel_token's record, data `skillShots` — the kit's shotPath; none: not drawn)
  assert.deepEqual([strike.play[1].fly, strike.play[1].from, strike.play[1].to, strike.play[2].after], [15, 'id', 'target', 'fly'], 'the event\'s record speed');
  assert.equal(kitOfficialPlan('burst', { id: 2, src: 1, target: 3 }, 'wisdel'), null, 'no record speed: not drawn');
  const kit = readFileSync(path.join(KITS, 'ops/op-wisdel.js'), 'utf8');
  // (2026-12-15) the line leaves the shade's muzzle over the sim's flight (its shot record, docs/rules/sim.md 「투사체의 출발·도착 점」)
  assert.match(kit, /battle\.fx\('burst', \{[^}]*src: owner\.id, target: t\.id, mount: [^,]+, flight, speed, k: \[.*\] \}\)/);
  assert.equal(kitOfficialPlan('burst', { id: 2, src: 1, target: 3, mount: 2, flight: 0.2, speed: 15 }, 'wisdel').play[1].mount, 2, 'the line from its MUZZLE');
  assert.match(kit, /battle\.fx\('summon', \{[^}]*src: unit\.id \}\)/);

});

test('涤火杰西卡 S3\'s shell: the bomb\'s cast and flight as it fires, its stop effect where it stops; her other attacks do not cast it', () => {
  const ctx = { skill: 2 };
  const fire = kitOfficialPlan('bombardShell', { id: 1, t: 0.6, speed: 5 }, 'jesca2', ctx);
  assert.deepEqual(fire.play.map((p) => p.n), ['jesca2_skill_03_start_02', 'jesca2_skill_03_trail_02']);
  assert.equal(fire.play[0].cast, true, 'played as her cast: the facing picks its _up / _down copy');
  assert.deepEqual([fire.play[1].fly, fire.play[1].tag], [5, 'jesca2Shell'], 'the event\'s speed: projectile_chr_jesca2_s3_bomb\'s record, the sim\'s (op-jesca2.js namedRec)');
  assert.equal(kitOfficialPlan('bombardShell', { id: 1, t: 0.6 }, 'jesca2', ctx), null, 'no record speed: not drawn');
  const stop = kitOfficialPlan('bombard', { id: 1, r: 1.7 }, 'jesca2', ctx);
  assert.deepEqual(stop.stop, ['jesca2Shell'], 'a shell bursting early ends its flight there');
  assert.deepEqual(stop.play.map((p) => [p.n, p.on]), [['jesca2_skill_03_hit_02', 'point']]);
  assert.equal(kitOfficialPlan('bombardShell', { id: 1 }, 'lemuen', ctx), null, '蕾缪安\'s shell stays hers');
  assert.ok(KIT_CAST.has('jesca2_skill_03_start_02'));
  const fxgame = readFileSync(new URL('../../public/js/render/fxgame.js', import.meta.url), 'utf8');
  assert.ok(fxgame.includes("const kit = role === 'cast' ? KIT_CAST : role === 'hit' ? KIT_HIT : null;"), 'a swing skips it (fxgame.js boundFor)');
  assert.ok(fxgame.includes('owner: p.tag ? opId : null') && fxgame.includes('...(p.tag ? { tag: p.tag } : {})'), 'a tagged flight can be stopped');
});

test('kitOfficialPlan: the moments and lifetimes of the templates', () => {
  const names = (p) => p.play.map((x) => x.n);
  // 号角 血战: two 4 s convert effects, the rest for the deployment
  const bb = kitOfficialPlan('bloodBattle', { id: 1 }, 'horn');
  assert.deepEqual(bb.play.map((x) => [x.n, x.life]), [
    ['horn_buff_01_convert_start', 4], ['horn_buff_01_convert_start_02', 4],
    ['horn_buff_01_convert_start_03', 'deployed'], ['horn_buff_01_start_front', 'deployed'],
  ]);
  // 号角 过载: S2 / S3, _back facing UP, until the skill ends; S1 has none
  assert.deepEqual(names(kitOfficialPlan('overload', { id: 1 }, 'horn', { skill: 1, plays: FIXED })), ['horn_skill_02_buff_03_front']);
  assert.deepEqual(names(kitOfficialPlan('overload', { id: 1 }, 'horn', { skill: 2, back: true, plays: FIXED })), ['horn_skill_03_buff_02_03_back']);
  assert.equal(kitOfficialPlan('overload', { id: 1 }, 'horn', { skill: 1, plays: FIXED }).play[0].life, 'skill');
  assert.equal(kitOfficialPlan('overload', { id: 1 }, 'horn', { skill: 0 }), null);
  // another operator's overload has no rule (its skill draws it)
  assert.equal(kitOfficialPlan('overload', { id: 1 }, 'rmixer', { skill: 1 }), null);
  // 泥岩: only the last layer's break; a gained layer's begin cast (its loop: fxstatus.js LAYER_FX)
  assert.deepEqual(names(kitOfficialPlan('shieldBreak', { id: 1, left: 0 }, 'mudrok')), ['mudrok_buff_01_end']);
  assert.deepEqual(names(kitOfficialPlan('shieldBreak', { id: 1, left: 2 }, 'mudrok')), []);
  assert.deepEqual(kitOfficialPlan('stacks', { id: 1, buff: 'mudrok:layers', n: 2 }, 'mudrok').play, [{ n: 'mudrok_buff_01_begin', on: 'op', life: 'once' }]);
  assert.equal(kitOfficialPlan('stacks', { id: 5, src: 1, buff: 'billro:mark', n: 5 }, 'billro'), null, "the mark's stacks are fxstatus.js STACK_FX's");
  // 伊内丝: a new sentry replaces the old one; her recall ('beam', 2026-10-21) ends it and flies it back to her —
  // projectile_chr_ines_guard_back with its line, its reach effects on her as it lands
  const s = kitOfficialPlan('sentry', { id: 1 }, 'ines');
  assert.deepEqual(s.stop, ['inesSentry']);
  assert.deepEqual(s.play.map((x) => [x.n, x.on, x.life]), [['ines_label_start_01', 'point', 'once'], ['ines_label_01', 'point', 'tag'], ['ines_range_01', 'point', 'tag']]);
  const rc = kitOfficialPlan('beam', { id: 1, speed: 10 }, 'ines');   // (`speed`: projectile_chr_ines_guard_back's record, the kit's namedRec)
  assert.equal(kitOfficialPlan('beam', { id: 1 }, 'ines'), null, 'no record speed: not drawn');
  assert.deepEqual(rc.stop, ['inesSentry']);
  assert.equal(rc.pass, false);
  // (2026-10-24, 묶음 S4) the standing sentry's stop effect first
  assert.deepEqual(rc.play[0], { n: 'ines_skill_03_pullLabel_01', on: 'point', life: 'once' });
  assert.deepEqual(rc.play[1], { n: 'ines_skill_03_label_trail_01', fly: 10, from: 'point', rope: 'ines_skill_03_pullLabel_line_01' });
  // (2026-12-17) its `_effectsWhenHit` on each enemy struck: the strike's 'dmg' moment (op-ines.js RECALL), not the drawn head
  assert.deepEqual(kitOfficialPlan('hit', { k: 'projectile_chr_ines_guard_back', src: 1, id: 5 }, 'ines').play, [{ n: 'ines_skill_03_label_hit_01', on: 'id', life: 'once' }]);
  assert.equal(kitOfficialPlan('hit', { k: 'projectile_chr_ines_guard', src: 1, id: 5 }, 'ines'), null);
  assert.deepEqual(rc.play.slice(2).map((x) => [x.n, x.on, x.after]), [['ines_skill_03_getLabel_01', 'op', 'fly'], ['ines_skill_03_getLabel_range_01', 'op', 'fly']]);
  // 琳琅诗怀雅 S3's end: her S3_End mode's casts (2026-10-21), and a coin at each paid enemy, 0.07 s apart; her other coin
  // events have no rule
  // (2026-10-23) by their client keys: the S3_End trigger's held casts, the coin projectile's `_mainEffect` / `_effectsWhenHit`
  const ends = ['swire2_skill_03_range', 'swire2_skill_03_start_03', 'swire2_skill_03_start_03_02'].map((n) => ({ n, cast: true }));
  // (`speed`: the coin projectile's record, kits/shared/tier1.js namedRec; none: no coin drawn)
  assert.deepEqual(kitOfficialPlan('coin', { id: 1, n: 0, skill: 'swire2_3', targets: [5, 6], speed: 8 }, 'swire2', { plays: FIXED }).play,
    [...ends, { n: 'swire2_skill_03_trail', fly: 8, to: 'targets', gap: 0.07, hit: ['swire2_skill_03_hit_02'] }]);
  assert.equal(kitOfficialPlan('coin', { id: 1, n: 3 }, 'swire2'), null);
  assert.deepEqual(kitOfficialPlan('coin', { id: 1, n: 0, skill: 'swire2_3', targets: [] }, 'swire2', { plays: FIXED }).play, ends);
  assert.deepEqual(kitOfficialPlan('coin', { id: 1, n: 0, skill: 'swire2_3', targets: [5] }, 'swire2', { plays: FIXED }).play, ends, 'no record speed: no coin');
  assert.deepEqual(kitOfficialPlan('coin', { id: 1, n: 0, skill: 'swire2_3', targets: [5], speed: 8 }, 'swire2').play, [], 'without the plays: none');
  // 歌蕾蒂娅 S3's end: the 捕网 on the follow target of the enemies caught — its line, its reach and moving effects (2026-12-14,
  // SnsantSkill2ProjectileEffectBehaviour: ended by the sim's 'netStop', not after a fixed 1.3 s)
  const gp = kitOfficialPlan('pull', { id: 1, foes: [5] }, 'glady');
  assert.deepEqual(gp.play, [{ n: 'glady_skill_03_line', harpoon: { first: 0.3, second: 1, offset: -0.05, follow: 'foes', moving: 'glady_skill_03_range_04', reached: ['glady_skill_03_range_05'] } }]);
  // 乌尔比安 S1's anchors, the same class: the follow target's one flown (no line), its trail made the moving effect as it reaches
  // (`fly`: the event's `speed`, projectile_chr_ulpia_s1's record — the kit's shotPath; none: not drawn)
  assert.deepEqual(kitOfficialPlan('anchor', { id: 1, foes: [5], speed: 9 }, 'ulpia', { skill: 0 }).play, [{ n: 'ulpia_skill_01_trail_01', harpoon: { fly: 9, init: true, first: 0, second: 1.3, offset: -0.05, follow: 'foes', moving: 'ulpia_skill_01_trail_01', reached: ['ulpia_skill_01_range_02'] } }]);
  assert.equal(kitOfficialPlan('anchor', { id: 1, foes: [5] }, 'ulpia', { skill: 0 }), null, 'no record speed: not drawn');
  assert.equal(kitOfficialPlan('anchor', { id: 1 }, 'ulpia', { skill: 2 }), null, 'S3\'s anchor: not this one');
  // 烛煌: downed loops until she stands (and gone with her), then the end cast
  const dn = kitOfficialPlan('downed', { id: 1 }, 'blaze2', { plays: FIXED });
  assert.ok(dn.pass && dn.play.length === 2 && dn.play.every((x) => x.tag === 'blazeDown' && x.leave));
  assert.deepEqual(kitOfficialPlan('revive', { id: 1 }, 'blaze2'), { stop: ['blazeDown'], play: [{ n: 'blaze2_revive_end_start', on: 'op', life: 'once' }], pass: false });
  // on the event's unit: 阿罗玛's landing hit, 隐德来希's candle + its line to the copied enemy
  assert.deepEqual(kitOfficialPlan('splash', { id: 5, src: 1 }, 'aroma').play, [{ n: 'aroma_skill_02_hit_02', on: 'id', life: 'once' }]);
  // (official client: CreateLineEffect's start = the candle, end = its summoner, the copied enemy — docs/rules/fx.md 「키트 이벤트의 공식 이펙트」)
  assert.deepEqual(kitOfficialPlan('candle', { id: 5, of: 6, src: 1 }, 'etlchi').play[1], { n: 'etlchi_skill_03_line_01', line: ['id', 'of'] });
  assert.equal(kitOfficialPlan('candle', { id: 5 }, null), null);
  // 魔王's motes: the hit of the talent's motes on an operator, of S2's on an enemy; S1's own start is its skill's
  assert.deepEqual(names(kitOfficialPlan('mote', { id: 5, src: 1 }, 'cetsyr')), ['cetsyr_hit_01']);
  assert.deepEqual(names(kitOfficialPlan('mote', { id: 5, src: 1 }, 'cetsyr', { foe: true })), ['cetsyr_skill_02_hit_01']);
  assert.deepEqual(names(kitOfficialPlan('mote', { id: 1, src: 1 }, 'cetsyr')), []);
  assert.deepEqual(names(kitOfficialPlan('redistribute', { id: 1 }, 'cetsyr')), ['cetsyr_skill_03_burst_01']);
  // 卡涅利安: [half] or, cast with every charge, [full] + [half] for the skill; S3 with [full2] / [half2]; S2 keeps its stand-in
  assert.deepEqual(names(kitOfficialPlan('shell', { id: 1, charged: 0 }, 'billro')), ['billro_skill_01_buff_01_02']);
  // (charged: S1_Enhance keeps the trait's billro_beidong_buff_03 — default-mode-fx.test.js)
  assert.deepEqual(names(kitOfficialPlan('shell', { id: 1, charged: 1 }, 'billro')), ['billro_skill_01_buff_02', 'billro_skill_01_buff_01_02', 'billro_beidong_buff_03']);
  assert.ok(kitOfficialPlan('shell', { id: 1, charged: 1 }, 'billro').play.every((x) => x.life === 'skill'));
  assert.deepEqual(names(kitOfficialPlan('sandChainsCharged', { id: 1 }, 'billro')), ['billro_skill_02_buff_02', 'billro_skill_02_buff_01_02']);
  assert.equal(kitOfficialPlan('sandChains', { id: 1 }, 'billro').pass, true);
  assert.deepEqual(names(kitOfficialPlan('devour', { id: 1, charged: 0 }, 'billro')), ['billro_skill_03_buff_02_01', 'billro_skill_03_buff_01_01_02']);
  assert.equal(kitOfficialPlan('devour', { id: 1, charged: 1 }, 'billro').play.length, 4);
  // … and outside the skill by the charges stored (eff_cond's off-skill branch): 2 → [full] + [half], 1 → [half] _buff_01
  // (S3 _buff_01_01), 0 / -1 (the skill runs) → none
  const chg = (n, skill) => kitOfficialPlan('charges', { id: 1, n }, 'billro', { skill }).play.map((x) => (x.off ? `${x.slot} off` : `${x.slot} ${x.n}`));
  assert.deepEqual(chg(2, 0), ['chargeA billro_skill_01_buff_02', 'chargeB billro_skill_01_buff_01_02']);
  assert.deepEqual(chg(1, 1), ['chargeA billro_skill_02_buff_01', 'chargeB off']);
  assert.deepEqual(chg(2, 2), ['chargeA billro_skill_03_buff_01_02', 'chargeB billro_skill_03_buff_01_01_02']);
  assert.deepEqual(chg(1, 2), ['chargeA billro_skill_03_buff_01_01', 'chargeB off']);
  assert.deepEqual(chg(-1, 0), ['chargeA off', 'chargeB off']);
  assert.ok(kitOfficialPlan('charges', { id: 1, n: 2 }, 'billro').play.every((x) => x.off || x.on === 'op'));
  // 灵知 / 流明 S2: one stage at a time by the charges stored ([effect1] / [effect2] through the table), a cast ends it — 灵知's
  // with the judge's range (_02 cast with every charge stored); outside S2's install the sim sends none
  const stage = (b, o) => kitOfficialPlan('charges', { id: 1, ...o }, b, { skill: 1, plays: PLAYS }).play.flatMap((q) => (q.tpl ? tplPlays(q, PLAYS) : [q]))
    .map((x) => (x.off ? `${x.slot} off` : `${x.slot ?? x.life} ${x.n}`));
  assert.deepEqual(stage('gnosis', { n: 1 }), ['charge gnosis_skill_02_buff_01']);
  assert.deepEqual(stage('gnosis', { n: 2 }), ['charge gnosis_skill_02_buff_02']);
  assert.deepEqual(stage('gnosis', { n: -1, charged: 1 }), ['charge off', 'once gnosis_skill_02_range_02']);
  assert.deepEqual(stage('gnosis', { n: -1, charged: 0 }), ['charge off', 'once gnosis_skill_02_range_01']);
  assert.deepEqual(stage('lumen', { n: 1 }), ['charge lumen_skill_02_buff']);
  assert.deepEqual(stage('lumen', { n: 2 }), ['charge lumen_skill_02_buff_02']);
  assert.deepEqual(stage('lumen', { n: 0 }), ['charge off']);
  assert.deepEqual(stage('lumen', { n: -1 }), ['charge off']);
  // (the name rules no longer loop them through the instant cast: fxgame.js KIT_OWNED)
  for (const [b, pre] of [['gnosis', ['gnosis_skill_02_buff_01', 'gnosis_skill_02_buff_02', 'gnosis_skill_02_range_01', 'gnosis_skill_02_range_02']], ['lumen', ['lumen_skill_02_buff', 'lumen_skill_02_buff_02']]]) {
    assert.match(readFileSync(path.join(ROOT, 'public/js/render/fxgame.js'), 'utf8'), new RegExp(pre.map((n) => `'${n}'`).join(',\\s*')), b);
  }
  // 寒芒克洛丝 S2: the warmed buffs come with 'quadShot' only — neither its mode's attach list nor the `_buff` name rule starts
  // them with the skill (2026-10-23: buff_01 / _02 from the start, then all three again over them)
  const kroos = ['kroos2_skill_02_buff_01', 'kroos2_skill_02_buff_02', 'kroos2_skill_02_buff_03'];
  assert.match(readFileSync(path.join(ROOT, 'public/js/render/fxgame.js'), 'utf8'), new RegExp(kroos.map((n) => `'${n}'`).join(',\\s*')));
  const kb = { modes: ['Default', 'S1', 'S2'], skillMode: [1, 2], attach: [[], [], [kroos[0]]], skills: [{}, {}] };
  assert.deepEqual(activationEffects(kb, kroos, 1).loops, kroos.slice(0, 2), 'without the kit-owned set: the name rule loops two');
  assert.deepEqual(activationEffects(kb, kroos, 1, new Set(kroos)).loops, []);
  // 魔王's motes always on: one orbiting projectile effect per mote there, spread over the cap; the cool-down ready
  // effect where one comes back; S2 / S3 their own projectiles
  const mo = (o) => kitOfficialPlan('motes', { id: 1, ...o }, 'cetsyr').play.filter((x) => !x.off);
  assert.deepEqual(mo({ n: 2, cap: 3, sk: 0, r: 1.15, spd: 30 }).map((x) => [x.slot, x.n, x.ready, x.orbit]), [
    ['mote0', 'cetsyr_trail_01', 'cetsyr_trail_start', { r: 1.15, spd: 30, phase: 0 }],
    ['mote1', 'cetsyr_trail_01', 'cetsyr_trail_start', { r: 1.15, spd: 30, phase: 120 }],
  ]);
  assert.equal(kitOfficialPlan('motes', { id: 1, n: 2, cap: 3 }, 'cetsyr').play.filter((x) => x.off).length, 10);
  assert.deepEqual(mo({ n: 6, cap: 6, sk: 2, r: 2, spd: 0.9 }).map((x) => [x.n, x.ready, x.orbit.r, x.orbit.spd]).at(-1), ['cetsyr_skill_02_trail_01', 'cetsyr_skill_02_trail_start', 2, 0.9]);
  assert.deepEqual(mo({ n: 1, cap: 3 })[0].orbit, { r: 1, spd: 150, phase: 0 }, "without the sim's orbit: the prefab's");
  assert.deepEqual(mo({ n: 3, cap: 3, sk: 3 }).map((x) => [x.n, x.ready]).at(0), ['cetsyr_skill_03_trail_01', null]);
  // 缇缇 S3: the waking enemy's hit, a line from it to each enemy it puts to sleep for the line's own duration
  assert.deepEqual(kitOfficialPlan('wake', { id: 5, src: 1, to: [6, 7] }, 'titi').play, [
    { n: 'titi_skill_03_hit_02', on: 'id', life: 'once' }, { n: 'titi_skill_03_line_01', line: ['id', 'to'], life: 'once' },
  ]);
  // 泥岩 S3: the sleep and its range until the wake ('stone' keeps its stand-in), then the wake casts and the awake buff
  const stone = kitOfficialPlan('stone', { id: 1, form: 'dormant' }, 'mudrok');
  assert.ok(stone.pass && stone.play.every((x) => x.tag === 'mudSleep' && x.leave));
  assert.deepEqual(names(stone), ['mudrok_skill_03_sleep', 'mudrok_skill_03_range']);
  const rf = kitOfficialPlan('rockfall', { id: 1, form: null }, 'mudrok');
  assert.deepEqual(rf.stop, ['mudSleep']);
  assert.deepEqual(rf.play.map((x) => [x.n, x.life]), [['mudrok_skill_03_awake', 'once'], ['mudrok_skill_03_awake_02', 'once'], ['mudrok_skill_03_buff', 'skill']]);
  // 新约能天使: S3's shot flies to her coordinate and its reach effect waits for it; the talent bomb hits the marked enemy
  // (`speed`: projectile_chr_angel2_s3_start's record, the kit's namedRec; none: not drawn)
  const as = kitOfficialPlan('airstrike', { id: 1, signal: 'fireToToken', speed: 10 }, 'angel2', { plays: FIXED });
  assert.deepEqual(as.play, [{ n: 'angel2_skill_3_begin_start_001', on: 'op', life: 'once' }, { n: 'angel2_skill_3_begin_trail_01', fly: 10 }, { n: 'angel2_skill_3_begin_range_01', on: 'point', life: 'once', after: 'fly' }]);
  assert.equal(kitOfficialPlan('airstrike', { id: 1, signal: 'fireToToken' }, 'angel2', { plays: FIXED }), null, 'no record speed: not drawn');
  assert.deepEqual(kitOfficialPlan('airstrike', { id: 1, tgt: 9 }, 'angel2').play, [{ n: 'angel2_buff_01_trail_01', on: 'tgt', life: 'once' }]);
  // 寒檀 S2's icicle: projectile_chr_sntlla_s2's `_effectsWhenReached` where it lands (its `_effectsWhenHit` is no kit event's)
  assert.deepEqual(kitOfficialPlan('iceSpike', { id: 1, x: 2, y: 3 }, 'sntlla', { plays: FIXED }).play, [{ n: 'sntlla_skill_02_start_01', on: 'point', life: 'once' }]);
  // … and her S3 attacks no longer play that cast (char_modes.py TOKEN_FIRE: S3FireToToken is not one of the mode's attacks)
  assert.ok(!MODES.char_1041_angel2.cast.flat().includes('angel2_skill_3_begin_start_001'));
  // 缪尔赛思's 流形: its switch in the token's bundle, by the copied operator's range; her id is `by`, not the copied `src`
  assert.deepEqual(kitOfficialPlan('copy', { id: 4, src: 7, by: 1, mode: 'Range' }, 'mlyss', { plays: FIXED }).play,
    [{ n: 'token_10030_mlyss_wtrman_c1_to_c3', bundle: 'mlyss_token', on: 'id', life: 'once' }]);
  assert.equal(kitOfficialPlan('copy', { id: 4, mode: 'Melee' }, 'mlyss', { plays: FIXED }).play[0].n, 'token_10030_mlyss_wtrman_c1_to_c2');
  assert.equal(kitOperator({ id: 4, src: 7, by: 1 }, 'copy'), 1);
  // … its split: the copy holds summon[trigger]'s split_start_01 while it stands, the shot flies from the 流形 (`src`) to it; a
  // refill: refresh_01 on the refilled one, and on the casting 流形 SpawnTokenS3's cast too; a melee 流形's S3 pulse; all hers (`by`)
  // (2026-11-16: born in mode Recharge, its puddle until its switch to Range — c0 → c3 after born_trigger's 0.2 s —, c3 → c0 as it goes)
  // (the shot at the event's `speed`: projectile_chr_mlyss_wtrman's record, the token's shot — the kit's shotPath; none: no shot)
  const splitCopy = [
    { n: 'token_10030_mlyss_wtrman_split_start_01', bundle: 'mlyss_token', on: 'id', life: 'unit', end: 'token_10030_mlyss_wtrman_c3_to_c0' },
    { n: 'token_10030_mlyss_wtrman_c0', bundle: 'mlyss_token', on: 'id', life: 1.2 },
    { n: 'token_10030_mlyss_wtrman_c0_to_c3', bundle: 'mlyss_token', on: 'id', life: 'once', after: 0.2 }];
  assert.deepEqual(kitOfficialPlan('split', { id: 9, src: 4, by: 1, speed: 4 }, 'mlyss', { plays: FIXED }).play, [
    ...splitCopy, { n: 'token_10030_mlyss_wtrman_split_trail_01', bundle: 'mlyss_token', fly: 4, from: 'src', to: 'id' }]);
  assert.deepEqual(kitOfficialPlan('split', { id: 9, src: 4, by: 1 }, 'mlyss', { plays: FIXED }).play, splitCopy, 'no record speed: no shot');
  // its fall (docs/rules/fx.md 「뮤엘시스 유동체의 쓰러짐」): back to c0 by the mode it fell in, the puddle until it stands again where
  // it lay, then c0 → its form; its deployment (`born`) the same switch on it, the puddle for the cast's 1 s
  const down = (mode) => kitOfficialPlan('manifoldDown', { id: 4, by: 1, mode, t: 26 }, 'mlyss').play.map((p) => [p.n, p.on, p.life]);
  assert.deepEqual(down('Melee'), [['token_10030_mlyss_wtrman_c2_to_c0', 'point', 'once'], ['token_10030_mlyss_wtrman_c0', 'point', 26]]);
  assert.equal(down('Range')[0][0], 'token_10030_mlyss_wtrman_c3_to_c0');
  assert.equal(down('Default')[0][0], 'token_10030_mlyss_wtrman_c1_to_c0');
  const up = (o) => kitOfficialPlan('manifoldUp', { id: 4, by: 1, ...o }, 'mlyss').play.map((p) => [p.n, p.on, p.life]);
  assert.deepEqual(up({ mode: 'Range' }), [['token_10030_mlyss_wtrman_c0_to_c3', 'point', 'once']]);
  assert.deepEqual(up({ mode: 'Default', born: 1 }), [['token_10030_mlyss_wtrman_c0_to_c1', 'id', 'once'], ['token_10030_mlyss_wtrman_c0', 'id', 1]]);
  for (const ev of ['manifoldDown', 'manifoldUp']) assert.equal(kitOperator({ id: 9, by: 1 }, ev), 1);
  const refill = (id) => kitOfficialPlan('refresh', { id, src: 4, by: 1 }, 'mlyss', { plays: FIXED }).play.map((p) => [p.n, p.on, p.life]);
  assert.deepEqual(refill(9), [['token_10030_mlyss_wtrman_refresh_01', 'id', 'once']]);
  assert.deepEqual(refill(4), [['token_10030_mlyss_wtrman_refresh_01', 'id', 'once'], ['token_10030_mlyss_wtrman_split_start_01', 'id', 'once']]);
  assert.deepEqual(kitOfficialPlan('pulse', { id: 4, by: 1 }, 'mlyss').play, [{ n: 'token_10030_mlyss_wtrman_c2_skill_03_range_01', bundle: 'mlyss_token', on: 'id', life: 'once' }]);
  for (const ev of ['split', 'refresh', 'pulse']) assert.equal(kitOperator({ id: 9, src: 4, by: 1 }, ev), 1);
  assert.equal(kitOperator({ id: 7 }, 'pulse'), 7);   // enemy_1234_dsubrl's pulse (no `by`)
  // 焰影苇草's fireball circles its carrier for her skill; 流明's rain on the target for its life
  assert.deepEqual(kitOfficialPlan('ember', { id: 3, src: 1 }, 'reed2').play, [{ n: 'reed2_skill_02_fireball_01', on: 'id', life: 'skill', orbit: { r: 1, spd: 150, phase: 0 } }]);
  // 圣聆初雪's snow: one effect per changed tile by its layers (1 → _01, 2–4 → _02, 5 → _03), ended at 0; its stand-in
  // zone only for the talent's own layers
  assert.deepEqual(kitOfficialPlan('snow', { id: 1, cells: [[3, 2, 1, 1], [4, 2, 4, 2], [5, 2, 5, 3], [6, 2, 0, 0]] }, 'sbell2').play, [
    { n: 'sbell2_ground_01', on: 'point', at: [3, 2], slot: 'snow3,2' }, { n: 'sbell2_ground_02', on: 'point', at: [4, 2], slot: 'snow4,2' },
    { n: 'sbell2_ground_03', on: 'point', at: [5, 2], slot: 'snow5,2' }, { slot: 'snow6,2', off: true },
  ]);
  assert.equal(kitOfficialPlan('snow', { id: 1 }, 'svrash'), null);
  assert.equal(fxSpec('snow', { cells: [[3, 2, 0]] }).a, 'none');
  assert.equal(fxSpec('snow', { cells: [[3, 2, 1]], tiles: 1 }).a, 'zone');
  assert.equal(fxSpec('snow', {}).a, 'zone');
  assert.deepEqual(kitOfficialPlan('healField', { id: 1, tgt: 3, t: 4 }, 'lumen', { plays: PLAYS }).play, [{ n: 'lumen_skill_01_range', on: 'tgt', life: 4 }]);
  // 蕾缪安's 引渡 only (her other talent moments have no rule)
  assert.equal(kitOfficialPlan('talent', { id: 1, name: 'other' }, 'lemuen'), null);
  assert.deepEqual(names(kitOfficialPlan('talent', { id: 1, name: 'extradition' }, 'lemuen', { plays: PLAYS })), ['lemuen_talent_buff_02']);
  // the operator of an event: src, then by, then id
  assert.equal(kitOperator({ id: 5, src: 1 }), 1);
  assert.equal(kitOperator({ id: 5, by: 2 }), 2);
  assert.equal(kitOperator({ id: 5 }), 5);
});

test('the kits send what the rules read', () => {
  const src = (f) => readFileSync(path.join(KITS, 'ops', f), 'utf8');
  assert.match(src('op-mudrok.js'), /battle\.fx\('shieldBreak', \{ x: unit\.x, y: unit\.y, id: unit\.id, left \}\)/);
  assert.match(src('op-aroma.js'), /battle\.fx\('splash', \{ x: e\.x, y: e\.y, id: e\.id, src: unit\.id \}\)/);
  assert.match(src('op-etlchi.js'), /battle\.fx\('candle', \{ x: cd\.x, y: cd\.y, id: cd\.id, of: e\.id, src: unit\.id \}\)/);
  assert.match(src('op-blaze2.js'), /battle\.fx\('downed', /);
  for (const f of ['op-cetsyr.js']) {
    for (const m of src(f).matchAll(/battle\.fx\('mote', \{[^}]*\}/g)) assert.match(m[0], /src: unit\.id/, `${f}: ${m[0]}`);
  }
  assert.match(src('op-mudrok.js'), /battle\.fx\('stacks', \{ x: unit\.x, y: unit\.y, id: unit\.id, buff: 'mudrok:layers', n, /);
  assert.match(src('op-billro.js'), /battle\.fx\('charges', \{ x: unit\.x, y: unit\.y, id: unit\.id, n, /);
  assert.match(src('op-billro.js'), /battle\.fx\('stacks', \{ x: e\.x, y: e\.y, id: e\.id, src: unit\.id, buff: BILLRO_MARK, n: m\.stacks \}\)/);
  // (its returns' sound: `kn` / `kc`, docs/rules/audio.md 「키트가 사건에 싣는 소리 키」)
  for (const f of ['op-cetsyr.js']) assert.match(src(f), /battle\.fx\('motes', \{ x: unit\.x, y: unit\.y, id: unit\.id, n, cap(: cnt)?, sk, r(: orbit)?, spd(: [^}]+)?(, \.\.\.\(back [^?]+\? \{ kn: .+?, kc: back \} : null\))? \}\)/, f);
  assert.match(src('op-billro.js'), /battle\.fx\('shell', \{[^}]*charged: /);
  assert.match(src('op-billro.js'), /battle\.fx\('devour', \{[^}]*charged: /);
  assert.match(src('op-titi.js'), /battle\.fx\('wake', \{[^}]*, to, k: 'titi:awake', kn: 'titi:spread' \}\);\n\s*sleepOthers\(e, to\);\n\s*if \(to\.length\) ex\.n = to\.length;/);
  assert.match(src('op-angel2.js'), /battle\.fx\('airstrike', \{ x, y, id: unit\.id, r: b\.bomb, tgt: t\.id, k: 'angel2:t1' \}\)/);
  // their sound keys (`k`, docs/rules/audio.md 「키트가 사건에 싣는 소리 키」; the others: test/audio-cue-links.test.js in a battle)
  assert.match(src('op-philae.js'), /fx\(battle, 'aoe', unit, \{[^}]*skill: 'philae_2', n, k: 'philae:aoe', kn: 'philae:aoehit' \}\)/);
  assert.match(src('op-akkord.js'), /battle\.fx\('sonic', \{ x: a\.x, y: a\.y, radius: rad, id: unit\.id, k: 'akkord:s2' \}\)/);
  assert.match(src('op-closur.js'), /battle\.fx\('disappear', \{ x: t\.x, y: t\.y, id: t\.id, k: 'closur:fakedeath', fake: 1 \}\)/);
  assert.match(src('op-closur.js'), /battle\.fx\('shield', \{ x: a\.x, y: a\.y, id: a\.id, src: unit\.id, k: 'closur:s1block' \}\)/);
  assert.equal([...src('op-mlyss.js').matchAll(/battle\.fx\('manifoldUp', \{[^}]*k: 'mlyss:reborn' \}\)/g)].length, 2, '流形 born / back');
  assert.match(src('op-mlyss.js'), /battle\.fx\('manifoldDown', \{[^}]*k: 'mlyss:fakedeath', fake: 1 \}\)/);
  assert.match(src('op-mitm.js'), /battle\.fx\('aoe', \{[^}]*skill: 'mitm:s1', k: 'mitm:s1' \}\)/);
  assert.match(src('op-robrta.js'), /battle\.fx\('machRun', \{ x: m\.x, y: m\.y, id: m\.id, form, \.\.\.\(on \? \{ k: 'robrta:run' \} : null\) \}\)/);
  assert.match(src('op-lumen.js'), /battle\.fx\('healField', \{ x: target\.x, y: target\.y, id: unit\.id, tgt: target\.id, t: life \}\)/);
  assert.match(src('op-mlyss.js'), /battle\.fx\('copy', \{[^}]*mode: [^}]*by: unit\.id, k: [^}]*\}\)/);
  assert.match(src('op-mlyss.js'), /battle\.fx\('pulse', \{[^}]*id: [^}]*by: unit\.id, k: 'mlyss:pull' \}\)/);
  for (const ev of ['split', 'refresh']) assert.match(src('op-mlyss.js'), new RegExp(`battle\\.fx\\('${ev}', \\{[^}]*id: [^}]*by: unit\\.id \\}\\)`));
  assert.match(src('op-mlyss.js'), /battle\.fx\('refresh', \{[^}]*id: there\.id, src: t\.id, /);
  assert.match(src('op-titi.js'), /battle\.fx\('sleepGuard', \{ x: a\.x, y: a\.y, id: a\.id, src: unit\.id \}\)/);
  assert.match(src('op-rmixer.js'), /battle\.fx\('reload', \{ x: cand\[0\]\.x, y: cand\[0\]\.y, id: cand\[0\]\.id, n: k, src: unit\.id \}\)/);
  assert.match(src('op-flamtl.js'), /battle\.fx\('riposte', \{ x: unit\.x, y: unit\.y, id: unit\.id, /);
  assert.match(src('op-papyrs.js'), /battle\.fx\('buff', \{ x: lock\.x, y: lock\.y, id: lock\.id, kind: 'lock', src: unit\.id \}\)/);
  assert.match(src('op-lumen.js'), /battle\.fx\('emergency', \{ x: t\.x, y: t\.y, id: t\.id, src: unit\.id \}\)/);
  assert.match(src('op-lemuen.js'), /battle\.fx\('lock', \{ x: A\.e\.x, y: A\.e\.y, id: A\.e\.id, src: unit\.id \}\)/);
  assert.match(src('op-lemuen.js'), /battle\.fx\('lemuenAim', \{ x: unit\.x, y: unit\.y, id: unit\.id, signal: 'aim', on: 0 \}\)/);
  // (2026-12-03) the buff / trigger sound keys these kits put on their events where test/audio-cue-links.test.js's battle cannot
  // reach them (docs/rules/audio.md 「키트가 사건에 싣는 소리 키」)
  for (const [f, re] of [
    ['op-demetr.js', /second: 1, k: 'demetr:s3fly'/], ['op-demetr.js', /back: 1, k: 'demetr:s3back'/],
    ['op-monstr.js', /fromX, fromY, k: 'monstr:s3move'/], ['op-monstr.js', /back: 1, k: 'monstr:s3back'/],
    ['op-shu.js', /tiles: fresh, k: 'shu:t1'/], ['op-shu.js', /src: unit\.id, k: 'shu:back'/], ['op-angel2.js', /signal: 'fireToToken', speed: namedRec\([^)]+\)\.speed, k: 'angel2:s3fire'/],
    ['op-lumen.js', /chargeStageKey\(unit, 'lumen', n\)/], ['op-haruka.js', /k: 'haruka:lev'/], ['op-mantra.js', /k: 'mantra:s3'/],
    ['op-logos.js', /k: 'logos:s1kill'/], ['op-lmlee.js', /kind: 'lmlee', k: 'lmlee:t2'/], ['op-jesca2.js', /kind: 'turn', shield: t\.id, k: 'jesca2:turn'/],
    ['op-swire2.js', /k: 'swire2:heal'/], ['op-swire2.js', /k: 'swire2:healhit'/], ['op-swire2.js', /k: 'swire2:throw'/], ['op-vendla.js', /k: 'vendla:s2'/],
    ['op-lemuen.js', /signal: 'aim', on: 1, k: 'lemuen:aim'/], ['op-lemuen.js', /k: \['lemuen:s2hit', 'lemuen:snipe'\]/], ['op-rockr.js', /k: 'rockr:ovs'/],
    ['op-titi.js', /k: 'titi:awake'/], ['op-philae.js', /kn: 'philae:aoehit'/], ['op-svash2.js', /kn: 'svash2:s2redhit'/],
    ['op-phatm2.js', /k: boom \? \['phatm2:boom', 'phatm2:boomstart'\] : 'phatm2:boomstart', kn: 'phatm2:boomhit' \}\)/],
  ]) assert.match(src(f), re, f);
  // the record speeds the kit rules fly their projectiles at (`speed`; docs/rules/fx.md 「투사체 정지 이펙트·스킬 투사체 명중」 끝 항목)
  for (const [f, re] of [
    ['op-meteo.js', /k: 'meteo:shell', flight, speed, \.\.\.shotLob\(unit, shell\?\.key\) \}/], ['op-cqbw.js', /k: 'cqbw:grenade', flight, speed, \.\.\.shotLob\(unit, grenade\?\.key\) \}/],
    ['op-logos.js', /k: 'logos:t1shot', mount, flight, speed, \.\.\.lob \}/], ['op-logos.js', /k: 'logos:s1shot', flight, speed: s1\.speed, \.\.\.shotLob\(unit, S1_EMIT\) \}/],
    ['op-taraxa.js', /tgt: \[a\.id\], flight, speed: rec\.speed, \.\.\.shotLob\(unit, SPLASH_SHOT\) \}/], ['op-ulpia.js', /battle\.fx\('anchor', \{[^}]*flight, speed,/],
    ['op-ironmn.js', /k: 'ironmn:crab', dir: unit\.dir,\s+\.\.\.\(Number\.isInteger\(shot\?\.mp\) \? \{ mount: shot\.mp \} : \{\}\), flight, speed \}/], ['op-heyak.js', /k: 'heyak:wind', speed \}/],
    ['op-ebnhlz.js', /speed: namedRec\(unit, nk\)\.speed[^\n]*espeed: namedRec\(unit, ek\)\.speed/],
    ['op-morphs.js', /flight, speed, k: 'morphs:rush' \}/], ['op-mcnist.js', /battle\.fx\('charge', \{[^}]*speed: shot\.speed, delay,/],
  ]) assert.match(src(f), re, `${f}: the event carries its projectile record's speed`);
  assert.match(src('op-halo2.js'), /const at = locks\[0\] \?\? unit, k = locks\.slice\(kept\)\.map\(\(\) => 'halo2:s3link'\);\s+battle\.fx\('link', \{ x: at\.x, y: at\.y, id: unit\.id, ids: locks\.map\(\(e\) => e\.id\), \.\.\.\(k\.length \? \{ k \} : null\) \}\)/);
  assert.match(src('op-ines.js'), /const ax = from\.x, ay = from\.y[\s\S]*battle\.fx\('beam', \{ x: ax, y: ay, /);
});

test('蕾缪安 S2 (2026-10-24, 묶음 S2): the aim\'s crosshair on its target and the line from her until the aim ends; S3 locks are fxgame.js\'s', () => {
  const a = kitOfficialPlan('lock', { id: 7, src: 3 }, 'lemuen', { skill: 1 });
  assert.deepEqual(a.stop, ['lemuenAim']);
  assert.deepEqual(a.play, [
    { n: 'lemuen_skill_02_crosshair_02', on: 'id', life: 'tag', tag: 'lemuenAim' },
    { n: 'lemuen_skill_02_trail_01', line: ['src', 'id'], tag: 'lemuenAim' },
  ]);
  assert.equal(kitOperator({ id: 7, src: 3 }, 'lock'), 3);
  assert.equal(kitOfficialPlan('lock', { id: 7, src: 3 }, 'lemuen', { skill: 2 }), null);
  assert.equal(kitOfficialPlan('lemuenAim', { id: 3, on: 1 }, 'lemuen'), null);
  assert.deepEqual(kitOfficialPlan('lemuenAim', { id: 3, on: 0 }, 'lemuen').stop, ['lemuenAim']);
  // 莎草 S2: the locked ally's mark for the skill; 流明 T2: the emergency heal's flash on her, the mark kept
  assert.deepEqual(kitOfficialPlan('buff', { id: 7, src: 3, kind: 'lock' }, 'papyrs', { plays: PLAYS }).play, [{ on: 'id', life: 'skill', n: 'papyrs_skill2_mark_01' }]);
  assert.equal(kitOperator({ id: 7, src: 3, kind: 'lock' }, 'buff'), 3);
  const em = kitOfficialPlan('emergency', { id: 7, src: 3 }, 'lumen');
  assert.equal(em.pass, true);
  assert.deepEqual(em.play, [{ n: 'lumen_buff_01_hit', on: 'id', life: 'once' }], 'on the ally it heals (묶음 S3)');
  // a plan's `stop` also ends its tagged lines (fxgame.js officialKitFx → startLine meta)
  assert.match(GAME, /for \(const l of elines\.values\(\)\) if \(l\.tag === tag && l\.owner === opId\) l\.until = Math\.min\(l\.until, clockS\);/);
  assert.match(GAME, /const meta = \{ \.\.\.\(p\.tag \|\| p\.life === 'skill' \? \{ tag: p\.tag \?\? null, owner: opId, skill: p\.life === 'skill' \} : null\), hook: op \};/);
});

test('溯光星源 S3 and 伊内丝 S3 (2026-10-24, 묶음 S4): one line through the locks for the skill; the recalled sentry stops where it stood', () => {
  const l = kitOfficialPlan('link', { id: 3, ids: [7, 8] }, 'halo2', { skill: 2 });
  assert.deepEqual(l.stop, ['halo2Link']);
  const lock = { n: 'halo2_skill_03_buff_02', on: 'ids', held: 'halo2_s_3_link' };   // its buff's effect on each of them
  assert.deepEqual(l.play, [lock, { n: 'halo2_skill_03_line_01', line: ['ids'], tag: 'halo2Link', life: 'skill' }]);
  // one lock left: the line hides until there are two (LockTargetAbility.OnTick)
  assert.deepEqual(kitOfficialPlan('link', { id: 3, ids: [7] }, 'halo2', { skill: 2 }), { ...l, play: [lock] });
  assert.equal(kitOperator({ id: 3, ids: [7, 8] }, 'link'), 3);
  assert.equal(kitOfficialPlan('link', { id: 3, ids: [7, 8] }, 'halo2', { skill: 1 }), null, 'her S2 pull keeps its stand-in');
  assert.deepEqual(kitOfficialPlan('beam', { id: 3, x: 1, y: 2, tx: 4, ty: 2, speed: 10 }, 'ines').play[0], { n: 'ines_skill_03_pullLabel_01', on: 'point', life: 'once' });
  // a one-field line runs through its list in order; a `life: 'skill'` line ends with the operator's skill
  assert.match(GAME, /p\.line\.length === 1 \? \[o\[p\.line\[0\]\]\]\.flat\(\)\.map\(\(id, i, a\) => \[id, a\[i \+ 1\]\]\)\.slice\(0, -1\)/);
  assert.match(GAME, /if \(l\.skill && l\.owner === \(v\.id \?\? v\.info\.id\)\) l\.until = Math\.min\(l\.until, clockS\);/);
});

test('焰尾 T1 and 信仰搅拌机 S1 (2026-10-24, 묶음 S1): a dodge flashes and holds the evade buff until the riposte, a reload tips its ally', () => {
  const d = kitOfficialPlan('dodge', { id: 1 }, 'flamtl', { plays: PLAYS });
  assert.equal(d.pass, true, 'the dodge keeps its text');
  assert.deepEqual(d.play.map((p) => [p.n, p.on, p.life ?? null, p.slot ?? null]), [
    ['flamtl_flash_01', 'op', 'once', null], ['flamtl_buff_01', 'op', null, 'flamtlEvade'],
  ]);
  assert.deepEqual(kitOfficialPlan('riposte', { id: 1 }, 'flamtl').play, [{ slot: 'flamtlEvade', off: true }]);
  assert.equal(kitOfficialPlan('dodge', { id: 1 }, 'chen3'), null, "another operator's dodge has no rule");
  // the event's operator is the 信仰搅拌机 (`src`), the tip goes on the reloaded ally (`id`)
  assert.equal(kitOperator({ id: 7, src: 3, n: 1 }, 'reload'), 3);
  assert.deepEqual(kitOfficialPlan('reload', { id: 7, src: 3, n: 1 }, 'rmixer', { plays: PLAYS }).play, [{ on: 'id', n: 'rmixer_skill_01_tip_01', life: 'once' }]);
});

// (one index for the file: the layer module loads it once)
const files = { '/assets/local/fx/index.json': { bundles: {
  horn: ['horn_buff_01_convert_start', 'horn_skill_02_buff_03_front'], ines: ['ines_label_01'],
  cetsyr: ['cetsyr_trail_01', 'cetsyr_trail_start', 'cetsyr_skill_02_trail_01', 'cetsyr_skill_02_trail_start'],
  billro: ['billro_skill_01_buff_01', 'billro_skill_01_buff_02', 'billro_skill_01_buff_01_02'],
  mudrok: ['mudrok_buff_01_begin', 'mudrok_buff_01_hit'], common: ['common_buff_parry_01'], podego: ['common_heal_hit_01'],
  pfx_enemy_14: ['enemy_xi_skill_02_buff_hit', 'enemy_xi_skill_02_buff_03'], pfx_enemy_8: ['enemy_mdrock_skill_01_buff_hit', 'enemy_mdrock_skill_buff_05'],
  pfx_enemy_6: ['enemy_hummbd_die_02'],
  // 묶음 S3: the 'dmg' / 'heal' moments' prefabs
  bubble: ['bubble_talent_buff'], skadi2: ['skadi2_skill_01_hit', 'skadi2_skill_01_hit_02'], reed2: ['reed2_treat_01'],
  excu2: ['excu2_skill_03_aim_01'], thorn2: ['thorn2_skill_hit'], lumen: ['lumen_buff_01_hit'],
  // 묶음 S6
  snhunt: ['snhunt_talent_01_hit', 'snhunt_talent_01_hit_02'], vulpis: ['vulpis_buff_01'], vendla: ['vendla_attack_hit_02'],
  ascln: ['ascln_skill_02_death_01'],
  // 묶음 S8
  philae: ['philae_skill_02_hit_01', 'philae_skill_02_hit_02'], malist: ['malist_hit_extra'], indigo: ['indigo_skill_02_buff_03'],
  haini: ['haini_skill_02_buff_01', 'haini_skill_02_buff_02', 'haini_skill_02_weapon_01'], whitw2: ['whitw2_skill_03_mark_01', 'whitw2_skill_03_mark_02'],
} } };
// the enemy bindings the file reads (the layer keeps the first one it loads): 远眺's ON_OWNER_KILLED CreateEffect (enemy-modes.json
// `buffEvent`, enemy_bindings.py) and the effect's prefab
files['/assets/local/fx/enemy-modes.json'] = { $fx: { enemy_hummbd_die_02: ['pfx_enemy_6', 'enemy_hummbd_die_02'] },
  enemy_1407_hummbd: { buffEvent: { enemy_hummbd_t: { 3: ['enemy_hummbd_die_02'] } } } };
// 2026-10-31 (fx.md 「공용(절차) 이펙트 제거」): 赤刃明霄陈 S2's slashes, 丰川祥子's fever
Object.assign(files['/assets/local/fx/index.json'].bundles, {
  chen3: [1, 2, 3, 4, 5, 6].map((i) => `chen3_skill_02_hit_0${i}`), oblvns: ['oblvns_combat_01_start'],
});
// 2026-11-03: 遥's, 白铁's, 缇缇's kit moments, 赫拉格's revive and module (the index loads once per module: the layer tests share it)
Object.assign(files['/assets/local/fx/index.json'].bundles, {
  haruka: ['haruka_talent_02_hit'], ironmn: ['ironmn_beidong_buff'], titi: ['titi_attack_hit_01', 'titi_skill_03_line_01'],
  helage: ['helage_attack_01_hit'], uniequip: ['equipment_system_musha_buff_y', 'uniequip_002_musha_02'],
  // 斥罪's and 逻各斯's kit moments
  judge: ['judge_shield_all_01', 'judge_shield_start_01', 'judge_shield_break_01', 'judge_reboun_hit_01', 'judge_skill_02_weapon_hit_01', 'judge_skill_02_hit_01'],
  headb2: ['headb2_highground', 'headb2_highground_hit'],
  logos: ['logos_skill1_hit_03', 'logos_talent_start_01', 'logos_talent_trail_01', 'logos_talent_hit_01', 'logos_skill1_trail_02',
    'logos_skill1_hit_02', 'logos_skill2_line_01', 'logos_skill3_range_end_01'],
  // 贝洛内's, Mon3tr's and 维伊's
  demetr: ['demetr_skill3_restart_begin_01'], monstr: ['monstr_skill_03_begin_02', 'monstr_skill_03_begin_03', 'monstr_skill_03_end_02'],
  monstr_token: ['token_monstr_prosts_skill_03_start'],
  wisdel: ['wisdel_skill_02_hit'],
  veen: ['veen_trail_01', 'veen_trail_02', 'veen_attack_rank_01_hit_02', 'veen_attack_rank_02_hit_02', 'veen_skill_03_trail_02', 'veen_skill_03_hit_02'],
});
files['/assets/local/fx/index.json'].equips = { uniequip_003_helage: ['equipment_system_musha_buff_y'] };
files['/assets/local/fx/index.json'].bundles.reed2.push('reed2_skill_02_fireball_01', 'reed2_skill_02_fireball_02', 'reed2_skill_02_fireball_hit');
const settle = () => new Promise((r) => setTimeout(r, 5));

test("fxgame.js: 위셔델's overload shots fly no shell, and her shade arrives without the generic ring", async () => {
  const fetch0 = globalThis.fetch;
  globalThis.fetch = async (url) => (files[url] ? { ok: true, json: async () => files[url] } : { ok: false, json: async () => null });
  try {
    const layer = createFxLayer({ host: null, above: null, quality: () => 'high' });
    await settle();
    const unit = (id, defId, kind) => ({ id, x: 1, y: 1, alive: true, info: { id, side: 'ally', defId, kind, skillIndex: 1 } });
    const views = new Map([[1, unit(1, 'char_1035_wisdel')], [2, unit(2, 'token_10035_wisdel_wward', 'token')]]);
    const shell = fxEvent('bombardShell', { x: 4, y: 3, id: 1, r: 1, t: 0.25 });
    layer.onEvent(shell, views);
    assert.equal(layer.ownsFx(shell), true, 'hers draws nothing of the shell: fx.js does not fly it');
    const summon = fxEvent('summon', { x: 2, y: 2, id: 2, src: 1 });
    layer.onEvent(summon, views);
    assert.equal(layer.ownsFx(summon), true, 'no generic ring as the shade arrives');
  } finally { globalThis.fetch = fetch0; }
});

test('fxgame.js: a planned event is taken from its stand-in only when one of its prefabs is extracted', async () => {
  const fetch0 = globalThis.fetch;
  globalThis.fetch = async (url) => (files[url] ? { ok: true, json: async () => files[url] } : { ok: false, json: async () => null });
  try {
    const layer = createFxLayer({ host: null, above: null, quality: () => 'high' });
    await settle();
    const horn = { id: 1, x: 0, y: 0, alive: true, info: { id: 1, side: 'ally', defId: 'char_4039_horn', skillIndex: 1 } };
    const ines = { id: 2, x: 3, y: 0, alive: true, info: { id: 2, side: 'ally', defId: 'char_4087_ines' } };
    const views = new Map([[1, horn], [2, ines]]);
    const bb = fxEvent('bloodBattle', { x: 0, y: 0, id: 1 });
    layer.onEvent(bb, views);
    assert.equal(layer.ownsFx(bb), true);
    const ov = fxEvent('overload', { x: 0, y: 0, id: 1 });
    layer.onEvent(ov, views);
    assert.equal(layer.ownsFx(ov), true);
    // facing UP: the _back variant, not extracted here → nothing of it plays; the event stays silenced (standInOff)
    horn.dir = 'UP';
    const ov2 = fxEvent('overload', { x: 0, y: 0, id: 1 });
    layer.onEvent(ov2, views);
    assert.equal(layer.ownsFx(ov2), true, 'standInOff still drops the stand-in');
    const st = fxEvent('sentry', { x: 3, y: 0, id: 2 });
    layer.onEvent(st, views);
    assert.equal(layer.ownsFx(st), true);
    // her recall ends it and keeps its own (informational) beam
    const beam = fxEvent('beam', { x: 3, y: 0, tx: 3, ty: 0, id: 2 });
    layer.onEvent(beam, views);
    assert.equal(layer.ownsFx(beam), false);
  } finally { globalThis.fetch = fetch0; }
});

test('fxgame.js: slots on and around a unit, 泥岩\'s and “自在”\'s block effects', async () => {
  const fetch0 = globalThis.fetch;
  globalThis.fetch = async (url) => (files[url] ? { ok: true, json: async () => files[url] } : { ok: false, json: async () => null });
  try {
    const plays = [];
    const layer = createFxLayer({ host: null, above: null, quality: () => 'high', trace: (p) => plays.push(p) });
    await settle();
    const op = (id, defId) => ({ id, x: id, y: 0, alive: true, info: { id, side: 'ally', defId, skillIndex: 0 } });
    const views = new Map([[1, op(1, 'char_4134_cetsyr')], [2, op(2, 'char_426_billro')], [3, op(3, 'char_311_mudrok')], [4, op(4, 'char_1014_nearl2')]]);
    const ev = (name, o) => layer.onEvent(fxEvent(name, { x: 0, y: 0, ...o }), views);
    const got = () => plays.splice(0).filter((p) => p.kind === 'spawn').map((p) => p.names[0]).sort();
    // (sent without awaiting: node has no WebP, the first spawn's check fails the layer for later events)
    ev('motes', { id: 1, n: 3, cap: 3, sk: 0 });
    assert.deepEqual(got(), ['cetsyr_trail_01', 'cetsyr_trail_01', 'cetsyr_trail_01', 'cetsyr_trail_start', 'cetsyr_trail_start', 'cetsyr_trail_start']);
    ev('motes', { id: 1, n: 2, cap: 3, sk: 0 });
    assert.deepEqual(got(), [], 'the two left keep running');
    ev('motes', { id: 1, n: 3, cap: 3, sk: 0 });
    assert.deepEqual(got(), ['cetsyr_trail_01', 'cetsyr_trail_start'], 'one comes back');
    ev('motes', { id: 1, n: 6, cap: 6, sk: 2 });
    assert.deepEqual(got(), [...Array(6).fill('cetsyr_skill_02_trail_01'), ...Array(3).fill('cetsyr_skill_02_trail_start')], 'S2: six, three new');
    ev('charges', { id: 2, n: 1 });
    assert.deepEqual(got(), ['billro_skill_01_buff_01']);
    ev('charges', { id: 2, n: 2 });
    assert.deepEqual(got(), ['billro_skill_01_buff_01_02', 'billro_skill_01_buff_02']);
    ev('charges', { id: 2, n: -1 });
    assert.deepEqual(got(), []);
    ev('stacks', { id: 3, buff: 'mudrok:layers', n: 2, max: 3 });
    assert.deepEqual(got(), ['mudrok_buff_01_begin']);
    ev('parry', { id: 3, buff: 'mudrok:layers' });
    // 2026-10-23: and the layer graph's CreateEffect common_heal_hit_01 after it (from a bundle that holds it)
    assert.deepEqual(got(), ['common_heal_hit_01', 'mudrok_buff_01_hit'], "her layers' blackboard `effect`, then the heal hit");
    ev('parry', { id: 4, buff: 'nearl2:shield' });
    assert.deepEqual(got(), ['common_buff_parry_01']);
    // “自在”'s amount barrier: the block effect only for a hit taken whole, the last layer's break its _buff_03
    views.set(5, { id: 5, x: 5, y: 0, alive: true, info: { id: 5, side: 'enemy', defId: 'enemy_1517_xi' } });
    ev('parry', { id: 5, buff: 'ab:xiShield[a]', whole: 1, broke: 0 });
    assert.deepEqual(got(), ['enemy_xi_skill_02_buff_hit']);
    ev('parry', { id: 5, buff: 'ab:xiShield[b]', whole: 0, broke: 1 });
    assert.deepEqual(got(), [], 'a middle layer drained by a bigger hit: no block, no break effect');
    ev('parry', { id: 5, buff: 'ab:xiShield[c]', whole: 1, broke: 1 });
    assert.deepEqual(got(), ['enemy_xi_skill_02_buff_03', 'enemy_xi_skill_02_buff_hit']);
    // the enemy 泥岩: its last layer's break, and its barrier's own 'shieldBreak' then draws no 2D shatter
    views.set(6, { id: 6, x: 6, y: 0, alive: true, info: { id: 6, side: 'enemy', defId: 'enemy_1511_mdrock' } });
    ev('parry', { id: 6, buff: 'ab:rockPower[3]', whole: 0, broke: 1 });
    assert.deepEqual(got(), ['enemy_mdrock_skill_buff_05']);
    const br = fxEvent('shieldBreak', { x: 0, y: 0, id: 6 });
    layer.onEvent(br, views);
    assert.equal(layer.ownsFx(br), true);
    const br2 = fxEvent('shieldBreak', { x: 0, y: 0, id: 6 });
    layer.onEvent(br2, views);
    assert.equal(layer.ownsFx(br2), false, 'once: a later break without its official effect keeps the stand-in');
    // 远眺 killed (not silenced): enemy_hummbd_t's ON_OWNER_KILLED effect (ebuffSwitch, the sim names buff and ev 3) instead of the 2D ring
    views.set(7, { id: 7, x: 7, y: 0, alive: false, info: { id: 7, side: 'enemy', defId: 'enemy_1407_hummbd' } });
    const ex = fxEvent('explode', { x: 7, y: 0, r: 1, kind: 'expose', id: 7, buff: 'enemy_hummbd_t', ev: 3 });
    layer.onEvent(ex, views);
    assert.deepEqual(got(), ['enemy_hummbd_die_02']);
    assert.equal(layer.ownsFx(ex), true);
  } finally { globalThis.fetch = fetch0; }
});

test('fxgame.js (2026-10-24, 묶음 S3): the moments a \'dmg\' / \'heal\' names play on their owner\'s target, a timed slot per attacker', async () => {
  const fetch0 = globalThis.fetch;
  globalThis.fetch = async (url) => (files[url] ? { ok: true, json: async () => files[url] } : { ok: false, json: async () => null });
  try {
    const plays = [];
    const layer = createFxLayer({ host: null, above: null, quality: () => 'high', trace: (p) => plays.push(p) });
    await settle();
    const unit = (id, defId, side = 'ally') => ({ id, x: id, y: 0, alive: true, info: { id, side, defId, skillIndex: 0 } });
    const views = new Map([[1, unit(1, 'char_381_bubble')], [2, unit(2, 'char_1012_skadi2')], [3, unit(3, 'char_1020_reed2')],
      [4, unit(4, 'char_1032_excu2')], [5, unit(5, 'char_4042_lumen')], [6, unit(6, 'char_285_medic2')], [9, unit(9, 'enemy_1007_slime', 'enemy')]]);
    const got = () => plays.splice(0).filter((p) => p.kind === 'spawn').map((p) => `${p.names[0]}@${p.on}`).sort();
    // 泡泡 T1: the hit she takes from 9 → the debuff on 9, one slot per attacker (a second hit keeps it)
    layer.onEvent(['dmg', 1, 50, 'phys', 0, 9, 0, null, [['bubble_t_1[atk_down]', 1, 5]]], views);
    assert.deepEqual(got(), ['bubble_talent_buff@9']);
    layer.onEvent(['dmg', 1, 50, 'phys', 0, 9, 0, null, [['bubble_t_1[atk_down]', 1, 5]]], views);
    assert.deepEqual(got(), [], 'kept (its life runs from the latest hit)');
    // 浊心斯卡蒂 S1: the protected ally's hit → _hit on her, _hit_02 on the ally
    layer.onEvent(['dmg', 6, 80, 'phys', 0, 9, 0, null, [['skadi2_s_1[protect]', 2]]], views);
    assert.deepEqual(got(), ['skadi2_skill_01_hit@2', 'skadi2_skill_01_hit_02@6']);
    // 焰影苇草: the trait heal on the ally, 映耀's share on her
    layer.onEvent(['heal', 6, 40, 3, [['trait', 3]]], views);
    layer.onEvent(['heal', 3, 10, 3, [['reed2_t_2', 3]]], views);
    assert.deepEqual(got(), ['reed2_treat_01@3', 'reed2_treat_01@6']);
    // 圣约送葬人 S3's mark on the enemy; another operator's key of the same name plays nothing of hers
    layer.onEvent(['dmg', 9, 300, 'phys', 0, 4, 0, 0, [['excu2_s_3[mark]', 4]]], views);
    layer.onEvent(['dmg', 9, 300, 'phys', 0, 1, 0, 0, [['excu2_s_3[mark]', 1]]], views);
    assert.deepEqual(got(), ['excu2_skill_03_aim_01@9']);
    // 流明 T2: the emergency flash on the ally she heals (lumen_t_2[listener]'s BUFF_OWNER)
    layer.onEvent(fxEvent('emergency', { x: 6, y: 0, id: 6, src: 5 }), views);
    assert.deepEqual(got(), ['lumen_buff_01_hit@6']);
  } finally { globalThis.fetch = fetch0; }
});

test('fxgame.js (2026-10-24, 묶음 S6): moments behind a condition the sim decided — the target\'s flight, a slot per enemy', async () => {
  const fetch0 = globalThis.fetch;
  globalThis.fetch = async (url) => (files[url] ? { ok: true, json: async () => files[url] } : { ok: false, json: async () => null });
  try {
    const plays = [];
    const layer = createFxLayer({ host: null, above: null, quality: () => 'high', trace: (p) => plays.push(p) });
    await settle();
    const unit = (id, defId, side = 'ally', flying = false) => ({ id, x: id, y: 0, alive: true, flying, info: { id, side, defId, skillIndex: 0 } });
    const views = new Map([[1, unit(1, 'char_4211_snhunt')], [2, unit(2, 'char_4026_vulpis')], [3, unit(3, 'char_494_vendla')],
      [4, unit(4, 'char_4132_ascln')], [6, unit(6, 'char_285_medic2')], [8, unit(8, 'enemy_1106_byd_flyb', 'enemy', true)],
      [9, unit(9, 'enemy_1007_slime', 'enemy')]]);
    const got = () => plays.splice(0).filter((p) => p.kind === 'spawn').map((p) => `${p.names[0]}@${p.on}`).sort();
    // 雪猎 T1 裂云兽: _hit_02 on a flying target, _hit on a ground one
    layer.onEvent(['dmg', 8, 200, 'phys', 0, 1, 0, null, [['snhunt_t[effect]', 1]]], views);
    layer.onEvent(['dmg', 9, 200, 'phys', 0, 1, 0, null, [['snhunt_t[effect]', 1]]], views);
    assert.deepEqual(got(), ['snhunt_talent_01_hit@9', 'snhunt_talent_01_hit_02@8']);
    // 忍冬 T1 追凶: vulpis_buff_01 renewed on each addition — one slot per enemy
    layer.onEvent(['dmg', 9, 30, 'arts', 0, 2, 0, null, [['vulpis_t_1[vfx]', 2, 10]]], views);
    layer.onEvent(['dmg', 9, 30, 'arts', 0, 2, 0, null, [['vulpis_t_1[vfx]', 2, 10]]], views);
    layer.onEvent(['dmg', 8, 30, 'arts', 0, 2, 0, null, [['vulpis_t_1[vfx]', 2, 10]]], views);
    assert.deepEqual(got(), ['vulpis_buff_01@8', 'vulpis_buff_01@9']);
    // 刺玫's trait heal on the ally; 阿斯卡纶 S2 on the enemy its blow felled
    layer.onEvent(['heal', 6, 40, 3, [['trait', 3]]], views);
    layer.onEvent(['dmg', 9, 500, 'phys', 0, 6, 0, null, [['ascln_s_2[enemy]', 4]]], views);
    assert.deepEqual(got(), ['ascln_skill_02_death_01@9', 'vendla_attack_hit_02@6']);
  } finally { globalThis.fetch = fetch0; }
});

test('fxgame.js (2026-10-24, 묶음 S8): 菲莱 S2 by her rage, 至简 T1, 深靛 S2 per enemy, 海霓 S2 stages, 焰影苇草 S2 strikes, 荒芜拉普兰德 S3 marks', async () => {
  const fetch0 = globalThis.fetch;
  globalThis.fetch = async (url) => (files[url] ? { ok: true, json: async () => files[url] } : { ok: false, json: async () => null });
  try {
    const plays = [];
    const layer = createFxLayer({ host: null, above: null, quality: () => 'high', trace: (p) => plays.push(p) });
    await settle();
    const unit = (id, defId, side = 'ally') => ({ id, x: id, y: 0, alive: true, info: { id, side, defId, skillIndex: 1 } });
    const views = new Map([[1, unit(1, 'char_4148_philae')], [2, unit(2, 'char_4054_malist')], [3, unit(3, 'char_469_indigo')],
      [4, unit(4, 'char_4079_haini')], [5, unit(5, 'char_1020_reed2')], [6, unit(6, 'char_285_medic2')], [7, unit(7, 'char_1038_whitw2')],
      [8, unit(8, 'enemy_1007_slime', 'enemy')], [9, unit(9, 'enemy_1007_slime', 'enemy')]]);
    const got = () => plays.splice(0).filter((p) => p.kind === 'spawn').map((p) => `${p.names[0]}@${p.on}`).sort();
    layer.onEvent(['dmg', 8, 200, 'arts', 0, 1, 0, null, [['philae:blast', 1]]], views);
    layer.onEvent(['dmg', 9, 200, 'arts', 0, 1, 0, null, [['philae:blast:rage', 1]]], views);
    layer.onEvent(['dmg', 9, 200, 'phys', 0, 2, 0, null, [['malist_t_1', 2]]], views);
    assert.deepEqual(got(), ['malist_hit_extra@9', 'philae_skill_02_hit_01@8', 'philae_skill_02_hit_02@9']);
    // 深靛 S2: renewed by each tick — one slot per enemy
    for (const t of [8, 8, 9]) layer.onEvent(['dmg', t, 30, 'arts', 0, 3, 1, null, [['indigo_s_2[damage]', 3, 0.65]]], views);
    assert.deepEqual(got(), ['indigo_skill_02_buff_03@8', 'indigo_skill_02_buff_03@9']);
    // 海霓 S2: the first raise, then the max
    layer.onEvent(['dmg', 8, 999, 'phys', 0, 4, 0, null, [['haini:up', 4]]], views);
    assert.deepEqual(got(), ['haini_skill_02_buff_02@4']);
    layer.onEvent(['dmg', 9, 999, 'phys', 0, 4, 0, null, [['haini:full', 4]]], views);
    assert.deepEqual(got(), ['haini_skill_02_buff_01@4', 'haini_skill_02_weapon_01@4']);
    // 焰影苇草 S2: a strike from the fireball around her ally 6 — its hit flash and cooldown look ride it
    layer.onEvent(fxEvent('strike', { x: 9, y: 0, id: 9, src: 6, by: 5, cd: 1.5 }), views);
    assert.deepEqual(got(), ['reed2_skill_02_fireball_02@null', 'reed2_skill_02_fireball_hit@null'], 'on its orbit (a moving point, no unit)');
    // 荒芜拉普兰德 S3: a held target's mark over a chased one's; each enemy once
    layer.onEvent(fxEvent('whitw2Drones', { x: 7, y: 0, id: 7, d: [8, 0, 9, 0, 9, 0], t: [[8, 0], [9, 0], [9, 1]] }), views);
    assert.deepEqual(got(), ['whitw2_skill_03_mark_01@8', 'whitw2_skill_03_mark_02@9']);
  } finally { globalThis.fetch = fetch0; }
});

test('kitOfficialPlan: talent casts and 烛煌 S2\'s burning tiles (2026-10-16, 묶음 3)', () => {
  const names = (p) => p.play.map((x) => x.n);
  // 卡涅利安 生命之餐: _01, cast with every charge _02; 风笛 精密填弹: the splash hit on the extra enemy
  assert.deepEqual(names(kitOfficialPlan('talent', { id: 1, name: 'meal', charged: 0 }, 'billro')), ['billro_beidong_buff_01']);
  assert.deepEqual(names(kitOfficialPlan('talent', { id: 1, name: 'meal', charged: 1 }, 'billro')), ['billro_beidong_buff_02']);
  assert.deepEqual(kitOfficialPlan('talent', { id: 5, src: 1, name: 'splash' }, 'bpipe').play, [{ n: 'bpipe_attack_02_hit', on: 'id', life: 'once' }]);
  // 灵知 殊途同归: the infinite wrapper's cast effect for the deployment
  assert.deepEqual(kitOfficialPlan('kitHit', { id: 1, k: 'gnosis:t2' }, 'gnosis').play, [{ n: 'gnosis_beidong_buff', on: 'op', life: 'deployed' }]);
  // one slot per tile: on → the plot effect on that tile, off → ended
  assert.deepEqual(kitOfficialPlan('burnTiles', { id: 1, cells: [[5, 10, 1], [6, 10, 0]] }, 'blaze2').play, [
    { n: 'blaze2_skill_02_hit_plot', on: 'point', at: [5, 10], slot: 'burn5,10' }, { slot: 'burn6,10', off: true },
  ]);
});

test('kitOfficialPlan (묶음 S11, 2026-10-24): 余\'s teleport and burns, 百炼嘉维尔 S1\'s heal, 引星棘刺 T2\'s road tiles', () => {
  assert.deepEqual(kitOfficialPlan('teleport', { id: 5, src: 1 }, 'yu').play, [{ n: 'yu_skill2_teleport_02', on: 'id', life: 'once' }]);
  for (const k of ['yu_s_1[inverse_damage]', 'yu_t_1[enemy]', 'yu_s_3[ally]']) {
    assert.deepEqual(kitOfficialPlan('hit', { k, src: 1, id: 5 }, 'yu').play, [{ n: 'yu_skill3_annex_02', on: 'id', life: 'once' }], k);
  }
  assert.equal(kitOfficialPlan('hit', { k: 'other', src: 1, id: 5 }, 'yu'), null);
  assert.deepEqual(kitOfficialPlan('hit', { k: 'gvial2_s_1', src: 1, id: 1 }, 'gvial2').play, [{ n: 'gvial2_skill_1_heal', on: 'id', life: 'once' }]);
  // (2026-12-09, official client) one per tile 0.06 s apart in the sim's order, a row tile turned RIGHT, a column tile UP,
  // each played out on its own and none made once she has left ('free')
  assert.deepEqual(kitOfficialPlan('roadTiles', { id: 1, cells: [[3, 10], [4, 10], [3, 10, 1]] }, 'thorn2').play, [
    { n: 'thorn2_buff', on: 'point', at: [3, 10], dir: [1, 0], life: 'free' },
    { n: 'thorn2_buff', on: 'point', at: [4, 10], dir: [1, 0], life: 'free', after: 0.06 },
    { n: 'thorn2_buff', on: 'point', at: [3, 10], dir: [0, 1], life: 'free', after: 0.12 },
  ]);
  assert.match(GAME, /: p\.life === 'free' \? \{ owner: null, buff: false, on \}/);
  assert.match(GAME, /const go = \(\) => \(p\.life === 'free' && gone\.has\(opId\) \? null : spawn\([^\n]*\.\.\.\(dir \? \{ dir \} : null\)/);
});

test('引星棘刺 ALC-Y stages 2 / 3 (2026-12-03): the special alchemy unit — projectile_chr_thorn2_e003_s<skill> flown over the sim\'s `reach` (its record\'s `inTime` 0.5 s: AdvancedMovement `_onlyReachedInTime` re-sets its speed to the distance left ÷ the time left — 2026-12-16), its reach effect then on its tile until she leaves, or until the S3 area it is linked to ends (2026-12-09)', () => {
  for (const skill of [0, 1, 2]) {
    assert.deepEqual(kitOfficialPlan('thorn2Extra', { id: 1, reach: 0.5 }, 'thorn2', { skill }).play, [
      { n: 'thorn2_attack_trail', flyIn: 0.5 },
      { n: `thorn2_token_0${skill + 1}_buff`, on: 'point', life: 'deployed', tag: 'thorn2Extra', after: 0.5 },
    ], `S${skill + 1}`);
  }
  assert.deepEqual(kitOfficialPlan('thorn2Extra', { id: 1 }, 'thorn2', { skill: 0 }).play.map((p) => p.n), ['thorn2_token_01_buff'], 'no reach time: no flight drawn');
  assert.match(GAME, /if \(p\.fly \|\| p\.flyIn\) \{/);
  assert.match(GAME, /const dur = Number\(p\.flyIn\) > 0 \? Number\(p\.flyIn\) : Math\.hypot\(x1 - fx0, y1 - fy0\) \/ p\.fly/);
  assert.deepEqual(KIT_OFFICIAL.thorn2Extra.thorn2.src, ['projectile_chr_thorn2_e003_s1', 'projectile_chr_thorn2_e003_s2', 'projectile_chr_thorn2_e003_s3']);
  assert.equal(fxSpec('thorn2Extra').a, 'none', 'no stand-in');
  // linked to her S3 area (the sim's 'seaArea' `link`): held from her leaving until the area ends (its delay + duration)
  assert.deepEqual(kitOfficialPlan('seaArea', { id: 1, pts: [[0, 11], [1, 10], [4, 11]], delay: 0.5, duration: 19, link: [4, 11] }, 'thorn2').play, [
    { n: 'thorn2_skill_03_line', path: 'pts', loop: true, after: 0.5, life: 19 }, { hold: 'thorn2Extra', life: 19.5 },
  ]);
  assert.deepEqual(kitOfficialPlan('seaArea', { id: 1, pts: [], delay: 0.5, duration: 19, link: [4, 11] }, 'thorn2').play, [{ hold: 'thorn2Extra', life: 19.5 }], 'one tile with a link: no line, the hold');
  // fxgame.js: a 'deployed' play keeps its tag, a `hold` play marks her held effects of that tag, and her leaving (stopOwned)
  // turns a held one into a timed zone effect finished at that time instead of stopping it
  assert.match(GAME, /: p\.life === 'deployed' \? \{ owner: opId, buff: false, onCaster: true, until: null, on, \.\.\.\(p\.tag \? \{ tag: p\.tag \} : \{\}\) \}/);
  assert.match(GAME, /for \(const l of live\) if \(l\.owner === opId && l\.tag === p\.hold && l\.onCaster\) \{ l\.holdUntil = Math\.max\(Number\(l\.holdUntil\) \|\| 0, t\); n\+\+; \}/);
  assert.match(GAME, /if \(Number\(l\.holdUntil\) > clockS\) \{ l\.onCaster = false; l\.tag = null; l\.pinned = true; zoneEnd\(l, (?:\/\*\* @type \{number\} \*\/ \()?l\.holdUntil\)?, true\); continue; \}\s*l\.inst\.stop\(true\);/);
});

test('引星棘刺 S3 (2026-11-19): the area\'s line (Thorn2S3Renderer thorn2_skill_03_line) through the hull as it reaches — looped from three points, none for one; the thrown unit\'s reach effects until it stops with the area (2026-12-09)', () => {
  assert.deepEqual(kitOfficialPlan('seaArea', { id: 1, pts: [[4, 9], [7, 10], [4, 12]], delay: 0.5, duration: 19 }, 'thorn2').play, [
    { n: 'thorn2_skill_03_line', path: 'pts', loop: true, after: 0.5, life: 19 },
  ]);
  assert.deepEqual(kitOfficialPlan('seaArea', { id: 1, pts: [[3, 10], [7, 10]], delay: 0.5, duration: 19 }, 'thorn2').play[0].loop, false, 'two points: a segment (m_isLoop: more than two)');
  assert.equal(kitOfficialPlan('seaArea', { id: 1, pts: [[3, 10]], delay: 0.5, duration: 19 }, 'thorn2'), null, 'one tile: resultForEffect is empty, every point the same');
  assert.equal(fxSpec('seaArea').a, 'none', 'no stand-in: the \'zone\' rings are the fallback');
  // fxgame.js: a `path` play lays the line once, closes a loop back to its first point, and finishes it at its life's end
  assert.match(GAME, /if \(p\.path\) \{ if \(pathLine\(pb\.bundle, name, o\[p\.path\], !!p\.loop, Number\((?:\/\*\* @type \{View\} \*\/ \()?op\)?\.z\) \|\| 0, Number\(p\.after\) \|\| 0, Number\(p\.life\) \|\| 0, op\)\) n\+\+; continue; \}/);
  assert.match(GAME, /if \(loop && ps\.length > 2\) ps\.push\(\{ \.\.\.ps\[0\] \}\);/);
  assert.match(GAME, /l\.inst\.setPath\?\.\(ps\);\s*zoneEnd\(l, until, true\);/);
  // zoneFx: a zone's `life` (the thrown projectile's own time) ends its reach effects; 引星棘刺's unit reaches its tile at
  // SEA_TOKEN_LIFE and lives projectile_delay_time more (`dur`), stopping as the area ends (docs/rules/fx.md 「투사체가 멈출 때 끝나는 효과」)
  assert.match(GAME, /const life = Number\(o\.life\) > 0 \? Number\(o\.life\) : dur;\s*const until = clockS \+ \(life > 0 \? life : 3\);/);
  assert.match(readFileSync(path.join(KITS, 'ops/op-thorn2.js'), 'utf8'), /battle\.fx\('zone', \{ x: a\.x, y: a\.y, id: unit\.id, r: RING1, duration: SEA_DELAY \+ dur, life: SEA_TOKEN_LIFE \+ dur, thrown: 1,/);
});

test('歌蕾蒂娅 S3: glady_s3[effect]\'s glady_skill_03_buff on the target the kit binds (`tgt`), for the skill', { skip: !LOCAL_ROWS && 'the key\'s row is a client-only row' }, () => {
  const plan = kitOfficialPlan('tornado', { id: 1, tgt: 2 }, 'glady', { skill: 2, plays: PLAYS });
  assert.deepEqual(plan.play, [{ n: 'glady_skill_03_buff', on: 'tgt', life: 'skill' }]);
  assert.match(readFileSync(path.join(KITS, 'ops/op-glady.js'), 'utf8'), /battle\.fx\('tornado', \{ x: T\.x, y: T\.y, id: unit\.id, tgt: t\.alive \? t\.id : null, r: R, duration: life \}/);
});

test('纯烬艾雅法拉 S2: the barrier\'s range effect follows what it can still absorb and ends when it is spent', () => {
  const inst = (buff) => ({ def: { animSrc: [{ buff }] }, prog: [], setBuffProgress(k, r) { this.prog.push([k, r]); } });
  const KEY = 'agoat2_s_2[shield]';
  const range = { owner: 7, until: 20, inst: inst(KEY) }, other = { owner: 8, until: 20, inst: inst(KEY) };
  const held = { owner: 7, until: null, inst: inst(KEY) }, plain = { owner: 7, until: 20, inst: inst('x') };
  const list = [range, other, held, plain];
  buffProgressOn(list, { id: 7, key: KEY, r: 0.4 }, 5);
  assert.deepEqual([range.inst.prog, range.until, held.until], [[[KEY, 0.4]], 20, null], 'a level, no end');
  buffProgressOn(list, { id: 7, key: KEY, r: 0 }, 6);
  assert.deepEqual([range.until, held.until, other.until, plain.until], [6, 6, 20, 20], 'spent: hers end now, nothing else');
  assert.deepEqual([other.inst.prog, plain.inst.prog], [[], []]);
  // the kit sends r 0 as the pool runs out (its veil is then gone), and the plan cites the ability whose _effects it is
  assert.match(readFileSync(path.join(KITS, 'ops/op-agoat2.js'), 'utf8'), /const r = v\.pool0 > 0 \? Math\.ceil\(\(v\.pool \/ v\.pool0\) \* 100 - 1e-9\) \/ 100 : 0;/);
  assert.deepEqual(KIT_OFFICIAL.shield.agoat2.src, ['skchr_agoat2_2/Shield/Aura', KEY]);
});

test('a `tpl` play: the key\'s held prefabs for its life (or the key\'s LIMITED seconds), its once prefabs, its end with life unit', () => {
  const plays = { keys: { a: { held: ['a_buff'], once: ['a_start'], end: ['a_end'] }, b: { held: ['b_buff'], once: [], end: [], lim: 3 } } };
  assert.deepEqual(tplPlays({ tpl: 'a', on: 'id', life: 'unit' }, plays), [
    { on: 'id', n: 'a_buff', life: 'unit', end: 'a_end' }, { on: 'id', n: 'a_start', life: 'once' },
  ]);
  assert.deepEqual(tplPlays({ tpl: 'a', on: 'op', life: 'skill' }, plays), [{ on: 'op', n: 'a_buff', life: 'skill' }, { on: 'op', n: 'a_start', life: 'once' }]);
  assert.deepEqual(tplPlays({ tpl: 'b', on: 'op' }, plays), [{ on: 'op', n: 'b_buff', life: 3 }]);
  assert.deepEqual(tplPlays({ tpl: 'c', on: 'op' }, plays), [], 'a key the file lacks plays nothing');
  assert.deepEqual(tplPlays({ tpl: 'a', on: 'op' }, null), [], 'no file');
  assert.deepEqual(kitOfficialPlan('talent', { id: 1, name: 'extradition' }, 'lemuen', { plays: null }).play, [], 'the event keeps its stand-in');
});

test('the plans by client key play what their hand prefabs played (묶음 K2: the effect event golden does not move)', { skip: !LOCAL_ROWS && 'needs the client-only rows' }, () => {
  const p = (ev, o, b, c = {}) => kitOfficialPlan(ev, o, b, { ...c, plays: PLAYS }).play;
  assert.deepEqual(p('shield', { id: 1, duration: 12 }, 'agoat2'), [{ on: 'op', life: 12, n: 'agoat2_skill_02_range_01' }]);
  assert.deepEqual(p('summon', { id: 4, token: 'token_10058_sbell2_icetgt' }, 'sbell2'), [{ on: 'id', life: 'unit', n: 'sbell2_tile_frozen', end: 'sbell2_tile_defrost' }]);
  assert.deepEqual(p('kalts2Takeoff', { id: 1, picks: [2] }, 'kalts2'), [{ on: 'picks', n: 'kalts2_skill_03_teleport_02', life: 'once' }]);
  assert.deepEqual(p('reborn', { id: 1 }, 'etlchi'), [{ on: 'op', life: 3, n: 'etlchi_innate_hit_01' }]);
});

test('fxgame.js (2026-10-31): 赤刃明霄陈 S2 counts her slashes from _hit_01 every cast; 丰川祥子\'s fever plays no Combat cast', async () => {
  const fetch0 = globalThis.fetch;
  globalThis.fetch = async (url) => (files[url] ? { ok: true, json: async () => files[url] } : { ok: false, json: async () => null });
  try {
    const plays = [];
    const layer = createFxLayer({ host: null, above: null, quality: () => 'high', trace: (p) => plays.push(p) });
    await settle();
    const op = (id, defId) => ({ id, x: id, y: 0, alive: true, info: { id, side: 'ally', defId, skillIndex: 1 } });
    const views = new Map([[1, op(1, 'char_1050_chen3')], [2, op(2, 'char_4182_oblvns')]]);
    const ev = (name, o) => { const e = fxEvent(name, { x: 0, y: 0, ...o }); layer.onEvent(e, views); return e; };
    const got = () => plays.splice(0).filter((p) => p.kind === 'spawn').map((p) => p.names[0]);
    // (sent without awaiting: node has no WebP, the first spawn's check fails the layer for later events)
    ev('chen3Vanish', { id: 1, form: 'vanish' });
    for (let i = 0; i < 3; i++) ev('swordStorm', { id: 1, r: 0.6 });
    ev('chen3Vanish', { id: 1, form: 'vanish' });   // the next cast (the sim's AbilityStandard spellCnt back to 0)
    ev('swordStorm', { id: 1, r: 0.6 });
    assert.deepEqual(got(), ['chen3_skill_02_hit_01', 'chen3_skill_02_hit_02', 'chen3_skill_02_hit_03', 'chen3_skill_02_hit_01']);
    const fever = ev('sunBurst', { id: 2 });
    assert.deepEqual(got(), [], 'no prefab of hers for the fever');
    assert.equal(layer.ownsFx(fever), true, 'and no 2D ring (standInOff)');
  } finally { globalThis.fetch = fetch0; }
});

test('fxgame.js (2026-10-31): 卡西米尔\'s [ex] wave lasts its buff [ex_damage_effect] (LIMITED 0.5 s), then its _delayToFinish', () => {
  assert.match(GAME, /const TPL_BUFF_S = \{ common_071_bond_kazimierz_hit_01_new: 0\.5, /);
  assert.match(GAME, /if \(life > 0\) p\.then\(\(l\) => \{ if \(l\) zoneEnd\(l, Math\.max\(clockS, t0 \+ life\), true\); \}\);/);
});

test('kitOfficialPlan (2026-11-03): 遥\'s breaking bubble, 白铁\'s recovered device, 缇缇\'s sleep ticks and spread, 赫拉格\'s revive', () => {
  const p = (ev, o, b) => kitOfficialPlan(ev, o, b)?.play;
  // 遥: haruka_talent_02_hit on the holder only with the T2 heal (FilterByBlackboardValue heal_scale > 0)
  assert.deepEqual(p('kitHit', { id: 5, src: 1, k: 'haruka:break', heal: 1 }, 'haruka'), [{ n: 'haruka_talent_02_hit', on: 'id', life: 'once' }]);
  assert.deepEqual(p('kitHit', { id: 5, src: 1, k: 'haruka:break', heal: 0 }, 'haruka'), []);
  assert.equal(p('kitHit', { id: 5, src: 1, k: 'haruka:float' }, 'haruka'), undefined, 'another key of hers: no rule');
  assert.deepEqual(p('kitHit', { id: 1, src: 1, from: 7, k: 'ironmn_t_2' }, 'ironmn'), [{ n: 'ironmn_beidong_buff', on: 'op', life: 'once' }]);
  // 缇缇: each sleeping enemy of the tick; the spread's line from the knocked-out sleeper to each new one
  assert.deepEqual(p('kitHit', { id: 1, k: 'titi:t1', n: 2, ids: [8, 9] }, 'titi'), [{ n: 'titi_attack_hit_01', on: 'ids', life: 'once' }]);
  assert.deepEqual(p('kitHit', { id: 1, k: 'titi:spread', n: 1, from: 8, to: [9] }, 'titi'), [{ n: 'titi_skill_03_line_01', line: ['from', 'to'], life: 'once' }]);
  assert.deepEqual(p('undying', { id: 1 }, 'helage'), [{ n: 'uniequip_002_musha_02', bundle: 'uniequip', on: 'op', life: 'once' }]);
});

test('fxgame.js (2026-11-03): a module\'s deploy effects (_PlayUniEquipEffect) on each deploy, not after a 【移动】; the kit moments above', async () => {
  const fetch0 = globalThis.fetch;
  globalThis.fetch = async (url) => (files[url] ? { ok: true, json: async () => files[url] } : { ok: false, json: async () => null });
  try {
    const plays = [];
    const layer = createFxLayer({ host: null, above: null, quality: () => 'high', trace: (q) => plays.push(q), dry: true });
    await settle();
    const op = (id, defId, equip) => ({ id, x: id, y: 0, alive: true, info: { id, side: 'ally', kind: 'op', defId, spine: defId, skillIndex: 0, ...(equip ? { equip } : {}) } });
    const views = new Map([[1, op(1, 'char_188_helage', 'uniequip_003_helage')], [2, op(2, 'char_4202_haruka')], [3, op(3, 'char_4072_ironmn')],
      [4, op(4, 'char_4155_titi')], [5, op(5, 'char_188_helage')],
      [8, { id: 8, x: 8, y: 0, alive: true, info: { id: 8, side: 'enemy', defId: 'enemy_1007_slime' } }],
      [9, { id: 9, x: 9, y: 0, alive: true, info: { id: 9, side: 'enemy', defId: 'enemy_1007_slime' } }]]);
    const cam = { liftFor: () => 0, scaleAt: () => 64, dist: 10 };
    const mod = () => plays.splice(0).filter((q) => q.kind === 'spawn' && q.tag === 'born').map((q) => q.names[0]).filter((n) => !/^common_/.test(n));
    const got = () => plays.splice(0).filter((q) => q.kind === 'spawn').map((q) => `${q.names[0]}@${q.on}`).sort();
    for (const id of [1, 5]) layer.onEvent(['deploy', id], views);
    layer.update(0.016, cam, { width: 10, height: 10 });
    assert.deepEqual(mod(), ['equipment_system_musha_buff_y'], 'the one with the module, once');
    layer.onEvent(['deploy', 1], views);   // a 【移动】: deployed again without leaving
    layer.update(0.016, cam, { width: 10, height: 10 });
    assert.deepEqual(mod(), []);
    layer.onEvent(['die', 1, 'withdraw'], views);
    layer.onEvent(['deploy', 1], views);
    layer.update(0.016, cam, { width: 10, height: 10 });
    assert.deepEqual(mod(), ['equipment_system_musha_buff_y'], 'a new deployment after a retreat');
    const ev = (name, o) => layer.onEvent(fxEvent(name, { x: 0, y: 0, ...o }), views);
    ev('undying', { id: 1 });
    ev('kitHit', { id: 8, src: 2, k: 'haruka:break', heal: 1 });
    ev('kitHit', { id: 3, src: 3, from: 7, k: 'ironmn_t_2' });
    ev('kitHit', { id: 4, k: 'titi:t1', n: 2, ids: [8, 9] });
    assert.deepEqual(got(), ['haruka_talent_02_hit@8', 'ironmn_beidong_buff@3', 'titi_attack_hit_01@8', 'titi_attack_hit_01@9', 'uniequip_002_musha_02@1']);
  } finally { globalThis.fetch = fetch0; }
});

test('kitOfficialPlan (2026-11-03): 斥罪\'s barrier start / break, reflect and S2 pulse; 逻各斯\'s lock, shots, execution, S3 end', () => {
  const p = (ev, o, b) => kitOfficialPlan(ev, o, b)?.play;
  // 斥罪: judge_t_1[effect]'s start / break by the kit's stack count; judge_t_2 on the enemy struck back; each S2 pulse on her
  assert.deepEqual(p('kitHit', { id: 1, src: 1, k: 'judge:barrier', on: 1 }, 'judge'), [{ n: 'judge_shield_start_01', on: 'op', life: 'once' }]);
  assert.deepEqual(p('kitHit', { id: 1, src: 1, k: 'judge:barrier', on: 0 }, 'judge'), [{ n: 'judge_shield_break_01', on: 'op', life: 'once' }]);
  assert.deepEqual(p('thorns', { id: 1, target: 8 }, 'judge'), [{ n: 'judge_reboun_hit_01', on: 'target', life: 'once' }]);
  assert.deepEqual(p('aoe', { id: 1, skill: 'judge:atonement', n: 0 }, 'judge'), [{ n: 'judge_skill_02_weapon_hit_01', on: 'op', life: 'once' }, { n: 'judge_skill_02_hit_01', on: 'targets', life: 'once' }]);
  // 怒潮凛冬's 高台: the tile's effect, the hit on what it damages; 黑键's 残影: _start_01 now, _hit and _range at its strike (`t`)
  assert.deepEqual(p('aoe', { id: 1, skill: 'headb2:highland', targets: [8] }, 'headb2'), [{ n: 'headb2_highground', on: 'point', life: 'once' }, { n: 'headb2_highground_hit', on: 'targets', life: 'once' }]);
  // 娜仁图亚 S3 吞日's recall blast (narant_s_3[AOE]): the slash on her, AOEDamage's `_hitEffectKey` on each enemy struck (2026-12-09)
  assert.deepEqual(p('aoe', { id: 1, skill: 'narant:sunswallower', targets: [8] }, 'narant'), [{ n: 'narant_skill_03_slash_01', on: 'op', life: 'once' }, { n: 'narant_skill_03_hit_04', on: 'targets', life: 'once' }]);
  // 死芒 (2026-12-09): S1's strike around a summon (necras_t_3 on it: `tok`); a 悲叹的仆役's T1 upgrade (`up`; the heal alone draws
  // nothing) and the special form's S3 upgrades (`n`: necras_upgrade_dragon[vfx] from the 3rd, [vfx] _02 from the 6th, one slot
  // each); S2's link: the projectile reaching an enemy (on 1) and re-hitting it with each tick hold necras_skill_02_hit_01 on it
  // until the link ends (on 0, docs/rules/fx.md 「선발 네크라스의 소환물·S1·S2 이펙트」), the tick's own (necras_s_2) its length
  const nt = (n, on = 'id') => ({ n, on, life: 'once', bundle: 'necras_token' });
  assert.deepEqual(p('aoe', { id: 1, skill: 'necras:s1', tok: 7 }, 'necras'), [nt('token_necras_skeltn1_range_01', 'tok')]);
  assert.equal(p('aoe', { id: 7, src: 1, skill: 'necras:dragon' }, 'necras'), undefined);
  assert.deepEqual(p('grow', { id: 7, src: 1, up: 1 }, 'necras'), [nt('token_necras_skeltn1_levelup_01'), { ...nt('token_necras_skeltn1_buff_01'), life: 'unit' }]);
  assert.equal(p('grow', { id: 7, src: 1 }, 'necras'), undefined);
  const vfx = (n) => p('grow', { id: 7, src: 1, n }, 'necras').slice(2).map((x) => [x.n, x.slot]);
  assert.deepEqual(vfx(2), []);
  assert.deepEqual(vfx(5), [['token_necras_skeltn2_buff_01', 'necrasVfx0'], ['token_necras_skeltn2_buff_01_02', 'necrasVfx1']]);
  assert.deepEqual(vfx(6), [['token_necras_skeltn2_buff_02', 'necrasVfx0'], ['token_necras_skeltn2_buff_02_02', 'necrasVfx1']]);
  // (2026-12-10) the special form's Dragon mode, as it is born; a later switch of its modes plays nothing
  assert.deepEqual(p('tokenMode', { id: 8, src: 1, mode: 'Dragon', born: 1 }, 'necras').map((x) => [x.n, x.on, x.life]),
    [['token_necras_skeltn2_birth_01', 'id', 'once'], ['token_necras_skeltn1_birth_01', 'id', 'once'], ['token_necras_skeltn2_buff_00', 'id', 'unit']]);
  assert.ok(!p('tokenMode', { id: 8, src: 1, mode: 'Skill' }, 'necras'));
  const linkHit = { n: 'necras_skill_02_hit_01', on: 'id', life: 'tag', tag: 'necrasLink:8', leave: true };
  assert.equal(p('sleep', { id: 8, src: 1 }, 'necras'), undefined);
  assert.ok(KIT_NO_STAND_IN.has('necras|sleep'));
  assert.deepEqual(p('necrasLink', { id: 8, src: 1, on: 1 }, 'necras'), [linkHit]);
  assert.deepEqual(kitOfficialPlan('necrasLink', { id: 8, src: 1, on: 0 }, 'necras').stop, ['necrasLink:8']);
  assert.deepEqual(p('necrasLink', { id: 8, src: 1, on: 0 }, 'necras'), []);
  assert.equal(kitOperator({ id: 8, src: 1, on: 0 }, 'necrasLink'), 1);
  assert.deepEqual(p('hit', { id: 8, src: 1, k: 'necras_s_2' }, 'necras'), [{ n: 'necras_skill_02_hit_01', on: 'id', life: 'once' }, linkHit]);
  const necrasKit = readFileSync(path.join(KITS, 'ops/op-necras.js'), 'utf8');
  for (const re of [/battle\.fx\('grow', \{ x: s\.x, y: s\.y, id: s\.id, src: unit\.id/, /battle\.fx\('grow', \{ x: d\.x, y: d\.y, id: d\.id, src: unit\.id/, /battle\.fx\('sleep', \{[^}]*src: unit\.id/, /battle\.fx\('necrasLink', \{ x: l\.e\.x, y: l\.e\.y, id: l\.e\.id, src: unit\.id, on: 1 \}\)/, /skill: 'necras:s1', tok: s\.id/, /b\.fx\('aoe', \{[^}]*src: owner\.id/, /moment: 'necras_s_2'/]) assert.match(necrasKit, re, "死芒's kit names her on her summons' and her targets' events (docs/rules/fx.md 「선발 네크라스의 소환물·S1·S2 이펙트」)");
  // 伊芙利特 (2026-12-09): S3's first tick lays ifrit_skill_03_range on each tile of her range for the skill (skchr_ifrit_3's
  // RangeEffectEmitter); the later ticks, without `cells`, nothing (docs/rules/fx.md 「선발 이프리트의 S2·S3 이펙트」)
  assert.deepEqual(p('flame', { id: 1, cells: [[3, 2], [4, 2]] }, 'ifrit'), [
    { n: 'ifrit_skill_03_range', on: 'point', at: [3, 2], life: 'skill' }, { n: 'ifrit_skill_03_range', on: 'point', at: [4, 2], life: 'skill' }]);
  assert.deepEqual(p('flame', { id: 1 }, 'ifrit'), []);
  const ifritKit = readFileSync(path.join(KITS, 'ops/op-ifrit.js'), 'utf8');
  for (const re of [/battle\.fx\('flame', \{[^}]*\.\.\.\(first \? \{ cells: /, /status: `\$\{S2_BUFF\}:\$\{unit\.id\}`/, /const S2_BUFF = 'ifrit_s_2'/]) {
    assert.match(ifritKit, re, "伊芙利特's kit sends S3's range tiles on the first tick and wears S2's ifrit_s_2 as a status (docs/rules/fx.md 「선발 이프리트의 S2·S3 이펙트」)");
  }
  // 司霆惊蛰 (2026-12-14): S1's cast then one hit per strike; S2's edge line from the landing's end; 明断 / 追责's tile effect at
  // the cast. 左乐: each S3 slash's hit group on the enemies it strikes; SBL-Y's module effect (docs/rules/fx.md 「선발 레이즈 더
  // 썬더브링어·레싱·좌락」)
  assert.deepEqual(p('aoe', { id: 1, skill: 'leizi2:s1' }, 'leizi2'), [{ n: 'leizi2_skill_01_start_01', on: 'op', life: 'once' }]);
  assert.deepEqual(p('aoe', { id: 1, skill: 'leizi2:s1', tgts: [5, 5, 5] }, 'leizi2'), [{ n: 'leizi2_skill_01_hit', on: 'tgts', life: 'once' }]);
  assert.deepEqual(p('field', { id: 1, cells: [[3, 2]] }, 'leizi2'), [{ n: 'leizi2_skill_02_range_line', edge: 'cells', slot: 'leizi2Edge', life: 'skill' }]);
  assert.deepEqual(p('lightning', { id: 1, x: 3, y: 2 }, 'leizi2'), [{ n: 'leizi2_talent_02_hit', on: 'point', life: 'once' }]);
  // … and S3's currents: each start / rebound moves its one trail on the ground (`drift`, keyed by the current's number)
  assert.deepEqual(p('pulse', { id: 1, skill: 'leizi2:current', n: 7, dx: -1, dy: 0, life: 2.5 }, 'leizi2'),
    [{ n: 'leizi2_skill_03_hit_trail_up', drift: { key: 'current:7', dx: -1, dy: 0 }, life: 2.5 }]);
  assert.deepEqual(p('aoe', { id: 1, tgts: [5], last: 0 }, 'zuole').map((x) => x.n), ['zuole_skill_03_hit_01']);
  assert.deepEqual(p('aoe', { id: 1, tgts: [5], last: 1 }, 'zuole').map((x) => x.n), ['zuole_skill_03_hit_02']);
  assert.deepEqual(p('revive', { id: 1 }, 'zuole'), [{ n: 'uniequip_002_musha_02', bundle: 'uniequip', on: 'op', life: 'once' }]);
  const leiziKit = readFileSync(path.join(KITS, 'ops/op-leizi2.js'), 'utf8'), zuoleKit = readFileSync(path.join(KITS, 'ops/op-zuole.js'), 'utf8');
  for (const [kit, re] of [[leiziKit, /battle\.fx\('aoe', \{[^}]*skill: 'leizi2:s1', tgts[ ,]/], [leiziKit, /battle\.fx\('field', \{[^}]*cells: /],
    [leiziKit, /battle\.fx\('pulse', \{[^}]*skill: 'leizi2:current', n: cur\.n, dx: [^}]*dy: [^}]*life: /],
    [zuoleKit, /battle\.fx\('aoe', \{[^}]*\n?[^}]*tgts: hit\.filter[^}]*last: /]]) {
    assert.match(kit, re, "司霆惊蛰's / 左乐's kit sends the units and tiles its plans draw on (docs/rules/fx.md 「선발 레이즈 더 썬더브링어·레싱·좌락」)");
  }
  assert.equal(p('aoe', { id: 1, skill: 'headb2:hammer' }, 'headb2'), undefined);
  assert.deepEqual(p('aoe', { id: 7, src: 1, skill: 'ebnhlz:flashback', t: 0.93 }, 'ebnhlz').map((x) => [x.n, x.after ?? 0]), [['token_ebnhlz_skill_02_start_01', 0], ['token_ebnhlz_skill_02_hit', 0.93], ['token_ebnhlz_skill_02_range', 0.93]]);
  assert.equal(p('aoe', { id: 1, skill: 'other' }, 'judge'), undefined);
  // 逻各斯: the lock line until the lock ends; the T1 / S1 shots (PARACURVE, their `_raiseHeight`); the executed enemy; S3_End's cast
  const lock = kitOfficialPlan('kitHit', { id: 8, src: 1, k: 'logos:lock', on: 1 }, 'logos');
  assert.deepEqual(lock.stop, ['logosLock']);
  assert.deepEqual(lock.play, [{ n: 'logos_skill2_line_01', line: ['src', 'id'], tag: 'logosLock' }]);
  assert.deepEqual(kitOfficialPlan('kitHit', { id: 8, src: 1, k: 'logos:lock', on: 0 }, 'logos'), { stop: ['logosLock'], play: [], pass: false });
  // (the shots at their records' speeds, the event's `speed` — the kit's emitRec; none: the trail not drawn)
  assert.deepEqual(p('kitHit', { id: 1, src: 1, target: 8, k: 'logos:t1shot', speed: 8 }, 'logos'),
    [{ n: 'logos_talent_start_01', on: 'op', life: 'once' }, { n: 'logos_talent_trail_01', fly: 8, to: 'target' }]);
  // (their lob the record's too, the event's `height` / `noRaise` — kits/shared/tier1.js shotLob)
  assert.deepEqual(p('kitHit', { id: 1, src: 1, target: 8, k: 'logos:t1shot', speed: 8, height: 0.3, noRaise: 1.3 }, 'logos')[1],
    { n: 'logos_talent_trail_01', fly: 8, to: 'target', arc: 0.3, noRaise: 1.3 });
  assert.deepEqual(p('kitHit', { id: 1, src: 1, target: 8, k: 'logos:t1shot' }, 'logos'), [{ n: 'logos_talent_start_01', on: 'op', life: 'once' }], 'no record speed: no trail');
  assert.deepEqual(p('logosLexicon', { id: 1, target: 8 }, 'logos'), [{ n: 'logos_talent_hit_01', on: 'target', life: 'once' }]);
  assert.deepEqual(p('logosExecute', { id: 1, target: 8 }, 'logos'), [{ n: 'logos_skill1_hit_03', on: 'target', life: 'once' }]);
  assert.deepEqual(p('bulletClear', { id: 1, n: 0 }, 'logos'), [{ n: 'logos_skill3_range_end_01', on: 'op', life: 'once' }]);
  assert.deepEqual(p('kitHit', { id: 1, src: 1, target: 9, from: 8, k: 'logos:s1shot', speed: 3, height: 0.5 }, 'logos'),
    [{ n: 'logos_skill1_trail_02', fly: 3, to: 'target', from: 'from', fromDead: true, arc: 0.5, hit: ['logos_skill1_hit_02'] }]);
  assert.equal(p('kitHit', { id: 1, src: 1, target: 9, from: 8, k: 'logos:s1shot' }, 'logos'), undefined, 'no record speed: not drawn');
});

test('kitofficial.js (2026-11-07): 黍\'s sown tiles, 塔露拉 S2\'s counter, 白铁\'s crab device', () => {
  const p = (name, o, bundle) => kitOfficialPlan(name, { x: 0, y: 0, ...o }, bundle, { skill: 0 })?.play ?? null;
  assert.deepEqual(p('healField', { id: 1, tiles: [[3, 2], [4, 2]] }, 'shu'), [
    { n: 'shu_talent_buff_01', on: 'point', at: [3, 2], slot: 'shuTile:2:3' }, { n: 'shu_talent_buff_01', on: 'point', at: [4, 2], slot: 'shuTile:2:4' }]);
  assert.deepEqual(p('blast', { id: 1, tgt: 9 }, 'oxi'), [{ n: 'oxi_skill_02_hit_01', on: 'tgt', life: 'once' }]);
  assert.equal(p('blast', { id: 1, tgt: 9, w: 1, lane: 0 }, 'oxi'), null, 'S3\'s explosions are fxgame.js\'s');
  const crab = (dir) => p('kitHit', { id: 5, src: 1, tgt: 9, from: 5, k: 'ironmn:crab', dir, speed: 10 }, 'ironmn');
  assert.equal(crab('UP')[0].n, 'token_ironmn_pile3_skill_03_start_up');
  assert.equal(crab('DOWN')[0].n, 'token_ironmn_pile3_skill_03_start_down');
  assert.equal(crab('LEFT')[0].n, 'token_ironmn_pile3_skill_03_start');
  assert.equal(crab('RIGHT')[1].n, 'token_ironmn_pile3_skill_03_trail');
  // (2026-12-15) the trail leaves the device's muzzle (the event's `mount`) and takes the sim's `flight` (fxgame.js planShots)
  const shot = p('kitHit', { id: 5, src: 1, tgt: 9, from: 5, k: 'ironmn:crab', dir: 'RIGHT', mount: 2, flight: 0.3, speed: 10 }, 'ironmn')[1];
  assert.ok(shot.mount === 2 && shot.from === 'from' && shot.fly > 0, 'the trail from the device\'s muzzle');
  assert.equal(p('kitHit', { id: 5, src: 1, tgt: 9, from: 5, k: 'ironmn:crab', dir: 'RIGHT', speed: 7 }, 'ironmn')[1].fly, 7, 'the event\'s record speed');
  assert.equal(p('kitHit', { id: 5, src: 1, tgt: 9, from: 5, k: 'ironmn:crab', dir: 'RIGHT' }, 'ironmn').length, 1, 'no record speed: the cast, no trail');
  assert.deepEqual(p('aoe', { id: 5, src: 1, skill: 'ironmn:crab' }, 'ironmn'), [{ n: 'token_ironmn_pile3_skill_03_hit', bundle: 'ironmn_token', on: 'point', life: 'once' }]);
});

test('fxgame.js (2026-11-03): 斥罪\'s and 逻各斯\'s kit moments play on their units; the S1 follow-up leaves the fallen enemy', async () => {
  const fetch0 = globalThis.fetch;
  globalThis.fetch = async (url) => (files[url] ? { ok: true, json: async () => files[url] } : { ok: false, json: async () => null });
  try {
    const plays = [];
    const layer = createFxLayer({ host: null, above: null, quality: () => 'high', trace: (q) => plays.push(q), dry: true });
    await settle();
    const op = (id, defId) => ({ id, x: id, y: 0, alive: true, info: { id, side: 'ally', kind: 'op', defId, spine: defId, skillIndex: 0 } });
    const foe = (id, alive = true) => ({ id, x: id, y: 0, alive, info: { id, side: 'enemy', defId: 'enemy_1007_slime' } });
    const views = new Map([[1, op(1, 'char_4065_judge')], [2, op(2, 'char_4133_logos')], [8, foe(8, false)], [9, foe(9)]]);
    const got = () => plays.splice(0).filter((q) => q.kind === 'spawn').map((q) => `${q.names[0]}@${q.on}`).sort();
    const ev = (name, o) => layer.onEvent(fxEvent(name, { x: 0, y: 0, ...o }), views);
    ev('kitHit', { id: 1, src: 1, k: 'judge:barrier', on: 1 });
    ev('kitHit', { id: 1, src: 1, k: 'judge:barrier', on: 0 });
    ev('thorns', { id: 1, target: 9 });
    ev('aoe', { id: 1, skill: 'judge:atonement', n: 0 });
    ev('logosExecute', { id: 2, target: 9 });
    ev('bulletClear', { id: 2, n: 0 });
    ev('kitHit', { x: 8, y: 0, id: 2, src: 2, target: 9, from: 8, k: 'logos:s1shot', speed: 3 });
    assert.deepEqual(got(), ['judge_reboun_hit_01@9', 'judge_shield_all_01@1', 'judge_shield_break_01@1', 'judge_shield_start_01@1', 'judge_skill_02_weapon_hit_01@1',
      'logos_skill1_hit_03@9', 'logos_skill1_trail_02@null', 'logos_skill3_range_end_01@2'].sort());
    // the S1 follow-up needs the unit it leaves only while it may be dead (`fromDead`): without its view, the event's point
    views.delete(8);
    ev('kitHit', { x: 8, y: 0, id: 2, src: 2, target: 9, from: 8, k: 'logos:s1shot', speed: 3 });
    assert.deepEqual(got(), ['logos_skill1_trail_02@null']);
  } finally { globalThis.fetch = fetch0; }
});

test('kitOfficialPlan (2026-11-07): 真言\'s hit by the target\'s state, her jumps\' trail, S3\'s 溢出 and T2\'s tile mark; no stand-in for them', () => {
  const p = (ev, o) => kitOfficialPlan(ev, o, 'mantra')?.play;
  const once = (n) => [{ n, on: 'point', life: 'once' }];
  assert.deepEqual(p('kitHit', { k: 'mantra:s1' }), once('mantra_skill_01_hit_01'));
  assert.deepEqual(p('kitHit', { k: 'mantra:s2' }), once('mantra_skill_02_hit_01'));
  for (const k of ['mantra:s1el', 'mantra:s2el', 'mantra:s3']) assert.deepEqual(p('kitHit', { k }), once('mantra_bounce_hit_01'), k);
  // the trail flies at the sim's jump speed, sent with the event (op-mantra.js: the S2 shot record's `bounce` / S3_JUMP_SPEED)
  for (const [k, speed] of [['mantra:s2jump', 3.2], ['mantra:s3jump', 4]]) assert.deepEqual(p('kitHit', { k, speed }), [{ n: 'mantra_bounce_trail_01', fly: speed, from: 'from', to: 'target' }], k);
  assert.deepEqual(p('hit', { k: 'mantra_t_1' }), [{ n: 'mantra_bounce_hit_01', on: 'id', life: 'once' }]);
  assert.deepEqual(p('mantraArc', {}), once('mantra_bounce_hit_01'));
  assert.deepEqual(p('mantraGate', {}), once('mantra_mark_01'));
  for (const k of ['mantraArc', 'mantraGrant', 'mantraGate']) assert.equal(fxSpec(k).a, 'none', k);
  // one hit per shot, not the plan's and the `_hit` name rule's (attackHit's fallback through play)
  const owned = GAME.slice(GAME.indexOf('const KIT_OWNED = new Set(['), GAME.indexOf('let ownedOf = null'));
  for (const n of ['mantra_skill_01_hit_01', 'mantra_skill_02_hit_01']) assert.ok(owned.includes(`'${n}'`), n);
  assert.match(GAME, /!\(kind === 'skillHit' && KIT_OWNED\.has\(n\)\)/);
});

test('kitOfficialPlan (2026-11-03): 贝洛内\'s S3 moves and return; Mon3tr\'s S3 move, its marker and return; 维伊\'s volley by skill mode and S3 bounces', () => {
  const p = (ev, o, b) => kitOfficialPlan(ev, o, b)?.play;
  assert.deepEqual(p('teleport', { id: 1, fromX: 5, fromY: 10 }, 'demetr'), [{ n: 'demetr_skill3_restart_begin_01', on: 'op', life: 'once' }]);
  assert.deepEqual(p('teleport', { id: 1, fromX: 4, fromY: 10 }, 'monstr'),
    [{ n: 'token_monstr_prosts_skill_03_start', on: 'point', life: 'once', bundle: 'monstr_token' }, { n: 'monstr_skill_03_begin_02', on: 'op', life: 'once' }, { n: 'monstr_skill_03_begin_03', on: 'point', at: [4, 10], life: 'tag', tag: 'monstrMark', leave: true }]);
  // the marker lasts until the 【返回】 — the RespawnEnd cast's end, 0.4 s after the skill's (its WithdrawTokens) —, not the skill's end
  assert.deepEqual(kitOfficialPlan('teleport', { id: 1, fromX: 6, fromY: 10, back: 1 }, 'monstr'), { pass: false, stop: ['monstrMark'], play: [{ n: 'monstr_skill_03_end_02', on: 'point', life: 'once' }] });
  // (each at its own record's speed, the event's `speed` / `mspeed` — kits/shared/tier1.js namedRec; none: not drawn)
  const shot = (n, hit, fly) => ({ n, fly, to: 'target', hit: [hit] });
  assert.deepEqual(p('veenVolley', { id: 1, target: 8, stored: 2, merged: 1, speed: 9, mspeed: 7 }, 'veen'),
    [{ ...shot('veen_trail_02', 'veen_attack_rank_02_hit_02', 7), mount: 5 }, { ...shot('veen_trail_01', 'veen_attack_rank_01_hit_02', 9), mount: 6 }, { ...shot('veen_trail_01', 'veen_attack_rank_01_hit_02', 9), mount: 8 }]);
  assert.deepEqual(p('veenVolley', { id: 1, target: 8, stored: 1, merged: 0, s2: 1, speed: 10, mspeed: 10 }, 'veen'), [{ ...shot('veen_trail_01', 'veen_attack_rank_01_hit_02', 10), mount: 5 }]);
  assert.equal(p('veenVolley', { id: 1, target: 8, stored: 1, merged: 0 }, 'veen'), undefined, 'no record speeds: not drawn');
  assert.equal(p('veenVolley', { id: 1, target: 8, stored: 1, merged: 1, s3: 1 }, 'veen'), undefined, 'under S3 not drawn');
  // 涤火杰西卡's shield: the turn effect is on the shield, not on her (jesca2_jckshd_dir_set[effect] `_buffOwner` BUFF_SOURCE), for the buff's 1 s
  assert.deepEqual(p('buff', { id: 1, kind: 'turn', shield: 7 }, 'jesca2'), [{ n: 'token_jesca2_jckshd_turnaround_01', bundle: 'jesca2_token', on: 'shield', life: 1 }]);
  assert.equal(p('buff', { id: 1, kind: 'turn' }, 'jesca2'), undefined);
  assert.equal(p('veenBounce', { id: 1, target: 9, from: 8 }, 'veen'), undefined, 'no record speed: not drawn');
  assert.deepEqual(p('veenBounce', { id: 1, target: 9, from: 8, speed: 10 }, 'veen'),
    [{ n: 'veen_skill_03_trail_02', fly: 10, to: 'target', from: 'from', fromDead: true, hit: ['veen_skill_03_hit_02'] }]);
  // (2026-12-17) sent as the bolt reaches `from`: its trail_02 held there the event's `wait` (SetDelayToStart), then flown
  assert.deepEqual(p('veenBounce', { id: 1, target: 9, from: 8, speed: 6, wait: 0.4 }, 'veen'),
    [{ n: 'veen_skill_03_trail_02', fly: 6, to: 'target', from: 'from', fromDead: true, hit: ['veen_skill_03_hit_02'], stay: 0.4 }]);
});

test('fxgame.js (2026-11-03): 贝洛内\'s and Mon3tr\'s moves play on them, Mon3tr\'s marker where she left; 维伊\'s volley flies to its target', async () => {
  const fetch0 = globalThis.fetch;
  globalThis.fetch = async (url) => (files[url] ? { ok: true, json: async () => files[url] } : { ok: false, json: async () => null });
  try {
    const plays = [];
    const layer = createFxLayer({ host: null, above: null, quality: () => 'high', trace: (q) => plays.push(q), dry: true });
    await settle();
    const op = (id, defId) => ({ id, x: id, y: 0, alive: true, info: { id, side: 'ally', kind: 'op', defId, spine: defId, skillIndex: 2 } });
    const foe = (id) => ({ id, x: id, y: 0, alive: true, info: { id, side: 'enemy', defId: 'enemy_1007_slime' } });
    const views = new Map([[1, op(1, 'char_4037_demetr')], [2, op(2, 'char_4179_monstr')], [3, op(3, 'char_4226_veen')], [9, foe(9)]]);
    const got = () => plays.splice(0).filter((q) => q.kind === 'spawn').map((q) => `${q.names[0]}@${q.on}`).sort();
    const ev = (name, o) => layer.onEvent(['fx', name, o.x ?? 0, o.y ?? 0, { ...o }], views);
    ev('teleport', { id: 1, fromX: 1, fromY: 0 });
    ev('teleport', { id: 2, x: 2, y: 0, fromX: 4, fromY: 1 });
    ev('teleport', { id: 2, x: 4, y: 1, fromX: 2, fromY: 0, back: 1 });
    ev('veenVolley', { id: 3, target: 9, stored: 1, merged: 1, speed: 10, mspeed: 10 });
    assert.deepEqual(got(), ['demetr_skill3_restart_begin_01@1', 'monstr_skill_03_begin_02@2', 'monstr_skill_03_begin_03@null', 'monstr_skill_03_end_02@null',
      'token_monstr_prosts_skill_03_start@null', 'veen_trail_01@null', 'veen_trail_02@null'].sort());
  } finally { globalThis.fetch = fetch0; }
});
