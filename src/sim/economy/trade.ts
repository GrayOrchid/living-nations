import {
  W,
  cell,
  DAY,
  land,
  water,
  pos,
  FOREST,
  idleTask,
  type World,
  type Nation,
  type Person,
} from '../model'
import { neighbors } from '../paths'
import { directory, practice } from '../life'
import { catalog, items } from './catalog'
import {
  balance,
  person,
  state,
  pay,
  stock,
  withdraw,
  receive,
  depot,
  fits,
  raw,
  tax,
  remove,
  put,
  stow,
  bay,
} from './ledger'
import type { Order, Route } from './types'
export function connection(w: World, from: number, to: number, sea = false) {
  const parent = new Int32Array(w.tiles.length).fill(-1),
    q = [from]
  parent[from] = from
  for (const i of q) {
    if (i === to) break
    const x = i % W
    for (const j of [i - W, i + W, x ? i - 1 : -1, x < W - 1 ? i + 1 : -1]) {
      if (parent[j] !== -1 || !(sea ? water : land)(w.tiles[j])) continue
      q.push(j)
      parent[j] = i
    }
  }
  if (parent[to] < 0) return
  const path = [to]
  while (to !== from) {
    to = parent[to]
    path.push(to)
  }
  return path.reverse()
}
function seaRoute(w: World, origin: number, goal: number, p: number, q: number) {
  if (p < 0 || q < 0) return
  const start = connection(w, origin, p),
    end = connection(w, q, goal)
  if (!start || !end) return
  for (const i of neighbors(p).filter((j) => water(w.tiles[j])))
    for (const j of neighbors(q).filter((j) => water(w.tiles[j]))) {
      const across = connection(w, i, j, true)
      if (across) return [...start, ...across, ...end]
    }
}
export function network(w: World) {
  if (w.economy.network === w.revision) return
  w.economy.network = w.revision
  for (const [id, e] of w.economy.towns.entries()) {
    for (const [to, d] of w.economy.towns.entries()) {
      if (to === id) continue
      let link = e.links.find((l) => l.to === to)
      if (!link) {
        link = {
          to,
          path: [],
          sea: false,
          cost: 0,
          deals: 0,
          amount: 0,
          agreement: false,
          broken: true,
        }
        e.links.push(link)
      }
      const path = connection(w, e.public.at, d.public.at)
      const ship = seaRoute(w, e.public.at, d.public.at, e.port, d.port)
      link.sea = !!ship && (!path || ship.length * 0.68 < path.length)
      link.path = (link.sea ? ship : path) ?? []
      link.broken = !link.path.length || link.path.length > 220
      link.cost = Math.ceil(
        link.path.reduce(
          (s, i) =>
            s +
            (e.roads.has(i) || d.roads.has(i)
              ? 0.55
              : water(w.tiles[i])
                ? 0.65
                : w.tiles[i] === FOREST
                  ? 1.6
                  : 1),
          0,
        ) / 14,
      )
    }
  }
}
export function tradeOrder(w: World, n: Nation, link: Route): Order | undefined {
  const e = w.economy.towns[n.id],
    d = w.economy.towns[link.to]
  if (link.broken || !d.issued || n.food < directory(w).towns[n.id].length * 2 + 4) return
  let best = 0,
    choice: Order | undefined
  for (const k of items) {
    if (k === 'herb' || (catalog[k].life && catalog[k].life * DAY < link.path.length * 5)) continue
    const margin =
      d.prices[k] -
      e.prices[k] -
      link.cost -
      Math.floor(d.prices[k] * d.rates[3] * (link.agreement ? 0.005 : 0.01))
    if (
      margin <= best ||
      d.available[k] >= e.available[k] ||
      (d.demand[k] <= 0 && d.available[k] > 1)
    )
      continue
    const surplus =
      stock(n, e, k) - (k === 'food' ? directory(w).towns[n.id].length * 4 : raw(k) ? 6 : 1)
    const q = Math.min(surplus, Math.floor(12 / Math.max(catalog[k].kg, catalog[k].volume)), 6)
    if (q <= 0 || balance(w, state(link.to)) < d.prices[k] * q) continue
    choice = {
      type: 'export',
      at: -10 - link.to - 10 * n.id,
      from: e.public.at,
      to: d.public.at,
      k,
      q,
      job: 16,
      foreign: link.to,
      urgency: 58,
      wage: margin * q,
    }
    best = margin
  }
  return choice
}
export function depart(w: World, n: Nation, a: Person, o: Order) {
  const e = w.economy.towns[n.id],
    link = e.links.find((l) => l.to === o.foreign)
  if (
    !link ||
    link.broken ||
    n.food < o.q + 4 ||
    !link.path.length ||
    (link.sea && directory(w).towns[n.id].some((a) => a.freight?.ship))
  )
    return
  const total = e.prices[o.k] * o.q + link.cost
  if (total > balance(w, person(a.id))) return
  const cargo = withdraw(w, n, o.k, o.q)
  if (!cargo) return
  pay(w, person(a.id), state(n.id), total, 'Закупка и фрахт · ' + catalog[o.k].name)
  n.food -= 4
  a.freight = {
    lot: cargo,
    order: o,
    provisions: 4,
    travel: 0,
    ship: link.sea,
    trail: link.path.slice(),
  }
  a.route = link.path.slice(1).reverse()
  a.task = {
    ...idleTask(w.tick, 1, 'Торговый рейс · ' + w.nations[link.to].name),
    action: 'contract',
    order: o,
  }
}
export function voyage(w: World, n: Nation, a: Person) {
  const f = a.freight!,
    o = f.order,
    l = f.lot,
    e = w.economy.towns[n.id],
    id = o.foreign!,
    d = w.economy.towns[id],
    link = e.links.find((r) => r.to === id)!
  f.travel++
  if (f.provisions && (a.hunger > 45 || f.travel === 1)) {
    f.provisions--
    w.accounting.consumed.food++
    a.hunger = Math.max(0, a.hunger - 43)
  }
  const j = a.route.at(-1),
    at = cell(Math.round(a.x), Math.round(a.y))
  if (j !== undefined) {
    if (
      !land(w.tiles[j]) &&
      !(f.ship && water(w.tiles[j]) && (water(w.tiles[at]) || at === e.port || at === d.port))
    ) {
      link.broken = true
      e.broken++
      w.economy.network = -1
      const back = connection(w, at, e.public.at)
      if (back) {
        a.route = back.slice(1).reverse()
        f.returning = true
      } else if (!f.returning && f.trail?.includes(at)) {
        a.route = f.trail.slice(0, f.trail.indexOf(at))
        f.returning = true
      } else if (f.travel % DAY === 0) {
        w.economy.network = -1
        network(w)
        if (!link.broken && link.path.includes(at)) {
          a.route = link.path.slice(0, link.path.indexOf(at))
          f.returning = true
        }
      }
      return
    }
    const p = pos(j),
      dx = p.x - a.x,
      dy = p.y - a.y,
      len = Math.hypot(dx, dy)
    const speed = water(w.tiles[j])
      ? 0.52
      : e.roads.has(j) || d.roads.has(j)
        ? 0.48
        : w.tiles[j] === FOREST
          ? 0.24
          : 0.34
    if (len <= speed) {
      if (a.route.length % 20 === 1) a.completed++
      a.x = p.x
      a.y = p.y
      a.route.pop()
    } else {
      a.x += (speed * dx) / len
      a.y += (speed * dy) / len
    }
    return
  }
  if (!f.returning && at === d.public.at) {
    if (!f.entered) {
      // The merchant retains title while the consignment clears customs at the destination.
      if (!fits(d.transit, l.k, l.q)) {
        f.returning = true
        a.route = f.trail!.slice(0, -1)
        return
      }
      f.entered = w.tick
      return
    }
    if (w.tick - f.entered < 8) return
    const price = d.prices[l.k] * l.q
    if (l.until && w.tick >= l.until) {
      remove(w, e, l, true)
      l.q = 0
    }
    if (
      l.q &&
      (!raw(l.k) || w.nations[id][l.k] + l.q <= bay[l.k]) &&
      fits(d.transit, l.k, l.q) &&
      price > 0 &&
      price >= e.prices[l.k] * l.q &&
      balance(w, state(id)) >= price &&
      (raw(l.k) || fits(depot(d, l.k), l.k, l.q))
    ) {
      put(d.transit, { ...l })

      pay(w, state(id), person(a.id), price, 'Импорт · ' + catalog[l.k].name)
      tax(w, w.nations[id], person(a.id), price, 3, d.rates[3] * (link.agreement ? 0.5 : 1))
      e.flow.exports += price
      d.flow.imports += price
      e.sold[l.k] += l.q
      d.bought[l.k] += l.q
      link.amount += price
      link.deals++
      if (f.ship) e.seaDeals++
      if (link.deals >= 3) link.agreement = d.rates[3] < 24
      d.freight[l.k] = link.cost
      l.q = 0
      practice(w, a, 16, 2)
    }
    f.returning = true
    a.route = f.trail!.slice(0, -1)
    a.task.reason = 'Возвращаюсь с рынка · ' + n.name
    return
  }
  if (at !== e.public.at) {
    const path = connection(w, at, e.public.at)
    if (path) a.route = path.slice(1).reverse()
    return
  }
  if (l.q && ((l.until && l.until <= w.tick) || !receive(w, n, l))) remove(w, e, l, true)
  stow(w, n, 'food', f.provisions)
  a.completed++
  delete a.freight
  a.task = idleTask(w.tick)
}
