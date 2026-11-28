import type { Task } from '../shared/protocol'

export type Filters = { assignee: string | null; status: string | null; priority: string | null }
export const emptyFilters: Filters = { assignee: null, status: null, priority: null }

export function mergeById<T extends { id: string }>(current: T[], incoming: T[]): T[] {
  return [...new Map([...current, ...incoming].map(item => [item.id, item])).values()]
}

export function visibleTasks(tasks: Task[], filters: Filters, sprint: ReadonlySet<string> | null) {
  const byId = new Map(tasks.map(task => [task.id, task]))
  const matches = new Set<string>()
  const visible = new Set<string>()
  for (const task of tasks) {
    if (sprint && !sprint.has(task.id)) continue
    if (filters.assignee !== null && (filters.assignee === ''
      ? task.assignees.length > 0 : !task.assignees.some(person => person.id === filters.assignee))) continue
    if (filters.status !== null && (task.status?.name ?? '') !== filters.status) continue
    if (filters.priority !== null && task.priority !== filters.priority) continue
    matches.add(task.id)
    for (let node: Task | undefined = task; node && !visible.has(node.id); node = byId.get(node.parent ?? '')) {
      visible.add(node.id)
    }
  }

  const children = new Map<string | null, Task[]>()
  for (const task of tasks) {
    if (!visible.has(task.id)) continue
    const parent = task.parent && visible.has(task.parent) ? task.parent : null
    const siblings = children.get(parent) ?? []
    siblings.push(task)
    children.set(parent, siblings)
  }

  const ordered: { task: Task; depth: number; match: boolean }[] = []
  const seen = new Set<string>()
  const stack = (children.get(null) ?? []).map(task => ({ task, depth: 0 })).reverse()
  while (stack.length > 0 || seen.size < visible.size) {
    // A malformed or cyclic parent chain can still be displayed as a root.
    const item = stack.pop() ?? { task: tasks.find(task => visible.has(task.id) && !seen.has(task.id))!, depth: 0 }
    if (seen.has(item.task.id)) continue
    seen.add(item.task.id)
    ordered.push({ ...item, match: matches.has(item.task.id) })
    const nested = children.get(item.task.id) ?? []
    for (let index = nested.length - 1; index >= 0; index--) {
      stack.push({ task: nested[index]!, depth: item.depth + 1 })
    }
  }
  return ordered
}
