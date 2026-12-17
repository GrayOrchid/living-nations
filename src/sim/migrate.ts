import { economy } from './economy/types'
import { openTown } from './economy/market'
import { DAY, FOREST, goods, counters, jobs, YEAR, CHILD, type World } from './model'
import { profile, institutions } from './world'
import { ledger, seedSources, addHerbs } from './resources'
import { indexFor } from './paths'
import { identity } from './life'

function upgrade(w: World) {
  w.version = 4
  w.economy = economy()
  for (const a of [...w.people, ...w.archive.values()]) {
    while (a.skills.length < jobs.length) a.skills.push(0)
    while (a.practice.length < jobs.length) a.practice.push(0)
  }
  for (const n of w.nations) {
    while (n.expertise.length < jobs.length) n.expertise.push(0)
    openTown(w, n)
  }
  return w
}
// IndexedDB returns a fresh structured clone. Conversion never writes to the original slot.
export function restoreSnapshot(value: unknown): World {
  const raw = value as { version: number; regrowth?: { i: number; at: number }[] }
  if (raw.version === 4) return value as World
  if (raw.version === 3) return upgrade(value as World)
  if (raw.version !== 1 && raw.version !== 2) throw new Error('Неизвестный формат мира')
  const w = value as World
  const first = raw.version === 1
  w.version = 4
  w.archive = new Map()
  w.trips = []
  w.totals = counters()
  if (first) {
    w.accounting = ledger()
    w.locks = new Map()
    w.sources = new Map()
    w.natureRevision = 0
  }
  w.accounting.lostCargo = ledger().lostCargo
  for (const stock of Object.values(w.accounting)) stock.herb ??= 0
  for (const b of w.buildings) if (b.site) b.site.delivered.herb = 0
  for (const n of w.nations) {
    Object.assign(n, institutions())
    if (first) {
      n.ore = 0
      for (const k of goods) w.accounting.introduced[k] += n[k]
    }
  }
  for (const a of w.people) {
    if (first) {
      Object.assign(a, profile(a.id, w.seed, a.job, w.tick))
      a.route = []
      if (!goods.includes(a.resource)) {
        a.resource = 'food'
        a.load = 0
      }
      w.accounting.introduced[a.resource] += a.load
    }
    Object.assign(
      a,
      identity(w, a.id, a.name, a.age, 'Начало наблюдения · ' + w.nations[a.nation].name),
    )
    while (a.skills.length < jobs.length) a.skills.push(0)
    if (a.age < 18 * YEAR) a.job = CHILD
  }
  if (first) {
    seedSources(w)
    for (const { i, at } of raw.regrowth ?? []) {
      if (indexFor(w).occupied.has(i) || w.sources.has(i)) continue
      w.tiles[i] = FOREST
      w.sources.set(i, { kind: 'tree', capacity: 5, amount: 0, since: at - DAY * 7, ready: at })
    }
    delete raw.regrowth
  } else addHerbs(w)
  w.revision++
  return upgrade(w)
}
