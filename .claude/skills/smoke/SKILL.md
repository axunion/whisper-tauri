---
name: smoke
description: Pre-release smoke test on a real build — builds a debug bundle and walks the user through an on-device checklist. Use before tagging a release, or after changes to capabilities, Info.plist-related config, recording, or file-save paths.
argument-hint: "[skip-build]"
---

# /smoke

Tests a real bundle, because `pnpm tauri dev` produces no `.app`: Info.plist-driven behavior such as permission prompts only appears in a build. It also exercises every save path, where a missing capability fails silently.

Build with `pnpm tauri build --debug` (skip if `$ARGUMENTS` contains `skip-build`) and have the user launch the app from `src-tauri/target/debug/bundle/macos/`. The user performs the steps; go through one group at a time and record failures, and skips with their reason.

**Launch**
- App launches; sidebar navigation works; the UI language matches the setting

**Transcription**
- A file transcribes with visible progress
- A non-WAV file converts via ffmpeg
- Cancelling midway doesn't crash
- A run that finishes while the window is unfocused shows an OS notification

**Recording**
- The microphone permission prompt appears with the right wording
- The level meter moves, and the recording can be transcribed
- Pausing stops the clock, and audio from the pause is not in the recording
- Saving the WAV writes a real file

**Saves** (confirm each file exists on disk)
- Text tab, timeline tab, and summary / clean-text tab
- Copy puts the active tab's content on the clipboard

**Integrations**
- Notion send succeeds or shows a readable error
- Summary and clean text stream from llama-server
- The manual update check reports a result

**Settings & History**
- Model download shows progress; switching models takes effect
- A kept recording plays in the history detail
- History and settings survive a restart

Finish with passed / failed / skipped items and a GO or NO-GO. For a failed save, check `src-tauri/capabilities/default.json` first. Record newly found upstream issues in `.claude/rules/workarounds.md`.
