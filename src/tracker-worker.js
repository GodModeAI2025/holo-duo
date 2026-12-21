import * as tf from '@tensorflow/tfjs-core'
import { loadGraphModel } from '@tensorflow/tfjs-converter'
import '@tensorflow/tfjs-backend-cpu'
import { setWasmPaths, setThreadsCount } from '@tensorflow/tfjs-backend-wasm'
import { eyes } from './eyes.js'

let net, backend
const names = [
  'tfjs-backend-wasm.wasm',
  'tfjs-backend-wasm-simd.wasm',
  'tfjs-backend-wasm-threaded-simd.wasm',
]
async function setup({ graph, weights, plain, simd }) {
  tf.env().set('IS_NODE', false)
  if (typeof WebAssembly !== 'undefined') {
    // A local file may have an opaque origin: in particular, WebKit can
    // start a blob worker but forbid a second blob fetch from that worker.
    // Serve the selected embedded binary directly to TFJS, without a URL.
    const files = new Map([
      [names[0], plain],
      [names[1], simd],
    ])
    tf.env().platform.fetch = async (key) => {
      if (!files.has(key)) throw new Error('Unbekanntes Modul.')
      return new Response(files.get(key), { headers: { 'Content-Type': 'application/wasm' } })
    }
    try {
      await WebAssembly.compile(new Uint8Array([0, 97, 115, 109, 1, 0, 0, 0]))
      tf.env().set('WASM_HAS_MULTITHREAD_SUPPORT', false)
      setThreadsCount(1)
      setWasmPaths({ [names[0]]: names[0], [names[1]]: names[1], [names[2]]: names[1] }, true)
      await tf.setBackend('wasm')
    } catch {
      /* CPU backend below */
    } finally {
      files.clear()
    }
  }
  const load = () =>
    loadGraphModel(
      tf.io.fromMemory({
        modelTopology: graph.modelTopology,
        weightSpecs: graph.weightsManifest[0].weights,
        weightData: weights,
      })
    )
  if (tf.getBackend() === 'wasm') {
    try {
      net = await load()
      run(new Uint8Array(128 * 128 * 4))
      backend = 'WebAssembly'
    } catch {
      net?.dispose()
      net = null
    }
  }
  if (!net) {
    await tf.setBackend('cpu')
    net = await load()
    run(new Uint8Array(128 * 128 * 4))
    backend = 'JavaScript'
  }
  self.postMessage({ ready: backend })
}
const rgb = new Float32Array(128 * 128 * 3)
function run(bytes) {
  for (let i = 0, j = 0; i < bytes.length; i += 4) {
    rgb[j++] = bytes[i] / 127.5 - 1
    rgb[j++] = bytes[i + 1] / 127.5 - 1
    rgb[j++] = bytes[i + 2] / 127.5 - 1
  }
  return tf.tidy(() => {
    const output = net.predict(tf.tensor4d(rgb, [1, 128, 128, 3]))
    return eyes((Array.isArray(output) ? output[0] : output).dataSync())
  })
}
self.onmessage = async ({ data }) => {
  try {
    if (data.graph) await setup(data)
    else {
      const t = performance.now(),
        face = run(new Uint8Array(data))
      self.postMessage({ face, ms: performance.now() - t })
    }
  } catch (error) {
    self.postMessage({ failed: true, details: error.message?.slice(0, 180) })
  }
}
