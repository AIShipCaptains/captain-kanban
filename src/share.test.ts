import type { JsonValue } from 'orca'
import { assert, test } from 'orca/testing'
import { collect, fileText, hashOf, isShareFile, newer, parseShareFile, peerWorkspace, recordsOf, type Seen, type ShareFile } from './share'

type Computer = { name: string; local: Map<string, JsonValue>; seen: Seen | null }
const computer = (name: string, local: Record<string, JsonValue>): Computer => ({ name, local: new Map(Object.entries(local)), seen: null })
const files = new Map<string, ShareFile>()
/** One look at the folder by `c`, as the worker does it. */
function sync(c: Computer, now: number): void {
  let seen = collect(c.local, c.seen, now)
  for (const [key, rec] of newer([...files].filter(([n]) => n !== c.name).map(([, f]) => f), seen)) {
    if (rec.value === null) c.local.delete(key)
    else c.local.set(key, rec.value)
    seen.set(key, { at: rec.at, hash: hashOf(rec.value) })
  }
  seen = collect(c.local, seen, now)
  c.seen = seen
  files.set(c.name, parseShareFile(fileText({ id: c.name, name: c.name, at: now, workspaces: [], records: recordsOf(c.local, seen) }))!)
}

test('an empty computer gets everything and takes nothing away', () => {
  files.clear()
  const studio = computer('studio', { 'todo:a': { title: 'A', updatedAt: 50 }, columns: { hidden: ['ready'] } })
  const laptop = computer('laptop', {})
  sync(studio, 100)
  sync(laptop, 200)
  sync(studio, 300)
  assert.deepEqual([...laptop.local].sort(), [...studio.local].sort())
  assert.equal(studio.local.size, 2)
})

test('the newest change wins, a deletion travels, and both settle on the same board', () => {
  files.clear()
  const a = computer('a', { x: 1, y: 1 })
  const b = computer('b', { z: 1 })
  for (const t of [100, 101]) sync(a, t), sync(b, t)
  assert.deepEqual([...a.local.keys()].sort(), ['x', 'y', 'z'])
  a.local.set('x', 2)
  b.local.set('x', 3)
  b.local.delete('y')
  sync(a, 200)
  sync(b, 201)
  sync(a, 202)
  assert.deepEqual([a.local.get('x'), a.local.has('y')], [3, false])
  const text = JSON.stringify([...files.values()].map((f) => [...f.records].sort()))
  sync(b, 300), sync(a, 301)
  assert.equal(JSON.stringify([...files.values()].map((f) => [...f.records].sort())), text)
})

test('a change made after a newer one from a fast clock still counts', () => {
  files.clear()
  const [fast, slow] = [computer('fast', { x: 1 }), computer('slow', {})]
  sync(fast, 100), sync(slow, 100)
  fast.local.set('x', 2)
  sync(fast, 9000), sync(slow, 200)
  slow.local.set('x', 3)
  sync(slow, 210), sync(fast, 9001)
  assert.equal(fast.local.get('x'), 3)
})

test('two boards that differ at first pick alike', () => {
  files.clear()
  const [a, b] = [computer('a', { p: 'red' }), computer('b', { p: 'blue' })]
  for (const t of [1, 2, 3]) sync(a, t), sync(b, t)
  assert.equal(a.local.get('p'), b.local.get('p'))
})

test('half a file, another file or a conflicted copy is not read', () => {
  assert.equal(parseShareFile('{"captain":1,"id":"a","rec'), null)
  assert.equal(parseShareFile('{"id":"a","records":{}}'), null)
  assert.ok(isShareFile('captain-m1abc.json'))
  for (const n of ["captain-m1abc (Sam's conflicted copy).json", 'captain-m1abc.json.x.tmp', '.captain-m1.json.icloud']) assert.ok(!isShareFile(n), n)
})

test('the open workspace is found on the computer that has it', () => {
  const id = '2b20a134-f161-4c04-b8b8-bb4c51c6b9d7'
  const at = [{ name: 'Studio', workspaces: [{ id: `identity:wt2:local:${id}`, name: 'relaunch', branch: 'main', project: 'web' }, { id: 'q', name: 'twin', branch: 'main', project: 'a' }, { id: 'r', name: 'twin', branch: 'main', project: 'b' }] }]
  assert.equal(peerWorkspace(at, { workspaceId: `identity:wt2:runtime:x:${id}`, displayName: 'else', branch: 'x' })?.computer, 'Studio')
  assert.equal(peerWorkspace(at, { displayName: 'relaunch', branch: 'main' })?.workspace.project, 'web')
  assert.equal(peerWorkspace(at, { displayName: 'twin', branch: 'main' }), null)
})
