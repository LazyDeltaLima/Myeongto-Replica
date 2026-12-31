// Spine model pipeline: download skel/atlas/page PNGs, fetch extra atlas pages,
// normalize atlases (size:/pma:), parse skeletons and resolve animation roles.
// Produces the per-model `spine` entries of data/assets.json.
//
// Enemy and token models that no dump carries but the local client has (tools/local-extract/
// extract.py ENEMY_SPINES → public/assets/local/spine/enemy/<id>/, TOKEN_SPINES →
// public/assets/local/spine/token/<id>/; optional and git-ignored) are an overlay, never
// the manifest's `spine`: their metadata lives in the committed
// tools/assets/local-enemy-spines.json / local-token-spines.json (loadLocalSpines),
// refreshed from the extracted files by `fetch-assets --local-spines`
// (findLocalEnemyModels / findLocalTokenModels + localSpineMeta, read only), so
// data/assets.json is the same with or without the extraction (ASSETS.md "Enemy aliases",
// "Token models from the local client").

import { readFile, readdir, writeFile, stat, rename, mkdir, unlink } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { assetUrl, safeName, urlDir } from './sources.mjs';
import { decodePng, kindOf, pngSize } from './formats.mjs';
import { atlasInfo, normalizeAtlas } from './atlas.mjs';
import { parseSkel } from './skel.mjs';
import { resolveRoles } from './anim-roles.mjs';
import { applyAnimOverrides, applyModeAttacks, putEnemyAttackKeys } from './anim-overrides.mjs'; // local patch
import { keyRoles, mixTable, overlayKeyRoles, tokenKeyRoles } from './anim-keys.mjs';
import { loadCharModes } from './skill-mode-sfx.mjs';
import { readdirSync, readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

/** tools/assets/local-attack-timing.json ({} when absent or unreadable): the client's attack abilities per operator mode. */
export function loadAttackTiming(repo) {
  try { return JSON.parse(readFileSync(join(repo, 'tools/assets/local-attack-timing.json'), 'utf8')); } catch { return {}; }
}

/**
 * The enemies' attack clips by their prefab animator's key table (anim-overrides.mjs putEnemyAttackKeys): enemy id →
 * data/enemies.json `attackAnim` { clip, alts?, pick?, combat } (+ `move`: its `moveAnim` { clip, speed }, the walk's key-table speed), the seasons' data/seasons/<id>/enemies.json after it for the enemies the
 * base data lacks ({} when none is readable); `roles`: the clips its prefab's first mode plays for Idle / Move / Die
 * (tools/assets/local-attack-timing.json, the row of the record's `spine` = its prefab key).
 * @param {string} repo the repository root
 * @returns {Record<string, { clip?: string, alts?: string[], pick?: string, combat?: { clip?: string, alts?: string[], pick?: string } | null, move?: { clip: string, speed: number },
 *   roles?: { idle?: string, move?: string, die?: string } }>}
 */
export function loadEnemyAttackClips(repo) {
  const out = {};
  const timing = loadAttackTiming(repo).enemies || {};
  const files = [join(repo, 'data/enemies.json')];
  try {
    for (const s of readdirSync(join(repo, 'data/seasons')).sort()) files.push(join(repo, 'data/seasons', s, 'enemies.json'));
  } catch { /* no seasons */ }
  for (const f of files) {
    let j;
    try { j = JSON.parse(readFileSync(f, 'utf8')); } catch { continue; }
    for (const [id, e] of Object.entries(j?.enemies ?? j ?? {})) {
      const a = e?.attackAnim;
      if (Object.hasOwn(out, id)) continue;
      // (the walk's key-table speed, `moveAnim`, comes with the attack clips — also for an enemy without an attack)
      const mv = e?.moveAnim && typeof e.moveAnim.clip === 'string' ? { move: e.moveAnim } : null;
      const roles = (timing[e?.spine] ?? timing[id])?.roles;
      const rest = { ...mv, ...(roles ? { roles } : null) };
      if (a && typeof a.clip === 'string') out[id] = { clip: a.clip, ...(a.alts ? { alts: a.alts, pick: a.pick } : null), combat: a.combat ?? null, ...rest };
      else if (Object.keys(rest).length) out[id] = rest;
    }
  }
  return out;
}

/**
 * putEnemyAttackKeys over a manifest's `enemies` (mutates it): each enemy's own models — the web one unless it is another
 * enemy's stand-in (`spineAliasOf`), and the local client's (`spineLocal`) — get its key table's attack clips. A model entry
 * is cloned before it changes (the manifest may share one between enemies). Returns the changes as "<id> <model>: …" lines.
 * @param {Record<string, Record<string, unknown>>} enemies data/assets.json `enemies`
 * @param {Record<string, unknown>} clips loadEnemyAttackClips
 * @returns {string[]}
 */
export function overlayEnemyAttackKeys(enemies, clips) {
  const log = [];
  for (const [id, e] of Object.entries(enemies || {})) {
    const rec = clips[id];
    if (!rec || !e) continue;
    for (const which of ['spine', 'spineLocal']) {
      if (!e[which]?.anims || (which === 'spine' && e.spineAliasOf)) continue;
      const copy = { ...e[which], anims: structuredClone(e[which].anims) };
      const done = putEnemyAttackKeys(copy, rec);
      if (done.length) { e[which] = copy; log.push(`${id} ${which}: ${done.join(', ')}`); }
    }
  }
  return log;
}

/**
 * Mark the operators and summons of a manifest (mutates it) whose prefab plays its Born clip at the clip's own speed
 * (`_useRealBornTimeFromAnim`: tools/assets/local-attack-timing.json `realBorn`) → `chars` / `tokens` `realBorn` 1, on the
 * unit and not on a model, as every skin and side of it goes by the one prefab (public/js/render/spine.js bornRate).
 * @param {{ chars?: Record<string, Record<string, unknown>>, tokens?: Record<string, Record<string, unknown>> }} body
 * @param {{ ops?: Record<string, { realBorn?: number }>, tokens?: Record<string, { realBorn?: number }> }} timing loadAttackTiming
 * @returns {string[]} the ids marked
 */
export function overlayRealBorn(body, timing) {
  const out = [];
  for (const [units, rows] of [[body.chars, timing.ops], [body.tokens, timing.tokens]]) {
    for (const [id, u] of Object.entries(units || {})) {
      if (rows?.[id]?.realBorn) { u.realBorn = 1; out.push(id); } else delete u.realBorn;
    }
  }
  return out;
}

/**
 * The clip keys of the operators and the summons (.cache/anim-keys.json `ops` / `tokens`, tools/local-extract/anim_keys.py —
 * client-only, never tracked) and the skin models' own key tables (`skins`: skin key → { owner, keys, mix }), or null when
 * this machine has not extracted them.
 */
export function loadAnimKeys(repo) {
  try {
    const j = JSON.parse(readFileSync(join(repo, '.cache/anim-keys.json'), 'utf8'));
    return j.ops ? { ops: j.ops, tokens: j.tokens || {}, skins: j.skins || {} } : null;
  } catch { return null; }
}
/** The operators and summons of the committed data/assets.json ({ chars, tokens }: id → its entry), empty when unreadable. */
function loadCommitted(repo) {
  try { const j = JSON.parse(readFileSync(join(repo, 'data/assets.json'), 'utf8')); return { chars: j.chars || {}, tokens: j.tokens || {} }; } catch { return { chars: {}, tokens: {} }; }
}

async function fileStat(p) { try { const s = await stat(p); return s.isFile() ? s : null; } catch { return null; } }

/** Where tools/local-extract/extract.py writes enemy Spine models, under public/assets. */
export const LOCAL_ENEMY_SPINE_DIR = 'local/spine/enemy/';
/** Its data/local-assets.json group of an enemy (`spine/enemy/<id>`; the client resolves the file names through it). */
export const localEnemySpineGroup = (id) => `spine/enemy/${id}`;
/** Where tools/local-extract/extract.py writes token (summon) Spine models, under public/assets. */
export const LOCAL_TOKEN_SPINE_DIR = 'local/spine/token/';
/** Its data/local-assets.json group of a token (`spine/token/<id>`). */
export const localTokenSpineGroup = (id) => `spine/token/${id}`;
/** Where tools/local-extract/extract.py writes the equipment Spine models (item_spine_ids), under public/assets. */
export const LOCAL_ITEM_SPINE_DIR = 'local/spine/item/';

/** The other faces of a directional model, each in its own folder below the Front model's (extract.py SPINE_FACES). */
export const SPINE_FACES = /** @type {const} */ (['back', 'down']);

/** @typedef {{ dir: string, skel: string, atlas: string, pngs: string[] }} LocalModelFiles paths relative to the root */

/**
 * Spine models extracted from the local client under `base` (a LOCAL_*_SPINE_DIR): every `<base><id>/` whose id matches
 * `idRe` holding a skeleton, the atlas of the same stem and at least one page PNG, with its other faces (SPINE_FACES).
 * @param {string} root absolute public/assets directory
 * @param {string} base model folder under root, with a trailing slash
 * @param {RegExp} idRe the ids to take
 * @returns {Promise<Record<string, LocalModelFiles & { back?: LocalModelFiles, down?: LocalModelFiles }>>}
 */
async function findLocalModels(root, base, idRe) {
  const out = {};
  let ids = [];
  try { ids = (await readdir(join(root, base), { withFileTypes: true })).filter((d) => d.isDirectory()).map((d) => d.name); } catch { return out; }
  const modelIn = async (/** @type {string} */ dir) => {
    let files = [];
    try { files = (await readdir(join(root, dir))).sort(); } catch { return null; }
    const skel = files.find((f) => f.endsWith('.skel'));
    const stem = skel ? skel.slice(0, -'.skel'.length) : null;
    const pngs = files.filter((f) => f.endsWith('.png'));
    if (!stem || !files.includes(`${stem}.atlas`) || !pngs.length) return null;
    return { dir, skel: dir + skel, atlas: `${dir}${stem}.atlas`, pngs: pngs.map((f) => dir + f) };
  };
  for (const id of ids.sort()) {
    if (!idRe.test(id)) continue;
    const model = await modelIn(`${base}${id}/`);
    if (!model) continue;
    out[id] = model;
    for (const face of SPINE_FACES) {
      const m = await modelIn(`${base}${id}/${face}/`);
      if (m) out[id][face] = m;
    }
  }
  return out;
}

/**
 * Enemy Spine models extracted from the local client (tools/local-extract/extract.py ENEMY_SPINES): every
 * `local/spine/enemy/<enemyId>/` holding a skeleton, the atlas of the same stem and at least one page PNG.
 * @param {string} root absolute public/assets directory
 */
export const findLocalEnemyModels = (root) => findLocalModels(root, LOCAL_ENEMY_SPINE_DIR, /^enemy_\d+_[a-z0-9_]+$/i);
/**
 * Token Spine models extracted from the local client (tools/local-extract/extract.py TOKEN_SPINES — summons, and the
 * trap_* stage token a leader switches on): every `local/spine/token/<tokenId>/` holding a skeleton, the atlas of the same stem and at least one page PNG.
 * @param {string} root absolute public/assets directory
 */
export const findLocalTokenModels = (root) => findLocalModels(root, LOCAL_TOKEN_SPINE_DIR, /^(token|trap)_\d+_[a-z0-9_]+$/i);
/**
 * Equipment Spine models extracted from the local client (tools/local-extract/extract.py item_spine_ids: the trapId of
 * every item of the item tables): every `local/spine/item/<trapId>/` holding a skeleton, its atlas and a page PNG.
 * @param {string} root absolute public/assets directory
 */
export const findLocalItemModels = (root) => findLocalModels(root, LOCAL_ITEM_SPINE_DIR, /^trap_\d+_[a-z0-9_]+$/i);

/**
 * @typedef {{ skel: string, atlas: string, textures: string[], pma: boolean, anims: Record<string, unknown>, animations: Record<string, number>,
 *   events: string[], hits: Record<string, number[]>, bounds: Record<string, number>, back?: unknown, down?: unknown }} LocalSpineMeta file names relative to the model's
 *   data/local-assets.json group (localEnemySpineGroup / localTokenSpineGroup), the rest as a manifest SpineEntry; a
 *   directional token's other faces the same way under `back` / `down`, their files in the group `<group>/<face>`
 */

const clipOf = (loop, via) => (via ? { begin: null, loop, end: null, via } : { begin: null, loop, end: null });
/**
 * Role fixes of local models whose clip names the resolver (tools/assets/anim-roles.mjs, by name) cannot read: model id →
 * roles replacing the resolved ones (the others are kept); localSpineMeta applies them, so the committed metadata carries
 * them. A fix naming a clip the skeleton lacks is dropped and reported.
 * Upstream's other fixes served the summons of 自选 operators this server does not offer (电弧's 戴乌, 酒神's 本能的召唤,
 * 白铁's platforms); the one kept:
 * - 凯尔希·思衡托's 战术锚点 (token_10068_kalts2_mtship): its Start / Idle / Die clips hide its one attachment (the official
 *   battle shows the anchor through other means), so it would be an empty tile; it stays on the 0 s Default pose, the
 *   skeleton's own white anchor mark, and fades out as it goes [ASSUMED] (upstream's fix).
 */
export const LOCAL_SPINE_ROLES = Object.freeze({
  token_10068_kalts2_mtship: {
    idle: 'Default', deploy: 'Default', attack: clipOf('Default', 'idle'), skill: { ...clipOf('Default', 'attack'), index: 0, idle: null },
    die: null,
  },
});

/** The confined clips of 普通囚犯 / 老练囚犯: their grey *3 set (PREFAB_SPINE_ROLES). */
const PRISONER_GREY_3 = Object.freeze({
  idle: 'Idle3', deploy: 'Idle3', attack: clipOf('Attack3'), skill: { ...clipOf('Attack3', 'attack'), index: 0, idle: null },
  die: 'Die3', move: clipOf('Move3'),
});
/**
 * Role fixes of web models (enemies from their official battle prefabs; operators by character id) for skeletons whose clip
 * names mislead the resolver (by name): model id → roles replacing the resolved ones (the others are kept); processModels applies them, so
 * data/assets.json carries them. A fix naming a clip the skeleton lacks is dropped and reported. Source: the prefab's
 * animation table (its Graphic component: anim key → clip) and the clip its Spine starts on, read from the local client's
 * battle/enm_pfb_*.ab (tools/local-extract, UnityPy).
 * - 普通囚犯 / 老练囚犯 (enemy_1116_liprr / _2, 孤岛风云 prisoners): three clip sets whose collar light is red (Idle, Move …),
 *   blinking orange (Idle2 …) and grey (Idle3 …). The prefab maps its keys Idle / Move / Attack / Die to the grey *3 set
 *   and starts on Default3 — mode Default, 【禁锢】 —, the orange *2 set is its mode R (the warning before the last
 *   confined attack) and the red unnumbered set its mode L, 【解放】. The resolver took the unnumbered set, so they came out
 *   of the gate already freed (community report of 2026-10-06). The other prisoners' names already resolve to their grey
 *   set (强壮囚犯's Idle is its grey one; 拳师囚犯 / 重犯 / 传奇重犯 *_grey); every prisoner's later sets are the render/units.js
 *   FORMS 'warning' / 'liberty' the sim switches to (content/enemies/archetypes.js prisoner).
 */
/**
 * 宴 (char_337_utage): her skeleton has one unnumbered skill set, Skill_Start / Skill_Loop / Skill_End — she sits down and
 * rests: S1 分神's pose (停止攻击，防御力提升，每秒恢复生命). Her other skill, index 1 (S2, the 卫戍 default 落地斩·破门, an ATK
 * buff for its first seconds after every deployment), attacks with her ordinary clips. The resolver (by name) gave both
 * indices the unnumbered set, so she knelt through the opening seconds of every battle (the owner's playtest of
 * 2026-10-07). [ASSUMED: by the clips' pose and S1's text; the prefab's skill table was not read]
 */
const UTAGE_S1 = Object.freeze({ begin: 'Skill_Start', loop: 'Skill_Loop', end: 'Skill_End', index: 0, idle: null });
const UTAGE_S2 = Object.freeze({ ...clipOf('Attack', 'attack'), index: 1, idle: null });
export const PREFAB_SPINE_ROLES = Object.freeze({
  enemy_1116_liprr: PRISONER_GREY_3,
  enemy_1116_liprr_2: PRISONER_GREY_3,
  // operators by character id: both the front and the back model
  char_337_utage: { skill: UTAGE_S2, skills: { 0: UTAGE_S1, 1: UTAGE_S2 } },
});

/**
 * `roles` with the fix of LOCAL_SPINE_ROLES / PREFAB_SPINE_ROLES applied: each fixed role whose clips all exist in `durations` replaces the
 * resolved one; `missing` lists the roles left as resolved because a clip is missing.
 * @param {Record<string, unknown>} roles resolveRoles output
 * @param {Record<string, unknown>|undefined} fix
 * @param {Record<string, number>} durations the skeleton's clips
 * @returns {{ roles: Record<string, unknown>, missing: string[] }}
 */
export function applyRoleFix(roles, fix, durations) {
  if (!fix) return { roles, missing: [] };
  const out = { ...roles };
  const missing = [];
  const has = (n) => n == null || Object.hasOwn(durations || {}, n);
  for (const [role, v] of Object.entries(fix)) {
    const names = typeof v === 'string' ? [v] : v && typeof v === 'object' ? [v.begin, v.loop, v.end, v.idle] : [null];
    if (names.every(has)) out[role] = v;
    else missing.push(role);
  }
  return { roles: out, missing };
}

/**
 * Spine metadata of extracted models (findLocalEnemyModels / findLocalTokenModels), parsed like processModels does — but
 * read only: the atlas is sized / pma-normalized in memory (extract.py already writes it so), nothing on disk changes.
 * Roles are resolved for skill index 0, like the web enemy and token models, then LOCAL_SPINE_ROLES applied.
 * @param {string} root absolute public/assets directory
 * @param {Record<string, LocalModelFiles & { back?: LocalModelFiles, down?: LocalModelFiles }>} found
 * @param {ReturnType<typeof loadAnimKeys>} [animKeys] the summons' prefab keys: their modes' clip sets, as a web model's (modelAnims)
 * @returns {Promise<{ meta: Record<string, LocalSpineMeta>, problems: string[] }>}
 */
export async function localSpineMeta(root, found, animKeys = null) {
  const meta = {};
  const problems = [];
  const base = (rel) => rel.slice(rel.lastIndexOf('/') + 1);
  const metaOf = async (/** @type {string} */ id, /** @type {string} */ what, /** @type {LocalModelFiles} */ m) => {
    const text = await readFile(join(root, m.atlas), 'utf8');
    const sizes = new Map();
    for (const page of atlasInfo(text).pages) {
      const sz = pngSize(await readFile(join(root, m.dir + page)));
      if (!sz) throw new Error(`invalid page ${page}`);
      sizes.set(page, sz);
    }
    const norm = normalizeAtlas(text, { pageSize: (p) => sizes.get(p) || null, pma: true });
    if (norm.missingSize.length) throw new Error(`cannot size pages ${norm.missingSize.join(',')}`);
    const info = atlasInfo(norm.text);
    if (!info.pages.length) throw new Error('atlas without pages');
    const sk = parseSkel(await readFile(join(root, m.skel)), info.regions);
    if (!sk.animations.length) throw new Error('skeleton has no animations');
    if (sk.missingRegions?.length) problems.push(`${what}: ${sk.missingRegions.length} attachment(s) not in atlas (e.g. ${sk.missingRegions[0]})`);
    const guess = resolveRoles(sk.animations, { skillIndices: [0], durations: sk.durations });
    if (animKeys?.tokens[id]) overlayTokenRoles(guess, tokenKeyRoles(animKeys.tokens[id], sk.durations));
    const fixed = applyRoleFix(guess, LOCAL_SPINE_ROLES[id], sk.durations);
    if (fixed.missing.length) problems.push(`${what}: role fix not applied (clip missing) for ${fixed.missing.join(', ')}`);
    return {
      skel: base(m.skel), atlas: base(m.atlas), textures: info.pages, pma: true,
      anims: fixed.roles,
      animations: sk.durations, events: sk.events, hits: sk.hits, bounds: sk.bounds,
    };
  };
  for (const id of Object.keys(found || {}).sort()) {
    try {
      const entry = await metaOf(id, id, found[id]);
      for (const face of SPINE_FACES) if (found[id][face]) entry[face] = await metaOf(id, `${id} ${face}`, found[id][face]);
      meta[id] = entry;
    } catch (e) {
      problems.push(`${id}: ${e.message}`);
    }
  }
  return { meta, problems };
}
/**
 * A summon's roles with its prefab keys' (tokenKeyRoles) over them, when its prefab has modes of their own clips: its Default
 * mode's clip set and `tmodes`, the others' (render/units.js setTokenMode). The name guess's `skill` clips that are a mode's
 * channel go: that mode's attack plays them when it is cast, not the skill as it starts and ends (悲叹的仆役's 怨火缠身). `wait`:
 * the mode a fallen rally point waits in (render/units.js waitForms). `downMode` and the `down` clips of its attack and skill:
 * what it plays when it faces down (docs/rules/render.md 「소환물의 뒷모습·아랫모습」).
 * @param {Record<string, unknown>} anims @param {ReturnType<typeof tokenKeyRoles>} tk
 */
function overlayTokenRoles(anims, tk) {
  if (tk) anims.die = tk.base.die;   // (every summon's; '': no clip — docs/rules/render.md 「소환물의 쓰러짐」)
  if (tk?.wait) anims.wait = tk.wait;
  if (tk?.skillDown && anims.skill) anims.skill.down = tk.skillDown;
  if (tk?.base.attack?.down && anims.attack) anims.attack.down = tk.base.attack.down;
  if (!tk?.tmodes) return;
  if (tk.downMode) anims.downMode = tk.downMode;
  for (const [role, v] of Object.entries(tk.base)) if (v) anims[role] = v;
  anims.tmodes = tk.tmodes;
  if (anims.skill && Object.values(tk.tmodes).some((m) => m.roles.channel?.loop === anims.skill.loop)) anims.skill = null;
}

/** The enemy models' name for localSpineMeta (one parse for every local model). */
export const localEnemySpineMeta = localSpineMeta;

/** Committed metadata of the local-client enemy models: tools/assets/local-enemy-spines.json. */
export const LOCAL_ENEMY_SPINES_FILE = 'tools/assets/local-enemy-spines.json';
/** Committed metadata of the local-client token models: tools/assets/local-token-spines.json. */
export const LOCAL_TOKEN_SPINES_FILE = 'tools/assets/local-token-spines.json';
/** Committed metadata of the local-client equipment models: tools/assets/local-item-spines.json. */
export const LOCAL_ITEM_SPINES_FILE = 'tools/assets/local-item-spines.json';

/**
 * The `models` of a committed local-model metadata file (LOCAL_ENEMY_SPINES_FILE / LOCAL_TOKEN_SPINES_FILE: id →
 * LocalSpineMeta); {} when the file is missing or bad.
 * @param {string} path absolute path of the file
 * @returns {Promise<Record<string, LocalSpineMeta>>}
 */
export async function loadLocalSpines(path) {
  try {
    const j = JSON.parse(await readFile(path, 'utf8'));
    return j && typeof j.models === 'object' && j.models && !Array.isArray(j.models) ? j.models : {};
  } catch { return {}; }
}
/** loadLocalSpines of tools/assets/local-enemy-spines.json (the enemies' name for it). */
export const loadLocalEnemySpines = loadLocalSpines;

/**
 * @typedef {{ skel: string, atlas: string, textures: string[], pma: boolean, anims: Record<string, unknown>,
 *   animations: Record<string, number>, events: string[], hits: Record<string, number[]>, bounds: Record<string, number> }} SpineEntry
 */

/** premultipliedPage: the largest share of the transparent texels that may carry colour, and of the soft-edge ones
 *  whose colour may exceed their alpha (measured on the 295 operator pages: premultiplied ≤ 0.5 % and ≤ 5.5 % —
 *  能天使's glow —, straight ≥ 9.8 % bled). */
const PMA_BLEED_MAX = 0.02, PMA_OVER_MAX = 0.1;

/**
 * Whether an operator or token page (decoded RGBA) is premultiplied (pure). The web models carry no `pma` line, and
 * their pages are of two kinds (docs/rules/render.md 「오퍼레이터 Spine 페이지의 알파」): the client's Spine shader multiplies RGB
 * by A only on its `_UseBleed` pages — straight, their colour bled into the transparent texels — and draws the rest
 * (the `[alpha]` split pages, merged into RGBA by the web source) as they are: premultiplied, black where A is 0 and RGB ≤ A at the
 * soft edges. Read as straight, such a page is multiplied once more on upload and every soft edge darkens (铃兰's and
 * 史尔特尔's eye patches drew a dark ring over the white of the eye).
 * @param {{ rgba: Uint8Array }} img
 * @returns {boolean}
 */
export function premultipliedPage({ rgba }) {
  let clear = 0, bled = 0, soft = 0, over = 0;
  for (let o = 0; o < rgba.length; o += 4) {
    const a = rgba[o + 3], m = Math.max(rgba[o], rgba[o + 1], rgba[o + 2]);
    if (a === 0) { clear++; if (m > 8) bled++; }
    else if (a > 8 && a < 247) { soft++; if (m > a + 12) over++; }
  }
  return bled <= clear * PMA_BLEED_MAX && over <= soft * PMA_OVER_MAX;
}

/**
 * Every clip name a role tree names (strings anywhere in it but its `via` / `pick` words, a facing clip's `by` and the ability
 * names of `clipless`; a '' role names none).
 */
export function namesAll(o, out = []) {
  if (typeof o === 'string') { if (o) out.push(o); }
  else if (Array.isArray(o)) for (const v of o) namesAll(v, out);
  else if (o && typeof o === 'object') for (const [k, v] of Object.entries(o)) if (k !== 'via' && k !== 'pick' && k !== 'by' && k !== 'clipless') namesAll(v, out);
  return out;
}

/**
 * The render roles (`anims`) of one parsed skeleton: the guess by name (anim-roles.mjs) with PREFAB_SPINE_ROLES, the client's
 * clip keys over it (an operator: overlayKeyRoles of keyRoles; a summon: tokenKeyRoles' modes), then the hand tables
 * (anim-overrides.mjs) and the mode attacks. The one path of a default model (processModels) and a skin model
 * (tools/fetch-skin-models.mjs): a skin passes its own key table (`skin`, .cache/anim-keys.json `skins[key]`), which
 * replaces the owner's default one — 15 skins key their clips otherwise (docs/rules/render.md 「스킨 렌더 게이트」).
 * @param {string} key the model key: `op:<charId>:front|back`, `token:<id>`, `enemy:<id>` (a skin: its owner's)
 * @param {{ animations: string[], durations: Record<string, number>, hits?: Record<string, number[]> }} sk parseSkel output
 * @param {{ skillIndices?: number[], animKeys: ReturnType<typeof loadAnimKeys>, timing: unknown, charModes: Record<string, { modes?: string[], skillEnd?: (number | null)[], [key: string]: unknown }>,
 *   skin?: { keys?: Record<string, string>, mix?: unknown[], speed?: Record<string, number> } | null, problems?: string[] }} o
 */
export function modelAnims(key, sk, { skillIndices, animKeys, timing, charModes, skin = null, problems = [] }) {
  key = String(key);
  const id = key.startsWith('enemy:') ? key.slice('enemy:'.length) : key.startsWith('op:') ? key.split(':')[1] : null; // op:<char>:front|back
  const op = key.startsWith('op:') ? id : null;
  const tok = key.startsWith('token:') ? key.slice('token:'.length) : null;
  const fixed = applyRoleFix(resolveRoles(sk.animations, { skillIndices, durations: sk.durations }), id ? PREFAB_SPINE_ROLES[id] : undefined, sk.durations);
  if (fixed.missing.length) problems.push(`${key}: role fix not applied (clip missing) for ${fixed.missing.join(', ')}`);
  const anims = fixed.roles;
  const withSkin = (rec) => (skin ? { ...rec, skin } : rec);
  if (op && animKeys?.ops[op]) overlayKeyRoles(anims, keyRoles(withSkin(animKeys.ops[op]), sk.durations, charModes?.[op] ?? null), op);
  // a summon's modes (缪尔赛思's 流形: its Default mode rests in Idle_1, its copies draw the Melee / Range clip sets —
  // render/units.js tokenForm)
  const tk = tok && animKeys?.tokens[tok] ? tokenKeyRoles(withSkin(animKeys.tokens[tok]), sk.durations) : null;
  overlayTokenRoles(anims, tk);
  applyAnimOverrides(key, anims, sk.animations); // local patch: skill clip fixes (tools/assets/anim-overrides.mjs); clips the skeleton lacks are dropped
  applyModeAttacks(key, anims, timing, charModes); // how each skill's mode attacks (stance / plain attack clip)
  // the skin's mix clips into its attack clips, which a swing the sim opens on one plays first (render/spine.js swing `from`)
  const mix = op && animKeys?.ops[op] ? mixTable(withSkin(animKeys.ops[op]).skin?.mix, sk.durations, sk.hits) : null;
  if (mix) anims.mix = mix;
  return anims;
}

/**
 * Run the whole Spine pipeline for every planned model.
 * @param {Map<string, Record<string, unknown>>} models plan.models
 * @param {object} o
 * @param {string} o.root absolute public/assets directory
 * @param {import('./downloader.mjs').Downloader} o.dl
 * @param {string} o.cachePath parse cache JSON path
 * @param {boolean} [o.download] false = only post-process what is on disk
 * @param {(rel: string) => boolean} [o.writable] whether a file on disk may be rewritten (normalized atlas) or deleted
 *   (corrupt skeleton); fetch-assets --add-only allows only the files this run downloaded
 * @param {(m:string)=>void} [o.log]
 * @returns {Promise<{ entries: Map<string, SpineEntry>, problems: string[] }>}
 */
export async function processModels(models, { root, dl, cachePath, download = true, writable = () => true, log = console.log }) {
  const problems = [];
  const list = [...models.values()];
  const repo = fileURLToPath(new URL('../..', import.meta.url));
  const timing = loadAttackTiming(repo), charModes = loadCharModes(repo);
  // operator roles come from the client's clip keys; without them (no local client: a cloud session, a contributor) the
  // roles of the committed manifest stay as they are, so the rebuilt data/assets.json is the same bytes (maintainer
  // decision 2026-10-23, docs/rules/render.md 「Spine 클립 커버리지」 J)
  const animKeys = loadAnimKeys(repo);
  const committed = animKeys ? { chars: {}, tokens: {} } : loadCommitted(repo);
  let kept = 0;
  if (!animKeys) log('[spine] no .cache/anim-keys.json: operator roles kept from the committed data/assets.json');
  if (download) {
    const jobs = [];
    for (const m of list) jobs.push(m.skel, m.atlas, ...m.pngs);
    await dl.run(jobs, 'spine');
    // Atlases may reference more pages than the index lists.
    const extra = [];
    for (const m of list) {
      const text = await readFile(join(root, m.atlas.rel), 'utf8').catch(() => null);
      if (!text) continue;
      for (const page of atlasInfo(text).pages) {
        const rel = m.dir + safeName(page);
        if (!m.pngs.some((p) => p.rel === rel)) {
          // Same folder as the atlas actually came from (ledger), then the planned folders.
          const got = dl.ledger.files[m.atlas.rel]?.url;
          const dirs = [...new Set([got ? urlDir(got) : null, m.baseUrl, ...m.atlas.urls.map(urlDir)].filter(Boolean))];
          const a = { rel, urls: dirs.map((d) => d + encodeURIComponent(page)), kind: kindOf(page) };
          m.pngs.push(a);
          extra.push(a);
        }
      }
    }
    if (extra.length) await dl.run(extra, 'spine pages');
  }

  let cache = {};
  try { cache = JSON.parse(await readFile(cachePath, 'utf8')) || {}; } catch { cache = {}; }
  const nextCache = {};
  const entries = new Map();
  let parsed = 0; let cached = 0;
  let ledgerDirty = false;
  const t0 = Date.now();
  for (const m of list) {
    const skelAbs = join(root, m.skel.rel);
    const atlasAbs = join(root, m.atlas.rel);
    const skelSt = await fileStat(skelAbs);
    const atlasText = await readFile(atlasAbs, 'utf8').catch(() => null);
    if (!skelSt || !atlasText) { problems.push(`${m.key}: missing ${!skelSt ? 'skel' : 'atlas'}`); continue; }
    // Normalize the atlas against the real page sizes.
    const info0 = atlasInfo(atlasText);
    const sizes = new Map();
    const pagePma = new Map(); // a model planned straight (the web operators and tokens): which of its pages are premultiplied
    let pagesOk = info0.pages.length > 0;
    for (const page of info0.pages) {
      const buf = await readFile(join(root, m.dir + safeName(page))).catch(() => null);
      const sz = buf ? pngSize(buf) : null;
      if (!sz) { pagesOk = false; problems.push(`${m.key}: missing/invalid page ${page}`); continue; }
      sizes.set(page, sz);
      if (m.pma) continue;
      try { pagePma.set(page, premultipliedPage(decodePng(buf))); } catch (e) { problems.push(`${m.key}: page ${page} not decoded (${e.message}), read as straight`); }
    }
    if (!pagesOk) continue;
    const norm = normalizeAtlas(atlasText, { pageSize: (p) => sizes.get(p) || null, pma: m.pma || ((p) => pagePma.get(p) === true), renamePage: (p) => safeName(p) });
    if (norm.missingSize.length) { problems.push(`${m.key}: cannot size pages ${norm.missingSize.join(',')}`); continue; }
    if (norm.changed) {
      if (!writable(m.atlas.rel)) { problems.push(`${m.key}: atlas needs normalizing, left as it is (an existing file)`); continue; }
      await writeFile(atlasAbs + '.tmp', norm.text);
      await rename(atlasAbs + '.tmp', atlasAbs);
    }
    const atlasSt = await fileStat(atlasAbs);
    const info = atlasInfo(norm.text);
    // Parse the skeleton (cached by file size + mtime).
    const ck = `${m.skel.rel}|${skelSt.size}|${Math.floor(skelSt.mtimeMs)}|${atlasSt?.size}|${Math.floor(atlasSt?.mtimeMs ?? 0)}`;
    let sk = cache[m.skel.rel]?.key === ck ? cache[m.skel.rel].info : null;
    if (sk) cached++;
    else {
      try {
        sk = parseSkel(await readFile(skelAbs), info.regions);
        parsed++;
      } catch (e) {
        // A corrupt skeleton would otherwise be kept forever (its size matches the ledger):
        // delete it and forget it so the next online run downloads it again.
        if (!writable(m.skel.rel)) { problems.push(`${m.key}: skel parse failed (${e.message}); an existing file, left as it is`); continue; }
        problems.push(`${m.key}: skel parse failed (${e.message}); deleted, re-run to re-download`);
        try { await unlink(skelAbs); } catch { /* ignore */ }
        if (dl?.ledger?.files) delete dl.ledger.files[m.skel.rel];
        ledgerDirty = true;
        continue;
      }
    }
    nextCache[m.skel.rel] = { key: ck, info: sk };
    if (sk.missingRegions?.length) problems.push(`${m.key}: ${sk.missingRegions.length} attachment(s) not in atlas (e.g. ${sk.missingRegions[0]})`);
    if (!sk.animations.length) { problems.push(`${m.key}: skeleton has no animations`); continue; }
    const key = String(m.key);
    const op = key.startsWith('op:') ? key.split(':')[1] : null; // op:<char>:front|back
    // a summon, whose roles came from its prefab keys (`die`, `tmodes`, `wait`): kept the same way without the keys
    const tok = key.startsWith('token:') ? key.slice('token:'.length) : null;
    const prevTok = tok && !animKeys ? committed.tokens[tok]?.spine?.anims : null;
    const prev = op && !animKeys ? committed.chars[op]?.spine?.[key.split(':')[2]]?.anims : prevTok;
    let anims;
    if (prev && namesAll(prev).every((n) => Object.hasOwn(sk.durations || {}, n))) {
      anims = structuredClone(prev);
      kept++;
    } else {
      anims = modelAnims(m.key, sk, { skillIndices: m.skillIndices, animKeys, timing, charModes, problems });
    }
    entries.set(m.key, {
      skel: assetUrl(m.skel.rel),
      atlas: assetUrl(m.atlas.rel),
      textures: info.pages.map((p) => assetUrl(m.dir + p)),
      pma: info.hasPma,
      anims,
      animations: sk.durations,
      events: sk.events,
      hits: sk.hits,
      bounds: sk.bounds,
    });
    if (Date.now() - t0 > 0 && (parsed + cached) % 100 === 0) log(`[spine] processed ${parsed + cached}/${list.length}`);
  }
  await mkdir(dirname(cachePath), { recursive: true });
  await writeFile(cachePath, JSON.stringify(nextCache));
  if (ledgerDirty && dl?.saveLedger) { try { await dl.saveLedger(); } catch { /* next run re-validates */ } }
  log(`[spine] models ok=${entries.size}/${list.length} (parsed ${parsed}, cached ${cached})${kept ? `, ${kept} operator roles kept` : ''}`);
  return { entries, problems };
}
