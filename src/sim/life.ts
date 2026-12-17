import {
  YEAR,
  DAY,
  clamp,
  jobs,
  careers,
  event,
  type World,
  type Person,
  type Nation,
  type Good,
} from './model'
import { hash } from './map'

export const qualities = [
  'Трудолюбие',
  'Лень',
  'Смелость',
  'Осторожность',
  'Доброта',
  'Агрессивность',
  'Общительность',
  'Любознательность',
  'Амбициозность',
  'Эгоизм',
  'Терпеливость',
  'Лидерство',
]
export const goals = [
  'Создать семью',
  'Освоить любимое дело',
  'Стать старостой',
  'Получить образование',
  'Найти новый дом',
  'Помогать близким',
]
export const phase = (age: number) =>
  age < 3 * YEAR ? 0 : age < 12 * YEAR ? 1 : age < 18 * YEAR ? 2 : age < 62 * YEAR ? 3 : 4
export const phases = [
  'Младенчество',
  'Детство',
  'Подростковый возраст',
  'Взрослый возраст',
  'Пожилой возраст',
]
export const adult = (a: Person) => a.age >= 18 * YEAR
export const cold = (tick: number) => tick % YEAR >= YEAR * 0.8
export const women = new Set(
  'Мира Кира Лина Марта Ника Адель Флора Ева Анна Вера Нина Зоя Алина София Ольга Нора'.split(' '),
)
export interface Memory {
  tick: number
  text: string
  impact: number
}
export interface Identity {
  female: boolean
  hair: number
  skin: number
  temperament: number[]
  talent: number
  aptitude: number
  goal: number
  parents: number[]
  children: number[]
  spouse: number
  guardian: number
  nextChild: number
  contacts: Map<number, number>
  memories: Memory[]
  history: Memory[]
  marked: boolean
  death: number
  generation: number
  mood: number
  joy: number
  satisfaction: number
  nutrition: number
  fitness: number
  condition: string
  severity: number
  longevity: number
  literacy: number
  practice: number[]
  lastJob: number
  lastWork: number
  lastStudy: number
  lastSocial: number
  lastRest: number
  lastCare: number
  lastTravel: number
  achievements: number
  trip: number
  formerTown: number
}
export interface Journey {
  id: number
  members: number[]
  from: number
  to: number
  goal: number
  departure: number
  why: string
  cargo: Good[]
  moving: boolean
}
export function identity(
  w: World,
  id: number,
  name: string,
  age: number,
  origin: string,
): Identity {
  const h = (k: number) => hash(id, k, w.seed ^ 1721)
  const temperament = qualities.map((_, i) => Math.floor(10 + h(i + 10) * 81))
  const goal = temperament[8] + temperament[11] > 144 ? 2 : Math.floor(h(3) * goals.length)
  return {
    female: women.has(name.split(' ')[0]),
    hair: Math.floor(h(1) * 4),
    skin: Math.floor(h(2) * 3),
    temperament,
    talent: careers[Math.floor(h(4) * careers.length)],
    aptitude: 0.72 + 0.62 * h(6),
    goal,
    parents: [],
    children: [],
    spouse: 0,
    guardian: 0,
    nextChild: 0,
    contacts: new Map(),
    memories: [],
    history: [{ tick: w.tick, text: origin, impact: 0 }],
    marked: false,
    death: -1,
    generation: 0,
    mood: 65,
    joy: 65,
    satisfaction: 60,
    nutrition: 75,
    fitness: 90,
    condition: '',
    severity: 0,
    longevity: 73 + h(5) * 12,
    literacy: age >= 18 * YEAR ? Math.floor(h(7) * 45) : 0,
    practice: jobs.map(() => 0),
    lastJob: -1,
    lastWork: w.tick,
    lastStudy: w.tick,
    lastSocial: w.tick,
    lastRest: w.tick,
    lastCare: -DAY,
    lastTravel: -10 * YEAR,
    achievements: 0,
    trip: 0,
    formerTown: -1,
  }
}

// Rebuilt only after membership changes. Nothing in this table is serialized.
interface Directory {
  active: Map<number, Person>
  towns: Person[][]
}
const caches = new WeakMap<World, Directory>()
export function invalidate(w: World) {
  caches.delete(w)
}
export function directory(w: World) {
  let d = caches.get(w)
  if (!d) {
    d = { active: new Map(), towns: w.nations.map(() => []) }
    for (const a of w.people) {
      d.active.set(a.id, a)
      d.towns[a.nation].push(a)
    }
    caches.set(w, d)
  }
  return d
}
export const lookup = (w: World, id: number) => directory(w).active.get(id) ?? w.archive.get(id)
export function remember(w: World, a: Person, text: string, impact: number, permanent = false) {
  const e = { tick: w.tick, text, impact }
  if (permanent) a.history.push(e)
  if (impact) {
    a.memories.unshift(e)
    if (a.memories.length > 12) a.memories.pop()
    a.mood = clamp(a.mood + impact, 0, 100)
  }
}
export const weight = (m: Memory, tick: number) =>
  m.impact * Math.exp(-(tick - m.tick) / (DAY * (Math.abs(m.impact) >= 20 ? 90 : 8)))
export function milestone(w: World, a: Person, bit: number, text: string, impact = 6) {
  if (a.achievements & (1 << bit)) return
  a.achievements |= 1 << bit
  remember(w, a, text, impact, true)
}
export function amend(w: World, id: number, name?: string) {
  const a = lookup(w, id)
  if (!a) return
  if (name === undefined) a.marked = !a.marked
  else if (name.trim() && a.death < 0) {
    const next = Array.from(name.trim()).slice(0, 32).join('')
    if (next === a.name) return
    remember(w, a, 'Смена имени · ' + a.name + ' → ' + next, 0, true)
    a.name = next
  }
}
export function drift(a: Person, k: number, delta: number) {
  a.temperament[k] = clamp(a.temperament[k] + delta, 0, 100)
}
export const learning = (a: Person, k: number) =>
  a.aptitude * (a.talent === k ? 1.55 : 1) * (0.8 + a.temperament[7] * 0.004 + a.literacy * 0.002)
export const quality = (a: Person, k: number) =>
  clamp(20 + a.skills[k] * 0.56 + a.fitness * 0.12 + a.mood * 0.11 + a.satisfaction * 0.1, 0, 100)
export function practice(w: World, a: Person, k: number, amount: number, work = true) {
  const before = a.skills[k]
  a.skills[k] = Math.min(100, before + amount * learning(a, k) * (1 - before * 0.008))
  if (work) {
    a.lastWork = w.tick
    a.practice[k]++
    a.lastJob = k
    if (a.practice[k] === 1) remember(w, a, 'Начало работы · ' + jobs[k], 5, true)
    a.satisfaction +=
      ((a.favorite === k ? 84 : 48) + (a.talent === k ? 10 : 0) + before * 0.12 - a.satisfaction) *
      0.08
    if (a.practice[k] % 60 === 0) drift(a, 0, 0.4)
  }
  if (before < 65 && a.skills[k] >= 65) {
    remember(w, a, 'Мастерство · ' + jobs[k], 12, true)
    if (a.goal === 1 && k === a.favorite) milestone(w, a, 8, 'Цель достигнута · ' + goals[1])
  }
}
export function archive(w: World, a: Person, n: Nation) {
  const cause = a.hunger > 92 ? 'голод' : a.condition || 'старость'
  a.death = w.tick
  w.totals.deaths++
  remember(w, a, 'Смерть · ' + cause, 0, true)
  const live = directory(w).active
  const close = new Set([...a.children, ...a.parents, a.spouse, ...a.contacts.keys()])
  for (const id of close) {
    const b = live.get(id)
    if (!b || b.death >= 0) continue
    const kin = b.spouse === a.id || a.parents.includes(id) || a.children.includes(id)
    if (kin || (b.contacts.get(a.id) ?? 0) > 45)
      remember(w, b, 'Утрата · ' + a.name, kin ? -34 : -15, kin)
    if (b.spouse === a.id) b.spouse = 0
    b.contacts.delete(a.id)
  }
  a.contacts.clear()
  w.archive.set(a.id, a)
  event(w, n, 'Смерть · ' + a.name + ' · ' + cause)
}
