// Controller for the panel and the board tab: renders view.ts and sends changes to the worker.
import {
  childrenOf,
  cyclePriority,
  handoffText,
  isAgentState,
  isDone,
  isStatus,
  isTagColor,
  followScope,
  matchesScope,
  moveTodo,
  normalizeLink,
  parsePatch,
  parseTagColors,
  parseTodos,
  scopesOf,
  STORAGE_KEY,
  TAG_COLORS_KEY,
  tagColor,
  parentOf,
  removeChecklistItem,
  toggleChecklistItem,
  toggledStatus,
  unlinkSession,
  updateTodo,
  visibleTodos,
  workspaceKey,
  type Filter,
  type PriorityFilter,
  type SizeFilter,
  isSize,
  type Scope,
  type Status,
  type TagColor,
  type TextField,
  type Todo
} from '../model'
import { NOTES_SETTING } from '../notes'
import { CONFIG_FILE } from '../offers'
import { convertBrief, setupBrief } from '../convert'
import type { FolderSuggestion } from '../folders'
import {
  checkProjectName,
  cleanFolder,
  cleanProjectName,
  folderOwner,
  isConnected,
  parseProjects,
  projectColors,
  projectInfos,
  projectRepos,
  PROJECTS_KEY,
  randomProjectColor,
  removeProject,
  renameTodos,
  repoOwner,
  type Project,
  type ProjectInfo
} from '../projects'
import { parseRefState, REFS_KEY, type RefState } from '../refs'
import { CONFLICTS_KEY, FOLDER_STATUS_KEY, parseConflicts, parseFolderStatuses, TODO_DIR, type Conflict, type FolderStatuses, type RefreshSummary } from '../todofile'
import { coalesceReload, readChunked } from '../store'
import { kept } from './ask'
import { request, storage } from './orca'
import { CATALOG_URL, parseUpdateCheck, RELEASES_URL, type UpdateCheck } from '../version'
import { COLUMNS_KEY, isShown, landing, landTodos, parseColumns, type Columns } from '../columns'
import { parseShareState, SHARE_STATE_KEY } from '../share'
import { issueHomes, itemsKey, parseIssueRepos, parseItems, parseSources, PROVIDER_NAME, SOURCES_KEY, type IssueComment, type IssueItems, type IssueRepo, type IssueSource } from '../issues'
import { atKey, atWord, cleanPeople, everyone, isMe, matchesGiven, parsePeople, PEOPLE_KEY, personAt, pullNames, typingAt, type GivenFilter, type People } from '../people'
import { copyText } from './clipboard'
import { cardText } from './links'
import { commentsHtml, type CommentsView, detailsIssueHtml, detailsPeopleHtml, type IssueAction, newIssueHtml, replyActionsHtml, ICONS, issuesPageHtml, phonePageHtml, type PhoneView, SETUP_STEPS, setupHtml, sharePageHtml, type ShareView, type IssueView, type RepoView } from './setup'
import { AGENT_BRIEF, guideHtml } from './guide'
import { infoHtml } from './info'
import { continueList, lineEndOffset, renderMarkdown } from './markdown'
import {
  agentItems,
  agentName,
  PAGE,
  type More,
  boardHtml,
  detailsAgentHtml,
  detailsDatesHtml,
  canNest,
  detailsHtml,
  detailsLabelsHtml,
  detailsLinksHtml,
  detailsPriorityHtml,
  detailsSizeHtml,
  detailsStatusHtml,
  footHtml,
  headerHtml,
  CONVERT_MENU,
  CONNECT_AGENT,
  CONNECT_FOLDER,
  CONNECT_PROJECT,
  CONNECT_REPO,
  COPY_PROMPT,
  NEW_PROJECT,
  OTHER_FOLDER,
  connectAgentItems,
  connectFolderFor,
  connectFolderItems,
  connectPageHtml,
  connectProjectFor,
  connectNewName,
  connectProjectItems,
  connectProjectPick,
  connectRepoFor,
  connectRepoItems,
  detailsFileHtml,
  detailsProblemHtml,
  conflictNoticeHtml,
  problemsBarHtml,
  ago,
  refreshOf,
  setPeople,
  setColumns,
  setAgents,
  runnerItems,
  maxItems,
  workspaceValue,
  type Computers,
  setLogos,
  hereHtml,
  type Here,
  listHtml,
  parentItems,
  parentLinkHtml,
  markdownViewHtml,
  MANAGE_PROJECTS,
  newProjectHtml,
  pageNavHtml,
  paletteHtml,
  parseTagInput,
  filterNoteHtml,
  menuListHtml,
  priorityItems,
  priorityMenuHtml,
  sizeItems,
  sizeMenuHtml,
  projectActions,
  projectMark,
  projectMenu,
  projectRowsHtml,
  projectsPageHtml,
  repoItems,
  scopeItems,
  scopePickerHtml,
  FOLLOW_WORKSPACE,
  parseUi,
  parseFilters,
  parsePriority,
  type Filters,
  pickScope,
  recentItems,
  refChipHtml,
  runningItems,
  offersBarHtml,
  parseSuggestions,
  isSettingsTab,
  settingsHtml,
  type SettingsTab,
  agentPersonHtml,
  CAPTAIN_BOTS_URL,
  type CrewFilter,
  crewItems,
  crewMenuHtml,
  setFaces,
  answerActionsHtml,
  answerPicksHtml,
  canAnswer,
  runHtml,
  giveItems,
  givenItems,
  HAND_MENU,
  handItems,
  personItems,
  givenMenuHtml,
  whoItems,
  matchesCrew,
  setCaptainBots,
  setGiving,
  setBots,
  agentsBarHtml,
  setAsking,
  setBoard,
  subIssuesHtml,
  tabsHtml,
  workspaceItems,
  type Copied,
  type Layout,
  type MenuItem,
  type Offer,
  type PastSession,
  type ProblemEntry,
  type RunningAgent,
  type SendNote,
  type Ui,
  type VersionView,
  type WorkspaceOption
} from './view'
import { parseFaces } from '../projects'
import { firstLine, parsePilot, parseRuns, PILOT_KEY, RUNS_KEY, type Runs } from '../agentqueue'
import { back, canBack, canForward, current, currentId, forward, LIST, previous, prune, push, startHistory, type Entry, type History, type Page } from './history'
import type { LinkPane } from './linkpane'
import type { NotesNav } from './notes'
import { logoFrom } from './logo'
import { morphTo, repaint } from './paint'
import { navPane, type Pane } from './panes'
import { startSwipe, swipeArmed, swipeDirection, swipeProgress, swipeWheel, type Direction } from './swipe'

/** Links in typed text, and the first word that is not one. */
function linksFrom(text: string): { urls: string[]; bad: string | null } {
  const words = text.split(/\s+/).filter(Boolean)
  const urls = words.flatMap((word) => normalizeLink(word) ?? [])
  return { urls, bad: words.find((word) => !normalizeLink(word)) ?? null }
}

export type Mode = 'panel' | 'board'

/** Menus that float under a typed field, which keeps focus and handles its own keys. */
const fieldMenu = (name: string | undefined): boolean => name === 'project' || name === 'parent' || name === 'who' || name === 'person'
const FACES_MS = 30_000
/** The details' fields with such a menu, by their id. */
const FIELD_MENU: Record<string, string> = { 'd-project': 'project', 'd-parent-find': 'parent', 'd-person-add': 'person' }
const UI_KEY = 'ui'
/** How often an open to-do's comments are read again. */
const COMMENTS_MS = 30_000

const fieldsOf = (value: unknown): Record<string, unknown> =>
  typeof value === 'object' && value !== null ? (value as Record<string, unknown>) : {}

/** `folders.offers`' answer, keeping only well-formed offers. */
function parseOffers(value: unknown): Offer[] {
  const list = fieldsOf(value).offers
  if (!Array.isArray(list)) return []
  return list.flatMap((item): Offer[] => {
    const o = fieldsOf(item)
    if (typeof o.repo !== 'string' || typeof o.folder !== 'string') return []
    return [{ repo: o.repo, folder: o.folder, project: typeof o.project === 'string' ? o.project : o.repo, source: o.source === 'default' ? 'default' : 'config' }]
  })
}

/** A to-do's file: its path, and whether it is an item of a list file. */
type FileRef = { path: string; list: boolean }

function parseWorkspaces(value: unknown): { workspaces: WorkspaceOption[]; focused: string | null } {
  const r = fieldsOf(value)
  const workspaces = (Array.isArray(r.workspaces) ? r.workspaces : []).flatMap((item: unknown): WorkspaceOption[] => {
    const w = fieldsOf(item)
    return typeof w.id === 'string' && typeof w.name === 'string'
      ? [{ id: w.id, name: w.name, branch: typeof w.branch === 'string' ? w.branch : null }]
      : []
  })
  const elsewhere = (Array.isArray(r.elsewhere) ? r.elsewhere : []).flatMap((item: unknown): WorkspaceOption[] => {
    const w = fieldsOf(item)
    return typeof w.id === 'string' && typeof w.name === 'string' && typeof w.computer === 'string' && typeof w.computerName === 'string'
      ? [{ id: w.id, name: w.name, branch: typeof w.branch === 'string' ? w.branch : null, computer: w.computer, computerName: w.computerName }]
      : []
  })
  // The one in front may be another computer's, seen from here.
  const there = elsewhere.find((w) => w.id === r.focusedThere)
  return { workspaces: [...workspaces, ...elsewhere], focused: typeof r.focused === 'string' ? r.focused : there ? workspaceValue(there) : null }
}

/** The open workspace of `workspaces.list`, with its repo (`project`). */
function parseHere(value: unknown): Here | null {
  const h = fieldsOf(fieldsOf(value).here)
  const text = (v: unknown): string | null => (typeof v === 'string' && v ? v : null)
  return typeof h.name === 'string' ? { name: h.name, branch: text(h.branch), project: text(h.project), computer: text(h.computer), known: h.known === true } : null
}

function parseRecent(value: unknown): PastSession[] {
  return (Array.isArray(value) ? value : []).flatMap((item: unknown): PastSession[] => {
    const r = fieldsOf(item)
    if (typeof r.sessionId !== 'string') return []
    return [
      {
        sessionId: r.sessionId,
        agent: typeof r.agent === 'string' ? r.agent : '',
        title: typeof r.title === 'string' ? r.title : '',
        updatedAt: typeof r.updatedAt === 'number' ? r.updatedAt : 0,
        running: r.running === true
      }
    ]
  })
}

/** The repos open in Orca, as `workspaces.list` names them (`project`), each once. */
function parseRepos(value: unknown): string[] {
  const list = fieldsOf(value).workspaces
  const names = (Array.isArray(list) ? list : []).flatMap((item: unknown): string[] => {
    const project = fieldsOf(item).project
    return typeof project === 'string' && project ? [project] : []
  })
  return [...new Set(names)].sort((a, b) => a.localeCompare(b))
}

/** What a connect read, from its reply; missing counts are 0. */
function parseSummary(value: unknown): RefreshSummary {
  const s = fieldsOf(value)
  const num = (v: unknown): number => (typeof v === 'number' && Number.isFinite(v) ? v : 0)
  const errors = (Array.isArray(s.errors) ? s.errors : []).flatMap((e: unknown) => {
    const f = fieldsOf(e)
    return typeof f.file === 'string' && typeof f.error === 'string' ? [{ file: f.file, error: f.error }] : []
  })
  return { added: num(s.added), updated: num(s.updated), removed: num(s.removed), errors }
}

function parseRunning(value: unknown): RunningAgent[] {
  return (Array.isArray(value) ? value : []).flatMap((item: unknown): RunningAgent[] => {
    const r = fieldsOf(item)
    if (typeof r.terminalId !== 'string' || !isAgentState(r.state)) return []
    return [
      {
        terminalId: r.terminalId,
        agent: typeof r.agent === 'string' ? r.agent : null,
        title: typeof r.title === 'string' ? r.title : null,
        state: r.state,
        workspace: typeof r.workspace === 'string' ? r.workspace : '',
        branch: typeof r.branch === 'string' ? r.branch : null
      }
    ]
  })
}


function element<T extends HTMLElement>(selector: string, root: ParentNode = document): T {
  const found = root.querySelector<T>(selector)
  if (!found) throw new Error(`page markup is missing ${selector}`)
  return found
}

const isTextField = (v: unknown): v is TextField => v === 'description' || v === 'notes'

/** Typing goes to inputs, textareas and the markdown editor. */
const isTyping = (el: EventTarget | null): boolean =>
  el instanceof HTMLInputElement || el instanceof HTMLTextAreaElement || (el instanceof HTMLElement && el.isContentEditable)

/** No wheel events for this long: the fingers rest or have lifted without momentum (see the swipe handler). */
const SWIPE_IDLE_MS = 300
const isMac = /Mac|iPhone|iPad/.test(navigator.userAgent)

/** Whether something under the pointer can still scroll horizontally that way; then the swipe is its. */
function scrollsAlong(target: EventTarget | null, sign: number): boolean {
  for (let el = target instanceof Element ? target : null; el; el = el.parentElement) {
    if (el.scrollWidth <= el.clientWidth) continue
    const overflow = getComputedStyle(el).overflowX
    const scrollable = el === document.scrollingElement ? overflow !== 'hidden' && overflow !== 'clip' : overflow === 'auto' || overflow === 'scroll'
    if (scrollable && (sign < 0 ? el.scrollLeft > 0 : el.scrollLeft + el.clientWidth < el.scrollWidth - 1)) return true
  }
  return false
}

/** `notes`: the panel's Notes pane, whose own back and forward get the swipes, keys and mouse buttons aimed at it. */
export function startApp(mode: Mode, links: LinkPane, notes?: NotesNav): void {
  const head = element('#head')
  const errorBar = element('#error')
  const detailsView = element('#details-view')
  const addInput = element<HTMLInputElement>('#add')
  const addMenu = element('#add-menu')
  /** Who was picked after an `@` in Add a to-do, by the name that stands there. */
  const picked = new Map<string, string>()
  const searchRow = element('#search-row')
  const searchInput = element<HTMLInputElement>('#search')
  const priorityMenu = element('#priority-menu')
  const filterNote = element('#filter-note')
  const board = element('#board')
  // Panel only.
  const listView = document.querySelector<HTMLElement>('#list-view')
  const tabs = document.querySelector<HTMLElement>('#tabs')
  const list = document.querySelector<HTMLElement>('#list')
  const foot = document.querySelector<HTMLElement>('#foot')
  // Board tab only.
  const scrim = document.querySelector<HTMLElement>('#scrim')

  let todos: Todo[] = []
  let colors: Record<string, TagColor> = {}
  let ui: Ui = parseUi(null)
  let query = ''
  /** The four filters are kept for each view (`keepFilters`); all but People reset on a new focus. */
  let priority: PriorityFilter = 'any'
  let size: SizeFilter = 'any'
  /** Columns opened with Load more; resets on a new focus. */
  let more: More = {}
  /** Whose work shows; resets on a new focus. */
  let crew: CrewFilter = 'any'
  let settingsTab: SettingsTab = 'general'
  /** The open menu and its keyboard-highlighted item. */
  let menu: { name: string; active: number } | null = null
  /** Whose to-dos show. */
  let given: GivenFilter = 'any'
  let people: People = parsePeople(null)
  /** The connected repositories and what each one's to-dos stand for. */
  let sources: IssueSource[] = []
  let issueItems: Record<string, IssueItems> = {}
  /** The repository picker, on the Issues page and in the setup. */
  let repoView: RepoView = { repos: null, without: [], error: null, busy: null, copied: null }
  let repoLooks = 0
  let phoneView: PhoneView = { on: undefined, url: null, error: null, busy: false, copied: false }
  let pilot = parsePilot(null)
  let computers: Computers = { me: null, list: [] }
  let shareView: ShareView = { share: undefined, name: '', places: [], state: parseShareState(null), busy: false }
  let columns: Columns = parseColumns(null)
  /** The open workspace, and whether its project is being linked. */
  let here: Here | null = null
  let linking = false
  let setupStep = 0
  /** The open to-do's issue comments. */
  let comments: ({ id: string } & CommentsView) | null = null
  /** The issue change waiting for its second click. */
  let issueAsk: { id: string; what: IssueAction | 'create'; source?: string; busy: boolean } | null = null
  /** Comments being written, by to-do id, until they are posted. */
  const drafts = new Map<string, string>()
  /** Answers to bots being written, by to-do, and the one being sent. */
  const answers = new Map<string, string>()
  let sendingAnswer: string | null = null
  /** What became of each to-do given to an agent. */
  let reports: Runs = {}
  let searching = false
  /** Follows the current view of `history`. */
  let selectedId: string | null = null
  /** Back/forward through the list and details views. */
  let history: History = startHistory()
  let confirmingClear = false
  let confirmingDeleteAll = false
  let paletteTag: string | null = null
  let editing: TextField | null = null
  let caretLine: number | null = null
  let saveTimer: ReturnType<typeof setTimeout> | undefined
  /** In-flight writes; storage echoes wait for them. */
  let pending = 0
  let staleWhilePending = false
  /** The Agent section's lists, loaded per details opening; null while loading. */
  let workspaceList: { workspaces: WorkspaceOption[]; focused: string | null } | null = null
  let recent: PastSession[] | null = null
  /** The focused workspace (see `workspaceKey`), undefined until Orca names it; `followed` is its row once listed, while following. */
  let focusKey: string | null | undefined
  let followed: { key: string | null; row: { project: string | null } | null } | null = null
  /** The picked Start workspace; the focused one until then. */
  let startIn: string | null = null
  let startingId: string | null = null
  /** Drops answers meant for an earlier details opening. */
  let agentLoads = 0
  /** The Send menu's agents, loaded each time it opens; null while loading. */
  let running: RunningAgent[] | null = null
  let sendingId: string | null = null
  /** The last send's outcome, a quiet line that fades. */
  let sendNote: SendNote | null = null
  let noteTimer: ReturnType<typeof setTimeout> | undefined
  /** The project (lower-case) whose todo.txt import runs or just finished; `importFile` while running. */
  let importFor: string | null = null
  let importFile: string | null = null
  /** Copy feedback in the details. */
  let copied: { what: 'ref' | 'handoff' | 'brief' | 'convert'; result: Copied } | null = null
  let copiedTimer: ReturnType<typeof setTimeout> | undefined
  /** Each connected folder's last read, by lower-case project. */
  let statuses: FolderStatuses = {}
  /** Kanso edits the write pass skipped because their file changed outside, by to-do id. */
  let conflicts: Record<string, Conflict> = {}
  /** The problems bar lists its lines. */
  let problemsShown = false
  let refreshing = false
  /** The open to-do's file, asked once per id and ref (which name the file). */
  let todoFile: { id: string; ref: string; file: Promise<FileRef | null> } | null = null
  /** `notes.enabled`, shown on the Settings page. */
  let notesEnabled = true
  /** Project records: colours, linked repos, and the projects without to-dos. */
  let projects: Project[] = []
  /** Stored per-project prefixes and their next numbers, for the Prefix rows. */
  let refState: RefState = { prefixes: {}, next: {} }
  /** Why a Prefix row's last save was refused, by lower-case project. */
  let prefixErrors: Record<string, string> = {}
  /** The repos open in Orca, for a project's Repository menu; null until loaded. */
  let repos: string[] | null = null
  /** Manage projects: the open row menu shows its Repository list. */
  let repoMenu = false
  /** The Connect page: the picks (null for the prefill), its inline fields, the request running and what Connect read. */
  let connectPage: {
    /** The project the page was opened for (or the focused one). */
    opened: string | null
    project: string | null
    naming: boolean
    repo: string | null
    folder: string | null
    path: string | null
    otherField: boolean
    busy: 'connect' | 'setup' | null
    result: { read: RefreshSummary; written: number } | null
  } | null = null
  /** The folder scan of one repo (for one project); `list` null while scanning, `error` once it failed. */
  let folderScan: { key: string; list: FolderSuggestion[] | null; error: string | null } | null = null
  /** The Guide section to scroll to once it shows. */
  let guideSection: string | null = null
  /** The open to-do's file, once known; null for one kept only in Kanso. */
  let shownFile: { id: string; file: FileRef | null } | null = null
  /** Repos whose declared or default folder can be connected; the panel's offers bar. */
  let offers: Offer[] = []
  let offersBusy = false
  /** Drops offers answers older than the last ask. */
  let offerLoads = 0
  /** `folders.default`, shown on the Settings page. */
  let defaultFolder: string | null = null
  /** The Version row: this build's version, and the update check the person last asked for. */
  let version: VersionView = { version: null, check: null }
  /** The lower-case project showing its files to convert. */
  let problemsOpen: string | null = null
  let convertSending = false
  /** Lower-case names of the project being renamed, showing its prefix editor, palette, or asking to be deleted. */
  let renaming: string | null = null
  let prefixing: string | null = null
  let projectPalette: string | null = null
  let confirmingProject: string | null = null
  /** The colour of the new project being named, or null when + New project shows. */
  let adding: TagColor | null = null
  /** To-dos just ticked done, still shown under the status they had (see `toggle`). */
  const leaving = new Map<string, Status>()
  const leaveTimers = new Map<string, ReturnType<typeof setTimeout>>()

  const findTodo = (id: string | null | undefined): Todo | undefined => todos.find((t) => t.id === id)
  const selected = (): Todo | undefined => findTodo(selectedId)

  /** Last HTML per region, so unchanged regions are left alone. */
  const drawn = new WeakMap<HTMLElement, string>()
  function paint(el: HTMLElement, html: string): void {
    if (drawn.get(el) === html) return
    repaint(el, html)
    drawn.set(el, html)
  }

  /** The scope in effect: the one the open workspace gives while following, else the one picked. */
  const scopeNow = (): Scope => (ui.follow ? followScope(followed?.row, projects, todos) : ui.scope)
  const scoped = (scope = scopeNow(), by = crew, to = given): Todo[] => {
    const repoOf = projectRepos(projects)
    return todos.filter((t) => matchesScope(t, scope, repoOf) && matchesGiven(people, t, to) && matchesCrew(t, by))
  }
  /** The project whose links show: null for no project, undefined for all of them. */
  const linksOf = (scope: Scope): string | null | undefined => {
    const [kind, name] = [scope.split(':', 1)[0], scope.slice(scope.indexOf(':') + 1).toLowerCase()]
    if (kind === 'none') return null
    return projects.find((p) => (kind === 'project' ? p.name : kind === 'repo' ? p.repo : null)?.toLowerCase() === name)?.name
  }
  const page = (): Page | null => {
    const { kind } = current(history)
    return kind === 'settings' || kind === 'projects' || kind === 'guide' || kind === 'connect' || kind === 'issues' || kind === 'setup' || kind === 'share' || kind === 'phone' || kind === 'info' ? kind : null
  }

  const layoutNow = (): Layout => (mode === 'panel' ? ui.layout : ui.tabLayout)
  const listFilter = (): Filter => (layoutNow() === 'board' ? 'all' : ui.filter)
  const projectInput = (): HTMLInputElement | null => detailsView.querySelector<HTMLInputElement>('#d-project')

  function menuOf(name: string): { items: MenuItem[]; current: string; empty?: string } {
    if (name === 'scope') return { items: scopeItems(todos, scopeNow(), projects), current: ui.follow ? FOLLOW_WORKSPACE : ui.scope }
    if (name === 'link-session') {
      const todo = selected()
      return { items: todo ? recentItems(todo, recent ?? [], Date.now()) : [], current: '' }
    }
    if (name === 'send-session') return { items: runningItems(running ?? []), current: '' }
    if (name === 'pilot-runner') return { items: runnerItems(computers), current: pilot.runner }
    if (name.startsWith('give:')) return { items: giveItems(), current: '' }
    if (name === HAND_MENU) return { items: handItems(), current: '' }
    if (name === 'person') {
      const todo = selected()
      const typed = detailsView.querySelector<HTMLInputElement>('#d-person-add')?.value ?? ''
      return { items: todo ? personItems(typed, people, todos, todo) : [], current: '' }
    }
    if (name === 'who') return { items: whoItems(typingWho()?.typed ?? '', people, todos), current: '' }
    if (name === 'given') return { items: givenItems(scoped(scopeNow(), crew, 'any'), people, given), current: given }
    if (name === 'crew') return { items: crewItems(scoped(scopeNow(), 'any'), crew), current: crew }
    if (name === 'pilot-max') return { items: maxItems(), current: String(pilot.max) }
    if (name === 'parent') {
      const todo = selected()
      const typed = detailsView.querySelector<HTMLInputElement>('#d-parent-find')?.value ?? ''
      return { items: todo ? parentItems(todos, todo, typed) : [], current: '' }
    }
    if (name === CONNECT_PROJECT) return { items: connectProjectItems(projects), current: connectPicks().p?.name ?? '' }
    if (name === CONNECT_REPO) {
      const { p, repo } = connectPicks()
      return { items: connectRepoItems(repos ?? [], p, projects), current: repo ?? '' }
    }
    if (name === CONNECT_FOLDER) {
      const { p, repo, folder, list } = connectPicks()
      return { items: connectFolderItems(list, folder, p, repo, projects), current: folder ?? '' }
    }
    if (name === CONNECT_AGENT) return { items: connectAgentItems(running ?? []), current: '' }
    if (name.startsWith('proj:')) {
      const p = projects.find((r) => projectMenu(r.name) === name)
      if (!p) return { items: [], current: '' }
      return repoMenu ? { items: repoItems(p, repos, projects), current: `repo:${p.repo ?? ''}` } : { items: projectActions(p), current: '' }
    }
    // Project suggestions, narrowed by what is typed.
    const typed = (projectInput()?.value ?? '').trim().toLowerCase()
    const items = scopesOf(todos, projects)
      .projects.filter((p) => p.name.toLowerCase().includes(typed))
      .map((p) => ({ value: p.name, label: p.name }))
    return { items, current: selected()?.project ?? '' }
  }

  function render(): void {
    Object.assign(document.documentElement.dataset, { appearance: ui.appearance, look: ui.look, icons: ui.icons })
    setPeople(people)
    setLogos(projects)
    setBoard(todos)
    keepFilters()
    setGiving(menu?.name.startsWith('give:') ? { id: menu.name.slice('give:'.length), active: menu.active } : null)
    // Deleted to-dos leave the history; an open one goes back to the view before it.
    const live = prune(history, (id) => Boolean(findTodo(id)))
    if (live !== history) return navigate(live)
    // Reopened, moved or deleted meanwhile: no longer held.
    for (const id of leaving.keys()) {
      const held = findTodo(id)
      if (!held || !isDone(held)) release(id)
    }
    const scope = scopeNow()
    const inScope = scoped(scope)
    links.show(linksOf(scope), projects.map((p) => p.name))
    const showProject = !scope.startsWith('project:')
    const asBoard = layoutNow() === 'board'
    const scopeActive = menu?.name === 'scope' ? menu.active : null
    const refresh = refreshOf(projects, refreshing, sources.length > 0)
    const shownPage = page()
    const scopeHtml = scopePickerHtml(todos, scope, scopeActive !== null, scopeActive ?? -1, projects, ui.follow)
    const lit = shownPage === 'guide' || shownPage === 'connect' || shownPage === 'issues' ? shownPage : shownPage ? 'settings' : null
    paint(head, headerHtml(inScope, searching, scopeHtml, layoutNow(), refresh, lit, mode === 'panel'))
    searchRow.hidden = !searching
    const todo = selected()
    detailsView.hidden = !todo && !shownPage
    if (scrim) scrim.hidden = detailsView.hidden
    if (shownPage) renderPage(shownPage)
    else if (todo) renderDetails(todo)
    const marks = projectColors(projects)
    const filter = listFilter()
    const priorityActive = menu?.name === 'priority' ? menu.active : null
    const whoList = menu?.name === 'who' ? menuOf('who').items : []
    paint(addMenu, whoList.length ? menuListHtml('who', whoList, '', menu?.active ?? -1) : '')
    addInput.setAttribute('aria-expanded', String(whoList.length > 0))
    const bar = agentsBarHtml(scoped(scope, 'any', 'any'))
    paint(priorityMenu, (asBoard ? bar : '') + crewMenuHtml(scoped(scope, 'any'), crew, menu?.name === 'crew', menu?.name === 'crew' ? menu.active : -1) + givenMenuHtml(scoped(scope, crew, 'any'), people, given, menu?.name === 'given', menu?.name === 'given' ? menu.active : -1) + sizeMenuHtml(inScope, filter, size, menu?.name === 'size', menu?.name === 'size' ? menu.active : -1) + priorityMenuHtml(inScope, filter, priority, priorityActive !== null, priorityActive ?? -1))
    const note = filterNoteHtml(
      visibleTodos(inScope, filter, query, priority, size).length,
      visibleTodos(inScope, filter, query, 'any').length,
      priority,
      size
    )
    paint(filterNote, note)
    filterNote.hidden = note === ''
    board.hidden = !asBoard
    if (asBoard) paint(board, boardHtml(inScope, query, priority, colors, showProject, leaving, marks, todos, size, more))
    if (listView && tabs && list && foot) {
      // The panel swaps the list for the details; the board tab's details are a drawer over it.
      listView.hidden = mode === 'panel' ? !detailsView.hidden : asBoard
      tabs.hidden = asBoard
      list.hidden = asBoard
      if (mode === 'panel' && !detailsView.hidden) return
      paint(tabs, tabsHtml(inScope, ui.filter))
      // A focused project not yet connected offers a folder when it has no to-dos.
      const focused = scope.startsWith('project:') ? projects.find((p) => `project:${p.name}`.toLowerCase() === scope.toLowerCase()) : undefined
      const offer = focused && !isConnected(focused) ? focused.name : null
      paint(list, hereHtml(here, projects, scope, linking) + bar + offersBarHtml(offers, offersBusy) + problemsBarHtml(scopedProblems(scope), problemsShown) + listHtml(inScope, ui.filter, query, priority, colors, showProject, leaving, marks, ui.subs === 'parent', todos, offer, size, more))
      const footer = asBoard ? '' : footHtml({ done: inScope.filter((t) => t.status === 'done').length, clearing: confirmingClear, none: scope === 'none' ? inScope.length : 0, confirmingNone: confirmingDeleteAll })
      paint(foot, footer)
      foot.hidden = footer === ''
    }
  }

  /** Problems of the connected projects in scope: all of them, the focused project, or those linked to the focused repo. */
  function scopedProblems(scope: Scope): ProblemEntry[] {
    const [kind, ...rest] = scope.split(':')
    const name = rest.join(':').toLowerCase()
    return projects
      .filter((p) => isConnected(p) && (scope === 'all' || (kind === 'project' && p.name.toLowerCase() === name) || (kind === 'repo' && p.repo?.toLowerCase() === name)))
      // A config problem is reported under the project, not in the list's bar: its file is not in the to-do folder.
      .flatMap((p) => (statuses[p.name.toLowerCase()]?.problems ?? []).filter((q) => q.file !== CONFIG_FILE).map((q) => ({ ...q, project: p.name })))
  }

  /** Settings, the Guide and Connect change in place, so a switch slides and Copy crossfades; Manage projects and Connect keep a name being typed. */
  function renderPage(kind: Page): void {
    const before = previous(history)?.kind
    const from = kind !== 'settings' && before === 'settings' ? 'Settings' : kind === 'connect' && before === 'projects' ? 'Projects' : null
    const nav = pageNavHtml(mode, from)
    const key = `page:${kind}:${from}`
    const fresh = detailsView.dataset.id !== key
    if (fresh) detailsView.dataset.id = key
    if (kind !== 'projects') {
      const typing = detailsView.querySelector('#c-new, #c-folder, #s-folder, #i-me:focus, #i-url:focus, #i-share:focus, .col-name:focus')
      if (!fresh && typing && document.activeElement === typing && (typing.id !== 'c-new' || connectPage?.naming)) return
      const html =
        kind === 'guide'
          ? guideHtml(nav, copied?.what === 'brief' ? copied.result : null)
          : kind === 'connect'
            ? connectHtml(nav)
            : kind === 'issues'
              ? issuesPageHtml(nav, repoView, agoNow)
              : kind === 'share'
              ? sharePageHtml(nav, shareView, agoNow)
              : kind === 'info'
              ? infoHtml(nav, version)
              : kind === 'phone'
              ? phonePageHtml(nav, phoneView, shareView.name, shareView.share ? shareView.state.peers.map((p) => p.name) : [])
              : kind === 'setup'
                ? setupHtml({ step: setupStep, people, repos: repoView, look: ui.look, icons: ui.icons, agent: ui.agent, agents: agentItems(), connected: sources.length }, agoNow)
                : settingsHtml({ tab: settingsTab, look: ui.look, icons: ui.icons, me: people.me, issues: sources.length, notes: notesEnabled, projects: projects.length, subs: ui.subs, appearance: ui.appearance, folder: defaultFolder, columns, share: shareView.share != null, phone: phoneView.on === true, computer: shareView.name, computers, menu }, nav)
      if (fresh) {
        if (kind === 'info' || kind === 'settings') loadCaptainBots()
        detailsView.innerHTML = html
        // A long page starts at its top, wherever the view before was scrolled.
        if ((kind === 'guide' && !guideSection) || kind === 'setup' || kind === 'issues' || kind === 'share' || kind === 'phone' || kind === 'info') for (const el of mode === 'board' ? [detailsView] : [document.scrollingElement, document.getElementById('top')]) el?.scrollTo(0, 0)
      } else if (drawn.get(detailsView) !== html) morphTo(detailsView, html)
      drawn.set(detailsView, html)
      if (kind === 'guide' && guideSection) {
        detailsView.querySelector(`#g-${CSS.escape(guideSection)}`)?.scrollIntoView({ block: 'start', behavior: fresh || reducedMotion.matches ? 'auto' : 'smooth' })
        guideSection = null
      }
      return
    }
    if (fresh) detailsView.innerHTML = projectsPageHtml(nav)
    const rows = element('#p-rows', detailsView)
    const field = rows.querySelector('#p-rename')
    const prefixField = rows.querySelector('.proj-prefix-input')
    if (!((renaming && field && document.activeElement === field) || (prefixField && document.activeElement === prefixField))) {
      const open = menu?.name.startsWith('proj:') ? { ...menu, ...menuOf(menu.name) } : null
      const convert = {
        open: true,
        running,
        active: menu?.name === CONVERT_MENU ? menu.active : null,
        sending: convertSending,
        copied: copied?.what === 'convert' ? copied.result : null,
        note: sendNote
      }
      paint(
        rows,
        projectRowsHtml({
          projects: infos(),
          menu: open,
          renaming,
          palette: projectPalette,
          confirming: confirmingProject,
          problems: problemsOpen,
          convert,
          importing: importFor ? { name: importFor, view: { busy: importFile, note: sendNote } } : null,
          prefixing,
          prefixes: prefixViews(),
          prefixErrors
        })
      )
    }
    paint(element('#p-add', detailsView), newProjectHtml(adding))
  }

  /** The Connect page's repo, folder and project: the picks, else the prefill; `list` is the folder scan, null while scanning; `name` is the new project Connect creates when `p` is null. */
  function connectPicks(): { p: Project | null; name: string | null; repo: string | null; folder: string | null; list: FolderSuggestion[] | null; error: string | null } {
    const c = connectPage
    const byName = (name: string | null | undefined): Project | null => (name ? (projects.find((r) => r.name.toLowerCase() === name.toLowerCase()) ?? null) : null)
    const opened = byName(c?.opened)
    if (repos?.length === 0 || c?.path != null) {
      const p = byName(c?.project) ?? opened
      return { p, name: null, repo: null, folder: c?.path ?? (p?.repo ? null : p?.folder ?? null), list: null, error: null }
    }
    const repo = c?.repo ?? connectRepoFor(opened)
    const p = byName(c?.project) ?? connectProjectPick(projects, repo, opened)
    const scan = repo && folderScan?.key === scanKey(repo, p) ? folderScan : null
    const list = scan?.list ?? null
    return { p, name: !p && repo ? connectNewName(repo) : null, repo, folder: c?.folder ?? connectFolderFor(p, repo, list), list, error: scan?.error ?? null }
  }

  const scanKey = (repo: string, p: Project | null): string => `${p?.name.toLowerCase() ?? ''}\n${repo}`

  const agoNow = (at: number): string => ago(at, Date.now())

  /** Asks for the repositories open in Orca, whether each can be read and who is signed in. */
  function lookForRepos(): void {
    const ask = ++repoLooks
    repoView = { ...repoView, repos: null, error: null }
    request('issues.repos', {}, { timeoutMs: 60_000 }).then(
      (answer) => {
        if (ask !== repoLooks) return
        const without = fieldsOf(answer).without
        const repos: IssueRepo[] = parseIssueRepos(answer)
        repoView = { ...repoView, repos, without: Array.isArray(without) ? without.filter((w): w is string => typeof w === 'string') : [] }
        render()
      },
      (error: unknown) => {
        if (ask !== repoLooks) return
        repoView = { ...repoView, error: error instanceof Error ? error.message : 'Could not look for the repositories.' }
        render()
      }
    )
  }

  function connectRepo(busy: string, which: { repo: string } | { url: string }): void {
    if (repoView.busy) return
    repoView = { ...repoView, busy }
    showError(null)
    render()
    request('issues.connect', which, { timeoutMs: 120_000 })
      .then(
        () => {
          const field = detailsView.querySelector<HTMLInputElement>('#i-url')
          if (field) field.value = ''
        },
        (error: unknown) => showError(error instanceof Error ? error.message : 'Could not connect the repository.')
      )
      .then(() => {
        repoView = { ...repoView, busy: null }
        reloadAll()
        lookForRepos()
        render()
      })
  }

  /** The bots' pictures, for the cards too: those of another computer come with its next sync. */
  let facesAt = -FACES_MS
  function loadFaces(): void {
    if (Date.now() - facesAt < FACES_MS) return
    facesAt = Date.now()
    request('bots.faces').then(
      (answer) => {
        setFaces(parseFaces(fieldsOf(answer).faces))
        render()
      },
      () => undefined
    )
  }

  /** The bots a to-do can be given to, looked up again when its details open. */
  let botsAt = 0
  function loadBots(): void {
    loadFaces()
    if (Date.now() - botsAt < 15_000) return
    botsAt = Date.now()
    request('bots.list').then(
      (answer) => {
        const list = fieldsOf(answer).bots
        setBots((Array.isArray(list) ? list : []).flatMap((v) => { const b = fieldsOf(v); return typeof b.id === 'string' && typeof b.name === 'string' ? [{ id: b.id, name: b.name, ...(typeof b.server === 'string' ? { server: b.server } : {}) }] : [] }))
        render()
      },
      () => undefined
    )
  }

  /** Whether Captain Bots is in this Orca, looked up when something shows it. */
  let friendAt = 0
  function loadCaptainBots(): void {
    if (Date.now() - friendAt < 15_000) return
    friendAt = Date.now()
    request('captainBots.status').then(
      (answer) => {
        const r = fieldsOf(answer)
        setCaptainBots({ there: r.there === true, on: r.on === true })
        render()
      },
      () => undefined
    )
  }

  /** Who shares the board, for choosing where agents start. */
  function loadComputers(): void {
    request('agents.status').then(
      (answer) => {
        const r = fieldsOf(answer)
        const one = (v: unknown): { id: string; name: string }[] => {
          const c = fieldsOf(v)
          return typeof c.id === 'string' && typeof c.name === 'string' ? [{ id: c.id, name: c.name }] : []
        }
        computers = { me: one(r.me)[0] ?? null, list: (Array.isArray(r.computers) ? r.computers : []).flatMap(one), notify: r.notify !== false }
        render()
      },
      () => undefined
    )
  }

  function askAgents(change: { paused?: boolean; runner?: string; agent?: string; max?: number; follow?: boolean }): void {
    run(request('agents.set', change).then(() => reloadAll()))
  }

  function loadShare(): void {
    loadComputers()
    request('share.status').then(
      (answer) => {
        const r = fieldsOf(answer)
        const on = fieldsOf(r.share)
        const places = (Array.isArray(r.places) ? r.places : []).map(fieldsOf).flatMap((p) =>
          typeof p.label === 'string' && typeof p.folder === 'string' ? [{ label: p.label, folder: p.folder, computers: Array.isArray(p.computers) ? p.computers.filter((c): c is string => typeof c === 'string') : [] }] : []
        )
        shareView = {
          ...shareView,
          share: typeof on.folder === 'string' ? { folder: on.folder, name: String(on.name ?? '') } : null,
          name: typeof r.name === 'string' ? r.name : '',
          places,
          state: parseShareState(r.state)
        }
        render()
      },
      () => undefined
    )
  }

  function loadPhone(ask: Promise<unknown> = request('phone.status')): Promise<void> {
    return ask.then((answer) => {
      const r = fieldsOf(answer)
      phoneView = { ...phoneView, on: r.on === true, url: typeof r.url === 'string' ? r.url : null, error: typeof r.error === 'string' ? r.error : null, copied: false }
      render()
    })
  }

  function askPhone(name: 'phone.start' | 'phone.renew' | 'phone.stop'): void {
    if (phoneView.busy) return
    phoneView = { ...phoneView, busy: true }
    render()
    run(
      loadPhone(request(name)).finally(() => {
        phoneView = { ...phoneView, busy: false }
        render()
      })
    )
  }

  function askShare(name: 'share.start' | 'share.stop' | 'share.now', input: { folder?: string } = {}): void {
    if (shareView.busy) return
    shareView = { ...shareView, busy: true }
    render()
    run(
      request(name, input, { timeoutMs: 60_000 }).finally(() => {
        shareView = { ...shareView, busy: false }
        reloadAll()
        loadShare()
      })
    )
  }

  function shareTyped(): void {
    const folder = detailsView.querySelector<HTMLInputElement>('#i-share')?.value.trim()
    if (folder) askShare('share.start', { folder })
  }

  /** Shown at once; the worker moves the to-dos of a hidden column. */
  function saveColumns(next: Columns): void {
    columns = parseColumns(next)
    setColumns(columns)
    todos = landTodos(todos, columns)
    render()
    run(request('columns.set', columns))
  }

  /** Links the open workspace's repository to the project named like it, or a new one. */
  function linkHere(): void {
    const repo = here?.project
    if (!repo || linking) return
    const name = repo.slice(repo.lastIndexOf('/') + 1)
    const old = projects.find((p) => p.name.toLowerCase() === name.toLowerCase())
    if (old?.repo) return openPage('projects')
    linking = true
    render()
    run(
      request(old ? 'projects.update' : 'projects.add', { name: old?.name ?? name, repo }).finally(() => {
        linking = false
        reloadAll()
      })
    )
  }

  function connectTyped(): void {
    const url = detailsView.querySelector<HTMLInputElement>('#i-url')?.value.trim()
    if (url) connectRepo('url', { url })
  }

  /** Gives a to-do to these people; a connected issue only changes when the person sends it. */
  function givePeople(todo: Todo, names: readonly string[]): void {
    update(todo.id, { assignees: cleanPeople(names) })
  }

  /** What was typed, as your login or a known one when it is that person's name. */
  const personTyped = (text: string): string => {
    const name = text.trim().replace(/^@/, '')
    if (isMe(people, name) || /^me$/i.test(name)) return people.logins[0] ?? people.me ?? name
    return people.list.find((p) => p.name.toLowerCase() === name.toLowerCase())?.login ?? name
  }

  function saveMe(field: HTMLInputElement): void {
    const me = field.value.trim()
    if (me === people.me) return
    people = { ...people, me }
    run(request('people.setMe', { name: me }))
  }

  /** The issue a to-do came from, while its repository is connected. */
  function issueOf(todo: Todo): IssueView | null {
    for (const source of sources) {
      const item = issueItems[source.id]?.items[todo.id]
      const ask = issueAsk?.id === todo.id ? issueAsk : null
      if (item) return { source, item, confirming: ask && ask.what !== 'create' ? ask.what : null, busy: ask?.busy ?? false }
    }
    return null
  }

  function sendIssue(todo: Todo, what: IssueAction | 'create', more: { text?: string; source?: string } = {}): void {
    if (issueAsk?.busy) return
    const sent = { id: todo.id, what, source: more.source, busy: true }
    issueAsk = sent
    render()
    run(
      request(`issues.${what}`, { id: todo.id, ...more }, { timeoutMs: 60_000 })
        .then(() => {
          if (what !== 'comment') return
          // Words written since the click stay.
          if (drafts.get(todo.id) === more.text) drafts.delete(todo.id)
          const field = detailsView.querySelector<HTMLTextAreaElement>('#d-reply-text')
          if (field && selectedId === todo.id && !drafts.has(todo.id)) {
            field.value = ''
            autosize(field)
          }
        })
        .finally(() => {
          if (issueAsk === sent) issueAsk = null
          reloadAll()
          loadComments()
          render()
        })
    )
  }

  /** The open to-do's comments, read from its issue; the last ones stay while a new read runs. */
  function loadComments(): void {
    const todo = selected()
    if (!todo || !issueOf(todo)) return
    const { id } = todo
    if (comments?.id !== id) comments = { id, list: null, error: null }
    request('issues.comments', { id }, { timeoutMs: 60_000 }).then(
      (answer) => {
        if (comments?.id !== id) return
        const list = fieldsOf(answer).comments
        comments = { id, list: Array.isArray(list) ? (list as IssueComment[]) : [], error: null }
        render()
      },
      (error: unknown) => {
        if (comments?.id !== id) return
        comments = { ...comments, error: error instanceof Error ? error.message : 'try again later' }
        render()
      }
    )
  }

  /** Its agent's report, among the comments read last. */
  function wasPosted(todo: Todo): boolean {
    const first = firstLine(reports[todo.id]?.report ?? '')
    return first !== '' && comments?.id === todo.id && (comments.list ?? []).some((c) => firstLine(c.body) === first)
  }

  let lookedAt = 0
  /** Asks for what changed on the issues now, for someone who just came back to the board. */
  function lookNow(): void {
    if (document.hidden || !sources.length || Date.now() - lookedAt < 10_000) return
    lookedAt = Date.now()
    void request('issues.look', {}, { timeoutMs: 180_000 }).catch(() => undefined)
    loadComments()
  }
  document.addEventListener('visibilitychange', lookNow)
  window.addEventListener('focus', lookNow)
  setInterval(() => {
    if (!document.hidden) loadComments()
  }, COMMENTS_MS)

  function endSetup(): void {
    setupStep = 0
    navigate(startHistory(), 'back')
  }

  function connectHtml(nav: string): string {
    const c = connectPage
    const { p, name, repo, folder, list, error } = connectPicks()
    if (repo && list === null && !error) scanFolders(p, repo)
    const key = p?.name.toLowerCase() ?? null
    const convert =
      key && problemsOpen === key
        ? { open: true, running, active: menu?.name === CONVERT_MENU ? menu.active : null, sending: convertSending, copied: copied?.what === 'convert' ? copied.result : null, note: null }
        : null
    return connectPageHtml(
      {
        projects,
        project: p ? (infos().find((i) => i.name === p.name) ?? null) : null,
        naming: c?.naming ?? false,
        repo,
        repos,
        folder,
        suggestions: list,
        scanError: error,
        newProject: name,
        byPath: c?.path != null,
        otherField: c?.otherField ?? false,
        menu: menu?.name.startsWith('connect-') ? menu : null,
        running,
        busy: c?.busy ?? null,
        result: c?.result ?? null,
        convert,
        note: sendNote
      },
      nav
    )
  }

  /** The page as opened for `project`, else for the focused one. */
  const freshConnect = (project: string | null): NonNullable<typeof connectPage> => ({
    opened: connectProjectFor(projects, project, scopeNow())?.name ?? null,
    project: null,
    naming: false,
    repo: null,
    folder: null,
    path: null,
    otherField: false,
    busy: null,
    result: null
  })

  function renderDetails(todo: Todo): void {
    const fresh = detailsView.dataset.id !== todo.id
    if (fresh) {
      detailsView.dataset.id = todo.id
      detailsView.innerHTML = detailsHtml(todo, mode)
      editing = null
    }
    const title = element<HTMLTextAreaElement>('#d-title', detailsView)
    paint(element('#d-ref', detailsView), refChipHtml(todo.ref, copied?.what === 'ref' ? copied.result : null))
    // Ready before a click on Copy for agent; the File row shows once it is known.
    void fileFor(todo).then((file) => {
      if (selectedId !== todo.id || (shownFile?.id === todo.id && shownFile.file?.path === file?.path && shownFile.file?.list === file?.list)) return
      shownFile = { id: todo.id, file }
      render()
    })
    const record = todo.project ? projects.find((r) => r.name.toLowerCase() === todo.project?.toLowerCase()) : undefined
    const shown = shownFile?.id === todo.id ? shownFile.file : null
    const file = detailsFileHtml(todo, record, shown?.path ?? null, shown?.list ?? false)
    paint(element('#d-file', detailsView), file)
    element('#d-file-row', detailsView).hidden = file === ''
    const problems = record && isConnected(record) ? (statuses[record.name.toLowerCase()]?.problems ?? []) : []
    paint(element('#d-sync', detailsView), conflictNoticeHtml(todo.id, conflicts[todo.id] ?? null) + detailsProblemHtml(todo, problems))
    if (document.activeElement !== title && title.value !== todo.title) title.value = todo.title
    autosize(title)
    paint(element('#d-status', detailsView), detailsStatusHtml(todo))
    paint(element('#d-priority', detailsView), detailsPriorityHtml(todo))
    paint(element('#d-size', detailsView), detailsSizeHtml(todo))
    if (fresh) {
      setAsking(null)
      loadBots()
    }
    paint(element('#d-people', detailsView), detailsPeopleHtml(todo, people))
    const adding = menu?.name === 'person' ? menu.active : null
    const addable = adding === null ? [] : menuOf('person').items
    paint(element('#d-person-menu', detailsView), addable.length ? menuListHtml('person', addable, '', adding ?? -1) : '')
    element('#d-person-add', detailsView).setAttribute('aria-expanded', String(addable.length > 0))
    const agent = agentPersonHtml(todo, menu?.name === HAND_MENU, menu?.name === HAND_MENU ? menu.active : -1)
    paint(element('#d-bots', detailsView), agent.chip + agent.give)
    element('#d-bots-row', detailsView).hidden = agent.chip + agent.give === ''
    const view = issueOf(todo)
    const asked = issueAsk?.id === todo.id && issueAsk.what === 'create' ? issueAsk : null
    const issue = view ? detailsIssueHtml(todo, view) : newIssueHtml(issueHomes(todo, sources), asked?.source ?? null, asked?.busy ?? false)
    paint(element('#d-issue', detailsView), issue)
    element('#d-issue-row', detailsView).hidden = issue === ''
    const said = commentsHtml(issueOf(todo), comments?.id === todo.id ? comments : null, (text) => renderMarkdown(text, 'comment'), agoNow)
    paint(element('#d-comments', detailsView), said)
    element('#d-comments', detailsView).hidden = said === ''
    const reply = element<HTMLTextAreaElement>('#d-reply-text', detailsView)
    if (fresh) reply.value = drafts.get(todo.id) ?? ''
    element('#d-reply', detailsView).hidden = view === null
    reply.readOnly = view?.confirming === 'comment' && view.busy
    paint(element('#d-reply-actions', detailsView), replyActionsHtml(view, (drafts.get(todo.id) ?? '').trim() !== ''))
    if (fresh && reply.value) autosize(reply)
    if (paletteTag && !todo.tags.includes(paletteTag)) paletteTag = null
    paint(element('#d-labels', detailsView), detailsLabelsHtml(todo, colors, paletteTag))
    paint(element('#d-links', detailsView), detailsLinksHtml(todo))
    const project = element<HTMLInputElement>('#d-project', detailsView)
    if (document.activeElement !== project) project.value = todo.project ?? ''
    paint(element('#d-project-dot', detailsView), todo.project ? projectMark(todo.project, projectColors(projects)) : '')
    const suggesting = menu?.name === 'project' ? menu.active : null
    const suggestions = suggesting === null ? [] : menuOf('project').items
    paint(
      element('#d-project-menu', detailsView),
      suggestions.length ? menuListHtml('project', suggestions, todo.project ?? '', suggesting ?? -1) : ''
    )
    project.setAttribute('aria-expanded', String(suggestions.length > 0))
    paint(element('#d-palette', detailsView), paletteTag ? paletteHtml(paletteTag, tagColor(paletteTag, colors)) : '')
    paint(element('#d-dates', detailsView), detailsDatesHtml(todo, Date.now()))
    paint(element('#d-run', detailsView), runHtml(todo, view ? { site: PROVIDER_NAME[view.source.provider], posted: wasPosted(todo) } : null))
    const answering = canAnswer(todo)
    const draft = answers.get(todo.id) ?? ''
    const sending = sendingAnswer === todo.id
    const words = element<HTMLTextAreaElement>('#d-answer-text', detailsView)
    element('#d-answer', detailsView).hidden = !answering
    if (fresh || (!draft && document.activeElement !== words)) words.value = draft
    words.readOnly = sending
    paint(element('#d-answer-picks', detailsView), answering ? answerPicksHtml(todo, draft) : '')
    paint(element('#d-answer-actions', detailsView), answering ? answerActionsHtml(todo, draft, sending) : '')
    if (fresh && draft) autosize(words)
    paint(
      element('#d-agent', detailsView),
      detailsAgentHtml(
        todo,
        {
          workspaces: workspaceList?.workspaces ?? null,
          workspaceId: startWorkspace(),
          agent: ui.agent,
          starting: startingId === todo.id,
          recent,
          menu,
          running,
          sending: sendingId === todo.id,
          note: sendNote,
          copied: copied?.what === 'handoff' ? copied.result : null,
        },
        Date.now()
      )
    )
    const parent = parentOf(todos, todo)
    const children = childrenOf(todos, todo.id)
    element('#d-subs-wrap', detailsView).hidden = parent !== null
    paint(element('#d-subs', detailsView), parent ? '' : subIssuesHtml(todo, children))
    element('#d-parent-row', detailsView).hidden = !parent && children.length > 0
    paint(element('#d-parent', detailsView), parent ? parentLinkHtml(parent) : '')
    const find = element<HTMLInputElement>('#d-parent-find', detailsView)
    find.hidden = parent !== null
    const picking = menu?.name === 'parent' ? menu.active : null
    paint(element('#d-parent-menu', detailsView), picking === null ? '' : menuListHtml('parent', menuOf('parent').items, '', picking, 'No to-dos to pick'))
    find.setAttribute('aria-expanded', String(picking !== null))
    for (const field of ['description', 'notes'] as const) renderField(todo, field)
  }

  /** Never redrawn while being edited. */
  function renderField(todo: Todo, field: TextField): void {
    const box = element(`#d-${field}`, detailsView)
    if (editing !== field) {
      paint(box, markdownViewHtml(field, todo[field], todo.parentId === null))
      return
    }
    if (box.querySelector('textarea')) return
    // Start from the rendered height so the resize animates.
    const height = box.getBoundingClientRect().height
    drawn.delete(box)
    const area = document.createElement('textarea')
    area.className = 'md-editor'
    area.value = todo[field]
    area.placeholder = field === 'description' ? 'Write a description… Markdown and - [ ] checklists work.' : 'Notes…'
    area.setAttribute('aria-label', field === 'description' ? 'Description' : 'Notes')
    area.style.height = `${height}px`
    box.replaceChildren(area)
    autosize(area)
    area.focus()
    const at = caretLine === null ? area.value.length : lineEndOffset(area.value, caretLine)
    area.setSelectionRange(at, at)
  }

  /** Fits a textarea to its text. */
  function autosize(area: HTMLTextAreaElement): void {
    const current = area.style.height
    area.style.height = 'auto'
    const target = `${area.scrollHeight}px`
    if (current && current !== target) {
      area.style.height = current
      void area.offsetHeight // commit the old height for the transition
    }
    area.style.height = target
  }

  function startWorkspace(): string | null {
    if (!workspaceList) return null
    const ids = workspaceList.workspaces.map(workspaceValue)
    return [startIn, workspaceList.focused].find((id) => id !== null && ids.includes(id)) ?? ids[0] ?? null
  }

  /** Once per details opening, for the Start menu. */
  function loadWorkspaces(): void {
    const load = ++agentLoads
    workspaceList = null
    recent = null
    startIn = null
    request('workspaces.list').then(
      (result) => {
        if (load !== agentLoads) return
        workspaceList = parseWorkspaces(result)
        render()
      },
      (error: unknown) => {
        if (load !== agentLoads) return
        workspaceList = { workspaces: [], focused: null }
        showError(error instanceof Error ? error.message : 'Could not list the workspaces.')
        render()
      }
    )
  }

  /** Each time the Link menu opens, for the Start workspace. */
  function loadRecent(): void {
    const load = agentLoads
    const workspaceId = startWorkspace()
    recent = null
    const local = workspaceList?.workspaces.some((w) => !w.computer && w.id === workspaceId)
    request('sessions.recent', workspaceId && local ? { workspaceId } : {}).then(
      (result) => {
        if (load !== agentLoads || workspaceId !== startWorkspace()) return
        recent = parseRecent(result)
        render()
      },
      (error: unknown) => {
        if (load !== agentLoads) return
        recent = []
        showError(error instanceof Error ? error.message : 'Could not list the past sessions.')
        render()
      }
    )
  }

  /** Each time the Send menu opens. */
  function loadRunning(): void {
    const load = agentLoads
    running = null
    request('agents.running').then(
      (result) => {
        if (load !== agentLoads) return
        running = parseRunning(result)
        render()
      },
      (error: unknown) => {
        if (load !== agentLoads) return
        running = []
        say(error instanceof Error ? error.message : 'Could not list the running agents.', true)
      }
    )
  }

  /** Pastes the hand-off into a running agent; the worker links the session. */
  function send(todo: Todo, terminalId: string): void {
    const load = agentLoads
    const name = agentName(running?.find((a) => a.terminalId === terminalId)?.agent ?? null)
    sendingId = todo.id
    render()
    request('todos.send', { id: todo.id, terminalId })
      .then(
        () => load === agentLoads && say(`Sent to ${name}`, false),
        (error: unknown) => load === agentLoads && say(error instanceof Error ? error.message : `Could not send to ${name}.`, true)
      )
      .finally(() => {
        sendingId = null
        render()
      })
  }

  const NOTE_MS = 3000
  const NOTE_FADE_MS = 200
  /** A quiet line under Send that fades out after a while; errors stay longer. */
  function say(text: string, error: boolean): void {
    clearTimeout(noteTimer)
    sendNote = { text, error, leaving: false }
    render()
    noteTimer = setTimeout(
      () => {
        if (sendNote) sendNote = { ...sendNote, leaving: true }
        render()
        noteTimer = setTimeout(() => {
          sendNote = null
          render()
        }, NOTE_FADE_MS)
      },
      error ? NOTE_MS * 2 : NOTE_MS
    )
  }

  const COPIED_MS = 1500
  function flashCopied(what: 'ref' | 'handoff' | 'brief' | 'convert', ok: boolean): void {
    clearTimeout(copiedTimer)
    copied = { what, result: ok ? 'ok' : 'failed' }
    render()
    copiedTimer = setTimeout(() => {
      copied = null
      render()
    }, COPIED_MS)
  }

  /** The to-do's .md path (a list item's is its list file) when its project is connected to a folder, else null. */
  function fileFor(todo: Todo): Promise<FileRef | null> {
    const p = todo.project ? projects.find((r) => r.name.toLowerCase() === todo.project?.toLowerCase()) : undefined
    if (!p || !isConnected(p)) return Promise.resolve(null)
    if (todoFile?.id !== todo.id || todoFile.ref !== todo.ref) {
      const file = request('todos.get', { id: todo.id }).then(
        (result) => {
          const r = fieldsOf(result)
          return typeof r.file === 'string' ? { path: r.file, list: r.list === true } : null
        },
        () => null
      )
      todoFile = { id: todo.id, ref: todo.ref, file }
    }
    return todoFile.file
  }

  /** Takes a list item out of its list into `<REF>.md`; the storage echo reloads the File row. */
  function moveToFile(todo: Todo): void {
    todoFile = null
    run(request('todos.moveToFile', { id: todo.id }))
  }

  /** Asks which repos can be connected from their declared or default folder; the panel only. */
  function loadOffers(): void {
    if (mode !== 'panel') return
    const ask = ++offerLoads
    request('folders.offers').then(
      (result) => {
        if (ask !== offerLoads) return
        offers = parseOffers(result)
        render()
      },
      () => undefined
    )
  }

  /** Connects every offered repo; the bar asks again once they are in. */
  function connectOffers(): void {
    if (offersBusy || offers.length === 0) return
    offersBusy = true
    render()
    const connecting = request('folders.connectOffers', { repos: offers.map((o) => o.repo) }).finally(() => {
      offersBusy = false
      render()
      loadOffers()
    })
    run(connecting)
  }

  /** Dismisses every offered repo; they are not offered again. */
  function dismissOffers(): void {
    const repos = offers.map((o) => o.repo)
    if (offersBusy || repos.length === 0) return
    offers = []
    render()
    run(Promise.all(repos.map((repo) => request('folders.dismissOffer', { repo }))), loadOffers)
  }

  async function loadVersion(): Promise<void> {
    const shipped = fieldsOf(await request('version.get').catch(() => null)).version
    version = { ...version, version: typeof shipped === 'string' ? shipped : null }
    render()
  }

  /** Check for updates: one check at a time; the worker shares it with the other view's. */
  function checkUpdate(): void {
    if (version.check === 'checking') return
    version = { ...version, check: 'checking' }
    render()
    request('version.check', {}, { timeoutMs: 20_000 })
      .then(
        (answer) => parseUpdateCheck(answer, version.version),
        (): UpdateCheck => ({ state: 'failed', current: version.version ?? '', reason: 'unavailable' })
      )
      .then((check) => {
        version = { version: check.current || version.version, check }
        render()
      })
  }

  /** Opens one of the fixed update pages; without a browser bridge it names the page instead. */
  async function openUpdatePage(url: string): Promise<void> {
    const result = await orca.shell?.openExternal(url).catch(() => null)
    if (!result?.opened && result?.reason !== 'cancelled') showError(`Open ${url} in a browser.`)
  }

  async function loadDefaultFolder(): Promise<void> {
    const folder = fieldsOf(await request('folders.default').catch(() => null)).folder
    defaultFolder = typeof folder === 'string' ? folder : null
    render()
  }

  /** Saves the Default folder field (empty clears it); the field shows the folder as the worker kept it. */
  function saveDefaultFolder(field: HTMLInputElement): void {
    const folder = field.value.trim() || null
    if (folder === defaultFolder) return
    request('folders.setDefault', { folder }).then(
      (result) => {
        const saved = fieldsOf(result).folder
        defaultFolder = typeof saved === 'string' ? saved : null
        if (document.activeElement !== field) field.value = defaultFolder ?? ''
        showError(null)
        render()
        loadOffers()
      },
      (error: unknown) => {
        showError(error instanceof Error ? error.message : 'The default folder could not be saved.')
        field.value = defaultFolder ?? ''
      }
    )
  }

  /** Saves a project's prefix on Enter or leaving the field; a refusal shows under its row. */
  function savePrefix(field: HTMLInputElement): void {
    const project = projects.find((p) => p.name === field.dataset.tag)
    if (!project) return
    const key = project.name.toLowerCase()
    const prefix = field.value.trim().toUpperCase()
    field.value = prefix
    if (prefix === (refState.prefixes[key] ?? '')) {
      prefixing = null
      render()
      return
    }
    if (!prefix) {
      prefixErrors[key] = 'Prefix must be 2 to 6 letters or digits, starting with a letter.'
      render()
      return
    }
    pending++
    request('projects.setPrefix', { name: project.name, prefix })
      .then(
        (result) => {
          const reply = fieldsOf(result)
          const saved = typeof reply.prefix === 'string' ? reply.prefix : prefix
          const next = typeof reply.next === 'number' ? reply.next : 1
          refState = { ...refState, prefixes: { ...refState.prefixes, [key]: saved }, next: { ...refState.next, [saved]: next } }
          delete prefixErrors[key]
          prefixing = null
          render()
        },
        (error: unknown) => {
          prefixErrors[key] = error instanceof Error ? error.message : 'The prefix could not be saved.'
          render()
        }
      )
      .finally(() => {
        pending--
        if (pending === 0 && staleWhilePending) {
          staleWhilePending = false
          reloadTodos()
        }
      })
  }

  async function readSettings(): Promise<void> {
    notesEnabled = (await orca.settings.get(NOTES_SETTING)) !== false
    render()
  }

  /** Optimistic; Orca's Settings and the Notes pane hear it through `onDidChange`. */
  function setSetting(key: typeof NOTES_SETTING, value: boolean): void {
    notesEnabled = value
    render()
    orca.settings.set(key, value).catch((error: unknown) => {
      showError(error instanceof Error ? error.message : 'The setting could not be saved.')
      void readSettings()
    })
  }

  /** Project records with their folder status. */
  const infos = (): ProjectInfo[] => projectInfos(projects, todos).map((p) => ({ ...p, sync: statuses[p.name.toLowerCase()] ?? null }))

  /** Each project's stored prefix and the next number a new to-do gets, by lower-case name. */
  const prefixViews = (): Record<string, { prefix: string; next: number }> =>
    Object.fromEntries(
      projects.map((p): [string, { prefix: string; next: number }] => {
        const prefix = refState.prefixes[p.name.toLowerCase()] ?? ''
        return [p.name.toLowerCase(), { prefix, next: prefix ? (refState.next[prefix] ?? 1) : 1 }]
      })
    )

  /** Scans the repo for folders that hold to-dos, once per repo and project; it always ends in suggestions or an error (15 s at most). */
  function scanFolders(p: Project | null, repo: string): void {
    const key = scanKey(repo, p)
    if (folderScan?.key === key) return
    folderScan = { key, list: null, error: null }
    let timer: ReturnType<typeof setTimeout> | undefined
    const timeout = new Promise<never>((_, reject) => {
      timer = setTimeout(() => reject(new Error('Scanning the repo took too long.')), 15_000)
    })
    Promise.race([request('projects.folders', { repo, ...(p ? { name: p.name } : {}) }), timeout])
      .then(
        (result) => {
          if (folderScan?.key !== key) return
          folderScan = { key, list: parseSuggestions(fieldsOf(result).suggestions), error: null }
        },
        (error: unknown) => {
          if (folderScan?.key !== key) return
          folderScan = { key, list: null, error: error instanceof Error && error.message ? error.message : 'Could not scan the repo.' }
        }
      )
      .finally(() => {
        clearTimeout(timer)
        render()
      })
  }


  /** A pick on the Connect page; New project… and Other folder… open their field. */
  function pickConnect(name: string, value: string): void {
    const c = connectPage
    if (!c) return render()
    if (name === CONNECT_AGENT) return value === COPY_PROMPT ? copySetup() : setup(value)
    if (value === NEW_PROJECT || value === OTHER_FOLDER) {
      connectPage = value === NEW_PROJECT ? { ...c, naming: true } : { ...c, otherField: true }
      render()
      const field = detailsView.querySelector<HTMLInputElement>(value === NEW_PROJECT ? '#c-new' : '#c-folder')
      field?.focus()
      field?.select()
      return
    }
    if (name === CONNECT_PROJECT) connectPage = { ...c, project: value }
    else if (name === CONNECT_REPO) connectPage = { ...c, repo: value, folder: null }
    else connectPage = { ...c, folder: value }
    render()
    focusTrigger(name)
  }

  /** Enter in New project…: creates it and picks it. */
  function commitConnectProject(field: HTMLInputElement): void {
    const name = createProject(field.value, randomProjectColor())
    if (!name || !connectPage) return
    connectPage = { ...connectPage, naming: false, project: name }
    render()
    focusTrigger(CONNECT_PROJECT)
  }

  /** Enter in Other folder…: a folder inside the repo. */
  function commitConnectFolder(field: HTMLInputElement): void {
    const folder = cleanFolder(field.value)
    if (typeof folder === 'object') return showError(`${folder.error[0].toUpperCase()}${folder.error.slice(1)}.`)
    if (!connectPage) return
    connectPage = { ...connectPage, otherField: false, folder }
    showError(null)
    render()
    focusTrigger(CONNECT_FOLDER)
  }

  /** Connect: links the repo, then reads and writes the folder; the page then shows what it read. */
  function connectGo(): void {
    const { p, name, repo, folder } = connectPicks()
    if (!connectPage || connectPage.busy || !folder?.trim() || !(p || (repo && name))) return
    const owner = repo && folderOwner(projects, repo, folder, p ?? undefined)
    if (owner) return showError(`${folder} is already connected to ${owner.name}.`)
    sendNote = null
    connectPage = { ...connectPage, busy: 'connect' }
    render()
    const target = repo ? connectProject(p, name, repo) : Promise.resolve(p!)
    target.then(async (project) => {
      const input: Record<string, string> = repo ? { name: project.name, repo, folder } : { name: project.name, path: folder }
      connected(project, await request('projects.connect', input))
    }).catch((error: unknown) => connectFailed(error instanceof Error ? error.message : 'Could not connect the folder.'))
  }

  /** The picked project, else the new one named after the repo, created with it first. */
  async function connectProject(p: Project | null, name: string | null, repo: string): Promise<Project> {
    if (p) return p
    const checked = checkProjectName(projects, name ?? '')
    if (typeof checked === 'string') throw new Error(`${checked[0].toUpperCase()}${checked.slice(1)}.`)
    const color = randomProjectColor()
    await request('projects.add', { name: checked.name, repo, color })
    const made: Project = { name: checked.name, color, repo, folder: null, createdAt: Date.now() }
    projects = [...projects, made]
    if (connectPage) connectPage = { ...connectPage, project: made.name }
    return made
  }

  /** Let an agent set it up: connects like Connect, then pastes the setup prompt into the agent. */
  function setup(terminalId: string): void {
    const { p, name, repo, folder } = connectPicks()
    if (!connectPage || connectPage.busy) return render()
    if (!repo || !folder || !(p || name)) {
      showError('Choose a repo and a folder first.')
      return render()
    }
    const agent = agentName(running?.find((a) => a.terminalId === terminalId)?.agent ?? null)
    connectPage = { ...connectPage, busy: 'setup' }
    render()
    connectProject(p, name, repo)
      .then((target) =>
        request('projects.setup', { name: target.name, repo, folder, terminalId }).then((result) => {
          connected(target, result)
          say(`Sent to ${agent}`, false)
        })
      )
      .catch((error: unknown) => connectFailed(error instanceof Error ? error.message : `Could not send to ${agent}.`))
  }

  function connected(p: Project, result: unknown): void {
    const reply = fieldsOf(result)
    const read = parseSummary(reply.read)
    if (connectPage) connectPage = { ...connectPage, busy: null, result: { read, written: typeof reply.written === 'number' ? reply.written : 0 } }
    problemsOpen = read.errors.length ? p.name.toLowerCase() : null
    showError(null)
    reloadAll()
  }

  function connectFailed(message: string): void {
    if (connectPage) connectPage = { ...connectPage, busy: null }
    if (connectPage && (connectPage.path !== null || repos?.length === 0)) sendNote = { text: message, error: true, leaving: false }
    else showError(message)
    render()
  }

  /** Copy prompt: the setup prompt the agent would get. */
  function copySetup(): void {
    const { p, name, repo, folder } = connectPicks()
    const project = p?.name ?? name
    if (!project || !repo) {
      showError('Choose a repo first.')
      return render()
    }
    render()
    void copyText(setupBrief({ repo, folder: folder ?? TODO_DIR, project })).then((ok) => say(ok ? 'Prompt copied' : 'Could not copy the prompt.', !ok))
  }

  /** Back to In Captain; no files are deleted. */
  function disconnect(p: Project): void {
    projects = projects.map((r) => (r === p ? { ...r, folder: null } : r))
    render()
    run(request('projects.disconnect', { name: p.name }))
  }

  /** Pastes the conversion brief into a running agent. */
  function sendConvert(terminalId: string): void {
    const p = projects.find((r) => r.name.toLowerCase() === problemsOpen)
    if (!p) return render()
    const name = agentName(running?.find((a) => a.terminalId === terminalId)?.agent ?? null)
    convertSending = true
    importFor = null
    render()
    request('projects.convert', { name: p.name, terminalId })
      .then(
        () => say(`Sent to ${name}`, false),
        (error: unknown) => say(error instanceof Error ? error.message : `Could not send to ${name}.`, true)
      )
      .finally(() => {
        convertSending = false
        render()
      })
  }

  /** Imports a todo.txt into the project's folder; the status reloads without it. */
  function importTodoTxt(name: string, file: string): void {
    if (importFile) return
    importFor = name.toLowerCase()
    importFile = file
    render()
    request('projects.importTodoTxt', { name, file })
      .then(
        (result) => {
          const n = fieldsOf(result).written
          const written = typeof n === 'number' ? n : 0
          showError(null)
          say(`Imported ${written} to-do${written === 1 ? '' : 's'}`, false)
        },
        (error: unknown) => {
          importFor = null
          showError(error instanceof Error ? error.message : `Could not import ${file}.`)
        }
      )
      .finally(() => {
        importFile = null
        render()
      })
  }

  /** Copy brief: the same brief Send to agent pastes. */
  function copyConvert(): void {
    const p = projects.find((r) => r.name.toLowerCase() === problemsOpen)
    const problems = p ? (statuses[p.name.toLowerCase()]?.problems ?? []) : []
    if (!p || !isConnected(p) || problems.length === 0) return
    const brief = convertBrief({ repo: p.repo ?? 'No linked repo', folder: p.folder, project: p.name, files: problems })
    void copyText(brief).then((ok) => flashCopied('convert', ok))
  }

  /** Once per Manage projects opening, for the Repository menus. */
  function loadRepos(): void {
    repos = null
    request('workspaces.list').then(
      (result) => {
        repos = parseRepos(result)
        render()
      },
      () => {
        repos = []
        render()
      }
    )
  }

  /** Optimistic: shows the change (a rename moves its to-dos and the focus on it), then sends it. */
  function changeProject(name: string, patch: { rename?: string; color?: TagColor; repo?: string | null; logo?: string | null }): void {
    const p = projects.find((r) => r.name === name)
    if (!p) return
    const next: Project = { ...p, name: patch.rename ?? p.name, color: patch.color ?? p.color, repo: patch.repo === undefined ? p.repo : patch.repo }
    if (patch.logo === null) delete next.logo
    else if (patch.logo) next.logo = patch.logo
    projects = projects.map((r) => (r === p ? next : r))
    if (patch.rename) {
      todos = renameTodos(todos, p.name, patch.rename)
      if (ui.scope.toLowerCase() === `project:${p.name.toLowerCase()}`) saveUi({ scope: `project:${patch.rename}` })
    }
    render()
    run(request('projects.update', { name, ...patch }))
  }

  /** Lets the person choose a picture and keeps a 64 px copy of it, never the file. */
  function chooseLogo(name: string): void {
    const input = document.createElement('input')
    input.type = 'file'
    input.accept = 'image/png,image/jpeg,image/webp,image/gif,image/svg+xml'
    input.addEventListener('change', () => {
      const file = input.files?.[0]
      if (!file) return
      logoFrom(file).then(
        (logo) => changeProject(name, { logo }),
        () => showError('That picture could not be read. Use a PNG, JPEG, WebP or SVG.')
      )
    })
    input.click()
  }

  /** Enter keeps the field open on a taken name; leaving it gives the rename up. */
  function commitRename(field: HTMLInputElement, keepOnError: boolean): void {
    const p = projects.find((r) => r.name === field.dataset.tag)
    const name = cleanProjectName(field.value)
    const checked = p && name ? checkProjectName(projects, name, p) : null
    if (typeof checked === 'string') {
      showError(`${checked[0].toUpperCase()}${checked.slice(1)}.`)
      if (keepOnError) return
    }
    renaming = null
    if (p && checked && typeof checked === 'object' && checked.name !== p.name) changeProject(p.name, { rename: checked.name })
    else render()
    if (keepOnError) focusTrigger(projectMenu(typeof checked === 'object' && checked ? checked.name : (p?.name ?? '')))
  }

  /** Adds a project with `color`; null (and why, in the error bar) when the name is empty or taken. */
  function createProject(typed: string, color: TagColor): string | null {
    const name = cleanProjectName(typed)
    if (!name) return null
    const checked = checkProjectName(projects, name)
    if (typeof checked === 'string') {
      showError(`${checked[0].toUpperCase()}${checked.slice(1)}.`)
      return null
    }
    projects = [...projects, { name: checked.name, color, repo: null, folder: null, createdAt: Date.now() }]
    run(request('projects.add', { name: checked.name, color }))
    return checked.name
  }

  /** Creates the project with the colour its mark shows; a taken name keeps the field open. */
  function commitNew(field: HTMLInputElement): void {
    if (!adding || !createProject(field.value, adding)) return
    adding = null
    render()
    detailsView.querySelector<HTMLElement>('.proj-add')?.focus()
  }

  function deleteProject(name: string): void {
    const p = projects.find((r) => r.name === name)
    confirmingProject = null
    if (!p) return render()
    const removed = removeProject(todos, projects, p)
    todos = removed.todos
    projects = removed.projects
    if (ui.scope.toLowerCase() === `project:${p.name.toLowerCase()}`) saveUi({ scope: 'all' })
    render()
    run(request('projects.remove', { name }))
  }

  /** A pick in a project's ⋯ menu; Repository and Folder turn the same menu into their lists. */
  function pickProject(name: string, value: string): void {
    const p = projects.find((r) => projectMenu(r.name) === name)
    if (!p) return render()
    const key = p.name.toLowerCase()
    if (value === 'rename') {
      prefixing = null
      renaming = key
      render()
      const field = detailsView.querySelector<HTMLInputElement>('#p-rename')
      field?.focus()
      field?.select()
    } else if (value === 'prefix') {
      delete prefixErrors[key]
      renaming = null
      prefixing = key
      render()
      const field = detailsView.querySelector<HTMLInputElement>('#p-prefix')
      field?.focus()
      field?.select()
    } else if (value === 'color') {
      projectPalette = projectPalette === key ? null : key
      render()
      detailsView.querySelector<HTMLElement>('.proj-list .swatch.is-on')?.focus()
    } else if (value === 'logo') {
      render()
      focusTrigger(name)
      chooseLogo(p.name)
    } else if (value === 'logo-remove') {
      changeProject(p.name, { logo: null })
      focusTrigger(name)
    } else if (value === 'delete') {
      confirmingProject = key
      render()
      detailsView.querySelector<HTMLElement>('.proj-row.is-confirm .text-btn')?.focus()
    } else if (value === 'repo') {
      repoMenu = true
      const { items, current } = menuOf(name)
      menu = { name, active: items.findIndex((i) => i.value === current) }
      if (repos === null) loadRepos()
      render()
      focusTrigger(name)
    } else if (value.startsWith('repo:')) {
      const repo = value.slice('repo:'.length) || null
      const owner = repo ? repoOwner(projects, repo, p) : undefined
      if (owner) {
        showError(`${repo} is already linked to ${owner.name}.`)
        render()
      } else changeProject(p.name, { repo })
      focusTrigger(name)
    } else if (value === 'folder') {
      openPage('connect', p.name)
    } else if (value === 'disconnect') {
      disconnect(p)
      focusTrigger(name)
    }
  }

  const SPIN_MS = 700
  /** Reads the connected folders; the icon turns until they are in, ending on a whole turn. */
  function refresh(): void {
    if (refreshing) return
    refreshing = true
    const began = performance.now()
    render()
    let unread = ''
    const issues = sources.length
      ? request('issues.sync', {}, { timeoutMs: 180_000 }).then((summary) => {
          const errors = fieldsOf(summary).errors
          const first = Array.isArray(errors) ? fieldsOf(errors[0]) : {}
          if (typeof first.error === 'string') unread = `Issues of ${String(first.repo)} not read: ${first.error}`
        })
      : Promise.resolve()
    const files = !projects.some(isConnected) ? Promise.resolve() : request('todos.refresh').then((summary) => {
      const errors = fieldsOf(summary).errors
      if (Array.isArray(errors) && errors.length) {
        const connected = projects.filter(isConnected)
        const where = connected.length === 1 ? ` in ${connected[0].folder}` : ''
        unread = `${errors.length} file${errors.length === 1 ? '' : 's'}${where} need${errors.length === 1 ? 's' : ''} converting: see Projects`
      }
    })
    const settled = Promise.all([issues, files]).finally(
      () => new Promise<void>((resolve) => setTimeout(resolve, SPIN_MS - ((performance.now() - began) % SPIN_MS)))
    )
    run(
      settled.finally(() => {
        refreshing = false
        render()
      }),
      () => unread && showError(unread)
    )
  }

  /** `calm`: a word of help, not a failure. */
  function showError(message: string | null, calm = false): void {
    errorBar.textContent = message ?? ''
    errorBar.classList.toggle('is-calm', calm)
    errorBar.hidden = message === null
  }

  /** On refusal, shows the error and reloads; storage echoes wait for the last write. */
  function run(request: Promise<unknown>, then?: () => void): void {
    pending++
    request
      .then(
        () => {
          showError(null)
          // Its change may not have been told yet; a reload for another one must not bring the old list back.
          stored.stale(STORAGE_KEY)
          then?.()
        },
        (error: unknown) => {
          showError(error instanceof Error ? error.message : 'The change could not be saved.')
          stored.stale()
          staleWhilePending = true
        }
      )
      .finally(() => {
        pending--
        if (pending === 0 && staleWhilePending) {
          staleWhilePending = false
          reloadTodos()
        }
      })
  }

  /** Optimistic: shows the change, then sends it. */
  function update(id: string, patch: Record<string, string | null | string[]>): void {
    const parsed = parsePatch(patch)
    if (typeof parsed === 'string') {
      showError(parsed)
      return
    }
    const next = updateTodo(todos, id, parsed, Date.now())
    if (next) {
      todos = next.todos
      render()
    }
    run(request('todos.update', { id, ...patch }))
  }

  const BEAT_MS = 600
  const FOLD_MS = 200
  const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)')

  /** The shown row or card of a to-do. */
  function itemOf(id: string): HTMLElement | null {
    for (const el of document.querySelectorAll<HTMLElement>(`[data-drag-id="${CSS.escape(id)}"]`)) {
      if (el.offsetParent) return el
    }
    return null
  }

  function release(id: string): void {
    clearTimeout(leaveTimers.get(id))
    leaveTimers.delete(id)
    leaving.delete(id)
  }

  /** Ticking done shows the tick where the to-do is for a beat, then it leaves (`leave`); ticking again in the beat restores its status. Unticking is immediate. */
  function toggle(todo: Todo, box: HTMLElement): void {
    const focused = document.activeElement === box
    const status = leaving.get(todo.id) ?? landing(columns, toggledStatus(todo))
    release(todo.id)
    if (status === 'done') {
      leaving.set(todo.id, todo.status)
      leaveTimers.set(
        todo.id,
        setTimeout(() => leave(todo.id), BEAT_MS)
      )
    }
    update(todo.id, { status })
    const icon = itemOf(todo.id)?.querySelector<HTMLElement>('.status-icon')
    if (status !== 'done' && !reducedMotion.matches) {
      icon?.firstElementChild?.animate([{ transform: 'scale(0.6)', opacity: 0.3 }, { transform: 'none', opacity: 1 }], { duration: 180, easing: 'cubic-bezier(0.2, 0.8, 0.2, 1)' })
    }
    if (focused) icon?.focus()
  }

  /** Folds an element to nothing; `gap` is the flex gap it leaves behind. */
  function fold(el: HTMLElement, gap: number): Animation {
    const s = getComputedStyle(el)
    el.style.overflow = 'hidden'
    return el.animate(
      [
        { height: s.height, minHeight: '0px', paddingTop: s.paddingTop, paddingBottom: s.paddingBottom, borderTopWidth: s.borderTopWidth, borderBottomWidth: s.borderBottomWidth, marginTop: '0px' },
        { height: '0px', minHeight: '0px', paddingTop: '0px', paddingBottom: '0px', borderTopWidth: '0px', borderBottomWidth: '0px', marginTop: `${-gap}px`, opacity: 0 }
      ],
      { duration: FOLD_MS, easing: 'cubic-bezier(0.2, 0.8, 0.2, 1)', fill: 'forwards' }
    )
  }

  /** After the beat the row or card folds away (its group too when it was the last), so what is below slides up; then it is drawn where done to-dos go, if this view shows them. */
  function leave(id: string): void {
    leaveTimers.delete(id)
    const item = itemOf(id)
    const zone = item?.parentElement
    const hadFocus = Boolean(item?.contains(document.activeElement))
    // Focus moves on to the next status icon in the view, else the one before.
    const icons = [...document.querySelectorAll<HTMLElement>('.status-icon')].filter((b) => b.offsetParent)
    const at = icons.findIndex((b) => b.dataset.id === id)
    const nextId = at < 0 ? undefined : (icons[at + 1] ?? icons[at - 1])?.dataset.id
    const finish = (): void => {
      if (!leaving.delete(id)) return
      render()
      const back = itemOf(id)
      if (back && !reducedMotion.matches) back.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 160, easing: 'ease-out' })
      if (hadFocus && nextId) itemOf(nextId)?.querySelector<HTMLElement>('.status-icon')?.focus()
    }
    if (!item || !zone) return finish()
    if (reducedMotion.matches) {
      item.animate([{ opacity: 0 }], { duration: 120, fill: 'forwards' }).finished.then(finish, finish)
      return
    }
    const header = zone.childElementCount === 1 ? zone.previousElementSibling : null
    const folds =
      header instanceof HTMLElement && header.matches('.group')
        ? [fold(header, 0), fold(zone, 0)]
        : [fold(item, Number.parseFloat(getComputedStyle(zone).rowGap) || 0)]
    Promise.all(folds.map((a) => a.finished)).then(finish, finish)
  }

  /** The focus the stored filters were for, until this view knows its own. */
  let keptFor: string | null = null
  let keptFilters = ''
  const FILTERS_KEY = `filters.${mode}`
  function keepFilters(): void {
    // A following view does not know its focus until the workspace is looked up.
    if (keptFor !== null || (ui.follow && !followed)) return
    const now: Filters = { scope: scopeNow(), priority, size, crew, given }
    const text = JSON.stringify(now)
    if (text === keptFilters) return
    keptFilters = text
    void storage.set(FILTERS_KEY, now)
  }

  function sendAnswer(): void {
    const todo = selected()
    const text = todo ? (answers.get(todo.id) ?? '').trim() : ''
    if (!todo || !text || sendingAnswer) return
    sendingAnswer = todo.id
    render()
    run(
      request('agents.answer', { id: todo.id, text }, { timeoutMs: 60_000 })
        .then(() => {
          answers.delete(todo.id)
          if (selectedId === todo.id) element<HTMLTextAreaElement>('#d-answer-text', detailsView).value = ''
        })
        .finally(() => {
          sendingAnswer = null
          render()
        })
        .then(() => reloadAll())
    )
  }

  function saveUi(next: Partial<Ui>): void {
    ui = { ...ui, ...next }
    render()
    void storage.set(UI_KEY, ui)
  }

  /** What the views show, as stored; a change reads only what changed. */
  const stored = kept((key) => (key === STORAGE_KEY ? readChunked(storage, key) : storage.get(key)))

  /** The to-dos, the project records, their folder status and skipped edits, which change together. */
  async function loadTodos(): Promise<void> {
    const [list, records, status, skipped, refs, who, from, cols, flown, ran] = await Promise.all([
      stored.get(STORAGE_KEY),
      stored.get(PROJECTS_KEY),
      stored.get(FOLDER_STATUS_KEY),
      stored.get(CONFLICTS_KEY),
      stored.get(REFS_KEY),
      stored.get(PEOPLE_KEY),
      stored.get(SOURCES_KEY),
      stored.get(COLUMNS_KEY),
      stored.get(PILOT_KEY),
      stored.get(RUNS_KEY)
    ])
    pilot = parsePilot(flown)
    reports = parseRuns(ran)
    setAgents(pilot, reports)
    if (Object.values(reports).some((r) => r.bot)) loadFaces()
    const next = parseSources(from)
    const held = await Promise.all(next.map(async (s) => [s.id, parseItems(await stored.get(itemsKey(s.id)))] as const))
    sources = next
    issueItems = Object.fromEntries(held)
    people = parsePeople(who)
    columns = parseColumns(cols)
    setColumns(columns)
    if (ui.filter === 'backlog' && !isShown(columns, 'backlog')) ui = { ...ui, filter: 'active' }
    // The picker shows each repository as last read.
    if (repoView.repos) repoView = { ...repoView, repos: repoView.repos.map((r) => ({ ...r, source: sources.find((s) => s.provider === r.provider && s.host === r.host && s.path === r.path) ?? null })) }
    todos = parseTodos(list)
    projects = parseProjects(records)
    statuses = parseFolderStatuses(status)
    conflicts = parseConflicts(skipped)
    refState = parseRefState(refs)
    todoFile = null
    render()
  }

  /** One reload at a time: a save's burst of storage changes queues just one more, and none rejects uncaught. */
  const reloadTodos = coalesceReload(loadTodos)
  /** Reads everything again, where no change may have been told. */
  const reloadAll = (): void => {
    stored.stale()
    reloadTodos()
  }

  async function loadColors(): Promise<void> {
    colors = parseTagColors(await storage.get(TAG_COLORS_KEY))
    render()
  }

  function openSearch(open: boolean): void {
    searching = open
    if (!open) {
      query = ''
      searchInput.value = ''
    }
    render()
    if (open) searchInput.focus()
  }

  const viewKey = (entry: Entry): string => (entry.kind === 'details' ? `details:${entry.id}` : entry.kind)

  /** Shows the current view of `next`; `direction` animates the change. */
  function navigate(next: History, direction?: Direction): void {
    const from = viewKey(current(history))
    history = next
    const to = viewKey(current(next))
    const id = currentId(next)
    if (to !== from) {
      if (editing) saveEditor()
      selectedId = id
      menu = null
      running = null
      sendNote = null
      copied = null
      paletteTag = null
      editing = null
      confirmingClear = false
      confirmingDeleteAll = false
      repoMenu = false
      if (to !== 'connect') connectPage = null
      else if (!connectPage) connectPage = freshConnect(null)
      shownFile = null
      problemsOpen = null
      renaming = null
      prefixing = null
      projectPalette = null
      confirmingProject = null
      adding = null
      if (id) {
        loadWorkspaces()
        loadComments()
      }
      if (to === 'projects' || to === 'connect') loadRepos()
      if (to === 'issues' || to === 'setup') lookForRepos()
      if (to === 'share' || to === 'phone' || to === 'settings') loadShare()
      if (to === 'phone' || to === 'settings') void loadPhone().catch(() => undefined)
      issueAsk = null
    }
    // The closing drawer and scrim are hidden by `render`; copies of them slide away.
    const closing = from !== 'list' && to === 'list'
    const ghosts = mode === 'board' && direction && closing ? [detailsView, scrim].flatMap((el) => (el ? [ghost(el)] : [])) : []
    render()
    if (direction && to !== from) travel(direction, from === 'list', ghosts)
  }

  /** An inert copy of a shown element, just after it. */
  function ghost(el: HTMLElement): HTMLElement {
    const copy = el.cloneNode(true)
    if (!(copy instanceof HTMLElement)) return el
    copy.inert = true
    copy.removeAttribute('id')
    copy.setAttribute('aria-hidden', 'true')
    copy.style.animation = 'none'
    // Typed values are not part of a copy.
    const fields = el.querySelectorAll<HTMLInputElement | HTMLTextAreaElement>('input, textarea')
    copy.querySelectorAll<HTMLInputElement | HTMLTextAreaElement>('input, textarea').forEach((field, i) => {
      field.value = fields[i]?.value ?? ''
    })
    el.after(copy)
    copy.scrollTop = el.scrollTop
    return copy
  }

  /** Panel, and the board's drawer between its views: the new view comes in from the side it lies on. Board: the drawer slides in, or its `ghosts` slide out. Reduced motion only fades. */
  function travel(direction: Direction, opened: boolean, ghosts: HTMLElement[]): void {
    const reduce = reducedMotion.matches
    const easing = 'cubic-bezier(0.2, 0.8, 0.2, 1)'
    const shift = (px: number): string => (reduce ? 'none' : `translateX(${px}px)`)
    if (mode === 'panel' || (!opened && ghosts.length === 0)) {
      const view = detailsView.hidden ? listView : detailsView
      view?.animate([{ opacity: 0, transform: shift(direction === 'back' ? -28 : 28) }, { opacity: 1, transform: 'none' }], { duration: reduce ? 150 : 280, easing })
      return
    }
    const timing: KeyframeAnimationOptions = { duration: reduce ? 150 : 250, easing, fill: 'forwards' }
    for (const copy of ghosts) {
      const out = copy.animate([{ opacity: 1, transform: 'none' }, { opacity: 0, transform: copy.classList.contains('drawer') ? shift(28) : 'none' }], timing)
      out.finished.then(() => copy.remove(), () => copy.remove())
    }
    if (!opened) return
    detailsView.animate([{ opacity: 0, transform: shift(28) }, { opacity: 1, transform: 'none' }], { ...timing, fill: 'none' })
    scrim?.animate([{ opacity: 0 }, { opacity: 1 }], { ...timing, fill: 'none' })
  }

  function openDetails(id: string): void {
    navigate(push(history, { kind: 'details', id }), 'forward')
  }

  /** A back when the list is the view before. */
  function closeDetails(): void {
    navigate(previous(history)?.kind === 'list' ? back(history) : push(history, LIST), 'back')
  }

  /** `arg`: the project Connect opens for, or the Guide section to show. */
  function openPage(kind: Page, arg?: string): void {
    if (kind === 'connect') connectPage = freshConnect(arg ?? null)
    if (kind === 'guide') guideSection = arg ?? null
    navigate(push(history, { kind }), 'forward')
  }

  /** A page opened from Settings goes back there, Connect from Projects too; any other page closes. */
  function leavePage(): void {
    const before = previous(history)?.kind
    if ((page() !== 'settings' && before === 'settings') || (page() === 'connect' && before === 'projects')) go('back')
    else closeDetails()
  }

  function go(direction: Direction): void {
    navigate(direction === 'back' ? back(history) : forward(history), direction)
  }

  function saveEditor(): void {
    clearTimeout(saveTimer)
    const field = editing
    const todo = selected()
    if (!field || !todo) return
    const area = element(`#d-${field}`, detailsView).querySelector('textarea')
    if (area && area.value !== todo[field]) update(todo.id, { [field]: area.value })
  }

  function closeEditor(): void {
    saveEditor()
    editing = null
    caretLine = null
    render()
  }

  function saveTitle(area: HTMLTextAreaElement): void {
    const todo = selected()
    if (!todo) return
    const title = area.value.replace(/\s+/g, ' ').trim()
    if (!title) area.value = todo.title
    else if (title !== todo.title) update(todo.id, { title })
  }

  /** Non-links stay in the field and show in the error bar. */
  function addLinks(todo: Todo, field: HTMLInputElement): void {
    const { urls, bad } = linksFrom(field.value)
    if (bad) {
      showError(`Not a link: ${bad}. Paste a URL, or write owner/repo#123.`)
      return
    }
    field.value = ''
    const added = urls.filter((url) => !todo.links.includes(url))
    if (added.length) update(todo.id, { links: [...todo.links, ...added] })
  }

  function saveProject(field: HTMLInputElement): void {
    const todo = selected()
    if (!todo) return
    const name = field.value.replace(/\s+/g, ' ').trim()
    if (name !== (todo.project ?? '')) update(todo.id, { project: name || null })
    field.value = selected()?.project ?? ''
  }

  /** Repainting the header drops focus, so it goes back to the trigger. */
  function focusTrigger(name: string): void {
    document.querySelector<HTMLElement>(`.menu[data-menu="${CSS.escape(name)}"] > .menu-button`)?.focus()
  }

  function toggleMenu(name: string): void {
    if (menu?.name === name) {
      menu = null
    } else {
      repoMenu = false
      const { items, current } = menuOf(name)
      menu = { name, active: items.findIndex((i) => i.value === current) }
      if (name === 'link-session') loadRecent()
      if (name.startsWith('give:') || name === HAND_MENU) {
        loadBots()
        loadCaptainBots()
      }
      if (name === 'send-session' || name === CONVERT_MENU || name === CONNECT_AGENT) loadRunning()
    }
    render()
    focusTrigger(name)
  }

  const typingWho = (): ReturnType<typeof typingAt> => typingAt(addInput.value, addInput.selectionStart ?? addInput.value.length)

  /** Puts the name picked in place of the one being typed. */
  function pickWho(value: string): void {
    const at = typingWho()
    const label = value.startsWith('new:') ? value.slice('new:'.length) : whoItems('', people, todos).find((i) => i.value === value)?.label
    const word = atWord(label ?? '')
    if (at && atKey(word)) {
      picked.set(atKey(word), value)
      const rest = addInput.value.slice(at.from + 1 + at.typed.length)
      addInput.setRangeText(`@${word}${rest.startsWith(' ') ? '' : ' '}`, at.from, at.from + 1 + at.typed.length, 'end')
      if (rest.startsWith(' ')) addInput.setSelectionRange((addInput.selectionStart ?? 0) + 1, (addInput.selectionStart ?? 0) + 1)
    }
    render()
  }

  /** Who an `@name` stands for: the one picked, else a person, an agent or a bot of that name. */
  function whoAt(key: string): string | null {
    const chosen = picked.get(key)
    if (chosen) return chosen
    const person = personAt(everyone(people, todos), people, key)
    return person ? `person:${person}` : (giveItems().find((i) => i.value !== 'get-bots' && atKey(i.label) === key)?.value ?? null)
  }

  function pickMenu(name: string, value: string): void {
    menu = null
    if (name === 'who') return pickWho(value)
    if (name.startsWith('proj:')) return pickProject(name, value)
    if (name === CONVERT_MENU) return sendConvert(value)
    if (name === CONNECT_PROJECT || name === CONNECT_REPO || name === CONNECT_FOLDER || name === CONNECT_AGENT) return pickConnect(name, value)
    if (name === 'scope' && value === MANAGE_PROJECTS) return openPage('projects')
    if (name.startsWith('give:') || name === HAND_MENU) {
      const id = name === HAND_MENU ? (selected()?.id ?? '') : name.slice('give:'.length)
      if (value === 'get-bots') void orca.shell?.openExternal(CAPTAIN_BOTS_URL)
      else if (value.startsWith('bot:')) run(request('bots.give', { id, bot: value.slice('bot:'.length) }).then(() => reloadAll()))
      else run(request('agents.give', { id, agent: value.slice('agent:'.length) }).then(() => reloadAll()))
      return render()
    }
    if (name === 'person') {
      const field = detailsView.querySelector<HTMLInputElement>('#d-person-add')
      if (field) {
        field.value = ''
        field.blur()
      }
      const todo = selected()
      if (todo) givePeople(todo, [...(todo.assignees ?? []), value.slice(value.indexOf(':') + 1)])
      return render()
    }
    if (name === 'parent') {
      const field = detailsView.querySelector<HTMLInputElement>('#d-parent-find')
      if (field) {
        field.value = ''
        field.blur()
      }
      const todo = selected()
      if (todo) setParent(todo.id, value)
      return render()
    }
    if (name === 'project') {
      const field = projectInput()
      if (field) {
        field.value = value
        saveProject(field)
        field.blur()
      }
    } else if (name === 'scope' && (value === FOLLOW_WORKSPACE ? !ui.follow : ui.follow || value !== ui.scope)) {
      confirmingClear = false
      confirmingDeleteAll = false
      // A new focus starts unfiltered.
      priority = 'any'
      size = 'any'
      crew = 'any'
      more = {}
      keptFor = null
      saveUi(pickScope(value))
      loadFollow()
      loadOffers()
    } else if (name === 'size') {
      size = value === 'none' || isSize(value) ? value : 'any'
    } else if (name === 'given') {
      // Nobody is you until you have a name.
      if ((value === 'me' || value === 'others') && !people.me && people.logins.length === 0) {
        openPage('settings')
        detailsView.querySelector<HTMLInputElement>('#i-me')?.focus()
        return
      }
      given = value
    } else if (name === 'crew') {
      crew = value
    } else if (name === 'priority') {
      priority = parsePriority(value)
    } else if (name === 'pilot-runner') {
      askAgents({ runner: value })
    } else if (name === 'pilot-agent') {
      askAgents({ agent: value })
    } else if (name === 'pilot-max') {
      askAgents({ max: Number(value) })
    } else if (name === 'agent') {
      saveUi({ agent: parseUi({ agent: value }).agent })
    } else if (name === 'workspace' && value !== startWorkspace()) {
      startIn = value
      recent = null
    } else if (name === 'link-session') {
      const todo = selected()
      if (todo) run(request('todos.linkSession', { id: todo.id, sessionId: value }))
    } else if (name === 'send-session') {
      const todo = selected()
      if (todo) send(todo, value)
    }
    render()
    if (name !== 'project') focusTrigger(name)
  }

  /** Arrows move the highlight, Enter picks, Escape closes; true when the key was used. */
  function menuKey(event: KeyboardEvent): boolean {
    const m = menu
    if (!m || event.isComposing) return false
    const { items } = menuOf(m.name)
    const last = items.length - 1
    // Home and End stay with the text in the project field.
    const inField = fieldMenu(m.name)
    let active = m.active
    if (event.key === 'ArrowDown') active = active >= last ? 0 : active + 1
    else if (event.key === 'ArrowUp') active = active <= 0 ? last : active - 1
    else if (event.key === 'Home' && !inField) active = 0
    else if (event.key === 'End' && !inField) active = last
    else if (event.key === 'Enter' && items[active]) {
      event.preventDefault()
      pickMenu(m.name, items[active].value)
      return true
    } else if (event.key === 'Escape') {
      event.preventDefault()
      event.stopPropagation()
      menu = null
      render()
      if (!inField) focusTrigger(m.name)
      return true
    } else return false
    event.preventDefault()
    menu = { name: m.name, active }
    render()
    document.querySelector('.menu-list:not(.is-closing) .menu-item.is-active')?.scrollIntoView({ block: 'nearest' })
    return true
  }

  // Pressing an item must not take focus from the field or the trigger.
  document.addEventListener('mousedown', (event) => {
    if (event.target instanceof Element && event.target.closest('.menu-list')) event.preventDefault()
  })
  // Focus leaving a header menu closes it.
  document.addEventListener('focusin', (event) => {
    if (!menu || fieldMenu(menu.name)) return
    if (event.target instanceof Element && event.target.closest('.menu')) return
    menu = null
    render()
  })

  document.addEventListener('click', (event) => {
    // A click outside an open header menu closes it.
    const inMenu = event.target instanceof Element && event.target.closest('.menu, .menu-list')
    if (menu && !fieldMenu(menu.name) && !inMenu) {
      menu = null
      render()
    }
    const target = event.target instanceof Element ? event.target.closest<HTMLElement>('[data-action]') : null
    if (!target) return
    const todo = findTodo(target.dataset.id)
    const current = selected()
    const value = target.dataset.value
    switch (target.dataset.action) {
      case 'toggle':
        if (todo) toggle(todo, target)
        break
      case 'parent-detach':
        if (current) setParent(current.id, null)
        break
      case 'promote-item': {
        const field = target.dataset.field
        const index = Number(target.dataset.index)
        if (!current || !isTextField(field) || !Number.isInteger(index)) break
        const { markdown, text } = removeChecklistItem(current[field], index)
        if (!text.trim()) break
        update(current.id, { [field]: markdown })
        run(request('todos.add', { text, parent: current.id }))
        break
      }
      case 'set-theme':
        saveUi({ appearance: value === 'light' ? 'light' : 'auto' })
        break
      case 'set-subs':
        saveUi({ subs: value === 'parent' ? 'parent' : 'status' })
        break
      case 'cycle':
        if (todo) update(todo.id, { priority: cyclePriority(todo.priority) })
        break
      case 'open':
        if (todo) openDetails(todo.id)
        break
      case 'close':
        closeDetails()
        break
      case 'set-status':
        if (current && isStatus(value)) update(current.id, { status: value })
        break
      case 'set-priority':
        if (current) update(current.id, { priority: value === 'high' || value === 'med' || value === 'low' ? value : null })
        break
      case 'set-size':
        if (current) update(current.id, { size: value || null })
        break
      case 'edit-field': {
        const field = target.dataset.field
        // Selecting text is not a click to edit.
        if (!current || !isTextField(field) || editing === field || window.getSelection()?.toString()) break
        if (editing) closeEditor()
        const line = event.target instanceof Element ? event.target.closest<HTMLElement>('[data-line]')?.dataset.line : undefined
        editing = field
        caretLine = line === undefined ? null : Number(line)
        render()
        break
      }
      case 'check-item': {
        const field = target.dataset.field
        const index = Number(target.dataset.index)
        if (current && isTextField(field) && Number.isInteger(index)) {
          update(current.id, { [field]: toggleChecklistItem(current[field], index) })
        }
        break
      }
      case 'link':
        event.preventDefault()
        if (target.dataset.href) void orca.shell?.openExternal(target.dataset.href)
        break
      case 'tag-palette':
        paletteTag = paletteTag === target.dataset.tag ? null : (target.dataset.tag ?? null)
        render()
        break
      case 'tag-color': {
        const tag = target.dataset.tag
        paletteTag = null
        if (tag && isTagColor(value)) {
          colors = { ...colors, [tag]: value }
          run(request('tags.setColor', { tag, color: value }))
        }
        render()
        break
      }
      case 'tag-remove': {
        const tag = target.dataset.tag
        if (paletteTag === tag) paletteTag = null
        if (current && tag) update(current.id, { tags: current.tags.filter((t) => t !== tag) })
        break
      }
      case 'link-remove': {
        const href = target.dataset.href
        if (current && href) update(current.id, { links: current.links.filter((l) => l !== href) })
        break
      }
      case 'delete':
        if (todo) {
          todos = todos.filter((t) => t.id !== todo.id)
          render()
          run(request('todos.remove', { id: todo.id }))
        }
        break
      case 'filter':
        saveUi({ filter: parseUi({ filter: value }).filter })
        break
      case 'clear':
        confirmingDeleteAll = false
        confirmingClear = true
        render()
        break
      case 'clear-cancel':
        confirmingClear = false
        render()
        break
      case 'clear-confirm': {
        // Only the ones in view.
        const ids = scoped().filter((t) => t.status === 'done').map((t) => t.id)
        confirmingClear = false
        todos = todos.filter((t) => !ids.includes(t.id))
        render()
        run(request('todos.clearDone', { ids }))
        break
      }
      case 'delete-none':
        confirmingClear = false
        confirmingDeleteAll = true
        render()
        break
      case 'delete-none-cancel':
        confirmingDeleteAll = false
        render()
        break
      case 'delete-none-confirm': {
        const gone = new Set(todos.filter((t) => !t.project).map((t) => t.id))
        confirmingDeleteAll = false
        todos = todos
          .filter((t) => !gone.has(t.id))
          .map((t) => (t.parentId && gone.has(t.parentId) ? { ...t, parentId: null } : t))
        render()
        run(request('todos.removeAll', { scope: 'none' }))
        break
      }
      case 'search':
        openSearch(!searching)
        break
      case 'clear-priority':
        priority = 'any'
        size = 'any'
        render()
        break
      case 'more':
        if (isStatus(value)) {
          more = { ...more, [value]: (more[value] ?? PAGE) + PAGE }
          render()
        }
        break
      case 'menu':
        if (value) toggleMenu(value)
        break
      case 'menu-pick':
        if (target.dataset.menu && value !== undefined) pickMenu(target.dataset.menu, value)
        break
      case 'session-open': {
        const key = target.dataset.key
        if (todo && key) run(request('sessions.open', { id: todo.id, key }))
        break
      }
      case 'session-unlink': {
        const key = target.dataset.key
        if (!todo || !key) break
        const next = unlinkSession(todos, todo.id, key, Date.now())
        if (next) {
          todos = next.todos
          render()
        }
        run(request('todos.unlinkSession', { id: todo.id, key }))
        break
      }
      case 'session-start': {
        const place = workspaceList?.workspaces.find((w) => workspaceValue(w) === startWorkspace())
        if (!todo || !place || startingId) break
        startingId = todo.id
        render()
        const started = request('todos.start', { id: todo.id, workspaceId: place.id, agent: ui.agent, ...(place.computer ? { computer: place.computer } : {}) })
        run(
          started.finally(() => {
            startingId = null
            render()
          })
        )
        break
      }
      case 'layout': {
        const next: Layout = value === 'board' ? 'board' : 'list'
        saveUi(mode === 'panel' ? { layout: next } : { tabLayout: next })
        break
      }
      case 'expand':
        run(request('board.open'))
        break
      case 'issues':
        openPage('issues')
        break
      case 'setup':
        setupStep = 0
        openPage('setup')
        break
      case 'setup-step':
        setupStep = Math.min(SETUP_STEPS.length - 1, Math.max(0, Number(value) || 0))
        render()
        break
      case 'setup-back':
        setupStep = Math.max(0, setupStep - 1)
        render()
        break
      case 'setup-next':
        setupStep = Math.min(SETUP_STEPS.length - 1, setupStep + 1)
        render()
        break
      case 'setup-done':
        endSetup()
        break
      case 'set-look':
        saveUi({ look: parseUi({ look: value }).look })
        break
      case 'set-icons':
        saveUi({ icons: ICONS.find((i) => i.value === value)?.value ?? 'outline' })
        break
      case 'set-agent':
        saveUi({ agent: parseUi({ agent: value }).agent })
        break
      case 'share':
        openPage('share')
        break
      case 'phone':
        openPage('phone')
        break
      case 'phone-start':
        askPhone('phone.start')
        break
      case 'phone-renew':
        askPhone('phone.renew')
        break
      case 'phone-stop':
        askPhone('phone.stop')
        break
      case 'phone-copy':
        if (phoneView.url) {
          void copyText(phoneView.url).then((ok) => {
            phoneView = { ...phoneView, copied: ok }
            render()
          })
        }
        break
      case 'copy-card': {
        const todo = todos.find((t) => t.id === target.dataset.id)
        if (!todo) break
        void copyText(cardText(todo)).then((ok) => {
          if (!ok) return showError('Could not copy it.')
          target.classList.add('is-copied')
          setTimeout(() => target.classList.remove('is-copied'), 1400)
        })
        break
      }
      case 'share-start':
        if (value) askShare('share.start', { folder: value })
        break
      case 'share-start-path':
        shareTyped()
        break
      case 'share-stop':
        askShare('share.stop')
        break
      case 'share-now':
        askShare('share.now')
        break
      case 'take-ask':
      case 'take-keep':
        setAsking(target.dataset.action === 'take-ask' && todo ? todo.id : null)
        render()
        break
      case 'run-open':
        if (todo) {
          let note: unknown
          run(request('agents.open', { id: todo.id }).then((answer) => (note = fieldsOf(answer).note)), () => showError(typeof note === 'string' ? note : null, true))
        }
        break
      case 'answer':
        if (!todo) break
        openDetails(todo.id)
        detailsView.querySelector<HTMLTextAreaElement>('#d-answer-text')?.focus()
        break
      case 'answer-pick':
        if (current && value && sendingAnswer !== current.id) {
          answers.set(current.id, value)
          const field = element<HTMLTextAreaElement>('#d-answer-text', detailsView)
          field.value = value
          render()
          autosize(field)
          field.focus()
        }
        break
      case 'answer-send':
        sendAnswer()
        break
      case 'captain-bots':
        run(request('captainBots.open'))
        break
      case 'agents-give':
      case 'agents-take':
        if (!todo) break
        setAsking(null)
        render()
        run(request(target.dataset.action === 'agents-give' ? 'agents.give' : 'agents.take', { id: todo.id }).then(() => reloadAll()))
        break
      case 'bots-give':
        if (todo && value) run(request('bots.give', { id: todo.id, bot: value }).then(() => reloadAll()))
        break
      case 'agents-notify':
        run(request('agents.set', { notify: value === 'on' }).then(() => loadComputers()))
        break
      case 'agents-follow':
        askAgents({ follow: value === 'on' })
        break
      case 'follow-add':
        if (todo) run(request('agents.followUp', { id: todo.id, ...(value ? { index: Number(value) } : {}) }).then(() => reloadAll()))
        break
      case 'report-post': {
        // It goes into the comment field, to read and change; only the button under it sends it.
        const said = todo ? reports[todo.id]?.report : null
        if (!todo || !said || issueAsk?.busy) break
        const before = (drafts.get(todo.id) ?? '').trim()
        drafts.set(todo.id, before && !before.includes(said) ? `${before}\n\n${said}` : before || said)
        issueAsk = { id: todo.id, what: 'comment', busy: false }
        render()
        const reply = element<HTMLTextAreaElement>('#d-reply-text', detailsView)
        reply.value = drafts.get(todo.id) ?? ''
        autosize(reply)
        element('#d-reply-actions', detailsView).scrollIntoView({ block: 'center' })
        break
      }
      case 'agents-pause':
        askAgents({ paused: value === 'on' })
        break
      case 'agents-retry':
        if (todo) run(request('agents.retry', { id: todo.id }).then(() => reloadAll()))
        break
      case 'set-column':
        if (isStatus(value)) saveColumns({ ...columns, hidden: isShown(columns, value) ? [...columns.hidden, value] : columns.hidden.filter((s) => s !== value) })
        break
      case 'here-show':
        if (value) pickMenu('scope', `project:${value}`)
        render()
        break
      case 'here-link':
        linkHere()
        break
      case 'issues-look':
        lookForRepos()
        render()
        break
      case 'issues-connect':
        if (value) connectRepo(target.dataset.path ?? value, repoView.repos?.some((r) => r.repo === value && r.path === target.dataset.path) ? { repo: value } : { url: value })
        break
      case 'issues-connect-url':
        connectTyped()
        break
      case 'issues-disconnect':
        if (value) run(request('issues.disconnect', { id: value }), () => (reloadAll(), lookForRepos()))
        break
      case 'copy-command':
        if (value) {
          void copyText(value).then((ok) => {
            repoView = { ...repoView, copied: ok ? value : null }
            render()
          })
        }
        break
      case 'person-remove':
        if (current && value) givePeople(current, (current.assignees ?? []).filter((a) => a !== value))
        break
      case 'issue-ask':
        if (current && !issueAsk?.busy && (value === 'close' || value === 'reopen' || value === 'assign' || value === 'comment' || value === 'create')) {
          issueAsk = { id: current.id, what: value, source: target.dataset.id, busy: false }
          render()
        }
        break
      case 'issue-cancel':
        issueAsk = null
        render()
        break
      case 'issue-close':
        if (current) sendIssue(current, 'close')
        break
      case 'issue-assign':
        if (current) sendIssue(current, 'assign')
        break
      case 'issue-reopen':
        if (current) sendIssue(current, 'reopen')
        break
      case 'issue-create':
        if (current && value) sendIssue(current, 'create', { source: value })
        break
      case 'issue-comment': {
        const text = current ? drafts.get(current.id) : undefined
        if (current && text?.trim()) sendIssue(current, 'comment', { text })
        break
      }
      case 'refresh':
        refresh()
        break
      case 'guide':
        openPage('guide')
        break
      case 'settings':
        settingsTab = 'general'
        openPage('settings')
        break
      case 'settings-tab':
        if (!isSettingsTab(value)) break
        menu = null
        settingsTab = value
        if (page() === 'settings') render()
        else openPage('settings')
        for (const el of mode === 'board' ? [detailsView] : [document.scrollingElement, document.getElementById('top')]) el?.scrollTo(0, 0)
        break
      case 'info':
        openPage('info')
        break
      case 'open-projects':
        openPage('projects')
        break
      case 'connect':
        openPage('connect', target.dataset.tag)
        break
      case 'guide-files':
        openPage('guide', 'files')
        break
      case 'connect-path':
        if (connectPage) {
          const { p } = connectPicks()
          const path = connectPage.path === null ? (p?.repo ? '' : p?.folder ?? '') : null
          connectPage = { ...connectPage, path }
          sendNote = null
          render()
          detailsView.querySelector<HTMLInputElement>('#c-path')?.focus()
        }
        break
      case 'connect-go':
        connectGo()
        break
      case 'connect-retry':
        folderScan = null
        render()
        break
      case 'connect-done':
        closeDetails()
        break
      case 'file-open':
        if (todo) run(request('todos.openFile', { id: todo.id }))
        break
      case 'problems-show':
        problemsShown = !problemsShown
        render()
        break
      case 'problem-open':
        if (target.dataset.tag && value) run(request('files.open', { project: target.dataset.tag, file: value }))
        break
      case 'conflict-mine':
      case 'conflict-file':
        if (!todo) break
        // Gone at once; the storage echo brings the to-do as resolved.
        delete conflicts[todo.id]
        render()
        run(request('todos.resolveConflict', { id: todo.id, use: target.dataset.action === 'conflict-mine' ? 'mine' : 'file' }))
        break
      case 'file-move':
        if (todo) moveToFile(todo)
        break
      case 'offers-connect':
        connectOffers()
        break
      case 'offers-dismiss':
        dismissOffers()
        break
      case 'page-back':
        go('back')
        break
      case 'set-notes':
        setSetting(NOTES_SETTING, !notesEnabled)
        break
      case 'check-update':
        checkUpdate()
        break
      case 'get-update':
        void openUpdatePage(CATALOG_URL)
        break
      case 'release-notes':
        void openUpdatePage(RELEASES_URL)
        break
      case 'project-reconnect':
        openPage('connect', target.dataset.tag)
        break
      case 'project-problems': {
        const key = target.dataset.tag?.toLowerCase() ?? null
        problemsOpen = problemsOpen === key ? null : key
        render()
        break
      }
      case 'project-import':
        if (target.dataset.tag && target.dataset.value) importTodoTxt(target.dataset.tag, target.dataset.value)
        break
      case 'make-list':
        if (target.dataset.tag && target.dataset.value) run(request('projects.makeList', { name: target.dataset.tag, file: target.dataset.value }))
        break
      case 'copy-convert':
        copyConvert()
        break
      case 'project-new':
        adding = randomProjectColor()
        render()
        detailsView.querySelector<HTMLInputElement>('#p-new')?.focus()
        break
      case 'project-color': {
        const name = target.dataset.tag
        projectPalette = null
        if (name && isTagColor(value)) changeProject(name, { color: value })
        else render()
        if (name) focusTrigger(projectMenu(name))
        break
      }
      case 'project-delete':
        if (target.dataset.tag) deleteProject(target.dataset.tag)
        break
      case 'project-delete-cancel':
        confirmingProject = null
        render()
        break
      case 'copy-ref':
        if (current?.ref) void copyText(current.ref).then((ok) => flashCopied('ref', ok))
        break
      case 'copy-brief':
        void copyText(AGENT_BRIEF).then((ok) => flashCopied('brief', ok))
        break
      case 'copy-handoff':
        if (current) {
          void fileFor(current)
            .then((file) => copyText(handoffText(current, file?.path ?? null, todos)))
            .then((ok) => flashCopied('handoff', ok))
        }
        break
    }
  })

  addInput.addEventListener('input', () => {
    const at = typingWho()
    if (!at) {
      if (menu?.name !== 'who') return
      menu = null
      return render()
    }
    loadBots()
    menu = { name: 'who', active: -1 }
    // Enter takes the first match; someone new only when chosen, as an `@word` can be part of a title.
    const first = menuOf('who').items[0]
    if (first && !first.value.startsWith('new:')) menu.active = 0
    render()
  })
  addInput.addEventListener('blur', () => {
    if (menu?.name !== 'who') return
    menu = null
    render()
  })
  addInput.addEventListener('keydown', (event) => {
    if (menu?.name === 'who') {
      if (event.key === 'Tab' && !event.shiftKey && menuOf('who').items[menu.active]) {
        event.preventDefault()
        return pickMenu('who', menuOf('who').items[menu.active].value)
      }
      if (menuKey(event)) return
      // The cursor may leave the name.
      if (['ArrowLeft', 'ArrowRight', 'Home', 'End'].includes(event.key)) {
        menu = null
        render()
      }
    }
    if (event.key === 'Escape') addInput.value = ''
    if (event.key !== 'Enter' || event.isComposing) return
    if (!addInput.value.trim()) return
    let worker: string | null = null
    const assignees: string[] = []
    const { text } = pullNames(addInput.value, (key) => {
      const who = whoAt(key)
      const at = who?.indexOf(':') ?? -1
      if (!who || at < 0) return null
      if (who.startsWith('person:') || who.startsWith('new:')) assignees.push(who.slice(at + 1))
      // One at a time does the work; the name of a second one stays in the title.
      else if (worker && worker !== who) return null
      else worker = who
      return who
    })
    if (!text) return
    picked.clear()
    menu = null
    addInput.value = ''
    // A focused project applies unless the text has its own `+project`.
    const scope = scopeNow()
    const project = scope.startsWith('project:') ? scope.slice('project:'.length) : null
    // The Backlog tab adds to the backlog.
    const status = layoutNow() === 'list' && ui.filter === 'backlog' ? 'backlog' : 'ready'
    // It lands at the end, so the column opens to show it.
    more = { ...more, [status]: Infinity }
    run(
      request('todos.add', { text, project, status, ...(assignees.length ? { assignees: cleanPeople(assignees) } : {}) }).then(async (made) => {
        const id = fieldsOf(made).id
        if (!worker || typeof id !== 'string') return
        const who = worker.slice(worker.indexOf(':') + 1)
        await request(worker.startsWith('bot:') ? 'bots.give' : 'agents.give', worker.startsWith('bot:') ? { id, bot: who } : { id, agent: who })
        reloadAll()
      })
    )
  })

  searchInput.addEventListener('input', () => {
    query = searchInput.value
    render()
  })
  searchInput.addEventListener('keydown', (event) => {
    if (event.key === 'Escape') openSearch(false)
  })

  detailsView.addEventListener('change', (event) => {
    if (event.target instanceof HTMLInputElement && event.target.id === 'd-project') saveProject(event.target)
    if (event.target instanceof HTMLInputElement && event.target.id === 's-folder') saveDefaultFolder(event.target)
    if (event.target instanceof HTMLInputElement && event.target.id === 'i-me') saveMe(event.target)
    if (event.target instanceof HTMLInputElement && isStatus(event.target.dataset.status) && event.target.classList.contains('col-name')) {
      saveColumns({ ...columns, names: { ...columns.names, [event.target.dataset.status]: event.target.value } })
    }
    if (event.target instanceof HTMLInputElement && event.target.classList.contains('proj-prefix-input')) savePrefix(event.target)
  })
  detailsView.addEventListener('focusin', (event) => {
    if (event.target instanceof HTMLInputElement && FIELD_MENU[event.target.id]) {
      menu = { name: FIELD_MENU[event.target.id], active: -1 }
      render()
    }
  })

  detailsView.addEventListener('keydown', (event) => {
    const field = event.target
    // Enter saves a prefix, through its change on blur.
    if (field instanceof HTMLInputElement && field.classList.contains('proj-prefix-input')) {
      if (event.key === 'Enter' && !event.isComposing) {
        event.preventDefault()
        field.blur()
      } else if (event.key === 'Escape') {
        event.preventDefault()
        event.stopPropagation()
        const name = field.dataset.tag
        prefixing = null
        render()
        if (name) focusTrigger(projectMenu(name))
      }
      return
    }
    if (field instanceof HTMLInputElement && field.id === 'c-path') {
      if (event.key === 'Enter' && !event.isComposing) connectGo()
      return
    }
    if (field instanceof HTMLInputElement && (field.id === 'i-me' || field.id === 'i-url')) {
      if (event.key !== 'Enter' || event.isComposing) return
      if (field.id === 'i-url') return connectTyped()
      field.blur()
      if (page() === 'setup') {
        setupStep = 1
        render()
      }
      return
    }
    if (field instanceof HTMLInputElement && field.id === 'i-share') {
      if (event.key === 'Enter' && !event.isComposing) shareTyped()
      return
    }
    // Enter saves the Default folder or a column's name, through its change on blur.
    if (field instanceof HTMLInputElement && (field.id === 's-folder' || field.classList.contains('col-name'))) {
      if (event.key === 'Enter' && !event.isComposing) field.blur()
      return
    }
    if (field instanceof HTMLInputElement && (field.id === 'c-new' || field.id === 'c-folder')) {
      if (event.isComposing) return
      if (event.key === 'Enter') {
        event.preventDefault()
        if (field.id === 'c-new') commitConnectProject(field)
        else commitConnectFolder(field)
      } else if (event.key === 'Escape' && connectPage) {
        event.preventDefault()
        event.stopPropagation()
        connectPage = { ...connectPage, naming: false, otherField: false }
        render()
        focusTrigger(field.id === 'c-new' ? CONNECT_PROJECT : CONNECT_FOLDER)
      }
      return
    }
    if (field instanceof HTMLInputElement && (field.id === 'p-rename' || field.id === 'p-new')) {
      if (event.isComposing) return
      if (event.key === 'Enter') {
        event.preventDefault()
        if (field.id === 'p-rename') commitRename(field, true)
        else commitNew(field)
      } else if (event.key === 'Escape') {
        event.preventDefault()
        event.stopPropagation()
        const name = field.dataset.tag
        renaming = null
        adding = null
        render()
        if (name) focusTrigger(projectMenu(name))
        else detailsView.querySelector<HTMLElement>('.proj-add')?.focus()
      }
      return
    }
    const todo = selected()
    if (!todo) return
    if (field instanceof HTMLInputElement && field.id === 'd-parent-find') {
      if (menu?.name === 'parent' && menuKey(event)) return
      if (event.key === 'ArrowDown') {
        event.preventDefault()
        menu = { name: 'parent', active: 0 }
        render()
      } else if (event.key === 'Escape') {
        field.value = ''
        field.blur()
      }
      return
    }
    if (field instanceof HTMLInputElement && field.id === 'd-sub-add') {
      if (event.key === 'Escape') {
        field.value = ''
        field.blur()
      } else if (event.key === 'Enter' && !event.isComposing && field.value.trim()) {
        run(request('todos.add', { text: field.value, parent: todo.id }))
        field.value = ''
      }
      return
    }
    if (field instanceof HTMLInputElement && field.id === 'd-project') {
      if (menu?.name === 'project' && menuKey(event)) return
      if (event.key === 'ArrowDown') {
        event.preventDefault()
        menu = { name: 'project', active: 0 }
        render()
      } else if (event.key === 'Enter' && !event.isComposing) {
        // The change event saves what was typed.
        menu = null
        render()
      } else if (event.key === 'Escape') {
        field.value = todo.project ?? ''
        field.blur()
      }
      return
    }
    if (field instanceof HTMLTextAreaElement && field.id === 'd-title') {
      if (event.key === 'Enter' && !event.isComposing) {
        event.preventDefault()
        field.blur()
      }
      if (event.key === 'Escape') {
        event.stopPropagation()
        field.value = todo.title
        field.blur()
      }
      return
    }
    if (field instanceof HTMLTextAreaElement) {
      if (event.key === 'Escape' || (event.key === 'Enter' && (event.metaKey || event.ctrlKey))) {
        event.preventDefault()
        event.stopPropagation()
        closeEditor()
      } else if (event.key === 'Enter' && !event.shiftKey && !event.isComposing) {
        const before = field.value.slice(0, field.selectionStart)
        const line = before.slice(before.lastIndexOf('\n') + 1)
        const next = continueList(line)
        if (next === null) return
        event.preventDefault()
        if (next === '') {
          field.setRangeText('', field.selectionStart - line.length, field.selectionStart, 'end')
        } else {
          field.setRangeText(`\n${next}`, field.selectionStart, field.selectionEnd, 'end')
        }
        field.dispatchEvent(new Event('input', { bubbles: true }))
      }
      return
    }
    if (!(field instanceof HTMLInputElement) || (field.id !== 'd-tag-add' && field.id !== 'd-link-add' && field.id !== 'd-person-add')) return
    if (field.id === 'd-person-add' && menu?.name === 'person' && menuKey(event)) return
    if (field.id === 'd-person-add' && event.key === 'ArrowDown') {
      event.preventDefault()
      menu = { name: 'person', active: 0 }
      return render()
    }
    if (event.key === 'Escape') {
      field.value = ''
      field.blur()
    }
    if (event.key !== 'Enter' || event.isComposing) return
    if (field.id === 'd-link-add') {
      addLinks(todo, field)
      return
    }
    if (field.id === 'd-person-add') {
      const names = field.value.split(',').map(personTyped).filter(Boolean)
      field.value = ''
      if (names.length) givePeople(todo, [...(todo.assignees ?? []), ...names])
      return
    }
    const added = parseTagInput(field.value).filter((t) => !todo.tags.includes(t))
    field.value = ''
    if (added.length) update(todo.id, { tags: [...todo.tags, ...added] })
  })
  // Pasting links into the empty field adds them at once.
  detailsView.addEventListener('paste', (event) => {
    const field = event.target
    const todo = selected()
    const text = event.clipboardData?.getData('text/plain') ?? ''
    if (!todo || !(field instanceof HTMLInputElement) || field.id !== 'd-link-add' || field.value.trim()) return
    const { urls, bad } = linksFrom(text)
    if (bad || urls.length === 0) return
    event.preventDefault()
    field.value = text
    addLinks(todo, field)
  })
  detailsView.addEventListener('input', (event) => {
    const field = event.target
    if (field instanceof HTMLInputElement && field.id === 'c-path' && connectPage) {
      const changed = Boolean(connectPicks().folder?.trim()) !== Boolean(field.value.trim())
      connectPage.path = field.value
      if (changed || sendNote) {
        sendNote = null
        render()
      }
      return
    }
    if (field instanceof HTMLInputElement && FIELD_MENU[field.id]) {
      menu = { name: FIELD_MENU[field.id], active: -1 }
      // Enter takes the first person that fits; someone new as typed.
      if (menu.name === 'person' && field.value.trim() && menuOf('person').items[0]?.value.startsWith('person:')) menu.active = 0
      render()
      return
    }
    if (field instanceof HTMLInputElement && field.classList.contains('proj-prefix-input')) {
      const upper = field.value.toUpperCase()
      if (field.value !== upper) field.value = upper
      const key = (field.dataset.tag ?? '').toLowerCase()
      const stored = refState.prefixes[key]
      const next = field.parentElement?.querySelector('.proj-prefix-next')
      if (next) next.textContent = upper ? `Next: ${upper}-${upper === stored ? (refState.next[upper] ?? 1) : 1}` : ''
      return
    }
    if (!(field instanceof HTMLTextAreaElement)) return
    autosize(field)
    if (field.id === 'd-answer-text') {
      if (selectedId) answers.set(selectedId, field.value)
      autosize(field)
      render()
      return
    }
    if (field.id === 'd-reply-text') {
      if (!selectedId) return
      drafts.set(selectedId, field.value)
      // What is posted is what was asked about.
      if (issueAsk?.what === 'comment' && !issueAsk.busy) issueAsk = null
      render()
      return
    }
    if (field.classList.contains('md-editor')) {
      clearTimeout(saveTimer)
      saveTimer = setTimeout(saveEditor, 600)
    }
  })
  detailsView.addEventListener('focusout', (event) => {
    const field = event.target
    // Leaving the app keeps a rename or a new name open.
    if (field instanceof HTMLInputElement && (field.id === 'c-new' || field.id === 'c-folder')) {
      if (!document.hasFocus() || !connectPage) return
      connectPage = { ...connectPage, naming: false, otherField: false }
      render()
      return
    }
    if (field instanceof HTMLInputElement && (field.id === 'p-rename' || field.id === 'p-new')) {
      if (!document.hasFocus()) return
      if (field.id === 'p-rename' && renaming) commitRename(field, false)
      else if (field.id === 'p-new' && adding && !field.value.trim()) {
        adding = null
        render()
      }
      return
    }
    if (field instanceof HTMLInputElement && field.classList.contains('proj-prefix-input')) {
      if (!document.hasFocus() || !prefixing) return
      const p = projects.find((r) => r.name === field.dataset.tag)
      if (field.value.trim().toUpperCase() === (p ? (refState.prefixes[p.name.toLowerCase()] ?? '') : '')) {
        prefixing = null
        render()
      }
      return
    }
    if (field instanceof HTMLInputElement && FIELD_MENU[field.id] && menu?.name === FIELD_MENU[field.id]) {
      menu = null
      render()
      return
    }
    if (!(field instanceof HTMLTextAreaElement)) return
    if (field.id === 'd-title') {
      saveTitle(field)
      return
    }
    if (!editing) return
    // Leaving the app keeps the editor open.
    if (document.hasFocus()) closeEditor()
    else saveEditor()
  })

  // Back and forward per pane: the to-dos, and in the panel the notes below them (see panes.ts).
  type Nav = { canGo: (direction: Direction) => boolean; go: (direction: Direction) => void }
  const todosNav: Nav = { canGo: (direction) => (direction === 'back' ? canBack(history) : canForward(history)), go }
  const navFor = (pane: Pane): Nav => (pane === 'notes' && notes ? notes : todosNav)
  /** The pane an element is in; null for the page itself. */
  const paneOf = (target: EventTarget | null): Pane | null =>
    !(target instanceof Element) || target === document.body || target === document.documentElement ? null : notes?.pane.contains(target) ? 'notes' : 'todos'
  let lastPane: Pane = 'todos'
  for (const type of ['pointerdown', 'focusin'] as const) {
    document.addEventListener(type, (event) => (lastPane = paneOf(event.target) ?? lastPane), true)
  }

  document.addEventListener('keydown', (event) => {
    if (menu && !fieldMenu(menu.name) && menuKey(event)) return
    const typing = isTyping(event.target)
    if (event.key === '/' && !typing && (mode === 'board' || !selectedId)) {
      event.preventDefault()
      openSearch(true)
    }
    // Esc: an open note goes back when the notes have focus; else open to-do details close.
    const keyPane = navPane('key', { pointer: null, focus: paneOf(document.activeElement), last: lastPane })
    if (event.key === 'Escape' && !typing && !(keyPane === 'notes' && notes?.close())) {
      if (projectPalette || confirmingProject) {
        projectPalette = null
        confirmingProject = null
        render()
      } else if (page()) leavePage()
      else if (selectedId) closeDetails()
    }
    if (event.key === 'Enter' && !typing && event.target instanceof HTMLElement && event.target.matches('.card')) {
      const id = event.target.dataset.id
      if (id) openDetails(id)
    }
    // Cmd+[ and Cmd+] (Ctrl elsewhere), as in the browser.
    const command = isMac ? event.metaKey && !event.ctrlKey : event.ctrlKey && !event.metaKey
    if (!command || event.altKey || event.shiftKey || typing) return
    const direction = event.key === '[' || event.code === 'BracketLeft' ? 'back' : event.key === ']' || event.code === 'BracketRight' ? 'forward' : null
    if (!direction) return
    event.preventDefault()
    navFor(keyPane).go(direction)
  })

  // Mouse back and forward buttons.
  document.addEventListener('mouseup', (event) => {
    if (event.button !== 3 && event.button !== 4) return
    event.preventDefault()
    const pane = navPane('button', { pointer: paneOf(event.target), focus: paneOf(document.activeElement), last: lastPane })
    navFor(pane).go(event.button === 3 ? 'back' : 'forward')
  })

  // Two-finger horizontal swipes: the hint follows the fingers, and the gesture is decided once they lift (see swipe.ts).
  const swipeHint = document.createElement('div')
  swipeHint.className = 'swipe'
  swipeHint.setAttribute('aria-hidden', 'true')
  swipeHint.innerHTML = '<span class="swipe-dot"><svg viewBox="0 0 16 16"><path d="M10 3.5 5.5 8l4.5 4.5"/></svg></span>'
  document.body.append(swipeHint)
  let swipe = startSwipe()
  /** The pane a swipe drives, fixed when it starts. */
  let swipeNav: Nav = todosNav
  let swipeTimer: ReturnType<typeof setTimeout> | undefined
  let snapTimer: ReturnType<typeof setTimeout> | undefined

  function hideSwipeHint(): void {
    clearTimeout(snapTimer)
    swipeHint.classList.remove('is-tracking', 'is-armed', 'is-snap')
    swipeHint.style.setProperty('--p', '0')
  }

  /** The fingers lifted: an armed swipe goes, anything else eases out. */
  function endSwipe(): void {
    const direction = swipeArmed(swipe)
    if (!direction || !swipeNav.canGo(direction)) return hideSwipeHint()
    swipeHint.classList.remove('is-tracking', 'is-armed')
    swipeHint.classList.add('is-snap')
    snapTimer = setTimeout(hideSwipeHint, 180)
    swipeNav.go(direction)
  }

  document.addEventListener(
    'wheel',
    (event) => {
      clearTimeout(swipeTimer)
      // Fingers at rest send nothing, so a pause this long ends the gesture; a lift with momentum ends it sooner.
      swipeTimer = setTimeout(() => {
        if (swipe.phase === 'track') endSwipe()
        swipe = startSwipe()
      }, SWIPE_IDLE_MS)
      if (swipe.phase === 'ignore' || swipe.phase === 'lifted') return
      if (event.ctrlKey || isTyping(document.activeElement)) {
        if (swipe.phase === 'track') hideSwipeHint()
        swipe = { ...swipe, phase: 'ignore' }
        return
      }
      // A new gesture drives the pane under the pointer; its hint sits at that pane's middle.
      if (swipe.phase === 'open' && swipe.x === 0 && swipe.y === 0) {
        const pane = navPane('swipe', { pointer: paneOf(event.target), focus: paneOf(document.activeElement), last: lastPane })
        swipeNav = navFor(pane)
        const box = (pane === 'notes' ? notes?.pane : document.getElementById('top'))?.getBoundingClientRect()
        swipeHint.style.top = box ? `${box.top + box.height / 2}px` : ''
      }
      const unit = event.deltaMode === WheelEvent.DOM_DELTA_LINE ? 16 : event.deltaMode === WheelEvent.DOM_DELTA_PAGE ? innerWidth : 1
      swipe = swipeWheel(swipe, event.deltaX * unit, event.deltaY * unit, (sign) => scrollsAlong(event.target, sign))
      if (swipe.phase === 'lifted') return endSwipe()
      if (swipe.phase !== 'track') return
      const direction = swipeDirection(swipe)
      const able = swipeNav.canGo(direction)
      clearTimeout(snapTimer)
      swipeHint.classList.remove('is-snap')
      swipeHint.dataset.side = direction
      swipeHint.classList.add('is-tracking')
      swipeHint.classList.toggle('is-off', !able)
      swipeHint.classList.toggle('is-armed', able && swipeArmed(swipe) !== null)
      swipeHint.style.setProperty('--p', String(swipeProgress(swipe)))
    },
    { passive: true }
  )

  // Drag and drop.
  let dragId: string | null = null

  /** Hovering a to-do's body this long while dragging makes the drop nest under it. */
  const NEST_MS = 300
  let nestHover: string | null = null
  let nestId: string | null = null
  let nestTimer: ReturnType<typeof setTimeout> | undefined

  function clearDropMarks(): void {
    for (const el of document.querySelectorAll('.drop-before, .drop-end, .is-over')) el.classList.remove('drop-before', 'drop-end', 'is-over')
  }

  function clearNest(): void {
    clearTimeout(nestTimer)
    nestHover = null
    nestId = null
    for (const el of document.querySelectorAll('.is-nest-target')) el.classList.remove('is-nest-target')
  }

  /** Optimistic like `update`; the worker checks the rules. */
  function setParent(id: string, parent: string | null): void {
    todos = todos.map((t) => (t.id === id ? { ...t, parentId: parent, updatedAt: Date.now() } : t))
    render()
    run(request('todos.update', { id, parent }))
  }

  /** The item a drop at `y` lands before; null for the end. */
  function dropTarget(zone: HTMLElement, y: number): HTMLElement | null {
    for (const item of zone.querySelectorAll<HTMLElement>('[data-drag-id]')) {
      if (item.dataset.dragId === dragId) continue
      const box = item.getBoundingClientRect()
      if (y < box.top + box.height / 2) return item
    }
    return null
  }

  /** Where a drop lands. On the board that is the column nearest to the pointer, over its whole height: its title, its cards and the space under them. */
  function zoneOf(event: DragEvent): HTMLElement | null {
    const target = event.target instanceof Element ? event.target : null
    const near = target?.closest<HTMLElement>('[data-drop-status]')
    if (near) return near
    if (board.hidden || !target || target.closest('.notes, .details') || event.clientY < board.getBoundingClientRect().top) return null
    const away = (el: HTMLElement): number => {
      const box = el.getBoundingClientRect()
      return Math.max(box.left - event.clientX, event.clientX - box.right, 0)
    }
    return [...board.querySelectorAll<HTMLElement>('[data-drop-status]')].sort((a, b) => away(a) - away(b))[0] ?? null
  }

  document.addEventListener('dragstart', (event) => {
    const item = event.target instanceof Element ? event.target.closest<HTMLElement>('[data-drag-id]') : null
    if (!item || !event.dataTransfer) return
    dragId = item.dataset.dragId ?? null
    event.dataTransfer.effectAllowed = 'move'
    event.dataTransfer.setData('text/plain', dragId ?? '')
    item.classList.add('is-dragging')
  })
  document.addEventListener('dragover', (event) => {
    // The middle half of another to-do, held for a beat, nests; its edges reorder as before. Between columns a drop only moves.
    const over = event.target instanceof Element ? event.target.closest<HTMLElement>('[data-drag-id]') : null
    const box = over?.getBoundingClientRect()
    const overId = over?.dataset.dragId ?? null
    const here = over?.closest('.column')
    const moves = here && !here.querySelector('.is-dragging')
    const body =
      dragId && overId && box && !moves && Math.abs(event.clientY - (box.top + box.height / 2)) < box.height / 4 && canNest(todos, dragId, overId) ? overId : null
    if (body !== nestHover) {
      clearNest()
      nestHover = body
      if (body && over) {
        nestTimer = setTimeout(() => {
          nestId = body
          clearDropMarks()
          over.classList.add('is-nest-target')
        }, NEST_MS)
      }
    }
    if (nestId && dragId) {
      event.preventDefault()
      return
    }
    const zone = zoneOf(event)
    if (!zone || !dragId) return
    event.preventDefault()
    clearDropMarks()
    zone.closest('.column')?.classList.add('is-over')
    const before = dropTarget(zone, event.clientY)
    const mark = before ?? zone.querySelector('.load-more')
    if (mark) mark.classList.add('drop-before')
    else zone.classList.add('drop-end')
  })
  document.addEventListener('drop', (event) => {
    if (nestId && dragId) {
      event.preventDefault()
      const child = dragId
      const parent = nestId
      clearNest()
      setParent(child, parent)
      return
    }
    const zone = zoneOf(event)
    const id = dragId
    const status: Status | undefined = isStatus(zone?.dataset.dropStatus) ? zone?.dataset.dropStatus : undefined
    if (!zone || !id || !status) return
    event.preventDefault()
    release(id)
    const beforeId = dropTarget(zone, event.clientY)?.dataset.dragId ?? zone.querySelector<HTMLElement>('.load-more')?.dataset.next ?? null
    clearDropMarks()
    const moved = moveTodo(todos, id, status, beforeId, Date.now())
    if (moved) {
      todos = moved.todos
      render()
    }
    run(request('todos.move', { id, status, beforeId }))
  })
  document.addEventListener('dragend', () => {
    dragId = null
    clearNest()
    clearDropMarks()
    for (const el of document.querySelectorAll('.is-dragging')) el.classList.remove('is-dragging')
  })

  // External changes wait for our in-flight writes (see `run`), so nothing flips back.
  orca.storage.onDidChange(({ key }) => {
    stored.stale(key)
    // Only the to-dos' index key; a part's write or delete is not watched.
    if (key === STORAGE_KEY || key === PROJECTS_KEY || key === FOLDER_STATUS_KEY || key === CONFLICTS_KEY || key === REFS_KEY || key === PEOPLE_KEY || key === SOURCES_KEY || key === COLUMNS_KEY || key === PILOT_KEY || key === RUNS_KEY || key.startsWith('issues.items.')) {
      if (pending > 0) staleWhilePending = true
      else reloadTodos()
    }
    // A project connected elsewhere is no longer offered.
    if (key === PROJECTS_KEY) loadOffers()
    if (key === TAG_COLORS_KEY) void loadColors()
    if (key === SHARE_STATE_KEY) {
      loadShare()
      followed = null
      loadFollow()
    }
    if (key === UI_KEY) void syncFollow()
  })
  orca.settings.onDidChange(({ key }) => {
    if (key === NOTES_SETTING) void readSettings()
  })
  // Switching workspaces moves a following list; terminals opened, closed or renamed in the same one do not.
  orca.on('workspace.changed', ({ context }) => {
    const key = workspaceKey(context)
    if (key === focusKey) return
    focusKey = key
    loadFollow()
  })

  /** Lists the workspaces once per focused workspace, for its repository. */
  function loadFollow(): void {
    const key = focusKey
    if (key === undefined || followed?.key === key) return
    request('workspaces.list')
      .catch(() => null)
      .then((result) => {
        if (key !== focusKey) return
        const before = keptFor ?? scopeNow()
        keptFor = null
        here = parseHere(result)
        followed = { key, row: here }
        // A new focus starts unfiltered.
        if (scopeNow() !== before) {
          priority = 'any'
          size = 'any'
          crew = 'any'
          more = {}
          confirmingClear = false
          confirmingDeleteAll = false
        }
        render()
      })
  }

  /** Follow workspace picked or left in the other view: this one goes along, with its fixed scope. */
  async function syncFollow(): Promise<void> {
    const stored = parseUi(await storage.get(UI_KEY))
    if (stored.follow === ui.follow) return
    ui = { ...ui, follow: stored.follow, scope: stored.scope }
    loadFollow()
    render()
  }

  async function start(): Promise<void> {
    ui = parseUi(await storage.get(UI_KEY))
    const left = parseFilters(await storage.get(FILTERS_KEY))
    if (left.scope && (ui.follow || left.scope === scopeNow())) {
      ;({ priority, size, crew, given } = left)
      keptFor = ui.follow ? left.scope : null
    }
    loadFollow()
    colors = parseTagColors(await storage.get(TAG_COLORS_KEY))
    notesEnabled = (await orca.settings.get(NOTES_SETTING)) !== false
    await loadTodos()
    lookNow()
    loadOffers()
    void loadDefaultFolder()
    void loadVersion()
    loadShare()
    // A fresh install opens the setup once; the worker decides and keeps the flag.
    if (mode === 'panel' && fieldsOf(await request('guide.firstRun').catch(() => null)).show === true) openPage('setup')
  }

  start().catch((error: unknown) => showError(error instanceof Error ? error.message : 'Could not load the to-dos.'))
}
