import test from 'node:test'
import assert from 'node:assert/strict'
import { createWorld, apply } from '../src/sim/world'
import { restoreSnapshot } from '../src/sim/migrate'
import {
  amend,
  adult,
  remember,
  weight,
  phase,
  quality,
  practice,
  directory,
} from '../src/sim/life'
import { relatives } from '../src/sim/households'
import { choose, demand, makeTask } from '../src/sim/decide'
import { indexFor } from '../src/sim/paths'
import { step } from '../src/sim/step'
import { knowledge, lessons } from '../src/sim/vocations'
import { DAY, YEAR, SEA, cell, pos, TEACHER, CHILD, UNEMPLOYED } from '../src/sim/model'
import { audit } from './audit'

test('family exclusion includes siblings, first cousins and ancestors kept in the archive', () => {
  const w = createWorld()
  const [elder, a, b, c, d, e, stranger] = w.people
  elder.children = [a.id, b.id]
  a.children = [c.id]
  b.children = [d.id]
  d.children = [e.id]
  a.parents = [elder.id]
  b.parents = [elder.id]
  c.parents = [a.id]
  d.parents = [b.id]
  e.parents = [d.id]
  elder.health = 0
  step(w)
  assert.equal(w.archive.get(elder.id), elder)
  for (const [x, y] of [
    [a, b],
    [a, c],
    [c, d],
    [b, c],
    [elder, e],
  ]) {
    assert.ok(relatives(w, x, y))
    assert.ok(relatives(w, y, x))
  }
  assert.ok(!relatives(w, c, stranger))
  assert.ok(a.memories.some((m) => m.impact < 0))
  assert.equal(w.totals.deaths, 1)
})
test('actual milestones, short memories, childhood, naming and archive survive a save', () => {
  const w = createWorld(),
    a = w.people[0]
  assert.deepEqual(
    [0, 5, 14, 24, 76].map((y) => phase(y * YEAR)),
    [0, 1, 2, 3, 4],
  )
  a.age = 18 * YEAR - 1
  a.job = CHILD
  assert.ok(!adult(a))
  step(w)
  assert.ok(adult(a) && a.job === UNEMPLOYED)
  amend(w, a.id, 'Ника Вейл')
  amend(w, a.id)
  const count = a.history.length
  for (let i = 0; i < 20; i++) remember(w, a, 'Встреча', 2)
  assert.equal(a.history.length, count)
  assert.equal(a.memories.length, 12)
  assert.ok(weight(a.memories[0], w.tick + DAY * 9) < 1)
  a.age = 95 * YEAR
  for (let i = 0; i < DAY + 1; i++) step(w)
  const record = restoreSnapshot(structuredClone(w)).archive.get(a.id)!
  assert.equal(record.name, 'Ника Вейл')
  assert.ok(record.marked)
  assert.match(record.history.at(-1)!.text, /Смерть/)
  assert.ok(record.history.every((e) => e.tick >= 0 && e.tick <= w.tick))
})
test('skill affects speed and quality, contact is required to teach, lost expertise falls', () => {
  const w = createWorld(),
    n = w.nations[0],
    people = directory(w).towns[n.id],
    [p, master] = people
  const i = cell(n.x, n.y)
  const duration = () => makeTask(w, p, 'tree', i, i, '').duration
  p.skills[1] = 0
  const base = duration(),
    q = quality(p, 1)
  for (let i = 0; i < 120; i++) practice(w, p, 1, 1)
  assert.ok(quality(p, 1) > q && duration() < base)
  master.skills[TEACHER] = 99
  master.task = makeTask(w, master, 'teach', i, i, '')
  p.task = makeTask(w, p, 'study', i, i, '')
  master.route = [i]
  const old = p.literacy
  lessons(w, people, n)
  assert.equal(p.literacy, old)
  master.route = []
  lessons(w, people, n)
  assert.ok(p.literacy > old && w.totals.lessons === 1)
  knowledge(w, n, people)
  master.health = 0
  step(w)
  knowledge(w, n, directory(w).towns[0])
  assert.ok(n.expertise[TEACHER] < 99 && w.totals.lost > 0)
})
test('sick residents stop heavy work and release the target, medicine has a physical source', () => {
  const w = createWorld()
  for (let i = 0; i < 32; i++) step(w)
  const p = w.people.find((a) => a.task.action === 'tree')!
  const target = p.task.target
  p.condition = 'Травма'
  p.severity = 80
  step(w)
  assert.notEqual(w.locks.get(target), p.id)
  const ix = indexFor(w)
  const t = choose(w, p, ix, demand(w, ix, p.nation, directory(w).towns[p.nation]))
  assert.ok(['rest', 'recover', 'eat'].includes(t.action))
  for (let i = 0; i < DAY * 120; i++) step(w)
  assert.ok(w.totals.treated > 0)
  assert.equal(w.accounting.consumed.herb, w.totals.prepared)
  assert.ok(w.accounting.harvested.herb >= w.totals.prepared)
  audit(w)
})
test('a flooded route breaks up a moving group without duplicating goods or jumping', () => {
  const w = createWorld()
  for (let i = 0; i < YEAR * 10 && !w.trips.some((t) => t.moving); i++) step(w)
  const trip = w.trips.find((t) => t.moving)!
  assert.ok(trip)
  const a = directory(w).active.get(trip.members[0])!
  const blocked = a.route.find(
    (i) =>
      !indexFor(w).occupied.has(i) &&
      !w.people.some((p) => cell(Math.round(p.x), Math.round(p.y)) === i),
  )!
  assert.ok(blocked >= 0)
  assert.equal(apply(w, { type: 'paint', terrain: SEA, radius: 0, ...pos(blocked) }), '')
  for (let j = 0; j < DAY * 12 && a.trip; j++) {
    const { x, y } = a
    step(w)
    assert.ok(Math.hypot(a.x - x, a.y - y) < 0.16)
  }
  assert.equal(a.nation, trip.from)
  assert.equal(a.trip, 0)
  audit(w)
})
