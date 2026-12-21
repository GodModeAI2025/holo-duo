import { Matrix4, PerspectiveCamera, Quaternion, Vector3 } from 'three'
import { clamp } from './config.js'

export const vec = (x = 0, y = 0, z = 0) => new Vector3(x, y, z)
const X = vec(1, 0, 0),
  Y = vec(0, 1, 0),
  Z = vec(0, 0, 1)
export const rad = (angle) => (angle * Math.PI) / 180
export const nominalDistance = 0.42

// Only accept a pair that spans the viewer. Some UAs also return one single,
// full-size segment when a device is flat. Insets aren't a hinge.
export function splitScreen(w, h, list = []) {
  if (list?.length !== 2) return null
  const boxes = Array.from(list, (s) => ({ x: s.left ?? s.x, y: s.top ?? s.y, w: s.width, h: s.height }))
  for (const a of boxes)
    if (Object.values(a).some((n) => !Number.isFinite(n)) || a.w <= 0 || a.h <= 0) return null
  for (const book of [false, true]) {
    const [main, cross, extent, span, length, total] = book
      ? ['x', 'y', 'w', 'h', w, h]
      : ['y', 'x', 'h', 'w', h, w]
    const [a, b] = boxes.slice().sort((i, j) => i[main] - j[main])
    if (boxes.some((s) => Math.abs(s[cross]) > 3 || Math.abs(s[span] - total) > 3)) continue
    if (Math.abs(a[main]) > 3 || Math.abs(b[main] + b[extent] - length) > 3) continue
    const end = Math.round(a[main] + a[extent]),
      start = Math.round(b[main])
    if (end < length * 0.15 || start > length * 0.85 || start < end || start - end > length * 0.2) continue
    return { book, end, start }
  }
  return null
}

export function readScreen(w, h) {
  let pair = null,
    source = 'manuell'
  try {
    pair = splitScreen(w, h, window.viewport?.segments ?? window.visualViewport?.segments)
    if (pair) source = 'Viewport Segments'
  } catch {
    /* WebViews may disallow viewport access. */
  }
  if (!pair) {
    const probe = document.getElementById('segments')
    if (probe) {
      const style = getComputedStyle(probe)
      const [x, y, ex, ey] = [style.left, style.top, style.width, style.height].map(parseFloat)
      if (y > 0 && ey > 0)
        pair = splitScreen(w, h, [
          { x: 0, y: 0, width: w, height: ey },
          { x: 0, y, width: w, height: h - y },
        ])
      if (!pair && x > 0 && ex > 0)
        pair = splitScreen(w, h, [
          { x: 0, y: 0, width: ex, height: h },
          { x, y: 0, width: w - x, height: h },
        ])
      if (pair) source = 'CSS-Segmente'
    }
  }
  const posture =
    navigator.devicePosture?.type || (matchMedia('(device-posture: folded)').matches ? 'folded' : 'unbekannt')
  return { pair, posture, source }
}

function panel(rect, origin, right, up, pixel, book = false) {
  if (book) {
    // Rotate the basis at the seam, keeping controls and the GL viewport upright.
    origin = origin.clone().addScaledVector(up, rect.w * pixel)
    const upright = right
    right = up.clone().negate()
    up = upright
  }
  const camera = new PerspectiveCamera()
  camera.matrixAutoUpdate = false
  camera.matrixWorldAutoUpdate = false
  return { rect, origin, right, up, normal: vec().crossVectors(right, up), pixel, camera }
}

// The physical panel is the window into the scene, not the near clipping plane.
// Both frusta originate at exactly the same head position. A point on a shared
// edge therefore selects the same ray for the wall as for the table.
export function offAxis(p, eye) {
  const { camera: cam, origin, right, up, normal, pixel, rect } = p
  const toEye = eye.clone().sub(origin),
    distance = normal.dot(toEye)
  if (!(distance > 0.001)) throw new Error('Blickpunkt hinter der Bildfläche')
  const near = 0.0008,
    far = 64,
    k = near / distance
  const left = -toEye.dot(right) * k,
    bottom = -toEye.dot(up) * k
  cam.near = near
  cam.far = far
  cam.matrixWorld.makeBasis(right, up, normal).setPosition(eye)
  cam.matrix.copy(cam.matrixWorld)
  cam.matrixWorld.decompose(cam.position, cam.quaternion, cam.scale)
  cam.matrixWorldInverse.copy(cam.matrixWorld).invert()
  cam.projectionMatrix.makePerspective(
    left,
    left + rect.w * pixel * k,
    bottom + rect.h * pixel * k,
    bottom,
    near,
    far
  )
  cam.projectionMatrixInverse.copy(cam.projectionMatrix).invert()
  return cam
}

export function project(p, point) {
  const { camera, rect: r } = p,
    a = point.clone().project(camera)
  return [r.x + (a.x + 1) * r.w * 0.5, r.y + (1 - a.y) * r.h * 0.5, a.z]
}

export function geometry({
  width,
  height,
  config: c,
  screen = {},
  ratio = 1,
  compact = false,
  bottomClearance = 0,
}) {
  const w = Math.max(2, width),
    h = Math.max(2, height)
  const { pair, posture } = screen
  const mode =
    c.mode === 'auto'
      ? (pair && posture !== 'continuous') || posture === 'folded'
        ? 'duo'
        : 'vorschau'
      : c.mode
  const dual = mode === 'duo',
    preview = mode === 'vorschau'
  const book = dual && (pair?.book ?? c.axis === 'hoch')
  const pixel = (c.pixel || (dual ? 0.166 : 0.19)) * 0.001
  const cross = book ? h : w,
    length = book ? w : h
  const end = pair?.end ?? Math.round(c.split * length),
    start = pair?.start ?? end
  const gap = (start - end) * pixel * 0.5,
    hinge = (end + start) / 2
  const theta = rad(c.fold),
    half = theta / 2
  const W = w * pixel,
    H = h * pixel,
    small = Math.min(W, H)
  const panels = []
  const modelRotation = new Quaternion()
  let center,
    diameter,
    eyeBase = vec(),
    forward,
    up,
    right = X,
    step,
    foot,
    wall
  const cameraOffset = vec()
  if (dual) {
    const across = cross * pixel
    const a = vec(0, Math.sin(theta), Math.cos(theta)),
      pad = Math.min(end, length - start) * pixel
    const top = book ? { x: 0, y: 0, w: end, h } : { x: 0, y: 0, w, h: end }
    const bottom = book ? { x: start, y: 0, w: w - start, h } : { x: 0, y: start, w, h: h - start }
    panels.push(
      panel(top, vec(-across / 2).addScaledVector(a, gap), X, a, pixel, book),
      panel(bottom, vec(-across / 2, 0, (length - start) * pixel + gap), X, vec(0, 0, -1), pixel, book)
    )
    forward = vec(0, Math.sin(half), Math.cos(half))
    const rise = vec(0, Math.cos(half), -Math.sin(half))
    up = book ? X : rise
    if (book) {
      right = rise.clone().negate()
      modelRotation.setFromRotationMatrix(new Matrix4().makeBasis(right, up, forward))
    }
    // Fit a sphere between both planes on the angle bisector. Its centre
    // projects exactly to the fold for the nominal view, including at 180°.
    const factor = Math.sin(half)
    const span = Math.min(across * 0.91, (pad + gap) * 1.84 * factor)
    const wanted = c.size * span
    diameter = wanted / (1 + wanted / (2 * nominalDistance * factor))
    const radius = diameter * 0.5
    center = forward.clone().multiplyScalar(radius / factor)
    if (!book && ratio < 1) center.y = radius * ratio
    step = Math.max(0.002, Math.min(across / 8, (length * pixel) / 12))
    foot = 0
    wall = 0
    cameraOffset.copy(a).multiplyScalar(end * pixel + gap)
  } else {
    const pitch = preview ? rad(28 + (110 - c.fold) * 0.22) : 0
    forward = vec(0, Math.sin(pitch), Math.cos(pitch))
    up = vec(0, Math.cos(pitch), -Math.sin(pitch))
    const depth = preview ? small * 0.45 : small * 0.52
    eyeBase.copy(forward).multiplyScalar(depth)
    const rim = Math.max(0.12, 0.48 - (!compact && w < 680 ? Math.min(0.22, 78 / h) : 0.016))
    const sizeFactor = Math.min(W * 0.91, H * rim * 2)
    diameter = (sizeFactor * c.size * (nominalDistance + depth)) / nominalDistance
    center = vec()
    foot = -diameter * 0.5 * ratio
    if (preview) {
      wall = -Math.max(diameter * 0.61, (diameter * 0.52) / Math.tan(half), small * 0.23)
    } else {
      // The window has a fixed room. Changing scale keeps the model grounded.
      const roomFloor = Math.max(0.08 * H, 0.5 * H - bottomClearance * pixel)
      foot = -Math.min(roomFloor, 0.6 * W)
      // At high magnification let the floor go down instead of clipping the top.
      const ceiling = (0.47 * H * (nominalDistance + depth)) / nominalDistance
      foot = Math.max(-H * 0.5, Math.min(foot, ceiling - diameter * ratio))
      center.y = foot + diameter * 0.5 * ratio
      wall = -0.5 * small
    }
    step = small * (preview ? 0.116 : 0.14)
    const origin = eyeBase
      .clone()
      .addScaledVector(X, -W * 0.5)
      .addScaledVector(up, -H * 0.5)
    panels.push(panel({ x: 0, y: 0, w, h }, origin, X, up, pixel))
    cameraOffset.copy(eyeBase).addScaledVector(up, H * 0.5)
  }
  return {
    mode,
    dual,
    preview,
    book,
    pair,
    panels,
    center,
    forward,
    up,
    right,
    eyeBase,
    cameraOffset,
    pixel,
    diameter,
    step,
    foot,
    wall,
    theta,
    modelRotation,
    hinge,
    gap,
    split: pair ? hinge / length : c.split,
    w,
    h,
    W,
    H,
  }
}

export function applyView(layout, pose) {
  const { dual, book, theta, eyeBase, forward, right, up, diameter, panels } = layout
  const minD = dual ? diameter * 0.5 * (1 + 1 / Math.sin(theta / 2)) + 0.055 : 0.14
  const d = clamp(pose[2], minD, 2)
  const cross = Math.min(0.74, Math.tan(theta / 2) * 0.74) * d
  let x = clamp(pose[0], -0.78 * d, 0.78 * d),
    y = clamp(pose[1], -0.78 * d, 0.78 * d)
  if (dual) {
    if (book) x = clamp(x, -cross, cross)
    else y = clamp(y, -cross, cross)
  }
  const eye = eyeBase.clone().addScaledVector(forward, d).addScaledVector(right, x).addScaledVector(up, y)
  for (const p of panels) offAxis(p, eye)
  layout.eye = eye
  return eye
}

// WebGL scissor boundaries must use one rounded boundary, even at fractional DPR.
export function viewport(rect, layout, buffer) {
  const x = (v) => Math.round((v * buffer.width) / layout.w),
    y = (v) => Math.round((v * buffer.height) / layout.h)
  return [
    x(rect.x),
    buffer.height - y(rect.y + rect.h),
    x(rect.x + rect.w) - x(rect.x),
    y(rect.y + rect.h) - y(rect.y),
  ]
}

export function tiltEstimate(beta, gamma, rotation = 0) {
  if (![beta, gamma, rotation].every(Number.isFinite)) return null
  // Project gravity onto the plane normal instead of mixing portrait and
  // landscape Euler angles. This is only a tilt, not direct hinge telemetry.
  const cos = Math.cos(rad(beta)) * Math.cos(rad(gamma))
  const tilt = (Math.acos(clamp(cos, -1, 1)) * 180) / Math.PI
  return tilt < 8 || tilt > 120 ? null : Math.round(180 - tilt)
}
