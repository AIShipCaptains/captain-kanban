import { mkdir, mkdtemp, readdir, readFile, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import type { JsonValue } from 'orca'
import { afterEach, assert, mockHost, mountWorker, test, type MockHost, type TestWorker } from 'orca/testing'
import { place } from './faces'
import { tools, type Ran } from './issuetools'
import type { Todo } from './model'
import type { Project } from './projects'
import * as workerModule from './worker'

const real = tools.run
let worker: TestWorker | undefined
let root = ''
afterEach(async () => {
  await worker?.deactivate()
  worker = undefined
  tools.run = real
  if (root) await rm(root, { recursive: true, force: true })
})

const say = (out: unknown): Ran => ({ ok: true, missing: false, out: typeof out === 'string' ? out : JSON.stringify(out), err: '' })
/** One computer: its own Orca storage, with `repo` open at `path`. */
const computer = (path?: string, context: JsonValue = null): MockHost => {
  const row = { id: 'identity:wt2:local:2b20a134-f161-4c04-b8b8-bb4c51c6b9d7', kind: 'worktree', name: 'relaunch', project: 'web', projectId: 'web', path: path ?? '', branch: 'main', hostId: null }
  return mockHost({ results: { 'workspace.list': { workspaces: path ? [row] : [], truncated: false }, 'workspace.readContext': () => context } as never })
}
/** `host` runs alone, syncs, does `work`, and syncs again. */
async function at(host: MockHost, work?: (w: TestWorker) => Promise<unknown>): Promise<void> {
  worker = await mountWorker(workerModule, { host })
  await worker.request('share.start', { folder: `${root}/shared` })
  if (work) {
    await work(worker)
    await worker.request('share.now')
  }
  await worker.deactivate()
  worker = undefined
}
const todosOf = async (host: MockHost): Promise<Todo[]> => {
  let out: Todo[] = []
  await at(host, async (w) => (out = (await w.request('todos.list', { filter: 'all' })) as Todo[]))
  return out
}
const projectsOf = async (host: MockHost): Promise<Project[]> => {
  let out: Project[] = []
  await at(host, async (w) => (out = (await w.request('projects.list')) as Project[]))
  return out
}
const make = async (): Promise<void> => {
  root = await mkdtemp(`${tmpdir()}/captain-share-`)
  await mkdir(`${root}/shared`, { recursive: true })
}
const essence = (todos: Todo[]) => todos.map((t) => [t.ref, t.title, t.status, t.project]).sort()

test('an empty computer gets the other one’s board, and changes go both ways', async () => {
  await make()
  const [studio, laptop] = [computer(), computer()]
  await at(studio, async (w) => {
    await w.request('todos.add', { text: 'Fix login +Web' })
    await w.request('todos.add', { text: 'Ship it +Web' })
    await w.request('notes.add', { body: '# Plan' })
    await w.request('links.add', { url: 'example.com/staging', title: 'Staging', project: 'web' })
  })
  const got = await todosOf(laptop)
  assert.deepEqual(essence(got), [['WEB-1', 'Fix login', 'ready', 'Web'], ['WEB-2', 'Ship it', 'ready', 'Web']])
  await at(laptop, async (w) => {
    assert.equal(((await w.request('notes.list')) as unknown[]).length, 1)
    const [link] = (await w.request('links.list', { project: 'Web' })) as { id: string; project: string; url: string }[]
    assert.deepEqual([link.project, link.url], ['Web', 'https://example.com/staging'])
    await w.request('links.update', { id: link.id, title: 'Test site' })
    await w.request('todos.update', { id: got[0].id, status: 'doing' })
    await w.request('todos.remove', { id: got[1].id })
    await w.request('todos.add', { text: 'From the laptop +Web' })
  })
  await at(studio, async (w) => {
    const links = async (): Promise<{ id: string; title: string; project: string | null }[]> => (await w.request('links.list')) as { id: string; title: string; project: string | null }[]
    assert.deepEqual((await links()).map((l) => [l.title, l.project]), [['Test site', 'Web']])
    await w.request('projects.update', { name: 'Web', rename: 'Site' })
    assert.equal((await links())[0].project, 'Site')
    await w.request('projects.update', { name: 'Site', rename: 'Web' })
    await assert.rejects(w.request('links.add', { url: 'javascript:alert(1)' }), /Only web addresses/)
    await assert.rejects(w.request('links.add', { url: 'example.com', project: 'Nope' }), /no project named Nope/)
    await w.request('links.remove', { id: (await links())[0].id })
  })
  await at(laptop, async (w) => assert.deepEqual(await w.request('links.list'), []))
  const back = await todosOf(studio)
  assert.equal(back.length, 2)
  assert.deepEqual(essence(back), essence(await todosOf(laptop)))
  assert.equal(back.find((t) => t.id === got[0].id)?.status, 'doing')
})

test('boards filled apart are put together with one address each', async () => {
  await make()
  const [a, b] = [computer(), computer()]
  await at(a)
  worker = await mountWorker(workerModule, { host: b })
  await worker.request('todos.add', { text: 'Mine +Web' })
  await worker.deactivate()
  await rm(`${root}/shared`, { recursive: true, force: true })
  await mkdir(`${root}/shared`, { recursive: true })
  await at(a, (w) => w.request('todos.add', { text: 'Theirs +Web' }))
  await at(b)
  await at(a)
  const [one, two] = [await todosOf(a), await todosOf(b)]
  assert.equal(one.length, 2)
  assert.equal(new Set(one.map((t) => t.ref)).size, 2)
  assert.deepEqual(essence(one), essence(two))
})

test('one issue read on both computers stays one to-do', async () => {
  await make()
  const issue = { number: 1, title: 'Bug', body: '', state: 'open', html_url: 'https://github.com/acme/web/issues/1', labels: [], assignees: [] }
  tools.run = async (tool, args) => {
    const line = [tool, ...args].join(' ')
    if (tool === 'git') return say('git@github.com:acme/web.git\n')
    if (line.includes('state=open')) return say([issue])
    if (line.endsWith(' user')) return say({ login: 'sam', name: 'Sam' })
    return say([])
  }
  const [a, b] = [computer('/a/web'), computer('/b/web')]
  for (const host of [a, b]) {
    worker = await mountWorker(workerModule, { host })
    await worker.request('issues.connect', { repo: 'web' })
    await worker.deactivate()
  }
  await at(a), await at(b), await at(a)
  assert.equal((await todosOf(a)).length, 1)
  await at(b, (w) => w.request('issues.sync'))
  assert.equal((await todosOf(b)).length, 1)
})

test('a folder on one computer stays there: edits reach its files, deleting the project elsewhere leaves them', async () => {
  await make()
  await mkdir(`${root}/files`, { recursive: true })
  const [studio, laptop] = [computer(), computer()]
  await at(studio, async (w) => {
    await w.request('projects.add', { name: 'Web' })
    await w.request('projects.connect', { name: 'Web', path: `${root}/files` })
    await w.request('todos.add', { text: 'Fix login +Web' })
  })
  await at(studio)
  const read = async (): Promise<string> => (await Promise.all((await readdir(`${root}/files`)).filter((n) => n.endsWith('.md')).map((n) => readFile(`${root}/files/${n}`, 'utf8')))).join('')
  assert.match(await read(), /Fix login/)
  assert.equal((await projectsOf(laptop))[0].folder, null)
  await at(laptop, async (w) => {
    const [todo] = (await w.request('todos.list', {})) as Todo[]
    await w.request('todos.update', { id: todo.id, title: 'Fix the login' })
    await w.request('projects.update', { name: 'Web', rename: 'Shop' })
  })
  await at(studio)
  assert.deepEqual((await projectsOf(studio)).map((p) => [p.name, p.folder !== null]), [['Shop', true]])
  assert.match(await read(), /Fix the login/)
  await at(laptop, (w) => w.request('projects.remove', { name: 'Shop' }))
  await at(studio)
  assert.deepEqual(await projectsOf(studio), [])
  assert.match(await read(), /Fix the login/)
})

test('a hidden column empties into the one beside it, here and on the other computer', async () => {
  await make()
  const [a, b] = [computer(), computer()]
  await at(a, async (w) => {
    await w.request('todos.add', { text: 'One' })
    await w.request('columns.set', { hidden: ['ready'], names: { doing: 'At sea' } })
    await w.request('todos.add', { text: 'Two' })
  })
  assert.deepEqual((await todosOf(a)).map((t) => t.status), ['backlog', 'backlog'])
  await at(b, (w) => w.request('todos.add', { text: 'Three' }))
  assert.deepEqual((await todosOf(b)).map((t) => t.status), ['backlog', 'backlog', 'backlog'])
})

test('the other computer’s open workspace is named with its project', async () => {
  await make()
  await at(computer('/a/web'))
  const laptop = computer(undefined, { workspaceId: 'identity:wt2:runtime:9:2b20a134-f161-4c04-b8b8-bb4c51c6b9d7', branch: 'main', displayName: 'relaunch', terminals: [] })
  worker = await mountWorker(workerModule, { host: laptop })
  assert.deepEqual(((await worker.request('workspaces.list')) as { here: unknown }).here, { name: 'relaunch', branch: 'main', project: null, computer: null, known: false })
  await worker.request('share.start', { folder: `${root}/shared` })
  const { here } = (await worker.request('workspaces.list')) as { here: { project: string; known: boolean } }
  assert.deepEqual([here.project, here.known], ['web', true])
})

test('a missing folder is refused, a broken file is skipped, and stopping keeps the to-dos', async () => {
  await make()
  const host = computer()
  await writeFile(`${root}/shared/captain-bad.json`, '{"captain":1,"id":"bad","reco')
  await at(host, (w) => w.request('todos.add', { text: 'Keep me' }))
  worker = await mountWorker(workerModule, { host })
  await assert.rejects(() => worker!.request('share.start', { folder: `${root}/no/where` }), /Folder not found/)
  await worker.request('share.stop')
  assert.equal(((await worker.request('todos.list', {})) as Todo[]).length, 1)
  assert.equal(((await worker.request('share.status')) as { share: unknown }).share, null)
})

test('a computer that stops sharing and starts again is still one computer', async () => {
  await make()
  const studio = computer()
  await at(studio, async (w) => {
    await w.request('todos.add', { text: 'Fix login +Web' })
    await w.request('share.now')
    await w.request('share.stop')
    await w.request('share.start', { folder: `${root}/shared` })
  })
  assert.equal((await readdir(`${root}/shared`)).length, 1)
  assert.equal((await todosOf(studio)).length, 1)
})

test('a bot’s picture goes along to the other computer, and goes away with the bot', async () => {
  await make()
  const was = place.root
  const [studio, laptop] = [computer(), computer()]
  const seen = async (): Promise<unknown> => {
    let out: unknown
    await at(laptop, async (w) => (out = await w.request('bots.faces')))
    return Object.keys((out as { faces: Record<string, string> }).faces)
  }
  try {
    place.root = `${root}/bots`
    await mkdir(`${root}/bots/ada`, { recursive: true })
    await writeFile(`${root}/bots/ada/bot.json`, JSON.stringify({ id: 'b1', avatar: 'upload:1' }))
    await writeFile(`${root}/bots/ada/avatar.png`, Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAIAAAACCAYAAABytg0kAAAAE0lEQVR4nGP4z8DwH4QZwAQQAABCzwX7egQgQwAAAABJRU5ErkJggg==', 'base64'))
    await at(studio)
    place.root = `${root}/none`
    assert.deepEqual(await seen(), ['b1'])
    await at(studio)
    assert.deepEqual(await seen(), [])
  } finally {
    place.root = was
  }
})
