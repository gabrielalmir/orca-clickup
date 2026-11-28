import { assert, mockHost, mount, test } from 'orca/testing'
import * as panel from '../src/panel/panel'
import { list, space, sprint, task, workspace } from './fixtures'
import type { Task } from '../src/shared/protocol'

const principal = { id: 'principal', name: 'Principal' }
const secondary = { id: 'secondary', name: 'Outra conta' }
const account = { profiles: [principal, secondary], activeId: principal.id, secure: true }

const child: Task = {
  ...task, id: 'child', parent: task.id, name: 'Cobrir renovação', customId: 'DEV-22',
  status: { name: 'done', color: '#00aa00' }
}

function panelHost() {
  return mockHost({ requests: {
    'account.get': account,
    'clickup.teams': [workspace],
    'clickup.spaces': [space],
    'clickup.space': { folders: [], lists: [list, sprint] },
    'clickup.tasks': ({ page }) => page === 0 ? { tasks: [task], next: 1 } : { tasks: [child, task], next: null },
    'clickup.membership': { ids: ['child'], next: null },
    'clickup.detail': ({ taskId }) => taskId === task.id ? task : { ...task, ...child, subtasks: [] },
    'clickup.comments': {
      comments: [{ id: '1', author: 'Ana', date: '1000', text: 'Validado em teste.' }], next: null
    },
    'clickup.status': { name: 'done', color: '#00aa00' },
    'orca.destinations': { projects: [], current: { workspaceId: 'ws', name: 'principal' }, links: [], recovery: [], sessions: [] },
    'orca.targets': [{ workspaceId: 'ws', id: 'terminal', name: 'Codex do projeto', agent: 'codex' }],
    'orca.action': { workspaceId: 'ws', terminalId: 'terminal' }
  } })
}

test('navega, cruza a sprint, exibe a subtarefa e envia contexto só após revisão', async () => {
  const mounted = await mount(panel, { host: panelHost(), theme: 'dark' })
  try {
    await mounted.select({ label: 'Workspace' }, workspace.id)
    await mounted.press({ label: space.name })
    await mounted.press({ label: list.name })
    assert.deepEqual(Boolean(mounted.find({ text: /Resultados parciais/ })), true)
    await mounted.press({ text: 'Carregar próxima página' })
    await mounted.press({ label: task.name })
    await mounted.select({ label: 'Novo status' }, 'done')
    await mounted.press({ text: 'Salvar status' })
    assert.ok(mounted.find({ text: 'Status atualizado.' }))
    await mounted.press({ text: 'Voltar à lista' })
    await mounted.toggle({ label: 'Filtros' })
    await mounted.press({ text: 'Escolher lista de sprint' })
    await mounted.press({ label: space.name })
    await mounted.press({ label: sprint.name })
    assert.deepEqual(Boolean(mounted.find({ label: task.name })), true)
    await mounted.press({ label: /Cobrir renovação/ })
    assert.deepEqual(Boolean(mounted.find({ type: 'Heading', text: child.name })), true)
    await mounted.toggle({ label: 'Comentários' })
    assert.deepEqual(Boolean(mounted.find({ text: 'Validado em teste.' })), true)
    await mounted.press({ text: 'Worktrees e agentes' })
    await mounted.select({ label: 'Ação' }, 'paste')
    await mounted.select({ label: 'Agente aberto' }, 'terminal')
    assert.deepEqual(mounted.host.callsOf('plugin.request').filter(call => (call as { name: string }).name === 'orca.action'), [])
    await mounted.press({ text: 'Inserir no terminal' })
    assert.deepEqual(Boolean(mounted.find({ text: /Contexto inserido/ })), true)
    assert.deepEqual(mounted.errors, [])
    assert.deepEqual(mounted.warnings, [])
  } finally {
    await mounted.unmount()
  }
})

test('ignora resposta de Workspace anterior após troca de seleção', async () => {
  const host = panelHost()
  const other = { id: '43', name: 'Outra equipe' }
  let complete: (value: typeof space[]) => void = () => { throw new Error('Consulta não iniciada') }
  host.respond('plugin.request', (request: { name: string; input?: { teamId: string } }) => {
    if (request.name === 'account.get') return { output: account }
    if (request.name === 'clickup.teams') return { output: [workspace, other] }
    if (request.name === 'clickup.spaces' && request.input?.teamId === workspace.id) {
      return new Promise(resolve => { complete = value => resolve({ output: value }) })
    }
    if (request.name === 'clickup.spaces') return { output: [{ id: '82', name: 'Outro Space' }] }
    throw new Error('Consulta inesperada')
  })
  const mounted = await mount(panel, { host })
  try {
    const pending = mounted.select({ label: 'Workspace' }, workspace.id)
    await Promise.resolve()
    const next = mounted.select({ label: 'Workspace' }, other.id)
    await Promise.resolve()
    complete([space])
    await Promise.all([pending, next])
    assert.deepEqual(Boolean(mounted.find({ label: 'Outro Space' })), true)
    assert.deepEqual(Boolean(mounted.find({ label: space.name })), false)
  } finally {
    await mounted.unmount()
  }
})


test('ignora tarefas atrasadas ao alternar o perfil ClickUp', async () => {
  const host = panelHost()
  const other = { id: '43', name: 'Outra equipe' }
  let complete: () => void = () => { throw new Error('Consulta não iniciada') }
  host.respond('plugin.request', (request: { name: string; input?: { profileId: string } }) => {
    const profileId = request.input?.profileId
    switch (request.name) {
      case 'account.get': return { output: account }
      case 'account.select':
        assert.equal(profileId, secondary.id)
        return { output: { ...account, activeId: secondary.id } }
      case 'clickup.teams': return { output: profileId === principal.id ? [workspace] : [other] }
      case 'clickup.spaces':
        assert.equal(profileId, principal.id)
        return { output: [space] }
      case 'clickup.space': return { output: { folders: [], lists: [list] } }
      case 'clickup.tasks':
        assert.equal(profileId, principal.id)
        return new Promise(resolve => {
          complete = () => resolve({ output: { tasks: [task], next: null } })
        })
      default: throw new Error('Consulta inesperada')
    }
  })
  const mounted = await mount(panel, { host })
  try {
    await mounted.select({ label: 'Workspace' }, workspace.id)
    await mounted.press({ label: space.name })
    const pending = mounted.press({ label: list.name })
    await Promise.resolve()
    const next = mounted.select({ label: 'Perfil ClickUp' }, secondary.id)
    await Promise.resolve()
    complete()
    await Promise.all([pending, next])
    const workspaces = mounted.find({ label: 'Workspace' })?.props.options
    assert.deepEqual(workspaces, [{ value: other.id, label: other.name }])
    assert.equal(mounted.find({ label: task.name }), null)
    assert.deepEqual(mounted.errors, [])
  } finally {
    await mounted.unmount()
  }
})

test('cadastra um perfil pelo painel e confirma sua remoção', async () => {
  const empty = { profiles: [], activeId: null, secure: true }
  const added = { profiles: [principal], activeId: principal.id, secure: true }
  const host = mockHost({ requests: {
    'account.get': empty,
    'account.add': input => {
      assert.deepEqual(input, { name: principal.name, token: 'pk_fixture' })
      return { account: added, teams: [workspace] }
    },
    'account.remove': input => {
      assert.deepEqual(input, { profileId: principal.id })
      return empty
    }
  } })
  const mounted = await mount(panel, { host })
  try {
    await mounted.type({ label: 'Nome do perfil' }, principal.name)
    await mounted.type({ label: 'Token pessoal do ClickUp' }, 'pk_fixture')
    await mounted.press({ text: 'Adicionar perfil' })
    assert.equal(mounted.find({ label: 'Perfil ClickUp' })?.props.value, principal.id)
    await mounted.press({ label: 'Gerenciar perfil' })
    assert.equal(mounted.find({ label: 'Token pessoal do ClickUp' })?.props.value, '')
    await mounted.press({ text: 'Remover perfil' })
    assert.ok(mounted.find({ text: /O token será apagado/ }))
    await mounted.press({ text: 'Confirmar remoção' })
    assert.equal(mounted.find({ label: 'Perfil ClickUp' }), null)
    assert.ok(mounted.find({ label: 'Nome do perfil' }))
    assert.deepEqual(mounted.errors, [])
    assert.deepEqual(mounted.warnings, [])
  } finally {
    await mounted.unmount()
  }
})
