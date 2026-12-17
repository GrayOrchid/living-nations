import { directory } from '../sim/life'
import { STEP, type Kind, type Point, type Command, type Selection, type World } from '../sim/model'
import { apply, createWorld } from '../sim/world'
import { step } from '../sim/step'
import { Scene } from '../render/scene'
import { load, save, type Slot } from './save'
export type Tool = 'inspect' | 'build' | 'add' | 'found' | 'paint' | 'nations'
export type Panel =
  'economy' | 'menu' | 'nations' | 'events' | 'selection' | 'new' | 'help' | 'load' | null
export class Game {
  world = createWorld()
  view = new Scene()
  market = 0
  cardTab = 0
  followId = 0
  speed = 1
  paused = false
  tool: Tool = 'inspect'
  panel: Panel = null
  kind: Exclude<Kind, 'hall'> = 'house'
  terrain = 2
  radius = 1
  toast = ''
  ready = false
  hasSave = false
  private counter = 0
  private notify = new Set<() => void>()
  private timer = 0
  subscribe = (fn: () => void) => {
    this.notify.add(fn)
    return () => {
      this.notify.delete(fn)
    }
  }
  snapshot = () => this.counter
  update = () => {
    this.counter++
    this.notify.forEach((fn) => fn())
  }
  message(text: string) {
    clearTimeout(this.timer)
    this.toast = text
    this.update()
    this.timer = window.setTimeout(() => {
      this.toast = ''
      this.update()
    }, 2600)
  }
  follow(id: number) {
    this.show(null)
    this.followId = id
    this.view.selected = { type: 'person', id }
    this.view.camera.zoom = 2.7
    this.update()
  }
  select(sel: Selection | null, tab = 0) {
    this.followId = 0
    if (this.tool === 'nations') this.tool = 'inspect'
    this.cardTab = tab
    this.view.selected = sel
    this.panel = sel ? 'selection' : null
    this.update()
  }
  setTool(tool: Tool) {
    this.followId = 0
    this.tool = tool
    this.panel = tool === 'nations' ? 'nations' : null
    this.view.selected = null
    this.view.editing = tool !== 'inspect' && tool !== 'nations'
    this.view.radius = tool === 'paint' ? this.radius : 0
    this.toast = ''
    this.update()
  }
  show(panel: Panel) {
    this.setTool('inspect')
    this.panel = panel
    this.update()
  }
  click = (p: Point) => {
    if (this.panel && this.panel !== 'selection') {
      this.show(null)
      return
    }
    if (!this.view.editing) {
      this.select(this.view.pick(this.world, p))
      return
    }
    const x = Math.round(p.x),
      y = Math.round(p.y)
    let cmd: Command
    switch (this.tool) {
      case 'build':
        cmd = { type: 'build', kind: this.kind, x, y }
        break
      case 'paint':
        cmd = { type: 'paint', terrain: this.terrain, radius: this.radius, x, y }
        break
      case 'found':
        cmd = { type: 'found', x, y }
        break
      default:
        cmd = { type: 'add', x, y }
    }
    const err = apply(this.world, cmd)
    if (err) {
      this.message(err)
      return
    }
    if (cmd.type === 'paint') this.view.repaint(this.world)
    else this.message(this.world.events[0].text)
    if (cmd.type === 'found') {
      this.setTool('inspect')
      this.select({ type: 'nation', id: this.world.nations.length - 1 })
    }
    this.update()
  }
  async save(slot: Slot = 'manual') {
    try {
      await save(this.world, slot)
      if (slot === 'manual') {
        this.hasSave = true
        this.message('Мир сохранён')
      }
    } catch {
      this.message('Не удалось сохранить мир в этом браузере')
    }
  }
  replace(w: World) {
    this.world = w
    this.paused = false
    this.speed = 1
    this.show(null)
    this.view.camera.home(w.nations[0])
    void this.save('auto')
  }
  async restore() {
    try {
      const w = await load('manual')
      if (w) {
        this.replace(w)
        this.message('Мир загружен')
      } else this.message('Сохранение не найдено')
    } catch {
      this.message('Не удалось загрузить сохранение')
    }
  }
  async start(canvas: HTMLCanvasElement) {
    try {
      const [auto, manual] = await Promise.all([load('auto'), load('manual')])
      this.hasSave = !!manual
      if (auto || manual) this.world = (auto ?? manual)!
    } catch {
      this.message('Хранилище недоступно')
    }
    await this.view.start(canvas)
    const camera = this.view.camera
    camera.home(this.world.nations[0])
    camera.bind(
      canvas,
      this.click,
      (p) => (this.view.hoverPoint = p),
      () => {
        this.followId = 0
      },
    )
    let before = performance.now(),
      acc = 0,
      uiTime = 0
    this.ready = true
    this.update()
    document.addEventListener('visibilitychange', () => {
      before = performance.now()
      if (document.hidden) void this.save('auto')
    })
    setInterval(() => {
      if (!document.hidden) void this.save('auto')
    }, 30000)
    const keys = new Set<string>()
    addEventListener('blur', () => keys.clear())
    addEventListener('keydown', (e) => {
      if (e.target instanceof HTMLInputElement || e.ctrlKey || e.altKey || e.metaKey) return
      if (e.code === 'Escape') this.show(null)
      if (
        e.code === 'Space' &&
        !(e.target instanceof HTMLButtonElement && e.target.matches(':focus-visible'))
      ) {
        e.preventDefault()
        if (!e.repeat) this.paused = !this.paused
      }
      if (e.code === 'Equal') camera.scale(1.2)
      if (e.code === 'Minus') camera.scale(1 / 1.2)
      keys.add(e.code)
      this.update()
    })
    addEventListener('keyup', (e) => keys.delete(e.code))
    const frame = (now: number) => {
      const delta = Math.max(0, Math.min(250, now - before))
      before = now
      const held = (s: string, k: string) => Number(keys.has('Arrow' + s) || keys.has('Key' + k))
      if (keys.size)
        camera.pan(
          (held('Left', 'A') - held('Right', 'D')) * 0.5 * delta,
          (held('Up', 'W') - held('Down', 'S')) * 0.5 * delta,
        )
      const elapsed = this.paused ? 0 : delta * this.speed
      acc += elapsed
      while (acc >= STEP) {
        step(this.world)
        acc -= STEP
      }
      if (this.followId) {
        const person = directory(this.world).active.get(this.followId)
        if (!person) this.select({ type: 'person', id: this.followId })
        else if (keys.size) this.followId = 0
        else camera.focus(person)
      }
      this.view.draw(this.world, Math.min(elapsed, delta * 3))
      if (now - uiTime > 160) {
        uiTime = now
        this.update()
      }
      requestAnimationFrame(frame)
    }
    requestAnimationFrame(frame)
  }
}
