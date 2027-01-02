// People a to-do can be given to: you and anyone else, by name or by GitHub or GitLab login.
import type { Todo } from './model'

/** Storage key of `People`. */
export const PEOPLE_KEY = 'people'
export const PERSON_MAX = 60

export type Person = { login: string; name: string }
/** `me`: your name; `logins`: what GitHub and GitLab call you; `list`: others met so far. */
export type People = { me: string; logins: string[]; list: Person[] }

export const cleanPerson = (value: unknown): string =>
  typeof value === 'string' ? value.replace(/\s+/g, ' ').replace(/^\s*@?\s*/, '').trim().slice(0, PERSON_MAX) : ''

const lower = (s: string): string => s.toLowerCase()

/** Cleaned, each once, at most 10. */
export function cleanPeople(values: readonly unknown[]): string[] {
  const out: string[] = []
  for (const v of values) {
    const name = cleanPerson(v)
    if (name && !out.some((o) => lower(o) === lower(name))) out.push(name)
  }
  return out.slice(0, 10)
}

export function parsePeople(value: unknown): People {
  const r = typeof value === 'object' && value !== null && !Array.isArray(value) ? (value as Record<string, unknown>) : {}
  const list = (Array.isArray(r.list) ? r.list : []).flatMap((v: unknown): Person[] => {
    const p = typeof v === 'object' && v !== null ? (v as Record<string, unknown>) : {}
    const login = cleanPerson(p.login)
    return login ? [{ login, name: cleanPerson(p.name) || login }] : []
  })
  return { me: cleanPerson(r.me), logins: cleanPeople(Array.isArray(r.logins) ? r.logins : []), list }
}

/** `more` joins `people`; a known login takes the newer name. */
export function addPeople(people: People, more: readonly Person[]): People {
  const byLogin = new Map(people.list.map((p) => [lower(p.login), p]))
  for (const p of more) {
    const login = cleanPerson(p.login)
    if (login) byLogin.set(lower(login), { login, name: cleanPerson(p.name) || login })
  }
  return { ...people, list: [...byLogin.values()].slice(0, 300) }
}

export const isMe = (people: People, who: string): boolean =>
  (people.me !== '' && lower(people.me) === lower(who)) || people.logins.some((l) => lower(l) === lower(who))

export const isMine = (people: People, todo: Todo): boolean => (todo.assignees ?? []).some((a) => isMe(people, a))

/** Whose to-dos show: `any`, `me`, `others` (not given to you), `nobody` or `person:<login>`. */
export type GivenFilter = string
export function matchesGiven(people: People, todo: Todo, given: GivenFilter): boolean {
  const names = todo.assignees ?? []
  if (given === 'any') return true
  if (given === 'me') return isMine(people, todo)
  if (given === 'others') return !isMine(people, todo)
  if (given === 'nobody') return names.length === 0
  return names.some((a) => lower(a) === lower(given.slice('person:'.length)))
}

/** How a person reads: your own name for you, else the name known for the login. */
export const personName = (people: People, who: string): string =>
  isMe(people, who) ? people.me || who : (people.list.find((p) => lower(p.login) === lower(who))?.name ?? who)

/** One or two letters for the round mark. */
export function initials(name: string): string {
  const words = name.split(/[\s._-]+/).filter(Boolean)
  const [first = '?', second = ''] = words
  return (words.length > 1 ? [...first][0] + [...second][0] : [...first].slice(0, 2).join('')).toUpperCase()
}

/** Who can still be given `todo`, you first. */
export function peopleToAdd(people: People, todos: readonly Todo[], todo: Todo): Person[] {
  const given = todo.assignees ?? []
  const seen = new Set(given.map(lower))
  const mine = isMine(people, todo)
  const out: Person[] = []
  const all = [...people.list, ...todos.flatMap((t) => (t.assignees ?? []).map((a) => ({ login: a, name: a })))]
  for (const p of all) {
    if (seen.has(lower(p.login)) || isMe(people, p.login)) continue
    seen.add(lower(p.login))
    out.push(p)
  }
  out.sort((a, b) => a.name.localeCompare(b.name))
  return mine || !(people.me || people.logins[0]) ? out : [{ login: people.logins[0] ?? people.me, name: people.me || people.logins[0] }, ...out]
}

/** Everyone known, you first. */
export const everyone = (people: People, todos: readonly Todo[]): Person[] => peopleToAdd(people, todos, { assignees: [] } as unknown as Todo)

/** How names are compared after an `@`: `@ana-silva` is Ana Silva. */
export const atKey = (s: string): string => s.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, '')
/** A name as one word, to stand after an `@`. */
export const atWord = (name: string): string => name.trim().replace(/\s+/g, '-').replace(/[^\p{L}\p{N}_.-]+/gu, '')
const AT = /^@([\p{L}\p{N}][\p{L}\p{N}_.-]*?)[.,;:!?]*$/u

/** Takes each `@name` that `find` knows out of the text; the others stay, such as `@media` in a title. */
export function pullNames(text: string, find: (key: string) => string | null): { text: string; found: string[] } {
  const found: string[] = []
  const words = text.split(/\s+/).filter((word) => {
    const key = atKey(AT.exec(word)?.[1] ?? '')
    const who = key ? find(key) : null
    if (who && !found.includes(who)) found.push(who)
    return !who
  })
  return { text: words.join(' ').trim(), found }
}

/** The login an `@name` stands for: a login or a name, `me`, or a first name only one person has. */
export function personAt(all: readonly Person[], people: People, key: string): string | null {
  const known = all.find((p) => atKey(p.login) === key || atKey(p.name) === key)
  if (known) return known.login
  if (key === 'me') return people.logins[0] ?? (people.me || null)
  const first = all.filter((p) => atKey(p.name.split(/\s+/)[0]) === key)
  return first.length === 1 ? first[0].login : null
}

/** The `@name` being typed just before the cursor, and where it starts; null when there is none. */
export function typingAt(value: string, caret: number): { from: number; typed: string } | null {
  const at = /(?:^|\s)@([^\s@]*)$/.exec(value.slice(0, caret))
  return at ? { from: caret - at[1].length - 1, typed: at[1] } : null
}
