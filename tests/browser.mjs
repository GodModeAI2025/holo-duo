// End-to-end tests use clean profiles. No hardware permission, telemetry or
// outside image URL is needed. See docs/PRUEFUNG.md for the optional fixture.
import { chromium, webkit, firefox } from 'playwright'
import { createServer } from 'node:http'
import assert from 'node:assert/strict'
import { mkdir, readFile, writeFile } from 'node:fs/promises'
import path from 'node:path'
import { pathToFileURL } from 'node:url'
import { createHash } from 'node:crypto'
import { PNG } from 'pngjs'
import { tests } from './flows.mjs'

const html = await readFile('index.html')
const alias = await readFile('test.html')
const ball =
  '?glb=modell%2Fball.glb&name=Ball&v=Farbe%3AOrange%3AOrange&hologroesse=0.45&holo=1&holosim=duo&knick=110'
const out = path.resolve(process.env.HOLO_RESULTS || 'artifacts')
const digest = (bytes) => createHash('sha256').update(bytes).digest('hex')
const file = pathToFileURL(path.resolve('index.html')).href
await mkdir(out, { recursive: true })
const serve = createServer((req, res) => {
  const { pathname } = new URL(req.url, 'http://127.0.0.1/')
  if (pathname === '/index.html' || pathname === '/' || pathname === '/test.html') {
    res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store' })
    res.end(pathname === '/test.html' ? alias : html)
  } else {
    res.writeHead(404)
    res.end()
  }
})
await new Promise((r) => serve.listen(0, '127.0.0.1', r))
const home = 'http://127.0.0.1:' + serve.address().port + '/'
const browsers = { chromium, webkit, firefox }
const wanted = (process.env.HOLO_BROWSERS || 'chromium,webkit,firefox').split(',')
const filter = new RegExp(process.env.HOLO_FILTER || '.')
const portrait = process.env.HOLO_TEST_PORTRAIT ? await readFile(process.env.HOLO_TEST_PORTRAIT) : null
const check = {
  sha256: digest(html),
  testFile: digest(alias),
  sample: portrait ? digest(portrait) : null,
  runs: [],
}
const flush = () => writeFile(path.join(out, 'results.json'), JSON.stringify(check, null, 2))
const runtimeErrors = []

function summary(image) {
  const { width: w, height: h, data } = PNG.sync.read(image)
  let l = w,
    r = 0,
    t = h,
    b = 0,
    sum = 0,
    total = 0
  const rows = new Uint32Array(h)
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++) {
      const k = (y * w + x) * 4
      if (data[k + 3] < 120) continue
      l = Math.min(l, x)
      r = Math.max(r, x)
      t = Math.min(t, y)
      b = Math.max(b, y)
      rows[y]++
      sum += x
      total++
    }
  const edge = Math.floor(h / 2)
  return {
    width: w,
    height: h,
    l,
    r,
    t,
    b,
    total,
    mean: total ? sum / total : null,
    seam: [rows[edge - 1], rows[edge]],
    hash: digest(image),
  }
}
try {
  for (const name of wanted) {
    const flags =
      name === 'chromium'
        ? {
            executablePath: process.env.CHROME || undefined,
            args: [
              '--use-fake-device-for-media-stream',
              '--use-fake-ui-for-media-stream',
              '--disable-background-networking',
            ],
          }
        : {}
    if (name === 'chromium' && process.env.HOLO_TEST_VIDEO)
      flags.args.push('--use-file-for-fake-video-capture=' + path.resolve(process.env.HOLO_TEST_VIDEO))
    const browser = await browsers[name].launch({ headless: true, ...flags })
    try {
      for (const [id, spec] of Object.entries(tests)) {
        if (!filter.test(id) || (spec.only && !spec.only.includes(name))) continue
        const { width = 390, height = 844, scale = 1, touch = width < 750, fn } = spec
        const result = {
          id,
          name,
          browser: browser.version(),
          width,
          height,
          scale,
          touch,
          records: {},
          errors: [],
          warnings: [],
          requests: [],
        }
        check.runs.push(result)
        const context = await browser.newContext({
          viewport: { width, height },
          deviceScaleFactor: scale,
          isMobile: touch && name !== 'firefox',
          hasTouch: touch,
          acceptDownloads: true,
          colorScheme: 'light',
        })
        // Keep even the clipboard local to this test page.
        await context.addInitScript(() =>
          Object.defineProperty(navigator, 'clipboard', {
            configurable: true,
            value: {
              writeText: async (value) => {
                window.copied = value
              },
            },
          })
        )
        const page = await context.newPage()
        page.setDefaultTimeout(10500)
        page.setDefaultNavigationTimeout(25000)
        const prefix = path.join(out, name + '-' + id)
        const record = (k, v) => {
          result.records[k] = v
          return v
        }
        page.on('pageerror', (e) => result.errors.push(e.message.slice(0, 320)))
        page.on('console', (e) => {
          if (['warning', 'error'].includes(e.type())) {
            const msg = e.text().slice(0, 320)
            if (!/lazy initialization/.test(msg))
              (e.type() === 'warning' ? result.warnings : result.errors).push(msg)
          }
        })
        await context.route(/^https?:/, async (route) => {
          const u = new URL(route.request().url())
          result.requests.push(u.pathname)
          if (u.href.startsWith(home)) return route.continue()
          if (u.hostname === 'demo.example.org')
            return route.fulfill({ status: 200, body: html, contentType: 'text/html; charset=utf-8' })
          result.errors.push('Unexpected request to ' + u.hostname)
          await route.abort()
        })
        const el = (sel) => page.locator(sel)
        const click = (sel) => (touch ? el(sel).tap() : el(sel).click())
        const wait = () =>
          page.evaluate(
            () => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(() => r())))
          )
        const go = async (url = home) => {
          await page.goto(url, { waitUntil: 'domcontentloaded' })
          await page.waitForFunction(
            () =>
              document.querySelector('#display')?.width > 300 ||
              document.querySelector('#software')?.width > 300 ||
              document.querySelector('#failure')?.hidden === false
          )
          assert.equal(await el('#failure').isVisible(), false)
          await wait()
        }
        const snap = async (label) => {
          await page.screenshot({ path: prefix + '-' + label + '.png', animations: 'disabled' })
        }
        const pixels = async (k) => {
          await wait()
          const base = await page.evaluate(
            () =>
              document
                .querySelector('#viewer :is(#software,#display):not([hidden])')
                .toDataURL()
                .split(',')[1]
          )
          return record(k, summary(Buffer.from(base, 'base64')))
        }
        const download = async (sel) => {
          const [download] = await Promise.all([
            page.waitForEvent('download', { timeout: 24000 }),
            click(sel),
          ])
          const buffer = await readFile(await download.path())
          const saved = prefix + '-' + download.suggestedFilename()
          await writeFile(saved, buffer)
          record(sel + '-' + download.suggestedFilename(), {
            type: download.suggestedFilename(),
            bytes: buffer.length,
            sha256: digest(buffer),
          })
          return buffer
        }
        const start = Date.now()
        try {
          await fn({
            page,
            context,
            record,
            click,
            el,
            go,
            download,
            pixels,
            snap,
            wait,
            ball,
            home,
            file,
            portrait,
            html,
            prefix,
            name,
          })
          assert.deepEqual(result.errors, [])
          assert.deepEqual(
            result.warnings.filter((s) =>
              /WebGL:\s*(INVALID_|OUT_OF_MEMORY|FRAMEBUFFER_INCOMPLETE)/i.test(s)
            ),
            []
          )
          result.status = 'passed'
        } catch (e) {
          result.status = 'failed'
          result.message = e.stack.slice(0, 1100)
          runtimeErrors.push([name, id, result.message])
          await snap('failure').catch(() => {})
          console.error(result.message)
          process.exitCode = 1
        } finally {
          result.ms = Date.now() - start
          await context.close()
          await flush()
          console.log(name, id, result.status, result.ms + 'ms')
        }
      }
    } finally {
      await browser.close()
    }
  }
} finally {
  serve.close()
}
assert.ok(check.runs.length > 0)
console.log(check.runs.length + ' checks, ' + runtimeErrors.length + ' failures')
