---
paths:
  - "src-tauri/src/whisper/**"
  - ".github/workflows/**"
  - "src-tauri/Cargo.toml"
---

# Known Issues & Workarounds

These look like needless complexity but are deliberate. Keep each one until its removal condition is met.

## whisper-rs 0.15.1–0.16.0: `set_abort_callback_safe` is UB with a bare closure

The FFI trampoline is monomorphized for the closure type while `user_data` points to a `Box<dyn FnMut() -> bool>`. `whisper/process.rs` boxes the closure as `Box<dyn FnMut() -> bool>` first so the types match. `set_progress_callback_safe` is not affected.

**Remove when** whisper-rs ships a fix.

## whisper.cpp's built-in VAD ignores `vad_params`

With `enable_vad(true)` + `set_vad_params`, a threshold of 0.01 gave the same output as the default. `preprocess_with_vad()` therefore runs Silero VAD standalone via `WhisperVadContext` and maps timestamps back with `TimestampMap`. Moving back to the built-in integration loses all VAD control. Parameter values are explained in `tuning.md`.

**Remove when** the built-in path honors `vad_params`.

## CI: `SOURCE_DATE_EPOCH` turns off `GGML_NATIVE`

`GGML_NATIVE=ON` (the default) fails to compile on CI runners. Setting `SOURCE_DATE_EPOCH` makes ggml turn it off; setting `GGML_NATIVE=OFF` directly, by environment variable or `CFLAGS`, doesn't work because of cmake-rs limitations.

## tauri-action 0.5: Apple env vars trigger codesign even when empty

If `APPLE_CERTIFICATE`, `APPLE_CERTIFICATE_PASSWORD`, or `APPLE_SIGNING_IDENTITY` is present on the step, even as an empty string, the action runs `security import` and the macOS build fails with `SecKeychainItemImport: One or more parameters passed to a function were not valid`. `release.yml` sets none of them, because ad-hoc signing is configured in `tauri.conf.json`.

When Developer ID signing is introduced, add them only to the "Build and release" step. Keep "Build only" a separate step; a conditional `${{ ... || '' }}` value still counts as present. A `build-only` run doesn't use the release step, so it can't catch this failure.

**Remove when** tauri-action treats empty values as "skip codesign".
