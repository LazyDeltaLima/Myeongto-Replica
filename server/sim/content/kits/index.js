// server/sim/content/kits/index.js — the operator kit registry (DESIGN §7, docs/SIM.md §7.2): baseChessId →
// (bb, chess, def) => Kit. One file per kit in ops/ (README.md: what a kit file holds, naming, registration, tests).
//
// KIT_FILES lists every kit file, grouped by tier — the former kits/tier1.js … tier6.js, each group in that file's
// order — so the merged registry keeps the key order it always had (content/index.js resolves kits by id; the tier
// shims, tools/kit-coverage.mjs and the golden corpus see the same registry as before). A new kit file is appended to
// its tier's group.
// Each file is loaded with a guarded dynamic import, so this runs unchanged in the browser (/sim/, no Node-only
// module, no directory listing): a file that fails to load (syntax error, throwing top-level code, missing file) is
// logged and skipped — its chess falls back to the generic kit — instead of breaking the server or the page.
//
// 补位 stand-in kits (DATA.md §18): STANDIN_KIT_FILES lists `ops/standin-<codename>.js`, one per stand-in character
// (codename = its charId without `char_<n>_`: `standin-acguad.js` = Sharp, char_609_acguad); each registers exactly one
// key, that charId. A stand-in keeps the ids of the chess it replaces, so content/index.js kitOf finds its kit by
// `def.charId` only, never by the chess id (the replaced operator's kit). STANDIN_KITS is merged into KITS after every
// tier group: the chess keys keep their order, and `char_…` keys never meet `chess_char_…` ones.
//
// 自选 operator kits (DATA.md §18, README.md "How to add an operator (自选)"): OPERATOR_KIT_FILES lists
// `ops/op-<codename>.js`, one per owned-6★ pick of data/backups.json `diy.ownedPool` — our eleven (shared/local-diy.js;
// upstream's others are gone with the hard fork from 0.2.0) — (codename = its charId without `char_<n>_`: `op-wang.js`
// = 望, char_2027_wang), each registering exactly that charId and writing every skill under `skills`. A 自选 piece keeps
// its DIY slot's ids, so kitOf finds its kit by `def.charId` (a prototype pick — none on this server — would run its
// stand-in kit, a 4★ reserve the generic kit: GENERIC_KIT_CHARS). OPERATOR_KITS is merged after the stand-ins.
// KITTED_CHARS = every character a 自选 pick may field with a faithful kit; an operator outside it is not offered
// (shared/diy.js diyPool / validateDiyPicks `kitted`).

export const KIT_FILES = Object.freeze([
  // tier 1
  ['chess_char_1_01-inside.js', 'chess_char_1_02-yak.js', 'chess_char_1_03-leizi.js', 'chess_char_1_04-udflow.js',
    'chess_char_1_05-vigna.js', 'chess_char_1_06-vendla.js', 'chess_char_1_07-prove.js', 'chess_char_1_08-texas.js',
    'chess_char_1_09-caper.js', 'chess_char_1_10-sunbr.js', 'chess_char_1_11-skgoat.js', 'chess_char_1_12-estell.js',
    'chess_char_1_13-podego.js', 'chess_char_1_14-greyy.js', 'chess_char_1_16-tinman.js', 'chess_char_1_17-indigo.js',
    'chess_char_1_18-utage.js', 'chess_char_1_19-wildmn.js', 'chess_char_1_20-liskam.js'],
  // tier 2
  ['chess_char_2_01-excu.js', 'chess_char_2_02-silent.js', 'chess_char_2_03-slchan.js', 'chess_char_2_04-grabds.js',
    'chess_char_2_05-harold.js', 'chess_char_2_06-papyrs.js', 'chess_char_2_07-ghost.js', 'chess_char_2_08-bubble.js',
    'chess_char_2_09-humus.js', 'chess_char_2_10-rockr.js', 'chess_char_2_11-kazema.js', 'chess_char_2_12-gravel.js',
    'chess_char_2_13-tippi.js', 'chess_char_2_14-flower.js', 'chess_char_2_15-akkord.js', 'chess_char_2_16-whitew.js',
    'chess_char_2_17-branch.js', 'chess_char_2_18-ashlok.js', 'chess_char_2_19-tinman.js'],
  // tier 3
  ['chess_char_3_01-angel.js', 'chess_char_3_02-ayer.js', 'chess_char_3_03-swire.js', 'chess_char_3_04-swire2.js',
    'chess_char_3_05-skadi.js', 'chess_char_3_06-philae.js', 'chess_char_3_07-forcer.js', 'chess_char_3_08-mint.js',
    'chess_char_3_09-haini.js', 'chess_char_3_10-pinecn.js', 'chess_char_3_11-snhunt.js', 'chess_char_3_12-blemsh.js',
    'chess_char_3_13-malist.js', 'chess_char_3_14-slbell.js', 'chess_char_3_15-vodfox.js', 'chess_char_3_16-snakek.js',
    'chess_char_3_17-shotst.js', 'chess_char_3_18-vulpis.js', 'chess_char_3_19-vigil.js', 'chess_char_3_20-kjera.js',
    'chess_char_3_21-archet.js'],
  // tier 4
  ['chess_char_4_01-rmixer.js', 'chess_char_4_02-mostma.js', 'chess_char_4_03-kjera.js', 'chess_char_4_04-ines.js',
    'chess_char_4_05-beewax.js', 'chess_char_4_06-kroos2.js', 'chess_char_4_07-bpipe.js', 'chess_char_4_08-rosesa.js',
    'chess_char_4_09-mizuki.js', 'chess_char_4_10-aroma.js', 'chess_char_4_11-cathy.js', 'chess_char_4_12-glady.js',
    'chess_char_4_13-gnosis.js', 'chess_char_4_14-lionhd.js', 'chess_char_4_15-reckpr.js', 'chess_char_4_16-texas2.js',
    'chess_char_4_17-hsguma.js', 'chess_char_4_18-mudrok.js', 'chess_char_4_19-flamtl.js', 'chess_char_4_20-fartth.js',
    'chess_char_4_21-plosis.js', 'chess_char_4_22-svrash.js', 'chess_char_4_23-gvial2.js', 'chess_char_4_24-billro.js',
    'chess_char_4_25-cetsyr.js', 'chess_char_4_26-bldsk.js'],
  // tier 5
  ['chess_char_5_01-excu2.js', 'chess_char_5_02-titi.js', 'chess_char_5_03-blaze2.js', 'chess_char_5_04-bldsk.js',
    'chess_char_5_05-ulpia.js', 'chess_char_5_06-etlchi.js', 'chess_char_5_07-surtr.js', 'chess_char_5_08-horn.js',
    'chess_char_5_09-cetsyr.js', 'chess_char_5_10-lisa.js', 'chess_char_5_11-demkni.js', 'chess_char_5_12-dusk.js',
    'chess_char_5_13-ghost2.js', 'chess_char_5_14-svash2.js', 'chess_char_5_15-thorn2.js', 'chess_char_5_16-plosis.js',
    'chess_char_5_17-f12yin.js', 'chess_char_5_18-gvial2.js', 'chess_char_5_19-mlynar.js', 'chess_char_5_20-aglina.js',
    'chess_char_5_21-sntlla.js', 'chess_char_5_22-nymph.js', 'chess_char_5_23-reckpr.js'],
  // tier 6 (and 盟约·辅助干员 chess_char_1_15, a hidden tier-1 chess always registered with the tier-6 kits)
  ['chess_char_1_15-pithst.js', 'chess_char_6_01-lemuen.js', 'chess_char_6_02-sbell2.js', 'chess_char_6_03-yu.js',
    'chess_char_6_04-skadi2.js', 'chess_char_6_05-pasngr.js', 'chess_char_6_06-pepe.js', 'chess_char_6_07-siege2.js',
    'chess_char_6_08-reed2.js', 'chess_char_6_09-cello.js', 'chess_char_6_10-nymph.js', 'chess_char_6_11-mlyss.js',
    'chess_char_6_12-rosmon.js', 'chess_char_6_13-angel2.js', 'chess_char_6_14-lumen.js', 'chess_char_6_15-qiubai.js',
    'chess_char_6_16-halo2.js', 'chess_char_6_17-nearl2.js', 'chess_char_6_18-whitw2.js', 'chess_char_6_19-blkkgt.js',
    'chess_char_6_20-agoat2.js'],
].map((group) => Object.freeze(group)));

/**
 * The 补位 stand-in kit files (`ops/standin-<codename>.js`, registry key = the stand-in's charId; a new file is appended).
 * A stand-in without a file fights with the generic kit (content/generic.js) plus its unconditional stat talents
 * (genericTalents) — the eight 预备干员 need no file.
 */
export const STANDIN_KIT_FILES = Object.freeze(['standin-acguad.js', 'standin-sharp2.js', 'standin-acspec.js', 'standin-acmedc.js', 'standin-acfend.js', 'standin-acpion.js', 'standin-acnipe.js', 'standin-accast.js', 'standin-acsupo.js']);

/**
 * The kit files of operators only another season fields (shared/seasons.js: 规程, act3autochess): named and written
 * as a 自选 kit (`ops/op-<codename>.js`, registry key = its charId, every skill under `skills`), found by kitKeyOfChar, not offered
 * as a 自选 pick. A new file is appended; when the season's tables arrive they stay as its chess's kits.
 */
export const SEASON_KIT_FILES = Object.freeze(['op-bison.js', 'op-ju.js', 'op-taraxa.js', 'op-nothin.js', 'op-leto.js', 'op-glassb.js', 'op-turdus.js', 'op-bluep.js', 'op-highmo.js', 'op-hbound.js', 'op-cuttle.js', 'op-kaitou.js', 'op-liesel.js', 'op-pianst.js', 'op-aosta.js', 'op-frncat.js', 'op-christ.js', 'op-brigid.js', 'op-aurora.js', 'op-mitm.js', 'op-robrta.js', 'op-cammou.js', 'op-quercu.js', 'op-fang2.js', 'op-buildr.js', 'op-frostl.js', 'op-varkis.js', 'op-astesi.js', 'op-ctrail.js', 'op-ethan.js', 'op-swllow.js', 'op-halo.js', 'op-greyy2.js', 'op-kichi.js', 'op-meteo.js', 'op-alga.js', 'op-amiya3.js', 'op-jaksel.js', 'op-chnut.js', 'op-sidero.js', 'op-acrbot.js', 'op-caledo.js', 'op-bdhkgt.js']);

/**
 * The 自选 operator kit files (`ops/op-<codename>.js`, registry key = the operator's charId, an owned-6★ pick of
 * data/backups.json; a new file is appended). An operator without a file is not offered as a 自选 pick (KITTED_CHARS).
 */
export const OPERATOR_KIT_FILES = Object.freeze([
  'op-wisdel.js',
  'op-chen3.js',
  'op-ascln.js',
  'op-wang.js',
  'op-oblvns.js', // 丰川祥子: a collab upstream leaves out, one of the owner's picks (shared/local-diy.js)
  'op-kalts2.js',
  'op-clemnt.js',
  'op-aglna2.js',
  'op-phatm2.js',
  'op-tocka.js',
  'op-oxi.js',
  'op-pallas.js',
  'op-helage.js',
  'op-mantra.js',
  'op-ironmn.js',
  'op-haruka.js',
  'op-cgbird.js',
  'op-judge.js',
  'op-logos.js',
  'op-vvana.js',
  'op-demetr.js',
  'op-veen.js',
  'op-headb2.js',
  'op-monstr.js',
  'op-shu.js',
  'op-lmlee.js',
  'op-zumama.js',
  'op-ebnhlz.js',
  'op-jesca2.js',
  'op-bgsnow.js',
  'op-amgoat.js',
  'op-thorns.js',
  'op-irene.js',
  'op-weedy.js',
  'op-cqbw.js',
  'op-heyak.js',
  'op-closur.js',
  'op-dminon.js',
  'op-makoto.js',
  'op-slent2.js', // 淬羽赫默, 赫德雷, 机械师: 规程 chess too (their kits serve both, kitKeyOfChar)
  'op-hodrer.js',
  'op-mcnist.js',
  'op-reed2.js', // 焰影苇草, 新约能天使, 缇缇: 盟约 chess, 规程 picks only (their chess kits, the same builders)
  'op-angel2.js',
  'op-titi.js',
  'op-narant.js',
  'op-gdglow.js',
  'op-necras.js',
  'op-ifrit.js',
]);

/**
 * The 预备干员 whose every skill the generic kit covers exactly (冲锋号令, 攻击力 / 防御力 / 治疗强化, 战术咏唱, 一击即退 —
 * test/content/standin.test.js): fielded with no kit file, as 补位 stand-ins (and as tier-5 自选 prototype picks, none here).
 */
export const GENERIC_KIT_CHARS = Object.freeze(['char_600_cpione', 'char_601_cguard', 'char_602_cdfend', 'char_603_csnipe',
  'char_604_ccast', 'char_605_cmedic', 'char_606_csuppo', 'char_607_cspec']);

/**
 * A kit builder: (bb, chess record, def) → Kit (content/index.js reads the Kit field by field).
 * @typedef {(bb: Record<string, unknown>, chess: Record<string, unknown>, def: Record<string, unknown>) => unknown} KitBuilder
 */

/** @param {string} file @returns {Promise<{ default?: unknown }>} */
async function loadKitFile(file) {
  try {
    return await import(`./ops/${file}`);
  } catch (/** @type {unknown} */ e) {
    console.error(`[content] failed to load kits/ops/${file}: ${e instanceof Error && e.stack ? e.stack.split('\n').slice(0, 3).join(' | ') : e}`);
    return {};
  }
}

const MODULES = await Promise.all(KIT_FILES.map((group) => Promise.all(group.map(loadKitFile))));
const STANDIN_MODULES = await Promise.all(STANDIN_KIT_FILES.map(loadKitFile));
const OPERATOR_MODULES = await Promise.all(OPERATOR_KIT_FILES.map(loadKitFile));
const SEASON_MODULES = await Promise.all(SEASON_KIT_FILES.map(loadKitFile));
/** A kit module's registry (its default export). @param {{ default?: unknown } | null | undefined} m @returns {Readonly<Record<string, KitBuilder>>} */
const registryOf = (m) => (m && m.default && typeof m.default === 'object' ? /** @type {Readonly<Record<string, KitBuilder>>} */ (m.default) : {});

/**
 * The default season's chess (a chess kit's key) → its default skill id: the skill the kit's `skill` spec is written for,
 * whichever season fields the operator (content/index.js selectSkillSpec). Generated by tools/build-data.mjs
 * (writeKitHomeSkills); loaded guarded like a kit file — without it the spec goes to the fielded chess's default skill.
 * @type {Readonly<Record<string, string>>}
 */
export const KIT_HOME_SKILLS = await (async () => {
  try {
    const m = await import('./home-skills.js');
    return Object.freeze(Object.fromEntries(Object.entries(m.default ?? {}).filter(([, v]) => typeof v === 'string')));
  } catch (/** @type {unknown} */ e) {
    console.error(`[content] failed to load kits/home-skills.js: ${e instanceof Error && e.stack ? e.stack.split('\n').slice(0, 3).join(' | ') : e}`);
    return Object.freeze({});
  }
})();

/** The registry of each tier group (index 0 = tier 1): baseChessId → kit builder, in KIT_FILES order. */
export const TIER_KITS = Object.freeze(MODULES.map((group) => Object.assign({}, ...group.map(registryOf))));

/** The 补位 stand-in kits: stand-in charId → kit builder, in STANDIN_KIT_FILES order. */
export const STANDIN_KITS = Object.freeze(Object.assign({}, ...STANDIN_MODULES.map(registryOf)));

/** The 自选 operator kits: owned-6★ charId → kit builder, in OPERATOR_KIT_FILES order. */
export const OPERATOR_KITS = Object.freeze(Object.assign({}, ...OPERATOR_MODULES.map(registryOf)));

/** The kits of the operators only another season fields: charId → kit builder, in SEASON_KIT_FILES order. */
export const SEASON_KITS = Object.freeze(Object.assign({}, ...SEASON_MODULES.map(registryOf)));

/**
 * The merged kit registry: baseChessId → (bb, chess, def) => Kit, tier 1 … tier 6, then the stand-ins' charIds, then
 * the 自选 operators' charIds, then the other season's operators' charIds (SEASON_KITS).
 */
export const KITS = Object.freeze(Object.assign({}, ...TIER_KITS, STANDIN_KITS, OPERATOR_KITS, SEASON_KITS));

/**
 * The chess kits written for a hidden chess of the current season (data/chess.json `isHidden`; test/seasons.test.js
 * keeps the list in step): when an operator has several chess kits and none of another season's tier, the kit of its
 * visible chess is taken.
 */
export const HIDDEN_CHESS_KITS = Object.freeze(['chess_char_1_05_a', 'chess_char_1_11_a', 'chess_char_1_15_a', 'chess_char_1_16_a',
  'chess_char_2_03_a', 'chess_char_2_15_a', 'chess_char_3_07_a', 'chess_char_3_15_a', 'chess_char_4_03_a', 'chess_char_4_05_a',
  'chess_char_4_08_a', 'chess_char_4_15_a', 'chess_char_5_04_a', 'chess_char_5_09_a', 'chess_char_5_16_a', 'chess_char_5_18_a',
  'chess_char_6_10_a']);

/**
 * Character codename (a chess kit file `<chessId>-<codename>.js`) → the registry keys its file registers (`…_a`), with
 * their tiers and whether the chess is hidden.
 * @typedef {{ key: string, tier: number, hidden: boolean }} ChessKitRef
 */
const CHESS_KITS_OF_CODE = (() => {
  /** @type {Map<string, ChessKitRef[]>} */
  const out = new Map();
  KIT_FILES.forEach((group, t) => group.forEach((f, i) => {
    const code = f.replace(/\.js$/, '').split('-')[1];
    for (const key of Object.keys(registryOf(MODULES[t][i]))) {
      const tier = Number(/^chess_char_(\d+)_/.exec(key)?.[1]);
      if (!out.has(code)) out.set(code, []);
      /** @type {ChessKitRef[]} */ (out.get(code)).push({ key, tier, hidden: HIDDEN_CHESS_KITS.includes(key) }); // set above

    }
  }));
  return out;
})();

/** Registry key of a chess kit file (`…_a`) → the codename of the operator it was written for (the file name). */
const CODE_OF_CHESS_KIT = new Map([...CHESS_KITS_OF_CODE].flatMap(([code, list]) => list.map((k) => [k.key, code])));

/**
 * The operator codename a chess kit key was written for (`chess_char_6_11_a` → `mlyss`), or null for a key that is no
 * chess kit file's. Another season reuses chess ids for other operators (规程's `chess_char_6_11_a` is 遥, 125 of the 132
 * shared ids name another operator): content/index.js kitOf takes a chess kit only for its own operator.
 * @param {unknown} key
 * @returns {string | null}
 */
export function chessKitCode(key) {
  return typeof key === 'string' ? CODE_OF_CHESS_KIT.get(key) ?? null : null;
}

/**
 * The kit key of a character for a chess id that has no kit file — another season's chess (shared/seasons.js) of an
 * operator this season fields too: its one chess kit; with several (a tier form each, one of them a hidden chess's),
 * the one of the same tier, else the one of its visible chess (maintainer decision 2026-10-26: the hidden twin carries
 * the same operator data, and the visible chess's kit is the one written for the shop); failing that, its 自选 kit
 * (OPERATOR_KITS: written for every skill under `skills` and reading only the chess record, so it plays a chess as it
 * plays a 自选 piece) or the kit written for that season (SEASON_KITS); null when none [ASSUMED: the same operator plays the same kit across seasons]. No chess of the
 * current season reaches it (every one either has its file or no operator kit at all).
 * @param {string | null | undefined} charId
 * @param {number} [tier]
 * @returns {string | null}
 */
export function kitKeyOfChar(charId, tier) {
  if (typeof charId !== 'string') return null;
  const list = CHESS_KITS_OF_CODE.get(charId.replace(/^char_\d+_/, '')) ?? [];
  if (list.length === 1) return list[0].key;
  const same = list.filter((k) => k.tier === tier);
  if (same.length === 1) return same[0].key;
  const shown = list.filter((k) => !k.hidden);
  if (!same.length && shown.length === 1) return shown[0].key;
  return Object.prototype.hasOwnProperty.call(OPERATOR_KITS, charId) || Object.prototype.hasOwnProperty.call(SEASON_KITS, charId) ? charId : null;
}

/**
 * Every character a 自选 pick may field with a faithful kit: the 预备干员 (GENERIC_KIT_CHARS), the stand-ins with a kit
 * file and the operators of OPERATOR_KIT_FILES whose file loaded. The `kitted` option of shared/diy.js diyPool /
 * validateDiyPicks.
 */
export const KITTED_CHARS = Object.freeze([...new Set([...GENERIC_KIT_CHARS, ...Object.keys(STANDIN_KITS), ...Object.keys(OPERATOR_KITS)])]);
