import { box, oval, surface, poly, line, type Ctx } from './pixel'
import { fieldArt } from './lifeArt'
import type { Plot } from '../sim/economy/types'
import { cropTypes } from '../sim/economy/catalog'
const brown = '#734328',
  cream = '#ffefc0',
  ink = '#302735'
function beast(c: Ctx, x: number, y: number, k: number) {
  const color = ['#f5efdf', '#fff9de', '#fff8c4', '#d29a6c', '#af6238'][k]
  if (k === 2) {
    box(c, ink, x, y, 4, 3)
    box(c, color, x, y - 1, 4, 3)
    box(c, '#e84c30', x + 3, y - 2, 2, 2)
    box(c, '#ffb040', x + 4, y, 2)
    return
  }
  for (const i of [1, 5]) box(c, ink, x + i, y + 2, 1, 3)
  box(c, ink, x - 1, y, 9, 4)
  box(c, color, x, y - 1, 7, 4)
  if (!k) box(c, '#403340', x + 1, y - 1, 3, 3)
  box(c, ink, x + 5, y - 3, 4, 5)
  box(c, k === 1 ? '#746057' : color, x + 6, y - 2, 3, 3)
  box(c, ink, x + 7, y - 1)
  if (k === 3) box(c, cream, x + 6, y - 5, 1, 3)
}
export function plotKey(p: Plot, level: number, frame: number) {
  return [
    level,
    p.crop,
    p.prep,
    p.water >= 3,
    ...p.pen
      .filter((a) => !a.working)
      .slice(0, 4)
      .map((a) => a.kind),
    p.pen.length ? frame : 0,
  ].join(':')
}
export function plotArt(p: Plot, level: number, frame: number) {
  const c = surface(48, 48)
  c.drawImage(fieldArt(level), 0, 0)
  if (level === 3 && p.crop !== 'wheat') {
    box(c, '#548234', 11, 17, 26, 22)
    const hue = ['#fce45b', '#ecd686', '#ff9024', '#f9d03d', '#fa4c28', '#bce44f'][
      cropTypes.indexOf(p.crop)
    ]
    for (let y = 21; y <= 37; y += 4)
      for (let x = 12; x < 37; x += 4) {
        box(c, '#266434', x, y - 2, 4, 3)
        box(c, '#77c542', x, y - 3, 2, 2)
        box(c, hue, x + 1, y - 2, 2, p.crop === 'carrot' ? 3 : 2)
      }
  } else if (!level && !p.prep) box(c, '#916037', 11, 17, 26, 22)
  if (p.water >= 3 && level < 3)
    for (let j = 0; j < 6; j++) box(c, '#77cde3', 12 + j * 4, 37 - (j % 2), 3)
  if (p.pen.length) {
    box(c, brown, 1, 28, 12, 17)
    box(c, '#9fb954', 2, 29, 10, 14)
    const animals = p.pen.filter((a) => !a.working)
    for (let j = 0; j < Math.min(3, animals.length); j++)
      beast(c, 2 + ((j + frame) % 2), 29 + j * 5, animals[j].kind)
    for (let u = 1; u < 14; u += 4) box(c, cream, u, 42, 2, 3)
  }
  return c.canvas
}
export function transport(body: HTMLCanvasElement, mode: string, color: string) {
  const c = surface(34, 28)
  if (mode === 'ship') {
    poly(c, ink, 1, 17, 33, 17, 28, 24, 7, 24)
    box(c, '#b67339', 5, 18, 24, 3)
    box(c, cream, 12, 24, 16)
    box(c, brown, 6, 2, 1, 15)
    poly(c, cream, 7, 3, 7, 15, 16, 15)
  } else if (mode === 'cart' || mode === 'trade') {
    beast(c, 22, 17, 4)
    line(c, brown, 10, 19, 25, 19)
    box(c, ink, 1, 13, 12, 7)
    box(c, '#ca8942', 2, 14, 10, 4)
    for (const x of [3, 10]) {
      oval(c, ink, x, 20, 2, 2)
      box(c, cream, x, 20)
    }
  }
  c.drawImage(body, 0, mode === 'ship' ? -3 : 0)
  box(c, ink, 5, 9, 8, 7)
  box(c, color, 6, 10, 6, 5)
  box(c, cream, 8, 10, 1, 5)
  return c.canvas
}
