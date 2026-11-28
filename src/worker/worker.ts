import type { OrcaWorkerApi } from 'orca/worker'
import { registerOrca } from './orca-actions'
import { registerProfiles } from './profiles'

export default function activate(orca: OrcaWorkerApi): void {
  const authorized = registerProfiles(orca)

  orca.panels.handle('clickup.teams', async ({ profileId }, { signal }) => (await authorized(profileId, signal)).teams(signal))
  orca.panels.handle('clickup.spaces', async ({ profileId, teamId }, { signal }) => (await authorized(profileId, signal)).spaces(teamId, signal))
  orca.panels.handle('clickup.space', async ({ profileId, spaceId }, { signal }) => (await authorized(profileId, signal)).space(spaceId, signal))
  orca.panels.handle('clickup.lists', async ({ profileId, folderId }, { signal }) => (await authorized(profileId, signal)).lists(folderId, signal))
  orca.panels.handle('clickup.tasks', async ({ profileId, listId, page }, { signal }) => (await authorized(profileId, signal)).tasks(listId, page, signal))
  orca.panels.handle('clickup.membership', async ({ profileId, listId, page }, { signal }) => (await authorized(profileId, signal)).membership(listId, page, signal))
  orca.panels.handle('clickup.detail', async ({ profileId, taskId }, { signal }) => (await authorized(profileId, signal)).detail(taskId, signal))
  orca.panels.handle('clickup.comments', async ({ profileId, taskId, cursor }, { signal }) => (await authorized(profileId, signal)).comments(taskId, cursor, signal))
  orca.panels.handle('clickup.status', async ({ profileId, taskId, status }, { signal }) => (await authorized(profileId, signal)).updateStatus(taskId, status, signal))

  registerOrca(orca)
}
