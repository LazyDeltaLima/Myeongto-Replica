// The 临界 picks on the choice screen (ui/ascensionPicks.js, ui/choiceOverlay.js, gameLogic/draft.js ASCENSION_STEPS;
// docs/rules/ui.md 「임계 고르기 화면」, maintainer decisions 2026-12-24): every enemy card and relic has a text with its own numbers
// and none left open, the server's own offers (a real Match) are drawn as the two steps — the grade as colour and bars,
// never a word — and not as 教鞭 cards, 准备 says which pick is open, and a choosing teammate wears the official card's dots; both
// steps done, the screen stays while a teammate chooses.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { makeMatch } from '../match/harness.js';
import { familySource } from '../helpers/sourceFamily.js';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
globalThis.fetch = async (url) => {
  const name = String(url).split('?')[0].split('/').pop();
  try {
    const body = readFileSync(path.join(ROOT, 'data', name), 'utf8');
    return { ok: true, status: 200, json: async () => JSON.parse(body) };
  } catch {
    return { ok: false, status: 404, json: async () => ({}) };
  }
};
const { ChoiceView, ChoicePill, PicksDoneOverlay, resolveSpCard } = await import('../../public/js/ui/choiceOverlay.js');
const { GradeMark, PickArt, enemyCardText, enemyCardRounds, relicText } = await import('../../public/js/ui/ascensionPicks.js');
const { normalizePersonalChoice, normalizePicksDone, phaseTotalSeconds, pickWait, shopBlockReason } = await import('../../public/js/ui/gameLogic.js');
const { checkButtons } = await import('../../public/js/ui/hud.js');
const { cardState } = await import('../../public/js/ui/teamPanel.js');
const { bottomTipType } = await import('../../public/js/ui/battleArt.js');
const { ENEMY_CARDS, LEADER_COUNT, enemyCard } = await import('../../shared/ascensionCards.js');
const { ASCENSION_RELICS, ENEMY_RELIC_COOP_NOTE, ascensionRelic } = await import('../../shared/ascensionRelics.js');
const { data } = await import('../../public/js/data.js');
await data.loadAll('bands', 'items', 'effects', 'choices', 'assets', 'enemies', 'factions');

/** Every vnode of a preact tree, function components rendered when they use no hook (the marks and picture cells). */
function* walk(v) {
  if (Array.isArray(v)) { for (const x of v) yield* walk(x); return; }
  if (!v || typeof v !== 'object') return;
  yield v;
  if (v.type === GradeMark || v.type === PickArt || v.type?.name === 'PickSteps' || v.type?.name === 'RerollButton') yield* walk(v.type(v.props));
  yield* walk(v.props?.children);
}
const find = (tree, c) => [...walk(tree)].filter((n) => typeof n.props?.class === 'string' && n.props.class.split(/\s+/).includes(c));
const text = (v) => [...walk(v)].flatMap((n) => [n.props?.children].flat(Infinity)).filter((x) => typeof x === 'string' || typeof x === 'number').join('');

test('every enemy card and relic has a whole text, from its own record', () => {
  for (const c of ENEMY_CARDS) {
    const { text: words, enemy } = enemyCardText(c, { solo: true });
    assert.ok(words && !/[{}]|undefined|NaN/.test(words), `${c.id}: ${words}`);
    const r = c.rule;
    if (r.kind === 'raid') {
      assert.ok(words.includes(data.lookup('enemies', r.enemy).name) && enemy === data.lookup('enemies', r.enemy).desc, c.id);
      if (r.mode === 'add') assert.ok(words.includes(String(r.count)), c.id);
    } else assert.equal(enemy, null);
    if (r.kind === 'count') assert.ok(words.includes(`${r.from}~${r.to}`) && words.includes(`${r.least}~${r.most}`), `${c.id}: ${words}`);
    // the cards go by the wave's classes of actions, not by the mark 精英 a player sees on an enemy
    for (const solo of [true, false]) assert.ok(!enemyCardText(c, { solo }).text.includes('精英'), `${c.id} says 精英: ${words} (docs/rules/ui.md 「임계 고르기 화면」)`);
    if (r.kind === 'grant' && r.value) assert.ok(words.includes(String(Math.abs(r.value) <= 1 ? Math.round(Math.abs(r.value) * 100) : r.value)), `${c.id}: ${words}`);
  }
  // an 编成 card says what it does instead in the rounds of a type that weakens it (shared/ascensionCards.js ruleInType)
  const said = (id, solo = true) => enemyCardText(enemyCard(id), { solo }).text.split('。').slice(1).join('。');
  // the 精英 cards also say what they do in a round whose normal and elite enemies are one (ONE_KIND_COUNT)
  assert.equal(said('asc1_2_elite_half'), '没有可替换的敌人时增加1~3名。领袖生命值+2.5%');
  assert.ok(enemyCardText(enemyCard('asc1_2_elite_half'), { solo: true }).text.includes('特训敌人为折射、元素或敌人总生命值超过原来的130%时相应调整'));
  // the rounds of one 特训敌人 with its own rule (`at`), by the enemies' names
  const named = (...keys) => keys.map((k) => data.lookup('enemies', k).name).join('、'), quarter = '仅四分之一最低阶的敌人替换为高一阶的敌人';
  for (const id of ['asc1_1_elite', 'asc2_1_elite']) assert.equal(said(id), `特训敌人为${named('enemy_9009_acfort')}时${quarter}。没有可替换的敌人时增加1~3名`);
  const { from, to } = enemyCard('asc3_3_count').rule.inType.TIMES;
  assert.equal(said('asc3_3_count'), `特训敌人为频次时通常增加${from}~${to}名。首领回合：护卫增加${LEADER_COUNT.from}~${LEADER_COUNT.to}名，领袖生命值+20%`);
  assert.equal(said('asc1_2_count'), '领袖生命值+2.5%');
  assert.equal(said('asc1_3_delay'), '领袖生命值+10%');
  for (const id of ['asc1_2_upgrade', 'asc2_2_upgrade']) {
    assert.equal(said(id), `特训敌人为折射时最低阶的敌人不变。特训敌人为${named('enemy_9009_acfort', 'enemy_1439_dslntf', 'enemy_1112_emppnt')}时${quarter}。领袖生命值+2.5%`);
  }
  // the leader rounds (docs/rules/sim.md 「리더 라운드의 카드」): the leaders' HP by the grade, the third pick's on the escorts
  assert.equal(said('asc1_1_bleed'), '', 'a weak card adds no leader HP');
  assert.equal(said('asc2_3_delay', false), '领袖生命值+15%（全队平均）');
  assert.ok(said('asc3_1_elite_half').endsWith('首领回合：改为增加1名护卫'));
  // an added raider is no escort of a half: only the cards that change the escorts name the holder's half in co-op
  assert.ok(said('asc3_1_sentinel_add', false).startsWith('首领回合：对护卫同样适用') && said('asc3_1_dodge', false).includes('先经过自己半场的护卫'));
  assert.equal(said('asc3_1_herald_swap'), `首领回合：改为增加1名${data.lookup('enemies', 'enemy_1080_sotidp').name}`);
  const frost = `特训敌人为频次或护卫中有${data.lookup('enemies', 'enemy_1042_frostd').name}时，对护卫无效`;
  assert.equal(said('asc3_1_delay'), `首领回合：对护卫同样适用。${frost}`);
  assert.equal(said('asc3_2_delay'), `首领回合：对护卫同样适用，领袖生命值+2.5%。${frost}，领袖生命值+7.5%`);
  assert.equal(said('asc3_3_delay', false), `首领回合：仅适用于先经过自己半场的护卫，领袖生命值+20%（全队平均）。${frost}，领袖生命值+35%`);
  for (const relic of ASCENSION_RELICS) {
    assert.ok(!/[{}]|undefined|NaN/.test(relicText(relic, { solo: true }).text), relic.id);
    assert.equal(relicText(relic, { solo: true }).note, null);
    assert.equal(relicText(relic, { solo: false }).note, relic.weakensEnemies ? ENEMY_RELIC_COOP_NOTE : null);
  }
  assert.equal(enemyCardRounds(enemyCard('asc3_1_dodge')), '第10-13回合');
});

test('a real match: the enemy card, then the relic of its grade, each on its own screen', () => {
  const h = makeMatch({ mode: 'coop', humans: 2, seed: 7, difficulty: 'ABYSS', ruleset: 'ascension', ascension: 1, fake: true }).start();
  assert.ok(h.drive(() => h.m.phase === 'ASCENSION_PICK' && h.m.round === 4, { picks: false }));
  const m = h.m;
  const view = () => { m.flush(true); return { priv: h.lastTo('p_0', 'm.private'), pub: m.publicView() }; };
  let { priv, pub } = view();
  let sp = normalizePersonalChoice(pub, priv, 'p_0');
  assert.equal(sp.family, 'enemyCard');
  // the enemy preview is off until both steps are done, and says which one is open (maintainer decision 2026-12-25)
  const right = () => checkButtons({ pen: false, penAvail: !pickWait(sp), penWait: pickWait(sp), infoOpen: false }).right;
  assert.deepEqual([right().grey, right().tip], [true, '请先选择敌人强化卡']);
  assert.equal(shopBlockReason('ready', { priv, editable: true }), '请先选择敌人强化卡');
  assert.equal(sp.total, 30);
  assert.equal(pub.deadline - sp.deadline, 20000, 'm.public has the latest end, the choice its own step\'s');
  assert.equal(phaseTotalSeconds(pub, {}), 50);
  let tree = ChoiceView({ pub, sp, myId: 'p_0', solo: false, personal: true });
  assert.equal(text(find(tree, 'spov__name')[0]), '敌人强化');
  assert.equal(text(find(tree, 'spov__turntxt')[0]), '时间结束时选定左侧的卡');
  assert.equal(find(tree, 'spcard--bounty').length, 0, 'not 教鞭 cards');
  assert.equal(find(tree, 'spcard--enemyCard').length, 3);
  assert.deepEqual(find(tree, 'spcard__meta').map((x) => find(x, 'gmark')[0].props['data-grade']), [1, 2, 3], 'weakest first');
  assert.deepEqual(find(tree, 'spcard__meta').map((x) => find(x, 'is-on').length), [1, 2, 3]);
  assert.equal(find(tree, 'pickart').length, 3);
  assert.equal(find(tree, 'spov__step').length, 2);
  assert.equal(find(tree, 'spov__reroll').length, 0, 'the enemy cards are not drawn again');
  // the teammate sees the card's moving_part, the own row does not; a dead or departed seat shows neither
  const row = pub.players.find((p) => p.playerId === 'p_0');
  assert.equal(row.choosing, 'enemyCard');
  assert.equal(cardState(row).action, 'doing');
  assert.equal(cardState(row, true).action, null);
  assert.equal(cardState({ ...row, alive: false }).action, null);

  assert.deepEqual(m.handle('p_0', { t: 'g.choice', idx: 1, choiceId: sp.id }), { ok: true });
  const taken = sp.cards[1].id;
  ({ priv, pub } = view());
  sp = normalizePersonalChoice(pub, priv, 'p_0');
  assert.equal(sp.family, 'relic');
  assert.deepEqual([right().grey, right().tip], [true, '请先选择藏品']);
  assert.equal(sp.taken, taken, 'the step row names the card taken');
  assert.equal(shopBlockReason('ready', { priv, editable: true }), '请先选择藏品');
  assert.equal(normalizePicksDone(pub, priv, 'p_0'), null, 'the relic is still open');
  assert.equal(sp.total, 20);
  tree = ChoiceView({ pub, sp: { ...sp, deadline: 0 }, myId: 'p_0', solo: false, personal: true });
  assert.equal(text(find(tree, 'spov__turntxt')[0]), '没有时间限制');
  assert.ok(text(find(tree, 'spov__step')[0]).includes(enemyCard(taken).name));
  assert.ok(find(tree, 'spcard--relic').every((c) => find(c, 'gmark')[0].props['data-grade'] === enemyCard(taken).grade));
  assert.equal(text(ChoicePill({ sp, myId: 'p_0', solo: false, personal: true, onExpand() {} })).startsWith('藏品'), true);

  // 重新抽取 under the relics: once a match, the second tap, used up
  const button = (o = {}) => find(ChoiceView({ pub, sp, myId: 'p_0', solo: false, personal: true, ...o }), 'spov__reroll')[0];
  assert.deepEqual([text(button()), button().props.disabled], ['重新抽取每局1次', false]);
  assert.equal(text(button({ rerollArmed: true })), '再次点击确认');
  assert.equal(button({ busyIdx: -1 }).props.disabled, true, 'the request is on its way');
  assert.equal(find(ChoiceView({ pub, sp, myId: 'p_0', solo: false, personal: true, busyIdx: -1 }), 'is-pickable').length, 0);
  assert.deepEqual(m.handle('p_0', { t: 'g.reroll', choiceId: sp.id }), { ok: true });
  const refused = sp.cards.map((c) => c.id);
  ({ priv, pub } = view());
  sp = normalizePersonalChoice(pub, priv, 'p_0');
  assert.ok(sp.cards.length === 3 && sp.cards.every((c) => !refused.includes(c.id)));
  assert.deepEqual([text(button()), button().props.disabled], ['重新抽取本局已使用', true]);

  assert.deepEqual(m.handle('p_0', { t: 'g.choice', idx: 0, choiceId: sp.id }), { ok: true });
  ({ priv, pub } = view());
  sp = normalizePersonalChoice(pub, priv, 'p_0');
  assert.equal(sp, null);
  assert.equal(right().grey, false);
  // the teammate still chooses: the screen stays with the two taken and where everybody is
  const done = normalizePicksDone(pub, priv, 'p_0');
  assert.deepEqual(done.cards.map((c) => c.id), [taken, priv.relics[0]]);
  assert.deepEqual(done.players.map((p) => p.step?.name ?? null), [null, '敌人强化卡']);
  assert.deepEqual(normalizePicksDone({ ...pub, players: pub.players.map((p) => ({ ...p, choosing: p.choosing || 'relic' })) }, priv, 'p_0').players[0].step, null, 'the own row of m.public may come later');
  tree = PicksDoneOverlay({ pub, done, myId: 'p_0', folded: false, onFold() {} });
  assert.equal(find(tree, 'spcard').length, 2);
  assert.deepEqual(find(tree, 'spov__wstep').map(text), ['完成', '敌人强化卡']);
  assert.equal(bottomTipType({ prep: false, watching: false, ready: false, overflow: false, full: false, ownDone: false, alive: true, picksDone: true }), 'PICKS_DONE');
  assert.equal(m.phase, 'ASCENSION_PICK');
  m.autoPickPersonalChoice(h.ps('p_1'), 'bot');
  assert.equal(normalizePicksDone(m.publicView(), priv, 'p_0'), null, 'nobody to wait for');
  h.sched.advance(1);
  assert.equal(m.phase, 'PREP');
  ({ priv, pub } = view());
  assert.equal(pickWait({ family: 'bounty' }) ?? pickWait({ family: 'command' }), null, 'not for 教鞭 or 更换指令');
  const game = familySource('public/js/screens/game.js');
  assert.match(game, /const penWait = pickWait\(personalChoice\);\n\s*(?:export )?const penAvail = [^;]*&& !penWait;/, 'game.js: the 🔍 and its shortcut read it');
  assert.equal(shopBlockReason('ready', { priv, editable: true }), null);
  assert.equal(cardState(pub.players.find((p) => p.playerId === 'p_0')).action, null);
  m.dispose();
});

test('a relic that weakens the enemies carries the co-op rule on its card, not in a solo match', () => {
  const relic = ASCENSION_RELICS.find((r) => r.weakensEnemies);
  assert.ok(ascensionRelic(relic.id) === relic);
  const card = { idx: 0, takenBy: null, id: relic.id };
  assert.equal(resolveSpCard(card, 'relic', { solo: false }).sub, ENEMY_RELIC_COOP_NOTE);
  assert.equal(resolveSpCard(card, 'relic', { solo: true }).sub, null);
});

test('更换指令 open: 准备 names it, not the 教鞭', () => {
  assert.equal(shopBlockReason('ready', { priv: { personalChoice: { kind: 'bandSkill' } } }), '请先完成更换指令');
  assert.equal(shopBlockReason('ready', { priv: { personalChoice: { kind: 'bounty' } } }), '请先完成教鞭选择');
});

// last: it loads a made-up local manifest into the page's store
test('a relic\'s picture: the local client\'s first, then the mirror copy of data/assets.json, then the glyph', async () => {
  const { id } = ASCENSION_RELICS[0];
  const imgs = (v) => [...walk(v)].filter((n) => typeof n.type === 'function' && n.type.name === 'Img');
  const web = `/assets/ui/relic/${id}.png`;
  const local = `/assets/local/relic/${id}.png`;
  assert.equal(data.get('local'), null, 'a server without the client extraction');
  const [only] = imgs(PickArt({ kind: 'relic', id }));
  assert.equal(only.props.src, web);
  assert.equal(only.props.fallback.props.name, 'bolt', 'the glyph when that fails too');
  const real = globalThis.fetch;
  globalThis.fetch = async () => ({ ok: true, status: 200, json: async () => ({ groups: { relic: { [id]: { path: local, w: 180, h: 180 } } } }) });
  try { await data.loadAll('local'); } finally { globalThis.fetch = real; }
  const [first] = imgs(PickArt({ kind: 'relic', id }));
  assert.equal(first.props.src, local);
  assert.equal(first.props.fallback.props.src, web, 'a local file that fails to load falls through to the mirror copy');
});
