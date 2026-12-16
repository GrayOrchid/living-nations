import {
  useEffect,
  useRef,
  useState,
  useSyncExternalStore,
  type CSSProperties,
  type ReactNode,
} from 'react'
import {
  Settings,
  Save,
  BookOpen,
  Play,
  Pause,
  Plus,
  Minus,
  Scan,
  Layers,
  Users,
  ChevronRight,
  X,
  MapPin,
  RotateCcw,
  Globe,
  Eye,
  Check,
  HelpCircle,
  Shuffle,
} from 'lucide-react'
import { Game, type Tool } from '../runtime/game'
import {
  date,
  stats,
  buildings,
  landNames,
  jobs,
  DAY,
  YEAR,
  W,
  H,
  pos,
  type Nation,
  type World,
} from '../sim/model'
import { indexFor } from '../sim/paths'
import { createWorld, resourceHint } from '../sim/world'
import { icon, type IconName } from '../render/icons'
import './app.css'
const tools: [Tool, string][] = [
  ['inspect', 'Осмотр'],
  ['found', 'Поселение'],
  ['build', 'Постройки'],
  ['add', 'Жители'],
  ['paint', 'Ландшафт'],
  ['nations', 'Нации'],
]
const tint = (n: Nation) => ({ '--nation': n.color }) as CSSProperties
const pic = (name: IconName, size = 30) => (
  <img draggable={false} src={icon(name)} width={size} height={size} alt="" />
)
function Btn({
  label,
  click,
  children,
  on = false,
  cls = '',
}: {
  label: string
  click: () => void
  children: ReactNode
  on?: boolean
  cls?: string
}) {
  return (
    <button
      type="button"
      className={cls + (on ? ' active' : '')}
      aria-label={label}
      title={label}
      onClick={click}
    >
      {children}
    </button>
  )
}
function Mini({ game: g }: { game: Game }) {
  const ref = useRef<HTMLCanvasElement>(null)
  const w = g.world,
    cam = g.view.camera
  useEffect(() => {
    const c = ref.current!.getContext('2d')!
    const colors = ['#247eb6', '#a2d862', '#358452', '#94978b', '#47c4de']
    for (let i = 0; i < w.tiles.length; i++) {
      c.fillStyle = colors[w.tiles[i]]
      c.fillRect(i % W, Math.floor(i / W), 1, 1)
    }
    for (const n of w.nations) {
      c.fillStyle = '#192737'
      c.fillRect(n.x - 4, n.y - 4, 9, 9)
      c.fillStyle = n.color
      c.fillRect(n.x - 3, n.y - 3, 7, 7)
    }
  }, [w, w.revision])
  const a = cam.width / cam.size,
    b = cam.height / cam.size
  return (
    <div className="mini panel" title="Перейти по карте">
      <div className="mapclip">
        <canvas
          ref={ref}
          width={W}
          height={H}
          aria-label="Мини-карта"
          onPointerDown={(e) => {
            const r = e.currentTarget.getBoundingClientRect()
            cam.focus({
              x: (W * (e.clientX - r.left)) / r.width,
              y: (H * (e.clientY - r.top)) / r.height,
            })
            g.update()
          }}
        />
        <div
          className="extent"
          style={{
            width: (100 * a) / W + '%',
            height: (100 * b) / H + '%',
            left: (100 * (cam.x - a / 2)) / W + '%',
            top: (100 * (cam.y - b / 2)) / H + '%',
          }}
        />
      </div>
    </div>
  )
}
function NationLink({ n, g }: { n: Nation; g: Game }) {
  return (
    <button
      className="row link"
      style={tint(n)}
      onClick={() => {
        g.setTool('inspect')
        g.select({ type: 'nation', id: n.id })
      }}
    >
      <span className="dot" />
      {n.name}
      <span className="space" />
      <Users size={16} />
      {stats(g.world, n).pop}
      <ChevronRight size={17} />
    </button>
  )
}
function Meter({ name, value, color }: { name: string; value: number; color: string }) {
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
function Info({ g, w }: { g: Game; w: World }) {
  const sel = g.view.selected!
  const n = w.nations[sel.id]
  if (sel.type === 'nation') {
    const s = stats(w, n)
    return (
      <>
        <h2 style={tint(n)}>
          <span className="dot" />
          {n.name}
        </h2>
        <div className="totals">
          <span>
            {pic('people', 24)}
            {s.pop}
          </span>
          <span>
            {pic('house', 24)}
            {s.capacity} мест
          </span>
        </div>
        <button
          className="row link"
          onClick={() => {
            g.view.camera.focus(n)
            g.view.camera.zoom = 1.6
            g.show(null)
          }}
        >
          <MapPin size={18} />
          Показать на карте
        </button>
        <h3>Запасы</h3>
        <div className="totals">
          {(['food', 'wood', 'stone'] as const).map((k, i) => (
            <span title={['Еда', 'Древесина', 'Камень'][i]} key={k}>
              {pic(k, 25)}
              {n[k]}
            </span>
          ))}
        </div>
        <h3>Развитие</h3>
        <div className="row">
          Наука<b>{n.science.toFixed(1)}</b>
        </div>
        <div className="row">
          Культура<b>{n.culture.toFixed(1)}</b>
        </div>
        <div className="row">
          Экономика · добыто единиц<b>{n.output}</b>
        </div>
        <p>Наука повышает урожайность. Культура растёт, когда людям хватает еды и жилья.</p>
        <h3>Постройки · {s.list.length}</h3>
        {s.list.map((b) => (
          <button
            key={b.id}
            className="row link"
            onClick={() => g.select({ type: 'building', id: b.id })}
          >
            {pic(b.kind, 23)}
            {buildings[b.kind].name}
            <b>
              {b.x}, {b.y}
            </b>
            <ChevronRight size={16} />
          </button>
        ))}
        <h3>Жители · {s.pop}</h3>
        {s.residents.map((a) => (
          <button
            key={a.id}
            className="row link"
            onClick={() => g.select({ type: 'person', id: a.id })}
          >
            {a.name}
            <b>{jobs[a.job]}</b>
          </button>
        ))}
      </>
    )
  }
  if (sel.type === 'building') {
    const b = w.buildings.find((o) => o.id === sel.id)!
    const def = buildings[b.kind]
    return (
      <>
        <h2>
          {pic(b.kind, 34)}
          {def.name}
        </h2>
        <NationLink n={w.nations[b.nation]} g={g} />
        <p>{def.info}</p>
        <div className="row">
          Построено<b>{date(b.built)}</b>
        </div>
        <div className="row">
          Координаты
          <b>
            {b.x}, {b.y}
          </b>
        </div>
        <button
          className="row link"
          onClick={() => {
            g.view.camera.focus(b)
            g.view.camera.zoom = 2
            g.show(null)
          }}
        >
          <MapPin size={17} />
          Показать на карте
        </button>
      </>
    )
  }
  if (sel.type === 'person') {
    const a = w.people.find((o) => o.id === sel.id)
    if (!a) return <h2>Житель умер</h2>
    return (
      <>
        <h2>
          {pic('add', 32)}
          {a.name}
        </h2>
        <NationLink n={w.nations[a.nation]} g={g} />
        <div className="row">
          Возраст, лет<b>{Math.floor(a.age / YEAR)}</b>
        </div>
        <div className="row">
          Профессия<b>{jobs[a.job]}</b>
        </div>
        <div className="row">
          Сейчас<b>{a.route.length && a.target >= 0 ? 'В пути' : a.activity}</b>
        </div>
        <Meter name="Здоровье" value={a.health} color="#72d78b" />
        <Meter name="Голод" value={a.hunger} color="#ffa360" />
        <Meter name="Энергия" value={a.energy} color="#6eb9ff" />
        <button
          className="row link"
          onClick={() => {
            g.view.camera.focus(a)
            g.view.camera.zoom = 3
            g.show(null)
          }}
        >
          <MapPin size={17} />
          Показать на карте
        </button>
      </>
    )
  }
  const { x, y } = pos(sel.id),
    tile = w.tiles[sel.id],
    owner = w.nations[indexFor(w).owner[sel.id]]
  return (
    <>
      <h2>{landNames[tile]}</h2>
      {owner ? <NationLink n={owner} g={g} /> : <p>Свободная территория</p>}
      <p>{resourceHint(tile)}</p>
      <div className="row">
        Координаты
        <b>
          {x}, {y}
        </b>
      </div>
    </>
  )
}
function NewWorld({ g }: { g: Game }) {
  const [seed, setSeed] = useState(String(g.world.seed))
  return (
    <>
      <h2>Новый мир</h2>
      <p>Автосохранение будет заменено. Ручное сохранение останется доступно.</p>
      <form
        onSubmit={(e) => {
          e.preventDefault()
          g.replace(createWorld(Number(seed)))
        }}
      >
        <label htmlFor="seed">Код генерации</label>
        <div className="row">
          <input
            id="seed"
            required
            type="number"
            min={0}
            max={4294967295}
            value={seed}
            onChange={(e) => setSeed(e.target.value)}
          />
          <Btn
            label="Случайный код"
            click={() => setSeed(String(crypto.getRandomValues(new Uint32Array(1))[0]))}
          >
            <Shuffle size={20} />
          </Btn>
        </div>
        <button className="confirm">Создать мир</button>
      </form>
    </>
  )
}
function Side({ g }: { g: Game }) {
  const w = g.world,
    p = g.panel
  const [borders, labels] = [g.view.bordersVisible, g.view.labels]
  return (
    <section className="side panel" aria-label="Информация">
      <Btn cls="close" label="Закрыть" click={() => g.show(null)}>
        <X />
      </Btn>
      {p === 'selection' && <Info g={g} w={w} />}
      {p === 'nations' && (
        <>
          <h2>Нации</h2>
          {w.nations.map((n) => (
            <NationLink key={n.id} n={n} g={g} />
          ))}
          <p>Выберите нацию, чтобы увидеть её жителей, запасы и постройки.</p>
        </>
      )}
      {p === 'events' && (
        <>
          <h2>Журнал мира</h2>
          {w.events.map((ev, i) => (
            <div className="event" key={i}>
              <small>
                {date(ev.tick)} ·{' '}
                <b style={{ color: w.nations[ev.nation].color }}>{w.nations[ev.nation].name}</b>
              </small>
              {ev.text}
            </div>
          ))}
        </>
      )}
      {p === 'menu' && (
        <>
          <h2>Настройки</h2>
          <button
            className="row link"
            onClick={() => {
              g.view.bordersVisible = !borders
              g.update()
            }}
          >
            <Layers size={19} />
            Границы наций{borders && <Check size={18} />}
          </button>
          <button
            className="row link"
            onClick={() => {
              g.view.labels = !labels
              g.update()
            }}
          >
            <Eye size={19} />
            Названия на карте{labels && <Check size={18} />}
          </button>
          <button className="row link" onClick={() => g.save()}>
            <Save size={19} />
            Сохранить мир
          </button>
          {g.hasSave && (
            <button className="row link" onClick={() => g.show('load')}>
              <RotateCcw size={19} />
              Загрузить мир
            </button>
          )}
          <button className="row link" onClick={() => g.show('new')}>
            <Globe size={19} />
            Новый мир
          </button>
          <button className="row link" onClick={() => g.show('help')}>
            <HelpCircle size={19} />
            Как играть
          </button>
          <p>
            Код мира · {w.seed}
            <br />
            Автосохранение каждые 30 секунд
            <br />
            Living Nations · v0.1.0
          </p>
        </>
      )}
      {p === 'load' && (
        <>
          <h2>Загрузить мир</h2>
          <p>Заменить текущий мир последним ручным сохранением?</p>
          <button className="confirm" onClick={() => g.restore()}>
            Загрузить
          </button>
        </>
      )}
      {p === 'new' && <NewWorld g={g} />}
      {p === 'help' && (
        <>
          <h2>Как играть</h2>
          <p>
            Мир развивается сам. Нажмите на жителя, постройку или название поселения, чтобы узнать
            подробности.
          </p>
          <p>
            Тяните карту мышью или пальцем. Меняйте масштаб колёсиком, кнопками или двумя пальцами.
            На клавиатуре работают стрелки, WASD, пробел и Esc.
          </p>
          <p>
            Стройте на равнине в пределах цветной границы. Лес даёт дерево, горы — камень. Для роста
            нужны еда и свободные места в домах. Новые нации можно основать вдали от ратуш.
          </p>
          <p>
            Один день длится {DAY / 10} секунд на обычной скорости. В году {YEAR / DAY} дней.
            Сохранения остаются в этом браузере.
          </p>
        </>
      )}
    </section>
  )
}
function Editor({ g }: { g: Game }) {
  const cost = buildings[g.kind]
  return (
    <div className="editor panel">
      <Btn cls="close" label="Отменить" click={() => g.show(null)}>
        <X size={20} />
      </Btn>
      {g.tool === 'build' ? (
        <>
          <div className="choices">
            {(['house', 'farm', 'mill', 'school'] as const).map((k) => (
              <Btn
                key={k}
                label={buildings[k].name}
                on={g.kind === k}
                click={() => {
                  g.kind = k
                  g.update()
                }}
              >
                {pic(k, 26)}
                {buildings[k].name}
              </Btn>
            ))}
          </div>
          <div className="description">{cost.info}</div>
          <div className="hint">
            {pic('wood', 22)} {cost.wood} {pic('stone', 22)} {cost.stone} · Выберите место в
            границах нации
          </div>
        </>
      ) : g.tool === 'paint' ? (
        <>
          <div className="choices">
            {['Вода', 'Равнина', 'Лес', 'Горы'].map((k, i) => (
              <Btn
                key={k}
                label={k}
                on={g.terrain === i}
                click={() => {
                  g.terrain = i
                  g.update()
                }}
              >
                <i style={{ background: ['#31b5ef', '#9adc58', '#33825b', '#98a3b6'][i] }} />
                {k}
              </Btn>
            ))}
          </div>
          <div className="hint">
            Размер кисти{' '}
            {[0, 1, 2].map((n) => (
              <Btn
                key={n}
                label={String(n * 2 + 1)}
                on={g.radius === n}
                click={() => {
                  g.view.radius = g.radius = n
                  g.update()
                }}
              >
                {n * 2 + 1}
              </Btn>
            ))}
          </div>
        </>
      ) : (
        <span>
          {g.tool === 'found'
            ? 'Выберите свободную равнину вдали от ратуш'
            : 'Нажмите внутри границ нации, чтобы добавить жителя'}
        </span>
      )}
    </div>
  )
}
export function App({ game: g }: { game: Game }) {
  useSyncExternalStore(g.subscribe, g.snapshot)
  const w = g.world,
    cam = g.view.camera
  const ref = useRef<HTMLCanvasElement>(null)
  const [error, setError] = useState(false)
  useEffect(() => {
    g.start(ref.current!).catch((e) => {
      console.error(e)
      setError(true)
    })
  }, [g])
  return (
    <main>
      <canvas id="world" aria-label="Карта мира" ref={ref} />
      {!g.ready && (
        <div className="loading">
          {pic('logo', 72)}
          {error ? 'Ошибка запуска. Обновите страницу.' : 'Создаём мир…'}
        </div>
      )}
      {g.ready && (
        <>
          <div className="tags">
            {w.nations.map((n) => (
              <button
                key={n.id}
                id={'tag' + n.id}
                style={tint(n)}
                className="tag"
                onClick={() => {
                  g.setTool('inspect')
                  g.select({ type: 'nation', id: n.id })
                }}
              >
                <i className="pennant" />
                {n.name}
                <span>
                  <Users strokeWidth={2.6} />
                  {w.people.reduce((s, a) => s + Number(a.nation === n.id), 0)}
                </span>
              </button>
            ))}
          </div>
          <div className="top">
            <div className="brand panel">
              {pic('logo', 46)}
              <div>
                Living <strong>Nations</strong>
              </div>
            </div>
            <div className="clock panel">
              <div className="date">
                {pic('sun', 28)}
                {date(w.tick)}
              </div>
              <i className="sep" />
              <Btn
                label={g.paused ? 'Продолжить' : 'Пауза'}
                cls="pause"
                on={g.paused}
                click={() => {
                  g.paused = !g.paused
                  g.update()
                }}
              >
                {g.paused ? <Play fill="currentColor" /> : <Pause fill="currentColor" />}
              </Btn>
              {[1, 2, 5].map((s) => (
                <Btn
                  key={s}
                  label={'×' + s}
                  on={g.speed === s && !g.paused}
                  click={() => {
                    g.speed = s
                    g.paused = false
                    g.update()
                  }}
                >
                  ×{s}
                </Btn>
              ))}
            </div>
            <div className="system panel">
              <Btn
                label="Журнал мира"
                on={g.panel === 'events'}
                click={() => g.show(g.panel === 'events' ? null : 'events')}
              >
                <BookOpen />
              </Btn>
              <Btn label="Сохранить" click={() => g.save()}>
                <Save />
              </Btn>
              <Btn
                label="Настройки"
                on={g.panel === 'menu'}
                click={() => g.show(g.panel === 'menu' ? null : 'menu')}
              >
                <Settings />
              </Btn>
            </div>
          </div>
          <button
            className="stats panel"
            title="Обзор наций"
            aria-label="Обзор наций"
            onClick={() => g.show('nations')}
          >
            <span>
              {pic('people', 24)}
              {w.people.length}
            </span>
            <i className="sep" />
            <span>
              {pic('flag', 22)}
              {w.nations.length}
            </span>
            <i className="sep" />
            <span>
              {pic('house', 23)}
              {w.buildings.length}
            </span>
          </button>
          <Mini game={g} />
          <div className="controls">
            <Btn
              label="Границы наций"
              cls="panel"
              on={g.view.bordersVisible}
              click={() => {
                g.view.bordersVisible = !g.view.bordersVisible
                g.update()
              }}
            >
              <Layers />
            </Btn>
            <Btn
              label="Общий вид"
              cls="panel"
              click={() => {
                cam.home(w.nations[0])
                g.update()
              }}
            >
              <Scan />
            </Btn>
            <div className="zoom panel">
              <Btn
                label="Приблизить"
                click={() => {
                  cam.scale(1.25)
                  g.update()
                }}
              >
                <Plus />
              </Btn>
              <span>{Math.round(cam.zoom * 100)}%</span>
              <Btn
                label="Отдалить"
                click={() => {
                  cam.scale(0.8)
                  g.update()
                }}
              >
                <Minus />
              </Btn>
            </div>
          </div>
          <nav className="dock panel" aria-label="Инструменты">
            {tools.map(([tool, name]) => (
              <Btn
                key={tool}
                label={name}
                on={g.tool === tool}
                click={() => g.setTool(g.tool === tool ? 'inspect' : tool)}
              >
                {pic(tool, 37)}
                <span>{name}</span>
              </Btn>
            ))}
          </nav>
          {g.view.editing && <Editor g={g} />}
          {g.panel && (
            <Side
              key={g.panel + String(g.view.selected?.type) + String(g.view.selected?.id)}
              g={g}
            />
          )}
          {g.toast && (
            <div className="toast panel" role="status">
              {g.toast}
            </div>
          )}
        </>
      )}
    </main>
  )
}
