// The match engine has no defaults of its own for data/config.json (server/match/configCheck.js): a config without a key
// it reads, a mode the config lacks or a strategy bands.json lacks stops `new GameData` (so `new Match`, and through
// configCheck.js tools/build-data.mjs) instead of being played with another season's numbers.

import test from 'node:test';
import assert from 'node:assert/strict';
import { getData } from '../../server/data.js';
import { GameData } from '../../server/match/gamedata.js';
import { configProblems, assertConfig } from '../../server/match/configCheck.js';
import { SEASONS } from '../../shared/seasons.js';
import { DATA } from './harness.js';

const MODE = 'mode_multi_normal';
const quiet = { warn() {}, error() {}, info() {} };
/** DATA with `edit` applied to a copy of its config. */
const withConfig = (edit) => { const config = structuredClone(DATA.config); edit(config); return { ...DATA, config }; };

test("every season's config.json has every key the match engine reads", () => {
  for (const season of Object.keys(SEASONS)) assert.deepEqual(configProblems(getData({ log: quiet, season }).config), [], season);
});

test('a missing or malformed key stops GameData, all of them named', () => {
  const data = withConfig((c) => { delete c.economy.defaultStartLp; c.timers.spTurn = '16'; delete c.modes[MODE].shopSlots[3]; delete c.bans.HARD; });
  assert.throws(() => new GameData(data, MODE), (e) => {
    for (const s of ['economy.defaultStartLp: missing', 'timers.spTurn: "16"', `modes.${MODE}.shopSlots.3.chess: missing`, 'bans.HARD.core: missing']) assert.ok(e.message.includes(s), `${s} in ${e.message}`);
    return true;
  });
  assert.throws(() => assertConfig(undefined, 'config.json'), /config\.json: \d+ key\(s\)/);
  assert.throws(() => new GameData({}, MODE), /missing or malformed/);
});

test('a mode the config lacks, a strategy bands.json lacks', () => {
  assert.throws(() => new GameData(DATA, 'mode_single_1'), /has no mode mode_single_1/);
  assert.throws(() => new GameData(withConfig((c) => { c.bandDraft.timeoutBandId = 'band_none'; }), MODE), /band_none/);
});
