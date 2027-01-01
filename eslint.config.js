// Correctness lint only (npm run lint). No formatter, no stylistic rules, no repo-wide reformat.
//
// Node: server, shared, tools, scripts, types.
// Browser: public/js (also loaded under Node by unit tests, so `process` is a known global).
// Tests: Node globals plus browser globals (page.evaluate callbacks).
// Warnings (unused vars, and a few rules that fire on intentional patterns) do not fail the run.
// `npm run lint` does not pass --max-warnings=0.

import js from '@eslint/js';
import globals from 'globals';

const unused = ['warn', {
  varsIgnorePattern: '^_',
  argsIgnorePattern: '^_',
  caughtErrorsIgnorePattern: '^_',
  ignoreRestSiblings: true,
}];

// eslint:recommended, with the style-adjacent rules turned down. Empty `catch { }` is how this
// code skips a missing file; `no-useless-escape` / `no-extra-boolean-cast` / `no-regex-spaces`
// only complain about how a correct expression is written.
const rules = {
  ...js.configs.recommended.rules,
  'no-unused-vars': unused,
  'no-empty': ['warn', { allowEmptyCatch: true }],
  'no-useless-escape': 'off',
  'no-extra-boolean-cast': 'off',
  'no-regex-spaces': 'off',
  // `while (true)` is a normal loop. A constant condition anywhere else still warns.
  'no-constant-condition': ['warn', { checkLoops: false }],
  // Calling hasOwnProperty on a foreign object is a real footgun, but a lot of call sites are
  // plain data. Warn; do not fail the build on them.
  'no-prototype-builtins': 'warn',
  // Redundant initializers (`let x = 0; x = …`) are common here and are not behavior bugs.
  'no-useless-assignment': 'warn',
  // Name sanitizers intentionally match control characters.
  'no-control-regex': 'off',
  // ESLint 10 wants `error.cause`. The two hits already put the original message in the text.
  'preserve-caught-error': 'warn',
};

// ECMA-262 §21.3.2: the Math functions whose results are "implementation-approximated".
const APPROXIMATED_MATH = ['acos', 'acosh', 'asin', 'asinh', 'atan', 'atanh', 'atan2', 'cbrt', 'cos', 'cosh', 'exp',
  'expm1', 'hypot', 'log', 'log1p', 'log10', 'log2', 'pow', 'sin', 'sinh', 'tan', 'tanh'];

const nodeFiles = [
  'server/**/*.js',
  'shared/**/*.js',
  'tools/**/*.js',
  'tools/**/*.mjs',
  'scripts/**/*.js',
  'scripts/**/*.mjs',
  'types/**/*.js',
];

// what no file of the sim writes (a block of its own for some of them repeats the list: the last matching block's rule wins)
const SIM_SYNTAX = [
  { selector: "BinaryExpression[operator='**']", message: 'implementation-approximated: use powi from server/sim/detmath.js' },
  { selector: "AssignmentExpression[operator='**=']", message: 'implementation-approximated: use powi from server/sim/detmath.js' },
  // Battle.loseHp sends 'dmg' unless `silent`, and the view draws a hit of 真实 damage for it, once a tick for a
  // periodic loss; the official node of such a loss often creates no effect. A default that is right only half the
  // time is chosen at every call instead.
  {
    selector: "CallExpression[callee.property.name='loseHp']:not(:has(Property[key.name='silent']))",
    message: "Battle.loseHp: pass `silent` in the options literal — `silent: true` when the official node creates no effect (no 'dmg', no 真实 hit drawn), `silent: false` with a comment saying why the hit is drawn (docs/rules/fx.md 「효과 없는 주기적 유실」)",
  },
  // The browser's sim data has no config file (public/js/battle/runner.js SIM_DATA_FILES): a season switch read
  // from it is on on the server and off in client combat. The season is the battle's.
  ...["MemberExpression[property.name='config']", "CallExpression > Literal[value='config']"].map((selector) => ({
    selector,
    message: "the sim's data has no config in the browser: read a season's rule switch as seasonFeature(battle.season, …) (Battle `season`, from the match / spec; docs/rules/sim.md 「리더 적의 침식」)",
  })),
];

// Whether an ally's damage can be dodged is its type's (the block of server/sim below says why).
const DODGE_SYNTAX = [
  "ObjectExpression:not(:has(> Property[key.name='type'][value.value=/^(true|element|elemental)$/])) > Property[key.name='canDodge']",
  "AssignmentExpression > MemberExpression[property.name='canDodge']",
].map((selector) => ({
  selector, message: 'physical and arts damage can be dodged unless its official node says otherwise (`_skipModifierEvent`, SetIgnoreMissFlag, `_ignoreCancelReasonMask` MISS): then disable this line and name the node (docs/rules/sim.md 「오퍼레이터 쪽 물리·마법 피해는 모두 회피할 수 있다」)',
}));

export default [
  {
    ignores: [
      'node_modules/**',
      'public/vendor/**',
      'public/assets/**',
      'public/fonts/**',
      'public/dev/**',
      '.cache/**',
      'coverage/**',
    ],
  },
  {
    files: nodeFiles,
    languageOptions: {
      ecmaVersion: 2024,
      sourceType: 'module',
      globals: { ...globals.node },
    },
    rules,
  },
  {
    files: ['public/js/**/*.js'],
    languageOptions: {
      ecmaVersion: 2024,
      sourceType: 'module',
      globals: { ...globals.browser, process: 'readonly' },
    },
    rules,
  },
  {
    // PIXI drops the promise of a load it starts from an address: an image that does not arrive was an unhandled
    // rejection, a 「发生意外错误」 per image for the player. A canvas loads nothing.
    files: ['public/js/**/*.js'],
    ignores: ['public/js/render/url-texture.js'],
    rules: {
      'no-restricted-syntax': ['error', ...['arguments.0.name=/url|src|path/i', 'arguments.0.property.name=/url|src|path|icon|glow/i',
        "arguments.0.type='Literal'", "arguments.0.type='TemplateLiteral'", "arguments.0.type='CallExpression'"].map((arg) => ({
        selector: `CallExpression[callee.property.name='from'][callee.object.property.name='Texture'][${arg}]`,
        message: 'an image address: urlTexture / loadedTexture of render/url-texture.js, which take a failed load (docs/rules/render.md 「주소로 만드는 텍스처」)',
      }))],
    },
  },
  {
    // The sim runs in every player's browser and on the server, and must give the same bits everywhere. ECMA-262
    // leaves these Math functions (and **) implementation-approximated: engines differ in the last bits.
    files: ['server/sim/**/*.js'],
    rules: {
      'no-restricted-properties': ['error', ...APPROXIMATED_MATH.map((property) => ({
        object: 'Math', property, message: 'implementation-approximated (engines differ in the last bits): use server/sim/detmath.js',
      }))],
      'no-restricted-syntax': ['error', ...SIM_SYNTAX],
    },
  },
  {
    // Whether a damage can be dodged is its type's: the client's `Evade` takes physical and arts damage alike, whatever deals
    // it. What ignores a dodge says so in its buff graph, and the line that writes it here names that node.
    files: ['server/sim/**/*.js'],
    ignores: ['server/sim/damage.js'],
    rules: {
      'no-restricted-syntax': ['error', ...SIM_SYNTAX, ...DODGE_SYNTAX],
    },
  },
  {
    // The client puts a buff's effect in its source's skin (Entity.AddBuffEffect); without `source` the view takes the holder's.
    files: ['server/sim/content/kits/**/*.js'],
    rules: {
      'no-restricted-syntax': ['error', ...SIM_SYNTAX, ...DODGE_SYNTAX, ...[
        "CallExpression[callee.property.name='addBuff'][arguments.0.name!='unit'] > ObjectExpression:has(> Property[key.name='visible']):not(:has(> Property[key.name='source']))",
        "CallExpression[callee.name='pulse'] > ObjectExpression:has(> Property[key.name='visible']):not(:has(> Property[key.name='source']))",
        "CallExpression[callee.property.name='applyStatus'] > ObjectExpression:not(:has(> Property[key.name='source'])):not(:has(> SpreadElement))",
      ].map((selector) => ({
        selector, message: 'a shown buff or status on another unit names its `source`: its effect is drawn in that unit\'s skin (docs/rules/render.md 「스킨 모델 소재」 「만든 쪽」)',
      }))],
    },
  },
  {
    // Every physical and arts damage of an enemy can be dodged: the client's `Evade` asks for the damage's type and way alone.
    files: ['server/sim/content/bosses.js', 'server/sim/content/enemies/**/*.js'],
    rules: {
      'no-restricted-syntax': ['error', ...SIM_SYNTAX, ...["Property[key.name='canDodge']", "AssignmentExpression > MemberExpression[property.name='canDodge']"].map((selector) => ({
        selector, message: 'an enemy\'s damage never says whether it can be dodged: its type does (docs/rules/sim.md 「적의 피해는 모두 회피할 수 있다」)',
      }))],
    },
  },
  {
    // Node test runner, plus browser tests whose page.evaluate callbacks use DOM globals.
    // PIXI is the page global those render tests read inside evaluate().
    files: ['test/**/*.js'],
    languageOptions: {
      ecmaVersion: 2024,
      sourceType: 'module',
      globals: { ...globals.node, ...globals.browser, PIXI: 'readonly' },
    },
    rules,
  },
];
