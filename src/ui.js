import { modes, round, metals, palette } from './config.js'
import { cameraAvailable, tiltAvailable } from './tracking.js'
import { copyText, showMessage, save } from './share.js'

export const $ = (id) => document.getElementById(id)
export const all = (selector) => Array.from(document.querySelectorAll(selector))
export const on = (id, fn) => {
  $(id).onclick = fn
}
export const number = (x, n = 1) => Number(x).toLocaleString('de-DE', { maximumFractionDigits: n })
export function pressed(key, value) {
  for (const b of all('[data-' + key + ']'))
    b.setAttribute('aria-pressed', String(b.dataset[key] === String(value)))
}

export function paintOptions() {
  for (const [keys, root, type] of [
    [palette, 'colors', 'color'],
    [metals, 'materials', 'finish'],
  ]) {
    const buttons = Object.entries(keys).map(([k, a]) => {
      const chip = document.createElement('span'),
        button = document.createElement('button')
      chip.className = 'chip'
      chip.style.backgroundColor = root === 'colors' ? a : a[0]
      button.title = k
      button.dataset[type] = k
      button.setAttribute('aria-label', k)
      button.append(chip)
      if (type === 'finish') button.append(k, $('checkmark').content.cloneNode(true))
      return button
    })
    $(root).replaceChildren(...buttons)
  }
}

// The physical hinge must not pass through an action or a dialog.
export function positionControls({ pair, posture }) {
  const active = pair && (posture !== 'continuous' || pair.end !== pair.start)
  const body = document.body
  body.classList.toggle('stacked', Boolean(active && !pair.book))
  body.classList.toggle('spread', Boolean(active && pair.book))
  if (active) {
    body.style.setProperty('--first', pair.end + 'px')
    body.style.setProperty('--second', pair.start + 'px')
    body.classList.toggle('narrow-side', pair.book && Math.min(pair.end, body.clientWidth - pair.start) < 398)
  } else body.classList.remove('narrow-side')
}

function diagram(fold, estimate) {
  const el = $('tiltDraw'),
    g = el.getContext('2d')
  const warm = getComputedStyle(el).getPropertyValue('--accent').trim()
  const fg = getComputedStyle(el).color
  g.clearRect(0, 0, el.width, el.height)
  g.lineCap = 'round'
  const draw = (angle, ink, line, dotted = false) => {
    const a = (angle * Math.PI) / 180
    g.strokeStyle = ink
    g.lineWidth = line
    g.setLineDash(dotted ? [5, 6] : [])
    g.beginPath()
    g.moveTo(81, 100)
    g.lineTo(81 + 73 * Math.cos(a), 100 - 73 * Math.sin(a))
    g.stroke()
  }
  draw(0, fg, 7)
  draw(fold, warm, 7)
  if (estimate != null) draw(estimate, fg, 3, true)
  g.beginPath()
  g.arc(81, 100, 6, 0, 2 * Math.PI)
  g.fillStyle = fg
  g.fill()
}
export function controls(stage, tilt, skipDiagram = false) {
  const v = stage.view,
    c = stage.c,
    mode = v.mode
  $('modeHelp').textContent = {
    vorschau: 'Räumliche Vorschau für flache Displays. Wechsle für zwei echte Bildhälften zu Duo.',
    fenster: 'Die Ansicht folgt deinem Blick wie ein Fenster in einen Raum.',
    duo: 'Zwei Projektionen für ein gefaltetes Display. Auf einem flachen Display wirkt das Bild verzerrt.',
  }[mode]
  $('size').value = round(c.size * 100, 1)
  $('sizeVal').textContent = number(c.size * 100) + ' %'
  $('angleFields').hidden = mode === 'fenster'
  $('measurement').hidden = mode === 'fenster' || v.book
  $('duoFields').hidden = !v.dual
  $('angle').value = c.fold
  $('angleVal').textContent = c.fold + '°'
  pressed('angle', c.fold)
  $('line').checked = c.line
  $('grid').checked = c.grid
  $('auto').checked = c.mode === 'auto'
  $('select').setAttribute('aria-label', 'Modell auswählen, aktuell ' + c.name)
  $('angleRead').textContent = mode === 'fenster' ? number(c.size * 100) + ' %' : c.fold + '°'
  $('adjust').setAttribute('aria-label', 'Projektion anpassen, ' + $('angleRead').textContent)
  const n = c.fold - 90
  $('tiltLegend').textContent =
    n === 90
      ? 'Beide Hälften liegen flach.'
      : v.book
        ? 'Beide Hälften im Winkel von ' + c.fold + '° aufstellen.'
        : n === 0
          ? 'Obere Hälfte senkrecht aufstellen.'
          : 'Obere Hälfte ' +
            Math.abs(n) +
            '° aus der Senkrechten nach ' +
            (n > 0 ? 'hinten' : 'vorne') +
            ' neigen.'
  if (!skipDiagram) diagram(c.fold, tilt?.value)
  $('split').value = round(v.split * 100, 1)
  $('splitVal').textContent = number(v.split * 100) + ' %'
  $('splitTitle').textContent = 'Trennlinie von ' + (v.book ? 'links' : 'oben')
  $('split').disabled = Boolean(v.pair)
  $('direction').hidden = Boolean(v.pair)
  $('physical').hidden = !v.pair
  $('axis').value = c.axis
  $('yawFields').hidden = c.kind === 'ball'
  $('yaw').value = c.yaw
  $('yawVal').textContent = c.yaw + '°'
  $('fov').value = c.fov
  $('fovVal').textContent = c.fov + '°'
  $('ipd').value = c.ipd
  $('ipdVal').textContent = c.ipd + ' mm'
  if (document.activeElement !== $('metric')) $('metric').value = round(stage.fullWidth * v.pixel * 1000, 1)
  $('scaleInfo').textContent =
    number(v.pixel * 1000, 4) + ' mm je CSS-Pixel' + (c.pixel ? ' · manuell' : ' · geschätzt')
  $('modelName').textContent = c.name
  $('swatch').style.backgroundColor =
    c.kind === 'part' ? metals[c.finish][0] : c.kind === 'ball' ? palette[c.color] : '#798497'
  $('colorText').textContent = c.color
  $('ballFields').hidden = c.kind !== 'ball'
  $('partFields').hidden = c.kind !== 'part'
  $('ownFields').hidden = c.kind !== 'custom'
  $('hinge').hidden = !v.dual || !c.line || Boolean(v.pair)
  $('hinge').classList.toggle('vertical', v.book)
  $('hinge').style.left = v.book ? v.hinge + 'px' : '0'
  $('hinge').style.top = v.book ? '' : v.hinge + 'px'
  $('handle').setAttribute('aria-label', 'Trennlinie verschieben, ' + number(v.split * 100) + ' %')
  pressed('mode', mode)
  for (const key of ['color', 'finish', 'base', 'handle', 'kind']) pressed(key, c[key])
}

export function diagnostic(stage, tracker) {
  const v = stage.view,
    screen = stage.hardware
  const camera = {
    off: cameraAvailable() ? 'Aus · API verfügbar' : 'Nicht verfügbar',
    loading: 'Modell startet',
    request: 'Freigabe angefragt',
    seeking: 'An · suche Augen',
    following: 'An · Augen erkannt',
  }
  const rate = (value) => (value || '–') + (value === 1 ? ' Bild/s' : ' Bilder/s')
  const entries = [
    ['Ansicht', modes[v.mode] + (stage.c.mode === 'auto' ? ' · automatisch' : '')],
    ['Grafik', stage.summary().renderer],
    ['Bildrate', stage.fps ? rate(stage.fps) : 'Messung läuft …'],
    ['Anzeige', v.w + ' × ' + v.h + ' CSS-Pixel · ' + number(window.devicePixelRatio, 2) + '×'],
    ['Bildflächen', v.panels.map((p) => p.rect.w + ' × ' + p.rect.h).join(' / ')],
    ['Gerätehaltung', { folded: 'Gefaltet', continuous: 'Durchgehend' }[screen.posture] || 'Nicht gemeldet'],
    [
      'Segmente',
      screen.pair
        ? screen.source + ' · ' + (screen.pair.book ? 'nebeneinander' : 'übereinander')
        : 'Kein Paar gemeldet',
    ],
    ['Maßstab', number(v.pixel * 1000, 4) + ' mm/px' + (stage.c.pixel ? '' : ' · geschätzt')],
    [
      'Modell',
      { ball: 'Ball', part: 'Teil', custom: 'GLB-Datei' }[stage.c.kind] +
        ' · ' +
        number(stage.c.size * 100) +
        ' %',
    ],
    ['Kamera', camera[tracker.state]],
    [
      'Erkennung',
      tracker.running && tracker.backend ? tracker.backend + ' · ' + rate(tracker.rate) : 'Lokal · inaktiv',
    ],
    ['Lagesensor', tiltAvailable() ? 'API verfügbar' : 'Nicht verfügbar'],
    ['Sicherer Kontext', window.isSecureContext ? 'Ja' : 'Nein'],
    [
      'Vollbild',
      document.fullscreenEnabled || document.webkitFullscreenEnabled
        ? 'Browser und Lesemodus'
        : 'Ansicht ohne Menüs',
    ],
  ]
  if (v.dual)
    entries.splice(7, 0, ['Trennlinie', number(v.split * 100) + ' % · ' + (v.pair ? 'Gerät' : 'manuell')])
  if (!['fenster'].includes(v.mode)) entries.splice(7, 0, ['Knickwinkel', stage.c.fold + '°'])
  return entries
}

export function diagnostics(stage, tracker) {
  let rows = [],
    timer
  const draw = () => {
    const entries = diagnostic(stage, tracker)
    if (rows.length !== entries.length) {
      rows = entries.map(() => {
        const div = document.createElement('div')
        div.append(document.createElement('dt'), document.createElement('dd'))
        return div
      })
      $('data').replaceChildren(...rows)
    }
    entries.forEach(([key, val], i) => {
      const [a, b] = rows[i].children
      if (a.textContent !== key) a.textContent = key
      if (b.textContent !== val) b.textContent = val
    })
  }
  const report = () =>
    ['HoloDuo · Browsertest', ...diagnostic(stage, tracker).map((row) => row.join(' · '))].join('\n')
  on('copyReport', async () => {
    const ok = await copyText(report(), $('report'))
    showMessage($('diagInfo'), ok ? 'Bericht kopiert.' : 'Bericht markiert. Du kannst ihn jetzt kopieren.')
  })
  on('saveReport', () =>
    save(new Blob([report() + '\n'], { type: 'text/plain;charset=utf-8' }), 'HoloDuo-Diagnose.txt')
  )
  return {
    open() {
      showMessage($('diagInfo'), '')
      $('reportRow').hidden = true
      stage.measure(true)
      draw()
      timer = setInterval(draw, 510)
    },
    close() {
      clearInterval(timer)
      stage.measure(false)
    },
  }
}
