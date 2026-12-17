import { indexFor } from './paths'
import {
  DAY,
  YEAR,
  CHILD,
  UNEMPLOYED,
  clamp,
  random,
  type Person,
  type World,
  type Nation,
} from './model'
import { cold, remember, weight, phase, milestone, phases, drift, adult } from './life'

export function needs(w: World, a: Person) {
  a.age++
  if (a.age === 3 * YEAR || a.age === 12 * YEAR || a.age === 18 * YEAR || a.age === 62 * YEAR) {
    if (a.age === 18 * YEAR) a.job = UNEMPLOYED
    remember(w, a, phases[phase(a.age)], 5, true)
  }
  a.hunger = Math.min(100, a.hunger + 0.103 * a.appetite * (a.job === CHILD ? 0.69 : 1))
  a.energy = Math.max(
    0,
    a.energy - 0.089 * a.stamina * (a.route.length ? 1.12 : 1) * (1.25 - a.fitness * 0.0025),
  )
  if (a.hunger > 92) a.health -= 0.09
  else if (a.hunger < 50 && !a.condition) a.health = Math.min(100, a.health + 0.011)
  if (a.condition) a.health -= a.severity * 0.000045
}
export function dailyHealth(w: World, a: Person, n: Nation) {
  const chill = cold(w.tick) && !a.coat ? (a.home < 0 ? 22 : 3) : 0
  const years = a.age / YEAR,
    old = Math.max(0, years - 55)
  a.nutrition += ((a.hunger < 48 ? 95 : a.hunger < 72 ? 55 : 5) - a.nutrition) * 0.14
  a.fitness = clamp(
    50 +
      a.health * 0.32 +
      a.nutrition * 0.18 -
      old * 1.35 -
      a.severity * 0.42 -
      chill -
      a.hunger * 0.09,
    8,
    100,
  )
  const danger = 100 - n.safety
  if (!a.condition && !a.trip) {
    const work = ['tree', 'rock', 'ore', 'build', 'masonry'].includes(a.task.action)
    const chance =
      0.0014 +
      chill * 0.0008 +
      (100 - a.fitness) * 0.00008 +
      old * 0.000065 +
      (a.energy < 12 ? 0.007 : 0)
    const injury =
      work && random(w) < 0.015 + 0.00012 * (a.temperament[2] - a.temperament[3] + danger)
    if (injury || random(w) < chance) {
      a.condition = injury ? 'Травма' : 'Болезнь'
      a.severity = 35 + random(w) * 52
      a.health -= a.severity * 0.17
      if (injury) {
        w.totals.injuries++
        drift(a, 3, 4)
      } else w.totals.illnesses++
      remember(w, a, a.condition, -11)
      milestone(w, a, injury ? 1 : 2, injury ? 'Первая травма' : 'Первое заболевание', 0)
    }
  } else if (a.condition) {
    a.severity = Math.max(
      0,
      a.severity - 2 - a.nutrition * 0.042 - (a.home >= 0 ? 3 : 0) - (a.energy > 55 ? 2 : 0),
    )
    if (a.severity <= 0) {
      a.condition = ''
      remember(w, a, 'Выздоровление', 9)
    }
  }
  if (chill > 10) a.health -= 1
  const friends = [...a.contacts.values()]
  const relations = friends.reduce((sum, v) => sum + v, 0)
  const memories = a.memories.reduce((s, m) => s + weight(m, w.tick), 0)
  const family = (a.spouse ? 5 : 0) + (a.guardian || a.children.length ? 3 : 0)
  const rest = w.tick - a.lastRest < DAY * 6 ? 4 : -3
  const company = w.tick - a.lastSocial < DAY * 4 ? 3 : -a.temperament[6] * 0.08
  const work =
    adult(a) && w.tick - a.lastWork > DAY * 12 ? -a.temperament[8] * 0.11 : a.satisfaction * 0.08
  const target = clamp(
    8 +
      (a.home < 0 ? -10 : 11) +
      a.nutrition * 0.14 +
      a.health * 0.15 +
      n.safety * 0.1 +
      a.energy * 0.075 +
      family +
      clamp(relations * 0.016, -14, 9) +
      work +
      company +
      rest +
      (indexFor(w).buildingAt.get(a.home)?.furniture ? 4 : 0) -
      Math.max(0, w.economy.towns[n.id].rates[0] - 14) * 0.45 +
      memories -
      chill * 0.4,
    0,
    100,
  )
  a.mood += (target - a.mood) * 0.42
  a.joy += (a.mood - a.joy) * 0.032
  const limit =
    a.longevity +
    (a.nutrition - 75) * 0.06 +
    (a.health - 85) * 0.065 +
    (a.home < 0 ? -4 : 1) +
    Math.min(4, n.expertise[11] * 0.035 + n.remedies * 0.12)
  if (years >= limit && years > 60) a.health = 0
}
