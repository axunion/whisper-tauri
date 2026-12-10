---
paths:
  - "src-tauri/src/*/error.rs"
  - "src-tauri/src/ipc_error.rs"
  - "src-tauri/src/download.rs"
  - "src-tauri/src/paths.rs"
  - "src-tauri/src/settings.rs"
  - "src-tauri/src/update.rs"
  - "src/lib/errors.ts"
  - "src/types/errors.ts"
---

# Error Handling

Every command returns `Result<T, IpcError>`: a `code` the frontend branches on and a `message` shown to the user as detail. The compiler enforces coverage on both sides; these are the parts it can't check:

- Pick the `ErrorCode` by what the user should be told and whether a retry makes sense, not by where the error came from. Failures a retry can't fix also go in `NON_RECOVERABLE` (`src/lib/errors.ts`).
- In `From<XxxError> for IpcError`, name every variant — no `_` arm, so a new variant fails to compile until it is given a code.
- Keep a typed error typed until it reaches the command's return. `err.to_string()` followed by `?` goes through `From<String> for IpcError` and silently becomes `UnknownError`; that fallback is only for failures with no error type (a poisoned lock, a task join).
- An unexpected `UNKNOWN_ERROR` in the frontend can mean that the failure has no better code (a database error, or no error type at all), that the error was stringified too early, or that the call never reached the command (denied permission, unknown command) and Tauri rejected it with a plain string.
- Messages read `"Prefix: {0}"`, starting with an uppercase letter.
- Unit-test each variant's `Display` output and its `IpcError` code.
