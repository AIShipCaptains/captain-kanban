import { assert, test } from 'orca/testing'
import { issueHomes, plainText, type IssueItem, type IssueSource } from '../issues'
import type { Todo } from '../model'
import { detailsIssueHtml, newIssueHtml, replyActionsHtml, type IssueAction } from './setup'

const source = (id: string, project: string, provider: 'github' | 'gitlab' = 'github'): IssueSource => ({ id, project, repo: id, provider, host: `${provider}.com`, path: `acme/${id}`, at: 0, error: null, open: 0, truncated: false })
const todo = (more: Partial<Todo> = {}): Todo => ({ id: 't', title: 'T', status: 'doing', project: 'Web', links: [], assignees: [], ...more }) as Todo
const item = (state: 'open' | 'closed'): IssueItem => ({ number: 4, state, title: '', body: '', assignees: [] })
const view = (state: 'open' | 'closed', confirming: IssueAction | null = null, busy = false) => ({ source: source('web', 'Web'), item: item(state), confirming, busy })

test('GitLab commands in words are only words, outside code', () => {
  const words = 'Hi\n/close\n  /assign @ana\n```\n/close\n```\na/b\n/ 2'
  assert.equal(plainText('github', words), words)
  assert.equal(plainText('gitlab', words), 'Hi\n\\/close\n  \\/assign @ana\n```\n/close\n```\na/b\n/ 2')
  assert.equal(plainText('gitlab', '```sh\n``` x\n/close\n```\n/close'), '```sh\n``` x\n/close\n```\n\\/close')
})

test('a to-do can become an issue only in its own project, while open and without an issue there', () => {
  const all = [source('web', 'web'), source('site', 'Web', 'gitlab'), source('api', 'API')]
  const ids = (t: Todo): string[] => issueHomes(t, all).map((s) => s.id)
  assert.deepEqual(ids(todo()), ['web', 'site'])
  assert.deepEqual(ids(todo({ links: ['https://github.com/acme/web/issues/9'] })), ['site'])
  assert.deepEqual(ids(todo({ status: 'done' })), [])
  assert.deepEqual(ids(todo({ project: null })), [])
})

test('each change asks first', () => {
  assert.equal(newIssueHtml([], null, false), '')
  const offer = newIssueHtml([source('web', 'Web'), source('site', 'Web', 'gitlab')], 'site', false)
  assert.match(offer, /data-action="issue-ask" data-value="create" data-id="web">Make it an issue in acme\/web on GitHub</)
  assert.match(offer, /in acme\/site on GitLab, with this title and description\?.*data-action="issue-create" data-value="site"/)
  assert.equal(offer.match(/data-action="issue-create"/g)?.length, 1)

  assert.match(detailsIssueHtml(todo(), view('closed')), /data-action="issue-ask" data-value="reopen">Reopen it on GitHub</)
  assert.match(detailsIssueHtml(todo(), view('closed', 'reopen')), /Reopen web#4 on GitHub\?.*data-action="issue-reopen"/)
  assert.ok(!detailsIssueHtml(todo(), view('open')).includes('reopen'))
  assert.ok(!detailsIssueHtml(todo({ status: 'done' }), view('closed')).includes('reopen'))

  assert.equal(replyActionsHtml(null, true), '')
  assert.match(replyActionsHtml(view('open'), false), /data-value="comment" disabled>Comment</)
  assert.match(replyActionsHtml(view('open'), true), /data-action="issue-ask" data-value="comment">Comment</)
  assert.match(replyActionsHtml(view('open', 'comment'), true), /Post this on GitHub.*data-action="issue-comment">Post comment</)
  assert.match(replyActionsHtml(view('open', 'comment', true), true), /disabled>Sending…</)
})
