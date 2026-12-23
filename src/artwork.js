import { common, portions, group, ingredients, inspiration, recipeById } from './model.js'

// Cell order follows each WebP sheet, left to right. Keep associations stable by ID.
const pantry = [
  'pork',
  'chicken',
  'ribs',
  'minced-pork',
  'chicken-wing',
  'fish',
  'milk',
  'flour',
  'noodles',
  'dumpling-wrapper',
  'green-onion',
  'ginger',
  'dried-chili',
  'sichuan-pepper',
  'light-soy',
  'cabbage',
  'eggplant',
  'lettuce',
  'radish',
  'bean-sprouts',
  'wood-ear',
  'mushroom',
  'peanut',
  'lotus-root',
  'corn-on-cob',
]
const dishes = ['3', '5', '6', '8', '10', '11', '13', '14', '15', '16', '17', '18', '19', '20', '21', '22']
const specials = [
  '68',
  '69',
  '71',
  '75',
  '78',
  '79',
  '80',
  '111',
  '217',
  '249',
  '410',
  '411',
  '413',
  '432',
  '506',
  '56',
  '456',
  '274',
  '323',
  '329',
  '26',
  '27',
  '29',
  '32',
  '153',
]
const scenes = [
  '肉类',
  '海鲜',
  '蛋奶',
  '蔬菜',
  '水果',
  '菌菇',
  '主食',
  '调料',
  '干货/其他',
  'wok',
  'pot',
  'steam',
  'bake',
  'noodles',
  'book',
  'heart',
]
function sheet(name, ids, columns) {
  return ids.map((id, n) => {
    const x = n % columns,
      y = Math.floor(n / columns)
    return [
      id,
      `<i class="art ${name}" aria-hidden="true" style="background-position:${(100 * x) / (columns - 1)}% ${(100 * y) / (columns - 1)}%"></i>`,
    ]
  })
}
const illustrations = new Map(sheet('scenes', scenes, 4))
const foods = new Map([...sheet('market', [...common, ...portions], 4), ...sheet('pantry', pantry, 5)])
const photos = new Map([
  ...sheet('inspiration', inspiration, 3),
  ...sheet('dishes', dishes, 4),
  ...sheet('specials', specials, 5),
])
// These catalogue entries are the same dish with separate ratings and directions.
for (const [variant, original] of [
  ['145', '80'],
  ['425', '12'],
  ['296', '574'],
]) {
  photos.set(variant, photos.get(original))
}
const ingredientArt = new Map(
  ingredients.filter((f) => foods.has(f.id)).map((f) => [f.name, foods.get(f.id)]),
)

export const scene = (key) => illustrations.get(key) || illustrations.get('book')
export const hasDrawing = (food) => foods.has(food.id)
export function foodArt(food) {
  return `<span class="food" aria-hidden="true">${foods.get(food.id) || scene(group(food))}</span>`
}

// When a dish has no individual photograph show its ingredients or the cooking method.
// Never assign a stock dish photograph by a loose substring or an array offset.
function technique(name) {
  if (/蒸|包子|馒头/.test(name)) return 'steam'
  if (/汤|炖|煲|羹|粥|焖|煮/.test(name)) return 'pot'
  if (/炒|爆|煎|炸|烧|熘|煸/.test(name)) return 'wok'
  if (/面条|面$|粉丝|米粉/.test(name)) return 'noodles'
  if (/蛋糕|布丁|饼干|烘焙/.test(name)) return 'bake'
  return 'book'
}
export function photo(id) {
  if (photos.has(id)) return `<span class="photo" aria-hidden="true">${photos.get(id)}</span>`
  const recipe = recipeById.get(id)
  const featured = recipe.ingredients
    .map((n) => ingredientArt.get(n))
    .filter(Boolean)
    .slice(0, 3)
  const art = featured.length ? featured.join('') : scene(technique(recipe.name))
  return `<span class="photo still-life" aria-hidden="true">${art}</span>`
}
