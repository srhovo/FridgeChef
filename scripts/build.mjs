import { createHash } from 'node:crypto'
import { build } from 'esbuild'
import { readFile, writeFile } from 'node:fs/promises'
import { Buffer } from 'node:buffer'
import { fileURLToPath } from 'node:url'

process.chdir(fileURLToPath(new URL('../', import.meta.url)))
const options = {
  write: false,
  bundle: true,
  minify: true,
  charset: 'utf8',
  target: ['safari15.4', 'chrome100', 'firefox102'],
  legalComments: 'none',
}
// Preserve placeholder source URLs in the authoring dataset only. They are not real links.
const omitPlaceholders = {
  name: 'recipe-data',
  setup(builder) {
    builder.onLoad({ filter: /recipes\.json$/ }, async ({ path }) => {
      const rows = JSON.parse(await readFile(path, 'utf8'))
      for (const recipe of rows) {
        if (recipe.sourceUrl?.includes('/video/BV1xxx')) delete recipe.sourceUrl
      }
      return { contents: JSON.stringify(rows), loader: 'json' }
    })
  },
}
const [shell, script, styles] = await Promise.all([
  readFile('src/shell.html', 'utf8'),
  build({ ...options, entryPoints: ['src/app.js'], format: 'iife', plugins: [omitPlaceholders] }),
  build({ ...options, entryPoints: ['src/styles/app.css'], loader: { '.webp': 'dataurl' } }),
])
const source = shell
  .replace('/* APP_CSS */', () => styles.outputFiles[0].text.trim())
  .replace('/* APP_JS */', () => script.outputFiles[0].text.trim().replaceAll(/<\/script/gi, '<\\/script'))
const fingerprint = createHash('sha256').update(source).digest('hex').slice(0, 8)
const html = source.replace('__APP_BUILD__', fingerprint)
if (process.argv.includes('--check')) {
  if (html !== (await readFile('index.html', 'utf8')))
    throw Error('index.html 与源码不同步，请运行 npm run build')
} else {
  await writeFile('index.html', html)
}
console.log('index.html', Buffer.byteLength(html), 'bytes')
