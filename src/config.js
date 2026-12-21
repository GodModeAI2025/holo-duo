// Stored URL settings never include a camera observation or a local file name.
export const palette = {
  Orange: '#f66916',
  Kobalt: '#2858da',
  Mint: '#18a892',
  Purpur: '#a44ac8',
  Weiß: '#efece5',
}
export const metals = {
  'Messing poliert': ['#e7b662', 0.88, 0.225],
  'Edelstahl matt': ['#bcc2cb', 0.85, 0.43],
  'Schwarz satiniert': ['#313138', 0.38, 0.33],
}
export const defaults = Object.freeze({
  mode: 'auto',
  fold: 110,
  split: 0.5,
  size: 0.45,
  line: true,
  grid: true,
  axis: 'auto',
  pixel: 0,
  color: 'Orange',
  base: 'eckig',
  handle: 'lang',
  finish: 'Messing poliert',
  kind: 'ball',
  name: 'Ball',
  modelURL: '',
  variant: '',
  fov: 62,
  ipd: 63,
  eye: null,
  bare: false,
  yaw: 0,
  local: false,
})
export const modes = { vorschau: 'Vorschau', duo: 'Duo', fenster: 'Fenster' }
export const clamp = (v, min, max) => Math.max(min, Math.min(v, max))
export const pick = (options, value, fallback) => (options.includes(value) ? value : fallback)
export const round = (n, p = 3) => Number(n.toFixed(p))
export const cleanText = (s, fallback = '') =>
  String(s || '')
    .replace(/[\u0000-\u001f\u007f\u202a-\u202e\u2066-\u2069]/g, '')
    .trim()
    .slice(0, 72) || fallback
const number = (v, min, max, d) => (v?.trim() && Number.isFinite(Number(v)) ? clamp(Number(v), min, max) : d)
const ballPath = 'modell/ball.glb'
const partPath = 'modell/teil-[Sockel]-[Griff].glb'

// A user supplied path resolves only to a GLB within this project's own folder.
// In particular an anonymous visit cannot trigger an external request.
export function allowedPath(value, location) {
  if (
    !value ||
    value.length > 240 ||
    !/^([\p{L}\d_\- .]+\/)*[\p{L}\d_\- .]+\.glb$/iu.test(value) ||
    value.split('/').some((s) => s.trim() !== s || s.startsWith('.'))
  )
    return null
  const root = new URL('.', location)
  const target = new URL(value, root)
  if (
    !['https:', 'http:'].includes(root.protocol) ||
    target.origin !== root.origin ||
    !target.href.startsWith(root.href)
  )
    return null
  return target.href
}

export function parseConfig(search) {
  const p = new URLSearchParams(search)
  const attrs = new Map()
  for (const entry of p.getAll('v')) {
    const [label, choices = '', chosen = ''] = entry.split(':')
    const options = choices.split('|')
    attrs.set(label.trim(), options.includes(chosen) ? chosen : options[0])
  }
  const path = (p.get('glb') || p.get('glbUrl') || ballPath).replace(/^\.\//, '')
  const part = path.match(/^modell\/teil-(eckig|rund)-(ohne|kurz|lang)\.glb$/i)
  const kind = path === ballPath ? 'ball' : path === partPath || part ? 'part' : 'custom'
  const color = pick(Object.keys(palette), attrs.get('Farbe'), defaults.color)
  const axis = pick(['quer', 'hoch', 'auto'], p.get('achse'), 'auto')
  const rawMode = p.get('holosim')
  const mode = pick([...Object.keys(modes), 'auto'], rawMode, p.get('holo') === '0' ? 'fenster' : 'auto')
  const raw = (p.get('holoauge') || '').split(',')
  const eye =
    raw.length === 3 && raw.every((s) => s.trim() && Number.isFinite(+s))
      ? [clamp(+raw[0], -0.9, 0.9), clamp(+raw[1], -0.9, 0.9), clamp(+raw[2], 0.14, 2)]
      : null
  const pixel = number(p.get('holopx'), 0, 1.5, 0)
  return {
    ...defaults,
    kind,
    mode,
    axis,
    eye,
    color,
    modelURL: kind === 'custom' ? path : '',
    name: cleanText(
      p.get('name') || p.get('productName'),
      { ball: 'Ball', part: 'Teil', custom: '3D-Modell' }[kind]
    ),
    base: pick(['eckig', 'rund'], part?.[1] || attrs.get('Sockel'), defaults.base),
    handle: pick(['lang', 'kurz', 'ohne'], part?.[2] || attrs.get('Griff'), defaults.handle),
    finish: pick(Object.keys(metals), attrs.get('Oberfläche'), defaults.finish),
    variant: cleanText(p.get('variante') || attrs.get(p.get('vlabel') || 'Farbe')),
    fold: Math.round(number(p.get('knick'), 60, 180, 110)),
    split: Math.round(number(p.get('holoteilung'), 0.2, 0.8, 0.5) * 200) / 200,
    size: number(p.get('hologroesse'), 0.15, 1, kind === 'part' ? 0.6 : 0.45),
    pixel: pixel >= 0.05 ? pixel : 0,
    fov: number(p.get('bildwinkel'), 36, 105, 62),
    ipd: number(p.get('augenabstand'), 48, 80, 63),
    yaw: number(p.get('drehung'), -180, 180, 0),
    line: p.get('linie') !== '0',
    grid: p.get('raster') !== '0',
    bare: p.get('holorender') === '1',
  }
}

export function query(c) {
  const p = new URLSearchParams()
  if (!c.local) {
    p.set('glb', c.kind === 'ball' ? ballPath : c.kind === 'part' ? partPath : c.modelURL)
    p.set('name', c.name)
    if (c.kind === 'ball') p.append('v', 'Farbe:' + c.color + ':' + c.color)
    if (c.kind === 'part') {
      p.append('v', 'Sockel:eckig|rund:' + c.base)
      p.append('v', 'Griff:ohne|kurz|lang:' + c.handle)
      p.append('v', 'Oberfläche:' + Object.keys(metals).join('|') + ':' + c.finish)
      p.set('vlabel', 'Oberfläche')
    }
    if (c.kind === 'custom' && c.variant) p.set('variante', c.variant)
  }
  p.set('hologroesse', String(round(c.size)))
  p.set('holo', '1')
  p.set('holosim', c.mode)
  p.set('knick', String(c.fold))
  const optional = {
    holoteilung: [round(c.split), 0.5],
    achse: [c.axis, 'auto'],
    holopx: [round(c.pixel, 4), 0],
    bildwinkel: [c.fov, 62],
    augenabstand: [c.ipd, 63],
    drehung: [c.yaw, 0],
    linie: [Number(c.line), 1],
    raster: [Number(c.grid), 1],
    holorender: [Number(c.bare), 0],
  }
  for (const [k, [v, d]] of Object.entries(optional)) if (v !== d) p.set(k, String(v))
  if (c.eye) p.set('holoauge', c.eye.map((v) => round(v, 5)).join(','))
  return '?' + p.toString()
}

export function switchModel(c, kind) {
  const modelChanged = c.kind !== kind
  Object.assign(c, { kind, modelURL: '', variant: '', name: kind === 'ball' ? 'Ball' : 'Teil', local: false })
  if (modelChanged) {
    c.size = kind === 'ball' ? 0.45 : 0.6
    c.yaw = 0
  }
}
