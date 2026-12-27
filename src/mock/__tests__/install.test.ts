import { getVersion } from "@tauri-apps/api/app";
import { clearMocks } from "@tauri-apps/api/mocks";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { commands, events } from "~/bindings";
import type { InferenceProgress, TranscriptionProgress } from "~/types";
import { installMockBackend, parseMockOptions } from "../install";

// The real IPC layer, on top of the mocked backend.
vi.unmock("@tauri-apps/api/app");
vi.unmock("@tauri-apps/api/core");
vi.unmock("@tauri-apps/api/event");

function install(search = "") {
  return installMockBackend(parseMockOptions(search));
}

describe("mock backend", () => {
  beforeEach(() => {
    vi.useFakeTimers();
  });

  afterEach(() => {
    vi.useRealTimers();
    vi.restoreAllMocks();
    clearMocks();
  });

  it.each(Object.entries(commands))("answers %s", async (_name, command) => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    install();

    // Called without arguments, so a command may well reject; what matters is
    // that its name on the wire reaches a handler.
    const outcome = (command as () => Promise<unknown>)().then(
      () => "answered",
      (e: unknown) => String(e),
    );
    // Bounded, because a recording runs until it is stopped.
    await vi.advanceTimersByTimeAsync(10_000);

    expect(await outcome).not.toContain("does not implement");
  });

  it("passes the arguments in order", async () => {
    install();
    const [entry] = await commands.historyList({});
    if (!entry) throw new Error("no sample history");

    await commands.historyRename(entry.id, "renamed.wav");

    expect((await commands.historyGet(entry.id)).fileName).toBe("renamed.wav");
  });

  it("starts from the state the scenario names", async () => {
    install("?scenario=empty");
    expect(await commands.historyList({})).toEqual([]);
    expect(await commands.checkFfmpegBundled()).toBe(true);

    install("?scenario=onboarding");
    expect(await commands.checkFfmpegBundled()).toBe(false);
    const models = await commands.getAvailableModels();
    expect(models.some((m) => m.downloaded || m.path)).toBe(false);
  });

  it.each([
    "?scenario=emtpy",
    "?scenrio=empty",
    "?fail=constructor",
    "?lang=fr",
    "?fail=transcribe_audio:NO_SUCH_CODE",
    "?fail=transcribe_audoi",
  ])("refuses %s rather than showing something else", (search) => {
    expect(() => install(search)).toThrow();
  });

  it("fails the commands named in the URL until they are restored", async () => {
    const backend = install(
      "?fail=history_list:NETWORK_ERROR,plugin:app|version",
    );

    await expect(commands.historyList({})).rejects.toMatchObject({
      code: "NETWORK_ERROR",
    });

    await expect(getVersion()).rejects.toBeDefined();

    backend.restore("history_list");
    await expect(commands.historyList({})).resolves.not.toEqual([]);
  });

  it("keeps earlier answers unchanged when the backend changes", async () => {
    install("?scenario=onboarding");
    const before = await commands.getAvailableModels();

    const download = commands.downloadModel("small");
    await vi.runAllTimersAsync();
    await download;

    expect(before.find((m) => m.id === "small")?.downloaded).toBe(false);
    const after = await commands.getAvailableModels();
    expect(after.find((m) => m.id === "small")?.downloaded).toBe(true);
  });

  it("reports transcription progress up to the result", async () => {
    install();
    const seen: TranscriptionProgress[] = [];
    await events.whisperProgress.listen((e) => void seen.push(e.payload));

    const run = commands.transcribeAudio("/a.wav", "/m.bin", "en", null);
    await vi.runAllTimersAsync();
    const result = await run;

    const last = seen[seen.length - 1];
    expect(seen[0]?.progress).toBe(0);
    expect(last?.progress).toBe(100);
    expect(last?.taskId).toBe(result.taskId);
    expect(result.language).toBe("en");
  });

  it("stops a cancelled inference", async () => {
    install();
    await events.textProcessingInferenceProgress.listen(
      (e: { payload: InferenceProgress }) => {
        void commands.textProcessingCancel(e.payload.taskId);
      },
    );

    const run = expect(
      commands.textProcessingSummarize("text", null),
    ).rejects.toMatchObject({ code: "CANCELLED" });
    await vi.runAllTimersAsync();

    await run;
  });

  it("searches names and text for every keyword", async () => {
    install();

    const both = await commands.historySearch({ query: "録音 予算" });
    expect(both.map((e) => e.id)).toContain("recording");
    expect(both[0]?.textPreview).toContain("録音");

    expect(
      await commands.historySearch({ query: "録音 存在しない語" }),
    ).toEqual([]);
  });

  it("shows a short text whole when the match is near its end", async () => {
    install();

    const found = await commands.historySearch({ query: "十時" });

    expect(found[0]?.textPreview).toBe(
      "帰りに牛乳と卵を買うこと。あと、明日の打ち合わせは十時からに変更。",
    );
  });

  it("sorts file names by code point, like the database", async () => {
    install();

    const sorted = await commands.historyList({
      sortBy: "fileName",
      sortOrder: "desc",
    });

    const names = sorted.map((e) => e.fileName);
    expect(names[0]).toBe("講義 第1回.mp3");
    expect(names[names.length - 1]).toMatch(/^2026/);
  });

  it("lists the newest entries first within a half-open date range", async () => {
    install();
    const [first, second, third] = await commands.historyList({});
    if (!first || !second || !third) throw new Error("no sample history");

    const range = await commands.historyList({
      dateFrom: third.createdAt,
      dateTo: first.createdAt,
    });

    expect(range.map((e) => e.id)).toEqual([second.id, third.id]);
    expect(first.createdAt).toMatch(/^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d$/);
  });

  it("honours a cancel that arrives with the last progress event", async () => {
    install();
    await events.whisperProgress.listen(({ payload }) => {
      if (payload.progress === 100) {
        void commands.cancelTranscription(payload.taskId);
      }
    });

    const run = expect(
      commands.transcribeAudio("/a.wav", "/m.bin", null, null),
    ).rejects.toMatchObject({ code: "CANCELLED" });
    await vi.runAllTimersAsync();

    await run;
  });

  it("reports a missing entry the way the backend does", async () => {
    install();

    await expect(commands.historyGet("gone")).rejects.toEqual({
      code: "FILE_NOT_FOUND",
      message: "History not found: gone",
    });
  });

  it("cannot convert a file without ffmpeg", async () => {
    install("?scenario=onboarding");

    const run = expect(
      commands.convertAudioFile("/a.mp3"),
    ).rejects.toMatchObject({ code: "FILE_NOT_FOUND" });
    await vi.runAllTimersAsync();

    await run;
  });
});
