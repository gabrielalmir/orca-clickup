import type { OrcaWorkerApi } from 'orca/worker'
import type { AccountState, Profile } from '../shared/protocol'
import { ClickUpClient } from '../clickup/ClickUpClient'

const catalogKey = 'clickup.profiles'
const legacyKey = 'clickup.personal-token'
const legacyId = 'legacy'
const profileLimit = 500 // Maximum number of options in an Orca Select.

type Catalog = Omit<AccountState, 'secure'>

function tokenKey(profileId: string): string {
  return profileId === legacyId ? legacyKey : legacyKey + '.' + profileId
}

function profileName(name: string): string {
  const trimmed = name.trim()
  if (!trimmed || trimmed.length > 80) throw new Error('Informe um nome de perfil de até 80 caracteres.')
  return trimmed
}

export function registerProfiles(orca: OrcaWorkerApi) {
  const clients = new Map<string, ClickUpClient>()
  let tail: Promise<unknown> = Promise.resolve()

  function serialized<T>(operation: () => Promise<T>): Promise<T> {
    const result = tail.then(operation)
    tail = result.catch(() => undefined)
    return result
  }

  const secure = async () => (await orca.host.call('secrets.protection')).status === 'os-keyring'

  async function catalog(): Promise<Catalog> {
    const value = await orca.storage.get(catalogKey)
    if (value === null) {
      const migrated: Catalog = await orca.secrets.get(legacyKey)
        ? { profiles: [{ id: legacyId, name: 'ClickUp' }], activeId: legacyId }
        : { profiles: [], activeId: null }
      if (migrated.profiles.length) await orca.storage.set(catalogKey, migrated)
      return migrated
    }
    if (typeof value !== 'object' || Array.isArray(value) || !Array.isArray(value.profiles)) {
      throw new Error('O catálogo de perfis ClickUp está ilegível.')
    }
    const profiles = value.profiles.map((profile): Profile => {
      if (!profile || typeof profile !== 'object' || Array.isArray(profile) ||
          typeof profile.id !== 'string' || typeof profile.name !== 'string') {
        throw new Error('O catálogo contém um perfil ClickUp inválido.')
      }
      return { id: profile.id, name: profile.name }
    })
    return { profiles, activeId: profiles.find(profile => profile.id === value.activeId)?.id ?? profiles[0]?.id ?? null }
  }

  function requireProfile(current: Catalog, profileId: string): Profile {
    const profile = current.profiles.find(candidate => candidate.id === profileId)
    if (!profile) throw new Error('Este perfil ClickUp não está disponível.')
    return profile
  }

  async function getSecureCatalog(): Promise<Catalog> {
    if (!(await secure())) throw new Error('Ative o cofre de credenciais do sistema operacional e reabra o Orca.')
    return catalog()
  }

  async function validateToken(token: string, signal: AbortSignal) {
    const value = typeof token === 'string' ? token.trim() : ''
    if (!/^pk_[A-Za-z0-9_-]{1,512}$/.test(value)) {
      throw new Error('Informe um token pessoal do ClickUp que começa com pk_.')
    }
    const client = new ClickUpClient(value)
    const teams = await client.validate(signal)
    signal.throwIfAborted()
    return { value, client, teams }
  }

  async function save(current: Catalog): Promise<AccountState> {
    await orca.storage.set(catalogKey, current)
    return { ...current, secure: true }
  }

  orca.panels.handle('account.get', () => serialized(async () => {
    if (!(await secure())) return { secure: false, profiles: [], activeId: null }
    return { ...await catalog(), secure: true }
  }))

  orca.panels.handle('account.add', ({ name, token }, { signal }) => serialized(async () => {
    const current = await getSecureCatalog()
    if (current.profiles.length >= profileLimit) throw new Error('O limite de perfis foi atingido. Remova um perfil antes de adicionar outro.')
    const profile = { id: crypto.randomUUID(), name: profileName(name) }
    const { value, client, teams } = await validateToken(token, signal)
    const key = tokenKey(profile.id)
    await orca.secrets.set(key, value)
    try {
      const account = await save({ profiles: [...current.profiles, profile], activeId: profile.id })
      clients.set(profile.id, client)
      return { account, teams }
    } catch (error) {
      await orca.secrets.delete(key)
      throw error
    }
  }))

  orca.panels.handle('account.select', ({ profileId }, { signal }) => serialized(async () => {
    const current = await getSecureCatalog()
    requireProfile(current, profileId)
    signal.throwIfAborted()
    return save({ ...current, activeId: profileId })
  }))

  orca.panels.handle('account.rename', ({ profileId, name }, { signal }) => serialized(async () => {
    const current = await getSecureCatalog()
    requireProfile(current, profileId)
    const renamed = profileName(name)
    signal.throwIfAborted()
    return save({ ...current, profiles: current.profiles.map(profile =>
      profile.id === profileId ? { ...profile, name: renamed } : profile) })
  }))

  orca.panels.handle('account.replace', ({ profileId, token }, { signal }) => serialized(async () => {
    const current = await getSecureCatalog()
    requireProfile(current, profileId)
    const { value, client, teams } = await validateToken(token, signal)
    await orca.secrets.set(tokenKey(profileId), value)
    clients.set(profileId, client)
    return teams
  }))

  orca.panels.handle('account.remove', ({ profileId }, { signal }) => serialized(async () => {
    const current = await getSecureCatalog()
    requireProfile(current, profileId)
    const profiles = current.profiles.filter(profile => profile.id !== profileId)
    const activeId = current.activeId === profileId ? profiles[0]?.id ?? null : current.activeId
    const key = tokenKey(profileId)
    const token = await orca.secrets.get(key)
    signal.throwIfAborted()
    await orca.secrets.delete(key)
    clients.delete(profileId)
    try {
      return await save({ profiles, activeId })
    } catch (error) {
      if (token) await orca.secrets.set(key, token)
      throw error
    }
  }))

  return (profileId: string, signal: AbortSignal) => serialized(async () => {
    signal.throwIfAborted()
    requireProfile(await getSecureCatalog(), profileId)
    const existing = clients.get(profileId)
    if (existing) return existing
    const token = await orca.secrets.get(tokenKey(profileId))
    if (!token) throw new Error('O perfil está sem credencial. Substitua o token.')
    const client = new ClickUpClient(token)
    clients.set(profileId, client)
    return client
  })
}
