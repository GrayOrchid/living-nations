import { complete } from './economy/work'
import { barter, publicJob } from './economy/market'
import { inherit, remove, take, stow, count } from './economy/ledger'
import { seed, marketMeal, initPlot, tend, harvest } from './economy/farming'
import { voyage } from './economy/trade'
import { archive, directory, invalidate, practice, quality } from './life'
import { needs } from './wellbeing'
import { finishLife } from './vocations'
import {
  BAG,
  LEADER,
  buildings,
  costOf,
  event,
  goods,
  idleTask,
  pos,
  product,
  type Person,
  type World,
  type Nation,
  type Task,
} from './model'
import { indexFor, route, returnRoute, type Index } from './paths'
import { takeFromSource } from './resources'
import {
  atCell,
  choose,
  demand,
  makeTask,
  missingMaterial,
  professionAfter,
  workJob,
  type Demand,
} from './decide'

export function release(w: World, a: Person) {
  if (a.task.lock && w.locks.get(a.task.target) === a.id) w.locks.delete(a.task.target)
  a.route = []
  a.task = idleTask(w.tick)
}
function assign(w: World, ix: Index, a: Person, t: Task) {
  const steps =
    t.action === 'back'
      ? returnRoute(w, ix, atCell(a), t.destination)
      : route(ix, atCell(a), t.destination)
  if (!steps || (t.lock && w.locks.has(t.target))) {
    a.task = idleTask(
      w.tick,
      15,
      t.action === 'back'
        ? 'Нет пути к складу. Жду восстановления прохода.'
        : 'Маршрут изменился. Ищу другую задачу.',
    )
    return
  }
  if (t.lock) w.locks.set(t.target, a.id)
  a.route = steps
  a.task = t
  if (t.order && t.lock) {
    const e = w.economy.towns[a.nation]
    e.orders = e.orders.filter((o) => o.at !== t.target)
  }
  a.job = professionAfter(a, t)
}
function finish(w: World, ix: Index, a: Person, n: Nation) {
  const t = a.task,
    i = t.target,
    b = ix.buildingAt.get(i),
    site = b?.site
  const src = w.sources.get(i)
  const action = t.action,
    job = workJob[action]
  const valid = !t.lock || w.locks.get(i) === a.id
  release(w, a)
  if (!valid || atCell(a) !== t.destination) return
  const e = w.economy.towns[n.id]
  switch (action) {
    case 'contract':
      complete(w, n, a, t.order!)
      break
    case 'idle':
      return
    case 'back':
    case 'walk':
      break
    case 'eat':
      if (b?.kind === 'house') {
        if (!b.pantry) return
        b.pantry--
      } else {
        if (n.food < 1 || !marketMeal(w, n, a)) return
        n.food--
      }
      w.accounting.consumed.food++
      a.hunger = Math.max(0, a.hunger - 46)
      break
    case 'rest':
      a.lastRest = w.tick
      a.energy = Math.min(100, a.energy + (a.home < 0 ? 51 : 82))
      if (a.hunger < 70) a.health = Math.min(100, a.health + (a.home < 0 ? 4 : 10))
      break
    case 'store':
      barter(w, n, a)
      if (a.crop) harvest(w, n, a)
      stow(w, n, a.resource, a.load)
      a.load = 0
      break
    case 'take': {
      if (!b || !site || a.load || ix.owner[i] !== n.id) return
      const k = missingMaterial(b)
      if (k === 'stone') {
        let remaining = Math.min(BAG, costOf(b.kind).stone - site.delivered.stone)
        for (const type of ['blocks', 'brick'] as const) {
          const m = Math.min(remaining, count(e.public, type))
          if (!m) continue
          const l = take(e.public, type, m)!
          remove(w, e, l)
          n.stone += m
          w.accounting.introduced.stone += m
          w.economy.converted.stone += m
          remaining -= m
        }
      }
      if (!k || !n[k]) return
      a.resource = k
      a.load = Math.min(BAG, n[k], costOf(b.kind)[k] - site.delivered[k])
      n[k] -= a.load
      assign(
        w,
        ix,
        a,
        makeTask(w, a, 'supply', i, i, 'Несу со склада материалы для стройки.', true),
      )
      break
    }
    case 'supply':
      if (
        !b ||
        !site ||
        !a.load ||
        costOf(b.kind)[a.resource] < site.delivered[a.resource] + a.load
      )
        return
      site.delivered[a.resource] += a.load
      a.load = 0
      break
    case 'masonry':
      if (!site || !b || missingMaterial(b)) return
      site.masonry = Math.min(site.delivered.stone, site.masonry + 3)
      break
    case 'build':
      if (!site || !b || missingMaterial(b) || site.masonry < site.delivered.stone) return
      if (site.work >= site.total) {
        for (const k of goods) {
          w.accounting.used[k] += site.delivered[k]
          e.used[k] += site.delivered[k]
        }
        b.built = w.tick
        delete b.site
        w.revision++
        if (b.kind === 'farm') {
          initPlot(b)
          w.sources.set(i, { kind: 'crop', amount: 0, capacity: 4, since: -1, ready: -1 })
          w.natureRevision++
        }
        event(w, n, 'Постройка завершена · ' + buildings[b.kind].name)
      }
      break
    case 'plow':
    case 'water':
    case 'sow':
      if (!b?.plot || !src) return
      tend(w, n, b, a, action)
      break
    case 'provision':
      if (!finishLife(w, a, n, t, ix)) return
      assign(w, ix, a, makeTask(w, a, 'deliver', a.home, a.home, 'Пополняю семейные запасы.'))
      break
    case 'play':
    case 'chat':
    case 'study':
    case 'care':
    case 'teach':
    case 'mentor':
    case 'lead':
    case 'prepare':
    case 'treat':
    case 'recover':
    case 'deliver':
      if (!finishLife(w, a, n, t, ix)) return
      break
    default: {
      if (!src || src.kind !== action || !src.amount || a.load) return
      const limit =
        action === 'fish'
          ? Math.min(3, src.amount > 2 ? src.amount - 2 : src.amount)
          : action === 'rock' || action === 'ore'
            ? 3 + Math.floor(quality(a, job!) / 35)
            : BAG
      if (!limit) return
      a.resource = product[action]
      a.load = takeFromSource(w, i, src, limit)
      n.output += a.load
      const k = action === 'crop' && b?.plot ? b.plot.crop : a.resource
      e.made[k] += a.load
      e.flow.value += a.load * e.prices[k]
      if (action === 'crop' && b?.plot) seed(b, a, w)
      break
    }
  }
  a.completed++
  if (job !== undefined) publicJob(w, n, a, job)
  if (job !== undefined) practice(w, a, job, action === 'take' ? 0.5 : 1)
}

export function move(a: Person, convoy = false) {
  const q = pos(a.route.at(-1)!)
  const dx = q.x - a.x,
    dy = q.y - a.y,
    d = Math.hypot(dx, dy)
  const speed = convoy
    ? 0.13
    : (0.73 + a.fitness * 0.0027) * (a.energy < 7 ? 0.105 : 0.157) * (a.load ? 0.88 : 1)
  if (d <= speed) {
    a.x = q.x
    a.y = q.y
    a.route.pop()
  } else {
    a.x += (dx * speed) / d
    a.y += (dy * speed) / d
  }
}
export function tickResidents(w: World, ix: Index) {
  // Build demand snapshots only when someone actually needs to choose.
  const needsByTown = new Map<number, Demand>()
  let deaths = false
  for (const a of w.people) {
    const n = w.nations[a.nation]
    if (a.health > 0) needs(w, a)
    if (a.health <= 0) {
      release(w, a)
      w.accounting.removed[a.resource] += a.load
      w.accounting.lostCargo[a.resource] += a.load
      a.load = 0
      inherit(w, a)
      archive(w, a, n)
      deaths = true
      continue
    }
    if (a.trip) continue
    if (a.freight?.order.type === 'export') {
      voyage(w, n, a)
      continue
    }
    if (a.condition && ['tree', 'ore', 'rock', 'masonry', 'build'].includes(a.task.action))
      release(w, a)
    const task = a.task
    if (a.route.length) {
      if (a.freight) a.freight.travel++
      const road = (a.freight || a.load) && w.economy.towns[n.id].roads.has(a.route.at(-1)!)
      move(a)
      if (!a.freight && !a.load) continue
      if (a.route.length && (road || a.freight?.order.horse)) move(a)
      continue
    }
    if (task.remaining > 0) {
      if (task.action === 'build') {
        const site = ix.buildingAt.get(task.target)?.site
        if (site && w.locks.get(task.target) === a.id)
          site.work = Math.min(
            site.total,
            Math.round(
              (site.work +
                (26 + quality(a, 3) * 0.07 + (n.leader ? 2 + n.expertise[LEADER] * 0.04 : 0)) /
                  task.duration) *
                1e9,
            ) / 1e9,
          )
        if (site && site.total - site.work < 0.00001) site.work = site.total
      }
      task.remaining--
      if (task.remaining === 0) {
        const prev = w.revision
        finish(w, ix, a, n)
        if (prev !== w.revision) {
          ix = indexFor(w)
          needsByTown.delete(a.nation)
        }
      }
      continue
    }
    // Stagger decisions over eight simulation steps, including after a reload.
    if ((w.tick + a.id) % 8 !== 0 && a.load === 0 && !a.freight) continue
    let info = needsByTown.get(a.nation)
    if (!info) {
      info = demand(w, ix, n.id, directory(w).towns[n.id])
      needsByTown.set(n.id, info)
    }
    assign(w, ix, a, choose(w, a, ix, info))
  }
  if (deaths) {
    w.people = w.people.filter((a) => a.death < 0)
    invalidate(w)
  }
}
