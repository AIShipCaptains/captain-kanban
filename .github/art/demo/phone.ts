// Writes the phone page with demo data in place of the worker's answer: node phone.js > phone.html
import { phonePage } from '../../../src/phonepage'

const card = (ref: string, title: string, status: string, priority: string | null, size: string | null, project: string, assignees: string[] = []) => ({ id: ref, ref, title, status, priority, size: size && `Size ${size}`, tags: [], project, description: '', links: [], assignees, order: 0 })
const board = {
  columns: [['backlog', 'Backlog'], ['ready', 'Ready'], ['doing', 'In progress'], ['review', 'In review'], ['done', 'Done']].map(([status, name]) => ({ status, name })),
  projects: [{ name: 'Web', color: 'red', logo: null }, { name: 'API', color: 'yellow', logo: null }, { name: 'Docs', color: 'green', logo: null }],
  todos: [
    card('WEB-3', 'Fix flaky integration tests', 'ready', 'med', 'M', 'Web', ['ana', 'sam']),
    card('API-2', 'Pin Vitest until the spy fix lands', 'ready', 'low', 'XS', 'API', ['ana']),
    card('DOC-1', 'Write the getting-started guide', 'ready', 'med', 'S', 'Docs'),
    card('WEB-2', 'Ship dark mode', 'doing', 'high', 'L', 'Web')
  ]
}
const stub = `<script>window.fetch=async()=>new Response(${JSON.stringify(JSON.stringify(board))})</script>`
console.log(phonePage('demo', 'Mac Studio').replace('<head>', `<head>${stub}`))
