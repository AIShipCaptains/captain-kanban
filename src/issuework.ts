// The worker's side of issues and people: connects repositories, reads their issues on a timer and writes only on a click.
import type { JsonValue } from 'orca'
import type { OrcaWorkerApi } from 'orca/worker'
import { answerAsks, LOOK_IN_MS, type Ask } from './askin'
import {
  applyIssues,
  issueHomes,
  itemOf,
  itemsKey,
  missingOpen,
  parseItems,
  parseRemote,
  parseSources,
  PROVIDER_NAME,
  remoteKey,
  signInCommand,
  SOURCES_KEY,
  type Access,
  type Issue,
  type IssueRepo,
  type IssueSource,
  type Remote
} from './issues'
import { accessTo, assignIssue, changedIssues, closeIssue, commentOn, commentsOf, createIssue, oneIssue, openIssues, peopleOf, remoteOf, reopenIssue, whoAmI } from './issuetools'
import { TEXT_MAX, type Todo } from './model'
import { addPeople, cleanPerson, parsePeople, PEOPLE_KEY, type People, type Person } from './people'
import { hashText } from './share'
import { checkProjectName, findProject, randomProjectColor, repoOwner, type Project } from './projects'

/** The whole list of open issues is read this often, which also finds moved and deleted ones. */
export const SYNC_MS = 5 * 60_000
/** In between, only what changed since the last look: one small request for each repository. */
export const LOOK_MS = 30_000
const FIRST_MS = 5_000
/** Issues that left the open list, asked one by one per read. */
const ASK_MAX = 40

/** The same id on every computer, so two that read an issue before they sync still hold one to-do. */
const issueTodoId = (r: Remote, number: number): string => `i-${hashText(`${remoteKey(r)}#${number}`)}`

export type IssueSummary = { added: number; updated: number; done: number; errors: { repo: string; error: string }[] }

type Context = {
  orca: OrcaWorkerApi
  handle: OrcaWorkerApi['panels']['handle']
  serial: <T>(fn: () => Promise<T>) => Promise<T>
  load: () => Promise<Todo[]>
  save: (before: Todo[], after: Todo[], projects?: Project[]) => Promise<Todo[]>
  loadProjects: () => Promise<Project[]>
  checkouts: () => Promise<{ project: string; path: string; primary: boolean }[]>
  newId: () => string
}

const invalid = (message: string): Error => Object.assign(new Error(message), { code: 'invalid_params' })
const fields = (input: unknown): Record<string, unknown> =>
  typeof input === 'object' && input !== null && !Array.isArray(input) ? (input as Record<string, unknown>) : {}
const why = (error: unknown): string => (error instanceof Error ? error.message : String(error))
const same = (a: Remote, b: Remote): boolean => a.provider === b.provider && a.host === b.host && a.path.toLowerCase() === b.path.toLowerCase()

export function issueWork({ orca, handle, serial, load, save, loadProjects, checkouts, newId }: Context) {
  const loadSources = async (): Promise<IssueSource[]> => parseSources(await orca.storage.get(SOURCES_KEY))
  const loadPeople = async (): Promise<People> => parsePeople(await orca.storage.get(PEOPLE_KEY))
  const keep = (key: string, value: unknown): Promise<void> => orca.storage.set(key, value as JsonValue)

  /** Inside `serial`: one source's row changed, if it is still there. */
  const patchSource = async (id: string, patch: Partial<IssueSource>): Promise<void> => {
    const sources = await loadSources()
    if (sources.some((s) => s.id === id)) await keep(SOURCES_KEY, sources.map((s) => (s.id === id ? { ...s, ...patch } : s)))
  }
  const meet = (more: readonly Person[], me?: Person): Promise<void> =>
    serial(async () => {
      const before = await loadPeople()
      let people = addPeople(before, more)
      if (me) {
        const logins = people.logins.some((l) => l.toLowerCase() === me.login.toLowerCase()) ? people.logins : [...people.logins, me.login]
        people = { ...people, me: people.me || cleanPerson(me.name) || me.login, logins }
      }
      if (JSON.stringify(people) !== JSON.stringify(before)) await keep(PEOPLE_KEY, people)
    })

  /** The newest change seen in each repository, by its own clock. */
  const marks = new Map<string, string>()
  const mark = (id: string, issues: readonly Issue[], fallback: string): void => {
    let newest = marks.get(id) ?? ''
    // A quiet repository starts from this read, or every look would bring back all that closed since its last change.
    if (fallback > newest) newest = fallback
    for (const { updatedAt } of issues) if (updatedAt && Date.parse(updatedAt) > Date.parse(newest)) newest = new Date(updatedAt).toISOString()
    marks.set(id, newest)
  }

  /** An issue being made here: a read waits for its to-do to hold it, or it would bring the issue in a second time. */
  let making: Promise<unknown> | null = null
  const made = async (): Promise<void> => {
    while (making) await making.catch(() => undefined)
  }

  /** What changed in one repository since the last look. Nothing is stored when nothing did; a failed look waits for the full read, which says why. */
  const lookOne = async (source: IssueSource): Promise<void> => {
    const since = marks.get(source.id)
    if (!since || source.error) return
    const issues = await changedIssues(source, since).catch(() => [])
    if (issues === null) return syncOne(source, { added: 0, updated: 0, done: 0, errors: [] })
    if (!issues.length) return
    await made()
    await serial(async () => {
      const now = (await loadSources()).find((s) => s.id === source.id)
      if (!now) return
      const todos = await load()
      const known = parseItems(await orca.storage.get(itemsKey(source.id)))
      const result = applyIssues(todos, now.project, known, issues, Date.now(), (issue) => issueTodoId(source, issue.number))
      if (result.added || result.updated) await save(todos, result.todos)
      if (JSON.stringify(result.items) !== JSON.stringify(known)) await keep(itemsKey(source.id), result.items)
      mark(source.id, issues, since)
    })
  }

  /** Reads one repository's issues, then brings them in behind other writes. A failed read changes no to-do. */
  const syncOne = async (source: IssueSource, summary: IssueSummary): Promise<void> => {
    const began = Date.now()
    let read: { issues: Issue[]; truncated: boolean }
    let asked: Issue[]
    try {
      read = await openIssues(source)
      const known = parseItems(await orca.storage.get(itemsKey(source.id)))
      const gone = missingOpen(known, read.issues).slice(0, ASK_MAX)
      asked = (await Promise.all(gone.map((n) => oneIssue(source, n)))).filter((i): i is Issue => i !== null)
    } catch (error) {
      summary.errors.push({ repo: source.path, error: why(error) })
      await serial(() => patchSource(source.id, { error: why(error) }))
      return
    }
    await made()
    await serial(async () => {
      const now = (await loadSources()).find((s) => s.id === source.id)
      if (!now) return
      const todos = await load()
      const known = parseItems(await orca.storage.get(itemsKey(source.id)))
      const result = applyIssues(todos, now.project, known, [...read.issues, ...asked], Date.now(), (issue) => issueTodoId(source, issue.number))
      if (result.added || result.updated) await save(todos, result.todos)
      if (JSON.stringify(result.items) !== JSON.stringify(known)) await keep(itemsKey(source.id), result.items)
      await patchSource(source.id, { at: Date.now(), error: null, open: read.issues.length, truncated: read.truncated })
      mark(source.id, read.issues, new Date(began - 120_000).toISOString())
      summary.added += result.added
      summary.updated += result.updated
      summary.done += result.done
    })
  }

  let syncing: Promise<IssueSummary> | null = null
  /** Every connected repository, one after another; asks while one runs share it. */
  const sync = (): Promise<IssueSummary> =>
    (syncing ??= (async () => {
      const summary: IssueSummary = { added: 0, updated: 0, done: 0, errors: [] }
      for (const source of await loadSources()) await syncOne(source, summary)
      return summary
    })().finally(() => {
      syncing = null
    }))

  /** The look between two full reads; one that runs shares it. */
  let looking: Promise<void> | null = null
  const look = (): Promise<void> =>
    (looking ??= (async () => {
      if (syncing) return void (await syncing)
      for (const source of await loadSources()) await lookOne(source)
    })().finally(() => {
      looking = null
    }))

  let timer: number | undefined
  let stopped = false
  let fullAt = 0
  const plan = (delay: number): void => {
    clearTimeout(timer)
    if (stopped) return
    timer = setTimeout(() => {
      const full = Date.now() >= fullAt
      if (full) fullAt = Date.now() + SYNC_MS
      void (full ? sync() : look())
        .catch((error: unknown) => orca.log(`Could not read the issues: ${why(error)}`))
        .then(async () => {
          if ((await loadSources()).length) plan(LOOK_MS)
        })
    }, delay)
  }

  const accessOf = (r: Remote, asked: Map<string, Promise<Access>>): Promise<Access> => {
    const key = `${r.provider} ${r.host}`
    const access = asked.get(key) ?? accessTo(r.provider, r.host)
    asked.set(key, access)
    return access
  }

  // The repositories open in Orca with a GitHub or GitLab remote, then the connected ones that are not open.
  handle('issues.repos', async () => {
    const sources = await loadSources()
    const list = await checkouts()
    const byRepo = new Map<string, string>()
    for (const c of [...list].sort((a, b) => Number(b.primary) - Number(a.primary))) if (!byRepo.has(c.project)) byRepo.set(c.project, c.path)
    const asked = new Map<string, Promise<Access>>()
    const without: string[] = []
    const repos: IssueRepo[] = []
    const found = await Promise.all([...byRepo].map(async ([repo, path]) => ({ repo, remote: parseRemote((await remoteOf(path)) ?? '') })))
    for (const { repo, remote } of found) {
      if (!remote) without.push(repo)
      else if (!repos.some((r) => same(r, remote))) {
        repos.push({ ...remote, repo, access: await accessOf(remote, asked), source: sources.find((s) => same(s, remote)) ?? null })
      }
    }
    for (const s of sources) {
      if (!repos.some((r) => same(r, s))) repos.push({ provider: s.provider, host: s.host, path: s.path, repo: s.repo, access: await accessOf(s, asked), source: s })
    }
    // Who is signed in there is who you are here.
    const hosts = new Map(repos.filter((r) => r.access === 'ok').map((r) => [`${r.provider} ${r.host}`, r]))
    for (const r of hosts.values()) {
      const me = await whoAmI(r)
      if (me) await meet([], me)
    }
    repos.sort((a, b) => Number(b.source !== null) - Number(a.source !== null) || a.repo.localeCompare(b.repo))
    return { repos, without: without.sort((a, b) => a.localeCompare(b)) }
  })

  // `repo`: a repository open in Orca; `url`: its address or `owner/repo` on GitHub. Reads its open issues at once.
  const connect = async (input: unknown): Promise<IssueSummary & { project: string }> => {
    const { repo, url } = fields(input)
    let remote: Remote | null = null
    let name = ''
    if (typeof repo === 'string' && repo) {
      const list = (await checkouts()).filter((c) => c.project === repo)
      const place = list.find((c) => c.primary) ?? list[0]
      if (!place) throw invalid(`${repo} is not open on this computer in Orca`)
      remote = parseRemote((await remoteOf(place.path)) ?? '')
      if (!remote) throw invalid(`${repo} has no GitHub or GitLab remote`)
      name = repo
    } else if (typeof url === 'string' && url.trim()) {
      const typed = url.trim().replace(/\/(?:-\/)?issues.*$/, '')
      remote = parseRemote(/^[\w.-]+\/[\w.-]+$/.test(typed) ? `https://github.com/${typed}` : typed)
      if (!remote) throw invalid('Paste a GitHub or GitLab repository address, or owner/repo')
      name = remote.path
    } else throw invalid('repo must be a repository open in Orca, or url its address')
    const target = remote
    const access = await accessTo(target.provider, target.host)
    if (access !== 'ok') throw invalid(`Sign in to ${target.host} first. In a terminal: ${signInCommand(target, access)}`)
    // Read before anything is stored, so a repository that cannot be read is never half connected.
    await openIssues(target)
    const source = await serial(async () => {
      const sources = await loadSources()
      const old = sources.find((s) => same(s, target))
      if (old) return old
      const projects = await loadProjects()
      const wanted = target.path.slice(target.path.lastIndexOf('/') + 1)
      let project = repoOwner(projects, name) ?? findProject(projects, name) ?? findProject(projects, wanted)
      if (!project) {
        const checked = checkProjectName(projects, wanted)
        if (typeof checked === 'string') throw invalid(checked)
        project = { name: checked.name, color: randomProjectColor(), repo: url === undefined ? name : null, folder: null, createdAt: Date.now() }
        await save(await load(), await load(), [...projects, project])
      }
      const made: IssueSource = { ...target, id: newId(), project: project.name, repo: name, at: 0, error: null, open: 0, truncated: false }
      await keep(SOURCES_KEY, [...sources, made])
      return made
    })
    const summary: IssueSummary = { added: 0, updated: 0, done: 0, errors: [] }
    await syncOne(source, summary)
    plan(LOOK_MS)
    void peopleOf(source).then((list) => meet(list)).catch(() => undefined)
    return { ...summary, project: source.project }
  }
  handle('issues.connect', connect)

  /** Asked from outside Orca, by a file the person's own tool left: a repository open here keeps its name, so the board follows it. */
  const connectAsked = async ({ url, folder }: Ask): Promise<{ project: string; open: number }> => {
    const place = folder === null ? undefined : (await checkouts()).find((c) => folder === c.path || folder.startsWith(`${c.path}/`))
    const wanted = parseRemote(/^[\w.-]+\/[\w.-]+$/.test(url) ? `https://github.com/${url}` : url)
    const here = place && parseRemote((await remoteOf(place.path)) ?? '')
    const { project, errors } = await connect(place && here && wanted && same(here, wanted) ? { repo: place.project } : { url })
    if (errors.length) throw new Error(errors[0].error)
    return { project, open: (await loadSources()).find((s) => wanted && same(s, wanted))?.open ?? 0 }
  }
  let askTimer: number | undefined
  const planAsks = (): void => {
    if (stopped) return
    askTimer = setTimeout(() => {
      void answerAsks(connectAsked)
        .catch((error: unknown) => orca.log(`Could not answer a request to connect: ${why(error)}`))
        .then(planAsks)
    }, LOOK_IN_MS)
    // Waiting for a request is no reason to keep the worker alive.
    ;(askTimer as unknown as { unref?: () => void }).unref?.()
  }
  planAsks()

  // The to-dos stay; they only stop following their issues.
  handle('issues.disconnect', (input) =>
    serial(async () => {
      const { id } = fields(input)
      const sources = await loadSources()
      if (!sources.some((s) => s.id === id)) throw invalid('That repository is not connected')
      await keep(SOURCES_KEY, sources.filter((s) => s.id !== id))
      await orca.storage.delete(itemsKey(String(id)))
      return { ok: true }
    })
  )

  handle('issues.sync', () => sync())
  // Only what changed since the last look.
  handle('issues.look', async () => {
    await look()
    return { ok: true }
  })

  /** The connected issue a to-do stands for. */
  const issueFor = async (input: unknown): Promise<{ todo: Todo; source: IssueSource; number: number }> => {
    const { id } = fields(input)
    const todo = (await load()).find((t) => t.id === id)
    if (!todo) throw invalid('id must be a to-do id from todos.list')
    for (const source of await loadSources()) {
      const item = parseItems(await orca.storage.get(itemsKey(source.id))).items[todo.id]
      if (item) return { todo, source, number: item.number }
    }
    throw invalid('This to-do does not come from a connected issue')
  }
  // Read each time, never stored: comments stay on GitHub or GitLab.
  handle('issues.comments', async (input) => {
    const { source, number } = await issueFor(input)
    return { comments: await commentsOf(source, number) }
  })
  const noteItem = (source: IssueSource, id: string, patch: { state?: 'open' | 'closed'; assignees?: string[] }): Promise<void> =>
    serial(async () => {
      const known = parseItems(await orca.storage.get(itemsKey(source.id)))
      if (known.items[id]) await keep(itemsKey(source.id), { ...known, items: { ...known.items, [id]: { ...known.items[id], ...patch } } })
    })

  // These five are the only requests that change anything on GitHub or GitLab; each is one confirmed click.
  handle('issues.close', async (input) => {
    const { todo, source, number } = await issueFor(input)
    await closeIssue(source, number)
    await noteItem(source, todo.id, { state: 'closed' })
    return { ok: true }
  })
  handle('issues.reopen', async (input) => {
    const { todo, source, number } = await issueFor(input)
    await reopenIssue(source, number)
    await noteItem(source, todo.id, { state: 'open' })
    return { ok: true }
  })
  handle('issues.comment', async (input) => {
    const { text } = fields(input)
    if (typeof text !== 'string' || !text.trim()) throw invalid('text must be the comment')
    if (text.length > TEXT_MAX) throw invalid(`A comment can be ${TEXT_MAX} characters long`)
    const { source, number } = await issueFor(input)
    await commentOn(source, number, text.trim())
    return { ok: true }
  })
  // `source`: the connected repository's id. Sends the title and description only; the to-do then follows the issue.
  handle('issues.create', async (input) => {
    const { id, source: wanted } = fields(input)
    if (making) throw invalid('Another issue is being made. Try again in a moment')
    const work = async (): Promise<{ number: number; url: string }> => {
      const todo = (await load()).find((t) => t.id === id)
      if (!todo) throw invalid('id must be a to-do id from todos.list')
      const sources = await loadSources()
      for (const s of sources) if (parseItems(await orca.storage.get(itemsKey(s.id))).items[todo.id]) throw invalid('This to-do already has an issue')
      const source = issueHomes(todo, sources).find((s) => s.id === wanted)
      if (!source) throw invalid('source must be a repository connected to the to-do’s project, without an issue of this to-do')
      const issue = await createIssue(source, todo.title, todo.description)
      await serial(async () => {
        const todos = await load()
        const at = todos.find((t) => t.id === todo.id)
        if (!at) return
        const linked = at.links.includes(issue.url) ? todos : todos.map((t) => (t === at ? { ...t, links: [...t.links, issue.url], updatedAt: Date.now() } : t))
        // Stored first: a read after this knows the issue even if saving the link fails.
        const known = parseItems(await orca.storage.get(itemsKey(source.id)))
        await keep(itemsKey(source.id), { ...known, items: { ...known.items, [todo.id]: itemOf(issue) } })
        if (linked !== todos) await save(todos, linked)
      })
      return { number: issue.number, url: issue.url }
    }
    making = work()
    try {
      return await making as { number: number; url: string }
    } finally {
      making = null
    }
  })
  handle('issues.assign', async (input) => {
    const { todo, source, number } = await issueFor(input)
    const wanted = todo.assignees ?? []
    const given = (await assignIssue(source, number, wanted))?.assignees ?? wanted
    await noteItem(source, todo.id, { assignees: given })
    const left = wanted.filter((w) => !given.some((g) => g.toLowerCase() === w.toLowerCase()))
    if (left.length) throw invalid(`${PROVIDER_NAME[source.provider]} did not give the issue to ${left.join(', ')}: use the login of someone with access to ${source.path}`)
    return { ok: true }
  })

  handle('people.setMe', (input) =>
    serial(async () => {
      const people = { ...(await loadPeople()), me: cleanPerson(fields(input).name) }
      await keep(PEOPLE_KEY, people)
      return people
    })
  )

  void loadSources()
    .then((sources) => {
      if (sources.length) plan(FIRST_MS)
    })
    .catch(() => undefined)

  return {
    sync,
    /** Reads soon: a repository came in from another computer. */
    wake: (): void => {
      fullAt = 0
      plan(FIRST_MS)
    },
    any: async (): Promise<boolean> => (await loadSources()).length > 0,
    /** Inside `serial`: a renamed project keeps its repositories; `to` null when it is deleted. */
    moveProject: async (from: string, to: string | null): Promise<void> => {
      const sources = await loadSources()
      const mine = (s: IssueSource): boolean => s.project.toLowerCase() === from.toLowerCase()
      if (!sources.some(mine)) return
      await keep(SOURCES_KEY, sources.flatMap((s) => (!mine(s) ? [s] : to === null ? [] : [{ ...s, project: to }])))
      if (to === null) for (const s of sources.filter(mine)) await orca.storage.delete(itemsKey(s.id))
    },
    stop: (): void => {
      stopped = true
      clearTimeout(timer)
      clearTimeout(askTimer)
    }
  }
}
