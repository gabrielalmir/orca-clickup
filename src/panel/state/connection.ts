import { atom, plugin, read, set } from 'orca'
import type { AccountState, Location } from '../../shared/protocol'
import { cancel, lanes, run } from './requests'
import { activeProfile, loadTeams, resetNavigation, teams } from './navigation'
import { closeTask } from './task-details'

type Editor = 'add' | 'manage' | 'remove'

export const account = atom<AccountState | null>(null)
export const editingAccount = atom<Editor | null>(null)
export const nameDraft = atom('')
export const tokenDraft = atom('')

function apply(result: AccountState, loadedTeams?: Location[]) {
  closeTask()
  resetNavigation()
  set(account, result)
  set(activeProfile, result.activeId)
  set(editingAccount, null)
  set(nameDraft, '')
  set(tokenDraft, '')
  if (loadedTeams) set(teams, loadedTeams)
  else if (result.activeId) loadTeams()
}

export function init() {
  run('account', signal => plugin.request('account.get', undefined, { signal }), apply)
}

export function edit(editor: Editor | null) {
  cancel('account')
  const current = read(account)
  const selected = current?.profiles.find(profile => profile.id === current.activeId)
  set(nameDraft, editor === 'manage' ? selected?.name ?? '' : '')
  set(tokenDraft, '')
  set(editingAccount, editor)
}

export function select(profileId: string) {
  if (read(lanes).account?.busy || !profileId || profileId === read(activeProfile)) return
  run('account', signal => plugin.request('account.select', { profileId }, { signal }), apply)
}

export function add() {
  if (read(lanes).account?.busy) return
  const name = read(nameDraft)
  const token = read(tokenDraft)
  set(tokenDraft, '')
  run('account', signal => plugin.request('account.add', { name, token }, { signal }), result => {
    apply(result.account, result.teams)
  })
}

export function rename() {
  const current = read(account)
  const profileId = current?.activeId
  if (!profileId || read(lanes).account?.busy) return
  const name = read(nameDraft)
  run('account', signal => plugin.request('account.rename', { profileId, name }, { signal }), result => {
    set(account, { ...result, activeId: profileId })
    set(editingAccount, null)
    set(nameDraft, '')
    set(tokenDraft, '')
  })
}

export function replace() {
  const current = read(account)
  const profileId = current?.activeId
  if (!profileId || read(lanes).account?.busy) return
  const token = read(tokenDraft)
  set(tokenDraft, '')
  run('account', signal => plugin.request('account.replace', { profileId, token }, { signal }), loadedTeams => {
    apply(current, loadedTeams)
  })
}

export function remove() {
  const profileId = read(activeProfile)
  if (!profileId || read(lanes).account?.busy) return
  run('account', signal => plugin.request('account.remove', { profileId }, { signal }), apply)
}
