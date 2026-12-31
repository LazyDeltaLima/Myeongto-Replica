# ARCHITECTURE.md — a map of the code

For a newcomer who wants to find their way before changing something. This file only maps the code. The contracts are
in the design document — [DESIGN.md](DESIGN.md) is its index, the current rules are in `docs/design/` (§5 the battle
engine: [design/engine.md](design/engine.md); §6 the match: [design/match.md](design/match.md); §8 the protocol and §14
client-side combat: [design/network.md](design/network.md); §9 rendering: [design/client.md](design/client.md)), the
per-release revisions and their evidence in `docs/history/`;
the details in [SIM.md](SIM.md) (battle engine, hooks, SkillSpec), [META.md](META.md) (match engine, prep-phase
effects), [DATA.md](DATA.md) (generated data), [ASSETS.md](ASSETS.md) (art and audio) and [I18N.md](I18N.md)
(languages). How to set up, test and send a change: [CONTRIBUTING.md](../CONTRIBUTING.md).

## 1. What runs where

```
 browser (public/)                               one Node process (server/index.js, Node ≥ 22)
 ┌──────────────────────────────────────┐        ┌─────────────────────────────────────────────────────┐
 │ screens/, ui/   Preact + htm         │─ HTTP ▶│ server/http/  static files: / /data/ /shared/       │
 │ render/         PixiJS, pixi-spine,  │        │               /sim/ /media/, GET /healthz           │
 │                 three.js             │        │                                                     │
 │ battle/runner.js  runs the sim       │◀ /sim/ │ server/sim/   the deterministic battle sim          │
 │ net.js           the socket          │◀ /ws ▶ │ server/net.js → lobby.js → match/Match.js           │
 │                                      │        │                 (rooms)    (rounds, economy, views) │
 └──────────────────────────────────────┘        └─────────────────────────────────────────────────────┘
```

- **The server** is one Node process: plain `node:http` plus `ws`, no framework (`server/index.js` wires
  `server/http/`). It serves the static client, the generated data and the sim's source files, and runs every room and
  match in memory — rounds, shop, economy, bots, validation. Nothing is written to disk.
- **The browser** loads native ES modules with no bundler and no build step; the libraries are vendored into
  `public/vendor/` by `tools/vendor.mjs` on `npm install`. index.html names its modules and stylesheets under the build
  tag (`/b/<tag>/r/js/main.js`, `server/http/buildTag.js` BUILD_PREFIX), so a page loads one build's files and caches
  them as immutable until the next deploy; under `node --watch` (`npm run dev`) the plain URLs are used.
- **The battle simulation** (`server/sim/`) is pure ESM without any Node API, served read-only at `/sim/`. Both sides
  run it from the same JSON battle description (`server/sim/spec.js`, the BattleSpec): each player's browser simulates
  its own battle (`public/js/battle/runner.js`) and reports progress and the result; the server checks the result
  against the spec (`server/match/clientResult.js` `validateClientResult`), runs the battles no connected human owns (bots, a
  dropped player, an authority that missed its deadline) and can re-simulate results (`SP_VERIFY`). `SP_COMBAT=server`
  is the older mode in which the server runs every battle and streams snapshots. DESIGN §14.
- **Determinism** is what makes this work: fixed 1/30 s ticks, a seeded PRNG (`server/sim/rng.js`), no wall clock,
  no `Math.random` and only correctly rounded arithmetic in the sim, so the same spec and data give the same battle on
  every machine, bit for bit. ECMA-262 leaves `Math.hypot`, `sin`, `cos`, `atan2`, `pow` (and `**`) implementation-
  approximated and the engines differ in their last bits (V8, SpiderMonkey and JavaScriptCore each compute `hypot`
  differently; Chrome's and Node's `sin` differ), so the sim takes them from `server/sim/detmath.js`, built only from
  + − × ÷ and `Math.sqrt`; ESLint and `test/sim/detmath.test.js` refuse the Math ones in `server/sim/`. The golden
  results (§5) rely on it.

## 2. The WebSocket protocol

`shared/protocol.js` is normative: `C2S` holds one validator per client message and `S2C` lists the server messages.
Every frame is JSON text, `{ t, rid?, …fields }`.

| direction | messages | handled in |
|---|---|---|
| client → server | `hello` (name, reconnect token) → `welcome`; `ping` → `pong` | `server/net.js` |
| | `room.*`: create, join, ready, difficulty, AI seats, kick, start, the 干员调配 loadout, 干员持有 ownership, 自选编队 picks, spectating | `server/lobby.js` |
| | `g.*`: match intents — buy, refresh, freeze, level up, sell, move, equip, Arts, rewards, 机变 choices, ready, emotes, watching, pause … | `server/match/match/intents.js` → `server/match/player/` |
| | `b.progress`, `b.result`: the battle reports of the authoritative browser | `server/match/match/reports.js` |
| server → client | `room.state`, `room.closed` | `server/lobby.js` |
| | `m.public` (what every player sees), `m.private` (one player's shop, hand, funds …), `m.field`, `m.toast`, `m.ticker`, `m.emote`, `m.unitStats`, `m.roundDmg` (the round damage panel, `server/match/match/settle.js`), `m.layer` (the own bond layer-up sound, `server/match/player/economy.js`), `m.trait` (规程: the own piece's 特质 effect in the preparation, `server/match/effectsMeta.js`), `m.result` | `server/match/match/views.js`, `server/match/player/views.js` |
| | `b.start` (a BattleSpec), `b.pool` (the shared leader HP), `b.unitDmg` (a boss pair partner's round damage numbers), `b.end`; `b.snap` / `b.ev` only in the server-run mode | `server/match/match/clientCombat.js` |

- A request that carries `rid` is answered with `ok` or `error` echoing it. `server/net.js` rate-limits each socket,
  validates every message against `C2S` and refuses anything unknown; the handlers never trust the client.
- Messages meant for people (`m.toast`, `m.ticker`) carry a message id and its parameters, so each client shows them in
  its own language (`shared/i18n.js` `wireMessage`).
- The exact view shapes: DESIGN §8.3 and META §5.

## 3. The directory layout

0.2.0 split the big files without changing behaviour. Three classes keep their constructor in one file and their
methods in a folder, installed on the prototype in a fixed order (a method name defined twice throws):
`server/sim/Battle.js` with `server/sim/battle/`, `server/match/Match.js` with `server/match/match/`, and
`server/match/PlayerState.js` with `server/match/player/`. Two client modules became barrels that re-export a folder,
so old imports keep working: `public/js/ui/gameLogic.js` (`public/js/ui/gameLogic/`) and `public/js/render/fx.js`
(`public/js/render/fx/`). DESIGN §2 lists every file.

### Server and shared code

| path | what |
|---|---|
| `server/index.js` | the process entry (`npm start`); `startServer()` wires `server/http/` |
| `server/http/` | `config.js` (environment), `websocket.js` (sessions, `/ws`, which `startServer()` options reach them), `static.js` (the mounts), `media.js`, `files.js` (MIME, gzip, ETag, ranges), `buildTag.js`, `routes.js` (`/healthz`, `/changelog.json`, `/preload.json`), `changelog.js` (the lobby patch notes from CHANGELOG.md), `preload.js` (the match screen's modules as one flat list, for the lobby to download ahead), `common.js`, `guards.js` (the request checks: debug page, proxied `/healthz`), `boot.js` (banner, shutdown), `simPrivate.js` (the Node-only files of `server/sim/`, never served) |
| `server/net.js` | sessions and reconnect tokens, rate limits, message validation |
| `server/lobby.js` | rooms (`Room`: its settings, and `normalizeMode`, which difficulty, grade and step a room plays), seats, AI seats, spectators; starts a `Match`; the per-network limits are `lobbyLimits.js` |
| `server/data.js` | loads `data/*.json` once (frozen) |
| `server/reply.js`, `server/text.js`, `server/log.js` | what the server modules share: a handler's answer (`OK`, `fail`), the cleaning of names, chat and feedback text, the silent logger and reading a caught error |
| `server/loop-lag.js` | the `[lag]` log line: when the event loop was late, for how long, and which rooms' work (`Match.later`'s `kind`) filled that time |
| `server/packs.js` | the content packs (PACKS.md): finds the language packs of `public/i18n/` and the pack folders of `packs/`, validates them, answers `/packs/index.json` and which pack files may be served; re-reads the folders when they change |
| `server/match/Match.js` | one match: the phase machine, timers, the round loop, co-op, the views; its methods are in `server/match/match/` (`phases.js`, `prep.js`, `combat.js`, `clientCombat.js`, `reports.js`, `unitePhase.js`, `bossRounds.js`, `settle.js`, `views.js`, `intents.js`, `bandSkill.js` …) |
| `server/match/PlayerState.js` | one player's shop, hand, board, items, bonds and LP, and every prep intent; its methods are in `server/match/player/` (`economy.js`, `acquire.js`, `placement.js`, `items.js`, `pieces.js`, `prep.js`, `round.js`, `diy.js`, `views.js` …) |
| `server/match/` (the rest) | `pool.js` (the shared chess pool), `board.js` (placement: `shared/deploy.js` and the server's own part), `bondsMeta.js`, `effectsMeta.js` and `builtinMeta.js` (prep-phase effects), `choices.js` (机变), `waves.js`, `unite.js` (联防), `finalAssault.js`, `results.js` (with `unitTally.js`, the per-operator numbers of the result screen's tabs), `bot.js` (AI players and AI 托管), `fields.js` (the battles of a combat phase), `clientResult.js` (the checks on a client's battle result), `scheduler.js`, `gamedata.js`, `borrow.js` (a custom match's data with what it borrows from other seasons) |
| `server/sim/Battle.js` | one battle field; its methods are in `server/sim/battle/` (`lifecycle.js`, `spawns.js`, `deploy.js`, `blocking.js`, `combat.js`, `status.js`, `summons.js`, `displacement.js`, `events.js` …) |
| `server/sim/` (the rest) | `skills.js`, `ai.js`, `damage.js`, `buffs.js`, `targeting.js`, `grid.js` (pathing), `units.js`, `professions.js`, `snapshot.js`, `spec.js` (the BattleSpec), `simdata.js` (data records → engine defs), `nodeData.js` (the Node-only data loader, never served) |
| `server/sim/content/` | everything game-specific, installed into a battle by `server/sim/content/index.js` |
| `server/sim/content/kits/` | the operator kits, one per operator whatever the season (maintainer decision 2026-12-02): `ops/` holds one file per operator (`op-<codename>.js`, keyed by its charId, 210 — every chess's, 自选 pick's and 规程-only operator's) and per 补位 stand-in (`standin-<codename>.js`, 9); `shared/` the helpers several kits use; `index.js` the registry; `README.md` the guide |
| `server/sim/content/enemies/` | the enemy kits by special type (`invisible.js`, `times.js`, `element.js`, `dot.js`, `reflection.js`, `reborn.js` (规程's REBORN), `fly.js`, `special.js`) and `leaders.js`; `server/sim/content/enemies.js` dispatches them, `server/sim/content/bosses.js` scripts the leaders |
| `server/sim/content/garrisons/`, `items/`, `bands/` | 特质, equipment and strategies: `battle.js` is the battle side, `meta.js` the prep side (`registerMeta`, META §2). Items and 特质 split their behaviours by family under it — `items/effects/*.js` (battle, by official buff key; `items/shared.js`, `items/aliases.js` the renamed prep keys), `garrisons/effects/*.js` (battle) and `garrisons/prep/*.js` (prep), by effect key — and `battle.js` / `meta.js` assemble them in a fixed order |
| `server/sim/content/bonds/` | the bonds, picked by the buff templates of each record (`dispatch.js`: the battle install order `ORDER`, the prep handlers assembled from the season's records; a template no file registers runs nothing): `nation/<bond>.js` the 12 nation bonds (each `TEMPLATES`, both seasons' templates of a bond in one file), `addon/` the add-on bonds (`battle.js`, `meta.js`), `general/` an add-on bond's template of another season, `templates.js` the prep templates no one bond owns (layer rewards, layer funds, 远见's discount), `shared.js` the template key and hook plumbing; `core.js` / `regulation.js` / `addon.js` re-export for old importers |
| `server/sim/content/` (the rest) | `tokens.js` (summons), `devices.js` (terrain and stage devices), `generic.js` (the kit built from a skill's data when a chess has none), `choices.js` (机变 cards in battle) |
| `shared/` | imported by the server and the browser: `protocol.js`, `constants.js`, `values.js` (the readers of a value of unknown shape: numbers, plain records), `i18n.js`, `i18nData.js` and `i18nPacks.js` (languages), `packs.js` (the content-pack format), `standIn.js` (补位), `diy.js` (自选编队), `deploy.js` (which board tile takes which piece: the deploy map, the placement classes, a summon's bound tiles, the tile of a merge's elite), `drop.js` (what a prep drop does: refused and why, a swap, the piece in the way to the hand; the server's moves and the page's `canPlace`), `merge.js` (the copies a player owns towards a merge and whether one more completes it), `bandSkillTile.js` (the tiles of a 规程 指令), `dir.js` (the facing and its turn of an offset), `highGround.js`, `loadoutRecord.js`, `chat.js` (the room chat's limits and the chat factions), `feedback.js` (the feedback limits), `itemRecord.js` (what an item record says: its merge, consumed on equip), `wideField.js` (the 8-player mode's wide 联防 columns), `bossHalf.js` (which player's half of a boss field a column is on), `subprofessions.js` (which 子职业 attack against their position or not at all: read by the data generator and the sim), `seasons.js` (the 卫戍协议 seasons a room can run, their data folders and rule switches), `seasonBorrow.js` (another season's battlefields and 特训敌人 types a custom ruleset borrows: the one merge both sides use) |

### Client (`public/`)

| path | what |
|---|---|
| `public/index.html`, `public/js/main.js` | the page and its entry: boot, the router (title → lobby → room → game) |
| `public/js/preload.js` | from the lobby on, downloads the match screen's code ahead (`/preload.json` → modulepreload), so entering a match only runs it |
| `public/js/net.js`, `public/js/store.js`, `public/js/data.js` | the socket client, the observable store, the data loader (`/data/*.json`, with the English overlay) |
| `public/js/util.js` | the page's small shared helpers (class names, clocks, downloads, base64url); no imports |
| `public/js/battle/` | `runner.js` (the local battle: loads `/sim/`, steps it, reports), `observe.js` (who may watch which field) |
| `public/js/screens/` | `title.js`, `lobby.js`, `room.js`, `loadout.js` (干员调配), `cultivation.js` (its 潜能 / 练度 controls), `ownership.js` (干员持有), `diy.js` (自选编队), `briefing.js`, `bandDraft.js`, `game.js` with `public/js/screens/game/`, `result.js` (its 伤害 / 联防 tabs: `resultCharts.js`; a 临界 match's 卡牌与藏品 tab: `resultPicks.js`) |
| `public/js/ui/` | the HUD components (`hud.js`, `shopBar.js`, `detailPanel.js`, `bondStrip.js`, `teamPanel.js` …); `public/js/ui/gameLogic/` the pure in-match logic, unit-tested in Node |
| `public/js/render/` | the field view: `app.js` with `public/js/render/app/` (`retry3d.js`: when the 3D board is tried again after a failed load or a lost context), `units.js` and `spine.js` (models), `tiles.js`, `projection.js`, `interp.js`, `pick.js`, `drag.js`, `url-texture.js` (a texture of an image address), `util.js` (the small shared helpers), `public/js/render/fx/` (effects; `kinds.js` maps the fx kinds), `public/js/render/board3d/` (the official 3D board) |
| `public/css/`, `public/i18n/<code>.json` | the styles; the UI strings of each language pack (English ships) |

### Data, tools, tests

| path | what |
|---|---|
| `data/*.json` | generated by `tools/build-data.mjs` and committed — never edited by hand (DATA.md); `data/backups.json` holds the 补位 and 自选 data, `data/i18n/<code>.json` the game texts of a language pack (English), `data/assets.json` the art manifest |
| `packs/` | content packs installed as folders, `packs/<id>/pack.json` + files (PACKS.md); empty in the repository but for its readme |
| `tools/` | `build-data.mjs`, `build-i18n.mjs`, `i18n.mjs` (UI strings, language packs), `packs.mjs` (content packs), `setup.mjs` / `fetch-assets.mjs` / `tools/assets/` (art and audio), `tools/local-extract/` (art from a local game client), `vendor.mjs`, `golden.mjs`, `check-imports.mjs`, `package.mjs` (the release zip), `doctor.mjs`; sweeps: `matchrun.mjs`, `simrun.mjs`, `botbench.mjs`, `balance.mjs`; `tools/lib/` (the match checkers of `matchrun.mjs --check` and the match tests: `invariants.js`, `audit.js`) |
| `test/` | `node:test` suites by area: `test/content/` (kits, enemies, bonds, items), `test/sim/` (the engine), `test/match/` (match engine, bots), `test/ui/`, `test/render/`, `test/golden/` (the stored digests), `test/helpers/` (`battleHarness.js`; `designDocs.js`, the design document in § order for the doc tests; `sourceFamily.js`, a split source file with its pieces, and every kit file, for the tests that read code as text; `fxDryLayer.js`, the effect layer in node, dry or playing the extracted prefabs on `fxStage.js`, a stage that draws nothing), `test/e2e/` (browser and bot runs) |
| `types/` | JSDoc typedefs of the type-checked slice (`types/README.md`) |
| `docs/` | the documents; `docs/DESIGN.md` the index of the design document, `docs/design/` its current rules, `docs/history/` its per-release revisions; `docs/research/` the research on the official mode |

## 4. Data flow

```
official zh_CN tables (.cache/gamedata) ─┐
docs/research/*.json ────────────────────┴─▶ tools/build-data.mjs ─▶ data/*.json
official EN tables ────────────────────────▶ tools/build-i18n.mjs ─▶ data/i18n/en.json
public mirrors, a local client ────────────▶ tools/setup.mjs ──────▶ public/assets/ + data/assets.json

data/*.json ──────────┬─▶ server/data.js ─────────────▶ the match, the server's battles
                      ├─▶ public/js/data.js ──────────▶ the UI
                      └─▶ public/js/battle/runner.js ─▶ the browser's battles (setSimData)
data/i18n/en.json ──────▶ public/js/data.js ──────────▶ the English game texts
public/assets/ ─────────▶ public/js/render/, public/js/audio.js (URLs listed in data/assets.json)
```

- **Game data.** `tools/build-data.mjs` downloads the official zh_CN tables into `.cache/gamedata/` (or reads them
  there with `--offline`), joins them with the research JSON and writes `data/*.json` deterministically; DATA.md
  documents every field. A data fix goes into the builder: rebuild with `node tools/build-data.mjs --offline` and
  compare the JSON to see that only the intended data changed.
- **Seasons.** `data/*.json` is the default 卫戍协议 season; another season (`shared/seasons.js`) is the same files
  with those of `data/seasons/<id>/` in their place. A room names its season (`room.create` `season`), the match runs
  on that season's data (`server/data.js` `seasonData`) and the page reads it from `/data/s/<id>/` (`public/js/data.js`
  `setSeason`); the default season changes nothing (DATA.md "Seasons"). The content modules read the bonds, items,
  garrisons, bands and effects of the battle's or the prep ctx's own data (`content/support/index.js` `dataFile`; a
  battle's DataSource carries its whole data as `all`), another season's match builds its prep handlers from its data
  (`server/match/effectsMeta.js` `registryFor`), and every chess takes its operator's one kit by charId (its character template's, when
  it has one: `content/index.js` `kitOf`), whatever its chess id. While the server offers several seasons the
  page shows a season picker (`public/js/ui/season.js`: the title's tabs, the lobby's chip, the room's badge; the offered list
  comes in a socket's first `pong`); the picked season is the one rooms are created and 랜덤 매칭 queued in, every season has its
  own queues, and the loadout settings and statistics are kept per season. How much of a season's bond templates, item
  buff keys, 特质 effect keys and played stages' level runes the content code acts on — `ok` / `partial` / `none`, and
  handlers that run on a record without the buff they ask for — is `server/sim/content/coverage.js` (`node tools/season-coverage.mjs [season] [--all]`;
  the default season stays at none 0 · partial 0, and every season's runes too, `test/content/coverage.test.js`; most
  numbers a handler reads are not checked — `coverage.js`'s header lists what is not).
- **On the server**, `server/data.js` loads the files once; the match reads them through `server/match/gamedata.js`,
  the sim through `server/sim/simdata.js`, which turns every record into a frozen engine def.
- **In the browser**, `public/js/data.js` fetches the same files once per page for the UI, and the battle runner takes
  them from it as its own frozen clones for the sim (`loadBrowserSim` → `setSimData`), so both sides simulate from the
  same data and nothing is downloaded twice. A custom ruleset that borrows other seasons' battlefields or 特训敌人 types
  (`shared/seasonBorrow.js`) has both sides read the same merged records: the server's match through
  `server/match/borrow.js`, the browser's store through `data.setBorrow` (its other-season stores) and the runner through
  `data.borrowRaw`.
- **Languages.** Chinese is the source language; every other language is a pack — `public/i18n/<code>.json` (UI
  strings) and optionally `data/i18n/<code>.json` (game texts), listed by the server at `/packs/index.json`
  (`server/packs.js`; PACKS.md). The English game texts come from the official EN client (`tools/build-i18n.mjs` →
  `data/i18n/en.json`, applied by `public/js/data.js`); UI strings are wrapped in `t('…')` and translated in the packs
  (`tools/i18n.mjs` lists what is missing); server messages travel as message ids. I18N.md.
- **Art and audio** are never committed. `npm run setup` downloads them from public mirrors (`tools/fetch-assets.mjs`,
  planned by `tools/assets/plan.mjs`) into `public/assets/` and writes the manifest `data/assets.json`;
  `tools/local-extract/` can add art from a local game client. The client only requests URLs listed in the manifest.
  ASSETS.md.

## 5. Safety nets

- **Golden results** (`tools/golden.mjs`, `test/golden/`, `test/golden.test.js`): a fixed corpus of seeded scenarios —
  every chess with every skill and module, every bond, every leader and 联防 field, whole bot matches, every 补位
  stand-in and every 自选 operator — reduced to digests. `npm test` checks a fast subset; `npm run golden` or
  `GOLDEN_FULL=1 node --test test/golden.test.js` checks everything. A refactor must never change them; a gameplay
  change runs `npm run golden:update` and commits the new digests with the change, naming the scenarios that moved
  and why (`test/golden/README.md`). With the extracted effects installed, `test/golden/fx-events.json` also fixes
  which official effect prefabs the corpus battles' events start (`tools/fx-golden.mjs`).
- **Import boundaries** (`tools/check-imports.mjs`, `npm run check:imports`): `server/sim/` is served to browsers, so it
  may not import the match, the lobby, the server entry, the net layer (`ws`, `node:http` …), `public/` or any Node
  builtin; `server/match/` may not import `public/` or the net layer. The one exception is the Node-only files of
  `server/sim/` (`server/http/simPrivate.js SIM_PRIVATE`: `nodeData.js`, the data loader the browser never loads — the
  static server refuses it and the preload list leaves it out), whose Node builtins are listed as notes. In `public/js/`
  the layers point one way: `battle/` imports nothing of `ui/`, `screens/` or `render/`, `render/` nothing of `ui/` or
  `screens/`, `ui/` nothing of `screens/`; the modules at the top of `public/js/` (the entries `main.js` and `debug.js`
  aside) import none of these folders, and `ui/gameLogic/` only itself and `shared/` (plus the pure `render/pen.js` and
  `render/prepfield.js`); nothing imports `main.js`, only the debug page its `debug/`, `i18n/` stands
  alone, and outside `public/` only `shared/` is imported. The script is
  `--strict` (exit 1 on any violation, so CI stops), and `test/check-imports.test.js` pins the tree at no violations. The kit layout test (`test/content/kits_layout.test.js`) also refuses Node-only imports, clocks and
  `Math.random` in kits.
- **Lint and types.** `npm run lint` is a correctness-only ESLint (`eslint.config.js`: warnings are allowed, errors
  are not); `npm run typecheck` checks a JSDoc slice (`jsconfig.json` for the server, `jsconfig.browser.json` for the
  page, and with `strict` the folders `jsconfig.strict.json` lists, `tools/typecheck-strict.mjs`; `types/README.md` says
  how to widen it). CI runs both once, and the tests on Ubuntu and Windows with Node 22
  and 24 (`.github/workflows/ci.yml`).
- **Tests.** `node --test` runs every suite that needs no browser; the browser suites are opt-in ([CONTRIBUTING.md](../CONTRIBUTING.md) §2).
  The battle harness `test/helpers/battleHarness.js` (SIM.md §10) sets up a battle in a few lines.

## 6. Where to start

| to change … | start at | then |
|---|---|---|
| an operator's skill, talent or module | its kit in `server/sim/content/kits/ops/` (search for the chess id or the Chinese name) | the fidelity checklist of `server/sim/content/kits/README.md`, a test in `test/content/`, golden |
| add a 自选 operator | `server/sim/content/kits/README.md`, "How to add an operator (自选)" | `op-<codename>.js`, `OPERATOR_KIT_FILES`, `test/content/op_<codename>.test.js` |
| a rule of the battle engine (blocking, damage, statuses, skills) | `server/sim/battle/`, `server/sim/damage.js`, `server/sim/skills.js`, `server/sim/targeting.js`, `server/sim/ai.js` | SIM.md, DESIGN §5 |
| an enemy or a leader | `server/sim/content/enemies/`, `server/sim/content/bosses.js` | `test/content/enemies_bosses.test.js` |
| a bond, 特质, item or strategy | `server/sim/content/bonds/`, `server/sim/content/garrisons/`, `server/sim/content/items/`, `server/sim/content/bands/` (the battle side and the prep side apart) | META.md §2 |
| the shop, economy, hand or placement | `server/match/player/`, `server/match/pool.js`, `server/match/board.js`, `shared/deploy.js`, `shared/drop.js` | `test/match/` |
| phases, timers, 联防, the Final Assault | `server/match/match/phases.js`, `server/match/match/unitePhase.js`, `server/match/match/bossRounds.js`, `server/match/unite.js`, `server/match/finalAssault.js` | META.md §1, §4 |
| the bots | `server/match/bot.js` | `tools/botbench.mjs` |
| a new client message | `shared/protocol.js` (`C2S`), then `server/match/match/intents.js` (or `server/lobby.js` for `room.*`) | DESIGN §8 |
| data from the official tables | `tools/build-data.mjs` | rebuild `--offline`, JSON compare, DATA.md, golden |
| a screen or a HUD panel | `public/js/screens/`, `public/js/ui/`; pure logic in `public/js/ui/gameLogic/` | `test/ui/` |
| battle visuals | `public/js/render/fx/kinds.js`, `public/js/render/units.js`, `public/js/render/spine.js` | `test/render/` |
| a UI text | `t('…')` in the code, the English in `public/i18n/en.json` | I18N.md |
| a language | `public/i18n/<code>.json` (`node tools/i18n.mjs template <code>`), no code | I18N.md "Adding a language", PACKS.md |
| HTTP, headers, static routes | `server/http/` | `test/version.test.js`, `test/client-static.test.js` |

Before changing a rule, read the DESIGN section that owns it (module headers cite their sections; the table in
DESIGN.md names the file that holds each) and the official source; a rule no source settles is marked `[ASSUMED]`
([CONTRIBUTING.md](../CONTRIBUTING.md) §3).
