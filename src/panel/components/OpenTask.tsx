import { Badge, Button, Collapsible, Heading, KeyValue, Markdown, Row, Separator, Stack, Text, Select, read, set, shell } from 'orca'
import type { TaskDetail, TaskRef } from '../../shared/protocol'
import DevelopmentActions from './DevelopmentActions'
import Feedback from './Feedback'
import LocationList from './LocationList'
import * as details from '../state/task-details'
import { actionOpen, openActions } from '../state/actions'
import { lanes } from '../state/requests'

export default function OpenTask({ task, taskRef }: { task: TaskDetail; taskRef: TaskRef }) {
  const busy = read(lanes).status?.busy
  const options = [...new Set(task.statuses?.map(status => status.name) ?? [])]
  if (task.status && !options.includes(task.status.name)) options.unshift(task.status.name)
  const comments = read(details.comments)
  const loaded = read(details.commentsLoaded)
  const commentCount = read(details.commentLimit)
  const shownComments = comments.slice(Math.max(0, commentCount - 25), commentCount)
  return (
    <Stack gap="md">
      <Stack gap="xs">
        <Text muted size="sm">{task.customId || task.id}</Text>
        <Heading level={2}>{task.name}</Heading>
        <Row gap="xs" wrap>
          {task.status && <Badge tone="accent">{task.status.name}</Badge>}
          {task.priority && <Badge>{task.priority}</Badge>}
          <Button icon="open-external" variant="ghost" size="sm" onPress={() => shell.openExternal(task.url)}>Abrir no ClickUp</Button>
        </Row>
        {task.assignees.length > 0 && <Text muted>{task.assignees.map(person => person.name).join(', ').slice(0, 1600)}</Text>}
      </Stack>
      {task.statuses?.length ? (
        <Stack gap="xs">
          <Select label="Novo status" value={read(details.statusDraft)} options={options.slice(0, 500).map(value => ({ value, label: value }))}
            disabled={busy} onChange={next => set(details.statusDraft, next)} />
          <Button size="sm" variant="outline" disabled={busy || !read(details.statusDraft) || read(details.statusDraft) === task.status?.name}
            onPress={details.saveStatus}>Salvar status</Button>
        </Stack>
      ) : <Text muted size="sm">Status disponíveis da lista de origem não foram informados.</Text>}
      <Feedback lane="status" label="Atualizar status" />
      {read(lanes).status?.error && <Button size="sm" variant="ghost" onPress={details.loadDetail}>Recarregar tarefa</Button>}
      {read(details.detailNotice) && <Text tone="success">{read(details.detailNotice)}</Text>}
      <Button variant="outline" icon="branch" disabled={read(lanes).action?.busy} onPress={() => openActions(taskRef, task)}>Worktrees e agentes</Button>
      {read(actionOpen) && <DevelopmentActions task={task} taskRef={taskRef} />}
      <Separator />
      <Collapsible title="Descrição" defaultOpen>
        {task.description ? <Markdown content={task.description} /> : <Text muted>Sem descrição.</Text>}
      </Collapsible>
      {task.subtasks.length > 0 && <Collapsible title="Subtarefas" defaultOpen>
        <LocationList label="Subtarefas" options={task.subtasks} icon="file-text" onPick={item => details.openTask(item.id)} />
      </Collapsible>}
      {task.fields.length > 0 && <Collapsible title="Campos personalizados">
        <KeyValue items={task.fields.map(field => ({ label: field.name, value: field.value }))} />
      </Collapsible>}
      <Collapsible title="Comentários" onChange={open => {
        if (open && !read(details.commentsLoaded) && !read(lanes).comments?.busy) details.loadComments()
      }}>
        <Stack gap="sm">
          <Feedback lane="comments" label="Carregar comentários" retry={details.loadComments} />
          {shownComments.map(comment => (
            <Stack key={comment.id} gap="xs">
              <Text weight="semibold">{comment.author}</Text>
              <Text>{comment.text}</Text>
            </Stack>
          ))}
          {commentCount > 25 && <Button size="sm" variant="ghost" onPress={() => set(details.commentLimit, commentCount - 25)}>Comentários mais recentes</Button>}
          {commentCount < comments.length && <Button size="sm" variant="ghost"
            onPress={() => set(details.commentLimit, commentCount + 25)}>Comentários anteriores carregados</Button>}
          {loaded && !comments.length && <Text muted>Sem comentários.</Text>}
          {(!loaded || (commentCount >= comments.length && read(details.commentsCursor))) && !read(lanes).comments?.busy && !read(lanes).comments?.error &&
            <Button size="sm" variant="ghost" onPress={details.loadComments}>{loaded ? 'Carregar anteriores' : 'Carregar comentários'}</Button>}
        </Stack>
      </Collapsible>
    </Stack>
  )
}
