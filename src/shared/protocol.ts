export type Profile = { id: string; name: string }
export type AccountState = { profiles: Profile[]; activeId: string | null; secure: boolean }
type ProfileRef = { profileId: string }
export type Location = { id: string; name: string }
export type Folder = Location & { parentId: string | null }
export type Status = { name: string; color: string }
export type TaskRef = { teamId: string; taskId: string }
export type Task = Location & {
  customId: string
  parent: string | null
  status: Status | null
  priority: string
  assignees: Location[]
}
export type TaskDetail = Task & {
  url: string
  description: string
  listId: string | null
  statuses: Status[] | null
  subtasks: Location[]
  fields: { id: string; name: string; value: string }[]
}
export type Cursor = { date: string; id: string }
export type Comment = { id: string; date: string; author: string; text: string }
export type Project = Location & { hostId: string | null; path: string }
export type Destination = { workspaceId: string; name: string }
export type Target = Location & { workspaceId: string; agent: string }
export type Link = { workspaceId: string | null; name: string }
export type TaskPage = { tasks: Task[]; next: number | null }
export type Action =
  | { kind: 'create'; project: Project; baseBranch: string }
  | { kind: 'recover'; project: Project; workspaceId: string }
  | { kind: 'reset'; project: Project }
  | { kind: 'open'; workspaceId: string }
  | { kind: 'focus'; terminalId: string }
  | { kind: 'launch'; workspaceId: string; agent: string; prompt: string }
  | { kind: 'paste'; workspaceId: string; terminalId: string; prompt: string }

declare module 'orca' {
  interface PluginRequests {
    'account.get': { output: AccountState }
    'account.add': { input: { name: string; token: string }; output: { account: AccountState; teams: Location[] } }
    'account.select': { input: ProfileRef; output: AccountState }
    'account.rename': { input: ProfileRef & { name: string }; output: AccountState }
    'account.replace': { input: ProfileRef & { token: string }; output: Location[] }
    'account.remove': { input: ProfileRef; output: AccountState }
    'clickup.teams': { input: ProfileRef; output: Location[] }
    'clickup.spaces': { input: ProfileRef & { teamId: string }; output: Location[] }
    'clickup.space': { input: ProfileRef & { spaceId: string }; output: { folders: Folder[]; lists: Location[] } }
    'clickup.lists': { input: ProfileRef & { folderId: string }; output: Location[] }
    'clickup.tasks': { input: ProfileRef & { listId: string; page: number }; output: TaskPage }
    'clickup.membership': { input: ProfileRef & { listId: string; page: number }; output: { ids: string[]; next: number | null } }
    'clickup.detail': { input: ProfileRef & TaskRef; output: TaskDetail }
    'clickup.comments': { input: ProfileRef & TaskRef & { cursor: Cursor | null }; output: { comments: Comment[]; next: Cursor | null } }
    'clickup.status': { input: ProfileRef & TaskRef & { status: string }; output: Status }
    'orca.destinations': { input: TaskRef; output: {
      projects: Project[]
      current: Destination | null
      links: (Link & { project: Project })[]
      sessions: { terminalId: string; workspaceId: string; agent: string }[]
      recovery: (Destination & { projectId: string; hostId: string | null })[]
    } }
    'orca.targets': { input: { workspaceId: string }; output: Target[] }
    'orca.action': { input: TaskRef & { action: Action }; output: { workspaceId: string | null; terminalId: string | null } }
  }
}
