import { box, oval, line, poly, rng, shadow, type Ctx } from './pixel'
const pineTones = [
  ['#164641', '#1b5944', '#23734c', '#35944d', '#5bae47', '#97cd57'],
  ['#143f43', '#195147', '#1c684f', '#258357', '#42a858', '#80c963'],
  ['#13413e', '#19553e', '#227340', '#349444', '#6cb73d', '#a4d54d'],
]
export function pine(c: Ctx, x: number, y: number, seed: number, size = 1) {
  const r = rng(seed),
    t = pineTones[Math.floor(r() * 3)]
  const h = Math.round((14 + r() * 7) * size),
    w = Math.ceil(h * 0.34)
  oval(c, shadow, x + 2, y, w + 1, 2)
  box(c, '#493526', x - 1, y - 4, 3, 5)
  box(c, '#a26a34', x - 1, y - 2, 1, 2)
  for (let i = 0; i < 3; i++) {
    const a = Math.round(y - h * (0.16 + i * 0.23)),
      b = Math.round(y - h * (0.64 + i * 0.18))
    const left = Math.round(w * (1 - i * 0.22)),
      right = left - 1 + (seed % 2)
    poly(
      c,
      t[0],
      x - left,
      a,
      x,
      b - 1,
      x + right,
      a,
      x + right - 2,
      a + 1,
      x,
      a + 2,
      x - left + 1,
      a + 1,
    )
    poly(c, t[2], x - left + 1, a - 1, x, b, x + right - 1, a - 1, x, a + 1)
    poly(c, t[3], x - left + 1, a - 1, x, b, x + 1, a - 2, x - 1, a - 1, x - 3, a - 2)
    line(c, t[4], x - left + 1, a - 1, x, b)
    for (let j = 0; j < left; j++) {
      const k = Math.floor(r() * left)
      box(c, t[1], x + k, a - Math.floor(r() * 3), 1, 2)
      box(c, t[4], x - k, a - 1 - Math.floor(r() * 2), 1)
    }
    box(c, t[5], x - 1, b + 1, 1, 2)
  }
}
const crowns = [
  ['#245633', '#388334', '#58a733', '#83c736', '#b3dc50'],
  ['#205838', '#277e43', '#46a443', '#69bf3c', '#96d94c'],
  ['#295c33', '#3d8338', '#72aa2f', '#9aca3c', '#cfee62'],
]
export function oak(c: Ctx, x: number, y: number, seed: number, size = 1) {
  const r = rng(seed),
    t = crowns[Math.floor(r() * 3)],
    w = Math.round((6 + r() * 3) * size)
  oval(c, shadow, x + 2, y, w + 1, 2)
  box(c, '#593e29', x - 1, y - 6, 3, 7)
  box(c, '#ba793d', x - 1, y - 4, 1, 4)
  const k = y - w - 3
  oval(c, t[0], x, k, w, w - 1)
  oval(c, t[1], x, k - 1, w - 1, w - 1)
  for (let j = 0; j < 8; j++) {
    const a = x + Math.round((r() - 0.5) * w * 1.6),
      b = k + Math.round((r() - 0.55) * w * 1.3),
      h = 2 + Math.floor(r() * w * 0.36)
    oval(c, t[0], a, b + 1, h, h - 1)
    oval(c, t[1], a, b, h, h - 1)
    oval(c, t[2], a - 1, b - 1, h - 1, h - 2)
  }
  for (let j = 0; j < 7; j++) {
    const a = x + Math.round((r() - 0.65) * w * 1.3),
      b = k - Math.round(r() * w * 0.92)
    oval(c, t[2], a, b, 3, 2)
    oval(c, t[3], a - 1, b - 1, 2, 1)
    box(c, t[4], a - 2, b - 2, 2)
    box(c, t[4], a, b - 1)
  }
}
export function rock(c: Ctx, x: number, y: number, w: number) {
  oval(c, shadow, x + 1, y + 1, w, 1)
  oval(c, '#4e5860', x, y - 1, w, Math.ceil(w * 0.62))
  oval(c, '#828888', x, y - 2, w - 1, Math.floor(w * 0.62))
  box(c, '#c7c5a5', x - w + 1, y - 1 - Math.ceil(w * 0.62), w)
  box(c, '#a8b1a2', x - w + 1, y - Math.ceil(w * 0.62), w - 1)
}
export function mountain(c: Ctx, x: number, y: number, seed: number, h: number) {
  const r = rng(seed)
  const w = h * 0.83
  oval(c, shadow, x + 3, y, w, 4)
  const snow = h > 22
  for (let a = 0; a < h; a++) {
    const t = a / h,
      k = y - h + a
    const ridge = x + Math.round(Math.sin(t * 7) * t * 3 - t * 4)
    const l = x - Math.floor(t * w * (0.88 + 0.12 * Math.sin(t * 15)) + r() * 2),
      u = x + Math.floor(t * w * (0.95 + 0.09 * Math.sin(t * 17)) + r() * 2)
    box(c, '#414d59', l - 1, k, u - l + 3)
    for (let j = l; j <= u; j++) {
      const b = (j - x) / w
      const z = b / Math.max(0.05, t)
      const light = j < ridge
      const f = Math.sin(11 * z + 4 * t) + Math.cos(z * 22 - 3 * t) * 0.46 + (r() - 0.5) * 0.8
      let col = light
        ? f < -0.25
          ? '#7b8490'
          : f > 0.82
            ? '#c3c0af'
            : '#a0a5a4'
        : f < -0.55
          ? '#495666'
          : f > 0.65
            ? '#788294'
            : '#616e80'
      if (snow && t < 0.29 + Math.sin(b * 23) * 0.06 + Math.cos(b * 49) * 0.045 + r() * 0.05) {
        col = light ? '#fffdec' : f > 0 ? '#d7e8eb' : '#adc6d9'
      }
      if (a > h - 3 && r() > 0.6) col = '#525f60'
      box(c, col, j, k)
    }
  }
  for (let j = 0; j < w * 0.55; j++)
    rock(c, x + Math.round((r() - 0.5) * w * 2), y + Math.floor(r() * 3), Math.floor(1 + r() * 3))
}
