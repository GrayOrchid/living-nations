import { stow } from './economy/ledger'
import {
  DAY,
  YEAR,
  land,
  pos,
  PLAIN,
  colors,
  emptyStock,
  event,
  type World,
  type Nation,
  type Person,
  type Good,
} from './model'
import { indexFor, neighbors, route } from './paths'
import { households } from './households'
import { atCell, hall, makeTask } from './decide'
import { move, release } from './execute'
import { adult, directory, invalidate, remember, milestone } from './life'
import { found, canPlace, available } from './world'

// Rare, long-distance journeys use a separate flood fill across political borders.
function roads(w: World, origin: number) {
  const parent = new Int32Array(w.tiles.length).fill(-1)
  const queue = [origin]
  parent[origin] = origin
  for (const i of queue)
    for (const j of neighbors(i)) {
      if (parent[j] !== -1 || !land(w.tiles[j])) continue
      queue.push(j)
      parent[j] = i
    }
  const path = (i: number) => {
    const result: number[] = []
    if (parent[i] < 0) return null
    while (i !== origin) {
      result.push(i)
      i = parent[i]
    }
    return result
  }
  return { queue, path }
}
function prospect(w: World, n: Nation) {
  const d = indexFor(w).districts[n.id],
    pop = directory(w).towns[n.id].length
  const room = d.houses.length * 4 - pop
  const food = n.food / Math.max(1, pop)
  const jobs = d.sites.length * 5 + (food < 4 ? 4 : 0)
  const score =
    Math.min(6, food) * 3 -
    w.economy.towns[n.id].rates[0] * 0.22 +
    Math.min(room, 5) * 2 +
    n.safety * 0.24 +
    (d.clinic >= 0 ? 6 : 0)
  return { n, d, pop, room, food, jobs, score }
}
type Prospect = ReturnType<typeof prospect>
function reason(w: World, a: Person, local: Prospect, dest: Prospect) {
  const nearFamily = a.parents.some((id) => directory(w).active.get(id)?.nation === dest.n.id)
  const factors: [number, string][] = [
    [local.food < 2 && dest.food > local.food ? 30 : 0, 'Не хватает еды'],
    [a.home < 0 ? 22 : 0, 'Нужно жильё'],
    [local.n.safety < 65 ? 20 : 0, 'Ищу безопасное место'],
    [nearFamily ? 11 : 0, 'Ближе к родным'],
    [w.tick - a.lastWork > DAY * 12 && dest.jobs > local.jobs ? 15 : 0, 'Ищу работу'],
    [local.d.school < 0 && dest.d.school >= 0 ? a.temperament[7] * 0.21 : 0, 'Хочу учиться'],
    [a.goal === 4 && a.formerTown < 0 ? 13 : 0, 'Хочу начать новую жизнь'],
    [Math.max(0, dest.score - local.score), 'Условия жизни лучше'],
  ]
  const [bonus, why] = factors.sort((x, y) => y[0] - x[0])[0]
  return {
    why,
    value:
      bonus +
      (dest.score - local.score) * 0.45 +
      (a.temperament[2] - a.temperament[3]) * 0.06 +
      Math.max(0, 55 - a.joy) * 0.5,
  }
}
function plan(w: World, group: Person[], goal: number, to: number, why: string) {
  const town = w.nations[group[0].nation],
    store = hall(town)
  const ix = indexFor(w)
  if (group.some((a) => a.load || a.freight || a.trip || ix.owner[atCell(a)] !== town.id)) return
  const id = w.serial++
  const cargo: Good[] = group.map(() => 'food')
  if (to < 0) {
    cargo[0] = 'wood'
    cargo[1] = 'wood'
    cargo[2] = 'stone'
  }
  for (const a of group) {
    release(w, a)
    a.trip = id
    a.task = makeTask(w, a, 'pack', store, store, why + '. Собираемся у склада.')
    a.route = route(ix, atCell(a), store)!
  }
  w.trips.push({
    id,
    members: group.map((p) => p.id),
    to,
    from: town.id,
    goal,
    why,
    cargo,
    departure: w.tick,
    moving: false,
  })
}
function site(w: World, queue: number[], n: Nation) {
  for (const i of queue) {
    if (w.tiles[i] !== PLAIN || w.sources.has(i)) continue
    const p = pos(i)
    const range = Math.hypot(n.x - p.x, n.y - p.y)
    if (range < 18 || range > 29) continue
    if (canPlace(w, { type: 'found', ...p })) continue
    let food = false,
      wood = false,
      stone = false
    for (const [key, src] of w.sources) {
      const q = pos(key)
      if (Math.hypot(q.x - p.x, q.y - p.y) > 8) continue
      if (src.kind === 'berry') food = true
      if (src.kind === 'tree') wood = true
      if (src.kind === 'rock') stone = true
      if (food && wood && stone) return i
    }
  }
  return -1
}
export function considerMigration(w: World, n: Nation) {
  const local = prospect(w, n)
  if (local.pop < 9 || w.trips.some((t) => t.from === n.id || t.to === n.id)) return
  const roadsOut = roads(w, hall(n))
  const neighbors = w.nations.filter(
    (o) => o !== n && (roadsOut.path(hall(o))?.length ?? Infinity) <= 95,
  )
  const families = households(w, directory(w).towns[n.id]).filter(
    (group) =>
      group.some(adult) &&
      group.every(
        (a) =>
          !a.trip &&
          !a.load &&
          !a.condition &&
          w.tick - a.lastTravel >= YEAR * 9 &&
          a.age < 65 * YEAR &&
          a.hunger < 53 &&
          a.energy > 20,
      ),
  )
  if (
    local.pop >= 33 &&
    w.nations.length < colors.length &&
    n.wood >= 30 &&
    n.stone >= 14 &&
    n.food >= local.pop * 3 &&
    !w.trips.some((t) => t.to < 0) &&
    !local.d.sites.length &&
    local.room <= 3
  ) {
    const volunteers = families.filter((group) =>
      group.some((a) => adult(a) && (a.goal === 4 || a.temperament[2] > 57)),
    )
    const settlers: Person[] = []
    for (const family of volunteers) {
      settlers.push(...family)
      if (settlers.filter(adult).length >= 6) break
    }
    if (settlers.filter(adult).length >= 6) {
      const goal = site(w, roadsOut.queue, n)
      if (goal !== -1) {
        settlers.sort((a, b) => b.age - a.age)
        plan(w, settlers, goal, -1, 'Здесь тесно. Основываем новое поселение')
        return
      }
    }
  }
  let best = 14,
    group: Person[] | undefined,
    dest: Nation | undefined,
    why = ''
  for (const other of neighbors) {
    const next = prospect(w, other)
    if (next.food < 2 || next.room <= 0 || !next.pop) continue
    for (const family of families) {
      if (
        family.length > next.room ||
        family.some((a) => a.formerTown === other.id && w.tick - a.lastTravel < 20 * YEAR)
      )
        continue
      for (const a of family) {
        if (!adult(a)) continue
        const choice = reason(w, a, local, next)
        if (choice.value > best) {
          best = choice.value
          group = family
          dest = other
          why = choice.why
        }
      }
    }
  }
  if (group && dest) plan(w, group, hall(dest), dest.id, why)
}
export function tickTrips(w: World) {
  if (!w.trips.length) return
  w.trips = w.trips.filter((t) => {
    const people = t.members
      .map((id) => directory(w).active.get(id))
      .filter((a): a is Person => !!a)
    const cancel = () => {
      for (const a of people) {
        a.trip = 0
        release(w, a)
        remember(w, a, 'Пришлось прервать переезд', -7)
      }
      return false
    }
    if (people.length !== t.members.length || w.tick - t.departure > 18 * DAY) return cancel()
    for (const a of people) {
      if (a.route.length) {
        if (!land(w.tiles[a.route.at(-1)!])) return cancel()
        if (!t.moving || a.task.start <= w.tick) move(a, t.moving)
      } else if (a.task.remaining > 0) a.task.remaining--
    }
    const n = w.nations[t.from]
    if (!t.moving) {
      if (people.some((a) => a.route.length || a.task.remaining)) return true
      const path = roads(w, hall(n)).path(t.goal)
      if (!path || path.length > 95) return cancel()
      const stock = available(w, n),
        cost = emptyStock()
      const loads = t.cargo.map((k) =>
        k === 'food' ? Math.min(5, Math.floor(n.food / people.length)) : 8,
      )
      for (let j = 0; j < people.length; j++) cost[t.cargo[j]] += loads[j]
      if (
        !cost.food ||
        stock.food < cost.food ||
        stock.wood < cost.wood ||
        stock.stone < cost.stone
      )
        return cancel()
      for (const [j, a] of people.entries()) {
        a.load = loads[j]
        a.resource = t.cargo[j]
        n[a.resource] -= a.load
        a.route = path.slice()
        a.task = makeTask(
          w,
          a,
          'travel',
          t.goal,
          t.goal,
          t.why + '. В пути · ' + (w.nations[t.to]?.name ?? 'новый участок'),
        )
        a.task.start += j * 5
      }
      t.moving = true
      return true
    }
    const food = people.find((p) => p.resource === 'food' && p.load > 0)
    for (const a of people)
      if (a.hunger >= 52 && food?.load) {
        food.load--
        a.hunger -= 46
        w.accounting.consumed.food++
      }
    if (people.some((a) => a.route.length)) return true
    const p = pos(t.goal)
    if (t.to < 0 && canPlace(w, { type: 'found', ...p })) return cancel()
    const dest = t.to < 0 ? found(w, p, false, true) : w.nations[t.to]
    if (t.to < 0) w.totals.founded++
    if (people.length > 1) w.totals.familyMoves++
    for (const a of people) {
      stow(w, dest, a.resource, a.load)
      a.load = 0
      a.trip = 0
      a.completed++
      a.formerTown = a.nation
      a.nation = dest.id
      a.home = -1
      a.lastTravel = w.tick
      release(w, a)
      remember(w, a, 'Переезд · ' + n.name + ' → ' + dest.name + ' · ' + t.why, 12, true)
      if (a.goal === 4) milestone(w, a, 8, 'Цель достигнута · Новый дом')
      w.totals.moves++
    }
    invalidate(w)
    event(w, dest, 'Прибыли из поселения ' + n.name + ' · ' + people.length + ' чел.')
    return false
  })
}
