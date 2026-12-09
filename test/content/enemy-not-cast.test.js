// test/content/enemy-not-cast.test.js — the enemy skills that test/content/enemy-not-cast-list.js says the sim never
// casts are skills of the data, and their enemy's kit builds no ability of that name (the abilities a kit casts are
// its `mem.ab.list`). The coverage tests that read the list (link lines, projectile waits) take it on trust; this is
// where the claim is checked.

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync, existsSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { makeBattle, chessRec } from '../helpers/battleHarness.js';
import * as enemiesMod from '../../server/sim/content/enemies.js';
import * as bossesMod from '../../server/sim/content/bosses.js';
import { NOT_CAST } from './enemy-not-cast-list.js';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const FILES = ['data/enemies.json', ...readdirSync(path.join(ROOT, 'data/seasons')).map((s) => `data/seasons/${s}/enemies.json`)]
  .filter((f) => existsSync(path.join(ROOT, f)));
/** enemy key → its records, one per data file that has it. */
const RECS = new Map();
for (const f of FILES) for (const [k, r] of Object.entries(JSON.parse(readFileSync(path.join(ROOT, f), 'utf8')))) RECS.set(k, [...(RECS.get(k) || []), r]);

const WALL = chessRec({ id: 'w1', profession: 'TANK', stats: { atk: 0, maxHp: 1e9, def: 0, res: 0, blockCnt: 3 }, rangeGrid: [[0, 0]], skill: null });

/** The lower-case names of the abilities enemy `key` (record `rec`) is built with. */
function abilities(key, rec) {
  const h = makeBattle({
    content: 'generic', extraContent: [enemiesMod, bossesMod], seed: 7, autoFinish: false, timeLimit: 600,
    defs: { chess: { w1: WALL }, enemies: { [key]: rec } }, kits: { w1: () => ({ trait: { noAttack: true } }) },
    enemies: [], units: [{ chessId: 'w1', row: 10, col: 6 }],
  });
  h.step();
  const e = h.spawn(key, { pos: [10, 6], routeIndex: 0, mods: { speedMul: 0 } });
  return new Set((e.mem?.ab?.list || []).filter((a) => a && a.name).map((a) => a.name.toLowerCase()));
}

test('every not-cast skill is a skill of the data, and its kit builds no such ability', () => {
  const bad = [];
  for (const [k, why] of Object.entries(NOT_CAST)) {
    assert.ok(typeof why === 'string' && why.length > 8, `${k}: say why`);
    const [key, skill] = k.split(' ');
    const recs = (RECS.get(key) || []).filter((r) => r.skillCast && skill in r.skillCast);
    if (!recs.length) { bad.push(`${k}: no such skill in the data any more`); continue; }
    for (const r of recs) if (abilities(key, r).has(skill)) bad.push(`${k}: its kit builds the ability now — wire it, or say in the list why it never casts`);
  }
  assert.deepEqual(bad, []);
});

/**
 * One-clip skills whose kit sends the fx 'enemySkill' itself, with no ability of that name (the view plays the clip from
 * that event all the same), with where.
 * @type {Readonly<Record<string, string>>}
 */
const KIT_CAST = Object.freeze({
  'enemy_1438_dspred 1': 'enemies/reborn.js kitShellEater, as it eats a 赘生甲壳',
  'enemy_1436_dsdivi 0': 'enemies/reborn.js kitDivider, below half HP',
  'enemy_1436_dsdivi_2 0': '(as enemy_1436_dsdivi)',
  'enemy_9027_acfnca launch': 'bosses.js kitArmor, as it takes off',
  'enemy_9027_acfnca falldownimpl': 'bosses.js kitArmor, as it lands',
  'enemy_10044_wintun blockedboom': 'enemies/special.js, its first blocked swing (the swing draws it: `swing` 1)',
  'enemy_2124_dyjsfg combataoe': 'bosses.js crushStart, by its own passive buff (enemy_dyjsfg_t[trigger_aoe])',
});

/**
 * One-clip skills the official game casts (or may) that the sim does not cast yet — each an open item of the
 * maintainer's notes, named by what it lacks. Wiring one into its kit takes it off here.
 * @type {Readonly<Record<string, string>>}
 */
const OPEN = Object.freeze({
  // an attack-slot skill the kit plays as a plain attack, though the skill has its own clip and timing
  'enemy_1183_mlasrt powerattack': 'kit nthAttackPower: Attack 1.5 / 1.167 s, the skill Skill 2 / 1.5 s; its ready mark too',
  'enemy_2052_smgia stunattack': 'kit nthAttackStatus (enemies/leaders.js): Attack, the skill Skill',
  'enemy_10118_ymgprc powerattack': 'kit nthAttackPower: Attack 2.567 / 0.833 s, the skill Skill 2.567 / 0.7 s',
  'enemy_1516_jakill ironsandstorm': 'kit kitWarden every (sp+1)th attack: C1_Attack 1.5 / 0.933 s, the skill C1_Skill 2.067 / 1.467 s',
  'enemy_1516_jakill armorpiercing': 'kit kitWarden every (sp+1)th attack: C2_Attack 1 / 0.567 s, the skill C2_Skill 1.133 / 0.367 s',
  'enemy_9040_accrit critical': 'kit kitCritic: always Attack_A, the skill Attack_B on an unmarked target it blocks',
  'enemy_9026_acltm sk1': 'an ally here (bonds/nation/lethania.js bigSkill): a second hit 0.234 s after a plain attack, the skill Skill 1.167 / 0.533 s',
  // a cast the kit does as an effect alone (no cast, no clip, no cast time)
  'enemy_10087_hlchgr foreverenhance': 'content/local-patch.js foreverEnhance: 0.5 s held, no Skill clip (1 s)',
  'enemy_9037_aceel shieldgen': 'bosses.js kitEel setShield: no Skill2 cast (1.667 s)',
  'enemy_9037_aceel_2 shieldgen': '(as enemy_9037_aceel)',
  'enemy_9032_aclionk store': 'bosses.js kitLion animate: no Skill_2 cast (3.333 s)',
  'enemy_9032_aclionk storea': '(as store)',
  'enemy_9013_acstmk_2 3': 'AlwaysTrigger, init cooldown 0, cooldown 180000: a Revive cast (4.433 s) as it comes; bosses.js kitHelm has none',
  'enemy_9014_acstma 2': 'AlwaysTrigger, init cooldown 0, cooldown 180000: its Default mode\'s entrance cast (4.433 s); bosses.js kitBlade has only the copy\'s Back_End form',
  'enemy_9015_acstmb 2': '(as enemy_9014_acstma)',
  'enemy_10027_vtsk appear': 'content/local-patch.js barrage: no Skill_1 cast (6.033 s)',
  'enemy_1511_mdrock occupy': 'whether this mode casts it (its selector wants tower_t_4[mark]) is not read yet',
  // not classified yet: a client read decides
  'enemy_1288_duskls bornanim': 'mode Prop\'s BornAnim plays Start (1 s) as the ember comes; FORMS EMBER changes on Die',
  'enemy_1288_duskls_2 bornanim': '(as enemy_1288_duskls)',
  'enemy_1292_duskld bornanim': '(as enemy_1288_duskls)',
  'enemy_2085_skzjxd show': 'Skills/Show (Special 3.833 s), started by mode Shield_Back\'s ShowTrigger; the kit has no modes',
  'enemy_2085_skzjxd_2 show': '(as enemy_2085_skzjxd)',
  'enemy_1512_mcmstr cuttree': 'TileTrigger on a preferred trap_015_tree / tile_wooden_wall tile (none in this mode): whether it takes another tile',
});

/** The clip of a skillCast record (a group: its first one-clip child), 'CHAN' for a channel. @param {any} r @returns {string | null} */
const clipOf = (r) => {
  if (!r) return null;
  if (r.chan) return 'CHAN';
  if (r.clip) return r.clip;
  for (const s of r.subs || []) { const c = clipOf(s); if (c) return c; }
  return null;
};

test('every one-clip enemy skill of the data is built, sent by its kit, not cast (with why) or open (with why)', () => {
  const bad = [], seen = new Set();
  for (const [key, recs] of RECS) {
    for (const r of recs) {
      const sk = Object.entries(r.skillCast || {}).filter(([, c]) => { const x = clipOf(c); return x && x !== 'CHAN'; }).map(([n]) => n.toLowerCase());
      if (!sk.length) continue;
      const built = abilities(key, r);
      for (const s of sk) {
        const k = `${key} ${s}`;
        seen.add(k);
        const lists = [NOT_CAST[k], KIT_CAST[k], OPEN[k]].filter(Boolean).length;
        if (built.has(s)) { if (lists) bad.push(`${k}: its kit builds the ability now — take it off the list`); continue; }
        if (!lists) bad.push(`${k}: no ability of that name — build it, or list it (KIT_CAST / OPEN here, test/content/enemy-not-cast-list.js) with why`);
        if (lists > 1) bad.push(`${k}: in more than one list`);
      }
    }
  }
  for (const k of [...Object.keys(KIT_CAST), ...Object.keys(OPEN)]) if (!seen.has(k)) bad.push(`${k}: no such one-clip skill in the data any more`);
  for (const [k, why] of Object.entries({ ...KIT_CAST, ...OPEN })) if (!(typeof why === 'string' && why.length > 8)) bad.push(`${k}: say why`);
  assert.ok(seen.size >= 140, `${seen.size} one-clip skills`);
  assert.deepEqual(bad, []);
});

test('the kits listed as sending the cast themselves do (咸鳞汁推荐者 BlockedBoom, 矩兽 CombatAoe)', () => {
  for (const [key, name] of [['enemy_10044_wintun', 'blockedboom'], ['enemy_2124_dyjsfg', 'combataoe']]) {
    const h = makeBattle({
      content: 'generic', extraContent: [enemiesMod, bossesMod], seed: 7, autoFinish: false, timeLimit: 600,
      defs: { chess: { w1: WALL }, enemies: { [key]: RECS.get(key)[0] } }, kits: { w1: () => ({ trait: { noAttack: true } }) },
      enemies: [], units: [{ chessId: 'w1', row: 10, col: 6 }], captureNoisy: true,
    });
    h.step();
    const e = h.spawn(key, { pos: [10, 6], routeIndex: 0, mods: { speedMul: 0 } });
    h.runUntil(() => false, 60);
    assert.ok(h.events.some((x) => x[0] === 'fx' && x[1] === 'enemySkill' && x[4]?.id === e.id && String(x[4].ability).toLowerCase() === name), `${key} ${name}`);
  }
});

test('the check sees a kit\'s abilities (节日爵士乐手 fire, 重弩突袭者 CrossAttack)', () => {
  assert.ok(abilities('enemy_10034_cnvsax', RECS.get('enemy_10034_cnvsax')[0]).has('fire'));
  assert.ok(abilities('enemy_1404_msnip', RECS.get('enemy_1404_msnip')[0]).has('crossattack'));
});
