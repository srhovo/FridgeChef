import assert from 'node:assert/strict'
import { addFoods, createMatcher, ingredients, recipes } from '../src/model.js'
import { loadBaseline, sample } from './helpers.mjs'

const source = loadBaseline()
const read = (name) => JSON.parse(source.split('const ' + name + ' = ')[1].split(';\n')[0])
const old = read('INGREDIENTS')
const originalRecipes = read('RECIPES')
assert.deepEqual(recipes, originalRecipes)
assert.equal(old.length, 345)
// Existing records, excluding UI flags, are immutable apart from two missing aliases.
for (const { quantity, inFridge, selected, ...row } of old) {
  const next = ingredients.find((i) => i.id === row.id)
  const alias = { 'century-egg': '松花蛋', 'minced-pork': '猪肉末' }[row.id]
  if (alias) row.aliases.push(alias)
  assert.deepEqual(next, row)
}
const cases = [
  [],
  ['egg', 'tomato'],
  sample,
  ['green-onion', 'scallion', 'mushroom'],
  ['minced-pork', 'century-egg'],
  old.map((i) => i.id),
  ...old.map((i) => [i.id]),
]
const ratings = { 1: 3, 2: 5, 3: 2, 574: 5, 572: 1, 289: 4 }
const m = createMatcher()
const differences = new Set()
function original(ids) {
  const names = new Set(old.filter((f) => ids.includes(f.id)).flatMap((f) => [f.name, ...f.aliases]))
  const rows = originalRecipes.map((recipe) => {
    const ready = recipe.ingredients.filter((i) => names.has(i))
    const missing = recipe.ingredients.filter((i) => !names.has(i))
    return {
      recipe,
      ready,
      missing,
      percent: Math.round((ready.length / recipe.ingredients.length) * 100),
    }
  })
  return rows
    .filter((row) => row.percent > 0)
    .sort((a, b) => b.percent - a.percent || a.recipe.ingredients.length - b.recipe.ingredients.length)
}
const difficulty = { 简单: 1, 中等: 2, 困难: 3 }
const comparisons = {
  match: (a, b) => b.percent - a.percent || a.recipe.ingredients.length - b.recipe.ingredients.length,
  time: (a, b) => a.recipe.time - b.recipe.time,
  rating: (a, b) => (ratings[b.recipe.id] || 0) - (ratings[a.recipe.id] || 0) || b.percent - a.percent,
  difficulty: (a, b) => difficulty[a.recipe.difficulty] - difficulty[b.recipe.difficulty],
}
for (const ids of cases) {
  const data = { items: addFoods(new Map(), ids), ratings, favorites: new Set() }
  const before = original(ids)
  const adjusted = new Set()
  if (ids.includes('minced-pork')) adjusted.add('猪肉末')
  if (ids.includes('century-egg')) adjusted.add('松花蛋')
  const exclude = (row) => {
    const changed = row.recipe.ingredients.some((n) => adjusted.has(n))
    if (changed) differences.add(row.recipe.id)
    return !changed
  }
  for (const [sort, compare] of Object.entries(comparisons)) {
    const after = m.list(data, { mode: 'related', sort, query: '' }).rows
    assert.deepEqual(after.filter(exclude), [...before].sort(compare).filter(exclude))
  }
}
assert.deepEqual([...differences].sort(), ['559', '561', '569'])
console.log(
  cases.length,
  'sets × 4 sorts. Matching parity except the two documented alias fixes in recipes 559, 561 and 569.',
)
