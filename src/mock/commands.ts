import type { commands, IpcError } from "~/bindings";
import { events } from "~/bindings";
import { toStoredTimestamp } from "~/lib/format";
import type {
  AiContent,
  HistoryFilter,
  HistoryMeta,
  TranscriptionResult,
} from "~/types";
import { ErrorCode } from "~/types/errors";
import {
  SAMPLE_CLEAN_TEXT,
  SAMPLE_SEGMENTS,
  SAMPLE_SUMMARY,
  SAMPLE_TITLE,
} from "./samples";
import {
  durationOf,
  joinSegments,
  type State,
  type StoredEntry,
  setDownloaded,
} from "./state";

/** Every generated command, so that a new one fails the typecheck here. */
type MockCommands = {
  [Name in keyof typeof commands]: (
    ...args: Parameters<(typeof commands)[Name]>
  ) =>
    | Awaited<ReturnType<(typeof commands)[Name]>>
    | ReturnType<(typeof commands)[Name]>;
};

const TICKS = 20;
const TICK_MS = 200;
const LEVEL_INTERVAL_MS = 100;
const PREVIEW_CHARS = 100;
const MATCH_LEAD_CHARS = 20;
const WAV_BYTES_PER_MS = 32;

function ipcError(code: ErrorCode, message: string): IpcError {
  return { code, message };
}

function notFound(what: string): IpcError {
  return ipcError(ErrorCode.FILE_NOT_FOUND, `History not found: ${what}`);
}

/** By code point, ignoring case: the order the database gives. */
function compareNames(a: string, b: string): number {
  const [x, y] = [a.toLowerCase(), b.toLowerCase()];
  if (x === y) return 0;
  return x < y ? -1 : 1;
}

function preview(text: string): string {
  return text.length > PREVIEW_CHARS
    ? `${text.slice(0, PREVIEW_CHARS)}...`
    : text;
}

/** An excerpt around the first keyword, or the start when only the name matched. */
function matchPreview(text: string, keywords: string[]): string {
  const folded = text.toLowerCase();
  const hits = keywords.map((k) => folded.indexOf(k)).filter((i) => i >= 0);
  if (hits.length === 0) return preview(text);
  const lead = Math.max(0, Math.min(...hits) - MATCH_LEAD_CHARS);
  // Never starts so late that the excerpt would come out short.
  const start = Math.max(0, Math.min(lead, text.length - PREVIEW_CHARS));
  return (start > 0 ? "..." : "") + preview(text.slice(start));
}

export function createCommands(state: State): MockCommands {
  const running = new Set<string>();
  const cancelled = new Set<string>();
  const pendingRecordings = new Map<string, number>();
  let nextId = 1;
  let recording: { durationMs: number; paused: boolean } | null = null;
  let recordingTimer: ReturnType<typeof setInterval> | undefined;

  const newId = (prefix: string) => `${prefix}-${nextId++}`;

  /** Reports progress from 0 to 1, and rejects once the task is cancelled. */
  async function run(
    onProgress: (taskId: string, ratio: number) => unknown,
  ): Promise<string> {
    const taskId = newId("task");
    running.add(taskId);
    try {
      for (let tick = 0; tick <= TICKS; tick += 1) {
        await onProgress(taskId, tick / TICKS);
        await new Promise((resolve) => setTimeout(resolve, TICK_MS));
        if (cancelled.has(taskId)) {
          throw ipcError(ErrorCode.CANCELLED, "Cancelled");
        }
      }
      return taskId;
    } finally {
      running.delete(taskId);
      cancelled.delete(taskId);
    }
  }

  function cancel(taskId: string): boolean {
    if (!running.has(taskId)) return false;
    cancelled.add(taskId);
    return true;
  }

  const downloaded = (totalBytes: number, ratio: number) => ({
    totalBytes,
    downloadedBytes: Math.round(totalBytes * ratio),
    progress: ratio * 100,
  });

  /** Runs an inference that streams `text`, as the real one does. */
  async function infer<T>(text: string, result: T): Promise<T> {
    await run((taskId, ratio) =>
      events.textProcessingInferenceProgress.emit({
        taskId,
        token: "",
        accumulatedText: text.slice(0, Math.round(text.length * ratio)),
        done: ratio === 1,
      }),
    );
    return result;
  }

  function findEntry(id: string): StoredEntry {
    const entry = state.history.find((e) => e.id === id);
    if (!entry) {
      throw notFound(id);
    }
    return entry;
  }

  function deleteEntries(ids: string[]): number {
    const before = state.history.length;
    state.history = state.history.filter((e) => !ids.includes(e.id));
    state.aiContent = state.aiContent.filter((c) => !ids.includes(c.historyId));
    return before - state.history.length;
  }

  function query(filter: HistoryFilter, keywords: string[]): HistoryMeta[] {
    const { offset, limit } = filter;
    const sortBy = filter.sortBy ?? "date";
    const ascending =
      (filter.sortOrder ?? (sortBy === "fileName" ? "asc" : "desc")) === "asc";
    const compare = {
      date: (a: StoredEntry, b: StoredEntry) =>
        a.createdAt.localeCompare(b.createdAt),
      duration: (a: StoredEntry, b: StoredEntry) => a.duration - b.duration,
      fileName: (a: StoredEntry, b: StoredEntry) =>
        compareNames(a.fileName, b.fileName),
    }[sortBy];
    const start = offset ?? 0;
    return state.history
      .filter(
        (e) =>
          (!filter.dateFrom || e.createdAt >= filter.dateFrom) &&
          (!filter.dateTo || e.createdAt < filter.dateTo) &&
          keywords.every((k) =>
            `${e.fileName}\n${e.text}`.toLowerCase().includes(k),
          ),
      )
      .sort((a, b) => (ascending ? compare(a, b) : compare(b, a)))
      .slice(start, start + (limit ?? state.history.length))
      .map(({ text, segments: _segments, audioPath: _audioPath, ...meta }) => ({
        ...meta,
        textPreview: matchPreview(text, keywords),
      }));
  }

  return {
    getAvailableModels: () => state.models,
    checkModelExists: (modelId) =>
      state.models.some((m) => m.id === modelId && m.downloaded),
    downloadModel: async (modelId) => {
      const total = state.models.find((m) => m.id === modelId)?.sizeBytes ?? 0;
      await run((_, ratio) =>
        events.modelDownloadProgress.emit({
          modelId,
          ...downloaded(total, ratio),
        }),
      );
      return setDownloaded(state.models, modelId, true);
    },
    deleteModel: (modelId) => {
      setDownloaded(state.models, modelId, false);
      return null;
    },

    transcribeAudio: async (_audioPath, _modelPath, language) => {
      const startedAt = Date.now();
      const taskId = await run((taskId, ratio) =>
        events.whisperProgress.emit({
          taskId,
          progress: Math.round(ratio * 100),
          elapsedMs: Date.now() - startedAt,
        }),
      );
      return {
        taskId,
        text: joinSegments(SAMPLE_SEGMENTS),
        segments: SAMPLE_SEGMENTS,
        language: language ?? "ja",
        duration: durationOf(SAMPLE_SEGMENTS),
      } satisfies TranscriptionResult;
    },
    cancelTranscription: cancel,
    ensureVadModel: () => "/mock/models/vad.bin",

    checkFfmpegBundled: () => state.hasFfmpeg,
    checkFfmpegNeedsUpdate: () => false,
    deleteFfmpeg: () => {
      state.hasFfmpeg = false;
      return null;
    },
    downloadFfmpeg: async () => {
      await run((_, ratio) =>
        events.ffmpegDownloadProgress.emit(downloaded(80_000_000, ratio)),
      );
      state.hasFfmpeg = true;
      return "/mock/bin/ffmpeg";
    },
    getAudioDuration: () => durationOf(SAMPLE_SEGMENTS),
    convertAudioFile: async (inputPath) => {
      if (!state.hasFfmpeg) {
        throw ipcError(
          ErrorCode.FILE_NOT_FOUND,
          "FFmpeg not found: ffmpeg is not available. Please download it from settings.",
        );
      }
      await run(() => {});
      return { outputPath: "/mock/converted.wav", originalPath: inputPath };
    },
    cleanupConvertedFile: () => null,

    historySave: (params) => {
      const id = newId("entry");
      state.history.push({
        ...params,
        id,
        createdAt: toStoredTimestamp(new Date()),
        vadEnabled: params.vadEnabled ?? null,
        audioPath: null,
      });
      return id;
    },
    historyList: (filter) => query(filter as HistoryFilter, []),
    historySearch: ({ query: text, ...filter }) => {
      const keywords = text.toLowerCase().split(/\s+/).filter(Boolean);
      if (keywords.length === 0) return [];
      return query(filter as HistoryFilter, keywords);
    },
    historyGet: (id) => {
      const { source: _source, ...entry } = findEntry(id);
      return entry;
    },
    historyDelete: deleteEntries,
    historyDeleteAll: () => deleteEntries(state.history.map((e) => e.id)),
    historyRename: (id, fileName) => {
      findEntry(id).fileName = fileName;
      return null;
    },
    historyUpdateSegment: (id, index, text) => {
      const entry = findEntry(id);
      const segment = entry.segments[index];
      if (!segment) {
        throw notFound(`${id} segment ${index}`);
      }
      const leading = /^\s*/.exec(segment.text)?.[0] ?? "";
      segment.text = leading + text.trim();
      entry.text = joinSegments(entry.segments);
      return {
        text: entry.text,
        segmentText: segment.text,
        textPreview: preview(entry.text),
      };
    },
    historySaveAiContent: ({ optionsJson, ...params }) => {
      const id = newId("ai");
      state.aiContent = state.aiContent.filter(
        (c) =>
          c.historyId !== params.historyId ||
          c.contentType !== params.contentType,
      );
      state.aiContent.push({
        ...params,
        ...(optionsJson && { optionsJson }),
        contentType: params.contentType as AiContent["contentType"],
        id,
        createdAt: toStoredTimestamp(new Date()),
      });
      return id;
    },
    historyGetAiContent: (historyId, contentType) =>
      state.aiContent.find(
        (c) => c.historyId === historyId && c.contentType === contentType,
      ) ?? null,
    historyGetAllAiContent: (historyId) =>
      state.aiContent.filter((c) => c.historyId === historyId),
    historyAttachRecording: (id, recordingPath) => {
      findEntry(id).audioPath = `/mock/audio/${id}.wav`;
      pendingRecordings.delete(recordingPath);
      return null;
    },
    historyCopyAudio: (_fromId, toId) => {
      findEntry(toId).audioPath = `/mock/audio/${toId}.wav`;
      return null;
    },
    historyDeleteAudio: (id) => {
      findEntry(id).audioPath = null;
      return null;
    },
    historyDeleteAllAudio: () => {
      for (const entry of state.history) entry.audioPath = null;
      return null;
    },
    historyDeletePendingRecordings: (keepPath) => {
      for (const path of pendingRecordings.keys()) {
        if (path !== keepPath) pendingRecordings.delete(path);
      }
      return null;
    },
    historyStorageStats: (keepPath) => {
      const kept = state.history.filter((e) => e.audioPath);
      const pending = [...pendingRecordings].filter(([p]) => p !== keepPath);
      return {
        audioCount: kept.length,
        audioBytes:
          kept.reduce((sum, e) => sum + e.duration, 0) * WAV_BYTES_PER_MS,
        pendingRecordingCount: pending.length,
        pendingRecordingBytes:
          pending.reduce((sum, [, ms]) => sum + ms, 0) * WAV_BYTES_PER_MS,
      };
    },

    listAudioDevices: () => [
      { id: "built-in", name: "内蔵マイク", isDefault: true },
      { id: "usb", name: "USB マイク", isDefault: false },
    ],
    startRecording: () => {
      if (recording) {
        throw ipcError(ErrorCode.UNKNOWN_ERROR, "Already recording");
      }
      const current = { durationMs: 0, paused: false };
      recording = current;
      recordingTimer = setInterval(() => {
        if (current.paused) return;
        current.durationMs += LEVEL_INTERVAL_MS;
        // A steady wave, so the meter visibly moves and screenshots repeat.
        const level = 0.3 + 0.2 * Math.sin(current.durationMs / 300);
        void events.recordingLevel.emit({ level, peakLevel: level + 0.2 });
      }, LEVEL_INTERVAL_MS);
      return null;
    },
    pauseRecording: () => {
      if (recording) recording.paused = true;
      return null;
    },
    resumeRecording: () => {
      if (recording) recording.paused = false;
      return null;
    },
    stopRecording: () => {
      if (!recording) {
        throw ipcError(ErrorCode.UNKNOWN_ERROR, "Not recording");
      }
      clearInterval(recordingTimer);
      const { durationMs } = recording;
      recording = null;
      const tempFilePath = `/mock/recordings/${newId("recording")}.wav`;
      pendingRecordings.set(tempFilePath, durationMs);
      return { tempFilePath, durationMs, sampleCount: durationMs * 16 };
    },
    cleanupRecording: (path) => {
      pendingRecordings.delete(path);
      return null;
    },

    textProcessingListModels: () => state.textModels,
    textProcessingDownloadModel: async (modelId) => {
      const model = state.textModels.find((m) => m.id === modelId);
      await run((_, ratio) =>
        events.textProcessingDownloadProgress.emit({
          modelId,
          ...downloaded(model?.sizeBytes ?? 0, ratio),
        }),
      );
      return setDownloaded(state.textModels, modelId, true);
    },
    textProcessingDeleteModel: (modelId) => {
      setDownloaded(state.textModels, modelId, false);
      return null;
    },
    textProcessingDownloadServer: async () => {
      await run((_, ratio) =>
        events.textProcessingDownloadProgress.emit({
          modelId: "llama-server",
          ...downloaded(50_000_000, ratio),
        }),
      );
      state.hasServer = true;
      return "/mock/bin/llama-server";
    },
    textProcessingDeleteServer: () => {
      state.hasServer = false;
      return null;
    },
    textProcessingCheckServer: () => state.hasServer,
    textProcessingChat: (text) => infer(text, text),
    textProcessingSummarize: () => infer("", SAMPLE_SUMMARY),
    textProcessingCancel: cancel,
    // Silent, like the real one: no progress events.
    textProcessingGenerateTitle: async () => {
      await run(() => {});
      return SAMPLE_TITLE;
    },
    textProcessingCleanText: () => infer(SAMPLE_CLEAN_TEXT, SAMPLE_CLEAN_TEXT),

    notionGetSettings: () => state.notion,
    notionSetSettings: (settings) => {
      state.notion = {
        enabled: settings.enabled,
        token: settings.token ?? null,
        databaseId: settings.databaseId ?? null,
        titleProperty: settings.titleProperty ?? null,
      };
      return null;
    },
    notionTestConnection: (_token, databaseId) => ({
      id: databaseId,
      title: "議事録",
      titleProperty: "Name",
    }),
    notionCreatePage: () => ({
      pageId: "mock-page",
      url: "https://www.notion.so/mock-page",
      partial: false,
    }),

    checkLatestVersion: () => "v99.0.0",
  };
}
