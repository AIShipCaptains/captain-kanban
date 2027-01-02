// To-dos given to agents, worker side: starts them on the computer chosen for it, and those another computer asks this one for.
import { readdir, readFile, rm } from 'node:fs/promises'
import type { HostResult } from 'orca/host'
import type { JsonValue } from 'orca'
import type { OrcaWorkerApi } from 'orca/worker'
import { ANSWER_MAX, ASK_MS, columnPrompt, firstLine, followUps, isAgentId, isBotRun, isBusy, isFollowed, MAX_CHOICES, needsYou, nextUp, noteFollowed, parsePilot, parseReport, parseRuns, PILOT_KEY, REPORT_FILE, RUNS_KEY, stateFrom, tidyRuns, workspaceName, type FollowUp, type Pilot, type Run, type Runs } from './agentqueue'
import { chatFor, dropStart, findCaptainBots, judgeBot, listBots, openChat, openPlugin, readBot, startBot, type BotRef, saidAt, tellBot } from './bots'
import { COLUMNS_KEY, landing, type Columns } from './columns'
import { agentPrompt, isDone, sessionKey, type AgentEvent, type Session, type Status, type Todo } from './model'
import { tools } from './issuetools'
import { findProject, type Project } from './projects'
import type { SharedWorkspace } from './share'

/** Whether this computer shows a notification; not shared. Only `false` turns it off. */
const NOTIFY_KEY = 'agents.notify'
const LOOK_MS = 5000
/** How often the bots' work is read; each look runs Orca's command line. */
export const pace = { bots: 4500 }
const AWAY_MS = 60_000
const SOON_MS = 300
/** How often agents are looked up by name; their state comes as events. */
const ALIVE_MS = 20_000
/** An agent not seen for this long after it was started, or after its workspace is being set up, has ended. */
const GONE_MS = 60_000
const SETUP_MS = 15 * 60_000

export type Computer = { id: string; name: string; workspaces: readonly SharedWorkspace[] }

type Context = {
  orca: OrcaWorkerApi
  handle: OrcaWorkerApi['panels']['handle']
  serial: <T>(fn: () => Promise<T>) => Promise<T>
  load: () => Promise<Todo[]>
  loadProjects: () => Promise<Project[]>
  loadColumns: () => Promise<Columns>
  setStatus: (id: string, status: Status) => Promise<unknown>
  openSession: (id: string, key: string) => Promise<unknown>
  /** Adds to-dos to the backlog, each in the project of `from`. */
  addAfter: (from: Todo, items: (todos: readonly Todo[]) => FollowUp[]) => Promise<number>
  link: (id: string, session: Omit<Session, 'at'>) => Promise<Todo>
  /** Puts what an agent does on its to-do. */
  record: (event: AgentEvent) => Promise<void>
  /** This computer among those that share the board, null when it is on one only. */
  me: () => Promise<{ id: string; name: string } | null>
  others: () => Computer[]
}

const invalid = (message: string): Error => Object.assign(new Error(message), { code: 'invalid_params' })
const fields = (input: unknown): Record<string, unknown> => (typeof input === 'object' && input !== null && !Array.isArray(input) ? (input as Record<string, unknown>) : {})
const why = (error: unknown): string => (error instanceof Error ? error.message : String(error))
const same = (a: unknown, b: unknown): boolean => JSON.stringify(a) === JSON.stringify(b)
/** The card itself cannot be started; the others can. */
class CardProblem extends Error {}

export function agentWork({ orca, handle, serial, load, loadProjects, loadColumns, setStatus, addAfter, link, record, me, others, openSession }: Context) {
  const loadPilot = async (): Promise<Pilot> => parsePilot(await orca.storage.get(PILOT_KEY))
  const loadRuns = async (): Promise<Runs> => parseRuns(await orca.storage.get(RUNS_KEY))
  const saveRuns = (runs: Runs): Promise<void> => orca.storage.set(RUNS_KEY, runs as unknown as JsonValue)
  const savePilot = (pilot: Pilot): Promise<void> => orca.storage.set(PILOT_KEY, pilot as unknown as JsonValue)
  /** Starts under way in this worker: one left `starting` by an earlier worker is not among them. */
  const launching = new Set<string>()
  /** When an agent's run was last seen alive, by to-do. */
  const seen = new Map<string, number>()
  let lastAlive = 0
  let stopped = false
  let timer: ReturnType<typeof setTimeout> | undefined
  let looking = false
  let again = false

  const setRun = (id: string, patch: Partial<Run>): Promise<void> =>
    serial(async () => {
      const runs = await loadRuns()
      if (runs[id]) await saveRuns({ ...runs, [id]: { ...runs[id], ...patch, at: Date.now() } })
    })

  /** Orca's project for the to-do's own: the repository it is linked to, else the one named like it. */
  const projectFor = async (todo: Todo): Promise<{ id: string; hostId: string | null; path: string }> => {
    if (!todo.project) throw new CardProblem('Give it a project first, so the agent knows where to work.')
    const name = (findProject(await loadProjects(), todo.project)?.repo ?? todo.project).toLowerCase()
    const { projects } = await orca.host.call('project.list')
    const named = projects.filter((p) => p.kind === 'git' && p.name.toLowerCase() === name)
    const found = named.find((p) => p.hostId === null || p.hostId === 'local') ?? named[0]
    if (!found) throw new CardProblem(`${todo.project} is not a Git project in Orca here. Link its repository in Manage projects.`)
    return { id: found.id, hostId: found.hostId, path: found.path }
  }

  type Row = HostResult<'workspace.list'>['workspaces'][number]
  const rowOf = async (id: string): Promise<Row | undefined> =>
    (await orca.host.call('workspace.list').catch(() => null))?.workspaces.find((w) => w.id === id)

  const isHere = (hostId: string | null): boolean => hostId === null || hostId === 'local'

  /** Puts a new workspace under the project's main one in Orca's sidebar. Plugins have no call for it, so Orca's own command line does it; without it the workspace stays where it is. */
  const nest = async (path: string, under: string): Promise<void> => {
    const absolute = /^(?:\/|[A-Za-z]:[\\/])/
    if (!absolute.test(path) || !absolute.test(under) || path === under) return
    const ran = await tools.run('orca', ['worktree', 'set', '--environment', 'local', '--worktree', `path:${path}`, '--parent-worktree', `path:${under}`, '--json'])
    if (!ran.ok) orca.log('Could not put the workspace under its project.')
  }

  /** What agents that stopped left on disk, by to-do. Each file is removed once it is on the board. */
  const readReports = async (): Promise<Map<string, { report: string; asks: boolean; file: string }>> => {
    const found = new Map<string, { report: string; asks: boolean; file: string }>()
    const [todos, runs, self] = [await load(), await loadRuns(), await me()]
    const over = Object.entries(runs).filter(([id, r]) => {
      const state = todos.find((t) => t.id === id)?.sessions.find((s) => s.workspaceId === r.workspaceId)?.state
      return r.auto && r.workspaceId && r.computer === (self?.id ?? '') && r.state !== 'asked' && r.state !== 'starting' && state && state !== 'working'
    })
    if (!over.length) return found
    const rows = (await orca.host.call('workspace.list').catch(() => null))?.workspaces ?? []
    for (const [id, r] of over) {
      const row = rows.find((w) => w.id === r.workspaceId)
      if (!row || !isHere(row.hostId)) continue
      const file = `${row.path}/${REPORT_FILE}`
      try {
        // A link could point at any file on this computer, so only a real file is read.
        if (!(await readdir(row.path, { withFileTypes: true })).some((e) => e.name === REPORT_FILE && e.isFile())) continue
        const said = parseReport(await readFile(file, 'utf8'))
        if (said) found.set(id, { ...said, file })
      } catch {
        // Gone or not readable: the run still says that it is over.
      }
    }
    return found
  }

  /** The last state told of each run; null until the first look, which tells nothing. */
  let told: Map<string, string> | null = null
  /** A notification on every computer that shows the board, when an agent needs a person or is done. */
  const tell = async (): Promise<void> => {
    const [runs, todos] = [await loadRuns(), await load()]
    const before = told
    told = new Map(Object.entries(runs).map(([id, r]) => [id, r.state]))
    if (!before || (await orca.storage.get(NOTIFY_KEY)) === false) return
    for (const [id, run] of Object.entries(runs)) {
      const todo = todos.find((t) => t.id === id)
      if (!todo || isDone(todo) || before.get(id) === run.state || !(needsYou(run) || run.state === 'done')) continue
      const name = [todo.ref, todo.title].filter(Boolean).join(' ').slice(0, 80)
      const body = firstLine(run.report ?? run.note ?? '').slice(0, 200)
      await orca.host.call('notifications.show', { title: `${run.state === 'done' ? 'Finished' : 'Needs you'}: ${name}`, ...(body ? { body } : {}) }).catch(() => undefined)
    }
  }
  let telling: Promise<void> = Promise.resolve()
  const tellSoon = (): void => void (telling = telling.then(tell).catch((error: unknown) => orca.log(why(error))))
  tellSoon()

  /** Starts the agent of a run already stored as `starting`. */
  const launch = async (todo: Todo, run: Run): Promise<void> => {
    if (run.bot) {
      try {
        const task = await startBot(run.bot, todo)
        // Taken back while Orca was making it.
        if ((await loadRuns())[todo.id]?.bot?.id !== run.bot.id) return void (await dropStart(run.bot, task))
        await setRun(todo.id, { task, note: null })
      } catch (error) {
        orca.log(`Could not give a to-do to a bot: ${why(error)}`)
        await setRun(todo.id, { state: 'failed', note: why(error) })
      }
      return
    }
    try {
      let workspaceId = run.workspaceId
      let terminalId: string | null = null
      let under = ''
      if (run.auto) {
        const project = await projectFor(todo)
        const made = await orca.host.call('workspace.create', {
          projectId: project.id,
          ...(project.hostId ? { hostId: project.hostId } : {}),
          name: workspaceName(todo),
          agent: run.agent,
          prompt: columnPrompt(todo)
        })
        workspaceId = made.workspaceId
        terminalId = made.terminalId ?? null
        under = isHere(project.hostId) ? project.path : ''
      } else {
        if (!workspaceId || !(await rowOf(workspaceId))) throw new CardProblem(`${run.workspace || 'That workspace'} is not open on this computer any more.`)
        terminalId = (await orca.host.call('agent.launch', { workspaceId, agent: run.agent, prompt: agentPrompt(todo) })).terminalId
      }
      const row = await rowOf(workspaceId)
      const workspace = run.auto ? (row?.name ?? workspaceName(todo)) : (row?.project ?? row?.name ?? run.workspace)
      if (under && row) void nest(row.path, under).catch(() => undefined)
      seen.set(todo.id, Date.now())
      await link(todo.id, { workspaceId, workspace, branch: row?.branch ?? null, agent: run.agent, terminalId, sessionId: null, state: 'working' })
      await setRun(todo.id, { state: 'working', workspaceId, workspace, branch: row?.branch ?? null, note: null })
    } catch (error) {
      orca.log(`Could not start an agent: ${why(error)}`)
      await setRun(todo.id, { state: 'failed', note: why(error) })
      // What stopped this one would stop the next, and each try can leave a workspace behind.
      if (run.auto && !(error instanceof CardProblem)) await serial(async () => savePilot({ ...(await loadPilot()), paused: true, why: 'Paused because an agent could not start.' }))
    }
  }

  /** Each of this computer's agents: whether it is still there, and its terminal once Orca has opened it. */
  const alive = async (runs: Runs, todos: readonly Todo[], mine: (r: Run) => boolean): Promise<void> => {
    lastAlive = Date.now()
    for (const [id, run] of Object.entries(runs)) {
      const session = todos.find((t) => t.id === id)?.sessions.find((s) => s.workspaceId === run.workspaceId)
      if (!mine(run) || !isBusy(run) || run.state === 'starting' || !run.workspaceId || !session) continue
      const answer = await orca.host.call('agents.list', { workspaceId: run.workspaceId }).then((r) => r.agents, () => null)
      const agent = answer?.find((a) => (session.terminalId ? a.terminalId === session.terminalId : a.agent === run.agent))
      if (agent) {
        seen.set(id, Date.now())
        // Its events can come before the to-do is linked, or while this worker restarts.
        if (agent.state !== session.state || (!session.terminalId && agent.terminalId))
          await record({ workspaceId: run.workspaceId, terminalId: agent.terminalId ?? undefined, sessionId: agent.sessionId ?? undefined, state: agent.state })
        continue
      }
      const since = Date.now() - (seen.get(id) ?? (seen.set(id, Date.now()), Date.now()))
      if (since > (session.terminalId ? GONE_MS : SETUP_MS)) await setRun(id, { state: 'stopped', note: 'The agent is not running any more.' })
    }
  }

  /** Notes which follow-ups are to-dos, before anyone renames one. The run's own time stays: its agent did nothing. */
  const noteAdded = (): Promise<void> =>
    serial(async () => {
      const runs = await loadRuns()
      const next = noteFollowed(runs, await load())
      if (next !== runs) await saveRuns(next)
    })

  /** Makes to-dos of what the agent of `id` left to do: all of it, or the one at `index`. What the board has already is not made twice. */
  const follow = async (id: string, index?: number): Promise<number> => {
    const from = (await load()).find((t) => t.id === id)
    const run = (await loadRuns())[id]
    const all = followUps(run?.report ?? null)
    const wanted = index === undefined ? all : all.slice(index, index + 1)
    if (!from || !run || !wanted.length) return 0
    const made = await addAfter(from, (todos) => wanted.filter((item, i) => !isFollowed(todos, from, item, run.added) && wanted.findIndex((w) => w.title === item.title) === i))
    await noteAdded()
    return made
  }

  const LOST_MS = 60_000
  let lastLost = -LOST_MS
  /** A computer with an older version passes runs on without their bot and chat: found again by the chat's name. */
  const findLostBots = async (runs: Runs, todos: readonly Todo[], self: string): Promise<Runs> => {
    const lost = Object.entries(runs).flatMap(([id, run]) => {
      const todo = todos.find((t) => t.id === id)
      return isBotRun(run) && !run.bot && run.computer === self && todo && !isDone(todo) ? [{ id, run, todo }] : []
    })
    if (!lost.length || Date.now() - lastLost < LOST_MS) return runs
    lastLost = Date.now()
    const found = new Set<string>()
    try {
      for (const bot of await listBots()) {
        // One computer out of reach must not hide the others.
        const work = await readBot(bot).catch((error: unknown) => (bot.server ? null : Promise.reject(error)))
        if (!work) continue
        for (const { id, todo } of lost) {
          const chat = found.has(id) ? null : chatFor(todo, work, 0)
          // Without the automation's id a to-do is followed by its chat alone.
          if (!chat) continue
          found.add(id)
          await setRun(id, { bot, chat, task: chat, ...(bot.server ? { computerName: bot.server } : {}) })
        }
      }
    } catch (error) {
      orca.log(`Could not look for a bot's chat: ${why(error)}`)
    }
    return loadRuns()
  }

  let lastBots = 0
  /** Paired computers that did not answer, left alone until then. */
  const away = new Map<string, number>()
  /** The to-dos given to bots from this computer, from Orca's own account of each; a to-do follows its bot to the matching column. */
  const lookAtBots = async (): Promise<void> => {
    const [todos, self] = [await load(), await me()]
    const runs = await findLostBots(await loadRuns(), todos, self?.id ?? '')
    const live = Object.entries(runs).flatMap(([id, run]) => {
      const todo = todos.find((t) => t.id === id)
      return run.bot && run.task && run.computer === (self?.id ?? '') && isBusy(run) && todo && !isDone(todo) ? [{ id, run, bot: run.bot, todo }] : []
    })
    if (!live.length || Date.now() - lastBots < pace.bots) return
    lastBots = Date.now()
    for (const [botId, bot] of new Map(live.map((l) => [l.bot.id, l.bot]))) {
      if ((away.get(bot.server ?? '') ?? 0) > Date.now()) continue
      let gone = false
      const work = await readBot(bot).catch((error: unknown) => {
        gone = /^No bot named /.test(why(error))
        if (!gone && bot.server) away.set(bot.server, Date.now() + AWAY_MS)
        orca.log(`Could not read a bot's work: ${why(error)}`)
      })
      const its = live.filter((l) => l.bot.id === botId)
      // An older version passes a run on without its bot's computer.
      const moved = gone ? (await listBots().catch(() => [])).find((b) => b.id === botId && b.server !== bot.server) : undefined
      if (moved) for (const { id } of its) await setRun(id, { bot: moved, computerName: moved.server ?? self?.name ?? '' })
      // Deleted in Orca: said once on the card, and not asked about again.
      else if (gone) for (const { id, bot } of its) await setRun(id, { state: 'stopped', asks: false, note: `${bot.name} is no longer in Orca.` })
      if (!work) continue
      for (const { id, run, todo } of its) {
        const patch = judgeBot(run, todo, work, Date.now())
        if (Object.entries(patch).every(([key, value]) => same(run[key as keyof Run], value))) continue
        // `at` stays the start, which a slow start is counted from, until the bot is under way.
        await setRun(id, patch)
        if (patch.state === run.state) continue
        const columns = await loadColumns()
        const to = patch.state === 'working' || patch.state === 'waiting' ? landing(columns, 'doing') : patch.state === 'done' ? landing(columns, 'review') : null
        if (to && todo.status !== to && (await loadRuns())[id]) await setStatus(id, to)
      }
    }
  }

  const look = async (): Promise<boolean> => {
    await lookAtBots()
    const starts: { todo: Todo; run: Run }[] = []
    const now = Date.now()
    const reports = await readReports()
    const moved: { id: string; status: Status }[] = []
    const { runs, todos, mine, more } = await serial(async () => {
      const [todos, pilot, columns, before, self] = [await load(), await loadPilot(), await loadColumns(), await loadRuns(), await me()]
      const id = self?.id ?? ''
      const mine = (r: Run): boolean => r.computer === id
      let runs = tidyRuns(before, todos, landing(columns, 'ready'))
      const set = (key: string, patch: Partial<Run>): void => {
        runs = { ...runs, [key]: { ...runs[key], ...patch, at: now } }
      }
      const begin = (todo: Todo): void => {
        set(todo.id, { state: 'starting', computer: id, computerName: runs[todo.id].bot?.server ?? self?.name ?? '', note: null })
        launching.add(todo.id)
        starts.push({ todo, run: runs[todo.id] })
      }
      for (const todo of todos) {
        const run = runs[todo.id]
        if (!run || !mine(run) || isDone(todo)) continue
        if (run.bot && run.task) continue
        if (run.state === 'starting' && !launching.has(todo.id)) set(todo.id, { state: 'failed', note: 'Orca closed while it was starting. Look in Orca before you start it again.' })
        else if (run.state === 'asked' && !run.auto) {
          if (now - run.at > ASK_MS) set(todo.id, { state: 'failed', note: 'This computer was away for more than an hour, so it was not started.' })
          else begin(todo)
        } else if (run.state === 'working' || run.state === 'waiting' || run.state === 'done' || run.state === 'stopped') {
          const session = todo.sessions.find((s) => s.workspaceId === run.workspaceId)
          const said = reports.get(todo.id)
          if (said) {
            set(todo.id, { state: said.asks ? 'waiting' : 'done', report: said.report, asks: said.asks, note: null })
            // An agent that asks ends its turn, which looks finished to Orca.
            const doing = landing(columns, 'doing')
            if (said.asks && todo.status !== doing) moved.push({ id: todo.id, status: doing })
            continue
          }
          // It asked and nobody answered yet.
          if (run.asks && session && session.state !== 'working' && session.at <= run.at) continue
          const state = stateFrom(session)
          // A run that is over only comes back to life, and only on news from its agent.
          const over = run.state === 'done' || run.state === 'stopped'
          if (session && state && state !== run.state && (!over || (session.at > run.at && (state === 'working' || state === 'waiting')))) set(todo.id, { state, asks: false, ...(run.asks ? { report: null } : {}), note: state === 'stopped' ? 'It stopped before it finished.' : null })
        }
      }
      // With the board on more than one computer only the chosen one starts them, so no card starts twice.
      if (!pilot.paused && pilot.runner === id) for (const todo of nextUp(todos, runs, pilot.max, id)) begin(todo)
      if (!same(runs, before)) await saveRuns(runs)
      return { runs, todos, mine, more: Object.values(runs).some((r) => (mine(r) && isBusy(r)) || (r.auto && r.state === 'asked' && pilot.runner === id)) }
    })
    for (const { file } of reports.values()) await rm(file, { force: true }).catch(() => undefined)
    for (const { id, status } of moved) await setStatus(id, status)
    if ((await loadPilot()).follow) for (const [id, said] of reports) if (!said.asks) await follow(id).catch((error: unknown) => orca.log(why(error)))
    for (const { todo, run } of starts) void launch(todo, run).catch((error: unknown) => orca.log(why(error))).finally(() => { launching.delete(todo.id); wake() })
    const unnamed = Object.entries(runs).some(([id, r]) => mine(r) && isBusy(r) && todos.some((t) => t.id === id && t.sessions.some((s) => s.workspaceId === r.workspaceId && !s.terminalId)))
    if (unnamed || now - lastAlive > ALIVE_MS) await alive(runs, todos, mine)
    return more
  }

  const run = async (): Promise<void> => {
    timer = undefined
    if (looking) {
      again = true
      return
    }
    looking = true
    let more = true
    try {
      more = await look()
    } catch (error) {
      orca.log(`Could not look after the agents: ${why(error)}`)
    }
    looking = false
    if (again) {
      again = false
      wake()
    } else if (more) plan(LOOK_MS)
  }
  const plan = (delay: number): void => {
    clearTimeout(timer)
    if (!stopped) timer = setTimeout(() => void run(), delay)
  }
  const wake = (): void => plan(SOON_MS)
  orca.storage.onDidChange(({ key }) => {
    if (key === RUNS_KEY) tellSoon()
    if (key === RUNS_KEY || key === PILOT_KEY || key === COLUMNS_KEY) wake()
  })

  const ask = (id: string, run: Pick<Run, 'computer' | 'computerName' | 'workspaceId' | 'workspace' | 'branch' | 'agent' | 'auto'> & { bot?: BotRef | null }): Promise<Run> =>
    serial(async () => {
      const runs = await loadRuns()
      if (runs[id] && (isBusy(runs[id]) || launching.has(id))) throw invalid('An agent is already on it.')
      const next: Run = { ...run, bot: run.bot ?? null, state: 'asked', note: null, at: Date.now(), report: null, asks: false, task: null, chat: null, choices: [], answered: 0, added: runs[id]?.added ?? [] }
      await saveRuns({ ...runs, [id]: next })
      wake()
      return next
    })

  /** A person gave it to an agent: it waits in Ready for its turn. */
  const give = async (id: string, agent?: string): Promise<void> => {
    const todo = (await load()).find((t) => t.id === id)
    if (!todo || isDone(todo)) throw invalid('id must be a to-do that is not done')
    const self = await me()
    let pilot = await loadPilot()
    if (!pilot.runner && self) {
      pilot = await serial(async () => {
        const next = { ...(await loadPilot()), runner: self.id, runnerName: self.name }
        await savePilot(next)
        return next
      })
    }
    if (pilot.runner !== (self?.id ?? '') && !others().some((c) => c.id === pilot.runner)) throw invalid('Choose where agents start first, in Settings › Agents.')
    const run = (await loadRuns())[id]
    if ((run && isBusy(run)) || launching.has(id)) throw invalid('An agent is already on it.')
    const waitsIn = landing(await loadColumns(), 'ready')
    if (todo.status !== waitsIn) await setStatus(id, waitsIn)
    await ask(id, { computer: pilot.runner, computerName: pilot.runnerName, workspaceId: null, workspace: '', branch: null, agent: agent ?? pilot.agent, auto: true })
  }
  const idIn = (input: unknown): string => {
    const { id } = fields(input)
    if (typeof id !== 'string') throw invalid('id must be a to-do')
    return id
  }

  // Those added by a version that did not note them yet.
  void noteAdded().catch((error: unknown) => orca.log(why(error)))

  handle('agents.give', async (input) => {
    const { agent } = fields(input)
    if (agent !== undefined && !isAgentId(agent)) throw invalid('agent must be an agent name, such as "claude"')
    await give(idIn(input), agent)
    return { ok: true }
  })

  // `index`: one of what its agent's report left to do; without it, all.
  handle('agents.followUp', async (input) => {
    const { index } = fields(input)
    if (index !== undefined && !(typeof index === 'number' && Number.isInteger(index) && index >= 0)) throw invalid('index must be the place of one follow-up, from 0')
    return { added: await follow(idIn(input), index as number | undefined) }
  })

  handle('bots.list', async () => {
    try {
      return { bots: await listBots() }
    } catch (error) {
      // No bots, an older Orca or none of its command line: the board works without them.
      orca.log(`Could not list the bots: ${why(error)}`)
      return { bots: [] }
    }
  })

  // Gives a to-do to a bot, here or on a paired computer, which starts at once: a bot looks after its own line.
  handle('bots.give', async (input) => {
    const id = idIn(input)
    const todo = (await load()).find((t) => t.id === id)
    if (!todo || isDone(todo)) throw invalid('id must be a to-do that is not done')
    const bot = (await listBots()).find((b) => b.id === fields(input).bot)
    if (!bot) throw invalid('That bot is not in Orca any more, or it is paused.')
    const self = await me()
    // This computer follows it, wherever the bot is.
    await ask(id, { computer: self?.id ?? '', computerName: bot.server ?? self?.name ?? '', workspaceId: null, workspace: '', branch: null, agent: 'bot', auto: false, bot })
    return { ok: true }
  })

  // Takes a to-do back. An agent at work is stopped in Orca, not here; a bot's card is let go, and its start is undone while Orca has not made it.
  handle('agents.take', async (input) => {
    const id = idIn(input)
    const given = (await loadRuns())[id]
    if (given && isBotRun(given)) {
      const todo = (await load()).find((t) => t.id === id)
      await serial(async () => {
        const { [id]: _, ...rest } = await loadRuns()
        await saveRuns(rest)
      })
      if (todo && given.bot && given.task && !given.chat && given.computer === ((await me())?.id ?? '')) {
        const begun = await readBot(given.bot).then((work) => judgeBot(given, todo, work, given.at).chat, () => given.task)
        if (!begun) await dropStart(given.bot, given.task).catch((error: unknown) => orca.log(`Could not undo a bot's start: ${why(error)}`))
      }
      return { ok: true }
    }
    return serial(async () => {
      const { [id]: run, ...rest } = await loadRuns()
      if (run && (isBusy(run) || launching.has(id))) throw invalid('Its agent has started. Stop it in Orca.')
      if (run) await saveRuns(rest)
      return { ok: true }
    })
  })

  // Shows where its agent or bot works, to answer it or to stop it.
  /** A bot's chat and how this computer reaches it, whichever computer follows it. */
  const chatOf = async (run: Run): Promise<{ bot: BotRef; chat: string }> => {
    if (!run.bot || !run.chat) throw invalid('Its chat is not there yet. Try again in a minute.')
    const bot = run.computer === ((await me())?.id ?? '') ? run.bot : (await listBots()).find((b) => b.id === run.bot?.id)
    if (!bot) throw invalid(`It works on ${run.computerName || 'another computer'}. Open Orca there to answer it.`)
    return { bot, chat: run.chat }
  }

  const answering = new Set<string>()
  // Sends what a person wrote on the to-do into its bot's chat, and the bot goes on from there.
  handle('agents.answer', async (input) => {
    const id = idIn(input)
    const words = String(fields(input).text ?? '').trim()
    if (!words || words.length > ANSWER_MAX) throw invalid(`text must be an answer of at most ${ANSWER_MAX} characters`)
    const run = (await loadRuns())[id]
    if (!run || !isBotRun(run)) throw invalid('id must be a to-do that was given to a bot')
    if (answering.has(id)) throw invalid('An answer is on its way already.')
    answering.add(id)
    try {
      const { bot, chat } = await chatOf(run)
      const answered = saidAt(await readBot(bot), chat)
      await tellBot(bot, chat, words)
      await setRun(id, { state: 'working', asks: false, report: null, note: null, choices: [], answered })
      const todo = (await load()).find((t) => t.id === id)
      const to = landing(await loadColumns(), 'doing')
      if (to && todo && !isDone(todo) && todo.status !== to) await setStatus(id, to)
      return { ok: true }
    } finally {
      answering.delete(id)
    }
  })

  handle('agents.open', async (input) => {
    const id = idIn(input)
    const run = (await loadRuns())[id]
    const todo = (await load()).find((t) => t.id === id)
    if (!run || !todo) throw invalid('id must be a to-do that was given to an agent or a bot')
    if (isBotRun(run)) {
      const { bot, chat } = await chatOf(run)
      await openChat(bot, chat)
      // Orca opens it on the bot's own computer, and shows the same tab wherever its bot is opened.
      return { ok: true, note: bot.server ? `The chat is ready in Orca. Click ${bot.name} in the sidebar to see it here.` : null }
    }
    if (run.computer !== ((await me())?.id ?? '')) throw invalid(`It works on ${run.computerName || 'another computer'}. Open Orca there to answer it.`)
    const session = todo.sessions.find((s) => s.workspaceId === run.workspaceId)
    if (!session) throw invalid('Its window is not linked to this to-do any more. Look in Orca’s sidebar.')
    await openSession(id, sessionKey(session))
    return { ok: true }
  })

  // Whether Captain Bots is in this Orca; the names of other plugins stay here.
  handle('captainBots.status', async () => {
    const found = await findCaptainBots().catch(() => null)
    return { there: found !== null, on: found?.on === true }
  })
  handle('captainBots.open', async () => {
    const found = await findCaptainBots()
    if (!found) throw invalid('Captain Bots is not in this Orca.')
    await openPlugin(found.key)
    return { ok: true }
  })

  handle('agents.status', async () => {
    const self = await me()
    return { me: self, computers: others().map(({ id, name }) => ({ id, name })), notify: (await orca.storage.get(NOTIFY_KEY)) !== false }
  })

  // `runner` is an id from agents.status.
  handle('agents.set', (input) =>
    serial(async () => {
      const { paused, runner, agent, max, notify, follow } = fields(input)
      if (typeof notify === 'boolean') await orca.storage.set(NOTIFY_KEY, notify)
      const self = await me()
      const pilot = await loadPilot()
      const next = { ...pilot }
      if (runner !== undefined) {
        const found = self?.id === runner ? self : !self && runner === '' ? { id: '', name: '' } : others().find((c) => c.id === runner)
        if (!found) throw invalid('runner must be a computer from agents.status')
        Object.assign(next, { runner: found.id, runnerName: found.name })
      }
      if (paused !== undefined) Object.assign(next, { paused: paused === true, why: null })
      if (follow !== undefined) next.follow = follow === true
      if (agent !== undefined) {
        if (!isAgentId(agent)) throw invalid('agent must be an agent name, such as "claude"')
        next.agent = agent
      }
      if (max !== undefined) {
        const n = MAX_CHOICES.find((m) => m === max)
        if (!n) throw invalid(`max must be one of ${MAX_CHOICES.join(', ')}`)
        next.max = n
      }
      if (!same(pilot, next)) await savePilot(next)
      wake()
      return next
    })
  )

  // Starts a card that failed once more, where it was to start.
  handle('agents.retry', async (input) => {
    const id = idIn(input)
    const old = (await loadRuns())[id]
    if (!old) throw invalid('id must be a to-do with an agent that did not start')
    if (old.state !== 'failed') throw invalid('Only a start that failed can be tried again.')
    if (old.auto) await give(id, old.agent)
    else await ask(id, old)
    return { ok: true }
  })

  wake()

  return {
    /** Asks another computer to start an agent in one of its workspaces. */
    askOther: async (todo: Todo, computer: string, workspaceId: string, agent: string): Promise<Run> => {
      const there = others().find((c) => c.id === computer)
      const workspace = there?.workspaces.find((w) => w.id === workspaceId)
      if (!there || !workspace) throw invalid('That workspace is not open on the other computer any more.')
      if (!isAgentId(agent)) throw invalid('agent must be an agent name, such as "claude"')
      return ask(todo.id, { computer: there.id, computerName: there.name, workspaceId, workspace: workspace.project ?? workspace.name, branch: workspace.branch, agent, auto: false })
    },
    wake,
    stop: (): void => {
      stopped = true
      clearTimeout(timer)
    }
  }
}
