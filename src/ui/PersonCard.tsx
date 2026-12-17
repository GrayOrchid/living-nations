import { balance, person, purse } from '../sim/economy/ledger'
import { catalog } from '../sim/economy/catalog'
import { useMemo, useState, type CSSProperties, type ReactNode } from 'react'
import {
  Bookmark,
  Pencil,
  Check,
  X,
  Focus,
  Package,
  ChevronRight,
  MapPin,
  HeartPulse,
  History,
  BookOpen,
} from 'lucide-react'
import {
  actions,
  BAG,
  careers,
  clamp,
  date,
  goodNames,
  jobs,
  YEAR,
  W,
  DAY,
  traits,
  type Person,
} from '../sim/model'
import {
  amend,
  cold,
  goals,
  learning,
  lookup,
  phase,
  phases,
  qualities,
  quality,
  weight,
} from '../sim/life'
import { indexFor } from '../sim/paths'
import { workJob } from '../sim/decide'
import { villager } from '../render/art'
import type { Game } from '../runtime/game'
import { meter } from './Life'

type Props = { g: Game; a: Person }
const tabs = [
  'Обзор',
  'Характер',
  'Потребности',
  'Здоровье',
  'Навыки',
  'Семья',
  'Отношения',
  'Воспоминания',
  'Биография',
  'Инвентарь',
]
const tel = (a: Person) => Math.floor(a.age / YEAR) + ' г.'
const detail = (text: string, value: ReactNode) => (
  <div className="detail">
    <span>{text}</span>
    <strong>{value}</strong>
  </div>
)
function portrait(a: Person, color: string) {
  return villager(color, a.hair, 0, a.skin, phase(a.age)).toDataURL()
}
function Relative({ g, a, label, family = false }: Props & { label: string; family?: boolean }) {
  const age = phase(a.age),
    color = g.world.nations[a.nation].color
  const image = useMemo(() => portrait(a, color), [a, color, age])
  return (
    <button
      className="relative"
      onClick={() => {
        g.select({ type: 'person', id: a.id }, family ? 5 : 0)
      }}
    >
      <img src={image} alt="" width="24" height="31" />
      <span>
        {a.name}
        <small>
          {label} · {a.death >= 0 ? 'Архив' : tel(a)}
        </small>
      </span>
      <ChevronRight size={14} />
    </button>
  )
}
function Tree({ g, a }: Props) {
  const w = g.world
  const nodes = (ids: number[]) =>
    [...new Set(ids)].map((id) => lookup(w, id)).filter((p): p is Person => !!p && p !== a)
  const parents = nodes(a.parents)
  const grandparents = nodes(parents.flatMap((p) => p.parents))
  const siblings = nodes(parents.flatMap((p) => p.children))
  const children = nodes(a.children)
  const partner = nodes([a.spouse])
  const group = (list: Person[], female: string, male: string) =>
    list.length > 0 && (
      <div className="branch">
        {list.map((p) => (
          <Relative key={p.id} a={p} g={g} label={p.female ? female : male} family />
        ))}
      </div>
    )
  return (
    <div className="tree">
      {group(grandparents, 'Бабушка', 'Дедушка')}
      {group(parents, 'Мать', 'Отец')}
      <div className="tree-root">
        {a.name}
        <small>Поколение {a.generation + 1}</small>
      </div>
      {group(partner, 'Супруга', 'Супруг')}
      {group(children, 'Дочь', 'Сын')}
      {group(nodes(children.flatMap((p) => p.children)), 'Внучка', 'Внук')}
      {siblings.length > 0 && <h3>Братья и сёстры</h3>}
      {group(siblings, 'Сестра', 'Брат')}
      {a.guardian > 0 &&
        !a.parents.includes(a.guardian) &&
        group(nodes([a.guardian]), 'Опекун', 'Опекун')}
      {!parents.length && !children.length && !partner.length && <p>Пока нет записей о родных.</p>}
    </div>
  )
}
function Assignment({ g, a }: Props) {
  const t = a.task,
    moving = a.route.length > 0
  const verbs: Partial<Record<typeof t.action, string>> = {
    eat: 'Идёт за едой',
    rest: 'Возвращается на отдых',
    store: 'Несёт груз',
    supply: 'Доставляет материалы',
    recover: 'Идёт за помощью',
    study: 'Идёт на занятие',
    care: 'Спешит на помощь',
    pack: 'Идёт за запасами',
    travel: 'Переезжает',
    deliver: 'Несёт еду домой',
    walk: 'Прогуливается',
    back: 'Возвращается домой',
  }
  if (a.death >= 0)
    return (
      <div className="assignment">
        <small>Архив · {date(a.death)}</small>
        <strong>{a.history.at(-1)?.text}</strong>
      </div>
    )
  return (
    <div className="assignment">
      <small>Текущая задача</small>
      <strong>
        {moving
          ? (verbs[t.action] ?? 'В пути · ' + actions[t.action].toLowerCase())
          : actions[t.action]}
      </strong>
      <p>{t.reason}</p>
      {moving ? (
        <small>Осталось клеток · {a.route.length}</small>
      ) : (
        t.duration > 0 &&
        t.action !== 'idle' && <progress value={t.duration - t.remaining} max={t.duration} />
      )}
      {g.world.nations[a.nation].leader === a.id && <small>Староста поселения</small>}
    </div>
  )
}
export function Character({ a, g }: Props) {
  const w = g.world,
    n = w.nations[a.nation],
    age = phase(a.age),
    dead = a.death >= 0
  const [tab, setTab] = useState(dead && !g.cardTab ? 8 : g.cardTab)
  const [draft, setDraft] = useState<string | null>(null)
  const image = useMemo(() => portrait(a, n.color), [a, age, n.color])
  const pantry = indexFor(w).buildingAt.get(a.home)?.pantry ?? 0
  const title =
    age === 2
      ? 'Подросток'
      : a.task.action === 'mentor'
        ? 'Наставник'
        : n.leader === a.id
          ? 'Староста'
          : jobs[a.job]
  const purpose = goals[a.goal] + (a.achievements & (1 << 8) ? ' · выполнено' : '')
  const cargo = (
    <div className="cargo">
      <Package size={18} />
      <span>
        {a.freight
          ? a.freight.lot.q
            ? catalog[a.freight.lot.k].name
            : 'Обратный путь'
          : a.crop
            ? catalog[a.crop].name
            : a.load
              ? goodNames[a.resource]
              : 'Инвентарь пуст'}
      </span>
      <b>{a.freight ? a.freight.lot.q + ' ед.' : a.load + ' / ' + BAG}</b>
    </div>
  )
  const housing = detail(
    'Жильё',
    a.home < 0 ? 'Нет места' : 'Дом · ' + (a.home % W) + ', ' + Math.floor(a.home / W),
  )
  const needs = (
    <>
      {meter('Голод', a.hunger, '#ffb363')}
      {meter('Энергия', a.energy, '#75baff')}
      {meter('Питание', a.nutrition, '#90d789')}
      {housing}
    </>
  )
  const feelings = (
    <>
      {meter('Настроение', a.mood, '#ffcf68')}
      {meter('Удовлетворённость жизнью', a.joy, '#bb9dfc')}
    </>
  )
  const health = meter('Здоровье', clamp(a.health, 0, 100), '#78db91')
  const contacts = [...a.contacts.entries()].sort((x, y) => y[1] - x[1])
  const time = dead ? a.death : w.tick
  const chronology = tab === 8 ? [...a.history].reverse() : a.memories
  return (
    <div className="person" style={{ '--nation': n.color } as CSSProperties}>
      <header>
        <span className="portrait">
          <img src={image} alt="" width={age < 2 ? 32 : 44} height={age < 2 ? 41 : 57} />
        </span>
        <div className="person-title">
          {draft === null ? (
            <h2>{a.name}</h2>
          ) : (
            <form
              onSubmit={(e) => {
                e.preventDefault()
                if (!draft.trim()) return
                amend(w, a.id, draft)
                setDraft(null)
                g.update()
              }}
            >
              <input
                aria-label="Новое имя"
                autoFocus
                maxLength={32}
                value={draft}
                onChange={(e) => setDraft(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Escape') setDraft(null)
                }}
              />
              <button aria-label="Применить имя" disabled={!draft.trim()}>
                <Check size={18} />
              </button>
              <button type="button" aria-label="Не менять имя" onClick={() => setDraft(null)}>
                <X size={18} />
              </button>
            </form>
          )}
          <strong>
            {dead ? 'Архив' : title} · {tel(a)}
          </strong>
          <button className="home-link" onClick={() => g.select({ type: 'nation', id: n.id })}>
            <i className="dot" />
            {n.name}
            <ChevronRight size={14} />
          </button>
        </div>
      </header>
      <div className="person-actions">
        {!dead && (
          <button onClick={() => g.follow(a.id)}>
            <Focus size={16} /> Следовать
          </button>
        )}
        {!dead && (
          <button
            aria-label="Переименовать"
            title="Переименовать"
            onClick={() => setDraft(draft === null ? a.name : null)}
          >
            <Pencil size={15} /> Имя
          </button>
        )}
        <button
          aria-pressed={a.marked}
          aria-label={a.marked ? 'Убрать из избранного' : 'В избранное'}
          onClick={() => {
            amend(w, a.id)
            g.update()
          }}
        >
          <Bookmark fill={a.marked ? 'currentColor' : 'none'} size={15} />
          {a.marked ? 'В избранном' : 'Избранное'}
        </button>
      </div>
      <div className="bio-tabs" role="tablist" aria-label="Сведения о жителе">
        {tabs.map((name, i) => (
          <button role="tab" aria-selected={tab === i} key={name} onClick={() => setTab(i)}>
            {name}
          </button>
        ))}
      </div>
      <section className="bio-panel" role="tabpanel" aria-label={tabs[tab]}>
        {tab === 0 && (
          <>
            <Assignment a={a} g={g} />
            {a.condition && !dead && (
              <div className="ailment">
                <HeartPulse size={16} /> {a.condition}
              </div>
            )}
            {feelings}
            {health}
            {meter('Голод', a.hunger, '#ffb363')}
            {meter('Энергия', a.energy, '#75baff')}
            {detail('Возраст', phases[age])}
            {detail('Цель', purpose)}
            {cargo}
            {!dead && (
              <button
                className="row link"
                onClick={() => {
                  g.view.camera.focus(a)
                  g.view.camera.zoom = 3
                  g.show(null)
                  g.view.selected = { type: 'person', id: a.id }
                }}
              >
                <MapPin size={16} /> Показать на карте
              </button>
            )}
          </>
        )}
        {tab === 1 && (
          <>
            {detail('Цель', purpose)}
            {detail('Склад характера', traits[a.trait])}
            {detail('Любимое дело', jobs[a.favorite])}
            {qualities.map((q, k) => (
              <div key={q}>{meter(q, a.temperament[k], '#8bc2fc')}</div>
            ))}
          </>
        )}
        {tab === 2 && (
          <>
            {needs}
            {feelings}
            {detail('Отдых', Math.max(0, Math.floor((time - a.lastRest) / DAY)) + ' дн. назад')}
            {detail('Безопасность', Math.round(n.safety) + '%')}
            {!dead && detail('Запас дома', pantry + ' ед. еды')}
          </>
        )}
        {tab === 3 && (
          <>
            {detail('Состояние', dead ? 'Архив' : a.condition || 'Здоров')}
            {health}
            {meter('Физическая форма', a.fitness, '#90e4cb')}
            {a.condition && meter('Тяжесть состояния', a.severity, '#ff9078')}
            {needs}
            {detail('Сезон', cold(time) ? 'Холода' : 'Тёплое время')}
            {detail(
              'Лечебница',
              indexFor(w).districts[n.id].clinic < 0 ? 'Нет' : n.remedies + ' доз в запасе',
            )}
          </>
        )}
        {tab === 4 && (
          <>
            {detail('Талант', jobs[a.talent])}
            {a.lastJob >= 0 && detail('Последняя работа', jobs[a.lastJob])}
            {detail('Темп обучения', Math.round(a.aptitude * 100) + '%')}
            {meter('Грамотность', a.literacy, '#82c8ff')}
            {meter('Удовлетворённость работой', a.satisfaction, '#ffe899')}
            <h3>Практика и качество работы</h3>
            {careers
              .slice()
              .sort((i, j) => a.skills[j] - a.skills[i])
              .map((k) => (
                <div key={k} className="profession">
                  <div className={'skill ' + (workJob[a.task.action] === k ? 'practicing' : '')}>
                    <span>{jobs[k]}</span>
                    <progress max="100" value={a.skills[k]} />
                    <b>{Math.floor(a.skills[k])}</b>
                  </div>
                  <small>
                    {a.practice[k]} работ · качество {Math.round(quality(a, k))}% · учёба ×
                    {learning(a, k).toFixed(1)}
                  </small>
                </div>
              ))}
          </>
        )}
        {tab === 5 && (
          <>
            {housing}
            {!dead && detail('Семейный запас', pantry + ' ед. еды')}
            <Tree a={a} g={g} />
          </>
        )}
        {tab === 6 && (
          <>
            {!contacts.length && <p>Нет активных знакомств.</p>}
            {contacts.map(([id, value]) => {
              const other = lookup(w, id)
              return (
                other && (
                  <Relative
                    key={id}
                    a={other}
                    g={g}
                    label={
                      (id === a.spouse
                        ? 'Семья'
                        : value >= 45
                          ? 'Дружба'
                          : value >= 25
                            ? 'Симпатия'
                            : value < 0
                              ? 'Конфликт'
                              : 'Знакомство') +
                      ' · ' +
                      Math.round(value)
                    }
                  />
                )
              )
            })}
          </>
        )}
        {(tab === 7 || tab === 8) && (
          <div className="timeline">
            {!chronology.length && <p>Воспоминания появятся после значимых событий.</p>}
            {chronology.map((m, i) => {
              const strength = weight(m, time)
              return (
                <div key={i}>
                  <small>
                    {date(m.tick)}
                    {tab === 7 && (
                      <b className={strength < 0 ? 'loss' : ''}>
                        {strength > 0 ? '+' : ''}
                        {strength.toFixed(1)}
                      </b>
                    )}
                  </small>
                  <span>{m.text}</span>
                </div>
              )
            })}
          </div>
        )}
        {tab === 9 && (
          <>
            {cargo}
            {!a.freight && detail('Свободное место', BAG - a.load)}
            {a.freight?.order.type === 'export' && detail('Провизия', a.freight.provisions)}
            {a.freight &&
              detail(
                'Перевозка',
                a.freight.ship ? 'Через порт' : a.freight.order.horse ? 'Повозка' : 'Пешком',
              )}
            {a.freight &&
              detail(
                'Стоимость партии',
                a.freight.lot.q * w.economy.towns[a.nation].prices[a.freight.lot.k],
              )}
            {a.freight &&
              detail('Вес груза', a.freight.lot.q * catalog[a.freight.lot.k].kg + ' кг')}
            {detail('Личные деньги', balance(w, person(a.id)))}
            {detail('Доступно семье', purse(w, a))}
            {detail('Последняя ставка', a.wage ?? '—')}
            {detail(
              'В собственности',
              w.buildings.filter((b) => b.owner === a.id).length + ' участков',
            )}
            {!dead && detail('Семейный запас', pantry + ' ед. еды')}
            <Assignment a={a} g={g} />
          </>
        )}
      </section>
    </div>
  )
}
export function Register({ g }: { g: Game }) {
  const w = g.world
  const [limit, setLimit] = useState(12)
  const marked = [...w.people, ...w.archive.values()].filter((a) => a.marked)
  return (
    <>
      <h3>
        <Bookmark size={15} /> Избранное
      </h3>
      {marked.length ? (
        marked.map((a) => <Relative key={a.id} g={g} a={a} label={w.nations[a.nation].name} />)
      ) : (
        <p>Добавьте жителя в избранное из его карточки.</p>
      )}
      {w.archive.size > 0 && (
        <>
          <h3>
            <History size={15} /> Архив жителей · {w.archive.size}
          </h3>
          {[...w.archive.values()]
            .reverse()
            .slice(0, limit)
            .map((a) => (
              <Relative key={a.id} g={g} a={a} label={w.nations[a.nation].name} />
            ))}
          {limit < w.archive.size && (
            <button className="row link" onClick={() => setLimit(limit + 12)}>
              <BookOpen size={16} />
              Ещё записи
            </button>
          )}
        </>
      )}
    </>
  )
}
