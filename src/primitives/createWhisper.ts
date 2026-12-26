import { batch, createRoot, createSignal } from "solid-js";
import { commands, events } from "~/bindings";
import { parseError } from "~/lib/errors";
import { sumDownloadedBytes } from "~/lib/format";
import { createSettings } from "~/primitives/createSettings";
import type {
  DownloadProgress,
  FileInfo,
  ModelInfo,
  TranscriptionProgress,
  TranscriptionResult,
} from "~/types";
import { type AppError, ErrorCode } from "~/types/errors";

// Module-level singleton state — all consumers share the same signals.
const {
  models,
  setModels,
  selectedModel,
  setSelectedModel,
  file,
  setFile,
  progress,
  setProgress,
  downloadProgress,
  setDownloadProgress,
  result,
  setResult,
  isProcessing,
  setIsProcessing,
  isDownloading,
  setIsDownloading,
  language,
  setLanguage,
  error,
  setError,
  currentTaskId,
  setCurrentTaskId,
  processingMs,
  setProcessingMs,
  transcribedAt,
  setTranscribedAt,
} = createRoot(() => {
  const [models, setModels] = createSignal<ModelInfo[]>([]);
  const [selectedModel, setSelectedModel] = createSignal<ModelInfo | null>(
    null,
  );
  const [file, setFile] = createSignal<FileInfo | null>(null);
  const [progress, setProgress] = createSignal<TranscriptionProgress | null>(
    null,
  );
  const [downloadProgress, setDownloadProgress] =
    createSignal<DownloadProgress | null>(null);
  const [result, setResult] = createSignal<TranscriptionResult | null>(null);
  const [isProcessing, setIsProcessing] = createSignal(false);
  const [isDownloading, setIsDownloading] = createSignal(false);
  const [language, setLanguage] = createSignal<string | null>(null);
  const [error, setError] = createSignal<AppError | null>(null);

  // Internal state for cancellation
  const [currentTaskId, setCurrentTaskId] = createSignal<string | null>(null);

  // Wall-clock duration of the most recent transcription, in milliseconds.
  // Null until the first run completes; persists across resets so the latest
  // result's timing remains available for Notion meta until a new run starts.
  const [processingMs, setProcessingMs] = createSignal<number | null>(null);

  // ISO timestamp captured when the most recent transcription completed. The
  // history record's `createdAt` will differ by milliseconds (server-time);
  // this value is the live-side surrogate for the Notion meta callout.
  const [transcribedAt, setTranscribedAt] = createSignal<string | null>(null);

  return {
    models,
    setModels,
    selectedModel,
    setSelectedModel,
    file,
    setFile,
    progress,
    setProgress,
    downloadProgress,
    setDownloadProgress,
    result,
    setResult,
    isProcessing,
    setIsProcessing,
    isDownloading,
    setIsDownloading,
    language,
    setLanguage,
    error,
    setError,
    currentTaskId,
    setCurrentTaskId,
    processingMs,
    setProcessingMs,
    transcribedAt,
    setTranscribedAt,
  };
});

// Event listeners at module level — persist for the app lifetime.
// A cancel requested before the backend has announced the run's task id. It is
// honoured by the first progress event, which is what carries the id.
let cancelRequested = false;

events.whisperProgress
  .listen((event) => {
    setProgress(event.payload);
    setCurrentTaskId(event.payload.taskId);
    if (cancelRequested) {
      cancelRequested = false;
      commands.cancelTranscription(event.payload.taskId).catch(console.error);
    }
  })
  .catch(console.error);

events.modelDownloadProgress
  .listen((event) => {
    setDownloadProgress(event.payload);
  })
  .catch(console.error);

function vadEnabled(): boolean {
  return createSettings().vadEnabled();
}

/** Persisted like the model and language chosen next to it. */
function setVadEnabled(enabled: boolean): void {
  void createSettings().update({ vadEnabled: enabled });
}

function autoSelectModel(): void {
  if (selectedModel()) return;
  const downloaded = models().filter((m) => m.downloaded);
  // Restore from settings if available
  const savedId = createSettings().whisperModelId();
  if (savedId) {
    const saved = downloaded.find((m) => m.id === savedId);
    if (saved) {
      setSelectedModel(saved);
      return;
    }
  }
  const pick = downloaded[0];
  if (pick) {
    setSelectedModel(pick);
  }
}

// Load-once guard for the model list. `modelsLoaded` flips only on success and
// the in-flight promise is released either way, so a transient IPC failure
// still retries on the next call instead of latching an empty list.
let modelsLoaded = false;
let loadModelsPromise: Promise<void> | null = null;

/** Unguarded refresh — used after mutations that change what is on disk. */
async function fetchModels(): Promise<void> {
  try {
    const res = await commands.getAvailableModels();
    setModels(res);
    autoSelectModel();
    modelsLoaded = true;
  } catch (e) {
    setError(parseError(e));
  }
}

async function loadModels(): Promise<void> {
  if (modelsLoaded) return;
  if (loadModelsPromise) return loadModelsPromise;
  loadModelsPromise = fetchModels().finally(() => {
    loadModelsPromise = null;
  });
  return loadModelsPromise;
}

function totalSizeBytes(): number {
  return sumDownloadedBytes(models());
}

function hasDownloadedModel(): boolean {
  return models().some((m) => m.downloaded);
}

function selectModel(model: ModelInfo): void {
  if (!model.downloaded) return;
  setSelectedModel(model);
  createSettings().update({ whisperModelId: model.id });
}

async function downloadModel(modelId: string): Promise<boolean> {
  if (isDownloading()) return false;
  setIsDownloading(true);
  try {
    await commands.downloadModel(modelId);
    await fetchModels();
    return true;
  } catch (e) {
    setError(parseError(e));
    return false;
  } finally {
    setIsDownloading(false);
  }
}

async function deleteModel(modelId: string): Promise<boolean> {
  try {
    await commands.deleteModel(modelId);
    const wasSelected = selectedModel()?.id === modelId;
    if (wasSelected) {
      setSelectedModel(null);
    }
    await fetchModels();
    // autoSelectModel (called by fetchModels) picks the next model when
    // selectedModel is null, then we sync the choice back to settings.
    if (wasSelected) {
      createSettings().update({
        whisperModelId: selectedModel()?.id ?? null,
      });
    }
    return true;
  } catch (e) {
    setError(parseError(e));
    return false;
  }
}

async function selectFile(fileInfo: FileInfo): Promise<void> {
  setFile(fileInfo);

  // Fetch duration asynchronously — non-critical, UI works without it
  const filePath = fileInfo.path;
  try {
    const duration = await commands.getAudioDuration(filePath);
    // Only update if the file hasn't changed while we were fetching
    const current = file();
    if (current?.path === filePath) {
      setFile({ ...current, duration });
    }
  } catch (e) {
    console.warn("Could not get audio duration:", e);
  }
}

async function startTranscription(overrideAudioPath?: string): Promise<void> {
  const currentFile = file();
  const currentModel = selectedModel();
  if (!currentFile || !currentModel) return;
  if (isProcessing()) return;
  const modelPath = currentModel.path;
  // A model only has a path once downloaded. Reported, and the previous
  // result cleared, so the caller cannot mistake it for this run's.
  if (!modelPath) {
    batch(() => {
      setResult(null);
      setError(
        parseError({
          code: ErrorCode.MODEL_NOT_FOUND,
          message: `Model not found: ${currentModel.id}`,
        }),
      );
    });
    return;
  }

  cancelRequested = false;
  batch(() => {
    setProgress(null);
    setResult(null);
    setError(null);
    setCurrentTaskId(null);
    setIsProcessing(true);
    setProcessingMs(null);
    setTranscribedAt(null);
  });
  const startedAt = Date.now();
  try {
    let vadModelPath: string | null = null;
    if (vadEnabled()) {
      vadModelPath = await commands.ensureVadModel();
    }

    const transcriptionResult = await commands.transcribeAudio(
      overrideAudioPath ?? currentFile.path,
      modelPath,
      language(),
      vadModelPath,
    );
    batch(() => {
      setResult(transcriptionResult);
      setProcessingMs(Date.now() - startedAt);
      setTranscribedAt(new Date().toISOString());
    });
  } catch (e) {
    const failure = parseError(e);
    // The user asked for it: a cancelled run is not a failure to report.
    if (failure.code !== ErrorCode.CANCELLED) setError(failure);
  } finally {
    cancelRequested = false;
    setIsProcessing(false);
  }
}

async function cancelTranscription(): Promise<void> {
  const taskId = currentTaskId();
  if (!taskId) {
    cancelRequested = isProcessing();
    return;
  }
  await commands.cancelTranscription(taskId);
}

function reset(): void {
  setFile(null);
  setResult(null);
  setError(null);
}

/** Drops the last run's result and progress but keeps the selected file. */
function clearRun(): void {
  setResult(null);
  setProgress(null);
}

function clearError(): void {
  setError(null);
}

const whisperInstance = {
  // State (Accessors)
  models,
  totalSizeBytes,
  hasDownloadedModel,
  selectedModel,
  file,
  language,
  vadEnabled,
  progress,
  downloadProgress,
  result,
  isProcessing,
  isDownloading,
  error,
  processingMs,
  transcribedAt,

  // Actions
  loadModels,
  selectModel,
  selectFile,
  setFile,
  setLanguage,
  setVadEnabled,
  downloadModel,
  deleteModel,
  startTranscription,
  cancelTranscription,
  reset,
  clearRun,
  clearError,
};

export function createWhisper() {
  return whisperInstance;
}

/** @internal Reset singleton state for testing only. */
export function _resetWhisperForTesting(): void {
  modelsLoaded = false;
  loadModelsPromise = null;
  cancelRequested = false;
  setModels([]);
  setSelectedModel(null);
  setFile(null);
  setProgress(null);
  setDownloadProgress(null);
  setResult(null);
  setIsProcessing(false);
  setIsDownloading(false);
  setLanguage(null);
  setError(null);
  setCurrentTaskId(null);
  setProcessingMs(null);
  setTranscribedAt(null);
}
