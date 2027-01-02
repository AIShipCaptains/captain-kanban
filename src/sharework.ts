// The worker's side of syncing between computers: this one's file, the others' files, and what they change here.
import type { JsonValue } from 'orca'
import type { OrcaWorkerApi } from 'orca/worker'
import { mkdir, readdir, stat } from 'node:fs/promises'
import { homedir, hostname, platform } from 'node:os'
import { parsePilot, parseRun, parseRuns, PILOT_KEY, RUNS_KEY } from './agentqueue'
import { COLUMNS_KEY, parseColumns } from './columns'
import { ownFaces } from './faces'
import { fileStamp, readText, writeAtomic } from './filesync'
import { itemsKey, parseItems, parseSources, remoteKey, SOURCES_KEY, type IssueItems, type IssueSource } from './issues'
import { parseTagColors, parseTodos, TAG_COLORS_KEY, type Todo } from './model'
import { LINKS_KEY, parseLinks, readLinks } from './linkbook'
import { NOTES_KEY, parseNotes, readNotes } from './notes'
import { absoluteFolder, isConnected, parseProjects, PROJECTS_KEY, type Faces, type Project } from './projects'
import { parseRefState, REFS_KEY, type RefState } from './refs'
import {
  collect,
  fileName,
  fileText,
  hashOf,
  isShareFile,
  newer,
  parseSeen,
  parseShare,
  parseShareFile,
  peerWorkspace,
  recordsOf,
  SEEN_KEY,
  seenToList,
  SHARE_FOLDER,
  SHARE_KEY,
  SHARE_STATE_KEY,
  stable,
  type Records,
  type Share,
  type SharedWorkspace,
  type ShareFile,
  type ShareState
} from './share'
import { readChunked, writeChunked } from './store'

const LOOK_MS = 3000
const SOON_MS = 400
const FACES_MS = 30_000

type Context = {
  orca: OrcaWorkerApi
  handle: OrcaWorkerApi['panels']['handle']
  serial: <T>(fn: () => Promise<T>) => Promise<T>
  load: () => Promise<Todo[]>
  /** Stores the to-dos and projects, as an edit made here. */
  save: (before: Todo[], after: Todo[], projects: Project[]) => Promise<Todo[]>
  loadProjects: () => Promise<Project[]>
  /** Writes pending folder files, before a folder changes. */
  flush: () => Promise<void>
  /** Lets go of a project's folder; its files stay. */
  forget: (key: string) => Promise<void>
  renameRecords: (from: string, to: string) => Promise<void>
  /** Repositories came in: read their issues soon. */
  wakeIssues: () => void
  /** This computer's workspaces, each time they are listed. */
  sawWorkspaces: (rows: readonly { path: string; hostId: string | null }[]) => void
  newId: () => string
}

const invalid = (message: string): Error => Object.assign(new Error(message), { code: 'invalid_params' })
const fields = (input: unknown): Record<string, unknown> =>
  typeof input === 'object' && input !== null && !Array.isArray(input) ? (input as Record<string, unknown>) : {}
const why = (error: unknown): string => (error instanceof Error ? error.message : String(error))
const asJson = (value: unknown): JsonValue => JSON.parse(JSON.stringify(value)) as JsonValue
const lower = (s: string): string => s.toLowerCase()

/** The to-do whose id both computers keep when each made its own for one issue: the older. */
const keeper = (a: Todo, b: Todo): Todo => (a.createdAt - b.createdAt || (a.id < b.id ? -1 : 1)) <= 0 ? a : b

/** This computer's id, kept after Stop so that starting again uses the same file, not a second one under the same name. */
const OWN_ID_KEY = 'share.own'

export function shareWork({ orca, handle, serial, load, save, loadProjects, flush, forget, renameRecords, wakeIssues, sawWorkspaces, newId }: Context) {
  const loadShare = async (): Promise<Share | null> => parseShare(await orca.storage.get(SHARE_KEY))
  const loadSources = async (): Promise<IssueSource[]> => parseSources(await orca.storage.get(SOURCES_KEY))
  const put = (key: string, value: unknown): Promise<void> => orca.storage.set(key, asJson(value))

  /** Everything shared, by key. Agent sessions, folders on disk and view choices are this computer's own. */
  const snapshot = async (): Promise<Map<string, JsonValue>> => {
    const out = new Map<string, JsonValue>()
    for (const { sessions: _, ...todo } of await load()) out.set(`todo:${todo.id}`, asJson(todo))
    for (const { folder: _, ...project } of await loadProjects()) out.set(`project:${lower(project.name)}`, asJson(project))
    for (const s of await loadSources()) {
      const { items, ignored } = parseItems(await orca.storage.get(itemsKey(s.id)))
      out.set(`source:${remoteKey(s)}`, asJson({ provider: s.provider, host: s.host, path: s.path, project: s.project, repo: s.repo, items, ignored }))
    }
    for (const [tag, color] of Object.entries(parseTagColors(await orca.storage.get(TAG_COLORS_KEY)))) out.set(`color:${tag}`, color)
    for (const note of await readNotes(orca.storage)) out.set(`note:${note.id}`, asJson(note))
    for (const link of await readLinks(orca.storage)) out.set(`link:${link.id}`, asJson(link))
    const refs = await orca.storage.get(REFS_KEY)
    if (refs) out.set('refs', asJson(parseRefState(refs)))
    const columns = await orca.storage.get(COLUMNS_KEY)
    if (columns) out.set('columns', asJson(parseColumns(columns)))
    const pilot = await orca.storage.get(PILOT_KEY)
    if (pilot) out.set('pilot', asJson(parsePilot(pilot)))
    for (const [id, run] of Object.entries(parseRuns(await orca.storage.get(RUNS_KEY)))) out.set(`run:${id}`, asJson(run))
    return out
  }

  /** Inside `serial`: brings `wins` in. Local-only parts of what they replace stay. */
  const apply = async (wins: Records): Promise<void> => {
    const of = (kind: string): [string, JsonValue][] => [...wins].flatMap(([key, rec]) => (key.startsWith(`${kind}:`) ? [[key.slice(kind.length + 1), rec.value] as [string, JsonValue]] : []))
    await flush()

    if (wins.has('columns')) await put(COLUMNS_KEY, parseColumns(wins.get('columns')!.value))
    if (wins.has('pilot')) await put(PILOT_KEY, parsePilot(wins.get('pilot')!.value))
    const runs = of('run')
    if (runs.length) {
      const next = parseRuns(await orca.storage.get(RUNS_KEY))
      for (const [id, value] of runs) {
        const run = value === null ? null : parseRun(value)
        if (run) next[id] = run
        else delete next[id]
      }
      await put(RUNS_KEY, next)
    }

    // Projects. One renamed elsewhere is gone under its old name and new under another, with the same birth.
    const projectsBefore = await loadProjects()
    let projects = [...projectsBefore]
    const goneProjects = new Set<string>()
    for (const [key, value] of of('project')) if (value === null) goneProjects.add(key)
    for (const [key, value] of of('project')) {
      const [next] = value === null ? [] : parseProjects([{ ...fields(value), folder: null }])
      if (!next || lower(next.name) !== key) continue
      const at = projects.findIndex((p) => lower(p.name) === key)
      const from = at < 0 && next.createdAt ? projects.findIndex((p) => goneProjects.has(lower(p.name)) && p.createdAt === next.createdAt) : -1
      const old = projects[at < 0 ? from : at]
      if (from >= 0) {
        await renameRecords(lower(old.name), key)
        goneProjects.delete(lower(old.name))
      }
      // A folder on this disk belongs to its repository here, whatever the other computer links.
      const made: Project = old?.folder ? { ...next, repo: old.repo, folder: old.folder } : next
      projects = old ? projects.map((p) => (p === old ? made : p)) : [...projects, made]
    }
    for (const p of projects) {
      // Deleted elsewhere: this disk's files stay, as when it is deleted here.
      if (goneProjects.has(lower(p.name)) && isConnected(p)) await forget(lower(p.name))
    }
    projects = projects.filter((p) => !goneProjects.has(lower(p.name)))

    // To-dos.
    const before = await load()
    const byId = new Map(before.map((t) => [t.id, t]))
    for (const [id, value] of of('todo')) {
      if (value === null) {
        byId.delete(id)
        continue
      }
      const [todo] = parseTodos([value])
      if (todo?.id === id) byId.set(id, { ...todo, sessions: byId.get(id)?.sessions ?? [] })
    }

    // Repositories, with what each to-do stands for.
    const sources = new Map((await loadSources()).map((s) => [remoteKey(s), s]))
    let sourcesChanged = false
    for (const [key, value] of of('source')) {
      const old = sources.get(key)
      if (value === null) {
        if (old) {
          sources.delete(key)
          await orca.storage.delete(itemsKey(old.id))
          sourcesChanged = true
        }
        continue
      }
      const [next] = parseSources([{ ...fields(value), id: old?.id ?? newId() }])
      if (!next || remoteKey(next) !== key) continue
      const theirs = parseItems(value)
      const items: IssueItems = { items: { ...theirs.items }, ignored: theirs.ignored }
      const mine = old ? parseItems(await orca.storage.get(itemsKey(old.id))).items : {}
      const theirIds = new Map(Object.entries(theirs.items).map(([id, item]) => [item.number, id]))
      for (const [id, item] of Object.entries(mine)) {
        const other = theirIds.get(item.number)
        if (other === undefined) {
          if (byId.has(id)) items.items[id] = item
          continue
        }
        const [a, b] = [byId.get(id), byId.get(other)]
        if (other === id || !a || !b) continue
        // Both computers had made a to-do for this issue.
        const kept = keeper(a, b)
        const dropped = kept === a ? b : a
        byId.delete(dropped.id)
        for (const t of byId.values()) if (t.parentId === dropped.id) byId.set(t.id, { ...t, parentId: kept.parentId === null && t.id !== kept.id ? kept.id : null })
        items.items[kept.id] = theirs.items[other]
        delete items.items[dropped.id]
      }
      sources.set(key, old ? { ...old, project: next.project, repo: next.repo } : { ...next, at: 0, error: null, open: 0, truncated: false })
      sourcesChanged ||= !old || old.project !== next.project || old.repo !== next.repo
      await put(itemsKey(next.id), items)
      if (!old) wakeIssues()
    }
    if (sourcesChanged) await put(SOURCES_KEY, [...sources.values()])

    // Addresses: numbers only go up, and a prefix used only here stays unless the other computer gave it away.
    if (wins.has('refs')) {
      const mine = parseRefState(await orca.storage.get(REFS_KEY))
      const theirs = parseRefState(wins.get('refs')!.value)
      const names = new Set(projects.map((p) => lower(p.name)))
      const taken = new Set([...Object.values(theirs.prefixes), ...Object.values(theirs.former ?? {}).flat(), ...(theirs.retired ?? [])])
      const next = { ...theirs.next }
      for (const [prefix, n] of Object.entries(mine.next)) next[prefix] = Math.max(next[prefix] ?? 1, n)
      const own = Object.fromEntries(Object.entries(mine.prefixes).filter(([key, prefix]) => names.has(key) && !(key in theirs.prefixes) && !taken.has(prefix)))
      const prefixes = { ...own, ...theirs.prefixes }
      const used = new Set(Object.values(prefixes))
      const former: Record<string, string[]> = {}
      for (const key of new Set([...Object.keys(mine.former ?? {}), ...Object.keys(theirs.former ?? {})])) {
        const list = [...new Set([...(theirs.former?.[key] ?? []), ...(mine.former?.[key] ?? [])])].filter((p) => !used.has(p)).sort()
        if (list.length && names.has(key)) former[key] = list
      }
      const retired = [...new Set([...(theirs.retired ?? []), ...(mine.retired ?? [])])].filter((p) => !used.has(p)).sort()
      const merged: RefState = { prefixes, next, ...(Object.keys(former).length ? { former } : {}), ...(retired.length ? { retired } : {}) }
      await put(REFS_KEY, merged)
    }

    const colors = of('color')
    if (colors.length) {
      const next = new Map(Object.entries(await orca.storage.get(TAG_COLORS_KEY).then(parseTagColors)) as [string, JsonValue][])
      for (const [tag, color] of colors) color === null ? next.delete(tag) : next.set(tag, color)
      await put(TAG_COLORS_KEY, parseTagColors(Object.fromEntries(next)))
    }

    const notes = of('note')
    if (notes.length) {
      const next = new Map((await readNotes(orca.storage)).map((n) => [n.id, n]))
      for (const [id, value] of notes) {
        const [note] = parseNotes([value])
        if (value === null) next.delete(id)
        else if (note?.id === id) next.set(id, note)
      }
      await writeChunked(orca.storage, NOTES_KEY, asJson([...next.values()].sort((a, b) => b.createdAt - a.createdAt)))
    }

    const links = of('link')
    if (links.length) {
      const next = new Map((await readLinks(orca.storage)).map((l) => [l.id, l]))
      for (const [id, value] of links) {
        const [link] = parseLinks([value])
        if (value === null) next.delete(id)
        else if (link?.id === id) next.set(id, link)
      }
      await writeChunked(orca.storage, LINKS_KEY, asJson([...next.values()].sort((a, b) => a.createdAt - b.createdAt)))
    }

    const kept = [...byId.values()].map((t) => (t.parentId && !byId.has(t.parentId) ? { ...t, parentId: null } : t))
    if (stable(kept) !== stable(before) || stable(projects) !== stable(projectsBefore) || wins.has('columns') || wins.has('refs')) await save(before, kept, projects)
  }

  /** The others' files as last read. */
  let peers: ShareFile[] = []
  /** Each file's stamp as last read; this computer's own as last written. */
  let stamps = new Map<string, string>()
  let written = ''
  /** The first pass reads and writes whatever the stamps say. */
  let fresh = true
  let dirty = true
  let rows: SharedWorkspace[] = []
  let faces: Faces = {}
  let facesAt = -FACES_MS

  const listWorkspaces = async (): Promise<SharedWorkspace[]> => {
    const list = await orca.host.call('workspace.list').catch(() => null)
    if (list) sawWorkspaces(list.workspaces)
    return list ? list.workspaces.map((w) => ({ id: w.id, name: w.name, branch: w.branch, project: w.project ?? null })) : rows
  }

  const report = async (error: string | null): Promise<void> => {
    const old = await orca.storage.get(SHARE_STATE_KEY)
    const next: ShareState = { at: Date.now(), error, peers: peers.map(({ id, name, at }) => ({ id, name, at })) }
    const was = fields(old)
    // Its time alone is not worth waking the panel for.
    if (old !== null && was.error === next.error && stable(was.peers) === stable(next.peers)) return
    await put(SHARE_STATE_KEY, next)
  }

  /** Inside `serial`: reads what changed in the folder, takes what is newer, writes this computer's file. */
  const pass = async (): Promise<void> => {
    const share = await loadShare()
    if (!share) return
    const own = fileName(share.id)
    const names = (await readdir(share.folder)).filter(isShareFile)
    const now = new Map<string, string>()
    for (const name of names) {
      const stamp = await fileStamp(`${share.folder}/${name}`)
      if (stamp) now.set(name, stamp.sig)
    }
    const others = [...now.keys()].filter((n) => n !== own)
    const changed = others.filter((n) => stamps.get(n) !== now.get(n))
    const left = [...stamps.keys()].some((n) => n !== own && !now.has(n))
    const list = await listWorkspaces()
    const pictures = Date.now() - facesAt < FACES_MS ? faces : await ownFaces()
    if (pictures !== faces) facesAt = Date.now()
    const moved = stable(list) !== stable(rows) || stable(pictures) !== stable(faces)
    rows = list
    faces = pictures
    if (!fresh && !dirty && !changed.length && !left && !moved && now.has(own)) return

    const read = new Map(peers.map((p) => [fileName(p.id), p]))
    for (const name of others) {
      if (read.has(name) && !changed.includes(name)) continue
      const file = parseShareFile((await readText(`${share.folder}/${name}`)) ?? '')
      // Still being copied in: the file before it stands, and the next look tries again.
      if (!file || fileName(file.id) !== name) {
        now.delete(name)
        continue
      }
      read.set(name, file)
    }
    peers = [...read].filter(([name]) => others.includes(name)).map(([, file]) => file)

    dirty = false
    const seenBefore = parseSeen(await readChunked(orca.storage, SEEN_KEY))
    let local = await snapshot()
    let seen = collect(local, seenBefore, Date.now())
    const wins = newer(peers, seen)
    if (wins.size) {
      await apply(wins)
      for (const [key, rec] of wins) seen.set(key, { at: rec.at, hash: hashOf(rec.value) })
      local = await snapshot()
      // What this computer keeps its own way (a project's folder and its repository) is not sent back as news.
      for (const key of wins.keys()) {
        if (key.startsWith('project:') && local.has(key)) seen.set(key, { at: seen.get(key)!.at, hash: hashOf(local.get(key)!) })
      }
      seen = collect(local, seen, Date.now())
    }
    if (!seenBefore || stable(seenToList(seen)) !== stable(seenToList(seenBefore))) await writeChunked(orca.storage, SEEN_KEY, seenToList(seen))
    const content = { id: share.id, name: share.name, workspaces: rows, faces, records: recordsOf(local, seen) }
    const text = fileText({ ...content, at: 0 })
    if (text !== written || !now.has(own)) {
      await writeAtomic(`${share.folder}/${own}`, fileText({ ...content, at: Date.now() }))
      written = text
    }
    // The records are in storage now; only who and where is asked again.
    stamps = now
    fresh = false
  }

  let timer: number | undefined
  let stopped = false
  let on = false
  let failed = ''
  const look = async (): Promise<void> => {
    timer = undefined
    try {
      await serial(async () => {
        const share = await loadShare()
        on = share !== null
        if (!share) return
        const wasDirty = dirty
        try {
          await pass()
          failed = ''
          await report(null)
        } catch (error) {
          dirty = wasDirty || dirty
          fresh = true
          throw error
        }
      })
    } catch (error) {
      const missing = (error as { code?: string } | null)?.code === 'ENOENT'
      const text = missing ? 'The shared folder is not on this computer now. Check that Dropbox, or whatever keeps it, is running.' : `Could not sync: ${why(error)}`
      if (text !== failed) orca.log(text)
      failed = text
      await report(text).catch(() => undefined)
    }
    if (on) plan(LOOK_MS)
  }
  const plan = (delay: number): void => {
    clearTimeout(timer)
    if (!stopped) timer = setTimeout(() => void look(), delay)
  }
  const shared = (key: string): boolean =>
    [TAG_COLORS_KEY, SOURCES_KEY, PROJECTS_KEY, REFS_KEY, COLUMNS_KEY, PILOT_KEY, RUNS_KEY, NOTES_KEY, LINKS_KEY, 'todos'].includes(key) || key.startsWith('issues.items.')
  orca.storage.onDidChange(({ key }) => {
    if (!shared(key)) return
    dirty = true
    if (on) plan(SOON_MS)
  })
  const reset = (): void => {
    peers = []
    stamps = new Map()
    written = ''
    fresh = true
    dirty = true
  }

  const isFolder = (path: string): Promise<boolean> =>
    stat(path).then(
      (s) => s.isDirectory(),
      () => false
    )
  /** The computers whose files a folder holds. */
  const inFolder = async (folder: string): Promise<string[]> => {
    const names = (await readdir(folder).catch(() => [] as string[])).filter(isShareFile)
    const files = await Promise.all(names.map(async (n) => parseShareFile((await readText(`${folder}/${n}`).catch(() => null)) ?? '')))
    return files.flatMap((f) => (f ? [f.name] : []))
  }
  /** Synced places found on this computer. */
  const places = async (): Promise<{ label: string; folder: string; computers: string[] }[]> => {
    const home = homedir()
    const cloud = `${home}/Library/CloudStorage`
    const found: [string, string][] = [
      ['Dropbox', `${home}/Dropbox`],
      ['Dropbox', `${cloud}/Dropbox`],
      ['iCloud Drive', `${home}/Library/Mobile Documents/com~apple~CloudDocs`],
      ['OneDrive', `${home}/OneDrive`]
    ]
    const out: { label: string; folder: string; computers: string[] }[] = []
    for (const [label, root] of found) {
      if (out.some((p) => p.label === label) || !(await isFolder(root))) continue
      const folder = `${root}/${SHARE_FOLDER}`
      out.push({ label, folder, computers: await inFolder(folder) })
    }
    return out
  }
  const computerName = (): string => hostname().replace(/\.(local|lan|home)$/i, '').replace(/-/g, ' ') || 'This computer'

  handle('bots.faces', async () => ({ faces: Object.assign({}, ...peers.map((p) => p.faces), await ownFaces()) as Faces }))
  handle('share.status', async () => {
    const share = await loadShare()
    return { share: share && { name: share.name, folder: share.folder }, state: await orca.storage.get(SHARE_STATE_KEY), places: share ? [] : await places(), name: share?.name ?? computerName() }
  })

  // `folder`: a full path in a synced place; it is made when only its last part is missing. Reads and writes at once.
  handle('share.start', async (input) => {
    const given = fields(input).folder
    const typed = typeof given === 'string' ? given.trim().replace(/^~(?=\/)/, homedir()) : ''
    const folder = absoluteFolder(typed, platform() === 'win32')
    if (typeof folder !== 'string') throw invalid(folder.error)
    if (!(await isFolder(folder))) {
      const parent = folder.replace(/[\\/][^\\/]+$/, '')
      if (!(await isFolder(parent))) throw invalid('Folder not found. Choose one inside Dropbox, iCloud Drive or another folder both computers have.')
      await mkdir(folder, { recursive: true })
    }
    await serial(async () => {
      const old = await loadShare()
      const own = await orca.storage.get(OWN_ID_KEY)
      await put(SHARE_KEY, { id: old?.id ?? (typeof own === 'string' && /^[a-z0-9]+$/.test(own) ? own : null) ?? newId().replace(/[^a-z0-9]/g, ''), name: old?.name ?? computerName(), folder })
      if (old?.folder !== folder) for (const key of await orca.storage.keys()) if (key === SEEN_KEY || key.startsWith(`${SEEN_KEY}.`)) await orca.storage.delete(key)
      reset()
    })
    clearTimeout(timer)
    await look()
    if (failed) throw Object.assign(new Error(failed), { code: 'unavailable' })
    return { folder, computers: peers.map((p) => p.name) }
  })

  // The to-dos and the files stay; this computer only stops reading and writing them.
  handle('share.stop', () =>
    serial(async () => {
      clearTimeout(timer)
      on = false
      const old = await loadShare()
      if (old) await orca.storage.set(OWN_ID_KEY, old.id)
      for (const key of await orca.storage.keys()) if (key === SHARE_KEY || key === SHARE_STATE_KEY || key === SEEN_KEY || key.startsWith(`${SEEN_KEY}.`)) await orca.storage.delete(key)
      reset()
      return { ok: true }
    })
  )

  handle('share.now', async () => {
    clearTimeout(timer)
    dirty = true
    await look()
    if (failed) throw Object.assign(new Error(failed), { code: 'unavailable' })
    return { ok: true }
  })

  plan(SOON_MS)

  return {
    /** The open workspace as another computer lists it. */
    /** This computer's id and name, null when nothing is shared. */
    me: async (): Promise<{ id: string; name: string } | null> => {
      const share = await loadShare()
      return share && { id: share.id, name: share.name }
    },
    /** The other computers, with the workspaces each had open when it last wrote. */
    others: () => peers.map(({ id, name, workspaces }) => ({ id, name, workspaces })),
    find: (open: { workspaceId?: string; displayName: string; branch: string }) => peerWorkspace(peers, open),
    stop: (): void => {
      stopped = true
      clearTimeout(timer)
    }
  }
}
