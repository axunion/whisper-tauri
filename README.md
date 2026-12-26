# Whisper Tauri

A privacy-first desktop app for local audio transcription. All inference runs on-device — audio data never leaves your machine.

**User documentation:** [axunion.github.io/whisper-tauri](https://axunion.github.io/whisper-tauri/) — installation, getting started, FAQ, privacy, and licenses.

## Features

- **Transcription** from audio files (MP3, M4A, FLAC, OGG, AAC, MP4, MKV, WAV) and direct microphone recording
- **On-device Whisper inference** with model selection between `small` and `large-v3-turbo` (Metal acceleration on Apple Silicon)
- **Silero VAD** for skipping silence during transcription, significantly reducing processing time
- **AI text post-processing** via local LLM — summarization, transcript cleanup, automatic title generation
- **History management** with full-text search, AI-content reuse, and export
- **Notion export** — send transcripts or AI-generated text to a Notion database as new pages, using your own integration token
- **Internationalization** — Japanese (default) and English

## Privacy & Architecture

Whisper Tauri is designed around an **offline-first** principle: there is no telemetry, no cloud transcription, no external LLM API. Beyond the optional features below, the only network traffic is one-time downloads of the Whisper / VAD / LLM model files and supporting binaries (FFmpeg, `llama-server`).

After the initial downloads and the first transcription with VAD on (which fetches the VAD model), the app runs fully offline. Only two optional features contact an external service, and only when the user asks: **Notion export**, using the user's own integration token stored locally on the device, and the manual update check in Settings, which asks GitHub for the latest version.

See **[the Privacy page](https://axunion.github.io/whisper-tauri/privacy/)** for the complete list of network endpoints and the data-handling policy.

## Tech Stack

### Frontend

- [SolidJS](https://www.solidjs.com/) + TypeScript with the `@solidjs/router` for routing
- [solid-ui](https://www.solid-ui.com/) (Kobalte-based) for accessible primitives
- [Tailwind CSS v4](https://tailwindcss.com/) for styling
- Vite (bundler) + Vitest (tests) + [Biome](https://biomejs.dev/) (lint / format)

### Backend

- [Tauri 2](https://tauri.app/) for the application shell and IPC
- [whisper-rs](https://crates.io/crates/whisper-rs) `0.16` — bindings to `whisper.cpp`, with the `metal` feature enabled on macOS
- [cpal](https://crates.io/crates/cpal) for cross-platform microphone capture
- [Symphonia](https://crates.io/crates/symphonia) for reading audio duration
- [rusqlite](https://crates.io/crates/rusqlite) (`bundled-full`) for the local history database
- [tokio](https://tokio.rs/), [reqwest](https://crates.io/crates/reqwest), [thiserror](https://crates.io/crates/thiserror)

`unsafe_code = "forbid"` is enforced project-wide; clippy is run with `pedantic` plus `unwrap_used` / `expect_used` warnings.

### Bundled / Auto-downloaded Components

These components are downloaded into the app's data directory on first use, not bundled inside the binary:

| Component | Source | Purpose |
| --- | --- | --- |
| **FFmpeg** (GPL on macOS, LGPL on Windows / Linux) | [evermeet.cx](https://evermeet.cx/ffmpeg/) (macOS), [BtbN/FFmpeg-Builds](https://github.com/BtbN/FFmpeg-Builds) (Windows / Linux) | Decoding non-WAV inputs and resampling to Whisper's 16 kHz mono PCM format |
| **`llama-server`** (MIT) | [`ggml-org/llama.cpp` releases](https://github.com/ggml-org/llama.cpp/releases) — pinned at `b9950` | Local LLM inference HTTP server, managed as a child process (started on demand, stopped on app exit) |
| **Whisper models** (MIT) | [`ggerganov/whisper.cpp` on Hugging Face](https://huggingface.co/ggerganov/whisper.cpp) | GGML format (`.bin`), user-selectable size |
| **Silero VAD** | [`ggml-org/whisper-vad` on Hugging Face](https://huggingface.co/ggml-org/whisper-vad) | Voice activity detection for skipping silence |
| **LLM models** | [Hugging Face GGUF mirrors](https://huggingface.co/) | User-selectable, see below |

## Models

### Whisper (transcription)

| ID | Size | Notes |
| --- | --- | --- |
| `small` | ~466 MB | Lightweight, fast |
| `large-v3-turbo` | ~1.6 GB | Distilled — fast with high accuracy |

Apple Silicon Metal acceleration delivers roughly 10× the throughput of x86_64 CPU inference for the same model.

### LLM (text post-processing)

| ID | Size | Notes |
| --- | --- | --- |
| `gemma-4-e2b` | ~3.5 GB | Google Gemma — Apache 2.0, 128K context, CJK-optimized |
| `qwen3.5-4b` | ~2.7 GB | Alibaba Qwen — 201 languages, strong Japanese benchmarks |

Both are distributed in `Q4_K_M` GGUF quantization. `llama-server` is started on demand and shut down when the app exits.

## Installation

End-user installation guide: **[Installation Guide](https://axunion.github.io/whisper-tauri/install/)**.

Releases are published to the [GitHub Releases page](../../releases). Builds are unsigned across all platforms — see the [Installation Guide](https://axunion.github.io/whisper-tauri/install/) for the SmartScreen / Gatekeeper handling steps per OS.

## Development

```bash
pnpm install            # Install frontend dependencies
pnpm tauri dev          # Start the dev server (hot reload for both Rust and TS)
pnpm tauri build        # Production build
pnpm dev:mock           # UI only, in a browser, with a fake backend (options: src/mock/main.ts)

pnpm test:run           # Frontend tests (single run)
pnpm check              # Biome (lint + format) + tsc --noEmit
pnpm fix                # Biome auto-fix
pnpm typecheck          # tsc --noEmit (standalone)

cargo test --manifest-path src-tauri/Cargo.toml
cargo clippy --manifest-path src-tauri/Cargo.toml --all-targets -- -D warnings
cargo fmt   --manifest-path src-tauri/Cargo.toml
```

See [CLAUDE.md](CLAUDE.md) and [.claude/rules/](.claude/rules/) for project conventions.

## Project Structure

```
src/                       # SolidJS frontend
├── components/            # ui, layout, dashboard, onboarding, settings, history, ...
├── pages/                 # Transcription, History, Settings, DevMenu
├── primitives/            # State management primitives (signals / stores)
├── i18n/                  # ja / en dictionaries
├── lib/                   # Utilities
└── types/                 # Shared TypeScript types (re-exported from the generated bindings.ts)

src-tauri/                 # Rust backend
└── src/
    ├── converter/         # Audio format conversion via FFmpeg
    ├── history/           # SQLite history database with full-text search
    ├── notion/            # Notion API client for exporting pages
    ├── recording/         # Microphone capture (cpal) and sleep prevention
    ├── text_processing/   # llama-server lifecycle and LLM inference
    ├── whisper/           # Transcription with whisper-rs (+ Silero VAD)
    ├── download.rs        # Shared download helper
    ├── mirrors.rs         # Download source overrides
    ├── paths.rs           # App data path helpers
    ├── settings.rs        # Shared settings-store helpers
    └── update.rs          # Manual update check

docs/                      # Public documentation site (Astro Starlight, English, GitHub Pages source)
spec/                      # Internal development & specification docs (Japanese)
```

## Platform Support

- **macOS**: Apple Silicon. Whisper inference uses Metal.
- **Windows**: x64. CPU inference.
- **Linux**: x64. CPU inference.

## License

This project is licensed under the MIT License (see `package.json`).

Bundled and downloaded third-party components retain their respective licenses:

- **whisper.cpp / whisper-rs / llama.cpp**: MIT
- **FFmpeg**: GPL-3.0-or-later for the macOS build from evermeet.cx, LGPL for the Windows / Linux builds from BtbN
- **Whisper models** (OpenAI): MIT
- **Tauri / SolidJS / Tailwind**: MIT
- **Silero VAD**: MIT
- **Gemma 4**, **Qwen3.5**: Apache 2.0

See the [Licenses page](https://axunion.github.io/whisper-tauri/licenses/) for sources and details.
