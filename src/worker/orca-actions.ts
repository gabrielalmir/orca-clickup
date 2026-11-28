import type { OrcaWorkerApi } from 'orca/worker'
import type { Action, Project, TaskRef } from '../shared/protocol'
import { id } from '../shared/clickup-id'
import { agentDraft, launchAgents, promptLimit, terminalDraft } from '../shared/context'

function key(ref: TaskRef, kind: 'worktree' | 'session', ...parts: (string | null)[]): string {
  return ['clickup', kind, id(ref.teamId), id(ref.taskId), ...parts.map(part => encodeURIComponent(part ?? ''))].join(':')
}

function acceptPrompt(value: string): void {
  if (typeof value !== 'string' || !value.trim() || value.length > promptLimit) throw new Error('Revise o texto do contexto.')
}

function equalProject(left: { id: string; hostId: string | null }, right: Project): boolean {
  return left.id === right.id && left.hostId === right.hostId
}

function sameHost(workspaceHost: string | null, projectHost: string | null): boolean {
  return (workspaceHost ?? 'local') === (projectHost ?? 'local')
}

export function registerOrca(orca: OrcaWorkerApi) {
  const host = orca.host
  const pending = new Set<string>()

  async function projects(): Promise<Project[]> {
    const result = await host.call('project.list')
    return result.projects.filter(project => project.kind === 'git' && !project.hidden).map(project => ({
      id: project.id, hostId: project.hostId, name: project.name, path: project.path
    }))
  }

  async function linked(ref: TaskRef, project: Project) {
    const value = await orca.storage.get(key(ref, 'worktree', project.hostId, project.id))
    if (!value || typeof value !== 'object' || Array.isArray(value) || typeof value.name !== 'string') return null
    return { workspaceId: typeof value.workspaceId === 'string' ? value.workspaceId : null, name: value.name }
  }

  async function targets(workspaceId: string) {
    const result = await host.call('agents.list', { workspaceId })
    return result.agents.flatMap(agent => agent.terminalId && agent.agent && agent.state !== 'working' && agent.state !== 'blocked'
      ? [{ id: agent.terminalId, workspaceId, agent: agent.agent, name: agent.title || agent.agent }]
      : [])
  }

  async function sessions(ref: TaskRef) {
    const prefix = key(ref, 'session') + ':'
    const keys = (await orca.storage.keys()).filter(stored => stored.startsWith(prefix))
    const values = await Promise.all(keys.map(stored => orca.storage.get(stored)))
    return values.flatMap(value => value && typeof value === 'object' && !Array.isArray(value) &&
      typeof value.terminalId === 'string' && typeof value.workspaceId === 'string' && typeof value.agent === 'string'
      ? [{ terminalId: value.terminalId, workspaceId: value.workspaceId, agent: value.agent }]
      : [])
  }

  orca.panels.handle('orca.destinations', async ref => {
    const [options, current, workspaceResult, savedSessions] = await Promise.all([
      projects(), host.call('workspace.readContext'), host.call('workspace.list'), sessions(ref)
    ])
    const links = (await Promise.all(options.map(async project => {
      const record = await linked(ref, project)
      if (!record) return null
      const available = workspaceResult.workspaces.find(workspace => workspace.id === record.workspaceId)
      return { ...record, project, name: available?.name || record.name }
    }))).filter(link => link !== null)
    const recovery = workspaceResult.workspaces
      .filter(workspace => workspace.kind === 'worktree' && typeof workspace.projectId === 'string')
      .map(workspace => ({ workspaceId: workspace.id, projectId: workspace.projectId!, name: workspace.name, hostId: workspace.hostId }))
    return {
      projects: options, links, recovery, sessions: savedSessions.reverse(),
      current: current?.workspaceId ? { workspaceId: current.workspaceId, name: current.displayName } : null
    }
  })

  orca.panels.handle('orca.targets', ({ workspaceId }) => targets(workspaceId))

  async function worktree(ref: TaskRef, action: Extract<Action, { kind: 'create' | 'recover' | 'reset' }>) {
    const project = (await projects()).find(candidate => equalProject(candidate, action.project))
    if (!project) throw new Error('Selecione um projeto Git disponível no Orca.')
    const storageKey = key(ref, 'worktree', project.hostId, project.id)
    if (pending.has(storageKey)) throw new Error('Já existe uma operação para esta tarefa e este projeto.')
    pending.add(storageKey)
    try {
      const previous = await linked(ref, project)
      const view = await host.call('workspace.list')
      const worktrees = view.workspaces.filter(workspace =>
        workspace.kind === 'worktree' && workspace.projectId === project.id && sameHost(workspace.hostId, project.hostId)
      )
      if (action.kind === 'recover') {
        if (!previous || previous.workspaceId) throw new Error('A associação já foi resolvida.')
        const chosen = worktrees.find(workspace => workspace.id === action.workspaceId)
        if (!chosen) throw new Error('A worktree selecionada não está disponível neste projeto.')
        await orca.storage.set(storageKey, { workspaceId: chosen.id, name: chosen.name })
        return chosen.id
      }
      if (action.kind === 'reset') {
        if (!previous) return null
        if (worktrees.some(workspace => workspace.id === previous.workspaceId || workspace.name === previous.name)) {
          throw new Error('A worktree ainda está disponível. Abra ou associe essa worktree.')
        }
        if (view.truncated) throw new Error('A lista de worktrees está incompleta. A associação foi preservada.')
        await orca.storage.delete(storageKey)
        return null
      }
      const existing = worktrees.find(workspace => workspace.id === previous?.workspaceId)
      if (existing) return existing.id
      if (previous) throw new Error('Confira a associação anterior antes de criar outra worktree.')

      const name = 'clickup-' + id(ref.taskId).toLowerCase()
      if (worktrees.some(workspace => workspace.name === name)) {
        await orca.storage.set(storageKey, { workspaceId: null, name })
        throw new Error('Já existe uma worktree com esse nome. Confira a associação.')
      }
      await orca.storage.set(storageKey, { workspaceId: null, name })
      let workspaceId: string
      try {
        const created = await host.call('workspace.create', {
          projectId: project.id, ...(project.hostId ? { hostId: project.hostId } : {}), name,
          ...(action.baseBranch.trim() ? { baseBranch: action.baseBranch.trim() } : {})
        })
        workspaceId = created.workspaceId
      } catch (error) {
        const after = await host.call('workspace.list')
        const found = after.workspaces.filter(workspace => workspace.kind === 'worktree' &&
          workspace.projectId === project.id && sameHost(workspace.hostId, project.hostId) && workspace.name === name)
        if (found.length !== 1) throw error
        workspaceId = found[0]!.id
      }
      await orca.storage.set(storageKey, { workspaceId, name })
      return workspaceId
    } finally {
      pending.delete(storageKey)
    }
  }

  orca.panels.handle('orca.action', async (input, { signal }) => {
    id(input.teamId)
    id(input.taskId)
    signal.throwIfAborted()
    const { action } = input
    if (action.kind === 'create' || action.kind === 'recover' || action.kind === 'reset') {
      return { workspaceId: await worktree(input, action), terminalId: null }
    }
    if (action.kind === 'open') {
      await host.call('workspace.open', { workspaceId: action.workspaceId }, { signal })
      return { workspaceId: action.workspaceId, terminalId: null }
    }
    if (action.kind === 'focus') {
      if (!(await sessions(input)).some(session => session.terminalId === action.terminalId)) {
        throw new Error('Esta sessão não está vinculada à tarefa.')
      }
      const { focused } = await host.call('terminal.focus', { terminalId: action.terminalId }, { signal })
      if (!focused) throw new Error('A sessão não pôde ser aberta.')
      return { workspaceId: null, terminalId: action.terminalId }
    }
    if (action.kind === 'launch') {
      acceptPrompt(action.prompt)
      const prompt = agentDraft(action.prompt)
      acceptPrompt(prompt)
      if (!launchAgents.some(agent => agent.value === action.agent)) throw new Error('Selecione um agente da lista.')
      const result = await host.call('agent.launch', {
        workspaceId: action.workspaceId, agent: action.agent, prompt
      })
      try {
        await orca.storage.set(key(input, 'session', action.workspaceId, result.terminalId), {
          workspaceId: action.workspaceId, terminalId: result.terminalId, agent: action.agent
        })
      } catch {
        throw new Error('A sessão foi iniciada, mas o vínculo não pôde ser salvo. Confira o terminal no Orca.')
      }
      return { workspaceId: action.workspaceId, terminalId: result.terminalId }
    }
    if (action.kind === 'paste') {
      acceptPrompt(action.prompt)
      const text = terminalDraft(action.prompt)
      acceptPrompt(text)
      if (!(await targets(action.workspaceId)).some(target => target.id === action.terminalId)) {
        throw new Error('O agente selecionado está ocupado ou saiu. Atualize os destinos.')
      }
      signal.throwIfAborted()
      const result = await host.call('terminal.sendText', { terminalId: action.terminalId, text, enter: false })
      if (!result.accepted) throw new Error('O terminal não aceitou o contexto.')
      return { workspaceId: action.workspaceId, terminalId: action.terminalId }
    }
    throw new Error('Ação desconhecida.')
  })
}
