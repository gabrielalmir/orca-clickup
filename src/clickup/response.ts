// Response handling adapted from herdr-avlye, licensed under Apache-2.0.
import type { Location, Status, Task } from '../shared/protocol'

type RecordValue = Record<string, unknown>

export function object(value: unknown): RecordValue {
  return value !== null && typeof value === 'object' && !Array.isArray(value) ? value as RecordValue : {}
}

export function array(value: unknown): unknown[] {
  return Array.isArray(value) ? value : []
}

export function text(value: unknown): string {
  return typeof value === 'string' ? value : typeof value === 'number' ? String(value) : ''
}

export function bounded(value: unknown, max: number): string {
  const content = text(value)
  return content.length > max ? content.slice(0, max - 1) + '…' : content
}

export function items<T>(value: unknown, map: (item: RecordValue) => T): T[] {
  return array(value).map(item => map(object(item)))
}

export function location(item: RecordValue): Location {
  return { id: text(item.id), name: bounded(item.name, 400) }
}

export function locations(value: unknown): Location[] {
  return items(value, location).filter(item => item.id)
}

export function person(item: RecordValue): Location {
  const id = text(item.id)
  return { id, name: bounded(item.username || item.name || id, 160) }
}

export function status(value: unknown): Status | null {
  const item = object(value)
  return typeof item.status === 'string' && item.status
    ? { name: item.status, color: text(item.color) }
    : null
}

export function task(item: RecordValue): Task {
  return {
    ...location(item),
    customId: bounded(item.custom_id, 80),
    parent: text(item.parent) || null,
    status: status(item.status),
    priority: bounded(object(item.priority).priority, 60),
    assignees: items(item.assignees, person).filter(assignee => assignee.id)
  }
}

export function formatField(type: unknown, value: unknown, config: RecordValue): string {
  if (value == null) return '—'
  if (type === 'labels' || type === 'drop_down') {
    const options = items(config.options, option => option)
    const selected = Array.isArray(value) ? value : [value]
    return selected.map(key => {
      const option = options.find(candidate => text(candidate.id) === text(key))
        ?? (typeof key === 'number' ? options.find(candidate => text(candidate.orderindex) === text(key)) : undefined)
      return text(option?.label || option?.name) || text(key)
    }).join(', ')
  }
  if (type === 'date') {
    const date = new Date(Number(value))
    if (Number.isFinite(date.getTime())) return new Intl.DateTimeFormat('pt-BR', { dateStyle: 'medium' }).format(date)
  }
  if (type === 'checkbox' && typeof value === 'boolean') return value ? 'Sim' : 'Não'
  if (type === 'currency' && typeof value === 'number' && /^[A-Z]{3}$/.test(text(config.currency_type))) {
    return new Intl.NumberFormat('pt-BR', { style: 'currency', currency: text(config.currency_type) }).format(value)
  }
  if (type === 'users' || type === 'tasks') {
    if (Array.isArray(value)) return value.map(item => {
      const record = object(item)
      return text(record.username || record.name || record.id) || text(item)
    }).filter(Boolean).join(', ')
  }
  return typeof value === 'string' ? value : JSON.stringify(value)
}
