export type Ctx = CanvasRenderingContext2D
export function surface(w: number, h: number) {
  const canvas = document.createElement('canvas')
  canvas.width = w
  canvas.height = h
  const c = canvas.getContext('2d')!
  c.imageSmoothingEnabled = false
  return c
}
export function box(c: Ctx, color: string, x: number, y: number, w = 1, h = 1) {
  c.fillStyle = color
  c.fillRect(Math.round(x), Math.round(y), Math.round(w), Math.round(h))
}
export function oval(c: Ctx, color: string, x: number, y: number, r: number, h: number) {
  for (let j = -Math.floor(h); j <= h; j++) {
    const w = Math.round(Math.sqrt(1 - (j / (h + 0.28)) ** 2) * r)
    box(c, color, x - w, y + j, 2 * w + 1)
  }
}
export function line(
  c: Ctx,
  color: string,
  x1: number,
  y1: number,
  x2: number,
  y2: number,
  width = 1,
) {
  const n = Math.max(Math.abs(x2 - x1), Math.abs(y2 - y1), 1)
  for (let i = 0; i <= n; i++)
    box(c, color, x1 + ((x2 - x1) * i) / n, y1 + ((y2 - y1) * i) / n, width, width)
}
export function poly(c: Ctx, color: string, ...p: number[]) {
  const ys = p.filter((_, i) => i % 2)
  for (let y = Math.min(...ys); y <= Math.max(...ys); y++) {
    const hits: number[] = []
    for (let i = 0; i < p.length; i += 2) {
      const j = (i + 2) % p.length
      if (p[i + 1] <= y !== p[j + 1] <= y)
        hits.push(Math.round(p[i] + ((y - p[i + 1]) * (p[j] - p[i])) / (p[j + 1] - p[i + 1])))
    }
    hits.sort((a, b) => a - b)
    for (let i = 0; i < hits.length; i += 2) box(c, color, hits[i], y, hits[i + 1] - hits[i] + 1)
  }
}
export function shade(hex: string, m: number) {
  const a = parseInt(hex.slice(1), 16)
  return (
    '#' +
    [a >> 16, (a >> 8) & 255, a & 255]
      .map((v) =>
        Math.max(0, Math.min(255, Math.round(v * m)))
          .toString(16)
          .padStart(2, '0'),
      )
      .join('')
  )
}
export function rng(seed: number) {
  let i = seed | 0
  return () => {
    i = (Math.imul(i, 1664525) + 1013904223) | 0
    return (i >>> 0) / 4294967296
  }
}
export const shadow = '#10413e52'
