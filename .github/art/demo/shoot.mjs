// Drives headless Chrome over the DevTools protocol: captures the demo panel and board, then lays out the README and catalog images.
// node shoot.mjs captures <bundle dir> <captures dir> [scene…]   — each scene (or those named) in both themes, from the esbuild bundles of panel.ts and board.ts
// node shoot.mjs images <captures dir> <images dir>     — board-*.png and settings-*.png
// node shoot.mjs render <page.html[#hash]> <width> <height> <scale> <png>   — one art page, such as hero.html#dark or cover.html
import { spawn } from 'node:child_process'
import { mkdirSync, mkdtempSync, readFileSync, realpathSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { basename, dirname, join, relative, resolve } from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'

const CHROME = '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'
const here = dirname(fileURLToPath(import.meta.url))
const root = resolve(here, '../../..')
const THEMES = ['dark', 'light']
const PANEL = [420, 800]
/** The hero's and the cover's panels, taller than the composites' cards. */
const TALL = [420, 872]


const nextStep = (n) => async (tab) => {
  for (let i = 0; i < n; i++) await tab.click('[data-action="setup-next"]', `[data-action="setup-step"][data-value="${i + 1}"][aria-current], .setup-steps li:nth-child(${i + 2}).is-now`)
}
/** Each state as the page opens it (`ui`, `notesUi`: stored view state) and the clicks that follow. */
const SCENES = {
  'ck-setup-you': { page: 'panel', notesUi: { collapsed: true }, fresh: true, ready: '.setup', steps: nextStep(0) },
  'ck-setup-issues': { page: 'panel', notesUi: { collapsed: true }, fresh: true, ready: '.setup', steps: nextStep(1) },
  'ck-setup-look': { page: 'panel', notesUi: { collapsed: true }, fresh: true, ready: '.setup', steps: nextStep(2) },
  'ck-setup-agent': { page: 'panel', notesUi: { collapsed: true }, fresh: true, ready: '.setup', steps: nextStep(3) },
  'ck-setup-issues-300': { page: 'panel', notesUi: { collapsed: true }, size: [300, 800], fresh: true, access: 'missing', ready: '.setup', steps: nextStep(1) },
  'ck-list': { page: 'panel', notesUi: { collapsed: true }, ready: '.who' },
  'ck-list-300': { page: 'panel', notesUi: { collapsed: true }, size: [300, 800], ready: '.who' },
  'ck-list-orca': { page: 'panel', notesUi: { collapsed: true }, ui: { look: 'orca', icons: 'filled' }, ready: '.who' },
  'ck-mine': { page: 'panel', notesUi: { collapsed: true }, ready: '.who', steps: async (tab) => (await tab.click('.given-menu .menu-button', '.given-menu .menu-list'), tab.click('.given-menu [data-value="others"]', '.given-menu.is-on')) },
  'ck-answer': { page: 'board', size: [1280, 900], agents: 'on', bots: true, ready: '.run-chip', steps: async (tab) => (await tab.click('.card [data-action="answer"]', '.answer-pick'), tab.click('.answer-pick')) },
  'ck-person': { page: 'board', size: [1280, 800], bots: true, steps: async (tab) => (await tab.click('.card[data-drag-id="web-3"] .card-title', '#d-person-add'), tab.click('#d-person-add', '#d-person-menu .menu-item')) },
  'ck-hand': { page: 'board', size: [1280, 800], bots: true, steps: async (tab) => (await tab.click('.card[data-drag-id="web-3"] .card-title', '#d-bots .menu-button'), tab.click('#d-bots .menu-button', '#d-bots .menu-item')) },
  'ck-person-300': { page: 'panel', notesUi: { collapsed: true }, size: [300, 900], steps: async (tab) => (await openTodo(tab, 'web-3'), tab.click('#d-person-add', '#d-person-menu .menu-item')) },
  'ck-given': { page: 'board', size: [1280, 800], ready: '.who', steps: (tab) => tab.click('.given-menu .menu-button', '.given-menu .menu-list') },
  'ck-given-300': { page: 'panel', notesUi: { collapsed: true }, size: [300, 800], ready: '.who', steps: (tab) => tab.click('.given-menu .menu-button', '.given-menu .menu-list') },
  'ck-details': { page: 'panel', notesUi: { collapsed: true }, steps: async (tab) => (await openTodo(tab, 'web-3'), tab.click('[data-action="issue-ask"]', '.issue-ask')) },
  'ck-comments': { page: 'panel', notesUi: { collapsed: true }, size: [420, 1320], steps: (tab) => openTodo(tab, 'web-3') },
  'ck-reply': { page: 'panel', notesUi: { collapsed: true }, size: [420, 1350], steps: async (tab) => (await openTodo(tab, 'web-3'), await tab.click('#d-reply-text', '#d-reply-actions button'), await tab.type('Raised it to 60 s in #41, please try again.'), await tab.click('[data-value="comment"]:not([disabled])', '[data-action="issue-comment"]')) },
  'ck-reply-notes': { page: 'panel', notesUi: { collapsed: true }, ui: { look: 'notes' }, size: [420, 1350], steps: async (tab) => (await openTodo(tab, 'web-3'), await tab.click('#d-reply-text', '#d-reply-actions button'), await tab.type('Raised it to 60 s in #41, please try again.')) },
  'ck-reply-300': { page: 'panel', notesUi: { collapsed: true }, size: [300, 1500], steps: async (tab) => (await openTodo(tab, 'web-3'), await tab.click('#d-reply-text', '#d-reply-actions button'), await tab.type('Raised it to 60 s in #41.'), await tab.click('[data-value="comment"]:not([disabled])', '[data-action="issue-comment"]')) },
  'ck-new-issue': { page: 'panel', notesUi: { collapsed: true }, size: [420, 1000], steps: async (tab) => (await openTodo(tab, 'web-2'), await tab.click('[data-value="create"]', '[data-action="issue-create"]')) },
  'ck-follow': { page: 'panel', notesUi: { collapsed: true }, ui: { follow: true }, ready: '.is-following' },
  'ck-projects': { page: 'panel', notesUi: { collapsed: true }, size: [420, 1500], steps: openProjects },
  'ck-details-300': { page: 'panel', notesUi: { collapsed: true }, size: [300, 900], steps: (tab) => openTodo(tab, 'web-3') },
  'ck-issues': { page: 'panel', notesUi: { collapsed: true }, steps: (tab) => tab.click('[data-action="issues"]', '.repo-list') },
  'ck-settings': { page: 'panel', notesUi: { collapsed: true }, size: [420, 760], ui: { icons: 'bold' }, steps: (tab) => tab.click('[data-action="settings"]', '.settings') },
  'ck-board': { page: 'board', size: [1280, 800], scale: 1, ready: '.who' },
  'ck-board-notes': { page: 'board', size: [1280, 800], scale: 1, ui: { look: 'notes' }, ready: '.who' },
  'ck-board-tools': { page: 'board', size: [1280, 800], ready: '.who', steps: async (tab) => tab.hover('.card:has([data-href])') },
  'ck-list-notes': { page: 'panel', notesUi: { collapsed: true }, ui: { look: 'notes' }, ready: '.who' },
  'ck-phone': { page: 'panel', notesUi: { collapsed: true }, size: [420, 900], phone: true, steps: async (tab) => (await tab.click('[data-action="settings"]', '.settings'), tab.click('[data-action="phone"]', '.qr')) },
  'ck-board-orca': { page: 'board', size: [1280, 800], scale: 1, ui: { look: 'orca', icons: 'filled' }, ready: '.who' },
  'ck-columns': { page: 'panel', notesUi: { collapsed: true }, size: [420, 760], columns: { hidden: ['ready'], names: { doing: 'At sea' } }, steps: (tab) => openSettings(tab, 'board', '.col-list') },
  'ck-info': { page: 'panel', notesUi: { collapsed: true }, size: [436, 1000], steps: async (tab) => (await tab.click('[data-action="settings"]', '.settings'), tab.click('[data-action="info"]', '.info')) },
  'ck-info-300': { page: 'panel', notesUi: { collapsed: true }, size: [300, 1050], steps: async (tab) => (await tab.click('[data-action="settings"]', '.settings'), tab.click('[data-action="info"]', '.info')) },
  'ck-info-board': { page: 'board', size: [1280, 900], steps: async (tab) => (await tab.click('[data-action="settings"]', '.settings'), tab.click('[data-action="info"]', '.info')) },
  'ck-tools-web': { page: 'board', ui: { scope: 'project:Web' }, size: [1280, 800], ready: '.who', steps: async (tab) => tab.hover('.card[data-drag-id="web-3"]') },
  'ck-settings-300': { page: 'panel', notesUi: { collapsed: true }, size: [300, 760], steps: (tab) => tab.click('[data-action="settings"]', '.settings') },
  'ck-look': { page: 'panel', notesUi: { collapsed: true }, size: [420, 760], steps: (tab) => openSettings(tab, 'look', '#s-theme') },
  'ck-hero': { page: 'board', size: [1480, 980], scale: 2, agents: 'on', ready: '.run-chip' },
  'ck-hero-give': { page: 'board', size: [1480, 560], scale: 2, ready: '.card', steps: async (tab) => (await tab.hover('.card[data-drag-id="web-1"]'), tab.click('.card[data-drag-id="web-1"] [data-value="give:web-1"]', '.card-give .menu-list')) },
  'ck-notes-wide': { page: 'board', size: [1480, 800], scale: 2, ui: { look: 'notes' }, ready: '.who' },
  'ck-notes-open': { page: 'panel', notesUi: { selected: 'release', split: 0.62 } },
  'ck-terminal': { page: 'board', size: [1480, 800], scale: 2, agents: 'on', ui: { look: 'terminal' }, ready: '.run-chip' },
  'ck-blueprint': { page: 'board', size: [1480, 800], scale: 2, agents: 'on', ui: { look: 'blueprint' }, ready: '.run-chip' },
  'ck-candy': { page: 'board', size: [1480, 800], scale: 2, agents: 'on', ui: { look: 'candy' }, ready: '.run-chip' },
  'ck-ask': { page: 'panel', notesUi: { collapsed: true }, size: [420, 1150], agents: 'on', steps: (tab) => openTodo(tab, 'api-2') },
  'ck-left': { page: 'panel', notesUi: { collapsed: true }, size: [420, 1300], agents: 'on', steps: async (tab) => (await openTodo(tab, 'api-1'), tab.top('#d-agent')) },
  'ck-post': { page: 'panel', notesUi: { collapsed: true }, size: [420, 1300], agents: 'on', steps: async (tab) => (await openTodo(tab, 'api-1'), await tab.top('#d-agent'), tab.click('[data-action="report-post"]', '[data-action="issue-comment"]')) },
  'ck-nodone': { page: 'board', size: [1480, 800], scale: 1, agents: 'on', columns: { hidden: ['done'], names: {} }, ready: '.run-chip' },
  'ck-set-agents': { page: 'panel', notesUi: { collapsed: true }, size: [420, 900], agents: 'on', steps: (tab) => openSettings(tab, 'agents', '[data-action="agents-follow"]') },
  'ck-links': { page: 'panel', size: [420, 900], ready: '.link-row' },
  'ck-links-web': { page: 'panel', notesUi: { collapsed: true }, ui: { scope: 'project:Web' }, size: [340, 800], ready: '.link-row', steps: (tab) => tab.click('[data-link-action="new"]', '.link-form') },
  'ck-links-board': { page: 'board', size: [1480, 900], scale: 1, ready: '.link-row' },
  'ck-links-notes': { page: 'board', size: [1480, 900], scale: 1, ui: { look: 'notes', scope: 'project:Web' }, ready: '.link-row' },
  'ck-tools': { page: 'board', size: [1480, 800], scale: 1, agents: 'on', ready: '.run-chip', steps: (tab) => tab.hover('.card[data-drag-id="web-1"]') },
  'ck-drag': { page: 'board', size: [1480, 900], scale: 1, ready: '.card', steps: (tab) => drags(tab) },
  'ck-give': { page: 'board', size: [1480, 800], scale: 1, ready: '.card', steps: async (tab) => (await tab.hover('.card[data-drag-id="web-1"]'), tab.click('.card[data-drag-id="web-1"] [data-value="give:web-1"]', '.card-give .menu-list')) },
  'ck-crew': { page: 'board', size: [1480, 800], scale: 1, agents: 'on', bots: true, ready: '.run-chip', steps: (tab) => tab.click('.crew-menu .menu-button', '.crew-menu .menu-list') },
  'ck-crew-900': { page: 'board', size: [900, 800], scale: 1, agents: 'on', bots: true, ready: '.run-chip' },
  'ck-bot': { page: 'board', size: [1480, 1000], scale: 1, agents: 'on', bots: true, ready: '.run-chip', steps: async (tab) => (await tab.click('.card[data-drag-id="web-1"] .card-title', '[data-action="take-ask"]'), tab.click('[data-action="take-ask"]', '.take-ask')) },
  'ck-info-bots': { page: 'panel', notesUi: { collapsed: true }, bots: true, size: [436, 1250], steps: async (tab) => (await tab.click('[data-action="settings"]', '.settings'), tab.click('[data-action="info"]', '.info')) },
  'ck-agents-list-300': { page: 'panel', notesUi: { collapsed: true }, size: [300, 800], agents: 'on', ready: '.agents-bar' },
  'ck-more': { page: 'board', size: [1480, 2700], scale: 1, many: true, ready: '.load-more', steps: still },
  'ck-more-notes': { page: 'board', ui: { look: 'notes' }, size: [1480, 2700], scale: 1, many: true, ready: '.load-more', steps: still },
  'ck-more-list': { page: 'panel', notesUi: { collapsed: true }, size: [300, 900], many: true, ready: '.load-more' },
  'ck-empty-agents': { page: 'board', ui: { scope: 'project:API' }, size: [1480, 800], scale: 1, agents: 'on', ready: '.column-empty' },
  'ck-size-menu': { page: 'panel', notesUi: { collapsed: true }, size: [300, 800], steps: (tab) => tab.click('[data-menu="size"] .menu-button', '.size-menu .menu-list') },
  'ck-size-only': { page: 'board', size: [1280, 800], scale: 1, steps: async (tab) => (await tab.click('[data-menu="size"] .menu-button', '.size-menu .menu-list'), tab.click('[data-menu="size"][data-value="m"]', '.filter-note strong')) },
  'ck-size': { page: 'panel', notesUi: { collapsed: true }, size: [420, 900], steps: (tab) => tab.click('[data-action="open"][data-id="web-3"]', '#d-size .chip') },
  'ck-size-300': { page: 'panel', notesUi: { collapsed: true }, size: [300, 900], steps: (tab) => tab.click('[data-action="open"][data-id="web-3"]', '#d-size .chip') },
  'ck-busy': { page: 'panel', notesUi: { collapsed: true }, steps: busy },
  'ck-columns-300': { page: 'panel', notesUi: { collapsed: true }, size: [300, 760], steps: (tab) => openSettings(tab, 'board', '.col-list') },
  'ck-share-off': { page: 'panel', notesUi: { collapsed: true }, steps: async (tab) => (await tab.click('[data-action="settings"]', '.settings'), tab.click('[data-action="share"]', '.repo-list')) },
  'ck-share-on': { page: 'panel', notesUi: { collapsed: true }, share: true, size: [300, 800], steps: async (tab) => (await tab.click('[data-action="settings"]', '.settings'), tab.click('[data-action="share"]', '.share-actions')) },
  'ck-board-agents': { page: 'board', size: [1480, 800], scale: 1, agents: 'on', ready: '.run-chip' },
  'ck-board-agents-notes': { page: 'board', size: [1480, 800], scale: 1, agents: 'paused', ui: { look: 'notes' }, ready: '.run-chip' },
  'ck-list-agents': { page: 'panel', notesUi: { collapsed: true }, size: [300, 800], agents: 'paused', ready: '.run-chip' },
  'ck-agents-settings': { page: 'panel', notesUi: { collapsed: true }, size: [420, 760], agents: 'on', steps: (tab) => openSettings(tab, 'agents', '.pilot-pick') },
  'ck-agents-settings-300': { page: 'panel', notesUi: { collapsed: true }, size: [300, 760], agents: 'on', steps: (tab) => openSettings(tab, 'agents', '.pilot-pick') },
  'ck-agents-details': { page: 'panel', notesUi: { collapsed: true }, size: [420, 900], agents: 'on', steps: async (tab) => (await tab.click('[data-action="open"][data-id="doc-1"]', '.run-line'), tab.click('.workspace-pick .menu-button', '.workspace-pick .menu-list')) },
  'ck-board-columns': { page: 'board', size: [1280, 800], scale: 1, columns: { hidden: ['ready'], names: { doing: 'At sea' } }, ready: '.who' },
  'r3-header': { page: 'panel', size: [420, 360], notesUi: { collapsed: true } },
  'r3-header-300': { page: 'panel', size: [300, 360], notesUi: { collapsed: true } },
  'r3-connect': { page: 'panel', ui: { scope: 'project:Web' }, notesUi: { collapsed: true }, steps: openConnect },
  'r3-connect-300': { page: 'panel', ui: { scope: 'project:Web' }, size: [300, 800], notesUi: { collapsed: true }, steps: openConnect },
  'r3-connect-repo': { page: 'panel', ui: { scope: 'project:Web' }, notesUi: { collapsed: true }, steps: (tab) => connectMenu(tab, 'connect-repo') },
  'r3-connect-folder': { page: 'panel', ui: { scope: 'project:Web' }, notesUi: { collapsed: true }, steps: (tab) => connectMenu(tab, 'connect-folder') },
  'r3-connect-agent': { page: 'panel', ui: { scope: 'project:Web' }, notesUi: { collapsed: true }, steps: (tab) => connectMenu(tab, 'connect-agent') },
  'r3-connect-done': {
    page: 'panel',
    ui: { scope: 'project:Web' },
    notesUi: { collapsed: true },
    steps: async (tab) => {
      await openConnect(tab)
      await tab.click('[data-action="connect-go"]:not([disabled])', '[data-action="connect-done"]')
    }
  },
  'r3-projects': { page: 'panel', notesUi: { collapsed: true }, steps: openProjects },
  'r3-empty': { page: 'panel', notesUi: { collapsed: true }, ui: { scope: 'project:Mobile' }, ready: '.empty-connect' },
  'r3-file': { page: 'panel', notesUi: { collapsed: true }, steps: openFileRow },
  'r3-file-300': { page: 'panel', size: [300, 800], notesUi: { collapsed: true }, steps: openFileRow },
  'r3-guide-files': { page: 'panel', notesUi: { collapsed: true }, steps: async (tab) => (await openGuide(tab), tab.top('#g-files')) },
  'cn-projects': { page: 'panel', notesUi: { collapsed: true }, steps: openProjects },
  'cn-projects-300': { page: 'panel', size: [300, 800], notesUi: { collapsed: true }, steps: openProjects },
  'cn-folder-scanning': { page: 'panel', notesUi: { collapsed: true }, steps: (tab) => openFolder(tab, false) },
  'cn-folder-menu': { page: 'panel', notesUi: { collapsed: true }, steps: (tab) => openFolder(tab, true) },
  'cn-other-folder': {
    page: 'panel',
    notesUi: { collapsed: true },
    steps: async (tab) => {
      await openFolder(tab, true)
      await tab.click('.proj-more [data-action="menu-pick"][data-value="folder-other"]', '#p-folder')
    }
  },
  'cn-confirm': {
    page: 'panel',
    notesUi: { collapsed: true },
    steps: async (tab) => {
      await openFolder(tab, true)
      await tab.click('.proj-more [data-action="menu-pick"][data-value="folder:docs/tasks"]', '.proj-row.is-confirm')
    }
  },
  'cn-convert': { page: 'panel', notesUi: { collapsed: true }, steps: openConvert },
  'cn-convert-send': {
    page: 'panel',
    notesUi: { collapsed: true },
    steps: async (tab) => {
      await openConvert(tab)
      await tab.click('[data-action="menu"][data-value="convert-send"]', '.send-pick .menu-list .menu-item')
      await tab.fit('.send-pick .menu-list')
    }
  },
  'cn-settings': { page: 'panel', notesUi: { collapsed: true }, steps: (tab) => tab.click('[data-action="settings"]', '.settings') },
  'cn-header': { page: 'panel', size: [420, 360], notesUi: { collapsed: true } },
  'cn-header-300': { page: 'panel', size: [300, 360], notesUi: { collapsed: true } },
  'l-offers': { page: 'panel', offers: true, notesUi: { collapsed: true }, ready: '.offers' },
  'l-offers-300': { page: 'panel', offers: true, size: [300, 800], notesUi: { collapsed: true }, ready: '.offers' },
  'lv-problems': { page: 'panel', live: true, notesUi: { collapsed: true }, ready: '.problems', steps: (tab) => tab.click('[data-action="problems-show"]', '.problem-list') },
  'lv-problems-300': { page: 'panel', live: true, size: [300, 800], notesUi: { collapsed: true }, ready: '.problems', steps: (tab) => tab.click('[data-action="problems-show"]', '.problem-list') },
  'lv-conflict': { page: 'panel', live: true, notesUi: { collapsed: true }, steps: async (tab) => (await openTodo(tab, 'web-3'), await tab.waitFor(() => document.querySelector('.d-conflict'))) },
  'fw-menu': { page: 'panel', notesUi: { collapsed: true }, steps: (tab) => tab.click('[data-action="menu"][data-value="scope"]', '.scope .menu-list [data-value="follow"]') },
  'fw-following': { page: 'panel', ui: { follow: true }, notesUi: { collapsed: true }, ready: '.scope.is-following', steps: followingWeb },
  'fw-following-300': { page: 'panel', ui: { follow: true }, size: [300, 800], notesUi: { collapsed: true }, ready: '.scope.is-following', steps: followingWeb },
  'px-projects': { page: 'panel', notesUi: { collapsed: true }, steps: openProjects },
  'px-projects-300': { page: 'panel', size: [300, 800], notesUi: { collapsed: true }, steps: openProjects },
  'rm-confirm': { page: 'panel', notesUi: { collapsed: true }, steps: openDeleteConfirm },
  'l-settings': {
    page: 'panel',
    notesUi: { collapsed: true },
    steps: async (tab) => {
      await tab.click('[data-action="settings"]', '#s-folder')
      await tab.waitFor(() => document.querySelector('#s-folder').value === 'agent/todos')
      await tab.fit('#s-folder')
    }
  },
  'l-file': { page: 'panel', notesUi: { collapsed: true }, steps: openListItem },
  'l-file-300': { page: 'panel', size: [300, 800], notesUi: { collapsed: true }, steps: openListItem },
  'l-convert': {
    page: 'panel',
    notesUi: { collapsed: true },
    steps: async (tab) => {
      await openConvert(tab)
      await tab.fit('.convert-list')
    }
  },
  // Opening the menu scans again; the scene waits for its folders, so cn-folder-scanning keeps the scan's 1.5 s delay.
  'l-connect-folder': {
    page: 'panel',
    ui: { scope: 'project:Web' },
    notesUi: { collapsed: true },
    steps: async (tab) => {
      await connectMenu(tab, 'connect-folder')
      await tab.waitFor(() => !document.querySelector('[data-menu="connect-folder"] .menu-list').textContent.includes('Scanning'))
      await tab.fit('[data-menu="connect-folder"] .menu-list')
    }
  },
  // Check for updates on synthetic answers (host.ts); uv-checking's never comes.
  'uv-idle': { page: 'panel', notesUi: { collapsed: true }, steps: openVersion },
  'uv-checking': { page: 'panel', notesUi: { collapsed: true }, steps: (tab) => checkUpdates(tab, false) },
  'uv-current': { page: 'panel', update: 'current', notesUi: { collapsed: true }, steps: checkUpdates },
  'uv-newer': { page: 'panel', update: 'newer', notesUi: { collapsed: true }, steps: checkUpdates },
  'uv-ahead': { page: 'panel', update: 'ahead', notesUi: { collapsed: true }, steps: checkUpdates },
  'uv-offline': { page: 'panel', update: 'offline', notesUi: { collapsed: true }, steps: checkUpdates },
  'uv-rate-limited': { page: 'panel', update: 'rate-limited', notesUi: { collapsed: true }, steps: checkUpdates },
  'uv-newer-300': { page: 'panel', update: 'newer', size: [300, 800], notesUi: { collapsed: true }, steps: checkUpdates },
  'uv-newer-320': { page: 'panel', update: 'newer', size: [320, 800], notesUi: { collapsed: true }, steps: checkUpdates },
  'uv-checking-300': { page: 'panel', size: [300, 800], notesUi: { collapsed: true }, steps: (tab) => checkUpdates(tab, false) },
  'uv-offline-300': { page: 'panel', update: 'offline', size: [300, 800], notesUi: { collapsed: true }, steps: checkUpdates },
  'uv-rate-limited-320': { page: 'panel', update: 'rate-limited', size: [320, 800], notesUi: { collapsed: true }, steps: checkUpdates },
  'uv-ahead-300': { page: 'panel', update: 'ahead', size: [300, 800], notesUi: { collapsed: true }, steps: checkUpdates },
  'uv-keyboard': { page: 'panel', update: 'newer', notesUi: { collapsed: true }, steps: keyboardUpdate },
  'uv-keyboard-300': { page: 'panel', update: 'newer', size: [300, 800], notesUi: { collapsed: true }, steps: keyboardUpdate },
  'uv-board-newer': { page: 'board', update: 'newer', size: [1280, 800], steps: checkUpdates },
  'uv-board-offline': { page: 'board', update: 'offline', size: [1280, 800], steps: checkUpdates },
  board: { page: 'board', size: [1280, 800] },
  list: { page: 'panel', size: TALL, notesUi: { split: 0.35 } },
  details: {
    page: 'panel',
    size: TALL,
    notesUi: { collapsed: true },
    steps: async (tab) => {
      await tab.click('#list [data-action="open"][data-id="web-2"] .title-text', '#d-agent')
      await tab.waitFor(() => !document.querySelector('#d-agent')?.textContent.includes('Loading'))
      await tab.click('[data-action="menu"][data-value="send-session"]')
      await tab.waitFor(() => document.querySelectorAll('.send-pick .menu-list .menu-item').length === 2)
      await tab.fit('.send-pick .menu-list')
    }
  },
  settings: { page: 'panel', notesUi: { collapsed: true }, steps: (tab) => tab.click('[data-action="settings"]', '.settings') },
  projects: {
    page: 'panel',
    notesUi: { collapsed: true },
    steps: async (tab) => {
      await tab.click('[data-action="settings"]', '.settings')
      await tab.click('[data-action="open-projects"]', '#p-rows .proj-row')
      await tab.click('[data-action="menu"][data-value="proj:Web"]', '.proj-more .menu-list')
    }
  },
  focus: { page: 'panel', notesUi: { collapsed: true }, steps: (tab) => tab.click('[data-action="menu"][data-value="scope"]', '.scope .menu-list') },
  manage: {
    page: 'panel',
    size: TALL,
    notesUi: { split: 0.42, selected: 'release' },
    ready: '.note-nav',
    steps: async (tab) => {
      await tab.click('[data-action="settings"]', '.settings')
      await tab.click('[data-action="open-projects"]', '#p-rows .proj-row')
      await tab.click('[data-action="menu"][data-value="proj:Web"]', '.proj-more .menu-list')
    }
  },
  'header-300': { page: 'panel', size: [300, 360], notesUi: { collapsed: true } },
  'header-420': { page: 'panel', size: [420, 360], notesUi: { collapsed: true } },
  /** The fullest header: file storage adds Refresh. */
  'header-300-files': {
    page: 'panel',
    size: [300, 360],
    notesUi: { collapsed: true },
    steps: async (tab) => {
      await tab.click('[data-action="settings"]', '.settings')
      await tab.click('[data-action="set-storage"][data-value="files"]', '.segmented[data-value="files"]')
      await tab.click('[data-action="close"]', '[data-action="refresh"]')
    }
  },
  guide: { page: 'panel', notesUi: { collapsed: true }, steps: openGuide },
  'guide-agents': { page: 'panel', notesUi: { collapsed: true }, steps: async (tab) => (await openGuide(tab), tab.top('#g-keys')) },
  'guide-brief': { page: 'panel', notesUi: { collapsed: true }, steps: async (tab) => (await openGuide(tab), tab.top('#g-agent-brief')) },
  'guide-brief-300': { page: 'panel', size: [300, 800], notesUi: { collapsed: true }, steps: async (tab) => (await openGuide(tab), tab.top('#g-agent-brief')) },
  'guide-copied': {
    page: 'panel',
    notesUi: { collapsed: true },
    steps: async (tab) => {
      await openGuide(tab)
      await tab.top('#g-agent-brief')
      await tab.click('[data-action="copy-brief"]', '.guide-copy.is-copied')
    }
  },
  'guide-board': { page: 'board', size: [1280, 800], steps: openGuide },
  'ag-details': { page: 'panel', notesUi: { collapsed: true }, steps: (tab) => openAgent(tab, 'web-3') },
  'ag-details-300': { page: 'panel', size: [300, 800], notesUi: { collapsed: true }, steps: (tab) => openAgent(tab, 'web-3') },
  'ag-details-300-linked': { page: 'panel', size: [300, 800], notesUi: { collapsed: true }, steps: (tab) => openAgent(tab, 'web-7') },
  'sub-list': { page: 'panel', notesUi: { collapsed: true } },
  'sub-list-300': { page: 'panel', size: [300, 800], notesUi: { collapsed: true } },
  'sub-board': { page: 'board', size: [1280, 800], scale: 1 },
  'sub-parent-details': { page: 'panel', notesUi: { collapsed: true }, steps: async (tab) => (await openTodo(tab, 'web-2'), tab.top('#d-subs-wrap')) },
  'sub-parent-add': {
    page: 'panel',
    notesUi: { collapsed: true },
    steps: async (tab) => {
      await openTodo(tab, 'web-2')
      await tab.top('#d-subs-wrap')
      await tab.click('#d-sub-add')
      await tab.type('Keyboard focus rings')
    }
  },
  'sub-child-details': { page: 'panel', notesUi: { collapsed: true }, steps: (tab) => openTodo(tab, 'web-7') },
  'sub-make-sub': {
    page: 'panel',
    notesUi: { collapsed: true },
    steps: async (tab) => {
      await openTodo(tab, 'web-3')
      await tab.click('#d-parent-find', '#d-parent-menu .menu-item')
      await tab.fit('#d-parent-menu .menu-list')
    }
  },
  'sub-checklist-promote': {
    page: 'panel',
    notesUi: { collapsed: true },
    steps: async (tab) => {
      await openTodo(tab, 'web-2')
      await tab.fit('.md-task:last-of-type')
      await tab.hover('.md-task:last-of-type .promote')
    }
  },
  'sub-nested-settings': {
    page: 'panel',
    notesUi: { collapsed: true },
    steps: async (tab) => {
      await openSettings(tab, 'board', '#s-subs')
      await tab.click('[data-action="set-subs"][data-value="parent"]', '[data-action="set-subs"][data-value="parent"][aria-checked="true"]')
    }
  },
  'sub-nested': {
    page: 'panel',
    notesUi: { collapsed: true },
    steps: async (tab) => {
      await openSettings(tab, 'board', '#s-subs')
      await tab.click('[data-action="set-subs"][data-value="parent"]', '[data-action="set-subs"][data-value="parent"][aria-checked="true"]')
      await tab.click('[data-action="close"]', '#list [data-action="open"]')
    }
  }
}

/** The header's folder button; waits for the folder scan of the prefilled repo. */
async function openConnect(tab) {
  // The header button hides at narrow widths; Settings › Projects › Connect folder is the other way in.
  if (await tab.call(() => document.querySelector('.folder-btn')?.offsetParent)) await tab.click('.folder-btn', '.connect-steps')
  else (await openProjects(tab), await tab.click('.page-action[data-action="connect"]', '.connect-steps'))
  await tab.waitFor(() => !document.querySelector('.connect-steps')?.textContent.includes('Scanning'))
}

async function connectMenu(tab, name) {
  await openConnect(tab)
  await tab.click(`[data-action="menu"][data-value="${name}"]`, `[data-menu="${name}"] .menu-list`)
  await tab.fit(`[data-menu="${name}"] .menu-list`)
}

/** Ship dark mode (Web, connected) with its File row shown. */
async function openFileRow(tab) {
  await openTodo(tab, 'web-2')
  await tab.waitFor(() => !document.querySelector('#d-file-row')?.hidden)
  await tab.fit('#d-file-row')
}

async function openProjects(tab) {
  await tab.click('[data-action="settings"]', '.settings')
  await tab.click('[data-action="open-projects"]', '#p-rows .proj-row')
}

/** Web's ⋯ → Folder; `loaded` waits for the scan's suggestions. */
async function openFolder(tab, loaded) {
  await openProjects(tab)
  await tab.click('[data-action="menu"][data-value="proj:Web"]', '.proj-more .menu-list')
  await tab.click('.proj-more [data-action="menu-pick"][data-value="folder"]', '.proj-more .menu-list')
  if (loaded) await tab.waitFor(() => document.querySelector('.proj-more [data-value="folder-other"]') && document.querySelectorAll('.proj-more .menu-item').length > 3)
  await tab.fit('.proj-more .menu-list')
}

/** Web's ⋯ → Delete, the confirm a connected project shows. */
async function openDeleteConfirm(tab) {
  await openProjects(tab)
  await tab.click('[data-action="menu"][data-value="proj:Web"]', '.proj-more .menu-list')
  await tab.click('.proj-more [data-action="menu-pick"][data-value="delete"]', '.proj-row.is-confirm')
}

/** WEB-3, an item of Web's list file, with its File row shown. */
async function openListItem(tab) {
  await openTodo(tab, 'web-3')
  await tab.waitFor(() => document.querySelector('#d-file-row .file-move'))
  await tab.fit('#d-file-row')
}

async function openConvert(tab) {
  await openProjects(tab)
  await tab.click('[data-action="project-problems"][data-tag="Web"]', '.convert-files')
}

/** A to-do's details, opened from the list. */
async function openTodo(tab, id) {
  await tab.click(`#list [data-action="open"][data-id="${id}"] .title-text`, '#d-agent')
}

/** A to-do's Agent section once its lists have loaded; the pointer rests on its label. */
async function openAgent(tab, id) {
  await openTodo(tab, id)
  await tab.waitFor(() => !document.querySelector('#d-agent')?.textContent.includes('Loading'))
  await tab.top('#d-agent')
  await tab.hover('.prop:has(#d-agent) .prop-name')
}

/** Following the demo's focused workspace, ws-web: its repo acme/web is Web's. */
async function followingWeb(tab) {
  await tab.waitFor(() => document.querySelector('.scope-name')?.textContent === 'Web')
}

/** Changes one priority after another, quickly; Orca's limit on messages must never show. */
async function busy(tab) {
  for (let i = 0; i < 14; i++) {
    await tab.call((n) => { const all = document.querySelectorAll('#list [data-action="cycle"]:not([disabled])'); all[n % all.length]?.click() }, i)
    await new Promise((r) => setTimeout(r, 250))
  }
  const { messages, error } = await tab.call(() => ({ messages: globalThis.demo.messages, error: document.querySelector('#error:not([hidden])')?.textContent ?? null }))
  console.log(`busy: ${messages} messages, error: ${error}`)
  if (error) throw new Error(error)
}

/** Pointing at a card moves nothing on it; Load more adds ten, then the rest. */
async function still(tab) {
  const at = () => tab.call(() => [...document.querySelectorAll('.card .card-end > *, .card .card-title')].map((e) => { const r = e.getBoundingClientRect(); return `${r.x},${r.y}` }).join(' '))
  const before = await at()
  await tab.hover('.card[data-drag-id="web-3"]')
  if ((await at()) !== before) throw new Error('a card moved under the pointer')
  const count = () => tab.call(() => document.querySelectorAll('[data-drop-status="ready"] .card').length)
  const seen = [await count()]
  await tab.click('.column-items[data-drop-status="ready"] .load-more')
  seen.push(await count())
  if (String(seen) !== '10,20') throw new Error(`Load more showed ${seen}`)
}

/** A card dropped anywhere in another column moves there: on a card's middle, however long it is held, on the title, and far below the last card. */
async function drags(tab) {
  const fire = (type, id, x, y) => tab.call((type, id, x, y) => {
    const data = (globalThis.dragData ??= new DataTransfer())
    const at = id ? document.querySelector(`.card[data-drag-id="${id}"]`) : document.elementFromPoint(x, y)
    at.dispatchEvent(new DragEvent(type, { bubbles: true, cancelable: true, dataTransfer: data, clientX: x, clientY: y }))
  }, type, id, x, y)
  const middle = (selector) => tab.call((s) => { const r = document.querySelector(s).getBoundingClientRect(); return [r.x + r.width / 2, r.y + r.height / 2] }, selector)
  const column = (status) => `.column-items[data-drop-status="${status}"]`
  const move = async (id, [x, y], status, hold) => {
    await fire('dragstart', id, 0, 0)
    await fire('dragover', null, x, y)
    await new Promise((r) => setTimeout(r, hold))
    await fire('dragover', null, x, y)
    if (!(await tab.call((s) => document.querySelector(s).closest('.column').matches('.is-over') && !document.querySelector('.is-nest-target'), column(status)))) throw new Error(`${id} over ${status}: the column is not marked`)
    await fire('drop', null, x, y)
    if (!(await tab.call((s) => !!document.querySelector(s), `${column(status)} > .card[data-drag-id="${id}"]`))) throw new Error(`${id} did not land in ${status}`)
    await tab.call(() => document.dispatchEvent(new DragEvent('dragend')))
  }
  await move('api-3', await middle('.card[data-drag-id="web-3"]'), 'ready', 600)
  await move('doc-2', await middle('.column:has([data-drop-status="doing"]) .column-head'), 'doing', 50)
  const [x] = await middle(column('review'))
  await move('web-1', [x, 560], 'review', 50)
  await fire('dragstart', 'doc-1', 0, 0)
  await fire('dragover', null, ...(await middle('.card[data-drag-id="web-2"]')))
}

/** One tab of Settings. */
async function openSettings(tab, name, ready) {
  await tab.click('[data-action="settings"]', '.settings')
  await tab.click(`[data-action="settings-tab"][data-value="${name}"]`, ready)
}

/** Settings › Info, scrolled to its Version row. */
async function openVersion(tab) {
  await tab.click('[data-action="settings"]', '.settings')
  await tab.click('[data-action="info"]', '.setting-version')
  await tab.waitFor(() => document.querySelector('#s-version-status')?.textContent.startsWith('v'))
  await tab.fit('.setting-version')
}

/** Check for updates, clicked twice while it runs; one request goes out. `settle` waits for the answer. */
async function checkUpdates(tab, settle = true) {
  await openVersion(tab)
  await tab.click('[data-action="check-update"]', '[data-action="check-update"][aria-busy="true"]')
  await tab.click('[data-action="check-update"]')
  if (settle) await tab.waitFor(() => !document.querySelector('[data-action="check-update"][aria-busy]'))
  await tab.fit('.setting-version')
  const checks = await tab.call(() => globalThis.demo.checks)
  if (checks !== 1) throw new Error(`${checks} update checks for two clicks`)
}

/** Keyboard only: Tab to Check for updates, Enter, then Tab to Get update and Enter; focus stays put while it checks. */
async function keyboardUpdate(tab) {
  await openVersion(tab)
  await tab.call(() => document.querySelector('.page-tab[data-value="agents"]').focus())
  await tab.key('Tab')
  await tab.waitFor(() => document.activeElement?.dataset.action === 'check-update')
  await tab.key('Enter')
  await tab.waitFor(() => document.querySelector('[data-action="check-update"][aria-busy]') && document.activeElement?.dataset.action === 'check-update')
  await tab.waitFor(() => document.querySelector('[data-action="get-update"]'))
  if ((await tab.call(() => document.activeElement?.dataset.action)) !== 'check-update') throw new Error('focus left Check for updates')
  await tab.key('Tab')
  await tab.waitFor(() => document.activeElement?.dataset.action === 'get-update')
  await tab.key('Enter')
  await tab.waitFor(() => globalThis.demo.opened.length === 1)
  await tab.key('Tab')
  await tab.waitFor(() => document.activeElement?.dataset.action === 'release-notes')
  await tab.key('Enter')
  await tab.waitFor(() => globalThis.demo.opened.length === 2)
  const opened = await tab.call(() => globalThis.demo.opened)
  if (opened[0] !== 'https://github.com/AIShipCaptains/captain-kanban#updating') throw new Error(`Get update opened ${opened[0]}`)
  if (opened[1] !== 'https://github.com/AIShipCaptains/captain-kanban/releases/latest') throw new Error(`Release notes opened ${opened[1]}`)
  await tab.fit('.setting-version')
}

/** The Guide from the header's ? button. */
async function openGuide(tab) {
  await tab.click('[data-action="guide"]', '.guide')
}


/** Repo files relative to the repo, others in full. */
const shown = (file) => (relative(root, file).startsWith('..') ? file : relative(root, file))

const sleep = (ms) => new Promise((r) => setTimeout(r, ms))

/** Headless Chrome with one tab, spoken to over its DevTools WebSocket. */
async function openChrome() {
  const profile = mkdtempSync(join(tmpdir(), 'kanso-chrome-'))
  const chrome = spawn(CHROME, ['--headless=new', '--remote-debugging-port=0', `--user-data-dir=${profile}`, '--no-first-run', '--hide-scrollbars', '--disable-gpu', 'about:blank'], { stdio: ['ignore', 'ignore', 'pipe'] })
  const browserUrl = await new Promise((ok, fail) => {
    let log = ''
    chrome.stderr.on('data', (chunk) => {
      log += chunk
      const found = /DevTools listening on (ws:\/\/\S+)/.exec(log)
      if (found) ok(found[1])
    })
    chrome.on('exit', () => fail(new Error(`Chrome exited:\n${log}`)))
  })
  const { host } = new URL(browserUrl)
  const targets = await (await fetch(`http://${host}/json/list`)).json()
  const ws = new WebSocket(targets.find((t) => t.type === 'page').webSocketDebuggerUrl)
  await new Promise((ok, fail) => {
    ws.addEventListener('open', ok)
    ws.addEventListener('error', fail)
  })

  let next = 0
  const pending = new Map()
  let pageError = null
  ws.addEventListener('message', ({ data }) => {
    const m = JSON.parse(data)
    if (m.id) {
      const p = pending.get(m.id)
      pending.delete(m.id)
      if (m.error) p.fail(new Error(`${p.method}: ${m.error.message}`))
      else p.ok(m.result)
    } else if (m.method === 'Runtime.exceptionThrown') pageError ??= m.params.exceptionDetails.exception?.description ?? m.params.exceptionDetails.text
  })
  const send = (method, params = {}) =>
    new Promise((ok, fail) => {
      pending.set(++next, { ok, fail, method })
      ws.send(JSON.stringify({ id: next, method, params }))
    })
  const evaluate = async (expression) => {
    const { result, exceptionDetails } = await send('Runtime.evaluate', { expression, returnByValue: true, awaitPromise: true })
    if (exceptionDetails) throw new Error(`${expression}: ${exceptionDetails.exception?.description ?? exceptionDetails.text}`)
    return result.value
  }
  // Runs `fn` in the page with `args` passed as JSON values, never spliced into code.
  const call = async (fn, ...args) => {
    const { result: global } = await send('Runtime.evaluate', { expression: 'globalThis' })
    const { result, exceptionDetails } = await send('Runtime.callFunctionOn', { functionDeclaration: String(fn), objectId: global.objectId, arguments: args.map((value) => ({ value })), returnByValue: true, awaitPromise: true })
    if (exceptionDetails) throw new Error(`${fn}: ${exceptionDetails.exception?.description ?? exceptionDetails.text}`)
    return result.value
  }
  const center = (selector) => call((s) => { const el = document.querySelector(s); el.scrollIntoView({ block: 'nearest', inline: 'nearest' }); const r = el.getBoundingClientRect(); return { x: r.x + r.width / 2, y: r.y + r.height / 2 } }, selector)
  await send('Runtime.enable')
  await send('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-reduced-motion', value: 'reduce' }] })

  const tab = {
    evaluate,
    call,
    async waitFor(fn, ...args) {
      for (const end = Date.now() + 5000; Date.now() < end; await sleep(50)) if (await call(fn, ...args)) return
      throw new Error(`Timed out waiting for ${fn} ${JSON.stringify(args)}`)
    },
    async open(url, [width, height], scale = 2) {
      await send('Emulation.setDeviceMetricsOverride', { width, height, deviceScaleFactor: scale, mobile: false })
      await send('Page.navigate', { url: 'about:blank' })
      await send('Page.navigate', { url })
      await tab.waitFor((u) => location.href === u && document.readyState === 'complete', url)
      pageError = null
    },
    /** A real mouse click in the middle of `selector`; then waits for `ready`, if given. */
    async click(selector, ready) {
      await tab.waitFor((s) => document.querySelector(s), selector)
      const { x, y } = await center(selector)
      for (const type of ['mouseMoved', 'mousePressed', 'mouseReleased']) await send('Input.dispatchMouseEvent', { type, x, y, button: 'left', clickCount: 1 })
      if (ready) await tab.waitFor((s) => document.querySelector(s), ready)
      await sleep(300)
    },
    /** Moves the mouse onto the middle of `selector`. */
    async hover(selector) {
      const { x, y } = await center(selector)
      await send('Input.dispatchMouseEvent', { type: 'mouseMoved', x, y })
      await sleep(300)
    },
    /** Types into the focused field. */
    type: (text) => send('Input.insertText', { text }),
    /** Presses a key (Tab, Enter) in the focused element, as a keyboard does. */
    async key(name) {
      const keys = { Tab: { code: 'Tab', windowsVirtualKeyCode: 9 }, Enter: { code: 'Enter', windowsVirtualKeyCode: 13, text: '\r' } }
      await send('Input.dispatchKeyEvent', { type: 'keyDown', key: name, ...keys[name] })
      await send('Input.dispatchKeyEvent', { type: 'keyUp', key: name, ...keys[name], text: undefined })
      await sleep(100)
    },
    /** Scrolls the nearest scrolling ancestor, else the page, so `selector` starts at its top. */
    top: (selector) =>
      call((s) => {
        const el = document.querySelector(s)
        let box = el.parentElement
        while (box && !(box.scrollHeight > box.clientHeight && /auto|scroll/.test(getComputedStyle(box).overflowY))) box = box.parentElement
        box ??= document.scrollingElement
        box.scrollTop += el.getBoundingClientRect().top - (box === document.scrollingElement ? 0 : box.getBoundingClientRect().top) - 12
      }, selector),
    /** Scrolls the nearest scrolling ancestor just enough to show all of `selector`. */
    fit: (selector) =>
      call((s) => {
        const el = document.querySelector(s)
        let box = el.parentElement
        while (box && !(box.scrollHeight > box.clientHeight && /auto|scroll/.test(getComputedStyle(box).overflowY))) box = box.parentElement
        if (box) box.scrollTop += Math.max(0, el.getBoundingClientRect().bottom + 16 - box.getBoundingClientRect().bottom)
      }, selector),
    async shot(file) {
      await sleep(400)
      if (pageError) throw new Error(`${file}: ${pageError}`)
      const error = await evaluate(`(() => { const e = document.querySelector('#error'); return e && !e.hidden ? e.textContent : null })()`)
      if (error) throw new Error(`${file}: the page shows an error: ${error}`)
      const { data } = await send('Page.captureScreenshot', { format: 'png' })
      writeFileSync(file, Buffer.from(data, 'base64'))
      console.log(`  ${shown(file)}`)
    },
    async close() {
      ws.close()
      const gone = new Promise((ok) => chrome.once('exit', ok))
      chrome.kill()
      await gone
      rmSync(profile, { recursive: true, force: true, maxRetries: 5 })
    }
  }
  return tab
}

/** The plugin's own page, pointing at its stylesheet and the demo bundle. */
function writePage(bundles, page) {
  const ui = pathToFileURL(join(root, 'src/ui')).href
  const html = readFileSync(join(root, `src/ui/${page}.html`), 'utf8')
    .replace('href="./app.css"', `href="${ui}/app.css"`)
    .replace(`<script type="module" src="./${page}.ts"></script>`, `<script src="./${page}.js"></script>`)
  if (!html.includes(`${page}.js`)) throw new Error(`src/ui/${page}.html: its script tag changed; update writePage`)
  writeFileSync(join(bundles, `${page}.html`), html)
  return pathToFileURL(join(bundles, `${page}.html`)).href
}

/** `only`: scene names to capture; all when empty. */
async function captures(bundles, out, only = []) {
  const pages = { panel: writePage(bundles, 'panel'), board: writePage(bundles, 'board') }
  const tab = await openChrome()
  try {
    for (const [name, scene] of Object.entries(SCENES)) {
      if (only.length && !only.includes(name)) continue
      for (const theme of THEMES) {
        const seed = encodeURIComponent(JSON.stringify({ theme, ui: scene.ui, notesUi: scene.notesUi, offers: scene.offers, live: scene.live, update: scene.update, fresh: scene.fresh, access: scene.access, share: scene.share, phone: scene.phone, columns: scene.columns, agents: scene.agents, many: scene.many, bots: scene.bots, links: name.startsWith('ck-links') }))
        await tab.open(`${pages[scene.page]}#${seed}`, scene.size ?? PANEL, scene.scale)
        if (!scene.ready) await tab.waitFor(() => document.querySelector('[data-action="open"]'))
        else await tab.waitFor((s) => document.querySelector(s), scene.ready)
        await scene.steps?.(tab)
        await tab.shot(join(out, `${name}-${theme}.png`))
      }
    }
  } finally {
    await tab.close()
  }
}

async function render(page, width, height, scale, out) {
  const [file, hash] = page.split('#')
  const tab = await openChrome()
  try {
    await tab.open(`${pathToFileURL(resolve(file)).href}${hash ? `#${hash}` : ''}`, [Number(width), Number(height)], Number(scale))
    await tab.shot(join(real(dirname(resolve(out))), basename(out)))
  } finally {
    await tab.close()
  }
}

/** Real paths, so printed names are relative to the repo even under a symlinked /tmp. */
const real = (dir) => (mkdirSync(dir, { recursive: true }), realpathSync(dir))
const [command, ...args] = process.argv.slice(2)
if (command === 'captures') await captures(real(args[0]), real(args[1]), args.slice(2))
else if (command === 'render') await render(...args)
else throw new Error('usage: node shoot.mjs captures <bundle dir> <captures dir> [scene…] | render <page.html[#hash]> <w> <h> <scale> <png>')
