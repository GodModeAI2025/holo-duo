import qrCode from 'qrcode-generator'
import { query } from './config.js'
import { asGLB, asUSDZ } from './models.js'
import { placeXR, quickLookAvailable, xrAvailable } from './ar.js'

const $ = (id) => document.getElementById(id)
export function showMessage(element, text) {
  element.hidden = !text
  element.textContent = text
}
export function save(blob, name) {
  const link = document.createElement('a')
  link.href = URL.createObjectURL(blob)
  link.download = name
  document.body.append(link)
  link.click()
  link.remove()
  setTimeout(() => URL.revokeObjectURL(link.href), 45000)
}
export async function copyText(text, input) {
  try {
    if (!navigator.clipboard?.writeText) throw new Error()
    await navigator.clipboard.writeText(text)
    return true
  } catch {
    input.closest('label').hidden = false
    input.value = text
    input.focus()
    input.select()
    try {
      return document.execCommand('copy')
    } catch {
      return false
    }
  }
}
function drawQR(value) {
  const code = qrCode(0, 'M')
  code.addData(value, 'Byte')
  code.make()
  const count = code.getModuleCount()
  const canvas = $('qr'),
    ctx = canvas.getContext('2d')
  const n = 7
  canvas.width = canvas.height = (count + 8) * n
  ctx.fillStyle = '#fff'
  ctx.fillRect(0, 0, canvas.width, canvas.height)
  ctx.fillStyle = '#111114'
  for (let r = 0; r < count; r++)
    for (let col = 0; col < count; col++) {
      if (code.isDark(r, col)) ctx.fillRect((col + 4) * n, (r + 4) * n, n, n)
    }
}

function publicLink(c) {
  const isPrivateHost = /^(localhost|127\.|\[::1\]|0\.0\.0\.0|terminal\.local)/i.test(location.hostname)
  if (c.local) return ''
  if (['https:', 'http:'].includes(location.protocol) && !isPrivateHost) {
    const url = new URL(location.href)
    url.hash = ''
    url.username = url.password = ''
    if (url.pathname.endsWith('/index.html') || url.pathname.endsWith('/test.html'))
      url.pathname = url.pathname.slice(0, url.pathname.lastIndexOf('/') + 1)
    url.search = query(c)
    return url.href
  }
  if (__PUBLIC_URL__ && c.kind !== 'custom') return __PUBLIC_URL__ + query(c)
  return ''
}

export function sharing(stage, { stopCamera, close, notify }) {
  let period = 0,
    quickURL = null,
    link = ''
  const say = (text) => showMessage($('shareStatus'), text)
  const release = () => {
    period++
    if (quickURL) {
      const old = quickURL
      setTimeout(() => URL.revokeObjectURL(old), 45000)
      quickURL = null
    }
    $('quicklook').hidden = true
    $('quicklook').removeAttribute('href')
  }
  const open = async () => {
    release()
    const id = period
    const c = stage.c
    link = publicLink(c)
    $('shareModel').textContent =
      c.name + (c.kind === 'ball' ? ' · ' + c.color : c.kind === 'part' ? ' · ' + c.finish : '')
    $('sharedLink').hidden = c.local
    $('localOnly').hidden = !c.local
    $('codeWrap').hidden = true
    $('link').value = link || query(c)
    $('linkDescription').textContent = link ? 'Link zur Ansicht' : 'Einstellungscode'
    $('copyLabel').textContent = link ? 'Link kopieren' : 'Code kopieren'
    $('shareHint').textContent = link
      ? 'Scanne den Code mit dem Handy oder kopiere den Link. Bilder der Kamera werden nicht geteilt.'
      : 'Für diese lokale Seite gibt es keinen öffentlichen Link. Den Code kannst du unter „Modell auswählen“ auf einem anderen Gerät übernehmen.'
    if (link) {
      try {
        drawQR(link)
        $('codeWrap').hidden = false
      } catch {
        $('shareHint').textContent = 'Der Link ist zu lang für einen QR-Code. Kopiere die Adresse.'
      }
    }
    $('send').hidden = !link || !navigator.share
    say('')
    $('ar').hidden = true
    const ios = quickLookAvailable()
    $('arHint').textContent = 'Prüfe AR-Unterstützung …'
    const webxr = ios || !stage.useGL ? false : await xrAvailable()
    if (id !== period) return
    if (ios) {
      $('arHint').textContent = 'Bereite das aktuelle Modell für Quick Look vor …'
      try {
        const blob = await asUSDZ(stage.model, c.yaw)
        if (id !== period) return
        quickURL = URL.createObjectURL(blob)
        $('quicklook').href = quickURL
        $('quicklook').hidden = false
        $('arHint').textContent =
          'Quick Look öffnet das ausgewählte Modell. Tippe dort auf „AR“, falls verfügbar.'
      } catch {
        if (id === period)
          $('arHint').textContent =
            'Für dieses Modell ist keine Quick-Look-Vorschau verfügbar. Nutze den GLB-Export.'
      }
    } else if (webxr) {
      $('arHint').textContent =
        'Die Kamera öffnet sich in einer eigenen AR-Sitzung. Eine laufende Blicksteuerung wird beendet.'
      $('ar').hidden = false
    } else {
      $('arHint').textContent =
        'Keine AR-Schnittstelle in diesem Browser. ' +
        (link
          ? 'Öffne den Link auf einem AR-fähigen Gerät.'
          : 'Nutze die GLB- oder USDZ-Datei auf einem AR-fähigen Gerät.')
    }
  }
  $('quicklook').onclick = () => stopCamera()
  $('ar').onclick = async () => {
    stopCamera()
    close()
    const finish = () => {
      stage.active = true
      stage.resize()
    }
    stage.active = false
    try {
      await placeXR(stage.model, stage.c.yaw, finish)
    } catch {
      finish()
      notify('AR nicht gestartet. Prüfe die Kamerafreigabe und die Unterstützung für Flächenerkennung.')
    }
  }
  $('copy').onclick = async () => {
    const ok = await copyText($('link').value, $('link'))
    say(
      ok
        ? link
          ? 'Link kopiert.'
          : 'Einstellungscode kopiert.'
        : 'Text markiert. Kopiere ihn über dein Gerät.'
    )
  }
  $('link').onclick = (e) => e.target.select()
  $('send').onclick = async () => {
    try {
      await navigator.share({ title: 'HoloDuo · ' + stage.c.name, url: link })
    } catch (e) {
      if (e.name !== 'AbortError') say('Teilen nicht möglich. Kopiere den Link.')
    }
  }
  for (const ext of ['png', 'glb', 'usdz']) {
    const btn = $(ext)
    btn.onclick = async () => {
      const current = period
      const name =
        stage.c.name
          .replace(/[^\p{L}\d._-]+/gu, '-')
          .replace(/^\.+/, '')
          .slice(0, 48) || 'Modell'
      btn.disabled = true
      say('Erstelle ' + ext.toUpperCase() + ' …')
      try {
        const blob =
          ext === 'png'
            ? await new Promise((r) => stage.screenshot().toBlob(r, 'image/png'))
            : await (ext === 'glb' ? asGLB : asUSDZ)(stage.model, stage.c.yaw)
        if (!blob?.size) throw new Error()
        if (current !== period) return
        save(blob, 'HoloDuo-' + name + '.' + ext)
        say(ext.toUpperCase() + ' ist zum Sichern bereit.')
      } catch {
        if (current === period) say('Für dieses Modell ist der gewählte Export fehlgeschlagen.')
      } finally {
        btn.disabled = false
      }
    }
  }
  return { open, release }
}
