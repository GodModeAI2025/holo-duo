import { readFile } from 'node:fs/promises'
import path from 'node:path'

const licenseFiles = [
  [
    'three',
    'Three.js mit GLTFLoader, GLTFExporter, USDZExporter und RoomEnvironment',
    'MIT',
    'mrdoob/three.js',
  ],
  ['fflate', 'fflate, einschließlich Three.js-Modul', 'MIT', '101arrowz/fflate'],
  ['lucide', 'Lucide und Feather', 'ISC und MIT', 'lucide-icons/lucide'],
  ['@primer/octicons', 'GitHub-Zeichen', 'MIT', 'primer/octicons'],
  ['legal/QR.txt', 'QR Code Generator 2.0.4 · Kazuhiko Arase', 'MIT', 'kazuhikoarase/qrcode-generator'],
  [
    'legal/Meshoptimizer.txt',
    'meshoptimizer 1.3 · Decoder aus Three.js',
    'MIT',
    'zeux/meshoptimizer/tree/v1.3',
  ],
  [
    'legal/Apache-2.0.txt',
    'TensorFlow.js 4.22.0 · Core, Converter, CPU und WebAssembly · Google LLC',
    'Apache-2.0',
    'tensorflow/tfjs/tree/tfjs-v4.22.0',
  ],
  [
    'legal/Apache-2.0.txt',
    'BlazeFace · TensorFlow.js, Version 1 · Google LLC',
    'Apache-2.0',
    'https://www.kaggle.com/models/tensorflow/blazeface/tfJs/default/1',
  ],
  ['legal/Apache-2.0.txt', 'Long.js 4.0.0', 'Apache-2.0', 'dcodeIO/long.js'],
  ['node-fetch', 'node-fetch · Browseradapter', 'MIT', 'node-fetch/node-fetch/tree/v2.6.13'],
  ['legal/seedrandom.txt', 'seedrandom 3.0.5', 'MIT', 'davidbau/seedrandom'],
  ['legal/Alea.txt', 'Alea · Johannes Baagøe', 'MIT', 'davidbau/seedrandom/blob/released/lib/alea.js'],
  ['legal/XNNPACK.txt', 'XNNPACK', 'BSD', 'google/XNNPACK'],
  ['legal/emscripten.txt', 'Emscripten', 'MIT oder NCSA', 'emscripten-core/emscripten'],
  ['legal/WasmFeatures.txt', 'Wasm Feature Detect', 'Apache-2.0', 'GoogleChromeLabs/wasm-feature-detect'],
  ['legal/cpuinfo.txt', 'cpuinfo', 'BSD', 'pytorch/cpuinfo'],
  ['legal/pthreadpool.txt', 'pthreadpool', 'BSD', 'google/pthreadpool'],
  ['legal/FP16.txt', 'FP16', 'MIT', 'Maratyszcza/FP16'],
  [
    'legal/Peilin-Wu.txt',
    'Apple Design Skill · Gestaltungshilfe',
    'MIT',
    'dickwu/apple-design-skill/tree/eb3fb3a0dccdd957c53a48a28c258cd9163d942b',
  ],
  [
    'legal/Emil-Kowalski.txt',
    'Apple Design · Gestaltungshilfe',
    'MIT',
    'emilkowalski/skills/tree/82d613b20ae1ef6e8c1951232d8f8edabf784f95/skills/apple-design',
  ],
  [
    'legal/Duo-UX.txt',
    'iPhone Duo UX · Gestaltungshilfe',
    'MIT',
    'GodModeAI2025/iPhoneDuo_Concept_Skill/tree/4c9b0e367ac8011a6db72b68c824f32cf8c7bb98',
  ],
]
const escape = (text) =>
  text.replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;').replaceAll('"', '&quot;')

export async function credits(root) {
  const load = (p) => readFile(path.join(root, p), 'utf8')
  const intro =
    'Die beiden Demoobjekte sind eigene geometrische Konstruktionen. Die verlinkte viSales-Testseite diente als Funktionsreferenz. Ihre Modelle, Skripte und Logos sind nicht Teil dieser Datei. Die Projektion folgt dem Prinzip der verallgemeinerten Perspektive nach Robert Kooima. Das Modell für die lokale Kopfsteuerung wird unverändert eingebettet. Bibliotheken und der Worker werden beim Erstellen gebündelt und komprimiert. Die letzten drei Einträge dokumentieren Gestaltungshilfen.'
  const sources = [
    [
      'viSales · Holo-Test',
      'https://media.visales.de/holo-duo-test-3/test.html?glb=modell%2Fball.glb&name=Ball&v=Farbe%3AOrange%3AOrange&hologroesse=0.45&holo=1&holosim=duo&knick=110',
    ],
    [
      'BlazeFace · Architektur und Ausgabe',
      'https://github.com/tensorflow/tfjs-models/tree/master/blazeface',
    ],
    ['Viewport Segments', 'https://developer.mozilla.org/en-US/docs/Web/API/Viewport/segments'],
    ['Gerätehaltung', 'https://developer.mozilla.org/en-US/docs/Web/API/DevicePosture'],
    ['Kamerazugriff', 'https://developer.mozilla.org/en-US/docs/Web/API/MediaDevices/getUserMedia'],
  ]
  let html = '<p>' + intro + '</p>',
    md = '# Quellen und Lizenzen\n\n' + intro + '\n\n'
  const link = (url, title) =>
    '<a target="_blank" rel="noopener noreferrer" href="' + escape(url) + '">' + escape(title) + '</a>'
  const printed = new Set()
  for (const [name, url] of sources) {
    html += '<p>' + link(url, name) + '</p>'
    md += '- [' + name + '](' + url + ')\n'
  }
  for (const [ref, name, lic, target] of licenseFiles) {
    const dep = !ref.startsWith('legal/')
    const licenseFile = ref === 'node-fetch' ? 'LICENSE.md' : 'LICENSE'
    const text = (await load(dep ? 'node_modules/' + ref + '/' + licenseFile : ref))
      .replaceAll('\r\n', '\n')
      .trimEnd()
    const label =
      name +
      (dep ? ' ' + JSON.parse(await load('node_modules/' + ref + '/package.json')).version : '') +
      ' · ' +
      lic
    const url = target.startsWith('https://') ? target : 'https://github.com/' + target
    html += '<h3>' + link(url, label) + '</h3>'
    md += '\n## [' + label + '](' + url + ')\n\n'
    if (!printed.has(ref)) {
      html += '<pre lang="en">' + escape(text) + '</pre>'
      md += '~~~text\n' + text + '\n~~~\n'
      printed.add(ref)
    } else {
      html += '<p>Lizenztext siehe TensorFlow.js.</p>'
      md += 'Lizenztext siehe TensorFlow.js.\n'
    }
  }
  md +=
    '\n## Entwicklungswerkzeuge\n\nDie folgenden Werkzeuge werden nicht als Teil der Website ausgeliefert. Weitere Abhängigkeiten und Integritätswerte stehen in der Lockdatei.\n\n'
  const lock = JSON.parse(await load('package-lock.json'))
  for (const [pkg, version] of Object.entries(lock.packages[''].devDependencies))
    md +=
      '- [' +
      pkg +
      ' ' +
      version +
      '](https://www.npmjs.com/package/' +
      pkg +
      ') · ' +
      lock.packages['node_modules/' + pkg].license +
      '\n'
  return { html, md }
}
