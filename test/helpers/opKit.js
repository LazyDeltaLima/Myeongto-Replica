// test/helpers/opKit.js — what the operator kit tests (test/content/op_*, kits_*) share at their head: the data files,
// the 自选 slots and each form of a pick, the dummy enemy, the closing check and the hook filters.
// A form's key is read from its slot's status record (shared/standIn.js statusKey), not written in a test.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { enemyRec, checkInvariants } from './battleHarness.js';
import { statusKey, unitForm } from '../../shared/standIn.js';

/** data/<f>.json. */
export const load = (f) => JSON.parse(readFileSync(new URL(`../../data/${f}.json`, import.meta.url), 'utf8'));
export const CHESS = load('chess');
export const BACKUPS = load('backups');

/** The 自选 slot of a tier (the `_b` chess of a slot is its elite form). */
export const SLOT = Object.freeze({ 5: 'chess_char_5_diy1_a', 6: 'chess_char_6_diy1_a' });

const slotStatus = (tier, elite) => CHESS[elite ? SLOT[tier].replace(/_a$/, '_b') : SLOT[tier]].status;

/** The key of a slot's form in backups.json `units[charId].forms` and in a token's `variants`. */
export const statusOf = (tier, elite) => statusKey(slotStatus(tier, elite));

/**
 * A pick's forms as the slots field them: `formOf(tier, elite)`, one of its skills (`skillOf`) and one of the elite's
 * modules (`modOf`, null without `mod`).
 * @param {string} charId
 */
export function formReaders(charId) {
  const formOf = (tier, elite) => unitForm(BACKUPS, charId, slotStatus(tier, elite));
  return {
    formOf,
    skillOf: (tier, elite, id) => formOf(tier, elite).skills.find((s) => s.skillId === id),
    modOf: (tier, mod) => (mod ? formOf(tier, true).modules.find((m) => m.uniEquipId === mod) : null),
  };
}

/** A form's name in assertion messages. */
export const label = ([tier, elite, mod]) => `T${tier} ${elite ? 'elite' : 'normal'} ${mod ?? 'none'}`;

/** An enemy that stands still, never dies and weighs nothing. */
export const dummy = (key, o = {}) => enemyRec({ key, hp: 1e9, speed: 0, mass: 0, ...o });

/** The battle's invariants hold and no content handler threw. */
export function done(h) {
  checkInvariants(h.b);
  assert.equal(h.b.errors.length, 0, JSON.stringify(h.b.errors[0]));
}

// Hook filters (the battle records `damaged` with captureNoisy).
export const atkHits = (h, u) => h.hooksOf('damaged').filter((c) => c.source === u && c.dmg?.isAttack);
export const hits = (h, u, e) => h.hooksOf('damaged').filter((c) => c.source === u && c.target === e);
export const dmgOn = (h, e) => h.hooksOf('damaged').filter((c) => c.target === e);

/** `e` blocked by `u`, then one step. */
export function block(h, u, e) { e.blockedBy = u; u.blocking.push(e); h.step(); }
