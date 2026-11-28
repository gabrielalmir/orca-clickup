import { atom, plugin, read, set } from 'orca'
import { run } from './requests'
import { loadTeams, resetNavigation, teams } from './navigation'
import { closeTask } from './task-details'

export const account = atom<{ configured: boolean; secure: boolean } | null>(null)
export const editingAccount = atom(false)
export const tokenDraft = atom('')

export function init() {
  run('account', signal => plugin.request('account.get', undefined, { signal }), result => {
    set(account, result)
    if (result.configured) loadTeams()
  })
}

export function connect() {
  const token = read(tokenDraft)
  set(tokenDraft, '')
  run('account', signal => plugin.request('account.connect', { token }, { signal }), result => {
    closeTask()
    resetNavigation()
    set(teams, result)
    set(account, { configured: true, secure: true })
    set(editingAccount, false)
  })
}

export function disconnect() {
  run('account', signal => plugin.request('account.disconnect', undefined, { signal }), () => {
    closeTask()
    resetNavigation()
    set(account, { configured: false, secure: read(account)?.secure ?? false })
    set(editingAccount, false)
    set(tokenDraft, '')
  })
}
