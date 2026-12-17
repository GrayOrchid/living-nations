import { items, catalog } from './catalog'
import type { Economy } from './types'

export function setPolicy(e: Economy, section: 'rates' | 'budget', index: number, value: number) {
  if (!Number.isInteger(index) || index < 0 || index >= e[section].length) return
  if (!Number.isInteger(value) || value < 0 || value > (section === 'rates' ? 60 : 100)) return
  e[section][index] = value
  if (section === 'rates') e.manual = true
}
export function automaticTax(e: Economy, automatic: boolean) {
  e.manual = !automatic
}
export function warnings(e: Economy) {
  const s = e.history.at(-1),
    prev = e.history.at(-2)
  const alerts: string[] = []
  if (!s) return alerts
  if (s.food < 1.6) alerts.push('Мало еды')
  if (s.unemployment >= 25) alerts.push('Безработица')
  if (s.spending > s.revenue) alerts.push('Дефицит бюджета')
  if (s.imports > s.gdp / 2) alerts.push('Зависимость от ввоза')
  if (prev && prev.gdp > s.gdp * 1.25) alerts.push('Спад выпуска')
  if (items.some((k) => e.available[k] > 20 && e.demand[k] < 0.2 && catalog[k].life))
    alerts.push('Избыток продуктов')
  return alerts
}
