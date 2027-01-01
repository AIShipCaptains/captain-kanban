// The Links pane: useful addresses by project, under the notes in the panel and under the board in its tab.
import { groupLinks, LINKS_KEY, LINKS_UI_KEY, placeOf, readLinks, readUrl, splitLink, type SavedLink } from '../linkbook'
import { coalesceReload } from '../store'
import { copyText } from './clipboard'
import { esc } from './html'
import { request, storage } from './orca'

const icon = (paths: string): string => `<svg viewBox="0 0 16 16" aria-hidden="true">${paths}</svg>`
const PLUS = icon('<path d="M8 3v10M3 8h10"/>')
const CHEVRON = icon('<path d="m5 6.5 3 3 3-3"/>')
const COPY = icon('<rect x="5.5" y="5.5" width="7.5" height="7.5" rx="1.5"/><path d="M10.5 3H4.5A1.5 1.5 0 0 0 3 4.5v6"/>')
const DONE = icon('<path d="m3.5 8.5 3 3 6-7"/>')
const EDIT = icon('<path d="m3 13 .6-2.8 7-7a1.3 1.3 0 0 1 1.9 0l.3.3a1.3 1.3 0 0 1 0 1.9l-7 7L3 13Z"/>')
const TRASH = icon('<path d="M3 4.5h10M6.5 4.5V3h3v1.5M4.5 4.5l.6 8.5h5.8l.6-8.5"/>')

const tool = (action: string, label: string, svg: string, id = ''): string =>
  `<button class="notes-btn" type="button" data-link-action="${action}"${id ? ` data-id="${esc(id)}"` : ''} title="${label}" aria-label="${label}">${svg}</button>`

export const linksHeadHtml = (count: number, collapsed: boolean): string =>
  `<button class="notes-toggle" type="button" data-link-action="collapse" aria-expanded="${!collapsed}" title="${collapsed ? 'Show links' : 'Hide links'}">${CHEVRON}<span class="notes-title">Links</span><span class="notes-count"${count ? '' : ' hidden'}>${count}</span></button><span class="notes-actions">${tool('new', 'Add a link', PLUS)}</span>`

/** Adding (`link` null) or changing one. The project is asked for only when the view does not say it. */
export function linkFormHtml(link: SavedLink | null, owner: string | null, projects: readonly string[], ask: boolean): string {
  const option = (name: string | null): string => `<option value="${esc(name ?? '')}"${(name ?? '').toLowerCase() === (owner ?? '').toLowerCase() ? ' selected' : ''}>${esc(name ?? 'No project')}</option>`
  return `<form class="link-form"${link ? ` data-id="${esc(link.id)}"` : ''}><input name="url" autocomplete="off" spellcheck="false" placeholder="Paste a web address" aria-label="Web address" value="${esc(link?.url ?? '')}" /><input name="title" autocomplete="off" maxlength="120" placeholder="Name (optional)" aria-label="Name" value="${esc(link?.title ?? '')}" />${ask || link ? `<select name="project" aria-label="Project">${[null, ...projects].map(option).join('')}</select>` : ''}<span class="link-form-foot"><button class="text-btn" type="submit">${link ? 'Save' : 'Add link'}</button><button class="text-btn is-quiet" type="button" data-link-action="cancel">Cancel</button></span></form>`
}

export function linkRowHtml(link: SavedLink): string {
  const place = placeOf(link.url)
  return `<div class="link-row"><a class="link-open" href="${esc(link.url)}" target="_blank" rel="noreferrer noopener" data-link-action="open" data-id="${esc(link.id)}" title="${esc(link.url)}"><span class="note-row-title">${esc(link.title || place)}</span>${link.title ? `<span class="note-meta">${esc(place)}</span>` : ''}</a><span class="link-tools">${tool('copy', 'Copy the address', COPY, link.id)}${tool('edit', 'Change', EDIT, link.id)}${tool('remove', 'Delete', TRASH, link.id)}</span></div>`
}

/** `project`: the one in view, null for to-dos without one, undefined for all work. */
export function linksBodyHtml(links: readonly SavedLink[], project: string | null | undefined, projects: readonly string[], form: string | 'new' | null): string {
  const groups = groupLinks(links, project)
  const some = groups.some((g) => g.links.length)
  const add = form === 'new' ? linkFormHtml(null, project ?? null, projects, project === undefined) : ''
  if (!some) return add || `<p class="notes-empty">Staging, designs, dashboards: paste an address here, or <button type="button" data-link-action="new">add a link</button>.</p>`
  const row = (l: SavedLink): string => (form === l.id ? linkFormHtml(l, l.project, projects, true) : linkRowHtml(l))
  return add + groups.map((g) => `<div class="link-group">${project === undefined ? `<h3 class="link-owner">${esc(g.project ?? 'No project')}</h3>` : ''}<div class="link-rows">${g.links.map(row).join('')}</div></div>`).join('')
}

export type LinkPane = { show: (project: string | null | undefined, projects: readonly string[]) => void }

export function startLinks(): LinkPane {
  const pane = document.getElementById('links') as HTMLElement
  const head = pane.querySelector('.notes-head') as HTMLElement
  const body = pane.querySelector('.notes-body') as HTMLElement
  const bar = pane.querySelector('.notes-undo') as HTMLElement
  let links: SavedLink[] = []
  let project: string | null | undefined
  let projects: readonly string[] = []
  let collapsed = false
  let form: string | null = null
  let removed: SavedLink | null = null
  let barTimer: ReturnType<typeof setTimeout> | undefined
  let drawn = ''

  const find = (id: string | undefined): SavedLink | undefined => links.find((l) => l.id === id)
  const say = (html: string): void => {
    clearTimeout(barTimer)
    bar.innerHTML = html
    bar.hidden = false
    barTimer = setTimeout(() => (bar.hidden = true), 6000)
  }
  const tell = (text: string): void => say(`<span class="notes-undo-text">${esc(text)}</span>`)
  const run = async (name: string, input: Record<string, string | null>): Promise<boolean> => {
    try {
      await request(name, input)
      await load()
      return true
    } catch (error) {
      tell(error instanceof Error ? error.message : 'The link could not be saved.')
      return false
    }
  }

  function render(): void {
    const html = linksHeadHtml(groupLinks(links, project).reduce((n, g) => n + g.links.length, 0), collapsed) + (collapsed ? '' : linksBodyHtml(links, project, projects, form))
    if (html === drawn) return
    drawn = html
    pane.hidden = false
    pane.classList.toggle('is-collapsed', collapsed)
    head.innerHTML = linksHeadHtml(groupLinks(links, project).reduce((n, g) => n + g.links.length, 0), collapsed)
    body.hidden = collapsed
    body.innerHTML = collapsed ? '' : linksBodyHtml(links, project, projects, form)
  }
  const fold = (next: boolean): void => {
    collapsed = next
    void storage.set(LINKS_UI_KEY, { collapsed })
  }
  const openForm = (id: string): void => {
    if (collapsed) fold(false)
    form = id
    render()
    body.querySelector<HTMLInputElement>('.link-form input')?.focus()
  }
  const closeForm = (): void => {
    form = null
    render()
  }

  async function load(): Promise<void> {
    links = await readLinks(storage)
    // Typing is not interrupted by a change that came from elsewhere.
    if (!form) render()
  }
  const reload = coalesceReload(load)

  async function submit(el: HTMLFormElement): Promise<void> {
    const data = new FormData(el)
    const text = (name: string): string => String(data.get(name) ?? '').trim()
    const { address, title } = splitLink(text('url'))
    const read = readUrl(address)
    if (typeof read === 'string') return tell(read)
    const owner = data.has('project') ? text('project') || null : (project ?? null)
    const input = { url: read.url, title: text('title') || title, project: owner }
    const id = el.dataset.id
    const button = el.querySelector<HTMLButtonElement>('[type="submit"]')
    if (button) button.disabled = true
    if (await (id ? run('links.update', { id, ...input }) : run('links.add', input))) closeForm()
    else if (button) button.disabled = false
  }

  pane.addEventListener('submit', (event) => {
    event.preventDefault()
    void submit(event.target as HTMLFormElement)
  })
  pane.addEventListener('click', (event) => {
    const target = event.target instanceof Element ? event.target.closest<HTMLElement>('[data-link-action]') : null
    if (!target) return
    const link = find(target.dataset.id)
    switch (target.dataset.linkAction) {
      case 'collapse':
        fold(!collapsed)
        form = null
        render()
        break
      case 'new':
        openForm('new')
        break
      case 'cancel':
        closeForm()
        break
      case 'open':
        // Without Orca's bridge the browser follows the address itself.
        if (!link || !orca.shell) break
        event.preventDefault()
        void orca.shell.openExternal(link.url)
        break
      case 'copy':
        if (link)
          void copyText(link.url).then((ok) => {
            target.innerHTML = ok ? DONE : COPY
            setTimeout(() => (target.innerHTML = COPY), 1500)
          })
        break
      case 'edit':
        if (link) openForm(link.id)
        break
      case 'remove':
        if (!link) break
        void run('links.remove', { id: link.id }).then((ok) => {
          if (!ok) return
          removed = link
          say('<span class="notes-undo-text">Link deleted</span><button type="button" data-link-action="undo">Undo</button>')
        })
        break
      case 'undo':
        if (removed) void run('links.add', { url: removed.url, title: removed.title, project: removed.project })
        removed = null
        bar.hidden = true
        break
    }
  })
  pane.addEventListener('keydown', (event) => {
    if (event.key !== 'Escape' || !form) return
    event.preventDefault()
    event.stopPropagation()
    closeForm()
  })
  // An address pasted into the pane is added at once, unless its project has to be chosen.
  pane.addEventListener('paste', (event) => {
    if (form || event.target instanceof HTMLInputElement) return
    const text = event.clipboardData?.getData('text/plain') ?? ''
    if (!text.trim()) return
    event.preventDefault()
    const { address, title } = splitLink(text.trim().split('\n')[0])
    const read = readUrl(address)
    if (typeof read === 'string') return tell(read)
    if (project !== undefined) return void run('links.add', { url: read.url, title, project })
    openForm('new')
    const set = (name: string, value: string): void => {
      const input = body.querySelector<HTMLInputElement>(`[name="${name}"]`)
      if (input) input.value = value
    }
    set('url', read.url)
    set('title', title)
  })

  orca.storage.onDidChange(({ key }) => {
    if (key === LINKS_KEY) reload()
  })
  void (async () => {
    const ui = (await storage.get(LINKS_UI_KEY)) as { collapsed?: unknown } | null
    collapsed = ui?.collapsed === true
    await load()
  })().catch(() => tell('Could not load the links.'))

  return {
    show: (next, names) => {
      if (next !== project) form = null
      project = next
      projects = names
      if (!form) render()
    }
  }
}
