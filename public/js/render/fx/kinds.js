// public/js/render/fx/kinds.js — sim fx kind table and the tile queries the effects use.

/**
 * Sim fx kind → visual archetype (`a`), colour (`c`) and defaults (`r` radius, `dur` game s, `tex`, `smoke`).
 * Covers every kind emitted by server/sim (Battle, kits, tokens, enemies, bosses, devices, bonds, items); unknown
 * kinds fall back to a keyword guess, then to a generic sparkle (fxSpec).
 * @typedef {{ a: string, c: number, r?: number, dur?: number, smoke?: number, heavy?: boolean, pt?: boolean, tex?: string }} FxSpec
 * @type {Readonly<Record<string, FxSpec>>}
 */
export const FX_KINDS = Object.freeze({
  // blasts
  // 克莱门莎's S3 'blast' (kits/ops/op-clemnt.js) falls back to this placeholder only without her extracted clemnt bundle:
  // with it, fxgame.js draws her official clemnt_skill_03_Mark_all_01 at the 'lock' and nothing at each 'blast'
  blast: { a: 'blast', c: 0xffb35c },
  aoe: { a: 'blast', c: 0xffb35c }, explode: { a: 'blast', c: 0xff7a33 }, explosion: { a: 'blast', c: 0xff7a33 },
  // `pt`: always at the event's (x, y) (its `id` is the shooter); `heavy`: debris + scorch
  bombard: { a: 'blast', c: 0xffa04a, r: 1.5, pt: true, heavy: true }, bombardShell: { a: 'shell', c: 0xff5a3a, r: 1.5, pt: true },
  airstrike: { a: 'blast', c: 0xff8a3d, r: 1.5, heavy: true }, splash: { a: 'blast', c: 0xffc27a },
  scorchBurst: { a: 'blast', c: 0xff6a2a }, champagneBomb: { a: 'none', c: 0xffd27a }, shockBlast: { a: 'blast', c: 0x9fd4ff, smoke: 0x1c2630 },
  frostNova: { a: 'blast', c: 0x9fe6ff, smoke: 0x1c2630 }, sunBurst: { a: 'blast', c: 0xffe28a }, meltdown: { a: 'blast', c: 0xff5a2a, r: 1.5, heavy: true },
  iceSpike: { a: 'blast', c: 0xbfeeff, smoke: 0x1c2630 }, rockfall: { a: 'blast', c: 0xc8a878, smoke: 0x4a3f33 }, rockslide: { a: 'blast', c: 0xc8a878, smoke: 0x4a3f33 },
  finale: { a: 'blast', c: 0xffd45a, r: 1.5 }, swordStorm: { a: 'blast', c: 0xdfe8ff }, swordRain: { a: 'blast', c: 0xdfe8ff }, liberate: { a: 'blast', c: 0xffffff },
  quadShot: { a: 'volley', c: 0xfff2d0 }, wisdelOverload: { a: 'none', c: 0xff6a4a }, chen3Vanish: { a: 'none', c: 0xff4a4a }, chen3Respawn: { a: 'none', c: 0xff4a4a }, mysticStore: { a: 'none', c: 0x9d7bff }, mysticHeld: { a: 'none', c: 0x9d7bff }, kalts2Takeoff: { a: 'none', c: 0x9fe6ff }, lemuenAim: { a: 'none', c: 0xffc600 }, necrasLink: { a: 'none', c: 0xa8b6ff }, tokenMode: { a: 'none', c: 0xa8b6ff }, channel: { a: 'none', c: 0xa8b6ff }, swire2Throw: { a: 'none', c: 0xffc600 }, swire2Heal: { a: 'none', c: 0xffc600 }, hunterReload: { a: 'none', c: 0xd8e8ff }, hunterRound: { a: 'none', c: 0xd8e8ff }, rangeMax: { a: 'none', c: 0xffd27a }, featherArrow: { a: 'counter', c: 0xfff2d0 },
  burst: { a: 'element', c: 0xd0a0ff },
  // areas
  zone: { a: 'zone', c: 0xffb35c, dur: 3 }, healField: { a: 'zone', c: 0x62f08a, dur: 4 }, firewall: { a: 'wall', c: 0xff6a2a, dur: 4 },
  firewallBlock: { a: 'counter', c: 0xff6a2a }, tide: { a: 'zone', c: 0x5fe0ff, dur: 3, r: 2 }, storm: { a: 'zone', c: 0xd8c8a0, dur: 3 },
  tornado: { a: 'zone', c: 0xd8e8ff, dur: 3 }, snow: { a: 'zone', c: 0xe8f6ff, dur: 3 }, telegraph: { a: 'telegraph', c: 0xff3b30, dur: 1.2 },
  coldWind: { a: 'chill', c: 0x9fd4ff },
  // support
  heal: { a: 'heal', c: 0x62f08a }, healAoe: { a: 'healAoe', c: 0x62f08a, r: 1.5 }, bandage: { a: 'heal', c: 0x62f08a }, blessing: { a: 'healAoe', c: 0xfff0a8 },
  cleanse: { a: 'healAoe', c: 0xdfffff, r: 0.9 }, revive: { a: 'summon', c: 0xfff0a8 }, reborn: { a: 'summon', c: 0xffd45a }, hpShare: { a: 'heal', c: 0xff9aa6 },
  spGift: { a: 'sp', c: 0x6fd3ff }, spGain: { a: 'sp', c: 0x6fd3ff }, reload: { a: 'sp', c: 0xffe066 },
  shield: { a: 'shield', c: 0xdfe8ff }, catShield: { a: 'shield', c: 0xffe0a8 }, saltWard: { a: 'shield', c: 0xbfeeff }, shell: { a: 'shield', c: 0xc8b890 },
  vest: { a: 'shield', c: 0xdfe8ff }, sleepGuard: { a: 'shield', c: 0xa8b6ff }, truesilver: { a: 'shield', c: 0xfff3b8 }, shieldBreak: { a: 'shatter', c: 0xdfe8ff },
  turnDir: { a: 'none', c: 0xdfe8ff }, // a kit's mid-battle turn: state for the view, nothing drawn (shared/protocol.js fxDir)
  haul: { a: 'none', c: 0xffffff }, // a pull's time on an enemy: the view keeps its facing (app.js), the pull's own fx shows it
  netStop: { a: 'none', c: 0xffffff }, // 歌蕾蒂娅 S3's drawn 捕网 / 乌尔比安 S1's drawn anchor stops: its official effects end (render/fxgame.js harpoonStop)
  ownerKilled: { a: 'none', c: 0xffffff }, // an enemy's held buff at its ON_OWNER_KILLED: its official effect only (render/fxgame.js ebuffSwitch)
  parry: { a: 'none', c: 0xdfe8ff }, // a 护盾 layer's block: the official common_buff_parry_01 only (render/fxgame.js parryFx)
  evadeReady: { a: 'none', c: 0xdfe8ff }, // a held dodge again (赤刃明霄陈 T2): its official effects only (render/fx/kitofficial.js)
  // (2026-10-21) marks only the official effects draw: 凯尔希·思衡托 S3's 待投放 head marks, 克莱门莎 S2's full carriage
  kalts2Mark: { a: 'none', c: 0x9fe6ff }, cabinFull: { a: 'none', c: 0x5fe0ff },
  // counts the client draws per layer / stack / charge / mote (2026-10-16): a buff's layers or stacks (render/fxstatus.js
  // LAYER_FX / STACK_FX), 卡涅利安's stored charges and 魔王's motes (render/fx/kitofficial.js) — nothing in the fallback
  stacks: { a: 'none', c: 0xdfe8ff }, charges: { a: 'none', c: 0xd8c8a0 }, motes: { a: 'none', c: 0xe8e0ff },
  // arrivals / departures
  summon: { a: 'summon', c: 0x9ff0dc }, drones: { a: 'summon', c: 0x8fe6ff }, drone: { a: 'summon', c: 0x8fe6ff }, sentry: { a: 'summon', c: 0x9ff0dc },
  turretOnline: { a: 'summon', c: 0xff8a6a }, yanyouSummon: { a: 'summon', c: 0xffb347 }, device: { a: 'summon', c: 0xc0c8cc },
  appear: { a: 'summon', c: 0xb36bff }, copy: { a: 'summon', c: 0xd8b0ff }, manifoldCopy: { a: 'summon', c: 0xd8b0ff }, split: { a: 'summon', c: 0xff9a6a }, refresh: { a: 'buff', c: 0x9ff0dc },
  disappear: { a: 'vanish', c: 0xb36bff }, stealth: { a: 'vanish', c: 0x8fa0b0 }, camouflage: { a: 'vanish', c: 0x8fb08f }, phase: { a: 'vanish', c: 0xb36bff },
  substitute: { a: 'vanish', c: 0xd8b0ff }, swap: { a: 'blink', c: 0xd8b0ff }, blink: { a: 'blink', c: 0xb36bff }, teleport: { a: 'blink', c: 0xb36bff },
  // a dollkeeper knocked out as its <替身> (sim professions.js): only its model form goes back to the 本体 for the
  // redeploy — the 替身's death clip already shows the knock-out, nothing is drawn
  dollEnd: { a: 'none', c: 0xd8b0ff },
  // 2026-11-12: 结城理's persona change inside the <替身> (op-makoto.js: S3 塔纳托斯 → 俄耳甫斯): its model form and the mode's
  // own effects (render/fxgame.js dollFx); nothing procedural
  persona: { a: 'none', c: 0xd8b0ff },
  // 假想敌：铳 back to its Default mode as 【最终之罚】 ends (sim kitGun; achunt_s_1[reached] / [speed] switch the mode
  // with no effect): only its model form changes
  chargeEnd: { a: 'none', c: 0xff9c33 },
  // 跃跃 S2's later boomerang (sim kit op-caper.js; the client's projectile_chr_caper_s2_1 on the opposite
  // arc, 0.1 s after the attack's own boomerang) — drawn as a second boomerang (fx/simfx.js; render/fxgame.js its official trail)
  caperBoomerang2: { a: 'none', c: 0x9ff0dc },
  boomerangAhead: { a: 'none', c: 0x9ff0dc }, // 娜仁图亚 S2's boomerang running on: her trail's (render/fxgame.js boomerangOn)
  ulpiaReturn: { a: 'blink', c: 0x9ff0dc }, manifoldSplit: { a: 'blink', c: 0xd8b0ff }, manifoldDown: { a: 'none', c: 0xd8b0ff }, manifoldUp: { a: 'none', c: 0xd8b0ff }, manifoldGone: { a: 'none', c: 0xd8b0ff },
  // displacement
  pull: { a: 'move', c: 0x9fd4ff }, push: { a: 'move', c: 0xffd9a0 }, displace: { a: 'move', c: 0xd0c0a0 }, lure: { a: 'move', c: 0xffb3ec },
  charge: { a: 'move', c: 0xff9c33 }, dash: { a: 'move', c: 0xffd9a0 }, slippery: { a: 'move', c: 0x9fe6ff },
  // pulses
  wangLink: { a: 'wave', c: 0xffd27a, r: 0.6 }, // local patch: 望's 棋子 activated (golden link pulse)
  wangThrow: { a: 'none', c: 0xffd27a }, // 望 throws a 跟子 at a tile (fxgame.js stoneFx: wang_passive_01_start); no procedural mark
  // local patch: 赤刃明霄陈 S3 剑气 — render/fxgame.js carries her official trail; this pulse only without official effects
  // (low quality / no bundle) [ASSUMED colour]
  chen3Qi: { a: 'wave', c: 0xff6a4a, r: 0.6 },
  juExtra: { a: 'none', c: 0xffffff }, taraxaFly: { a: 'none', c: 0xffffff }, taraxaSecond: { a: 'none', c: 0xffffff }, taraxaSplash: { a: 'none', c: 0xffffff }, // 2026-11-05: official effects only (kitofficial.js)
  kitHit: { a: 'none', c: 0xffffff }, // local patch: a kit's skill hit with no effect of its own — its sound only (audio.js kitHitKey)
  whitw2Drones: { a: 'none', c: 0x8fe6ff }, // local patch: 荒芜拉普兰德 S3 drone positions (the wolves, render/fxgame.js; nothing in the fallback)
  // 2026-11-01: 冻河's 触发型效果 put on an ally and its S3 effect moving on, 塔露拉 S3's 簇火 wave — drawn only by their official
  // effects (render/fx/kitofficial.js, render/fxgame.js pickFx); nothing in the fallback
  tockaFx: { a: 'none', c: 0x9fe6ff }, tockaMove: { a: 'none', c: 0x9fe6ff }, oxiWave: { a: 'none', c: 0xff8a3a },
  buffProgress: { a: 'none', c: 0xdfe8ff }, // 2026-10-22: a buff's remaining share for its official effect (render/fxgame.js buffProgress)
  burnTiles: { a: 'none', c: 0xff7a33 }, // 烛煌 S2's burning tiles (render/fx/kitofficial.js; nothing in the fallback)
  // 规程's 魂灵法骸 / 魂灵残迹 (sim content/enemies/critic.js): a 魂灵涡流 captured, the orbiting fireballs, the laser — state
  // for their official effects (not drawn yet), nothing in the fallback
  capture: { a: 'none', c: 0x9fd8ff }, orbit: { a: 'none', c: 0x9fd8ff }, orbitEnd: { a: 'none', c: 0x9fd8ff },
  laser: { a: 'none', c: 0x9fd8ff }, laserEnd: { a: 'none', c: 0x9fd8ff },
  // 2026-11-12: 规程 m10's 盐坨子炮 (sim content/devices.js) boards / drops a passenger, fires — state for its official
  // effects (render/fxgame.js cannonFx); nothing in the fallback (its landing is the 'explode' cnnonShell blast)
  cannon: { a: 'none', c: 0xffb070 },
  // “越长尘”'s passenger count (sim content/enemies/special.js kitBus): its official passenger mark only (render/fxgame.js
  // epaxFx); nothing in the fallback
  passengers: { a: 'none', c: 0xffb070 },
  // a tile-binding global buff's new tiles (sim content/enemies/leaders.js: “邪魔的利刃”'s 【国度】): its official tile effect only
  // (render/fxgame.js bindTiles); nothing in the fallback
  tileBind: { a: 'none', c: 0x8a5cff },
  roadTiles: { a: 'none', c: 0x9fd8ff }, // 引星棘刺 T2's straight-road tiles (render/fx/kitofficial.js; nothing in the fallback)
  thorn2Extra: { a: 'none', c: 0x9fd8ff }, // 引星棘刺 ALC-Y's special alchemy unit (render/fx/kitofficial.js; nothing in the fallback)
  seaArea: { a: 'none', c: 0x9fd8ff }, // 引星棘刺 S3's area line (render/fx/kitofficial.js; the fallback has the 'zone' rings)
  // 予愿安洁莉娜 S3's flight on / off (sim kit op-aglna2.js): her body flies there itself — render/fxgame.js plays the official
  // trail, nothing in the fallback
  aglnaFlight: { a: 'none', c: 0xffe6f0 },
  droneBack: { a: 'none', c: 0x8fe6ff }, // a released drone let go of a standing enemy (op-whitw2.js; render/fxgame.js brings it back)
  svashBird: { a: 'none', c: 0xcfe8ff }, // 凛御银灰 S3's bird on another operator and its sends (op-svash2.js; kitofficial.js / fxgame.js svashAllyBird)
  oblvnsNote: { a: 'none', c: 0xffe6f0 }, // local patch: 丰川祥子's note flight (drawn by render/fxgame.js; the arrow stays the fallback)
  sonic: { a: 'wave', c: 0xc9a2ff, r: 1.5 }, pulse: { a: 'wave', c: 0x9ff0dc }, sermon: { a: 'wave', c: 0xffe28a, r: 1.5 }, ripple: { a: 'wave', c: 0x5fe0ff },
  tornadoPulse: { a: 'wave', c: 0xd8e8ff }, wake: { a: 'wave', c: 0x5fe0ff }, wolfShadow: { a: 'wave', c: 0x8fa0b0 }, wolfShadowLost: { a: 'vanish', c: 0x8fa0b0 }, wolfCount: { a: 'none', c: 0x8fa0b0 }, wolfTacEnd: { a: 'none', c: 0x8fa0b0 }, wolfSwitch: { a: 'none', c: 0x8fa0b0 },
  redistribute: { a: 'wave', c: 0x62f08a }, dilemma: { a: 'wave', c: 0xc9a2ff },
  // marks
  taunt: { a: 'mark', c: 0xff9c33 }, palsy: { a: 'mark', c: 0xc77dff }, emergency: { a: 'mark', c: 0xff5a4a },
  lock: { a: 'reticle', c: 0xff5a4a }, droneLock: { a: 'reticle', c: 0x8fe6ff }, wanted: { a: 'reticle', c: 0xffc600 }, expose: { a: 'reticle', c: 0xff7b8a },
  reveal: { a: 'reticle', c: 0x9fd4ff }, anchor: { a: 'reticle', c: 0x9fd4ff },
  // buffs
  buff: { a: 'buff', c: 0xffd45a }, overload: { a: 'buff', c: 0xff7a33 }, overclock: { a: 'buff', c: 0xff9c33 }, talent: { a: 'buff', c: 0xffd45a },
  knack: { a: 'buff', c: 0xffd45a }, bloodBattle: { a: 'buff', c: 0xff4b3e }, sword: { a: 'buff', c: 0xdfe8ff }, equip: { a: 'buff', c: 0x4ed8af },
  garrisonGrant: { a: 'buff', c: 0x4ed8af }, extraAttack: { a: 'buff', c: 0xffe066 }, jungleSoul: { a: 'buff', c: 0x7fd37a },
  candle: { a: 'buff', c: 0xffb347 }, mote: { a: 'buff', c: 0xfff0a8 }, ember: { a: 'buff', c: 0xff7a33 }, ignite: { a: 'buff', c: 0xff6a2a },
  flame: { a: 'buff', c: 0xff6a2a }, grow: { a: 'buff', c: 0x7fd37a }, weightlessBuff: { a: 'buff', c: 0xcfe0ff },
  // 炎佑 祛恶之焰: a continuous jet from the dragon (`id`) onto its locked target (`target`) + a burning disc (_flame)
  yanyouFlame: { a: 'flame', c: 0xff8a3d, r: 1 },
  // states
  takeoff: { a: 'lift', c: 0xcfe0ff }, levitate: { a: 'lift', c: 0xcfe0ff }, weightless: { a: 'lift', c: 0xcfe0ff },
  sleep: { a: 'sleep', c: 0xa8b6ff }, crit: { a: 'crit', c: 0xffe066 },
  dodge: { a: 'dodge', c: 0xffffff }, riposte: { a: 'counter', c: 0xffd9a0 }, counter: { a: 'counter', c: 0xffd9a0 }, block: { a: 'counter', c: 0xdfe8ff },
  thorns: { a: 'counter', c: 0xff9aa6 }, downed: { a: 'down', c: 0xbfeee2 }, stone: { a: 'down', c: 0xc0b8a8, smoke: 0x5a5448 },
  dp: { a: 'dp', c: 0x9fd4ff }, coin: { a: 'coin', c: 0xffc600 }, steal: { a: 'coin', c: 0xffc600 }, crateBreak: { a: 'crate', c: 0xc89a5a },
  lpLoss: { a: 'lp', c: 0xff3b30 },
  // 限伤 (sim/damage.js leaderHitLimit): a leader's hit of ≥ the limit (300000; a custom 规则 match's own) dealt nothing — the official shows no number and
  // no effect [ASSUMED], so nothing is drawn (`a: 'none'`)
  hitCap: { a: 'none', c: 0xffffff },
  // an enemy skill's cast marker (sim content/enemies.js: { id, ability, n } — the official ability name for the
  // official effect / sound bindings); nothing procedural is drawn for it
  enemySkill: { a: 'none', c: 0xffffff },
  // the end of a held enemy skill (an 'enemySkill' with `hold`: 子代's 摄食 — bosses.js kitBrood): { id, ability }
  enemySkillEnd: { a: 'none', c: 0xffffff },
  // a held enemy channel's attack-finish event while its cast goes on (sim content/enemies.js projCastOver: { id, ability }
  // — the view's end clip, render/units.js onEnemyAttackFinish)
  enemyAttackFinish: { a: 'none', c: 0xffffff },
  // an enemy skill's ready hint on / off (the prefab's ReadyEnemySkillEffect — 萨卡兹子裔责罚者: enemies/reborn.js kitPunisher):
  // { id, ability, on }
  enemySkillReady: { a: 'none', c: 0xffffff },
  // an enemy skill ability's HIT on its cast target with no damage (鼠王's Mark children, enemies/leaders.js): { id, ability, sub, tgt }
  // — a sound only (public/js/audio.js), nothing drawn
  enemySkillHit: { a: 'none', c: 0xffffff },
  // an enemy ability's official projectile leaving (sim enemies/helpers.js shoot: { id, from?, tgt, key, move, speed, t }) —
  // drawn by the official-effect layer when it knows `key`; nothing procedural (the kit's own fx stay)
  enemyShot: { a: 'none', c: 0xffffff },
  // 自选 operator kits (0.2.0): 逻各斯, 真言, 维伊 (O3); 早露, 提丰, 娜仁图亚 (O7); 嵯峨's 重伤 (O8)
  shotSlow: { a: 'none', c: 0xd8b0ff }, // a flying shot's speed changed or it was cleared: changes the flights already drawn (render/fx/shotslow.js)
  bulletClear: { a: 'wave', c: 0xd8b0ff }, logosLexicon: { a: 'mark', c: 0xc9a2ff }, logosExecute: { a: 'strike', c: 0xb07dff },
  // 만트라: official effects (render/fx/kitofficial.js); mantra_t_2[make_palsy] creates none of its own, the 마비 draws
  mantraArc: { a: 'none', c: 0xc77dff }, mantraGrant: { a: 'none', c: 0xc77dff }, mantraGate: { a: 'none', c: 0xc77dff },
  // (2026-11-10) 테리토리야's 国度 tiles and edge lines: only its official prefabs (render/fx/kitofficial.js 'field')
  field: { a: 'none', c: 0x6b5bd6 },
  veenBounce: { a: 'counter', c: 0xffd27a }, veenVolley: { a: 'volley', c: 0xffd27a }, ebnhlzVolley: { a: 'volley', c: 0xffd27a },
  vvanaS3Later: { a: 'none', c: 0xffd27a }, // 薇薇安娜 S3 from her second cast: its sound mode only (shared/skill-modes.js SKILL_SUB_MODES)
  vvanaCharge: { a: 'none', c: 0xffd27a }, // 薇薇安娜 S1 蓄力: its model form only (render/units.js FORMS)
  // 미틈's 체리 3호 and 로베르타's 전자동 스타일러: their model forms only (their effects: kitofficial.js, the machine's buffs)
  mitmReborn: { a: 'none', c: 0xffffff }, mitmSkill: { a: 'none', c: 0xffffff }, mitmGone: { a: 'none', c: 0xffffff }, lionFall: { a: 'none', c: 0xffffff }, machRun: { a: 'none', c: 0xffffff },
  harpoon: { a: 'beam', c: 0xd0c0a0 }, arrowRain: { a: 'volley', c: 0xfff2d0 }, mark: { a: 'reticle', c: 0xff7b8a },
  bounce: { a: 'counter', c: 0xffd9a0 }, dying: { a: 'mark', c: 0xff5a4a },
  // beams
  beam: { a: 'beam', c: 0xff7a5a }, link: { a: 'beam', c: 0x9ff0dc }, lightning: { a: 'bolt', c: 0xc9a2ff }, tentacle: { a: 'beam', c: 0x5fe0ff },
  sandChains: { a: 'beam', c: 0xd8c8a0 }, sandChainsCharged: { a: 'beam', c: 0xffd45a },
  strike: { a: 'strike', c: 0xffe6a8 }, volley: { a: 'volley', c: 0xfff2d0 }, column: { a: 'pillar', c: 0x9ff0dc }, obelisk: { a: 'pillar', c: 0xc9a2ff },
  duskDragon: { a: 'blast', c: 0x9dff6a, r: 1.5 }, shadowWeave: { a: 'vanish', c: 0x8f7bff }, reweave: { a: 'summon', c: 0x8f7bff },
  slash: { a: 'counter', c: 0xfff0d0 }, devour: { a: 'vanish', c: 0xff4b3e }, undying: { a: 'shield', c: 0xffd45a },
  // summon arrival bursts (content/tokens.js burst(): 沙之碑 default, 迷迭香 gear stun, 耀阳 sword, 纸偶)
  summonBurst: { a: 'blast', c: 0xe8c878, smoke: 0x4a3f33 }, summonStun: { a: 'blast', c: 0xcfe0ff, smoke: 0x2a2e36 },
  radiantSword: { a: 'pillar', c: 0xffe8a0 }, paperDoll: { a: 'blast', c: 0xc9a2ff, smoke: 0x2c2436 },
  // bonds / garrisons (support/index.js fxOn)
  bondMilestone: { a: 'buff', c: 0xffc600 }, bondProc: { a: 'buff', c: 0x4ed8af }, bondShare: { a: 'wave', c: 0x4ed8af },
  garrison: { a: 'buff', c: 0x4ed8af }, layer: { a: 'buff', c: 0xffe066 }, sp: { a: 'sp', c: 0x6fd3ff },
});

/** Keyword guesses for kinds added later (checked in order), before the generic sparkle. @type {[RegExp, string][]} */
const FX_GUESS = [
  [/heal|cure|mend|regen/i, 'heal'], [/shield|ward|barrier|guard/i, 'shield'], [/summon|spawn|call|deploy/i, 'summon'],
  [/blast|bomb|explo|burst|boom|nova|strike/i, 'blast'], [/zone|field|area|wall|mist|fog|pool/i, 'zone'],
  [/buff|boost|power|rage|charge|up$/i, 'buff'], [/mark|lock|target|wanted|expose/i, 'reticle'], [/teleport|blink|warp|swap/i, 'blink'],
  [/stealth|hide|vanish|cloak/i, 'vanish'], [/pull|push|knock|dash|leap/i, 'move'], [/pulse|wave|ring|sonic/i, 'wave'],
];

/**
 * 'phase' (an enemy's mode change, render/units.js FORMS) kinds the model shows on its own: 暴鸰 'bombed' — its bomb is
 * the 'droneBomb' projectile of the same moment, a puff on the drone would read as something else (feedback D4); a
 * prisoner's 'warning' — its collar light starts blinking orange (the official mode R shows nothing else); 子代's
 * 'larva' / 'grown' / 'feed' / 'fed' — its own clips (Start_01, Start_02, Attack_Begin, Attack_End); 假想敌：镜膜's 'stopped' —
 * its B_* clip set (the fan stops at the first silence; no effect known for that moment); 假想敌：淤困's 'detached' — back to
 * its plain clips as the block ends; 伊利昂的木驮兽's 'passengers' — its riders are a Spine skin (render/units.js
 * SKIN_FORMS), the client has no boarding effect (`_effectWhenAddPassenger` empty); “投石机”'s 'Normal' — its B_* clip set
 * after the first throw (SwitchMode, no effect of its own). Its attachment blink ('teleport' kind 'parasite') draws nothing either: the client
 * prefab has no effect for it, only the Parasitic clip (render/units.js FORMS).
 */
const SILENT_PHASES = new Set(['bombed', 'warning', 'larva', 'grown', 'feed', 'fed', 'stopped', 'detached', 'passengers', 'Normal', 'Run']);

/**
 * Visual spec of an fx kind (see FX_KINDS); `extra.kind` / `extra.element` may pick a better colour.
 * @param {unknown} kind @param {Record<string, unknown> | null} [extra]
 * @returns {FxSpec}
 */
export function fxSpec(kind, extra = {}) {
  const k = typeof kind === 'string' ? kind : '';
  if (k === 'phase' && typeof extra?.kind === 'string' && SILENT_PHASES.has(extra.kind)) return { a: 'none', c: 0xffffff };
  if (k === 'teleport' && extra && extra.kind === 'parasite') return { a: 'none', c: 0xffffff };
  // 圣聆初雪's snow map changes that lay no talent layer (S1's line, an enemy clearing a tile): the tiles' own effects
  // only (render/fx/kitofficial.js), no stand-in zone on her
  if (k === 'snow' && extra && Array.isArray(extra.cells) && !(Number(extra.tiles) > 0)) return { a: 'none', c: 0xffffff };
  let spec = FX_KINDS[k];
  if (!spec) {
    const g = FX_GUESS.find(([re]) => re.test(k));
    spec = g ? { ...FX_KINDS[/** @type {string} */ ({ heal: 'heal', shield: 'shield', summon: 'summon', blast: 'aoe', zone: 'zone', buff: 'buff', reticle: 'lock', blink: 'blink', vanish: 'disappear', move: 'displace', wave: 'pulse' }[g[1]])] } : { a: 'generic', c: 0xfff2d0 };
  }
  const el = extra && extra.element;
  if (el && (spec.a === 'blast' || spec.a === 'zone' || spec.a === 'element')) {
    const c = el === 'burn' ? 0xff7a33 : el === 'neural' ? 0xff5ad0 : el === 'apoptosis' ? 0x9dff6a : el === 'erosion' ? 0x6fe0ff : el === 'rampage' ? 0xef2bcc : null;
    if (c) spec = { ...spec, c };
  }
  if (extra && (extra.dmgType === 'arts' || /arts|magic/i.test(String(extra.kind || ''))) && spec.a === 'blast') spec = { ...spec, c: 0xc77dff };
  return spec;
}

/**
 * Tiles covered by a blast / telegraph: `tiles` = [[r,c]…] or 'box' (Chebyshev ⌊r⌋ around the centre) or 'disc'.
 * @param {number} x @param {number} y @param {number} r @param {unknown} tiles
 * @returns {number[][]}
 */
export function tilesAround(x, y, r, tiles) {
  if (Array.isArray(tiles)) return tiles.filter((t) => Array.isArray(t) && Number.isInteger(t[0]) && Number.isInteger(t[1])).slice(0, 80);
  const cr = Math.round(y), cc = Math.round(x), R = Math.max(0, Math.min(6, Math.floor(r)));
  const out = [];
  for (let dr = -R; dr <= R; dr++) for (let dc = -R; dc <= R; dc++) {
    if (tiles === 'box' || dr * dr + dc * dc <= r * r + 0.25) out.push([cr + dr, cc + dc]);
  }
  return out;
}

/**
 * Tiles of a straight wall through tile (round(y), round(x)): `axis` 'col' = that column, 'row' = that row (余 S3
 * fire wall: perpendicular to his facing, sim/content/kits/ops/op-yu.js). Clipped to the field `rect` (inclusive
 * { r0, r1, c0, c1 }); without one ±4 tiles.
 * @param {unknown} x @param {unknown} y @param {string} axis
 * @param {{ r0: number, r1: number, c0: number, c1: number } | null | undefined} rect
 * @returns {Array<[number, number]>} [[row, col]] in order
 */
export function wallTiles(x, y, axis, rect) {
  const R = Math.round(Number(y)), C = Math.round(Number(x));
  if (!Number.isFinite(R) || !Number.isFinite(C)) return [];
  const ok = rect && [rect.r0, rect.r1, rect.c0, rect.c1].every(Number.isFinite);
  /** @type {Array<[number, number]>} */
  const out = [];
  if (axis === 'row') {
    const [a, b] = ok ? [rect.c0, rect.c1] : [C - 4, C + 4];
    for (let c = a; c <= b; c++) out.push([R, c]);
  } else {
    const [a, b] = ok ? [rect.r0, rect.r1] : [R - 4, R + 4];
    for (let r = a; r <= b; r++) out.push([r, C]);
  }
  // the battle grid: 19 rows, 37 columns (the 8-player mode's wide 联防 field; a stage is 21 wide)
  return out.filter(([r, c]) => r >= 0 && r <= 18 && c >= 0 && c <= 36);
}

/**
 * 予愿安洁莉娜 S2's glide (the 'dash' fx with `chant`; render/units.js glide, render/fxgame.js 'dash'): her model takes off
 * upward with Skill_2_Takeoff_End (1 s) as soon as it reaches the end of the sweep (`travel` game s), and is back on her
 * tile as that clip ends — the skill's `_interruptProjectileOnEndAnim` puts it home (projectile follower `_restoreOnEnd`)
 * and its `_afterEndAnim` Skill_2_Begin plays there with aglna2_s_2[chant_end] (maintainer report 2026-10-12 「끝점에 닿자마자
 * 이륙」). Never past the 2.5 s 吟唱. [ASSUMED: the return as the end clip ends — the class is CN-only and unchecked.]
 */
export const AGL_S2_TAKEOFF_END = 1;
/** When (game s after the cast) her model is back home: see AGL_S2_TAKEOFF_END. @param {unknown} travel @param {number} chant */
export function aglGlideBack(travel, chant) {
  const t = Math.max(0, Number(travel) || 0) + AGL_S2_TAKEOFF_END;
  return chant > 0 ? Math.min(chant, t) : t;
}
