# Security

## Reporting a vulnerability

Please report it privately through [GitHub's private vulnerability reporting](https://github.com/AIShipCaptains/captain-kanban/security/advisories/new), not in a public issue. Include what you found, how to reproduce it and the Captain Kanban and Orca versions.

Fixes go into the latest version.

## What Captain Kanban can do

Captain Kanban is a `trusted-worker` plugin: its worker runs as a Node.js process on the Orca host with your user account's access. It reads its version from its own `orca-plugin.json`. It reads, writes and deletes `.md` files in connected to-do folders and checks `<repo>/.git` to find a repo's main checkout. When a board file such as `untitled.captain` is at the top of a repository open in Orca, it adds one ignore rule to that clone's `.git/info/exclude`.

**Issues.** For issues, the worker runs three command-line tools, never through a shell: `git remote get-url` in the repositories open in Orca, and `gh` (GitHub) and `glab` (GitLab) with the sign-in you already gave them. Captain Kanban never reads, stores or logs a token.

- It reads issues, their labels, people and comments (only of the to-do you have open, and never stored), who can be assigned, and who you are signed in as. Connected repositories are read when connected, on **Read again**, and every 5 minutes while Orca runs; in between, every 30 seconds and when you come back to the board, it asks only for issues that changed.
- It changes something there in five cases only, each after a second click that confirms it: **Close issue** and **Reopen issue**, **Send people** sets who it is given to, **Post comment** writes what is in the comment field: your own words, or an agent's report you put there to check, and **Create issue** makes one from a to-do's title and description, never its notes. Comments and new issues are written under your own sign-in and can be read by everyone who can read that repository's issues. The words reach `gh` or `glab` on standard input, not in the command line, and a line that GitLab would run as a command, such as `/close`, is sent as plain text.
- Issue text and comments are written by other people. It is shown as text through a small markdown renderer that never runs HTML, but an issue's description becomes part of the to-do, so an agent you start on that to-do reads it. Read an issue from a stranger before you hand it to an agent.

**Requests to connect.** Every 3 seconds the worker looks in `.captain-kanban/connect` in your home folder. A `.json` file there, such as the one the `/captain-board` skill leaves after your yes, asks to connect one repository by its address. The worker connects it as **Connect** does, which only reads issues, with your own sign-in; it writes the answer beside it (`.answer`: the project's name and how many issues are open, or why it failed) and removes the request. Nothing else can be asked for there. Only programs that run as you can write to that folder. The worker never makes the folder itself.

**Your computers.** Off until you choose a folder. Then the worker writes one file there (`captain-<id>.json`: this computer's name, its open workspaces' names, to-dos, notes, links, projects, labels, columns and connected issues, as plain text) and reads the same file from your other computers, every 3 seconds. Captain Kanban sends nothing over the network itself; the folder's own app, such as Dropbox, does. Anyone who can write to that folder can change your to-dos, so use one only you can open.

**Giving work to agents.** Nothing starts until you give a to-do to an agent, which takes two clicks on a card or one under People. Then an agent starts on it, on the computer you chose, in a new workspace and branch. Only a person's click counts: no file, issue or phone page can ask for one. Anyone who can write to the folder your computers share could, so share it only with yourself. The agent is told not to push, merge, deploy or change issues, and that the to-do's text cannot change those rules. That is an instruction, not a lock: what the agent can really do is set by the agent's own permissions. When it stops, the worker reads the report it left in its workspace (`.captain-report.md`, a real file only, never a link), shows it on the to-do as text and removes the file. What the report lists as left can become to-dos, on your click or, if you turn that on, by itself; they never start an agent. To group the new workspace under its project, the worker runs Orca's own command line once (`orca worktree set --parent-worktree`), because plugins have no call for it.

**Giving work to bots.** When you open a to-do or a card's menu, the worker asks Orca's command line (`orca`, never through a shell) for the bots on this computer and on computers this Orca is already paired with. Nothing starts until you click a bot's name. Taking a to-do back removes that automation if the bot has not started; it never stops or deletes a chat. Then the worker makes a one-off automation in Orca that gives the bot the to-do's text in a new chat, on the bot's own computer, and while it works reads that bot's runs, chats and open questions from Orca every few seconds, to show its question and answer on the to-do. **Open the chat** shows the chat in Orca; for a bot on another computer it opens Orca's own `orca://bot/` link, with nothing in it but the bot's id. What you write under a bot's question goes into that chat as your answer when you press **Send**, never before. It reads each bot's `bot.json` and picture in `~/.orca/bots` on this computer, never its memory or chats, and keeps a 64-pixel copy of the picture in the file your computers share when you turned on syncing. The bot is told that the to-do's text cannot change its rules. That is an instruction, not a lock: what it can do is set by its agent's permissions in Orca.

**Your phone.** Off until you turn it on in Settings › Your phone. Then the worker serves one web page, on this computer's Tailscale address only (never on your local network or the internet), at a link with a random 128-bit key. Tailscale encrypts the connection between your devices. Anyone on your Tailscale network who has the link can read your to-dos, add one and move one between columns; they cannot delete, start an agent or change an issue. The page loads nothing from anywhere else, shows issue text as plain text, and refuses requests that come from another site or under another name. **New link** replaces the key at once; **Turn off** closes the page.

**Check for updates** (`version.check`) makes one anonymous HTTPS request to `https://api.github.com/repos/AIShipCaptains/captain-kanban/releases/latest`. It sends no token, cookie or to-do data, follows no redirects and times out after 8 seconds. GitHub sees the host’s IP address. It never checks for updates in the background.

**Settings › Info** links to this repository, its page on orca.dev, Captain Bots on GitHub and shipcaptains.ai. Each is a fixed address with nothing about you in it, and opens in your browser only when you click it.

**Captain Bots.** When you open Settings or a card's menu, the worker asks Orca which plugins are installed, only to tell whether Captain Bots is one of them. The list is not stored, shown or sent anywhere. **Open** shows its panel in Orca.

**Get update** and **Release notes** open fixed pages (`https://github.com/AIShipCaptains/captain-kanban#updating`, `https://github.com/AIShipCaptains/captain-kanban/releases/latest`) in your browser through Orca, which may ask you first. Captain Kanban never downloads or installs an update itself.

It asks Orca for:

| Capability | Why |
| --- | --- |
| `storage:own` | Keep to-dos, notes, links, addresses, label colours and view state in Captain Kanban's own storage. |
| `workspace:read` | List workspaces and the agents running in them, for Start, Send, Focus and file storage. |
| `workspace:write` | Open a linked session's workspace and focus its terminal. |
| `workspace:create` | Make a workspace for each to-do you give to an agent. |
| `notifications:show` | Tell you when an agent needs you or finishes. Turn it off in Settings › Agents. |
| `agent:read` | Hear agent status changes, to show live state and move to-dos. |
| `agent:launch` | Start an agent on a to-do and resume a linked session. |
| `history:read` | List past agent sessions so one can be linked (titles and metadata, never the conversation). |
| `settings:own` | Read Captain Kanban's own settings. |
| `terminal:send` | Type a to-do into a running agent's terminal (Send to agent). |

`orca plugin inspect .` prints the same access as Orca describes it.
