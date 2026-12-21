import { test } from 'node:test'
import assert from 'node:assert/strict'
import { defaults } from '../src/config.js'
import { geometry, project, applyView, viewport, vec, splitScreen, tiltEstimate } from '../src/projection.js'

const sizes = [
  [320, 568],
  [390, 844],
  [466, 678],
  [669, 951],
  [951, 669],
  [844, 390],
  [1360, 900],
]
const close = (v, t, eps = 1e-6) =>
  assert.ok(Number.isFinite(v) && Math.abs(v - t) < eps, `${v} expected near ${t}`)
const layout = (width, height, config = {}, screen = {}) =>
  geometry({ width, height, config: { ...defaults, mode: 'duo', ...config }, screen })

test('Both physical panels point to the same edge even while moving', () => {
  let cases = 0
  for (const [w, h] of sizes)
    for (const fold of [60, 90, 100, 110, 120, 135, 175, 180])
      for (const axis of ['quer', 'hoch'])
        for (const split of [0.2, 0.395, 0.5, 0.715, 0.8]) {
          const v = layout(w, h, { fold, axis, split })
          assert.equal(v.panels.length, 2)
          const horizontal = axis === 'quer'
          assert.equal(v.book, !horizontal)
          const edge = Math.round(split * (horizontal ? h : w))
          for (const pose of [
            [0, 0, 0.42],
            [0.05, -0.08, 0.51],
            [-0.04, 0.05, 0.33],
            [0.4, 0.4, 0.14],
          ]) {
            const eye = applyView(v, pose)
            for (const p of v.panels) {
              close(p.camera.position.distanceTo(eye), 0)
              close(p.normal.length(), 1)
              close(p.normal.dot(p.up), 0)
              close(p.right.dot(p.up), 0)
              for (const offset of [-70, 0, 70]) {
                const [x, y] = project(p, vec(offset * v.pixel, 0, 0))
                close(x, horizontal ? w * 0.5 + offset : edge)
                close(y, horizontal ? edge : h * 0.5 - offset)
              }
              if (!pose[0]) {
                const [x, y] = project(p, v.center)
                close(x, horizontal ? w * 0.5 : edge)
                close(y, horizontal ? edge : h * 0.5)
                close(v.center.clone().sub(p.origin).dot(p.normal), v.diameter / 2)
              }
            }
            cases++
          }
        }
  assert.equal(cases, 2240)
})
test('Rounded scissor boundaries leave no pixel gap at fractional zoom', () => {
  for (const [w, h] of sizes)
    for (const dpr of [1, 1.25, 1.5, 2, 2.25, 3])
      for (const axis of ['quer', 'hoch'])
        for (const split of [0.205, 0.5, 0.655, 0.765]) {
          const v = layout(w, h, { axis, split })
          const buffer = { width: Math.round(w * dpr), height: Math.round(h * dpr) }
          const [a, b] = v.panels.map((p) => viewport(p.rect, v, buffer))
          assert.equal(a[2] * a[3] + b[2] * b[3], buffer.width * buffer.height)
          if (v.book) {
            assert.equal(b[0], a[2])
            assert.equal(a[0], 0)
          } else {
            assert.equal(a[1], b[3])
            assert.equal(b[1], 0)
          }
        }
})
test('Device-reported segments override a manual split and exclude the hinge gap', () => {
  const top = { left: 0, top: 0, width: 669, height: 462 }
  const bottom = { left: 0, top: 480, width: 669, height: 471 }
  const pair = splitScreen(669, 951, [bottom, top])
  assert.deepEqual(pair, { book: false, end: 462, start: 480 })
  const v = layout(669, 951, { mode: 'auto', axis: 'hoch', split: 0.25 }, { pair, posture: 'folded' })
  assert.equal(v.mode, 'duo')
  assert.equal(v.book, false)
  assert.equal(v.hinge, 471)
  assert.deepEqual(
    v.panels.map((p) => p.rect),
    [
      { x: 0, y: 0, w: 669, h: 462 },
      { x: 0, y: 480, w: 669, h: 471 },
    ]
  )
  applyView(v, [0, 0, 0.42])
  const a = v.panels[0],
    b = v.panels[1]
  close(project(a, a.origin)[1], 462)
  close(project(b, b.origin.clone().addScaledVector(b.up, b.rect.h * v.pixel))[1], 480)
  const book = splitScreen(951, 669, [
    { x: 0, y: 0, width: 480, height: 669 },
    { x: 495, y: 0, width: 456, height: 669 },
  ])
  assert.deepEqual(book, { book: true, end: 480, start: 495 })
  assert.equal(layout(951, 669, { mode: 'auto' }, { pair: book, posture: 'continuous' }).mode, 'vorschau')
  for (const bad of [[], [top], [top, top], [top, { ...bottom, top: 420 }], [top, { ...bottom, width: 460 }]])
    assert.equal(splitScreen(669, 951, bad), null)
})
test('Flat preview is circular, moving the eye changes the projection and returning restores it', () => {
  for (const mode of ['vorschau', 'fenster'])
    for (const [w, h] of sizes) {
      const v = layout(w, h, { mode })
      assert.equal(v.panels.length, 1)
      const p = v.panels[0]
      const at = (x) => {
        applyView(v, [x, 0, 0.42])
        return project(p, v.center)
      }
      const [x, y] = at(0)
      close(x, w / 2)
      if (mode === 'vorschau') close(y, h / 2)
      const r = v.diameter / 2
      close(
        project(p, v.center.clone().addScaledVector(v.right, r))[0] - x,
        y - project(p, v.center.clone().addScaledVector(v.up, r))[1]
      )
      assert.ok(at(0.05)[0] > x)
      assert.ok(at(-0.05)[0] < x)
      close(at(0)[0], x)
    }
})
test('Sensor indicates tilt only, flat or missing readings are unusable', () => {
  assert.equal(tiltEstimate(70, 0), 110)
  assert.equal(tiltEstimate(0, -70, 90), 110)
  assert.equal(tiltEstimate(90, 0), 90)
  assert.equal(tiltEstimate(0, 0), null)
  assert.equal(tiltEstimate(135, 0), null)
  assert.equal(tiltEstimate(null, 0), null)
  assert.equal(tiltEstimate(68, NaN), null)
})
