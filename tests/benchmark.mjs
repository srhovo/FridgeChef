import assert from 'node:assert/strict'
import { launch, mobile, serve, sample, loadBaseline } from './helpers.mjs'

const legacy = loadBaseline()
const original = JSON.parse(legacy.split('const INGREDIENTS = ')[1].split(';\n')[0])
const seed = original.map((i) => ({
  ...i,
  inFridge: sample.includes(i.id),
  selected: sample.includes(i.id),
}))
const runs = 11
function stats(values) {
  const sorted = [...values].sort((a, b) => a - b)
  return { median: sorted[Math.floor(sorted.length / 2)], min: sorted[0], max: sorted.at(-1) }
}
async function measure(page, old) {
  return page.evaluate(
    ({ old, runs }) => {
      const click = (key, legacy, id = '') => {
        const selector = old ? legacy : `[data-action="${key}"]${id ? `[data-id="${id}"]` : ''}`
        const el = document.querySelector(selector)
        if (!el) throw Error(selector)
        el.click()
      }
      const layout = () => document.body.offsetHeight
      const times = { quantity: [], selection: [], menu: [], sort: [] }
      function measure(key, fn, record) {
        layout()
        const t = performance.now()
        fn()
        layout()
        if (record) times[key].push(Number((performance.now() - t).toFixed(2)))
      }
      const fridge = () => click('nav', '.tab-bar button:nth-of-type(2)', 'fridge')
      fridge()
      const volume = () => {
        const raw = localStorage.getItem('fridge-ai-items')
        return [new Blob([raw]).size, JSON.parse(raw).find((r) => r.id === 'egg').quantity]
      }
      let size, menuNodes, count, perfect
      for (let i = -2; i < runs; i++) {
        measure('quantity', () => click('plus', '[onclick*="updateQuantity(\'egg\', 1)"]', 'egg'), i >= 0)
        const [bytes, quantity] = volume()
        size = bytes
        if (quantity !== 7) throw Error('quantity ' + quantity)
        click('minus', '[onclick*="updateQuantity(\'egg\', -1)"]', 'egg')
        if (volume()[1] !== 6) throw Error('quantity reset')
        measure('selection', () => click('select', '[onclick*="toggleSelected(\'egg\')"]', 'egg'), i >= 0)
        click('select', '[onclick*="toggleSelected(\'egg\')"]', 'egg')
        measure('menu', () => click('match', '.bottom-bar .btn-primary'), i >= 0)
        menuNodes = document.querySelectorAll('*').length
        const summary = document
          .querySelector(old ? '.select-bar' : '.row-actions')
          .textContent.match(/\d+/g)
        ;[count, perfect] = summary.map(Number)
        if (count !== 351 || perfect !== 58) throw Error('unexpected matches ' + summary)
        const sort = (value) => {
          const select = document.querySelector('select')
          select.value = value
          select.dispatchEvent(new Event('change', { bubbles: true }))
        }
        measure('sort', () => sort('time'), i >= 0)
        sort('match')
        fridge()
      }
      return { times, size, menuNodes, count, perfect }
    },
    { old, runs },
  )
}

await serve(async (url) => {
  const b = await launch('chromium')
  try {
    console.log('Chromium', b.version(), '390 × 844 /', runs, 'samples after 2 warm-ups, ms incl. layout')
    const result = {}
    for (const old of [true, false]) {
      const page = await b.newPage(mobile)
      await page.addInitScript(
        (seed) => localStorage.setItem('fridge-ai-items', JSON.stringify(seed)),
        seed,
      )
      await page.goto(url + (old ? '/original' : ''))
      await page.evaluate(() => document.fonts.ready)
      const { times, ...data } = await measure(page, old)
      assert.deepEqual([data.count, data.perfect], [351, 58])
      result[old ? 'original' : 'candidate'] = {
        ...data,
        ...Object.fromEntries(Object.entries(times).map(([k, v]) => [k, stats(v)])),
      }
      await page.close()
    }
    console.log(JSON.stringify(result, null, 2))
  } finally {
    await b.close()
  }
}, legacy)
