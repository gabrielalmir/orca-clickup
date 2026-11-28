import { assert, mockHost, mountWorker, test } from 'orca/testing'
import * as worker from '../src/worker/worker'
import { project } from './fixtures'

test('cofre indisponível bloqueia autenticação e token inválido não substitui a credencial', async () => {
  const unavailable = mockHost({ results: { 'secrets.protection': { status: 'unavailable' } } })
  const first = await mountWorker(worker, { host: unavailable })
  try {
    assert.deepEqual(await first.request('account.get'), { secure: false, configured: false })
    await assert.rejects(() => first.request('account.connect', { token: 'pk_fixture' }), /cofre/)
    assert.deepEqual(unavailable.data().secrets, {})
  } finally {
    await first.deactivate()
  }
  const originalFetch = globalThis.fetch
  globalThis.fetch = async () => Response.json({ err: 'pk_fixture' }, { status: 401 })
  const secure = mockHost({
    results: { 'secrets.protection': { status: 'os-keyring' } },
    secrets: { 'clickup.personal-token': 'pk_previous' }
  })
  const second = await mountWorker(worker, { host: secure })
  try {
    await assert.rejects(() => second.request('account.connect', { token: 'pk_fixture' }), /Token inválido/)
    assert.deepEqual(secure.data().secrets, { 'clickup.personal-token': 'pk_previous' })
    globalThis.fetch = async input => Response.json(String(input).endsWith('/user')
      ? { user: { id: 7 } } : { teams: [{ id: 42, name: 'Equipe' }] })
    assert.deepEqual(await second.request('account.connect', { token: 'pk_new' }), [{ id: '42', name: 'Equipe' }])
    assert.deepEqual(secure.data().secrets, { 'clickup.personal-token': 'pk_new' })
    await second.request('account.disconnect')
    assert.deepEqual(secure.data().secrets, {})
  } finally {
    globalThis.fetch = originalFetch
    await second.deactivate()
  }
})

test('preserva worktree após falha do agente, vincula sessão e insere texto sem Enter', async () => {
  let created = false
  let attempts = 0
  const host = mockHost({ results: {
    'project.list': { projects: [{ ...project, kind: 'git' }], truncated: false },
    'workspace.list': () => ({
      workspaces: created ? [{
        id: 'worktree', kind: 'worktree', projectId: project.id, name: 'clickup-abc', path: '/wt', branch: 'clickup-abc', hostId: 'local'
      }] : [], truncated: false
    }),
    'workspace.readContext': null,
    'workspace.create': () => { created = true; return { workspaceId: 'worktree' } },
    'agent.launch': () => {
      if (attempts++ === 0) throw new Error('Agente indisponível')
      return { terminalId: 'terminal' }
    },
    'agents.list': { agents: [{ terminalId: 'terminal', title: 'Codex', agent: 'codex', state: 'waiting', stateStartedAt: 1 }] },
    'terminal.sendText': { accepted: true },
    'terminal.focus': { focused: true }
  } })
  const mounted = await mountWorker(worker, { host })
  const ref = { teamId: '42', taskId: 'abc' }
  try {
    assert.deepEqual(await mounted.request('orca.action', { ...ref, action: { kind: 'create', project, baseBranch: '' } }),
      { workspaceId: 'worktree', terminalId: null })
    const action = { kind: 'launch', workspaceId: 'worktree', agent: 'codex', prompt: 'Contexto' } as const
    await assert.rejects(() => mounted.request('orca.action', { ...ref, action }), /Agente indisponível/)
    assert.deepEqual((await mounted.request('orca.destinations', ref)).links[0]?.workspaceId, 'worktree')
    await mounted.request('orca.action', { ...ref, action: { kind: 'create', project, baseBranch: '' } })
    assert.deepEqual(host.callsOf('workspace.create').length, 1)
    await mounted.request('orca.action', { ...ref, action })
    assert.deepEqual((await mounted.request('orca.destinations', ref)).sessions,
      [{ terminalId: 'terminal', workspaceId: 'worktree', agent: 'codex' }])
    await mounted.request('orca.action', { ...ref, action: { kind: 'focus', terminalId: 'terminal' } })
    await mounted.request('orca.action', { ...ref, action: {
      kind: 'paste', workspaceId: 'worktree', terminalId: 'terminal', prompt: 'Tarefa\nDescrição'
    } })
    assert.deepEqual(host.callsOf('terminal.sendText')[0], { terminalId: 'terminal', text: 'Tarefa\\nDescrição', enter: false })
    await assert.rejects(() => mounted.request('orca.action', { ...ref, action: {
      kind: 'paste', workspaceId: 'worktree', terminalId: 'other', prompt: 'Tarefa'
    } }), /ocupado ou saiu/)
  } finally {
    await mounted.deactivate()
  }
})

test('reconcilia criação da worktree quando o Orca perde a resposta', async () => {
  let created = false
  const host = mockHost({ results: {
    'project.list': { projects: [{ ...project, kind: 'git' }], truncated: false },
    'workspace.list': () => ({
      workspaces: created ? [{
        id: 'worktree', kind: 'worktree', projectId: project.id, name: 'clickup-abc', path: '/wt', branch: 'clickup-abc', hostId: 'local'
      }] : [], truncated: false
    }),
    'workspace.create': () => {
      created = true
      throw new Error('Resposta perdida')
    }
  } })
  const mounted = await mountWorker(worker, { host })
  try {
    assert.deepEqual(await mounted.request('orca.action', { teamId: '42', taskId: 'abc', action: { kind: 'create', project, baseBranch: 'main' } }),
      { workspaceId: 'worktree', terminalId: null })
    assert.deepEqual(host.callsOf('workspace.create')[0], { projectId: 'project', hostId: 'local', name: 'clickup-abc', baseBranch: 'main' })
  } finally {
    await mounted.deactivate()
  }
})
