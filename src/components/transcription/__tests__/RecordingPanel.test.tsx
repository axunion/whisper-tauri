import { fireEvent, render, screen } from "@solidjs/testing-library";
import { save } from "@tauri-apps/plugin-dialog";
import { copyFile } from "@tauri-apps/plugin-fs";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { I18nProvider } from "~/i18n";
import { ja } from "~/i18n/dictionaries/ja";
import { toast } from "~/lib/toast";
import type { RecordingLevel } from "~/types";
import { RecordingPanel } from "../RecordingPanel";

vi.mock("@tauri-apps/plugin-dialog", () => ({
  save: vi.fn(() => Promise.resolve(null)),
}));

vi.mock("@tauri-apps/plugin-fs", () => ({
  copyFile: vi.fn(() => Promise.resolve()),
}));

vi.mock("~/lib/toast", () => ({
  toast: { success: vi.fn(), error: vi.fn() },
}));

const level: RecordingLevel = { level: 0, peakLevel: 0 } as RecordingLevel;

function renderPanel(overrides: {
  isRecording: boolean;
  isPaused: boolean;
  tempFilePath?: string;
  onPauseRecording?: () => void;
  onResumeRecording?: () => void;
}) {
  return render(() => (
    <I18nProvider locale="ja">
      <RecordingPanel
        devices={[]}
        selectedDevice={null}
        isRecording={overrides.isRecording}
        isPaused={overrides.isPaused}
        level={level}
        duration={12}
        tempFilePath={overrides.tempFilePath ?? null}
        onSelectDevice={() => {}}
        onStartRecording={() => {}}
        onPauseRecording={overrides.onPauseRecording ?? (() => {})}
        onResumeRecording={overrides.onResumeRecording ?? (() => {})}
        onStopRecording={() => {}}
        onDiscard={() => {}}
      />
    </I18nProvider>
  ));
}

describe("RecordingPanel pause control", () => {
  it("calls onPauseRecording while recording", () => {
    const onPauseRecording = vi.fn();
    const onResumeRecording = vi.fn();
    renderPanel({
      isRecording: true,
      isPaused: false,
      onPauseRecording,
      onResumeRecording,
    });

    fireEvent.click(
      screen.getByRole("button", { name: ja.recording.pauseRecording }),
    );

    expect(onPauseRecording).toHaveBeenCalledTimes(1);
    expect(onResumeRecording).not.toHaveBeenCalled();
  });

  it("shows the paused label and calls onResumeRecording while paused", () => {
    const onPauseRecording = vi.fn();
    const onResumeRecording = vi.fn();
    renderPanel({
      isRecording: true,
      isPaused: true,
      onPauseRecording,
      onResumeRecording,
    });

    expect(screen.getByText(ja.recording.paused)).toBeInTheDocument();
    expect(screen.queryByText(ja.recording.recording)).not.toBeInTheDocument();

    fireEvent.click(
      screen.getByRole("button", { name: ja.recording.resumeRecording }),
    );

    expect(onResumeRecording).toHaveBeenCalledTimes(1);
    expect(onPauseRecording).not.toHaveBeenCalled();
  });
});

describe("RecordingPanel WAV save", () => {
  beforeEach(() => {
    vi.mocked(save).mockReset();
    vi.mocked(copyFile).mockReset();
    vi.mocked(toast.success).mockReset();
    vi.mocked(toast.error).mockReset();
  });

  function clickSave() {
    renderPanel({
      isRecording: false,
      isPaused: false,
      tempFilePath: "/recordings/a.wav",
    });
    fireEvent.click(
      screen.getByRole("button", { name: ja.recording.saveAsWav }),
    );
  }

  it("copies the recording to the path the user picked", async () => {
    vi.mocked(save).mockResolvedValue("/out/lecture.wav");

    clickSave();

    await vi.waitFor(() =>
      expect(toast.success).toHaveBeenCalledWith(ja.result.savedToast),
    );
    expect(copyFile).toHaveBeenCalledWith(
      "/recordings/a.wav",
      "/out/lecture.wav",
    );
  });

  it("copies nothing when the save dialog is dismissed", async () => {
    vi.mocked(save).mockResolvedValue(null);

    clickSave();

    await vi.waitFor(() => expect(save).toHaveBeenCalled());
    await new Promise((resolve) => setTimeout(resolve, 0));
    expect(copyFile).not.toHaveBeenCalled();
    expect(toast.success).not.toHaveBeenCalled();
  });

  it("tells the user when the recording could not be copied", async () => {
    vi.mocked(save).mockResolvedValue("/out/lecture.wav");
    vi.mocked(copyFile).mockRejectedValue("fs.copy_file not allowed");

    clickSave();

    await vi.waitFor(() =>
      expect(toast.error).toHaveBeenCalledWith(ja.result.saveFailedToast),
    );
    expect(toast.success).not.toHaveBeenCalled();
  });

  it("tells the user when the save dialog could not be opened", async () => {
    vi.mocked(save).mockRejectedValue("dialog.save not allowed");

    clickSave();

    await vi.waitFor(() =>
      expect(toast.error).toHaveBeenCalledWith(ja.result.saveFailedToast),
    );
    expect(copyFile).not.toHaveBeenCalled();
  });
});
