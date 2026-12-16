import test from 'node:test'
import assert from 'node:assert/strict'
import { createWorld, apply, spaced } from '../src/sim/world'
import { step } from '../src/sim/step'
import { cell, DAY, pos, land, stats } from '../src/sim/model'
import { indexFor } from '../src/sim/paths'
test('seeds and continuation from a structured clone are deterministic', () => {
  const w = createWorld()
  assert.deepEqual(w, createWorld())
  assert.notDeepEqual(w.tiles, createWorld(3).tiles)
  for (let i = 0; i < 580; i++) step(w)
  const copy = structuredClone(w)
  for (let i = 0; i < 270; i++) {
    step(w)
    step(copy)
  }
  assert.deepEqual(w, copy)
})
test('independent economies grow, feed people and build without input', () => {
  const w = createWorld()
  for (let i = 0; i < DAY * 42; i++) step(w)
  for (const n of w.nations) {
    const { pop, capacity } = stats(w, n)
    console.log(n.name, pop, capacity, n.food, n.wood, n.stone)
    assert.ok(pop > 16 && capacity > 20 && n.output > 100 && n.science > 0 && n.culture > 0)
  }
  assert.ok(w.people.some((a) => a.hunger < 30 && a.age > DAY * 42))
})
test('commands protect occupied cells and account for construction costs', () => {
  const w = createWorld(),
    n = w.nations[0],
    x = n.x,
    y = n.y
  assert.ok(apply(w, { type: 'paint', terrain: 0, radius: 0, x, y }))
  assert.ok(land(w.tiles[cell(x, y)]))
  const i = indexFor(w).districts[0].open.find((i) => spaced(w, pos(i)))!
  assert.equal(apply(w, { type: 'build', kind: 'house', ...pos(i) }), '')
  assert.equal(n.wood, 24)
  assert.ok(apply(w, { type: 'build', kind: 'house', ...pos(i) }))
  assert.equal(apply(w, { type: 'add', x, y }), '')
  assert.equal(w.people.length, 43)
})
test('settlements have reachable resources, intact buildings and water on varied maps', () => {
  for (const seed of [0, 1, 5, 16, 17, 18, 23, 31, 42, 87, 23456, 4294967295]) {
    const w = createWorld(seed),
      ix = indexFor(w)
    assert.equal(new Set(w.tiles).size, 5)
    for (const d of ix.districts) {
      assert.ok(d.rock.length > 0 && d.forest.length > 0 && d.fields.length === 2, 'seed ' + seed)
    }
    for (const b of w.buildings) assert.equal(ix.owner[cell(b.x, b.y)], b.nation)
  }
})
test('new settlement can feed its people, isolated workers lose access to food', () => {
  const w = createWorld()
  assert.equal(apply(w, { type: 'found', x: 78, y: 39 }), '')
  const n = w.nations[3]
  assert.equal(stats(w, n).farms, 1)
  const a = w.people[0]
  const point = { x: 55, y: 42 }
  a.x = point.x
  a.y = point.y
  for (const [x, y] of [
    [54, 42],
    [56, 42],
    [55, 41],
    [55, 43],
  ]) {
    w.tiles[cell(x, y)] = 0
  }
  w.revision++
  a.hunger = 99
  for (let i = 0; i < DAY * 3; i++) step(w)
  assert.ok(a.health < 100)
  assert.ok(n.output > 0)
})
