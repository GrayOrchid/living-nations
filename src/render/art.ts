import { type Kind } from '../sim/model'
import { surface, box, oval, line, poly, shade, shadow, rng, type Ctx } from './pixel'
const ink = '#362c31',
  wood = '#754229',
  light = '#ffd297'
function windowAt(c: Ctx, x: number, y: number) {
  box(c, wood, x - 1, y - 1, 5, 6)
  box(c, '#374759', x, y, 3, 4)
  box(c, '#b4eaff', x, y, 2, 2)
  box(c, '#ffe19f', x - 1, y + 4, 5)
}
export function flag(c: Ctx, x: number, y: number, col: string, w = 10, h = 7) {
  box(c, ink, x, y, 2, h * 2 + 3)
  box(c, light, x, y, 1, h * 2 + 2)
  box(c, '#ffe184', x - 1, y - 1, 3, 2)
  for (let i = 0; i < w; i++) {
    const a = i < w * 0.45 ? 0 : 1
    box(c, shade(col, 0.52), x + 1 + i, y + 1 + a, 1, h + 1)
    box(c, i === Math.floor(w * 0.5) ? shade(col, 0.79) : col, x + 1 + i, y + 1 + a, 1, h - 1)
    box(c, shade(col, 1.35), x + 1 + i, y + 1 + a)
  }
}
function home(c: Ctx, x: number, y: number, col: string, w: number, h: number) {
  const roof = shade(col, 0.79),
    dark = shade(col, 0.47)
  box(c, ink, x - 1, y - h, w + 2, h + 2)
  box(c, '#ae693f', x, y - h, w, h)
  box(c, '#f9d79c', x + 1, y - h, w - 3, h - 2)
  box(c, '#e4ad70', x + 1, y - 3, w - 3, 2)
  box(c, '#865334', x, y - h, 1, h)
  box(c, '#865334', x + w - 3, y - h, 1, h)
  box(c, wood, x + Math.floor(w / 2) - 2, y - 6, 5, 7)
  box(c, ink, x + Math.floor(w / 2) - 1, y - 5, 3, 6)
  box(c, '#cf8347', x + Math.floor(w / 2) - 1, y - 5, 2, 6)
  box(c, '#ebc990', x + Math.floor(w / 2) - 3, y + 1, 7)
  if (w >= 15) {
    windowAt(c, x + 2, y - 6)
    windowAt(c, x + w - 6, y - 6)
  }
  const t = y - h - 7
  box(c, ink, x + w - 6, t - 2, 4, 8)
  box(c, '#b8643b', x + w - 5, t - 1, 2, 7)
  box(c, ink, x + w - 7, t - 3, 6, 2)
  box(c, '#fbbe80', x + w - 6, t - 3, 4)
  for (let j = 0; j < 10; j++) {
    const a = x + 3 - Math.floor(j * 0.62),
      width = w - 6 + 2 * Math.floor(j * 0.62)
    box(c, ink, a - 1, t + j, width + 2, 2)
    box(c, j === 0 ? dark : j === 9 ? dark : j % 3 === 0 ? roof : col, a, t + j, width)
    if (j > 0 && j < 9) {
      for (let k = 0; k < width - 3; k += 4)
        box(c, (j + k) % 3 ? shade(col, 1.19) : roof, a + k + (j % 2), t + j, 2)
      box(c, dark, a + width - 2, t + j, 2)
      box(c, shade(col, 1.38), a, t + j)
    }
  }
  if (w > 16) {
    const u = x + 6
    poly(c, wood, u - 5, y - h + 3, u, y - h - 3, u + 5, y - h + 3)
    poly(c, '#f8cb86', u - 4, y - h + 3, u, y - h - 1, u + 4, y - h + 3)
    line(c, ink, u - 5, y - h + 2, u, y - h - 4)
    line(c, ink, u, y - h - 4, u + 5, y - h + 2)
    box(c, '#553c31', u - 1, y - h, 3, 3)
  }
}
export function buildingArt(kind: Kind, col: string) {
  const c = surface(48, 48),
    x = 24,
    y = 39
  oval(c, shadow, x + 2, y, kind === 'hall' ? 19 : 13, 4)
  if (kind === 'farm') {
    const r = rng(87)
    box(c, wood, 9, 20, 30, 21)
    box(c, '#a86431', 10, 21, 28, 19)
    for (let i = 0; i < 5; i++) {
      for (let j = 0; j < 27; j++) {
        const u = 11 + j,
          v = 22 + i * 4
        box(c, r() < 0.5 ? '#d88727' : '#e69b24', u, v - 1, 1, 3)
        box(c, r() < 0.5 ? '#ffe046' : '#fbc22c', u, v - 2, 1, 2)
        if (r() < 0.4) box(c, '#fff78b', u, v - 3, 1, 2)
      }
    }
    for (const u of [8, 37]) {
      box(c, wood, u, 18, 2, 23)
      for (let i = 0; i < 4; i++) {
        box(c, ink, u, 16 + i * 7, 3, 5)
        box(c, '#d78445', u, 16 + i * 7, 2, 4)
        box(c, light, u, 16 + i * 7, 2)
      }
    }
    box(c, wood, 9, 39, 30, 2)
    box(c, light, 9, 39, 29)
  } else if (kind === 'mill') {
    poly(c, ink, 15, y, 20, 13, 28, 13, 33, y)
    poly(c, '#d59959', 16, y, 21, 13, 27, 13, 32, y)
    poly(c, '#ffecbe', 16, y, 21, 13, 25, 13, 27, y)
    box(c, wood, 16, 29, 16, 2)
    box(c, ink, 21, 33, 5, 7)
    box(c, wood, 22, 34, 3, 6)
    poly(c, ink, 15, 20, 24, 8, 33, 20)
    poly(c, col, 16, 19, 24, 10, 31, 19)
  } else if (kind === 'hall') {
    home(c, 8, y - 2, col, 32, 12)
    home(c, 15, y, col, 18, 16)
    flag(c, 23, 3, col, 13, 8)
    box(c, wood, 31, 36, 14, 6)
    for (let j = 0; j < 5; j++)
      box(c, j % 2 ? '#f66339' : '#fff3bb', 30 + j * 3, 32, 3, 5 + (j % 2))
    box(c, '#fcbd38', 33, 38, 10, 2)
  } else if (kind === 'clinic') {
    home(c, 9, y, '#2ca390', 30, 14)
    windowAt(c, 13, 28)
    windowAt(c, 31, 28)
    box(c, ink, 18, 16, 12, 10)
    box(c, '#f8eab9', 19, 17, 10, 8)
    box(c, '#379b69', 23, 20, 2, 4)
    box(c, '#37a55f', 21, 19, 3, 2)
    box(c, '#267544', 25, 18, 2, 3)
    box(c, col, 12, 36, 4, 2)
  } else if (kind === 'school') {
    home(c, 10, y, col, 28, 13)
    windowAt(c, 16, y - 10)
    windowAt(c, 28, y - 10)
  } else if (kind === 'house') home(c, 14, y, col, 20, 10)
  else if (kind === 'port') {
    for (let j = 0; j < 5; j++) {
      box(c, wood, 7, 29 + j * 2, 34, 2)
      box(c, light, 8, 29 + j * 2, 32)
    }
    home(c, 12, 34, col, 17, 9)
    box(c, wood, 31, 9, 2, 24)
    poly(c, '#fff5cd', 33, 11, 33, 28, 43, 28)
    box(c, ink, 25, 30, 18, 4)
    box(c, '#b1662d', 27, 31, 15, 2)
  } else {
    const roof = {
      bakery: '#db7854',
      loom: '#4ca595',
      sawmill: '#bd7242',
      smelter: '#60738c',
      forge: '#ab5543',
      kiln: '#c85535',
      dairy: '#77a9cf',
      yard: '#8c8a9b',
      joinery: '#b78a54',
    }[kind]
    home(c, 11, y, roof, 25, 12)
    box(c, ink, 15, 24, 17, 8)
    for (let i = 0; i < 5; i++) box(c, i % 2 ? col : '#fff4d8', 16 + 3 * i, 25, 3, 5 + (i % 2))
    if (['forge', 'smelter', 'kiln', 'bakery'].includes(kind)) {
      box(c, ink, 29, 8, 6, 13)
      box(c, '#9a4f3a', 30, 9, 4, 11)
      box(c, ink, 28, 7, 8, 3)
      box(c, '#ffbd50', 22, 36, 3, 3)
    } else
      for (let j = 0; j < 3; j++) {
        box(c, ink, 8 + j * 2, 38 - j * 3, 11, 4)
        box(c, kind === 'yard' ? '#adadbb' : '#e6b471', 9 + j * 2, 39 - j * 3, 9, 2)
      }
  }
  return c.canvas
}
export function sails(frame: number) {
  const c = surface(40, 40)
  for (let i = 0; i < 4; i++) {
    const a = Math.PI * (i / 2 + frame / 32 + 0.08),
      dx = Math.sin(a),
      dy = Math.cos(a)
    for (let j = 2; j < 18; j++) {
      const x = 20 + dx * j,
        y = 20 + dy * j
      line(c, ink, x, y, x + dy * 4, y - dx * 4, 2)
      if (j > 5)
        line(c, j % 4 === 0 ? '#d69856' : '#ffedbc', x + dy, y - dx, x + dy * 4, y - dx * 4)
      box(c, wood, x, y)
    }
  }
  oval(c, ink, 20, 20, 3, 3)
  oval(c, light, 20, 19, 1, 1)
  return c.canvas
}
export function villager(col: string, variant: number, frame: number, skin = 0, age = 3) {
  const c = surface(14, 18),
    tone = ['#f6a96c', '#bc774f', '#874731'][skin],
    shine = ['#ffd497', '#e9a363', '#b86e4e'][skin],
    hair = age === 4 ? '#cdd3cb' : ['#603721', '#d88434', '#49342b', '#9c4929'][variant % 4]
  oval(c, shadow, 7, 16, 5, 1)
  box(c, ink, 4, 9, 6, 5)
  box(c, ink, 4, 14, 2, frame === 1 ? 1 : 3)
  box(c, ink, 8, 14, 2, frame === 2 ? 1 : 3)
  box(c, col, 5, 9, 4, 4)
  box(c, shade(col, 1.38), 5, 9, 2, 3)
  box(c, ink, 3, 9, 2, 4)
  box(c, shine, 3, 10, 1, 2)
  box(c, ink, 9, 9, 2, 4)
  box(c, shine, 10, 10, 1, 2)
  box(c, ink, 3, 3, 8, 6)
  box(c, ink, 4, 2, 6, 8)
  box(c, tone, 4, 4, 6, 5)
  box(c, shine, 5, 5, 5, 3)
  box(c, ink, 6, 6, 1, 2)
  box(c, ink, 9, 6, 1, 2)
  box(c, hair, 4, 3, 6, 2)
  box(c, hair, 4, 5, 1, 2)
  box(c, shade(hair, 1.4), 5, 3, 3)
  if (age === 4) {
    box(c, hair, 10, 5, 1, 3)
    box(c, '#e1e4ce', 4, 8, 2, 1)
  } else if (age < 2) {
    box(c, hair, 6, 2, 2, 1)
    box(c, '#ffb299', 5, 8, 1, 1)
  } else if (variant % 4 === 1) {
    box(c, ink, 1, 3, 12, 2)
    box(c, '#f4b73e', 2, 3, 10)
    box(c, '#f9d35b', 4, 1, 6, 2)
  }
  return c.canvas
}
