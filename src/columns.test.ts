import { assert, test } from 'orca/testing'
import { landing, landTodos, parseColumns } from './columns'
import { counts, matchesStatus, STATUS_NAME, useColumns, type Status, type Todo } from './model'

const at = (status: Status): Todo => ({ id: status, status }) as Todo

test('one open column always shows; Done can be hidden and keeps its to-dos', () => {
  const noDone = parseColumns({ hidden: ['done', 'ready', 'nope'] })
  assert.deepEqual(noDone.hidden, ['ready', 'done'])
  assert.equal(landing(noDone, 'done'), 'done')
  assert.deepEqual(landTodos([at('ready'), at('done')], noDone).map((t) => t.status), ['backlog', 'done'])
  assert.deepEqual(parseColumns({ hidden: ['backlog', 'ready', 'doing', 'review', 'done'] }).hidden, ['backlog', 'doing', 'review', 'done'])
  assert.deepEqual(parseColumns({ hidden: ['backlog', 'ready', 'doing', 'review'] }).hidden, ['backlog', 'doing', 'review'])
  assert.deepEqual(parseColumns(null), { hidden: [], names: {} })
})

test('a to-do of a hidden column goes to the one before it, else after it, never to Done', () => {
  const noReady = parseColumns({ hidden: ['ready'] })
  assert.equal(landing(noReady, 'ready'), 'backlog')
  assert.equal(landing(noReady, 'doing'), 'doing')
  assert.equal(landing(parseColumns({ hidden: ['backlog', 'ready'] }), 'ready'), 'doing')
  assert.equal(landing(parseColumns({ hidden: ['backlog', 'ready', 'doing'] }), 'doing'), 'review')
  assert.deepEqual(landTodos([at('ready'), at('done')], noReady).map((t) => t.status), ['backlog', 'done'])
})

test('names replace the usual ones and come back; without Ready the backlog is active work', () => {
  useColumns(parseColumns({ hidden: ['ready'], names: { doing: '  At   sea ', review: ' ' } }))
  assert.deepEqual([STATUS_NAME.doing, STATUS_NAME.review], ['At sea', 'In review'])
  assert.ok(matchesStatus(at('backlog'), 'active'))
  assert.equal(counts([at('backlog'), at('doing'), at('done')]).active, 2)
  useColumns(parseColumns(null))
  assert.equal(STATUS_NAME.doing, 'In progress')
  assert.ok(!matchesStatus(at('backlog'), 'active'))
})
