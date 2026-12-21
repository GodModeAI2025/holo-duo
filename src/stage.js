import {
  DirectionalLight,
  HemisphereLight,
  Scene,
  WebGLRenderer,
  Quaternion,
  PMREMGenerator,
  Color,
} from 'three'
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js'
import {
  applyView,
  geometry,
  nominalDistance,
  project,
  rad,
  readScreen,
  vec,
  viewport,
} from './projection.js'
import { room } from './room.js'
import { Software } from './software.js'
import { clamp } from './config.js'

export const neutral = () => [0, 0, nominalDistance]

export function lighting(renderer, scene) {
  const sun = new DirectionalLight(0xfff3e7, 2.13)
  sun.position.set(-3, 6, 2.4)
  const rim = new DirectionalLight(0xdce9ff, 1.3)
  rim.position.set(4, 2, -3)
  scene.add(sun, rim, new HemisphereLight(0xfffaf5, 0xe1e0f0, 0.65))
  if (!renderer) return
  const environment = new RoomEnvironment()
  const pmrem = new PMREMGenerator(renderer)
  const target = pmrem.fromScene(environment, 0.03)
  scene.environment = target.texture
  scene.environmentIntensity = 0.73
  environment.dispose()
  pmrem.dispose()
  return target
}

export class Stage {
  constructor(root, config, events) {
    this.root = root
    this.c = config
    this.events = events
    this.glCanvas = root.querySelector('#display')
    this.background = root.querySelector('#room')
    this.flat = root.querySelector('#software')
    this.ctx = this.background.getContext('2d')
    this.scene = new Scene()
    this.goal = config.eye?.slice() || neutral()
    this.current = this.goal.slice()
    this.motion = matchMedia('(prefers-reduced-motion: reduce)')
    this.scheme = matchMedia('(prefers-color-scheme: dark)')
    this.request = 0
    this.last = 0
    this.frames = 0
    this.fps = 0
    this.logTime = 0
    this.compact = config.bare
    this.yaw = new Quaternion()
    this.yAxis = vec(0, 1, 0)
    this.software = new Software(this.flat)
    this.active = true
    this.glCanvas.addEventListener('webglcontextlost', (event) => {
      event.preventDefault()
      // Three installs a fresh set of GL caches at restoration. Detach the
      // previous listeners while their lost context still owns the handles.
      this.model?.releaseGPU()
      this.environment?.dispose()
      this.environment = this.scene.environment = null
      this.useSoftware('Grafikkontext unterbrochen. Die vereinfachte 3D-Ansicht bleibt aktiv.')
    })
    this.glCanvas.addEventListener('webglcontextrestored', () => {
      // Restore into a fresh scene environment after Three has reset its internals.
      requestAnimationFrame(() => {
        if (!this.gl || this.gl.getContext().isContextLost()) return
        this.scene.clear()
        if (this.model) this.scene.add(this.model.pivot)
        try {
          this.environment = lighting(this.gl, this.scene)
          this.useGL = true
          this.resize()
          this.events.status('WebGL 2 ist wieder verfügbar.')
        } catch {
          this.useSoftware('Vereinfachte Darstellung nach Grafikfehler.')
        }
      })
    })
    try {
      const opts = { antialias: true, alpha: true, powerPreference: 'low-power', preserveDrawingBuffer: true }
      const context = this.glCanvas.getContext('webgl2', opts)
      if (!context) throw new Error('WebGL 2 fehlt')
      this.gl = new WebGLRenderer({ ...opts, context, canvas: this.glCanvas })
      this.gl.autoClear = false
      this.gl.setClearColor(new Color(0), 0)
      this.environment = lighting(this.gl, this.scene)
      this.useGL = true
    } catch {
      this.useGL = false
    }
    this.scheme.addEventListener?.('change', () => this.redraw())
    this.observer = new ResizeObserver(() => this.resize())
    this.observer.observe(root)
    this.bottomControls = ['camCard', 'dock'].map((id) => document.getElementById(id))
    for (const item of this.bottomControls) this.observer.observe(item)
    this.onResize = () => this.resize()
    for (const [object, event] of [
      [window, 'resize'],
      [window.visualViewport, 'resize'],
      [window.viewport, 'segmentschange'],
      [navigator.devicePosture, 'change'],
      [screen.orientation, 'change'],
    ])
      object?.addEventListener?.(event, this.onResize)
    document.addEventListener('visibilitychange', () => {
      if (!document.hidden) {
        this.last = this.logTime = 0
        this.resize()
      } else {
        cancelAnimationFrame(this.request)
        this.request = 0
      }
    })
  }
  useSoftware(message) {
    if (!this.useGL) return
    this.useGL = false
    this.resize()
    this.events.status(
      this.model?.needsGL ? 'Grafik unterbrochen. Das komplexe Modell benötigt WebGL 2.' : message
    )
  }
  setModel(model) {
    const old = this.model
    this.model = model
    this.scene.add(model.pivot)
    old?.dispose()
    this.resize()
  }
  resize() {
    if (!this.model) return
    // The editor has a smaller preview. Always measure the physical screen at
    // full size, so opening the controls cannot overwrite a hinge or calibration.
    const editing = document.body.classList.contains('editing')
    this.fullWidth = document.body.clientWidth
    const fullHeight = document.body.clientHeight
    const hardware = (this.hardware = readScreen(this.fullWidth, fullHeight))
    this.events.panels(hardware)
    const w = Math.round(this.root.clientWidth),
      h = Math.round(this.root.clientHeight)
    if (!w || !h) return
    let screen = hardware
    if (editing && hardware.pair) {
      const pair = hardware.pair
      const scale = pair.book ? w / this.fullWidth : h / fullHeight
      screen = {
        ...hardware,
        pair: { ...pair, start: Math.round(pair.start * scale), end: Math.round(pair.end * scale) },
      }
    }
    let bottomClearance = 0
    if (!this.compact && !editing && this.c.mode === 'fenster') {
      for (const item of this.bottomControls) {
        const r = item.getBoundingClientRect()
        const radius = Math.min(w, h) * Math.min(0.47, 0.55 * this.c.size)
        if (r.width && r.left < w * 0.5 + radius && r.right > w * 0.5 - radius)
          bottomClearance = Math.max(bottomClearance, h - r.top + 16)
      }
    }
    this.view = geometry({
      width: w,
      height: h,
      config: this.c,
      screen,
      ratio: this.model.ratio,
      compact: this.compact || editing,
      bottomClearance,
    })
    if (screen !== hardware)
      this.view.split =
        ((hardware.pair.end + hardware.pair.start) * 0.5) / (hardware.pair.book ? this.fullWidth : fullHeight)
    const dpr = window.devicePixelRatio || 1
    const scale = Math.min(
      dpr,
      this.useGL ? 2.5 : 1.75,
      Math.sqrt((this.useGL ? 5500000 : 1800000) / (w * h)),
      4096 / w,
      4096 / h
    )
    const W = Math.round(w * scale),
      H = Math.round(h * scale)
    if (this.background.width !== W || this.background.height !== H) {
      this.background.width = W
      this.background.height = H
    }
    if (this.useGL && (this.glCanvas.width !== W || this.glCanvas.height !== H)) this.gl.setSize(W, H, false)
    if (!this.useGL && (this.flat.width !== W || this.flat.height !== H)) {
      this.flat.width = W
      this.flat.height = H
    }
    this.glCanvas.hidden = !this.useGL
    this.flat.hidden = this.useGL
    this.ctx.setTransform(W / w, 0, 0, H / h, 0, 0)
    this.model.pivot.position.copy(this.view.center)
    this.model.pivot.scale.setScalar(this.view.diameter)
    this.setYaw(this.c.yaw)
    this.events.layout(this.view, screen)
    this.redraw()
  }
  setYaw(angle) {
    this.yaw.setFromAxisAngle(this.yAxis, rad(angle))
    this.model.pivot.quaternion.copy(this.view.modelRotation).multiply(this.yaw)
    this.redraw()
  }
  move(pose, instant = false) {
    if (!pose || !pose.every(Number.isFinite)) return
    this.goal = pose.slice()
    if (instant || this.motion.matches) this.current = this.goal.slice()
    this.redraw()
  }
  reset(instant = false) {
    this.move(neutral(), instant)
  }
  measure(on) {
    this.measuring = on
    this.logTime = 0
    this.frames = 0
    if (on) {
      this.fps = 0
      this.redraw()
    }
  }
  redraw() {
    if (!this.request && this.active && !document.hidden)
      this.request = requestAnimationFrame((t) => this.draw(t))
  }
  draw(now = performance.now()) {
    this.request = 0
    if (!this.view || !this.active) return
    if (!this.logTime) {
      this.logTime = now
      this.frames = 0
    }
    const dt = this.last ? clamp(now - this.last, 1, 50) : 20
    this.last = now
    const damping = this.motion.matches ? 1 : 1 - Math.exp(-dt / 45)
    let changed = false
    for (let i = 0; i < 3; i++) {
      const delta = this.goal[i] - this.current[i]
      if (Math.abs(delta) > 0.00008) {
        this.current[i] += delta * damping
        changed = true
      } else this.current[i] = this.goal[i]
    }
    const v = this.view
    applyView(v, this.current)
    room(this.ctx, v, this.c, this.model, this.scheme.matches)
    if (this.useGL) {
      const gl = this.gl
      try {
        gl.setScissorTest(false)
        gl.setViewport(0, 0, this.glCanvas.width, this.glCanvas.height)
        gl.clear()
        gl.setScissorTest(true)
        for (const panel of v.panels) {
          const rect = viewport(panel.rect, v, this.glCanvas)
          gl.setViewport(...rect)
          gl.setScissor(...rect)
          gl.render(this.scene, panel.camera)
        }
        gl.setScissorTest(false)
      } catch {
        this.useSoftware('WebGL konnte die Szene nicht zeichnen. Die vereinfachte Ansicht ist aktiv.')
      }
    }
    if (!this.useGL) this.software.draw(this.model, v)
    this.frames++
    if (now - this.logTime >= 650) {
      this.fps = Math.round((1000 * (this.frames - 1)) / (now - this.logTime))
      this.logTime = now
      this.frames = 1
    }
    this.drawCount = (this.drawCount || 0) + 1
    if (changed || this.measuring) this.redraw()
  }
  screenshot() {
    const out = document.createElement('canvas')
    out.width = this.background.width
    out.height = this.background.height
    const ctx = out.getContext('2d')
    ctx.drawImage(this.background, 0, 0)
    ctx.drawImage(this.useGL ? this.glCanvas : this.flat, 0, 0)
    return out
  }
  summary() {
    const v = this.view
    return {
      mode: v.mode,
      fold: this.c.fold,
      book: v.book,
      ratio: v.split,
      model: this.model.kind,
      diameter: v.diameter,
      frames: this.drawCount || 0,
      renderer: this.useGL
        ? 'WebGL 2'
        : this.software.partial
          ? 'CPU · vereinfacht, Ausschnitt'
          : 'CPU · vereinfacht',
      panels: v.panels.map((p) => ({
        rect: { ...p.rect },
        center: v.eye ? project(p, v.center).slice(0, 2) : null,
      })),
    }
  }
}
