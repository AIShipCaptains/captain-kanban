// The board's columns: which are shown and what each is called. An open to-do is never left in a hidden one; done ones stay done.
import { STATUSES, type Status, type Todo } from './model'

/** Storage key of `Columns`. */
export const COLUMNS_KEY = 'columns'
export const COLUMN_NAME_MAX = 24

/** `names`: only the renamed ones. */
export type Columns = { hidden: Status[]; names: Partial<Record<Status, string>> }

/** One open column always shows. */
export function parseColumns(value: unknown): Columns {
  const r = typeof value === 'object' && value !== null && !Array.isArray(value) ? (value as Record<string, unknown>) : {}
  const asked: readonly unknown[] = Array.isArray(r.hidden) ? r.hidden : []
  const hidden = STATUSES.filter((s) => asked.includes(s))
  const given = typeof r.names === 'object' && r.names !== null ? (r.names as Record<string, unknown>) : {}
  const names: Columns['names'] = {}
  for (const s of STATUSES) {
    const name = given[s]
    const clean = typeof name === 'string' ? name.replace(/\s+/g, ' ').trim().slice(0, COLUMN_NAME_MAX) : ''
    if (clean) names[s] = clean
  }
  return { hidden: STATUSES.some((s) => s !== 'done' && !hidden.includes(s)) ? hidden : hidden.filter((s) => s !== 'ready'), names }
}

export const isShown = (columns: Columns, status: Status): boolean => !columns.hidden.includes(status)

/** Where a to-do of `status` goes: its own column, else the nearest shown one before it, else after it; never Done. A done one stays. */
export function landing(columns: Columns, status: Status): Status {
  if (status === 'done' || isShown(columns, status)) return status
  const at = STATUSES.indexOf(status)
  const open = STATUSES.filter((s) => s !== 'done' && isShown(columns, s))
  return open.filter((s) => STATUSES.indexOf(s) < at).pop() ?? open[0] ?? status
}

/** Every to-do in a shown column; the same list when none had to move. */
export function landTodos(todos: Todo[], columns: Columns): Todo[] {
  const strays = (t: Todo): boolean => landing(columns, t.status) !== t.status
  return todos.some(strays) ? todos.map((t) => (strays(t) ? { ...t, status: landing(columns, t.status) } : t)) : todos
}
