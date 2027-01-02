// Pure HTML builders for the panel and the board; app.ts wires the events.
import type { Faces } from '../projects'
import { firstLine, followUps, isBotRun, isBusy, isFollowed, MAX_CHOICES, needsYou, parsePilot, reportBody, type Pilot, type Run, type Runs } from '../agentqueue'
import { COLUMN_NAME_MAX, isShown, landing, parseColumns, type Columns } from '../columns'
import {
  COLUMN_DEFAULT,
  counts,
  followScope,
  parseScope,
  isDone,
  matchesStatus,
  parentOf,
  priorityCounts,
  sessionKey,
  STATUS_NAME,
  STATUSES,
  subProgress,
  TAG_COLORS,
  repoLabel,
  scopesOf,
  tagColor,
  todoChecklist,
  useColumns,
  visibleTodos,
  type AgentState,
  type Filter,
  SIZE_NAME,
  SIZES,
  type Priority,
  type Size,
  type SizeFilter,
  isSize,
  type PriorityFilter,
  type Session,
  type Status,
  type TagColor,
  type TextField,
  type Scope,
  type Todo
} from '../model'
import type { FolderSuggestion } from '../folders'
import { CONFIG_FILE } from '../offers'
import { folderOwner, isConnected, projectColors, type Project, type ProjectInfo } from '../projects'
import { TODO_DIR, type FileTodo, type FolderStatus, type RefreshSummary } from '../todofile'
import type { CheckFailure, UpdateCheck } from '../version'
import { atKey, everyone, initials, isMe, matchesGiven, peopleToAdd, type GivenFilter, type People, type Person } from '../people'
import { cardText, describeLink, issueLink, linkIcon, linkChip } from './links'
import { ICONS, iconChoicesHtml, ISSUES_ICON, lookChoicesHtml, LOOKS, PERSON_ICON, whoHtml, type Icons, type Look } from './setup'
import { esc, renderMarkdown } from './markdown'

export { esc }

type Colors = Readonly<Record<string, TagColor>>

/** Who is who for the round marks on rows and cards; app.ts keeps it current. */
let known: People = { me: '', logins: [], list: [] }
let columns: Columns = parseColumns(null)
/** The columns to show, for every view. */
export const setColumns = (next: Columns): void => {
  columns = next
  useColumns(next)
}
/** Where and how agents start, and what became of each to-do given to one; app.ts keeps them current. */
let pilot: Pilot = parsePilot(null)
let runs: Runs = {}
export const setAgents = (nextPilot: Pilot, nextRuns: Runs): void => {
  pilot = nextPilot
  runs = nextRuns
}
/** Every to-do, so a report's follow-ups know which are on the board already; app.ts keeps it current. */
let board: readonly Todo[] = []
export const setBoard = (todos: readonly Todo[]): void => void (board = todos)
/** What the to-do's agent left to do, and whether each is on the board. */
const leftBy = (todo: Todo): { text: string; on: boolean }[] => {
  const run = runs[todo.id]
  return run && !run.asks && run.state === 'done' ? followUps(run.report).map((f) => ({ text: f.text, on: isFollowed(board, todo, f, run.added) })) : []
}
/** Orca's bots, which a to-do can be given to; `server`: the paired computer one lives on. */
type Bot = { id: string; name: string; server?: string }
let bots: readonly Bot[] = []
export const setBots = (next: readonly Bot[]): void => void (bots = next)
const shownStatuses = (): Status[] => STATUSES.filter((s) => isShown(columns, s))

/** Lower-case project → its logo, for every view. */
let logos: ReadonlyMap<string, string> = new Map()
export const setLogos = (projects: readonly Project[]): void => {
  logos = new Map(projects.flatMap((p) => (p.logo ? [[p.name.toLowerCase(), p.logo] as const] : [])))
}

export const setPeople = (people: People): void => {
  known = people
}

export const PRIORITY_NAME: Record<Priority | 'none', string> = {
  high: 'High',
  med: 'Medium',
  low: 'Low',
  none: 'No priority'
}

export const PRIORITY_COLOR: Record<Priority, TagColor> = { high: 'red', med: 'orange', low: 'blue' }
export const STATUS_COLOR: Record<Status, TagColor> = {
  backlog: 'gray',
  ready: 'blue',
  doing: 'yellow',
  review: 'purple',
  done: 'green'
}

export function ago(at: number, now: number): string {
  const minutes = Math.floor(Math.max(0, now - at) / 60_000)
  if (minutes < 1) return 'just now'
  if (minutes < 60) return `${minutes}m ago`
  const hours = Math.floor(minutes / 60)
  if (hours < 24) return `${hours}h ago`
  const days = Math.floor(hours / 24)
  if (days < 30) return `${days}d ago`
  return new Date(at).toLocaleDateString(undefined, { month: 'short', day: 'numeric' })
}

/** `#a #b` or `a, b` → lower-cased tags, each once. */
export const parseTagInput = (text: string): string[] => [
  ...new Set(text.split(/[\s,]+/).map((t) => t.replace(/^#+/, '').toLowerCase()).filter(Boolean))
]

const CHECK_ICON = '<svg viewBox="0 0 12 12" aria-hidden="true"><path d="M2.6 6.3 5 8.6l4.4-5"/></svg>'
const X_ICON = '<svg viewBox="0 0 12 12" aria-hidden="true"><path d="M3.5 3.5l5 5m0-5-5 5"/></svg>'
const icon16 = (paths: string): string => `<svg viewBox="0 0 16 16" aria-hidden="true">${paths}</svg>`
export const COPY = icon16('<rect x="5.5" y="5.5" width="8" height="8" rx="1.5"/><path d="M10.5 3.5v-.5a1 1 0 0 0-1-1H3a1 1 0 0 0-1 1v6.5a1 1 0 0 0 1 1h.5"/>')
/** The check a copy button shows once it has copied. */
export const COPIED = icon16('<path d="M3.5 8.4 6.6 11.5 12.5 4.8"/>')

/** A copy's outcome while its feedback shows. */
export type Copied = 'ok' | 'failed' | null

/** Its idle label and its "Copied" share one place and crossfade; `label` is trusted HTML. */
export function copyButton(action: string, className: string, title: string, label: string, copied: Copied): string {
  const state = copied === 'ok' ? ' is-copied' : copied === 'failed' ? ' is-failed' : ''
  const done = copied === 'failed' ? 'Copy failed' : `${COPIED}Copied`
  return `<button class="${className} copy-btn${state}" type="button" data-action="${action}" title="${esc(title)}" aria-label="${esc(title)}"><span class="copy-idle">${label}</span><span class="copy-done" aria-hidden="true">${done}</span></button>`
}

/** The to-do's address in the details; a click copies it. */
export const refChipHtml = (ref: string, copied: Copied): string =>
  ref ? copyButton('copy-ref', 'ref-chip', `Copy ${ref}`, esc(ref), copied) : ''

const refHtml = (todo: Todo, className: string): string => (todo.ref ? `<span class="${className}">${esc(todo.ref)}</span>` : '')

/** One drawing for every status; app.css shows its ring, pie, fill and tick per data-status. */
const STATUS_ICON =
  '<svg viewBox="0 0 14 14" aria-hidden="true"><circle class="s-ring" cx="7" cy="7" r="6" pathLength="24"/><circle class="s-pie" cx="7" cy="7" r="1.75" pathLength="100" transform="rotate(-90 7 7)"/><circle class="s-fill" cx="7" cy="7" r="6.6"/><path class="s-tick" d="M4.5 7.2 6.2 8.8 9.6 5.3" pathLength="1"/></svg>'

/** The only control on a row or card that changes status. */
function statusIcon(todo: Todo): string {
  const state = isDone(todo) ? 'true' : todo.status === 'doing' || todo.status === 'review' ? 'mixed' : 'false'
  return `<button class="status-icon" type="button" role="checkbox" aria-checked="${state}" data-status="${esc(todo.status)}" aria-label="${esc(todo.title)}" title="${esc(STATUS_NAME[todo.status])}: click to mark ${isDone(todo) ? 'ready' : 'done'}" data-action="toggle" data-id="${esc(todo.id)}">${STATUS_ICON}</button>`
}

export const labelHtml = (tag: string, colors: Colors): string =>
  `<span class="label" data-color="${esc(tagColor(tag, colors))}">${esc(tag)}</span>`

export const priorityChip = (priority: Priority | null): string =>
  priority
    ? `<span class="chip" data-color="${esc(PRIORITY_COLOR[priority])}">${esc(PRIORITY_NAME[priority])}</span>`
    : '<span class="chip-none">—</span>'

/** Green to red: the bigger, the hotter. */
export const SIZE_COLOR: Record<Size, TagColor> = { xs: 'green', s: 'teal', m: 'yellow', l: 'orange', xl: 'red' }

const shirt = (size: Size): string =>
  `<svg viewBox="0 0 30 26" aria-hidden="true"><path d="M10.5 2C11.6 4.9 18.4 4.9 19.5 2L28 5.8 25.6 12 23 11V22.5A1.5 1.5 0 0 1 21.5 24H8.5A1.5 1.5 0 0 1 7 22.5V11L4.4 12 2 5.8Z"/><text x="15" y="17.6" text-anchor="middle">${size.toUpperCase()}</text></svg>`

/** A T-shirt with its size on it, so it never reads as a priority. */
export const sizeChip = (size: Size | undefined): string =>
  size ? `<span class="size" role="img" aria-label="Size: ${SIZE_NAME[size]}" title="Size: ${SIZE_NAME[size]}" data-color="${SIZE_COLOR[size]}">${shirt(size)}</span>` : ''

export function progressHtml(todo: Todo): string {
  const { done, total } = todoChecklist(todo)
  if (total === 0) return ''
  return `<span class="progress${done === total ? ' is-complete' : ''}" title="${done} of ${total} checklist items done">${CHECK_ICON}${done}/${total}</span>`
}

/** Sub-issues done of all, after a small branch mark (the checklist count has a tick); empty without sub-issues. */
export function subChipHtml(progress: { done: number; total: number }): string {
  const { done, total } = progress
  if (total === 0) return ''
  return `<span class="sub-chip${done === total ? ' is-complete' : ''}" title="${done} of ${total} sub-issues done">${SUB_MARK}${done}/${total}</span>`
}

/** A list tree: a parent line and two indented children off its spine. */
const SUB_MARK = icon16('<path d="M3 3.5h10M5.5 3.5v9M5.5 8H13M5.5 12.5H13"/>')

/** `↳ WEB-12` on a sub-issue's row or card, with the parent's title as its tooltip. */
export const parentLabelHtml = (parent: Todo | null): string =>
  parent ? `<span class="parent-label" title="Sub-issue of ${esc(parent.title)}">↳ ${esc(parent.ref || parent.title)}</span>` : ''

/** What a row or card shows of its parent and sub-issues. */
type Family = { parent: Todo | null; subs: { done: number; total: number } }
const familyOf = (all: readonly Todo[], todo: Todo): Family => ({ parent: parentOf(all, todo), subs: subProgress(all, todo.id) })

/** Whether `id` can become a sub-issue of `parentId`: one level deep, never itself. */
export function canNest(todos: readonly Todo[], id: string, parentId: string): boolean {
  const child = todos.find((t) => t.id === id)
  const parent = todos.find((t) => t.id === parentId)
  if (!child || !parent || id === parentId) return false
  return parent.parentId === null && child.parentId !== parentId && !todos.some((t) => t.parentId === id)
}

const labelsHtml = (todo: Todo, colors: Colors): string =>
  todo.tags.length ? `<span class="labels">${todo.tags.map((t) => labelHtml(t, colors)).join('')}</span>` : ''

/** A repository, or an issue in one, says what the project already does; the details show it. */
const isHome = (href: string): boolean => {
  const { kind, label } = describeLink(href)
  return kind === 'repo' || (kind === 'issue' && label.includes('#'))
}

function linksHtml(todo: Todo, max: number): string {
  const links = todo.links.filter((href) => !isHome(href))
  if (links.length === 0) return ''
  const shown = links.slice(0, max).map((href) => linkChip(href, 'short')).join('')
  const more = links.length - max
  return `<span class="links">${shown}${more > 0 ? `<span class="more" title="${more} more in the details">+${more}</span>` : ''}</span>`
}

/** The project's logo, else its dot. */
const markOf = (name: string): string => {
  const logo = logos.get(name.toLowerCase())
  return logo ? `<img class="logo" src="${esc(logo)}" alt="" />` : '<span class="dot"></span>'
}
/** A small rounded square, so a project never reads as a label; `colors`: lower-case project → its colour. */
export const projectMark = (name: string, colors: Colors = {}): string =>
  `<span class="project" data-color="${esc(tagColor(name.toLowerCase(), colors))}">${markOf(name)}</span>`

export const projectChip = (name: string, colors: Colors = {}): string =>
  `<span class="project" data-color="${esc(tagColor(name.toLowerCase(), colors))}" title="Project: ${esc(name)}">${markOf(name)}${esc(name)}</span>`

/** Agents the Start menu offers. */
export const AGENTS = ['claude', 'codex', 'opencode', 'cursor', 'omp'] as const
export type Agent = (typeof AGENTS)[number]
const AGENT_NAME: Record<Agent, string> = { omp: 'omp', claude: 'Claude', codex: 'Codex', opencode: 'OpenCode', cursor: 'Cursor' }
export function agentName(agent: string | null): string {
  const known = AGENTS.find((a) => a === agent)
  return known ? AGENT_NAME[known] : agent || 'Agent'
}

type SessionState = AgentState | 'idle'
const STATE_NAME: Record<SessionState, string> = {
  working: 'Working',
  blocked: 'Blocked',
  waiting: 'Waiting for you',
  done: 'Done',
  idle: 'Not running'
}
const stateOf = (s: Session): SessionState => s.state ?? 'idle'

const whereOf = (w: { workspace: string; branch: string | null }): string =>
  w.branch && w.branch !== w.workspace ? `${w.workspace} · ${w.branch}` : w.workspace

export const agentDot = (s: Session): string => `<span class="agent-dot is-${esc(stateOf(s))}" aria-hidden="true"></span>`

/** The newest session; a span inside a row's title button (clicks still route by data-action), a button on cards. */
export function sessionChip(todo: Todo, tag: 'span' | 'button'): string {
  const s = todo.sessions[0]
  if (!s) return ''
  const type = tag === 'button' ? ' type="button"' : ''
  const title = `${agentName(s.agent)}: ${STATE_NAME[stateOf(s)]} in ${whereOf(s)}. Click to open.`
  return `<${tag} class="session-chip"${type} data-action="session-open" data-id="${esc(todo.id)}" data-key="${esc(sessionKey(s))}" title="${esc(title)}">${agentDot(s)}<span class="session-agent">${esc(agentName(s.agent))}</span><span class="session-where">· ${esc(s.workspace)}</span></${tag}>`
}

const RUN_DOT: Record<Run['state'], string> = { asked: 'idle', starting: 'working', working: 'working', waiting: 'waiting', done: 'done', stopped: 'blocked', failed: 'blocked' }
/** What a run says in a few words. */
export function runText(run: Run): string {
  if (run.state === 'asked') return !run.auto ? `Waiting for ${run.computerName || 'the other computer'}` : pilot.paused ? 'In line, paused' : onItsWay(run) ? 'Starting…' : 'In line'
  if (run.state === 'starting') return 'Starting…'
  if (run.state === 'waiting') return 'Needs you'
  if (run.state === 'stopped') return 'Stopped'
  if (run.state === 'failed') return 'Did not start'
  return run.state === 'done' ? 'Finished' : 'Working'
}
const runName = (run: Run): string => run.bot?.name ?? (isBotRun(run) ? 'Your bot' : agentName(run.agent))
const runWhere = (run: Run): string => [runName(run), run.computerName].filter(Boolean).join(' on ')

/** The agent's state from the computer it runs on. A session linked here says the same itself, unless the agent never got going or stopped. */
export function runChip(todo: Todo): string {
  const run = runs[todo.id]
  if (!run) return ''
  if (isDone(todo) || (todo.sessions.length && (run.state === 'working' || run.state === 'waiting' || (run.state === 'done' && todo.status !== 'doing')))) return ''
  const chat = isBotRun(run) && run.chat
  return `<span class="run-chip${chat ? ' is-link' : ''}"${chat ? ` data-action="run-open" data-id="${esc(todo.id)}"` : ''} title="${esc(chat ? `Open the chat with ${runWhere(run)}` : [runWhere(run), run.note].filter(Boolean).join(': '))}"><span class="agent-dot is-${RUN_DOT[run.state]}" aria-hidden="true"></span>${esc(runText(run))}${chat ? OPEN_ICON : ''}</span>`
}

/** Its bot can be told something from here: it asks, or its turn is over. */
export const canAnswer = (todo: Todo): boolean => {
  const run = runs[todo.id]
  return Boolean(run && !isDone(todo) && isBotRun(run) && run.chat && (run.state === 'waiting' || run.state === 'done' || run.state === 'stopped'))
}
const chatButton = (todo: Todo): string => `<button class="link-btn chat-btn" type="button" data-action="run-open" data-id="${esc(todo.id)}">Open the chat${OPEN_ICON}</button>`
/** Around the answer field in the details, which is never redrawn while written in. */
export const answerPicksHtml = (todo: Todo, draft: string): string =>
  runs[todo.id]?.choices.map((c) => `<button class="answer-pick" type="button" data-action="answer-pick" data-value="${esc(c)}" aria-pressed="${draft.trim() === c}">${esc(c)}</button>`).join('') ?? ''
export const answerActionsHtml = (todo: Todo, draft: string, busy: boolean): string =>
  `<button class="answer-btn" type="button" data-action="answer-send" data-id="${esc(todo.id)}"${draft.trim() && !busy ? '' : ' disabled'}>${busy ? 'Sending…' : `Send to ${esc(runs[todo.id] ? runName(runs[todo.id]) : 'the bot')}`}</button>${chatButton(todo)}`

/** Opens the chat or window its agent waits in. */
const answerButton = (todo: Todo, run: Run): string =>
  `<button class="answer-btn" type="button" data-action="run-open" data-id="${esc(todo.id)}" title="Open ${isBotRun(run) ? 'the chat with' : 'the window of'} ${esc(runWhere(run))}">Answer ${esc(runName(run))}${OPEN_ICON}</button>`

/** On a card: what the agent asks, why it stopped, or what it did. */
function runSays(todo: Todo): string {
  const run = runs[todo.id]
  if (!run || isDone(todo) || !(needsYou(run) || (run.state === 'done' && run.report))) return ''
  const words = firstLine(run.report ?? run.note ?? '') || (run.state === 'waiting' ? `Waiting for an answer in its window${run.computerName ? ` on ${run.computerName}` : ''}` : '')
  const left = leftBy(todo).filter((f) => !f.on).length
  return words ? `<p class="card-says"><b>${esc(runText(run))}${left ? ` · ${left} left to do` : ''}</b> ${esc(words.slice(0, 240))}</p>${canAnswer(todo) ? `<div class="card-answer">${run.state === 'waiting' ? `<button class="answer-btn" type="button" data-action="answer" data-id="${esc(todo.id)}">Answer ${esc(runName(run))}</button>` : ''}${chatButton(todo)}</div>` : run.state === 'waiting' ? answerButton(todo, run) : ''}` : ''
}
const needsClass = (todo: Todo): string => (!isDone(todo) && runs[todo.id] && needsYou(runs[todo.id]) ? ' needs-you' : '')

/** What the agent left to do, each with a button that makes it a to-do. */
function leftHtml(todo: Todo): string {
  const left = leftBy(todo)
  if (!left.length) return ''
  const open = left.filter((f) => !f.on).length
  const add = (label: string, more: string, text: string): string => `<button class="link-btn" type="button" data-action="follow-add" data-id="${esc(todo.id)}"${more} aria-label="${esc(label)}">${text}</button>`
  const rows = left.map((f, i) => `<li><span>${esc(f.text)}</span>${f.on ? '<span class="left-on">Added</span>' : add(`Add to the board: ${f.text}`, ` data-value="${i}"`, 'Add')}</li>`).join('')
  return `<div class="run-left"><div class="left-head"><b>Left to do</b>${open > 1 ? add(`Add all ${open} to the board`, '', `Add all ${open}`) : ''}</div><ul>${rows}</ul></div>`
}

/** Where its report can be posted, and whether it was. */
export type ReportTo = { site: string; posted: boolean } | null
const postHtml = (todo: Todo, to: ReportTo): string =>
  !to ? '' : to.posted ? `<p class="run-hint">Posted on ${esc(to.site)}.</p>` : `<p class="run-post"><button class="link-btn" type="button" data-action="report-post" data-id="${esc(todo.id)}">Post it on ${esc(to.site)}…</button></p>`

/** Under Agent in the details: the run, why it did not start, and Try again. */
export function runHtml(todo: Todo, to: ReportTo = null): string {
  const run = runs[todo.id]
  const button = (text: string): string => `<button class="link-btn" type="button" data-action="agents-retry" data-id="${esc(todo.id)}">${text}</button>`
  if (!run) return ''
  const place = [run.workspace, run.branch].filter(Boolean).join(' · ')
  return `<div class="run-line"><span class="agent-dot is-${RUN_DOT[run.state]}" aria-hidden="true"></span><span><b>${esc(runText(run))}</b> · ${esc(runWhere(run))}${place ? `<br>${esc(place)}` : ''}${run.note ? `<br>${esc(run.note)}` : ''}${run.state === 'waiting' && !run.asks && !canAnswer(todo) ? `<br>It waits for an answer${run.computerName ? ` on ${esc(run.computerName)}` : ''}.<br>${answerButton(todo, run)}` : ''}${isBotRun(run) && run.chat && !canAnswer(todo) ? `<br>${chatButton(todo)}` : ''}${run.state === 'failed' ? `<br>${button('Try again')}` : ''}</span></div>${run.report ? `<div class="run-report${run.asks ? ' is-ask' : ''}"><b>${run.asks ? 'Its question' : 'What it did'}</b><div class="md">${renderMarkdown(run.asks ? run.report : reportBody(run.report), 'comment')}</div>${run.asks ? canAnswer(todo) ? '' : `${answerButton(todo, run)}<p class="run-hint">Opens its ${isBotRun(run) ? 'chat' : 'window'}${run.computerName ? ` on ${esc(run.computerName)}` : ''}; it carries on from there.</p>` : postHtml(todo, to)}${leftHtml(todo)}</div>` : ''}`
}

const BOT_ICON = icon16('<rect x="2.5" y="5.5" width="11" height="8" rx="2.2"/><path d="M8 5.5V3M6 9v1M10 9v1"/><circle cx="8" cy="2.4" r=".7"/>')
/** One-colour marks of the agents' own makers, from Simple Icons (CC0); the others get the robot. */
const AGENT_MARK: Partial<Record<string, string>> = {
  claude: 'm4.7144 15.9555 4.7174-2.6471.079-.2307-.079-.1275h-.2307l-.7893-.0486-2.6956-.0729-2.3375-.0971-2.2646-.1214-.5707-.1215-.5343-.7042.0546-.3522.4797-.3218.686.0608 1.5179.1032 2.2767.1578 1.6514.0972 2.4468.255h.3886l.0546-.1579-.1336-.0971-.1032-.0972L6.973 9.8356l-2.55-1.6879-1.3356-.9714-.7225-.4918-.3643-.4614-.1578-1.0078.6557-.7225.8803.0607.2246.0607.8925.686 1.9064 1.4754 2.4893 1.8336.3643.3035.1457-.1032.0182-.0728-.164-.2733-1.3539-2.4467-1.445-2.4893-.6435-1.032-.17-.6194c-.0607-.255-.1032-.4674-.1032-.7285L6.287.1335 6.6997 0l.9957.1336.419.3642.6192 1.4147 1.0018 2.2282 1.5543 3.0296.4553.8985.2429.8318.091.255h.1579v-.1457l.1275-1.706.2368-2.0947.2307-2.6957.0789-.7589.3764-.9107.7468-.4918.5828.2793.4797.686-.0668.4433-.2853 1.8517-.5586 2.9021-.3643 1.9429h.2125l.2429-.2429.9835-1.3053 1.6514-2.0643.7286-.8196.85-.9046.5464-.4311h1.0321l.759 1.1293-.34 1.1657-1.0625 1.3478-.8804 1.1414-1.2628 1.7-.7893 1.36.0729.1093.1882-.0183 2.8535-.607 1.5421-.2794 1.8396-.3157.8318.3886.091.3946-.3278.8075-1.967.4857-2.3072.4614-3.4364.8136-.0425.0304.0486.0607 1.5482.1457.6618.0364h1.621l3.0175.2247.7892.522.4736.6376-.079.4857-1.2142.6193-1.6393-.3886-3.825-.9107-1.3113-.3279h-.1822v.1093l1.0929 1.0686 2.0035 1.8092 2.5075 2.3314.1275.5768-.3218.4554-.34-.0486-2.2039-1.6575-.85-.7468-1.9246-1.621h-.1275v.17l.4432.6496 2.3436 3.5214.1214 1.0807-.17.3521-.6071.2125-.6679-.1214-1.3721-1.9246L14.38 17.959l-1.1414-1.9428-.1397.079-.674 7.2552-.3156.3703-.7286.2793-.6071-.4614-.3218-.7468.3218-1.4753.3886-1.9246.3157-1.53.2853-1.9004.17-.6314-.0121-.0425-.1397.0182-1.4328 1.9672-2.1796 2.9446-1.7243 1.8456-.4128.164-.7164-.3704.0667-.6618.4008-.5889 2.386-3.0357 1.4389-1.882.929-1.0868-.0062-.1579h-.0546l-6.3385 4.1164-1.1293.1457-.4857-.4554.0608-.7467.2307-.2429 1.9064-1.3114Z',
  cursor: 'M11.503.131 1.891 5.678a.84.84 0 0 0-.42.726v11.188c0 .3.162.575.42.724l9.609 5.55a1 1 0 0 0 .998 0l9.61-5.55a.84.84 0 0 0 .42-.724V6.404a.84.84 0 0 0-.42-.726L12.497.131a1.01 1.01 0 0 0-.996 0M2.657 6.338h18.55c.263 0 .43.287.297.515L12.23 22.918c-.062.107-.229.064-.229-.06V12.335a.59.59 0 0 0-.295-.51l-9.11-5.257c-.109-.063-.064-.23.061-.23'
}
const agentIcon = (agent: string): string => (Object.hasOwn(AGENT_MARK, agent) ? `<svg class="brand-mark" viewBox="0 0 24 24" aria-hidden="true"><path d="${AGENT_MARK[agent]}"/></svg>` : BOT_ICON)
/** The bots' own pictures, by the bot's id. */
let faces: Faces = {}
export const setFaces = (next: Faces): void => void (faces = next)
const botIcon = (id: string | undefined): string => (id && Object.hasOwn(faces, id) ? `<img class="bot-face" src="${esc(faces[id])}" alt="" />` : BOT_ICON)
const runIcon = (run: Run): string => (run.bot ? botIcon(run.bot.id) : agentIcon(run.agent))
const runFace = (run: Run, title = ''): string => agentFace(run.agent, title, runIcon(run))
const agentFace = (agent: string, title = '', icon = agentIcon(agent)): string => `<span class="who is-agent" data-agent="${esc(agent)}"${title ? ` title="${esc(title)}"` : ''}>${icon}</span>`
/** The agent a to-do was given to, when its turn came or is still to come. */
const givenTo = (todo: Todo): Run | null => (!isDone(todo) && (runs[todo.id]?.auto || (runs[todo.id] && isBotRun(runs[todo.id]))) ? runs[todo.id] : null)

/** The agent among the people on a card or row. */
function agentMark(todo: Todo): string {
  const run = givenTo(todo)
  return run ? runFace(run, `Given to ${runWhere(run)}: ${runText(run)}`) : ''
}

/** The Bots row of the details: the bot or agent it was given to, and a menu that gives it to one. */
export function agentPersonHtml(todo: Todo, open = false, active = -1): { chip: string; give: string } {
  if (isDone(todo)) return { chip: '', give: '' }
  const run = givenTo(todo)
  const name = esc(run ? runName(run) : agentName(pilot.agent))
  const again = run?.state === 'done' || run?.state === 'stopped'
  const busy = run !== null && isBusy(run)
  // A bot may be at work, so letting go asks first; an agent's start is undone in Orca.
  const take = run && (!busy || isBotRun(run)) ? `<button class="label-x" type="button" data-action="${busy ? 'take-ask' : 'agents-take'}" data-id="${esc(todo.id)}" aria-label="Take it back from ${name}" title="Take it back from ${name}">${X_ICON}</button>` : ''
  const sure = run && busy && asking === todo.id ? `<span class="take-ask"><span>Take it back from ${name}? ${run.state === 'asked' || run.state === 'starting' ? 'It may not have started yet.' : 'It may carry on in its chat: open it to stop it there.'}</span><button class="text-btn danger" type="button" data-action="agents-take" data-id="${esc(todo.id)}">Take it back</button>${run.chat ? `<button class="text-btn" type="button" data-action="run-open" data-id="${esc(todo.id)}">Open its chat</button>` : ''}<button class="text-btn" type="button" data-action="take-keep">Keep</button></span>` : ''
  const chip = run ? `<span class="person">${runFace(run)}<span title="${esc(runWhere(run))}">${name}</span>${take}</span>` : ''
  const give = again ? `<button class="person-add" type="button" ${run.bot ? `data-action="bots-give" data-value="${esc(run.bot.id)}"` : 'data-action="agents-give"'} data-id="${esc(todo.id)}" title="${run.bot ? 'It starts on it again, in a new chat' : 'An agent starts on it when one is free, in its own copy of the project'}">+ ${name} again</button>` : ''
  const pick = !run || again ? menuHtml(HAND_MENU, 'Give to a bot or agent', open ? handItems() : [], '', open, active, 'person-pick', 'Give to a bot or agent', '', 'Bots start within about a minute; agents when one is free') : ''
  return { chip, give: give + pick + sure }
}

/** The menu on a card that gives it to an agent or a bot: its name carries the to-do. */
export const giveMenu = (id: string): string => `give:${id}`
/** The same menu in the details. */
export const HAND_MENU = 'hand'
export const handItems = (): MenuItem[] => botsFirst(giveItems())
const botsFirst = (items: MenuItem[]): MenuItem[] => items.sort((a, b) => Number(a.value.startsWith('agent:')) - Number(b.value.startsWith('agent:')))
/** What the menu offers: the agent set for the board first, then the others, then the bots. */
export function giveItems(): MenuItem[] {
  const agents = agentItems().sort((a, b) => Number(b.value === pilot.agent) - Number(a.value === pilot.agent))
  return [
    ...agents.map((a) => ({ value: `agent:${a.value}`, label: a.label, group: 'Agents', mark: agentIcon(a.value), title: 'Starts when an agent is free, in its own copy of the project' })),
    ...bots.map((b) => ({ value: `bot:${b.id}`, label: b.name, group: 'Your bots', mark: botIcon(b.id), ...(b.server ? { hint: b.server } : {}), title: `Starts within about a minute, in a new chat${b.server ? ` on ${b.server}` : ''}` })),
    ...(captainBots?.there === false ? [{ value: 'get-bots', label: 'Make a bot with Captain Bots', group: bots.length ? 'Your bots' : 'Bots', mark: OPEN_ICON }] : [])
  ]
}
/** People as menu rows; `value` leads with `person:`. */
const personRows = (list: readonly Person[], people: People, key: string): MenuItem[] =>
  list
    .filter((p) => atKey(p.login).includes(key) || atKey(p.name).includes(key) || (isMe(people, p.login) && 'me'.startsWith(key)))
    .map((p) => ({ value: `person:${p.login}`, label: p.name, group: 'People', mark: `<span class="who${isMe(people, p.login) ? ' is-me' : ''}">${esc(initials(p.name))}</span>`, ...(isMe(people, p.login) ? { hint: 'You' } : p.login === p.name ? {} : { hint: p.login }) }))
const someoneNew = (typed: string, divider: boolean): MenuItem => ({ value: `new:${typed}`, label: `Someone new: ${typed}`, divider, mark: `<span class="who">${esc(initials(typed))}</span>` })

/** The People field's menu in the details: who is not on the to-do yet. */
export function personItems(typed: string, people: People, todos: readonly Todo[], todo: Todo): MenuItem[] {
  const key = atKey(typed)
  const items = personRows(peopleToAdd(people, todos, todo), people, key).map(({ group: _, ...i }) => i)
  const known = key === 'me' || everyone(people, todos).some((p) => atKey(p.login) === key || atKey(p.name) === key)
  return key && !known && !typed.includes(',') ? [...items, someoneNew(typed.trim(), items.length > 0)] : items
}

/** The menu of Add a to-do after an `@`: people, then the agents and bots, which start on it once it is added. */
export function whoItems(typed: string, people: People, todos: readonly Todo[]): MenuItem[] {
  const key = atKey(typed)
  const all = everyone(people, todos)
  const workers = handItems().filter((i) => i.value !== 'get-bots')
  const items: MenuItem[] = [
    ...personRows(all, people, key),
    ...workers
      .filter((i) => atKey(i.label).includes(key))
      .map((i) => ({ ...i, group: i.value.startsWith('bot:') ? 'Your bots: start once it is added' : 'Agents: start once it is added' }))
  ]
  const known = key === 'me' || [...all.flatMap((p) => [p.login, p.name]), ...workers.map((i) => i.label)].some((n) => atKey(n) === key)
  return key && !known ? [...items, someoneNew(typed, items.length > 0)] : items
}

/** On a card: the menu that gives it to someone, or a button that takes it back while it waits. */
function giveButton(todo: Todo): string {
  const run = givenTo(todo)
  if (isDone(todo) || (run && isBusy(run))) return ''
  const id = esc(todo.id)
  if (run?.state === 'asked') return `<button class="card-tool is-given" type="button" data-action="agents-take" data-id="${id}" aria-label="Take it back from ${esc(runName(run))}" title="Take it back from ${esc(runName(run))}">${runIcon(run)}</button>`
  const open = giving?.id === todo.id
  return menuHtml(giveMenu(todo.id), BOT_ICON, open ? giveItems() : [], '', open, open && giving ? giving.active : -1, 'card-give', 'Give it to an agent or a bot', '', 'Give it to an agent or a bot')
}
/** The card whose give menu is open. */
let giving: { id: string; active: number } | null = null
export const setGiving = (next: typeof giving): void => void (giving = next)
/** The to-do whose bot was asked to let go once. */
let asking: string | null = null
export const setAsking = (id: string | null): void => void (asking = id)
/** Whether our other plugin is in this Orca; null until looked up. */
export type CaptainBots = { there: boolean; on: boolean } | null
let captainBots: CaptainBots = null
export const setCaptainBots = (next: CaptainBots): void => void (captainBots = next)

export const CAPTAIN_BOTS_URL = 'https://orca.dev/plugins/aishipcaptains/captain-bots'
/** Our other plugin, as a row of Settings: open it when it is here, else get it. */
export function captainBotsHtml(): string {
  const here = captainBots?.there === true
  const hint = !here ? 'Our free plugin that gives Orca’s bots a job, a voice and limits. Then give them to-dos here.' : captainBots?.on ? 'Installed. Its bots take to-dos from this board.' : 'Installed, but off. Turn it on in Orca, under Settings › Plugins.'
  const inside = `<span class="setting-text"><span class="setting-name">Captain Bots</span><span class="setting-hint">${hint}</span></span>`
  if (here && !captainBots?.on) return `<div class="setting">${inside}</div>`
  return here
    ? `<button class="setting setting-link" type="button" data-action="captain-bots">${inside}<span class="setting-value">Open${NEXT_ICON}</span></button>`
    : `<a class="setting setting-link" href="${CAPTAIN_BOTS_URL}" data-action="link" data-href="${CAPTAIN_BOTS_URL}" title="${CAPTAIN_BOTS_URL}">${inside}<span class="setting-value">Get it${OPEN_ICON}</span></a>`
}

const PAUSE_ICON = '<svg viewBox="0 0 16 16" aria-hidden="true"><path d="M6 4v8M10 4v8"/></svg>'
const RESUME_ICON = '<svg viewBox="0 0 16 16" aria-hidden="true"><path d="M5.5 3.8v8.4l6.5-4.2z"/></svg>'
/** How many agents and bots work and wait on `todos`, as one pill with a pause button; nothing while none of them was given to one. */
export function agentsBarHtml(todos: readonly Todo[]): string {
  const here = todos.flatMap((t) => (runs[t.id] && !isDone(t) ? [[t.id, runs[t.id]] as const] : []))
  const given = here.filter(([, r]) => r.auto || isBotRun(r))
  const n = given.filter(([, r]) => (isBusy(r) || (isBotRun(r) && r.state === 'asked')) && r.state !== 'waiting').length
  const needs = here.filter(([, r]) => needsYou(r))
  const waiting = given.filter(([, r]) => r.auto && r.state === 'asked').length
  if (!n && !waiting && !needs.length && !pilot.paused) return ''
  const text = [pilot.paused ? 'Paused' : '', n ? `${n} at work` : '', waiting ? `${waiting} in line` : '']
  const title = pilot.paused ? (pilot.why ?? 'No new agents start') : `Up to ${pilot.max} at a time${pilot.runnerName ? ` on ${pilot.runnerName}` : ''}`
  const call = needs.length ? `<button class="needs-btn" type="button" data-action="open" data-id="${esc(needs[0][0])}">${needs.length === 1 ? '1 needs you' : `${needs.length} need you`}</button>` : ''
  const said = text.filter(Boolean).join(' · ')
  const label = pilot.paused ? 'Resume: agents start again' : 'Pause: no new agents start; those at work and your bots carry on'
  return `<div class="agents-bar${pilot.paused ? ' is-paused' : ''}" title="${esc(title)}">${BOT_ICON}${call}${said ? `<span>${said}</span>` : ''}<button class="pause-btn" type="button" data-action="agents-pause" data-value="${pilot.paused ? 'off' : 'on'}" aria-label="${label}" title="${label}">${pilot.paused ? RESUME_ICON : PAUSE_ICON}</button></div>`
}

/** Whose to-dos show: `any`, `all` given to an agent or bot, `bots`, `needs`, `agent:<id>` or `bot:<id>`. */
export type CrewFilter = string
export function matchesCrew(todo: Todo, crew: CrewFilter): boolean {
  if (crew === 'any') return true
  const run = runs[todo.id]
  const by = run && (run.auto || isBotRun(run)) ? run : null
  if (crew === 'needs') return Boolean(run && !isDone(todo) && needsYou(run))
  if (crew === 'all') return Boolean(run) || todo.sessions.length > 0
  if (crew === 'bots') return Boolean(by && isBotRun(by))
  if (crew.startsWith('bot:')) return by?.bot?.id === crew.slice(4)
  const agent = crew.slice('agent:'.length)
  return (run && !isBotRun(run) && run.agent === agent) || todo.sessions.some((s) => s.agent === agent)
}
/** `todos`: what shows without this filter. */
export function crewItems(todos: readonly Todo[], current: CrewFilter): MenuItem[] {
  const count = (crew: CrewFilter): number => todos.filter((t) => matchesCrew(t, crew)).length
  const agents = [...new Set(todos.flatMap((t) => [...(runs[t.id] && !isBotRun(runs[t.id]) ? [runs[t.id].agent] : []), ...t.sessions.flatMap((s) => s.agent ?? [])]))].sort()
  const named = new Map([...bots.map((b) => [b.id, b.name] as const), ...Object.values(runs).flatMap((r) => (r.bot ? [[r.bot.id, r.bot.name] as const] : []))])
  const rows: MenuItem[] = [
    { value: 'all', label: 'Any agent or bot' },
    { value: 'needs', label: 'Needs you' },
    { value: 'bots', label: 'Any bot', group: 'Bots', mark: BOT_ICON },
    ...[...named].map(([id, name]) => ({ value: `bot:${id}`, label: name, group: 'Bots', mark: botIcon(id) })),
    ...agents.map((a) => ({ value: `agent:${a}`, label: agentName(a), group: 'Agents', mark: agentIcon(a) }))
  ]
  return [{ value: 'any', label: 'All to-dos' }, ...rows.map((r) => ({ ...r, hint: String(count(r.value)) })).filter((r) => r.hint !== '0' || r.value === current)]
}
/** Hidden until something was given to an agent or a bot. */
export function crewMenuHtml(todos: readonly Todo[], crew: CrewFilter, open: boolean, active: number): string {
  const items = crewItems(todos, crew)
  if (items.length === 1 && crew === 'any') return ''
  const on = items.find((i) => i.value === crew)
  return menuHtml('crew', crew === 'any' ? 'Agents' : `<span class="crew-on">${on?.mark ?? BOT_ICON}${esc(on?.label ?? 'Agents')}</span>`, items, crew, open, active, `priority crew-menu${crew === 'any' ? '' : ' is-on'}`, 'Agent and bot filter')
}

/** The People filter's rows, with how many open to-dos each has; `todos`: what shows without it. */
export function givenItems(todos: readonly Todo[], people: People, current: GivenFilter): MenuItem[] {
  const open = todos.filter((t) => !isDone(t))
  const rows: MenuItem[] = [
    { value: 'me', label: 'Mine' },
    { value: 'others', label: 'Not mine' },
    { value: 'nobody', label: 'Nobody yet' },
    ...everyone(people, todos)
      .filter((p) => !isMe(people, p.login))
      .map((p) => ({ value: `person:${p.login}`, label: p.name, group: 'People' }))
  ]
  const counted = rows.map((r) => ({ ...r, hint: String(open.filter((t) => matchesGiven(people, t, r.value)).length) }))
  return [{ value: 'any', label: 'Everyone' }, ...counted.filter((r) => !r.group || r.hint !== '0' || r.value === current)]
}
export function givenMenuHtml(todos: readonly Todo[], people: People, given: GivenFilter, open: boolean, active: number): string {
  const items = givenItems(todos, people, given)
  const label = given === 'any' ? 'People' : (items.find((i) => i.value === given)?.label ?? 'People')
  return menuHtml('given', `<span class="crew-on">${PERSON_ICON}<span class="given-name">${esc(label)}</span></span>`, items, given, open, active, `priority given-menu${given === 'any' ? '' : ' is-on'}`, 'People filter')
}

const PEEK_MAX = 240
/** What pointing at a to-do shows: its title and the start of its description, as plain text. */
export function peek(todo: Todo): string {
  const text = todo.description
    .replace(/<!--[^]*?-->/g, '')
    .replace(/^\s*(?:```.*|#{1,6}\s+|>\s?)/gm, '')
    .replace(/^(\s*)[-*+]\s+(?:\[([ xX])\]\s+)?/gm, (_, pad: string, tick?: string) => `${pad}${tick === undefined ? '•' : tick === ' ' ? '☐' : '☑'} `)
    .replace(/!?\[([^\]]*)\]\([^)]*\)/g, '$1')
    .replace(/\*\*|__|`/g, '')
    .replace(/\n\s*\n+/g, '\n')
    .trim()
  const chars = [...text]
  const short = chars.length > PEEK_MAX ? `${chars.slice(0, PEEK_MAX).join('').replace(/\s+\S*$/, '')}…` : text
  return short ? `${todo.title}\n\n${short}` : todo.title
}

/** `leaving`: ticked done a moment ago, still shown where it was; `child`: indented under its parent, which the indent names, so no parent label. The parent label and sub-issue chip sit outside the title, so they stay while its chips wrap away. */
function rowHtml(todo: Todo, colors: Colors, showProject: boolean, leaving: boolean, projectColors: Colors, family: Family, child = false): string {
  const id = esc(todo.id)
  const name = esc(PRIORITY_NAME[todo.priority ?? 'none'])
  const project = showProject && todo.project ? projectChip(todo.project, projectColors) : ''
  const kin = (child ? '' : parentLabelHtml(family.parent)) + subChipHtml(family.subs)
  return `<div class="row${needsClass(todo)}${isDone(todo) ? ' is-done' : ''}${leaving ? ' is-leaving' : ''}${child ? ' is-child' : ''}" data-color="${esc(noteColor(todo, projectColors))}" draggable="true" data-drag-id="${id}">
  ${statusIcon(todo)}
  <button class="title" type="button" data-action="open" data-id="${id}" title="${esc(peek(todo))}"><span class="title-text">${esc(todo.title)}</span>${sessionChip(todo, 'span')}${runChip(todo)}${project}${labelsHtml(todo, colors)}${progressHtml(todo)}</button>${kin ? `<span class="row-kin" data-action="open" data-id="${id}">${kin}</span>` : ''}${linksHtml(todo, 1)}${whoHtml(todo, known)}${agentMark(todo)}${refHtml(todo, 'row-ref')}${sizeChip(todo.size)}
  <button class="prio" type="button" data-action="cycle" data-id="${id}" aria-label="Priority ${name}, change" title="Priority: ${name} (click to change)"${isDone(todo) ? ' disabled' : ''}>${priorityChip(todo.priority)}</button>
</div>`
}

/** To-dos ticked done a moment ago (id → the status they had) stay in place until app.ts lets them go. */
export type Leaving = ReadonlyMap<string, Status>

/** Places leaving to-dos under the status they had; the others are returned as they are. */
const placed = (todos: readonly Todo[], leaving: Leaving): Todo[] =>
  todos.map((t) => {
    const from = leaving.get(t.id)
    return from && isDone(t) ? { ...t, status: from, doneAt: null } : t
  })

export type Layout = 'list' | 'board'

const LIST_ICON = '<svg viewBox="0 0 16 16" aria-hidden="true"><path d="M5.5 4h8M5.5 8h8M5.5 12h8M2.5 4h.01M2.5 8h.01M2.5 12h.01"/></svg>'
export const BOARD_ICON = '<svg viewBox="0 0 16 16" aria-hidden="true"><rect x="2" y="2.5" width="3.5" height="11" rx="1"/><rect x="6.25" y="2.5" width="3.5" height="7" rx="1"/><rect x="10.5" y="2.5" width="3.5" height="9" rx="1"/></svg>'
const REFRESH_ICON = icon16('<path d="M13.5 8a5.5 5.5 0 1 1-5.5-5.5c1.54 0 3.02.61 4.12 1.68L13.5 5.5"/><path d="M13.5 2.5v3h-3"/>')
export const EXPAND_ICON = icon16('<path d="M9.5 2.5h4v4M13.5 2.5 9 7M6.5 13.5h-4v-4M2.5 13.5 7 9"/>')
const GUIDE_ICON = icon16('<circle cx="8" cy="8" r="6"/><path d="M6.3 6.3a1.75 1.75 0 0 1 3.4.6c0 1.15-1.7 1.5-1.7 2.6"/><path d="M8 11.5h.01"/>')

/** The Refresh button: hidden unless a project is connected to a folder; `busy` spins while it reads them. */
export type Refresh = 'off' | 'idle' | 'busy'

/** Refresh shows only when some project is connected to a folder. */
export const refreshOf = (projects: readonly Project[], busy: boolean, issues = false): Refresh =>
  issues || projects.some(isConnected) ? (busy ? 'busy' : 'idle') : 'off'

/** Bar and legend order. */
const SUMMARY_ORDER = ['done', 'review', 'doing', 'ready', 'backlog'] as const

const GEAR_ICON =
  '<svg class="gear" viewBox="0 0 24 24" aria-hidden="true"><path d="M12.22 2h-.44a2 2 0 0 0-2 2v.18a2 2 0 0 1-1 1.73l-.43.25a2 2 0 0 1-2 0l-.15-.08a2 2 0 0 0-2.73.73l-.22.38a2 2 0 0 0 .73 2.73l.15.1a2 2 0 0 1 1 1.72v.51a2 2 0 0 1-1 1.74l-.15.09a2 2 0 0 0-.73 2.73l.22.38a2 2 0 0 0 2.73.73l.15-.08a2 2 0 0 1 2 0l.43.25a2 2 0 0 1 1 1.73V20a2 2 0 0 0 2 2h.44a2 2 0 0 0 2-2v-.18a2 2 0 0 1 1-1.73l.43-.25a2 2 0 0 1 2 0l.15.08a2 2 0 0 0 2.73-.73l.22-.39a2 2 0 0 0-.73-2.73l-.15-.08a2 2 0 0 1-1-1.74v-.5a2 2 0 0 1 1-1.74l.15-.09a2 2 0 0 0 .73-2.73l-.22-.38a2 2 0 0 0-2.73-.73l-.15.08a2 2 0 0 1-2 0l-.43-.25a2 2 0 0 1-1-1.73V4a2 2 0 0 0-2-2z"/><circle cx="12" cy="12" r="3"/></svg>'

/** Progress: a bar split by status, `n of m done`, and a legend of the non-empty statuses. */
export function summaryHtml(todos: readonly Todo[]): string {
  const n = counts(todos)
  const present = SUMMARY_ORDER.filter((s) => n[s] > 0)
  const segments = present.map((s) => `<span class="seg" data-status="${s}" data-n="${n[s]}"></span>`).join('')
  const percent = n.all ? Math.round((n.done / n.all) * 100) : 0
  const text = n.all ? `${n.done} of ${n.all} done · ${percent}%` : 'Nothing to do yet'
  const legend = present
    .map(
      (s) =>
        `<span class="legend-item" data-status="${s}" title="${n[s]} ${STATUS_NAME[s].toLowerCase()}"><span class="legend-dot" aria-hidden="true"></span>${n[s]}<span class="sr-only"> ${STATUS_NAME[s].toLowerCase()}</span></span>`
    )
    .join('')
  return `<div class="summary">
  <div class="bar" role="progressbar" aria-label="Done" aria-valuemin="0" aria-valuemax="${n.all}" aria-valuenow="${n.done}" aria-valuetext="${n.done} of ${n.all} done">${segments}</div>
  <p class="summary-line"><span>${text}</span>${legend ? `<span class="legend">${legend}</span>` : ''}</p>
</div>`
}

/** `expand`: the panel's button that opens the large view, a tab of its own; `page`: the open page whose button shows on. */
export function headerHtml(
  todos: readonly Todo[],
  searching: boolean,
  title = '<h1>To-dos</h1>',
  layout: Layout | null = null,
  refresh: Refresh = 'off',
  page: 'settings' | 'guide' | 'connect' | 'issues' | null = null,
  expand = false
): string {
  const next = layout === 'list' ? 'board' : 'list'
  const toggleLabel = next === 'board' ? 'Board view' : 'List view'
  const toggle =
    layout === null
      ? ''
      : `\n  <button class="icon-btn" type="button" data-action="layout" data-value="${next}" aria-label="${toggleLabel}" title="${toggleLabel}">${next === 'board' ? BOARD_ICON : LIST_ICON}</button>`
  const large = expand
    ? `\n  <button class="icon-btn expand-btn" type="button" data-action="expand" aria-label="Open large" title="Open large">${EXPAND_ICON}</button>`
    : ''
  const busy = refresh === 'busy'
  const reload =
    refresh === 'off'
      ? ''
      : `\n  <button class="icon-btn refresh${busy ? ' is-busy' : ''}" type="button" data-action="refresh" aria-label="Read again" title="Read issues and connected folders again"${busy ? ' aria-busy="true"' : ''}>${REFRESH_ICON}</button>`
  return `<div class="head-text">${title}</div>
<div class="head-actions">${reload}${toggle}${large}
  <button class="icon-btn${searching ? ' is-on' : ''}" type="button" data-action="search" aria-label="Search" title="Search (/)"><svg viewBox="0 0 16 16" aria-hidden="true"><circle cx="7" cy="7" r="4.5"/><path d="m10.5 10.5 3 3"/></svg></button>
  <button class="icon-btn issues-btn${page === 'issues' ? ' is-on' : ''}" type="button" data-action="issues" aria-label="GitHub and GitLab issues" title="GitHub and GitLab issues">${ISSUES_ICON}</button>
  <button class="icon-btn folder-btn${page === 'connect' ? ' is-on' : ''}" type="button" data-action="connect" aria-label="Connect a folder" title="Connect a folder">${FOLDER_ICON}</button>
  <button class="icon-btn guide-btn${page === 'guide' ? ' is-on' : ''}" type="button" data-action="guide" aria-label="Guide" title="Guide">${GUIDE_ICON}</button>
  <button class="icon-btn${page === 'settings' ? ' is-on' : ''}" type="button" data-action="settings" aria-label="Settings" title="Settings">${GEAR_ICON}</button>
</div>
${summaryHtml(todos)}`
}

/** Counts ignore the priority filter. */
export function tabsHtml(todos: readonly Todo[], current: Filter): string {
  const n = counts(todos)
  return (['active', 'backlog', 'done', 'all'] as const)
    .filter((f) => f !== 'backlog' || isShown(columns, 'backlog'))
    .map(
      (f) =>
        `<button class="tab" type="button" role="tab" aria-selected="${f === current}" data-action="filter" data-value="${f}">${f === 'backlog' || f === 'done' ? esc(STATUS_NAME[f]) : f === 'all' ? 'All' : 'Active'}<span class="n">${n[f]}</span></button>`
    )
    .join('')
}

const sizeName = (size: Size | 'none'): string => (size === 'none' ? 'No size' : SIZE_NAME[size])

/** Empty when no priority or size filter is on. */
export function filterNoteHtml(shown: number, total: number, priority: PriorityFilter, size: SizeFilter = 'any'): string {
  const only = [...(priority === 'any' ? [] : [PRIORITY_NAME[priority]]), ...(size === 'any' ? [] : [size === 'none' ? 'No size' : `Size ${size.toUpperCase()}`])]
  if (!only.length) return ''
  return `<span>Only ${only.map((name) => `<strong>${esc(name)}</strong>`).join(' and ')} · ${shown} of ${total}</span><button class="text-btn" type="button" data-action="clear-priority">Clear filter</button>`
}

export function priorityItems(todos: readonly Todo[], current: Filter): MenuItem[] {
  const inTab = priorityCounts(todos.filter((t) => matchesStatus(t, current)))
  return [
    { value: 'any', label: 'Any priority' },
    ...(['high', 'med', 'low', 'none'] as const).map((p) => ({
      value: p,
      label: PRIORITY_NAME[p],
      hint: String(inTab[p]),
      mark: `<span class="menu-dot" data-color="${esc(p === 'none' ? 'gray' : PRIORITY_COLOR[p])}"></span>`
    }))
  ]
}

/** Counts follow the current tab; a chosen level shows as its pill. */
export function priorityMenuHtml(
  todos: readonly Todo[],
  current: Filter,
  priority: PriorityFilter,
  open: boolean,
  active: number
): string {
  const label =
    priority === 'any'
      ? 'Priority'
      : `<span class="chip" data-color="${esc(priority === 'none' ? 'gray' : PRIORITY_COLOR[priority])}">${esc(PRIORITY_NAME[priority])}</span>`
  return menuHtml('priority', label, priorityItems(todos, current), priority, open, active, `priority${priority === 'any' ? '' : ' is-on'}`, 'Priority filter')
}

/** Like the priority menu, for sizes; a chosen one shows as its T-shirt. */
export function sizeItems(todos: readonly Todo[], current: Filter): MenuItem[] {
  const inTab = todos.filter((t) => matchesStatus(t, current))
  return [
    { value: 'any', label: 'Any size' },
    ...[...SIZES, 'none' as const].map((s) => ({
      value: s,
      label: sizeName(s),
      hint: String(inTab.filter((t) => (t.size ?? 'none') === s).length),
      mark: s === 'none' ? '<span class="menu-dot" data-color="gray"></span>' : sizeChip(s)
    }))
  ]
}

export function sizeMenuHtml(todos: readonly Todo[], current: Filter, size: SizeFilter, open: boolean, active: number): string {
  const label = size === 'any' ? 'Size' : size === 'none' ? '<span class="chip" data-color="gray">No size</span>' : sizeChip(size)
  return menuHtml('size', label, sizeItems(todos, current), size, open, active, `priority size-menu${size === 'any' ? '' : ' is-on'}`, 'Size filter')
}

const empty = (title: string, hint: string, more = ''): string =>
  `<div class="empty"><p class="empty-title">${esc(title)}</p><p class="empty-hint">${esc(hint)}</p>${more}</div>`

/** Grouped by status once there is more than one; each group is a drop zone. `nested`: shown sub-issues sit under their shown parent instead of in their own group; `all`: every to-do, for parents out of scope. */
export function listHtml(
  todos: readonly Todo[],
  current: Filter,
  query: string,
  priority: PriorityFilter,
  colors: Colors,
  showProject = true,
  leaving: Leaving = new Map(),
  projectColors: Colors = {},
  nested = false,
  all: readonly Todo[] = todos,
  connect: string | null = null,
  size: SizeFilter = 'any',
  more: More = {}
): string {
  const shown = visibleTodos(placed(todos, leaving), current, query, priority, size)
  if (shown.length === 0) {
    const q = query.trim()
    if (q) return empty('No matches', `Nothing matches “${q}”.`)
    if (size !== 'any') return empty(priority === 'any' ? `No to-dos ${size === 'none' ? 'without a size' : `of size ${size.toUpperCase()}`}` : 'No to-dos with both filters', 'Clear the filter to see the rest.')
    if (priority !== 'any') {
      const what = priority === 'none' ? 'without a priority' : `with ${PRIORITY_NAME[priority]} priority`
      return empty(`No to-dos ${what}`, 'Clear the filter to see the rest.')
    }
    // A focused project with no to-dos at all, not yet connected, offers a folder.
    const offer =
      connect && todos.length === 0
        ? `<p class="empty-hint empty-connect">Keep this project's to-dos in a repo? <button class="link-btn" type="button" data-action="connect" data-tag="${esc(connect)}">Connect a folder</button></p>`
        : ''
    if (current === 'done') return empty('Nothing done yet', 'Finished to-dos show up here.', offer)
    if (current === 'backlog') return empty('Backlog is empty', 'Ideas and later work wait here until they are ready.', offer)
    return empty('All clear', 'Add one above, such as “Fix login #auth !high +project”.', offer || (todos.length === 0 ? '<p class="empty-hint empty-connect"><button class="link-btn" type="button" data-action="issues">Bring in issues</button> from GitHub or GitLab.</p>' : ''))
  }
  const byId = new Map(todos.map((t) => [t.id, t]))
  const shownIds = new Set(shown.map((t) => t.id))
  // Nested: each top row brings its shown sub-issues along, and the group counts them all.
  const groups = (['review', 'doing', 'ready', 'backlog', 'done'] as const)
    .map((status) => ({
      status,
      items: shown
        .filter((t) => t.status === status && !(nested && t.parentId !== null && shownIds.has(t.parentId)))
        .flatMap((t) => [{ t, child: false }, ...(nested ? shown.filter((c) => c.parentId === t.id).map((c) => ({ t: c, child: true })) : [])])
    }))
    .filter((g) => g.items.length > 0)
  const titled = groups.length > 1
  const row = (t: Todo, child: boolean): string => {
    const real = byId.get(t.id) ?? t
    return rowHtml(real, colors, showProject, real !== t, projectColors, familyOf(all, real), child)
  }
  return groups
    .map((g) => {
      // Never between a to-do and its nested sub-issues.
      let limit = more[g.status] ?? PAGE
      while (g.items[limit]?.child) limit++
      const rows = g.items.slice(0, limit).map((i) => row(i.t, i.child))
      if (g.items.length > limit) rows.push(moreHtml(g.status, g.items.length - limit, g.items[limit].t.id))
      return `${titled ? `<div class="group" data-color="${esc(STATUS_COLOR[g.status])}"><span class="dot"></span>${esc(STATUS_NAME[g.status])}<span class="n">${g.items.length}</span></div>` : ''}<div class="group-items" data-drop-status="${esc(g.status)}">${rows.join('')}</div>`
    })
    .join('')
}

const OPEN_ICON = icon16('<path d="M9.5 3H13v3.5M13 3 7.5 8.5M11.5 9.5V12a1.5 1.5 0 0 1-1.5 1.5H4A1.5 1.5 0 0 1 2.5 12V6A1.5 1.5 0 0 1 4 4.5h2.5"/>')
const COPY_ICON = icon16('<rect x="5.5" y="5.5" width="7.5" height="7.5" rx="1.5"/><path d="M10.5 3.2H4.7a1.5 1.5 0 0 0-1.5 1.5v5.8"/>')
const COPIED_ICON = icon16('<path d="M3.5 8.5 6.5 11.5 12.5 5"/>')

/** Over the card's address while the card is pointed at: its number and name as text, to its issue, and to an agent. */
function cardToolsHtml(todo: Todo): string {
  const issue = issueLink(todo.links)
  const name = issue?.site === 'gitlab' ? 'GitLab' : issue?.site === 'github' ? 'GitHub' : 'the browser'
  const open = issue ? `<button class="card-tool" type="button" data-action="link" data-href="${esc(issue.href)}" aria-label="Open the issue on ${name}" title="Open ${esc(issue.number)} on ${name}">${OPEN_ICON}</button>` : ''
  return `<span class="card-tools"><button class="card-tool" type="button" data-action="copy-card" data-id="${esc(todo.id)}" aria-label="Copy the number and name" title="Copy “${esc(cardText(todo))}”"><span class="copy-idle">${COPY_ICON}</span><span class="copy-done">${COPIED_ICON}</span></button>${open}${giveButton(todo)}</span>`
}

/** A note's colour on Sticky notes: its project's, else yellow. */
const noteColor = (todo: Todo, colors: Colors): string => (todo.project ? tagColor(todo.project.toLowerCase(), colors) : 'yellow')

/** Title; then parent, project and labels; then a quiet line of people, priority, size, progress, sub-issues, links and the agent session. */
function cardHtml(todo: Todo, colors: Colors, showProject: boolean, leaving: boolean, projectColors: Colors, family: Family): string {
  const id = esc(todo.id)
  const meta = [
    parentLabelHtml(family.parent),
    showProject && todo.project ? projectChip(todo.project, projectColors) : '',
    labelsHtml(todo, colors)
  ].join('')
  const end = whoHtml(todo, known) + agentMark(todo) + (todo.priority ? priorityChip(todo.priority) : '') + sizeChip(todo.size)
  const says = runSays(todo)
  const foot = [end ? `<span class="card-end">${end}</span>` : '', progressHtml(todo), subChipHtml(family.subs), linksHtml(todo, 2), sessionChip(todo, 'button'), says ? '' : runChip(todo)].join('')
  return `<article class="card${needsClass(todo)}${isDone(todo) ? ' is-done' : ''}${leaving ? ' is-leaving' : ''}" draggable="true" data-drag-id="${id}" data-action="open" data-id="${id}" tabindex="0" title="${esc(peek(todo))}" data-color="${esc(noteColor(todo, projectColors))}">
  <div class="card-head">${statusIcon(todo)}<p class="card-title"><span>${esc(todo.title)}</span></p>${refHtml(todo, 'card-ref')}${cardToolsHtml(todo)}</div>${meta ? `<div class="card-meta">${meta}</div>` : ''}${foot ? `<div class="card-foot">${foot}</div>` : ''}${says}
</article>`
}

/** How many cards a column or list group shows at first, and adds with each Load more. */
export const PAGE = 10
/** What Load more has opened: how many a status shows, when more than PAGE. */
export type More = Partial<Record<Status, number>>

/** The end of a shortened column. `next` is the first to-do it hides, so a card dropped at the end lands before it. */
const moreHtml = (status: Status, hidden: number, next: string): string =>
  `<button class="load-more" type="button" data-action="more" data-value="${esc(status)}" data-next="${esc(next)}">Load more<span class="n">${hidden}</span></button>`

export function boardHtml(
  todos: readonly Todo[],
  query: string,
  priority: PriorityFilter,
  colors: Colors,
  showProject = true,
  leaving: Leaving = new Map(),
  projectColors: Colors = {},
  all: readonly Todo[] = todos,
  size: SizeFilter = 'any',
  more: More = {}
): string {
  const shown = visibleTodos(placed(todos, leaving), 'all', query, priority, size)
  const byId = new Map(todos.map((t) => [t.id, t]))
  return shownStatuses().map((status) => {
    const items = shown.filter((t) => t.status === status)
    const limit = more[status] ?? PAGE
    const cards = items.slice(0, limit).map((t) => {
      const real = byId.get(t.id) ?? t
      return cardHtml(real, colors, showProject, real !== t, projectColors, familyOf(all, real))
    })
    return `<section class="column" aria-label="${esc(STATUS_NAME[status])}">
  <header class="column-head" data-color="${esc(STATUS_COLOR[status])}"><span class="dot"></span>${esc(STATUS_NAME[status])}<span class="n">${items.length}</span></header>
  <div class="column-items" data-drop-status="${esc(status)}">${cards.join('') || `<p class="column-empty">Drop here</p>`}${items.length > limit ? moreHtml(status, items.length - limit, items[limit].id) : ''}</div>
</section>`
  }).join('')
}

const WORKSPACE_ICON = '<svg viewBox="0 0 16 16" aria-hidden="true"><rect x="2" y="3" width="12" height="10" rx="2"/><path d="m5 6.5 1.75 1.5L5 9.5M8.5 10H11"/></svg>'
const NO_PROJECT_MARK = '<span class="project is-none"><span class="dot"></span></span>'

/** The focus menu's last item, which opens the Manage projects page. */
export const MANAGE_PROJECTS = 'manage-projects'
/** The focus menu's item that follows the workspace open in Orca. */
export const FOLLOW_WORKSPACE = 'follow'
const FOLLOW_ICON = '<svg viewBox="0 0 16 16" aria-hidden="true"><circle cx="8" cy="8" r="4"/><circle cx="8" cy="8" r="1"/><path d="M8 1.5V4M8 12v2.5M1.5 8H4M12 8h2.5"/></svg>'

/** A focus menu pick: Follow workspace keeps the fixed scope underneath; any other pick is the new fixed scope. */
export const pickScope = (value: string): { follow: true } | { follow: false; scope: Scope } =>
  value === FOLLOW_WORKSPACE ? { follow: true } : { follow: false, scope: parseScope(value) }

/** Each item leads with its mark and shows its open count; `records` adds projects without to-dos and their colours. */
export function scopeItems(todos: readonly Todo[], scope: Scope, records: readonly Project[] = []): MenuItem[] {
  const { projects, repos, workspaces, noProject } = scopesOf(todos, records)
  const colors = projectColors(records)
  const projectItems: MenuItem[] = projects.map((p) => ({
    value: `project:${p.name}`,
    label: p.name,
    group: 'Projects',
    hint: String(p.open),
    mark: projectMark(p.name, colors)
  }))
  // Keep the focused scope listed after its last to-do is gone.
  if (scope.startsWith('project:') && !projectItems.some((i) => i.value === scope)) {
    const name = scope.slice('project:'.length)
    projectItems.push({ value: scope, label: name, group: 'Projects', hint: '0', mark: projectMark(name, colors) })
  }
  if (projectItems.length) projectItems.push({ value: 'none', label: 'No project', group: 'Projects', hint: String(noProject), mark: NO_PROJECT_MARK })
  const repoMark = linkIcon('repo')
  const linkedRepos = new Set(records.flatMap((p) => (p.repo ? [p.repo.toLowerCase()] : [])))
  const repoItem = (name: string, open: number): MenuItem => ({
    value: `repo:${name}`,
    label: repoLabel(name),
    group: 'Repositories',
    hint: String(open),
    mark: repoMark,
    ...(repoLabel(name) !== name ? { title: name } : {})
  })
  // A repository whose to-dos are all in the one project linked to it would only list that project twice.
  const twice = (r: { name: string; open: number }): boolean => {
    const own = records.filter((p) => p.repo?.toLowerCase() === r.name.toLowerCase())
    return own.length === 1 && projects.find((p) => p.name.toLowerCase() === own[0].name.toLowerCase())?.open === r.open
  }
  // One that only done to-dos link to drops out too, unless a project links it or it is in focus.
  const repoItems: MenuItem[] = repos
    .filter((r) => scope === `repo:${r.name}` || (!twice(r) && (r.open > 0 || linkedRepos.has(r.name.toLowerCase()))))
    .map((r) => repoItem(r.name, r.open))
  if (scope.startsWith('repo:') && !repoItems.some((i) => i.value === scope)) repoItems.push(repoItem(scope.slice('repo:'.length), 0))
  const workspaceItems: MenuItem[] = workspaces.map((w) => ({
    value: `workspace:${w.id}`,
    label: w.name,
    group: 'Workspaces',
    hint: String(w.open),
    mark: WORKSPACE_ICON
  }))
  if (scope.startsWith('workspace:') && !workspaceItems.some((i) => i.value === scope)) {
    workspaceItems.push({ value: scope, label: 'Workspace', group: 'Workspaces', hint: '0', mark: WORKSPACE_ICON })
  }
  const open = todos.filter((t) => !isDone(t)).length
  return [
    { value: 'all', label: 'All work', hint: String(open) },
    { value: FOLLOW_WORKSPACE, label: 'Follow workspace', hint: 'the open repo', mark: FOLLOW_ICON },
    ...projectItems,
    ...repoItems,
    ...workspaceItems,
    { value: MANAGE_PROJECTS, label: 'Manage projects…', divider: true }
  ]
}

/** `follow`: `scope` is the one the open workspace gives, shown with the follow mark. */
export function scopePickerHtml(todos: readonly Todo[], scope: Scope, open = false, active = -1, records: readonly Project[] = [], follow = false): string {
  const items = scopeItems(todos, scope, records)
  const name = scope.startsWith('project:') ? scope.slice('project:'.length) : ''
  const label = `${logos.has(name.toLowerCase()) ? markOf(name) : ''}${esc(items.find((i) => i.value === scope)?.label ?? (scope === 'none' ? 'No project' : 'All work'))}`
  const ariaLabel = 'Focus on a project, repository or workspace'
  if (!follow) return menuHtml('scope', label, items, scope, open, active, 'scope', ariaLabel)
  const labelHtml = `<span class="scope-name">${label}</span><span class="follow-mark">${FOLLOW_ICON}</span>`
  return menuHtml('scope', labelHtml, items, FOLLOW_WORKSPACE, open, active, 'scope is-following', ariaLabel, '', 'Follows the open workspace')
}

export const parsePriority = (v: unknown): PriorityFilter => (v === 'high' || v === 'med' || v === 'low' || v === 'none' ? v : 'any')
/** The filters a view was left with, and the focus they were for: a new focus starts unfiltered. */
export type Filters = { scope: string; priority: PriorityFilter; size: SizeFilter; crew: CrewFilter; given: GivenFilter }
export function parseFilters(value: unknown): Filters {
  const r = typeof value === 'object' && value !== null ? (value as Record<string, unknown>) : {}
  const word = (v: unknown): string => (typeof v === 'string' && v ? v : 'any')
  return { scope: typeof r.scope === 'string' ? r.scope : '', priority: parsePriority(r.priority), size: r.size === 'none' || isSize(r.size) ? r.size : 'any', crew: word(r.crew), given: word(r.given) }
}

/** Persisted view preferences; `tabLayout` is the large view's own, so switching it leaves the panel alone; `follow`: the focus follows the open workspace over `scope`. */
export type Ui = { filter: Filter; appearance: 'light' | 'auto'; scope: Scope; follow: boolean; layout: Layout; tabLayout: Layout; agent: Agent; subs: SubsMode; look: Look; icons: Icons; picked: true }

export function parseUi(value: unknown): Ui {
  const r = typeof value === 'object' && value !== null ? (value as Record<string, unknown>) : {}
  return {
    filter: r.filter === 'backlog' || r.filter === 'done' || r.filter === 'all' ? r.filter : 'active',
    appearance: r.appearance === 'light' ? 'light' : 'auto',
    scope: parseScope(r.scope),
    // Following is how it starts; only a focus picked since then (`picked`) turns it off.
    follow: r.picked === true ? r.follow === true : true,
    picked: true,
    layout: r.layout === 'board' ? 'board' : 'list',
    tabLayout: r.tabLayout === 'list' ? 'list' : 'board',
    agent: AGENTS.find((a) => a === r.agent) ?? 'claude',
    subs: r.subs === 'parent' ? 'parent' : 'status',
    look: LOOKS.find((l) => l.value === r.look)?.value ?? 'captain',
    icons: ICONS.find((i) => i.value === r.icons)?.value ?? 'outline'
  }
}

/** `mark`: trusted HTML before the label, a dot or an icon; `divider`: a hairline above it; `danger`: a destructive action. */
export type MenuItem = { value: string; label: string; group?: string; hint?: string; mark?: string; title?: string; divider?: boolean; danger?: boolean }

const CHEVRON_ICON = '<svg class="menu-chevron" viewBox="0 0 16 16" aria-hidden="true"><path d="m5 6.5 3 3 3-3"/></svg>'
const TICK_ICON = '<svg viewBox="0 0 16 16" aria-hidden="true"><path d="M3.5 8.5 6.5 11.5 12.5 5"/></svg>'

/** A floating listbox; `active` is the keyboard-highlighted index, -1 for none; `empty` shows when there are no items. Once one item has a mark, every item gets a mark slot so labels line up. */
export function menuListHtml(name: string, items: readonly MenuItem[], current: string, active: number, empty = ''): string {
  let group: string | undefined
  const marked = items.some((i) => i.mark)
  const rows = items.map((item, i) => {
    const heading = item.group && item.group !== group ? `<div class="menu-group" role="presentation">${esc(item.group)}</div>` : ''
    group = item.group
    const on = item.value === current
    const mark = marked ? `<span class="menu-mark" aria-hidden="true">${item.mark ?? ''}</span>` : ''
    const hint = item.hint ? `<span class="menu-hint">${esc(item.hint)}</span>` : ''
    const divider = item.divider && i > 0 ? '<div class="menu-sep" role="separator"></div>' : ''
    const title = item.title ? ` title="${esc(item.title)}"` : ''
    return `${heading}${divider}<button class="menu-item${i === active ? ' is-active' : ''}${item.danger ? ' is-danger' : ''}" type="button" role="option" tabindex="-1" aria-selected="${on}" data-action="menu-pick" data-menu="${esc(name)}" data-value="${esc(item.value)}"${title}><span class="menu-tick">${on ? TICK_ICON : ''}</span>${mark}<span class="menu-label">${esc(item.label)}</span>${hint}</button>`
  })
  if (rows.length === 0 && empty) return `<div class="menu-list" role="listbox"><div class="menu-empty">${esc(empty)}</div></div>`
  return `<div class="menu-list" role="listbox">${rows.join('')}</div>`
}

/** A trigger button and, when open, its list. Clicks: `menu` (toggle, value = name) and `menu-pick` (data-menu, data-value). */
export function menuHtml(
  name: string,
  labelHtml: string,
  items: readonly MenuItem[],
  current: string,
  open: boolean,
  active: number,
  className = '',
  ariaLabel = '',
  empty = '',
  title = ''
): string {
  const n = esc(name)
  const aria = ariaLabel ? ` aria-label="${esc(ariaLabel)}"` : ''
  const tip = title ? ` title="${esc(title)}"` : ''
  return `<div class="menu${className ? ` ${className}` : ''}" data-menu="${n}"><button class="menu-button" type="button" data-action="menu" data-value="${n}" aria-haspopup="listbox" aria-expanded="${open}"${aria}${tip}><span class="menu-button-label">${labelHtml}</span>${CHEVRON_ICON}</button>${open ? menuListHtml(name, items, current, active, empty) : ''}</div>`
}

export type FootView = {
  done: number
  clearing: boolean
  /** To-dos in the No project scope, where Delete all shows. */
  none?: number
  confirmingNone?: boolean
}

export function footHtml(v: FootView): string {
  const none = v.none ?? 0
  if (v.clearing && v.done > 0) {
    return `<span class="confirm-text">Delete ${v.done} done ${v.done === 1 ? 'to-do' : 'to-dos'}?</span>
<span class="confirm-actions"><button class="text-btn" type="button" data-action="clear-cancel">Cancel</button><button class="text-btn danger" type="button" data-action="clear-confirm">Delete</button></span>`
  }
  if (v.confirmingNone && none > 0) {
    return `<span class="confirm-text">Delete all ${none} ${none === 1 ? 'to-do' : 'to-dos'}?</span>
<span class="confirm-actions"><button class="text-btn" type="button" data-action="delete-none-cancel">Cancel</button><button class="text-btn danger" type="button" data-action="delete-none-confirm">Delete</button></span>`
  }
  const counts: string[] = []
  const actions: string[] = []
  if (v.done > 0) {
    counts.push(`${v.done} done`)
    actions.push(`<button class="text-btn" type="button" data-action="clear">Clear done</button>`)
  }
  if (none > 0) {
    counts.push(`${none} in No project`)
    actions.push(`<button class="text-btn" type="button" data-action="delete-none">Delete all</button>`)
  }
  return counts.length ? `<span class="muted">${counts.join(' · ')}</span><span class="foot-actions">${actions.join('')}</span>` : ''
}

/** app.ts fills in the editable parts. */
export function detailsHtml(todo: Todo, mode: 'panel' | 'board'): string {
  const nav =
    mode === 'panel'
      ? '<button class="back" type="button" data-action="close" title="Back to the list (Esc)"><svg viewBox="0 0 16 16" aria-hidden="true"><path d="M10 3.5 5.5 8l4.5 4.5"/></svg>To-dos</button>'
      : '<button class="icon-btn close" type="button" data-action="close" aria-label="Close" title="Close (Esc)"><svg viewBox="0 0 16 16" aria-hidden="true"><path d="m4 4 8 8M12 4l-8 8"/></svg></button>'
  return `<div class="d-nav">${nav}<span id="d-ref" class="d-ref"></span></div>
<textarea id="d-title" class="d-title" aria-label="Title" maxlength="300" rows="1" spellcheck="false">${esc(todo.title)}</textarea>
<div id="d-sync" class="d-sync"></div>
<div id="d-description" class="md-field" data-field="description"></div>
<section id="d-subs-wrap" class="d-subs"><div id="d-subs"></div><label class="sub-add">${PLUS_ICON}<input id="d-sub-add" class="tag-add" placeholder="Add sub-issue" maxlength="300" autocomplete="off" aria-label="Add a sub-issue" /></label></section>
<div class="props">
  <div class="prop"><span class="prop-name">Status</span><span class="prop-value chips" id="d-status" role="radiogroup" aria-label="Status"></span></div>
  <div class="prop"><span class="prop-name">Priority</span><span class="prop-value chips" id="d-priority" role="radiogroup" aria-label="Priority"></span></div>
  <div class="prop"><span class="prop-name">Size</span><span class="prop-value chips" id="d-size" role="radiogroup" aria-label="Size"></span></div>
  <div class="prop"><span class="prop-name">Project</span><span class="prop-value project-edit"><span id="d-project-dot"></span><input id="d-project" class="tag-add project-input" autocomplete="off" role="combobox" aria-autocomplete="list" aria-label="Project" placeholder="Add to a project" maxlength="60" /><span id="d-project-menu" class="project-menu"></span></span></div>
  <div class="prop prop-top"><span class="prop-name">People</span><span class="prop-value people-edit"><span id="d-people" class="people"></span><label class="person-pick"><input id="d-person-add" class="tag-add" role="combobox" aria-autocomplete="list" aria-expanded="false" aria-label="Add a person" placeholder="Add a person" maxlength="60" autocomplete="off" spellcheck="false" />${CHEVRON_ICON}<span id="d-person-menu" class="pick-menu"></span></label></span></div>
  <div class="prop prop-top" id="d-bots-row"><span class="prop-name">Bots</span><span class="prop-value people-edit" id="d-bots"></span></div>
  <div class="prop prop-top" id="d-issue-row" hidden><span class="prop-name">Issue</span><span class="prop-value issue-edit" id="d-issue"></span></div>
  <div class="prop" id="d-parent-row"><span class="prop-name">Parent</span><span class="prop-value parent-edit"><span id="d-parent" class="parent-value"></span><input id="d-parent-find" class="tag-add parent-input" autocomplete="off" role="combobox" aria-autocomplete="list" aria-label="Make sub-issue of" placeholder="Make sub-issue of…" maxlength="60" /><span id="d-parent-menu" class="project-menu"></span></span></div>
  <div class="prop prop-top"><span class="prop-name">Labels</span><span class="prop-value labels-edit"><span id="d-labels" class="labels"></span><input id="d-tag-add" class="tag-add" aria-label="Add a label" placeholder="Add label" maxlength="40" /></span></div>
  <div id="d-palette"></div>
  <div class="prop prop-top"><span class="prop-name">Links</span><span class="prop-value links-edit"><span id="d-links" class="links"></span><input id="d-link-add" class="tag-add link-add" aria-label="Add a link" placeholder="Paste a link or owner/repo#123" /></span></div>
  <div class="prop prop-top"><span class="prop-name">Agent</span><div class="prop-value run-edit"><div class="agent-edit" id="d-run"></div><div id="d-answer" class="d-answer" hidden><div id="d-answer-picks" class="answer-picks"></div><textarea id="d-answer-text" class="field reply-text" rows="2" maxlength="8000" placeholder="Write an answer" aria-label="Write an answer to the bot"></textarea><div id="d-answer-actions" class="reply-actions"></div></div><div class="agent-edit" id="d-agent"></div></div></div>
  <div class="prop" id="d-file-row" hidden><span class="prop-name">File</span><span class="prop-value file-edit" id="d-file"></span></div>
  <div id="d-dates"></div>
</div>
<section id="d-comments" class="d-comments" hidden></section>
<div id="d-reply" class="d-reply" hidden><textarea id="d-reply-text" class="field reply-text" rows="2" maxlength="20000" placeholder="Write a comment" aria-label="Write a comment on the issue"></textarea><div id="d-reply-actions" class="reply-actions"></div></div>
<section class="d-notes"><h2 class="d-section">Notes</h2><div id="d-notes" class="md-field" data-field="notes"></div></section>
<div class="d-foot"><button class="text-btn danger" type="button" data-action="delete" data-id="${esc(todo.id)}"><svg viewBox="0 0 16 16" aria-hidden="true"><path d="M3 4.5h10M6.5 4.5V3h3v1.5M4.5 4.5l.6 8.5h5.8l.6-8.5"/></svg>Delete to-do</button></div>`
}

export function detailsStatusHtml(todo: Todo): string {
  return STATUSES.filter((s) => s === 'done' || isShown(columns, s)).map((s) => {
    const on = todo.status === s
    return `<button class="chip${on ? '' : ' is-off'}" type="button" role="radio" aria-checked="${on}" data-color="${STATUS_COLOR[s]}" data-action="set-status" data-value="${s}">${STATUS_NAME[s]}</button>`
  }).join('')
}

export function detailsPriorityHtml(todo: Todo): string {
  return (['high', 'med', 'low', 'none'] as const)
    .map((p) => {
      const on = (todo.priority ?? 'none') === p
      const color = p === 'none' ? 'gray' : PRIORITY_COLOR[p]
      return `<button class="chip${on ? '' : ' is-off'}" type="button" role="radio" aria-checked="${on}" data-color="${color}" data-action="set-priority" data-value="${p}">${p === 'none' ? 'None' : PRIORITY_NAME[p]}</button>`
    })
    .join('')
}

export function detailsSizeHtml(todo: Todo): string {
  return [...SIZES, null]
    .map((s) => {
      const on = (todo.size ?? null) === s
      const name = s ? SIZE_NAME[s] : 'No size'
      return `<button class="${s ? 'size-pick' : 'chip'}${on ? '' : ' is-off'}" type="button" role="radio" aria-checked="${on}" aria-label="${name}" title="${name}" data-color="${s ? SIZE_COLOR[s] : 'gray'}" data-action="set-size" data-value="${s ?? ''}">${s ? shirt(s) : 'None'}</button>`
    })
    .join('')
}

/** `promote`: each checklist item gets a button that turns it into a sub-issue. */
export function markdownViewHtml(field: TextField, markdown: string, promote = false): string {
  const prompt = field === 'description' ? 'Add a description…' : 'Add notes…'
  if (!markdown.trim()) {
    return `<button class="md-empty" type="button" data-action="edit-field" data-field="${field}">${prompt}</button>`
  }
  const html = renderMarkdown(markdown, field)
  const body = promote
    ? html.replace(
        /(<li class="md-task[^>]*>[\s\S]*?data-index="(\d+)"[\s\S]*?)<\/li>/g,
        (_, item: string, index: string) =>
          `${item}<button class="promote" type="button" data-action="promote-item" data-field="${field}" data-index="${index}" aria-label="Turn into sub-issue" title="Turn into sub-issue">${SUB_ICON}</button></li>`
      )
    : html
  return `<div class="md" data-action="edit-field" data-field="${field}" title="Click to edit">${body}</div>`
}

const SUB_ICON = '<svg viewBox="0 0 16 16" aria-hidden="true"><path d="M4 3v5.5a2 2 0 0 0 2 2h6.5M10 8l2.5 2.5L10 13"/></svg>'

/** The Sub-issues section of a parent's details: a count, each child with its status icon, and a quiet note once all are done; empty without sub-issues. */
export function subIssuesHtml(todo: Todo, children: readonly Todo[]): string {
  if (children.length === 0) return ''
  const done = children.filter(isDone).length
  const n = `<span class="n">${done}/${children.length}</span>`
  const allDone = done === children.length && !isDone(todo) ? '<span class="subs-done">All sub-issues done</span>' : ''
  const rows = children
    .map(
      (c) =>
        `<div class="sub-row${isDone(c) ? ' is-done' : ''}">${statusIcon(c)}<button class="sub-title" type="button" data-action="open" data-id="${esc(c.id)}" title="Open ${esc(c.title)}"><span class="title-text">${esc(c.title)}</span></button>${refHtml(c, 'row-ref')}</div>`
    )
    .join('')
  return `<h2 class="d-section subs-head">Sub-issues${n}${allDone}</h2><div class="sub-list">${rows}</div>`
}

/** The Parent property: the parent's address and title, which open it, and × to detach. */
export const parentLinkHtml = (parent: Todo): string =>
  `<button class="parent-link" type="button" data-action="open" data-id="${esc(parent.id)}" title="Open ${esc(parent.title)}">${parent.ref ? `<span class="parent-ref">${esc(parent.ref)}</span>` : ''}<span class="parent-title">${esc(parent.title)}</span></button><button class="label-x" type="button" data-action="parent-detach" aria-label="Detach from ${esc(parent.ref || parent.title)}" title="Detach">${X_ICON}</button>`

/** Open to-dos `todo` can become a sub-issue of, narrowed by `typed` (title or address). */
export function parentItems(todos: readonly Todo[], todo: Todo, typed: string): MenuItem[] {
  const q = typed.trim().toLowerCase()
  return todos
    .filter((t) => !isDone(t) && canNest(todos, todo.id, t.id) && (!q || t.title.toLowerCase().includes(q) || t.ref.toLowerCase().includes(q)))
    .slice(0, 50)
    .map((t) => ({ value: t.id, label: t.title, ...(t.ref ? { hint: t.ref } : {}) }))
}

export function detailsLinksHtml(todo: Todo): string {
  return todo.links
    .map(
      (href) =>
        `<span class="link-item">${linkChip(href, 'full')}<button class="label-x" type="button" data-action="link-remove" data-href="${esc(href)}" aria-label="Remove link">${X_ICON}</button></span>`
    )
    .join('')
}

export function detailsLabelsHtml(todo: Todo, colors: Colors, paletteFor: string | null): string {
  return todo.tags
    .map((tag) => {
      const t = esc(tag)
      return `<span class="label${paletteFor === tag ? ' is-picking' : ''}" data-color="${esc(tagColor(tag, colors))}"><button class="label-name" type="button" data-action="tag-palette" data-tag="${t}" title="Change colour">${t}</button><button class="label-x" type="button" data-action="tag-remove" data-tag="${t}" aria-label="Remove label ${t}">${X_ICON}</button></span>`
    })
    .join('')
}

/** Swatches for a label, or for a project with `action` = `project-color`. */
export function paletteHtml(tag: string, current: TagColor, action = 'tag-color'): string {
  const swatches = TAG_COLORS.map(
    (c) =>
      `<button class="swatch${c === current ? ' is-on' : ''}" type="button" data-color="${c}" data-action="${action}" data-tag="${esc(tag)}" data-value="${c}" aria-label="${c}" title="${c}"></button>`
  ).join('')
  return `<div class="palette" role="group" aria-label="Colour for ${esc(tag)}">${swatches}</div>`
}

const BACK_ICON = '<svg viewBox="0 0 16 16" aria-hidden="true"><path d="M10 3.5 5.5 8l4.5 4.5"/></svg>'
const CLOSE_ICON = '<svg viewBox="0 0 16 16" aria-hidden="true"><path d="m4 4 8 8M12 4l-8 8"/></svg>'
export const NEXT_ICON = '<svg viewBox="0 0 16 16" aria-hidden="true"><path d="m6 3.5 4.5 4.5L6 12.5"/></svg>'
const DOTS_ICON = '<svg class="dots" viewBox="0 0 16 16" aria-hidden="true"><circle cx="3.5" cy="8" r="0.9"/><circle cx="8" cy="8" r="0.9"/><circle cx="12.5" cy="8" r="0.9"/></svg>'
const PLUS_ICON = '<svg viewBox="0 0 16 16" aria-hidden="true"><path d="M8 3v10M3 8h10"/></svg>'
const PENCIL_ICON = '<svg viewBox="0 0 16 16" aria-hidden="true"><path d="M10.6 3.4a1.4 1.4 0 0 1 2 2L6 12l-2.5.5L4 10z"/></svg>'
const TRASH_ICON = '<svg viewBox="0 0 16 16" aria-hidden="true"><path d="M3 4.5h10M6.5 4.5V3h3v1.5M4.5 4.5l.6 8.5h5.8l.6-8.5"/></svg>'

/** A page's way out: back to the list, or to the page it came from (Settings, Projects); the board's drawer also closes. */
export function pageNavHtml(mode: 'panel' | 'board', from: 'Settings' | 'Projects' | null): string {
  const back = from
    ? `<button class="back" type="button" data-action="page-back" title="Back to ${from} (Esc)">${BACK_ICON}${from}</button>`
    : mode === 'panel'
      ? `<button class="back" type="button" data-action="close" title="Back to the list (Esc)">${BACK_ICON}To-dos</button>`
      : ''
  const close = mode === 'board' ? `<button class="icon-btn close" type="button" data-action="close" aria-label="Close" title="Close (Esc)">${CLOSE_ICON}</button>` : ''
  return `<div class="d-nav">${back}${close}</div>`
}

/** Where sub-issues show in the list: their own status group, or under their parent. */
export type SubsMode = 'status' | 'parent'
export type SettingsView = { tab?: SettingsTab; notes: boolean; projects: number; subs?: SubsMode; appearance?: 'light' | 'auto'; folder?: string | null; look?: Look; icons?: Icons; me?: string; issues?: number; columns?: Columns; share?: boolean; phone?: boolean; computer?: string; computers?: Computers; menu?: { name: string; active: number } | null }

/** The Version row: the shipped version (null until read) and the check the person last asked for, if any. */
export type VersionView = { version: string | null; check: UpdateCheck | 'checking' | null }

const FAILURES: Record<CheckFailure, string> = {
  offline: 'Couldn’t reach GitHub. Check your connection.',
  timeout: 'GitHub took too long to answer.',
  'rate-limited': 'GitHub’s hourly limit for this network is used up',
  'not-found': 'GitHub has no release of Captain Kanban yet.',
  malformed: 'GitHub’s answer was not a release Captain Kanban can read.',
  unstable: 'GitHub’s latest release is not a stable version.',
  http: 'GitHub couldn’t answer just now.',
  unavailable: 'The check couldn’t run.'
}

/** What the Version row says: the version, then the last check's outcome. */
export function versionStatus(v: VersionView, timeOf: (at: number) => string): string {
  const check = v.check
  const current = (check && check !== 'checking' && check.current) || v.version
  const shown = current ? `v${current}` : ''
  const join = (text: string): string => (shown ? `${shown} · ${text}` : text)
  if (check === null) return shown
  if (check === 'checking') return join('Checking GitHub…')
  if (check.state !== 'failed') {
    if (check.state === 'current') return join('Up to date')
    return join(check.state === 'newer' ? `v${check.latest} is out` : `Ahead of the latest release, v${check.latest}`)
  }
  if (check.reason === 'rate-limited') return join(`${FAILURES['rate-limited']}; try again ${check.retryAt ? `after ${timeOf(check.retryAt)}` : 'later'}.`)
  return join(FAILURES[check.reason])
}

const clock = (at: number): string => new Date(at).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })

/** The Info page's version row: the version and Check for updates; a newer release adds Get update and Release notes. */
export function versionHtml(v: VersionView, timeOf: (at: number) => string = clock): string {
  const check = v.check
  const checking = check === 'checking'
  const failed = check !== null && check !== 'checking' && check.state === 'failed'
  const label = checking ? 'Checking…' : check === null ? 'Check for updates' : failed ? 'Try again' : 'Check again'
  // aria-disabled, not disabled, so the button keeps keyboard focus while the check runs.
  const button = `<button class="version-check" type="button" data-action="check-update" aria-describedby="s-version-status"${checking ? ' aria-disabled="true" aria-busy="true"' : ''}>${label}</button>`
  const newer = check !== null && check !== 'checking' && check.state === 'newer'
  const offer = newer
    ? `
  <div class="update-offer">
    <span class="update-actions"><button class="start-btn" type="button" data-action="get-update" title="Opens how to update, on GitHub">Get update</button><button class="link-btn" type="button" data-action="release-notes" title="Opens the release on GitHub">Release notes</button></span>
    <span class="update-note">Update it in Orca under Settings › Plugins.</span>
  </div>`
    : ''
  return `<div class="setting setting-version">
    <span class="setting-text"><span class="setting-name" id="s-version-name">Version</span><span class="setting-hint${failed ? ' is-error' : ''}" id="s-version-status" role="status" aria-live="polite">${esc(versionStatus(v, timeOf))}</span></span>
    ${button}${offer}
  </div>`
}

/** Each column: its name to change, and whether it shows. The last open one always does. */
export function columnsHtml(c: Columns): string {
  const open = STATUSES.filter((s) => s !== 'done' && isShown(c, s))
  const rows = STATUSES.map((s) => {
    const on = isShown(c, s)
    const fixed = s !== 'done' && on && open.length === 1
    return `<li class="col-row${on ? '' : ' is-off'}"><span class="dot" data-color="${esc(STATUS_COLOR[s])}"></span><input id="col-${s}" class="setting-input col-name" value="${esc(c.names[s] ?? '')}" placeholder="${esc(COLUMN_DEFAULT[s])}" maxlength="${COLUMN_NAME_MAX}" autocomplete="off" spellcheck="false" data-status="${s}" aria-label="Name of the ${esc(COLUMN_DEFAULT[s])} column" /><button class="switch" type="button" role="switch" aria-checked="${on}" aria-label="Show ${esc(c.names[s] ?? COLUMN_DEFAULT[s])}"${fixed ? ' disabled' : ` data-action="set-column" data-value="${s}"`}><span class="switch-knob"></span></button></li>`
  }).join('')
  return `<div class="setting setting-wide"><span class="setting-name">Columns</span><ul class="col-list">${rows}</ul><span class="setting-hint">Hiding a column moves its to-dos to the one before it, or after it if there is none. Showing it again does not move them back. Hiding Done moves nothing: tick a to-do and it leaves the board. Find it again under Done in the sidebar.</span></div>`
}

/** The computers that share the board, as `agents.status` answers; `me` null while the board is on this one only. */
export type Computers = { me: { id: string; name: string } | null; list: readonly { id: string; name: string }[]; notify?: boolean }
/** A start is on its way when a place is free; the other computer hears of it within half a minute. */
const onItsWay = (run: Run): boolean => !pilot.paused && Object.values(runs).filter((r) => r.auto && (isBusy(r) || (r.state === 'asked' && r.at < run.at))).length < pilot.max

export const runnerItems = (c: Computers): MenuItem[] => [...(c.me ? [{ value: c.me.id, label: c.me.name, hint: 'this one' }] : [{ value: '', label: 'This computer' }]), ...c.list.map((o) => ({ value: o.id, label: o.name }))]
export const maxItems = (): MenuItem[] => MAX_CHOICES.map((n) => ({ value: String(n), label: n === 1 ? '1 agent' : `${n} agents` }))

/** The Agents tab: whether they start, where, which one and how many at once. */
export function agentSettingsHtml(c: Computers, menu: { name: string; active: number } | null = null): string {
  const pick = (name: string, label: string, items: MenuItem[], current: string): string =>
    menuHtml(name, esc(items.find((i) => i.value === current)?.label ?? label), items, current, menu?.name === name, menu?.name === name ? menu.active : -1, 'pilot-pick', label)
  const row = (name: string, hint: string, control: string): string =>
    `<div class="setting"><span class="setting-text"><span class="setting-name">${name}</span><span class="setting-hint">${hint}</span></span>${control}</div>`
  return `<p class="info-text">Give a to-do to an agent or a bot with ${BOT_ICON} on its card, or under Bots in its details. For an agent it waits in Ready until one is free, then the agent works in its own copy of the project. It is told not to merge or publish. A bot starts within about a minute, in a chat of its own.</p>
  <div class="setting"><span class="setting-text"><span class="setting-name" id="s-agents">Start agents</span><span class="setting-hint">${esc(pilot.paused ? (pilot.why ?? 'Paused. To-dos wait in line.') : 'Off pauses the line; those at work carry on.')}</span></span><button class="switch" type="button" role="switch" aria-checked="${!pilot.paused}" aria-labelledby="s-agents" data-action="agents-pause" data-value="${pilot.paused ? 'off' : 'on'}"><span class="switch-knob"></span></button></div>
  ${row('Start on', 'It has to be awake, with Orca open.', pick('pilot-runner', 'Choose a computer', runnerItems(c), pilot.runner))}
  ${row('Agent', 'The one each to-do gets.', pick('pilot-agent', agentName(pilot.agent), agentItems(), pilot.agent))}
  ${row('At the same time', 'The next starts when one finishes.', pick('pilot-max', 'How many', maxItems(), String(pilot.max)))}
  <div class="setting"><span class="setting-text"><span class="setting-name" id="s-notify">Notify me</span><span class="setting-hint">On this computer, when an agent needs you or finishes.</span></span><button class="switch" type="button" role="switch" aria-checked="${c.notify !== false}" aria-labelledby="s-notify" data-action="agents-notify" data-value="${c.notify !== false ? 'off' : 'on'}"><span class="switch-knob"></span></button></div>
  <div class="setting"><span class="setting-text"><span class="setting-name" id="s-follow">Add what is left to the board</span><span class="setting-hint">When an agent finishes, its follow-ups become to-dos in ${esc(STATUS_NAME[landing(columns, 'backlog')])} by themselves. Off, you add them from its report.</span></span><button class="switch" type="button" role="switch" aria-checked="${pilot.follow}" aria-labelledby="s-follow" data-action="agents-follow" data-value="${pilot.follow ? 'off' : 'on'}"><span class="switch-knob"></span></button></div>
  ${isShown(columns, 'review') ? '' : row(`${esc(STATUS_NAME.review)} is hidden`, `Finished work stays in ${esc(STATUS_NAME.doing)}, among what is still going on.`, '<button class="text-btn" type="button" data-action="set-column" data-value="review">Show it</button>')}
  <p class="info-text">First time on a computer? Start ${esc(agentName(pilot.agent))} once there by hand and answer what it asks, such as its warning about working without asking. It remembers, and the next ones start without stopping. How much it may do on its own is set in Orca’s settings there, or in the agent’s own.</p>
  ${captainBotsHtml()}`
}

/** The tabs at the top of Settings; Info is a page of its own. */
export const SETTINGS_TABS = { general: 'General', look: 'Look', board: 'Board', agents: 'Agents', info: 'Info' } as const
export type SettingsTab = Exclude<keyof typeof SETTINGS_TABS, 'info'>
export const isSettingsTab = (v: unknown): v is SettingsTab => typeof v === 'string' && v !== 'info' && Object.hasOwn(SETTINGS_TABS, v)
export const settingsTabs = (now: keyof typeof SETTINGS_TABS): string =>
  `<div class="page-tabs">${(Object.keys(SETTINGS_TABS) as (keyof typeof SETTINGS_TABS)[])
    .map((t) => {
      const name = SETTINGS_TABS[t]
      const action = t === 'info' ? 'data-action="info"' : `data-action="settings-tab" data-value="${t}"`
      return t === now ? `<h1 class="page-title page-tab is-on">${name}</h1>` : `<button class="page-title page-tab" type="button" ${action}>${name}</button>`
    })
    .join('')}</div>`

/** One row per setting: its name, a one-line hint and its control. */
export function settingsHtml(s: SettingsView, nav: string): string {
  const subs = s.subs ?? 'status'
  const subModes = (['status', 'parent'] as const)
    .map(
      (m) =>
        `<button class="segment" type="button" role="radio" aria-checked="${subs === m}" data-action="set-subs" data-value="${m}">${m === 'status' ? 'In their status' : 'Under their parent'}</button>`
    )
    .join('')
  // The same state as the header's theme toggle, which a narrow panel hides.
  const appearance = s.appearance ?? 'auto'
  const themes = (['auto', 'light'] as const)
    .map(
      (m) =>
        `<button class="segment" type="button" role="radio" aria-checked="${appearance === m}" data-action="set-theme" data-value="${m}">${m === 'auto' ? 'Match Orca' : 'Light'}</button>`
    )
    .join('')
  const tab = s.tab ?? 'general'
  const rows: Record<SettingsTab, () => string> = {
    general: () => `<div class="setting">
    <span class="setting-text"><span class="setting-name" id="s-me-name">Your name</span><span class="setting-hint">To-dos given to you show under People › Mine.</span></span>
    <input id="i-me" class="setting-input" value="${esc(s.me ?? '')}" placeholder="Your name" maxlength="60" autocomplete="off" spellcheck="false" aria-labelledby="s-me-name" />
  </div>
  <button class="setting setting-link" type="button" data-action="issues">
    <span class="setting-text"><span class="setting-name">Issues</span><span class="setting-hint">GitHub and GitLab repositories.</span></span>
    <span class="setting-value">${s.issues || 'None yet'}${NEXT_ICON}</span>
  </button>
  <button class="setting setting-link" type="button" data-action="open-projects">
    <span class="setting-text"><span class="setting-name">Projects</span><span class="setting-hint">Names, colours, repos and folders.</span></span>
    <span class="setting-value">${s.projects}${NEXT_ICON}</span>
  </button>
  <button class="setting setting-link" type="button" data-action="share">
    <span class="setting-text"><span class="setting-name">Your computers</span><span class="setting-hint">The same to-dos on each one.</span></span>
    <span class="setting-value">${s.share ? 'On' : 'Off'}${NEXT_ICON}</span>
  </button>
  <button class="setting setting-link" type="button" data-action="phone">
    <span class="setting-text"><span class="setting-name">Your phone</span><span class="setting-hint">${s.computer ? `The board on it, from ${esc(s.computer)}.` : 'See the board on it, and add to-dos.'}</span></span>
    <span class="setting-value">${s.phone ? 'On' : 'Off'}${NEXT_ICON}</span>
  </button>
  <div class="setting">
    <span class="setting-text"><span class="setting-name" id="s-folder-name">Default folder</span><span class="setting-hint">Repos with this folder are offered to connect.</span></span>
    <input id="s-folder" class="setting-input" value="${esc(s.folder ?? '')}" placeholder="agent/todos" maxlength="200" autocomplete="off" spellcheck="false" aria-labelledby="s-folder-name" />
  </div>
  <button class="setting setting-link" type="button" data-action="setup">
    <span class="setting-text"><span class="setting-name">Run setup again</span><span class="setting-hint">Your name, issues, look and agent.</span></span>
    <span class="setting-value">${NEXT_ICON}</span>
  </button>`,
    look: () => `<div class="setting setting-wide"><span class="setting-name">Colours</span>${lookChoicesHtml(s.look ?? 'captain')}</div>
  <div class="setting setting-wide"><span class="setting-name">Icons</span>${iconChoicesHtml(s.icons ?? 'outline')}<span class="setting-hint">Orca draws the icon in its own sidebar, so that one stays the same.</span></div>
  <div class="setting">
    <span class="setting-text"><span class="setting-name" id="s-theme">Theme</span><span class="setting-hint">Light or dark for this panel.</span></span>
    <span class="segmented" role="radiogroup" aria-labelledby="s-theme" data-value="${appearance}">${themes}</span>
  </div>`,
    board: () => `${columnsHtml(s.columns ?? parseColumns(null))}
  <div class="setting">
    <span class="setting-text"><span class="setting-name" id="s-subs">Sub-issues</span><span class="setting-hint">Where sub-issues show in the list.</span></span>
    <span class="segmented is-wide" role="radiogroup" aria-labelledby="s-subs" data-value="${subs}">${subModes}</span>
  </div>
  <div class="setting">
    <span class="setting-text"><span class="setting-name" id="s-notes">Notes pane</span><span class="setting-hint">Quick notes and .md files under the to-dos.</span></span>
    <button class="switch" type="button" role="switch" aria-checked="${s.notes}" aria-labelledby="s-notes" data-action="set-notes"><span class="switch-knob"></span></button>
  </div>`,
    agents: () => agentSettingsHtml(s.computers ?? { me: null, list: [] }, s.menu)
  }
  return `${nav}
${settingsTabs(tab)}
${s.computer && tab === 'general' ? `<p class="on-computer"><span>On <b>${esc(s.computer)}</b></span></p>\n` : ''}<div class="settings">
  ${rows[tab]()}
</div>`
}

export const projectsPageHtml = (nav: string): string =>
  `${nav}\n<div class="page-head"><h1 class="page-title">Projects</h1><button class="text-btn page-action" type="button" data-action="connect">${FOLDER_ICON}Connect folder</button></div>\n<div id="p-rows" class="proj-list"></div>\n<div id="p-add" class="proj-new"></div>`

/** The menu name of a project's row. */
export const projectMenu = (name: string): string => `proj:${name}`

/** A project's ⋯ menu. */
export const projectActions = (p: Project): MenuItem[] => [
  { value: 'rename', label: 'Rename', mark: PENCIL_ICON },
  { value: 'prefix', label: 'Prefix…' },
  { value: 'color', label: 'Colour', mark: `<span class="menu-dot" data-color="${esc(p.color)}"></span>` },
  { value: 'logo', label: p.logo ? 'Change logo…' : 'Add logo…', mark: p.logo ? projectMark(p.name) : LOGO_ICON },
  ...(p.logo ? [{ value: 'logo-remove', label: 'Remove logo' }] : []),
  { value: 'repo', label: 'Repository', mark: linkIcon('repo'), hint: p.repo ? repoLabel(p.repo) : 'None' },
  { value: 'folder', label: 'Folder', mark: FOLDER_ICON, hint: p.folder ?? 'In Captain' },
  ...(isConnected(p) ? [{ value: 'disconnect', label: 'Disconnect folder', mark: UNLINK_ICON }] : []),
  { value: 'delete', label: 'Delete', mark: TRASH_ICON, danger: true, divider: true }
]

const LOGO_ICON = icon16('<rect x="2.5" y="3" width="11" height="10" rx="1.5"/><circle cx="6" cy="6.5" r="1"/><path d="m3 12 3.5-3.5 2 2 2-2 3 3"/>')
const FOLDER_ICON = icon16('<path d="M2 4.5a1 1 0 0 1 1-1h3.2l1.5 1.5H13a1 1 0 0 1 1 1v6a1 1 0 0 1-1 1H3a1 1 0 0 1-1-1z"/>')
const UNLINK_ICON = icon16('<path d="M6.8 9.2a2.6 2.6 0 0 0 3.7 0l2-2a2.6 2.6 0 0 0-1.4-4.4M9.2 6.8a2.6 2.6 0 0 0-3.7 0l-2 2a2.6 2.6 0 0 0 1.4 4.4M3 3l10 10"/>')

const plural = (n: number, one: string, many = `${one}s`): string => `${n} ${n === 1 ? one : many}`

/** What a suggested folder holds: `12 to-dos`, `1 list · 12 to-dos`, `8 files · 3 need converting`, `19 files` when only some were read, or `Empty — new folder`. */
export function folderHint(s: FolderSuggestion): string {
  if (s.files === 0) return 'Empty — new folder'
  if (s.sampled !== undefined) return s.convert > 0 ? `${plural(s.files, 'file')} · some need converting` : plural(s.files, 'file')
  const converting = s.convert > 0 ? `${s.convert} need${s.convert === 1 ? 's' : ''} converting` : ''
  if (s.lists) return [plural(s.lists, 'list'), plural(s.todos, 'to-do'), converting].filter(Boolean).join(' · ')
  if (converting) return `${plural(s.files, 'file')} · ${converting}`
  return plural(s.todos, 'to-do')
}

/** The `projects.folders` suggestions; malformed entries are dropped, missing counts are 0. */
export function parseSuggestions(value: unknown): FolderSuggestion[] {
  if (!Array.isArray(value)) return []
  const isNum = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v)
  return value.flatMap((v: unknown): FolderSuggestion[] => {
    const s: Record<string, unknown> = typeof v === 'object' && v !== null ? (v as Record<string, unknown>) : {}
    if (typeof s.path !== 'string') return []
    const [files, todos, kanso, convert] = [s.files, s.todos, s.kanso, s.convert].map((n) => (isNum(n) ? n : 0))
    return [{ path: s.path, files, todos, kanso, convert, ...(isNum(s.lists) ? { lists: s.lists } : {}), ...(isNum(s.sampled) ? { sampled: s.sampled } : {}) }]
  })
}

/** A repo whose declared (or default) folder can be connected in one click. */
export type Offer = { repo: string; folder: string; project: string; source: 'config' | 'default' }

/** The open workspace, as `workspaces.list` answers: `computer` when it is on another one, `known` when its repository is. */
export type Here = { name: string; branch: string | null; project: string | null; computer: string | null; known: boolean }

/** One quiet line over the list: the open workspace and the project its repository is linked to, or a button to link one. */
export function hereHtml(here: Here | null, projects: readonly Project[], scope: Scope, busy = false): string {
  if (!here) return ''
  const linked = here.project ? followScope({ project: here.project }, projects, []) : 'all'
  const project = linked.startsWith('project:') ? linked.slice('project:'.length) : null
  const where = here.computer ? ` on ${here.computer}` : ''
  const what = project
    ? scope === linked
      ? `Linked to ${esc(project)}`
      : `Linked to <button class="link-btn" type="button" data-action="here-show" data-value="${esc(project)}" title="Show only its to-dos">${esc(project)}</button>`
    : here.project
      ? `Not linked <button class="link-btn" type="button" data-action="here-link"${busy ? ' disabled' : ''} title="Link it to the project ${esc(repoLabel(here.project))}">Link it</button>`
      : here.known
        ? 'Not in a repository'
        : 'On another computer <button class="link-btn" type="button" data-action="share">Sync with it</button>'
  return `<div class="here" title="${esc(`Open workspace: ${here.name}${here.branch ? ` (${here.branch})` : ''}${where}`)}">${WORKSPACE_ICON}<span class="here-name">${esc(here.name)}${esc(where)}</span><span class="here-link">${what}</span></div>`
}

/** One quiet line over the list: `2 repos keep to-dos in agent/todos · Connect · ×`; nothing without offers. */
export function offersBarHtml(offers: readonly Offer[], busy = false): string {
  if (offers.length === 0) return ''
  const folders = new Set(offers.map((o) => o.folder))
  const where = folders.size === 1 ? `to-dos in ${offers[0].folder}` : 'to-do folders'
  const text = offers.length === 1 ? `${repoLabel(offers[0].repo)} keeps ${where}` : `${offers.length} repos keep ${where}`
  const title = offers.map((o) => `${repoLabel(o.repo)}/${o.folder} → ${o.project}`).join('\n')
  return `<div class="offers" role="status"><span class="offers-text" title="${esc(title)}">${esc(text)}</span><span class="offers-sep" aria-hidden="true">·</span><button class="link-btn offers-connect" type="button" data-action="offers-connect"${busy ? ' disabled' : ''}>${busy ? 'Connecting…' : 'Connect'}</button><span class="offers-sep" aria-hidden="true">·</span><button class="offers-dismiss" type="button" data-action="offers-dismiss" aria-label="Dismiss" title="Don't offer ${offers.length === 1 ? 'it' : 'these'} again"${busy ? ' disabled' : ''}>×</button></div>`
}

/** A connected folder's problem, with the project it belongs to. */
export type ProblemEntry = FolderStatus['problems'][number] & { project: string }

const problemWhere = (p: { file: string; line?: number }): string => (p.line ? `${p.file}:${p.line}` : p.file)
const isWarning = (p: { level?: 'error' | 'warning' }): boolean => p.level === 'warning'
const CODE_SPAN = /`([^`\n]+)`/
/** A problem message, escaped, each `…` span as inline code; an unpaired backtick stays as text. */
const messageHtml = (text: string): string =>
  text
    .split(CODE_SPAN)
    .map((part, i) => (i % 2 ? `<code class="msg-code">${esc(part)}</code>` : esc(part)))
    .join('')
/** The same message for a tooltip: plain text, without the backticks. */
const messageText = (text: string): string => text.split(CODE_SPAN).join('')

/** What problems say in a few words: `2 lines not read · 1 file not read · 1 warning`; an error without a line counts its file. */
function problemCounts(problems: readonly { file: string; level?: 'error' | 'warning'; line?: number }[]): string[] {
  const errors = problems.filter((p) => !isWarning(p))
  const lines = errors.filter((p) => p.line).length
  const files = new Set(errors.filter((p) => !p.line).map((p) => p.file)).size
  const warnings = problems.length - errors.length
  return [lines ? `${plural(lines, 'line')} not read` : '', files ? `${plural(files, 'file')} not read` : '', warnings ? plural(warnings, 'warning') : ''].filter(Boolean)
}

/** One quiet line under the offers bar: `todo-list.md: 2 lines not read · 1 warning · Show`; Show lists `file:line — message` with Open. Nothing without problems. */
export function problemsBarHtml(problems: readonly ProblemEntry[], open = false): string {
  if (problems.length === 0) return ''
  const files = new Set(problems.map((p) => `${p.project.toLowerCase()}\n${p.file}`))
  const text = `${files.size === 1 ? `${problems[0].file}: ` : ''}${problemCounts(problems).join(' · ')}`
  const rows = problems.map((p) => `${problemWhere(p)} — ${messageText(p.error)}`)
  const toggle = `<button class="link-btn problems-show" type="button" data-action="problems-show" aria-expanded="${open}">${open ? 'Hide' : 'Show'}</button>`
  const head = `<div class="problems-head"><span class="problems-text" title="${esc(rows.join('\n'))}">${esc(text)}</span><span class="offers-sep" aria-hidden="true">·</span>${toggle}</div>`
  if (!open) return `<div class="problems" role="status">${head}</div>`
  const list = problems
    .map((p) => {
      const where = problemWhere(p)
      return `<li class="problem-row${isWarning(p) ? ' is-warning' : ''}"><span class="problem-where" title="${esc(`${p.project}: ${where}`)}">${esc(where)}</span><span class="problem-msg" title="${esc(messageText(p.error))}">— ${messageHtml(p.error)}</span><button class="link-btn problem-open" type="button" data-action="problem-open" data-tag="${esc(p.project)}" data-value="${esc(p.file)}">Open</button></li>`
    })
    .join('')
  return `<div class="problems is-open" role="status">${head}<ul class="problem-list">${list}</ul></div>`
}

/** A small line per problem naming the to-do's address: `Line 12 in todo-list.md: parent WEB-99 not found`. */
export function detailsProblemHtml(todo: Todo, problems: readonly FolderStatus['problems'][number][]): string {
  if (!todo.ref) return ''
  const ref = todo.ref.toUpperCase()
  return problems
    .filter((p) => p.ref?.toUpperCase() === ref)
    .map((p) => {
      const where = `${p.line ? `Line ${p.line} in ${p.file}` : `In ${p.file}`}: `
      return `<p class="d-problem${isWarning(p) ? ' is-warning' : ''}" title="${esc(where + messageText(p.error))}">${esc(where)}${messageHtml(p.error)}</p>`
    })
    .join('')
}

/** How the unsaved edit names each field, as the details rows do; text fields only say they changed. */
const EDIT_PART: Partial<Record<keyof FileTodo, (m: FileTodo) => string>> = {
  title: (m) => `title “${m.title}”`,
  status: (m) => `status ${STATUS_NAME[m.status]}`,
  priority: (m) => `priority ${PRIORITY_NAME[m.priority ?? 'none']}`,
  size: (m) => (m.size ? `size ${m.size.toUpperCase()}` : 'no size'),
  tags: (m) => (m.tags.length ? `labels ${m.tags.join(', ')}` : 'no labels'),
  links: () => 'links changed',
  parent: (m) => (m.parent ? `parent ${m.parent}` : 'no parent'),
  description: () => 'description changed',
  notes: () => 'notes changed'
}

/** The edit the write pass skipped because the file changed, and what it was (`fields`, from `mine`): Use mine writes it, Keep file drops it. */
export function conflictNoticeHtml(id: string, conflict: { file: string; mine: FileTodo; fields?: readonly (keyof FileTodo)[] } | null): string {
  if (!conflict) return ''
  const i = esc(id)
  const parts = [...new Set(conflict.fields ?? [])].flatMap((f) => {
    const part = EDIT_PART[f]
    return part ? [`<span class="conflict-part${f === 'title' ? ' is-title' : ''}">${esc(part(conflict.mine))}</span>`] : []
  })
  const edit = parts.length ? `<span class="conflict-edit"><span class="conflict-lead">Your edit:</span>${parts.join('<span class="offers-sep" aria-hidden="true">·</span>')}</span>` : ''
  return `<div class="d-conflict" role="alert"><span class="conflict-body"><span class="conflict-text" title="${esc(conflict.file)}">Changed in the file while you were editing; your edit was not saved.</span>${edit}</span><span class="conflict-actions"><button class="link-btn" type="button" data-action="conflict-mine" data-id="${i}">Use mine</button><button class="link-btn" type="button" data-action="conflict-file" data-id="${i}">Keep file</button></span></div>`
}

/** The Connect page's menus, and the picks that are not a project, repo or folder. */
export const CONNECT_PROJECT = 'connect-project'
export const CONNECT_REPO = 'connect-repo'
export const CONNECT_FOLDER = 'connect-folder'
export const CONNECT_AGENT = 'connect-agent'
export const NEW_PROJECT = '+new'
export const OTHER_FOLDER = '+other'
export const COPY_PROMPT = '+copy'

/** The project the page opens on: the one it was opened for, else the focused one. */
export function connectProjectFor(projects: readonly Project[], opened: string | null, scope: string): Project | null {
  const name = (opened ?? (scope.startsWith('project:') ? scope.slice('project:'.length) : '')).toLowerCase()
  return (name && projects.find((p) => p.name.toLowerCase() === name)) || null
}

/** The repo the page opens on: the opened-for or focused project's linked repo, else none. */
export const connectRepoFor = (p: Project | null): string | null => p?.repo ?? null

/** The project for the chosen repo: the one linked to it, else the opened-for one when it has no repo yet; null means a new project named after the repo. */
export function connectProjectPick(projects: readonly Project[], repo: string | null, opened: Project | null): Project | null {
  const linked = repo ? projects.find((p) => p.repo?.toLowerCase() === repo.toLowerCase()) : undefined
  return linked ?? (opened && !opened.repo ? opened : null)
}

/** The name a new project for the repo gets. */
export const connectNewName = (repo: string): string => repoLabel(repo)

/** The project's own folder in that repo, else the best suggestion with to-dos, else the default; null while scanning. */
export function connectFolderFor(p: Project | null, repo: string | null, suggestions: readonly FolderSuggestion[] | null): string | null {
  if (p?.folder && repo && p.repo?.toLowerCase() === repo.toLowerCase()) return p.folder
  if (suggestions === null) return null
  return suggestions.find((s) => s.todos > 0)?.path ?? TODO_DIR
}

export const connectProjectItems = (projects: readonly Project[]): MenuItem[] => [
  ...projects.map((p) => ({ value: p.name, label: p.name, mark: `<span class="menu-dot" data-color="${esc(p.color)}"></span>` })),
  { value: NEW_PROJECT, label: 'New project…', mark: PLUS_ICON, divider: true }
]

/** Let an agent set it up: the running agents, then Copy prompt. */
export const connectAgentItems = (running: readonly RunningAgent[]): MenuItem[] => [
  ...runningItems(running),
  { value: COPY_PROMPT, label: 'Copy prompt', mark: COPY, divider: true }
]

/** The repos open in Orca; one linked to another project names it. */
export function connectRepoItems(repos: readonly string[], p: Project | null, all: readonly Project[]): MenuItem[] {
  const names = [...new Map(repos.map((r) => [r.toLowerCase(), r])).values()]
  return names.map((name) => {
    const owner = all.find((o) => o.name !== p?.name && o.repo?.toLowerCase() === name.toLowerCase())
    return { value: name, label: repoLabel(name), ...(repoLabel(name) !== name ? { title: name } : {}), ...(owner ? { hint: owner.name } : {}) }
  })
}

/** The suggestions with what they hold (one held by another project names it), the picked folder when not suggested, then Other folder…; empty while scanning. */
export function connectFolderItems(suggestions: readonly FolderSuggestion[] | null, picked: string | null, p: Project | null, repo: string | null, all: readonly Project[]): MenuItem[] {
  if (suggestions === null) return []
  const list = picked && !suggestions.some((s) => s.path === picked) ? [{ path: picked, files: 0, todos: 0, kanso: 0, convert: 0 }, ...suggestions] : suggestions
  const sameRepo = Boolean(repo && p?.repo?.toLowerCase() === repo.toLowerCase())
  return [
    ...list.map((s) => {
      const owner = repo ? folderOwner(all, repo, s.path, p ?? undefined) : undefined
      return { value: s.path, label: s.path, title: s.path, hint: owner ? owner.name : sameRepo && p?.folder === s.path ? 'Connected' : folderHint(s) }
    }),
    { value: OTHER_FOLDER, label: 'Other folder…', divider: true }
  ]
}

/** What Connect read: `Read 12 to-dos · wrote 3 to-dos · 2 files need converting`. */
export function connectResultLine(read: RefreshSummary, written: number): string {
  const n = read.added + read.updated
  const bad = read.errors.length
  return [
    n ? `Read ${plural(n, 'to-do')}` : 'Connected',
    written ? `wrote ${plural(written, 'to-do')}` : '',
    bad ? `${plural(bad, 'file')} need${bad === 1 ? 's' : ''} converting` : ''
  ]
    .filter(Boolean)
    .join(' · ')
}

/** The Connect page's state; null lists are still loading, `project` carries its folder status once connected. */
export type ConnectView = {
  projects: readonly Project[]
  project: ProjectInfo | null
  naming: boolean
  repo: string | null
  repos: readonly string[] | null
  folder: string | null
  suggestions: readonly FolderSuggestion[] | null
  /** Why the folder scan failed; the row offers Retry. */
  scanError: string | null
  /** The project Connect creates when none is picked: the repo's label. */
  newProject: string | null
  byPath: boolean
  otherField: boolean
  menu: { name: string; active: number } | null
  running: readonly RunningAgent[] | null
  busy: 'connect' | 'setup' | null
  result: { read: RefreshSummary; written: number } | null
  convert: ConvertView | null
  note: SendNote | null
}

const stepHtml = (name: string, hint: string, control: string, error = false): string =>
  `<div class="setting connect-step"><span class="setting-text"><span class="setting-name">${name}</span><span class="setting-hint${error ? ' is-error' : ''}"${error ? ' role="alert"' : ''}>${esc(hint)}</span></span><span class="connect-control">${control}</span></div>`

/** One line on what a connected folder is, then Repo, Folder and Project, then Connect and Let an agent set it up; after Connect, what it read, files to convert and Done. */
export function connectPageHtml(v: ConnectView, nav: string): string {
  const lead = `<p class="connect-lead">Each <code>.md</code> file in the folder is one to-do; Captain Kanban keeps them in sync. <button class="link-btn" type="button" data-action="guide-files">How it works</button></p>`
  const note = v.note ? `<p class="send-note${v.note.error ? ' is-error' : ''}${v.note.leaving ? ' is-leaving' : ''}" role="status">${esc(v.note.text)}</p>` : ''
  const head = `${nav}\n<h1 class="page-title">Connect a folder</h1>\n${lead}`
  if (v.result) {
    // The block counts what this connect read, like the line above it; read errors are whole files.
    const problems = v.result.read.errors.map((e) => ({ level: 'error' as const, ...e }))
    const read = v.project ? { ...v.project, sync: { state: 'ok' as const, files: 0, problems, at: 0 } } : null
    const status = read ? `<div class="connect-status">${projectStatusHtml(read, v.convert, null, false)}</div>` : ''
    return `${head}\n<p class="connect-result" role="status">${esc(connectResultLine(v.result.read, v.result.written))}</p>${status}${note}\n<div class="connect-actions"><button class="start-btn" type="button" data-action="connect-done">Done</button></div>`
  }
  const open = (name: string): boolean => v.menu?.name === name
  const active = (name: string): number => (v.menu?.name === name ? v.menu.active : -1)
  const p = v.project
  const project = v.naming
    ? '<input id="c-new" class="proj-input" placeholder="Project name" maxlength="60" autocomplete="off" spellcheck="false" aria-label="New project name" />'
    : menuHtml(
        CONNECT_PROJECT,
        p ? esc(p.name) : v.newProject ? `New project: ${esc(v.newProject)}` : 'Choose a project',
        connectProjectItems(v.projects),
        p?.name ?? '',
        open(CONNECT_PROJECT),
        active(CONNECT_PROJECT),
        'connect-pick',
        'Project'
      )
  const byPath = v.byPath || v.repos?.length === 0
  const ready = (byPath ? Boolean(p && v.folder?.trim()) : Boolean((p || v.newProject) && v.repo && v.folder)) && !v.busy
  const go = `<button class="start-btn connect-go" type="button" data-action="connect-go"${ready ? '' : ' disabled'}>${v.busy === 'connect' ? 'Connecting…' : 'Connect'}</button>`
  const toggle = v.repos?.length ? `<button class="link-btn" type="button" data-action="connect-path">${byPath ? 'Choose a repo' : 'Enter folder path'}</button>` : ''
  if (byPath) {
    const hint = p?.repo ? `Replaces the link to ${repoLabel(p.repo)}.` : 'Choose a project or create one with Enter.'
    return `${head}
<div class="settings connect-steps">
<label class="setting connect-path"><span class="setting-name">Folder path</span>
<span class="setting-hint">Enter the absolute path of an existing to-do folder. For WSL, use the real folder, not a symlink, e.g. <code>\\\\wsl.localhost\\Ubuntu\\home\\user\\repo\\todos</code>.</span>
<input id="c-path" class="proj-input" value="${esc(v.folder ?? '')}" autocomplete="off" spellcheck="false" aria-label="Folder path"${v.busy ? ' disabled' : ''} /></label>
${stepHtml('Project', hint, project)}</div>
<div class="connect-actions">${go}${toggle}</div>${note}`
  }
  const repo = menuHtml(
    CONNECT_REPO,
    v.repo ? esc(repoLabel(v.repo)) : 'Choose a repo',
    connectRepoItems(v.repos ?? [], p, v.projects),
    v.repo ?? '',
    open(CONNECT_REPO),
    active(CONNECT_REPO),
    'connect-pick',
    'Repo',
    'Loading…'
  )
  const scanning = Boolean(v.repo) && v.suggestions === null && !v.scanError
  // No repo: a disabled Folder; a failed scan: its message and Retry.
  const folder = !v.repo
    ? `<div class="menu connect-pick" data-menu="${CONNECT_FOLDER}"><button class="menu-button" type="button" disabled aria-label="Folder"><span class="menu-button-label">Choose a repo first</span>${CHEVRON_ICON}</button></div>`
    : v.scanError && !v.folder
      ? `<button class="text-btn connect-retry" type="button" data-action="connect-retry">Retry</button>`
      : v.otherField
        ? `<input id="c-folder" class="proj-input" value="${esc(v.folder ?? TODO_DIR)}" maxlength="200" autocomplete="off" spellcheck="false" aria-label="Folder" />`
        : menuHtml(
            CONNECT_FOLDER,
            v.folder ? esc(v.folder) : scanning ? 'Scanning…' : 'Choose',
            connectFolderItems(v.suggestions ?? (v.scanError ? [] : null), v.folder, p, v.repo, v.projects),
            v.folder ?? '',
            open(CONNECT_FOLDER),
            active(CONNECT_FOLDER),
            'connect-pick',
            'Folder',
            'Scanning…'
          )
  const folderText = v.repo && v.scanError ? v.scanError : 'Each .md file here is one to-do.'
  const agents = connectAgentItems(v.running ?? [])
  const agent = ready || v.busy === 'setup'
    ? menuHtml(CONNECT_AGENT, `${SEND_ICON}${v.busy === 'setup' ? 'Sending…' : 'Let an agent set it up'}`, agents, '', open(CONNECT_AGENT), active(CONNECT_AGENT), 'send-pick connect-agent', 'Let an agent set it up')
    : `<div class="menu send-pick connect-agent" data-menu="${CONNECT_AGENT}"><button class="menu-button" type="button" disabled aria-label="Let an agent set it up"><span class="menu-button-label">${SEND_ICON}Let an agent set it up</span>${CHEVRON_ICON}</button></div>`
  return `${head}
<div class="settings connect-steps">${stepHtml('Repo', 'Open in Orca.', repo)}${stepHtml('Folder', folderText, folder, Boolean(v.repo && v.scanError))}${stepHtml('Project', 'Where its to-dos show in Kanso.', project)}</div>
<div class="connect-actions">${go}${agent}${toggle}</div>${note}`
}

/** A connected to-do's file, repo-relative, with Open; a list item names its list and address (`agent/todos/todo-list.md › GEN-4`), with Open and Move to its own file on a line under it; nothing for a to-do kept only in Kanso. */
export function detailsFileHtml(todo: Todo, project: Project | undefined, file: string | null, list = false): string {
  if (!project?.folder || !isConnected(project) || !file) return ''
  const path = `${project.folder}/${file.slice(file.lastIndexOf('/') + 1)}`
  const id = esc(todo.id)
  if (!list) return `<span class="file-path" title="${esc(path)}"><bdi>${esc(path)}</bdi></span><button class="text-btn file-open" type="button" data-action="file-open" data-id="${id}">Open</button>`
  const shown = todo.ref ? `${path} › ${todo.ref}` : path
  return `<span class="file-path" title="${esc(shown)}"><bdi>${esc(shown)}</bdi></span><span class="file-actions"><button class="link-btn file-open" type="button" data-action="file-open" data-id="${id}">Open</button><button class="link-btn file-move" type="button" data-action="file-move" data-id="${id}">Move to its own file</button></span>`
}

/** The convert block's state: whether it is open, the Send menu (running null while loading) and Copy brief. */
export type ConvertView = {
  open: boolean
  running: readonly RunningAgent[] | null
  active: number | null
  sending: boolean
  copied: Copied
  note: SendNote | null
}

export const CONVERT_MENU = 'convert-send'

/** A todo.txt import in Manage projects: the file being imported, and the confirmation after. */
export type ImportView = { busy: string | null; note: SendNote | null }

/** One quiet line per todo.txt not yet imported: `todo.txt · 3 tasks  Import`. */
export function importLinesHtml(p: ProjectInfo, imp: ImportView | null): string {
  const tag = esc(p.name)
  const lines = (p.sync?.imports ?? [])
    .map((i) => {
      const busy = imp?.busy === i.file
      const action = `<button class="link-btn proj-import-btn" type="button" data-action="project-import" data-tag="${tag}" data-value="${esc(i.file)}"${imp?.busy ? ' disabled' : ''}>${busy ? 'Importing…' : 'Import'}</button>`
      return `<div class="proj-status proj-import"><span class="import-file" title="${esc(i.file)}">${esc(i.file)}</span><span class="import-n">· ${plural(i.tasks, 'task')}</span>${action}</div>`
    })
    .join('')
  const note = imp?.note ? `<p class="proj-status send-note${imp.note.leaving ? ' is-leaving' : ''}" role="status">${esc(imp.note.text)}</p>` : ''
  return lines + note
}

/** A connected project's quiet status: todo.txt files to import, then its problems (expanding to the list and its two actions), a missing folder, or a closed repo. */
/** `toggle`: false on the Connect page, whose result line already names the count, so the list shows without its toggle. */
export function projectStatusHtml(p: ProjectInfo, c: ConvertView | null, imp: ImportView | null = null, toggle = true): string {
  const s = p.sync
  if (!isConnected(p) || !s) return ''
  const tag = esc(p.name)
  if (s.state === 'no-repo' && p.repo) return `<div class="proj-status">${esc(repoLabel(p.repo))} is not open in Orca</div>`
  if (s.state === 'no-folder')
    return `<div class="proj-status">Folder not found · <button class="link-btn" type="button" data-action="project-reconnect" data-tag="${tag}">Reconnect</button></div>`
  const imports = importLinesHtml(p, imp)
  if (s.problems.length === 0) return imports
  const open = c?.open ?? false
  // Whole files that could not be read need converting, apart from the repo config and those that only need the list marker; line problems count as lines.
  const listable = new Set(s.problems.filter((f) => f.tasks).map((f) => f.file)).size
  const convert = new Set(s.problems.filter((f) => f.file !== CONFIG_FILE && !f.tasks && !f.line && !isWarning(f)).map((f) => f.file)).size
  const rest = problemCounts(s.problems.filter((f) => f.file === CONFIG_FILE || f.line || isWarning(f)))
  const said = [convert ? `${plural(convert, 'file')} need${convert === 1 ? 's' : ''} converting` : '', ...rest, listable ? `${listable} can be ${listable === 1 ? 'a list' : 'lists'}` : '']
    .filter(Boolean)
    .join(' · ')
  const line = `<button class="link-btn proj-problems" type="button" data-action="project-problems" data-tag="${tag}" aria-expanded="${open}">${said}</button>`
  if (!open || !c) return `${imports}<div class="proj-status">${line}</div>`
  // A checklist file read as several tasks can opt in as a list instead.
  const files = s.problems
    .map((f) => {
      const list = f.tasks ? `<button class="link-btn convert-list" type="button" data-action="make-list" data-tag="${tag}" data-value="${esc(f.file)}">Use as list</button>` : ''
      const where = problemWhere(f)
      return `<li class="convert-file"><span class="convert-name" title="${esc(where)}">${esc(where)}</span><span class="convert-error" title="${esc(messageText(f.error))}">${messageHtml(f.error)}</span>${list}</li>`
    })
    .join('')
  const send = menuHtml(
    CONVERT_MENU,
    `${SEND_ICON}${c.sending ? 'Sending…' : 'Send to agent'}`,
    runningItems(c.running ?? []),
    '',
    c.active !== null,
    c.active ?? -1,
    'send-pick',
    'Send the conversion brief to a running agent',
    c.running === null ? 'Loading…' : 'No agents running'
  )
  const copy = copyButton('copy-convert', 'text-btn copy-handoff', 'Copy the conversion brief for an agent', `${COPY}Copy brief`, c.copied)
  const note = c.note ? `<p class="send-note${c.note.error ? ' is-error' : ''}${c.note.leaving ? ' is-leaving' : ''}" role="status">${esc(c.note.text)}</p>` : ''
  return `${imports}<div class="proj-status is-open">${toggle ? line : ''}<ul class="convert-files">${files}</ul><div class="agent-handoff">${send}${copy}</div>${note}</div>`
}

/** What Repository opens in the same menu: None, then the repos open in Orca (null while loading); one linked elsewhere names its project. */
export function repoItems(p: Project, repos: readonly string[] | null, all: readonly Project[]): MenuItem[] {
  const names = [...new Map([...(repos ?? []), ...(p.repo ? [p.repo] : [])].map((r) => [r.toLowerCase(), r])).values()]
  return [
    { value: 'repo:', label: 'None', group: 'Repository' },
    ...names.map((name) => {
      const owner = all.find((o) => o.name !== p.name && o.repo?.toLowerCase() === name.toLowerCase())
      return { value: `repo:${name}`, label: repoLabel(name), group: 'Repository', ...(repoLabel(name) !== name ? { title: name } : {}), ...(owner ? { hint: owner.name } : {}) }
    })
  ]
}

/** A project's prefix and the number its next new to-do gets. */
export type PrefixView = { prefix: string; next: number }

/** `menu`: the open row menu with its items; `renaming`, `prefixing`, `palette`, `confirming`, `problems`: lower-case project names. */
export type ProjectsView = {
  projects: readonly ProjectInfo[]
  menu: { name: string; active: number; items: readonly MenuItem[]; current: string; empty?: string } | null
  renaming: string | null
  /** The project whose Prefix editor is open. */
  prefixing?: string | null
  palette: string | null
  confirming: string | null
  problems?: string | null
  convert?: ConvertView | null
  /** The project (lower-case) with an import running or just done, and its state. */
  importing?: { name: string; view: ImportView } | null
  /** Each project's prefix by lower-case name; absent for a list that shows no prefix rows. */
  prefixes?: Record<string, PrefixView>
  /** Why a prefix was refused, by lower-case project. */
  prefixErrors?: Record<string, string>
}

/** A project's Prefix editor: the field, its next address, the hint and a refusal. */
function prefixEditorHtml(p: ProjectInfo, info: PrefixView | undefined, error: string | undefined): string {
  const next = `<span class="proj-prefix-next">${info?.prefix ? `Next: ${esc(info.prefix)}-${info.next}` : ''}</span>`
  const problem = error ? `<div class="proj-prefix-error" role="alert">${esc(error)}</div>` : ''
  return `<div class="proj-prefix"><input id="p-prefix" class="proj-prefix-input" value="${esc(info?.prefix ?? '')}" data-tag="${esc(p.name)}" placeholder="Auto" maxlength="6" autocomplete="off" spellcheck="false" autocapitalize="characters" aria-label="Prefix for ${esc(p.name)}" aria-describedby="p-prefix-hint" />${next}</div><div class="proj-prefix-hint" id="p-prefix-hint">New to-dos only; existing keep theirs</div>${problem}`
}

/** A row per project: mark, name, repo or folder, open count and its ⋯ menu, then its status line; or the inline rename, palette or confirm. */
export function projectRowsHtml(v: ProjectsView): string {
  if (v.projects.length === 0) return empty('No projects yet', 'Create one below, or add +name to a to-do.')
  return v.projects
    .map((p) => {
      const key = p.name.toLowerCase()
      const mark = projectMark(p.name, { [key]: p.color })
      if (v.confirming === key) {
        const plural = p.total === 1 ? '' : 's'
        const moves = !p.total
          ? ''
          : isConnected(p)
            ? ` Its ${p.total} to-do${plural} stay${plural ? '' : 's'} in ${esc(p.folder)} and come back if you connect it again.`
            : ` Its ${p.total} to-do${plural} move${plural ? '' : 's'} to No project.`
        return `<div class="proj-row is-confirm">${mark}<span class="confirm-text">Delete ${esc(p.name)}?${moves}</span><span class="confirm-actions"><button class="text-btn" type="button" data-action="project-delete-cancel">Cancel</button><button class="text-btn danger" type="button" data-action="project-delete" data-tag="${esc(p.name)}">Delete</button></span></div>`
      }
      const name =
        v.renaming === key
          ? `<input id="p-rename" class="proj-input" value="${esc(p.name)}" data-tag="${esc(p.name)}" maxlength="60" autocomplete="off" spellcheck="false" aria-label="Rename ${esc(p.name)}" />`
          : `<span class="proj-name">${esc(p.name)}</span>`
      const repo = isConnected(p)
        ? `<span class="proj-repo" title="${esc(p.repo ? `${repoLabel(p.repo)}/${p.folder}` : p.folder)}">${esc(p.folder)}</span>`
        : p.repo
          ? `<span class="proj-repo" title="${esc(p.repo)}">${esc(repoLabel(p.repo))}</span>`
          : '<span class="proj-repo is-none">—</span>'
      const menuName = projectMenu(p.name)
      const m = v.menu?.name === menuName ? v.menu : null
      const more = menuHtml(menuName, DOTS_ICON, m?.items ?? [], m?.current ?? '', m !== null, m?.active ?? -1, 'proj-more', `${p.name}: rename, prefix, colour, logo, repository, folder, delete`, m?.empty ?? '')
      const palette = v.palette === key ? paletteHtml(p.name, p.color, 'project-color') : ''
      const status = projectStatusHtml(p, v.problems === key ? (v.convert ?? null) : null, v.importing?.name === key ? v.importing.view : null)
      const info = v.prefixes?.[key]
      const tag = v.prefixes && info?.prefix && v.prefixing !== key ? `<span class="proj-prefix-tag" title="Prefix">${esc(info.prefix)}</span>` : ''
      const editor = v.prefixing === key ? prefixEditorHtml(p, info, v.prefixErrors?.[key]) : ''
      return `<div class="proj-row${v.palette === key ? ' is-picking' : ''}">${mark}${name}${tag}${repo}<span class="proj-n" title="${p.open} open">${p.open}</span>${more}</div>${status}${palette}${editor}`
    })
    .join('')
}

/** `adding`: the colour the new project will get, or null for the + New project row. */
export const newProjectHtml = (adding: TagColor | null): string =>
  adding
    ? `<div class="proj-row is-new"><span class="project" data-color="${esc(adding)}"><span class="dot"></span></span><input id="p-new" class="proj-input" placeholder="Project name" maxlength="60" autocomplete="off" spellcheck="false" aria-label="New project name" /></div>`
    : `<button class="proj-add" type="button" data-action="project-new">${PLUS_ICON}New project</button>`

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']

/** Local time as `3 Dec 2026, 00:12`. */
export function exactTime(at: number): string {
  const d = new Date(at)
  const time = `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`
  return `${d.getDate()} ${MONTHS[d.getMonth()]} ${d.getFullYear()}, ${time}`
}

const dateProp = (name: string, at: number, now: number): string =>
  `<div class="prop"><span class="prop-name">${name}</span><span class="prop-value muted"><time datetime="${new Date(at).toISOString()}" title="${exactTime(at)}">${ago(at, now)}</time></span></div>`

/** Updated shows only when it is a minute or more from both created and completed. */
export function detailsDatesHtml(todo: Todo, now: number): string {
  const apart = (at: number | null): boolean => at === null || Math.abs(todo.updatedAt - at) >= 60_000
  return [
    dateProp('Created', todo.createdAt, now),
    apart(todo.createdAt) && apart(todo.doneAt) ? dateProp('Updated', todo.updatedAt, now) : '',
    todo.doneAt === null ? '' : dateProp('Completed', todo.doneAt, now)
  ].join('')
}

/** `computer`: it is open on that other computer, which starts the agent. */
export type WorkspaceOption = { id: string; name: string; branch: string | null; computer?: string; computerName?: string }
/** Its value in the menu. */
export const workspaceValue = (w: WorkspaceOption): string => (w.computer ? `${w.computer}|${w.id}` : w.id)
export type PastSession = { sessionId: string; agent: string; title: string; updatedAt: number; running: boolean }
/** An agent with a terminal, from `agents.running`. */
export type RunningAgent = { terminalId: string; agent: string | null; title: string | null; state: AgentState; workspace: string; branch: string | null }
/** What the last send said; `leaving` while it fades out. */
export type SendNote = { text: string; error: boolean; leaving: boolean }

/** What the Agent section shows besides the to-do; null lists are still loading. */
export type AgentPanel = {
  workspaces: readonly WorkspaceOption[] | null
  workspaceId: string | null
  agent: Agent
  starting: boolean
  recent: readonly PastSession[] | null
  menu: { name: string; active: number } | null
  running: readonly RunningAgent[] | null
  sending: boolean
  note: SendNote | null
  copied: Copied
}

export const workspaceItems = (workspaces: readonly WorkspaceOption[]): MenuItem[] =>
  workspaces.map((w) => ({ value: workspaceValue(w), label: w.name, ...(workspaces.some((o) => o.computer) ? { group: w.computerName ?? 'This computer' } : {}), ...(w.branch && w.branch !== w.name ? { hint: w.branch } : {}) }))

export const agentItems = (): MenuItem[] => AGENTS.map((a) => ({ value: a, label: agentName(a) }))

/** Past sessions not linked yet. */
export const recentItems = (todo: Todo, recent: readonly PastSession[], now: number): MenuItem[] =>
  recent
    .filter((r) => !todo.sessions.some((s) => s.sessionId === r.sessionId))
    .map((r) => ({
      value: r.sessionId,
      label: r.title.trim() || 'Untitled session',
      hint: `${agentName(r.agent)} · ${r.running ? 'running' : ago(r.updatedAt, now)}`
    }))

/** Each running agent by name, where it runs and its live state. */
export const runningItems = (running: readonly RunningAgent[]): MenuItem[] =>
  running.map((a) => ({
    value: a.terminalId,
    label: agentName(a.agent),
    hint: whereOf(a),
    mark: `<span class="agent-dot is-${esc(a.state)}"></span>`
  }))

const PLAY_ICON = '<svg viewBox="0 0 16 16" aria-hidden="true"><path d="M5.5 3.8v8.4L12 8z"/></svg>'
const LINK_ICON = '<svg viewBox="0 0 16 16" aria-hidden="true"><path d="M6.8 9.2a2.6 2.6 0 0 0 3.7 0l2-2a2.6 2.6 0 0 0-3.7-3.7l-.8.8M9.2 6.8a2.6 2.6 0 0 0-3.7 0l-2 2a2.6 2.6 0 0 0 3.7 3.7l.8-.8"/></svg>'
const SEND_ICON = icon16('<path d="M2.5 8h8.5M7.5 4.5 11 8l-3.5 3.5M13.5 3.5v9"/>')

/** Linked sessions; Start (agent, workspace) and Link a past session; then Send to session and Copy for agent. */
export function detailsAgentHtml(todo: Todo, p: AgentPanel, now: number): string {
  const id = esc(todo.id)
  const sessions = todo.sessions.length
    ? `<ul class="sessions">${todo.sessions
        .map((s) => {
          const key = esc(sessionKey(s))
          const agent = esc(agentName(s.agent))
          const state = esc(STATE_NAME[stateOf(s)])
          const sub = `${esc(whereOf(s))} · ${ago(s.at, now)}`
          return `<li class="session">${agentDot(s)}<span class="session-text" title="${agent} · ${state} · ${sub}"><span class="session-head"><span class="session-agent">${agent}</span><span class="session-state">${state}</span></span><span class="session-sub">${sub}</span></span><button class="text-btn session-open" type="button" data-action="session-open" data-id="${id}" data-key="${key}">Open</button><button class="label-x" type="button" data-action="session-unlink" data-id="${id}" data-key="${key}" aria-label="Unlink the ${agent} session" title="Unlink">${X_ICON}</button></li>`
        })
        .join('')}</ul>`
    : runHtml(todo) ? '' : '<p class="agent-empty">No agent on this yet.</p>'
  const open = (name: string): boolean => p.menu?.name === name
  const active = (name: string): number => (p.menu?.name === name ? p.menu.active : -1)
  const workspace = p.workspaces?.find((w) => workspaceValue(w) === p.workspaceId)
  const workspaceLabel = workspace ? esc(workspace.computerName ? `${workspace.name} on ${workspace.computerName}` : workspace.name) : p.workspaces === null ? 'Loading…' : 'No workspace'
  const items = workspaceItems(p.workspaces ?? [])
  const workspaceEmpty = p.workspaces === null ? 'Loading…' : 'No workspaces open in Orca'
  const workspacePick = menuHtml('workspace', workspaceLabel, items, p.workspaceId ?? '', open('workspace'), active('workspace'), 'workspace-pick', 'Workspace', workspaceEmpty, workspace ? whereOf({ workspace: workspace.name, branch: workspace.branch }) : '')
  const start = `<div class="agent-start">${menuHtml('agent', esc(agentName(p.agent)), agentItems(), p.agent, open('agent'), active('agent'), 'agent-pick', 'Agent')}<span class="agent-in">in</span>${workspacePick}</div>`
  const startButton = `<button class="start-btn" type="button" data-action="session-start" data-id="${id}"${p.starting || !workspace ? ' disabled' : ''}>${PLAY_ICON}${p.starting ? 'Starting…' : 'Start'}</button>`
  const link = menuHtml(
    'link-session',
    `${LINK_ICON}Link a past session`,
    recentItems(todo, p.recent ?? [], now),
    '',
    open('link-session'),
    active('link-session'),
    'link-pick',
    'Link a past session',
    p.recent === null ? 'Loading…' : 'No past sessions here'
  )
  const send = menuHtml(
    'send-session',
    `${SEND_ICON}${p.sending ? 'Sending…' : 'Send to session'}`,
    runningItems(p.running ?? []),
    '',
    open('send-session'),
    active('send-session'),
    'send-pick',
    'Send to a running agent',
    p.running === null ? 'Loading…' : 'No agents running'
  )
  const copy = copyButton('copy-handoff', 'text-btn copy-handoff', 'Copy the to-do for an agent', `${COPY}Copy for agent`, p.copied)
  const note = p.note
    ? `<p class="send-note${p.note.error ? ' is-error' : ''}${p.note.leaving ? ' is-leaving' : ''}" role="status">${esc(p.note.text)}</p>`
    : ''
  const unavailable = p.workspaces?.length === 0 ? '<p class="agent-empty">Start and Send need a workspace Orca can list. You can still copy the to-do.</p>' : ''
  return `${sessions}${start}<div class="agent-actions">${startButton}${link}</div>${unavailable}<div class="agent-handoff">${send}${copy}</div>${note}`
}
