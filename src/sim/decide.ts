import { count, bay } from './economy/ledger'
import { contract, unload } from './economy/work'
import { quality, adult } from './life'
import { dependents } from './households'
import { services, type Services } from './vocations'
import {
  CHILD,
  DAY,
  YEAR,
  DOCTOR,
  TEACHER,
  LEADER,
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
  plow: 0,
  water: 0,
  sow: 0,
  herb: 6,
  prepare: DOCTOR,
  treat: DOCTOR,
  teach: TEACHER,
  lead: LEADER,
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
  contract: 10,
  plow: 14,
  water: 11,
  idle: 14,
  play: 48,
  chat: 54,
  study: 72,
  teach: 110,
  mentor: 97,
  lead: 60,
  care: 24,
  provision: 9,
  deliver: 8,
  herb: 20,
  prepare: 34,
  treat: 26,
  recover: 100,
  pack: 30,
  travel: 1,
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
  const speed =
    job === undefined
      ? 1
      : (0.78 + quality(a, job) * 0.007) *
        (0.6 + a.fitness * 0.004) *
        (0.85 + a.mood * 0.002) *
        (0.94 + a.temperament[0] * 0.0012) *
        (1 + w.nations[a.nation].expertise[job] * 0.001)
  const duration = Math.ceil(effort[action] / speed)
  return { action, target, destination, reason, lock, duration, remaining: duration, start: w.tick }
}
export function missingMaterial(b: import('./model').Building) {
  const cost = costOf(b.kind)
  return goods.find((k) => cost[k] > b.site!.delivered[k])
}

export interface Demand {
  services: Services
  population: number
  housed: number
  inTransit: Record<Good, number>
  needs: Record<Good, number>
}
export function demand(w: World, ix: Index, id: number, residents: Person[]): Demand {
  const d = ix.districts[id]
  const inTransit = { food: 0, wood: 0, stone: 0, ore: 0, herb: 0 }
  const needs = {
    food: Math.max(28, residents.length * 6),
    wood: 60,
    stone: 36,
    ore: 10,
    herb: d.clinic >= 0 ? 5 : 0,
  }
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
  return {
    services: services(residents),
    population: residents.length,
    housed: d.houses.length * 4,
    needs,
    inTransit,
  }
}

// Only called between assignments. This module reads the world without changing it.
export function choose(w: World, a: Person, ix: Index, need: Demand): Task {
  const n = w.nations[a.nation],
    d = ix.districts[n.id],
    store = hall(n)
  if (ix.owner[atCell(a)] !== a.nation)
    return makeTask(w, a, 'back', store, store, 'Границы изменились. Ищу обход к складу.')
  if (a.freight) return unload(w, a)
  if (a.load) {
    const unload = a.resource === 'herb' && d.clinic >= 0 ? d.clinic : store
    return makeTask(
      w,
      a,
      'store',
      unload,
      unload,
      a.resource === 'herb'
        ? 'Доставлю травы в лечебницу.'
        : 'Несу груз на склад, чтобы освободить инвентарь.',
    )
  }
  const child = a.job === CHILD
  const [
    work,
    lazy,
    brave,
    cautious,
    kind,
    anger,
    outgoing,
    curious,
    ambition,
    selfish,
    patient,
    leader,
  ] = a.temperament
  const svc = need.services
  const home = a.home >= 0 ? a.home : store
  const pantry = ix.buildingAt.get(home)?.pantry ?? 0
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
          (a.job === job ? a.satisfaction * 0.1 + a.joy * 0.03 : a.joy < 40 ? 5 : 0) +
          (a.talent === job ? 4 : 0) +
          (work - lazy) * 0.09 +
          patient * 0.035 +
          (a.goal === 1 && a.favorite === job ? 7 : 0) +
          (job === 1 || job === 2 || job === 7 ? (brave - cautious) * 0.09 : 0) +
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
  if ((n.food > 0 || pantry) && a.hunger >= (a.age < 3 * YEAR && a.guardian ? 61 : 43))
    score(
      'eat',
      a.hunger >= 66 ? 350 : 168 + a.hunger,
      pantry ? home : store,
      pantry ? home : store,
      pantry ? 'Дома есть еда для семьи.' : 'Голод растёт, на складе есть еда.',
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
  if (a.condition) {
    const clinic = d.clinic >= 0 ? d.clinic : home
    score(
      'recover',
      205,
      clinic,
      clinic,
      d.clinic >= 0 ? 'Нужно обратиться к врачу.' : 'Восстанавливаю силы дома.',
    )
    return choice!
  }
  const school = d.school >= 0 ? d.school : store
  if (a.age < 3 * YEAR) {
    score('play', 65, home, home, 'Играю рядом с семьёй.')
    return choice!
  }
  if (w.tick - a.lastStudy > DAY * (child ? 0.35 : 3) && a.energy > 35) {
    score(
      'study',
      (child ? 64 : 9) +
        curious * 0.27 +
        ambition * 0.05 +
        (a.goal === 3 ? 14 : 0) +
        (svc.teaching || svc.mentor ? 17 : 0) +
        (child && a.age >= 12 * YEAR ? 14 : 0),
      school,
      school,
      svc.mentor
        ? 'Хочу перенять опыт мастера.'
        : d.school >= 0
          ? 'Хочу учиться в школе.'
          : 'Уделю время самостоятельным занятиям.',
    )
  }
  if (child) score('play', a.age >= 12 * YEAR ? 20 : 35, store, store, 'Играю с другими детьми.')
  if (w.tick - a.lastSocial > DAY * (2 - outgoing * 0.016))
    score(
      'chat',
      16 +
        (outgoing + anger * 0.12) * 0.26 +
        (a.goal === 0 && !a.spouse ? 21 : 0) +
        (a.mood < 45 ? 8 : 0),
      store,
      store,
      'Хочу встретиться с соседями.',
    )
  if (!child) {
    if (
      a.home >= 0 &&
      n.food > 2 &&
      pantry < 2 &&
      (a.spouse || a.children.length || a.goal === 0)
    ) {
      score('provision', pantry ? 45 : 89, home, store, 'Дома заканчивается еда.')
    }
    if (w.tick - a.lastCare > DAY && adult(a)) {
      for (const p of dependents(w, a)) {
        if (
          p.trip ||
          p.route.length ||
          w.tick - p.lastCare < DAY ||
          !(p.condition || p.age < 6 * YEAR || p.age >= 65 * YEAR)
        )
          continue
        const place = atCell(p)
        if (ix.owner[place] === a.nation)
          score(
            'care',
            58 +
              (kind - selfish) * 0.28 +
              (a.goal === 5 ? 18 : 0) +
              (p.condition || p.hunger > 35 ? 35 : 0) +
              (p.age < 3 * YEAR && p.hunger > 40 ? 75 : 0),
            p.id,
            place,
            'Нужна помощь · ' + p.name,
          )
      }
    }
    if (d.clinic >= 0) {
      if (n.herb && n.remedies < 4 && !svc.mixing)
        score(
          'prepare',
          n.remedies ? 49 : 95,
          d.clinic,
          d.clinic,
          'Приготовлю лекарство из собранных трав.',
        )
      if (n.remedies && svc.patient && !svc.treating)
        score(
          'treat',
          126 + kind * 0.18,
          svc.patient.id,
          d.clinic,
          'Пациент ждёт помощи · ' + svc.patient.name,
        )
    }
    if (svc.students) {
      if (d.school >= 0 && !svc.teaching && a.literacy > 20)
        score(
          'teach',
          36 + a.literacy * 0.18 + patient * 0.13,
          school,
          school,
          'В школе ждут ученики.',
        )
      if (!svc.mentor && Math.max(...a.skills) >= 40)
        score(
          'mentor',
          (a.age >= 62 * YEAR ? 65 : 32) + kind * 0.11 + patient * 0.09,
          school,
          school,
          'Передам опыт ученикам.',
        )
    }
    if (
      !n.leader &&
      !svc.applicant &&
      a.age >= 21 * YEAR &&
      (a.goal === 2 || leader + ambition > 95)
    )
      score(
        'lead',
        15 + leader * 0.32 + ambition * 0.28 + (a.goal === 2 ? 40 : 0),
        store,
        store,
        'Хочу координировать работы поселения.',
      )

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
        if (
          n[missing] > 0 ||
          (missing === 'stone' &&
            (count(w.economy.towns[n.id].public, 'blocks') ||
              count(w.economy.towns[n.id].public, 'brick')))
        )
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
    for (const kind of ['crop', 'herb', 'berry', 'fish', 'tree', 'rock', 'ore'] as SourceKind[]) {
      const k = product[kind]
      if (!need.needs[k] || n[k] + need.inTransit[k] >= bay[k]) continue
      const deficit = 1 - (n[k] + need.inTransit[k]) / need.needs[k]
      if (deficit <= 0 && kind !== 'crop') continue
      let priority = 28 + deficit * (a.trait === 3 ? 60 : 47)
      if (k === 'food' && urgency) priority += 85
      if (kind === 'crop') priority += 20
      if (kind === 'herb' && n.remedies === 0) priority += 30
      for (const { i, at } of d.sources[kind]) {
        const src = w.sources.get(i)
        if (!src || src.kind !== kind || w.locks.has(i)) continue
        if (!src.amount) {
          if (kind === 'crop') {
            const plot = ix.buildingAt.get(i)?.plot,
              e = w.economy.towns[n.id]
            if (deficit > 0 && plot && src.ready >= 0 && plot.water < 3)
              score('water', priority + 18, i, at, 'Всходам нужна вода.', true)
            if (plot && src.ready < 0 && deficit > -0.15 && e.temp > 0 && plot.seeds)
              score(
                plot.prep ? 'sow' : 'plow',
                priority + 6,
                i,
                at,
                plot.prep
                  ? 'Подберу культуру с учётом погоды и цен.'
                  : 'Рыхлю почву перед посевом.',
                true,
              )
          }
          continue
        }
        if (kind === 'fish' && src.amount <= 2 && !urgency) continue
        if (deficit <= 0) continue
        const reason =
          k === 'herb'
            ? 'Лечебнице нужны свежие травы.'
            : k === 'food'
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
  if (!child) {
    const offer = contract(w, a, best)
    if (offer) return offer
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
  return task.order?.job ?? workJob[task.action] ?? a.job
}
