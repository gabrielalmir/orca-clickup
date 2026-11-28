import { Button, Callout, Heading, IconButton, Input, Row, Select, Stack, Text, read, set } from 'orca'
import Feedback from './Feedback'
import * as connection from '../state/connection'
import { lanes } from '../state/requests'

export default function Connection() {
  const settings = read(connection.account)
  const editing = read(connection.editingAccount)
  const busy = read(lanes).account?.busy
  const selected = settings?.profiles.find(profile => profile.id === settings.activeId)
  const adding = editing === 'add' || !selected
  const name = read(connection.nameDraft)
  const token = read(connection.tokenDraft)

  return (
    <Stack gap="sm">
      <Row justify="between" align="center">
        <Heading level={2}>ClickUp</Heading>
        {selected && !editing && <IconButton icon="settings" label="Gerenciar perfil" disabled={busy}
          onPress={() => connection.edit('manage')} />}
      </Row>
      <Feedback lane="account" label={busy ? 'Verificando conexão' : 'Conexão ClickUp'} retry={!settings ? connection.init : undefined} />
      {settings && !settings.secure && (
        <Callout tone="warning" title="Cofre do sistema indisponível">
          <Stack gap="sm">
            <Text>Ative o armazenamento seguro de credenciais do sistema e reabra o Orca.</Text>
            <Button variant="outline" onPress={connection.init}>Verificar cofre</Button>
          </Stack>
        </Callout>
      )}
      {settings?.secure && selected && !editing && (
        <Stack gap="xs">
          <Select label="Perfil ClickUp" value={selected.id} disabled={busy}
            options={settings.profiles.map(profile => ({ value: profile.id, label: profile.name }))}
            onChange={connection.select} />
          <Button size="sm" variant="ghost" icon="add" disabled={busy} onPress={() => connection.edit('add')}>Adicionar perfil</Button>
        </Stack>
      )}
      {settings?.secure && (adding || editing === 'manage') && (
        <Stack gap="sm">
          <Input label="Nome do perfil" placeholder="Ex.: Trabalho" value={name} maxLength={80} disabled={busy}
            onChange={value => set(connection.nameDraft, value)} />
          {editing === 'manage' && (
            <Button size="sm" variant="outline" disabled={busy || !name.trim() || name.trim() === selected?.name}
              onPress={connection.rename}>Salvar nome</Button>
          )}
          <Input label="Token pessoal do ClickUp" placeholder="pk_…" type="password" value={token}
            maxLength={515} disabled={busy} onChange={value => set(connection.tokenDraft, value)} />
          <Row gap="xs" wrap>
            {adding
              ? <Button disabled={busy || !name.trim() || !token.trim()} onPress={connection.add}>Adicionar perfil</Button>
              : <Button disabled={busy || !token.trim()} onPress={connection.replace}>Substituir token</Button>}
            {editing === 'manage' && <Button variant="ghost" tone="danger" disabled={busy}
              onPress={() => connection.edit('remove')}>Remover perfil</Button>}
            {selected && <Button variant="ghost" disabled={busy} onPress={() => connection.edit(null)}>Cancelar</Button>}
          </Row>
        </Stack>
      )}
      {editing === 'remove' && selected && (
        <Callout tone="warning" title={'Remover perfil ' + selected.name + '?'}>
          <Stack gap="xs">
            <Text>O token será apagado do cofre do Orca.</Text>
            <Row gap="xs" wrap>
              <Button tone="danger" disabled={busy} onPress={connection.remove}>Confirmar remoção</Button>
              <Button variant="ghost" disabled={busy} onPress={() => connection.edit('manage')}>Voltar</Button>
            </Row>
          </Stack>
        </Callout>
      )}
    </Stack>
  )
}
