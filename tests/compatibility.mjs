import assert from 'node:assert/strict'
import { launch, loadBaseline, mobile, serve } from './helpers.mjs'

// Use a private test origin for both HTML versions; no real inventory is accessed.
await serve(async (url) => {
  for (const engine of (process.env.ENGINES || 'chromium,webkit').split(',')) {
    const browser = await launch(engine)
    try {
      const page = await browser.newPage(mobile)
      page.setDefaultTimeout(7500)
      const errors = []
      page.on('pageerror', (error) => errors.push(error.message))
      await page.goto(url + '/original')
      const previous = await page.evaluate(() => {
        for (const id of ['egg', 'tomato', 'beef', 'carrot']) window.addIngredientById(id)
        window.updateQuantity('egg', -2)
        window.toggleSelected('beef')
        window.updateQuantity('carrot', -1)
        window.rateRecipe('1', 5)
        return { ...localStorage }
      })
      assert.equal(JSON.parse(previous['fridge-ai-items']).length, 345)
      await page.goto(url)
      assert.deepEqual(await page.evaluate(() => ({ ...localStorage })), previous)
      const button = (action, id) => page.locator(`[data-action="${action}"][data-id="${id}"]`).first()
      await button('nav', 'fridge').tap()
      assert.equal(await button('edit', 'egg').textContent(), '4 个')
      assert.equal(await button('select', 'beef').getAttribute('aria-pressed'), 'false')
      assert.equal(await button('select', 'carrot').isDisabled(), true)
      assert.equal(await page.locator('#summary b').textContent(), '2')
      await button('plus', 'egg').tap()
      await button('nav', 'heart').tap()
      assert.equal(await page.locator('.stars .filled').count(), 5)
      await page.locator('[data-action=rate][data-value="4"]').tap()
      await page.goto(url + '/original')
      await page.evaluate(() => window.setView('fridge'))
      const oldRow = (id) => page.locator(`.ingredient-card[onclick*="'${id}'"]`)
      assert.match(await oldRow('egg').textContent(), /5个/)
      assert.match(await oldRow('carrot').textContent(), /0根/)
      assert.doesNotMatch(await oldRow('beef').getAttribute('class'), /checked/)
      await page.evaluate(() => window.setView('favorites'))
      assert.equal(await page.locator('.recipe-card .filled').count(), 4)
      assert.equal(await page.locator('.recipe-card h3').textContent(), '番茄炒蛋')
      await page.evaluate(() => window.updateQuantity('egg', 1))
      await page.goto(url)
      await button('nav', 'fridge').tap()
      assert.equal(await button('edit', 'egg').textContent(), '6 个')
      assert.deepEqual(errors, [])
      console.log(engine, 'original → candidate → original → candidate ✓')
    } finally {
      await browser.close()
    }
  }
}, loadBaseline())
