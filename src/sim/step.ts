import { DAY, costOf, event, goods, pos, random, stats, type Nation, type World } from './model'
import { available, construct, resident, spaced } from './world'
import { indexFor, type Index } from './paths'
import { ecology } from './resources'
import { tickResidents } from './execute'

function town(w: World, n: Nation, ix: Index) {
  const { pop, residents, capacity, farms, schools, list } = stats(w, n)
  if (!pop) return
  const fed = residents.filter((a) => a.hunger < 65).length
  const adults = residents.filter((a) => a.job !== 4).length
  n.science += adults * (0.009 + 0.015 * schools)
  n.culture += Math.min(fed, capacity) * (0.012 + 0.006 * schools)
  const district = ix.districts[n.id]
  const next = capacity <= pop + 1 ? 'house' : farms * 9 < pop ? 'farm' : null
  if (next && !list.some((b) => b.site)) {
    const stock = available(w, n),
      cost = costOf(next)
    if (goods.every((k) => stock[k] >= cost[k])) {
      const spots = district.open.filter(
        (i) => !w.sources.has(i) && !w.locks.has(i) && spaced(w, pos(i)),
      )
      if (spots.length)
        construct(w, n, next, pos(spots[Math.floor(random(w) * Math.min(spots.length, 24))]))
    }
  }
  if (
    w.tick >= n.nextBirth &&
    pop < capacity &&
    n.food > pop * 2 &&
    adults >= 2 &&
    fed >= pop * 0.75
  ) {
    const a = resident(w, n, n, true)
    n.nextBirth = w.tick + DAY * (3 + Math.floor(random(w) * 4))
    event(w, n, 'Рождение · ' + a.name)
  }
}
export function step(w: World) {
  w.tick++
  const ix = indexFor(w)
  if (w.tick === 1 || w.tick % 30 === 0) {
    const counts = w.nations.map(() => 0)
    for (const a of w.people)
      a.home = ix.districts[a.nation].houses[Math.floor(counts[a.nation]++ / 4)] ?? -1
  }
  tickResidents(w, ix)
  if (w.tick % (DAY / 4) === 0) ecology(w)
  if (w.tick % DAY === 0) for (const n of w.nations) town(w, n, indexFor(w))
}
