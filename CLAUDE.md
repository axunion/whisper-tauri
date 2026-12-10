# CLAUDE.md

## Project Overview

Whisper Tauri — a local audio transcription desktop app. Whisper models run entirely on-device; no audio data is sent to external services.

## Project facts

- Test: `pnpm test:run`; in `src-tauri/`, `cargo test`
- Typecheck: `pnpm typecheck` (Rust is covered by clippy)
- Lint: `pnpm check` (Biome, plus the typecheck above); in `src-tauri/`, `cargo fmt --check` and `cargo clippy --all-targets -- -D warnings`
- Enforced by: the lefthook pre-commit hook (Biome, typecheck and `cargo fmt` for staged files) and `.github/workflows/ci.yml` (everything above, on Linux, for pushes and PRs to main)
- Tests live in a sibling `__tests__/` directory (`*.test.ts(x)`) on the frontend and in `#[cfg(test)]` modules in the file under test on the backend; new tests follow the neighbouring files.
- Risk areas:
  - `src-tauri/src/whisper/` — library workarounds that look needless; undoing them brings back undefined behavior or disables VAD tuning
  - `src-tauri/src/history/` — migrations, deletion and audio moves act on the user's only copy; timestamps are stored as UTC and must not be read as local time
  - `src-tauri/src/notion/` — the token must never reach logs, error messages, or any IPC payload other than the Notion settings and connection-test commands
  - `src-tauri/src/download.rs`, `src-tauri/src/mirrors.rs` — decide where binaries the app executes come from
  - `src-tauri/capabilities/default.json` and every `@tauri-apps/plugin-*` call — a missing permission fails only at runtime, often silently
- Conventions: this file, `.claude/rules/` (read the files whose `paths` match the change), `REVIEW.md` (what to always check and what not to report), `biome.json`, and `[lints]` in `src-tauri/Cargo.toml`
- External APIs to look up rather than recall: whisper-rs, Tauri 2 and its plugins, tauri-specta, cpal, Kobalte / solid-ui, llama-server's CLI flags (version ranges in `package.json` and `src-tauri/Cargo.toml`, exact versions in `pnpm-lock.yaml` and `src-tauri/Cargo.lock`; llama-server in `src-tauri/src/text_processing/models.rs`)
- Running the app: `pnpm tauri dev` opens a native window (1024×700, minimum 800×600; 740×480 during the setup wizard). Capture that window; opening http://localhost:1420 in a browser doesn't work, because every backend call fails there. It uses the real app data directory, so don't delete or alter existing history. Bundle-only behavior needs `/smoke`.

## Workflow

- Every behavior change starts with a test that fails without it; then implement until
  it passes. Before each commit, run the test, typecheck, and lint commands above in
  full, not just the tests near the change, and commit only when all pass. Fix the
  cause; never weaken a check or a test's intent.
- Before committing anything beyond a trivial change, run the `reviewer` agent without
  asking, telling it the task and, when `/brief` set them, the current milestone's
  done-conditions. Trivial means a typo, a config tweak, or a few lines outside the risk
  areas that change no public interface or rendered screen; when in doubt, it isn't.
  Resolve every blocking finding and re-run reviewer until none remain; answer a finding
  you judge wrong with the reason instead of a change. Weigh non-blocking findings
  yourself.
- When the change touches rendered UI, check it with `/run` while implementing; before
  review, save screenshots of the screens, states, and viewports its visual criteria
  name (agreed in `/brief`, or with the user otherwise), outside the repository, and
  give reviewer the criteria and the paths.
- Long or multi-step tasks: propose `/brief`, which agrees the goal and done-conditions
  and produces a `/goal` condition that runs this loop for each milestone.
- Implementation always stays in this conversation. Use the built-in `Explore` agent for
  codebase search and `researcher` for the external APIs listed above.

## Product character

A desktop app for transcribing meetings, lectures, and other recordings without sending
audio off the device. Its users work mainly in Japanese and aren't expected to be
technical, so setup and errors are explained in plain words.
The look is glassmorphism with purple/violet accents: translucent sidebar and cards over
a mesh gradient, with opaque content so text stays readable.
It avoids surprise network access, silent failures, and web-page styling such as large
document headings.

## Hard Constraints

- **Generated IPC bindings**: `src/bindings.ts` is generated from the Rust commands, events and types by tauri-specta — never edit it by hand. After changing a command signature, an event, or a type that crosses IPC, run `cargo test` in `src-tauri/` (the `bindings_are_up_to_date` test rewrites the file and fails once) and commit the regenerated file. A new command needs `#[specta::specta]` and an entry in `lib.rs::ipc_builder`; a type crossing IPC derives `specta::Type`. Call the backend through `commands.*` / `events.*`, not `invoke()` / `listen()`. `#[serde(rename_all = "camelCase")]` converts Rust `snake_case` fields to `camelCase` at the IPC boundary.
- **Rust visibility**: no `pub` on items unused outside their module; prefer `pub(crate)` when an item crosses module boundaries but not the crate boundary.
- **Doc trees**: `docs/` is the public tree (English); `spec/` is internal dev documentation (Japanese).

## UI

solid-ui (Kobalte-based, copy-paste model) — https://www.solid-ui.com/docs
