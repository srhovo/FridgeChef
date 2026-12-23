import assert from 'node:assert/strict'
import { pathToFileURL } from 'node:url'
import { resolve } from 'node:path'
import { launch, mobile, serve } from './helpers.mjs'

async function exercise(engine, url) {
  const browser = await launch(engine)
  const errors = []
  console.log('Testing', engine, browser.version())
  try {
    const ctx = await browser.newContext(mobile)
    ctx.setDefaultTimeout(5000)
    ctx.on('page', (p) => p.on('pageerror', (e) => errors.push(e.message)))
    const p = await ctx.newPage()
    p.on('request', (r) => {
      if (!r.url().startsWith(url)) errors.push(r.url().slice(0, 60))
    })
    const at = (action, id) =>
      p.locator(`[data-action="${action}"]${id == null ? '' : `[data-id="${id}"]`}`).first()
    const tap = (action, id) => at(action, id).tap()
    const press = async (action, id) => at(action, id).evaluate((el) => el.getAttribute('aria-pressed'))
    const page = (view) => p.locator(`body[data-view="${view}"]`).waitFor()
    const read = (key) => p.evaluate((key) => JSON.parse(localStorage.getItem('fridge-ai-' + key)), key)
    const waitSheet = () => p.locator('dialog[open]').waitFor({ state: 'detached' })
    const count = async (n) => assert.equal(await p.locator('#summary b').textContent(), String(n))
    const fitting = async (name) => {
      const result = await p.evaluate(() => {
        const width = document.documentElement.clientWidth
        const overflow = [
          ...document.querySelectorAll(
            'main,header,aside,.stock-row,.recipe,.card-bottom,dialog[open],.catalog-grid,.tile,.page-head,.step,nav',
          ),
        ].filter((el) => el.scrollWidth > el.clientWidth + 1)
        return [
          document.documentElement.scrollWidth - width,
          overflow.map((el) => el.className || el.tagName),
        ]
      })
      assert.deepEqual(result, [0, []], name + ' overflows ' + JSON.stringify(result))
    }
    const visibleArt = async (selector, minSize = 12) => {
      const ok = await p
        .locator(selector)
        .first()
        .evaluate((node, size) => {
          const rect = node.getBoundingClientRect()
          const style = getComputedStyle(node)
          return (
            rect.width >= size &&
            rect.height >= size &&
            style.visibility === 'visible' &&
            style.backgroundImage.includes('data:image/webp;base64,')
          )
        }, minSize)
      assert.ok(ok, selector + ' should display a visible image')
    }
    await p.goto(url)
    const decoded = await p.evaluate(async () => {
      const urls = [
        ...document.querySelector('style').textContent.matchAll(/data:image\/webp;base64,[\w/+]+=*/g),
      ]
      return Promise.all(
        urls.map(async ([src]) => {
          const pic = new Image()
          pic.src = src
          await pic.decode()
          return pic.naturalWidth > 0 && pic.naturalHeight > 0
        }),
      )
    })
    assert.equal(decoded.length, 7)
    assert.ok(decoded.every(Boolean))
    await visibleArt('.hero .kitchen', 80)
    await visibleArt('.tile .art')
    await visibleArt('.ideas .photo .art')
    await tap('nav', 'fridge')
    await visibleArt('.empty-art .kitchen')
    await tap('nav', 'heart')
    await visibleArt('.empty-art .scenes')
    await tap('nav', 'home')
    console.log('  all seven WebP assets decoded, home and empty views visible ✓')
    await fitting('home')
    assert.equal(await p.locator('.tile').count(), 8)
    assert.equal(await read('items'), null)
    await tap('cycle')
    await tap('detail', '7')
    await page('detail')
    await tap('step', 0)
    await tap('step', 1)
    assert.equal(await p.locator('progress').getAttribute('value'), '2')
    await tap('reset')
    assert.equal(await p.locator('progress').getAttribute('value'), '0')
    await tap('undo')
    assert.equal(await p.locator('progress').getAttribute('value'), '2')
    await tap('back')
    await page('home')
    await tap('quick', 'egg')
    assert.equal((await read('items'))[0].quantity, 6)
    await tap('undo')
    assert.deepEqual(await read('items'), [])
    await tap('open-add')
    await fitting('catalog')
    assert.equal(await p.locator('[data-action="pick"]').count(), 358)
    await visibleArt('[data-id=pork] .pantry')
    await tap('pick', 'pork')
    await tap('add-category', '蔬菜')
    await tap('pick', 'tomato')
    await tap('unpick', 'pork')
    assert.equal(await p.locator('#picked button').count(), 1)
    await tap('add-category', '肉类')
    assert.equal(await press('pick', 'pork'), 'false')
    await tap('unpick', 'tomato')
    assert.equal(await at('save-add').isDisabled(), true)
    await tap('cancel')
    await waitSheet()
    assert.deepEqual(await read('items'), [])
    await tap('open-add')
    const search = p.locator('#add-search')
    await search.fill('西红柿')
    await tap('pick', 'tomato')
    assert.equal(await search.inputValue(), '西红柿')
    await search.fill('鸡蛋')
    await tap('pick', 'egg')
    await search.fill('九层塔')
    await tap('pick', '九层塔')
    await search.fill('生抽')
    await tap('pick', 'light-soy')
    await search.fill('西红柿')
    assert.equal(await press('pick', 'tomato'), 'true')
    await tap('save-add')
    await page('fridge')
    await count(4)
    await fitting('fridge')
    await p.goBack()
    await page('home')
    await p.goForward()
    await page('fridge')
    await count(4)
    await tap('category', '蔬菜')
    await tap('none')
    await count(3)
    await tap('all')
    await count(4)
    await tap('category', '')
    await p.locator('#fridge-search').fill('鸡卵')
    assert.equal(await p.locator('.stock-row').count(), 1)
    await tap('edit', 'egg')
    await p.locator('#quantity').fill('-1')
    await tap('save-qty')
    assert.equal(await p.locator('#sheet-error').isVisible(), true)
    await p.locator('#quantity').fill('1')
    await p.locator('#quantity').press('Enter')
    await waitSheet()
    await tap('minus', 'egg')
    await count(3)
    assert.equal(await at('select', 'egg').isDisabled(), true)
    await tap('scope', 'empty')
    assert.equal(await p.locator('.stock-row').count(), 1)
    await tap('plus', 'egg')
    await count(4)
    assert.equal(await p.locator('.stock-row').count(), 0)
    await tap('scope', 'selected')
    assert.equal(await p.locator('.stock-row').count(), 1)
    await tap('select', 'egg')
    assert.equal(await p.locator('.stock-row').count(), 0)
    await tap('scope', 'all')
    await tap('select', 'egg')
    await count(4)
    await tap('remove', 'egg')
    await tap('cancel')
    await waitSheet()
    await count(4)
    await tap('remove', 'egg')
    await tap('confirm-remove')
    await count(3)
    await tap('undo')
    await count(4)
    await tap('clear', 'fridge')
    await tap('match')
    await page('recipes')
    await fitting('menu')
    assert.equal(await p.locator('.recipe').count(), 12)
    await tap('more')
    assert.equal(await p.locator('.recipe').count(), 24)
    await tap('cuisine', '家常菜')
    await tap('ready')
    assert.ok((await p.locator('.recipe .badge.partial').count()) === 0)
    await p.locator('#menu-search').fill('番茄炒蛋')
    await p.locator('.sort select').selectOption('time')
    const rate = (id, n) => p.locator(`[data-action="rate"][data-id="${id}"][data-value="${n}"]`).tap()
    await rate('1', 4)
    assert.deepEqual(await read('favorites'), ['1'])
    await tap('detail', '1')
    await page('detail')
    await fitting('detail')
    assert.equal(await p.locator('progress').getAttribute('value'), '0')
    await tap('step', 0)
    await tap('step', 0)
    assert.equal(await p.locator('progress').getAttribute('value'), '0')
    await tap('back')
    await page('recipes')
    assert.equal(await p.locator('#menu-search').inputValue(), '番茄炒蛋')
    assert.equal(await p.locator('.sort select').inputValue(), 'time')
    assert.equal(await press('ready'), 'true')
    await visibleArt('.recipe .photo .inspiration')
    await tap('nav', 'heart')
    await visibleArt('.saved-heading .art')
    await visibleArt('.recipe .photo .inspiration')
    await tap('detail', '1')
    await visibleArt('.recipe-intro .inspiration')
    await page('detail')
    await tap('back')
    await page('heart')
    await rate('1', 3)
    assert.deepEqual(await read('favorites'), [])
    await tap('undo')
    await p.reload()
    await tap('nav', 'heart')
    assert.equal(await p.locator('.recipe').count(), 1)
    assert.equal(await p.locator('.filled').count(), 4)
    await tap('nav', 'fridge')
    await count(4)
    assert.equal(await at('edit', 'egg').textContent(), '1 个')
    console.log('  actions, filters, persistence, step tracking, ratings, undo ✓')

    const other = await ctx.newPage()
    await other.goto(url)
    await other.locator('[data-action="nav"][data-id=fridge]').tap()
    await other.locator('[data-action=plus][data-id=egg]').tap()
    await p.waitForFunction(
      () => document.querySelector('[data-action=edit][data-id=egg]')?.textContent === '2 个',
    )
    await other.close()
    await p.evaluate(() => {
      const original = Storage.prototype.setItem
      window.allowWrites = () => {
        Storage.prototype.setItem = original
      }
      Storage.prototype.setItem = () => {
        throw new DOMException('quota', 'QuotaExceededError')
      }
    })
    await tap('plus', 'egg')
    assert.equal(await at('edit', 'egg').textContent(), '2 个')
    assert.match(await p.locator('#message').textContent(), /未能保存/)
    await p.evaluate(() => window.allowWrites())
    await tap('plus', 'egg')
    assert.equal(await at('edit', 'egg').textContent(), '3 个')
    await p.evaluate(() => localStorage.setItem('fridge-ai-items', 'not-json'))
    await p.reload()
    assert.ok(await p.locator('#notice').isVisible())
    await tap('quick', 'egg')
    assert.equal(await p.evaluate(() => localStorage.getItem('fridge-ai-items')), 'not-json')
    console.log('  storage events, quota failure, retry, malformed data ✓')

    await p.evaluate(() => localStorage.clear())
    await p.reload()
    await tap('search')
    assert.equal(await p.locator('.recipe .badge').count(), 0)
    assert.equal(await p.locator('.recipe strong').first().textContent(), '番茄炒蛋')
    await p.locator('#menu-search').fill('没有这道菜xxx')
    await tap('reset-menu')
    await visibleArt('[data-recipe="3"] .photo .dishes')
    await tap('more')
    const last = p.locator('.recipe .read').last()
    await last.scrollIntoViewIfNeeded()
    const y = await p.evaluate(() => window.scrollY)
    assert.ok(y > 100)
    await last.tap()
    await tap('back')
    await page('recipes')
    assert.ok(Math.abs((await p.evaluate(() => window.scrollY)) - y) < 3, 'list scroll restoration')
    await tap('nav', 'home')
    await tap('open-add')
    await p.goBack()
    await waitSheet()
    await page('home')
    await tap('open-add')
    await p.setViewportSize({ width: 390, height: 380 })
    await p.waitForFunction(
      () => document.querySelector('dialog').getBoundingClientRect().bottom <= innerHeight + 1,
    )
    await p.fill('#add-search', '鸡蛋')
    await tap('pick', 'egg')
    await tap('save-add')
    await page('fridge')
    await count(1)
    await p.setViewportSize({ width: 390, height: 844 })
    await tap('edit', 'egg')
    await p.fill('#quantity', '0')
    await tap('save-qty')
    await count(0)
    await tap('open-add')
    await p.fill('#add-search', '鸡蛋')
    assert.match(await at('pick', 'egg').textContent(), /补货/)
    await tap('pick', 'egg')
    await tap('save-add')
    await count(1)
    assert.equal(await at('edit', 'egg').textContent(), '6 个')
    await p.reload()
    await tap('nav', 'fridge')
    await count(1)
    console.log('  history, scroll restoration, small-height sheet, restock ✓')

    await p.evaluate(() =>
      localStorage.setItem(
        'fridge-ai-items',
        JSON.stringify([
          { id: 'egg', quantity: 0, checked: true },
          { id: 'tomato', quantity: 3, checked: true },
          { id: 'chicken', quantity: 9007199254740991, selected: true, inFridge: true },
          { id: 'purple-sweet-potato', quantity: 300, selected: false, inFridge: true },
          { id: 'beef-mixed', quantity: 300, inFridge: true, selected: true },
        ]),
      ),
    )
    for (const [width, height] of [
      [320, 568],
      [360, 740],
      [390, 844],
      [430, 932],
      [768, 1024],
      [844, 390],
      [1366, 900],
    ]) {
      await p.setViewportSize({ width, height })
      await p.reload()
      await fitting('home ' + width)
      await tap('nav', 'fridge')
      await fitting('fridge ' + width)
      await visibleArt('.choose .food .art', 22)
      await tap('open-add')
      await fitting('sheet ' + width)
      await tap('cancel')
      await waitSheet()
      await tap('match')
      await fitting('menu ' + width)
      await visibleArt('.recipe .photo .art', 24)
      await tap('detail')
      await fitting('detail ' + width)
      await visibleArt('.recipe-intro .photo .art', 32)
      await tap('nav', 'heart')
      await fitting('favorites ' + width)
    }
    console.log('  responsive layout and long quantities, 7 viewports ✓')
    await ctx.close()
    const standalone = await browser.newPage()
    if (engine === 'chromium') await standalone.context().setOffline(true)
    await standalone.context().route(/^https?:/, (r) => {
      errors.push(r.request().url())
      return r.abort()
    })
    await standalone.goto(pathToFileURL(resolve('index.html')).href)
    await standalone.locator('[data-action="quick"][data-id="egg"]').click({ timeout: 5000 })
    await standalone.locator('[data-action=match]').click({ timeout: 5000 })
    assert.equal(await standalone.locator('.recipe').count(), 12)
    await standalone.close()
    assert.deepEqual(errors, [])
    console.log('  offline file, no page errors or remote requests ✓')
  } finally {
    await browser.close()
  }
}
await serve(async (url) => {
  for (const engine of (process.env.ENGINES || 'chromium,webkit').split(',')) await exercise(engine, url)
})
