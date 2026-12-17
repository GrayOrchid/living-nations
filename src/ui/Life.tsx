import { useMemo } from 'react'
import { Pill } from 'lucide-react'
import {
  actions,
  cell,
  costOf,
  DAY,
  goodNames,
  goods,
  sourceNames,
  type World,
  type Building,
} from '../sim/model'
import { stage } from '../sim/resources'
import { resourceArt } from '../render/lifeArt'
import { icon } from '../render/icons'
export function meter(name: string, value: number, color: string) {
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
          : s.kind === 'herb'
            ? 'Травы собраны'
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
  if (!site && b.kind === 'house')
    return <div className="assignment">Запас дома · {b.pantry ?? 0} ед. еды</div>
  if (!site && b.kind === 'clinic')
    return (
      <div className="assignment">
        Травы · {w.nations[b.nation].herb}　Лекарства · {w.nations[b.nation].remedies}
      </div>
    )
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
  const herb = useMemo(() => resourceArt('herb', 3, 0).toDataURL(), [])
  const ore = useMemo(() => resourceArt('ore', 3, 0).toDataURL(), [])
  return (
    <div className="stockpile">
      {goods.map((k) => (
        <span key={k}>
          <img
            src={k === 'ore' ? ore : k === 'herb' ? herb : icon(k)}
            width={k === 'ore' || k === 'herb' ? 32 : 22}
            height={k === 'ore' || k === 'herb' ? 32 : 22}
            alt=""
          />
          {goodNames[k]} <b>{n[k]}</b>
        </span>
      ))}
      <span>
        <Pill size={16} color="#86d8b7" />
        Лекарства <b>{n.remedies}</b>
      </span>
    </div>
  )
}
