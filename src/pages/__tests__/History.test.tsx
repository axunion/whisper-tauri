import { MemoryRouter, Route } from "@solidjs/router";
import { fireEvent, render, screen } from "@solidjs/testing-library";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { SidebarProvider } from "~/components/ui/sidebar";
import { I18nProvider } from "~/i18n";
import { ja } from "~/i18n/dictionaries/ja";
import { parseError } from "~/lib/errors";
import { toast } from "~/lib/toast";
import { openTab } from "~/test/helpers";
import type { HistoryEntry } from "~/types";
import type { AppError } from "~/types/errors";
import History from "../History";

// Fakes for the two primitives the guard reads. Only what the page touches is
// modelled; anything else is a no-op so the page still mounts.
const { SOURCE_ID, OTHER_ID, fakes } = vi.hoisted(() => ({
  SOURCE_ID: "source-entry",
  OTHER_ID: "other-entry",
  fakes: {
    setSelection: (_ids: Set<string>) => {},
    deleteEntries: vi.fn(() => Promise.resolve(true)),
    setSelectedEntry: (_entry: HistoryEntry | null) => {},
    setError: (_error: AppError | null) => {},
    renameEntry: vi.fn(() => Promise.resolve(true)),
    updateSegment: vi.fn(() => Promise.resolve(true)),
    deleteAudio: vi.fn(() => Promise.resolve(true)),
  },
}));

vi.mock("~/primitives/createHistory", async () => {
  const { createSignal } = await import("solid-js");
  const value = (v: unknown) => () => v;
  const [selection, setSelection] = createSignal<Set<string>>(new Set());
  fakes.setSelection = setSelection;
  const [selectedEntry, setSelectedEntry] = createSignal<HistoryEntry | null>(
    null,
  );
  fakes.setSelectedEntry = setSelectedEntry;
  const [error, setError] = createSignal<AppError | null>(null);
  fakes.setError = setError;
  const history: Record<string, unknown> = {
    entries: value([]),
    selectedEntry,
    detail: value(null),
    error,
    filter: value({}),
    searchQuery: value(""),
    queryPending: value(false),
    hasLoaded: value(true),
    hasMore: value(false),
    isLoading: value(false),
    isSearching: value(false),
    selectedIds: selection,
    deleteEntries: fakes.deleteEntries,
    renameEntry: fakes.renameEntry,
    updateSegment: fakes.updateSegment,
    deleteAudio: fakes.deleteAudio,
    clearError: () => setError(null),
  };
  return {
    createHistory: () =>
      new Proxy(history, {
        get: (target, key: string) => target[key] ?? vi.fn(),
      }),
  };
});

vi.mock("~/primitives/createTranscriptionJob", () => ({
  createTranscriptionJob: () => ({
    audioSourceId: () => SOURCE_ID,
    isRunning: () => false,
  }),
}));

vi.mock("~/lib/toast", () => ({
  toast: { info: vi.fn(), success: vi.fn(), error: vi.fn() },
}));

vi.mock("@tauri-apps/api/core", () => ({
  invoke: vi.fn(() => Promise.resolve([])),
  convertFileSrc: vi.fn((path: string) => path),
}));

function renderHistory() {
  return render(() => (
    <I18nProvider locale="ja">
      <SidebarProvider>
        <MemoryRouter>
          <Route path="/" component={History} />
        </MemoryRouter>
      </SidebarProvider>
    </I18nProvider>
  ));
}

/** Enters selection mode, selects the given ids, and presses Delete then confirms. */
async function deleteSelection(ids: string[]) {
  fakes.setSelection(new Set(ids));
  fireEvent.click(screen.getByRole("button", { name: ja.history.select }));
  const [openButton] = await screen.findAllByRole("button", {
    name: ja.common.delete,
  });
  if (!openButton) throw new Error("delete button missing");
  fireEvent.click(openButton);
  const buttons = await screen.findAllByRole("button", {
    name: ja.common.delete,
  });
  const confirm = buttons[buttons.length - 1];
  if (!confirm) throw new Error("confirm button missing");
  fireEvent.click(confirm);
}

describe("History selection delete", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("deletes the selection when it does not include the audio in use", async () => {
    renderHistory();
    await deleteSelection([OTHER_ID]);

    await vi.waitFor(() =>
      expect(fakes.deleteEntries).toHaveBeenCalledWith([OTHER_ID]),
    );
    expect(toast.info).not.toHaveBeenCalled();
  });

  it("refuses and shows an info toast when the selection includes the audio in use", async () => {
    renderHistory();
    await deleteSelection([OTHER_ID, SOURCE_ID]);

    await vi.waitFor(() =>
      expect(toast.info).toHaveBeenCalledWith(ja.history.inUseByTranscription),
    );
    expect(fakes.deleteEntries).not.toHaveBeenCalled();
  });
});

describe("History detail failures", () => {
  const entry: HistoryEntry = {
    id: OTHER_ID,
    fileName: "meeting.wav",
    language: "ja",
    modelId: "small",
    duration: 1000,
    text: "本日の議題です。",
    segments: [],
    createdAt: "2026-01-01T00:00:00",
    vadEnabled: null,
    audioPath: null,
  };

  afterEach(() => {
    fakes.setSelectedEntry(null);
    fakes.setError(null);
    vi.clearAllMocks();
  });

  async function renameTo(name: string) {
    renderHistory();
    fakes.setSelectedEntry(entry);
    fireEvent.click(
      await screen.findByRole("button", { name: ja.common.editTitle }),
    );
    const input = await screen.findByRole("textbox", {
      name: ja.common.editTitle,
    });
    fireEvent.input(input, { target: { value: name } });
    fireEvent.keyDown(input, { key: "Enter" });
  }

  async function failWithError() {
    fakes.setError(parseError("Database error: disk full"));
    return false;
  }

  /** In a toast over the open sheet, and not again in the panel behind it. */
  async function expectErrorShownOnce() {
    await vi.waitFor(() =>
      expect(toast.error).toHaveBeenCalledWith(ja.errors.unknownError),
    );
    expect(screen.queryByText(ja.errors.unknownError)).not.toBeInTheDocument();
  }

  async function openAndConfirm(name: string) {
    fireEvent.click(await screen.findByRole("button", { name }));
    fireEvent.click(
      await screen.findByRole("button", { name: ja.common.delete }),
    );
  }

  it("reports a failed rename once", async () => {
    fakes.renameEntry.mockImplementationOnce(failWithError);

    await renameTo("議事録");

    await expectErrorShownOnce();
  });

  it("reports a failed delete once", async () => {
    fakes.deleteEntries.mockImplementationOnce(failWithError);
    renderHistory();
    fakes.setSelectedEntry(entry);

    await openAndConfirm(ja.history.deleteEntry);

    await expectErrorShownOnce();
  });

  it("reports a failed segment edit once", async () => {
    fakes.updateSegment.mockImplementationOnce(failWithError);
    renderHistory();
    fakes.setSelectedEntry({
      ...entry,
      segments: [{ start: 0, end: 1000, text: "本日の議題です。" }],
    });
    await screen.findByRole("tab", { name: ja.result.timelineTab });
    openTab(ja.result.timelineTab);

    fireEvent.click(
      await screen.findByRole("button", { name: ja.result.editSegment }),
    );
    const input = screen.getByDisplayValue("本日の議題です。");
    fireEvent.input(input, { target: { value: "本日の議題" } });
    fireEvent.keyDown(input, { key: "Enter" });

    await expectErrorShownOnce();
  });

  it("reports a failed audio delete once", async () => {
    fakes.deleteAudio.mockImplementationOnce(failWithError);
    renderHistory();
    fakes.setSelectedEntry({ ...entry, audioPath: "/audio/meeting.wav" });

    await openAndConfirm(ja.history.deleteAudio);

    await expectErrorShownOnce();
  });

  it("confirms a deleted audio file", async () => {
    renderHistory();
    fakes.setSelectedEntry({ ...entry, audioPath: "/audio/meeting.wav" });

    await openAndConfirm(ja.history.deleteAudio);

    await vi.waitFor(() =>
      expect(toast.success).toHaveBeenCalledWith(ja.history.audioDeletedToast),
    );
  });

  it("ignores an earlier error when the rename worked", async () => {
    fakes.setError(parseError("an earlier failure"));

    await renameTo("議事録");

    await vi.waitFor(() =>
      expect(fakes.renameEntry).toHaveBeenCalledWith(OTHER_ID, "議事録"),
    );
    await new Promise((resolve) => setTimeout(resolve, 0));
    expect(toast.error).not.toHaveBeenCalled();
  });
});
