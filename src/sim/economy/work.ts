import {
  DAY,
  cell,
  clamp,
  pos,
  goods,
  costOf,
  type World,
  type Person,
  type Nation,
  type Task,
} from '../model'
import { indexFor, path } from '../paths'
import { directory, quality, practice } from '../life'
import { catalog, recipes, type Item } from './catalog'
import { collectAnimal, fields, milk } from './farming'
import {
  balance,
  person,
  firm,
  state,
  withdraw,
  receive,
  depot,
  fits,
  put,
  lot,
  take,
  count,
  stock,
  salary,
  pay,
  remove,
  tax,
  spendable,
  buy,
  purse,
} from './ledger'
import type { Economy, Order, Firm, Freight } from './types'
import { tradeOrder, depart } from './trade'
export const business = (e: Economy, at: number) => e.firms.find((f) => f.at === at)
function bid(n: Nation, e: Economy, f: Firm, job: number) {
  const scarcity = n.expertise[job] < 40 ? 3 : 0
  return Math.round(
    (5 + scarcity + (job >= 17 ? 3 : 0) + clamp((f.income - f.expenses) / 200, -2, 4)) *
      clamp(e.prices.food / 12, 0.7, 1.5),
  )
}
export function plans(w: World, n: Nation) {
  const e = w.economy.towns[n.id],
    hall = e.public.at,
    ix = indexFor(w),
    d = ix.districts[n.id],
    people = directory(w).towns[n.id]
  const orders: Order[] = []
  const busySites = new Set<number>()
  for (const a of people) if (a.freight) busySites.add(a.freight.order.at)
  e.orders = orders
  const farms = fields(w, n)
  const cart = farms.some((b) =>
    b.plot!.pen.some((a) => a.kind === 4 && a.age >= 45 && a.fed > 0 && !a.working),
  )
  function add(
    type: Order['type'],
    at: number,
    from: number,
    to: number,
    job: number,
    k: Item,
    q: number,
    urgency: number,
    f?: Firm,
    recipe?: number,
  ) {
    if (busySites.has(at) || w.locks.has(at) || ix.owner[from] !== n.id || ix.owner[to] !== n.id)
      return
    const horse = cart && from !== to && job === 8
    if (horse) job = 14
    orders.push({
      type,
      at,
      from,
      to,
      job,
      k,
      q,
      urgency,
      wage: f ? bid(n, e, f, job) : 7,
      recipe,
      horse,
    })
  }
  for (const b of farms) {
    const i = cell(b.x, b.y),
      p = b.plot!
    if (!p.seeds && w.sources.get(i)?.ready === -1 && !w.sources.get(i)?.amount && n.food > 0)
      add('stock', i, hall, i, 8, 'food', 1, 96)
    else if (p.pen.length && p.pasture < 32 && n.food > people.length * 1.6)
      add('stock', i, hall, i, 8, 'food', 2, 90)
    else {
      const k = collectAnimal(p)
      if (k && stock(n, e, k) < 12) add('herd', i, i, hall, 25, k, 2, k === 'wool' ? 64 : 50)
    }
  }
  if (!e.issued) return
  const importLot = e.transit.lots.find((l) => fits(depot(e, l.k), l.k, l.q))
  if (importLot)
    add('sort', -1100 - n.id, hall, hall, 15, importLot.k, Math.min(4, importLot.q), 85)
  if (e.deposit > 0 && e.clay >= 0 && e.available.clay < 8)
    add('dig', e.clay, e.clay, hall, 2, 'clay', Math.min(4, e.deposit), 48)
  const unfinished = goods.map(
    (k) => [k, d.sites.reduce((v, b) => v + costOf(b.kind)[k] - b.site!.delivered[k], 0)] as const,
  )
  for (const f of e.firms) {
    const i = f.at
    if (f.closed || busySites.has(i) || w.locks.has(i) || ix.owner[i] !== n.id) continue
    const offer = (k: Item, q: number, urgency: number) => {
      const cost = e.prices[k] * q
      if (balance(w, firm(i)) < cost || !fits(f.store, k, q)) return
      if (stock(n, e, k) < q + (unfinished.find((x) => x[0] === k)?.[1] ?? 0)) return
      add('stock', i, hall, i, 8, k, q, urgency, f)
    }
    let busy = false
    for (const [r, rec] of recipes.entries()) {
      if (rec.kind !== f.kind) continue
      const k = rec.output,
        amount = count(f.store, k)
      if (
        amount &&
        !(k === 'tools' && !f.wear && amount === 1) &&
        !(k === 'fabric' && amount >= 2)
      ) {
        if (fits(depot(e, k), k, amount) && balance(w, state(n.id)) >= amount * e.prices[k] * 0.75)
          add('ship', i, i, hall, 8, k, amount, 77, f)
        busy = true
        break
      }
      if (stock(n, e, k) >= f.scale * rec.count + 3 && k !== 'fabric') continue
      if (k === 'fabric' && amount >= 2) continue
      const margin = e.prices[k] * rec.count - e.prices[rec.input] * rec.qty
      if (margin < 0 && e.available[k] > 0) continue
      if (!f.wear && !count(f.store, 'tools')) {
        offer('tools', 1, 72)
        continue
      }
      if (count(f.store, rec.input) < rec.qty) {
        offer(rec.input, rec.qty, 61)
        continue
      }
      if (fits(f.store, k, rec.count)) {
        add('craft', i, i, i, rec.job, k, rec.count, 66 + Math.min(13, margin / 5), f, r)
        busy = true
        break
      }
    }
    if (!busy && Object.keys(f.owed).length && w.tick - f.lastSale > DAY * 12) f.scale = 1
  }
  if (n.wood > 20 && spendable(w, e, 0) >= 7) {
    for (const b of w.buildings) {
      if (b.nation !== n.id || b.site) continue
      const i = path(ix, cell(b.x, b.y))
        .reverse()
        .find((i) => !e.roads.has(i))
      if (i !== undefined && !ix.occupied.has(i)) {
        add('road', i, hall, i, 8, 'wood', 1, 40)
        break
      }
    }
  }
  if (n.food > people.length * 4 && e.reserves < people.length && spendable(w, e, 6) >= 7)
    add('reserve', -1000 - n.id, hall, hall, 15, 'food', 3, 41)
  for (const link of e.links) {
    const o = tradeOrder(w, n, link)
    if (
      o &&
      !busySites.has(o.at) &&
      !w.locks.has(o.at) &&
      (!link.sea || !people.some((a) => a.freight?.ship))
    )
      orders.push(o)
  }
}
export function contract(w: World, a: Person, best: number): Task | undefined {
  const e = w.economy.towns[a.nation]
  if (!e || a.energy < 24 || a.hunger > 59) return
  let chosen: Order | undefined
  for (const o of e.orders) {
    if (w.locks.has(o.at)) continue
    if (
      o.type === 'export' &&
      balance(w, person(a.id)) < e.prices[o.k] * o.q + e.links.find((l) => l.to === o.foreign)!.cost
    )
      continue
    const p = pos(o.from),
      f = business(e, o.at)
    const wage =
      o.type === 'export'
        ? o.wage
        : Math.max(1, Math.round(o.wage * (0.66 + quality(a, o.job) / 145)))
    const score =
      o.urgency +
      Math.min(18, wage * 0.88) +
      a.skills[o.job] * 0.17 +
      (a.favorite === o.job ? 10 : 0) +
      (a.temperament[0] - a.temperament[1]) * 0.1 +
      (a.temperament[8] + a.temperament[9]) * wage * 0.002 -
      (Math.abs(a.x - p.x) + Math.abs(a.y - p.y)) -
      (f?.owed[a.id] ? 35 : 0)
    if (score > best) {
      chosen = { ...o, wage }
      best = score
    }
  }
  const house = indexFor(w).buildingAt.get(a.home)
  if (house && w.tick - (a.shopping ?? 0) > DAY * 8 && best < 66) {
    const k = !a.coat ? 'clothes' : !house.furniture ? 'furniture' : null
    if (k && stock(w.nations[a.nation], e, k) && purse(w, a) >= e.prices[k] + e.prices.food) {
      chosen = {
        type: 'shop',
        at: a.home,
        job: a.job,
        k,
        q: 1,
        wage: 0,
        from: e.public.at,
        to: a.home,
        urgency: 60,
      }
    }
  }
  if (!chosen) return
  const o = chosen
  const duration =
    o.recipe === undefined
      ? o.type === 'herd' || o.type === 'dig'
        ? 25
        : 10
      : Math.ceil(recipes[o.recipe].time / (0.6 + quality(a, o.job) * 0.009))
  const verb = {
    craft: 'Производство',
    stock: 'Забрать со склада',
    ship: 'Отправить на рынок',
    shop: 'Купить для дома',
    herd: 'Уход за животными',
    road: 'Укладка дороги',
    reserve: 'Заложить в резерв',
    dig: 'Добыча у берега',
    export: 'Купить для вывоза',
    sort: 'Принять ввоз на склад',
    unload: 'Доставка',
  }[o.type]
  return {
    action: 'contract',
    target: o.at,
    destination: o.from,
    lock: true,
    order: o,
    start: w.tick,
    duration,
    remaining: duration,
    reason:
      verb +
      ' · ' +
      catalog[o.k].name +
      (o.wage ? ' · ' + o.wage + (o.type === 'export' ? ' ед. ожидаемой маржи' : ' ед.') : ''),
  }
}
export function unload(w: World, a: Person): Task {
  const o = a.freight!.order
  const to = indexFor(w).owner[o.to] === a.nation ? o.to : w.economy.towns[a.nation].public.at
  return {
    action: 'contract',
    target: o.at,
    destination: to,
    lock: false,
    order: { ...o, type: 'unload' },
    start: w.tick,
    duration: 7,
    remaining: 7,
    reason: 'Доставка · ' + catalog[o.k].name,
  }
}
function employed(w: World, n: Nation, a: Person, o: Order, f?: Firm) {
  if (!o.wage) return
  if (f) f.staff[a.id] = { wage: o.wage, tick: w.tick }
  salary(w, n, a, o.wage, f, o.type === 'road' ? 0 : o.type === 'reserve' ? 6 : 4)
  practice(w, a, o.job, 1)
}
export function complete(w: World, n: Nation, a: Person, o: Order) {
  const e = w.economy.towns[n.id],
    f = business(e, o.at),
    ix = indexFor(w),
    p = ix.buildingAt.get(o.at)?.plot
  if (o.type === 'export') {
    depart(w, n, a, o)
    return
  }
  if (o.type === 'unload') {
    const freight = a.freight!
    const src = freight.order,
      l = freight.lot
    if (l.until && w.tick >= l.until) remove(w, e, l, true)
    else if (
      o.to === o.at &&
      o.to === cell(Math.round(a.x), Math.round(a.y)) &&
      src.type === 'stock' &&
      p
    ) {
      if (l.q === 1 && !p.seeds) p.seeds++
      else p.pasture = Math.min(80, p.pasture + 24 * l.q)
      remove(w, e, l)
    } else if (src.type === 'road' && ix.owner[o.at] === n.id) {
      e.roads.add(o.at)
      remove(w, e, l)
      w.economy.network = -1
    } else if (src.type === 'shop' && ix.owner[o.at] === n.id) {
      if (l.k === 'clothes') a.coat = w.tick + DAY * 180
      else ix.buildingAt.get(o.at)!.furniture = w.tick + DAY * 360
      remove(w, e, l)
    } else if (
      src.type === 'stock' &&
      o.to === o.at &&
      f &&
      !f.closed &&
      ix.owner[o.at] === n.id &&
      put(f.store, l)
    ) {
      e.freight[l.k] = Math.ceil(freight.travel / 60)
    } else if (cell(Math.round(a.x), Math.round(a.y)) !== e.public.at) {
      src.to = e.public.at
      return
    } else {
      if (src.type === 'ship' && f) {
        const price = Math.round(e.prices[l.k] * l.q * (0.67 + l.quality * 0.003))
        if (
          !fits(depot(e, l.k), l.k, l.q) ||
          !pay(w, state(n.id), firm(f.at), price, 'Поставка · ' + catalog[l.k].name)
        ) {
          src.to = f.at
          src.type = 'stock'
          return
        }
        const profit = Math.max(0, price - l.q * l.cost)
        f.income += price
        f.lastSale = w.tick
        f.expenses += tax(w, n, firm(f.at), profit, 1)
        e.cost[l.k] = l.cost
        e.freight[l.k] = Math.ceil(freight.travel / 55)
        if (f.owner && balance(w, firm(f.at)) > 260) {
          const dividend = Math.floor(profit / 3)
          pay(w, firm(f.at), person(f.owner), dividend, 'Дивиденды')
        }
      }
      if (!receive(w, n, l)) remove(w, e, l, true)
    }
    delete a.freight
    e.delivered++
    employed(w, n, a, src, f)
    return
  }
  if (f?.closed) return
  if (o.type === 'sort') {
    if (!fits(depot(e, o.k), o.k, o.q)) return
    const goods = take(e.transit, o.k, o.q)
    if (!goods) return
    receive(w, n, goods)
    employed(w, n, a, o)
    return
  }
  if (o.type === 'reserve') {
    if (n.food < o.q) return
    if (!e.reserves) e.reserveSince = w.tick
    n.food -= o.q
    e.reserves += o.q
    employed(w, n, a, o)
    return
  }
  if (o.type === 'craft') {
    const rec = recipes[o.recipe!]
    if (!f || count(f.store, rec.input) < rec.qty || !fits(f.store, o.k, o.q)) return
    if (!f.wear) {
      const tool = take(f.store, 'tools', 1)
      if (!tool) return
      remove(w, e, tool)
      f.wear = 32 + Math.round(tool.quality / 3)
    }
    f.wear--
    const input = take(f.store, rec.input, rec.qty)!
    remove(w, e, input)
    const q = Math.round(input.quality * 0.4 + quality(a, o.job) * 0.6)
    const cost = Math.ceil((input.cost * input.q + o.wage + 1) / o.q)
    put(f.store, lot(w, o.k, o.q, n.id, q, cost))
    f.made += o.q
    f.output[o.k] += o.q
    e.made[o.k] += o.q
    e.flow.value += Math.max(0, o.q * e.prices[o.k] - input.q * e.prices[input.k])
    employed(w, n, a, o, f)
    return
  }
  let l
  const horse =
    o.horse &&
    fields(w, n)
      .flatMap((b) => b.plot!.pen)
      .find((x) => x.kind === 4 && !x.working && x.age >= 45 && x.fed > 0)
  if (o.q * Math.max(catalog[o.k].kg, catalog[o.k].volume) > (horse ? 32 : 12)) return
  if (o.type === 'ship' && f) l = take(f.store, o.k, o.q)
  else if (o.type === 'dig') {
    if (e.deposit < o.q || o.at !== e.clay) return
    e.deposit -= o.q
    l = lot(w, o.k, o.q, n.id)
    e.made.clay += o.q
    e.flow.value += o.q * e.prices.clay
  } else if (o.type === 'herd' && p) l = milk(w, n, p, a, o.k)
  else if (o.type === 'stock' || o.type === 'road' || o.type === 'shop') {
    if (stock(n, e, o.k) < o.q) return
    if (o.type === 'shop') {
      if (!buy(w, a, o.k, o.q)) return
      a.shopping = w.tick
    } else if (f) {
      const cost = e.prices[o.k] * o.q
      if (!pay(w, firm(f.at), state(n.id), cost, 'Сырьё · ' + catalog[o.k].name)) return
      f.expenses += cost
    }
    l = withdraw(w, n, o.k, o.q)
    if (l && f) l.cost = e.prices[o.k]
  }
  if (!l) return
  if (horse) horse.working = a.id
  a.freight = {
    lot: l,
    order: { ...o, horse: !!horse, job: o.horse && !horse ? 8 : o.job },
    travel: 0,
    provisions: 0,
  } satisfies Freight
}
