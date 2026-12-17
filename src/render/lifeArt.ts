import {
  type Action,
  type Good,
  type SourceKind,
  type Site,
  type Kind,
  goods,
  costOf,
} from '../sim/model'
import { buildingArt, villager } from './art'
import { pine, oak, rock } from './nature'
import { surface, box, oval, line, shadow, type Ctx } from './pixel'

const ink = '#302835'
const timber = '#79462b'
const gold = '#ffc757'
const cream = '#fff7c0'
export function resourceArt(kind: SourceKind, level: number, variant: number) {
  const c = surface(32, 32)
  const x = 16,
    y = 27
  if (kind === 'tree') {
    if (level === 0) {
      oval(c, shadow, x + 1, y, 5, 1)
      box(c, timber, 13, y - 3, 7, 4)
      box(c, '#a56231', 14, y - 2, 2, 3)
      oval(c, ink, x, y - 3, 4, 1)
      oval(c, '#ffca76', x, y - 3, 3, 1)
      box(c, '#bd7940', 15, y - 3, 3)
    } else if (level === 1) {
      line(c, timber, x, y, x, y - 6)
      oval(c, '#296741', x - 2, y - 6, 2, 1)
      oval(c, '#6dc43d', x + 2, y - 8, 2, 2)
      box(c, '#ceec53', x + 1, y - 9, 2)
    } else {
      oval(c, '#38743354', x, y, 9, 4)
      const size = level === 2 ? 0.62 : 0.87 + (variant % 5) * 0.068
      ;(variant > 6 ? oak : pine)(c, x, y, variant * 23417 + 863, size)
    }
  } else if (kind === 'rock' || kind === 'ore') {
    const ore = kind === 'ore'
    for (let j = 0; j < level; j++) {
      const k = [0, -4, 4][j],
        h = j === 0 ? level + 1 : 2
      rock(c, x + k, y + (j ? 1 : 0), h)
      if (ore) {
        box(c, '#72341e', x + k - 1, y - h, 3, 3)
        box(c, '#f77a26', x + k - 1, y - h, 2, 2)
        box(c, '#ffd267', x + k - 1, y - h, 2)
      }
    }
  } else if (kind === 'herb') {
    oval(c, '#34683288', 16, 27, 6, 2)
    for (const [x, h] of [
      [11, 5],
      [16, 8],
      [20, 5],
    ]) {
      line(c, ink, x, 27, x, 27 - h)
      box(c, '#288556', x - 2, 24, 5, 2)
      box(c, '#9bcd47', x - 2, 23, 2, 1)
      if (level) {
        box(c, '#863d94', x - 1, 26 - h, 4, 3)
        box(c, '#f7baff', x, 25 - h, 2, 2)
      }
    }
  } else if (kind === 'berry') {
    oval(c, shadow, x, y, 6, 2)
    oval(c, '#285937', x, y - 2, 6, 4)
    oval(c, '#389540', x, y - 3, 5, 4)
    oval(c, '#61b631', x - 2, y - 5, 4, 3)
    box(c, '#9bde40', x - 4, y - 7, 4)
    if (level)
      for (const [a, b] of [
        [-5, -4],
        [2, -3],
        [-1, -6],
        [-2, -2],
      ]) {
        box(c, '#951b41', x + a, y + b, 2, 2)
        box(c, '#ff433e', x + a, y + b - 1, 2, 2)
        box(c, '#ffbf68', x + a, y + b - 1)
      }
  } else if (kind === 'fish') {
    for (let j = 0; j < level; j++) {
      const u = x + [1, -3, 3][j],
        v = y - 3 - j * 3
      box(c, '#146794', u - 2, v, 5, 2)
      box(c, '#174e77', u - 3, v - 1, 1, 3)
      box(c, '#8de6ed', u - 1, v, 4)
    }
  }
  return c.canvas
}
function bundle(c: Ctx, k: Good, x: number, y: number) {
  if (k === 'wood') {
    for (const [a, b] of [
      [0, 0],
      [1, -3],
    ]) {
      box(c, ink, x + a, y + b, 9, 4)
      box(c, '#ab6333', x + a + 1, y + b + 1, 7, 2)
      box(c, '#ffd579', x + a + 1, y + b + 1, 2, 2)
    }
  } else {
    box(c, ink, x, y - 1, 9, 5)
    box(c, '#c5843f', x + 1, y, 7, 3)
    for (const i of [1, 3, 5]) {
      const h = i === 3 ? 4 : 2
      box(c, ink, x + i, y - h - 1, 4, h + 1)
      box(
        c,
        k === 'stone' ? '#9eb1c5' : k === 'ore' ? '#e26c2b' : k === 'herb' ? '#65c56f' : gold,
        x + i,
        y - h,
        3,
        h,
      )
      box(c, k === 'stone' ? '#f4fcff' : cream, x + i, y - h, 2)
    }
    box(c, gold, x + 1, y, 7)
  }
}
export function residentArt(
  color: string,
  id: number,
  frame: number,
  work: Action | undefined,
  cargo?: Good,
  skin = 0,
  age = 3,
) {
  const c = surface(34, 28),
    swing = frame === 2,
    lean = work && swing ? 2 : 0
  const body = villager(color, id, work ? 0 : frame, skin, age)
  if (work === 'rest' || work === 'recover') {
    c.translate(8, 24)
    c.rotate(-Math.PI / 2)
    c.drawImage(body, 0, 0)
    c.resetTransform()
    box(c, '#a4cbee', 12, 10, 3)
    box(c, '#fcf5bb', 10, 7, 2)
    return c.canvas
  }
  c.drawImage(body, 10 + lean, 6 + lean)
  if (cargo) bundle(c, cargo, 5, 16)
  if (work) {
    const y = swing ? 19 : 13
    if (
      work === 'tree' ||
      work === 'rock' ||
      work === 'ore' ||
      work === 'masonry' ||
      work === 'build'
    ) {
      const x = swing ? 30 : 21,
        h = swing ? 19 : 6
      line(c, ink, 20, 17, x, h, 3)
      line(c, '#c58947', 21, 18, x + 1, h + 1)
      box(c, ink, x - 2, h - 1, 6, 4)
      box(c, '#cbdbe2', x - 1, h, 5, 2)
      box(c, '#748e9c', x + 2, h, 2, 3)
      if (swing) {
        box(c, cream, 29, 14, 2)
        box(c, gold, 26, 22, 2)
      }
    } else if (work === 'fish') {
      const x = swing ? 30 : 27
      line(c, ink, 20, 17, x, 5)
      line(c, cream, x, 6, 32, 20)
      box(c, '#ff5036', 31, 20, 3, 2)
    } else if (work === 'study' || work === 'teach' || work === 'mentor' || work === 'lead') {
      box(c, ink, 17, y - 5, 11, 8)
      box(c, '#fdf1c9', 18, y - 4, 9, 6)
      box(c, '#c79e62', 22, y - 4, 1, 6)
      box(c, '#856247', 19, y - 2, 2, 1)
      box(c, '#856247', 24, y - 1, 2, 1)
    } else if (work === 'treat' || work === 'prepare' || work === 'care' || work === 'herb') {
      box(c, ink, 21, y - 4, 6, 7)
      box(c, '#acfbe1', 22, y - 3, 4, 5)
      box(c, '#4ba88c', 22, y, 4, 2)
      box(c, timber, 23, y - 5, 2, 2)
    } else if (work === 'chat' || work === 'play') {
      oval(c, ink, 26, y - 6, 4, 4)
      oval(c, work === 'play' ? gold : cream, 26, y - 6, 3, 3)
      if (work === 'chat') box(c, timber, 25, y - 6, 3, 1)
    } else if (work === 'eat') {
      box(c, ink, 21, y - 2, 6, 4)
      box(c, gold, 22, y - 1, 4, 2)
    } else if (work === 'sow' || work === 'crop' || work === 'berry') {
      box(c, timber, 21, y, 6, 4)
      box(c, '#ffe085', 22, y, 4, 2)
      box(c, work === 'berry' ? '#fb3240' : gold, 27, y - 4, 2, 2)
      box(c, cream, 29, y - 2, 2, 2)
    } else if (!cargo) {
      box(c, ink, 21, y, 6, 5)
      box(c, timber, 22, y, 4, 4)
      box(c, cream, 22, y, 4)
    }
    box(c, '#ffcb94', 21, y, 2, 2)
  }
  return c.canvas
}

export function siteLevel(s: Site, kind: Kind) {
  const cost = costOf(kind)
  const total = goods.reduce((v, k) => v + cost[k], 0)
  const delivered = goods.reduce((v, k) => v + s.delivered[k], 0)
  return Math.min(
    9,
    Math.floor((delivered / total) * 3 + (s.masonry / cost.stone) * 2 + (s.work / s.total) * 5),
  )
}
export function constructionArt(kind: Kind, color: string, level: number) {
  const c = surface(48, 48)
  box(c, '#93602e', 9, 29, 31, 12)
  box(c, '#dca95e', 10, 30, 29, 10)
  for (let x = 10; x <= 38; x += 7)
    for (const y of [28, 38]) {
      box(c, ink, x - 1, y - 3, 3, 6)
      box(c, '#cb7641', x, y - 3, 1, 5)
      box(c, cream, x - 1, y - 3, 3)
    }
  if (level > 0) bundle(c, 'wood', 10, 35)
  if (level >= 2) bundle(c, 'stone', 28, 34)
  if (level >= 3) {
    for (const x of [10, 23, 37]) {
      box(c, ink, x - 1, 17, 3, 22)
      box(c, '#ea9b4c', x, 18, 1, 20)
    }
    for (const y of [19, 28]) {
      box(c, timber, 9, y, 30, 3)
      box(c, cream, 9, y, 29)
      line(c, timber, 11, y + 2, 22, y + 9, 2)
    }
  }
  if (level >= 5) {
    const h = 5 * (level - 4)
    c.drawImage(buildingArt(kind, color), 0, 42 - h, 48, h, 0, 42 - h, 48, h)
  }
  box(c, ink, 9, 42, 30, 4)
  box(c, gold, 10, 43, Math.max(1, Math.floor(level * 2.9)), 2)
  return c.canvas
}
export function fieldArt(level: number) {
  const c = surface(48, 48)
  c.drawImage(buildingArt('farm', ''), 0, 0)
  if (level === 3) return c.canvas
  box(c, '#935331', 11, 17, 26, 22)
  for (let j = 0; j < 5; j++) {
    const y = 20 + j * 4
    box(c, '#613a2a', 11, y, 26, 2)
    box(c, '#d58b45', 11, y + 2, 26)
    if (level)
      for (let k = 12; k < 37; k += 3) {
        box(c, '#297133', k, y + 1 - 2 * level, 2, 2 * level)
        box(c, level === 1 ? '#96cf39' : '#cedf51', k - 1, y + 1 - 2 * level, 2, 2)
      }
  }
  return c.canvas
}
