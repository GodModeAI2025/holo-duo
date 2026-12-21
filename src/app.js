import { defaults, parseConfig, switchModel, query, allowedPath, clamp, round, cleanText } from './config.js'
import { Stage, neutral } from './stage.js'
import { gestures } from './interaction.js'
import { demo, fromGLB, limit } from './models.js'
import { Tracking, Inclination, tiltAvailable, cameraAvailable } from './tracking.js'
import { sharing, showMessage } from './share.js'
import { $, all, on, controls, paintOptions, diagnostics, positionControls } from './ui.js'

function app() {
  let toastTimer,
    writeTimer,
    loadID = 0,
    pending = null,
    quietTimer
  let minimal = false,
    focusReturn = null,
    tilt,
    dragCount = 0
  const c = parseConfig(location.search)
  const panel = $('panel')
  const cameraHelp = $('cameraHelp').textContent
  const notify = (message, duration = 4200) => {
    clearTimeout(toastTimer)
    showMessage($('notice'), message)
    if (message) toastTimer = setTimeout(() => showMessage($('notice'), ''), duration)
  }
  const writeURL = () => {
    clearTimeout(writeTimer)
    if (c.local) return
    const url = query(c)
    try {
      if (location.search !== url) history.replaceState(null, '', url)
    } catch {
      /* Local file URLs in some browsers do not support query changes. */
    }
  }
  const schedule = () => {
    clearTimeout(writeTimer)
    writeTimer = setTimeout(writeURL, 110)
  }
  window.addEventListener('pagehide', () => {
    if (writeTimer) writeURL()
  })
  function updateControls() {
    controls(stage, tilt, panel.dataset.page !== 'settings')
    const v = stage.view
    $('viewer').setAttribute(
      'aria-label',
      c.name + ' · 3D-Ansicht ' + { duo: 'Duo', vorschau: 'Vorschau', fenster: 'Fenster' }[v.mode]
    )
    document.body.classList.toggle('book', v.book)
    const manualSeam = v.dual && !v.pair && !v.book
    if (cameraAvailable()) {
      const help =
        v.dual && !v.pair
          ? 'Für flache Bildschirme wähle „Vorschau“. Ziehe oder aktiviere die Kamera. Bilder bleiben auf dem Gerät.'
          : cameraHelp
      if ($('cameraHelp').textContent !== help) $('cameraHelp').textContent = help
    }
    document.body.classList.toggle('lower-tools', manualSeam && v.split < 0.41)
    document.body.classList.toggle('upper-tools', manualSeam && v.split > 0.57)
    document.body.classList.toggle(
      'hide-intro',
      c.size > 0.48 || c.kind !== 'ball' || (v.dual && c.fold < 85)
    )
    if (tilt.running && $('measurement').hidden) tilt.stop()
  }
  const stage = new Stage($('viewer'), c, {
    status: notify,
    layout: updateControls,
    panels: positionControls,
  })
  const compact = () => {
    const camera = $('camCard')
    camera.classList.toggle('compact', minimal || tracker.running)
    camera.classList.toggle('active', tracker.running)
  }
  const tracker = new Tracking(c, {
    status(state, text) {
      const on = state !== 'off',
        pending = state === 'request' || state === 'loading'
      compact()
      $('live').hidden = !on
      $('live').dataset.state = state
      $('liveText').textContent = on ? text : ''
      $('camOn').hidden = on
      $('camOff').hidden = !on
      if (pending) $('camera').setAttribute('aria-label', 'Abbrechen, Kamerastart')
      else $('camera').removeAttribute('aria-label')
      $('camLabel').textContent = pending ? 'Abbrechen' : on ? 'Kamera aus' : 'Kamera ein'
      $('quietOff').hidden = !on
      if (!on && text) notify(text, 6300)
    },
    move(eye) {
      stage.move(eye || neutral())
    },
  })
  const stopCamera = () => {
    if (tracker.running) tracker.stop()
  }
  const diag = diagnostics(stage, tracker)
  const share = sharing(stage, { stopCamera, close, notify })
  tilt = new Inclination((text, value) => {
    $('tiltResult').textContent = text
    $('adopt').hidden = value == null
    $('adopt').textContent = value != null ? value + '° übernehmen' : 'Wert übernehmen'
    $('measure').textContent = tilt.running ? 'Messung beenden' : 'Winkel messen'
    if (stage.model) updateControls()
  })
  function endPage() {
    if (panel.dataset.page === 'diagnostics') diag.close()
    if (panel.dataset.page === 'sharing') share.release()
    if (tilt.running) tilt.stop()
  }
  function close() {
    if (!panel.open) return
    endPage()
    panel.close()
    panel.dataset.page = ''
    setPreview(false)
    const target = focusReturn?.getClientRects().length ? focusReturn : $('adjust')
    target.focus({ preventScroll: true })
    focusReturn = null
  }
  function setPreview(enabled) {
    if (document.body.classList.contains('editing') === enabled) return
    document.body.classList.toggle('editing', enabled)
    stage.resize()
  }
  function show(id, trigger) {
    if (!panel.open) focusReturn = trigger || document.activeElement
    else endPage()
    notify('')
    panel.dataset.page = id
    setPreview(id === 'choose' || id === 'settings')
    for (const section of all('[data-title]')) section.hidden = section.id !== id
    $('panelTitle').textContent = $(id).dataset.title
    if (id === 'diagnostics') diag.open()
    if (id === 'sharing') share.open()
    if (id === 'choose') showMessage($('fileInfo'), '')
    if (id === 'settings') updateControls()
    if (!panel.open) panel.showModal()
    $('scroller').scrollTop = 0
    $('close').focus({ preventScroll: true })
  }
  panel.addEventListener('keydown', (e) => {
    if (e.key !== 'Tab' || e.ctrlKey || e.altKey || e.metaKey || e.defaultPrevented) return
    const items = Array.from(panel.querySelectorAll('button,a[href],input,textarea,select,summary')).filter(
      (node) =>
        !node.disabled &&
        (node.tabIndex >= 0 || node.tagName === 'SUMMARY') &&
        (node.tagName === 'SUMMARY' || !node.closest('details:not([open])')) &&
        node.getClientRects().length
    )
    const first = items[0],
      last = items.at(-1)
    if (e.shiftKey && e.target === first) {
      e.preventDefault()
      last.focus()
    }
    if (!e.shiftKey && e.target === last) {
      e.preventDefault()
      first.focus()
    }
  })
  panel.addEventListener('cancel', (e) => {
    e.preventDefault()
    close()
  })
  panel.addEventListener('click', (e) => {
    if (e.target !== panel) return
    const r = panel.getBoundingClientRect()
    if (e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom) close()
  })
  for (const [key, id] of Object.entries({
    about: 'help',
    select: 'choose',
    adjust: 'settings',
    diagnose: 'diagnostics',
    share: 'sharing',
    helpTest: 'diagnostics',
    chooseShare: 'sharing',
    goSettings: 'settings',
  })) {
    on(key, () => show(id, $(key)))
  }
  for (const id of ['close', 'done', 'selected']) on(id, close)
  const activeFullscreen = () => document.fullscreenElement || document.webkitFullscreenElement
  function reveal() {
    clearTimeout(quietTimer)
    $('quiet').hidden = !c.bare
    if (c.bare && !tracker.running && !$('quiet').contains(document.activeElement)) {
      quietTimer = setTimeout(() => {
        if (!$('quiet').contains(document.activeElement)) $('quiet').hidden = true
      }, 3200)
    }
  }
  function full(enabled, initial = false) {
    c.bare = enabled
    stage.compact = enabled
    document.body.classList.toggle('full', enabled)
    if (initial && enabled) $('quiet').hidden = true
    else reveal()
    stage.resize()
    if (!initial) {
      schedule()
      if (enabled) $('viewer').focus({ preventScroll: true })
      else $('expand').focus({ preventScroll: true })
    }
  }
  async function exit() {
    if (activeFullscreen()) {
      try {
        await (document.exitFullscreen || document.webkitExitFullscreen).call(document)
      } catch {
        /* CSS fullscreen still closes. */
      }
    }
    if (c.bare) full(false)
  }
  on('expand', async () => {
    full(true)
    const doc = document.documentElement
    try {
      if (document.fullscreenEnabled && doc.requestFullscreen) await doc.requestFullscreen()
      else if (document.webkitFullscreenEnabled && doc.webkitRequestFullscreen)
        await doc.webkitRequestFullscreen()
    } catch {
      notify('Ansicht ohne Menüs aktiv. Zum Beenden einmal tippen.')
    }
  })
  on('exit', exit)
  for (const evt of ['fullscreenchange', 'webkitfullscreenchange'])
    document.addEventListener(evt, () => {
      if (!activeFullscreen() && c.bare) full(false)
      else stage.resize()
    })
  document.addEventListener('keydown', (e) => {
    if (c.bare && e.key === 'Escape') {
      e.preventDefault()
      exit()
    }
    if (c.bare && e.key === 'Tab') reveal()
  })
  function refresh(updateURL = true) {
    stage.resize()
    if (updateURL) schedule()
  }
  function cancelLoad() {
    loadID++
    pending?.abort()
    pending = null
    showMessage($('fileInfo'), '')
  }
  function install(model, next, saveURL = true) {
    Object.assign(c, next)
    c.variant = model.selectVariant(c.variant)
    stage.setModel(model)
    $('filename').textContent = c.name
    $('localInfo').textContent = c.local
      ? 'Nur auf diesem Gerät geöffnet. Nach dem Neuladen die Datei erneut auswählen.'
      : 'Aus dem Projektordner geladen.'
    $('variantRow').hidden = !model.variants.length
    $('variant').replaceChildren(new Option('Original', ''), ...model.variants.map((s) => new Option(s, s)))
    $('variant').value = c.variant
    document.title = c.name + ' · HoloDuo'
    if (saveURL) writeURL()
  }
  function example(kind) {
    cancelLoad()
    const next = { ...c }
    switchModel(next, kind)
    install(demo(next), next)
  }
  function showFileError(message) {
    if (panel.open && panel.dataset.page === 'choose') {
      showMessage($('fileInfo'), message)
      $('fileInfo').scrollIntoView({ block: 'nearest' })
    } else notify(message, 7000)
  }
  async function loadModel(value, next) {
    cancelLoad()
    const seq = loadID
    const signal = (pending = new AbortController())
    const timeout = setTimeout(() => signal.abort(), 20000)
    if (panel.dataset.page === 'choose') showMessage($('fileInfo'), 'Öffne Modell …')
    else notify('Öffne Modell …', 20000)
    try {
      let bytes
      if (value instanceof File) {
        if (value.size > limit || !value.name.toLowerCase().endsWith('.glb'))
          throw new Error('Bitte eine GLB-Datei bis 32 MiB auswählen.')
        bytes = await value.arrayBuffer()
      } else {
        const href = allowedPath(value, location.href)
        if (!href)
          throw new Error(
            'Diese Adresse wird nicht automatisch geladen. Öffne eine lokale GLB-Datei über die Modellauswahl.'
          )
        const response = await fetch(href, {
          credentials: 'omit',
          signal: signal.signal,
          redirect: 'error',
          referrerPolicy: 'no-referrer',
        })
        if (!response.ok)
          throw new Error('GLB nicht gefunden. Prüfe den Dateinamen oder öffne eine lokale Datei.')
        if (+response.headers.get('Content-Length') > limit)
          throw new Error('Die verknüpfte Datei ist größer als 32 MiB.')
        if (response.body) {
          const reader = response.body.getReader(),
            blocks = []
          let length = 0
          while (true) {
            const { done, value } = await reader.read()
            if (done) break
            if ((length += value.length) > limit) {
              await reader.cancel()
              throw new Error('Die GLB-Datei ist größer als 32 MiB.')
            }
            blocks.push(value)
          }
          bytes = await new Blob(blocks).arrayBuffer()
        } else bytes = await response.arrayBuffer()
      }
      if (seq !== loadID) return
      const model = await fromGLB(bytes, next.name)
      if (seq !== loadID) {
        model.dispose()
        return
      }
      if (model.needsGL && !stage.useGL) {
        model.dispose()
        throw new Error('Dieses Modell benötigt WebGL 2. Das bisherige Modell bleibt geöffnet.')
      }
      notify('')
      if (panel.dataset.page === 'choose') showMessage($('fileInfo'), '')
      install(model, next)
      if (panel.open) close()
      if (!tracker.running) stage.move(c.eye || neutral(), true)
      if (!c.bare) notify(c.name + ' geöffnet.', 2000)
    } catch (error) {
      if (seq === loadID) {
        showFileError(
          error.name === 'AbortError'
            ? 'Das Laden dauert zu lange. Bitte erneut versuchen.'
            : error instanceof TypeError
              ? 'Das Modell ist nicht erreichbar oder unvollständig.'
              : error.message
        )
      }
    } finally {
      clearTimeout(timeout)
      if (seq === loadID) pending = null
    }
  }
  function fileSelected(file) {
    if (!file) return
    const next = {
      ...c,
      kind: 'custom',
      name: cleanText(file.name.replace(/\.glb$/i, ''), 'Mein Modell'),
      variant: '',
      modelURL: '',
      yaw: 0,
      local: true,
    }
    loadModel(file, next)
  }
  on('openFile', () => $('file').click())
  $('file').onchange = () => {
    fileSelected($('file').files[0])
    $('file').value = ''
  }
  for (const type of ['dragenter', 'dragover', 'dragleave', 'drop'])
    window.addEventListener(type, (e) => {
      if (!Array.from(e.dataTransfer?.types || []).includes('Files')) return
      e.preventDefault()
      if (type === 'dragenter') dragCount++
      if (type === 'dragleave') dragCount = Math.max(0, dragCount - 1)
      if (type === 'drop') {
        dragCount = 0
        fileSelected(e.dataTransfer.files[0])
      }
      $('drop').hidden = !dragCount
    })
  on('applyCode', async () => {
    const raw = $('paste').value.trim(),
      part = raw.includes('?') ? raw.slice(raw.indexOf('?')).split('#')[0] : raw
    const p = new URLSearchParams(part)
    if (!p.has('glb') && !p.has('holosim')) {
      showFileError('Bitte einen HoloDuo-Code oder Link eingeben.')
      return
    }
    const next = parseConfig(part)
    next.bare = false
    stopCamera()
    if (next.kind === 'custom') return loadModel(next.modelURL, next)
    cancelLoad()
    install(demo(next), next)
    stage.move(c.eye || neutral(), true)
    close()
    notify('Einstellungen übernommen.')
  })
  paintOptions()
  for (const key of ['kind', 'color', 'base', 'handle', 'finish']) {
    for (const b of all('[data-' + key + ']'))
      b.onclick = () => {
        if (key !== 'kind') c[key] = b.dataset[key]
        example(key === 'kind' ? b.dataset.kind : c.kind)
      }
  }
  $('variant').onchange = (e) => {
    c.variant = stage.model.selectVariant(e.target.value)
    stage.redraw()
    schedule()
  }
  for (const b of all('[data-mode]'))
    b.onclick = () => {
      c.mode = b.dataset.mode
      c.eye = null
      tracker.center()
      refresh()
      if (c.mode === 'duo' && !stage.view.pair)
        notify('Duo ist für gefaltete Displays. Richte die Linie an der Falz aus.', 3600)
    }
  const setFov = () => {
    tracker.calibrate()
    schedule()
    updateControls()
  }
  const size = (n) => {
    c.size = round(clamp(n, 0.15, 1), 2)
    refresh()
  }
  const split = (n) => {
    c.split = Math.round(clamp(n, 0.2, 0.8) * 200) / 200
    refresh()
  }
  const yaw = (n) => {
    c.yaw = Math.round(clamp(n, -180, 180))
    stage.setYaw(c.yaw)
    updateControls()
    schedule()
  }
  const setAngle = (n) => {
    c.fold = Math.round(clamp(n, 60, 180))
    refresh()
  }
  for (const [id, fn] of Object.entries({
    size: (n) => size(n / 100),
    split: (n) => split(n / 100),
    yaw,
    angle: setAngle,
    fov: (n) => {
      c.fov = n
      setFov()
    },
    ipd: (n) => {
      c.ipd = n
      setFov()
    },
  }))
    $(id).oninput = (e) => fn(+e.target.value)
  for (const b of all('[data-angle]')) b.onclick = () => setAngle(+b.dataset.angle)
  for (const key of ['line', 'grid'])
    $(key).onchange = (e) => {
      c[key] = e.target.checked
      refresh()
    }
  $('axis').onchange = (e) => {
    c.axis = e.target.value
    refresh()
  }
  $('auto').onchange = (e) => {
    c.mode = e.target.checked ? 'auto' : stage.view.mode
    refresh()
  }
  $('metric').onchange = (e) => {
    const mm = e.target.valueAsNumber,
      unit = mm / stage.fullWidth
    if (Number.isFinite(mm) && e.target.validity.valid && unit >= 0.05 && unit <= 1.5) {
      c.pixel = round(unit, 4)
      refresh()
    } else {
      $('metric').value = round(stage.fullWidth * stage.view.pixel * 1000, 1)
      $('scaleInfo').textContent = 'Bitte eine plausible Breite in Millimetern angeben.'
    }
  }
  function center(announce = true) {
    c.eye = null
    tracker.center()
    schedule()
    if (announce) notify('Blick zentriert.', 1450)
  }
  on('center', () => center())
  on('reset', () => {
    for (const k of ['mode', 'fold', 'split', 'line', 'grid', 'axis', 'pixel', 'fov', 'ipd', 'eye', 'yaw'])
      c[k] = defaults[k]
    c.size = c.kind === 'part' ? 0.6 : defaults.size
    if (tilt.running) tilt.stop()
    center(false)
    refresh()
    $('metric').value = round(stage.fullWidth * stage.view.pixel * 1000, 1)
    $('scroller').scrollTop = 0
  })
  if (!tiltAvailable()) {
    $('measure').disabled = true
    $('tiltResult').textContent =
      'Dieser Browser bietet hier keinen Lagesensor. Stelle den Knickwinkel von Hand ein.'
  }
  on('measure', () => {
    if (tilt.running) tilt.stop('Messung beendet.')
    else tilt.start()
  })
  $('measurement').ontoggle = () => {
    if (!$('measurement').open && tilt.running) tilt.stop()
  }
  on('adopt', () => {
    if (tilt.value == null) return
    setAngle(tilt.value)
    tilt.stop('Schätzung von ' + c.fold + '° übernommen.')
  })
  if (!cameraAvailable()) {
    $('camera').disabled = true
    $('camLabel').textContent = 'Kamera fehlt'
    $('cameraHelp').textContent =
      'Ziehen verändert die Perspektive. Für die Kamera brauchst du eine sichere Seite mit Kamerazugriff.'
    $('camera').title = 'Öffne HoloDuo über HTTPS in einem Browser mit Kamerazugriff.'
  }
  on('camera', () => {
    if (tracker.running) tracker.stop('Kamera aus. Du kannst wieder ziehen.')
    else {
      notify('')
      c.eye = null
      schedule()
      stage.reset(true)
      tracker.start()
    }
  })
  on('quietOff', () => {
    stopCamera()
    reveal()
  })
  on('manual', () => {
    stopCamera()
    minimal = true
    compact()
    $('viewer').focus({ preventScroll: true })
    if (!cameraAvailable()) $('camCard').hidden = true
  })
  gestures(stage, {
    tap: () => {
      if (c.bare) reveal()
    },
    startPose: () => (tracker.running ? neutral() : stage.goal.slice()),
    adjust: () => show('settings', $('handle')),
    size,
    yaw,
    split,
    reset: () => center(!c.bare),
    move: (pose) => {
      if (tracker.running) tracker.stop('Kamera aus. Von Hand steuern.')
      c.eye = pose
      stage.move(pose, true)
      schedule()
    },
  })
  const initial = c.kind === 'custom' ? { ...c } : null
  if (initial) {
    c.kind = 'ball'
    c.name = 'Ball'
    c.modelURL = ''
    c.variant = ''
  }
  install(demo(c), c, false)
  full(c.bare, true)
  if (initial) loadModel(initial.modelURL, initial)
  else if (!stage.useGL && !c.bare) notify('Vereinfachte 3D-Ansicht. WebGL 2 ist nicht verfügbar.', 4900)
  if (c.bare && location.search.includes('holorender=1')) {
    // Frame capture without synthetic events. This narrow surface exposes
    // neither the camera feed nor the detector output.
    window.holoDuo = Object.freeze({
      setEye(x, y, z) {
        if (x == null) {
          stage.reset(true)
          return
        }
        if (![x, y, z].every(Number.isFinite) || z < 0.14 || z > 2)
          throw new RangeError('Ungültiger Blickpunkt')
        stage.move([x, y, z], true)
      },
      frame() {
        return stage.drawCount || 0
      },
    })
    window.__holoSetEye = window.holoDuo.setEye
  }
}
try {
  app()
} catch (error) {
  console.error('HoloDuo konnte nicht starten.', error)
  $('failure').hidden = false
  $('fatalText').textContent = 'Bitte öffne die vollständige HTML-Datei in einem aktuellen Browser.'
  on('retry', () => location.replace(location.pathname))
}
