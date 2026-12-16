import {
  W,
  H,
  SEA,
  PLAIN,
  PEAK,
  FOREST,
  RIVER,
  cell,
  random,
  type World,
  type Point,
  clamp,
} from './model'

// Integer hash and continuous value noise share no mutable state with the economy.
export function hash(x: number, y: number, seed: number) {
  let h = Math.imul(x, 374761393) + Math.imul(y, 668265263) + Math.imul(seed, 1274126177)
  h = Math.imul(h ^ (h >>> 13), 1274126177)
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296
}
const blend = (a: number, b: number, t: number) => a + (b - a) * t * t * (3 - 2 * t)
export function noise(x: number, y: number, seed: number) {
  const i = Math.floor(x),
    j = Math.floor(y),
    t = x - i
  return blend(
    blend(hash(i, j, seed), hash(i + 1, j, seed), t),
    blend(hash(i, j + 1, seed), hash(i + 1, j + 1, seed), t),
    y - j,
  )
}
export function geography(w: World): Point[] {
  const s = w.seed,
    f = () => random(w) * 2 - 1
  const sites = [
    { x: 55, y: 46 },
    { x: 97, y: 44 },
    { x: 81, y: 63 },
  ]
  if (s !== 8104)
    for (const p of sites) {
      p.x += Math.round(f() * 6)
      p.y += Math.round(f() * 4)
    }
  const bumps = [
    [54, 44, 24, 16],
    [91, 35, 27, 17],
    [83, 63, 26, 15],
    [41, 64, 16, 10],
    [106, 62, 18, 14],
    [63, 25, 20, 13],
  ]
  for (let j = 0; j < 20; j++)
    bumps.push([W / 2 + f() * 60, H / 2 + f() * 39, 6 + random(w) * 11, 4 + random(w) * 10])
  const ridges = [
    [72, 31, 9, 5],
    [109, 56, 7, 5],
    [43, 55, 7, 4],
    [97, 73, 6, 6],
    [51, 30, 6, 5],
  ]
  for (let j = 0; j < 13; j++)
    ridges.push([W / 2 + f() * 61, H / 2 + f() * 41, 3 + random(w) * 8, 3 + random(w) * 5])
  const phase = s === 8104 ? 0 : f() * 6
  for (let y = 0; y < H; y++)
    for (let x = 0; x < W; x++) {
      const i = cell(x, y),
        n = (scale: number, k: number) => (noise(x / scale, y / scale, s + k) - 0.5) * 2
      const dx = n(9, 8) * 3 + n(3, 10) * 1.3,
        dy = n(7, 11) * 3 + n(3, 23) * 1.2
      const field = (l: number[][]) =>
        Math.min(...l.map(([a, b, r, t]) => ((x + dx - a) / r) ** 2 + ((y + dy - b) / t) ** 2))
      const d = Math.min(...sites.map((p) => Math.hypot(p.x - x, p.y - y)))
      const outer = Math.min(x, y, W - x - 1, H - y - 1) < 3
      const shore = field(bumps) + n(11, 70) * 0.45 + n(3, 51) * 0.13
      const inlet = Math.min(
        Math.hypot((x + dx - 33) / 11, (y + dy - 44) / 18),
        Math.hypot((x + dx - 121) / 13, (y + dy - 50) / 22),
        Math.hypot((x + dx - 52) / 15, (y + dy - 75) / 12),
      )
      if (outer || (d > 9 && (shore > 1 || inlet < 1 + n(5, 73) * 0.16))) {
        w.tiles[i] = SEA
        continue
      }
      const riverX =
        71 +
        Math.sin(y * 0.28 + phase) * 3 +
        Math.sin(y * 0.54 + 1) * 1.6 -
        clamp(y - 49, 0, 20) * 0.4
      const branch = 53 + Math.sin(x * 0.29 + phase) * 2.1 + Math.cos(x * 0.6) * 0.86
      if (
        d > 7.5 &&
        ((y >= 32 && Math.abs(x - riverX) < 1.45 + n(5, 98) * 0.38 + Math.max(0, y - 52) * 0.122) ||
          (x >= riverX && Math.abs(y - branch) < 1.26 + n(6, 87) * 0.32))
      ) {
        w.tiles[i] = RIVER
        continue
      }
      const ridge = field(ridges)
      const floodplain =
        (y > 34 && Math.abs(x - riverX) < 5.4) || (x > riverX && Math.abs(y - branch) < 4.5)
      w.tiles[i] =
        d < 6.15 + Math.max(0, n(4, 3) * 2.65)
          ? PLAIN
          : !floodplain && ridge < 0.65 + n(4, 8) * 0.28 && d > 8
            ? PEAK
            : n(6, 91) + n(2.6, 42) * 0.48 + n(15, 77) * 0.28 > 0.23
              ? FOREST
              : PLAIN
    }
  // Nearby outcrops and groves let the founding towns supply their first buildings.
  for (const p of sites) {
    for (const [type, dx] of [
      [PEAK, -1],
      [FOREST, 1],
    ]) {
      const near = (x: number, y: number) => Math.hypot(x - p.x, y - p.y)
      if (w.tiles.some((v, i) => v === type && near(i % W, Math.floor(i / W)) < 10)) continue
      for (let j = 0; j < 3; j++) {
        const i = cell(p.x + dx * (8 + (j % 2)), p.y + 1 + Math.floor(j / 2))
        if (
          w.tiles[i] === PLAIN &&
          sites.every((site) => Math.hypot(site.x - (i % W), site.y - Math.floor(i / W)) >= 6.15)
        )
          w.tiles[i] = type
      }
    }
  }
  return sites
}
