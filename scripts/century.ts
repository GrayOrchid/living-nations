import assert from 'node:assert/strict'
import { serialize } from 'node:v8'
import { DAY, YEAR, stats, goods, type World, type Person } from '../src/sim/model'
import { directory, lookup, adult } from '../src/sim/life'
import { relatives } from '../src/sim/households'
import { step } from '../src/sim/step'
import { createWorld } from '../src/sim/world'
import { restoreSnapshot } from '../src/sim/migrate'
import { audit } from '../tests/audit'

const seed = Number(process.argv[2] ?? 8104)
let w = createWorld(seed)
const initial = w.people.length,
  firstStock = audit(w)
let control: World | undefined
const checked = new Set<number>(),
  last = new Map<number, [number, number]>()
let stall = 0,
  peakPop = initial,
  peakHeap = 0,
  peakRSS = 0,
  family = 0,
  checks = 0,
  shipmentSteps = 0,
  checkpoint = 0
const mb = (v: number) => +(v / 1048576).toFixed(2)
global.gc?.()
const startHeap = process.memoryUsage().heapUsed
const start = performance.now()
function genealogy(w: World, p: Person) {
  if (p.spouse) {
    const other = lookup(w, p.spouse)!
    assert.ok(adult(p) && adult(other) && other.spouse === p.id)
    assert.ok(!relatives(w, p, other), 'close relatives')
    if (p.home >= 0 && p.home === other.home) family++
  }
  if (checked.has(p.id)) return
  checked.add(p.id)
  if (p.generation > 0) {
    assert.equal(p.parents.length, 2)
    const [a, b] = p.parents.map((id) => lookup(w, id)!)
    assert.ok(a.children.includes(p.id) && b.children.includes(p.id))
    assert.ok(!relatives(w, a, b))
    assert.ok(a.hair === p.hair || b.hair === p.hair)
    assert.equal(p.generation, 1 + Math.max(a.generation, b.generation))
  }
}
for (let t = 1; t <= YEAR * 100; t++) {
  const travelers = w.trips.flatMap((j) =>
    j.members.map((id) => {
      const a = directory(w).active.get(id)!
      return { a, x: a.x, y: a.y }
    }),
  )
  const loads = w.people
    .filter((a) => a.freight)
    .map((a) => ({
      a,
      x: a.x,
      y: a.y,
      limit: a.freight!.ship ? 0.521 : a.freight!.order.type === 'export' ? 0.481 : 0.315,
    }))
  step(w)
  for (const { a, x, y, limit } of loads) {
    assert.ok(Math.hypot(a.x - x, a.y - y) <= limit, 'cargo teleport at ' + t)
    shipmentSteps++
  }
  for (const { a, x, y } of travelers) {
    assert.ok(Math.hypot(a.x - x, a.y - y) <= 0.158, 'teleport')
    checks++
  }
  if (control) {
    step(control)
    if (t === checkpoint + 1000) {
      assert.deepEqual(w, control)
      control = undefined
    }
  }
  if (!checkpoint && w.trips.some((j) => j.moving)) {
    checkpoint = t
    control = w
    w = restoreSnapshot(structuredClone(w))
  }
  if (t % DAY) continue
  if (t === YEAR * 50) w = restoreSnapshot(structuredClone(w))
  const supply = audit(w)
  for (const k of goods)
    assert.equal(
      supply[k] + w.accounting.used[k] + w.accounting.consumed[k],
      firstStock[k] +
        w.economy.converted[k] +
        w.accounting.harvested[k] -
        w.accounting.lostCargo[k],
      'transfer ' + k,
    )
  assert.equal(w.people.length, initial + w.totals.births - w.totals.deaths)
  assert.equal(w.archive.size, w.totals.deaths)
  assert.equal(
    w.totals.prepared - w.totals.treated,
    w.nations.reduce((s, n) => s + n.remedies, 0),
  )
  peakPop = Math.max(peakPop, w.people.length)
  for (const a of w.people) {
    assert.ok(a.memories.length <= 12 && a.contacts.size <= 16)
    assert.ok(a.skills.every((v) => v >= 0 && v <= 100))
    assert.ok(a.health <= 100 && a.fitness >= 0 && Number.isFinite(a.joy))
    if (a.death < 0) genealogy(w, a)
    if (t % YEAR === 0)
      for (const [id, value] of a.contacts)
        assert.equal(directory(w).active.get(id)?.contacts.get(a.id), value)
    const prev = last.get(a.id)
    if (!prev || prev[0] !== a.completed || a.trip) last.set(a.id, [a.completed, t])
    else stall = Math.max(stall, t - prev[1])
  }
  const mem = process.memoryUsage()
  peakHeap = Math.max(peakHeap, mem.heapUsed)
  peakRSS = Math.max(peakRSS, mem.rss)
  if (t % (YEAR * 10) === 0)
    console.log(
      t / YEAR,
      w.people.length,
      w.totals.births,
      w.totals.deaths,
      w.totals.moves,
      w.nations.length,
    )
}
for (const k of Object.keys(w.economy.created) as (keyof typeof w.economy.created)[]) {
  assert.equal(
    w.economy.towns.reduce((s, d) => s + d.bought[k] - d.sold[k], 0),
    0,
    'trade flow ' + k,
  )
}
assert.ok(shipmentSteps > 0)
const seconds = (performance.now() - start) / 1000
global.gc?.()
const heap = process.memoryUsage().heapUsed
const all = [...w.people, ...w.archive.values()]
for (const a of all) {
  assert.ok(a.history.every((e, i) => e.tick <= w.tick && (!i || a.history[i - 1].tick <= e.tick)))
  for (const id of a.children) assert.ok(lookup(w, id)?.parents.includes(a.id))
  if (a.death >= 0) assert.equal(a.history.at(-1)?.tick, a.death)
}
console.log(
  JSON.stringify({
    seed,
    ticks: w.tick,
    initial,
    peakPop,
    alive: w.people.length,
    totals: w.totals,
    foundersLeft: w.people.filter((a) => !a.generation).length,
    oldestGeneration: Math.max(...all.map((a) => a.generation)),
    children: w.people.filter((a) => !adult(a)).length,
    causes: [...w.archive.values()].reduce(
      (acc, p) => {
        const cause = p.history.at(-1)!.text
        acc[cause] = (acc[cause] ?? 0) + 1
        return acc
      },
      {} as Record<string, number>,
    ),
    nations: w.nations.map((n) => [n.name, stats(w, n).pop, n.food]),
    economics: w.economy.towns.map((e) => ({
      traded: e.sold,
      imported: e.bought,
      waste: e.waste,
      deals: e.links.reduce((sum, l) => sum + l.deals, 0),
      made: e.made,
      barter: e.barters,
      ships: e.seaDeals,
      links: e.links.map((l) => l.deals),
      bankrupt: e.bankruptcies,
      delivered: e.delivered,
      herd: [e.animalBirths, e.animalDeaths],
    })),
    money: w.economy.issued,
    transfers: w.economy.transfers,
    stallDays: stall / DAY,
    shipmentSteps,
    checks,
    checkpoint,
    startMiB: mb(startHeap),
    endMiB: mb(heap),
    peakMiB: mb(peakHeap),
    peakRSS: mb(peakRSS),
    snapshotKiB: Math.round(serialize(w).byteLength / 1024),
    seconds: +seconds.toFixed(2),
    msStep: +((seconds * 1000) / w.tick).toFixed(4),
  }),
)
assert.ok(
  stall < DAY * 12 && family && checks && checkpoint && w.totals.couples && w.totals.familyMoves,
)
assert.ok(
  w.totals.deaths >= initial &&
    w.people.length > initial &&
    w.people.some((a) => a.generation >= 3),
)
assert.ok(w.totals.treated && w.totals.lessons && w.totals.apprentices && w.totals.care)
