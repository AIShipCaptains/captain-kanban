<p align="center"><img src="images/icon.png" alt="" width="112" /></p>

<h1 align="center">Captain Kanban</h1>

<p align="center">Your GitHub and GitLab issues, your people and your agents on one board in <a href="https://orca.dev">Orca</a>.</p>

<p align="center"><img src="images/hero.png" alt="Your whole crew, on one board: GitHub and GitLab issues, people and agents side by side in Orca" width="960" /></p>

Free and open source, made by [AI Ship Captains](https://shipcaptains.ai). It is based on [Todo Kanso](https://github.com/0xskars/todo-kanso) by 0xskars.

## Install

```sh
orca plugin install AIShipCaptains/captain-kanban
```

Open **Captain Kanban** in Orca's right sidebar. A short setup asks for your name, your issues, the look and the agent you use most. You can skip any step.

To read issues, it uses the sign-in of GitHub's and GitLab's own tools. If you don't have them yet, the setup shows the one line to paste in a terminal:

```sh
gh auth login --hostname github.com       # GitHub, with https://cli.github.com
glab auth login --hostname gitlab.com     # GitLab, or your own server's address
```

## What it does

### Give work to agents

<p align="center"><img src="images/feature-agents.png" alt="The board with to-dos in line, at work and finished by agents, and a card's menu to give it to an agent or a bot" width="880" /></p>

- **Give a to-do to an agent** like you give it to a person. It waits in Ready until an agent is free, moves to In progress when it starts, and to In review when it finishes.
- **You decide how many** work at once, which agent, and on which computer. **Pause** is at the top of the board.
- **Each agent has its own copy** of the project and its own branch, and is told not to push or merge.
- **See what happened**: each to-do shows its agent's report. One that has a question stands out, and you get a notification. Post a report on its issue, and turn what is left into new to-dos.
- **Or give it to one of your Orca bots**: the card follows the bot, and its question or answer shows on it. [Captain Bots](https://github.com/AIShipCaptains/captain-bots) gives bots a role and limits.
- **Or start one by hand**: pick the workspace, send a to-do to an agent that is already running, or come back to a past session.

[More about agents](docs/guide.md#giving-work-to-agents)

### Your issues

<p align="center"><img src="images/feature-issues.png" alt="Connecting repositories, the comments of a GitHub issue, and making a new issue from a to-do" width="880" /></p>

- **GitHub, GitLab and your own GitLab server**: pick the repositories open in Orca and their open issues become to-dos.
- **Changes there show here** within about half a minute: closed, edited, labelled or given to someone.
- **Comment, close, reopen**, give an issue to someone, or make one from a to-do, without leaving the board.
- **Nothing changes on GitHub or GitLab** unless you press a button that says so, and confirm it.

[More about issues](docs/guide.md#issues)

### People, sizes and priorities

<p align="center"><img src="images/feature-people.png" alt="The board with people, priorities and T-shirt sizes on its cards, and the same choices in the details" width="880" /></p>

- **People**: give a to-do to yourself or a teammate. The **People** filter shows yours, everyone else's, or one person's.
- **Sizes** from XS to XL, as T-shirts, and **priorities**, each in its own colour. Show only one size or sort by priority.
- **Columns**: hide the ones you don't use, or rename them. Long ones show ten cards, then **Load more**.

### Everything about a to-do

<p align="center"><img src="images/feature-details.png" alt="The list in the sidebar, a to-do with its details, and a note" width="880" /></p>

- **List or board**, in the sidebar or as a large tab, for one project or all of them. It can follow the project you have open.
- **Checklists, sub-issues, labels, links** and an address such as `WEB-12` for each to-do.
- **Notes** beside your to-dos, in Markdown.
- **Links** for each project: staging, designs, dashboards.
- **Projects** with their own colour or logo.
- **Files**: keep to-dos as `.md` files in your repository, where your agents can read and change them.

### Every computer, and your phone

<p align="center"><img src="images/feature-everywhere.png" alt="The board shared by two computers, and the same to-dos on a phone" width="880" /></p>

- **Your computers** show the same board through Dropbox, iCloud Drive or another folder you keep in sync. Ask an agent on one from the other. [More](docs/guide.md#your-computers)
- **Your phone** shows it as a small page, over Tailscale. [More](docs/guide.md#your-phone)

### Your look

<p align="center"><img src="images/feature-looks.png" alt="The board in four of its six looks: Candy, Blueprint, Terminal and sticky notes" width="880" /></p>

- **Six looks**, light or dark: AI Ship Captains, your own Orca theme, sticky notes, Terminal, Blueprint and Candy.
- **Outline, bold or filled icons.**

The [guide](docs/guide.md) covers all of it.

## Updating

Update it in Orca under **Settings › Plugins**, or run `orca plugin update --all`, which updates every plugin you have. **Check for updates** in Captain Kanban's **Settings › Info** asks GitHub for the latest version, only when you click.

## Privacy

Your to-dos stay in Orca on your computer, unless you choose a synced folder to share them with your other computers. Captain Kanban collects nothing. [SECURITY.md](SECURITY.md) lists what it can reach and why.

## Licence

[MIT](LICENSE). The Archivo font is under the [SIL Open Font License](src/ui/fonts/Archivo-OFL.txt). The AI Ship Captains name and logo are not covered by the licence.
