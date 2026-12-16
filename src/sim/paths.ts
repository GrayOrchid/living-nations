import { W, H, PEAK, FOREST, cell, land, type World, pos, inside } from './model'
export type District = {
  forest: number[]
  rock: number[]
  fields: number[]
  open: number[]
  tiles: number[]
}
export type Index = {
  owner: Int16Array
  parent: Int32Array
  districts: District[]
  occupied: Set<number>
}
const offsets = [1, W, -1, -W]
const cached = new WeakMap<World, { revision: number; index: Index }>()
// Multi-source BFS. Each reachable cell points towards the nearest town hall.
export function indexFor(w: World): Index {
  const found = cached.get(w)
  if (found?.revision === w.revision) return found.index
  const owner = new Int16Array(W * H).fill(-1),
    parent = new Int32Array(W * H).fill(-1)
  const districts: District[] = w.nations.map(() => ({
    forest: [],
    rock: [],
    fields: [],
    open: [],
    tiles: [],
  }))
  const occupied = new Set<number>(),
    queue: number[] = []
  for (const n of w.nations) {
    const i = cell(n.x, n.y)
    owner[i] = n.id
    queue.push(i)
  }
  const fields = new Set<number>()
  for (const b of w.buildings) {
    occupied.add(cell(b.x, b.y))
    if (b.kind === 'farm') fields.add(cell(b.x, b.y))
  }
  for (let a = 0; a < queue.length; a++) {
    const i = queue[a],
      id = owner[i],
      n = w.nations[id],
      d = districts[id]
    const { x, y } = pos(i)
    d.tiles.push(i)
    if (fields.has(i)) d.fields.push(i)
    if (w.tiles[i] === FOREST) d.forest.push(i)
    else if (!occupied.has(i)) d.open.push(i)
    for (const off of offsets) {
      const j = i + off
      if (!inside(x + (off % W), y + Math.trunc(off / W))) continue
      if (w.tiles[j] === PEAK) {
        d.rock.push(i)
        continue
      }
      const p = pos(j)
      if (owner[j] !== -1 || !land(w.tiles[j]) || (p.x - n.x) ** 2 + (p.y - n.y) ** 2 > 121)
        continue
      owner[j] = id
      parent[j] = i
      queue.push(j)
    }
  }
  const index = { owner, parent, districts, occupied }
  cached.set(w, { revision: w.revision, index })
  return index
}
export function path(index: Index, i: number) {
  const route: number[] = []
  while (index.parent[i] !== -1) {
    route.push(i)
    i = index.parent[i]
  }
  return route
}
