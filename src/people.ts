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
