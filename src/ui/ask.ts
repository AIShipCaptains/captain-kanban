// How a view talks to Orca, which refuses a view's messages past a limit (120 in 10 seconds).

/** Orca's own refusal: the message went nowhere, so sending it again cannot do anything twice. A worker's error is not one. */
const refused = (error: unknown): boolean => error instanceof Error && /too many panel requests/i.test(error.message)

const WAIT_MS = 2000
const LONGEST_MS = 10_000
const TRIES = 4

const sleep = (ms: number): Promise<void> => new Promise((resolve) => setTimeout(resolve, ms))

/** Sends each message; once one is refused, it and all later ones wait, in order, and go again. */
export function patient(wait: (ms: number) => Promise<void> = sleep): <T>(send: () => Promise<T>) => Promise<T> {
  let gate: Promise<void> | null = null
  return async (send) => {
    for (let tries = 1; ; tries++) {
      while (gate) await gate
      try {
        return await send()
      } catch (error) {
        if (!refused(error) || tries === TRIES) throw error
        const after = (error as { retryAfterMs?: unknown }).retryAfterMs
        gate ??= wait(typeof after === 'number' && after > 0 ? Math.min(after, LONGEST_MS) : WAIT_MS).then(() => {
          gate = null
        })
      }
    }
  }
}

/** Stored values as last read, each read again only once it is `stale`: a change to one need not read them all. */
export function kept<V>(read: (key: string) => Promise<V>): { get: (key: string) => Promise<V>; stale: (key?: string) => void } {
  const values = new Map<string, V>()
  // Counts changes, so a value that changed while it was being read is not kept.
  let changes = 0
  return {
    get: async (key) => {
      if (values.has(key)) return values.get(key) as V
      const before = changes
      const value = await read(key)
      if (before === changes) values.set(key, value)
      return value
    },
    stale: (key) => {
      changes++
      if (key === undefined) values.clear()
      else values.delete(key)
    }
  }
}
