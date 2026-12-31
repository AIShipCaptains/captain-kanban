import { assert, test } from 'orca/testing'
import { addTodo, parsePatch, parseTodos } from './model'
import { addPeople, cleanPeople, initials, isMine, parsePeople, peopleToAdd, personName } from './people'

const people = addPeople(parsePeople({ me: 'Sam Reed', logins: ['samr'] }), [{ login: 'ana', name: 'Ana Costa' }, { login: 'SamR', name: 'S' }])
const todo = (assignees: string[]) => ({ ...addTodo([], 'Fix login', 1, 'a')!, assignees })

test('names are trimmed, each once, without the @', () => {
  assert.deepEqual(cleanPeople(['@ana', ' Ana ', 'Bo  Li', '', 3]), ['ana', 'Bo Li'])
  assert.deepEqual(parsePatch({ assignees: ['@ana', 'ana'] }), { assignees: ['ana'] })
  assert.equal(parsePatch({ assignees: 'ana' }), 'assignees must be a list of names')
})

test('you are yourself by name and by login', () => {
  assert.ok(isMine(people, todo(['SAMR'])))
  assert.ok(isMine(people, todo(['sam reed'])))
  assert.ok(!isMine(people, todo(['ana'])))
  assert.deepEqual([personName(people, 'samr'), personName(people, 'ana'), personName(people, 'zed')], ['Sam Reed', 'Ana Costa', 'zed'])
  assert.deepEqual([initials('Ana Costa'), initials('zed'), initials('')], ['AC', 'ZE', '?'])
})

test('who can be added: you first, nobody twice', () => {
  assert.deepEqual(peopleToAdd(people, [todo(['Bo'])], todo([])).map((p) => p.login), ['samr', 'ana', 'Bo'])
  assert.deepEqual(peopleToAdd(people, [], todo(['samr', 'ana'])), [])
})

test('assignees survive storage; a to-do without them stays as it was', () => {
  assert.deepEqual(parseTodos([todo(['ana'])])[0].assignees, ['ana'])
  assert.ok(!('assignees' in parseTodos([{ ...todo([]) }])[0]))
})
