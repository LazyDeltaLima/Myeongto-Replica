// GitHub #228 (idea of PR #229 by @rickylxw — the terrain tip of #184, for the stage DEVICES): a tap on a stage device
// (阻隔工事 / “双眼皮” / 射击台 / 源石流发生装置) explains it. `screens/game.js` tileClick hands over `{ kind: 'device',
// device }`, resolved from the stage the board on screen is built from — `gameLogic.deviceInfo` (the prep) or
// `deviceTipAt` (a battle: the crate / turret is a device unit there) — and the panel opens its device card.
// Covered: what the card says for the devices of the real stages (the sim's own numbers — sim/content/devices.js) in
// Chinese, English and Korean (this fork ships ko; ja / zh-TW keep upstream's packs without these strings), the official
// skill text and range grid the card carries (the client's battle info panel of these traps), what the screen's override pipeline does to it (a 机变 card removes the crate → no tip), the battle
// path against a REAL battle (the turret outside the rect stands on another tile than its stage pos; the stage crates and
// turrets are not in the field meta of a battle shown from its start; a destroyed crate is gone), the panel link
// (resolveDetail) and that the card closes on the next field press. The tap reaching the screen is test/ui/device-tip.e2e.test.js.

import { test, afterEach } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { setLang, setMessages, registerLangs, t } from '../../shared/i18n.js';
import { getData } from '../../server/data.js';
import { makeBattle } from '../helpers/battleHarness.js';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const { resolveDetail } = await import('../../public/js/ui/detailPanel.js');
const { deviceCountdown } = await import('../../public/js/ui/detailArt.js');
const { deviceInfo, deviceTipAt, noteDeviceUnits, deviceUnitsForEntry, effectiveStage, closesOnFieldPress } = await import('../../public/js/ui/gameLogic.js');

const stages = JSON.parse(readFileSync(path.join(ROOT, 'data', 'stages.json'), 'utf8'));
const pack = (code) => { const p = JSON.parse(readFileSync(path.join(ROOT, 'public', 'i18n', `${code}.json`), 'utf8')); delete p._meta; return p; };

afterEach(() => { setLang('zh'); for (const l of ['en', 'ko']) setMessages(l, {}); });
const LANGS = () => {
  for (const code of ['en', 'ko']) setMessages(code, pack(code));
  registerLangs([{ code: 'en' }, { code: 'ko', fallback: ['en'] }]);
};

/** The first device of `role` in the stage. */
function deviceOf(stage, role) {
  const d = (stage.devices || []).find((x) => x.role === role);
  if (!d) throw new Error(`no ${role} device in ${stage.id}`);
  return d;
}
const TURRET_ON = { 'trap_1104_aclasert#1': true };

test('阻隔工事: the crate says its own HP and the enemy behaviour the sim runs', () => {
  const st = stages['act1autochess_m01'];
  const d = deviceOf(st, 'crate');
  const info = deviceInfo(st, d.pos[0], d.pos[1]);
  assert.equal(info.key, 'crate');
  assert.equal(info.name, '阻隔工事', 'the device\'s own data name (the data overlay localizes it)');
  assert.equal(info.tag, '场地装置');
  assert.deepEqual([info.row, info.col], d.pos);
  assert.match(info.lines[0], /绕开它走/);
  assert.match(info.lines[0], /无路可走/);
  assert.equal(info.lines[1], '生命 100 点，被摧毁后从场上消失');
  assert.deepEqual(info.facts, ['不可部署']);
  assert.equal(info.stats, undefined, 'the crate needs no stat grid beyond its HP line');
});

test('“双眼皮”: the turret reads its stats and the bond-layer scaling from the device entry', () => {
  const st = stages['act1autochess_m01'];
  // every stage's turrets stand dormant (active: false) until 机械援助 or a 机变 card turns the alias on — the screen
  // passes the player's own effectiveStage, so the tip lights up exactly when the client draws the turret
  const d = deviceOf(st, 'turret');
  assert.equal(deviceInfo(st, d.pos[0], d.pos[1]), null, 'dormant: no tip');
  const info = deviceInfo(effectiveStage(st, { deviceOverrides: TURRET_ON }), d.pos[0], d.pos[1]);
  assert.equal(info.name, '“双眼皮”');
  assert.match(info.lines[0], /法术伤害/);
  assert.match(info.lines[0], /脆弱/);
  assert.equal(info.lines[1], '按当前层数最高的盟约计算：每 1 层，攻击速度 +1（至多 +300），附加的脆弱 +0.1%（至多 +30%）');
  assert.equal(info.lines[2], '脆弱持续 2 秒');
  // the same numbers the sim runs (devices.js spawnTurret reads these blackboard keys)
  const bb = d.skill.bb;
  assert.deepEqual([bb.attack_speed_per_stack, bb.max_attack_speed, bb.damage_scale_per_stack, bb.max_damage_scale], [1, 300, 0.001, 1.3]);
  assert.deepEqual(info.stats, [
    { k: '生命上限', v: 3000 }, { k: '攻击', v: 900 }, { k: '防御', v: 200 }, { k: '攻击间隔', v: '4s' },
  ]);
  assert.deepEqual(info.facts, ['不可部署']);
});

test('射击台: the platform tells the deploy class it feeds the deploy map', () => {
  const st = stages['act1autochess_m03'];
  const d = deviceOf(st, 'platform');
  const info = deviceInfo(st, d.pos[0], d.pos[1]);
  assert.equal(info.name, '射击台');
  assert.match(info.lines[0], /高台位/);
  assert.match(info.lines[1], /远程位干员可以部署/);
  assert.match(info.lines[1], /不阻挡敌人/);
  assert.deepEqual(info.facts, ['仅远程位可部署']);
});

test('源石流发生装置: the blower names its direction, its reach and the airflow numbers the sim applies', () => {
  const st = stages['act2autochess_m01'];
  const d = deviceOf(st, 'blower');
  assert.equal(d.dir, 'DOWN');
  const info = deviceInfo(st, d.pos[0], d.pos[1]);
  assert.equal(info.name, '源石流发生装置');
  assert.equal(info.lines[0], '向前方 3 格吹出气流（这一台朝下）');
  assert.equal(info.lines[1], '部署在气流里的干员：朝向与风向相同的攻击力 +30%、相反的 −30%');
  assert.equal(info.lines[2], '在气流里移动的敌人：顺风移动速度 ×1.5、逆风 ×0.5');
  // …which are the blackboard values devices.js buildTerrain / tickAirflowAlly / tickAirflowEnemy read
  const bb = d.skill.bb;
  assert.deepEqual([bb['blower_s_character[equal].atk'], bb['blower_s_character[opposite].atk'], bb['blower_s_enemy[equal].move_speed'], bb['blower_s_enemy[opposite].move_speed']], [0.3, -0.3, 0.5, -0.5]);
  // a blower without its own blackboard falls back to the stage's special.blower.bb (the sim's order)
  const bare = { ...st, devices: [{ ...d, skill: null }], special: { blower: { bb: { 'blower_s_character[equal].atk': 0.1, 'blower_s_enemy[opposite].move_speed': -0.25 } } } };
  const fb = deviceInfo(bare, d.pos[0], d.pos[1]);
  assert.equal(fb.lines[1], '部署在气流里的干员：朝向与风向相同的攻击力 +10%');
  assert.equal(fb.lines[2], '在气流里移动的敌人：逆风 ×0.75');
});

test('a device the client does not draw says nothing: inactive, card-removed, tip-less role, ordinary tile', () => {
  // act1 m02's platforms stand dormant (weight-0 cards add them) — not drawn, so no tip
  const m02 = stages['act1autochess_m02'];
  const p = deviceOf(m02, 'platform');
  assert.equal(deviceInfo(m02, p.pos[0], p.pos[1]), null);
  // the screen passes the player's own effectiveStage: a 机变 card's deviceOverride flips the crate's active off
  const fake = { rows: [], tiles: {}, devices: [{ key: 'trap_1105_accrate', alias: 'trap_1105_accrate#001', role: 'crate', pos: [3, 3], active: true, stats: { maxHp: 100 } }] };
  assert.ok(deviceInfo(fake, 3, 3), 'the crate stands');
  const removed = effectiveStage(fake, { deviceOverrides: { 'trap_1105_accrate#001': false } });
  assert.equal(deviceInfo(removed, 3, 3), null);
  // a tip-less role (盟约寒风 is invisible; the controllers have no tile) falls through like an ordinary tile
  const m01 = stages['act1autochess_m01'];
  const cw = deviceOf(m01, 'coldWind');
  assert.equal(deviceInfo(m01, cw.pos[0], cw.pos[1]), null);
  assert.equal(deviceInfo(m01, 5, 5), null);
  assert.equal(deviceInfo(null, 0, 0), null);
  assert.equal(deviceInfo({ devices: 'x' }, 0, 0), null);
  assert.equal(deviceInfo(m01, 1.5, 2), null);
  assert.equal(deviceInfo({ devices: [{ role: '__proto__', pos: [1, 1], active: true }, { role: 'constructor', pos: [1, 1], active: true }] }, 1, 1), null);
});

test('every drawn tip-able device of every active stage carries a well-formed card, in zh / en / ko', () => {
  LANGS();
  let n = 0;
  for (const lang of ['zh', 'en', 'ko']) {
    setLang(lang);
    for (const st of Object.values(stages)) {
      if (!st.active) continue;
      for (const d of st.devices || []) {
        if (!['crate', 'turret', 'platform', 'blower'].includes(d.role)) continue;
        if (!(typeof d.active === 'boolean' ? d.active : !d.hidden)) continue;
        const info = deviceInfo(st, d.pos[0], d.pos[1]);
        assert.ok(info, `${st.id} ${d.role} @${d.pos} has a tip`);
        assert.ok(info.name && info.tag, `${st.id} ${d.role} has a name and a tag`);
        assert.ok(info.lines.length && info.facts.length, `${st.id} ${d.role} has mechanism lines and a tile fact`);
        for (const line of [...info.lines, ...info.facts, info.tag]) {
          assert.ok(typeof line === 'string' && line.length && !/[{}]/.test(line), `${lang} ${st.id} ${d.role}: "${line}"`);
          // nothing is left in the source language where the pack has the words (the Chinese sources are Han text)
          if (lang === 'en' || lang === 'ko') assert.ok(!/[一-鿿]/.test(line), `${lang}: "${line}" is untranslated`);
        }
        n++;
      }
    }
  }
  assert.ok(n >= 3 * 4, `checked ${n} cards`);
});

test('the words of a card follow the language: English, 한국어', () => {
  LANGS();
  const st = stages['act2autochess_m01'];
  const d = deviceOf(st, 'blower');
  setLang('en');
  const en = deviceInfo(st, d.pos[0], d.pos[1]);
  assert.equal(en.tag, 'Stage Device');
  assert.equal(en.lines[0], 'Blows an airflow 3 tiles ahead (this one faces Down)');
  assert.equal(en.lines[1], 'Operators deployed in the airflow: ATK +30% when facing the same way as the airflow, −30% when facing the opposite way');
  assert.equal(en.facts[0], 'Not deployable');
  setLang('ko');
  const ko = deviceInfo(st, d.pos[0], d.pos[1]);
  assert.equal(ko.tag, '스테이지 장치');
  assert.equal(ko.lines[0], '전방 3칸으로 기류를 내뿜습니다 (이 장치는 아래 방향)');
  assert.match(ko.lines[1], /^기류 안에 배치된 오퍼레이터: 기류와 같은 방향을 보면 공격력 \+30%.+반대 방향이면 −30%$/);
  const tur = effectiveStage(stages['act1autochess_m01'], { deviceOverrides: TURRET_ON });
  const t0 = deviceOf(tur, 'turret');
  setLang('en');
  const eTur = deviceInfo(tur, t0.pos[0], t0.pos[1]);
  assert.deepEqual(eTur.stats.map((s) => s.k), ['Max HP', 'ATK', 'DEF', 'Attack Interval']);
  assert.equal(eTur.lines[2], 'The Fragile lasts 2 seconds');
});

// ---- a battle on screen ---------------------------------------------------------------------------------------------

/** What the game screen holds in a battle: the device UnitInfos (meta + 'spawn' events) and the latest snapshot by unit id. */
function screenView(h) {
  const units = noteDeviceUnits(new Map(), { units: h.battle.fieldMeta().units, events: h.eventsOf('spawn') });
  const snap = new Map(h.snapshot().units.map((t) => [t[0], t]));
  return { units: [...units.values()], snap };
}
const turretPlayers = () => [{
  playerId: 'p1', seat: 0, side: 'L', colOffset: 0, units: [], bonds: { yanShip: { count: 3, active: true, tier: 1, layers: 10 } },
  playerEffects: [{ id: 'aceffect_band_43', key: 'auto_chess_change_map', params: TURRET_ON }],
}];

test('a battle: the crates and the turret are found by their UNIT — the field meta of a battle shown from its start holds none of them', () => {
  const stageId = 'act1autochess_m01';
  const h = makeBattle({ stageId, players: turretPlayers(), autoFinish: false, timeLimit: 30 });
  assert.deepEqual(noteDeviceUnits(new Map(), { units: h.battle.fieldMeta().units }).size, 0, 'nothing stands before the first step');
  h.step(1);
  const v = screenView(h);
  assert.equal(v.units.length, 4, '3 crates + the turret');
  const stage = stages[stageId];
  const crate = v.units.find((u) => u.defId === 'trap_1105_accrate');
  const tip = deviceTipAt(stage, Math.round(crate.y), Math.round(crate.x), v);
  assert.equal(tip.key, 'crate');
  assert.equal(tip.unitId, crate.id, 'the unit rides along: the screen reads its live HP through it');
  assert.equal(tip.lines[1], '生命 100 点，被摧毁后从场上消失');
  // the turret stands on its stage pos here (inside the rect); the stage entry is dormant in the plain stage a watcher holds
  // (a teammate's 机变 / band overrides are not known) — the unit proves it stands, so it is explained
  const turret = v.units.find((u) => u.defId === 'trap_1104_aclasert');
  const tt = deviceTipAt(stage, Math.round(turret.y), Math.round(turret.x), v);
  assert.equal(tt.key, 'turret');
  assert.equal(tt.name, '“双眼皮”');
  assert.equal(tt.stats[0].v, 3000);
  // an ordinary tile, and a tile outside every unit: nothing
  assert.equal(deviceTipAt(stage, 12, 8, v), null);
  // before the first snapshot of the battle has arrived, a unit counts as standing
  assert.ok(deviceTipAt(stage, Math.round(crate.y), Math.round(crate.x), { units: v.units, snap: new Map() }));
  assert.ok(deviceTipAt(stage, Math.round(crate.y), Math.round(crate.x), { units: v.units }));
});

test('a battle: a turret outside the rect answers on the tile its UNIT stands on, not on its stage pos', () => {
  const stageId = 'act2autochess_m01';
  const h = makeBattle({ stageId, players: turretPlayers(), autoFinish: false, timeLimit: 30 });
  h.step(1);
  const v = screenView(h);
  const stage = stages[stageId];
  const turret = v.units.find((u) => u.defId === 'trap_1104_aclasert');
  assert.ok(turret, 'the turret is online');
  const [r, c] = [Math.round(turret.y), Math.round(turret.x)];
  const pos = deviceOf(effectiveStage(stage, { deviceOverrides: TURRET_ON }), 'turret').pos;
  assert.notDeepEqual([r, c], pos, 'act2 m01\'s turret stands on row 8, outside the normal field: the sim moves it');
  assert.equal(deviceTipAt(stage, r, c, v).key, 'turret');
  assert.equal(deviceTipAt(stage, r, c, v).unitId, turret.id);
  // its stage pos holds nothing any more (the static device is not drawn inside the rect): no phantom card there
  assert.equal(deviceTipAt(effectiveStage(stage, { deviceOverrides: TURRET_ON }), pos[0], pos[1], v), null);
  // the blowers are no units: they answer by their stage pos, as in the prep
  const bl = deviceOf(stage, 'blower');
  assert.equal(deviceTipAt(stage, bl.pos[0], bl.pos[1], v).key, 'blower');
});

test('a battle: a destroyed crate is gone — HP gone, then its tuple leaves the snapshots — and the tap falls through to the tile', () => {
  const h = makeBattle({ stageId: 'act1autochess_m01', autoFinish: false, timeLimit: 30 });
  h.step(1);
  const stage = stages['act1autochess_m01'];
  const crate = h.battle.allyUnits.find((u) => u.defId === 'trap_1105_accrate');
  const [r, c] = [crate.tileR, crate.tileC];
  assert.ok(deviceTipAt(stage, r, c, screenView(h)), 'standing');
  h.battle.kill(crate, null);
  h.step(1);
  assert.equal(crate.alive, false);
  const dying = screenView(h);
  assert.equal(dying.snap.get(crate.id)[3], 0, 'still in the snapshots for the die animation, with no HP');
  assert.equal(deviceTipAt(stage, r, c, dying), null);
  h.run(3);
  const gone = screenView(h);
  assert.equal(gone.snap.has(crate.id), false, 'its tuple left the snapshots');
  assert.ok(gone.snap.size > 0);
  assert.equal(deviceTipAt(stage, r, c, gone), null, 'long destroyed: the unit is still in the meta, the card is not');
  // the other crates stand
  const other = h.battle.allyUnits.find((u) => u.defId === 'trap_1105_accrate' && u.alive);
  assert.ok(deviceTipAt(stage, other.tileR, other.tileC, gone));
});

test('the prep and a scouted prep board: the stage\'s own device entries answer by pos (deviceInfo)', () => {
  const st = stages['act1autochess_m01'];
  const d = deviceOf(st, 'crate');
  assert.ok(deviceInfo(st, d.pos[0], d.pos[1]));
  // noteDeviceUnits keeps only device units, from the meta and from 'spawn' events
  const m = noteDeviceUnits(new Map(), {
    units: [{ id: 1, kind: 'op' }, { id: 2, kind: 'device', defId: 'trap_1105_accrate' }, null],
    events: [['spawn', { id: 3, kind: 'device', defId: 'trap_1104_aclasert' }], ['spawn', { id: 4, kind: 'enemy' }], ['die', 2], null, 'x'],
  });
  assert.deepEqual([...m.keys()], [2, 3]);
  assert.equal(noteDeviceUnits(new Map(), {}).size, 0);
  assert.equal(noteDeviceUnits(new Map(), { units: 'x', events: 5 }).size, 0);
  // a same-field refresh whose meta has no device keeps spawn-noted crates; a meta that names devices replaces them;
  // another field does not
  const kept = deviceUnitsForEntry(m, new Map(), true);
  assert.equal(kept, m);
  const fresh = new Map([[9, { id: 9, kind: 'device' }]]);
  assert.equal(deviceUnitsForEntry(m, fresh, true), fresh);
  assert.notEqual(deviceUnitsForEntry(m, new Map(), false), m);
  assert.equal(deviceUnitsForEntry(null, new Map(), true).size, 0);
  assert.equal(deviceUnitsForEntry(m, null, true).size, 0);
});

test('a device target resolves into the panel card; a malformed one resolves to nothing; the card closes on a field press', () => {
  const st = stages['act1autochess_m01'];
  const d = deviceOf(st, 'crate');
  const info = deviceInfo(st, d.pos[0], d.pos[1]);
  assert.deepEqual(resolveDetail({ kind: 'device', device: info }, new Map()), { type: 'device', device: info });
  const unit = { ...info, unitId: 17 };
  assert.deepEqual(resolveDetail({ kind: 'device', device: unit }, new Map()), { type: 'device', device: unit, unitId: 17 },
    'a battle device carries its unit id: the screen reads the live HP through it');
  assert.equal(resolveDetail({ kind: 'device' }, new Map()), null);
  assert.equal(resolveDetail({ kind: 'device', device: '阻隔工事' }, new Map()), null);
  assert.equal(resolveDetail(null, new Map()), null);
  assert.equal(closesOnFieldPress({ kind: 'device', device: info }), true, 'the next field press closes the device card');
  assert.equal(closesOnFieldPress({ kind: 'terrain' }), false, 'a special tile opens a toast, not a card (GitHub #3)');
  assert.equal(closesOnFieldPress({ kind: 'enemy' }), false);
});

// ---- this fork: the official battle info panel's parts ----------------------------------------------------------------
// The client's prefabs of these four traps leave `_disableClickCharacterInfo` / `_disableCharInfoPanel` off (盟约寒风's
// first is on), so a tap opens UICharacterInfoPanel: name, HP, stats, attack range and the trap's own skill. The card
// carries the skill text of the level data and the turret's range grid next to upstream's mechanism lines.

test('the card carries the device\'s own skill text from the level data, and the turret its range grid', () => {
  const m01 = stages['act1autochess_m01'];
  const crate = deviceOf(m01, 'crate');
  const c = deviceInfo(m01, crate.pos[0], crate.pos[1]);
  assert.equal(c.skill.name, '阻隔工事');
  assert.equal(c.skill.text, crate.skill.descRaw, 'the official rich text (its <@ba.rem> tag drawn by RichText)');
  assert.equal(c.range, undefined, 'a crate draws no range');
  const tur = effectiveStage(m01, { deviceOverrides: TURRET_ON });
  const t0 = deviceOf(tur, 'turret');
  const t = deviceInfo(tur, t0.pos[0], t0.pos[1]);
  assert.equal(t.skill.name, '“双眼皮”');
  assert.match(t.skill.text, /至多300层/);
  assert.deepEqual(t.range, t0.rangeGrid, 'the turret\'s attack range (3 rows × 5 tiles ahead)');
  assert.equal(t.range.length, 15);
  const m03 = stages['act1autochess_m03'];
  const p = deviceOf(m03, 'platform');
  assert.equal(deviceInfo(m03, p.pos[0], p.pos[1]).skill.text, '可将高台干员部署于其上');
  const bl = deviceOf(stages['act2autochess_m01'], 'blower');
  assert.equal(deviceInfo(stages['act2autochess_m01'], bl.pos[0], bl.pos[1]).skill.name, '气流');
  // a device whose skill has no text ('-' in the level files, or none) carries no skill block
  const bare = { devices: [{ key: 'trap_1105_accrate', role: 'crate', pos: [2, 2], active: true, stats: { maxHp: 100 }, skill: { name: 'x', desc: '-', descRaw: '-' } }] };
  assert.equal(deviceInfo(bare, 2, 2).skill, undefined);
  assert.equal(deviceInfo({ devices: [{ ...bare.devices[0], skill: null }] }, 2, 2).skill, undefined);
});

test('the Korean data overlay carries the device names and skill texts the card shows', () => {
  const ko = JSON.parse(readFileSync(path.join(ROOT, 'data', 'i18n', 'ko.json'), 'utf8'));
  const text = JSON.stringify(ko);
  for (const w of ['차단 공사', '사격대', '오리지늄 기류 발생 장치', '적의 진격로 변경', '위에 고지대 오퍼레이터 배치 가능']) assert.ok(text.includes(w), w);
});

// ---- 规程 m10's 盐坨子炮 (docs/rules/ui.md 「장치 탭 설명」 염괴포) -------------------------------------------------------
// The official game opens the device panel on a tap on the cannon: its name, its text, attack, HP and defence, and a
// countdown to its next shot. The stage data gives it no role (the sim runs it by its key), a battle stands it up as an
// enemy-side unit one row outside the field, and the rest phase has no unit at all.
const ACT3 = getData({ log: { warn() {}, error() {}, info() {} }, season: 'act3autochess' });
const M10 = 'act3autochess_m10';

test('盐坨子炮: the card says the numbers the sim fights with — the level\'s runes on its table stats — in zh / en / ko', () => {
  const st = ACT3.stages[M10];
  const tip = deviceInfo(st, 13, 6);
  assert.equal(tip.key, 'cannon');
  assert.equal(tip.name, '盐坨子炮');
  assert.deepEqual(tip.stats, [{ k: '生命上限', v: 60000 }, { k: '攻击', v: 900 }, { k: '防御', v: 3000 }], 'table 30000 / 1200 under char_attribute_add, DEF as the table');
  assert.equal(tip.skill.name, '吃盐坨子吧！');
  assert.deepEqual(tip.lines, ['不容易受到我方单位的攻击', '每 18 秒向前方开炮一次，炮弹落在射程内最远的一格'], 'sktok_cnnon 6 s × char_skill_cd_mul 3');
  assert.deepEqual(tip.facts, []);
  // all four of the stage answer, and the tile beside one does not
  for (const [r, c] of [[13, 6], [13, 14], [6, 6], [6, 14]]) assert.equal(deviceInfo(st, r, c)?.key, 'cannon', `${r},${c}`);
  assert.equal(deviceInfo(st, 13, 7), null);
  assert.deepEqual(resolveDetail({ kind: 'device', device: tip }, new Map()), { type: 'device', device: tip });
  LANGS();
  for (const [lang, line, next] of [['en', 'Fires ahead once every 18 seconds; the shell lands on the farthest tile in its range', 'Next shot'],
    ['ko', '18초마다 전방으로 한 번 포격하며, 포탄은 사거리 안 가장 먼 칸에 떨어집니다', '다음 포격']]) {
    setLang(lang);
    assert.equal(deviceInfo(st, 13, 6).lines[1], line, lang);
    assert.equal(t('下次炮击'), next, lang);
  }
});

test('盐坨子炮 in a battle: found by its enemy-side UNIT (live HP), its charge counts up to the shot, and a broken one is gone', () => {
  const st = ACT3.stages[M10];
  const h = makeBattle({ stageId: M10, defs: { stages: { [M10]: st } }, autoFinish: false, timeLimit: 60 });
  assert.equal(deviceTipAt(st, 13, 6, screenView(h)).unitId, undefined, 'before the battle stands it up: the stage entry answers');
  h.step(1);
  const v = screenView(h);
  const u = h.battle.enemies.find((e) => e.defId === 'trap_196_cnnon' && e.x === 6 && e.y === 13);
  assert.ok(u && v.units.some((x) => x.id === u.id), 'noteDeviceUnits keeps the cannon\'s unit, though its kind is no device');
  const tip = deviceTipAt(st, 13, 6, v);
  assert.equal(tip.key, 'cannon');
  assert.equal(tip.unitId, u.id, 'the unit rides along: live HP and the countdown are read through it');
  assert.equal(v.snap.get(u.id)[4], 60000);
  // the boss field's cannons are not this battle's: no unit, the stage entry answers (no live numbers)
  assert.equal(deviceTipAt(st, 6, 6, v).key, 'cannon');
  assert.equal(deviceTipAt(st, 6, 6, v).unitId, undefined);
  // the charge the card counts down from (Battle.cannonCharge): `sp` of `every` seconds, back to 0 with the shot
  assert.equal(h.battle.cannonCharge(u.id).every, 18);
  const sp0 = h.battle.cannonCharge(u.id).sp;
  h.run(10);
  assert.ok(Math.abs(h.battle.cannonCharge(u.id).sp - sp0 - 10) < 0.2, 'one SP a second');
  h.run(8);
  assert.ok(h.battle.cannonCharge(u.id).sp < 1, 'it fired at 18: the charge starts over');
  assert.equal(h.battle.cannonCharge(-1), null);
  assert.equal(h.battle.cannonCharge(h.battle.enemies.find((e) => e !== u)?.id ?? 0), null, 'another unit is no cannon');
  // broken: no charge, and the tap falls through to the tile
  u.hp = 1;
  h.battle.dealDamage(null, u, { amount: 10, type: 'true' });
  h.step(1);
  assert.equal(u.alive, false);
  assert.equal(h.battle.cannonCharge(u.id), null);
  assert.equal(deviceTipAt(st, 13, 6, screenView(h)), null);
});

test('the card\'s countdown is the live entry\'s whole seconds left, and absent without one', () => {
  assert.equal(deviceCountdown({ src: 'battle', countdown: 17.2 }), 18);
  assert.equal(deviceCountdown({ src: 'device', countdown: 0 }), 0);
  assert.equal(deviceCountdown({ src: 'device', countdown: -0.3 }), 0);
  for (const live of [null, undefined, {}, { countdown: null }, { countdown: NaN }, { countdown: '3' }, 5]) assert.equal(deviceCountdown(live), null);
});
