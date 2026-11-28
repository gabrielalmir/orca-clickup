import { Button, Callout, Checkbox, CodeView, Collapsible, IconButton, Input, Row, Select, Stack, Text, Textarea, read, set } from 'orca'
import type { Action, TaskDetail, TaskRef } from '../../shared/protocol'
import { agentDraft, boundedPrompt, launchAgents, promptLimit, taskContext, terminalDraft } from '../../shared/context'
import Feedback from './Feedback'
import { comments } from '../state/task-details'
import { lanes } from '../state/requests'
import * as actions from '../state/actions'

function contextDraft(task: TaskDetail) {
  const draft = taskContext(task, read(actions.includeFields), read(actions.includeComments) ? read(comments) : [])
  return boundedPrompt(read(actions.actionMode) === 'paste' ? terminalDraft(draft) : agentDraft(draft))
}

function chooseMode(mode: string, task: TaskDetail) {
  if (mode !== 'launch' && mode !== 'paste') return
  set(actions.actionMode, mode)
  set(actions.promptDraft, contextDraft(task))
  actions.pickDestination(read(actions.destinationId))
}

export default function DevelopmentActions({ task, taskRef }: { task: TaskDetail; taskRef: TaskRef }) {
  const execute = (action: Action) => actions.execute(taskRef, action)
  const refresh = () => actions.loadDestinations(taskRef)
  const data = read(actions.destinations)
  const busy = read(lanes).action?.busy
  if (!data) return <Feedback lane="destinations" label="Carregar destinos do Orca" retry={refresh} />
  const project = data.projects.find(candidate => actions.projectId(candidate) === read(actions.projectKey))
  const link = project && data.links.find(record => actions.projectId(record.project) === actions.projectId(project))
  const worktrees = project ? data.recovery.filter(item => item.projectId === project.id &&
    (item.hostId ?? 'local') === (project.hostId ?? 'local')) : []
  const linkedWorktree = worktrees.find(item => item.workspaceId === link?.workspaceId)
  const availableId = new Set(data.recovery.map(item => item.workspaceId))
  const destinations = [
    ...(data.current ? [{ value: data.current.workspaceId, label: data.current.name + ' · atual' }] : []),
    ...data.links.flatMap(record => record.workspaceId && record.workspaceId !== data.current?.workspaceId && availableId.has(record.workspaceId)
      ? [{ value: record.workspaceId, label: record.name }] : [])
  ]
  const workspaceId = read(actions.destinationId)
  const mode = read(actions.actionMode)
  const prompt = read(actions.promptDraft)
  const prepared = mode === 'paste' ? terminalDraft(prompt) : agentDraft(prompt)
  const terminalId = read(actions.terminalId)
  const agent = read(actions.agent)

  return (
    <Stack gap="sm">
      <Feedback lane="destinations" label="Carregar destinos do Orca" retry={refresh} />
      <Feedback lane="action" label="Executar ação no Orca" />
      {read(actions.actionNotice) && <Text tone="success">{read(actions.actionNotice)}</Text>}
      <Collapsible title="Worktree" defaultOpen>
        <Stack gap="xs">
          {data.projects.length ? <Select label="Projeto Git" value={read(actions.projectKey)} disabled={busy}
            placeholder="Selecione um projeto" options={data.projects.slice(0, 500).map(candidate => ({
              value: actions.projectId(candidate), label: candidate.name + ' · ' + (candidate.hostId ?? 'local') + ' · ' + candidate.path
            }))} onChange={value => { set(actions.projectKey, value); set(actions.recoveryId, '') }} />
            : <Text muted>Adicione um projeto Git ao Orca para criar uma worktree.</Text>}
          {project && (!link
            ? <>
              <Input label="Branch base" placeholder="Padrão do projeto" maxLength={240}
                value={read(actions.baseBranch)} disabled={busy} onChange={value => set(actions.baseBranch, value)} />
              <Button icon="branch" size="sm" disabled={busy}
                onPress={() => execute({ kind: 'create', project, baseBranch: read(actions.baseBranch) })}>Criar worktree</Button>
            </>
            : linkedWorktree
              ? <Button size="sm" variant="outline" disabled={busy}
                onPress={() => execute({ kind: 'open', workspaceId: linkedWorktree.workspaceId })}>Abrir {linkedWorktree.name}</Button>
              : <>
                <Callout tone="warning" title="Associação pendente ou indisponível">
                  <Text>Worktree esperada · {link.name}</Text>
                </Callout>
                {!link.workspaceId && worktrees.length > 0 && <>
                  <Select label="Worktree existente" placeholder="Selecione a worktree criada" value={read(actions.recoveryId)}
                    options={worktrees.slice(0, 500).map(item => ({ value: item.workspaceId, label: item.name }))}
                    onChange={value => set(actions.recoveryId, value)} />
                  <Button size="sm" variant="outline" disabled={busy || !read(actions.recoveryId)}
                    onPress={() => execute({ kind: 'recover', project, workspaceId: read(actions.recoveryId) })}>Vincular worktree</Button>
                </>}
                <Button size="sm" variant="ghost" disabled={busy}
                  onPress={() => execute({ kind: 'reset', project })}>Remover associação indisponível</Button>
              </>)}
        </Stack>
      </Collapsible>
      {data.sessions.length > 0 && <Collapsible title="Sessões vinculadas">
        <Stack gap="xs">
          {data.sessions.slice(0, 25).map(session => (
            <Button key={session.terminalId} size="sm" variant="ghost" disabled={busy}
              onPress={() => execute({ kind: 'focus', terminalId: session.terminalId })}>
              Abrir {launchAgents.find(option => option.value === session.agent)?.label ?? session.agent} · {session.terminalId.slice(-8)}
            </Button>
          ))}
        </Stack>
      </Collapsible>}
      <Collapsible title="Agente" defaultOpen>
        <Stack gap="xs">
          {destinations.length ? <>
            <Select label="Workspace de destino" placeholder="Selecione um workspace" value={workspaceId}
              options={destinations.slice(0, 500)} disabled={busy} onChange={actions.pickDestination} />
            <Select label="Ação" value={mode} disabled={busy} options={[
              { value: 'launch', label: 'Iniciar sessão' }, { value: 'paste', label: 'Inserir em agente aberto' }
            ]} onChange={value => chooseMode(value, task)} />
            {mode === 'launch' ? <Select label="Agente CLI" placeholder="Selecione um agente instalado" value={agent}
              options={launchAgents} disabled={busy} onChange={value => set(actions.agent, value)} /> : <>
              <Feedback lane="targets" label="Carregar agentes abertos" retry={actions.loadTargets} />
              <Row gap="xs" align="end" wrap>
                {read(actions.targets).length > 0 && <Select label="Agente aberto" placeholder="Selecione um agente" value={terminalId} disabled={busy}
                  options={read(actions.targets).slice(0, 500).map(target => ({ value: target.id, label: target.name }))}
                  onChange={value => set(actions.terminalId, value)} />}
                <IconButton icon="refresh" label="Atualizar agentes abertos" disabled={busy || !workspaceId} onPress={actions.loadTargets} />
              </Row>
              {workspaceId && !read(lanes).targets?.busy && !read(actions.targets).length &&
                <Text muted>Sem agentes CLI disponíveis para receber contexto neste workspace.</Text>}
            </>}
            <Checkbox label="Incluir campos personalizados" checked={read(actions.includeFields)} disabled={!task.fields.length || busy}
              onChange={value => { set(actions.includeFields, value); set(actions.promptDraft, contextDraft(task)) }} />
            <Checkbox label="Incluir comentários carregados" checked={read(actions.includeComments)} disabled={!read(comments).length || busy}
              onChange={value => { set(actions.includeComments, value); set(actions.promptDraft, contextDraft(task)) }} />
            <Button size="sm" variant="ghost" disabled={busy} onPress={() => set(actions.promptDraft, contextDraft(task))}>Gerar contexto da tarefa</Button>
            <Textarea label="Contexto para revisão" rows={8} maxLength={promptLimit}
              value={prompt} disabled={busy} onChange={value => set(actions.promptDraft, value)} />
            {prompt !== prepared && <CodeView code={prepared} label="Texto que será enviado" wrap />}
            <Button disabled={busy || !destinations.some(item => item.value === workspaceId) ||
                !prepared.trim() || prepared.length > promptLimit || !(mode === 'launch' ? agent : terminalId)}
              onPress={() => execute(mode === 'launch'
                ? { kind: 'launch', workspaceId, agent, prompt: prepared }
                : { kind: 'paste', workspaceId, terminalId, prompt: prepared })}>
              {mode === 'launch' ? 'Iniciar sessão com contexto' : 'Inserir no terminal'}
            </Button>
          </> : <Text muted>Abra um workspace no Orca ou crie uma worktree vinculada para iniciar uma sessão.</Text>}
        </Stack>
      </Collapsible>
    </Stack>
  )
}
