// Client patterns adapted from herdr-avlye, licensed under Apache-2.0.
import type { Comment, Cursor, Folder, Location, Status, TaskDetail, TaskPage } from '../shared/protocol'
import { id } from '../shared/clickup-id'
import { apiError, ClickUpError } from './ClickUpError'
import { array, bounded, formatField, items, location, locations, object, person, status, task, text } from './response'

const origin = 'https://api.clickup.com'
const pageSize = 100
const commentPageSize = 25

export class ClickUpClient {
  private limited: ClickUpError | undefined

  constructor(private readonly token: string, private readonly fetcher: typeof fetch = fetch) {}

  private async request(path: string, signal?: AbortSignal, payload?: { status: string }): Promise<ReturnType<typeof object>> {
    if (this.limited && this.limited.retryAt > Date.now()) throw this.limited
    const timeout = AbortSignal.timeout(10_000)
    const requestSignal = signal ? AbortSignal.any([signal, timeout]) : timeout
    let response: Response
    try {
      response = await this.fetcher(origin + '/api/v2' + path, {
        method: payload ? 'PUT' : 'GET',
        redirect: 'error',
        headers: {
          Authorization: this.token,
          Accept: 'application/json',
          ...(payload ? { 'Content-Type': 'application/json' } : {})
        },
        body: payload && JSON.stringify(payload),
        signal: requestSignal
      })
    } catch {
      throw new ClickUpError(0, timeout.aborted ? 'O ClickUp demorou para responder.' : 'A conexão com o ClickUp foi interrompida.')
    }
    if (!response.ok) {
      const error = apiError(response.status, response.headers)
      if (error.status === 429) this.limited = error
      throw error
    }
    try {
      return object(await response.json())
    } catch {
      throw new ClickUpError(0, 'O ClickUp retornou uma resposta inválida.')
    }
  }

  async validate(signal: AbortSignal): Promise<Location[]> {
    const [user, teams] = await Promise.all([this.request('/user', signal), this.teams(signal)])
    if (!text(object(user.user).id)) throw new Error('O ClickUp não retornou um usuário válido.')
    return teams
  }

  async teams(signal: AbortSignal): Promise<Location[]> {
    const result = await this.request('/team', signal)
    if (!Array.isArray(result.teams)) throw new Error('O ClickUp não retornou os Workspaces.')
    return locations(result.teams)
  }

  async spaces(teamId: string, signal: AbortSignal): Promise<Location[]> {
    const result = await this.request('/team/' + id(teamId) + '/space?archived=false', signal)
    return locations(result.spaces)
  }

  async space(spaceId: string, signal: AbortSignal): Promise<{ folders: Folder[]; lists: Location[] }> {
    const path = '/space/' + id(spaceId)
    const [folders, lists] = await Promise.all([
      this.request(path + '/folder?archived=false', signal),
      this.request(path + '/list?archived=false', signal)
    ])
    return {
      folders: items(folders.folders, item => ({
        ...location(item), parentId: text(object(item.parent_folder).id || item.parent_folder) || null
      })).filter(folder => folder.id),
      lists: locations(lists.lists)
    }
  }

  async lists(folderId: string, signal: AbortSignal): Promise<Location[]> {
    return locations((await this.request('/folder/' + id(folderId) + '/list?archived=false', signal)).lists)
  }

  private async taskPage(listId: string, page: number, signal: AbortSignal) {
    if (!Number.isSafeInteger(page) || page < 0) throw new Error('Página inválida.')
    const result = await this.request('/list/' + id(listId) + '/task?' + new URLSearchParams({
      page: String(page), subtasks: 'true', include_closed: 'true', include_timl: 'true', order_by: 'id'
    }), signal)
    if (!Array.isArray(result.tasks)) throw new Error('O ClickUp não retornou as tarefas da lista.')
    const next = result.tasks.length === 0 || result.last_page === true ||
      (result.last_page == null && result.tasks.length < pageSize) ? null : page + 1
    return { tasks: result.tasks, next }
  }

  async tasks(listId: string, page: number, signal: AbortSignal): Promise<TaskPage> {
    const result = await this.taskPage(listId, page, signal)
    return { tasks: items(result.tasks, task).filter(item => item.id), next: result.next }
  }

  async membership(listId: string, page: number, signal: AbortSignal) {
    const result = await this.taskPage(listId, page, signal)
    return { ids: items(result.tasks, item => text(item.id)).filter(Boolean), next: result.next }
  }

  private async getTask(taskId: string, signal?: AbortSignal) {
    const item = await this.request('/task/' + id(taskId) + '?include_subtasks=true&include_markdown_description=true', signal)
    if (text(item.id) !== taskId) throw new Error('O ClickUp retornou uma tarefa inesperada.')
    return item
  }

  async detail(taskId: string, signal: AbortSignal): Promise<TaskDetail> {
    const item = await this.getTask(taskId, signal)
    const listId = text(object(item.list).id) || null
    let statuses: Status[] | null = null
    if (listId) {
      try {
        statuses = await this.listStatuses(listId, signal)
      } catch (error) {
        if (!(error instanceof ClickUpError) || ![403, 404].includes(error.status)) throw error
      }
    }
    return {
      ...task(item),
      url: 'https://app.clickup.com/t/' + id(taskId),
      listId,
      statuses,
      description: bounded(item.markdown_description || item.description || item.text_content, 15_000),
      subtasks: locations(item.subtasks),
      fields: items(item.custom_fields, field => ({
        ...location(field), value: bounded(formatField(field.type, field.value, object(field.type_config)), 600)
      })).filter(field => field.id).slice(0, 400)
    }
  }

  private async listStatuses(listId: string, signal: AbortSignal): Promise<Status[]> {
    const list = await this.request('/list/' + id(listId), signal)
    return array(list.statuses).map(status).filter((item): item is Status => item !== null)
  }

  async comments(taskId: string, cursor: Cursor | null, signal: AbortSignal): Promise<{ comments: Comment[]; next: Cursor | null }> {
    const query = cursor ? '?' + new URLSearchParams({ start: cursor.date, start_id: cursor.id }) : ''
    const result = await this.request('/task/' + id(taskId) + '/comment' + query, signal)
    if (!Array.isArray(result.comments)) throw new Error('O ClickUp não retornou os comentários.')
    const comments = items(result.comments, item => ({
      id: text(item.id),
      date: text(item.date),
      author: person(object(item.user)).name || 'Usuário ClickUp',
      text: bounded(item.comment_text ?? array(item.comment).map(segment => text(object(segment).text)).join(''), 8000)
    })).filter(comment => comment.id)
    const last = comments.at(-1)
    const next = result.comments.length >= commentPageSize && last?.date && last.id !== cursor?.id
      ? { date: last.date, id: last.id } : null
    return { comments, next }
  }

  async updateStatus(taskId: string, next: string, signal: AbortSignal): Promise<Status> {
    const original = await this.getTask(taskId, signal)
    const current = status(original.status)
    if (current?.name === next) return current
    const listId = text(object(original.list).id)
    if (!listId || !(await this.listStatuses(listId, signal)).some(item => item.name === next)) {
      throw new Error('Status indisponível na lista de origem. Atualize a tarefa.')
    }
    signal.throwIfAborted()
    try {
      const saved = status((await this.request('/task/' + id(taskId), undefined, { status: next })).status)
      if (saved?.name === next) return saved
    } catch (error) {
      if (!(error instanceof ClickUpError) || (error.status !== 0 && error.status < 500)) throw error
    }
    const verified = status((await this.getTask(taskId)).status)
    if (verified?.name === next) return verified
    throw new Error('O status mudou ou a atualização não foi confirmada. Atualize a tarefa antes de tentar novamente.')
  }
}
