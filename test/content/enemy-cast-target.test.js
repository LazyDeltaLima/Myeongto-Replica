// test/content/enemy-cast-target.test.js — every enemy ability that plays effects on its cast's targets as the cast starts
// (the prefab's `_castTargetEffects`, ON_CAST_START: tools/assets/local-enemy-bindings.json `castTargetEffects`) names
// that target in the sim's event of that moment, so the view can play them there (docs/rules/fx.md 「적 범위 공격의 경고 칸」):
// a skill (`Skills/<name>`) in its fx 'enemySkill' `tgt` (`tgts` when it has more) — content/enemies.js castSkill, from what
// the kit's fire returns —, an attack mode's ability in its 'swing' 6th field (ai.js enemyAttack). A kit that drives the
// moment by an event of its own says so in SELF with the event that names the target.

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync, existsSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { makeBattle, chessRec } from '../helpers/battleHarness.js';
import * as enemiesMod from '../../server/sim/content/enemies.js';
import * as bossesMod from '../../server/sim/content/bosses.js';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const BIND = JSON.parse(readFileSync(path.join(ROOT, 'tools/assets/local-enemy-bindings.json'), 'utf8'));
const FILES = ['data/enemies.json', ...readdirSync(path.join(ROOT, 'data/seasons')).map((s) => `data/seasons/${s}/enemies.json`)]
  .filter((f) => existsSync(path.join(ROOT, f)));
/** enemy key → its first data record. */
const RECS = new Map();
for (const f of FILES) for (const [k, r] of Object.entries(JSON.parse(readFileSync(path.join(ROOT, f), 'utf8')))) if (!RECS.has(k)) RECS.set(k, r);

/**
 * `<enemy> <ability path>` whose cast target the kit's own events name, with that event. Each entry says why.
 * @type {Readonly<Record<string, string>>}
 */
const SELF = Object.freeze({
  'enemy_9021_acduml Modes/Default/Body/Attack/AbilityName': '假想敌：管 attacks by its kit (content/bosses.js pipeCore, profile.noAttack): no swing — its fx \'beam\' { from, to } names the target as the attack starts',
  'enemy_9021_acduml_2 Modes/Default/Body/Attack/AbilityName': '(as enemy_9021_acduml)',
});

/** [enemy, ability path, prefab skill name or null for an attack mode] of every ability with cast-target effects. */
const CASES = [];
for (const [key, b] of Object.entries(BIND)) {
  for (const a of Object.values(/** @type {{ abilities?: Record<string, { path: string, castTargetEffects?: unknown[] }> }} */ (b).abilities || {})) {
    if (!a || !Array.isArray(a.castTargetEffects) || !a.castTargetEffects.length) continue;
    const m = /(?:^|\/)Skills\/([^/]+)$/.exec(a.path);
    CASES.push([key, a.path, m ? m[1] : null]);
  }
}

const W = (id, o = {}) => chessRec({ id, profession: 'TANK', stats: { atk: 0, maxHp: 1e9, def: 0, res: 0, blockCnt: 3, ...o }, rangeGrid: [[0, 0]], skill: null });
const NOATK = () => ({ trait: { noAttack: true } });

/** The events of a battle with enemy `key` pinned beside a blocking wall and three more units, run up to `secs`; `more`:
 *  other enemies pinned on the field first, [key, row, col] (their ids are in `ids` too). */
function eventsWith(key, secs, done, more = []) {
  const rec = RECS.get(key);
  const h = makeBattle({
    content: 'generic', extraContent: [enemiesMod, bossesMod], seed: 7, autoFinish: false, timeLimit: 600,
    defs: { chess: { w1: W('w1'), w2: W('w2', { maxHp: 2e9 }), w3: W('w3', { maxHp: 5e8 }), w4: W('w4') },
      enemies: { [key]: rec, ...Object.fromEntries(more.map(([k]) => [k, RECS.get(k)])) } },
    kits: { w1: NOATK, w2: NOATK, w3: NOATK, w4: NOATK }, enemies: [], captureNoisy: true,
    units: [{ chessId: 'w1', row: 10, col: 6 }, { chessId: 'w2', row: 10, col: 4 }, { chessId: 'w3', row: 12, col: 7 }, { chessId: 'w4', row: 9, col: 5 }],
  });
  h.step();
  const others = more.map(([k, r, c]) => h.spawn(k, { pos: [r, c], routeIndex: 0, mods: { speedMul: 0 } }));
  const e = h.spawn(key, { pos: [10, 6], routeIndex: 0, mods: { speedMul: 0 } });
  const ids = new Set([...h.allies(), ...others].map((u) => u.id));
  h.runUntil(() => done(h.events, e, ids), secs);
  return { got: done(h.events, e, ids), e, ids, h };
}

test('the sweep sees the known cases (鼠王 DriftSand / SandStorm, 乌顶巨角卢鲁 skill, 假想敌：械 SommonSquad, 自制投石机 attacks)', () => {
  const k = new Set(CASES.map(([key, , s]) => `${key} ${s}`));
  for (const c of ['enemy_1509_mousek DriftSand', 'enemy_1509_mousek SandStorm', 'enemy_10144_xdelk_2 skill', 'enemy_9029_acfnc SommonSquad', 'enemy_10162_mnctpt null']) assert.ok(k.has(c), c);
});

for (const [key, p, skill] of CASES) {
  const why = SELF[`${key} ${p}`];
  test(`${key} ${p}: its cast start names its target${why ? ' (its kit\'s own event)' : ''}`, { skip: !RECS.has(key) && 'no data record' }, () => {
    if (why) { assert.ok(why.length > 8, 'say why'); return; }
    if (skill) {
      const name = skill.toLowerCase();
      const cast = (/** @type {unknown[][]} */ ev, /** @type {{ id: number }} */ e) => ev.find((x) => x[0] === 'fx' && x[1] === 'enemySkill'
        && /** @type {Record<string, unknown>} */ (x[4]).id === e.id && String(/** @type {Record<string, unknown>} */ (x[4]).ability).toLowerCase() === name);
      const { got, ids } = eventsWith(key, 120, (ev, e) => cast(ev, e));
      assert.ok(got, `${key}: ${skill} was never cast (the sweep's arena — give it the condition it needs)`);
      const o = /** @type {Record<string, unknown>} */ (got[4]);
      assert.ok(ids.has(o.tgt), `${key} ${skill}: 'enemySkill' tgt ${o.tgt} is no unit of the field — its fire must return the unit it casts on (content/enemies.js castSkill; docs/rules/fx.md 「적 범위 공격의 경고 칸」)`);
      if (o.tgts) assert.ok(Array.isArray(o.tgts) && o.tgts.every((t) => ids.has(t)) && o.tgts[0] === o.tgt, 'tgts: the units, the main one first');
    } else {
      const { got, ids } = eventsWith(key, 30, (ev, e) => ev.find((x) => x[0] === 'swing' && x[1] === e.id));
      assert.ok(got, `${key}: never swung`);
      assert.ok(ids.has(got[5]), `${key}: the enemy 'swing' 6th field ${got[5]} is not its target (ai.js enemyAttack; docs/rules/fx.md 「적 범위 공격의 경고 칸」)`);
    }
  });
}

// The skills whose ability turns to its input target as it starts (`_faceToTarget`, the data's `face` 1) and whose kit
// names that unit — `face` (`{ faceTo }`) or `tgt` — on its fx 'enemySkill', so the view turns the model's left / right
// there (docs/rules/render.md 「적 스킬의 한 클립」 좌우 돌기, docs/rules/sim.md 「투사체 채널 스킬은 채널 동안 시전이다」).
// The input target is the EnemySkill's `_trigger`'s first, else (no `_trigger`) the normal attack trigger's
// (Enemy.AttackWrapper.SearchTarget). One-clip skills: every enemy of the data in the sweep's arena, 60 s (below);
// channels: [enemy, ability, other enemies on the field ([key, row, col]) the cast needs]
const FACES = [
  ['enemy_1535_wlfmster', 'FearCage', []],                       // 扎罗，“狼之主” 【溶血骇惧】 (channel)
  ['enemy_9017_achunt_2', '2', [['enemy_9019_actrpb', 10, 2]]],  // 假想敌：铳 (隐秘核心) 【末日布道】 (channel): a “碎铳之簧”
];

/**
 * `<enemy> <ability, lower case>` of a one-clip `face` 1 skill cast in the arena whose kit names no unit, with why.
 * @type {Readonly<Record<string, string>>}
 */
const NO_FACE = Object.freeze({
  'enemy_1209_sfden invisibleshield': 'no input target: AlwaysTrigger, SelfSelector',
  'enemy_1209_sfden_2 invisibleshield': '(as enemy_1209_sfden)',
  'enemy_1321_wdarft bornbugs': 'no input target: AlwaysTrigger, SelfSelector',
  'enemy_1521_dslily summontentac': 'no input target: LevelBranchTrigger, AnimatedActionToOwnerAbility',
  'enemy_10085_hllevi_2 roar': 'no input target: AlwaysTrigger',
  'enemy_1133_harchn summontoken': 'no input target: AlwaysTrigger, SelfSelector',
  'enemy_1133_harchn_2 summontoken': '(as enemy_1133_harchn)',
  'enemy_1376_ltndru aoeattack': 'no input target: AlwaysTrigger',
  'enemy_1376_ltndru_2 aoeattack': '(as enemy_1376_ltndru)',
  'enemy_1406_chghmr powerhit': 'its input target is itself: SelfSelectorInCertainCondition trigger',
  'enemy_9029_acfnc_2 sksummonarmor': 'no input target: AlwaysTrigger',
  'enemy_9035_acspider_2 acidrain': 'no input target: AlwaysTrigger (the group and its children)',
  'enemy_10077_mpbarr spawn': 'no input target: AlwaysTrigger, SelfSelector',
  'enemy_9013_acstmk_2 3': 'no input target: AlwaysTrigger (its entrance cast, bosses.js entrance)',
  'enemy_9014_acstma 2': '(as enemy_9013_acstmk_2 3)',
  'enemy_9015_acstmb 2': '(as enemy_9013_acstmk_2 3)',
  'enemy_9037_aceel shieldgen': 'its input target is itself: aceel[shield-provider]\'s TriggerEnemySkill on BUFF_OWNER; at an attack slot a BuffTrigger on its own buffs',
  'enemy_9037_aceel_2 shieldgen': '(as enemy_9037_aceel)',
  'enemy_10087_hlchgr foreverenhance': 'its input target is itself: NeverTrigger, cast by hlchgr_t[skill_trigger]\'s TriggerEnemySkill on BUFF_OWNER',
  'enemy_2124_dyjsfg combataoe': 'its input target is itself: NeverTrigger, cast by enemy_dyjsfg_t[trigger_aoe]\'s TriggerEnemySkill on BUFF_SOURCE — its own passive buff (content/bosses.js crushStart)',
});

test('every one-clip enemy skill that turns to its input target names that unit as its cast starts (the arena, 60 s)', () => {
  /** @type {string[]} */
  const bad = [], named = [];
  for (const [key, rec] of RECS) {
    const want = new Set(Object.entries(/** @type {Record<string, { clip?: string, chan?: { loop?: unknown }, face?: number, subs?: Array<{ clip?: string }> }>} */ (rec.skillCast || {}))
      .filter(([, r]) => !(r.chan && r.chan.loop) && (r.clip || (r.subs && r.subs[0] && r.subs[0].clip)) && (r.face ?? 1) === 1).map(([n]) => n.toLowerCase()));
    if (!want.size) continue;
    const { h, e } = eventsWith(key, 60, () => false);
    for (const x of h.events) {
      const o = /** @type {Record<string, unknown>} */ (x[4]);
      if (x[0] !== 'fx' || x[1] !== 'enemySkill' || o.id !== e.id || !want.has(String(o.ability).toLowerCase())) continue;
      const k = `${key} ${String(o.ability).toLowerCase()}`;
      if (o.face != null || o.tgt != null) named.push(k);
      else if (!NO_FACE[k] && !bad.includes(k)) bad.push(k);
    }
  }
  for (const k of ['enemy_1040_bombd boomb', 'enemy_1521_dslily rockfall', 'enemy_2003_rockman stunattack', 'enemy_1373_ltnhor attacktwotarget',
    // the attack trigger's random pick (假想敌：胄), its trigger's per-field random pick (假想敌：茧 Net), the gold echo (假想敌：弦),
    // the blocker (“帝国的甲胄”, a COMBAT skill)
    'enemy_9013_acstmk 1', 'enemy_9013_acstmk 2', 'enemy_9035_acspider net', 'enemy_9022_acdumm 1', 'enemy_10027_vtsk multicombat']) assert.ok(named.includes(k), `the sweep saw ${k} named`);
  for (const k of Object.keys(NO_FACE)) assert.ok(!named.includes(k), `${k} names its unit now — take it out of NO_FACE`);
  assert.deepEqual(bad, [], 'these casts turn to their input target (`_faceToTarget`) but name no unit — the kit\'s fire must return { faceTo: <the EnemySkill trigger\'s first, else the attack trigger\'s> } or the ability a faceTo hook (content/enemies.js castSkill; docs/rules/render.md 「적 스킬의 한 클립」)');
});
for (const [key, skill, more] of FACES) {
  test(`${key} ${skill}: its cast start names the unit it turns to`, { skip: !RECS.has(key) && 'no data record' }, () => {
    const name = skill.toLowerCase();
    const { got, ids } = eventsWith(key, 120, (ev, e) => ev.find((x) => x[0] === 'fx' && x[1] === 'enemySkill'
      && /** @type {Record<string, unknown>} */ (x[4]).id === e.id && String(/** @type {Record<string, unknown>} */ (x[4]).ability).toLowerCase() === name), more);
    assert.ok(got, `${key}: ${skill} was never cast`);
    const o = /** @type {Record<string, unknown>} */ (got[4]);
    assert.ok(ids.has(o.face ?? o.tgt), `${key} ${skill}: 'enemySkill' face ${o.face} / tgt ${o.tgt} is no unit of the field — its fire must return { faceTo: <its input target> } (content/enemies.js castSkill; docs/rules/render.md 「적 스킬의 한 클립」)`);
  });
}

test('假想敌：铳 【末日布道】 turns to a “碎铳之簧”, not to an operator (its selector takes its own side)', () => {
  // (the spring its 【未尽的告解】 marked — achunt_mark_by_boss; no 铳 passes the key filter, itself included)
  const { got, h } = eventsWith('enemy_9017_achunt_2', 120, (ev, e) => ev.find((x) => x[0] === 'fx' && x[1] === 'enemySkill'
    && /** @type {Record<string, unknown>} */ (x[4]).id === e.id && /** @type {Record<string, unknown>} */ (x[4]).ability === '2'), [['enemy_9019_actrpb', 10, 2]]);
  assert.ok(got, 'skill 2 cast');
  const f = /** @type {Record<string, unknown>} */ (got[4]).face;
  assert.ok(h.b.enemies.some((o) => o.id === f && o.defId === 'enemy_9019_actrpb'), `face ${f}`);
});

test('暴走食人花 Eat names no unit: its input target is itself (enemy_trwlpl_eat TriggerEnemySkill on the buff owner, SelfSelector)', () => {
  // (kitTrwlpl sends the cast's fx itself after a bite that devoured its unit)
  const { got } = eventsWith('enemy_10003_trwlpl_2', 60, (ev, e) => ev.find((x) => x[0] === 'fx' && x[1] === 'enemySkill' && /** @type {Record<string, unknown>} */ (x[4]).id === e.id));
  assert.ok(got, 'Eat cast');
  const o = /** @type {Record<string, unknown>} */ (got[4]);
  assert.equal(o.face, undefined);
  assert.equal(o.tgt, undefined);
});

test('暴走食人花\'s bite swing names the unit it bites: its attack turns to it as it starts, not at the devour (_faceToTarget)', () => {
  // (kitTrwlpl sends its own 'swing'; render/face-turn.js turns an enemy on a swing's 6th field, else at its strike)
  const { got, ids } = eventsWith('enemy_10003_trwlpl_2', 60, (ev, e) => ev.find((x) => x[0] === 'swing' && x[1] === e.id));
  assert.ok(got, 'bite');
  assert.ok(ids.has(got[5]), `the bite's 'swing' 6th field ${got[5]} is not its target (content/enemies/bounty.js kitTrwlpl)`);
});

test('a fire that returns the enemies it summons names no target (枯朽萃聚使徒 BornBugs)', () => {
  const { got } = eventsWith('enemy_1321_wdarft', 60, (ev, e) => ev.find((x) => x[0] === 'fx' && x[1] === 'enemySkill' && /** @type {Record<string, unknown>} */ (x[4]).id === e.id));
  assert.ok(got, 'BornBugs cast');
  assert.equal(/** @type {Record<string, unknown>} */ (got[4]).tgt, undefined);
});
