import type {
  AiContent,
  AppSettings,
  HistoryEntry,
  HistorySource,
  ModelInfo,
  NotionSettings,
  TextModelInfo,
} from "~/types";
import { DEFAULT_SETTINGS } from "~/types";
import {
  SAMPLE_CLEAN_TEXT,
  SAMPLE_SEGMENTS,
  SAMPLE_SUMMARY,
  SHORT_SEGMENTS,
} from "./samples";

export type Scenario = "ready" | "empty" | "onboarding";

export type StoredEntry = HistoryEntry & { source: HistorySource };

export interface State {
  models: ModelInfo[];
  textModels: TextModelInfo[];
  hasFfmpeg: boolean;
  hasServer: boolean;
  history: StoredEntry[];
  aiContent: AiContent[];
  notion: NotionSettings;
  settings: Record<string, unknown>;
}

const DAY_MS = 24 * 60 * 60 * 1000;

/** History timestamps are UTC without a suffix. */
export function toStoredTimestamp(date: Date): string {
  return date.toISOString().slice(0, 19);
}

export function joinSegments(segments: { text: string }[]): string {
  return segments
    .map((s) => s.text)
    .join("")
    .trim();
}

export function durationOf(segments: { end: number }[]): number {
  return segments[segments.length - 1]?.end ?? 0;
}

function sampleHistory(): StoredEntry[] {
  const daysAgo = (days: number) =>
    toStoredTimestamp(new Date(Date.now() - days * DAY_MS));
  const entry = (
    id: string,
    days: number,
    overrides: Partial<StoredEntry> & { fileName: string },
  ): StoredEntry => {
    const segments = structuredClone(overrides.segments ?? SAMPLE_SEGMENTS);
    return {
      id,
      createdAt: daysAgo(days),
      language: "ja",
      modelId: "large-v3-turbo",
      duration: durationOf(segments),
      vadEnabled: true,
      audioPath: null,
      source: "file",
      ...overrides,
      segments,
      text: joinSegments(segments),
    };
  };

  return [
    entry("recording", 0, {
      fileName: "企画会議の録音",
      source: "recording",
      audioPath: "/mock/audio/recording.wav",
    }),
    entry("short", 1, {
      fileName: "voice-memo.m4a",
      modelId: "small",
      segments: SHORT_SEGMENTS,
    }),
    entry("long-name", 3, {
      fileName:
        "2026年度_第3四半期_全社キックオフミーティング_東京本社大会議室_議事録用_最終版.mp4",
      duration: 5_445_000,
    }),
    // Saved before the VAD setting was recorded.
    entry("no-vad", 20, { fileName: "講義 第1回.mp3", vadEnabled: null }),
    // Enough rows to go past the first page of the history list.
    ...Array.from({ length: 56 }, (_, i) =>
      entry(`weekly-${i}`, 30 + i * 7, {
        fileName: `定例ミーティング 第${56 - i}回.wav`,
        segments: SHORT_SEGMENTS,
      }),
    ),
  ];
}

function sampleAiContent(): AiContent[] {
  const common = {
    historyId: "recording",
    createdAt: toStoredTimestamp(new Date()),
    textModelId: "gemma-4-e2b",
  };
  return [
    {
      ...common,
      id: "ai-summary",
      contentType: "summary",
      text: JSON.stringify(SAMPLE_SUMMARY),
    },
    {
      ...common,
      id: "ai-clean-text",
      contentType: "cleanText",
      text: SAMPLE_CLEAN_TEXT,
    },
  ];
}

export function createState(
  scenario: Scenario,
  language: AppSettings["language"],
): State {
  const isSetUp = scenario !== "onboarding";
  const models: ModelInfo[] = [
    {
      id: "small",
      name: "Small",
      size: "466MB",
      sizeBytes: 488_636_416,
      description: "Lightweight and fast. Saves storage",
      downloaded: false,
      bundled: false,
      speedSecondsPerMinuteLow: 1.5,
      speedSecondsPerMinuteHigh: 3.5,
    },
    {
      id: "large-v3-turbo",
      name: "Large v3 Turbo",
      size: "1.6GB",
      sizeBytes: 1_739_587_584,
      description: "Fast and accurate. Distilled model",
      downloaded: false,
      bundled: false,
      speedSecondsPerMinuteLow: 3,
      speedSecondsPerMinuteHigh: 7,
    },
  ];
  const textModels: TextModelInfo[] = [
    {
      id: "gemma-4-e2b",
      name: "Gemma 4 E2B",
      size: "3.5GB",
      sizeBytes: 3_460_000_000,
      description: "Google Gemma 4. Apache 2.0, 128K context, CJK optimized",
      downloaded: false,
    },
    {
      id: "qwen3.5-4b",
      name: "Qwen3.5 4B",
      size: "2.7GB",
      sizeBytes: 2_900_000_000,
      description:
        "Alibaba Qwen3.5. 201 languages, excellent Japanese benchmarks",
      downloaded: false,
    },
  ];
  if (isSetUp) {
    setDownloaded(models, "large-v3-turbo", true);
    setDownloaded(textModels, "gemma-4-e2b", true);
  }
  const settings: AppSettings = {
    ...DEFAULT_SETTINGS,
    language,
    onboardingCompleted: isSetUp,
  };

  return {
    models,
    textModels,
    hasFfmpeg: isSetUp,
    hasServer: isSetUp,
    history: scenario === "ready" ? sampleHistory() : [],
    aiContent: scenario === "ready" ? sampleAiContent() : [],
    notion: isSetUp
      ? {
          enabled: true,
          token: "mock-token",
          databaseId: "mock-database",
          titleProperty: "Name",
        }
      : { enabled: false, token: null, databaseId: null, titleProperty: null },
    settings: { app_settings: settings },
  };
}

/** A model has a path only while it is downloaded. */
export function setDownloaded(
  models: (ModelInfo | TextModelInfo)[],
  id: string,
  downloaded: boolean,
): string {
  const model = models.find((m) => m.id === id);
  if (!model) throw new Error(`Unknown model: ${id}`);
  const path = `/mock/models/${id}.bin`;
  model.downloaded = downloaded;
  if (downloaded) model.path = path;
  else delete model.path;
  return path;
}
