import { workshops, professions, type Crop } from './economy/catalog'
import type { economy, Freight, Order, Plot } from './economy/types'
import type { Identity, Journey } from './life'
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
export const jobs = [
  'Фермер',
  'Лесоруб',
  'Добытчик камня',
  'Строитель',
  'Ребёнок',
  'Рыбак',
  'Собиратель',
  'Шахтёр',
  'Переносчик',
  'Каменщик',
  'Безработный',
  'Врач',
  'Учитель',
  'Староста',
  ...professions,
]
export const DOCTOR = 11,
  TEACHER = 12,
  LEADER = 13
export const careers = jobs.map((_, i) => i).filter((i) => i !== 4 && i !== 10)
export const CHILD = 4,
  UNEMPLOYED = 10,
  BAG = 8
export const goods = ['food', 'wood', 'stone', 'ore', 'herb'] as const
export type Good = (typeof goods)[number]
export const goodNames = {
  food: 'Еда',
  wood: 'Древесина',
  stone: 'Камень',
  ore: 'Руда',
  herb: 'Травы',
}
export type Stock = Record<Good, number>
export const emptyStock = (): Stock => ({ food: 0, wood: 0, stone: 0, ore: 0, herb: 0 })
export const sourceNames = {
  tree: 'Дерево',
  rock: 'Валуны',
  ore: 'Рудная жила',
  berry: 'Ягодный куст',
  fish: 'Косяк рыбы',
  crop: 'Посевы',
  herb: 'Лечебные травы',
}
export type SourceKind = keyof typeof sourceNames
export const product: Record<SourceKind, Good> = {
  tree: 'wood',
  rock: 'stone',
  ore: 'ore',
  berry: 'food',
  fish: 'food',
  crop: 'food',
  herb: 'herb',
}
export interface Source {
  kind: SourceKind
  amount: number
  capacity: number
  // -1 when not growing. For a tree this is also the time of felling.
  since: number
  ready: number
}
export const actions = {
  contract: 'Выполняет заказ',
  plow: 'Готовит землю',
  water: 'Поливает посадки',
  idle: 'Ищет занятие',
  walk: 'Прогуливается',
  play: 'Играет',
  chat: 'Общается',
  study: 'Учится',
  teach: 'Ведёт урок',
  mentor: 'Обучает ремеслу',
  lead: 'Организует работы',
  care: 'Заботится о близких',
  provision: 'Берёт еду для дома',
  deliver: 'Несёт еду домой',
  herb: 'Собирает травы',
  prepare: 'Готовит лекарство',
  treat: 'Лечит пациента',
  recover: 'Восстанавливается',
  pack: 'Собирает вещи',
  travel: 'Переезжает',
  back: 'Возвращается в поселение',
  eat: 'Ест',
  rest: 'Отдыхает',
  store: 'Разгружает на складе',
  tree: 'Рубит дерево',
  rock: 'Добывает камень',
  ore: 'Добывает руду',
  berry: 'Собирает ягоды',
  fish: 'Ловит рыбу',
  sow: 'Засевает поле',
  crop: 'Собирает урожай',
  take: 'Забирает материалы',
  supply: 'Доставляет материалы',
  masonry: 'Обрабатывает камень',
  build: 'Возводит здание',
}
export type Action = keyof typeof actions
export interface Task {
  action: Action
  target: number
  destination: number
  reason: string
  duration: number
  remaining: number
  start: number
  order?: Order
  lock: boolean
}
export const traits = ['Домосед', 'Непоседа', 'Трудолюбивый', 'Бережливый']
export interface Site {
  delivered: Stock
  masonry: number
  work: number
  total: number
}
export function costOf(kind: Kind): Stock {
  const { wood, stone } = buildings[kind]
  return { wood, stone, herb: 0, ore: kind === 'school' ? 2 : 0, food: kind === 'farm' ? 1 : 0 }
}
export const MAX_SKILL = 100

export const buildings = {
  ...workshops,
  hall: {
    name: 'Ратуша',
    wood: 10,
    stone: 4,
    info: 'Здесь жители хранят запасы и распределяют работу.',
  },
  house: { name: 'Дом', wood: 12, stone: 4, info: 'Даёт жильё четырём жителям.' },
  farm: {
    name: 'Поле',
    wood: 6,
    stone: 1,
    info: 'Фермеры сеют и собирают урожай. Для первого посева нужно зерно.',
  },
  mill: {
    name: 'Мельница',
    wood: 20,
    stone: 10,
    info: 'Перерабатывает пшеницу в муку и сокращает потери при сборе урожая.',
  },
  clinic: {
    name: 'Лечебница',
    wood: 14,
    stone: 7,
    info: 'Здесь врачи готовят лекарства из трав и лечат жителей.',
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
  ore: number
  herb: number
  remedies: number
  leader: number
  term: number
  expertise: number[]
  safety: number
}
export interface Building extends Point {
  id: number
  nation: number
  kind: Kind
  built: number
  pantry?: number
  owner?: number
  plot?: Plot
  furniture?: number
  stored?: number
  site?: Site
}
export interface Person extends Point, Identity {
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
  route: number[]
  task: Task
  load: number
  resource: Good
  skills: number[]
  favorite: number
  trait: number
  home: number
  completed: number
  crop?: Crop
  freight?: Freight
  coat?: number
  wage?: number
  employer?: number
  shopping?: number
}
export const idleTask = (
  start: number,
  duration = 0,
  reason = 'Оцениваю потребности поселения',
): Task => ({
  action: 'idle',
  target: -1,
  destination: -1,
  reason,
  duration,
  remaining: duration,
  start,
  lock: false,
})
export const counters = () => ({
  births: 0,
  deaths: 0,
  couples: 0,
  treated: 0,
  prepared: 0,
  illnesses: 0,
  injuries: 0,
  lessons: 0,
  apprentices: 0,
  care: 0,
  conflicts: 0,
  friends: 0,
  moves: 0,
  familyMoves: 0,
  founded: 0,
  lost: 0,
})
export interface World {
  version: 4
  economy: ReturnType<typeof economy>
  archive: Map<number, Person>
  trips: Journey[]
  totals: ReturnType<typeof counters>
  sources: Map<number, Source>
  locks: Map<number, number>
  // Conservation ledger, independent of the current inventory totals.
  accounting: {
    introduced: Stock
    grown: Stock
    removed: Stock
    lostCargo: Stock
    consumed: Stock
    used: Stock
    harvested: Stock
  }
  natureRevision: number
  seed: number
  rng: number
  tick: number
  serial: number
  tiles: Uint8Array
  nations: Nation[]
  people: Person[]
  buildings: Building[]
  events: { tick: number; nation: number; text: string }[]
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
  const count = (k: Kind) => list.filter((b) => b.kind === k && !b.site).length
  const residents = w.people.filter((a) => a.nation === n.id)
  return {
    list,
    residents,
    capacity: count('house') * 4,
    pop: residents.length,
    farms: count('farm'),
    mills: count('mill'),
    schools: count('school'),
    clinics: count('clinic'),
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
