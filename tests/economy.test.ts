import test from 'node:test'
import assert from 'node:assert/strict'
import { createWorld, apply, resident, spaced } from '../src/sim/world'
import { DAY, YEAR, PEAK, cell, pos, FOREST, PLAIN, type World } from '../src/sim/model'
import { step } from '../src/sim/step'
import { restoreSnapshot } from '../src/sim/migrate'
import { indexFor } from '../src/sim/paths'
import { removeSource } from '../src/sim/resources'
import { close, price } from '../src/sim/economy/market'
import { fields, growFarm } from '../src/sim/economy/farming'
import { network } from '../src/sim/economy/trade'
import { items, recipes } from '../src/sim/economy/catalog'
import {
  balance,
  person,
  state,
  pay,
  put,
  remove,
  stores,
  take,
  tax,
  lot,
} from '../src/sim/economy/ledger'
import { audit } from './audit'

function advance(w: World, ticks: number) {
  for (let j = 0; j < ticks; j++) {
    step(w)
    if (w.tick % DAY === 0) audit(w)
  }
  audit(w)
}
function destroy(w: World, k: 'wood' | 'food') {
  const n = w.nations[0],
    e = w.economy.towns[0]
  w.accounting.used[k] += n[k]
  n[k] = 0
  if (k === 'food') {
    w.accounting.used.food += e.reserves
    e.reserves = 0
    for (const s of stores(e))
      for (const l of [...s.lots])
        if (
          [
            'wheat',
            'fruit',
            'potato',
            'milk',
            'egg',
            'carrot',
            'beans',
            'cheese',
            'meat',
            'corn',
            'bread',
          ].includes(l.k)
        )
          remove(w, e, take(s, l.k, l.q)!, true)
  }
  audit(w)
}
test('without money the founders barter, then issue only once and reject unaffordable payments', () => {
  const w = createWorld()
  advance(w, 4 * DAY)
  assert.equal(w.economy.issued, 0)
  assert.ok(w.economy.towns.some((e) => e.barters > 0))
  advance(w, 2 * DAY)
  const e = w.economy
  assert.ok(e.issued > 0)
  const snapshot = structuredClone(e)
  const id = person(w.people[0].id)
  for (const q of [-1, 0.5, NaN, balance(w, id) + 1])
    assert.equal(pay(w, id, state(0), q, 'test'), false)
  const s = e.towns[0].shops
  assert.equal(take(s, 'tools', 1e7), undefined)
  assert.equal(put(s, { ...s.lots[0], q: 20000 }), false)
  assert.deepEqual(e, snapshot)
  const town = e.towns[0],
    n = w.nations[0]
  town.available.bread = 0
  const high = price(w, n, 'bread', 16)
  town.available.bread = 100
  assert.ok(price(w, n, 'bread', 16) < high)
})
test('wood stock and mature trees exhausted, seedlings can restore the timber supply', () => {
  const w = createWorld(),
    n = w.nations[0]
  destroy(w, 'wood')
  for (const i of indexFor(w).districts[0].forest) {
    const s = w.sources.get(i)!
    if (s?.kind !== 'tree') continue
    w.accounting.removed.wood += s.amount
    s.amount = 0
    s.since = 0
    s.ready = 10 * DAY
  }
  assert.equal(n.wood, 0)
  advance(w, DAY * 7)
  assert.equal(n.wood, 0)
  advance(w, DAY * 15)
  assert.ok(n.wood > 0)
  console.log('wood after regrowth', n.wood)
})
test('crop failure depends on conditions, replanting requires seeds', () => {
  const w = createWorld(),
    n = w.nations[0],
    e = w.economy.towns[0]
  const b = fields(w, n).find((b) => w.sources.get(cell(b.x, b.y))!.ready > 0)!
  const s = w.sources.get(cell(b.x, b.y))!
  e.temp = -30
  e.rain = 0
  b.plot!.seeds = 0
  b.plot!.water = 0
  growFarm(w, n, b)
  assert.equal(s.ready, -1)
  assert.equal(s.amount, 0)
  assert.equal(b.plot!.seeds, 0)
  assert.equal(e.poor, 1)
  advance(w, DAY * 28)
  assert.ok(s !== w.sources.get(cell(b.x, b.y)))
  console.log(
    'harvest after frost',
    e.made.wheat + e.made.potato + e.made.fruit + e.made.corn + e.made.carrot + e.made.beans,
  )
})
test('high income tax transfers actual money and remains in manual mode', () => {
  const w = createWorld()
  advance(w, DAY * 6)
  const n = w.nations[0],
    e = w.economy.towns[0],
    p = person(w.people[0].id),
    cash = balance(w, p),
    prior = balance(w, state(0))
  assert.ok(cash > 50)
  e.manual = true
  e.rates[0] = 50
  tax(w, n, p, 100, 0)
  assert.equal(balance(w, p), cash - 50)
  assert.equal(balance(w, state(0)), prior + 50)
  advance(w, DAY * 9)
  assert.equal(e.rates[0], 50)
  assert.ok(e.last.tax[0] > 0)
  console.log('income tax in five days', e.last.tax[0])
})
test('zero public and retail food, gathering and harvest rebuild the supply', () => {
  const w = createWorld()
  advance(w, DAY * 14)
  destroy(w, 'food')
  advance(w, DAY * 16)
  assert.ok(w.nations[0].food > 0)
  console.log('food after shortage', w.nations[0].food)
})
test('population shock doubles demand, housing expands and people continue eating', () => {
  const w = createWorld(),
    n = w.nations[0]
  for (let j = 0; j < 20; j++) resident(w, n, n)
  const homes = () => indexFor(w).districts[0].houses.length
  const initial = homes()
  advance(w, 50 * DAY)
  assert.ok(homes() > initial)
  assert.ok(w.people.length >= 60 && n.food > 0)
  console.log('houses after population shock', initial, homes(), 'food', n.food)
})
test('interrupt an active trade trip, return physically with the unsold lot and continue after reload', () => {
  const w = createWorld()
  const caravan = () =>
    w.people.find(
      (a) =>
        a.freight?.order.type === 'export' &&
        !a.freight.ship &&
        !a.freight.returning &&
        a.route.length > 30 &&
        a.freight.travel > 25,
    )
  for (let t = 0; t < DAY * 45 && !caravan(); t++) step(w)
  const a = caravan()!,
    f = a.freight!,
    town = w.economy.towns[a.nation]
  const cut = a.route
    .slice(-15)
    .find(
      (i) =>
        !indexFor(w).occupied.has(i) &&
        !w.people.some((p) => cell(Math.round(p.x), Math.round(p.y)) === i),
    )!
  assert.equal(apply(w, { type: 'paint', terrain: PEAK, radius: 0, ...pos(cut) }), '')
  const copy = restoreSnapshot(structuredClone(w))
  for (let i = 0; i < DAY * 6 && a.freight; i++) {
    const before = { x: a.x, y: a.y }
    step(w)
    step(copy)
    assert.ok(Math.hypot(a.x - before.x, a.y - before.y) <= 0.481)
  }
  assert.deepEqual(w, copy)
  assert.ok(town.broken > 0 && f.returning)
  assert.equal(a.freight, undefined)
  audit(w)
  console.log('returned cargo', f.lot.k, f.lot.q)
})
test('loss of all imports on a closed frontier, then reopening and renewed deliveries', () => {
  const w = createWorld()
  advance(w, DAY * 35)
  const n = w.nations[0],
    e = w.economy.towns[0]
  const volume = () => Object.values(e.bought).reduce((a, b) => a + b, 0)
  assert.ok(volume() > 0)
  const edited = new Map<number, number>()
  for (let x = n.x - 13; x <= n.x + 13; x++)
    for (let y = n.y - 13; y <= n.y + 13; y++) {
      if (Math.max(Math.abs(x - n.x), Math.abs(y - n.y)) !== 13) continue
      const i = cell(x, y)
      if (w.people.some((p) => cell(Math.round(p.x), Math.round(p.y)) === i)) continue
      edited.set(i, w.tiles[i])
      removeSource(w, i)
      w.tiles[i] = PEAK
    }
  w.revision++
  network(w)
  assert.ok(e.links.every((l) => l.broken))
  advance(w, DAY * 8)
  const before = volume()
  advance(w, DAY * 12)
  assert.equal(volume(), before)
  for (const [i, tile] of edited) w.tiles[i] = tile === FOREST ? PLAIN : tile
  w.revision++
  network(w)
  advance(w, DAY * 45)
  assert.ok(volume() > before)
  console.log('imports before and after reopening', before, volume())
})
test('shut down the largest producer, check re-entry, tool wear and every recipe', () => {
  const w = createWorld()
  advance(w, DAY * 120)
  const e = w.economy.towns[0],
    f = e.firms.filter((f) => !f.closed).sort((a, b) => b.made - a.made)[0]
  assert.ok(f.made)
  close(w, w.nations[0], f)
  const made = f.made
  advance(w, DAY * 12)
  assert.equal(f.made, made)
  advance(w, YEAR * 5)
  assert.ok(f.made > made)
  for (const r of recipes)
    assert.ok(
      w.economy.towns.some((t) => t.made[r.output] > 0),
      r.output,
    )
  assert.ok(w.economy.removed.tools > 0)
  assert.ok(w.economy.towns.some((t) => items.some((k) => t.waste[k] > 0)))
  console.log('largest firm, production before and after reopening', f.kind, made, f.made)
})
test('version 3 saves adopt accounts once, retaining a pending delivery and inherited assets', () => {
  const w = createWorld()
  advance(w, DAY * 2)
  const cargo = w.people.find((p) => p.load > 0)!
  const copy = structuredClone(w)
  const old = { ...copy, version: 3, economy: undefined }
  const updated = restoreSnapshot(old)
  assert.deepEqual(
    updated.people.find((a) => a.id === cargo.id),
    cargo,
  )
  assert.deepEqual(restoreSnapshot(structuredClone(updated)), updated)
  advance(updated, DAY * 7)
  const a = updated.people[0],
    b = updated.people[1],
    p = updated.buildings[1]
  a.children = [b.id]
  a.spouse = 0
  p.owner = a.id
  const cash = balance(updated, person(a.id))
  assert.ok(cash > 0)
  a.health = 0
  step(updated)
  assert.equal(balance(updated, person(a.id)), 0)
  assert.equal(p.owner, b.id)
  audit(updated)
})
test('a building can use a mixed batch of bricks and cut blocks instead of stone', () => {
  const w = createWorld(),
    n = w.nations[0],
    e = w.economy.towns[0]
  w.accounting.used.stone += n.stone
  n.stone = 0
  for (const k of ['brick', 'blocks'] as const) assert.ok(put(e.public, lot(w, k, 2, 0)))
  const place = indexFor(w).districts[0].open.find((i) => spaced(w, pos(i)))!
  assert.equal(apply(w, { type: 'build', kind: 'house', ...pos(place) }), '')
  const b = w.buildings.at(-1)!
  advance(w, DAY * 18)
  assert.equal(b.site, undefined)
  assert.equal(e.used.blocks, 2)
  assert.equal(e.used.brick, 2)
})
