// GitHub and GitLab issues as to-dos, pure side: what a remote names, what an answer means and what it changes.
import { edgeOrder, readSize, TEXT_MAX, type Priority, type Size, type Status, type Todo } from './model'

/** Storage key of the connected repositories (`IssueSource[]`). */
export const SOURCES_KEY = 'issues.sources'
/** Storage key of one source's items; a repository's hundreds of issues never share a key with another's. */
export const itemsKey = (id: string): string => `issues.items.${id}`

export type Provider = 'github' | 'gitlab'
export const PROVIDER_NAME: Record<Provider, string> = { github: 'GitHub', gitlab: 'GitLab' }
/** The command-line tool each provider is reached through, with the sign-in the person already has. */
export const TOOL: Record<Provider, string> = { github: 'gh', gitlab: 'glab' }

export type Remote = { provider: Provider; host: string; path: string }

/** `at`: last good read; `open`: open issues then; `truncated`: more open issues than one read takes. */
export type IssueSource = Remote & { id: string; project: string; repo: string; at: number; error: string | null; open: number; truncated: boolean }

export type IssueState = 'open' | 'closed'
export type Issue = { number: number; title: string; body: string; state: IssueState; url: string; labels: string[]; assignees: string[]; updatedAt?: string }
/** A comment as shown in the details; `at` is when it was written. */
export type IssueComment = { id: number; author: string; at: number; body: string }

/** An issue as last read, on its to-do: what the to-do still holds unchanged follows the issue. `labels`: absent when read before they were kept. */
export type IssueItem = { number: number; state: IssueState; title: string; body: string; assignees: string[]; labels?: string[] }
/** `items`: by to-do id; `ignored`: numbers whose to-do the person deleted, never brought back. */
export type IssueItems = { items: Record<string, IssueItem>; ignored: number[] }

const HOST = /^[a-z0-9][a-z0-9.-]*(:\d+)?$/i
const PATH = /^[\w.-]+(\/[\w.-]+)+$/

/** A git remote's provider, host and repository; null when it names none. A login in the URL is never kept. */
export function parseRemote(url: string): Remote | null {
  const text = url.trim()
  const scp = /^(?:[\w.-]+@)?([\w.-]+):(?!\/\/)(.+)$/.exec(text)
  let host = ''
  let path = ''
  if (scp) [, host, path] = scp
  else {
    try {
      const u = new URL(text)
      if (!['https:', 'http:', 'ssh:', 'git:'].includes(u.protocol)) return null
      host = u.protocol === 'ssh:' ? u.hostname : u.host
      path = u.pathname
    } catch {
      return null
    }
  }
  path = path.replace(/^\/+|\/+$/g, '').replace(/\.git$/, '')
  host = host.toLowerCase()
  if (host === 'ssh.github.com') host = 'github.com'
  if (!HOST.test(host) || !PATH.test(path) || path.split('/').some((p) => p === '..' || p === '.')) return null
  if (/(^|\.)(bitbucket\.org|dev\.azure\.com|codeberg\.org|sr\.ht)$/.test(host)) return null
  // Any other host is asked as GitLab: that is where self-hosted names are free.
  const provider: Provider = host === 'github.com' || /^github\./.test(host) ? 'github' : 'gitlab'
  if (provider === 'github' && path.split('/').length !== 2) return null
  return { provider, host, path }
}

export const repoUrl = (r: Remote): string => `https://${r.host}/${r.path}`
export const issuesUrl = (r: Remote): string => `${repoUrl(r)}${r.provider === 'gitlab' ? '/-' : ''}/issues`

const isRecord = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v)
const text = (v: unknown): string => (typeof v === 'string' ? v : '')
const names = (v: unknown, key: string): string[] =>
  Array.isArray(v) ? v.flatMap((x) => (typeof x === 'string' ? [x] : isRecord(x) && typeof x[key] === 'string' ? [x[key]] : [])).filter(Boolean) : []

/** One issue of either API's answer; null for a pull request or a shape it does not know. */
export function parseIssue(provider: Provider, value: unknown): Issue | null {
  if (!isRecord(value) || value.pull_request) return null
  const number = provider === 'github' ? value.number : value.iid
  const url = text(provider === 'github' ? value.html_url : value.web_url)
  const title = text(value.title).replace(/\s+/g, ' ').trim().slice(0, 300)
  if (typeof number !== 'number' || !Number.isInteger(number) || !/^https?:\/\//.test(url) || !title) return null
  return {
    number,
    title,
    body: text(provider === 'github' ? value.body : value.description).replace(/\r\n/g, '\n').trim().slice(0, TEXT_MAX),
    state: value.state === 'closed' ? 'closed' : 'open',
    url,
    labels: names(value.labels, 'name'),
    assignees: names(value.assignees, provider === 'github' ? 'login' : 'username'),
    ...(Number.isNaN(Date.parse(text(value.updated_at))) ? {} : { updatedAt: text(value.updated_at) })
  }
}

/** The comments people wrote, oldest first; GitLab's own notes ("closed", "changed the title") are left out. */
export function parseComments(provider: Provider, value: unknown): IssueComment[] {
  if (!Array.isArray(value)) return []
  return value
    .flatMap((v: unknown): IssueComment[] => {
      if (!isRecord(v) || v.system === true || typeof v.id !== 'number') return []
      const by = provider === 'github' ? v.user : v.author
      const body = text(v.body).replace(/\r\n/g, '\n').trim().slice(0, TEXT_MAX)
      const at = Date.parse(text(v.created_at))
      if (!body || Number.isNaN(at)) return []
      return [{ id: v.id, author: (isRecord(by) && text(provider === 'github' ? by.login : by.username)) || 'someone', at, body }]
    })
    .sort((a, b) => a.at - b.at || a.id - b.id)
}

/** Words that only say something: GitLab would run a line such as `/close` as a command, so its slash is escaped, outside code. */
export function plainText(provider: Provider, words: string): string {
  if (provider === 'github') return words
  let fence = ''
  return words
    .split('\n')
    .map((line) => {
      const mark = /^ {0,3}(`{3,}|~{3,})/.exec(line)?.[1] ?? ''
      if (fence) {
        if (mark[0] === fence[0] && mark.length >= fence.length && line.trim() === mark) fence = ''
        return line
      }
      if (mark) fence = mark
      return line.replace(/^(\s*)\/(?=[a-z])/i, '$1\\/')
    })
    .join('\n')
}

/** The connected repositories a to-do could become an issue in: its project's, while it links no issue there. */
export const issueHomes = (todo: Pick<Todo, 'project' | 'links' | 'status'>, sources: readonly IssueSource[]): IssueSource[] =>
  todo.status === 'done' || !todo.project
    ? []
    : sources.filter((s) => s.project.toLowerCase() === todo.project!.toLowerCase() && !todo.links.some((l) => l.toLowerCase().startsWith(`${issuesUrl(s)}/`.toLowerCase())))

const PRIORITY_LABEL = /^(?:priority|prio|p)?[\s:/_-]*(critical|urgent|highest|high|medium|med|low|lowest)(?:[\s:/_-]*(?:priority|prio))?$/i
const SIZE_LABEL = /^(?:t-?shirt[\s_-]*)?size[\s:/_-]+(.+)$/i
const STATUS_LABEL = /^(?:status|state|workflow)?[\s:/_-]*(backlog|to[\s_-]?do|ready|doing|in[\s_-]?progress|wip|(?:in[\s_-]?)?review)$/i

/** What an issue's labels mean here: a priority, a size, a column, and the rest as labels. */
export function readLabels(labels: readonly string[]): { priority: Priority | null; size?: Size; status: Status; tags: string[] } {
  let priority: Priority | null = null
  let size: Size | null = null
  let status: Status = 'ready'
  const tags: string[] = []
  for (const label of labels) {
    const level = PRIORITY_LABEL.exec(label.trim())?.[1].toLowerCase()
    if (level) {
      priority = level.startsWith('low') ? 'low' : level.startsWith('med') ? 'med' : 'high'
      continue
    }
    const sized = readSize(SIZE_LABEL.exec(label.trim())?.[1] ?? '')
    if (sized) {
      size = sized
      continue
    }
    const column = STATUS_LABEL.exec(label.trim())?.[1].toLowerCase()
    if (column) {
      status = column === 'backlog' ? 'backlog' : column.endsWith('review') ? 'review' : /^(doing|in|wip)/.test(column) ? 'doing' : 'ready'
      continue
    }
    const tag = label.toLowerCase().replace(/[^\p{L}\p{N}_-]+/gu, '-').replace(/^-+|-+$/g, '').slice(0, 40)
    if (tag && !tags.includes(tag)) tags.push(tag)
  }
  return { priority, ...(size ? { size } : {}), status, tags }
}

const hash = (value: string): string => {
  let h = 0x811c9dc5
  for (let i = 0; i < value.length; i++) h = Math.imul(h ^ value.charCodeAt(i), 0x01000193) >>> 0
  return h.toString(36)
}
const same = (a: readonly string[], b: readonly string[]): boolean => a.length === b.length && a.every((x) => b.includes(x))

export const itemOf = (issue: Issue): IssueItem => ({
  number: issue.number,
  state: issue.state,
  title: hash(issue.title),
  body: hash(issue.body),
  assignees: issue.assignees,
  labels: issue.labels
})

/** What changed labels bring: a priority, a size or a label still as the issue left it follows; a new column always does, as closing does. */
function labelPatch(todo: Todo, before: readonly string[], now: readonly string[]): Partial<Todo> {
  if (same(before, now)) return {}
  const [was, is] = [readLabels(before), readLabels(now)]
  const patch: Partial<Todo> = {}
  if (is.priority !== was.priority && todo.priority === was.priority) patch.priority = is.priority
  if (is.size !== was.size && todo.size === was.size) patch.size = is.size
  const tags = [...todo.tags.filter((t) => !was.tags.includes(t) || is.tags.includes(t)), ...is.tags.filter((t) => !was.tags.includes(t) && !todo.tags.includes(t))]
  if (!same(tags, todo.tags)) patch.tags = tags
  if (is.status !== was.status && todo.status !== 'done' && todo.status !== is.status) patch.status = is.status
  return patch
}

export type SyncResult = { todos: Todo[]; items: IssueItems; added: number; updated: number; done: number }

/**
 * Brings what was read into the to-dos of `project`. New open issues become to-dos; a title, description or person
 * changed on the issue follows only while the to-do still holds what the issue last said; see `labelPatch` for labels; a closed issue ticks its
 * to-do, a reopened one makes it ready again. A to-do deleted here stays deleted. Nothing here changes an issue.
 */
export function applyIssues(todos: readonly Todo[], project: string, known: IssueItems, issues: readonly Issue[], now: number, newId: (issue: Issue) => string): SyncResult {
  const byId = new Map(todos.map((t) => [t.id, t]))
  const items: Record<string, IssueItem> = {}
  const ignored = new Set(known.ignored)
  const byNumber = new Map<number, string>()
  for (const [id, item] of Object.entries(known.items)) {
    if (!byId.has(id)) ignored.add(item.number)
    else {
      items[id] = item
      byNumber.set(item.number, id)
    }
  }
  let next = [...todos]
  const put = (todo: Todo): void => {
    next = next.map((t) => (t.id === todo.id ? todo : t))
  }
  const result = { added: 0, updated: 0, done: 0 }
  const inProject = (t: Todo): boolean => t.project === null || t.project.toLowerCase() === project.toLowerCase()
  for (const issue of issues) {
    let id = byNumber.get(issue.number)
    // A to-do that already links the issue is that issue's, not a second one.
    if (!id) {
      id = next.find((t) => !items[t.id] && inProject(t) && t.links.includes(issue.url))?.id
      if (id) {
        ignored.delete(issue.number)
        // Its own words stay: only later changes on the issue follow.
        items[id] = itemOf(issue)
      }
    }
    if (!id) {
      if (issue.state === 'closed' || ignored.has(issue.number)) continue
      const { priority, size, status, tags } = readLabels(issue.labels)
      const wanted = newId(issue)
      let fresh = wanted
      for (let i = 2; next.some((t) => t.id === fresh); i++) fresh = `${wanted}-${i}`
      const todo: Todo = {
        id: fresh,
        ref: '',
        title: issue.title,
        status,
        priority,
        ...(size ? { size } : {}),
        tags,
        description: issue.body,
        notes: '',
        links: [issue.url],
        sessions: [],
        assignees: issue.assignees,
        project,
        parentId: null,
        order: edgeOrder(next, status, 'last'),
        createdAt: now,
        updatedAt: now,
        doneAt: null
      }
      next.push(todo)
      items[todo.id] = itemOf(issue)
      result.added++
      continue
    }
    const todo = next.find((t) => t.id === id)!
    const before = items[id]
    const patch: Partial<Todo> = {}
    if (hash(issue.title) !== before.title && hash(todo.title) === before.title) patch.title = issue.title
    if (hash(issue.body) !== before.body && hash(todo.description) === before.body) patch.description = issue.body
    if (!same(issue.assignees, before.assignees) && same(todo.assignees ?? [], before.assignees)) patch.assignees = issue.assignees
    if (before.labels) Object.assign(patch, labelPatch(todo, before.labels, issue.labels))
    if (patch.status) patch.order = edgeOrder(next, patch.status, 'first', id)
    if (issue.state === 'closed' && before.state === 'open' && todo.status !== 'done') {
      Object.assign(patch, { status: 'done', doneAt: now, order: edgeOrder(next, 'done', 'first', id) })
      result.done++
    } else if (issue.state === 'open' && before.state === 'closed' && todo.status === 'done') {
      Object.assign(patch, { status: 'ready', doneAt: null, order: edgeOrder(next, 'ready', 'first', id) })
    }
    if (Object.keys(patch).length) {
      put({ ...todo, ...patch, updatedAt: now })
      result.updated++
    }
    items[id] = itemOf(issue)
  }
  return { todos: next, items: { items, ignored: [...ignored].sort((a, b) => a - b) }, ...result }
}

/** Issues last seen open that this read of the open ones left out: closed, moved or deleted meanwhile. */
export const missingOpen = (known: IssueItems, open: readonly Issue[]): number[] => {
  const seen = new Set(open.map((i) => i.number))
  return Object.values(known.items).flatMap((i) => (i.state === 'open' && !seen.has(i.number) ? [i.number] : []))
}

export function parseSources(value: unknown): IssueSource[] {
  if (!Array.isArray(value)) return []
  return value.flatMap((v: unknown): IssueSource[] => {
    if (!isRecord(v) || (v.provider !== 'github' && v.provider !== 'gitlab')) return []
    const { id, project, repo, host, path } = v
    if (typeof id !== 'string' || !id || typeof project !== 'string' || !project || typeof repo !== 'string') return []
    if (typeof host !== 'string' || !HOST.test(host) || typeof path !== 'string' || !PATH.test(path)) return []
    const num = (n: unknown): number => (typeof n === 'number' && Number.isFinite(n) ? n : 0)
    return [{ id, project, repo, provider: v.provider, host, path, at: num(v.at), error: typeof v.error === 'string' ? v.error : null, open: num(v.open), truncated: v.truncated === true }]
  })
}

export function parseItems(value: unknown): IssueItems {
  const r = isRecord(value) ? value : {}
  const items: Record<string, IssueItem> = {}
  for (const [id, v] of Object.entries(isRecord(r.items) ? r.items : {})) {
    if (!isRecord(v) || typeof v.number !== 'number') continue
    items[id] = { number: v.number, state: v.state === 'closed' ? 'closed' : 'open', title: text(v.title), body: text(v.body), assignees: names(v.assignees, ''), ...(Array.isArray(v.labels) ? { labels: names(v.labels, '') } : {}) }
  }
  return { items, ignored: Array.isArray(r.ignored) ? r.ignored.filter((n): n is number => typeof n === 'number') : [] }
}

/** Whether a repository can be read now, and what stops it. */
export type Access = 'ok' | 'missing' | 'signed-out'
/** A repository open in Orca that has a GitHub or GitLab remote. */
export type IssueRepo = Remote & { repo: string; access: Access; source: IssueSource | null }

export function parseIssueRepos(value: unknown): IssueRepo[] {
  const list = isRecord(value) ? value.repos : null
  if (!Array.isArray(list)) return []
  return list.flatMap((v: unknown): IssueRepo[] => {
    if (!isRecord(v) || (v.provider !== 'github' && v.provider !== 'gitlab')) return []
    if (typeof v.repo !== 'string' || typeof v.host !== 'string' || typeof v.path !== 'string') return []
    const access: Access = v.access === 'missing' || v.access === 'signed-out' ? v.access : 'ok'
    return [{ repo: v.repo, provider: v.provider, host: v.host, path: v.path, access, source: parseSources([v.source])[0] ?? null }]
  })
}

/** What the person types in a terminal to let the tool in. */
export const signInCommand = (r: Pick<Remote, 'provider' | 'host'>, access: Access): string =>
  `${access === 'missing' ? `brew install ${TOOL[r.provider]} && ` : ''}${TOOL[r.provider]} auth login --hostname ${r.host}`

/** One name for a repository, the same on every computer. */
export const remoteKey = (r: Remote): string => `${r.provider} ${r.host} ${r.path.toLowerCase()}`
