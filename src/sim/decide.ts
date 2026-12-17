import {
  CHILD,
  UNEMPLOYED,
  cell,
  pos,
  goods,
  costOf,
  product,
  goodNames,
  type Person,
  type Task,
  type World,
  type Action,
  type SourceKind,
  type Nation,
  type Good,
  type Point,
} from './model'
import type { Index } from './paths'
import { hash } from './map'

export const workJob: Partial<Record<Action, number>> = {
  sow: 0,
  crop: 0,
  tree: 1,
  rock: 2,
  build: 3,
  fish: 5,
  berry: 6,
  ore: 7,
  take: 8,
  supply: 8,
  masonry: 9,
}
const effort: Record<Action, number> = {
  idle: 14,
  walk: 17,
  back: 1,
  eat: 12,
  rest: 48,
  store: 7,
  tree: 39,
  rock: 42,
  ore: 49,
  berry: 19,
  fish: 32,
  sow: 23,
  crop: 26,
  take: 8,
  supply: 10,
  masonry: 37,
  build: 30,
}
export const atCell = (p: Point) => cell(Math.round(p.x), Math.round(p.y))
export const hall = (n: Nation) => cell(n.x, n.y)
export function makeTask(
  w: World,
  a: Person,
  action: Action,
  target: number,
  destination: number,
  reason: string,
  lock = false,
): Task {
  const job = workJob[action]
  const duration = Math.ceil(effort[action] * (job === undefined ? 1 : 1 - 0.004 * a.skills[job]))
  return { action, target, destination, reason, lock, duration, remaining: duration, start: w.tick }
}
export function missingMaterial(b: import('./model').Building) {
  const cost = costOf(b.kind)
  return goods.find((k) => cost[k] > b.site!.delivered[k])
}

export interface Demand {
  population: number
  housed: number
  inTransit: Record<Good, number>
  needs: Record<Good, number>
}
export function demand(w: World, ix: Index, id: number, residents: Person[]): Demand {
  const d = ix.districts[id]
  const inTransit = { food: 0, wood: 0, stone: 0, ore: 0 }
  const needs = { food: Math.max(28, residents.length * 6), wood: 60, stone: 36, ore: 10 }
  for (const b of d.sites) {
    const cost = costOf(b.kind)
    for (const k of goods) needs[k] += cost[k] - b.site!.delivered[k]
  }
  for (const a of residents) {
    if (a.load && a.task.action !== 'supply') inTransit[a.resource] += a.load
    const src = a.task.lock ? w.sources.get(a.task.target) : undefined
    if (src?.amount && src.kind === a.task.action)
      inTransit[product[src.kind]] += Math.min(src.amount, 4)
  }
  return { population: residents.length, housed: d.houses.length * 4, needs, inTransit }
}

// Only called between assignments. This module reads the world without changing it.
export function choose(w: World, a: Person, ix: Index, need: Demand): Task {
  const n = w.nations[a.nation],
    d = ix.districts[n.id],
    store = hall(n)
  if (ix.owner[atCell(a)] !== a.nation)
    return makeTask(w, a, 'back', store, store, 'Границы изменились. Ищу обход к складу.')
  if (a.load)
    return makeTask(w, a, 'store', store, store, 'Несу груз на склад, чтобы освободить инвентарь.')
  const child = a.job === CHILD
  let best = -Infinity,
    choice: Task | undefined
  const score = (
    action: Action,
    priority: number,
    i: number,
    at: number,
    reason: string,
    lock = false,
  ) => {
    if (lock && w.locks.has(i)) return
    const job = workJob[action]
    const p = pos(at),
      travel = Math.abs(p.x - a.x) + Math.abs(p.y - a.y)
    const personal =
      job === undefined
        ? 0
        : a.skills[job] * 0.21 +
          (job === a.favorite ? 10 : 0) +
          (a.job === job ? 8 : 0) +
          (a.trait === 2 ? 5 : 0)
    const distancePenalty =
      (a.trait === 0 ? 1.9 : a.trait === 1 ? 0.54 : 1.04) * (travel + 0.25 * ix.depth[at])
    const utility = priority + personal - distancePenalty
    if (utility <= best) return
    best = utility
    const why =
      job === a.favorite
        ? ' Это моё любимое дело.'
        : job !== undefined && a.skills[job] > 30
          ? ' Помогает опыт.'
          : ''
    choice = makeTask(w, a, action, i, at, reason + why, lock)
  }
  const urgency = n.food < need.population * 1.8
  if (n.food > 0 && a.hunger >= 43)
    score(
      'eat',
      a.hunger >= 66 ? 350 : 168 + a.hunger,
      store,
      store,
      'Голод растёт, на складе есть еда.',
    )
  if (a.energy < 32 || (a.health < 65 && a.energy < 80)) {
    const home = a.home >= 0 ? a.home : store
    score(
      'rest',
      (a.energy < 12 ? 240 : 111) + (100 - a.health) * 0.65 + 32 - a.energy,
      home,
      home,
      a.health < 65
        ? 'Нужно восстановить здоровье.'
        : a.home >= 0
          ? 'Устал, иду отдыхать домой.'
          : 'Нет места в доме. Отдохну у склада.',
    )
  }
  if (!child) {
    for (const b of d.sites) {
      const i = cell(b.x, b.y)
      if (w.locks.has(i)) continue
      const missing = missingMaterial(b),
        site = b.site!
      const needHomes = b.kind === 'house' && need.housed <= need.population + 1
      const priority =
        (needHomes || (b.kind === 'farm' && urgency) ? 111 : 84) +
        (a.home < 0 && needHomes ? 17 : 0)
      if (missing) {
        if (n[missing] > 0)
          score(
            'take',
            priority - ix.depth[i] * 0.4,
            i,
            store,
            'Стройке нужны материалы · ' + goodNames[missing] + '.',
            true,
          )
      } else if (site.masonry < site.delivered.stone)
        score('masonry', priority, i, i, 'Все материалы на месте. Нужно подготовить камень.', true)
      else
        score(
          'build',
          priority + (site.work / site.total) * 8,
          i,
          i,
          needHomes
            ? 'Жителям не хватает мест в домах.'
            : 'Материалы готовы, можно продолжать стройку.',
          true,
        )
    }
    for (const kind of ['crop', 'berry', 'fish', 'tree', 'rock', 'ore'] as SourceKind[]) {
      const k = product[kind]
      const deficit = 1 - (n[k] + need.inTransit[k]) / need.needs[k]
      if (deficit <= 0 && kind !== 'crop') continue
      let priority = 28 + deficit * (a.trait === 3 ? 60 : 47)
      if (k === 'food' && urgency) priority += 85
      if (kind === 'crop') priority += 20
      for (const { i, at } of d.sources[kind]) {
        const src = w.sources.get(i)
        if (!src || src.kind !== kind || w.locks.has(i)) continue
        if (!src.amount) {
          if (kind === 'crop' && src.ready < 0 && deficit > -0.15)
            score('sow', priority + 6, i, at, 'Поле свободно, пора сеять зерно.', true)
          continue
        }
        if (kind === 'fish' && src.amount <= 2 && !urgency) continue
        if (deficit <= 0) continue
        const reason =
          k === 'food'
            ? urgency
              ? 'В поселении мало еды.'
              : kind === 'crop'
                ? 'Урожай созрел.'
                : 'Нужно пополнить запас еды.'
            : k === 'ore'
              ? 'Нужна руда для школы.'
              : k === 'wood'
                ? 'Нужна древесина для строительства.'
                : 'Нужно пополнить запас камня.'
        score(kind, priority, i, at, reason, true)
      }
    }
  }
  if (choice) return choice
  const places = d.open.length ? d.open : d.tiles
  const at = places[Math.floor(hash(a.id, w.tick, w.seed) * Math.min(places.length, 55))]
  return makeTask(
    w,
    a,
    'walk',
    at,
    at,
    child ? 'Есть время для прогулки.' : 'Срочных дел нет. Проверю окрестности.',
  )
}
export function professionAfter(a: Person, task: Task) {
  if (a.job === CHILD) return CHILD
  if (task.action === 'walk') return UNEMPLOYED
  return workJob[task.action] ?? a.job
}
