import { clamp } from './config.js'

// BlazeFace short-range, TFJS 128 x 128, two proposals per stride-8 cell
// and six per stride-16 cell. Each row has a logit, a box and 6 landmarks.
const anchors = []
for (const [stride, count] of [
  [8, 2],
  [16, 6],
]) {
  for (let y = stride / 2; y < 128; y += stride)
    for (let x = stride / 2; x < 128; x += stride) for (let i = 0; i < count; i++) anchors.push([x, y])
}
export function eyes(out) {
  if (out.length !== anchors.length * 17) throw new Error('Modellformat nicht unterstützt')
  let best = -1,
    score = 0
  const hits = []
  for (let j = 0; j < anchors.length; j++) {
    const i = j * 17
    if (out[i] < 0.35) continue
    const conf = 1 / (1 + Math.exp(-out[i]))
    const [u, v] = anchors[j],
      a = out[i + 5] + u,
      b = out[i + 6] + v,
      c = out[i + 7] + u,
      d = out[i + 8] + v
    const width = Math.hypot(a - c, b - d),
      x = (a + c) * 0.5,
      y = (b + d) * 0.5
    if (!(width > 2.65 && width < 75 && x >= 0 && x <= 128 && y >= 0 && y <= 128)) continue
    const power = conf * (1 - 0.0017 * Math.hypot(x - 64, y - 64))
    if (power > score) {
      best = hits.length
      score = power
    }
    hits.push({ x, y, width, conf })
  }
  if (best < 0 || hits[best].conf < 0.76) return null
  // Merge nearby detections of the same pair of eyes to reduce jitter.
  const target = hits[best]
  let x = 0,
    y = 0,
    width = 0,
    total = 0
  for (const h of hits)
    if (Math.hypot(h.x - target.x, h.y - target.y) < target.width * 0.55) {
      const w = h.conf ** 3
      x += h.x * w
      y += h.y * w
      width += h.width * w
      total += w
    }
  return { x: x / (128 * total), y: y / (128 * total), width: width / (128 * total) }
}

export function estimate(face, aspect, config) {
  if (!face || !Number.isFinite(aspect) || aspect <= 0 || !Number.isFinite(face.width) || face.width < 0.015)
    return null
  const ipd = config.ipd / 1000
  const horizontal = Math.tan((config.fov * Math.PI) / 360)
  const depth = clamp(ipd / (face.width * 2 * horizontal * Math.max(1, 1 / aspect)), 0.14, 1.35)
  // A front-facing camera's raw pixels are not mirrored. The detector input
  // preserves aspect with the longer edge letterboxed into a 128-square.
  const unit = ipd / face.width
  const result = [(0.5 - face.x) * unit, (0.5 - face.y) * unit, depth]
  return result.every(Number.isFinite) ? result : null
}
