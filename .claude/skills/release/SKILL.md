---
name: release
description: Release whisper-tauri — bump the version, draft release notes, tag, push, and watch CI. Use whenever the user wants to release, ship, cut a version, bump the version, or tag a release.
argument-hint: "<version>  e.g. 0.2.0"
---

# /release

Pushing a `v*` tag makes `.github/workflows/release.yml` build all platforms into a **draft** GitHub release. This skill covers the local side. The target version is `$ARGUMENTS` (no `v` prefix); if it is missing, suggest one and confirm it.

1. **Preflight**: on `main`, not behind origin, clean working tree, tag `v<version>` unused, and the current version identical in `package.json`, `src-tauri/Cargo.toml`, and `src-tauri/tauri.conf.json`. If anything is off, stop and report; don't stash, reset, or reconcile it yourself.
2. **Bump** those three files, then run `cargo update --workspace --offline` in `src-tauri/` so `Cargo.lock` follows. The diff should contain only version changes.
3. **Check**: run the checks in `.claude/rules/project-facts.md` plus `pnpm build`. If the release has user-facing changes, ask whether `/smoke` has been run; skipping it needs the user's explicit OK.
4. **Draft release notes** in English from the commits since the last tag, grouped as Features / Fixes / Improvements / Internal. Include updated binaries and models, and state that the Windows and Linux builds are untested on real machines as long as `spec/releasing.md` says so.
5. **Commit and tag** once the user approves the diff and the notes: commit the four files as `Release v<version>`, then create the annotated tag `v<version>`.
6. **Push** `main`, then the tag, after a separate explicit confirmation: the tag starts the production build. If a step fails after the commit, report the state instead of reverting.
7. **Watch CI** with `gh run watch`. On failure, diagnose from `gh run view <id> --log-failed` and don't retry automatically.
8. **Hand over**: CI fills the release body with a fixed installation guide, so give the user the notes to paste into the draft and publish.
