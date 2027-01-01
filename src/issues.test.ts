import { assert, test } from 'orca/testing'
import { applyIssues, missingOpen, parseComments, parseIssue, parseItems, parseRemote, parseSources, readLabels, signInCommand, type Issue, type IssueItems } from './issues'
import type { Todo } from './model'

const none: IssueItems = { items: {}, ignored: [] }
let n = 0
const id = (): string => `t${++n}`
const issue = (number: number, more: Partial<Issue> = {}): Issue => ({
  number,
  title: `Issue ${number}`,
  body: 'What happens',
  state: 'open',
  url: `https://github.com/acme/web/issues/${number}`,
  labels: [],
  assignees: [],
  ...more
})
const change = (todos: readonly Todo[], at: string, patch: Partial<Todo>): Todo[] => todos.map((t) => (t.id === at ? { ...t, ...patch } : t))

test('remotes: https, ssh and scp forms name the provider, host and path', () => {
  const gh = { provider: 'github', host: 'github.com', path: 'acme/web' }
  for (const url of ['https://github.com/acme/web.git', 'git@github.com:acme/web.git', 'ssh://git@github.com/acme/web', 'ssh://git@ssh.github.com:443/acme/web.git']) {
    assert.deepEqual(parseRemote(url), gh, url)
  }
  assert.deepEqual(parseRemote('git@gitlab.acme.dev:group/sub/app.git'), { provider: 'gitlab', host: 'gitlab.acme.dev', path: 'group/sub/app' })
  assert.deepEqual(parseRemote('ssh://git@gitlab.acme.dev:2222/group/app.git'), { provider: 'gitlab', host: 'gitlab.acme.dev', path: 'group/app' })
})

test('remotes: a login in the address is dropped; anything else is refused', () => {
  assert.ok(!JSON.stringify(parseRemote('https://me:secret@gitlab.com/a/b.git')).includes('secret'))
  for (const url of ['', '/srv/git/web.git', '../web', 'file:///srv/web', 'https://github.com/acme', 'https://bitbucket.org/a/b', 'https://gitlab.com/a/../b;rm', '--upload-pack=x']) {
    assert.equal(parseRemote(url), null, url)
  }
})

test('both APIs read as the same issue; a pull request is not one', () => {
  const github = parseIssue('github', { number: 4, title: ' A  bug ', body: null, state: 'open', html_url: 'https://github.com/a/b/issues/4', labels: [{ name: 'bug' }], assignees: [{ login: 'ana' }] })
  const gitlab = parseIssue('gitlab', { iid: 4, title: 'A bug', description: '', state: 'opened', web_url: 'https://github.com/a/b/issues/4', labels: ['bug'], assignees: [{ username: 'ana' }] })
  assert.deepEqual(github, gitlab)
  assert.equal(github?.state, 'open')
  assert.equal(parseIssue('github', { number: 5, title: 'x', html_url: 'https://github.com/a/b/pull/5', pull_request: {} }), null)
  assert.equal(parseIssue('github', { number: 5, title: 'x', html_url: 'javascript:alert(1)' }), null)
})

test('labels become a priority, a column and tags', () => {
  assert.deepEqual(readLabels(['priority: high', 'In Progress', 'Good first issue', 'bug']), { priority: 'high', status: 'doing', tags: ['good-first-issue', 'bug'] })
  assert.deepEqual(readLabels(['P: low', 'needs review']), { priority: 'low', status: 'ready', tags: ['needs-review'] })
  assert.deepEqual(readLabels(['backlog', 'status::review']).status, 'review')
})

test('open issues come in once; closed ones do not', () => {
  const first = applyIssues([], 'Web', none, [issue(1, { assignees: ['ana'] }), issue(2), issue(3, { state: 'closed' })], 10, id)
  assert.equal(first.added, 2)
  assert.deepEqual(first.todos.map((t) => [t.title, t.project, t.status, t.assignees, t.links[0]]), [
    ['Issue 1', 'Web', 'ready', ['ana'], 'https://github.com/acme/web/issues/1'],
    ['Issue 2', 'Web', 'ready', [], 'https://github.com/acme/web/issues/2']
  ])
  const again = applyIssues(first.todos, 'Web', parseItems(JSON.parse(JSON.stringify(first.items))), [issue(1, { assignees: ['ana'] }), issue(2)], 20, id)
  assert.deepEqual([again.added, again.updated], [0, 0])
  assert.deepEqual(again.todos, first.todos)
})

test('a change on the issue follows, but never over an edit made here', () => {
  const a = applyIssues([], 'Web', none, [issue(1)], 10, id)
  const at = a.todos[0].id
  const mine = change(a.todos, at, { title: 'My words', status: 'doing' })
  const b = applyIssues(mine, 'Web', a.items, [issue(1, { title: 'New title', body: 'New body', assignees: ['ana'] })], 20, id)
  assert.deepEqual([b.todos[0].title, b.todos[0].description, b.todos[0].status, b.todos[0].assignees], ['My words', 'New body', 'doing', ['ana']])
})

test('closed ticks the to-do, reopened makes it ready, and a to-do done here stays done', () => {
  const a = applyIssues([], 'Web', none, [issue(1)], 10, id)
  assert.deepEqual(missingOpen(a.items, []), [1])
  const closed = applyIssues(a.todos, 'Web', a.items, [issue(1, { state: 'closed' })], 20, id)
  assert.deepEqual([closed.done, closed.todos[0].status, closed.todos[0].doneAt], [1, 'done', 20])
  assert.deepEqual(missingOpen(closed.items, []), [])
  const open = applyIssues(closed.todos, 'Web', closed.items, [issue(1)], 30, id)
  assert.deepEqual([open.todos[0].status, open.todos[0].doneAt], ['ready', null])
  const here = change(a.todos, a.todos[0].id, { status: 'done', doneAt: 15 })
  assert.equal(applyIssues(here, 'Web', a.items, [issue(1)], 20, id).todos[0].status, 'done')
})

test('a deleted to-do does not come back; one that already links the issue is adopted', () => {
  const a = applyIssues([], 'Web', none, [issue(1)], 10, id)
  const b = applyIssues([], 'Web', a.items, [issue(1)], 20, id)
  assert.deepEqual([b.added, b.items.ignored], [0, [1]])
  const own = change(a.todos, a.todos[0].id, { title: 'Mine', description: '' })
  const c = applyIssues(own, 'Web', none, [issue(1)], 20, id)
  assert.deepEqual([c.added, c.todos.length, c.todos[0].title], [0, 1, 'Mine'])
})

test('stored sources with a bad host or path are dropped', () => {
  const good = { id: 'a', project: 'Web', repo: 'web', provider: 'github', host: 'github.com', path: 'acme/web', at: 0, error: null, open: 0, truncated: false }
  assert.deepEqual(parseSources([good, { ...good, host: '-x' }, { ...good, path: 'acme/web --flag' }, null]), [good])
  assert.equal(signInCommand({ provider: 'gitlab', host: 'gitlab.acme.dev' }, 'missing'), 'brew install glab && glab auth login --hostname gitlab.acme.dev')
})

test('a label changed on the issue moves the to-do and its labels; an edit made here stays', () => {
  const a = applyIssues([], 'Web', none, [issue(1, { labels: ['bug', 'priority: low'] })], 10, id)
  const at = a.todos[0].id
  const mine = change(a.todos, at, { priority: 'high', tags: ['bug', 'own'] })
  const stored = parseItems(JSON.parse(JSON.stringify(a.items)))
  const b = applyIssues(mine, 'Web', stored, [issue(1, { labels: ['Doing', 'ui', 'priority: med'] })], 20, id)
  assert.deepEqual([b.todos[0].status, b.todos[0].tags, b.todos[0].priority], ['doing', ['own', 'ui'], 'high'])
  const same = applyIssues(b.todos, 'Web', b.items, [issue(1, { labels: ['ui', 'Doing', 'priority: med'] })], 30, id)
  assert.equal(same.updated, 0)
  const closed = applyIssues(b.todos, 'Web', b.items, [issue(1, { state: 'closed', labels: ['In review'] })], 30, id)
  assert.equal(closed.todos[0].status, 'done', 'closing wins over a column')
})

test('an issue read before its labels were kept is only noted, not moved', () => {
  const a = applyIssues([], 'Web', none, [issue(1)], 10, id)
  const at = a.todos[0].id
  const { labels: _, ...old } = a.items.items[at]
  const b = applyIssues(a.todos, 'Web', { items: { [at]: old }, ignored: [] }, [issue(1, { labels: ['Doing'] })], 20, id)
  assert.deepEqual([b.updated, b.items.items[at].labels], [0, ['Doing']])
})

test('comments read alike from both, without GitLab’s own notes', () => {
  const at = '2026-12-01T10:00:00Z'
  const gh = parseComments('github', [{ id: 2, body: 'Hi', created_at: at, user: { login: 'ana' } }])
  const gl = parseComments('gitlab', [{ id: 3, body: 'closed', system: true, created_at: at, author: { username: 'ana' } }, { id: 2, body: 'Hi', system: false, created_at: at, author: { username: 'ana' } }])
  assert.deepEqual(gh, gl)
  assert.deepEqual(gh, [{ id: 2, author: 'ana', at: Date.parse(at), body: 'Hi' }])
  assert.deepEqual(parseComments('github', { message: 'no' }), [])
})

test('a size label sets the size; one that is no size stays a label', () => {
  for (const label of ['size: M', 'size/M', 'size-m', 'Size Medium', 'T-shirt size: M']) assert.deepEqual(readLabels([label]), { priority: null, size: 'm', status: 'ready', tags: [] }, label)
  assert.deepEqual(readLabels(['size/XXL', 'size']).tags, ['size-xxl', 'size'])
})
