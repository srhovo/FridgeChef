import { foodById, isQuantity } from './model.js'

export const keys = {
  items: 'fridge-ai-items',
  ratings: 'fridge-ai-ratings',
  favorites: 'fridge-ai-favorites',
}
const labels = { items: '食材', ratings: '评分', favorites: '收藏' }
const fields = Object.keys(keys)
const validId = (id) => (typeof id === 'string' && id.length > 0) || Number.isSafeInteger(id)
function ensure(condition) {
  if (!condition) throw new Error('存储格式异常')
}

function decodeItems(data, extra) {
  ensure(Array.isArray(data))
  const items = new Map()
  for (const record of data) {
    ensure(record && validId(record.id))
    const food = foodById.get(record.id)
    if (!food) {
      extra.push(record)
      continue
    }
    const { id, checked, quantity = food.defaultQuantity } = record
    const inFridge = record.inFridge ?? checked
    const selected = record.selected ?? checked ?? inFridge
    ensure(isQuantity(quantity) && typeof inFridge === 'boolean' && typeof selected === 'boolean')
    // The old version wrote the entire catalogue even when only one item changed.
    if (inFridge || quantity !== food.defaultQuantity) {
      items.set(id, { id, quantity, inFridge, selected: inFridge && selected })
    } else items.delete(id)
  }
  return items
}
function decode(name, raw, extra) {
  const data = JSON.parse(raw)
  if (name === 'items') return decodeItems(data, extra)
  if (name === 'favorites') {
    ensure(Array.isArray(data) && data.every(validId))
    return new Set(data.map(String))
  }
  ensure(data && typeof data === 'object' && !Array.isArray(data))
  ensure(Object.values(data).every((n) => Number.isInteger(n) && n >= 0 && n <= 5))
  return data
}
function encode(name, value, extra) {
  if (name === 'items') return JSON.stringify([...value.values(), ...extra])
  if (name === 'favorites') return JSON.stringify([...value])
  return JSON.stringify(value)
}

export function createStore(storage) {
  let data, previous, extra, invalid
  function reload() {
    previous = {}
    extra = []
    invalid = new Set()
    data = { items: new Map(), ratings: {}, favorites: new Set() }
    if (!storage) return
    for (const field of fields) {
      try {
        const raw = (previous[field] = storage.getItem(keys[field]))
        if (raw !== null) data[field] = decode(field, raw, extra)
      } catch {
        invalid.add(field)
      }
    }
  }
  function warning() {
    if (!storage) return '无法访问本机存储。本次操作仅在当前页面有效。'
    if (!invalid.size) return ''
    return `无法读取${[...invalid].map((name) => labels[name]).join('、')}。已暂停相关保存，保留原数据。`
  }
  function commit(changes) {
    const changed = Object.keys(changes)
    if (changed.some((field) => invalid.has(field))) return { error: warning() }
    if (storage) {
      const written = []
      const next = {}
      try {
        for (const field of changed) {
          if (storage.getItem(keys[field]) !== previous[field]) {
            reload()
            return { refresh: true, error: '其他页面已更新，请核对后重试。' }
          }
          next[field] = encode(field, changes[field], extra)
        }
        for (const field of changed) {
          if (next[field] === previous[field]) continue
          storage.setItem(keys[field], next[field])
          written.push(field)
        }
      } catch {
        try {
          // Compensate only this write. Never roll back a different tab's newer edit.
          for (const field of written.reverse()) {
            const key = keys[field]
            ensure(storage.getItem(key) === next[field])
            if (previous[field] === null) storage.removeItem(key)
            else storage.setItem(key, previous[field])
          }
        } catch {
          reload()
          return { refresh: true, error: '保存中断，已重新读取，请核对评分和收藏。' }
        }
        return { error: '未能保存，请检查浏览器权限或剩余空间后重试。' }
      }
      Object.assign(previous, next)
    }
    data = { ...data, ...changes }
    return { ok: true }
  }
  function rate(id, stars) {
    ensure(Number.isInteger(stars) && stars >= 1 && stars <= 5)
    const ratings = { ...data.ratings, [id]: stars }
    const favorites = new Set(data.favorites)
    if (stars >= 4) favorites.add(id)
    else favorites.delete(id)
    return commit({ ratings, favorites })
  }
  reload()
  return {
    get data() {
      return data
    },
    reload,
    warning,
    commit,
    rate,
  }
}
