import { DAY, FOREST, goods, type World } from './model'
import { profile } from './world'
import { ledger, seedSources } from './resources'
import { indexFor } from './paths'

// IndexedDB returns a fresh structured clone. Conversion never writes to the original slot.
export function restoreSnapshot(value: unknown): World {
  const raw = value as { version: number; regrowth?: { i: number; at: number }[] }
  if (raw.version === 2) return value as World
  if (raw.version !== 1) throw new Error('Неизвестный формат мира')
  const w = value as World
  w.version = 2
  w.accounting = ledger()
  w.locks = new Map()
  w.sources = new Map()
  w.natureRevision = 0
  for (const n of w.nations) {
    n.ore = 0
    for (const k of goods) w.accounting.introduced[k] += n[k]
  }
  for (const a of w.people) {
    Object.assign(a, profile(a.id, w.seed, a.job, w.tick))
    a.route = []
    if (!goods.includes(a.resource)) {
      a.resource = 'food'
      a.load = 0
    }
    w.accounting.introduced[a.resource] += a.load
  }
  seedSources(w)
  for (const { i, at } of raw.regrowth ?? []) {
    if (indexFor(w).occupied.has(i) || w.sources.has(i)) continue
    w.tiles[i] = FOREST
    w.sources.set(i, { kind: 'tree', capacity: 5, amount: 0, since: at - DAY * 7, ready: at })
  }
  delete raw.regrowth
  w.revision++
  return w
}
