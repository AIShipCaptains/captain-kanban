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
/** One of our own bot pictures, as the worker makes it. */
const FACE = 'data:image/png;base64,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'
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
        ...(seed.bots ? { 'web-1': { ...ranOn, auto: false, agent: 'bot', bot: { id: 'ada', name: 'Ada' }, task: 't1', chat: 'c1', state: 'waiting', asks: true, choices: ['Keep the position', 'Start at the top'], report: 'Keep the scroll position after Back, or start at the top?' }, 'web-7': { ...ranOn, auto: false, agent: 'bot', bot: { id: 'ada', name: 'Ada' }, task: 't2', chat: 'c2', state: 'working' } } : {}),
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
  'bots.list': () => ({ bots: [{ id: 'ada', name: 'Ada' }, { id: 'mo', name: 'Mo', server: 'Mac Studio' }] }),
  'bots.faces': () => ({ faces: { ada: FACE } }),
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
