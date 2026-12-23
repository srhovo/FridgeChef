import { foodArt, photo, scene, hasDrawing } from './artwork.js'
import {
  ingredients,
  common,
  foodById,
  recipeById,
  categories,
  inspiration,
  findFoods,
  inUse,
  quantityLabel,
  group,
} from './model.js'
import { act, icon, meta, search, filters, empty, sheetTitle, sheetError } from './ui.js'

export const stock = (items) => [...items.values()].filter((i) => i.inFridge)
export const countSelected = (items) => [...items.values()].filter(inUse).length
const scopes = {
  all: ['全部库存', () => true],
  selected: ['已选中', inUse],
  empty: ['已用完', (row) => !row.quantity],
}
export function available(items, filter) {
  const [, accept] = scopes[filter.scope || 'all']
  return findFoods(
    stock(items)
      .filter(accept)
      .map((row) => foodById.get(row.id)),
    filter,
  )
}
export function inventoryStatus(items, scope) {
  const records = stock(items)
  return Object.entries(scopes)
    .map(
      ([key, [label, accept]]) =>
        `<button ${act('scope', key)} aria-pressed="${scope === key}">${label}<b>${records.filter(accept).length}</b></button>`,
    )
    .join('')
}

export function home({ items, favorites }, quick, batch) {
  const date = new Date()
  const day = ['日', '一', '二', '三', '四', '五', '六'][date.getDay()]
  const inventory = stock(items).filter((i) => i.quantity > 0)
  const selected = countSelected(items)
  const total = inventory.length
  const action = selected ? 'match' : total ? 'fridge' : 'open-add'
  const label = selected ? '查看推荐' : total ? '选择食材' : '添加食材'
  const lead = total
    ? `库存 <b>${total}</b><span> 种</span> · 已选 <b>${selected}</b><span> 种</span>`
    : '用现有食材找好菜'
  const tiles = quick ? common : inventory.slice(0, 7).map((i) => i.id)
  return `<section class="hero">
    <div class="hero-copy">
      <p class="date">${icon(date.getHours() >= 18 || date.getHours() < 6 ? 'moon' : 'sun')}${date.getMonth() + 1} 月 ${date.getDate()} 日<span></span>星期${day}</p>
      <h1>今天<em>吃什么<svg viewBox="0 0 140 14" aria-hidden="true"><path d="M4 10Q57 -1 136 7" stroke="currentColor" stroke-width="7" fill="none" stroke-linecap="round"/></svg></em>？</h1>
      <p class="hero-sub">${lead}</p>
      <button class="primary" ${act(action)}>${selected ? icon('recipes') : total ? icon('fridge') : icon('plus')}${label}${selected ? icon('arrow') : ''}</button>
    </div><div class="kitchen" aria-hidden="true"></div>
  </section>
  <section class="home-block">
    <div class="section-head"><h2>${quick ? '常用食材' : '我的冰箱'}${!quick ? `<small>${total} 种</small>` : ''}</h2>
    <button class="link" ${act(quick ? 'open-add' : 'fridge')}>${quick ? '全部食材' : '管理食材'}${icon('right')}</button></div>
    <div class="tile-grid">${tiles.map((id) => homeTile(foodById.get(id), items.get(id))).join('')}
      ${quick ? '' : `<button class="tile extra" ${act(total > 7 ? 'fridge' : 'open-add')}>${icon(total > 7 ? 'right' : 'plus')}${total > 7 ? `+${total - 7} 种` : '添加食材'}</button>`}
    </div>
  </section>
  <section class="home-block">
    <div class="section-head"><h2>今日灵感</h2><button class="link" ${act('cycle')}>${icon('rotate')}换一批</button></div>
    <div id="ideas" class="ideas">${ideas(batch, favorites)}</div>
  </section>
  <footer class="edition"><span>冰箱管家 · ${document.querySelector('meta[name="build"]').content}</span>
    ${location.protocol === 'https:' ? `<button class="link" ${act('reload')}>${icon('rotate')}重新加载</button>` : ''}</footer>`
}

function homeTile(food, row) {
  const saved = row?.inFridge
  return `<button class="tile" ${act(saved ? 'edit' : 'quick', food.id)} aria-label="${saved ? '修改' : '添加'}${food.name}${saved ? '，' + row.quantity + food.unit : ''}">
    ${foodArt(food)}<span class="tile-label">${food.name}</span>
    ${saved ? `<small>${quantityLabel(row.quantity, food.unit)}</small>` : ''}
    <span class="tile-mark ${saved ? 'added' : ''}" ${saved && !inUse(row) ? 'hidden' : ''}>${icon(saved ? 'check' : 'plus')}</span>
  </button>`
}
export function ideas(batch, favorites) {
  return inspiration
    .slice(batch * 3, batch * 3 + 3)
    .map((id) => {
      const r = recipeById.get(id)
      return `<button class="idea" ${act('detail', id)}>
      ${photo(id)}<strong>${r.name}${favorites.has(id) ? icon('heart') : ''}</strong>${meta(r)}
    </button>`
    })
    .join('')
}

export function fridge(items, filter) {
  const filled = stock(items).length > 0
  return `<div class="page-head fridge-head"><div>${scene('蔬菜')}<h1>我的冰箱</h1></div><button class="primary" ${act('open-add')}>${icon('plus')}添加食材</button></div>
    <div class="tools" ${filled ? '' : 'hidden'}>
      <div id="stock-status" role="group" aria-label="库存状态">${inventoryStatus(items, filter.scope)}</div>
      ${search('fridge', filter.query, '搜索冰箱里的食材或别名')}
      ${filters('category', categories, filter.category)}</div>
    <div id="inventory">${rows(items, filter)}</div>
    <aside id="summary" ${filled ? '' : 'hidden'}>${summary(items)}</aside>`
}
export function summary(items) {
  const count = countSelected(items)
  return `<div class="summary-inner wrap"><span>已选 <b>${count}</b> 种食材</span>
    <button class="primary" ${act('match')} ${count ? '' : 'disabled'}>查看推荐${icon('arrow')}</button></div>`
}
export function rows(items, filter) {
  const foods = available(items, filter)
  if (!foods.length) {
    if (filter.query || filter.category)
      return empty(
        'search',
        '没找到食材',
        '换个关键词，或查看冰箱里的全部食材。',
        'reset-fridge',
        '重置筛选',
      )
    if (filter.scope === 'selected')
      return empty(
        'book',
        '还没选食材',
        '勾选想用的食材，就能按库存找菜谱。',
        'reset-fridge',
        '查看全部库存',
      )
    if (filter.scope === 'empty')
      return empty(
        '蔬菜',
        '没有用完的食材',
        '数量减到 0 的食材会自动归到这里。',
        'reset-fridge',
        '查看全部库存',
      )
    return empty(
      'fridge',
      '冰箱还是空的',
      '把手边的食材加入冰箱，就能按食材找菜谱。',
      'open-add',
      '挑选食材',
    )
  }
  return `<div class="row-actions"><span>共 ${foods.length} 种<small> · 点数量可修改</small></span>
    <div>${
      filter.scope === 'empty'
        ? `<button class="link" ${act('open-add')}>补充食材${icon('right')}</button>`
        : `
      ${filter.scope === 'selected' ? '' : `<button class="link" ${act('all')}>全选当前</button>`}
      <button class="link" ${act('none')}>取消选择</button>`
    }</div></div>
    <div class="stock-list">${foods.map((food) => rowHTML(items.get(food.id))).join('')}</div>`
}
export function rowHTML(row) {
  const { id, quantity } = row
  const food = foodById.get(id)
  const checked = inUse(row)
  return `<article class="stock-row" data-row="${id}">
    <button class="choose" ${act('select', id)} aria-pressed="${checked}" ${!quantity ? 'disabled' : ''}>
      <span class="check">${icon('check')}</span>${foodArt(food)}
      <span class="row-label">${food.name}<small>${quantity ? group(food) : '已用完'}</small></span>
    </button>
    <div class="stepper">
      <button class="square" ${act('minus', id)} aria-label="减少${food.name}" ${!quantity ? 'disabled' : ''}>${icon('minus')}</button>
      <button class="qty" ${act('edit', id)} aria-label="修改${food.name}数量，${quantity}${food.unit}">${quantityLabel(quantity, food.unit)}</button>
      <button class="square" ${act('plus', id)} aria-label="增加${food.name}" ${quantity === Number.MAX_SAFE_INTEGER ? 'disabled' : ''}>${icon('plus')}</button>
    </div>
    <button class="square remove" ${act('remove', id)} aria-label="移除${food.name}">${icon('trash')}</button>
  </article>`
}

export function addSheet(items, draft) {
  return `${sheetTitle('添加食材')}${search('add', draft.query, '搜索食材或别名，如西红柿')}
    ${filters('add-category', categories, draft.category)}
    <div id="catalog">${catalog(items, draft)}</div>
    <div id="picked" role="group" aria-label="待添加的食材" hidden></div>
    ${sheetError}
    <div class="sheet-actions"><button class="secondary" ${act('cancel')}>取消</button>
    <button class="primary" ${act('save-add')} disabled>选好后添加</button></div>`
}

export function catalog(items, draft) {
  const list = findFoods(ingredients, draft)
  const groups = new Map(categories.map((cat) => [cat, []]))
  for (const item of list) groups.get(group(item)).push(item)
  if (!list.length)
    return empty('search', '没有匹配的食材', '试试更短的名称，或切换分类。', 'reset-add', '查看全部食材')
  return [...groups]
    .filter(([, foods]) => foods.length)
    .map(([cat, foods]) => {
      // Place the frequently used items first. The category heading illustrates
      // the compact list, instead of repeating the same picture on every button.
      const illustrated = [],
        compact = []
      for (const food of foods) {
        const art = hasDrawing(food)
        const row = items.get(food.id)
        const saved = row?.inFridge && row.quantity > 0
        const pressed = draft.ids.has(food.id)
        const note = saved
          ? '已在冰箱'
          : (row?.inFridge ? '补货 ' : '') + quantityLabel(row?.quantity || food.defaultQuantity, food.unit)
        const button = `<button ${act('pick', food.id)} aria-pressed="${pressed}" ${saved ? 'disabled' : ''}>
          ${art ? foodArt(food) : ''}<span class="pick-info">${food.name}<small>${note}</small></span>
          ${icon(saved || pressed ? 'check' : 'plus')}</button>`
        if (art) illustrated.push(button)
        else compact.push(button)
      }
      return `<section><h3>${scene(cat)}${cat}<small>${foods.length} 种</small></h3>
        ${illustrated.length ? `<div class="catalog-grid">${illustrated.join('')}</div>` : ''}
        ${compact.length ? `<div class="catalog-grid compact">${compact.join('')}</div>` : ''}
        </section>`
    })
    .join('')
}

export function pickedFood(id) {
  const food = foodById.get(id)
  return `<button class="picked-chip" ${act('unpick', id)} aria-label="取消添加${food.name}">${food.name}${icon('close')}</button>`
}

export function editSheet(row, removing) {
  const food = foodById.get(row.id)
  if (removing)
    return `${sheetTitle('移出冰箱')}
    <div class="edit-label">${foodArt(food)}${food.name} · ${row.quantity} ${food.unit}</div>
    <p>确定从冰箱移除吗？${row.quantity ? '下次添加会记住这个数量。' : '下次添加会恢复默认数量。'}</p>
    ${sheetError}<div class="sheet-actions"><button class="secondary" ${act('cancel')}>取消</button>
    <button class="danger" ${act('confirm-remove')}>确认移除</button></div>`
  return `<div class="edit-sheet">${sheetTitle('修改数量')}
    <label class="edit-label" for="quantity">${foodArt(food)}${food.name}</label>
    <div class="amount"><input id="quantity" type="text" value="${row.quantity}" inputmode="numeric" enterkeyhint="done" autocomplete="off"><span>${food.unit}</span></div>
    <p class="muted">填 0 表示已用完，暂不参与菜谱匹配。</p>
    ${sheetError}<div class="sheet-actions"><button type="button" class="secondary" ${act('cancel')}>取消</button>
    <button class="primary" ${act('save-qty')}>保存数量</button></div></div>`
}
