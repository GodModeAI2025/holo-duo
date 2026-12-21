import { test } from 'node:test'
import assert from 'node:assert/strict'
import { Box3, Vector3 } from 'three'
import { defaults, parseConfig, allowedPath, switchModel, query, palette, metals } from '../src/config.js'
import { demo, exportRoot, inspectGLB } from '../src/models.js'
import { estimate, eyes } from '../src/eyes.js'

const ball =
  '?glb=modell%2Fball.glb&name=Ball&v=Farbe%3AOrange%3AOrange&hologroesse=0.45&holo=1&holosim=duo&knick=110'
test('Reference configuration opens the selected ball and round-trips exactly', () => {
  const c = parseConfig(ball)
  assert.equal(c.kind, 'ball')
  assert.equal(c.name, 'Ball')
  assert.equal(c.mode, 'duo')
  assert.equal(c.color, 'Orange')
  assert.equal(c.fold, 110)
  assert.equal(c.size, 0.45)
  assert.equal(query(c), ball)
})
test('Part variants, pose, fold and grid settings round-trip', () => {
  const c = { ...defaults }
  switchModel(c, 'part')
  Object.assign(c, {
    finish: 'Edelstahl matt',
    base: 'rund',
    handle: 'kurz',
    eye: [0.025, -0.04, 0.5],
    pixel: 0.177,
    grid: false,
    line: false,
    fold: 135,
    axis: 'hoch',
    split: 0.485,
    bare: true,
    mode: 'duo',
    ipd: 72,
    fov: 66,
    yaw: -85,
  })
  assert.deepEqual(parseConfig(query(c)), { ...c, variant: c.finish })
  assert.equal(parseConfig('?glb=modell/teil-rund-ohne.glb').handle, 'ohne')
  assert.equal(parseConfig('?v=Farbe:Mint|Weiß:Weiß').color, 'Weiß')
  assert.equal(parseConfig('?glb=objekt.glb&variante=Stahl').variant, 'Stahl')
  assert.equal(parseConfig('?holo=0').mode, 'fenster')
})
test('Invalid and untrusted values have bounded results', () => {
  const c = parseConfig(
    '?name=x%0A%E2%80%AEy&holosim=bad&hologroesse=0&knick=900&holoteilung=Infinity&holopx=NaN&holoauge=0,,2&drehung=-900'
  )
  assert.equal(c.name, 'xy')
  assert.equal(c.mode, 'auto')
  assert.equal(c.size, 0.15)
  assert.equal(c.fold, 180)
  assert.equal(c.split, 0.5)
  assert.equal(c.pixel, 0)
  assert.equal(c.eye, null)
  assert.equal(c.yaw, -180)
  assert.ok(
    !query({ ...c, local: true, kind: 'custom', name: 'private-name', modelURL: 'internal.glb' }).match(
      /private|internal/
    )
  )
  const base = 'https://example.org/holo/index.html'
  for (const path of [
    '../test.glb',
    'x/.private.glb',
    'X/../x.glb',
    'x//file.glb',
    'x\\y.glb',
    '/model.glb',
    'x.glb?y',
    '//example.org/x.glb',
    'https://example.org/holo/a.glb',
    '%2e%2e/a.glb',
    'x.gltf',
    'data:text/plain,y.glb',
    '...glb',
  ])
    assert.equal(allowedPath(path, base), null, path)
  assert.equal(allowedPath('models/Baum 1.glb', base), 'https://example.org/holo/models/Baum%201.glb')
  assert.equal(allowedPath('baum.glb', 'file:///disk/demo/index.html'), null)
})

test('All 23 demo combinations have a centered original-scale export with the chosen material', () => {
  const configs = Object.keys(palette).map((color) => ({ ...defaults, color }))
  for (const base of ['rund', 'eckig'])
    for (const handle of ['kurz', 'lang', 'ohne'])
      for (const finish of Object.keys(metals))
        configs.push({ ...defaults, kind: 'part', base, handle, finish })
  assert.equal(configs.length, 23)
  for (const c of configs) {
    const model = demo(c)
    model.pivot.position.set(1, 2, 3)
    model.pivot.scale.setScalar(0.05)
    const exported = exportRoot(model, 0)
    const box = new Box3().setFromObject(exported, true)
    const ext = box.getSize(new Vector3())
    assert.ok(Math.abs(box.min.y) < 1e-6)
    assert.ok(Math.abs(ext.x - 0.1) < 1e-6)
    const isBall = c.kind === 'ball'
    const height = isBall ? 0.1 : c.handle === 'lang' ? 0.19 : c.handle === 'kurz' ? 0.11 : 0.03
    assert.ok(Math.abs(ext.y - height) < 1e-6)
    assert.equal(
      exported.getObjectByName(isBall ? 'Ball' : 'Sockel').material.name,
      isBall ? c.color : c.finish
    )
    if (!isBall) assert.equal(!!exported.getObjectByName('Griff'), c.handle !== 'ohne')
    assert.equal(model.pivot.position.y, 2)
    model.dispose()
  }
})
function bytes(extra = {}) {
  const data = Buffer.from(JSON.stringify({ asset: { version: '2.0' }, meshes: [{}], ...extra }))
  const buffer = Buffer.alloc(20 + data.length)
  for (const [i, n] of [0x46546c67, 2, buffer.length, data.length, 0x4e4f534a].entries())
    buffer.writeUInt32LE(n, i * 4)
  data.copy(buffer, 20)
  return buffer.buffer.slice(buffer.byteOffset, buffer.byteOffset + buffer.byteLength)
}
test('GLB import rejects invalid metadata and separate resources before loading', () => {
  assert.equal(inspectGLB(bytes()).asset.version, '2.0')
  for (const invalid of [
    { images: [{ uri: 'https://example.org/thumbnail.jpg' }] },
    { buffers: [{ uri: '../object.bin' }] },
    { images: [{ uri: 'data:image/svg+xml;base64,YQ==' }] },
    { extensionsUsed: ['KHR_draco_mesh_compression'] },
    { accessors: [{ count: 8000000 }] },
    {
      bufferViews: [
        { extensions: { EXT_meshopt_compression: { count: 980000, stride: 128, byteStride: 128 } } },
      ],
    },
    { nodes: [{ children: [1] }, { children: [0] }], scenes: [{ nodes: [0] }] },
  ])
    assert.throws(() => inspectGLB(bytes(invalid)))
  assert.throws(() => inspectGLB(new ArrayBuffer(16)))
})
test('Eye estimation rejects missing data and respects the measured displacement', () => {
  assert.equal(estimate(null, 1, defaults), null)
  assert.equal(estimate({ x: 0.5, y: 0.6, width: 0 }, 1, defaults), null)
  const out = new Float32Array(896 * 17)
  assert.equal(eyes(out), null)
  assert.throws(() => eyes(out.slice(1)))
  out[0] = 6
  out.set([52, 60, 68, 60], 5)
  const result = eyes(out)
  assert.ok(Math.abs(result.x - 0.5) < 1e-6 && Math.abs(result.y - 0.5) < 1e-6)
  const origin = estimate(result, 4 / 3, defaults)
  assert.ok(origin[2] > 0.41 && origin[2] < 0.43)
  assert.ok(estimate({ ...result, x: 0.4 }, 4 / 3, defaults)[0] > 0)
  assert.ok(estimate({ ...result, width: 0.23 }, 4 / 3, defaults)[2] < origin[2])
})
