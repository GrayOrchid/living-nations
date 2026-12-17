import { plotKey, plotArt, transport } from './economyArt'
import { catalog } from '../sim/economy/catalog'
import { phase } from '../sim/life'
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
import { buildingArt, sails } from './art'
import { resourceArt, residentArt, fieldArt, siteLevel, constructionArt } from './lifeArt'
import { stage } from '../sim/resources'
import { hash, noise } from '../sim/map'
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
  private nature = new Container()
  private resources = new Map<number, Sprite>()
  private falling = new Map<number, { sprite: Sprite; start: number }>()
  private terrainDirty = true
  private lastNature = -1
  private lastGrowth = -1
  private lastCount = -1
  trade = false
  private lines = new Container()
  private roads = new Container()
  private trail = new Container()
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
  private lastFrame = ''
  private lastBounds = ''
  private lastBeat = -1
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
      // Render the pixel art once per CSS pixel, including on high-DPI phones.
      resolution: 1,
      autoDensity: true,
      antialias: false,
      autoStart: false,
    })
    this.app.stage.addChild(this.stage)
    this.stage.addChild(
      this.ground,
      this.trees,
      this.roads,
      this.borders,
      this.effects,
      this.nature,
      this.lines,
      this.trail,
      this.actors,
      this.marker,
      this.hover,
    )
    this.actors.sortableChildren = true
    this.nature.sortableChildren = true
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
        this.lastFrame = ''
      }
      this.worker.onerror = () => {
        this.worker?.terminate()
        this.worker = undefined
        this.busy = false
        if (this.world) replace(this.ground, texture(baseMap(this.world)))
        this.lastFrame = ''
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
    this.terrainDirty = true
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
  private updateNature(w: World) {
    const missedGrowth = Math.floor(w.tick / 30) !== this.lastGrowth
    if (this.lastNature !== w.natureRevision || missedGrowth) {
      this.lastBounds = ''
      this.lastNature = w.natureRevision
      this.lastGrowth = Math.floor(w.tick / 30)
      for (const [i, s] of this.resources)
        if (!w.sources.has(i) || w.sources.get(i)?.kind === 'crop') {
          s.destroy()
          this.resources.delete(i)
        }
      for (const [i, src] of w.sources) {
        if (src.kind === 'crop') continue
        const tree = src.kind === 'tree'
        const level = tree ? stage(src, w.tick) : Math.ceil((src.amount * 3) / src.capacity)
        let s = this.resources.get(i)
        if (!s) {
          const { x, y } = pos(i)
          s = new Sprite()
          s.anchor.set(0.5, 27 / 32)
          s.position.set(
            px(x) + (tree ? Math.round(hash(i, 31, w.seed) * 6) - 3 : 0),
            px(y) + 3 + (tree ? Math.round(hash(i, 32, w.seed) * 6) - 3 : 0),
          )
          s.zIndex = s.y
          this.nature.addChild(s)
          this.resources.set(i, s)
        }
        if (
          tree &&
          !level &&
          src.since >= 0 &&
          w.tick - src.since < 10 &&
          !this.falling.has(i) &&
          s.texture !== Texture.EMPTY
        ) {
          const trunk = new Sprite(s.texture)
          trunk.position.copyFrom(s.position)
          trunk.anchor.copyFrom(s.anchor)
          trunk.zIndex = s.zIndex + 1
          this.nature.addChild(trunk)
          this.falling.set(i, { sprite: trunk, start: src.since })
        }
        const variant = tree
          ? (i % 7) +
            (noise((i % W) / 7, Math.floor(i / W) / 7, w.seed + 61) + hash(i, 8, w.seed) * 0.33 >
            0.85
              ? 7
              : 0)
          : 0
        const key = src.kind + '-' + level + '-' + variant
        s.texture = this.cached(key, () => resourceArt(src.kind, level, variant))
      }
    }
    for (const [id, f] of this.falling) {
      const u = (w.tick - f.start) / 10
      if (u >= 1) {
        f.sprite.destroy()
        this.falling.delete(id)
        continue
      }
      f.sprite.rotation = (id % 2 ? 1 : -1) * u * u * 1.6
      f.sprite.alpha = Math.min(1, (1 - u) * 3)
    }
  }
  private refresh(w: World) {
    if (this.world !== w) {
      this.world = w
      this.repaint(w, true)
      this.actors.removeChildren().forEach((s) => s.destroy())
      this.nature.removeChildren().forEach((s) => s.destroy())
      this.objects.clear()
      this.rotors.clear()
      this.resources.clear()
      this.falling.clear()
      this.lastNature = -1
    }
    this.revision = w.revision
    if (this.terrainDirty || this.lastCount !== w.buildings.length) {
      replace(this.trees, texture(decor(w)))
      replace(this.borders, texture(boundaries(w)))
      this.terrainDirty = false
      this.lastCount = w.buildings.length
    }
    for (const b of w.buildings) {
      if (!this.objects.has(b.id)) {
        const s = new Sprite()
        s.anchor.set(0.5, 34 / 48)
        s.position.set(px(b.x), px(b.y))
        s.zIndex = b.y + 0.4
        this.actors.addChild(s)
        this.objects.set(b.id, s)
      }
      if (!b.site && b.kind === 'mill' && !this.rotors.has(b.id)) {
        const rotor = new Sprite()
        rotor.anchor.set(0.5)
        rotor.position.set(px(b.x), px(b.y) - 15)
        rotor.zIndex = b.y + 0.41
        this.actors.addChild(rotor)
        this.rotors.set(b.id, rotor)
      }
    }
  }
  private buildings(w: World) {
    for (const b of w.buildings) {
      const s = this.objects.get(b.id)!,
        col = w.nations[b.nation].color
      if (b.site) {
        const level = siteLevel(b.site, b.kind)
        s.texture = this.cached('site' + b.kind + col + level, () =>
          constructionArt(b.kind, col, level),
        )
      } else if (b.kind === 'farm') {
        const crop = w.sources.get(cell(b.x, b.y))
        const level = crop ? stage(crop, w.tick) : 0
        const frame = Math.floor(this.animation / 660) % 2
        s.texture = b.plot
          ? this.cached('plot' + plotKey(b.plot, level, frame), () =>
              plotArt(b.plot!, level, frame),
            )
          : this.cached('field' + level, () => fieldArt(level))
      } else {
        s.texture = this.cached(b.kind + col, () => buildingArt(b.kind, col))
        if (b.kind === 'mill') {
          const f = Math.floor(this.animation / 120) % 16
          this.rotors.get(b.id)!.texture = this.cached('rotor' + f, () => sails(f))
        }
      }
    }
  }
  private links(w: World) {
    let r = 0,
      d = 0
    function mark(layer: Container, j: number, i: number, size: number, color: string) {
      let dot = layer.children[j] as Sprite
      if (!dot) {
        dot = new Sprite(Texture.WHITE)
        dot.anchor.set(0.5)
        layer.addChild(dot)
      }
      dot.width = dot.height = size
      dot.tint = color
      dot.visible = true
      dot.position.set(px(i % W), px(Math.floor(i / W)))
    }
    for (const e of w.economy.towns) {
      for (const i of e.roads) if (!water(w.tiles[i])) mark(this.roads, r++, i, T, '#ceaa69')
      if (this.trade)
        for (const l of e.links)
          if (!l.broken) {
            for (const i of l.path) {
              mark(this.lines, d++, i, 7, '#373242')
              mark(this.lines, d++, i, 4, l.sea ? '#7fefff' : '#ffe267')
            }
          }
    }
    while (r < this.roads.children.length) this.roads.children[r++].visible = false
    while (d < this.lines.children.length) this.lines.children[d++].visible = false
  }
  private showRoute(w: World) {
    const person =
      this.selected?.type === 'person'
        ? w.people.find((a) => a.id === this.selected!.id)
        : undefined
    const route = person?.route ?? []
    while (this.trail.children.length < route.length) {
      const dot = new Sprite(Texture.WHITE)
      dot.tint = '#fff29f'
      dot.width = 4
      dot.height = 4
      dot.anchor.set(0.5)
      this.trail.addChild(dot)
    }
    this.trail.children.forEach((s, j) => {
      s.visible = j < route.length
      if (s.visible) {
        const p = pos(route[j])
        s.position.set(px(p.x), px(p.y))
      }
    })
  }
  draw(w: World, elapsed: number) {
    const cam = this.camera,
      scale = cam.size / T
    this.animation += elapsed
    const tm = this.animation
    // A paused scene only needs a new frame after an edit, pointer move or camera change.
    const bounds = [cam.x, cam.y, scale, cam.width, cam.height].join(',')
    const stamp = [
      bounds,
      w.tick,
      w.revision,
      w.people.length,
      this.labels,
      this.trade,
      this.bordersVisible,
      this.editing,
      this.radius,
      this.selected?.type,
      this.selected?.id,
      this.editing && this.hoverPoint ? Math.round(this.hoverPoint.x) : '',
      this.editing && this.hoverPoint ? Math.round(this.hoverPoint.y) : '',
    ].join(',')
    const beat = Math.floor(tm / 36)
    if (this.world === w && stamp === this.lastFrame && beat === this.lastBeat) return
    this.lastBeat = beat
    this.lastFrame = stamp
    if (this.world !== w || this.revision !== w.revision) this.refresh(w)
    this.updateNature(w)
    if (this.lastBounds !== bounds) {
      const x = px(cam.x),
        y = px(cam.y)
      const width = cam.width / (2 * scale) + 32,
        height = cam.height / (2 * scale) + 32
      for (const s of this.resources.values())
        s.visible = Math.abs(s.x - x) < width && Math.abs(s.y - y) < height
      for (const s of this.wave) s.visible = Math.abs(s.x - x) < width && Math.abs(s.y - y) < height
      this.lastBounds = bounds
    }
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
    this.buildings(w)
    this.links(w)
    this.showRoute(w)
    const visible = new Set<number>()
    for (const a of w.people) {
      const q = cam.screen(a)
      if (q.x < -24 || q.x > cam.width + 24 || q.y < -24 || q.y > cam.height + 24) continue
      visible.add(a.id)
      const active =
        a.route.length === 0 &&
        a.task.remaining > 0 &&
        !['idle', 'walk', 'back'].includes(a.task.action)
      const frame = a.route.length || active ? 1 + (Math.floor(tm / 180 + a.id) % 2) : 0
      const col = w.nations[a.nation].color,
        work = active ? a.task.action : undefined,
        cargo = a.load ? a.resource : undefined
      const age = phase(a.age)
      const freight = a.freight
      const mode =
        freight?.ship && water(w.tiles[cell(Math.round(a.x), Math.round(a.y))])
          ? 'ship'
          : freight?.order.type === 'export'
            ? 'trade'
            : freight?.order.horse
              ? 'cart'
              : freight
                ? 'box'
                : ''
      const shade = freight && catalog[freight.lot.k].meal ? '#f4af39' : '#bb9268'
      const key = [col, a.hair, a.skin, age, frame, work, cargo, mode, shade].join('_')
      const t = this.cached(key, () => {
        const body = residentArt(col, a.hair, frame, work, cargo, a.skin, age)
        return mode ? transport(body, mode, shade) : body
      })
      let s = this.objects.get(a.id)
      if (!s) {
        s = new Sprite(t)
        s.anchor.set(0.5, 21 / 28)
        this.objects.set(a.id, s)
        this.actors.addChild(s)
      }
      s.texture = t
      const offset = active && a.task.target === a.task.destination && a.task.lock ? 7 : 0
      s.position.set(px(a.x) - offset, px(a.y) + 4)
      s.zIndex = a.y + 0.6
      s.scale.set([0.49, 0.62, 0.76, 0.88, 0.84][age])
      if (
        a.route.length
          ? pos(a.route.at(-1)!).x < a.x
          : active && a.task.lock && pos(a.task.target).x < a.x
      )
        s.scale.x *= -1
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
      const sprite = this.objects.get(a.id)
      const d = distance({ x: sprite ? sprite.x / T - 0.5 : a.x, y: a.y - 0.15 }, p)
      if (d < best) {
        nearest = { type: 'person', id: a.id }
        best = d
      }
    }
    if (nearest) return nearest
    if (w.sources.has(cell(x, y)) && w.sources.get(cell(x, y))!.kind !== 'crop')
      return { type: 'tile', id: cell(x, y) }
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
