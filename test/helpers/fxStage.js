// test/helpers/fxStage.js — a stage for the effect layer that draws nothing (createFxLayer `stage`, render/fxgame.js FxStage):
// the layer loads its prefabs, makes its FxInstances and runs its whole update() in node, no page and no WebGL.

/** The canvas's renderer: it answers the layer's calls, brings the world matrices up to date as three.js does, counts its draws. */
const renderer = (scenes) => ({
  info: { programs: [], memory: { textures: 0, geometries: 0 }, render: { calls: 0 } },
  autoClear: true, ratio: 1, w: 0, h: 0, draws: 0,
  getPixelRatio() { return this.ratio; }, setPixelRatio(r) { this.ratio = r; },
  getSize(v) { return v.set(this.w, this.h); }, setSize(w, h) { this.w = w; this.h = h; },
  render(scene, camera) {
    if (scene.matrixWorldAutoUpdate) scene.updateMatrixWorld();
    camera.updateMatrixWorld();
    scenes.add(scene);
    this.draws++;
  },
  compile() {}, dispose() {}, forceContextLoss() {}, getContext: () => ({ flush() {} }),
});

/**
 * One stage for one layer at a time.
 * `canvases` = the layer's { under, over } now (each with its `renderer`); `lose(side)` = that canvas loses its context;
 * `shown()` = the effects on the stage since the last drawn frame, by their prefab names: [{ name, x, y, z }].
 */
export function nullStage() {
  const canvases = {}, lost = {}, scenes = new Set();
  return {
    ready: async () => true,
    canvas(THREE, { side }, onLost) {
      lost[side] = onLost;
      return (canvases[side] = { canvas: { style: {}, remove() {}, getBoundingClientRect: () => ({ left: 0, top: 0, width: 1280, height: 720 }) }, renderer: renderer(scenes), scene: new THREE.Scene(), n: 0 });
    },
    canvases,
    lose: (side) => lost[side](),
    shown: () => [...scenes].flatMap((s) => s.children).filter((o) => o.name).map((o) => ({ name: o.name, x: o.position.x, y: o.position.y, z: o.position.z })),
  };
}

/** three.js's image loader makes an <img>: one that never loads. Returns the function that takes the stub off again. */
export function stubImages() {
  const was = Object.getOwnPropertyDescriptor(globalThis, 'document');
  Object.defineProperty(globalThis, 'document', { configurable: true, writable: true, value: { createElementNS: () => ({ style: {}, addEventListener() {}, removeEventListener() {} }) } });
  return () => { if (was) Object.defineProperty(globalThis, 'document', was); else delete globalThis.document; };
}
