import { afterEach, assert, mockHost, mountWorker, test, type TestWorker } from 'orca/testing'
import { tools, type Ran } from './issuetools'
import type { Todo } from './model'
import * as workerModule from './worker'

const real = tools.run
let worker: TestWorker | undefined
afterEach(async () => {
  await worker?.deactivate()
  tools.run = real
})

const row = (project: string, path: string) => ({ id: project, kind: 'worktree', name: project, project, projectId: project, path, branch: 'main', hostId: null })
const say = (out: unknown): Ran => ({ ok: true, missing: false, out: typeof out === 'string' ? out : JSON.stringify(out), err: '' })
const fail = (err: string, missing = false): Ran => ({ ok: false, missing, out: '', err })
const gh = (number: number, state = 'open', assignees: string[] = []) => ({
  number, title: `Bug ${number}`, body: 'Text', state, html_url: `https://github.com/acme/web/issues/${number}`, labels: [] as string[], assignees: assignees.map((login) => ({ login })), updated_at: new Date().toISOString()
})

/** What was sent on standard input. */
let sent: Record<string, string>[] = []
/** Runs while GitHub makes an issue. */
let whileMaking: () => Promise<unknown> = async () => undefined

/** A pretend git, gh and glab over `issues`; `calls` keeps each command line. */
async function start(issues: ReturnType<typeof gh>[], signedIn = true): Promise<string[]> {
  const calls: string[] = []
  sent = []
  whileMaking = async () => undefined
  tools.run = async (tool, args, input) => {
    const line = [tool, ...args].join(' ')
    if (input !== undefined) sent.push(JSON.parse(input))
    calls.push(line)
    if (tool === 'git') return line.includes('/web') ? say('git@github.com:acme/web.git\n') : fail('not a git repository')
    if (tool === 'glab') return fail('', true)
    if (args[0] === 'auth') return signedIn ? say('') : fail('not logged in')
    if (line.endsWith(' user')) return say({ login: 'samr', name: 'Sam Reed' })
    if (line.includes('/assignees?')) return say([{ login: 'ana' }])
    if (line.includes('?state=open')) return say(issues.filter((i) => i.state === 'open'))
    if (line.includes('/comments?')) return say([{ id: 1, body: 'Seen it too', created_at: '2026-12-01T10:00:00Z', user: { login: 'ana' } }])
    if (line.includes('state=all')) {
      const since = decodeURIComponent(/since=([^&]+)/.exec(line)![1])
      return say(issues.filter((i) => i.updated_at >= since))
    }
    if (line.includes('repos/acme/web/issues --method POST')) {
      const made = { ...gh(50), title: sent.at(-1)!.title, body: sent.at(-1)!.body }
      issues.push(made)
      await whileMaking()
      return say(made)
    }
    const at = issues.find((i) => line.includes(`/issues/${i.number}`))
    if (!at) return fail('HTTP 404')
    if (line.includes('state=closed')) at.state = 'closed'
    if (line.includes('-f state=open')) at.state = 'open'
    if (line.includes('assignees[]=')) at.assignees = [...line.matchAll(/assignees\[\]=(\w+)/g)].map((m) => ({ login: m[1] })).filter((a) => a.login !== 'stranger')
    return say(at)
  }
  worker = await mountWorker(workerModule, { host: mockHost({ results: { 'workspace.list': { workspaces: [row('web', '/code/web'), row('notes', '/code/notes')], truncated: false } } }) })
  return calls
}
const list = async (): Promise<Todo[]> => (await worker!.request('todos.list', { filter: 'all' })) as Todo[]

test('the open repositories are found with their issues page and who is signed in', async () => {
  await start([gh(1)])
  assert.deepEqual(await worker!.request('issues.repos'), {
    repos: [{ provider: 'github', host: 'github.com', path: 'acme/web', repo: 'web', access: 'ok', source: null }],
    without: ['notes']
  })
})

test('connecting reads the open issues into a project; nothing is written to GitHub', async () => {
  const issues = [gh(1, 'open', ['samr']), gh(2)]
  const calls = await start(issues)
  const answer = (await worker!.request('issues.connect', { repo: 'web' })) as { added: number; project: string }
  assert.deepEqual([answer.added, answer.project], [2, 'web'])
  assert.deepEqual((await list()).map((t) => [t.title, t.project, t.assignees]).sort(), [['Bug 1', 'web', ['samr']], ['Bug 2', 'web', undefined]].sort())
  issues[0].state = 'closed'
  await worker!.request('issues.sync')
  assert.equal((await list()).find((t) => t.title === 'Bug 1')?.status, 'done')
  assert.ok(!calls.some((c) => c.includes('--method')), 'only reads')
})

test('an address connects a repository that is not open; signed out says how to sign in', async () => {
  await start([gh(1)])
  assert.equal(((await worker!.request('issues.connect', { url: 'https://github.com/acme/web/issues?q=x' })) as { added: number }).added, 1)
  await worker!.deactivate()
  await start([gh(1)], false)
  await assert.rejects(() => worker!.request('issues.connect', { repo: 'web' }), /gh auth login --hostname github\.com/)
  assert.deepEqual(await list(), [])
})

test('closing and giving an issue away happen only when asked, once each', async () => {
  const issues = [gh(1)]
  const calls = await start(issues)
  await worker!.request('issues.connect', { repo: 'web' })
  const [todo] = await list()
  await worker!.request('todos.update', { id: todo.id, assignees: ['ana'], status: 'done' })
  await worker!.request('issues.sync')
  assert.equal(calls.filter((c) => c.includes('--method')).length, 0)
  await worker!.request('issues.assign', { id: todo.id })
  assert.deepEqual(issues[0].assignees, [{ login: 'ana' }])
  await worker!.request('issues.close', { id: todo.id })
  assert.equal(issues[0].state, 'closed')
  assert.equal(calls.filter((c) => c.includes('--method')).length, 2)
  await worker!.request('todos.update', { id: todo.id, assignees: ['stranger'] })
  await assert.rejects(() => worker!.request('issues.assign', { id: todo.id }), /did not give the issue to stranger/)
})

test('disconnecting keeps the to-dos; a renamed project keeps its issues', async () => {
  const issues = [gh(1)]
  await start(issues)
  await worker!.request('issues.connect', { repo: 'web' })
  await worker!.request('projects.update', { name: 'web', rename: 'Shop' })
  issues.push(gh(2))
  await worker!.request('issues.sync')
  assert.deepEqual((await list()).map((t) => t.project), ['Shop', 'Shop'])
  const { repos } = (await worker!.request('issues.repos')) as { repos: { source: { id: string } | null }[] }
  await worker!.request('issues.disconnect', { id: repos[0].source!.id })
  assert.equal((await list()).length, 2)
})

test('a look between full reads asks once for what changed, and follows it', async () => {
  const issues = [gh(1), gh(2)]
  const calls = await start(issues)
  await worker!.request('issues.connect', { repo: 'web' })
  calls.length = 0
  Object.assign(issues[0], { state: 'closed', updated_at: new Date(Date.now() + 1000).toISOString() })
  Object.assign(issues[1], { title: 'Renamed', labels: ['Doing'], assignees: [{ login: 'ana' }], updated_at: new Date(Date.now() + 1000).toISOString() })
  await worker!.request('issues.look')
  assert.equal(calls.length, 1)
  assert.ok(calls[0].includes('state=all&since='))
  const todos = await list()
  assert.equal(todos.find((t) => t.title === 'Bug 1')?.status, 'done')
  const two = todos.find((t) => t.title === 'Renamed')
  assert.deepEqual([two?.status, two?.assignees], ['doing', ['ana']])
})

test('comments are read for the open to-do only and not stored', async () => {
  const calls = await start([gh(1)])
  await worker!.request('issues.connect', { repo: 'web' })
  assert.ok(!calls.some((c) => c.includes('comments')))
  const [todo] = await list()
  assert.deepEqual(await worker!.request('issues.comments', { id: todo.id }), { comments: [{ id: 1, author: 'ana', at: Date.parse('2026-12-01T10:00:00Z'), body: 'Seen it too' }] })
})

test('reopening and commenting happen only when asked; the words go on standard input, not in the command', async () => {
  const issues = [gh(1)]
  const calls = await start(issues)
  await worker!.request('issues.connect', { repo: 'web' })
  const [todo] = await list()
  await worker!.request('todos.update', { id: todo.id, status: 'done' })
  await worker!.request('issues.close', { id: todo.id })
  await worker!.request('todos.update', { id: todo.id, status: 'doing' })
  await worker!.request('issues.sync')
  assert.equal(issues[0].state, 'closed', 'moving the to-do back does not reopen it')
  await worker!.request('issues.reopen', { id: todo.id })
  assert.equal(issues[0].state, 'open')
  await worker!.request('issues.sync')
  assert.equal((await list())[0].status, 'doing', 'the to-do stays where it was put')

  for (const text of ['', '  ', 5, 'x'.repeat(20_001)]) await assert.rejects(() => worker!.request('issues.comment', { id: todo.id, text }))
  assert.deepEqual(sent, [])
  await worker!.request('issues.comment', { id: todo.id, text: ' --method DELETE [a,b]\nsecond line ' })
  assert.deepEqual(sent, [{ body: '--method DELETE [a,b]\nsecond line' }])
  assert.ok(calls.some((c) => c.includes('issues/1/comments --method POST')))
  assert.ok(!calls.some((c) => c.includes('second line')))
})

test('a to-do becomes an issue once, in a repository of its project, and follows it', async () => {
  const issues = [gh(1)]
  const calls = await start(issues)
  await worker!.request('issues.connect', { repo: 'web' })
  const { repos } = (await worker!.request('issues.repos')) as { repos: { source: { id: string } }[] }
  const source = repos[0].source.id
  const made = (await worker!.request('todos.add', { text: 'Dark mode +web' })) as Todo
  await worker!.request('todos.update', { id: made.id, description: 'Please', notes: 'private' })
  const other = (await worker!.request('todos.add', { text: 'Elsewhere +api' })) as Todo
  await assert.rejects(() => worker!.request('issues.create', { id: other.id, source }), /connected to the to-do/)
  await assert.rejects(() => worker!.request('issues.create', { id: made.id, source: 'x' }), /connected to the to-do/)
  assert.equal(calls.filter((c) => c.includes('--method')).length, 0)

  // A look and a full read that find the new issue before its to-do holds it wait, and add no second to-do.
  let reads: Promise<unknown>[] = []
  whileMaking = async () => {
    reads = [worker!.request('issues.look'), worker!.request('issues.sync')]
    await new Promise((resolve) => setTimeout(resolve, 100))
  }
  assert.deepEqual(await worker!.request('issues.create', { id: made.id, source }), { number: 50, url: 'https://github.com/acme/web/issues/50' })
  await Promise.all(reads)
  assert.deepEqual(sent, [{ title: 'Dark mode', body: 'Please' }], 'notes stay here')
  const mine = (await list()).filter((t) => t.title === 'Dark mode')
  assert.deepEqual(mine.map((t) => [t.id, t.links]), [[made.id, ['https://github.com/acme/web/issues/50']]])
  await assert.rejects(() => worker!.request('issues.create', { id: made.id, source }), /already has an issue/)

  Object.assign(issues[1], { title: 'Dark theme', updated_at: new Date(Date.now() + 1000).toISOString() })
  await worker!.request('issues.sync')
  assert.equal((await list()).find((t) => t.id === made.id)?.title, 'Dark theme')
})

test('no answer to a new comment says to look before sending it again', async () => {
  await start([gh(1)])
  await worker!.request('issues.connect', { repo: 'web' })
  const [todo] = await list()
  const run = tools.run
  tools.run = async (tool, args, input) => (input === undefined ? run(tool, args) : fail('timed out'))
  await assert.rejects(() => worker!.request('issues.comment', { id: todo.id, text: 'Hi' }), /Look there before you send it again/)
})
