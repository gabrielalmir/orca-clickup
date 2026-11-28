import { assert, test } from 'orca/testing'
import { ClickUpClient } from '../src/clickup/ClickUpClient'
import { task } from './fixtures'
import type { Task } from '../src/shared/protocol'
import { visibleTasks, emptyFilters, mergeById } from '../src/panel/task-list'
import { terminalDraft } from '../src/shared/context'

const signal = new AbortController().signal

test('consulta hierarquia, listas sem folder, subtarefas e tarefas em múltiplas listas', async () => {
  const paths: string[] = []
  const client = new ClickUpClient('pk_fixture', async (input, request) => {
    const url = new URL(String(input))
    paths.push(url.pathname)
    assert.deepEqual(url.origin, 'https://api.clickup.com')
    assert.deepEqual(request?.redirect, 'error')
    assert.deepEqual(new Headers(request?.headers).get('Authorization'), 'pk_fixture')
    if (url.pathname.endsWith('/folder')) {
      return Response.json({ folders: [{ id: 1, name: 'Pai' }, { id: 2, name: 'Filha', parent_folder: '1' }] })
    }
    if (url.pathname.endsWith('/list')) return Response.json({ lists: [{ id: 3, name: 'Sem pasta' }] })
    assert.deepEqual(url.searchParams.get('subtasks'), 'true')
    assert.deepEqual(url.searchParams.get('include_closed'), 'true')
    assert.deepEqual(url.searchParams.get('include_timl'), 'true')
    const firstPage = url.searchParams.get('page') === '0'
    return Response.json({
      tasks: [{ id: firstPage ? 'abc' : 'def', name: 'Tarefa', parent: firstPage ? null : 'abc' }], last_page: !firstPage
    })
  })
  const hierarchy = await client.space('81', signal)
  assert.deepEqual(hierarchy.lists, [{ id: '3', name: 'Sem pasta' }])
  assert.deepEqual(hierarchy.folders.map(folder => folder.parentId), [null, '1'])
  const first = await client.tasks('3', 0, signal)
  assert.deepEqual(first.next, 1)
  const second = await client.tasks('3', first.next!, signal)
  assert.deepEqual(second.tasks[0]?.parent, 'abc')
  assert.deepEqual(second.next, null)
  assert.deepEqual(await client.membership('4', 0, signal), { ids: ['abc'], next: 1 })
  assert.deepEqual(paths, ['/api/v2/space/81/folder', '/api/v2/space/81/list', '/api/v2/list/3/task', '/api/v2/list/3/task', '/api/v2/list/4/task'])
})

test('usa a lista de origem para status e verifica uma escrita com resposta perdida', async () => {
  const paths: string[] = []
  let saved = false
  const client = new ClickUpClient('pk_fixture', async (input, init) => {
    const url = new URL(String(input))
    paths.push((init?.method ?? 'GET') + ' ' + url.pathname)
    if (url.pathname.endsWith('/124')) return Response.json({ statuses: [{ status: 'done' }] })
    if (init?.method === 'PUT') {
      assert.deepEqual(JSON.parse(String(init.body)), { status: 'done' })
      saved = true
      throw new Error('Conexão encerrada após a escrita')
    }
    return Response.json({ id: 'abc', list: { id: 124 }, status: { status: saved ? 'done' : 'to do' } })
  })
  assert.deepEqual((await client.updateStatus('abc', 'done', signal)).name, 'done')
  assert.deepEqual(paths, ['GET /api/v2/task/abc', 'GET /api/v2/list/124', 'PUT /api/v2/task/abc', 'GET /api/v2/task/abc'])
})

test('formata campos personalizados e carrega comentários pelo cursor duplo', async () => {
  const client = new ClickUpClient('pk_fixture', async input => {
    const url = new URL(String(input))
    if (url.pathname.endsWith('/comment')) {
      if (url.searchParams.has('start')) {
        assert.deepEqual([url.searchParams.get('start'), url.searchParams.get('start_id')], ['100', '24'])
        return Response.json({ comments: [{ id: 'older', comment_text: 'Anterior', date: '80' }] })
      }
      return Response.json({ comments: Array.from({ length: 25 }, (_, i) => ({ id: i, comment: [{ text: 'Olá' }], date: 124 - i })) })
    }
    return Response.json({
      id: 'abc', markdown_description: '# Tarefa', subtasks: [{ id: 'child', name: 'Filha' }],
      custom_fields: [
        { id: 'drop', name: 'Área', type: 'drop_down', value: 0, type_config: { options: [{ orderindex: 0, id: 'x', name: 'Plataforma' }] } },
        { id: 'flag', name: 'Bloqueado', type: 'checkbox', value: false },
        { id: 'num', name: 'Contagem', type: 'number', value: 0 }
      ]
    })
  })
  const detail = await client.detail('abc', signal)
  assert.deepEqual(detail.description, '# Tarefa')
  assert.deepEqual(detail.subtasks[0]?.id, 'child')
  assert.deepEqual(detail.fields.map(field => field.value), ['Plataforma', 'Não', '0'])
  const page = await client.comments('abc', null, signal)
  assert.deepEqual(page.comments[0]?.text, 'Olá')
  assert.deepEqual((await client.comments('abc', page.next, signal)).comments[0]?.text, 'Anterior')
})

test('combina filtros e sprint mantendo ancestrais e a tarefa sem pai acessível', () => {
  const first = { ...task, status: { name: 'todo', color: '' }, priority: 'low' }
  const second = { ...task, id: 'child', parent: 'abc', status: { name: 'ready', color: '' } }
  const third = { ...task, id: 'grandchild', parent: 'child', status: { name: 'ready', color: '' } }
  const orphan = { ...task, id: 'orphan', parent: 'unavailable' }
  const tasks = mergeById<Task>([first, second], [third, second, orphan])
  const rows = visibleTasks(tasks, { assignee: '7', status: 'ready', priority: 'high' }, new Set(['grandchild']))
  assert.deepEqual(rows.map(row => [row.task.id, row.depth, row.match]), [['abc', 0, false], ['child', 1, false], ['grandchild', 2, true]])
  assert.deepEqual(visibleTasks(tasks, emptyFilters, new Set(['orphan'])).map(row => row.task.id), ['orphan'])
})

test('remove controles do draft de terminal sem converter quebras em código executável', () => {
  assert.deepEqual(terminalDraft('abc\r\n\x1b[201~\tdef\u2028ghi'), 'abc\\n[201~ def\\nghi')
})
