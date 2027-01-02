// A door for tools outside Orca, such as the /captain-board skill: a small file left in the person's own folder asks to connect
// one repository, and the answer is written beside it. Connecting only reads issues; nothing else can be asked for here.
import { readdir, readFile, rename, rm, stat, writeFile } from 'node:fs/promises'
import { homedir } from 'node:os'

export const LOOK_IN_MS = 3_000
const NAME = /^([\w-]{1,60})\.json$/
const SIZE_MAX = 4_000
/** Asked while Orca was closed: still wanted the same day, not weeks later. */
const KEEP_MS = 24 * 60 * 60_000

export type Ask = { url: string; folder: string | null }
export type Answer = { ok: true; project: string; open: number } | { ok: false; error: string }

/** What a file asks for, or null when it is not a request. */
export function parseAsk(text: string): Ask | null {
  let data: unknown
  try {
    data = JSON.parse(text)
  } catch {
    return null
  }
  if (typeof data !== 'object' || data === null) return null
  const { url, folder } = data as Record<string, unknown>
  if (typeof url !== 'string' || !url.trim() || url.length > 500) return null
  return { url: url.trim(), folder: typeof folder === 'string' && folder ? folder.replace(/[\\/]+$/, '') : null }
}

export const askFolder = (): string => `${homedir()}/.captain-kanban/connect`

/** Answers each request once, even with two Captain Kanbans on one computer: whoever renames the file has it. */
export async function answerAsks(connect: (ask: Ask) => Promise<{ project: string; open: number }>, folder = askFolder()): Promise<number> {
  const entries = await readdir(folder, { withFileTypes: true }).catch(() => [])
  let count = 0
  for (const entry of entries) {
    const name = NAME.exec(entry.name)?.[1]
    if (!name || !entry.isFile()) continue
    const taken = `${folder}/${name}.taken`
    try {
      await rename(`${folder}/${entry.name}`, taken)
    } catch {
      continue
    }
    const { size, mtimeMs } = await stat(taken)
    const ask = size > SIZE_MAX ? null : parseAsk(await readFile(taken, 'utf8'))
    await rm(taken, { force: true })
    if (Date.now() - mtimeMs > KEEP_MS) continue
    let answer: Answer
    try {
      if (!ask) throw new Error('The request must be JSON with the repository’s url')
      answer = { ok: true, ...(await connect(ask)) }
    } catch (error) {
      answer = { ok: false, error: error instanceof Error ? error.message : String(error) }
    }
    await writeFile(`${folder}/${name}.answer`, `${JSON.stringify(answer)}\n`)
    count++
  }
  return count
}
