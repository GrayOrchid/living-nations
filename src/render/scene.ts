import { Application, Container, Sprite, Texture, TextureSource } from 'pixi.js'
import {
  type World,
  type Selection,
  type Point,
  cell,
  inside,
  pos,
  distance,
  W,
  H,
  water,
} from '../sim/model'
import { baseMap, decor, boundaries, T, px, type raster } from './terrain'
import { buildingArt, sails, villager } from './art'
import { box, surface, rng } from './pixel'
import { Camera } from './camera'

function texture(source: HTMLCanvasElement) {
  const t = Texture.from(source, true)
  t.source.scaleMode = 'nearest'
  return t
}
function cursor() {
  const c = surface(22, 22)
  for (let j = 0; j < 4; j++) {
    box(c, '#22253b', 0, 0, 9, 4)
    box(c, '#22253b', 0, 0, 4, 9)
    box(c, '#fff6bf', 1, 1, 7, 2)
    box(c, '#fff6bf', 1, 1, 2, 7)
    c.translate(22, 0)
    c.rotate(Math.PI / 2)
  }
  return c.canvas
}
function replace(s: Sprite, t: Texture) {
  if (s.texture !== Texture.EMPTY) s.texture.destroy(true)
  s.texture = t
}
export class Scene {
  app = new Application()
  camera = new Camera()
  private stage = new Container()
  private ground = new Sprite()
  private worker?: Worker
  private requestId = 0
  private busy = false
  private trees = new Sprite()
  private borders = new Sprite()
  private actors = new Container()
  private rotors = new Map<number, Sprite>()
  private objects = new Map<number, Sprite>()
  private art = new Map<string, Texture>()
  private effects = new Container()
  private marker = new Sprite()
  private hover = new Sprite()
  private wave: Sprite[] = []
  private revision = -1
  private world?: World
  private animation = 0
  hoverPoint: Point | null = null
  bordersVisible = false
  labels = true
  editing = false
  radius = 0
  selected: Selection | null = null
  private cached(key: string, fn: () => HTMLCanvasElement) {
    if (!this.art.has(key)) this.art.set(key, texture(fn()))
    return this.art.get(key)!
  }
  async start(canvas: HTMLCanvasElement) {
    TextureSource.defaultOptions.scaleMode = 'nearest'
    await this.app.init({
      canvas,
      preference: ['webgl', 'canvas'],
      background: '#1768ac',
      width: innerWidth,
      height: innerHeight,
      resolution: Math.min(devicePixelRatio, 2),
      autoDensity: true,
      antialias: false,
      autoStart: false,
    })
    this.app.stage.addChild(this.stage)
    this.stage.addChild(
      this.ground,
      this.trees,
      this.borders,
      this.effects,
      this.actors,
      this.marker,
      this.hover,
    )
    this.actors.sortableChildren = true
    this.marker.texture = this.hover.texture = texture(cursor())
    this.marker.anchor.set(0.5)
    this.hover.anchor.set(0.5)
    this.hover.alpha = 0.78
    if (typeof Worker !== 'undefined') {
      this.worker = new Worker(new URL('./terrain.worker.ts', import.meta.url), { type: 'module' })
      this.worker.onmessage = ({
        data,
      }: {
        data: { id: number; map: ReturnType<typeof raster> }
      }) => {
        this.busy = false
        if (!this.world) return
        if (data.id !== this.requestId) {
          this.sendTerrain(this.world)
          return
        }
        replace(this.ground, texture(baseMap(this.world, data.map)))
      }
      this.worker.onerror = () => {
        this.worker?.terminate()
        this.worker = undefined
        this.busy = false
        if (this.world) replace(this.ground, texture(baseMap(this.world)))
      }
    }
    this.camera.home()
    addEventListener('resize', () => {
      this.camera.resize()
      this.app.renderer.resize(innerWidth, innerHeight)
    })
  }
  private sendTerrain(w: World) {
    if (this.busy || !this.worker) return
    this.busy = true
    this.worker.postMessage({ id: this.requestId, tiles: w.tiles, seed: w.seed })
  }
  repaint(w: World, initial = false) {
    this.requestId++
    if (initial || !this.worker) replace(this.ground, texture(baseMap(w)))
    else this.sendTerrain(w)
    this.effects.removeChildren().forEach((s) => s.destroy())
    this.wave = []
    const r = rng(w.seed)
    for (let i = 0; i < 1400; i++) {
      const x = r() * W,
        y = r() * H
      if (!water(w.tiles[cell(Math.floor(x), Math.floor(y))])) continue
      const s = new Sprite(Texture.WHITE)
      s.tint = '#dbffff'
      s.width = 2 + r() * 5
      s.height = 1
      s.x = x * T
      s.y = y * T
      this.effects.addChild(s)
      this.wave.push(s)
    }
  }
  private refresh(w: World) {
    if (this.world !== w) {
      this.world = w
      this.repaint(w, true)
      this.actors.removeChildren().forEach((s) => s.destroy())
      this.objects.clear()
      this.rotors.clear()
    }
    this.revision = w.revision
    replace(this.trees, texture(decor(w)))
    replace(this.borders, texture(boundaries(w)))
    for (const b of w.buildings) {
      if (this.objects.has(b.id)) continue
      const col = w.nations[b.nation].color
      const s = new Sprite(this.cached(b.kind + col, () => buildingArt(b.kind, col)))
      s.anchor.set(0.5, 34 / 48)
      s.position.set(px(b.x), px(b.y))
      s.zIndex = b.y + 0.4
      this.actors.addChild(s)
      this.objects.set(b.id, s)
      if (b.kind === 'mill') {
        const rotor = new Sprite()
        rotor.anchor.set(0.5)
        rotor.position.set(s.x, s.y - 15)
        rotor.zIndex = s.zIndex + 0.01
        this.actors.addChild(rotor)
        this.rotors.set(b.id, rotor)
      }
    }
  }
  draw(w: World, elapsed: number) {
    if (this.world !== w || this.revision !== w.revision) this.refresh(w)
    this.animation += elapsed
    const tm = this.animation
    const cam = this.camera,
      scale = cam.size / T
    this.stage.scale.set(scale)
    this.stage.position.set(
      Math.round(cam.width / 2 - (cam.x + 0.5) * cam.size),
      Math.round(cam.height / 2 - (cam.y + 0.5) * cam.size),
    )
    this.borders.visible = this.bordersVisible || this.editing
    for (let j = 0; j < this.wave.length; j++) {
      const a = this.wave[j]
      a.alpha = Math.max(0, Math.sin(j * 23 + tm * 0.002)) * 0.75
    }
    for (const b of w.buildings)
      if (b.kind === 'mill') {
        const f = Math.floor(tm / 120) % 16
        this.rotors.get(b.id)!.texture = this.cached('rotor' + f, () => sails(f))
      }
    const visible = new Set<number>()
    for (const a of w.people) {
      const q = cam.screen(a)
      if (q.x < -24 || q.x > cam.width + 24 || q.y < -24 || q.y > cam.height + 24) continue
      visible.add(a.id)
      const frame = a.route.length ? 1 + (Math.floor(tm / 160 + a.id) % 2) : 0
      const col = w.nations[a.nation].color
      const t = this.cached(col + '_' + (a.id % 4) + '_' + frame, () => villager(col, a.id, frame))
      let s = this.objects.get(a.id)
      if (!s) {
        s = new Sprite(t)
        s.anchor.set(0.5, 0.8)
        this.objects.set(a.id, s)
        this.actors.addChild(s)
      }
      s.texture = t
      s.position.set(px(a.x), px(a.y) + 4)
      s.zIndex = a.y + 0.6
      s.scale.set(a.job === 4 ? 0.72 : 0.88)
      if (a.route.length && pos(a.route.at(-1)!).x < a.x) s.scale.x *= -1
    }
    if (this.objects.size !== visible.size + w.buildings.length) {
      for (const b of w.buildings) visible.add(b.id)
      for (const [id, s] of this.objects)
        if (!visible.has(id)) {
          s.destroy()
          this.objects.delete(id)
        }
    }
    const sel = this.selected
    this.marker.visible = false
    if (sel) {
      const a =
        sel.type === 'tile'
          ? pos(sel.id)
          : sel.type === 'nation'
            ? w.nations[sel.id]
            : this.objects.get(sel.id)
      if (a) {
        this.marker.visible = true
        const base = a instanceof Sprite
        this.marker.position.set(
          base ? a.x : px(a.x),
          (base ? a.y : px(a.y)) - (sel.type === 'tile' ? 0 : 5),
        )
        this.marker.scale.set(
          sel.type === 'building' || sel.type === 'nation' ? 1.65 : sel.type === 'tile' ? 0.76 : 1,
        )
      }
    }
    this.hover.visible = this.editing && !!this.hoverPoint
    if (this.hoverPoint) {
      this.hover.position.set(px(Math.round(this.hoverPoint.x)), px(Math.round(this.hoverPoint.y)))
      this.hover.scale.set((T * (1 + 2 * this.radius)) / 22)
    }
    for (const n of w.nations) {
      const el = document.getElementById('tag' + n.id)
      if (!el) continue
      const p = cam.screen(n)
      const y = p.y - cam.size * 5.2
      const show =
        this.labels &&
        !this.editing &&
        p.x > -80 &&
        p.x < cam.width + 80 &&
        y > 0 &&
        y < cam.height + 60
      el.style.visibility = show ? 'visible' : 'hidden'
      if (show)
        el.style.transform =
          'translate(' + Math.round(p.x) + 'px,' + Math.round(y) + 'px) translate(-50%,-100%)'
    }
    this.app.render()
  }
  pick(w: World, p: Point): Selection | null {
    const x = Math.round(p.x),
      y = Math.round(p.y)
    if (!inside(x, y)) return null
    let nearest: Selection | null = null,
      best = Math.max(0.56, 8 / this.camera.size)
    for (const a of w.people) {
      const d = distance({ x: a.x, y: a.y - 0.15 }, p)
      if (d < best) {
        nearest = { type: 'person', id: a.id }
        best = d
      }
    }
    if (nearest) return nearest
    best = 1.35
    for (const b of w.buildings) {
      const d = distance({ x: b.x, y: b.y - 0.51 }, p)
      if (d < best) {
        nearest = { type: 'building', id: b.id }
        best = d
      }
    }
    return nearest ?? { type: 'tile', id: cell(x, y) }
  }
}
