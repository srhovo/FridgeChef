import test from 'node:test'
import assert from 'node:assert/strict'
import {
  foodById,
  ingredients,
  recipes,
  recipeById,
  findFoods,
  addFoods,
  createMatcher,
  selectedNames,
  match,
  inUse,
  group,
} from '../src/model.js'
import { newFilters } from '../src/recipes.js'
import { createStore, keys } from '../src/store.js'

function storage(initial = {}) {
  const bag = new Map(Object.entries(initial).map(([k, v]) => [keys[k], JSON.stringify(v)]))
  return {
    getItem: (key) => bag.get(key) ?? null,
    setItem(key, value) {
      if (this.fail?.(key)) throw Error('quota')
      bag.set(key, value)
    },
    removeItem(key) {
      bag.delete(key)
    },
  }
}
const from = (ids) => ({ items: addFoods(new Map(), ids), ratings: {}, favorites: new Set() })
const relates = newFilters('related')
test('食材和菜谱 ID 唯一，全部食材可查，菜谱列出的每种食材都有来源', () => {
  assert.equal(ingredients.length, 358)
  assert.equal(ingredients.length, foodById.size)
  assert.equal(recipeById.size, 582)
  assert.equal(recipes.length, recipeById.size)
  for (const item of ingredients) {
    assert.ok(findFoods(ingredients, { query: item.name, category: group(item) }).includes(item))
    assert.ok(Number.isInteger(item.defaultQuantity) && item.defaultQuantity > 0)
  }
  const all = from(ingredients.map((f) => f.id))
  assert.equal(createMatcher().list(all, relates).perfect, 582)
  assert.equal(recipes.filter((r) => !r.steps.length || !r.ingredients.length).length, 0)
})
test('勾选且有库存才匹配，匹配率仅按菜谱列出的种类', () => {
  const data = from(['egg', 'tomato'])
  const first = recipeById.get('1')
  const m = createMatcher()
  assert.equal(m.one(data.items, first).percent, 100)
  const egg = data.items.get('egg')
  egg.quantity = 0
  assert.equal(inUse(egg), false)
  assert.deepEqual(m.one(data.items, first).missing, ['鸡蛋'])
  egg.quantity = 1
  egg.inFridge = false
  assert.equal(m.one(data.items, first).percent, 50)
  egg.inFridge = true
  egg.selected = false
  assert.equal(m.one(data.items, first).percent, 50)
  egg.selected = true
  const before = m.one(data.items, first)
  egg.quantity = 777
  assert.equal(m.one(data.items, first), before)
  assert.equal(m.list(from([]), relates).total, 0)
})
test('别名与交叉别名不会重复计数，也不会随另一种食材取消而失效', () => {
  const data = from(['green-onion', 'scallion', 'century-egg', 'minced-pork'])
  const r = { ingredients: ['葱', '松花蛋', '猪肉末'] }
  assert.equal(match(r, selectedNames(data.items)).percent, 100)
  data.items.get('scallion').selected = false
  assert.equal(match(r, selectedNames(data.items)).percent, 100)
  assert.deepEqual(
    findFoods(ingredients, { query: ' 西红柿 ' }).map((i) => i.id),
    ['tomato'],
  )
  assert.equal(findFoods(ingredients, { query: '红柿', category: '肉类' }).length, 0)
  assert.ok(findFoods(ingredients, { query: '九层塔', category: '干货/其他' }).length)
})
test('15 种食材回归基线、菜系和齐全筛选以及同名菜的独立身份', () => {
  const data = from([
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
  ])
  const m = createMatcher()
  const { total, perfect } = m.list(data, relates)
  assert.deepEqual([total, perfect], [351, 58])
  const subset = m.list(data, { ...relates, category: '家常菜', onlyReady: true })
  assert.equal(subset.perfect, subset.rows.length)
  assert.ok(subset.perfect < 58)
  assert.ok(subset.rows.every((row) => row.percent === 100 && row.recipe.category === '家常菜'))
  const ids = m.list(data, { ...relates, query: '蛋炒饭' }).rows.map((m) => m.recipe.id)
  assert.ok(ids.includes('296') && ids.includes('574'))
  data.favorites.add('574')
  assert.deepEqual(
    m.list(data, newFilters('favorites')).rows.map((m) => m.recipe.id),
    ['574'],
  )
  const salad = m.list(from([]), { ...newFilters('all'), query: '西红柿' })
  assert.ok(salad.rows.some((m) => m.recipe.name === '番茄炒蛋'))
})
test('旧 checked、零值以及现代选择字段可混合加载，读入不触发回写', () => {
  const original = [
    { id: 'egg', checked: true, quantity: 0 },
    { id: 'tomato', quantity: 8, inFridge: true, selected: false },
    { id: 'rice', quantity: 3, inFridge: false, selected: true },
    { id: 'later', value: 13 },
  ]
  const s = storage({ items: original, ratings: { 1: 5 }, favorites: [1] })
  const store = createStore(s)
  assert.equal(store.data.items.get('egg').quantity, 0)
  assert.equal(store.data.items.get('tomato').selected, false)
  assert.equal(store.data.items.get('rice').selected, false)
  assert.equal(store.data.favorites.has('1'), true)
  assert.equal(s.getItem(keys.items), JSON.stringify(original))
  assert.ok(store.commit({ items: addFoods(store.data.items, ['rice', 'egg', 'potato']) }).ok)
  const after = createStore(s)
  assert.equal(after.data.items.get('egg').quantity, foodById.get('egg').defaultQuantity)
  assert.equal(after.data.items.get('egg').selected, true)
  assert.equal(after.data.items.get('rice').quantity, 3)
  assert.equal(after.data.items.get('tomato').quantity, 8)
  assert.deepEqual(JSON.parse(s.getItem(keys.items)).at(-1), original.at(-1))
})
test('同菜不同编号分别评分，4 星收藏，3 星取消，重开一致', () => {
  const s = storage()
  const store = createStore(s)
  store.rate('296', 4)
  store.rate('574', 5)
  assert.deepEqual([...store.data.favorites], ['296', '574'])
  store.rate('574', 3)
  const reread = createStore(s)
  assert.deepEqual([...reread.data.favorites], ['296'])
  assert.deepEqual(reread.data.ratings, { 296: 4, 574: 3 })
})
test('损坏或未知格式不会被空库存覆盖，独立数据仍然可用', () => {
  for (const raw of ['{', 'null', '{"version":4}', '[{"id":"egg","quantity":-2,"checked":true}]']) {
    const s = storage()
    s.setItem(keys.items, raw)
    const store = createStore(s)
    assert.ok(store.warning())
    assert.ok(store.commit(from(['egg'])).error)
    assert.equal(s.getItem(keys.items), raw)
    assert.ok(store.rate('1', 5).ok)
  }
})
test('评分第二次写入失败时，回滚已有值及首次写入，允许重试', () => {
  for (const state of [{}, { ratings: { 1: 3 }, favorites: [] }]) {
    const s = storage(state)
    const store = createStore(s)
    const before = s.getItem(keys.ratings)
    s.fail = (key) => key === keys.favorites
    assert.ok(store.rate('1', 4).error)
    assert.equal(s.getItem(keys.ratings), before)
    assert.equal(store.data.favorites.size, 0)
    assert.equal(store.data.ratings['1'], state.ratings?.['1'])
    s.fail = null
    assert.ok(store.rate('1', 4).ok)
    assert.ok(createStore(s).data.favorites.has('1'))
  }
})
test('回滚本身失败时显式提示并重新读取', () => {
  const s = storage({ ratings: { 1: 3 } })
  let calls = 0
  s.fail = () => ++calls > 1
  const store = createStore(s)
  const result = store.rate('1', 4)
  assert.equal(result.refresh, true)
  assert.ok(result.error)
  assert.equal(store.data.ratings['1'], 4)
  assert.equal(store.data.favorites.size, 0)
})
test('写入配额不足与跨标签旧快照都不能覆盖新数据', () => {
  const s = storage()
  const a = createStore(s),
    b = createStore(s)
  s.fail = () => true
  assert.ok(a.commit({ items: from(['egg']).items }).error)
  assert.equal(a.data.items.size, 0)
  s.fail = null
  assert.ok(a.commit({ items: from(['egg']).items }).ok)
  assert.equal(b.commit({ items: from(['tomato']).items }).refresh, true)
  assert.deepEqual([...b.data.items.keys()], ['egg'])
  assert.deepEqual([...createStore(s).data.items.keys()], ['egg'])
})
