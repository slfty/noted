<p align="center">
  <img src="icon.png" width="96" alt="">
</p>

<h1 align="center">Noted</h1>

<p align="center">A notebook you share with your AI tools.</p>

![Puff finds a dead end in the notes, then creates a new project with a first note](docs/demo.gif)

<p align="center"><sub>Real answers from Claude Code, on made-up projects. The waiting is shortened.</sub></p>

When you work on something for days, half of it is remembering what you already tried. Noted keeps track of that for you and for the AI you work with, so neither of you walks into the same dead end twice.

It's made for developers and security researchers. Your notes are plain Markdown files on your own computer, with no account and no tracking.

![Noted with a list of notes and an open request](docs/screenshot.png)

## What you can do

**Pick up where you left off.** Mark notes as next step, worked or dead end. "Where was I?" shows you the state of a project in seconds.

**Paste anything.** Requests, curl commands, JSON, diffs and stack traces are formatted for you. Screenshots go straight into the note.

**Work with your AI.** Let it read your notes, suggest new ones or edit them. You see what it changed in your notes and can undo it.

**Plan and sketch.** Move notes between to do, doing and done, give them a due day, or draw a quick diagram.

**Sections.** Group your projects in the sidebar. Drag projects and sections to sort them, or use their menus.

**Ask Puff.** The blue character in the corner finds what you already tried and warns you about dead ends. It only searches your notes on your computer. If you have Claude Code, you can let Puff use it with your own account. Then you can also tell Puff to create projects and to write, change, move or trash notes. You choose the model, whether Puff may change things, and if the chat is a blue cloud or a normal panel in Settings, under AI. You can turn both off there too.

**Connect your notes.** Type `[[` to link to another note. Each note also shows which ones link to it.

**Track what you found.** Turn on **Security research** in Settings for this and the next two. Give a note a type and a severity, and keep the link, day and bounty of your report. The findings page shows what still needs a report, across all projects. If nobody answers, Noted reminds you.

**Import requests.** Pick requests from a HAR file, or from "Save items" in Burp, and turn them into notes.

**Write it up.** Turn your notes into a bug report with steps, impact and proof.

**Write things down quickly.** Press `Ctrl+Shift+Space` in any app to save a thought while Noted is running.

## Get started

[Download Noted for Windows](https://github.com/slfty/noted/releases/latest) and run the installer. It isn't signed yet, so Windows may show a warning.

Noted tells you when there is a new version and asks before it installs anything. Connected AI apps may have to reconnect after an update.

Noted has only been tested on Windows 11. If you'd rather build it yourself, see [Development](#development).

## Connect your AI

Click **Connect AI** in the app and pick yours. There are steps for Claude, ChatGPT and Codex, Cursor, VS Code and Gemini CLI. Other apps work too, if they support local MCP servers. AI websites can't connect, because Noted only runs on your computer.

You decide for each project what an AI may do:

| Access | What it means |
| --- | --- |
| Private | AIs can't see the project. This is the default. |
| Read and suggest | They can read notes. You accept or discard what they add. |
| Read and edit | They can also write, change, move and trash notes. |

An AI can also create a new project when you ask for one. It can read and edit that project until you change the access.

## Good to know about privacy

- What an AI reads goes to the company behind it.
- Puff only uses Claude Code after you turn that on. Your question and notes from the open project then go to Anthropic, and Puff can look things up in your other shared projects. Private projects are never sent. Puff follows the access you set for each project. Claude Code only gets the tools of Noted, so it can't open other files or run commands for Puff.
- Common keys, tokens, cookies and passwords are hidden before an AI sees them. This can miss unusual ones, and it doesn't hide names or email addresses.
- Nothing is hidden inside pictures. AIs don't get to see them, but check them before you share a report.
- Notes can contain text from websites that tries to trick an AI. Noted tells AIs not to follow it, but that's no guarantee.
- Noted asks GitHub for new versions. You can turn that off in the settings. It sends nothing about you or your notes.
- Your files are not encrypted.

## Your files

Everything is in `Documents/Noted`, with one folder per project. You can open the notes in any editor, and changes show up right away. Deleted notes stay in the trash until you empty it.

## Shortcuts

| Keys | |
| --- | --- |
| `Ctrl+K` | Search and commands |
| `Ctrl+N` | New note |
| `Ctrl+Shift+Space` | Quick note from any app |
| `Ctrl+Shift+B` | Show or hide projects |
| `Ctrl+,` | Settings, with all other shortcuts |

## Development

You need [Bun](https://bun.sh), [Rust](https://rustup.rs) and the [Tauri requirements](https://tauri.app/start/prerequisites/).

```sh
git clone https://github.com/slfty/noted.git
cd noted
bun install

bun run app            # start the app
bun run dev            # only the interface, with sample notes
bun run test           # interface tests
cargo test --manifest-path src-tauri/Cargo.toml
bun run tauri build    # build the installer
bun e2e.ts src-tauri/target/release/noted.exe    # test the built app
```

A copy you build yourself doesn't update itself. `bun run release` makes the signed installer for a release and needs the signing key.

The app is built with [Tauri](https://tauri.app), React and Rust. The interface uses components from [BoardUI](https://github.com/BoardUI/boardui).

## Contributing

Help is welcome, and so are ideas and bug reports. [CONTRIBUTING.md](CONTRIBUTING.md) explains how to start, and the [good first issues](https://github.com/slfty/noted/issues?q=is%3Aissue%20state%3Aopen%20label%3A%22good%20first%20issue%22) are small. If Noted is useful to you, a star helps others find it.

## License

[MIT](LICENSE). BoardUI is MIT too, and its license is in [`src/components/base/LICENSE`](src/components/base/LICENSE).
