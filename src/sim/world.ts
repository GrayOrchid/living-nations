import {
  W,
  H,
  PLAIN,
  PEAK,
  FOREST,
  YEAR,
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
import { geography } from './map'
import { indexFor } from './paths'
const names = ['Лазурия', 'Арден', 'Виола', 'Солейн', 'Мерис', 'Тилия', 'Линден', 'Орвис']
const first =
  'Мира Ян Леон Кира Лина Ник Марта Феликс Ника Адель Рафаэль Кай Флора Стефан Ева Лев Артур Анна Максим Вера Нина Олег Зоя Артём Алина София Руслан Вадим Ольга Тимур Илья Нора'.split(
    ' ',
  )
const last =
  'Берег Брук Клен Ривер Лин Фрост Вейл Шум Рэйн Роща Фокс Берри Блан Соль Ли Озёр Блик Родник'.split(
    ' ',
  )
export function resident(w: World, n: Nation, p: Point, child = false) {
  const choice = (a: string[]) => a[Math.floor(random(w) * a.length)]
  const u: Person = {
    id: w.serial++,
    nation: n.id,
    x: p.x,
    y: p.y,
    name: choice(first) + ' ' + choice(last),
    age: child ? 0 : Math.floor((16 + random(w) * 34) * YEAR),
    health: 100,
    hunger: random(w) * 42,
    energy: 65 + random(w) * 35,
    job: child ? 4 : [0, 1, 0, 2, 0, 3][w.people.filter((a) => a.nation === n.id).length % 6],
    appetite: 0.82 + random(w) * 0.36,
    stamina: 0.82 + random(w) * 0.36,
    activity: child ? 'Отдыхает' : 'Готовится к работе',
    route: [],
    target: -1,
    wait: Math.floor(random(w) * 24),
    load: 0,
    resource: 'food',
  }
  w.people.push(u)
  return u
}
export function construct(w: World, n: Nation, kind: Kind, p: Point, free = false) {
  const cost = buildings[kind]
  if (!free) {
    n.wood -= cost.wood
    n.stone -= cost.stone
    event(w, n, 'Постройка завершена · ' + cost.name)
  }
  const b = { id: w.serial++, x: p.x, y: p.y, nation: n.id, kind, built: w.tick }
  w.buildings.push(b)
  w.revision++
  return b
}
export const spaced = (w: World, p: Point, gap = 2.45) =>
  w.buildings.every((b) => distance(b, p) >= gap)
function found(w: World, p: Point, initial = false) {
  const id = w.nations.length
  const n: Nation = {
    id,
    x: p.x,
    y: p.y,
    name: names[id],
    color: colors[id],
    food: initial ? 85 : 35,
    wood: 36,
    stone: 22,
    science: 0,
    culture: 0,
    output: 0,
    nextBirth: w.tick + DAY * (2 + (id % 3)),
    labor: 0,
  }
  w.nations.push(n)
  construct(w, n, 'hall', n, true)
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
      if (spot !== undefined) construct(w, n, kind, pos(spot), true)
    }
  for (let i = 0; i < (initial ? [16, 14, 12][id] : 6); i++) {
    const spot = d.open[Math.floor(random(w) * Math.min(d.open.length, 65))]
    resident(w, n, spot !== undefined ? pos(spot) : n)
  }
  event(w, n, 'Основано поселение')
}
export function createWorld(seed = 8104): World {
  const w: World = {
    version: 1,
    seed,
    rng: seed || 1,
    tick: 0,
    serial: 1,
    tiles: new Uint8Array(W * H),
    nations: [],
    people: [],
    buildings: [],
    events: [],
    regrowth: [],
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
  return w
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
    return connected.size < 30 || plots.length < 2 ? 'Нужно больше места на равнине' : ''
  }
  const n = w.nations[ix.owner[i]]
  if (!n) return 'Выберите место внутри границ поселения'
  if (c.type === 'add') return ''
  if (w.tiles[i] !== PLAIN) return 'Для строительства нужна равнина'
  if (!spaced(w, c, 2.2)) return 'Слишком близко к постройке'
  const cost = buildings[c.kind]
  if (n.wood < cost.wood || n.stone < cost.stone)
    return n.name + ' — мало материалов. Нужно ' + cost.wood + ' дерева и ' + cost.stone + ' камня'
  if (c.kind === 'mill' && w.buildings.some((b) => b.nation === n.id && b.kind === 'mill'))
    return 'Здесь уже есть мельница'
  return ''
}
export function apply(w: World, c: Command) {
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
        w.tiles[i] = c.terrain
        w.regrowth = w.regrowth.filter((r) => r.i !== i)
        changed = true
      }
    if (!changed) return 'Клетки заняты или уже имеют этот рельеф'
    w.revision++
    const updated = indexFor(w)
    for (const a of w.people) {
      const at = cell(Math.round(a.x), Math.round(a.y))
      if (
        updated.owner[at] !== a.nation ||
        a.route.some((i) => !land(w.tiles[i])) ||
        (a.target !== -1 && !land(w.tiles[a.target]))
      ) {
        a.route = []
        a.target = -1
        if (updated.owner[at] !== a.nation) a.activity = 'Отрезан от поселения'
      }
    }
  }
  return ''
}
export function resourceHint(terrain: number) {
  if (terrain === PEAK) return 'Жители добывают камень у подножия.'
  if (terrain === FOREST) return 'Источник древесины и дикорастущих плодов.'
  if (terrain === PLAIN) return 'Подходит для домов, полей и дорог.'
  return 'Водная преграда ограничивает пути жителей.'
}
