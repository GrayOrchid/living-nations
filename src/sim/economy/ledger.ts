import { DAY, goods, type World, type Person, type Good, type Nation } from '../model'
import { directory } from '../life'
import { catalog, type Item } from './catalog'
import type { Economy, Lot, Store, Firm } from './types'
export const state = (id: number) => 'n' + id
export const person = (id: number) => 'p' + id
export const firm = (at: number) => 'f' + at
export const balance = (w: World, id: string) => w.economy.cash[id] ?? 0
export function record(w: World, from: string, to: string, amount: number, detail: string) {
  const e = w.economy
  e.journal.push({ tick: w.tick, from, to, amount, detail })
  if (e.journal.length > 640) e.journal.splice(0, 128)
  e.transfers++
}
export function pay(w: World, from: string, to: string, amount: number, detail: string) {
  if (
    !Number.isSafeInteger(amount) ||
    amount < 0 ||
    from === to ||
    amount > balance(w, from) ||
    !Number.isSafeInteger(balance(w, to) + amount)
  )
    return false
  if (!amount) return true
  const e = w.economy
  e.cash[from] -= amount
  e.cash[to] = balance(w, to) + amount
  if (from[0] === 'n') e.towns[+from.slice(1)].flow.spending += amount
  if (to[0] === 'n') e.towns[+to.slice(1)].flow.revenue += amount
  record(w, from, to, amount, detail)
  return true
}
export function issue(w: World, n: Nation, amount: number) {
  if (
    !Number.isSafeInteger(amount) ||
    amount <= 0 ||
    !Number.isSafeInteger(w.economy.issued + amount)
  )
    return
  const e = w.economy,
    id = state(n.id)
  e.issued += amount
  e.towns[n.id].issued += amount
  e.cash[id] = balance(w, id) + amount
  record(w, 'Выпуск', id, amount, 'Ввод в обращение')
}
export function family(w: World, a: Person) {
  const other = directory(w).active.get(a.spouse || a.guardian)
  return other?.nation === a.nation ? [person(a.id), person(other.id)] : [person(a.id)]
}
export function purse(w: World, a: Person) {
  return family(w, a).reduce((s, id) => s + balance(w, id), 0)
}
export function buy(w: World, a: Person, k: Item, q: number) {
  const e = w.economy.towns[a.nation]
  if (!e.issued) return true
  let price = e.prices[k] * q
  if (price > purse(w, a)) return false
  for (const id of family(w, a)) {
    const amount = Math.min(balance(w, id), price)
    pay(w, id, state(a.nation), amount, catalog[k].name)
    price -= amount
  }
  return true
}
export const raw = (k: Item): k is Good => (goods as readonly string[]).includes(k)
export const stores = (e: Economy) => [e.public, e.granary, e.stalls, e.shops, e.transit]
export const depot = (e: Economy, k: Item) =>
  k === 'wheat' || k === 'corn' || k === 'flour'
    ? e.granary
    : catalog[k].meal
      ? e.stalls
      : k === 'clothes' || k === 'furniture' || k === 'tools'
        ? e.shops
        : e.public
export const count = (s: Store, k: Item) => s.lots.reduce((t, l) => t + (l.k === k ? l.q : 0), 0)
// Separate bays at the communal store (herbs are kept at the clinic).
export const bay = { food: 1500, stone: 300, wood: 300, ore: 150, herb: 60 }
export function stow(w: World, n: Nation, k: Good, q: number) {
  const e = w.economy.towns[n.id]
  const accepted = Math.max(0, Math.min(q, bay[k] - n[k]))
  n[k] += accepted
  if (k === 'food') e.arrivals += accepted
  if (q > accepted) {
    e.waste[k] += q - accepted
    w.accounting.used[k] += q - accepted
  }
}
export const stock = (n: Nation, e: Economy, k: Item) => (raw(k) ? n[k] : count(depot(e, k), k))
export function fits(s: Store, k: Item, q: number) {
  let m = q * catalog[k].kg,
    v = q * catalog[k].volume
  for (const l of s.lots) {
    m += l.q * catalog[l.k].kg
    v += l.q * catalog[l.k].volume
  }
  return m <= s.mass && v <= s.space
}
export function lot(
  w: World,
  k: Item,
  q: number,
  origin: number,
  quality = 65,
  cost = catalog[k].base,
): Lot {
  const life = catalog[k].life
  w.economy.created[k] += q
  return { k, q, origin, quality, cost, until: life ? w.tick + life * DAY : 0 }
}
export function put(s: Store, l: Lot) {
  if (!Number.isSafeInteger(l.q) || l.q <= 0 || !fits(s, l.k, l.q)) return false
  const other = s.lots.find((x) => x.k === l.k && x.until === l.until && x.origin === l.origin)
  if (other) {
    other.cost = Math.round((other.cost * other.q + l.cost * l.q) / (other.q + l.q))
    other.quality = Math.round((other.quality * other.q + l.quality * l.q) / (other.q + l.q))
    other.q += l.q
  } else s.lots.push(l)
  return true
}
// Pick oldest batches first. A mixed lot keeps the earliest expiration.
export function take(s: Store, k: Item, q: number) {
  if (!Number.isSafeInteger(q) || q < 1 || count(s, k) < q) return
  let left = q,
    cost = 0,
    quality = 0
  const result = { ...s.lots.find((l) => l.k === k)!, q }
  for (let i = 0; i < s.lots.length && left; i++) {
    const l = s.lots[i]
    if (l.k !== k) continue
    const n = Math.min(left, l.q)
    cost += l.cost * n
    quality += l.quality * n
    result.until = Math.min(l.until, result.until)
    l.q -= n
    left -= n
    if (!l.q) s.lots.splice(i--, 1)
  }
  return { ...result, quality: Math.round(quality / q), cost: Math.round(cost / q) }
}
export function remove(w: World, e: Economy, l: Lot, waste = false) {
  w.economy.removed[l.k] += l.q
  if (waste) e.waste[l.k] += l.q
  else e.used[l.k] += l.q
}
export function withdraw(w: World, n: Nation, k: Item, q: number) {
  if (!Number.isSafeInteger(q) || q <= 0) return
  if (!raw(k)) return take(depot(w.economy.towns[n.id], k), k, q)
  if (n[k] < q || q <= 0 || k === 'herb') return
  n[k] -= q
  w.accounting.used[k] += q
  return lot(w, k, q, n.id)
}
export function receive(w: World, n: Nation, l: Lot) {
  const e = w.economy.towns[n.id]
  if (!raw(l.k)) return put(depot(e, l.k), l)
  stow(w, n, l.k, l.q)
  w.accounting.introduced[l.k] += l.q
  w.economy.converted[l.k] += l.q
  w.economy.removed[l.k] += l.q
  return true
}
export function spoil(w: World, e: Economy, s: Store) {
  for (let i = s.lots.length - 1; i >= 0; i--) {
    const l = s.lots[i]
    if (l.until && l.until <= w.tick) {
      remove(w, e, l, true)
      s.lots.splice(i, 1)
    }
  }
}
export function inherit(w: World, a: Person) {
  const heir =
    [a.spouse, ...a.children, ...a.parents].find(
      (id) => (directory(w).active.get(id)?.health ?? 0) > 0,
    ) ?? 0
  const id = person(a.id),
    beneficiary = heir ? person(heir) : state(a.nation)
  pay(w, id, beneficiary, balance(w, id), 'Наследство')
  for (const b of w.buildings) if (b.owner === a.id) b.owner = heir
  for (const e of w.economy.towns) {
    for (const f of e.firms) {
      if (f.owner === a.id) f.owner = heir
      settleEstate(f.owed, a.id, heir)
      delete f.staff[a.id]
    }
    settleEstate(e.payable, a.id, heir)
  }
  if (a.freight) {
    remove(w, w.economy.towns[a.nation], a.freight.lot, true)
    w.accounting.consumed.food += a.freight.provisions
    delete a.freight
  }
}
function settleEstate(debt: Record<number, number>, id: number, heir: number) {
  if (heir && debt[id]) debt[heir] = (debt[heir] ?? 0) + debt[id]
  delete debt[id]
}
export function tax(
  w: World,
  n: Nation,
  from: string,
  base: number,
  index: number,
  rate = w.economy.towns[n.id].rates[index],
) {
  const amount = Math.min(balance(w, from), Math.floor((base * rate) / 100))
  if (pay(w, from, state(n.id), amount, 'Налог')) w.economy.towns[n.id].flow.tax[index] += amount
  return amount
}
export function spendable(w: World, e: Economy, index: number) {
  const total = e.budget.reduce((s, v) => s + v, 0)
  const free = balance(w, e.public.owner)
  return Math.max(
    0,
    Math.min(
      free,
      Math.floor(((free + e.flow.spending) * e.budget[index]) / Math.max(1, total)) -
        e.flow.outlay[index],
    ),
  )
}
export function salary(
  w: World,
  n: Nation,
  a: Person,
  amount: number,
  f?: Firm,
  category = 4,
  retry = false,
) {
  const e = w.economy.towns[n.id]
  if (!e.issued) return
  const id = person(a.id),
    from = f ? firm(f.at) : state(n.id),
    debt = f?.owed ?? e.payable
  const available = f ? balance(w, from) : spendable(w, e, category)
  const paid = Math.min(available, amount)
  if (paid && pay(w, from, id, paid, 'Оплата труда')) {
    if (f) f.expenses += paid
    else e.flow.outlay[category] += paid
    e.flow.wages[a.id] = (e.flow.wages[a.id] ?? 0) + paid
    tax(w, n, id, paid, 0)
  }
  if (retry) debt[a.id] -= paid
  else {
    if (paid < amount) debt[a.id] = (debt[a.id] ?? 0) + amount - paid
    a.wage = amount
    a.employer = f?.at ?? 0
  }
  if (!debt[a.id]) delete debt[a.id]
}
