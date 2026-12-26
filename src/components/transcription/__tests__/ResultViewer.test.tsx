import { fireEvent, screen } from "@solidjs/testing-library";
import { invoke } from "@tauri-apps/api/core";
import { writeText } from "@tauri-apps/plugin-clipboard-manager";
import { save } from "@tauri-apps/plugin-dialog";
import { writeTextFile } from "@tauri-apps/plugin-fs";
import { openUrl } from "@tauri-apps/plugin-opener";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { ja } from "~/i18n/dictionaries/ja";
import { toast } from "~/lib/toast";
import { _resetNotionSettingsForTesting } from "~/primitives/createNotionSettings";
import { openTab, renderWithRouter } from "~/test/helpers";
import type { TranscriptionResult } from "~/types";
import { ResultViewer } from "../ResultViewer";

vi.mock("@tauri-apps/plugin-opener", () => ({ openUrl: vi.fn() }));

vi.mock("~/lib/toast", () => ({
  toast: {
    success: vi.fn(),
    warning: vi.fn(),
    error: vi.fn(),
  },
}));

const mockResult: TranscriptionResult = {
  taskId: "test-task-1",
  text: "This is a test transcription result.",
  segments: [
    { start: 0, end: 5000, text: "This is a test" },
    { start: 5000, end: 10000, text: " transcription result." },
  ],
  language: "en",
  duration: 10000,
};

const noop = () => {};

describe("ResultViewer", () => {
  it("renders the transcription text", () => {
    renderWithRouter(() => (
      <ResultViewer
        result={mockResult}
        fileName="test-audio.wav"
        fileNameText="test-audio.wav"
        onClose={noop}
      />
    ));
    expect(
      screen.getByText("This is a test transcription result."),
    ).toBeInTheDocument();
  });

  it("displays the file name", () => {
    renderWithRouter(() => (
      <ResultViewer
        result={mockResult}
        fileName="test-audio.wav"
        fileNameText="test-audio.wav"
        onClose={noop}
      />
    ));
    expect(screen.getByText("test-audio.wav")).toBeInTheDocument();
  });
});

describe("ResultViewer audio playback", () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("renders a player for the given source", () => {
    const { container } = renderWithRouter(() => (
      <ResultViewer
        result={mockResult}
        fileNameText="test-audio.wav"
        audio={{ src: "asset://localhost/audio/a.wav" }}
      />
    ));
    const audio = container.querySelector("audio");
    expect(audio).not.toBeNull();
    expect(audio).toHaveAttribute("src", "asset://localhost/audio/a.wav");
  });

  it("seeks the player and starts playback when a timeline row is clicked", () => {
    const play = vi
      .spyOn(HTMLMediaElement.prototype, "play")
      .mockImplementation(() => Promise.resolve());
    const { container } = renderWithRouter(() => (
      <ResultViewer
        result={mockResult}
        fileNameText="test-audio.wav"
        audio={{ src: "asset://localhost/audio/a.wav" }}
      />
    ));
    openTab(ja.result.timelineTab);

    fireEvent.click(
      screen.getByRole("button", { name: /transcription result/ }),
    );

    const audio = container.querySelector("audio");
    expect(audio?.currentTime).toBe(5);
    expect(play).toHaveBeenCalled();
  });

  it("renders no player and plain timeline rows without an audio source", () => {
    const { container } = renderWithRouter(() => (
      <ResultViewer result={mockResult} fileNameText="test-audio.wav" />
    ));
    expect(container.querySelector("audio")).toBeNull();

    openTab(ja.result.timelineTab);

    expect(
      screen.queryByRole("button", { name: /transcription result/ }),
    ).toBeNull();
    expect(screen.getByText("transcription result.")).toBeInTheDocument();
  });
});

describe("ResultViewer save and copy", () => {
  beforeEach(() => {
    vi.mocked(save).mockReset();
    vi.mocked(writeTextFile).mockReset();
    vi.mocked(writeText).mockReset();
    vi.mocked(toast.success).mockReset();
    vi.mocked(toast.error).mockReset();
  });

  function renderViewer() {
    renderWithRouter(() => (
      <ResultViewer result={mockResult} fileNameText="meeting.wav" />
    ));
  }

  /** Opens the save menu and picks a format, the way a mouse does. */
  async function saveAs(format: string) {
    fireEvent.pointerDown(
      screen.getByRole("button", { name: ja.result.saveMenu }),
      { button: 0, pointerType: "mouse" },
    );
    const item = await screen.findByRole("menuitem", { name: format });
    fireEvent.pointerUp(item, { button: 0, pointerType: "mouse" });
  }

  it("writes the transcript to the path the user picked", async () => {
    vi.mocked(save).mockResolvedValue("/out/minutes.txt");
    renderViewer();

    await saveAs(ja.result.exportTxt);

    await vi.waitFor(() =>
      expect(toast.success).toHaveBeenCalledWith(ja.result.savedToast),
    );
    expect(save).toHaveBeenCalledWith(
      expect.objectContaining({ defaultPath: "meeting.txt" }),
    );
    expect(writeTextFile).toHaveBeenCalledWith(
      "/out/minutes.txt",
      expect.stringContaining(mockResult.text),
    );
  });

  it("writes nothing and stays quiet when the save dialog is dismissed", async () => {
    vi.mocked(save).mockResolvedValue(null);
    renderViewer();

    await saveAs(ja.result.exportTxt);

    await vi.waitFor(() => expect(save).toHaveBeenCalled());
    await new Promise((resolve) => setTimeout(resolve, 0));
    expect(writeTextFile).not.toHaveBeenCalled();
    expect(toast.success).not.toHaveBeenCalled();
    expect(toast.error).not.toHaveBeenCalled();
  });

  it("tells the user when the file could not be written", async () => {
    vi.mocked(save).mockResolvedValue("/out/minutes.txt");
    vi.mocked(writeTextFile).mockRejectedValue(
      "fs.write_text_file not allowed",
    );
    renderViewer();

    await saveAs(ja.result.exportTxt);

    await vi.waitFor(() =>
      expect(toast.error).toHaveBeenCalledWith(ja.result.saveFailedToast),
    );
    expect(toast.success).not.toHaveBeenCalled();
  });

  it("copies the content of the tab on screen", async () => {
    vi.mocked(writeText).mockResolvedValue(undefined);
    renderViewer();
    openTab(ja.result.timelineTab);

    fireEvent.click(screen.getByRole("button", { name: ja.result.copy }));

    await vi.waitFor(() =>
      expect(toast.success).toHaveBeenCalledWith(ja.result.copiedToast),
    );
    expect(vi.mocked(writeText).mock.lastCall?.[0]).toMatch(
      /\d+:\d+.*This is a test/,
    );
  });

  it("tells the user when copying failed", async () => {
    vi.mocked(writeText).mockRejectedValue("clipboard unavailable");
    renderViewer();

    fireEvent.click(screen.getByRole("button", { name: ja.result.copy }));

    await vi.waitFor(() =>
      expect(toast.error).toHaveBeenCalledWith(ja.result.copyFailedToast),
    );
  });
});

describe("ResultViewer Notion share", () => {
  afterEach(() => {
    vi.mocked(invoke).mockReset();
    _resetNotionSettingsForTesting();
  });

  it("tells the user when the created page could not be opened", async () => {
    _resetNotionSettingsForTesting();
    vi.mocked(toast.success).mockReset();
    vi.mocked(toast.error).mockReset();
    vi.mocked(openUrl).mockRejectedValue("no browser");
    vi.mocked(invoke).mockImplementation(async (command: string) => {
      if (command === "notion_get_settings") {
        return {
          enabled: true,
          token: "secret-token",
          databaseId: "db-1",
          titleProperty: "Name",
        };
      }
      if (command === "notion_create_page") {
        return { id: "p", url: "https://notion.so/p", partial: false };
      }
      return [];
    });
    renderWithRouter(() => (
      <ResultViewer result={mockResult} fileNameText="meeting.wav" />
    ));
    await vi.waitFor(() =>
      expect(invoke).toHaveBeenCalledWith("notion_get_settings"),
    );
    fireEvent.pointerDown(
      screen.getByRole("button", { name: ja.result.shareMenu }),
      { button: 0, pointerType: "mouse" },
    );
    fireEvent.pointerUp(
      await screen.findByRole("menuitem", { name: ja.result.shareToNotion }),
      { button: 0, pointerType: "mouse" },
    );
    await vi.waitFor(() => expect(toast.success).toHaveBeenCalled());

    const open = vi
      .mocked(toast.success)
      .mock.lastCall?.[1]?.actions?.find(
        (action) => action.label === ja.notionShare.openInNotion,
      );
    open?.onClick();

    await vi.waitFor(() =>
      expect(toast.error).toHaveBeenCalledWith(
        ja.common.openBrowserFailedToast,
      ),
    );
  });
});
