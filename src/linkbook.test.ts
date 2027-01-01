import { assert, test } from 'orca/testing'
import { groupLinks, moveLinks, parseLinks, placeOf, readUrl, splitLink, type SavedLink } from './linkbook'
import { linkFormHtml, linkRowHtml, linksBodyHtml, linksHeadHtml } from './ui/linkpane'

const link = (id: string, project: string | null, more: Partial<SavedLink> = {}): SavedLink => ({ id, project, url: `https://example.com/${id}`, title: '', createdAt: Number(id), updatedAt: 1, ...more })

test('an address: https added, a local one kept, and only web addresses without a sign-in', () => {
  assert.deepEqual(readUrl(' example.com/a '), { url: 'https://example.com/a' })
  assert.deepEqual(readUrl('localhost:3000'), { url: 'http://localhost:3000/' })
  assert.deepEqual(readUrl('http://127.0.0.1:8080/x'), { url: 'http://127.0.0.1:8080/x' })
  for (const bad of ['', 'two words', 'word', 'javascript:alert(1)', 'file:///etc/passwd', 'data:text/html,x', 'https://']) assert.equal(typeof readUrl(bad), 'string', bad)
  assert.match(String(readUrl('https://me:secret@example.com')), /holds a sign-in/)
})

test('a pasted line: the address, and the words around it as its name', () => {
  assert.deepEqual(splitLink('Staging site: https://s.example.com'), { address: 'https://s.example.com', title: 'Staging site' })
  assert.deepEqual(splitLink('example.com Docs'), { address: 'example.com', title: 'Docs' })
  assert.deepEqual(splitLink('[Board](https://example.com/b)'), { address: 'https://example.com/b', title: 'Board' })
  assert.equal(placeOf('https://www.example.com/docs/'), 'example.com/docs')
})

test('links stay with their project, and show by project', () => {
  const links = [link('3', 'Web'), link('1', 'api'), link('2', null), link('4', 'web')]
  assert.deepEqual(groupLinks(links, undefined).map((g) => [g.project, g.links.map((l) => l.id)]), [['api', ['1']], ['web', ['3', '4']], [null, ['2']]])
  assert.deepEqual(groupLinks(links, 'WEB')[0].links.map((l) => l.id), ['3', '4'])
  assert.deepEqual(groupLinks(links, null)[0].links.map((l) => l.id), ['2'])
  assert.deepEqual(moveLinks(links, 'web', 'Site', 9).map((l) => l.project), ['Site', 'api', null, 'Site'])
  assert.deepEqual(moveLinks(links, 'api', null, 9)[1].project, null)
  assert.deepEqual(parseLinks([{ id: 'a', url: 'javascript:alert(1)' }, { url: 'https://x.io' }, 3]), [])
})

test('the pane: names as text, a form that asks for the project only in all work', () => {
  const html = linkRowHtml(link('1', 'Web', { title: '<img src=x>' }))
  assert.ok(html.includes('&lt;img src=x&gt;') && !html.includes('<img'))
  assert.match(html, /href="https:\/\/example\.com\/1" target="_blank" rel="noreferrer noopener"/)
  assert.match(linksBodyHtml([], 'Web', ['Web'], null), /paste an address here/)
  assert.ok(!linksBodyHtml([], 'Web', ['Web'], 'new').includes('<select'))
  assert.match(linkFormHtml(null, null, ['Web', 'API'], true), /<option value="" selected>No project<\/option><option value="Web">Web/)
  assert.match(linkFormHtml(link('1', 'web'), 'web', ['Web'], false), /<option value="Web" selected>/)
  assert.match(linksHeadHtml(0, true), /aria-expanded="false" title="Show links"[^]*hidden>0</)
})
