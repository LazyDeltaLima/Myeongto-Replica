// Field-host ownership under cancellation and timeout. Browser tests cover the actual renderer; this fixture runs
// the production orchestration with controlled imports and timers, without a DOM or GPU dependency.

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { getEventListeners } from 'node:events';
import vm from 'node:vm';

const sourcePath = new URL('../../public/js/ui/fieldHost.js', import.meta.url);
const source = readFileSync(sourcePath, 'utf8')
  .replace(/^import .*;$/gm, '').replace(/^export /gm, '')
  .replace("import('../assets.js')", 'importAssets()')
  .replace("import('../render/app.js')", 'importApp()');
const METHODS = ['setStage', 'setCamera', 'setPrep', 'enterBattle', 'pushSnapshot', 'pushEvents', 'highlightTiles', 'on', 'resize'];
const flush = async () => { for (let i = 0; i < 16; i++) await Promise.resolve(); };

/** A DOM element enough for the hidden holder of a view made ahead (prewarmField). */
function element(tag) {
  return {
    tag, className: '', style: { cssText: '' }, attrs: {}, children: [], parent: null,
    setAttribute(k, v) { this.attrs[k] = v; },
    appendChild(node) { node.parent?.children.splice(node.parent.children.indexOf(node), 1); node.parent = this; this.children.push(node); },
    remove() { if (this.parent) { this.parent.children.splice(this.parent.children.indexOf(this), 1); this.parent = null; } },
  };
}

/** The app store as fieldHost reads it: get / subscribe, and `set` for the test. */
function appStore(state) {
  const subs = new Set();
  return { get: () => state, subscribe(fn) { subs.add(fn); return () => subs.delete(fn); }, set(next) { state = next; for (const fn of [...subs]) fn(state); }, subs };
}

function fixture({ slowApp = false, page = false } = {}) {
  const timers = new Map(), requests = [], fallbacks = [], warnings = [], mounts = [];
  const body = element('body');
  const warmers = [];
  const store = appStore({ room: null, match: { public: null } });
  let appArrives = null;
  let timerId = 0;
  const unrelated = { name: 'unrelated' };
  const host = {
    children: [unrelated],
    get firstChild() { return this.children[0] || null; },
    appendChild(node) { this.children.push(node); },
    removeChild(node) { const i = this.children.indexOf(node); if (i >= 0) this.children.splice(i, 1); },
  };
  function view(name, valid = true) {
    const node = { name };
    host.appendChild(node);
    return {
      ...(valid ? Object.fromEntries(METHODS.map((k) => [k, () => {}])) : {}),
      node, destroyCalls: 0,
      destroy() { this.destroyCalls++; host.removeChild(node); },
    };
  }
  const context = vm.createContext({
    AbortController, DOMException, URLSearchParams, Promise,
    console: { warn: (...args) => warnings.push(args) },
    audio: {}, data: { get(name) { return page && name === 'assets' ? {} : null; }, lookup: (kind, id) => ({ kind, id, rows: [] }) },
    settingsStore: { get() { return {}; } }, noteRender: () => {},
    store, beforeBattle: (fn) => { warmers.push(fn); return () => {}; },
    ...(page ? { document: { body, createElement: element } } : {}),
    mountTimer() { const m = { steps: [], kind: null, late: [] }; mounts.push(m); return { step: (n) => m.steps.push(n), late: (n) => m.late.push(n), done: (k) => { m.kind ??= k; } }; },
    setTimeout(fn) { timers.set(++timerId, fn); return timerId; },
    clearTimeout(id) { timers.delete(id); },
    importAssets: async () => null,
    importApp: async () => {
      if (slowApp) await new Promise((resolve) => { appArrives = resolve; });
      return {
        createFieldView(_host, opts) {
          // Deliberately ignore cancellation: the host must still dispose a factory's late return value.
          return new Promise((resolve, reject) => requests.push({ resolve, reject, signal: opts.signal, deadline: opts.deadline, timing: opts.timing, parked: opts.parked }));
        },
      };
    },
    createFallbackView() {
      const fallback = view('fallback');
      fallbacks.push({ view: fallback, rendererAborted: requests.at(-1)?.signal?.aborted });
      return fallback;
    },
  });
  vm.runInContext(source + '\nglobalThis.mount = mountFieldView;', context, { filename: sourcePath.pathname });
  return {
    host, unrelated, timers, requests, fallbacks, warnings, view, mounts, body, store, warmers, context,
    mount: (signal) => context.mount(host, { signal }),
    mountLate: (signal) => context.mount(host, { signal, late: true }),
    arrive: () => appArrives(),
    timeout() { const fn = [...timers.values()].at(-1); assert.ok(fn, 'initialization has a deadline'); fn(); },
  };
}

function settled(promise) {
  const result = { state: 'pending', value: null };
  promise.then((value) => { result.state = 'fulfilled'; result.value = value; }, (error) => { result.state = 'rejected'; result.value = error; });
  return result;
}

test('successful initialization releases deadlines and cancellation listeners', async () => {
  const f = fixture(), controller = new AbortController();
  const pending = f.mount(controller.signal);
  await flush();
  const raw = f.view('engine');
  f.requests[0].resolve(raw);
  const mounted = await pending;
  assert.equal(mounted.kind, 'engine');
  assert.equal(f.timers.size, 0);
  assert.equal(getEventListeners(controller.signal, 'abort').length, 0);
  assert.equal(getEventListeners(f.requests[0].signal, 'abort').length, 0);
  mounted.destroy();
  assert.equal(raw.destroyCalls, 1);
});

test('the factory gets the race\'s own deadline, so its optional waits end before the timeout', async () => {
  const f = fixture();
  const t0 = Date.now();
  const pending = f.mount();
  await flush();
  const { deadline } = f.requests[0];
  assert.ok(deadline >= t0 + 12000 && deadline <= Date.now() + 12000, `deadline ${deadline - t0} ms after the mount`);
  f.requests[0].resolve(f.view('engine'));
  (await pending).destroy();
});

test('each engine attempt is timed for the report: its stages, then engine / fallback / cancelled', async () => {
  const f = fixture();
  const ok = f.mount();
  await flush();
  assert.equal(typeof f.requests[0].timing?.step, 'function', 'the factory gets the timer for its own stages');
  f.requests[0].resolve(f.view('engine'));
  (await ok).destroy();
  const late = f.mount();
  await flush();
  f.timeout();
  (await late).destroy();
  const controller = new AbortController();
  const gone = settled(f.mount(controller.signal));
  await flush();
  controller.abort();
  await flush();
  assert.equal(gone.state, 'rejected');
  assert.deepEqual(f.mounts.map((m) => [m.steps.join(','), m.kind]),
    [['store,engine', 'engine'], ['store,engine', 'fallback'], ['store,engine', 'cancelled']]);
});

test('cancelling a pending mount rejects without fallback and disposes a late result', async () => {
  const f = fixture(), controller = new AbortController();
  const result = settled(f.mount(controller.signal));
  await flush();
  controller.abort();
  await flush();
  assert.equal(result.state, 'rejected');
  assert.equal(result.value.name, 'AbortError');
  assert.equal(f.fallbacks.length, 0);
  assert.equal(f.warnings.length, 0);
  assert.equal(f.timers.size, 0);
  assert.equal(getEventListeners(controller.signal, 'abort').length, 0);
  const late = f.view('late');
  f.requests[0].resolve(late);
  await flush();
  assert.equal(late.destroyCalls, 1);
  assert.deepEqual(f.host.children, [f.unrelated]);
});

test('cancellation between factory resolution and mount continuation disposes the resolved view', async () => {
  const f = fixture(), controller = new AbortController();
  const result = settled(f.mount(controller.signal));
  await flush();
  const raw = f.view('settling');
  f.requests[0].resolve(raw);
  await Promise.resolve();
  controller.abort();
  await flush();
  assert.equal(result.state, 'rejected');
  assert.equal(result.value.name, 'AbortError');
  assert.equal(raw.destroyCalls, 1);
  assert.equal(f.fallbacks.length, 0);
  assert.equal(f.timers.size, 0);
  assert.deepEqual(f.host.children, [f.unrelated]);
});

test('an invalid renderer API is disposed and aborted before fallback mounts', async () => {
  const f = fixture();
  const pending = f.mount();
  await flush();
  const invalid = f.view('invalid', false);
  f.requests[0].resolve(invalid);
  const fallback = await pending;
  assert.equal(fallback.kind, 'fallback');
  assert.equal(invalid.destroyCalls, 1);
  assert.equal(f.fallbacks[0].rendererAborted, true);
  assert.equal(f.timers.size, 0);
  assert.deepEqual(f.host.children, [f.unrelated, f.fallbacks[0].view.node]);
  fallback.destroy();
});

test('a timed-out factory returning late cannot remove a replacement view or unrelated children', async () => {
  const f = fixture();
  const first = f.mount();
  await flush();
  f.timeout();
  const fallback = await first;
  assert.equal(fallback.kind, 'fallback');
  fallback.destroy();
  const replacementPending = f.mount();
  await flush();
  const replacement = f.view('replacement');
  f.requests[1].resolve(replacement);
  const mounted = await replacementPending;
  const late = f.view('late');
  f.requests[0].resolve(late);
  await flush();
  assert.equal(late.destroyCalls, 1);
  assert.equal(replacement.destroyCalls, 0);
  assert.equal(f.fallbacks[0].rendererAborted, true);
  assert.equal(f.timers.size, 0);
  assert.deepEqual(f.host.children, [f.unrelated, replacement.node]);
  mounted.destroy();
});

// ---- `late` (the game screen's hook): an engine that only ran out of time keeps loading behind the simplified view ----

test('late: a factory that runs out of time keeps loading; the fallback carries the engine once it arrives', async () => {
  const f = fixture(), controller = new AbortController();
  const pending = f.mountLate(controller.signal);
  await flush();
  f.timeout();
  const fallback = await pending;
  assert.equal(fallback.kind, 'fallback');
  assert.equal(typeof fallback.upgrade?.then, 'function', 'the fallback carries the late engine');
  assert.equal(f.requests[0].signal.aborted, false, 'the engine attempt is not cancelled');
  assert.equal(f.fallbacks[0].rendererAborted, false);
  f.requests[0].timing.step('setup'); // a stage after the race was lost is not the race's
  const raw = f.view('engine');
  f.requests[0].resolve(raw);
  const engine = await fallback.upgrade;
  assert.equal(engine.kind, 'engine');
  assert.ok(engine.raw === raw, 'the engine view of this attempt');
  assert.deepEqual([f.mounts[0].steps.join(','), f.mounts[0].kind, f.mounts[0].late.join(',')], ['store,engine', 'fallback', 'engine']);
  assert.equal(getEventListeners(controller.signal, 'abort').length, 0, 'handed over: the caller owns it now');
  controller.abort();
  await flush();
  assert.equal(raw.destroyCalls, 0, 'cancelling the old mount does not destroy the handed-over engine');
  fallback.cancelUpgrade();
  assert.equal(f.requests[0].signal.aborted, false, 'nor does a late cancelUpgrade');
  fallback.destroy();
  engine.destroy();
  assert.deepEqual(f.host.children, [f.unrelated]);
});

test('late: an engine import that runs out of time starts the factory when it lands, with a fresh budget', async () => {
  const f = fixture({ slowApp: true });
  const pending = f.mountLate();
  await flush();
  f.timeout();
  const fallback = await pending;
  assert.equal(fallback.kind, 'fallback');
  assert.equal(f.requests.length, 0);
  const t0 = Date.now();
  f.arrive();
  await flush();
  assert.equal(f.requests.length, 1, 'the factory starts once the import is in');
  assert.ok(f.requests[0].deadline >= t0 + 12000, 'its optional waits get a full budget again');
  const raw = f.view('engine');
  f.requests[0].resolve(raw);
  assert.ok((await fallback.upgrade).raw === raw);
  fallback.destroy();
  raw.destroy();
});

test('late: cancelled before the engine arrives (unmount, cancelUpgrade, a failing factory) → no engine, nothing left behind', async () => {
  for (const how of ['abort', 'cancel', 'reject', 'invalid']) {
    const f = fixture(), controller = new AbortController();
    const pending = f.mountLate(controller.signal);
    await flush();
    f.timeout();
    const fallback = await pending;
    if (how === 'abort') controller.abort();
    if (how === 'cancel') fallback.cancelUpgrade();
    if (how === 'reject') f.requests[0].reject(new Error('boom'));
    if (how === 'invalid') f.requests[0].resolve(f.view('invalid', false));
    await flush();
    if (how === 'abort' || how === 'cancel') {
      assert.equal(f.requests[0].signal.aborted, true, how);
      const late = f.view('late');
      f.requests[0].resolve(late);
      await flush();
      assert.equal(late.destroyCalls, 1, `${how}: a view returned after cancellation is disposed`);
    }
    assert.equal(await fallback.upgrade, null, how);
    assert.equal(getEventListeners(controller.signal, 'abort').length, 0, how);
    fallback.destroy();
    assert.deepEqual(f.host.children, [f.unrelated], how);
  }
});

test('late: an engine that fails outright still mounts the plain fallback, without an upgrade', async () => {
  const f = fixture();
  const pending = f.mountLate();
  await flush();
  f.requests[0].reject(new Error('no WebGL'));
  const fallback = await pending;
  assert.equal(fallback.kind, 'fallback');
  assert.equal(fallback.upgrade, undefined);
  assert.equal(f.requests[0].signal.aborted, true);
  fallback.destroy();
});

// ---- made ahead (prewarmField): the steps before BATTLE_CHECK mount the match's field view, the match screen takes it ----

const inMatch = (code, stageId = 'level_a') => ({ room: { code, inMatch: true }, match: { public: { phase: 'DIY_CHOOSE', stageId } } });

test('made ahead: one parked mount per match in a hidden holder, its stage set; leaving the match throws it away', async () => {
  const f = fixture({ page: true });
  assert.equal(f.warmers.length, 1, 'the module registers its warmer for the steps before BATTLE_CHECK');
  assert.ok(f.warmers[0] === f.context.prewarmField, 'the warmer is prewarmField');
  f.store.set(inMatch('R1'));
  f.warmers[0](f.store.get());
  f.warmers[0](f.store.get()); // every store change in those steps: the same match is made once
  await flush();
  assert.equal(f.requests.length, 1);
  assert.equal(f.requests[0].parked, true, 'the engine view starts parked (render/app.js park)');
  const holder = f.body.children[0];
  assert.ok(holder && /visibility:hidden/.test(holder.style.cssText) && /pointer-events:none/.test(holder.style.cssText), 'out of sight, untouchable');
  const raw = f.view('engine');
  const stages = [];
  raw.setStage = (st) => stages.push(st);
  f.requests[0].resolve(raw);
  await flush();
  assert.deepEqual(stages.map((st) => st.id), ['level_a']);
  f.store.set({ room: { code: 'R1', inMatch: true }, match: { public: null } }); // m.public gone for a moment (a reconnect)
  await flush();
  assert.equal(raw.destroyCalls, 0, 'a room still in its match keeps the view');
  f.store.set({ room: null, match: { public: null } }); // left the room
  await flush();
  assert.equal(raw.destroyCalls, 1, 'an untaken view of a match that is gone is destroyed');
  assert.equal(f.body.children.length, 0, 'and its holder removed');
  assert.equal(f.store.subs.size, 0, 'with its store watch');
});

test('made ahead: the match screen takes it (the host moves in, the mount as it is); another match\'s is thrown away', async () => {
  const f = fixture({ page: true });
  f.store.set(inMatch('R1'));
  f.context.prewarmField(f.store.get());
  await flush();
  const target = element('div');
  const taken = f.context.takeWarm(target);
  assert.ok(taken && target.children[0] === taken.host, 'the host is in the match screen\'s field');
  assert.equal(f.body.children.length, 0, 'the holder is gone');
  assert.equal(f.store.subs.size, 0, 'a taken view is the screen\'s: no store watch throws it away');
  assert.equal(f.context.takeWarm(element('div')), null, 'taken once');
  const raw = f.view('engine');
  f.requests[0].resolve(raw);
  const view = await taken.mount;
  assert.equal(view.kind, 'engine');
  view.destroy();

  f.context.prewarmField(f.store.get());
  await flush();
  f.store.set(inMatch('R2')); // another match before a screen took it
  await flush();
  assert.equal(f.requests[1].signal.aborted, true, 'the old match\'s mount is cancelled');
  assert.equal(f.context.takeWarm(element('div')), null);
});

test('made ahead: nothing without a page, the game data or the engine', async () => {
  const off = fixture();
  off.store.set(inMatch('R1'));
  assert.equal(off.warmers.length, 0, 'no page (node): no warmer');
  off.context.prewarmField(off.store.get());
  await flush();
  assert.equal(off.requests.length, 0);
});

test('made ahead: the player\'s pieces are set on it, not editable, again on each change until a screen takes it', async () => {
  const f = fixture({ page: true });
  const priv = { hand: [{ uid: 1, kind: 'chess', id: 'c1' }], board: [] };
  f.store.set({ ...inMatch('R1'), match: { public: { phase: 'INFO_CHECK', stageId: 'level_a' }, private: priv } });
  f.context.prewarmField(f.store.get());
  await flush();
  const raw = f.view('engine');
  const preps = [];
  raw.setPrep = (ps, o) => preps.push({ ps, editable: o?.editable });
  f.requests[0].resolve(raw);
  await flush();
  assert.equal(preps.length, 1, 'the mount sets the prep the steps before have (ui/fieldHost.js warmPrep: the pieces\' Spine models are read there, not on the VS screen\'s first frames)');
  assert.ok(preps[0].ps === priv && preps[0].editable === false, 'the player\'s m.private, not editable');
  f.context.prewarmField(f.store.get()); // another store change, the same m.private
  assert.equal(preps.length, 1, 'an unchanged m.private is not set again');
  const next = { ...priv, hand: [...priv.hand, { uid: 2, kind: 'chess', id: 'c2' }] };
  f.store.set({ ...f.store.get(), match: { ...f.store.get().match, private: next } });
  f.context.prewarmField(f.store.get());
  assert.ok(preps.length === 2 && preps[1].ps === next, 'a changed one is');
  f.context.takeWarm(element('div'));
  f.store.set({ ...f.store.get(), match: { ...f.store.get().match, public: { phase: 'BATTLE_CHECK', stageId: 'level_a' }, private: { ...next } } });
  await flush();
  assert.equal(preps.length, 2, 'a taken view is the screen\'s: it sets the prep itself');
});
