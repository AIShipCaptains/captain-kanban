// A stand-in for Orca's frame API with neutral demo data; the page's hash picks the theme and the stored view state.
import { version as current } from '../../../orca-plugin.json'
import type { Note, NotesUi } from '../../../src/notes'
import type { Project } from '../../../src/projects'
import type { Todo } from '../../../src/model'

type Seed = { theme?: 'light' | 'dark'; ui?: Record<string, unknown>; notesUi?: Partial<NotesUi>; offers?: boolean; live?: boolean; update?: string; fresh?: boolean; access?: 'missing' | 'signed-out'; share?: boolean; phone?: boolean; columns?: unknown; links?: boolean; bots?: boolean; agents?: 'on' | 'paused' }
const seed: Seed = location.hash.length > 1 ? JSON.parse(decodeURIComponent(location.hash.slice(1))) : {}
document.documentElement.classList.add(seed.theme === 'dark' ? 'dark' : 'light')

// Orca hands each frame its theme as variables; a warm one, so the Orca look is told apart from Captain.
const ORCA = seed.theme === 'dark'
  ? { background: '#1f1d2e', foreground: '#e0def4', card: '#26233a', border: '#322f49', input: '#403d5c', primary: '#c4a7e7', 'primary-foreground': '#191724', 'muted-foreground': '#a5a1c2', ring: '#c4a7e7', destructive: '#eb6f92', radius: '10px' }
  : { background: '#fffaf3', foreground: '#464261', card: '#fffdf9', border: '#eee4da', input: '#dfd5cb', primary: '#56447a', 'primary-foreground': '#ffffff', 'muted-foreground': '#6e6a86', ring: '#907aa9', destructive: '#b4637a', radius: '10px' }
for (const [name, value] of Object.entries(ORCA)) document.documentElement.style.setProperty(`--orca-${name}`, value)

const now = Date.now()
const min = 60_000
const day = 24 * 60 * min

let order = 0
function todo(ref: string, title: string, status: Todo['status'], fields: Partial<Todo> = {}): Todo {
  const createdAt = now - (12 - order) * day
  return {
    id: ref.toLowerCase(),
    ref,
    title,
    status,
    priority: null,
    tags: [],
    description: '',
    notes: '',
    links: [],
    sessions: [],
    project: { WEB: 'Web', API: 'API', DOC: 'Docs' }[ref.split('-')[0]] ?? null,
    parentId: null,
    order: order++,
    createdAt,
    updatedAt: createdAt,
    doneAt: status === 'done' ? createdAt + day : null,
    ...fields
  }
}

const todos: Todo[] = [
  todo('WEB-1', 'Work around router.push after Back', 'backlog', { size: 's', priority: 'high', tags: ['bug'], links: ['https://github.com/acme/web/issues/41'], assignees: ['sam'] }),
  todo('WEB-2', 'Ship dark mode', 'doing', { size: 'l',
    priority: 'high',
    tags: ['ui'],
    description: 'Follow the Orca theme in every view.\n\n- [x] Check contrast in light mode\n- [ ] Screenshot both themes',
    sessions: [{ workspaceId: 'ws-web', workspace: 'web', branch: 'feat/login', agent: 'claude', terminalId: 'term-claude', sessionId: 'session-claude', state: 'working', at: now - 4 * min }]
  }),
  todo('WEB-3', 'Fix flaky integration tests', 'ready', { size: 'm', priority: 'med', tags: ['ci'], links: ['https://github.com/acme/web/issues/38'], assignees: ['ana', 'sam'] }),
  todo('WEB-4', 'Set up preview deploys', 'done', { tags: ['ci'], links: ['https://github.com/acme/web/issues/30'], assignees: ['sam'] }),
  todo('API-1', 'Rate-limit public endpoints', 'review', { size: 'm', priority: 'med', tags: ['security'], assignees: ['ana'] }),
  todo('API-2', 'Pin Vitest until the spy fix lands', 'ready', { size: 'xs', priority: 'low', tags: ['ci'], links: ['https://gitlab.com/acme/api/-/issues/7'], assignees: ['ana'] }),
  todo('API-3', 'Retry webhooks with backoff', 'backlog', { size: 'xl', priority: 'med', tags: ['backend'] }),
  todo('API-4', 'Migrate to Postgres 17', 'done', { tags: ['backend'] }),
  todo('DOC-1', 'Write the getting-started guide', 'ready', { size: 's', priority: 'med', tags: ['docs'] }),
  todo('DOC-2', 'Add search to the docs', 'backlog', { tags: ['docs'] }),
  todo('WEB-5', 'Theme tokens', 'done', { tags: ['ui'], parentId: 'web-2', createdAt: now - 6 * day, doneAt: now - 5 * day }),
  todo('WEB-6', 'Board and cards', 'done', { tags: ['ui'], parentId: 'web-2', createdAt: now - 5 * day, doneAt: now - 3 * day }),
  todo('WEB-7', 'Details drawer', 'doing', {
    tags: ['ui'],
    parentId: 'web-2',
    createdAt: now - 4 * day,
    sessions: [{ workspaceId: 'ws-web', workspace: 'web', branch: 'feat/login', agent: 'claude', terminalId: 'term-claude', sessionId: 'session-claude', state: 'working', at: now - 2 * min }]
  })
]

const projects: Project[] = [
  { name: 'Web', logo: 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAEAAAABACAYAAACqaXHeAAAAjUlEQVR42u3Z0Q2AMAhAwQ7WOZzfTeoINrFU0HsJC9wXgXYeffx5GgAAAAAAAAAAAAAAAAAAAAAAAIDgmelzAE8qD7CisgArKwcQURmAyNID7CgtwM4AAEgG8EYAAAAAAAAAAAA2QQAA3ANchNwEXYX9BXyG/AZ9hwEAAAAAAAAAAAAAAAAAAAAAAG7nAruxLUnXqzllAAAAAElFTkSuQmCC', color: 'teal', repo: 'acme/web', folder: 'agent/todos', createdAt: now - 30 * day },
  { name: 'API', color: 'yellow', repo: 'acme/api', folder: '.kanso/todos', createdAt: now - 30 * day },
  { name: 'Docs', color: 'green', repo: null, folder: null, createdAt: now - 30 * day },
  { name: 'Mobile', color: 'blue', repo: null, folder: null, createdAt: now - 2 * day }
]

const note = (id: string, title: string, body: string, ago: number): Note => ({ id, title, body, source: null, createdAt: now - ago, updatedAt: now - ago })
const addLink = (id: string, project: string | null, url: string, title: string, n: number) => ({ id, project, url, title, createdAt: n, updatedAt: n })
const links = [
  addLink('l1', 'Web', 'https://staging.acme.example/', 'Staging', 1),
  addLink('l2', 'Web', 'https://www.figma.com/design/acme-web', 'Designs', 2),
  addLink('l3', 'Web', 'http://localhost:3000/', 'Local app', 3),
  addLink('l4', 'API', 'https://status.acme.example/api', 'Uptime', 4),
  addLink('l5', 'API', 'https://docs.acme.example/reference', '', 5),
  addLink('l6', null, 'https://mail.acme.example/', 'Team inbox', 6)
]
const notes: Note[] = [
  note('release', 'Release checklist', '# Release checklist\n\n- [x] Bump the version\n- [x] Update the changelog\n- [ ] Tag the release\n\n```sh\ngit tag v0.3.0 && git push --tags\n```', 2 * 60 * min),
  note('api-ideas', 'API ideas', '# API ideas\n\n- Cursor pagination for list endpoints\n- ETags on reads', day),
  note('meeting', 'Meeting notes', '# Meeting notes\n\n- Docs search before the next release', day + 3 * 60 * min)
]

const ok = { at: now - 2 * min, error: null, truncated: false }
const sources = [
  { id: 's-web', project: 'Web', repo: 'web', provider: 'github', host: 'github.com', path: 'acme/web', open: 2, ...ok },
  { id: 's-api', project: 'API', repo: 'api', provider: 'gitlab', host: 'gitlab.com', path: 'acme/api', open: 1, ...ok }
]
const item = (number: number, assignees: string[]) => ({ number, state: 'open', title: '', body: '', assignees })
const people = { me: 'Sam Reed', logins: ['sam'], list: [{ login: 'ana', name: 'Ana Costa' }, { login: 'kofi', name: 'Kofi Boateng' }] }

const ranOn = { computer: 'a', computerName: 'Mac Studio', workspaceId: 'w', workspace: '', branch: null, agent: 'claude', note: null, at: now - 4 * min, auto: true, report: null, asks: false }
if (seed.agents) for (const t of todos) t.status = ({ 'api-2': 'doing' } as Record<string, Todo['status']>)[t.id] ?? t.status

if (seed.many) for (let i = 0; i < 27; i++) todos.push({ ...todos.find((t) => t.id === 'web-3')!, id: `many-${i}`, ref: `WEB-${40 + i}`, title: `Long column ${i + 1}`, order: 100 + i })

const storage: Record<string, unknown> = {
  todos: seed.fresh ? [] : todos,
  projects: seed.fresh ? [] : projects,
  people,
  'issues.sources': seed.fresh ? [] : sources,
  'issues.items.s-web': { items: { 'web-1': item(41, ['sam']), 'web-3': item(38, ['ana']), 'web-4': item(30, ['sam']) }, ignored: [] },
  'issues.items.s-api': { items: { 'api-2': item(7, ['ana']), 'api-1': item(5, []) }, ignored: [] },
  notes,
  links: seed.fresh ? [] : links,
  'linksUi': { collapsed: !seed.links },
  tagColors: {},
  columns: seed.columns ?? null,
  'agents.pilot': { paused: seed.agents === 'paused', why: null, runner: 'a', runnerName: 'Mac Studio', agent: 'claude', max: 2 },
  'agents.runs': seed.agents
    ? {
        'web-3': { ...ranOn, state: 'asked' },
        'doc-1': { ...ranOn, state: 'failed', note: 'Docs is not a Git project in Orca here. Link its repository in Manage projects.' },
        ...(seed.bots ? { 'web-1': { ...ranOn, auto: false, agent: 'bot', bot: { id: 'ada', name: 'Ada' }, task: 't1', chat: 'c1', state: 'waiting', asks: true, report: 'Keep the scroll position after Back, or start at the top?' } } : {}),
        'api-2': { ...ranOn, state: 'waiting', asks: true, report: 'Should I pin Vitest to 3.2.4, or wait for 3.2.6?\n\n- **3.2.4** is the last version where the spy tests pass.\n- 3.2.6 is announced, with no date.', workspace: 'api-2-pin-vitest', branch: 'api-2-pin-vitest' },
        'api-1': { ...ranOn, state: 'done', report: 'Public endpoints now allow 60 requests a minute for each visitor.\n\nThe checks pass.\n\n## Follow-ups\n- Choose the limit for signed-in users\n- Add search to the docs\n- Show the limit in the API reference. People ask for it each week.', workspace: 'api-1-rate-limit', branch: 'api-1-rate-limit' }
      }
    : {},
  refs: { prefixes: { web: 'WEB', api: 'API', docs: 'DOC', mobile: 'MOB' }, next: { WEB: 8, API: 3, DOC: 2 } },
  'folders.status': {
    web: {
      state: 'ok',
      files: 9,
      problems: seed.live
        ? [
            { file: 'todo-list.md', error: 'looks like a to-do but is not read; write `- [ ] ` (or `- [x] `) then the title', level: 'error', line: 12, ref: 'WEB-8' },
            { file: 'todo-list.md', error: '`!urgent` is not a priority; priority is !high, !med or !low', level: 'warning', line: 7, ref: 'WEB-3' }
          ]
        : [
            { file: 'TODO.md', error: 'holds 7 tasks; add "kanso: list" to its front matter to read it as a list, or split it into files', tasks: 7 },
            { file: 'old-plan.md', error: 'missing frontmatter: add a --- block with a title' },
            { file: 'notes/ideas.md', error: 'unknown status "someday": use backlog, ready, doing, review or done' }
          ],
      at: now - 5 * min
    },
    api: { state: 'ok', files: 4, problems: [], at: now - 5 * min }
  },
  ...(seed.live && {
    'folders.conflicts': {
      'web-3': {
        file: '/Users/demo/code/web/agent/todos/todo-list.md#WEB-3',
        mine: { id: 'web-3', ref: 'WEB-3', parent: null, title: 'Fix flaky integration tests', status: 'doing', priority: 'high', tags: ['ci'], links: [], description: '', notes: '', createdAt: now - 3 * day, updatedAt: now - min, doneAt: null },
        fields: ['status', 'priority'],
        at: now - min
      }
    }
  }),
  ui: { picked: true, filter: 'active', appearance: 'auto', scope: 'all', layout: 'list', tabLayout: 'board', agent: 'claude', ...seed.ui },
  notesUi: { split: 0.35, collapsed: false, selected: null, ...seed.notesUi }
}
const settings: Record<string, unknown> = { 'notes.enabled': true, 'storage.mode': 'orca' }

const requests: Record<string, unknown> = {
  'workspaces.list': {
    workspaces: [
      { id: 'ws-web', name: 'web', branch: 'feat/login', project: 'acme/web' },
      { id: 'ws-api', name: 'api', branch: 'main', project: 'acme/api' },
      { id: 'ws-docs', name: 'docs', branch: 'main', project: 'acme/docs' }
    ],
    ...(seed.agents ? { elsewhere: [{ id: 'there', name: 'acme/web', branch: 'relaunch', computer: 'a', computerName: 'Mac Studio' }] } : {}),
    focused: 'ws-web',
    here: { name: 'relaunch', branch: 'feat/login', project: 'acme/web', computer: null, known: true }
  },
  'sessions.recent': [],
  'agents.running': [
    { terminalId: 'term-claude', agent: 'claude', title: 'Ship dark mode', state: 'working', workspace: 'web', branch: 'feat/login' },
    { terminalId: 'term-codex', agent: 'codex', title: null, state: 'done', workspace: 'api', branch: 'main' }
  ]
}

const info = (name: string) => {
  const p = projects.find((r) => r.name.toLowerCase() === name.toLowerCase())
  return p && { ...p, open: 0, total: 0, sync: null }
}
// What connecting Web reads: 12 to-dos, a checklist that can be read as a list, and 2 files to convert.
const read = {
  added: 12,
  updated: 0,
  removed: 0,
  errors: [
    { file: 'TODO.md', error: 'holds 7 tasks; add "kanso: list" to its front matter to read it as a list, or split it into files', tasks: 7 },
    ...['docs/plan.md', 'notes/ideas.md'].map((file) => ({ file, error: 'missing frontmatter: add a --- block with a title' }))
  ]
}
// Repos declaring their folder in .kanso/config.json, until connected or dismissed; only scenes that ask show them.
let offers = seed.offers === true ? [
  { repo: 'acme/api', folder: 'agent/todos', project: 'API', source: 'config' },
  { repo: 'acme/docs', folder: 'agent/todos', project: 'Docs', source: 'config' }
] : []
let defaultFolder: string | null = 'agent/todos'
// Synthetic answers for Check for updates, by the scene's `update`; without one, the check never answers (Checking…).
const [major, minor] = current.split('.')
const UPDATES: Record<string, unknown> = {
  current: { state: 'current', current, latest: current },
  newer: { state: 'newer', current, latest: `${major}.${Number(minor) + 1}.0` },
  ahead: { state: 'ahead', current, latest: '0.5.1' },
  offline: { state: 'failed', current, reason: 'offline' },
  'rate-limited': { state: 'failed', current, reason: 'rate-limited', retryAt: new Date(now).setHours(14, 5, 0, 0) }
}
/** What the demo did that leaves it: update checks asked, and pages opened. */
const demo = { checks: 0, messages: 0, opened: [] as string[] }
Object.assign(globalThis, { demo })
const replies: Record<string, (input: Record<string, unknown>) => unknown> = {
  'projects.folders': async () => {
    await new Promise((r) => setTimeout(r, 1500))
    return {
      repo: 'acme/web',
      root: '/Users/demo/code/web',
      suggestions: [
        { path: 'agent/todos', files: 4, todos: 12, kanso: 12, convert: 0, lists: 1 },
        { path: 'todo', files: 1, todos: 12, kanso: 0, convert: 0, lists: 1 },
        { path: 'docs/tasks', files: 8, todos: 5, kanso: 0, convert: 3 },
        { path: '.kanso/todos', files: 0, todos: 0, kanso: 0, convert: 0 }
      ],
      truncated: false
    }
  },
  'projects.connect': ({ name }) => ({ project: info(String(name)), read, written: 0 }),
  'projects.setup': ({ name }) => ({ project: info(String(name)), read, written: 0, sent: true }),
  'todos.openFile': () => ({ opened: true }),
  // To-dos in Web live in its folder, named after their titles; WEB-3 is an item of its list file.
  'todos.get': ({ id }) => {
    const t = todos.find((x) => x.id === id)
    if (!t) return null
    if (t.id === 'web-3') return { ...t, file: '/Users/demo/code/web/agent/todos/todo-list.md', list: true }
    const slug = t.title.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '')
    return t.project === 'Web' ? { ...t, file: `/Users/demo/code/web/agent/todos/${slug}.md` } : t
  },
  'issues.comments': () => ({ comments: [{ id: 1, author: 'ana', at: now - 3 * day, body: 'Fails about one run in ten. Log:\n\n```\ntimeout after 30s\n```' }, { id: 2, author: 'kofi', at: now - 40 * min, body: 'Raising the limit **hid it** for a day. See #41.' }] }),
  'projects.disconnect': ({ name }) => info(String(name)),
  'projects.convert': () => ({ sent: true, files: 2 }),
  'folders.offers': () => ({ offers }),
  'folders.connectOffers': ({ repos }) => {
    const picked = offers.filter((o) => !Array.isArray(repos) || repos.includes(o.repo))
    offers = offers.filter((o) => !picked.includes(o))
    return { connected: picked.map((o) => info(o.project)) }
  },
  'folders.dismissOffer': ({ repo }) => void (offers = offers.filter((o) => o.repo !== repo)),
  'folders.default': () => ({ folder: defaultFolder }),
  'folders.setDefault': ({ folder }) => ({ folder: (defaultFolder = typeof folder === 'string' ? folder : null) }),
  'guide.firstRun': () => ({ show: seed.fresh === true }),
  'issues.repos': () => ({
    repos: [
      { repo: 'web', provider: 'github', host: 'github.com', path: 'acme/web', access: 'ok', source: seed.fresh ? null : sources[0] },
      { repo: 'api', provider: 'gitlab', host: 'gitlab.com', path: 'acme/api', access: seed.access ?? 'ok', source: seed.fresh ? null : sources[1] },
      { repo: 'docs', provider: 'github', host: 'github.com', path: 'acme/docs', access: 'ok', source: null }
    ],
    without: ['scratch']
  }),
  'phone.status': () => ({ on: seed.phone === true, url: seed.phone ? 'http://100.64.0.7:8747/00112233445566778899aabbccddeeff/' : null, error: null }),
  'captainBots.status': () => ({ there: seed.bots === true, on: true }),
  'bots.list': () => ({ bots: [{ id: 'ada', name: 'Ada' }] }),
  'agents.status': () => ({ me: { id: 'b', name: 'MacBook Pro' }, computers: [{ id: 'a', name: 'Mac Studio' }] }),
  'share.status': () => ({
    share: seed.share ? { name: 'MacBook Pro', folder: '/Users/demo/Dropbox/Captain Kanban' } : null,
    name: 'MacBook Pro',
    state: { at: now, error: null, peers: [{ id: 'a', name: 'Mac Studio', at: now - 3 * min }] },
    places: [{ label: 'Dropbox', folder: '/Users/demo/Dropbox/Captain Kanban', computers: ['Mac Studio'] }, { label: 'iCloud Drive', folder: '/Users/demo/iCloud/Captain Kanban', computers: [] }]
  }),
  'version.get': () => ({ version: current }),
  'version.check': async () => {
    demo.checks++
    const answer = seed.update ? UPDATES[seed.update] : undefined
    await new Promise((r) => (answer ? setTimeout(r, 900) : undefined))
    return answer
  }
}

const quiet = { dispose: () => undefined }

// As Orca does: a panel gets 120 messages in 10 seconds, and the rest are refused.
const sent: number[] = []
const watchers: ((change: { key: string }) => void)[] = []
async function admit(): Promise<void> {
  const at = performance.now()
  while (sent.length && sent[0] <= at - 10_000) sent.shift()
  demo.messages++
  if (sent.length >= 120) throw Object.assign(new Error('too many panel requests'), { code: 'rate_limited', retryable: true, retryAfterMs: sent[0] + 10_000 - at })
  sent.push(at)
}
Object.assign(globalThis, {
  orca: {
    storage: {
      get: async (key: string) => (await admit(), structuredClone(storage[key] ?? null)),
      set: async (key: string, value: unknown) => (await admit(), void (storage[key] = value)),
      onDidChange: (handler: (change: { key: string }) => void) => (watchers.push(handler), quiet)
    },
    settings: {
      get: async (key: string) => settings[key],
      set: async (key: string, value: unknown) => void (settings[key] = value),
      onDidChange: () => quiet
    },
    plugin: { request: async (name: string, input: Record<string, unknown> = {}) => (await admit(), name === 'todos.update' && setTimeout(() => watchers.forEach((w) => w({ key: 'todos' }))), structuredClone(replies[name] ? await replies[name](input) : (requests[name] ?? null))) },
    // Orca names the focused workspace to each new subscriber: web, on its feature branch.
    on: (event: string, handler: (payload: unknown) => void) => {
      if (event === 'workspace.changed') setTimeout(() => handler({ context: { workspaceId: 'ws-web', branch: 'feat/login', displayName: 'web', terminals: [{ id: 'term-claude' }] } }))
      return quiet
    },
    shell: { openExternal: async (url: string) => (demo.opened.push(url), { opened: true }) },
    document: { get: async () => '' }
  }
})
