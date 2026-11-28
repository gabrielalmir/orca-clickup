import type { OrcaWorkerApi } from 'orca/worker'
import { ClickUpClient } from '../clickup/ClickUpClient'
import { registerOrca } from './orca-actions'

const tokenKey = 'clickup.personal-token'

export default function activate(orca: OrcaWorkerApi): void {
  let client: ClickUpClient | null = null
  let accountChanging = false

  async function withAccountChange<T>(operation: () => Promise<T>): Promise<T> {
    if (accountChanging) throw new Error('Aguarde a alteração da conexão atual.')
    accountChanging = true
    try {
      return await operation()
    } finally {
      accountChanging = false
    }
  }

  async function authorized(): Promise<ClickUpClient> {
    if (accountChanging) throw new Error('Aguarde a alteração da conexão atual.')
    if (client) return client
    const token = await orca.secrets.get(tokenKey)
    if (!token || accountChanging) throw new Error('Conecte o ClickUp para continuar.')
    client ??= new ClickUpClient(token)
    return client
  }

  const secure = async () => (await orca.host.call('secrets.protection')).status === 'os-keyring'
  orca.panels.handle('account.get', async () => {
    const available = await secure()
    return { secure: available, configured: available && Boolean(await orca.secrets.get(tokenKey)) }
  })
  orca.panels.handle('account.connect', ({ token }, { signal }) => withAccountChange(async () => {
    if (!(await secure())) throw new Error('Ative o cofre de credenciais do sistema operacional e reabra o Orca.')
    const value = typeof token === 'string' ? token.trim() : ''
    if (!/^pk_[A-Za-z0-9_-]{1,512}$/.test(value)) throw new Error('Informe um token pessoal do ClickUp que começa com pk_.')
    const candidate = new ClickUpClient(value)
    const teams = await candidate.validate(signal)
    signal.throwIfAborted()
    await orca.secrets.set(tokenKey, value)
    client = candidate
    return teams
  }))
  orca.panels.handle('account.disconnect', () => withAccountChange(async () => {
    await orca.secrets.delete(tokenKey)
    client = null
    return null
  }))

  orca.panels.handle('clickup.teams', async (_, { signal }) => (await authorized()).teams(signal))
  orca.panels.handle('clickup.spaces', async ({ teamId }, { signal }) => (await authorized()).spaces(teamId, signal))
  orca.panels.handle('clickup.space', async ({ spaceId }, { signal }) => (await authorized()).space(spaceId, signal))
  orca.panels.handle('clickup.lists', async ({ folderId }, { signal }) => (await authorized()).lists(folderId, signal))
  orca.panels.handle('clickup.tasks', async ({ listId, page }, { signal }) => (await authorized()).tasks(listId, page, signal))
  orca.panels.handle('clickup.membership', async ({ listId, page }, { signal }) => (await authorized()).membership(listId, page, signal))
  orca.panels.handle('clickup.detail', async ({ taskId }, { signal }) => (await authorized()).detail(taskId, signal))
  orca.panels.handle('clickup.comments', async ({ taskId, cursor }, { signal }) => (await authorized()).comments(taskId, cursor, signal))
  orca.panels.handle('clickup.status', async ({ taskId, status }, { signal }) => (await authorized()).updateStatus(taskId, status, signal))

  registerOrca(orca)
}
