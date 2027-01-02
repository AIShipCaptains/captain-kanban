import { assert, test } from 'orca/testing'
import { columnPrompt, firstLine, followUps, isFollowed, noteFollowed, nextUp, parsePilot, parseReport, parseRuns, reportBody, stateFrom, tidyRuns, workspaceName, type Run } from './agentqueue'
import { landing, parseColumns } from './columns'
import { parseTodos, type Session, type Status, type Todo } from './model'

const card = (id: string, status: Status = 'ready', order = 0): Todo => ({ id, ref: id.toUpperCase(), title: id, status, order, sessions: [], links: [], description: '', notes: '', tags: [], project: 'Web' }) as unknown as Todo
const run = (state: Run['state'], more: Partial<Run> = {}): Run => ({ computer: 'studio', computerName: 'Studio', workspaceId: null, workspace: '', branch: null, agent: 'claude', state, note: null, at: 1, auto: true, report: null, asks: false, bot: null, task: null, chat: null, choices: [], answered: 0, added: [], ...more })

test('to-dos start in their order, only once asked, and never more than the limit', () => {
  const todos = [card('b', 'ready', 2), card('a', 'ready', 1), card('file', 'ready', 0), card('c', 'ready', 3), card('w', 'doing')]
  const runs = { a: run('asked'), b: run('asked'), c: run('asked'), w: run('working') }
  const ids = (max: number, more = {}): string[] => nextUp(todos, { ...runs, ...more }, max, 'studio').map((t) => t.id)
  assert.deepEqual(ids(1), [])
  assert.deepEqual(ids(3), ['a', 'b'])
  assert.deepEqual(ids(2, { w: run('waiting') }), ['a'], 'one that waits for a person holds its place')
  assert.deepEqual(ids(2, { w: run('done') }), ['a', 'b'])
  assert.deepEqual(ids(1, { w: run('working', { auto: false }) }), ['a'], 'one started by hand takes no place')
})

test('a run goes with its to-do, and when a person took it up before its turn', () => {
  const runs = { gone: run('asked'), back: run('asked'), failed: run('failed'), works: run('working'), done: run('done') }
  const todos = [card('back', 'review'), card('failed'), card('works', 'doing'), card('done', 'done')]
  assert.deepEqual(Object.keys(tidyRuns(runs, todos)), ['failed', 'works'])
  assert.deepEqual(Object.keys(tidyRuns({ back: run('asked') }, todos, 'review')), ['back'], 'unless that is where they wait')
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
  assert.deepEqual(parsePilot(null), { paused: false, why: null, runner: '', runnerName: '', agent: 'claude', max: 2, follow: false })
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

test('to-dos left in the For agents column of 0.10 go to Ready', () => {
  assert.equal(parseTodos([{ id: 'a', title: 'A', status: 'queued' }])[0].status, 'ready')
  assert.equal(landing(parseColumns({ agents: true, hidden: ['backlog', 'ready'] }), 'ready'), 'doing')
})

test('a report: its first line tells a question from finished work, and the card shows its first words', () => {
  assert.deepEqual(parseReport('Status: question\n\nDraft them now?\n- a'), { report: 'Draft them now?\n- a', asks: true })
  assert.deepEqual(parseReport('Status: done\r\nAdded two pages.'), { report: 'Added two pages.', asks: false })
  assert.deepEqual(parseReport('Added two pages.'), { report: 'Added two pages.', asks: false })
  assert.equal(parseReport('Status: done\n'), null)
  assert.equal(firstLine('\n## **Draft** the `de` pages?\nmore'), 'Draft the de pages?')
  assert.equal(firstLine('1. Keep some_file_name as it is'), 'Keep some_file_name as it is')
})

test('the report of a finished to-do is kept, and holds no place', () => {
  const kept = tidyRuns({ a: run('waiting', { report: 'Which?', asks: true }), b: run('done') }, [card('a', 'done'), card('b', 'done')])
  assert.deepEqual([Object.keys(kept), kept.a.state, kept.a.asks], [['a'], 'done', false])
  assert.equal(tidyRuns(kept, [card('a', 'done')]), kept)
})

test('what a report left to do is read from its list, under any of the usual headings', () => {
  const report = '# Drafts\n\n**Changed**\n- Eight files.\n\n**Left**\n- A native speaker for each language.\n- The drafts are for before 11 January. After that they must be\n  put in the past.\n- [ ] Give the `blog` an address\n\nNothing was published.'
  assert.deepEqual(followUps(report), [
    { title: 'A native speaker for each language', text: 'A native speaker for each language.' },
    { title: 'The drafts are for before 11 January', text: 'The drafts are for before 11 January. After that they must be put in the past.' },
    { title: 'Give the blog an address', text: 'Give the blog an address' }
  ])
  assert.equal(reportBody(report), '# Drafts\n\n**Changed**\n- Eight files.\n\nNothing was published.')
  assert.equal(reportBody('No list'), 'No list')
  for (const head of ['## Follow-ups', '### What is left:', '**What’s left**', '## Next steps']) assert.equal(followUps(`Done.\n\n${head}\n1. Ship it\n\n## Checks\n- Tests`).length, 1, head)
  for (const none of ['## Follow-ups\n- None.', '## Changed\n- Left the logo', 'Left: the logo', '', null]) assert.deepEqual(followUps(none), [], String(none))
  assert.equal(followUps(`## Left\n${'- Do it again\n'.repeat(40)}`).length, 10)
  assert.ok(followUps(`## Left\n- ${'word '.repeat(80)}`)[0].title.length <= 120)
})

test('a follow-up is on the board when its project has that title', () => {
  const item = { title: 'Ship it', text: 'Ship it' }
  assert.ok(isFollowed([{ title: 'ship it', project: 'web' }], { project: 'Web' }, item, []))
  assert.ok(!isFollowed([{ title: 'Ship it', project: 'API' }], { project: 'Web' }, item, []))
})

test('a follow-up noted as added stays so once its to-do is renamed or gone', () => {
  const at = (id: string, title: string): Todo => ({ id, title, project: 'Web' }) as Todo
  const runs = parseRuns({ a: { state: 'done', agent: 'claude', report: 'Done.\n\n## Left\n- Ship it\n- Tell people' } })
  const noted = noteFollowed(runs, [at('a', 'Job'), at('b', 'Ship it')])
  assert.deepEqual(noted.a.added, ['Ship it'])
  assert.equal(noted.a.at, runs.a.at)
  assert.equal(noteFollowed(noted, [at('a', 'Job'), at('b', 'Release on Friday')]), noted)
  assert.ok(isFollowed([], { project: 'Web' }, { title: 'Ship it', text: 'Ship it' }, noted.a.added))
  assert.deepEqual(parseRuns(JSON.parse(JSON.stringify(noted))).a.added, ['Ship it'])
  assert.deepEqual(parseRuns({ a: { ...runs.a, added: 'x' } }).a.added, [])
})
