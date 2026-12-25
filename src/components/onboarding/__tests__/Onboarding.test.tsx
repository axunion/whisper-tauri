import { fireEvent, screen } from "@solidjs/testing-library";
import { invoke } from "@tauri-apps/api/core";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { ja } from "~/i18n/dictionaries/ja";
import { _resetFfmpegDownloaderForTesting } from "~/primitives/createFfmpegDownloader";
import {
  _resetSettingsForTesting,
  createSettings,
} from "~/primitives/createSettings";
import { _resetWhisperForTesting } from "~/primitives/createWhisper";
import { renderWithI18n } from "~/test/helpers";
import type { ModelInfo } from "~/types";
import { Onboarding } from "../Onboarding";

function model(downloaded: boolean): ModelInfo {
  return {
    id: "small",
    name: "Small",
    size: "466MB",
    sizeBytes: 488_636_416,
    description: "Small model",
    downloaded,
    bundled: false,
    speedSecondsPerMinuteLow: 0,
    speedSecondsPerMinuteHigh: 0,
  };
}

/** A backend whose model becomes available once it has been downloaded. */
function mockBackend(options: { downloaded: boolean; downloadError?: string }) {
  let downloaded = options.downloaded;
  vi.mocked(invoke).mockImplementation(async (command: string) => {
    switch (command) {
      case "get_available_models":
        return [model(downloaded)];
      case "download_model":
        if (options.downloadError) {
          throw {
            code: "MODEL_DOWNLOAD_ERROR",
            message: options.downloadError,
          };
        }
        downloaded = true;
        return "/models/ggml-small.bin";
      case "text_processing_list_models":
        return [];
      default:
        return false;
    }
  });
}

const nextButton = () =>
  screen.getByRole("button", { name: ja.onboarding.next });

/** Moves from the welcome step to the model step, with the models listed. */
async function goToModelStep() {
  fireEvent.click(nextButton());
  await screen.findByText("Small");
}

describe("Onboarding", () => {
  beforeEach(() => {
    vi.mocked(invoke).mockReset();
    _resetWhisperForTesting();
    _resetFfmpegDownloaderForTesting();
    _resetSettingsForTesting({ loaded: true });
  });

  it("holds the user at the model step until a model is downloaded", async () => {
    mockBackend({ downloaded: false });
    renderWithI18n(() => <Onboarding settings={createSettings()} />);
    await goToModelStep();
    expect(nextButton()).toBeDisabled();

    fireEvent.click(screen.getByRole("button", { name: ja.common.download }));

    await vi.waitFor(() => expect(nextButton()).toBeEnabled());
    expect(invoke).toHaveBeenCalledWith("download_model", { modelId: "small" });
  });

  it("explains a failed model download and stays at the step", async () => {
    mockBackend({ downloaded: false, downloadError: "connection reset" });
    renderWithI18n(() => <Onboarding settings={createSettings()} />);
    await goToModelStep();

    fireEvent.click(screen.getByRole("button", { name: ja.common.download }));

    expect(await screen.findByText(/connection reset/)).toBeInTheDocument();
    expect(nextButton()).toBeDisabled();
  });

  it("finishes without the optional downloads", async () => {
    mockBackend({ downloaded: true });
    const settings = createSettings();
    renderWithI18n(() => <Onboarding settings={settings} />);
    await goToModelStep();
    fireEvent.click(nextButton());
    expect(screen.getByText(ja.onboarding.ffmpegTitle)).toBeInTheDocument();
    fireEvent.click(nextButton());
    expect(screen.getByText(ja.onboarding.llmTitle)).toBeInTheDocument();
    fireEvent.click(nextButton());
    // FFmpeg and the text model were skipped, and the summary says so.
    expect(screen.getAllByText(ja.onboarding.summaryNotInstalled)).toHaveLength(
      2,
    );
    expect(settings.onboardingCompleted()).toBe(false);

    fireEvent.click(
      screen.getByRole("button", { name: ja.onboarding.startTranscribing }),
    );

    await vi.waitFor(() => expect(settings.onboardingCompleted()).toBe(true));
  });

  it("goes back to the previous step", async () => {
    mockBackend({ downloaded: true });
    renderWithI18n(() => <Onboarding settings={createSettings()} />);
    await goToModelStep();

    fireEvent.click(screen.getByRole("button", { name: ja.onboarding.back }));

    expect(screen.getByText(ja.onboarding.welcomeTitle)).toBeInTheDocument();
  });
});
