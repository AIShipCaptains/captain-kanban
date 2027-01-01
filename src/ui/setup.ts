// HTML for the first-run setup, the Issues page, people and the look settings; app.ts wires the events.
import { issuesUrl, PROVIDER_NAME, signInCommand, type IssueComment, type IssueItem, type IssueRepo, type IssueSource } from '../issues'
import type { Todo } from '../model'
import { initials, isMe, isMine, peopleToAdd, personName, type People } from '../people'
import type { ShareState } from '../share'
import { siteIcon } from './links'
import { esc } from './markdown'
import { qrSvg } from './qr'

const icon = (inner: string, cls = ''): string => `<svg${cls ? ` class="${cls}"` : ''} viewBox="0 0 16 16" aria-hidden="true">${inner}</svg>`
export const ISSUES_ICON = icon('<circle class="can-fill" cx="8" cy="8" r="5.75"/><circle class="dot-fill" cx="8" cy="8" r="1.4"/>')
const PERSON_ICON = icon('<circle class="can-fill" cx="8" cy="5.4" r="2.6"/><path class="can-fill" d="M2.9 13.4c.5-2.7 2.5-4.1 5.1-4.1s4.6 1.4 5.1 4.1z"/>')
const TICK = icon('<path d="M3.5 8.5 6.5 11.5 12.5 5"/>')
const X = icon('<path d="m5 5 6 6M11 5l-6 6"/>')
const REPO = icon('<path class="can-fill" d="M4.5 2.5h8v11h-8a1.5 1.5 0 0 1-1.5-1.5V4a1.5 1.5 0 0 1 1.5-1.5z"/><path d="M3 11.8A1.5 1.5 0 0 1 4.5 10.5h8"/>')
const COPY = icon('<rect x="5.5" y="5.5" width="7.5" height="7.5" rx="1.5"/><path d="M10.5 3.2H4.7a1.5 1.5 0 0 0-1.5 1.5v5.8"/>')

/** The logo: the boat, always cut out of its box. */
export const MARK =
  '<svg class="mark" viewBox="0 0 64 64" aria-hidden="true"><path fill-rule="evenodd" d="M14 0H50A14 14 0 0 1 64 14V50A14 14 0 0 1 50 64H14A14 14 0 0 1 0 50V14A14 14 0 0 1 14 0ZM45.76 10.5V36.3H38.45L33.03 45.33H23.57L28.99 36.3H19.1ZM4.48 44.04L13.94 53.5H50.06L59.52 44.04Z"/></svg>'

export type Look = 'captain' | 'orca' | 'notes' | 'terminal' | 'blueprint' | 'candy'
export type Icons = 'outline' | 'bold' | 'filled'
export const LOOKS: readonly { value: Look; label: string; hint: string }[] = [
  { value: 'captain', label: 'Captain', hint: 'AI Ship Captains colours' },
  { value: 'orca', label: 'Orca', hint: 'Your Orca theme' },
  { value: 'notes', label: 'Sticky notes', hint: 'A colour per project' },
  { value: 'terminal', label: 'Terminal', hint: 'Green screen, square corners' },
  { value: 'blueprint', label: 'Blueprint', hint: 'White lines on blue' },
  { value: 'candy', label: 'Candy', hint: 'Soft pinks, very round' }
]
export const ICONS: readonly { value: Icons; label: string }[] = [
  { value: 'outline', label: 'Outline' },
  { value: 'bold', label: 'Bold' },
  { value: 'filled', label: 'Filled' }
]

const choice = (action: string, value: string, on: boolean, inner: string, cls = ''): string =>
  `<button class="choice${cls ? ` ${cls}` : ''}" type="button" role="radio" aria-checked="${on}" data-action="${action}" data-value="${esc(value)}">${inner}</button>`

export const lookChoicesHtml = (look: Look): string =>
  `<div class="choices is-three" role="radiogroup" aria-label="Colours">${LOOKS.map((l) =>
    choice('set-look', l.value, look === l.value, `<span class="look-sample" data-look="${l.value}"><i></i><i></i><i></i></span><span class="choice-name">${l.label}</span><span class="choice-hint">${l.hint}</span>`)
  ).join('')}</div>`

const SAMPLES = [ISSUES_ICON, PERSON_ICON, REPO].join('')
export const iconChoicesHtml = (icons: Icons): string =>
  `<div class="choices is-three" role="radiogroup" aria-label="Icons">${ICONS.map((i) =>
    choice('set-icons', i.value, icons === i.value, `<span class="icon-sample" data-icons="${i.value}">${SAMPLES}</span><span class="choice-name">${i.label}</span>`)
  ).join('')}</div>`

// ── Repositories ──

export type RepoView = {
  /** Null while looking. */
  repos: readonly IssueRepo[] | null
  without: readonly string[]
  error: string | null
  /** The repository being connected (its path), `url` for the typed one. */
  busy: string | null
  copied: string | null
}

const plural = (n: number, one: string): string => `${n} ${one}${n === 1 ? '' : 's'}`

export function sourceState(s: IssueSource, ago: (at: number) => string): string {
  if (s.error) return s.error
  if (!s.at) return 'Reading the issues…'
  return `${s.truncated ? 'Newest ' : ''}${plural(s.open, 'open issue')} · read ${ago(s.at)}`
}

function repoRow(r: IssueRepo, v: RepoView, ago: (at: number) => string): string {
  const where = `${PROVIDER_NAME[r.provider]} · ${r.path}`
  const busy = v.busy === r.path
  let state = where
  let button = `<button class="start-btn is-plain" type="button" data-action="issues-connect" data-value="${esc(r.repo)}" data-path="${esc(r.path)}"${v.busy ? ' disabled' : ''}>${busy ? 'Reading…' : 'Connect'}</button>`
  let more = ''
  if (r.source) {
    state = sourceState(r.source, ago)
    button = `<button class="text-btn" type="button" data-action="issues-disconnect" data-value="${esc(r.source.id)}" title="Its to-dos stay">Disconnect</button>`
  }
  if (r.access !== 'ok') {
    const command = signInCommand(r, r.access)
    if (!r.source) button = ''
    more = `<p class="repo-help">Sign in to ${esc(r.host)} once. Paste this in a terminal, then come back:${r.access === 'missing' ? ' <span>(brew is for Mac; on Windows or Linux install the tool from its website first.)</span>' : ''}</p>
    <button class="command" type="button" data-action="copy-command" data-value="${esc(command)}" title="Copy"><code>${esc(command)}</code>${v.copied === command ? TICK : COPY}</button>
    <button class="link-btn" type="button" data-action="issues-look">I have signed in, check again</button>`
  }
  return `<li class="repo-row${r.source ? ' is-connected' : ''}">
  <span class="repo-mark">${r.source && !r.source.error ? TICK : r.provider ? siteIcon(r.provider) : REPO}</span>
  <span class="setting-text"><span class="setting-name">${esc(r.repo)}</span><span class="setting-hint${r.source?.error ? ' is-error' : ''}" title="${esc(where)}">${esc(state)}</span></span>
  ${button}${more ? `<div class="repo-more">${more}</div>` : ''}
</li>`
}

/** The repositories to pick from, and a field for one that is not open in Orca. */
export function reposHtml(v: RepoView, ago: (at: number) => string): string {
  const list = v.repos === null
    ? v.error
      ? `<p class="setup-note is-error">${esc(v.error)} <button class="link-btn" type="button" data-action="issues-look">Try again</button></p>`
      : '<p class="setup-note" role="status">Looking for your projects in Orca…</p>'
    : v.repos.length
      ? `<ul class="repo-list">${v.repos.map((r) => repoRow(r, v, ago)).join('')}</ul>`
      : '<p class="setup-note">No project with a GitHub or GitLab address is open in Orca yet.</p>'
  const without = v.without.length ? `<p class="setup-note">Not on GitHub or GitLab: ${v.without.map(esc).join(', ')}.</p>` : ''
  return `${list}${without}
<label class="field-label" for="i-url">Another repository</label>
<div class="field-row"><input id="i-url" class="field" autocomplete="off" spellcheck="false" placeholder="owner/repo, or its address" maxlength="300"${v.busy ? ' disabled' : ''} /><button class="start-btn is-plain" type="button" data-action="issues-connect-url"${v.busy ? ' disabled' : ''}>${v.busy === 'url' ? 'Reading…' : 'Connect'}</button></div>`
}

export const issuesPageHtml = (nav: string, v: RepoView, ago: (at: number) => string): string => `${nav}
<h1 class="page-title">Issues</h1>
<p class="connect-lead">Open issues become to-dos in their project and follow every change there within about half a minute. Nothing changes on GitHub or GitLab unless you press a button that says so.</p>
${reposHtml(v, ago)}`

// ── Setup ──

export const SETUP_STEPS = ['You', 'Issues', 'Look', 'Agent'] as const
export type SetupView = { step: number; people: People; repos: RepoView; look: Look; icons: Icons; agent: string; agents: readonly { value: string; label: string }[]; connected: number }

function setupStep(v: SetupView, ago: (at: number) => string): { title: string; lead: string; body: string } {
  if (v.step === 0) {
    const found = v.people.logins.length ? `<p class="setup-note">Signed in as ${v.people.logins.map(esc).join(', ')}. Issues given to that login show as yours.</p>` : ''
    return {
      title: 'Welcome aboard. What should we call you?',
      lead: 'So a to-do can be yours, and not only an agent’s.',
      body: `<label class="field-label" for="i-me">Your name</label><input id="i-me" class="field" autocomplete="off" maxlength="60" placeholder="Your name" value="${esc(v.people.me)}" />${found}<p class="setup-note">Already using it on another computer? <button class="link-btn" type="button" data-action="share">Bring its to-dos here</button></p>`
    }
  }
  if (v.step === 1) {
    return {
      title: 'Bring in your issues',
      lead: 'Pick a project. Its open GitHub or GitLab issues become to-dos here. Reading them changes nothing there.',
      body: reposHtml(v.repos, ago)
    }
  }
  if (v.step === 2) {
    return {
      title: 'Choose how it looks',
      lead: 'Each follows Orca’s light and dark.',
      body: `<h2 class="field-label">Colours</h2>${lookChoicesHtml(v.look)}<h2 class="field-label">Icons</h2>${iconChoicesHtml(v.icons)}`
    }
  }
  return {
    title: 'Which agent do you use most?',
    lead: 'It is picked for you when you press Start on a to-do. You can change it each time.',
    body: `<div class="choices is-list" role="radiogroup" aria-label="Agent">${v.agents.map((a) => choice('set-agent', a.value, a.value === v.agent, `<span class="choice-name">${esc(a.label)}</span>`)).join('')}</div>`
  }
}

/** One short step at a time; every step can be skipped, and each choice is kept as it is made. */
export function setupHtml(v: SetupView, ago: (at: number) => string): string {
  const { title, lead, body } = setupStep(v, ago)
  const last = v.step === SETUP_STEPS.length - 1
  const dots = SETUP_STEPS.map((name, i) => `<li class="${i === v.step ? 'is-now' : i < v.step ? 'is-past' : ''}"${i === v.step ? ' aria-current="step"' : ''}><button type="button" data-action="setup-step" data-value="${i}">${name}</button></li>`).join('')
  return `<div class="setup">
<div class="setup-head">${MARK}<span class="setup-brand">Captain Kanban</span><button class="text-btn" type="button" data-action="setup-done">Skip setup</button></div>
<ol class="setup-steps">${dots}</ol>
<h1 class="setup-title">${title}</h1>
<p class="setup-lead">${lead}</p>
<div class="setup-body">${body}</div>
<div class="setup-foot">${v.step ? '<button class="text-btn" type="button" data-action="setup-back">Back</button>' : '<span></span>'}<button class="start-btn is-main" type="button" data-action="${last ? 'setup-done' : 'setup-next'}">${last ? 'Open my to-dos' : v.step === 1 && !v.connected ? 'Not now' : 'Next'}</button></div>
</div>`
}

// ── Your computers ──

/** `share`: null while off, undefined while asking. */
export type ShareView = {
  share: { name: string; folder: string } | null | undefined
  name: string
  places: readonly { label: string; folder: string; computers: readonly string[] }[]
  state: ShareState
  busy: boolean
}
const COMPUTER = icon('<rect class="can-fill" x="2" y="3" width="12" height="8" rx="1.5"/><path d="M5.5 13.5h5"/>')

function shareOnHtml(v: ShareView, share: { name: string; folder: string }, ago: (at: number) => string): string {
  const row = (name: string, hint: string): string => `<li class="repo-row"><span class="repo-mark">${COMPUTER}</span><span class="setting-text"><span class="setting-name">${esc(name)}</span><span class="setting-hint">${esc(hint)}</span></span></li>`
  const peers = v.state.peers.map((p) => row(p.name, `Last change ${ago(p.at)}`)).join('')
  const alone = peers ? '' : '<p class="setup-note">No other computer here yet. On the other one, open Captain Kanban, then Settings › Your computers, and choose the same folder.</p>'
  return `<ul class="repo-list">${row(share.name, 'This computer')}${peers}</ul>${alone}
${v.state.error ? `<p class="setup-note is-error" role="alert">${esc(v.state.error)}</p>` : ''}
<p class="setup-note">Folder: <span class="share-path">${esc(share.folder)}</span></p>
<div class="share-actions"><button class="start-btn is-plain" type="button" data-action="share-now"${v.busy ? ' disabled' : ''}>${v.busy ? 'Syncing…' : 'Sync now'}</button><button class="text-btn" type="button" data-action="share-stop" title="Your to-dos stay on this computer"${v.busy ? ' disabled' : ''}>Stop on this computer</button></div>`
}

function shareOffHtml(v: ShareView): string {
  const places = v.places.map((p) => `<li class="repo-row"><span class="repo-mark">${COMPUTER}</span><span class="setting-text"><span class="setting-name">${esc(p.label)}</span><span class="setting-hint" title="${esc(p.folder)}">${p.computers.length ? `Already used by ${esc(p.computers.join(', '))}` : 'A Captain Kanban folder'}</span></span><button class="start-btn is-plain" type="button" data-action="share-start" data-value="${esc(p.folder)}"${v.busy ? ' disabled' : ''}>${v.busy ? 'Syncing…' : 'Use this'}</button></li>`).join('')
  return `${places ? `<ul class="repo-list">${places}</ul>` : ''}
<label class="field-label" for="i-share">${places ? 'Another folder' : 'A folder both computers have'}</label>
<div class="field-row"><input id="i-share" class="field" autocomplete="off" spellcheck="false" placeholder="~/Dropbox/Captain Kanban" maxlength="500"${v.busy ? ' disabled' : ''} /><button class="start-btn is-plain" type="button" data-action="share-start-path"${v.busy ? ' disabled' : ''}>Use this</button></div>
<p class="setup-note">To-dos already on both computers are put together; nothing is replaced. Anyone who can open that folder can read them.</p>`
}

export const sharePageHtml = (nav: string, v: ShareView, ago: (at: number) => string): string => `${nav}
<h1 class="page-title">Your computers</h1>
<p class="connect-lead">Have the same to-dos on each computer. They go through a folder you already keep in sync, such as Dropbox or iCloud Drive. Choose the same one on each.</p>
${v.share === undefined ? '<p class="setup-note" role="status">Looking for your synced folders…</p>' : v.share ? shareOnHtml(v, v.share, ago) : shareOffHtml(v)}`

// ── Your phone ──

/** `on` is undefined while asking; `url` is null while the page is not open. */
export type PhoneView = { on: boolean | undefined; url: string | null; error: string | null; busy: boolean; copied: boolean }

function phoneOnHtml(v: PhoneView): string {
  const off = v.busy ? ' disabled' : ''
  const link = v.url
    ? `<div class="phone-link">${qrSvg(v.url)}<ol class="phone-steps"><li>On your phone, open Tailscale and connect.</li><li>Point the camera at this code and open the link.</li><li>To keep it, use Share › Add to Home Screen.</li></ol></div>
<div class="share-actions"><button class="start-btn is-plain" type="button" data-action="phone-copy">${v.copied ? 'Copied' : 'Copy the link'}</button><button class="text-btn" type="button" data-action="phone-renew" title="The old link stops working"${off}>New link</button><button class="text-btn" type="button" data-action="phone-stop"${off}>Turn off</button></div>
<p class="setup-note">Anyone on your Tailscale network who has this link can read and change your to-dos, so keep it to yourself. If it gets out, press New link.</p>`
    : `<div class="share-actions"><button class="text-btn" type="button" data-action="phone-stop"${off}>Turn off</button></div>`
  return `${v.error ? `<p class="setup-note is-error" role="alert">${esc(v.error)}</p>` : ''}${link}`
}

/** `computer` is the one these settings change; `others` are those it shares its to-dos with. */
export const phonePageHtml = (nav: string, v: PhoneView, computer = '', others: readonly string[] = []): string => `${nav}
<h1 class="page-title">Your phone</h1>
${computer ? `<p class="on-computer">${COMPUTER}<span>For <b>${esc(computer)}</b>${others.length ? `. To use ${esc(others.join(' or '))} instead, turn it on in Orca on that computer itself` : ', this computer'}.</span></p>\n` : ''}<p class="connect-lead">Orca’s phone app does not show plugins, so this computer can open the board as a small web page for your phone. It works while this computer is awake with Orca open.</p>
${v.on === undefined ? '<p class="setup-note" role="status">Looking…</p>' : v.on ? phoneOnHtml(v) : `<p class="setup-note">It goes through Tailscale, a free app that joins your own devices privately. Have it on this computer and on your phone, signed in to the same account. Nothing is put on the internet.</p>
<div class="share-actions"><button class="start-btn is-main" type="button" data-action="phone-start"${v.busy ? ' disabled' : ''}>${v.busy ? 'Opening…' : 'Turn on'}</button></div>`}`

// ── People ──

/** Round marks for who has it, at most three; empty for nobody. */
export function whoHtml(todo: Todo, people: People): string {
  const list = todo.assignees ?? []
  if (!list.length) return ''
  const names = list.map((a) => personName(people, a))
  const marks = names.slice(0, 3).map((n, i) => `<span class="who${isMe(people, list[i]) ? ' is-me' : ''}">${esc(initials(n))}</span>`).join('')
  return `<span class="whos" title="Given to ${esc(names.join(', '))}">${marks}${names.length > 3 ? `<span class="who">+${names.length - 3}</span>` : ''}</span>`
}

/** The people on a to-do, and who can be added with one click. */
export function detailsPeopleHtml(todo: Todo, people: People, todos: readonly Todo[]): string {
  const given = (todo.assignees ?? [])
    .map((a) => {
      const name = personName(people, a)
      return `<span class="person"><span class="who${isMe(people, a) ? ' is-me' : ''}">${esc(initials(name))}</span><span title="${esc(a)}">${esc(name)}</span><button class="label-x" type="button" data-action="person-remove" data-value="${esc(a)}" aria-label="Take ${esc(name)} off">${X}</button></span>`
    })
    .join('')
  const add = peopleToAdd(people, todos, todo)
    .slice(0, 5)
    .map((p) => {
      const me = isMe(people, p.login)
      return `<button class="person-add" type="button" data-action="person-add" data-value="${esc(p.login)}" title="Give it to ${esc(p.name)}">+ ${me ? 'Me' : esc(p.name)}</button>`
    })
    .join('')
  return `${given}${add}`
}

/** "Mine" beside the priority filter; without a name it asks for one. */
export const mineHtml = (on: boolean, todos: readonly Todo[], people: People): string => {
  const n = todos.filter((t) => t.status !== 'done' && isMine(people, t)).length
  return `<button class="mine-btn${on ? ' is-on' : ''}" type="button" aria-pressed="${on}" data-action="mine" title="${on ? 'Show everyone’s' : 'Only what is given to me'}">${PERSON_ICON}Mine${n ? `<span class="n">${n}</span>` : ''}</button>`
}

// ── A to-do's issue ──

/** What can be sent to an issue, each behind a second click. */
export type IssueAction = 'close' | 'reopen' | 'assign' | 'comment'
export type IssueView = { source: IssueSource; item: IssueItem; confirming: IssueAction | null; busy: boolean }

/** What the to-do and its issue hold differently, with a two-click button for each change to send. */
export function detailsIssueHtml(todo: Todo, v: IssueView | null): string {
  if (!v) return ''
  const { source, item } = v
  const site = PROVIDER_NAME[source.provider]
  const name = `${source.path.slice(source.path.lastIndexOf('/') + 1)}#${item.number}`
  const url = `${issuesUrl(source)}/${item.number}`
  const given = todo.assignees ?? []
  const people = given.length !== item.assignees.length || given.some((g) => !item.assignees.some((a) => a.toLowerCase() === g.toLowerCase()))
  const ask = (what: 'close' | 'reopen' | 'assign', label: string, question: string, yes: string): string =>
    v.confirming === what
      ? `<span class="issue-ask"><span>${question}</span><button class="start-btn is-plain" type="button" data-action="issue-${what}"${v.busy ? ' disabled' : ''}>${v.busy ? 'Sending…' : yes}</button><button class="text-btn" type="button" data-action="issue-cancel"${v.busy ? ' disabled' : ''}>Cancel</button></span>`
      : `<button class="link-btn" type="button" data-action="issue-ask" data-value="${what}">${label}</button>`
  const actions = [
    todo.status === 'done' && item.state === 'open' ? ask('close', `Close it on ${site} too`, `Close ${esc(name)} on ${site}?`, 'Close issue') : '',
    todo.status !== 'done' && item.state === 'closed' ? ask('reopen', `Reopen it on ${site}`, `Reopen ${esc(name)} on ${site}?`, 'Reopen issue') : '',
    people && item.state === 'open'
      ? ask('assign', `Send people to ${site}`, given.length ? `Give ${esc(name)} to ${given.map(esc).join(', ')} on ${site}?` : `Take everyone off ${esc(name)} on ${site}?`, 'Send')
      : ''
  ].join('')
  return `<span class="issue-line"><button class="link-chip" type="button" data-action="link" data-href="${esc(url)}" title="Open on ${site}">${ISSUES_ICON}<span>${esc(name)}</span></button><span class="issue-state">${site} · ${item.state}</span></span>${actions}`
}

/** For a to-do without an issue: makes one in each repository of its project. `confirming`: the source asked about. */
export function newIssueHtml(homes: readonly IssueSource[], confirming: string | null, busy: boolean): string {
  return homes
    .map((s) => {
      const where = `${esc(s.path)} on ${PROVIDER_NAME[s.provider]}`
      return confirming === s.id
        ? `<span class="issue-ask"><span>Make an issue in ${where}, with this title and description? Everyone who can see that repository’s issues can read it.</span><button class="start-btn is-plain" type="button" data-action="issue-create" data-value="${esc(s.id)}"${busy ? ' disabled' : ''}>${busy ? 'Sending…' : 'Create issue'}</button><button class="text-btn" type="button" data-action="issue-cancel"${busy ? ' disabled' : ''}>Cancel</button></span>`
        : `<button class="link-btn" type="button" data-action="issue-ask" data-value="create" data-id="${esc(s.id)}"${busy ? ' disabled' : ''}>Make it an issue in ${where}</button>`
    })
    .join('')
}

/** The buttons under the comment field. `words`: whether anything is written. */
export function replyActionsHtml(v: IssueView | null, words: boolean): string {
  if (!v) return ''
  const site = PROVIDER_NAME[v.source.provider]
  if (v.confirming !== 'comment') return `<button class="start-btn is-plain" type="button" data-action="issue-ask" data-value="comment"${words && !v.busy ? '' : ' disabled'}>Comment</button>`
  return `<span class="issue-ask"><span>Post this on ${site}, under your name there?</span><button class="start-btn is-plain" type="button" data-action="issue-comment"${v.busy || !words ? ' disabled' : ''}>${v.busy ? 'Sending…' : 'Post comment'}</button><button class="text-btn" type="button" data-action="issue-cancel"${v.busy ? ' disabled' : ''}>Cancel</button></span>`
}

/** An issue's comments as last read; `list` null while the first read runs. */
export type CommentsView = { list: IssueComment[] | null; error: string | null }

/** The issue's comments, oldest first; the field to write one is beside them in the details. `body`: renders one as markdown that runs nothing. */
export function commentsHtml(v: IssueView | null, c: CommentsView | null, body: (markdown: string) => string, ago: (at: number) => string): string {
  if (!v || !c) return ''
  const site = PROVIDER_NAME[v.source.provider]
  const url = `${issuesUrl(v.source)}/${v.item.number}`
  const reply = `<button class="link-btn" type="button" data-action="link" data-href="${esc(url)}">Open on ${site}</button>`
  const count = c.list?.length ? ` <span class="n">${c.list.length}</span>` : ''
  const rows = (c.list ?? [])
    .map((m) => `<li class="comment"><div class="comment-by"><b>${esc(m.author)}</b><span>${esc(ago(m.at))}</span></div><div class="md">${body(m.body)}</div></li>`)
    .join('')
  const note = c.error ? `Comments not read: ${esc(c.error)}` : c.list === null ? 'Reading the comments…' : c.list.length ? '' : 'No comments yet.'
  return `<h2 class="d-section comments-head">Comments on ${site}${count}${reply}</h2>${note ? `<p class="comment-note">${note}</p>` : ''}${rows ? `<ol class="comments">${rows}</ol>` : ''}`
}
