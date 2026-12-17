import { useMemo, type CSSProperties } from 'react'
import { MapPin, ChevronRight, Package } from 'lucide-react'
import {
  actions,
  BAG,
  cell,
  CHILD,
  costOf,
  DAY,
  goodNames,
  goods,
  jobs,
  sourceNames,
  traits,
  UNEMPLOYED,
  YEAR,
  type Person,
  type World,
  type Building,
} from '../sim/model'
import { stage } from '../sim/resources'
import { workJob } from '../sim/decide'
import { villager } from '../render/art'
import { resourceArt } from '../render/lifeArt'
import { icon } from '../render/icons'
import type { Game } from '../runtime/game'

function meter(name: string, value: number, color: string) {
  return (
    <div className="meter">
      <div>
        {name}
        <b>{Math.round(value)}%</b>
      </div>
      <i>
        <em style={{ width: value + '%', background: color }} />
      </i>
    </div>
  )
}
export function Character({ a, g }: { a: Person; g: Game }) {
  const w = g.world,
    n = w.nations[a.nation],
    t = a.task
  const avatar = useMemo(() => villager(n.color, a.id, 0).toDataURL(), [n.color, a.id])
  const current = workJob[t.action]
  const going = a.route.length > 0
  const role = a.job === CHILD ? 'Ребёнок' : jobs[a.job]
  const status = going
    ? ((
        {
          eat: 'Идёт за едой',
          rest: 'Идёт отдыхать',
          store: 'Несёт груз на склад',
          supply: 'Несёт материалы на стройку',
          walk: 'Прогуливается',
          back: 'Возвращается в поселение',
          take: 'Идёт за материалами',
        } as Partial<Record<typeof t.action, string>>
      )[t.action] ?? 'В пути · ' + jobs[a.job])
    : actions[t.action]
  const skillList = jobs
    .map((name, i) => ({ name, i, xp: a.skills[i] }))
    .filter((k) => k.i !== CHILD && k.i !== UNEMPLOYED)
    .sort((a, b) => b.xp - a.xp)
  return (
    <div className="person" style={{ '--nation': n.color } as CSSProperties}>
      <header>
        <span className="portrait">
          <img width={42} height={54} src={avatar} alt="" />
        </span>
        <div>
          <h2>{a.name}</h2>
          <strong>
            {role} · {Math.floor(a.age / YEAR)} г.
          </strong>
          <button className="home-link" onClick={() => g.select({ type: 'nation', id: n.id })}>
            <i className="dot" />
            {n.name}
            <ChevronRight size={14} />
          </button>
        </div>
      </header>
      <div className="assignment">
        <small>Текущая задача</small>
        <strong>{status}</strong>
        <p>{t.reason}</p>
        {!going && t.duration > 0 && t.action !== 'idle' && (
          <progress value={t.duration - t.remaining} max={t.duration} />
        )}
        {going && <small>Осталось клеток · {a.route.length}</small>}
      </div>
      <div className="cargo">
        <Package size={18} />
        <span>{a.load ? goodNames[a.resource] : 'Инвентарь пуст'}</span>
        <b>
          {a.load} / {BAG}
        </b>
      </div>
      {meter('Здоровье', a.health, '#78db91')}
      {meter('Голод', a.hunger, '#ffb363')}
      {meter('Энергия', a.energy, '#75baff')}
      <div className="detail">
        <span>Жильё</span>
        <strong>{a.home < 0 ? 'Нет места' : 'Есть место в доме'}</strong>
      </div>
      <div className="detail">
        <span>Характер</span>
        <strong>{traits[a.trait]}</strong>
      </div>
      <div className="detail">
        <span>Предпочтение</span>
        <strong>{jobs[a.favorite]}</strong>
      </div>
      <button
        className="row link"
        onClick={() => {
          g.view.camera.focus(a)
          g.view.camera.zoom = 3
          g.show(null)
          g.view.selected = { type: 'person', id: a.id }
        }}
      >
        <MapPin size={17} />
        Показать на карте
      </button>
      <h3>Навыки</h3>
      {skillList.map(({ name, i, xp }) => (
        <div key={name} className={'skill' + (current === i ? ' practicing' : '')}>
          <span>{name}</span>
          <progress max="100" value={xp} />
          <b>{xp}</b>
        </div>
      ))}
    </div>
  )
}
export function SourceDetails({ w, i }: { w: World; i: number }) {
  const s = w.sources.get(i),
    lock = w.locks.get(i)
  if (!s) return null
  const user = w.people.find((a) => a.id === lock)
  const label = s.amount
    ? sourceNames[s.kind]
    : s.kind === 'tree'
      ? ['Пень', 'Саженец', 'Молодое дерево'][stage(s, w.tick)]
      : s.kind === 'crop'
        ? s.ready < 0
          ? 'Ожидает посева'
          : ['Посеяно', 'Всходы', 'Созревает'][stage(s, w.tick)]
        : s.kind === 'fish'
          ? 'Рыбы нет'
          : 'Ягоды собраны'
  return (
    <div className="assignment">
      <small>Источник ресурсов</small>
      <strong>{label}</strong>
      <div className="detail">
        <span>Доступно</span>
        <b>
          {s.amount} / {s.capacity}
        </b>
      </div>
      <progress value={s.amount} max={s.capacity} />
      {s.ready >= 0 && (
        <p>До созревания · {Math.max(0, (s.ready - w.tick) / DAY).toFixed(1)} дн.</p>
      )}
      {user && <p>На участке работает {user.name}</p>}
    </div>
  )
}
export function BuildingStatus({ w, b }: { w: World; b: Building }) {
  const site = b.site,
    i = cell(b.x, b.y)
  if (!site) return b.kind === 'farm' ? <SourceDetails w={w} i={i} /> : null
  const cost = costOf(b.kind)
  const worker = w.people.find((a) => a.id === w.locks.get(i))
  return (
    <div className="assignment">
      <small>Строительная площадка</small>
      <strong>{worker ? worker.name : 'Ожидает работника'}</strong>
      {worker && <p>{actions[worker.task.action]}</p>}
      {goods
        .filter((k) => cost[k])
        .map((k) => (
          <div className="detail" key={k}>
            <span>{goodNames[k]}</span>
            <b>
              {site.delivered[k]} / {cost[k]}
            </b>
          </div>
        ))}
      <div className="detail">
        <span>Обработка камня</span>
        <b>
          {site.masonry} / {cost.stone}
        </b>
      </div>
      {meter('Строительство', (site.work / site.total) * 100, '#ffca60')}
    </div>
  )
}
export function Stockpile({ w, id }: { w: World; id: number }) {
  const n = w.nations[id]
  const ore = useMemo(() => resourceArt('ore', 3, 0).toDataURL(), [])
  return (
    <div className="stockpile">
      {goods.map((k) => (
        <span key={k}>
          <img
            src={k === 'ore' ? ore : icon(k)}
            width={k === 'ore' ? 32 : 22}
            height={k === 'ore' ? 32 : 22}
            alt=""
          />
          {goodNames[k]} <b>{n[k]}</b>
        </span>
      ))}
    </div>
  )
}
