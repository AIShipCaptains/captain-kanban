import { mkdir, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { afterEach, assert, mockHost, mountWorker, test, type TestWorker } from 'orca/testing'
import { boardFiles } from './boardfile'
import * as workerModule from './worker'

let dir = ''
let worker: TestWorker | undefined
const logs: string[] = []
const row = (path: string, hostId: string | null = 'local') => ({ path, hostId })
const exclude = (git: string): Promise<string> => readFile(`${git}/info/exclude`, 'utf8')

async function clone(name: string): Promise<string> {
  dir ||= await mkdtemp(`${tmpdir()}/captain-test-`)
  const root = `${dir}/${name}`
  await mkdir(`${root}/.git/info`, { recursive: true })
  await writeFile(`${root}/.git/HEAD`, 'ref: refs/heads/main\n')
  return root
}

afterEach(async () => {
  await worker?.deactivate()
  worker = undefined
  logs.length = 0
  if (dir) await rm(dir, { recursive: true, force: true })
  dir = ''
})

test('a board file at the top of a clone is ignored in that clone only, once, after what its list already holds', async () => {
  const root = await clone('web')
  await writeFile(`${root}/.git/info/exclude`, 'mine')
  await writeFile(`${root}/untitled.captain`, '')
  await boardFiles((t) => logs.push(t))([row(`${root}/`)])
  const text = await exclude(`${root}/.git`)
  assert.match(text, /^mine\n# Captain Kanban: .+\n\?\*\.captain\n$/)
  await boardFiles((t) => logs.push(t))([row(root)])
  assert.equal(await exclude(`${root}/.git`), text)
  assert.equal(await readFile(`${root}/untitled.captain`, 'utf8'), '', 'the file itself is left alone')
  assert.deepEqual(logs, [])
})

test('nothing is written without a board file, for the large view folder, on another computer, or outside git', async () => {
  const plain = await clone('plain')
  await mkdir(`${plain}/.captain`, { recursive: true })
  const remote = await clone('remote')
  await writeFile(`${remote}/untitled.captain`, '')
  const loose = `${dir}/loose`
  await mkdir(loose, { recursive: true })
  await writeFile(`${loose}/untitled.captain`, '')
  await boardFiles((t) => logs.push(t))([row(plain), row(remote, 'ssh:1'), row(loose)])
  await assert.rejects(exclude(`${plain}/.git`))
  await assert.rejects(exclude(`${remote}/.git`))
  await assert.rejects(readFile(`${loose}/.git`, 'utf8'))
  assert.deepEqual(logs, [])
})

test('a file made later is found on a later look', async () => {
  const root = await clone('web')
  const look = boardFiles((t) => logs.push(t))
  await look([row(root)])
  await writeFile(`${root}/plan.captain`, '')
  await look([row(root)])
  assert.match(await exclude(`${root}/.git`), /\?\*\.captain/)
})

test('a worktree uses the list of its main checkout', async () => {
  const main = await clone('web')
  const own = `${main}/.git/worktrees/fix`
  await mkdir(own, { recursive: true })
  await writeFile(`${own}/HEAD`, 'ref: refs/heads/fix\n')
  await writeFile(`${own}/commondir`, '../..\n')
  await mkdir(`${dir}/fix`, { recursive: true })
  await writeFile(`${dir}/fix/.git`, `gitdir: ${own}\n`)
  await writeFile(`${dir}/fix/untitled.captain`, '')
  await boardFiles((t) => logs.push(t))([row(`${dir}/fix`)])
  assert.match(await exclude(`${main}/.git`), /\?\*\.captain/)
})

test('a folder that is gone is logged once and does not stop the others', async () => {
  const root = await clone('web')
  await writeFile(`${root}/untitled.captain`, '')
  const look = boardFiles((t) => logs.push(t))
  await look([row(`${dir}/gone`), row(root)])
  await look([row(`${dir}/gone`), row(root)])
  assert.equal(logs.length, 1)
  assert.match(await exclude(`${root}/.git`), /\?\*\.captain/)
})

test('opening the board, which lists the workspaces, keeps its file out of git', async () => {
  const root = await clone('web')
  await writeFile(`${root}/untitled.captain`, '')
  const workspaces = [{ id: 'wt1', kind: 'worktree', name: 'main', project: 'web', projectId: 'p1', path: root, branch: 'main', hostId: 'local' }]
  worker = await mountWorker(workerModule, { host: mockHost({ results: { 'workspace.list': { workspaces, truncated: false } } }) })
  await worker.request('workspaces.list')
  const deadline = Date.now() + 5000
  while (!(await exclude(`${root}/.git`).catch(() => '')).includes('?*.captain')) {
    if (Date.now() > deadline) assert.fail('the rule was not written')
    await new Promise((resolve) => setTimeout(resolve, 20))
  }
})
