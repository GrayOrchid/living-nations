import { items } from '../src/sim/economy/catalog'
import { fits, stores } from '../src/sim/economy/ledger'
import { table, type Lot } from '../src/sim/economy/types'
import assert from 'node:assert/strict'
import { BAG, cell, emptyStock, goods, land, product, type World } from '../src/sim/model'
export function audit(w: World) {
  auditEconomy(w)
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
  for (const d of w.economy.towns) supply.food += d.reserves
  const seen = new Set<number>()
  for (const p of w.people) {
    assert.ok(p.load >= 0 && p.load <= BAG && Number.isInteger(p.load))
    supply[p.resource] += p.load
    supply.food += p.freight?.provisions ?? 0
    if (!p.freight?.ship && !land(w.tiles[cell(Math.round(p.x), Math.round(p.y))]))
      assert.fail(JSON.stringify([w.tick, p.id, p.x, p.y, p.task, p.freight, p.route.slice(-4)]))
    if (p.task.lock) {
      assert.equal(w.locks.get(p.task.target), p.id)
      assert.ok(!seen.has(p.task.target))
      seen.add(p.task.target)
    }
  }
  assert.equal(seen.size, w.locks.size)
  for (const b of w.buildings)
    if (b.pantry) {
      assert.ok(b.pantry > 0)
      supply.food += b.pantry
    }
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
export function auditEconomy(w: World) {
  const e = w.economy
  let sum = 0
  for (const value of Object.values(e.cash)) {
    assert.ok(Number.isSafeInteger(value) && value >= 0, 'invalid money')
    sum += value
  }
  assert.equal(sum, e.issued)
  const measured = table()
  const add = (l: Lot) => {
    assert.ok(Number.isInteger(l.q) && l.q >= 0 && l.quality <= 100 && l.quality >= 0)
    measured[l.k] += l.q
  }
  for (const a of w.people) if (a.freight) add(a.freight.lot)
  for (const d of e.towns) {
    assert.ok(d.reserves >= 0 && d.deposit >= 0)
    assert.ok(Object.values(d.prices).every((v) => Number.isSafeInteger(v) && v > 0))
    for (const f of d.firms) assert.ok(f.wear >= 0 && Object.values(f.owed).every((q) => q >= 0))

    for (const s of [...stores(d), ...d.firms.map((f) => f.store)]) {
      assert.ok(fits(s, 'food', 0))
      for (const l of s.lots) add(l)
    }
  }
  for (const k of items)
    assert.equal(measured[k] + e.removed[k], e.created[k], k + ' lot drift at ' + w.tick)
}
