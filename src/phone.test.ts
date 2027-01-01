import { request as httpRequest } from 'node:http'
import { afterEach, assert, mockHost, mountWorker, test, type TestWorker } from 'orca/testing'
import type { Todo } from './model'
import { phoneNet, tailnetAddress } from './phone'
import * as workerModule from './worker'

const real = { ...phoneNet }
let worker: TestWorker | undefined
afterEach(async () => {
  await worker?.deactivate()
  Object.assign(phoneNet, real)
})

type Status = { on: boolean; url: string | null; error: string | null }
type Reply = { status: number; headers: Record<string, string | undefined>; text: string }
const todo = { id: 'a', title: '<img src=x onerror=alert(1)>', project: 'Web', status: 'ready' }

async function start(): Promise<string> {
  phoneNet.address = () => '127.0.0.1'
  phoneNet.port = 20000 + Math.floor(Math.random() * 30000)
  worker = await mountWorker(workerModule, { host: mockHost({ storage: { todos: [todo] } }) })
  return ((await worker.request('phone.start')) as Status).url!
}
/** Node's own client, because `fetch` will not send another Host. */
const ask = (url: string, { method = 'GET', headers = {}, body = '' }: { method?: string; headers?: Record<string, string>; body?: string } = {}): Promise<Reply> =>
  new Promise((resolve, reject) => {
    const sent = httpRequest(url, { method, headers }, (reply) => {
      let text = ''
      reply.setEncoding('utf8')
      reply.on('data', (chunk) => (text += chunk))
      reply.on('end', () => resolve({ status: reply.statusCode, headers: reply.headers, text }))
    })
    sent.on('error', reject)
    sent.end(body)
  })
const post = (url: string, path: string, value: unknown, headers: Record<string, string> = {}): Promise<Reply> =>
  ask(url + path, { method: 'POST', headers: { 'content-type': 'application/json', origin: new URL(url).origin, ...headers }, body: JSON.stringify(value) })

test('only an address that is Tailscale’s own is used', () => {
  const one = (address: string, netmask: string) => tailnetAddress({ x: [{ address, netmask, family: 'IPv4' }] })
  assert.equal(one('100.75.1.2', '255.255.255.255'), '100.75.1.2')
  assert.equal(one('100.75.1.2', '255.192.0.0'), null)
  assert.equal(one('192.168.1.4', '255.255.255.255'), null)
  assert.equal(one('100.128.0.1', '255.255.255.255'), null)
  assert.equal(tailnetAddress({}), null)
})

test('the page is off until turned on, and says so without Tailscale', async () => {
  phoneNet.address = () => null
  worker = await mountWorker(workerModule, { host: mockHost({}) })
  assert.deepEqual(await worker.request('phone.status'), { on: false, url: null, error: null })
  await assert.rejects(worker.request('phone.start') as Promise<unknown>, /Tailscale is not running/)
  assert.deepEqual(await worker.request('phone.status'), { on: false, url: null, error: null })
})

test('the link opens the page and its board; anything else finds nothing', async () => {
  const url = await start()
  assert.match(url, /^http:\/\/127\.0\.0\.1:\d+\/[0-9a-f]{32}\/$/)
  const page = await ask(url)
  assert.equal(page.status, 200)
  assert.match(page.headers['content-security-policy'] ?? '', /default-src 'none'; script-src 'nonce-[0-9a-f]{32}'/)
  const board = await ask(`${url}board`)
  assert.equal(JSON.parse(board.text).todos[0].title, todo.title)
  const { origin } = new URL(url)
  for (const other of [`${origin}/`, `${origin}/${'0'.repeat(32)}/board`, `${url}nothing`]) assert.deepEqual([(await ask(other)).status, (await ask(other)).text], [404, ''])
  assert.equal((await ask(`${url}board`, { headers: { host: 'evil.example' } })).status, 404)
})

test('the phone can add and move, only from its own page', async () => {
  const url = await start()
  assert.equal((await post(url, 'move', { id: 'a', status: 'done' }, { origin: 'http://evil.example' })).status, 403)
  assert.equal((await post(url, 'move', { id: 'a', status: 'done' }, { 'content-type': 'text/plain' })).status, 403)
  assert.equal((await post(url, 'move', { id: 'a', status: 'doing' })).status, 200)
  assert.equal((await post(url, 'add', { text: 'From the train !high', project: 'Web' })).status, 200)
  const todos = (await worker!.request('todos.list', { filter: 'all' })) as Todo[]
  assert.deepEqual(todos.map((t) => [t.title, t.status, t.project, t.priority]).sort(), [[todo.title, 'doing', 'Web', null], ['From the train', 'ready', 'Web', 'high']])
  const wrong = await post(url, 'move', { id: 'a', status: 'sunk' })
  assert.deepEqual([wrong.status, JSON.parse(wrong.text)], [400, { error: 'That column is not on the board.' }])
  await assert.rejects(post(url, 'add', { text: 'x'.repeat(5000) }))
})

test('a new link ends the old one, and off closes the page', async () => {
  const url = await start()
  const next = ((await worker!.request('phone.renew')) as Status).url!
  assert.notEqual(next, url)
  assert.equal((await ask(url)).status, 404)
  assert.equal((await ask(next)).status, 200)
  assert.deepEqual(await worker!.request('phone.stop'), { on: false, url: null, error: null })
  await assert.rejects(ask(next))
})
