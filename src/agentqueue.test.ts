import { assert, test } from 'orca/testing'
import { columnPrompt, nextUp, parsePilot, parseRuns, stateFrom, tidyRuns, workspaceName, type Run } from './agentqueue'
import { landing, landTodos, parseColumns } from './columns'
import type { Session, Status, Todo } from './model'

const card = (id: string, status: Status = 'queued', order = 0): Todo => ({ id, ref: id.toUpperCase(), title: id, status, order, sessions: [], links: [], description: '', notes: '', tags: [], project: 'Web' }) as unknown as Todo
const run = (state: Run['state'], more: Partial<Run> = {}): Run => ({ computer: 'studio', computerName: 'Studio', workspaceId: null, workspace: '', branch: null, agent: 'claude', state, note: null, at: 1, auto: true, ...more })

test('cards start in the column’s order, only once asked, and never more than the limit', () => {
  const todos = [card('b', 'queued', 2), card('a', 'queued', 1), card('file', 'queued', 0), card('c', 'queued', 3), card('w', 'doing')]
  const runs = { a: run('asked'), b: run('asked'), c: run('asked'), w: run('working') }
  const ids = (max: number, more = {}): string[] => nextUp(todos, { ...runs, ...more }, max, 'studio').map((t) => t.id)
  assert.deepEqual(ids(1), [])
  assert.deepEqual(ids(3), ['a', 'b'])
  assert.deepEqual(ids(2, { w: run('waiting') }), ['a'], 'one that waits for a person holds its place')
  assert.deepEqual(ids(2, { w: run('done') }), ['a', 'b'])
  assert.deepEqual(ids(1, { w: run('working', { auto: false }) }), ['a'], 'one started by hand takes no place')
})

test('a run goes with its to-do, and with the column unless it had started', () => {
  const runs = { gone: run('asked'), back: run('asked'), failed: run('failed'), works: run('working'), done: run('done') }
  const todos = [card('back', 'ready'), card('failed'), card('works', 'doing'), card('done', 'done')]
  assert.deepEqual(Object.keys(tidyRuns(runs, todos)), ['failed', 'works'])
  const same = { works: run('working') }
  assert.equal(tidyRuns(same, todos), same)
})

test('the state follows the session: done counts unless the agent failed, whatever column the to-do is in', () => {
  const session = (state: string): Session => ({ state }) as Session
  assert.equal(stateFrom(undefined), null)
  assert.equal(stateFrom(session('working')), 'working')
  assert.equal(stateFrom(session('blocked')), 'waiting')
  assert.equal(stateFrom(session('done')), 'done')
  assert.equal(stateFrom({ state: 'done', failed: true } as Session), 'stopped')
})

test('what is stored or shared is checked', () => {
  assert.deepEqual(parsePilot(null), { paused: false, why: null, runner: '', runnerName: '', agent: 'claude', max: 2 })
  assert.equal(parsePilot({ agent: 'x; rm -rf ~', max: 90 }).agent, 'claude')
  assert.equal(parsePilot({ max: 90 }).max, 2)
  assert.deepEqual(parseRuns({ a: { state: 'nope', agent: 'claude' }, b: { state: 'asked', agent: '../x' } }), {})
})

test('a workspace is named by the address and title, and the rules come before the card', () => {
  assert.equal(workspaceName({ ref: 'WEB-12', title: 'Ação: fix “login” $(rm -rf ~) on every single page we have' }), 'web-12-acao-fix-login-rm-rf-on-every-sin')
  assert.equal(workspaceName({ ref: '', title: '✨' }), 'to-do')
  const text = columnPrompt(card('web-1'))
  assert.ok(text.indexOf('Do not push, merge, deploy') > 0 && text.indexOf('Do not push') < text.indexOf('The card:'))
})

test('the column shows only when turned on, and turning it off moves its to-dos to Ready', () => {
  assert.equal(landing(parseColumns(null), 'queued'), 'ready')
  const on = parseColumns({ agents: true, hidden: ['ready', 'queued'] })
  assert.deepEqual([landing(on, 'queued'), landing(on, 'ready'), on.hidden], ['queued', 'backlog', ['ready']])
  assert.equal(landing(parseColumns({ agents: true, hidden: ['backlog', 'ready'] }), 'ready'), 'doing', 'never lands with agents by itself')
  assert.equal(landTodos([card('a')], parseColumns(null))[0].status, 'ready')
})
