<p align="center"><img src="images/icon.png" alt="" width="112" /></p>

<h1 align="center">Captain Kanban</h1>

<p align="center">Your GitHub and GitLab issues, your people and your agents on one board in <a href="https://orca.dev">Orca</a>.</p>

<p align="center">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="images/hero-dark.png" />
    <img src="images/hero-light.png" alt="The sidebar three ways: choosing repositories in the setup, the list with people on to-dos, and a to-do with its GitHub issue" width="960" />
  </picture>
</p>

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

## What is different from Todo Kanso

- **Issues**: pick the repositories open in Orca and their open issues become to-dos, and changes there (closed, edited, labelled, given to someone) show here within about half a minute. Comment, close, reopen, give an issue to someone or make a new one from a to-do, without leaving the board. Works with GitHub, GitLab and your own GitLab server. [More](docs/guide.md#issues)
- **People**: give a to-do to yourself or a teammate, not only to an agent. **Mine** shows what is yours. [More](docs/guide.md#people)
- **Your computers**: the same board on each one, through Dropbox, iCloud Drive or another folder you keep in sync. [More](docs/guide.md#your-computers)
- **Your phone**: the board as a small page on your phone, over Tailscale. [More](docs/guide.md#your-phone)
- **Logos**: give each project its own picture. [More](docs/guide.md#projects)
- **Columns**: hide the ones you don't use, or rename them. [More](docs/guide.md#columns)
- **For agents**: a column that starts an agent on each to-do you move there, a few at a time, on the computer you choose. [More](docs/guide.md#for-agents)
- **Setup** in four short steps, the first time you open it.
- **Looks**: AI Ship Captains colours, your own Orca theme or sticky notes, with outline, bold or filled icons.

Nothing changes on GitHub or GitLab unless you press a button that says so, and confirm it.

## What it keeps

List or board, projects, labels, priorities, sizes from XS to XL, sub-issues, checklists, notes, addresses such as `WEB-12`, agents that start from a to-do and move it as they work, and to-dos kept as `.md` files in your repository. The [guide](docs/guide.md) covers all of it.

## Updating

Update it in Orca under **Settings › Plugins**, or run `orca plugin update --all`, which updates every plugin you have. **Check for updates** in Captain Kanban's **Settings › Info** asks GitHub for the latest version, only when you click.

## Privacy

Your to-dos stay in Orca on your computer, unless you choose a synced folder to share them with your other computers. Captain Kanban collects nothing. [SECURITY.md](SECURITY.md) lists what it can reach and why.

## Licence

[MIT](LICENSE). The Archivo font is under the [SIL Open Font License](src/ui/fonts/Archivo-OFL.txt). The AI Ship Captains name and logo are not covered by the licence.
