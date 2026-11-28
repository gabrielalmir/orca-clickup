import { atom, plugin, read, set } from 'orca'
import type { Folder, Location, Status, Task } from '../../shared/protocol'
import { emptyFilters, mergeById } from '../task-list'
import { cancel, lanes, run } from './requests'

export const activeProfile = atom<string | null>(null)
export const teams = atom<Location[]>([])

type Browser = {
  team: Location | null
  space: Location | null
  path: Location[]
  spaces: Location[]
  folders: Folder[]
  lists: Location[]
}
const blankBrowser: Browser = { team: null, space: null, path: [], spaces: [], folders: [], lists: [] }
export const browser = atom<Browser>(blankBrowser)
export const sprintBrowser = atom<Browser>(blankBrowser)
export const sprintPicker = atom(false)

export const list = atom<Location | null>(null)
export const sprint = atom<Location | null>(null)
export const sprintIds = atom<Set<string> | null>(null)
export const tasks = atom<Task[]>([])
export const nextPage = atom<number | null>(null)
export const filters = atom(emptyFilters)
export const renderLimit = atom(60)

export function loadTeams() {
  const profileId = read(activeProfile)
  if (!profileId) return
  run('browse', signal => plugin.request('clickup.teams', { profileId }, { signal }), result => set(teams, result))
}

export function resetNavigation() {
  chooseList(null)
  set(browser, blankBrowser)
  clearSprint()
  set(teams, [])
  cancel('browse')
}

export function browse(mode: 'browse' | 'sprintBrowse', selection: { team: Location | null; space?: Location; path?: Location[] }) {
  const profileId = read(activeProfile)
  if (!profileId) return
  const state = mode === 'browse' ? browser : sprintBrowser
  const previous = read(state)
  const { team, space, path = [] } = selection
  if (mode === 'browse') {
    chooseList(null)
    if (previous.team?.id !== team?.id) clearSprint()
  }
  set(state, {
    ...blankBrowser, team, space: space ?? null, path,
    spaces: team?.id === previous.team?.id ? previous.spaces : [],
    folders: space && space.id === previous.space?.id ? previous.folders : []
  })
  if (!team) {
    cancel(mode)
    return
  }
  const folder = path.at(-1)
  if (folder && space) {
    run(mode, async signal => {
      const { folders } = space.id === previous.space?.id && previous.folders.length
        ? previous
        : await plugin.request('clickup.space', { profileId, spaceId: space.id }, { signal })
      const lists = await plugin.request('clickup.lists', { profileId, folderId: folder.id }, { signal })
      return { folders, lists }
    }, result => set(state, { ...read(state), ...result }))
  } else if (space) {
    run(mode, signal => plugin.request('clickup.space', { profileId, spaceId: space.id }, { signal }), result =>
      set(state, { ...read(state), ...result }))
  } else {
    run(mode, signal => plugin.request('clickup.spaces', { profileId, teamId: team.id }, { signal }), spaces =>
      set(state, { ...read(state), spaces }))
  }
}

export function chooseList(next: Location | null) {
  cancel('tasks')
  set(list, next)
  set(tasks, [])
  set(filters, emptyFilters)
  set(renderLimit, 60)
  set(nextPage, next ? 0 : null)
  if (next) loadPage()
}

export function loadPage() {
  const profileId = read(activeProfile)
  const selected = read(list)
  const page = read(nextPage)
  if (!profileId || !selected || page === null || read(lanes).tasks?.busy) return
  run('tasks', signal => plugin.request('clickup.tasks', { profileId, listId: selected.id, page }, { signal }), result => {
    const old = read(tasks)
    const merged = mergeById(old, result.tasks)
    set(tasks, merged)
    set(nextPage, page > 0 && merged.length === old.length ? null : result.next)
  })
}

export function refreshList() {
  set(renderLimit, 60)
  const selected = read(list)
  if (!selected) return
  cancel('tasks')
  set(tasks, [])
  set(nextPage, 0)
  loadPage()
  if (read(sprint)) loadSprint()
}

export function startSprintPicker() {
  const team = read(browser).team
  set(sprintPicker, true)
  if (!read(sprintBrowser).team || read(sprintBrowser).team?.id !== team?.id) browse('sprintBrowse', { team })
}

export function selectSprint(selected: Location) {
  set(renderLimit, 60)
  set(sprint, selected)
  set(sprintPicker, false)
  loadSprint()
}

export function loadSprint() {
  const profileId = read(activeProfile)
  const selected = read(sprint)
  if (!profileId || !selected) return
  set(sprintIds, null)
  run('sprint', async signal => {
    const ids = new Set<string>()
    let page: number | null = 0
    while (page !== null) {
      const result: { ids: string[]; next: number | null } = await plugin.request(
        'clickup.membership', { profileId, listId: selected.id, page }, { signal })
      const size = ids.size
      for (const id of result.ids) ids.add(id)
      page = ids.size > size ? result.next : null
    }
    return ids
  }, ids => set(sprintIds, ids))
}

export function clearSprint() {
  cancel('sprint')
  cancel('sprintBrowse')
  set(sprint, null)
  set(sprintIds, null)
  set(sprintBrowser, blankBrowser)
  set(sprintPicker, false)
}

export function updateTaskStatus(taskId: string, status: Status) {
  set(tasks, read(tasks).map(task => task.id === taskId ? { ...task, status } : task))
  set(renderLimit, 60)
}
