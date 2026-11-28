import { assert, mockHost, mountWorker, test } from 'orca/testing'
import * as worker from '../src/worker/worker'
import { project } from './fixtures'

test('cofre indisponível impede cadastro de perfis', async () => {
  const host = mockHost({ results: { 'secrets.protection': { status: 'unavailable' } } })
  const mounted = await mountWorker(worker, { host })
  try {
    assert.deepEqual(await mounted.request('account.get'), { secure: false, profiles: [], activeId: null })
    await assert.rejects(() => mounted.request('account.add', { name: 'Equipe', token: 'pk_fixture' }), /cofre/)
    assert.deepEqual(host.data().secrets, {})
    assert.deepEqual(host.data().storage, {})
  } finally {
    await mounted.deactivate()
  }
})

test('migra o token legado, isola perfis e restaura a última seleção', async () => {
  const originalFetch = globalThis.fetch
  const tokens: (string | null)[] = []
  let revoked = false
  globalThis.fetch = async (input, init) => {
    const token = new Headers(init?.headers).get('Authorization')
    tokens.push(token)
    if (token === 'pk_bad' || (token === 'pk_previous' && revoked)) {
      return Response.json({ err: token }, { status: 401 })
    }
    return Response.json(String(input).endsWith('/user')
      ? { user: { id: 7 } }
      : { teams: [{ id: token === 'pk_previous' ? 42 : 43, name: 'Equipe' }] })
  }
  const host = mockHost({
    results: { 'secrets.protection': { status: 'os-keyring' } },
    secrets: { 'clickup.personal-token': 'pk_previous' }
  })
  const mounted = await mountWorker(worker, { host })
  try {
    const legacy = await mounted.request('account.get')
    assert.deepEqual(legacy, { secure: true, profiles: [{ id: 'legacy', name: 'ClickUp' }], activeId: 'legacy' })
    assert.deepEqual(await mounted.request('account.get'), legacy)
    assert.deepEqual(host.data().secrets, { 'clickup.personal-token': 'pk_previous' })

    const added = await mounted.request('account.add', { name: '  Outra equipe  ', token: 'pk_second' })
    const second = added.account.profiles[1]!
    assert.equal(second.name, 'Outra equipe')
    assert.equal(added.account.activeId, second.id)
    assert.equal(added.teams[0]?.id, '43')
    assert.deepEqual(tokens, ['pk_second', 'pk_second'])
    assert.equal((await mounted.request('clickup.teams', { profileId: 'legacy' }))[0]?.id, '42')
    assert.equal((await mounted.request('clickup.teams', { profileId: second.id }))[0]?.id, '43')
    assert.deepEqual(tokens.slice(-2), ['pk_previous', 'pk_second'])

    await assert.rejects(() => mounted.request('account.replace', { profileId: 'legacy', token: 'pk_bad' }), /Token inválido/)
    assert.equal(host.data().secrets['clickup.personal-token'], 'pk_previous')
    await assert.rejects(() => mounted.request('account.add', { name: 'Inválido', token: 'pk_bad' }), /Token inválido/)
    assert.equal((await mounted.request('account.get')).profiles.length, 2)
    revoked = true
    await assert.rejects(() => mounted.request('clickup.teams', { profileId: 'legacy' }), /revogado/)
    assert.equal((await mounted.request('clickup.teams', { profileId: second.id }))[0]?.id, '43')

    await mounted.request('account.replace', { profileId: 'legacy', token: 'pk_new' })
    await mounted.request('account.rename', { profileId: 'legacy', name: 'Principal' })
    await mounted.request('account.select', { profileId: 'legacy' })
    const stored = { profiles: [{ id: 'legacy', name: 'Principal' }, second], activeId: 'legacy' }
    assert.deepEqual(host.data().storage, { 'clickup.profiles': stored })
    assert.deepEqual(host.data().secrets, {
      'clickup.personal-token': 'pk_new', ['clickup.personal-token.' + second.id]: 'pk_second'
    })

    const restarted = await mountWorker(worker, { host })
    try {
      assert.deepEqual(await restarted.request('account.get'), { ...stored, secure: true })
      assert.equal((await restarted.request('clickup.teams', { profileId: 'legacy' }))[0]?.id, '43')
      assert.equal(tokens.at(-1), 'pk_new')
      const removed = await restarted.request('account.remove', { profileId: 'legacy' })
      assert.equal(removed.activeId, second.id)
      await assert.rejects(() => restarted.request('clickup.teams', { profileId: 'legacy' }), /não está disponível/)
      assert.deepEqual(await restarted.request('account.remove', { profileId: second.id }),
        { profiles: [], activeId: null, secure: true })
      assert.deepEqual(host.data().secrets, {})
      assert.deepEqual(await restarted.request('account.get'), { profiles: [], activeId: null, secure: true })
    } finally {
      await restarted.deactivate()
    }
  } finally {
    globalThis.fetch = originalFetch
    await mounted.deactivate()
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
