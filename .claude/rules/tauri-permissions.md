---
paths:
  - "src-tauri/capabilities/**"
  - "src/components/**"
  - "src/pages/**"
  - "src/primitives/**"
  - "src/lib/**"
---

# Tauri Plugin Permissions

Every `@tauri-apps/plugin-*` call needs its command allowed in `src-tauri/capabilities/default.json`. A missing permission or scope only rejects the Promise at runtime (`<command> not allowed`), so a `try/catch` can hide it — this once shipped three broken save paths.

- `src-tauri/src/capability_tests.rs` fails when an API the frontend imports has no permission. When it reports an unknown API, look up the command it invokes and add it to `API_COMMANDS`. It doesn't check scopes.
- `*:default` bundles cover only a subset of commands; `fs:default` includes **no write operations**. Check `src-tauri/gen/schemas/` and add the individual `fs:allow-<command>` when needed.
- **Dialog-picked paths need no `allow` scope**: the dialog plugin allows the picked path at runtime. Add a static scope only for paths the app derives itself, as narrow as possible.
- **Never give a write command a `$HOME/**` or `**` scope**: it would let a script injected into the webview write to `~/Library/LaunchAgents`, `~/.zshrc`, or `~/.ssh`.
- `copyFile` checks both arguments, so a source path that isn't dialog-picked needs its own scope (hence `$APPDATA/recordings/*`).
- Capabilities are read at startup: restart the dev server after editing them, then exercise the real call in the app. After changing an `fs` scope, recheck all save paths (text/timeline, summary/clean text, recording WAV).
