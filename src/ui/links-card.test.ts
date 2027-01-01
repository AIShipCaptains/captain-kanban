import { assert, test } from 'orca/testing'
import { cardText, issueLink, linkChip } from './links'

test('a link chip carries the mark of where it is kept, self-hosted GitLab too', () => {
  const gitlab = linkChip('https://git.acme.dev/team/web/-/issues/20', 'full')
  assert.match(gitlab, /site-mark.*m23\.6004.*team\/web#20/s)
  assert.match(linkChip('https://github.com/acme/web/issues/4', 'full'), /site-mark.*M12 \.297/s)
  assert.equal(linkChip('https://example.com/a', 'full').includes('site-mark'), false)
})

test('a card copies its issue’s number and name, else its own address', () => {
  const links = ['https://example.com', 'https://git.acme.dev/team/web/-/issues/20']
  assert.equal(issueLink(links)?.href, links[1])
  assert.equal(cardText({ ref: 'WEB-3', title: 'Fix login', links }), '#20 Fix login')
  assert.equal(cardText({ ref: 'WEB-3', title: 'Fix login', links: [] }), 'WEB-3 Fix login')
  assert.equal(issueLink([]), null)
})
