import { gunzipSync } from 'fflate'
import { estimate } from './eyes.js'
import { nominalDistance, tiltEstimate } from './projection.js'
import { clamp } from './config.js'

export const cameraAvailable = () =>
  Boolean(window.isSecureContext && navigator.mediaDevices?.getUserMedia && window.Worker)
export const tiltAvailable = () => window.isSecureContext && typeof DeviceOrientationEvent !== 'undefined'

const fromBase64 = (text) => {
  const bin = atob(text)
  const bytes = new Uint8Array(bin.length)
  for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i)
  return gunzipSync(bytes)
}
const stopTracks = (stream) => stream?.getTracks().forEach((t) => t.stop())
const explain = (e) =>
  ({
    NotAllowedError:
      'Keine Kamerafreigabe. Du kannst weiterhin ziehen oder den Zugriff in den Website-Einstellungen erlauben.',
    NotFoundError: 'Keine Kamera gefunden. Ziehen funktioniert weiterhin.',
    NotReadableError: 'Die Kamera ist gerade belegt oder nicht erreichbar.',
    OverconstrainedError: 'Die Kamera unterstützt diese Einstellungen nicht.',
    AbortError: 'Der Browser hat den Kamerastart abgebrochen.',
  })[e?.name] || 'Kamera nicht verfügbar. Ziehe die Ansicht von Hand.'

function createTracker() {
  // Unpacked on explicit request only. No detector library, frame or model
  // needs to be fetched, and the worker only returns a pair midpoint and span.
  const packet = JSON.parse(document.getElementById('tracking-data').textContent)
  const url = URL.createObjectURL(new Blob([fromBase64(packet.script)], { type: 'text/javascript' }))
  let worker
  try {
    worker = new Worker(url, { name: 'HoloDuo – Blickpunkt' })
  } finally {
    URL.revokeObjectURL(url)
  }
  try {
    const graph = JSON.parse(new TextDecoder().decode(fromBase64(packet.graph)))
    const [weights, plain, simd] = ['weights', 'plain', 'simd'].map((name) => fromBase64(packet[name]).buffer)
    worker.postMessage({ graph, weights, plain, simd }, [weights, plain, simd])
    return worker
  } catch (e) {
    worker.terminate()
    throw e
  }
}

export class Tracking {
  constructor(config, events) {
    this.config = config
    this.events = events
    this.video = document.getElementById('feed')
    this.run = 0
    this.state = 'off'
    this.message = ''
    this.canvas = document.createElement('canvas')
    this.canvas.width = this.canvas.height = 128
    this.ctx = this.canvas.getContext('2d', { alpha: false, willReadFrequently: true })
    for (const event of ['pagehide', 'freeze']) window.addEventListener(event, () => this.shutdown())
    document.addEventListener('visibilitychange', () => {
      if (document.hidden) this.shutdown()
    })
  }
  get running() {
    return this.state !== 'off'
  }
  change(state, text = '') {
    if (this.state === state && this.message === text) return
    this.state = state
    this.message = text
    this.events.status(state, text)
  }
  shutdown() {
    if (this.running) this.stop('Die Kamera wurde im Hintergrund ausgeschaltet.')
  }
  stop(message = '') {
    this.run++
    clearTimeout(this.timeout)
    clearInterval(this.clock)
    this.worker?.terminate()
    this.worker = null
    stopTracks(this.stream)
    this.stream = null
    this.video.pause()
    this.video.srcObject = null
    this.ctx.clearRect(0, 0, 128, 128)
    this.reference = null
    this.raw = null
    this.backend = ''
    this.rate = 0
    this.cost = 0
    this.change('off', message)
    this.events.move(null)
  }
  calibrate() {
    if (!this.running) return
    this.raw = this.reference = null
    this.events.move(null)
  }
  center() {
    if (this.raw) this.reference = this.raw.slice()
    this.events.move(null)
  }
  async start() {
    if (this.running) return
    if (!cameraAvailable()) {
      this.change('off', 'Hier fehlt der Kamerazugriff. Öffne HoloDuo über HTTPS oder ziehe das Bild.')
      return
    }
    const run = ++this.run
    const current = () => this.run === run
    const fail = (text) => {
      if (current()) this.stop(text)
    }
    const watchdog = (ms, text) => {
      clearTimeout(this.timeout)
      this.timeout = setTimeout(() => fail(text), ms)
    }
    this.change('request', 'Warte auf Kamerafreigabe …')
    watchdog(45000, 'Keine Freigabe erhalten. Du kannst die Kamera erneut starten.')
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: {
          facingMode: { ideal: 'user' },
          width: { ideal: 640 },
          height: { ideal: 480 },
          frameRate: { ideal: 30 },
        },
        audio: false,
      })
      if (!current()) {
        stopTracks(stream)
        return
      }
      this.stream = stream
      const track = stream.getVideoTracks()[0]
      const disconnected = () => fail('Kamera getrennt. Du kannst weiterhin ziehen.')
      track.addEventListener('ended', disconnected, { once: true })
      stream.addEventListener('inactive', disconnected, { once: true })
      this.video.muted = true
      this.video.playsInline = true
      this.video.srcObject = stream
      this.change('loading', 'Starte lokale Erkennung …')
      watchdog(17000, 'Die Erkennung konnte nicht starten. Die Kamera ist aus.')
      await this.video.play()
      if (!current()) return
      const worker = (this.worker = createTracker())
      worker.onerror = (e) => {
        e.preventDefault()
        fail('Lokale Erkennung blockiert. Die Kamera ist aus.')
      }
      worker.onmessageerror = () => fail('Fehler beim Bildtransfer. Die Kamera ist aus.')
      let lastFrame = -1,
        count = 0,
        base = performance.now(),
        busy = false,
        aspect = 1,
        lastFace = 0
      const pump = () => {
        if (!current()) return
        if (track.readyState === 'ended' || stream.active === false) return disconnected()
        const video = this.video
        // A pending inference is not a missed face. A stalled worker is
        // handled separately by the stream watchdog.
        if (!busy && lastFace && performance.now() - lastFace > 850) {
          lastFace = 0
          this.raw = null
          this.change('seeking', 'Augen außerhalb des Bildes. Schaue zur Kamera oder ziehe von Hand.')
          this.events.move(null)
        }
        if (
          busy ||
          video.readyState < 2 ||
          !video.videoWidth ||
          !video.videoHeight ||
          lastFrame === video.currentTime
        )
          return
        const scale = 128 / Math.max(video.videoWidth, video.videoHeight)
        aspect = video.videoWidth / video.videoHeight
        const w = video.videoWidth * scale,
          h = video.videoHeight * scale
        lastFrame = video.currentTime
        try {
          this.ctx.fillStyle = '#777'
          this.ctx.fillRect(0, 0, 128, 128)
          this.ctx.drawImage(video, (128 - w) * 0.5, (128 - h) * 0.5, w, h)
          const bytes = this.ctx.getImageData(0, 0, 128, 128).data.buffer
          busy = true
          worker.postMessage(bytes, [bytes])
        } catch {
          fail('Das Kamerabild ist nicht lesbar. Die Kamera ist aus.')
        }
      }
      worker.onmessage = ({ data }) => {
        if (!current()) return
        if (data.failed) {
          fail('Erkennung fehlgeschlagen. Die Kamera wurde ausgeschaltet.')
          return
        }
        watchdog(7000, 'Keine neuen Kamerabilder. Die Kamera wurde ausgeschaltet.')
        if (data.ready) {
          this.backend = data.ready
          this.change('seeking', 'Suche Augen. Sieh gerade in die Kamera.')
          this.clock = setInterval(pump, 43)
          pump()
          return
        }
        busy = false
        const now = performance.now(),
          eye = estimate(data.face, aspect, this.config)
        this.cost = data.ms
        count++
        if (now - base > 850) {
          this.rate = Math.round((count * 1000) / (now - base))
          base = now
          count = 0
        }
        if (!eye) return
        if (this.raw && Math.hypot(eye[0] - this.raw[0], eye[1] - this.raw[1]) > 0.19 && now - lastFace < 210)
          return
        lastFace = now
        this.raw = eye
        if (!this.reference) this.reference = eye.slice()
        this.change('following', 'Augen erkannt')
        const [x, y, z] = this.reference
        this.events.move([eye[0] - x, eye[1] - y, clamp(nominalDistance + eye[2] - z, 0.22, 1.15)])
      }
    } catch (e) {
      fail(explain(e))
    }
  }
}

// A phone accelerometer measures the tilt of one half only. Never change the
// projection unless a person explicitly chooses to use this approximation.
export class Inclination {
  constructor(onChange) {
    this.version = 0
    this.running = false
    this.report = onChange
    this.cancel = () => {
      if (this.running) this.stop('Messung beendet.')
    }
    window.addEventListener('pagehide', this.cancel)
    document.addEventListener('visibilitychange', () => {
      if (document.hidden) this.cancel()
    })
  }
  stop(reason = '') {
    this.version++
    this.running = false
    this.value = null
    clearTimeout(this.watchdog)
    if (this.listener) window.removeEventListener('deviceorientation', this.listener)
    this.listener = null
    this.report(reason, null)
  }
  async start() {
    if (this.running) return
    if (!tiltAvailable()) {
      this.report('Kein Lagesensor verfügbar. Winkel manuell einstellen.', null)
      return
    }
    const version = ++this.version
    this.running = true
    this.report('Warte auf Messwert …', null)
    try {
      const permission = DeviceOrientationEvent.requestPermission
      if (typeof permission === 'function') {
        const result = await permission.call(DeviceOrientationEvent)
        if (version !== this.version) return
        if (result !== 'granted') return this.stop('Sensorzugriff abgelehnt. Winkel manuell einstellen.')
      }
      const timeout = () => {
        clearTimeout(this.watchdog)
        this.watchdog = setTimeout(() => this.stop('Keine Sensordaten. Winkel manuell einstellen.'), 4000)
      }
      timeout()
      let smooth = null
      this.listener = (e) => {
        if (version !== this.version || !Number.isFinite(e.beta) || !Number.isFinite(e.gamma)) return
        timeout()
        const sample = tiltEstimate(e.beta, e.gamma)
        if (sample == null) {
          this.value = null
          smooth = null
          this.report('Keine geeignete Neigung. Untere Hälfte flach auflegen oder manuell einstellen.', null)
          return
        }
        smooth = smooth === null ? sample : smooth * 0.8 + sample * 0.2
        this.value = Math.round(smooth)
        this.report('Geschätzt: ' + this.value + '°', this.value)
      }
      window.addEventListener('deviceorientation', this.listener)
    } catch {
      if (this.version === version) this.stop('Kein Zugriff auf den Lagesensor.')
    }
  }
}
