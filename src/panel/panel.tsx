import { Button, Heading, IconButton, Row, Stack, read, set } from 'orca'
import Browser from './components/Browser'
import Connection from './components/Connection'
import Feedback from './components/Feedback'
import OpenTask from './components/OpenTask'
import TaskList from './components/TaskList'
import { account, editingAccount, init } from './state/connection'
import { sprintPicker } from './state/navigation'
import { dispose, lanes } from './state/requests'
import { backToTask, detail, loadDetail, trail } from './state/task-details'

export function setup() {
  init()
  return dispose
}

export default function Panel() {
  const taskRef = read(trail).at(-1)
  if (taskRef) {
    const task = read(detail)
    return (
      <Stack gap="sm">
        <Button size="sm" variant="ghost" disabled={read(lanes).status?.busy || read(lanes).action?.busy} onPress={backToTask}>
          {read(trail).length > 1 ? 'Voltar à tarefa anterior' : 'Voltar à lista'}
        </Button>
        <Feedback lane="detail" label="Carregar tarefa" retry={loadDetail} />
        {task && <OpenTask task={task} taskRef={taskRef} />}
      </Stack>
    )
  }
  if (read(sprintPicker)) {
    return (
      <Stack gap="sm">
        <Row justify="between" align="center">
          <Heading level={2}>Lista de sprint</Heading>
          <IconButton icon="close" label="Fechar seleção de sprint" onPress={() => set(sprintPicker, false)} />
        </Row>
        <Browser mode="sprintBrowse" />
      </Stack>
    )
  }
  return (
    <Stack gap="sm">
      <Connection />
      {read(account)?.activeId && !read(editingAccount) && !read(lanes).account?.busy && <>
        <Browser mode="browse" />
        <TaskList />
      </>}
    </Stack>
  )
}
