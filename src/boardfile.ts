// Keeps the empty files behind board tabs (`untitled.captain`) out of git, so nobody is asked whether to commit them.
import { appendFile, mkdir, readdir } from 'node:fs/promises'
import { readText } from './filesync'

/** A workspace as Orca lists it. */
type Row = { path: string; hostId: string | null }

/** Not `.captain` alone: that is the large view's folder, with its own .gitignore. */
const RULE = '?*.captain'
const NOTE = '# Captain Kanban: files that only open the board in a tab. Your to-dos are not in them.'

const isAbsolute = (path: string): boolean => /^([A-Za-z]:)?[\\/]/.test(path)
const from = (base: string, path: string): string => (isAbsolute(path) ? path : `${base}/${path}`)

/** The git folder that holds `root`'s `info/exclude`, shared by a repo's worktrees; null when `root` is not a checkout. */
async function gitFolder(root: string): Promise<string | null> {
  const main = `${root}/.git`
  if ((await readText(`${main}/HEAD`).catch(() => null)) !== null) return main
  // A worktree's `.git` is a file that names its folder in the main checkout.
  const named = /^gitdir: (.+)$/m.exec((await readText(main).catch(() => null)) ?? '')?.[1].trim()
  if (!named) return null
  const own = from(root, named)
  if ((await readText(`${own}/HEAD`)) === null) return null
  const common = (await readText(`${own}/commondir`))?.trim()
  return common ? from(own, common) : own
}

/** Adds the rule to this clone's own ignore list (`info/exclude`, never committed) when a board file is at the top of `root`. */
async function keepOut(root: string): Promise<boolean> {
  if (!(await readdir(root)).some((name) => name.length > '.captain'.length && name.endsWith('.captain'))) return false
  const git = await gitFolder(root)
  if (!git) return false
  const file = `${git}/info/exclude`
  const text = (await readText(file)) ?? ''
  if (!text.split(/\r?\n/).includes(RULE)) {
    await mkdir(`${git}/info`, { recursive: true })
    await appendFile(file, `${text && !text.endsWith('\n') ? '\n' : ''}${NOTE}\n${RULE}\n`)
  }
  return true
}

/** Call with every list of workspaces; looks at this computer's, one call at a time, each until its rule is in place. */
export function boardFiles(log: (text: string) => void): (rows: readonly Row[]) => Promise<void> {
  const settled = new Set<string>()
  let running: Promise<void> | null = null
  const look = async (rows: readonly Row[]): Promise<void> => {
    for (const { path, hostId } of rows) {
      const root = path.replace(/[\\/]+$/, '')
      if (!root || settled.has(root) || (hostId !== null && hostId !== 'local')) continue
      try {
        if (await keepOut(root)) settled.add(root)
      } catch (error) {
        // Left alone until the worker starts again: a folder that is gone or read-only would fail on every look.
        settled.add(root)
        log(`Could not keep board files out of git in ${root}: ${error instanceof Error ? error.message : String(error)}`)
      }
    }
  }
  return (rows) =>
    (running ??= look(rows).finally(() => {
      running = null
    }))
}
