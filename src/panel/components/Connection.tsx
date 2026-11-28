import { Button, Callout, Heading, IconButton, Input, Row, Stack, Text, read, set } from 'orca'
import Feedback from './Feedback'
import * as connection from '../state/connection'
import { lanes } from '../state/requests'

export default function Connection() {
  const settings = read(connection.account)
  const editing = read(connection.editingAccount)
  const busy = read(lanes).account?.busy
  return (
    <Stack gap="sm">
      <Row justify="between" align="center">
        <Heading level={2}>ClickUp</Heading>
        {settings?.configured && !editing && <IconButton icon="settings" label="Gerenciar conexão"
          onPress={() => set(connection.editingAccount, true)} />}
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
      {settings?.secure && (!settings.configured || editing) && (
        <Stack gap="sm">
          <Input label="Token pessoal do ClickUp" placeholder="pk_…" type="password" value={read(connection.tokenDraft)}
            maxLength={515} disabled={busy} onChange={value => set(connection.tokenDraft, value)} />
          <Row gap="xs" wrap>
            <Button disabled={busy || !read(connection.tokenDraft).trim()} onPress={connection.connect}>
              {settings.configured ? 'Substituir token' : 'Conectar'}
            </Button>
            {settings.configured && <>
              <Button variant="outline" tone="danger" disabled={busy} onPress={connection.disconnect}>Desconectar</Button>
              <Button variant="ghost" disabled={busy} onPress={() => {
                set(connection.tokenDraft, '')
                set(connection.editingAccount, false)
              }}>Cancelar</Button>
            </>}
          </Row>
        </Stack>
      )}
    </Stack>
  )
}
