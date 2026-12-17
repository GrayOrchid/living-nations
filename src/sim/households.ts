import {
  DAY,
  YEAR,
  clamp,
  cell,
  event,
  random,
  type World,
  type Person,
  type Nation,
} from './model'
import { adult, directory, lookup, remember, drift, milestone } from './life'
import { resident } from './world'
import { indexFor, type District } from './paths'

// Two shared generations exclude siblings, aunts, uncles and first cousins.
// Follow the complete direct line as well, including archived parents.
export function relatives(w: World, a: Person, b: Person) {
  if (a.id === b.id) return true
  const near = (p: Person) => [
    p.id,
    ...p.parents,
    ...p.parents.flatMap((id) => lookup(w, id)?.parents ?? []),
  ]
  const left = near(a)
  if (near(b).some((i) => left.includes(i))) return true
  const older = (p: Person, id: number): boolean =>
    p.parents.some((k) => k === id || older(lookup(w, k)!, id))
  return older(a, b.id) || older(b, a.id)
}
export function dependents(w: World, a: Person) {
  return [a.spouse, ...a.children, ...a.parents]
    .map((id) => directory(w).active.get(id))
    .filter((b): b is Person => !!b && a.nation === b.nation && b.death < 0)
}
export function households(w: World, people: Person[]) {
  const groups = new Map<number, Person[]>()
  const byId = directory(w).active
  const protectors = people.filter((a) => adult(a) && !a.trip)
  for (const a of people) {
    if (a.trip) continue
    let root = a
    if (!adult(a)) {
      const parent = a.parents
        .map((id) => byId.get(id))
        .find((b) => b?.nation === a.nation && !b.trip)
      const guard = byId.get(a.guardian)
      const next =
        parent ??
        (guard?.nation === a.nation && !guard.trip ? guard : protectors[a.id % protectors.length])
      a.guardian = next?.id ?? 0
      root = next ?? a
    } else a.guardian = 0
    const other = byId.get(root.spouse)
    const id =
      other && !other.trip && other.nation === root.nation ? Math.min(other.id, root.id) : root.id
    if (!groups.has(id)) groups.set(id, [])
    groups.get(id)!.push(a)
  }
  return [...groups.values()]
}
export function house(w: World, people: Person[], d: District) {
  // Keep a family together whenever a house has room. Preserve the existing address on ties.
  const groups = households(w, people).sort((a, b) => b.length - a.length)
  const spare = new Map(d.houses.map((i) => [i, 4]))
  for (const group of groups) {
    let home = group[0].home
    if ((spare.get(home) ?? 0) < group.length)
      home = d.houses.find((i) => spare.get(i)! >= group.length) ?? -1
    for (const a of group) {
      const place = home >= 0 ? home : (d.houses.find((i) => spare.get(i)! > 0) ?? -1)
      a.home = place
      if (place >= 0) spare.set(place, spare.get(place)! - 1)
    }
  }
}
function bond(w: World, a: Person, b: Person, value: number) {
  if (a.contacts.size >= 16 && !a.contacts.has(b.id)) {
    let worst = 0,
      score = Infinity
    for (const [id, v] of a.contacts)
      if (id !== a.spouse && Math.abs(v) < score) {
        score = Math.abs(v)
        worst = id
      }
    a.contacts.delete(worst)
    directory(w).active.get(worst)?.contacts.delete(a.id)
  }
  a.contacts.set(b.id, value)
}
function meet(w: World, a: Person, b: Person) {
  const x = a.temperament,
    y = b.temperament
  const prev = a.contacts.get(b.id) ?? b.contacts.get(a.id) ?? 0
  const risk =
    (x[5] + y[5] + x[9] * 0.35 + y[9] * 0.35 - a.mood - b.mood - x[10] * 0.35 - y[10] * 0.35) / 500
  const clash = random(w) < clamp(risk, 0.006, 0.42)
  const affinity = clamp(prev + (clash ? -24 : 6 + (x[4] + y[4] + x[6] + y[6]) * 0.025), -100, 100)
  bond(w, a, b, affinity)
  bond(w, b, a, affinity)
  a.lastSocial = b.lastSocial = w.tick
  if (clash) {
    w.totals.conflicts++
    for (const [p, other] of [
      [a, b],
      [b, a],
    ]) {
      remember(w, p, 'Ссора · ' + other.name, -9)
      drift(p, 10, 0.5)
    }
  } else if (prev < 45 && affinity >= 45) {
    w.totals.friends++
    for (const [p, other] of [
      [a, b],
      [b, a],
    ]) {
      remember(w, p, 'Дружба · ' + other.name, 10)
      drift(p, 6, 0.45)
    }
  }
  if (
    affinity >= 55 &&
    !a.spouse &&
    !b.spouse &&
    a.female !== b.female &&
    adult(a) &&
    adult(b) &&
    Math.abs(a.age - b.age) < 19 * YEAR &&
    !relatives(w, a, b)
  ) {
    a.spouse = b.id
    b.spouse = a.id
    w.totals.couples++
    for (const [p, other] of [
      [a, b],
      [b, a],
    ]) {
      remember(w, p, 'Создана семья · ' + other.name, 22, true)
      p.nextChild = Math.max(p.nextChild, w.tick + DAY * 14)
      if (p.goal === 0) milestone(w, p, 8, 'Цель достигнута · Семья')
    }
    event(w, w.nations[a.nation], 'Новая семья · ' + a.name + ' и ' + b.name)
  }
}
export function encounters(w: World, people: Person[]) {
  const groups = new Map<number, Person[]>()
  for (const a of people) {
    if (a.trip || a.route.length || a.age < 3 * YEAR || a.condition || a.task.action === 'rest')
      continue
    const i = cell(Math.round(a.x), Math.round(a.y))
    if (!groups.has(i)) groups.set(i, [])
    groups.get(i)!.push(a)
  }
  for (const crowd of groups.values()) {
    if (crowd.length < 2) continue
    const offset = Math.floor(random(w) * crowd.length)
    for (let i = 0; i + 1 < crowd.length; i += 2) {
      const a = crowd[(i + offset) % crowd.length],
        b = crowd[(i + offset + 1) % crowd.length]
      if (random(w) < 0.3 + (a.temperament[6] + b.temperament[6]) * 0.003) meet(w, a, b)
    }
  }
}
export function births(w: World, n: Nation, people: Person[], capacity: number) {
  if (w.tick < n.nextBirth || people.length >= capacity || n.food < people.length * 1.6) return
  for (const a of people) {
    if (
      !a.female ||
      !a.spouse ||
      a.age < 19 * YEAR ||
      a.age > 45 * YEAR ||
      a.nextChild > w.tick ||
      a.trip ||
      a.freight?.order.type === 'export' ||
      a.home < 0 ||
      a.condition ||
      a.children.length >= 4
    )
      continue
    const b = directory(w).active.get(a.spouse)
    if (
      !b ||
      b.trip ||
      b.freight?.order.type === 'export' ||
      a.home !== b.home ||
      a.nation !== b.nation ||
      b.condition ||
      Math.min(a.health, b.health) < 65 ||
      a.hunger + b.hunger > 100 ||
      a.joy + b.joy < 88
    )
      continue
    const reserve = indexFor(w).buildingAt.get(a.home)?.pantry ?? 0
    if (!reserve || random(w) > 0.045 + reserve * 0.026 + (a.goal === 0 ? 0.025 : 0)) continue
    if (dependents(w, a).filter((o) => o.parents.includes(a.id) && !adult(o)).length >= 2) continue
    const child = resident(w, n, a, true)
    child.parents = [a.id, b.id]
    child.generation = Math.max(a.generation, b.generation) + 1
    child.home = a.home
    child.guardian = a.id
    child.name =
      child.name.split(' ')[0] +
      ' ' +
      (a.name.split(' ').slice(1).join(' ') || b.name.split(' ').at(-1))
    const parent = () => (random(w) < 0.5 ? a : b)
    child.hair = parent().hair
    child.skin = parent().skin
    child.talent = parent().talent
    child.aptitude = (parent().aptitude + child.aptitude) / 2
    child.appetite = (child.appetite + parent().appetite) / 2
    child.temperament = child.temperament.map((v, k) => (parent().temperament[k] + v) / 2)
    for (const p of [a, b]) {
      p.children.push(child.id)
      remember(w, p, (child.female ? 'Родилась дочь · ' : 'Родился сын · ') + child.name, 22, true)
      drift(p, 4, 3)
    }
    a.nextChild = w.tick + YEAR * (2.5 + random(w) * 1.5)
    n.nextBirth = w.tick + DAY * 3
    event(w, n, 'Рождение · ' + child.name)
    w.totals.births++
    break
  }
}
