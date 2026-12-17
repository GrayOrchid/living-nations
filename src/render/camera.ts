import { W, H, clamp, type Point } from '../sim/model'
export class Camera {
  x = W / 2
  y = H / 2
  zoom = 1
  width = innerWidth
  height = innerHeight
  get base() {
    return Math.max(12, Math.min(this.width / 82, this.height / 48))
  }
  get size() {
    return this.base * this.zoom
  }
  resize() {
    this.width = innerWidth
    this.height = innerHeight
    this.focus(this)
  }
  focus(p: Point) {
    this.x = clamp(p.x, 0, W - 1)
    this.y = clamp(p.y, 0, H - 1)
  }
  home(center: Point = { x: 55, y: 46 }) {
    const compact = this.width < 700 || this.height <= 560
    this.zoom = compact ? (this.width < this.height ? 1.55 : 1.18) : 1
    this.focus(compact ? center : { x: W / 2, y: H / 2 })
  }
  at(x: number, y: number) {
    return {
      x: this.x + (x - this.width / 2) / this.size,
      y: this.y + (y - this.height / 2) / this.size,
    }
  }
  screen(p: Point) {
    return {
      x: (p.x - this.x) * this.size + this.width / 2,
      y: (p.y - this.y) * this.size + this.height / 2,
    }
  }
  pan(dx: number, dy: number) {
    this.focus({ x: this.x - dx / this.size, y: this.y - dy / this.size })
  }
  scale(factor: number, x = this.width / 2, y = this.height / 2) {
    const before = this.at(x, y)
    this.zoom = clamp(this.zoom * factor, 0.48, 4)
    const after = this.at(x, y)
    this.focus({ x: this.x + before.x - after.x, y: this.y + before.y - after.y })
  }
  bind(
    canvas: HTMLCanvasElement,
    click: (p: Point) => void,
    hover: (p: Point | null) => void,
    stopFollowing: () => void,
  ) {
    const fingers = new Map<number, Point>()
    let origin: Point | null = null
    canvas.oncontextmenu = (e) => e.preventDefault()
    // Pointerup opens the inspector. Don't let a compatibility click hit its new buttons.
    canvas.addEventListener('touchend', (e) => e.preventDefault(), { passive: false })
    canvas.onwheel = (e) => {
      e.preventDefault()
      this.scale(Math.exp(-e.deltaY * 0.0015), e.clientX, e.clientY)
    }
    canvas.onpointerdown = (e) => {
      canvas.setPointerCapture(e.pointerId)
      const p = { x: e.clientX, y: e.clientY }
      fingers.set(e.pointerId, p)
      origin = fingers.size === 1 && e.button === 0 ? p : null
      canvas.style.cursor = 'grabbing'
    }
    canvas.onpointermove = (e) => {
      const x = e.clientX,
        y = e.clientY
      const old = fingers.get(e.pointerId)
      if (!old) {
        hover(this.at(x, y))
        return
      }
      if (origin && Math.hypot(x - origin.x, y - origin.y) < 5) return
      origin = null
      hover(null)
      const other = [...fingers.entries()].find(([id]) => id !== e.pointerId)?.[1]
      if (other) {
        const l = Math.hypot(old.x - other.x, old.y - other.y)
        if (l > 1)
          this.scale(
            Math.hypot(x - other.x, y - other.y) / l,
            (other.x + old.x) / 2,
            (other.y + old.y) / 2,
          )
        this.pan((x - old.x) / 2, (y - old.y) / 2)
      } else {
        stopFollowing()
        this.pan(x - old.x, y - old.y)
      }
      fingers.set(e.pointerId, { x, y })
    }
    canvas.onpointerup = (e) => {
      if (origin) click(this.at(e.clientX, e.clientY))
      origin = null
      fingers.delete(e.pointerId)
      canvas.style.cursor = ''
    }
    canvas.onpointercancel = (e) => {
      origin = null
      fingers.delete(e.pointerId)
      canvas.style.cursor = ''
    }
    canvas.onpointerleave = () => hover(null)
  }
}
