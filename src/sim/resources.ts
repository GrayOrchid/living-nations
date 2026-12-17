import {
  DAY,
  FOREST,
  PEAK,
  PLAIN,
  W,
  cell,
  emptyStock,
  land,
  pos,
  product,
  water,
  type Source,
  type SourceKind,
  type World,
} from './model'
import { hash } from './map'
import { indexFor, neighbors } from './paths'

export const ledger = () => ({
  introduced: emptyStock(),
  grown: emptyStock(),
  removed: emptyStock(),
  lostCargo: emptyStock(),
  consumed: emptyStock(),
  used: emptyStock(),
  harvested: emptyStock(),
})
export function removeSource(w: World, i: number) {
  const src = w.sources.get(i)
  if (!src) return
  w.accounting.removed[product[src.kind]] += src.amount
  w.sources.delete(i)
  w.natureRevision++
}
function add(w: World, i: number, kind: SourceKind, capacity: number, amount = capacity) {
  removeSource(w, i)
  const src: Source = { kind, amount, capacity, since: -1, ready: -1 }
  w.sources.set(i, src)
  w.accounting.introduced[product[kind]] += amount
  w.natureRevision++
  return src
}
export function plant(w: World, i: number, capacity: number, early = false) {
  const crop = add(w, i, 'crop', capacity, 0)
  crop.since = w.tick - (early ? Math.floor(DAY * 0.7) : 0)
  crop.ready = crop.since + DAY
}
export function seedCell(w: World, i: number) {
  const tile = w.tiles[i],
    r = hash(i, 44, w.seed)
  if (tile === FOREST) add(w, i, 'tree', 4 + Math.floor(r * 3))
  else if (tile === PLAIN) {
    if (r < 0.055) add(w, i, 'berry', 3)
    else if (r < 0.08) add(w, i, 'rock', 12 + Math.floor(hash(i, 77, w.seed) * 10))
    else if (r < 0.089) add(w, i, 'ore', 12)
    else if (r < 0.107) add(w, i, 'herb', 3)
  } else if (tile === PEAK) {
    if (neighbors(i).some((j) => land(w.tiles[j]))) add(w, i, r < 0.3 ? 'ore' : 'rock', 18)
  } else if (water(tile) && r < 0.28 && neighbors(i).some((j) => land(w.tiles[j])))
    add(w, i, 'fish', 10)
}
export function seedSources(w: World) {
  const ix = indexFor(w)
  for (let i = 0; i < w.tiles.length; i++) if (!ix.occupied.has(i)) seedCell(w, i)
  for (const n of w.nations) {
    const d = ix.districts[n.id]
    // Ensure each founding district has a few accessible outcrops and bushes.
    for (const [kind, count, amount] of [
      ['rock', 3, 20],
      ['ore', 2, 16],
      ['berry', 5, 3],
      ['herb', 2, 3],
    ] as const) {
      let need = count - d.open.filter((i) => w.sources.get(i)?.kind === kind).length
      for (const i of d.open) {
        if (need <= 0) break
        const p = pos(i)
        if (w.sources.has(i) || Math.hypot(p.x - n.x, p.y - n.y) < 6.5) continue
        add(w, i, kind, amount)
        need--
      }
    }
    const shores = d.tiles.flatMap((i) => neighbors(i).filter((j) => water(w.tiles[j])))
    if (shores.length && !shores.some((i) => w.sources.has(i))) add(w, shores[0], 'fish', 10)
  }
  for (const b of w.buildings)
    if (b.kind === 'farm' && !b.site) {
      const i = cell(b.x, b.y)
      if (b.id % 2 === 0) add(w, i, 'crop', 5)
      else plant(w, i, 5, true)
    }
}
export function addHerbs(w: World) {
  for (let i = 0; i < w.tiles.length; i++)
    if (
      w.tiles[i] === PLAIN &&
      !w.sources.has(i) &&
      !indexFor(w).occupied.has(i) &&
      hash(i, 44, w.seed) < 0.107 &&
      hash(i, 44, w.seed) >= 0.089
    )
      add(w, i, 'herb', 3)
  w.revision++
}
export function stage(src: Source, tick: number) {
  if (src.amount > 0) return 3
  if (src.ready < 0 || src.ready <= src.since) return 0
  return Math.min(2, Math.floor((3 * (tick - src.since)) / (src.ready - src.since)))
}
function grow(w: World, s: Source, n: number) {
  s.amount += n
  w.accounting.grown[product[s.kind]] += n
  w.natureRevision++
}
export function takeFromSource(w: World, i: number, src: Source, limit: number) {
  const qty = Math.min(src.amount, limit)
  src.amount -= qty
  w.accounting.harvested[product[src.kind]] += qty
  if (!src.amount) {
    if (src.kind === 'rock' || src.kind === 'ore') removeSource(w, i)
    if (src.kind === 'berry' || src.kind === 'herb' || src.kind === 'tree') {
      src.since = w.tick
      src.ready = w.tick + DAY * (src.kind === 'tree' ? 10 : 4)
    }
    if (src.kind === 'crop') src.since = src.ready = -1
  }
  w.natureRevision++
  return qty
}
// Runs every quarter day. Growth changes the map, never the town's inventory.
export function ecology(w: World) {
  const ix = indexFor(w)
  for (const [i, s] of w.sources) {
    if (!s.amount && s.ready >= 0 && w.tick >= s.ready) {
      grow(w, s, s.capacity)
      s.since = s.ready = -1
    }
    if (w.tick % DAY !== 0) continue
    if (s.kind === 'fish' && s.amount >= 2 && s.amount < s.capacity) grow(w, s, 1)
    if (s.kind === 'fish' && s.amount < 2) {
      // A depleted fishing spot can be repopulated by a connected, nearby shoal.
      for (const j of neighbors(i)) {
        const neighbor = w.sources.get(j)
        if (neighbor?.kind === 'fish' && neighbor.amount >= 5) {
          neighbor.amount--
          s.amount++
          w.natureRevision++
          break
        }
      }
    }
    if (s.kind !== 'tree' || !s.amount || hash(i, w.tick, w.seed) > 0.003) continue
    const j = i + [1, -1, W, -W][Math.floor(hash(i, 3, w.tick) * 4)]
    if (!neighbors(i).includes(j) || w.tiles[j] !== PLAIN || ix.occupied.has(j) || w.sources.has(j))
      continue
    const owner = ix.owner[j]
    if (
      owner >= 0 &&
      Math.hypot((j % W) - w.nations[owner].x, Math.floor(j / W) - w.nations[owner].y) < 6
    )
      continue
    const sapling = add(w, j, 'tree', 5, 0)
    sapling.since = w.tick - DAY * 3
    sapling.ready = w.tick + DAY * 6
    w.tiles[j] = FOREST
    w.revision++
  }
}
