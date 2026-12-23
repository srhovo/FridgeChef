import { cuisines, recipes } from './model.js'
import { icon, act, meta, search, filters, empty, stars } from './ui.js'
import { photo, scene } from './artwork.js'
import { countSelected, ideas } from './inventory.js'

const sorts = { match: '匹配度', rating: '我的评分', time: '用时最短', difficulty: '难度最低' }
export const pageSize = 12
export const newFilters = (mode) => ({
  mode,
  sort: mode === 'favorites' ? 'rating' : 'match',
  category: '',
  query: '',
  onlyReady: false,
  limit: pageSize,
})

export function menu(data, state) {
  const fav = state.mode === 'favorites'
  const chosen = countSelected(data.items)
  const tabs = `<div class="modes">
    <button ${act('mode', 'related')} aria-pressed="${state.mode === 'related'}">按食材推荐</button>
    <button ${act('mode', 'all')} aria-pressed="${state.mode === 'all'}">全部菜谱</button></div>`
  const none = fav && !data.favorites.size
  const ratingNote = '给喜欢的菜打 4 星或 5 星，就能在这里找到它。'
  if (none)
    return `<div class="page-head"><h1>我的收藏</h1></div>
    ${empty('heart', '还没有收藏的菜谱', ratingNote, 'show-all', '去看菜谱')}
    <section class="home-block"><div class="section-head"><h2>从这些家常菜开始</h2></div>
    <div class="ideas">${ideas(0, data.favorites)}</div></section>`
  const heading = fav
    ? `<div class="page-head saved-heading"><div><h1>我的收藏</h1>
      <p>已收藏 ${data.favorites.size} 道 · 低于 4 星取消收藏</p></div>${scene('heart')}</div>`
    : `<div class="page-head menu-head"><div>${scene('book')}<h1>菜谱</h1></div>${tabs}</div>
    <div class="context">
      <button class="link" ${act('fridge')}>${icon('fridge')}已选 ${chosen} 种食材${icon('right')}</button>
      <span>${state.mode === 'related' ? '4 星起自动收藏' : `共收录 ${recipes.length} 道菜谱`}</span>
    </div>`
  return `${heading}
    <div class="tools">
      <div class="finder">${search('menu', state.query, '搜索菜名或食材')}
        <label class="sort">${icon('sort')}<select aria-label="排序方式">
        ${Object.entries(sorts)
          .map(
            ([value, label]) =>
              `<option value="${value}" ${state.sort === value ? 'selected' : ''}>${!chosen && value === 'match' ? '默认顺序' : label}</option>`,
          )
          .join('')}</select>${icon('down')}</label></div>
      ${filters('cuisine', cuisines, state.category)}
    </div><div id="matches"></div>`
}

export function resultsInfo({ total, perfect, rows }, state, selected) {
  const filtered = state.query.trim() || state.category
  let status = ''
  if (!rows.length) {
    if (state.onlyReady) {
      status = empty(
        'recipes',
        '当前没有配齐的菜谱',
        '取消「食材齐全」可查看还差哪些食材。',
        'ready',
        '显示所有结果',
      )
    } else if (filtered) {
      status = empty('search', '没有匹配的菜谱', '换个关键词，或试试其他分类。', 'reset-menu', '清除筛选')
    } else if (!selected) {
      status = empty(
        'fridge',
        '先选几样食材吧',
        '勾选冰箱里想用的食材，就能看到推荐。',
        'fridge',
        '去我的冰箱',
      )
    } else {
      status = empty(
        'book',
        '暂时没有相关菜谱',
        '试着多选几种食材，或从全部菜谱里找灵感。',
        'show-all',
        '浏览全部菜谱',
      )
    }
  }
  const info = `<div class="row-actions">
    <span role="status">${state.mode === 'related' ? '相关' : '共'} ${total} 道</span>
    <button class="ready" ${selected || state.onlyReady ? '' : 'hidden'} ${act('ready')} aria-pressed="${state.onlyReady}"><span class="check">${icon('check')}</span>食材齐全 ${perfect} 道</button>
    </div>`
  return `${info}${status}<div id="cards"></div><div id="more"></div>`
}
export function moreButton(limit, total) {
  return limit < total
    ? `<button class="secondary" ${act('more')}>显示更多（${limit} / ${total}）${icon('down')}</button>`
    : ''
}

export function recipeCard({ recipe, percent, ready, missing }, data, comparing) {
  const saved = data.favorites.has(recipe.id)
  return `<article class="recipe" data-recipe="${recipe.id}">
    <button class="read" ${act('detail', recipe.id)}>
      ${photo(recipe.id)}
      <span class="card-copy">
      <span class="card-title"><strong>${recipe.name}<span class="saved" ${saved ? '' : 'hidden'} aria-label="已收藏">${icon('heart')}</span></strong>
        ${comparing ? `<span class="badge ${missing.length ? 'partial' : ''}">${!missing.length ? '齐全 100%' : `匹配 ${percent}%`}</span>` : icon('right')}</span>
      ${meta(recipe)}
      ${ready.length ? `<span class="line"><span>已备</span>${ready.join('、')}</span>` : ''}
      ${missing.length ? `<span class="line ${comparing ? 'missing' : ''}"><span>${comparing ? '还缺' : '食材'}</span>${missing.join('、')}</span>` : ''}
      </span>
    </button>
    <div class="card-bottom">${stars(recipe, data.ratings[recipe.id])}
      <button class="link" ${act('detail', recipe.id)} aria-label="查看${recipe.name}做法">做法${icon('right')}</button></div>
  </article>`
}

export function detail(result, data, done, from) {
  const { recipe: r, ready, missing } = result
  const saved = data.favorites.has(r.id)
  const comparing = countSelected(data.items) > 0
  return `<article class="detail">
    <button class="link back" ${act('back')}>${icon('left')}返回${from}</button>
    <section class="recipe-intro">${photo(r.id)}
      <div><h1>${r.name}</h1>${meta(r)}
      <div id="score">${stars(r, data.ratings[r.id])}
      <span class="saved" ${saved ? '' : 'hidden'}>${icon('heart')}已收藏</span></div>
      <p class="muted">4 星及以上自动收藏</p></div>
    </section>
    <div class="cooking">
    <section class="mise">
      <h2>所需食材<small>${comparing ? `${ready.length} / ${r.ingredients.length} 已备` : `${r.ingredients.length} 种`}</small></h2>
      <div>${ready.map((n) => `<span class="ok">${icon('check')}${n}</span>`).join('')}
      ${missing.map((n) => `<span class="${comparing ? 'missing' : 'needed'}">${comparing ? '缺 ' : ''}${n}</span>`).join('')}</div>
      <p class="muted">${comparing ? '按食材种类匹配，用量和调味料请核对步骤。' : '用量和调味料请核对步骤。'}</p>
    </section>
    <section class="directions">
      <div id="progress">${progress(done.size, r.steps.length)}</div>
      <ol>${r.steps
        .map(
          (step, i) => `<li>
        <button class="step" ${act('step', i)} aria-pressed="${done.has(i)}">
        <span>${i + 1}</span>${step}<span class="check">${icon('check')}</span></button>
      </li>`,
        )
        .join('')}</ol>
      <p class="finish" ${done.size === r.steps.length ? '' : 'hidden'}>${icon('check')}全部完成，开饭啦！</p>
    </section>
    </div>
  </article>`
}

export function progress(count, total) {
  const percent = Math.round((count * 100) / total)
  return `<div class="section-head"><h2>烹饪步骤<small>${count} / ${total}</small></h2>
    <div><span role="status">${percent}%</span><button class="link" ${act('reset')} ${count ? '' : 'disabled'}>${icon('rotate')}重置</button></div>
    </div><progress max="${total}" value="${count}" aria-label="制作进度"></progress>`
}
