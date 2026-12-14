// tools/local-extract/fx_extract.py alive_end / switched_nodes (docs/rules/fx.md 「붙는 지점 크기·멈춤·끝 시간」 「살아 있다고
// 보는 입자계」, official client: the engine's ParticleSystem.AwakeFromLoad / Deactivate / IsAlive). A node a clip switches
// on plays its system from then, and only when it is playOnAwake; a node switched off clears and stops its system; the effect
// ends at the first moment no system of the first system's tree is alive. Before, a switched-on node counted from the play
// and a switched-off one to its own end. The prefab is faked (no UnityPy needed): the helpers read type trees only.

import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const TOOL = path.join(ROOT, 'tools/local-extract');
const PY = ['python3', 'python'].find((bin) => spawnSync(bin, ['--version']).status === 0);
const ENV = { ...process.env, PYTHONDONTWRITEBYTECODE: '1' };
const RULE = 'docs/rules/fx.md 「붙는 지점 크기·멈춤·끝 시간」';
const ACTIVE = 'attr:2086281974';   // crc32('m_IsActive')

/** Run python code with the extract tools on the path; returns the parsed JSON stdout, or { error }. */
function py(code) {
  const src = `import sys, json\nsys.path.insert(0, ${JSON.stringify(TOOL)})\n${code}`;
  const r = spawnSync(PY, ['-c', src], { encoding: 'utf8', env: ENV });
  return r.status === 0 ? JSON.parse(r.stdout) : { error: r.stderr };
}

// A fake prefab: nodes [name, parent, active, ps | null] where ps = { dur, life, loop?, awake?, emits? }; the first node
// with a system is a 5 s container unless given. alive_end(root, switched_nodes(clips, sms)) → JSON.
const FAKE = `
import fx_extract as f
class O:
    def __init__(s, pid, tree): s.path_id, s.t = pid, tree
    def read_typetree(s): return s.t
def ps_tree(p):
    return {'looping': int(p.get('loop', 0)), 'lengthInSec': p['dur'], 'startDelay': {'scalar': 0}, 'playOnAwake': int(p.get('awake', 1)),
            'InitialModule': {'startLifetime': {'scalar': p['life']}},
            'EmissionModule': {'enabled': int(p.get('emits', 1)), 'rateOverTime': {'scalar': 10}, 'm_Bursts': [], 'm_BurstCount': 0}}
class X(f.Extractor):
    def __init__(s, spec): s.spec = spec
    def monos(s, go): return [(f.PARTICLE_EFFECT_SCRIPT, b'', {})]
    def max_lifetime(s, root): return None
    def sub_delays(s, root, ids): return {}
    def fx_delay(s, g): return g.t.get('delay')
    def tree_nodes(s, root):
        nodes = [(O(100 + i, {'m_Name': n, 'm_IsActive': int(a), 'delay': (p or {}).get('delay')}), par,
                  O(200 + i, ps_tree(p)) if p and 'dur' in p else None) for i, (n, par, a, p) in enumerate(s.spec)]
        return nodes, {}
def alive(spec, clips=(), sms=()):
    return X(spec).alive_end(None, f.switched_nodes(list(clips), list(sms)))
`;
const step = (pairs) => [[-3.4e38, 0, 0, 0, pairs[0][1]], ...pairs.map(([t, v]) => [t, 0, 0, 0, v])];
const clip = (node, pairs, extra = {}) => ({ name: 'c', len: 3, loop: false, tracks: [{ node, prop: ACTIVE, type: 1, curves: [step(pairs)] }], ...extra });

function alive(spec, clips = [], sms = []) {
  const j = (v) => `json.loads(${JSON.stringify(JSON.stringify(v))})`;
  const got = py(`${FAKE}\nprint(json.dumps(alive(${j(spec)}, ${j(clips)}, ${j(sms)})))`);
  assert.ok(!got?.error, got?.error);
  return got;
}

describe('fx_extract.alive_end: when clips switch nodes on and off', { skip: !PY && 'no python3' }, () => {
  const box = ['fixed', 0, true, { dur: 1, life: 0, emits: 0 }];   // the first system: a 1 s container

  test('a node a clip switches on plays from then — its end counts from the switch, not from the play', () => {
    const spec = [['root', -1, true, null], box, ['late', 1, false, { dur: 1, life: 0.5 }]];
    assert.equal(alive(spec, [clip(2, [[0, 0], [0.8, 1]])]), 2.3, `0.8 + 1 + 0.5 (${RULE})`);
  });

  test('a moment nothing is alive ends it: a node switched on after the others ended never counts', () => {
    const spec = [['root', -1, true, null], box, ['late', 1, false, { dur: 1, life: 0.5 }]];
    assert.equal(alive(spec, [clip(2, [[0, 0], [2, 1]])]), 1, `the container ends at 1 s, the node comes on at 2 s (${RULE})`);
  });

  test('a system that is not playOnAwake does not play when its node is switched on', () => {
    const spec = [['root', -1, true, null], box, ['late', 1, false, { dur: 1, life: 0.5, awake: 0 }]];
    assert.equal(alive(spec, [clip(2, [[0, 0], [0.8, 1]])]), 1, `only the container (${RULE})`);
  });

  test('a node a clip switches off stops its system then — also a looping one', () => {
    const spec = [['root', -1, true, null], box, ['long', 1, true, { dur: 5, life: 1 }], ['loop', 1, true, { dur: 1, life: 1, loop: 1 }]];
    assert.equal(alive(spec, [clip(2, [[0, 1], [1.5, 0]]), clip(3, [[0, 1], [1.2, 0]])]), 1.5, `cut at 1.5 s and 1.2 s (${RULE})`);
    assert.equal(alive(spec, [clip(2, [[0, 1], [1.5, 0]])]), null, 'the looping one left on never ends');
  });

  test('a delayed branch (FxDelay switches its node on later) plays only a playOnAwake system, from its delay', () => {
    const spec = [['root', -1, true, null], box, ['d', 1, true, { dur: 1, life: 0.5, delay: 0.4 }]];
    assert.equal(alive(spec), 1.9);
    spec[2][3].awake = 0;
    assert.equal(alive(spec), 1);
  });

  test('a node whose switching time is unknown (looping clip, another state of a state machine) counts on from the play', () => {
    const spec = [['root', -1, true, null], box, ['late', 1, false, { dur: 1, life: 0.5 }]];
    assert.equal(alive(spec, [clip(2, [[0, 0], [0.8, 1]], { loop: true })]), 1.5, 'from 0: 1 + 0.5');
    const sm = { def: 0, states: [{ name: 'a', clip: 0 }, { name: 'b', clip: 1 }], trans: [], params: {}, node: 0 };
    assert.equal(alive(spec, [{ ...clip(2, [[0, 1]]), sm: 0 }, { ...clip(2, [[0, 0], [2, 1]]), sm: 0 }], [sm]), 1.5,
      'switched by two states: unknown');
    assert.equal(alive(spec, [{ ...clip(2, [[0, 0], [0.8, 1]]), sm: 0 }], [{ ...sm, states: [sm.states[0]] }]), 2.3,
      'the default state plays from the start: known');
  });

  test('switched_nodes keeps the clip times where the value crosses 0.5', () => {
    const got = py(`import fx_extract as f\nprint(json.dumps({str(k): v for k, v in f.switched_nodes(json.loads(${JSON.stringify(JSON.stringify([clip(4, [[0, 1], [0.5, 0], [1.25, 1]])]))}), []).items()}))`);
    assert.deepEqual(got, { 4: [4, [[0, true], [0.5, false], [1.25, true]]] });
  });
});
