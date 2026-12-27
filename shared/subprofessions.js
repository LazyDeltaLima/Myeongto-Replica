// shared/subprofessions.js — how a 子职业 (subProfessionId) attacks where its class and its position do not say it.
//
// One table for the generator (tools/build-data.mjs classifyAttack: `attackKind` / `canHitFly` of data/chess.json) and the
// sim (server/sim/professions.js SUB: the profile of a unit whose record carries neither). A branch that attacks as its
// position says (MELEE / RANGED) has no row, and what a trait's text decides (法术伤害, 地面敌人) stays with the generator.
// Not read from the extracted prefabs: they disagree with the branch — some of the units with no normal attack
// (阵法术师) have an attack ability there. Pure: no Node API (the sim imports it).

/**
 * The fields are the attack profile's own (server/sim/professions.js): `attack` the normal attack's kind, `canHitFly`
 * whether it reaches air units, `noAttack` no normal attack at all, `noAttackUnlessSkill` none but while a skill runs.
 * @typedef {{ attack?: 'ranged', canHitFly?: boolean, noAttack?: true, noAttackUnlessSkill?: true }} SubprofAttack
 */

/** @satisfies {Readonly<Record<string, Readonly<SubprofAttack>>>} */
export const SUBPROF_ATTACK = Object.freeze({
  // a ranged normal attack from a melee tile
  lord: Object.freeze({ attack: 'ranged', canHitFly: true }),
  shotprotector: Object.freeze({ attack: 'ranged', canHitFly: true }),
  agent: Object.freeze({ attack: 'ranged', canHitFly: true }),
  hookmaster: Object.freeze({ attack: 'ranged', canHitFly: true }),
  fortress: Object.freeze({ attack: 'ranged', canHitFly: false }), // 要塞: ground splash
  // a melee attack that reaches air units
  skywalker: Object.freeze({ canHitFly: true }),
  // no normal attack
  bard: Object.freeze({ noAttack: true }),
  phalanx: Object.freeze({ noAttackUnlessSkill: true }),
  librator: Object.freeze({ noAttackUnlessSkill: true }),
});

/** The row of a subprofession, null: it attacks as its position says. @param {string | null | undefined} sub @returns {Readonly<SubprofAttack> | null} */
export const subprofAttack = (sub) => (sub && Object.hasOwn(SUBPROF_ATTACK, sub) ? SUBPROF_ATTACK[/** @type {keyof typeof SUBPROF_ATTACK} */ (sub)] : null);
