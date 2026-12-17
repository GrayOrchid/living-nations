import {
  cell,
  clamp,
  DAY,
  water,
  event,
  type World,
  type Nation,
  type Person,
  type Kind,
  type Building,
} from '../model'
import { directory, adult, remember } from '../life'
import { indexFor, neighbors } from '../paths'
import { items, catalog, recipes, type Factory, type Item } from './catalog'
import { table, district, flows, type Economy, type Firm } from './types'
import {
  stow,
  person,
  firm,
  state,
  stores,
  balance,
  pay,
  issue,
  lot,
  put,
  stock,
  tax,
  spoil,
  spendable,
  salary,
  record,
} from './ledger'
import { initPlot, fields, growFarm, weather, season, reserveFood } from './farming'
import { plans } from './work'
import { network } from './trade'
export function openTown(w: World, n: Nation, initial = true) {
  const e = district(cell(n.x, n.y), n.id, w.tick)
  w.economy.towns[n.id] = e
  e.arrivals = n.food
  if (initial) put(e.shops, lot(w, 'tools', 14, n.id))
  weather(w, n)
  let pen = initial
  for (const b of w.buildings)
    if (b.nation === n.id && b.kind === 'farm' && !b.site) {
      initPlot(b, pen)
      pen = false
    }
  const shore = indexFor(w).districts[n.id].tiles.find((i) =>
    neighbors(i).some((j) => water(w.tiles[j])),
  )
  if (shore !== undefined) {
    e.clay = shore
    e.deposit = 60 + (shore % 80)
  }
}
export function project(w: World, n: Nation): Kind | undefined {
  const e = w.economy.towns[n.id]
  if (
    !e.issued ||
    n.wood < 18 ||
    n.stone + stock(n, e, 'blocks') + stock(n, e, 'brick') < 8 ||
    n.food < directory(w).towns[n.id].length * 2
  )
    return
  const existing = new Set(w.buildings.filter((b) => b.nation === n.id).map((b) => b.kind))
  const queue: Kind[] = [
    'mill',
    'bakery',
    'sawmill',
    'smelter',
    'forge',
    'loom',
    'dairy',
    'yard',
    'joinery',
  ]
  if (e.clay >= 0) queue.splice(4, 0, 'kiln')
  if (e.clay >= 0 && e.port !== -2) queue.splice(4, 0, 'port')
  // Earlier investment follows locally available inputs, staff and downstream demand.
  const first = queue.filter((k) => !existing.has(k)).sort((a, b) => rank(b) - rank(a))[0]
  function rank(kind: Kind) {
    if (kind === 'mill') return 100
    if (kind === 'port') return 5
    const recipe = recipes.find((r) => r.kind === kind)!
    const base = stock(n, e, recipe.input) / recipe.qty
    return (
      Math.min(7, base) +
      n.expertise[recipe.job] / 35 +
      Math.min(3, e.demand[recipe.output] / 4) +
      (kind === 'forge' && e.available.tools < 8 ? 5 : 0) +
      (kind === 'smelter' && e.available.iron < 3 ? 2 : 0)
    )
  }
  if (first) return first
  // A second site competes only after the first has recovered its investment.
  return e.firms.find(
    (f) =>
      f.scale === 4 &&
      !f.closed &&
      f.kind !== 'mill' &&
      e.firms.filter((x) => x.kind === f.kind).length === 1 &&
      recipes.some((r) => r.kind === f.kind && e.demand[r.output] > e.available[r.output] + 1),
  )?.kind
}
function businessOwner(w: World, n: Nation) {
  const e = w.economy.towns[n.id],
    people = directory(w).towns[n.id]
  let best = 0,
    result = 0
  for (const a of people)
    if (adult(a) && !a.trip && balance(w, person(a.id)) >= 300) {
      const drive = a.temperament[8] + a.temperament[11] + a.joy / 3 - e.rates[1] * 2
      if (drive > best) {
        result = a.id
        best = drive
      }
    }
  return result
}
function start(w: World, n: Nation, b: Building) {
  const at = cell(b.x, b.y),
    e = w.economy.towns[n.id]
  if (!e.issued || e.firms.some((f) => f.at === at)) return
  const owner = businessOwner(w, n)
  if (!pay(w, owner ? person(owner) : state(n.id), firm(at), 280, 'Стартовый капитал')) return
  b.owner = owner
  if (owner) remember(w, directory(w).active.get(owner)!, 'Открытие предприятия', 10, true)
  e.firms.push({
    at,
    owner,
    kind: b.kind as Factory,
    store: { owner: firm(at), at, lots: [], mass: 80, space: 75 },
    wear: 0,
    income: 0,
    expenses: 0,
    made: 0,
    closed: 0,
    since: w.tick,
    staff: {},
    owed: {},
    lastSale: w.tick,
    output: table(),
    scale: 2,
  })
}
function settle(w: World, n: Nation, e: Economy, debt: Record<number, number>, f?: Firm) {
  for (const id in debt) {
    const a = directory(w).active.get(+id)
    if (a)
      salary(
        w,
        n,
        a,
        Math.min(debt[id], f ? balance(w, firm(f.at)) : spendable(w, e, 4)),
        f,
        4,
        true,
      )
  }
}
export function close(w: World, n: Nation, f: Firm) {
  if (f.closed) return
  f.closed = w.tick || 1
  f.staff = {}
  const e = w.economy.towns[n.id]
  e.bankruptcies++
  settle(w, n, e, f.owed, f)
  pay(w, firm(f.at), f.owner ? person(f.owner) : state(n.id), balance(w, firm(f.at)), 'Ликвидация')
  event(w, n, 'Закрытие предприятия · ' + f.made + ' ед. продукции')
}
function finances(w: World, n: Nation, e: Economy, people: Person[]) {
  const workers = people.filter(adult)
  if (!e.issued && w.tick - e.since >= 5 * DAY && workers.length >= 3 && n.output >= 12) {
    issue(w, n, workers.length * 620)
    for (const a of workers) pay(w, state(n.id), person(a.id), 155, 'Доля при вводе денег')
    event(w, n, 'Началось денежное обращение')
  }
  if (!e.issued) return
  if (w.tick % (10 * DAY) === 0 && e.issued < workers.length * 620) {
    issue(w, n, Math.min(workers.length * 620 - e.issued, workers.length * 60))
  }
  if (w.tick % (5 * DAY) === 0 && !e.manual) {
    const change = balance(w, state(n.id)) < people.length * 90 ? 1 : -1
    e.rates = e.rates.map((r, i) => clamp(r + change, [7, 9, 1, 3][i], [28, 26, 6, 16][i]))
  }
  for (const a of people) {
    if (a.coat && a.coat <= w.tick) delete a.coat
    if (
      balance(w, person(a.id)) < e.prices.food &&
      spendable(w, e, 5) >= e.prices.food &&
      a.hunger > 30 &&
      pay(w, state(n.id), person(a.id), e.prices.food, 'Помощь')
    )
      e.flow.outlay[5] += e.prices.food
  }
  if (w.tick % (5 * DAY) === 0) settle(w, n, e, e.payable)
  for (const f of e.firms) {
    spoil(w, e, f.store)
    if (f.closed) {
      if (w.tick - f.closed < DAY * 16) continue
      const owner = businessOwner(w, n)
      if (!owner || !pay(w, person(owner), firm(f.at), 280, 'Выкуп мастерской')) continue
      f.owner = owner
      f.closed = 0
      f.lastSale = w.tick
      indexFor(w).buildingAt.get(f.at)!.owner = owner
    }
    for (const id in f.staff) {
      const a = directory(w).active.get(+id)
      if (!a || a.employer !== f.at || w.tick - f.staff[id].tick > DAY * 4) delete f.staff[id]
    }
    settle(w, n, e, f.owed, f)
    if (balance(w, firm(f.at)) < 70 && w.tick - f.lastSale > 12 * DAY) close(w, n, f)
    f.scale = f.income > f.expenses + 50 ? 4 : f.expenses > f.income + 120 && f.made ? 1 : 2
  }
}
export function price(w: World, n: Nation, k: Item, pop: number) {
  const e = w.economy.towns[n.id],
    s = e.available[k],
    c = catalog[k]
  const demand = e.demand[k] + (k === 'food' ? pop * 3 : c.meal ? pop * 0.16 : 2)
  const shortage = clamp((demand + 2) / (s + 2), 0.38, 3)
  const inflation = e.issued ? clamp(e.issued / (Math.max(1, pop) * 510), 0.64, 1.65) : 1
  const cost =
    (c.base * 0.6 + e.cost[k] * 0.4 + e.freight[k]) * (1 + 0.07 * Math.max(0, 1 - e.sellers[k]))
  const winter = season(w.tick) === 3 && c.meal ? 1.18 : 1
  return Math.max(
    1,
    Math.round(
      (cost * (0.62 + shortage * 0.49) * inflation * winter) /
        (1 + Math.max(0, e.sellers[k] - 1) * 0.07),
    ),
  )
}
function dailyPrices(w: World, n: Nation, e: Economy, people: Person[]) {
  e.sellers = table()
  for (const f of e.firms)
    if (!f.closed)
      for (const r of recipes)
        if (r.kind === f.kind) {
          e.sellers[r.output]++
          if (e.available[r.output] < r.count * 2) e.demand[r.input] += r.qty * 0.5
          if (f.wear === 0) e.demand.tools++
        }
  const hungry = people.filter((a) => a.hunger > 34).length
  e.demand.bread += hungry * 0.34
  e.demand.food += hungry * 0.5
  e.demand.clothes += people.filter((a) => !a.coat).length * 0.07
  e.demand.furniture +=
    people.filter((a) => a.home >= 0 && !indexFor(w).buildingAt.get(a.home)?.furniture).length *
    0.04
  for (const k of items) {
    e.available[k] = stock(n, e, k)
    e.prices[k] = Math.round(e.prices[k] * 0.4 + price(w, n, k, people.length) * 0.6)
    e.demand[k] *= 0.56
    e.freight[k] *= 0.94
  }
}
function sample(w: World, n: Nation, e: Economy, people: Person[]) {
  const f = e.flow,
    workers = people.filter(adult),
    salaries = workers
      .map((a) => f.wages[a.id] ?? 0)
      .filter(Boolean)
      .sort((a, b) => a - b)
  const count = Math.max(1, workers.length),
    pop = Math.max(1, people.length)
  const cpi =
    e.prices.food * 3 + e.prices.bread + e.prices.clothes * 0.05 + e.prices.furniture * 0.02
  const past = e.history.at(-1),
    id = Math.floor(salaries.length / 2)
  const wealth = workers.map((a) => balance(w, person(a.id)))
  e.history.push({
    day: w.tick / DAY,
    gdp: f.value,
    perCapita: f.value / pop,
    inflation: past ? 100 * (cpi / past.cpi - 1) : 0,
    average: salaries.reduce((x, y) => x + y, 0) / Math.max(1, salaries.length),
    median: salaries.length
      ? salaries.length % 2
        ? salaries[id]
        : (salaries[id] + salaries[id - 1]) / 2
      : 0,
    unemployment: (100 * workers.filter((a) => w.tick - a.lastWork > DAY * 5).length) / count,
    cpi,
    poverty: e.issued ? (100 * wealth.filter((v) => v < cpi).length) / count : 0,
    revenue: f.revenue,
    spending: f.spending,
    imports: f.imports,
    exports: f.exports,
    food: (n.food + e.reserves) / pop,
    wealthGap: wealth.length ? Math.max(...wealth) - Math.min(...wealth) : 0,
    prices: { ...e.prices },
  })
  if (e.history.length > 120) e.history.shift()
  e.last = f
  e.flow = flows()
}
export function economyDay(w: World, n: Nation) {
  const e = w.economy.towns[n.id],
    people = directory(w).towns[n.id],
    ix = indexFor(w)
  weather(w, n)
  for (const b of fields(w, n)) {
    if (!b.plot) initPlot(b)
    growFarm(w, n, b)
  }
  for (const s of stores(e)) spoil(w, e, s)
  if (e.reserves && w.tick - e.reserveSince >= DAY * 90) {
    w.accounting.consumed.food += e.reserves
    e.waste.food += e.reserves
    e.reserves = 0
  }
  if (e.reserves && n.food < people.length * 1.8) {
    stow(w, n, 'food', e.reserves)
    e.reserves = 0
  }
  reserveFood(w, n)
  const old = e.stockDays
  // Reconcile aggregate legacy rations with dated receipts, newest first (FIFO use).
  let left = n.food
  old.push(e.arrivals)
  e.arrivals = 0
  for (let j = old.length - 1; j >= 0; j--) {
    old[j] = Math.min(left, old[j])
    left -= old[j]
  }
  old[old.length - 1] += left
  if (old.length > 45) {
    const expired = old.shift()!
    n.food -= expired
    w.accounting.consumed.food += expired
    e.waste.food += expired
  }
  finances(w, n, e, people)
  for (const b of w.buildings) {
    if (b.nation !== n.id || b.site) continue
    const at = cell(b.x, b.y)
    if (b.kind === 'port' && e.port !== at) {
      e.port = at
      w.economy.network = -1
    }
    if (b.kind === 'house') {
      if (b.furniture && b.furniture <= w.tick) delete b.furniture
      if (b.pantry && w.tick - (b.stored ?? e.since) > DAY * 36) {
        w.accounting.consumed.food += b.pantry
        e.waste.food += b.pantry
        b.pantry = 0
      }
    }
    if (!b.owner && e.issued && (b.kind === 'house' || b.kind === 'farm')) {
      const a = people.find(
        (a) =>
          adult(a) &&
          (b.kind === 'house' ? a.home === at : a.job === 0) &&
          balance(w, person(a.id)) >= 80,
      )
      if (a && pay(w, person(a.id), state(n.id), 48, 'Покупка участка')) b.owner = a.id
    }
    if (b.owner && w.tick % (10 * DAY) === 0) tax(w, n, person(b.owner), 100, 2)
    if (ix.owner[at] === n.id && recipes.some((r) => r.kind === b.kind)) start(w, n, b)
  }
  dailyPrices(w, n, e, people)
  if (w.tick % (5 * DAY) === 0) sample(w, n, e, people)
}
export function schedule(w: World) {
  if (w.tick % (5 * DAY) === 0) network(w)
  for (const n of w.nations) plans(w, n)
}
export function publicJob(w: World, n: Nation, a: Person, job: number) {
  const e = w.economy.towns[n.id],
    category = job === 11 ? 2 : job === 12 ? 1 : job === 3 || job === 9 ? 3 : 4
  const wage = Math.round((job === 11 || job === 12 ? 10 : 5) + a.skills[job] * 0.065)
  salary(w, n, a, wage, undefined, category)
  if (category !== 4) e.flow.value += wage
}
export function barter(w: World, n: Nation, a: Person) {
  const e = w.economy.towns[n.id]
  if (
    e.issued ||
    !a.load ||
    a.resource === 'herb' ||
    a.resource === 'food' ||
    n.food < 1 ||
    a.hunger < 17
  )
    return
  n.food--
  w.accounting.consumed.food++
  a.hunger = Math.max(0, a.hunger - 46)
  record(w, person(a.id), state(n.id), 0, catalog[a.resource].name + ' × ' + a.load + ' за рацион')
  e.barters++
}
