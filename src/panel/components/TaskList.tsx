import { Button, EmptyState, Heading, IconButton, List, ListItem, Row, Stack, Text, read, set } from 'orca'
import FiltersPanel from './FiltersPanel'
import Feedback from './Feedback'
import { visibleTasks } from '../task-list'
import * as navigation from '../state/navigation'
import { openTask } from '../state/task-details'
import { lanes } from '../state/requests'

export default function TaskList() {
  const list = read(navigation.list)
  if (!list) return null
  const filters = read(navigation.filters)
  const pending = read(navigation.nextPage) !== null
  const limit = read(navigation.renderLimit)
  const start = Math.max(0, limit - 60)
  const sprintPending = Boolean(read(navigation.sprint) && !read(navigation.sprintIds))
  const rows = sprintPending ? [] : visibleTasks(read(navigation.tasks), filters, read(navigation.sprintIds))
  return (
    <Stack gap="sm">
      <Row justify="between" align="center">
        <Heading level={3}>{list.name}</Heading>
        <IconButton icon="refresh" label="Atualizar tarefas" disabled={read(lanes).tasks?.busy} onPress={navigation.refreshList} />
      </Row>
      <FiltersPanel />
      <Feedback lane="sprint" label="Carregar tarefas da sprint" retry={navigation.loadSprint} />
      <Feedback lane="tasks" label="Carregar tarefas" retry={navigation.loadPage} />
      {pending && <Text muted size="sm">Resultados parciais. Carregue mais páginas para incluir todas as tarefas nos filtros.</Text>}
      {!pending && !rows.length && !sprintPending && <EmptyState title="Nenhuma tarefa corresponde aos filtros" />}
      {rows.length > 0 && (
        <List label="Tarefas">
          {rows.slice(start, limit).map(({ task, depth, match }) => (
            <ListItem key={task.id} title={(task.parent ? '↳ '.repeat(Math.min(3, Math.max(1, depth))) : '') + task.name}
              description={[task.customId || task.id, task.status?.name, task.priority,
                task.assignees.map(person => person.name).join(', ').slice(0, 240), !match && 'Tarefa pai']
                .filter(Boolean).join(' · ')}
              onPress={() => openTask(task.id)} />
          ))}
        </List>
      )}
      <Row gap="xs" wrap>
        {start > 0 && <Button variant="ghost" onPress={() => set(navigation.renderLimit, limit - 60)}>Tarefas anteriores</Button>}
        {rows.length > limit && <Button variant="ghost" onPress={() => set(navigation.renderLimit, limit + 60)}>Mais tarefas carregadas</Button>}
        {pending && !read(lanes).tasks?.busy && !read(lanes).tasks?.error &&
          <Button variant="outline" onPress={navigation.loadPage}>Carregar próxima página</Button>}
      </Row>
    </Stack>
  )
}
