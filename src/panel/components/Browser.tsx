import { Button, EmptyState, Row, Select, Stack, Text, read } from 'orca'
import Feedback from './Feedback'
import LocationList from './LocationList'
import { lanes } from '../state/requests'
import * as navigation from '../state/navigation'
import { closeTask } from '../state/task-details'
import type { Location } from '../../shared/protocol'

export default function Browser({ mode }: { mode: 'browse' | 'sprintBrowse' }) {
  const current = read(mode === 'browse' ? navigation.browser : navigation.sprintBrowser)
  const { team, space, path } = current
  const folder = path.at(-1)
  const workspaces = read(navigation.teams)
  const folders = current.folders.filter(item => {
    if (folder) return item.parentId === folder.id && !path.some(part => part.id === item.id)
    return !item.parentId || !current.folders.some(parent => parent.id === item.parentId)
  })
  const activeList = mode === 'browse' ? read(navigation.list) : read(navigation.sprint)
  const browse: typeof navigation.browse = (target, selection) => {
    if (target === 'browse') closeTask()
    navigation.browse(target, selection)
  }
  const choose = mode === 'browse'
    ? (list: Location) => {
      closeTask()
      navigation.chooseList(list)
    }
    : navigation.selectSprint
  const retry = () => team
    ? browse(mode, { team, space: space ?? undefined, path })
    : navigation.loadTeams()

  return (
    <Stack gap="xs">
      {mode === 'browse' && (workspaces.length > 0 && workspaces.length <= 499
        ? <Select label="Workspace" placeholder="Selecione um Workspace" value={team?.id ?? ''}
          options={workspaces.map(item => ({ value: item.id, label: item.name }))}
          onChange={value => browse(mode, { team: workspaces.find(item => item.id === value) ?? null })} />
        : <LocationList label="Workspaces" icon="layers" options={workspaces} selected={team?.id}
          onPick={item => browse(mode, { team: item })} />)}
      <Feedback lane={mode} label="Carregar hierarquia" retry={retry} />
      {mode === 'browse' && !read(lanes).browse?.busy && !read(lanes).browse?.error && !workspaces.length &&
        <EmptyState title="Nenhum Workspace disponível" />}
      {team && !space && <LocationList label="Spaces" options={current.spaces} icon="layers"
        onPick={selected => browse(mode, { team, space: selected })} />}
      {space && (
        <>
          <Row gap="xs" align="center" wrap>
            <Button size="sm" variant="ghost" onPress={() => browse(mode, { team })}>Spaces</Button>
            {path.length ? <Button size="sm" variant="ghost" onPress={() => browse(mode, { team, space })}>{space.name}</Button>
              : <Text weight="semibold">{space.name}</Text>}
            {path.slice(0, -1).map((part, index) =>
              <Button key={part.id} size="sm" variant="ghost"
                onPress={() => browse(mode, { team, space, path: path.slice(0, index + 1) })}>{part.name}</Button>)}
            {folder && <Text weight="semibold">{folder.name}</Text>}
          </Row>
          <LocationList label="Folders" options={folders} icon="folder"
            onPick={selected => browse(mode, { team, space, path: [...path, selected] })} />
          <LocationList label="Lists" options={current.lists} icon="file-text" selected={activeList?.id} onPick={choose} />
          {!folders.length && !current.lists.length && !read(lanes)[mode]?.busy && !read(lanes)[mode]?.error &&
            <EmptyState title="Nenhuma pasta ou lista disponível" />}
        </>
      )}
      {team && !space && !current.spaces.length && !read(lanes)[mode]?.busy && !read(lanes)[mode]?.error &&
        <EmptyState title="Nenhum Space disponível" />}
    </Stack>
  )
}
