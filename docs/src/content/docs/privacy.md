---
title: Privacy
---

Whisper Tauri is built around an **offline-first** principle: your audio and text stay on your machine.

## What stays on your device

Everything below stays local. The only exception is the optional [Notion integration](#the-notion-integration), which sends the text you choose and your Notion credentials to Notion.

- Audio files and microphone recordings
- Transcription results and timestamps
- AI-generated text (summaries, cleaned transcripts, titles) — the LLM runs locally as a `llama-server` child process on `127.0.0.1`
- Transcription history (a local SQLite database)
- All settings

There is **no telemetry, no analytics, no cloud transcription, and no external LLM API**. Nothing is uploaded anywhere in the normal transcription workflow.

## Every network connection the app can make

The complete list. Each connection is either a one-time download you trigger, or an explicit user action — the app never contacts the network on its own. The download hosts may redirect to their own file servers.

| Endpoint | What | When |
| --- | --- | --- |
| `huggingface.co` | Whisper models, Silero VAD model, LLM models (GGUF) | When you download a model (the small VAD model is fetched automatically before your first transcription with VAD on) |
| `evermeet.cx` | FFmpeg binary (macOS) | When you download FFmpeg during onboarding or from Settings |
| `github.com` | FFmpeg binary (Windows / Linux), `llama-server` binary | Same as above |
| `api.github.com` | Latest release version (`tag_name` only) | Only when you click **Check Now** under **App Updates** in Settings — there is no automatic update check |
| `api.notion.com` | Checking the connection to your Notion database and creating pages in it | Only when you click **Save & Connect** in Settings or **Send to Notion** |

After the initial downloads and your first transcription with VAD on (the default), which fetches the VAD model, transcription, recording, AI text processing, and history all work fully offline.

Microphone recordings are stored only in the app's data directory on your device, alongside the history entry they belong to. They are never uploaded, and you can delete them per entry or all at once under **Settings → Data**.

For advanced setups, model download sources can be overridden (for example, to point at an internal mirror) by hand-editing `mirrors.json` in the app's data directory, so Whisper and LLM model downloads can be kept inside your own network. The small VAD model always comes from Hugging Face. For the two downloads the app runs as programs — FFmpeg and `llama-server` — the configured address must be on one of their known release hosts, and every redirect must use HTTPS.

## The Notion integration

The Notion export is **opt-in** and disabled until you configure it:

- It uses your own Notion integration token, which is stored **locally on your device** in the app's settings file (in plain text — treat the file like any other local credential store, and remove the token from Settings if you stop using the integration).
- The token is sent only to `api.notion.com`, only when you test the connection or send a page.
- Only the content you choose to send (the currently selected result tab, plus basic metadata such as recording date and model name) is transmitted.

## Updates

The app does not update itself and does not phone home. Checking for a new version is a manual, user-initiated action, and installing an update is a manual download — see the [Installation Guide](/whisper-tauri/install/).
