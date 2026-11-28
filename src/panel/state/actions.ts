import { atom, plugin, read, set } from 'orca'
import type { Action, Project, Target, TaskDetail, TaskRef } from '../../shared/protocol'
import { agentDraft, boundedPrompt, taskContext } from '../../shared/context'
import { cancel, lanes, run } from './requests'

export const destinations = atom<Awaited<ReturnType<typeof getDestinations>> | null>(null)
export const targets = atom<Target[]>([])
export const actionOpen = atom(false)
export const destinationId = atom('')
export const projectKey = atom('')
export const agent = atom('')
export const baseBranch = atom('')
export const terminalId = atom('')
export const recoveryId = atom('')
export const actionMode = atom<'launch' | 'paste'>('launch')
export const promptDraft = atom('')
export const includeFields = atom(false)
export const includeComments = atom(false)
export const actionNotice = atom('')

function getDestinations(ref: TaskRef, signal: AbortSignal) {
  return plugin.request('orca.destinations', ref, { signal })
}

export function pickDestination(workspaceId: string) {
  set(destinationId, workspaceId)
  set(terminalId, '')
  set(targets, [])
  cancel('targets')
  if (workspaceId && read(actionMode) === 'paste') loadTargets()
}

export function loadTargets() {
  const workspaceId = read(destinationId)
  if (!workspaceId) return
  run('targets', signal => plugin.request('orca.targets', { workspaceId }, { signal }), options => set(targets, options))
}

export function loadDestinations(ref: TaskRef) {
  run('destinations', signal => getDestinations(ref, signal), result => {
    set(destinations, result)
    if (!read(destinationId)) pickDestination(result.current?.workspaceId ?? '')
  })
}

export function closeActions() {
  cancel('destinations')
  cancel('targets')
  cancel('action')
  set(actionOpen, false)
}

export function openActions(ref: TaskRef, task: TaskDetail) {
  set(actionOpen, true)
  set(destinations, null)
  set(destinationId, '')
  set(projectKey, '')
  set(agent, '')
  set(baseBranch, '')
  set(actionMode, 'launch')
  set(promptDraft, boundedPrompt(agentDraft(taskContext(task, false, []))))
  set(includeFields, false)
  set(includeComments, false)
  set(recoveryId, '')
  set(actionNotice, '')
  loadDestinations(ref)
}

export function projectId(project: Project): string {
  return JSON.stringify([project.hostId, project.id])
}

export function execute(ref: TaskRef, action: Action) {
  if (read(lanes).action?.busy) return
  set(actionNotice, '')
  run('action', async signal => {
    try {
      return await plugin.request('orca.action', { ...ref, action }, { signal, timeoutMs: 120_000 })
    } catch (error) {
      if (!signal.aborted && (action.kind === 'create' || action.kind === 'recover' || action.kind === 'reset')) loadDestinations(ref)
      throw error
    }
  }, result => {
    if (action.kind === 'create' || action.kind === 'recover') {
      if (result.workspaceId) pickDestination(result.workspaceId)
      set(actionNotice, 'Worktree vinculada.')
      loadDestinations(ref)
    } else if (action.kind === 'reset') {
      set(actionNotice, 'Associação removida.')
      loadDestinations(ref)
    } else if (action.kind === 'launch') {
      set(actionNotice, 'Sessão iniciada e vinculada à tarefa.')
      loadDestinations(ref)
    } else if (action.kind === 'paste') {
      set(actionNotice, 'Contexto inserido. Revise no terminal e pressione Enter para enviar.')
    }
  })
}
