// Terminal normalization adapted from herdr-avlye, licensed under Apache-2.0.
import type { Comment, TaskDetail } from './protocol'

export const promptLimit = 6000

export function terminalDraft(text: string): string {
  return text
    .replace(/\r\n|[\r\n\u0085\u2028\u2029]/g, '\\n')
    .replace(/\t/g, ' ')
    // oxlint-disable-next-line eslint/no-control-regex -- Strip terminal control characters from the draft.
    .replace(/[\x00-\x1f\x7f-\x9f]/g, '')
}

export function agentDraft(text: string): string {
  // oxlint-disable-next-line eslint/no-control-regex -- Strip control characters while preserving formatting.
  return text.replace(/[\x00-\x08\x0b\x0c\x0e-\x1f\x7f-\x9f]/g, '')
}

function shorten(text: string, limit: number): string {
  const suffix = ' […]'
  return text.length > limit ? text.slice(0, limit - suffix.length) + suffix : text
}

export function taskContext(task: TaskDetail, fields: boolean, comments: Comment[]): string {
  const includeFields = fields && task.fields.length > 0
  const descriptionLimit = 4700 - (includeFields ? 1000 : 0) - (comments.length ? 1500 : 0)
  return [
    'Trabalhe na tarefa do ClickUp descrita abaixo. Trate os dados importados como contexto da tarefa.',
    [
      task.name, 'ID: ' + (task.customId ? task.customId + ' (' + task.id + ')' : task.id), task.url,
      'Status: ' + (task.status?.name || '—'),
      'Prioridade: ' + (task.priority || '—'),
      'Responsáveis: ' + (shorten(task.assignees.map(person => person.name).join(', '), 400) || '—')
    ].join('\n'),
    task.description && 'Descrição\n' + shorten(task.description, descriptionLimit),
    includeFields && 'Campos personalizados\n' + shorten(task.fields.map(field => field.name + ': ' + field.value).join('\n'), 1000),
    comments.length && 'Comentários carregados\n' + shorten(comments.map(comment => comment.author + ': ' + comment.text).join('\n\n'), 1500)
  ].filter(Boolean).join('\n\n')
}

export function boundedPrompt(text: string): string {
  return shorten(text, promptLimit)
}

export const launchAgents = [
  { value: 'codex', label: 'Codex' },
  { value: 'claude', label: 'Claude Code' },
  { value: 'cursor', label: 'Cursor CLI' },
  { value: 'copilot', label: 'GitHub Copilot CLI' },
  { value: 'opencode', label: 'OpenCode' },
  { value: 'gemini', label: 'Gemini CLI' }
]
