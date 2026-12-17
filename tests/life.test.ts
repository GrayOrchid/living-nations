import test from 'node:test'
import assert from 'node:assert/strict'
import { createWorld, apply } from '../src/sim/world'
import { step } from '../src/sim/step'
import {
  DAY,
  BAG,
  cell,
  emptyStock,
  goods,
  product,
  stats,
  land,
  pos,
  PEAK,
  UNEMPLOYED,
  type World,
  type Action,
} from '../src/sim/model'
import { restoreSnapshot } from '../src/sim/migrate'
import { ecology, stage, takeFromSource } from '../src/sim/resources'
import { indexFor } from '../src/sim/paths'
import { choose, demand, workJob } from '../src/sim/decide'

function audit(w: World) {
  const a = w.accounting
  const out = emptyStock(),
    supply = emptyStock()
  // Independently count the physical stock, including untouched wilderness.
  for (const s of w.sources.values()) {
    if (s.amount < 0 || s.amount > s.capacity || !Number.isInteger(s.amount))
      assert.fail('impossible source')
    out[product[s.kind]] += s.amount
  }
  for (const n of w.nations)
    for (const k of goods) {
      assert.ok(Number.isInteger(n[k]) && n[k] >= 0)
      supply[k] += n[k]
    }
  const seen = new Set<number>()
  for (const p of w.people) {
    assert.ok(p.load >= 0 && p.load <= BAG && Number.isInteger(p.load))
    supply[p.resource] += p.load
    assert.ok(land(w.tiles[cell(Math.round(p.x), Math.round(p.y))]))
    if (p.task.lock) {
      assert.equal(w.locks.get(p.task.target), p.id)
      assert.ok(!seen.has(p.task.target))
      seen.add(p.task.target)
    }
  }
  assert.equal(seen.size, w.locks.size)
  for (const b of w.buildings)
    if (b.site)
      for (const k of goods) {
        const qty = b.site.delivered[k]
        assert.ok(qty >= 0 && Number.isInteger(qty))
        supply[k] += qty
      }
  for (const k of goods) {
    assert.equal(
      out[k] + supply[k] + a.removed[k] + a.used[k] + a.consumed[k],
      a.introduced[k] + a.grown[k],
      k + ' imbalance on tick ' + w.tick,
    )
  }
  return supply
}
test('100 days without intervention: inventory, exclusive work, movement and production on every tick', () => {
  const w = createWorld()
  const initial = audit(w),
    last = new Map<number, { count: number; tick: number }>()
  const done = new Set<Action>()
  const jobs = new Set<number>()
  const firstJob = new Map<number, number>()
  const retrained = new Set<number>()
  const startSkills = w.people.map((p) => [...p.skills])
  let longest = 0
  for (let tick = 0; tick < 100 * DAY; tick++) {
    for (const p of w.people) if (p.task.remaining === 1 && !p.route.length) done.add(p.task.action)
    step(w)
    const supply = audit(w)
    for (const k of goods) {
      const a = w.accounting
      assert.equal(
        supply[k] + a.used[k] + a.consumed[k],
        initial[k] + a.harvested[k],
        k + ' duplicated on transfer',
      )
    }
    for (const p of w.people) {
      const mark = last.get(p.id)
      if (!mark || p.completed !== mark.count) last.set(p.id, { tick, count: p.completed })
      else longest = Math.max(longest, tick - mark.tick)
      const job = workJob[p.task.action]
      if (job !== undefined) {
        assert.equal(p.job, job)
        jobs.add(job)
        if (!firstJob.has(p.id)) firstJob.set(p.id, job)
        else if (firstJob.get(p.id) !== job) retrained.add(p.id)
      }
    }
  }
  for (const name of [
    'tree',
    'fish',
    'rock',
    'ore',
    'berry',
    'sow',
    'crop',
    'masonry',
    'supply',
    'build',
    'store',
    'eat',
    'rest',
  ] as const)
    assert.ok(done.has(name), name)
  assert.equal(jobs.size, 9)
  assert.ok(retrained.size > 0)
  assert.ok(startSkills.some((skills, i) => skills.some((xp, j) => w.people[i].skills[j] > xp)))
  assert.ok(longest < DAY * 4, 'no completed activity for ' + longest + ' ticks')
  for (const n of w.nations) assert.ok(stats(w, n).pop > 16 && n.food > 0)
  console.log(
    JSON.stringify({
      ticks: w.tick,
      people: w.people.length,
      buildings: w.buildings.filter((b) => !b.site).length,
      sites: w.buildings.filter((b) => b.site).length,
      longest,
      retrained: retrained.size,
      harvested: w.accounting.harvested,
      meals: w.accounting.consumed.food,
      towns: w.nations.map((n) => [n.name, stats(w, n).pop, n.food, n.wood, n.stone, n.ore]),
    }),
  )
})
test('utility prioritizes food, sleep, scarcity and individual preferences', () => {
  const w = createWorld(),
    n = w.nations[0],
    p = w.people[0],
    ix = indexFor(w)
  const next = () => choose(w, p, ix, demand(w, ix, 0, stats(w, n).residents)).action
  p.hunger = 85
  assert.equal(next(), 'eat')
  p.hunger = 5
  p.energy = 4
  assert.equal(next(), 'rest')
  p.energy = 95
  n.food = 1
  p.job = 1
  assert.ok(['fish', 'berry', 'crop', 'sow'].includes(next()))
  n.food = 150
  n.stone = 80
  n.ore = 80
  assert.equal(next(), 'tree')
  n.wood = 100
  assert.equal(next(), 'walk')
  // Equal relative shortages, equal training, same map and distances.
  n.stone = 18
  n.wood = 30
  p.skills.fill(0)
  p.trait = 1
  p.job = UNEMPLOYED
  p.favorite = 1
  assert.equal(next(), 'tree')
  p.favorite = 2
  assert.equal(next(), 'rock')
})
test('no automatic deposits, crops require work, minerals stay depleted', () => {
  const w = createWorld()
  const source = (kind: string) => [...w.sources].find(([, s]) => s.kind === kind)!
  const [rock, r] = source('rock'),
    [ore, o] = source('ore'),
    [tree, t] = source('tree'),
    [berry, b] = source('berry'),
    [fish, f] = source('fish')
  const [crop, c] = [...w.sources].find(([, s]) => s.kind === 'crop' && s.amount > 0)!
  const early = [...w.sources.values()].find(
    (s) => s.kind === 'crop' && s.since < 0 && s.ready > 0,
  )!
  assert.equal(stage(early, w.tick), 2)
  for (const [i, s] of [
    [rock, r],
    [ore, o],
    [tree, t],
    [berry, b],
    [crop, c],
  ] as const)
    takeFromSource(w, i, s, s.amount)
  takeFromSource(w, fish, f, 3)
  const initial = w.nations.map((n) => goods.map((k) => n[k]))
  const forest = [...w.sources.values()].filter((s) => s.kind === 'tree').length
  assert.equal(t.amount, 0)
  for (let i = 1; i <= 16; i++) {
    w.tick = i * DAY
    ecology(w)
  }
  assert.deepEqual(
    w.nations.map((n) => goods.map((k) => n[k])),
    initial,
  )
  assert.equal(w.sources.get(rock)?.kind === 'rock', false)
  assert.equal(w.sources.get(ore)?.kind === 'ore', false)
  assert.ok(t.amount && b.amount && f.amount === f.capacity)
  assert.equal(c.amount, 0)
  assert.ok([...w.sources.values()].filter((s) => s.kind === 'tree').length > forest)
})
test('terrain edits invalidate locks and keep carried goods, earlier saves migrate once', () => {
  const w = createWorld()
  for (let t = 0; t < 32; t++) step(w)
  const a = w.people.find((p) => p.task.action === 'tree' && p.route.length > 1)!
  const target = a.task.target
  assert.equal(apply(w, { type: 'paint', terrain: PEAK, radius: 0, ...pos(target) }), '')
  assert.ok(!w.locks.has(target))
  assert.ok(!a.route.length)
  for (let i = 0; i < DAY * 2; i++) step(w)
  audit(w)
  const old = structuredClone(w)
  const migrated = restoreSnapshot({
    ...old,
    version: 1,
    regrowth: [],
  })
  assert.equal(migrated.version, 2)
  assert.equal(migrated.tick, w.tick)
  assert.equal(migrated.people.length, w.people.length)
  assert.ok(migrated.sources.size)
  assert.equal(migrated.locks.size, 0)
  assert.equal(restoreSnapshot(migrated), migrated)
})
test('a changing border allows loaded residents to get home without transferring goods to a neighbor', () => {
  const w = createWorld()
  const a = w.people.find((p) => p.nation === 1)!
  const home = w.nations[1]
  const at = cell(98, 36)
  assert.equal(indexFor(w).owner[at], home.id)
  Object.assign(a, pos(at), { load: 4, resource: 'wood' })
  home.wood -= a.load
  assert.equal(apply(w, { type: 'found', x: 98, y: 29 }), '')
  assert.equal(indexFor(w).owner[at], 3)
  let returning = false
  for (let i = 0; i < DAY * 2 && a.load; i++) {
    step(w)
    returning ||= a.task.action === 'back' && a.route.length > 0
    audit(w)
  }
  assert.ok(returning)
  assert.equal(a.load, 0)
  assert.equal(cell(a.x, a.y), cell(home.x, home.y))
})
test('a save during a building delivery resumes the same route, cargo and work site exactly once', () => {
  const w = createWorld()
  const plot = { x: 55, y: 42 }
  const i = cell(plot.x, plot.y)
  assert.equal(apply(w, { type: 'build', kind: 'house', ...plot }), '')
  const delivery = () =>
    w.people.find((p) => p.task.action === 'supply' && p.task.target === i && p.route.length)
  for (let t = 0; t < DAY * 2 && !delivery(); t++) step(w)
  const carrier = delivery()!
  assert.ok(carrier.load > 0)
  const copy = restoreSnapshot(structuredClone(w))
  assert.equal(copy.locks.get(i), carrier.id)
  assert.deepEqual(
    copy.people.find((p) => p.id === carrier.id),
    carrier,
  )
  for (let t = 0; t < DAY * 12; t++) {
    step(w)
    step(copy)
    audit(copy)
  }
  assert.equal(copy.buildings.find((b) => cell(b.x, b.y) === i)?.site, undefined)
  assert.deepEqual(copy, w)
})
