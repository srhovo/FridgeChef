import { addFoods, createMatcher, foodById, isQuantity, recipeById } from './model.js'
import { createStore, keys } from './store.js'
import { header, icon, nav, act } from './ui.js'
import {
  home,
  ideas,
  stock,
  countSelected,
  available,
  inventoryStatus,
  fridge,
  rows,
  rowHTML,
  summary,
  addSheet,
  catalog,
  pickedFood,
  editSheet,
} from './inventory.js'
import {
  menu,
  resultsInfo,
  recipeCard,
  moreButton,
  detail,
  progress,
  newFilters,
  pageSize,
} from './recipes.js'

const $ = (id) => document.getElementById(id)
const main = $('main')
const sheet = $('sheet')
const toast = $('message')
let storage
try {
  storage = window.localStorage
} catch {
  /* Restricted preview or private context. */
}
const store = createStore(storage)
const matcher = createMatcher()
const steps = new Map()
const newInventoryFilter = () => ({ category: '', query: '', scope: 'all' })
const fridgeFilter = newInventoryFilter()
const menus = { recipes: newFilters('related'), heart: newFilters('favorites') }
let route = { view: 'home' }
let quick = false,
  batch = 0,
  results
let modal, timer, undo
const emptyFilter = () => ({ category: '', query: '' })
const dish = () => recipeById.get(route.id)
function done() {
  if (!steps.has(route.id)) steps.set(route.id, new Set())
  return steps.get(route.id)
}
function dismiss() {
  clearTimeout(timer)
  toast.hidden = true
  undo = null
}
function notify(message, restore) {
  dismiss()
  undo = restore
  toast.textContent = message
  if (restore) toast.insertAdjacentHTML('beforeend', `<button ${act('undo')}>撤销</button>`)
  toast.hidden = false
  timer = setTimeout(dismiss, restore ? 6000 : 3000)
}
function warn() {
  $('notice').textContent = store.warning()
  $('notice').hidden = !store.warning()
}
function saved(result) {
  dismiss()
  if (result.ok) return true
  if (result.refresh) {
    if (sheet.open) closeSheet()
    render()
  }
  if (sheet.open) {
    $('sheet-error').hidden = false
    $('sheet-error').textContent = result.error
  } else notify(result.error)
  return false
}

function reflectFilter(container) {
  const active = container.querySelector('.filters [aria-pressed=true]')
  if (!active) return
  const bar = active.parentElement
  const box = bar.getBoundingClientRect(),
    item = active.getBoundingClientRect()
  if (item.right > box.right || item.left < box.left)
    bar.scrollLeft += item.left - box.left - (box.width - item.width) / 2
}
function selectFilter(button) {
  button.parentElement.querySelector('[aria-pressed=true]')?.setAttribute('aria-pressed', 'false')
  button.setAttribute('aria-pressed', 'true')
  reflectFilter(button.closest('dialog,main'))
}

function render() {
  const data = store.data
  const { view, from } = route
  if (view === 'fridge' && !stock(data.items).length) Object.assign(fridgeFilter, newInventoryFilter())
  warn()
  document.body.dataset.view = view
  for (const btn of document.querySelectorAll('nav button')) {
    if (btn.dataset.id === (from || view)) btn.setAttribute('aria-current', 'page')
    else btn.removeAttribute('aria-current')
  }
  results = null
  switch (view) {
    case 'home':
      main.innerHTML = home(data, quick, batch)
      break
    case 'fridge':
      main.innerHTML = fridge(data.items, fridgeFilter)
      break
    case 'detail':
      main.innerHTML = detail(matcher.one(data.items, dish()), data, done(), nav[from])
      break
    default:
      main.innerHTML = menu(data, menus[view])
      refreshMenu(false)
  }
  reflectFilter(main)
}
function enter(next) {
  route = next
  if (next.view === 'home') quick = !stock(store.data.items).some((i) => i.quantity > 0)
  render()
  const trigger = next.focus && main.querySelector(`[data-action="detail"][data-id="${next.focus}"]`)
  const destination = trigger || main
  destination.focus({ preventScroll: true })
  window.scrollTo(0, next.y || 0)
}
// WebKit 26.0 can crash when reloading after two pushState calls and a back.
// Let a fragment create the history entry, then store the view under the original URL.
const documentUrl = location.href.split('#')[0]
function pushEntry(entry) {
  location.hash = entry.sheet ? '/sheet' : '/' + entry.view
  history.replaceState(entry, '', documentUrl)
}
function go(view, id) {
  dismiss()
  const next = view === 'detail' ? { view, id, from: route.view } : { view }
  const here = { ...route, y: window.scrollY, focus: id }
  if (view !== route.view) {
    history.replaceState(here, '')
    pushEntry(next)
  } else history.replaceState(next, '')
  enter(next)
}
function openMenu(mode, focus = false) {
  menus.recipes = newFilters(mode)
  go('recipes')
  if (focus) $('menu-search').focus()
}
function refreshMenu(reset = true) {
  if (!$('matches')) return
  const state = menus[route.view]
  if (reset) state.limit = pageSize
  results = matcher.list(store.data, state)
  $('matches').innerHTML = resultsInfo(results, state, countSelected(store.data.items))
  appendCards(0)
}
function appendCards(start) {
  const state = menus[route.view]
  const visible = results.rows.slice(start, state.limit)
  const comparing = countSelected(store.data.items) > 0
  $('cards').insertAdjacentHTML(
    'beforeend',
    visible.map((m) => recipeCard(m, store.data, comparing)).join(''),
  )
  $('more').innerHTML = moreButton(state.limit, results.rows.length)
}
function refreshStock() {
  const empty = !stock(store.data.items).length
  if (empty) {
    render()
    return
  }
  $('stock-status').innerHTML = inventoryStatus(store.data.items, fridgeFilter.scope)
  $('inventory').innerHTML = rows(store.data.items, fridgeFilter)
  $('summary').innerHTML = summary(store.data.items)
}
function replaceRow(id) {
  const row = main.querySelector(`[data-row="${id}"]`)
  const updated = store.data.items.get(id)
  if (
    (fridgeFilter.scope === 'selected' && (!updated.quantity || !updated.selected)) ||
    (fridgeFilter.scope === 'empty' && updated.quantity)
  ) {
    refreshStock()
    return
  }
  const focused = row.contains(document.activeElement) && document.activeElement.dataset.action
  const previous = row.previousElementSibling
  const list = row.parentNode
  row.outerHTML = rowHTML(store.data.items.get(id))
  if (focused) {
    const replacement = previous ? previous.nextElementSibling : list.firstElementChild
    replacement.querySelector(`[data-action="${focused}"]`)?.focus({ preventScroll: true })
  }
  // Keep this control mounted as long as selection is unchanged.
  const nextCount = countSelected(store.data.items)
  const count = $('summary').querySelector('b')
  const emptyCount = stock(store.data.items).filter((r) => !r.quantity).length
  const emptyLabel = $('stock-status').querySelector('[data-id=empty] b')
  if (Number(emptyLabel.textContent) !== emptyCount) emptyLabel.textContent = String(emptyCount)
  if (Number(count.textContent) !== nextCount) {
    $('stock-status').querySelector('[data-id=selected] b').textContent = String(nextCount)
    count.textContent = String(nextCount)
    $('summary').querySelector('button').disabled = !nextCount
  }
}
function mutate(id, patch) {
  const items = new Map(store.data.items)
  const row = items.get(id)
  if (!row?.inFridge || ('quantity' in patch && !isQuantity(patch.quantity))) return false
  items.set(id, { ...row, ...patch })
  return saved(store.commit({ items }))
}
function bulk(selected) {
  const items = new Map(store.data.items)
  for (const food of available(items, fridgeFilter)) {
    const item = items.get(food.id)
    if (!selected || item.quantity) items.set(food.id, { ...item, selected })
  }
  if (saved(store.commit({ items }))) refreshStock()
}

function showSheet(kind, id) {
  dismiss()
  const { items } = store.data
  modal = { kind, id, ids: new Set(), ...emptyFilter() }
  sheet.dataset.kind = kind
  sheet.innerHTML = kind === 'add' ? addSheet(items, modal) : editSheet(items.get(id), kind === 'remove')
  pushEntry({ ...route, sheet: true })
  sheet.showModal()
  if (kind === 'edit') {
    $('quantity').focus()
    $('quantity').select()
  } else if (kind === 'add' && matchMedia('(pointer:fine)').matches) $('add-search').focus()
  positionSheet()
}
function positionSheet() {
  if (!sheet.open || !window.visualViewport) return
  const { height, offsetTop } = window.visualViewport
  sheet.style.setProperty('--height', `${height}px`)
  sheet.style.setProperty('--offset', `${offsetTop}px`)
}
function hideSheet() {
  if (sheet.contains(document.activeElement)) document.activeElement.blur()
  sheet.close()
  sheet.innerHTML = ''
  modal = null
}
function closeSheet() {
  hideSheet()
  if (history.state?.sheet) history.back()
}
function refreshCatalog() {
  $('catalog').innerHTML = catalog(store.data.items, modal)
  $('catalog').scrollTop = 0
}
function pick(button, id) {
  if (modal.ids.has(id)) modal.ids.delete(id)
  else modal.ids.add(id)
  const picked = modal.ids.has(id)
  if (button) {
    button.setAttribute('aria-pressed', String(picked))
    button.querySelector('svg').outerHTML = icon(picked ? 'check' : 'plus')
  }
  const review = $('picked')
  review.hidden = !modal.ids.size
  if (picked) {
    review.insertAdjacentHTML('beforeend', pickedFood(id))
    review.scrollLeft = review.scrollWidth
  } else {
    const chip = review.querySelector(`[data-id="${id}"]`)
    const next = chip.nextElementSibling || chip.previousElementSibling || $('add-search')
    const focused = chip === document.activeElement
    chip.remove()
    if (focused) next.focus({ preventScroll: true })
  }
  const apply = sheet.querySelector('[data-action="save-add"]')
  apply.disabled = !modal.ids.size
  apply.textContent = modal.ids.size ? `添加 ${modal.ids.size} 种食材` : '选好后添加'
}
function saveBatch() {
  if (!modal.ids.size) return
  const count = modal.ids.size
  const items = addFoods(store.data.items, modal.ids)
  if (!saved(store.commit({ items }))) return
  Object.assign(fridgeFilter, newInventoryFilter())
  if (route.view === 'home') {
    // Replace the modal entry with the fridge page. Back returns to the homepage.
    hideSheet()
    history.replaceState({ view: 'fridge' }, '')
    enter({ view: 'fridge' })
  } else {
    closeSheet()
    render()
    window.scrollTo(0, 0)
  }
  notify(`已添加并选中 ${count} 种食材`)
}
function saveQuantity() {
  const id = modal.id
  const input = $('quantity').value.trim()
  const quantity = Number(input)
  if (!/^\d+$/.test(input) || !isQuantity(quantity)) {
    $('sheet-error').hidden = false
    $('sheet-error').textContent = '请填写有效的非负整数。'
    $('quantity').focus()
    return
  }
  if (!mutate(id, { quantity })) return
  closeSheet()
  if (route.view === 'fridge') replaceRow(id)
  else {
    if (!stock(store.data.items).some((i) => i.quantity > 0)) quick = true
    render()
  }
}
function restoreItems(items) {
  if (saved(store.commit({ items }))) render()
}
function remove() {
  const before = store.data.items
  const id = modal.id
  if (!mutate(id, { inFridge: false, selected: false })) return
  closeSheet()
  refreshStock()
  notify(`已移除${foodById.get(id).name}`, () => restoreItems(before))
}
function quickAdd(id) {
  const before = store.data.items
  const items = addFoods(before, [id])
  if (!saved(store.commit({ items }))) return
  render()
  main.querySelector(`[data-action="edit"][data-id="${id}"]`)?.focus({ preventScroll: true })
  notify(`${foodById.get(id).name}已加入冰箱`, () => restoreItems(before))
}
function rate(button, id, stars) {
  const previous = store.data
  const wasSaved = previous.favorites.has(id)
  if (!saved(store.rate(id, stars))) return
  const favorite = store.data.favorites.has(id)
  const inList = route.view !== 'detail'
  if (inList && (menus[route.view].sort === 'rating' || (route.view === 'heart' && !favorite))) {
    if (route.view === 'heart' && !favorite) render()
    else refreshMenu(false)
  } else {
    const group = button.parentElement
    for (const star of group.children) {
      star.classList.toggle('filled', Number(star.dataset.value) <= stars)
      star.setAttribute('aria-pressed', String(Number(star.dataset.value) === stars))
    }
    group.closest('.recipe, #score').querySelector('.saved').hidden = !favorite
  }
  const text = favorite === wasSaved ? `已评 ${stars} 星` : favorite ? '已加入收藏' : '已取消收藏'
  notify(text, () => {
    if (saved(store.commit({ ratings: previous.ratings, favorites: previous.favorites }))) render()
  })
}
function reflectProgress() {
  const total = dish().steps.length
  $('progress').innerHTML = progress(done().size, total)
  main.querySelector('.finish').hidden = done().size !== total
}
function markStep(button, idx) {
  const marked = done()
  if (marked.has(idx)) marked.delete(idx)
  else marked.add(idx)
  button.setAttribute('aria-pressed', String(marked.has(idx)))
  reflectProgress()
}

function onAction(e) {
  const button = e.target.closest('button[data-action]')
  if (!button || button.disabled) return
  e.preventDefault()
  const { action, id, value } = button.dataset
  const state = menus[route.view]
  const item = store.data.items.get(id)
  if (action === 'undo') {
    const restore = undo
    dismiss()
    restore?.()
    return
  }
  dismiss()
  switch (action) {
    case 'nav':
      if (id === 'recipes' && !countSelected(store.data.items) && menus.recipes.mode === 'related')
        openMenu('all')
      else go(id)
      break
    case 'reload': {
      const url = new URL(documentUrl)
      url.searchParams.set('refresh', Date.now())
      location.replace(url.href)
      break
    }
    case 'search':
      openMenu('all', true)
      break
    case 'match':
      openMenu('related')
      break
    case 'show-all':
      openMenu('all')
      break
    case 'fridge':
      Object.assign(fridgeFilter, newInventoryFilter())
      go('fridge')
      break
    case 'cycle':
      batch = (batch + 1) % 3
      $('ideas').innerHTML = ideas(batch, store.data.favorites)
      $('ideas').scrollLeft = 0
      break
    case 'quick':
      quickAdd(id)
      break
    case 'open-add':
      showSheet('add')
      break
    case 'cancel':
      closeSheet()
      break
    case 'pick':
      pick(button, id)
      break
    case 'unpick':
      pick($('catalog').querySelector(`[data-id="${id}"]`), id)
      break
    case 'save-add':
      saveBatch()
      break
    case 'edit':
    case 'remove':
      showSheet(action, id)
      break
    case 'save-qty':
      saveQuantity()
      break
    case 'confirm-remove':
      remove()
      break
    case 'clear': {
      const input = $(id + '-search')
      input.value = ''
      input.dispatchEvent(new Event('input', { bubbles: true }))
      input.focus()
      break
    }
    case 'scope':
      fridgeFilter.scope = id
      refreshStock()
      if (!e.detail) $('stock-status').querySelector(`[data-id="${id}"]`).focus()
      break
    case 'category':
      fridgeFilter.category = id
      selectFilter(button)
      refreshStock()
      break
    case 'add-category':
      modal.category = id
      selectFilter(button)
      refreshCatalog()
      break
    case 'reset-add':
      Object.assign(modal, emptyFilter())
      $('add-search').value = ''
      $('add-search').nextElementSibling.hidden = true
      selectFilter(sheet.querySelector('[data-action="add-category"]'))
      refreshCatalog()
      break
    case 'reset-fridge':
      Object.assign(fridgeFilter, newInventoryFilter())
      render()
      break
    case 'all':
    case 'none':
      bulk(action === 'all')
      break
    case 'select':
      if (mutate(id, { selected: !item.selected })) replaceRow(id)
      break
    case 'minus':
    case 'plus':
      if (mutate(id, { quantity: item.quantity + (action === 'plus' ? 1 : -1) })) replaceRow(id)
      break
    case 'mode':
      menus.recipes = newFilters(id)
      render()
      break
    case 'cuisine':
      state.category = id
      selectFilter(button)
      refreshMenu()
      break
    case 'ready':
      state.onlyReady = !state.onlyReady
      refreshMenu()
      break
    case 'reset-menu':
      Object.assign(state, emptyFilter(), { onlyReady: false, limit: pageSize })
      render()
      break
    case 'more': {
      const start = state.limit
      state.limit += pageSize
      appendCards(start)
      if (!e.detail) $('cards').children[start]?.querySelector('.read').focus()
      break
    }
    case 'detail':
      go('detail', id)
      break
    case 'back':
      history.back()
      break
    case 'rate':
      rate(button, id, Number(value))
      break
    case 'step':
      markStep(button, Number(id))
      break
    case 'reset': {
      const previous = done()
      steps.set(route.id, new Set())
      main.querySelectorAll('.step').forEach((b) => b.setAttribute('aria-pressed', 'false'))
      reflectProgress()
      notify('进度已重置', () => {
        steps.set(route.id, previous)
        render()
      })
      break
    }
  }
}

document.addEventListener('click', onAction)
document.addEventListener('input', (e) => {
  const {
    value,
    dataset: { search },
  } = e.target
  if (!search) return
  e.target.nextElementSibling.hidden = !value
  if (search === 'add') {
    modal.query = value
    refreshCatalog()
  }
  if (search === 'fridge') {
    fridgeFilter.query = value
    refreshStock()
  }
  if (search === 'menu') {
    menus[route.view].query = value
    refreshMenu()
  }
})
document.addEventListener('change', (e) => {
  if (e.target.matches('.sort select')) {
    menus[route.view].sort = e.target.value
    refreshMenu()
  }
})
document.addEventListener('keydown', (e) => {
  if (
    e.key === '/' &&
    !e.metaKey &&
    !e.ctrlKey &&
    !e.altKey &&
    !sheet.open &&
    !e.target.matches('input,select,textarea')
  ) {
    e.preventDefault()
    openMenu('all', true)
  }
  if (e.key === 'Enter' && !e.isComposing) {
    if (e.target.dataset?.search) e.target.blur()
    if (e.target.id === 'quantity') {
      e.preventDefault()
      saveQuantity()
    }
  }
})
sheet.addEventListener('cancel', (e) => {
  e.preventDefault()
  closeSheet()
})
sheet.addEventListener('click', (e) => {
  if (e.target !== sheet || modal?.ids.size || modal?.kind === 'edit') return
  const rect = sheet.getBoundingClientRect()
  if (e.clientX < rect.left || e.clientX > rect.right || e.clientY < rect.top || e.clientY > rect.bottom)
    closeSheet()
})
window.visualViewport?.addEventListener('resize', positionSheet)
window.visualViewport?.addEventListener('scroll', positionSheet)
window.addEventListener('storage', (e) => {
  if (e.key !== null && !Object.values(keys).includes(e.key)) return
  store.reload()
  // A rating change in a second tab must not dismiss an inventory draft.
  if (sheet.open && (e.key === keys.items || e.key === null)) closeSheet()
  if (route.view === 'home') quick = !stock(store.data.items).some((i) => i.quantity > 0)
  render()
  if (!sheet.open) notify('已同步其他页面的更新')
})

history.scrollRestoration = 'manual'
history.replaceState(route, '', documentUrl)
window.addEventListener('popstate', (e) => {
  if (!e.state) return // Initial fragment event, before pushEntry sets the view.
  if (sheet.open) {
    hideSheet()
    return
  }
  if (e.state?.sheet) {
    history.back()
    return
  }
  if (e.state.view === route.view && e.state.id === route.id) return
  dismiss()
  enter(e.state)
})
$('top').innerHTML = header()
enter(route)
