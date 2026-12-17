import { count } from './economy/ledger'
import { economy } from './economy/types'
import { openTown } from './economy/market'
import { identity, invalidate, women } from './life'
import {
  W,
  water,
  H,
  PLAIN,
  PEAK,
  FOREST,
  YEAR,
  counters,
  careers,
  goods,
  costOf,
  emptyStock,
  idleTask,
  jobs,
  DAY,
  colors,
  cell,
  pos,
  random,
  event,
  buildings,
  distance,
  land,
  inside,
  type Kind,
  type Nation,
  type Point,
  type Command,
  type World,
  type Person,
} from './model'
import { ledger, seedSources, seedCell, removeSource } from './resources'
import { hash, geography } from './map'
import { indexFor, neighbors } from './paths'
const names = ['Лазурия', 'Арден', 'Виола', 'Солейн', 'Мерис', 'Тилия', 'Линден', 'Орвис']
const first =
  'Мира Ян Леон Кира Лина Ник Марта Феликс Ника Адель Рафаэль Кай Флора Стефан Ева Лев Артур Анна Максим Вера Нина Олег Зоя Артём Алина София Руслан Вадим Ольга Тимур Илья Нора'.split(
    ' ',
  )
const last =
  'Берег Брук Клен Ривер Лин Фрост Вейл Шум Рэйн Роща Фокс Берри Блан Соль Ли Озёр Блик Родник'.split(
    ' ',
  )
export function profile(id: number, seed: number, job: number, tick: number) {
  const favorite = careers[Math.floor(hash(id, 2, seed) * careers.length)]
  const skills = jobs.map((_, k) =>
    k === 4 || k === 10 || job === 4
      ? 0
      : Math.floor(hash(id, k + 31, seed) * 12) + (k === job ? 17 : 0),
  )
  return {
    favorite,
    skills,
    trait: Math.floor(hash(id, 4, seed) * 4),
    home: -1,
    completed: 0,
    task: idleTask(tick, id % 18),
  }
}
export function resident(w: World, n: Nation, p: Point, child = false) {
  const choice = (a: string[]) => a[Math.floor(random(w) * a.length)]
  const job = child
    ? 4
    : [0, 1, 2, 3, 5, 6, 7, 8, 9, 10][w.people.filter((a) => a.nation === n.id).length % 10]
  const sex = child ? hash(w.serial, 82, w.seed) < 0.5 : w.people.length % 2 === 0
  const name = choice(first.filter((k) => women.has(k) === sex)) + ' ' + choice(last)
  const age = child ? 0 : Math.floor((18 + random(w) * 25) * YEAR)
  const u: Person = {
    ...identity(
      w,
      w.serial,
      name,
      age,
      (child ? 'Рождение' : 'Начало наблюдения') + ' · ' + n.name,
    ),
    ...profile(w.serial, w.seed, job, w.tick),
    id: w.serial++,
    nation: n.id,
    x: p.x,
    y: p.y,
    name,
    age,
    health: 100,
    hunger: random(w) * 42,
    energy: 65 + random(w) * 35,
    job,
    appetite: 0.82 + random(w) * 0.36,
    stamina: 0.82 + random(w) * 0.36,

    route: [],

    load: 0,
    resource: 'food',
  }
  w.people.push(u)
  invalidate(w)
  return u
}
export function construct(w: World, n: Nation, kind: Kind, p: Point, free = false) {
  const b: import('./model').Building = {
    id: w.serial++,
    x: p.x,
    y: p.y,
    nation: n.id,
    kind,
    built: free ? w.tick : -1,
  }
  if (!free) {
    b.site = {
      delivered: emptyStock(),
      masonry: 0,
      work: 0,
      total: kind === 'farm' ? 45 : kind === 'house' ? 90 : 135,
    }
    removeSource(w, cell(p.x, p.y))
    event(w, n, 'Начата стройка · ' + buildings[kind].name)
  }
  w.buildings.push(b)
  w.revision++
  return b
}
export const spaced = (w: World, p: Point, gap = 2.45) =>
  w.buildings.every((b) => distance(b, p) >= gap)
export const institutions = () => ({
  herb: 0,
  remedies: 0,
  leader: 0,
  term: 0,
  expertise: jobs.map(() => 0),
  safety: 85,
})
export function found(w: World, p: Point, initial = false, pioneers = false) {
  const id = w.nations.length
  const n: Nation = {
    id,
    x: p.x,
    y: p.y,
    name: names[id],
    color: colors[id],
    ...institutions(),
    food: pioneers ? 0 : initial ? 85 : 35,
    wood: pioneers ? 0 : 36,
    stone: pioneers ? 0 : 22,
    science: 0,
    culture: 0,
    output: 0,
    nextBirth: w.tick + DAY * (2 + (id % 3)),
    ore: 0,
  }
  w.nations.push(n)
  invalidate(w)
  for (const k of goods) w.accounting.introduced[k] += n[k]
  construct(w, n, 'hall', n, initial)
  if (pioneers) {
    openTown(w, n, false)
    event(w, n, 'Переселенцы основали поселение')
    return n
  }
  const layouts: [number, number, Kind][][] = [
    [
      [-3, -1, 'house'],
      [3, 0, 'house'],
      [-2, 2, 'house'],
      [1, 3, 'house'],
      [4, 3, 'farm'],
      [4, -3, 'farm'],
      [-5, 2, 'mill'],
      [-5, -3, 'house'],
    ],
    [
      [2, 2, 'house'],
      [-2, 3, 'house'],
      [-3, 0, 'house'],
      [3, -1, 'house'],
      [-5, -2, 'farm'],
      [-5, 3, 'farm'],
      [5, 2, 'mill'],
      [1, -3, 'house'],
    ],
    [
      [-3, 0, 'house'],
      [3, 1, 'house'],
      [0, 3, 'house'],
      [2, -2, 'house'],
      [-4, 3, 'farm'],
      [3, 4, 'farm'],
      [-5, -2, 'mill'],
      [-2, -3, 'house'],
    ],
  ]
  const d = indexFor(w).districts[id]
  if (initial)
    for (const [x, y, k] of layouts[id]) {
      const q = { x: n.x + x, y: n.y + y }
      construct(w, n, k, q, true)
    }
  else
    for (const kind of ['house', 'farm'] as const) {
      const spot = d.open.find((i) => spaced(w, pos(i)))
      if (spot !== undefined) construct(w, n, kind, pos(spot))
    }
  for (let i = 0; i < (initial ? [16, 14, 12][id] : 6); i++) {
    const spot = d.open[Math.floor(random(w) * Math.min(d.open.length, 65))]
    resident(w, n, spot !== undefined ? pos(spot) : n)
  }
  openTown(w, n)
  event(w, n, 'Основано поселение')
  return n
}
export function createWorld(seed = 8104): World {
  const w: World = {
    version: 4,
    economy: economy(),
    archive: new Map(),
    trips: [],
    totals: counters(),
    sources: new Map(),
    locks: new Map(),
    natureRevision: 0,
    accounting: ledger(),
    seed,
    rng: seed || 1,
    tick: 0,
    serial: 1,
    tiles: new Uint8Array(W * H),
    nations: [],
    people: [],
    buildings: [],
    events: [],

    revision: 0,
  }
  const sites = geography(w)
  for (const p of sites) found(w, p, true)
  // The land on the other side of a river may be nearby but unreachable.
  for (const n of w.nations) {
    for (const type of [PEAK, FOREST]) {
      const d = indexFor(w).districts[n.id]
      if (type === PEAK ? d.rock.length : d.forest.length) continue
      const candidates = [...d.open, ...d.forest].filter((i) => {
        const p = pos(i)
        return distance(n, p) >= 7 && distance(n, p) < 9 && spaced(w, p, 2)
      })
      const origin = candidates[0]
      if (origin === undefined) continue
      for (const i of candidates) if (distance(pos(i), pos(origin)) <= 1.5) w.tiles[i] = type
      w.revision++
    }
  }
  seedSources(w)
  w.revision++
  return w
}
export function available(w: World, n: Nation) {
  const stock = { food: n.food, wood: n.wood, stone: n.stone, ore: n.ore, herb: n.herb }
  const store = w.economy.towns[n.id].public
  stock.stone += count(store, 'blocks') + count(store, 'brick')
  for (const b of w.buildings)
    if (b.nation === n.id && b.site) {
      const cost = costOf(b.kind)
      for (const k of goods) stock[k] -= cost[k] - b.site.delivered[k]
    }
  for (const a of w.people)
    if (a.nation === n.id && a.task.action === 'supply') stock[a.resource] += a.load
  return stock
}
export function canPlace(w: World, c: Command): string {
  const { x, y } = c
  if (!inside(x, y)) return 'За пределами карты'
  const i = cell(x, y),
    ix = indexFor(w)
  if (c.type === 'paint') return ''
  if (c.type === 'found') {
    if (w.nations.length >= colors.length) return 'В мире уже восемь наций'
    if (w.nations.some((n) => distance(n, c) < 15))
      return 'Отступите от соседних ратуш на 15 клеток'
    if (x < 3 || y < 3 || x >= W - 3 || y >= H - 3 || w.tiles[i] !== PLAIN)
      return 'Выберите равнину вдали от края мира'
    const connected = new Set([i])
    const plots: Point[] = []
    for (const j of connected) {
      const q = pos(j)
      if (
        w.tiles[j] === PLAIN &&
        distance(q, c) >= 2.45 &&
        spaced(w, q) &&
        plots.every((a) => distance(a, q) >= 2.45)
      )
        plots.push(q)
      for (const k of [j - 1, j + 1, j - W, j + W]) {
        const p = pos(k)
        if (Math.abs(x - p.x) <= 3 && Math.abs(y - p.y) <= 3 && land(w.tiles[k])) connected.add(k)
      }
    }
    if (connected.size < 30 || plots.length < 2) return 'Нужно больше места на равнине'
    const candidate = { ...w.nations[0], x, y, id: w.nations.length }
    const preview = indexFor({ ...w, nations: [...w.nations, candidate] })
    for (const b of w.buildings) {
      const j = cell(b.x, b.y)
      if (ix.owner[j] === b.nation && preview.owner[j] !== b.nation)
        return 'Новая граница отрежет постройку от поселения'
    }
    return ''
  }
  const n = w.nations[ix.owner[i]]
  if (!n) return 'Выберите место внутри границ поселения'
  if (c.type === 'add') return ''
  if (w.tiles[i] !== PLAIN) return 'Для строительства нужна равнина'
  if (!spaced(w, c, 2.2)) return 'Слишком близко к постройке'
  if (w.locks.has(i)) return 'Участок занят работником'
  const cost = costOf(c.kind),
    stock = available(w, n)
  if (goods.some((k) => cost[k] > 0 && stock[k] < cost[k]))
    return n.name + ' — материалы закончились или нужны другим стройкам'
  if (c.kind === 'port' && !neighbors(i).some((j) => water(w.tiles[j]))) return 'Нужен берег'
  if (c.kind === 'clinic' && w.buildings.some((b) => b.nation === n.id && b.kind === 'clinic'))
    return 'Здесь уже есть лечебница'
  if (c.kind === 'mill' && w.buildings.some((b) => b.nation === n.id && b.kind === 'mill'))
    return 'Здесь уже есть мельница'
  return ''
}
export function apply(w: World, c: Command) {
  const changedCells = new Set<number>()
  const error = canPlace(w, c)
  if (error) return error
  const ix = indexFor(w),
    n = w.nations[ix.owner[cell(c.x, c.y)]]
  if (c.type === 'found') found(w, c)
  if (c.type === 'build') construct(w, n, c.kind, c)
  if (c.type === 'add') {
    const a = resident(w, n, c)
    event(w, n, 'Новый житель · ' + a.name)
  }
  if (c.type === 'paint') {
    const blocked = new Set(ix.occupied)
    for (const a of w.people) blocked.add(cell(Math.round(a.x), Math.round(a.y)))
    let changed = false
    for (let x = c.x - c.radius; x <= c.x + c.radius; x++)
      for (let y = c.y - c.radius; y <= c.y + c.radius; y++) {
        if (!inside(x, y) || distance(c, { x, y }) > c.radius + 0.25) continue
        const i = cell(x, y)
        if (blocked.has(i) || w.tiles[i] === c.terrain) continue
        changedCells.add(i)
        removeSource(w, i)
        w.tiles[i] = c.terrain
        seedCell(w, i)
        changed = true
      }
    if (!changed) return 'Клетки заняты или уже имеют этот рельеф'
    w.revision++
  }
  if (c.type === 'paint' || c.type === 'found') {
    const updated = indexFor(w)
    for (const a of w.people) {
      if (a.trip || a.freight?.order.type === 'export') continue
      const t = a.task,
        at = cell(Math.round(a.x), Math.round(a.y))
      if (a.home >= 0 && updated.owner[a.home] !== a.nation) a.home = -1
      if (
        updated.owner[at] !== a.nation ||
        a.route.some((i) => updated.owner[i] !== a.nation) ||
        (t.destination >= 0 && updated.owner[t.destination] !== a.nation) ||
        (t.lock &&
          (changedCells.has(t.target) ||
            (updated.owner[t.target] >= 0 && updated.owner[t.target] !== a.nation)))
      ) {
        if (t.lock) w.locks.delete(t.target)
        a.route = []
        a.task = idleTask(w.tick, 2, 'Проверяю новый маршрут')
      }
    }
  }
  return ''
}
export function resourceHint(terrain: number) {
  if (terrain === PEAK) return 'У подножия встречаются камень и руда.'
  if (terrain === FOREST) return 'Здесь растут деревья.'
  if (terrain === PLAIN) return 'Подходит для домов, полей и дорог.'
  return 'Водная преграда ограничивает пути жителей.'
}
