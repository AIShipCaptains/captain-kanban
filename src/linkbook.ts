// Useful links: named web addresses kept by project, beside the notes.
import { findProject, type Project } from './projects'
import { readChunked, type Storage } from './store'

export const LINKS_KEY = 'links'
export const LINKS_UI_KEY = 'linksUi'
export const URL_MAX = 2000
const TITLE_MAX = 120

export type SavedLink = { id: string; project: string | null; url: string; title: string; createdAt: number; updatedAt: number }

/** A web address, `https://` added when it was left out; or why it cannot be kept. */
export function readUrl(text: string): { url: string } | string {
  const word = text.trim()
  if (!word || /\s/.test(word)) return 'Paste a web address, such as https://example.com.'
  const bare = /^(localhost|[\w-]+(\.[\w-]+)+)(:\d+)?([/?#].*)?$/i.exec(word)
  const local = /^(localhost|127\.|10\.|192\.168\.)/i.test(word)
  try {
    const url = new URL(bare ? `${local ? 'http' : 'https'}://${word}` : word)
    if (!/^https?:$/.test(url.protocol) || !url.hostname) return 'Only web addresses (http and https) can be kept.'
    if (url.username || url.password) return 'This address holds a sign-in. Remove it first: links are kept as plain text.'
    if (url.href.length > URL_MAX) return `An address can be at most ${URL_MAX} characters.`
    return { url: url.href }
  } catch {
    return 'Paste a web address, such as https://example.com.'
  }
}

/** One line as pasted: the address in it, and the words around it as its name. */
export function splitLink(text: string): { address: string; title: string } {
  const markdown = /\[([^\]]+)\]\((\S+?)\)/.exec(text)
  if (markdown) return { address: markdown[2], title: markdown[1].trim() }
  const words = text.trim().split(/\s+/)
  const at = Math.max(words.findIndex((w) => /^https?:\/\//i.test(w)), words.length === 1 ? 0 : -1)
  const index = at >= 0 ? at : words.findIndex((w) => typeof readUrl(w) !== 'string')
  return { address: words[index] ?? '', title: words.filter((_, i) => i !== index).join(' ').replace(/^[-*:–]\s*|\s*[-:–]$/g, '').trim() }
}

export const cleanTitle = (title: string): string => title.replace(/\s+/g, ' ').trim().slice(0, TITLE_MAX)

/** Where it goes, short: shown under a name, and as the name when none is given. */
export function placeOf(url: string): string {
  const { host, pathname } = new URL(url)
  const place = `${host.replace(/^www\./, '')}${pathname.replace(/\/$/, '')}`
  return place.length > 48 ? `${place.slice(0, 47)}…` : place
}

export const parseLinks = (raw: unknown): SavedLink[] =>
  (Array.isArray(raw) ? raw : []).flatMap((v: unknown): SavedLink[] => {
    const r = (typeof v === 'object' && v !== null ? v : {}) as Record<string, unknown>
    const address = typeof r.url === 'string' ? readUrl(r.url) : ''
    if (typeof r.id !== 'string' || !r.id || typeof address === 'string') return []
    const at = (n: unknown): number => (typeof n === 'number' && Number.isFinite(n) ? n : 0)
    return [{ id: r.id, project: typeof r.project === 'string' && r.project ? r.project : null, url: address.url, title: typeof r.title === 'string' ? cleanTitle(r.title) : '', createdAt: at(r.createdAt), updatedAt: at(r.updatedAt) }]
  })

export const readLinks = async (storage: Storage): Promise<SavedLink[]> => parseLinks(await readChunked(storage, LINKS_KEY))

const same = (a: string | null, b: string | null): boolean => (a ?? '').toLowerCase() === (b ?? '').toLowerCase()

/** The links of a project that was renamed, or (`to` null) deleted, follow it. */
export const moveLinks = (links: readonly SavedLink[], from: string, to: string | null, now: number): SavedLink[] =>
  links.map((l) => (l.project && same(l.project, from) ? { ...l, project: to, updatedAt: now } : l))

/** Links as the pane shows them: one group for the project in view, or one for each project that has any. */
export function groupLinks(links: readonly SavedLink[], project: string | null | undefined): { project: string | null; links: SavedLink[] }[] {
  const sorted = [...links].sort((a, b) => a.createdAt - b.createdAt)
  if (project !== undefined) return [{ project, links: sorted.filter((l) => same(l.project, project)) }]
  const names = [...new Map(sorted.map((l) => [(l.project ?? '').toLowerCase(), l.project])).values()]
  names.sort((a, b) => Number(a === null) - Number(b === null) || (a ?? '').localeCompare(b ?? ''))
  return names.map((name) => ({ project: name, links: sorted.filter((l) => same(l.project, name)) }))
}

/** A project's own spelling; null for none; undefined when there is no such project. */
export const ownerOf = (projects: readonly Project[], name: unknown): string | null | undefined =>
  name === null || name === undefined || name === '' ? null : typeof name === 'string' ? findProject(projects, name)?.name : undefined
