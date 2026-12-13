// server/sim/content/kits/index.js — the operator kit registry (DESIGN §7, docs/SIM.md §7.2): charId →
// (bb, chess, def) => Kit. One kit per operator, one file per kit in ops/ (README.md: what a kit file holds, naming,
// registration, tests). An operator's talents, skill logic and module effects do not depend on the season (maintainer
// decision 2026-12-02): the kit is keyed by the operator's charId and serves every season's chess of that operator and
// its 自选 form alike; which operators are offered as 自选 picks is shared/local-diy.js's, which chess a season fields is
// its data's. content/index.js kitOf finds a chess's kit by its body: its character template (`tmplId`), else its charId.
//
// KIT_FILES lists every operator kit file `ops/op-<codename>.js` (codename = the charId without `char_<n>_`: `op-wang.js`
// = 望, char_2027_wang), each registering exactly that charId and writing every skill under `skills`. A new file is
// appended to its group. The order is the registry's key order, which the golden corpus's 自选 battles follow.
// Each file is loaded with a guarded dynamic import, so this runs unchanged in the browser (/sim/, no Node-only
// module, no directory listing): a file that fails to load (syntax error, throwing top-level code, missing file) is
// logged and skipped — its operator falls back to the generic kit — instead of breaking the server or the page.
//
// 补位 stand-in kits (DATA.md §18): STANDIN_KIT_FILES lists `ops/standin-<codename>.js`, one per stand-in character
// (`standin-acguad.js` = Sharp, char_609_acguad); each registers exactly one key, that charId. A stand-in keeps the ids
// of the chess it replaces and is found by its own charId (content/index.js kitOf). STANDIN_KITS is merged into KITS
// after the operator kits.
// KITTED_CHARS = every character with a faithful kit; an operator outside it is not offered as a 自选 pick
// (shared/diy.js diyPool / validateDiyPicks `kitted`).

export const KIT_FILES = Object.freeze([
  // the operators of the default season's chess (盟约), in the order of their former tier groups
  'op-inside.js', 'op-yak.js', 'op-leizi.js', 'op-udflow.js', 'op-vigna.js', 'op-vendla.js', 'op-prove.js',
  'op-texas.js', 'op-caper.js', 'op-sunbr.js', 'op-skgoat.js', 'op-estell.js', 'op-podego.js', 'op-greyy.js',
  'op-indigo.js', 'op-utage.js', 'op-wildmn.js', 'op-liskam.js', 'op-excu.js', 'op-silent.js', 'op-slchan.js',
  'op-grabds.js', 'op-harold.js', 'op-papyrs.js', 'op-ghost.js', 'op-bubble.js', 'op-humus.js', 'op-rockr.js',
  'op-kazema.js', 'op-gravel.js', 'op-tippi.js', 'op-flower.js', 'op-akkord.js', 'op-whitew.js', 'op-branch.js',
  'op-ashlok.js', 'op-tinman.js', 'op-angel.js', 'op-ayer.js', 'op-swire.js', 'op-swire2.js', 'op-skadi.js',
  'op-philae.js', 'op-forcer.js', 'op-mint.js', 'op-haini.js', 'op-pinecn.js', 'op-snhunt.js', 'op-blemsh.js',
  'op-malist.js', 'op-slbell.js', 'op-vodfox.js', 'op-snakek.js', 'op-shotst.js', 'op-vulpis.js', 'op-vigil.js',
  'op-kjera.js', 'op-archet.js', 'op-rmixer.js', 'op-mostma.js', 'op-ines.js', 'op-beewax.js', 'op-kroos2.js',
  'op-bpipe.js', 'op-rosesa.js', 'op-mizuki.js', 'op-aroma.js', 'op-cathy.js', 'op-glady.js', 'op-gnosis.js',
  'op-lionhd.js', 'op-texas2.js', 'op-hsguma.js', 'op-mudrok.js', 'op-flamtl.js', 'op-fartth.js', 'op-plosis.js',
  'op-svrash.js', 'op-gvial2.js', 'op-billro.js', 'op-cetsyr.js', 'op-bldsk.js', 'op-excu2.js', 'op-blaze2.js',
  'op-ulpia.js', 'op-etlchi.js', 'op-surtr.js', 'op-horn.js', 'op-lisa.js', 'op-demkni.js', 'op-dusk.js',
  'op-ghost2.js', 'op-svash2.js', 'op-thorn2.js', 'op-f12yin.js', 'op-mlynar.js', 'op-aglina.js', 'op-sntlla.js',
  'op-nymph.js', 'op-reckpr.js', 'op-pithst.js', 'op-lemuen.js', 'op-sbell2.js', 'op-yu.js', 'op-skadi2.js',
  'op-pasngr.js', 'op-pepe.js', 'op-siege2.js', 'op-cello.js', 'op-mlyss.js', 'op-rosmon.js', 'op-lumen.js',
  'op-qiubai.js', 'op-halo2.js', 'op-nearl2.js', 'op-whitw2.js', 'op-blkkgt.js', 'op-agoat2.js',
  // the 自选 picks (shared/local-diy.js LOCAL_DIY_PICKS), in the order the golden corpus plays them (tools/golden.mjs diyConfigs)
  'op-wisdel.js', 'op-chen3.js', 'op-ascln.js', 'op-wang.js', 'op-oblvns.js', 'op-kalts2.js', 'op-clemnt.js',
  'op-aglna2.js', 'op-phatm2.js', 'op-tocka.js', 'op-oxi.js', 'op-pallas.js', 'op-helage.js', 'op-mantra.js',
  'op-ironmn.js', 'op-haruka.js', 'op-cgbird.js', 'op-judge.js', 'op-logos.js', 'op-vvana.js', 'op-demetr.js',
  'op-veen.js', 'op-headb2.js', 'op-monstr.js', 'op-shu.js', 'op-lmlee.js', 'op-zumama.js', 'op-ebnhlz.js',
  'op-jesca2.js', 'op-bgsnow.js', 'op-amgoat.js', 'op-thorns.js', 'op-irene.js', 'op-weedy.js', 'op-cqbw.js',
  'op-heyak.js', 'op-closur.js', 'op-dminon.js', 'op-makoto.js', 'op-slent2.js', 'op-hodrer.js', 'op-mcnist.js',
  'op-reed2.js', 'op-angel2.js', 'op-titi.js', 'op-narant.js', 'op-gdglow.js', 'op-necras.js', 'op-ifrit.js',
  'op-morphs.js', 'op-leizi2.js', 'op-lessng.js', 'op-zuole.js',
  // operators only another season fields (规程, act3autochess)
  'op-bison.js', 'op-ju.js', 'op-taraxa.js', 'op-nothin.js', 'op-leto.js', 'op-glassb.js', 'op-turdus.js',
  'op-bluep.js', 'op-highmo.js', 'op-hbound.js', 'op-cuttle.js', 'op-kaitou.js', 'op-liesel.js', 'op-pianst.js',
  'op-aosta.js', 'op-frncat.js', 'op-christ.js', 'op-brigid.js', 'op-aurora.js', 'op-mitm.js', 'op-robrta.js',
  'op-cammou.js', 'op-quercu.js', 'op-fang2.js', 'op-buildr.js', 'op-frostl.js', 'op-varkis.js', 'op-astesi.js',
  'op-ctrail.js', 'op-ethan.js', 'op-swllow.js', 'op-halo.js', 'op-greyy2.js', 'op-kichi.js', 'op-meteo.js',
  'op-alga.js', 'op-amiya3.js', 'op-jaksel.js', 'op-chnut.js', 'op-sidero.js', 'op-acrbot.js', 'op-caledo.js',
  'op-bdhkgt.js',
]);

/**
 * The 补位 stand-in kit files (`ops/standin-<codename>.js`, registry key = the stand-in's charId; a new file is appended).
 * A stand-in without a file fights with the generic kit (content/generic.js) plus its unconditional stat talents
 * (genericTalents) — the eight 预备干员 need no file.
 */
export const STANDIN_KIT_FILES = Object.freeze(['standin-acguad.js', 'standin-sharp2.js', 'standin-acspec.js', 'standin-acmedc.js', 'standin-acfend.js', 'standin-acpion.js', 'standin-acnipe.js', 'standin-accast.js', 'standin-acsupo.js']);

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

const MODULES = await Promise.all(KIT_FILES.map(loadKitFile));
const STANDIN_MODULES = await Promise.all(STANDIN_KIT_FILES.map(loadKitFile));
/** A kit module's registry (its default export). @param {{ default?: unknown } | null | undefined} m @returns {Readonly<Record<string, KitBuilder>>} */
const registryOf = (m) => (m && m.default && typeof m.default === 'object' ? /** @type {Readonly<Record<string, KitBuilder>>} */ (m.default) : {});

/** The 补位 stand-in kits: stand-in charId → kit builder, in STANDIN_KIT_FILES order. */
export const STANDIN_KITS = Object.freeze(Object.assign({}, ...STANDIN_MODULES.map(registryOf)));

/** The merged kit registry: charId → (bb, chess, def) => Kit, the operators in KIT_FILES order, then the stand-ins. */
export const KITS = Object.freeze(Object.assign({}, ...MODULES.map(registryOf), STANDIN_KITS));

/**
 * Every character a 自选 pick may field with a faithful kit: the 预备干员 (GENERIC_KIT_CHARS) and every character whose
 * kit file loaded. The `kitted` option of shared/diy.js diyPool / validateDiyPicks (the picks themselves are the data's,
 * shared/local-diy.js).
 */
export const KITTED_CHARS = Object.freeze([...new Set([...GENERIC_KIT_CHARS, ...Object.keys(KITS)])]);
