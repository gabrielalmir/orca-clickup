import { Button, Collapsible, Row, Select, Stack, read, set } from 'orca'
import { mergeById, type Filters } from '../task-list'
import * as navigation from '../state/navigation'

function filterValue(value: string | null) {
  return value === null ? 'all' : 'value:' + value
}

function filterOptions(items: string[], missing: string) {
  return [{ value: 'all', label: 'Todos' }, { value: filterValue(''), label: missing },
    ...Array.from(new Set(items.filter(Boolean))).sort().map(value => ({ value: filterValue(value), label: value }))]
}

export default function FiltersPanel() {
  const current = read(navigation.filters)
  const tasks = read(navigation.tasks)
  const people = mergeById([], tasks.flatMap(task => task.assignees))
    .sort((left, right) => left.name.localeCompare(right.name, 'pt-BR'))
    .map(person => ({ value: filterValue(person.id), label: person.name }))
  const change = (key: keyof Filters, value: string) => {
    set(navigation.filters, { ...read(navigation.filters), [key]: value === 'all' ? null : value.slice('value:'.length) })
    set(navigation.renderLimit, 60)
  }
  const sprint = read(navigation.sprint)
  return (
    <Collapsible title="Filtros" description={sprint?.name}>
      <Stack gap="sm">
        <Select label="Responsável" value={filterValue(current.assignee)} options={[
          { value: 'all', label: 'Todos' }, { value: filterValue(''), label: 'Sem responsável' }, ...people.slice(0, 498)
        ]} onChange={value => change('assignee', value)} />
        <Select label="Status" value={filterValue(current.status)} options={filterOptions(tasks.map(task => task.status?.name ?? ''), 'Sem status').slice(0, 500)}
          onChange={value => change('status', value)} />
        <Select label="Prioridade" value={filterValue(current.priority)} options={filterOptions(tasks.map(task => task.priority), 'Sem prioridade')}
          onChange={value => change('priority', value)} />
        <Row gap="xs" wrap>
          <Button size="sm" variant="outline" icon="calendar" onPress={navigation.startSprintPicker}>
            {sprint ? 'Trocar sprint' : 'Escolher lista de sprint'}
          </Button>
          {sprint && <Button size="sm" variant="ghost" onPress={navigation.clearSprint}>Remover sprint</Button>}
        </Row>
      </Stack>
    </Collapsible>
  )
}
