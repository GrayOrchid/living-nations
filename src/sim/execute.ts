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
import { plant, takeFromSource } from './resources'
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
  switch (action) {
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
        if (n.food < 1) return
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
      n[a.resource] += a.load
      a.load = 0
      break
    case 'take': {
      if (!b || !site || a.load || ix.owner[i] !== n.id) return
      const k = missingMaterial(b)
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
        for (const k of goods) w.accounting.used[k] += site.delivered[k]
        b.built = w.tick
        delete b.site
        w.revision++
        if (b.kind === 'farm') {
          w.sources.set(i, { kind: 'crop', amount: 0, capacity: 4, since: -1, ready: -1 })
          w.natureRevision++
        }
        event(w, n, 'Постройка завершена · ' + buildings[b.kind].name)
      }
      break
    case 'sow':
      if (!b || b.site || b.kind !== 'farm' || !src || src.ready >= 0 || src.amount) return
      // The plot retains seed grain between harvests. The mill improves usable yield.
      plant(
        w,
        i,
        Math.min(
          BAG,
          (w.buildings.some((o) => o.nation === n.id && !o.site && o.kind === 'mill') ? 5 : 4) +
            Math.floor(n.science / 65) +
            Math.floor(n.expertise[0] / 75),
        ),
      )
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
      break
    }
  }
  a.completed++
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
      archive(w, a, n)
      deaths = true
      continue
    }
    if (a.trip) continue
    if (a.condition && ['tree', 'ore', 'rock', 'masonry', 'build'].includes(a.task.action))
      release(w, a)
    const task = a.task
    if (a.route.length) {
      move(a)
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
    if ((w.tick + a.id) % 8 !== 0 && a.load === 0) continue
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
