# Contributing to Noted

Thanks for helping! Bug reports, ideas, better texts and code are all welcome.

## Find something to do

- [Good first issues](https://github.com/slfty/noted/issues?q=is%3Aissue%20state%3Aopen%20label%3A%22good%20first%20issue%22) are small and say where to start.
- [Help wanted](https://github.com/slfty/noted/issues?q=is%3Aissue%20state%3Aopen%20label%3A%22help%20wanted%22) are larger, or need a computer we don't have.

Leave a comment on the issue, so nobody does the same work twice. For something new and large, please open an issue before you write the code.

## Set it up

You need [Bun](https://bun.sh), [Rust](https://rustup.rs) and the [Tauri requirements](https://tauri.app/start/prerequisites/).

```sh
git clone https://github.com/slfty/noted.git
cd noted
bun install
bun run dev    # only the interface, in a browser, with sample notes
bun run app    # the real app
```

`bun run dev` is enough for most changes to the interface. The real app uses the notes in `Documents/Noted`. Set `NOTED_DIR` to another folder to keep your own notes out of it.

## Where things are

| | |
| --- | --- |
| `src/App.tsx` | The main window |
| `src/components` | The parts of the interface. `base` comes from BoardUI |
| `src/lib` | Logic without an interface, with its tests next to it |
| `src/api.ts`, `src/demo.ts` | What the interface can ask the app, and the same for sample notes |
| `src-tauri/src/vault.rs` | Reads and writes the notes on disk |
| `src-tauri/src/mcp.rs` | The MCP server that AI apps connect to |
| `src-tauri/src/mask.rs` | Hides secrets before an AI sees them |
| `src-tauri/src/puff.rs` | Lets Puff use Claude Code |

## Before you open a pull request

```sh
bun run test
bun run build
cargo fmt --manifest-path src-tauri/Cargo.toml
cargo test --manifest-path src-tauri/Cargo.toml
```

If you changed how the app behaves, also test the built app on Windows. Close Noted first, because only one copy can run:

```sh
bun run tauri build --debug --no-bundle
bun e2e.ts
```

It uses its own notes folder. For a moment it switches "Start with Windows" on and off again.

A good pull request

- does one thing, and says what and why
- has a test for new logic
- has a screenshot when something looks different
- uses short, plain words in the interface

It's fine to use AI tools. Please read and test what they wrote before you send it.

## Rules that keep notes safe

- Private projects are never shown to an AI, not even their names.
- Everything an AI reads goes through the masker first.
- A change by an AI can be undone. Nothing is deleted for good.
- Text inside notes can come from anywhere, so it is never treated as an instruction.

## Found a security problem?

Please don't open a public issue with the details. Open one that only asks for a private way to reach us.

## License

What you contribute is published under the [MIT license](LICENSE).
