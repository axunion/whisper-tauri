# Project facts

- Test: `pnpm test:run`; in `src-tauri/`, `cargo test`
- Typecheck: `pnpm typecheck` (Rust is covered by clippy)
- Lint: `pnpm check` (Biome, plus the typecheck above); in `src-tauri/`, `cargo fmt --check` and `cargo clippy --all-targets -- -D warnings`
- Docs site, when `docs/` changes: `pnpm docs:build` (also finds dead links; CI runs it only after a push to main)
- Enforced by: the lefthook pre-commit hook (Biome, typecheck and `cargo fmt` for staged files) and `.github/workflows/ci.yml` (test, typecheck and lint, on Linux, for pushes and PRs to main that change more than documentation). Code for another OS behind `#[cfg(target_os = ...)]` isn't checked locally, and Windows-only code is compiled only by `release.yml`; see `spec/releasing.md`.
- Tests live in a sibling `__tests__/` directory (`*.test.ts(x)`) on the frontend and in `#[cfg(test)]` modules in the file under test on the backend; new tests follow the neighbouring files.
- Risk areas:
  - `src-tauri/src/whisper/` — library workarounds that look needless; undoing them brings back undefined behavior or disables VAD tuning
  - `src-tauri/src/history/` — migrations, deletion and audio moves act on the user's only copy; timestamps are stored as UTC and must not be read as local time
  - `src/primitives/createTranscriptionJob.ts` — runs convert, transcribe, save and cleanup; a step out of order loses a recording or saves a result under the wrong entry
  - `src-tauri/src/notion/` — the token must never reach logs, error messages, or any IPC payload other than the Notion settings and connection-test commands
  - `src-tauri/src/download.rs`, `src-tauri/src/mirrors.rs` — decide where binaries the app executes come from
  - `src-tauri/src/converter/downloader.rs`, `src-tauri/src/text_processing/extract.rs` — unpack downloaded archives into those binaries
  - `src-tauri/capabilities/default.json` and every `@tauri-apps/plugin-*` call — a missing permission fails only at runtime, often silently
- Conventions: `CLAUDE.md`, `.claude/rules/` (those with `paths` apply when they match the change), `REVIEW.md` (what to always check and what not to report), `spec/` (design decisions per area), `biome.json`, and `[lints]` in `src-tauri/Cargo.toml`
- External APIs to look up rather than recall: whisper-rs, Tauri 2 and its plugins, tauri-specta, cpal, Kobalte / solid-ui, llama-server's CLI flags (version ranges in `package.json` and `src-tauri/Cargo.toml`, exact versions in `pnpm-lock.yaml` and `src-tauri/Cargo.lock`; llama-server in `src-tauri/src/text_processing/models.rs`)
- Looking at the UI without the app: `pnpm dev:mock` serves it at http://localhost:1430 with an in-memory backend, so a browser tool can drive and screenshot it; the states and failures it can start in are listed in `src/mock/main.ts`. Playwright comes from the environment, not from this repository. It says nothing about the Rust side, plugin permissions, or how WebKit renders; those need the app itself
- Running the app: `pnpm tauri dev` opens a native window (1024×700, minimum 800×600; 740×480 during the setup wizard). Capture that window; opening http://localhost:1420 in a browser doesn't work, because every backend call fails there. It uses the real app data directory, so don't delete or alter existing history. Bundle-only behavior needs `/smoke`.
