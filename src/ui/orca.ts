// The plugin's own requests and storage, as the views use them: past Orca's limit they wait instead of failing.
import type { JsonValue } from 'orca'
import { patient } from './ask'

const send = patient()

export const request = (...args: Parameters<typeof orca.plugin.request>): Promise<JsonValue> => send(() => orca.plugin.request(...args)) as Promise<JsonValue>

export const storage = {
  get: (key: string): Promise<JsonValue | null> => send(() => orca.storage.get(key)),
  set: (key: string, value: JsonValue): Promise<void> => send(() => orca.storage.set(key, value)),
  delete: (key: string): Promise<void> => send(() => orca.storage.delete(key)),
  keys: (): Promise<string[]> => send(() => orca.storage.keys())
}
