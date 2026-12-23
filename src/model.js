import ingredients from './data/ingredients.json' with { type: 'json' }
import recipes from './data/recipes.json' with { type: 'json' }

export { ingredients, recipes }
export const foodById = new Map(ingredients.map((item) => [item.id, item]))
export const recipeById = new Map(recipes.map((recipe) => [recipe.id, recipe]))
export const categories = [...new Set(ingredients.map(group))]
export const cuisines = [...new Set(recipes.map((recipe) => recipe.category))]
export const common = ['tomato', 'egg', 'potato', 'broccoli', 'beef', 'tofu', 'carrot', 'cucumber']
export const portions = [
  'pork-belly',
  'pepper',
  'shiitake',
  'rice',
  'chicken-leg',
  'shrimp',
  'onion',
  'garlic',
]
export const inspiration = ['1', '23', '4', '7', '12', '574', '2', '9', '571']
export const normalize = (value) => value.trim().toLowerCase()
export const inUse = (row) => row.inFridge && row.selected && row.quantity > 0
export const isQuantity = (value) => Number.isSafeInteger(value) && value >= 0
export const quantityLabel = (qty, unit) => `${qty} ${unit}`

// Keep the two original catalogue categories intact in storage but present a single filter.
export function group(item) {
  return item.category === '其他' ? '干货/其他' : item.category
}
const searchIndex = new Map(
  ingredients.map((item) => [item.id, [item.name, ...item.aliases].join('\n').toLowerCase()]),
)
export function findFoods(list, { category, query }) {
  const q = normalize(query)
  return list.filter(
    (item) => (!category || group(item) === category) && (!q || searchIndex.get(item.id).includes(q)),
  )
}

export function addFoods(current, ids) {
  const added = new Map()
  for (const id of ids) {
    const existing = current.get(id)
    if ((existing?.inFridge && existing.quantity > 0) || !foodById.has(id)) continue
    added.set(id, {
      id,
      quantity: existing?.quantity || foodById.get(id).defaultQuantity,
      inFridge: true,
      selected: true,
    })
  }
  for (const [id, row] of current) if (!added.has(id)) added.set(id, row)
  return added
}

export function selectedNames(items) {
  const result = new Set()
  for (const row of items.values()) {
    if (!inUse(row)) continue
    const food = foodById.get(row.id)
    result.add(food.name)
    for (const alias of food.aliases) result.add(alias)
  }
  return result
}

export function match(recipe, names) {
  const ready = [],
    missing = []
  for (const name of recipe.ingredients) (names.has(name) ? ready : missing).push(name)
  const percent = Math.round((ready.length * 100) / recipe.ingredients.length)
  return { recipe, ready, missing, percent }
}

// Lazily build reverse indexes. Changing a positive quantity or a rating does not
// invalidate matches. Multiple names (e.g. 葱) can be shared by different foods.
let dishesByName, recipeSearch
function indexDishes() {
  dishesByName = new Map()
  recipeSearch = new Map()
  const aliases = new Map()
  for (const item of ingredients) {
    const all = [item.name, ...item.aliases]
    for (const name of all) aliases.set(name, [...(aliases.get(name) || []), ...all])
  }
  for (const r of recipes) {
    for (const name of r.ingredients) {
      if (!dishesByName.has(name)) dishesByName.set(name, [])
      dishesByName.get(name).push(r)
    }
    recipeSearch.set(
      r.id,
      [r.name, ...r.ingredients.flatMap((n) => aliases.get(n) || [n])].join('\n').toLowerCase(),
    )
  }
}
const difficulty = { 简单: 1, 中等: 2, 困难: 3 }
const byMatch = (a, b) =>
  b.percent - a.percent || a.recipe.ingredients.length - b.recipe.ingredients.length
const byStars = (ratings) => (a, b) => (ratings[b.recipe.id] || 0) - (ratings[a.recipe.id] || 0)

export function createMatcher() {
  let signature, names, related, all
  const memo = new Map()
  function update(items) {
    const ids = []
    for (const row of items.values()) if (inUse(row)) ids.push(row.id)
    const next = ids.join('|')
    if (signature !== next) {
      signature = next
      names = selectedNames(items)
      memo.clear()
      related = all = undefined
    }
  }
  function result(recipe) {
    if (!memo.has(recipe.id)) memo.set(recipe.id, match(recipe, names))
    return memo.get(recipe.id)
  }
  function base(mode, favorites) {
    if (mode === 'favorites') return recipes.filter((r) => favorites.has(r.id)).map(result)
    if (mode === 'all') return (all ??= recipes.map(result))
    if (related) return related
    if (!dishesByName) indexDishes()
    const candidates = new Set()
    for (const name of names) for (const r of dishesByName.get(name) || []) candidates.add(r)
    // Original catalogue order is the last tie-breaker, including for same-name recipes.
    return (related = recipes
      .filter((r) => candidates.has(r))
      .map(result)
      .sort(byMatch))
  }
  function list({ items, ratings, favorites }, { mode, sort, category, query, onlyReady }) {
    update(items)
    const q = normalize(query)
    if (q && !recipeSearch) indexDishes()
    let rows = base(mode, favorites)
    if (category || q)
      rows = rows.filter(
        ({ recipe }) =>
          (!category || recipe.category === category) && (!q || recipeSearch.get(recipe.id).includes(q)),
      )
    const total = rows.length
    const perfect = rows.reduce((n, row) => n + Number(row.percent === 100), 0)
    if (onlyReady) rows = rows.filter((row) => row.percent === 100)
    const compare = {
      rating: byStars(ratings),
      time: (a, b) => a.recipe.time - b.recipe.time,
      difficulty: (a, b) => difficulty[a.recipe.difficulty] - difficulty[b.recipe.difficulty],
      match: byMatch,
    }[sort]
    // A browse-only list has no match scores to rank. Keep the original recipe order.
    const naturalOrder = sort === 'match' && (mode === 'related' || !names.size)
    if (compare && !naturalOrder) rows = [...rows].sort(compare)
    return { rows, total, perfect }
  }
  return {
    list,
    one(items, recipe) {
      update(items)
      return result(recipe)
    },
  }
}
