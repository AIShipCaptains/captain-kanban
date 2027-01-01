// GitHub and GitLab issues, Node side: runs git, gh and glab with the sign-in the person already has. No token is read, kept or logged.
import { execFile } from 'node:child_process'
import type { Person } from './people'
import { parseComments, parseIssue, plainText, TOOL, type Access, type Issue, type IssueComment, type Provider, type Remote } from './issues'

export type Ran = { ok: boolean; missing: boolean; out: string; err: string }
/** `input`: what the tool reads on its standard input. */
export type Runner = (tool: string, args: readonly string[], input?: string) => Promise<Ran>

/** An app opened from the Dock misses the folders a shell adds; these are where the tools usually are. */
const FOLDERS = ['/Applications/Orca.app/Contents/Resources/bin', '/opt/homebrew/bin', '/usr/local/bin', '/usr/bin', '/bin', '/home/linuxbrew/.linuxbrew/bin']
const TIMEOUT_MS = 30_000

const runTool: Runner = (tool, args, input) =>
  new Promise((resolve) => {
    const separator = process.platform === 'win32' ? ';' : ':'
    const path = process.platform === 'win32' ? process.env.PATH : [process.env.PATH, ...FOLDERS].filter(Boolean).join(separator)
    // Never a shell: every argument is passed as it is.
    const child = execFile(
      tool,
      [...args],
      { timeout: TIMEOUT_MS, maxBuffer: 32 * 1024 * 1024, env: { ...process.env, PATH: path, GH_PROMPT_DISABLED: '1', NO_PROMPT: '1', NO_COLOR: '1' } },
      (error, out, err) => resolve({ ok: !error, missing: error?.code === 'ENOENT', out: String(out), err: String(err) })
    )
    if (input === undefined) return
    // A tool that is missing or stops early closes its end; the callback above says why.
    child.stdin?.on('error', () => undefined)
    child.stdin?.end(input)
  })

/** Replaced in tests. */
export const tools: { run: Runner } = { run: runTool }

/** `origin`, else the first remote; null outside a git repository. */
export async function remoteOf(path: string): Promise<string | null> {
  const origin = await tools.run('git', ['-C', path, 'remote', 'get-url', 'origin'])
  if (origin.ok && origin.out.trim()) return origin.out.trim()
  const names = await tools.run('git', ['-C', path, 'remote'])
  const first = names.ok ? names.out.trim().split('\n')[0]?.trim() : ''
  if (!first || first.startsWith('-')) return null
  const url = await tools.run('git', ['-C', path, 'remote', 'get-url', first])
  return url.ok ? url.out.trim() || null : null
}

export async function accessTo(provider: Provider, host: string): Promise<Access> {
  const ran = await tools.run(TOOL[provider], ['auth', 'status', '--hostname', host])
  return ran.missing ? 'missing' : ran.ok ? 'ok' : 'signed-out'
}

const failed = (r: Remote, ran: Ran): Error => {
  const tool = TOOL[r.provider]
  const said = `${ran.err}\n${ran.out}`
  const why = ran.missing
    ? `${tool} is not installed`
    : /\b401\b|auth login|not logged in|authentication/i.test(said)
      ? `${tool} is not signed in to ${r.host}`
      : /\b(404|410)\b|issues (are|has been) disabled/i.test(said)
        ? `${r.path} was not found, or its issues are off or closed to you`
        : /\b403\b/.test(said)
          ? `${r.host} refused: your sign-in may not allow this, or its hourly limit is used up`
          : `${r.host} did not answer`
  return new Error(why)
}

const base = (r: Remote): string => (r.provider === 'github' ? `repos/${r.path}` : `projects/${encodeURIComponent(r.path)}`)

async function api(r: Remote, args: readonly string[], input?: string): Promise<unknown> {
  const ran = await tools.run(TOOL[r.provider], ['api', '--hostname', r.host, ...args], input)
  if (!ran.ok) throw failed(r, ran)
  try {
    return JSON.parse(ran.out)
  } catch {
    throw new Error(`${r.host} gave an answer Captain Kanban cannot read`)
  }
}

const PAGE = 100
const PAGES = 5

/** The open issues, newest first, at most PAGES pages. */
export async function openIssues(r: Remote): Promise<{ issues: Issue[]; truncated: boolean }> {
  const issues: Issue[] = []
  for (let page = 1; page <= PAGES; page++) {
    const answer = await api(r, [`${base(r)}/issues?state=${r.provider === 'github' ? 'open' : 'opened'}&per_page=${PAGE}&page=${page}`])
    if (!Array.isArray(answer)) throw new Error(`${r.host} gave an answer Captain Kanban cannot read`)
    issues.push(...answer.flatMap((v) => parseIssue(r.provider, v) ?? []))
    if (answer.length < PAGE) return { issues, truncated: false }
  }
  return { issues, truncated: true }
}

/** Every issue, open or closed, changed at `since` (an ISO time) or later; null when there are more than one page. */
export async function changedIssues(r: Remote, since: string): Promise<Issue[] | null> {
  const from = encodeURIComponent(since)
  const answer = await api(r, [`${base(r)}/issues?state=all&${r.provider === 'github' ? 'since' : 'updated_after'}=${from}&per_page=${PAGE}`])
  if (!Array.isArray(answer)) throw new Error(`${r.host} gave an answer Captain Kanban cannot read`)
  return answer.length < PAGE ? answer.flatMap((v) => parseIssue(r.provider, v) ?? []) : null
}

/** An issue's comments, oldest first: the first 100 on GitHub, the newest 100 notes on GitLab. */
export async function commentsOf(r: Remote, number: number): Promise<IssueComment[]> {
  const path = r.provider === 'github' ? 'comments?' : 'notes?sort=desc&order_by=created_at&'
  return parseComments(r.provider, await api(r, [`${base(r)}/issues/${number}/${path}per_page=${PAGE}`]))
}

/** One issue, or null when it cannot be read any more. */
export const oneIssue = (r: Remote, number: number): Promise<Issue | null> =>
  api(r, [`${base(r)}/issues/${number}`]).then(
    (v) => parseIssue(r.provider, v),
    () => null
  )

/** Closes an issue; only ever run for a click on Close issue. */
export async function closeIssue(r: Remote, number: number): Promise<void> {
  const change = r.provider === 'github' ? ['--method', 'PATCH', '-f', 'state=closed'] : ['--method', 'PUT', '-f', 'state_event=close']
  await api(r, [`${base(r)}/issues/${number}`, ...change])
}

/** Reopens an issue; only ever run for a confirmed click. */
export async function reopenIssue(r: Remote, number: number): Promise<void> {
  const change = r.provider === 'github' ? ['--method', 'PATCH', '-f', 'state=open'] : ['--method', 'PUT', '-f', 'state_event=reopen']
  await api(r, [`${base(r)}/issues/${number}`, ...change])
}

/** Sends words as JSON on standard input: nothing in them is read as an option or an array, and no other program sees them in the command line. */
async function post(r: Remote, path: string, body: Record<string, string>): Promise<unknown> {
  try {
    return await api(r, [`${base(r)}/${path}`, '--method', 'POST', '-H', 'Content-Type: application/json', '--input', '-'], JSON.stringify(body))
  } catch (error) {
    // It may have arrived though no answer came back; sending again would make a second one.
    if (error instanceof Error && /did not answer$|cannot read$/.test(error.message)) throw new Error(`${error.message}. Look there before you send it again: it may have arrived`)
    throw error
  }
}

/** Writes a comment; only ever run for a confirmed click. */
export async function commentOn(r: Remote, number: number, words: string): Promise<void> {
  await post(r, `issues/${number}/${r.provider === 'github' ? 'comments' : 'notes'}`, { body: plainText(r.provider, words) })
}

/** Makes an issue and answers it; only ever run for a confirmed click. */
export async function createIssue(r: Remote, title: string, description: string): Promise<Issue> {
  const body = plainText(r.provider, description)
  const made = parseIssue(r.provider, await post(r, 'issues', r.provider === 'github' ? { title, body } : { title, description: body }))
  if (!made) throw new Error(`${r.host} gave an answer Captain Kanban cannot read. Look there before you send it again: it may have arrived`)
  return made
}

const person = (provider: Provider, v: unknown): Person[] => {
  const u = typeof v === 'object' && v !== null ? (v as Record<string, unknown>) : {}
  const login = provider === 'github' ? u.login : u.username
  return typeof login === 'string' && login ? [{ login, name: typeof u.name === 'string' && u.name.trim() ? u.name.trim() : login }] : []
}

/** Who can be given an issue there. */
export async function peopleOf(r: Remote): Promise<Person[]> {
  const answer = await api(r, [`${base(r)}/${r.provider === 'github' ? 'assignees' : 'members/all'}?per_page=${PAGE}`])
  return Array.isArray(answer) ? answer.flatMap((v) => person(r.provider, v)) : []
}

/** Who the tool is signed in as. */
export async function whoAmI(r: Pick<Remote, 'provider' | 'host'>): Promise<Person | null> {
  return person(r.provider, await api({ ...r, path: '' }, ['user']).catch(() => null))[0] ?? null
}

/** Gives an issue to these people and answers it as it then is; only ever run for a confirmed click. */
export async function assignIssue(r: Remote, number: number, logins: readonly string[]): Promise<Issue | null> {
  if (r.provider === 'github') {
    const list = logins.length ? logins.flatMap((l) => ['-f', `assignees[]=${l}`]) : ['-F', 'assignees[]']
    return parseIssue(r.provider, await api(r, [`${base(r)}/issues/${number}`, '--method', 'PATCH', ...list]))
  }
  const members = await api(r, [`${base(r)}/members/all?per_page=${PAGE}`])
  const ids = logins.map((login) => {
    const found = (Array.isArray(members) ? members : []).find((m) => m?.username === login)
    if (!found) throw new Error(`${login} is not a member of ${r.path}`)
    return found.id as number
  })
  return parseIssue(r.provider, await api(r, [`${base(r)}/issues/${number}?${ids.length ? ids.map((id) => `assignee_ids[]=${id}`).join('&') : 'assignee_ids=0'}`, '--method', 'PUT']))
}
