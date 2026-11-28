import { atom, plugin, read, set } from 'orca'
import type { Comment, Cursor, TaskDetail, TaskRef } from '../../shared/protocol'
import { mergeById } from '../task-list'
import { closeActions } from './actions'
import { activeProfile, browser, updateTaskStatus } from './navigation'
import { cancel, lanes, run } from './requests'

export const trail = atom<TaskRef[]>([])
export const detail = atom<TaskDetail | null>(null)
export const comments = atom<Comment[]>([])
export const commentsCursor = atom<Cursor | null>(null)
export const commentsLoaded = atom(false)
export const commentLimit = atom(25)
export const statusDraft = atom('')
export const detailNotice = atom('')

function resetDetailRequests() {
  cancel('comments')
  cancel('status')
  closeActions()
}

export function openTask(taskId: string) {
  const team = read(browser).team
  if (!team) return
  if (read(trail).at(-1)?.taskId !== taskId) set(trail, [...read(trail), { teamId: team.id, taskId }])
  loadDetail()
}

export function closeTask() {
  cancel('detail')
  resetDetailRequests()
  set(trail, [])
  set(detail, null)
}

export function backToTask() {
  const previous = read(trail).slice(0, -1)
  if (!previous.length) return closeTask()
  set(trail, previous)
  loadDetail()
}

export function loadDetail() {
  const ref = read(trail).at(-1)
  const profileId = read(activeProfile)
  if (!profileId || !ref) return
  resetDetailRequests()
  set(detail, null)
  set(detailNotice, '')
  set(comments, [])
  set(commentsCursor, null)
  set(commentsLoaded, false)
  set(commentLimit, 25)
  run('detail', signal => plugin.request('clickup.detail', { ...ref, profileId }, { signal }), task => {
    set(detail, task)
    set(statusDraft, task.status?.name ?? '')
  })
}

export function loadComments() {
  const ref = read(trail).at(-1)
  const profileId = read(activeProfile)
  if (!profileId || !ref || read(lanes).comments?.busy) return
  run('comments', signal => plugin.request('clickup.comments', { ...ref, profileId, cursor: read(commentsCursor) }, { signal }), result => {
    const existing = read(comments)
    const merged = mergeById(existing, result.comments)
    set(comments, merged)
    set(commentLimit, merged.length)
    set(commentsCursor, result.next)
    set(commentsLoaded, true)
  })
}

export function saveStatus() {
  const ref = read(trail).at(-1)
  const profileId = read(activeProfile)
  const status = read(statusDraft)
  const task = read(detail)
  if (!profileId || !ref || !status || !task || read(lanes).status?.busy) return
  run('status', signal => plugin.request('clickup.status', { ...ref, profileId, status }, { signal }), saved => {
    set(detail, { ...task, status: saved })
    updateTaskStatus(ref.taskId, saved)
    set(detailNotice, 'Status atualizado.')
  })
}
