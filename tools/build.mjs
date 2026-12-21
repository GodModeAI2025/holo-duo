import { build, transform } from 'esbuild'
import { createHash } from 'node:crypto'
import { gzipSync } from 'fflate'
import { readFile, writeFile, mkdir } from 'node:fs/promises'
import { fileURLToPath } from 'node:url'
import * as icons from '../node_modules/lucide/dist/esm/lucide.mjs'
import { credits } from './licenses.mjs'

const root = fileURLToPath(new URL('../', import.meta.url))
const load = (path) => readFile(root + path, 'utf8')
const sha = (s, encoding = 'hex') => createHash('sha256').update(s).digest(encoding)
const escape = (s) => s.replaceAll('&', '&amp;').replaceAll('"', '&quot;').replaceAll('<', '&lt;')
const publicURL = ''
const common = {
  absWorkingDir: root,
  platform: 'browser',
  format: 'iife',
  target: 'es2022',
  bundle: true,
  minify: true,
  write: false,
  legalComments: 'none',
  charset: 'utf8',
  define: { __PUBLIC_URL__: JSON.stringify(publicURL) },
  logLevel: 'error',
  metafile: true,
}
const compile = async (file) =>
  (await build({ ...common, entryPoints: ['src/' + file + '.js'] })).outputFiles[0].text
const settings = JSON.parse(await load('package.json'))
const github = JSON.parse(await load('node_modules/@primer/octicons/build/data.json'))['mark-github']
  .heights[16].path
function svg(name, color = 'currentColor') {
  if (name === 'Github')
    return (
      '<svg xmlns="http://www.w3.org/2000/svg" aria-hidden="true" viewBox="0 0 16 16" fill="currentColor">' +
      github +
      '</svg>'
    )
  if (!icons[name]) throw new Error('Unbekanntes Symbol ' + name)
  const parts = icons[name]
    .map(
      ([key, props]) =>
        '<' +
        key +
        ' ' +
        Object.entries(props)
          .map(([k, v]) => k + '="' + escape(String(v)) + '"')
          .join(' ') +
        '/>'
    )
    .join('')
  return (
    '<svg xmlns="http://www.w3.org/2000/svg" aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="' +
    color +
    '" stroke-width="1.85" stroke-linecap="round" stroke-linejoin="round">' +
    parts +
    '</svg>'
  )
}
const pack = (data) => Buffer.from(gzipSync(data, { level: 9, mtime: 0 })).toString('base64')
const bits = async (name, digest) => {
  const data = await readFile(root + name)
  if (digest && sha(data) !== digest) throw new Error('Abweichende Modelldaten ' + name)
  return pack(data)
}
const [app, worker, legal, css] = await Promise.all([
  compile('app'),
  compile('tracker-worker'),
  credits(root),
  transform(await load('src/styles.css'), { minify: true, loader: 'css', target: 'es2022' }),
])
const wasm = 'node_modules/@tensorflow/tfjs-backend-wasm/dist/tfjs-backend-wasm'
const tracker = JSON.stringify({
  graph: await bits('model/model.json', '7b6bb6f35e5a7899232de51dda8bf514ef9664ca7ec58388c9fecc088c883b58'),
  weights: await bits(
    'model/group1-shard1of1.bin',
    '60b481ab6c19352673cdb21e02e639f90883db1393ac52d07c7ea4e1e11cb2cd'
  ),
  plain: await bits(wasm + '.wasm'),
  simd: await bits(wasm + '-simd.wasm'),
  script: pack(Buffer.from(worker)),
})
const fields = {
  APP: app,
  CSP: sha(app, 'base64'),
  NOTICES: legal.html,
  CSS: css.code,
  ICON: 'data:image/svg+xml;base64,' + Buffer.from(svg('Box', '#d85009')).toString('base64'),
  TRACKER: tracker,
  VERSION: settings.version,
}
const html = (await load('src/page.html'))
  .replace(/\[\[(\w+)\]\]/g, (_, name) => svg(name))
  .replace(/%%(\w+)%%/g, (_, name) => fields[name])
const alias = await load('src/redirect.html')
const checking = process.argv.includes('--check')
for (const [file, s] of Object.entries({
  'index.html': html,
  'test.html': alias,
  'THIRD_PARTY_NOTICES.md': legal.md,
})) {
  if (checking) {
    if ((await load(file)) !== s) throw new Error(file + ' ist veraltet. Bitte npm run build ausführen.')
  } else {
    await writeFile(root + file, s)
    if (file.endsWith('.html')) {
      await mkdir(root + 'dist/client', { recursive: true })
      await writeFile(root + 'dist/client/' + file, s)
    }
  }
}
console.log('HoloDuo ' + settings.version + ' · ' + Buffer.byteLength(html) + ' Byte · SHA-256 ' + sha(html))
