# Golden results

The simulation is deterministic: the same seed and inputs give the same battle and the same match, bit for bit. These
files record the exact outcome of a fixed corpus of seeded scenarios, so a change that alters gameplay — even one meant
to be a pure refactor that only reorders random draws, hook order or iteration order — fails loudly instead of slipping
through.

- `tools/golden.mjs` builds the corpus from `data/*.json` (fixed order, fixed seeds) and reduces every scenario to a
  digest. Its header documents the families and the digest fields.
- `test/golden/<family>.json` hold the digests (`roster`, `bonds`, `fields`, `matches`, `standins`, `diy`, and the
  season families `act3-roster`, `act3-bonds`, `act3-matches`).
- `test/golden.test.js` recomputes them and compares. On a mismatch it prints the scenario, the field and old → new.
- `test/golden/fx-events.json` is the effect event golden (`tools/fx-golden.mjs`, `test/render/fx-golden.test.js`): the
  battle scenarios of `roster`, `standins`, `diy`, `fields` and `bonds` (and its own `fxpaths` battles) replayed through
  the effect layer (`render/fxgame.js`), per scenario the set of official effect prefabs each unit's events start. It
  needs the extracted effects (skipped without them) and moves mostly with the effect bindings; after an intended binding
  change, `node tools/fx-golden.mjs --update` (docs/rules/fx.md 「이벤트 기록 골든」). A gameplay change can move it too
  (a unit that no longer casts, a device that no longer spawns), and its test checks only the fast subset by default, so
  **the full `node tools/fx-golden.mjs` (about 2 minutes) is due before committing** a change to a file it imports — the
  effect layer (`public/js/render/fx*.js`, `fx/`, its tables), the simulation (a status's `fxTag` moves no battle digest) —
  or after re-extracting effects; the plain suite does not say so.
  `npm run golden:update` recomputes it for every battle whose digest moved or is new (`--update --only` those ids, the
  lines it adds and drops printed) and not for a battle where only an effect moved, and exits 1 with the command to run
  when it cannot (no extracted effects).

## The corpus

| family | what runs |
|---|---|
| `roster` | 49 battles: every visible chess record (normal and elite) with every selectable skill and module (DESIGN §16), 12 operators per battle on a real stage (all 11 in turn) against the round's real wave three times over, every non-leader enemy kind of `data/enemies.json` as extra spawns (half of them bounties), placeable summons on the board, every equipment item, band, battle-side 机变 card and stage map card in turn, bonds from the board |
| `bonds` | 46 battles: every bond at its activation threshold (1 layer) and at its top tier (999 layers) |
| `fields` | 22 battles: every Final Assault / Hidden Core leader on a pair and a solo template (shared pool, 200 s cap) and the 联防 field with 1 and 2 helpers on the round's stage, both halves (carried HP / SP, a knocked-out operator, two leakers' enemies) |
| `matches` | 28 matches to the end in virtual time: 16 bot-only (solo 标准 / 险境 / 绝境 / 终极 × 2 seeds, co-op 2 / 3 / 4, one server-run combat match, two runs boosted to the Hidden Core), one co-op match whose human seat (AI 托管, offline) does not own 9 NORMAL chess — they fight as their 补位 stand-ins (its digest lists them per round, `standIns`) — and one whose human seat slots 自选 picks (four of our five: 望, 赤刃明霄陈, 维什戴尔, 阿斯卡纶) with its 调度中心 at level 5 from the first prep: its own shop draws them and its AI fields 望 (its digest lists per round the 自选 shop draws and the fielded pieces, `diy`). Since the measured shared pool (co-op ×2, the 自选 stock doubling with it) those two seeds no longer field a stand-in / 自选 piece; they keep their outcomes, and two companion co-op seeds (`-coverage-standins`, `-coverage-diy`) are the ones `test/golden-standins.test.js` / `test/golden-diy.test.js` check; `coop2-NORMAL-1-unowned-roster` gives the human seat none of the NORMAL operators, so its stand-ins do not depend on which operators the AI buys (upstream ed44ce4d); two run 自定义 rules (`custom-*`, its digest lists the settings, the round count and the hidden leader, `custom`): a co-op match of 9 rounds with bond / leader / stage bans and one shared 目标生命值 without the per-round cap, and a solo match of 16 rounds with enemy and leader stats on a steeper curve, no 限伤 and no layer cap (1200 layers per bond from the first prep); four play 临界 (`asc-*`, boosted — the ladder's enemy effects, the leaders' share and the leader pool, the digest's `ascension`, and every seat's enemy cards and relics, `picks`): a solo A10 and a co-op A5 that take the AI's default cards, and a solo A1 and a co-op A5 (`-cards`) whose seats take a 编成, a 来袭 and a 赋予 card, in the co-op one with granted enemies leaking into 联防 |
| `standins` | 11 battles: every NORMAL chess record (normal and elite, 110) fielded as its 补位 stand-in (`standIn: true`: the stand-in's body, backup skill / module and kit — all 17 stand-ins, every skill a chess names for them), 12 per battle by strength band, laid out by the stand-in's position on a real stage, against the round's real wave three times over plus 8 ground enemy kinds (melee stand-ins always meet an enemy), an item each, bonds from the board; and one of 预备干员-近卫 S2 alone against the first round's wave, because whether it is cast in the others hangs on the enemies' rolls |
| `diy` | battles of 自选 pieces, and `diy-summon-<code>`: every pick with a hand-placed summon, placed by its rules (the battles below hold 12 pieces and no summons, 2026-11-04). The others are 8 battles of 自选 pieces (a DIY slot with its `diy` pick, `shared/diy.js`): every owned 6★ with an operator kit (`kits/index.js KITS`, in `KIT_FILES` order; the picks: `shared/local-diy.js`) in each form of tiers 5 and 6 (normal; elite with no module and with each module) under each skill — then every prototype pick with a kit at its locked selection, none on this server —, 12 per battle against the round's real wave; a new operator kit adds its scenarios (the battle count grows with the kits) |
| `act3-roster` | the `roster` family on the data of 卫戍协议：规程 (`act3autochess`, a hidden season of `shared/seasons.js`: `data/seasons/act3autochess/` over `data/`) — 62 battles over its chess, stages, enemy kinds, items, bands and 机变 cards, in the modes its config has |
| `act3-bonds` | the `bonds` family on that season's data: its 26 bonds at the activation threshold and at the top tier (52 battles) |
| `act3-matches` | 4 bot-only matches of that season to the end in virtual time: solo 规程等级 6 (险境) and 17 (终极), co-op 2 绝境, and a solo 规程等级 13 (绝境) run boosted to the Hidden Core — a solo room of that season plays its grade's `mode_single_<grade>` |

The season families guard a season's content code while it is built (a refactor of the bond, item or 特质 handlers
moves no digest of either season). The season's content is not finished, so its digests move with every intended
change to it: such a commit runs `npm run golden:update` and names the moved scenarios, like any gameplay change.

Battles go through the production BattleSpec path (`server/sim/spec.js`, as browsers and the server's headless fields
run them); matches construct `Match` directly with a `VirtualScheduler`. Every option is explicit, so a change to a
test-harness default never moves a digest.

What a digest ignores on purpose (it does not affect gameplay): object key order, engine unit ids (snapshot ids are
renumbered by first appearance, units are named by board uid or def id), board piece uids, the order of client events
within a tick (they are counted, not hashed) and wall-clock time. Damage / healing sums are rounded to integers and HP
to 2 decimals.

`npm test` runs the fast subset (the scenarios marked `"fast": true`: every chess record with its default loadout,
every stage and every non-leader enemy kind, every bond at its top tier, six fields, eleven matches, the five stand-in
battles of the normal records, the first 自选 battle of the operator kits, the 自定义 co-op match, and of the season
families the same roster, bond and first-match scenarios — 116 of the 347). `GOLDEN_FULL=1` checks everything.

## Workflow

```sh
GOLDEN_FULL=1 node --test test/golden.test.js   # the whole corpus (≈ 20 s with 4 worker threads)
node --test test/golden.test.js                 # the fast subset
npm run golden                                  # the same comparison from the tool (all families, a short report)
npm run golden:update                           # recompute and rewrite test/golden/*.json
node tools/golden.mjs --twice                   # determinism: the corpus twice in one process, the second pass reversed
```

- **A refactor commit must never change these files.** Run `GOLDEN_FULL=1 node --test test/golden.test.js` before
  committing it. If a digest moves, the refactor changed behaviour: find out why (the first differing value of `snaps`
  says when two runs parted, in 10-game-second steps) instead of updating the files.
- **An intended gameplay change** (a fix, new content, a data rebuild): run `npm run golden:update` and commit the
  changed files — `fx-events.json` included, which it updates for the moved battles — together with the change, saying
  in the commit message which scenarios moved and why.
- **Reviewing the diff:** every scenario is a block of its own and every unit / enemy / round is one line, so a diff
  shows which scenarios moved and which values changed. A change confined to the scenarios that contain the touched
  operator, enemy or rule is expected; a change everywhere (every `rngDraws`, every `snaps`) means something global
  moved — the RNG draw order, the tick order, a shared rule.
- **Adding to the corpus** (a new family, more scenarios, a new digest field) changes the files by design: do it in a
  commit of its own, never together with a refactor.
- A new engine hook, event or chess record does not change the digests of the existing scenarios by itself — the
  hook list is frozen in the tool and the corpus is regenerated only on `golden:update` — but new data records do join
  the corpus there (the roster family enumerates `data/chess.json`).
