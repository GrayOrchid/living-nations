import { W, H, PEAK, FOREST, cell, water, pos, type World } from '../sim/model'
import { indexFor, path } from '../sim/paths'
import { noise } from '../sim/map'
import { surface, rng, box, oval, line, type Ctx } from './pixel'
import { pine, oak, rock, mountain } from './nature'
export const T = 12
export const px = (i: number) => Math.round(i * T + T / 2)
const width = W * T,
  height = H * T

// Chamfer distance (3 units per pixel) gives the coast and water bands a shared contour.
function distanceField(mask: Uint8Array, target: number) {
  const d = mask.map((v) => (v === target ? 0 : 240))
  for (let i = width + 1; i < d.length; i++)
    d[i] = Math.min(
      d[i],
      d[i - 1] + 3,
      d[i - width] + 3,
      d[i - width - 1] + 4,
      d[i - width + 1] + 4,
    )
  for (let i = d.length - width - 2; i >= 0; i--)
    d[i] = Math.min(
      d[i],
      d[i + 1] + 3,
      d[i + width] + 3,
      d[i + width + 1] + 4,
      d[i + width - 1] + 4,
    )
  return d
}
export type TerrainData = Pick<World, 'tiles' | 'seed'>
export function raster(w: TerrainData) {
  const r = rng(w.seed)
  const mask = new Uint8Array(width * height)
  const ground = w.tiles.map((t) => (water(t) ? 0 : 1))
  for (let y = 0; y < height; y++)
    for (let x = 0; x < width; x++) {
      const u = x / T - 0.5,
        v = y / T - 0.5
      const a = Math.floor(u),
        b = Math.floor(v),
        p = u - a,
        q = v - b,
        i = cell(a, b)
      const value =
        (ground[i] * (1 - p) + ground[i + 1] * p) * (1 - q) +
        (ground[i + W] * (1 - p) + ground[i + W + 1] * p) * q
      mask[x + y * width] =
        value > 0.5 + Math.sin(x * 0.71 + y * 0.38) * 0.06 + Math.sin(y * 0.97 - x * 0.42) * 0.045
          ? 1
          : 0
    }
  const ocean = distanceField(mask, 1),
    beach = distanceField(mask, 0)
  const out = new Uint32Array(width * height)
  const palette = [
    '#1768ac',
    '#187abe',
    '#188cce',
    '#1e9eda',
    '#25b5de',
    '#3ecddd',
    '#70e2dd',
    '#c5f8e9',
    '#ffeda9',
    '#efd281',
    '#cb9558',
    '#976340',
    '#88c849',
    '#91cf50',
    '#9ed652',
    '#acdb5d',
    '#7cbe42',
    '#71b640',
    '#aedc5c',
  ].map((s) => {
    const u = parseInt(s.slice(1), 16)
    return 0xff000000 + (u >> 16) + (u & 0xff00) + ((u & 255) << 16)
  })
  for (let y = 0; y < height; y++)
    for (let x = 0; x < width; x++) {
      const i = x + y * width,
        b = beach[i],
        a = ocean[i]
      let k = 0
      if (a) {
        const f = a + 4 * Math.sin(x * 0.13 + y * 0.19) + 2 * Math.cos(x * 0.31 - y * 0.2)
        k =
          a <= 4
            ? 7
            : f < 13
              ? 6
              : f < 23
                ? 5
                : f < 43
                  ? 4
                  : f < 82
                    ? 3
                    : f < 133
                      ? 2
                      : f < 200
                        ? 1
                        : 0
        if (a <= 9 && r() < 0.32) k = 7
      } else {
        const edge = b + 2.8 * Math.sin(x * 0.23 + y * 0.08) + 3.6 * Math.cos(y * 0.25 + x * 0.06)
        const cliff = !mask[i + width * 2] && b < 7
        if (cliff) k = r() < 0.2 ? 10 : 11
        else if (b < 5) k = 10
        else if (edge < 17) k = r() < 0.07 ? 9 : 8
        else if (edge < 22) k = 9
        else {
          const patch =
            noise(x / 50, y / 50, w.seed + 5) +
            0.46 * noise(x / 14, y / 14, w.seed + 10) +
            r() * 0.064
          k =
            patch < 0.34
              ? 17
              : patch < 0.51
                ? 16
                : patch < 0.71
                  ? 12
                  : patch < 0.93
                    ? 13
                    : patch < 1.17
                      ? 14
                      : 15
          if (edge < 25) k = 16
        }
      }
      out[i] = palette[k]
    }
  return { pixels: out.buffer, beach, ocean }
}
export function baseMap(w: TerrainData, data = raster(w)) {
  const c = surface(width, height),
    r = rng(w.seed + 819)
  const { pixels, beach, ocean } = data
  c.putImageData(new ImageData(new Uint8ClampedArray(pixels), width, height), 0, 0)
  for (let j = 0; j < 32000; j++) {
    const x = Math.floor(r() * width),
      y = Math.floor(r() * height),
      i = x + y * width
    if (beach[i] > 26) {
      const col = r() < 0.5 ? '#598e384f' : '#e0f7807a'
      box(c, col, x, y, r() * 2 + 1)
      box(c, col, x + 2, y - 1)
      if (r() < 0.4) {
        box(c, col, x, y - 1, 1, 1)
        box(c, col, x - 1, y - 2)
      }
      if (r() < 0.039) {
        const flower = r() > 0.5 ? '#fffac1' : '#ffb83e'
        for (let k = 0; k < 4; k++) {
          const a = x + r() * 7,
            b = y + r() * 5
          box(c, '#599c39', a, b, 1, 2)
          box(c, flower, a, b - 1, 2)
        }
      }
    } else if (ocean[i] > 15) {
      const col = r() < 0.25 ? '#a0f5ff96' : r() < 0.5 ? '#56dbf656' : '#125ba228'
      const l = 1 + Math.floor(r() * 5)
      box(c, col, x, y, l)
      if (r() > 0.65) box(c, col, x + l + 1, y - 1, 2)
    } else if (beach[i] > 8) box(c, '#b17f3e7a', x, y, 1 + r())
  }
  return c.canvas
}
function roads(w: World, c: Ctx) {
  const ix = indexFor(w),
    r = rng(391)
  for (const col of ['#ad954c', '#e7c674', '#efd28a']) {
    for (const b of w.buildings) {
      const n = w.nations[b.nation],
        nodes = path(ix, cell(b.x, b.y))
      if (ix.owner[cell(b.x, b.y)] !== n.id) continue
      nodes.push(cell(n.x, n.y))
      for (let i = 0; i < nodes.length - 1; i++) {
        const a = pos(nodes[i]),
          d = pos(nodes[i + 1])
        for (let j = 0; j <= T; j++) {
          const x = px(a.x) + j * (d.x - a.x),
            y = px(a.y) + j * (d.y - a.y) + 5
          const l = col === '#ad954c' ? 4 : col === '#efd28a' ? 2 : 3
          box(c, col, x - l, y - l, 2 * l + 1, 2 * l + 1)
          if (r() < 0.6) box(c, col, x + r() * l * 2 - l, y + (r() < 0.5 ? -l - 1 : l + 1), 2)
        }
      }
    }
  }
  for (const b of w.buildings) {
    const x = px(b.x),
      y = px(b.y)
    oval(c, '#dbb661', x, y + 5, 10, 4)
    if (b.kind === 'house') {
      const k = b.id % 2 === 0 ? -14 : 8
      line(c, '#5e422a', x + k, y + 6, x + k + 6, y + 6, 2)
      for (let i = 0; i < 8; i += 3) {
        box(c, '#7c4c2b', x + k + i, y + 4, 2, 5)
        box(c, '#ffcf80', x + k + i, y + 4, 1, 3)
      }
    }
  }
}
export function decor(w: World) {
  const c = surface(width, height),
    r = rng(w.seed + 3)
  roads(w, c)
  const blocked = new Set<number>()
  for (const b of w.buildings) {
    for (let j = -1; j <= 1; j++) for (let k = -1; k <= 1; k++) blocked.add(cell(b.x + j, b.y + k))
  }
  const peaks = new Set<number>()
  for (let y = 1; y < H - 1; y++)
    for (let x = 1; x < W - 1; x++) {
      const i = cell(x, y),
        tile = w.tiles[i],
        a = px(x) + Math.floor(r() * 9) - 4,
        b = px(y) + Math.floor(r() * 7) - 2,
        seed = Math.floor(r() * 123455)
      if (blocked.has(i) || water(tile)) continue
      if (tile === PEAK) {
        const dense = [i + 1, i - 1, i + W, i - W].every((t) => w.tiles[t] === PEAK)
        if (!peaks.has(i) && r() < (dense ? 0.68 : 0.38)) {
          const h = (dense ? 23 : 11) + Math.floor(r() * (dense ? 24 : 11))
          mountain(c, a, b, seed, h)
          for (let v = 0; v <= Math.floor(h / 20); v++)
            for (let u = -1; u <= 1; u++) peaks.add(i + u + W * v)
        } else if (!peaks.has(i)) rock(c, a, b, 3 + Math.floor(r() * 4))
      } else if (tile === FOREST) {
        oval(c, '#427e3a58', a, b, 9, 4)
        if (water(w.tiles[i - W]) || water(w.tiles[i - W * 2])) {
          if (r() < 0.7) oak(c, a, b + 4, seed, 0.59)
          continue
        }
        const deciduous = noise(x / 7, y / 7, w.seed + 61) + r() * 0.33 > 0.85
        if (r() < 0.88) (deciduous ? oak : pine)(c, a, b + 3, seed, 0.8 + r() * 0.52)
        else rock(c, a, b + 3, 2)
      } else if (r() < 0.028) rock(c, a, b, 2 + Math.floor(r() * 2))
      else if (r() < 0.048) {
        oval(c, '#3f8333', a, b, 3, 2)
        oval(c, '#65ab2b', a - 1, b - 1, 2, 1)
        box(c, '#bfe04a', a - 2, b - 2, 2)
      }
    }
  return c.canvas
}
export function boundaries(w: World) {
  const c = surface(width, height)
  const ix = indexFor(w)
  for (const n of w.nations) {
    for (const i of ix.districts[n.id].tiles) {
      const { x, y } = pos(i)
      box(c, n.color + '12', x * T, y * T, T, T)
      for (const off of [-1, 1, -W, W]) {
        if (ix.owner[i + off] === n.id) continue
        const a = x * T + (off === 1 ? T : 0),
          b = y * T + (off === W ? T : 0)
        const u = Math.abs(off) === W
        box(c, '#20273755', a - 1, b - 1, u ? T : 3, u ? 3 : T)
        box(c, n.color, a - 1, b - 1, u ? T - 2 : 2, u ? 2 : T - 2)
      }
    }
  }
  return c.canvas
}
