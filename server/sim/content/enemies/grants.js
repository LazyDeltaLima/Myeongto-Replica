// server/sim/content/enemies/grants.js — the effect a 赋予 card of a 临界 match gives an enemy (feat, shared/ascensionCards.js;
// docs/rules/sim.md 「임계 세 회차의 카드」). The match writes the card's id into the spawn's `mods.grant` (server/match/waves.js
// grantSpawns), so the effect goes where the mods go: a leak keeps it in 联防, a split or summoned child has its parent's.
// The id, not the values: a leak's mods cross the wire as plain scalars (shared/protocol.js), and the numbers stay in the
// card table alone. Each effect is the engine's own module of the official enemy that has it, beside the enemy's own kit, and
// shows that enemy's effects (BUFF_OF on whoever the buff is on; the range on the holder: the card's `rangeOf`, by UnitInfo
// `grant` — render/fxgame.js eauraFx; docs/rules/fx.md 「부여 카드의 이펙트」). 再生 and 闪避 have none: no official enemy here.
// [ASSUMED·자료 없음: the cards are not the official game's — what was measured is what plays]

import { enemyCard } from '../../../../shared/ascensionCards.js';
import { BUFF_OF, stealth, enemyAura, lowHpBuff, refraction, bleedOnHit } from './archetypes.js';
import { auraBuff, isHitCount } from './helpers.js';
/** @import { AbList, EnemyAbility } from '../enemies.js' */
/** @import { Buff } from '../../battle/status.js' */

const DELAY_KEY = 'card:delay';
/**
 * 寒霜's aura (archetypes.js allyAura). One buff whoever gives it, the strongest: in 联防 the leaks of two players may carry
 * cards of different values.
 * @param {number} r @param {number} aspdPct @returns {EnemyAbility}
 */
const delay = (r, aspdPct) => ({
  sil: true, iv: 0.5,
  tick(b, e) {
    for (const u of b.alliesInRadius(e.x, e.y, r)) {
      const has = /** @type {Buff | null} */ (u.findBuff(DELAY_KEY));
      if ((has?.mods?.aspdPct ?? 0) >= aspdPct) auraBuff(b, u, DELAY_KEY, 0.5, { aspdPct }, null, true, BUFF_OF.delay);
    }
  },
});

/**
 * HP regeneration, off while the enemy dies by hits taken: the card would refill its few points between two hits and
 * nothing could kill it — the 频次 type always, an ember or a puppet (archetypes.js husk) while it is one.
 * @param {number} perSec @returns {EnemyAbility}
 */
const regen = (perSec) => ({
  tick(b, e, a) {
    const want = !isHitCount(e);
    if (want === !!a.on) return;
    a.on = want;
    if (want) b.addBuff(e, { key: 'card:regen', persist: true, mods: { hpRegen: perSec } });
    else b.removeBuff(e, 'card:regen');
  },
});

/**
 * An effect that is one lasting buff `key`, as `give` (an ability's `spawn`) puts it on. In a leader round it is off while
 * the enemy dies by hits taken, as regen's (maintainer decision 2026-12-26): the third pick's card plays there over the 频次
 * type too, whose rounds are not offered it before (shared/ascensionCards.js `notIn`).
 * @param {string} key @param {NonNullable<EnemyAbility['spawn']>} give @returns {EnemyAbility}
 */
const offByHits = (key, give) => {
  let again = () => {}, off = false;
  return {
    spawn(b, e, a, ab) { again = () => { give(b, e, a, ab); }; again(); },
    tick(b, e) {
      if ((b.kind !== 'boss' && b.kind !== 'hidden') || off === isHitCount(e)) return;
      off = !off;
      if (off) b.removeBuff(e, key);
      else again();
    },
  };
};

/** @param {number} p @returns {EnemyAbility} */
const dodge = (p) => offByHits('card:dodge', (b, e) => { b.addBuff(e, { key: 'card:dodge', persist: true, mods: { dodgePhys: p, dodgeArts: p } }); });

/** The abilities of the card `id` (`mods.grant`), none for an id that is no 赋予 card. @param {unknown} id @returns {AbList} */
export function grantAbilities(id) {
  const rule = enemyCard(id)?.rule;
  if (rule?.kind !== 'grant') return [];
  const { value = 0, radius = 0, duration = 0, hpBelow = 0 } = rule;
  switch (rule.grant) {
    case 'delay': return [delay(radius, value)];
    case 'stealth': return [offByHits('ab:stealth', /** @type {NonNullable<EnemyAbility['spawn']>} */ (stealth().spawn))];
    case 'regen': return [regen(value)];
    case 'defUp': return [enemyAura(radius, 'card:defUp', { defFlat: value }, BUFF_OF.defUp)];
    case 'resUp': return [enemyAura(radius, 'card:resUp', { resFlat: value })];
    case 'dodge': return [dodge(value)];
    case 'refraction': return [refraction(value)];
    case 'bleed': return [bleedOnHit(value, duration)];
    case 'revenge': return [lowHpBuff(hpBelow, { atkPct: value }, 'card:revenge', BUFF_OF.revenge)];
    default: throw new Error(`grant ${rule.grant}: no effect`);
  }
}
