import test from 'node:test'
import assert from 'node:assert/strict'
import { readFile, readdir } from 'node:fs/promises'
import { ingredients, recipes, recipeById, addFoods, createMatcher } from '../src/model.js'
import { foodArt, photo } from '../src/artwork.js'
import { recipeCard, detail, newFilters } from '../src/recipes.js'
import { sample } from './helpers.mjs'

test('单文件内嵌每张 WebP，构建编号和素材无缺失', async () => {
  const html = await readFile('index.html', 'utf8')
  assert.match(html, /<meta name="build" content="[0-9a-f]{8}">/)
  const paths = (await readdir('src/art')).filter((f) => f.endsWith('.webp'))
  const urls = [...html.matchAll(/data:image\/webp;base64,([\w/+]+=*)/g)].map((match) => match[1])
  assert.equal(urls.length, paths.length)
  for (const path of paths) assert.ok(urls.includes(await readFile('src/art/' + path, 'base64')), path)
})
test('所有食材有专属图或分类图，每张成品图都能被访问', () => {
  const dedicated = ingredients.map(foodArt).filter((s) => !s.includes('art scenes'))
  assert.equal(new Set(dedicated).size, 41)
  const images = recipes.map((r) => photo(r.id)).filter((s) => !s.includes('still-life'))
  assert.equal(new Set(images).size, 50)
  assert.equal(images.length, 53)
  for (const [recipe, original] of [
    ['145', '80'],
    ['425', '12'],
    ['296', '574'],
  ]) {
    assert.equal(photo(recipe), photo(original))
    assert.equal(recipeById.get(recipe).name.replace('豉油', '酱油'), recipeById.get(original).name)
  }
})
test('582 条菜谱的列表、收藏、详情共用配图，常见推荐在首屏展示成品', () => {
  const data = { items: addFoods(new Map(), sample), ratings: {}, favorites: new Set() }
  const matcher = createMatcher()
  for (const recipe of recipes) {
    const row = matcher.one(data.items, recipe)
    const image = photo(recipe.id)
    assert.match(image, /class="art /)
    assert.doesNotMatch(image, /NaN|undefined/)
    for (const fav of [false, true]) {
      if (fav) data.favorites.add(recipe.id)
      assert.ok(recipeCard(row, data, true).includes(image), recipe.id)
      assert.ok(detail(row, data, new Set(), fav ? '我的收藏' : '菜谱').includes(image), recipe.id)
    }
  }
  for (const ids of [sample, ['tomato', 'egg']]) {
    const { rows } = matcher.list({ ...data, items: addFoods(new Map(), ids) }, newFilters('related'))
    for (const { recipe } of rows.slice(0, 12))
      assert.doesNotMatch(photo(recipe.id), /still-life/, recipe.name)
  }
})
