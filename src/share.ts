// The board on more than one computer, pure side. Each computer writes one file in a shared folder and reads the
// others', so two never write the same file. The newest change of each thing wins, and a deletion is a change.
import type { JsonValue } from 'orca'
import { parseFaces, type Faces } from './projects'

/** Storage key of `Share`; absent while off. */
export const SHARE_KEY = 'share'
/** Storage key of what this computer last knew of each thing, in parts (`[key, at, hash]`). */
export const SEEN_KEY = 'share.seen'
/** Storage key of `ShareState`, for the panel. */
export const SHARE_STATE_KEY = 'share.state'
/** The folder made inside Dropbox, iCloud Drive and the like. */
export const SHARE_FOLDER = 'Captain Kanban'

/** `id`: this computer's, in its file's name. */
export type Share = { id: string; name: string; folder: string }
export type Peer = { id: string; name: string; at: number }
export type ShareState = { at: number; error: string | null; peers: Peer[] }
export type SharedWorkspace = { id: string; name: string; branch: string | null; project: string | null }

/** `at`: when it changed; `value` null: deleted. */
export type Rec = { at: number; value: JsonValue }
export type Records = Map<string, Rec>
/** `faces`: the pictures of its bots. */
export type ShareFile = Peer & { workspaces: SharedWorkspace[]; faces?: Faces; records: Records }
/** `hash` is empty for a deleted thing. */
export type Seen = Map<string, { at: number; hash: string }>

const isRecord = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v)
const str = (v: unknown): string => (typeof v === 'string' ? v : '')
const num = (v: unknown): number => (typeof v === 'number' && Number.isFinite(v) ? v : 0)

export const fileName = (id: string): string => `captain-${id}.json`
/** A sync tool's "conflicted copy" is not one. */
export const isShareFile = (name: string): boolean => /^captain-[a-z0-9]+\.json$/.test(name)

/** The same text for the same content, whatever the order of its keys; absent and undefined read alike. */
export function stable(value: unknown): string {
  if (Array.isArray(value)) return `[${value.map(stable).join(',')}]`
  if (!isRecord(value)) return JSON.stringify(value) ?? 'null'
  const keys = Object.keys(value).filter((k) => value[k] !== undefined).sort()
  return `{${keys.map((k) => `${JSON.stringify(k)}:${stable(value[k])}`).join(',')}}`
}

/** Two 32-bit FNV-1a runs from different starts. */
export function hashText(text: string): string {
  let a = 0x811c9dc5
  let b = 0x01000193
  for (let i = 0; i < text.length; i++) {
    const c = text.charCodeAt(i)
    a = Math.imul(a ^ c, 0x01000193) >>> 0
    b = Math.imul(b ^ c, 0x85ebca6b) >>> 0
    b = (b ^ (b >>> 13)) >>> 0
  }
  return `${a.toString(36)}-${b.toString(36)}`
}
export const hashOf = (value: JsonValue): string => (value === null ? '' : hashText(stable(value)))

/**
 * Notes what changed here since `seen`. A thing changed now is newer than its last known change even when a clock is
 * behind. On the first run (`seen` null) nothing is news: a to-do counts from its own last change, and anything else
 * as oldest, so a board that already exists elsewhere is not overwritten by an empty or default one.
 */
export function collect(local: ReadonlyMap<string, JsonValue>, seen: Seen | null, now: number): Seen {
  const next: Seen = new Map(seen)
  for (const [key, value] of local) {
    const hash = hashOf(value)
    const old = next.get(key)
    if (old?.hash === hash) continue
    const at = seen ? Math.max(now, (old?.at ?? 0) + 1) : isRecord(value) ? num(value.updatedAt) || 1 : 1
    next.set(key, { at, hash })
  }
  for (const [key, old] of next) if (old.hash !== '' && !local.has(key)) next.set(key, { at: Math.max(now, old.at + 1), hash: '' })
  return next
}

/** What the other computers hold that is newer than here. The same moment: the larger hash, so both choose alike. */
export function newer(files: readonly ShareFile[], seen: Seen): Records {
  const best: Seen = new Map(seen)
  const out: Records = new Map()
  for (const file of files) {
    for (const [key, rec] of file.records) {
      const hash = hashOf(rec.value)
      const mine = best.get(key)
      // A deletion of something never here says nothing, but is kept so it is passed on.
      if (mine && (rec.at < mine.at || (rec.at === mine.at && hash <= mine.hash))) continue
      best.set(key, { at: rec.at, hash })
      out.set(key, rec)
    }
  }
  return out
}

export function recordsOf(local: ReadonlyMap<string, JsonValue>, seen: Seen): Records {
  const out: Records = new Map()
  for (const key of [...seen.keys()].sort()) out.set(key, { at: seen.get(key)!.at, value: local.get(key) ?? null })
  return out
}

export const fileText = (file: Omit<ShareFile, 'records'> & { records: Records }): string =>
  `${JSON.stringify({ captain: 1, ...file, records: Object.fromEntries(file.records) })}\n`

/** Null for anything else, or a file still being copied in. */
export function parseShareFile(text: string): ShareFile | null {
  let r: unknown
  try {
    r = JSON.parse(text)
  } catch {
    return null
  }
  if (!isRecord(r) || r.captain !== 1 || !str(r.id) || !isRecord(r.records)) return null
  const records: Records = new Map()
  for (const [key, rec] of Object.entries(r.records)) {
    if (isRecord(rec) && num(rec.at) > 0) records.set(key, { at: num(rec.at), value: (rec.value ?? null) as JsonValue })
  }
  const workspaces = (Array.isArray(r.workspaces) ? r.workspaces : []).flatMap((w: unknown): SharedWorkspace[] =>
    isRecord(w) && str(w.id) && str(w.name) ? [{ id: str(w.id), name: str(w.name), branch: str(w.branch) || null, project: str(w.project) || null }] : []
  )
  return { id: str(r.id), name: str(r.name) || 'Another computer', at: num(r.at), workspaces, faces: parseFaces(r.faces), records }
}

export function parseShare(value: unknown): Share | null {
  if (!isRecord(value) || !/^[a-z0-9]+$/.test(str(value.id)) || !str(value.folder)) return null
  return { id: str(value.id), name: str(value.name) || 'This computer', folder: str(value.folder) }
}

export function parseShareState(value: unknown): ShareState {
  const r = isRecord(value) ? value : {}
  const peers = (Array.isArray(r.peers) ? r.peers : []).flatMap((p: unknown): Peer[] => (isRecord(p) && str(p.id) ? [{ id: str(p.id), name: str(p.name), at: num(p.at) }] : []))
  return { at: num(r.at), error: str(r.error) || null, peers }
}

export const seenToList = (seen: Seen): JsonValue => [...seen].map(([key, s]) => [key, s.at, s.hash])
/** Null when never stored: the first run. */
export function parseSeen(value: unknown): Seen | null {
  if (!Array.isArray(value)) return null
  return new Map(value.flatMap((v: unknown): [string, { at: number; hash: string }][] => (Array.isArray(v) && str(v[0]) ? [[str(v[0]), { at: num(v[1]), hash: str(v[2]) }]] : [])))
}

/** The open workspace among those the other computers list: by id, else by a name and branch only one has. */
export function peerWorkspace(
  files: readonly Pick<ShareFile, 'name' | 'workspaces'>[],
  open: { workspaceId?: string; displayName: string; branch: string }
): { computer: string; workspace: SharedWorkspace } | null {
  const all = files.flatMap((f) => f.workspaces.map((workspace) => ({ computer: f.name, workspace })))
  // `identity:wt2:<host>:<instance>`: the host reads differently from each side, the instance does not.
  const instance = /:([0-9a-f-]{36})$/.exec(open.workspaceId ?? '')?.[1]
  const byId = all.find((w) => w.workspace.id === open.workspaceId || (instance !== undefined && w.workspace.id.endsWith(`:${instance}`)))
  if (byId) return byId
  const named = all.filter((w) => w.workspace.name === open.displayName && w.workspace.branch === open.branch)
  return new Set(named.map((w) => w.workspace.project)).size === 1 ? named[0] : null
}
