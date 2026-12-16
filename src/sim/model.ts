export const W = 152,
  H = 104,
  DAY = 120,
  YEAR = 60 * DAY,
  STEP = 100
export const landNames = ['Океан', 'Равнина', 'Лес', 'Горы', 'Река']
export const SEA = 0,
  PLAIN = 1,
  FOREST = 2,
  PEAK = 3,
  RIVER = 4
export const land = (v: number) => v === PLAIN || v === FOREST
export const water = (v: number) => v === SEA || v === RIVER
export const colors = [
  '#4898ff',
  '#ff6547',
  '#b37aff',
  '#f4be30',
  '#39ddbd',
  '#fa6aa4',
  '#7dce35',
  '#fb983a',
]
export const jobs = ['Земледелец', 'Лесоруб', 'Каменщик', 'Строитель', 'Ребёнок']
export const buildings = {
  hall: {
    name: 'Ратуша',
    wood: 0,
    stone: 0,
    info: 'Здесь жители хранят запасы и распределяют работу.',
  },
  house: { name: 'Дом', wood: 12, stone: 4, info: 'Даёт жильё четырём жителям.' },
  farm: { name: 'Поле', wood: 6, stone: 1, info: 'Земледельцы собирают здесь урожай.' },
  mill: {
    name: 'Мельница',
    wood: 20,
    stone: 10,
    info: 'Увеличивает выход еды с полей на 25%. Эффект одной мельницы на поселение.',
  },
  school: {
    name: 'Школа',
    wood: 18,
    stone: 12,
    info: 'Ускоряет развитие науки и культуры поселения.',
  },
}
export type Kind = keyof typeof buildings
export interface Point {
  x: number
  y: number
}
export const cell = (x: number, y: number) => x + W * y
export const pos = (i: number) => ({ x: i % W, y: Math.floor(i / W) })
export const inside = (x: number, y: number) => x >= 0 && y >= 0 && x < W && y < H
export const clamp = (n: number, min: number, max: number) => Math.max(min, Math.min(max, n))
export const distance = (a: Point, b: Point) => Math.hypot(a.x - b.x, a.y - b.y)
export interface Nation extends Point {
  id: number
  name: string
  color: string
  food: number
  wood: number
  stone: number
  science: number
  culture: number
  output: number
  nextBirth: number
  labor: number
}
export interface Building extends Point {
  id: number
  nation: number
  kind: Kind
  built: number
}
export interface Person extends Point {
  id: number
  nation: number
  name: string
  age: number
  health: number
  hunger: number
  energy: number
  job: number
  appetite: number
  stamina: number
  activity: string
  route: number[]
  target: number
  wait: number
  load: number
  resource: 'food' | 'wood' | 'stone' | 'labor'
}
export interface World {
  version: 1
  seed: number
  rng: number
  tick: number
  serial: number
  tiles: Uint8Array
  nations: Nation[]
  people: Person[]
  buildings: Building[]
  events: { tick: number; nation: number; text: string }[]
  regrowth: { i: number; at: number }[]
  revision: number
}
export function random(w: World) {
  let x = w.rng
  x ^= x << 13
  x ^= x >>> 17
  x ^= x << 5
  w.rng = x >>> 0
  return w.rng / 4294967296
}
export function event(w: World, n: Nation, text: string) {
  w.events.unshift({ tick: w.tick, nation: n.id, text })
  if (w.events.length > 80) w.events.pop()
}
export function date(tick: number) {
  return 'Год ' + (1 + Math.floor(tick / YEAR)) + ' · День ' + (1 + Math.floor((tick % YEAR) / DAY))
}
export function stats(w: World, n: Nation) {
  const list = w.buildings.filter((b) => b.nation === n.id)
  const count = (k: Kind) => list.filter((b) => b.kind === k).length
  const residents = w.people.filter((a) => a.nation === n.id)
  return {
    list,
    residents,
    capacity: count('house') * 4,
    pop: residents.length,
    farms: count('farm'),
    mills: count('mill'),
    schools: count('school'),
  }
}
export type Command = (
  | { type: 'found' }
  | { type: 'add' }
  | { type: 'build'; kind: Exclude<Kind, 'hall'> }
  | { type: 'paint'; terrain: number; radius: number }
) &
  Point
export type Selection = { type: 'person' | 'building' | 'nation' | 'tile'; id: number }
