import { assert, mockHost, mount, test } from 'orca/testing'
import * as panel from '../src/panel/panel'
import { list, space, sprint, task, workspace } from './fixtures'
import type { Task } from '../src/shared/protocol'

const child: Task = {
  ...task, id: 'child', parent: task.id, name: 'Cobrir renovação', customId: 'DEV-22',
  status: { name: 'done', color: '#00aa00' }
}

function panelHost() {
  return mockHost({ requests: {
    'account.get': { configured: true, secure: true },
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
    if (request.name === 'account.get') return { output: { configured: true, secure: true } }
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
