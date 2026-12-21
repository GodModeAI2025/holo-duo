import {
  Box3,
  Group,
  LatheGeometry,
  LoadingManager,
  Mesh,
  MeshStandardMaterial,
  SphereGeometry,
  Vector2,
  Vector3,
} from 'three'
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'
import { GLTFExporter } from 'three/addons/exporters/GLTFExporter.js'
import { USDZExporter } from 'three/addons/exporters/USDZExporter.js'
import { cleanText, metals, palette } from './config.js'

export const limit = 32 * 1024 * 1024

function spun(points) {
  return new LatheGeometry(
    points.map(([r, y]) => new Vector2(r, y)),
    96
  )
}

export function demo(c) {
  const obj = new Group()
  const [color, metalness, roughness] = c.kind === 'part' ? metals[c.finish] : [palette[c.color], 0.04, 0.26]
  const material = new MeshStandardMaterial({
    color,
    roughness,
    metalness,
    name: c.kind === 'part' ? c.finish : c.color,
  })
  const place = (name, geom, y) => {
    const mesh = new Mesh(geom, material)
    mesh.name = name
    mesh.position.y = y
    obj.add(mesh)
  }
  if (c.kind === 'ball') {
    place('Ball', new SphereGeometry(0.05, 112, 72), 0.05)
  } else {
    const base =
      c.base === 'rund'
        ? spun([
            [0, -0.015],
            [0.047, -0.015],
            [0.049, -0.014],
            [0.05, -0.012],
            [0.05, 0.012],
            [0.049, 0.014],
            [0.047, 0.015],
            [0, 0.015],
          ])
        : new RoundedBoxGeometry(0.1, 0.03, 0.1, 4, 0.004)
    place('Sockel', base, 0.015)
    if (c.handle !== 'ohne') {
      const h = c.handle === 'lang' ? 0.16 : 0.08
      // Machined collar and stem with chamfered transitions.
      place(
        'Griff',
        spun([
          [0, 0],
          [0.019, 0],
          [0.019, 0.001],
          [0.0185, 0.002],
          [0.015, 0.0025],
          [0.014, 0.0035],
          [0.0135, 0.006],
          [0.0135, h - 0.003],
          [0.013, h - 0.0013],
          [0.011, h],
          [0, h],
        ]),
        0.03
      )
    }
  }
  return prepare(obj, { name: c.name, kind: c.kind })
}

function prepare(
  obj,
  { name, kind = 'custom', variants = [], variantIndex = [], extraMaterials = new Set() }
) {
  let cost = 0,
    heavy = false
  obj.traverse((mesh) => {
    if (!mesh.isMesh) return
    const positions = mesh.geometry.attributes.position
    const count = positions?.count || 0
    cost += ((mesh.geometry.index?.count ?? count) / 3) * (mesh.isInstancedMesh ? mesh.count : 1)
    if (count > 500000 || mesh.isInstancedMesh) heavy = true
  })
  if (!cost || cost > 12000000) throw new Error('Das Modell enthält keine Flächen oder ist zu komplex.')
  const box = new Box3().setFromObject(obj, true)
  const ext = box.getSize(new Vector3())
  const max = Math.max(ext.x, ext.y, ext.z)
  if (!Number.isFinite(max) || max < 1e-8 || max > 1e8)
    throw new Error('Das Modell enthält keine sichtbare Geometrie.')
  const pivot = new Group(),
    norm = new Group()
  pivot.name = 'Objekt'
  norm.name = 'Ausgerichtet'
  norm.position.copy(box.getCenter(new Vector3())).multiplyScalar(-1 / max)
  norm.scale.setScalar(1 / max)
  norm.add(obj)
  pivot.add(norm)
  function selectVariant(key) {
    const selected = variants.findIndex((v) => v === key)
    for (const { mesh, original, options } of variantIndex) mesh.material = options.get(selected) || original
    return variants[selected] || ''
  }
  const ratio = ext.y / max
  return {
    name,
    kind,
    pivot,
    ratio,
    needsGL: heavy || cost > 220000,
    variants,
    selectVariant,
    max,
    // Invalidate only renderer resources. The CPU image data must survive a
    // context loss so the same GLB can be drawn and exported again.
    releaseGPU: () => disposeTree(obj, new Set(extraMaterials), { keepImages: true }),
    dispose: () => {
      pivot.removeFromParent()
      disposeTree(obj, extraMaterials)
    },
  }
}

export function disposeTree(root, materials = new Set(), { keepImages = false } = {}) {
  const images = new Set()
  root.traverse((o) => {
    o.geometry?.dispose()
    if (o.material) for (const m of [o.material].flat()) materials.add(m)
  })
  for (const m of materials) {
    for (const val of Object.values(m)) if (val?.isTexture) images.add(val)
    m.dispose()
  }
  for (const map of images) {
    map.dispose()
    if (!keepImages) map.image?.close?.()
  }
}

// Read metadata before instantiating the loader. No resource path in a dropped
// file should ever initiate a request to an external server or a local path.
export function inspectGLB(buffer) {
  if (!(buffer instanceof ArrayBuffer) || buffer.byteLength < 28 || buffer.byteLength > limit)
    throw new Error('Bitte eine GLB-Datei bis 32 MiB wählen.')
  const view = new DataView(buffer),
    u = (n) => view.getUint32(n, true)
  if (
    u(0) !== 0x46546c67 ||
    u(4) !== 2 ||
    u(8) !== view.byteLength ||
    u(16) !== 0x4e4f534a ||
    u(12) > Math.min(buffer.byteLength - 20, 5 * 1024 * 1024)
  )
    throw new Error('Die Datei ist kein vollständiges GLB 2.0.')
  let json
  try {
    json = JSON.parse(new TextDecoder().decode(new Uint8Array(buffer, 20, u(12))))
  } catch {
    throw new Error('Die Modellbeschreibung ist beschädigt.')
  }
  if (json?.asset?.version !== '2.0' || !json.meshes?.length)
    throw new Error('Bitte ein GLB 2.0 mit 3D-Flächen wählen.')
  if (json.extensionsUsed?.includes('KHR_draco_mesh_compression'))
    throw new Error('Bitte das Modell ohne Draco-Komprimierung exportieren.')
  for (const block of [...(json.buffers ?? []), ...(json.images ?? [])]) {
    if (
      block.uri &&
      !/^data:(image\/(png|jpeg|webp)|application\/(octet-stream|gltf-buffer));base64,/i.test(block.uri)
    )
      throw new Error('Für den Offline-Betrieb müssen alle Texturen und Daten im GLB stecken.')
  }
  const nodes = json.nodes || []
  const fail = () => {
    throw new Error('Das Modell ist zu komplex für diese Ansicht.')
  }
  if (
    nodes.length > 8000 ||
    json.images?.length > 64 ||
    json.materials?.length > 512 ||
    json.meshes.length > 3000
  )
    fail()
  let count = 0
  for (const a of json.accessors || []) {
    if (!Number.isSafeInteger(a.count) || a.count < 1 || a.count > 4_000_000) fail()
    count += a.count * ({ SCALAR: 1, VEC2: 2, VEC3: 3, VEC4: 4, MAT2: 4, MAT3: 9, MAT4: 16 }[a.type] || 16)
  }
  if (count > 24000000) fail()
  let decompressed = 0
  for (const v of json.bufferViews || []) {
    const opt = v.extensions?.EXT_meshopt_compression
    if (opt) {
      if (
        !Number.isSafeInteger(opt.count) ||
        !Number.isSafeInteger(opt.byteStride) ||
        opt.count < 1 ||
        opt.byteStride < 1 ||
        opt.byteStride > 256
      )
        fail()
      decompressed += opt.count * opt.byteStride
      if (decompressed > 100 * 1024 * 1024) fail()
    }
  }
  const visited = new Set()
  function visit(i, depth) {
    if (!nodes[i] || visited.has(i) || depth > 100) fail()
    visited.add(i)
    for (const n of nodes[i].children || []) visit(n, depth + 1)
  }
  for (const scene of json.scenes || []) {
    visited.clear()
    for (const n of scene.nodes || []) visit(n, 0)
  }
  return json
}

export async function fromGLB(buffer, name) {
  const json = inspectGLB(buffer)
  const manager = new LoadingManager()
  manager.setURLModifier((url) => {
    if (/^(blob:|data:)/i.test(url)) return url
    throw new Error('Das Modell verweist auf eine externe Datei.')
  })
  const loader = new GLTFLoader(manager)
  if (json.extensionsUsed?.includes('EXT_meshopt_compression')) {
    const { MeshoptDecoder } = await import('three/addons/libs/meshopt_decoder.module.js')
    loader.setMeshoptDecoder(MeshoptDecoder)
  }
  let gltf
  try {
    gltf = await loader.parseAsync(buffer, '')
  } catch {
    throw new Error(
      'Dieses GLB lässt sich nicht laden. Bitte mit eingebetteten PNG- oder JPEG-Texturen exportieren.'
    )
  }
  const obj = gltf.scene,
    parser = gltf.parser,
    extraMaterials = new Set()
  try {
    const variants = [],
      variantIndex = [],
      jobs = []
    const source = json.extensions?.KHR_materials_variants?.variants || []
    if (source.length > 100) throw new Error('Zu viele Materialvarianten.')
    for (const [i, s] of source.entries()) {
      let label = cleanText(s.name, 'Material ' + (i + 1))
      while (variants.includes(label)) label += ' · ' + (i + 1)
      variants.push(label)
    }
    let meshes = 0
    obj.traverse((mesh) => {
      if (!mesh.isMesh) return
      meshes++
      if (!mesh.geometry.attributes.normal) mesh.geometry.computeVertexNormals()
      const ref = parser.associations.get(mesh)
      const mappings =
        json.meshes[ref?.meshes]?.primitives[ref?.primitives]?.extensions?.KHR_materials_variants?.mappings
      if (!mappings) return
      const item = { mesh, original: mesh.material, options: new Map() }
      extraMaterials.add(mesh.material)
      variantIndex.push(item)
      for (const m of mappings)
        jobs.push(
          parser.getDependency('material', m.material).then((mat) => {
            const tmp = new Mesh(mesh.geometry, mat)
            parser.assignFinalMaterial(tmp)
            extraMaterials.add(tmp.material)
            for (const v of m.variants) item.options.set(v, tmp.material)
          })
        )
    })
    if (!meshes) throw new Error('Die aktive Szene enthält kein Flächenmodell.')
    await Promise.all(jobs)
    for (const light of obj.getObjectsByProperty('isLight', true)) light.removeFromParent()
    return prepare(obj, { name, variants: variantIndex.length ? variants : [], variantIndex, extraMaterials })
  } catch (e) {
    disposeTree(obj, extraMaterials)
    throw e
  }
}

// Export the selected object alone. Never include the display, camera or grid.
export function exportRoot(model, yaw, meters = model.max) {
  const scene = new Group(),
    view = model.pivot.clone(true)
  scene.name = 'HoloDuo'
  view.position.set(0, (model.ratio * meters) / 2, 0)
  view.rotation.set(0, (yaw * Math.PI) / 180, 0)
  view.scale.setScalar(meters)
  scene.add(view)
  scene.updateMatrixWorld(true)
  return scene
}

export async function asGLB(model, yaw) {
  const data = await new GLTFExporter().parseAsync(exportRoot(model, yaw), {
    binary: true,
    onlyVisible: true,
    maxTextureSize: 2048,
  })
  return new Blob([data], { type: 'model/gltf-binary' })
}
export async function asUSDZ(model, yaw) {
  const root = exportRoot(model, yaw)
  const data = await new USDZExporter().parseAsync(root, { quickLookCompatible: true, maxTextureSize: 2048 })
  return new Blob([data], { type: 'model/vnd.usdz+zip' })
}
