import { assert, test } from 'orca/testing'
import { kept, patient } from './ask'

const refusal = (retryAfterMs?: number): Error => Object.assign(new Error('too many panel requests'), { code: 'rate_limited', retryAfterMs })

test('messages past Orca’s limit wait and go again in the order they were sent', async () => {
  const waits: number[] = []
  let full = true
  const send = patient(async (ms) => {
    waits.push(ms)
    await Promise.resolve()
    full = false
  })
  const done: string[] = []
  const message = (name: string) => () => (full ? Promise.reject(refusal(700)) : Promise.resolve(void done.push(name)))
  const first = [send(message('a')), send(message('b'))]
  await Promise.resolve()
  await Promise.all([...first, send(message('c'))])
  assert.deepEqual(done, ['a', 'b', 'c'])
  assert.deepEqual(waits, [700], 'one wait for all of them')
})

test('another error is not sent again, even a worker’s own limit; a lasting refusal is told in the end', async () => {
  let sent = 0
  const send = patient(async () => undefined)
  const failing = (error: Error) => () => (sent++, Promise.reject(error))
  await assert.rejects(send(failing(new Error('No to-do with that id.'))), /No to-do/)
  await assert.rejects(send(failing(Object.assign(new Error('GitHub says slow down'), { code: 'rate_limited' }))), /slow down/)
  assert.equal(sent, 2)
  await assert.rejects(send(failing(refusal())), /too many/)
  assert.equal(sent, 6)
})

test('a stored value is read again only after it changed, also when it changed during the read', async () => {
  const reads: string[] = []
  let during = (): void => undefined
  const store = kept(async (key) => (reads.push(key), during(), reads.length))
  await store.get('a')
  await store.get('b')
  assert.equal(await store.get('a'), 1)
  store.stale('a')
  assert.equal(await store.get('a'), 3)
  assert.deepEqual(reads, ['a', 'b', 'a'])
  store.stale()
  during = () => store.stale('b')
  await store.get('b')
  during = () => undefined
  await store.get('b')
  assert.deepEqual(reads, ['a', 'b', 'a', 'b', 'b'])
})
