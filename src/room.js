import { Matrix4, Vector4 } from 'three'
import { project, vec } from './projection.js'
import { clamp } from './config.js'

// Project the room through the same cameras as the meshes. Work in homogeneous
// coordinates until near clipping, including for large planes crossing the eye.
const mul = (v, s) => v.clone().multiplyScalar(s)
export function room(ctx, layout, c, model, dark) {
  const bg = dark ? '#191a20' : '#f1f2f6'
  ctx.fillStyle = bg
  ctx.fillRect(0, 0, layout.w, layout.h)
  for (let i = 0; i < layout.panels.length; i++) {
    const p = layout.panels[i],
      r = p.rect
    const vp = new Matrix4().multiplyMatrices(p.camera.projectionMatrix, p.camera.matrixWorldInverse)
    const xy = (v) => [r.x + (1 + v.x / v.w) * r.w * 0.5, r.y + (1 - v.y / v.w) * r.h * 0.5]
    const clip = (v) => new Vector4(v.x, v.y, v.z, 1).applyMatrix4(vp)
    const cut = (a, b) => a.clone().lerp(b, (0.002 - a.w) / (b.w - a.w))
    function segment(a, b) {
      const u = clip(a),
        v = clip(b)
      if (u.w < 0.002 && v.w < 0.002) return
      ctx.moveTo(...xy(u.w < 0.002 ? cut(u, v) : u))
      ctx.lineTo(...xy(v.w < 0.002 ? cut(v, u) : v))
    }
    function polygon(points) {
      const poly = points.map(clip),
        visible = []
      for (let j = 0; j < poly.length; j++) {
        const a = poly[j],
          b = poly[(j + 1) % poly.length]
        if (a.w >= 0.002) visible.push(a)
        if (a.w >= 0.002 !== b.w >= 0.002) visible.push(cut(a, b))
      }
      if (visible.length < 3) return false
      ctx.beginPath()
      ctx.moveTo(...xy(visible[0]))
      for (let k = 1; k < visible.length; k++) ctx.lineTo(...xy(visible[k]))
      ctx.closePath()
      return true
    }
    const { dual, preview, foot, wall, theta, step, W, H, center, diameter, book } = layout
    const win = !dual && !preview
    const far = step * 40,
      width = win ? W * 0.5 : far,
      yMax = win ? H * 0.5 : far
    const hinge = vec(0, foot, wall)
    const topAxis = win ? vec(0, 1, 0) : vec(0, Math.sin(theta), Math.cos(theta)),
      front = vec(0, 0, 1),
      side = vec(1, 0, 0)
    const farEnd = win ? layout.eyeBase.z - wall : far
    const fill = (plane) => {
      const g = book
        ? ctx.createLinearGradient(r.x, 0, r.x + r.w, 0)
        : ctx.createLinearGradient(0, r.y, 0, r.y + r.h)
      for (const [t, col] of (dark
        ? {
            floor: [
              [0, '#1c1c24'],
              [1, '#282a33'],
            ],
            back: [
              [0, '#25272e'],
              [1, '#17171e'],
            ],
            side: [
              [0, '#20222b'],
              [1, '#15161d'],
            ],
          }
        : {
            floor: [
              [0, '#e1e3e9'],
              [1, '#f8f8fb'],
            ],
            back: [
              [0, '#f8f9fc'],
              [1, '#e2e4ec'],
            ],
            side: [
              [0, '#e1e5ed'],
              [1, '#eff0f6'],
            ],
          })[plane])
        g.addColorStop(t, col)
      ctx.fillStyle = g
      ctx.fillRect(r.x, r.y, r.w, r.h)
    }
    const plane = (base, u, v, a, b, h, kind) => {
      const q = (x, y) => base.clone().addScaledVector(u, x).addScaledVector(v, y)
      if (!polygon([q(a, 0), q(b, 0), q(b, h), q(a, h)])) return
      ctx.save()
      ctx.clip()
      fill(kind)
      if (c.grid) {
        ctx.lineWidth = 0.95
        ctx.strokeStyle = dark
          ? 'rgba(181,190,224,.18)'
          : kind === 'floor'
            ? 'rgba(78,92,124,.215)'
            : 'rgba(98,109,144,.185)'
        ctx.beginPath()
        for (let j = Math.ceil(a / step); j <= b / step; j++) segment(q(j * step, 0), q(j * step, h))
        for (let j = 0; j <= h / step; j++) segment(q(a, j * step), q(b, j * step))
        if (win) {
          segment(q(a, 0), q(a, h))
          segment(q(b, 0), q(b, h))
          segment(q(a, h), q(b, h))
        }
        ctx.stroke()
      }
      if (preview && c.line && kind === 'back') {
        ctx.strokeStyle = dark ? '#ffa461' : '#d85109'
        ctx.setLineDash([6, 5])
        ctx.lineWidth = 2
        ctx.beginPath()
        segment(q(a, 0), q(b, 0))
        ctx.stroke()
        ctx.setLineDash([])
      }
      if (kind !== 'side') {
        // Contact shadow oriented along the receiving surface rather than screen axes.
        const rel = center.clone().sub(base),
          d = rel.dot(v)
        const contact = q(rel.dot(u), d)
        const point = (pos) => project(p, pos)
        const [x, y] = point(contact),
          s = 0.13 * diameter
        const [x1, y1] = point(contact.clone().addScaledVector(u, s))
        const [x2, y2] = point(contact.clone().addScaledVector(v, s))
        const distance = center.distanceTo(contact)
        const near = clamp(1.45 - (2 * distance) / diameter, 0, 1)
        const alpha = kind === 'floor' ? 0.3 : win ? 0.08 : near * 0.41
        if (alpha > 0 && [x, y, x1, y1, x2, y2].every(Number.isFinite)) {
          const extent = model.kind === 'part' && model.ratio > 0.75 ? 0.84 : 1
          const scale = extent / 0.13
          ctx.save()
          ctx.transform((x1 - x) * scale, (y1 - y) * scale, (x2 - x) * scale, (y2 - y) * scale, x, y)
          const spot = (cx, cy, r, ink, opacity) => {
            const g = ctx.createRadialGradient(cx, cy, 0, cx, cy, r)
            g.addColorStop(0, 'rgba(' + ink + ',' + opacity + ')')
            g.addColorStop(0.38, 'rgba(' + ink + ',' + opacity * 0.64 + ')')
            g.addColorStop(0.72, 'rgba(' + ink + ',' + opacity * 0.14 + ')')
            g.addColorStop(1, 'rgba(' + ink + ',0)')
            ctx.fillStyle = g
            ctx.fillRect(cx - r, cy - r, r * 2, r * 2)
          }
          const shade = dark ? '0,0,0' : '35,34,48'
          spot(0.09, 0.035, 1, shade, alpha * (dark ? 1.8 : 1))
          if (model.kind === 'ball')
            spot(
              -0.09,
              -0.02,
              0.58,
              [...model.pivot.getObjectByName('Ball').material.color.clone().convertLinearToSRGB().toArray()]
                .map((f) => Math.round(f * 225))
                .join(','),
              0.2
            )
          spot(0, 0, model.kind === 'ball' ? 0.32 : 0.57, shade, alpha * 1.35)
          ctx.restore()
        }
      }
      ctx.restore()
    }
    ctx.save()
    ctx.beginPath()
    ctx.rect(r.x, r.y, r.w, r.h)
    ctx.clip()
    if (!dual || i === 0) plane(hinge, side, topAxis, -width, width, yMax - foot, 'back')
    if (win) {
      for (const k of [-width, width])
        plane(hinge.clone().add(mul(side, k)), topAxis, front, 0, yMax - foot, farEnd, 'side')
      plane(vec(0, yMax, wall), side, front, -width, width, farEnd, 'side')
    }
    if (!dual || i === 1) plane(hinge, side, front, -width, width, farEnd, 'floor')
    if (dual && c.line) {
      const k = book ? r.x + (i ? 0 : r.w) : r.y + (i ? 0 : r.h)
      ctx.strokeStyle = dark ? '#ffa461' : '#dd580a'
      ctx.lineWidth = 2
      ctx.setLineDash([6, 5])
      ctx.beginPath()
      ctx.moveTo(book ? k : 0, book ? 0 : k)
      ctx.lineTo(book ? k : r.w, book ? r.h : k)
      ctx.stroke()
    }
    ctx.restore()
  }
}
