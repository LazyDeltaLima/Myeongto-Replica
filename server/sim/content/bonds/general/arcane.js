// server/sim/content/bonds/general/arcane.js — 奥术 (arcaneShip): 卫戍协议：规程's own template. The default season's
// act2autochess_bond_eff_arcane runs in addon/battle.js with the other add-on bonds.
//
//   act3autochess_bond_eff_arcane   (bondeffect_arcane) each damage a member deals but an 附加 one adds ATK ×
//                                   (atk_base + per·L) arts (附加); 3 (its act3autochess_bond_eff_arcane_power[enemy] part,
//                                   one per field, the highest 奥术 layers among the players at 3): each damage an enemy
//                                   takes (not element; of the cancelled ones some: `cut` below) lowers its RES by 1, down
//                                   to magic_res_max_base + per·L (≥ magic_res_max_min); and at 3 of its player's own (ON_BUFF_START: bond_char_cnt GE
//                                   power_bond_char_cnt → the runtime ability act3autochess_bond_mag_power[immune_invisible]
//                                   on the member) the enemies in each member's attack range lose their 隐匿
// Numbers: the season's bonds.json `buffs[].bb`, every buff of the record together (shared.js recordBb). [ASSUMED·CN] the
// rules are read from the season's buff templates; the CN-only nodes and the server's bookkeeping are not readable here.

import * as S from '../../support/index.js';
import { isHpLoss } from '../../../damage.js';
import { AURA, whileDeployed, reveal, enemiesOnRange } from '../../kits/shared/tier4.js';
import { num, reached, onDealt, fieldMaxLayers, isFoe, isAddition, isElement } from '../shared.js';
/** @import { Battle } from '../../../Battle.js' */
/** @import { Unit } from '../../../units.js' */
/** @import { BondInstaller, BondTemplate } from '../shared.js' */
/** @import { DamagedEv } from '../../support/index.js' */
/** @import { DamageInfo } from '../../../damage.js' */
/** @import { Buff } from '../../../battle/status.js' */

/** @type {BondInstaller} */
function installArcane(battle, pid, bb, members) {
  const onDmg = (/** @type {DamagedEv} */ c) => {
    const u = /** @type {Unit} */ (c.source), t = c.target, dmg = c.dmg;   // (onDealt runs it for its source)
    // (its filters ask for no damage type: 元素伤害 counts, an element's 损伤 is no damage; a hit a shield took whole is cancelled)
    if (!isFoe(t) || !dmg || c.type === 'element' || !(c.amount > 0) || isAddition(dmg) || isHpLoss(dmg)) return;
    const k = num(bb.atk_base) + num(bb.atk_per_stack) * S.bondLayers(battle, pid, 'arcaneShip');
    if (k > 0) battle.dealDamage(u, t, { amount: k * num(u.s.atk), type: 'arts', tags: ['bond:arcane', 'addition'] });
  };
  for (const u of members) onDealt(battle, u, onDmg);
  if (!reached(battle, pid, 'arcaneShip', bb.power_bond_char_cnt)) return;
  // [immune_invisible]: 「【奥术】干员攻击范围内的敌人隐匿效果失效」, the module effect of the same words (tier4.js reveal:
  // a short 反隐 on the stealthed enemies standing on the member's current range, refreshed while it is deployed)
  // [ASSUMED·CN: the ability prefab is CN-only; its range is the member's attack range and its refresh the engine's aura]
  for (const u of members) whileDeployed(battle, u, AURA, () => reveal(battle, enemiesOnRange(battle, u)));
  // arcane_power[enemy]: one per field, the highest 奥术 layers among the players at 3
  const st = S.battleStore(battle, 'bond:arcane3:enemy', () => ({ on: false, cut: new Map() }));
  if (st.on) return;
  st.on = true;
  const cut = (/** @type {{ target: Unit, type?: string, dmg: DamageInfo }} */ c) => {
    const t = c.target;
    if (!isFoe(t) || isElement(c) || isHpLoss(c.dmg)) return;   // (ANY_ATTACK_EXCEPT_ELEMENT)
    const L = fieldMaxLayers(battle, 'arcaneShip', bb.power_bond_char_cnt);
    if (L < 0) return;
    const floor = Math.max(num(bb.magic_res_max_min, -100), num(bb.magic_res_max_base) + num(bb.magic_res_max_per_stack) * L);
    const cur = st.cut.get(t) ?? 0;
    if (!(cur > floor)) return;
    const v = Math.max(floor, cur + num(bb.magic_res_add, -1));
    st.cut.set(t, v);
    S.passiveBuff(battle, t, 'bond:arcane:res', { resFlat: v });
  };
  // ON_TAKE_DAMAGE: before the riders of the hit's source (ON_AFTER_OUTPUT_DAMAGE), which meet the RES it leaves
  battle.on('damaged', (/** @type {DamagedEv} */ c) => { if (c.dmg) cut({ target: c.target, type: c.type, dmg: /** @type {DamageInfo} */ (c.dmg) }); }, { priority: CUT_PRIORITY });
  // Its FilterDamageModifer asks for a damage not cancelled so far. The enemy's buffs run ON_TAKE_DAMAGE in the order they were
  // gained (one event priority), and the bond's comes as the enemy is registered (`Unit.OnBorn` → `RegisterUnit`), after its
  // prefab's passives (`Unit.OnInit`, `Enemy.OnInit`): a passive that cancels the hit leaves nothing to count, a barrier or an
  // evasion gained later comes after the cut — a hit it takes whole counts. So does one the 限伤 cancels: it comes after them all
  battle.on('voidHit', (/** @type {{ target: Unit, dmg: DamageInfo, why: string }} */ c) => {
    if (c.why === 'limit' || c.dmg.cancelLater || (c.why === 'dodge' && evadesLater(c.target, c.dmg.type))) cut(c);
  });
}

/** Above the other `damaged` handlers: content/enemies.js's (50) and the bonds' riders (0). */
const CUT_PRIORITY = 60;

/** Does an evasion `u` gained after its birth (buff `data.later`) evade this damage type? @param {Unit} u @param {string} type */
const evadesLater = (u, type) => /** @type {Buff[]} */ (u.buffs).some((b) => b.data?.later && num(b.mods?.[type === 'phys' ? 'dodgePhys' : 'dodgeArts']) > 0);

/** @type {Readonly<Record<string, BondTemplate>>} */
export const TEMPLATES = Object.freeze({
  act3autochess_bond_eff_arcane: {
    bond: 'arcaneShip', battle: installArcane, bb: 'record',
  },
  act3autochess_bond_eff_arcane_power: { bond: 'arcaneShip', readBy: 'act3autochess_bond_eff_arcane' },
});
