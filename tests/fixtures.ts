import type { TaskDetail } from '../src/shared/protocol'

export const workspace = { id: '42', name: 'Equipe' }
export const space = { id: '81', name: 'Engenharia' }
export const list = { id: '124', name: 'Backlog' }
export const sprint = { id: '125', name: 'Sprint atual' }
export const project = { id: 'project', name: 'Aplicação', hostId: 'local', path: '/repo' }
export const task: TaskDetail = {
  id: 'abc', name: 'Corrigir o login', customId: 'DEV-21', parent: null,
  priority: 'high', assignees: [{ id: '7', name: 'Ana' }], status: { name: 'to do', color: '#aaaaaa' },
  url: 'https://app.clickup.com/t/abc', description: 'Revisar a sessão.',
  listId: list.id, statuses: [{ name: 'to do', color: '#aaaaaa' }, { name: 'done', color: '#00aa00' }],
  subtasks: [{ id: 'child', name: 'Cobrir renovação' }],
  fields: [{ id: 'field', name: 'Área', value: 'Autenticação' }]
}
