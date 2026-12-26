import { fireEvent, screen } from "@solidjs/testing-library";
import { invoke } from "@tauri-apps/api/core";
import { getCurrentWebview } from "@tauri-apps/api/webview";
import { open } from "@tauri-apps/plugin-dialog";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { ja } from "~/i18n/dictionaries/ja";
import { _resetRecordingForTesting } from "~/primitives/createRecording";
import { _resetSettingsForTesting } from "~/primitives/createSettings";
import { _resetTranscriptionJobForTesting } from "~/primitives/createTranscriptionJob";
import { _resetWhisperForTesting } from "~/primitives/createWhisper";
import { openTab, renderWithRouter } from "~/test/helpers";
import type { ModelInfo, TranscriptionResult } from "~/types";
import Transcription from "../Transcription";

const model: ModelInfo = {
  id: "small",
  name: "Small",
  size: "466MB",
  sizeBytes: 488_636_416,
  description: "Small model",
  downloaded: true,
  bundled: false,
  speedSecondsPerMinuteLow: 60,
  speedSecondsPerMinuteHigh: 180,
  path: "/models/ggml-small.bin",
};

const result: TranscriptionResult = {
  taskId: "task-1",
  text: "本日の議題です。",
  segments: [{ start: 0, end: 1000, text: "本日の議題です。" }],
  language: "ja",
  duration: 180_000,
};

type Handler = () => unknown;

function mockBackend(handlers: Record<string, Handler> = {}) {
  const defaults: Record<string, Handler> = {
    get_available_models: () => [model],
    get_audio_duration: () => 180_000,
    transcribe_audio: () => result,
    history_save: () => "history-1",
    history_get_all_ai_content: () => [],
    text_processing_list_models: () => [],
    list_audio_devices: () => [],
  };
  vi.mocked(invoke).mockImplementation(async (command: string) =>
    (handlers[command] ?? defaults[command])?.(),
  );
}

function renderPage() {
  return renderWithRouter(() => <Transcription />);
}

const startButton = () =>
  screen.findByRole("button", { name: ja.transcription.startTranscription });

async function chooseFiles(...paths: string[]) {
  vi.mocked(open).mockResolvedValue(paths);
  fireEvent.click(
    screen.getByRole("button", {
      name: new RegExp(ja.transcription.selectAudioFile),
    }),
  );
  await screen.findByText(paths[0]?.split("/").pop() ?? "");
}

/** Delivers a drop the way the webview reports it. */
function drop(...paths: string[]) {
  const handler = vi.mocked(getCurrentWebview().onDragDropEvent).mock
    .lastCall?.[0];
  if (!handler) throw new Error("the page did not subscribe to drops");
  handler({
    event: "tauri://drag-drop",
    id: 1,
    payload: { type: "drop", paths, position: { x: 0, y: 0 } },
  } as Parameters<typeof handler>[0]);
}

describe("Transcription page", () => {
  beforeEach(() => {
    vi.mocked(invoke).mockReset();
    vi.mocked(open).mockReset();
    vi.mocked(getCurrentWebview().onDragDropEvent).mockClear();
    _resetSettingsForTesting({ loaded: true, vadEnabled: false });
    _resetWhisperForTesting();
    _resetRecordingForTesting();
    _resetTranscriptionJobForTesting();
  });

  it("takes a chosen file through to its transcript and back to the input", async () => {
    mockBackend();
    renderPage();
    expect(await startButton()).toBeDisabled();
    await chooseFiles("/audio/meeting.wav");

    fireEvent.click(await startButton());

    expect(await screen.findByText(result.text)).toBeInTheDocument();
    expect(invoke).toHaveBeenCalledWith("history_save", {
      params: expect.objectContaining({ fileName: "meeting.wav" }),
    });

    fireEvent.click(screen.getByRole("button", { name: ja.result.close }));

    expect(await startButton()).toBeDisabled();
  });

  it("estimates the processing time from the duration and the model's speed", async () => {
    mockBackend();
    renderPage();

    await chooseFiles("/audio/meeting.wav");

    // 3 minutes of audio at 120 seconds per minute, midway between 60 and 180.
    expect(
      await screen.findByText(
        ja.transcription.estimatedTime.replace("{minutes}", "6"),
      ),
    ).toBeInTheDocument();
  });

  it("asks for a model instead of offering to start when none is downloaded", async () => {
    mockBackend({
      get_available_models: () => [{ ...model, downloaded: false }],
    });
    renderPage();

    expect(
      await screen.findByText(ja.transcription.noModelsWarning),
    ).toBeInTheDocument();
    expect(
      screen.queryByRole("button", {
        name: ja.transcription.startTranscription,
      }),
    ).not.toBeInTheDocument();
  });

  it("shows a failed transcription and runs it again on retry", async () => {
    let attempts = 0;
    mockBackend({
      transcribe_audio: () => {
        attempts += 1;
        if (attempts === 1) {
          throw { code: "TRANSCRIPTION_ERROR", message: "decoder failed" };
        }
        return result;
      },
    });
    renderPage();
    await chooseFiles("/audio/meeting.wav");
    fireEvent.click(await startButton());
    expect(await screen.findByText(/decoder failed/)).toBeInTheDocument();

    fireEvent.click(
      await screen.findByRole("button", { name: ja.common.retry }),
    );

    expect(await screen.findByText(result.text)).toBeInTheDocument();
  });

  it("returns to the input without an error when the user cancels", async () => {
    mockBackend({
      transcribe_audio: () => {
        throw { code: "CANCELLED", message: "Transcription cancelled" };
      },
    });
    renderPage();
    await chooseFiles("/audio/meeting.wav");

    fireEvent.click(await startButton());

    await vi.waitFor(() =>
      expect(invoke).toHaveBeenCalledWith(
        "transcribe_audio",
        expect.anything(),
      ),
    );
    expect(await startButton()).toBeEnabled();
    expect(screen.queryByRole("alert")).not.toBeInTheDocument();
  });

  it("offers no retry when only saving to history failed", async () => {
    mockBackend({
      history_save: () => {
        throw { code: "UNKNOWN_ERROR", message: "disk full" };
      },
    });
    renderPage();
    await chooseFiles("/audio/meeting.wav");

    fireEvent.click(await startButton());

    // The transcript stays readable; running again would discard it.
    expect(await screen.findByText(result.text)).toBeInTheDocument();
    expect(screen.getByText(/disk full/)).toBeInTheDocument();
    expect(
      screen.queryByRole("button", { name: ja.common.retry }),
    ).not.toBeInTheDocument();
  });

  it("queues dropped audio files and ignores anything else", async () => {
    mockBackend();
    renderPage();
    await startButton();

    drop("/audio/one.WAV", "/docs/notes.pdf", "/audio/two.mp3");

    expect(await screen.findByText("one.WAV")).toBeInTheDocument();
    expect(screen.getByText("two.mp3")).toBeInTheDocument();
    expect(screen.queryByText("notes.pdf")).not.toBeInTheDocument();
  });

  it("ignores a drop while a finished result is on screen", async () => {
    mockBackend();
    renderPage();
    await chooseFiles("/audio/meeting.wav");
    fireEvent.click(await startButton());
    await screen.findByText(result.text);

    drop("/audio/other.wav");
    // Accepting the drop would close the result a few microtasks later.
    await new Promise((resolve) => setTimeout(resolve, 0));

    expect(screen.getByText(result.text)).toBeInTheDocument();
    expect(screen.queryByText("other.wav")).not.toBeInTheDocument();
  });

  it("looks up microphones only once the record tab is opened", async () => {
    mockBackend();
    renderPage();
    await startButton();
    expect(invoke).not.toHaveBeenCalledWith("list_audio_devices");

    openTab(ja.recording.recordTab);

    expect(invoke).toHaveBeenCalledWith("list_audio_devices");
  });
});
