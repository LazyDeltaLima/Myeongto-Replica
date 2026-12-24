// render/penLabels.js — the word under a figure of the enemy preview pen that a 临界 card touched (feat, maintainer
// decisions 2026-12-24; docs/rules/ui.md 「임계 적 미리보기」): 「追加」 on a unit the card added, 「换入」 on an enemy it
// put in another's place, 「赋予」 on an enemy that carries its effect — a word, not an emblem. The official game has no
// such cards, so the label is ours: a plate in the mode's colour with the word in white, under the figure's feet.
//
// Drawn every frame for up to 50 figures (docs/rules/render.md 「함정」 매 프레임 그리기): one rasterised Text per word,
// shared by every label that shows it (a Sprite of its texture over a tinted white Sprite — both batch), nothing made
// or measured in the frame, and nothing touched at all while the pen is hidden.

/** Sizes in HUD units (render/hud-bars.js hudUnit) and in the word's own font size. */
export const PEN_LABEL = Object.freeze({
  font: 14,       // HUD units
  minPx: 11,      // CSS px: the smallest the word may get (a phone)
  raster: 28,     // px the word is rasterised at
  padX: 0.5,      // × the font size, each side
  line: 1.5,      // plate height × the font size
  drop: 0.12,     // below the figure's foot point, × its screen scale (a tile's px)
});
const STYLE = Object.freeze({ fontFamily: '"Noto Sans KR", "Noto Sans SC", sans-serif', fontSize: PEN_LABEL.raster, fontWeight: '700', fill: '#ffffff' });

/** CSS px of the word for a HUD unit `u`. @param {number} u */
export const penLabelPx = (u) => Math.max(PEN_LABEL.minPx, PEN_LABEL.font * u);

/**
 * @typedef {{ destroyed?: unknown, culled?: unknown, placed?: unknown, root?: { visible?: boolean } | null,
 *   screen: { x: number, y: number, s: number } }} LabelView a pen figure's view (render/units.js UnitView)
 */

/**
 * @param {typeof PIXI} P @param {PIXI.Container | null | undefined} layer a layer in screen space (the HUD's)
 * @param {{ color?: number }} [opts] the plate's colour
 */
export function createPenLabels(P, layer, { color = 0x1b1b1b } = {}) {
  const root = new P.Container();
  layer?.addChild?.(root);
  /** @type {Map<string, PIXI.Text>} */
  const words = new Map();
  /** @type {Array<{ view: LabelView, c: PIXI.Container, plate: PIXI.Sprite, word: string }>} */
  const items = [];
  let shown = false;
  /** @param {string} word */
  const textOf = (word) => {
    let t = words.get(word);
    if (!t) {
      t = new P.Text(word, { ...STYLE });
      t.updateText(false);
      words.set(word, t);
    }
    return t;
  };
  /** @param {PIXI.Sprite} plate @param {string} word */
  const sizePlate = (plate, word) => {
    plate.width = textOf(word).width + 2 * PEN_LABEL.padX * PEN_LABEL.raster;
    plate.height = PEN_LABEL.line * PEN_LABEL.raster;
  };
  return {
    get size() { return items.length; },
    /** A label of `word` under `view`. @param {LabelView} view @param {string} word */
    add(view, word) {
      const c = new P.Container();
      const plate = new P.Sprite(P.Texture.WHITE);
      plate.anchor.set(0.5, 0);
      plate.tint = color;
      sizePlate(plate, word);
      const text = new P.Sprite(textOf(word).texture);
      text.anchor.set(0.5);
      text.position.set(0, (PEN_LABEL.line * PEN_LABEL.raster) / 2);
      c.addChild(plate, text);
      c.visible = false;
      root.addChild(c);
      items.push({ view, c, plate, word });
    },
    /**
     * Put every label under its figure. @param {number} u CSS px per HUD unit @param {boolean} hidden the pen is not shown
     */
    update(u, hidden) {
      if (hidden || !items.length) {
        if (shown) { for (const it of items) it.c.visible = false; shown = false; }
        return;
      }
      shown = true;
      const k = penLabelPx(u) / PEN_LABEL.raster;
      for (const { view: v, c } of items) {
        const on = !v.destroyed && !v.culled && !!v.placed && v.root?.visible !== false;
        c.visible = on;
        if (!on) continue;
        c.position.set(Math.round(v.screen.x), Math.round(v.screen.y + v.screen.s * PEN_LABEL.drop));
        c.scale.set(k);
      }
    },
    /** Redraw the words in place (a web font that landed after they were drawn) and fit the plates again. */
    refresh() {
      for (const t of words.values()) { try { t.updateText(false); } catch { /* keep the old glyphs */ } }
      for (const it of items) sizePlate(it.plate, it.word);
    },
    /** Drop every label (the pen is emptied); the words' textures stay. */
    clear() {
      for (const it of items) it.c.destroy({ children: true });
      items.length = 0;
      shown = false;
    },
    destroy() {
      this.clear();
      for (const t of words.values()) t.destroy(true);
      words.clear();
      root.destroy({ children: true });
    },
  };
}
