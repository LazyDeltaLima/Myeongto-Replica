// test/helpers/tileQuad.js — where a tile's top lands on screen (the camera tests; the renderer itself never asks this).

/**
 * Screen-space quad (4 projected corners, counter-clockwise from near-left) of a tile top at height z.
 * @param {import('../../public/js/render/projection.js').Camera} cam @param {number} row @param {number} col @param {number} [z] @param {number} [inset]
 */
export function tileQuad(cam, row, col, z = 0, inset = 0) {
  const a = 0.5 - inset;
  return [
    cam.project(col - a, row - a, z, { x: 0, y: 0, s: 0, depth: 0 }),
    cam.project(col + a, row - a, z, { x: 0, y: 0, s: 0, depth: 0 }),
    cam.project(col + a, row + a, z, { x: 0, y: 0, s: 0, depth: 0 }),
    cam.project(col - a, row + a, z, { x: 0, y: 0, s: 0, depth: 0 }),
  ];
}
