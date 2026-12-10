---
title: Licenses and credits
---

Whisper Tauri bundles no third-party binaries or model weights inside the app itself. Apart from whisper.cpp, which is compiled into the app, the components below are downloaded on demand — during onboarding or the first time you use a feature — and stored in the app's local data directory. This page lists each redistributed component, its license, and where it comes from.

## Third-party components

| Component | Role | License | Source |
| --- | --- | --- | --- |
| FFmpeg | Audio format conversion to WAV | macOS build: [GPL-3.0-or-later](https://www.gnu.org/licenses/gpl-3.0.html) · Windows/Linux build: LGPL (see below) | [ffmpeg.org](https://ffmpeg.org/) · macOS build: [evermeet.cx](https://evermeet.cx/ffmpeg/) · Windows/Linux build: [BtbN/FFmpeg-Builds](https://github.com/BtbN/FFmpeg-Builds) |
| llama.cpp (`llama-server`) | Local LLM inference server | [MIT](https://github.com/ggml-org/llama.cpp/blob/master/LICENSE) | [ggml-org/llama.cpp](https://github.com/ggml-org/llama.cpp) |
| whisper.cpp (via [whisper-rs](https://github.com/tazz4843/whisper-rs)) | Speech-to-text engine | [MIT](https://github.com/ggml-org/whisper.cpp/blob/master/LICENSE) | [ggml-org/whisper.cpp](https://github.com/ggml-org/whisper.cpp) |
| Silero VAD model | Voice activity detection | [MIT](https://github.com/snakers4/silero-vad/blob/master/LICENSE) | [snakers4/silero-vad](https://github.com/snakers4/silero-vad) |
| Whisper models (ggml `*.bin`) | Transcription weights | [MIT](https://github.com/openai/whisper/blob/main/LICENSE) | [Hugging Face](https://huggingface.co/) (originally [openai/whisper](https://github.com/openai/whisper)) |
| Gemma models | LLM weights | [Apache-2.0](https://ai.google.dev/gemma/docs/gemma_4_license) | [Hugging Face](https://huggingface.co/) |
| Qwen models | LLM weights | [Apache-2.0](https://www.apache.org/licenses/LICENSE-2.0) | [Hugging Face](https://huggingface.co/) |

## FFmpeg

Whisper Tauri uses unmodified prebuilt FFmpeg binaries, and their license depends on the platform:

- **macOS**: the evermeet.cx build includes GPL components such as `x264` and `x265`, so it is licensed under the [GPL, version 3 or later](https://www.gnu.org/licenses/gpl-3.0.html).
- **Windows / Linux**: the BtbN build is the LGPL variant, without those components.

Whisper Tauri only uses FFmpeg to convert audio to WAV, which needs none of the GPL components. FFmpeg is not statically linked into the app: it is downloaded as a separate executable and invoked as a child process.

FFmpeg's own source code is available from [ffmpeg.org](https://ffmpeg.org/download.html), and the exact prebuilt binaries the app downloads come from [evermeet.cx](https://evermeet.cx/ffmpeg/) (macOS) and [BtbN/FFmpeg-Builds](https://github.com/BtbN/FFmpeg-Builds) (Windows / Linux). See [FFmpeg's license page](https://ffmpeg.org/legal.html) for details on both licenses.

## Scope

This page covers only the third-party binaries and model weights that Whisper Tauri redistributes or downloads on your behalf. Apart from whisper.cpp, the open-source libraries compiled into the application from source (for example Tauri, SolidJS, and the Rust and TypeScript dependency trees) are ordinary build-time dependencies, not redistributed artifacts, and are governed by their own licenses in their respective repositories.
