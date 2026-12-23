import { chromium, webkit } from 'playwright'
import { readFile } from 'node:fs/promises'
import { createServer } from 'node:http'
import { execFileSync } from 'node:child_process'
import { once } from 'node:events'

export const baseline = 'be3b5d5c411d9e42d8f86030dc68428157840f8d'
export const sample = [
  'egg',
  'pork',
  'beef',
  'tofu',
  'carrot',
  'onion',
  'potato',
  'pepper',
  'garlic',
  'chicken',
  'rice',
  'mushroom',
  'tomato',
  'cucumber',
  'broccoli',
]
export const mobile = {
  viewport: { width: 390, height: 844 },
  isMobile: true,
  hasTouch: true,
  locale: 'zh-CN',
}
export const loadBaseline = () =>
  execFileSync('git', ['show', baseline + ':index.html'], { encoding: 'utf8' })
export const launch = (name) =>
  name === 'webkit'
    ? webkit.launch({ executablePath: process.env.WEBKIT_PATH || undefined })
    : chromium.launch({ executablePath: process.env.CHROMIUM_PATH || undefined })

export async function serve(fn, legacy) {
  const current = await readFile('index.html')
  const server = createServer((req, res) => {
    res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store' })
    res.end(req.url === '/original' && legacy ? legacy : current)
  })
  server.listen(0, '127.0.0.1')
  await once(server, 'listening')
  try {
    await fn(`http://127.0.0.1:${server.address().port}`)
  } finally {
    server.closeAllConnections()
    server.close()
  }
}
