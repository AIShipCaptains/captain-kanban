import { mkdir, mkdtemp, readdir, rm, symlink, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { afterEach, assert, mockHost, mountWorker, test, type MockHost, type TestWorker } from 'orca/testing'
import { PILOT_KEY, RUNS_KEY, type Pilot, type Runs } from './agentqueue'
import { tools } from './issuetools'
import type { Todo } from './model'
import * as workerModule from './worker'

let workers: TestWorker[] = []
let root = ''
/** What Orca's own command line was asked. */
let ran: (readonly string[])[] = []
const real = tools.run
afterEach(async () => {
  for (const w of workers) await w.deactivate()
  workers = []
  ran = []
  tools.run = real
  if (root) await rm(root, { recursive: true, force: true })
  root = ''
})

type Made = { name: string; prompt: string; projectId: string }
/** One computer with the Git project `web`; each workspace made there is listed from then on. */
const computer = (options: { fail?: string; open?: boolean; disk?: string; unnamed?: boolean; storage?: Record<string, unknown> } = {}): MockHost => {
  // Set for each computer: other test files put the real one back after every test.
  tools.run = async (tool, args) => (tool === 'orca' && ran.push(args), { ok: true, missing: false, out: '', err: '' })
  const rows: unknown[] = options.open ? [{ id: 'main', kind: 'worktree', name: 'main', project: 'web', projectId: 'p1', path: '/nowhere/web', branch: 'relaunch', hostId: null }] : []
  let n = 0
  return mockHost({
    ...(options.storage ? { storage: options.storage } : {}),
    results: {
      'workspace.list': () => ({ workspaces: rows, truncated: false }),
      'project.list': { projects: [{ id: 'p1', name: 'web', kind: 'git', hostId: null, path: '/nowhere/web' }], truncated: false },
      'agents.list': { agents: [], truncated: false },
      'notifications.show': { delivered: true },
      'agent.launch': { terminalId: 'term_hand' },
      'workspace.create': (input: Made) => {
        if (options.fail) throw new Error(options.fail)
        n++
        rows.push({ id: `w${n}`, kind: 'worktree', name: input.name, project: 'web', projectId: 'p1', path: `${options.disk ?? '/nowhere'}/${n}`, branch: input.name, hostId: null })
        return { workspaceId: `w${n}`, ...(options.unnamed ? {} : { terminalId: `term_${n}` }) }
      }
    }
  } as never)
}
const mount = async (host: MockHost): Promise<TestWorker> => {
  const w = await mountWorker(workerModule, { host })
  workers.push(w)
  return w
}
const runsOf = (w: TestWorker): Runs => (w.host.data().storage[RUNS_KEY] ?? {}) as Runs
const pilotOf = (w: TestWorker): Pilot => w.host.data().storage[PILOT_KEY] as Pilot
const made = (w: TestWorker): Made[] => w.host.callsOf('workspace.create') as unknown as Made[]
const until = async (what: string, ok: () => boolean | Promise<boolean>): Promise<void> => {
  for (let i = 0; i < 160; i++) {
    if (await ok()) return
    await new Promise((r) => setTimeout(r, 50))
  }
  assert.fail(`never: ${what}`)
}
const quiet = (): Promise<void> => new Promise((r) => setTimeout(r, 700))
const add = async (w: TestWorker, text: string): Promise<string> => ((await w.request('todos.add', { text })) as Todo).id
const statusOf = async (w: TestWorker, id: string): Promise<string | undefined> => ((await w.request('todos.list', { filter: 'all' })) as Todo[]).find((t) => t.id === id)?.status
const ended = (n: number, outcome: 'success' | 'failure' = 'success') => ({ workspaceId: `w${n}`, paneKey: `p${n}`, terminalId: `term_${n}`, state: 'done' as const, receivedAt: 1, mainAgent: { state: 'done' as const, stateStartedAt: 1, outcome } })

test('to-dos given to agents get one each, up to the limit, and the next starts when one is done', async () => {
  const w = await mount(computer())
  const ids = [await add(w, 'One +Web'), await add(w, 'Two +Web')]
  await w.request('agents.set', { max: 1 })
  for (const id of ids) await w.request('agents.give', { id })
  await until('the first started', () => runsOf(w)[ids[0]]?.state === 'working')
  await quiet()
  assert.equal(made(w).length, 1)
  assert.equal(made(w)[0].projectId, 'p1')
  assert.match(made(w)[0].prompt, /Do not push, merge, deploy[\s\S]*One/)
  assert.equal(await statusOf(w, ids[0]), 'doing')
  assert.equal(await statusOf(w, ids[1]), 'ready')
  await w.emit('agent.status.changed', ended(1))
  await until('the second started', () => runsOf(w)[ids[1]]?.state === 'working')
  assert.equal(await statusOf(w, ids[0]), 'review')
  assert.equal(runsOf(w)[ids[0]].state, 'done')
  assert.deepEqual(w.refusals, [])
})

test('an agent Orca names no terminal for is found by its workspace: by its event, and by looking when that was missed', async () => {
  const w = await mount(computer({ unnamed: true }))
  const ids = [await add(w, 'One +Web'), await add(w, 'Two +Web')]
  await w.request('agents.set', { max: 1 })
  for (const id of ids) await w.request('agents.give', { id })
  await until('the first started', () => runsOf(w)[ids[0]]?.state === 'working')
  await w.emit('agent.status.changed', ended(1))
  await until('the second started', () => runsOf(w)[ids[1]]?.state === 'working')
  assert.equal(await statusOf(w, ids[0]), 'review')
  assert.equal(runsOf(w)[ids[0]].state, 'done')
  w.host.respond('agents.list', { agents: [{ terminalId: 'term_2', title: null, agent: 'claude', state: 'done', stateStartedAt: 1 }], truncated: false })
  await until('the second is done', () => runsOf(w)[ids[1]].state === 'done')
  assert.equal(await statusOf(w, ids[1]), 'review')
})

test('with In review hidden a finished card stays, marked done; one that failed is marked stopped', async () => {
  const w = await mount(computer())
  const ids = [await add(w, 'One +Web'), await add(w, 'Two +Web')]
  await w.request('columns.set', { hidden: ['backlog', 'review'] })
  await w.request('agents.set', { max: 1 })
  for (const id of ids) await w.request('agents.give', { id })
  await until('the first started', () => runsOf(w)[ids[0]]?.state === 'working')
  await w.emit('agent.status.changed', ended(1))
  await until('the second started', () => runsOf(w)[ids[1]]?.state === 'working')
  await w.emit('agent.status.changed', ended(2, 'failure'))
  await until('the second stopped', () => runsOf(w)[ids[1]].state === 'stopped')
  assert.deepEqual([runsOf(w)[ids[0]].state, await statusOf(w, ids[0]), await statusOf(w, ids[1])], ['done', 'doing', 'doing'])
})

test('nothing starts while paused, or once taken back or taken up by a person', async () => {
  const w = await mount(computer())
  const id = await add(w, 'One +Web')
  await w.request('todos.move', { id, status: 'review' })
  await w.request('agents.set', { paused: true })
  await w.request('agents.give', { id })
  await quiet()
  assert.equal(await statusOf(w, id), 'ready', 'it waits in Ready')
  assert.equal(made(w).length, 0)
  assert.equal(runsOf(w)[id].state, 'asked')
  await w.request('agents.take', { id })
  assert.ok(!runsOf(w)[id])
  await w.request('agents.give', { id })
  await w.request('todos.update', { id, status: 'doing' })
  await until('the ask is gone', () => !runsOf(w)[id])
  await w.request('agents.set', { paused: false })
  await quiet()
  assert.equal(made(w).length, 0)
  await w.request('agents.give', { id })
  await until('it started', () => runsOf(w)[id]?.state === 'working')
  await assert.rejects(w.request('agents.give', { id }), /already on it/)
  await assert.rejects(w.request('agents.take', { id }), /has started/)
  await assert.rejects(w.request('todos.move', { id, status: 'queued' }), /status must be/)
})

test('with Ready hidden a to-do waits in the column beside it', async () => {
  const w = await mount(computer())
  const id = await add(w, 'One +Web')
  await w.request('columns.set', { hidden: ['backlog', 'ready'] })
  await w.request('agents.give', { id })
  await until('it started', () => runsOf(w)[id]?.state === 'working')
})

test('a card with no project waits with the reason; Orca refusing pauses the line', async () => {
  const w = await mount(computer({ fail: 'No disk space' }))
  const [loose, web] = [await add(w, 'Loose'), await add(w, 'One +Web')]
  await w.request('agents.give', { id: loose })
  await until('it failed', () => runsOf(w)[loose]?.state === 'failed')
  assert.match(runsOf(w)[loose].note ?? '', /project first/)
  assert.equal(pilotOf(w)?.paused ?? false, false)
  await w.request('agents.give', { id: web })
  await until('paused', () => pilotOf(w)?.paused === true)
  assert.equal(runsOf(w)[web].note, 'No disk space')
  assert.equal(made(w).length, 1, 'never tried again by itself')
})

test('a start cut off by a restart is reported, not repeated', async () => {
  const host = computer()
  const w = await mount(host)
  const id = await add(w, 'One +Web')
  await w.request('agents.set', { paused: true })
  await w.request('agents.give', { id })
  const run = runsOf(w)[id]
  await w.deactivate()
  workers = []
  const stored = host.data().storage
  const next = computer({ storage: { ...stored, [RUNS_KEY]: { [id]: { ...run, state: 'starting' } }, [PILOT_KEY]: { ...pilotOf(w), paused: false } } })
  const again = await mount(next)
  await until('reported', () => runsOf(again)[id]?.state === 'failed')
  await quiet()
  assert.equal(made(again).length, 0)
})

test('two computers: only the chosen one starts cards, and one asks the other to start in its workspace', async () => {
  root = await mkdtemp(`${tmpdir()}/captain-agents-`)
  await mkdir(`${root}/shared`, { recursive: true })
  const [studio, laptop] = [computer({ open: true }), computer()]
  /** One at a time, as they share this process: `host` starts, syncs, does `work` and syncs again. */
  const at = async <T>(host: MockHost, work: (w: TestWorker) => Promise<T>): Promise<T> => {
    const w = await mount(host)
    await w.request('share.start', { folder: `${root}/shared` })
    const out = await work(w)
    await w.request('share.now')
    await w.deactivate()
    workers = []
    return out
  }
  const { queued, hand, id } = await at(studio, async (w) => ({
    queued: await add(w, 'One +Web'),
    hand: await add(w, 'Two +Web'),
    id: ((await w.request('agents.status')) as { me: { id: string } }).me.id
  }))
  await at(laptop, async (w) => {
    await w.request('agents.set', { runner: id })
    await w.request('agents.give', { id: queued })
    const list = (await w.request('workspaces.list')) as { elsewhere: { id: string; computer: string; branch: string }[] }
    assert.deepEqual(list.elsewhere.map((x) => [x.id, x.computer, x.branch]), [['main', id, 'relaunch']])
    await w.request('todos.start', { id: hand, workspaceId: 'main', agent: 'claude', computer: id })
    await quiet()
    assert.equal(made(w).length + w.host.callsOf('agent.launch').length, 0, 'the laptop starts nothing')
    assert.deepEqual([runsOf(w)[queued].state, runsOf(w)[hand].state], ['asked', 'asked'])
  })
  await at(studio, async (w) => {
    await until('the studio started both', () => runsOf(w)[queued]?.state === 'working' && runsOf(w)[hand]?.state === 'working')
    assert.equal(made(w).length, 1)
    assert.deepEqual(w.host.callsOf('agent.launch').map((c) => (c as { workspaceId: string }).workspaceId), ['main'])
    await quiet()
  })
  await at(laptop, async (w) => {
    assert.deepEqual([await statusOf(w, queued), await statusOf(w, hand)], ['doing', 'doing'])
    assert.deepEqual([runsOf(w)[queued].state, runsOf(w)[hand].state], ['working', 'working'])
    await quiet()
    assert.equal(made(w).length, 0)
  })
})

test('an agent that asks needs you, with its question on the to-do; its answer brings it back, and its report stays', async () => {
  root = await mkdtemp(`${tmpdir()}/captain-report-`)
  await mkdir(`${root}/1`, { recursive: true })
  const w = await mount(computer({ disk: root }))
  const id = await add(w, 'One +Web')
  await w.request('agents.give', { id })
  await until('it started', () => runsOf(w)[id]?.state === 'working')
  await until('grouped', () => ran.length === 1)
  assert.deepEqual(ran[0].slice(0, 2).concat(ran[0].slice(4)), ['worktree', 'set', '--worktree', `path:${root}/1`, '--parent-worktree', 'path:/nowhere/web', '--json'])
  const event = (state: 'working' | 'done') => ({ ...ended(1), state, mainAgent: { state, stateStartedAt: 1, ...(state === 'done' ? { outcome: 'success' as const } : {}) } })

  await writeFile(`${root}/1/.captain-report.md`, 'Status: question\nDraft them now?')
  await w.emit('agent.status.changed', event('done'))
  await until('it asks', () => runsOf(w)[id].state === 'waiting')
  assert.deepEqual([runsOf(w)[id].report, runsOf(w)[id].asks], ['Draft them now?', true])
  await until('back in progress', async () => (await statusOf(w, id)) === 'doing')
  await until('told', () => w.host.callsOf('notifications.show').length === 1)
  assert.match(JSON.stringify(w.host.callsOf('notifications.show')[0]), /Needs you: [^"]*One.*Draft them now/)
  await until('the file is gone', async () => !(await readdir(`${root}/1`)).length)
  await w.request('agents.set', { max: 2 })
  await quiet()
  assert.equal(runsOf(w)[id].state, 'waiting', 'looking again changes nothing')

  await w.emit('agent.status.changed', event('working'))
  await until('it goes on', () => runsOf(w)[id].state === 'working')
  assert.equal(runsOf(w)[id].report, null)
  await writeFile(`${root}/1/.captain-report.md`, 'Status: done\nTwo pages drafted.')
  await w.request('agents.set', { notify: false })
  await w.emit('agent.status.changed', event('done'))
  await until('it is done', () => runsOf(w)[id].report === 'Two pages drafted.')
  assert.deepEqual([runsOf(w)[id].state, await statusOf(w, id)], ['done', 'review'])
  await w.request('todos.move', { id, status: 'done' })
  await quiet()
  assert.equal(runsOf(w)[id].report, 'Two pages drafted.')
  assert.equal(w.host.callsOf('notifications.show').length, 1, 'turned off on this computer')
  assert.deepEqual(w.refusals, [])
})

test('a report that is a link to another file is not read', async () => {
  root = await mkdtemp(`${tmpdir()}/captain-link-`)
  await mkdir(`${root}/1`, { recursive: true })
  await writeFile(`${root}/secret`, 'Status: done\nsecret')
  await symlink(`${root}/secret`, `${root}/1/.captain-report.md`)
  const w = await mount(computer({ disk: root }))
  const id = await add(w, 'One +Web')
  await w.request('agents.give', { id })
  await until('it started', () => runsOf(w)[id]?.state === 'working')
  await w.emit('agent.status.changed', ended(1))
  await until('it is done', () => runsOf(w)[id].state === 'done')
  assert.equal(runsOf(w)[id].report, null)
})

test('what an agent left to do becomes to-dos on a click, or by itself when that is on, and never twice', async () => {
  root = await mkdtemp(`${tmpdir()}/ck-left-`)
  const w = await mount(computer({ disk: root }))
  const all = async (): Promise<Todo[]> => (await w.request('todos.list', { filter: 'all' })) as Todo[]
  const finish = async (n: number, text: string): Promise<string> => {
    const id = await add(w, `Job ${n} +Web`)
    await w.request('agents.give', { id })
    await until('it started', () => runsOf(w)[id]?.state === 'working')
    await mkdir(`${root}/${n}`, { recursive: true })
    await writeFile(`${root}/${n}/.captain-report.md`, `Status: done\nDrafted.\n\n## Follow-ups\n${text}`)
    await w.emit('agent.status.changed', ended(n))
    await until('its report is read', () => Boolean(runsOf(w)[id]?.report))
    return id
  }
  const first = await finish(1, '- Read it #now +API. It must be right.\n- Ship it')
  await quiet()
  assert.equal((await all()).length, 1, 'off: nothing is added by itself')
  assert.deepEqual(await w.request('agents.followUp', { id: first, index: 1 }), { added: 1 })
  assert.deepEqual(await w.request('agents.followUp', { id: first }), { added: 1 })
  assert.deepEqual(await w.request('agents.followUp', { id: first }), { added: 0 })
  const read = (await all()).find((t) => t.title === 'Read it #now +API')
  assert.deepEqual([read?.status, read?.project, read?.tags], ['backlog', 'Web', []])
  assert.match(read?.description ?? '', /^Read it #now \+API\. It must be right\.\n\nLeft over from WEB-1 Job 1\.$/)
  const shipped = (await all()).find((t) => t.title === 'Ship it')!
  await w.request('todos.update', { id: read!.id, title: 'Have Ana check it' })
  await w.request('todos.remove', { id: shipped.id })
  assert.deepEqual(await w.request('agents.followUp', { id: first }), { added: 0 }, 'renamed or deleted, neither comes back')
  await w.request('agents.set', { follow: true })
  await finish(2, '- Ship it\n- Tell people')
  await until('it was added', async () => (await all()).some((t) => t.title === 'Tell people'))
  assert.equal((await all()).filter((t) => t.title === 'Ship it').length, 1)
  await assert.rejects(w.request('agents.followUp', { id: first, index: -1 }), /index/)
})

test('a follow-up added by an older version is noted at the start, so it can be renamed', async () => {
  const run = { computer: '', state: 'done', agent: 'claude', auto: true, at: 5, report: 'Done.\n\n## Left\n- Ship it' }
  const before = await mount(computer())
  const [job, ship] = [await add(before, 'Job +Web'), await add(before, 'Ship it +Web')]
  const w = await mount(computer({ storage: { ...before.host.data().storage, [RUNS_KEY]: { [job]: run } } }))
  await until('it is noted', () => runsOf(w)[job]?.added?.[0] === 'Ship it')
  assert.equal(runsOf(w)[job].at, 5)
  await w.request('todos.update', { id: ship, title: 'Release on Friday' })
  assert.deepEqual(await w.request('agents.followUp', { id: job }), { added: 0 })
})
