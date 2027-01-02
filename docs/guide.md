# Captain Kanban guide

The same in short, with instructions for your agent: the **?** in the panel's header, or **Settings › Info › Guide**.

## Issues

Click the issues button in the header, or **Settings › Issues**. Each repository open in Orca that has a GitHub or GitLab address is listed; **Connect** reads its open issues into the project linked to that repository, or a new one. A repository that is not open in Orca can be added by its address.

The free [`/captain-board`](https://shipcaptains.ai/skills/#captain-board) skill makes issues from a plan or a list, and can connect the repository for you: once you say yes, it leaves a small request on this computer and Captain Kanban does the rest.

- One read takes the newest 500 entries. Pull requests are left out.
- Labels become labels. A label such as `priority: high` sets the priority, `size: M` or `size/M` the size, and one such as `in progress`, `review` or `backlog` sets the column. When labels change on the issue, these follow.
- A title, description or person changed on the issue follows, unless you changed that same field here: then yours stays.
- Changes show here within about half a minute, and at once when you come back to the board.
- The issue's comments show in the to-do's details, with a field to write one. They are never stored.
- An issue closed there is ticked here. One reopened there is ready again.
- A to-do you delete does not come back.
- In a project connected to a folder, the to-dos are also written there as files, like any other.
- **Disconnect** keeps the to-dos; they only stop following.

Reading changes nothing on GitHub or GitLab. In a to-do's details, the **Issue** row offers **Close it on GitHub too** once the to-do is done, **Send people to GitHub** once its people differ, and **Reopen it on GitHub** when you move a to-do back after its issue was closed. **Comment**, under the comments, posts what you wrote under your own name there. Each asks again before it does it.

A to-do that has no issue yet can become one: in a project with a connected repository, its **Issue** row offers **Make it an issue in owner/repo**. Its title and description are sent, never its notes; people and labels are not, and **Send people to GitHub** then offers the people. From then on the to-do follows the issue.

## People

In a to-do's details, **Add a person** under **People** lists you and the people who can be given that repository's issues, narrows as you type, and takes a name or login it doesn't know. Rows and cards show round marks with initials; yours are filled in. The **People** filter, beside **Priority**, shows what is yours (by name or by the login you are signed in with), what is not yours, what nobody has yet, or one person's.

## Your computers

Each computer keeps its own to-dos until you turn this on. In **Settings › Your computers**, choose a folder both computers already have, such as Dropbox or iCloud Drive, and choose the same one on each. A change shows on the other as soon as that folder has synced.

- To-dos already on both are put together. If the same to-do changed on both, the newest change stays.
- To-dos, projects, labels, notes, links, columns and connected issues are shared. Your name, the look, agent sessions and folders on disk stay on each computer.
- Each computer writes only its own file there, and reads the others'. Anyone who can open the folder can read your to-dos.
- **Stop on this computer** keeps the to-dos here and leaves its file in the folder.

## Your phone

Orca's phone app does not show plugins, so Captain Kanban can open the board as a small web page for your phone.

1. Have [Tailscale](https://tailscale.com) on the computer and on your phone, signed in to the same account.
2. On the computer, open **Settings › Your phone** and press **Turn on**. The page names the computer it changes: an Orca window connected to another computer still changes the one you sit at.
3. Point the phone's camera at the code. To keep the page, use Share › **Add to Home Screen**.

You can read the board, add a to-do and move it between columns. Moving one there never changes its issue. The page works while that computer is awake with Orca open, so turn it on where Orca is always running. Anyone on your Tailscale network who has the link can use it; **New link** replaces it, and **Turn off** closes the page.

## The open workspace

The line above the list names the workspace open in Orca and the project linked to its repository. Click the project to see only its to-dos, or **Link it** if there is none. A workspace on another computer is recognised once both sync.

## Columns

In **Settings › Board**, switch off a column you don't use, or type another name for it. Its to-dos move to the column before it, or after it if there is none; showing it again does not move them back. At least one column besides Done always shows. Hiding Done moves nothing: a to-do you tick leaves the board, and stays under Done in the sidebar. With Ready hidden, **Active** includes the backlog. Agents and files still use the usual names, such as `ready` and `doing`.

A long column, or group in the list, shows its first 10 to-dos. **Load more** adds 10 at a time; the number beside it is how many are left.

## The `<>` button

Orca shows two buttons beside the path of a board tab: the board, and `<>`, the text of the file behind it. They are Orca's own. That file is empty on purpose, because your to-dos are not kept in it, so `<>` has nothing to show. Press the other button to come back to the board.

## Giving work to agents

Give a to-do to an agent the way you give it to a person.

1. In **Settings › Agents**, choose the computer where agents start, the agent, and how many work at the same time. The choice holds for every computer that shares the board, and exactly one starts agents.
2. Give the to-do a project linked to a Git repository in Orca on that computer.
3. Press the robot on its card and choose the agent; or open **Give to a bot or agent** under **Bots** in its details. It waits in Ready, marked **In line**, in the order of the column.
4. When an agent is free it starts in a new workspace with its own branch, and the to-do moves to In progress.
5. When the agent finishes, the to-do moves to In review and the next one starts. With In review hidden it stays in In progress, marked **Finished**; Settings › Agents can show the column. Agents are told not to push or merge; you look at the branch and decide.

- To take it back while it waits, press its icon on the card again, or move it to In progress yourself. One at work is stopped in Orca.
- **Needs you** marks an agent that waits for an answer: its card stands out and shows the question, and **needs you** at the top opens it. **Answer** opens the agent's window. It keeps its place, so they never pile up. The status bar counts them too.
- **What it did**: each time an agent stops it writes a short report, which shows on the to-do on every computer and stays when the to-do is done. It comes from `.captain-report.md` in the agent's copy, which Captain Kanban reads and removes.
- **Post it on GitHub or GitLab**: for a to-do that came from an issue, puts the report in the comment field, where you can change it. Nothing is sent until you press **Post comment**.
- **Left to do**: what the report lists under a heading such as `Follow-ups` or `Left`. **Add** makes one a to-do in the backlog of the same project. To have that happen by itself, turn on **Add what is left to the board** in **Settings › Agents**. One you added is not offered again, even if you rename or delete it.
- **Notifications** tell you when an agent needs you or finishes. Turn them off for one computer in **Settings › Agents**.
- The first time an agent runs on a computer it may ask to trust the folder or to accept a warning. Start it once there by hand and answer, and the next ones start without stopping. How much an agent may do on its own is set in Orca's settings, or the agent's own.
- New workspaces sit under the project's main one in Orca's sidebar.
- **Agents**, beside the other filters, shows only the to-dos of one agent or bot, or those that need you.
- **Pause** (⏸), at the top of the board and the list, stops new agents; those at work carry on. It pauses itself when Orca cannot start one.
- **Did not start** says why in the details, with **Try again**.
- Only you can give a to-do to an agent: a file, an issue or the phone page cannot.
- New branches start from the project's default branch. For another, run `orca repo set-base-ref --repo name:<project> --ref <branch>` on that computer.

### Giving work to a bot

If you have bots in Orca, they are in **Give to a bot or agent**, under **Bots** in a to-do's details, and in the robot's menu on the card.

- It starts within about a minute, in a new chat of that bot. It does not wait in line, and it does not count towards how many agents work at the same time.
- The card follows the bot: In progress while it works, **Needs you** with its question, then In review with its answer. **Answer** opens the to-do: pick one of the bot's choices or write your own, press **Send**, and it goes on in its chat. Once it has finished you can ask for more the same way.
- **Open the chat**, or the state on its card, shows the chat in Orca. For a bot on another computer, click the bot in Orca's sidebar after it: Orca cannot jump there by itself.
- To take it back, press × beside its name. One that has not started yet does not start. One at work may carry on in its chat: **Open the chat** and stop it there.
- It works the way its own personality says, with its own agent and that agent's plan. [Captain Bots](https://github.com/AIShipCaptains/captain-bots) helps you write that personality.
- Bots that are not paused are listed, those on computers this Orca is paired with too, with the computer's name.
- A bot shows its picture from Orca. For one on another computer, that needs syncing between the two; without it you see a robot.

### Starting one by hand

To start one agent by hand, open a to-do and choose a workspace under **Agent**. Those open on your other computers are listed too. If that computer is off for more than an hour, it does not start any more.

## Quick add

```
Fix login #auth !high +web acme/web#42
```

`#label` · `!high` `!med` `!low` · `~XS` `~S` `~M` `~L` `~XL` (size) · `+project` · `^WEB-12` (a sub-issue of WEB-12; it starts with its project and labels) · links (URLs or `owner/repo#123`)

## Sizes

A size says how much work a to-do is: XS, S, M, L or XL, or none. Choose it under **Size** in the details; it shows on the row and the card. **Size**, beside **Priority**, shows one size at a time; so does `~M` in the search box. The T-shirts go from green (XS) to red (XL).

## CLI

Agents and scripts call Captain Kanban's requests with `orca plugin dev request`, which works when Captain Kanban is loaded as a development plugin (key `local.captain-kanban`).

```sh
K=local.captain-kanban
orca plugin dev request $K todos.list --data '{"filter":"active"}' --json
orca plugin dev request $K todos.add --data '{"text":"Fix login #auth !high +web"}' --json
orca plugin dev request $K todos.get --data '{"ref":"WEB-12"}' --json
orca plugin dev request $K todos.update --data '{"id":"<id>","status":"review"}' --json
orca plugin dev request $K todos.add --data '{"text":"Write the tests","parent":"WEB-12"}' --json
orca plugin dev request $K notes.add --data '{"body":"# Findings\n- [ ] Check the cache"}' --json
```

An agent running in an Orca terminal can claim a to-do:

```sh
orca plugin dev request $K todos.claim --data "{\"id\":\"<id>\",\"workspace\":\"$ORCA_WORKSPACE_ID\",\"terminal\":\"$ORCA_TERMINAL_HANDLE\"}" --json
```

| Area | Requests |
| --- | --- |
| To-dos | `todos.list` (`filter?`, `priority?`, `size?`, `query?`, `project?`, `repo?`), `todos.get` (`ref` or `id`), `todos.add` (`text`, `project?`, `status?`, `parent?`), `todos.update` (`id` plus any of `title`, `status`, `priority`, `size`, `tags`, `description`, `notes`, `project`, `links`, `parent`), `todos.move` (`id`, `status?`, `beforeId?`), `todos.remove` (`id`), `todos.clearDone` (`ids?`), `todos.projects`, `todos.refresh` (`project?`), `todos.moveToFile` (`id`), `todos.resolveConflict` (`id`, `use`: `mine` or `file`) |
| Agents | `todos.start` (`id`, `workspaceId`, `agent`, `computer?`), `agents.status`, `agents.give` (`id`, `agent?`), `agents.take` (`id`), `agents.set` (any of `paused`, `runner`, `agent`, `max`, `follow`), `agents.followUp` (`id`, `index?`), `agents.retry` (`id`), `agents.open` (`id`), `bots.list`, `bots.give` (`id`, `bot`), `todos.claim` (`id`, `workspace`, `terminal`, `agent?`), `todos.send` (`id`, `terminalId`), `todos.linkSession` (`id`, `sessionId`), `todos.unlinkSession` (`id`, `key`), `sessions.open` (`id`, `key`), `sessions.recent` (`workspaceId?`), `agents.running`, `workspaces.list` |
| Links | `links.list` (`project?`), `links.add` (`url`, `title?`, `project?`), `links.update` (`id`, `url?`, `title?`, `project?`), `links.remove` (`id`) |
| Notes | `notes.list`, `notes.add` (`body`, `title?`, `source?`), `notes.update` (`id`, `title?`, `body?`), `notes.remove` (`id`) |
| Labels | `tags.colors`, `tags.setColor` (`tag`, `color`) |
| Projects | `projects.list`, `projects.add` (`name`, `color?`, `repo?`), `projects.update` (`name` plus any of `rename`, `color`, `repo`; `repo: null` unlinks), `projects.setPrefix` (`name`, `prefix`), `projects.remove` (`name`), `projects.folders` (`name`, `repo?`), `projects.connect` (`name`, `repo?`, `folder?` or `name`, `path`), `projects.setup` (`name`, `repo?`, `folder?`, `terminalId`), `projects.disconnect` (`name`), `projects.convert` (`name`, `terminalId`), `projects.importTodoTxt` (`name`, `file`), `projects.makeList` (`name`, `file`) |
| Folders | `folders.offers`, `folders.connectOffers` (`repos?`), `folders.dismissOffer` (`repo`), `folders.default`, `folders.setDefault` (`folder`; `null` clears it), `files.open` (`project`, `file` relative to its folder) |
| Columns | `columns.set` (`hidden`: a list of statuses, `names`: a name per status) |
| Your computers | `share.status`, `share.start` (`folder`), `share.now`, `share.stop` |
| Your phone | `phone.status`, `phone.start`, `phone.renew`, `phone.stop` |
| Views | `board.open` (the large view, in the focused workspace) |

`parent` is a to-do's id or address, or `null` to clear it. Sub-issues go one level deep: a sub-issue cannot have its own, and a to-do with sub-issues cannot become one. `todos.get` adds `parent` and `children`; removing a parent keeps its sub-issues as plain to-dos.

Statuses are `backlog`, `ready`, `doing`, `review` and `done`.

## Projects

**Manage projects…** at the bottom of the focus menu (or **Projects** in Settings) lists every project, even one without to-dos. From a project's `⋯` menu:

- **Rename**: its to-dos follow, keep their addresses, and new ones keep its prefix (`WEB-12` stays `WEB-12`). A project filed in the repo named like it stays linked to that repo.
- **Add logo…**: a PNG, JPEG, WebP or SVG shown in place of the project's dot. Captain Kanban keeps a 64-pixel copy, which goes along to your other computers.
- **Colour** and **Repository**: the repository is an Orca workspace's repo (`project` in `workspaces.list`). Focusing on that repo shows the project's to-dos.
- **Folder**: **In Captain** (the to-dos live only in Orca), a folder in the repo, or **Other folder…**. See [Connect folder](#connect-folder).
- **Delete**: a connected project's to-dos are deleted from Captain Kanban and its files stay in the folder, so connecting again reads them back; a project without a folder moves its to-dos to No project. **Delete all** in the No project list clears the leftovers.

`+name` in quick add and the details' Project field create a project when it is new.

**Follow workspace** in the focus menu is how Captain Kanban starts. It makes the list follow the workspace open in Orca: the project linked to its repo (one with a folder first, then by name), else the repo when to-dos link to it, else All work. Worktrees of a repo show the same list, and the panel and the large view follow together. Picking anything else in the menu turns it off until you pick it again.

## Connect folder

A project lives in Captain Kanban only, or is connected to a folder in its repo and syncs both ways with it: each `.md` file in the folder is one to-do. Open the **Connect a folder** page from the folder button in the header, **Connect folder** in Settings › Projects, a project's `⋯` › **Folder**, or the line in an empty project. Pick the project, its repo and the folder, then **Connect**, or **Let an agent set it up**: a running agent (or **Copy prompt**) looks through the repo for existing to-do lists and turns each task into a file in the folder (request `projects.setup`: `name`, `repo?`, `folder?`, `terminalId`). The Guide's **To-dos as files** section explains it in short. Captain Kanban scans the repo and suggests folders that hold to-dos: files with front matter, or files in folders named like `todos` or `tasks` (`12 to-dos`, `8 files · 3 to convert`), plus `.kanso/todos` as a new folder. **Other folder…** takes any path inside the repo. Connecting reads the folder's files and writes the project's to-dos there; **In Captain** disconnects. Neither deletes a file, and Captain Kanban never commits.

**Without a listed repo:** choose **Enter folder path**. If Orca lists no repos, **Folder path** appears straight away. Enter the absolute path of the existing folder that holds the `.md` files, not the repo above it. Choose a project (or **New project…**, type a name and press Enter), then **Connect**. This replaces the project's repo link. The folder must be readable and writable; it won’t be created for you.

On Windows use `C:\work\repo\todos` or a WSL share such as `\\wsl.localhost\Ubuntu\home\user\repo\todos`, with your distro name. If `docs/todos` is a directory symlink, run `realpath docs/todos` in the repo in WSL, then enter the **target** as a share path. A path connects files only: Start and Send still need a workspace Orca can list. Opening files or the large view needs a local workspace.

- A file whose front matter has `kanso: list` holds many to-dos, one checkbox line each; see [List files](#list-files).
- Files keep their names. Only to-dos created in Captain Kanban get `<ADDRESS>.md` (`<ADDRESS>-2.md` on a clash).
- An address a file already has (`ref`, or a list line's) is kept as written; Captain Kanban adds one only when it is missing.
- Front-matter keys Captain Kanban does not know are kept when it writes the file.
- A file without front matter still reads: the title comes from its first `# heading`, else from the file name, and common keys such as `state`, `tags` or `url` are understood.
- `README`, `INDEX`, `CHANGELOG`, `LICENSE`, `CONTRIBUTING`, `AGENTS` and `CLAUDE` files, and names starting with `_` or `.`, are not to-dos.
- A file Captain Kanban cannot read is never overwritten. Manage projects shows `3 files need converting` under the project; click it for the files and their reasons, then **Send to agent** (a running agent) or **Copy brief**. The brief asks the agent to convert those files in place. Captain Kanban reads them as they change; the list shrinks until it is gone.
- A file without front matter that holds several tasks (at least two `- [ ]` lines at the start of a line, and no `# heading` on top, a list name such as `todo.md` or `backlog.md`, or tasks under two or more `## ` headings) shows to convert as `holds 5 tasks; add "kanso: list" to its front matter to read it as a list, or split it into files`. **Use as list** (`projects.makeList`: `name`, `file`) adds the marker and reads it as a [list file](#list-files). A `# Title` file whose checklist is its steps stays one to-do.
- `.kansoignore` in the folder lists files Captain Kanban never reads, one name per line (`#` comments; a trailing `*` matches a prefix). The brief asks agents to make a checklist a list file in place; a file they split instead stays untouched, with its name added there. Captain Kanban never writes it.
- A `todo.txt` in the folder or at the repo root (with `done.txt` next to it) shows under the project as `todo.txt · 3 tasks` with **Import**: one new `.md` per task, named from its title, with a `Source:` line in its notes. Priorities, dates, `+project` and `@context` labels, `key:value` pairs and links carry over; the `.txt` is never changed. Once imported it is not offered again until it changes. The request is `projects.importTodoTxt` (`name`, `file`, repo-relative).
- The details of a to-do in a connected project show its **File** (repo-relative) with **Open**, which opens it in the editor (`todos.openFile`, `id`).
- Under a connected project Manage projects also says when the folder is missing (**Reconnect**) or its repo is not open in Orca.

Each file looks like this:

```md
---
id: mx6gpan3-yubw1z
ref: WEB-12
parent: WEB-3
title: "Fix: the login bug"
status: doing
priority: high
size: M
labels: [auth]
links:
  - https://github.com/acme/web/issues/7
created: 2026-12-01T10:00:00.000Z
updated: 2026-12-02T09:30:00.000Z
completed:
---

Description in markdown.

## Notes

Notes in markdown.
```

Captain Kanban checks connected folders every 2 seconds (every 5 seconds after a minute with no changed file and no use of Captain Kanban) and reads a file once it has stopped changing for half a second, so edits from an agent or an editor show by themselves; its own writes are not read back. The header's Refresh button (shown when a project is connected), **Captain Kanban: Reload to-dos from files** and `todos.refresh` read at once. New files become to-dos (a `title` is enough), changed files update theirs, deleted files remove theirs. When both sides changed, the newer `updated` wins. `parent` (only on sub-issues) is the parent's address; an address it cannot find is reported and the to-do is kept as a plain one.

When a file or list item changed outside while you edited its to-do in Captain Kanban, the file wins and your edit is kept aside: the to-do's details say "Changed in the file while you were editing; your edit was not saved." **Use mine** writes your edit over it, **Keep file** drops it.

### List files

Many small to-dos can share one markdown checklist. A file in the folder whose front matter has the line `kanso: list` is read as one (its other front-matter lines are kept):

```md
---
kanso: list
---

## Doing
- [ ] GEN-2 Ship dark mode !high #ui acme/web#42 due:2026-12-20
  Follow the Orca theme in every view.
  Notes:
  Safari still flashes white on load.
  - [x] GEN-5 Theme tokens #ui done:2026-12-06
  - [ ] GEN-7 Details drawer !med @review

## Ready
- [ ] GEN-9 Rotate the GitHub token !high #security
```

- **Sections** set the status of the items under them, in any case: `## Backlog` (also Later, Someday), `## Ready` (To do, Todo, Open, Next), `## Doing` (In progress, WIP), `## Review` (In review), `## Done` (Closed, Shipped). Items before any section are Ready. Other headings and text are kept as they are and change no status.
- **Items** are `- [ ]` or `- [x]` lines (`* ` too) at the start of a line; `[x]` is done whatever the section. An optional address comes first, then the title and any of these tokens:

| Token | Means |
| --- | --- |
| `!high` `!med` `!low` | priority |
| `size:M` | size: XS, S, M, L or XL (`~M` is read too) |
| `#tag` | label |
| `^GEN-2` | parent |
| URLs, `owner/repo#123` | links |
| `@backlog` `@ready` `@doing` `@review` | status, over the section's |
| `key:value` | another field, such as `due:2026-12-20`, kept as written |
| `done:2026-12-06` | the day it was done; written when it is done |
| `created:2026-12-01` | the day it was made; kept when the line has it |

- **Description**: lines under an item indented at least two spaces (four under a sub-issue) that are not checkboxes. A description line that is exactly `---` is written back as `***`.
- **Sub-issues**: a checkbox indented two to four spaces under an item. Its status is `[x]`, else its `@status`, else its parent's section. Deeper checkboxes are part of its description.
- **Notes**: a line that is exactly `Notes:`, indented like the description, starts the notes; the lines after it, indented at least as deep, are the notes until the next item. Captain Kanban writes them after the description.
- Other dates, agent sessions and step checklists do not fit on a line: they stay in Captain Kanban, or the to-do needs its own file.
- When Captain Kanban reads the file, items without an address get one, written after the checkbox. That is the only change Captain Kanban makes to a list file without an edit in Captain Kanban.
- Editing a to-do rewrites only its own lines; a new status moves it to the end of that section (added when missing). New to-dos go to the end of their section, or under their parent. Captain Kanban re-reads the file right before writing; an item that changed outside since it was last read is not overwritten, and its to-do shows the conflict.
- A to-do created in Captain Kanban goes into the folder's list file when there is one (with several, the one named `todo-list.md` in any case, else the first by name); otherwise into `<ADDRESS>.md`.
- The details show its file as `agent/todos/todo-list.md › GEN-4` with **Open** and **Move to its own file** (`todos.moveToFile`, `id`): the line leaves the list and `<ADDRESS>.md` takes its fields. `todos.get` gives the list file as `file`, with `list: true`.
- Folder suggestions count list items as to-dos: `1 list · 12 to-dos`.
- Prefer separate files for bigger work and for agents working in parallel: two branches adding to the end of one section conflict when merged, and separate files never do.

**Problems** show in a bar at the top of the list, such as `todo-list.md: 2 lines not read · 1 warning · Show`; **Show** lists each as `file:line — message` with **Open**. A line not read (a malformed checkbox, a duplicate address, an item without a title) never removes its to-do: it stays as it was until the line reads again. A warning is a line read, maybe not as meant (`!urgent`, `@done`, a parent address no to-do has). The bar goes away once the file is fixed.

**Common mistakes** agents make in a list file:

- `- [] `, `-[ ]` or `- [ x]` instead of `- [ ] ` or `- [x] `.
- `!urgent` instead of `!high`, `!med` or `!low`.
- `@done` instead of `[x]`.
- Renumbering addresses; an address never changes.
- Deleting a finished line instead of checking it: a deleted line deletes its to-do.

### Repo-declared folders

A repo can declare its to-do folder in a committed `.kanso/config.json`, so everyone who opens it gets the same setup:

```json
{ "todos": "agent/todos", "prefix": "WEB", "project": "Web" }
```

`prefix` sets the project's addresses: 2–6 uppercase letters or digits, starting with a letter. It applies to new to-dos; existing ones keep their addresses, and numbering continues after any address a file already has. `project` names the project an offer creates; without it the project is named after the repo. **Settings › Projects** has a **Prefix** field per project, which writes `prefix` back to this file when the project is connected.

When an open repo's declared folder exists and no project is connected to that repo, a bar at the top of the list offers it: `2 repos keep to-dos in agent/todos · Connect · ×`. **Connect** connects each to the project linked to the repo or named like it, else to a new one named after the repo or by `project`, without rewriting a file. **×** dismisses the offer. **Default folder** on Captain Kanban's Settings page does the same for repos that have that folder but no config file.

## Large view

The expand button in the panel's header opens Captain Kanban in a tab of the focused workspace, with the list or the board; the tab keeps its own choice, so the panel's stays as it was. Close the tab to go back.

Orca opens tabs only for files in a workspace, so the tab is an empty file, `.captain/Captain board`, created there once and reused. A `.captain/.gitignore` beside it keeps both out of git; an existing one is left alone.

**Open Captain board** in Orca's new-file menu makes another such file, `untitled.captain`, where you choose. It is empty too: close its tab and delete it when you like, and no to-do is lost. When one is at the top of a repository on this computer, Captain Kanban adds `?*.captain` to that clone's own ignore list (`.git/info/exclude`, which is never committed), so git does not offer it. To commit one anyway, use `git add -f`.

## Settings

Change them in Orca's Settings or on Captain Kanban's own Settings page, behind the gear in its header.

| Setting | Default | |
| --- | --- | --- |
| **Notes pane** (`notes.enabled`) | on | Show the Notes pane under the to-dos. |

**Default folder** on Captain Kanban's own Settings page: repos with this folder and no `.kanso/config.json` are offered for connecting (see [Repo-declared folders](#repo-declared-folders)).

### Version and updates

**Settings › Info**, in the sidebar and the large view, shows the installed version, as written in the `orca-plugin.json` it shipped with. **Check for updates** asks GitHub for this repository's latest stable release (pre-releases and drafts never count) and says:

- **Up to date**: this copy is the latest release.
- **vX.Y.Z is out**: a newer release exists. **Get update** opens the steps: update it in Orca under **Settings › Plugins**. **Release notes** opens the release on GitHub.
- **Ahead of the latest release**: a development or pre-release build, newer than any release.
- Why it failed (no connection, no answer within 8 seconds, GitHub's hourly limit with the time to try again, an answer that is not a stable release), with **Try again**.

It checks only when you click, never in the background, and sends nothing about you. A copy loaded from a folder (`orca plugin dev load`) updates from that folder. Captain Kanban never downloads or installs anything itself.

Requests: `version.get` answers `{ version }`; `version.check` answers `{ state, current, latest }` with `state` `current`, `newer` or `ahead`, or `{ state: "failed", current, reason, retryAt? }`.

## Moving from the Storage setting

The **Storage** setting is gone; each project now has its own folder. If Storage was `files`, every project that wrote to `<repo>/.kanso/todos` is connected to `.kanso/todos` on update, with no file rewritten. If it was `orca`, nothing changes.
