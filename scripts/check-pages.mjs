import { createHash } from 'node:crypto'
import { execFileSync } from 'node:child_process'
import { readFile } from 'node:fs/promises'

// Compare the actual published response, not just the GitHub branch metadata.
// By default compare with the local build. --main verifies the last fetched main.
const expected = process.argv.includes('--main')
  ? execFileSync('git', ['show', 'origin/main:index.html'], { maxBuffer: 16 * 1024 * 1024 })
  : await readFile(new URL('../index.html', import.meta.url))
const site = new URL('https://srhovo.github.io/FridgeChef/')
const hash = (data) => createHash('sha256').update(data).digest('hex')
const versioned = new URL(site)
versioned.searchParams.set('v', hash(expected).slice(0, 12))

async function compare(url) {
  const response = await fetch(url, { signal: AbortSignal.timeout(30000) })
  if (!response.ok) throw new Error(`${url} HTTP ${response.status}`)
  const bytes = Buffer.from(await response.arrayBuffer())
  console.log(url.href, response.headers.get('cache-control'), hash(bytes))
  return bytes.equals(expected)
}
console.log('期望的入口文件 SHA-256', hash(expected))
const [normal, fresh] = await Promise.all([compare(site), compare(versioned)])
if (normal && fresh) console.log('普通入口与带版本参数的入口均与目标文件一致。')
else {
  process.exitCode = 1
  console.error(
    normal || fresh
      ? '两个入口返回不同版本。请等缓存更新后复核。'
      : '两个入口均与目标文件不同。请检查合并内容、Pages 发布来源和发布进度。',
  )
}
