# Changelog

All notable changes are listed here. The format follows [Keep a Changelog](https://keepachangelog.com/en/1.1.0/), and versions follow [Semantic Versioning](https://semver.org/).

Captain Kanban starts from Todo Kanso 0.5.3. The entries below 0.1.0 are Todo Kanso's own.

## [Unreleased]

## [0.19.0] - 2027-01-02

### Added

- **Answer a bot on its card's details**: pick one of its choices or write your own, and it goes on in its chat. It works for a bot on another computer too, and for one that has finished, to ask for more.
- **A link to a bot's chat** on its card, while it works too. For a bot on another computer, click the bot in Orca's sidebar after it.

### Changed

- A bot's question shows all it wrote, not only the choices.
- A to-do's details have **People** and **Bots** apart. Each has one menu in place of a button per name, and who you pick shows as a chip.
- A bot shows **its own picture** from Orca on cards, in menus and in the details. Those of bots on another computer come along when your boards sync, once that computer has this version too.

### Fixed

- **Filters stay** when you leave the sidebar or the board tab and come back. They still start fresh when you go to another project.

## [0.18.0] - 2027-01-02

### Added

- **`@` in Add a to-do** gives it to someone as you write it: a person, an agent or one of your bots, from a list that narrows as you type. Agents and bots start on it once it is added. In sub-issues, on the phone page and from `todos.add`, `@name` works for people you already have.
- **A People filter** in place of Mine: mine, not mine, nobody yet, or one person, each with its count.
- **Bots on your other computers** can be given to-dos: those Orca is paired with are listed, with the computer's name.
- **Point at a card or row** to read its full title and the start of its description.

### Fixed

- **“1 needs you”**, and the counts beside it, are about the project on show, not every project.
- A card given to a bot that was since deleted in Orca says so and can be taken back, instead of staying at work.

## [0.17.0] - 2027-01-02

### Added

- **The `/captain-board` skill can connect a repository for you.** After you say yes, it leaves a request in `.captain-kanban/connect` in your home folder; Captain Kanban connects that repository, brings its issues in and answers. Connecting still only reads issues.

### Changed

- **Get Captain Bots** opens its page in the Orca store.

## [0.16.0] - 2027-01-02

### Added

- **Take it back** from a bot at any time, with the × beside its name. One that has not started yet does not start; one at work can be stopped in its chat, which opens from there.
- **Answer**, on a card that needs you: opens the bot's chat or the agent's window.
- **Agents**, a filter: to-dos of one agent, one bot, any bot, or only those that need you.
- **Captain Bots** in Settings › Info and Settings › Agents: open it when you have it, or get it.

### Changed

- The robot on a card opens a menu: choose an agent or one of your bots.
- The agents at the top of the board are one small pill, at the left, with a pause button. It counts bots too.

### Fixed

- A to-do given to a bot kept its question for good when another computer ran an older version. The bot and its chat are found again.
- A bot whose helper is still at work is not shown as finished.

## [0.15.0] - 2027-01-02

### Added

- **Give a to-do to one of your Orca bots**, under People in its details. The card follows the bot: in progress, its question, then its answer in In review. Works with bots on this computer, and with [Captain Bots](https://github.com/AIShipCaptains/captain-bots), which gives them a personality.

### Changed

- **A new icon:** our boat, with a sail of three columns, so it is easy to tell from Captain Bots.

## [0.14.1] - 2027-01-01

### Fixed

- A follow-up you added can be renamed or deleted without being offered again.

## [0.14.0] - 2027-01-01

### Added

- **Left to do**: what an agent's report says is left can become to-dos, one at a time or all at once. **Add what is left to the board**, in Settings › Agents, does it by itself.
- **Post it on GitHub or GitLab**: puts an agent's report in the issue's comment field, to check before you send it.
- **Done can be hidden** like any other column. Its to-dos stay done, under Done in the sidebar.

### Changed

- Claude and Cursor show their own icons instead of a robot.
- In Orca's plugin list it is called **AI Ship Captains · Captain Kanban**, and Settings › Info links to its page on Orca's website.

## [0.13.1] - 2027-01-01

### Changed

- **Copy** is the first button on a card.
- Dragging to another column is easier: drop a card anywhere in the column, on its title or below its last card. Held over a card in another column, it no longer becomes a sub-issue; within its own column it still does.

### Removed

- The speech bubble that put a to-do in an agent's chat. **Send to session** in the details still sends one.

## [0.13.0] - 2027-01-01

### Added

- **Links**: a pane for each project's useful addresses, such as staging, designs and dashboards. It sits under the notes in the sidebar and under the board in its tab, shows the project in view, and is shared between your computers. Update every computer before you add links: an older version deletes them from the shared folder.

## [0.12.0] - 2027-01-01

### Added

- **Reports from agents**: when one stops, its to-do shows what it did, or its question, on every computer.
- **Needs you** stands out: the card is outlined and shows the question, and a button at the top opens it.
- **Notifications** when an agent needs you or finishes, on each computer that shows the board. This is a new permission, so Orca asks you to approve the update. Turn them off in Settings › Agents.
- **Three looks**: Terminal, Blueprint and Candy.

### Changed

- An agent that stops to ask is marked **Needs you** and stays in In progress, not **Finished**.
- A to-do whose turn has come says **Starting…**, not **In line**, while the other computer hears of it.
- New workspaces sit under the project's main one in Orca's sidebar.

## [0.11.0] - 2027-01-01

### Changed

- **Agents are given work like people.** The For agents column is gone: press the robot on a card, or **+ Claude** under People, and the to-do waits in Ready until an agent is free. To-dos in the old column move to Ready; those already in line keep their turn. Update every computer that shares a board together.
- **Pause** is at the top of the board and the list.
- **Settings** is in tabs: General, Look, Board, Agents and Info.

## [0.10.0] - 2027-01-01

### Added

- **Load more**: a long column or list group shows its first 10 to-dos, and 10 more with each click. A card dropped at the end lands after the ones you see.

### Changed

- On cards, people come first, then priority and size, smaller and on the left.
- The empty For agents column has room around its text.

### Fixed

- Sticky notes no longer straighten when pointed at, which made their text wobble.

## [0.9.0] - 2027-01-01

### Added

- **Size filter**, beside Priority: see one size, or the to-dos without one. Both filters work together.
- **Into the chat**: the speech bubble on a card or row copies the to-do and puts it in your agent's chat, without sending it. When several agents could take it, you choose.

### Changed

- Sizes are small T-shirts, from green (XS) to red (XL).
- On cards, priority and size sit beside the people, and the buttons shown on pointing stand in a column.
- On Sticky notes, priorities keep their colours: red, orange and blue.

## [0.8.0] - 2027-01-01

Update every computer that shares a board together: 0.7.1 does not know sizes, and a to-do changed there loses its size.

### Added

- **Sizes**: give a to-do XS, S, M, L or XL under **Size** in its details. The size shows on its row, its card and the phone page.
- Type `~M` in quick add to set a size, or in the search box to see only that size.
- Sizes are kept in files (`size: M`) and list files (`size:M`), and an issue label such as `size: M` or `size/M` sets one.

## [0.7.1] - 2027-01-01

### Fixed

- **Too many panel requests**: several quick changes in a row could hit Orca's limit, and the last one was refused. The board now reads only what changed, and a change that still meets the limit waits and is sent again.

## [0.7.0] - 2027-01-01

### Added

- **Info**, a tab in Settings: the version and its update check, help, and who makes Captain Kanban.
- The guide explains Orca's `<>` button beside a board tab, which shows the empty file behind it.

## [0.6.0] - 2027-01-01

Update every computer that shares a board together: 0.5.0 does not know the new column and would move its to-dos to Ready.

### Added

- **For agents**, a column you turn on in Settings. Move a to-do there and an agent starts on it, in its own copy of the project on its own branch. The next one starts when one finishes, and finished work waits in In review. Choose the computer, the agent and how many run at once; pause it from the column. Agents are told not to push, merge, deploy or touch issues.
- **Start an agent on another computer.** A to-do's details list the workspaces open on your other computers too; that computer starts the agent, and its state shows on each one.
- The status bar counts the to-dos whose agent needs you.

It asks for one more permission, to create workspaces, so Orca asks you to approve it again.

### Fixed

- Stopping **Your computers** and starting it again no longer lists the same computer twice.
- The focus menu no longer lists a repository beside the one project that holds all its to-dos.

## [0.5.0] - 2027-01-01

### Added

- **Comment** on a to-do's GitHub or GitLab issue from its details.
- **Reopen** an issue from a to-do you moved back out of Done.
- **Make a to-do an issue** in a repository connected to its project. Its title and description are sent, never its notes, and the to-do follows the issue from then on.

Each of these asks again before anything is sent.

### Fixed

- With Sticky notes in the dark, text in the setup's and Settings' fields was too pale to read.

## [0.4.1] - 2027-01-01

### Changed

- Settings and Your phone name the computer they change. An Orca window connected to another computer still changes the one you sit at.

### Fixed

- A board made from Orca's new-file menu (`untitled.captain`) no longer shows up as a file to commit. It only opens the board in a tab; your to-dos are not in it, so it is safe to delete.

## [0.4.0] - 2027-01-01

### Added

- **The board on your phone.** Settings › Your phone opens a small page on this computer's Tailscale address: read the board, add a to-do and move it between columns. Off until you turn it on; the link is secret and can be replaced.
- On the board, each card has two quiet buttons while you point at it: open its issue on GitHub or GitLab, and copy its number and name (`#20 Fix login`).
- **Sticky notes**, a third look: paper notes, a colour per project, titles in a hand.
- Links to GitHub and GitLab, self-hosted GitLab too, show that site's mark.

## [0.3.0] - 2027-01-01

### Added

- **Comments** of a to-do's GitHub or GitLab issue show in its details.
- **Logos**: give a project its own picture, from its menu in Projects.
- A label changed on an issue follows here: its priority, its labels, and its column when the label names one, such as `Doing`.

### Changed

- Issues closed, edited, labelled or given to someone on GitHub or GitLab show here within about half a minute, instead of up to 5 minutes, and at once when you come back to the board.
- The list starts on the project of the workspace open in Orca. Pick anything else in the menu at the top to turn that off.

## [0.2.0] - 2026-12-31

### Added

- **Your computers**: the same to-dos, projects, notes and columns on each computer, through a folder you already keep in sync, such as Dropbox or iCloud Drive. Turn it on in Settings, on each one.
- **Columns**: hide the ones you don't use and give the others your own names, in Settings.
- The open workspace now shows above the list, with the project it is linked to, or a button to link it.

### Changed

- Rows and cards no longer show a link to the repository or the issue; it is in the details.

## [0.1.0] - 2026-12-31

### Added

- **Issues**: connect GitHub and GitLab repositories, including your own GitLab server. Open issues become to-dos, and later changes follow without overwriting yours. Closing an issue or changing its people from here takes a confirmed click.
- **People**: give a to-do to yourself or anyone else, by name or login. **Mine** shows only yours.
- **Setup**: four short steps the first time: your name, your issues, the look and your usual agent. Run it again from Settings.
- **Colours**: Captain (AI Ship Captains) or Orca (your Orca theme).
- **Icons**: Outline, Bold or Filled.

### Changed

- The panel follows Orca's light and dark from the start, and the light or dark switch moved from the header to Settings.
- The large view's file is `.captain/Captain board`, so Captain Kanban and Todo Kanso can be installed together.

## [0.5.3] - 2026-12-27

### Fixed

- **Connect a folder** accepts an existing to-do folder by absolute path, including a WSL share on Windows, even when Orca lists no workspaces ([#13](https://github.com/0xskars/todo-kanso/issues/13)).

## [0.5.2] - 2026-12-16

### Added

- Settings now shows your installed version. **Check for updates** asks GitHub for the latest stable release only when you click. If a newer version is available, you can read the release notes or open Todo Kanso in Orca’s plugin directory to update.

## [0.5.1] - 2026-12-16

### Changed

- Connected folders are checked every 5 seconds instead of 2 after a minute with no changed file and no use of Todo Kanso; a change, a request or an agent event goes back to every 2 seconds at once.

### Fixed

- A new to-do file, or one made by **Move to its own file**, no longer takes the name of a file that differs only in case (`web-3.md` for `WEB-3.md`): on Windows and macOS that wrote over the other file. It gets `WEB-3-2.md` instead.
- The Agent row in a to-do's details fits a narrow panel: Start, Link a past session, Send to session and Copy for agent stack under the pickers, a session's state drops under its agent, and the workspace and session lines show their full text on hover.

## [0.5.0] - 2026-12-11

### Added

- **List files**: a `.md` file whose front matter has `kanso: list` holds many to-dos, one checkbox line each. Sections set the status, `[x]` is done, quick-add tokens set priority, labels, links and parent, `key:value` keeps other fields, indented lines are the description and indented checkboxes are sub-issues. Editing a to-do rewrites only its own lines; new to-dos go to the end of their section, or to the folder's list file when it has one.
- **Move to its own file** under **File** in a list item's details writes it to `<ADDRESS>.md` with the same fields. Request: `todos.moveToFile`.
- **Use as list** on a file reported as holding several tasks adds the `kanso: list` marker and reads it as a list file. Request: `projects.makeList`.
- **Repo-declared folders**: a committed `.kanso/config.json` (`{ "todos": "agent/todos" }`) names a repo's to-do folder; open repos that have it and no connected project are offered in a bar at the top of the list, with **Connect** and dismiss. Requests: `folders.offers`, `folders.connectOffers`, `folders.dismissOffer`.
- **Address prefixes**: a project's prefix is 2–6 uppercase letters or digits, starting with a letter. **Settings › Projects** shows each project's prefix, and **Prefix…** in its menu changes it, with the next address as a preview; a new prefix applies to new to-dos only, and existing ones keep their addresses. Request: `projects.setPrefix`.
- `.kanso/config.json` takes `prefix` and `project`: the prefix applies when connecting and on every read, and `project` names the project an offer creates.
- Settings › **Default folder**: repos with this folder and no config file are offered too. Requests: `folders.default`, `folders.setDefault`.
- Guide: a **List files** section; the instructions for agents explain adding and updating a line in a list file, and list the common mistakes.
- **Auto-reload**: Todo Kanso reads a connected folder's changed, new and deleted files within a few seconds, once a file stops changing. Refresh still reads at once.
- **Problems bar** at the top of the list: list-file lines Todo Kanso cannot read, and warnings for lines read maybe not as meant, with the file, line and **Open**. A to-do whose line cannot be read stays as it was. Request: `files.open`.
- **Conflicts**: when a file changed outside while you edited its to-do, the details say so, with **Use mine** and **Keep file**. Request: `todos.resolveConflict`.
- **Delete all** for the No project scope clears every to-do without a project in one step, after a confirm. Request: `todos.removeAll` with `scope`: `none`.
- To-dos and notes are stored in parts, so a list past 256 KB is kept; the index is written last and an interrupted save leaves the previous data.
- **Notes and dates in list files**: a `Notes:` line under an item's description starts its notes; `done:YYYY-MM-DD` is written when an item is done, and `created:` is kept.
- The list can follow the workspace open in Orca: **Follow workspace** in the scope menu.

### Changed

- A file holding several tasks says how to read it as a list: `holds N tasks; add "kanso: list" to its front matter to read it as a list, or split it into files`.
- The conversion brief makes a checklist a list file in place and splits only other files; the setup brief writes small tasks into `todo-list.md` and bigger ones as their own files.

### Fixed

- A file changed outside since Kanso last read it is read before Kanso writes it, so the file's edits stay and only the fields edited in Kanso are applied. A field changed on both sides keeps the file's value, with a conflict to choose. A file renamed or deleted outside is no longer recreated by a write; the next read decides.
- Connecting a folder again matches its files to existing to-dos by `id`, then by address, so no duplicate to-dos are made; a matched to-do moves into the project.
- Deleting a connected project deletes its to-dos from Kanso instead of leaving them in No project; its files stay and come back if it is connected again.
- An address read from a file is kept as written when no project uses its prefix: it is no longer renumbered, numbering continues after it, and an edit no longer rewrites its `ref`.

## [0.4.2] - 2026-12-08

### Changed

- **Connect a folder** asks for the repo first, then the folder, then the project; the project defaults to the one linked to that repo, or a new one named after it. `projects.folders` takes `repo` alone.
- A file's `status` accepts the same words as `state` (open, closed, in-progress, …).

### Fixed

- Choosing a folder before a project no longer leaves the list on "Scanning…"; a scan ends with folders or an error and Retry.
- Folder suggestions count only the files they read, so a large folder shows its file count instead of conversions nobody checked; documents with only a title or date, and prose folders such as plans or brainstorms, are no longer offered.

## [0.4.1] - 2026-12-07

### Added

- **Import todo.txt**: a `todo.txt` (and `done.txt`) in a connected folder or at the repo root shows under its project in Manage projects; **Import** writes one to-do file per task and leaves the original. Request: `projects.importTodoTxt`.
- `.kansoignore` in a connected folder lists files Todo Kanso does not read.
- **Connect a folder** page: pick a project, its repo and a folder. Open it from the folder button in the header, **Connect folder** in Settings › Projects, a project's ⋯ › Folder, or an empty project.
- **Let an agent set it up**: an agent finds existing to-do lists in the repo and writes one file per task. Request: `projects.setup`.
- Details of a to-do in a connected project show its **File** with **Open**. Request: `todos.openFile`.
- Guide: a **To-dos as files** section.
- Settings › **Theme**, for narrow panels where the header hides its theme button.

### Changed

- A file without front matter that holds several tasks is listed for conversion instead of read as one to-do.
- Folder suggestions count only files with front matter, or files in folders named like todos or tasks; a docs folder is no longer offered.
- Connecting a folder never rewrites the files already in it; a file changes only when you edit its to-do in Todo Kanso.
- The conversion and setup briefs find checklist files, skip prose and design notes, keep titles to the task's first sentence, and leave every other file as it is.

### Fixed

- **Send to agent** and **Send to session** no longer fail on long text; it arrives as one paste.

## [0.4.0] - 2026-12-07

### Added

- **Sub-issues**: a to-do can sit under another, one level deep. Type `^WEB-12` in quick add to add one; it starts with its parent's project and labels.
- A parent shows its sub-issue progress (`2/3`) on rows and cards; a sub-issue shows `↳ WEB-12`. Details list a to-do's sub-issues with an inline "Add sub-issue", and a sub-issue's Parent row opens or detaches its parent.
- "Make sub-issue of…" in details, dragging a to-do onto another, or turning a checklist item into a sub-issue.
- Settings › Sub-issues: keep them in their status, or list them under their parent.
- Hand-offs name a sub-issue's parent, and list a parent's sub-issues with their status.
- Requests: `todos.add` and `todos.update` take `parent` (an id or address; `null` clears it); `todos.get` returns `parent` and `children`. Removing a parent keeps its sub-issues.
- File storage writes `parent: WEB-12` on sub-issues and reads it back on Refresh.
- **Connect folder** ([#1](https://github.com/0xskars/todo-kanso/issues/1)): a project's `⋯` › Folder in Manage projects connects it to a folder in its repo, syncing both ways. Todo Kanso suggests folders that hold to-dos, with what each holds; **Other folder…** takes any path. Disconnecting deletes nothing.
- **Convert with agent**: files Todo Kanso cannot read are listed under their project with the reason; **Send to agent** or **Copy brief** hands an agent the job of converting them. Refresh shows what is left.
- Lenient reading: a file without front matter reads its title from the first heading or its name, and common keys such as `state`, `tags` and `url` are understood.
- Requests: `projects.folders`, `projects.connect`, `projects.disconnect`, `projects.convert`; `todos.refresh` takes `project`.

### Changed

- Settings › Storage is replaced by a folder per project. Projects that used `files` are connected to `.kanso/todos` automatically, with no file rewritten.
- Files in a connected folder keep their names; only to-dos created in Todo Kanso are named `<ADDRESS>.md`.
- Front-matter keys Todo Kanso does not know survive its writes, and a file it cannot read is never overwritten.
- The header's Refresh shows only when a project is connected to a folder.

### Fixed

- The panel escapes every value it puts into HTML, statuses, priorities and colours included, closing two code-scanning alerts.

## [0.3.0] - 2026-12-06

### Added

- A **Guide** page behind the **?** in the header, or in Settings: the basics, quick add, keys and gestures, working with agents, good practice, and instructions to copy into AGENTS.md or CLAUDE.md. It opens once by itself on a fresh install.

## [0.2.2] - 2026-12-04

### Changed

- New cover and README images: the sidebar panels front and centre, in light and dark.

## [0.2.1] - 2026-12-03

### Added

- An icon: three stones, settled, on a black tile.
- **Open large**: the expand button in the panel's header opens Todo Kanso in a tab, with the list or the board.
- Request `board.open`.

### Fixed

- Long rows no longer scroll the sidebar sideways: titles end in "…" on one line, the address and priority always show, and links, labels and other details give way on a narrow list.
- Long labels, links, project names and code in the details, notes and board cards wrap or end in "…" instead of widening the panel.

### Changed

- A repo on this computer shows as its folder name, with the full path on hover.
- The focus menu leaves out repos that only finished to-dos link to, unless a project links the repo or it is in focus.
- The focus menu shows more before it scrolls.

## [0.2.0] - 2026-12-03

### Added

- **Manage projects**, from the bottom of the focus menu or Settings: rename a project (its addresses stay), change its colour, link it to a repo, or delete it (its to-dos move to No project and keep their addresses).
- Projects can exist without to-dos; they show in the focus menu and the Project field's suggestions.
- A project's linked repo decides where its `.kanso/todos` files go, and focusing on that repo shows its to-dos.
- A **Settings** page behind the gear in the header: Notes pane, Storage and Projects, in step with Orca's Settings.
- Requests `projects.list`, `projects.add`, `projects.update` and `projects.remove`.

### Changed

- Kanso is now called **Todo Kanso**, so it is easier to find in the Orca plugin directory. Its id, repository, data and addresses stay the same.

## [0.1.0] - 2026-12-03

### Added

- To-dos with five statuses (Backlog, Ready, In progress, In review, Done), drag to move or reorder.
- List and board in the right sidebar, and the board in its own tab; open count in the status bar.
- Projects, labels with colours, priority, markdown descriptions and notes with checklists, search.
- Quick add: `#label`, `!priority`, `+project` and links in one line.
- Links to repos, issues and PRs; focus on one project, repo or workspace; progress bar.
- Per-project addresses such as `WEB-12` on rows, cards and the details (a click copies it), read with `todos.get`.
- Agent sessions: start, claim, link, open or resume, with live state and automatic status.
- Send a to-do to an agent already running in an Orca terminal as one paste, or copy it for an agent.
- Notes pane: temporary markdown notes and `.md` files, with copy, delete and Undo.
- Back and forward with swipes, Cmd+[ / Cmd+] and the mouse's buttons.
- Created, updated and completed dates.
- Optional file storage in `<repo>/.kanso/todos/*.md`, with a Refresh button and **Todo Kanso: Reload to-dos from files**.
- Settings: **Notes pane** and **Storage**.
- Requests for agents and scripts through `orca plugin dev request`.
