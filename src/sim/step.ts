import { project, economyDay, schedule } from './economy/market'
import { considerMigration, tickTrips } from './migration'
import { water, DAY, YEAR, costOf, goods, pos, random, type Nation, type World } from './model'
import { available, construct, spaced } from './world'
import { neighbors, indexFor, type Index } from './paths'
import { ecology } from './resources'
import { tickResidents } from './execute'
import { house, births, encounters } from './households'
import { directory } from './life'
import { dailyHealth } from './wellbeing'
import { knowledge, lessons } from './vocations'

function town(w: World, n: Nation, ix: Index) {
  const people = directory(w).towns[n.id],
    pop = people.length
  if (!pop) {
    knowledge(w, n, people)
    return
  }
  const d = ix.districts[n.id],
    capacity = d.houses.length * 4
  for (const a of people) dailyHealth(w, a, n)
  knowledge(w, n, people)
  const fed = people.filter((a) => a.hunger < 65).length
  n.culture += Math.min(fed, capacity) * (d.school >= 0 ? 0.018 : 0.012)
  const next =
    capacity <= pop + 2
      ? 'house'
      : d.fields.length * 9 < pop
        ? 'farm'
        : pop >= 8 && d.clinic < 0
          ? 'clinic'
          : pop >= 9 && d.school < 0
            ? 'school'
            : project(w, n)
  if (next && !d.sites.length) {
    const stock = available(w, n),
      cost = costOf(next)
    if (goods.every((k) => stock[k] >= cost[k])) {
      const spots = d.open.filter(
        (i) =>
          !w.sources.has(i) &&
          !w.locks.has(i) &&
          spaced(w, pos(i), next === 'port' ? 2.2 : 2.45) &&
          (next !== 'port' || neighbors(i).some((j) => water(w.tiles[j]))),
      )
      if (!spots.length && next === 'port') w.economy.towns[n.id].port = -2
      if (spots.length)
        construct(w, n, next, pos(spots[Math.floor(random(w) * Math.min(spots.length, 24))]))
    }
  }
  births(w, n, people, capacity)
}
export function step(w: World) {
  w.tick++
  const ix = indexFor(w)
  if (w.tick === 1 || w.tick % DAY === 0)
    for (const n of w.nations) house(w, directory(w).towns[n.id], ix.districts[n.id])
  if (w.tick % 30 === 0) schedule(w)
  tickResidents(w, ix)
  tickTrips(w)
  if (w.tick % (DAY / 4) === 0) {
    ecology(w)
    for (const n of w.nations) {
      const people = directory(w).towns[n.id]
      encounters(w, people)
      lessons(w, people, n)
    }
  }
  if (w.tick % DAY === 0)
    for (const n of w.nations) {
      economyDay(w, n)
      town(w, n, indexFor(w))
    }
  if (w.tick % YEAR === 0 && w.tick >= 2 * YEAR) for (const n of w.nations) considerMigration(w, n)
}
