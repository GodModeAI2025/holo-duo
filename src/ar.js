import { Mesh, MeshBasicMaterial, PerspectiveCamera, RingGeometry, Scene, WebGLRenderer } from 'three'
import { exportRoot } from './models.js'
import { lighting } from './stage.js'

export const quickLookAvailable = () => Boolean(document.createElement('a').relList?.supports?.('ar'))
export async function xrAvailable() {
  try {
    return Boolean(await navigator.xr?.isSessionSupported('immersive-ar'))
  } catch {
    return false
  }
}

// Placement always uses the same selected model. The XR runtime owns camera
// permission, pixels and session lifetime. No camera texture enters this app.
export async function placeXR(model, yaw, finish) {
  const overlay = document.getElementById('xrOverlay'),
    info = document.getElementById('xrInfo'),
    stop = document.getElementById('xrStop')
  const session = await navigator.xr.requestSession('immersive-ar', {
    requiredFeatures: ['hit-test'],
    optionalFeatures: ['dom-overlay'],
    domOverlay: { root: overlay },
  })
  let renderer,
    environment,
    source,
    ring,
    closed = false
  const hint = (text) => {
    if (info.textContent !== text) info.textContent = text
  }
  const preventPlacement = (event) => event.preventDefault()
  const cleanup = () => {
    if (closed) return
    closed = true
    overlay.hidden = true
    stop.onclick = null
    stop.removeEventListener('beforexrselect', preventPlacement)
    try {
      source?.cancel()
    } catch {
      /* Already ended. */
    }
    renderer?.setAnimationLoop(null)
    ring?.geometry.dispose()
    ring?.material.dispose()
    environment?.dispose()
    renderer?.dispose()
    renderer?.forceContextLoss()
    finish()
  }
  session.addEventListener('end', cleanup, { once: true })
  try {
    renderer = new WebGLRenderer({ alpha: true, antialias: true })
    renderer.xr.enabled = true
    renderer.xr.setReferenceSpaceType('local')
    const scene = new Scene(),
      camera = new PerspectiveCamera()
    environment = lighting(renderer, scene)
    const root = exportRoot(model, yaw)
    root.visible = false
    ring = new Mesh(
      new RingGeometry(0.052, 0.057, 48).rotateX(-Math.PI / 2),
      new MeshBasicMaterial({ color: 0xf87523 })
    )
    ring.matrixAutoUpdate = false
    ring.visible = false
    scene.add(root, ring)
    const viewer = await session.requestReferenceSpace('viewer')
    source = await session.requestHitTestSource({ space: viewer })
    if (!source) throw new Error('Bodenerkennung nicht verfügbar.')
    await renderer.xr.setSession(session)
    if (closed) return
    overlay.hidden = false
    stop.addEventListener('beforexrselect', preventPlacement)
    stop.onclick = () => session.end()
    hint('Richte die Kamera auf eine ebene Fläche.')
    session.addEventListener('select', () => {
      if (!ring.visible) return
      root.position.setFromMatrixPosition(ring.matrix)
      root.visible = true
      hint('Tippe erneut, um das Modell zu versetzen.')
    })
    renderer.setAnimationLoop((_, frame) => {
      const ref = renderer.xr.getReferenceSpace()
      if (!frame || !ref || closed) return
      const hits = frame.getHitTestResults(source)
      const pose = hits[0]?.getPose(ref)
      ring.visible = Boolean(pose)
      if (pose) {
        ring.matrix.fromArray(pose.transform.matrix)
        ring.matrixWorldNeedsUpdate = true
        hint(
          root.visible ? 'Tippe erneut, um das Modell zu versetzen.' : 'Tippe, um das Modell zu platzieren.'
        )
      } else {
        hint('Richte die Kamera auf eine ebene Fläche.')
      }
      renderer.render(scene, camera)
    })
  } catch (e) {
    await session.end().catch(() => {})
    cleanup()
    throw e
  }
}
