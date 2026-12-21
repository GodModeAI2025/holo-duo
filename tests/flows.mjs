import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import validator from 'gltf-validator'
import { PNG } from 'pngjs'
import jsQR from 'jsqr'
import { unzipSync } from 'fflate'
import { inspectGLB } from '../src/models.js'
import { placement } from './xr.mjs'

const selected = async (el, sel) => assert.equal(await el(sel).getAttribute('aria-pressed'), 'true', sel)
const text = async (el, sel, match) => {
  const node = el(sel)
  if (!match.test(await node.textContent()))
    await node.filter({ hasText: match }).waitFor({ state: 'attached', timeout: 4500 })
  assert.match(await node.textContent(), match)
}
const clip = (bytes) => bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength)
const drag = async (p, x, y, toX, toY) => {
  await p.mouse.move(x, y)
  await p.mouse.down()
  await p.mouse.move(toX, toY, { steps: 10 })
  await p.mouse.up()
}
const inputURL = async (page, key, value) =>
  page.waitForFunction(([k, v]) => new URLSearchParams(location.search).get(k) === v, [key, value])

function centered(f) {
  assert.ok(f.total > 5200)
  assert.ok(f.l > 0 && f.t > 0 && f.r < f.width - 1 && f.b < f.height - 1)
  assert.ok(Math.abs(f.mean - f.width * 0.5) < 2)
}
async function entry({ go, el, home, ball, page, pixels, snap, click, record }) {
  await go(home + 'test.html' + ball)
  assert.equal(new URL(page.url()).search, ball)
  await selected(el, '[data-mode=duo]')
  assert.equal(await el('#panel').isVisible(), false)
  assert.equal(await el('#angleRead').textContent(), '110°')
  assert.equal(await el('#modelName').textContent(), 'Ball')
  const frame = await pixels('duo')
  centered(frame)
  assert.ok(frame.seam[0] > 100 && Math.abs(frame.seam[0] - frame.seam[1]) < 4)
  const menu = await el('#camCard').boundingBox()
  const rect = await el('#viewer').boundingBox()
  assert.ok((frame.b * rect.height) / frame.height < menu.y)
  await snap('duo')
  await click('#adjust')
  const miniature = await pixels('miniature')
  assert.ok(miniature.total > 3500)
  const r = await el('#viewer').boundingBox(),
    panel = await el('dialog').boundingBox()
  assert.ok(r.y + r.height <= panel.y + 1 || r.x + r.width <= panel.x + 1)
  await snap('settings')
  await page.keyboard.press('Escape')
  assert.equal(await page.evaluate(() => document.activeElement.id), 'adjust')
  assert.equal((await pixels('restored')).hash, frame.hash)
  await click('[data-mode=vorschau]')
  const flat = await pixels('preview')
  centered(flat)
  assert.ok(Math.abs(flat.b - flat.t - (flat.r - flat.l)) < 3)
  await snap('preview')
  await click('#manual')
  await drag(page, 180, 405, 258, 423)
  assert.ok((await pixels('afterDrag')).mean < flat.mean - 4)
  await click('#center')
  await page.waitForTimeout(550)
  assert.equal((await pixels('reset')).hash, flat.hash)
  await el('#viewer').focus()
  await page.keyboard.press('ArrowLeft')
  assert.ok((await pixels('afterArrow')).mean > flat.mean + 2)
  await page.keyboard.press('Home')
  await page.waitForTimeout(540)
  await page.keyboard.press('+')
  assert.ok((await pixels('grow')).total > flat.total)
  await click('[data-mode=fenster]')
  await selected(el, '[data-mode=fenster]')
  assert.ok((await pixels('window')).b > flat.b)
  await page.emulateMedia({ colorScheme: 'dark' })
  await snap('dark')
  record('project', await el('.utilities a').getAttribute('href'))
  assert.equal(await el('.utilities a').getAttribute('href'), 'https://github.com/GodModeAI2025/holo-duo')
}

async function settings({ go, el, home, ball, page, pixels, snap, click, record }) {
  await go(home + ball)
  const handle = await el('#handle').boundingBox()
  await drag(page, handle.x + 22, handle.y + 22, handle.x + 22, handle.y - 90)
  await inputURL(page, 'holoteilung', '0.375')
  const pos = await el('#handle').boundingBox()
  assert.ok(Math.abs(pos.y + pos.height * 0.5 - 338) < 1)
  await el('#handle').press('ArrowDown')
  await inputURL(page, 'holoteilung', '0.385')
  await click('#adjust')
  for (const angle of [90, 100, 110, 120, 135]) {
    await click('[data-angle="' + angle + '"]')
    await text(el, '#angleVal', new RegExp(angle + '°'))
    await selected(el, '[data-angle="' + angle + '"]')
  }
  await el('#angle').press('ArrowRight')
  await text(el, '#angleVal', /136°/)
  await el('#axis').selectOption('hoch')
  await el('#split').press('ArrowRight')
  await text(el, '#splitTitle', /links/)
  await click('#line')
  await click('#grid')
  await click('#calibration summary')
  await el('#metric').fill('246.5')
  await el('#metric').press('Tab')
  await el('#ipd').press('ArrowRight')
  await el('#fov').press('ArrowRight')
  await click('#done')
  await inputURL(page, 'augenabstand', '64')
  assert.equal(await el('#handle').isVisible(), false)
  const q = new URL(page.url()).searchParams
  for (const [k, v] of Object.entries({
    bildwinkel: 63,
    holopx: 0.1812,
    raster: 0,
    linie: 0,
    knick: 136,
    holoteilung: 0.39,
  }))
    assert.equal(q.get(k), String(v), k)
  assert.equal(q.get('achse'), 'hoch')
  const panel = await pixels('book')
  await page.reload()
  await page.waitForFunction(() => document.querySelector('#display')?.width > 300)
  assert.equal((await pixels('reload')).hash, panel.hash)
  await click('#adjust')
  await click('#line')
  await click('#grid')
  await click('#done')
  await snap('book')
  const newHandle = await el('#handle').boundingBox()
  assert.ok(Math.abs(newHandle.x + newHandle.width / 2 - 530) < 1)
  await drag(page, newHandle.x + 22, newHandle.y + 22, newHandle.x + 165, newHandle.y + 22)
  await inputURL(page, 'holoteilung', '0.495')
  await click('#adjust')
  await click('#reset')
  await text(el, '#angleVal', /110°/)
  assert.equal(await el('#auto').isChecked(), true)
  await click('#done')
  await selected(el, '[data-mode=vorschau]')
  await click('#about')
  await click('#license summary')
  await text(el, '.licenses', /BlazeFace/)
  await click('#helpTest')
  await page.waitForFunction(() => /Bilder\/s/.test(document.querySelector('#data').textContent))
  const data = record('report', (await downloadForReport(page, click)).toString())
  assert.match(data, /Browsertest/)
  assert.match(data, /1360/)
  assert.doesNotMatch(data, /\.glb|holoauge|file:\/\//)
  await click('#copyReport')
  await text(el, '#diagInfo', /kopiert|markiert/)
  assert.match(await page.evaluate(() => window.copied), /HoloDuo · Browsertest/)
  await click('#goSettings')
  await text(el, '#panelTitle', /Projektion/)
  await click('#done')
}
async function downloadForReport(page, click) {
  const [file] = await Promise.all([page.waitForEvent('download'), click('#saveReport')])
  return readFile(await file.path())
}

async function offline({ go, el, file, ball, page, pixels, click, context, snap }) {
  await context.setOffline(true)
  await go(file + ball)
  centered(await pixels('local'))
  await click('#select')
  await click('[data-kind=part]')
  await click('[data-handle=kurz]')
  await click('[data-base=rund]')
  await click('[data-finish="Edelstahl matt"]')
  await snap('standalone')
  await click('#chooseShare')
  const code = await el('#link').inputValue()
  assert.match(decodeURIComponent(code), /rund/)
  assert.match(decodeURIComponent(code), /kurz/)
  await click('#close')
  await click('#select')
  await click('[data-kind=ball]')
  await click('[data-color=Kobalt]')
  await text(el, '#colorText', /Kobalt/)
  await click('#configPaste summary')
  await el('#paste').fill(code)
  await click('#applyCode')
  await text(el, '#modelName', /Teil/)
  await click('#select')
  for (const sel of [
    '[data-kind=part]',
    '[data-handle=kurz]',
    '[data-base=rund]',
    '[data-finish="Edelstahl matt"]',
  ])
    await selected(el, sel)
  await click('#selected')
  await click('#expand')
  await page.waitForFunction(() => document.body.classList.contains('full'))
  for (const key of ['#adjust', '#about', '#camera', '#handle', '#modes'])
    assert.equal(await el(key).isVisible(), false, key)
  await snap('full')
  await click('#exit')
  await page.waitForFunction(() => !document.body.classList.contains('full'))
  await el('#adjust').waitFor({ state: 'visible' })
  await snap('restored')
}

export const tests = {
  start: { fn: entry },
  settings: { fn: settings, width: 1360, height: 900 },
  offline: { fn: offline, width: 669, height: 951 },
}

// Alter the metadata of the browser's own GLB export. Its actual binary
// geometry is unchanged and is loaded by the regular file picker.
function edited(buffer, change) {
  const meta = inspectGLB(clip(buffer))
  change(meta)
  const json = JSON.stringify(meta)
  const padding = ' '.repeat((4 - (Buffer.byteLength(json) % 4)) % 4)
  const head = Buffer.from(buffer.subarray(0, 20))
  const rest = buffer.subarray(20 + buffer.readUInt32LE(12))
  const bytes = Buffer.from(json + padding)
  head.writeUInt32LE(20 + bytes.length + rest.length, 8)
  head.writeUInt32LE(bytes.length, 12)
  return Buffer.concat([head, bytes, rest])
}
const variantFile = (glb) =>
  edited(glb, (meta) => {
    meta.extensionsUsed = [...new Set([...(meta.extensionsUsed || []), 'KHR_materials_variants'])]
    meta.extensions = { ...meta.extensions, KHR_materials_variants: { variants: [{ name: 'Tiefblau' }] } }
    const material =
      meta.materials.push({
        name: 'Blau',
        pbrMetallicRoughness: {
          baseColorFactor: [0.005, 0.014, 1, 1],
          metallicFactor: 0.04,
          roughnessFactor: 0.3,
        },
      }) - 1
    for (const mesh of meta.meshes)
      for (const p of mesh.primitives)
        p.extensions = {
          ...p.extensions,
          KHR_materials_variants: { mappings: [{ material, variants: [0] }] },
        }
  })

async function exchange({ el, go, download, click, page, snap, record, pixels, ball }) {
  await go('https://demo.example.org/duo/test.html' + ball + '#discard')
  await click('#share')
  const url = await el('#link').inputValue()
  assert.equal(url, 'https://demo.example.org/duo/' + ball)
  const bytes = await el('#qr').evaluate((c) => c.toDataURL().split(',')[1])
  const qr = PNG.sync.read(Buffer.from(bytes, 'base64'))
  const decoded = jsQR(new Uint8ClampedArray(qr.data), qr.width, qr.height)
  assert.equal(record('decoded', decoded?.data), url)
  await snap('qr')
  await click('#copy')
  await text(el, '#shareStatus', /kopiert|markiert/)
  assert.equal(await page.evaluate(() => window.copied), url)
  const png = PNG.sync.read(await download('#png'))
  assert.deepEqual([png.width, png.height], [390, 844])
  const middle = (422 * 390 + 195) * 4
  assert.ok(png.data[middle] > 200 && png.data[middle + 2] < 165)
  const glb = await download('#glb')
  const { issues } = await validator.validateBytes(new Uint8Array(glb))
  record('validator', issues)
  assert.equal(issues.numErrors, 0)
  const meta = inspectGLB(clip(glb))
  assert.equal(meta.materials[0].name, 'Orange')
  assert.equal(meta.meshes.length, 1)
  const zip = unzipSync(await download('#usdz'))
  const entries = record('USDZ', Object.keys(zip))
  const root = entries.find((x) => x.endsWith('.usda'))
  assert.ok(root)
  const assets = entries
    .filter((k) => /\.usd[ac]?$/.test(k))
    .map((k) => Buffer.from(zip[k]).toString('utf8'))
    .join('\n')
  assert.match(assets, /#usda/)
  assert.match(assets, /def Mesh/)
  assert.match(assets, /faceVertexIndices/)
  await click('#close')
  await click('#select')
  const file = async (name, buffer) => {
    const [dialog] = await Promise.all([page.waitForEvent('filechooser'), click('#openFile')])
    await dialog.setFiles({ name, buffer, mimeType: 'model/gltf-binary' })
  }
  await file('fehler.glb', Buffer.from('bad data'))
  await text(el, '#fileInfo', /GLB-Datei/)
  await text(el, '#modelName', /Ball/)
  await file(
    'fremd.glb',
    edited(glb, (x) => (x.images = [{ uri: 'https://example.net/fremd.png' }]))
  )
  await text(el, '#fileInfo', /Offline-Betrieb/)
  await text(el, '#modelName', /Ball/)
  await file('Nur hier.glb', variantFile(glb))
  await el('#panel').waitFor({ state: 'hidden' })
  await text(el, '#modelName', /Nur hier/)
  const before = await pixels('beforeMaterial')
  await click('#select')
  await el('#variant').selectOption({ label: 'Tiefblau' })
  await click('#selected')
  assert.notEqual((await pixels('afterMaterial')).hash, before.hash)
  await snap('custom')
  assert.ok(!page.url().includes('Nur'))
  await click('#share')
  assert.equal(await el('#sharedLink').isVisible(), false)
  assert.equal(await el('#localOnly').isVisible(), true)
  const own = await download('#glb')
  assert.equal(inspectGLB(clip(own)).materials[0].name, 'Blau')
  assert.equal((await validator.validateBytes(new Uint8Array(own))).issues.numErrors, 0)
  await click('#close')
  await page.route('**/modell/blau.glb', (r) =>
    r.fulfill({ body: variantFile(glb), contentType: 'model/gltf-binary' })
  )
  await go('https://demo.example.org/duo/?glb=modell%2Fblau.glb&name=Kugel&variante=Tiefblau')
  await page.waitForFunction(() => document.getElementById('modelName').textContent === 'Kugel')
  await click('#select')
  assert.equal(await el('#variant').inputValue(), 'Tiefblau')
  await click('#close')
  await go('https://demo.example.org/duo/?glb=https%3A%2F%2Fexample.net%2Fangabe.glb')
  await text(el, '#notice', /nicht automatisch/)
  centered(await pixels('fallback'))
}

tests.exchange = { fn: exchange }

async function camera({ page, el, go, click, record, portrait, snap, pixels, file }) {
  await page.addInitScript(
    (src) => {
      let grant
      window.starts = 0
      window.variant = 'decline'
      Object.defineProperty(navigator, 'mediaDevices', {
        value: {
          getUserMedia: async (options) => {
            window.starts++
            window.constraints = options
            if (window.variant === 'decline') throw new DOMException('Denied', 'NotAllowedError')
            const c = document.createElement('canvas'),
              g = c.getContext('2d')
            c.width = 640
            c.height = 480
            const pic = new Image()
            if (src) {
              pic.src = 'data:image/jpeg;base64,' + src
              await pic.decode()
            }
            const draw = () => {
              g.fillStyle = '#787878'
              g.fillRect(0, 0, 640, 480)
              if (src && !window.missing) g.drawImage(pic, 120 + (window.dx || 0), 0, 400, 500)
            }
            draw()
            const stream = (window.fake = c.captureStream(28))
            const clock = setInterval(() => (stream.active ? draw() : clearInterval(clock)), 34)
            if (window.variant === 'late') await new Promise((r) => (grant = r))
            return stream
          },
        },
      })
      window.releaseCamera = () => grant()
    },
    portrait?.toString('base64') || ''
  )
  const state = async (key) =>
    page.waitForFunction((k) => document.querySelector('#live').dataset.state === k, key)
  const stopped = async () =>
    page.waitForFunction(
      () => window.fake.getTracks()[0].readyState === 'ended' && !document.querySelector('#feed').srcObject
    )
  await go(file)
  assert.equal(await page.evaluate(() => window.starts), 0)
  await click('#camera')
  await state('off')
  await text(el, '#notice', /Keine Kamerafreigabe/)
  assert.equal(await page.evaluate(() => window.constraints.audio), false)
  await page.evaluate(() => (window.variant = 'late'))
  await click('#camera')
  await state('request')
  await page.waitForFunction(() => !!window.fake)
  await click('#camera')
  await page.evaluate(() => {
    window.releaseCamera()
    window.variant = 'normal'
  })
  await stopped()
  await click('#camera')
  await state(portrait ? 'following' : 'seeking')
  await snap('active')
  const a = await pixels('centered')
  if (portrait) {
    await page.evaluate(() => (window.dx = -98))
    await page.waitForTimeout(1000)
    const b = await pixels('moved')
    assert.ok(b.mean > a.mean + 25)
    await snap('following')
    await click('#diagnose')
    await page.waitForFunction(() =>
      /WebAssembly|JavaScript/.test(document.querySelector('#data').textContent)
    )
    const data = record('diagnosis', await el('#data').innerText())
    assert.ok(!data.includes('holoauge'))
    await click('#close')
    await click('#share')
    assert.doesNotMatch(await el('#link').inputValue(), /holoauge/)
    await click('#close')
    await page.evaluate(() => (window.missing = true))
    await state('seeking')
    await page.waitForTimeout(600)
    assert.ok(Math.abs((await pixels('lost')).mean - a.mean) < 1)
    await snap('missing')
    await page.evaluate(() => (window.missing = false))
    await state('following')
    await click('#center')
    await page.waitForTimeout(530)
    assert.ok(Math.abs((await pixels('recentered')).mean - a.mean) < 2)
    await page.evaluate(() => (window.dx = 30))
    await page.waitForTimeout(640)
    await drag(page, 195, 350, 240, 350)
    await stopped()
    await click('#share')
    const settings = await el('#link').inputValue()
    const [x, y, z] = new URLSearchParams(settings.slice(settings.indexOf('?')))
      .get('holoauge')
      .split(',')
      .map(Number)
    assert.ok(Math.abs(x + (0.34 * 45) / 390) < 1e-4)
    assert.equal(y, 0)
    assert.equal(z, 0.42)
    await click('#close')
    await click('#camera')
    await state('following')
  }
  await click('#camera')
  await stopped()
  await click('#camera')
  await state(portrait ? 'following' : 'seeking')
  await page.evaluate(() => window.fake.getVideoTracks()[0].stop())
  await stopped()
  await text(el, '#notice', /Kamera getrennt/)
  await click('#camera')
  await state(portrait ? 'following' : 'seeking')
  await page.evaluate(() => window.dispatchEvent(new Event('pagehide')))
  await stopped()
  await state('off')
  record('starts', await page.evaluate(() => window.starts))
}
async function capture({ go, el, click, page, snap, record }) {
  await go()
  await click('#camera')
  await page.waitForFunction(() => document.querySelector('#live').dataset.state === 'following')
  const frame = record(
    'stream',
    await page.evaluate(() => {
      const video = document.querySelector('#feed')
      const s = video.srcObject
      window.captureTrack = s.getVideoTracks()[0]
      return [video.videoWidth, video.videoHeight, s.getVideoTracks().length, s.getAudioTracks().length]
    })
  )
  assert.deepEqual(frame, [640, 480, 1, 0])
  await snap('found')
  await click('#expand')
  await el('#quietOff').waitFor({ state: 'visible' })
  await click('#quietOff')
  await page.waitForFunction(() => window.captureTrack.readyState === 'ended')
  await click('#exit')
  await el('#camera').waitFor({ state: 'visible' })
  await text(el, '#camLabel', /^Kamera ein$/)
}
tests.camera = { fn: camera }
if (process.env.HOLO_TEST_VIDEO) tests.capture = { fn: capture, only: ['chromium'], width: 1360, height: 900 }

async function folded({ go, el, page, click, snap, record, pixels }) {
  await page.addInitScript(() => {
    const device = (window.mockHinge = new EventTarget())
    device.segments = [
      { x: 0, y: 0, width: 669, height: 462 },
      { x: 0, y: 480, width: 669, height: 471 },
    ]
    Object.defineProperty(window, 'viewport', { value: device, configurable: true })
    const posture = new EventTarget()
    posture.type = 'folded'
    Object.defineProperty(navigator, 'devicePosture', { value: posture, configurable: true })
    Object.defineProperty(window, 'DeviceOrientationEvent', {
      value: class {
        static async requestPermission() {
          return 'granted'
        }
      },
    })
  })
  await go()
  await selected(el, '[data-mode=duo]')
  assert.equal(await el('#handle').isVisible(), false)
  const horizontal = await pixels('folded')
  assert.ok(horizontal.seam.every((k) => k === 0))
  await snap('gap')
  await click('#adjust')
  assert.equal(await el('#split').isDisabled(), true)
  assert.equal(await el('#direction').isVisible(), false)
  await text(el, '#splitVal', /49,5/)
  assert.ok((await el('#panel').boundingBox()).y >= 480)
  await snap('stackedDialog')
  await click('#measurement summary')
  await click('#measure')
  await page.evaluate(() => {
    const e = new Event('deviceorientation')
    e.beta = 70
    e.gamma = 0
    window.dispatchEvent(e)
  })
  await text(el, '#adopt', /110°/)
  await click('#adopt')
  await text(el, '#tiltResult', /übernommen/)
  await click('#calibration summary')
  assert.ok(Math.abs(+(await el('#metric').inputValue()) - 111.1) < 0.1)
  await click('#done')
  await click('#diagnose')
  await text(el, '#data', /669 × 462 \/ 669 × 471/)
  await click('#close')
  await page.setViewportSize({ width: 951, height: 669 })
  await page.evaluate(() => {
    window.mockHinge.segments = [
      { x: 0, y: 0, width: 480, height: 669 },
      { x: 495, y: 0, width: 456, height: 669 },
    ]
    window.mockHinge.dispatchEvent(new Event('segmentschange'))
  })
  const frame = await pixels('book')
  assert.ok(Math.abs(frame.mean - (480 + 495) / 2) < 1)
  assert.equal(frame.r - frame.l + 1 - frame.seam[1], 15)
  const clear = async () =>
    page.evaluate(() =>
      Array.from(document.querySelectorAll('button,a,dialog[open]'))
        .filter((node) => {
          const r = node.getBoundingClientRect()
          return r.width > 0 && r.left < 495 && r.right > 480
        })
        .map((el) => el.id || el.className)
    )
  assert.deepEqual(await clear(), [])
  await snap('book')
  await click('#diagnose')
  assert.deepEqual(await clear(), [])
  await snap('bookDialog')
  const rendered = record('data', await el('#data').innerText())
  assert.match(rendered, /480 × 669 \/ 456 × 669/)
  await click('#close')
  await page.evaluate(() => {
    navigator.devicePosture.type = 'continuous'
    navigator.devicePosture.dispatchEvent(new Event('change'))
  })
  await selected(el, '[data-mode=vorschau]')
  const flat = await pixels('flat')
  assert.ok(Math.abs(flat.b - flat.t - flat.r + flat.l) < 3)
}
async function software({ page, go, el, click, snap, pixels, ball, file }) {
  await page.addInitScript(() => {
    const original = HTMLCanvasElement.prototype.getContext
    HTMLCanvasElement.prototype.getContext = function (name, ...args) {
      return name.startsWith('webgl') ? null : original.call(this, name, ...args)
    }
  })
  await go(file + ball)
  assert.equal(await el('#software').isVisible(), true)
  const frame = await pixels('software')
  centered(frame)
  assert.ok(frame.seam[0] > 100)
  await snap('simple')
  await drag(page, 185, 380, 284, 386)
  assert.notEqual((await pixels('gesture')).hash, frame.hash)
  await click('#select')
  await click('[data-kind=part]')
  await click('#selected')
  const part = await pixels('cpu-part')
  assert.ok(part.total > 5000)
  await click('#diagnose')
  await text(el, '#data', /CPU/)
}
async function lifecycle({ page, go, el, click, pixels, snap, ball, home, record }) {
  await go(home + ball + '&holorender=1')
  assert.equal(await el('#bar').isVisible(), false)
  const start = await pixels('clean')
  centered(start)
  await page.evaluate(() => window.holoDuo.setEye(0.095, 0, 0.42))
  const moved = await pixels('side')
  assert.ok(moved.mean < start.mean)
  await page.evaluate(() => window.holoDuo.setEye(null))
  assert.equal((await pixels('back')).hash, start.hash)
  const count = await page.evaluate(() => window.holoDuo.frame())
  await page.waitForTimeout(320)
  assert.equal(record('idle', await page.evaluate(() => window.holoDuo.frame())), count)
  await page.keyboard.press('Escape')
  await el('#adjust').waitFor({ state: 'visible' })
  const supported = await page.evaluate(() => {
    window.lost = document.getElementById('display').getContext('webgl2')?.getExtension('WEBGL_lose_context')
    if (window.lost) window.lost.loseContext()
    return !!window.lost
  })
  assert.equal(supported, true)
  await el('#software').waitFor({ state: 'visible' })
  centered(await pixels('lost'))
  await snap('lost')
  await page.evaluate(() => window.lost.restoreContext())
  await el('#display').waitFor({ state: 'visible' })
  centered(await pixels('restored'))
  await click('#select')
  await click('[data-color=Mint]')
  await click('#selected')
  assert.notEqual((await pixels('mint')).hash, start.hash)
}
async function deniedXR({ page, go, click, el, pixels }) {
  await page.addInitScript(() => {
    Object.defineProperty(navigator, 'xr', {
      value: {
        isSessionSupported: async (type) => type === 'immersive-ar',
        requestSession: async () => {
          throw new DOMException('Denied', 'NotAllowedError')
        },
      },
    })
  })
  await go()
  await click('#share')
  await click('#ar')
  await text(el, '#notice', /AR nicht gestartet/)
  const a = await pixels('denied')
  centered(a)
  await drag(page, 155, 400, 231, 421)
  assert.ok((await pixels('stillActive')).mean < a.mean)
}
tests.folded = { fn: folded, width: 669, height: 951 }
tests.simple = { fn: software }
tests.lifecycle = { fn: lifecycle, only: ['chromium'] }
tests.xr = { fn: deniedXR, only: ['chromium'] }
tests.placement = { fn: placement, only: ['chromium'] }

// axe cannot determine the background behind translucent controls over a canvas.
// Remove only the text fill for one frame and measure the actual composite
// directly beneath each changed glyph pixel, using the specified foreground.
async function measureLabels(page) {
  const keys = [
    '#about span:last-child',
    '[data-mode="vorschau"]',
    '[data-mode="fenster"]',
    '#cameraTitle',
    '#cameraHelp',
    '#modelName',
    '#angleRead',
  ]
  const labels = await page.evaluate(
    (keys) =>
      keys.map((selector) => {
        const node = document.querySelector(selector)
        const { x, y, right, bottom } = node.getBoundingClientRect()
        const rgb = getComputedStyle(node)
          .color.match(/[0-9.]+/g)
          .map(Number)
        return {
          selector,
          rgb,
          x: Math.floor(x),
          y: Math.floor(y),
          right: Math.ceil(right),
          bottom: Math.ceil(bottom),
        }
      }),
    keys
  )
  const capture = async () => PNG.sync.read(await page.screenshot({ animations: 'disabled', scale: 'css' }))
  const shown = await capture()
  const style = await page.addStyleTag({
    content: keys.join(',') + '{-webkit-text-fill-color:transparent!important}',
  })
  const bg = await capture()
  await style.evaluate((el) => el.remove())
  const luminance = (rgb) =>
    rgb.slice(0, 3).reduce((sum, value, i) => {
      const c = value / 255
      return sum + [0.2126, 0.7152, 0.0722][i] * (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4)
    }, 0)
  return labels.map(({ selector, rgb, x, y, right, bottom }) => {
    assert.equal(rgb.length, 3)
    const light = luminance(rgb)
    let min = Infinity,
      samples = 0
    for (let j = y; j < bottom; j++)
      for (let i = x; i < right; i++) {
        const n = (j * shown.width + i) * 4
        if (![0, 1, 2].some((offset) => Math.abs(shown.data[n + offset] - bg.data[n + offset]) >= 12))
          continue
        samples++
        const shade = luminance([...bg.data.subarray(n, n + 3)])
        min = Math.min(min, (Math.max(light, shade) + 0.05) / (Math.min(light, shade) + 0.05))
      }
    assert.ok(samples > 15 && min >= 4.5, JSON.stringify({ selector, samples, min }))
    return { selector, samples, minimum: Math.floor(min * 100) / 100 }
  })
}
async function access({ page, go, el, click, ball, home, record, snap }) {
  await go(home + ball)
  await page.evaluate(await readFile('node_modules/axe-core/axe.min.js', 'utf8'))
  const problems = []
  async function check(id) {
    const report = await page.evaluate(async () => {
      const result = await window.axe.run(document, {
        runOnly: { type: 'tag', values: ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'] },
      })
      return {
        pass: result.passes.length,
        incomplete: result.incomplete.map((x) => x.id),
        violations: result.violations.map((r) => [
          r.id,
          r.impact,
          r.nodes.map((n) => [n.target, n.failureSummary]),
        ]),
      }
    })
    if (id === 'light' || id === 'dark') report.composite = await measureLabels(page)
    record(id, report)
    if (report.violations.length) problems.push([id, report.violations.map((r) => r[0])])
  }
  for (const colorScheme of ['light', 'dark']) {
    await page.emulateMedia({ colorScheme, reducedMotion: 'reduce' })
    await check(colorScheme)
    for (const [tab, button] of Object.entries({
      choose: '#select',
      settings: '#adjust',
      sharing: '#share',
      diagnostics: '#diagnose',
      help: '#about',
    })) {
      await click(button)
      if (tab === 'choose') await click('[data-kind=part]')
      if (tab === 'settings') await click('#calibration summary')
      if (tab === 'help') await click('#license summary')
      await check(colorScheme + '-' + tab)
      await page.keyboard.press('Escape')
      assert.equal(await page.evaluate(() => document.activeElement.id), button.slice(1))
    }
    await click('#select')
    await click('[data-kind=ball]')
    await click('#selected')
  }
  await el('#about').focus()
  await page.keyboard.press('Enter')
  await page.keyboard.press('Shift+Tab')
  assert.equal(
    await page.evaluate(() => document.activeElement === document.querySelector('#license summary')),
    true
  )
  await snap('focus')
  await page.keyboard.press('Tab')
  assert.equal(await page.evaluate(() => document.activeElement.id), 'close')
  await page.keyboard.press('Escape')
  assert.deepEqual(problems, [])
}

async function responsiveness({ page, go, click, home, ball, record, snap }) {
  await go(home + ball)
  const cases = []
  for (const [width, height] of [
    [320, 568],
    [375, 667],
    [390, 844],
    [466, 678],
    [550, 320],
    [640, 360],
    [669, 951],
    [732, 844],
    [733, 844],
    [768, 1024],
    [820, 900],
    [844, 390],
    [870, 590],
    [871, 780],
    [951, 669],
    [1024, 768],
    [1360, 900],
  ]) {
    await page.setViewportSize({ width, height })
    for (const size of [100, 135]) {
      await page.evaluate((n) => (document.documentElement.style.fontSize = (16 * n) / 100 + 'px'), size)
      await page.evaluate(
        () => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(() => r())))
      )
      const result = await page.evaluate(() => {
        const errors = []
        const selector = ':is(button,.icon,a)[aria-label],.ui button'
        const controls = Array.from(document.querySelectorAll(selector)).filter(
          (el) => el.offsetWidth && el.offsetHeight
        )
        for (const el of controls) {
          const box = el.getBoundingClientRect()
          const target = document.elementFromPoint(box.x + box.width / 2, box.y + box.height / 2)
          const id = el.id || el.dataset.mode || el.innerText || el.title
          if (!el.contains(target)) errors.push([id, 'blocked', target?.id || target?.outerHTML.slice(0, 40)])
          if (
            box.left < -0.5 ||
            box.right > innerWidth + 0.5 ||
            box.top < -0.5 ||
            box.bottom > innerHeight + 0.5
          )
            errors.push([id, 'viewport'])
          if (el.scrollWidth > el.clientWidth + 1 && el.id !== 'select')
            errors.push([id, 'overflow', el.scrollWidth - el.clientWidth])
        }
        const rects = Array.from(document.querySelectorAll('#bar>*,#camCard,#dock,#handle'))
          .map((el) => [el.id || el.className, el.getBoundingClientRect()])
          .filter((p) => p[1].width)
        for (let n = 0; n < rects.length; n++)
          for (const [id, b] of rects.slice(n + 1)) {
            const [label, a] = rects[n]
            if (
              Math.min(a.right, b.right) - Math.max(a.left, b.left) > 1 &&
              Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top) > 1
            )
              errors.push([label, id, 'overlap'])
          }
        return { controls: controls.length, errors }
      })
      if (result.errors.length) await snap(width + '-' + size)
      cases.push({ width, height, size, ...result })
    }
  }
  record('cases', cases)
  assert.deepEqual(
    cases.filter((c) => c.errors.length).map((x) => [x.width, x.size]),
    []
  )
}
tests.access = { fn: access, only: ['chromium', 'webkit'] }
tests.layout = { fn: responsiveness, width: 1360, height: 900 }

function textured(buffer) {
  const png = new PNG({ width: 8, height: 8 })
  for (let i = 0; i < 64; i++) {
    png.data[4 * i] = 12
    png.data[4 * i + 1] = 230
    png.data[4 * i + 2] = 92
    png.data[4 * i + 3] = 255
  }
  const bytes = PNG.sync.write(png)
  const extra = Buffer.concat([bytes, Buffer.alloc((4 - (bytes.length % 4)) % 4)])
  const changed = edited(buffer, (meta) => {
    const offset = buffer.length - (28 + buffer.readUInt32LE(12))
    const bufferView = meta.bufferViews.push({ buffer: 0, byteOffset: offset, byteLength: bytes.length }) - 1
    meta.buffers[0].byteLength = offset + extra.length
    meta.images = [{ bufferView, mimeType: 'image/png' }]
    meta.textures = [{ source: 0 }]
    meta.materials[0].pbrMetallicRoughness.baseColorTexture = { index: 0 }
    meta.materials[0].pbrMetallicRoughness.baseColorFactor = [1, 1, 1, 1]
  })
  const result = Buffer.concat([changed, extra])
  result.writeUInt32LE(result.length, 8)
  const lengthAt = 20 + result.readUInt32LE(12)
  result.writeUInt32LE(result.readUInt32LE(lengthAt) + extra.length, lengthAt)
  return result
}
async function texture({ page, go, file, click, download, el, snap, record, context, name, pixels }) {
  await context.setOffline(true)
  await go(file)
  await click('#share')
  const glb = textured(await download('#glb'))
  assert.equal((await validator.validateBytes(new Uint8Array(glb))).issues.numErrors, 0)
  await click('#close')
  await page.evaluate((arr) => {
    const list = new DataTransfer()
    list.items.add(new File([Uint8Array.from(arr)], 'Farbprobe.glb', { type: 'model/gltf-binary' }))
    for (const action of ['dragenter', 'dragover', 'drop'])
      window.dispatchEvent(new DragEvent(action, { dataTransfer: list, cancelable: true, bubbles: true }))
  }, Array.from(glb))
  await text(el, '#modelName', /Farbprobe/)
  if (name === 'chromium') {
    const first = await pixels('textured')
    for (let i = 1; i <= 2; i++) {
      await page.evaluate(() => {
        window.loss = document
          .getElementById('display')
          .getContext('webgl2')
          .getExtension('WEBGL_lose_context')
        window.loss.loseContext()
      })
      await el('#software').waitFor({ state: 'visible' })
      assert.ok((await pixels('temporary' + i)).total > 10000)
      await page.evaluate(() => window.loss.restoreContext())
      await el('#display').waitFor({ state: 'visible' })
      assert.equal((await pixels('recovered' + i)).hash, first.hash)
      assert.equal(
        await page.evaluate(() => document.getElementById('display').getContext('webgl2').getError()),
        0
      )
    }
  }
  await click('#share')
  const png = PNG.sync.read(await download('#png'))
  // A specular highlight can cover the centre. Verify the whole silhouette.
  let green = 0
  for (let k = 0; k < png.data.length; k += 4)
    if (png.data[k + 1] > png.data[k] + 50 && png.data[k + 1] > png.data[k + 2] + 50) green++
  assert.ok(record('green', green) > 16000)
  const check = await download('#glb')
  assert.equal(inspectGLB(clip(check)).textures.length, 1)
  assert.equal((await validator.validateBytes(new Uint8Array(check))).issues.numErrors, 0)
  await click('#close')
  await snap('green')
}
tests.texture = { fn: texture }

// Independent optical check on the *rendered* alpha masks. Use no matrix or
// helper from the renderer. Bend the pixels as a real pair of equal-sized
// panels, trace rays from the observer, then measure the sphere silhouette.
function observe(png, angle, book, pose) {
  const { width: w, height: h, data } = png
  const k = (Math.PI * angle) / 360,
    pixel = 0.000166,
    D = 0.42
  const half = Math.sin(k),
    toward = Math.cos(k)
  const target = 0.45 * pixel * Math.min(0.91 * (book ? h : w), 0.92 * (book ? w : h) * half)
  const r = (0.5 * target) / (1 + target / (2 * D * half))
  const [ex, ey, ez] = pose
  const tx = -ex,
    ty = -ey,
    tz = r / half - ez
  const lit = (x, y) => data[(y * w + x) * 4 + 3] > 127
  let border = 0,
    worst = 0,
    total = 0
  let left = Infinity,
    top = -Infinity,
    right = -Infinity,
    bottom = Infinity
  for (let y = 1; y < h - 1; y++)
    for (let x = 1; x < w - 1; x++) {
      if (!lit(x, y)) continue
      total++
      if (lit(x - 1, y) && lit(x + 1, y) && lit(x, y - 1) && lit(x, y + 1)) continue
      const u = (x + 0.5 - w / 2) * pixel,
        v = (h / 2 - y - 0.5) * pixel
      const a = book ? u * half : u,
        b = book ? v : v * half,
        c = Math.abs(book ? u : v) * toward
      const dx = a - ex,
        dy = b - ey,
        dz = c - ez
      const distance =
        Math.hypot(ty * dz - tz * dy, tz * dx - tx * dz, tx * dy - ty * dx) / Math.hypot(dx, dy, dz)
      const shift = D / (D - c)
      worst = Math.max(worst, Math.abs(distance - r) / pixel)
      left = Math.min(left, a * shift)
      right = Math.max(right, a * shift)
      top = Math.max(top, b * shift)
      bottom = Math.min(bottom, b * shift)
      border++
    }
  const ratio = (right - left) / (top - bottom)
  return {
    angle,
    book,
    pose,
    total,
    border,
    worstEdgePixels: Math.round(worst * 10000) / 10000,
    widthOverHeight: Math.round(ratio * 10000) / 10000,
  }
}
async function optical({ page, go, home, ball, record, wait }) {
  const results = record('cases', [])
  for (const book of [false, true])
    for (const degree of [60, 90, 110, 135, 180]) {
      const search = new URLSearchParams(ball)
      search.set('knick', degree)
      search.set('holopx', '.166')
      search.set('achse', book ? 'hoch' : 'quer')
      search.set('holorender', '1')
      await go(home + '?' + search)
      for (const pose of [
        [0, 0, 0.42],
        [0.052, -0.027, 0.39],
        [-0.05, 0.03, 0.5],
      ]) {
        await page.evaluate((a) => window.__holoSetEye(...a), pose)
        await wait()
        const b64 = await page.evaluate(() => document.getElementById('display').toDataURL().split(',')[1])
        const view = observe(PNG.sync.read(Buffer.from(b64, 'base64')), degree, book, pose)
        results.push(view)
      }
    }
  assert.equal(results.length, 30)
  for (const view of results) {
    assert.ok(view.border > 200)
    assert.ok(view.worstEdgePixels < 1.6, JSON.stringify(view))
    if (!view.pose[0]) assert.ok(Math.abs(view.widthOverHeight - 1) < 0.012, JSON.stringify(view))
  }
}
tests.optics = { fn: optical, width: 662, height: 950 }

async function rangeChecks({ page, go, el, click, ball, home, record, snap }) {
  await go(home + ball)
  const data = record('cases', [])
  for (const [w, h] of [
    [320, 568],
    [390, 844],
    [669, 951],
    [844, 390],
    [951, 669],
    [1360, 900],
  ]) {
    await page.setViewportSize({ width: w, height: h })
    for (const axis of ['quer', 'hoch']) {
      for (const pos of [20, 30, 40, 50, 60, 70, 80]) {
        await click('#adjust')
        await el('#axis').selectOption(axis)
        await el('#split').evaluate((n, v) => {
          n.value = String(v)
          n.dispatchEvent(new Event('input', { bubbles: true }))
        }, pos)
        await click('#done')
        if ([20, 80].includes(pos) && axis === 'quer' && [320, 390, 844].includes(w))
          await snap('split-' + w + '-' + pos)
        const control = await page.evaluate(() => {
          const handle = document.getElementById('handle')
          const r = handle.getBoundingClientRect()
          const hit = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2)
          const blocked = Array.from(
            document.querySelectorAll('#bar button,#bar a,#dock button,#camCard button')
          )
            .filter((e) => {
              const q = e.getBoundingClientRect()
              return (
                q.width > 0 &&
                !e.contains(document.elementFromPoint(q.left + q.width / 2, q.top + q.height / 2))
              )
            })
            .map((e) => e.id || e.dataset.mode || 'icon')
          return {
            available: handle.contains(hit),
            hit: hit?.id || hit?.className,
            blocked,
            x: r.left + r.width / 2,
            y: r.top + r.height / 2,
          }
        })
        data.push({ w, h, axis, pos, ...control })
        if (!control.available || control.blocked.length) await snap('conflict-' + w + '-' + axis + '-' + pos)
      }
    }
  }
  assert.deepEqual(
    data.filter((r) => !r.available || r.blocked.length).map((x) => [x.w, x.axis, x.pos]),
    []
  )
}
tests.range = { fn: rangeChecks, only: ['chromium'], touch: false }

async function touches({ context, page, click, go, pixels, snap, el, home, ball, record }) {
  const cdp = await context.newCDPSession(page)
  const touch = async (type, coords) =>
    cdp.send('Input.dispatchTouchEvent', { type, touchPoints: coords.map(([x, y], id) => ({ x, y, id })) })
  await go(home + ball)
  const original = await pixels('before')
  await touch('touchStart', [
    [150, 422],
    [240, 422],
  ])
  await touch('touchMove', [
    [128, 422],
    [262, 422],
  ])
  await touch('touchEnd', [])
  await inputURL(page, 'hologroesse', '0.67')
  const bigger = await pixels('pinched')
  assert.ok(bigger.total > original.total * 1.7)
  await touch('touchStart', [[195, 420]])
  await touch('touchMove', [[230, 410]])
  await touch('touchEnd', [])
  assert.ok((await pixels('dragged')).mean > original.mean)
  for (let i = 0; i < 2; i++) await page.touchscreen.tap(188, 418)
  await page.waitForTimeout(600)
  assert.ok(Math.abs((await pixels('centered')).mean - original.mean) < 1)
  await touch('touchStart', [[24, 422]])
  await touch('touchMove', [[24, 502]])
  await touch('touchEnd', [])
  await inputURL(page, 'holoteilung', '0.595')
  const handle = await el('#handle').boundingBox()
  assert.ok(Math.abs(handle.y + handle.height * 0.5 - 502) < 1)
  await snap('moved')
  await click('#handle')
  await text(el, '#splitVal', /59,5/)
  await click('#reset')
  await click('#done')
  await click('#select')
  await click('[data-kind=part]')
  await click('#selected')
  await page.keyboard.down('Shift')
  await drag(page, 195, 400, 283, 400)
  await page.keyboard.up('Shift')
  await inputURL(page, 'drehung', '62')
  await page.mouse.move(150, 420)
  await page.mouse.wheel(0, -90)
  await inputURL(page, 'hologroesse', '0.67')
  record('settings', new URL(page.url()).search)
}
async function materials({ go, el, click, page, snap, download, pixels, record }) {
  await go()
  await click('#select')
  await click('[data-kind=part]')
  const hashes = new Set()
  for (const base of ['rund', 'eckig'])
    for (const handle of ['ohne', 'kurz', 'lang'])
      for (const finish of ['Edelstahl matt', 'Messing poliert', 'Schwarz satiniert']) {
        const keys = { base, handle, finish }
        for (const [k, v] of Object.entries(keys)) {
          const selector = '[data-' + k + '="' + v + '"]'
          if ((await el(selector).getAttribute('aria-pressed')) !== 'true') await click(selector)
          await selected(el, selector)
        }
        const frame = await pixels([base, handle, finish].join('-'))
        assert.ok(frame.total > 500)
        hashes.add(frame.hash)
      }
  assert.equal(hashes.size, 18)
  await click('#selected')
  await inputURL(page, 'name', 'Teil')
  await page.reload()
  await click('#select')
  await selected(el, '[data-finish="Schwarz satiniert"]')
  await selected(el, '[data-base=eckig]')
  await selected(el, '[data-handle=lang]')
  await snap('material')
  await click('#chooseShare')
  const glb = await download('#glb')
  const { issues } = await validator.validateBytes(new Uint8Array(glb))
  assert.equal(issues.numErrors, 0)
  const meta = inspectGLB(clip(glb))
  record(
    'partNames',
    meta.nodes.map((n) => n.name)
  )
  assert.equal(meta.meshes.length, 2)
  assert.equal(meta.materials[0].name, 'Schwarz satiniert')
  const usdz = unzipSync(await download('#usdz'))
  assert.ok(Object.keys(usdz).filter((f) => f.includes('Geometry')).length >= 2)
  await click('#close')
  await click('#select')
  await click('[data-kind=ball]')
  const balls = new Set()
  for (const color of ['Kobalt', 'Orange', 'Mint', 'Purpur', 'Weiß']) {
    await click('[data-color="' + color + '"]')
    const frame = await pixels(color)
    assert.ok(frame.total > 5000)
    balls.add(frame.hash)
  }
  assert.equal(balls.size, 5)
}
tests.touch = { fn: touches, only: ['chromium'] }
tests.materials = { fn: materials, width: 820, height: 900 }

async function restricted({ page, el, click, go, pixels, record, snap }) {
  await page.addInitScript(() => {
    Object.defineProperty(navigator, 'mediaDevices', { value: undefined })
    Object.defineProperty(window, 'DeviceOrientationEvent', { value: undefined })
    Object.defineProperty(navigator, 'clipboard', { value: undefined, configurable: true })
    document.execCommand = () => false
  })
  await go()
  assert.ok(await el('#camera').isDisabled())
  await text(el, '#cameraHelp', /Kamerazugriff/)
  await click('#manual')
  await el('#viewer').press('ArrowRight')
  assert.ok((await pixels('manual')).mean < 190)
  await click('#adjust')
  await click('#measurement summary')
  assert.ok(await el('#measure').isDisabled())
  await text(el, '#tiltResult', /keinen Lagesensor/)
  await click('#done')
  await click('#diagnose')
  await click('#copyReport')
  await text(el, '#diagInfo', /markiert/)
  assert.equal(await el('#report').isVisible(), true)
  const range = record(
    'selection',
    await el('#report').evaluate((node) => [node.selectionStart, node.selectionEnd, node.value.length])
  )
  assert.equal(range[0], 0)
  assert.equal(range[1], range[2])
  assert.ok(range[2] > 100)
  await snap('report')
}
tests.restricted = { fn: restricted }

// Simulate only the system's support flag and intercept the final handoff.
// The anchor, user action and both USDZ files are created by the real app.
async function quickLook({ page, go, click, el, record, snap }) {
  await page.addInitScript(() => {
    const original = DOMTokenList.prototype.supports
    DOMTokenList.prototype.supports = function (token) {
      return token === 'ar' || original.call(this, token)
    }
    window.handOffs = []
    document.addEventListener('click', (event) => {
      const anchor = event.target.closest('a[rel="ar"]')
      if (!anchor) return
      event.preventDefault()
      window.handOffs.push([anchor.href, anchor.firstElementChild.tagName])
    })
  })
  await go()
  for (const [i, expected] of [1, 2].entries()) {
    if (i) {
      await click('#select')
      await click('[data-kind=part]')
      await click('#selected')
    }
    await click('#share')
    const link = el('#quicklook')
    await link.waitFor({ state: 'visible' })
    assert.equal(await el('#ar').isVisible(), false)
    await click('#quicklook')
    const info = await page.evaluate(async () => {
      const [href, tag] = window.handOffs.at(-1)
      const blob = await (await fetch(href)).blob()
      const bytes = await new Promise((resolve, reject) => {
        const reader = new FileReader()
        reader.onload = () => resolve(reader.result.split(',')[1])
        reader.onerror = reject
        reader.readAsDataURL(blob)
      })
      return { type: blob.type, count: window.handOffs.length, tag, bytes }
    })
    assert.equal(info.type, 'model/vnd.usdz+zip')
    assert.equal(info.tag, 'IMG')
    assert.equal(info.count, i + 1)
    const zip = unzipSync(Buffer.from(info.bytes, 'base64'))
    const text = Object.entries(zip)
      .filter(([name]) => name.endsWith('.usda'))
      .map(([, b]) => Buffer.from(b).toString('utf8'))
      .join('\n')
    assert.equal(record('meshes' + i, (text.match(/def Mesh /g) || []).length), expected)
    await snap('handoff' + i)
    await click('#close')
    assert.equal(await link.getAttribute('href'), null)
  }
}
tests.quickLook = { fn: quickLook, only: ['webkit'] }

// A valid image can spend longer than the face-loss grace period inside the
// worker. Delay delivery, even on a fast test machine, to cover that case.
async function pendingFrame({ page, go, click, record }) {
  await page.addInitScript(() => {
    const Native = window.Worker
    window.detections = 0
    window.slowGaps = []
    window.Worker = class extends Native {
      constructor(...args) {
        super(...args)
        this.addEventListener('message', (event) => {
          if (!event.isTrusted || !event.data?.face) return
          event.stopImmediatePropagation()
          setTimeout(() => {
            this.dispatchEvent(new MessageEvent('message', { data: event.data }))
            window.detections++
          }, 1150)
        })
      }
    }
    const observer = new MutationObserver(() => {
      const state = document.getElementById('live').dataset.state
      if (window.detections > 0 && state !== 'following') window.slowGaps.push(state)
    })
    document.addEventListener('DOMContentLoaded', () =>
      observer.observe(document.getElementById('live'), { attributes: true, attributeFilter: ['data-state'] })
    )
  })
  await go()
  await click('#camera')
  await page.waitForFunction(() => window.detections >= 3)
  const result = record(
    'steady',
    await page.evaluate(() => ({
      detections: window.detections,
      gaps: [...window.slowGaps],
      state: document.getElementById('live').dataset.state,
    }))
  )
  await click('#camera')
  assert.deepEqual(result.gaps, [])
  assert.equal(result.state, 'following')
}
if (process.env.HOLO_TEST_VIDEO) tests.pendingFrame = { fn: pendingFrame, only: ['chromium'] }
