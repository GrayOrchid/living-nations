import { setPolicy, automaticTax, warnings } from '../sim/economy/policy'
import { useState, type ReactNode } from 'react'
import { ChartNoAxesCombined, Map as MapIcon, ChevronRight, Warehouse } from 'lucide-react'
import type { Game } from '../runtime/game'
import { buildings, cell, date, DAY, jobs, type Building, type World } from '../sim/model'
import { lookup, directory, adult } from '../sim/life'
import { indexFor } from '../sim/paths'
import {
  items,
  catalog,
  seasons,
  taxes,
  budgets,
  species,
  recipes,
  type Item,
} from '../sim/economy/catalog'
import { season } from '../sim/economy/farming'
import { balance, firm, stock, state, stores, count, bay, raw } from '../sim/economy/ledger'
import type { Firm, Store } from '../sim/economy/types'
import './economy.css'
const tabs = [
  'Производство',
  'Потребление',
  'Рынок',
  'Цены',
  'Занятость',
  'Зарплаты',
  'Предприятия',
  'Торговля',
  'Налоги',
  'Государственный бюджет',
  'История экономики',
]
const metrics = {
  gdp: 'ВВП',
  perCapita: 'ВВП на человека',
  inflation: 'Инфляция, %',
  average: 'Средняя зарплата',
  median: 'Медианная зарплата',
  unemployment: 'Безработица, %',
  cpi: 'Стоимость жизни',
  poverty: 'Бедность, %',
  revenue: 'Доходы казны',
  spending: 'Расходы казны',
  imports: 'Импорт',
  exports: 'Экспорт',
  food: 'Рационов на человека',
  wealthGap: 'Разрыв в капитале',
}
type Metric = keyof typeof metrics
const number = (n: number) => n.toLocaleString('ru-RU', { maximumFractionDigits: 1 })
const row = (title: string, value: ReactNode) => (
  <div className="row" key={title}>
    {title}
    <b>{value}</b>
  </div>
)
function account(w: World, id: string) {
  const key = Number(id.slice(1))
  if (id.startsWith('p')) return lookup(w, key)?.name ?? id
  if (id.startsWith('n')) return w.nations[key].name
  const b = indexFor(w).buildingAt.get(key)
  return b ? buildings[b.kind].name : id
}
function Graph({ name, values }: { name: string; values: number[] }) {
  const min = Math.min(...values),
    max = Math.max(...values),
    last = values.at(-1),
    diff = last !== undefined ? last - (values.at(-2) ?? last) : 0
  const points = values.map((v, i) => [
    (i * 180) / Math.max(1, values.length - 1),
    42 - ((v - min) * 37) / Math.max(1, max - min),
  ])
  return (
    <article className="metric">
      <span>{name}</span>
      <b>
        {last === undefined ? '—' : number(last)}
        {diff !== 0 && (
          <small style={{ color: diff > 0 ? '#84e2bc' : '#ffaf84' }}>
            {diff > 0 ? ' +' : ' '}
            {number(diff)}
          </small>
        )}
      </b>
      {points.length > 1 && (
        <svg viewBox="0 0 180 47" preserveAspectRatio="none" role="img" aria-label={name}>
          <polygon points={'0,47 ' + points.join(' ') + ' 180,47'} fill="#65c7bb26" />
          <polyline
            points={points.join(' ')}
            fill="none"
            stroke="#7ee0c2"
            strokeWidth="2"
            strokeLinejoin="round"
          />
        </svg>
      )}
    </article>
  )
}
function WarehouseView({ w, s, title }: { w: World; s: Store; title: string }) {
  const mass = s.lots.reduce((a, l) => a + catalog[l.k].kg * l.q, 0),
    volume = s.lots.reduce((a, l) => a + catalog[l.k].volume * l.q, 0)
  return (
    <details>
      <summary>
        {title} · {mass} / {s.mass} кг
      </summary>
      {row('Объём', volume + ' / ' + s.space)}
      {row('Собственник', account(w, s.owner))}
      {s.lots.map((l, i) => (
        <div className="lot" key={i}>
          {catalog[l.k].name} × {l.q}
          <small>
            Затраты {l.cost} · Качество {l.quality} · {w.nations[l.origin].name}{' '}
            {l.until ? ' · ещё ' + Math.max(0, Math.ceil((l.until - w.tick) / DAY)) + ' дн.' : ''}
          </small>
        </div>
      ))}
    </details>
  )
}
function Company({ g, f }: { g: Game; f: Firm }) {
  const w = g.world
  const ongoing = w.people.find((a) => a.task.order?.at === f.at || a.freight?.order.at === f.at)
  const options = recipes.filter((r) => r.kind === f.kind)
  const status = f.closed
    ? 'Закрыто'
    : ongoing
      ? ongoing.task.action === 'contract' && ongoing.task.order?.type === 'craft'
        ? 'Производство'
        : 'Доставка'
      : !f.wear && !count(f.store, 'tools')
        ? 'Нужен инструмент'
        : options.some((r) => count(f.store, r.output))
          ? 'Готовая партия'
          : options.some((r) => count(f.store, r.input) >= r.qty)
            ? 'Ожидает работника'
            : 'Ожидает сырья'
  return (
    <div className="enterprise">
      {row('Собственник', f.owner ? lookup(w, f.owner)?.name : 'Община')}
      {row('Состояние', status)}
      {ongoing && (
        <button className="row link" onClick={() => g.select({ type: 'person', id: ongoing.id })}>
          {ongoing.name}
          <b>{jobs[ongoing.job]}</b>
        </button>
      )}
      {row('Денежный остаток', balance(w, firm(f.at)))}
      {row('Доходы / расходы', f.income + ' / ' + f.expenses)}
      {row('Прибыль', number(f.income - f.expenses))}
      {row(
        'Долги по зарплате',
        Object.values(f.owed).reduce((a, b) => a + b, 0),
      )}
      {row('Ресурс инструмента', f.wear + ' операций')}
      <h3>Продукция</h3>
      {recipes
        .filter((r) => r.kind === f.kind)
        .map((r) =>
          row(
            r.qty +
              ' × ' +
              catalog[r.input].name +
              ' → ' +
              r.count +
              ' × ' +
              catalog[r.output].name,
            f.output[r.output] + ' ед.',
          ),
        )}
      <WarehouseView w={w} s={f.store} title="Склад предприятия" />
      <h3>Работники и оплата за смену</h3>
      {!Object.keys(f.staff).length && <p>Сейчас нет работников на смене.</p>}
      {Object.entries(f.staff).map(([id, s]) => (
        <button key={id} className="row link" onClick={() => g.select({ type: 'person', id: +id })}>
          {lookup(w, +id)?.name}
          <b>{s.wage}</b>
        </button>
      ))}
    </div>
  )
}
export function Property({ g, b }: { g: Game; b: Building }) {
  const w = g.world,
    e = w.economy.towns[b.nation],
    p = b.plot,
    f = e.firms.find((f) => f.at === cell(b.x, b.y))
  if (b.site) return null
  if (f) return <Company g={g} f={f} />
  return (
    <>
      {row('Владелец', b.owner ? lookup(w, b.owner)?.name : 'Община')}
      {p && (
        <>
          {row('Культура', catalog[p.crop].name)}
          {row(
            'Почва',
            number(p.fertility) +
              ' % · ' +
              (p.prep ? 'вспахана' : p.water >= 3 ? 'влажная' : 'сухая'),
          )}
          {row('Семена', p.seeds)}
          {row('Климат', e.temp + ' °C · ' + ['сухо', 'слабый дождь', 'дождь', 'ливень'][e.rain])}
          {p.pen.length > 0 && (
            <>
              <h3>Пастбище и загон</h3>
              {row('Корм', p.pasture + ' / 80')}
              {species.map((s, i) => row(s, p.pen.filter((a) => a.kind === i).length))}
            </>
          )}
        </>
      )}
      {b.kind === 'hall' && (
        <>
          <h3>Рыночная площадь</h3>
          <button
            className="row link"
            onClick={() => {
              g.market = b.nation
              g.show('economy')
            }}
          >
            Открыть экономику
            <ChevronRight />
          </button>
        </>
      )}
    </>
  )
}
export function Economy({ g }: { g: Game }) {
  const [tab, set] = useState(2),
    [item, select] = useState<Item>('bread')
  const w = g.world,
    n = w.nations[g.market] ?? w.nations[0],
    e = w.economy.towns[n.id],
    people = directory(w).towns[n.id],
    employees = people.filter(adult)
  const history = e.history,
    last = history.at(-1)
  function charts(keys: Metric[]) {
    return (
      <>
        {!last && <p>Первая сводка появится через {5 - (Math.floor(w.tick / DAY) % 5)} дн.</p>}
        <div className="metrics">
          {keys.map((k) => (
            <Graph key={k} name={metrics[k]} values={history.map((s) => s[k])} />
          ))}
        </div>
      </>
    )
  }
  const policy = (names: string[], values: number[], isTax: boolean) =>
    names.map((label, i) => {
      const total = values.reduce((a, b) => a + b, 0)
      return (
        <label className="policy" key={label}>
          {label}
          <b>{isTax ? values[i] : number((100 * values[i]) / Math.max(1, total))} %</b>
          <input
            aria-label={label}
            type="range"
            min="0"
            max={isTax ? 60 : 100}
            value={values[i]}
            onChange={(ev) => {
              setPolicy(e, isTax ? 'rates' : 'budget', i, +ev.currentTarget.value)
              g.update()
            }}
          />
        </label>
      )
    })
  const active = employees.filter((a) => w.tick - a.lastWork <= 5 * DAY)
  const problems = warnings(e)
  return (
    <>
      <h2>
        <ChartNoAxesCombined />
        Экономика
      </h2>
      <div className="economy-head">
        <select
          aria-label="Поселение для анализа"
          value={n.id}
          onChange={(ev) => {
            g.market = +ev.currentTarget.value
            g.update()
          }}
        >
          {w.nations.map((n) => (
            <option key={n.id} value={n.id}>
              {n.name}
            </option>
          ))}
        </select>
        <span>
          {seasons[season(w.tick)]} · {e.temp} °C
        </span>
      </div>
      <div className="econ-tabs" role="tablist">
        {tabs.map((s, i) => (
          <button type="button" role="tab" aria-selected={tab === i} key={i} onClick={() => set(i)}>
            {s}
          </button>
        ))}
      </div>
      <section role="tabpanel">
        {tab <= 2 && (
          <>
            <div className="econ-title">
              <Warehouse />
              {tab === 2 ? 'Рыночная площадь' : tabs[tab]}
              <small>{e.issued ? 'Монеты' : 'Натуральный обмен'}</small>
            </div>
            {tab === 2 && (
              <>
                <div className="metrics">
                  <article className="metric">
                    <span>В казне</span>
                    <b>{number(balance(w, state(n.id)))}</b>
                  </article>
                  <article className="metric">
                    <span>Продовольствие</span>
                    <b>
                      {n.food} <small>+ {e.reserves} в резерве</small>
                    </b>
                  </article>
                </div>
                {problems.length > 0 && <p className="warning">{problems.join(' · ')}</p>}
                <p>
                  {e.issued
                    ? 'Цена за единицу в монетах. Спрос учитывает заявки и потребности.'
                    : 'До выпуска денег цены показывают относительную стоимость обмена.'}
                </p>
              </>
            )}
            {tab === 0 && (
              <>
                {row('Осадки', ['Засуха', 'Слабые', 'Умеренные', 'Ливни'][e.rain])}
                {row('Приплод / потери', e.animalBirths + ' / ' + e.animalDeaths)}
                {row('Неурожаи', e.poor)}
              </>
            )}
            {tab === 1 && <p>Итоги с начала наблюдения. Учтены питание, переработка и износ.</p>}
            <table>
              <thead>
                <tr>
                  {(tab === 2
                    ? ['Товар', 'Запас', 'Спрос', 'Цена']
                    : tab === 0
                      ? ['Товар', 'Выпуск', 'Запас', 'Цена']
                      : ['Товар', 'Расход', 'Потери', 'Запас']
                  ).map((h) => (
                    <th key={h}>{h}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {items.map((k) => (
                  <tr key={k}>
                    <td>
                      <button
                        onClick={() => {
                          select(k)
                          set(3)
                        }}
                      >
                        {catalog[k].name}
                      </button>
                    </td>
                    {(tab === 2
                      ? [stock(n, e, k), e.demand[k], e.prices[k]]
                      : tab === 0
                        ? [e.made[k], stock(n, e, k), e.prices[k]]
                        : [e.used[k], e.waste[k], stock(n, e, k)]
                    ).map((v, i) => (
                      <td key={i}>{number(v)}</td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
            {tab === 2 &&
              stores(e).map((s, i) => (
                <WarehouseView
                  key={i}
                  w={w}
                  s={s}
                  title={
                    [
                      'Общественный склад',
                      'Зернохранилище',
                      'Продуктовые лавки',
                      'Магазин',
                      'Торговый склад',
                    ][i]
                  }
                />
              ))}
          </>
        )}
        {tab === 3 && (
          <>
            <select
              aria-label="Товар"
              value={item}
              onChange={(ev) => select(ev.currentTarget.value as Item)}
            >
              {items.map((k) => (
                <option key={k} value={k}>
                  {catalog[k].name}
                </option>
              ))}
            </select>
            {row('Сейчас', e.prices[item])}
            {row('Вес / объём', catalog[item].kg + ' кг / ' + catalog[item].volume)}
            {row('Хранение', catalog[item].life ? catalog[item].life + ' дн.' : 'Без срока')}
            {raw(item) && row('Запас / ёмкость', n[item] + ' / ' + bay[item])}
            {row('Производители', e.sellers[item] || '—')}
            <Graph
              name={catalog[item].name + ' · цена за единицу'}
              values={history.map((s) => s.prices[item])}
            />
            {charts(['cpi', 'inflation'])}
            {w.nations.map((o) => row(o.name, w.economy.towns[o.id].prices[item]))}
          </>
        )}
        {tab === 4 && (
          <>
            {charts(['unemployment', 'poverty'])}
            {row('Работали за пять дней', active.length + ' / ' + employees.length)}
            {row('Открытые заказы', e.orders.length)}
            {e.orders.length > 0 && (
              <details>
                <summary>Предлагаемая оплата</summary>
                {e.orders.map((o, i) => (
                  <div className="lot" key={i}>
                    {jobs[o.job]} · {catalog[o.k].name}
                    <small>
                      {o.type === 'export' ? 'Ожидаемая маржа' : 'Базовая ставка'} · {o.wage}
                    </small>
                  </div>
                ))}
              </details>
            )}
            {jobs.map((j, i) => row(j, people.filter((a) => a.job === i).length))}
          </>
        )}
        {tab === 5 && (
          <>
            {charts(['average', 'median'])}
            {row('Задержано казной', number(Object.values(e.payable).reduce((s, v) => s + v, 0)))}
            <h3>Заработок за прошлые пять дней</h3>
            {employees
              .sort((a, b) => (e.last.wages[b.id] ?? 0) - (e.last.wages[a.id] ?? 0))
              .map((a) => (
                <button
                  className="row link"
                  key={a.id}
                  onClick={() => g.select({ type: 'person', id: a.id })}
                >
                  {a.name}
                  <b>{e.last.wages[a.id] ?? 0}</b>
                </button>
              ))}
          </>
        )}
        {tab === 6 && (
          <>
            {row('Банкротства', e.bankruptcies)}
            {!e.firms.length && (
              <p>После перехода к деньгам мастерские смогут нанимать работников.</p>
            )}
            {e.firms.map((f) => (
              <button
                className="row link"
                key={f.at}
                onClick={() =>
                  g.select({ type: 'building', id: indexFor(w).buildingAt.get(f.at)!.id })
                }
              >
                {buildings[f.kind].name}
                <b>{f.closed ? 'Закрыто' : number(f.income - f.expenses)}</b>
                <ChevronRight />
              </button>
            ))}
          </>
        )}
        {tab === 7 && (
          <>
            <button
              className="row link"
              onClick={() => {
                g.view.trade = !g.view.trade
                g.show(null)
              }}
            >
              <MapIcon />
              {g.view.trade ? 'Скрыть маршруты' : 'Показать маршруты на карте'}
            </button>
            {charts(['imports', 'exports'])}
            {row('Местные доставки', e.delivered)}
            {row('Обмен без денег', e.barters)}
            {row('Участки дорог', e.roads.size)}
            {people
              .filter((a) => a.freight?.order.type === 'export')
              .map((a) => (
                <button
                  key={a.id}
                  className="row link"
                  onClick={() => g.select({ type: 'person', id: a.id })}
                >
                  {a.name}
                  <b>
                    {a.freight!.returning
                      ? 'Возвращается'
                      : catalog[a.freight!.lot.k].name + ' × ' + a.freight!.lot.q}
                  </b>
                </button>
              ))}
            {row('Водные рейсы с продажей', e.seaDeals)}
            {row('Оборванные рейсы', e.broken)}
            {!e.links.length && <p>Маршруты проверяются раз в пять дней.</p>}
            {e.links.map((l) => (
              <div key={l.to}>
                <h3>
                  {n.name} → {w.nations[l.to].name}
                </h3>
                {row(
                  l.sea ? 'Водный путь' : 'Сухопутный путь',
                  l.broken ? 'Недоступен' : l.path.length + ' кл.',
                )}
                {row('Сделки / оборот', l.deals + ' / ' + number(l.amount))}
                {l.agreement && <p>Соглашение снижает пошлину вдвое.</p>}
              </div>
            ))}
            {items
              .filter((k) => e.bought[k] || e.sold[k])
              .map((k) => row(catalog[k].name, 'Ввоз ' + e.bought[k] + ' · Вывоз ' + e.sold[k]))}
          </>
        )}
        {tab === 8 && (
          <>
            <label className="auto">
              <input
                type="checkbox"
                checked={!e.manual}
                onChange={() => {
                  automaticTax(e, e.manual)
                  g.update()
                }}
              />
              Автоматическое регулирование
            </label>
            {policy(taxes, e.rates, true)}
            <h3>Поступления за прошлые пять дней</h3>
            {taxes.map((t, i) => row(t, e.last.tax[i]))}
          </>
        )}
        {tab === 9 && (
          <>
            {row('Казна', number(balance(w, state(n.id))))}
            {row('Всего выпущено', number(e.issued))}
            {charts(['revenue', 'spending'])}
            <h3>Распределение средств</h3>
            <p>Меняйте приоритеты статей. Доли рассчитываются от суммы всех весов.</p>
            {policy(budgets, e.budget, false)}
            <h3>Оплачено за прошлые пять дней</h3>
            {budgets.map((name, i) => row(name, e.last.outlay[i]))}
            <p>Покупка товаров и вложения в мастерские также входят в общие расходы.</p>
            {row('Баланс за пять дней', number(e.last.revenue - e.last.spending))}
          </>
        )}
        {tab === 10 && (
          <>
            <p>Сводка каждые пять дней. На графике до десяти лет наблюдений.</p>
            {charts(Object.keys(metrics) as Metric[])}
            <h3>Последние операции в мире</h3>
            {w.economy.journal
              .slice(-45)
              .reverse()
              .map((t, i) => (
                <div className="lot" key={i}>
                  <small>
                    {date(t.tick)} · {t.detail}
                  </small>
                  {account(w, t.from)} → {account(w, t.to)} <b>{t.amount || 'обмен'}</b>
                </div>
              ))}
          </>
        )}
      </section>
    </>
  )
}
