# Review instructions

## What Important means here

Reserve Important for findings that break behavior or ship broken UX:
incorrect logic, a Rust IPC change without the regenerated
src/bindings.ts, an error variant mapped to the wrong ErrorCode (frontend
shows the wrong message or hides the retry),
plugin calls not covered by capabilities/default.json (silent fail),
and Notion token leakage into logs, errors, or IPC payloads other than the
Notion settings and connection-test commands.

For a reviewer that reports Blocking and Non-blocking lists, Important means
Blocking and Nit means Non-blocking.

## Always check

- The Hard Constraints in CLAUDE.md, and the rules in .claude/rules/ (those with `paths` apply when they match the change)
- Every #[allow] for unwrap()/expect() outside tests states its reason
- reqwest URLs are built with Url::parse + query_pairs_mut, not format!
- SQL uses ? parameter binding, never string concatenation
- Child-process arguments use Command::arg array form, never shell strings
- User-supplied paths are validated against traversal (no raw .. joins)

## Do not report

- Style or conventions in the vendored solid-ui primitives under src/components/ui/ (Button, Card, Select, Tabs, ...). The app's own components there (SectionRow, FfmpegControl, WhisperModelList, ...) are reviewed normally
- pnpm-lock.yaml, src/bindings.ts and generated files under src-tauri/gen/
- Plaintext Notion token storage in settings.json (intentional decision)
- Whisper/VAD parameter values (tuning policy lives in .claude/rules/tuning.md)
- Missing rate limiting on the Notion client (single-user desktop app)
- Unsigned/unverified Whisper model downloads (user-initiated large binaries)

## Nits

Report every Nit you find, grouped under a single Nit section so the list stays skimmable.
