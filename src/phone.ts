// The board on a phone: a small page this computer serves on its Tailscale address only, behind a secret link.
import type { JsonValue } from 'orca'
import type { OrcaWorkerApi } from 'orca/worker'
import { createServer, type IncomingMessage, type Server, type ServerResponse } from 'node:http'
import { hostname, networkInterfaces } from 'node:os'
import { isShown, type Columns } from './columns'
import { isStatus, STATUS_NAME, STATUSES, type Todo } from './model'
import { phonePage } from './phonepage'
import type { Project } from './projects'

/** Storage key of `Phone`; only this computer's, never synced. */
export const PHONE_KEY = 'phone'
const PORT = 8747
const BODY_MAX = 4096
/** Also keeps the worker in use, so Orca does not stop it while the page is on. */
const CHECK_MS = 30_000

type Phone = { key: string; port: number }
type Network = Record<string, { address: string; netmask: string; family: string | number }[] | undefined>

export function parsePhone(value: unknown): Phone | null {
  const r = typeof value === 'object' && value !== null ? (value as Record<string, unknown>) : {}
  if (typeof r.key !== 'string' || !/^[0-9a-f]{32}$/.test(r.key)) return null
  return { key: r.key, port: typeof r.port === 'number' && Number.isInteger(r.port) && r.port > 0 && r.port < 65536 ? r.port : PORT }
}

/** This computer's Tailscale address: 100.64.0.0/10, alone in its network. Another network in that range has a wider mask. */
export function tailnetAddress(network: Network): string | null {
  for (const list of Object.values(network)) {
    for (const { address, netmask } of list ?? []) {
      const [a, b] = address.split('.').map(Number)
      if (a === 100 && b >= 64 && b < 128 && netmask === '255.255.255.255') return address
    }
  }
  return null
}

/** Replaced by tests. */
export const phoneNet = { address: (): string | null => tailnetAddress(networkInterfaces()), port: PORT }

const hex = (bytes: number): string => [...crypto.getRandomValues(new Uint8Array(bytes))].map((b) => b.toString(16).padStart(2, '0')).join('')
const invalid = (message: string): Error => Object.assign(new Error(message), { code: 'invalid_params' })
const NO_TAILSCALE = 'Tailscale is not running on this computer. Install it here and on your phone, sign in to the same account on both, then try again.'

type Context = {
  orca: OrcaWorkerApi
  handle: OrcaWorkerApi['panels']['handle']
  load: () => Promise<Todo[]>
  loadProjects: () => Promise<Project[]>
  loadColumns: () => Promise<Columns>
  add: (input: unknown) => Promise<unknown>
  move: (input: unknown) => Promise<unknown>
}

export function phoneWork({ orca, handle, load, loadProjects, loadColumns, add, move }: Context) {
  let server: Server | null = null
  let at: { address: string; port: number } | null = null
  let problem: string | null = null
  let stopped = false
  let timer: ReturnType<typeof setTimeout> | undefined
  let queue: Promise<unknown> = Promise.resolve()
  const serial = <T>(fn: () => Promise<T>): Promise<T> => {
    const run = queue.then(fn)
    queue = run.catch(() => undefined)
    return run
  }
  const stored = async (): Promise<Phone | null> => parsePhone(await orca.storage.get(PHONE_KEY))

  const board = async (): Promise<JsonValue> => {
    const [todos, projects, columns] = [await load(), await loadProjects(), await loadColumns()]
    return {
      columns: STATUSES.filter((s) => isShown(columns, s)).map((s) => ({ status: s, name: columns.names[s] ?? STATUS_NAME[s], ...(s === 'queued' ? { locked: true } : {}) })),
      projects: projects.map((p) => ({ name: p.name, color: p.color, logo: p.logo ?? null })),
      todos: todos.map((t) => ({
        id: t.id, ref: t.ref, title: t.title, status: t.status, priority: t.priority, size: t.size ? `Size ${t.size.toUpperCase()}` : null, tags: t.tags, project: t.project,
        description: t.description.slice(0, 20_000), links: t.links, assignees: t.assignees ?? [], order: t.order ?? 0
      }))
    } as JsonValue
  }

  const body = (request: IncomingMessage): Promise<unknown> =>
    new Promise((resolve, reject) => {
      let text = ''
      request.setEncoding('utf8')
      request.on('data', (chunk) => {
        text += chunk
        if (text.length > BODY_MAX) {
          reject(invalid('That is too long.'))
          request.destroy()
        }
      })
      request.on('error', reject)
      request.on('end', () => {
        try {
          resolve(JSON.parse(text))
        } catch {
          reject(invalid('That could not be read.'))
        }
      })
    })

  /** Nothing without the exact address and key gets more than an empty 404, so a stranger cannot tell what is here. */
  const answer = async (request: IncomingMessage, response: ServerResponse, key: string): Promise<void> => {
    const host = at ? `${at.address}:${at.port}` : ''
    const send = (status: number, type: string, text: string, more: Record<string, string> = {}): void => {
      response.writeHead(status, { 'content-type': type, 'cache-control': 'no-store', 'x-content-type-options': 'nosniff', 'referrer-policy': 'no-referrer', ...more })
      response.end(text)
    }
    const json = (status: number, value: unknown): void => send(status, 'application/json; charset=utf-8', JSON.stringify(value))
    const root = `/${key}/`
    // The Host check stops another website from reaching this page through a name it points here.
    if (request.headers.host !== host || !request.url?.startsWith(root)) return send(404, 'text/plain', '')
    const path = request.url.slice(root.length)
    if (request.method === 'GET' && path === '') {
      const nonce = hex(16)
      const policy = `default-src 'none'; script-src 'nonce-${nonce}'; style-src 'nonce-${nonce}'; img-src data:; connect-src 'self'; base-uri 'none'; form-action 'none'; frame-ancestors 'none'`
      return send(200, 'text/html; charset=utf-8', phonePage(nonce, hostname().replace(/\.local$/, '')), { 'content-security-policy': policy })
    }
    if (request.method === 'GET' && path === 'board') return json(200, await board())
    if (request.method !== 'POST' || (path !== 'add' && path !== 'move')) return send(404, 'text/plain', '')
    if (request.headers.origin !== `http://${host}` || request.headers['content-type'] !== 'application/json') return send(403, 'text/plain', '')
    try {
      const input = (await body(request)) as Record<string, unknown> | null
      if (path === 'add') await add({ text: input?.text, project: input?.project ?? null })
      else {
        if (typeof input?.id !== 'string' || !isStatus(input.status) || !isShown(await loadColumns(), input.status)) throw invalid('That column is not on the board.')
        // The link is enough to add a to-do, so it must not be enough to start an agent on one.
        if (input.status === 'queued') throw invalid('To-dos go to agents from Orca, not from the phone.')
        await move({ id: input.id, status: input.status })
      }
      json(200, await board())
    } catch (error) {
      json(400, { error: error instanceof Error ? error.message : 'That did not work.' })
    }
  }

  const close = async (): Promise<void> => {
    const old = server
    server = null
    at = null
    if (!old) return
    await new Promise<void>((done) => {
      old.close(() => done())
      old.closeAllConnections()
    })
  }

  const listen = (address: string, port: number, key: string): Promise<number> =>
    new Promise((resolve, reject) => {
      const next = createServer((request, response) => {
        answer(request, response, key).catch(() => response.destroy())
      })
      next.requestTimeout = 10_000
      next.once('error', reject)
      next.listen(port, address, () => {
        server = next
        const bound = next.address()
        next.on('error', () => void close())
        resolve(typeof bound === 'object' && bound ? bound.port : port)
      })
    })

  /** Opens the page when it is on and this computer's address is there; closes it when the address went or changed. */
  const open = async (phone: Phone): Promise<void> => {
    const address = phoneNet.address()
    if (at && at.address === address) return
    await close()
    if (!address) {
      problem = NO_TAILSCALE
      return
    }
    for (let port = phone.port, tries = 0; ; port++, tries++) {
      try {
        at = { address, port: await listen(address, port, phone.key) }
        problem = null
        if (at.port !== phone.port) await orca.storage.set(PHONE_KEY, { key: phone.key, port: at.port })
        return
      } catch (error) {
        if ((error as { code?: string }).code !== 'EADDRINUSE' || tries === 4) {
          problem = `The page could not be opened: ${error instanceof Error ? error.message : String(error)}`
          return
        }
      }
    }
  }

  const check = (): Promise<void> =>
    serial(async () => {
      clearTimeout(timer)
      const phone = await stored()
      if (stopped) return
      if (!phone) return close()
      await open(phone)
      timer = setTimeout(() => void check().catch(() => undefined), CHECK_MS)
    })

  const status = async (): Promise<{ on: boolean; url: string | null; error: string | null }> => {
    const phone = await stored()
    return { on: phone !== null, url: phone && at ? `http://${at.address}:${at.port}/${phone.key}/` : null, error: phone ? problem : null }
  }

  handle('phone.status', status)
  handle('phone.start', async () => {
    if (!phoneNet.address()) throw Object.assign(new Error(NO_TAILSCALE), { code: 'unavailable' })
    if (!(await stored())) await orca.storage.set(PHONE_KEY, { key: hex(16), port: phoneNet.port })
    await check()
    return status()
  })
  // The old link stops working at once.
  handle('phone.renew', async () => {
    const phone = await stored()
    if (!phone) throw invalid('The phone page is off')
    await serial(async () => {
      await close()
      await orca.storage.set(PHONE_KEY, { key: hex(16), port: phone.port })
    })
    await check()
    return status()
  })
  handle('phone.stop', async () => {
    await orca.storage.delete(PHONE_KEY)
    await check()
    return status()
  })

  void check().catch(() => undefined)
  return {
    stop: async (): Promise<void> => {
      stopped = true
      clearTimeout(timer)
      await serial(close)
    }
  }
}
