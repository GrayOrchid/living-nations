import assert from 'node:assert/strict'
import { BAG, cell, emptyStock, goods, land, product, type World } from '../src/sim/model'
export function audit(w: World) {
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
