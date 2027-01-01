// Describes a linked URL for its chip, from the URL alone (no network).
import { esc } from './html'

export type LinkKind = 'repo' | 'issue' | 'pr' | 'commit' | 'file' | 'link'

/** `label` is full (`acme/web#42`); `short` fits a row (`web#42`). */
export type LinkInfo = { kind: LinkKind; label: string; short: string; site?: Site }

/** Where it is kept, when it has its own mark. */
export type Site = 'github' | 'gitlab'

const ICON: Record<LinkKind, string> = {
  repo: '<path d="M3.5 13V3.5A1.5 1.5 0 0 1 5 2h7.5v9.5H5A1.5 1.5 0 0 0 3.5 13zm0 0A1.5 1.5 0 0 0 5 14.5h7.5v-3"/>',
  issue: '<circle cx="8" cy="8" r="5.5"/><circle cx="8" cy="8" r="1" fill="currentColor"/>',
  pr: '<circle cx="4.5" cy="3.5" r="1.5"/><circle cx="4.5" cy="12.5" r="1.5"/><circle cx="11.5" cy="12.5" r="1.5"/><path d="M4.5 5v6M11.5 11V6.5a2 2 0 0 0-2-2H7.5M9 3 7.5 4.5 9 6"/>',
  commit: '<circle cx="8" cy="8" r="2.5"/><path d="M1.5 8h4M10.5 8h4"/>',
  file: '<path d="M4 1.5h5.5L12.5 4.5V14a.5.5 0 0 1-.5.5H4a.5.5 0 0 1-.5-.5V2A.5.5 0 0 1 4 1.5zM9.5 1.5v3h3"/>',
  link: '<path d="M6.8 9.2 9.2 6.8M7.2 4.6l1-1a2.6 2.6 0 0 1 3.7 3.7l-1 1M8.8 11.4l-1 1a2.6 2.6 0 0 1-3.7-3.7l1-1"/>'
}

/** Their own marks, from Simple Icons (CC0), in one colour. */
const SITE_MARK: Record<Site, string> = {
  github: 'M12 .297c-6.63 0-12 5.373-12 12 0 5.303 3.438 9.8 8.205 11.385.6.113.82-.258.82-.577 0-.285-.01-1.04-.015-2.04-3.338.724-4.042-1.61-4.042-1.61C4.422 18.07 3.633 17.7 3.633 17.7c-1.087-.744.084-.729.084-.729 1.205.084 1.838 1.236 1.838 1.236 1.07 1.835 2.809 1.305 3.495.998.108-.776.417-1.305.76-1.605-2.665-.3-5.466-1.332-5.466-5.93 0-1.31.465-2.38 1.235-3.22-.135-.303-.54-1.523.105-3.176 0 0 1.005-.322 3.3 1.23.96-.267 1.98-.399 3-.405 1.02.006 2.04.138 3 .405 2.28-1.552 3.285-1.23 3.285-1.23.645 1.653.24 2.873.12 3.176.765.84 1.23 1.91 1.23 3.22 0 4.61-2.805 5.625-5.475 5.92.42.36.81 1.096.81 2.22 0 1.606-.015 2.896-.015 3.286 0 .315.21.69.825.57C20.565 22.092 24 17.592 24 12.297c0-6.627-5.373-12-12-12',
  gitlab: 'm23.6004 9.5927-.0337-.0862L20.3.9814a.851.851 0 0 0-.3362-.405.8748.8748 0 0 0-.9997.0539.8748.8748 0 0 0-.29.4399l-2.2055 6.748H7.5375l-2.2057-6.748a.8573.8573 0 0 0-.29-.4412.8748.8748 0 0 0-.9997-.0537.8585.8585 0 0 0-.3362.4049L.4332 9.5015l-.0325.0862a6.0657 6.0657 0 0 0 2.0119 7.0105l.0113.0087.03.0213 4.976 3.7264 2.462 1.8633 1.4995 1.1321a1.0085 1.0085 0 0 0 1.2197 0l1.4995-1.1321 2.4619-1.8633 5.006-3.7489.0125-.01a6.0682 6.0682 0 0 0 2.0094-7.003z'
}

export const siteIcon = (site: Site): string => `<svg class="site-mark" viewBox="0 0 24 24" aria-hidden="true"><path d="${SITE_MARK[site]}"/></svg>`

export const linkIcon = (kind: LinkKind): string => `<svg viewBox="0 0 16 16" aria-hidden="true">${ICON[kind]}</svg>`

const KIND_NAME: Record<LinkKind, string> = {
  repo: 'Repository',
  issue: 'Issue',
  pr: 'Pull request',
  commit: 'Commit',
  file: 'File',
  link: 'Link'
}

function github(parts: string[]): LinkInfo | null {
  const [owner, repo, kind, id, ...rest] = parts
  if (!owner || !repo) return null
  const name = `${owner}/${repo}`
  if (!kind) return { kind: 'repo', label: name, short: repo }
  if (kind === 'issues' && id && /^\d+$/.test(id)) return { kind: 'issue', label: `${name}#${id}`, short: `${repo}#${id}` }
  if (kind === 'pull' && id && /^\d+$/.test(id)) return { kind: 'pr', label: `${name}#${id}`, short: `${repo}#${id}` }
  if (kind === 'commit' && id) return { kind: 'commit', label: `${name}@${id.slice(0, 7)}`, short: id.slice(0, 7) }
  if ((kind === 'blob' || kind === 'tree') && id) {
    const path = rest.join('/')
    return path
      ? { kind: 'file', label: `${name}/${path}`, short: rest[rest.length - 1] }
      : { kind: 'repo', label: `${name}@${id}`, short: `${repo}@${id}` }
  }
  return { kind: 'repo', label: `${name} · ${kind}`, short: repo }
}

function gitlab(parts: string[]): LinkInfo | null {
  const dash = parts.indexOf('-')
  const project = (dash === -1 ? parts : parts.slice(0, dash)).join('/')
  const repo = (dash === -1 ? parts : parts.slice(0, dash)).at(-1)
  if (!project || !repo) return null
  if (dash === -1) return { kind: 'repo', label: project, short: repo }
  const [kind, id] = parts.slice(dash + 1)
  if ((kind === 'issues' || kind === 'work_items') && id) return { kind: 'issue', label: `${project}#${id}`, short: `${repo}#${id}` }
  if (kind === 'merge_requests' && id) return { kind: 'pr', label: `${project}!${id}`, short: `${repo}!${id}` }
  if (kind === 'commit' && id) return { kind: 'commit', label: `${project}@${id.slice(0, 7)}`, short: id.slice(0, 7) }
  return { kind: 'repo', label: project, short: repo }
}

/** Unknown sites read as host and path. */
export function describeLink(href: string): LinkInfo {
  let url: URL
  try {
    url = new URL(href)
  } catch {
    return { kind: 'link', label: href, short: href.slice(0, 24) }
  }
  const host = url.hostname.replace(/^www\./, '')
  const parts = url.pathname.split('/').filter(Boolean).map(decodeURIComponent)
  const onGitlab = host === 'gitlab.com' || (host !== 'linear.app' && /^\/.+\/-\/(issues|work_items|merge_requests|commit)\//.test(url.pathname))
  const site: Site | undefined = host === 'github.com' ? 'github' : onGitlab ? 'gitlab' : undefined
  const known =
    host === 'github.com'
      ? github(parts)
      : onGitlab
        ? gitlab(parts)
        : host === 'linear.app' && parts[1] === 'issue' && parts[2]
          ? { kind: 'issue' as const, label: parts[2], short: parts[2] }
          : null
  if (known) return site ? { ...known, site } : known
  const path = url.pathname.replace(/\/$/, '')
  const label = `${host}${path.length > 32 ? `${path.slice(0, 31)}…` : path}`
  return { kind: 'link', label, short: host }
}

/** A chip that opens `href` in the browser. */
export function linkChip(href: string, size: 'short' | 'full'): string {
  const info = describeLink(href)
  return `<button class="link-chip" type="button" data-action="link" data-href="${esc(href)}" title="${esc(`${KIND_NAME[info.kind]}: ${href}`)}">${info.site ? siteIcon(info.site) : linkIcon(info.kind)}<span>${esc(size === 'short' ? info.short : info.label)}</span></button>`
}

/** The to-do's issue: where it is and its number, such as `#20`. */
export function issueLink(links: readonly string[]): { href: string; number: string; site?: Site } | null {
  for (const href of links) {
    const { kind, label, site } = describeLink(href)
    if (kind === 'issue') return { href, number: label.includes('#') ? label.slice(label.lastIndexOf('#')) : label, site }
  }
  return null
}

/** What the copy button on a card gives: `#20 Title`, or the to-do's own address when it has no issue. */
export function cardText(todo: { ref: string; title: string; links: readonly string[] }): string {
  return [issueLink(todo.links)?.number ?? todo.ref, todo.title].filter(Boolean).join(' ')
}
