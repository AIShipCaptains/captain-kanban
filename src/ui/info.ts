// The Info page: the version and its update check, where to get help, and who makes Captain Kanban.
import { ISSUES_PAGE, RELEASES_URL, SOURCE_URL } from '../version'
import { esc } from './html'
import { MARK } from './setup'
import { NEXT_ICON, settingsTabs, versionHtml, type VersionView } from './view'

const SITE = 'https://shipcaptains.ai'
export const CREDIT_URL = 'https://github.com/0xskars/todo-kanso'

/** Every address the page opens; each is fixed and carries nothing about the person or their to-dos. */
const MORE: readonly { name: string; hint: string; href: string }[] = [
  { name: 'The community', hint: 'For founders who built an app with AI and now run it, with engineers beside them.', href: `${SITE}/` },
  { name: 'Vibe code audit', hint: 'A senior analyst checks your live app, then fixes at a fixed price.', href: `${SITE}/vibe-code-audit/` },
  { name: 'Free tools', hint: 'Checklists, a design scanner and skills for your agent.', href: `${SITE}/free/` },
  { name: 'Guides', hint: 'Plain answers on running an app built with AI.', href: `${SITE}/blog/` }
]
const HELP: readonly { name: string; hint: string; href: string }[] = [
  { name: 'What’s new', hint: 'The latest release.', href: RELEASES_URL },
  { name: 'Report a problem', hint: 'Or ask for something, on GitHub.', href: ISSUES_PAGE },
  { name: 'Source code', hint: 'Free and open source, MIT licence.', href: SOURCE_URL }
]

const OUT = '<svg viewBox="0 0 16 16" aria-hidden="true"><path d="M6 4h6v6M12 4l-7.5 7.5"/></svg>'
const rows = (list: typeof MORE): string =>
  list
    .map(
      (l) =>
        `<a class="setting setting-link" href="${esc(l.href)}" data-action="link" data-href="${esc(l.href)}" title="${esc(l.href)}"><span class="setting-text"><span class="setting-name">${esc(l.name)}</span><span class="setting-hint">${esc(l.hint)}</span></span><span class="setting-value">${OUT}</span></a>`
    )
    .join('')

export function infoHtml(nav: string, version: VersionView): string {
  return `${nav}
${settingsTabs('info')}
<div class="settings info">
  <div class="info-head">${MARK}<h2 class="info-name">Captain Kanban</h2><p class="setting-hint">A to-do board for you and your agents, in Orca.</p></div>
  ${versionHtml(version)}
  <button class="setting setting-link" type="button" data-action="guide"><span class="setting-text"><span class="setting-name">Guide</span><span class="setting-hint">How it works, and instructions for your agent.</span></span><span class="setting-value">${NEXT_ICON}</span></button>
  ${rows(HELP)}
  <h2 class="info-h">Made by AI Ship Captains</h2>
  <p class="info-text">Build together. Ship for real. We help people who built an app with AI tools run it with real customers.</p>
  ${rows(MORE)}
  <p class="info-text info-credit">Based on <a class="link-btn" href="${CREDIT_URL}" data-action="link" data-href="${CREDIT_URL}">Todo Kanso</a> by 0xskars.</p>
</div>`
}
