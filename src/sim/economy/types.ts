import { items, catalog, type Item, type Crop, type Factory } from './catalog'
export type Table = Record<Item, number>
export const table = (init: (k: Item) => number = () => 0) =>
  Object.fromEntries(items.map((k) => [k, init(k)])) as Table
export interface Lot {
  k: Item
  q: number
  quality: number
  until: number
  cost: number
  origin: number
}
export interface Store {
  at: number
  owner: string
  lots: Lot[]
  mass: number
  space: number
}
export interface Animal {
  kind: number
  age: number
  fed: number
  yield: number
  born: number
  working?: number
}
export interface Plot {
  crop: Crop
  fertility: number
  water: number
  prep: boolean
  seeds: number
  pasture: number
  pen: Animal[]
  care: number
}
export interface Firm {
  at: number
  kind: Factory
  owner: number
  store: Store
  wear: number
  income: number
  expenses: number
  made: number
  closed: number
  since: number
  staff: Record<number, { wage: number; tick: number }>
  owed: Record<number, number>
  output: Table
  lastSale: number
  scale: number
}
export type OrderType =
  | 'craft'
  | 'ship'
  | 'stock'
  | 'herd'
  | 'dig'
  | 'road'
  | 'shop'
  | 'export'
  | 'sort'
  | 'unload'
  | 'reserve'
export interface Order {
  type: OrderType
  at: number
  from: number
  to: number
  job: number
  k: Item
  q: number
  wage: number
  urgency: number
  recipe?: number
  foreign?: number
  horse?: boolean
}
export interface Freight {
  lot: Lot
  order: Order
  provisions: number
  travel: number
  trail?: number[]
  entered?: number
  ship?: boolean
  returning?: boolean
}
export interface Route {
  to: number
  path: number[]
  sea: boolean
  cost: number
  deals: number
  amount: number
  agreement: boolean
  broken: boolean
}
export interface Sample {
  day: number
  gdp: number
  perCapita: number
  inflation: number
  average: number
  median: number
  unemployment: number
  cpi: number
  poverty: number
  revenue: number
  spending: number
  imports: number
  exports: number
  food: number
  wealthGap: number
  prices: Table
}
export const flows = () => ({
  value: 0,
  imports: 0,
  exports: 0,
  revenue: 0,
  spending: 0,
  wages: {} as Record<number, number>,
  outlay: Array(7).fill(0) as number[],
  tax: Array(4).fill(0) as number[],
})
export function district(at: number, id: number, tick: number) {
  const owner = 'n' + id
  return {
    since: tick,
    issued: 0,
    barters: 0,
    bankruptcies: 0,
    public: { at, owner, lots: [], mass: 1200, space: 1100 } as Store,
    granary: { at, owner, lots: [], mass: 900, space: 900 } as Store,
    transit: { at, owner, lots: [], mass: 400, space: 400 } as Store,
    stalls: { at, owner, lots: [], mass: 450, space: 400 } as Store,
    shops: { at, owner, lots: [], mass: 300, space: 300 } as Store,
    firms: [] as Firm[],
    orders: [] as Order[],
    roads: new Set<number>(),
    links: [] as Route[],
    port: -1,
    prices: table((k) => catalog[k].base),
    available: table(),
    demand: table(),
    cost: table((k) => catalog[k].base),
    freight: table(),
    made: table(),
    used: table(),
    waste: table(),
    bought: table(),
    sold: table(),
    sellers: table(),
    rates: [10, 13, 2, 6],
    manual: false,
    budget: [12, 12, 12, 14, 30, 10, 10],
    flow: flows(),
    last: flows(),
    history: [] as Sample[],
    payable: {} as Record<number, number>,
    temp: 16,
    rain: 0,
    climate: 0,
    poor: 0,
    stockDays: [] as number[],
    arrivals: 0,
    reserves: 0,
    reserveSince: 0,
    clay: -1,
    deposit: 0,
    animalBirths: 0,
    animalDeaths: 0,
    broken: 0,
    delivered: 0,
    seaDeals: 0,
  }
}
export type Economy = ReturnType<typeof district>
export const economy = () => ({
  towns: [] as Economy[],
  cash: {} as Record<string, number>,
  issued: 0,
  journal: [] as { tick: number; from: string; to: string; amount: number; detail: string }[],
  transfers: 0,
  created: table(),
  removed: table(),
  converted: table(),
  network: -1,
})
