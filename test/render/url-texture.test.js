// render/url-texture.js: the field's textures of an image address. PIXI starts the load of `Texture.from(url)` and drops
// its promise, so an image that did not arrive was an unhandled rejection (a 「发生意外错误」 per image for the player when
// the server went away under a match) and its empty texture stayed for the rest of the page. The real path (the real PIXI,
// the server killed while a match is on screen) is test/ui/leftovers.e2e.test.js 3.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { urlTexture, loadedTexture, textureFailed, RETRY_MS } from '../../public/js/render/url-texture.js';

/** The part of PIXI 7 used: textures cached by address, the load's promise kept by the resource. */
function pixi() {
  const TextureCache = {}, BaseTextureCache = {}, made = [];
  const from = (url) => {
    if (TextureCache[url]) return TextureCache[url];
    const base = { valid: false };
    const loading = new Promise((ok, no) => { base.arrive = () => { base.valid = true; ok(); }; base.fail = () => no({ type: 'error' }); });
    base.resource = { load: () => loading };
    const tex = { baseTexture: base, url };
    made.push(tex);
    BaseTextureCache[url] = base;
    return (TextureCache[url] = tex);
  };
  return { made, utils: { TextureCache, BaseTextureCache }, Texture: { from, removeFromCache: (u) => delete TextureCache[u] },
    BaseTexture: { removeFromCache: (u) => delete BaseTextureCache[u] } };
}
const tick = () => new Promise((r) => setImmediate(r));

test('a failed load is taken (no unhandled rejection) and its address forgotten: the next ask loads again', async () => {
  const P = pixi();
  const unhandled = [];
  const on = (e) => unhandled.push(e);
  process.on('unhandledRejection', on);
  try {
    const a = urlTexture(P, '/a.png');
    assert.ok(urlTexture(P, '/a.png') === a, 'one texture per address');
    a.baseTexture.fail();
    await tick(); await tick();
    assert.equal(unhandled.length, 0, 'the rejection of a failed image reached the page');
    assert.deepEqual([Object.keys(P.utils.TextureCache), Object.keys(P.utils.BaseTextureCache)], [[], []]);
    const b = urlTexture(P, '/a.png');
    assert.ok(b !== a, 'a fresh load');
    b.baseTexture.arrive();
    await tick();
    assert.ok(urlTexture(P, '/a.png') === b, 'a loaded image stays');
  } finally { process.off('unhandledRejection', on); }
});

test('loadedTexture: null until loaded; after a failure asked for again, each time after a longer wait', async () => {
  const P = pixi(), url = '/ring.png', now0 = performance.now;
  let t = 1000;
  performance.now = () => t;
  try {
    assert.equal(loadedTexture(P, null), null);
    for (let i = 0; i < 3; i++) assert.equal(loadedTexture(P, url), null);
    assert.equal(P.made.length, 1, 'asked for once while it loads');
    assert.equal(textureFailed(url), false);
    for (const [n, wait] of [[1, RETRY_MS], [2, 2 * RETRY_MS]]) {
      P.made[n - 1].baseTexture.fail();
      await tick();
      assert.equal(textureFailed(url), true);
      t += wait - 1;
      loadedTexture(P, url);
      assert.equal(P.made.length, n, 'not before the wait is over');
      t += 1;
      assert.equal(loadedTexture(P, url), null);
      assert.equal(P.made.length, n + 1);
      assert.equal(textureFailed(url), true, 'still failed while the second try loads: the caller keeps its stand-in');
    }
    P.made[2].baseTexture.arrive();
    assert.ok(loadedTexture(P, url) === P.made[2]);
    assert.equal(textureFailed(url), false);
  } finally { performance.now = now0; }
});
