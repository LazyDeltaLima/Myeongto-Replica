// The summons that leave with their operator (docs/rules/sim.md 「주인과 함께 떠나는 소환물」): every summon of the data, under a
// knock-out and under a retreat of its operator, against the data's `leavesWithOwner` (its operator's own buffs) — one
// listener does it (server/sim/content/tokens.js installOwnerExit), so a new summon needs its data row and no kit code.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { makeBattle } from '../helpers/battleHarness.js';
import { dieIsDeath } from '../../shared/protocol.js';
import { FORMS } from '../../public/js/render/units.js';

const TOKENS = JSON.parse(fs.readFileSync(new URL('../../data/tokens.json', import.meta.url), 'utf8'));
const DIY = JSON.parse(fs.readFileSync(new URL('../../data/backups.json', import.meta.url), 'utf8')).tokens;
const SEA = 'token_10017_skadi2_dedant';

/** A battle with `tokenId` standing beside its chess owner. */
function field(tokenId, flags = {}) {
  const owner = TOKENS[tokenId].owners[0];
  const h = makeBattle({ stageId: 'flat', autoFinish: false, timeLimit: 300, units: [{ chessId: owner, row: 12, col: 3, uid: 1 }], flags });
  h.step();
  const u = h.unit(owner);
  const t = h.b.allyUnits.find((x) => x.defId === tokenId && x.alive) ?? h.b.spawnToken(u, tokenId, 10, 6, { anySource: true });
  assert.ok(t && t.alive, `${tokenId} stands`);
  return { h, u, t };
}

test('every chess summon leaves with its operator as the data says, knocked out or withdrawn', () => {
  const seen = { dead: 0, silent: 0, stays: 0 };
  for (const [id, rec] of Object.entries(TOKENS)) {
    if (rec.kind !== 'summon' || id === 'token_10039_ulpia_block') continue;   // (the marker goes as his S3 ends: its kit)
    for (const how of ['kill', 'retreat']) {
      const { h, u, t } = field(id);
      if (how === 'kill') h.b.kill(u, null); else h.b.retreat(u, { dying: false });
      const exit = rec.leavesWithOwner;
      assert.equal(t.alive, !exit, `${id} (${how}): ${exit ?? 'stays'}`);
      if (exit) {
        assert.deepEqual(h.eventsOf('die').filter((e) => e[1] === t.id).map(dieIsDeath), [exit === 'dead'], `${id}: ${exit}`);
      }
      seen[exit ?? 'stays']++;
    }
  }
  assert.ok(seen.dead >= 20 && seen.silent >= 2 && seen.stays >= 4, JSON.stringify(seen));
});

test('the data: the operators whose prefab holds die_to_kill_token or a template of its own', () => {
  const of = (id) => (TOKENS[id] ?? DIY[id]).leavesWithOwner;
  for (const id of ['token_10011_beewax_oblisk', 'token_10009_weedy_cannon', 'token_10026_bgsnow_subbow', 'token_10035_wisdel_wward', 'token_10069_mcnist_mcgraf', 'token_10055_phatm2_mndclv']) assert.equal(of(id), 'dead', id);
  for (const id of ['token_10043_necras_skeltn', 'token_10073_morphs_ghost', 'token_10056_angel2_target']) assert.equal(of(id), 'silent', id);
  for (const id of ['token_10000_silent_healrb', 'token_10003_cgbird_bird', 'token_10029_slent2_protrb']) assert.equal(of(id), undefined, id);
});

test('斯卡蒂的海嗣 comes back on its tile only once she stands again, and holds no tile meanwhile', () => {
  const { h, u, t } = field(SEA, { dpInit: 99 });
  const tile = [t.tileR, t.tileC];
  u.base.respawnTime = 60;
  h.b.kill(u, null);
  assert.equal(t.alive, false);
  const seas = () => h.b.allyUnits.filter((x) => x.defId === SEA && x.alive);
  h.run(45);   // (its redeploy time is 30 s)
  assert.equal(seas().length, 0, 'not while she is off the field');
  assert.equal(h.b.isReservedTile(tile[0], tile[1]), false);
  assert.ok(h.b.redeploy(u, { free: true }));
  assert.ok(h.runUntil(() => seas().length === 1, 5), 'back with her');
  assert.deepEqual([seas()[0].tileR, seas()[0].tileC], tile);
});

test('维娜·维多利亚 S3 ending tells the 黄金盟誓 their own fall (siege2_s_3[die]: Die_2); one knocked out gets none', () => {
  const LION = 'token_10040_siege2_vlion';
  const h = makeBattle({ stageId: 'flat', autoFinish: false, timeLimit: 120, units: [{ chessId: TOKENS[LION].owners[0], row: 11, col: 4, uid: 1 }] });
  h.step();
  const u = h.unit(1);
  assert.ok(u.skill.activate('test', { free: true }));
  assert.ok(h.runUntil(() => h.b.allyUnits.some((x) => x.defId === LION && x.alive), 3), 'the lions stand');
  const lions = h.b.allyUnits.filter((x) => x.defId === LION && x.alive);
  h.b.kill(lions[0], null);
  h.b.kill(u, null);
  h.step();
  const fall = h.eventsOf('fx').filter((e) => e[1] === 'lionFall').map((e) => e[4]);
  assert.deepEqual(fall.map((e) => e.id).sort((a, b) => a - b), lions.slice(1).map((l) => l.id).sort((a, b) => a - b));
  assert.ok(fall.length && fall.every((e) => e.form === 'KillToken'));
  const clip = FORMS[LION].KillToken.roles.die;
  const spine = JSON.parse(fs.readFileSync(new URL('../../data/assets.json', import.meta.url), 'utf8')).tokens[LION].spine;
  assert.ok(clip === 'Die_2' && spine.animations[clip] > 0 && spine.anims.die === 'Die_1', 'the model has both');
});
