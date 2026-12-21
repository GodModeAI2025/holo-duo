import { Color, Matrix3, Matrix4 } from 'three'
import { viewport } from './projection.js'
import { clamp } from './config.js'

// Minimal indexed triangle rasterizer, used when a real WebGL2 context is
// unavailable or lost. Same scene, model transforms and off-axis projection.
// Shading uses base colour and smooth normals. No texture or skin simulation.
export class Software {
  constructor(canvas) {
    this.canvas = canvas
    this.ctx = canvas.getContext('2d')
  }
  draw(model, view) {
    const { canvas: c, ctx } = this
    const frame = ctx.createImageData(c.width, c.height)
    const z = new Float32Array(c.width * c.height)
    z.fill(Infinity)
    model.pivot.updateMatrixWorld(true)
    this.partial = false
    const frameBasis = new Matrix4().makeBasis(view.right, view.up, view.forward).transpose()
    for (const p of view.panels) {
      const [x0, fromBottom, w, h] = viewport(p.rect, view, c)
      const y0 = c.height - fromBottom - h
      const { camera: cam } = p
      let budget = 220000
      model.pivot.traverseVisible((mesh) => {
        if (!mesh.isMesh || budget <= 0) return
        const { geometry: g } = mesh
        const pos = g.attributes.position
        if (!pos || pos.count > 500000) {
          this.partial = true
          return
        }
        const normal = g.attributes.normal
        const transform = new Matrix4().multiplyMatrices(cam.matrixWorldInverse, mesh.matrixWorld)
        const mvp = new Matrix4().multiplyMatrices(cam.projectionMatrix, transform).elements
        const norm = new Matrix3().getNormalMatrix(
          new Matrix4().multiplyMatrices(frameBasis, mesh.matrixWorld)
        ).elements
        const mat = Array.isArray(mesh.material) ? mesh.material[0] : mesh.material
        if (mat.visible === false) return
        const color = mat.color?.clone().convertLinearToSRGB() || new Color(0.72, 0.72, 0.74)
        const v = new Float32Array(pos.count * 6)
        for (let i = 0; i < pos.count; i++) {
          const j = i * 6,
            x = pos.getX(i),
            y = pos.getY(i),
            z = pos.getZ(i)
          const d = mvp[3] * x + mvp[7] * y + mvp[11] * z + mvp[15]
          v[j] = x0 + (1 + (mvp[0] * x + mvp[4] * y + mvp[8] * z + mvp[12]) / d) * w * 0.5
          v[j + 1] = y0 + (1 - (mvp[1] * x + mvp[5] * y + mvp[9] * z + mvp[13]) / d) * h * 0.5
          v[j + 2] = 1 / d
          const a = normal?.getX(i) || 0,
            b = normal?.getY(i) || 0,
            r = normal?.getZ(i) ?? 1
          const nx = norm[0] * a + norm[3] * b + norm[6] * r,
            ny = norm[1] * a + norm[4] * b + norm[7] * r,
            nz = norm[2] * a + norm[5] * b + norm[8] * r
          const len = Math.max(1e-8, Math.hypot(nx, ny, nz))
          const light = (-nx * 0.41 + ny * 0.64 + nz * 0.65) / len
          const metal = mat.metalness || 0
          const lambert = clamp(0.65 + 0.45 * light, 0.52, 1.08) + metal * 0.21 * Math.sin((10 * nx) / len)
          const gloss =
            0.85 * Math.pow(Math.max(0, (-0.283 * nx + 0.39 * ny + 0.875 * nz) / len), 65) +
            0.27 * Math.pow(1 - Math.abs(nz / len), 2)
          v[j + 3] = 255 * (color.r * lambert + gloss)
          v[j + 4] = 255 * (color.g * lambert + gloss)
          v[j + 5] = 255 * (color.b * lambert + gloss)
        }
        const index = g.index?.array,
          limit = Math.min(index?.length ?? pos.count, budget * 3)
        budget -= Math.ceil(limit / 3)
        for (let j = 0; j + 2 < limit; j += 3) {
          const a = 6 * (index ? index[j] : j),
            b = 6 * (index ? index[j + 1] : j + 1),
            d = 6 * (index ? index[j + 2] : j + 2)
          if (v[a + 2] <= 0 || v[b + 2] <= 0 || v[d + 2] <= 0) continue
          const ax = v[a],
            ay = v[a + 1],
            bx = v[b],
            by = v[b + 1],
            dx = v[d],
            dy = v[d + 1]
          const det = (by - dy) * (ax - dx) + (dx - bx) * (ay - dy)
          if (Math.abs(det) < 0.00001) continue
          const left = Math.max(x0, Math.floor(Math.min(ax, bx, dx))),
            right = Math.min(x0 + w, Math.ceil(Math.max(ax, bx, dx)))
          const top = Math.max(y0, Math.floor(Math.min(ay, by, dy))),
            bottom = Math.min(y0 + h, Math.ceil(Math.max(ay, by, dy)))
          for (let y = top; y < bottom; y++)
            for (let x = left; x < right; x++) {
              const u = ((by - dy) * (x + 0.5 - dx) + (dx - bx) * (y + 0.5 - dy)) / det
              const t = ((dy - ay) * (x + 0.5 - dx) + (ax - dx) * (y + 0.5 - dy)) / det
              const s = 1 - u - t
              if (u < -0.00001 || t < -0.00001 || s < -0.00001) continue
              const k = y * c.width + x,
                depth = 1 / (u * v[a + 2] + t * v[b + 2] + s * v[d + 2])
              if (depth >= z[k]) continue
              z[k] = depth
              for (let n = 3; n < 6; n++)
                frame.data[4 * k + n - 3] =
                  (u * v[a + n] * v[a + 2] + t * v[b + n] * v[b + 2] + s * v[d + n] * v[d + 2]) * depth
              frame.data[4 * k + 3] = 255
            }
        }
      })
      this.partial ||= budget <= 0
    }
    ctx.putImageData(frame, 0, 0)
  }
}
