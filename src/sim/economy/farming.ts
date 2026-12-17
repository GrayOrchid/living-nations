import {
  DAY,
  YEAR,
  clamp,
  cell,
  type Building,
  type World,
  type Nation,
  type Person,
} from '../model'
import { hash } from '../map'
import { indexFor } from '../paths'
import { plant } from '../resources'
import { directory, quality } from '../life'
import { catalog, crops, cropTypes, products, type Item, type Crop } from './catalog'
import { lot, put, remove, depot, fits, receive, buy, stock, withdraw, purse } from './ledger'
import type { Plot, Animal } from './types'
export const season = (tick: number) => Math.floor((tick % YEAR) / (YEAR / 4))
export function weather(w: World, n: Nation) {
  const e = w.economy.towns[n.id]
  e.climate = Math.round(10 * Math.cos((n.y / 104) * Math.PI) + hash(n.x, n.y, w.seed) * 6 - 3)
  const r = hash(n.id, Math.floor(w.tick / (DAY * 3)), w.seed)
  e.rain = r < 0.16 ? 0 : r < 0.56 ? 1 : r < 0.9 ? 2 : 3
  e.temp = Math.round(
    12 + e.climate + 14 * Math.sin((w.tick / YEAR - 0.09) * Math.PI * 2) + r * 6 - 3,
  )
}
const animal = (kind: number, age = 0): Animal => ({ kind, age, fed: 6, yield: 0, born: 0 })
export function initPlot(b: Building, initial = false) {
  const pen: Animal[] = []
  if (initial) for (let k = 0; k < 5; k++) pen.push(animal(k, 70), animal(k, 110))
  b.plot = {
    crop: 'wheat',
    prep: false,
    water: 0,
    seeds: 1,
    fertility: 90,
    pasture: 60,
    pen,
    care: 0,
  }
}
export function growFarm(w: World, n: Nation, b: Building) {
  const p = b.plot!,
    e = w.economy.towns[n.id],
    src = w.sources.get(cell(b.x, b.y))
  if (!src) return
  if (src.ready < 0 && !src.amount) p.fertility = Math.min(100, p.fertility + 1.5)
  if (src.ready >= 0) {
    p.water += e.rain
    if (src.ready <= w.tick + DAY && src.ready > w.tick) {
      const climate = 1 - Math.min(1, Math.abs(crops[p.crop] - e.temp) / 33)
      src.capacity = Math.max(
        0,
        Math.round(src.capacity * climate * (0.6 + p.fertility / 200) * Math.min(1, p.water / 3)),
      )
      if (!src.capacity) {
        src.ready = src.since = -1
        e.poor++
      } else p.fertility = Math.max(20, p.fertility - 4)
    }
  }
  const farmers = directory(w).towns[n.id].filter(
    (a) => a.skills[0] >= 12 || a.skills[25] >= 12,
  ).length
  const limit = Math.min(16, 10 + farmers)
  p.pasture = Math.min(80, p.pasture + (e.temp > 0 ? 5 + e.rain * 3 : 3))
  const young: Animal[] = []
  p.pen = p.pen.filter((a) => {
    a.age++
    if (a.working && directory(w).active.get(a.working)?.freight) return true
    a.working = undefined
    if (p.pasture >= 1) {
      p.pasture--
      a.fed = Math.min(8, a.fed + 1)
    } else a.fed--
    if (a.fed <= -12 || a.age > [900, 660, 390, 630, 1150][a.kind]) {
      e.animalDeaths++
      if (a.fed > 0) p.care = Math.min(9, p.care + 3)
      return false
    }
    if (a.fed > 0 && a.age >= 45) {
      a.yield = Math.min(20, a.yield + 1)
      if (
        p.pen.length + young.length < limit &&
        p.pen.filter((x) => x.kind === a.kind).length +
          young.filter((x) => x.kind === a.kind).length <
          3 &&
        p.pasture > 8 &&
        w.tick - a.born > DAY * 55 &&
        p.pen.some((x) => x !== a && x.kind === a.kind && x.age > 45 && x.fed > 0)
      ) {
        young.push(animal(a.kind))
        a.born = w.tick
        e.animalBirths++
      }
    }
    return true
  })
  p.pen.push(...young)
}
export function tend(w: World, n: Nation, b: Building, a: Person, action: string) {
  const e = w.economy.towns[n.id],
    p = b.plot!,
    s = w.sources.get(cell(b.x, b.y))!
  switch (action) {
    case 'plow':
      p.prep = true
      p.fertility = Math.min(100, p.fertility + 3)
      break
    case 'water':
      p.water += 4
      break
    case 'sow': {
      if (!p.seeds || s.ready >= 0 || s.amount || !p.prep) return
      let best = -Infinity,
        choice: Crop = 'wheat'
      for (const k of cropTypes) {
        const expected = (e.prices[k] * (1 + e.demand[k] * 0.1)) / (1 + e.available[k] * 0.17)
        const fit = 1 - Math.abs(e.temp - crops[k]) / 30
        const score =
          expected * fit +
          (k === 'wheat' && e.available.wheat < 6 ? 10 : 0) +
          (k !== p.crop ? 4 : 0) +
          hash(b.id, w.tick, cropTypes.indexOf(k)) * 7
        if (score > best) {
          choice = k
          best = score
        }
      }
      p.crop = choice
      p.seeds--
      p.prep = false
      p.water = e.rain
      const mill = w.buildings.some((o) => o.nation === n.id && !o.site && o.kind === 'mill')
      plant(
        w,
        cell(b.x, b.y),
        Math.min(8, (mill ? 7 : 6) + Math.floor(quality(a, 0) / 70) + Math.floor(n.science / 65)),
      )
      w.sources.get(cell(b.x, b.y))!.ready += DAY / 2
      break
    }
  }
  w.natureRevision++
}
// Seed is separated on the plot, before the harvested load leaves the field.
export function seed(b: Building, a: Person, w: World) {
  const p = b.plot!
  a.crop = p.crop
  if (a.load && !p.seeds) {
    a.load--
    w.accounting.used.food++
    p.seeds++
  }
  if (!a.load) delete a.crop
}
export function harvest(w: World, n: Nation, a: Person) {
  const e = w.economy.towns[n.id],
    k = a.crop!
  const save = Math.min(a.load, Math.max(0, (k === 'wheat' ? 12 : 4) - stock(n, e, k)))
  if (save && fits(depot(e, k), k, save)) {
    w.accounting.used.food += save
    put(depot(e, k), lot(w, k, save, n.id, Math.round(quality(a, 0))))
    a.load -= save
  }
  delete a.crop
}
export function collectAnimal(p: Plot): Item | undefined {
  if (p.care > 0) return 'meat'
  const x = p.pen.filter((x) => x.kind < 4 && x.yield >= 5).sort((a, b) => b.yield - a.yield)[0]
  if (x) return products[x.kind]
}
export function milk(w: World, n: Nation, p: Plot, a: Person, k: Item) {
  if (k === 'meat') {
    if (!p.care) return
    p.care--
  } else {
    const x = p.pen.find((x) => products[x.kind] === k && x.yield >= 5)
    if (!x) return
    x.yield = 0
    p.pen.push(...p.pen.splice(p.pen.indexOf(x), 1))
  }
  const e = w.economy.towns[n.id]
  const q = k === 'meat' ? 1 : 2
  e.made[k] += q
  e.flow.value += q * e.prices[k]
  return lot(w, k, q, n.id, Math.round(quality(a, 25)))
}
export function marketMeal(w: World, n: Nation, a: Person, quantity = 1) {
  const e = w.economy.towns[n.id]
  let choice: Item = 'food',
    score = -Infinity
  const money = purse(w, a)
  for (const k of [
    'food',
    'bread',
    'cheese',
    'meat',
    'egg',
    'potato',
    'fruit',
    'corn',
    'beans',
    'carrot',
    'milk',
    'wheat',
  ] as Item[]) {
    if (stock(n, e, k) < quantity || (e.issued && e.prices[k] * quantity > money)) continue
    const advantage = (k === 'bread' || k === 'cheese' ? 2.2 : k === 'food' ? 1.1 : 1) / e.prices[k]
    if (advantage > score) {
      score = advantage
      choice = k
    }
  }
  e.demand[choice] += quantity
  // A single ration is available as emergency relief even without cash.
  if (!buy(w, a, choice, quantity) && (quantity !== 1 || n.food < quantity)) return false
  if (choice !== 'food') {
    const l = withdraw(w, n, choice, quantity)!
    remove(w, e, l)
    receive(w, n, lot(w, 'food', quantity, n.id, l.quality))
    a.nutrition = clamp(a.nutrition + l.quality / 25, 0, 100)
  } else e.used.food += quantity
  return true
}
export function reserveFood(w: World, n: Nation) {
  const e = w.economy.towns[n.id],
    pop = directory(w).towns[n.id].length
  if (n.food >= pop * 3) return
  for (const s of [e.stalls, e.granary]) {
    const l = s.lots.find((l) => catalog[l.k].meal)
    if (!l) continue
    const q = Math.min(l.q, Math.max(1, pop * 3 - n.food))
    remove(w, e, withdraw(w, n, l.k, q)!)
    receive(w, n, lot(w, 'food', q, n.id))
  }
}
export function fields(w: World, n: Nation) {
  const ix = indexFor(w)
  return ix.districts[n.id].fields.map((i) => ix.buildingAt.get(i)!)
}
