import { assert, test } from 'orca/testing'
import { addTodo, parsePatch, parseTodos } from './model'
import { addPeople, atWord, cleanPeople, everyone, personAt, pullNames, typingAt, initials, isMine, parsePeople, peopleToAdd, personName } from './people'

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

test('@name: who it stands for, and what stays in the title', () => {
  const people = parsePeople({ me: 'Sam', logins: ['sam-dev'], list: [{ login: 'ana-s', name: 'Ana Silva' }, { login: 'kim1', name: 'Kim Lee' }, { login: 'kim2', name: 'Kim Park' }] })
  const all = everyone(people, [])
  const find = (key: string): string | null => personAt(all, people, key)
  assert.deepEqual(pullNames('Ask @ana, and @me about @media @kim', find), { text: 'Ask and about @media @kim', found: ['ana-s', 'sam-dev'] })
  assert.deepEqual(pullNames(`Call @${atWord('Ana Silva')} @ana-s`, find), { text: 'Call', found: ['ana-s'] })
  assert.deepEqual(pullNames('Mail sam@example.com on @types/node', find), { text: 'Mail sam@example.com on @types/node', found: [] })
})

test('the @name being typed is the one before the cursor', () => {
  assert.deepEqual(typingAt('Fix @an now', 7), { from: 4, typed: 'an' })
  assert.deepEqual(typingAt('@', 1), { from: 0, typed: '' })
  assert.equal(typingAt('Fix @an now', 11), null)
  assert.equal(typingAt('sam@ex', 6), null)
})
