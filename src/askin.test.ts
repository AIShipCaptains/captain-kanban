import { mkdir, mkdtemp, readdir, readFile, rm, symlink, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { afterEach, assert, mockHost, mountWorker, test, type TestWorker } from 'orca/testing'
import { answerAsks, parseAsk, type Ask } from './askin'
import { tools, type Ran } from './issuetools'
import type { Todo } from './model'
import * as workerModule from './worker'

const real = tools.run
const home = process.env.HOME
let worker: TestWorker | undefined
let dir = ''
afterEach(async () => {
  await worker?.deactivate()
  worker = undefined
  tools.run = real
  process.env.HOME = home
  if (dir) await rm(dir, { recursive: true, force: true })
  dir = ''
})

test('a request is JSON with an address; anything else is refused', () => {
  assert.deepEqual(parseAsk('{"url":" https://github.com/acme/web ","folder":"/code/web/"}'), { url: 'https://github.com/acme/web', folder: '/code/web' })
  assert.deepEqual(parseAsk('{"url":"acme/web"}'), { url: 'acme/web', folder: null })
  for (const bad of ['', 'nope', 'null', '[]', '{}', '{"url":""}', '{"url":5}', JSON.stringify({ url: 'x'.repeat(501) })]) assert.equal(parseAsk(bad), null, bad)
})

test('each request is answered once, and other files are left alone', async () => {
  dir = await mkdtemp(`${tmpdir()}/captain-ask-`)
  await writeFile(`${dir}/one.json`, '{"url":"acme/web"}')
  await writeFile(`${dir}/bad.json`, 'nope')
  await writeFile(`${dir}/notes.txt`, 'mine')
  await writeFile(`${dir}/secret`, '{"url":"acme/secret"}')
  await symlink(`${dir}/secret`, `${dir}/link.json`)
  const asked: Ask[] = []
  const connect = async (ask: Ask) => (asked.push(ask), { project: 'web', open: 2 })
  const counts = await Promise.all([answerAsks(connect, dir), answerAsks(connect, dir)])
  assert.equal(counts[0] + counts[1], 2)
  assert.deepEqual(asked, [{ url: 'acme/web', folder: null }])
  assert.deepEqual((await readdir(dir)).sort(), ['bad.answer', 'link.json', 'notes.txt', 'one.answer', 'secret'])
  assert.deepEqual(JSON.parse(await readFile(`${dir}/one.answer`, 'utf8')), { ok: true, project: 'web', open: 2 })
  assert.match(await readFile(`${dir}/bad.answer`, 'utf8'), /"ok":false/)
  assert.equal(await answerAsks(connect, `${dir}/missing`), 0)
  await writeFile(`${dir}/held.json`, '{"url":"acme/web"}')
  await mkdir(`${dir}/held.taken`, { recursive: true })
  assert.equal(await answerAsks(connect, dir), 0, 'another one is reading it')
})

test('a request left in the home folder connects the repository and brings its issues in, without writing to GitHub', async () => {
  if (process.platform === 'win32') return // os.homedir() does not read HOME there
  dir = await mkdtemp(`${tmpdir()}/captain-ask-`)
  process.env.HOME = dir
  const say = (out: unknown): Ran => ({ ok: true, missing: false, out: typeof out === 'string' ? out : JSON.stringify(out), err: '' })
  const calls: string[] = []
  tools.run = async (tool, args) => {
    const line = [tool, ...args].join(' ')
    calls.push(line)
    if (tool === 'git') return say('git@github.com:acme/web.git\n')
    if (args[0] === 'auth') return say('')
    if (line.endsWith(' user')) return say({ login: 'samr', name: 'Sam Reed' })
    if (line.includes('?state=open')) return say([{ number: 1, title: 'Bug 1', body: '', state: 'open', html_url: 'https://github.com/acme/web/issues/1', labels: ['size: S', 'priority: high'], assignees: [], updated_at: new Date().toISOString() }])
    return say([])
  }
  const row = { id: 'w', kind: 'worktree', name: 'main', project: 'Website', projectId: 'p', path: '/code/web', branch: 'main', hostId: null }
  worker = await mountWorker(workerModule, { host: mockHost({ results: { 'workspace.list': { workspaces: [row], truncated: false } } }) })
  const folder = `${dir}/.captain-kanban/connect`
  await mkdir(folder, { recursive: true })
  await writeFile(`${folder}/web.json`, '{"url":"https://github.com/acme/web","folder":"/code/web/src"}')
  let text = ''
  for (const end = Date.now() + 9_000; !text && Date.now() < end; ) {
    await new Promise((resolve) => setTimeout(resolve, 100))
    text = await readFile(`${folder}/web.answer`, 'utf8').catch(() => '')
  }
  assert.deepEqual(JSON.parse(text), { ok: true, project: 'web', open: 1 })
  const todos = (await worker.request('todos.list', { filter: 'all' })) as Todo[]
  assert.deepEqual(todos.map((t) => [t.title, t.project, t.size, t.priority]), [['Bug 1', 'web', 's', 'high']])
  const projects = (await worker.request('projects.list')) as { name: string; repo: string | null }[]
  assert.equal(projects.find((p) => p.name === 'web')?.repo, 'Website', 'the board follows the repository open in Orca')
  assert.ok(!calls.some((c) => c.includes('--method')), 'only reads')
})
