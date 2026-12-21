import assert from 'node:assert/strict'

// The runtime and surface detections are test doubles. Three.js, the GL
// framebuffer, material, view transforms and application controls are real.
function simulatedXR() {
  const pos = (x = 0, y = 0, z = 0) => new Float32Array([1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, x, y, z, 1])
  const side = 360
  const camera = {
    eye: 'none',
    transform: { matrix: pos() },
    projectionMatrix: new Float32Array([1.7, 0, 0, 0, 0, 1.7, 0, 0, 0, 0, -1.002, -1, 0, 0, -0.2002, 0]),
  }
  Object.defineProperty(window, 'XRWebGLBinding', { value: undefined })
  WebGL2RenderingContext.prototype.makeXRCompatible = async function () {}
  window.XRWebGLLayer = class {
    constructor(session, gl) {
      const db = gl.createFramebuffer()
      gl.bindFramebuffer(gl.FRAMEBUFFER, db)
      for (const [mode, format] of [
        [gl.COLOR_ATTACHMENT0, gl.RGBA8],
        [gl.DEPTH_ATTACHMENT, gl.DEPTH_COMPONENT24],
      ]) {
        const part = gl.createRenderbuffer()
        gl.bindRenderbuffer(gl.RENDERBUFFER, part)
        gl.renderbufferStorage(gl.RENDERBUFFER, format, side, side)
        gl.framebufferRenderbuffer(gl.FRAMEBUFFER, mode, gl.RENDERBUFFER, part)
      }
      if (gl.checkFramebufferStatus(gl.FRAMEBUFFER) !== gl.FRAMEBUFFER_COMPLETE)
        throw new Error('incomplete framebuffer')
      gl.bindFramebuffer(gl.FRAMEBUFFER, null)
      this.framebuffer = db
      this.framebufferWidth = this.framebufferHeight = side
      session.snapshot = () => {
        const bytes = new Uint8Array(side * side * 4)
        const old = gl.getParameter(gl.READ_FRAMEBUFFER_BINDING)
        gl.bindFramebuffer(gl.READ_FRAMEBUFFER, db)
        gl.readPixels(0, 0, side, side, gl.RGBA, gl.UNSIGNED_BYTE, bytes)
        gl.bindFramebuffer(gl.READ_FRAMEBUFFER, old)
        let count = 0,
          x = 0
        for (let i = 0; i < bytes.length; i += 4)
          if (bytes[i + 3] > 125) {
            count++
            x += (i / 4) % side
          }
        return { count, mean: count ? x / count : 0, error: gl.getError() }
      }
    }
    getViewport() {
      return { width: side, height: side, x: 0, y: 0 }
    }
  }
  class Studio extends EventTarget {
    environmentBlendMode = 'alpha-blend'
    enabledFeatures = ['dom-overlay', 'hit-test']
    renderState = {}
    at = null
    cancelled = false
    ended = false
    updateRenderState(value) {
      Object.assign(this.renderState, value)
    }
    async requestReferenceSpace(type) {
      return { type }
    }
    async requestHitTestSource() {
      return {
        cancel: () => {
          this.cancelled = true
        },
      }
    }
    requestAnimationFrame(fn) {
      return requestAnimationFrame((t) => {
        if (this.ended) return
        fn(t, {
          getViewerPose: () => ({ views: [camera] }),
          getHitTestResults: () =>
            this.at == null
              ? []
              : [{ getPose: () => ({ transform: { matrix: pos(this.at, -0.083, -0.46) } }) }],
        })
      })
    }
    cancelAnimationFrame(id) {
      cancelAnimationFrame(id)
    }
    async end() {
      if (this.ended) return
      this.ended = true
      this.dispatchEvent(new Event('end'))
    }
  }
  Object.defineProperty(navigator, 'xr', {
    value: {
      isSessionSupported: async (type) => type === 'immersive-ar',
      requestSession: async (type, options) => {
        if (type !== 'immersive-ar' || !options.requiredFeatures.includes('hit-test'))
          throw new Error('wrong mode')
        return (window.xrTest = new Studio())
      },
    },
  })
}
export async function placement({ page, go, click, pixels, el, wait, record }) {
  await page.addInitScript(simulatedXR)
  await go()
  const original = await pixels('normal')
  const move = async (x) => {
    await page.evaluate((x) => {
      window.xrTest.at = x
    }, x)
    await wait()
  }
  const select = async () => {
    await page.evaluate(() => window.xrTest.dispatchEvent(new Event('select')))
    await wait()
  }
  const capture = async (k) => {
    const f = record(k, await page.evaluate(() => window.xrTest.snapshot()))
    assert.equal(f.error, 0)
    return f
  }
  for (const name of ['button', 'session']) {
    await click('#share')
    await click('#ar')
    await el('#xrOverlay').waitFor({ state: 'visible' })
    await wait()
    await select()
    assert.equal((await capture(name + 'Empty')).count, 0)
    await move(-0.09)
    assert.match(await el('#xrInfo').textContent(), /platzieren/)
    const ring = await capture(name + 'Ring')
    assert.ok(ring.count > 20)
    await select()
    const first = await capture(name + 'First')
    assert.ok(first.count > 2000 && first.mean < 155)
    await move(null)
    const gap = record(name + 'Lost', await el('#xrInfo').textContent())
    assert.match(gap, /Fläche/)
    await select()
    const held = await capture(name + 'Held')
    assert.ok(held.count > 2000 && held.mean < 155)
    await move(0.09)
    assert.match(await el('#xrInfo').textContent(), /versetzen/)
    await select()
    const second = await capture(name + 'Moved')
    assert.ok(second.count > 2000 && second.mean > 205)
    if (name === 'button') {
      assert.equal(
        await el('#xrStop').evaluate((button) =>
          button.dispatchEvent(new Event('beforexrselect', { cancelable: true }))
        ),
        false
      )
      await click('#xrStop')
    } else await page.evaluate(() => window.xrTest.end())
    await el('#xrOverlay').waitFor({ state: 'hidden' })
    assert.deepEqual(await page.evaluate(() => [window.xrTest.ended, window.xrTest.cancelled]), [true, true])
    assert.equal((await pixels(name + 'Back')).hash, original.hash)
  }
  await click('#select')
  await click('[data-kind=part]')
  await click('#selected')
  assert.notEqual((await pixels('nextModel')).hash, original.hash)
}
