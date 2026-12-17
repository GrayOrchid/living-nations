import {
  W,
  H,
  PEAK,
  FOREST,
  cell,
  land,
  type World,
  pos,
  inside,
  type SourceKind,
  type Building,
} from './model'
export type Target = { i: number; at: number }
export type District = {
  forest: number[]
  rock: number[]
  fields: number[]
  open: number[]
  tiles: number[]
  sources: Record<SourceKind, Target[]>
  sites: Building[]
  houses: number[]
  school: number
  clinic: number
}
export type Index = {
  owner: Int16Array
  parent: Int32Array
  depth: Uint16Array
  districts: District[]
  occupied: Set<number>
  buildingAt: Map<number, Building>
}
export function neighbors(i: number) {
  const { x, y } = pos(i)
  return [1, W, -1, -W]
    .filter((off) => inside(x + (off % W), y + Math.trunc(off / W)))
    .map((off) => i + off)
}
const cached = new WeakMap<World, { revision: number; index: Index }>()
// Multi-source BFS. Each reachable cell points towards the nearest town hall.
export function indexFor(w: World): Index {
  const found = cached.get(w)
  if (found?.revision === w.revision) return found.index
  const owner = new Int16Array(W * H).fill(-1),
    parent = new Int32Array(W * H).fill(-1),
    depth = new Uint16Array(W * H)
  const districts: District[] = w.nations.map(() => ({
    forest: [],
    rock: [],
    fields: [],
    open: [],
    tiles: [],
    sources: { tree: [], rock: [], ore: [], berry: [], fish: [], crop: [], herb: [] },
    sites: [],
    houses: [],
    school: -1,
    clinic: -1,
  }))
  const occupied = new Set<number>(),
    queue: number[] = [],
    buildingAt = new Map<number, Building>()
  for (const n of w.nations) {
    const i = cell(n.x, n.y)
    owner[i] = n.id
    queue.push(i)
  }
  for (const b of w.buildings) {
    const i = cell(b.x, b.y)
    occupied.add(i)
    buildingAt.set(i, b)
  }
  const seen = districts.map(() => new Set<number>())
  for (let a = 0; a < queue.length; a++) {
    const i = queue[a],
      id = owner[i],
      n = w.nations[id],
      d = districts[id]
    d.tiles.push(i)
    const b = buildingAt.get(i)
    if (b?.nation === id) {
      if (b.site) d.sites.push(b)
      else if (b.kind === 'school' || b.kind === 'clinic') d[b.kind] = i
      else if (b.kind === 'house') d.houses.push(i)
      else if (b.kind === 'farm') {
        d.fields.push(i)
        d.sources.crop.push({ i, at: i })
      }
    }
    if (w.tiles[i] === FOREST) d.forest.push(i)
    else if (!b) d.open.push(i)
    const src = w.sources.get(i)
    if (!b && src && src.kind !== 'crop') d.sources[src.kind].push({ i, at: i })
    for (const j of neighbors(i)) {
      if (!land(w.tiles[j])) {
        if (w.tiles[j] === PEAK) d.rock.push(i)
        const s = w.sources.get(j)
        if (s && !seen[id].has(j)) {
          d.sources[s.kind].push({ i: j, at: i })
          seen[id].add(j)
        }
        continue
      }
      const p = pos(j)
      if (owner[j] !== -1 || (p.x - n.x) ** 2 + (p.y - n.y) ** 2 > 121) continue
      owner[j] = id
      parent[j] = i
      depth[j] = depth[i] + 1
      queue.push(j)
    }
  }
  const index = { owner, parent, depth, districts, occupied, buildingAt }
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
// Follow the shared tree up to a common ancestor, then down to the destination.
// The next tile is at the end of the array, so walking needs no array shifts.
export function route(ix: Index, from: number, to: number) {
  if (ix.owner[from] === -1 || ix.owner[from] !== ix.owner[to]) return null
  const up: number[] = [],
    down: number[] = []
  while (from !== to) {
    if (ix.depth[from] >= ix.depth[to]) {
      from = ix.parent[from]
      up.push(from)
    } else {
      down.push(to)
      to = ix.parent[to]
    }
  }
  return down.concat(up.reverse())
}

// Only displaced residents may cross a border, and only on their way home.
// Cache the shared detours until the next map edit, including unreachable islands.
const detours = new WeakMap<District, Int32Array>()
export function returnRoute(w: World, ix: Index, from: number, hall: number) {
  const district = ix.districts[ix.owner[hall]]
  let prev = detours.get(district)
  if (!prev) {
    prev = new Int32Array(W * H).fill(-1)
    const queue = [hall]
    prev[hall] = hall
    for (const i of queue) {
      for (const j of neighbors(i)) {
        if (prev[j] !== -1 || !land(w.tiles[j])) continue
        prev[j] = i
        queue.push(j)
      }
    }
    detours.set(district, prev)
  }
  if (prev[from] < 0) return null
  const steps: number[] = []
  while (from !== hall) {
    from = prev[from]
    steps.push(from)
  }
  return steps.reverse()
}
