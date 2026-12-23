import { common, portions, inspiration, group } from './model.js'

const paths = {
  home: 'M3 10.5 12 3l9 7.5V20a1 1 0 0 1-1 1h-5v-7H9v7H4a1 1 0 0 1-1-1Z',
  fridge:
    'M7 2.5h10a2 2 0 0 1 2 2V20a1 1 0 0 1-1 1H6a1 1 0 0 1-1-1V4.5a2 2 0 0 1 2-2ZM5 10h14M8.5 6v1M8.5 13v3M8 21v1M16 21v1',
  recipes:
    'M6 12a4 4 0 0 1 1-8 5.5 5.5 0 0 1 10 0 4 4 0 0 1 1 8v8a1 1 0 0 1-1 1H7a1 1 0 0 1-1-1ZM6 17h12M10 9l.5 3M14 9l-.5 3',
  heart:
    'M20.6 5.7a5.45 5.45 0 0 0-7.8 0L12 6.5l-.8-.8a5.5 5.5 0 0 0-7.8 7.8l8.6 8 8.6-8a5.5 5.5 0 0 0 0-7.8Z',
  search: 'M18 10.5a7.5 7.5 0 1 1-15 0 7.5 7.5 0 1 1 15 0ZM16 16l5 5',
  clock: 'M21 12a9 9 0 1 1-18 0 9 9 0 1 1 18 0ZM12 7v5l3 2',
  plus: 'M5 12h14M12 5v14',
  minus: 'M5 12h14',
  check: 'M4.5 12.5l5 5L20 7',
  close: 'M6 6l12 12M18 6 6 18',
  arrow: 'M4 12h16m-6-6 6 6-6 6',
  left: 'm15 6-6 6 6 6',
  right: 'm9 6 6 6-6 6',
  down: 'm6 9 6 6 6-6',
  rotate: 'M3.5 10a8.7 8.7 0 0 1 15.7-3L21 10M21 4v6h-6M20.5 14a8.7 8.7 0 0 1-15.7 3L3 14M3 20v-6h6',
  trash: 'M3 6h18M9 6V3h6v3m-10 0 1 13a2 2 0 0 0 2 2h8a2 2 0 0 0 2-2l1-13M10 10v7M14 10v7',
  star: 'm12 2 3.1 6.3 7 1-5.1 4.9 1.2 7L12 18l-6.2 3.2 1.2-7-5.1-4.9 7-1Z',
  sort: 'M3 6h12M3 12h9M3 18h5M18 8v12m-3.5-3.5L18 20l3.5-3.5',
  leaf: 'M20 3C17 5 9 2 5 8c-3 4-1 10 3 11 6 2 11-2 12-9 .3-2 .5-5 0-7ZM3 21 15 9',
  bag: 'M5 7h14l1.5 13H3.5L5 7Zm3 1V6a4 4 0 1 1 8 0v2',
  sun: 'M16.5 12a4.5 4.5 0 1 1-9 0 4.5 4.5 0 1 1 9 0ZM12 2v2m0 16v2M2 12h2m16 0h2M5 5l1.4 1.4m11.2 11.2L19 19M5 19l1.4-1.4M17.6 6.4 19 5',
  book: 'M12 6c-3-2-6-2-10-1v14c4-1 7-1 10 1 3-2 6-2 10-1V5c-4-1-7-1-10 1Zm0 0v14',
  moon: 'M20 15A9 9 0 0 1 9 3a9.2 9.2 0 1 0 11 12Z',
  fork: 'M4 3v5a3 3 0 0 0 6 0V3M7 3v18m12-1V3q-5 3-4 11h4',
  spark: 'M10 3q0 9 8 9-8 0-8 9 0-9-8-9 8 0 8-9ZM19 2v6m-3-3h6',
}
export const esc = (s) =>
  String(s).replace(
    /[&<>"']/g,
    (c) =>
      ({
        '&': '&amp;',
        '<': '&lt;',
        '>': '&gt;',
        '"': '&quot;',
        "'": '&#39;',
      })[c],
  )
export const icon = (name) =>
  `<svg class="icon i-${name}" aria-hidden="true" viewBox="0 0 24 24"><path d="${paths[name]}"/></svg>`
export const act = (action, id = '') => `data-action="${action}" data-id="${esc(id)}"`
export const nav = { home: '首页', fridge: '我的冰箱', recipes: '菜谱', heart: '收藏' }

export function header() {
  return `<div class="bar wrap">
    <button class="brand" ${act('nav', 'home')}><span>${icon('fridge')}<i></i></span>冰箱管家</button>
    <nav aria-label="主导航">${Object.entries(nav)
      .map(([id, name]) => `<button ${act('nav', id)}>${icon(id)}${name}</button>`)
      .join('')}</nav>
    <button class="global-search" ${act('search')} aria-label="搜索全部菜谱">${icon('search')}<span>搜索菜谱</span><kbd>/</kbd></button>
  </div>`
}

export function search(key, value, placeholder) {
  return `<div class="search">
    ${icon('search')}<input id="${key}-search" data-search="${key}" type="search" enterkeyhint="search" autocomplete="off" placeholder="${placeholder}" aria-label="${placeholder}" value="${esc(value)}">
    <button class="square" ${act('clear', key)} aria-label="清除搜索" ${value ? '' : 'hidden'}>${icon('close')}</button>
  </div>`
}
export function filters(key, choices, active) {
  return `<div class="filters" role="group" aria-label="分类">${['', ...choices]
    .map(
      (value) =>
        `<button ${act(key, value)} aria-pressed="${active === value}"><span>${value || '全部'}</span></button>`,
    )
    .join('')}</div>`
}
export function empty(iconName, title, note, action, label) {
  return `<section class="empty"><span>${icon(iconName)}</span><h2>${title}</h2><p>${note}</p>
    ${action ? `<button class="secondary" ${act(action)}>${label}${icon('right')}</button>` : ''}</section>`
}
export function sheetTitle(title) {
  return `<div class="sheet-title"><h2 id="sheet-title">${title}</h2><button type="button" class="square" ${act('cancel')} aria-label="关闭">${icon('close')}</button></div>`
}
export const sheetError = '<p id="sheet-error" role="alert" hidden></p>'

const art = new Map([...common, ...portions].map((id, index) => [id, index]))
const groupIcons = {
  肉类: 'fork',
  海鲜: 'fork',
  蛋奶: 'fridge',
  蔬菜: 'leaf',
  菌菇: 'leaf',
  水果: 'leaf',
  主食: 'recipes',
}
function position(index, columns) {
  const x = index % columns,
    y = Math.floor(index / columns)
  return `background-position:${(x * 100) / (columns - 1)}% ${(y * 100) / (columns - 1)}%`
}
export function foodArt(food) {
  const index = art.get(food.id)
  return index == null
    ? `<span class="food fallback">${icon(groupIcons[group(food)] || 'bag')}</span>`
    : `<span aria-hidden="true" class="food sprite" style="${position(index, 4)}"></span>`
}
export function photo(id) {
  const index = inspiration.indexOf(id)
  return index < 0
    ? ''
    : `<span class="photo" aria-hidden="true"><i style="${position(index, 3)}"></i></span>`
}
export function meta(recipe) {
  return `<span class="meta">${icon('clock')}${recipe.time} 分钟<i></i>${recipe.difficulty}<i></i>${recipe.category}</span>`
}
export function stars(recipe, score = 0) {
  return `<div class="stars" role="group" aria-label="给${recipe.name}评分">${[1, 2, 3, 4, 5]
    .map(
      (n) =>
        `<button ${act('rate', recipe.id)} data-value="${n}" aria-pressed="${n === score}" aria-label="${n} 星" class="${n <= score ? 'filled' : ''}">${icon('star')}</button>`,
    )
    .join('')}</div>`
}
