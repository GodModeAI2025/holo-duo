import { clamp } from './config.js'

// Direct manipulation. No inertia on head motion and no forced animation.
export function gestures(stage, actions) {
  const surface = stage.root,
    points = new Map()
  let start = null,
    lastTap = null,
    gesture = null
  const delta = () => {
    const [one, two] = points.values()
    return two ? Math.max(1, Math.hypot(one.x - two.x, one.y - two.y)) : 0
  }
  const move = (dx, dy, from) => {
    const view = stage.view
    const speed = 0.34 / Math.max(170, Math.min(view.w, view.h))
    actions.move([clamp(from[0] - dx * speed, -0.22, 0.22), clamp(from[1] + dy * speed, -0.2, 0.2), from[2]])
  }
  surface.addEventListener('pointerdown', (e) => {
    if (e.button !== 0 || points.size > 1) return
    surface.setPointerCapture(e.pointerId)
    const pos = { x: e.clientX, y: e.clientY }
    points.set(e.pointerId, pos)
    if (points.size === 1) {
      start = { ...pos, from: actions.startPose(), tap: true, yaw: stage.c.yaw }
    } else {
      start.tap = false
      gesture = { span: delta(), size: stage.c.size }
    }
  })
  surface.addEventListener('pointermove', (e) => {
    if (!points.has(e.pointerId) || !start) return
    const pt = points.get(e.pointerId)
    pt.x = e.clientX
    pt.y = e.clientY
    if (gesture) {
      if (points.size === 2) actions.size((gesture.size * delta()) / gesture.span)
      return
    }
    const dx = e.clientX - start.x,
      dy = e.clientY - start.y
    if (Math.hypot(dx, dy) > 3) start.tap = false
    if (!start.tap) {
      if (e.shiftKey && stage.model.kind !== 'ball') actions.yaw(start.yaw + dx * 0.7)
      else move(dx, dy, start.from)
    }
  })
  const release = (e) => {
    if (!points.has(e.pointerId)) return
    if (e.type === 'pointerup' && start?.tap) {
      const now = performance.now()
      if (lastTap && now - lastTap.t < 340 && Math.hypot(e.clientX - lastTap.x, e.clientY - lastTap.y) < 25) {
        lastTap = null
        actions.reset()
      } else {
        lastTap = { t: now, x: e.clientX, y: e.clientY }
        actions.tap()
      }
    }
    points.delete(e.pointerId)
    if (!points.size) {
      gesture = null
      start = null
    } else {
      const [rest] = points.values()
      gesture = null
      start = { ...rest, tap: false, from: actions.startPose(), yaw: stage.c.yaw }
    }
  }
  for (const evt of ['pointerup', 'pointercancel', 'lostpointercapture'])
    surface.addEventListener(evt, release)
  surface.addEventListener(
    'wheel',
    (e) => {
      if (e.ctrlKey || e.metaKey || !e.deltaY) return
      e.preventDefault()
      const pixels = e.deltaY * (e.deltaMode === 1 ? 16 : e.deltaMode === 2 ? 200 : 1)
      actions.size(stage.c.size - clamp(pixels * 0.00085, -0.07, 0.07))
    },
    { passive: false }
  )
  const keys = { ArrowUp: [0, -22], ArrowDown: [0, 22], ArrowLeft: [-22, 0], ArrowRight: [22, 0] }
  surface.addEventListener('keydown', (e) => {
    if (e.metaKey || e.ctrlKey || e.altKey) return
    if (keys[e.key]) move(...keys[e.key], actions.startPose())
    else if (e.key === 'Home' || e.key === '0') actions.reset()
    else if (['+', '=', '-', '_'].includes(e.key))
      actions.size(stage.c.size + ('-_'.includes(e.key) ? -0.03 : 0.03))
    else return
    e.preventDefault()
  })
  const grip = document.getElementById('handle')
  let drag = null
  grip.addEventListener('pointerdown', (e) => {
    if (e.button !== 0) return
    grip.setPointerCapture(e.pointerId)
    drag = { id: e.pointerId, x: e.clientX, y: e.clientY, split: stage.c.split, moved: false }
  })
  grip.addEventListener('pointermove', (e) => {
    if (!drag || drag.id !== e.pointerId) return
    const v = stage.view
    const n = v.book ? e.clientX - drag.x : e.clientY - drag.y
    if (Math.abs(n) > 2 || drag.moved) {
      drag.moved = true
      actions.split(drag.split + n / (v.book ? v.w : v.h))
    }
  })
  grip.addEventListener('keydown', (e) => {
    if (keys[e.key]) {
      e.preventDefault()
      actions.split(stage.c.split + keys[e.key].reduce((a, b) => a + b) / 2200)
    }
  })
  grip.addEventListener('click', (e) => {
    if (!e.detail || !drag?.moved) actions.adjust()
  })
  for (const key of ['pointercancel', 'pointerup'])
    grip.addEventListener(key, () => {
      if (drag) drag.id = null
    })
}
